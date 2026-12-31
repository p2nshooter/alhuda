/**
 * Email resmi tiap lembaga (pemilik, 31 Des 2026: „buatkan email perusahaannya … masuk di portal programnya masing-masing
 * bisa dibalas lewat portal … ketua yayasan dan super admin tetap punya akses itu“). mi@, ra@, mts@, masjid@, pmbm@, salam@ …
 * @MAIL_DOMAIN. Pengiriman dan penerimaan lewat Resend (paket gratis 100 email/hari); isinya disimpan di R2:
 *   c/surel/<kotak>/<id>.json                 satu email (masuk atau terkirim) sebagai teks polos — HTML pengirim tidak pernah ditampilkan
 *   i/surel/<kotak>/<m|k>/<invTs>~<id>        indeks masuk/terkirim, ringkasan di metadata
 *   p/surel/<id>/<n>                          lampiran masuk (disalin saat diterima)
 *   k/surel-terima.json                       id Resend yang sudah diambil · k/surel-hitung.json jumlah belum dibaca per kotak
 */
import type { Env } from '../env.ts';
import { invTs, type Store } from '../lib/store.ts';
import { newId } from '../lib/crypto.ts';
import { hariWib } from './kunjungan.ts';
import { subUntuk, SUB_PANITIA } from '../lib/host.ts';
import { lingkupSemua, tingkat, PERAN, type User } from './users.ts';
import type { UnitItem } from './site.ts';

export interface Kotak { id: string; nama: string; alamat: string }
export interface LampiranSurel { nama: string; tipe: string; besar: number; k?: string }
export interface Surel {
  id: string; kotak: string; arah: 'm' | 'k'; dari: string; dariNama: string; ke: string[]; cc: string[]; balasKe?: string; subjek: string; teks: string; at: number;
  msgId?: string; rujuk?: string[]; lampiran: LampiranSurel[]; baca: boolean; oleh?: string; balasan?: string;
}
export interface MetaSurel { d: string; n: string; s: string; r: string; t: number; b: 0 | 1; l: number }
export interface ItemSurel extends MetaSurel { id: string }

export const KOTAK_YAYASAN = 'yayasan';
const BATAS_HARI = 90, BATAS_KOTAK = 40, MAKS_LAMPIRAN = 10 * 1024 * 1024;
export const ID_SUREL = /^srl_[0-9A-Z]{20}$/;
export const domainSurel = (env: Env) => env.MAIL_DOMAIN?.trim() || env.CANONICAL_HOST?.trim() || 'yapida.sch.id';
export const surelSiap = (env: Env) => Boolean(env.RESEND_API_KEY);

export function kotakSemua(units: Pick<UnitItem, 'slug' | 'singkat'>[], domain: string): Kotak[] {
  return [
    { id: KOTAK_YAYASAN, nama: 'Yayasan', alamat: `salam@${domain}` }, { id: SUB_PANITIA, nama: 'Panitia PMBM', alamat: `${SUB_PANITIA}@${domain}` },
    ...units.map((u) => ({ id: u.slug, nama: u.singkat, alamat: `${subUntuk(u.slug)}@${domain}` })),
  ];
}
/** Super admin, ketua, dan admin yayasan membuka semua kotak; kepala/admin lembaga kotaknya sendiri; panitia kotak PMBM. */
export function bolehKotak(u: Pick<User, 'peran' | 'units'>, kotak: string): boolean {
  if (lingkupSemua(u)) return true;
  if (u.peran === 'panitia') return kotak === SUB_PANITIA;
  return tingkat(u) >= PERAN.lembaga.tingkat && u.units.includes(kotak);
}

const kunci = (kotak: string, id: string) => `c/surel/${kotak}/${id}.json`;
const indeks = (s: Pick<Surel, 'kotak' | 'arah' | 'at' | 'id'>) => `i/surel/${s.kotak}/${s.arah}/${invTs(s.at)}~${s.id}`;
const metaDari = (s: Surel): Record<string, unknown> => ({
  d: (s.arah === 'm' ? s.dari : s.ke.join(', ')).slice(0, 100), n: s.dariNama.slice(0, 80), s: s.subjek.slice(0, 140), r: s.teks.replace(/\s+/g, ' ').slice(0, 120), t: s.at, b: s.baca ? 1 : 0, l: s.lampiran.length,
});
async function tulis(store: Store, s: Surel): Promise<void> {
  await store.put(kunci(s.kotak, s.id), s);
  await store.put(indeks(s), {}, metaDari(s));
}

