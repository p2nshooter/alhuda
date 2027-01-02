/**
 * Halaman guru di aplikasi kelas (/kelas): beranda, data siswa dan guru, absensi, jadwal, jurnal, catatan siswa, pengumuman,
 * pesan, dan pengaturan. Pembelajaran di kelas-ajar.ts, penilaian di kelas-nilai.ts. Semua formulir berjalan tanpa JavaScript;
 * public/assets/kelas.js hanya mempercepat.
 */
import { Hono } from 'hono';
import { getCookie, setCookie } from 'hono/cookie';
import { asalSama } from '../lib/session.ts';
import { html, raw, type Raw } from '../lib/html.ts';
import { tidakAda } from '../lib/render.ts';
import { kelasDari } from '../lib/arah.ts';
import { hariIni, jamWib, tanggal } from '../lib/text.ts';
import { normalTanggal } from '../lib/tanggal.ts';
import { bacaBerkasDaftar, bacaTeks, SEBUT, susunDaftar } from '../lib/daftar-siswa.ts';
import { getUnit } from '../data/site.ts';
import { nomor, PIN_AWAL, pinLemah, rata, ubahKelas, type AkunKelas, type GuruMapel, type Murid } from '../data/kelas.ts';
import { riwayatSiswa } from '../data/soal.ts';
import {
  ambilAtur, ambilLarik, ATUR_AWAL, cariPeriode, hariKe, jenjangKelas, JENIS_NILAI, jadwalAwal, keadaanTugas, kAbsen, kAtur, kCatatan, kJadwal, kJurnal, kkmUntuk, kPesan, kUmum, labelKelas, leger, mapelKelas, metaPesan, NAMA_HADIR,
  NAMA_HARI, NAMA_NILAI, pelajaranHari, rekapAbsen, tingkatKelas, ubahLarik, unitKelas, type Absen, type Atur, type Catatan, type Hadir, type Jadwal, type Jurnal, type Obrolan, type Pengumuman,
} from '../data/ruang-kelas.ts';
import { ajakPanduan, batang, cap, donat, foto, ik, kartu, kosong, medan, pilih, pintuMasuk, ubin } from '../pages/aplikasi-kelas.ts';
import { badanPanduan, PANDUAN_GURU, suaraPanduan } from '../pages/kelas-panduan.ts';
import { kartuAkunCetak, rekapAbsenCetak } from '../pages/kelas-cetak.ts';
import { beriTiket, sesiGuru, WALI } from './kelas.ts';
import { idBelajar } from './belajar.ts';
import { ajar } from './kelas-ajar.ts';
import { penilaian } from './kelas-nilai.ts';
import { kopKelas } from './kelas-nilai.ts';
import {
  banyak, berkasDari, bulat, cariMurid, isian, kolomKelas, kumpulKelas, nomorBaru, pesanKelas, t, t1, tampil, TGL, tidakAdaKelas, tugasKelas, umum, unduhXlsx, type EnvGuru, type G, type Isian,
} from './kelas-ruang.ts';

export const kelasGuru = new Hono<EnvGuru>();

/* ── penjaga ────────────────────────────────────────────────────────────── */

kelasGuru.use('*', async (c, next) => {
  const u = umum(c), url = new URL(c.req.url), k = kelasDari(url.host), s = k ? await sesiGuru(u, k) : null;
  if (!k) return tidakAda(u);
  if (!s) return c.redirect('/?sebagai=guru', 303);
  if (c.req.method === 'POST' && !asalSama(u)) return c.text('Asal permintaan tidak sah.', 403);
  if (s.awal && url.pathname !== '/kelas/pin') return c.redirect('/kelas/pin', 303);
  const pilihan = c.req.query('periode');
  if (pilihan) {
    setCookie(c, '__Host-ykp', cariPeriode(pilihan).id, { path: '/', secure: true, httpOnly: true, sameSite: 'Lax', maxAge: 8 * 3600 });
    url.searchParams.delete('periode');
    return c.redirect(`${url.pathname}${url.search}`, 303);
  }
  const store = c.get('store'), [atur, unit] = await Promise.all([ambilAtur(store, k), getUnit(store, unitKelas(k)).catch(() => null)]);
  const semua = mapelKelas(k, atur), namaWali = atur.wali?.n || s.namaWali || 'Wali kelas';
  c.set('g', {
    k, store, a: s.a, atur, unit, p: cariPeriode(getCookie(c, '__Host-ykp')), wali: !s.guru, awal: s.awal, guru: s.guru, nama: s.guru?.nama ?? namaWali, namaWali,
    semua, mapel: s.guru ? semua.filter((m) => s.guru!.mapel.includes(m.slug)) : semua,
  });
  return next();
});
/** Hanya wali kelas. */
for (const jalur of ['siswa', 'guru', 'absensi', 'pesan', 'pengaturan', 'pin', 'leger', 'rapor']) for (const akhir of ['', '/*']) kelasGuru.use(`/${jalur}${akhir}`, async (c, next) => (c.get('g').wali ? next() : c.redirect('/kelas', 303)));

const kembali = (c: G, jalur: string, ok = 'simpan') => c.redirect(`${jalur}${jalur.includes('?') ? '&' : '?'}ok=${ok}`, 303);
const persen = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
const namaMapel = (c: G, slug: string) => c.get('g').semua.find((m) => m.slug === slug)?.nama ?? slug;

/* ── PIN pertama ────────────────────────────────────────────────────────── */

/** PIN baru untuk wali kelas: '' bila boleh dipakai. */
const galatPin = (a: AkunKelas, pin: string): string => (!/^\d{6}$/.test(pin) ? 'PIN harus 6 angka.' : pinLemah(pin) ? 'PIN itu terlalu mudah ditebak. Hindari angka berurutan dan angka yang sama semua.' : a.guru?.some((x) => x.pin === pin) ? 'PIN itu dipakai guru lain. Pilih PIN lain.' : '');
function halPin(c: G, galat = '', nama = '') {
  const g = c.get('g'), angka = (n: string, label: string, lain: string) => medan(label, html`<input class="pin" name="${n}" type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" placeholder="••••••" autocomplete="new-password" required${raw(lain)}>`);
  return c.html(pintuMasuk({
    k: g.k, label: labelKelas(g.k), lembaga: g.unit?.nama ?? 'Yayasan Al-Huda Yapida', situs: '', tajuk: 'Buat PIN', judul: 'Buat PIN Anda', ket: 'PIN awal hanya untuk masuk pertama. Setelah ini kelas Anda dibuka dengan PIN yang Anda buat sendiri, karena di dalamnya ada data siswa.',
    isi: html`${galat ? html`<p class="kabar kabar-galat" role="alert">${ik('awas')}<span>${galat}</span></p>` : ''}<form method="post" action="/kelas/pin" class="form" autocomplete="off">
      ${medan('Nama wali kelas', html`<input name="wali" value="${nama || g.atur.wali?.n || (g.namaWali === 'Wali kelas' ? '' : g.namaWali)}" maxlength="60" placeholder="Lengkap dengan gelar" required>`, 'Tampil di kelas, rapor, dan kartu siswa.')}
      ${angka('pin', 'PIN baru (6 angka)', '')}${angka('ulang', 'Ketik PIN baru sekali lagi', '')}<button class="tbl">${ik('kunci')}Simpan dan buka kelas</button></form>
      <form method="post" action="/"><input type="hidden" name="aksi" value="keluar-guru"><button class="tbl tbl-garis tbl-kecil">${ik('keluar')}Keluar</button></form>`,
  }), galat ? 400 : 200, { 'cache-control': 'no-store' });
}
kelasGuru.get('/pin', (c) => (c.get('g').awal ? halPin(c) : c.redirect('/kelas/pengaturan', 303)));
kelasGuru.post('/pin', async (c) => {
  const g = c.get('g'), f = await isian(c), pin = t1(f, 'pin', 6), wali = t1(f, 'wali', 60);
  if (!g.awal) return c.redirect('/kelas/pengaturan', 303);
  if (!wali) return halPin(c, 'Tulis nama wali kelas.');
  if (pin !== t1(f, 'ulang', 6)) return halPin(c, 'Kedua PIN belum sama. Ketik ulang.', wali);
  const galat = await ubahKelas(c.env, g.store, g.k, (a) => { if (a.pin) return 'PIN kelas ini baru saja dibuat dari perangkat lain. Keluar, lalu masuk dengan PIN itu.'; const e = galatPin(a, pin); if (!e) a.pin = pin; return e; });
  if (galat) return halPin(c, galat, wali);
  await g.store.cas<Partial<Atur>>(kAtur(g.k), (x) => ({ ...ATUR_AWAL, ...x, wali: { n: wali, nip: x?.wali?.nip ?? '' } }), 'Pengaturan');
  await beriTiket(umum(c), g.k, WALI, pin);
  return c.redirect(g.a.siswa.length ? '/kelas?ok=pin' : '/kelas/siswa/unggah?ok=pin', 303);
});

/* ── beranda ────────────────────────────────────────────────────────────── */

