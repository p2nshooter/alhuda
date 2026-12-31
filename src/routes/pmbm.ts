/** Meja panitia PMBM di portal: pendaftar, jadwal, banner, petugas WhatsApp, dan tulisan bagian PMBM di beranda. */
import { Hono } from 'hono';
import type { Ctx, HonoEnv } from '../lib/session.ts';
import { ATUR_BAWAAN, aturPmbm, JALUR, LATAR, simpanAturPmbm, tautanSah, type AturPmbm } from '../data/pmbm.ts';
import { daftar } from '../data/koleksi.ts';
import { lingkupSemua, PERAN, tingkat } from '../data/users.ts';
import { surelBelum } from '../data/surel.ts';
import { kecil, media, origin } from '../lib/render.ts';
import { listUnits } from '../data/site.ts';
import { mejaPmbm } from '../pages/pmbm.ts';
import { catat, jaga, tampil, tolak } from './portal.ts';

export const pmbm = new Hono<HonoEnv>();
const pastikan = async (c: Ctx, next: () => Promise<void>) => (c.get('user') ? next() : jaga(c, next));
pmbm.use('/portal/pmbm', pastikan);
pmbm.use('/portal/pmbm/jalur', pastikan);

const bolehAtur = (c: Ctx) => { const u = c.get('user')!; return u.peran === 'panitia' || lingkupSemua(u); };

pmbm.get('/portal/pmbm', async (c) => {
  const u = c.get('user')!;
  if (u.peran !== 'panitia' && tingkat(u) < PERAN.lembaga.tingkat) return tolak(c);
  const store = c.get('store');
  const unit = lingkupSemua(u) ? undefined : u.units;
  const bersama = unit ? [...unit, 'yayasan'] : undefined;
  const [units, atur, ppdb, banner, petugas, pendaftar, surel] = await Promise.all([
    listUnits(store, true), aturPmbm(store), daftar(store, 'ppdb', { unit, limit: 60 }), daftar(store, 'banner', { unit: bersama, limit: 60 }), daftar(store, 'petugas', { unit: bersama, limit: 60 }), daftar(store, 'pendaftar', { unit, limit: 900 }), surelBelum(store, u),
  ]);
  return tampil(c, { judul: 'Meja PMBM', aktif: '/portal/pmbm', body: mejaPmbm({ x: { media: media(c), kecil, units }, isi: { atur, ppdb, banner, petugas }, pendaftar, bolehAtur: bolehAtur(c), surel, situs: origin(c) }) });
});

pmbm.post('/portal/pmbm', async (c) => {
  if (!bolehAtur(c)) return tolak(c);
  const f = await c.req.parseBody();
  const t = (k: keyof AturPmbm, maks: number) => String(f[k] ?? '').replace(/\r\n?/g, '\n').trim().slice(0, maks);
  const latar = LATAR.some(([k]) => k === f.latar) ? String(f.latar) : ATUR_BAWAAN.latar;
  await simpanAturPmbm(c.get('store'), {
    tampil: f.tampil === '1', latar, judul: t('judul', 120) || ATUR_BAWAAN.judul, arab: t('arab', 120), moto: t('moto', 120), sapaBelum: t('sapaBelum', 600), sapaBuka: t('sapaBuka', 600), sapaTutup: t('sapaTutup', 600),
    langkah: t('langkah', 600).split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 6), pesanWa: t('pesanWa', 400) || ATUR_BAWAAN.pesanWa,
  });
  await catat(c, 'pmbm.tulisan', 'Tulisan bagian PMBM diubah');
  return c.redirect('/portal/pmbm?ok=simpan');
});

/** Ke mana tombol Daftar membuka: link luar, formulir situs, atau tidak ada. */
pmbm.post('/portal/pmbm/jalur', async (c) => {
  if (!bolehAtur(c)) return tolak(c);
  const f = await c.req.parseBody();
  const t = (k: string, maks: number) => String(f[k] ?? '').replace(/\r\n?/g, '\n').trim().slice(0, maks);
  const jalur = JALUR.some(([k]) => k === f.jalur) ? String(f.jalur) : ATUR_BAWAAN.jalur, tautan = tautanSah(t('tautan', 300));
  if (jalur.startsWith('luar') && !tautan) return c.redirect('/portal/pmbm?galat=tautan-daftar#jalur');
  await simpanAturPmbm(c.get('store'), { jalur, ...(tautan || !t('tautan', 300) ? { tautan } : {}), labelTautan: t('labelTautan', 40) || ATUR_BAWAAN.labelTautan, langkahLuar: t('langkahLuar', 600).split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 6) });
  await catat(c, 'pmbm.jalur', JALUR.find(([k]) => k === jalur)![1]);
  return c.redirect('/portal/pmbm?ok=simpan#jalur');
});
