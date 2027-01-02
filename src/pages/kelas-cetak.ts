/** Cetakan aplikasi kelas: rapor, leger, rekap absensi, kartu akun. Kerangka kertasnya dari pages/cetak.ts. */
import { html, raw, type Raw } from '../lib/html.ts';
import { tanggal } from '../lib/text.ts';
import type { Kop } from '../data/dokumen.ts';
import type { Murid } from '../data/kelas.ts';
import type { BarisLeger, Hadir, Kelompok, MapelKelas, Orang, RekapAbsen } from '../data/ruang-kelas.ts';
import { halamanCetak, kopHtml, type Media } from './cetak.ts';

export interface KopCetak { kop: Kop; media: Media; tempat: string; wali: Orang; kepala: Orang }
export interface DataRapor {
  m: Murid; lembaga: string; kelas: string; fase: string; semester: string; tahun: string;
  baris: { kel: Kelompok; slug: string; nama: string; v: number | null; kkm: number; p: string; d: string }[]; kelompok: Record<Kelompok, string>;
  koku: string; ekskul: { n: string; p: string; k: string }[]; prestasi: { n: string; k: string }[]; hadir: RekapAbsen; catatan: string; tb: string; bb: string; keputusan: string; tgl: string;
}

const GAYA = raw(`<style>
.kc{display:flex;flex-direction:column;padding:11mm 15mm 9mm;font:400 9.2pt/1.42 var(--f-isi);color:#14231c}
.kc-l{padding:9mm 11mm 8mm;font-size:8pt}
.kc h1{margin:3mm 0 1mm;text-align:center;font:700 13pt/1.25 var(--f-isi);letter-spacing:.02em}
.kc h1+p{margin:0 0 3mm;text-align:center;font-size:9.5pt}
.kc h2{margin:4mm 0 1.4mm;font:700 9.8pt/1.3 var(--f-isi)}
.kc table{width:100%;border-collapse:collapse}
.kc-data td{padding:.35mm 2mm .35mm 0;vertical-align:top}.kc-data td:nth-child(3n+1){width:30mm;color:#3c4f46}.kc-data td:nth-child(3n+2){width:3mm}
.kc-tbl th,.kc-tbl td{border:.25mm solid #7f958a;padding:1mm 1.6mm;vertical-align:top;text-align:left}
.kc-tbl th{background:#e6f0ea;font-weight:700;text-align:center;vertical-align:middle}
.kc-tbl .t{text-align:center;font-variant-numeric:tabular-nums}.kc-tbl .kel td{background:#f3f8f5;font-weight:700}
.kc-tbl .rendah{color:#a61b1b;font-weight:700}
.kc-l .kc-tbl th,.kc-l .kc-tbl td{padding:.75mm .9mm}
.kc-kotak{border:.25mm solid #7f958a;padding:1.8mm 2.4mm;min-height:10mm}
.kc-dua{display:grid;grid-template-columns:1fr 1fr;gap:0 7mm}
.kc-ttd{display:grid;grid-template-columns:1fr 1fr;gap:0 20mm;margin-top:6mm;text-align:center}.kc-ttd p{margin:0}.kc-ttd b{display:block;margin-top:18mm;text-decoration:underline;text-underline-offset:.8mm}.kc-ttd .tengah{grid-column:1/-1;margin:5mm auto 0}
.kc-ttd .kosongan{text-decoration:none;border-bottom:.3mm dotted #14231c;height:4.5mm;width:52mm;margin:18mm auto 0}
.kc-kaki{display:flex;justify-content:space-between;margin:auto 0 0;padding-top:3mm;font-size:7.6pt;color:#56675f}
.kc-kartu{display:grid;grid-template-columns:repeat(2,1fr);grid-auto-rows:52mm;gap:5mm}
.kc-kartu>div{display:flex;flex-direction:column;border:.3mm dashed #7f958a;border-radius:3mm;padding:4mm 5mm;overflow:hidden}
.kc-kartu h3{margin:0 0 2mm;padding-bottom:1.6mm;border-bottom:.4mm solid #0a5c3f;font:700 10pt/1.3 var(--f-isi);color:#0a5c3f}.kc-kartu h3 small{display:block;font-weight:400;font-size:7.6pt;color:#56675f}
.kc-kartu dl{display:grid;grid-template-columns:19mm 1fr;gap:.8mm 2mm;margin:0}.kc-kartu dt{color:#56675f}.kc-kartu dd{margin:0;font-weight:700}.kc-kartu dd.sandi{font:700 11pt/1.2 ui-monospace,Menlo,Consolas,monospace;letter-spacing:.04em}
.kc-kartu p{margin:auto 0 0;font-size:7.6pt;color:#56675f}
@media print{.kc th,.kc .kel td{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
</style>`);

