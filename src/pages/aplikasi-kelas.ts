/**
 * Kerangka aplikasi kelas: menu, bilah atas, bilah bawah ponsel, pintu masuk, dan bagian tampilan yang dipakai bersama
 * (kartu, ubin angka, grafik). Berdiri sendiri, tanpa kepala, menu, dan kaki situs yayasan.
 */
import { esc, html, raw, type Raw } from '../lib/html.ts';
import { ASSET_V } from './layout.ts';

/* ── ikon garis 24×24 ───────────────────────────────────────────────────── */

const I: Record<string, string> = {
  beranda: '<path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>',
  siswa: '<circle cx="9" cy="8" r="3.4"/><path d="M2.8 20c.5-3.6 3-5.6 6.2-5.6s5.700 2 6.200 5.600M16 5.200a3.200 3.200 0 0 1 0 6.100M18 14.900c1.800.8 2.900 2.500 3.200 5.100"/>',
  guru: '<path d="M3 5h12v9H9M3 5v12"/><circle cx="18" cy="9" r="2.600"/><path d="M12 20c.4-3.500 2.700-5.400 6-5.400 1.200 0 2.200.3 3 .7"/><path d="M6.500 8.500h5"/>',
  absen: '<rect x="4" y="5" width="16" height="15" rx="2.500"/><path d="M8 3v4M16 3v4M4 10h16M8.500 15l2.300 2.300 4.700-4.700"/>',
  jadwal: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7v5.300l3.400 2"/>',
  jurnal: '<path d="M6 3.500h11a2 2 0 0 1 2 2v15H7a2 2 0 0 1-2-2v-13a2 2 0 0 1 1-2zM5 18a2 2 0 0 1 2-2h12M9 7.500h6M9 11h4"/>',
  catatan: '<path d="M12 3.500l2.500 5.200 5.700.8-4.100 4 1 5.700-5.100-2.700-5.100 2.700 1-5.700-4.100-4 5.700-.8z"/>',
  materi: '<path d="M12 6.500C10 5 7 4.500 3.500 4.700v13.600c3.500-.2 6.500.3 8.500 1.700 2-1.400 5-1.900 8.500-1.700V4.700C17 4.500 14 5 12 6.500zM12 6.500V20"/>',
  tugas: '<path d="M8 4h8v3H8zM8 5.500H6a1.500 1.500 0 0 0-1.500 1.500v12A1.500 1.500 0 0 0 6 20.500h12a1.500 1.500 0 0 0 1.500-1.500V7A1.500 1.500 0 0 0 18 5.500h-2M8.500 12h7M8.500 16h4.500"/>',
  soal: '<path d="M9.200 9a2.900 2.900 0 1 1 4.300 2.600c-1 .6-1.500 1.200-1.500 2.400M12 17.500v.1"/><circle cx="12" cy="12" r="8.700"/>',
  nilai: '<path d="M4 20V9M10 20V4M16 20v-8M21 20H3"/>',
  leger: '<rect x="3.500" y="4.500" width="17" height="15" rx="2"/><path d="M3.500 9.500h17M3.500 14.500h17M9 9.500v10M15 9.500v10"/>',
  rapor: '<path d="M6 3.500h8.500L19 8v12.500H6zM14 3.500V8.500h5M9 12.500h7M9 16.500h4.500"/>',
  umum: '<path d="M4 10v4h3l7 4.500v-13L7 10zM17.500 9a4.200 4.200 0 0 1 0 6"/>',
  pesan: '<path d="M4 5.500h16v11H11l-4.500 3.500v-3.500H4z"/><path d="M8 9.500h8M8 12.700h5"/>',
  atur: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.200"/><circle cx="9" cy="17" r="2.200"/>',
  keluar: '<path d="M14 4.500H6v15h8M10.500 12H20M16.500 8.300L20.200 12l-3.700 3.700"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>', tutup: '<path d="M6 6l12 12M18 6L6 18"/>', panah: '<path d="M14.500 5.500L8 12l6.500 6.500"/>',
  tambah: '<path d="M12 5v14M5 12h14"/>', cetak: '<path d="M7 9V4h10v5M7 17H4.500v-7h15v7H17M7 14h10v6H7z"/>', unduh: '<path d="M12 4v11M7.500 11l4.500 4.500 4.500-4.500M5 20h14"/>', unggah: '<path d="M12 16V5M7.500 9L12 4.500 16.500 9M5 20h14"/>',
  ubah: '<path d="M4 20l1-4.500L16 4.500l3.500 3.500L8.500 19z"/>', hapus: '<path d="M5 7h14M10 7V4.500h4V7M7 7l1 13h8l1-13M10.500 11v5.500M13.500 11v5.500"/>', centang: '<path d="M5 12.500l4.500 4.500L19 7.500"/>', awas: '<path d="M12 4l9 16H3zM12 10v4.500M12 17.200v.1"/>',
  latihan: '<path d="M12 3.500l9 4.500-9 4.500L3 8zM6.500 10v5c1.500 1.600 3.300 2.400 5.500 2.400s4-.8 5.500-2.400v-5M21 8v6"/>', hadir: '<circle cx="12" cy="12" r="8.700"/><path d="M8 12.300l2.700 2.700 5.300-5.500"/>', profil: '<circle cx="12" cy="8.500" r="3.800"/><path d="M4.500 20.500c.7-4 3.500-6 7.500-6s6.800 2 7.500 6"/>',
  panduan: '<path d="M4.500 14v-2a7.500 7.500 0 0 1 15 0v2"/><path d="M4.500 13.500h3.200v6.200H6a1.500 1.500 0 0 1-1.500-1.500zM19.500 13.500h-3.200v6.200H18a1.500 1.500 0 0 0 1.500-1.500z"/>',
  kunci: '<rect x="5" y="10.500" width="14" height="9.500" rx="2"/><path d="M8.500 10.500V8a3.500 3.500 0 0 1 7 0v2.500"/>', salin: '<rect x="8.500" y="8.500" width="11" height="11" rx="2"/><path d="M15.500 8.500V6a1.500 1.500 0 0 0-1.500-1.500H6A1.500 1.500 0 0 0 4.500 6v8A1.500 1.500 0 0 0 6 15.500h2.500"/>',
  siang: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600L7 7M17 17l1.400 1.400M18.400 5.600L17 7M7 17l-1.400 1.400"/>', malam: '<path d="M19.500 14.500A8 8 0 0 1 9.500 4.500a8 8 0 1 0 10 10z"/>', piala: '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 5.500H4.500c0 3 1.200 4.500 3.700 4.800M16 5.500h3.500c0 3-1.200 4.500-3.700 4.800M12 13v4M8.500 20h7M9.500 17h5v3h-5z"/>',
};
export const ik = (n: string, kelas = ''): Raw => raw(`<svg class="ik${kelas ? ` ${esc(kelas)}` : ''}" viewBox="0 0 24 24" aria-hidden="true">${I[n] ?? I.soal}</svg>`);

