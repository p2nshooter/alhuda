/** Penilaian di aplikasi kelas: buku nilai per mata pelajaran, leger dan peringkat, rapor (/kelas/nilai, /kelas/leger, /kelas/rapor). */
import { Hono } from 'hono';
import type { Ctx } from '../lib/session.ts';
import { html, raw, type Raw } from '../lib/html.ts';
import { media } from '../lib/render.ts';
import { hariIni, tanggal } from '../lib/text.ts';
import { tulisCsv } from '../lib/xlsx.ts';
import { kopUntuk } from '../data/dokumen.ts';
import { getSitus } from '../data/site.ts';
import type { Murid } from '../data/kelas.ts';
import {
  deskripsiCapaian, faseKelas, JENIS_NILAI, jenjangKelas, kAbsen, kkmUntuk, kNilai, kolomMapel, kRapor, labelKelas, leger, NAMA_KELOMPOK, NAMA_NILAI, nilaiKosong, nilaiMapel, predikat, rekapAbsen, saranCatatan, tingkatKelas, unitKelas,
  type Absen, type Atur, type BarisLeger, type BukuNilai, type IsiRapor, type JenisNilai, type Kolom, type KolomIsi, type MapelKelas, type Periode, type Rapor,
} from '../data/ruang-kelas.ts';
import { cap, foto, ik, kartu, kosong, maju, medan, pilih, ubin } from '../pages/aplikasi-kelas.ts';
import { legerCetak, raporCetak, type DataRapor, type KopCetak } from '../pages/kelas-cetak.ts';
import { bukuNilai, bulat, cariMurid, isian, kolomKelas, kumpulKelas, nomorBaru, t, t1, TGL, tampil, tidakAdaKelas, tugasKelas, umum, unduhXlsx, type EnvGuru, type G, type RuangGuru } from './kelas-ruang.ts';

export const penilaian = new Hono<EnvGuru>();
const ke = (c: G, jalur: string, ok = 'simpan') => c.redirect(`${jalur}${jalur.includes('?') ? '&' : '?'}ok=${ok}`, 303);

/** Kop lembaga kelas ini dengan penanda tangannya. */
export async function kopDari(c: Ctx, g: Pick<RuangGuru, 'k' | 'store' | 'unit' | 'atur' | 'namaWali'>): Promise<KopCetak> {
  const s = await getSitus(g.store), kop = await kopUntuk(g.store, unitKelas(g.k), s, g.unit);
  return { kop, media: media(c), tempat: g.atur.tempat || kop.kota, wali: g.atur.wali ?? { n: g.namaWali === 'Wali kelas' ? '' : g.namaWali, nip: '' }, kepala: g.atur.kepala ?? { n: g.unit?.kepala?.nama ?? '', nip: '' } };
}
export const kopKelas = (c: G): Promise<KopCetak> => kopDari(umum(c), c.get('g'));

/* ── buku nilai ─────────────────────────────────────────────────────────── */

const pilihKomponen = (kini?: string) => pilih('j', JENIS_NILAI.map((j) => [j, NAMA_NILAI[j]]), kini ?? 'uh');
const formKolom = (slug: string, x?: Kolom): Raw => html`<input type="hidden" name="mapel" value="${slug}">${x ? html`<input type="hidden" name="id" value="${x.id}">` : ''}<div class="form-dua">${medan('Nama penilaian', html`<input name="n" value="${x?.n ?? ''}" maxlength="60" required placeholder="Ulangan Bab 2">`)}${medan('Komponen', pilihKomponen(x?.j))}${medan('Lingkup materi', html`<input name="m" value="${x?.m ?? ''}" maxlength="120" placeholder="mengenal bilangan pecahan">`, 'Dipakai menulis capaian kompetensi di rapor.')}${medan('Tanggal', html`<input type="date" name="t" value="${x?.t ?? hariIni()}" required>`)}</div>`;

