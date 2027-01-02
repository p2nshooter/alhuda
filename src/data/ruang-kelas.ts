/**
 * Isi aplikasi kelas (pemilik, 1 Jan 2027: „management guru dan murid kaya portal RDM perkelas, tp bikin lebih canggih lagi“):
 * absensi, jadwal, jurnal, materi, tugas & ujian, nilai, leger, rapor, catatan, pengumuman, dan pesan satu kelas.
 *
 * Semua di R2 privat di bawah kelas/<kelas>/…; yang terikat semester di kelas/<kelas>/<periode>/…. Satu dokumen per jenis,
 * supaya satu halaman cukup membaca beberapa kunci saja. Nilai tugas daring tidak disalin ke buku nilai: dibaca dari ringkasan
 * (customMetadata) kumpulan jawaban, jadi satu kelas yang menyerahkan bersamaan tidak berebut satu kunci.
 */
import type { Store } from '../lib/store.ts';
import { tahunPelajaran } from '../lib/text.ts';
import { KURIKULUM } from './kurikulum.ts';
import type { Murid } from './kelas.ts';
import { nilaiPaket, semesterKini, type HasilNilai, type Jawaban, type Paket, type Semester } from './soal.ts';

/* ── kelas & periode ────────────────────────────────────────────────────── */

export const jenjangKelas = (k: string): 'mi' | 'mts' => (k.endsWith('mts') ? 'mts' : 'mi');
export const tingkatKelas = (k: string): number => Number(k[0]);
export const unitKelas = (k: string): string => `${jenjangKelas(k)}-al-huda`;
export const labelKelas = (k: string): string => `Kelas ${k[0]} ${jenjangKelas(k) === 'mts' ? 'MTs' : 'MI'}`;
export const faseKelas = (k: string): string => { const t = tingkatKelas(k); return t <= 2 ? 'A' : t <= 4 ? 'B' : t <= 6 ? 'C' : 'D'; };

export interface Periode { id: string; tahun: string; semester: Semester; nama: string }
const buatPeriode = (tahun: string, semester: Semester): Periode => ({ id: `${tahun.replace('/', '-')}-${semester}`, tahun, semester, nama: `Semester ${semester === 'ganjil' ? 'Ganjil' : 'Genap'} ${tahun}` });
export const periodeKini = (t = Date.now()): Periode => buatPeriode(tahunPelajaran(t), semesterKini(t));
/** Periode yang bisa dibuka: tahun ini dan tahun sebelumnya (paling awal 2026/2027), terbaru dulu, tanpa semester yang belum mulai. */
export function daftarPeriode(now = Date.now()): Periode[] {
  const kini = periodeKini(now), th = Number(kini.tahun.slice(0, 4)), out: Periode[] = [];
  for (const y of [th, th - 1]) if (y >= 2026) for (const s of ['genap', 'ganjil'] as const) if (y !== th || s === 'ganjil' || kini.semester === 'genap') out.push(buatPeriode(`${y}/${y + 1}`, s));
  return out;
}
export const cariPeriode = (id: string | undefined, now = Date.now()): Periode => daftarPeriode(now).find((p) => p.id === id) ?? periodeKini(now);

/* ── pengaturan kelas & mata pelajaran ──────────────────────────────────── */

export type JenisNilai = 'tugas' | 'uh' | 'pts' | 'pas';
export const JENIS_NILAI: JenisNilai[] = ['tugas', 'uh', 'pts', 'pas'];
export const NAMA_NILAI: Record<JenisNilai, string> = { tugas: 'Tugas', uh: 'Ulangan harian', pts: 'PTS', pas: 'PAS' };

