/** Definisi koleksi isi. Formulir portal, pemeriksaan isian, ringkasan indeks, dan halaman publik dibangkitkan dari sini. */
import type { Bidang, Koleksi } from './koleksi.ts';
import { PERAN } from './users.ts';
import { RAK } from './buku.ts';
import { GAYA_KOP, JENIS_PENGHARGAAN, METODE_BAYAR, PILIHAN_DESAIN, UNTUK_KWITANSI, WARNA_KOP } from './dokumen.ts';
import { STATUS_SISWA, TINGKAT_SEMUA } from './siswa.ts';

export const GOLONGAN: [string, string][] = [
  ['pendiri', 'Pendiri'], ['pembina', 'Pembina'], ['pengurus', 'Pengurus'], ['pengawas', 'Pengawas'],
  ['pimpinan', 'Pimpinan lembaga'], ['guru', 'Guru / ustadz / ustadzah'], ['staf', 'Staf & tenaga kependidikan'],
];
export const NAMA_GOLONGAN: Record<string, string> = Object.fromEntries(GOLONGAN);

export const SDM: Koleksi = {
  id: 'sdm', nama: 'Struktur & SDM', satu: 'orang', labelJudul: 'Nama lengkap (dengan gelar)', urut: 'nomor', tanpaTanggal: true, sampul: 'foto', ringkasDari: 'bio',
  tingkat: PERAN.lembaga.tingkat,
  bidang: [
    { k: 'golongan', label: 'Kelompok', jenis: 'pilih', pilihan: GOLONGAN, wajib: true, indeks: true, bantuan: 'Menentukan di bagian mana orang ini tampil pada struktur.' },
    { k: 'jabatan', label: 'Jabatan', jenis: 'teks', wajib: true, maks: 120, indeks: true, bantuan: 'Mis. Kepala Madrasah, Wali Kelas 3, Guru Fikih, Bendahara.' },
    { k: 'bidang', label: 'Fokus mengajar / mata pelajaran', jenis: 'teks', maks: 100, indeks: true, bantuan: 'Tampil di kartu guru, mis. Tahfidz Al-Qur’an, Matematika, Komputer & Pemrograman, Bahasa Arab.' },
    { k: 'foto', label: 'Foto', jenis: 'gambar', bantuan: 'Foto setengah badan, wajah terlihat jelas. Dikecilkan otomatis sebelum diunggah.' },
    { k: 'urut', label: 'Nomor urut tampil', jenis: 'angka', bantuan: 'Angka kecil tampil lebih dulu (mis. kepala = 1).' },
    { k: 'bio', label: 'Riwayat singkat (tampil di situs)', jenis: 'markdown', maks: 8000, bantuan: 'Kata pengantar atau pengabdian singkat. Boleh dikosongkan.' },
    // Data kepegawaian — privat (pemilik: „NUPTK, PEG ID, NPK dan seluruh yg privasi jgn di tampilkan, cukup nama foto,
    // nama guru dan focus mengajar nya“). Tampil hanya di portal, tidak pernah di halaman publik.
    { k: 'pendidikan', label: 'Pendidikan terakhir', jenis: 'teks', maks: 120, rahasia: true },
    { k: 'jk', label: 'L/P', jenis: 'pilih', pilihan: [['L', 'Laki-laki'], ['P', 'Perempuan']], rahasia: true },
    { k: 'nuptk', label: 'NUPTK', jenis: 'teks', maks: 20, rahasia: true },
    { k: 'pegId', label: 'PegID', jenis: 'teks', maks: 20, rahasia: true },
    { k: 'npk', label: 'NPK', jenis: 'teks', maks: 20, rahasia: true },
    { k: 'nip', label: 'NIP', jenis: 'teks', maks: 20, rahasia: true },
    { k: 'nik', label: 'NIK', jenis: 'teks', maks: 16, rahasia: true },
    { k: 'tempatLahir', label: 'Tempat lahir', jenis: 'teks', maks: 60, rahasia: true },
    { k: 'tanggalLahir', label: 'Tanggal lahir', jenis: 'tanggal', rahasia: true },
    { k: 'statusPegawai', label: 'Status kepegawaian', jenis: 'teks', maks: 60, rahasia: true, bantuan: 'Mis. GTY, GTT, PNS, Honorer.' },
    { k: 'tmt', label: 'TMT (mulai bertugas)', jenis: 'teks', maks: 20, rahasia: true },
    { k: 'hp', label: 'No. HP/WA', jenis: 'teks', maks: 30, rahasia: true },
    { k: 'email', label: 'E-mail', jenis: 'teks', maks: 100, rahasia: true },
    { k: 'alamat', label: 'Alamat', jenis: 'paragraf', maks: 300, rahasia: true },
  ],
};

export const KABAR: Koleksi = {
  id: 'kabar', nama: 'Kabar & kegiatan', satu: 'kabar', labelJudul: 'Judul', urut: 'baru', sampul: 'sampul', ringkasDari: 'ringkasan',
  bidang: [
    { k: 'kategori', label: 'Kategori', jenis: 'pilih', indeks: true, pilihan: [['kegiatan', 'Kegiatan'], ['prestasi', 'Prestasi'], ['pengumuman', 'Pengumuman'], ['artikel', 'Artikel & kajian']], wajib: true },
    { k: 'sampul', label: 'Foto sampul', jenis: 'gambar' },
    { k: 'ringkasan', label: 'Ringkasan', jenis: 'paragraf', maks: 280, wajib: true, bantuan: 'Satu-dua kalimat untuk kartu kabar dan mesin pencari.' },
    { k: 'isi', label: 'Isi', jenis: 'markdown', wajib: true },
  ],
};

