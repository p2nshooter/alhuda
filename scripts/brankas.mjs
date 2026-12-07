// Brankas kredensial di R2 privat tiap akun Cloudflare (pemilik, 7 Des 2026: „seluruh file api dan secret lu catet …
// lu pindahin ke R2 setiap akun“ · „jgn sampe bocor“).
//
// Isi brankas: berkas kredensial yang dikirim pemilik (Storacha, Backblaze B2, Vercel, Runway, 4EVERLAND, TiDB Cloud,
// Kaggle, Hugging Face) + salinan SEMUA secret GitHub repo yang menjalankannya. Disegel hibrida: AES-256-GCM, kuncinya
// dibungkus RSA-OAEP-SHA256 4096. Kunci privat hanya ada di bucket R2 privat akun itu; kunci publik boleh tampil di log.
// Tidak ada nilai rahasia yang pernah dicetak, di-commit, atau dikirim ke mana pun selain R2 akun sendiri.
//
//   node scripts/brankas.mjs kunci-publik            runner: siapkan pasangan kunci di R2, cetak kunci publik
//   node scripts/brankas.mjs segel <pub.pem> <in>     lokal: segel berkas JSON → base64 (aman dikirim lewat input workflow)
//   node scripts/brankas.mjs simpan                  runner: buka PAKET (opsional) + SEMUA_SECRET → brankas di R2
//   node scripts/brankas.mjs daftar                  runner: cetak NAMA isi brankas (tanpa nilai)
//   node scripts/brankas.mjs ambil <jalur> <ENV>     runner: nilai di <jalur> (mis. tidb.public_key) → $GITHUB_ENV (masked)
//
// Butuh di runner: CLOUDFLARE_API_KEY, CLOUDFLARE_EMAIL, CLOUDFLARE_ACCOUNT_ID, BRANKAS_BUCKET, BRANKAS_PEMILIK (nama repo).
import { createCipheriv, createDecipheriv, generateKeyPairSync, privateDecrypt, publicEncrypt, randomBytes, constants } from "node:crypto";
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";

