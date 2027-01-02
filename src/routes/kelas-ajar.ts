/** Pembelajaran di aplikasi kelas: materi, tugas dan ujian, bank soal kelas (/kelas/materi, /kelas/tugas, /kelas/soal). */
import { Hono } from 'hono';
import { html, raw, type Raw } from '../lib/html.ts';
import { renderMarkdown, safeUrl } from '../lib/markdown.ts';
import { jamWib, ringkas, tanggal, polos } from '../lib/text.ts';
import {
  ambilPaket, daftarPaketLembaga, hapusPaketLembaga, ID_PAKET, indeksBawaan, jumlahButir, NAMA_SEMESTER, nilaiPaket, simpanPaketLembaga, SINGKAT_JENIS, slugKurikulum, teksPaket, uraiSoal,
  type IndeksPaket, type JenisUjian, type Paket, type Semester,
} from '../data/soal.ts';
import {
  ambilLarik, jenjangKelas, keadaanTugas, kBaca, kIsiMateri, kkmUntuk, kKumpul, kMateri, kTugas, lewatWaktu, metaKumpul, NAMA_NILAI, predikat, tingkatKelas, tutupPercobaan, ubahLarik, unitKelas,
  type Berkas, type JenisNilai, type Kumpul, type Materi, type Tugas,
} from '../data/ruang-kelas.ts';
import { cap, ik, kartu, kosong, medan, pilih, ubin } from '../pages/aplikasi-kelas.ts';
import { BerkasSalah, berkasDari, bulat, cariMurid, isian, keLokal, keMs, kirimBerkas, kumpulKelas, nomorBaru, simpanBerkas, sudahBaca, t, t1, tampil, tidakAdaKelas, tugasKelas, umum, type EnvGuru, type G, type Isian, type RuangGuru } from './kelas-ruang.ts';

export const ajar = new Hono<EnvGuru>();
const namaMapel = (g: RuangGuru, slug: string) => g.semua.find((m) => m.slug === slug)?.nama ?? slug;
const boleh = (g: RuangGuru, slug: string) => g.mapel.some((m) => m.slug === slug);
const ke = (c: G, jalur: string, ok = 'simpan') => c.redirect(`${jalur}?ok=${ok}`, 303);
const pilihMapel = (g: RuangGuru, kini?: string) => pilih('mapel', g.mapel.map((m) => [m.slug, m.nama]), kini, 'required');
const tanpaMapel = (g: RuangGuru): Raw | null => (g.mapel.length ? null : html`<div class="kartu">${kosong('guru', 'Belum ada mata pelajaran', 'Minta wali kelas memilihkan mata pelajaran untuk Anda.')}</div>`);

ajar.get('/berkas/m/:f', (c) => kirimBerkas(umum(c), c.get('g').k, 'm', c.req.param('f')));
ajar.get('/berkas/s/:mid/:f', (c) => (cariMurid(c.get('g'), c.req.param('mid')) ? kirimBerkas(umum(c), c.get('g').k, `s/${c.req.param('mid')}`, c.req.param('f')) : c.text('Berkas tidak ditemukan.', 404)));

/* ── materi ─────────────────────────────────────────────────────────────── */

ajar.get('/materi', async (c) => {
  const g = c.get('g'), q = c.req.query('mapel') ?? '', semua = (await ambilLarik<Materi>(g.store, kMateri(g.k))).filter((x) => boleh(g, x.mapel)), l = semua.filter((x) => !q || x.mapel === q), ada = g.mapel.filter((m) => semua.some((x) => x.mapel === m.slug));
  return tampil(c, {
    aktif: '/kelas/materi', judul: 'Materi', semester: false, ket: 'Ringkasan pelajaran, tautan video, dan berkas PDF untuk siswa kelas ini.', aksi: g.mapel.length ? html`<a class="tbl" href="/kelas/materi/baru">${ik('tambah')}Tulis materi</a>` : undefined,
    body: tanpaMapel(g) ?? html`${ada.length > 1 ? html`<nav class="tab"><a href="/kelas/materi"${q ? '' : raw(' aria-current="page"')}>Semua</a>${ada.map((m) => html`<a href="?mapel=${m.slug}"${q === m.slug ? raw(' aria-current="page"') : ''}>${m.nama}</a>`)}</nav>` : ''}
    <section class="kartu">${l.length ? html`<ul class="daftar">${l.map((x) => html`<li><a class="baris" href="/kelas/materi/${x.id}"><span class="emoji" aria-hidden="true">${g.semua.find((m) => m.slug === x.mapel)?.ikon ?? '📘'}</span><span class="baris-isi"><b>${x.judul}</b><small>${namaMapel(g, x.mapel)}, ${tanggal(x.at)}${x.berkas ? ', ada lampiran' : ''}</small></span>${x.st === 'draf' ? cap('Draf') : cap('Tampil', 'hijau')}</a></li>`)}</ul>` : kosong('materi', 'Belum ada materi', 'Tulis ringkasan pelajaran, atau lampirkan PDF yang sudah Anda punya.')}</section>`,
  });
});
const formMateri = (g: RuangGuru, x?: Materi, isi = ''): Raw => html`<div class="form-dua">${medan('Judul', html`<input name="judul" value="${x?.judul ?? ''}" maxlength="120" required>`)}${medan('Mata pelajaran', pilihMapel(g, x?.mapel))}</div>
  ${medan('Isi materi', html`<textarea name="isi" rows="14" maxlength="40000" data-penyunting>${isi}</textarea>`, 'Baris berawalan ## menjadi judul bagian, - menjadi daftar, **kata** menjadi tebal. Baris berbahasa Arab otomatis ditulis dari kanan.')}
  <div class="form-dua">${medan('Tautan video atau bacaan', html`<input type="url" name="taut" value="${x?.taut ?? ''}" maxlength="300" placeholder="https://">`, 'Boleh kosong.')}${medan('Lampiran (PDF atau foto)', html`<input type="file" name="berkas" accept="application/pdf,image/*">`, x?.berkas ? `Sekarang: ${x.berkas.n}. Pilih berkas lain untuk mengganti.` : 'Paling besar 8 MB.')}</div>
  ${x?.berkas ? html`<label class="centang"><input type="checkbox" name="lepas" value="1"><span>Lepas lampiran yang sekarang</span></label>` : ''}`;
