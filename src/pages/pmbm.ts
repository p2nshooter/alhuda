/** Bagian PMBM: beranda, halaman PMBM, halaman lembaga (publik), dan meja panitia di portal. Semua isinya dari portal. */
import { html, raw, type Raw } from '../lib/html.ts';
import type { IxItem } from '../data/koleksi.ts';
import { TAHAP } from '../data/defs.ts';
import { bannerTampil, isiPola, JALUR, langkahDaftar, LATAR, masihPpdb, nomorWa, petugasAktif, petugasMelayani, pintuDaftar, statusTampil, tautWa, type AturPmbm, type Banner, type Petugas } from '../data/pmbm.ts';
import { hariIni, tanggal } from '../lib/text.ts';
import { icon } from './layout.ts';
import { namaUnit, type Ctx } from './konten.ts';

export interface IsiPmbm { atur: AturPmbm; ppdb: IxItem[]; banner: IxItem[]; petugas: IxItem[] }

const URUT = ['ra-al-huda', 'mi-al-huda', 'mts-al-huda'];
const peringkat = (u: string) => (URUT.indexOf(u) + 1 || 9);
const corak = (u: string) => (u.startsWith('ra-') ? 'ra' : u.startsWith('mts-') ? 'mts' : u.startsWith('mi-') ? 'mi' : 'lain');
const thn = (it: IxItem | undefined) => String(it?.x?.tahun ?? '');
const rentang = (it: IxItem) => `${tanggal(String(it.x?.buka ?? ''))} – ${tanggal(String(it.x?.tutup ?? ''))}`;

/** Gambar masjid & bintang untuk poster otomatis (lembaga yang belum memasang banner). */
const SILUET = raw('<svg viewBox="0 0 320 120" aria-hidden="true" preserveAspectRatio="xMidYMax slice"><g fill="currentColor"><path d="M160 14c-30 20-44 34-44 56h88c0-22-14-36-44-56Z"/><path d="M158 2h4v14h-4zM96 74h128v46H96z"/><path d="M58 52c-12 8-18 15-18 26h36c0-11-6-18-18-26ZM40 80h36v40H40zM262 52c-12 8-18 15-18 26h36c0-11-6-18-18-26ZM244 80h36v40h-36z"/><path d="M14 40l7-14 7 14v80H14zM292 40l7-14 7 14v80h-14zM0 104h320v16H0z"/></g></svg>');

export function posterOtomatis(nama: string, it: IxItem): Raw {
  return html`<span class="pm-poster pm-${corak(it.u)}"><span class="pm-poster-siluet">${SILUET}</span>
    <i>PMBM ${thn(it)}</i><b>${nama}</b>${it.x?.sasaran ? html`<em>${String(it.x.sasaran)}</em>` : ''}<small>${rentang(it)}</small></span>`;
}

export function tombolWa(p: Petugas, a: AturPmbm, lembaga: string, tahun: string, kecil = false): Raw {
  return html`<a class="tbl tbl-wa${kecil ? ' tbl-kecil' : ''}" href="${tautWa(p.wa, a, lembaga, tahun)}" target="_blank" rel="noopener">${icon('wa')}<span>Chat WhatsApp</span></a>`;
}

/** Deretan petugas: nama, tugas, jam layanan, tombol yang langsung membuka WhatsApp. */
export function daftarPetugas(x: Ctx, p: Petugas[], a: AturPmbm, lembaga: string, tahun: string): Raw {
  if (!p.length) return raw('');
  return html`<div class="pm-petugas">${p.map((o) => html`<div class="pm-orang"><span class="pm-orang-ikon" aria-hidden="true">${icon('wa')}</span>
    <div><strong>${o.nama}</strong><span>${o.tugas || namaUnit(x, o.unit)}</span><span class="pm-nomor">${o.nomor}</span>${o.jam ? html`<small>${o.jam}</small>` : ''}</div>${tombolWa(o, a, lembaga, tahun, true)}</div>`)}</div>`;
}

