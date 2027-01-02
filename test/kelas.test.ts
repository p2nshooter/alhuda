import assert from 'node:assert/strict';
import { test } from 'node:test';
import app from '../src/index.ts';
import { aturIngatan, PEMELIHARAAN, tujuan } from '../src/lib/arah.ts';
import { jalurKelas } from '../src/lib/host.ts';
import { PIN_AWAL } from '../src/data/kelas.ts';
import type { Env } from '../src/env.ts';
import { FakeR2 } from './fake-r2.ts';

const env = { DATA: new FakeR2(), MEDIA: new FakeR2(), ASSETS: { fetch: async () => new Response('', { status: 404 }) }, CANONICAL_HOST: 'yapida.sch.id', SESSION_SECRET: 'x'.repeat(32),
  KELAS_DATA: JSON.stringify({ '4mi': { pin: '010203', siswa: [['1234567890', 'ABC123', 'CONTOH']] } }) } as unknown as Env;
const minta = async (host: string, isi?: Record<string, string>, jalur = '/') => {
  const asal = `https://${host}.yapida.sch.id`;
  const r = await app.fetch(new Request(asal + jalur, { redirect: 'manual', ...(isi ? { method: 'POST', body: new URLSearchParams(isi), headers: { origin: asal } } : {}) }), env);
  return { status: r.status, ke: r.headers.get('location'), teks: await r.text() };
};

test('pintu kelas: sakelar per kelas, terpisah dari kunci umum dan direct link', async () => {
  aturIngatan({}, Date.now(), true, ['4mi']); // kunci umum menyala, 4mi tetap bisa
  assert.match((await minta('4mi')).teks, /NISN/);
  assert.match((await minta('1mi')).teks, /belum dibuka/);
  assert.equal((await minta('4mi', { sebagai: 'siswa', nisn: '1234567890', sandi: 'salah' })).status, 400);
  const masuk = await minta('4mi', { sebagai: 'siswa', nisn: '1234567890', sandi: 'abc123' });
  assert.deepEqual([masuk.status, masuk.ke], [303, '/belajar']);
  assert.equal((await minta('4mi', { sebagai: 'guru', pin: '999999' })).status, 400);
  assert.deepEqual([(await minta('4mi', { sebagai: 'guru', pin: '010203' })).ke, (await minta('4mi', undefined, '/?sebagai=guru')).status], ['/kelas', 200]);
  aturIngatan({}, Date.now(), false, []); // kelas dimatikan, kunci umum terbuka
  assert.match((await minta('4mi', { sebagai: 'siswa', nisn: '1234567890', sandi: 'abc123' })).teks, /belum dibuka/);
  for (const j of ['/kelas', '/belajar/tugas', '/siswa', '/api/soal/x/nilai']) assert.equal((await minta('4mi', undefined, j)).ke, '/', j);
  const ke = (j: string, p = {}) => tujuan(new Request(`https://4mi.yapida.sch.id${j}`), p, 'yapida.sch.id'), MB = 'https://mediabahari.id/';
  assert.equal(ke('/'), PEMELIHARAAN, 'mati tanpa tujuan: tulisan maintenance'); assert.equal(ke('/belajar'), PEMELIHARAAN); assert.equal(ke('/assets/kelas.css'), null);
  assert.equal(ke('/', { '4mi.yapida.sch.id': MB }), MB, 'mati dengan tujuan: dibuka ke sana');
  aturIngatan({}, Date.now(), false, ['4mi']);
  assert.equal(ke('/', { '4mi.yapida.sch.id': MB }), null, 'menyala: selalu normal');
  aturIngatan(null);
});

