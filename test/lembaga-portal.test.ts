/* Alamat sendiri tiap lembaga, akun panitia PMBM, banner & petugas, statistik per lembaga, email lembaga, dan lonceng pemberitahuan. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { AKUN_PERTAMA } from '../src/routes/portal.ts';
import { FakeR2 } from './fake-r2.ts';
import worker from '../src/index.ts';
import { Store } from '../src/lib/store.ts';
import { b64url, fromB64url, hmac } from '../src/lib/crypto.ts';
import type { Env } from '../src/env.ts';
import { createUser, listUsers, type Peran } from '../src/data/users.ts';
import { ensureSeed, listUnits } from '../src/data/site.ts';
import { ambil, daftar, simpan } from '../src/data/koleksi.ts';
import { BANNER, PETUGAS, PPDB } from '../src/data/defs.ts';
import { alamatLembaga, slugDariSub, subDari, subUntuk } from '../src/lib/host.ts';
import { bannerTampil, petugasAktif, simpanAturPmbm, statusPpdb } from '../src/data/pmbm.ts';
import { daftarSurel, hitungSurel, htmlKeTeks, kotakSemua, kotakTujuan, tarikSurel, uraiAlamat } from '../src/data/surel.ts';
import { adaBaru, alamatPushSah, hitungNotif, langganan, pemeriksaPendaftar } from '../src/data/notif.ts';
import { catatHadir, prefiksLembaga, ringkasan, tutupHari, type Ciri } from '../src/data/kunjungan.ts';

const PUB = new URL('../public/', import.meta.url).pathname;
const ASSETS = { fetch: async (req: Request) => { try { return new Response(fs.readFileSync(PUB + new URL(req.url).pathname.replace(/^\/+/, ''))); } catch { return new Response('tidak ada', { status: 404 }); } } } as unknown as Fetcher;
const RAHASIA = 'rahasia-uji-0123456789abcdef';
const PUSAT = 'yapida.sch.id';
const env = (x: Partial<Env> = {}): Env => ({ DATA: new FakeR2() as unknown as R2Bucket, MEDIA: new FakeR2() as unknown as R2Bucket, ASSETS, CANONICAL_HOST: PUSAT, SESSION_SECRET: RAHASIA, ...x });
const minta = async (e: Env, path: string, init: RequestInit & { sub?: string } = {}) => {
  const tunggu: Promise<unknown>[] = [];
  const r = await worker.fetch(new Request(`https://${init.sub ? `${init.sub}.` : ''}${PUSAT}${path}`, { redirect: 'manual', ...init }) as never, e, { waitUntil(p: Promise<unknown>) { tunggu.push(p); }, passThroughOnException() {} } as unknown as ExecutionContext);
  await Promise.all(tunggu);
  return r;
};
async function masuk(e: Env, peran: Peran, units: string[] = []) {
  const store = new Store(e.DATA);
  await ensureSeed(store);
  const u = await createUser(store, { nama: `Uji ${peran} ${units.join(',')}`, peran, units, pin: '40917', pepper: 'p', wajibGanti: false });
  const body = b64url(new TextEncoder().encode(JSON.stringify({ u: u.id, v: u.sv, x: Date.now() + 3_600_000 })));
  return { u, kue: `__Host-yp=${body}.${await hmac(RAHASIA, body)}` };
}
const kirim = (e: Env, path: string, kue: string, data: Record<string, string>, sub = '') => minta(e, path, { sub, method: 'POST', headers: { cookie: kue, 'sec-fetch-site': 'same-origin', 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(data).toString() });
const MADRASAH = ['ra-al-huda', 'mi-al-huda', 'mts-al-huda'];

test('alamat lembaga: nama pendek bolak-balik, lembaga baru otomatis, host asing diabaikan', async () => {
  assert.equal(subDari('mi.yapida.sch.id', PUSAT), 'mi');
  for (const h of [PUSAT, 'www.yapida.sch.id', 'mi.contoh.com', 'a.b.yapida.sch.id']) assert.equal(subDari(h, PUSAT), '', h);
  assert.equal(subUntuk('masjid-jami-al-huda'), 'masjid');
  assert.equal(subUntuk('klinik-al-huda'), 'klinik');
  assert.equal(subUntuk('pmbm-al-huda'), 'pmbm-al-huda', 'nama panitia tidak bisa direbut lembaga');
  const e = env(); await ensureSeed(new Store(e.DATA));
  const slugs = (await listUnits(new Store(e.DATA), true)).map((u) => u.slug);
  const sub = slugs.map(subUntuk);
  assert.equal(new Set(sub).size, slugs.length, 'tidak ada alamat kembar');
  slugs.forEach((s, i) => assert.equal(slugDariSub(sub[i]!, slugs), s));
  assert.equal(alamatLembaga('mi-al-huda', PUSAT), 'https://mi.yapida.sch.id/');
});

test('mi.yapida.sch.id: beranda, kepala, aplikasi, dan ikon milik MI; canonical dan halaman yayasan tetap di pusat', async () => {
  const e = env(); await ensureSeed(new Store(e.DATA));
  const r = await minta(e, '/', { sub: 'mi' });
  assert.equal(r.status, 200);
  const h = await r.text();
  assert.ok(h.includes('<link rel="canonical" href="https://yapida.sch.id/lembaga/mi-al-huda">'), 'canonical ke pusat');
  assert.ok(h.includes('merek-lembaga') && h.includes('id="pmbm"'));
  const m = (await (await minta(e, '/manifest.webmanifest', { sub: 'mi' })).json()) as { name: string; icons: { src: string }[] };
  assert.match(m.name, /MI/); assert.ok(m.icons[0]!.src.startsWith('/assets/ikon/mi-'));
  for (const s of ['mi', 'ra', 'mts', 'masjid', 'pmbm']) for (const n of [192, 512]) assert.ok(fs.existsSync(`${PUB}assets/ikon/${s}-${n}.png`));
  const q = await minta(e, '/quran', { sub: 'mi' });
  assert.equal(q.status, 302); assert.equal(q.headers.get('location'), 'https://yapida.sch.id/quran');
  assert.equal((await minta(e, '/', { sub: 'tidak-ada' })).headers.get('location'), 'https://yapida.sch.id/');
  assert.equal((await minta(e, '/', { sub: 'spmb' })).headers.get('location'), 'https://pmbm.yapida.sch.id/');
  assert.ok((await (await minta(e, '/lembaga/mi-al-huda')).text()).includes('href="https://mi.yapida.sch.id/"'));
});

test('masuk per alamat: hanya akun lembaga itu dan akun yayasan yang tampil dan diterima', async () => {
  const e = env();
  const mi = await masuk(e, 'lembaga', ['mi-al-huda']), ra = await masuk(e, 'lembaga', ['ra-al-huda']), ketua = await masuk(e, 'ketua');
  await new Store(e.DATA).put(AKUN_PERTAMA, { at: 1 });
  const h = await (await minta(e, '/masuk', { sub: 'mi' })).text();
  assert.ok(h.includes(mi.u.id) && h.includes(ketua.u.id) && !h.includes(ra.u.id));
  assert.equal((await minta(e, '/portal', { sub: 'mi', headers: { cookie: mi.kue } })).status, 200);
  assert.equal((await minta(e, '/portal', { sub: 'mi', headers: { cookie: ketua.kue } })).status, 200);
  assert.equal((await minta(e, '/portal', { sub: 'mi', headers: { cookie: ra.kue } })).status, 302, 'sesi lembaga lain ditolak');
  assert.equal((await minta(e, '/portal', { sub: 'pmbm', headers: { cookie: ra.kue } })).status, 302);
});

test('panitia PMBM: akun dibuat sekali, PIN-nya dipilih pimpinan, hanya membuka meja PMBM', async () => {
  const e = env(); const store = new Store(e.DATA);
  await ensureSeed(store); await store.put(AKUN_PERTAMA, { at: 1 });
  assert.equal((await minta(e, '/', { sub: 'pmbm' })).headers.get('location'), '/portal/pmbm');
  const h = await (await minta(e, '/masuk', { sub: 'pmbm' })).text();
  assert.ok(h.includes('Panitia PMBM'));
  await minta(e, '/masuk', { sub: 'pmbm' });
  const a = (await listUsers(store)).filter((x) => x.peran === 'panitia');
  assert.equal(a.length, 1); assert.deepEqual([...a[0]!.units].sort(), [...MADRASAH].sort());
  // Super Admin memilih sendiri PIN-nya lewat papan angka teracak; admin lembaga tidak bisa.
  const pilih = `/portal/pengguna/${a[0]!.id}/pilih-pin`, uji = '70518';
  const sup = await masuk(e, 'super'), adm = await masuk(e, 'lembaga', ['mi-al-huda']);
  assert.equal((await minta(e, pilih, { headers: { cookie: adm.kue } })).status, 403);
  const papan = async (path: string, sub: string, kue: string) => {
    const r = await minta(e, path, { sub, headers: { cookie: kue } });
    const ck = r.headers.get('set-cookie')!.split(';')[0]!;
    const perm = (JSON.parse(new TextDecoder().decode(fromB64url(ck.slice(ck.indexOf('=') + 1).split('.')[0]!))) as { p: string }).p;
    return { ck, pos: (pin: string) => [...pin].map((x) => perm.indexOf(x)).join('') };
  };
  const p1 = await papan(pilih, '', sup.kue);
  assert.match((await kirim(e, pilih, `${sup.kue}; ${p1.ck}`, { k: p1.pos('11111'), k2: p1.pos('11111') })).headers.get('location')!, /g=lemah/);
  const p2 = await papan(pilih, '', sup.kue);
  assert.match((await kirim(e, pilih, `${sup.kue}; ${p2.ck}`, { k: p2.pos(uji), k2: p2.pos(uji) })).headers.get('location')!, /ok=pin/);
  const p3 = await papan('/masuk', 'pmbm', '');
  const m = await kirim(e, '/masuk', p3.ck, { u: a[0]!.id, k: p3.pos(uji) }, 'pmbm');
  assert.equal(m.headers.get('location'), '/portal/pmbm', 'panitia masuk dengan PIN pilihan, langsung ke mejanya');
  const { kue } = await masuk(e, 'panitia', MADRASAH);
  const buka = (p: string) => minta(e, p, { sub: 'pmbm', headers: { cookie: kue } });
  assert.equal((await buka('/portal')).headers.get('location'), '/portal/pmbm');
  for (const p of ['/portal/pmbm', '/portal/k/ppdb', '/portal/k/pendaftar', '/portal/k/banner', '/portal/k/petugas', '/portal/k/banner/baru', '/portal/surel', '/portal/akun', '/portal/panduan', '/portal/notif']) assert.equal((await buka(p)).status, 200, p);
  for (const p of ['/portal/pengguna', '/portal/siswa', '/portal/k/kabar', '/portal/k/kwitansi', '/portal/situs', '/portal/statistik', '/portal/pesan', '/portal/log', '/portal/saran']) assert.equal((await buka(p)).status, 403, p);
  const meja = await (await buka('/portal/pmbm')).text();
  assert.ok(meja.includes('Petugas WhatsApp') && !meja.includes('href="/portal/pengguna"') && !meja.includes('href="/portal/siswa"'));
  // petugas bersama (yayasan) dan tulisan beranda boleh diubah panitia; admin lembaga tidak
  assert.equal((await kirim(e, '/portal/k/petugas/baru', kue, { unit: 'yayasan', judul: 'Bu Siti', status: 'tayang', d_wa: '0812-0000-1111', d_aktif: 'nyala', d_urut: '2' }, 'pmbm')).status, 302);
  assert.equal((await kirim(e, '/portal/k/petugas/baru', kue, { unit: 'masjid-jami-al-huda', judul: 'X', status: 'tayang', d_wa: '0812-0000-1111', d_aktif: 'nyala', d_urut: '2' }, 'pmbm')).status, 400);
  assert.ok((await (await minta(e, '/')).text()).includes('https://wa.me/6281200001111?text='), 'petugas baru langsung tampil di beranda');
  await simpanAturPmbm(store, { jalur: 'situs' });
  assert.equal((await kirim(e, '/portal/pmbm', kue, { tampil: '1', judul: 'Ayo Daftar', latar: 'zamrud', langkah: 'Isi formulir\nTunggu kabar' }, 'pmbm')).status, 302);
  const b = await (await minta(e, '/')).text();
  assert.ok(b.includes('Ayo Daftar') && b.includes('pm-latar-zamrud') && b.includes('Tunggu kabar'));
  assert.equal((await kirim(e, '/portal/pmbm', adm.kue, { judul: 'Diambil alih' })).status, 403);
  assert.equal((await kirim(e, '/portal/pmbm', kue, {}, 'pmbm')).status, 302);
  assert.ok(!(await (await minta(e, '/')).text()).includes('id="pmbm"'), 'centang dilepas: bagian PMBM tidak tampil');
});

test('banner, petugas, dan jadwal: otomatis menurut tanggal atau manual', () => {
  const it = (u: string, x: Record<string, string | number>, g = 'g/a.jpg') => ({ id: `x${u}${JSON.stringify(x).length}`, u, j: 'J', sl: 's', s: 'tayang', t: 0, g, x }) as never;
  const kini = '2027-02-01';
  assert.equal(statusPpdb({ mode: 'otomatis', buka: '2027-01-04', tutup: '2027-03-31' }, kini), 'buka');
  assert.equal(statusPpdb({ mode: 'tutup', buka: '2027-01-04', tutup: '2027-03-31' }, kini), 'tutup');
  assert.equal(statusPpdb({ mode: 'buka', buka: '2027-04-01', tutup: '2027-05-31' }, kini), 'buka');
  assert.equal(statusPpdb({ buka: '2027-04-01', tutup: '2027-05-31' }, kini), 'segera');
  const p = [it('yayasan', { wa: '081200000001', aktif: 'nyala' }), it('mi-al-huda', { wa: '081200000002', aktif: 'otomatis', mulai: '2027-03-01' }), it('ra-al-huda', { wa: '081200000003', aktif: 'mati' })];
  assert.equal(petugasAktif(p, 'mi-al-huda', kini)[0]!.wa, '6281200000001', 'belum mulai melayani: petugas bersama');
  assert.equal(petugasAktif(p, 'mi-al-huda', '2027-03-02')[0]!.wa, '6281200000002');
  assert.equal(petugasAktif(p, 'ra-al-huda', kini)[0]!.wa, '6281200000001');
  const b = [it('mi-al-huda', { tempat: 'lembaga' }), it('ra-al-huda', { tempat: 'semua', sampai: '2027-01-31' }), it('mts-al-huda', { tempat: 'beranda' })];
  assert.deepEqual(bannerTampil(b, 'beranda', undefined, kini).map((x) => x.unit), ['mts-al-huda']);
  assert.deepEqual(bannerTampil(b, 'lembaga', 'mi-al-huda', kini).map((x) => x.unit), ['mi-al-huda']);
});

test('banner yang ditambahkan di portal tampil di beranda dan halaman lembaganya', async () => {
  const e = env(); const store = new Store(e.DATA); await ensureSeed(store);
  await simpan(store, BANNER, { unit: 'ra-al-huda', status: 'tayang', judul: 'Brosur RA', d: { gambar: '2026/12/abcdefghij0123456789.jpg', tempat: 'semua', urut: 1 } });
  await simpan(store, PETUGAS, { unit: 'ra-al-huda', status: 'tayang', judul: 'Bu RA', d: { wa: '0813-1111-2222', aktif: 'nyala', urut: 1 } });
  for (const [p, sub] of [['/', ''], ['/lembaga/ra-al-huda', ''], ['/', 'ra'], ['/ppdb', '']] as const) assert.ok((await (await minta(e, p, { sub })).text()).includes('abcdefghij0123456789'), `${sub}${p}`);
  assert.ok((await (await minta(e, '/', { sub: 'ra' })).text()).includes('https://wa.me/6281311112222?text='));
});

test('statistik: tiap lembaga punya hitungan sendiri; pimpinan melihat semuanya', async () => {
  const e = env(); const store = new Store(e.DATA);
  const ciri: Ciri = { p: 'ponsel', o: 'Android', b: 'Chrome', w: 0 };
  const kini = Date.UTC(2027, 0, 5, 5);
  const mi = prefiksLembaga('mi-al-huda');
  await catatHadir(store, 'a'.repeat(32), ciri, 'buka', false, kini);
  await catatHadir(store, 'b'.repeat(32), ciri, 'buka', false, kini);
  await catatHadir(store, 'b'.repeat(32), ciri, 'buka', false, kini, mi);
  assert.equal((await ringkasan(store, kini)).hari, 2, 'data lembaga tidak ikut terhitung di seluruh situs');
  assert.equal((await ringkasan(store, kini, mi)).hari, 1);
  await tutupHari(store, kini + 86_400_000, ['mi-al-huda', 'ra-al-huda']);
  assert.equal((await ringkasan(store, kini + 86_400_000, mi)).harian.at(-2)!.n, 1, 'rekap kemarin per lembaga');
  const kepala = await masuk(e, 'kepala', ['mi-al-huda']), ketua = await masuk(e, 'ketua');
  const buka = (kue: string, q = '') => minta(e, `/portal/statistik${q}`, { headers: { cookie: kue } });
  assert.equal((await buka(kepala.kue)).status, 200);
  assert.equal((await buka(kepala.kue, '?lembaga=ra-al-huda')).status, 403);
  assert.equal((await buka(kepala.kue, '?lembaga=')).status, 403);
  assert.ok((await (await buka(ketua.kue)).text()).includes('Pengunjung tiap lembaga hari ini'));
  assert.equal((await buka(ketua.kue, '?lembaga=ra-al-huda')).status, 200);
});

test('email: alamat per lembaga, tujuan, dan HTML menjadi teks', async () => {
  const e = env(); await ensureSeed(new Store(e.DATA));
  const semua = kotakSemua(await listUnits(new Store(e.DATA), true), PUSAT);
  const alamat = semua.map((k) => k.alamat);
  for (const a of ['salam@yapida.sch.id', 'pmbm@yapida.sch.id', 'mi@yapida.sch.id', 'ra@yapida.sch.id', 'mts@yapida.sch.id', 'masjid@yapida.sch.id']) assert.ok(alamat.includes(a), a);
  assert.equal(new Set(alamat).size, alamat.length);
  assert.equal(kotakTujuan(['Bu Guru <MI@yapida.sch.id>'], semua, PUSAT), 'mi-al-huda');
  assert.equal(kotakTujuan(['info@yapida.sch.id'], semua, PUSAT), 'yayasan', 'alamat tak dikenal masuk kotak yayasan');
  assert.equal(kotakTujuan(['orang@contoh.com'], semua, PUSAT), null);
  assert.deepEqual(uraiAlamat('"Budi, S.Pd" <budi@contoh.com>'), { alamat: 'budi@contoh.com', nama: 'Budi, S.Pd' });
  assert.equal(htmlKeTeks('<style>x</style><p>Halo &amp; salam</p><script>alert(1)</script><a href="https://a.id/x">buka</a>'), 'Halo & salam\nbuka (https://a.id/x)');
});

test('email: masuk ke portal lembaganya, dibaca, dibalas, dan tertutup bagi lembaga lain', async () => {
  const e = env({ RESEND_API_KEY: 'kunci-uji', RESEND_BASE: 'https://resend.uji' } as Partial<Env>); const store = new Store(e.DATA);
  const mi = await masuk(e, 'lembaga', ['mi-al-huda']), ra = await masuk(e, 'lembaga', ['ra-al-huda']), ketua = await masuk(e, 'ketua'), guru = await masuk(e, 'kontributor', ['mi-al-huda']);
  const surat = { id: 'r-1', to: ['mi@yapida.sch.id'], from: 'Orang Tua <ortu@contoh.com>', subject: 'Tanya <b>biaya</b>', created_at: '2026-12-31T05:00:00Z', message_id: '<abc@contoh.com>', attachments: [{ id: 'a1', filename: 'kk.pdf', content_type: 'text/html', size: 4 }] };
  const terkirim: { to: string[]; from: string; headers?: Record<string, string>; subject: string; text: string }[] = [];
  const asli = globalThis.fetch;
  globalThis.fetch = (async (u: string | URL | Request, init?: RequestInit) => {
    const url = String(u);
    const j = (x: unknown) => new Response(JSON.stringify(x), { headers: { 'content-type': 'application/json' } });
    if (url.startsWith('https://resend.uji')) assert.equal((init?.headers as Record<string, string>).authorization, 'Bearer kunci-uji');
    if (url === 'https://resend.uji/emails/receiving?limit=100') return j({ data: [surat] });
    if (url === 'https://resend.uji/emails/receiving/r-1') return j({ ...surat, html: '<p>Berapa <i>biaya</i> masuk?</p><script>alert(1)</script>' });
    if (url === 'https://resend.uji/emails/receiving/r-1/attachments/a1') return j({ download_url: 'https://berkas.uji/a1', size: 4 });
    if (url === 'https://berkas.uji/a1') return new Response('isi!');
    if (url === 'https://resend.uji/emails') { terkirim.push(JSON.parse(String(init?.body))); return j({ id: 's-1' }); }
    throw new Error(`alamat tak terduga ${url}`);
  }) as typeof fetch;
  try {
    const units = await listUnits(store, true);
    assert.equal((await tarikSurel(e, store, units)).length, 1);
    assert.equal((await tarikSurel(e, store, units)).length, 0, 'tidak diambil dua kali');
    assert.equal((await hitungSurel(store))['mi-al-huda'], 1);
    const [it] = await daftarSurel(store, 'mi-al-huda', 'm');
    const jalur = `/portal/surel/mi-al-huda/${it!.id}`;
    const buka = (kue: string, p = jalur) => minta(e, p, { headers: { cookie: kue } });
    assert.equal((await hitungNotif(store, mi.u)).butir.find((b) => b.jenis === 'surel')?.n, 1);
    assert.equal((await hitungNotif(store, ra.u)).butir.find((b) => b.jenis === 'surel'), undefined);
    assert.equal((await buka(ra.kue)).status, 403);
    assert.equal((await buka(guru.kue, '/portal/surel')).status, 403);
    assert.equal((await buka(ra.kue, `${jalur}/lampiran/0`)).status, 404);
    const h = await (await buka(ketua.kue)).text();
    assert.ok(h.includes('Berapa biaya masuk?') && h.includes('Tanya &lt;b&gt;biaya&lt;/b&gt;') && !h.includes('alert(1)'));
    assert.equal((await hitungSurel(store))['mi-al-huda'], 0, 'sudah dibaca');
    const l = await buka(mi.kue, `${jalur}/lampiran/0`);
    assert.equal(l.status, 200); assert.equal(l.headers.get('content-type'), 'application/octet-stream'); assert.match(l.headers.get('content-disposition')!, /^attachment/);
    assert.equal((await kirim(e, `${jalur}/balas`, ra.kue, { teks: 'x' })).status, 403);
    assert.equal((await kirim(e, `${jalur}/balas`, mi.kue, { teks: 'Gratis, Bu.' })).status, 302);
    assert.deepEqual(terkirim[0]!.to, ['ortu@contoh.com']);
    assert.match(terkirim[0]!.from, /<mi@yapida\.sch\.id>$/);
    assert.equal(terkirim[0]!.headers!['In-Reply-To'], '<abc@contoh.com>');
    assert.equal((await daftarSurel(store, 'mi-al-huda', 'k')).length, 1);
    assert.equal((await kirim(e, '/portal/surel/tulis', mi.kue, { kotak: 'ra-al-huda', ke: 'a@contoh.com', subjek: 'x', teks: 'x' })).status, 403, 'tidak bisa memakai alamat lembaga lain');
    assert.equal((await kirim(e, '/portal/surel/tulis', mi.kue, { kotak: 'mi-al-huda', ke: 'bukan-alamat', subjek: 'x', teks: 'x' })).status, 400);
    assert.equal(terkirim.length, 1);
  } finally { globalThis.fetch = asli; }
});

test('lonceng: pendaftar baru dan isi menunggu tinjauan menyalakan hitungan dan notifikasi perangkat yang berhak', async () => {
  const e = env(); const store = new Store(e.DATA);
  const mi = await masuk(e, 'lembaga', ['mi-al-huda']), ra = await masuk(e, 'lembaga', ['ra-al-huda']), guru = await masuk(e, 'kontributor', ['mi-al-huda']);
  assert.equal(alamatPushSah('https://fcm.googleapis.com/fcm/send/x'), true);
  for (const x of ['http://fcm.googleapis.com/x', 'https://contoh.com/x', 'https://fcm.googleapis.com.contoh.com/x', '']) assert.equal(alamatPushSah(x), false, x);
  const daftarPush = (kue: string, endpoint: string) => minta(e, '/portal/notif/langganan', { method: 'POST', headers: { cookie: kue, 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' }, body: JSON.stringify({ endpoint }) });
  assert.equal((await daftarPush(mi.kue, 'https://fcm.googleapis.com/fcm/send/mi')).status, 200);
  assert.equal((await daftarPush(mi.kue, 'https://contoh.com/curi')).status, 400);
  await langganan(store, ra.u, 'https://fcm.googleapis.com/fcm/send/ra');
  await simpanAturPmbm(store, { jalur: 'situs' });
  const g = await simpan(store, PPDB, { unit: 'mi-al-huda', status: 'tayang', judul: 'Uji', d: { tahun: '2027/2028', buka: '2000-01-01', tutup: '2099-01-01', formulir: true, ringkasan: 'Uji.', mode: 'otomatis' } });
  const push: string[] = [];
  const asli = globalThis.fetch;
  globalThis.fetch = (async (u: string | URL | Request, init?: RequestInit) => { push.push(String(u)); assert.match((init?.headers as Record<string, string>).authorization!, /^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=[\w-]+$/); return new Response(null, { status: 201 }); }) as typeof fetch;
  try {
    const r = await kirim(e, `/ppdb/${g.slug}`, '', { nama: 'Ahmad Uji', d_kelas: 'Kelas 1', d_kelamin: 'L', d_tempatLahir: 'Bekasi', d_tanggalLahir: '2020-03-14', d_wali: 'Bapak Uji', d_telepon: '081200000000', d_alamat: 'Sukakarya' });
    assert.equal(r.status, 201);
    assert.deepEqual(push, ['https://fcm.googleapis.com/fcm/send/mi'], 'hanya pengelola lembaga itu');
    type J = { sama?: boolean; cap: number; total: number; butir: { jenis: string; n: number }[] };
    const tanya = async (kue: string, q = '') => (await (await minta(e, `/portal/notif${q}`, { headers: { cookie: kue } })).json()) as J;
    const j = await tanya(mi.kue);
    assert.deepEqual(j.butir.map((b) => [b.jenis, b.n]), [['pendaftar', 1]]);
    assert.deepEqual(await tanya(mi.kue, `?cap=${j.cap}`), { sama: true, cap: j.cap }, 'tidak ada yang baru: satu pembacaan saja');
    assert.equal((await kirim(e, '/portal/k/kabar/baru', guru.kue, { unit: 'mi-al-huda', judul: 'Lomba', status: 'tinjau', d_kategori: 'kegiatan', d_isi: 'Isi kabar lomba madrasah.', d_ringkasan: 'Lomba.' })).status, 302);
    const k = await tanya(mi.kue, `?cap=${j.cap}`);
    assert.equal(k.butir.find((b) => b.jenis === 'tinjau')?.n, 1);
    const id = (await daftar(store, 'kabar', { limit: 50 })).find((x) => x.j === 'Lomba')!.id;
    assert.equal((await ambil(store, 'kabar', id))!.status, 'tinjau');
    assert.equal((await kirim(e, `/portal/k/kabar/${id}`, mi.kue, { unit: 'mi-al-huda', judul: 'Lomba', status: 'tayang', d_kategori: 'kegiatan', d_isi: 'Isi kabar lomba madrasah.', d_ringkasan: 'Lomba.' })).status, 302);
    assert.equal((await tanya(mi.kue)).butir.find((b) => b.jenis === 'tinjau'), undefined, 'sudah ditayangkan');
    push.length = 0;
    await adaBaru(e, store, pemeriksaPendaftar('ra-al-huda'));
    assert.deepEqual(push, ['https://fcm.googleapis.com/fcm/send/ra']);
  } finally { globalThis.fetch = asli; }
});

test('mi.yapida.sch.id: form masuk siswa diganti Link Kelas', async () => {
  const e = env(); await ensureSeed(new Store(e.DATA));
  const r = await minta(e, '/siswa', { sub: 'mi' });
  assert.equal(r.status, 302); assert.equal(r.headers.get('location'), '/#link-kelas');
  const h = await (await minta(e, '/', { sub: 'mi' })).text();
  assert.ok(h.includes('id="link-kelas"') && h.includes('href="https://6mi.yapida.sch.id/"'));
});
