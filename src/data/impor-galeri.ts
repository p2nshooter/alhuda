/**
 * Impor album dari luar portal — mis. folder Google Drive publik (pemilik, 27–29 Nov 2026: foto & video „Renovasi Masjid
 * Jami' Al-Huda“, „ambil langsung“ dari tautan Drive).
 *
 * Mesin impor di GitHub Actions (.github/workflows/yapida-impor-galeri.yml) mengunduh, mengompres (foto ≤ 2560 px JPEG
 * mutu tinggi + versi kecil; video H.264 + faststart + sampul), mengunggah ke R2 yapida-media, lalu menaruh SATU antrean
 * di R2 yapida-data: `impor/galeri/<slug>.json`. Detak tiap menit menggabungkannya lewat simpan() — jadi slug, indeks
 * daftar, sampul, dan status tetap benar persis seperti album yang dibuat di portal.
 *
 * - Album yang sudah ada (slug sama, atau judul yang sama tanpa memandang tanda baca) TIDAK ditimpa: hanya butir yang
 *   belum ada ditambahkan di belakang; urutan, keterangan, sampul, dan status buatan admin dipertahankan.
 * - Idempoten: id berkas berasal dari id sumbernya, jadi impor ulang tidak menggandakan butir.
 * - Antrean dihapus setelah berhasil; yang gagal tetap di tempat dan dicoba lagi pada detak berikutnya.
 */
import { GALERI } from './defs.ts';
import { ambilSlug, ambil, BERKAS_RE, daftar, MAKS_BUTIR, simpan, VIDEO_RE, type Dok, type FotoGaleri } from './koleksi.ts';
import type { Store } from '../lib/store.ts';
import { listUnits, type UnitItem } from './site.ts';
import { slugify } from '../lib/text.ts';

export const ANTRE_IMPOR = 'impor/galeri/';

export interface AntreanAlbum {
  judul: string;
  unit?: string;
  tanggal?: string;
  tempat?: string;
  ket?: string;
  /** Status untuk album BARU (bawaan tayang). Album lama mempertahankan statusnya. */
  status?: 'tayang' | 'draf';
  butir: FotoGaleri[];
  sumber?: string;
}

const kunciSama = (s: string) => slugify(s, 120).replace(/-/g, '');

/** Kata-kata nama untuk dicocokkan: „Al-Huda“/„Al Huda“ → alhuda, „Jami’“ → jami. */
const kata = (s: string) => slugify(s, 200).replace(/(^|-)al-huda(?=-|$)/g, '$1alhuda').split('-').filter(Boolean);
/**
 * Lembaga dari judul album: nama atau nama singkat lembaga yang muncul utuh sebagai rangkaian kata di judul
 * („Ujian Kitab Kuning MTs Al-Huda“ → mts-al-huda; „Renovasi Masjid Jami' Al-Huda“ → masjid-jami-al-huda). Yang
 * terpanjang menang („Masjid Jami Al Huda“ mengalahkan „MI Al Huda“ yang tidak cocok sebagai kata utuh). Tidak ada → yayasan.
 */
export function unitDariJudul(judul: string, units: Pick<UnitItem, 'slug' | 'nama' | 'singkat'>[]): string {
  const j = kata(judul);
  let best = { slug: 'yayasan', n: 0 };
  for (const u of units) {
    for (const nama of [u.nama, u.singkat]) {
      const k = kata(nama ?? '');
      if (k.length < 2 || k.length <= best.n) continue;
      for (let i = 0; i + k.length <= j.length; i += 1) if (k.every((w, x) => j[i + x] === w)) { best = { slug: u.slug, n: k.length }; break; }
    }
  }
  return best.slug;
}

/** Butir yang sah saja (berkas yang dikenal), tanpa ganda. */
export function bersihkanButir(arr: unknown): FotoGaleri[] {
  const out: FotoGaleri[] = [];
  const ada = new Set<string>();
  for (const it of Array.isArray(arr) ? arr : []) {
    const o = it as FotoGaleri;
    if (!o || typeof o.f !== 'string' || !BERKAS_RE.test(o.f)) continue;
    const id = o.v ?? o.f;
    if (ada.has(id)) continue;
    ada.add(id);
    const video = typeof o.v === 'string' && VIDEO_RE.test(o.v);
    out.push({
      f: o.f,
      ...(typeof o.k === 'string' && BERKAS_RE.test(o.k) ? { k: o.k } : {}),
      ...(typeof o.ket === 'string' && o.ket.trim() ? { ket: o.ket.trim().slice(0, 200) } : {}),
      ...(video ? { v: o.v } : {}),
      ...(video && Number(o.d) > 0 ? { d: Math.min(36_000, Math.round(Number(o.d))) } : {}),
    });
  }
  return out;
}

