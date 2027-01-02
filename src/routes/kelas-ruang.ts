/** Bekal bersama halaman guru dan siswa di aplikasi kelas: ruang kerja guru, kerangka halaman, formulir, berkas, unduhan. */
import type { Context } from 'hono';
import type { Ctx, HonoEnv } from '../lib/session.ts';
import type { Raw } from '../lib/html.ts';
import type { Store } from '../lib/store.ts';
import { newId } from '../lib/crypto.ts';
import { tulisXlsx, type LembarTulis } from '../lib/xlsx.ts';
import { kenali, TIPE } from '../data/media.ts';
import type { Unit } from '../data/model.ts';
import type { AkunKelas, GuruMapel, Murid } from '../data/kelas.ts';
import {
  daftarKumpul, daftarPeriode, kBaca, kNilai, kolomMapel, kTugas, labelKelas, type Atur, type Berkas, type BukuNilai, type KolomIsi, type MapelKelas, type MetaKumpul, type MetaPesan, type Periode, type Tugas,
} from '../data/ruang-kelas.ts';
import { aplikasi, type OpsiAplikasi } from '../pages/aplikasi-kelas.ts';

export interface RuangGuru {
  k: string; store: Store; a: AkunKelas; atur: Atur; p: Periode; unit: Unit | null;
  wali: boolean; /** Masih memakai PIN awal. */ awal: boolean; guru: GuruMapel | null; nama: string; namaWali: string;
  /** Semua mata pelajaran kelas, dan yang boleh dikelola guru ini. */
  semua: MapelKelas[]; mapel: MapelKelas[];
}
export type EnvGuru = { Bindings: HonoEnv['Bindings']; Variables: HonoEnv['Variables'] & { g: RuangGuru } };
export type G = Context<EnvGuru>;
export const umum = (c: G): Ctx => c as unknown as Ctx;

/* ── isi kelas yang dibaca beberapa halaman dalam satu permintaan ───────── */

const ingat = new WeakMap<object, Map<string, Promise<unknown>>>();
function sekali<T>(r: object, kunci: string, fn: () => Promise<T>): Promise<T> {
  let m = ingat.get(r);
  if (!m) ingat.set(r, (m = new Map()));
  if (!m.has(kunci)) m.set(kunci, fn());
  return m.get(kunci) as Promise<T>;
}
export const tugasKelas = (g: RuangGuru): Promise<Tugas[]> => sekali(g, 'tugas', async () => (await g.store.get<{ x: Tugas[] }>(kTugas(g.k, g.p.id)))?.x ?? []);
export const kumpulKelas = (g: RuangGuru): Promise<Map<string, MetaKumpul>> => sekali(g, 'kumpul', () => daftarKumpul(g.store, g.k, g.p.id));
export const bukuNilai = (g: RuangGuru): Promise<BukuNilai | null> => sekali(g, 'nilai', () => g.store.get<BukuNilai>(kNilai(g.k, g.p.id)));
export const pesanKelas = (g: RuangGuru): Promise<Map<string, MetaPesan>> => sekali(g, 'pesan', async () =>
  new Map((await g.store.list<MetaPesan>(`kelas/${g.k}/pesan/`, { limit: 1000 })).items.map((x) => [x.key.split('/').pop()!.replace(/\.json$/, ''), x.meta] as const)));
export async function kolomKelas(g: RuangGuru, mapel = g.semua): Promise<Record<string, KolomIsi[]>> {
  const [buku, tugas, kumpul] = await Promise.all([bukuNilai(g), tugasKelas(g), kumpulKelas(g)]);
  return Object.fromEntries(mapel.map((m) => [m.slug, kolomMapel(m.slug, buku, tugas, kumpul)]));
}
export const sudahBaca = async (store: Store, k: string, id: string): Promise<Set<string>> => new Set((await store.list(kBaca(k, id), { limit: 1000 })).items.map((x) => x.key.split('/').pop()!));

/* ── halaman ────────────────────────────────────────────────────────────── */

export const KABAR: Record<string, string> = {
  simpan: 'Tersimpan.', tambah: 'Berhasil ditambahkan.', hapus: 'Sudah dihapus.', pin: 'PIN diganti. Pakai PIN baru saat masuk berikutnya.', kirim: 'Terkirim.', tayang: 'Sudah ditampilkan kepada siswa.',
  tutup: 'Sudah ditutup.', buka: 'Batas waktunya diperpanjang.', nilai: 'Nilai tersimpan.', kembali: 'Dikembalikan kepada siswa untuk diperbaiki.', rapor: 'Rapor tersimpan.', password: 'Password diganti.',
};
type Isi = Omit<OpsiAplikasi, 'k' | 'label' | 'lembaga' | 'peran' | 'nama' | 'tunggu' | 'periode' | 'kabar'> & { kabar?: string; semester?: boolean };