async function halFormMateri(c: G, x?: Materi, isi = '', galat = '') {
  const g = c.get('g');
  return tampil(c, { aktif: '/kelas/materi', judul: x ? 'Ubah materi' : 'Tulis materi', semester: false, kembali: [x ? `/kelas/materi/${x.id}` : '/kelas/materi', x ? x.judul : 'Materi'], galat, body: tanpaMapel(g) ?? html`<section class="kartu"><form method="post" action="/kelas/materi" enctype="multipart/form-data" class="form">${x ? html`<input type="hidden" name="id" value="${x.id}">` : ''}${formMateri(g, x, isi)}<div class="form-kaki"><button class="tbl" name="st" value="tayang">Tampilkan kepada siswa</button><button class="tbl tbl-garis" name="st" value="draf">Simpan sebagai draf</button></div></form></section>` }, galat ? 400 : 200);
}
ajar.get('/materi/baru', (c) => halFormMateri(c));
ajar.post('/materi', async (c) => {
  const g = c.get('g'), f = await isian(c), l = await ambilLarik<Materi>(g.store, kMateri(g.k)), lama = l.find((x) => x.id === t1(f, 'id', 40)), isi = t(f, 'isi', 40_000), mapel = t1(f, 'mapel', 60), judul = t1(f, 'judul', 120), file = berkasDari(f, 'berkas')[0];
  if (t1(f, 'id') && (!lama || !boleh(g, lama.mapel))) return tidakAdaKelas(c, '/kelas/materi');
  let berkas: Berkas | undefined = f.lepas === '1' ? undefined : lama?.berkas;
  const dasar: Materi = { id: lama?.id ?? nomorBaru('mt'), mapel, judul, ring: ringkas(polos(isi), 140), at: lama?.at ?? Date.now(), st: f.st === 'tayang' ? 'tayang' : 'draf', oleh: lama?.oleh ?? g.nama, p: lama?.p ?? g.p.id, ...(safeUrl(t1(f, 'taut', 300)) && /^https?:/.test(t1(f, 'taut', 300)) ? { taut: t1(f, 'taut', 300) } : {}) };
  if (!judul || !boleh(g, mapel)) return halFormMateri(c, lama, isi, 'Judul dan mata pelajaran wajib diisi.');
  try { if (file) berkas = await simpanBerkas(g.store, g.k, 'm', file); } catch (e) { if (e instanceof BerkasSalah) return halFormMateri(c, lama, isi, e.message); throw e; }
  if (!isi && !berkas && !dasar.taut) return halFormMateri(c, lama, isi, 'Isi materinya, atau sertakan tautan maupun lampiran.');
  await g.store.put(kIsiMateri(g.k, dasar.id), { isi, html: renderMarkdown(isi) });
  await ubahLarik<Materi>(g.store, kMateri(g.k), (x) => [{ ...dasar, ...(berkas ? { berkas } : {}) }, ...x.filter((y) => y.id !== dasar.id)].sort((a, b) => b.at - a.at).slice(0, 800), 'Materi');
  if (lama?.berkas && lama.berkas.f !== berkas?.f) await g.store.del(`kelas/${g.k}/berkas/m/${lama.berkas.f}`);
  return ke(c, `/kelas/materi/${dasar.id}`, dasar.st === 'tayang' ? 'tayang' : 'simpan');
});
const ambilMateri = async (c: G) => { const g = c.get('g'), x = (await ambilLarik<Materi>(g.store, kMateri(g.k))).find((y) => y.id === c.req.param('id')); return x && boleh(g, x.mapel) ? x : null; };
ajar.get('/materi/:id', async (c) => {
  const g = c.get('g'), x = await ambilMateri(c);
  if (!x) return tidakAdaKelas(c, '/kelas/materi');
  const [isi, baca] = await Promise.all([g.store.get<{ html: string }>(kIsiMateri(g.k, x.id)), sudahBaca(g.store, g.k, x.id)]), belum = g.a.siswa.filter((m) => !baca.has(m.id));
  return tampil(c, {
    aktif: '/kelas/materi', judul: x.judul, semester: false, kembali: ['/kelas/materi', 'Materi'], ket: `${namaMapel(g, x.mapel)}, ditulis ${x.oleh}, ${tanggal(x.at)}`, aksi: html`<a class="tbl" href="/kelas/materi/${x.id}/ubah">${ik('ubah')}Ubah</a>`,
    body: html`<div class="kisi"><div class="l-8">${isiMateri(x, isi?.html ?? '', '/kelas/berkas/m/')}</div><div class="l-4b">${x.st === 'draf' ? html`<p class="kabar kabar-info">${ik('awas')}<span>Masih draf. Siswa belum melihatnya.</span></p>` : kartu('Sudah dibaca', html`<p class="angka"><b style="font:600 1.5rem var(--f-judul)">${g.a.siswa.length - belum.length}</b> dari ${g.a.siswa.length} siswa</p>${belum.length ? html`<p style="color:var(--redup)">Belum membuka: ${belum.map((m) => m.nama).join(', ')}.</p>` : ''}`)}
      <form method="post" action="/kelas/materi/${x.id}/hapus" style="margin-top:1.1rem"><button class="tbl tbl-bahaya" data-yakin="Hapus materi ini beserta lampirannya?">${ik('hapus')}Hapus materi</button></form></div></div>`,
  });
});
export const isiMateri = (x: Materi, isi: string, berkas: string): Raw => html`<article class="kartu">${isi ? html`<div class="bacaan">${raw(isi)}</div>` : ''}${x.taut ? html`<p style="margin-top:1rem"><a class="tbl tbl-garis" href="${x.taut}" target="_blank" rel="noopener nofollow">Buka tautan di tab baru</a></p>` : ''}
  ${x.berkas ? (x.berkas.t.startsWith('image/') ? html`<p style="margin-top:1rem"><img src="${berkas}${x.berkas.f}" alt="${x.berkas.n}" loading="lazy" style="border-radius:14px"></p>` : html`<p style="margin-top:1rem"><a class="tbl tbl-garis" href="${berkas}${x.berkas.f}" target="_blank" rel="noopener">${ik('unduh')}${x.berkas.n}</a></p>`) : ''}</article>`;
ajar.get('/materi/:id/ubah', async (c) => { const g = c.get('g'), x = await ambilMateri(c); return x ? halFormMateri(c, x, (await g.store.get<{ isi: string }>(kIsiMateri(g.k, x.id)))?.isi ?? '') : tidakAdaKelas(c, '/kelas/materi'); });
ajar.post('/materi/:id/hapus', async (c) => {
  const g = c.get('g'), x = await ambilMateri(c);
  if (!x) return tidakAdaKelas(c, '/kelas/materi');
  await ubahLarik<Materi>(g.store, kMateri(g.k), (l) => l.filter((y) => y.id !== x.id), 'Materi');
  const baca = (await g.store.list(kBaca(g.k, x.id), { limit: 1000 })).items.map((y) => y.key);
  await g.store.del([kIsiMateri(g.k, x.id), ...(x.berkas ? [`kelas/${g.k}/berkas/m/${x.berkas.f}`] : []), ...baca]);
  return ke(c, '/kelas/materi', 'hapus');
});

/* ── bank soal kelas ────────────────────────────────────────────────────── */

