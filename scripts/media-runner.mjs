/**
 * Alat bersama mesin media yapida di GitHub Actions (impor Google Drive & kompres video). Berjalan di runner, BUKAN di
 * Worker: butuh ffmpeg/ffprobe, ImageMagick, jpegtran (opsional) dan tesseract (opsional, untuk keterangan dari spanduk).
 *
 * Aturan tetap pemilik: semua berkas & data di R2 (yapida-media, yapida-data) — tidak pernah D1.
 * Kompres "tanpa mengurangi kualitas":
 *   - Foto JPEG ≤ 2560 px dan orientasinya lurus → jpegtran tanpa rugi (hanya metadata/EXIF dibuang, susunan dioptimalkan).
 *   - Foto lebih besar / PNG / HEIC / berputar → diluruskan, sisi terpanjang 2560 px, JPEG mutu 88 (4:2:0, progresif).
 *   - Versi kecil 640 px mutu 80 untuk kisi album (`_k.jpg`).
 *   - Video → H.264 High CRF 22 preset slow, sisi terpanjang ≤ 1920 px, AAC 128 kb/s, faststart (langsung putar);
 *     hasil dipakai hanya bila lebih kecil — atau bila aslinya tidak bisa diputar semua peramban (HEVC, MOV, 3GP…).
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const B32 = '0123456789abcdefghjkmnpqrstvwxyz';
/** Id berkas tetap dari id sumbernya → impor ulang tidak menggandakan (cocok dengan BERKAS_RE di src/data/koleksi.ts). */
export function idDari(sumber) {
  const h = createHash('sha256').update(`yapida-impor:${sumber}`).digest();
  let s = '';
  for (let i = 0; i < 24; i += 1) s += B32[h[i] % 32];
  return s;
}

export const ada = (cmd) => spawnSync('sh', ['-c', `command -v ${cmd}`], { stdio: 'ignore' }).status === 0;
const jalan = (cmd, args, opt = {}) => execFileSync(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024, ...opt });
const ukuran = (f) => fs.statSync(f).size;

/* ── R2 lewat wrangler (token CLOUDFLARE_API_KEY (+ CLOUDFLARE_EMAIL)) & REST API Cloudflare ─────────────────────────────────────── */

const WRANGLER = ['--yes', 'wrangler@4.156.1'];
export function r2Put(bucketKey, file, { type, cache } = {}) {
  const args = [...WRANGLER, 'r2', 'object', 'put', bucketKey, '--file', file, '--remote'];
  if (type) args.push('--content-type', type);
  if (cache) args.push('--cache-control', cache);
  for (let i = 0; ; i += 1) {
    try { jalan('npx', args); return; } catch (e) { if (i >= 3) throw new Error(`r2 put ${bucketKey}: ${String(e.stderr ?? e.message).slice(0, 300)}`); }
  }
}
export function r2Get(bucketKey, file) {
  try { jalan('npx', [...WRANGLER, 'r2', 'object', 'get', bucketKey, '--file', file, '--remote']); return fs.existsSync(file) && ukuran(file) > 0; } catch { return false; }
}
export function r2Del(bucketKey) {
  try { jalan('npx', [...WRANGLER, 'r2', 'object', 'delete', bucketKey, '--remote']); } catch { /* sudah tidak ada */ }
}
export async function r2List(bucket, prefix) {
  const out = [];
  let cursor = '';
  for (let hal = 0; hal < 20; hal += 1) {
    const u = `https://api.cloudflare.com/client/v4/accounts/${process.env.CLOUDFLARE_ACCOUNT_ID}/r2/buckets/${bucket}/objects?per_page=1000&prefix=${encodeURIComponent(prefix)}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`;
    const r = await fetch(u, { headers: { 'X-Auth-Email': process.env.CLOUDFLARE_EMAIL ?? '', 'X-Auth-Key': process.env.CLOUDFLARE_API_KEY ?? '' } });
    const j = await r.json().catch(() => ({}));
    if (!j.success) throw new Error(`r2 list ${bucket}/${prefix}: ${JSON.stringify(j.errors ?? r.status).slice(0, 200)}`);
    for (const o of j.result ?? []) out.push({ key: o.key, size: o.size });
    cursor = j.result_info?.cursor ?? '';
    if (!cursor || !j.result_info?.is_truncated) break;
  }
  return out;
}

/* ── foto ────────────────────────────────────────────────────────────────────────────────────────────────────── */

