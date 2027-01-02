/**
 * Pembaca Excel lama (.xls, BIFF8) secukupnya untuk daftar nama: aplikasi madrasah seperti RDM masih mengunduh bentuk ini.
 * Hanya teks dan angka di sel yang dibaca; rumus memakai hasil terakhirnya. Tanpa ketergantungan.
 */
import type { Lembar } from './xlsx.ts';

const KEPALA = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
export const berkasXls = (b: Uint8Array): boolean => b.length > 512 && KEPALA.every((x, i) => b[i] === x);

/** Aliran „Workbook“ di dalam wadah OLE. */
function aliran(b: Uint8Array): Uint8Array {
  const d = new DataView(b.buffer, b.byteOffset, b.byteLength), sektor = 1 << d.getUint16(30, true), mini = 1 << d.getUint16(32, true), batas = d.getUint32(56, true);
  const letak = (s: number) => (s + 1) * sektor, akhir = 0xfffffffa;
  const fatDi: number[] = [];
  for (let i = 0; i < 109; i += 1) { const s = d.getUint32(76 + i * 4, true); if (s < akhir) fatDi.push(s); }
  for (let s = d.getUint32(68, true), n = 0; s < akhir && n < 1000; n += 1) {
    for (let i = 0; i < sektor / 4 - 1; i += 1) { const x = d.getUint32(letak(s) + i * 4, true); if (x < akhir) fatDi.push(x); }
    s = d.getUint32(letak(s) + sektor - 4, true);
  }
  const fat = (s: number): number => { const f = fatDi[Math.floor(s / (sektor / 4))]; return f === undefined ? 0xfffffffe : d.getUint32(letak(f) + (s % (sektor / 4)) * 4, true); };
  const rantai = (awal: number): Uint8Array => {
    const isi: Uint8Array[] = [];
    for (let s = awal, n = 0; s < akhir && n < 40_000; n += 1, s = fat(s)) isi.push(b.subarray(letak(s), letak(s) + sektor));
    const out = new Uint8Array(isi.length * sektor); isi.forEach((x, i) => out.set(x, i * sektor)); return out;
  };
  const dir = rantai(d.getUint32(48, true)), dd = new DataView(dir.buffer);
  let akar: [number, number] = [0, 0], buku: [number, number] | null = null;
  for (let p = 0; p + 128 <= dir.length; p += 128) {
    const nama = new TextDecoder('utf-16le').decode(dir.subarray(p, p + Math.max(0, dd.getUint16(p + 64, true) - 2))), awal = dd.getUint32(p + 116, true), besar = dd.getUint32(p + 120, true);
    if (dir[p + 66] === 5) akar = [awal, besar];
    else if (dir[p + 66] === 2 && /^(workbook|book)$/i.test(nama) && (!buku || nama.toLowerCase() === 'workbook')) buku = [awal, besar];
  }
  if (!buku) throw new Error('bukan buku kerja Excel');
  if (buku[1] >= batas) return rantai(buku[0]).subarray(0, buku[1]);
  // Berkas kecil: isinya di aliran mini milik akar.
  const wadah = rantai(akar[0]), mf = rantai(d.getUint32(60, true)), md = new DataView(mf.buffer), out = new Uint8Array(Math.ceil(buku[1] / mini) * mini);
  for (let s = buku[0], i = 0; s < akhir && i * mini < out.length; i += 1, s = md.getUint32(s * 4, true)) out.set(wadah.subarray(s * mini, s * mini + mini), i * mini);
  return out.subarray(0, buku[1]);
}

const latin = new TextDecoder('latin1'), lebar = new TextDecoder('utf-16le');
/** Angka RK: 30 bit, boleh bulat atau pecahan, boleh dibagi seratus. */
function rk(v: number): number {
  let x: number;
  if (v & 2) x = v >> 2; else { const t = new DataView(new ArrayBuffer(8)); t.setUint32(4, v & 0xfffffffc, true); x = t.getFloat64(0, true); }
  return v & 1 ? x / 100 : x;
}

