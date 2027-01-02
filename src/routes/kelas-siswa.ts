/** Halaman siswa di aplikasi kelas (/belajar): beranda, jadwal, materi, tugas dan ujian, latihan, nilai, rapor, kehadiran, pesan, profil. */
import { Hono, type Context } from 'hono';
import { asalSama, type Ctx, type HonoEnv } from '../lib/session.ts';
import { html, raw, type Raw } from '../lib/html.ts';
import { kelasDari } from '../lib/arah.ts';
import { limit } from '../lib/ratelimit.ts';
import { tidakAda as bukanKelas } from '../lib/render.ts';
import { hariIni, jamWib, tanggal } from '../lib/text.ts';
import type { Store } from '../lib/store.ts';
import type { Unit } from '../data/model.ts';
import { getUnit } from '../data/site.ts';
import { nomor, rata, ubahKelas, type Murid } from '../data/kelas.ts';
import { ambilHasil, ambilPaket, bersihkanJawaban, NAMA_SEMESTER, paketSiswa, paketTanpaKunci, riwayatSiswa, semesterKini, slugKurikulum, type HasilNilai, type Jawaban, type Paket } from '../data/soal.ts';
import {
  ambilAtur, ambilLarik, batasKerja, daftarKumpul, hariKe, jenjangKelas, kAbsen, kBaca, kCatatan, keadaanTugas, kIsiMateri, kJadwal, kkmUntuk, kKumpul, kMateri, kNilai, kolomMapel, kPesan, kRapor, kTugas, kUmum, labelKelas, leger, lewatWaktu, mapelKelas, metaKumpul, metaPesan, NAMA_HADIR, NAMA_HARI, NAMA_NILAI, nilaiMapel, pelajaranHari, periodeKini, predikat, rekapAbsen, serahkanSoal, tingkatKelas, tutupPercobaan, unitKelas,
  type Absen, type Atur, type Berkas, type BukuNilai, type Catatan, type Jadwal, type KolomIsi, type Kumpul, type MapelKelas, type Materi, type MetaKumpul, type Obrolan, type Pengumuman, type Periode, type Rapor, type Tugas,
} from '../data/ruang-kelas.ts';
import { ajakPanduan, aplikasi, batang, cap, donat, foto, ik, kartu, kosong, maju, medan, ubin, type OpsiAplikasi } from '../pages/aplikasi-kelas.ts';
import { badanPanduan, PANDUAN_SISWA, suaraPanduan } from '../pages/kelas-panduan.ts';
import { raporCetak } from '../pages/kelas-cetak.ts';
import { ruangSoal } from '../pages/soal.ts';
import { beriSesiKelas, dokMurid, idBelajar, muridKelas } from './belajar.ts';
import { BerkasSalah, berkasDari, isian, KABAR, kirimBerkas, simpanBerkas, t, t1 } from './kelas-ruang.ts';
import { gelembung, tabelJadwal } from './kelas-guru.ts';
import { isiMateri } from './kelas-ajar.ts';
import { kopDari, susunRapor } from './kelas-nilai.ts';

interface RuangSiswa { k: string; store: Store; m: Murid; siswa: Murid[]; atur: Atur; p: Periode; unit: Unit | null; semua: MapelKelas[]; namaWali: string; tugas: Tugas[]; kumpul: Map<string, MetaKumpul>; pesan: Obrolan | null }
type EnvSiswa = { Bindings: HonoEnv['Bindings']; Variables: HonoEnv['Variables'] & { r: RuangSiswa } };
type S = Context<EnvSiswa>;
const umum = (c: S): Ctx => c as unknown as Ctx;
export const kelasSiswa = new Hono<EnvSiswa>();

kelasSiswa.use('*', async (c, next) => {
  if (!kelasDari(new URL(c.req.url).host)) return bukanKelas(umum(c));
  const s = await muridKelas(umum(c));
  if (!s) return c.req.header('accept')?.includes('application/json') ? c.json({ error: 'Sesimu sudah berakhir. Buka tab baru, masuk lagi, lalu coba serahkan.' }, 401) : c.redirect('/', 303);
  if (c.req.method === 'POST' && !asalSama(umum(c))) return c.text('Asal permintaan tidak sah.', 403);
  const store = c.get('store'), p = periodeKini();
  const [atur, unit, tugas, kumpul, pesan] = await Promise.all([ambilAtur(store, s.k), getUnit(store, unitKelas(s.k)).catch(() => null), ambilLarik<Tugas>(store, kTugas(s.k, p.id)), daftarKumpul(store, s.k, p.id, s.m.id), store.get<Obrolan>(kPesan(s.k, s.m.id))]);
  const semua = mapelKelas(s.k, atur);
  c.set('r', { ...s, store, atur, unit, p, semua, namaWali: atur.wali?.n || 'Wali kelas', pesan, kumpul, tugas: tugas.filter((x) => x.st === 'tayang' && x.dari <= Date.now()).sort((a, b) => a.sampai - b.sampai) });
  return next();
});

/* ── kerangka ───────────────────────────────────────────────────────────── */

const punyaku = (r: RuangSiswa, x: Tugas) => r.kumpul.get(`${r.m.id}/${x.id}`);
type Keadaan = 'kerjakan' | 'lanjutkan' | 'perbaiki' | 'menunggu' | 'selesai' | 'terlewat';
/** Apa arti satu tugas bagi siswa ini sekarang. */
function keadaanku(r: RuangSiswa, x: Tugas): Keadaan {
  const y = punyaku(r, x), tutup = keadaanTugas(x) === 'tutup';
  if (!y) return tutup ? 'terlewat' : 'kerjakan';
  if (y.st === 'kembali') return 'perbaiki';
  if (y.st === 'mulai') return lewatWaktu(x, y) || tutup ? 'menunggu' : 'lanjutkan';
  return y.st === 'kirim' ? 'menunggu' : 'selesai';
}
const PERLU: Keadaan[] = ['kerjakan', 'lanjutkan', 'perbaiki'];
const namaMapel = (r: RuangSiswa, slug: string) => r.semua.find((m) => m.slug === slug)?.nama ?? slug;
const ikonMapel = (r: RuangSiswa, slug: string) => r.semua.find((m) => m.slug === slug)?.ikon ?? '📘';
type Isi = Omit<OpsiAplikasi, 'k' | 'label' | 'lembaga' | 'peran' | 'nama' | 'tunggu' | 'periode' | 'kabar'>;
async function tampil(c: S, o: Isi, status: 200 | 400 | 404 = 200): Promise<Response> {
  const r = c.get('r');
  return c.html(aplikasi({ ...o, k: r.k, label: labelKelas(r.k), lembaga: r.unit?.singkat ?? r.unit?.nama ?? 'Al-Huda Yapida', peran: 'murid', nama: r.m.nama, kabar: KABAR[c.req.query('ok') ?? ''], tunggu: { '/belajar/tugas': r.tugas.filter((x) => PERLU.includes(keadaanku(r, x))).length, '/belajar/pesan': r.pesan?.bs ?? 0 } }), status, { 'cache-control': 'no-store' });
}
const tidakAda = (c: S, aktif: string) => tampil(c, { aktif, judul: 'Tidak ditemukan', ket: 'Halaman ini sudah dihapus atau belum dibuka gurumu.', kembali: [aktif, 'Kembali'], body: html`` }, 404);
const nilaiSaya = (r: RuangSiswa, buku: BukuNilai | null): Record<string, KolomIsi[]> => Object.fromEntries(r.semua.map((m) => [m.slug, kolomMapel(m.slug, buku, r.tugas, r.kumpul)]));
const sisa = (ms: number) => { const j = Math.max(0, ms - Date.now()) / 3600_000; return j < 1 ? `${Math.max(1, Math.round(j * 60))} menit lagi` : j < 24 ? `${Math.round(j)} jam lagi` : `${Math.round(j / 24)} hari lagi`; };
const barisTugas = (r: RuangSiswa, x: Tugas): Raw => {
  const k = keadaanku(r, x), y = punyaku(r, x);
  const tanda = { kerjakan: cap(sisa(x.sampai), x.sampai - Date.now() < 86_400_000 ? 'merah' : 'jingga'), lanjutkan: cap('Lanjutkan', 'biru'), perbaiki: cap('Perbaiki', 'jingga'), menunggu: cap('Menunggu dinilai', 'biru'), selesai: cap(y?.v ?? 'Selesai', 'hijau'), terlewat: cap('Terlewat', 'merah') }[k];
  return html`<li><a class="baris" href="/belajar/tugas/${x.id}"><span class="emoji" aria-hidden="true">${ikonMapel(r, x.mapel)}</span><span class="baris-isi"><b>${x.judul}</b><small>${namaMapel(r, x.mapel)}, ${x.j === 'soal' ? `${x.butir} soal` : 'kirim pekerjaan'}</small><small>Batas ${tanggal(x.sampai)} ${jamWib(x.sampai)}</small></span>${tanda}</a></li>`;
};

