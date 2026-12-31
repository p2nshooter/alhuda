/** Masuk Guru: /guru (nomor + tanggal lahir) → buat PIN → portal. Daftar siap-login untuk admin di /portal/guru/login. */
import { Hono } from 'hono';
import type { Ctx, HonoEnv } from '../lib/session.ts';
import { asalSama, startSession } from '../lib/session.ts';
import { b64url, fromB64url, hmac, timingSafeEqual } from '../lib/crypto.ts';
import { html, type Raw } from '../lib/html.ts';
import { limit } from '../lib/ratelimit.ts';
import { bacaTantangan, dariPosisi, papanPin, pasangTantangan } from '../lib/pinpad.ts';
import { render } from '../lib/render.ts';
import { PERAN, lingkupSemua, pinLemah, tingkat } from '../data/users.ts';
import { listUnits } from '../data/site.ts';
import { ambil, type Dok } from '../data/koleksi.ts';
import { semuaIndeks } from '../data/kesiswaan.ts';
import { akunGuru, bolehLoginGuru, buatAkunGuru, kodeGuru, nomorMasukGuru, periksaMasukGuru } from '../data/gtk.ts';
import { catat, jaga, pepper, rahasia, tampil, tolak } from './portal.ts';

export const guruMasuk = new Hono<HonoEnv>();
const ipDari = (c: Ctx) => c.req.header('cf-connecting-ip') ?? 'lokal';

const kerangka = (isi: Raw) => html`<section class="sw-masuk"><div class="sw-masuk-kartu">
  <img class="sw-masuk-logo" src="/assets/logo-192.webp" width="64" height="81" alt="">${isi}</div></section>`;
const hal = (c: Ctx, isi: Raw, status: 200 | 400 | 429 = 200, js: string[] = []) => render(c, { path: '/guru', title: 'Masuk Guru — Yayasan Al-Huda Yapida', desc: 'Masuk portal guru dengan NUPTK, NIP, PegID, NPK, atau kode guru dan tanggal lahir.', body: kerangka(isi), noindex: true, noAds: true, noStore: true, kelas: 'hal-siswa', css: ['siswa.css', 'portal.css'], js }, status);

const formMasuk = (o: { galat?: string; nomor?: string } = {}) => html`<h1>Masuk Guru</h1>
  <p class="sw-lead">Pertama kali masuk, tulis <b>NUPTK</b>, NIP, PegID, NPK, atau kode guru, dan <b>tanggal lahir</b>. Setelah itu cukup dengan PIN.</p>
  ${o.galat ? html`<p class="sw-kilat sw-galat" role="alert">${o.galat}</p>` : ''}
  <form method="post" action="/guru/masuk" class="sw-form" autocomplete="off">
    <label><span>NUPTK / NIP / PegID / NPK / kode guru</span><input name="nomor" autocomplete="username" autocapitalize="characters" maxlength="24" required value="${o.nomor ?? ''}"></label>
    <label><span>Tanggal lahir</span><input name="lahir" type="password" autocomplete="off" maxlength="40" required placeholder="mis. 17/08/1985"><small>Boleh ditulis 17/08/1985, 170885, atau 17 Agustus 1985.</small></label>
    <button class="tbl tbl-emas" type="submit">Lanjut</button>
  </form>
  <p class="sw-kecil">Sudah punya PIN? <a href="/masuk">Masuk dengan PIN</a>. Belum bisa? Minta admin lembaga melengkapi data guru di portal.</p>`;