export function infoFoto(file) {
  try {
    const [w, h, o, fmt, tgl] = String(jalan('identify', ['-format', '%w|%h|%[EXIF:Orientation]|%m|%[EXIF:DateTimeOriginal]\n', `${file}[0]`])).split('\n')[0].split('|');
    return { w: Number(w), h: Number(h), orientasi: Number(o) || 1, format: fmt, tanggal: /^\d{4}:\d{2}:\d{2}/.test(tgl ?? '') ? tgl.slice(0, 10).replace(/:/g, '-') : '' };
  } catch { return null; }
}

/** Foto → { besar, kecil } (JPEG). Mengembalikan null bila bukan foto yang bisa dibaca. */
export function kompresFoto(masuk, keluarDasar) {
  let src = masuk;
  if (/heic|heif/i.test(String(jalan('file', ['-b', '--mime-type', masuk])))) {
    if (!ada('heif-convert')) return null;
    src = `${keluarDasar}.heic.jpg`;
    jalan('heif-convert', ['-q', '95', masuk, src]);
  }
  const i = infoFoto(src);
  if (!i || !i.w) return null;
  const besar = `${keluarDasar}.jpg`;
  const kecil = `${keluarDasar}_k.jpg`;
  const lurus = i.orientasi === 1;
  if (i.format === 'JPEG' && lurus && Math.max(i.w, i.h) <= 2560 && ada('jpegtran')) {
    jalan('jpegtran', ['-copy', 'none', '-optimize', '-progressive', '-outfile', besar, src]);
  } else {
    jalan('convert', [`${src}[0]`, '-auto-orient', '-strip', '-resize', '2560x2560>', '-sampling-factor', '4:2:0', '-quality', '88', '-interlace', 'JPEG', '-colorspace', 'sRGB', besar]);
    // JPEG kecil yang ternyata membesar karena dikodekan ulang → pakai salinan tanpa rugi bila bisa.
    if (i.format === 'JPEG' && lurus && Math.max(i.w, i.h) <= 2560 && ukuran(besar) > ukuran(src)) fs.copyFileSync(src, besar);
  }
  jalan('convert', [besar, '-strip', '-resize', '640x640>', '-sampling-factor', '4:2:0', '-quality', '80', '-interlace', 'JPEG', kecil]);
  if (ukuran(kecil) > 600 * 1024) jalan('convert', [besar, '-strip', '-resize', '480x480>', '-quality', '70', kecil]);
  const j = infoFoto(besar);
  return { besar, kecil, w: j?.w ?? i.w, h: j?.h ?? i.h, tanggal: i.tanggal, asli: ukuran(masuk), jadi: ukuran(besar) };
}

/* ── keterangan dari spanduk/banner (OCR) ───────────────────────────────────────────────────────────────────────── */

