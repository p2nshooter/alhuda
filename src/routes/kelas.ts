/**
 * Pintu kelas (pemilik, 31 Des 2026): 4mi.yapida.sch.id dst. langsung halaman masuk. Siswa: NISN + password; guru: PIN
 * 6 angka. Sesudah masuk dengan PIN, guru melihat, menambah, mengubah, dan menghapus akun siswa di halaman yang sama,
 * seluruhnya formulir biasa tanpa JavaScript.
 */
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { Ctx } from '../lib/session.ts';
import { asalSama } from '../lib/session.ts';
import { html, type Raw } from '../lib/html.ts';
import { limit } from '../lib/ratelimit.ts';
import { hmac, newId, timingSafeEqual } from '../lib/crypto.ts';
import { render } from '../lib/render.ts';
import { kelasAktif, terkunci } from '../lib/arah.ts';
import { akunKelas, nomor, pinGuru, rata, ubahKelas, type AkunKelas } from '../data/kelas.ts';
import { riwayatSiswa } from '../data/soal.ts';
import { beriSesiKelas, idBelajar, KUKI_SISWA, ruangBelajar, sesiKelas } from './belajar.ts';

const KUKI = '__Host-ykg', UMUR = 2 * 3600;
const KABAR: Record<string, string> = { tambah: 'Siswa ditambahkan.', ubah: 'Perubahan disimpan.', hapus: 'Siswa dihapus.', pin: 'PIN guru diganti.' };
const label = (k: string) => `Kelas ${k[0]} ${k.endsWith('mts') ? 'MTs' : 'MI'}`;

// Tiket sesi guru ikut ditandatangani bersama PIN: begitu PIN diganti, tiket lama tidak berlaku.
const tiket = async (c: Ctx, k: string, pin: string, sampai: number) => `${sampai}.${await hmac(`${c.env.SESSION_SECRET}:kelas-guru`, `${k}|${sampai}|${pin}`)}`;
const beriTiket = async (c: Ctx, k: string, pin: string) =>
  setCookie(c, KUKI, await tiket(c, k, pin, Date.now() + UMUR * 1000), { path: '/', secure: true, httpOnly: true, sameSite: 'Lax', maxAge: UMUR });
async function sudahMasuk(c: Ctx, k: string, pin: string): Promise<boolean> {
  const t = getCookie(c, KUKI) ?? '', sampai = Number(t.split('.')[0]);
  return Boolean(pin && c.env.SESSION_SECRET) && sampai > Date.now() && timingSafeEqual(t, await tiket(c, k, pin, sampai));
}

const hal = (c: Ctx, k: string, isi: Raw, status: 200 | 400 | 429 = 200, lebar = false) => render(c, {
  path: '/', title: `Masuk ${label(k)} — Al-Huda Yapida`, desc: `Pintu masuk ${label(k)}.`, noindex: true, noAds: true, noStore: true, kelas: 'hal-siswa', css: ['siswa.css'],
  body: html`<section class="sw-masuk"><div class="sw-masuk-kartu${lebar ? ' sw-guru' : ''}"><img class="sw-masuk-logo" src="/assets/logo-192.webp" width="64" height="81" alt=""><h1>${label(k)}</h1>${isi}</div></section>`,
}, status);

const formulir = (guru: boolean, galat = '') => html`
  <nav class="sw-tab" aria-label="Masuk sebagai"><a href="?"${guru ? '' : html` aria-current="page"`}>Siswa</a><a href="?sebagai=guru"${guru ? html` aria-current="page"` : ''}>Guru</a></nav>
  ${galat ? html`<p class="sw-kilat sw-galat" role="alert">${galat}</p>` : ''}
  <form method="post" action="/" class="sw-form" autocomplete="off">
    <input type="hidden" name="sebagai" value="${guru ? 'guru' : 'siswa'}">
    ${guru
    ? html`<label><span>PIN guru (6 angka)</span><input name="pin" type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required></label>`
    : html`<label><span>NISN</span><input name="nisn" inputmode="numeric" maxlength="20" required></label>
    <label><span>Password</span><input name="sandi" type="password" maxlength="20" required></label>`}
    <button class="tbl tbl-emas" type="submit">Masuk</button>
  </form>`;

const tersembunyi = html`<input type="hidden" name="sebagai" value="guru">`;

