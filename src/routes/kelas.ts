/**
 * Pintu kelas (pemilik, 31 Des 2026): 4mi.yapida.sch.id dst. langsung halaman masuk. Siswa: NISN + password; guru: PIN
 * 6 angka (wali kelas, atau guru mata pelajaran dengan PIN-nya sendiri). Sesudah masuk, isinya aplikasi kelas:
 * guru di /kelas (kelas-guru.ts), siswa di /belajar (kelas-siswa.ts).
 */
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { Ctx } from '../lib/session.ts';
import { asalSama } from '../lib/session.ts';
import { html, type Raw } from '../lib/html.ts';
import { limit } from '../lib/ratelimit.ts';
import { hmac, timingSafeEqual } from '../lib/crypto.ts';
import { kelasAktif } from '../lib/arah.ts';
import { alamatLembaga } from '../lib/host.ts';
import { getUnit } from '../data/site.ts';
import { akunKelas, nomor, pinGuru, rata, type AkunKelas, type GuruMapel } from '../data/kelas.ts';
import { labelKelas, unitKelas } from '../data/ruang-kelas.ts';
import { ik, pintuMasuk } from '../pages/aplikasi-kelas.ts';
import { beriSesiKelas, KUKI_SISWA, sesiKelas } from './belajar.ts';

const KUKI = '__Host-ykg', UMUR = 8 * 3600;
/** Nomor wali kelas di tiket; guru mata pelajaran memakai id-nya. */
export const WALI = 'wali';

// Tiket sesi guru ikut ditandatangani bersama PIN: begitu PIN diganti, tiket lama tidak berlaku.
const tiket = async (c: Ctx, k: string, siapa: string, pin: string, sampai: number) => `${sampai}.${siapa}.${await hmac(`${c.env.SESSION_SECRET}:kelas-guru`, `${k}|${siapa}|${sampai}|${pin}`)}`;
export const beriTiket = async (c: Ctx, k: string, siapa: string, pin: string) =>
  setCookie(c, KUKI, await tiket(c, k, siapa, pin, Date.now() + UMUR * 1000), { path: '/', secure: true, httpOnly: true, sameSite: 'Lax', maxAge: UMUR });

export interface SesiGuru { a: AkunKelas; guru: GuruMapel | null; namaWali: string; awal: boolean }
/** Guru yang sedang masuk di kelas ini; `guru` kosong berarti wali kelas, `awal` berarti masih memakai PIN awal. */
export async function sesiGuru(c: Ctx, k: string): Promise<SesiGuru | null> {
  const t = getCookie(c, KUKI) ?? '', [s, siapa] = t.split('.'), sampai = Number(s);
  if (!siapa || !c.env.SESSION_SECRET || !kelasAktif(k) || !(sampai > Date.now())) return null;
  const store = c.get('store'), a = await akunKelas(c.env, store, k), w = await pinGuru(c.env, store, k, a);
  const guru = siapa === WALI ? null : a.guru?.find((g) => g.id === siapa) ?? null, pin = siapa === WALI ? w.pin : guru?.pin ?? '';
  return pin && timingSafeEqual(t, await tiket(c, k, siapa, pin, sampai)) ? { a, guru, namaWali: w.nama, awal: siapa === WALI && w.awal } : null;
}

