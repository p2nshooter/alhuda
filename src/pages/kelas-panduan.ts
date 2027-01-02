/**
 * Panduan bersuara aplikasi kelas (pemilik, 2 Jan 2027: „bikinin panduan penggunaan management kelasnya baik guru maupun siswa,
 * tampilan2nya jg biar elegan, pakein suara panduan penggunaanya“). Satu langkah satu layar tiruan, dibacakan suara perangkat
 * (suara.js) kalimat demi kalimat, lalu maju sendiri. Tanpa JavaScript semua langkah tetap terbaca di bawahnya.
 * Isinya hanya menjelaskan yang benar-benar ada di aplikasi; nama di layar tiruan karangan.
 */
import { html, raw, type Raw } from '../lib/html.ts';
import { ASSET_V } from './layout.ts';
import { ik, kepalaHtml } from './aplikasi-kelas.ts';

export type SiapaPanduan = 'guru' | 'siswa';
type Cap = [teks: string, nada?: string];
/** Isi layar tiruan: bagian yang disorot ditunjuk jari. */
type Layar =
  | { j: 'daftar'; judul: string; x: { ik?: string; n: string; k?: string; c?: Cap }[]; sorot?: number; tombol?: string; sorotTombol?: 1 }
  | { j: 'form'; judul: string; x: [label: string, isi: string][]; tombol: string; sorot?: number }
  | { j: 'absen'; judul: string; x: [nama: string, tanda: string][]; tombol: string; sorot?: number }
  | { j: 'angka'; judul: string; x: [nilai: string, ket: string, nada?: string][]; sorot?: number }
  | { j: 'tabel'; judul: string; kepala: string[]; x: string[][]; tombol?: string; sorot?: number }
  | { j: 'soal'; judul: string; tanya: string; o: string[]; pilih: number; tombol: string }
  | { j: 'obrolan'; judul: string; x: [saya: 0 | 1, teks: string][]; tombol: string };
export interface LangkahPanduan { id: string; bab: string; ikon: string; judul: string; ucap: string; ingat?: string; ke: string; menu: string; wali?: 1; layar: Layar }

