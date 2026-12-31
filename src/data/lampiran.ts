/**
 * Lampiran data murid (akta, KK, KTP, pas foto, ijazah). Ini dokumen pribadi anak: disimpan di bucket DATA — tidak
 * pernah di MEDIA yang bisa dibuka siapa saja — dan hanya dibuka lewat portal oleh pengelola lembaganya.
 * Jenis berkas ditentukan dari isinya (byte awal), bukan dari nama atau Content-Type kiriman.
 */
import type { Env } from '../env.ts';
import type { Store } from '../lib/store.ts';
import { kenali, TIPE } from './media.ts';

export const LAMPIRAN = [
  ['akta', 'Akta kelahiran'],
  ['kk', 'Kartu Keluarga (KK)'],
  ['ktp', 'KTP orang tua / wali'],
  ['foto', 'Pas foto calon murid'],
  ['ijazah', 'Ijazah / surat keterangan lulus'],
  ['lain', 'Berkas lain (surat pindah, piagam)'],
] as const;
export type JenisLampiran = (typeof LAMPIRAN)[number][0];
export interface Lampiran { k: string; t: 'jpg' | 'png' | 'webp' | 'pdf'; n: number; at: number }
export type PetaLampiran = Partial<Record<JenisLampiran, Lampiran>>;

/** Koleksi yang boleh punya lampiran. */
export const BERLAMPIRAN = new Set(['pendaftar', 'siswa']);
export const labelLampiran = (j: JenisLampiran) => LAMPIRAN.find(([k]) => k === j)![1];
export const petaLampiran = (d: Record<string, unknown>): PetaLampiran => (d.lampiran && typeof d.lampiran === 'object' ? (d.lampiran as PetaLampiran) : {});
export const acceptLampiran = (j: JenisLampiran) => (j === 'foto' ? 'image/*' : 'image/*,application/pdf');
/** Yang diminta dari orang tua; ijazah hanya untuk jenjang sesudah SD/MI. */
export const untukOrangTua = (unit: string): JenisLampiran[] => ['akta', 'kk', 'ktp', 'foto', ...(/^(mts|ma)-/.test(unit) ? ['ijazah' as const] : [])];
export const untukPanitia: JenisLampiran[] = LAMPIRAN.map(([k]) => k);

export const MAKS_GAMBAR = 2 * 1024 * 1024;
export const MAKS_PDF = 3 * 1024 * 1024;
/** Batas total lampiran dari formulir publik — jauh di bawah 10 GB gratis R2 (aturan: tidak boleh ada tagihan). */
export const KUOTA_PUBLIK = 2 * 1024 * 1024 * 1024;
const AWALAN = 'p/lampiran/';

export class LampiranDitolak extends Error {}
export interface BerkasSiap { jenis: JenisLampiran; buf: ArrayBuffer; t: Lampiran['t'] }

/** Memeriksa satu kiriman formulir; null bila kolomnya kosong. */
export async function periksa(jenis: JenisLampiran, file: unknown): Promise<BerkasSiap | null> {
  if (!(file instanceof File) || file.size === 0) return null;
  if (file.size > MAKS_PDF) throw new LampiranDitolak('Berkas terlalu besar (foto maks. 2 MB, PDF maks. 3 MB).');
  const buf = await file.arrayBuffer();
  const t = kenali(buf);
  if (t !== 'jpg' && t !== 'png' && t !== 'webp' && t !== 'pdf') throw new LampiranDitolak('Gunakan foto JPG/PNG/WebP atau PDF.');
  if (jenis === 'foto' && t === 'pdf') throw new LampiranDitolak('Pas foto harus berupa foto, bukan PDF.');
  if (t !== 'pdf' && buf.byteLength > MAKS_GAMBAR) throw new LampiranDitolak('Foto terlalu besar (maks. 2 MB).');
  return { jenis, buf, t };
}

/** Memeriksa semua kolom `berkas_<jenis>`; kesalahan dikumpulkan per kolom. */
export async function periksaSemua(form: Record<string, unknown>, jenis: JenisLampiran[]): Promise<{ siap: BerkasSiap[]; galat: Record<string, string> }> {
  const siap: BerkasSiap[] = [];
  const galat: Record<string, string> = {};
  for (const j of jenis) {
    try {
      const b = await periksa(j, form[`berkas_${j}`]);
      if (b) siap.push(b);
    } catch (e) {
      if (!(e instanceof LampiranDitolak)) throw e;
      galat[`berkas_${j}`] = e.message;
    }
  }
  return { siap, galat };
}

export async function simpanLampiran(env: Pick<Env, 'DATA'>, kol: string, id: string, b: BerkasSiap, now = Date.now()): Promise<Lampiran> {
  const acak = [...crypto.getRandomValues(new Uint8Array(8))].map((x) => x.toString(16).padStart(2, '0')).join('');
  const k = `${AWALAN}${kol}/${id}/${b.jenis}-${acak}.${b.t}`;
  await env.DATA.put(k, b.buf, { httpMetadata: { contentType: TIPE[b.t] } });
  return { k, t: b.t, n: b.buf.byteLength, at: now };
}

export async function terpakai(store: Store): Promise<number> {
  let n = 0;
  for await (const o of store.keys(AWALAN)) n += o.size;
  return n;
}

export async function hapusSemuaLampiran(store: Store, kol: string, id: string): Promise<void> {
  const kunci: string[] = [];
  for await (const o of store.keys(`${AWALAN}${kol}/${id}/`)) kunci.push(o.key);
  if (kunci.length) await store.del(kunci);
}