const [mode, a1, a2] = process.argv.slice(2);
const OAEP = { padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" };

export function segel(publicPem, buf) {
  const k = randomBytes(32), iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", k, iv);
  const data = Buffer.concat([c.update(buf), c.final()]);
  const body = { v: 1, alg: "RSA-OAEP-256+A256GCM", k: publicEncrypt({ key: publicPem, ...OAEP }, k).toString("base64"), iv: iv.toString("base64"), tag: c.getAuthTag().toString("base64"), data: data.toString("base64") };
  return Buffer.from(JSON.stringify(body)).toString("base64");
}

export function buka(privatePem, b64) {
  const p = JSON.parse(Buffer.from(b64.trim(), "base64").toString("utf8"));
  const k = privateDecrypt({ key: privatePem, ...OAEP }, Buffer.from(p.k, "base64"));
  const d = createDecipheriv("aes-256-gcm", k, Buffer.from(p.iv, "base64"));
  d.setAuthTag(Buffer.from(p.tag, "base64"));
  return Buffer.concat([d.update(Buffer.from(p.data, "base64")), d.final()]);
}

const env = (n) => {
  const v = process.env[n];
  if (!v) throw new Error(`env ${n} kosong`);
  return v;
};
const CF = "https://api.cloudflare.com/client/v4";
const hdr = () => ({ "X-Auth-Key": env("CLOUDFLARE_API_KEY"), "X-Auth-Email": env("CLOUDFLARE_EMAIL") });
const obj = (key) => `${CF}/accounts/${env("CLOUDFLARE_ACCOUNT_ID")}/r2/buckets/${env("BRANKAS_BUCKET")}/objects/${key.split("/").map(encodeURIComponent).join("/")}`;

async function pastikanBucket() {
  const b = env("BRANKAS_BUCKET");
  const r = await fetch(`${CF}/accounts/${env("CLOUDFLARE_ACCOUNT_ID")}/r2/buckets/${b}`, { headers: hdr() });
  if (r.ok) return;
  const c = await fetch(`${CF}/accounts/${env("CLOUDFLARE_ACCOUNT_ID")}/r2/buckets`, { method: "POST", headers: { ...hdr(), "content-type": "application/json" }, body: JSON.stringify({ name: b }) });
  const j = await c.json().catch(() => ({}));
  if (!j.success) throw new Error(`bucket ${b} tidak bisa dibuat: ${JSON.stringify(j.errors || c.status)}`);
  console.log(`bucket R2 privat ${b} dibuat`);
}
async function ambilObj(key) {
  const r = await fetch(obj(key), { headers: hdr() });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`R2 GET ${key} → ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}
async function taruhObj(key, buf, type = "application/octet-stream") {
  const r = await fetch(obj(key), { method: "PUT", headers: { ...hdr(), "content-type": type }, body: buf });
  if (!r.ok) throw new Error(`R2 PUT ${key} → ${r.status} ${(await r.text()).slice(0, 200)}`);
}

async function pasanganKunci() {
  await pastikanBucket();
  let priv = await ambilObj("brankas/segel-privat.pem");
  let pub = await ambilObj("brankas/segel-publik.pem");
  if (!priv || !pub) {
    const kp = generateKeyPairSync("rsa", { modulusLength: 4096, publicKeyEncoding: { type: "spki", format: "pem" }, privateKeyEncoding: { type: "pkcs8", format: "pem" } });
    await taruhObj("brankas/segel-privat.pem", Buffer.from(kp.privateKey), "application/x-pem-file");
    await taruhObj("brankas/segel-publik.pem", Buffer.from(kp.publicKey), "application/x-pem-file");
    priv = Buffer.from(kp.privateKey);
    pub = Buffer.from(kp.publicKey);
    console.log("pasangan kunci segel baru dibuat di R2");
  }
  return { priv: priv.toString(), pub: pub.toString() };
}

// Nama saja, rekursif: { tidb: { public_key: "…" } } → ["tidb.public_key"]
const nama = (o, p = "") => (o && typeof o === "object" && !Array.isArray(o) ? Object.entries(o).flatMap(([k, v]) => nama(v, p ? `${p}.${k}` : k)) : Array.isArray(o) ? o.flatMap((v, i) => nama(v, `${p}[${i}]`)) : [p]);
const dapat = (o, jalur) => jalur.split(".").reduce((x, k) => { const m = k.match(/^(.+)\[(\d+)\]$/); return x == null ? x : m ? x[m[1]]?.[+m[2]] : x[k]; }, o);

async function bacaBrankas(priv) {
  const s = await ambilObj("brankas/kredensial.segel");
  return s ? JSON.parse(buka(priv, s.toString()).toString("utf8")) : {};
}

if (mode === "segel") {
  process.stdout.write(segel(readFileSync(a1, "utf8"), readFileSync(a2)));
} else if (mode === "kunci-publik") {
  const { pub } = await pasanganKunci();
  console.log(pub);
} else if (mode === "simpan") {
  const { priv, pub } = await pasanganKunci();
  const lama = await bacaBrankas(priv);
  const baru = { ...lama };
  if (process.env.PAKET?.trim()) {
    const isi = JSON.parse(buka(priv, process.env.PAKET).toString("utf8"));
    for (const [k, v] of Object.entries(isi)) baru[k] = v; // kredensial terbaru menimpa yang lama per layanan
    console.log(`paket kredensial pemilik dibuka: ${Object.keys(isi).join(", ")}`);
  }
  if (process.env.SEMUA_SECRET) {
    const s = JSON.parse(process.env.SEMUA_SECRET);
    delete s.github_token;
    delete s.GITHUB_TOKEN;
    baru.github_secret = { ...(lama.github_secret || {}), [env("BRANKAS_PEMILIK")]: s };
    console.log(`secret GitHub ${env("BRANKAS_PEMILIK")}: ${Object.keys(s).length} nama disalin`);
  }
  baru._diperbarui = new Date().toISOString();
  await taruhObj("brankas/kredensial.segel", Buffer.from(segel(pub, Buffer.from(JSON.stringify(baru)))));
  // Daftar NAMA (tanpa nilai) untuk catatan pemilik & AI berikutnya.
  const daftar = { diperbarui: baru._diperbarui, bucket: env("BRANKAS_BUCKET"), nama: nama(baru).filter((n) => n !== "_diperbarui") };
  await taruhObj("brankas/daftar-nama.json", Buffer.from(JSON.stringify(daftar, null, 2)), "application/json");
  console.log(`brankas tersimpan: ${daftar.nama.length} entri → r2://${env("BRANKAS_BUCKET")}/brankas/kredensial.segel`);
  for (const n of daftar.nama) console.log(`  · ${n}`);
} else if (mode === "daftar") {
  const { priv } = await pasanganKunci();
  for (const n of nama(await bacaBrankas(priv))) console.log(n);
} else if (mode === "ambil") {
  const { priv } = await pasanganKunci();
  const v = dapat(await bacaBrankas(priv), a1);
  if (v == null || v === "") throw new Error(`${a1} tidak ada di brankas`);
  const s = typeof v === "string" ? v : JSON.stringify(v);
  console.log(`::add-mask::${s}`);
  if (process.env.GITHUB_ENV) appendFileSync(process.env.GITHUB_ENV, `${a2}<<__BRANKAS__\n${s}\n__BRANKAS__\n`);
  else writeFileSync(1, ""); // di luar runner: tidak pernah dicetak
  console.log(`${a2} diisi dari brankas (${a1})`);
} else {
  console.error("mode: kunci-publik | segel | simpan | daftar | ambil");
  process.exit(2);
}