penilaian.get('/nilai', async (c) => {
  const g = c.get('g'), q = c.req.query('mapel') ?? '', m = g.mapel.find((x) => x.slug === q) ?? g.mapel[0];
  if (!m) return tampil(c, { aktif: '/kelas/nilai', judul: 'Nilai', body: html`<div class="kartu">${kosong('guru', 'Belum ada mata pelajaran', 'Minta wali kelas memilihkan mata pelajaran untuk Anda.')}</div>` });
  const kolom = kolomMapel(m.slug, await bukuNilai(g), await tugasKelas(g), await kumpulKelas(g)), kkm = kkmUntuk(g.atur, m.slug), b = g.atur.bobot;
  const baris = g.a.siswa.map((s) => ({ s, n: nilaiMapel(kolom, s.id, b) })), akhir = baris.map((x) => x.n.akhir).filter((v): v is number => v !== null), rataan = akhir.length ? Math.round(akhir.reduce((x, y) => x + y, 0) / akhir.length) : null;
  const rataKolom = (x: KolomIsi) => { const v = g.a.siswa.map((s) => x.nilai[s.id]).filter((y): y is number => typeof y === 'number'); return v.length ? Math.round(v.reduce((a, y) => a + y, 0) / v.length) : null; };
  return tampil(c, {
    aktif: '/kelas/nilai', judul: 'Nilai', ket: `${m.nama}. Batas tuntas ${kkm}. Nilai akhir memakai bobot tugas ${b.tugas}, ulangan ${b.uh}, PTS ${b.pts}, PAS ${b.pas}.`,
    aksi: g.a.siswa.length && kolom.length ? html`<a class="tbl tbl-garis" href="/kelas/nilai/unduh?mapel=${m.slug}">${ik('unduh')}Excel</a>` : undefined,
    body: html`<form class="saring" method="get" action="/kelas/nilai"><label style="flex:0 1 320px"><span class="sr">Mata pelajaran</span>${pilih('mapel', g.mapel.map((x) => [x.slug, x.nama]), m.slug, 'data-kirim-langsung')}</label><noscript><button class="tbl tbl-kecil">Buka</button></noscript></form>
    <div class="ubin-baris">${ubin('nilai', rataan ?? '·', 'rata-rata kelas', 'emas')}${ubin('hadir', akhir.length ? `${akhir.filter((v) => v >= kkm).length}/${akhir.length}` : '·', 'siswa tuntas', 'hijau')}${ubin('leger', akhir.length ? Math.max(...akhir) : '·', 'nilai tertinggi')}${ubin('jurnal', akhir.length ? Math.min(...akhir) : '·', 'nilai terendah', 'jingga')}</div>
    ${!g.a.siswa.length ? html`<div class="kartu">${kosong('siswa', 'Belum ada siswa', 'Isi data siswa dulu.')}</div>` : html`<details class="lipat"${kolom.length ? '' : raw(' open')}><summary>${ik('tambah')}Tambah kolom nilai</summary><form method="post" action="/kelas/nilai/kolom" class="form">${formKolom(m.slug)}<button class="tbl">Tambah kolom</button></form></details>
    ${kolom.length ? html`<form method="post" action="/kelas/nilai" class="form" data-nilai data-bobot="${JSON.stringify(b)}" data-kkm="${kkm}"><input type="hidden" name="mapel" value="${m.slug}">
      <div class="gulung" style="margin-top:1rem"><table class="tabel grid-nilai"><thead><tr><th class="lekat">Nama</th>${kolom.map((x) => html`<th class="t" title="${x.n}${x.m ? `, ${x.m}` : ''}"><a href="${x.tugas ? `/kelas/tugas/${x.tugas}` : `/kelas/nilai/kolom/${x.id}?mapel=${m.slug}`}">${x.n}</a><small style="font-weight:500;color:var(--redup)">${NAMA_NILAI[x.j]}${x.tugas ? ', daring' : ''}</small></th>`)}<th class="t">Akhir</th><th class="t">Predikat</th></tr></thead>
      <tbody>${baris.map(({ s, n }) => html`<tr data-mid="${s.id}"><td class="lekat">${s.nama}</td>${kolom.map((x) => { const v = x.nilai[s.id]; return x.tugas ? html`<td class="t" data-j="${x.j}" data-v="${v ?? ''}"><a href="/kelas/tugas/${x.tugas}/s/${s.id}" style="text-decoration:none${typeof v === 'number' && v < kkm ? ';color:var(--merah)' : ''}">${v ?? '·'}</a></td>` : html`<td class="t" data-j="${x.j}"><input name="v.${x.id}.${s.id}" value="${v ?? ''}" inputmode="numeric" maxlength="3" aria-label="${x.n}, ${s.nama}"${typeof v === 'number' && v < kkm ? raw(' class="kurang"') : ''}></td>`; })}<td class="t akhir" data-akhir>${n.akhir ?? '·'}</td><td class="t" data-predikat>${predikat(n.akhir, kkm) || '·'}</td></tr>`)}</tbody>
      <tfoot><tr><td class="lekat">Rata-rata kelas</td>${kolom.map((x) => html`<td class="t">${rataKolom(x) ?? '·'}</td>`)}<td class="t akhir">${rataan ?? '·'}</td><td></td></tr></tfoot></table></div>
      <div class="lekat-bawah"><span data-simpan-ket>Bisa menempel satu kolom nilai dari Excel.</span><button class="tbl dorong">${ik('centang')}Simpan nilai</button></div></form>` : html`<div class="kartu" style="margin-top:1rem">${kosong('nilai', 'Belum ada nilai', 'Tambahkan kolom ulangan di atas, atau beri tugas daring. Nilainya masuk sendiri ke sini.')}</div>`}`}`,
  });
});
penilaian.post('/nilai', async (c) => {
  const g = c.get('g'), f = await isian(c), slug = t1(f, 'mapel', 60), otomatis = c.req.header('x-otomatis') === '1';
  if (!g.mapel.some((m) => m.slug === slug)) return otomatis ? c.json({ ok: false }, 403) : tidakAdaKelas(c, '/kelas/nilai');
  const ada = new Set(g.a.siswa.map((s) => s.id));
  await g.store.cas<BukuNilai>(kNilai(g.k, g.p.id), (d) => {
    const x = d ?? nilaiKosong(), punya = new Set((x.k[slug] ?? []).map((y) => y.id));
    for (const nama of Object.keys(f)) {
      const m = /^v\.([\w-]+)\.([\w-]+)$/.exec(nama);
      if (!m || !punya.has(m[1]!) || !ada.has(m[2]!)) continue;
      const v = bulat(t1(f, nama, 5), 0, 100), kol = (x.n[m[1]!] ??= {});
      if (v === null) delete kol[m[2]!]; else kol[m[2]!] = v;
    }
    return x;
  }, 'Nilai');
  return otomatis ? c.json({ ok: true }) : ke(c, `/kelas/nilai?mapel=${slug}`, 'nilai');
});
penilaian.post('/nilai/kolom', async (c) => {
  const g = c.get('g'), f = await isian(c), slug = t1(f, 'mapel', 60), id = t1(f, 'id', 40), n = t1(f, 'n', 60), j = t1(f, 'j', 5) as JenisNilai, tgl = t1(f, 't', 10), hapus = f.aksi === 'hapus';
  if (!g.mapel.some((m) => m.slug === slug) || (!hapus && (!n || !JENIS_NILAI.includes(j)))) return tidakAdaKelas(c, '/kelas/nilai');
  await g.store.cas<BukuNilai>(kNilai(g.k, g.p.id), (d) => {
    const x = d ?? nilaiKosong(), l = (x.k[slug] ??= []), kol: Kolom = { id: id || nomorBaru('n'), j, n, t: TGL.test(tgl) ? tgl : hariIni(), ...(t1(f, 'm') ? { m: t1(f, 'm', 120) } : {}) };
    if (hapus) { x.k[slug] = l.filter((y) => y.id !== id); if (l.some((y) => y.id === id)) delete x.n[id]; } else if (id) x.k[slug] = l.map((y) => (y.id === id ? kol : y)); else if (l.length < 60) l.push(kol);
    return x;
  }, 'Nilai');
  return ke(c, `/kelas/nilai?mapel=${slug}`, hapus ? 'hapus' : id ? 'simpan' : 'tambah');
});
penilaian.get('/nilai/kolom/:id', async (c) => {
  const g = c.get('g'), slug = c.req.query('mapel') ?? '', x = g.mapel.some((m) => m.slug === slug) ? (await bukuNilai(g))?.k[slug]?.find((y) => y.id === c.req.param('id')) : undefined;
  if (!x) return tidakAdaKelas(c, '/kelas/nilai');
  return tampil(c, { aktif: '/kelas/nilai', judul: 'Ubah kolom nilai', kembali: [`/kelas/nilai?mapel=${slug}`, 'Nilai'], body: html`<section class="kartu"><form method="post" action="/kelas/nilai/kolom" class="form">${formKolom(slug, x)}<div class="form-kaki"><button class="tbl">Simpan</button><button class="tbl tbl-bahaya dorong" name="aksi" value="hapus" formnovalidate data-yakin="Hapus kolom ${x.n} beserta semua nilainya?">${ik('hapus')}Hapus kolom</button></div></form></section>` });
});
penilaian.get('/nilai/unduh', async (c) => {
  const g = c.get('g'), m = g.mapel.find((x) => x.slug === c.req.query('mapel'));
  if (!m) return tidakAdaKelas(c, '/kelas/nilai');
  const kolom = kolomMapel(m.slug, await bukuNilai(g), await tugasKelas(g), await kumpulKelas(g)), kkm = kkmUntuk(g.atur, m.slug);
  return unduhXlsx(`nilai-${m.slug}-${g.k}-${g.p.id}`, [{ nama: 'Nilai', judul: `NILAI ${m.nama.toUpperCase()} ${labelKelas(g.k).toUpperCase()}, ${g.p.nama.toUpperCase()}`, kepala: ['No', 'Nama', ...kolom.map((x) => x.n), 'Nilai akhir', 'Predikat'], lebar: [5, 32, ...kolom.map(() => 14), 12, 10], baris: g.a.siswa.map((s, i) => { const a = nilaiMapel(kolom, s.id, g.atur.bobot).akhir; return [i + 1, s.nama, ...kolom.map((x) => x.nilai[s.id] ?? ''), a ?? '', predikat(a, kkm)]; }) }]);
});