export const PANDUAN_GURU: LangkahPanduan[] = [
  { id: 'masuk', bab: 'Mulai', ikon: 'kunci', judul: 'Masuk ke kelas', ke: '/?sebagai=guru', menu: 'Halaman masuk',
    ucap: 'Assalamu’alaikum, Bapak dan Ibu Guru. Buka alamat kelas Anda, lalu pilih Guru. Ketik PIN enam angka, kemudian tekan Masuk. Saat pertama kali masuk, wali kelas madrasah ibtidaiyah diminta mengganti PIN awal dengan PIN buatan sendiri. Guru mata pelajaran mendapat PIN dari wali kelasnya, dan halaman yang terbuka sesuai tugasnya.',
    ingat: 'PIN bersifat pribadi. Jangan dibagikan di grup. Lupa PIN? Minta PIN baru kepada ketua yayasan.', layar: { j: 'form', judul: 'Masuk sebagai guru', x: [['PIN guru', '••••••']], tombol: 'Masuk', sorot: 0 } },
  { id: 'beranda', bab: 'Mulai', ikon: 'beranda', judul: 'Beranda kelas', ke: '/kelas', menu: 'Beranda',
    ucap: 'Inilah beranda kelas. Di atas ada jumlah siswa, kehadiran hari ini, jawaban yang perlu dinilai, dan rata-rata kelas. Di bawahnya ada jadwal hari ini, tugas yang sedang berjalan, dan nama siswa yang perlu diperhatikan. Ketuk angkanya untuk membuka rinciannya.',
    layar: { j: 'angka', judul: 'Selamat pagi', x: [['28', 'siswa di kelas ini'], ['96%', 'hadir hari ini', 'biru'], ['5', 'jawaban perlu dinilai', 'jingga'], ['84', 'rata-rata kelas', 'emas']], sorot: 2 } },
  { id: 'siswa', bab: 'Siapkan kelas', ikon: 'siswa', judul: 'Mengisi data siswa', ke: '/kelas/siswa', menu: 'Data siswa', wali: 1,
    ucap: 'Buka menu Data siswa. Tekan Unggah dari RDM, lalu pilih berkas Excel daftar siswa yang diunduh dari RDM. Bisa juga menyalin tabelnya, lalu menempelnya di sana. Seluruh siswa langsung tampil, dan password yang kosong dibuatkan otomatis. Siswa pindahan bisa diketik satu per satu. Setelah itu tekan Kartu akun, cetak, lalu bagikan kartunya kepada siswa untuk masuk.',
    ingat: 'Mengunggah ulang tidak menghapus siapa pun. NISN yang sama hanya diperbarui.', layar: { j: 'daftar', judul: 'Data siswa', x: [{ ik: 'siswa', n: 'Aisyah Contoh', k: 'NISN 0161 2345', c: ['Lengkap', 'hijau'] }, { ik: 'siswa', n: 'Bilal Contoh', k: 'NISN 0161 2346', c: ['Lengkap', 'hijau'] }, { ik: 'siswa', n: 'Citra Contoh', k: 'NISN belum diisi', c: ['Lengkapi', 'merah'] }], tombol: 'Unggah dari RDM', sorotTombol: 1 } },
  { id: 'guru', bab: 'Siapkan kelas', ikon: 'guru', judul: 'Guru mata pelajaran', ke: '/kelas/guru', menu: 'Data guru', wali: 1,
    ucap: 'Di menu Data guru, tambahkan guru mata pelajaran. Isi namanya, buatkan PIN enam angka, lalu centang pelajaran yang diajar. Guru itu masuk dengan PIN-nya sendiri, dan hanya membuka materi, tugas, soal, jurnal, dan nilai pelajarannya.',
    layar: { j: 'form', judul: 'Tambah guru', x: [['Nama guru', 'Ustaz Contoh, S.Pd.I.'], ['PIN masuk (6 angka)', '••••••'], ['Mata pelajaran', 'Fikih, Akidah Akhlak']], tombol: 'Tambah guru', sorot: 2 } },
  { id: 'jadwal', bab: 'Siapkan kelas', ikon: 'jadwal', judul: 'Menyusun jadwal', ke: '/kelas/jadwal', menu: 'Jadwal pelajaran',
    ucap: 'Buka menu Jadwal pelajaran untuk melihat jadwal sepekan. Wali kelas menekan Ubah jadwal untuk mengatur jam dan pelajarannya. Setelah disimpan, jadwal hari ini langsung tampil di beranda guru dan siswa.',
    layar: { j: 'tabel', judul: 'Jadwal pelajaran', kepala: ['Jam', 'Senin', 'Selasa'], x: [['07.00', 'Fikih', 'Matematika'], ['08.10', 'Istirahat', 'Istirahat'], ['08.30', 'IPAS', 'Bahasa Arab']], tombol: 'Simpan jadwal', sorot: 0 } },
  { id: 'absensi', bab: 'Setiap hari', ikon: 'absen', judul: 'Absensi harian', ke: '/kelas/absensi', menu: 'Absensi', wali: 1,
    ucap: 'Setiap pagi, buka menu Absensi. Semua siswa sudah ditandai hadir. Ubah yang tidak hadir saja: S untuk sakit, I untuk izin, A untuk alpa, dan T untuk terlambat. Lalu tekan Simpan absensi. Rekap bulanannya dihitung sendiri, bisa dicetak atau diunduh ke Excel.',
    layar: { j: 'absen', judul: 'Absensi hari ini', x: [['Aisyah Contoh', 'H'], ['Bilal Contoh', 'S'], ['Citra Contoh', 'H']], tombol: 'Simpan absensi', sorot: 1 } },
  { id: 'jurnal', bab: 'Setiap hari', ikon: 'jurnal', judul: 'Jurnal dan catatan siswa', ke: '/kelas/jurnal', menu: 'Jurnal mengajar',
    ucap: 'Selesai mengajar, tulis materinya di menu Jurnal mengajar. Untuk prestasi atau pembinaan, pakai menu Catatan siswa. Setiap catatan punya poin, dan Anda memilih apakah catatan itu tampil di akun siswanya.',
    layar: { j: 'form', judul: 'Tulis jurnal', x: [['Mata pelajaran', 'Fikih'], ['Jam ke', '1 dan 2'], ['Materi yang diajarkan', 'Zakat fitrah: pengertian dan waktunya']], tombol: 'Simpan jurnal', sorot: 2 } },
  { id: 'materi', bab: 'Pembelajaran', ikon: 'materi', judul: 'Membagikan materi', ke: '/kelas/materi', menu: 'Materi',
    ucap: 'Di menu Materi, tulis ringkasan pelajaran, lampirkan foto atau berkas, atau tempelkan tautan video. Centang Tampilkan kepada siswa, lalu simpan. Materi itu langsung muncul di beranda siswa.',
    layar: { j: 'daftar', judul: 'Materi', x: [{ ik: 'materi', n: 'Zakat fitrah', k: 'Fikih', c: ['Tampil', 'hijau'] }, { ik: 'materi', n: 'Sifat wajib Allah', k: 'Akidah Akhlak', c: ['Draf'] }], tombol: 'Tulis materi', sorotTombol: 1 } },
  { id: 'soal', bab: 'Pembelajaran', ikon: 'soal', judul: 'Memakai bank soal', ke: '/kelas/soal', menu: 'Bank soal',
    ucap: 'Menu Bank soal berisi soal khusus kelas ini saja, dikelompokkan per mata pelajaran dan per bab, lengkap dengan kunci dan pembahasan. Pilih pelajaran, buka paketnya, lalu tekan Jadikan tugas. Anda juga bisa membuat soal sendiri, atau menempelkan naskah soal dari Word.',
    ingat: 'Paket PTS dan PAS hanya terlihat guru sampai Anda membagikannya.', layar: { j: 'daftar', judul: 'Bank soal Fikih', x: [{ ik: 'soal', n: 'Zakat Fitrah', k: '19 soal', c: ['Latihan', 'hijau'] }, { ik: 'soal', n: 'PTS Ganjil Fikih', k: '35 soal', c: ['PTS', 'biru'] }, { ik: 'soal', n: 'PAS Ganjil Fikih', k: '35 soal', c: ['PAS', 'biru'] }], tombol: 'Jadikan tugas', sorot: 1, sorotTombol: 1 } },
  { id: 'tugas', bab: 'Pembelajaran', ikon: 'tugas', judul: 'Memberi tugas dan ujian', ke: '/kelas/tugas/baru', menu: 'Tugas dan ujian',
    ucap: 'Tekan Buat tugas. Ada dua bentuk. Mengerjakan soal, yang dinilai otomatis, cocok untuk ulangan dan ujian. Dan mengirim pekerjaan, yaitu siswa menulis jawaban atau mengirim foto buku. Atur waktu mulai, batas akhir, lama mengerjakan, dan jenis nilainya. Lalu tekan Berikan kepada siswa.',
    layar: { j: 'form', judul: 'Buat tugas atau ujian', x: [['Paket soal', 'PTS Ganjil Fikih (35 soal)'], ['Batas akhir', 'Jumat, 20.00'], ['Lama mengerjakan', '60 menit'], ['Masuk ke nilai', 'PTS']], tombol: 'Berikan kepada siswa', sorot: 2 } },
  { id: 'periksa', bab: 'Pembelajaran', ikon: 'centang', judul: 'Memeriksa jawaban', ke: '/kelas/tugas', menu: 'Tugas dan ujian',
    ucap: 'Buka tugasnya untuk melihat siapa yang sudah mengumpulkan. Pilihan ganda, menjodohkan, dan isian dinilai sendiri oleh aplikasi. Jawaban uraian dan foto menunggu Anda: tekan Nilai, beri angka dan catatan, lalu simpan. Menu Analisis soal menunjukkan soal mana yang paling sulit bagi kelas.',
    layar: { j: 'daftar', judul: 'PTS Ganjil Fikih', x: [{ ik: 'siswa', n: 'Aisyah Contoh', k: 'Dikumpulkan 19.20', c: ['92', 'hijau'] }, { ik: 'siswa', n: 'Bilal Contoh', k: 'Dikumpulkan 19.45', c: ['Perlu dinilai', 'jingga'] }, { ik: 'siswa', n: 'Citra Contoh', c: ['Belum', 'merah'] }], sorot: 1 } },
  { id: 'nilai', bab: 'Penilaian', ikon: 'nilai', judul: 'Buku nilai dan leger', ke: '/kelas/nilai', menu: 'Nilai',
    ucap: 'Nilai tugas daring masuk sendiri ke menu Nilai. Untuk ulangan di kertas, tambahkan kolom, lalu ketik angkanya atau tempel satu kolom dari Excel. Nilai akhir dihitung otomatis menurut bobotnya. Wali kelas melihat rekap semua pelajaran beserta peringkatnya di menu Leger.',
    layar: { j: 'tabel', judul: 'Nilai Fikih', kepala: ['Nama', 'UH 1', 'PTS', 'Akhir'], x: [['Aisyah', '90', '92', '91'], ['Bilal', '78', '81', '80'], ['Citra', '85', '88', '87']], tombol: 'Simpan nilai', sorot: 1 } },
  { id: 'rapor', bab: 'Penilaian', ikon: 'rapor', judul: 'Mencetak rapor', ke: '/kelas/rapor', menu: 'Rapor', wali: 1,
    ucap: 'Di menu Rapor, nilai, capaian, dan kehadiran sudah terisi. Anda tinggal melengkapi catatan wali kelas, ekstrakurikuler, dan prestasi. Tekan Cetak semua untuk mencetak satu kelas. Bila siswa boleh membukanya sendiri, centang Bagikan ke portal siswa.',
    ingat: 'Isi nama wali kelas dan kepala madrasah di menu Pengaturan sebelum mencetak.', layar: { j: 'daftar', judul: 'Rapor', x: [{ ik: 'rapor', n: 'Aisyah Contoh', k: 'Siap dicetak', c: ['Lengkap', 'hijau'] }, { ik: 'rapor', n: 'Bilal Contoh', k: 'Belum: catatan wali kelas', c: ['Belum', 'jingga'] }], tombol: 'Cetak semua', sorotTombol: 1 } },
  { id: 'pesan', bab: 'Komunikasi', ikon: 'umum', judul: 'Pengumuman dan pesan', ke: '/kelas/pengumuman', menu: 'Pengumuman',
    ucap: 'Tulis kabar untuk seluruh kelas di menu Pengumuman. Pengumuman yang ditandai penting muncul paling atas di beranda siswa. Untuk percakapan berdua, wali kelas memakai menu Pesan. Angka kecil di menu menandakan ada pesan yang belum dibaca.',
    layar: { j: 'obrolan', judul: 'Pesan dari Aisyah', x: [[0, 'Ustazah, besok saya izin periksa gigi.'], [1, 'Baik, Aisyah. Semoga lekas selesai. Tugasnya boleh menyusul.']], tombol: 'Kirim' } },
  { id: 'atur', bab: 'Komunikasi', ikon: 'atur', judul: 'Pengaturan dan ganti PIN', ke: '/kelas/pengaturan', menu: 'Pengaturan', wali: 1,
    ucap: 'Terakhir, menu Pengaturan. Di sini Anda mengisi penanda tangan rapor, bobot nilai, batas tuntas, mata pelajaran, dan hari sekolah. Di bagian bawah ada Ganti PIN. Selamat mengajar, semoga Allah memudahkan setiap langkah Bapak dan Ibu.',
    layar: { j: 'form', judul: 'Pengaturan kelas', x: [['Wali kelas', 'Nama lengkap dengan gelar'], ['Batas tuntas umum', '75'], ['PIN baru (6 angka)', '••••••']], tombol: 'Simpan pengaturan', sorot: 0 } },
];