/** Banner utuh (tidak pernah terpotong) dengan nama lembaganya, digeser ke samping bila lebih dari satu. */
export function geserBanner(x: Ctx, b: Banner[], ke: (unit: string) => string): Raw {
  if (!b.length) return raw('');
  return html`<div class="pm-geser${b.length === 1 ? ' pm-satu' : ''}" role="group" aria-label="Banner penerimaan murid baru">${b.map((o) => html`<a class="pm-banner" href="${o.tautan || ke(o.unit)}">
    <span class="pm-banner-gbr"><img class="pm-kabur" src="${x.media(x.kecil(o.gambar))}" alt="" aria-hidden="true" loading="lazy" decoding="async"><img src="${x.media(o.gambar)}" alt="${o.judul}" loading="lazy" decoding="async"></span>
    <span class="pm-banner-ket"><b>${namaUnit(x, o.unit)}</b><strong>${o.judul}</strong>${o.ket ? html`<small>${o.ket}</small>` : ''}</span></a>`)}</div>`;
}

const LABEL = { buka: 'Pendaftaran dibuka', segera: 'Segera dibuka', tutup: 'Sedang ditutup' } as const;
export const lencanaPpdb = (it: IxItem, a: AturPmbm, kini = hariIni()): Raw => {
  const s = statusTampil(it.x, a, kini);
  return html`<b class="ppdb-status ppdb-${s}">${s === 'segera' ? `Dibuka ${tanggal(String(it.x?.buka))}` : LABEL[s]}</b>`;
};

/** Tombol yang membuka link pendaftaran di tab baru, dengan logo yang berdenyut (pemilik: „kasih aja logo hidup“). */
export const tombolLuar = (ke: string, a: AturPmbm, kecil = false): Raw => html`<a class="tbl tbl-emas tbl-hidup${kecil ? ' tbl-kecil' : ''}" href="${ke}" target="_blank" rel="noopener"><span class="hidup-logo" aria-hidden="true"><img src="/assets/logo-192.webp" width="22" height="28" alt=""></span><span>${a.labelTautan}</span></a>`;

/** Kartu madrasah: banner atau poster di atas, keterangan, lalu dua tombol jelas (daftar dan WhatsApp). */
export function kartuMadrasah(x: Ctx, it: IxItem, i: IsiPmbm, kini = hariIni()): Raw {
  const nama = namaUnit(x, it.u);
  const gbr = it.g || bannerTampil(i.banner, 'lembaga', it.u, kini)[0]?.gambar;
  const p = petugasAktif(i.petugas, it.u, kini)[0];
  const pintu = pintuDaftar(it.x, i.atur, kini);
  return html`<article class="pm-kartu muncul"><a class="pm-kartu-gbr" href="/ppdb/${it.sl}" tabindex="-1" aria-hidden="true">${gbr ? html`<img class="pm-kabur" src="${x.media(x.kecil(gbr))}" alt="" loading="lazy"><img src="${x.media(x.kecil(gbr))}" alt="" loading="lazy" decoding="async">` : posterOtomatis(nama, it)}</a>
    <div class="pm-kartu-isi">${lencanaPpdb(it, i.atur, kini)}<h3><a href="/ppdb/${it.sl}">${it.j}</a></h3>
      ${it.x?.sasaran ? html`<p>${String(it.x.sasaran)}</p>` : ''}<p class="pm-tgl">${icon('bulan')}<span>${rentang(it)}</span></p>
      <div class="pm-aksi">${pintu?.luar ? tombolLuar(pintu.luar, i.atur, true) : html`<a class="tbl tbl-emas tbl-kecil" href="/ppdb/${it.sl}${pintu ? '#daftar' : ''}">${pintu ? 'Daftar online' : 'Lihat persyaratan'}</a>`}${p ? tombolWa(p, i.atur, nama, thn(it), true) : ''}</div>${pintu?.luar ? html`<p class="pm-syarat"><a href="/ppdb/${it.sl}">Lihat persyaratan</a></p>` : ''}</div></article>`;
}