export interface Orang { n: string; nip: string }
export interface Atur {
  wali?: Orang; kepala?: Orang;
  /** Batas tuntas umum dan per mata pelajaran. */
  kkm: number; kkmMapel: Record<string, number>;
  bobot: Record<JenisNilai, number>;
  /** Mata pelajaran tambahan kelas ini dan mata pelajaran kurikulum yang tidak dipakai. */
  tambah: { slug: string; nama: string }[]; sembunyi: string[];
  /** Hari sekolah: 1 Senin … 6 Sabtu. */
  hari: number[];
  /** Siswa boleh melihat peringkatnya sendiri. */
  peringkat: boolean;
  ekskul: string[];
  tempat: string;
}
export const ATUR_AWAL: Atur = { kkm: 75, kkmMapel: {}, bobot: { tugas: 20, uh: 30, pts: 20, pas: 30 }, tambah: [], sembunyi: [], hari: [1, 2, 3, 4, 5, 6], peringkat: false, ekskul: ['Pramuka'], tempat: '' };
export const kAtur = (k: string) => `kelas/${k}/atur.json`;
export const ambilAtur = async (store: Store, k: string): Promise<Atur> => ({ ...ATUR_AWAL, ...((await store.get<Partial<Atur>>(kAtur(k))) ?? {}) });

export type Kelompok = 'A' | 'B' | 'C';
export const NAMA_KELOMPOK: Record<Kelompok, string> = { A: 'Pendidikan Agama Islam dan Bahasa Arab', B: 'Mata pelajaran umum', C: 'Muatan lokal' };
export interface MapelKelas { slug: string; nama: string; singkat: string; ikon: string; kel: Kelompok }
const SINGKAT: Record<string, string> = { 'quran-hadis': 'QH', 'akidah-akhlak': 'AA', fikih: 'FIK', ski: 'SKI', 'bahasa-arab': 'B.AR', 'pendidikan-pancasila': 'PP', 'bahasa-indonesia': 'B.IN', matematika: 'MTK', ipas: 'IPAS', ipa: 'IPA', ips: 'IPS', 'seni-budaya': 'SB', 'seni-prakarya': 'SBP', pjok: 'PJOK', 'bahasa-inggris': 'B.ING', informatika: 'INF', tahfidz: 'THF', btq: 'BTQ', 'nahwu-sharaf': 'NS' };
const PAI = new Set(['quran-hadis', 'akidah-akhlak', 'fikih', 'ski', 'bahasa-arab']), MULOK = new Set(['tahfidz', 'btq', 'nahwu-sharaf']);

/** Mata pelajaran kelas ini menurut kurikulum madrasah (src/data/kurikulum.ts), disesuaikan pengaturan kelas. */
export function mapelKelas(k: string, atur: Atur, semua = false): MapelKelas[] {
  const t = tingkatKelas(k);
  const baku = KURIKULUM[jenjangKelas(k)].mapel.filter((m) => m.kelas.includes(t)).map((m): MapelKelas => ({
    slug: m.slug, nama: m.nama.replace(/\s*\(.*\)$/, ''), singkat: SINGKAT[m.slug] ?? m.nama.slice(0, 4).toUpperCase(), ikon: m.ikon, kel: PAI.has(m.slug) ? 'A' : MULOK.has(m.slug) ? 'C' : 'B',
  }));
  const lain = atur.tambah.map((m): MapelKelas => ({ slug: m.slug, nama: m.nama, singkat: m.nama.split(/\s+/).map((x) => x[0]).join('').toUpperCase().slice(0, 4) || 'LAIN', ikon: '📘', kel: 'C' }));
  const urut = { A: 0, B: 1, C: 2 };
  return [...baku, ...lain].filter((m) => semua || !atur.sembunyi.includes(m.slug)).sort((a, b) => urut[a.kel] - urut[b.kel]);
}
export const kkmUntuk = (atur: Atur, slug: string): number => atur.kkmMapel[slug] ?? atur.kkm;

/* ── absensi ────────────────────────────────────────────────────────────── */

