/* Statistik pengunjung & perangkat (pemilik 26 Nov & 1 Des 2026): online, harian, mingguan, bulanan, tahunan, perangkat yang
 * memasang aplikasi — hanya untuk Super Admin & Ketua Yayasan; semua di R2, tanpa IP, tanpa kunci panas. */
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
import { bacaUa, catatHadir, hariWib, ringkasan, tutupHari } from '../src/data/kunjungan.ts';

const PUB = new URL('../public/', import.meta.url).pathname;
const ASSETS = { fetch: async (req: Request) => { try { return new Response(fs.readFileSync(PUB + new URL(req.url).pathname.replace(/^\/+/, ''))); } catch { return new Response('tidak ada', { status: 404 }); } } } as unknown as Fetcher;
const RAHASIA = 'rahasia-uji-0123456789abcdef';
const env = (): Env => ({ DATA: new FakeR2() as unknown as R2Bucket, MEDIA: new FakeR2() as unknown as R2Bucket, ASSETS, CANONICAL_HOST: 'yapida.sch.id', SESSION_SECRET: RAHASIA });
const minta = (e: Env, path: string, init: RequestInit = {}) => worker.fetch(new Request(`https://yapida.sch.id${path}`, { redirect: 'manual', ...init }) as never, e, { waitUntil() {}, passThroughOnException() {} } as unknown as ExecutionContext);
async function akun(e: Env, peran: Peran) {
  const store = new Store(e.DATA);
  await ensureSeed(store);
  const u = await createUser(store, { nama: `Uji ${peran}`, peran, units: peran === 'kepala' ? ['mi-al-huda'] : [], pin: '40917', pepper: 'p', wajibGanti: false });
  const body = b64url(new TextEncoder().encode(JSON.stringify({ u: u.id, v: u.sv, x: Date.now() + 3_600_000 })));
  return `__Host-yp=${body}.${await hmac(RAHASIA, body)}`;
}
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';
const IPAD = 'Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const WIN = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0';
const V = (n: number) => `pengunjung-uji-${String(n).padStart(6, '0')}`;

test('pengenal perangkat: ponsel/tablet/komputer, sistem operasi, peramban; bot tidak dihitung', () => {
  assert.deepEqual(bacaUa(ANDROID), { p: 'ponsel', o: 'Android', b: 'Chrome', w: 0 });
  assert.deepEqual(bacaUa(IPAD), { p: 'tablet', o: 'iOS', b: 'Safari', w: 0 });
  assert.deepEqual(bacaUa(WIN), { p: 'komputer', o: 'Windows', b: 'Edge', w: 0 });
  assert.equal(bacaUa('Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'), null);
  assert.equal(bacaUa(''), null);
});

test('satu pengunjung dihitung sekali per hari; detak online; pemasangan aplikasi sekali per perangkat', async () => {
  const store = new Store(new FakeR2() as unknown as R2Bucket);
  const c = bacaUa(ANDROID)!;
  assert.equal(await catatHadir(store, V(1), c, 'buka', false), 2);
  assert.equal(await catatHadir(store, V(1), c, 'buka', false), 1, 'buka kedua di hari yang sama hanya memperbarui detak');
  assert.equal(await catatHadir(store, V(1), c, 'detak', false), 1);
  assert.equal(await catatHadir(store, V(1), c, 'pasang', false), 2);
  assert.equal(await catatHadir(store, V(1), c, 'buka', true), 1, 'perangkat terpasang tidak dihitung dua kali');
  assert.equal(await catatHadir(store, 'pendek', c, 'buka', false), 0, 'cookie tidak sah diabaikan');
  const r = await ringkasan(store);
  assert.equal(r.online, 1);
  assert.equal(r.hari, 1);
  assert.equal(r.terpasang, 1);
  assert.deepEqual(r.terpasangPerangkat, { ponsel: 1 });
});

