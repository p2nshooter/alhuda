#!/usr/bin/env node
/**
 * Impor album galeri dari folder Google Drive publik ke yapida.sch.id (pemilik, 27–29 Nov 2026: „Blm sy koneksi ke
 * claude ai, to link sudah siapa saja, ambil langsung“ — folder „Renovasi Masjid Jami' Alhuda“; „kompres otomatis tanpa
 * mengurangi kualitas“; „judul ambil dari spanduk di fotonya“).
 *
 *   node scripts/impor-galeri.mjs --folder <url|id> --judul "Renovasi Masjid Jami' Al-Huda" [--unit yayasan]
 *        [--tempat "..."] [--tambahan impor/<dir>] [--uji]
 *
 * 1. Daftar berkas folder (dan subfolder) dari tampilan sematan Drive — tanpa kunci API, karena folder dibuka untuk
 *    „siapa saja yang memiliki link“.
 * 2. Tiap berkas diunduh, dikenali dari isinya, dikompres (scripts/media-runner.mjs), keterangan dibaca dari spanduk
 *    (OCR), lalu diunggah ke R2 yapida-media dengan id tetap (impor ulang tidak menggandakan).
 * 3. Satu antrean `impor/galeri/<slug>.json` ditulis ke R2 yapida-data; Worker (detak tiap menit) menggabungkannya ke
 *    album lewat simpan() — album yang sudah dikirim admin hanya ditambah butir yang belum ada.
 * --uji: hanya unduh + kompres + OCR + ringkasan, tanpa menulis apa pun ke R2.
 * ENV: CLOUDFLARE_API_KEY (+ CLOUDFLARE_EMAIL), CLOUDFLARE_ACCOUNT_ID
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import {
  ada, idDari, infoVideo, jenisBerkas, kompresFoto, kompresVideo, posterVideo, r2Get, r2Put, rapikanJudul, teksSpanduk, tempatKerja,
} from './media-runner.mjs';

const arg = (n, d = '') => { const i = process.argv.indexOf(`--${n}`); return i > 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : d; };
const UJI = process.argv.includes('--uji');
const folderArg = arg('folder');
const folderId = (/folders\/([\w-]{10,})/.exec(folderArg) ?? /[?&]id=([\w-]{10,})/.exec(folderArg) ?? [null, /^[\w-]{10,}$/.test(folderArg) ? folderArg : ''])[1];
const judul = arg('judul', "Renovasi Masjid Jami' Al-Huda").trim();
const unit = arg('unit', 'otomatis');
const tempat = arg('tempat');
// Judul album untuk folder Drive (pemilik, 30 Nov 2026: „nama acaranya "Puncak Tema Semester Ganjil 2026 RA Al-Huda"“): kosong =
// nama folder Drive. Subfolder menjadi album „<judul> — <nama subfolder>“ sehingga lembaga tetap dikenali dari judul.
const albumArg = arg('album').trim();
const tambahan = arg('tambahan');
const UA = { 'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36', 'accept-language': 'id,en;q=0.8' };
const slugify = (s) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/['’`]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64);
const kb = (n) => `${Math.round(n / 1024).toLocaleString('id-ID')} KB`;
const ENTITAS = { '&amp;': '&', '&#39;': "'", '&#x27;': "'", '&quot;': '"', '&lt;': '<', '&gt;': '>' };
/** Satu lintasan (bukan berantai) agar „&amp;lt;“ tidak terurai dua kali. */
const entitas = (s) => s.replace(/&(?:amp|#39|#x27|quot|lt|gt);/g, (m) => ENTITAS[m]);

/* ── Google Drive: daftar & unduh ──────────────────────────────────────────────────────────────────────────── */

/** Isi satu folder (dan subfoldernya): berkas beserta folder asalnya — tiap folder menjadi satu album. */
async function daftarFolder(id, nama = '', kedalaman = 0) {
  const r = await fetch(`https://drive.google.com/embeddedfolderview?id=${id}`, { headers: UA });
  if (!r.ok) throw new Error(`folder ${id}: HTTP ${r.status}`);
  const h = await r.text();
  const judul = nama || entitas((/<title>([^<]*)<\/title>/.exec(h)?.[1] ?? '').replace(/\s*[-–]\s*Google Drive\s*$/i, '').trim());
  const folder = { id, nama: judul };
  const out = [];
  const re = /id="entry-([\w-]+)"[\s\S]*?href="([^"]+)"[\s\S]*?class="flip-entry-title">([^<]*)</g;
  const sub = [];
  for (let m; (m = re.exec(h));) {
    const [, fid, href, n] = m;
    if (/\/folders\//.test(href)) sub.push({ fid, n: entitas(n).trim() });
    else out.push({ id: fid, nama: entitas(n), folder });
  }
  if (kedalaman < 3) for (const x of sub) out.push(...(await daftarFolder(x.fid, x.n, kedalaman + 1)));
  return out;
}

/** Unduh lewat curl (berkas langsung ke disk, tanpa melewati memori skrip); halaman HTML (bukan berkas) ditolak. */
function unduh(id, tujuan) {
  for (const u of [`https://drive.usercontent.google.com/download?id=${id}&export=download&confirm=t`, `https://drive.google.com/uc?export=download&id=${id}&confirm=t`]) {
    const r = spawnSync('curl', ['-fsSL', '--retry', '3', '--max-time', '900', '-A', UA['user-agent'], '-o', tujuan, '-w', '%{content_type}', u], { encoding: 'utf8' });
    if (r.status === 0 && !/text\/html/i.test(r.stdout ?? '') && fs.existsSync(tujuan) && fs.statSync(tujuan).size > 0) return true;
    fs.rmSync(tujuan, { force: true });
  }
  if (ada('gdown')) {
    spawnSync('gdown', ['--quiet', '--fuzzy', `https://drive.google.com/file/d/${id}/view`, '-O', tujuan], { stdio: 'inherit' });
    return fs.existsSync(tujuan) && fs.statSync(tujuan).size > 0;
  }
  return false;
}

/* ── tanggal: EXIF / metadata video / pola nama berkas WhatsApp (IMG-20261126-WA0016) ───────────────────────── */

function tanggalDari(nama, ...lain) {
  for (const t of lain) if (/^\d{4}-\d{2}-\d{2}$/.test(t ?? '') && t >= '2000-01-01') return t;
  const m = /(20\d{2})[-_]?(\d{2})[-_]?(\d{2})/.exec(nama);
  if (m && Number(m[2]) >= 1 && Number(m[2]) <= 12 && Number(m[3]) >= 1 && Number(m[3]) <= 31) return `${m[1]}-${m[2]}-${m[3]}`;
  return new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
}
const dasarKunci = (tgl, sumber) => `${tgl.slice(0, 4)}/${tgl.slice(5, 7)}/${idDari(sumber)}`;
const TEMBOLOK = 'public, max-age=31536000, immutable';

/* ── satu berkas → satu butir album ─────────────────────────────────────────────────────────────────────────── */

function olah(file, nama, sumber, kerja, laporan, ketManual = '') {
  const mime = jenisBerkas(file);
  const dasarLokal = path.join(kerja, idDari(sumber));
  if (/^image\//.test(mime)) {
    const f = kompresFoto(file, dasarLokal);
    if (!f) { laporan.push({ nama, hasil: `dilewati (${mime} tidak terbaca)` }); return null; }
    const tgl = tanggalDari(nama, f.tanggal);
    const kunci = dasarKunci(tgl, sumber);
    const ocr = ketManual ? { teks: ketManual, calon: [] } : teksSpanduk(f.besar);
    if (!UJI) { r2Put(`yapida-media/f/${kunci}.jpg`, f.besar, { type: 'image/jpeg', cache: TEMBOLOK }); r2Put(`yapida-media/f/${kunci}_k.jpg`, f.kecil, { type: 'image/jpeg', cache: TEMBOLOK }); }
    laporan.push({ nama, hasil: `foto ${f.w}×${f.h}, ${kb(f.asli)} → ${kb(f.jadi)}`, ket: ocr.teks, calon: ocr.calon });
    return { tgl, nama, spanduk: ketManual ? '' : ocr.teks, b: { f: `${kunci}.jpg`, k: `${kunci}_k.jpg`, ...(ocr.teks ? { ket: ocr.teks } : {}) } };
  }
  if (/^video\//.test(mime) || infoVideo(file)) {
    const v = kompresVideo(file, `${dasarLokal}.mp4`);
    if (!v) { laporan.push({ nama, hasil: `dilewati (${mime} tidak terbaca)` }); return null; }
    const tgl = tanggalDari(nama, v.tanggal);
    const kunci = dasarKunci(tgl, sumber);
    const p = posterVideo(v.file, `${dasarLokal}-sampul`, v.dur);
    if (!p) { laporan.push({ nama, hasil: 'dilewati (sampul gagal dibuat)' }); return null; }
    const kunciSampul = dasarKunci(tgl, `${sumber}:sampul`);
    const ocr = ketManual ? { teks: ketManual, calon: [] } : teksSpanduk(p.besar);
    if (!UJI) {
      r2Put(`yapida-media/f/${kunci}.mp4`, v.file, { type: 'video/mp4', cache: 'public, max-age=31536000' });
      r2Put(`yapida-media/f/${kunciSampul}.jpg`, p.besar, { type: 'image/jpeg', cache: TEMBOLOK });
      r2Put(`yapida-media/f/${kunciSampul}_k.jpg`, p.kecil, { type: 'image/jpeg', cache: TEMBOLOK });
    }
    laporan.push({ nama, hasil: `video ${v.w}×${v.h} ${v.dur.toFixed(1)} dtk, ${kb(v.asli)} → ${kb(v.jadi)}${v.ganti ? '' : ' (asli dipertahankan, faststart)'}`, ket: ocr.teks, calon: ocr.calon });
    return { tgl, nama, spanduk: ketManual ? '' : ocr.teks, b: { f: `${kunciSampul}.jpg`, k: `${kunciSampul}_k.jpg`, v: `${kunci}.mp4`, ...(v.dur > 0 ? { d: Math.round(v.dur) } : {}), ...(ocr.teks ? { ket: ocr.teks } : {}) } };
  }
  laporan.push({ nama, hasil: `dilewati (${mime})` });
  return null;
}

/* ── utama ─────────────────────────────────────────────────────────────────────────────────────────────────── */

/** Album → antrean impor/galeri/<slug>.json (Worker menggabungkannya tiap menit lewat simpan()). */
function tulisAntrean(kerja, album, hasil, laporanAlbum) {
  hasil.sort((a, b) => a.tgl.localeCompare(b.tgl) || a.nama.localeCompare(b.nama, 'id', { numeric: true }));
  // Deskripsi album dari spanduk: baris yang paling sering terbaca di foto-foto album itu.
  const hitung = new Map();
  for (const x of hasil) if (x.spanduk) hitung.set(x.spanduk, (hitung.get(x.spanduk) ?? 0) + 1);
  const [spanduk] = [...hitung.entries()].sort((a, b) => b[1] - a[1])[0] ?? [''];
  // Keterangan butir yang sama persis dengan deskripsi album tidak diulang di setiap foto.
  const butir = hasil.map((x) => (spanduk && x.b.ket === spanduk && (hitung.get(spanduk) ?? 0) > 1 ? (({ ket, ...r }) => r)(x.b) : x.b));
  const slug = slugify(album.judul) || 'album';
  const antrean = { judul: album.judul, unit: album.unit, ...(album.tempat ? { tempat: album.tempat } : {}), ...(spanduk ? { ket: spanduk } : {}), tanggal: hasil[0].tgl, butir, sumber: album.sumber, at: new Date().toISOString() };
  laporanAlbum.push(`- **${album.judul}** — ${hasil.length} butir (${hasil.filter((x) => x.b.v).length} video), lembaga: ${album.unit === 'otomatis' ? 'dikenali dari judul' : album.unit}, deskripsi spanduk: ${spanduk ? `„${spanduk}“` : '-'}`);
  if (UJI) return;
  const f = path.join(kerja, `antrean-${slug}.json`);
  fs.writeFileSync(f, JSON.stringify(antrean));
  r2Put(`yapida-data/impor/galeri/${slug}.json`, f, { type: 'application/json' });
}

async function main() {
  if (!folderId && !tambahan) throw new Error('beri --folder <tautan Drive> atau --tambahan <folder>');
  const kerja = tempatKerja('impor-galeri');
  const manifesKey = `yapida-data/impor/selesai/${folderId || slugify(judul)}.json`;
  const manifesFile = path.join(kerja, 'manifes.json');
  const manifes = !UJI && r2Get(manifesKey, manifesFile) ? JSON.parse(fs.readFileSync(manifesFile, 'utf8')) : { butir: {} };
  const laporan = [];
  const laporanAlbum = [];
  const namaDrive = new Set();

  if (folderId) {
    // Satu album per folder (pemilik, 29 Nov 2026: „Di dalam gdrive jg ada 3 folder, ini bikin galerinya“): judul = nama
    // folder; berkas lepas di folder utama = album bernama folder utama. Lembaga dikenali Worker dari judul („… MTs Al-Huda“).
    const berkas = await daftarFolder(folderId);
    const album = new Map();
    for (const b of berkas) { const a = album.get(b.folder.id) ?? { folder: b.folder, isi: [] }; a.isi.push(b); album.set(b.folder.id, a); }
    console.log(`Folder Drive ${folderId}: ${berkas.length} berkas dalam ${album.size} folder → ${[...album.values()].map((a) => `${a.folder.nama || '(tanpa nama)'} (${a.isi.length})`).join(', ')}`);
    for (const { folder, isi } of album.values()) {
      const judulAlbum = rapikanJudul(albumArg ? (folder.id === folderId ? albumArg : `${albumArg} — ${folder.nama}`) : folder.nama || judul);
      const hasil = [];
      for (const [n, b] of isi.entries()) {
        namaDrive.add(b.nama.toLowerCase());
        const sumber = `drive:${b.id}`;
        if (manifes.butir[sumber]) { hasil.push(manifes.butir[sumber]); laporan.push({ nama: `${judulAlbum} / ${b.nama}`, hasil: 'sudah diimpor sebelumnya' }); continue; }
        const lokal = path.join(kerja, `unduh-${n}${path.extname(b.nama).toLowerCase().replace(/[^.a-z0-9]/g, '')}`);
        if (!unduh(b.id, lokal)) { laporan.push({ nama: `${judulAlbum} / ${b.nama}`, hasil: 'GAGAL diunduh' }); continue; }
        try {
          const r = olah(lokal, b.nama, sumber, kerja, laporan);
          if (r) { hasil.push(r); manifes.butir[sumber] = r; }
        } catch (e) { laporan.push({ nama: `${judulAlbum} / ${b.nama}`, hasil: `GAGAL diolah: ${String(e.message).slice(0, 160)}` }); }
        fs.rmSync(lokal, { force: true });
      }
      if (hasil.length) tulisAntrean(kerja, { judul: judulAlbum, unit, sumber: `https://drive.google.com/drive/folders/${folder.id}` }, hasil, laporanAlbum);
    }
  }
  if (tambahan && fs.existsSync(tambahan)) {
    // keterangan.json (opsional): { "<nama berkas>": "keterangan" } untuk berkas tanpa spanduk. Album = --judul.
    const ketFile = path.join(tambahan, 'keterangan.json');
    const ketManual = fs.existsSync(ketFile) ? JSON.parse(fs.readFileSync(ketFile, 'utf8')) : {};
    const hasil = [];
    for (const nama of fs.readdirSync(tambahan).sort()) {
      const file = path.join(tambahan, nama);
      if (nama.startsWith('.') || /\.(md|json)$/i.test(nama)) continue;
      const bersih = nama.replace(/^[0-9a-f]{8}-/, '');
      if (namaDrive.has(bersih.toLowerCase())) { laporan.push({ nama, hasil: 'sudah ada di folder Drive' }); continue; }
      let isi;
      try { isi = fs.readFileSync(file); } catch { continue; } // folder atau berkas yang hilang
      const sumber = `berkas:${createHash('sha256').update(isi).digest('hex').slice(0, 32)}`;
      if (manifes.butir[sumber]) { hasil.push(manifes.butir[sumber]); continue; }
      try {
        const r = olah(file, bersih, sumber, kerja, laporan, String(ketManual[bersih] ?? ketManual[nama] ?? '').slice(0, 200));
        if (r) { hasil.push(r); manifes.butir[sumber] = r; }
      } catch (e) { laporan.push({ nama, hasil: `GAGAL diolah: ${String(e.message).slice(0, 160)}` }); }
    }
    if (hasil.length) tulisAntrean(kerja, { judul, unit, tempat, sumber: 'berkas kiriman pemilik' }, hasil, laporanAlbum);
  }

  console.log('\nRingkasan berkas:');
  for (const l of laporan) console.log(`- ${l.nama}: ${l.hasil}${l.ket ? ` · keterangan: „${l.ket}“` : ''}${l.calon?.length ? ` · terbaca: ${l.calon.join(' | ')}` : ''}`);
  console.log(`\nAlbum:\n${laporanAlbum.join('\n')}`);
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, [`## Impor galeri yapida.sch.id${UJI ? ' (uji, tanpa menulis)' : ''}`, '', ...laporanAlbum, '', '| Berkas | Hasil | Keterangan (spanduk) |', '|---|---|---|',
      ...laporan.map((l) => `| ${l.nama.replace(/\|/g, '/')} | ${l.hasil} | ${(l.ket ?? '').replace(/\|/g, '/')} |`), ''].join('\n'));
  }
  if (UJI) return;
  fs.writeFileSync(manifesFile, JSON.stringify(manifes));
  r2Put(manifesKey, manifesFile, { type: 'application/json' });
  console.log('Antrean ditulis — Worker menggabungkannya ke album dalam ±1 menit (5 album per menit).');
}

main().catch((e) => { console.error(String(e.stack ?? e).slice(0, 600)); process.exit(1); });
