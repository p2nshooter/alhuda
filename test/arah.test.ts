/* Direct link (src/lib/arah.ts): tiap alamat dialihkan sendiri-sendiri, yang lain tidak ikut rusak. */
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { FakeR2 } from './fake-r2.ts';
import situs from '../src/index.ts';
import type { Env } from '../src/env.ts';
import { Store } from '../src/lib/store.ts';
import { ensureSeed } from '../src/data/site.ts';
import { createUser } from '../src/data/users.ts';
import { b64url, hmac } from '../src/lib/crypto.ts';
import { alihkan, aturIngatan, bacaPeta, K_KUNCI, petaArah, SEGAR, TAHAN, terkunci, tujuan } from '../src/lib/arah.ts';

const PUB = new URL('../public/', import.meta.url).pathname;
const ASSETS = { fetch: async (req: Request) => { try { return new Response(fs.readFileSync(PUB + new URL(req.url).pathname.replace(/^\/+/, ''))); } catch { return new Response('tidak ada', { status: 404 }); } } } as unknown as Fetcher;
const P = 'yapida.sch.id', MB = 'https://mediabahari.id/', RAHASIA = 'rahasia-uji-0123456789abcdef';
const env = (): Env => ({ DATA: new FakeR2() as unknown as R2Bucket, MEDIA: new FakeR2() as unknown as R2Bucket, ASSETS, CANONICAL_HOST: P, SESSION_SECRET: RAHASIA });
const buka = (e: Env, u: string, h: Record<string, string> = {}) => situs.fetch(new Request(u, { headers: h, redirect: 'manual' }) as never, e, { waitUntil() {}, passThroughOnException() {} } as unknown as ExecutionContext);
const ke = (u: string, peta: Record<string, string>, method = 'GET') => tujuan(new Request(u, { method }), peta, P);
const asli = globalThis.fetch;
afterEach(() => { aturIngatan(null); globalThis.fetch = asli; });

test('tiap alamat sendiri: mi. saja, pusat saja, atau semuanya', () => {
  const mi = { [`mi.${P}`]: MB }, pusat = { [P]: 'https://rubiy.de/' };
  assert.equal(ke(`https://mi.${P}/`, mi), MB);
  assert.equal(ke(`https://mi.${P}/kabar/abc?x=1`, mi), MB);
  assert.equal(ke(`https://${P}/lembaga/mi-al-huda`, mi), MB, 'halaman lembaga di pusat mengikuti alamat lembaganya');
  for (const u of [`https://${P}/`, `https://${P}/lembaga/ra-al-huda`, `https://ra.${P}/`, `https://mts.${P}/kabar`]) assert.equal(ke(u, mi), null, u);
  assert.equal(ke(`https://${P}/quran/1`, pusat), 'https://rubiy.de/');
  assert.equal(ke(`https://www.${P}/`, pusat), 'https://rubiy.de/');
  for (const u of [`https://mi.${P}/`, `https://ra.${P}/quran`, `https://pmbm.${P}/`]) assert.equal(ke(u, pusat), null, u);
  assert.equal(ke(`https://pmbm.${P}/`, { [`pmbm.${P}`]: MB }), null, 'meja panitia tidak pernah dialihkan');
  assert.equal(ke(`https://mi.${P}/`, {}), null);
});

test('portal, siswa, guru, pendaftaran, berkas, dan kiriman formulir tetap terbuka', () => {
  const p = { [P]: MB, [`mi.${P}`]: MB };
  for (const h of [P, `mi.${P}`]) for (const j of ['/portal', '/portal/k/kabar', '/masuk', '/siswa', '/siswa/latihan', '/guru', '/ppdb', '/ppdb/cek', '/prestasi/piagam-uji', '/api/health', '/assets/app.css', '/f/a.jpg', '/sw.js', '/manifest.webmanifest', '/ads.txt', '/robots.txt']) assert.equal(ke(`https://${h}${j}`, p), null, h + j);
  assert.equal(ke(`https://${P}/saran`, p, 'POST'), null);
  assert.equal(ke(`https://${P}/prestasi`, p), MB);
  assert.equal(ke(`https://${P}/portalku`, p), MB);
});