/* ── beranda ────────────────────────────────────────────────────────────── */

interface Lencana { ikon: string; nama: string; ket: string; ada: number; butuh: number }
/** Lencana dihitung dari catatan yang benar-benar ada, tidak ada yang diberikan cuma-cuma. */
function lencana(r: RuangSiswa, d: { hadir: ReturnType<typeof rekapAbsen>; latihan: number; poin: number; tuntas: number; mapel: number }): Lencana[] {
  const y = [...r.kumpul.values()].filter((x) => x.st !== 'mulai'), tepat = y.filter((x) => !x.telat).length, seratus = y.filter((x) => x.v === 100).length;
  return [
    { ikon: 'hadir', nama: 'Rajin hadir', ket: '20 hari tanpa alpa', ada: d.hadir.A ? 0 : d.hadir.H + d.hadir.T, butuh: 20 }, { ikon: 'jadwal', nama: 'Tepat waktu', ket: '10 tugas tepat waktu', ada: tepat, butuh: 10 }, { ikon: 'latihan', nama: 'Gemar berlatih', ket: '15 latihan soal', ada: d.latihan, butuh: 15 },
    { ikon: 'nilai', nama: 'Nilai seratus', ket: 'Satu tugas bernilai 100', ada: seratus, butuh: 1 }, { ikon: 'catatan', nama: 'Bintang kelas', ket: '50 poin prestasi', ada: Math.max(0, d.poin), butuh: 50 }, { ikon: 'piala', nama: 'Semua tuntas', ket: 'Semua pelajaran tuntas', ada: d.tuntas, butuh: Math.max(1, d.mapel) },
  ];
}
kelasSiswa.get('/', async (c) => {
  const r = c.get('r'), kini = hariIni(), hari = hariKe(kini), jam = Number(jamWib(Date.now()).slice(0, 2));
  const [jadwal, umumkan, buku, absen, catatan, materi] = await Promise.all([r.store.get<Jadwal>(kJadwal(r.k)), ambilLarik<Pengumuman>(r.store, kUmum(r.k)), r.store.get<BukuNilai>(kNilai(r.k, r.p.id)), r.store.get<Absen>(kAbsen(r.k, r.p.id)), ambilLarik<Catatan>(r.store, kCatatan(r.k, r.p.id)), ambilLarik<Materi>(r.store, kMateri(r.k))]);
  const perlu = r.tugas.filter((x) => PERLU.includes(keadaanku(r, x))), beres = r.tugas.filter((x) => !PERLU.includes(keadaanku(r, x)) && keadaanku(r, x) !== 'terlewat').length, ini = pelajaranHari(jadwal, hari), kolom = nilaiSaya(r, buku), hadir = rekapAbsen(absen, r.m.id), poin = catatan.filter((x) => x.mid === r.m.id && x.tampil);
  const akhir = r.semua.map((m) => nilaiMapel(kolom[m.slug]!, r.m.id, r.atur.bobot).akhir).filter((v): v is number => v !== null), rataan = akhir.length ? Math.round(akhir.reduce((a, b) => a + b, 0) / akhir.length) : null;
  const umum3 = [...umumkan].sort((a, b) => Number(b.penting) - Number(a.penting) || b.at - a.at).filter((x) => x.penting || Date.now() - x.at < 21 * 86_400_000).slice(0, 3), baru = materi.filter((x) => x.st === 'tayang').slice(0, 4), salam = jam < 11 ? 'Selamat pagi' : jam < 15 ? 'Selamat siang' : jam < 18 ? 'Selamat sore' : 'Selamat malam';
  return tampil(c, {
    aktif: '/belajar', judul: 'Beranda', polos: true,
    body: html`<section class="sapa"><div><h1>${salam}, ${r.m.nama.split(/\s+/)[0]}</h1><p>${NAMA_HARI[hari]}, ${tanggal(kini)}. ${perlu.length ? `Ada ${perlu.length} tugas yang menunggumu.` : r.tugas.length ? 'Semua tugasmu sudah beres.' : 'Belum ada tugas.'}</p>${r.tugas.length ? html`<div class="maju" role="progressbar" aria-valuemin="0" aria-valuemax="${r.tugas.length}" aria-valuenow="${beres}"><i style="width:${Math.round((beres / r.tugas.length) * 100)}%"></i></div><p style="font-size:.85rem">${beres} dari ${r.tugas.length} tugas semester ini selesai</p>` : ''}</div></section>${ajakPanduan('/belajar/panduan', 'Dengarkan panduannya dulu, yuk. Ada gambar di setiap langkah.')}
    <nav class="pintas" aria-label="Pintasan">${[['/belajar/tugas', 'tugas', 'Tugas'], ['/belajar/latihan', 'latihan', 'Latihan'], ['/belajar/materi', 'materi', 'Materi'], ['/belajar/nilai', 'nilai', 'Nilai']].map(([h, i, n]) => html`<a href="${h}"><span class="ubin-ik">${ik(i!)}</span>${n}</a>`)}</nav>
    <div class="kisi"><div class="l-7">${umum3.length ? kartu('Pengumuman', html`<ul class="daftar">${umum3.map((x) => html`<li><div class="baris"><span class="baris-isi"><b>${x.judul}</b><small style="color:var(--tinta);white-space:pre-line">${x.isi}</small><small>${tanggal(x.at)}, ${x.oleh}</small></span>${x.penting ? cap('Penting', 'merah') : ''}</div></li>`)}</ul>`, html`<a href="/belajar/pengumuman">Semua</a>`) : ''}
      ${kartu('Yang perlu dikerjakan', perlu.length ? html`<ul class="daftar">${perlu.slice(0, 5).map((x) => barisTugas(r, x))}</ul>` : kosong('centang', 'Tidak ada yang tertunda', 'Waktunya latihan soal atau membaca materi.', html`<a class="tbl tbl-garis" href="/belajar/latihan">Latihan soal</a>`), perlu.length > 5 ? html`<a href="/belajar/tugas">Semua ${perlu.length}</a>` : '')}
      ${baru.length ? kartu('Materi terbaru', html`<ul class="daftar">${baru.map((x) => html`<li><a class="baris" href="/belajar/materi/${x.id}"><span class="emoji" aria-hidden="true">${ikonMapel(r, x.mapel)}</span><span class="baris-isi"><b>${x.judul}</b><small>${namaMapel(r, x.mapel)}, ${tanggal(x.at)}</small></span></a></li>`)}</ul>`, html`<a href="/belajar/materi">Semua</a>`) : ''}</div>
    <div class="l-5">${kartu('Pelajaran hari ini', ini.length ? html`<ul class="garis-waktu">${ini.map((x) => html`<li${x.m.replace(':', '.') <= jamWib(Date.now()) && jamWib(Date.now()) < x.s.replace(':', '.') ? raw(' class="kini"') : ''}><time>${x.m} – ${x.s}</time><span>${x.l ?? namaMapel(r, x.slug!)}</span></li>`)}</ul>` : kosong('jadwal', hari === 0 || !r.atur.hari.includes(hari) ? 'Hari ini libur' : 'Tidak ada jadwal', 'Selamat beristirahat, jangan lupa murajaah.'), html`<a href="/belajar/jadwal">Sepekan</a>`)}
      <div class="ubin-baris" style="margin-top:1.1rem">${ubin('nilai', rataan ?? '·', 'rata-rata nilai', 'emas', '/belajar/nilai')}${ubin('hadir', hadir.persen === null ? '·' : `${hadir.persen}%`, 'kehadiran', 'hijau', '/belajar/kehadiran')}${ubin('catatan', poin.reduce((a, x) => a + x.poin, 0), 'poin', '', '/belajar/profil')}</div></div></div>`,
  });
});