const ttd = (jabatan: string, o: Orang, atas = ''): Raw => html`<div>${atas ? html`<p>${atas}</p>` : ''}<p>${jabatan}</p>${o.n ? html`<b>${o.n}</b><p>NIP. ${o.nip || '-'}</p>` : html`<div class="kosongan"></div>`}</div>`;
const dataRapor = (d: DataRapor): Raw => html`<table class="kc-data"><tbody><tr><td>Nama siswa</td><td>:</td><td><b>${d.m.nama}</b></td><td>Kelas</td><td>:</td><td>${d.kelas}</td></tr>
  <tr><td>NISN / NIS</td><td>:</td><td>${d.m.n || '-'} / ${d.m.nis || '-'}</td><td>Fase</td><td>:</td><td>${d.fase}</td></tr>
  <tr><td>Madrasah</td><td>:</td><td>${d.lembaga}</td><td>Semester</td><td>:</td><td>${d.semester}</td></tr>
  <tr><td></td><td></td><td></td><td>Tahun pelajaran</td><td>:</td><td>${d.tahun}</td></tr></tbody></table>`;

/* Rapor dibagi ke beberapa lembar A4 menurut perkiraan tinggi, supaya tidak ada baris yang terpotong tepi kertas. */
type Blok = { t: number; baris?: Raw; bagian?: Raw };
const barisTeks = (s: string, per: number) => Math.max(1, Math.ceil(s.length / per));
function blokRapor(d: DataRapor, k: KopCetak): Blok[] {
  const out: Blok[] = [];
  let no = 0;
  for (const kel of ['A', 'B', 'C'] as const) {
    const l = d.baris.filter((b) => b.kel === kel);
    if (!l.length) continue;
    out.push({ t: 6.2, baris: html`<tr class="kel"><td colspan="4">${kel}. ${d.kelompok[kel]}</td></tr>` });
    for (const b of l) { no += 1; out.push({ t: barisTeks(b.d || '-', 64) * 4.6 + 2.4, baris: html`<tr><td class="t">${no}</td><td>${b.nama}</td><td class="t${b.v !== null && b.v < b.kkm ? ' rendah' : ''}">${b.v ?? '-'}</td><td>${b.d || '-'}</td></tr>` }); }
  }
  out.push({ t: 11 + barisTeks(d.koku || '-', 112) * 4.6, bagian: html`<h2>Kokurikuler</h2><div class="kc-kotak">${d.koku || '-'}</div>` });
  const eks = d.ekskul.length ? d.ekskul : [{ n: '-', p: '-', k: '-' }], pres = d.prestasi.length ? d.prestasi : [{ n: '-', k: '-' }];
  out.push({ t: 14 + eks.length * 7.5, bagian: html`<h2>Ekstrakurikuler</h2><table class="kc-tbl"><thead><tr><th style="width:9mm">No</th><th style="width:48mm">Kegiatan</th><th style="width:28mm">Predikat</th><th>Keterangan</th></tr></thead><tbody>${eks.map((x, i) => html`<tr><td class="t">${i + 1}</td><td>${x.n}</td><td class="t">${x.p || '-'}</td><td>${x.k || '-'}</td></tr>`)}</tbody></table>` });
  out.push({ t: 14 + pres.length * 7.5, bagian: html`<h2>Prestasi</h2><table class="kc-tbl"><thead><tr><th style="width:9mm">No</th><th style="width:76mm">Prestasi</th><th>Keterangan</th></tr></thead><tbody>${pres.map((x, i) => html`<tr><td class="t">${i + 1}</td><td>${x.n}</td><td>${x.k || '-'}</td></tr>`)}</tbody></table>` });
  out.push({ t: 34, bagian: html`<div class="kc-dua"><div><h2>Ketidakhadiran</h2><table class="kc-tbl"><tbody><tr><td>Sakit</td><td class="t">${d.hadir.S} hari</td></tr><tr><td>Izin</td><td class="t">${d.hadir.I} hari</td></tr><tr><td>Tanpa keterangan</td><td class="t">${d.hadir.A} hari</td></tr></tbody></table></div><div><h2>Pertumbuhan badan</h2><table class="kc-tbl"><tbody><tr><td>Tinggi badan</td><td class="t">${d.tb ? `${d.tb} cm` : '-'}</td></tr><tr><td>Berat badan</td><td class="t">${d.bb ? `${d.bb} kg` : '-'}</td></tr></tbody></table></div></div>` });
  out.push({ t: 12 + barisTeks(d.catatan || '-', 112) * 4.6, bagian: html`<h2>Catatan wali kelas</h2><div class="kc-kotak">${d.catatan || '-'}</div>` });
  if (d.keputusan) out.push({ t: 17, bagian: html`<h2>Keputusan akhir tahun</h2><div class="kc-kotak"><b>${d.keputusan}</b></div>` });
  out.push({ t: 84, bagian: html`<div class="kc-ttd"><div><p>&nbsp;</p><p>Orang tua atau wali</p><div class="kosongan"></div></div>${ttd('Wali kelas', k.wali, `${k.tempat}, ${d.tgl}`)}<div class="tengah">${ttd('Kepala madrasah', k.kepala, 'Mengetahui,')}</div></div>` });
  return out;
}
const PENUH = 262, KEPALA_SATU = 74, KEPALA_LANJUT = 14, KEPALA_TABEL = 8;
function lembarRapor(d: DataRapor, k: KopCetak): Raw[] {
  const lembar: Blok[][] = [[]];
  let isi = KEPALA_SATU + KEPALA_TABEL;
  for (const b of blokRapor(d, k)) {
    if (isi + b.t > PENUH) { lembar.push([]); isi = KEPALA_LANJUT + (b.baris ? KEPALA_TABEL : 0); }
    lembar[lembar.length - 1]!.push(b); isi += b.t;
  }
  return lembar.map((l, i) => {
    const baris = l.filter((b) => b.baris), bagian = l.filter((b) => b.bagian);
    return html`<article class="lembar a4p kc" lang="id">${i ? html`<table class="kc-data"><tbody><tr><td>Nama siswa</td><td>:</td><td><b>${d.m.nama}</b></td><td>Kelas</td><td>:</td><td>${d.kelas}, semester ${d.semester}</td></tr></tbody></table>` : html`${kopHtml(k.kop, k.media, { kecil: true })}<h1>LAPORAN HASIL BELAJAR</h1><p>Rapor semester ${d.semester}, tahun pelajaran ${d.tahun}</p>${dataRapor(d)}`}
    ${baris.length ? html`<table class="kc-tbl" style="margin-top:3mm"><thead><tr><th style="width:9mm">No</th><th style="width:43mm">Mata pelajaran</th><th style="width:15mm">Nilai akhir</th><th>Capaian kompetensi</th></tr></thead><tbody>${baris.map((b) => b.baris!)}</tbody></table>` : ''}${bagian.map((b) => b.bagian!)}
    <p class="kc-kaki"><span>${d.m.nama}, ${d.kelas}</span><span>Halaman ${i + 1} dari ${lembar.length}</span></p></article>`;
  });
}
export const raporCetak = (daftar: DataRapor[], k: KopCetak, kembali: string): string => halamanCetak({ judul: daftar.length === 1 ? `Rapor ${daftar[0]!.m.nama}` : `Rapor ${daftar[0]?.kelas ?? ''}`, ukuran: 'a4p', kembali, isi: html`${GAYA}${daftar.flatMap((d) => lembarRapor(d, k))}` });

