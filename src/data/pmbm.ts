/**
 * PMBM: aturan buka/tutup, petugas yang sedang melayani, banner yang sedang tampil, tulisan bagian PMBM (k/pmbm.json),
 * dan isi awal 2027/2028. Semua bisa diubah di portal; kode hanya memegang nilai awal.
 *
 * Isi awal PMBM 2027/2028 untuk RA, MI, MTs — ditulis SEKALI; sesudahnya milik portal (ubah/hapus tidak ditimpa).
 * Sumber: pamflet PMBM MI Al Huda 2027/2028. Jadwal & narahubung RA/MTs disamakan dengan MI, bisa diubah di portal.
 */
import type { Store } from '../lib/store.ts';
import { BANNER, PETUGAS, PPDB } from './defs.ts';
import { ambil, daftar, simpan, type IxItem } from './koleksi.ts';
import { hariIni } from '../lib/text.ts';

export type StatusPpdb = 'buka' | 'segera' | 'tutup';
type NilaiPpdb = { mode?: unknown; buka?: unknown; tutup?: unknown };
const s = (v: unknown) => (typeof v === 'string' ? v : '');

/** Manual menang atas tanggal; tanpa pilihan manual, tanggal WIB yang menentukan. */
export function statusPpdb(x: NilaiPpdb | undefined, kini = hariIni()): StatusPpdb {
  const mode = s(x?.mode), buka = s(x?.buka), tutup = s(x?.tutup);
  if (mode === 'buka') return 'buka';
  if (mode === 'tutup') return 'tutup';
  return buka > kini ? 'segera' : tutup >= kini ? 'buka' : 'tutup';
}
/** Gelombang yang masih perlu ditampilkan: sedang atau akan dibuka, atau ditutup sementara sebelum tanggal tutupnya. */
export const masihPpdb = (x: NilaiPpdb | undefined, kini = hariIni()) => s(x?.mode) === 'buka' || s(x?.tutup) >= kini;

/**
 * Ke mana tombol Daftar membuka (pemilik, 31 Des 2026: „Link sementara pendaftaran PMBM yg di buka make link ini“, „link
 * pendaftaran yg milik yapida.sch.id di aktifin manual dr portal“). Formulir milik situs hanya hidup bila dipilih di Meja PMBM.
 */
export const JALUR: [string, string][] = [['luar', 'Link di bawah, tombolnya tampil sekarang'], ['luar-tanggal', 'Link di bawah, tampil mulai tanggal buka'], ['situs', 'Formulir milik yapida.sch.id, mengikuti jadwal'], ['mati', 'Tanpa pendaftaran daring, hubungi petugas saja']];
export const tautanSah = (v: unknown): string => {
  const t = s(v).trim();
  if (!t || t.length > 300) return '';
  try { const u = new URL(t); return u.protocol === 'https:' && !u.username && !u.password ? u.toString() : ''; } catch { return ''; }
};
type Jalur = Pick<AturPmbm, 'jalur' | 'tautan'>;
const tautanUntuk = (x: Record<string, unknown> | undefined, a: Jalur) => tautanSah(x?.tautan) || tautanSah(a.tautan);
/** Status yang dilihat orang tua: link yang tampil sekarang berarti pendaftarannya sudah dibuka. */
export function statusTampil(x: Record<string, unknown> | undefined, a: Jalur, kini = hariIni()): StatusPpdb {
  const st = statusPpdb(x, kini);
  return st === 'segera' && a.jalur === 'luar' && tautanUntuk(x, a) ? 'buka' : st;
}
/** Tombol Daftar satu gelombang: link luar, formulir situs, atau tidak ada (null). */
export function pintuDaftar(x: Record<string, unknown> | undefined, a: Jalur, kini = hariIni()): { luar?: string } | null {
  if (statusTampil(x, a, kini) !== 'buka' || a.jalur === 'mati') return null;
  if (a.jalur === 'situs') return x?.formulir === true ? {} : null;
  const luar = tautanUntuk(x, a);
  return luar ? { luar } : null;
}

