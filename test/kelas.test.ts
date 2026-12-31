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
  assert.match((await minta('4mi', { sebagai: 'siswa', nisn: '1234567890', sandi: 'abc123' })).teks, /CONTOH/);
  assert.match((await minta('4mi', { sebagai: 'guru', pin: '010203' })).teks, /CONTOH/);
  const umum = await app.fetch(new Request('https://4mi.yapida.sch.id/siswa/masuk', { method: 'POST' }), env);
  assert.equal(umum.status, 303);
  aturIngatan({}, Date.now(), false, []); // kelas dimatikan, kunci umum terbuka
  assert.match((await minta('4mi', { sebagai: 'siswa', nisn: '1234567890', sandi: 'abc123' })).teks, /belum dibuka/);
  assert.equal((await app.fetch(new Request('https://4mi.yapida.sch.id/siswa'), env)).status, 503);
  assert.equal(tujuan(new Request('https://4mi.yapida.sch.id/'), { '4mi.yapida.sch.id': 'https://mediabahari.id/' }, 'yapida.sch.id'), null);
  aturIngatan(null);
});