kelasGuru.get('/', async (c) => {
  const g = c.get('g'), kini = hariIni(), hari = hariKe(kini), jam = Number(jamWib(Date.now()).slice(0, 2));
  const [absen, jadwal, tugas, kumpul, kolom, umumkan] = await Promise.all([
    g.store.get<Absen>(kAbsen(g.k, g.p.id)), g.store.get<Jadwal>(kJadwal(g.k)), tugasKelas(g), kumpulKelas(g), kolomKelas(g, g.mapel), ambilLarik<Pengumuman>(g.store, kUmum(g.k)),
  ]);
  const siswa = g.a.siswa, h = absen?.h[kini], hitung = (x: Hadir) => (h ? siswa.filter((m) => (h.s[m.id] ?? 'H') === x).length : 0);
  const baris = leger(siswa, g.mapel, kolom, g.atur), ada = baris.filter((b) => b.rata !== null), rataan = ada.length ? Math.round(ada.reduce((a, b) => a + b.rata!, 0) / ada.length) : null;
  const punya = tugas.filter((x) => g.mapel.some((m) => m.slug === x.mapel)), berjalan = punya.filter((x) => keadaanTugas(x) === 'buka');
  const periksa = [...kumpul].filter(([x, m]) => m.st === 'kirim' && punya.some((y) => x.endsWith(`/${y.id}`)) && siswa.some((m2) => x.startsWith(`${m2.id}/`))).length;
  const sudah = (tid: string) => siswa.filter((m) => { const x = kumpul.get(`${m.id}/${tid}`); return x && x.st !== 'mulai'; }).length;
  const perhatian = baris.map((b) => {
    const r = rekapAbsen(absen, b.m.id), lewat = punya.filter((x) => x.nj && keadaanTugas(x) === 'tutup' && (!kumpul.has(`${b.m.id}/${x.id}`) || kumpul.get(`${b.m.id}/${x.id}`)!.st === 'mulai')).length;
    const sebab = [...(r.A >= 3 ? [`${r.A} kali alpa`] : []), ...(b.rata !== null && b.rata < g.atur.kkm ? [`rata-rata ${b.rata}`] : []), ...(b.kurang.length >= 3 ? [`${b.kurang.length} mapel belum tuntas`] : []), ...(lewat >= 2 ? [`${lewat} tugas tidak dikumpulkan`] : [])];
    return { m: b.m, sebab };
  }).filter((x) => x.sebab.length).sort((a, b) => b.sebab.length - a.sebab.length);
  const pelajaran = pelajaranHari(jadwal, hari), jamKini = jamWib(Date.now()).replace('.', ':');
  const sapa = jam < 11 ? 'Selamat pagi' : jam < 15 ? 'Selamat siang' : jam < 18 ? 'Selamat sore' : 'Selamat malam';
  const sekolah = g.atur.hari.includes(hari);
  const langkah = [
    ...(siswa.length ? [] : [['/kelas/siswa/unggah', 'Masukkan data siswa', 'Unggah dari RDM, tempel tabelnya, atau ketik satu per satu.']]), ...(jadwal ? [] : [['/kelas/jadwal?ubah=1', 'Susun jadwal pelajaran', 'Tampil di beranda guru dan siswa.']]),
    ...(g.atur.wali && g.atur.kepala ? [] : [['/kelas/pengaturan', 'Lengkapi nama wali kelas dan kepala madrasah', 'Dipakai di rapor dan dokumen cetak.']]), ...(g.a.guru?.length ? [] : [['/kelas/guru', 'Daftarkan guru mata pelajaran', 'Setiap guru mendapat PIN dan hanya membuka mata pelajarannya.']]),
  ] as [string, string, string][];
  return tampil(c, {
    aktif: '/kelas', judul: 'Beranda', polos: true,
    body: html`<section class="sapa"><div><h1>${sapa}, ${g.nama}</h1><p>${tanggal(kini, true)}. ${sekolah ? (pelajaran.some((x) => x.slug) ? `${pelajaran.filter((x) => x.slug).length} pelajaran hari ini.` : 'Jadwal hari ini belum diisi.') : 'Hari ini libur.'}</p></div>
      ${g.wali ? html`<a class="tbl tbl-emas" href="/kelas/absensi">${ik('absen')}${h ? 'Lihat absensi hari ini' : 'Isi absensi hari ini'}</a>` : html`<a class="tbl tbl-emas" href="/kelas/jurnal">${ik('jurnal')}Isi jurnal mengajar</a>`}</section>${ajakPanduan('/kelas/panduan', 'Panduan bersuara menunjukkan semua menu kelas, satu per satu.')}
    <div class="ubin-baris">${ubin('siswa', siswa.length, 'siswa di kelas ini', '', g.wali ? '/kelas/siswa' : '')}
      ${ubin('absen', h ? `${persen(hitung('H') + hitung('T'), siswa.length)}%` : '·', h ? 'hadir hari ini' : 'absensi hari ini belum diisi', 'biru', g.wali ? '/kelas/absensi' : '')}
      ${ubin('tugas', periksa, 'jawaban perlu dinilai', periksa ? 'jingga' : 'hijau', '/kelas/tugas')}${ubin('nilai', rataan ?? '·', rataan === null ? 'belum ada nilai' : 'rata-rata kelas', 'emas', '/kelas/nilai')}</div>
    <nav class="pintas" aria-label="Pintasan">${([
      ...(g.wali ? [['/kelas/absensi', 'absen', 'Absensi']] : [['/kelas/jurnal', 'jurnal', 'Jurnal']]), ['/kelas/tugas/baru', 'tambah', 'Buat tugas'], ['/kelas/nilai', 'nilai', 'Isi nilai'], ['/kelas/materi/baru', 'materi', 'Tulis materi'],
      ['/kelas/soal/baru', 'soal', 'Buat soal'], ['/kelas/pengumuman', 'umum', 'Umumkan'], ...(g.wali ? [['/kelas/rapor', 'rapor', 'Rapor'], ['/kelas/siswa', 'siswa', 'Siswa']] : [['/kelas/jadwal', 'jadwal', 'Jadwal'], ['/kelas/catatan', 'catatan', 'Catatan']]),
    ] as [string, string, string][]).map(([x, i, n]) => html`<a href="${x}"><span class="ubin-ik">${ik(i)}</span>${n}</a>`)}</nav>
    ${g.wali && langkah.length ? kartu('Siapkan kelas', html`<ul class="daftar">${langkah.map(([x, n, k2]) => html`<li><a class="baris" href="${x}"><span class="emoji" aria-hidden="true">${ik('atur')}</span><span class="baris-isi"><b>${n}</b><small>${k2}</small></span></a></li>`)}</ul>`) : ''}
    <div class="kisi"${g.wali && langkah.length ? raw(' style="margin-top:1.1rem"') : ''}>
      <div class="l-5">${kartu('Jadwal hari ini', pelajaran.length ? html`<ol class="garis-waktu">${pelajaran.map((x) => html`<li class="${x.l ? 'jeda' : ''}${x.m <= jamKini && jamKini < x.s && sekolah ? ' kini' : ''}"><time>${x.m} – ${x.s}</time><span>${x.slug ? namaMapel(c, x.slug) : x.l}</span></li>`)}</ol>` : kosong('jadwal', sekolah ? 'Jadwal belum diisi' : 'Hari libur', sekolah ? 'Susun jadwal agar pelajaran hari ini tampil di sini.' : 'Tidak ada pelajaran hari ini.'), html`<a href="/kelas/jadwal">Semua jadwal</a>`)}</div>
      <div class="l-7">${kartu('Kehadiran hari ini', h ? donat([{ n: 'Hadir', v: hitung('H'), w: '#178a5a' }, { n: 'Terlambat', v: hitung('T'), w: '#7a58b0' }, { n: 'Sakit', v: hitung('S'), w: '#2f74c0' }, { n: 'Izin', v: hitung('I'), w: '#d08a1d' }, { n: 'Alpa', v: hitung('A'), w: '#c8402f' }], `${persen(hitung('H') + hitung('T'), siswa.length)}%`, 'hadir')
        : kosong('absen', 'Belum diisi', sekolah ? 'Absensi hari ini belum dicatat.' : 'Hari ini libur.', g.wali && sekolah ? html`<a class="tbl tbl-kecil" href="/kelas/absensi">Isi sekarang</a>` : undefined), g.wali ? html`<a href="/kelas/absensi/rekap">Rekap bulanan</a>` : '')}</div>
      <div class="l-7">${kartu('Tugas yang sedang berjalan', berjalan.length ? html`<ul class="daftar">${berjalan.sort((a, b) => a.sampai - b.sampai).slice(0, 6).map((x) => html`<li><a class="baris" href="/kelas/tugas/${x.id}"><span class="baris-isi"><b>${x.judul}</b><small>${namaMapel(c, x.mapel)}, batas ${tanggal(x.sampai)} pukul ${jamWib(x.sampai)}</small></span>${cap(`${sudah(x.id)}/${siswa.length} kumpul`, sudah(x.id) >= siswa.length ? 'hijau' : 'biru')}</a></li>`)}</ul>` : kosong('tugas', 'Tidak ada tugas berjalan', 'Buat tugas atau ujian, nilainya masuk sendiri ke buku nilai.', html`<a class="tbl tbl-kecil" href="/kelas/tugas/baru">Buat tugas</a>`), html`<a href="/kelas/tugas">Semua tugas</a>`)}</div>
      <div class="l-5">${kartu('Perlu perhatian', perhatian.length ? html`<ul class="daftar">${perhatian.slice(0, 6).map((x) => html`<li><a class="baris" href="${g.wali ? `/kelas/siswa/${x.m.id}` : '/kelas/nilai'}">${foto(x.m.nama, x.m.jk)}<span class="baris-isi"><b>${x.m.nama}</b><small>${x.sebab.join(', ')}</small></span></a></li>`)}</ul>` : kosong('centang', 'Semua berjalan baik', 'Siswa dengan banyak alpa, nilai rendah, atau tugas terlewat akan muncul di sini.'))}</div>
      <div class="l-7">${kartu('Rata-rata per mata pelajaran', rataan === null ? kosong('nilai', 'Belum ada nilai', 'Grafik muncul setelah nilai pertama diisi.') : batang(g.mapel.map((m) => { const v = baris.map((b) => b.n[m.slug]).filter((x): x is number => typeof x === 'number'); return { n: m.nama, v: v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null, batas: kkmUntuk(g.atur, m.slug) }; })), html`<a href="/kelas/nilai">Buku nilai</a>`)}</div>
      <div class="l-5">${kartu('Pengumuman terbaru', umumkan.length ? html`<ul class="daftar">${umumkan.slice(0, 4).map((x) => html`<li><div class="baris"><span class="baris-isi"><b>${x.judul}</b><small>${tanggal(x.at)}, ${x.oleh}</small></span>${x.penting ? cap('Penting', 'merah') : ''}</div></li>`)}</ul>` : kosong('umum', 'Belum ada pengumuman', 'Pengumuman tampil di beranda semua siswa.'), html`<a href="/kelas/pengumuman">Kelola</a>`)}</div>
    </div>`,
  });
});

kelasGuru.get('/panduan', (c) => {
  const wali = c.get('g').wali, langkah = PANDUAN_GURU.filter((l) => wali || !l.wali);
  return tampil(c, { aktif: '/kelas/panduan', judul: 'Panduan bersuara', semester: false, ket: 'Tekan Putar suara, lalu ikuti layarnya. Anda bisa berhenti dan melanjutkan kapan saja.', body: badanPanduan({ siapa: 'guru', langkah, suara: suaraPanduan('guru'), tautan: true }), js: ['suara.js', 'kelas-panduan.js'] });
});

/* ── data siswa ─────────────────────────────────────────────────────────── */

