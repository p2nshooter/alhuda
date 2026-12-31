/**
 * Bank butir soal (soal/bank/<jenjang>-<kelas>-<mapel>-<semester>.json): soal lepas yang dipakai mengisi paket ujian dan
 * latihan yang masih kosong (scripts/buat-soal.ts). Ditulis AI dari bahan buku kelas yang sama, kuncinya dijawab ulang tanpa
 * melihat kunci, dan hanya yang cocok disimpan. Aturan di bawah ini berlaku untuk semua butir, siapa pun penulisnya.
 */
import fs from 'node:fs';
import path from 'node:path';

export type JenisButir = 'pg' | 'jodoh' | 'isian' | 'uraian';
export interface ButirBank { id: string; j: JenisButir; lv: 1 | 2 | 3; bab?: string; t: string; o?: string[]; k: number | string[] | string; b?: string }
export interface BankMapel { jenjang: 'mi' | 'mts'; kelas: number; slug: string; semester: 'ganjil' | 'genap'; butir: ButirBank[] }

const DIR = path.join(path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'), 'soal', 'bank');
const RUJUK = /\b(gambar|tabel|grafik|diagram|peta|bacaan|teks|paragraf|cerita|puisi)\b[^.?!]{0,40}\b(berikut|di samping|di atas|di bawah|tersebut|ini)\b|\b(bahan|materi) (di atas|tersebut)\b/i;
const JEBAK = /\b(semua (jawaban )?(benar|salah)|(a|b|c|d) dan (a|b|c|d)( benar)?|tidak ada (jawaban )?yang benar)\b/i;

export const normalSoal = (s: string) => s.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const kata = (s: string) => new Set(normalSoal(s).split(' ').filter((w) => w.length > 2));
export function mirip(a: Set<string>, b: Set<string>): number {
  if (a.size < 4 || b.size < 4) return 0;
  let n = 0; for (const w of a) if (b.has(w)) n += 1;
  return n / (a.size + b.size - n);
}
/** Penjaga soal kembar untuk satu mapel dan kelas: kalimat sama atau hampir sama ditolak. */
export class Penjaga {
  private teks = new Set<string>(); private daftar: Set<string>[] = [];
  constructor(awal: Iterable<string> = []) { for (const t of awal) this.catat(t); }
  catat(t: string): void { this.teks.add(normalSoal(t)); this.daftar.push(kata(t)); }
  kembar(t: string): boolean { if (this.teks.has(normalSoal(t))) return true; const k = kata(t); return this.daftar.some((x) => mirip(k, x) >= 0.8); }
}

/** Alasan butir ditolak, atau null bila memenuhi aturan. */
export function periksaButir(x: ButirBank): string | null {
  const t = String(x.t ?? '').trim();
  if (t.length < (x.j === 'jodoh' ? 2 : 8) || t.length > 420) return 'panjang soal';
  if (RUJUK.test(t)) return 'merujuk gambar atau bacaan';
  if (/[<>{}\\]|\*\*|\uFFFD/.test(t)) return 'tanda asing';
  if (x.j === 'pg') {
    if (!Array.isArray(x.o) || x.o.length !== 4 || x.o.some((o) => !o || o.length > 160)) return 'pilihan harus empat';
    if (new Set(x.o.map((o) => normalSoal(o) || o.trim())).size !== 4) return 'pilihan kembar';
    if (!Number.isInteger(x.k) || (x.k as number) < 0 || (x.k as number) > 3) return 'kunci';
    if (x.o.some((o) => JEBAK.test(o))) return 'pilihan jebakan';
    if (!x.b || x.b.length < 10) return 'tanpa pembahasan';
  } else if (x.j === 'isian') {
    if ((t.match(/\.{3,}|…/g) ?? []).length !== 1) return 'isian harus satu titik-titik';
    if (!Array.isArray(x.k) || !x.k.length || x.k[0]!.split(/\s+/).length > 4) return 'jawaban isian';
    if (x.k.some((k) => normalSoal(k).length > 2 && ` ${normalSoal(t)} `.includes(` ${normalSoal(k)} `))) return 'jawaban ada di soal';
  } else if (x.j === 'jodoh') {
    if (typeof x.k !== 'string' || !x.k || x.k.split(/\s+/).length > 5 || t.length > 130 || /=/.test(t + x.k)) return 'pasangan';
  } else if (x.j === 'uraian') {
    if (typeof x.k !== 'string' || x.k.length < 20) return 'jawaban uraian';
  } else return 'jenis';
  return null;
}

export function bacaBank(dir = DIR): Map<string, BankMapel> {
  const m = new Map<string, BankMapel>();
  if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) m.set(f.slice(0, -5), JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) as BankMapel);
  return m;
}