export const GALERI: Koleksi = {
  id: 'galeri', nama: 'Galeri foto & video', satu: 'album', labelJudul: 'Judul album', urut: 'baru', sampul: 'foto', ringkasDari: 'ket',
  bidang: [
    { k: 'foto', label: 'Foto & video kegiatan', jenis: 'galeri', wajib: true, bantuan: 'Pilih banyak foto atau video sekaligus — dikompres otomatis tanpa mengurangi kualitas. Seret atau tombol ‹ › untuk mengurutkan, ★ untuk sampul, ✎ keterangan, ⟳ ganti berkas, ✕ hapus. Jangan lupa tekan Simpan.' },
    { k: 'tempat', label: 'Tempat', jenis: 'teks', maks: 120 },
    { k: 'ket', label: 'Keterangan', jenis: 'paragraf', maks: 600 },
  ],
};

export const VIDEO: Koleksi = {
  id: 'video', nama: 'Video & siaran langsung', satu: 'video', labelJudul: 'Judul video', urut: 'baru', ringkasDari: 'ket',
  bidang: [
    { k: 'url', label: 'Tautan video', jenis: 'url', wajib: true, indeks: true, bantuan: 'Tempel tautan YouTube, Facebook, atau TikTok — termasuk tautan siaran langsung.' },
    { k: 'jenis', label: 'Jenis', jenis: 'pilih', indeks: true, pilihan: [['video', 'Video kegiatan'], ['live', 'Siaran langsung']], wajib: true },
    { k: 'mulai', label: 'Jadwal siaran (untuk siaran langsung)', jenis: 'waktu', indeks: true },
    { k: 'ket', label: 'Keterangan', jenis: 'paragraf', maks: 600 },
  ],
};

export const AGENDA: Koleksi = {
  id: 'agenda', nama: 'Agenda', satu: 'agenda', labelJudul: 'Nama kegiatan', urut: 'baru', sampul: 'sampul', ringkasDari: 'ket',
  bidang: [
    { k: 'jam', label: 'Jam', jenis: 'teks', maks: 40, indeks: true, bantuan: 'Mis. 08.00–11.00 WIB. Tanggal kegiatan diisi pada kolom Tanggal di atas.' },
    { k: 'tempat', label: 'Tempat', jenis: 'teks', maks: 120, indeks: true },
    { k: 'sampul', label: 'Pamflet / foto', jenis: 'gambar' },
    { k: 'ket', label: 'Keterangan', jenis: 'markdown', maks: 6000 },
  ],
};

/** Informasi akbar di kepala situs (pemilik, 23 Nov 2026: „klo mau memberikan Informasi akbar di header, contoh kenaikan
 *  kelas, pengajian akbar, maulid dll beserta live youtube/Fb dll“). Tampil sebagai pita berganti di setiap halaman selama
 *  rentang tayangnya, dan di /informasi beserta siaran langsungnya. */
export const INFO: Koleksi = {
  id: 'info', nama: 'Informasi akbar', satu: 'informasi', labelJudul: 'Judul informasi (tampil di kepala situs)', urut: 'baru', sampul: 'sampul', ringkasDari: 'ket',
  tingkat: PERAN.yayasan.tingkat, hanyaYayasan: true,
  bidang: [
    { k: 'jenis', label: 'Jenis', jenis: 'pilih', wajib: true, indeks: true, pilihan: [['pengajian', 'Pengajian akbar'], ['maulid', 'Maulid Nabi ﷺ'], ['isra', 'Isra Mi’raj'], ['hijriah', 'Tahun Baru Hijriah'], ['ramadhan', 'Ramadhan & Idul Fitri'], ['adha', 'Idul Adha & kurban'], ['kenaikan', 'Kenaikan kelas'], ['wisuda', 'Wisuda / akhirussanah'], ['ppdb', 'Penerimaan siswa baru'], ['ujian', 'Ujian & penilaian'], ['libur', 'Libur'], ['lain', 'Informasi penting']] },
    { k: 'jam', label: 'Jam', jenis: 'teks', maks: 40, indeks: true, bantuan: 'Mis. 19.30 WIB – selesai. Tanggal acara diisi pada kolom Tanggal di atas.' },
    { k: 'tempat', label: 'Tempat', jenis: 'teks', maks: 120, indeks: true },
    { k: 'mulai', label: 'Tampil di kepala situs mulai', jenis: 'tanggal', indeks: true, bantuan: 'Kosongkan = 14 hari sebelum tanggal acara.' },
    { k: 'sampai', label: 'Tampil sampai', jenis: 'tanggal', indeks: true, bantuan: 'Kosongkan = sehari sesudah tanggal acara.' },
    { k: 'tautan', label: 'Tautan siaran langsung / informasi', jenis: 'url', bantuan: 'YouTube, Facebook, TikTok, atau Instagram live — atau halaman lain. YouTube ditayangkan langsung di halaman Informasi.' },
    { k: 'sampul', label: 'Pamflet (opsional)', jenis: 'gambar' },
    { k: 'ket', label: 'Keterangan', jenis: 'markdown', maks: 4000 },
  ],
};