/* ── menu ───────────────────────────────────────────────────────────────── */

export type Peran = 'wali' | 'mapel' | 'murid';
type Butir = [href: string, ikon: string, nama: string, hanyaWali?: 1];
const GURU: [string, Butir[]][] = [
  ['', [['/kelas', 'beranda', 'Beranda']]],
  ['Kelas', [['/kelas/siswa', 'siswa', 'Data siswa', 1], ['/kelas/guru', 'guru', 'Data guru', 1], ['/kelas/absensi', 'absen', 'Absensi', 1], ['/kelas/jadwal', 'jadwal', 'Jadwal pelajaran'], ['/kelas/jurnal', 'jurnal', 'Jurnal mengajar'], ['/kelas/catatan', 'catatan', 'Catatan siswa']]],
  ['Pembelajaran', [['/kelas/materi', 'materi', 'Materi'], ['/kelas/tugas', 'tugas', 'Tugas dan ujian'], ['/kelas/soal', 'soal', 'Bank soal']]],
  ['Penilaian', [['/kelas/nilai', 'nilai', 'Nilai'], ['/kelas/leger', 'leger', 'Leger', 1], ['/kelas/rapor', 'rapor', 'Rapor', 1]]],
  ['Komunikasi', [['/kelas/pengumuman', 'umum', 'Pengumuman'], ['/kelas/pesan', 'pesan', 'Pesan', 1]]],
  ['Kelola', [['/kelas/pengaturan', 'atur', 'Pengaturan', 1], ['/kelas/panduan', 'panduan', 'Panduan bersuara']]],
];
const MURID: [string, Butir[]][] = [
  ['', [['/belajar', 'beranda', 'Beranda']]],
  ['Belajar', [['/belajar/jadwal', 'jadwal', 'Jadwal'], ['/belajar/materi', 'materi', 'Materi'], ['/belajar/tugas', 'tugas', 'Tugas dan ujian'], ['/belajar/latihan', 'latihan', 'Latihan soal']]],
  ['Hasil', [['/belajar/nilai', 'nilai', 'Nilai dan rapor'], ['/belajar/kehadiran', 'hadir', 'Kehadiran']]],
  ['Kelas', [['/belajar/pengumuman', 'umum', 'Pengumuman'], ['/belajar/pesan', 'pesan', 'Pesan ke guru'], ['/belajar/profil', 'profil', 'Profil saya'], ['/belajar/panduan', 'panduan', 'Panduan bersuara']]],
];
const BAWAH: Record<Peran, Butir[]> = {
  wali: [['/kelas', 'beranda', 'Beranda'], ['/kelas/absensi', 'absen', 'Absensi'], ['/kelas/tugas', 'tugas', 'Tugas'], ['/kelas/nilai', 'nilai', 'Nilai']],
  mapel: [['/kelas', 'beranda', 'Beranda'], ['/kelas/materi', 'materi', 'Materi'], ['/kelas/tugas', 'tugas', 'Tugas'], ['/kelas/nilai', 'nilai', 'Nilai']],
  murid: [['/belajar', 'beranda', 'Beranda'], ['/belajar/tugas', 'tugas', 'Tugas'], ['/belajar/latihan', 'latihan', 'Latihan'], ['/belajar/nilai', 'nilai', 'Nilai']],
};