/* ── leger ──────────────────────────────────────────────────────────────── */

async function dataLeger(c: G): Promise<{ baris: BarisLeger[]; rata: Record<string, number | null>; tuntas: Record<string, string> }> {
  const g = c.get('g'), baris = leger(g.a.siswa, g.semua, await kolomKelas(g), g.atur), rata: Record<string, number | null> = {}, tuntas: Record<string, string> = {};
  for (const m of g.semua) { const v = baris.map((b) => b.n[m.slug]).filter((x): x is number => typeof x === 'number'); rata[m.slug] = v.length ? Math.round(v.reduce((a, x) => a + x, 0) / v.length) : null; tuntas[m.slug] = v.length ? `${v.filter((x) => x >= kkmUntuk(g.atur, m.slug)).length}/${v.length}` : ''; }
  return { baris, rata, tuntas };
}
penilaian.get('/leger', async (c) => {
  const g = c.get('g'), d = await dataLeger(c), ada = d.baris.filter((b) => b.rata !== null), atas = [...ada].sort((a, b) => a.rank! - b.rank!).slice(0, 3), tunjuk = (v: number | null | undefined, slug: string) => html`<td class="t${typeof v === 'number' && v < kkmUntuk(g.atur, slug) ? ' kurang' : ''}">${v ?? '·'}</td>`;
  return tampil(c, {
    aktif: '/kelas/leger', judul: 'Leger', ket: 'Nilai akhir semua mata pelajaran, dihitung langsung dari buku nilai. Warna merah berarti di bawah batas tuntas.', aksi: ada.length ? html`<a class="tbl tbl-garis" href="/kelas/leger/unduh">${ik('unduh')}Excel</a><a class="tbl tbl-garis" href="/kelas/leger/unduh?jenis=csv">${ik('unduh')}CSV</a><a class="tbl tbl-garis" href="/kelas/leger/cetak" target="_blank" rel="noopener">${ik('cetak')}Cetak</a>` : undefined,
    body: ada.length ? html`<div class="ubin-baris">${atas.map((b) => html`<a class="ubin n-emas" href="/kelas/siswa/${b.m.id}"><span class="ubin-ik" aria-hidden="true">${b.rank}</span><div><b>${b.rata}</b><span>${b.m.nama}</span></div></a>`)}</div>
      <div class="gulung"><table class="tabel"><thead><tr><th class="lekat">Nama</th>${g.semua.map((m) => html`<th class="t"><a href="/kelas/nilai?mapel=${m.slug}" title="${m.nama}">${m.singkat}</a></th>`)}<th class="t">Jumlah</th><th class="t">Rata</th><th class="t">Peringkat</th></tr></thead>
      <tbody>${d.baris.map((b) => html`<tr><td class="lekat"><a href="/kelas/siswa/${b.m.id}">${b.m.nama}</a></td>${g.semua.map((m) => tunjuk(b.n[m.slug], m.slug))}<td class="t">${b.rata === null ? '·' : b.jumlah}</td><td class="t akhir">${b.rata ?? '·'}</td><td class="t">${b.rank ?? '·'}</td></tr>`)}</tbody>
      <tfoot><tr><td class="lekat">Rata-rata</td>${g.semua.map((m) => html`<td class="t">${d.rata[m.slug] ?? '·'}</td>`)}<td colspan="3"></td></tr><tr><td class="lekat">Tuntas</td>${g.semua.map((m) => html`<td class="t">${d.tuntas[m.slug] || '·'}</td>`)}<td colspan="3"></td></tr></tfoot></table></div>` : html`<div class="kartu">${kosong('leger', 'Leger masih kosong', 'Isi nilai di buku nilai atau beri ulangan daring, leger terisi sendiri.', html`<a class="tbl" href="/kelas/nilai">Buka buku nilai</a>`)}</div>`,
  });
});
penilaian.get('/leger/unduh', async (c) => {
  const g = c.get('g'), d = await dataLeger(c), kepala = ['No', 'Nama', 'NISN', ...g.semua.map((m) => m.nama), 'Jumlah', 'Rata-rata', 'Peringkat'], baris = d.baris.map((b, i) => [i + 1, b.m.nama, b.m.n, ...g.semua.map((m) => b.n[m.slug] ?? ''), b.rata === null ? '' : b.jumlah, b.rata ?? '', b.rank ?? '']);
  if (c.req.query('jenis') === 'csv') return new Response(tulisCsv(kepala, baris), { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="leger-${g.k}-${g.p.id}.csv"`, 'cache-control': 'no-store' } });
  return unduhXlsx(`leger-${g.k}-${g.p.id}`, [{ nama: 'Leger', judul: `LEGER NILAI ${labelKelas(g.k).toUpperCase()}, ${g.p.nama.toUpperCase()}`, kepala, lebar: [5, 32, 14, ...g.semua.map(() => 12), 10, 10, 10], baris }]);
});
penilaian.get('/leger/cetak', async (c) => { const g = c.get('g'), d = await dataLeger(c); return c.html(legerCetak({ ...(await kopKelas(c)), judul: labelKelas(g.k), periode: g.p.nama, mapel: g.semua, kkm: (s) => kkmUntuk(g.atur, s), ...d }), 200, { 'cache-control': 'no-store' }); });

/* ── rapor ──────────────────────────────────────────────────────────────── */

/** Semua yang tertulis di rapor satu siswa. Dipakai cetakan guru dan rapor di portal siswa. */
export function susunRapor(o: { m: Murid; k: string; p: Periode; atur: Atur; mapel: MapelKelas[]; kolom: Record<string, KolomIsi[]>; absen: Absen | null; rapor: Rapor | null; lembaga: string }): DataRapor {
  const isi = o.rapor?.s[o.m.id] ?? {}, t2 = tingkatKelas(o.k), akhirJenjang = t2 === 6 || t2 === 9, r = rekapAbsen(o.absen, o.m.id);
  const baris = o.mapel.map((m) => { const kolom = o.kolom[m.slug] ?? [], v = nilaiMapel(kolom, o.m.id, o.atur.bobot).akhir, kkm = kkmUntuk(o.atur, m.slug); return { kel: m.kel, slug: m.slug, nama: m.nama, v, kkm, p: predikat(v, kkm), d: isi.d?.[m.slug]?.trim() || deskripsiCapaian(o.m.nama, m.nama, kolom, o.m.id, v, kkm) }; });
  const jenjang = jenjangKelas(o.k) === 'mts' ? 'MTs' : 'MI';
  return {
    m: o.m, lembaga: o.lembaga, kelas: labelKelas(o.k), fase: faseKelas(o.k), semester: o.p.semester === 'ganjil' ? '1 (Ganjil)' : '2 (Genap)', tahun: o.p.tahun, baris, kelompok: NAMA_KELOMPOK,
    koku: isi.koku?.trim() || o.rapor?.koku?.trim() || '', ekskul: (isi.ekskul ?? []).filter((x) => x.n), prestasi: (isi.prestasi ?? []).filter((x) => x.n), hadir: r, catatan: isi.catatan?.trim() ?? '', tb: isi.tb ?? '', bb: isi.bb ?? '',
    keputusan: o.p.semester === 'genap' && isi.naik ? (isi.naik === 'naik' ? (akhirJenjang ? `Lulus dari ${o.lembaga}` : `Naik ke kelas ${t2 + 1} ${jenjang}`) : `Tinggal di kelas ${t2} ${jenjang}`) : '',
    tgl: tanggal(o.rapor?.tgl || hariIni()),
  };
}
const raporKelas = async (c: G) => { const g = c.get('g'), [kolom, absen, rapor] = await Promise.all([kolomKelas(g), g.store.get<Absen>(kAbsen(g.k, g.p.id)), g.store.get<Rapor>(kRapor(g.k, g.p.id))]); return { kolom, absen, rapor, susun: (m: Murid) => susunRapor({ m, k: g.k, p: g.p, atur: g.atur, mapel: g.semua, kolom, absen, rapor, lembaga: g.unit?.nama ?? 'Al-Huda Yapida' }) }; };
/** Yang masih kurang sebelum rapor siswa itu pantas dibagikan. */
const kurangRapor = (d: DataRapor, genap: boolean): string[] => [
  ...(d.baris.some((b) => b.v === null) ? [`${d.baris.filter((b) => b.v === null).length} mata pelajaran tanpa nilai`] : []), ...(d.catatan ? [] : ['catatan wali kelas']), ...(genap && !d.keputusan ? ['keputusan kenaikan'] : []),
];
penilaian.get('/rapor', async (c) => {
  const g = c.get('g'), r = await raporKelas(c), genap = g.p.semester === 'genap', baris = g.a.siswa.map((m) => ({ m, kurang: kurangRapor(r.susun(m), genap) })), siap = baris.filter((b) => !b.kurang.length).length;
  return tampil(c, {
    aktif: '/kelas/rapor', judul: 'Rapor', ket: `${g.p.nama}. Nilai, capaian, dan kehadiran terisi sendiri. Anda melengkapi catatan, lalu mencetak.`, aksi: g.a.siswa.length ? html`<a class="tbl" href="/kelas/rapor/cetak" target="_blank" rel="noopener">${ik('cetak')}Cetak semua</a>` : undefined,
    body: g.a.siswa.length ? html`<div class="kisi"><div class="l-8">${kartu('Kelengkapan', html`${maju(siap, baris.length)}<p style="margin:.5rem 0 0;color:var(--redup)">${siap} dari ${baris.length} rapor lengkap.</p>
      <ul class="daftar" style="margin-top:.6rem">${baris.map((b) => html`<li><div class="baris">${foto(b.m.nama, b.m.jk)}<span class="baris-isi"><a href="/kelas/rapor/${b.m.id}" style="text-decoration:none"><b>${b.m.nama}</b></a><small>${b.kurang.length ? `Belum: ${b.kurang.join(', ')}` : 'Siap dicetak'}</small></span>${b.kurang.length ? cap('Belum', 'jingga') : cap('Lengkap', 'hijau')}<a class="tbl tbl-garis tbl-kecil" href="/kelas/rapor/cetak?siswa=${b.m.id}" target="_blank" rel="noopener" aria-label="Cetak rapor ${b.m.nama}">${ik('cetak')}</a></div></li>`)}</ul>`)}</div>
      <div class="l-4b"><section class="kartu"><h2>Untuk semua rapor</h2><form method="post" action="/kelas/rapor" class="form">${medan('Tanggal rapor', html`<input type="date" name="tgl" value="${r.rapor?.tgl ?? ''}">`, 'Kosongkan untuk memakai tanggal cetak.')}${medan('Kokurikuler', html`<textarea name="koku" maxlength="700" placeholder="Siswa mengikuti kegiatan bertema …">${r.rapor?.koku ?? ''}</textarea>`, 'Berlaku untuk semua siswa. Bisa diganti di rapor tiap siswa.')}
        <label class="centang"><input type="checkbox" name="tayang" value="1"${r.rapor?.tayang ? raw(' checked') : ''}><span>Bagikan ke portal siswa<small>Siswa bisa membuka dan mencetak rapornya sendiri.</small></span></label><button class="tbl">Simpan</button></form></section>
        ${g.atur.wali && g.atur.kepala ? '' : html`<p class="kabar kabar-info" style="margin-top:1.1rem">${ik('awas')}<span>Nama penanda tangan belum diisi. <a href="/kelas/pengaturan">Lengkapi di pengaturan</a>.</span></p>`}</div></div>` : html`<div class="kartu">${kosong('siswa', 'Belum ada siswa', 'Isi data siswa dulu.')}</div>`,
  });
});
penilaian.post('/rapor', async (c) => {
  const g = c.get('g'), f = await isian(c), tgl = t1(f, 'tgl', 10);
  await g.store.cas<Rapor>(kRapor(g.k, g.p.id), (d) => ({ ...(d ?? { s: {} }), koku: t(f, 'koku', 700), tgl: TGL.test(tgl) ? tgl : undefined, tayang: f.tayang === '1' }), 'Rapor');
  return ke(c, '/kelas/rapor', 'rapor');
});
penilaian.get('/rapor/cetak', async (c) => {
  const g = c.get('g'), id = c.req.query('siswa') ?? '', r = await raporKelas(c), l = id ? g.a.siswa.filter((m) => m.id === id) : g.a.siswa;
  return l.length ? c.html(raporCetak(l.map(r.susun), await kopKelas(c), id ? `/kelas/rapor/${id}` : '/kelas/rapor'), 200, { 'cache-control': 'no-store' }) : tidakAdaKelas(c, '/kelas/rapor');
});
const EKSKUL = ['Sangat baik', 'Baik', 'Cukup baik', 'Kurang'];
penilaian.get('/rapor/:mid', async (c) => {
  const g = c.get('g'), m = cariMurid(g, c.req.param('mid'));
  if (!m) return tidakAdaKelas(c, '/kelas/rapor');
  const r = await raporKelas(c), d = r.susun(m), isi: IsiRapor = r.rapor?.s[m.id] ?? {}, i = g.a.siswa.indexOf(m), lalu = g.a.siswa[i - 1], depan = g.a.siswa[i + 1], ada = d.baris.filter((b) => b.v !== null), rataan = ada.length ? Math.round(ada.reduce((a, b) => a + b.v!, 0) / ada.length) : null;
  const saran = saranCatatan(m.nama, rataan, d.hadir, ada.filter((b) => b.v! < b.kkm).length, g.atur.kkm), eks = [...(isi.ekskul ?? []), ...Array.from({ length: 3 }, () => ({ n: '', p: '', k: '' }))].slice(0, 4), pres = [...(isi.prestasi ?? []), { n: '', k: '' }, { n: '', k: '' }].slice(0, 4), namaEks = [...new Set([...g.atur.ekskul, ...eks.map((x) => x.n)])].filter(Boolean);
  return tampil(c, {
    aktif: '/kelas/rapor', judul: m.nama, kembali: ['/kelas/rapor', 'Rapor'], ket: `Rata-rata ${rataan ?? 'belum ada'}. Sakit ${d.hadir.S}, izin ${d.hadir.I}, alpa ${d.hadir.A}.`,
    aksi: html`${lalu ? html`<a class="tbl tbl-garis" href="/kelas/rapor/${lalu.id}" aria-label="Siswa sebelumnya, ${lalu.nama}">${ik('panah')}</a>` : ''}${depan ? html`<a class="tbl tbl-garis" href="/kelas/rapor/${depan.id}" aria-label="Siswa berikutnya, ${depan.nama}"><span style="transform:scaleX(-1);display:grid">${ik('panah')}</span></a>` : ''}<a class="tbl tbl-garis" href="/kelas/rapor/cetak?siswa=${m.id}" target="_blank" rel="noopener">${ik('cetak')}Cetak</a>`,
    body: html`<form method="post" action="/kelas/rapor/${m.id}" class="form">
      ${kartu('Catatan wali kelas', html`<div class="form">${medan('Catatan', html`<textarea name="catatan" maxlength="500" rows="3" data-saran="${saran}">${isi.catatan ?? ''}</textarea>`)}${saran ? html`<div class="saran"><p style="margin:0;color:var(--redup)">Saran: ${saran}</p><button type="button" class="tbl tbl-garis tbl-kecil" data-pakai-saran hidden>Pakai saran</button></div>` : ''}
        ${g.p.semester === 'genap' ? medan('Keputusan akhir tahun', pilih('naik', [['', 'Belum diputuskan'], ['naik', tingkatKelas(g.k) === 6 || tingkatKelas(g.k) === 9 ? 'Lulus' : `Naik ke kelas ${tingkatKelas(g.k) + 1}`], ['tinggal', `Tinggal di kelas ${tingkatKelas(g.k)}`]], isi.naik)) : ''}</div>`)}
      ${kartu('Capaian kompetensi', html`<p style="color:var(--redup)">Kalimat abu-abu ditulis otomatis dari lingkup materi di buku nilai. Ketik untuk menggantinya.</p><div class="form">${d.baris.map((b) => medan(`${b.nama}, nilai ${b.v ?? 'belum ada'}`, html`<textarea name="d.${b.slug}" maxlength="300" rows="2" placeholder="${b.d}">${isi.d?.[b.slug] ?? ''}</textarea>`))}</div>`)}
      <div class="kisi"><div class="l-6">${kartu('Ekstrakurikuler', html`<div class="form">${eks.map((x, n) => html`<div class="form-dua">${medan(`Kegiatan ${n + 1}`, pilih(`en${n}`, [['', 'Tidak ada'], ...namaEks.map((y) => [y, y] as [string, string])], x.n))}${medan('Predikat', pilih(`ep${n}`, [['', 'Pilih'], ...EKSKUL.map((y) => [y, y] as [string, string])], x.p))}</div>${x.n || n === 0 ? medan('Keterangan', html`<input name="ek${n}" value="${x.k}" maxlength="140">`) : html`<input type="hidden" name="ek${n}" value="${x.k}">`}`)}</div>`)}</div>
      <div class="l-6">${kartu('Prestasi', html`<div class="form">${pres.map((x, n) => html`<div class="form-dua">${medan(`Prestasi ${n + 1}`, html`<input name="pn${n}" value="${x.n}" maxlength="80">`)}${medan('Keterangan', html`<input name="pk${n}" value="${x.k}" maxlength="120">`)}</div>`)}</div>`)}
      ${kartu('Kokurikuler dan badan', html`<div class="form">${medan('Kokurikuler siswa ini', html`<textarea name="koku" maxlength="700" placeholder="${r.rapor?.koku || 'Mengikuti isian untuk semua rapor'}">${isi.koku ?? ''}</textarea>`)}<div class="form-dua">${medan('Tinggi badan (cm)', html`<input name="tb" value="${isi.tb ?? ''}" inputmode="numeric" maxlength="5">`)}${medan('Berat badan (kg)', html`<input name="bb" value="${isi.bb ?? ''}" inputmode="numeric" maxlength="5">`)}</div></div>`)}</div></div>
      <div class="lekat-bawah"><button class="tbl tbl-garis">Simpan</button>${depan ? html`<button class="tbl dorong" name="lanjut" value="${depan.id}">Simpan, lanjut ke ${depan.nama.split(/\s+/)[0]}</button>` : ''}</div></form>`,
  });
});
penilaian.post('/rapor/:mid', async (c) => {
  const g = c.get('g'), m = cariMurid(g, c.req.param('mid')), f = await isian(c);
  if (!m) return tidakAdaKelas(c, '/kelas/rapor');
  const d = Object.fromEntries(g.semua.map((x) => [x.slug, t1(f, `d.${x.slug}`, 300)] as const).filter(([, v]) => v)), empat = [0, 1, 2, 3];
  const isi: IsiRapor = {
    ...(Object.keys(d).length ? { d } : {}), koku: t(f, 'koku', 700), catatan: t1(f, 'catatan', 500), naik: (['naik', 'tinggal'].includes(t1(f, 'naik')) ? t1(f, 'naik') : '') as IsiRapor['naik'], tb: t1(f, 'tb', 5), bb: t1(f, 'bb', 5),
    ekskul: empat.map((n) => ({ n: t1(f, `en${n}`, 60), p: t1(f, `ep${n}`, 20), k: t1(f, `ek${n}`, 140) })).filter((x) => x.n), prestasi: empat.map((n) => ({ n: t1(f, `pn${n}`, 80), k: t1(f, `pk${n}`, 120) })).filter((x) => x.n),
  };
  await g.store.cas<Rapor>(kRapor(g.k, g.p.id), (x) => { const r = x ?? { s: {} }; r.s[m.id] = isi; return r; }, 'Rapor');
  const lanjut = cariMurid(g, t1(f, 'lanjut', 40));
  return ke(c, `/kelas/rapor/${lanjut?.id ?? m.id}`, 'rapor');
});