export const PANDUAN_SISWA: LangkahPanduan[] = [
  { id: 'masuk', bab: 'Mulai', ikon: 'kunci', judul: 'Masuk ke kelasmu', ke: '/', menu: 'Halaman masuk',
    ucap: 'Assalamu’alaikum. Yuk, kenalan dengan kelas digitalmu. Buka alamat kelasmu, pilih Siswa, lalu ketik NISN dan password dari kartu akunmu. Tekan Masuk. Kalau lupa password, tanyakan kepada wali kelasmu, ya.',
    ingat: 'Simpan kartu akunmu baik-baik dan jangan pinjamkan password.', layar: { j: 'form', judul: 'Assalamu’alaikum', x: [['NISN', '0161 2345'], ['Password', '••••••']], tombol: 'Masuk', sorot: 0 } },
  { id: 'beranda', bab: 'Mulai', ikon: 'beranda', judul: 'Beranda', ke: '/belajar', menu: 'Beranda',
    ucap: 'Di beranda ada pengumuman, tugas yang menunggumu, materi terbaru, dan pelajaran hari ini. Lihat beranda setiap hari, supaya tidak ada tugas yang terlewat.',
    layar: { j: 'daftar', judul: 'Selamat pagi, Aisyah', x: [{ ik: 'umum', n: 'Besok memakai baju olahraga', k: 'Pengumuman', c: ['Penting', 'merah'] }, { ik: 'tugas', n: 'Latihan zakat fitrah', k: 'Fikih', c: ['2 hari lagi', 'jingga'] }], sorot: 1 } },
  { id: 'materi', bab: 'Belajar', ikon: 'materi', judul: 'Membaca materi', ke: '/belajar/materi', menu: 'Materi',
    ucap: 'Mau mengulang pelajaran? Buka menu Materi. Di sana ada ringkasan, gambar, dan video dari gurumu. Pilih pelajarannya, lalu baca pelan-pelan.',
    layar: { j: 'daftar', judul: 'Materi', x: [{ ik: 'materi', n: 'Zakat fitrah', k: 'Fikih, dari gurumu' }, { ik: 'materi', n: 'Daur air', k: 'IPAS, dari gurumu' }], sorot: 0 } },
  { id: 'latihan', bab: 'Belajar', ikon: 'latihan', judul: 'Latihan soal', ke: '/belajar/latihan', menu: 'Latihan soal',
    ucap: 'Ini bagian yang seru: Latihan soal. Pilih pelajaran, lalu pilih babnya. Jawab semua soal, kemudian tekan Serahkan. Nilaimu langsung keluar, lengkap dengan pembahasannya. Boleh diulang sebanyak yang kamu mau sampai nilainya bagus.',
    layar: { j: 'soal', judul: 'Zakat Fitrah', tanya: 'Zakat fitrah wajib dikeluarkan pada bulan ....', o: ['Syawal', 'Ramadan', 'Muharam', 'Zulhijah'], pilih: 1, tombol: 'Serahkan' } },
  { id: 'tugas', bab: 'Tugas dan ujian', ikon: 'tugas', judul: 'Mengerjakan tugas', ke: '/belajar/tugas', menu: 'Tugas dan ujian',
    ucap: 'Tugas dari gurumu ada di menu Tugas dan ujian. Buka tugasnya, baca petunjuknya, lalu tekan Mulai mengerjakan. Jawabanmu tersimpan sendiri, jadi aman kalau sinyal terputus. Sesudah selesai, tekan Serahkan.',
    ingat: 'Kalau ada batas waktu, jamnya berjalan sejak soal dibuka.', layar: { j: 'daftar', judul: 'Tugas dan ujian', x: [{ ik: 'tugas', n: 'PTS Fikih', k: '35 soal, 60 menit', c: ['Hari ini', 'merah'] }, { ik: 'tugas', n: 'Foto buku latihan', k: 'Kirim pekerjaan', c: ['3 hari lagi', 'jingga'] }], tombol: 'Mulai mengerjakan', sorot: 0, sorotTombol: 1 } },
  { id: 'kirim', bab: 'Tugas dan ujian', ikon: 'unggah', judul: 'Mengirim foto pekerjaan', ke: '/belajar/tugas', menu: 'Tugas dan ujian',
    ucap: 'Ada juga tugas yang dikerjakan di buku. Foto bukumu dengan terang dan jelas, pilih fotonya, lalu tekan Kumpulkan. Fotonya diperkecil sendiri supaya hemat kuota. Kalau gurumu meminta perbaikan, kirim lagi di tempat yang sama.',
    layar: { j: 'form', judul: 'Kumpulkan pekerjaanmu', x: [['Jawaban', 'Boleh kosong bila mengirim foto'], ['Foto buku', 'halaman-12.jpg']], tombol: 'Kumpulkan', sorot: 1 } },
  { id: 'nilai', bab: 'Hasil belajarmu', ikon: 'nilai', judul: 'Nilai, rapor, dan kehadiran', ke: '/belajar/nilai', menu: 'Nilai dan rapor',
    ucap: 'Hasil belajarmu ada di menu Nilai dan rapor. Kalau wali kelas sudah membagikan rapor, kamu bisa membuka dan mencetaknya bersama ayah dan ibu. Di menu Kehadiran, kamu bisa melihat berapa hari kamu masuk.',
    layar: { j: 'angka', judul: 'Hasil belajarmu', x: [['87', 'rata-rata nilai', 'emas'], ['98%', 'kehadiran', 'hijau'], ['12', 'latihan selesai', 'biru'], ['45', 'poin prestasi', 'jingga']], sorot: 0 } },
  { id: 'profil', bab: 'Hasil belajarmu', ikon: 'pesan', judul: 'Pesan, lencana, dan password', ke: '/belajar/pesan', menu: 'Pesan ke guru',
    ucap: 'Ada yang belum paham, atau berhalangan hadir? Tulis di menu Pesan ke guru. Pesanmu hanya dibaca wali kelas. Di menu Profil saya, kamu bisa mengumpulkan lencana dan mengganti password. Selamat belajar, ya. Semoga ilmunya berkah.',
    layar: { j: 'obrolan', judul: 'Pesan ke guru', x: [[1, 'Ustazah, soal nomor lima maksudnya bagaimana?'], [0, 'Baca lagi bagian waktu zakat, lalu coba kerjakan ulang, ya.']], tombol: 'Kirim' } },
];