async function halGuru(c: Ctx, k: string, a: AkunKelas, nama: string, kabar = '', galat = '') {
  const nilai = new Map(await Promise.all(a.siswa.map(async (m) => {
    const r = m.n ? await riwayatSiswa(c.get('store'), idBelajar(k, m.n)) : [];
    return [m.id, r.length ? ` · ${r.length} latihan, rata-rata ${Math.round(r.reduce((t, x) => t + x.v, 0) / r.length)}` : ' · belum latihan'] as const;
  })));
  const belum = a.siswa.filter((m) => !nomor(m.n) || !rata(m.s)).length;
  return hal(c, k, html`
  <p class="sw-lead">Selamat datang${nama ? `, ${nama}` : ''}.</p>
  ${kabar ? html`<p class="sw-kilat sw-beres" role="status">${kabar}</p>` : ''}${galat ? html`<p class="sw-kilat sw-galat" role="alert">${galat}</p>` : ''}
  <div class="sw-ringkas"><h2>Akun siswa</h2><p>${a.siswa.length ? `${a.siswa.length} siswa, ${belum ? `${belum} belum bisa masuk` : 'semua bisa masuk'}` : 'Belum ada siswa'}</p></div>
  <ul class="sw-daftar">${a.siswa.map((m) => html`<li><details>
    <summary><b>${m.nama}</b><span class="sw-akun">NISN ${m.n || 'belum diisi'} · password <strong>${m.s || 'belum diisi'}</strong>${nilai.get(m.id)}</span><span class="sw-tanda">Ubah</span></summary>
    <form method="post" action="/" class="sw-form" autocomplete="off">${tersembunyi}<input type="hidden" name="id" value="${m.id}">
      <label><span>Nama</span><input name="nama" value="${m.nama}" maxlength="60" required></label>
      <div class="sw-dua"><label><span>NISN</span><input name="nisn" value="${m.n}" inputmode="numeric" maxlength="20" required></label>
      <label><span>Password</span><input name="sandi" value="${m.s}" maxlength="20" spellcheck="false" required></label></div>
      <button class="tbl tbl-emas" name="aksi" value="ubah">Simpan</button>
      <details class="sw-hapus"><summary>Hapus siswa ini</summary><button class="sw-bahaya" name="aksi" value="hapus" formnovalidate>Ya, hapus ${m.nama}</button></details>
    </form></details></li>`)}</ul>
  <details class="sw-lipat"><summary>Tambah siswa</summary>
    <form method="post" action="/" class="sw-form" autocomplete="off">${tersembunyi}
      <label><span>Nama</span><input name="nama" maxlength="60" required></label>
      <div class="sw-dua"><label><span>NISN</span><input name="nisn" inputmode="numeric" maxlength="20" required></label>
      <label><span>Password</span><input name="sandi" maxlength="20" placeholder="Otomatis" spellcheck="false"></label></div>
      <button class="tbl tbl-emas" name="aksi" value="tambah">Tambah</button>
    </form></details>
  <details class="sw-lipat"><summary>Ganti PIN guru</summary>
    <form method="post" action="/" class="sw-form" autocomplete="off">${tersembunyi}
      <label><span>PIN baru (6 angka)</span><input name="pin" type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required></label>
      <button class="tbl tbl-emas" name="aksi" value="pin">Ganti PIN</button>
    </form></details>
  <form method="post" action="/" class="sw-kaki">${tersembunyi}
    ${terkunci() ? '' : html`<a class="tbl tbl-kaca" href="/guru">Portal guru</a>`}<button class="tbl tbl-kaca" name="aksi" value="keluar">Keluar</button>
  </form>`, galat ? 400 : 200, true);
}

const acak = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (x) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[x % 32]).join('');

