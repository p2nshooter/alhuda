/**
 * Bank butir soal (soal/bank/<jenjang>-<kelas>-<mapel>-<semester>.json): soal lepas yang dipakai mengisi paket ujian dan
 * latihan yang masih kosong (scripts/buat-soal.ts). Ditulis AI dari bahan buku kelas yang sama, kuncinya dijawab ulang tanpa
 * melihat kunci, dan hanya yang cocok disimpan. Aturan di bawah ini berlaku untuk semua butir, siapa pun penulisnya.
 */
import fs from 'node:fs';
import path from 'node:path';
import { cocokIsian, FORMAT, NAMA_JENJANG, slugMapel, type Paket, type Semester } from '../src/data/soal.ts';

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
    if (!Array.isArray(x.k) || !x.k.length || x.k[0]!.split(/\s+/).length > 4 || !cocokIsian(x.k[0]!, x.k)) return 'jawaban isian';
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

/* ── butir → paket ──────────────────────────────────────────────────────── */

/** Empat kata Arab berurutan atau lebih di luar pelajaran bahasa: dianggap kutipan ayat, hadis, atau doa dan tidak dipakai. */
const ARAB_PANJANG = /[\u0600-\u06FF]+(?:\s+[\u0600-\u06FF]+){3,}/;
const BAHASA_ARAB = new Set(['bahasa-arab', 'nahwu-sharaf']);
/** Isi satu paket latihan: cukup untuk sekali duduk, lengkap dengan pembahasannya. */
const MUAT = { pg: 15, jodoh: 5, isian: 8, uraian: 2 } as const;
const MIN_LATIHAN = 10;

type Kepala = Pick<Paket, 'jenjang' | 'kelas' | 'mapel' | 'semester' | 'tahun' | 'kurikulum'>;
const sidik = (t: string): string => { let h = 2166136261; for (const c of t) { h ^= c.codePointAt(0)!; h = Math.imul(h, 16777619); } return (h >>> 0).toString(36).padStart(7, '0').slice(0, 5); };

/** Menjodohkan: jawaban berbeda semua, urutan abjad supaya letaknya tidak memberi petunjuk. */
function pasangan(l: ButirBank[]): Paket['jodoh'] {
  const pakai = l.filter((x, i) => l.findIndex((y) => normalSoal(String(y.k)) === normalSoal(String(x.k))) === i), kanan = pakai.map((x) => String(x.k)).sort((a, b) => a.localeCompare(b, 'id'));
  return pakai.length < 3 ? { kiri: [], kanan: [] } : { kiri: pakai.map((x) => ({ t: x.t, k: kanan.indexOf(String(x.k)) })), kanan };
}
const isi = (l: ButirBank[]): Pick<Paket, 'pg' | 'jodoh' | 'isian' | 'uraian'> => ({
  pg: l.filter((x) => x.j === 'pg').map((x) => ({ t: x.t, o: x.o!, k: x.k as number, ...(x.b ? { b: x.b } : {}) })),
  jodoh: pasangan(l.filter((x) => x.j === 'jodoh')),
  isian: l.filter((x) => x.j === 'isian').map((x) => ({ t: x.t, k: x.k as string[], ...(x.b ? { b: x.b } : {}) })),
  uraian: l.filter((x) => x.j === 'uraian').map((x) => ({ t: x.t, k: String(x.k), ...(x.b ? { b: x.b } : {}) })),
});

/**
 * Butir satu mapel, kelas, dan semester → paket ujian untuk slot yang masih kosong, sisanya latihan per bab. Pembagiannya
 * mengikuti urutan berkas, jadi butir yang ditambahkan di belakang tidak mengubah paket yang sudah dikerjakan siswa.
 */
