/**
 * Studio painter — a small Worker of this Cloudflare account that paints one image per request with the account's
 * FREE daily Workers AI allocation (10,000 neurons/day, reset 00:00 UTC), and stops below it (BATAS, at most 9,000).
 *
 * - Callers: GitHub Actions jobs of the same GitHub owner as this repository, proven by a GitHub OIDC token
 *   (audience "pelukis"). No shared key exists anywhere.
 * - Usage counted from the REAL figure: the daily reading written by pelukis.yml (GraphQL aiInferenceAdaptiveGroups)
 *   plus this Worker's own ledger since that reading. Without today's reading nothing is painted. Workers AI error
 *   4006 (free allocation used up) closes the day.
 * - Storage: R2 only (DATA, prefix pelukis/). Never D1.
 *
 *   POST /lukis  { prompt, width, height } → image (base64 text, header x-bentuk: base64) · 429 when the day is used up
 *   GET  /jatah  → { tanggal, terpakai, batas, kapasitas }
 */
const MODEL = '@cf/black-forest-labs/flux-2-klein-9b';
const NEURON = 1450; // ≈1,364 neurons for the first megapixel at the fixed 4 steps, rounded up
const ISS = 'https://token.actions.githubusercontent.com';
const AUD = 'pelukis';
const hariIni = () => new Date().toISOString().slice(0, 10);
const BUKU = (d) => `pelukis/neuron/${d}.json`;
const BACAAN = (d) => `pelukis/nyata/${d}.json`;

// ───────────────────────────── caller identity (GitHub OIDC) ─────────────────────────────
const b64url = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '=')), (c) => c.charCodeAt(0));
const teks = (u8) => new TextDecoder().decode(u8);
let jwks = null;
let jwksWaktu = 0;
async function kunci(kid) {
  if (!jwks || Date.now() - jwksWaktu > 3_600_000 || !jwks.keys?.some((k) => k.kid === kid)) {
    jwks = await fetch(`${ISS}/.well-known/jwks`).then((r) => r.json());
    jwksWaktu = Date.now();
  }
  const k = jwks.keys?.find((x) => x.kid === kid);
  if (!k) return null;
  return crypto.subtle.importKey('jwk', k, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
}
async function pemanggil(req, env) {
  try {
    const t = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
    const [h, p, s] = t.split('.');
    if (!h || !p || !s) return null;
    const kepala = JSON.parse(teks(b64url(h)));
    if (kepala.alg !== 'RS256') return null;
    const k = await kunci(kepala.kid);
    if (!k || !(await crypto.subtle.verify('RSASSA-PKCS1-v1_5', k, b64url(s), new TextEncoder().encode(`${h}.${p}`)))) return null;
    const c = JSON.parse(teks(b64url(p)));
    const kini = Date.now() / 1000;
    const aud = Array.isArray(c.aud) ? c.aud : [c.aud];
    if (c.iss !== ISS || !aud.includes(AUD) || !(c.exp > kini) || (c.nbf && c.nbf > kini + 60)) return null;
    if (!env.PEMILIK || String(c.repository_owner || '').toLowerCase() !== String(env.PEMILIK).toLowerCase()) return null;
    return c;
  } catch {
    return null;
  }
}

// ───────────────────────────── daily allocation ─────────────────────────────
async function baca(env, key) {
  const o = await env.DATA.get(key);
  return o ? { isi: await o.json(), etag: o.etag } : { isi: null, etag: null };
}
async function jatah(env) {
  const d = hariIni();
  const batas = Math.min(Number(env.BATAS || 9000), 9000);
  const buku = (await baca(env, BUKU(d))).isi ?? { catatan: [], habis: false };
  const bacaan = (await baca(env, BACAAN(d))).isi;
  if (!bacaan) return { tanggal: d, terpakai: null, batas, kapasitas: 0, sebab: 'no real-usage reading yet today' };
  const sejak = buku.catatan.filter((x) => x.t > bacaan.waktu).reduce((n, x) => n + x.n, 0);
  const semua = buku.catatan.reduce((n, x) => n + x.n, 0);
  const terpakai = Math.max(Number(bacaan.nyata || 0) + sejak, semua);
  return { tanggal: d, terpakai, batas, kapasitas: buku.habis ? 0 : Math.max(0, Math.floor((batas - terpakai) / NEURON)), ...(buku.habis ? { sebab: 'free allocation used up today' } : {}) };
}
async function catat(env, n, habis) {
  const key = BUKU(hariIni());
  for (let i = 0; i < 4; i += 1) {
    const { isi, etag } = await baca(env, key);
    const buku = isi ?? { catatan: [], habis: false };
    buku.catatan.push({ t: new Date().toISOString(), n });
    if (habis) buku.habis = true;
    const ok = await env.DATA.put(key, JSON.stringify(buku), { httpMetadata: { contentType: 'application/json' }, ...(etag ? { onlyIf: { etagMatches: etag } } : {}) });
    if (ok) return;
  }
}

// ───────────────────────────── painting ─────────────────────────────
const ukuran = (x, bawaan) => Math.min(1536, Math.max(256, Math.round((Number(x) || bawaan) / 16) * 16));
async function lukis(req, env) {
  const j = await jatah(env);
  if (j.kapasitas < 1) return Response.json(j, { status: 429 });
  const b = await req.json().catch(() => ({}));
  const prompt = String(b.prompt || '').trim().slice(0, 2400);
  if (!prompt) return Response.json({ error: 'prompt required' }, { status: 400 });
  const form = new FormData();
  form.append('prompt', prompt);
  form.append('width', String(ukuran(b.width, 1024)));
  form.append('height', String(ukuran(b.height, 1024)));
  const kemas = new Response(form);
  let hasil;
  try {
    hasil = await env.AI.run(MODEL, { multipart: { body: kemas.body, contentType: kemas.headers.get('content-type') } });
  } catch (e) {
    const m = String(e?.message || e);
    const habis = /4006|daily free allocation|neurons/i.test(m);
    await catat(env, NEURON, habis);
    return Response.json({ error: m.slice(0, 200), ...(await jatah(env)) }, { status: habis ? 429 : 502 });
  }
  await catat(env, NEURON, false);
  const sisa = await jatah(env);
  const kepala = { 'x-jatah': JSON.stringify(sisa), 'cache-control': 'no-store' };
  if (hasil?.image) return new Response(hasil.image, { headers: { ...kepala, 'content-type': 'text/plain', 'x-bentuk': 'base64' } });
  if (hasil instanceof ReadableStream) return new Response(hasil, { headers: { ...kepala, 'content-type': 'image/png', 'x-bentuk': 'png' } });
  return Response.json({ error: 'no image returned', ...sisa }, { status: 502 });
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === '/') return new Response('ok');
    const c = await pemanggil(req, env);
    if (!c) return new Response('unauthorised', { status: 401 });
    if (url.pathname === '/jatah' && req.method === 'GET') return Response.json(await jatah(env), { headers: { 'cache-control': 'no-store' } });
    if (url.pathname === '/lukis' && req.method === 'POST') return lukis(req, env);
    return new Response('not found', { status: 404 });
  },
};
