/**
 * Akun pintu kelas. Benihnya secret Worker KELAS_DATA; sesudah guru mengubah sesuatu, yang berlaku salinan di R2 privat
 * (k/kelas-<kelas>.json). Password disimpan apa adanya (keputusan pemilik) supaya guru bisa melihat dan mengubahnya.
 * Akun dan PIN tidak pernah ditulis di repo publik ini.
 */
import type { Env } from '../env.ts';
import type { Store } from '../lib/store.ts';
import { cariGuru } from './gtk.ts';

/** Biodata di belakang `nama` opsional: diisi guru atau dari berkas Excel, dipakai rapor dan buku induk kelas. */
export interface Murid {
  id: string; n: string; s: string; nama: string;
  jk?: 'L' | 'P' | ''; nis?: string; tl?: string; tgl?: string; ayah?: string; ibu?: string; hp?: string; alamat?: string;
}
/** Guru mata pelajaran: PIN sendiri, hanya membuka mata pelajarannya. */
export interface GuruMapel { id: string; nama: string; pin: string; mapel: string[]; nip?: string; hp?: string }
export interface AkunKelas { siswa: Murid[]; pin?: string; guru?: GuruMapel[] }
type Benih = { guru?: string; pin?: string; siswa?: [nisn: string, sandi: string, nama: string][] };

const kunci = (k: string) => `k/kelas-${k}.json`;
const peta = <T>(json: string | undefined): Record<string, T> => { try { return JSON.parse(json || '{}') as Record<string, T>; } catch { return {}; } };
const benih = (env: Env, k: string): Benih => peta<Benih>(env.KELAS_DATA)[k] ?? {};
const dariBenih = (b: Benih): AkunKelas => ({ siswa: (b.siswa ?? []).map(([n, s, nama], i) => ({ id: `a${i + 1}`, n: String(n ?? ''), s: String(s ?? ''), nama: String(nama ?? '') })) });

/** NISN dibandingkan tanpa tanda baca dan tanpa nol di depan (daftar dari tabel sering kehilangan nol itu). */
export const nomor = (v: string) => v.replace(/\D/g, '').replace(/^0+/, '');
/** Password tidak membedakan huruf besar dan kecil. */
export const rata = (v: string) => v.trim().toUpperCase();

export const akunKelas = async (env: Env, store: Store, k: string): Promise<AkunKelas> =>
  (await store.get<AkunKelas>(kunci(k))) ?? dariBenih(benih(env, k));

/** Ubah akun satu kelas; `ubah` mengembalikan pesan galat, atau '' bila perubahan boleh disimpan. */
export async function ubahKelas(env: Env, store: Store, k: string, ubah: (a: AkunKelas) => string): Promise<string> {
  let galat = '';
  await store.cas<AkunKelas>(kunci(k), (lama) => {
    const a = lama ?? dariBenih(benih(env, k));
    galat = ubah(a);
    return galat ? null : a;
  }, 'Akun kelas');
  return galat;
}

/**
 * PIN awal wali kelas MI (pemilik, 2 Jan 2027), bukan rahasia: ia hanya membuka halaman „Buat PIN Anda“. Selama belum diganti tidak
 * ada data yang bisa dibuka atau diisi, dan kelas yang sudah berisi siswa tidak pernah memakainya.
 */
export const PIN_AWAL = '123456';
/** Mudah ditebak: PIN awal, angka sama semua, atau berurutan. */
export const pinLemah = (p: string): boolean => p === PIN_AWAL || /^(\d)\1+$/.test(p) || '01234567890'.includes(p) || '09876543210'.includes(p);

/** PIN guru: yang dibuat guru di halaman kelas; kelas MI tanpa siswa: PIN awal; lalu secret KELAS_PIN, KELAS_DATA, terakhir tanggal lahir DDMMYY. */
export async function pinGuru(env: Env, store: Store, k: string, a: AkunKelas): Promise<{ pin: string; nama: string; awal: boolean }> {
  const b = benih(env, k);
  const g = b.guru ? await cariGuru(store, b.guru, async () => undefined) : null;
  const t = /^\d\d(\d\d)-(\d\d)-(\d\d)$/.exec(String(g?.d.tanggalLahir ?? ''));
  const awal = !a.pin && k.endsWith('mi') && !a.siswa.length;
  return { pin: a.pin || (awal ? PIN_AWAL : peta<string>(env.KELAS_PIN)[k] || b.pin || (t ? `${t[3]}${t[2]}${t[1]}` : '')), nama: g?.judul ?? '', awal };
}