/** Bagian PMBM di beranda. */
export function pmbmBeranda(x: Ctx, i: IsiPmbm, kini = hariIni()): Raw {
  const g = i.ppdb.filter((it) => masihPpdb(it.x, kini)).sort((a, b) => peringkat(a.u) - peringkat(b.u));
  if (!i.atur.tampil || !g.length) return raw('');
  const st = g.map((it) => statusTampil(it.x, i.atur, kini));
  const luar = [...new Set(g.map((it) => pintuDaftar(it.x, i.atur, kini)?.luar ?? ''))];
  const buka = st.includes('buka'), segera = st.includes('segera');
  const mulai = g.filter((_, n) => st[n] === 'segera').map((it) => String(it.x?.buka)).sort()[0] ?? '';
  const tutup = g.filter((_, n) => st[n] === 'buka').map((it) => String(it.x?.tutup)).sort()[0] ?? '';
  const a = i.atur;
  const v = { tanggal: mulai ? tanggal(mulai) : '', tahun: thn(g[0]) };
  const ke = (u: string) => { const it = g.find((y) => y.u === u); return it ? `/ppdb/${it.sl}` : '/ppdb'; };
  return html`<section class="pm pm-latar-${a.latar}" id="pmbm"><div class="pm-pola" aria-hidden="true"></div><div class="wadah pm-isi">
  <header class="pm-kepala muncul">${a.arab ? html`<p class="pm-arab" lang="ar" dir="rtl">${a.arab}</p>` : ''}<h2>${a.judul}</h2><p class="pm-tahun">Tahun Pelajaran ${v.tahun}</p>${a.moto ? html`<p class="pm-moto">${a.moto}</p>` : ''}
    <p class="pm-sapa">${isiPola(buka ? a.sapaBuka : segera ? a.sapaBelum : a.sapaTutup, v)}</p>
    ${buka && tutup || mulai ? html`<p class="pm-mundur" data-mundur-sampai="${buka ? `${tutup}T23:59:59` : `${mulai}T00:00:00`}+07:00"><span>${buka ? 'Ditutup dalam' : 'Dibuka dalam'}</span> <b data-mundur-teks>…</b></p>` : ''}
    ${luar.length === 1 && luar[0] ? html`<p class="pm-aksi pm-tengah">${tombolLuar(luar[0], a)}<a class="tbl tbl-garis" href="/ppdb">Informasi lengkap</a></p>` : html`<p class="pm-aksi pm-tengah"><a class="tbl tbl-emas" href="/ppdb">${buka ? 'Daftar sekarang' : 'Informasi lengkap'}</a>${a.jalur === 'situs' ? html`<a class="tbl tbl-garis" href="/ppdb/cek">Cek status pendaftaran</a>` : ''}</p>`}</header>
  ${geserBanner(x, bannerTampil(i.banner, 'beranda', undefined, kini), ke)}
  <div class="pm-kisi">${g.map((it) => kartuMadrasah(x, it, i, kini))}</div>
  ${langkahDaftar(a).length ? html`<ol class="pm-langkah">${langkahDaftar(a).map((t) => html`<li>${t}</li>`)}</ol>` : ''}
  ${petugasAktif(i.petugas, undefined, kini).length ? html`<div class="pm-hubungi"><h3>Tanya petugas kami</h3>${daftarPetugas(x, petugasAktif(i.petugas, undefined, kini), a, 'Al-Huda', v.tahun)}</div>` : ''}
</div></section>`;
}

/** Bagian PMBM di halaman lembaga dan alamat lembaganya sendiri: banner, kartu pendaftaran, petugas. */
export function pmbmLembaga(x: Ctx, unit: string, i: IsiPmbm, kini = hariIni()): Raw {
  const g = i.ppdb.filter((it) => it.u === unit && masihPpdb(it.x, kini));
  const b = bannerTampil(i.banner, 'lembaga', unit, kini);
  if (!g.length && !b.length) return raw('');
  const nama = namaUnit(x, unit);
  return html`<section class="pm pm-latar-${i.atur.latar}" id="pmbm"><div class="pm-pola" aria-hidden="true"></div><div class="wadah pm-isi">
  <header class="pm-kepala"><h2>PMBM ${nama}</h2>${g[0] ? html`<p class="pm-tahun">Tahun Pelajaran ${thn(g[0])}</p>` : ''}</header>
  ${geserBanner(x, b, () => (g[0] ? `/ppdb/${g[0].sl}` : '/ppdb'))}
  ${g.length ? html`<div class="pm-kisi">${g.map((it) => kartuMadrasah(x, it, { ...i, banner: [] }, kini))}</div>` : ''}
  ${daftarPetugas(x, petugasAktif(i.petugas, unit, kini), i.atur, nama, thn(g[0]))}
</div></section>`;
}

/* ── meja panitia (portal) ───────────────────────────────────────────────── */