export function paketDariBank(b: BankMapel, kepala: Kepala, kosong: ('pts' | 'pas')[], id: (jenis: 'pts' | 'pas' | 'latihan') => string, penjaga = new Penjaga()): Paket[] {
  const sah = b.butir.filter((x) => !periksaButir(x) && (BAHASA_ARAB.has(b.slug) || !ARAB_PANJANG.test(`${x.t} ${x.o?.join(' ') ?? ''} ${x.k}`)) && !(x.j !== 'jodoh' && penjaga.kembar(x.t)));
  const bab = [...new Set(sah.map((x) => x.bab ?? ''))], terpakai = new Set<ButirBank>(), out: Paket[] = [];
  const buat = (jenis: 'pts' | 'pas' | 'latihan', l: ButirBank[], idnya: string, judul: string): void => { for (const x of l) terpakai.add(x); out.push({ id: idnya, ...kepala, jenis, judul, status: 'tayang', ...isi(l) }); };
  const kelas = `Kelas ${b.kelas} ${NAMA_JENJANG[b.jenjang]}`, smt = b.semester === 'ganjil' ? 'Ganjil' : 'Genap';
  /* Ujian: PTS dari bab paruh pertama, PAS dari semua bab, bergiliran tiap bab. */
  for (const jenis of kosong) {
    const ambilBab = jenis === 'pts' ? bab.slice(0, Math.ceil(bab.length / 2)) : bab, l: ButirBank[] = [];
    for (const j of ['pg', 'jodoh', 'isian', 'uraian'] as const) {
      const antre = (babnya: string[]) => babnya.map((n) => sah.filter((x) => x.j === j && (x.bab ?? '') === n && !terpakai.has(x)));
      const jawab = new Set<string>(), pilih: ButirBank[] = [];
      for (const giliran of [antre(ambilBab), antre(bab.filter((n) => !ambilBab.includes(n)))]) for (let i = 0; pilih.length < FORMAT[j] && giliran.some((g) => g[i]); i += 1) for (const g of giliran) {
        const x = g[i]; if (!x || pilih.length >= FORMAT[j] || pilih.includes(x)) continue;
        const k = normalSoal(String(x.k)); if (j === 'jodoh' && jawab.has(k)) continue;
        jawab.add(k); pilih.push(x);
      }
      l.push(...pilih);
    }
    const n = isi(l); if (n.pg.length !== FORMAT.pg || n.jodoh.kiri.length !== FORMAT.jodoh || n.isian.length !== FORMAT.isian || n.uraian.length !== FORMAT.uraian) continue;
    buat(jenis, l, id(jenis), `${jenis.toUpperCase()} ${smt} ${kepala.mapel} ${kelas}`);
  }
  /* Latihan per bab; sisa yang terlalu sedikit dikumpulkan menjadi latihan campuran. */
  const campur: ButirBank[] = [];
  const bagi = (nama: string, kunci: string, sisa: ButirBank[], akhir: boolean): void => {
    for (let n = 1; ; n += 1) {
      const l = (['pg', 'jodoh', 'isian', 'uraian'] as const).flatMap((j) => sisa.filter((x) => x.j === j && !terpakai.has(x)).slice(0, MUAT[j]));
      if (l.filter((x) => x.j === 'pg' || x.j === 'isian').length < (akhir ? 5 : MIN_LATIHAN)) { if (!akhir) campur.push(...l.filter((x) => !terpakai.has(x))); return; }
      buat('latihan', l, `b-${b.jenjang}${b.kelas}-${slugMapel(kepala.mapel)}-${b.semester}-latihan-${sidik(`${kunci}|${n}`)}`, `${nama}${n > 1 ? ` (${n})` : ''}`);
    }
  };
  for (const n of bab) bagi(n ? n.replace(/^bab\s*\d+\s*[:.-]?\s*/i, '').slice(0, 90) : `Latihan ${kepala.mapel}`, n, sah.filter((x) => (x.bab ?? '') === n), false);
  bagi(`Campuran ${kepala.mapel} Semester ${smt}`, 'campuran', campur, true);
  return out;
}
