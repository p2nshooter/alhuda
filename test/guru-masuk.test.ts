/* Login guru dari data guru: diunggah atau diisi manual, nomor + tanggal lahir → PIN sendiri → akun Kontributor lembaganya. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FakeR2 } from './fake-r2.ts';
import worker from '../src/index.ts';
import { AKUN_PERTAMA } from '../src/routes/portal.ts';
import { Store } from '../src/lib/store.ts';
import { b64url, fromB64url, hmac } from '../src/lib/crypto.ts';
import type { Env } from '../src/env.ts';
import { createUser, listUsers, type Peran } from '../src/data/users.ts';
import { ensureSeed } from '../src/data/site.ts';
import { ambil, daftar, simpan } from '../src/data/koleksi.ts';
import { KOLEKSI, SDM } from '../src/data/defs.ts';
import { simpanBarisGuru } from '../src/data/guru.ts';
import { cariGuru, kodeGuru, lengkapiGtk, nomorMasukGuru } from '../src/data/gtk.ts';

const RAHASIA = 'rahasia-uji-0123456789abcdef', PUSAT = 'yapida.sch.id';
const env = (): Env => ({ DATA: new FakeR2() as unknown as R2Bucket, MEDIA: new FakeR2() as unknown as R2Bucket, ASSETS: { fetch: async () => new Response('x', { status: 404 }) } as unknown as Fetcher, CANONICAL_HOST: PUSAT, SESSION_SECRET: RAHASIA });
const minta = async (e: Env, path: string, init: RequestInit & { sub?: string } = {}) => {
  const t: Promise<unknown>[] = [];
  const r = await worker.fetch(new Request(`https://${init.sub ? `${init.sub}.` : ''}${PUSAT}${path}`, { redirect: 'manual', ...init }) as never, e, { waitUntil(p: Promise<unknown>) { t.push(p); }, passThroughOnException() {} } as unknown as ExecutionContext);
  await Promise.all(t); return r;
};
const kirim = (e: Env, path: string, data: Record<string, string>, kue = '', sub = '') => minta(e, path, { sub, method: 'POST', headers: { cookie: kue, 'sec-fetch-site': 'same-origin', 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(data).toString() });
async function sesi(e: Env, peran: Peran, units: string[] = []) {
  const st = new Store(e.DATA); await ensureSeed(st); await st.put(AKUN_PERTAMA, { at: 1 });
  const u = await createUser(st, { nama: `Uji ${peran}`, peran, units, pin: '40917', pepper: 'p', wajibGanti: false });
  const b = b64url(new TextEncoder().encode(JSON.stringify({ u: u.id, v: u.sv, x: Date.now() + 3_600_000 })));
  return `__Host-yp=${b}.${await hmac(RAHASIA, b)}`;
}
const kue = (r: Response, nama: string) => r.headers.getSetCookie().map((x) => x.split(';')[0]!).filter((x) => x.startsWith(`${nama}=`) && x.length > nama.length + 1).at(-1) ?? '';
const posisi = (kuePin: string, pin: string) => { const p = (JSON.parse(new TextDecoder().decode(fromB64url(kuePin.split('=')[1]!.split('.')[0]!))) as { p: string }).p; return [...pin].map((a) => p.indexOf(a)).join(''); };
async function aktifkan(e: Env, nomor: string, lahir: string, pin: string, sub = 'mi') {
  const a = await kirim(e, '/guru/masuk', { nomor, lahir }, '', sub);
  assert.equal(a.status, 200, 'halaman buat PIN');
  const t = /name="t" value="([^"]+)"/.exec(await a.text())![1]!, kp = kue(a, '__Host-ypk');
  assert.ok(kp, 'papan angka punya kuki');
  return kirim(e, '/guru/pin', { t, k: posisi(kp, pin), k2: posisi(kp, pin) }, kp, sub);
}

test('login guru: diisi manual di portal → aktif dengan nomor dan tanggal lahir → PIN → portal lembaganya', async () => {
  const e = env(), st = new Store(e.DATA), admin = await sesi(e, 'lembaga', ['mi-al-huda']);
  const r = await kirim(e, '/portal/k/sdm/baru', { judul: 'Guru Manual, S.Pd.', unit: 'mi-al-huda', status: 'tayang', d_golongan: 'guru', d_jabatan: 'Guru Kelas 1', d_nuptk: '9988 7766 5544 3322', d_tanggalLahir: '1985-08-17' }, admin);
  assert.equal(r.status, 302);
  const g = (await daftar(st, 'sdm', { unit: 'mi-al-huda', limit: 50 })).find((x) => x.j.startsWith('Guru Manual'))!;
  assert.ok(g);
  assert.match(await (await minta(e, '/masuk', { sub: 'mi' })).text(), /href="\/guru"/);
  assert.equal((await minta(e, '/guru', { sub: 'mi' })).status, 200);
  const list = await (await minta(e, '/portal/guru/login', { headers: { cookie: admin } })).text();
  assert.match(list, /9988776655443322/); assert.match(list, /Siap login/);
  assert.equal((await kirim(e, '/guru/masuk', { nomor: '9988776655443322', lahir: '18/08/1985' })).status, 400);
  const m = await aktifkan(e, '9988776655443322', '17 Agustus 1985', '40917');
  assert.equal(m.status, 302); assert.equal(m.headers.get('location'), '/portal');
  const ks = kue(m, '__Host-yp');
  const akun = (await listUsers(st)).find((x) => x.nama === 'Guru Manual, S.Pd.')!;
  assert.deepEqual([akun.peran, akun.units], ['kontributor', ['mi-al-huda']]);
  assert.equal((await minta(e, '/portal', { sub: 'mi', headers: { cookie: ks } })).status, 200);
  assert.equal((await minta(e, '/portal/siswa', { sub: 'mi', headers: { cookie: ks } })).status, 403, 'data siswa tetap tertutup');
  assert.equal((await minta(e, '/portal/guru/login', { headers: { cookie: ks } })).status, 403);
  assert.equal((await kirim(e, '/guru/masuk', { nomor: '9988776655443322', lahir: '170885' })).headers.get('location'), `/masuk?akun=${akun.id}`, 'kedua kali cukup PIN');
  // nomor yang sama tidak bisa dipakai guru lain
  const ganda = await kirim(e, '/portal/k/sdm/baru', { judul: 'Guru Lain', unit: 'mi-al-huda', status: 'tayang', d_golongan: 'guru', d_jabatan: 'Guru', d_nuptk: '9988776655443322' }, admin);
  assert.equal(ganda.status, 400); assert.match(await ganda.text(), /sudah dipakai Guru Manual/);
  // data diarsipkan → sesi yang sedang berjalan pun berhenti
  const d = (await ambil(st, 'sdm', g.id))!;
  await simpan(st, SDM, { id: d.id, unit: d.unit, status: 'arsip', judul: d.judul, d: d.d, penulis: 'x', penulisNama: 'x' });
  assert.equal((await minta(e, '/portal', { sub: 'mi', headers: { cookie: ks } })).headers.get('location'), '/masuk');
});

test('login guru: data unggahan, kode guru, nomor lama dilepas, dan kunci setelah salah berulang', async () => {
  const e = env(), st = new Store(e.DATA); await sesi(e, 'super');
  const r = { baris: 1, sumber: 'x', nama: 'Guru Unggah', jk: 'P', lembagaTeks: 'MI', jabatan: 'Guru', fokus: 'Fikih', golongan: '', nuptk: '', pegId: '20301234567890', npk: '', nip: '', nik: '', tempatLahir: '', tanggalLahir: '1990-05-03', pendidikan: '', statusPegawai: '', tmt: '', hp: '', email: '', alamat: '', namaFoto: '', urut: null, petunjukLembaga: '' };
  const k = { oleh: 'x', olehNama: 'x', opsi: { mode: 'perbarui' } } as never;
  assert.equal((await simpanBarisGuru(st, SDM, KOLEKSI, { r, unit: 'mi-al-huda', status: 'tayang' }, k) as { hasil?: string }).hasil, 'baru');
  const cari = (n: string) => cariGuru(st, n, async (kode) => (await daftar(st, 'sdm', { limit: 200 })).find((x) => kodeGuru(x.id) === kode)?.id);
  const d = (await cari('20301234567890'))!;
  assert.equal(d.judul, 'Guru Unggah');
  assert.equal((await cari(kodeGuru(d.id).toLowerCase()))!.id, d.id);
  assert.deepEqual(nomorMasukGuru({ id: d.id, d: {} }), { jenis: 'Kode guru', nomor: kodeGuru(d.id) });
  for (let i = 0; i < 4; i++) assert.match(await (await kirim(e, '/guru/masuk', { nomor: '20301234567890', lahir: '1/1/1990' })).text(), /Sisa percobaan/);
  assert.match(await (await kirim(e, '/guru/masuk', { nomor: '20301234567890', lahir: '1/1/1990' })).text(), /dikunci sementara/);
  assert.match(await (await kirim(e, '/guru/masuk', { nomor: '20301234567890', lahir: '3/5/1990' })).text(), /Terlalu banyak percobaan salah/);
  // data lama (tersimpan sebelum penunjuk nomor ada) dilengkapi detak, sekali saja
  const lama = await simpan(st, SDM, { unit: 'tpq-al-huda', status: 'tayang', judul: 'Ustadz Lama', d: { golongan: 'guru', jabatan: 'Ustadz', npk: '7654321', tanggalLahir: '1980-01-02' }, penulis: 'x', penulisNama: 'x' });
  assert.equal(await cari('7654321'), null);
  const ids = async () => (await daftar(st, 'sdm', { limit: 200 })).map((x) => x.id);
  let putaran = 0; while ((await lengkapiGtk(st, ids)) > 0) putaran += 1;
  assert.ok(putaran >= 1); assert.equal((await cari('7654321'))!.id, lama.id);
  assert.equal((await aktifkan(e, '7654321', '2/1/1980', '12345', 'tpq')).status, 400, 'PIN berurutan ditolak');
  assert.equal((await aktifkan(e, '7654321', '2/1/1980', '40917', 'tpq')).status, 302);
});