export function mejaPmbm(o: { x: Ctx; isi: IsiPmbm; pendaftar: IxItem[]; bolehAtur: boolean; surel: number; situs: string }): Raw {
  const kini = hariIni();
  const { x, isi } = o;
  const units = [...new Set([...isi.ppdb.map((it) => it.u), ...o.pendaftar.map((it) => it.u)])].sort((a, b) => peringkat(a) - peringkat(b));
  const jml = (u: string, t?: string) => o.pendaftar.filter((it) => it.u === u && (!t || (it.x?.tahap ?? 'baru') === t)).length;
  const kelola = (kol: string, judul: string, items: IxItem[], ket: (it: IxItem) => string, nyala: (it: IxItem) => boolean) => html`<div class="p-kartu"><div class="pmp-judul"><h2>${judul}</h2><a class="tbl tbl-emas tbl-kecil" href="/portal/k/${kol}/baru">+ Tambah</a></div>
    ${items.length ? html`<ul class="pmp-daftar">${items.map((it) => html`<li><a href="/portal/k/${kol}/${it.id}">${it.g ? html`<img src="${x.media(x.kecil(it.g))}" alt="" loading="lazy">` : html`<span class="p-inisial" aria-hidden="true">${it.j.charAt(0)}</span>`}<span><strong>${it.j}</strong><small>${namaUnit(x, it.u)} · ${ket(it)}</small></span><b class="p-status p-status-${nyala(it) ? 'tayang' : 'arsip'}">${nyala(it) ? 'Aktif' : 'Tidak aktif'}</b></a></li>`)}</ul>` : html`<p class="p-kecil">Belum ada. Tekan Tambah untuk mengisi.</p>`}</div>`;
  const statusTeks = { buka: 'sedang dibuka', segera: 'segera dibuka', tutup: 'ditutup' } as const;
  return html`
  <div class="p-kisi-angka">${units.map((u) => html`<a class="p-angka" href="/portal/k/pendaftar?unit=${u}"><strong>${jml(u)}</strong><span>Pendaftar ${namaUnit(x, u)}${jml(u, 'baru') ? html` <small>(${jml(u, 'baru')} baru)</small>` : ''}</span></a>`)}
    <a class="p-angka" href="/portal/surel?kotak=pmbm"><strong>${o.surel}</strong><span>Email belum dibaca</span></a></div>
  <div class="p-kartu"><div class="pmp-judul"><h2>Pendaftar terbaru</h2><span><a class="tbl tbl-emas tbl-kecil" href="/portal/k/pendaftar/baru">+ Tambah</a> <a class="tbl tbl-garis tbl-kecil" href="/portal/k/pendaftar">Semua</a></span></div>
    ${o.pendaftar.length ? html`<div class="p-tabel"><table><thead><tr><th>Calon murid</th><th>Lembaga</th><th>Tahap</th><th>Orang tua</th></tr></thead><tbody>${o.pendaftar.slice(0, 20).map((it) => {
      const wa = nomorWa(String(it.x?.telepon ?? ''));
      return html`<tr><td><a href="/portal/k/pendaftar/${it.id}"><strong>${it.j}</strong></a><br><small>No. ${it.id.slice(-8)} · ${tanggal(it.t)}${it.x?.kelas ? ` · ${String(it.x.kelas)}` : ''}</small></td><td>${namaUnit(x, it.u)}</td><td><span class="p-status p-tahap-${String(it.x?.tahap ?? 'baru')}">${TAHAP.find(([k]) => k === (it.x?.tahap ?? 'baru'))?.[1] ?? ''}</span></td><td>${wa ? html`<a class="tbl tbl-garis tbl-kecil" href="https://wa.me/${wa}?text=${encodeURIComponent(`Assalamu’alaikum Bapak/Ibu, kami panitia PMBM ${namaUnit(x, it.u)} mengenai pendaftaran ananda ${it.j} (nomor ${it.id.slice(-8)}).`)}" target="_blank" rel="noopener">WhatsApp</a>` : '—'}</td></tr>`;
    })}</tbody></table></div>` : html`<p class="p-kecil">Belum ada pendaftar.</p>`}</div>
  ${o.bolehAtur ? formJalur(isi.atur) : ''}
  ${kelola('ppdb', 'Jadwal dan persyaratan', isi.ppdb, (it) => `${statusTeks[statusTampil(it.x, isi.atur, kini)]}, ${rentang(it)}`, (it) => it.s === 'tayang' && statusTampil(it.x, isi.atur, kini) === 'buka')}
  ${kelola('banner', 'Banner', isi.banner, (it) => ({ beranda: 'beranda', lembaga: 'halaman lembaga' } as Record<string, string>)[String(it.x?.tempat)] ?? 'beranda dan halaman lembaga', (it) => it.s === 'tayang' && [...bannerTampil([it], 'beranda', undefined, kini), ...bannerTampil([it], 'lembaga', undefined, kini)].length > 0)}
  ${kelola('petugas', 'Petugas WhatsApp', isi.petugas, (it) => `${String(it.x?.wa ?? '')}, ${it.x?.aktif === 'otomatis' ? 'otomatis' : 'manual'}`, (it) => it.s === 'tayang' && petugasMelayani(it.x, kini))}
  ${o.bolehAtur ? formAtur(isi.atur) : ''}
  <p class="p-kecil">Halaman untuk orang tua: <a href="${o.situs}/ppdb" target="_blank" rel="noopener">${o.situs.replace('https://', '')}/ppdb</a></p>`;
}