/** Langkah panduan (kelas-panduan.ts) untuk tiap menu: tombol „?“ di bilah atas langsung membuka langkah menu itu. */
const LANGKAH: Record<string, string> = {
  '/kelas': 'beranda', '/kelas/siswa': 'siswa', '/kelas/guru': 'guru', '/kelas/absensi': 'absensi', '/kelas/jadwal': 'jadwal', '/kelas/jurnal': 'jurnal', '/kelas/catatan': 'jurnal', '/kelas/materi': 'materi', '/kelas/tugas': 'tugas',
  '/kelas/soal': 'soal', '/kelas/nilai': 'nilai', '/kelas/leger': 'nilai', '/kelas/rapor': 'rapor', '/kelas/pengumuman': 'pesan', '/kelas/pesan': 'pesan', '/kelas/pengaturan': 'atur',
  '/belajar': 'beranda', '/belajar/jadwal': 'beranda', '/belajar/pengumuman': 'beranda', '/belajar/materi': 'materi', '/belajar/tugas': 'tugas', '/belajar/latihan': 'latihan', '/belajar/nilai': 'nilai', '/belajar/kehadiran': 'nilai', '/belajar/pesan': 'profil', '/belajar/profil': 'profil',
};

/* ── kerangka ───────────────────────────────────────────────────────────── */

export interface OpsiAplikasi {
  k: string; label: string; lembaga: string; peran: Peran; nama: string;
  /** Jalur menu yang sedang dibuka. */
  aktif: string;
  judul: string; ket?: string | Raw; aksi?: Raw; kembali?: [string, string];
  /** Tanpa kepala halaman (beranda punya sapaannya sendiri). */
  polos?: boolean;
  body: Raw; kabar?: string; galat?: string;
  /** Jumlah yang menunggu, per jalur menu. */
  tunggu?: Record<string, number>;
  /** Pilihan semester di bilah atas. */
  periode?: { kini: string; semua: { id: string; nama: string }[] };
  css?: string[]; js?: string[];
}

