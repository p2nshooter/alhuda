/**
 * Statistik pengunjung & perangkat (pemilik, 26 Nov 2026: „buatkan juga penghitung perangkat yg terinstall di device,
 * pengunjung harian, mingguan, bulanan dan tahunan dan yg sedang online … fitur ini cuma ada di portal super admin dan
 * ketua yayasan Al-Huda“; 1 Des 2026: „pendeteksi device blm di buat sesuai yg sy minta“).
 *
 * Semua di R2 (tidak pernah D1/KV), tanpa kunci panas (setiap kunci milik satu pengunjung atau satu hari), tanpa IP:
 *   st/h/<YYYY-MM-DD>/<vid>   satu objek per pengunjung per hari WIB (create-once), meta {p,o,b,w}
 *   st/o/<vid>                detak „sedang online“ (ditimpa ≤ tiap 2 menit selama halaman terbuka & terlihat)
 *   st/pasang/<vid>           perangkat yang memasang aplikasi (PWA) — create-once, meta {p,o,b,at}
 *   st/r/<YYYY-MM-DD>.json    rekap hari yang sudah selesai (jumlah + rincian + daftar vid), ditulis cron
 *   st/b/<YYYY-MM>.json       himpunan vid bulan itu · st/t/<YYYY>.json himpunan vid tahun itu (compare-and-swap)
 *   st/l/<slug>/…           susunan yang sama untuk satu lembaga (alamat mi.yapida.sch.id dan halaman /lembaga/<slug>)
 * vid = cookie acak `__Host-ypv` (sama dengan perpustakaan), bukan data pribadi.
 */
import type { Store } from '../lib/store.ts';

export type Perangkat = 'ponsel' | 'tablet' | 'komputer';
export interface Ciri { p: Perangkat; o: string; b: string; w: 0 | 1 }
export interface RekapHari { v: 1; hari: string; n: number; pwa: number; perangkat: Record<string, number>; os: Record<string, number>; peramban: Record<string, number>; vid: string[] }
export interface Ringkasan {
  online: number;
  hari: number;
  minggu: number;
  bulan: number;
  tahun: number;
  terpasang: number;
  terpasangPerangkat: Record<string, number>;
  terpasangOs: Record<string, number>;
  hariIni: { perangkat: Record<string, number>; os: Record<string, number>; peramban: Record<string, number>; pwa: number };
  harian: { hari: string; n: number }[];
  bulanan: { bulan: string; n: number }[];
}

/** Cookie pengunjung acak (dipakai juga perpustakaan untuk „suka“). */
export const PENGUNJUNG = '__Host-ypv';
export const VID_RE = /^[A-Za-z0-9_-]{20,40}$/;
const BOT = /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|whatsapp|telegram|curl|wget|python|node-fetch|axios|go-http/i;
export const ONLINE_MS = 5 * 60_000;
const WIB = 7 * 3_600_000;
const SITUS = 'st/';
export const prefiksLembaga = (slug: string) => `st/l/${slug}/`;

