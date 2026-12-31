/**
 * Singgahan halaman publik di tepi Cloudflare (Cache API, gratis): ribuan pengunjung membuka halaman yang sama tanpa
 * membaca R2 dan merender ulang tiap kali (pemilik, 31 Des 2026: „tetep anti down walaupun ribuan pengunjung datang“).
 *
 * - Sampai 60 detik: dijawab dari singgahan (sama dengan max-age halaman sebelumnya).
 * - 60 detik sampai 5 menit: dijawab dari singgahan, versi baru disiapkan di belakang.
 * - Lebih lama: dirender baru. Bila render gagal, salinan terakhir (paling tua sehari) tetap ditampilkan.
 * - Pengelola, siswa, dan pemegang kunci PIN (punya cookie sesi) selalu mendapat halaman terbaru; perubahan mereka terlihat
 *   seketika oleh mereka sendiri dan paling lambat beberapa menit oleh pengunjung.
 */
const SESI = /(?:^|;\s*)__Host-(?:yp|ypk|ysw|yks)=/;
const TANPA = /^\/(?:api\/|portal(?:\/|$)|masuk(?:\/|$)|keluar$|siswa(?:\/|$)|guru(?:\/|$)|assets\/|f\/|sw\.js$)/;
/** Parameter iklan dan pelacak tidak membuat salinan baru. */
const PELACAK = /^(?:utm_\w+|fbclid|gclid|gbraid|wbraid|igshid|mc_\w+|_ga|ref)$/;
export const SEGAR = 60_000;
export const BASI = 5 * 60_000;
const SIMPAN_DETIK = 86_400;
const WAKTU = 'x-singgah-at';

export interface Lemari { match(k: Request): Promise<Response | undefined>; put(k: Request, r: Response): Promise<void> }

export function kunciSinggah(req: Request, versi: string): Request | null {
  if (req.method !== 'GET' || req.headers.has('range') || SESI.test(req.headers.get('cookie') ?? '')) return null;
  const u = new URL(req.url);
  if (TANPA.test(u.pathname) || u.host.endsWith('.workers.dev')) return null;
  const nama: string[] = [];
  u.searchParams.forEach((_, k) => { nama.push(k); });
  for (const k of nama) if (PELACAK.test(k)) u.searchParams.delete(k);
  if (nama.length > 8 || u.search.length > 300) return null;
  u.searchParams.sort();
  u.searchParams.set('__v', versi);
  return new Request(u.toString());
}

const layak = (r: Response) => r.status === 200 && /^public, max-age=60$/.test(r.headers.get('cache-control') ?? '') && (r.headers.get('content-type') ?? '').startsWith('text/html') && !r.headers.has('set-cookie');

function keluar(r: Response, tanda: string): Response {
  const h = new Headers(r.headers);
  h.delete(WAKTU); h.delete('age'); h.delete('cf-cache-status');
  h.set('cache-control', 'public, max-age=60');
  h.set('x-singgah', tanda);
  return new Response(r.body, { status: r.status, headers: h });
}

export async function denganSinggahan(req: Request, versi: string, lemari: Lemari | null, muat: () => Promise<Response>, tunda: (p: Promise<unknown>) => void, kini = () => Date.now()): Promise<Response> {
  const kunci = lemari && kunciSinggah(req, versi);
  if (!lemari || !kunci) return muat();
  const ada = await lemari.match(kunci).catch(() => undefined);
  const umur = ada ? kini() - Number(ada.headers.get(WAKTU) ?? 0) : Infinity;
  const taruh = (r: Response, badan: BodyInit | null): Promise<void> => {
    const h = new Headers(r.headers);
    h.set('cache-control', `public, max-age=${SIMPAN_DETIK}`);
    h.set(WAKTU, String(kini()));
    return lemari.put(kunci, new Response(badan, { status: 200, headers: h })).catch(() => undefined);
  };
  if (ada && umur < SEGAR) return keluar(ada, 'segar');
  if (ada && umur < BASI) {
    tunda(muat().then((r) => (layak(r) ? taruh(r, r.body) : undefined)).catch(() => undefined));
    return keluar(ada, 'diperbarui');
  }
  try {
    const r = await muat();
    if (layak(r)) tunda(taruh(r, r.clone().body));
    return r.status >= 500 && ada ? keluar(ada, 'cadangan') : r;
  } catch (e) {
    if (ada) return keluar(ada, 'cadangan');
    throw e;
  }
}