export const DOKUMEN: Koleksi = {
  id: 'dokumen', nama: 'Dokumen publik', satu: 'dokumen', labelJudul: 'Nama dokumen', urut: 'baru', ringkasDari: 'ket',
  tingkat: PERAN.lembaga.tingkat,
  bidang: [
    { k: 'berkas', label: 'Berkas PDF', jenis: 'berkas', wajib: true, indeks: true, bantuan: 'PDF sampai 25 MB. Hanya dokumen yang memang boleh dibaca umum.' },
    { k: 'jenis', label: 'Jenis', jenis: 'pilih', indeks: true, pilihan: [['legalitas', 'Legalitas & perizinan'], ['akreditasi', 'Akreditasi'], ['brosur', 'Brosur & profil'], ['laporan', 'Laporan'], ['kurikulum', 'Kurikulum & kalender'], ['lainnya', 'Lainnya']], wajib: true },
    { k: 'ket', label: 'Keterangan', jenis: 'paragraf', maks: 500 },
  ],
};

export const KARYA: Koleksi = {
  id: 'karya', nama: 'Karya tulis', satu: 'karya', labelJudul: 'Judul karya', urut: 'baru', sampul: 'sampul', ringkasDari: 'isi',
  bidang: [
    { k: 'penulis', label: 'Nama penulis', jenis: 'teks', wajib: true, maks: 100, indeks: true, bantuan: 'Nama santri, siswa, guru, atau lembaga.' },
    { k: 'kelas', label: 'Kelas / jabatan penulis', jenis: 'teks', maks: 60, indeks: true },
    { k: 'jenis', label: 'Jenis', jenis: 'pilih', indeks: true, pilihan: [['cerpen', 'Cerpen'], ['puisi', 'Puisi'], ['artikel', 'Artikel'], ['esai', 'Esai & opini'], ['laporan', 'Laporan kegiatan'], ['kajian', 'Kajian'], ['lainnya', 'Lainnya']], wajib: true },
    { k: 'sampul', label: 'Gambar', jenis: 'gambar' },
    { k: 'isi', label: 'Isi karya', jenis: 'markdown', wajib: true, bantuan: 'Baris berbahasa Arab otomatis dibacakan dengan suara Arab; awali baris dengan ::en untuk bahasa Inggris.' },
  ],
};

export const PPDB: Koleksi = {
  id: 'ppdb', nama: 'Penerimaan murid baru', satu: 'jadwal PMBM', labelJudul: 'Judul (mis. PMBM MI Al Huda 2027/2028)', urut: 'baru', sampul: 'sampul', ringkasDari: 'ringkasan',
  tingkat: PERAN.lembaga.tingkat,
  bidang: [
    { k: 'tahun', label: 'Tahun ajaran', jenis: 'teks', wajib: true, maks: 20, indeks: true, bantuan: 'Mis. 2027/2028.' },
    { k: 'mode', label: 'Buka dan tutup pendaftaran', jenis: 'pilih', indeks: true, pilihan: [['otomatis', 'Otomatis, mengikuti tanggal di bawah'], ['buka', 'Manual: buka sekarang'], ['tutup', 'Manual: tutup sementara']], bantuan: 'Pilih manual bila panitia ingin membuka atau menutup di luar tanggal.' },
    { k: 'sasaran', label: 'Untuk siapa', jenis: 'teks', maks: 80, indeks: true, bantuan: 'Mis. Siswa baru kelas 1 dan pindahan kelas 2–6.' },
    { k: 'buka', label: 'Pendaftaran dibuka', jenis: 'tanggal', wajib: true, indeks: true },
    { k: 'tutup', label: 'Pendaftaran ditutup', jenis: 'tanggal', wajib: true, indeks: true },
    { k: 'kuota', label: 'Kuota', jenis: 'angka', indeks: true },
    { k: 'tautan', label: 'Link pendaftaran khusus (boleh kosong)', jenis: 'url', indeks: true, bantuan: 'Mis. Google Form lembaga ini. Kosong berarti memakai link bersama di Meja PMBM.' },
    { k: 'formulir', label: 'Terima pendaftaran lewat formulir situs', jenis: 'centang', indeks: true, bantuan: 'Hanya berlaku bila di Meja PMBM dipilih „Formulir milik yapida.sch.id“.' },
    { k: 'sampul', label: 'Pamflet / foto', jenis: 'gambar' },
    { k: 'ringkasan', label: 'Ringkasan', jenis: 'paragraf', maks: 280, wajib: true },
    { k: 'syarat', label: 'Persyaratan', jenis: 'daftar', bantuan: 'Satu syarat per baris.' },
    { k: 'alur', label: 'Alur pendaftaran', jenis: 'daftar', bantuan: 'Satu langkah per baris.' },
    { k: 'biaya', label: 'Biaya', jenis: 'markdown', maks: 4000 },
    { k: 'info', label: 'Informasi lain', jenis: 'markdown', maks: 8000 },
    { k: 'brosur', label: 'Brosur (PDF)', jenis: 'berkas' },
    { k: 'kontak', label: 'Narahubung', jenis: 'teks', maks: 120, bantuan: 'Nama dan nomor WhatsApp panitia.' },
  ],
};

