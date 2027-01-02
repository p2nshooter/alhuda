/**
 * Direct link (pemilik, 31 Des 2026: „klo sy aktifin semua link yapida mengarah ke mediabahari.id“, lalu „di spill aja … misal mau
 * matiin yg mana atau direct link yg mi.yapida“). Tombolnya di portal Media Bahari, menu Direct link; tiap alamat (pusat, mi., ra., …)
 * punya tombol dan tujuan sendiri. Worker ini hanya membaca daftar yang sedang menyala.
 *
 * - Pengalihan sementara (302, tidak disimpan peramban): dimatikan, alamatnya kembali seperti semula.
 * - Portal, halaman masuk, siswa, guru, pendaftaran murid, pemeriksaan sertifikat, dan berkas teknis tidak pernah dialihkan.
 * - Arti tombolnya sama di seluruh menu (pemilik, 2 Jan 2027): Nyalakan = website normal, Matikan = tampil sesuai arahan, yaitu dibuka
 *   ke tujuan yang ditulis atau menampilkan tulisan maintenance. Link kelas ikut aturan yang sama.
 * - Hanya pusat yang dialihkan: alamat lembaga tetap utuh. Halaman yang biasanya mereka ambil dari pusat dibuka di alamat mereka
 *   sendiri (index.ts), supaya tidak ada tautan yang ikut terlempar.
 * - Daftarnya tidak terbaca: keadaan terakhir dipakai paling lama sepuluh menit, sesudahnya situs terbuka seperti biasa.
 *
 * Kunci login (pemilik, 31 Des 2026: „1 tombol … untuk matiin semua username dan password, jd g ada yg bisa login“, „tombol 3x jg
 * mati“, „defoultnya matiin semua nya, sebelum sy nyalain“). Tombolnya di menu yang sama. Selama terkunci: halaman masuk, portal,
 * siswa, guru, dan meja panitia tertutup, sesi yang sudah masuk ikut berhenti, dan ketuk logo 3× tidak membuka apa pun.
 * Kebalikan dari direct link, kunci ini gagal ke arah tertutup: tanpa kabar dari Media Bahari, keadaan terakhir (R2) yang berlaku,
 * dan sebelum pernah dibuka artinya terkunci.
 */
import type { Env } from '../env.ts';
import { KELAS, SUB_PANITIA, subUntuk } from './host.ts';
import { Store } from './store.ts';

export type Peta = Record<string, string>;
const SUMBER = 'https://mediabahari.id/arah.json';
export const SEGAR = 5_000;
export const TAHAN = 10 * 60_000;
const TETAP = /^\/(?:api\/|portal(?:\/|$)|masuk(?:\/|$)|keluar$|siswa(?:\/|$)|guru(?:\/|$)|ppdb(?:\/|$)|daftar(?:\/|$)|prestasi\/|assets\/|f\/|\.well-known\/|(?:sw\.js|manifest\.webmanifest|robots\.txt|ads\.txt|favicon\.ico)$)/;

/** Alamat yang hanya berguna sesudah masuk. */
const PINTU = /^\/(?:portal|masuk|siswa|guru)(?:\/|$)/;
export const K_KUNCI = 'k/kunci-login.json';

let ingat: { cek: number; at: number; peta: Peta; kunci: boolean; kelas?: string[]; mt?: Tulisan } | null = null;
/** Keadaan kunci yang diketahui sudah tersimpan di R2 (undefined: belum dibaca di isolat ini). */
let tersimpan: boolean | undefined;
let kelasSimpan: string[] | undefined;
/** Hanya untuk uji. */
export const aturIngatan = (peta: Peta | null, kini = Date.now(), kunci = false, kelas?: string[]) => { ingat = peta && { cek: kini, at: kini, peta, kunci, kelas }; if (!peta) { tersimpan = undefined; kelasSimpan = undefined; } };

/** Dari jawaban Media Bahari: hanya alamat milik situs ini, hanya tujuan https di alamat lain. */
export function bacaPeta(x: unknown, pusat: string): Peta {
  const a = (x as { a?: unknown } | null)?.a, p: Peta = {};
  if (!a || typeof a !== 'object') throw new Error('daftar direct link tidak dikenali');
  for (const [h, t] of Object.entries(a as Record<string, unknown>)) {
    if ((h !== pusat && !h.endsWith(`.${pusat}`)) || typeof t !== 'string' || t.length > 400) continue;
    try { const u = new URL(t); if (u.protocol === 'https:' && !u.username && !u.password && u.host !== h) p[h] = u.toString(); } catch { /* tujuan rusak: diabaikan */ }
  }
  return p;
}