/* ── leger ──────────────────────────────────────────────────────────────── */

const bagi = <T>(l: T[], n: number): T[][] => { const out: T[][] = []; for (let i = 0; i < l.length; i += n) out.push(l.slice(i, i + n)); return out.length ? out : [[]]; };
export function legerCetak(o: KopCetak & { judul: string; periode: string; mapel: MapelKelas[]; kkm: (slug: string) => number; baris: BarisLeger[]; rata: Record<string, number | null> }): string {
  const hal = bagi(o.baris, 20);
  return halamanCetak({ judul: `Leger ${o.judul}`, ukuran: 'a4l', kembali: '/kelas/leger', isi: html`${GAYA}${hal.map((l, h) => html`<article class="lembar a4l kc kc-l" lang="id">${h ? '' : kopHtml(o.kop, o.media, { kecil: true })}<h1>LEGER NILAI ${o.judul.toUpperCase()}</h1><p>${o.periode}</p>
    <table class="kc-tbl"><thead><tr><th style="width:7mm">No</th><th>Nama</th>${o.mapel.map((m) => html`<th title="${m.nama}">${m.singkat}</th>`)}<th>Jumlah</th><th>Rata</th><th>Rank</th></tr></thead><tbody>${l.map((b, i) => html`<tr><td class="t">${h * 20 + i + 1}</td><td>${b.m.nama}</td>${o.mapel.map((m) => { const v = b.n[m.slug]; return html`<td class="t${typeof v === 'number' && v < o.kkm(m.slug) ? ' rendah' : ''}">${v ?? '-'}</td>`; })}<td class="t">${b.rata === null ? '-' : b.jumlah}</td><td class="t">${b.rata ?? '-'}</td><td class="t">${b.rank ?? '-'}</td></tr>`)}
    ${h === hal.length - 1 ? html`<tr class="kel"><td></td><td>Rata-rata kelas</td>${o.mapel.map((m) => html`<td class="t">${o.rata[m.slug] ?? '-'}</td>`)}<td></td><td></td><td></td></tr>` : ''}</tbody></table>
    ${h === hal.length - 1 ? html`<p style="margin:2mm 0 0">${o.mapel.map((m) => `${m.singkat} ${m.nama}`).join(', ')}.</p><div class="kc-ttd" style="margin-top:3mm">${ttd('Kepala madrasah', o.kepala, 'Mengetahui,')}${ttd('Wali kelas', o.wali, `${o.tempat}, ${tanggal(Date.now())}`)}</div>` : ''}</article>`)}` });
}

