/**
 * Katalog buku Islam dari IslamHouse.com (Islamic Content Service Association in Languages — tim yang sama dengan
 * QuranEnc dan HadeethEnc) → data-ulyah/data/islamhouse-buku-<bahasa>.json.gz.
 *
 * Pemilik (7 Des 2026): „Ambil data kitab2 muslim dari link di screen shoot, buka web nya“ — tautan dari surat tim
 * IslamHouse (dev.islamiccontent.org). Syarat mereka: konten boleh diunduh, diterbitkan ulang dan dipakai di situs
 * maupun aplikasi (komersial atau tidak) selama teksnya tidak diubah dan sumbernya disebut. Karena itu setiap buku
 * menyimpan tautan sumber aslinya, dan judul/penulis disalin apa adanya.
 *
 *   node scripts/ambil-islamhouse.mjs [--bahasa=id] [--jenis=books]
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const DIR = dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const BAHASA = arg('bahasa', 'id');
const JENIS = arg('jenis', 'books');
// public key published in IslamHouse's own API documentation
const API = 'https://api3.islamhouse.com/v3/paV29H2gm56kvLPy';
const tunggu = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function ambil(url) {
  for (let i = 1; i <= 4; i++) {
    try {
      const r = await fetch(url, { headers: { 'user-agent': 'yapida-pustaka/1 (+https://yapida.sch.id)' }, signal: AbortSignal.timeout(45000) });
      if (r.ok) { const j = await r.json(); return j?.error ? null : j; }
      if (r.status === 404) return null;
    } catch {}
    await tunggu(2000 * i);
  }
  throw new Error(`gagal: ${url}`);
}
const bersih = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const ada = (s) => (s && s !== 'None' ? bersih(s) : '');
// some entries carry a whole book in full_description; the catalogue keeps a short excerpt and links to the source
const cuplik = (s, n = 600) => (s.length <= n ? s : s.slice(0, s.lastIndexOf(' ', n) > n / 2 ? s.lastIndexOf(' ', n) : n) + ' …');
const namaPenulis = new Map();
async function penulis(p) {
  if (p.title) return bersih(p.title);
  if (!p.api_url || !/^https:\/\/api3\.islamhouse\.com\//.test(p.api_url)) return '';
  if (!namaPenulis.has(p.id)) {
    // a name not yet translated is given in Arabic, as the source has it
    let a = await ambil(p.api_url).catch(() => null);
    if (!a?.title) a = await ambil(p.api_url.replace(/\/[a-z]{2}\/json$/, '/ar/json')).catch(() => null);
    namaPenulis.set(p.id, bersih(a?.title || ''));
    await tunggu(150);
  }
  return namaPenulis.get(p.id);
}
const tanggal = (t) => (t ? new Date(t * 1000).toISOString().slice(0, 10) : null);

const daftar = [];
for (let hal = 1; ; hal++) {
  const j = await ambil(`${API}/main/${JENIS}/${BAHASA}/${BAHASA}/${hal}/50/json`);
  const xs = j?.data || [];
  daftar.push(...xs);
  if (xs.length < 50 || hal >= (j?.links?.pages_number || hal)) break;
  await tunggu(300);
}
console.log(`${JENIS} (${BAHASA}): ${daftar.length} judul`);

const buku = [];
for (const x of daftar) {
  const d = await ambil(`${API}/main/get-item/${x.id}/${BAHASA}/json`).catch(() => null);
  const src = d || x;
  buku.push({
    id: src.id,
    judul: bersih(src.title),
    deskripsi: cuplik(ada(src.description) || ada(src.full_description)),
    sampul: src.image || null,
    penulis: (await Promise.all((src.prepared_by || []).map(async (p) => ({ nama: await penulis(p), peran: p.kind || p.type })))).filter((p) => p.nama),
    bahasaSumber: src.source_language || null,
    bahasa: (src.locales || []).filter(Boolean),
    lampiran: (src.attachments || []).map((a) => ({ url: a.url, jenis: a.extension_type, ukuran: a.size, keterangan: bersih(a.description) })).filter((a) => a.url),
    ditambah: tanggal(src.add_date),
    diperbarui: tanggal(src.update_date),
    sumberUrl: `https://islamhouse.com/${BAHASA}/${JENIS}/${src.id}/`,
  });
  await tunggu(250);
}

const keluar = join(DIR, '..', 'data-ulyah', 'data', `islamhouse-${JENIS === 'books' ? 'buku' : JENIS}-${BAHASA}.json.gz`);
mkdirSync(dirname(keluar), { recursive: true });
writeFileSync(keluar, gzipSync(JSON.stringify({
  sumber: 'IslamHouse.com — Islamic Content Service Association in Languages',
  sumberUrl: 'https://islamhouse.com',
  syarat: 'Boleh diunduh, diterbitkan ulang dan dipakai di situs/aplikasi selama teks tidak diubah dan sumber disebut (dev.islamiccontent.org).',
  diambil: new Date().toISOString().slice(0, 10),
  bahasa: BAHASA,
  jumlah: buku.length,
  buku,
})));
console.log(`${buku.length} buku → ${keluar} (${buku.reduce((a, b) => a + b.lampiran.length, 0)} lampiran)`);
