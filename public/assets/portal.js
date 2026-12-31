/* yapida.sch.id — portal: papan PIN acak, unggah foto (dikecilkan di perangkat), album, alat Markdown, penjaga formulir. */
(function () {
  'use strict';
  var d = document;
  var $ = function (s, c) { return (c || d).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || d).querySelectorAll(s)); };
  d.documentElement.classList.add('js');

  /* ── papan PIN ─────────────────────────────────────────── */
  $$('[data-pinpad]').forEach(function (papan) {
    var form = papan.closest('form'), mode = papan.getAttribute('data-pinpad');
    var titik = $$('[data-pin-titik] i', papan), judul = $('[data-pin-judul]', papan), ket = $('[data-pin-ket]', papan);
    var k1 = $('[data-pin-k]', papan), k2 = $('[data-pin-k2]', papan), akun = form && $('[data-pin-akun]', form);
    var isi = [], tahap = 1, kirim = false, judulAsli = judul.textContent, ketAsli = ket.textContent;
    var lukis = function () { titik.forEach(function (t, i) { t.classList.toggle('isi', i < isi.length); }); };
    var goyang = function (pesan) { papan.classList.remove('goyang'); void papan.offsetWidth; papan.classList.add('goyang'); if (pesan) ket.textContent = pesan; if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate([40, 30, 40]); };
    var siap = function () { return !akun || akun.value; };
    var mati = function () { papan.classList.toggle('mati', !siap()); };
    if (akun) { akun.addEventListener('change', function () { mati(); isi = []; lukis(); ket.textContent = ketAsli; }); mati(); }
    var selesai = function () {
      if (mode === 'buat' && tahap === 1) {
        k1.value = isi.join(''); isi = []; tahap = 2; lukis();
        judul.textContent = 'Ulangi PIN'; ket.textContent = 'Ketuk 5 angka yang sama sekali lagi.';
        return;
      }
      (mode === 'buat' ? k2 : k1).value = isi.join('');
      kirim = true; papan.classList.add('kirim'); ket.textContent = 'Memeriksa…';
      var kode = form.querySelector('[name="kode"]');
      if (kode && !kode.value.trim()) { kirim = false; papan.classList.remove('kirim'); isi = []; tahap = 1; k1.value = ''; lukis(); judul.textContent = judulAsli; goyang('Isi kode pemasangan dulu.'); kode.focus(); return; }
      form.submit();
    };
    papan.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b || kirim) return;
      if (!siap()) { goyang('Pilih akun dulu.'); if (akun) akun.focus(); return; }
      if (b.hasAttribute('data-pin-hapus')) { isi.pop(); lukis(); return; }
      if (b.hasAttribute('data-pin-ulang')) { isi = []; lukis(); return; }
      var pos = b.getAttribute('data-pos');
      if (pos === null || isi.length >= 5) return;
      isi.push(pos); lukis();
      b.classList.remove('ketuk'); void b.offsetWidth; b.classList.add('ketuk');
      if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(10);
      if (isi.length === 5) { if (mode === 'buat' && tahap === 1) selesai(); else { kirim = true; setTimeout(function () { kirim = false; selesai(); }, 160); } }
    });
    if (form) form.addEventListener('submit', function (e) { if (!kirim) e.preventDefault(); });
    if (d.querySelector('.p-kilat-galat')) goyang();
  });

  /* ── menu samping ──────────────────────────────────────── */
  var sisi = $('[data-sisi]');
  $$('[data-sisi-buka]').forEach(function (b) { b.addEventListener('click', function () { sisi.classList.toggle('buka'); }); });
  d.addEventListener('click', function (e) { if (sisi && sisi.classList.contains('buka') && !e.target.closest('[data-sisi],[data-sisi-buka]')) sisi.classList.remove('buka'); });

  /* ── konfirmasi, cetak ─────────────────────────────────── */
  $$('form[data-yakin]').forEach(function (f) { f.addEventListener('submit', function (e) { if (!window.confirm(f.getAttribute('data-yakin'))) e.preventDefault(); }); });
  $$('[data-cetak]').forEach(function (b) { b.addEventListener('click', function () { window.print(); }); });

  /* ── penjaga formulir ──────────────────────────────────── */
  var kotor = false;
  $$('form[data-form-jaga]').forEach(function (f) {
    f.addEventListener('input', function () { kotor = true; });
    f.addEventListener('submit', function () { kotor = false; });
  });
  window.addEventListener('beforeunload', function (e) { if (kotor) { e.preventDefault(); e.returnValue = ''; } });

  /* ── unggah: foto dikecilkan di perangkat (EXIF ikut terbuang), PDF dikirim apa adanya ── */
  function kecilkan(file, maks, mutu) {
    return new Promise(function (ok, gagal) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var s = Math.min(1, maks / Math.max(img.naturalWidth, img.naturalHeight)), w = Math.round(img.naturalWidth * s), h = Math.round(img.naturalHeight * s);
        var cv = d.createElement('canvas'); cv.width = w; cv.height = h;
        var cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, h); cx.drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(url);
        cv.toBlob(function (b) { b ? ok(b) : gagal(new Error('Foto tidak bisa diproses.')); }, 'image/jpeg', mutu);
      };
      img.onerror = function () { URL.revokeObjectURL(url); gagal(new Error('Berkas ini bukan foto yang bisa dibaca.')); };
      img.src = url;
    });
  }
  var unitForm = function (el) { var f = el.closest('form'); var s = f && f.querySelector('[name="unit"]'); return s ? s.value : ''; };
  function kirimBerkas(file, jenis, unit) {
    var siapkan = jenis === 'pdf' ? Promise.resolve([file, null]) : Promise.all([kecilkan(file, 1920, 0.86), kecilkan(file, 640, 0.8)]);
    return siapkan.then(function (b) {
      var fd = new FormData(); fd.append('berkas', b[0], 'berkas'); if (b[1]) fd.append('kecil', b[1], 'kecil'); fd.append('jenis', jenis); fd.append('unit', unit);
      return fetch('/portal/unggah', { method: 'POST', body: fd, credentials: 'same-origin' }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Unggahan gagal.'); return j; }); });
    });
  }
  window.YapidaUnggah = { kirimBerkas: kirimBerkas };
  $$('[data-unggah]').forEach(function (w) {
    var jenis = w.getAttribute('data-unggah'), inp = $('input[type="hidden"]', w), pra = $('[data-pratinjau]', w), st = $('[data-unggah-status]', w), hapus = $('[data-unggah-hapus]', w);
    $('input[type="file"]', w).addEventListener('change', function () {
      var file = this.files && this.files[0]; this.value = '';
      if (!file) return;
      st.textContent = 'Mengunggah…';
      kirimBerkas(file, jenis, unitForm(w)).then(function (j) {
        inp.value = j.f; kotor = true; hapus.hidden = false; st.textContent = 'Tersimpan ✓ — jangan lupa tekan Simpan.';
        pra.innerHTML = jenis === 'pdf' ? '<a target="_blank" rel="noopener"></a>' : '<img alt="">';
        var el = pra.firstChild; if (jenis === 'pdf') { el.href = j.url; el.textContent = 'PDF terunggah — lihat'; } else el.src = j.urlKecil || j.url;
      }).catch(function (e) { st.textContent = e.message; });
    });
    hapus.addEventListener('click', function () { inp.value = ''; pra.innerHTML = ''; hapus.hidden = true; kotor = true; st.textContent = ''; });
  });

  /* ── album foto & video: tambah banyak, ganti, sampul, keterangan, urutkan, hapus ── */
  var MAKS_VIDEO = 95 * 1024 * 1024;
  // Sampul video dari bingkai di detik ke-1 (atau sepertiga durasi untuk video pendek). Bila peramban tidak bisa membaca
  // videonya (mis. HEVC di Chrome), dibuat sampul polos — mesin kompres tetap mengubah videonya ke H.264.
  function posterVideo(file) {
    var tipe = /webm/i.test(file.type) ? 'video/webm' : 'video/mp4';
    // Isi berkas disalin ke Blob baru bertipe video (nama & tipe kiriman tidak ikut) → alamat blob: milik halaman ini.
    return new Response(file.stream()).blob().then(function (isi) { return new Blob([isi], { type: tipe }); }).then(function (salinan) { return new Promise(function (ok) {
      var url = URL.createObjectURL(salinan), v = d.createElement('video'), selesai = false;
      v.muted = true; v.playsInline = true; v.preload = 'auto';
      var beres = function (blob) { if (selesai) return; selesai = true; clearTimeout(t); var dur = isFinite(v.duration) ? v.duration : 0; v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); ok({ blob: blob, d: dur }); };
      var polos = function () {
        var cv = d.createElement('canvas'); cv.width = 1280; cv.height = 720; var cx = cv.getContext('2d');
        var g = cx.createLinearGradient(0, 0, 1280, 720); g.addColorStop(0, '#0b3d2c'); g.addColorStop(1, '#14523c'); cx.fillStyle = g; cx.fillRect(0, 0, 1280, 720);
        cx.fillStyle = 'rgba(255,249,227,.92)'; cx.beginPath(); cx.arc(640, 330, 90, 0, Math.PI * 2); cx.fill();
        cx.fillStyle = '#0b3d2c'; cx.beginPath(); cx.moveTo(612, 280); cx.lineTo(612, 380); cx.lineTo(698, 330); cx.closePath(); cx.fill();
        cx.fillStyle = '#ecd990'; cx.font = '600 34px system-ui,sans-serif'; cx.textAlign = 'center'; cx.fillText(String(file.name || 'Video').slice(0, 60), 640, 500);
        cv.toBlob(function (b) { beres(b); }, 'image/jpeg', 0.88);
      };
      var t = setTimeout(polos, 20000);
      v.addEventListener('error', polos);
      v.addEventListener('loadedmetadata', function () { var dur = isFinite(v.duration) ? v.duration : 2; v.currentTime = Math.min(1, dur / 3); });
      v.addEventListener('seeked', function () {
        try {
          if (!v.videoWidth) return polos();
          var s = Math.min(1, 1920 / Math.max(v.videoWidth, v.videoHeight)), w = Math.round(v.videoWidth * s), h = Math.round(v.videoHeight * s);
          var cv = d.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').drawImage(v, 0, 0, w, h);
          cv.toBlob(function (b) { b ? beres(b) : polos(); }, 'image/jpeg', 0.88);
        } catch (e) { polos(); }
      }, { once: true });
      v.src = url;
    }); });
  }
  function kirimVideo(file, unit, kemajuan) {
    if (file.size > MAKS_VIDEO) return Promise.reject(new Error('Video ' + file.name + ' lebih dari 95 MB — potong menjadi beberapa bagian.'));
    var jenis = /webm/i.test(file.type) || /\.webm$/i.test(file.name) ? 'webm' : 'mp4';
    return new Promise(function (ok, gagal) {
      var x = new XMLHttpRequest();
      x.open('POST', '/portal/unggah-video?unit=' + encodeURIComponent(unit) + '&jenis=' + jenis);
      x.setRequestHeader('content-type', 'application/octet-stream'); x.setRequestHeader('accept', 'application/json');
      x.upload.onprogress = function (e) { if (e.lengthComputable && kemajuan) kemajuan(e.loaded / e.total); };
      x.onload = function () { var j = {}; try { j = JSON.parse(x.responseText); } catch (e) { j = {}; } if (x.status >= 200 && x.status < 300 && j.v) ok(j); else gagal(new Error(j.error || 'Unggahan video gagal.')); };
      x.onerror = function () { gagal(new Error('Jaringan terputus saat mengunggah video.')); };
      x.send(file);
    });
  }
  /** Satu berkas (foto atau video) → satu butir album. */
  function butirDari(file, unit, lapor) {
    if (/^video\//.test(file.type) || /\.(mp4|mov|m4v|webm)$/i.test(file.name)) {
      lapor('Menyiapkan sampul video…');
      return posterVideo(file).then(function (p) {
        if (!p.blob) throw new Error('Sampul video ' + file.name + ' gagal dibuat.');
        return kirimBerkas(new File([p.blob], 'sampul.jpg', { type: 'image/jpeg' }), 'gambar', unit).then(function (s) {
          return kirimVideo(file, unit, function (r) { lapor('Mengunggah video ' + Math.round(r * 100) + '%…'); }).then(function (j) {
            var b = { f: s.f, k: s.k, v: j.v }; if (p.d > 0) b.d = Math.round(p.d); return b;
          });
        });
      });
    }
    return kirimBerkas(file, 'gambar', unit).then(function (j) { return { f: j.f, k: j.k }; });
  }
  var durasi = function (s) { s = Math.round(s || 0); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); };
  $$('[data-galeri]').forEach(function (g) {
    var inp = $('input[type="hidden"]', g), kisi = $('[data-galeri-kisi]', g), st = $('[data-unggah-status]', g), hitung = $('[data-galeri-hitung]', g);
    var BERKAS = /^\d{4}\/\d{2}\/[0-9a-z]{16,40}(_k)?\.(jpg|png|webp)$/, VIDEO = /^\d{4}\/\d{2}\/[0-9a-z]{16,40}\.(mp4|webm)$/;
    var jalur = function (f, re) { var n = String(f || ''); return re.test(n) ? '/f/' + n.split('/').map(encodeURIComponent).join('/') : ''; };
    var foto = []; try { foto = JSON.parse(inp.value || '[]'); } catch (e) { foto = []; }
    var simpanNilai = function () { inp.value = JSON.stringify(foto); kotor = true; };
    var gantiInp = d.createElement('input'); gantiInp.type = 'file'; gantiInp.hidden = true; gantiInp.accept = 'image/*,video/mp4,video/quicktime,video/webm,.mov,.m4v'; g.appendChild(gantiInp);
    var ganti = -1, tarik = null;
    var tulisHitung = function () {
      if (!hitung) return;
      var nv = foto.filter(function (p) { return p.v; }).length, nf = foto.length - nv;
      hitung.textContent = foto.length ? nf + ' foto' + (nv ? ' · ' + nv + ' video' : '') + ' · butir pertama (★) menjadi sampul album.' : 'Belum ada foto atau video.';
    };
    var lukis = function () {
      kisi.innerHTML = '';
      foto.forEach(function (p, i) {
        var el = d.createElement('div'); el.className = 'p-galeri-butir' + (p.v ? ' p-galeri-video' : '') + (i === 0 ? ' p-galeri-sampul' : ''); el.draggable = true;
        el.innerHTML = '<div class="p-galeri-pra"><img alt=""></div><input type="text" maxlength="200" placeholder="Keterangan (opsional)"><div class="p-galeri-alat"><button type="button" data-a="sampul" aria-label="Jadikan sampul album" title="Jadikan sampul">★</button><button type="button" data-a="kiri" aria-label="Geser ke kiri">‹</button><button type="button" data-a="kanan" aria-label="Geser ke kanan">›</button><button type="button" data-a="ganti" aria-label="Ganti berkas" title="Ganti dengan foto/video lain">⟳</button><button type="button" data-a="hapus" aria-label="Hapus">✕</button></div>';
        el.querySelector('img').src = jalur(p.k || p.f, BERKAS);
        if (p.v) {
          var tanda = d.createElement('button'); tanda.type = 'button'; tanda.className = 'p-galeri-putar'; tanda.setAttribute('data-a', 'putar'); tanda.setAttribute('aria-label', 'Putar video');
          tanda.textContent = '▶ ' + (p.d ? durasi(p.d) : 'video'); el.querySelector('.p-galeri-pra').appendChild(tanda);
        }
        var ket = el.querySelector('input'); ket.value = p.ket || '';
        ket.addEventListener('input', function () { p.ket = ket.value; simpanNilai(); });
        el.addEventListener('click', function (e) {
          var a = e.target.getAttribute && e.target.getAttribute('data-a'); if (!a) return;
          if (a === 'putar') {
            var pra = el.querySelector('.p-galeri-pra'), vid = d.createElement('video');
            vid.controls = true; vid.playsInline = true; vid.preload = 'metadata'; vid.poster = jalur(p.f, BERKAS); vid.src = jalur(p.v, VIDEO);
            pra.innerHTML = ''; pra.appendChild(vid); vid.play().catch(function () {}); return;
          }
          if (a === 'ganti') { ganti = i; gantiInp.click(); return; }
          if (a === 'hapus' && !window.confirm(p.v ? 'Hapus video ini dari album?' : 'Hapus foto ini dari album?')) return;
          if (a === 'hapus') foto.splice(i, 1);
          if (a === 'sampul' && i > 0) foto.unshift(foto.splice(i, 1)[0]);
          if (a === 'kiri' && i > 0) foto.splice(i - 1, 0, foto.splice(i, 1)[0]);
          if (a === 'kanan' && i < foto.length - 1) foto.splice(i + 1, 0, foto.splice(i, 1)[0]);
          simpanNilai(); lukis();
        });
        el.addEventListener('dragstart', function () { tarik = i; el.classList.add('tarik'); });
        el.addEventListener('dragend', function () { el.classList.remove('tarik'); });
        el.addEventListener('dragover', function (e) { e.preventDefault(); });
        el.addEventListener('drop', function (e) { e.preventDefault(); if (tarik === null || tarik === i) return; foto.splice(i, 0, foto.splice(tarik, 1)[0]); tarik = null; simpanNilai(); lukis(); });
        kisi.appendChild(el);
      });
      tulisHitung();
    };
    lukis();
    var lapor = function (t) { st.textContent = t; };
    var tambah = function (files) {
      var n = 0, gagal = [], total = files.length;
      var berikut = function () {
        if (!files.length) { st.textContent = n + ' butir ditambahkan' + (gagal.length ? ', ' + gagal.length + ' gagal (' + gagal.join('; ') + ')' : '') + ' — tekan Simpan.'; return; }
        var f = files.shift(), ke = n + gagal.length + 1;
        butirDari(f, unitForm(g), function (t) { lapor('[' + ke + '/' + total + '] ' + t); }).then(function (b) { foto.push(b); n++; simpanNilai(); lukis(); }, function (e) { gagal.push(e.message); }).then(berikut);
      };
      berikut();
    };
    $$('input[data-galeri-foto], input[data-galeri-video]', g).forEach(function (fi) {
      fi.addEventListener('change', function () { var files = Array.prototype.slice.call(this.files || []); this.value = ''; if (files.length) tambah(files); });
    });
    gantiInp.addEventListener('change', function () {
      var f = this.files && this.files[0], i = ganti; this.value = ''; ganti = -1;
      if (!f || i < 0 || !foto[i]) return;
      butirDari(f, unitForm(g), lapor).then(function (b) { if (foto[i].ket) b.ket = foto[i].ket; foto[i] = b; simpanNilai(); lukis(); st.textContent = 'Berkas diganti — tekan Simpan.'; }, function (e) { st.textContent = e.message; });
    });
  });

  /* ── alat Markdown ─────────────────────────────────────── */
  $$('[data-md]').forEach(function (w) {
    var ta = $('textarea', w);
    var sisip = function (sebelum, sesudah) {
      var a = ta.selectionStart, b = ta.selectionEnd, v = ta.value, pilih = v.slice(a, b);
      ta.value = v.slice(0, a) + sebelum + pilih + sesudah + v.slice(b);
      ta.focus(); ta.selectionStart = a + sebelum.length; ta.selectionEnd = a + sebelum.length + pilih.length; kotor = true;
    };
    $$('[data-md-sisip]', w).forEach(function (b) { b.addEventListener('click', function () { var p = b.getAttribute('data-md-sisip').split('|'); sisip(p[0], p[1] || ''); }); });
    $$('[data-md-awal]', w).forEach(function (b) {
      b.addEventListener('click', function () {
        var pre = b.getAttribute('data-md-awal'), a = ta.selectionStart, b2 = ta.selectionEnd, v = ta.value;
        var awal = v.lastIndexOf('\n', a - 1) + 1, akhir = v.indexOf('\n', b2); if (akhir < 0) akhir = v.length;
        var blok = v.slice(awal, akhir).split('\n').map(function (l) { return l.indexOf(pre) === 0 ? l : pre + l; }).join('\n');
        ta.value = v.slice(0, awal) + blok + v.slice(akhir); ta.focus(); kotor = true;
      });
    });
    $$('[data-md-gambar]', w).forEach(function (b) {
      b.addEventListener('click', function () {
        var fi = d.createElement('input'); fi.type = 'file'; fi.accept = 'image/*';
        fi.addEventListener('change', function () {
          var f = fi.files && fi.files[0]; if (!f) return;
          b.textContent = 'Mengunggah…';
          kirimBerkas(f, 'gambar', unitForm(w)).then(function (j) { sisip('\n![Keterangan foto](' + j.url + ')\n', ''); b.textContent = 'Foto'; }, function (e) { b.textContent = 'Foto'; window.alert(e.message); });
        });
        fi.click();
      });
    });
  });
})();

