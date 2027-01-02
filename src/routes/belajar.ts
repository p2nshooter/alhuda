/**
 * Sesi siswa dari pintu kelas (pemilik, 1 Jan 2027: „klo kelas 4 munculi soalnya husus kelas 4“): kuki sendiri di alamat kelas.
 * Halamannya di kelas-siswa.ts.
 */
import { getCookie, setCookie } from 'hono/cookie';
import type { Ctx } from '../lib/session.ts';
import { hmac, timingSafeEqual } from '../lib/crypto.ts';
import { kelasAktif, kelasDari } from '../lib/arah.ts';
import { akunKelas, nomor, type Murid } from '../data/kelas.ts';
import type { Dok } from '../data/koleksi.ts';

export const KUKI_SISWA = '__Host-yks';
const UMUR = 12 * 3600;
/** Nomor siswa tetap untuk penyimpanan hasil, berbentuk sama dengan id siswa data induk. */
export const idBelajar = (k: string, n: string) => `kls_${k.toUpperCase()}${nomor(n).padStart(20 - k.length, '0')}`;
const tanda = (c: Ctx, k: string, m: Murid, sampai: number) => hmac(`${c.env.SESSION_SECRET}:kelas-siswa`, `${k}|${m.n}|${m.s}|${sampai}`);

export async function beriSesiKelas(c: Ctx, k: string, m: Murid): Promise<void> {
  const sampai = Date.now() + UMUR * 1000;
  setCookie(c, KUKI_SISWA, `${sampai}.${nomor(m.n)}.${await tanda(c, k, m, sampai)}`, { path: '/', secure: true, httpOnly: true, sameSite: 'Lax', maxAge: UMUR });
}

/** Siswa yang sedang masuk. Sesi berhenti bila kelas dimatikan, siswanya dihapus, atau passwordnya diganti guru. */
export async function muridKelas(c: Ctx): Promise<{ k: string; m: Murid; siswa: Murid[] } | null> {
  const k = kelasDari(new URL(c.req.url).host), [s, n, t] = (getCookie(c, KUKI_SISWA) ?? '').split('.'), sampai = Number(s);
  if (!k || !n || !t || !kelasAktif(k) || !c.env.SESSION_SECRET || !(sampai > Date.now())) return null;
  const siswa = (await akunKelas(c.env, c.get('store'), k)).siswa, m = siswa.find((x) => nomor(x.n) === n);
  return m && timingSafeEqual(t, await tanda(c, k, m, sampai)) ? { k, m, siswa } : null;
}

/** Siswa pintu kelas dalam bentuk data induk, untuk bank soal dan hasil latihan. */
export const dokMurid = (k: string, m: Murid): Dok => ({ id: idBelajar(k, m.n), judul: m.nama, unit: k.endsWith('mts') ? 'mts-al-huda' : 'mi-al-huda', d: { tingkat: k[0], rombel: '1', statusSiswa: 'aktif' } }) as unknown as Dok;
export async function sesiKelas(c: Ctx): Promise<Dok | null> { const x = await muridKelas(c); return x && dokMurid(x.k, x.m); }
