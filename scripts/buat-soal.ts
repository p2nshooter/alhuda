/**
 * Bank Soal bawaan (perintah pemilik 37): berkas teks soal/<jenjang>/<…>.txt → aset Worker.
 *   public/assets/soal/indeks.json     daftar paket (tanpa kunci) — dibaca halaman publik & portal
 *   public/assets/soal/p/<id>.json     paket lengkap (kunci & pembahasan) — DIJAGA Worker (assets.run_worker_first),
 *                                      tidak pernah bisa diunduh langsung; dibaca server lewat binding ASSETS saja.
 * Paket yang galat format → pembangunan gagal (tidak ada paket rusak yang terpasang). Teks Arab ayat di soal Al-Qur'an
 * Hadis diperiksa dengan teks mushaf di public/assets/quran/s/<surah>.json (penanda „{{QS surah:ayat}}“).
 * Jalankan: npx tsx scripts/buat-soal.ts (ikut `npm run pustaka`).
 */
import fs from 'node:fs';
import path from 'node:path';
import { FORMAT, idBawaan, KURIKULUM_SOAL, judulPaket, namaMapelSoal, ringkasPaket, uraiSoal, type IndeksPaket, type Paket } from '../src/data/soal.ts';
import { KURIKULUM } from '../src/data/kurikulum.ts';
import { bahanLatihan, semuaNaskah } from './pelajaran.ts';
import { buatPaketMesin, kepalaMesin } from './mesin-soal.ts';
import { bacaBank, paketDariBank, Penjaga } from './bank-soal.ts';
import { SLOT_SOAL, kunciSlot, slugKurikulum } from '../src/data/soal.ts';

const AKAR = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SUMBER = path.join(AKAR, 'soal');
const KELUAR = path.join(AKAR, 'public', 'assets', 'soal');
const QURAN = path.join(AKAR, 'public', 'assets', 'quran', 's');

function semuaBerkas(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? semuaBerkas(path.join(dir, e.name)) : e.name.endsWith('.txt') ? [path.join(dir, e.name)] : [])).sort();
}

/** {{QS 105:1}} → teks Arab ayat dari mushaf di repo (tidak pernah diketik ulang dengan tangan). */
const ayatCache = new Map<number, { a: number; ar: string }[]>();
function sisipAyat(teks: string, berkas: string): string {
  return teks.replace(/\{\{QS (\d{1,3}):(\d{1,3})\}\}/g, (_m, s, a) => {
    const surah = Number(s);
    if (!ayatCache.has(surah)) {
      const f = path.join(QURAN, `${surah}.json`);
      if (!fs.existsSync(f)) throw new Error(`${berkas}: data surah ${surah} tidak ada`);
      ayatCache.set(surah, (JSON.parse(fs.readFileSync(f, 'utf8')) as { ayat: { a: number; ar: string }[] }).ayat);
    }
    const ayat = ayatCache.get(surah)!.find((x) => x.a === Number(a));
    if (!ayat) throw new Error(`${berkas}: QS ${surah}:${a} tidak ada`);
    return ayat.ar.trim();
  });
}