/* ── dokumen cetak: pratinjau langsung (sertifikat, kwitansi, surat, kop) ── */
(function () {
  'use strict';
  var d = document;
  Array.prototype.slice.call(d.querySelectorAll('form[data-pratinjau]')).forEach(function (form) {
    // Alamat tujuan dipilih dari daftar tetap (atribut halaman hanya menyebut jenis dokumennya).
    var TUJUAN = { penghargaan: '/portal/cetak/penghargaan/pratinjau', kwitansi: '/portal/cetak/kwitansi/pratinjau', surat: '/portal/cetak/surat/pratinjau', kop: '/portal/cetak/kop/pratinjau' };
    var jenisDok = (/^\/portal\/cetak\/([a-z]+)\/pratinjau$/.exec(form.getAttribute('data-pratinjau') || '') || [])[1];
    var url = Object.prototype.hasOwnProperty.call(TUJUAN, jenisDok) ? TUJUAN[jenisDok] : '';
    if (!url) return;
    var bingkai = d.querySelector('[data-pratinjau-bingkai]'), wadah = bingkai && bingkai.parentNode, st = d.querySelector('[data-pratinjau-status]');
    if (!bingkai) return;
    var tunda = null;
    bingkai.addEventListener('load', function () { if (wadah) wadah.classList.remove('muat-ulang'); if (st) st.textContent = 'Berubah otomatis saat Anda mengetik.'; });
    function kirim() {
      // Salinan isian dikirim lewat formulir tersembunyi ke bingkai pratinjau (tanpa menyusun HTML di peramban).
      var f = d.createElement('form'); f.method = 'post'; f.action = url; f.target = 'pratinjau-dok'; f.hidden = true;
      Array.prototype.slice.call(form.elements).forEach(function (el) {
        if (!el.name || el.disabled || el.type === 'file' || el.type === 'submit' || el.type === 'button') return;
        if ((el.type === 'radio' || el.type === 'checkbox') && !el.checked) return;
        var x = d.createElement('input'); x.type = 'hidden'; x.name = el.name; x.value = el.value; f.appendChild(x);
      });
      d.body.appendChild(f);
      if (wadah) wadah.classList.add('muat-ulang');
      if (st) st.textContent = 'Memperbarui…';
      f.submit();
      d.body.removeChild(f);
    }
    var jadwal = function () { clearTimeout(tunda); tunda = setTimeout(kirim, 450); };
    form.addEventListener('input', jadwal);
    form.addEventListener('change', jadwal);
    // Foto yang baru diunggah mengubah input tersembunyi tanpa memicu „input“: periksa berkala dengan murah.
    var jejak = '';
    setInterval(function () { var v = Array.prototype.slice.call(form.querySelectorAll('input[type="hidden"]')).map(function (x) { return x.value; }).join('|'); if (v !== jejak) { if (jejak) jadwal(); jejak = v; } }, 1200);
    kirim();
  });
})();