const KATA = /^[A-Za-zÀ-ÿ0-9'’.,:&/()-]{2,}$/;
/** Baris teks paling yakin dari foto (spanduk, papan nama). Kosong bila tidak ada teks yang jelas. */
export function teksSpanduk(foto) {
  if (!ada('tesseract')) return { teks: '', calon: [] };
  let tsv = '';
  try {
    const abu = `${foto}.ocr.png`;
    jalan('convert', [foto, '-resize', '2000x2000>', '-colorspace', 'Gray', '-normalize', abu]);
    tsv = String(jalan('tesseract', [abu, 'stdout', '-l', 'ind+eng', '--psm', '11', 'tsv']));
    fs.rmSync(abu, { force: true });
  } catch { return { teks: '', calon: [] }; }
  const baris = new Map();
  for (const l of tsv.split('\n').slice(1)) {
    const c = l.split('\t');
    if (c.length < 12) continue;
    const conf = Number(c[10]);
    const w = (c[11] ?? '').trim();
    if (!w || conf < 70 || !KATA.test(w) || !/[A-Za-z]/.test(w)) continue;
    const k = `${c[2]}-${c[3]}-${c[4]}`;
    const b = baris.get(k) ?? { kata: [], conf: 0, top: Number(c[7]), tinggi: 0 };
    b.kata.push(w); b.conf += conf; b.tinggi = Math.max(b.tinggi, Number(c[9]));
    baris.set(k, b);
  }
  const calon = [...baris.values()]
    .map((b) => ({ teks: b.kata.join(' '), conf: b.conf / b.kata.length, top: b.top, tinggi: b.tinggi, n: b.kata.length }))
    .filter((b) => b.n >= 2 && b.teks.replace(/[^A-Za-z]/g, '').length >= 8 && b.conf >= 78
      && b.teks.split(' ').filter((x) => x.replace(/[^A-Za-z]/g, '').length >= 3).length / b.n >= 0.6 && /[aeiou]/i.test(b.teks))
    .sort((a, b) => b.tinggi * b.conf - a.tinggi * a.conf);
  const pilih = calon.slice(0, 2).sort((a, b) => a.top - b.top).map((b) => b.teks);
  return { teks: rapikanJudul(pilih.join(' — ')), calon: calon.slice(0, 5).map((b) => `${b.teks} (${Math.round(b.conf)}%)`) };
}

const KECIL = new Set(['dan', 'di', 'ke', 'dari', 'yang', 'untuk', 'pada', 'dengan', 'atau', 'the', 'of', 'and']);
/** "RENOVASI MASJID JAMI' AL-HUDA" → "Renovasi Masjid Jami' Al-Huda". Teks campuran dibiarkan. */
export function rapikanJudul(s) {
  const t = String(s).replace(/\s+/g, ' ').trim().slice(0, 200);
  if (t !== t.toUpperCase()) return t;
  return t.toLowerCase().split(' ').map((w, i) => (i && KECIL.has(w) ? w : w.replace(/(^|[-'’(])([a-zà-ÿ])/g, (_, a, b) => a + b.toUpperCase()))).join(' ');
}

/* ── video ───────────────────────────────────────────────────────────────────────────────────────────────────── */

export function infoVideo(file) {
  try {
    const j = JSON.parse(String(jalan('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file])));
    const v = (j.streams ?? []).find((s) => s.codec_type === 'video');
    if (!v) return null;
    const a = (j.streams ?? []).find((s) => s.codec_type === 'audio');
    return { codec: v.codec_name, w: v.width, h: v.height, audio: a?.codec_name ?? '', dur: Number(j.format?.duration) || 0, format: j.format?.format_name ?? '', tanggal: String(j.format?.tags?.creation_time ?? '').slice(0, 10) };
  } catch { return null; }
}

/** Video → MP4 H.264 faststart. Mengembalikan { file, dur, w, h, asli, jadi, ganti } atau null bila bukan video. */
export function kompresVideo(masuk, keluar) {
  const i = infoVideo(masuk);
  if (!i) return null;
  const skala = "scale='if(gt(iw,ih),trunc(min(1920,iw)/2)*2,-2)':'if(gt(iw,ih),-2,trunc(min(1920,ih)/2)*2)'";
  jalan('ffmpeg', ['-y', '-v', 'error', '-i', masuk, '-map', '0:v:0', '-map', '0:a:0?', '-c:v', 'libx264', '-preset', 'slow', '-crf', '22', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-vf', skala, '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', keluar], { timeout: 3_600_000 });
  const cocokPeramban = i.codec === 'h264' && /mp4/.test(i.format) && (!i.audio || i.audio === 'aac');
  let ganti = true;
  if (cocokPeramban && ukuran(keluar) >= ukuran(masuk) * 0.95) {
    // Hasil tidak lebih kecil: pakai aslinya, hanya dipindah indeksnya ke depan (faststart) — tanpa kodekan ulang.
    jalan('ffmpeg', ['-y', '-v', 'error', '-i', masuk, '-map', '0', '-c', 'copy', '-movflags', '+faststart', keluar]);
    ganti = false;
  }
  const o = infoVideo(keluar) ?? i;
  return { file: keluar, dur: i.dur, w: o.w, h: o.h, asli: ukuran(masuk), jadi: ukuran(keluar), ganti, tanggal: i.tanggal };
}

/** Sampul video (bingkai detik ke-1 atau sepertiga durasi) → JPEG besar + kecil. */
export function posterVideo(video, keluarDasar, dur) {
  const t = Math.max(0, Math.min(1, (dur || 3) / 3)).toFixed(2);
  const bingkai = `${keluarDasar}.frame.jpg`;
  jalan('ffmpeg', ['-y', '-v', 'error', '-ss', t, '-i', video, '-frames:v', '1', '-q:v', '2', bingkai]);
  const r = kompresFoto(bingkai, keluarDasar);
  fs.rmSync(bingkai, { force: true });
  return r;
}

export const jenisBerkas = (file) => String(jalan('file', ['-b', '--mime-type', file])).trim();
export const tempatKerja = (nama) => { const d = path.join(process.env.RUNNER_TEMP || '/tmp', nama); fs.mkdirSync(d, { recursive: true }); return d; };