const berkas = semuaBerkas(SUMBER);
fs.rmSync(KELUAR, { recursive: true, force: true });
fs.mkdirSync(path.join(KELUAR, 'p'), { recursive: true });
const indeks: IndeksPaket[] = [];
const id = new Set<string>();
let galat = 0, butir = 0;
for (const f of berkas) {
  const rel = path.relative(AKAR, f);
  let teks = fs.readFileSync(f, 'utf8');
  try { teks = sisipAyat(teks, rel); } catch (e) { console.error(String(e)); galat += 1; continue; }
  const h = uraiSoal(teks);
  if (!h.paket) { console.error(`✗ ${rel}\n  ${h.galat.join('\n  ')}`); galat += 1; continue; }
  // Nama mapel seragam dengan kurikulum („SKI“, „Al-Qur'an Hadis“ → „Sejarah Kebudayaan Islam“, „Al-Qur’an Hadis“).
  // id tetap dari nama lama (hasil siswa & salinan guru merujuk id ini).
  const idLama = idBawaan(h.paket);
  const mk = h.paket.jenjang === 'ra' ? undefined : KURIKULUM[h.paket.jenjang].mapel.find((x) => x.slug === slugKurikulum(h.paket!.mapel));
  if (mk && h.paket.mapel !== namaMapelSoal(mk.nama)) {
    const judulLama = judulPaket(h.paket);
    h.paket.mapel = namaMapelSoal(mk.nama);
    if (h.paket.judul === judulLama) h.paket.judul = judulPaket(h.paket);
  }
  const p: Paket = { ...h.paket, id: idLama, status: 'tayang' };
  if (id.has(p.id)) { console.error(`✗ ${rel}: paket ganda ${p.id}`); galat += 1; continue; }
  id.add(p.id);
  if (h.peringatan.length && p.jenjang !== 'ra') { console.error(`✗ ${rel}: format baku ${FORMAT.pg}/${FORMAT.jodoh}/${FORMAT.isian}/${FORMAT.uraian} — ${h.peringatan.join(' ')}`); galat += 1; continue; }
  fs.writeFileSync(path.join(KELUAR, 'p', `${p.id}.json`), JSON.stringify(p));
  const r = ringkasPaket(p);
  delete r.st;
  indeks.push(r);
  butir += r.jumlah;
}
/* Latihan siswa dari Buku Pelajaran Yapida: kuis & pasangan tiap bab satu semester → paket „Latihan Ganjil/Genap“. */
let dariBuku = 0;
for (const n of semuaNaskah()) {
  const m = KURIKULUM[n.jenjang].mapel.find((x) => x.slug === n.slug);
  if (!m) { console.error(`✗ ${n.berkas}: mapel tidak ada di kurikulum`); galat += 1; continue; }
  for (const smt of ['ganjil', 'genap'] as const) {
    const { pg, jodoh } = bahanLatihan(n, smt);
    if (pg.length < 5) continue;
    const teks = [`@jenjang ${n.jenjang}`, `@kelas ${n.kelas}`, `@mapel ${namaMapelSoal(m.nama)}`, `@semester ${smt}`, '@jenis latihan', '', '[PILIHAN GANDA]',
      ...pg.flatMap((q, i) => [`${i + 1}. ${q.t.replace(/\s+([\u0600-\u06FF][^A-Za-z]*)$/, '\n$1')}`, ...q.o.slice(0, 5).map((o, j) => `${j === q.k ? '*' : ''}${'abcde'[j]}. ${o}`), ...(q.b ? [`> ${q.b}`] : []), '']),
      ...(jodoh.length >= 3 ? ['[MENJODOHKAN]', ...jodoh.slice(0, 5).map(([a, z], i) => `${i + 1}. ${a} = ${z}`)] : [])].join('\n');
    const h = uraiSoal(teks);
    if (!h.paket) { console.error(`✗ ${n.berkas} (latihan ${smt})\n  ${h.galat.join('\n  ')}`); galat += 1; continue; }
    const p: Paket = { ...h.paket, id: idBawaan(h.paket), status: 'tayang' };
    if (id.has(p.id)) { console.error(`✗ ${n.berkas}: paket ganda ${p.id} (sudah ada di soal/)`); galat += 1; continue; }
    id.add(p.id);
    fs.writeFileSync(path.join(KELUAR, 'p', `${p.id}.json`), JSON.stringify(p));
    const r = ringkasPaket(p);
    delete r.st;
    indeks.push(r);
    butir += r.jumlah;
    dariBuku += 1;
  }
}
/* Slot yang masih kosong → mesin bank soal tanpa AI (scripts/mesin-soal.ts): Matematika dari templat hitungan, soal Uji
   Kompetensi BSE yang kuncinya sudah ditinjau (soal/kunci-bse.list), dan Buku Pelajaran Yapida. Paket mesin wajib lolos
   format baku yang sama; bila tidak lolos, slot dibiarkan kosong (tidak pernah setengah jadi). */