/* ── saring baris tabel (rak perpustakaan, daftar panjang) + fitur kesiswaan, pesan, grafik ── */
(function () {
  'use strict';
  var d = document;
  var $ = function (s, c) { return (c || d).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || d).querySelectorAll(s)); };
  var kirimBerkas = function (f, j, u) { return window.YapidaUnggah.kirimBerkas(f, j, u); };
  Array.prototype.slice.call(document.querySelectorAll('input[data-saring-baris]')).forEach(function (inp) {
    var tabel = document.querySelector(inp.getAttribute('data-saring-baris'));
    if (!tabel) return;
    var baris = Array.prototype.slice.call(tabel.querySelectorAll('tbody tr'));
    inp.addEventListener('input', function () {
      var kata = inp.value.toLowerCase().split(/\s+/).filter(Boolean);
      baris.forEach(function (tr) { var t = tr.getAttribute('data-cari') || ''; tr.hidden = !kata.every(function (k) { return t.indexOf(k) >= 0; }); });
    });
  });

  /* ── kesiswaan: saringan langsung, unggah seret-lepas, pekerjaan bertahap, cetak ── */
  $$('form[data-saring-otomatis]').forEach(function (f) {
    $$('select', f).forEach(function (s) { s.addEventListener('change', function () { if (f.requestSubmit) f.requestSubmit(); else f.submit(); }); });
  });
  $$('[data-jatuh]').forEach(function (z) {
    var inp = $('input[type=file]', z), nama = $('[data-jatuh-nama]', z);
    var tampil = function () {
      var b = inp.files && inp.files[0];
      if (nama) nama.textContent = b ? (inp.files.length > 1 ? '✓ ' + inp.files.length + ' berkas dipilih' : '✓ ' + b.name + ' (' + Math.ceil(b.size / 1024) + ' KB)') : '';
      z.classList.toggle('terisi', !!b);
    };
    inp.addEventListener('change', tampil);
    ['dragenter', 'dragover'].forEach(function (e) { z.addEventListener(e, function (ev) { ev.preventDefault(); z.classList.add('seret'); }); });
    ['dragleave', 'drop'].forEach(function (e) { z.addEventListener(e, function () { z.classList.remove('seret'); }); });
    z.addEventListener('drop', function (ev) { ev.preventDefault(); if (ev.dataTransfer && ev.dataTransfer.files.length) { inp.files = ev.dataTransfer.files; tampil(); } });
  });
  $$('form[data-impor]').forEach(function (f) {
    f.addEventListener('submit', function () { var b = $('button[type=submit]', f); if (b) { b.disabled = true; b.textContent = 'Membaca file…'; } });
  });
  $$('[data-kerja]').forEach(function (kotak) {
    if (kotak.getAttribute('data-selesai') === '1') return;
    var id = kotak.getAttribute('data-kerja'), bar = $('.ks-progres span', kotak), teks = $('[data-kerja-teks]', kotak), lanjut = $('.ks-kerja-lanjut', kotak);
    if (lanjut) lanjut.hidden = true;
    var ubin = $$('.g-ubin-nilai', kotak), gagal = 0;
    var angka = function (n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };
    var langkah = function () {
      fetch('/portal/kerja/' + encodeURIComponent(id) + '/lanjut', { method: 'POST', headers: { accept: 'application/json' }, credentials: 'same-origin' })
        .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        .then(function (j) {
          gagal = 0;
          var persen = j.total ? Math.round(j.pos / j.total * 100) : 100;
          if (bar) bar.style.width = persen + '%';
          var pb = $('.ks-progres', kotak); if (pb) pb.setAttribute('aria-valuenow', j.pos);
          if (j.hasil && ubin.length >= 4) { ubin[0].textContent = angka(j.hasil.baru); ubin[1].textContent = angka(j.hasil.ubah); ubin[2].textContent = angka(j.hasil.lewat); ubin[3].textContent = angka(j.hasil.gagalN); }
          if (j.selesai) { if (teks) teks.textContent = 'Selesai — ' + angka(j.total) + ' baris diproses. Memuat hasil…'; setTimeout(function () { location.reload(); }, 600); return; }
          if (teks) teks.textContent = 'Memproses ' + angka(j.pos) + ' dari ' + angka(j.total) + ' baris… jangan tutup halaman ini.';
          langkah();
        })
        .catch(function () {
          gagal += 1;
          if (gagal > 4) { if (teks) teks.textContent = 'Koneksi terputus. Tekan Lanjutkan untuk meneruskan.'; if (lanjut) lanjut.hidden = false; return; }
          setTimeout(langkah, 1500 * gagal);
        });
    };
    langkah();
  });
  $$('[data-cetak-halaman]').forEach(function (b) { b.addEventListener('click', function () { window.print(); }); });

  /* ── grafik: keterangan saat disorot / difokus (teks lewat textContent) ── */
  var tip = null;
  var tunjuk = function (el, x, y) {
    if (!tip) { tip = d.createElement('div'); tip.className = 'g-tip'; tip.setAttribute('role', 'status'); d.body.appendChild(tip); }
    tip.textContent = el.getAttribute('data-tip');
    tip.hidden = false;
    var w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, x - w / 2)) + 'px';
    tip.style.top = Math.max(8, y - h - 12) + 'px';
  };
  var sembunyi = function () { if (tip) tip.hidden = true; };
  $$('[data-tip]').forEach(function (el) {
    el.addEventListener('pointermove', function (e) { tunjuk(el, e.clientX, e.clientY); });
    el.addEventListener('pointerleave', sembunyi);
    el.addEventListener('focus', function () { var r = el.getBoundingClientRect(); tunjuk(el, r.left + r.width / 2, r.top); });
    el.addEventListener('blur', sembunyi);
  });

  /* ── impor data guru: foto banyak dikecilkan & diunggah dulu, lalu peta nama file → kunci foto dikirim ── */
  $$('form[data-impor-guru]').forEach(function (f) {
    var inp = $('input[data-foto-banyak]', f), peta = $('input[name="peta_foto"]', f), st = $('[data-foto-status]', f), siap = false;
    if (!inp || !peta) return;
    f.addEventListener('submit', function (ev) {
      if (siap || !inp.files || !inp.files.length) return;
      ev.preventDefault();
      var berkas = Array.prototype.slice.call(inp.files, 0, 300), hasil = {}, i = 0, tombol = $('button[type=submit]', f);
      if (tombol) { tombol.disabled = true; }
      var lanjut = function () {
        if (i >= berkas.length) {
          peta.value = JSON.stringify(hasil);
          inp.value = '';
          siap = true;
          if (st) st.textContent = 'Foto siap — membaca file Excel…';
          f.submit();
          return;
        }
        var b = berkas[i];
        if (st) st.textContent = 'Mengecilkan & mengunggah foto ' + (i + 1) + ' dari ' + berkas.length + '…';
        kirimBerkas(b, 'gambar', '').then(function (j) { hasil[b.name] = j.f; }).catch(function () { /* foto rusak dilewati */ }).then(function () { i += 1; lanjut(); });
      };
      lanjut();
    });
  });

  /* ── pilihan yang langsung dikirim (kotak email, lembaga) ── */
  $$('[data-kirim-otomatis]').forEach(function (s) { s.addEventListener('change', function () { if (s.form) s.form.submit(); }); });

  /* ── lonceng: semua yang belum dibaca (email, pendaftar, pesan, saran, tinjauan) dan notifikasi perangkat ── */
  (function () {
    var lonceng = $('[data-lonceng]');
    /* Tidak memeriksa di halaman papan PIN (masuk / ganti PIN): jawaban server bisa merender ulang papan dan mengganti kuki tantangannya. */
    if (!lonceng || !window.fetch || d.querySelector('[data-pinpad]')) return;
    var judulAsli = d.title, cap = 0, penuh = 0, daftar = $('[data-lonceng-daftar]', lonceng), angka = $('[data-lonceng-n]', lonceng);
    var pas = function (el, n) { el.hidden = !n; el.textContent = n > 99 ? '99+' : String(n || ''); };
    var tampil = function (j) {
      cap = j.cap; penuh = Date.now();
      pas(angka, j.total);
      lonceng.classList.toggle('ada', j.total > 0);
      $('summary', lonceng).setAttribute('aria-label', j.total ? 'Pemberitahuan: ' + j.total + ' belum dibaca' : 'Pemberitahuan: semua sudah dibaca');
      d.title = (j.total ? '(' + j.total + ') ' : '') + judulAsli;
      $$('[data-lencana]').forEach(function (el) { var k = el.getAttribute('data-lencana'); var b = j.butir.filter(function (x) { return x.jenis === k; })[0]; pas(el, b ? b.n : 0); });
      daftar.textContent = '';
      if (!j.butir.length) { var li = d.createElement('li'); li.className = 'p-kecil'; li.textContent = 'Semua sudah dibaca.'; daftar.appendChild(li); }
      j.butir.forEach(function (x) { var li = d.createElement('li'), a = d.createElement('a'), b = d.createElement('b'), s = d.createElement('span'); a.href = x.href; b.className = 'p-lencana'; b.textContent = x.n > 99 ? '99+' : x.n; s.textContent = x.label.charAt(0).toUpperCase() + x.label.slice(1); a.appendChild(b); a.appendChild(s); li.appendChild(a); daftar.appendChild(li); });
      try { if (navigator.setAppBadge) navigator.setAppBadge(j.total || 0).catch(function () {}); } catch (e) { /* tidak didukung */ }
    };
    var periksa = function () {
      /* Selama tidak ada yang baru server cukup membaca satu penanda kecil; hitungan penuh paling lama tiap 10 menit. */
      fetch('/portal/notif' + (cap && Date.now() - penuh < 600000 ? '?cap=' + cap : ''), { headers: { accept: 'application/json' }, credentials: 'same-origin', cache: 'no-store' })
        .then(function (r) { return r.ok && !r.redirected ? r.json() : null; })
        .then(function (j) { if (j && !j.sama) tampil(j); })
        .catch(function () { /* coba lagi nanti */ });
    };
    periksa();
    setInterval(function () { if (!d.hidden) periksa(); }, 30000);
    d.addEventListener('visibilitychange', function () { if (!d.hidden) periksa(); });
    d.addEventListener('click', function (e) { if (lonceng.open && !lonceng.contains(e.target)) lonceng.open = false; });

    /* notifikasi walau portal tertutup */
    var izin = $$('[data-notif-izin]'), ket = $$('[data-notif-ket]');
    var kata = function (t) { ket.forEach(function (k) { k.textContent = t; }); };
    var bisa = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(function () {});
    if (!bisa) { kata(/iPhone|iPad/.test(navigator.userAgent) ? 'Di iPhone, pasang dulu aplikasinya: tekan Bagikan, lalu Tambah ke Layar Utama. Sesudah itu buka dari ikonnya dan nyalakan di sini.' : 'Peramban ini belum mendukung notifikasi.'); return; }
    var kirim = function (isi, tetap) { return fetch('/portal/notif/langganan', { method: 'POST', credentials: 'same-origin', keepalive: Boolean(tetap), headers: { 'content-type': 'application/json' }, body: JSON.stringify(isi) }).then(function (r) { if (!r.ok) throw new Error('gagal'); }); };
    var keByte = function (s) { var b = atob(s.replace(/-/g, '+').replace(/_/g, '/')), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };
    var pasang = function () {
      return Promise.all([navigator.serviceWorker.ready, fetch('/portal/notif/kunci', { credentials: 'same-origin' }).then(function (r) { return r.json(); })])
        .then(function (x) { return x[0].pushManager.getSubscription().then(function (s) { return s || x[0].pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keByte(x[1].kunci) }); }); })
        .then(function (s) { return kirim({ endpoint: s.endpoint }); });
    };
    var nyala = function () { izin.forEach(function (b) { b.hidden = true; }); kata('Notifikasi menyala di perangkat ini.'); };
    if (Notification.permission === 'granted') pasang().then(nyala).catch(function () { kata('Notifikasi belum tersambung. Muat ulang halaman ini.'); });
    else if (Notification.permission === 'denied') kata('Notifikasi diblokir. Izinkan dari setelan situs ini di peramban.');
    else {
      izin.forEach(function (b) { b.hidden = false; b.addEventListener('click', function () { Notification.requestPermission().then(function (p) { if (p !== 'granted') { kata('Notifikasi tidak diizinkan.'); return; } pasang().then(nyala).catch(function () { kata('Notifikasi belum tersambung. Coba lagi.'); }); }); }); });
    }
    /* keluar dari portal: perangkat ini berhenti menerima pemberitahuan akun tersebut */
    $$('form[action="/keluar"]').forEach(function (f) {
      f.addEventListener('submit', function (e) {
        if (f.dataset.lepas || Notification.permission !== 'granted') return;
        e.preventDefault(); f.dataset.lepas = '1';
        var lanjut = function () { f.submit(); };
        var batas = setTimeout(lanjut, 1500);
        navigator.serviceWorker.ready.then(function (r) { return r.pushManager.getSubscription(); }).then(function (s) { return s ? kirim({ endpoint: s.endpoint, berhenti: true }, true) : null; }).catch(function () {}).then(function () { clearTimeout(batas); lanjut(); });
      });
    });
  })();

  /* ── alamat lembaga: pratinjau penulisan baku saat mengetik (server menulis versi finalnya) ── */
  $$('[data-alamat]').forEach(function (w) {
    var hasil = $('[data-alamat-hasil]', w);
    var v = function (n) { var el = $('[name="' + n + '"]', w); return el ? (el.type === 'checkbox' ? el.checked : el.value.replace(/\s+/g, ' ').trim()) : ''; };
    var judul = function (s) { return s && s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s-])([a-z])/g, function (m, a, b) { return a + b.toUpperCase(); }) : s; };
    var nol = function (s) { s = String(s).replace(/\D/g, ''); return s ? ('00' + s).slice(-3) : ''; };
    var tulis = function () {
      var rt = v('a_rt') || v('a_rw') ? [v('a_rt') && 'RT ' + nol(v('a_rt')), v('a_rw') && 'RW ' + nol(v('a_rw'))].filter(Boolean).join('/') : '';
      var kp = v('a_kampung') ? (/^(kp|kampung|dusun|perum)/i.test(v('a_kampung')) ? judul(v('a_kampung')) : 'Kp. ' + judul(v('a_kampung'))) : '';
      var bag = [judul(v('a_jalan')), [kp, rt].filter(Boolean).join(' '), v('a_desa') && (v('a_kelurahan') ? 'Kelurahan ' : 'Desa ') + judul(v('a_desa').replace(/^(desa|ds\.?|kelurahan|kel\.?)\s*/i, '')), v('a_kecamatan') && 'Kecamatan ' + judul(v('a_kecamatan').replace(/^(kecamatan|kec\.?)\s*/i, '')), v('a_kabupaten') && (v('a_kota') ? 'Kota ' : 'Kabupaten ') + judul(v('a_kabupaten').replace(/^(kabupaten|kab\.?|kota)\s*/i, '')), [v('a_provinsi'), v('a_kodepos')].filter(Boolean).join(' ')].filter(Boolean);
      if (hasil) hasil.textContent = bag.join(', ') || '—';
    };
    w.addEventListener('input', tulis); w.addEventListener('change', tulis);
  });
})();
