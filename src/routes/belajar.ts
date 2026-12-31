/**
 * Ruang belajar siswa dari pintu kelas (pemilik, 1 Jan 2027: „klo kelas 4 munculi soalnya husus kelas 4, sederhana bangat fiturnya“):
 * sesi sendiri di alamat kelas, soal hanya kelasnya, nilai tersimpan, dan gurunya melihat rekapnya.
 */
import { getCookie, setCookie } from 'hono/cookie';
import type { Ctx } from '../lib/session.ts';
import { html } from '../lib/html.ts';
import { hmac, timingSafeEqual } from '../lib/crypto.ts';
import { render } from '../lib/render.ts';
import { kelasAktif, kelasDari } from '../lib/arah.ts';
import { akunKelas, nomor, type Murid } from '../data/kelas.ts';
import type { Dok } from '../data/koleksi.ts';
import { paketSiswa, riwayatSiswa, semesterKini, NAMA_SEMESTER, type IndeksPaket } from '../data/soal.ts';
import { ikonMapel } from '../pages/soal.ts';

export const KUKI_SISWA = '__Host-yks';
const UMUR = 12 * 3600;
/** Nomor siswa tetap untuk penyimpanan hasil, berbentuk sama dengan id siswa data induk. */
export const idBelajar = (k: string, n: string) => `kls_${k.toUpperCase()}${nomor(n).padStart(20 - k.length, '0')}`;
const tanda = (c: Ctx, k: string, m: Murid, sampai: number) => hmac(`${c.env.SESSION_SECRET}:kelas-siswa`, `${k}|${m.n}|${m.s}|${sampai}`);

export async function beriSesiKelas(c: Ctx, k: string, m: Murid): Promise<void> {
  const sampai = Date.now() + UMUR * 1000;
  setCookie(c, KUKI_SISWA, `${sampai}.${nomor(m.n)}.${await tanda(c, k, m, sampai)}`, { path: '/', secure: true, httpOnly: true, sameSite: 'Lax', maxAge: UMUR });
}

/** Sesi berhenti bila kelas dimatikan, siswanya dihapus, atau passwordnya diganti guru. */
export async function sesiKelas(c: Ctx): Promise<Dok | null> {
  const k = kelasDari(new URL(c.req.url).host), [s, n, t] = (getCookie(c, KUKI_SISWA) ?? '').split('.'), sampai = Number(s);
  if (!k || !n || !t || !kelasAktif(k) || !c.env.SESSION_SECRET || !(sampai > Date.now())) return null;
  const m = (await akunKelas(c.env, c.get('store'), k)).siswa.find((x) => nomor(x.n) === n);
  if (!m || !timingSafeEqual(t, await tanda(c, k, m, sampai))) return null;
  return { id: idBelajar(k, m.n), judul: m.nama, unit: k.endsWith('mts') ? 'mts-al-huda' : 'mi-al-huda', d: { tingkat: k[0], rombel: '1', statusSiswa: 'aktif' } } as unknown as Dok;
}

const bintang = (v: number) => '⭐'.repeat(v >= 90 ? 3 : v >= 75 ? 2 : v >= 60 ? 1 : 0);

export async function ruangBelajar(c: Ctx, k: string, d: Dok): Promise<Response> {
  const [{ kelasku, kelas }, riwayat] = await Promise.all([paketSiswa(c.env, c.get('store'), d), riwayatSiswa(c.get('store'), d.id)]);
  riwayat.sort((a, b) => b.t - a.t);
  const hasil = new Map<string, { v: number; n: number }>();
  for (const r of riwayat) { const x = hasil.get(r.p); hasil.set(r.p, { v: Math.max(r.v, x?.v ?? 0), n: (x?.n ?? 0) + 1 }); }
  const kini = semesterKini(), lalu = kini === 'genap' ? 'ganjil' : 'genap';
  const sekarang = kelasku.filter((p) => p.semester === kini), berikut = sekarang.find((p) => !hasil.has(p.id)), ulang = kelasku.filter((p) => (hasil.get(p.id)?.v ?? 100) < 75);
  const rata = riwayat.length ? Math.round(riwayat.reduce((a, r) => a + r.v, 0) / riwayat.length) : 0;
  const kartu = (p: IndeksPaket) => { const x = hasil.get(p.id); return html`<a class="bs-kartu" href="/bank-soal/${p.id}"><span class="bs-ikon" aria-hidden="true">${ikonMapel(p.mapel)}</span><span class="bs-kartu-isi"><b>${p.mapel}</b><small>${p.judul}</small><small>${x ? `Nilai terbaik ${x.v} ${bintang(x.v)} · ${x.n}× dikerjakan` : '○ Belum dikerjakan'}</small></span></a>`; };
  const kisi = (l: IndeksPaket[]) => l.length ? html`<div class="bs-kisi">${l.map(kartu)}</div>` : html`<p class="sw-kosong">Soal sedang disiapkan.</p>`;
  return render(c, {
    path: '/', title: `${kelas || `Kelas ${k[0]}`} — Ruang Belajar`, desc: 'Ruang belajar siswa.', noindex: true, noAds: true, noStore: true, kelas: 'hal-siswa', css: ['siswa.css', 'soal.css'],
    body: html`<section class="sw-hero sw-hero-kecil"><div class="sw-hero-isi"><div><p class="kicker">Ruang Belajar Kelas ${k[0]} ${k.endsWith('mts') ? 'MTs' : 'MI'}</p><h1>Halo, ${d.judul}</h1>
      <p class="sw-kelas">${hasil.size} dari ${kelasku.length} latihan dikerjakan · rata-rata ${rata} · ${[...hasil.values()].reduce((a, x) => a + bintang(x.v).length, 0)} ⭐</p>
      <progress max="${kelasku.length || 1}" value="${hasil.size}"></progress></div>
      ${berikut ? html`<a class="tbl tbl-emas" href="/bank-soal/${berikut.id}">Lanjut: ${berikut.mapel} →</a>` : ''}</div></section>
    <div class="wadah sw-isi">
      ${ulang.length ? html`<section class="sw-kartu"><h2>Perlu diulang (nilai di bawah 75)</h2>${kisi(ulang)}</section>` : ''}
      <section class="sw-kartu"><h2>Semester ${NAMA_SEMESTER[kini]}</h2>${kisi(sekarang)}</section>
      <section class="sw-kartu"><details><summary>Semester ${NAMA_SEMESTER[lalu]}</summary>${kisi(kelasku.filter((p) => p.semester === lalu))}</details></section>
      ${riwayat.length ? html`<section class="sw-kartu"><h2>Riwayat nilai</h2><ul class="bs-riwayat">${riwayat.slice(0, 15).map((r) => html`<li>${new Date(r.t + 7 * 3600_000).toISOString().slice(0, 10)} · ${r.j}: <b>${r.v}</b></li>`)}</ul></section>` : ''}
      <form method="post" action="/"><button class="tbl tbl-garis" name="aksi" value="keluar-siswa">Keluar</button></form>
    </div>`,
  });
}
