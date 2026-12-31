/**
 * Isi awal PMBM 2027/2028 untuk RA, MI, MTs — ditulis SEKALI; sesudahnya milik portal (ubah/hapus tidak ditimpa).
 * Sumber: pamflet PMBM MI Al Huda 2027/2028. Jadwal & narahubung RA/MTs disamakan dengan MI, bisa diubah di portal.
 */
import type { Store } from '../lib/store.ts';
import { PPDB } from './defs.ts';
import { ambil, daftar, simpan } from './koleksi.ts';

const TANDA = 'k/seed-pmbm2027.json';
const BERKAS = ['Fotokopi akta kelahiran', 'Fotokopi Kartu Keluarga (KK)', 'Fotokopi KTP orang tua', 'Pas foto calon peserta didik', 'Usia sesuai ketentuan'];
const ALUR = ['Isi formulir pendaftaran online di halaman ini.', 'Simpan nomor pendaftaran yang muncul.', 'Konfirmasi ke panitia lewat WhatsApp.', 'Serahkan berkas persyaratan ke madrasah.', 'Pantau hasilnya di menu Cek status pendaftaran.'];
const JADWAL = `## Jadwal gelombang\n\n- **Gelombang I:** 4 Januari – 31 Maret 2027\n- **Gelombang II:** 1 April – 31 Mei 2027\n- **Gelombang III:** 1 – 30 Juni 2027`;
const LOKASI = 'Untuk ketentuan jumlah berkas, ukuran dan latar pas foto, serta KTP orang tua, silakan konfirmasi kepada panitia.\n\n**Lokasi pendaftaran:** Jl. Yapida No. 3, Kp. Kuda-kuda RT 003 RW 002, Desa Sukakarya, Kecamatan Sukakarya, Kabupaten Bekasi.';
const PROGRAM_MI = `Mencetak generasi Qur’ani, berprestasi, dan berakhlak mulia.\n\n## Keunggulan dan program\n\n- Pembelajaran Al-Qur’an, tahsin, dan tahfiz\n- Pembiasaan ibadah dan akhlak mulia\n- Penguatan akademik dan literasi\n- Pembiasaan bahasa Arab dan Inggris lewat kosakata dan percakapan sederhana\n- Pendampingan tumbuh kembang peserta didik\n- Pengembangan minat, bakat, dan prestasi\n- Pramuka dan kegiatan olahraga`;

const GELOMBANG = [
  { id: 'ppdb_000000000000PMBMMI27', unit: 'mi-al-huda', nama: 'MI Al Huda', sasaran: 'siswa baru kelas 1 dan siswa pindahan kelas 2–6', syarat: BERKAS, info: `${PROGRAM_MI}\n\n${JADWAL}\n\n${LOKASI}` },
  { id: 'ppdb_000000000000PMBMRA27', unit: 'ra-al-huda', nama: 'RA Al Huda', sasaran: 'Kelompok A dan Kelompok B', syarat: BERKAS, info: `${JADWAL}\n\n${LOKASI}` },
  { id: 'ppdb_000000000000PMBMMT27', unit: 'mts-al-huda', nama: 'MTs Al Huda', sasaran: 'siswa baru kelas 7 dan siswa pindahan kelas 8–9', syarat: [...BERKAS, 'Fotokopi ijazah atau surat keterangan lulus SD/MI (siswa baru)'], info: `${JADWAL}\n\n${LOKASI}` },
];

export async function seedPmbm(store: Store, now = Date.now()): Promise<void> {
  if (await store.get(TANDA)) return;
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
