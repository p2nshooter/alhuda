/**
 * Pemberitahuan portal (pemilik, 31 Des 2026: „Berikan notif ya di semua portal klo ada yg belum di baca, apapun itu“).
 *   hitungNotif   semua yang belum dibaca akun ini: pendaftar baru, email, pesan (grup/japri/tiket), saran, isi menunggu tinjauan
 *   stempel       k/notif-stempel.json — berganti setiap ada yang baru, sehingga portal yang terbuka cukup membaca satu objek
 *   push          pemberitahuan ke perangkat walau portal tertutup (Web Push + VAPID, tanpa isi: isinya diambil service worker
 *                 lewat sesi pengelola, jadi tidak ada data pribadi yang lewat server push)
 *   o/push/<akun>/<sidik>  langganan satu perangkat · i/tinjau/<unit>/<kol>~<id>  penanda isi yang menunggu tinjauan
 */
import type { Env } from '../env.ts';
import type { Store } from '../lib/store.ts';
import { b64url, sha256Hex } from '../lib/crypto.ts';
import { daftar } from './koleksi.ts';
import { hitungBelum } from './pesan.ts';
import { hitungSaranBaru } from './saran.ts';
import { surelBelum } from './surel.ts';
import { bolehTayang, bolehUnit, lingkupSemua, PERAN, tingkat, type Peran, type User } from './users.ts';

export interface ButirNotif { jenis: 'pendaftar' | 'surel' | 'pesan' | 'saran' | 'tinjau'; label: string; n: number; href: string }
export interface Notif { total: number; butir: ButirNotif[]; cap: number; terbaru?: { judul: string; isi: string; href: string } }

const K_CAP = 'k/notif-stempel.json';
export const bacaCap = async (store: Store) => (await store.get<{ t: number }>(K_CAP))?.t ?? 0;

export const tandaTinjau = (unit: string, kol: string, id: string) => `i/tinjau/${unit}/${kol}~${id}`;
async function hitungTinjau(store: Store, u: Pick<User, 'peran' | 'units'>): Promise<{ n: number; href: string }> {
  if (!bolehTayang(u) || u.peran === 'panitia') return { n: 0, href: '' };
  const it = (await store.list('i/tinjau/', { limit: 500 })).items.map((x) => x.key.slice('i/tinjau/'.length).split('/')).filter(([unit]) => bolehUnit(u, unit ?? ''));
  return { n: it.length, href: it.length === 1 ? `/portal/k/${it[0]![1]!.replace('~', '/')}` : '/portal' };
}

export async function hitungNotif(store: Store, u: Pick<User, 'id' | 'peran' | 'units'>, now = Date.now()): Promise<Notif> {
  const panitia = u.peran === 'panitia', pengelola = panitia || tingkat(u) >= PERAN.lembaga.tingkat;
  const [cap, daf, surel, pesan, saran, tinjau] = await Promise.all([
    bacaCap(store),
    pengelola ? daftar(store, 'pendaftar', { unit: lingkupSemua(u) ? undefined : u.units, limit: 999, saring: (it) => (it.x?.tahap ?? 'baru') === 'baru' }) : [],
    pengelola ? surelBelum(store, u) : 0,
    panitia ? null : hitungBelum(store, u, now),
    pengelola && !panitia ? hitungSaranBaru(store, u) : 0,
    hitungTinjau(store, u),
  ]);
  const butir: ButirNotif[] = ([
    { jenis: 'pendaftar', label: 'pendaftar PMBM menunggu diperiksa', n: daf.length, href: daf.length === 1 ? `/portal/k/pendaftar/${daf[0]!.id}` : '/portal/k/pendaftar' },
    { jenis: 'surel', label: 'email belum dibaca', n: surel, href: '/portal/surel' },
    { jenis: 'pesan', label: 'pesan antarlembaga belum dibaca', n: pesan?.total ?? 0, href: pesan?.total === 1 && pesan.terbaru ? pesan.terbaru.href : '/portal/pesan' },
    { jenis: 'saran', label: 'pesan dan saran pengunjung belum dibaca', n: saran, href: '/portal/saran?status=baru' },
    { jenis: 'tinjau', label: 'isi menunggu ditinjau', n: tinjau.n, href: tinjau.href },
  ] as ButirNotif[]).filter((b) => b.n > 0);
  const total = butir.reduce((n, b) => n + b.n, 0);
  return { total, butir, cap, ...(total ? { terbaru: { judul: total === 1 ? 'Ada 1 yang belum dibaca' : `Ada ${total} yang belum dibaca`, isi: butir.map((b) => `${b.n} ${b.label}`).join(', '), href: butir.length === 1 ? butir[0]!.href : '/portal' } } : {}) };
}