export type Hadir = 'H' | 'S' | 'I' | 'A' | 'T';
export const NAMA_HADIR: Record<Hadir, string> = { H: 'Hadir', S: 'Sakit', I: 'Izin', A: 'Alpa', T: 'Terlambat' };
/** Satu hari: hanya yang tidak biasa yang ditulis; selebihnya hadir. */
export interface HariAbsen { s: Record<string, Exclude<Hadir, 'H'>>; c?: Record<string, string>; at: number; oleh?: string }
export interface Absen { h: Record<string, HariAbsen> }
export const kAbsen = (k: string, p: string) => `kelas/${k}/${p}/absen.json`;
export interface RekapAbsen { hari: number; H: number; S: number; I: number; A: number; T: number; persen: number | null }
export function rekapAbsen(a: Absen | null, mid: string, bulan?: string): RekapAbsen {
  const r: RekapAbsen = { hari: 0, H: 0, S: 0, I: 0, A: 0, T: 0, persen: null };
  for (const [tgl, h] of Object.entries(a?.h ?? {})) {
    if (bulan && !tgl.startsWith(bulan)) continue;
    r.hari += 1; r[h.s[mid] ?? 'H'] += 1;
  }
  if (r.hari) r.persen = Math.round(((r.H + r.T) / r.hari) * 100);
  return r;
}
export const hariKe = (tgl: string): number => new Date(`${tgl}T00:00:00Z`).getUTCDay();

/* ── jadwal ─────────────────────────────────────────────────────────────── */

/** `l` berisi nama kegiatan bersama (istirahat, shalat Dhuha) yang sama di semua hari. */
export interface JamPelajaran { m: string; s: string; l?: string }
export interface Jadwal { jam: JamPelajaran[]; h: Record<string, string[]> }
export const kJadwal = (k: string) => `kelas/${k}/jadwal.json`;
export const NAMA_HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
export const jadwalAwal = (k: string): Jadwal => ({
  jam: jenjangKelas(k) === 'mts'
    ? [['07:00', '07:40'], ['07:40', '08:20'], ['08:20', '09:00'], ['09:00', '09:40'], ['09:40', '10:10', 'Istirahat'], ['10:10', '10:50'], ['10:50', '11:30'], ['11:30', '12:10'], ['12:10', '12:50', 'Shalat Zuhur'], ['12:50', '13:30']].map(jam)
    : [['07:00', '07:35'], ['07:35', '08:10'], ['08:10', '08:45'], ['08:45', '09:20'], ['09:20', '09:50', 'Istirahat'], ['09:50', '10:25'], ['10:25', '11:00'], ['11:00', '11:35']].map(jam),
  h: {},
});
const jam = (x: string[]): JamPelajaran => ({ m: x[0]!, s: x[1]!, ...(x[2] ? { l: x[2] } : {}) });
/** Pelajaran satu hari, jam yang bersambung dengan pelajaran yang sama digabung. */
export function pelajaranHari(j: Jadwal | null, hari: number): { m: string; s: string; slug?: string; l?: string }[] {
  const out: { m: string; s: string; slug?: string; l?: string }[] = [];
  (j?.jam ?? []).forEach((x, i) => {
    const slug = x.l ? undefined : j!.h[hari]?.[i] || undefined, akhir = out[out.length - 1];
    if (!slug && !x.l) return;
    if (slug && akhir?.slug === slug && akhir.s === x.m) akhir.s = x.s;
    else out.push({ m: x.m, s: x.s, ...(slug ? { slug } : { l: x.l! }) });
  });
  while (out.length && out[out.length - 1]!.l) out.pop();
  return out.some((x) => x.slug) ? out : [];
}

/* ── jurnal mengajar & catatan siswa ────────────────────────────────────── */

export interface Jurnal { id: string; tgl: string; jam: string; mapel: string; materi: string; catatan: string; oleh: string }
export const kJurnal = (k: string, p: string) => `kelas/${k}/${p}/jurnal.json`;
export interface Catatan { id: string; mid: string; tgl: string; j: 'prestasi' | 'pembinaan'; poin: number; isi: string; oleh: string; tampil: boolean }
export const kCatatan = (k: string, p: string) => `kelas/${k}/${p}/catatan.json`;

