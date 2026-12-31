/* yapida.sch.id — unggah berkas murid: foto dikecilkan di perangkat (data lokasi/EXIF ikut terbuang) sebelum dikirim. */
(function () {
  'use strict';
  var d = document;
  function kecilkan(file, maks, mutu) {
    return new Promise(function (ok, gagal) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var s = Math.min(1, maks / Math.max(img.naturalWidth, img.naturalHeight)), cv = d.createElement('canvas');
        cv.width = Math.round(img.naturalWidth * s); cv.height = Math.round(img.naturalHeight * s);
        var cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height); cx.drawImage(img, 0, 0, cv.width, cv.height);
        URL.revokeObjectURL(url);
        cv.toBlob(function (b) { b ? ok(b) : gagal(); }, 'image/jpeg', mutu);
      };
      img.onerror = function () { URL.revokeObjectURL(url); gagal(); };
      img.src = url;
    });
  }
  var ukuran = function (n) { return n < 1048576 ? Math.max(1, Math.round(n / 1024)) + ' KB' : (n / 1048576).toFixed(1) + ' MB'; };
  var sibuk = 0;
  Array.prototype.forEach.call(d.querySelectorAll('input[type="file"][data-lampiran]'), function (inp) {
    var kotak = inp.closest('[data-lampiran-kotak]');
    var st = kotak && kotak.querySelector('[data-lampiran-status]'), pra = kotak && kotak.querySelector('[data-lampiran-pra]');
    var asal = st ? st.textContent : '';
    var tulis = function (t, kelas) { if (st) st.textContent = t; if (kotak) { kotak.classList.remove('terisi', 'salah'); if (kelas) kotak.classList.add(kelas); } };
    var selesai = function (x) {
      var pdf = x.type === 'application/pdf';
      if (x.size > (pdf ? 3145728 : 2097152)) { inp.value = ''; tulis('Terlalu besar (' + ukuran(x.size) + '). Maks. foto 2 MB, PDF 3 MB.', 'salah'); return; }
      tulis('✓ Siap dikirim · ' + ukuran(x.size), 'terisi');
      if (!pra) return;
      if (/^image\//.test(x.type)) { pra.textContent = ''; pra.style.backgroundImage = 'url("' + URL.createObjectURL(x) + '")'; } else pra.textContent = 'PDF';
    };
    inp.addEventListener('change', function () {
      var f = inp.files && inp.files[0];
      if (pra) { pra.style.backgroundImage = ''; pra.textContent = '＋'; }
      if (!f) { tulis(asal); return; }
      if (!/^image\//.test(f.type) || !window.DataTransfer) { selesai(f); return; }
      sibuk++; tulis('Mengecilkan foto…');
      kecilkan(f, 1600, 0.82).then(function (b) {
        var dt = new DataTransfer();
        dt.items.add(new File([b], 'foto.jpg', { type: 'image/jpeg' }));
        inp.files = dt.files; selesai(inp.files[0]);
      }).catch(function () { selesai(f); }).then(function () { sibuk--; });
    });
    var form = inp.form;
    if (form && !form.getAttribute('data-lampiran-jaga')) {
      form.setAttribute('data-lampiran-jaga', '1');
      var tombol = form.querySelector('button[type="submit"]'), teks = tombol ? tombol.textContent : '';
      form.addEventListener('submit', function (e) {
        if (sibuk) { e.preventDefault(); window.alert('Tunggu sebentar, foto masih diproses.'); return; }
        if (tombol) setTimeout(function () { if (!e.defaultPrevented) { tombol.disabled = true; tombol.textContent = 'Mengirim… mohon tunggu'; } }, 0);
      });
      window.addEventListener('pageshow', function () { if (tombol) { tombol.disabled = false; tombol.textContent = teks; } });
    }
  });
})();