const acak = (n = 6) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (x) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[x % 32]).join('');
const biodata = (f: Isian): Partial<Murid> => ({
  jk: ({ L: 'L', P: 'P' } as const)[t1(f, 'jk', 1) as 'L'] ?? '', nis: t1(f, 'nis', 20), tl: t1(f, 'tl', 40), tgl: normalTanggal(t1(f, 'tgl', 30)) ?? '', ayah: t1(f, 'ayah', 60), ibu: t1(f, 'ibu', 60), hp: t1(f, 'hp', 20).replace(/[^\d+ -]/g, ''), alamat: t1(f, 'alamat', 160),
});
function periksaAkun(a: AkunKelas, n: string, s: string, nama: string, kecuali?: string): string {
  if (!nama || !nomor(n)) return 'Nama dan NISN wajib diisi.';
  const lama = a.siswa.find((m) => m.id === kecuali);
  if (s !== lama?.s && (s.length < 4 || s.length > 20)) return 'Password 4 sampai 20 karakter.';
  const sama = a.siswa.find((m) => m.id !== kecuali && nomor(m.n) === nomor(n));
  return sama ? `NISN itu sudah dipakai ${sama.nama}.` : '';
}
const formSiswa = (m?: Murid): Raw => html`<div class="form-dua">${medan('Nama lengkap', html`<input name="nama" value="${m?.nama ?? ''}" maxlength="60" required>`)}${medan('NISN', html`<input name="nisn" value="${m?.n ?? ''}" inputmode="numeric" maxlength="20" required>`)}
  ${medan('Password masuk', html`<input name="sandi" value="${m?.s ?? ''}" maxlength="20" spellcheck="false"${m ? raw(' required') : raw(' placeholder="Dibuat otomatis"')}>`, m ? '' : 'Kosongkan untuk dibuatkan otomatis.')}${medan('Jenis kelamin', pilih('jk', [['', 'Belum diisi'], ['L', 'Laki-laki'], ['P', 'Perempuan']], m?.jk))}</div>
  <details class="lipat"${m ? raw(' open') : ''}><summary>Biodata untuk rapor</summary><div class="form-dua">${medan('NIS', html`<input name="nis" value="${m?.nis ?? ''}" maxlength="20">`)}${medan('Tempat lahir', html`<input name="tl" value="${m?.tl ?? ''}" maxlength="40">`)}${medan('Tanggal lahir', html`<input type="date" name="tgl" value="${m?.tgl ?? ''}">`)}
  ${medan('Nama ayah', html`<input name="ayah" value="${m?.ayah ?? ''}" maxlength="60">`)}${medan('Nama ibu', html`<input name="ibu" value="${m?.ibu ?? ''}" maxlength="60">`)}${medan('Nomor HP orang tua', html`<input name="hp" value="${m?.hp ?? ''}" inputmode="tel" maxlength="20">`)}${medan('Alamat', html`<input name="alamat" value="${m?.alamat ?? ''}" maxlength="160">`)}</div></details>`;

async function halSiswa(c: G, galat = '', kabar?: string) {
  const g = c.get('g'), l = g.a.siswa, belum = l.filter((m) => !nomor(m.n) || !rata(m.s)).length, lp = [l.filter((m) => m.jk === 'L').length, l.filter((m) => m.jk === 'P').length];
  return tampil(c, {
    aktif: '/kelas/siswa', judul: 'Data siswa', ket: l.length ? `${l.length} siswa${lp[0]! + lp[1]! ? `, ${lp[0]} laki-laki dan ${lp[1]} perempuan` : ''}. ${belum ? `${belum} belum bisa masuk karena NISN atau password kosong.` : 'Semua sudah bisa masuk.'}` : 'Belum ada siswa di kelas ini.',
    aksi: html`<a class="tbl" href="#tambah">${ik('tambah')}Tambah siswa</a><a class="tbl tbl-garis" href="/kelas/siswa/unggah">${ik('unggah')}Unggah dari RDM</a>${l.length ? html`<a class="tbl tbl-garis" href="/kelas/siswa/unduh">${ik('unduh')}Unduh Excel</a><a class="tbl tbl-garis" href="/kelas/siswa/kartu" target="_blank" rel="noopener">${ik('cetak')}Kartu akun</a>` : ''}`,
    galat, kabar,
    body: html`${l.length ? html`<div class="saring"><input type="search" placeholder="Cari nama atau NISN" aria-label="Cari siswa" data-cari="#daftar-siswa tbody tr"></div>
      <div class="gulung"><table class="tabel" id="daftar-siswa"><thead><tr><th class="t">No</th><th class="lekat">Nama</th><th>NISN</th><th>Password</th><th>L/P</th><th>Biodata</th><th><span class="sr">Aksi</span></th></tr></thead>
      <tbody>${l.map((m, i) => { const isi = [m.nis, m.tl, m.tgl, m.ayah, m.ibu, m.hp, m.alamat].filter(Boolean).length; return html`<tr><td class="t">${i + 1}</td><td class="lekat"><a href="/kelas/siswa/${m.id}">${m.nama}</a></td><td class="angka">${m.n || cap('Belum diisi', 'merah')}</td><td><code>${m.s || '·'}</code></td><td>${m.jk || '·'}</td><td>${isi === 7 ? cap('Lengkap', 'hijau') : cap(`${isi} dari 7`, isi ? 'jingga' : '')}</td><td><a class="tbl tbl-garis tbl-kecil" href="/kelas/siswa/${m.id}">Buka</a></td></tr>`; })}</tbody></table></div>`
      : html`<div class="kartu">${kosong('siswa', 'Mulai dari daftar siswa', 'Ambil daftarnya dari RDM sekaligus, atau tambahkan satu per satu.', html`<a class="tbl" href="/kelas/siswa/unggah">${ik('unggah')}Unggah dari RDM</a>`)}</div>`}
    <section class="kartu" id="tambah" style="margin-top:1.1rem"><h2>Tambah siswa</h2><form method="post" action="/kelas/siswa" class="form" autocomplete="off">${formSiswa()}<div class="form-kaki"><button class="tbl">${ik('tambah')}Tambah siswa</button></div></form></section>`,
  }, galat ? 400 : 200);
}
kelasGuru.get('/siswa', (c) => halSiswa(c));
kelasGuru.post('/siswa', async (c) => {
  const g = c.get('g'), f = await isian(c), nama = t1(f, 'nama', 60), n = t1(f, 'nisn', 30).replace(/\D/g, '').slice(0, 20), s = t1(f, 'sandi', 20) || acak(), id = nomorBaru('m');
  const galat = await ubahKelas(c.env, g.store, g.k, (a) => { const e = periksaAkun(a, n, s, nama); if (!e) a.siswa.push({ id, n, s, nama, ...biodata(f) }); return e; });
  return galat ? halSiswa(c, galat) : kembali(c, '/kelas/siswa', 'tambah');
});
kelasGuru.get('/siswa/unduh', (c) => {
  const g = c.get('g');
  return unduhXlsx(`data-siswa-${g.k}`, [{ nama: 'Siswa', judul: `DATA SISWA ${labelKelas(g.k).toUpperCase()}`, kepala: ['No', 'Nama', 'NISN', 'Password', 'L/P', 'NIS', 'Tempat lahir', 'Tanggal lahir', 'Ayah', 'Ibu', 'HP', 'Alamat'], lebar: [5, 32, 14, 12, 6, 10, 16, 14, 22, 22, 16, 40],
    baris: g.a.siswa.map((m, i) => [i + 1, m.nama, m.n, m.s, m.jk, m.nis, m.tl, m.tgl, m.ayah, m.ibu, m.hp, m.alamat]) }]);
});
kelasGuru.get('/siswa/contoh', () => unduhXlsx('contoh-daftar-siswa', [{ nama: 'Siswa', kepala: ['Nama', 'NISN', 'Password', 'L/P', 'NIS', 'Tempat lahir', 'Tanggal lahir', 'Ayah', 'Ibu', 'HP', 'Alamat'], lebar: [32, 14, 12, 6, 10, 16, 14, 22, 22, 16, 40], baris: [], kosong: 40 }]));
kelasGuru.get('/siswa/kartu', async (c) => c.html(kartuAkunCetak(c.get('g').a.siswa, labelKelas(c.get('g').k), c.get('g').unit?.nama ?? '', new URL(c.req.url).host), 200, { 'cache-control': 'no-store' }));

const kelasIni = (c: G) => labelKelas(c.get('g').k).replace(/^Kelas /, 'kelas ');
async function halUnggah(c: G, galat = '', tempel = '') {
  return tampil(c, { aktif: '/kelas/siswa', judul: 'Masukkan data siswa', ket: 'Pilih salah satu cara. Siswa yang sudah ada diperbarui, yang baru ditambahkan, dan tidak ada yang dihapus.', kembali: ['/kelas/siswa', 'Data siswa'], galat, body: html`<div class="kisi"><div class="l-7">
    <section class="kartu"><div class="kartu-kepala"><h2>Unggah berkas dari RDM</h2></div><form method="post" action="/kelas/siswa/unggah" enctype="multipart/form-data" class="form">
      ${medan('Berkas daftar siswa', html`<input type="file" name="berkas" accept=".xlsx,.xls,.csv,.txt,.html,.htm,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" required>`, 'Excel (.xlsx atau .xls) atau CSV, langsung dari RDM tanpa diubah.')}<div class="form-kaki"><button class="tbl">${ik('unggah')}Unggah dan tampilkan</button><a class="tbl tbl-garis" href="/kelas/siswa/contoh">${ik('unduh')}Contoh kosong</a></div></form></section>
    <section class="kartu"><div class="kartu-kepala"><h2>Atau tempel tabelnya</h2></div><form method="post" action="/kelas/siswa/unggah" class="form">
      ${medan('Tabel siswa yang disalin dari RDM atau Excel', html`<textarea name="tempel" rows="7" maxlength="60000" spellcheck="false" autocapitalize="off" required>${tempel}</textarea>`, 'Salin dari judul kolom sampai siswa terakhir, lalu tempel di sini.')}<div class="form-kaki"><button class="tbl">${ik('centang')}Baca dan tampilkan</button></div></form></section></div>
    <div class="l-5"><section class="kartu"><h2>Mengambil daftar dari RDM</h2><ol class="urut"><li>Masuk ke RDM madrasah, buka menu Siswa, lalu Data siswa.</li><li>Pilih tingkat dan ${kelasIni(c)}.</li><li>Unduh daftarnya sebagai Excel. Bila tidak ada tombol unduh, blok tabelnya, salin, lalu tempel di halaman ini.</li></ol></section>
      <section class="kartu"><h2>Yang dikenali sendiri</h2><p>Nama, NISN, NIS, jenis kelamin, tempat dan tanggal lahir, ayah, ibu, nomor HP, alamat, dan password.</p><p>Password yang kosong dibuatkan otomatis. Siswa kelas lain di berkas yang sama tidak ikut masuk.</p></section>
      <section class="kartu"><h2>Mengetik sendiri</h2><p>Untuk siswa pindahan atau yang terlewat.</p><a class="tbl tbl-garis tbl-kecil" href="/kelas/siswa#tambah">${ik('tambah')}Tambah satu siswa</a></section></div></div>` }, galat ? 400 : 200);
}
kelasGuru.get('/siswa/unggah', (c) => halUnggah(c));
kelasGuru.post('/siswa/unggah', async (c) => {
  const g = c.get('g'), isi = await isian(c), f = berkasDari(isi, 'berkas')[0], tempel = t(isi, 'tempel', 60_000);
  if (!f && !tempel) return halUnggah(c, 'Pilih berkasnya dulu, atau tempel tabelnya.');
  if (f && f.size > 4 * 1024 * 1024) return halUnggah(c, 'Berkas terlalu besar. Cukup daftar siswanya saja.');
  let h: ReturnType<typeof susunDaftar>;
  try { h = susunDaftar(f ? await bacaBerkasDaftar(await f.arrayBuffer()) : [{ nama: 'Tempel', baris: bacaTeks(tempel) }], jenjangKelas(g.k) === 'mi' ? tingkatKelas(g.k) : 0); } catch { return halUnggah(c, 'Berkas tidak bisa dibaca. Simpan ulang sebagai .xlsx, atau tempel tabelnya.', tempel); }
  if (h.galat) return halUnggah(c, h.galat, tempel);
  let tambah = 0, ubah = 0;
  const galat = await ubahKelas(c.env, g.store, g.k, (a) => {
    tambah = 0; ubah = 0;
    for (const x of h.siswa) {
      const sama = (m: Murid) => m.nama.toLowerCase() === x.nama.toLowerCase();
      const lama = a.siswa.find((m) => (nomor(x.n) && nomor(m.n) ? nomor(m.n) === nomor(x.n) : sama(m)));
      const bawa = Object.fromEntries(Object.entries(x).filter(([, v]) => v)) as Partial<Murid>;
      if (bawa.s && bawa.s.length < 4) delete bawa.s;
      if (lama) { Object.assign(lama, bawa); ubah += 1; } else { a.siswa.push({ id: nomorBaru('m'), n: '', s: acak(), nama: x.nama, ...bawa }); tambah += 1; }
    }
    return '';
  });
  return galat ? halUnggah(c, galat) : c.redirect(`/kelas/siswa/selesai?t=${tambah}&u=${ubah}&l=${h.lain}&k=${h.kolom.join('.')}`, 303);
});
kelasGuru.get('/siswa/selesai', (c) => {
  const n = (x: string) => Math.min(999, Number(c.req.query(x)) || 0), kolom = (c.req.query('k') ?? '').split('.').map((x) => (Object.hasOwn(SEBUT, x) ? SEBUT[x as keyof typeof SEBUT] : '')).filter(Boolean);
  const hasil = [n('t') ? `${n('t')} siswa ditambahkan` : '', n('u') ? `${n('u')} siswa diperbarui` : ''].filter(Boolean).join(' dan ');
  return halSiswa(c, '', `${hasil || 'Tidak ada yang berubah'}.${kolom.length ? ` Kolom yang terbaca: ${kolom.join(', ')}.` : ''}${n('l') ? ` ${n('l')} siswa kelas lain tidak ikut.` : ''} Tekan Kartu akun untuk membagikan NISN dan password kepada siswa.`);
});

