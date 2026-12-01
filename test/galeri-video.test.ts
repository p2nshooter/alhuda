/* Galeri foto & video (pemilik, 29 Nov 2026: „Di yapida.sch.id galeri yg sudah ter submit, bikin supaya bisa CRUD foto &
 * video“ + impor folder Google Drive „Renovasi Masjid Jami' Alhuda“ dengan kompres otomatis). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { FakeR2 } from './fake-r2.ts';
import worker from '../src/index.ts';
import { Store } from '../src/lib/store.ts';
import type { Env } from '../src/env.ts';
import { ANTRE_KOMPRES, BerkasDitolak, kenali, unggahVideo } from '../src/data/media.ts';
import { ambilSlug, bacaBidang, daftar, simpan, type FotoGaleri } from '../src/data/koleksi.ts';
import { GALERI } from '../src/data/defs.ts';
import { ANTRE_IMPOR, gabungButir, prosesImporGaleri, unitDariJudul } from '../src/data/impor-galeri.ts';
import { galeriDetail } from '../src/pages/konten.ts';

/** R2 biner kecil: menyimpan byte apa adanya dan melayani range {offset,length} / {suffix} / Headers. */
class BinR2 {
  m = new Map<string, { b: Uint8Array; ct?: string; meta?: Record<string, string> }>();
  async put(k: string, v: string | ArrayBuffer | ReadableStream | Uint8Array, o?: { httpMetadata?: { contentType?: string }; customMetadata?: Record<string, string> }) {
    let b: Uint8Array;
    if (typeof v === 'string') b = new TextEncoder().encode(v);
    else if (v instanceof Uint8Array) b = v;
    else if (v instanceof ArrayBuffer) b = new Uint8Array(v);
    else b = new Uint8Array(await new Response(v).arrayBuffer());
    this.m.set(k, { b, ct: o?.httpMetadata?.contentType, meta: o?.customMetadata });
    return { etag: 'e' };
  }
  async get(k: string, o?: { range?: { offset?: number; length?: number; suffix?: number } | Headers }) {
    const x = this.m.get(k);
    if (!x) return null;
    let r = o?.range as { offset?: number; length?: number; suffix?: number } | undefined;
    if (o?.range instanceof Headers) {
      const h = /^bytes=(\d*)-(\d*)$/.exec(o.range.get('range') ?? '');
      r = h ? (h[1] === '' ? { suffix: Number(h[2]) } : { offset: Number(h[1]), ...(h[2] ? { length: Number(h[2]) - Number(h[1]) + 1 } : {}) }) : undefined;
    }
    const awal = r ? (r.suffix !== undefined ? x.b.length - r.suffix : r.offset ?? 0) : 0;
    const pjg = r ? (r.suffix !== undefined ? r.suffix : r.length ?? x.b.length - awal) : x.b.length;
    const potong = x.b.slice(awal, awal + pjg);
    return {
      size: x.b.length, httpEtag: '"e"', range: r, body: new Response(potong).body, arrayBuffer: async () => potong.buffer.slice(potong.byteOffset, potong.byteOffset + potong.byteLength),
      writeHttpMetadata: (h: Headers) => { if (x.ct) h.set('content-type', x.ct); },
    };
  }
  async delete(k: string | string[]) { for (const x of Array.isArray(k) ? k : [k]) this.m.delete(x); }
}

const mp4 = () => { const b = new Uint8Array(4096); b.set([0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]); for (let i = 16; i < b.length; i++) b[i] = i % 251; return b; };
const PUB = new URL('../public/', import.meta.url).pathname;
const ASSETS = { fetch: async (req: Request) => { try { return new Response(fs.readFileSync(PUB + new URL(req.url).pathname.replace(/^\/+/, ''))); } catch { return new Response('tidak ada', { status: 404 }); } } } as unknown as Fetcher;

test('jenis video dikenali dari isi berkas: MP4/MOV (ftyp) dan WebM; foto/PDF tetap', () => {
  assert.equal(kenali(mp4().buffer), 'mp4');
  assert.equal(kenali(new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0, 0, 0, 0, 0]).buffer), 'webm');
  assert.equal(kenali(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]).buffer), 'jpg');
  assert.equal(kenali(new TextEncoder().encode('<html>bukan video</html>').buffer), null);
});

