/* Uji layar aplikasi kelas di Chromium sungguhan (ponsel 360 dan komputer 1366): semua halaman guru dan siswa terbuka tanpa galat
 * konsol, tanpa luapan mendatar, dan pintunya bekerja. Semua nama dan sandi karangan.  bash test/run-kelas.sh */
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const PORT = process.env.PORT || '8797', ASAL = `http://4mi.localhost:${PORT}`, OUT = process.env.OUT || 'e2e-kelas';
fs.mkdirSync(OUT, { recursive: true });
let gagal = 0, jumlah = 0;
const ok = (c, n, d = '') => { jumlah += 1; if (!c) { gagal += 1; console.log(`FAIL  ${n}: ${String(d).slice(0, 220)}`); } };
const LAYAR = { hp: { width: 360, height: 740 }, pc: { width: 1366, height: 860 } };
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const galat = [];
async function orang() {
  const ctx = await browser.newContext({ viewport: LAYAR.hp, locale: 'id-ID', timezoneId: 'Asia/Jakarta' }), page = await ctx.newPage();
  page.on('pageerror', (e) => galat.push(`${page.url()}: ${e.message.slice(0, 160)}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/net::|ERR_/.test(m.text())) galat.push(`${page.url()}: ${m.text().slice(0, 160)}`); });
  page.on('response', (r) => { if (r.status() >= 500) galat.push(`HTTP ${r.status()} ${r.url()}`); });
  page.on('dialog', (d) => d.accept());
  return page;
}
const luap = (p) => p.evaluate(() => {
  const w = document.documentElement.clientWidth;
  if (document.documentElement.scrollWidth <= w + 1) return '';
  const x = [...document.querySelectorAll('body *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.right > w + 1 && getComputedStyle(e).position !== 'fixed'; }).slice(0, 4).map((e) => `${e.tagName}.${String(e.className).slice(0, 40)}`);
  return `${document.documentElement.scrollWidth}/${w} ${x.join(' ')}`;
});
async function lihat(page, siapa, jalur) {
  for (const [l, v] of Object.entries(LAYAR)) {
    await page.setViewportSize(v);
    const r = await page.goto(ASAL + jalur, { waitUntil: 'load' });
    ok(r.status() === 200, `${siapa} ${l} ${jalur}: 200`, r.status());
    const lebih = await luap(page); ok(!lebih, `${siapa} ${l} ${jalur}: tanpa luapan`, lebih);
    ok((await page.locator('h1').count()) >= 1 || /cetak|kartu/.test(jalur), `${siapa} ${l} ${jalur}: ada judul`);
    await page.screenshot({ path: `${OUT}/${siapa}-${l}-${jalur.replace(/^\/(kelas|belajar)?\/?/, '').replace(/[^a-z0-9]+/gi, '_') || 'depan'}.jpg`, type: 'jpeg', quality: 60, fullPage: true });
  }
}
const isi = async (page, o) => { for (const [n, v] of Object.entries(o)) await page.locator(`[name="${n}"]`).first().fill(v); };
const kirim = (page, t) => Promise.all([page.waitForNavigation({ waitUntil: 'load' }), t.click()]);
const pola = (h) => h.replace(/([?&][\w-]+=)[^&]*/g, '$1*').replace(/\/(?:a\d+|m[a-z]*\d[a-z0-9]*|[bp]-[\w-]+)(?=\/|$)/g, '/:id');
async function telusuri(page, siapa, awal, antre, maks) {
  const sudah = new Set();
  while (antre.length && sudah.size < maks) {
    const j = antre.shift(); if (sudah.has(j)) continue; sudah.add(j);
    await lihat(page, siapa, j);
    const taut = await page.$$eval(`a[href^="${awal}"]`, (a) => a.filter((x) => !x.hasAttribute('download')).map((x) => x.getAttribute('href').split('#')[0]));
    for (const h of taut) if (h && !/unduh|contoh|keluar/.test(h) && ![...sudah, ...antre].some((d) => pola(d) === pola(h))) antre.push(h);
  }
  return sudah;
}

const g = await orang();
await lihat(g, 'pintu', '/'); await lihat(g, 'pintu', '/?sebagai=guru');
await isi(g, { pin: '010203' }); await kirim(g, g.locator('form button.tbl').first());
ok(new URL(g.url()).pathname === '/kelas', 'guru masuk dengan PIN', g.url());
const guru = await telusuri(g, 'guru', '/kelas', ['/kelas', '/kelas/panduan', '/kelas/siswa/unggah', '/kelas/jadwal?ubah=1', '/kelas/materi/baru', '/kelas/tugas/baru', '/kelas/soal/baru', '/kelas/siswa/kartu'], 60);
ok(guru.size >= 18, 'halaman guru yang terjangkau dari menu', guru.size);

const s = await orang();
await s.goto(`${ASAL}/`); await isi(s, { nisn: '111', sandi: 'SATU11' }); await kirim(s, s.locator('form button.tbl').first());
ok(new URL(s.url()).pathname === '/belajar', 'siswa masuk dengan NISN', s.url());
const siswa = await telusuri(s, 'siswa', '/belajar', ['/belajar', '/belajar/panduan'], 40);
ok(siswa.size >= 8, 'halaman siswa yang terjangkau dari menu', siswa.size);

/* ── panduan: langkah maju, ditutup, dan bisa diputar lagi ── */
for (const [p, j, n] of [[g, '/kelas/panduan', 'guru'], [s, '/belajar/panduan', 'siswa']]) {
  await p.setViewportSize(LAYAR.hp); await p.goto(ASAL + j);
  const awal = await p.locator('[data-pdk-judul]').innerText();
  await p.click('[data-pdk-lanjut]'); ok((await p.locator('[data-pdk-judul]').innerText()) !== awal, `panduan ${n}: langkah berikutnya`);
  await p.click('[data-pdk-mundur]'); ok((await p.locator('[data-pdk-judul]').innerText()) === awal, `panduan ${n}: langkah sebelumnya`);
  await p.locator('[data-pdk-langkah]').nth(2).click(); ok((await p.locator('[data-pdk-langkah][aria-current]').count()) === 1, `panduan ${n}: lompat ke langkah`);
}

/* ── tema gelap ── */
for (const [p, j, n] of [[g, '/kelas', 'guru'], [s, '/belajar', 'siswa'], [g, '/kelas/panduan', 'panduan']]) { await p.evaluate(() => localStorage.clear()); await p.emulateMedia({ colorScheme: 'dark' }); await p.setViewportSize(LAYAR.hp); await p.goto(ASAL + j); await p.screenshot({ path: `${OUT}/gelap-${n}.jpg`, type: 'jpeg', quality: 60, fullPage: true }); }

ok(!galat.length, 'tanpa galat konsol dan tanpa jawaban 5xx', galat.slice(0, 4).join(' | '));
await browser.close();
console.log(gagal ? `${gagal} dari ${jumlah} gagal` : `aplikasi kelas: ${jumlah} pemeriksaan layar lulus (${guru.size} halaman guru, ${siswa.size} halaman siswa)`);
process.exit(gagal ? 1 : 0);