/** Paket yang boleh dibuka guru ini: bawaan kelasnya (latihan, PTS, PAS) dan paket buatan guru madrasah untuk kelas ini. */
export async function paketKelas(c: G): Promise<IndeksPaket[]> {
  const g = c.get('g'), j = jenjangKelas(g.k), t2 = tingkatKelas(g.k), [bawaan, milik] = await Promise.all([indeksBawaan(c.env), daftarPaketLembaga(g.store, [unitKelas(g.k)])]);
  return [...milik, ...bawaan].filter((p) => p.jenjang === j && p.kelas === t2 && boleh(g, slugKurikulum(p.mapel)));
}
async function muatPaket(c: G, id = c.req.param('id') ?? ''): Promise<Paket | null> {
  const g = c.get('g'), p = ID_PAKET.test(id) ? await ambilPaket(c.env, g.store, id) : null;
  return p && p.jenjang === jenjangKelas(g.k) && p.kelas === tingkatKelas(g.k) && (!p.unit || p.unit === unitKelas(g.k)) && boleh(g, slugKurikulum(p.mapel)) ? p : null;
}
ajar.get('/soal', async (c) => {
  const g = c.get('g'), q = c.req.query('mapel') ?? '', jenis = c.req.query('jenis') ?? '', semua = await paketKelas(c);
  const l = semua.filter((p) => (!q || slugKurikulum(p.mapel) === q) && (!jenis || (jenis === 'buatan' ? Boolean(p.unit) : p.jenis === jenis))), ada = g.mapel.filter((m) => semua.some((p) => slugKurikulum(p.mapel) === m.slug));
  const tautan = (m: string, j: string) => `/kelas/soal${m || j ? `?${[m && `mapel=${m}`, j && `jenis=${j}`].filter(Boolean).join('&')}` : ''}`;
  return tampil(c, {
    aktif: '/kelas/soal', judul: 'Bank soal', semester: false, ket: `${semua.reduce((a, p) => a + p.jumlah, 0).toLocaleString('id-ID')} soal dalam ${semua.length} paket, khusus kelas ini. Soal PTS dan PAS hanya terlihat guru.`, aksi: g.mapel.length ? html`<a class="tbl" href="/kelas/soal/baru">${ik('tambah')}Buat soal</a>` : undefined,
    body: tanpaMapel(g) ?? html`<nav class="tab">${[['', 'Semua'], ['buatan', 'Buatan guru'], ['latihan', 'Latihan'], ['pts', 'PTS'], ['pas', 'PAS']].map(([j, n]) => html`<a href="${tautan(q, j!)}"${jenis === j ? raw(' aria-current="page"') : ''}>${n}</a>`)}</nav>
    <form class="saring" method="get" action="/kelas/soal">${jenis ? html`<input type="hidden" name="jenis" value="${jenis}">` : ''}<label style="flex:0 1 280px"><span class="sr">Mata pelajaran</span>${pilih('mapel', [['', 'Semua mata pelajaran'], ...ada.map((m) => [m.slug, m.nama] as [string, string])], q, 'data-kirim-langsung')}</label><noscript><button class="tbl tbl-kecil">Saring</button></noscript></form>
    ${!q && ada.length > 1 && jenis !== 'buatan' ? html`<div class="rak-mapel">${ada.map((m) => { const x = l.filter((p) => slugKurikulum(p.mapel) === m.slug); return x.length ? html`<a class="mapel" href="${tautan(m.slug, jenis)}"><span class="emoji" aria-hidden="true">${m.ikon}</span><b>${m.nama}</b><small>${x.length} paket, ${x.reduce((a, p) => a + p.jumlah, 0)} soal</small></a>` : ''; })}</div>` : html`<section class="kartu">${l.length ? html`<ul class="daftar">${l.map((p) => html`<li><div class="baris"><span class="baris-isi"><a href="/kelas/soal/${p.id}" style="text-decoration:none"><b>${p.judul}</b></a><small>${p.mapel}, semester ${NAMA_SEMESTER[p.semester]}, ${p.jumlah} soal</small></span>${p.unit ? cap('Buatan guru', 'emas') : cap(SINGKAT_JENIS[p.jenis], p.jenis === 'latihan' ? 'hijau' : 'biru')}<a class="tbl tbl-garis tbl-kecil" href="/kelas/tugas/baru?paket=${p.id}">Jadikan tugas</a></div></li>`)}</ul>` : kosong('soal', 'Tidak ada paket', 'Ganti saringannya, atau buat soal sendiri.')}</section>`}`,
  });
});

interface Susunan { pg?: { t: string; o: string[]; k: number; b?: string }[]; isian?: { t: string; k: string; b?: string }[]; uraian?: { t: string; k: string }[]; jodoh?: { t: string; k: string }[] }
/** Isi penyusun soal di peramban → paket; pesan galat memakai nomor soal di layar. */
export function paketDariSusunan(x: Susunan): { paket: Pick<Paket, 'pg' | 'jodoh' | 'isian' | 'uraian'> | null; galat: string[] } {
  const galat: string[] = [], s = (v: unknown, n = 1500) => String(v ?? '').replace(/\r\n?/g, '\n').trim().slice(0, n);
  const pg = (x.pg ?? []).slice(0, 60).flatMap((q, i) => {
    const o = (q.o ?? []).map((y) => s(y, 400)), isi = o.filter(Boolean), k = isi.indexOf(o[q.k] ?? '\u0000');
    if (!s(q.t)) galat.push(`Pilihan ganda nomor ${i + 1}: pertanyaannya kosong.`); else if (isi.length < 2) galat.push(`Pilihan ganda nomor ${i + 1}: isi paling sedikit dua pilihan.`); else if (k < 0) galat.push(`Pilihan ganda nomor ${i + 1}: tandai jawaban yang benar.`);
    return [{ t: s(q.t), o: isi.slice(0, 5), k, ...(s(q.b) ? { b: s(q.b) } : {}) }];
  });
  const isian2 = (x.isian ?? []).slice(0, 60).map((q, i) => { const k = s(q.k, 400).split('|').map((y) => y.trim()).filter(Boolean); if (!s(q.t) || !k.length) galat.push(`Isian nomor ${i + 1}: isi pertanyaan dan jawabannya.`); return { t: s(q.t), k, ...(s(q.b) ? { b: s(q.b) } : {}) }; });
  const uraian = (x.uraian ?? []).slice(0, 30).map((q, i) => { if (!s(q.t) || !s(q.k)) galat.push(`Uraian nomor ${i + 1}: isi pertanyaan dan pedoman jawabannya.`); return { t: s(q.t), k: s(q.k) }; });
  const pasang = (x.jodoh ?? []).slice(0, 20).map((q, i) => { if (!s(q.t) || !s(q.k, 200)) galat.push(`Menjodohkan nomor ${i + 1}: isi kedua sisinya.`); return { t: s(q.t), k: s(q.k, 200) }; });
  // Urutan abjad supaya letak jawaban tidak memberi petunjuk pasangannya.
  const kanan = [...new Set(pasang.map((y) => y.k))].sort((a, b) => a.localeCompare(b, 'id'));
  if (!pg.length && !isian2.length && !uraian.length && !pasang.length) galat.push('Belum ada soal. Tambahkan paling sedikit satu.');
  return { paket: galat.length ? null : { pg, isian: isian2, uraian, jodoh: { kiri: pasang.map((y) => ({ t: y.t, k: kanan.indexOf(y.k) })), kanan } }, galat };
}
const susunanDari = (p: Paket | null): Susunan => ({ pg: p?.pg ?? [], isian: (p?.isian ?? []).map((x) => ({ ...x, k: x.k.join(' | ') })), uraian: p?.uraian ?? [], jodoh: (p?.jodoh.kiri ?? []).map((x) => ({ t: x.t, k: p!.jodoh.kanan[x.k] ?? '' })) });
const tanpaKepala = (teks: string) => teks.split('\n').filter((l) => !/^@\w+\s/.test(l)).join('\n').trim();