kelasSiswa.get('/panduan', (c) => tampil(c, {
  aktif: '/belajar/panduan', judul: 'Panduan bersuara', ket: 'Tekan Putar suara, lalu ikuti layarnya.',
  body: badanPanduan({ siapa: 'siswa', langkah: PANDUAN_SISWA, suara: suaraPanduan('siswa', c.get('r').k), tautan: true }), js: ['suara.js', 'kelas-panduan.js'],
}));
kelasSiswa.get('/jadwal', async (c) => {
  const r = c.get('r'), j = await r.store.get<Jadwal>(kJadwal(r.k));
  return tampil(c, { aktif: '/belajar/jadwal', judul: 'Jadwal pelajaran', body: j && r.atur.hari.some((h) => pelajaranHari(j, h).length) ? tabelJadwal(j, r.atur.hari, r.semua) : html`<div class="kartu">${kosong('jadwal', 'Jadwal belum ada', 'Wali kelasmu belum menyusunnya.')}</div>` });
});
kelasSiswa.get('/pengumuman', async (c) => {
  const r = c.get('r'), l = await ambilLarik<Pengumuman>(r.store, kUmum(r.k));
  return tampil(c, { aktif: '/belajar/pengumuman', judul: 'Pengumuman', body: html`<section class="kartu">${l.length ? html`<ul class="daftar">${l.map((x) => html`<li><div class="baris"><span class="baris-isi"><b>${x.judul}</b><small style="color:var(--tinta);white-space:pre-line">${x.isi}</small><small>${tanggal(x.at)}, ${x.oleh}</small></span>${x.penting ? cap('Penting', 'merah') : ''}</div></li>`)}</ul>` : kosong('umum', 'Belum ada pengumuman', 'Kabar dari gurumu muncul di sini.')}</section>` });
});

/* ── materi ─────────────────────────────────────────────────────────────── */

kelasSiswa.get('/materi', async (c) => {
  const r = c.get('r'), q = c.req.query('mapel') ?? '', semua = (await ambilLarik<Materi>(r.store, kMateri(r.k))).filter((x) => x.st === 'tayang'), l = semua.filter((x) => !q || x.mapel === q), ada = r.semua.filter((m) => semua.some((x) => x.mapel === m.slug));
  return tampil(c, {
    aktif: '/belajar/materi', judul: 'Materi',
    body: html`${ada.length > 1 ? html`<nav class="tab"><a href="/belajar/materi"${q ? '' : raw(' aria-current="page"')}>Semua</a>${ada.map((m) => html`<a href="?mapel=${m.slug}"${q === m.slug ? raw(' aria-current="page"') : ''}>${m.nama}</a>`)}</nav>` : ''}${l.length > 6 ? html`<div class="saring"><label style="flex:1 1 240px"><span class="sr">Cari materi</span><input type="search" placeholder="Cari materi" data-cari="[data-materi] li"></label></div>` : ''}
    <section class="kartu">${l.length ? html`<ul class="daftar" data-materi>${l.map((x) => html`<li><a class="baris" href="/belajar/materi/${x.id}"><span class="emoji" aria-hidden="true">${ikonMapel(r, x.mapel)}</span><span class="baris-isi"><b>${x.judul}</b><small>${namaMapel(r, x.mapel)}, ${tanggal(x.at)}</small>${x.ring ? html`<small style="color:var(--tinta)">${x.ring}</small>` : ''}</span></a></li>`)}</ul>` : kosong('materi', 'Belum ada materi', 'Materi dari gurumu muncul di sini.')}</section>`,
  });
});
kelasSiswa.get('/materi/:id', async (c) => {
  const r = c.get('r'), x = (await ambilLarik<Materi>(r.store, kMateri(r.k))).find((y) => y.id === c.req.param('id') && y.st === 'tayang');
  if (!x) return tidakAda(c, '/belajar/materi');
  const kunci = `${kBaca(r.k, x.id)}${r.m.id}`, [isi, baca] = await Promise.all([r.store.get<{ html: string }>(kIsiMateri(r.k, x.id)), r.store.get(kunci)]);
  if (!baca) await r.store.put(kunci, { t: Date.now() });
  return tampil(c, { aktif: '/belajar/materi', judul: x.judul, kembali: ['/belajar/materi', 'Materi'], ket: `${namaMapel(r, x.mapel)}, ${x.oleh}`, body: isiMateri(x, isi?.html ?? '', '/belajar/berkas/m/') });
});
kelasSiswa.get('/berkas/m/:f', async (c) => { const r = c.get('r'), f = c.req.param('f'); return (await ambilLarik<Materi>(r.store, kMateri(r.k))).some((x) => x.st === 'tayang' && x.berkas?.f === f) ? kirimBerkas(umum(c), r.k, 'm', f) : c.text('Berkas tidak ditemukan.', 404); });
kelasSiswa.get('/berkas/s/:f', (c) => kirimBerkas(umum(c), c.get('r').k, `s/${c.get('r').m.id}`, c.req.param('f')));

/* ── tugas & ujian ──────────────────────────────────────────────────────── */