const token = async (c: Ctx, sdm: string) => { const b = b64url(new TextEncoder().encode(JSON.stringify({ s: sdm, x: Date.now() + 10 * 60_000 }))); return `${b}.${await hmac(`${rahasia(c)}:guru-pin`, b)}`; };
async function bacaToken(c: Ctx, t: string): Promise<string | null> {
  const [b, m] = t.split('.');
  if (!b || !m || !timingSafeEqual(await hmac(`${rahasia(c)}:guru-pin`, b), m)) return null;
  try { const o = JSON.parse(new TextDecoder().decode(fromB64url(b))) as { s: string; x: number }; return o.x > Date.now() ? o.s : null; } catch { return null; }
}
async function halamanPin(c: Ctx, d: Dok, galat?: string) {
  const perm = await pasangTantangan(c, rahasia(c));
  const res = await hal(c, html`<h1>Buat PIN</h1><p class="sw-lead">Assalamu’alaikum, <b>${d.judul}</b>. Pilih PIN 5 angka untuk masuk berikutnya.</p>${galat ? html`<p class="sw-kilat sw-galat" role="alert">${galat}</p>` : ''}
    <form method="post" action="/guru/pin" class="gm-pin" data-pin-form><input type="hidden" name="t" value="${await token(c, d.id)}">${papanPin(perm, { mode: 'buat', judul: 'PIN baru', ket: 'Ketuk 5 angka, lalu ulangi.' })}</form>
    <p class="sw-kecil">Hindari angka yang sama semua atau berurutan.</p>`, galat ? 400 : 200, ['portal.js']);
  c.res.headers.forEach((v, k) => { if (k === 'set-cookie') res.headers.append(k, v); });
  return res;
}

guruMasuk.get('/guru', (c) => hal(c, formMasuk()));

guruMasuk.post('/guru/masuk', async (c) => {
  if (!asalSama(c)) return c.text('Asal permintaan tidak sah.', 403);
  const f = await c.req.parseBody();
  const nomor = String(f.nomor ?? '').trim().slice(0, 24), lahir = String(f.lahir ?? '').slice(0, 40);
  if (!(await limit(c.env, `guru-masuk:${ipDari(c)}`, 30, 900))) return hal(c, formMasuk({ galat: 'Terlalu banyak percobaan dari jaringan ini. Coba lagi 15 menit lagi.', nomor }), 429);
  if (nomor.length < 5 || !lahir.trim()) return hal(c, formMasuk({ galat: 'Isi nomor dan tanggal lahir.', nomor }), 400);
  const store = c.get('store');
  const h = await periksaMasukGuru(store, nomor, lahir, async (k) => (await semuaIndeks(store, 'sdm')).find((it) => kodeGuru(it.id) === k)?.id);
  if (!h.ok) return hal(c, formMasuk({ galat: h.pesan, nomor }), 400);
  const ada = await akunGuru(store, h.d.id);
  if (ada) return ada.aktif ? c.redirect(`/masuk?akun=${ada.id}`) : hal(c, formMasuk({ galat: 'Akun ini dinonaktifkan. Hubungi admin lembaga.', nomor }), 400);
  return halamanPin(c, h.d);
});

guruMasuk.post('/guru/pin', async (c) => {
  if (!asalSama(c)) return c.text('Asal permintaan tidak sah.', 403);
  const f = await c.req.parseBody();
  const store = c.get('store');
  const sdm = await bacaToken(c, String(f.t ?? ''));
  const d = sdm ? await ambil(store, 'sdm', sdm) : null;
  if (!bolehLoginGuru(d)) return hal(c, formMasuk({ galat: 'Waktunya habis. Isi nomor dan tanggal lahir sekali lagi.' }), 400);
  const perm = await bacaTantangan(c, rahasia(c));
  const pin = perm ? dariPosisi(perm, String(f.k ?? '')) : null, pin2 = perm ? dariPosisi(perm, String(f.k2 ?? '')) : null;
  if (!pin || pin !== pin2) return halamanPin(c, d, 'Kedua PIN tidak sama. Ulangi.');
  if (pinLemah(pin)) return halamanPin(c, d, 'PIN terlalu mudah ditebak. Pilih angka lain.');
  const u = await buatAkunGuru(store, d, (await listUnits(store, true)).find((x) => x.slug === d.unit)?.singkat ?? d.unit, pin, await pepper(c));
  if (!u) return c.redirect('/masuk');
  await startSession(c, u);
  c.set('user', u);
  await catat(c, 'guru.aktif', `${u.nama} mengaktifkan akun guru`);
  return c.redirect('/portal');
});

/* ── daftar siap login (admin lembaga ke atas) ───────────────────────────── */