/** Banner PMBM: gambar yang tampil di beranda, halaman PMBM, dan halaman lembaganya. */
export const BANNER: Koleksi = {
  id: 'banner', nama: 'Banner PMBM', satu: 'banner', labelJudul: 'Judul banner', urut: 'nomor', sampul: 'gambar', ringkasDari: 'ket', tanpaTanggal: true, tingkat: PERAN.lembaga.tingkat,
  bidang: [
    { k: 'gambar', label: 'Gambar banner', jenis: 'gambar', wajib: true, bantuan: 'Brosur tegak atau banner mendatar sama-sama bisa; gambar selalu tampil utuh.' },
    { k: 'ket', label: 'Keterangan singkat', jenis: 'paragraf', maks: 200 },
    { k: 'tempat', label: 'Tampil di', jenis: 'pilih', wajib: true, indeks: true, pilihan: [['semua', 'Beranda, halaman PMBM, dan halaman lembaga'], ['beranda', 'Beranda saja'], ['lembaga', 'Halaman PMBM dan lembaga saja']] },
    { k: 'tautan', label: 'Tautan khusus (boleh kosong)', jenis: 'url', indeks: true, bantuan: 'Kosong berarti membuka halaman pendaftaran lembaganya.' },
    { k: 'mulai', label: 'Mulai tampil', jenis: 'tanggal', indeks: true, bantuan: 'Kosong berarti langsung tampil.' },
    { k: 'sampai', label: 'Terakhir tampil', jenis: 'tanggal', indeks: true, bantuan: 'Kosong berarti tampil terus.' },
    { k: 'urut', label: 'Urutan', jenis: 'angka', bantuan: 'Angka kecil tampil lebih dulu.' },
  ],
};

/** Petugas yang dihubungi orang tua lewat WhatsApp. Aktifnya otomatis (tanggal) atau manual. */
export const PETUGAS: Koleksi = {
  id: 'petugas', nama: 'Petugas WhatsApp', satu: 'petugas', labelJudul: 'Nama petugas', urut: 'nomor', tanpaTanggal: true, ringkasDari: 'tugas', tingkat: PERAN.lembaga.tingkat,
  bidang: [
    { k: 'wa', label: 'Nomor WhatsApp', jenis: 'teks', wajib: true, maks: 20, indeks: true, bantuan: 'Mis. 0856-8817-934. Tombol di situs langsung membuka obrolan ke nomor ini.' },
    { k: 'tugas', label: 'Bagian atau tugas', jenis: 'teks', maks: 80, indeks: true, bantuan: 'Mis. Panitia PMBM MI.' },
    { k: 'aktif', label: 'Aktif', jenis: 'pilih', wajib: true, indeks: true, pilihan: [['otomatis', 'Otomatis, mengikuti tanggal di bawah'], ['nyala', 'Manual: selalu aktif'], ['mati', 'Manual: matikan dulu']] },
    { k: 'mulai', label: 'Mulai melayani', jenis: 'tanggal', indeks: true, bantuan: 'Dipakai bila pilihan Aktif otomatis. Kosong berarti sudah melayani.' },
    { k: 'sampai', label: 'Terakhir melayani', jenis: 'tanggal', indeks: true, bantuan: 'Dipakai bila pilihan Aktif otomatis. Kosong berarti seterusnya.' },
    { k: 'jam', label: 'Jam layanan', jenis: 'teks', maks: 60, indeks: true, bantuan: 'Mis. Senin–Sabtu, 08.00–15.00 WIB. Tampil di samping nama.' },
    { k: 'urut', label: 'Urutan', jenis: 'angka', bantuan: 'Angka kecil tampil lebih dulu.' },
  ],
};

export const TAHAP: [string, string][] = [['baru', 'Baru masuk'], ['diverifikasi', 'Berkas diverifikasi'], ['diterima', 'Diterima'], ['cadangan', 'Cadangan'], ['ditolak', 'Tidak diterima']];

export const PENDAFTAR: Koleksi = {
  id: 'pendaftar', nama: 'Pendaftar PMBM', satu: 'pendaftar', labelJudul: 'Nama lengkap calon murid', urut: 'baru', privat: true, tingkat: PERAN.lembaga.tingkat,
  bidang: [
    { k: 'tahap', label: 'Tahap', jenis: 'pilih', pilihan: TAHAP, wajib: true, indeks: true },
    { k: 'ppdb', label: 'Gelombang', jenis: 'teks', maks: 160, indeks: true },
    { k: 'kelas', label: 'Daftar ke kelas / kelompok', jenis: 'teks', maks: 40, indeks: true },
    { k: 'kelamin', label: 'Jenis kelamin', jenis: 'pilih', pilihan: [['L', 'Laki-laki'], ['P', 'Perempuan']], wajib: true, indeks: true },
    { k: 'tempatLahir', label: 'Tempat lahir', jenis: 'teks', maks: 80, wajib: true },
    { k: 'tanggalLahir', label: 'Tanggal lahir', jenis: 'tanggal', wajib: true },
    { k: 'asal', label: 'Asal sekolah', jenis: 'teks', maks: 120 },
    { k: 'wali', label: 'Nama orang tua / wali', jenis: 'teks', maks: 100, wajib: true, indeks: true },
    { k: 'telepon', label: 'Nomor WhatsApp orang tua', jenis: 'teks', maks: 20, wajib: true, indeks: true },
    { k: 'alamat', label: 'Alamat', jenis: 'paragraf', maks: 400, wajib: true },
    { k: 'catatan', label: 'Catatan', jenis: 'paragraf', maks: 1000 },
  ],
};