test('alamat kelas hanya berisi aplikasi kelas', async () => {
  aturIngatan({}, Date.now(), false, ['4mi']);
  assert.equal(jalurKelas('/kelas/nilai', true), ''); assert.equal(jalurKelas('/bank-soal/b-mi4-fikih-ganjil-pas', true), '/belajar/latihan/b-mi4-fikih-ganjil-pas');
  for (const j of ['/siswa/masuk', '/guru', '/portal/k/kabar', '/masuk']) assert.equal((await minta('4mi', undefined, j)).ke, '/', j);
  assert.equal((await minta('4mi', undefined, '/kabar')).ke, 'https://mi.yapida.sch.id/kabar');
  assert.equal((await minta('4mi', undefined, '/kelas')).ke, '/?sebagai=guru'); // tanpa sesi
  assert.equal((await minta('4mi', undefined, '/belajar')).ke, '/');
  const m = JSON.parse((await minta('4mi', undefined, '/manifest.webmanifest')).teks) as { short_name: string; start_url: string };
  assert.deepEqual([m.short_name, m.start_url], ['Kelas 4 MI', '/']);
  const sw = (await minta('4mi', undefined, '/sw.js')).teks;
  assert.match(sw, /aplikasi kelas/); assert.doesNotMatch(sw, /caches\.open\(V\)\.then\(c=>c\.put\(e\.request,cp\)/); // halaman siswa tidak pernah disimpan
  new Function(sw.replace(/self\./g, 'globalThis.x?.'));
  const pusat = await app.fetch(new Request('https://yapida.sch.id/kelas'), env);
  assert.equal(pusat.status, 404);
  aturIngatan(null);
});

test('kelas MI baru: PIN awal hanya membuka halaman buat PIN, lalu daftar siswa dari RDM langsung tampil dan siswa bisa masuk', async () => {
  aturIngatan({}, Date.now(), false, ['2mi', '4mi', '7mts']);
  const e2 = { ...env, DATA: new FakeR2() } as unknown as Env, asal = 'https://2mi.yapida.sch.id'; let kue = '';
  const buka = async (jalur: string, isi?: Record<string, string>) => {
    const r = await app.fetch(new Request(asal + jalur, { redirect: 'manual', headers: { cookie: kue, origin: asal }, ...(isi ? { method: 'POST', body: new URLSearchParams(isi) } : {}) }), e2);
    for (const c of r.headers.getSetCookie()) if (/^__Host-ykg=/.test(c)) kue = c.split(';')[0]!;
    return { status: r.status, ke: r.headers.get('location'), teks: await r.text() };
  };
  assert.equal((await buka('/', { sebagai: 'guru', pin: PIN_AWAL })).ke, '/kelas');
  for (const j of ['/kelas', '/kelas/siswa', '/kelas/siswa/unggah', '/kelas/pengaturan', '/kelas/panduan']) assert.equal((await buka(j)).ke, '/kelas/pin', j);
  assert.equal((await buka('/kelas/siswa', { nama: 'X', nisn: '1' })).ke, '/kelas/pin', 'belum boleh mengisi apa pun');
  const hal = await buka('/kelas/pin'); assert.equal(hal.status, 200); assert.match(hal.teks, /Buat PIN Anda/); assert.ok(!hal.teks.includes(PIN_AWAL));
  for (const [pin, ulang, pesan] of [['12345', '12345', /6 angka/], [PIN_AWAL, PIN_AWAL, /mudah ditebak/], ['777777', '777777', /mudah ditebak/], ['987654', '987654', /mudah ditebak/], ['204816', '204817', /belum sama/]] as [string, string, RegExp][]) { const r = await buka('/kelas/pin', { wali: 'Bu Contoh, S.Pd.', pin, ulang }); assert.equal(r.status, 400, pin); assert.match(r.teks, pesan); }
  assert.equal((await buka('/kelas/pin', { wali: 'Bu Contoh, S.Pd.', pin: '204816', ulang: '204816' })).ke, '/kelas/siswa/unggah?ok=pin');
  assert.match((await buka('/kelas')).teks, /Bu Contoh, S\.Pd\./);
  assert.equal((await buka('/kelas/pin')).ke, '/kelas/pengaturan');
  const unggah = await buka('/kelas/siswa/unggah', { tempel: 'No\tNISN\tNama Siswa\tL/P\n1\t0161234567\tANDI CONTOH\tL\n2\t0161234568\tCITRA CONTOH\tP' });
  assert.equal(unggah.ke, '/kelas/siswa/selesai?t=2&u=0&l=0&k=no.n.nama.jk');
  const daftar = (await buka(unggah.ke!)).teks; assert.match(daftar, /2 siswa ditambahkan\. Kolom yang terbaca: NISN, Nama, Jenis kelamin\./); assert.ok(daftar.includes('ANDI CONTOH') && daftar.includes('0161234567'));
  const sandi = /0161234568<\/td><td><code>([A-Z0-9]{6})<\/code>/.exec(daftar)![1]!;
  assert.equal((await buka('/kelas/siswa/unggah', { tempel: 'Nama;NISN;Ayah\nCITRA CONTOH;161234568;HASAN' })).ke, '/kelas/siswa/selesai?t=0&u=1&l=0&k=nama.n.ayah', 'diunggah lagi: diperbarui, tidak ganda');
  assert.equal((await buka('/kelas/siswa/unggah', { tempel: 'Nama;Kelas\nDEWI CONTOH;5A' })).status, 400, 'daftar kelas lain ditolak');
  kue = ''; assert.equal((await buka('/', { sebagai: 'guru', pin: PIN_AWAL })).status, 400, 'PIN awal tidak berlaku lagi');
  assert.equal((await buka('/', { sebagai: 'siswa', nisn: '0161234568', sandi })).ke, '/belajar');
  // Kelas yang sudah berisi siswa dan kelas MTs tidak pernah memakai PIN awal.
  assert.equal((await minta('4mi', { sebagai: 'guru', pin: PIN_AWAL })).status, 400); assert.equal((await minta('7mts', { sebagai: 'guru', pin: PIN_AWAL })).status, 400);
  aturIngatan(null);
});
