/* Aplikasi kelas: menu ponsel, tema, pencarian, konfirmasi, absensi, buku nilai, penyusun soal, unggah foto. Halaman tetap bisa dipakai tanpa skrip ini. */
(function () {
  'use strict';
  var d = document, $ = function (s, a) { return (a || d).querySelector(s); }, $$ = function (s, a) { return [].slice.call((a || d).querySelectorAll(s)); };
  function h(tag, at) { var el = d.createElement(tag), k; for (k in at || {}) if (at[k] !== null && at[k] !== undefined && at[k] !== false) el.setAttribute(k, at[k] === true ? '' : at[k]); for (var i = 2; i < arguments.length; i++) { var c = arguments[i]; if (c !== null && c !== undefined && c !== false) el.appendChild(typeof c === 'object' ? c : d.createTextNode(c)); } return el; }

  /* kabar „Tersimpan“ tidak muncul lagi saat halaman dimuat ulang */
  if (/[?&]ok=/.test(location.search)) { var u = new URL(location.href); u.searchParams.delete('ok'); history.replaceState(null, '', u.pathname + u.search + u.hash); }

  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/sw.js').catch(function () { /* tanpa mode luring */ });

  /* ── pasang sebagai aplikasi (PWA) ── */
  var pasang = $('[data-pasang]'), janji = null;
  if (pasang && !window.matchMedia('(display-mode: standalone)').matches) {
    window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); janji = e; pasang.hidden = false; });
    if (/iphone|ipad|ipod/i.test(navigator.userAgent)) pasang.hidden = false;
    pasang.addEventListener('click', function () {
      if (janji) { janji.prompt(); janji = null; pasang.hidden = true; }
      else pasang.textContent = 'Ketuk tombol Bagikan, lalu “Tambah ke Layar Utama”';
    });
  }

  /* ── menu ponsel ── */
  var sisi = $('.kls-sisi'), pemicu = null;
  function menu(buka) {
    if (!sisi) return;
    sisi.classList.toggle('buka', buka); d.body.style.overflow = buka ? 'hidden' : '';
    if (buka) { var f = $('.kls-menu a', sisi); if (f) f.focus(); } else if (pemicu) { pemicu.focus(); pemicu = null; }
  }
  $$('[data-buka-menu]').forEach(function (b) { b.addEventListener('click', function (e) { e.preventDefault(); pemicu = b; menu(true); }); });
  $$('[data-tutup-menu]').forEach(function (b) { b.addEventListener('click', function (e) { e.preventDefault(); menu(false); }); });
  d.addEventListener('keydown', function (e) { if (e.key === 'Escape' && sisi && sisi.classList.contains('buka')) menu(false); });
  d.addEventListener('click', function (e) { if (sisi && sisi.classList.contains('buka') && !sisi.contains(e.target) && !(e.target.closest && e.target.closest('[data-buka-menu]'))) menu(false); });
  var aktif = $('.kls-menu [aria-current]'); if (aktif && aktif.scrollIntoView) { var wadah = aktif.closest('.kls-menu'); wadah.scrollTop = Math.max(0, aktif.offsetTop - wadah.clientHeight / 2); }

  /* ── tema ── */
  $$('[data-tema-tombol]').forEach(function (b) { b.addEventListener('click', function () {
    var malam = d.documentElement.getAttribute('data-tema') === 'malam';
    if (malam) d.documentElement.removeAttribute('data-tema'); else d.documentElement.setAttribute('data-tema', 'malam');
    try { localStorage.setItem('yp-tema', malam ? 'siang' : 'malam'); } catch (e) { /* penyimpanan diblokir */ }
  }); });

  /* ── kecil-kecil ── */
  d.addEventListener('change', function (e) { if (e.target.matches && e.target.matches('[data-kirim-langsung]')) e.target.form.submit(); });
  $$('[data-cari]').forEach(function (i) { i.addEventListener('input', function () { var q = i.value.trim().toLowerCase(); $$(i.getAttribute('data-cari')).forEach(function (x) { x.hidden = q !== '' && x.textContent.toLowerCase().indexOf(q) < 0; }); }); });
  d.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-yakin]'); if (b && !window.confirm(b.getAttribute('data-yakin'))) { e.preventDefault(); e.stopPropagation(); } }, true);
  d.addEventListener('submit', function (e) { var f = e.target; if (e.defaultPrevented) return; if (f.__kirim) { e.preventDefault(); return; } if ((f.method || '').toLowerCase() === 'post') { f.__kirim = true; f.classList.add('sedang'); setTimeout(function () { f.__kirim = false; f.classList.remove('sedang'); }, 12000); } });
  window.addEventListener('pageshow', function () { $$('form').forEach(function (f) { f.__kirim = false; f.classList.remove('sedang'); }); });
  $$('[data-obrolan]').forEach(function (o) { o.scrollTop = o.scrollHeight; });
  $$('[data-cetak]').forEach(function (b) { b.addEventListener('click', function () { window.print(); }); });
  $$('[data-pakai-saran]').forEach(function (b) { b.hidden = false; b.addEventListener('click', function () { var t = $('[data-saran]', b.form); t.value = t.getAttribute('data-saran'); t.focus(); }); });

  /* ── ajakan panduan: sekali tutup atau sekali putar, tidak muncul lagi di perangkat ini ── */
  function ingat(k, v) { try { if (v) localStorage.setItem(k, v); return localStorage.getItem(k); } catch (e) { return '1'; } }
  if ($('[data-pdk]')) ingat('yp-kelas-panduan', '1');
  $$('[data-ajak]').forEach(function (a) {
    a.hidden = Boolean(ingat('yp-kelas-panduan'));
    $('.ajak-tutup', a).addEventListener('click', function () { a.hidden = true; ingat('yp-kelas-panduan', '1'); });
  });

  /* ── absensi ── */
  $$('form[data-absen]').forEach(function (f) {
    var hitung = $('[data-hitung-absen]', f), semua = $('[data-semua-hadir]', f);
    function segar() {
      var n = { H: 0, T: 0, S: 0, I: 0, A: 0 };
      $$('input[type=radio]:checked', f).forEach(function (r) { n[r.value]++; var k = $('.ket', r.closest('li')); if (k) { if (r.value === 'H' && !k.value) k.setAttribute('data-sembunyi', ''); else k.removeAttribute('data-sembunyi'); } });
      if (hitung) hitung.textContent = 'Hadir ' + (n.H + n.T) + (n.S ? ', sakit ' + n.S : '') + (n.I ? ', izin ' + n.I : '') + (n.A ? ', alpa ' + n.A : '') + (n.T ? ', terlambat ' + n.T : '');
    }
    f.addEventListener('change', segar); segar();
    if (semua) { semua.hidden = false; semua.addEventListener('click', function () { $$('input[value=H]', f).forEach(function (r) { r.checked = true; }); segar(); }); }
  });

  /* ── buku nilai: hitung langsung, tempel dari Excel, simpan otomatis ── */
  $$('form[data-nilai]').forEach(function (f) {
    var bobot = JSON.parse(f.getAttribute('data-bobot')), kkm = Number(f.getAttribute('data-kkm')), ket = $('[data-simpan-ket]', f), antre = {}, tunda = null, sedang = false;
    var angka = function (s) { s = String(s).trim().replace(',', '.'); var v = Number(s); return s === '' || !isFinite(v) ? null : Math.max(0, Math.min(100, Math.round(v))); };
    function predikat(v) { var r = (100 - kkm) / 3; return v < kkm ? 'D' : v < kkm + r ? 'C' : v < kkm + 2 * r ? 'B' : 'A'; }
    function baris(tr) {
      var per = {}, jumlah = 0, bagi = 0, j;
      $$('[data-j]', tr).forEach(function (td) { var i = $('input', td), v = angka(i ? i.value : td.getAttribute('data-v')); if (i) i.classList.toggle('kurang', v !== null && v < kkm); if (v !== null) (per[td.getAttribute('data-j')] = per[td.getAttribute('data-j')] || []).push(v); });
      for (j in per) if (bobot[j] > 0) { jumlah += per[j].reduce(function (a, b) { return a + b; }, 0) / per[j].length * bobot[j]; bagi += bobot[j]; }
      var akhir = bagi ? Math.round(jumlah / bagi) : null;
      $('[data-akhir]', tr).textContent = akhir === null ? '·' : akhir; $('[data-predikat]', tr).textContent = akhir === null ? '·' : predikat(akhir);
    }
    function catat(i) { antre[i.name] = i.value; if (ket) ket.textContent = 'Menunggu disimpan…'; clearTimeout(tunda); tunda = setTimeout(simpan, 1500); }
    function simpan() {
      if (sedang) { tunda = setTimeout(simpan, 800); return; }
      var kirim = antre, nama = Object.keys(kirim), data = new FormData();
      if (!nama.length) return;
      antre = {}; sedang = true; data.append('mapel', f.elements.mapel.value); nama.forEach(function (n) { data.append(n, kirim[n]); });
      if (ket) ket.textContent = 'Menyimpan…';
      fetch(f.action, { method: 'POST', credentials: 'same-origin', headers: { 'x-otomatis': '1' }, body: data }).then(function (r) { if (!r.ok || r.redirected) throw new Error(); if (ket) ket.textContent = Object.keys(antre).length ? 'Menunggu disimpan…' : 'Semua nilai tersimpan.'; })
        .catch(function () { nama.forEach(function (n) { if (!(n in antre)) antre[n] = kirim[n]; }); if (ket) ket.textContent = 'Belum tersimpan. Periksa sambungan, lalu tekan Simpan nilai.'; }).then(function () { sedang = false; });
    }
    f.addEventListener('input', function (e) { if (e.target.name && e.target.name.indexOf('v.') === 0) { baris(e.target.closest('tr')); catat(e.target); } });
    f.addEventListener('keydown', function (e) {
      var arah = e.key === 'ArrowDown' || e.key === 'Enter' ? 1 : e.key === 'ArrowUp' ? -1 : 0, td = e.target.closest && e.target.closest('td');
      if (!arah || !td || e.target.tagName !== 'INPUT') return;
      e.preventDefault();
      var tr = td.parentNode, n = [].indexOf.call(tr.children, td), lain = arah > 0 ? tr.nextElementSibling : tr.previousElementSibling, i = lain && $('input', lain.children[n]);
      if (i) { i.focus(); i.select(); }
    });
    f.addEventListener('paste', function (e) {
      var teks = (e.clipboardData || window.clipboardData).getData('text'), td = e.target.closest && e.target.closest('td');
      if (!td || !/[\n\t]/.test(teks.trim())) return;
      e.preventDefault();
      var tr = td.parentNode, awal = [].indexOf.call(tr.children, td);
      teks.replace(/\r/g, '').replace(/\n$/, '').split('\n').forEach(function (b) {
        if (!tr) return;
        b.split('\t').forEach(function (v, x) { var i = tr.children[awal + x] && $('input', tr.children[awal + x]); if (i) { var n = angka(v); i.value = n === null ? '' : n; catat(i); } });
        baris(tr); tr = tr.nextElementSibling;
      });
    });
    f.addEventListener('submit', function () { antre = {}; clearTimeout(tunda); });
    window.addEventListener('beforeunload', function (e) { if (Object.keys(antre).length && !f.__kirim) { simpan(); e.preventDefault(); e.returnValue = ''; } });
  });

  /* ── formulir tugas ── */
  $$('form[data-form-tugas]').forEach(function (f) {
    var paket = f.elements.paket, mapel = f.elements.mapel, judul = f.elements.judul, semua = $$('option', paket).slice(1), otomatis = !judul.value || (paket.selectedIndex > 0 && paket.options[paket.selectedIndex].text.indexOf(judul.value) === 0);
    function bentuk() { var j = $('input[name=j]:checked', f).value; $$('[data-hanya]', f).forEach(function (x) { x.hidden = x.getAttribute('data-hanya') !== j; }); paket.required = j === 'soal'; }
    function saring() { var kini = paket.value; semua.forEach(function (o) { if (o.parentNode) o.parentNode.removeChild(o); }); semua.forEach(function (o) { if (o.getAttribute('data-mapel') === mapel.value) paket.appendChild(o); }); paket.value = kini; if (paket.selectedIndex < 0) paket.selectedIndex = 0; }
    f.addEventListener('change', function (e) { if (e.target.name === 'j') bentuk(); if (e.target === mapel) saring(); if (e.target === paket && otomatis && paket.value) judul.value = paket.options[paket.selectedIndex].text.replace(/ \(\d+ soal\)$/, ''); });
    judul.addEventListener('input', function () { otomatis = !judul.value; });
    bentuk(); saring();
  });

  /* ── penyusun soal ── */
  $$('form[data-susun-soal]').forEach(function (f) {
    var wadah = $('[data-susun]', f), daftar = $('[data-susun-daftar]', f), hitung = $('[data-susun-hitung]', f), teks = $('[data-susun-teks]', f), awal = JSON.parse($('script', wadah).textContent), HURUF = 'ABCDE', nomor = 0;
    var NAMA = { pg: 'Pilihan ganda', isian: 'Isian', jodoh: 'Menjodohkan', uraian: 'Uraian' };
    wadah.hidden = false;
    var medan = function (label, el, ket) { return h('label', { class: 'medan' }, h('span', null, label), el, ket ? h('small', null, ket) : null); };
    var ta = function (peran, v, baris, ph) { var x = h('textarea', { 'data-p': peran, rows: baris || 2, maxlength: 1500, placeholder: ph, dir: 'auto' }); x.value = v || ''; return x; };
    var inp = function (peran, v, ph) { var x = h('input', { 'data-p': peran, maxlength: 400, placeholder: ph, dir: 'auto', autocomplete: 'off' }); x.value = v || ''; return x; };
    function kartu(j, v) {
      v = v || {}; nomor++;
      var isi = h('div', { class: 'form' }), no = 'k' + nomor;
      if (j === 'pg') {
        var o = (v.o || []).slice(0, 5); while (o.length < 4) o.push('');
        isi.appendChild(medan('Pertanyaan', ta('t', v.t, 3)));
        var ops = h('div', null, h('span', { class: 'susun-ket' }, 'Pilihan jawaban. Tandai lingkaran di depan jawaban yang benar.'));
        for (var i = 0; i < 5; i++) { var r = h('input', { type: 'radio', name: no, value: i, 'aria-label': 'Jawaban benar ' + HURUF[i] }); r.checked = v.k === i; var x = inp('o', o[i], i === 4 ? 'Boleh kosong' : ''); x.setAttribute('aria-label', 'Pilihan ' + HURUF[i]); ops.appendChild(h('div', { class: 'susun-opsi' }, r, h('b', null, HURUF[i]), x)); }
        isi.appendChild(ops); isi.appendChild(medan('Pembahasan', ta('b', v.b, 1, 'Boleh kosong')));
      } else if (j === 'isian') { isi.appendChild(medan('Pertanyaan', ta('t', v.t))); isi.appendChild(medan('Jawaban', inp('k', v.k), 'Lebih dari satu jawaban yang diterima? Pisahkan dengan tanda |')); isi.appendChild(medan('Pembahasan', ta('b', v.b, 1, 'Boleh kosong'))); }
      else if (j === 'jodoh') isi.appendChild(h('div', { class: 'form-dua' }, medan('Pernyataan', inp('t', v.t)), medan('Pasangannya', inp('k', v.k))));
      else { isi.appendChild(medan('Pertanyaan', ta('t', v.t, 3))); isi.appendChild(medan('Pedoman jawaban', ta('k', v.k, 3), 'Hanya dilihat guru saat menilai.')); }
      var tombol = function (nama, tanda, fn) { var b = h('button', { type: 'button', class: 'tbl tbl-garis tbl-kecil', 'aria-label': nama, title: nama }, tanda); b.addEventListener('click', fn); return b; };
      var k = h('section', { class: 'susun-soal', 'data-jenis': j }, h('div', { class: 'susun-kepala' }, h('b', null, ''), h('span', { class: 'dorong' }),
        tombol('Naikkan', '↑', function () { if (k.previousElementSibling) { daftar.insertBefore(k, k.previousElementSibling); segar(); } }), tombol('Turunkan', '↓', function () { if (k.nextElementSibling) { daftar.insertBefore(k.nextElementSibling, k); segar(); } }),
        tombol('Hapus soal ini', 'Hapus', function () { if (!isiKartu(k).t || window.confirm('Hapus soal ini?')) { k.remove(); segar(); } })), isi);
      return k;
    }
    function isiKartu(k) {
      var a = function (p) { var x = $('[data-p=' + p + ']', k); return x ? x.value.trim() : ''; }, j = k.getAttribute('data-jenis');
      if (j === 'pg') { var c = $('input[type=radio]:checked', k); return { t: a('t'), o: $$('[data-p=o]', k).map(function (x) { return x.value.trim(); }), k: c ? Number(c.value) : -1, b: a('b') }; }
      return { t: a('t'), k: a('k'), b: a('b') };
    }
    function segar() {
      var n = {}, total = 0;
      $$('.susun-soal', daftar).forEach(function (k) { var j = k.getAttribute('data-jenis'); n[j] = (n[j] || 0) + 1; total++; $('.susun-kepala b', k).textContent = NAMA[j] + ' ' + n[j]; });
      hitung.textContent = total ? total + ' soal' : 'Belum ada soal';
      if (total) teks.open = false;
    }
    ['pg', 'jodoh', 'isian', 'uraian'].forEach(function (j) { (awal[j] || []).forEach(function (v) { daftar.appendChild(kartu(j, v)); }); });
    $$('[data-tambah]', wadah).forEach(function (b) { b.addEventListener('click', function () { var k = kartu(b.getAttribute('data-tambah')); daftar.appendChild(k); segar(); k.scrollIntoView({ block: 'center' }); $('textarea,input[data-p]', k).focus({ preventScroll: true }); }); });
    segar(); if (!$('.susun-soal', daftar) && !f.elements.teks.value) { teks.open = false; daftar.appendChild(kartu('pg')); segar(); }
    f.addEventListener('submit', function () {
      var tempel = f.elements.teks.value.trim(), punya = $$('.susun-soal', daftar).map(function (k) { return [k.getAttribute('data-jenis'), isiKartu(k)]; }).filter(function (x) { return x[1].t || x[1].k > -1 || (x[1].o || []).join(''); });
      // Naskah tempelan dipakai hanya bila penyusunnya kosong atau bagian tempel sedang dibuka.
      if (tempel && (teks.open || !punya.length)) { f.elements.mode.value = 'teks'; return; }
      var s = { pg: [], isian: [], jodoh: [], uraian: [] }; punya.forEach(function (x) { s[x[0]].push(x[1]); });
      f.elements.mode.value = 'susun'; f.elements.susunan.value = JSON.stringify(s);
    });
  });

  /* ── foto pekerjaan: diperkecil di perangkat supaya cepat terkirim ── */
  $$('form[data-unggah]').forEach(function (f) {
    var i = $('input[type=file]', f), lihat = $('[data-pratinjau]', f), siap = Promise.resolve(), selesai = false;
    function kecil(b) {
      if (!/^image\//.test(b.type) || b.size < 350000 || !window.createImageBitmap) return Promise.resolve(b);
      return createImageBitmap(b, { imageOrientation: 'from-image' }).then(function (g) {
        var s = Math.min(1, 1600 / Math.max(g.width, g.height)), c = h('canvas', { width: Math.round(g.width * s), height: Math.round(g.height * s) });
        c.getContext('2d').drawImage(g, 0, 0, c.width, c.height);
        return new Promise(function (ok) { c.toBlob(function (x) { ok(x && x.size < b.size ? new File([x], b.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : b); }, 'image/jpeg', 0.82); });
      }).catch(function () { return b; });
    }
    i.addEventListener('change', function () {
      if (selesai) return;
      var l = [].slice.call(i.files, 0, 5);
      lihat.textContent = ''; l.forEach(function (b) { if (/^image\//.test(b.type)) { var g = h('img', { alt: b.name }); g.src = URL.createObjectURL(b); lihat.appendChild(g); } else lihat.appendChild(h('span', { class: 'cap' }, b.name)); });
      siap = Promise.all(l.map(kecil)).then(function (x) { try { var dt = new DataTransfer(); x.forEach(function (b) { dt.items.add(b); }); selesai = true; i.files = dt.files; } catch (e) { /* peramban lama: kirim aslinya */ } selesai = false; });
    });
    f.addEventListener('submit', function (e) { if (f.__siap) return; e.preventDefault(); siap.then(function () { f.__siap = true; f.submit(); }); }, true);
  });
})();