async function detailSiswa(c: G, galat = ''): Promise<Response> {
  const g = c.get('g'), m = cariMurid(g, c.req.param('id') ?? '');
  if (!m) return tidakAdaKelas(c, '/kelas/siswa');
  const [absen, kolom, tugas, kumpul, catatan, latihan] = await Promise.all([g.store.get<Absen>(kAbsen(g.k, g.p.id)), kolomKelas(g), tugasKelas(g), kumpulKelas(g), ambilLarik<Catatan>(g.store, kCatatan(g.k, g.p.id)), nomor(m.n) ? riwayatSiswa(g.store, idBelajar(g.k, m.n)) : []]);
  const b = leger(g.a.siswa, g.semua, kolom, g.atur).find((x) => x.m.id === m.id)!, r = rekapAbsen(absen, m.id), wajib = tugas.filter((x) => x.st === 'tayang' && x.dari < Date.now()), kirim = wajib.filter((x) => { const y = kumpul.get(`${m.id}/${x.id}`); return y && y.st !== 'mulai'; });
  const milik = catatan.filter((x) => x.mid === m.id);
  return tampil(c, {
    aktif: '/kelas/siswa', judul: m.nama, kembali: ['/kelas/siswa', 'Data siswa'], ket: `NISN ${m.n || 'belum diisi'}${m.nis ? `, NIS ${m.nis}` : ''}`, galat,
    aksi: html`<a class="tbl" href="/kelas/rapor/${m.id}">${ik('rapor')}Rapor</a><a class="tbl tbl-garis" href="/kelas/pesan/${m.id}">${ik('pesan')}Kirim pesan</a>`,
    body: html`<div class="ubin-baris">${ubin('nilai', b.rata ?? '·', b.rata === null ? 'belum ada nilai' : `rata-rata, peringkat ${b.rank} dari ${g.a.siswa.length}`, 'emas')}${ubin('absen', r.persen === null ? '·' : `${r.persen}%`, `hadir, ${r.S} sakit, ${r.I} izin, ${r.A} alpa`, 'biru')}
      ${ubin('tugas', `${kirim.length}/${wajib.length}`, 'tugas dikumpulkan')}${ubin('latihan', latihan.length, latihan.length ? `latihan, rata-rata ${Math.round(latihan.reduce((a, x) => a + x.v, 0) / latihan.length)}` : 'latihan mandiri', 'hijau')}</div>
    <div class="kisi"><div class="l-7">${kartu('Nilai per mata pelajaran', batang(g.semua.map((x) => ({ n: x.nama, v: b.n[x.slug] ?? null, batas: kkmUntuk(g.atur, x.slug) }))))}</div>
      <div class="l-5">${kartu('Catatan', milik.length ? html`<ul class="daftar">${milik.slice(0, 8).map((x) => html`<li><div class="baris"><span class="baris-isi"><b>${x.isi}</b><small>${tanggal(x.tgl)}, ${x.oleh}</small></span>${cap(`${x.poin > 0 ? '+' : ''}${x.poin}`, x.j === 'prestasi' ? 'hijau' : 'merah')}</div></li>`)}</ul>` : kosong('catatan', 'Belum ada catatan', 'Prestasi dan pembinaan siswa ini tampil di sini.'), html`<a href="/kelas/catatan?siswa=${m.id}#tulis">Tulis catatan</a>`)}</div>
      <div><section class="kartu"><h2>Data dan akun</h2><form method="post" action="/kelas/siswa/${m.id}" class="form" autocomplete="off">${formSiswa(m)}<div class="form-kaki"><button class="tbl" name="aksi" value="simpan">Simpan perubahan</button></div></form>
        <details class="lipat"><summary style="color:var(--merah)">Hapus siswa</summary><form method="post" action="/kelas/siswa/${m.id}"><p>${m.nama} tidak bisa masuk lagi dan hilang dari absensi, nilai, dan rapor kelas ini.</p><button class="tbl tbl-bahaya" name="aksi" value="hapus">${ik('hapus')}Ya, hapus ${m.nama}</button></form></details></section></div></div>`,
  }, galat ? 400 : 200);
}
kelasGuru.get('/siswa/:id', (c) => detailSiswa(c));
kelasGuru.post('/siswa/:id', async (c) => {
  const g = c.get('g'), f = await isian(c), id = c.req.param('id'), hapus = f.aksi === 'hapus';
  const galat = await ubahKelas(c.env, g.store, g.k, (a) => {
    const i = a.siswa.findIndex((m) => m.id === id);
    if (i < 0) return 'Siswa tidak ditemukan. Muat ulang halaman.';
    if (hapus) { a.siswa.splice(i, 1); return ''; }
    const nama = t1(f, 'nama', 60), n = t1(f, 'nisn', 30).replace(/\D/g, '').slice(0, 20), s = t1(f, 'sandi', 20), e = periksaAkun(a, n, s, nama, id);
    if (!e) Object.assign(a.siswa[i]!, { n, s, nama, ...biodata(f) });
    return e;
  });
  return galat ? detailSiswa(c, galat) : kembali(c, hapus ? '/kelas/siswa' : `/kelas/siswa/${id}`, hapus ? 'hapus' : 'simpan');
});

/* ── data guru ──────────────────────────────────────────────────────────── */

const formGuru = (c: G, x?: GuruMapel): Raw => { const g = c.get('g'); return html`<div class="form-dua">${medan('Nama guru', html`<input name="nama" value="${x?.nama ?? ''}" maxlength="60" required>`)}${medan('PIN masuk (6 angka)', html`<input name="pin" value="${x?.pin ?? ''}" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="off"${x ? raw(' required') : raw(' placeholder="Dibuat otomatis"')}>`, 'Berikan langsung kepada gurunya.')}
  ${medan('NIP atau NUPTK', html`<input name="nip" value="${x?.nip ?? ''}" maxlength="30">`, 'Boleh kosong.')}${medan('Nomor HP', html`<input name="hp" value="${x?.hp ?? ''}" inputmode="tel" maxlength="20">`, 'Boleh kosong.')}</div>
  <fieldset style="border:0;margin:0;padding:0"><legend class="medan" style="padding:0;margin-bottom:.5rem"><span>Mata pelajaran yang diajar</span></legend><div class="lempeng">${g.semua.map((m) => html`<label><input type="checkbox" name="mapel" value="${m.slug}"${x?.mapel.includes(m.slug) ? raw(' checked') : ''}>${m.nama}</label>`)}</div></fieldset>`; };
async function halGuru(c: G, galat = '') {
  const g = c.get('g'), l = g.a.guru ?? [], tanpa = g.semua.filter((m) => !l.some((x) => x.mapel.includes(m.slug)));
  return tampil(c, {
    aktif: '/kelas/guru', judul: 'Data guru', semester: false, galat, ket: 'Wali kelas mengelola semuanya. Guru mata pelajaran masuk dengan PIN sendiri dan hanya membuka materi, tugas, soal, jurnal, dan nilai pelajarannya.',
    body: html`<div class="kisi"><div class="l-7"><section class="kartu"><ul class="daftar"><li><div class="baris">${foto(g.namaWali)}<span class="baris-isi"><b>${g.namaWali}</b><small>${tanpa.length === g.semua.length ? 'Mengajar semua mata pelajaran' : tanpa.length ? `Mengajar ${tanpa.map((m) => m.nama).join(', ')}` : 'Semua mata pelajaran sudah ada gurunya'}</small></span>${cap('Wali kelas', 'emas')}</div></li>
      ${l.map((x) => html`<li><details class="lipat" style="border:0;margin:0"><summary style="padding:.75rem 0">${foto(x.nama)}<span class="baris-isi"><b>${x.nama}</b><small>${x.mapel.map((s) => namaMapel(c, s)).join(', ') || 'Belum ada mata pelajaran'}</small></span></summary><form method="post" action="/kelas/guru" class="form" style="padding:0 0 1rem"><input type="hidden" name="id" value="${x.id}">${formGuru(c, x)}<div class="form-kaki"><button class="tbl" name="aksi" value="ubah">Simpan</button><button class="tbl tbl-bahaya dorong" name="aksi" value="hapus" formnovalidate data-yakin="Hapus ${x.nama}? PIN-nya langsung tidak berlaku.">${ik('hapus')}Hapus</button></div></form></details></li>`)}</ul></section></div>
      <div class="l-5"><section class="kartu"><h2>Tambah guru mata pelajaran</h2><form method="post" action="/kelas/guru" class="form">${formGuru(c)}<div class="form-kaki"><button class="tbl" name="aksi" value="tambah">${ik('tambah')}Tambah guru</button></div></form></section></div></div>`,
  }, galat ? 400 : 200);
}
kelasGuru.get('/guru', (c) => halGuru(c));
kelasGuru.post('/guru', async (c) => {
  const g = c.get('g'), f = await isian(c), aksi = t1(f, 'aksi'), id = t1(f, 'id', 40), nama = t1(f, 'nama', 60);
  const pin = t1(f, 'pin', 6) || Array.from(crypto.getRandomValues(new Uint8Array(6)), (x) => x % 10).join(''), mapel = banyak(f, 'mapel').filter((x) => g.semua.some((m) => m.slug === x));
  const galat = await ubahKelas(c.env, g.store, g.k, (a) => {
    const l = (a.guru ??= []), i = l.findIndex((x) => x.id === id);
    if (aksi !== 'tambah' && i < 0) return 'Guru tidak ditemukan. Muat ulang halaman.';
    if (aksi === 'hapus') { l.splice(i, 1); return ''; }
    if (!nama) return 'Nama guru wajib diisi.';
    if (!/^\d{6}$/.test(pin)) return 'PIN harus 6 angka.';
    if (pin === PIN_AWAL) return 'PIN itu dipakai sebagai PIN awal. Pilih PIN lain.';
    if (l.some((x) => x.id !== id && x.pin === pin) || a.pin === pin) return 'PIN itu sudah dipakai. Pilih PIN lain.';
    if (!mapel.length) return 'Pilih paling sedikit satu mata pelajaran.';
    const isi = { nama, pin, mapel, nip: t1(f, 'nip', 30), hp: t1(f, 'hp', 20) };
    if (i < 0) l.push({ id: nomorBaru('g'), ...isi }); else Object.assign(l[i]!, isi);
    return '';
  });
  return galat ? halGuru(c, galat) : kembali(c, '/kelas/guru', aksi === 'tambah' ? 'tambah' : aksi === 'hapus' ? 'hapus' : 'simpan');
});