/** Gabungkan: butir lama tetap (urutan & keterangan), butir baru yang belum ada ditambahkan di belakang. */
export function gabungButir(lama: FotoGaleri[], baru: FotoGaleri[]): { butir: FotoGaleri[]; tambah: number } {
  const ada = new Set(lama.flatMap((p) => [p.f, ...(p.v ? [p.v] : [])]));
  const tambah = baru.filter((p) => !ada.has(p.v ?? p.f) && !ada.has(p.f));
  return { butir: [...lama, ...tambah].slice(0, MAKS_BUTIR), tambah: Math.min(tambah.length, Math.max(0, MAKS_BUTIR - lama.length)) };
}

async function cariAlbum(store: Store, judul: string): Promise<Dok | null> {
  const bySlug = await ambilSlug(store, GALERI.id, slugify(judul, 64));
  if (bySlug) return bySlug;
  const k = kunciSama(judul);
  const semua = await daftar(store, GALERI.id, { limit: 3000 });
  const it = semua.find((x) => kunciSama(x.j) === k);
  return it ? ambil(store, GALERI.id, it.id) : null;
}

export async function prosesSatu(store: Store, a: AntreanAlbum, now = Date.now()): Promise<string> {
  const judul = String(a.judul ?? '').trim().slice(0, 160);
  if (!judul) throw new Error('judul kosong');
  const baru = bersihkanButir(a.butir);
  if (!baru.length) throw new Error('tidak ada butir sah');
  const lama = await cariAlbum(store, judul);
  if (lama) {
    const g = gabungButir(bersihkanButir(lama.d.foto), baru);
    if (!g.tambah) return `${lama.slug}: sudah lengkap (${g.butir.length} butir)`;
    await simpan(store, GALERI, {
      id: lama.id, unit: lama.unit, status: lama.status, judul: lama.judul, tanggal: lama.tanggal,
      d: { ...lama.d, foto: g.butir, ...(lama.d.tempat || !a.tempat ? {} : { tempat: a.tempat.slice(0, 120) }), ...(lama.d.ket || !a.ket ? {} : { ket: a.ket.slice(0, 600) }) },
      penulis: lama.penulis, penulisNama: lama.penulisNama,
    }, now);
    await store.append('audit', { at: now, u: 'sistem', n: 'Mesin impor', aksi: 'galeri.impor', rinci: `${lama.judul}: +${g.tambah}` }, { n: 'Mesin impor', a: 'galeri.impor', r: `${lama.judul}: +${g.tambah}`.slice(0, 160) });
    return `${lama.slug}: +${g.tambah} butir (total ${g.butir.length})`;
  }
  const dok = await simpan(store, GALERI, {
    unit: a.unit && a.unit !== 'otomatis' && /^[a-z0-9-]{2,40}$/.test(a.unit) ? a.unit : unitDariJudul(judul, await listUnits(store, true)), status: a.status === 'draf' ? 'draf' : 'tayang', judul,
    ...(a.tanggal && /^\d{4}-\d{2}-\d{2}$/.test(a.tanggal) ? { tanggal: a.tanggal } : {}),
    d: { foto: baru.slice(0, MAKS_BUTIR), ...(a.tempat ? { tempat: a.tempat.slice(0, 120) } : {}), ...(a.ket ? { ket: a.ket.slice(0, 600) } : {}) },
    penulis: 'sistem', penulisNama: 'Mesin impor',
  }, now);
  await store.append('audit', { at: now, u: 'sistem', n: 'Mesin impor', aksi: 'galeri.impor', rinci: `${dok.judul}: album baru ${baru.length} butir` }, { n: 'Mesin impor', a: 'galeri.impor', r: `${dok.judul}: album baru`.slice(0, 160) });
  return `${dok.slug}: album baru, ${baru.length} butir`;
}

/** Dipanggil detak tiap menit. Paling banyak 5 antrean per detak. */
export async function prosesImporGaleri(store: Store, now = Date.now()): Promise<string[]> {
  const hasil: string[] = [];
  let n = 0;
  for await (const o of store.keys(ANTRE_IMPOR)) {
    if (n++ >= 5) break;
    if (!o.key.endsWith('.json')) continue;
    try {
      const a = await store.get<AntreanAlbum>(o.key);
      if (a) hasil.push(await prosesSatu(store, a, now));
      await store.del(o.key);
    } catch (err) {
      hasil.push(`${o.key}: galat ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  return hasil;
}