async function halFormSoal(c: G, o: { p?: Paket | null; id?: string; judul?: string; mapel?: string; semester?: string; jenis?: string; tampil?: boolean; susunan?: Susunan; teks?: string; galat?: string[]; mode?: string }) {
  const g = c.get('g'), p = o.p ?? null, mapel = o.mapel ?? (p ? slugKurikulum(p.mapel) : undefined), sus = o.susunan ?? susunanDari(p);
  return tampil(c, {
    aktif: '/kelas/soal', judul: o.id ? 'Ubah soal' : 'Buat soal', semester: false, kembali: ['/kelas/soal', 'Bank soal'], galat: o.galat?.slice(0, 4).join(' '),
    body: tanpaMapel(g) ?? html`<form method="post" action="/kelas/soal" class="form" data-susun-soal>${o.id ? html`<input type="hidden" name="id" value="${o.id}">` : ''}<section class="kartu"><div class="form-dua">${medan('Judul paket', html`<input name="judul" value="${o.judul ?? p?.judul ?? ''}" maxlength="120" required placeholder="Ulangan harian Bab 3">`)}${medan('Mata pelajaran', pilihMapel(g, mapel))}
      ${medan('Semester', pilih('semester', [['ganjil', 'Ganjil'], ['genap', 'Genap']], o.semester ?? p?.semester ?? g.p.semester))}${medan('Jenis', pilih('jenis', [['latihan', 'Latihan atau ulangan'], ['pts', 'PTS'], ['pas', 'PAS']], o.jenis ?? p?.jenis ?? 'latihan'))}</div>
      <label class="centang" style="margin-top:.95rem"><input type="checkbox" name="tampil" value="1"${(o.tampil ?? p?.status === 'tayang') ? raw(' checked') : ''}><span>Tampilkan di menu Latihan soal siswa<small>Biarkan kosong untuk ulangan dan ujian, supaya soalnya tidak terlihat sebelum waktunya.</small></span></label></section>
      <div data-susun hidden><script type="application/json">${raw(JSON.stringify(sus).replace(/</g, '\\u003c'))}</script><div class="susun" data-susun-daftar></div>
        <div class="form-kaki" style="margin-top:.9rem"><button type="button" class="tbl tbl-garis" data-tambah="pg">${ik('tambah')}Pilihan ganda</button><button type="button" class="tbl tbl-garis" data-tambah="isian">${ik('tambah')}Isian</button><button type="button" class="tbl tbl-garis" data-tambah="jodoh">${ik('tambah')}Menjodohkan</button><button type="button" class="tbl tbl-garis" data-tambah="uraian">${ik('tambah')}Uraian</button></div></div>
      <input type="hidden" name="susunan" value=""><input type="hidden" name="mode" value="${o.mode ?? 'teks'}">
      <details class="lipat" data-susun-teks${o.mode === 'teks' || !o.mode ? raw(' open') : ''}><summary>Tempel dari Word</summary><div>${medan('Naskah soal', html`<textarea name="teks" rows="14" maxlength="60000" spellcheck="false">${o.teks ?? ''}</textarea>`, 'Awali tiap bagian dengan [PILIHAN GANDA], [ISIAN], [MENJODOHKAN], atau [URAIAN]. Jawaban benar diberi tanda * di depan hurufnya, misalnya *b. Ramadan. Isian ditulis: soal = jawaban. Uraian: baris berikutnya diawali = lalu pedoman jawaban.')}</div></details>
      <div class="lekat-bawah"><span data-susun-hitung></span><button class="tbl dorong">Simpan paket soal</button></div></form>`,
  }, o.galat?.length ? 400 : 200);
}
ajar.get('/soal/baru', async (c) => { const salin = await muatPaket(c, c.req.query('salin') ?? ''); return halFormSoal(c, { p: salin, ...(salin ? { judul: `${salin.judul} (salinan)`, tampil: false } : {}), mapel: c.req.query('mapel') ?? (salin ? slugKurikulum(salin.mapel) : undefined) }); });
ajar.post('/soal', async (c) => {
  const g = c.get('g'), f = await isian(c), id = t1(f, 'id', 40), lama = id ? await muatPaket(c, id) : null, mapel = t1(f, 'mapel', 60), judul = t1(f, 'judul', 120), semester: Semester = t1(f, 'semester') === 'genap' ? 'genap' : 'ganjil', jenis = (['pts', 'pas'].includes(t1(f, 'jenis')) ? t1(f, 'jenis') : 'latihan') as JenisUjian, teks = t(f, 'teks', 60_000), mode = t1(f, 'mode');
  if (id && !lama?.unit) return tidakAdaKelas(c, '/kelas/soal');
  let sus: Susunan | undefined;
  if (mode === 'susun') try { sus = JSON.parse(t(f, 'susunan', 400_000)) as Susunan; } catch { sus = {}; }
  const ulang = (galat: string[]) => halFormSoal(c, { id: id || undefined, judul, mapel, semester, jenis, tampil: f.tampil === '1', susunan: sus, teks, galat, mode: sus ? 'susun' : 'teks' });
  const nama = namaMapel(g, mapel), dasar = { jenjang: jenjangKelas(g.k), kelas: tingkatKelas(g.k), mapel: nama, semester, jenis, judul } as const;
  if (!judul || !boleh(g, mapel)) return ulang(['Judul dan mata pelajaran wajib diisi.']);
  let isi: Pick<Paket, 'pg' | 'jodoh' | 'isian' | 'uraian'>;
  if (sus) { const h = paketDariSusunan(sus); if (!h.paket) return ulang(h.galat); isi = h.paket; } else { const h = uraiSoal(tanpaKepala(teks), dasar); if (!h.paket) return ulang(h.galat); isi = h.paket; }
  const p = await simpanPaketLembaga(g.store, { ...dasar, tahun: g.p.tahun, kurikulum: lama?.kurikulum ?? 'Kurikulum Merdeka', pg: isi.pg, jodoh: isi.jodoh, isian: isi.isian, uraian: isi.uraian, ...(lama ? { id: lama.id } : {}), status: f.tampil === '1' ? 'tayang' : 'draf' }, unitKelas(g.k), g.nama);
  return ke(c, `/kelas/soal/${p.id}`);
});
const HURUF = 'ABCDE';
const barisSoal = (x: string) => x.split('\n').map((l, i) => html`${i ? raw('<br>') : ''}<span dir="auto"${/[\u0600-\u06FF]/.test(l) && !/[A-Za-z]{3}/.test(l) ? raw(' lang="ar"') : ''}>${l}</span>`);
ajar.get('/soal/:id', async (c) => {
  const p = await muatPaket(c);
  if (!p) return tidakAdaKelas(c, '/kelas/soal');
  const daftarSoal = (judul: string, isi: Raw[]) => (isi.length ? kartu(judul, html`<ol style="margin:0;padding-left:1.3rem;display:grid;gap:1rem">${isi}</ol>`) : '');
  return tampil(c, {
    aktif: '/kelas/soal', judul: p.judul, semester: false, kembali: ['/kelas/soal', 'Bank soal'], ket: `${p.mapel}, semester ${NAMA_SEMESTER[p.semester]}, ${jumlahButir(p)} soal. Halaman ini memuat kunci jawaban, jangan dibuka di depan siswa.`,
    aksi: html`<a class="tbl" href="/kelas/tugas/baru?paket=${p.id}">${ik('tugas')}Jadikan tugas</a>${p.unit ? html`<a class="tbl tbl-garis" href="/kelas/soal/${p.id}/ubah">${ik('ubah')}Ubah</a>` : ''}<a class="tbl tbl-garis" href="/kelas/soal/baru?salin=${p.id}">${ik('salin')}Salin</a>`,
    body: html`${daftarSoal('Pilihan ganda', p.pg.map((s) => html`<li><div>${barisSoal(s.t)}</div><div style="display:grid;gap:.15rem;margin-top:.3rem">${s.o.map((o, j) => html`<span${j === s.k ? raw(' style="color:var(--hijau);font-weight:700"') : ''} dir="auto">${HURUF[j]}. ${o}${j === s.k ? ' ✓' : ''}</span>`)}</div>${s.b ? html`<small style="color:var(--redup)">${s.b}</small>` : ''}</li>`))}
      ${daftarSoal('Menjodohkan', p.jodoh.kiri.map((s) => html`<li>${s.t} <b style="color:var(--hijau)">→ ${p.jodoh.kanan[s.k] ?? ''}</b></li>`))}${daftarSoal('Isian', p.isian.map((s) => html`<li>${barisSoal(s.t)} <b style="color:var(--hijau)">${s.k.join(' atau ')}</b></li>`))}
      ${daftarSoal('Uraian', p.uraian.map((s) => html`<li>${barisSoal(s.t)}<p style="color:var(--hijau);margin:.3rem 0 0">${s.k}</p></li>`))}
      ${p.unit ? html`<form method="post" action="/kelas/soal/${p.id}/hapus" style="margin-top:1.1rem"><button class="tbl tbl-bahaya" data-yakin="Hapus paket soal ini? Tugas yang memakainya tidak bisa dikerjakan lagi.">${ik('hapus')}Hapus paket</button></form>` : ''}`,
  });
});
ajar.get('/soal/:id/ubah', async (c) => { const p = await muatPaket(c); return p?.unit ? halFormSoal(c, { p, id: p.id, teks: tanpaKepala(teksPaket(p)) }) : tidakAdaKelas(c, '/kelas/soal'); });
ajar.post('/soal/:id/hapus', async (c) => {
  const g = c.get('g'), p = await muatPaket(c);
  if (!p?.unit) return tidakAdaKelas(c, '/kelas/soal');
  await hapusPaketLembaga(g.store, p);
  return ke(c, '/kelas/soal', 'hapus');
});