export const PESAN: Koleksi = {
  id: 'pesan', nama: 'Pesan pengunjung', satu: 'pesan', labelJudul: 'Nama pengirim', urut: 'baru', privat: true, tingkat: PERAN.lembaga.tingkat, ringkasDari: 'isi',
  bidang: [
    { k: 'kontak', label: 'Kontak pengirim', jenis: 'teks', maks: 120, wajib: true, indeks: true },
    { k: 'isi', label: 'Isi pesan', jenis: 'paragraf', maks: 3000, wajib: true },
  ],
};

const PILIH_RAK: [string, string][] = RAK.map((r) => [r.id, r.nama]);

/** Buku perpustakaan tulisan lembaga (§5). Isi ditulis dengan naskah sederhana sehingga bisa dibacakan per bahasa. */
export const BUKU: Koleksi = {
  id: 'buku', nama: 'Perpustakaan', satu: 'buku', labelJudul: 'Judul buku', urut: 'judul', tanpaTanggal: true, sampul: 'sampul', ringkasDari: 'ringkasan',
  bidang: [
    { k: 'penulis', label: 'Penulis / penyusun', jenis: 'teks', wajib: true, maks: 120, indeks: true },
    { k: 'rak', label: 'Rak', jenis: 'pilih', pilihan: PILIH_RAK, wajib: true, indeks: true, bantuan: 'Rak utama tempat buku ini dipajang di perpustakaan.' },
    { k: 'rak2', label: 'Rak tambahan (opsional)', jenis: 'pilih', pilihan: [['', '— tidak ada —'], ...PILIH_RAK], indeks: true },
    { k: 'kelas', label: 'Kelas', jenis: 'kelas', indeks: true, bantuan: 'Kosongkan bila untuk semua kelas.' },
    { k: 'mapel', label: 'Mata pelajaran / program', jenis: 'teks', maks: 80, indeks: true, bantuan: 'Mis. Fikih, Bahasa Arab, Tahfidz, Literasi.' },
    { k: 'suara', label: 'Suara pembaca', jenis: 'pilih', wajib: true, indeks: true, pilihan: [['balita', 'Ceria — RA / TK'], ['anak', 'Anak — MI / TPQ'], ['remaja', 'Remaja — MTs / pesantren'], ['dewasa', 'Dewasa — guru, kajian, umum']] },
    { k: 'bahasa', label: 'Bahasa utama', jenis: 'pilih', indeks: true, pilihan: [['id', 'Indonesia'], ['ar', 'Arab'], ['en', 'Inggris']] },
    { k: 'judulAr', label: 'Judul Arab (opsional)', jenis: 'teks', maks: 120 },
    { k: 'sampul', label: 'Sampul (opsional)', jenis: 'gambar', bantuan: 'Tanpa gambar, sampul berornamen dibuat otomatis dari judulnya.' },
    { k: 'ringkasan', label: 'Ringkasan', jenis: 'paragraf', wajib: true, maks: 400 },
    {
      k: 'naskah', label: 'Isi buku', jenis: 'markdown', maks: 400_000,
      bantuan: '„## Judul bab“ memulai bab baru · „### Judul“ judul kecil · paragraf beraksara Arab otomatis dibacakan dengan suara Arab · awali baris dengan „::en “ untuk bahasa Inggris, „::tr “ untuk terjemah, „::lt “ untuk tulisan latin (tidak dibacakan), „::cat “ untuk catatan/sumber · aktivitas: „::kuis Tanya? | *benar | salah“, „::kartu depan | belakang“, „::cocok a = b ; c = d“, „::urut Perintah | kejadian 1 ;; kejadian 2 ;; kejadian 3“, „::adegan padi | keterangan“ (gambar interaktif: padi, hujan, langit, masjid, kebun, buah, laut, gurun, gunung, rumah, sholat, huruf). Buku anak yang belum diberi permainan otomatis mendapat adegan dan „Ayo Bermain!“ dari isi babnya.',
    },
    { k: 'sumber', label: 'Sumber', jenis: 'teks', maks: 200, bantuan: 'Mis. „Disusun guru MI Al Huda“ atau alamat sumber terbuka.' },
    { k: 'lisensi', label: 'Hak cipta', jenis: 'pilih', pilihan: [['milik', 'Karya lembaga sendiri'], ['cc-by-sa', 'CC BY-SA 4.0'], ['cc-by', 'CC BY 4.0'], ['pd', 'Domain publik']] },
  ],
};

/* ── dokumen lembaga (perintah 13 & 17): kop surat, sertifikat & piagam, kwitansi, surat ─────────────────── */

const TTD: Bidang[] = [
  { k: 'ttd1Nama', label: 'Penanda tangan kanan — nama', jenis: 'teks', maks: 80, bantuan: 'Biasanya kepala lembaga. Terisi otomatis dari profil lembaga.' },
  { k: 'ttd1Jabatan', label: 'Penanda tangan kanan — jabatan', jenis: 'teks', maks: 80 },
  { k: 'ttd2Nama', label: 'Penanda tangan kiri — nama (opsional)', jenis: 'teks', maks: 80, bantuan: 'Mis. wali kelas, pembimbing tahfidz, atau ketua panitia. Kosongkan bila hanya satu tanda tangan.' },
  { k: 'ttd2Jabatan', label: 'Penanda tangan kiri — jabatan', jenis: 'teks', maks: 80 },
];