/* ── layar tiruan ───────────────────────────────────────────────────────── */

const JARI = raw('<span class="lt-jari" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M9 11V4.600a1.600 1.600 0 0 1 3.200 0V10l4.900.9a2.600 2.600 0 0 1 2.100 2.900l-.6 4.200a3.600 3.600 0 0 1-3.600 3.100h-3.200a3.600 3.600 0 0 1-2.800-1.300L5 15.200a1.500 1.500 0 0 1 2.200-2z"/></svg></span>');
const tanda = (ya: boolean): string => (ya ? ' sorot' : '');
export function layarTiruan(l: Layar): Raw {
  const tombol = (t: string | undefined, sorot = false): Raw | '' => (t ? html`<span class="lt-tbl${tanda(sorot)}">${t}${sorot ? JARI : ''}</span>` : '');
  const isi = (): Raw => {
    if (l.j === 'daftar') return html`<div class="lt-daftar">${l.x.map((x, i) => html`<div class="lt-baris${tanda(l.sorot === i)}"><i>${ik(x.ik ?? 'soal')}</i><span><b>${x.n}</b>${x.k ? html`<small>${x.k}</small>` : ''}</span>${x.c ? html`<em class="cap${x.c[1] ? ` n-${x.c[1]}` : ''}">${x.c[0]}</em>` : ''}${l.sorot === i && !l.sorotTombol ? JARI : ''}</div>`)}</div>${tombol(l.tombol, Boolean(l.sorotTombol))}`;
    if (l.j === 'form') return html`<div class="lt-form">${l.x.map(([n, v], i) => html`<div class="lt-medan${tanda(l.sorot === i)}"><small>${n}</small><b>${v}</b>${l.sorot === i ? JARI : ''}</div>`)}</div>${tombol(l.tombol)}`;
    if (l.j === 'absen') return html`<div class="lt-daftar">${l.x.map(([n, v], i) => html`<div class="lt-baris${tanda(l.sorot === i)}"><span><b>${n}</b></span><span class="lt-huruf">${[...'HSIAT'].map((h) => html`<u class="${h === v ? `ya h-${h}` : ''}">${h}</u>`)}</span>${l.sorot === i ? JARI : ''}</div>`)}</div>${tombol(l.tombol)}`;
    if (l.j === 'angka') return html`<div class="lt-angka">${l.x.map(([v, k, n], i) => html`<div class="n-${n ?? 'hijau'}${tanda(l.sorot === i)}"><b>${v}</b><small>${k}</small>${l.sorot === i ? JARI : ''}</div>`)}</div>`;
    if (l.j === 'tabel') return html`<table class="lt-tabel"><thead><tr>${l.kepala.map((h) => html`<th>${h}</th>`)}</tr></thead><tbody>${l.x.map((b, i) => html`<tr class="${l.sorot === i ? 'sorot' : ''}">${b.map((s) => html`<td>${s}</td>`)}</tr>`)}</tbody></table>${tombol(l.tombol, true)}`;
    if (l.j === 'soal') return html`<p class="lt-tanya">${l.tanya}</p><div class="lt-pilihan">${l.o.map((o, i) => html`<span class="${i === l.pilih ? 'ya' : ''}"><u>${'ABCD'[i]}</u>${o}${i === l.pilih ? JARI : ''}</span>`)}</div>${tombol(l.tombol)}`;
    return html`<div class="lt-obrolan">${l.x.map(([s, t]) => html`<p class="${s ? 'saya' : ''}">${t}</p>`)}</div>${tombol(l.tombol, true)}`;
  };
  return html`<div class="lt" aria-hidden="true"><div class="lt-atas"><span></span><b>${l.judul}</b></div><div class="lt-isi">${isi()}</div></div>`;
}

