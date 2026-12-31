/**
 * Login guru dari data guru (pemilik, 31 Des 2026: „dr login jg bisa yg di upload atau di isi manual dr NISN dan login
 * guru“). Nomor kepegawaian (NUPTK, NIP, PegID, NPK) setiap guru, baik yang diunggah dari Excel maupun diisi manual,
 * menunjuk ke dokumen `sdm`-nya lewat `u/gtk/<jenis>/<nomor>`. Guru tanpa nomor memakai kode guru (8 huruf terakhir id).
 *
 * Masuk pertama: nomor + tanggal lahir → guru membuat PIN 5 angka → akun Kontributor lembaganya terbentuk dan tertaut ke
 * datanya. Selanjutnya cukup PIN. Data dihapus atau diarsipkan → akunnya tidak bisa dipakai lagi. Salah berulang dikunci
 * bertahap per nomor, sama dengan Portal Siswa.
 */
import type { Store } from '../lib/store.ts';
import { newId, sha256Hex } from '../lib/crypto.ts';
import { ambil, type Dok } from './koleksi.ts';
import { digit, normalTanggal } from './siswa.ts';
import { createUser, getUser, NamaTerpakai, type User } from './users.ts';

const JENIS = [['nuptk', 'nuptk'], ['nip', 'nip'], ['pegid', 'pegId'], ['npk', 'npk']] as const;
export const kunciGtk = (jenis: string, nomor: string) => `u/gtk/${jenis}/${nomor}`;
const bersih = (v: unknown) => (typeof v === 'string' ? digit(v) : '');
/** Nomor yang cukup panjang untuk mengenali seseorang (NPK sebagian yayasan hanya beberapa angka). */
const sah = (n: string) => n.length >= 5;
const kunciDok = (d: Record<string, unknown>) => JENIS.map(([j, k]) => [j, bersih(d[k])] as const).filter(([, n]) => sah(n)).map(([j, n]) => kunciGtk(j, n));

export const kodeGuru = (id: string) => id.slice(-8).toUpperCase();
/** Nomor yang diketik guru saat masuk pertama. */
export function nomorMasukGuru(d: Pick<Dok, 'id' | 'd'>): { jenis: string; nomor: string } {
  for (const [label, k] of [['NUPTK', 'nuptk'], ['NIP', 'nip'], ['PegID', 'pegId'], ['NPK', 'npk']] as const) { const n = bersih(d.d[k]); if (sah(n)) return { jenis: label, nomor: n }; }
  return { jenis: 'Kode guru', nomor: kodeGuru(d.id) };
}

/** Sesudah data guru disimpan: nomor baru menunjuk ke dokumennya, nomor lama dilepas. */
export async function pasangGtk(store: Store, dok: Dok, lama?: Dok | null): Promise<void> {
  const baru = new Set(kunciDok(dok.d));
  for (const k of baru) if (!(await store.createOnce(k, { id: dok.id }))) {
    const g = await store.get<{ id: string }>(k);
    if (g && g.id !== dok.id && !(await ambil(store, 'sdm', g.id))) await store.put(k, { id: dok.id }); // pemilik lama sudah dihapus
  }
  if (lama) await lepasGtk(store, dok.id, kunciDok(lama.d).filter((k) => !baru.has(k)));
}
export async function lepasGtk(store: Store, id: string, kunci: string[]): Promise<void> {
  for (const k of kunci) if ((await store.get<{ id: string }>(k))?.id === id) await store.del(k);
}
export const lepasSemuaGtk = (store: Store, dok: Dok) => lepasGtk(store, dok.id, kunciDok(dok.d));

/** Nomor yang sudah dipakai guru lain (data ganda) → pesan di isian formulirnya. */
export async function bentrokGtk(store: Store, id: string, d: Record<string, unknown>): Promise<Record<string, string>> {
  const galat: Record<string, string> = {};
  for (const [j, k] of JENIS) {
    const n = bersih(d[k]);
    if (!sah(n) || j === 'npk') continue; // NPK pendek bisa kebetulan sama antar lembaga: yang pertama menang
    const g = await store.get<{ id: string }>(kunciGtk(j, n));
    if (!g || g.id === id) continue;
    const milik = await ambil(store, 'sdm', g.id);
    if (milik && bersih(milik.d[k]) === n) galat[k] = `Nomor ini sudah dipakai ${milik.judul}.`;
  }
  return galat;
}

/* ── data yang tersimpan sebelum login guru ada ──────────────────────────── */