export const PENGHARGAAN: Koleksi = {
  // Pemilik: „Setiap penghargaan siswa wajib di expose di publik“ — yang berstatus Tayang selalu tampil di /prestasi.
  id: 'penghargaan', nama: 'Sertifikat & piagam', satu: 'sertifikat', labelJudul: 'Nama penerima', urut: 'baru', sampul: 'foto', ringkasDari: 'capaian',
  tingkat: PERAN.lembaga.tingkat, cetak: 'a4l', nomorOtomatis: 'nomor', menu: 'dokumen',
  bidang: [
    { k: 'jenis', label: 'Jenis penghargaan', jenis: 'pilih', pilihan: JENIS_PENGHARGAAN, wajib: true, indeks: true },
    { k: 'nisn', label: 'NISN penerima', jenis: 'teks', maks: 20, indeks: true, bantuan: 'Isi NISN (atau NIS untuk RA) siswa — penghargaan langsung muncul di portal siswanya. Tidak pernah ditampilkan di halaman publik.' },
    { k: 'desain', label: 'Desain', jenis: 'pilih', pilihan: PILIHAN_DESAIN, wajib: true, indeks: true, bantuan: '12 desain siap cetak — lihat pratinjau di samping saat memilih.' },
    { k: 'capaian', label: 'Capaian', jenis: 'teks', maks: 140, wajib: true, indeks: true, bantuan: 'Mis. „Juz 30 (An-Naba’ – An-Nas)“, „Lomba Adzan tingkat Kecamatan Sukakarya“, „Peringkat 1 Kelas 5“.' },
    { k: 'predikat', label: 'Predikat / juara', jenis: 'teks', maks: 60, indeks: true, bantuan: 'Mis. „Mumtaz“, „Juara 1“, „Sangat Baik“.' },
    { k: 'kegiatan', label: 'Kegiatan / acara', jenis: 'teks', maks: 140, bantuan: 'Mis. „Wisuda Tahfidz ke-5“, „Semester Ganjil“, „MTQ Pelajar Kab. Bekasi“.' },
    { k: 'kelas', label: 'Kelas', jenis: 'teks', maks: 40, indeks: true },
    { k: 'tahun', label: 'Tahun pelajaran', jenis: 'teks', maks: 20, indeks: true, bantuan: 'Mis. 2026/2027.' },
    { k: 'foto', label: 'Foto penerima', jenis: 'gambar', bantuan: 'Foto wajah tegak, akan tampil di sertifikat dan di menu Prestasi.' },
    ...TTD,
    { k: 'tempat', label: 'Tempat penerbitan', jenis: 'teks', maks: 60, bantuan: 'Kosongkan untuk memakai kota pada kop.' },
    { k: 'nomor', label: 'Nomor sertifikat', jenis: 'teks', maks: 80, indeks: true, bantuan: 'Kosongkan — nomor dibuat otomatis saat disimpan.' },
    { k: 'judulSertifikat', label: 'Judul sertifikat (opsional)', jenis: 'teks', maks: 80, bantuan: 'Kosongkan untuk judul otomatis sesuai jenis (mis. „Sertifikat Tahfidz Al-Qur’an“).' },
    { k: 'kalimat', label: 'Kalimat penghargaan (opsional)', jenis: 'paragraf', maks: 400, bantuan: 'Kosongkan — kalimat disusun otomatis dari jenis, capaian, predikat, kegiatan, dan tahun.' },
  ],
};

export const KWITANSI: Koleksi = {
  id: 'kwitansi', nama: 'Kwitansi pembayaran', satu: 'kwitansi', labelJudul: 'Diterima dari (nama pembayar)', urut: 'baru', ringkasDari: 'keterangan',
  tingkat: PERAN.lembaga.tingkat, tanpaPublik: true, cetak: 'a4p', nomorOtomatis: 'nomor', menu: 'dokumen',
  bidang: [
    { k: 'untuk', label: 'Untuk pembayaran', jenis: 'pilih', pilihan: UNTUK_KWITANSI, wajib: true, indeks: true },
    { k: 'keterangan', label: 'Keterangan / periode', jenis: 'teks', maks: 140, indeks: true, bantuan: 'Mis. „SPP bulan November 2026“ atau „Daftar ulang kelas 4“.' },
    { k: 'jumlah', label: 'Jumlah (rupiah)', jenis: 'angka', wajib: true, indeks: true, bantuan: 'Angka saja, mis. 150000 — terbilang ditulis otomatis.' },
    { k: 'kelas', label: 'Murid / kelas (opsional)', jenis: 'teks', maks: 80, indeks: true, bantuan: 'Mis. „Ahmad Fauzan — Kelas 3B“ bila pembayarnya wali murid.' },
    { k: 'metode', label: 'Cara bayar', jenis: 'pilih', pilihan: METODE_BAYAR, wajib: true, indeks: true },
    { k: 'lunas', label: 'Lunas', jenis: 'centang', indeks: true },
    { k: 'penerima', label: 'Nama penerima', jenis: 'teks', maks: 80, bantuan: 'Bendahara atau petugas yang menerima.' },
    { k: 'jabatanPenerima', label: 'Jabatan penerima', jenis: 'teks', maks: 60 },
    { k: 'tempat', label: 'Tempat', jenis: 'teks', maks: 60, bantuan: 'Kosongkan untuk memakai kota pada kop.' },
    { k: 'nomor', label: 'Nomor kwitansi', jenis: 'teks', maks: 60, indeks: true, bantuan: 'Kosongkan — nomor dibuat otomatis saat disimpan (urut per lembaga per tahun).' },
    { k: 'nisn', label: 'NISN / NIS siswa', jenis: 'teks', maks: 20, indeks: true, bantuan: 'Isi supaya kwitansi muncul di portal siswanya (siswa bisa melihat dan mencetak kwitansinya).' },
    { k: 'tagihan', label: 'Tagihan', jenis: 'teks', maks: 40, indeks: true, sembunyi: true },
    { k: 'catatan', label: 'Catatan (opsional)', jenis: 'paragraf', maks: 300 },
  ],
};