test('tidak pernah berputar dan hanya menerima tujuan yang wajar', () => {
  assert.equal(ke(`https://${P}/lembaga/mi-al-huda`, { [`mi.${P}`]: `https://${P}/lembaga/mi-al-huda` }), null);
  const p = bacaPeta({ a: { [P]: 'https://mediabahari.id', [`mi.${P}`]: 'http://contoh.id/', [`ra.${P}`]: 'javascript:alert(1)', [`mts.${P}`]: `https://mts.${P}/x`, 'rubiy.de': MB, [`tpq.${P}`]: 'https://a:b@contoh.id/', [`bmt.${P}`]: 7 } }, P);
  assert.deepEqual(p, { [P]: MB });
  assert.throws(() => bacaPeta({ lain: 1 }, P));
  const r = alihkan(MB);
  assert.equal(r.status, 302); assert.equal(r.headers.get('location'), MB); assert.equal(r.headers.get('cache-control'), 'no-store');
});

test('perubahan langsung berlaku: daftar diingat lima detik saja, dan gangguan tidak menutup situs', async () => {
  const e = env(); const alamat: string[] = []; let mode: 'ok' | 'mati' = 'ok', isi: Record<string, string> = { [P]: MB };
  globalThis.fetch = (async (u: string) => { alamat.push(String(u)); if (mode === 'mati') throw new Error('tidak terhubung'); return Response.json({ a: isi }); }) as typeof fetch;
  let t = 1_000_000; const baca = () => petaArah(e, t);
  assert.deepEqual(await baca(), { [P]: MB });
  for (let i = 0; i < 20; i++) { t += 1; await baca(); }
  assert.equal(alamat.length, 1);
  isi = {}; t += SEGAR + 1;
  assert.deepEqual(await baca(), {}, 'pembukaan pertama sesudah tombol ditekan sudah mengikuti');
  assert.equal(alamat.length, 2); assert.notEqual(alamat[0], alamat[1], 'salinan di tepi jaringan tidak terbaca lagi');
  isi = { [P]: MB }; t += SEGAR + 1; await baca(); mode = 'mati'; t += SEGAR + 1;
  assert.deepEqual(await baca(), { [P]: MB }, 'gangguan sebentar: keadaan terakhir dipertahankan');
  t += TAHAN;
  assert.deepEqual(await baca(), {}, 'gangguan lama: situs terbuka seperti biasa');
  aturIngatan(null); assert.deepEqual(await petaArah(e, t), {});
  assert.deepEqual(await petaArah({ ...e, CANONICAL_HOST: '' }), {});
});

test('hanya pusat yang dialihkan: alamat lembaga melayani semuanya sendiri tanpa tautan ke pusat', async () => {
  const e = env(); await ensureSeed(new Store(e.DATA));
  const mi = `https://mi.${P}`;
  assert.equal((await buka(e, `${mi}/jadwal-sholat`)).headers.get('location'), `https://${P}/jadwal-sholat`, 'biasanya dibuka di pusat');
  aturIngatan({ [P]: MB });
  for (const j of ['/', '/jadwal-sholat', '/kiblat', '/profil', '/kontak', '/pustaka', '/quran', '/kabar', '/bank-soal', '/ppdb']) {
    const r = await buka(e, mi + j); assert.equal(r.status, 200, j);
    const h = await r.text();
    assert.doesNotMatch(h, new RegExp(`href="https://${P.replace(/\./g, '\\.')}(?:/|")`), `${j} tidak menaut ke pusat`);
  }
  assert.equal((await buka(e, `${mi}/lembaga/ra-al-huda`)).headers.get('location'), `https://ra.${P}/`);
  assert.equal((await buka(e, `https://pmbm.${P}/`)).headers.get('location'), '/portal/pmbm');
  aturIngatan({ [`ra.${P}`]: MB });
  assert.equal((await buka(e, `${mi}/jadwal-sholat`)).status, 302, 'lembaga lain yang dialihkan tidak mengubah MI');
});