const dalamTanggal = (x: Record<string, unknown> | undefined, kini: string) => (!s(x?.mulai) || s(x?.mulai) <= kini) && (!s(x?.sampai) || s(x?.sampai) >= kini);

/** Nomor WhatsApp dalam bentuk wa.me (62…); kosong bila bukan nomor. */
export const nomorWa = (t: string) => (t.replace(/[\s.()-]/g, '').match(/(?:\+?62|0)8\d{7,12}/)?.[0] ?? '').replace(/^\+/, '').replace(/^0/, '62');

export interface Petugas { id: string; nama: string; unit: string; wa: string; nomor: string; tugas: string; jam: string }
export const petugasMelayani = (x: Record<string, unknown> | undefined, kini = hariIni()) => (s(x?.aktif) === 'nyala' ? true : s(x?.aktif) === 'mati' ? false : dalamTanggal(x, kini));

/** Petugas yang sedang melayani: milik lembaga itu dulu, lalu petugas yayasan (untuk semua lembaga). */
export function petugasAktif(items: IxItem[], unit?: string, kini = hariIni()): Petugas[] {
  const a = items.filter((it) => petugasMelayani(it.x, kini) && nomorWa(s(it.x?.wa))).map((it) => ({ id: it.id, nama: it.j, unit: it.u, wa: nomorWa(s(it.x?.wa)), nomor: s(it.x?.wa), tugas: s(it.x?.tugas), jam: s(it.x?.jam) }));
  if (!unit) return a;
  const milik = a.filter((p) => p.unit === unit);
  return milik.length ? milik : a.filter((p) => p.unit === 'yayasan');
}

export interface Banner { id: string; judul: string; unit: string; gambar: string; ket: string; tautan: string }
export const bannerTampil = (items: IxItem[], tempat: 'beranda' | 'lembaga', unit?: string, kini = hariIni()): Banner[] => items
  .filter((it) => it.g && dalamTanggal(it.x, kini) && [tempat, 'semua'].includes(s(it.x?.tempat) || 'semua') && (!unit || it.u === unit))
  .map((it) => ({ id: it.id, judul: it.j, unit: it.u, gambar: it.g!, ket: it.r ?? '', tautan: s(it.x?.tautan) }));

/* ── tulisan bagian PMBM ─────────────────────────────────────────────────── */

export const LATAR: [string, string][] = [['gading', 'Gading keemasan (terang)'], ['zamrud', 'Zamrud tua (gelap)'], ['langit', 'Biru langit (terang)']];
export interface AturPmbm { tampil: boolean; latar: string; judul: string; arab: string; moto: string; sapaBelum: string; sapaBuka: string; sapaTutup: string; langkah: string[]; pesanWa: string; jalur: string; tautan: string; labelTautan: string; langkahLuar: string[] }
export const ATUR_BAWAAN: AturPmbm = {
  tampil: true, latar: 'gading', judul: 'Penerimaan Murid Baru Madrasah', arab: 'أَهْلًا وَسَهْلًا', moto: 'Mandiri • Berkualitas',
  sapaBelum: 'Assalamu’alaikum warahmatullahi wabarakatuh. Pendaftaran insya Allah dibuka mulai {tanggal}. Sambil menanti, Ayah dan Bunda bisa menyiapkan akta kelahiran, Kartu Keluarga, KTP orang tua, dan pas foto ananda.',
  sapaBuka: 'Assalamu’alaikum warahmatullahi wabarakatuh. Pendaftaran sudah dibuka. Ayah dan Bunda bisa mendaftarkan ananda langsung dari halaman ini, dari rumah.',
  sapaTutup: 'Pendaftaran sedang ditutup. Hubungi petugas kami untuk keterangan lebih lanjut.',
  langkah: ['Pilih madrasah dan isi formulir', 'Unggah foto berkas, boleh menyusul', 'Simpan nomor pendaftaran', 'Pantau hasilnya di Cek status'],
  jalur: 'luar', tautan: 'https://forms.gle/ik6VKZNbYbvT1BRx7', labelTautan: 'Link Pendaftaran',
  langkahLuar: ['Tekan tombol Link Pendaftaran', 'Isi formulirnya, lalu kirim', 'Siapkan berkas persyaratan', 'Konfirmasi ke petugas lewat WhatsApp'],
  pesanWa: 'Assalamu’alaikum, saya ingin bertanya tentang pendaftaran murid baru {lembaga} tahun pelajaran {tahun}.',
};
const K_ATUR = 'k/pmbm.json';
export async function aturPmbm(store: Store): Promise<AturPmbm> {
  return { ...ATUR_BAWAAN, ...((await store.get<Partial<AturPmbm>>(K_ATUR)) ?? {}) };
}
export const simpanAturPmbm = async (store: Store, a: Partial<AturPmbm>) => store.put(K_ATUR, { ...(await store.get<Partial<AturPmbm>>(K_ATUR)), ...a });
export const langkahDaftar = (a: AturPmbm): string[] => (a.jalur === 'situs' ? a.langkah : a.jalur === 'mati' ? [] : a.langkahLuar);
export const isiPola = (t: string, v: Record<string, string>) => t.replace(/\{(\w+)\}/g, (m, k: string) => v[k] ?? m);
export const tautWa = (wa: string, a: Pick<AturPmbm, 'pesanWa'>, lembaga: string, tahun: string) => `https://wa.me/${wa}?text=${encodeURIComponent(isiPola(a.pesanWa, { lembaga, tahun }))}`;