kelasSiswa.get('/tugas', (c) => {
  const r = c.get('r'), q = c.req.query('tab') === 'selesai', l = r.tugas.filter((x) => PERLU.includes(keadaanku(r, x)) !== q), tampilkan = q ? [...l].reverse() : l;
  return tampil(c, {
    aktif: '/belajar/tugas', judul: 'Tugas dan ujian', body: html`<nav class="tab"><a href="/belajar/tugas"${q ? '' : raw(' aria-current="page"')}>Perlu dikerjakan</a><a href="?tab=selesai"${q ? raw(' aria-current="page"') : ''}>Selesai</a></nav>
    <section class="kartu">${tampilkan.length ? html`<ul class="daftar">${tampilkan.map((x) => barisTugas(r, x))}</ul>` : q ? kosong('tugas', 'Belum ada yang selesai', 'Tugas yang sudah kamu kumpulkan muncul di sini beserta nilainya.') : kosong('centang', 'Semua beres', 'Tidak ada tugas yang menunggumu.')}</section>`,
  });
});
const cariTugas = (c: S) => c.get('r').tugas.find((x) => x.id === c.req.param('id'));
const paketTugas = async (c: S, x: Tugas): Promise<Paket | null> => { const r = c.get('r'), p = x.paket ? await ambilPaket(c.env, r.store, x.paket) : null; return p && p.jenjang === jenjangKelas(r.k) && p.kelas === tingkatKelas(r.k) ? p : null; };
/** Kunci baru boleh dilihat bila gurunya mengizinkan dan tidak ada kesempatan mengerjakan lagi. */
const bolehKunci = (x: Tugas, n: number) => x.kunci !== 'tidak' && (keadaanTugas(x) === 'tutup' || (x.kunci === 'langsung' && n >= x.maks));

const HURUF = 'ABCDE';
const teksSoal = (s: string) => s.split('\n').map((l, i) => html`${i ? raw('<br>') : ''}<span dir="auto"${/[\u0600-\u06FF]/.test(l) && !/[A-Za-z]{3}/.test(l) ? raw(' lang="ar"') : ''}>${l}</span>`);
/** Lembar jawaban siswa dengan tanda benar atau salah; kunci dan pembahasan hanya bila sudah dibuka. */
function tinjau(p: Paket, j: Jawaban, b: HasilNilai['benar'], kunci: boolean): Raw {
  const butir = (ok: boolean, tanya: string, jawab: string, benar: string, bahas = ''): Raw => html`<li><div>${teksSoal(tanya)}</div><p style="margin:.35rem 0 0">${ok ? cap('Benar', 'hijau') : cap('Salah', 'merah')} <span dir="auto">${jawab || 'Tidak dijawab'}</span></p>${!ok && kunci ? html`<p style="margin:.25rem 0 0;color:var(--hijau)" dir="auto">Jawaban yang benar: ${benar}</p>` : ''}${kunci && bahas ? html`<small style="color:var(--redup)">${bahas}</small>` : ''}</li>`;
  const bagian = (judul: string, isi: Raw[]) => (isi.length ? kartu(judul, html`<ol style="margin:0;padding-left:1.3rem;display:grid;gap:1rem">${isi}</ol>`) : '');
  return html`${bagian('Pilihan ganda', p.pg.map((s, i) => butir(Boolean(b.pg[i]), s.t, typeof j.pg[i] === 'number' ? `${HURUF[j.pg[i]!]}. ${s.o[j.pg[i]!] ?? ''}` : '', `${HURUF[s.k]}. ${s.o[s.k]}`, s.b)))}${bagian('Menjodohkan', p.jodoh.kiri.map((s, i) => butir(Boolean(b.jodoh[i]), s.t, typeof j.jodoh[i] === 'number' ? p.jodoh.kanan[j.jodoh[i]!] ?? '' : '', p.jodoh.kanan[s.k] ?? '')))}${bagian('Isian', p.isian.map((s, i) => butir(Boolean(b.isian[i]), s.t, j.isian[i] ?? '', s.k[0] ?? '', s.b)))}
    ${bagian('Uraian', p.uraian.map((s, i) => html`<li><div>${teksSoal(s.t)}</div><p style="white-space:pre-wrap;margin:.35rem 0 0">${j.uraian[i] || 'Tidak dijawab'}</p>${typeof j.diri?.[i] === 'number' ? html`<small>Nilai jawaban ini ${Math.round(j.diri[i]! * 50)} persen.</small>` : ''}${kunci ? html`<p style="margin:.25rem 0 0;color:var(--hijau)">${s.k}</p>` : ''}</li>`))}`;
}