/* ── tugas & ujian ──────────────────────────────────────────────────────── */

const KEADAAN = { draf: ['Draf', ''], nanti: ['Dijadwalkan', 'biru'], buka: ['Berjalan', 'hijau'], tutup: ['Selesai', 'emas'] } as const;
ajar.get('/tugas', async (c) => {
  const g = c.get('g'), [semua, kumpul] = await Promise.all([tugasKelas(g), kumpulKelas(g)]), punya = semua.filter((x) => boleh(g, x.mapel)), q = c.req.query('tab') ?? '', l = punya.filter((x) => !q || keadaanTugas(x) === q).sort((a, b) => b.dari - a.dari);
  const hitung = (x: Tugas) => { let n = 0, tunggu = 0; for (const m of g.a.siswa) { const y = kumpul.get(`${m.id}/${x.id}`); if (y && y.st !== 'mulai') { n += 1; if (y.st === 'kirim') tunggu += 1; } } return { n, tunggu }; };
  return tampil(c, {
    aktif: '/kelas/tugas', judul: 'Tugas dan ujian', ket: 'Soal dinilai otomatis, tugas foto atau tulisan Anda nilai sendiri. Semua nilainya masuk ke buku nilai.', aksi: g.mapel.length ? html`<a class="tbl" href="/kelas/tugas/baru">${ik('tambah')}Buat tugas</a>` : undefined,
    body: tanpaMapel(g) ?? html`<nav class="tab">${[['', 'Semua'], ['buka', 'Berjalan'], ['nanti', 'Dijadwalkan'], ['tutup', 'Selesai'], ['draf', 'Draf']].map(([v, n]) => html`<a href="/kelas/tugas${v ? `?tab=${v}` : ''}"${q === v ? raw(' aria-current="page"') : ''}>${n}${v ? ` ${punya.filter((x) => keadaanTugas(x) === v).length}` : ''}</a>`)}</nav>
    <section class="kartu">${l.length ? html`<ul class="daftar">${l.map((x) => { const h = hitung(x), [n, w] = KEADAAN[keadaanTugas(x)]; return html`<li><a class="baris" href="/kelas/tugas/${x.id}"><span class="emoji" aria-hidden="true">${g.semua.find((m) => m.slug === x.mapel)?.ikon ?? '📘'}</span><span class="baris-isi"><b>${x.judul}</b><small>${namaMapel(g, x.mapel)}${x.nj ? `, masuk ${NAMA_NILAI[x.nj]}` : ', tidak dinilai'}</small><small>${keadaanTugas(x) === 'nanti' ? `Mulai ${tanggal(x.dari)} ${jamWib(x.dari)}` : `Batas ${tanggal(x.sampai)} ${jamWib(x.sampai)}`}, ${h.n} dari ${g.a.siswa.length} mengumpulkan</small></span>${h.tunggu ? cap(`${h.tunggu} perlu dinilai`, 'jingga') : cap(n, w)}</a></li>`; })}</ul>` : kosong('tugas', q ? 'Tidak ada di sini' : 'Belum ada tugas', 'Pilih paket soal yang sudah jadi, atau minta siswa mengirim foto pekerjaannya.')}</section>`,
  });
});