/** Link pendaftaran: dipisah dari tulisan supaya mudah ditemukan dan tidak saling menimpa. */
function formJalur(a: AturPmbm): Raw {
  return html`<form method="post" action="/portal/pmbm/jalur" class="p-form p-kartu" id="jalur" data-form-jaga><h2>Tombol Daftar</h2>
    <label class="p-bidang"><span>Pendaftaran lewat</span><select name="jalur">${JALUR.map(([k, l]) => html`<option value="${k}"${raw(k === a.jalur ? ' selected' : '')}>${l}</option>`)}</select></label>
    <label class="p-bidang"><span>Link pendaftaran</span><input type="url" name="tautan" value="${a.tautan}" maxlength="300" placeholder="https://forms.gle/…"><small>Dipakai semua madrasah. Lembaga yang punya link sendiri mengisinya di Jadwal dan persyaratan.</small></label>
    <label class="p-bidang"><span>Tulisan di tombol</span><input type="text" name="labelTautan" value="${a.labelTautan}" maxlength="40"></label>
    <label class="p-bidang"><span>Langkah pendaftaran lewat link</span><textarea name="langkahLuar" rows="4" maxlength="600">${a.langkahLuar.join('\n')}</textarea><small>Satu langkah per baris.</small></label>
    <div class="p-form-kaki"><button class="tbl tbl-emas" type="submit">Simpan tombol Daftar</button></div></form>`;
}

function formAtur(a: AturPmbm): Raw {
  const t = (l: string, k: keyof AturPmbm, baris = 0, ket = '') => html`<label class="p-bidang"><span>${l}</span>${baris ? html`<textarea name="${k}" rows="${baris}" maxlength="600">${Array.isArray(a[k]) ? (a[k] as string[]).join('\n') : String(a[k])}</textarea>` : html`<input type="text" name="${k}" value="${String(a[k])}" maxlength="120">`}${ket ? html`<small>${ket}</small>` : ''}</label>`;
  return html`<form method="post" action="/portal/pmbm" class="p-form p-kartu" data-form-jaga><h2>Tulisan dan latar di beranda</h2>
    <label class="p-centang"><input type="checkbox" name="tampil" value="1"${raw(a.tampil ? ' checked' : '')}><span>Tampilkan bagian PMBM di beranda</span></label>
    <label class="p-bidang"><span>Latar</span><select name="latar">${LATAR.map(([k, l]) => html`<option value="${k}"${raw(k === a.latar ? ' selected' : '')}>${l}</option>`)}</select></label>
    ${t('Judul', 'judul')}${t('Sapaan Arab', 'arab')}${t('Moto', 'moto')}
    ${t('Sapaan sebelum dibuka', 'sapaBelum', 4, 'Tulis {tanggal} untuk tanggal buka.')}${t('Sapaan selama dibuka', 'sapaBuka', 4)}${t('Sapaan saat ditutup', 'sapaTutup', 3)}
    ${t('Langkah pendaftaran lewat formulir situs', 'langkah', 5, 'Satu langkah per baris.')}${t('Pesan pembuka WhatsApp', 'pesanWa', 3, 'Tulis {lembaga} dan {tahun} untuk mengisi otomatis.')}
    <div class="p-form-kaki"><button class="tbl tbl-emas" type="submit">Simpan tulisan</button></div></form>`;
}