/** Tanggal WIB (UTC+7) — hari situs ini mengikuti Indonesia. */
export const hariWib = (ms: number) => new Date(ms + WIB).toISOString().slice(0, 10);
const tambahHari = (hari: string, n: number) => new Date(Date.parse(`${hari}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export function bacaUa(ua: string): Ciri | null {
  if (!ua || BOT.test(ua)) return null;
  const tablet = /iPad|Tablet|Kindle|Silk|PlayBook|SM-T\d|Tab\b/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua));
  const ponsel = !tablet && /Mobi|iPhone|iPod|Android|Windows Phone|Opera Mini/i.test(ua);
  const o = /Windows Phone/i.test(ua) ? 'Windows Phone' : /Android/i.test(ua) ? 'Android' : /iPhone|iPad|iPod/i.test(ua) ? 'iOS' : /CrOS/i.test(ua) ? 'ChromeOS' : /Windows/i.test(ua) ? 'Windows' : /Mac OS X|Macintosh/i.test(ua) ? 'macOS' : /Linux/i.test(ua) ? 'Linux' : 'Lainnya';
  const b = /SamsungBrowser/i.test(ua) ? 'Samsung Internet' : /Edg\//i.test(ua) ? 'Edge' : /OPR\/|Opera/i.test(ua) ? 'Opera' : /Firefox|FxiOS/i.test(ua) ? 'Firefox' : /CriOS|Chrome/i.test(ua) ? 'Chrome' : /Safari/i.test(ua) ? 'Safari' : 'Lainnya';
  return { p: tablet ? 'tablet' : ponsel ? 'ponsel' : 'komputer', o, b, w: 0 };
}

/**
 * Catat satu kehadiran. `jenis`: 'buka' (halaman dibuka) · 'detak' (masih terbuka) · 'pasang' (aplikasi baru dipasang).
 * `pwa` = halaman dibuka dari aplikasi terpasang (display-mode standalone). Mengembalikan berapa objek ditulis.
 */
export async function catatHadir(store: Store, vid: string, ciri: Ciri, jenis: 'buka' | 'detak' | 'pasang', pwa: boolean, now = Date.now(), awalan = SITUS): Promise<number> {
  if (!VID_RE.test(vid)) return 0;
  const meta = { ...ciri, w: pwa ? 1 : 0 } as Record<string, unknown>;
  let tulis = 0;
  await store.put(`${awalan}o/${vid}`, {}, { t: now });
  tulis += 1;
  if (jenis === 'buka' && (await store.createOnce(`${awalan}h/${hariWib(now)}/${vid}`, {}, meta))) tulis += 1;
  if (((pwa && jenis === 'buka') || jenis === 'pasang') && (await store.createOnce(`${awalan}pasang/${vid}`, {}, { p: ciri.p, o: ciri.o, b: ciri.b, at: now }))) tulis += 1;
  return tulis;
}

async function semua<M>(store: Store, prefix: string, maks = 200): Promise<{ id: string; meta: M; uploaded: Date; key: string }[]> {
  const out: { id: string; meta: M; uploaded: Date; key: string }[] = [];
  let cursor: string | undefined;
  let hal = 0;
  do {
    const r = await store.list<M>(prefix, { limit: 1000, cursor });
    out.push(...r.items);
    cursor = r.cursor;
    hal += 1;
  } while (cursor && hal < maks);
  return out;
}

const tambah = (peta: Record<string, number>, k: string) => { peta[k] = (peta[k] ?? 0) + 1; };

export async function rekapHari(store: Store, hari: string, awalan = SITUS): Promise<RekapHari> {
  const isi = await semua<Partial<Ciri>>(store, `${awalan}h/${hari}/`);
  const r: RekapHari = { v: 1, hari, n: 0, pwa: 0, perangkat: {}, os: {}, peramban: {}, vid: [] };
  for (const x of isi) {
    r.n += 1;
    r.vid.push(x.id);
    tambah(r.perangkat, x.meta.p ?? 'komputer');
    tambah(r.os, x.meta.o ?? 'Lainnya');
    tambah(r.peramban, x.meta.b ?? 'Lainnya');
    if (x.meta.w) r.pwa += 1;
  }
  return r;
}

async function gabungHimpunan(store: Store, key: string, vid: string[]): Promise<void> {
  await store.cas<{ v: 1; vid: string[] }>(key, (cur) => ({ v: 1, vid: [...new Set([...(cur?.vid ?? []), ...vid])] }), 'Statistik');
}

/**
 * Cron (tiap menit, murah): menutup hari-hari WIB yang sudah lewat (sampai 3 hari ke belakang bila cron sempat mati) —
 * rekap harian + himpunan bulan & tahun — dan membersihkan detak online yang basi. Sekali per hari per tanggal.
 */
export async function tutupHari(store: Store, now = Date.now(), lembaga: string[] = []): Promise<string[]> {
  const dikerjakan = await tutupSatu(store, now, SITUS);
  // Rekap tiap lembaga: satu penanda per hari, jadi cron tiap menit cukup membaca satu objek kecil.
  const kemarin = tambahHari(hariWib(now), -1), K = 'st/l/tutup.json';
  if (lembaga.length && (await store.get<{ hari: string }>(K))?.hari !== kemarin) {
    for (const s of lembaga) await tutupSatu(store, now, prefiksLembaga(s));
    await store.put(K, { hari: kemarin });
  }
  return dikerjakan;
}

async function tutupSatu(store: Store, now: number, awalan: string): Promise<string[]> {
  const kemarin = tambahHari(hariWib(now), -1);
  const dikerjakan: string[] = [];
  for (let i = 0; i < 3; i += 1) {
    const hari = tambahHari(kemarin, -i);
    const key = `${awalan}r/${hari}.json`;
    if (await store.get(key)) continue;
    const r = await rekapHari(store, hari, awalan);
    if (awalan !== SITUS && !r.n) continue;
    await gabungHimpunan(store, `${awalan}b/${hari.slice(0, 7)}.json`, r.vid);
    await gabungHimpunan(store, `${awalan}t/${hari.slice(0, 4)}.json`, r.vid);
    await store.createOnce(key, r);
    dikerjakan.push(`${hari}: ${r.n}`);
  }
  if (dikerjakan.length) {
    const basi = (await semua(store, `${awalan}o/`, 50)).filter((x) => now - x.uploaded.getTime() > 3_600_000).map((x) => x.key);
    if (basi.length) await store.del(basi);
  }
  return dikerjakan;
}

/** Angka untuk portal super admin & ketua yayasan. Hari ini dihitung langsung; hari-hari lalu dari rekap. */
export async function ringkasan(store: Store, now = Date.now(), awalan = SITUS): Promise<Ringkasan> {
  const hari = hariWib(now);
  const [kini, online, pasang] = await Promise.all([rekapHari(store, hari, awalan), semua(store, `${awalan}o/`, 50), semua<Partial<Ciri>>(store, `${awalan}pasang/`)]);
  const lalu = await Promise.all(Array.from({ length: 29 }, (_, i) => tambahHari(hari, -(i + 1))).map(async (h) => ({ h, r: await store.get<RekapHari>(`${awalan}r/${h}.json`) })));
  const set = (arr: string[][]) => new Set(arr.flat()).size;
  const minggu = set([kini.vid, ...lalu.slice(0, 6).map((x) => x.r?.vid ?? [])]);
  const [bln, thn] = await Promise.all([store.get<{ vid: string[] }>(`${awalan}b/${hari.slice(0, 7)}.json`), store.get<{ vid: string[] }>(`${awalan}t/${hari.slice(0, 4)}.json`)]);
  const terpasangPerangkat: Record<string, number> = {};
  const terpasangOs: Record<string, number> = {};
  for (const x of pasang) { tambah(terpasangPerangkat, x.meta.p ?? 'komputer'); tambah(terpasangOs, x.meta.o ?? 'Lainnya'); }
  const bulanan: { bulan: string; n: number }[] = [];
  for (let i = 11; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(+hari.slice(0, 4), +hari.slice(5, 7) - 1 - i, 1)).toISOString().slice(0, 7);
    const b = d === hari.slice(0, 7) ? null : await store.get<{ vid: string[] }>(`${awalan}b/${d}.json`);
    bulanan.push({ bulan: d, n: d === hari.slice(0, 7) ? new Set([...(bln?.vid ?? []), ...kini.vid]).size : b?.vid.length ?? 0 });
  }
  return {
    online: online.filter((x) => now - x.uploaded.getTime() <= ONLINE_MS).length,
    hari: kini.n,
    minggu,
    bulan: new Set([...(bln?.vid ?? []), ...kini.vid]).size,
    tahun: new Set([...(thn?.vid ?? []), ...kini.vid]).size,
    terpasang: pasang.length,
    terpasangPerangkat,
    terpasangOs,
    hariIni: { perangkat: kini.perangkat, os: kini.os, peramban: kini.peramban, pwa: kini.pwa },
    harian: [...lalu.map((x) => ({ hari: x.h, n: x.r?.n ?? 0 })).reverse(), { hari, n: kini.n }],
    bulanan,
  };
}
