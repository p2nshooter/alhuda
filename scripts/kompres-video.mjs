#!/usr/bin/env node
/**
 * Mesin kompres video yapida.sch.id (pemilik, 29 Nov 2026: „mesin kompres otomatis … tanpa mengurangi kualitas“).
 *
 * Video yang diunggah lewat portal dialirkan Worker apa adanya ke R2 yapida-media `f/<tahun>/<bulan>/<id>.mp4` dan
 * diantrekan dengan penanda kosong `q/kompres/<kunci>`. Mesin ini (GitHub Actions, tiap jam) mengambil antrean,
 * mengubahnya ke H.264 + faststart (scripts/media-runner.mjs kompresVideo), lalu menaruh hasilnya di KUNCI YANG SAMA —
 * album tidak perlu diubah. Hasil dipakai hanya bila lebih kecil atau bila aslinya tidak bisa diputar semua peramban
 * (HEVC dari iPhone, MOV…); bila tidak, aslinya tetap. WebM dibiarkan (sudah efisien). Penanda dihapus setelahnya.
 * ENV: CLOUDFLARE_API_KEY (+ CLOUDFLARE_EMAIL), CLOUDFLARE_ACCOUNT_ID
 */
import fs from 'node:fs';
import path from 'node:path';
import { kompresVideo, r2Del, r2Get, r2List, r2Put, tempatKerja } from './media-runner.mjs';

const ANTRE = 'q/kompres/';
const VIDEO_RE = /^\d{4}\/\d{2}\/[0-9a-z]{16,40}\.(mp4|webm)$/;
const kb = (n) => `${Math.round(n / 1024).toLocaleString('id-ID')} KB`;

async function main() {
  const kerja = tempatKerja('kompres-video');
  const antre = (await r2List('yapida-media', ANTRE)).map((o) => o.key.slice(ANTRE.length)).filter((k) => VIDEO_RE.test(k));
  console.log(`Antrean kompres: ${antre.length} video`);
  for (const kunci of antre.slice(0, 40)) {
    const masuk = path.join(kerja, 'masuk');
    const keluar = path.join(kerja, 'keluar.mp4');
    fs.rmSync(masuk, { force: true }); fs.rmSync(keluar, { force: true });
    try {
      if (kunci.endsWith('.webm')) { console.log(`- ${kunci}: WebM dibiarkan`); r2Del(`yapida-media/${ANTRE}${kunci}`); continue; }
      if (!r2Get(`yapida-media/f/${kunci}`, masuk)) { console.log(`- ${kunci}: berkas sudah tidak ada`); r2Del(`yapida-media/${ANTRE}${kunci}`); continue; }
      const v = kompresVideo(masuk, keluar);
      if (!v) { console.log(`- ${kunci}: bukan video yang bisa dibaca — dibiarkan`); r2Del(`yapida-media/${ANTRE}${kunci}`); continue; }
      // Selalu ditulis ulang: kodekan ulang yang lebih kecil, atau salinan asli dengan indeks di depan (faststart) agar
      // video langsung main tanpa menunggu seluruh berkas terunduh.
      r2Put(`yapida-media/f/${kunci}`, keluar, { type: 'video/mp4', cache: 'public, max-age=31536000' });
      console.log(`- ${kunci}: ${kb(v.asli)} → ${kb(v.jadi)} (${v.w}×${v.h}, ${v.dur.toFixed(1)} dtk, ${v.ganti ? 'H.264 baru' : 'asli + faststart'})`);
      r2Del(`yapida-media/${ANTRE}${kunci}`);
    } catch (e) {
      console.log(`- ${kunci}: GAGAL ${String(e.message).slice(0, 200)} — dicoba lagi pada putaran berikutnya`);
    }
  }
}

main().catch((e) => { console.error(String(e.stack ?? e).slice(0, 600)); process.exit(1); });
