/** Merender halaman publik: pengaturan situs dan daftar lembaga selalu ikut (kepala, menu, kaki, pita siaran langsung). */
import type { Ctx } from './session.ts';
import { getSitus, infoAkbar, listHalaman, listUnits } from '../data/site.ts';
import { page, type PageOpts } from '../pages/layout.ts';
import { tidakAdaPage } from '../pages/public.ts';
import { urlBerkas } from '../data/media.ts';
import { terkunci } from './arah.ts';
import { html } from './html.ts';

/** Ikon aplikasi per alamat: gambar sendiri untuk lembaga yang punya, selebihnya logo yayasan (tanpa akhiran ukuran). */
const IKON_SENDIRI = new Set(['mi', 'ra', 'mts', 'masjid', 'pmbm']);
export const ikonUntuk = (sub: string | undefined) => (sub && IKON_SENDIRI.has(sub) ? `/assets/ikon/${sub}` : '/assets/icon');

export const origin = (c: Ctx) => (c.env.CANONICAL_HOST && !c.get('mandiri') ? `https://${c.env.CANONICAL_HOST}` : new URL(c.req.url).origin);
export const media = (c: Ctx) => (f: string | undefined | null) => urlBerkas(c.env, f);
/** Versi kecil sebuah foto (unggahan selalu menyertakan salinan 640 px berakhiran _k.jpg). */
export const kecil = (f: string | undefined | null) => (f && /\.jpg$/.test(f) && !f.endsWith('_k.jpg') ? f.replace(/\.jpg$/, '_k.jpg') : f ?? '');

export async function render(c: Ctx, o: Omit<PageOpts, 'origin' | 'situs' | 'units' | 'kakiHalaman' | 'lembaga' | 'mandiri' | 'terkunci'>, status: 200 | 201 | 400 | 404 | 429 | 503 = 200): Promise<Response> {
  const store = c.get('store');
  const [situs, units, halaman, info] = await Promise.all([getSitus(store), listUnits(store), listHalaman(store), infoAkbar(store).catch(() => [])]);
  const kakiHalaman = halaman.filter((h) => h.kaki && h.unit === 'yayasan').map(({ slug, judul }) => ({ slug, judul }));
  const u = c.get('lembaga') ? units.find((x) => x.slug === c.get('lembaga')) : undefined;
  const lembaga = u ? { slug: u.slug, nama: u.nama, singkat: u.singkat, ikon: ikonUntuk(c.get('sub')) } : undefined;
  const body = page({ ...o, lembaga, mandiri: c.get('mandiri'), terkunci: terkunci(), origin: origin(c), situs, units, kakiHalaman, info, noindex: o.noindex || !c.env.CANONICAL_HOST });
  return new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': status === 200 && !o.noStore ? 'public, max-age=60' : 'no-store' } });
}

/** Pengganti semua halaman masuk dan portal selama login ditutup dari Media Bahari (lib/arah.ts). */
export async function loginTutup(c: Ctx): Promise<Response> {
  const r = (c.req.header('accept') ?? '').includes('application/json') || c.req.header('x-requested-with')
    ? c.json({ error: 'login-ditutup', pesan: 'Login sedang ditutup sementara.' }, 503, { 'cache-control': 'no-store' })
    : await render(c, {
      path: new URL(c.req.url).pathname, title: 'Login sedang ditutup — Yayasan Al-Huda Yapida', desc: 'Login sedang ditutup sementara.', noindex: true, noAds: true, noStore: true,
      body: html`<section class="kepala-hal kepala-hal-tinggi"><div class="pola-bintang" aria-hidden="true"></div><div class="wadah tengah"><h1>Login sedang ditutup</h1>
        <p class="lead">Semua akun belum bisa masuk untuk sementara. Informasi dan pendaftaran murid baru tetap bisa dibuka.</p>
        <p class="hero-aksi tengah"><a class="tbl tbl-emas" href="${c.env.CANONICAL_HOST && !c.get('mandiri') ? `https://${c.env.CANONICAL_HOST}` : ''}/ppdb">Pendaftaran murid baru</a><a class="tbl tbl-kaca" href="${origin(c)}/">Ke beranda</a></p></div></section>`,
    }, 503);
  r.headers.set('retry-after', '3600');
  return r;
}

export const tidakAda = (c: Ctx) => render(c, { path: new URL(c.req.url).pathname, title: 'Halaman tidak ditemukan — Yayasan Al-Huda Yapida', desc: 'Halaman yang Anda cari tidak ada.', body: tidakAdaPage(), noindex: true, noAds: true }, 404);