const TANDA = 'k/gtk-indeks.json';
/** Dipanggil detak tiap menit: memasang penunjuk nomor untuk data guru lama, 30 orang sekali jalan, lalu berhenti. */
export async function lengkapiGtk(store: Store, ids: () => Promise<string[]>, now = Date.now()): Promise<number> {
  const t = await store.get<{ sampai: string; selesai?: number }>(TANDA);
  if (t?.selesai) return 0;
  const sisa = (await ids()).sort().filter((id) => id > (t?.sampai ?? ''));
  const giliran = sisa.slice(0, 30);
  for (const id of giliran) { const d = await ambil(store, 'sdm', id); if (d) await pasangGtk(store, d); }
  await store.put(TANDA, { sampai: giliran.at(-1) ?? t?.sampai ?? '', ...(sisa.length <= 30 ? { selesai: now } : {}) });
  return giliran.length;
}

/* ── masuk ──────────────────────────────────────────────────────────────── */

export const bolehLoginGuru = (d: Dok | null): d is Dok => Boolean(d && d.status !== 'arsip' && d.status !== 'draf' && d.unit !== 'yayasan');

export async function cariGuru(store: Store, nomor: string, idDariKode: (kode: string) => Promise<string | undefined>): Promise<Dok | null> {
  const n = digit(nomor), kode = nomor.trim().toUpperCase();
  if (sah(n) && !/[A-Z]/.test(kode)) for (const [j] of JENIS) {
    const g = await store.get<{ id: string }>(kunciGtk(j, n));
    if (g) { const d = await ambil(store, 'sdm', g.id); if (d) return d; }
  }
  if (/^[0-9A-Z]{8}$/.test(kode)) { const id = await idDariKode(kode); if (id) return ambil(store, 'sdm', id); }
  return null;
}

export type HasilGuru = { ok: true; d: Dok } | { ok: false; pesan: string };
export async function periksaMasukGuru(store: Store, nomor: string, lahir: string, idDariKode: (kode: string) => Promise<string | undefined>, now = Date.now()): Promise<HasilGuru> {
  const kunci = `k/guru-gagal/${(await sha256Hex(`guru:${nomor.replace(/[^0-9a-z]/gi, '').toUpperCase()}`)).slice(0, 32)}.json`;
  const kini = await store.get<{ n: number; sampai: number }>(kunci);
  if (kini && kini.sampai > now) return { ok: false, pesan: `Terlalu banyak percobaan salah. Coba lagi dalam ${Math.ceil((kini.sampai - now) / 60_000)} menit, atau hubungi admin lembaga.` };
  const d = await cariGuru(store, nomor, idDariKode);
  const tgl = normalTanggal(lahir);
  if (!d || !tgl || d.d.tanggalLahir !== tgl) {
    const n = (kini?.n ?? 0) + 1;
    await store.put(kunci, { n, sampai: n >= 5 ? now + Math.min(24 * 60, 15 * 2 ** Math.min(6, n - 5)) * 60_000 : 0 });
    return { ok: false, pesan: n >= 5 ? 'Terlalu banyak percobaan salah. Masuk dengan nomor ini dikunci sementara.' : `Nomor atau tanggal lahir tidak cocok. Sisa percobaan ${5 - n}. Pastikan datanya sudah diisi admin lembaga.` };
  }
  if (kini) await store.del(kunci);
  if (d.unit === 'yayasan') return { ok: false, pesan: 'Akun pengurus yayasan dibuat oleh Ketua Yayasan atau Super Admin di menu Akun & PIN.' };
  if (!bolehLoginGuru(d)) return { ok: false, pesan: 'Data ini tidak aktif. Hubungi admin lembaga.' };
  return { ok: true, d };
}

const kunciAkun = (sdm: string) => `u/guru-akun/${sdm}`;
export async function akunGuru(store: Store, sdm: string): Promise<User | null> {
  const g = await store.get<{ id: string }>(kunciAkun(sdm));
  return g ? getUser(store, g.id) : null;
}

/** Akun Kontributor sekali per guru; nama kembar diberi nama lembaga lalu kode guru. null bila sudah pernah dibuat. */
export async function buatAkunGuru(store: Store, d: Dok, singkat: string, pin: string, pepper: string): Promise<User | null> {
  const id = newId('usr');
  if (!(await store.createOnce(kunciAkun(d.id), { id }))) return null;
  const nama = d.judul.replace(/\s+/g, ' ').trim();
  try {
    for (const n of [nama.slice(0, 60), `${nama.slice(0, 40)} (${singkat.slice(0, 16)})`, `${nama.slice(0, 48)} ${kodeGuru(d.id)}`]) {
      try { return await createUser(store, { id, nama: n.length < 3 ? `Guru ${n}` : n, peran: 'kontributor', units: [d.unit], pin, pepper, wajibGanti: false, sdm: d.id }); } catch (e) { if (!(e instanceof NamaTerpakai)) throw e; }
    }
    throw new Error('Nama akun sudah dipakai.');
  } catch (e) {
    await store.del(kunciAkun(d.id));
    throw e;
  }
}
