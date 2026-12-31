/**
 * Alamat lembaga (mi., ra., mts., pmbm., …) dan media. di zona yapida.sch.id, dijalankan deploy.yml sebelum `wrangler deploy`.
 *
 * - Satu catatan wildcard `*` (AAAA 100::, lewat Cloudflare) + rute Worker `*.<domain>/*`: lembaga baru di portal langsung
 *   punya alamat tanpa deploy.
 * - Tidak pernah menghapus atau mengubah catatan DNS yang ada. Subdomain lain yang sudah dipakai layanan lain dan lewat
 *   Cloudflare diberi rute tanpa Worker, agar tetap menuju layanannya sendiri.
 * - Foto dan video (bucket yapida-media, memang untuk umum) dilayani media.<domain> langsung dari R2 + cache Cloudflare,
 *   tanpa memakai jatah permintaan Worker. Berkas pribadi ada di bucket lain (yapida-data) dan tidak pernah lewat sini.
 *
 * Log repo ini publik: hanya nama dan jenis catatan yang ditulis, bukan isinya.
 */
import { appendFileSync } from 'node:fs';

export const NAMA_KITA = ['mi', 'ra', 'mts', 'masjid', 'musholla', 'ponpes', 'tpq', 'majlis', 'blkk', 'bmt', 'koperasi', 'mart', 'lksa', 'santunan', 'upz', 'pmbm', 'spmb'];
const HOST = new Set(['A', 'AAAA', 'CNAME']);

/** Rencana murni (diuji): catatan yang perlu dibuat dan rute tanpa Worker yang perlu dipasang. */
export function rencana(domain, catatan, rute, bucketMedia = `media.${domain}`) {
  const host = catatan.filter((r) => HOST.has(r.type));
  const ada = (n) => host.some((r) => r.name === n);
  const bintang = host.find((r) => r.name === `*.${domain}`);
  const milikKita = !bintang || (bintang.type === 'AAAA' && bintang.content === '100::');
  const buat = [];
  if (!bintang) buat.push(`*.${domain}`);
  else if (!milikKita) for (const n of NAMA_KITA) if (!ada(`${n}.${domain}`)) buat.push(`${n}.${domain}`);
  const lewati = new Set([domain, `www.${domain}`, `*.${domain}`, ...NAMA_KITA.map((n) => `${n}.${domain}`)]);
  const lain = [...new Set([bucketMedia, ...host.filter((r) => r.proxied && !lewati.has(r.name) && r.name.endsWith(`.${domain}`)).map((r) => r.name)])];
  const tanpaWorker = lain.filter((n) => !rute.some((r) => r.pattern === `${n}/*`)).map((n) => `${n}/*`);
  // Nama kita yang sudah dipakai layanan lain: dilaporkan, tidak diubah.
  const bentrok = NAMA_KITA.map((n) => `${n}.${domain}`).filter((n) => host.some((r) => r.name === n && !(r.type === 'AAAA' && r.content === '100::')));
  const pola = milikKita ? [`*.${domain}/*`] : NAMA_KITA.map((n) => `${n}.${domain}/*`);
  return { buat, tanpaWorker, bentrok, pola };
}

async function jalan() {
  const { CLOUDFLARE_API_KEY: K, CLOUDFLARE_EMAIL: E, CLOUDFLARE_ACCOUNT_ID: AKUN, DOMAIN, ZONE_ID, GITHUB_ENV } = process.env;
  const API = 'https://api.cloudflare.com/client/v4';
  const cf = async (metode, jalur, isi) => {
    const r = await fetch(`${API}${jalur}`, { method: metode, headers: { 'X-Auth-Key': K, 'X-Auth-Email': E, 'content-type': 'application/json' }, body: isi ? JSON.stringify(isi) : undefined, signal: AbortSignal.timeout(30_000) });
    const j = await r.json().catch(() => ({ success: false, errors: [{ message: `HTTP ${r.status}` }] }));
    return { ok: j.success === true, hasil: j.result, info: j.result_info, galat: (j.errors ?? []).map((e) => e.message).join('; ') };
  };
  const catatan = [];
  for (let hal = 1; hal < 20; hal++) {
    const r = await cf('GET', `/zones/${ZONE_ID}/dns_records?per_page=100&page=${hal}`);
    if (!r.ok) throw new Error(`daftar DNS gagal: ${r.galat}`);
    catatan.push(...r.hasil);
    if (hal >= (r.info?.total_pages ?? 1)) break;
  }
  const rute = await cf('GET', `/zones/${ZONE_ID}/workers/routes`);
  if (!rute.ok) throw new Error(`daftar rute gagal: ${rute.galat}`);
  const p = rencana(DOMAIN, catatan, rute.hasil);
  console.log('catatan host yang ada:', catatan.filter((r) => HOST.has(r.type)).map((r) => `${r.name} ${r.type}${r.proxied ? ' (Cloudflare)' : ''}`).join(', ') || '-');
  if (p.bentrok.length) console.log(`::warning::Sudah dipakai catatan lain, tidak diubah: ${p.bentrok.join(', ')}`);
  // Pengecualian dipasang lebih dulu, baru wildcard: tidak ada saat di mana layanan lain tersambar.
  for (const pattern of p.tanpaWorker) {
    const r = await cf('POST', `/zones/${ZONE_ID}/workers/routes`, { pattern });
    console.log(`rute tanpa Worker ${pattern}: ${r.ok ? 'dipasang' : r.galat}`);
    if (!r.ok) throw new Error(`rute ${pattern} gagal: ${r.galat}`);
  }
  for (const name of p.buat) {
    const r = await cf('POST', `/zones/${ZONE_ID}/dns_records`, { type: 'AAAA', name, content: '100::', proxied: true, ttl: 1, comment: 'alamat lembaga (deploy alhuda)' });
    console.log(`DNS ${name}: ${r.ok ? 'dibuat' : r.galat}`);
    if (!r.ok) throw new Error(`DNS ${name} gagal: ${r.galat}`);
  }
  appendFileSync(GITHUB_ENV, `POLA_LEMBAGA=${p.pola.join(' ')}\n`);

  // Domain media: gagal di sini tidak menggagalkan deploy, foto tetap dilayani Worker di /f/.
  const media = `media.${DOMAIN}`;
  const jalurR2 = `/accounts/${AKUN}/r2/buckets/yapida-media/domains/custom`;
  let d = await cf('GET', `${jalurR2}/${media}`);
  if (!d.ok) d = await cf('POST', jalurR2, { domain: media, zoneId: ZONE_ID, enabled: true, minTLS: '1.2' });
  const siap = d.ok && d.hasil?.enabled !== false && d.hasil?.status?.ownership === 'active' && d.hasil?.status?.ssl === 'active';
  console.log(`domain media: ${d.ok ? (siap ? 'aktif' : 'menunggu sertifikat') : d.galat}`);
  if (siap) {
    const r = await fetch(`https://${media}/f/2026/12/edv4j1phpxge0smfjz38.jpg`, { method: 'HEAD', signal: AbortSignal.timeout(15_000) }).catch(() => null);
    console.log(`uji media: ${r?.status ?? 'tidak tersambung'}`);
    if (r?.status === 200) appendFileSync(GITHUB_ENV, `MEDIA_URL=https://${media}\n`);
  }
}
if (process.argv[1]?.endsWith('alamat.mjs')) await jalan();