/** Semua yang dibutuhkan tampilan PMBM publik (yang tayang saja). */
export async function isiPmbm(store: Store) {
  const [atur, ppdb, banner, petugas] = await Promise.all([aturPmbm(store), daftar(store, 'ppdb', { tayang: true, limit: 200 }), daftar(store, 'banner', { tayang: true, limit: 60 }), daftar(store, 'petugas', { tayang: true, limit: 60 })]);
  return { atur, ppdb, banner, petugas };
}

/* ── isi awal ────────────────────────────────────────────────────────────── */

const TANDA = 'k/seed-pmbm2027.json';
const TANDA2 = 'k/seed-pmbm2027-b.json';
const BERKAS = ['Fotokopi akta kelahiran', 'Fotokopi Kartu Keluarga (KK)', 'Fotokopi KTP orang tua', 'Pas foto calon peserta didik', 'Usia sesuai ketentuan'];
const ALUR = ['Isi formulir pendaftaran online di halaman ini.', 'Simpan nomor pendaftaran yang muncul.', 'Konfirmasi ke panitia lewat WhatsApp.', 'Serahkan berkas persyaratan ke madrasah.', 'Pantau hasilnya di menu Cek status pendaftaran.'];
const JADWAL = `## Jadwal gelombang\n\n- **Gelombang I:** 4 Januari – 31 Maret 2027\n- **Gelombang II:** 1 April – 31 Mei 2027\n- **Gelombang III:** 1 – 30 Juni 2027`;
const LOKASI = 'Untuk ketentuan jumlah berkas, ukuran dan latar pas foto, serta KTP orang tua, silakan konfirmasi kepada panitia.\n\n**Lokasi pendaftaran:** Jl. Yapida No. 3, Kp. Kuda-kuda RT 003 RW 002, Desa Sukakarya, Kecamatan Sukakarya, Kabupaten Bekasi.';
const PROGRAM_MI = `Mencetak generasi Qur’ani, berprestasi, dan berakhlak mulia.\n\n## Keunggulan dan program\n\n- Pembelajaran Al-Qur’an, tahsin, dan tahfiz\n- Pembiasaan ibadah dan akhlak mulia\n- Penguatan akademik dan literasi\n- Pembiasaan bahasa Arab dan Inggris lewat kosakata dan percakapan sederhana\n- Pendampingan tumbuh kembang peserta didik\n- Pengembangan minat, bakat, dan prestasi\n- Pramuka dan kegiatan olahraga`;

/** Pamflet MI yang sudah diunggah panitia lewat portal (31 Des 2026). */
const PAMFLET_MI = '2026/12/edv4j1phpxge0smfjz38.jpg';

