import assert from 'node:assert/strict';
import { test } from 'node:test';
import app from '../src/index.ts';
import { aturIngatan, tujuan } from '../src/lib/arah.ts';
import type { Env } from '../src/env.ts';
import { FakeR2 } from './fake-r2.ts';

const env = { DATA: new FakeR2(), MEDIA: new FakeR2(), ASSETS: { fetch: async () => new Response('', { status: 404 }) }, CANONICAL_HOST: 'yapida.sch.id', SESSION_SECRET: 'x'.repeat(32),
  KELAS_DATA: JSON.stringify({ '4mi': { pin: '010203', siswa: [['1234567890', 'ABC123', 'CONTOH']] } }) } as unknown as Env;
const minta = async (host: string, isi?: Record<string, string>) => {
  const url = `https://${host}.yapida.sch.id/`;
  const r = await app.fetch(new Request(url, isi ? { method: 'POST', body: new URLSearchParams(isi), headers: { origin: url.slice(0, -1) } } : {}), env);
  return { status: r.status, teks: await r.text() };
};

test('pintu kelas: sakelar per kelas, terpisah dari kunci umum dan direct link', async () => {
  aturIngatan({}, Date.now(), true, ['4mi']); // kunci umum menyala, 4mi tetap bisa
  assert.match((await minta('4mi')).teks, /NISN/);
  assert.match((await minta('1mi')).teks, /belum dibuka/);
  assert.equal((await minta('4mi', { sebagai: 'siswa', nisn: '1234567890', sandi: 'salah' })).status, 400);
  assert.equal((await minta('4mi', { sebagai: 'siswa', nisn: '1234567890', sandi: 'abc123' })).status, 303);
  assert.equal((await minta('4mi', { sebagai: 'guru', pin: '010203' })).status, 303);
  const umum = await app.fetch(new Request('https://4mi.yapida.sch.id/siswa/masuk', { method: 'POST' }), env);
  assert.equal(umum.status, 303);
  aturIngatan({}, Date.now(), false, []); // kelas dimatikan, kunci umum terbuka
  assert.match((await minta('4mi', { sebagai: 'siswa', nisn: '1234567890', sandi: 'abc123' })).teks, /belum dibuka/);
  assert.equal((await app.fetch(new Request('https://4mi.yapida.sch.id/siswa'), env)).status, 503);
  assert.equal(tujuan(new Request('https://4mi.yapida.sch.id/'), { '4mi.yapida.sch.id': 'https://mediabahari.id/' }, 'yapida.sch.id'), null);
  aturIngatan(null);
});

test('guru kelas: lihat, tambah, ubah, hapus akun siswa, dan ganti PIN', async () => {
  aturIngatan({}, Date.now(), false, ['4mi']);
  const e = { ...env, DATA: new FakeR2(), KELAS_PIN: JSON.stringify({ '4mi': '040506' }) } as unknown as Env;
  const asal = 'https://4mi.yapida.sch.id';
  const kirim = (isi?: Record<string, string>, kuki = '', q = '', origin = asal) =>
    app.fetch(new Request(`${asal}/${q}`, isi ? { method: 'POST', body: new URLSearchParams(isi), headers: { origin, cookie: kuki } } : { headers: { cookie: kuki } }), e);
  const tiket = (r: Response) => r.headers.get('set-cookie')!.split(';')[0]!;
  const guru = async (isi: Record<string, string>, kuki: string) => (await kirim({ sebagai: 'guru', ...isi }, kuki)).status;
  const siswa = async (nisn: string, sandi: string) => (await kirim({ sebagai: 'siswa', nisn, sandi })).status;

  assert.equal((await kirim({ sebagai: 'guru', pin: '010203' })).status, 400); // KELAS_PIN mengalahkan PIN di KELAS_DATA
  const masuk = await kirim({ sebagai: 'guru', pin: '040506' });
  assert.equal(masuk.status, 303);
  const kuki = tiket(masuk);
  const lihat = async (k = kuki) => (await kirim(undefined, k, '?sebagai=guru')).text();
  assert.match(await lihat(), /ABC123/);
  assert.doesNotMatch(await lihat(''), /ABC123/); // tanpa tiket hanya formulir PIN

  assert.equal(await guru({ aksi: 'tambah', nama: 'DUA', nisn: '0099', sandi: 'rahasia' }, kuki), 303);
  assert.equal(await siswa('99', 'RAHASIA'), 303); // nol di depan dan huruf besar/kecil tidak dibedakan
  const murid = tiket(await kirim({ sebagai: 'siswa', nisn: '99', sandi: 'rahasia' }));
  assert.match(await (await kirim(undefined, murid)).text(), /Ruang Belajar Kelas 4 MI[\s\S]*Halo, DUA[\s\S]*latihan dikerjakan/);
  const umum = await app.fetch(new Request(`${asal}/bank-soal`, { headers: { cookie: murid } }), e);
  assert.equal(umum.headers.get('location'), '/'); // hanya soal kelasnya
  assert.doesNotMatch(await (await kirim(undefined, `${murid}x`)).text(), /Ruang Belajar/);
  assert.equal(await guru({ aksi: 'tambah', nama: 'KEMBAR', nisn: '99', sandi: 'lain1' }, kuki), 400);
  const id = /name="id" value="(m[^"]+)"/.exec(await lihat())![1]!;
  assert.equal(await guru({ aksi: 'ubah', id, nama: 'DUA', nisn: '0099', sandi: 'BARU99' }, kuki), 303);
  assert.equal(await siswa('99', 'rahasia'), 400);
  assert.equal(await siswa('99', 'baru99'), 303);
  assert.equal(await guru({ aksi: 'hapus', id }, ''), 400); // tanpa tiket tidak bisa
  assert.equal((await kirim({ sebagai: 'guru', aksi: 'hapus', id }, kuki, '', 'https://lain.example')).status, 403);
  assert.equal(await siswa('99', 'baru99'), 303);
  assert.equal(await guru({ aksi: 'hapus', id }, kuki), 303);
  assert.equal(await siswa('99', 'baru99'), 400);

  const ganti = await kirim({ sebagai: 'guru', aksi: 'pin', pin: '778899' }, kuki);
  assert.equal(ganti.status, 303);
  assert.doesNotMatch(await lihat(), /ABC123/); // tiket lama mati
  assert.match(await lihat(tiket(ganti)), /ABC123/);
  assert.equal((await kirim({ sebagai: 'guru', pin: '040506' })).status, 400);
  assert.equal((await kirim({ sebagai: 'guru', pin: '778899' })).status, 303);
  aturIngatan(null);
});
