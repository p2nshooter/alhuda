import assert from 'node:assert/strict';
import { test } from 'node:test';
import app from '../src/index.ts';
import { aturIngatan, tujuan } from '../src/lib/arah.ts';
import { jalurKelas } from '../src/lib/host.ts';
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
  assert.equal(tujuan(new Request('https://4mi.yapida.sch.id/'), { '4mi.yapida.sch.id': 'https://mediabahari.id/' }, 'yapida.sch.id'), null);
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