export const ambilSurel = (store: Store, kotak: string, id: string) => (ID_SUREL.test(id) ? store.get<Surel>(kunci(kotak, id)) : Promise.resolve(null));
export async function daftarSurel(store: Store, kotak: string, arah: 'm' | 'k', limit = 100): Promise<ItemSurel[]> {
  return (await store.list<MetaSurel>(`i/surel/${kotak}/${arah}/`, { limit })).items.map((x) => ({ id: x.id, ...x.meta }));
}

/* ── belum dibaca ─────────────────────────────────────────────────────────── */

const K_HITUNG = 'k/surel-hitung.json';
export const hitungSurel = async (store: Store): Promise<Record<string, number>> => (await store.get<Record<string, number>>(K_HITUNG)) ?? {};
export async function surelBelum(store: Store, u: Pick<User, 'peran' | 'units'>): Promise<number> {
  return Object.entries(await hitungSurel(store)).reduce((n, [k, v]) => n + (bolehKotak(u, k) ? v : 0), 0);
}
const ubahHitung = (store: Store, kotak: string, n: number) => store.cas<Record<string, number>>(K_HITUNG, (cur) => ({ ...(cur ?? {}), [kotak]: Math.max(0, (cur?.[kotak] ?? 0) + n) }), 'Hitungan email');

export async function tandaiBaca(store: Store, s: Surel): Promise<void> {
  if (s.arah !== 'm' || s.baca) return;
  await tulis(store, { ...s, baca: true });
  await ubahHitung(store, s.kotak, -1);
}
export async function hapusSurel(store: Store, s: Surel): Promise<void> {
  await store.del([kunci(s.kotak, s.id), indeks(s), ...s.lampiran.flatMap((l) => (l.k ? [l.k] : []))]);
  if (s.arah === 'm' && !s.baca) await ubahHitung(store, s.kotak, -1);
}

/* ── membaca alamat dan isi ───────────────────────────────────────────────── */

export function uraiAlamat(t: string): { alamat: string; nama: string } {
  const m = /^\s*(?:"?([^"<]*)"?\s*)?<([^<>\s]+@[^<>\s]+)>\s*$/.exec(t);
  return m ? { alamat: m[2]!.toLowerCase(), nama: (m[1] ?? '').trim() } : { alamat: t.trim().toLowerCase(), nama: '' };
}
export const SAH = /^[^\s@<>"',;:]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)+$/i;

const ENTITAS: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '’', nbsp: ' ' };
/** Email yang hanya punya HTML menjadi teks polos (tautan tetap terbaca alamatnya). */
export function htmlKeTeks(h: string): string {
  return h.replace(/<(style|script|head|title)\b[\s\S]*?<\/\1>/gi, '').replace(/<a\b[^>]*href="(https?:[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, (_m, u: string, t: string) => { const x = t.replace(/<[^>]+>/g, '').trim(); return x && !u.includes(x) ? `${x} (${u})` : u; })
    .replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|tr|li|h[1-6]|blockquote|table)>/gi, '\n').replace(/<li\b[^>]*>/gi, '• ').replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);/g, (_m, n: string) => String.fromCodePoint(Math.min(0x10ffff, Number(n)))).replace(/&([a-z]+);/gi, (m, n: string) => ENTITAS[n.toLowerCase()] ?? m)
    .replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** Kotak tujuan sebuah email masuk: alamat pertama yang dikenal; alamat lain di domain ini masuk kotak yayasan. */
export function kotakTujuan(ke: string[], semua: Kotak[], domain: string): string | null {
  const milik = ke.map((x) => uraiAlamat(x).alamat).filter((a) => a.endsWith(`@${domain}`) || a.endsWith(`.${domain}`));
  for (const a of milik) {
    const k = semua.find((x) => x.alamat === a);
    if (k) return k.id;
  }
  return milik.length ? KOTAK_YAYASAN : null;
}

/* ── Resend ───────────────────────────────────────────────────────────────── */