/* ── halaman ────────────────────────────────────────────────────────────── */

const kalimat = (t: string): string[] => t.match(/[^.!?]+[.!?]+/g)?.map((x) => x.trim()) ?? [t];
/** Profil suara (suara.js): guru dewasa, siswa MI suara kakak, siswa MTs remaja. */
export const suaraPanduan = (siapa: SiapaPanduan, k = ''): string => (siapa === 'guru' ? 'dewasa' : /mts$/.test(k) ? 'remaja' : 'anak');

export function badanPanduan(o: { siapa: SiapaPanduan; langkah: LangkahPanduan[]; suara: string; tautan: boolean }): Raw {
  const awal = o.langkah[0]!, menit = Math.max(1, Math.round(o.langkah.reduce((n, l) => n + l.ucap.length, 0) / 13.5 / 60));
  return html`<section class="pdk" data-pdk data-suara="${o.suara}">
    <div class="pdk-panggung">
      <div class="pdk-layar" data-pdk-layar>${o.langkah.map((l, i) => html`<div data-layar="${l.id}"${i ? raw(' hidden') : ''}>${layarTiruan(l.layar)}</div>`)}</div>
      <div class="pdk-kata"><p class="pdk-bab"><span data-pdk-bab>${awal.bab}</span><span data-pdk-nomor>1 dari ${o.langkah.length}</span></p>
        <h2 data-pdk-judul>${awal.judul}</h2><p class="pdk-ucap" data-pdk-ucap lang="id">${kalimat(awal.ucap).map((x) => html`<span>${x} </span>`)}</p>
        <p class="pdk-ingat" data-pdk-ingat${awal.ingat ? '' : raw(' hidden')}>${awal.ingat ?? ''}</p>
        <div class="pdk-tombol"><button class="pdk-bulat" type="button" data-pdk-mundur aria-label="Langkah sebelumnya">${ik('panah')}</button>
          <button class="pdk-putar" type="button" data-pdk-putar><svg viewBox="0 0 24 24" aria-hidden="true"><path class="p-putar" d="M8 5.500v13l11-6.500z"/><path class="p-jeda" d="M7.500 5.500h3.200v13H7.500zM13.300 5.500h3.200v13h-3.200z"/></svg><span>Putar suara</span></button>
          <button class="pdk-bulat balik" type="button" data-pdk-lanjut aria-label="Langkah berikutnya">${ik('panah')}</button>
          <button class="pdk-laju" type="button" data-pdk-laju aria-label="Kecepatan suara">1×</button>${o.tautan ? html`<a class="pdk-ke" data-pdk-ke href="${awal.ke}">Buka ${awal.menu}</a>` : ''}</div>
        <div class="pdk-maju" aria-hidden="true">${o.langkah.map(() => html`<i></i>`)}</div>
        <p class="pdk-kabar" data-pdk-kabar role="status">Sekitar ${menit} menit bila diputar sampai selesai. Maju sendiri ke langkah berikutnya.</p></div>
    </div>
    <ol class="pdk-daftar">${o.langkah.map((l, i) => html`<li id="langkah-${l.id}">${i === 0 || o.langkah[i - 1]!.bab !== l.bab ? html`<p>${l.bab}</p>` : ''}<button type="button" data-pdk-langkah="${l.id}"${i ? '' : raw(' aria-current="step"')}><span class="ubin-ik" aria-hidden="true">${ik(l.ikon)}</span><span><b>${l.judul}</b><small>${l.menu}</small></span></button></li>`)}</ol>
    <details class="lipat pdk-teks"><summary>Baca semua langkah</summary>${o.langkah.map((l, i) => html`<h3>${i + 1}. ${l.judul}</h3><p>${l.ucap}</p>${l.ingat ? html`<p><b>Ingat:</b> ${l.ingat}</p>` : ''}`)}</details>
    <script type="application/json" data-pdk-isi>${raw(JSON.stringify(o.langkah.map((l) => ({ id: l.id, b: l.bab, j: l.judul, u: kalimat(l.ucap), i: l.ingat ?? '', k: l.ke, m: l.menu }))).replace(/</g, '\\u003c'))}</script>
  </section>`;
}