function terapkan(a: AkunKelas, aksi: string, f: Record<string, unknown>): string {
  const isi = (x: string) => String(f[x] ?? '').trim();
  if (aksi === 'pin') {
    if (!/^\d{6}$/.test(isi('pin'))) return 'PIN harus 6 angka.';
    a.pin = isi('pin');
    return '';
  }
  if (aksi !== 'ubah' && aksi !== 'tambah' && aksi !== 'hapus') return 'Perintah tidak dikenal.';
  const i = aksi === 'tambah' ? -1 : a.siswa.findIndex((m) => m.id === isi('id'));
  if (aksi !== 'tambah' && i < 0) return 'Siswa tidak ditemukan. Muat ulang halaman.';
  if (aksi === 'hapus') { a.siswa.splice(i, 1); return ''; }
  const nama = isi('nama').slice(0, 60), n = isi('nisn').replace(/\D/g, '').slice(0, 20), s = isi('sandi') || (aksi === 'tambah' ? acak() : '');
  if (!nama || !nomor(n)) return 'Nama dan NISN wajib diisi.';
  if (s !== a.siswa[i]?.s && (s.length < 4 || s.length > 20)) return 'Password 4 sampai 20 karakter.';
  if (a.siswa.some((m, j) => j !== i && nomor(m.n) === nomor(n))) return 'NISN itu sudah dipakai siswa lain di kelas ini.';
  if (aksi === 'tambah') a.siswa.push({ id: newId('m'), n, s, nama });
  else Object.assign(a.siswa[i]!, { n, s, nama });
  return '';
}

export async function halamanKelas(c: Ctx, k: string): Promise<Response> {
  if (!kelasAktif(k)) return hal(c, k, html`<p class="sw-lead">Pintu kelas ini belum dibuka.</p>`);
  const store = c.get('store');
  if (c.req.method !== 'POST') {
    if (c.req.query('sebagai') !== 'guru') { const d = await sesiKelas(c); return d ? ruangBelajar(c, k, d) : hal(c, k, formulir(false)); }
    const a = await akunKelas(c.env, store, k), g = await pinGuru(c.env, store, k, a);
    return (await sudahMasuk(c, k, g.pin)) ? halGuru(c, k, a, g.nama, KABAR[c.req.query('ok') ?? '']) : hal(c, k, formulir(true));
  }
  if (!asalSama(c)) return c.text('Asal permintaan tidak sah.', 403);
  const f = await c.req.parseBody(), guru = f.sebagai === 'guru';
  if (f.aksi === 'keluar-siswa') { deleteCookie(c, KUKI_SISWA, { path: '/', secure: true }); return c.redirect('/', 303); }
  const gagal = (pesan: string, status: 400 | 429 = 400) => hal(c, k, formulir(guru, pesan), status);
  const ip = c.req.header('cf-connecting-ip') ?? 'lokal';

  if (guru) {
    const aksi = String(f.aksi ?? '');
    // PIN 6 angka mudah dicoba-coba: dibatasi per jaringan dan per kelas per hari.
    if (!aksi && (!(await limit(c.env, `kelas-guru:${k}:${ip}`, 5, 900)) || !(await limit(c.env, `kelas-guru:${k}`, 30, 86_400)))) return gagal('Terlalu banyak percobaan. Coba lagi nanti.', 429);
    const a = await akunKelas(c.env, store, k), g = await pinGuru(c.env, store, k, a);
    if (!aksi) {
      if (!g.pin || !c.env.SESSION_SECRET || !timingSafeEqual(String(f.pin ?? ''), g.pin)) return gagal('PIN salah.');
      await beriTiket(c, k, g.pin);
      return c.redirect('/?sebagai=guru', 303);
    }
    if (!(await sudahMasuk(c, k, g.pin))) return gagal('Sesi guru sudah habis. Masukkan PIN lagi.');
    if (aksi === 'keluar') { deleteCookie(c, KUKI, { path: '/', secure: true }); return c.redirect('/', 303); }
    const galat = await ubahKelas(c.env, store, k, (x) => terapkan(x, aksi, f));
    if (galat) return halGuru(c, k, a, g.nama, '', galat);
    if (aksi === 'pin') await beriTiket(c, k, String(f.pin).trim());
    return c.redirect(`/?sebagai=guru&ok=${aksi}`, 303);
  }

  if (!(await limit(c.env, `kelas-siswa:${ip}`, 120, 900))) return gagal('Terlalu banyak percobaan. Coba lagi 15 menit lagi.', 429);
  const n = nomor(String(f.nisn ?? '')), sandi = rata(String(f.sandi ?? ''));
  const m = (await akunKelas(c.env, store, k)).siswa.find((x) => n !== '' && sandi !== '' && nomor(x.n) === n && timingSafeEqual(rata(x.s), sandi));
  if (!m) return gagal('NISN atau password salah.');
  await beriSesiKelas(c, k, m);
  return c.redirect('/', 303);
}
