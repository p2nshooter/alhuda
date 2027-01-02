/** Aplikasi kelas dari ujung ke ujung: guru mengisi, siswa mengerjakan, nilai sampai ke rapor. Semua nama karangan. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import app from '../src/index.ts';
import { aturIngatan } from '../src/lib/arah.ts';
import { ATUR_AWAL, daftarPeriode, deskripsiCapaian, leger, mapelKelas, nilaiMapel, pelajaranHari, periodeKini, predikat, rekapAbsen, type KolomIsi } from '../src/data/ruang-kelas.ts';
import { hariIni } from '../src/lib/text.ts';
import type { Env } from '../src/env.ts';
import { FakeR2 } from './fake-r2.ts';

const paket = (id: string, kelas: number, jenis: string, judul: string) => ({ id, jenjang: 'mi', kelas, mapel: 'Fikih', semester: 'genap', jenis, judul, tahun: '2026/2027', kurikulum: 'KBC', pg: [{ t: 'Salat Subuh berapa rakaat?', o: ['Dua', 'Tiga', 'Empat'], k: 0, b: 'RAHASIAKUNCI' }], jodoh: { kiri: [], kanan: [] }, isian: [{ t: 'Salat wajib sehari ada … waktu', k: ['lima', '5'] }], uraian: [] });
const BAWAAN = [paket('b-mi4-fikih-genap-latihan', 4, 'latihan', 'Latihan Fikih 4'), paket('b-mi4-fikih-genap-pas', 4, 'pas', 'PAS Fikih 4'), paket('b-mi5-fikih-genap-latihan', 5, 'latihan', 'Latihan Fikih 5')];
const ASSETS = { fetch: async (r: Request) => { const p = new URL(r.url).pathname, x = BAWAAN.find((y) => p.endsWith(`/p/${y.id}.json`)); return p.endsWith('indeks.json') ? Response.json({ paket: BAWAAN.map((y) => ({ id: y.id, jenjang: y.jenjang, kelas: y.kelas, mapel: y.mapel, semester: y.semester, jenis: y.jenis, judul: y.judul, jumlah: 2 })) }) : x ? Response.json(x) : new Response('', { status: 404 }); } };
const asal = 'https://4mi.yapida.sch.id';
const baru = () => ({ DATA: new FakeR2(), MEDIA: new FakeR2(), ASSETS, CANONICAL_HOST: 'yapida.sch.id', SESSION_SECRET: 'x'.repeat(32), KELAS_DATA: JSON.stringify({ '4mi': { pin: '010203', siswa: [['111', 'SATU11', 'ANDI CONTOH'], ['222', 'DUA222', 'BUDI CONTOH']] } }) }) as unknown as Env;
type Isi = Record<string, string | string[] | Blob>;
function pemakai(env: Env) {
  let kuki = new Map<string, string>();
  const minta = async (jalur: string, isi?: Isi | object, json = false) => {
    let body: BodyInit | undefined;
    if (isi && json) body = JSON.stringify(isi);
    else if (isi) { const f = new FormData(); for (const [k, v] of Object.entries(isi as Isi)) for (const x of Array.isArray(v) ? v : [v]) f.append(k, x as string); body = f; }
    const r = await app.fetch(new Request(asal + jalur, { method: isi ? 'POST' : 'GET', redirect: 'manual', body, headers: { origin: asal, cookie: [...kuki].map(([k, v]) => `${k}=${v}`).join('; '), ...(json ? { 'content-type': 'application/json', accept: 'application/json' } : {}) } }), env);
    for (const s of r.headers.getSetCookie()) { const [k, v] = s.split(';')[0]!.split('='); if (v) kuki.set(k!, v); else kuki.delete(k!); }
    const teks = /octet|spreadsheet|image|pdf/.test(r.headers.get('content-type') ?? '') ? '' : await r.text();
    return { status: r.status, ke: r.headers.get('location') ?? '', teks, jenis: r.headers.get('content-type') ?? '' };
  };
  return { minta, lupa: () => { kuki = new Map(); } };
}
const masukGuru = async (env: Env, pin = '010203') => { const g = pemakai(env); assert.equal((await g.minta('/', { sebagai: 'guru', pin })).ke, '/kelas'); return g; };
const masukSiswa = async (env: Env, nisn: string, sandi: string) => { const s = pemakai(env); assert.equal((await s.minta('/', { sebagai: 'siswa', nisn, sandi })).ke, '/belajar'); return s; };
const lokal = (ms: number) => new Date(ms + 7 * 3600_000).toISOString().slice(0, 16);
const P = periodeKini().id;

test('hitungan: bobot, predikat, peringkat, kehadiran, jadwal, periode', () => {
  const kolom = (j: 'tugas' | 'uh' | 'pts' | 'pas', v: number, m?: string): KolomIsi => ({ id: `${j}${v}`, j, n: j, t: '2027-01-01', m, nilai: { a: v } });
  assert.deepEqual(nilaiMapel([kolom('tugas', 80), kolom('tugas', 100), kolom('pas', 70)], 'a', ATUR_AWAL.bobot), { per: { tugas: 90, uh: null, pts: null, pas: 70 }, akhir: 78 }); // (90×20 + 70×30) / 50
  assert.equal(nilaiMapel([], 'a', ATUR_AWAL.bobot).akhir, null);
  assert.deepEqual([74, 75, 84, 92, null].map((v) => predikat(v, 75)), ['D', 'C', 'B', 'A', '']);
  assert.match(deskripsiCapaian('SITI CONTOH', 'Fikih', [kolom('uh', 95, 'tata cara salat'), kolom('uh', 60, 'rukun zakat')], 'a', 78, 75), /^Siti menunjukkan penguasaan yang sangat baik dalam tata cara salat\. Perlu bimbingan lebih lanjut dalam rukun zakat\.$/);
  const siswa = ['a', 'b', 'c'].map((id) => ({ id, n: id, s: '', nama: id })), mapel = mapelKelas('4mi', ATUR_AWAL).slice(0, 1), k: KolomIsi = { id: 'x', j: 'uh', n: 'x', t: '', nilai: { a: 80, b: 90, c: 80 } };
  assert.deepEqual(leger(siswa, mapel, { [mapel[0]!.slug]: [k] }, ATUR_AWAL).map((b) => b.rank), [2, 1, 2]);
  assert.deepEqual(rekapAbsen({ h: { '2027-01-04': { s: { a: 'S' }, at: 1 }, '2027-01-05': { s: {}, at: 1 }, '2027-02-01': { s: { a: 'A' }, at: 1 } } }, 'a', '2027-01'), { hari: 2, H: 1, S: 1, I: 0, A: 0, T: 0, persen: 50 });
  assert.deepEqual(pelajaranHari({ jam: [{ m: '07:00', s: '07:35' }, { m: '07:35', s: '08:10' }, { m: '08:10', s: '08:30', l: 'Istirahat' }, { m: '08:30', s: '09:00' }], h: { 1: ['fikih', 'fikih', '', 'ski'] } }, 1).map((x) => `${x.m}-${x.s} ${x.slug ?? x.l}`), ['07:00-08:10 fikih', '08:10-08:30 Istirahat', '08:30-09:00 ski']);
  assert.deepEqual(daftarPeriode(Date.parse('2027-01-01T03:00:00Z')).map((p) => p.id), ['2026-2027-genap', '2026-2027-ganjil']);
  for (const kls of ['1mi', '4mi', '9mts']) assert.ok(mapelKelas(kls, ATUR_AWAL).length >= 8, kls);
});

test('guru: semua halaman terbuka, data siswa dan guru dikelola, cetak dan unduhan jadi', async () => {
  aturIngatan({}, Date.now(), false, ['4mi']);
  const env = baru(), g = await masukGuru(env);
  for (const j of ['', '/siswa', '/siswa/unggah', '/guru', '/absensi', '/absensi/rekap', '/jadwal', '/jadwal?ubah=1', '/jurnal', '/catatan', '/materi', '/materi/baru', '/tugas', '/tugas/baru', '/soal', '/soal/baru', '/soal/b-mi4-fikih-genap-pas', '/nilai', '/leger', '/rapor', '/rapor/a1', '/rapor/cetak', '/pengumuman', '/pesan', '/pesan/a1', '/pengaturan', '/siswa/a1', '/siswa/kartu', '/absensi/cetak', '/leger/cetak']) {
    const r = await g.minta(`/kelas${j}`);
    assert.equal(r.status, 200, `/kelas${j}`);
    assert.doesNotMatch(r.teks, /undefined|NaN|\[object/, `/kelas${j}`);
  }
  assert.equal((await g.minta('/kelas/soal/b-mi5-fikih-genap-latihan')).status, 404); // soal kelas lain
  assert.equal((await g.minta('/kelas/siswa', { nama: 'CITRA CONTOH', nisn: '0333', sandi: 'TIGA33', jk: 'P' })).status, 303);
  assert.equal((await g.minta('/kelas/siswa', { nama: 'KEMBAR', nisn: '333', sandi: 'LAIN99' })).status, 400);
  const id = /\/kelas\/siswa\/(m[^"]+)"/.exec((await g.minta('/kelas/siswa')).teks)![1]!;
  await masukSiswa(env, '333', 'tiga33');
  assert.equal((await g.minta(`/kelas/siswa/${id}`, { aksi: 'hapus' })).status, 303);
  assert.equal((await pemakai(env).minta('/', { sebagai: 'siswa', nisn: '333', sandi: 'TIGA33' })).status, 400);

  assert.equal((await g.minta('/kelas/guru', { aksi: 'tambah', nama: 'Guru Fikih', pin: '445566', mapel: ['fikih'] })).status, 303);
  const m = await masukGuru(env, '445566');
  assert.equal((await m.minta('/kelas/siswa')).ke, '/kelas'); // guru mapel tidak mengelola akun dan rapor
  assert.equal((await m.minta('/kelas/rapor')).ke, '/kelas');
  const nilai = (await m.minta('/kelas/nilai')).teks;
  assert.match(nilai, /Fikih/); assert.doesNotMatch(nilai, /<option[^>]*>Matematika/);
  for (const j of ['/nilai/unduh?mapel=fikih', '/siswa/unduh', '/siswa/contoh', '/absensi/unduh', '/leger/unduh', '/jurnal/unduh']) assert.match((await g.minta(`/kelas${j}`)).jenis, /spreadsheetml/, j);

  assert.equal((await g.minta('/kelas/pengaturan', { aksi: 'pin', pin: '778899' })).status, 303);
  assert.equal((await g.minta('/kelas')).status, 200); // tiket diperbarui
  assert.equal((await pemakai(env).minta('/', { sebagai: 'guru', pin: '010203' })).status, 400);
  const luar = await app.fetch(new Request(`${asal}/kelas/pengaturan`, { method: 'POST', headers: { origin: 'https://lain.example' }, body: new URLSearchParams({ aksi: 'pin', pin: '111111' }) }), env);
  assert.notEqual(luar.status, 200);
  aturIngatan(null);
});

test('soal buatan guru → ujian berwaktu → nilai otomatis → uraian dinilai guru → rapor', async () => {
  aturIngatan({}, Date.now(), false, ['4mi']);
  const env = baru(), g = await masukGuru(env), a = await masukSiswa(env, '111', 'satu11'), kini = Date.now();
  // soal dari penyusun
  const sus = { pg: [{ t: 'Rukun Islam ada berapa?', o: ['Empat', 'Lima', 'Enam', '', ''], k: 1, b: 'PEMBAHASANRAHASIA' }], isian: [{ t: 'Puasa wajib di bulan …', k: 'Ramadan | Ramadhan', b: '' }], jodoh: [{ t: 'Subuh', k: '2 rakaat' }, { t: 'Magrib', k: '3 rakaat' }], uraian: [{ t: 'Jelaskan arti zakat!', k: 'PEDOMANRAHASIA' }] };
  assert.equal((await g.minta('/kelas/soal', { judul: 'Ulangan Bab 1', mapel: 'fikih', semester: 'genap', jenis: 'latihan', mode: 'susun', susunan: JSON.stringify({ pg: [{ t: 'Tanpa kunci', o: ['a', 'b'], k: -1 }] }) })).status, 400);
  const buat = await g.minta('/kelas/soal', { judul: 'Ulangan Bab 1', mapel: 'fikih', semester: 'genap', jenis: 'latihan', mode: 'susun', susunan: JSON.stringify(sus) });
  assert.equal(buat.status, 303);
  const pid = /\/kelas\/soal\/([^?]+)/.exec(buat.ke)![1]!;
  assert.match((await g.minta(`/kelas/soal/${pid}/ubah`)).teks, /Rukun Islam ada berapa/);
  assert.doesNotMatch((await a.minta('/belajar/latihan')).teks, /Ulangan Bab 1/); // belum ditampilkan di latihan
  // naskah tempelan
  const tempel = await g.minta('/kelas/soal', { judul: 'Dari Word', mapel: 'fikih', semester: 'genap', jenis: 'latihan', tampil: '1', mode: 'teks', teks: '[PILIHAN GANDA]\n1. Arah kiblat kita?\na. Timur\n*b. Ka’bah\nc. Utara\n\n[ISIAN]\n1. Salat Jumat … rakaat = 2 | dua' });
  assert.equal(tempel.status, 303, tempel.teks.slice(0, 300));
  assert.match((await a.minta('/belajar/latihan?mapel=fikih')).teks, /Dari Word/);

  const tugas = { j: 'soal', mapel: 'fikih', paket: pid, judul: 'UH Bab 1', ket: '', nj: 'uh', materi: 'rukun Islam', dari: lokal(kini - 60_000), sampai: lokal(kini + 3600_000), durasi: '30', maks: '3', kunci: 'tutup', st: 'tayang' };
  assert.equal((await g.minta('/kelas/tugas', { ...tugas, sampai: lokal(kini - 3600_000) })).status, 400);
  const t = /\/kelas\/tugas\/([^?]+)/.exec((await g.minta('/kelas/tugas', tugas)).ke)![1]!;
  assert.match((await a.minta('/belajar')).teks, /UH Bab 1/);
  assert.match((await a.minta(`/belajar/tugas/${t}`)).teks, /Mulai mengerjakan/);
  assert.equal((await a.minta(`/belajar/tugas/${t}/mulai`, {})).ke, `/belajar/tugas/${t}/kerjakan`);
  const lembar = (await a.minta(`/belajar/tugas/${t}/kerjakan`)).teks;
  assert.match(lembar, /Rukun Islam ada berapa/); assert.doesNotMatch(lembar, /RAHASIA|Ramadan/); // kunci tidak pernah sampai ke peramban
  assert.match(lembar, /data-batas="\d{13}"/);
  const j = { pg: [1], isian: ['ramadhan'], jodoh: [0, 1], uraian: ['Zakat membersihkan harta'], diri: [2] };
  assert.equal(JSON.parse((await a.minta(`/belajar/tugas/${t}/rekam`, { jawaban: j, pindah: 2 }, true)).teks).ok, true);
  assert.match((await a.minta(`/belajar/tugas/${t}/kerjakan`)).teks, /data-draf="[^"]*Zakat membersihkan/);
  assert.equal(JSON.parse((await a.minta(`/belajar/tugas/${t}/serahkan`, { jawaban: j, pindah: 2 }, true)).teks).alih, `/belajar/tugas/${t}?ok=kirim`);
  const tunggu = (await a.minta(`/belajar/tugas/${t}`)).teks;
  assert.match(tunggu, /Menunggu dinilai guru/); assert.doesNotMatch(tunggu, /RAHASIA/);
  assert.equal((await a.minta(`/belajar/tugas/${t}/mulai`, {})).ke, `/belajar/tugas/${t}`); // soal uraian hanya satu kali

  const periksa = (await g.minta(`/kelas/tugas/${t}/s/a1`)).teks;
  assert.match(periksa, /Zakat membersihkan harta/); assert.match(periksa, /ditinggalkan 2 kali/); assert.match(periksa, /PEDOMANRAHASIA/);
  assert.equal((await g.minta(`/kelas/tugas/${t}/s/a1`, { aksi: 'nilai', 'u-0': '50', catatan: 'Bagus, lengkapi lagi.' })).status, 303);
  // 4 butir benar × 2 + setengah dari uraian 8 = 12 dari 16
  const hasil = (await a.minta(`/belajar/tugas/${t}`)).teks;
  assert.match(hasil, /angka-besar[^>]*>75</); assert.match(hasil, /Bagus, lengkapi lagi/); assert.match(hasil, /Kunci jawaban terbuka setelah/);
  assert.match((await g.minta(`/kelas/tugas/${t}/analisis`)).teks, /1 dari 1 \(100%\)/);

  // buku nilai: kolom guru + tugas daring
  assert.equal((await g.minta('/kelas/nilai/kolom', { mapel: 'fikih', n: 'PAS', j: 'pas', m: 'puasa', t: hariIni() })).status, 303);
  const kol = /name="v\.([\w-]+)\.a1"/.exec((await g.minta('/kelas/nilai?mapel=fikih')).teks)![1]!;
  assert.equal((await g.minta('/kelas/nilai', { mapel: 'fikih', [`v.${kol}.a1`]: '95', [`v.${kol}.a2`]: '150', [`v.${kol}.zz`]: '90' })).status, 303);
  const buku = (await g.minta('/kelas/nilai?mapel=fikih')).teks;
  assert.match(buku, /data-akhir>85</); // (75×30 + 95×30) / 60
  assert.match(buku, /name="v\.[\w-]+\.a2" value="100"/);
  assert.match((await g.minta('/kelas/leger')).teks, /ANDI CONTOH/);
  assert.match((await g.minta('/kelas/leger/unduh?jenis=csv')).teks, /ANDI CONTOH/);

  // absensi, catatan, rapor
  assert.equal((await g.minta('/kelas/absensi', { tgl: hariIni(), 's-a1': 'S', 'c-a1': 'Demam', 's-a2': 'H' })).status, 303);
  assert.match((await a.minta('/belajar/kehadiran')).teks, /Demam/);
  assert.equal((await g.minta('/kelas/catatan', { aksi: 'tambah', mid: 'a1', j: 'prestasi', poin: '10', tgl: hariIni(), isi: 'Membantu teman', tampil: '1' })).status, 303);
  assert.match((await a.minta('/belajar/profil')).teks, /Membantu teman/);
  assert.equal((await a.minta('/belajar/rapor')).status, 404); // belum dibagikan
  assert.equal((await g.minta('/kelas/rapor/a1', { catatan: 'Pertahankan.', naik: 'naik', en0: 'Pramuka', ep0: 'Baik', ek0: 'Aktif', pn0: 'Juara 1 azan', pk0: 'Kecamatan', lanjut: 'a2' })).ke, '/kelas/rapor/a2?ok=rapor');
  assert.equal((await g.minta('/kelas/rapor', { tgl: hariIni(), koku: 'Berbagi takjil', tayang: '1' })).status, 303);
  const cetak = (await g.minta('/kelas/rapor/cetak?siswa=a1')).teks;
  for (const x of [/LAPORAN HASIL BELAJAR/, /ANDI CONTOH/, /Pertahankan\./, /Juara 1 azan/, /Berbagi takjil/, /dalam puasa/, /1 hari/]) assert.match(cetak, x);
  assert.match((await a.minta('/belajar/rapor')).teks, /ANDI CONTOH/);
  assert.doesNotMatch((await a.minta('/belajar/rapor')).teks, /BUDI/);
  aturIngatan(null);
});

test('waktu habis, percobaan ulang, dan batas antar siswa', async () => {
  aturIngatan({}, Date.now(), false, ['4mi']);
  const env = baru(), g = await masukGuru(env), a = await masukSiswa(env, '111', 'satu11'), b = await masukSiswa(env, '222', 'dua222'), kini = Date.now();
  const buat = async (x: Record<string, string>) => /\/kelas\/tugas\/([^?]+)/.exec((await g.minta('/kelas/tugas', { j: 'soal', mapel: 'fikih', paket: 'b-mi4-fikih-genap-pas', judul: 'PAS Fikih', nj: 'pas', dari: lokal(kini - 60_000), sampai: lokal(kini + 3600_000), durasi: '10', maks: '2', kunci: 'langsung', st: 'tayang', ...x })).ke)![1]!;
  const t = await buat({});
  // percobaan pertama ditinggal sampai waktunya habis: jawaban yang terekam tetap dinilai
  await a.minta(`/belajar/tugas/${t}/mulai`, {});
  await a.minta(`/belajar/tugas/${t}/rekam`, { jawaban: { pg: [0], isian: ['salah'], jodoh: [], uraian: [] } }, true);
  const r2 = env.DATA as unknown as FakeR2, kunci = `kelas/4mi/${P}/kumpul/a1/${t}.json`, d = JSON.parse(await (await r2.get(kunci))!.text()) as { mulai: number };
  await r2.put(kunci, JSON.stringify({ ...d, mulai: d.mulai - 3600_000 }), { customMetadata: { m: JSON.stringify({ st: 'mulai', n: 1, t: 0, v: null, mulai: d.mulai - 3600_000 }) } } as never);
  assert.equal((await a.minta(`/belajar/tugas/${t}/kerjakan`)).ke, `/belajar/tugas/${t}`);
  const habis = (await a.minta(`/belajar/tugas/${t}`)).teks;
  assert.match(habis, /angka-besar rendah">50</); assert.match(habis, /Kerjakan lagi/); assert.doesNotMatch(habis, /RAHASIAKUNCI/); // masih ada kesempatan, kunci tertutup
  // percobaan kedua lebih baik: nilai tertinggi dipakai dan kunci terbuka
  await a.minta(`/belajar/tugas/${t}/mulai`, {});
  await a.minta(`/belajar/tugas/${t}/serahkan`, { jawaban: { pg: [0], isian: ['5'], jodoh: [], uraian: [] } }, true);
  const akhir = (await a.minta(`/belajar/tugas/${t}`)).teks;
  assert.match(akhir, /angka-besar">100</); assert.match(akhir, /RAHASIAKUNCI/);
  assert.equal((await a.minta(`/belajar/tugas/${t}/mulai`, {})).ke, `/belajar/tugas/${t}`);
  // draf dan tugas yang belum mulai tidak terlihat
  const draf = await buat({ st: 'draf', judul: 'Masih draf' }), nanti = await buat({ judul: 'Minggu depan', dari: lokal(kini + 86_400_000), sampai: lokal(kini + 2 * 86_400_000) });
  for (const x of [draf, nanti]) assert.equal((await b.minta(`/belajar/tugas/${x}`)).status, 404);
  // kirim foto: hanya pemilik dan gurunya yang bisa membuka
  const k = await buat({ j: 'kumpul', judul: 'Kaligrafi', nj: 'tugas' }), png = new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])], { type: 'image/png' });
  assert.equal((await b.minta(`/belajar/tugas/${k}/kumpul`, { teks: '' })).status, 400);
  assert.equal((await b.minta(`/belajar/tugas/${k}/kumpul`, { teks: 'Ini karyaku', berkas: new File([png], 'karya.png') })).status, 303);
  const foto = /\/belajar\/berkas\/s\/(f_[^"]+)"/.exec((await b.minta(`/belajar/tugas/${k}`)).teks)![1]!;
  assert.equal((await b.minta(`/belajar/berkas/s/${foto}`)).status, 200);
  assert.equal((await a.minta(`/belajar/berkas/s/${foto}`)).status, 404);
  assert.equal((await g.minta(`/kelas/berkas/s/a2/${foto}`)).status, 200);
  assert.equal((await b.minta(`/belajar/tugas/${k}/kumpul`, { teks: '', berkas: new File(['<script>'], 'x.png') })).status, 400);
  await g.minta(`/kelas/tugas/${k}/s/a2`, { aksi: 'kembali', catatan: 'Rapikan' });
  assert.match((await b.minta(`/belajar/tugas/${k}`)).teks, /Perlu kamu perbaiki/);
  await g.minta(`/kelas/tugas/${k}/s/a2`, { aksi: 'nilai', v: '88' });
  assert.match((await b.minta('/belajar/nilai')).teks, /88/);
  aturIngatan(null);
});

test('siswa: halaman, latihan kelasnya saja, materi, pesan, dan ganti password', async () => {
  aturIngatan({}, Date.now(), false, ['4mi']);
  const env = baru(), g = await masukGuru(env), a = await masukSiswa(env, '111', 'satu11');
  for (const j of ['', '/jadwal', '/materi', '/tugas', '/tugas?tab=selesai', '/latihan', '/latihan/b-mi4-fikih-genap-latihan', '/nilai', '/kehadiran', '/pengumuman', '/pesan', '/profil']) {
    const r = await a.minta(`/belajar${j}`);
    assert.equal(r.status, 200, j); assert.doesNotMatch(r.teks, /undefined|NaN|\[object/, j); assert.doesNotMatch(r.teks, /BUDI/, j);
  }
  const latihan = (await a.minta('/belajar/latihan?mapel=fikih')).teks;
  assert.match(latihan, /Latihan Fikih 4/); assert.doesNotMatch(latihan, /PAS Fikih 4|Latihan Fikih 5/);
  for (const x of ['b-mi5-fikih-genap-latihan', 'b-mi4-fikih-genap-pas']) { assert.equal((await a.minta(`/belajar/latihan/${x}`)).status, 404, x); assert.equal((await a.minta(`/api/soal/${x}/nilai`, { jawaban: {} }, true)).status, 404, x); }
  const n = JSON.parse((await a.minta('/api/soal/b-mi4-fikih-genap-latihan/nilai', { jawaban: { pg: [0], isian: ['lima'] } }, true)).teks) as { nilai: number; hasil: string };
  assert.equal(n.nilai, 100); assert.match((await a.minta(`/belajar/latihan/hasil/${n.hasil}`)).teks, /RAHASIAKUNCI/);

  const m = /\/kelas\/materi\/([^?]+)/.exec((await g.minta('/kelas/materi', { judul: 'Tata cara wudu', mapel: 'fikih', isi: '## Rukun wudu\n- Niat\n- Membasuh muka\n\n<script>alert(1)</script>', taut: 'javascript:alert(1)', st: 'tayang' })).ke)![1]!;
  const baca = (await a.minta(`/belajar/materi/${m}`)).teks;
  assert.match(baca, /Membasuh muka/); assert.doesNotMatch(baca, /<script>alert|javascript:alert/);
  assert.match((await g.minta(`/kelas/materi/${m}`)).teks, /BUDI CONTOH/); // yang belum membaca
  await a.minta('/belajar/pesan', { t: 'Bu, saya izin besok' });
  assert.match((await g.minta('/kelas/pesan')).teks, /1 baru/);
  await g.minta('/kelas/pesan/a1', { t: 'Baik, semoga lancar' });
  assert.match((await a.minta('/belajar')).teks, /1 belum dibaca/); assert.match((await a.minta('/belajar/pesan')).teks, /semoga lancar/);
  await g.minta('/kelas/pengumuman', { aksi: 'tambah', judul: 'Besok olahraga', isi: 'Pakai seragam olahraga', penting: '1' });
  assert.match((await a.minta('/belajar')).teks, /Besok olahraga/);

  assert.equal((await a.minta('/belajar/profil', { lama: 'salah1', baru: 'BARU123' })).status, 400);
  assert.equal((await a.minta('/belajar/profil', { lama: 'satu11', baru: 'BARU123' })).status, 303);
  assert.equal((await a.minta('/belajar')).status, 200);
  assert.equal((await pemakai(env).minta('/', { sebagai: 'siswa', nisn: '111', sandi: 'SATU11' })).status, 400);
  assert.equal((await a.minta('/kelas')).ke, '/?sebagai=guru'); // siswa tidak bisa ke ruang guru
  aturIngatan(null);
});

test('panduan bersuara: setiap langkah punya layar, ucapan, dan tujuan menu yang benar', async () => {
  const { PANDUAN_GURU, PANDUAN_SISWA, badanPanduan, panduanUmum, suaraPanduan } = await import('../src/pages/kelas-panduan.ts');
  for (const [l, awal] of [[PANDUAN_GURU, /^\/(kelas|\?)/], [PANDUAN_SISWA, /^\/(belajar|$)/]] as const) {
    assert.equal(new Set(l.map((x) => x.id)).size, l.length, 'id langkah unik');
    for (const x of l) { assert.match(x.ke, awal); assert.ok(x.ucap.length > 80 && /[.!?]$/.test(x.ucap), `${x.id}: kalimat utuh`); assert.ok(!/[—–]|AI\b/.test(x.ucap + x.judul), `${x.id}: tanpa tanda pisah`); }
  }
  assert.ok(PANDUAN_GURU.filter((l) => !l.wali).length >= 9, 'guru mapel tetap punya panduan');
  assert.deepEqual([suaraPanduan('guru', '4mi'), suaraPanduan('siswa', '4mi'), suaraPanduan('siswa', '8mts')], ['dewasa', 'anak', 'remaja']);
  const s = badanPanduan({ siapa: 'guru', langkah: PANDUAN_GURU, suara: 'dewasa', tautan: true }).s, isi = JSON.parse(/data-pdk-isi>([\s\S]*?)<\/script>/.exec(s)![1]!) as { u: string[] }[];
  isi.forEach((x, i) => assert.equal(x.u.join(' '), PANDUAN_GURU[i]!.ucap, 'kalimat yang dibacakan sama dengan tulisannya'));
  for (const q of ['data-pdk-judul', 'data-pdk-lanjut', 'data-pdk-mundur', 'data-pdk-putar']) assert.ok(s.includes(q), q);
  assert.ok(!panduanUmum('siswa', '/').includes('data-pdk-ke'), 'versi umum tidak menautkan halaman yang terkunci');
});