let dariMesin = 0;
const terisi = new Set(indeks.map((x) => kunciSlot(x)));
for (const jj of ['mi', 'mts'] as const) for (const kelas of KURIKULUM[jj].kelas) for (const m of KURIKULUM[jj].mapel.filter((x) => x.kelas.includes(kelas))) for (const sl of SLOT_SOAL) {
  if (terisi.has(kunciSlot({ jenjang: jj, kelas, mapel: m.slug, jenis: sl.jenis, semester: sl.semester }))) continue;
  const slot = { jenjang: jj, kelas, m, semester: sl.semester, jenis: sl.jenis } as const;
  const hasil = buatPaketMesin(slot);
  if (!hasil) continue;
  const h = uraiSoal(kepalaMesin(slot, hasil.sumber) + hasil.teks);
  if (!h.paket || (sl.jenis !== 'latihan' && h.peringatan.length)) { console.error(`✗ mesin ${jj}${kelas} ${m.slug} ${sl.nama}: ${[...h.galat, ...h.peringatan].join(' ')}`); galat += 1; continue; }
  const p: Paket = { ...h.paket, id: idBawaan(h.paket), status: 'tayang' };
  if (id.has(p.id)) continue;
  id.add(p.id);
  fs.writeFileSync(path.join(KELUAR, 'p', `${p.id}.json`), JSON.stringify(p));
  const r = ringkasPaket(p);
  delete r.st;
  indeks.push(r);
  butir += r.jumlah;
  dariMesin += 1;
}
/* Bank butir soal (soal/bank, ditulis AI dari buku kelasnya dan dijawab ulang tanpa melihat kunci): ujian yang masih kosong
   lebih dulu, sisanya latihan per bab. Soal yang sama dengan paket di atas dilewati. */
let dariBank = 0;
const terisi2 = new Set(indeks.map((x) => kunciSlot(x))), penjaga = new Map<string, Penjaga>();
const kunciKelas = (x: { jenjang: string; kelas: number; mapel: string }) => `${x.jenjang}|${x.kelas}|${slugKurikulum(x.mapel)}`;
for (const it of indeks) {
  const p = JSON.parse(fs.readFileSync(path.join(KELUAR, 'p', `${it.id}.json`), 'utf8')) as Paket, k = kunciKelas(p), j = penjaga.get(k) ?? new Penjaga();
  for (const x of [...p.pg, ...p.isian, ...p.uraian]) j.catat(x.t);
  penjaga.set(k, j);
}
for (const [nama, b] of bacaBank()) {
  const m = KURIKULUM[b.jenjang]?.mapel.find((x) => x.slug === b.slug && x.kelas.includes(b.kelas));
  if (!m) { console.error(`✗ soal/bank/${nama}.json: mapel tidak ada di kurikulum kelas ${b.kelas}`); galat += 1; continue; }
  const mapel = namaMapelSoal(m.nama), dasar = { jenjang: b.jenjang, kelas: b.kelas, mapel, semester: b.semester };
  const kosong = (['pts', 'pas'] as const).filter((jenis) => !terisi2.has(kunciSlot({ ...dasar, jenis })) && !id.has(idBawaan({ ...dasar, jenis })));
  for (const p of paketDariBank(b, { ...dasar, tahun: '2026/2027', kurikulum: KURIKULUM_SOAL }, kosong, (jenis) => idBawaan({ ...dasar, jenis }), penjaga.get(kunciKelas(dasar)))) {
    if (id.has(p.id)) { console.error(`✗ soal/bank/${nama}.json: paket ganda ${p.id}`); galat += 1; continue; }
    id.add(p.id);
    fs.writeFileSync(path.join(KELUAR, 'p', `${p.id}.json`), JSON.stringify(p));
    const r = ringkasPaket(p);
    delete r.st;
    indeks.push(r);
    butir += r.jumlah;
    dariBank += 1;
  }
}
if (galat) { console.error(`buat-soal: ${galat} paket galat`); process.exit(1); }
const urut = { ra: 0, mi: 1, mts: 2 } as const;
indeks.sort((a, b) => urut[a.jenjang] - urut[b.jenjang] || a.kelas - b.kelas || a.mapel.localeCompare(b.mapel, 'id') || a.semester.localeCompare(b.semester) || a.jenis.localeCompare(b.jenis));
fs.writeFileSync(path.join(KELUAR, 'indeks.json'), JSON.stringify({ dibuat: new Date().toISOString().slice(0, 10), paket: indeks }));
console.log(`bank soal: ${indeks.length} paket (${dariBuku} latihan dari buku pelajaran, ${dariMesin} dari mesin soal, ${dariBank} dari bank butir), ${butir} butir`);
