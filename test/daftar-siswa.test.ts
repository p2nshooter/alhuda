/** Daftar siswa dari RDM dan aplikasi lain (src/lib/daftar-siswa.ts, src/lib/xls.ts). Semua nama karangan. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { bacaBerkasDaftar, bacaTeks, susunDaftar, tingkatDari } from '../src/lib/daftar-siswa.ts';
import { bacaXls } from '../src/lib/xls.ts';
import { tulisXlsx } from '../src/lib/xlsx.ts';

const buf = (b: Uint8Array) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, teks = (t: string, k = 0) => susunDaftar([{ nama: 'x', baris: bacaTeks(t) }], k);

test('berkas .xls lama: teks panjang yang terpotong di banyak rekaman, tanggal, dan NISN berupa angka', async () => {
  const b = new Uint8Array(readFileSync(new URL('./fixtures/daftar-rdm.xls', import.meta.url)));
  const l = bacaXls(b); assert.equal(l.length, 1); assert.equal(l[0]!.nama, 'Data Siswa'); assert.equal(l[0]!.baris[3]![3], 'NAMA SISWA');
  const h = susunDaftar(await bacaBerkasDaftar(buf(b)), 4);
  assert.equal(h.galat, ''); assert.equal(h.siswa.length, 20, 'hanya kelas 4'); assert.equal(h.lain, 40);
  const a = h.siswa[0]!; // baris kedua: NISN berupa angka, nol di depannya hilang di Excel
  assert.deepEqual([a.nama, a.n, a.nis, a.jk, a.tl, a.tgl, a.ayah, a.ibu], ['CONTOH’ NAMA Ba SATU', '0161200002', '260002', 'L', 'BEKASI', '2016-02-02', 'AYAH BA', 'IBU BA']);
  assert.match(a.alamat, /^Kampung Contoh .* Jawa Barat$/);
  assert.ok(h.siswa.some((x) => x.nama.includes('ÀÉÎ')) && h.siswa.every((x) => /^\d{10}$/.test(x.n) && !/Mengetahui|Kepala/.test(x.nama)));
  assert.match(susunDaftar(await bacaBerkasDaftar(buf(b)), 6).galat, /kelas 3, 4, 5, bukan kelas 6/);
});

test('bentuk daftar kelas 4: password ikut, tempat dan tanggal lahir satu kolom, kolom nomor tanpa judul', async () => {
  const x = tulisXlsx([{ nama: 'Sheet1', kepala: ['', 'NISN', 'Password', 'Nama', 'L/P', 'TTL'], lebar: [5, 12, 10, 30, 5, 30], baris: [[1, '0161234567', 'PV5AZK', 'ANDI CONTOH', 'L', 'BEKASI, 12 Juni 2016'], [2, '3161234568', '', 'CITRA CONTOH', 'P', 'KAB. BEKASI, 3 Pebruari 2017']] }]);
  const h = susunDaftar(await bacaBerkasDaftar(buf(x)), 4);
  assert.deepEqual(h.siswa.map((s) => [s.n, s.s, s.nama, s.jk, s.tl, s.tgl]), [['0161234567', 'PV5AZK', 'ANDI CONTOH', 'L', 'BEKASI', '2016-06-12'], ['3161234568', '', 'CITRA CONTOH', 'P', 'KAB. BEKASI', '2017-02-03']]);
});

test('tabel yang ditempel, dengan judul dua baris, NIS/NISN satu kolom, dan catatan kaki', () => {
  const h = teks('No\tNIS/NISN\tNama Peserta Didik\tL/P\tTempat, Tanggal Lahir\tOrang Tua\t\n\t\t\t\t\tAyah\tIbu\n1\t260001 / 0161234567\tANDI CONTOH\tL\tBekasi, 12/06/2016\tBUDI\tSITI\n2\t260002 / 0161234568\tCITRA AYU, CONTOH\tP\tBekasi, 01-02-2017\tHASAN\tNUR\n\t\tWali Kelas\t\t\t\t\n\t\tNIP. 1980\t\t\t\t', 1);
  assert.deepEqual(h.siswa.map((s) => [s.nis, s.n, s.nama, s.tgl, s.ayah, s.ibu]), [['260001', '0161234567', 'ANDI CONTOH', '2016-06-12', 'BUDI', 'SITI'], ['260002', '0161234568', 'CITRA AYU, CONTOH', '2017-02-01', 'HASAN', 'NUR']]);
});

test('tanpa judul kolom: dikenali dari isinya', () => {
  const h = teks('1\t0161234567\tANDI CONTOH\tL\t12-06-2016\n2\t0161234568\tCITRA CONTOH\tP\t01-02-2017\n3\t0161234569\tDEWI CONTOH\tP\t05-02-2017');
  assert.deepEqual(h.siswa.map((s) => [s.n, s.nama, s.jk, s.tgl]), [['0161234567', 'ANDI CONTOH', 'L', '2016-06-12'], ['0161234568', 'CITRA CONTOH', 'P', '2017-02-01'], ['0161234569', 'DEWI CONTOH', 'P', '2017-02-05']]);
  assert.deepEqual(teks('ANDI CONTOH\nCITRA CONTOH\nDEWI CONTOH').siswa.map((s) => s.nama), ['ANDI CONTOH', 'CITRA CONTOH', 'DEWI CONTOH'], 'daftar nama saja pun bisa');
});

test('tabel web yang disimpan sebagai .xls, CSV titik koma, dan nama kolom bergaris bawah', async () => {
  const web = new TextEncoder().encode('<html><table><tr><th>no</th><th>siswa_nisn</th><th>siswa_nama</th><th>siswa_gender</th></tr><tr><td>1</td><td>0161234567</td><td>ANDI &amp; CONTOH</td><td>L</td></tr><tr><td>2</td><td>0161234568</td><td>CITRA&nbsp;CONTOH</td><td>P</td></tr></table></html>');
  const h = susunDaftar(await bacaBerkasDaftar(buf(web)));
  assert.deepEqual(h.siswa.map((s) => [s.n, s.nama, s.jk]), [['0161234568', 'CITRA CONTOH', 'P']], 'nama dengan tanda aneh tidak dimasukkan diam-diam');
  assert.deepEqual(teks('Nama Lengkap;NISN;Jenis Kelamin;No. HP Ayah;Nama Ayah Kandung;Kelas\n"ANDI CONTOH";0161234567;Laki-Laki;0812 3456;BUDI;Kelas 2 A', 2).siswa.map((s) => [s.nama, s.jk, s.hp, s.ayah]), [['ANDI CONTOH', 'L', '0812 3456', 'BUDI']]);
});

test('berkas yang salah mendapat penjelasan, bukan data keliru', () => {
  assert.match(teks('Mapel;KKM\nFikih;75').galat, /kolom Nama/); assert.match(teks('Nama;NISN\n;').galat, /Tidak ada nama/);
  assert.deepEqual(['IV-A', '4B', 'Kelas 6', 'KELAS III', 'VI', '1', 'X', ''].map(tingkatDari), [4, 4, 6, 3, 6, 1, null, null]);
});