export const kepalaHtml = (judul: string, css: string[] = []) => `<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex,nofollow"><title>${esc(judul)}</title>
<meta name="theme-color" content="#04281b"><link rel="manifest" href="/manifest.webmanifest"><link rel="icon" href="/favicon.ico"><link rel="apple-touch-icon" href="/assets/apple-touch-icon.png">
<link rel="preload" href="/assets/fonts/jakarta.woff2" as="font" type="font/woff2" crossorigin><script src="/assets/tema.js?v=${ASSET_V}"></script>
${['kelas.css', ...css].map((f) => `<link rel="stylesheet" href="/assets/${esc(f)}?v=${ASSET_V}">`).join('')}`;
const titikMenu = (n: number | undefined): Raw | '' => (n ? html`<span class="kls-lencana">${n > 99 ? '99+' : n}<span class="sr"> menunggu</span></span>` : '');

export function aplikasi(o: OpsiAplikasi): string {
  const murid = o.peran === 'murid', menu = murid ? MURID : GURU, total = Object.values(o.tunggu ?? {}).reduce((a, b) => a + b, 0);
  const aktif = (h: string) => (o.aktif === h ? raw(' aria-current="page"') : '');
  const pesan = murid ? '/belajar/pesan' : '/kelas/pesan';
  const inisial = esc(inisialNama(o.nama));
  return `<!doctype html><html lang="id"><head>${kepalaHtml(`${o.judul} | ${o.label}`, o.css)}</head><body>
<a class="lompat" href="#isi">Langsung ke isi</a><div class="kls">
<aside class="kls-sisi" id="menu" aria-label="Menu">
  ${html`<div style="display:flex;align-items:center"><a class="kls-merek" href="${murid ? '/belajar' : '/kelas'}"><span class="kls-lambang" aria-hidden="true">${o.k[0]}</span><span><b>${o.label}</b><small>${o.lembaga}</small></span></a><a class="kls-tutup" href="#isi" data-tutup-menu aria-label="Tutup menu" style="margin-right:1rem">${ik('tutup')}</a></div>
  <nav class="kls-menu">${menu.map(([grup, butir]) => { const b = butir.filter((x) => !x[3] || o.peran === 'wali'); return b.length ? html`${grup ? html`<p>${grup}</p>` : ''}${b.map(([h, i, n]) => html`<a href="${h}"${aktif(h)}>${ik(i)}<span>${n}</span>${titikMenu(o.tunggu?.[h])}</a>`)}` : ''; })}</nav>
  <div class="kls-orang"><span class="foto" aria-hidden="true">${raw(inisial)}</span><span style="min-width:0"><b>${o.nama}</b><small>${{ wali: 'Wali kelas', mapel: 'Guru mata pelajaran', murid: 'Siswa' }[o.peran]}</small></span>
    <form method="post" action="/"><input type="hidden" name="aksi" value="${murid ? 'keluar-siswa' : 'keluar-guru'}"><button aria-label="Keluar" title="Keluar">${ik('keluar')}</button></form></div>`.s}
</aside>
<div class="kls-utama"><header class="kls-atas">
  ${html`<a class="kls-bulat kls-hamburger" href="#menu" data-buka-menu aria-label="Buka menu">${ik('menu')}</a>
  <div class="kls-atas-judul"><b>${o.judul}</b><small>${o.label}</small></div>
  ${o.periode ? html`<form class="kls-periode" method="get"><label><span class="sr">Semester</span><select name="periode" data-kirim-langsung>${o.periode.semua.map((p) => html`<option value="${p.id}"${p.id === o.periode!.kini ? raw(' selected') : ''}>${p.nama}</option>`)}</select></label><noscript><button class="tbl tbl-kecil">Buka</button></noscript></form>` : ''}
  ${LANGKAH[o.aktif] ? html`<a class="kls-bulat kls-tanya" href="${murid ? '/belajar' : '/kelas'}/panduan#${LANGKAH[o.aktif]}" aria-label="Panduan halaman ini" title="Panduan halaman ini">${ik('panduan')}</a>` : ''}
  <button class="kls-bulat" type="button" data-tema-tombol aria-label="Ganti tema siang atau malam">${ik('malam', 'ik-malam')}${ik('siang', 'ik-siang')}</button>
  ${o.peran === 'mapel' ? '' : html`<a class="kls-bulat" href="${pesan}" aria-label="Pesan${o.tunggu?.[pesan] ? `, ${o.tunggu[pesan]} belum dibaca` : ''}">${ik('pesan')}${o.tunggu?.[pesan] ? html`<span class="kls-titik" aria-hidden="true">${o.tunggu[pesan]}</span>` : ''}</a>`}`.s}
</header><main class="kls-isi" id="isi">
${html`${o.polos ? '' : html`<div class="kls-kepala"><div>${o.kembali ? html`<a class="kls-remah" href="${o.kembali[0]}">${ik('panah')}${o.kembali[1]}</a>` : ''}<h1>${o.judul}</h1>${o.ket ? html`<p>${o.ket}</p>` : ''}</div>${o.aksi ? html`<div class="kls-aksi">${o.aksi}</div>` : ''}</div>`}
${o.kabar ? html`<p class="kabar" role="status">${ik('centang')}<span>${o.kabar}</span></p>` : ''}${o.galat ? html`<p class="kabar kabar-galat" role="alert">${ik('awas')}<span>${o.galat}</span></p>` : ''}${o.body}`.s}
</main></div></div>
${html`<nav class="kls-bawah" aria-label="Menu utama">${BAWAH[o.peran].map(([h, i, n]) => html`<a href="${h}"${aktif(h)}>${ik(i)}${n}${titikMenu(o.tunggu?.[h])}</a>`)}<a href="#menu" data-buka-menu>${ik('menu')}Menu${total && !BAWAH[o.peran].some(([h]) => o.tunggu?.[h]) ? titikMenu(total) : ''}</a></nav>`.s}
${['kelas.js', ...(o.js ?? [])].map((f) => `<script src="/assets/${esc(f)}?v=${ASSET_V}" defer></script>`).join('')}
</body></html>`;
}

