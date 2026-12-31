/* PMBM: isi awal RA/MI/MTs, daftar daring + cek status, dan input pendaftar oleh panitia. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { FakeR2 } from './fake-r2.ts';
import worker from '../src/index.ts';
import { Store } from '../src/lib/store.ts';
import { b64url, hmac } from '../src/lib/crypto.ts';
import type { Env } from '../src/env.ts';
import { createUser, type Peran } from '../src/data/users.ts';
import { ensureSeed } from '../src/data/site.ts';
import { ambil, daftar, hapus, simpan } from '../src/data/koleksi.ts';
import { aturPmbm, pintuDaftar, simpanAturPmbm, statusTampil } from '../src/data/pmbm.ts';
import { PPDB, SISWA } from '../src/data/defs.ts';

const PUB = new URL('../public/', import.meta.url).pathname;
const ASSETS = { fetch: async (req: Request) => { try { return new Response(fs.readFileSync(PUB + new URL(req.url).pathname.replace(/^\/+/, ''))); } catch { return new Response('tidak ada', { status: 404 }); } } } as unknown as Fetcher;
const RAHASIA = 'rahasia-uji-0123456789abcdef';
const env = (): Env => ({ DATA: new FakeR2() as unknown as R2Bucket, MEDIA: new FakeR2() as unknown as R2Bucket, ASSETS, CANONICAL_HOST: 'yapida.sch.id', SESSION_SECRET: RAHASIA });
const minta = (e: Env, path: string, init: RequestInit = {}) => worker.fetch(new Request(`https://yapida.sch.id${path}`, init) as never, e, { waitUntil() {}, passThroughOnException() {} } as unknown as ExecutionContext);
async function masuk(e: Env, peran: Peran, units: string[] = []): Promise<string> {
  const store = new Store(e.DATA);
  await ensureSeed(store);
  const u = await createUser(store, { nama: `Uji ${peran} ${units.join(',')}`, peran, units, pin: '40917', pepper: 'p', wajibGanti: false });
  const body = b64url(new TextEncoder().encode(JSON.stringify({ u: u.id, v: u.sv, x: Date.now() + 3_600_000 })));
  return `__Host-yp=${body}.${await hmac(RAHASIA, body)}`;
}
const kirim = (e: Env, path: string, kue: string, data: Record<string, string | string[]>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(data)) for (const x of Array.isArray(v) ? v : [v]) p.append(k, x);
  return minta(e, path, { method: 'POST', headers: { cookie: kue, 'sec-fetch-site': 'same-origin', 'content-type': 'application/x-www-form-urlencoded' }, body: p.toString(), redirect: 'manual' });
};

test('isi awal PMBM: satu gelombang per RA/MI/MTs, tidak digandakan dan tidak dihidupkan lagi setelah dihapus', async () => {
  const e = env(); const store = new Store(e.DATA);
  await ensureSeed(store);
  const semua = await daftar(store, 'ppdb', { tayang: true });
  assert.deepEqual(semua.map((x) => x.u).sort(), ['mi-al-huda', 'mts-al-huda', 'ra-al-huda']);
  await hapus(store, PPDB, 'ppdb_000000000000PMBMRA27');
  await ensureSeed(store);
  assert.equal((await daftar(store, 'ppdb', {})).length, 2);
  const h = await (await minta(e, '/ppdb')).text();
  assert.ok(h.includes('PMBM MI Al Huda 2027/2028') && h.includes('href="/ppdb/cek"'));
});

test('daftar daring: kelas, bukti + WhatsApp, lalu cek status dengan nomor dan tanggal lahir', async () => {
  const e = env(); const store = new Store(e.DATA);
  await ensureSeed(store); await simpanAturPmbm(store, { jalur: 'situs' });
  const g = await simpan(store, PPDB, { unit: 'mi-al-huda', status: 'tayang', judul: 'Gelombang Uji', d: { tahun: '2027/2028', buka: '2000-01-01', tutup: '2099-01-01', formulir: true, ringkasan: 'Uji.', kontak: 'Panitia 0856-8817-934' }, penulis: 'u', penulisNama: 'U' });
  const post = (path: string, body: string) => minta(e, path, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'sec-fetch-site': 'same-origin' }, body });
  assert.ok((await (await minta(e, `/ppdb/${g.slug}`)).text()).includes('name="d_kelas"'));
  const isian = 'nama=Ahmad+Fauzan&d_kelamin=L&d_tempatLahir=Bekasi&d_tanggalLahir=2020-03-14&d_wali=Bapak+Uji&d_telepon=081200000000&d_alamat=Sukakarya';
  assert.equal((await post(`/ppdb/${g.slug}`, `${isian}&d_kelas=Kelas+99`)).status, 400);
  const r = await post(`/ppdb/${g.slug}`, `${isian}&d_kelas=Kelas+1`);
  assert.equal(r.status, 201);
  const h = await r.text();
  assert.ok(h.includes('https://wa.me/628568817934?text=') && h.includes('data-cetak-bukti'));
  const nomor = (await daftar(store, 'pendaftar', {}))[0]!.id.slice(-8);
  const cek = async (lahir: string) => (await post('/ppdb/cek', `nomor=${nomor.toLowerCase()}&lahir=${lahir}`)).text();
  assert.ok((await cek('2020-03-14')).includes('Baru masuk'));
  const salah = await cek('2020-03-15');
  assert.ok(salah.includes('tidak ditemukan') && !salah.includes('Ahmad Fauzan'));
});

test('panitia menambah pendaftar datang langsung; admin lembaga lain tidak bisa', async () => {
  const e = env(); const store = new Store(e.DATA);
  const mi = await masuk(e, 'lembaga', ['mi-al-huda']);
  const isi = { unit: 'mi-al-huda', judul: 'Siti Aminah', d_tahap: 'baru', d_kelas: 'Kelas 1', d_kelamin: 'P', d_tempatLahir: 'Bekasi', d_tanggalLahir: '2020-01-02', d_wali: 'Ibu Uji', d_telepon: '081200000001', d_alamat: 'Sukakarya' };
  assert.equal((await minta(e, '/portal/k/pendaftar/baru', { headers: { cookie: mi } })).status, 200);
  assert.equal((await kirim(e, '/portal/k/pendaftar/baru', mi, { ...isi, unit: 'ra-al-huda' })).status, 400);
  assert.equal((await kirim(e, '/portal/k/pendaftar/baru', mi, isi)).status, 302);
  const d = await daftar(store, 'pendaftar', {});
  assert.equal(d.length, 1);
  assert.equal((await ambil(store, 'pendaftar', d[0]!.id))!.unit, 'mi-al-huda');
  assert.equal((await daftar(store, 'pendaftar', { tayang: true })).length, 0);
  assert.equal((await kirim(e, `/portal/k/pendaftar/${d[0]!.id}/hapus`, mi, {})).status, 302);
});

const PDF = () => new File(['%PDF-1.4 uji'], 'a.pdf', { type: 'application/pdf' });
const JPG = () => new File([new Uint8Array([255, 216, 255, 224, 0, 0])], 'f.jpg', { type: 'image/jpeg' });
const unggah = (e: Env, path: string, data: Record<string, string | File>, kue = '') => {
  const f = new FormData();
  for (const [k, v] of Object.entries(data)) f.set(k, v);
  return minta(e, path, { method: 'POST', headers: { cookie: kue, 'sec-fetch-site': 'same-origin' }, body: f, redirect: 'manual' });
};

test('berkas murid: unggah, privat per lembaga, hapus membersihkan R2; siswa juga bisa', async () => {
  const e = env(); const store = new Store(e.DATA);
  const mi = await masuk(e, 'lembaga', ['mi-al-huda']), ra = await masuk(e, 'lembaga', ['ra-al-huda']);
  await simpanAturPmbm(store, { jalur: 'situs' });
  const kunci = async (awalan: string) => { const a: string[] = []; for await (const o of store.keys(awalan)) a.push(o.key); return a; };
  const g = await simpan(store, PPDB, { unit: 'mi-al-huda', status: 'tayang', judul: 'Gelombang Berkas', d: { tahun: '2027/2028', buka: '2000-01-01', tutup: '2099-01-01', formulir: true, ringkasan: 'Uji.' } });
  const isian = { d_kelas: 'Kelas 1', d_kelamin: 'L', d_tempatLahir: 'Bekasi', d_tanggalLahir: '2020-03-14', d_wali: 'Bapak Uji', d_telepon: '081200000000', d_alamat: 'Sukakarya' };
  assert.equal((await unggah(e, `/ppdb/${g.slug}`, { ...isian, nama: 'Ahmad Uji', berkas_akta: new File(['teks'], 'x.jpg') })).status, 400);
  assert.equal((await unggah(e, `/ppdb/${g.slug}`, { ...isian, nama: 'Ahmad Uji', berkas_akta: PDF(), berkas_foto: JPG() })).status, 201);
  const id = (await daftar(store, 'pendaftar', {}))[0]!.id;
  assert.equal((await kunci(`p/lampiran/pendaftar/${id}/`)).length, 2);
  const lihat = (kue: string) => minta(e, `/portal/lampiran/pendaftar/${id}/akta`, { headers: { cookie: kue }, redirect: 'manual' });
  assert.notEqual((await lihat('')).status, 200);
  assert.notEqual((await lihat(ra)).status, 200);
  assert.equal((await lihat(mi)).headers.get('content-type'), 'application/pdf');
  assert.equal((await unggah(e, `/portal/k/pendaftar/${id}`, { ...isian, unit: 'mi-al-huda', judul: 'Ahmad Uji', d_tahap: 'baru', hapus_akta: '1' }, mi)).status, 302);
  assert.equal((await kunci(`p/lampiran/pendaftar/${id}/`)).length, 1);
  assert.equal((await kirim(e, `/portal/k/pendaftar/${id}/hapus`, mi, {})).status, 302);
  assert.equal((await kunci(`p/lampiran/pendaftar/${id}/`)).length, 0);
  const wajib = Object.fromEntries(SISWA.bidang.filter((b) => b.wajib).map((b) => [`d_${b.k}`, String((b as { pilihan?: [string, string][] }).pilihan?.[0]?.[0] ?? (b.jenis === 'tanggal' ? '2019-01-01' : '2026/2027'))]));
  const rs = await unggah(e, '/portal/k/siswa/baru', { ...wajib, d_jenjang: 'MI', d_nis: '1001', unit: 'mi-al-huda', judul: 'Santri Uji', berkas_kk: PDF() }, mi);
  assert.equal(rs.status, 302, `siswa baru: ${rs.status} ${rs.status === 302 ? "" : (await rs.text()).match(/(p-galat|p-kilat-galat)[^>]*>[^<]+/g)?.join("; ")}`);
  assert.equal((await kunci('p/lampiran/siswa/')).length, 1);
});

test('beranda mempromosikan PMBM: tautan tiap madrasah dan narasambung', async () => {
  const e = env(); await ensureSeed(new Store(e.DATA));
  const h = await (await minta(e, '/')).text();
  for (const s of ['id="pmbm"', '/ppdb/pmbm-ra-al-huda-2027-2028', '/ppdb/pmbm-mi-al-huda-2027-2028', '/ppdb/pmbm-mts-al-huda-2027-2028', 'wa.me/628568817934']) assert.ok(h.includes(s), s);
});

const FORM = 'https://forms.gle/ik6VKZNbYbvT1BRx7';
test('bawaan: tombol daftar membuka link pendaftaran, formulir situs mati sampai dinyalakan dari portal', async () => {
  const e = env(); const store = new Store(e.DATA);
  const adm = await masuk(e, 'yayasan'), mi = await masuk(e, 'lembaga', ['mi-al-huda']);
  const g = await simpan(store, PPDB, { unit: 'mi-al-huda', status: 'tayang', judul: 'Gelombang Uji', d: { tahun: '2027/2028', buka: '2000-01-01', tutup: '2099-01-01', formulir: true, ringkasan: 'Uji.' } });
  const teks = async (p: string) => (await minta(e, p)).text();
  for (const p of ['/', '/ppdb', `/ppdb/${g.slug}`, '/lembaga/mi-al-huda']) {
    const h = await teks(p);
    assert.ok(h.includes(`href="${FORM}" target="_blank" rel="noopener"><span class="hidup-logo"`) && h.includes('<span>Link Pendaftaran</span>'), p);
    assert.ok(!h.includes('name="d_kelas"') && !/sementara\b/i.test(h.slice(h.indexOf('hidup-logo'), h.indexOf('hidup-logo') + 400)), p);
  }
  const isian = 'nama=Ahmad+Fauzan&d_kelas=Kelas+1&d_kelamin=L&d_tempatLahir=Bekasi&d_tanggalLahir=2020-03-14&d_wali=Bapak+Uji&d_telepon=081200000000&d_alamat=Sukakarya';
  const post = () => minta(e, `/ppdb/${g.slug}`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'sec-fetch-site': 'same-origin' }, body: isian });
  assert.equal((await post()).status, 400, 'formulir situs menolak selama belum dinyalakan');
  assert.equal((await daftar(store, 'pendaftar', {})).length, 0);

  assert.equal((await kirim(e, '/portal/pmbm/jalur', mi, { jalur: 'situs' })).status, 403, 'admin lembaga tidak mengubah tombol bersama');
  assert.match((await kirim(e, '/portal/pmbm/jalur', adm, { jalur: 'luar', tautan: 'javascript:alert(1)' })).headers.get('location')!, /galat=tautan-daftar/);
  assert.equal((await aturPmbm(store)).tautan, FORM);
  assert.ok((await (await minta(e, '/portal/pmbm', { headers: { cookie: adm } })).text()).includes('action="/portal/pmbm/jalur"'));
  assert.equal((await kirim(e, '/portal/pmbm/jalur', adm, { jalur: 'situs', tautan: FORM, labelTautan: 'Link Pendaftaran', langkahLuar: 'Isi' })).status, 302);
  const s = await teks(`/ppdb/${g.slug}`);
  assert.ok(s.includes('name="d_kelas"') && !s.includes(FORM));
  assert.equal((await post()).status, 201);
  await kirim(e, '/portal/pmbm', adm, { tampil: '1', judul: 'Ayo Daftar' });
  assert.equal((await aturPmbm(store)).jalur, 'situs', 'menyimpan tulisan tidak mengubah jalur');
});

test('link pendaftaran: menurut jadwal, per lembaga, dan ditutup', () => {
  const x = { buka: '2027-01-04', tutup: '2027-06-30', formulir: true }, a = { jalur: 'luar', tautan: FORM }, kini = '2026-12-31';
  assert.equal(statusTampil(x, a, kini), 'buka'); assert.deepEqual(pintuDaftar(x, a, kini), { luar: FORM });
  assert.deepEqual(pintuDaftar({ ...x, tautan: 'https://contoh.id/mi' }, a, kini), { luar: 'https://contoh.id/mi' });
  assert.equal(pintuDaftar(x, { ...a, jalur: 'luar-tanggal' }, kini), null); assert.deepEqual(pintuDaftar(x, { ...a, jalur: 'luar-tanggal' }, '2027-01-04'), { luar: FORM });
  assert.equal(pintuDaftar(x, { ...a, jalur: 'situs' }, kini), null); assert.deepEqual(pintuDaftar(x, { ...a, jalur: 'situs' }, '2027-01-04'), {});
  assert.equal(pintuDaftar(x, { ...a, jalur: 'mati' }, '2027-02-01'), null);
  assert.equal(pintuDaftar({ ...x, mode: 'tutup' }, a, kini), null); assert.equal(pintuDaftar(x, a, '2027-07-01'), null);
  assert.equal(pintuDaftar(x, { jalur: 'luar', tautan: 'http://contoh.id' }, kini), null); assert.equal(statusTampil(x, { jalur: 'luar', tautan: '' }, kini), 'segera');
});