const NILAI_TUGAS: [string, string][] = [['tugas', 'Tugas'], ['uh', 'Ulangan harian'], ['pts', 'PTS'], ['pas', 'PAS'], ['', 'Tidak masuk buku nilai']];
async function halFormTugas(c: G, o: { x?: Partial<Tugas>; id?: string; galat?: string }) {
  const g = c.get('g'), paket = await paketKelas(c), x = o.x ?? {}, kini = Date.now(), dari = x.dari ?? kini, sampai = x.sampai ?? kini + 7 * 86_400_000, terpilih = paket.find((p) => p.id === x.paket);
  return tampil(c, {
    aktif: '/kelas/tugas', judul: o.id ? 'Ubah tugas' : 'Buat tugas atau ujian', kembali: [o.id ? `/kelas/tugas/${o.id}` : '/kelas/tugas', o.id ? 'Kembali ke tugas' : 'Tugas dan ujian'], galat: o.galat,
    body: tanpaMapel(g) ?? html`<form method="post" action="/kelas/tugas" class="form" data-form-tugas>${o.id ? html`<input type="hidden" name="id" value="${o.id}">` : ''}
      <section class="kartu"><h2>Bentuk tugas</h2><div class="pilihan"><label><input type="radio" name="j" value="soal"${x.j !== 'kumpul' ? raw(' checked') : ''}><span><b>Mengerjakan soal</b><small>Dari bank soal kelas, dinilai otomatis. Cocok untuk ulangan dan ujian.</small></span></label><label><input type="radio" name="j" value="kumpul"${x.j === 'kumpul' ? raw(' checked') : ''}><span><b>Mengirim pekerjaan</b><small>Siswa menulis jawaban atau mengirim foto buku, Anda yang menilai.</small></span></label></div></section>
      <section class="kartu"><div class="form-dua">${medan('Mata pelajaran', pilihMapel(g, x.mapel ?? (terpilih ? slugKurikulum(terpilih.mapel) : undefined)))}<div data-hanya="soal">${medan('Paket soal', html`<select name="paket"><option value="">Pilih paket soal</option>${paket.map((p) => html`<option value="${p.id}" data-mapel="${slugKurikulum(p.mapel)}"${p.id === x.paket ? raw(' selected') : ''}>${p.judul} (${p.jumlah} soal)</option>`)}</select>`, 'Untuk ulangan, pilih paket PTS, PAS, atau buatan sendiri yang tidak tampil di menu Latihan siswa.')}</div></div>
      ${medan('Judul', html`<input name="judul" value="${x.judul ?? terpilih?.judul ?? ''}" maxlength="120" required>`)}${medan('Petunjuk untuk siswa', html`<textarea name="ket" maxlength="3000">${x.ket ?? ''}</textarea>`, 'Boleh kosong.')}
      <div class="form-dua">${medan('Masuk ke nilai', pilih('nj', NILAI_TUGAS, x.nj ?? (terpilih && terpilih.jenis !== 'latihan' ? terpilih.jenis : 'tugas')))}${medan('Lingkup materi', html`<input name="materi" value="${x.materi ?? ''}" maxlength="120" placeholder="mengenal bilangan pecahan">`, 'Dipakai menulis capaian kompetensi di rapor.')}</div></section>
      <section class="kartu"><h2>Waktu</h2><div class="form-dua">${medan('Mulai', html`<input type="datetime-local" name="dari" value="${keLokal(dari)}" required>`)}${medan('Batas akhir', html`<input type="datetime-local" name="sampai" value="${keLokal(sampai)}" required>`)}</div>
        <div class="form-dua" data-hanya="soal" style="margin-top:.95rem">${medan('Lama mengerjakan (menit)', html`<input type="number" name="durasi" min="0" max="300" value="${x.durasi ?? 0}">`, 'Isi 0 bila tidak dibatasi. Waktu dihitung server sejak soal dibuka.')}${medan('Kesempatan mengerjakan', html`<input type="number" name="maks" min="1" max="10" value="${x.maks ?? 1}">`, 'Nilai tertinggi yang dipakai. Paket dengan uraian selalu satu kali.')}${medan('Kunci dan pembahasan', pilih('kunci', [['tutup', 'Tampil setelah batas akhir'], ['langsung', 'Tampil begitu diserahkan'], ['tidak', 'Tidak ditampilkan']], x.kunci ?? 'tutup'))}</div></section>
      <div class="lekat-bawah"><button class="tbl tbl-garis" name="st" value="draf">Simpan draf</button><button class="tbl dorong" name="st" value="tayang">${o.id ? 'Simpan dan tampilkan' : 'Berikan kepada siswa'}</button></div></form>`,
  }, o.galat ? 400 : 200);
}
ajar.get('/tugas/baru', (c) => { const p = c.req.query('paket'); return halFormTugas(c, { x: p ? { paket: p } : {} }); });
const bacaTugas = (f: Isian): Partial<Tugas> => ({
  j: t1(f, 'j') === 'kumpul' ? 'kumpul' : 'soal', mapel: t1(f, 'mapel', 60), judul: t1(f, 'judul', 120), ket: t(f, 'ket', 3000), paket: t1(f, 'paket', 100) || undefined, nj: (['tugas', 'uh', 'pts', 'pas'].includes(t1(f, 'nj')) ? t1(f, 'nj') : '') as JenisNilai | '', materi: t1(f, 'materi', 120),
  dari: keMs(t1(f, 'dari', 20)) ?? undefined, sampai: keMs(t1(f, 'sampai', 20)) ?? undefined, durasi: bulat(t1(f, 'durasi', 4), 0, 300) ?? 0, maks: bulat(t1(f, 'maks', 3), 1, 10) ?? 1, kunci: (['langsung', 'tidak'].includes(t1(f, 'kunci')) ? t1(f, 'kunci') : 'tutup') as Tugas['kunci'], st: f.st === 'draf' ? 'draf' : 'tayang',
});
ajar.post('/tugas', async (c) => {
  const g = c.get('g'), f = await isian(c), x = bacaTugas(f), id = t1(f, 'id', 40), lama = id ? (await tugasKelas(g)).find((y) => y.id === id) : undefined, salah = (galat: string) => halFormTugas(c, { x, id: id || undefined, galat });
  if (id && (!lama || !boleh(g, lama.mapel))) return tidakAdaKelas(c, '/kelas/tugas');
  if (!x.judul || !boleh(g, x.mapel!)) return salah('Judul dan mata pelajaran wajib diisi.');
  if (!x.dari || !x.sampai || x.sampai <= x.dari) return salah('Batas akhir harus sesudah waktu mulai.');
  const p = x.j === 'soal' ? await muatPaket(c, x.paket ?? '') : null;
  if (x.j === 'soal' && !p) return salah('Pilih paket soalnya.');
  const jadi: Tugas = { ...(x as Tugas), id: lama?.id ?? nomorBaru('t'), buat: lama?.buat ?? Date.now(), oleh: lama?.oleh ?? g.nama, ...(p ? { paket: p.id, butir: jumlahButir(p), uraian: p.uraian.length, ...(p.uraian.length ? { maks: 1 } : {}) } : { paket: undefined, butir: undefined, uraian: undefined }) };
  await ubahLarik<Tugas>(g.store, kTugas(g.k, g.p.id), (l) => (lama ? l.map((y) => (y.id === jadi.id ? jadi : y)) : [jadi, ...l]).slice(0, 600), 'Tugas');
  return ke(c, `/kelas/tugas/${jadi.id}`, jadi.st === 'tayang' ? 'tayang' : 'simpan');
});