/** Halaman panduan terbuka di situs utama (tanpa masuk, tanpa data kelas), untuk dilihat dan dibagikan kepada guru dan orang tua. */
export function panduanUmum(siapa: SiapaPanduan, beranda: string): string {
  const guru = siapa === 'guru', l = guru ? PANDUAN_GURU : PANDUAN_SISWA;
  return `<!doctype html><html lang="id"><head>${kepalaHtml(guru ? 'Panduan guru, Aplikasi Kelas Al-Huda' : 'Panduan siswa, Aplikasi Kelas Al-Huda')}</head><body>
${html`<div class="pdk-umum"><header><a class="kls-merek" href="${beranda}"><img src="/assets/logo-192.webp" alt="" width="46" height="58"><span><b>Aplikasi Kelas Al-Huda</b><small>Yayasan Al-Huda Yapida</small></span></a>
  <button class="kls-bulat" type="button" data-tema-tombol aria-label="Ganti tema siang atau malam">${ik('malam', 'ik-malam')}${ik('siang', 'ik-siang')}</button></header>
  <main class="kls-isi" id="isi"><div class="kls-kepala"><div><h1>${guru ? 'Panduan untuk guru' : 'Panduan untuk siswa'}</h1><p>${guru ? 'Dari masuk pertama kali sampai mencetak rapor. Tekan Putar suara, lalu ikuti layarnya.' : 'Cara belajar di kelas digitalmu. Tekan Putar suara, lalu ikuti layarnya.'}</p></div></div>
  <nav class="tab"><a href="/panduan-kelas"${guru ? raw(' aria-current="page"') : ''}>Guru</a><a href="/panduan-kelas/siswa"${guru ? '' : raw(' aria-current="page"')}>Siswa</a></nav>${badanPanduan({ siapa, langkah: l, suara: suaraPanduan(siapa), tautan: false })}</main></div>`.s}
${['suara.js', 'kelas.js', 'kelas-panduan.js'].map((f) => `<script src="/assets/${f}?v=${ASSET_V}" defer></script>`).join('')}</body></html>`;
}
