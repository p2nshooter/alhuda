/**
 * Daftar kebutuhan bank soal → JSON untuk penulis soal (AI gratis lewat pintu Media Bahari, pemilik 31 Des 2026: „Cari yg bisa
 * di mediabahari, hubungkan lewat mediabahari“). Aturan bank soal tetap satu: paket ujian 15 PG · 5 menjodohkan · 10 isian ·
 * 5 uraian (FORMAT), latihan siswa paling sedikit LATIHAN butir tiap mapel, kelas, dan semester.
 *
 * Setiap butir ditulis dari bahan buku mapel, kelas, dan semester yang sama: Buku Pelajaran Yapida, lalu buku BSE.
 * Soal yang sudah ada ikut dikirim supaya tidak ada yang kembar. Jalankan sesudah `npx tsx scripts/buat-soal.ts`:
 *   npx tsx scripts/kebutuhan-soal.ts kebutuhan.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { FORMAT, NAMA_JENJANG, SLOT_SOAL, kunciSlot, namaMapelSoal, slugKurikulum, type IndeksPaket, type Paket } from '../src/data/soal.ts';
import { KURIKULUM, type Mapel } from '../src/data/kurikulum.ts';
import { semuaNaskah } from './pelajaran.ts';

const AKAR = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SOAL = path.join(AKAR, 'public', 'assets', 'soal');
/** Latihan siswa per mapel, kelas, semester (pemilik: „minimal 30-50 soal setiap pelajaran“). */
export const LATIHAN = { pg: 32, jodoh: 5, isian: 13 } as const;
const POTONG = 6500;

interface Blok { t: string; x?: string; i?: string[] }
interface Bahan { judul: string; teks: string }
const rapikan = (s: string) => s.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();

function potong(judul: string, teks: string): Bahan[] {
  const out: Bahan[] = [];
  let kini = '';
  for (const p of rapikan(teks).split('\n')) {
    if (kini.length + p.length > POTONG && kini.length > 1200) { out.push({ judul, teks: kini.trim() }); kini = ''; }
    kini += `${p}\n`;
  }
  if (kini.trim().length > 500 || !out.length) out.push({ judul, teks: kini.trim() });
  else out[out.length - 1]!.teks += `\n${kini.trim()}`;
  return out.filter((x) => x.teks.length > 150);
}

const naskah = semuaNaskah();
const bse = fs.readdirSync(path.join(AKAR, 'pustaka', 'bse')).filter((f) => /^s-.*\.json$/.test(f)).sort()
  .map((f) => JSON.parse(fs.readFileSync(path.join(AKAR, 'pustaka', 'bse', f), 'utf8')) as { meta: { judul: string; mapel: string; kelas: string }; bab: { judul: string; blok: Blok[] }[] });

export function bahanMapel(jj: 'mi' | 'mts', kelas: number, m: Mapel, smt: 'ganjil' | 'genap'): Bahan[] {
  const n = naskah.find((x) => x.jenjang === jj && x.kelas === kelas && x.slug === m.slug);
  if (n) return n.bab.filter((b) => b.smt === smt).flatMap((b) => potong(b.judul, b.teks.replace(/^::(kuis|cocok|surah|audio|gambar)\b.*$/gm, '').replace(/^::\w+\s*/gm, '')));
  return bse.filter((b) => (m.bse ?? []).includes(b.meta.mapel) && b.meta.kelas === `Kelas ${kelas}`).flatMap((b) => {
    const paruh = b.bab.filter((_x, i) => ((i + 0.5) / b.bab.length < 0.5) === (smt === 'ganjil'));
    return paruh.flatMap((c) => potong(c.judul.replace(/^\d+\.\s*/, ''), c.blok.map((x) => [x.x ?? '', ...(x.i ?? [])].filter(Boolean).join('\n')).join('\n')));
  });
}

if (process.argv[1]?.endsWith('kebutuhan-soal.ts')) {
  const indeks = (JSON.parse(fs.readFileSync(path.join(SOAL, 'indeks.json'), 'utf8')) as { paket: IndeksPaket[] }).paket;
  const punya = new Map(indeks.map((x) => [kunciSlot(x), x]));
  const teksPer = new Map<string, string[]>();
  const latihan = new Map<string, { pg: number; jodoh: number; isian: number }>();
  for (const it of indeks) {
    const p = JSON.parse(fs.readFileSync(path.join(SOAL, 'p', `${it.id}.json`), 'utf8')) as Paket;
    const k = `${p.jenjang}|${p.kelas}|${slugKurikulum(p.mapel)}`;
    teksPer.set(k, [...(teksPer.get(k) ?? []), ...p.pg.map((s) => s.t), ...p.isian.map((s) => s.t), ...p.uraian.map((s) => s.t), ...p.jodoh.kiri.map((s) => s.t)]);
    if (p.jenis === 'latihan') { const l = latihan.get(kunciSlot(p)) ?? { pg: 0, jodoh: 0, isian: 0 }; latihan.set(kunciSlot(p), { pg: l.pg + p.pg.length, jodoh: l.jodoh + p.jodoh.kiri.length, isian: l.isian + p.isian.length }); }
  }
  const out = [];
  for (const jj of ['mi', 'mts'] as const) for (const kelas of KURIKULUM[jj].kelas) for (const m of KURIKULUM[jj].mapel.filter((x) => x.kelas.includes(kelas))) {
    if (m.slug === 'matematika') continue; // mesin templat: tidak terbatas dan kuncinya dihitung
    const kunci = `${jj}|${kelas}|${m.slug}`;
    for (const smt of ['ganjil', 'genap'] as const) {
      const perlu = { pg: 0, jodoh: 0, isian: 0, uraian: 0 };
      for (const s of SLOT_SOAL.filter((x) => x.semester === smt && x.jenis !== 'latihan')) if (!punya.has(kunciSlot({ jenjang: jj, kelas, mapel: m.slug, ...s }))) for (const b of ['pg', 'jodoh', 'isian', 'uraian'] as const) perlu[b] += FORMAT[b];
      const l = latihan.get(kunciSlot({ jenjang: jj, kelas, mapel: m.slug, jenis: 'latihan', semester: smt }));
      perlu.pg += Math.max(0, LATIHAN.pg - (l?.pg ?? 0));
      perlu.jodoh += Math.max(0, LATIHAN.jodoh - (l?.jodoh ?? 0));
      perlu.isian += Math.max(0, LATIHAN.isian - (l?.isian ?? 0));
      const id = `${jj}-${kelas}-${m.slug}-${smt}`;
      out.push({ id, jenjang: jj, namaJenjang: NAMA_JENJANG[jj], kelas, slug: m.slug, mapel: namaMapelSoal(m.nama), ket: m.ket, semester: smt, perlu, bahan: bahanMapel(jj, kelas, m, smt), sudah: teksPer.get(kunci) ?? [] });
    }
  }
  const j = (f: (x: (typeof out)[number]) => number) => out.reduce((n, x) => n + f(x), 0);
  fs.writeFileSync(process.argv[2] ?? 'kebutuhan.json', JSON.stringify({ dibuat: new Date().toISOString(), daftar: out }));
  console.log(`kebutuhan: ${out.length} mapel-semester · PG ${j((x) => x.perlu.pg)} · menjodohkan ${j((x) => x.perlu.jodoh)} · isian ${j((x) => x.perlu.isian)} · uraian ${j((x) => x.perlu.uraian)} · tanpa bahan buku: ${out.filter((x) => !x.bahan.length).map((x) => x.id).join(', ') || '-'}`);
}
