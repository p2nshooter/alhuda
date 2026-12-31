export interface Env {
  /** R2 privat: semua dokumen situs (pengaturan, lembaga, kabar, pustaka, akun …). Tidak pernah D1. */
  DATA: R2Bucket;
  /** R2 berkas unggahan (foto, sampul, PDF). Dilayani lewat /f/… atau MEDIA_BASE bila domain media terpasang. */
  MEDIA: R2Bucket;
  /** R2 privat: cadangan harian, 35 hari. */
  BACKUPS?: R2Bucket;
  /** KV hanya untuk penghitung batas laju singkat — data tahan lama tidak pernah di KV. */
  RL?: KVNamespace;
  ASSETS: Fetcher;
  /** Domain kanonik setelah zona terpasang. Kosong = workers.dev (noindex). */
  CANONICAL_HOST?: string;
  /** Alamat publik bucket media (mis. https://media.yapida.sch.id). Kosong = dilayani Worker di /f/. */
  MEDIA_BASE?: string;
  /** Hanya uji lokal: pengganti alamat daftar direct link Media Bahari (src/lib/arah.ts). */
  ARAH_URL?: string;
  /** Rahasia tanda tangan sesi (secret Worker). */
  SESSION_SECRET?: string;
  /** Akun pintu kelas (secret): {"4mi":{"guru":"nomor","pin":"ddmmyy","siswa":[["nisn","password","nama"]]}} */
  KELAS_DATA?: string;
  /** PIN guru per kelas, JSON {"4mi":"......"}; mengalahkan PIN di KELAS_DATA. */
  KELAS_PIN?: string;
  /** Email lembaga lewat Resend (secret Worker) dan domain alamatnya. */
  RESEND_API_KEY?: string;
  MAIL_DOMAIN?: string;
  /** Hanya uji lokal: pengganti alamat api.resend.com. */
  RESEND_BASE?: string;
  /** E-mail & sandi awal super admin (secret Worker, opsional). */
  OWNER_BOOTSTRAP_EMAIL?: string;
  OWNER_BOOTSTRAP_PASSWORD?: string;
  /** Hanya uji lokal: hash kode pemasangan pengganti (kode aslinya hanya dipegang pemilik). */
  SETUP_CODE_HASH?: string;
  /** Hanya uji lokal: pengganti alamat YouTube/TikTok. */
  YT_BASE?: string;
  /** Service binding ke Worker jenius.es (katalog buku bersuara mitra). */
  JENIUS?: Fetcher;
  /** "1" menyalakan lagi jenius.es sebagai sumber perpustakaan (bawaan mati: ditandai bermasalah oleh pemilik). */
  JENIUS_AKTIF?: string;
  /** Hanya uji lokal: pengganti alamat Gutendex dan Gutenberg. */
  GUTENDEX_BASE?: string;
  GUTENBERG_BASE?: string;
  /** Hanya uji lokal: pengganti alamat equran.id (tafsir Kemenag). */
  EQURAN_BASE?: string;
  /** Hanya uji lokal: pengganti alamat mp3quran.net (daftar qari radio). */
  MP3QURAN_BASE?: string;
}