/* ── materi & pengumuman ────────────────────────────────────────────────── */

export interface Berkas { f: string; n: string; t: string; b: number }
export interface Materi { id: string; mapel: string; judul: string; ring: string; at: number; st: 'draf' | 'tayang'; oleh: string; p: string; taut?: string; berkas?: Berkas }
export const kMateri = (k: string) => `kelas/${k}/materi.json`;
export const kIsiMateri = (k: string, id: string) => `kelas/${k}/materi/${id}.json`;
export const kBaca = (k: string, id: string) => `kelas/${k}/baca/${id}/`;
export interface Pengumuman { id: string; judul: string; isi: string; at: number; penting: boolean; oleh: string }
export const kUmum = (k: string) => `kelas/${k}/umum.json`;

/* ── pesan ──────────────────────────────────────────────────────────────── */

export interface Pesan { d: 'g' | 's'; t: string; at: number; oleh?: string }
export interface Obrolan { p: Pesan[]; bg: number; bs: number }
export const kPesan = (k: string, mid: string) => `kelas/${k}/pesan/${mid}.json`;
export const metaPesan = (o: Obrolan) => { const a = o.p[o.p.length - 1]; return { bg: o.bg, bs: o.bs, at: a?.at ?? 0, d: a?.d ?? 'g', t: (a?.t ?? '').slice(0, 70) }; };
export type MetaPesan = ReturnType<typeof metaPesan>;

/* ── tugas & ujian ──────────────────────────────────────────────────────── */

export interface Tugas {
  id: string; mapel: string; judul: string; ket: string;
  /** soal = dikerjakan & dinilai di aplikasi; kumpul = siswa mengirim tulisan atau foto. */
  j: 'soal' | 'kumpul'; paket?: string; butir?: number; uraian?: number;
  /** Masuk ke komponen nilai mana; kosong = latihan saja. */
  nj: JenisNilai | ''; materi?: string;
  dari: number; sampai: number; maks: number; durasi: number;
  kunci: 'langsung' | 'tutup' | 'tidak';
  st: 'draf' | 'tayang'; buat: number; oleh: string;
}
export const kTugas = (k: string, p: string) => `kelas/${k}/${p}/tugas.json`;
export interface Kumpul {
  mid: string; tid: string;
  /** mulai = sedang dikerjakan, kirim = menunggu dinilai, nilai = sudah ada nilai, kembali = diminta memperbaiki. */
  st: 'mulai' | 'kirim' | 'nilai' | 'kembali';
  n: number; mulai: number; t: number; v: number | null;
  jawaban?: Jawaban; skor?: HasilNilai['skor']; benar?: HasilNilai['benar'];
  /** Jawaban percobaan yang sedang berjalan, disimpan berkala supaya tidak hilang bila baterai atau sambungan putus. */
  draf?: Jawaban;
  teks?: string; berkas?: Berkas[]; catatan?: string; telat?: boolean;
  /** Berapa kali halaman ujian ditinggalkan saat mengerjakan. */
  pindah?: number;
}
export type MetaKumpul = Pick<Kumpul, 'st' | 'n' | 't' | 'v' | 'mulai'> & { telat?: boolean };
export const awalKumpul = (k: string, p: string, mid = '') => `kelas/${k}/${p}/kumpul/${mid ? `${mid}/` : ''}`;
export const kKumpul = (k: string, p: string, mid: string, tid: string) => `${awalKumpul(k, p, mid)}${tid}.json`;
export const metaKumpul = (x: Kumpul): MetaKumpul => ({ st: x.st, n: x.n, t: x.t, v: x.v, mulai: x.mulai, ...(x.telat ? { telat: true } : {}) });