/* ── rekap absensi ──────────────────────────────────────────────────────── */

export function rekapAbsenCetak(o: KopCetak & { judul: string; bulan: string; hari: string[]; baris: { m: Murid; tanda: Hadir[]; r: RekapAbsen }[] }): string {
  const hal = bagi(o.baris, 22);
  return halamanCetak({ judul: `Absensi ${o.judul} ${o.bulan}`, ukuran: 'a4l', kembali: '/kelas/absensi/rekap', isi: html`${GAYA}${hal.map((l, h) => html`<article class="lembar a4l kc kc-l" lang="id">${h ? '' : kopHtml(o.kop, o.media, { kecil: true })}<h1>REKAP ABSENSI ${o.judul.toUpperCase()}</h1><p>${o.bulan}</p>
    <table class="kc-tbl"><thead><tr><th style="width:7mm">No</th><th style="width:48mm">Nama</th>${o.hari.map((x) => html`<th>${Number(x.slice(8))}</th>`)}<th>S</th><th>I</th><th>A</th><th>Hadir</th></tr></thead><tbody>${l.map((b, i) => html`<tr><td class="t">${h * 22 + i + 1}</td><td>${b.m.nama}</td>${b.tanda.map((x) => html`<td class="t${x === 'A' ? ' rendah' : ''}">${x === 'H' ? '•' : x}</td>`)}<td class="t">${b.r.S}</td><td class="t">${b.r.I}</td><td class="t">${b.r.A}</td><td class="t">${b.r.persen ?? '-'}%</td></tr>`)}</tbody></table>
    ${h === hal.length - 1 ? html`<p style="margin:2mm 0 0">Keterangan: • hadir, T terlambat, S sakit, I izin, A alpa.</p><div class="kc-ttd" style="margin-top:3mm">${ttd('Kepala madrasah', o.kepala, 'Mengetahui,')}${ttd('Wali kelas', o.wali, `${o.tempat}, ${tanggal(Date.now())}`)}</div>` : ''}</article>`)}` });
}

/* ── kartu akun ─────────────────────────────────────────────────────────── */

export const kartuAkunCetak = (siswa: Murid[], label: string, lembaga: string, host: string): string => halamanCetak({ judul: `Kartu akun ${label}`, ukuran: 'a4p', kembali: '/kelas/siswa', info: 'Gunting pada garis putus-putus. Berikan kartu langsung kepada siswa atau orang tuanya.', isi: html`${GAYA}${bagi(siswa, 10).map((l) => html`<article class="lembar a4p kc" lang="id" style="padding:8mm 10mm"><div class="kc-kartu">${l.map((m) => html`<div><h3>${label}<small>${lembaga}</small></h3><dl><dt>Nama</dt><dd>${m.nama}</dd><dt>NISN</dt><dd>${m.n}</dd><dt>Password</dt><dd class="sandi">${m.s}</dd></dl><p>Buka <b>${host}</b>, pilih Siswa, lalu masuk. Simpan kartu ini baik-baik.</p></div>`)}</div></article>`)}` });