test('unggah video: dialirkan ke R2, diantrekan untuk mesin kompres; berkas palsu dihapus & ditolak; batas 95 MB', async () => {
  const MEDIA = new BinR2();
  const env = { MEDIA } as unknown as Env;
  const b = mp4();
  const r = await unggahVideo(env, new Response(b).body!, b.length, { oleh: 'u1', unit: 'yayasan', jenis: 'mp4' }, Date.parse('2026-11-29T05:00:00Z'));
  assert.match(r.v, /^2026\/11\/[0-9a-z]{20}\.mp4$/);
  assert.equal(MEDIA.m.get(`f/${r.v}`)?.ct, 'video/mp4');
  assert.ok(MEDIA.m.has(`${ANTRE_KOMPRES}${r.v}`), 'antrean kompres');
  const palsu = new TextEncoder().encode('ini bukan video sama sekali......');
  await assert.rejects(unggahVideo(env, new Response(palsu).body!, palsu.length, { oleh: 'u1', unit: 'yayasan', jenis: 'mp4' }), BerkasDitolak);
  assert.equal([...MEDIA.m.keys()].filter((k) => k.startsWith('f/')).length, 1, 'berkas palsu tidak tertinggal');
  await assert.rejects(unggahVideo(env, new Response(b).body!, 96 * 1024 * 1024, { oleh: 'u1', unit: 'yayasan', jenis: 'mp4' }), /95 MB/);
});

test('butir album: video (v + durasi) disimpan, kunci video palsu dibuang, hingga 400 butir', () => {
  const arr: FotoGaleri[] = [
    { f: '2026/11/aaaaaaaaaaaaaaaaaaaa.jpg', k: '2026/11/aaaaaaaaaaaaaaaaaaaa_k.jpg', ket: 'Peletakan batu pertama' },
    { f: '2026/11/bbbbbbbbbbbbbbbbbbbb.jpg', v: '2026/11/cccccccccccccccccccc.mp4', d: 9.4 },
    { f: '2026/11/dddddddddddddddddddd.jpg', v: '../../rahasia.mp4' },
  ];
  const { d, galat } = bacaBidang(GALERI, { foto: JSON.stringify(arr) });
  assert.deepEqual(galat, {});
  const foto = d.foto as FotoGaleri[];
  assert.equal(foto[1]!.v, '2026/11/cccccccccccccccccccc.mp4');
  assert.equal(foto[1]!.d, 9);
  assert.equal(foto[2]!.v, undefined, 'kunci video tidak sah dibuang, fotonya tetap');
  const banyak = Array.from({ length: 450 }, (_, i) => ({ f: `2026/11/${String(i).padStart(20, 'a')}.jpg` }));
  assert.equal((bacaBidang(GALERI, { foto: JSON.stringify(banyak) }).d.foto as FotoGaleri[]).length, 400);
});

test('impor album dari antrean: album baru tayang; impor ulang hanya menambah yang belum ada; album buatan admin tidak ditimpa', async () => {
  const store = new Store(new FakeR2());
  const butir = (n: number, video = false): FotoGaleri => ({ f: `2026/11/${String(n).padStart(20, 'f')}.jpg`, k: `2026/11/${String(n).padStart(20, 'f')}_k.jpg`, ...(video ? { v: `2026/11/${String(n).padStart(20, 'v')}.mp4`, d: 9 } : {}) });
  // Admin sudah mengirim album dengan ejaan judul sedikit berbeda dan satu foto berketerangan.
  await simpan(store, GALERI, { unit: 'yayasan', status: 'tayang', judul: "Renovasi Masjid Jami' Al-Huda", d: { foto: [{ ...butir(1), ket: 'Keterangan admin' }] }, penulis: 'u-admin', penulisNama: 'Admin' });
  await store.put(`${ANTRE_IMPOR}renovasi-masjid-jami-alhuda.json`, { judul: "Renovasi Masjid Jami' Alhuda", unit: 'yayasan', butir: [butir(1), butir(2), butir(3, true)] });
  const r1 = await prosesImporGaleri(store);
  assert.match(r1[0]!, /\+2 butir/);
  const dok = await ambilSlug(store, 'galeri', 'renovasi-masjid-jami-al-huda');
  const foto = dok!.d.foto as FotoGaleri[];
  assert.equal(foto.length, 3);
  assert.equal(foto[0]!.ket, 'Keterangan admin', 'keterangan admin dipertahankan');
  assert.equal(foto[2]!.v, butir(3, true).v);
  assert.equal(dok!.judul, "Renovasi Masjid Jami' Al-Huda");
  assert.equal(dok!.penulisNama, 'Admin');
  assert.equal((await daftar(store, 'galeri', { tayang: true })).length, 1, 'tidak ada album ganda');
  // Antrean sudah dihapus; impor ulang yang sama tidak menggandakan.
  await store.put(`${ANTRE_IMPOR}renovasi-masjid-jami-alhuda.json`, { judul: "Renovasi Masjid Jami' Alhuda", butir: [butir(2), butir(3, true)] });
  assert.match((await prosesImporGaleri(store))[0]!, /sudah lengkap/);
  // Album yang belum ada dibuat baru dan tayang.
  await store.put(`${ANTRE_IMPOR}wisuda.json`, { judul: 'Wisuda Tahfidz', butir: [butir(9)] });
  assert.match((await prosesImporGaleri(store))[0]!, /album baru, 1 butir/);
  assert.equal((await daftar(store, 'galeri', { tayang: true })).length, 2);
  assert.deepEqual(gabungButir([butir(1)], [butir(1), butir(5)]).tambah, 1);
});

