import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BASI, denganSinggahan, kunciSinggah, SEGAR, type Lemari } from '../src/lib/singgah.ts';
import { rencana } from '../scripts/alamat.mjs';

const lemari = () => { const m = new Map<string, Response>(); return { m, match: async (k: Request) => m.get(k.url)?.clone(), put: async (k: Request, r: Response) => { m.set(k.url, r); } } satisfies Lemari & { m: Map<string, Response> }; };
const hal = (isi: string, h: Record<string, string> = {}) => new Response(isi, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=60', ...h } });

test('singgahan: sekali render untuk banyak pengunjung, diperbarui di belakang, dan cadangan saat gangguan', async () => {
  const L = lemari(); let n = 0, kini = 1_000_000, rusak = false; const antre: Promise<unknown>[] = [];
  const buka = (cookie = '', q = '') => denganSinggahan(new Request(`https://yapida.sch.id/${q}`, { headers: cookie ? { cookie } : {} }), 'v1', L, async () => { if (rusak) throw new Error('R2 mati'); return hal(`versi ${++n}`); }, (p) => { antre.push(p); }, () => kini);
  const teks = async (r: Response) => { const t = await r.text(); await Promise.all(antre.splice(0)); return t; };
  assert.equal(await teks(await buka()), 'versi 1');
  for (let i = 0; i < 50; i++) assert.equal(await teks(await buka('', '?fbclid=abc')), 'versi 1');
  assert.equal(n, 1);
  assert.equal(await teks(await buka('__Host-yp=x')), 'versi 2', 'pengelola selalu melihat yang terbaru');
  kini += SEGAR + 1;
  const r = await buka(); assert.equal(r.headers.get('x-singgah'), 'diperbarui'); assert.equal(await teks(r), 'versi 1');
  assert.equal(await teks(await buka()), 'versi 3');
  kini += BASI + 1; rusak = true;
  const c = await buka(); assert.equal(c.headers.get('x-singgah'), 'cadangan'); assert.equal(c.headers.get('cache-control'), 'public, max-age=60'); assert.equal(await teks(c), 'versi 3');
  await assert.rejects(buka('', '?hal=2'));
});

test('singgahan: portal, sesi, kiriman, dan jawaban pribadi tidak pernah disimpan', async () => {
  const k = (p: string, o: RequestInit = {}) => kunciSinggah(new Request(`https://mi.yapida.sch.id${p}`, o), 'v');
  for (const p of ['/portal', '/portal/pmbm', '/masuk', '/siswa', '/api/hadir', '/f/2026/12/a.jpg', '/sw.js']) assert.equal(k(p), null, p);
  for (const n of ['yp', 'ypk', 'ysw']) assert.equal(k('/', { headers: { cookie: `a=1; __Host-${n}=abc` } }), null);
  assert.equal(k('/', { method: 'POST' }), null);
  assert.ok(k('/', { headers: { cookie: '__Host-ypv=pengunjung' } }));
  assert.notEqual(k('/')!.url, kunciSinggah(new Request('https://yapida.sch.id/'), 'v')!.url, 'tiap alamat punya salinan sendiri');
  const L = lemari();
  for (const r of [hal('a', { 'cache-control': 'no-store' }), hal('b', { 'set-cookie': 'x=1' }), new Response('c', { status: 404, headers: { 'content-type': 'text/html', 'cache-control': 'public, max-age=60' } })]) await denganSinggahan(new Request('https://yapida.sch.id/x'), 'v', L, async () => r, () => undefined);
  assert.equal(L.m.size, 0);
});

test('alamat: wildcard sekali saja, layanan lain dikecualikan, catatan lama tidak pernah diubah', () => {
  const D = 'yapida.sch.id', c = (name: string, type: string, content: string, proxied = false) => ({ name: name ? `${name}.${D}` : D, type, content, proxied });
  const awal = rencana(D, [c('', 'AAAA', '100::', true), c('', 'MX', 'mx1.contoh'), c('media', 'CNAME', 'public.r2.dev', true), c('toko', 'CNAME', 'x.contoh', true), c('luar', 'A', '1.2.3.4')], []);
  assert.deepEqual(awal, { buat: [`*.${D}`], tanpaWorker: [`media.${D}/*`, `toko.${D}/*`], bentrok: [], pola: [`*.${D}/*`] });
  const lagi = rencana(D, [c('*', 'AAAA', '100::', true), c('toko', 'CNAME', 'x.contoh', true)], [{ pattern: `media.${D}/*` }, { pattern: `toko.${D}/*` }]);
  assert.deepEqual([lagi.buat, lagi.tanpaWorker], [[], []]);
  const asing = rencana(D, [c('*', 'A', '5.6.7.8', true), c('mi', 'CNAME', 'y.contoh', true)], []);
  assert.ok(!asing.buat.includes(`*.${D}`) && !asing.buat.includes(`mi.${D}`) && asing.buat.includes(`ra.${D}`));
  assert.deepEqual(asing.bentrok, [`mi.${D}`]);
  assert.ok(!asing.pola.includes(`*.${D}/*`));
});