test('portal memberi tahu pengelola yang alamatnya sedang dialihkan', async () => {
  const e = env(); const store = new Store(e.DATA); await ensureSeed(store);
  const kue = async (peran: 'super' | 'lembaga', units: string[]) => {
    const u = await createUser(store, { nama: `Uji ${peran}${units}`, peran, units, pin: '40917', pepper: 'p', wajibGanti: false });
    const b = b64url(new TextEncoder().encode(JSON.stringify({ u: u.id, v: u.sv, x: Date.now() + 3_600_000 })));
    return `__Host-yp=${b}.${await hmac(RAHASIA, b)}`;
  };
  aturIngatan({ [P]: MB, [`mi.${P}`]: MB });
  const lihat = async (k: string) => (await buka(e, `https://${P}/portal`, { cookie: k })).text();
  const s = await lihat(await kue('super', [])), m = await lihat(await kue('lembaga', ['mi-al-huda'])), r = await lihat(await kue('lembaga', ['ra-al-huda']));
  assert.ok(s.includes(`Alamat ${P} sedang dibuka ke mediabahari.id`) && s.includes(`Alamat mi.${P} sedang`));
  assert.ok(m.includes(`Alamat mi.${P} sedang`) && !m.includes(`Alamat ${P} sedang`));
  assert.ok(!r.includes('sedang dibuka ke'));
});

test('kunci login: semua pintu tertutup, sesi yang sudah masuk berhenti, halaman umum tetap utuh', async () => {
  const e = env(); const store = new Store(e.DATA); await ensureSeed(store);
  const u = await createUser(store, { nama: 'Uji Super', peran: 'super', units: [], pin: '40917', pepper: 'p', wajibGanti: false });
  const b = b64url(new TextEncoder().encode(JSON.stringify({ u: u.id, v: u.sv, x: Date.now() + 3_600_000 }))), kue = `__Host-yp=${b}.${await hmac(RAHASIA, b)}`;
  aturIngatan({}, Date.now(), false);
  assert.equal((await buka(e, `https://${P}/portal`, { cookie: kue })).status, 200);
  assert.match(await (await buka(e, `https://${P}/`)).text(), /data-logo-ketuk/);
  aturIngatan({}, Date.now(), true);
  for (const s of [`https://${P}`, `https://mi.${P}`]) for (const j of ['/masuk', '/portal', '/portal/k/kabar', '/portal/pmbm', '/siswa', '/siswa/bank-soal', '/guru']) {
    const r = await buka(e, s + j, { cookie: kue }), h = await r.text();
    assert.equal(r.status, 503, s + j); assert.equal(r.headers.get('cache-control'), 'no-store'); assert.ok(h.includes('Login sedang ditutup') && !h.includes('data-pin-form') && !h.includes('Uji Super'), s + j);
  }
  for (const j of ['/', '/masuk', '/portal/pmbm']) assert.equal((await buka(e, `https://pmbm.${P}${j}`, { cookie: kue })).status, 503, `pmbm${j}`);
  assert.equal((await buka(e, `https://pmbm.${P}/api/health`)).status, 200);
  const j = await buka(e, `https://${P}/portal/notif`, { cookie: kue, accept: 'application/json' }); assert.equal(j.status, 503); assert.deepEqual(((await j.json()) as { error: string }).error, 'login-ditutup');
  for (const p of ['/masuk', '/siswa/masuk', '/guru/masuk', '/guru/pin', '/portal/pmbm/jalur', '/masuk/pasang']) {
    const r = await situs.fetch(new Request(`https://${P}${p}`, { method: 'POST', headers: { cookie: kue, 'sec-fetch-site': 'same-origin', 'content-type': 'application/x-www-form-urlencoded' }, body: 'u=x&k=00000' }) as never, e, { waitUntil() {}, passThroughOnException() {} } as unknown as ExecutionContext);
    assert.equal(r.status, 503, p); assert.equal(r.headers.get('set-cookie'), null, p);
  }
  for (const j of ['/', '/ppdb', '/kabar', '/bank-soal', '/kontak']) {
    const r = await buka(e, `https://${P}${j}`, { cookie: kue }), h = await r.text();
    assert.equal(r.status, 200, j); assert.ok(!h.includes('data-logo-ketuk') && !/href="\/(?:siswa|masuk|portal|guru)"/.test(h), `${j}: ketuk logo dan tautan login tidak ada`);
  }
  assert.ok(!(await (await buka(e, `https://mi.${P}/manifest.webmanifest`)).text()).includes('/portal'));
  aturIngatan({}, Date.now(), false);
  assert.equal((await buka(e, `https://${P}/portal`, { cookie: kue })).status, 200, 'dibuka lagi: sesi lama berlaku kembali');
});