export const SURAT: Koleksi = {
  id: 'surat', nama: 'Surat berkop', satu: 'surat', labelJudul: 'Perihal', urut: 'baru', ringkasDari: 'kepada',
  tingkat: PERAN.lembaga.tingkat, tanpaPublik: true, cetak: 'a4p', nomorOtomatis: 'nomor', menu: 'dokumen',
  bidang: [
    { k: 'nomor', label: 'Nomor surat', jenis: 'teks', maks: 80, indeks: true, bantuan: 'Kosongkan — nomor dibuat otomatis (urut/LEMBAGA/bulan Romawi/tahun).' },
    { k: 'lampiran', label: 'Lampiran', jenis: 'teks', maks: 60 },
    { k: 'kepada', label: 'Kepada', jenis: 'paragraf', maks: 400, wajib: true, bantuan: 'Mis. „Yth. Bapak/Ibu Wali Murid Kelas 6\ndi Tempat“.' },
    { k: 'isi', label: 'Isi surat', jenis: 'markdown', wajib: true, maks: 20_000 },
    { k: 'ttdNama', label: 'Penanda tangan — nama', jenis: 'teks', maks: 80, wajib: true },
    { k: 'ttdJabatan', label: 'Penanda tangan — jabatan', jenis: 'teks', maks: 80 },
    { k: 'tembusan', label: 'Tembusan (opsional)', jenis: 'daftar' },
    { k: 'tempat', label: 'Tempat', jenis: 'teks', maks: 60, bantuan: 'Kosongkan untuk memakai kota pada kop.' },
  ],
};

export const KOP: Koleksi = {
  id: 'kop', nama: 'Kop surat', satu: 'kop surat', labelJudul: 'Nama lembaga pada kop', urut: 'judul', tanpaTanggal: true, sampul: 'logo', ringkasDari: 'alamat',
  tingkat: PERAN.lembaga.tingkat, tanpaPublik: true, cetak: 'a4p', menu: 'dokumen',
  bidang: [
    { k: 'induk', label: 'Nama induk (baris atas)', jenis: 'teks', maks: 120, bantuan: 'Mis. „YAYASAN AL-HUDA YAPIDA“. Kosongkan untuk kop yayasan sendiri.' },
    { k: 'arab', label: 'Nama Arab (opsional)', jenis: 'teks', maks: 120 },
    { k: 'ket', label: 'Keterangan', jenis: 'teks', maks: 140, bantuan: 'Mis. „Terakreditasi A“ atau jenis lembaga.' },
    { k: 'nsm', label: 'NSM / NPSN / izin operasional', jenis: 'teks', maks: 120 },
    { k: 'alamat', label: 'Alamat', jenis: 'paragraf', maks: 240, wajib: true },
    { k: 'kontak', label: 'Kontak', jenis: 'teks', maks: 160, bantuan: 'Telepon, WhatsApp, surel, situs — dalam satu baris.' },
    { k: 'kota', label: 'Kota untuk tanggal surat', jenis: 'teks', maks: 40, bantuan: 'Mis. „Sukakarya“ → „Sukakarya, 15 November 2026“.' },
    { k: 'logo', label: 'Logo kiri', jenis: 'gambar' },
    { k: 'logoKanan', label: 'Logo kanan (opsional)', jenis: 'gambar', bantuan: 'Mis. logo Kemenag atau Tut Wuri Handayani.' },
    { k: 'gaya', label: 'Gaya tata letak', jenis: 'pilih', pilihan: GAYA_KOP, wajib: true, indeks: true },
    { k: 'warna', label: 'Warna', jenis: 'pilih', pilihan: WARNA_KOP, wajib: true, indeks: true },
    { k: 'utama', label: 'Jadikan kop utama lembaga ini', jenis: 'centang', indeks: true, bantuan: 'Kop utama dipakai otomatis oleh surat, sertifikat, dan kwitansi lembaga ini.' },
  ],
};

/* ── kesiswaan (perintah 22): data siswa (dari file master), tagihan ───────────────────────────────── */