test('halaman album: video tampil dengan tanda putar & durasi; berkas video dilayani sepotong (Range 206)', async () => {
  const media = (f: string) => `/f/${f}`;
  const x = { media, kecil: (f: string) => f, units: [] } as never;
  const html = String(galeriDetail(x, { judul: 'Renovasi', slug: 'renovasi', unit: 'yayasan', tanggal: '2026-11-27', d: { foto: [{ f: '2026/11/aaaaaaaaaaaaaaaaaaaa.jpg' }, { f: '2026/11/bbbbbbbbbbbbbbbbbbbb.jpg', v: '2026/11/cccccccccccccccccccc.mp4', d: 9 }] } } as never));
  assert.match(html, /data-video="\/f\/2026\/11\/cccccccccccccccccccc\.mp4"/);
  assert.match(html, /0:09/);
  assert.match(html, /1 foto dan 1 video/);

  const MEDIA = new BinR2();
  await MEDIA.put('f/2026/11/cccccccccccccccccccc.mp4', mp4(), { httpMetadata: { contentType: 'video/mp4' } });
  const env = { DATA: new FakeR2() as unknown as R2Bucket, MEDIA: MEDIA as unknown as R2Bucket, ASSETS, CANONICAL_HOST: 'yapida.sch.id', SESSION_SECRET: 'rahasia-uji-0123456789abcdef' } as Env;
  const ctx = { waitUntil() {}, passThroughOnException() {} } as unknown as ExecutionContext;
  const r = await worker.fetch(new Request('https://yapida.sch.id/f/2026/11/cccccccccccccccccccc.mp4', { headers: { range: 'bytes=0-99' } }) as never, env, ctx);
  assert.equal(r.status, 206);
  assert.equal(r.headers.get('content-range'), 'bytes 0-99/4096');
  assert.equal(r.headers.get('accept-ranges'), 'bytes');
  assert.equal((await r.arrayBuffer()).byteLength, 100);
  const penuh = await worker.fetch(new Request('https://yapida.sch.id/f/2026/11/cccccccccccccccccccc.mp4') as never, env, ctx);
  assert.equal(penuh.status, 200);
  assert.equal(penuh.headers.get('content-type'), 'video/mp4');
  const sw = await (await worker.fetch(new Request('https://yapida.sch.id/sw.js') as never, env, ctx)).text();
  assert.match(sw, /mp4\|webm/, 'service worker tidak menyimpan video / respons 206');
});

test('lembaga album dikenali dari judul folder Drive (satu album per folder)', () => {
  const units = [
    { slug: 'masjid-jami-al-huda', nama: 'Masjid Jami’ Al Huda', singkat: 'Masjid Jami’ Al Huda' },
    { slug: 'mi-al-huda', nama: 'MIS Al Huda', singkat: 'MI Al Huda' },
    { slug: 'mts-al-huda', nama: 'MTs Al Huda', singkat: 'MTs Al Huda' },
    { slug: 'tpq-al-huda', nama: 'TPQ Al Huda', singkat: 'TPQ Al Huda' },
  ];
  assert.equal(unitDariJudul('Ujian Kitab Kuning MTs Al-Huda', units), 'mts-al-huda');
  assert.equal(unitDariJudul("Renovasi Masjid Jami' Alhuda", units), 'masjid-jami-al-huda');
  assert.equal(unitDariJudul("Renovasi Masjid Jami' Al-Huda", units), 'masjid-jami-al-huda');
  assert.equal(unitDariJudul('Hari Guru 25 Nov 2026', units), 'yayasan');
  assert.equal(unitDariJudul('Acara Maulid Nabi Besar Muhammad SAW', units), 'yayasan');
});
