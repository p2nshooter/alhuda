/**
 * Kehadiran pengunjung (src/data/kunjungan.ts): halaman dibuka, detak „sedang online“, aplikasi dipasang. Hanya dari situs
 * ini sendiri (asal sama), tanpa IP, tanpa batas laju KV (setiap tulisan milik satu pengunjung, jadi tidak ada kunci panas).
 */
import { Hono } from 'hono';
import { getCookie, setCookie } from 'hono/cookie';
import type { HonoEnv } from '../lib/session.ts';
import { asalSama } from '../lib/session.ts';
import { b64url } from '../lib/crypto.ts';
import { bacaUa, catatHadir, PENGUNJUNG, VID_RE } from '../data/kunjungan.ts';

export const kunjungan = new Hono<HonoEnv>();

kunjungan.post('/api/hadir', async (c) => {
  const kosong = () => c.body(null, 204, { 'cache-control': 'no-store' });
  if (!asalSama(c)) return kosong();
  const ciri = bacaUa(c.req.header('user-agent') ?? '');
  if (!ciri) return kosong();
  let j: { j?: unknown; pwa?: unknown } = {};
  try { j = (await c.req.json()) as typeof j; } catch { /* badan kosong = buka */ }
  const jenis = j.j === 'pasang' ? 'pasang' : j.j === 'detak' ? 'detak' : 'buka';
  let v = getCookie(c, PENGUNJUNG) ?? '';
  if (!VID_RE.test(v)) {
    v = b64url(crypto.getRandomValues(new Uint8Array(18)));
    setCookie(c, PENGUNJUNG, v, { path: '/', secure: true, httpOnly: true, sameSite: 'Lax', maxAge: 400 * 86_400 });
  }
  const kerja = catatHadir(c.get('store'), v, ciri, jenis, j.pwa === true).catch(() => 0);
  try { c.executionCtx.waitUntil(kerja); } catch { await kerja; }
  return kosong();
});