const GELOMBANG = [
  { id: 'ppdb_000000000000PMBMMI27', unit: 'mi-al-huda', nama: 'MI Al Huda', sasaran: 'siswa baru kelas 1 dan siswa pindahan kelas 2–6', syarat: BERKAS, info: `${PROGRAM_MI}\n\n${JADWAL}\n\n${LOKASI}` },
  { id: 'ppdb_000000000000PMBMRA27', unit: 'ra-al-huda', nama: 'RA Al Huda', sasaran: 'Kelompok A dan Kelompok B', syarat: BERKAS, info: `${JADWAL}\n\n${LOKASI}` },
  { id: 'ppdb_000000000000PMBMMT27', unit: 'mts-al-huda', nama: 'MTs Al Huda', sasaran: 'siswa baru kelas 7 dan siswa pindahan kelas 8–9', syarat: [...BERKAS, 'Fotokopi ijazah atau surat keterangan lulus SD/MI (siswa baru)'], info: `${JADWAL}\n\n${LOKASI}` },
];

export async function seedPmbm(store: Store, now = Date.now()): Promise<void> {
  if (await store.get(TANDA2)) return;
  if (!(await store.get(TANDA))) await seedGelombang(store, now);
  await seedTampilan(store, now);
  await store.put(TANDA2, { at: now });
}

/** Petugas dan banner awal, serta kolom baru „Untuk siapa“ pada gelombang yang belum mengisinya. */
async function seedTampilan(store: Store, now: number): Promise<void> {
  const awal = { penulis: 'sistem', penulisNama: 'Isi awal' };
  if (!(await daftar(store, 'petugas', { limit: 1 })).length) {
    await simpan(store, PETUGAS, { idBaru: 'petu_000000000000PMBMWA27', unit: 'yayasan', status: 'tayang', judul: 'Panitia PMBM Al-Huda', d: { wa: '0856-8817-934', tugas: 'Informasi dan pendaftaran RA, MI, MTs', aktif: 'nyala', urut: 1 }, ...awal }, now);
  }
  if (!(await daftar(store, 'banner', { limit: 1 })).length) {
    await simpan(store, BANNER, { idBaru: 'bann_000000000000PMBMMI27', unit: 'mi-al-huda', status: 'tayang', judul: 'PMBM MI Al Huda 2027/2028', d: { gambar: PAMFLET_MI, ket: 'Siswa baru kelas 1 dan siswa pindahan kelas 2–6.', tempat: 'semua', urut: 2 }, ...awal }, now);
  }
  for (const g of GELOMBANG) {
    const d = await ambil(store, 'ppdb', g.id);
    if (!d || d.d.sasaran) continue;
    await simpan(store, PPDB, { id: d.id, unit: d.unit, status: d.status, judul: d.judul, tanggal: d.tanggal, d: { ...d.d, mode: d.d.mode ?? 'otomatis', sasaran: g.sasaran.charAt(0).toUpperCase() + g.sasaran.slice(1) }, penulis: d.penulis, penulisNama: d.penulisNama }, now);
  }
}

async function seedGelombang(store: Store, now: number): Promise<void> {
  for (const g of GELOMBANG) {
    if (await ambil(store, 'ppdb', g.id)) continue;
    // Panitia sudah membuat sendiri gelombang tahun ini → jangan digandakan.
    if ((await daftar(store, 'ppdb', { unit: g.unit, limit: 50 })).some((it) => it.x?.tahun === '2027/2028')) continue;
    await simpan(store, PPDB, {
      idBaru: g.id, unit: g.unit, status: 'tayang', judul: `PMBM ${g.nama} 2027/2028`, penulis: 'sistem', penulisNama: 'Isi awal',
      d: {
        tahun: '2027/2028', buka: '2027-01-04', tutup: '2027-06-30', formulir: true, syarat: g.syarat, alur: ALUR, info: g.info,
        ringkasan: `Penerimaan murid baru ${g.nama} tahun pelajaran 2027/2028: ${g.sasaran}. Daftar online mulai 4 Januari 2027.`,
        kontak: 'Panitia PMBM · WhatsApp 0856-8817-934',
      },
    }, now);
  }
  await store.put(TANDA, { at: now });
}