kelasSiswa.get('/tugas/:id', async (c) => {
  const r = c.get('r'), x = cariTugas(c);
  if (!x) return tidakAda(c, '/belajar/tugas');
  let y = await r.store.get<Kumpul>(kKumpul(r.k, r.p.id, r.m.id, x.id));
  const p = x.j === 'soal' ? await paketTugas(c, x) : null;
  if (y && p && lewatWaktu(x, y)) { y = (await tutupPercobaan(r.store, r.k, r.p.id, x, r.m.id, p)) ?? y; r.kumpul.set(`${r.m.id}/${x.id}`, metaKumpul(y)); }
  const k = keadaanku(r, x), kkm = kkmUntuk(r.atur, x.mapel), buka = keadaanTugas(x) === 'buka', sisaCoba = x.maks - (y?.n ?? 0), sudah = Boolean(y && y.st !== 'mulai'), kunci = bolehKunci(x, y?.n ?? 0);
  const keterangan = kartu('Tentang tugas ini', html`${x.ket ? html`<p style="white-space:pre-wrap">${x.ket}</p>` : ''}<dl class="rincian"><dt>Pelajaran</dt><dd>${namaMapel(r, x.mapel)}</dd><dt>Batas akhir</dt><dd>${tanggal(x.sampai, true)} pukul ${jamWib(x.sampai)}</dd>${x.j === 'soal' ? html`<dt>Jumlah soal</dt><dd>${x.butir}</dd><dt>Waktu</dt><dd>${x.durasi ? `${x.durasi} menit` : 'Tidak dibatasi'}</dd><dt>Kesempatan</dt><dd>${x.maks} kali${sudah ? `, tersisa ${Math.max(0, sisaCoba)}` : ''}</dd>` : ''}<dt>Dinilai sebagai</dt><dd>${x.nj ? NAMA_NILAI[x.nj] : 'Latihan, tidak masuk rapor'}</dd></dl>`);
  const mulai = x.j === 'soal' && p && buka && (k === 'lanjutkan' || sisaCoba > 0) ? html`<form method="post" action="/belajar/tugas/${x.id}/mulai"><button class="tbl"${!y && x.durasi ? raw(` data-yakin="Waktu ${x.durasi} menit langsung berjalan begitu kamu mulai. Mulai sekarang?"`) : ''}>${k === 'lanjutkan' ? 'Lanjutkan mengerjakan' : sudah ? 'Kerjakan lagi' : 'Mulai mengerjakan'}</button></form>` : '';
  const bolehKirim = x.j === 'kumpul' && (buka ? y?.st !== 'nilai' : y?.st === 'kembali');
  return tampil(c, {
    aktif: '/belajar/tugas', judul: x.judul, kembali: ['/belajar/tugas', 'Tugas'], aksi: mulai || undefined,
    body: html`<div class="kisi"><div class="l-8">
      ${sudah ? html`<section class="kartu nilai-besar"><div class="angka-besar${typeof y!.v === 'number' && y!.v < kkm ? ' rendah' : ''}">${y!.v ?? '·'}</div><div><h2>${y!.st === 'kirim' ? 'Menunggu dinilai guru' : y!.st === 'kembali' ? 'Perlu kamu perbaiki' : y!.v! >= kkm ? 'Alhamdulillah, tuntas' : 'Belum tuntas, ayo pelajari lagi'}</h2><p>Dikumpulkan ${tanggal(y!.t)} ${jamWib(y!.t)}. Batas tuntas ${kkm}.</p>${y!.catatan ? html`<p class="kabar kabar-info" style="margin:.6rem 0 0">${ik('pesan')}<span>${y!.catatan}</span></p>` : ''}</div></section>` : k === 'terlewat' ? html`<p class="kabar kabar-galat">${ik('awas')}<span>Batas waktunya sudah lewat. Hubungi gurumu bila ada alasan khusus.</span></p>` : ''}
      ${bolehKirim ? html`<section class="kartu"><h2>${y ? 'Perbarui pekerjaanmu' : 'Kumpulkan pekerjaanmu'}</h2><form method="post" action="/belajar/tugas/${x.id}/kumpul" enctype="multipart/form-data" class="form" data-unggah>${medan('Jawaban', html`<textarea name="teks" rows="7" maxlength="8000">${y?.teks ?? ''}</textarea>`, 'Boleh kosong bila kamu mengirim foto.')}${medan('Foto buku atau PDF', html`<input type="file" name="berkas" accept="image/*,application/pdf" multiple>`, 'Paling banyak 5. Foto diperkecil otomatis supaya hemat kuota.')}<div class="pratinjau" data-pratinjau></div>
        ${y?.berkas?.length ? html`<label class="centang"><input type="checkbox" name="simpan" value="1" checked><span>Tetap sertakan ${y.berkas.length} berkas yang sudah dikirim</span></label>` : ''}<button class="tbl">${ik('unggah')}Kumpulkan</button></form></section>` : ''}
      ${y?.teks && !bolehKirim ? kartu('Jawabanmu', html`<p style="white-space:pre-wrap">${y.teks}</p>`) : ''}${y?.berkas?.length ? kartu('Berkas yang kamu kirim', html`<div class="galeri">${y.berkas.map((b) => (b.t.startsWith('image/') ? html`<a href="/belajar/berkas/s/${b.f}" target="_blank" rel="noopener"><img src="/belajar/berkas/s/${b.f}" alt="${b.n}" loading="lazy"></a>` : html`<a class="tbl tbl-garis" href="/belajar/berkas/s/${b.f}" target="_blank" rel="noopener">${ik('unduh')}${b.n}</a>`))}</div>`) : ''}
      ${p && sudah && y?.jawaban && y.benar && (kunci || sisaCoba <= 0) ? html`${kunci ? '' : html`<p class="kabar kabar-info">${ik('kunci')}<span>${x.kunci === 'tidak' ? 'Kunci jawaban tidak dibuka untuk tugas ini.' : `Kunci jawaban terbuka setelah ${tanggal(x.sampai)} ${jamWib(x.sampai)}.`}</span></p>`}${tinjau(p, y.jawaban, y.benar, kunci)}` : ''}
    </div><div class="l-4b">${keterangan}</div></div>`,
  });
});
kelasSiswa.post('/tugas/:id/mulai', async (c) => {
  const r = c.get('r'), x = cariTugas(c), p = x?.j === 'soal' ? await paketTugas(c, x) : null;
  if (!x || !p || keadaanTugas(x) !== 'buka') return c.redirect(x ? `/belajar/tugas/${x.id}` : '/belajar/tugas', 303);
  let boleh = false;
  await r.store.cas<Kumpul>(kKumpul(r.k, r.p.id, r.m.id, x.id), (y) => {
    boleh = true;
    if (y?.st === 'mulai' && !lewatWaktu(x, y)) return null;
    if (y && (y.st === 'mulai' || y.n >= x.maks)) { boleh = false; return null; }
    return { ...(y ?? { mid: r.m.id, tid: x.id, v: null, t: 0 }), st: 'mulai', n: (y?.n ?? 0) + 1, mulai: Date.now() } as Kumpul;
  }, 'Tugas', metaKumpul);
  return c.redirect(`/belajar/tugas/${x.id}${boleh ? '/kerjakan' : ''}`, 303);
});
kelasSiswa.get('/tugas/:id/kerjakan', async (c) => {
  const r = c.get('r'), x = cariTugas(c), p = x ? await paketTugas(c, x) : null, y = x ? await r.store.get<Kumpul>(kKumpul(r.k, r.p.id, r.m.id, x.id)) : null;
  if (!x || !p || !y || y.st !== 'mulai' || lewatWaktu(x, y)) return c.redirect(x ? `/belajar/tugas/${x.id}` : '/belajar/tugas', 303);
  return tampil(c, {
    aktif: '/belajar/tugas', judul: x.judul, ket: `${namaMapel(r, x.mapel)}. Jawaban tersimpan otomatis, jadi aman bila sambungan terputus.`, css: ['soal.css'], js: ['soal.js'],
    body: ruangSoal({ ...paketTanpaKunci(p), id: `${x.id}-${y.n}` }, '1', { ujian: 1, milik: r.m.id, kirim: `/belajar/tugas/${x.id}/serahkan`, rekam: `/belajar/tugas/${x.id}/rekam`, kembali: `/belajar/tugas/${x.id}`, kini: Date.now(), batas: x.durasi || x.sampai - Date.now() < 6 * 3600_000 ? batasKerja(x, y.mulai) : 0, draf: y.draf ? JSON.stringify(y.draf) : '' }),
  });
});
const badan = async (c: S) => (await c.req.json().catch(() => ({}))) as { jawaban?: unknown; pindah?: unknown };
kelasSiswa.post('/tugas/:id/rekam', async (c) => {
  const r = c.get('r'), x = cariTugas(c), p = x ? await paketTugas(c, x) : null, b = await badan(c);
  if (!x || !p) return c.json({ ok: false }, 404);
  let ok = false;
  await r.store.cas<Kumpul>(kKumpul(r.k, r.p.id, r.m.id, x.id), (y) => { ok = y?.st === 'mulai' && !lewatWaktu(x, y); return ok ? { ...y!, draf: bersihkanJawaban(b.jawaban, p), pindah: Math.max(y!.pindah ?? 0, Math.min(999, Math.round(Number(b.pindah) || 0))) } : null; }, 'Tugas', metaKumpul);
  return c.json({ ok }, ok ? 200 : 409);
});
kelasSiswa.post('/tugas/:id/serahkan', async (c) => {
  const r = c.get('r'), x = cariTugas(c), p = x ? await paketTugas(c, x) : null, b = await badan(c);
  if (!x || !p) return c.json({ error: 'Tugas ini sudah dihapus gurumu.' }, 404);
  const j = bersihkanJawaban(b.jawaban, p);
  // Nilai uraian hanya dari guru.
  delete j.diri;
  await r.store.cas<Kumpul>(kKumpul(r.k, r.p.id, r.m.id, x.id), (y) => (y?.st !== 'mulai' ? null : lewatWaktu(x, y) ? serahkanSoal(y, p, y.draf ?? j, batasKerja(x, y.mulai)) : serahkanSoal({ ...y, pindah: Math.max(y.pindah ?? 0, Math.min(999, Math.round(Number(b.pindah) || 0))) }, p, j, Date.now())), 'Nilai tugas', metaKumpul);
  return c.json({ alih: `/belajar/tugas/${x.id}?ok=kirim` });
});
kelasSiswa.post('/tugas/:id/kumpul', async (c) => {
  const r = c.get('r'), x = cariTugas(c), kunci = x ? kKumpul(r.k, r.p.id, r.m.id, x.id) : '', lama = x ? await r.store.get<Kumpul>(kunci) : null, buka = x && (keadaanTugas(x) === 'buka' ? lama?.st !== 'nilai' : lama?.st === 'kembali');
  if (!x || x.j !== 'kumpul' || !buka) return c.redirect(x ? `/belajar/tugas/${x.id}` : '/belajar/tugas', 303);
  const galat = (pesan: string) => tampil(c, { aktif: '/belajar/tugas', judul: x.judul, kembali: [`/belajar/tugas/${x.id}`, 'Kembali ke tugas'], galat: pesan, body: html`` }, 400);
  if (!(await limit(c.env, `kelas-kirim:${r.k}:${r.m.id}`, 30, 3600))) return galat('Terlalu sering mengirim. Coba lagi satu jam lagi.');
  const f = await isian(c), teks = t(f, 'teks', 8000), file = berkasDari(f, 'berkas').slice(0, 5), simpan = f.simpan === '1' ? lama?.berkas ?? [] : [], berkas: Berkas[] = [...simpan];
  try { for (const x2 of file.slice(0, Math.max(0, 5 - simpan.length))) berkas.push(await simpanBerkas(r.store, r.k, `s/${r.m.id}`, x2)); } catch (e) { if (e instanceof BerkasSalah) return galat(e.message); throw e; }
  if (!teks && !berkas.length) return galat('Tulis jawabanmu atau pilih fotonya dulu.');
  await r.store.cas<Kumpul>(kunci, (y) => ({ ...(y ?? { mid: r.m.id, tid: x.id, mulai: Date.now(), v: null, n: 0 }), st: 'kirim' as const, n: (y?.n ?? 0) + 1, t: Date.now(), teks, berkas, ...(Date.now() > x.sampai ? { telat: true } : {}) }), 'Tugas', metaKumpul);
  const buang = (lama?.berkas ?? []).filter((b) => !berkas.some((d) => d.f === b.f)).map((b) => `kelas/${r.k}/berkas/s/${r.m.id}/${b.f}`);
  if (buang.length) await r.store.del(buang);
  return c.redirect(`/belajar/tugas/${x.id}?ok=kirim`, 303);
});