test('rekap: hari WIB yang lewat ditutup cron; mingguan/bulanan/tahunan menghitung pengunjung berbeda', async () => {
  const store = new Store(new FakeR2() as unknown as R2Bucket);
  const now = Date.now();
  const kemarin = now - 86_400_000;
  const lusa = now - 2 * 86_400_000;
  for (const n of [1, 2, 3]) await catatHadir(store, V(n), bacaUa(ANDROID)!, 'buka', false, lusa);
  for (const n of [3, 4]) await catatHadir(store, V(n), bacaUa(WIN)!, 'buka', false, kemarin);
  for (const n of [4, 5]) await catatHadir(store, V(n), bacaUa(IPAD)!, 'buka', n === 5, now);
  const tutup = await tutupHari(store, now);
  assert.equal(tutup.length, 3, `tiga hari terakhir ditutup (termasuk hari kosong): ${tutup.join(' · ')}`);
  assert.ok(tutup.includes(`${hariWib(kemarin)}: 2`) && tutup.includes(`${hariWib(lusa)}: 3`), tutup.join(' · '));
  assert.deepEqual(await tutupHari(store, now), [], 'hari yang sudah ditutup tidak dihitung ulang');
  const r = await ringkasan(store, now);
  assert.equal(r.hari, 2);
  assert.equal(r.minggu, 5, 'lima pengunjung berbeda dalam 7 hari');
  const hari = (ms: number) => hariWib(ms);
  const sebulan = [lusa, kemarin].filter((ms) => hari(ms).slice(0, 7) === hari(now).slice(0, 7));
  const vidBulan = new Set([...(sebulan.includes(lusa) ? [1, 2, 3] : []), ...(sebulan.includes(kemarin) ? [3, 4] : []), 4, 5]);
  assert.equal(r.bulan, vidBulan.size);
  assert.ok(r.tahun >= r.bulan);
  assert.equal(r.harian.length, 30);
  assert.equal(r.harian.at(-1)!.n, 2);
  assert.equal(r.harian.at(-2)!.n, 2);
  assert.equal(r.harian.at(-3)!.n, 3);
  assert.equal(r.hariIni.pwa, 1);
  assert.equal(r.terpasang, 1);
});

test('API /api/hadir: hanya dari situs sendiri, memberi cookie pengunjung, bot diabaikan', async () => {
  const e = env();
  const store = new Store(e.DATA);
  const r1 = await minta(e, '/api/hadir', { method: 'POST', headers: { 'sec-fetch-site': 'same-origin', 'user-agent': ANDROID, 'content-type': 'application/json' }, body: JSON.stringify({ j: 'buka', pwa: false }) });
  assert.equal(r1.status, 204);
  assert.match(r1.headers.get('set-cookie') ?? '', /__Host-ypv=/);
  assert.equal((await ringkasan(store)).hari, 1);
  const r2 = await minta(e, '/api/hadir', { method: 'POST', headers: { 'sec-fetch-site': 'cross-site', 'user-agent': ANDROID }, body: '{}' });
  assert.equal(r2.status, 204);
  const r3 = await minta(e, '/api/hadir', { method: 'POST', headers: { 'sec-fetch-site': 'same-origin', 'user-agent': 'Googlebot/2.1' }, body: '{}' });
  assert.equal(r3.status, 204);
  assert.equal((await ringkasan(store)).hari, 1, 'situs lain & bot tidak menambah hitungan');
});

test('portal: statistik hanya untuk Super Admin dan Ketua Yayasan', async () => {
  const e = env();
  for (const [peran, boleh] of [['super', true], ['ketua', true], ['yayasan', false], ['kepala', false]] as const) {
    const kue = await akun(e, peran);
    const r = await minta(e, '/portal/statistik', { headers: { cookie: kue } });
    const h = await r.text();
    if (boleh) {
      assert.equal(r.status, 200, peran);
      for (const t of ['Sedang online', 'Pengunjung hari ini', 'Pengunjung 7 hari', 'Pengunjung bulan ini', 'Pengunjung tahun ini', 'Perangkat memasang aplikasi']) assert.ok(h.includes(t), `${peran}: ${t}`);
      assert.ok(h.includes('href="/portal/statistik"'), `${peran}: menu tampil`);
    } else {
      assert.equal(r.status, 403, peran);
      const dasbor = await (await minta(e, '/portal', { headers: { cookie: kue } })).text();
      assert.ok(!dasbor.includes('href="/portal/statistik"'), `${peran}: menu tidak tampil`);
    }
  }
});
