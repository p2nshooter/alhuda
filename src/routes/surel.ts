/** Email lembaga di portal (src/data/surel.ts): tiap lembaga kotaknya sendiri; super admin, ketua, dan admin yayasan semuanya. */
import { Hono } from 'hono';
import type { Ctx, HonoEnv } from '../lib/session.ts';
import { listUnits } from '../data/site.ts';
import { limit } from '../lib/ratelimit.ts';
import { ambilSurel, bolehKotak, daftarSurel, domainSurel, hapusSurel, hitungSurel, kirimSurel, kotakSemua, SAH, surelSiap, tandaiBaca, tarikSurel, uraiAlamat, type Kotak, type Surel } from '../data/surel.ts';
import { bacaSurelPage, daftarSurelPage, tulisSurelPage } from '../pages/surel.ts';
import { catat, jaga, tampil, tanpaCache, tolak } from './portal.ts';

export const surel = new Hono<HonoEnv>();
const pastikan = async (c: Ctx, next: () => Promise<void>) => (c.get('user') ? next() : jaga(c, next));
surel.use('/portal/surel', pastikan);
surel.use('/portal/surel/*', pastikan);

/** Kotak yang boleh dibuka akun ini; di alamat lembaga (mi.yapida.sch.id) kotak lembaga itu yang pertama. */
async function kotakSaya(c: Ctx): Promise<Kotak[]> {
  const u = c.get('user')!;
  const semua = kotakSemua(await listUnits(c.get('store'), true), domainSurel(c.env)).filter((k) => bolehKotak(u, k.id));
  const utama = c.get('lembaga') ?? c.get('sub');
  return utama ? [...semua.filter((k) => k.id === utama), ...semua.filter((k) => k.id !== utama)] : semua;
}
const AKTIF = '/portal/surel';

surel.get('/portal/surel', async (c) => {
  const semua = await kotakSaya(c);
  if (!semua.length) return tolak(c, 'Akun ini tidak memegang kotak email.');
  const kotak = semua.find((k) => k.id === c.req.query('kotak')) ?? semua[0]!;
  const arah = c.req.query('arah') === 'k' ? 'k' : 'm';
  const [items, belum] = await Promise.all([daftarSurel(c.get('store'), kotak.id, arah), hitungSurel(c.get('store'))]);
  const n = c.req.query('baru');
  return tampil(c, { judul: 'Email', aktif: AKTIF, kilat: n !== undefined ? { ok: Number(n) ? `${Number(n)} email baru masuk.` : 'Tidak ada email baru.' } : c.req.query('terkirim') ? { ok: 'Email terkirim.' } : c.req.query('galat') ? { galat: 'Server email belum bisa dihubungi. Coba lagi sebentar.' } : undefined, body: daftarSurelPage({ kotak, semua, belum, arah, items, siap: surelSiap(c.env) }) });
});

surel.post('/portal/surel/periksa', async (c) => {
  const semua = await kotakSaya(c);
  const f = await c.req.parseBody();
  const kotak = semua.find((k) => k.id === String(f.kotak ?? '')) ?? semua[0];
  if (!kotak) return tolak(c);
  if (!(await limit(c.env, `surel-periksa:${c.get('user')!.id}`, 20, 600))) return c.redirect(`${AKTIF}?kotak=${kotak.id}`);
  try {
    const baru = await tarikSurel(c.env, c.get('store'), await listUnits(c.get('store'), true));
    return c.redirect(`${AKTIF}?kotak=${kotak.id}&baru=${baru.filter((s) => s.kotak === kotak.id).length}`);
  } catch (err) {
    console.error('periksa surel', err instanceof Error ? err.message : err);
    return c.redirect(`${AKTIF}?kotak=${kotak.id}&galat=1`);
  }
});