/* ── latihan soal kelasnya ──────────────────────────────────────────────── */

kelasSiswa.get('/latihan', async (c) => {
  const r = c.get('r'), q = c.req.query('mapel') ?? '', [d, riwayat] = await Promise.all([paketSiswa(c.env, r.store, dokMurid(r.k, r.m)), riwayatSiswa(r.store, idBelajar(r.k, r.m.n))]), slug = (x: { mapel: string }) => slugKurikulum(x.mapel);
  const terbaik = new Map<string, number>(); for (const x of riwayat) terbaik.set(x.p, Math.max(terbaik.get(x.p) ?? 0, x.v));
  const semua = d.kelasku.filter((x) => r.semua.some((m) => m.slug === slug(x))), ada = r.semua.filter((m) => semua.some((x) => slug(x) === m.slug)), l = semua.filter((x) => !q || slug(x) === q);
  return tampil(c, {
    aktif: '/belajar/latihan', judul: q && ada.some((m) => m.slug === q) ? `Latihan ${ada.find((m) => m.slug === q)!.nama}` : 'Latihan soal', ...(q ? { kembali: ['/belajar/latihan', 'Semua pelajaran'] as [string, string] } : {}),
    ket: q ? `${l.length} latihan, ${l.filter((x) => terbaik.has(x.id)).length} sudah kamu kerjakan.` : `${semua.reduce((a, x) => a + x.jumlah, 0).toLocaleString('id-ID')} soal untuk ${labelKelas(r.k)}. Langsung dinilai, lengkap dengan pembahasan.`,
    body: html`<div class="kisi"><div class="l-8">${!q ? html`<div class="rak-mapel">${ada.map((m) => { const x = semua.filter((y) => slug(y) === m.slug), beres = x.filter((y) => terbaik.has(y.id)).length; return html`<a class="mapel" href="?mapel=${m.slug}"><span class="emoji" aria-hidden="true">${m.ikon}</span><b>${m.nama}</b><small>${x.length} latihan, ${x.reduce((a, y) => a + y.jumlah, 0)} soal</small>${maju(beres, x.length)}<small>${beres ? `${beres} selesai` : 'Belum dimulai'}</small></a>`; })}</div>${ada.length ? '' : kosong('latihan', 'Belum ada latihan', 'Latihan untuk kelasmu sedang disiapkan.')}`
      : (['genap', 'ganjil'] as const).slice().sort((a) => (a === semesterKini() ? -1 : 1)).map((smt) => { const x = l.filter((y) => y.semester === smt); return x.length ? kartu(`Semester ${NAMA_SEMESTER[smt]}`, html`<ul class="daftar">${x.map((y) => { const v = terbaik.get(y.id); return html`<li><a class="baris" href="/belajar/latihan/${y.id}"><span class="emoji" aria-hidden="true">${ikonMapel(r, slug(y))}</span><span class="baris-isi"><b>${y.judul}</b><small>${y.jumlah} soal${y.unit ? ', dari gurumu' : ''}</small></span>${v === undefined ? cap('Mulai', 'emas') : cap(`Terbaik ${v}`, v >= r.atur.kkm ? 'hijau' : 'jingga')}</a></li>`; })}</ul>`) : ''; })}</div>
      <div class="l-4b">${kartu('Riwayat latihan', riwayat.length ? html`<ul class="daftar">${riwayat.slice(0, 12).map((x) => html`<li><a class="baris" href="/belajar/latihan/hasil/${x.p}/${x.h}"><span class="baris-isi"><b>${x.j}</b><small>${tanggal(x.t)} ${jamWib(x.t)}</small></span>${cap(x.v, x.v >= r.atur.kkm ? 'hijau' : 'jingga')}</a></li>`)}</ul>` : html`<p style="color:var(--redup)">Nilai latihanmu tersimpan di sini.</p>`)}</div></div>`,
  });
});
/** Paket yang boleh dilatih siswa ini: hanya jenjang dan kelasnya sendiri. */
const paketLatihan = async (c: S, id: string): Promise<Paket | null> => { const r = c.get('r'), d = await paketSiswa(c.env, r.store, dokMurid(r.k, r.m)); return d.kelasku.some((x) => x.id === id) ? ambilPaket(c.env, r.store, id) : null; };
kelasSiswa.get('/latihan/hasil/:paket/:key', async (c) => {
  const r = c.get('r'), h = await ambilHasil(r.store, c.req.param('paket'), c.req.param('key')), p = h && h.siswa === idBelajar(r.k, r.m.n) ? await ambilPaket(c.env, r.store, h.paket) : null;
  if (!h || !p) return tidakAda(c, '/belajar/latihan');
  return tampil(c, { aktif: '/belajar/latihan', judul: h.judul, kembali: ['/belajar/latihan', 'Latihan soal'], aksi: html`<a class="tbl" href="/belajar/latihan/${p.id}">Ulangi latihan</a><button type="button" class="tbl tbl-garis" data-cetak>${ik('cetak')}Cetak</button>`, body: html`<section class="kartu nilai-besar"><div class="angka-besar${h.nilai < r.atur.kkm ? ' rendah' : ''}">${h.nilai}</div><div><h2>${h.nilai >= r.atur.kkm ? 'Alhamdulillah, tuntas' : 'Ayo pelajari pembahasannya, lalu ulangi'}</h2><p>Dikerjakan ${tanggal(h.t)} ${jamWib(h.t)}.</p></div></section>${tinjau(p, h.jawaban, h.benar, true)}` });
});
kelasSiswa.get('/latihan/:id', async (c) => {
  const p = await paketLatihan(c, c.req.param('id'));
  if (!p) return tidakAda(c, '/belajar/latihan');
  return tampil(c, { aktif: '/belajar/latihan', judul: p.judul, kembali: ['/belajar/latihan', 'Latihan soal'], css: ['soal.css'], js: ['suara.js', 'soal.js'], body: ruangSoal(paketTanpaKunci(p), '1', { milik: c.get('r').m.id, hasil: '/belajar/latihan/hasil/', kembali: '/belajar/latihan' }) });
});