const API = (env: Env) => env.RESEND_BASE || 'https://api.resend.com';
async function resend<T>(env: Env, jalur: string, init: RequestInit = {}): Promise<T> {
  const r = await fetch(`${API(env)}${jalur}`, { ...init, headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json', 'user-agent': 'yapida-portal/1', ...(init.headers as Record<string, string> | undefined) }, signal: AbortSignal.timeout(20_000) });
  const t = await r.text();
  if (!r.ok) { let p = ''; try { p = String((JSON.parse(t) as { message?: string }).message ?? ''); } catch { /* bukan JSON */ } throw new Error(`Resend ${r.status} ${p}`.trim()); }
  return (t ? JSON.parse(t) : {}) as T;
}

interface RMasuk { id: string; to?: string[]; received_for?: string[]; cc?: string[]; from?: string; reply_to?: string[] | string | null; subject?: string | null; created_at?: string; message_id?: string; text?: string | null; html?: string | null; headers?: Record<string, string>; attachments?: { id: string; filename?: string; content_type?: string; size?: number }[] }
interface Terima { v: 1; id: string[]; at: number }
const K_TERIMA = 'k/surel-terima.json';
const larik = (v: string[] | string | null | undefined) => (Array.isArray(v) ? v : v ? [v] : []).map(String);

/** Mengambil email baru dari Resend (cron tiap 2 menit dan tombol „Periksa email baru“). Mengembalikan yang baru masuk. */
export async function tarikSurel(env: Env, store: Store, units: Pick<UnitItem, 'slug' | 'singkat'>[], now = Date.now()): Promise<Surel[]> {
  if (!surelSiap(env)) return [];
  const domain = domainSurel(env), semua = kotakSemua(units, domain);
  const daftarR = (await resend<{ data?: RMasuk[] }>(env, '/emails/receiving?limit=100')).data ?? [];
  const sudah = new Set((await store.get<Terima>(K_TERIMA))?.id ?? []);
  const baru: Surel[] = [], selesai: string[] = [];
  // Paling lama dulu; berhenti sebelum batas 50 subpermintaan paket gratis, sisanya giliran berikutnya.
  let sisa = 34;
  for (const x of daftarR.filter((y) => !sudah.has(y.id)).reverse().slice(0, 12)) {
    const nLampiran = Math.min(8, x.attachments?.length ?? 0);
    if (sisa < 1 + nLampiran * 2) break;
    sisa -= 1 + nLampiran * 2;
    const kotak = kotakTujuan([...larik(x.received_for), ...larik(x.to), ...larik(x.cc)], semua, domain);
    selesai.push(x.id);
    if (!kotak || !(await store.createOnce(`u/surel/${x.id}`, { at: now }))) continue;
    try {
      const d = await resend<RMasuk>(env, `/emails/receiving/${encodeURIComponent(x.id)}`);
      const dari = uraiAlamat(d.from ?? x.from ?? ''), id = newId('srl');
      const lampiran: LampiranSurel[] = [];
      for (const [i, a] of (d.attachments ?? x.attachments ?? []).slice(0, nLampiran).entries()) {
        const l: LampiranSurel = { nama: (a.filename ?? `lampiran-${i + 1}`).replace(/[\\/\r\n"]/g, '_').slice(0, 120), tipe: a.content_type ?? 'application/octet-stream', besar: a.size ?? 0 };
        try {
          const isi = await resend<{ download_url?: string; size?: number }>(env, `/emails/receiving/${encodeURIComponent(x.id)}/attachments/${encodeURIComponent(a.id)}`);
          if (isi.download_url && (isi.size ?? l.besar) <= MAKS_LAMPIRAN) {
            const r = await fetch(isi.download_url, { signal: AbortSignal.timeout(20_000) });
            if (r.ok) { const b = await r.arrayBuffer(); l.k = `p/surel/${id}/${i}`; l.besar = b.byteLength; await env.DATA.put(l.k, b); }
          }
        } catch { /* lampiran gagal disalin: namanya tetap tampil */ }
        lampiran.push(l);
      }
      const kepala = Object.fromEntries(Object.entries(d.headers ?? {}).map(([k, v]) => [k.toLowerCase(), String(v)]));
      const s: Surel = {
        id, kotak, arah: 'm', dari: dari.alamat, dariNama: dari.nama || dari.alamat, ke: larik(d.to ?? x.to).slice(0, 20), cc: larik(d.cc ?? x.cc).slice(0, 20), balasKe: larik(d.reply_to)[0], subjek: (d.subject ?? x.subject ?? '').trim().slice(0, 200) || '(tanpa judul)',
        teks: ((d.text ?? '').trim() || htmlKeTeks(d.html ?? '')).slice(0, 60_000), at: Date.parse(d.created_at ?? x.created_at ?? '') || now, msgId: d.message_id ?? x.message_id, rujuk: (kepala.references ?? '').split(/\s+/).filter(Boolean).slice(-10), lampiran, baca: false,
      };
      await tulis(store, s);
      await ubahHitung(store, kotak, 1);
      baru.push(s);
    } catch (err) {
      await store.del(`u/surel/${x.id}`);
      selesai.pop();
      console.error('surel gagal diambil', err instanceof Error ? err.message : err);
    }
  }
  if (selesai.length) await store.cas<Terima>(K_TERIMA, (cur) => ({ v: 1, id: [...new Set([...(cur?.id ?? []), ...selesai])].slice(-600), at: now }), 'Email');
  return baru;
}

const bersih = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const htmlKirim = (teks: string, kaki: string) => `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#14231b">${bersih(teks).replace(/\n/g, '<br>')}<hr style="border:0;border-top:1px solid #e6dbba;margin:24px 0 12px"><p style="font-size:13px;color:#55655c;margin:0">${bersih(kaki).replace(/\n/g, '<br>')}</p></div>`;

export interface Kiriman { kotak: Kotak; ke: string[]; cc: string[]; subjek: string; teks: string; oleh: string; kaki: string; balas?: Surel; berkas: { nama: string; tipe: string; isi: string; besar: number }[] }
export async function kirimSurel(env: Env, store: Store, o: Kiriman, now = Date.now()): Promise<{ ok: true; surel: Surel } | { ok: false; galat: string }> {
  if (!surelSiap(env)) return { ok: false, galat: 'Email belum disambungkan.' };
  // Batas harian paket gratis Resend, dijaga di R2 agar satu kotak tidak menghabiskan jatah semua lembaga.
  const kHari = `k/surel-kirim/${hariWib(now)}.json`;
  let penuh = '';
  await store.cas<Record<string, number>>(kHari, (cur) => {
    const c = cur ?? {}, total = Object.values(c).reduce((a, b) => a + b, 0), n = o.ke.length + o.cc.length;
    penuh = total + n > BATAS_HARI ? 'Jatah kirim email hari ini sudah habis untuk semua lembaga. Coba lagi besok.' : (c[o.kotak.id] ?? 0) + n > BATAS_KOTAK ? `Kotak ini sudah mengirim ${BATAS_KOTAK} email hari ini. Coba lagi besok.` : '';
    return penuh ? null : { ...c, [o.kotak.id]: (c[o.kotak.id] ?? 0) + n };
  }, 'Jatah email');
  if (penuh) return { ok: false, galat: penuh };
  const rujuk = o.balas?.msgId ? [...(o.balas.rujuk ?? []), o.balas.msgId].slice(-10) : [];
  try {
    await resend(env, '/emails', { method: 'POST', body: JSON.stringify({
      from: `${o.kotak.nama.replace(/["<>,\r\n]/g, ' ')} <${o.kotak.alamat}>`, to: o.ke, ...(o.cc.length ? { cc: o.cc } : {}), reply_to: o.kotak.alamat, subject: o.subjek, text: `${o.teks}\n\n--\n${o.kaki}`, html: htmlKirim(o.teks, o.kaki),
      ...(o.balas?.msgId ? { headers: { 'In-Reply-To': o.balas.msgId, References: rujuk.join(' ') } } : {}),
      ...(o.berkas.length ? { attachments: o.berkas.map((b) => ({ filename: b.nama, content: b.isi, content_type: b.tipe })) } : {}),
    }) });
  } catch (err) {
    const n = o.ke.length + o.cc.length;
    await store.cas<Record<string, number>>(kHari, (cur) => ({ ...(cur ?? {}), [o.kotak.id]: Math.max(0, (cur?.[o.kotak.id] ?? 0) - n) }), 'Jatah email');
    console.error('surel gagal dikirim', err instanceof Error ? err.message : err);
    return { ok: false, galat: 'Email belum terkirim. Periksa alamat tujuan, lalu coba lagi.' };
  }
  const s: Surel = { id: newId('srl'), kotak: o.kotak.id, arah: 'k', dari: o.kotak.alamat, dariNama: o.kotak.nama, ke: o.ke, cc: o.cc, subjek: o.subjek, teks: o.teks, at: now, rujuk, lampiran: o.berkas.map((b) => ({ nama: b.nama, tipe: b.tipe, besar: b.besar })), baca: true, oleh: o.oleh, balasan: o.balas?.id };
  await tulis(store, s);
  return { ok: true, surel: s };
}