const cariTugas = async (c: G): Promise<Tugas | null> => { const g = c.get('g'), x = (await tugasKelas(g)).find((y) => y.id === c.req.param('id')); return x && boleh(g, x.mapel) ? x : null; };
ajar.get('/tugas/:id', async (c) => {
  const g = c.get('g'), x = await cariTugas(c);
  if (!x) return tidakAdaKelas(c, '/kelas/tugas');
  const kumpul = await kumpulKelas(g), habis = g.a.siswa.filter((m) => { const y = kumpul.get(`${m.id}/${x.id}`); return y && lewatWaktu(x, y); }).slice(0, 40), paket = habis.length && x.paket ? await muatPaket(c, x.paket) : null;
  if (paket) for (const y of await Promise.all(habis.map((m) => tutupPercobaan(g.store, g.k, g.p.id, x, m.id, paket)))) if (y) kumpul.set(`${y.mid}/${y.tid}`, metaKumpul(y));
  const kkm = kkmUntuk(g.atur, x.mapel), ked = keadaanTugas(x), baris = g.a.siswa.map((m) => ({ m, y: kumpul.get(`${m.id}/${x.id}`) })), masuk = baris.filter((b) => b.y && b.y.st !== 'mulai'), v = masuk.map((b) => b.y!.v).filter((n): n is number => typeof n === 'number');
  const [nama, warna] = KEADAAN[ked];
  return tampil(c, {
    aktif: '/kelas/tugas', judul: x.judul, kembali: ['/kelas/tugas', 'Tugas dan ujian'], ket: html`${namaMapel(g, x.mapel)}${x.nj ? `, masuk ${NAMA_NILAI[x.nj]}` : ', tidak masuk buku nilai'}. ${tanggal(x.dari)} ${jamWib(x.dari)} sampai ${tanggal(x.sampai)} ${jamWib(x.sampai)}${x.durasi ? `, ${x.durasi} menit` : ''}. ${cap(nama, warna)}`,
    aksi: html`<a class="tbl" href="/kelas/tugas/${x.id}/ubah">${ik('ubah')}Ubah</a>${x.j === 'soal' ? html`<a class="tbl tbl-garis" href="/kelas/tugas/${x.id}/analisis">${ik('nilai')}Analisis soal</a>` : ''}${x.paket ? html`<a class="tbl tbl-garis" href="/kelas/soal/${x.paket}">${ik('soal')}Lihat soal</a>` : ''}`,
    body: html`<div class="ubin-baris">${ubin('tugas', `${masuk.length}/${baris.length}`, 'sudah mengumpulkan')}${ubin('jurnal', masuk.filter((b) => b.y!.st === 'kirim').length, 'perlu dinilai', 'jingga')}${ubin('nilai', v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : '·', 'rata-rata', 'emas')}${ubin('hadir', v.length ? `${v.filter((n) => n >= kkm).length}/${v.length}` : '·', `tuntas, batas ${kkm}`, 'hijau')}</div>
    <div class="gulung"><table class="tabel"><thead><tr><th class="lekat">Nama</th><th>Keadaan</th><th>Dikumpulkan</th><th class="t">Nilai</th><th><span class="sr">Aksi</span></th></tr></thead><tbody>${baris.map(({ m, y }) => html`<tr><td class="lekat">${m.nama}</td>
      <td>${!y ? cap('Belum', ked === 'tutup' ? 'merah' : '') : y.st === 'mulai' ? cap('Sedang mengerjakan', 'biru') : y.st === 'kirim' ? cap('Perlu dinilai', 'jingga') : y.st === 'kembali' ? cap('Diminta memperbaiki', 'biru') : cap('Selesai', 'hijau')}${y?.telat ? html` ${cap('Terlambat', 'merah')}` : ''}</td>
      <td>${y && y.st !== 'mulai' ? `${tanggal(y.t)} ${jamWib(y.t)}${y.n > 1 ? `, percobaan ${y.n}` : ''}` : '·'}</td><td class="t${typeof y?.v === 'number' && y.v < kkm ? ' kurang' : ''}"><b>${y?.v ?? '·'}</b></td><td><a class="tbl tbl-garis tbl-kecil" href="/kelas/tugas/${x.id}/s/${m.id}">${y?.st === 'kirim' ? 'Nilai' : y && y.st !== 'mulai' ? 'Lihat' : 'Isi nilai'}</a></td></tr>`)}</tbody></table></div>
    <div class="form-kaki" style="margin-top:1.1rem">${ked === 'buka' ? html`<form method="post" action="/kelas/tugas/${x.id}/atur"><button class="tbl tbl-garis" name="aksi" value="tutup" data-yakin="Tutup tugas ini sekarang? Siswa tidak bisa mengumpulkan lagi.">Tutup sekarang</button></form>` : ''}${ked === 'tutup' || ked === 'buka' ? html`<form method="post" action="/kelas/tugas/${x.id}/atur"><button class="tbl tbl-garis" name="aksi" value="buka">Perpanjang 1 hari</button></form>` : ''}
      <form method="post" action="/kelas/tugas/${x.id}/atur" class="dorong"><button class="tbl tbl-bahaya" name="aksi" value="hapus" data-yakin="Hapus tugas ini beserta semua jawaban dan nilainya?">${ik('hapus')}Hapus tugas</button></form></div>`,
  });
});
ajar.get('/tugas/:id/ubah', async (c) => { const x = await cariTugas(c); return x ? halFormTugas(c, { x, id: x.id }) : tidakAdaKelas(c, '/kelas/tugas'); });
ajar.post('/tugas/:id/atur', async (c) => {
  const g = c.get('g'), x = await cariTugas(c), aksi = t1(await isian(c), 'aksi'), kini = Date.now();
  if (!x) return tidakAdaKelas(c, '/kelas/tugas');
  await ubahLarik<Tugas>(g.store, kTugas(g.k, g.p.id), (l) => l.flatMap((y) => (y.id !== x.id ? [y] : aksi === 'hapus' ? [] : aksi === 'tutup' ? [{ ...y, sampai: kini }] : aksi === 'buka' ? [{ ...y, sampai: Math.max(kini, y.sampai) + 86_400_000 }] : [y])), 'Tugas');
  if (aksi === 'hapus') await g.store.del([...(await kumpulKelas(g)).keys()].filter((k) => k.endsWith(`/${x.id}`)).map((k) => kKumpul(g.k, g.p.id, k.split('/')[0]!, x.id)));
  return ke(c, aksi === 'hapus' ? '/kelas/tugas' : `/kelas/tugas/${x.id}`, aksi === 'hapus' ? 'hapus' : aksi === 'tutup' ? 'tutup' : 'buka');
});

ajar.get('/tugas/:id/analisis', async (c) => {
  const g = c.get('g'), x = await cariTugas(c), p = x?.paket ? await muatPaket(c, x.paket) : null;
  if (!x || !p) return tidakAdaKelas(c, '/kelas/tugas');
  const kumpul = await kumpulKelas(g), siapa = g.a.siswa.filter((m) => { const y = kumpul.get(`${m.id}/${x.id}`); return y && y.st !== 'mulai'; }).slice(0, 36);
  const isi = (await Promise.all(siapa.map((m) => g.store.get<Kumpul>(kKumpul(g.k, g.p.id, m.id, x.id))))).filter((y): y is Kumpul => Boolean(y?.benar));
  const bagian: [string, { t: string }[], 'pg' | 'jodoh' | 'isian'][] = [['Pilihan ganda', p.pg, 'pg'], ['Menjodohkan', p.jodoh.kiri, 'jodoh'], ['Isian', p.isian, 'isian']];
  return tampil(c, {
    aktif: '/kelas/tugas', judul: 'Analisis soal', kembali: [`/kelas/tugas/${x.id}`, x.judul], ket: isi.length ? `Dari ${isi.length} jawaban. Soal dengan jawaban benar di bawah 40 persen sebaiknya dibahas lagi di kelas.` : 'Belum ada jawaban untuk dianalisis.',
    body: isi.length ? html`${bagian.filter(([, s]) => s.length).map(([n, s, b]) => kartu(n, html`<div class="gulung"><table class="tabel"><thead><tr><th class="t">No</th><th>Soal</th><th>Dijawab benar</th><th>Tingkat</th></tr></thead><tbody>${s.map((q, i) => { const ben = isi.filter((y) => y.benar![b][i]).length, per = Math.round((ben / isi.length) * 100); return html`<tr><td class="t">${i + 1}</td><td style="min-width:16rem">${ringkas(q.t.replace(/\n/g, ' '), 110)}</td><td class="angka" style="min-width:9rem"><div class="maju"><i style="width:${per}%"></i></div>${ben} dari ${isi.length} (${per}%)</td><td>${per < 40 ? cap('Sulit', 'merah') : per < 75 ? cap('Sedang', 'jingga') : cap('Mudah', 'hijau')}</td></tr>`; })}</tbody></table></div>`))}` : html`<div class="kartu">${kosong('nilai', 'Belum ada jawaban', 'Analisis muncul setelah siswa menyerahkan jawaban.')}</div>`,
  });
});

/* ── menilai satu siswa ─────────────────────────────────────────────────── */