/** Ringkasan kumpulan jawaban: satu siswa (mid) atau satu kelas, kuncinya „mid/tid“. */
export async function daftarKumpul(store: Store, k: string, p: string, mid = ''): Promise<Map<string, MetaKumpul>> {
  const awal = awalKumpul(k, p), out = new Map<string, MetaKumpul>();
  let cursor: string | undefined;
  for (let i = 0; i < 8; i += 1) {
    const r = await store.list<MetaKumpul>(awalKumpul(k, p, mid), { limit: 1000, cursor });
    for (const x of r.items) out.set(x.key.slice(awal.length).replace(/\.json$/, ''), x.meta);
    cursor = r.cursor;
    if (!cursor) break;
  }
  return out;
}
/** Saat terakhir percobaan yang sedang berjalan boleh diserahkan. */
export const batasKerja = (x: Tugas, mulai: number): number => (x.durasi ? Math.min(x.sampai, mulai + x.durasi * 60_000) : x.sampai);
/** Satu percobaan dinilai. Nilai tertinggi yang dipakai; soal uraian menunggu dinilai guru. */
export function serahkanSoal(y: Kumpul, p: Paket, j: Jawaban, t: number): Kumpul {
  const h = nilaiPaket(p, j), menunggu = p.uraian.length > 0, { draf: _draf, ...sisa } = y;
  if (!menunggu && typeof y.v === 'number' && y.v > h.nilai) return { ...sisa, st: 'nilai', t };
  return { ...sisa, st: menunggu ? 'kirim' : 'nilai', t, v: menunggu ? null : h.nilai, jawaban: j, skor: h.skor, benar: h.benar };
}
/** Waktunya habis sebelum diserahkan: jawaban yang sudah tersimpan dinilai. Kelonggaran semenit untuk sambungan lambat. */
export const lewatWaktu = (x: Tugas, y: Pick<Kumpul, 'st' | 'mulai'>, now = Date.now()): boolean => y.st === 'mulai' && now > batasKerja(x, y.mulai) + 60_000;
export async function tutupPercobaan(store: Store, k: string, p: string, x: Tugas, mid: string, paket: Paket): Promise<Kumpul | null> {
  const kosong: Jawaban = { pg: paket.pg.map(() => null), jodoh: paket.jodoh.kiri.map(() => null), isian: paket.isian.map(() => ''), uraian: paket.uraian.map(() => '') };
  return store.cas<Kumpul>(kKumpul(k, p, mid, x.id), (y) => (y && lewatWaktu(x, y) ? serahkanSoal(y, paket, y.draf ?? kosong, batasKerja(x, y.mulai)) : null), 'Nilai tugas', metaKumpul);
}
export type KeadaanTugas = 'draf' | 'nanti' | 'buka' | 'tutup';
export const keadaanTugas = (t: Tugas, now = Date.now()): KeadaanTugas => (t.st === 'draf' ? 'draf' : now < t.dari ? 'nanti' : now > t.sampai ? 'tutup' : 'buka');

/* ── buku nilai ─────────────────────────────────────────────────────────── */

export interface Kolom { id: string; j: JenisNilai; n: string; m?: string; t: string }
export interface BukuNilai { k: Record<string, Kolom[]>; n: Record<string, Record<string, number>> }
export const kNilai = (k: string, p: string) => `kelas/${k}/${p}/nilai.json`;
export const nilaiKosong = (): BukuNilai => ({ k: {}, n: {} });
export interface KolomIsi extends Kolom { nilai: Record<string, number>; tugas?: string }

