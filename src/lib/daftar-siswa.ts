/**
 * Daftar siswa dari luar (pemilik, 2 Jan 2027: „guru kelas bisa upload manual data siswa nya dari RDM“): berkas .xlsx, .xls, CSV,
 * tabel web yang disimpan sebagai .xls, atau tabel yang disalin lalu ditempel. Nama kolom dan urutannya tiap aplikasi berbeda, jadi
 * kolom dikenali dari judulnya, dan bila judulnya tidak ikut tersalin, dari isinya. Dua baris judul dan catatan kaki dikenali juga.
 */
import { bacaCsv, bacaXlsx, type Lembar } from './xlsx.ts';
import { bacaXls, berkasXls } from './xls.ts';
import { normalTanggal } from './tanggal.ts';

const polos = (s: string) => s.replace(/<[^>]*>/g, ' ').replace(/&nbsp;|&#160;|&#xa0;/gi, ' ').replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n))).replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
function bacaHtml(t: string): string[][] {
  return [...t.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map((r) => [...r[1]!.matchAll(/<t[dh]\b([^>]*)>([\s\S]*?)(?=<\/?t[dhr]\b|$)/gi)].flatMap((c) => [polos(c[2]!), ...Array<string>(Math.min(20, Math.max(0, Number(/colspan\s*=\s*["']?(\d+)/i.exec(c[1]!)?.[1] ?? 1) - 1))).fill('')]));
}
/** Teks biasa: dipisah tab bila ada tab (tabel yang disalin), selain itu koma atau titik koma. */
export const bacaTeks = (t: string): string[][] => (/<tr\b/i.test(t) ? bacaHtml(t) : t.includes('\t') ? t.replace(/\r\n?/g, '\n').split('\n').map((b) => b.split('\t').map((x) => x.replace(/^"(.*)"$/s, '$1').trim())) : bacaCsv(t)).filter((b) => b.some((x) => x !== ''));

export async function bacaBerkasDaftar(buf: ArrayBuffer): Promise<Lembar[]> {
  const b = new Uint8Array(buf);
  if (berkasXls(b)) return bacaXls(b);
  if (b[0] === 0x50 && b[1] === 0x4b) return bacaXlsx(b);
  const utf16 = b[0] === 0xff && b[1] === 0xfe;
  return [{ nama: 'Daftar', baris: bacaTeks(new TextDecoder(utf16 ? 'utf-16le' : 'utf-8').decode(b)) }];
}

type Kolom = 'nama' | 'n' | 'nis' | 'dua' | 's' | 'jk' | 'ttl' | 'tl' | 'tgl' | 'ayah' | 'ibu' | 'hp' | 'alamat' | 'kelas' | 'no';
const LAIN = /kerja|nik\b|didik(?!$)|hasil|status|agama|lahir (ayah|ibu)|tahun/;
/** Urutannya penting: yang lebih khusus lebih dulu. */
const KOLOM: [Kolom, (t: string) => boolean][] = [
  ['dua', (t) => /^(nis|nism|no(mor)? induk)( siswa)? nisn$|^nisn (nis|nism)$|^no(mor)? induk nisn$/.test(t)],
  ['n', (t) => /\bnisn\b|induk siswa nasional/.test(t)],
  ['nama', (t) => /^(siswa |murid )?nama( (lengkap|siswa|murid|santri|anak|pd|peserta didik))*$/.test(t)],
  ['nis', (t) => /^(nis|nism|nis lokal|nis madrasah|siswa nis|(no|nomor) induk( (siswa|lokal|madrasah|murid|siswa madrasah))?|induk)$/.test(t)],
  ['s', (t) => /password|sandi/.test(t)],
  ['jk', (t) => /^(l p|lp|jk|j k|l p \*?|sex|gender|(jenis |jns )?kelamin|siswa (gender|kelamin))$/.test(t)],
  ['ttl', (t) => /^ttl$|^(tempat|tmp|tpt)\b.*\b(tanggal|tgl)\b/.test(t)],
  ['tl', (t) => /^(siswa )?(tempat|tmp|tpt|kota)( lahir)?$/.test(t)],
  ['tgl', (t) => /^(siswa )?(tanggal|tgl)( lahir)?$/.test(t)],
  ['ayah', (t) => /\b(ayah|bapak)\b/.test(t) && !LAIN.test(t) && !/\b(hp|telp|telepon|wa|alamat)\b/.test(t)],
  ['ibu', (t) => /\bibu\b/.test(t) && !LAIN.test(t) && !/\b(hp|telp|telepon|wa|alamat)\b/.test(t)],
  ['hp', (t) => /\b(hp|handphone|telp|telepon|telpon|wa|whatsapp|ponsel)\b/.test(t)],
  ['alamat', (t) => /^alamat( (siswa|lengkap|rumah|orang tua|ortu|peserta didik))*$/.test(t)],
  ['kelas', (t) => /^(kelas|rombel|tingkat|rombongan belajar|kelas rombel|tingkat rombel|nama (kelas|rombel))$/.test(t)],
  ['no', (t) => /^(no|nomor|no urut|#)$/.test(t)],
];
const judul = (x: string) => x.toLowerCase().replace(/[^a-z#]+/g, ' ').trim();
const kenali = (x: string): Kolom | undefined => { const t = judul(x); return t && x.length < 60 ? KOLOM.find(([, f]) => f(t))?.[0] : undefined; };

/** Tingkat kelas dari „4“, „IV-A“, „Kelas 4 B“, „4 (Empat)“. */
export function tingkatDari(x: string): number | null {
  const t = x.toUpperCase().replace(/KELAS|TINGKAT|ROMBEL/g, ' ').trim(), a = /^\D{0,3}([1-9])(?!\d)/.exec(t);
  if (a) return Number(a[1]);
  const r = /^(IX|IV|V?I{1,3}|V)(?![A-Z])/.exec(t)?.[1];
  return r ? ({ I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9 } as Record<string, number>)[r] ?? null : null;
}

const KAKI = /^(mengetahui|kepala|wali kelas|guru|nip\b|nuptk|jumlah|total|laki|perempuan|keterangan|catatan|rata|tahun|semester|dicetak|halaman)/i;
const namaOrang = (x: string) => /^[\p{L}'’`.,\- ()]{2,}$/u.test(x) && /\p{L}{2}/u.test(x) && !KAKI.test(x);
/** Kolom ditebak dari isinya bila judulnya tidak ikut: kolom yang paling banyak cocok. */
function tebak(baris: string[][]): Map<Kolom, number> {
  const n = Math.max(0, ...baris.map((b) => b.length)), out = new Map<Kolom, number>();
  const pilih = (k: Kolom, cocok: (x: string) => boolean, min = 0.6) => {
    let juara = -1, nilai = 0;
    for (let i = 0; i < n; i += 1) { if ([...out.values()].includes(i)) continue; const isi = baris.map((b) => b[i] ?? '').filter(Boolean), v = isi.filter(cocok).length; if (v > nilai && v >= isi.length * min && v >= baris.length * 0.4) { juara = i; nilai = v; } }
    if (juara >= 0) out.set(k, juara);
  };
  pilih('jk', (x) => /^(l|p|laki.*|perempuan)$/i.test(x));
  pilih('ttl', (x) => /^[\p{L} .'-]+,/u.test(x) && normalTanggal(x) !== null);
  pilih('tgl', (x) => /\D/.test(x) && normalTanggal(x) !== null);
  pilih('n', (x) => /^\d{9,10}$/.test(x));
  pilih('nis', (x) => /^\d{5,8}$|^\d{11,20}$/.test(x));
  pilih('no', (x) => /^\d{1,3}\.?$/.test(x));
  // Tabel lain (mata pelajaran, nilai) juga berisi kata: beberapa kolom baru dianggap daftar siswa bila ada tanda siswanya.
  if (n > 1 && !(['jk', 'ttl', 'tgl', 'n', 'nis'] as Kolom[]).some((k) => out.has(k)) && !(n === 2 && out.has('no'))) return out;
  pilih('nama', (x) => namaOrang(x) && /\s/.test(x), 0.5);
  if (!out.has('nama')) pilih('nama', namaOrang, 0.8);
  return out;
}

export interface SiswaMasuk { nama: string; n: string; s: string; jk: '' | 'L' | 'P'; nis: string; tl: string; tgl: string; ayah: string; ibu: string; hp: string; alamat: string }
export interface HasilDaftar { siswa: SiswaMasuk[]; kolom: Kolom[]; /** Siswa kelas lain di berkas yang sama, tidak ikut. */ lain: number; galat: string }
const NISN = (v: string) => { const d = v.replace(/\D/g, ''); return d.length >= 7 && d.length < 10 ? d.padStart(10, '0') : d.slice(0, 20); };
/** Angka panjang yang sudah dibulatkan Excel („1,11232E+17“) tidak bisa dipulihkan. */
const utuh = (v: string) => (/^\d+([.,]\d+)?e\+?\d+$/i.test(v) ? '' : v);

export function susunDaftar(lembar: Lembar[], tingkat = 0): HasilDaftar {
  let terbaik: { baris: string[][]; awal: number; letak: Map<Kolom, number> } | null = null;
  for (const l of lembar) for (let i = 0; i < Math.min(l.baris.length, 40); i += 1) {
    const letak = new Map<Kolom, number>();
    (l.baris[i] ?? []).forEach((x, k) => { const a = kenali(x); if (a && !letak.has(a)) letak.set(a, k); });
    if (!letak.has('nama') && !letak.has('n')) continue;
    // Judul dua baris („Orang tua“ di atas, „Ayah“ dan „Ibu“ di bawahnya).
    const bawah = l.baris[i + 1] ?? [], sela = letak.has('nama') && !bawah[letak.get('nama')!] && !bawah.some((x) => /\d{3}/.test(x));
    if (sela) bawah.forEach((x, k) => { const a = kenali(x); if (a && !letak.has(a)) letak.set(a, k); });
    if (letak.has('nama') && (!terbaik || letak.size > terbaik.letak.size)) terbaik = { baris: l.baris, awal: i + (sela ? 2 : 1), letak };
  }
  if (!terbaik) for (const l of lembar) { const isi = l.baris.filter((b) => b.length > 1 || namaOrang(b[0] ?? '')), letak = tebak(isi); if (letak.has('nama') && letak.size > (terbaik?.letak.size ?? 0)) terbaik = { baris: isi, awal: 0, letak }; }
  const kosong: HasilDaftar = { siswa: [], kolom: [], lain: 0, galat: '' };
  if (!terbaik) return { ...kosong, galat: 'Nama siswa tidak ditemukan. Pastikan tabelnya punya kolom Nama.' };
  const { baris, awal, letak } = terbaik, v = (b: string[], k: Kolom) => (letak.has(k) ? String(b[letak.get(k)!] ?? '').replace(/\s+/g, ' ').trim() : '');
  const isi = baris.slice(awal), penanda = (['n', 'dua', 'nis', 'no', 'jk'] as Kolom[]).filter((k) => isi.filter((b) => v(b, k)).length >= isi.length * 0.5);
  const tk = new Set<number>(); let lain = 0;
  const siswa = isi.flatMap((b): SiswaMasuk[] => {
    const nama = v(b, 'nama').replace(/^\d+[.)]\s*/, '');
    if (!namaOrang(nama) || (penanda.length && !penanda.some((k) => v(b, k)))) return [];
    const t = tingkatDari(v(b, 'kelas'));
    if (tingkat && t) { tk.add(t); if (t !== tingkat) { lain += 1; return []; } }
    const angka = v(b, 'dua').split(/[^\d]+/).filter(Boolean), nisnDua = angka.find((x) => x.length === 10) ?? (angka.length > 1 ? angka[angka.length - 1]! : ''), nisDua = angka.find((x) => x !== nisnDua) ?? '';
    const ttl = v(b, 'ttl'), koma = ttl.lastIndexOf(',', ttl.search(/\d/) < 0 ? undefined : ttl.search(/\d/)), jk = v(b, 'jk');
    return [{
      nama: nama.slice(0, 60), n: NISN(utuh(v(b, 'n')) || nisnDua), s: v(b, 's').slice(0, 20), jk: /^(l|laki)/i.test(jk) ? 'L' : /^(p|w)/i.test(jk) ? 'P' : '', nis: (utuh(v(b, 'nis')) || nisDua).slice(0, 20),
      tl: (v(b, 'tl') || (koma > 0 ? ttl.slice(0, koma) : '')).slice(0, 40), tgl: normalTanggal(v(b, 'tgl') || (koma > 0 ? ttl.slice(koma + 1) : ttl)) ?? '',
      ayah: v(b, 'ayah').slice(0, 60), ibu: v(b, 'ibu').slice(0, 60), hp: v(b, 'hp').replace(/[^\d+ -]/g, '').slice(0, 20), alamat: v(b, 'alamat').slice(0, 160),
    }];
  }).slice(0, 80);
  const galat = siswa.length ? '' : lain ? `Berkas ini berisi siswa kelas ${[...tk].sort().join(', ')}, bukan kelas ${tingkat}.` : 'Tidak ada nama siswa di bawah judul kolomnya.';
  return { siswa, kolom: [...letak.keys()], lain, galat };
}

/** Nama kolom untuk ditampilkan kepada guru. */
export const SEBUT: Partial<Record<Kolom, string>> = { nama: 'Nama', n: 'NISN', dua: 'NIS dan NISN', nis: 'NIS', s: 'Password', jk: 'Jenis kelamin', ttl: 'Tempat dan tanggal lahir', tl: 'Tempat lahir', tgl: 'Tanggal lahir', ayah: 'Ayah', ibu: 'Ibu', hp: 'HP', alamat: 'Alamat' };
