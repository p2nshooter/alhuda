/**
 * Alamat sendiri tiap lembaga (pemilik, 31 Des 2026): mi.yapida.sch.id, ra., mts., masjid., dan seterusnya, dengan pusat
 * tetap di yapida.sch.id. pmbm.yapida.sch.id khusus panitia penerimaan murid baru. Satu Worker melayani semuanya; lembaga
 * baru yang dibuat di portal otomatis punya alamat dari slug-nya (catatan DNS wildcard, lihat .github/workflows/deploy.yml).
 */
export const SUB_PANITIA = 'pmbm';
export const SUB_LEMBAGA: Record<string, string> = {
  mi: 'mi-al-huda', ra: 'ra-al-huda', mts: 'mts-al-huda', masjid: 'masjid-jami-al-huda', musholla: 'musholla-al-huda', ponpes: 'ponpes-al-huda',
  tpq: 'tpq-al-huda', majlis: 'majlis-talim-al-huda', blkk: 'blkk-al-huda', bmt: 'bmt-al-huda', koperasi: 'koperasi-al-huda', mart: 'al-huda-mart',
  lksa: 'lksa-al-huda', santunan: 'santunan', upz: 'upz-al-huda',
};
/** Nama yang tidak pernah menjadi alamat lembaga. */
const TERLARANG = new Set(['www', 'mail', 'media', 'send', 'autodiscover', 'api']);

/** Bagian depan host („mi“ dari mi.yapida.sch.id); kosong bila host pusat atau bukan milik situs ini. */
export function subDari(host: string, pusat: string): string {
  if (!pusat || !host.endsWith(`.${pusat}`)) return '';
  const s = host.slice(0, -pusat.length - 1).toLowerCase();
  return /^[a-z0-9-]{1,60}$/.test(s) && !TERLARANG.has(s) ? s : '';
}

/** Alamat pendek sebuah lembaga: „mi“ untuk mi-al-huda; lembaga baru memakai slug tanpa akhiran -al-huda. */
export function subUntuk(slug: string): string {
  const tetap = Object.entries(SUB_LEMBAGA).find(([, v]) => v === slug)?.[0];
  if (tetap) return tetap;
  const pendek = slug.replace(/-al-huda$/, '');
  return pendek in SUB_LEMBAGA || TERLARANG.has(pendek) || pendek === SUB_PANITIA ? slug : pendek;
}

/** Slug lembaga pemilik alamat ini; null bila tidak ada. */
export function slugDariSub(sub: string, slugs: string[]): string | null {
  return slugs.find((s) => subUntuk(s) === sub) ?? null;
}

export const alamatLembaga = (slug: string, pusat: string): string => (pusat ? `https://${subUntuk(slug)}.${pusat}/` : `/lembaga/${slug}`);

/** Yang dilayani di alamat lembaga; selebihnya (Al-Qur’an, perpustakaan, halaman yayasan, …) dibuka di pusat. */
const DI_LEMBAGA = /^\/($|api\/|assets\/|f\/|portal($|\/)|masuk($|\/)|keluar$|siswa($|\/)|guru($|\/)|saran($|\/)|kabar($|\/)|galeri($|\/)|video$|agenda$|dokumen$|karya($|\/)|ppdb($|\/)|prestasi($|\/)|sdm\/|h\/|verifikasi|cek|soal|bank-soal|manifest\.webmanifest$|sw\.js$|favicon\.ico$|robots\.txt$|ads\.txt$)/;
const DI_PANITIA = /^\/($|api\/|assets\/|f\/|portal($|\/)|masuk($|\/)|keluar$|manifest\.webmanifest$|sw\.js$|favicon\.ico$|robots\.txt$|ads\.txt$)/;
export const dilayani = (path: string, sub: string): boolean => (sub === SUB_PANITIA ? DI_PANITIA : DI_LEMBAGA).test(path);

/** Alamat kelas (1mi–6mi, 7mts–9mts): halaman depannya pintu masuk kelas (src/routes/kelas.ts). */
export const KELAS = /^(?:[1-6]mi|[7-9]mts)$/;
const DI_KELAS = /^\/($|kelas($|\/)|belajar($|\/)|api\/|assets\/|f\/|manifest\.webmanifest$|sw\.js$|favicon\.ico$|robots\.txt$|ads\.txt$)/;
/**
 * Alamat kelas hanya berisi aplikasi kelas. Hasil: '' dilayani, '/…' dipindahkan di alamat yang sama,
 * 'lembaga' dibuka di situs madrasahnya.
 */
export function jalurKelas(path: string, aktif: boolean): string {
  if (/^\/(?:siswa|guru|portal|masuk|keluar)(?:\/|$)/.test(path)) return '/';
  const soal = /^\/bank-soal(\/[a-z0-9_-]+)?\/?$/i.exec(path);
  if (soal) return aktif ? `/belajar/latihan${soal[1] ?? ''}` : '/';
  if (!DI_KELAS.test(path)) return 'lembaga';
  return !aktif && /^\/(?:kelas|belajar|api\/soal)(?:\/|$)/.test(path) ? '/' : '';
}