/** Kolom satu mata pelajaran: yang diisi guru ditambah tugas daring yang masuk nilai. */
export function kolomMapel(slug: string, buku: BukuNilai | null, tugas: Tugas[], kumpul: Map<string, MetaKumpul>): KolomIsi[] {
  const manual = (buku?.k[slug] ?? []).map((x): KolomIsi => ({ ...x, nilai: buku?.n[x.id] ?? {} }));
  const daring = tugas.filter((t) => t.mapel === slug && t.nj && t.st === 'tayang').map((t): KolomIsi => {
    const nilai: Record<string, number> = {};
    for (const [kunci, m] of kumpul) if (kunci.endsWith(`/${t.id}`) && typeof m.v === 'number') nilai[kunci.slice(0, -t.id.length - 1)] = m.v;
    return { id: t.id, j: t.nj as JenisNilai, n: t.judul, m: t.materi, t: new Date(t.dari + 7 * 3600_000).toISOString().slice(0, 10), nilai, tugas: t.id };
  });
  const urut = { tugas: 0, uh: 1, pts: 2, pas: 3 };
  return [...manual, ...daring].sort((a, b) => urut[a.j] - urut[b.j] || a.t.localeCompare(b.t));
}

const rata = (x: number[]): number | null => (x.length ? x.reduce((a, b) => a + b, 0) / x.length : null);
export interface NilaiMapel { per: Record<JenisNilai, number | null>; akhir: number | null }
/** Nilai akhir = rata-rata tiap komponen × bobotnya, dibagi bobot komponen yang sudah ada nilainya. */
export function nilaiMapel(kolom: KolomIsi[], mid: string, bobot: Atur['bobot']): NilaiMapel {
  const per = {} as NilaiMapel['per'];
  let jumlah = 0, pembagi = 0;
  for (const j of JENIS_NILAI) {
    const r = rata(kolom.filter((x) => x.j === j && typeof x.nilai[mid] === 'number').map((x) => x.nilai[mid]!));
    per[j] = r === null ? null : Math.round(r);
    if (r !== null && bobot[j] > 0) { jumlah += r * bobot[j]; pembagi += bobot[j]; }
  }
  return { per, akhir: pembagi ? Math.round(jumlah / pembagi) : null };
}

/** Predikat dengan panjang rentang yang sama di atas batas tuntas. */
export function predikat(v: number | null, kkm: number): '' | 'A' | 'B' | 'C' | 'D' {
  if (v === null) return '';
  const r = (100 - kkm) / 3;
  return v < kkm ? 'D' : v < kkm + r ? 'C' : v < kkm + 2 * r ? 'B' : 'A';
}
export const ARTI_PREDIKAT: Record<'A' | 'B' | 'C' | 'D', string> = { A: 'sangat baik', B: 'baik', C: 'cukup baik', D: 'perlu bimbingan' };

/** Capaian kompetensi rapor: lingkup materi dengan nilai tertinggi dan terendah; tanpa lingkup materi, dari predikatnya. */
export function deskripsiCapaian(nama: string, mapel: string, kolom: KolomIsi[], mid: string, akhir: number | null, kkm: number): string {
  const p = predikat(akhir, kkm);
  if (!p) return '';
  const ada = kolom.filter((x) => x.m?.trim() && typeof x.nilai[mid] === 'number').map((x) => ({ m: x.m!.trim(), v: x.nilai[mid]! })).sort((a, b) => b.v - a.v);
  const satu = [...new Map(ada.map((x) => [x.m.toLowerCase(), x] as const)).values()];
  const sebut = nama.split(/\s+/)[0]!.toLowerCase().replace(/^./, (x) => x.toUpperCase());
  if (!satu.length) return `${sebut} menunjukkan penguasaan yang ${ARTI_PREDIKAT[p]} dalam ${mapel}.`;
  const atas = satu[0]!, bawah = satu[satu.length - 1]!;
  const awal = `${sebut} menunjukkan penguasaan yang ${ARTI_PREDIKAT[predikat(atas.v, kkm) as 'A']} dalam ${atas.m}.`;
  return satu.length > 1 && bawah.v < atas.v ? `${awal} ${bawah.v < kkm ? 'Perlu bimbingan lebih lanjut' : 'Perlu terus ditingkatkan'} dalam ${bawah.m}.` : awal;
}