ajar.get('/tugas/:id/s/:mid', async (c) => {
  const g = c.get('g'), x = await cariTugas(c), m = cariMurid(g, c.req.param('mid'));
  if (!x || !m) return tidakAdaKelas(c, '/kelas/tugas');
  const [y, p] = await Promise.all([g.store.get<Kumpul>(kKumpul(g.k, g.p.id, m.id, x.id)), x.paket ? muatPaket(c, x.paket) : null]), kkm = kkmUntuk(g.atur, x.mapel), jwb = y?.jawaban;
  const tanda = (ok: boolean | undefined) => (ok ? cap('Benar', 'hijau') : cap('Salah', 'merah'));
  return tampil(c, {
    aktif: '/kelas/tugas', judul: m.nama, kembali: [`/kelas/tugas/${x.id}`, x.judul], ket: y && y.st !== 'mulai' ? `Dikumpulkan ${tanggal(y.t)} ${jamWib(y.t)}${y.telat ? ', terlambat' : ''}.${y.pindah ? ` Halaman soal ditinggalkan ${y.pindah} kali.` : ''}` : 'Belum mengumpulkan. Nilai tetap bisa diisi, misalnya untuk ujian di kertas.',
    body: html`<form method="post" action="/kelas/tugas/${x.id}/s/${m.id}" class="form"><div class="kisi"><div class="l-8">
      ${y?.teks ? kartu('Jawaban', html`<p style="white-space:pre-wrap">${y.teks}</p>`) : ''}${y?.berkas?.length ? kartu('Foto dan berkas', html`<div style="display:grid;gap:.8rem">${y.berkas.map((b) => (b.t.startsWith('image/') ? html`<a href="/kelas/berkas/s/${m.id}/${b.f}" target="_blank" rel="noopener"><img src="/kelas/berkas/s/${m.id}/${b.f}" alt="Kiriman ${m.nama}" loading="lazy" style="border-radius:14px"></a>` : html`<a class="tbl tbl-garis" href="/kelas/berkas/s/${m.id}/${b.f}" target="_blank" rel="noopener">${ik('unduh')}${b.n}</a>`))}</div>`) : ''}
      ${p && jwb ? html`${p.uraian.length ? kartu('Uraian, nilai tiap jawaban', html`<ol style="margin:0;padding-left:1.3rem;display:grid;gap:1.2rem">${p.uraian.map((s, i) => html`<li>${barisSoal(s.t)}<p style="padding:.7rem .9rem;border-radius:12px;background:var(--gading);white-space:pre-wrap;margin:.5rem 0">${jwb.uraian[i] || 'Tidak dijawab'}</p><details><summary style="cursor:pointer;font-weight:650;font-size:.88rem">Pedoman jawaban</summary><p style="color:var(--hijau)">${s.k}</p></details>
        <div class="lempeng" role="radiogroup" aria-label="Nilai uraian ${i + 1}">${[0, 25, 50, 75, 100].map((n) => html`<label><input type="radio" name="u-${i}" value="${n}"${Number(jwb.diri?.[i] ?? -1) * 50 === n ? raw(' checked') : ''}>${n}%</label>`)}</div></li>`)}</ol>`) : ''}
        ${p.pg.length + p.isian.length + p.jodoh.kiri.length ? kartu('Jawaban yang dinilai otomatis', html`<ol style="margin:0;padding-left:1.3rem;display:grid;gap:.7rem">${p.pg.map((s, i) => html`<li>${ringkas(s.t.replace(/\n/g, ' '), 140)}<br><small>${jwb.pg[i] === null || jwb.pg[i] === undefined ? 'Tidak dijawab' : `${HURUF[jwb.pg[i]!]}. ${s.o[jwb.pg[i]!] ?? ''}`}${y?.benar?.pg[i] ? '' : ` (kunci ${HURUF[s.k]}. ${s.o[s.k]})`}</small> ${tanda(y?.benar?.pg[i])}</li>`)}${p.jodoh.kiri.map((s, i) => html`<li>${s.t}<br><small>${p.jodoh.kanan[jwb.jodoh[i] ?? -1] ?? 'Tidak dijawab'}${y?.benar?.jodoh[i] ? '' : ` (kunci ${p.jodoh.kanan[s.k]})`}</small> ${tanda(y?.benar?.jodoh[i])}</li>`)}${p.isian.map((s, i) => html`<li>${ringkas(s.t.replace(/\n/g, ' '), 140)}<br><small>${jwb.isian[i] || 'Tidak dijawab'}${y?.benar?.isian[i] ? '' : ` (kunci ${s.k[0]})`}</small> ${tanda(y?.benar?.isian[i])}</li>`)}</ol>`) : ''}` : ''}
      ${!y?.teks && !y?.berkas?.length && !(p && jwb) ? html`<div class="kartu">${kosong('tugas', 'Belum ada kiriman', 'Siswa belum mengumpulkan tugas ini.')}</div>` : ''}</div>
      <div class="l-4b"><section class="kartu"><h2>Nilai</h2><div class="form">${medan('Nilai akhir (0 sampai 100)', html`<input type="number" name="v" min="0" max="100" value="${x.j === 'kumpul' || !jwb ? y?.v ?? '' : ''}" ${x.j === 'kumpul' ? raw('required') : raw(`placeholder="${y?.v ?? 'Dihitung otomatis'}"`)}>`, x.j === 'kumpul' ? `Batas tuntas ${kkm}.` : 'Kosongkan agar dihitung dari jawaban. Isi bila ingin menentukan sendiri.')}${medan('Catatan untuk siswa', html`<textarea name="catatan" maxlength="600">${y?.catatan ?? ''}</textarea>`)}
        <button class="tbl" name="aksi" value="nilai">${ik('centang')}Simpan nilai</button>${x.j === 'kumpul' && y && y.st !== 'mulai' ? html`<button class="tbl tbl-garis" name="aksi" value="kembali" formnovalidate>Minta diperbaiki</button>` : ''}${x.j === 'soal' && y && y.st !== 'mulai' ? html`<button class="tbl tbl-garis" name="aksi" value="ulang" formnovalidate data-yakin="Hapus jawaban ${m.nama} dan beri kesempatan mengerjakan dari awal?">Beri kesempatan ulang</button>` : ''}</div></section>
        ${typeof y?.v === 'number' ? html`<p class="kabar ${y.v < kkm ? 'kabar-galat' : ''}" style="margin-top:1.1rem"><span>Nilai sekarang <b>${y.v}</b>, predikat ${predikat(y.v, kkm)}.</span></p>` : ''}</div></div></form>`,
  });
});
ajar.post('/tugas/:id/s/:mid', async (c) => {
  const g = c.get('g'), x = await cariTugas(c), m = cariMurid(g, c.req.param('mid'));
  if (!x || !m) return tidakAdaKelas(c, '/kelas/tugas');
  const f = await isian(c), aksi = t1(f, 'aksi'), kunci = kKumpul(g.k, g.p.id, m.id, x.id), isiV = bulat(t1(f, 'v', 5), 0, 100), p = x.paket ? await muatPaket(c, x.paket) : null;
  if (aksi === 'ulang') { await g.store.del(kunci); return ke(c, `/kelas/tugas/${x.id}`, 'kembali'); }
  await g.store.cas<Kumpul>(kunci, (lama) => {
    const y: Kumpul = lama ?? { mid: m.id, tid: x.id, st: 'nilai', n: 0, mulai: 0, t: Date.now(), v: null };
    y.catatan = t(f, 'catatan', 600) || undefined;
    if (aksi === 'kembali') { y.st = 'kembali'; return y; }
    if (p && y.jawaban && y.st !== 'mulai') {
      y.jawaban.diri = p.uraian.map((_s, i) => { const n = bulat(t1(f, `u-${i}`, 4), 0, 100); return n === null ? y.jawaban!.diri?.[i] ?? null : n / 50; });
      const h = nilaiPaket(p, y.jawaban), lengkap = y.jawaban.diri.every((d) => d !== null && d !== undefined);
      y.skor = h.skor; y.benar = h.benar;
      if (isiV !== null) { y.v = isiV; y.st = 'nilai'; } else if (lengkap) { y.v = h.nilai; y.st = 'nilai'; }
    } else if (isiV !== null) { y.v = isiV; y.st = 'nilai'; if (!lama || lama.st === 'mulai') y.t = Date.now(); } else return null;
    return y;
  }, 'Nilai tugas', metaKumpul);
  // Langsung ke siswa berikutnya yang menunggu dinilai.
  const kumpul = await kumpulKelas(g), urut = g.a.siswa, mulai = urut.findIndex((y) => y.id === m.id), lanjut = [...urut.slice(mulai + 1), ...urut.slice(0, mulai)].find((y) => kumpul.get(`${y.id}/${x.id}`)?.st === 'kirim');
  return ke(c, lanjut && aksi === 'nilai' ? `/kelas/tugas/${x.id}/s/${lanjut.id}` : `/kelas/tugas/${x.id}`, aksi === 'kembali' ? 'kembali' : 'nilai');
});