/* ── absensi ────────────────────────────────────────────────────────────── */

const geser = (tgl: string, n: number) => new Date(Date.parse(`${tgl}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const TANDA: Hadir[] = ['H', 'T', 'S', 'I', 'A'];
/** Tanggal masuk semester itu: Juli–Desember ganjil, Januari–Juni genap. */
const dalamPeriode = (c: G, tgl: string) => { const p = c.get('g').p, [y, m] = tgl.split('-').map(Number) as [number, number], th = Number(p.tahun.slice(0, 4)); return p.semester === 'ganjil' ? y === th && m >= 7 : y === th + 1 && m <= 6; };
const tanggalAwal = (c: G) => { const kini = hariIni(), p = c.get('g').p, th = Number(p.tahun.slice(0, 4)); return dalamPeriode(c, kini) ? kini : p.semester === 'ganjil' ? `${th}-12-01` : `${th + 1}-06-01`; };
const tabAbsen = (kini: string) => html`<nav class="tab">${[['/kelas/absensi', 'Absen harian'], ['/kelas/absensi/rekap', 'Rekap bulanan']].map(([h, n]) => html`<a href="${h}"${h === kini ? raw(' aria-current="page"') : ''}>${n}</a>`)}</nav>`;

kelasGuru.get('/absensi', async (c) => {
  const g = c.get('g'), q = c.req.query('tgl') ?? '', tgl = TGL.test(q) ? q : tanggalAwal(c), h = (await g.store.get<Absen>(kAbsen(g.k, g.p.id)))?.h[tgl], libur = !g.atur.hari.includes(hariKe(tgl)), luar = !dalamPeriode(c, tgl), depan = tgl > hariIni();
  return tampil(c, {
    aktif: '/kelas/absensi', judul: 'Absensi', ket: h ? `Sudah dicatat pukul ${jamWib(h.at)}${h.oleh ? ` oleh ${h.oleh}` : ''}. Ubah bila perlu lalu simpan lagi.` : 'Semua ditandai hadir. Ubah yang tidak hadir saja, lalu simpan.',
    body: html`${tabAbsen('/kelas/absensi')}
    <form class="saring" method="get" action="/kelas/absensi"><a href="?tgl=${geser(tgl, -1)}" aria-label="Hari sebelumnya">${ik('panah')}</a><label><span class="sr">Tanggal</span><input type="date" name="tgl" value="${tgl}" data-kirim-langsung style="width:auto"></label><noscript><button class="tbl tbl-kecil">Buka</button></noscript><a href="?tgl=${geser(tgl, 1)}" aria-label="Hari berikutnya" style="transform:scaleX(-1)">${ik('panah')}</a><b>${tanggal(tgl, true)}</b>${h ? cap('Tercatat', 'hijau') : ''}</form>
    ${luar ? html`<p class="kabar kabar-info">${ik('awas')}<span>Tanggal ini di luar ${g.p.nama}. Ganti semester di bilah atas.</span></p>` : depan ? html`<p class="kabar kabar-info">${ik('awas')}<span>Tanggal ini belum tiba.</span></p>` : !g.a.siswa.length ? html`<div class="kartu">${kosong('siswa', 'Belum ada siswa', 'Isi data siswa dulu.', html`<a class="tbl" href="/kelas/siswa">Data siswa</a>`)}</div>` : html`
    ${libur && !h ? html`<p class="kabar kabar-info">${ik('awas')}<span>${NAMA_HARI[hariKe(tgl)]} bukan hari sekolah. Simpan hanya bila kelas tetap masuk.</span></p>` : ''}
    <form method="post" action="/kelas/absensi" data-absen><input type="hidden" name="tgl" value="${tgl}">
      <ul class="absen">${g.a.siswa.map((m, i) => { const v = h?.s[m.id] ?? 'H'; return html`<li>${foto(m.nama, m.jk)}<span class="baris-isi"><b>${m.nama}</b><small>Nomor ${i + 1}</small></span><span class="hadir" role="radiogroup" aria-label="Kehadiran ${m.nama}">${TANDA.map((x) => html`<label title="${NAMA_HADIR[x]}"><input type="radio" name="s-${m.id}" value="${x}"${x === v ? raw(' checked') : ''} aria-label="${NAMA_HADIR[x]}"><span class="h-${x}" aria-hidden="true">${x}</span></label>`)}</span>
        <input class="ket" name="c-${m.id}" value="${h?.c?.[m.id] ?? ''}" maxlength="100" placeholder="Keterangan" aria-label="Keterangan ${m.nama}"${v === 'H' && !h?.c?.[m.id] ? raw(' data-sembunyi') : ''}></li>`; })}</ul>
      <div class="lekat-bawah"><span data-hitung-absen class="angka"></span><button type="button" class="tbl tbl-garis tbl-kecil" data-semua-hadir hidden>Semua hadir</button><button class="tbl dorong">${ik('centang')}Simpan absensi</button></div></form>
    ${h ? html`<details class="lipat"><summary style="color:var(--merah)">Hapus absensi tanggal ini</summary><form method="post" action="/kelas/absensi"><input type="hidden" name="tgl" value="${tgl}"><p>Pakai bila tanggal ini ternyata libur. Hitungan kehadiran semua siswa ikut menyesuaikan.</p><button class="tbl tbl-bahaya" name="aksi" value="hapus">Hapus absensi ${tanggal(tgl)}</button></form></details>` : ''}`}`,
  });
});
kelasGuru.post('/absensi', async (c) => {
  const g = c.get('g'), f = await isian(c), tgl = t1(f, 'tgl', 10), hapus = f.aksi === 'hapus';
  if (!TGL.test(tgl) || !dalamPeriode(c, tgl) || tgl > hariIni()) return c.redirect('/kelas/absensi', 303);
  await g.store.cas<Absen>(kAbsen(g.k, g.p.id), (d) => {
    const x = d ?? { h: {} };
    if (hapus) { delete x.h[tgl]; return x; }
    const s: Absen['h'][string]['s'] = {}, ket: Record<string, string> = {};
    for (const m of g.a.siswa) { const v = t1(f, `s-${m.id}`, 1) as Hadir, k = t1(f, `c-${m.id}`, 100); if (v !== 'H' && TANDA.includes(v)) s[m.id] = v as 'S'; if (k) ket[m.id] = k; }
    x.h[tgl] = { s, ...(Object.keys(ket).length ? { c: ket } : {}), at: Date.now(), oleh: g.nama };
    return x;
  }, 'Absensi');
  return kembali(c, `/kelas/absensi?tgl=${tgl}`, hapus ? 'hapus' : 'simpan');
});

const bulanPeriode = (c: G): string[] => { const p = c.get('g').p, th = Number(p.tahun.slice(0, 4)); return (p.semester === 'ganjil' ? [7, 8, 9, 10, 11, 12] : [1, 2, 3, 4, 5, 6]).map((m) => `${p.semester === 'ganjil' ? th : th + 1}-${String(m).padStart(2, '0')}`); };
const namaBulan = (b: string) => tanggal(`${b}-01`).replace(/^1 /, '');
async function dataRekap(c: G) {
  const g = c.get('g'), semua = bulanPeriode(c), q = c.req.query('bulan') ?? '', kini = hariIni().slice(0, 7), bulan = semua.includes(q) ? q : semua.includes(kini) ? kini : semua[semua.length - 1]!;
  const absen = await g.store.get<Absen>(kAbsen(g.k, g.p.id)), hari = Object.keys(absen?.h ?? {}).filter((x) => x.startsWith(bulan)).sort();
  return { semua, bulan, absen, hari, baris: g.a.siswa.map((m) => ({ m, tanda: hari.map((x): Hadir => absen!.h[x]!.s[m.id] ?? 'H'), r: rekapAbsen(absen, m.id, bulan), total: rekapAbsen(absen, m.id) })) };
}
kelasGuru.get('/absensi/rekap', async (c) => {
  const g = c.get('g'), d = await dataRekap(c);
  return tampil(c, {
    aktif: '/kelas/absensi', judul: 'Rekap absensi', ket: `${namaBulan(d.bulan)}, ${d.hari.length} hari tercatat.`, aksi: d.hari.length ? html`<a class="tbl tbl-garis" href="/kelas/absensi/unduh?bulan=${d.bulan}">${ik('unduh')}Excel</a><a class="tbl tbl-garis" href="/kelas/absensi/cetak?bulan=${d.bulan}" target="_blank" rel="noopener">${ik('cetak')}Cetak</a>` : undefined,
    body: html`${tabAbsen('/kelas/absensi/rekap')}<nav class="tab" aria-label="Bulan">${d.semua.map((b) => html`<a href="?bulan=${b}"${b === d.bulan ? raw(' aria-current="page"') : ''}>${namaBulan(b).split(' ')[0]}</a>`)}</nav>
    ${d.hari.length ? html`<div class="gulung"><table class="tabel"><thead><tr><th class="lekat">Nama</th>${d.hari.map((x) => html`<th class="t"><a href="/kelas/absensi?tgl=${x}" title="${tanggal(x, true)}">${Number(x.slice(8))}</a></th>`)}<th class="t">S</th><th class="t">I</th><th class="t">A</th><th class="t">Hadir</th><th class="t">Semester</th></tr></thead>
      <tbody>${d.baris.map((b) => html`<tr><td class="lekat"><a href="/kelas/siswa/${b.m.id}">${b.m.nama}</a></td>${b.tanda.map((x) => html`<td class="t">${x === 'H' ? raw('<span style="color:var(--redup)">•</span>') : cap(x, ({ S: 'biru', I: 'jingga', A: 'merah', T: 'emas' } as const)[x])}</td>`)}<td class="t">${b.r.S}</td><td class="t">${b.r.I}</td><td class="t">${b.r.A}</td><td class="t akhir">${b.r.persen}%</td><td class="t">${b.total.persen}%</td></tr>`)}</tbody></table></div>
      <p class="kunci-warna">${TANDA.map((x) => html`<span><b>${x === 'H' ? '•' : x}</b> ${NAMA_HADIR[x]}</span>`)}</p>` : html`<div class="kartu">${kosong('absen', 'Belum ada catatan', `Tidak ada absensi di ${namaBulan(d.bulan)} untuk ${labelKelas(g.k)}.`)}</div>`}`,
  });
});
kelasGuru.get('/absensi/unduh', async (c) => {
  const g = c.get('g'), d = await dataRekap(c);
  return unduhXlsx(`absensi-${g.k}-${d.bulan}`, [{ nama: namaBulan(d.bulan), judul: `ABSENSI ${labelKelas(g.k).toUpperCase()} ${namaBulan(d.bulan).toUpperCase()}`, kepala: ['No', 'Nama', ...d.hari.map((x) => String(Number(x.slice(8)))), 'Hadir', 'Terlambat', 'Sakit', 'Izin', 'Alpa', 'Persen'], lebar: [5, 32, ...d.hari.map(() => 4), 8, 10, 8, 8, 8, 9], baris: d.baris.map((b, i) => [i + 1, b.m.nama, ...b.tanda, b.r.H, b.r.T, b.r.S, b.r.I, b.r.A, b.r.persen ?? '']) }]);
});
kelasGuru.get('/absensi/cetak', async (c) => { const g = c.get('g'), d = await dataRekap(c); return c.html(rekapAbsenCetak({ ...(await kopKelas(c)), judul: labelKelas(g.k), bulan: namaBulan(d.bulan), hari: d.hari, baris: d.baris }), 200, { 'cache-control': 'no-store' }); });

/* ── jadwal ─────────────────────────────────────────────────────────────── */

kelasGuru.get('/jadwal', async (c) => {
  const g = c.get('g'), j = await g.store.get<Jadwal>(kJadwal(g.k)), ubah = g.wali && c.req.query('ubah') === '1', x = j ?? jadwalAwal(g.k), hari = g.atur.hari;
  if (ubah) {
    const baris = [...x.jam, ...Array.from({ length: 3 }, () => ({ m: '', s: '', l: '' }))], opsi: [string, string][] = [['', '–'], ...g.semua.map((m) => [m.slug, m.nama] as [string, string])];
    return tampil(c, { aktif: '/kelas/jadwal', judul: 'Ubah jadwal', semester: false, kembali: ['/kelas/jadwal', 'Jadwal'], ket: 'Isi kolom Kegiatan bersama untuk istirahat atau shalat; baris itu berlaku di semua hari. Kosongkan jam untuk menghapus baris.', body: html`<form method="post" action="/kelas/jadwal"><div class="gulung"><table class="tabel jadwal"><thead><tr><th>Mulai</th><th>Selesai</th><th>Kegiatan bersama</th>${hari.map((h) => html`<th>${NAMA_HARI[h]}</th>`)}</tr></thead>
      <tbody>${baris.map((b, i) => html`<tr><td><input type="time" name="m-${i}" value="${b.m}" aria-label="Mulai baris ${i + 1}"></td><td><input type="time" name="s-${i}" value="${b.s}" aria-label="Selesai baris ${i + 1}"></td><td><input name="l-${i}" value="${b.l ?? ''}" maxlength="30" aria-label="Kegiatan bersama baris ${i + 1}"></td>${hari.map((h) => html`<td>${pilih(`h-${h}-${i}`, opsi, x.h[h]?.[i] ?? '', `aria-label="${NAMA_HARI[h]} baris ${i + 1}"`)}</td>`)}</tr>`)}</tbody></table></div>
      <input type="hidden" name="n" value="${baris.length}"><div class="lekat-bawah"><a class="tbl tbl-garis" href="/kelas/jadwal">Batal</a><button class="tbl dorong">Simpan jadwal</button></div></form>` });
  }
  const isi = hari.some((h) => pelajaranHari(j, h).length);
  return tampil(c, { aktif: '/kelas/jadwal', judul: 'Jadwal pelajaran', semester: false, ket: isi ? 'Tampil juga di beranda siswa.' : undefined, aksi: g.wali ? html`<a class="tbl" href="/kelas/jadwal?ubah=1">${ik('ubah')}${isi ? 'Ubah jadwal' : 'Susun jadwal'}</a>` : undefined, body: isi ? tabelJadwal(j!, hari, g.semua) : html`<div class="kartu">${kosong('jadwal', 'Jadwal belum disusun', g.wali ? 'Jam pelajaran sudah disiapkan. Tinggal pilih mata pelajaran tiap hari.' : 'Wali kelas belum menyusun jadwal.')}</div>` });
});
export const tabelJadwal = (j: Jadwal, hari: number[], mapel: { slug: string; nama: string; kel: string }[]): Raw => html`<div class="gulung"><table class="tabel jadwal"><thead><tr><th>Jam</th>${hari.map((h) => html`<th>${NAMA_HARI[h]}</th>`)}</tr></thead><tbody>${j.jam.map((x, i) => x.l
  ? html`<tr class="istirahat"><td class="angka">${x.m} – ${x.s}</td><td colspan="${hari.length}">${x.l}</td></tr>`
  : html`<tr><td class="angka">${x.m} – ${x.s}</td>${hari.map((h) => { const m = mapel.find((y) => y.slug === j.h[h]?.[i]); return html`<td>${m ? html`<span class="sel kel-${m.kel}">${m.nama}</span>` : ''}</td>`; })}</tr>`)}</tbody></table></div>`;
kelasGuru.post('/jadwal', async (c) => {
  const g = c.get('g');
  if (!g.wali) return c.redirect('/kelas/jadwal', 303);
  const f = await isian(c), n = Math.min(20, Number(t1(f, 'n', 3)) || 0), jam = /^([01]\d|2[0-3]):[0-5]\d$/;
  const baris = Array.from({ length: n }, (_, i) => ({ m: t1(f, `m-${i}`, 5), s: t1(f, `s-${i}`, 5), l: t1(f, `l-${i}`, 30), h: Object.fromEntries(g.atur.hari.map((h) => [h, t1(f, `h-${h}-${i}`, 60)])) })).filter((b) => jam.test(b.m) && jam.test(b.s) && b.m < b.s).sort((a, b) => a.m.localeCompare(b.m));
  await g.store.put(kJadwal(g.k), { jam: baris.map((b) => ({ m: b.m, s: b.s, ...(b.l ? { l: b.l } : {}) })), h: Object.fromEntries(g.atur.hari.map((h) => [h, baris.map((b) => (!b.l && g.semua.some((m) => m.slug === b.h[h]) ? b.h[h]! : ''))])) } satisfies Jadwal);
  return kembali(c, '/kelas/jadwal');
});

/* ── jurnal mengajar ────────────────────────────────────────────────────── */

const formJurnal = (c: G, x?: Jurnal): Raw => { const g = c.get('g'); return html`<div class="form-dua">${medan('Tanggal', html`<input type="date" name="tgl" value="${x?.tgl ?? tanggalAwal(c)}" required>`)}${medan('Mata pelajaran', pilih('mapel', g.mapel.map((m) => [m.slug, m.nama]), x?.mapel))}${medan('Jam ke', html`<input name="jam" value="${x?.jam ?? ''}" maxlength="20" placeholder="1 sampai 2">`)}</div>
  ${medan('Materi yang diajarkan', html`<textarea name="materi" maxlength="600" required>${x?.materi ?? ''}</textarea>`)}${medan('Catatan kelas', html`<textarea name="catatan" maxlength="600">${x?.catatan ?? ''}</textarea>`, 'Hambatan, tindak lanjut, atau siswa yang perlu dibantu. Boleh kosong.')}`; };
kelasGuru.get('/jurnal', async (c) => {
  const g = c.get('g'), l = (await ambilLarik<Jurnal>(g.store, kJurnal(g.k, g.p.id))).filter((x) => g.wali || g.mapel.some((m) => m.slug === x.mapel)).sort((a, b) => b.tgl.localeCompare(a.tgl) || b.id.localeCompare(a.id));
  return tampil(c, {
    aktif: '/kelas/jurnal', judul: 'Jurnal mengajar', ket: l.length ? `${l.length} catatan di ${g.p.nama}.` : 'Catat materi setiap kali selesai mengajar, lalu unduh untuk laporan.', aksi: l.length ? html`<a class="tbl tbl-garis" href="/kelas/jurnal/unduh">${ik('unduh')}Excel</a>` : undefined,
    body: !g.mapel.length ? html`<div class="kartu">${kosong('jurnal', 'Belum ada mata pelajaran', 'Minta wali kelas memilihkan mata pelajaran untuk Anda.')}</div>` : html`<div class="kisi"><div class="l-5"><section class="kartu"><h2>Tulis jurnal</h2><form method="post" action="/kelas/jurnal" class="form">${formJurnal(c)}<div class="form-kaki"><button class="tbl" name="aksi" value="tambah">Simpan jurnal</button></div></form></section></div>
      <div class="l-7"><section class="kartu">${l.length ? html`<ul class="daftar">${l.slice(0, 120).map((x) => html`<li><details class="lipat" style="border:0;margin:0"><summary style="padding:.75rem 0"><span class="baris-isi"><b>${namaMapel(c, x.mapel)}</b><small>${tanggal(x.tgl, true)}${x.jam ? `, jam ke ${x.jam}` : ''}, ${x.oleh}</small><small style="color:var(--tinta)">${x.materi}</small>${x.catatan ? html`<small>${x.catatan}</small>` : ''}</span></summary><form method="post" action="/kelas/jurnal" class="form" style="padding:0 0 1rem"><input type="hidden" name="id" value="${x.id}">${formJurnal(c, x)}<div class="form-kaki"><button class="tbl" name="aksi" value="ubah">Simpan</button><button class="tbl tbl-bahaya dorong" name="aksi" value="hapus" formnovalidate data-yakin="Hapus jurnal ini?">Hapus</button></div></form></details></li>`)}</ul>` : kosong('jurnal', 'Belum ada jurnal', 'Jurnal pertama Anda akan muncul di sini.')}</section></div></div>`,
  });
});
kelasGuru.post('/jurnal', async (c) => {
  const g = c.get('g'), f = await isian(c), aksi = t1(f, 'aksi'), id = t1(f, 'id', 40), mapel = t1(f, 'mapel', 60), boleh = (s: string) => g.mapel.some((m) => m.slug === s);
  const isi = { tgl: t1(f, 'tgl', 10), jam: t1(f, 'jam', 20), mapel, materi: t(f, 'materi', 600), catatan: t(f, 'catatan', 600), oleh: g.nama };
  if (aksi !== 'hapus' && (!TGL.test(isi.tgl) || !boleh(mapel) || !isi.materi)) return c.redirect('/kelas/jurnal', 303);
  await ubahLarik<Jurnal>(g.store, kJurnal(g.k, g.p.id), (l) => (aksi === 'tambah' ? [{ id: nomorBaru('j'), ...isi }, ...l].slice(0, 1500) : l.flatMap((x) => (x.id !== id || !(g.wali || boleh(x.mapel)) ? [x] : aksi === 'hapus' ? [] : [{ ...x, ...isi }]))), 'Jurnal');
  return kembali(c, '/kelas/jurnal', aksi === 'hapus' ? 'hapus' : aksi === 'tambah' ? 'tambah' : 'simpan');
});
kelasGuru.get('/jurnal/unduh', async (c) => {
  const g = c.get('g'), l = (await ambilLarik<Jurnal>(g.store, kJurnal(g.k, g.p.id))).filter((x) => g.wali || g.mapel.some((m) => m.slug === x.mapel)).sort((a, b) => a.tgl.localeCompare(b.tgl));
  return unduhXlsx(`jurnal-${g.k}-${g.p.id}`, [{ nama: 'Jurnal', judul: `JURNAL MENGAJAR ${labelKelas(g.k).toUpperCase()}, ${g.p.nama.toUpperCase()}`, kepala: ['No', 'Tanggal', 'Jam ke', 'Mata pelajaran', 'Materi', 'Catatan', 'Guru'], lebar: [5, 18, 10, 24, 48, 40, 24], baris: l.map((x, i) => [i + 1, tanggal(x.tgl), x.jam, namaMapel(c, x.mapel), x.materi, x.catatan, x.oleh]) }]);
});

/* ── catatan siswa ──────────────────────────────────────────────────────── */

kelasGuru.get('/catatan', async (c) => {
  const g = c.get('g'), l = await ambilLarik<Catatan>(g.store, kCatatan(g.k, g.p.id)), siswa = c.req.query('siswa') ?? '', poin = new Map<string, number>();
  for (const x of l) poin.set(x.mid, (poin.get(x.mid) ?? 0) + x.poin);
  const nama = (id: string) => cariMurid(g, id)?.nama, tampilan = l.filter((x) => nama(x.mid) && (!siswa || x.mid === siswa));
  const urut = g.a.siswa.filter((m) => poin.has(m.id)).sort((a, b) => poin.get(b.id)! - poin.get(a.id)!);
  return tampil(c, {
    aktif: '/kelas/catatan', judul: 'Catatan siswa', ket: 'Prestasi dan pembinaan, dengan poin. Catatan yang dicentang tampil di akun siswanya.',
    body: html`<div class="kisi"><div class="l-5"><section class="kartu" id="tulis"><h2>Tulis catatan</h2>${g.a.siswa.length ? html`<form method="post" action="/kelas/catatan" class="form">${medan('Siswa', pilih('mid', g.a.siswa.map((m) => [m.id, m.nama]), siswa))}
      <div class="pilihan"><label><input type="radio" name="j" value="prestasi" checked><span><b>Prestasi</b><small>Menambah poin</small></span></label><label><input type="radio" name="j" value="pembinaan"><span><b>Pembinaan</b><small>Mengurangi poin</small></span></label></div>
      <div class="form-dua">${medan('Poin', html`<input type="number" name="poin" min="0" max="100" value="5" required>`)}${medan('Tanggal', html`<input type="date" name="tgl" value="${tanggalAwal(c)}" required>`)}</div>${medan('Catatan', html`<textarea name="isi" maxlength="300" required></textarea>`)}
      <label class="centang"><input type="checkbox" name="tampil" value="1" checked><span>Tampilkan kepada siswa</span></label><div class="form-kaki"><button class="tbl" name="aksi" value="tambah">Simpan catatan</button></div></form>` : kosong('siswa', 'Belum ada siswa', 'Isi data siswa dulu.')}</section>
      ${urut.length ? kartu('Poin siswa', html`<ul class="daftar">${urut.map((m) => html`<li><a class="baris" href="?siswa=${m.id}">${foto(m.nama, m.jk)}<span class="baris-isi"><b>${m.nama}</b></span>${cap(`${poin.get(m.id)! > 0 ? '+' : ''}${poin.get(m.id)}`, poin.get(m.id)! >= 0 ? 'hijau' : 'merah')}</a></li>`)}</ul>`, '', 'atas') : ''}</div>
      <div class="l-7">${kartu(siswa && nama(siswa) ? nama(siswa)! : 'Semua catatan', tampilan.length ? html`<ul class="daftar">${tampilan.map((x) => html`<li><div class="baris"><span class="baris-isi"><b>${nama(x.mid)}</b><small style="color:var(--tinta)">${x.isi}</small><small>${tanggal(x.tgl)}, ${x.oleh}${x.tampil ? '' : ', hanya guru'}</small></span>${cap(`${x.poin > 0 ? '+' : ''}${x.poin}`, x.poin >= 0 ? 'hijau' : 'merah')}<form method="post" action="/kelas/catatan"><input type="hidden" name="id" value="${x.id}"><button class="kls-bulat" name="aksi" value="hapus" aria-label="Hapus catatan" data-yakin="Hapus catatan ini?">${ik('hapus')}</button></form></div></li>`)}</ul>` : kosong('catatan', 'Belum ada catatan', 'Mulai dari hal baik: catat satu prestasi hari ini.'), siswa ? html`<a href="/kelas/catatan">Semua siswa</a>` : '')}</div></div>`,
  });
});
kelasGuru.post('/catatan', async (c) => {
  const g = c.get('g'), f = await isian(c), hapus = f.aksi === 'hapus', id = t1(f, 'id', 40), mid = t1(f, 'mid', 40), isi = t(f, 'isi', 300), j = t1(f, 'j') === 'pembinaan' ? 'pembinaan' as const : 'prestasi' as const, poin = bulat(t1(f, 'poin', 5), 0, 100) ?? 0, tgl = t1(f, 'tgl', 10);
  if (!hapus && (!cariMurid(g, mid) || !isi || !TGL.test(tgl))) return c.redirect('/kelas/catatan', 303);
  await ubahLarik<Catatan>(g.store, kCatatan(g.k, g.p.id), (l) => (hapus ? l.filter((x) => x.id !== id || !(g.wali || x.oleh === g.nama)) : [{ id: nomorBaru('c'), mid, tgl, j, poin: j === 'pembinaan' ? -poin : poin, isi, oleh: g.nama, tampil: f.tampil === '1' }, ...l].slice(0, 2000)), 'Catatan');
  return kembali(c, '/kelas/catatan', hapus ? 'hapus' : 'tambah');
});

/* ── pengumuman ─────────────────────────────────────────────────────────── */

const formUmum = (x?: Pengumuman): Raw => html`${medan('Judul', html`<input name="judul" value="${x?.judul ?? ''}" maxlength="100" required>`)}${medan('Isi', html`<textarea name="isi" maxlength="2000" required>${x?.isi ?? ''}</textarea>`)}<label class="centang"><input type="checkbox" name="penting" value="1"${x?.penting ? raw(' checked') : ''}><span>Tandai penting<small>Tampil paling atas di beranda siswa.</small></span></label>`;
kelasGuru.get('/pengumuman', async (c) => {
  const g = c.get('g'), l = await ambilLarik<Pengumuman>(g.store, kUmum(g.k));
  return tampil(c, { aktif: '/kelas/pengumuman', judul: 'Pengumuman', semester: false, ket: 'Tampil di beranda semua siswa begitu disimpan.', body: html`<div class="kisi"><div class="l-5"><section class="kartu"><h2>Buat pengumuman</h2><form method="post" action="/kelas/pengumuman" class="form">${formUmum()}<div class="form-kaki"><button class="tbl" name="aksi" value="tambah">${ik('umum')}Umumkan</button></div></form></section></div>
    <div class="l-7"><section class="kartu">${l.length ? html`<ul class="daftar">${l.map((x) => html`<li><details class="lipat" style="border:0;margin:0"><summary style="padding:.75rem 0"><span class="baris-isi"><b>${x.judul}</b><small>${tanggal(x.at)}, ${x.oleh}</small><small style="color:var(--tinta);white-space:pre-line">${x.isi}</small></span>${x.penting ? cap('Penting', 'merah') : ''}</summary>${g.wali || x.oleh === g.nama ? html`<form method="post" action="/kelas/pengumuman" class="form" style="padding:0 0 1rem"><input type="hidden" name="id" value="${x.id}">${formUmum(x)}<div class="form-kaki"><button class="tbl" name="aksi" value="ubah">Simpan</button><button class="tbl tbl-bahaya dorong" name="aksi" value="hapus" formnovalidate data-yakin="Hapus pengumuman ini?">Hapus</button></div></form>` : ''}</details></li>`)}</ul>` : kosong('umum', 'Belum ada pengumuman', 'Libur, kegiatan, atau barang yang perlu dibawa besok.')}</section></div></div>` });
});
kelasGuru.post('/pengumuman', async (c) => {
  const g = c.get('g'), f = await isian(c), aksi = t1(f, 'aksi'), id = t1(f, 'id', 40), isi = { judul: t1(f, 'judul', 100), isi: t(f, 'isi', 2000), penting: f.penting === '1' };
  if (aksi !== 'hapus' && (!isi.judul || !isi.isi)) return c.redirect('/kelas/pengumuman', 303);
  await ubahLarik<Pengumuman>(g.store, kUmum(g.k), (l) => (aksi === 'tambah' ? [{ id: nomorBaru('u'), at: Date.now(), oleh: g.nama, ...isi }, ...l].slice(0, 100) : l.flatMap((x) => (x.id !== id || !(g.wali || x.oleh === g.nama) ? [x] : aksi === 'hapus' ? [] : [{ ...x, ...isi }]))), 'Pengumuman');
  return kembali(c, '/kelas/pengumuman', aksi === 'hapus' ? 'hapus' : aksi === 'tambah' ? 'tayang' : 'simpan');
});

/* ── pesan ──────────────────────────────────────────────────────────────── */

export const gelembung = (o: Obrolan | null, saya: 'g' | 's'): Raw => html`<div class="obrolan" data-obrolan>${(o?.p ?? []).map((x) => html`<div class="gelembung${x.d === saya ? ' saya' : ''}">${x.t}<small>${x.d === 'g' && x.oleh ? `${x.oleh}, ` : ''}${tanggal(x.at)} ${jamWib(x.at)}</small></div>`)}</div>`;
kelasGuru.get('/pesan', async (c) => {
  const g = c.get('g'), m = await pesanKelas(g), l = [...g.a.siswa].sort((a, b) => (m.get(b.id)?.at ?? 0) - (m.get(a.id)?.at ?? 0));
  return tampil(c, { aktif: '/kelas/pesan', judul: 'Pesan', semester: false, ket: 'Percakapan dengan tiap siswa. Siswa lain tidak bisa membacanya.', body: html`<section class="kartu">${l.length ? html`<ul class="daftar">${l.map((x) => { const p = m.get(x.id); return html`<li><a class="baris" href="/kelas/pesan/${x.id}">${foto(x.nama, x.jk)}<span class="baris-isi"><b>${x.nama}</b><small>${p?.at ? `${p.d === 'g' ? 'Anda: ' : ''}${p.t}` : 'Belum ada percakapan'}</small></span>${p?.bg ? cap(`${p.bg} baru`, 'merah') : p?.at ? html`<small style="color:var(--redup)">${tanggal(p.at)}</small>` : ''}</a></li>`; })}</ul>` : kosong('siswa', 'Belum ada siswa', 'Isi data siswa dulu.')}</section>` });
});
kelasGuru.get('/pesan/:id', async (c) => {
  const g = c.get('g'), m = cariMurid(g, c.req.param('id'));
  if (!m) return tidakAdaKelas(c, '/kelas/pesan');
  const o = await g.store.get<Obrolan>(kPesan(g.k, m.id));
  if (o?.bg) await g.store.cas<Obrolan>(kPesan(g.k, m.id), (x) => x && { ...x, bg: 0 }, 'Pesan', metaPesan);
  return tampil(c, { aktif: '/kelas/pesan', judul: m.nama, semester: false, kembali: ['/kelas/pesan', 'Semua pesan'], body: html`<section class="kartu">${o?.p.length ? gelembung(o, 'g') : kosong('pesan', 'Mulai percakapan', 'Siswa membacanya di menu Pesan ke guru.')}<form method="post" action="/kelas/pesan/${m.id}" class="tulis"><textarea name="t" maxlength="1000" placeholder="Tulis pesan" aria-label="Pesan" required></textarea><button class="tbl">Kirim</button></form></section>` });
});
kelasGuru.post('/pesan/:id', async (c) => {
  const g = c.get('g'), m = cariMurid(g, c.req.param('id')), teks = t(await isian(c), 't', 1000);
  if (!m) return tidakAdaKelas(c, '/kelas/pesan');
  if (teks) await g.store.cas<Obrolan>(kPesan(g.k, m.id), (x) => ({ p: [...(x?.p ?? []), { d: 'g' as const, t: teks, at: Date.now(), oleh: g.nama }].slice(-300), bg: 0, bs: (x?.bs ?? 0) + 1 }), 'Pesan', metaPesan);
  return c.redirect(`/kelas/pesan/${m.id}`, 303);
});

/* ── pengaturan ─────────────────────────────────────────────────────────── */

async function halAtur(c: G, galat = '') {
  const g = c.get('g'), a = g.atur, semua = mapelKelas(g.k, a, true), total = JENIS_NILAI.reduce((n, j) => n + a.bobot[j], 0);
  return tampil(c, {
    aktif: '/kelas/pengaturan', judul: 'Pengaturan kelas', semester: false, galat, ket: 'Berlaku untuk nilai, leger, rapor, dan semua dokumen cetak kelas ini.',
    body: html`<div class="kisi"><div class="l-8"><form method="post" action="/kelas/pengaturan" class="form"><section class="kartu"><h2>Penanda tangan rapor</h2><div class="form-dua">${medan('Wali kelas', html`<input name="wali" value="${a.wali?.n ?? (g.namaWali === 'Wali kelas' ? '' : g.namaWali)}" maxlength="60">`, 'Lengkap dengan gelar.')}${medan('NIP wali kelas', html`<input name="waliNip" value="${a.wali?.nip ?? ''}" maxlength="30">`, 'Kosongkan bila tidak ada.')}${medan('Kepala madrasah', html`<input name="kepala" value="${a.kepala?.n ?? g.unit?.kepala?.nama ?? ''}" maxlength="60">`)}${medan('NIP kepala madrasah', html`<input name="kepalaNip" value="${a.kepala?.nip ?? ''}" maxlength="30">`)}${medan('Tempat di tanda tangan', html`<input name="tempat" value="${a.tempat}" maxlength="40" placeholder="Sukakarya">`)}</div></section>
      <section class="kartu"><h2>Perhitungan nilai akhir</h2><p>Nilai akhir adalah rata-rata tiap bagian dikali bobotnya. Bagian yang belum ada nilainya tidak ikut dihitung. Jumlah bobot sekarang ${total}.</p><div class="form-dua">${JENIS_NILAI.map((j) => medan(`Bobot ${NAMA_NILAI[j]}`, html`<input type="number" name="b-${j}" min="0" max="100" value="${a.bobot[j]}" required>`))}${medan('Batas tuntas umum', html`<input type="number" name="kkm" min="1" max="99" value="${a.kkm}" required>`, 'Dipakai bila mata pelajaran tidak punya batas sendiri.')}</div></section>
      <section class="kartu"><h2>Mata pelajaran</h2><p>Hilangkan centang untuk mata pelajaran yang tidak diajarkan di kelas ini.</p><div class="gulung"><table class="tabel"><thead><tr><th>Dipakai</th><th>Mata pelajaran</th><th>Batas tuntas</th></tr></thead><tbody>${semua.map((m) => html`<tr><td><input type="checkbox" name="pakai" value="${m.slug}" aria-label="Pakai ${m.nama}"${a.sembunyi.includes(m.slug) ? '' : raw(' checked')}></td><td>${m.ikon} ${m.nama}</td><td><input type="number" name="k-${m.slug}" min="1" max="99" value="${a.kkmMapel[m.slug] ?? ''}" placeholder="${a.kkm}" aria-label="Batas tuntas ${m.nama}" style="width:5.5rem"></td></tr>`)}</tbody></table></div>
        ${medan('Tambah mata pelajaran lain', html`<input name="baru" maxlength="60" placeholder="Contoh: Bahasa Sunda">`, 'Masuk kelompok muatan lokal.')}</section>
      <section class="kartu"><h2>Lain-lain</h2><div class="medan"><span>Hari sekolah</span><div class="lempeng">${[1, 2, 3, 4, 5, 6].map((h) => html`<label><input type="checkbox" name="hari" value="${h}"${a.hari.includes(h) ? raw(' checked') : ''}>${NAMA_HARI[h]}</label>`)}</div></div>
        ${medan('Ekstrakurikuler', html`<input name="ekskul" value="${a.ekskul.join(', ')}" maxlength="300">`, 'Pisahkan dengan koma. Muncul sebagai pilihan di rapor.')}<label class="centang"><input type="checkbox" name="peringkat" value="1"${a.peringkat ? raw(' checked') : ''}><span>Siswa boleh melihat peringkatnya<small>Hanya peringkatnya sendiri, tanpa nama siswa lain.</small></span></label></section>
      <div class="lekat-bawah"><span>Perubahan langsung berlaku.</span><button class="tbl dorong" name="aksi" value="simpan">Simpan pengaturan</button></div></form></div>
      <div class="l-4b"><section class="kartu"><h2>Ganti PIN wali kelas</h2><form method="post" action="/kelas/pengaturan" class="form" autocomplete="off">${medan('PIN baru (6 angka)', html`<input class="pin" name="pin" type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required>`, 'Hindari tanggal lahir dan angka berurutan. Perangkat lain yang masih masuk akan diminta PIN baru.')}<button class="tbl" name="aksi" value="pin">${ik('kunci')}Ganti PIN</button></form></section></div></div>`,
  }, galat ? 400 : 200);
}
kelasGuru.get('/pengaturan', (c) => halAtur(c));
kelasGuru.post('/pengaturan', async (c) => {
  const g = c.get('g'), f = await isian(c);
  if (f.aksi === 'pin') {
    const pin = t1(f, 'pin', 6);
    const galat = await ubahKelas(c.env, g.store, g.k, (a) => { const e = galatPin(a, pin); if (!e) a.pin = pin; return e; });
    if (galat) return halAtur(c, galat);
    await beriTiket(umum(c), g.k, WALI, pin);
    return kembali(c, '/kelas/pengaturan', 'pin');
  }
  const semua = mapelKelas(g.k, g.atur, true), pakai = new Set(banyak(f, 'pakai')), baru = t1(f, 'baru', 60), orang = (a: string, b: string) => (t1(f, a, 60) ? { n: t1(f, a, 60), nip: t1(f, b, 30) } : undefined);
  const bobot = Object.fromEntries(JENIS_NILAI.map((j) => [j, bulat(t1(f, `b-${j}`, 5), 0, 100) ?? 0])) as Atur['bobot'];
  if (!JENIS_NILAI.some((j) => bobot[j] > 0)) return halAtur(c, 'Paling sedikit satu bobot harus lebih dari nol.');
  if (!semua.some((m) => pakai.has(m.slug))) return halAtur(c, 'Paling sedikit satu mata pelajaran harus dipakai.');
  const slug = baru ? `x-${baru.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)}` : '';
  await g.store.cas<Partial<Atur>>(kAtur(g.k), (x) => {
    const tambah = (x?.tambah ?? []).filter((m) => pakai.has(m.slug));
    if (slug.length > 2 && !tambah.some((m) => m.slug === slug) && !semua.some((m) => m.nama.toLowerCase() === baru.toLowerCase())) tambah.push({ slug, nama: baru });
    return { ...ATUR_AWAL, ...x, wali: orang('wali', 'waliNip'), kepala: orang('kepala', 'kepalaNip'), tempat: t1(f, 'tempat', 40), kkm: bulat(t1(f, 'kkm', 3), 1, 99) ?? 75, bobot, tambah,
      kkmMapel: Object.fromEntries(semua.flatMap((m) => { const v = bulat(t1(f, `k-${m.slug}`, 3), 1, 99); return v === null ? [] : [[m.slug, v]]; })),
      sembunyi: semua.filter((m) => !pakai.has(m.slug) && !m.slug.startsWith('x-')).map((m) => m.slug), hari: banyak(f, 'hari').length ? [1, 2, 3, 4, 5, 6].filter((h) => banyak(f, 'hari').includes(String(h))) : ATUR_AWAL.hari, peringkat: f.peringkat === '1',
      ekskul: t1(f, 'ekskul', 300).split(',').map((s) => s.trim()).filter(Boolean).slice(0, 12) };
  }, 'Pengaturan');
  return kembali(c, '/kelas/pengaturan');
});

kelasGuru.route('/', ajar);
kelasGuru.route('/', penilaian);