/* ── pintu masuk ────────────────────────────────────────────────────────── */

export function pintuMasuk(o: { k: string; label: string; lembaga: string; situs: string; isi: Raw; judul: string; ket: string; panduan?: string; tajuk?: string }): string {
  return `<!doctype html><html lang="id"><head>${kepalaHtml(`${o.tajuk ?? 'Masuk'} ${o.label}`)}</head><body>
${html`<div class="pintu"><div class="pintu-gambar"><div class="pintu-mihrab" aria-hidden="true"><b>${o.k[0]}</b></div><div><h1>${o.label}</h1><p>${o.lembaga}</p></div></div>
<main class="pintu-form"><div class="pintu-kotak"><h2>${o.judul}</h2><p>${o.ket}</p>${o.isi}<button type="button" class="pasang" data-pasang hidden>Pasang aplikasi kelas</button><p class="pintu-kaki">${o.panduan ? html`<a href="${o.panduan}">${ik('panduan')}Panduan bersuara</a>` : ''}${o.situs.startsWith('http') ? html`<a href="${o.situs}">Situs madrasah</a>` : ''}</p></div></main></div>`.s}
<script src="/assets/kelas.js?v=${ASSET_V}" defer></script></body></html>`;
}

/* ── bagian tampilan ────────────────────────────────────────────────────── */