test('kunci login: bawaannya terkunci, mengikuti tombol, dan tidak terbuka sendiri saat Media Bahari tidak terbaca', async () => {
  const e = env(); const store = new Store(e.DATA); let isi: unknown = null;
  globalThis.fetch = (async () => { if (!isi) throw new Error('tidak terhubung'); return Response.json(isi); }) as typeof fetch;
  let t = 5_000_000; const lagi = async () => { t += SEGAR + 1; await petaArah(e, t); return terkunci(); };
  assert.equal(terkunci(), false); assert.equal(await lagi(), true, 'belum ada kabar sama sekali: terkunci');
  isi = { a: {} }; assert.equal(await lagi(), true, 'belum pernah dibuka: terkunci');
  isi = { a: {}, kunci: false }; assert.equal(await lagi(), false); assert.deepEqual(((await store.get(K_KUNCI)) as { tutup: boolean }).tutup, false);
  isi = null; t += TAHAN; assert.equal(await lagi(), false, 'gangguan: tetap seperti terakhir');
  aturIngatan(null); assert.equal(await lagi(), false, 'isolat baru saat gangguan membaca yang tersimpan');
  isi = { a: {}, kunci: true }; assert.equal(await lagi(), true);
  isi = null; aturIngatan(null); assert.equal(await lagi(), true, 'terkunci tetap terkunci walaupun Media Bahari mati');
});

test('portal Kelas: keadaan sembilan kelas, PIN wali diatur ulang, hanya untuk pimpinan', async () => {
  const e = env(); const store = new Store(e.DATA); await ensureSeed(store); aturIngatan({}, Date.now(), false, ['4mi']);
  const kue = async (peran: 'super' | 'lembaga') => {
    const u = await createUser(store, { nama: `Uji ${peran} kelas`, peran, units: peran === 'super' ? [] : ['mi-al-huda'], pin: peran === 'super' ? '40927' : '40928', pepper: 'p', wajibGanti: false });
    const b = b64url(new TextEncoder().encode(JSON.stringify({ u: u.id, v: u.sv, x: Date.now() + 3_600_000 }))); return `__Host-yp=${b}.${await hmac(RAHASIA, b)}`;
  };
  const s = await kue('super'), m = await kue('lembaga');
  const kirim = (k: string, kelas: string) => situs.fetch(new Request(`https://${P}/portal/kelas`, { method: 'POST', headers: { cookie: k, 'sec-fetch-site': 'same-origin', origin: `https://${P}` }, body: new URLSearchParams({ k: kelas }) }) as never, e, { waitUntil() {}, passThroughOnException() {} } as unknown as ExecutionContext);
  const h = await (await buka(e, `https://${P}/portal/kelas`, { cookie: s })).text();
  assert.equal((h.match(/<tr><td><a href="https:\/\/\dm/g) ?? []).length, 9); assert.equal((h.match(/PIN awal, belum pernah masuk/g) ?? []).length, 6, 'enam kelas MI yang masih kosong'); assert.match(h, /href="\/portal\/kelas" aria-current/);
  assert.equal((await buka(e, `https://${P}/portal/kelas`, { cookie: m })).status, 403); assert.equal((await kirim(m, '7mts')).status, 403);
  const mts = await (await kirim(s, '7mts')).text(); assert.match(mts, /PIN baru wali Kelas 7 MTs: <b[^>]*>\d{6}<\/b>/);
  assert.ok(!/<b[^>]*>\d{6}<\/b>/.test(await (await buka(e, `https://${P}/portal/kelas`, { cookie: s })).text()), 'PIN hanya tampil sekali');
  assert.match(await (await kirim(s, '2mi')).text(), /kembali memakai PIN awal/); assert.match(await (await kirim(s, '5xx')).text(), /Kelas tidak dikenal/);
  aturIngatan(null);
});
