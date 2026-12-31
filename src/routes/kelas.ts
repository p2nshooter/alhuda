/**
 * Pintu kelas (pemilik, 31 Des 2026): 4mi.yapida.sch.id dst. langsung halaman masuk. Siswa: NISN + password; guru: PIN
 * 6 angka (tanggal lahir DDMMYY). Akun hanya dari secret Worker KELAS_DATA — tidak pernah di repo publik.
 */
import type { Ctx } from '../lib/session.ts';
import { asalSama } from '../lib/session.ts';
import { html, type Raw } from '../lib/html.ts';
import { limit } from '../lib/ratelimit.ts';
import { timingSafeEqual } from '../lib/crypto.ts';
import { render } from '../lib/render.ts';
import { kelasAktif, terkunci } from '../lib/arah.ts';
import { cariGuru } from '../data/gtk.ts';
import { cariSiswa } from '../data/siswa.ts';
import { mulaiSesi } from './siswa.ts';

type Akun = { guru?: string; pin?: string; siswa?: [nisn: string, sandi: string, nama: string][] };

function akunKelas(c: Ctx, k: string): Akun {
  try { return (JSON.parse(c.env.KELAS_DATA ?? '{}') as Record<string, Akun>)[k] ?? {}; } catch { return {}; }
}
const label = (k: string) => `Kelas ${k[0]} ${k.endsWith('mts') ? 'MTs' : 'MI'}`;

const hal = (c: Ctx, k: string, isi: Raw, status: 200 | 400 | 429 = 200) => render(c, {
  path: '/', title: `Masuk ${label(k)} — Al-Huda Yapida`, desc: `Pintu masuk ${label(k)}.`, noindex: true, noAds: true, noStore: true, kelas: 'hal-siswa', css: ['siswa.css'],
  body: html`<section class="sw-masuk"><div class="sw-masuk-kartu"><img class="sw-masuk-logo" src="/assets/logo-192.webp" width="64" height="81" alt=""><h1>${label(k)}</h1>${isi}</div></section>`,
}, status);

const formulir = (guru: boolean, galat = '') => html`
  <p class="sw-lead">${guru ? html`<a href="?">Siswa</a> | <b>Guru</b>` : html`<b>Siswa</b> | <a href="?sebagai=guru">Guru</a>`}</p>
  ${galat ? html`<p class="sw-kilat sw-galat" role="alert">${galat}</p>` : ''}
  <form method="post" action="/" class="sw-form" autocomplete="off">
    <input type="hidden" name="sebagai" value="${guru ? 'guru' : 'siswa'}">
    ${guru
    ? html`<label><span>PIN (6 angka)</span><input name="pin" type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required></label>`
    : html`<label><span>NISN</span><input name="nisn" inputmode="numeric" maxlength="20" required></label>
    <label><span>Password</span><input name="sandi" type="password" maxlength="20" required></label>`}
    <button class="tbl tbl-emas" type="submit">Masuk</button>
  </form>`;

export async function halamanKelas(c: Ctx, k: string): Promise<Response> {
  if (!kelasAktif(k)) return hal(c, k, html`<p class="sw-lead">Pintu kelas ini belum dibuka.</p>`);
  if (c.req.method !== 'POST') return hal(c, k, formulir(c.req.query('sebagai') === 'guru'));
  if (!asalSama(c)) return c.text('Asal permintaan tidak sah.', 403);
  const f = await c.req.parseBody(), guru = f.sebagai === 'guru';
  const gagal = (pesan: string, status: 400 | 429 = 400) => hal(c, k, formulir(guru, pesan), status);
  const ip = c.req.header('cf-connecting-ip') ?? 'lokal';
  const akun = akunKelas(c, k);

  if (guru) {
    // PIN tanggal lahir mudah ditebak: dibatasi per jaringan dan per kelas per hari.
    if (!(await limit(c.env, `kelas-guru:${k}:${ip}`, 5, 900)) || !(await limit(c.env, `kelas-guru:${k}`, 30, 86_400))) return gagal('Terlalu banyak percobaan. Coba lagi nanti.', 429);
    const d = akun.guru ? await cariGuru(c.get('store'), akun.guru, async () => undefined) : null;
    const t = /^\d\d(\d\d)-(\d\d)-(\d\d)$/.exec(String(d?.d.tanggalLahir ?? ''));
    const pin = akun.pin || (t ? `${t[3]}${t[2]}${t[1]}` : '');
    if (!pin || !timingSafeEqual(String(f.pin ?? ''), pin)) return gagal('PIN salah.');
    return hal(c, k, html`<p class="sw-lead">Selamat datang${d ? `, ${d.judul}` : ''}.</p>
      <ol>${(akun.siswa ?? []).map(([, , nama]) => html`<li>${nama}</li>`)}</ol>
      ${terkunci() ? '' : html`<p><a class="tbl tbl-emas" href="/guru">Buka portal guru</a></p>`}`);
  }

  if (!(await limit(c.env, `kelas-siswa:${ip}`, 120, 900))) return gagal('Terlalu banyak percobaan. Coba lagi 15 menit lagi.', 429);
  const nisn = String(f.nisn ?? '').replace(/\D/g, ''), sandi = String(f.sandi ?? '').trim().toUpperCase();
  const s = akun.siswa?.find(([n, p]) => n !== '' && n === nisn && timingSafeEqual(p, sandi));
  if (!s) return gagal('NISN atau password salah.');
  // Sudah ada di data induk → langsung Portal Siswa; belum → sambutan kelas.
  const d = await cariSiswa(c.get('store'), nisn);
  if (d) { await mulaiSesi(c, d); return c.redirect('/siswa'); }
  return hal(c, k, html`<p class="sw-lead">Halo, <b>${s[2]}</b>. Kamu sudah masuk.</p><p><a class="tbl tbl-emas" href="/soal">Latihan soal</a></p>`);
}