/* ── leger & peringkat ──────────────────────────────────────────────────── */

export interface BarisLeger { m: Murid; n: Record<string, number | null>; jumlah: number; rata: number | null; rank: number | null; kurang: string[] }
export function leger(siswa: Murid[], mapel: MapelKelas[], kolom: Record<string, KolomIsi[]>, atur: Atur): BarisLeger[] {
  const baris = siswa.map((m): BarisLeger => {
    const n: BarisLeger['n'] = {}, kurang: string[] = [], ada: number[] = [];
    for (const x of mapel) {
      const v = nilaiMapel(kolom[x.slug] ?? [], m.id, atur.bobot).akhir;
      n[x.slug] = v;
      if (v !== null) { ada.push(v); if (v < kkmUntuk(atur, x.slug)) kurang.push(x.slug); }
    }
    const jumlah = ada.reduce((a, b) => a + b, 0);
    return { m, n, jumlah, rata: ada.length ? Math.round((jumlah / ada.length) * 10) / 10 : null, rank: null, kurang };
  });
  // Peringkat menurut jumlah nilai; nilai sama, peringkat sama.
  const urut = [...baris].filter((b) => b.rata !== null).sort((a, b) => b.jumlah - a.jumlah);
  urut.forEach((b, i) => { b.rank = i && urut[i - 1]!.jumlah === b.jumlah ? urut[i - 1]!.rank : i + 1; });
  return baris;
}

/* ── rapor ──────────────────────────────────────────────────────────────── */

export interface IsiRapor {
  /** Deskripsi capaian yang ditulis ulang guru, per mata pelajaran. */
  d?: Record<string, string>;
  koku?: string; ekskul?: { n: string; p: string; k: string }[]; prestasi?: { n: string; k: string }[];
  catatan?: string; naik?: '' | 'naik' | 'tinggal'; tb?: string; bb?: string;
}
export interface Rapor { s: Record<string, IsiRapor>; koku?: string; tgl?: string; tayang?: boolean }
export const kRapor = (k: string, p: string) => `kelas/${k}/${p}/rapor.json`;

/** Kalimat bantu catatan wali kelas menurut rata-rata dan kehadiran; guru selalu bisa mengubahnya. */
export function saranCatatan(nama: string, rataan: number | null, r: RekapAbsen, kurang: number, kkm: number): string {
  const s = nama.split(/\s+/)[0]!.toLowerCase().replace(/^./, (x) => x.toUpperCase());
  if (rataan === null) return '';
  const a = rataan >= kkm + (2 * (100 - kkm)) / 3 ? `Alhamdulillah, ${s} menunjukkan hasil belajar yang sangat baik. Pertahankan semangat belajarnya`
    : rataan >= kkm ? `Alhamdulillah, hasil belajar ${s} sudah baik. Teruslah berlatih agar hasilnya semakin meningkat`
      : `${s} perlu lebih tekun belajar dan berlatih dengan pendampingan di rumah`;
  const b = kurang ? `, terutama pada ${kurang} mata pelajaran yang belum tuntas.` : '.';
  return `${a}${b}${r.A > 2 ? ' Kehadiran perlu ditingkatkan.' : r.hari && r.A + r.S + r.I === 0 ? ' Kehadirannya sangat baik.' : ''}`;
}

/* ── daftar yang diubah bersama ─────────────────────────────────────────── */

/** Dokumen berisi satu larik (`x`): baca, ubah, simpan dengan cas. */
export const ambilLarik = async <T>(store: Store, kunci: string): Promise<T[]> => (await store.get<{ x: T[] }>(kunci))?.x ?? [];
export const ubahLarik = async <T>(store: Store, kunci: string, ubah: (x: T[]) => T[], apa: string): Promise<T[]> => (await store.cas<{ x: T[] }>(kunci, (d) => ({ x: ubah(d?.x ?? []) }), apa))?.x ?? [];