export async function tampil(c: G, o: Isi, status: 200 | 400 | 404 | 413 = 200): Promise<Response> {
  const g = c.get('g');
  const [tugas, kumpul, pesan] = await Promise.all([tugasKelas(g), kumpulKelas(g), g.wali ? pesanKelas(g) : new Map<string, MetaPesan>()]);
  const ada = new Set(g.a.siswa.map((m) => m.id)), punya = new Set(tugas.filter((t) => g.mapel.some((m) => m.slug === t.mapel)).map((t) => t.id));
  let periksa = 0, baru = 0;
  for (const [kunci, m] of kumpul) { const [mid, tid] = kunci.split('/'); if (m.st === 'kirim' && ada.has(mid!) && punya.has(tid!)) periksa += 1; }
  for (const [mid, m] of pesan) if (ada.has(mid)) baru += m.bg;
  const { semester, ...isi } = o;
  return c.html(aplikasi({
    ...isi, k: g.k, label: labelKelas(g.k), lembaga: g.unit?.singkat ?? g.unit?.nama ?? 'Al-Huda Yapida', peran: g.wali ? 'wali' : 'mapel', nama: g.nama,
    tunggu: { '/kelas/tugas': periksa, '/kelas/pesan': baru }, kabar: o.kabar ?? KABAR[c.req.query('ok') ?? ''],
    ...(semester === false ? {} : { periode: { kini: g.p.id, semua: daftarPeriode() } }),
  }), status, { 'cache-control': 'no-store' });
}
export const tidakAdaKelas = (c: G, aktif = '/kelas', body?: Raw): Promise<Response> => tampil(c, { aktif, judul: 'Tidak ditemukan', ket: 'Data ini sudah dihapus, atau bukan bagian dari mata pelajaran Anda.', kembali: [aktif, 'Kembali'], body: body ?? ('' as unknown as Raw) }, 404);

/* ── formulir ───────────────────────────────────────────────────────────── */

export type Isian = Record<string, string | File | (string | File)[]>;
export const isian = async (c: { req: { parseBody(o: { all: true }): Promise<unknown> } }): Promise<Isian> => (await c.req.parseBody({ all: true })) as Isian;
export const t = (f: Isian, n: string, maks = 200): string => { const v = f[n], s = Array.isArray(v) ? v[0] : v; return typeof s === 'string' ? s.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, maks) : ''; };
/** Satu baris: tanpa baris baru. */
export const t1 = (f: Isian, n: string, maks = 120): string => t(f, n, maks * 2).replace(/\s+/g, ' ').slice(0, maks);
export const banyak = (f: Isian, n: string): string[] => { const v = f[n]; return (Array.isArray(v) ? v : v === undefined ? [] : [v]).filter((x): x is string => typeof x === 'string'); };
export const berkasDari = (f: Isian, n: string): File[] => { const v = f[n]; return (Array.isArray(v) ? v : v === undefined ? [] : [v]).filter((x): x is File => typeof x === 'object' && x.size > 0); };
export const bulat = (s: string, min: number, maks: number): number | null => { const v = Number(s.replace(',', '.')); return s.trim() !== '' && Number.isFinite(v) ? Math.max(min, Math.min(maks, Math.round(v))) : null; };
export const TGL = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const WIB = 7 * 3600_000;
/** „2027-01-05T07:30“ (WIB) ↔ milidetik. */
export const keMs = (s: string): number | null => { const m = /^(\d{4}-\d\d-\d\d)T(\d\d:\d\d)/.exec(s), v = m ? Date.parse(`${m[1]}T${m[2]}:00Z`) - WIB : NaN; return Number.isFinite(v) ? v : null; };
export const keLokal = (ms: number): string => new Date(ms + WIB).toISOString().slice(0, 16);
export const cariMurid = (g: { a: AkunKelas }, id: string): Murid | undefined => g.a.siswa.find((m) => m.id === id);
export const nomorBaru = (awal: string): string => newId(awal);

/* ── berkas: di R2 privat, hanya lewat rute yang memeriksa sesinya ──────── */

export class BerkasSalah extends Error {}
/** `ruang`: „m“ untuk materi kelas, „s/<id siswa>“ untuk kiriman siswa. */
export async function simpanBerkas(store: Store, k: string, ruang: string, f: File): Promise<Berkas> {
  const buf = await f.arrayBuffer(), jenis = kenali(buf);
  if (!jenis || jenis === 'mp4' || jenis === 'webm') throw new BerkasSalah('Berkas harus foto (JPG, PNG, WebP) atau PDF.');
  if (buf.byteLength > 8 * 1024 * 1024) throw new BerkasSalah('Berkas paling besar 8 MB.');
  const nama = `${newId('f')}.${jenis}`;
  await store.b.put(`kelas/${k}/berkas/${ruang}/${nama}`, buf, { httpMetadata: { contentType: TIPE[jenis] } });
  return { f: nama, n: f.name.replace(/[^\p{L}\p{N} ._()-]/gu, '').slice(-80) || nama, t: TIPE[jenis], b: buf.byteLength };
}
export async function kirimBerkas(c: Ctx, k: string, ruang: string, f: string): Promise<Response> {
  const m = /^f_[0-9A-Z]{20}\.(jpg|png|webp|pdf)$/.exec(f), o = m ? await c.env.DATA.get(`kelas/${k}/berkas/${ruang}/${f}`) : null;
  if (!o) return c.text('Berkas tidak ditemukan.', 404);
  return new Response(o.body, { headers: { 'content-type': TIPE[m![1] as 'jpg'], 'content-disposition': `inline; filename="${f}"`, 'cache-control': 'private, max-age=3600', 'x-content-type-options': 'nosniff' } });
}

/* ── unduhan ────────────────────────────────────────────────────────────── */

export const unduhXlsx = (nama: string, lembar: LembarTulis[]): Response => new Response(tulisXlsx(lembar), { headers: {
  'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'content-disposition': `attachment; filename="${nama.replace(/[^\w.-]+/g, '-')}.xlsx"`, 'cache-control': 'no-store',
} });