export const inisialNama = (n: string): string => n.replace(/[^\p{L}\s]/gu, ' ').trim().split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]!.toUpperCase()).join('') || '?';
export const foto = (n: string, jk?: string, besar = false): Raw => html`<span class="foto${jk === 'P' ? ' foto-p' : ''}${besar ? ' foto-besar' : ''}" aria-hidden="true">${inisialNama(n)}</span>`;
/** Ajakan memutar panduan di beranda; kelas.js mengingat bila sudah ditutup atau dibuka. */
export const ajakPanduan = (href: string, teks: string): Raw => html`<div class="ajak" data-ajak="panduan" hidden><span class="ubin-ik" aria-hidden="true">${ik('panduan')}</span><div><b>Baru pertama di sini?</b><p>${teks}</p></div><a class="tbl tbl-emas tbl-kecil" href="${href}">Putar panduan</a><button class="ajak-tutup" type="button" aria-label="Tutup ajakan panduan">${ik('tutup')}</button></div>`;
export type Nada = '' | 'emas' | 'merah' | 'biru' | 'jingga' | 'hijau';
export const cap = (t: string | number, nada: Nada = ''): Raw => html`<span class="cap${nada ? ` n-${nada}` : ''}">${t}</span>`;
export const ubin = (ikon: string, nilai: string | number, ket: string, nada: Nada = '', href = ''): Raw => {
  const isi = html`<span class="ubin-ik" aria-hidden="true">${ik(ikon)}</span><div><b>${nilai}</b><span>${ket}</span></div>`;
  return href ? html`<a class="ubin${nada ? ` n-${nada}` : ''}" href="${href}">${isi}</a>` : html`<div class="ubin${nada ? ` n-${nada}` : ''}">${isi}</div>`;
};
export const kartu = (judul: string, isi: Raw, kanan?: Raw | '', kelas = ''): Raw => html`<section class="kartu${kelas ? ` ${kelas}` : ''}"><div class="kartu-kepala"><h2>${judul}</h2>${kanan ? html`<span class="kanan">${kanan}</span>` : ''}</div>${isi}</section>`;
export const kosong = (ikon: string, judul: string, teks: string, aksi?: Raw): Raw => html`<div class="kosong">${ik(ikon)}<b>${judul}</b><p>${teks}</p>${aksi ?? ''}</div>`;
export const pilih = (nama: string, isi: [string | number, string][], kini: string | number | undefined, atribut = ''): Raw => html`<select name="${nama}"${raw(atribut ? ` ${atribut}` : '')}>${isi.map(([v, t]) => html`<option value="${v}"${String(v) === String(kini ?? '') ? raw(' selected') : ''}>${t}</option>`)}</select>`;
export const medan = (label: string, isi: Raw, ket = ''): Raw => html`<label class="medan"><span>${label}</span>${isi}${ket ? html`<small>${ket}</small>` : ''}</label>`;

/** Donat bagian-dari-keseluruhan; angka setiap bagian tertulis di keterangannya. */
export function donat(bagian: { n: string; v: number; w: string }[], tengah: string, bawah: string): Raw {
  const total = bagian.reduce((a, b) => a + b.v, 0) || 1, r = 52, kel = 2 * Math.PI * r;
  let awal = 0;
  const busur = bagian.filter((b) => b.v > 0).map((b) => { const p = (b.v / total) * kel, s = `<circle r="${r}" cx="68" cy="68" fill="none" stroke="${b.w}" stroke-width="18" stroke-dasharray="${Math.max(0, p - 2).toFixed(1)} ${(kel - Math.max(0, p - 2)).toFixed(1)}" stroke-dashoffset="${(-awal).toFixed(1)}" transform="rotate(-90 68 68)"/>`; awal += p; return s; }).join('');
  return html`<div class="donat"><svg viewBox="0 0 136 136" role="img" aria-label="${bagian.map((b) => `${b.n} ${b.v}`).join(', ')}"><circle r="${r}" cx="68" cy="68" fill="none" stroke="var(--garis)" stroke-width="18"/>${raw(busur)}<text x="68" y="68" text-anchor="middle" fill="var(--tinta)" font-family="var(--f-judul)" font-weight="600" font-size="25">${tengah}</text><text x="68" y="87" text-anchor="middle" fill="var(--redup)" font-size="11">${bawah}</text></svg>
  <ul>${bagian.map((b) => html`<li><i style="background:${b.w}"></i>${b.n}<b>${b.v}</b></li>`)}</ul></div>`;
}
/** Batang mendatar 0–100 dengan garis batas tuntas. */
export const batang = (baris: { n: string; v: number | null; batas?: number }[]): Raw => html`<div class="batang">${baris.map((b) => html`<div${b.v !== null && b.batas && b.v < b.batas ? raw(' class="rendah"') : ''}><span title="${b.n}">${b.n}</span><u>${b.v === null ? '' : html`<i style="width:${Math.max(0, Math.min(100, b.v))}%"></i>`}${b.batas ? html`<em style="left:${b.batas}%" title="Batas tuntas ${b.batas}"></em>` : ''}</u><b>${b.v ?? '·'}</b></div>`)}</div>`;
export const maju = (bagian: number, semua: number): Raw => html`<div class="maju" role="progressbar" aria-valuemin="0" aria-valuemax="${semua || 1}" aria-valuenow="${bagian}"><i style="width:${semua ? Math.round((bagian / semua) * 100) : 0}%"></i></div>`;