export const SISWA: Koleksi = {
  id: 'siswa', nama: 'Data siswa', satu: 'siswa', labelJudul: 'Nama lengkap siswa', urut: 'judul', tanpaTanggal: true, sampul: 'foto', ringkasDari: 'alamat',
  tingkat: PERAN.lembaga.tingkat, tanpaPublik: true, menu: 'siswa',
  bidang: [
    { k: 'jenjang', label: 'Jenjang', jenis: 'pilih', pilihan: [['RA', 'RA'], ['MI', 'MI'], ['MTs', 'MTs'], ['MA', 'MA']], wajib: true, indeks: true },
    { k: 'tingkat', label: 'Tingkat / kelompok pada tahun pelajaran acuan', jenis: 'pilih', pilihan: TINGKAT_SEMUA.map((t): [string, string] => [t, t]), wajib: true, indeks: true, bantuan: 'Kelas naik otomatis setiap Juli dari tahun pelajaran acuan; melewati kelas tertinggi = lulus.' },
    { k: 'rombel', label: 'Nama rombel', jenis: 'teks', maks: 20, indeks: true, bantuan: 'Mis. 1-A, 7-B, B-1 (angka/huruf depannya ikut naik setiap tahun).' },
    { k: 'tahunAcuan', label: 'Tahun pelajaran acuan', jenis: 'teks', maks: 9, wajib: true, indeks: true, bantuan: 'Tahun pelajaran saat tingkat & rombel di atas berlaku, mis. 2026/2027. Tinggal kelas: isi tingkat sekarang dan tahun pelajaran sekarang.' },
    { k: 'nisn', label: 'NISN (10 angka)', jenis: 'teks', maks: 10, indeks: true, bantuan: 'Dipakai siswa untuk masuk portal siswa. Siswa RA tanpa NISN memakai NIS lokal.' },
    { k: 'nis', label: 'NIS lokal', jenis: 'teks', maks: 20, indeks: true },
    { k: 'nik', label: 'NIK siswa (16 angka)', jenis: 'teks', maks: 16 },
    { k: 'jk', label: 'L/P', jenis: 'pilih', pilihan: [['L', 'Laki-laki'], ['P', 'Perempuan']], wajib: true, indeks: true },
    { k: 'tempatLahir', label: 'Tempat lahir', jenis: 'teks', maks: 60 },
    { k: 'tanggalLahir', label: 'Tanggal lahir', jenis: 'tanggal', wajib: true, bantuan: 'Juga kata sandi portal siswa (ditulis tgl/bln/thn).' },
    { k: 'ayah', label: 'Nama ayah kandung', jenis: 'teks', maks: 80 },
    { k: 'ibu', label: 'Nama ibu kandung', jenis: 'teks', maks: 80 },
    { k: 'kk', label: 'No. KK (16 angka)', jenis: 'teks', maks: 16 },
    { k: 'alamat', label: 'Alamat lengkap', jenis: 'paragraf', maks: 300 },
    { k: 'statusSiswa', label: 'Status siswa', jenis: 'pilih', pilihan: STATUS_SISWA, wajib: true, indeks: true, bantuan: 'Lulus dihitung otomatis setelah kelas tertinggi jenjangnya; Pindah/Keluar dipilih manual. Selain Aktif tidak bisa masuk portal siswa.' },
    { k: 'nsm', label: 'NSM lembaga', jenis: 'teks', maks: 12 },
    { k: 'foto', label: 'Foto (opsional)', jenis: 'gambar' },
    { k: 'catatan', label: 'Catatan (opsional, hanya pengelola)', jenis: 'paragraf', maks: 1000 },
  ],
};

export const TAGIHAN: Koleksi = {
  id: 'tagihan', nama: 'Tagihan siswa', satu: 'tagihan', labelJudul: 'Nama siswa', urut: 'baru', ringkasDari: 'periode',
  tingkat: PERAN.lembaga.tingkat, tanpaPublik: true, menu: 'siswa',
  bidang: [
    { k: 'nisn', label: 'NISN / NIS siswa', jenis: 'teks', maks: 20, wajib: true, indeks: true, bantuan: 'Tagihan langsung tampil di portal siswanya.' },
    { k: 'kelas', label: 'Kelas / rombel', jenis: 'teks', maks: 40, indeks: true },
    { k: 'untuk', label: 'Jenis tagihan', jenis: 'pilih', pilihan: UNTUK_KWITANSI, wajib: true, indeks: true },
    { k: 'periode', label: 'Periode / keterangan', jenis: 'teks', maks: 80, wajib: true, indeks: true, bantuan: 'Mis. „November 2026“ atau „Daftar ulang 2027/2028“.' },
    { k: 'jumlah', label: 'Jumlah tagihan (rupiah)', jenis: 'angka', wajib: true, indeks: true },
    { k: 'jatuhTempo', label: 'Jatuh tempo', jenis: 'tanggal', indeks: true },
    { k: 'dibayar', label: 'Sudah dibayar', jenis: 'angka', indeks: true, sembunyi: true },
    { k: 'catatan', label: 'Catatan (opsional)', jenis: 'paragraf', maks: 300 },
  ],
};

export const KOLEKSI: Record<string, Koleksi> = { info: INFO, sdm: SDM, kabar: KABAR, galeri: GALERI, video: VIDEO, agenda: AGENDA, dokumen: DOKUMEN, karya: KARYA, buku: BUKU, ppdb: PPDB, banner: BANNER, petugas: PETUGAS, pendaftar: PENDAFTAR, pesan: PESAN, penghargaan: PENGHARGAAN, kwitansi: KWITANSI, surat: SURAT, kop: KOP, siswa: SISWA, tagihan: TAGIHAN };
export const koleksi = (id: string): Koleksi | null => KOLEKSI[id] ?? null;