async function pintu(c: Ctx, k: string, guru: boolean, galat = '', status: 200 | 400 | 429 = 200): Promise<Response> {
  const u = await getUnit(c.get('store'), unitKelas(k)).catch(() => null), buka = kelasAktif(k);
  const isi: Raw = !buka ? html`<p class="kabar kabar-info">${ik('kunci')}<span>Madrasah akan membuka pintu kelas ini saat kelasnya siap dipakai.</span></p>` : html`
  <nav class="pintu-tab" aria-label="Masuk sebagai"><a href="/"${guru ? '' : html` aria-current="page"`}>${ik('siswa')}Siswa</a><a href="/?sebagai=guru"${guru ? html` aria-current="page"` : ''}>${ik('guru')}Guru</a></nav>
  ${galat ? html`<p class="kabar kabar-galat" role="alert">${ik('awas')}<span>${galat}</span></p>` : ''}
  <form method="post" action="/" class="form" autocomplete="off"><input type="hidden" name="sebagai" value="${guru ? 'guru' : 'siswa'}">
    ${guru ? html`<label class="medan"><span>PIN guru</span><input class="pin" name="pin" type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" placeholder="••••••" aria-describedby="ket-pin" required autofocus><small id="ket-pin">6 angka. Wali kelas dan guru mata pelajaran memakai PIN masing-masing.</small></label>`
    : html`<label class="medan"><span>NISN</span><input name="nisn" inputmode="numeric" maxlength="20" required autofocus></label>
    <label class="medan"><span>Password</span><input name="sandi" type="password" maxlength="20" required><small>Lupa password? Tanyakan kepada wali kelasmu.</small></label>`}
    <button class="tbl">Masuk</button></form>`;
  return c.html(pintuMasuk({
    k, label: labelKelas(k), lembaga: u?.nama ?? 'Yayasan Al-Huda Yapida', situs: alamatLembaga(unitKelas(k), c.env.CANONICAL_HOST?.trim() ?? ''), isi,
    panduan: buka ? `${c.env.CANONICAL_HOST?.trim() ? `https://${c.env.CANONICAL_HOST.trim()}` : ''}/panduan-kelas${guru ? '' : '/siswa'}` : undefined,
    judul: !buka ? 'Kelas ini belum dibuka' : guru ? 'Masuk sebagai guru' : 'Assalamu’alaikum', ket: !buka ? '' : guru ? 'Kelola siswa, absensi, nilai, dan rapor kelas.' : 'Masuk untuk melihat tugas, materi, dan nilaimu.',
  }), status, { 'cache-control': 'no-store' });
}

export async function halamanKelas(c: Ctx, k: string): Promise<Response> {
  const store = c.get('store');
  if (c.req.method !== 'POST') {
    if (!kelasAktif(k)) return pintu(c, k, false);
    const guru = c.req.query('sebagai') === 'guru';
    if (!guru && (await sesiKelas(c))) return c.redirect('/belajar', 303);
    if (await sesiGuru(c, k)) return c.redirect('/kelas', 303);
    return pintu(c, k, guru);
  }
  if (!asalSama(c)) return c.text('Asal permintaan tidak sah.', 403);
  const f = await c.req.parseBody(), guru = f.sebagai === 'guru';
  if (f.aksi === 'keluar-siswa') { deleteCookie(c, KUKI_SISWA, { path: '/', secure: true }); return c.redirect('/', 303); }
  if (f.aksi === 'keluar-guru') { deleteCookie(c, KUKI, { path: '/', secure: true }); return c.redirect('/?sebagai=guru', 303); }
  if (!kelasAktif(k)) return pintu(c, k, false);
  const gagal = (pesan: string, status: 400 | 429 = 400) => pintu(c, k, guru, pesan, status);
  const ip = c.req.header('cf-connecting-ip') ?? 'lokal';

  if (guru) {
    // PIN 6 angka mudah dicoba-coba: dibatasi per jaringan dan per kelas per hari.
    if (!(await limit(c.env, `kelas-guru:${k}:${ip}`, 5, 900)) || !(await limit(c.env, `kelas-guru:${k}`, 60, 86_400))) return gagal('Terlalu banyak percobaan. Coba lagi nanti.', 429);
    const a = await akunKelas(c.env, store, k), w = await pinGuru(c.env, store, k, a), isi = String(f.pin ?? '');
    const cocok = [{ id: WALI, pin: w.pin }, ...(a.guru ?? [])].filter((x) => /^\d{6}$/.test(x.pin) && timingSafeEqual(isi, x.pin))[0];
    if (!cocok || !c.env.SESSION_SECRET) return gagal('PIN salah.');
    await beriTiket(c, k, cocok.id, cocok.pin);
    return c.redirect('/kelas', 303);
  }

  if (!(await limit(c.env, `kelas-siswa:${ip}`, 120, 900))) return gagal('Terlalu banyak percobaan. Coba lagi 15 menit lagi.', 429);
  const n = nomor(String(f.nisn ?? '')), sandi = rata(String(f.sandi ?? ''));
  const m = (await akunKelas(c.env, store, k)).siswa.find((x) => n !== '' && sandi !== '' && nomor(x.n) === n && timingSafeEqual(rata(x.s), sandi));
  if (!m) return gagal('NISN atau password salah.');
  await beriSesiKelas(c, k, m);
  return c.redirect('/belajar', 303);
}