const pecah = (t: unknown) => String(t ?? '').split(/[,;\n]+/).map((x) => uraiAlamat(x).alamat).filter(Boolean);
type Berkas = { nama: string; tipe: string; isi: string; besar: number }[];
async function bacaBerkas(f: Record<string, unknown>): Promise<Berkas | string> {
  const arr = (Array.isArray(f.berkas) ? f.berkas : [f.berkas]).filter((x): x is File => x instanceof File && x.size > 0);
  if (arr.length > 3) return 'Lampiran paling banyak 3 berkas.';
  if (arr.reduce((n, x) => n + x.size, 0) > 5 * 1024 * 1024) return 'Jumlah lampiran lebih dari 5 MB.';
  return Promise.all(arr.map(async (x) => {
    const b = new Uint8Array(await x.arrayBuffer());
    let s = '';
    for (let i = 0; i < b.length; i += 32_768) s += String.fromCharCode(...b.subarray(i, i + 32_768));
    return { nama: x.name.replace(/[\\/\r\n"]/g, '_').slice(0, 120) || 'lampiran', tipe: x.type || 'application/octet-stream', isi: btoa(s), besar: x.size };
  }));
}
const kaki = (k: Kotak) => (k.id === 'yayasan' ? `Yayasan Al-Huda Yapida\n${k.alamat}` : `${k.nama}\nYayasan Al-Huda Yapida\n${k.alamat}`);

surel.get('/portal/surel/tulis', async (c) => {
  const semua = await kotakSaya(c);
  const kotak = semua.find((k) => k.id === c.req.query('kotak')) ?? semua[0];
  if (!kotak) return tolak(c);
  return tampil(c, { judul: 'Tulis email', aktif: AKTIF, body: tulisSurelPage({ kotak, semua, ke: (c.req.query('ke') ?? '').slice(0, 200), cc: '', subjek: '', teks: '' }) });
});

surel.post('/portal/surel/tulis', async (c) => {
  const semua = await kotakSaya(c);
  const f = (await c.req.parseBody({ all: true })) as Record<string, unknown>;
  const kotak = semua.find((k) => k.id === String(f.kotak ?? ''));
  if (!kotak) return tolak(c);
  const ke = [...new Set(pecah(f.ke))], cc = [...new Set(pecah(f.cc))].filter((x) => !ke.includes(x));
  const subjek = String(f.subjek ?? '').replace(/\s+/g, ' ').trim().slice(0, 180), teks = String(f.teks ?? '').replace(/\r\n?/g, '\n').trim().slice(0, 20_000);
  const berkas = await bacaBerkas(f);
  const galat = !ke.length ? 'Isi alamat tujuan.' : [...ke, ...cc].find((x) => !SAH.test(x)) ? `Alamat ${[...ke, ...cc].find((x) => !SAH.test(x))} tidak sah.` : ke.length + cc.length > 10 ? 'Paling banyak 10 alamat sekali kirim.' : !subjek ? 'Isi judul email.' : !teks ? 'Isi email masih kosong.' : typeof berkas === 'string' ? berkas : '';
  const ulang = (g: string) => tampil(c, { judul: 'Tulis email', aktif: AKTIF, status: 400, body: tulisSurelPage({ kotak, semua, ke: String(f.ke ?? ''), cc: String(f.cc ?? ''), subjek, teks, galat: g }) });
  if (galat) return ulang(galat);
  const h = await kirimSurel(c.env, c.get('store'), { kotak, ke, cc, subjek, teks, oleh: c.get('user')!.nama, kaki: kaki(kotak), berkas: berkas as Berkas });
  if (!h.ok) return ulang(h.galat);
  await catat(c, 'surel.kirim', `${kotak.alamat} → ${ke.length + cc.length} alamat`);
  return c.redirect(`${AKTIF}?kotak=${kotak.id}&arah=k&terkirim=1`);
});

async function satu(c: Ctx): Promise<{ s: Surel; kotak: Kotak } | null> {
  const kotak = (await kotakSaya(c)).find((k) => k.id === c.req.param('kotak'));
  const s = kotak ? await ambilSurel(c.get('store'), kotak.id, c.req.param('id') ?? '') : null;
  return kotak && s ? { s, kotak } : null;
}

surel.get('/portal/surel/:kotak/:id', async (c) => {
  const x = await satu(c);
  if (!x) return tolak(c, 'Email ini tidak ada atau bukan milik lembaga Anda.');
  await tandaiBaca(c.get('store'), x.s);
  return tampil(c, { judul: x.s.subjek.slice(0, 60), aktif: AKTIF, body: bacaSurelPage({ ...x, bolehHapus: true }) });
});

surel.get('/portal/surel/:kotak/:id/lampiran/:n', async (c) => {
  const x = await satu(c);
  const l = x?.s.lampiran[Number(c.req.param('n'))];
  const o = l?.k ? await c.env.DATA.get(l.k) : null;
  if (!l || !o) return c.notFound();
  // Selalu diunduh, tidak pernah dibuka di asal situs ini (berkas orang luar).
  return new Response(o.body, { headers: { ...tanpaCache, 'content-type': 'application/octet-stream', 'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(l.nama)}`, 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox" } });
});

surel.post('/portal/surel/:kotak/:id/balas', async (c) => {
  const x = await satu(c);
  if (!x || x.s.arah !== 'm') return tolak(c);
  const f = (await c.req.parseBody({ all: true })) as Record<string, unknown>;
  const teks = String(f.teks ?? '').replace(/\r\n?/g, '\n').trim().slice(0, 20_000);
  const berkas = await bacaBerkas(f);
  const ke = uraiAlamat(x.s.balasKe || x.s.dari).alamat;
  const ulang = (galat: string) => tampil(c, { judul: x.s.subjek.slice(0, 60), aktif: AKTIF, status: 400, body: bacaSurelPage({ ...x, galat, teks, bolehHapus: true }) });
  if (!teks) return ulang('Isi balasan masih kosong.');
  if (typeof berkas === 'string') return ulang(berkas);
  if (!SAH.test(ke)) return ulang('Alamat pengirim tidak sah, jadi tidak bisa dibalas.');
  const kutip = x.s.teks.split('\n').slice(0, 60).map((b) => `> ${b}`).join('\n');
  const h = await kirimSurel(c.env, c.get('store'), { kotak: x.kotak, ke: [ke], cc: [], subjek: /^re:/i.test(x.s.subjek) ? x.s.subjek : `Re: ${x.s.subjek}`, teks: `${teks}\n\n${x.s.dariNama} menulis:\n${kutip}`, oleh: c.get('user')!.nama, kaki: kaki(x.kotak), balas: x.s, berkas });
  if (!h.ok) return ulang(h.galat);
  await catat(c, 'surel.balas', x.kotak.alamat);
  return c.redirect(`${AKTIF}?kotak=${x.kotak.id}&arah=k&terkirim=1`);
});

surel.post('/portal/surel/:kotak/:id/hapus', async (c) => {
  const x = await satu(c);
  if (!x) return tolak(c);
  await hapusSurel(c.get('store'), x.s);
  await catat(c, 'surel.hapus', x.kotak.alamat);
  return c.redirect(`${AKTIF}?kotak=${x.kotak.id}${x.s.arah === 'k' ? '&arah=k' : ''}&ok=hapus`);
});