async function kunciTersimpan(env: Env): Promise<boolean> {
  if (tersimpan === undefined) {
    try { const d = await new Store(env.DATA).get<{ tutup: boolean; kelas?: string[] }>(K_KUNCI); kelasSimpan = d?.kelas; tersimpan = d?.tutup !== false; } catch { return true; }
  }
  return tersimpan;
}
async function simpanKunci(env: Env, tutup: boolean, kelas: string[], kini: number): Promise<void> {
  if ((await kunciTersimpan(env)) === tutup && String(kelasSimpan) === String(kelas)) return;
  await new Store(env.DATA).put(K_KUNCI, { tutup, kelas, at: kini });
  tersimpan = tutup;
  kelasSimpan = kelas;
}

/** Kelas yang menyala: daftar `kelas` dari Media Bahari; tanpa daftar itu hanya 4mi (pemilik, 31 Des 2026). */
const bacaKelas = (x: unknown): string[] => {
  const k = (x as { kelas?: unknown } | null)?.kelas;
  return Array.isArray(k) ? k.filter((s): s is string => typeof s === 'string' && KELAS.test(s)) : ['4mi'];
};
export const kelasAktif = (k: string): boolean => (ingat?.kelas ?? ['4mi']).includes(k);

/** "4mi" dari 4mi.yapida.sch.id; kosong bila bukan alamat kelas. */
export const kelasDari = (host: string): string => { const s = host.split('.')[0]!; return KELAS.test(s) ? s : ''; };
/** Alamat kelas mengikuti sakelar kelasnya sendiri; alamat lain mengikuti kunci login umum. */
export const tutupUntuk = (host: string): boolean => { const k = kelasDari(host); return k ? !kelasAktif(k) : terkunci(); };