/* ── langganan & kirim ────────────────────────────────────────────────────── */

interface Vapid { pub: string; priv: JsonWebKey }
const K_VAPID = 'k/push-vapid.json';
/** Hanya layanan push milik peramban — alamat lain tidak pernah dihubungi. */
const HOST_PUSH = /^(fcm\.googleapis\.com|[a-z0-9.-]+\.push\.services\.mozilla\.com|updates\.push\.services\.mozilla\.com|[a-z0-9.-]+\.notify\.windows\.com|web\.push\.apple\.com|[a-z0-9.-]+\.push\.apple\.com)$/;

async function vapid(store: Store): Promise<Vapid> {
  const ada = await store.get<Vapid>(K_VAPID);
  if (ada) return ada;
  const k = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  const v: Vapid = { pub: b64url((await crypto.subtle.exportKey('raw', k.publicKey)) as ArrayBuffer), priv: (await crypto.subtle.exportKey('jwk', k.privateKey)) as JsonWebKey };
  return (await store.createOnce(K_VAPID, v)) ? v : (await store.get<Vapid>(K_VAPID))!;
}
export const kunciPush = async (store: Store) => (await vapid(store)).pub;

export const alamatPushSah = (e: unknown): e is string => { try { const u = new URL(String(e)); return u.protocol === 'https:' && HOST_PUSH.test(u.host) && u.href.length < 900; } catch { return false; } };
const kunciLangganan = async (akun: string, endpoint: string) => `o/push/${akun}/${(await sha256Hex(endpoint)).slice(0, 24)}`;
export async function langganan(store: Store, u: Pick<User, 'id' | 'peran' | 'units'>, endpoint: string): Promise<void> {
  await store.put(await kunciLangganan(u.id, endpoint), { e: endpoint }, { a: u.id, p: u.peran, u: u.units });
}
export const berhenti = async (store: Store, u: Pick<User, 'id'>, endpoint: string) => store.del(await kunciLangganan(u.id, endpoint));

export interface Penerima { id: string; peran: Peran; units: string[] }

/** Ada yang baru: stempel berganti (portal yang terbuka langsung tahu) dan perangkat yang berhak diberi tahu. */
export async function adaBaru(env: Env, store: Store, untuk: (p: Penerima) => boolean, now = Date.now()): Promise<number> {
  await store.put(K_CAP, { t: now }).catch(() => undefined);
  const semua = (await store.list<{ a?: string; p?: Peran; u?: string[] }>('o/push/', { limit: 500 })).items.filter((x) => x.meta.a && x.meta.p && x.meta.p in PERAN && untuk({ id: x.meta.a, peran: x.meta.p, units: x.meta.u ?? [] })).slice(0, 30);
  if (!semua.length) return 0;
  const v = await vapid(store);
  const priv = await crypto.subtle.importKey('jwk', v.priv, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const enc = new TextEncoder(), jwt = new Map<string, string>();
  let n = 0;
  await Promise.all(semua.map(async (x) => {
    try {
      const e = (await store.get<{ e: string }>(x.key))?.e;
      if (!alamatPushSah(e)) return;
      const aud = new URL(e).origin;
      if (!jwt.has(aud)) {
        const badan = `${b64url(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })))}.${b64url(enc.encode(JSON.stringify({ aud, exp: Math.floor(now / 1000) + 43_200, sub: `https://${env.CANONICAL_HOST || 'yapida.sch.id'}` })))}`;
        jwt.set(aud, `${badan}.${b64url(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, priv, enc.encode(badan)))}`);
      }
      const r = await fetch(e, { method: 'POST', headers: { authorization: `vapid t=${jwt.get(aud)}, k=${v.pub}`, ttl: '86400', urgency: 'high', topic: 'yapida-portal', 'content-length': '0' }, signal: AbortSignal.timeout(10_000) });
      if (r.status === 404 || r.status === 410) await store.del(x.key);
      else if (r.ok) n += 1;
    } catch { /* perangkat ini dilewati */ }
  }));
  return n;
}

/* siapa yang diberi tahu */
export const pengelolaUnit = (unit: string) => (p: Penerima) => lingkupSemua(p) || (tingkat(p) >= PERAN.lembaga.tingkat && p.units.includes(unit));
export const pemeriksaPendaftar = (unit: string) => (p: Penerima) => pengelolaUnit(unit)(p) || (p.peran === 'panitia' && p.units.includes(unit));