/* ── nilai & rapor ──────────────────────────────────────────────────────── */

const kolomSaya = async (r: RuangSiswa) => nilaiSaya(r, await r.store.get<BukuNilai>(kNilai(r.k, r.p.id)));
kelasSiswa.get('/nilai', async (c) => {
  const r = c.get('r'), [kolom, rapor] = await Promise.all([kolomSaya(r), r.store.get<Rapor>(kRapor(r.k, r.p.id))]), baris = r.semua.map((m) => ({ m, n: nilaiMapel(kolom[m.slug]!, r.m.id, r.atur.bobot), kkm: kkmUntuk(r.atur, m.slug), l: kolom[m.slug]!.filter((x) => typeof x.nilai[r.m.id] === 'number') })), ada = baris.filter((b) => b.n.akhir !== null), rataan = ada.length ? Math.round(ada.reduce((a, b) => a + b.n.akhir!, 0) / ada.length) : null;
  let rank: number | null = null;
  if (r.atur.peringkat && ada.length) { const [buku, kumpul] = await Promise.all([r.store.get<BukuNilai>(kNilai(r.k, r.p.id)), daftarKumpul(r.store, r.k, r.p.id)]); rank = leger(r.siswa, r.semua, Object.fromEntries(r.semua.map((m) => [m.slug, kolomMapel(m.slug, buku, r.tugas, kumpul)])), r.atur).find((b) => b.m.id === r.m.id)?.rank ?? null; }
  return tampil(c, {
    aktif: '/belajar/nilai', judul: 'Nilai dan rapor', ket: r.p.nama, aksi: rapor?.tayang ? html`<a class="tbl" href="/belajar/rapor" target="_blank" rel="noopener">${ik('rapor')}Buka rapor</a>` : undefined,
    body: ada.length ? html`<div class="ubin-baris">${ubin('nilai', rataan ?? '·', 'rata-rata', 'emas')}${ubin('hadir', `${ada.filter((b) => b.n.akhir! >= b.kkm).length}/${ada.length}`, 'pelajaran tuntas', 'hijau')}${rank ? ubin('piala', rank, `peringkat dari ${r.siswa.length}`) : ''}</div>
      <div class="kisi"><div class="l-5">${kartu('Nilai tiap pelajaran', batang(ada.map((b) => ({ n: b.m.nama, v: b.n.akhir, batas: b.kkm }))))}</div><div class="l-7">${kartu('Rincian', html`${ada.map((b) => html`<details class="lipat"><summary><span aria-hidden="true">${b.m.ikon}</span>${b.m.nama}${cap(`${b.n.akhir}, ${predikat(b.n.akhir, b.kkm)}`, b.n.akhir! >= b.kkm ? 'hijau' : 'merah')}</summary><div><table class="tabel"><thead><tr><th>Penilaian</th><th>Jenis</th><th class="t">Nilai</th></tr></thead><tbody>${b.l.map((x) => html`<tr><td>${x.tugas ? html`<a href="/belajar/tugas/${x.tugas}">${x.n}</a>` : x.n}</td><td>${NAMA_NILAI[x.j]}</td><td class="t${x.nilai[r.m.id]! < b.kkm ? ' kurang' : ''}"><b>${x.nilai[r.m.id]}</b></td></tr>`)}</tbody></table></div></details>`)}`)}</div></div>` : html`<div class="kartu">${kosong('nilai', 'Belum ada nilai', 'Nilai muncul setelah tugas atau ulanganmu dinilai.')}</div>`,
  });
});
kelasSiswa.get('/rapor', async (c) => {
  const r = c.get('r'), [rapor, kolom, absen] = await Promise.all([r.store.get<Rapor>(kRapor(r.k, r.p.id)), kolomSaya(r), r.store.get<Absen>(kAbsen(r.k, r.p.id))]);
  if (!rapor?.tayang) return tidakAda(c, '/belajar/nilai');
  return c.html(raporCetak([susunRapor({ m: r.m, k: r.k, p: r.p, atur: r.atur, mapel: r.semua, kolom, absen, rapor, lembaga: r.unit?.nama ?? 'Al-Huda Yapida' })], await kopDari(umum(c), r), '/belajar/nilai'), 200, { 'cache-control': 'no-store' });
});

/* ── kehadiran ──────────────────────────────────────────────────────────── */

