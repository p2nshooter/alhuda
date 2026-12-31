/**
 * Detak tiap menit (§5c, §5d). Kuota 5 cron akun Cloudflare sudah terpakai, jadi cron `* * * * *` milik Worker
 * detektor-artikel di akun yang sama memanggil entrypoint RPC `Jam.menit()` lewat service binding — jalur ini tidak
 * terbuka ke internet. Setiap tugas berdiri sendiri: satu yang gagal tidak menghentikan yang lain.
 */
import type { Env } from './env.ts';
import { Store } from './lib/store.ts';
import { siapkanBerikut, siaran } from './data/radio.ts';
import { prosesImporGaleri } from './data/impor-galeri.ts';
import { tutupHari } from './data/kunjungan.ts';
import { listUnits } from './data/site.ts';
import { bolehKotak, surelSiap, tarikSurel } from './data/surel.ts';
import { adaBaru } from './data/notif.ts';
import { lengkapiGtk } from './data/gtk.ts';
import { semuaIndeks } from './data/kesiswaan.ts';

export async function detak(env: Env, now = Date.now()): Promise<Record<string, string>> {
  const store = new Store(env.DATA);
  const hasil: Record<string, string> = {};
  try {
    const r = await siaran(env, store, now);
    if (r) { await siapkanBerikut(env, store, r.s); hasil.radio = `putaran ${r.s.putaran} surah ${r.s.surah} khatam ${r.s.khatam}`; }
  } catch (err) {
    hasil.radio = `galat: ${err instanceof Error ? err.message : String(err)}`;
  }
  try {
    const r = await prosesImporGaleri(store, now);
    if (r.length) hasil.galeri = r.join(' | ');
  } catch (err) {
    hasil.galeri = `galat: ${err instanceof Error ? err.message : String(err)}`;
  }
  try {
    const r = await tutupHari(store, now, (await listUnits(store)).map((u) => u.slug));
    if (r.length) hasil.pengunjung = `rekap ${r.join(' | ')}`;
  } catch (err) {
    hasil.pengunjung = `galat: ${err instanceof Error ? err.message : String(err)}`;
  }
  try {
    const n = await lengkapiGtk(store, async () => (await semuaIndeks(store, 'sdm')).map((x) => x.id), now);
    if (n) hasil.guru = `penunjuk nomor ${n} guru`;
  } catch (err) {
    hasil.guru = `galat: ${err instanceof Error ? err.message : String(err)}`;
  }
  // Email masuk diambil tiap 2 menit, lalu pemegang kotaknya diberi tahu.
  if (surelSiap(env) && new Date(now).getUTCMinutes() % 2 === 0) {
    try {
      const baru = await tarikSurel(env, store, await listUnits(store, true), now);
      if (baru.length) {
        const kotak = [...new Set(baru.map((s) => s.kotak))];
        await adaBaru(env, store, (p) => kotak.some((k) => bolehKotak(p, k)), now);
        hasil.surel = `${baru.length} email baru`;
      }
    } catch (err) {
      hasil.surel = `galat: ${err instanceof Error ? err.message : String(err)}`;
    }
  }
  return hasil;
}