/** Tabel teks bersama. Satu teks boleh terpotong di batas rekaman lanjutan; potongan berikutnya diawali tanda lebar huruf yang baru. */
function tabelTeks(potong: Uint8Array[]): string[] {
  let i = 0, p = 8; const out: string[] = [];
  const habis = () => { while (i < potong.length && p >= potong[i]!.length) { p -= potong[i]!.length; i += 1; } return i >= potong.length; };
  const u8 = () => { habis(); return potong[i]![p++]!; }, u16 = () => u8() | (u8() << 8), u32 = () => (u16() | (u16() << 16)) >>> 0;
  const jumlah = potong[0]!.length >= 8 ? new DataView(potong[0]!.buffer, potong[0]!.byteOffset).getUint32(4, true) : 0;
  while (out.length < jumlah && !habis()) {
    let n = u16(); let tanda = u8(); const kaya = tanda & 8 ? u16() : 0, jauh = tanda & 4 ? u32() : 0; let s = '';
    while (n > 0) {
      if (p >= potong[i]!.length) { i += 1; p = 0; if (i >= potong.length) break; tanda = (tanda & ~1) | (potong[i]![p++]! & 1); }
      const w = tanda & 1 ? 2 : 1, ambil = Math.min(n, Math.floor((potong[i]!.length - p) / w));
      if (!ambil) { p = potong[i]!.length; continue; }
      s += (w === 2 ? lebar : latin).decode(potong[i]!.subarray(p, p + ambil * w)); p += ambil * w; n -= ambil;
    }
    p += kaya * 4 + jauh; out.push(s);
  }
  return out;
}

export function bacaXls(data: ArrayBuffer | Uint8Array): Lembar[] {
  const b = aliran(data instanceof Uint8Array ? data : new Uint8Array(data)), d = new DataView(b.buffer, b.byteOffset, b.byteLength), out: Lembar[] = [], nama: string[] = [];
  let teks: string[] = [], kini: Lembar | null = null, dalam = 0, rumus: [number, number] | null = null;
  const isi = (r: number, k: number, v: string | number) => { if (!kini || r > 5000 || k > 200) return; (kini.baris[r] ??= [])[k] = (typeof v === 'number' ? String(Number(v.toPrecision(15))) : v).trim(); };
  const pendek = (p: number, n: number, tanda: number) => (tanda & 1 ? lebar.decode(b.subarray(p, p + n * 2)) : latin.decode(b.subarray(p, p + n)));
  for (let p = 0; p + 4 <= b.length;) {
    const id = d.getUint16(p, true), n = d.getUint16(p + 2, true), q = p + 4; p = q + n;
    if (p > b.length) break;
    if (id === 0x2f) throw new Error('berkas berkata sandi');
    if (id === 0x809) { dalam += 1; if (dalam === 1 && d.getUint16(q + 2, true) === 0x10) { kini = { nama: nama[out.length] ?? `Sheet${out.length + 1}`, baris: [] }; out.push(kini); } }
    else if (id === 0x0a) { dalam -= 1; if (!dalam) kini = null; }
    else if (id === 0x85 && n > 8) nama.push(pendek(q + 8, b[q + 6]!, b[q + 7]!));
    else if (id === 0xfc) { const potong = [b.subarray(q, q + n)]; while (p + 4 <= b.length && d.getUint16(p, true) === 0x3c) { const m = d.getUint16(p + 2, true); potong.push(b.subarray(p + 4, p + 4 + m)); p += 4 + m; } teks = tabelTeks(potong); }
    else if (dalam !== 1 || !kini || n < 6) continue;
    else {
      const r = d.getUint16(q, true), k = d.getUint16(q + 2, true);
      if (id === 0xfd) isi(r, k, teks[d.getUint32(q + 6, true)] ?? '');
      else if (id === 0x204 || id === 0xd6) isi(r, k, pendek(q + 9, d.getUint16(q + 6, true), b[q + 8]!));
      else if (id === 0x203) isi(r, k, d.getFloat64(q + 6, true));
      else if (id === 0x27e) isi(r, k, rk(d.getInt32(q + 6, true)));
      else if (id === 0xbd) for (let i = 0; i * 6 + 6 <= n - 6; i += 1) isi(r, k + i, rk(d.getInt32(q + 4 + i * 6 + 2, true)));
      else if (id === 0x06) { if (d.getUint16(q + 12, true) === 0xffff) rumus = b[q + 6] === 0 ? [r, k] : null; else { rumus = null; isi(r, k, d.getFloat64(q + 6, true)); } }
      else if (id === 0x207 && rumus) { isi(rumus[0], rumus[1], pendek(q + 3, d.getUint16(q, true), b[q + 2]!)); rumus = null; }
    }
  }
  return out.map((l) => ({ nama: l.nama, baris: Array.from(l.baris, (x) => Array.from(x ?? [], (y) => y ?? '')) }));
}