kelasSiswa.get('/kehadiran', async (c) => {
  const r = c.get('r'), a = await r.store.get<Absen>(kAbsen(r.k, r.p.id)), semua = rekapAbsen(a, r.m.id), kini = hariIni(), th = Number(r.p.tahun.slice(0, 4)), bulan = (r.p.semester === 'ganjil' ? [7, 8, 9, 10, 11, 12] : [1, 2, 3, 4, 5, 6]).map((m) => `${r.p.semester === 'ganjil' ? th : th + 1}-${String(m).padStart(2, '0')}`).filter((b) => b <= kini.slice(0, 7)), q = c.req.query('bulan') ?? '', b = bulan.includes(q) ? q : bulan[bulan.length - 1]!;
  const jumlah = new Date(Date.UTC(Number(b.slice(0, 4)), Number(b.slice(5)), 0)).getUTCDate(), geser = (hariKe(`${b}-01`) + 6) % 7, ket = Object.entries(a?.h ?? {}).filter(([tgl, h]) => tgl.startsWith(b) && (h.s[r.m.id] || h.c?.[r.m.id])).sort(([x], [y]) => y.localeCompare(x));
  const nama = (x: string) => tanggal(`${x}-01`).replace(/^1 /, '');
  return tampil(c, {
    aktif: '/belajar/kehadiran', judul: 'Kehadiran', ket: r.p.nama,
    body: html`<div class="kisi"><div class="l-7">${kartu(nama(b), html`${bulan.length > 1 ? html`<nav class="tab">${bulan.map((x) => html`<a href="?bulan=${x}"${x === b ? raw(' aria-current="page"') : ''}>${nama(x).split(' ')[0]}</a>`)}</nav>` : ''}<div class="kalender">${['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map((x) => html`<b>${x}</b>`)}${Array.from({ length: geser }, () => raw('<i></i>'))}${Array.from({ length: jumlah }, (_, i) => { const tgl = `${b}-${String(i + 1).padStart(2, '0')}`, h = a?.h[tgl], v = h ? h.s[r.m.id] ?? 'H' : ''; return html`<span class="${v ? `k-${v}` : r.atur.hari.includes(hariKe(tgl)) ? '' : 'k-libur'}${tgl === kini ? ' k-kini' : ''}"${v ? raw(` title="${NAMA_HADIR[v]}"`) : ''}>${i + 1}</span>`; })}</div>
      ${ket.length ? html`<ul class="daftar" style="margin-top:1rem">${ket.map(([tgl, h]) => html`<li><div class="baris"><span class="baris-isi"><b>${tanggal(tgl, true)}</b>${h.c?.[r.m.id] ? html`<small>${h.c[r.m.id]}</small>` : ''}</span>${cap(NAMA_HADIR[h.s[r.m.id] ?? 'H'], ({ S: 'biru', I: 'jingga', A: 'merah', T: 'emas', H: 'hijau' } as const)[h.s[r.m.id] ?? 'H'])}</div></li>`)}</ul>` : ''}`)}</div>
      <div class="l-5">${kartu('Semester ini', semua.hari ? donat([{ n: 'Hadir', v: semua.H, w: 'var(--hijau)' }, { n: 'Terlambat', v: semua.T, w: 'var(--emas)' }, { n: 'Sakit', v: semua.S, w: 'var(--biru)' }, { n: 'Izin', v: semua.I, w: 'var(--jingga)' }, { n: 'Alpa', v: semua.A, w: 'var(--merah)' }], `${semua.persen}%`, 'hadir') : kosong('absen', 'Belum ada catatan', 'Kehadiranmu dicatat wali kelas setiap hari.'))}</div></div>`,
  });
});

/* ── pesan ──────────────────────────────────────────────────────────────── */

kelasSiswa.get('/pesan', async (c) => {
  const r = c.get('r'), o = r.pesan;
  if (o?.bs) { await r.store.cas<Obrolan>(kPesan(r.k, r.m.id), (x) => x && { ...x, bs: 0 }, 'Pesan', metaPesan); r.pesan = { ...o, bs: 0 }; }
  return tampil(c, { aktif: '/belajar/pesan', judul: 'Pesan ke guru', ket: `Hanya kamu dan ${r.namaWali} yang bisa membacanya.`, body: html`<section class="kartu">${o?.p.length ? gelembung(o, 's') : kosong('pesan', 'Belum ada percakapan', 'Tanyakan pelajaran yang belum kamu pahami, atau kabari bila berhalangan hadir.')}<form method="post" action="/belajar/pesan" class="tulis"><textarea name="t" maxlength="1000" placeholder="Tulis pesan" aria-label="Pesan" required></textarea><button class="tbl">Kirim</button></form></section>` });
});
kelasSiswa.post('/pesan', async (c) => {
  const r = c.get('r'), teks = t(await isian(c), 't', 1000);
  if (teks && (await limit(c.env, `kelas-pesan:${r.k}:${r.m.id}`, 30, 3600))) await r.store.cas<Obrolan>(kPesan(r.k, r.m.id), (x) => ({ p: [...(x?.p ?? []), { d: 's' as const, t: teks, at: Date.now() }].slice(-300), bg: (x?.bg ?? 0) + 1, bs: 0 }), 'Pesan', metaPesan);
  return c.redirect('/belajar/pesan', 303);
});

/* ── profil ─────────────────────────────────────────────────────────────── */

async function halProfil(c: S, galat = ''): Promise<Response> {
  const r = c.get('r'), m = r.m, [absen, catatan, riwayat, kolom] = await Promise.all([r.store.get<Absen>(kAbsen(r.k, r.p.id)), ambilLarik<Catatan>(r.store, kCatatan(r.k, r.p.id)), riwayatSiswa(r.store, idBelajar(r.k, m.n)), kolomSaya(r)]);
  const punya = catatan.filter((x) => x.mid === m.id && x.tampil), poin = punya.reduce((a, x) => a + x.poin, 0), akhir = r.semua.map((x) => ({ v: nilaiMapel(kolom[x.slug]!, m.id, r.atur.bobot).akhir, kkm: kkmUntuk(r.atur, x.slug) })).filter((x) => x.v !== null), l = lencana(r, { hadir: rekapAbsen(absen, m.id), latihan: riwayat.length, poin, tuntas: akhir.filter((x) => x.v! >= x.kkm).length, mapel: r.semua.length });
  const data: [string, string | undefined][] = [['NISN', m.n], ['NIS', m.nis], ['Jenis kelamin', m.jk === 'L' ? 'Laki-laki' : m.jk === 'P' ? 'Perempuan' : ''], ['Tempat, tanggal lahir', [m.tl, m.tgl ? tanggal(m.tgl) : ''].filter(Boolean).join(', ')], ['Ayah', m.ayah], ['Ibu', m.ibu], ['Alamat', m.alamat]];
  return tampil(c, {
    aktif: '/belajar/profil', judul: 'Profil saya', galat,
    body: html`<div class="kisi"><div class="l-5"><section class="kartu"><div class="baris">${foto(m.nama, m.jk, true)}<span class="baris-isi"><b style="font-size:1.1rem">${m.nama}</b><small>${labelKelas(r.k)}, ${r.unit?.nama ?? 'Al-Huda Yapida'}</small></span></div><dl class="rincian">${data.filter(([, v]) => v).map(([n, v]) => html`<dt>${n}</dt><dd>${v}</dd>`)}</dl><p style="color:var(--redup);font-size:.88rem">Ada data yang salah? Kabari wali kelas lewat menu Pesan.</p></section>
      <section class="kartu"><h2>Ganti password</h2><form method="post" action="/belajar/profil" class="form">${medan('Password sekarang', html`<input type="password" name="lama" maxlength="20" required autocomplete="current-password">`)}${medan('Password baru', html`<input type="password" name="baru" minlength="6" maxlength="20" required autocomplete="new-password">`, 'Paling sedikit 6 huruf atau angka. Wali kelas tetap bisa membantumu bila lupa.')}<button class="tbl">Ganti password</button></form></section></div>
      <div class="l-7">${kartu('Lencana', html`<div class="medali">${l.map((x) => html`<div${x.ada < x.butuh ? raw(' class="belum"') : ''}><span>${ik(x.ikon)}</span><b>${x.nama}</b><small>${x.ada >= x.butuh ? x.ket : `${x.ket}, ${x.ada} dari ${x.butuh}`}</small></div>`)}</div>`)}
      ${kartu('Poin dan catatan', punya.length ? html`<p>Jumlah poin <b>${poin}</b>.</p><ul class="daftar">${punya.slice(0, 40).map((x) => html`<li><div class="baris"><span class="baris-isi"><b>${x.isi}</b><small>${tanggal(x.tgl)}, ${x.oleh}</small></span>${cap(`${x.poin > 0 ? '+' : ''}${x.poin}`, x.poin >= 0 ? 'hijau' : 'merah')}</div></li>`)}</ul>` : kosong('catatan', 'Belum ada catatan', 'Prestasi dan kebaikanmu dicatat guru di sini.'))}</div></div>`,
  }, galat ? 400 : 200);
}
kelasSiswa.get('/profil', (c) => halProfil(c));
kelasSiswa.post('/profil', async (c) => {
  const r = c.get('r'), f = await isian(c), lama = rata(t1(f, 'lama', 20)), baru = t1(f, 'baru', 20).replace(/\s/g, '');
  if (!(await limit(c.env, `kelas-sandi:${r.k}:${r.m.id}`, 10, 3600))) return halProfil(c, 'Terlalu sering mencoba. Coba lagi satu jam lagi.');
  if (baru.length < 6) return halProfil(c, 'Password baru paling sedikit 6 huruf atau angka.');
  if (lama !== rata(r.m.s)) return halProfil(c, 'Password sekarang salah.');
  const galat = await ubahKelas(c.env, r.store, r.k, (a) => { const m = a.siswa.find((x) => nomor(x.n) === nomor(r.m.n)); if (!m) return 'Akunmu tidak ditemukan.'; m.s = baru; return ''; });
  if (galat) return halProfil(c, galat);
  await beriSesiKelas(umum(c), r.k, { ...r.m, s: baru });
  return c.redirect('/belajar/profil?ok=password', 303);
});