/** Direct link yang dihapus di Media Bahari (daftar `m`): alamatnya hanya berisi logo dan tulisan maintenance. */
export const PEMELIHARAAN = 'https://maintenance.invalid/';
/** Judul dan kalimatnya ditulis pemilik di menu yang sama (daftar `mt`); tanpa itu dipakai tulisan bawaan. */
export interface Tulisan { j: string; t: string }
const TULISAN: Tulisan = { j: 'Sedang dalam perbaikan', t: 'Halaman ini sedang kami rapikan dan akan segera dibuka kembali. Terima kasih atas kesabaran Anda.' };
const bacaTulisan = (x: unknown): Tulisan => {
  const mt = (x as { mt?: { j?: unknown; t?: unknown } } | null)?.mt, s = (v: unknown, n: number, b: string): string => (typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : b);
  return { j: s(mt?.j, 80, TULISAN.j), t: s(mt?.t, 400, TULISAN.t) };
};
const aman = (s: string): string => s.replace(/[&<>"']/g, (h) => `&#${h.charCodeAt(0)};`);
export const pemeliharaan = (x: Tulisan = ingat?.mt ?? TULISAN): Response => new Response(`<!doctype html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${aman(x.j)}</title><style>body{margin:0;min-height:100vh;min-height:100dvh;display:grid;place-content:center;justify-items:center;gap:18px;padding:32px 24px;box-sizing:border-box;text-align:center;background:radial-gradient(120% 90% at 50% 0,#0f5a47,#08352a 60%,#052019);color:#fff;font:400 17px/1.65 system-ui,sans-serif}img{width:112px;height:auto}h1{margin:0;font:700 clamp(25px,6vw,36px)/1.2 Georgia,serif;text-wrap:balance}p{margin:0;max-width:34em;color:#d8e8e1;white-space:pre-line;overflow-wrap:anywhere}i{width:64px;height:3px;border-radius:3px;background:#e3b955}</style><body><img src="/assets/logo-192.webp" alt="" width="192" height="244"><h1>${aman(x.j)}</h1><i aria-hidden="true"></i><p>${aman(x.t)}</p>`, { status: 503, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'retry-after': '3600' } });

async function ambil(env: Env, pusat: string, kini: number): Promise<Peta> {
  let baru: { peta: Peta; kunci: boolean; kelas: string[]; mt: Tulisan } | null = null;
  try {
    // Nomor di belakang alamat berganti tiap lima detik, jadi salinan lama di tepi jaringan tidak ikut terbaca.
    const r = await fetch(`${env.ARAH_URL || SUMBER}?s=${Math.floor(kini / SEGAR)}`, { signal: AbortSignal.timeout(2000) });
    if (!r.ok) throw new Error(`jawaban ${r.status}`);
    const x = await r.json();
    const peta = bacaPeta(x, pusat);
    for (const h of (x as { m?: unknown[] }).m ?? []) if (typeof h === 'string' && (h === pusat || h.endsWith(`.${pusat}`))) peta[h] = PEMELIHARAAN;
    baru = { peta, kunci: (x as { kunci?: unknown }).kunci !== false, kelas: bacaKelas(x), mt: bacaTulisan(x) };
  } catch { /* di bawah: keadaan terakhir */ }
  if (baru) {
    ingat = { cek: kini, at: kini, ...baru };
    await simpanKunci(env, baru.kunci, baru.kelas, kini).catch((e) => console.error('kunci login', e instanceof Error ? e.message : e));
  } else {
    const kunci = ingat ? ingat.kunci : await kunciTersimpan(env);
    ingat = ingat && kini - ingat.at < TAHAN ? { ...ingat, cek: kini } : { cek: kini, at: 0, peta: {}, kunci, kelas: ingat?.kelas ?? kelasSimpan };
  }
  return ingat.peta;
}

/** Daftar yang sedang berlaku. Diingat lima detik saja: begitu tombolnya ditekan, pembukaan berikutnya sudah mengikuti (pemilik, 2 Jan 2027: „masih ga fungsi“). */
export async function petaArah(env: Env, kini = Date.now()): Promise<Peta> {
  const pusat = env.CANONICAL_HOST?.trim();
  if (!pusat) return {};
  if (ingat && kini - ingat.cek < SEGAR) return ingat.peta;
  return ambil(env, pusat, kini);
}

/** Pusat sedang dialihkan: alamat lembaga melayani semuanya sendiri. */
export const pusatPindah = (pusat: string): boolean => Boolean(pusat && ingat?.peta[pusat]);
export const petaTerakhir = (): Peta => ingat?.peta ?? {};

/** Semua login sedang ditutup dari Media Bahari. */
export const terkunci = (): boolean => ingat?.kunci === true;
/** Permintaan ke pintu login atau isi di baliknya; keluar tetap boleh. */
export const pintuLogin = (path: string, sub?: string): boolean => PINTU.test(path) || sub === SUB_PANITIA;
/** Tujuan pengalihan untuk permintaan ini; null bila halamannya tetap dibuka di sini. */
export function tujuan(req: Request, peta: Peta, pusat: string): string | null {
  if (!pusat || (req.method !== 'GET' && req.method !== 'HEAD')) return null;
  const u = new URL(req.url), host = u.host === `www.${pusat}` ? pusat : u.host;
  // Link kelas yang dimatikan: ke tujuan yang ditulis pemilik untuk kelas itu, atau tulisan maintenance. Yang menyala selalu terbuka.
  const k = kelasDari(host);
  if (k) return kelasAktif(k) || /^\/(?:api\/health$|assets\/|\.well-known\/|(?:sw\.js|manifest\.webmanifest|robots\.txt|favicon\.ico)$)/.test(u.pathname) ? null : peta[host] && new URL(peta[host]!).host !== host ? peta[host]! : PEMELIHARAAN;
  if (TETAP.test(u.pathname) || host === `${SUB_PANITIA}.${pusat}`) return null;
  const slug = host === pusat ? /^\/lembaga\/([a-z0-9-]+)\/?$/.exec(u.pathname)?.[1] : undefined;
  const t = peta[host] ?? (slug ? peta[`${subUntuk(slug)}.${pusat}`] : undefined);
  return t && new URL(t).host !== host ? t : null;
}

export const alihkan = (t: string): Response => new Response(null, { status: 302, headers: { location: t, 'cache-control': 'no-store', 'referrer-policy': 'strict-origin-when-cross-origin' } });