guruMasuk.use('/portal/guru/login', async (c, next) => (c.get('user') ? next() : jaga(c, next)));
guruMasuk.get('/portal/guru/login', async (c) => {
  const u = c.get('user')!;
  if (tingkat(u) < PERAN.lembaga.tingkat) return tolak(c);
  const store = c.get('store');
  const units = await listUnits(store, true);
  const pilih = c.req.query('unit') ?? '';
  const semua = (await semuaIndeks(store, 'sdm', lingkupSemua(u) ? undefined : u.units)).filter((it) => it.u !== 'yayasan' && it.s !== 'arsip' && (!pilih || it.u === pilih));
  const tampilkan = semua.slice(0, 200);
  const baris: { d: Dok; akun: Awaited<ReturnType<typeof akunGuru>> }[] = [];
  for (let i = 0; i < tampilkan.length; i += 25) baris.push(...(await Promise.all(tampilkan.slice(i, i + 25).map(async (it) => { const [d, akun] = await Promise.all([ambil(store, 'sdm', it.id), akunGuru(store, it.id)]); return d ? { d, akun } : null; }))).filter((x): x is { d: Dok; akun: Awaited<ReturnType<typeof akunGuru>> } => x !== null));
  const keadaan = (b: (typeof baris)[number]) => (b.akun ? (b.akun.aktif ? 'punya' : 'mati') : b.d.d.tanggalLahir ? 'siap' : 'kurang');
  const n = (k: string) => baris.filter((b) => keadaan(b) === k).length;
  const TEKS: Record<string, [string, string]> = { punya: ['Sudah punya PIN', 'tayang'], siap: ['Siap login', 'tinjau'], kurang: ['Tanggal lahir belum diisi', 'arsip'], mati: ['Akun dinonaktifkan', 'arsip'] };
  const adaUnit = units.filter((x) => lingkupSemua(u) || u.units.includes(x.slug));
  return tampil(c, { judul: 'Login guru', aktif: '/portal/guru/login', aksi: html`<a class="tbl tbl-emas tbl-kecil" href="/portal/guru/impor">Unggah data guru</a><a class="tbl tbl-garis tbl-kecil" href="/portal/k/sdm/baru">Isi manual</a>`, body: html`
    <div class="p-kisi-angka"><div class="p-angka"><strong>${n('punya')}</strong><span>Sudah punya PIN</span></div><div class="p-angka"><strong>${n('siap')}</strong><span>Siap login</span></div><div class="p-angka"><strong>${n('kurang')}</strong><span>Belum ada tanggal lahir</span></div></div>
    <div class="p-kartu"><h2>Cara guru masuk</h2><p>Buka <b>${new URL(c.req.url).host}/guru</b>, tulis nomor yang tertera di bawah namanya dan tanggal lahir, lalu pilih PIN sendiri. Data dari Excel dan yang diisi manual sama-sama bisa dipakai.</p>
      ${adaUnit.length > 1 ? html`<form method="get" class="p-saring"><select name="unit" data-kirim-otomatis aria-label="Lembaga"><option value="">Semua lembaga</option>${adaUnit.map((x) => (x.slug === pilih ? html`<option value="${x.slug}" selected>${x.singkat}</option>` : html`<option value="${x.slug}">${x.singkat}</option>`))}</select></form>` : ''}</div>
    ${baris.length ? html`<div class="p-tabel"><table><thead><tr><th>Guru</th><th>Lembaga</th><th>Keadaan</th></tr></thead><tbody>${baris.map((b) => { const m = nomorMasukGuru(b.d), [t, k] = TEKS[keadaan(b)]!; return html`<tr><td><a href="/portal/k/sdm/${b.d.id}"><strong>${b.d.judul}</strong></a><br><small>${m.jenis}: <b>${m.nomor}</b></small></td><td>${units.find((x) => x.slug === b.d.unit)?.singkat ?? b.d.unit}</td><td><span class="p-status p-status-${k}">${t}</span></td></tr>`; })}</tbody></table></div>${semua.length > tampilkan.length ? html`<p class="p-kecil">Menampilkan 200 dari ${semua.length} guru. Pilih lembaga untuk melihat sisanya.</p>` : ''}` : html`<div class="p-kosong"><p>Belum ada data guru.</p></div>`}
    <p class="p-kecil">Lupa PIN? Admin mengatur ulang di <a href="/portal/pengguna">Akun &amp; PIN</a>. Akun guru hanya menulis draf yang ditinjau admin lembaga. Bila data guru diarsipkan atau dihapus, akunnya langsung tidak bisa dipakai.</p>` });
});
