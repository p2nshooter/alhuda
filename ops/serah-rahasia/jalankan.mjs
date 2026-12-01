/**
 * Memindah SESSION_SECRET lama (akun CF lama) ke worker yapida di akun CF yapida — PIN & sesi lama berlaku lagi.
 * Nilai rahasia tidak pernah dicetak, ditulis ke berkas, atau dikirim tanpa enkripsi. Lihat serah.js.
 */
import { generateKeyPairSync, privateDecrypt, randomBytes, createHash, constants } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const LAMA = { CLOUDFLARE_API_KEY: process.env.L_KEY, CLOUDFLARE_EMAIL: process.env.L_EMAIL, CLOUDFLARE_ACCOUNT_ID: process.env.L_ACC };
const BARU = { CLOUDFLARE_API_KEY: process.env.B_KEY, CLOUDFLARE_EMAIL: process.env.B_EMAIL, CLOUDFLARE_ACCOUNT_ID: process.env.B_ACC };
const NAMA = 'yapida-sch-id';
const dir = mkdtempSync(join(tmpdir(), 'serah-'));
copyFileSync(new URL('./serah.js', import.meta.url), join(dir, 'serah.js'));
const wrangler = (args, akun, input) => spawnSync('npx', ['--yes', 'wrangler@4.156.1', ...args], { cwd: dir, env: { ...process.env, ...akun }, input, encoding: 'utf8' });
const pasangLama = (vars) => {
  writeFileSync(join(dir, 'wrangler.json'), JSON.stringify({ name: NAMA, main: 'serah.js', compatibility_date: '2026-10-01', workers_dev: true, vars }));
  const r = wrangler(['deploy'], LAMA);
  if (r.status !== 0) throw new Error(`deploy akun lama gagal: ${(r.stderr || r.stdout).slice(-400)}`);
  return (r.stdout.match(/https:\/\/[a-z0-9.-]+\.workers\.dev/) ?? [])[0];
};

const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 3072 });
const pub = publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
const t = randomBytes(32).toString('hex');
let url;
try {
  url = pasangLama({ SERAH_HASH: createHash('sha256').update(t).digest('hex') });
  console.log(`worker sementara di akun lama: ${url}`);
  let ct = null;
  for (let i = 0; i < 20 && !ct; i += 1) {
    const r = await fetch(`${url}/__serah-rahasia`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ t, pub }) }).catch(() => null);
    if (r?.ok) ct = (await r.json()).ct;
    else { console.log(`percobaan ${i + 1}: HTTP ${r?.status ?? 'galat'}`); if (r?.status === 404) throw new Error('SESSION_SECRET tidak ada di worker akun lama'); await new Promise((s) => setTimeout(s, 6000)); }
  }
  if (!ct) throw new Error('rahasia tidak terbaca dari worker akun lama');
  const rahasia = privateDecrypt({ key: privateKey, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' }, Buffer.from(ct, 'base64')).toString('utf8');
  if (rahasia.length < 16) throw new Error('rahasia lama tidak sah');
  const p = wrangler(['secret', 'put', 'SESSION_SECRET', '--name', NAMA], BARU, rahasia);
  if (p.status !== 0) throw new Error(`pasang secret di akun yapida gagal: ${(p.stderr || '').slice(-300)}`);
  console.log(`SESSION_SECRET lama (${rahasia.length} karakter) terpasang di worker ${NAMA} akun yapida — PIN & sesi lama berlaku lagi.`);
} finally {
  // jalur serah ditutup: worker akun lama tinggal pengalih ke https://yapida.sch.id (tanpa SERAH_HASH)
  try { pasangLama({}); console.log('worker akun lama: jalur serah ditutup, kini hanya mengalihkan ke https://yapida.sch.id'); } catch (e) { console.log(`PERINGATAN: ${e.message}`); process.exitCode = 1; }
}
