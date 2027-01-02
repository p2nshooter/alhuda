/* Panduan bersuara aplikasi kelas: memutar langkah demi langkah dengan suara perangkat (suara.js). Kalimat yang dibacakan disorot,
   dan langkah berikutnya terbuka sendiri. Jeda mengulang kalimat terakhir, karena jeda bawaan tidak jalan di banyak ponsel. */
(function () {
  'use strict';
  var w = document.querySelector('[data-pdk]'); if (!w) return;
  var $ = function (s) { return w.querySelector(s); }, $$ = function (s) { return [].slice.call(w.querySelectorAll(s)); };
  var L = JSON.parse($('[data-pdk-isi]').textContent), S = window.YapidaSuara, ss = window.speechSynthesis, profil = w.getAttribute('data-suara') || 'dewasa';
  var i = 0, n = 0, main = false, giliran = 0, laju = 1, jam = null, bersuara = Boolean(S && S.tersedia);
  var putar = $('[data-pdk-putar]'), kabar = $('[data-pdk-kabar]'), ucap = $('[data-pdk-ucap]'), LAJU = [1, 0.85, 1.2];

  function sorot(k) { $$('[data-pdk-ucap] span').forEach(function (x, j) { x.classList.toggle('kini', j === k); }); }
  function gambar(gulir) {
    var x = L[i];
    $$('[data-layar]').forEach(function (e) { e.hidden = e.getAttribute('data-layar') !== x.id; });
    $('[data-pdk-bab]').textContent = x.b; $('[data-pdk-nomor]').textContent = (i + 1) + ' dari ' + L.length; $('[data-pdk-judul]').textContent = x.j;
    ucap.textContent = ''; x.u.forEach(function (t) { var s = document.createElement('span'); s.textContent = t + ' '; ucap.appendChild(s); });
    var ing = $('[data-pdk-ingat]'); ing.hidden = !x.i; ing.textContent = x.i;
    var ke = $('[data-pdk-ke]'); if (ke) { ke.href = x.k; ke.textContent = 'Buka ' + x.m; }
    $$('[data-pdk-langkah]').forEach(function (b, j) { if (j === i) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); b.classList.toggle('sudah', j < i); });
    $$('.pdk-maju i').forEach(function (b, j) { b.className = j < i ? 'penuh' : j === i ? 'kini' : ''; });
    $('[data-pdk-mundur]').disabled = i === 0; $('[data-pdk-lanjut]').disabled = i === L.length - 1;
    if (gulir) { var r = w.getBoundingClientRect(); if (r.top < 0 || r.top > 160) w.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
  }
  function diam() { giliran += 1; clearTimeout(jam); if (ss) ss.cancel(); }
  function keadaan(m) { main = m; w.classList.toggle('main', m); putar.querySelector('span').textContent = m ? 'Jeda' : n || i ? 'Lanjutkan' : 'Putar suara'; }
  function berikut(g) {
    if (!main || g !== giliran) return;
    n += 1;
    if (n < L[i].u.length) { baca(); return; }
    if (i < L.length - 1) { jam = setTimeout(function () { if (!main || g !== giliran) return; i += 1; n = 0; gambar(); baca(); }, 900); return; }
    n = 0; i = L.length - 1; sorot(-1); keadaan(false); putar.querySelector('span').textContent = 'Putar lagi'; w.setAttribute('data-tamat', '');
  }
  function baca() {
    var g = ++giliran, t = L[i].u[n]; sorot(n); clearTimeout(jam);
    var lama = Math.max(1800, t.length / 13 * 1000 / laju);
    if (!bersuara) { jam = setTimeout(function () { berikut(g); }, lama); return; }
    var u = new SpeechSynthesisUtterance(t), v = S.pilihSuara('id', profil), pr = { dewasa: [0.95, 0.95], remaja: [0.98, 1.04], anak: [0.94, 1.18] }[profil] || [0.95, 1];
    u.lang = v ? v.lang : 'id-ID'; if (v) u.voice = v; u.rate = pr[0] * laju; u.pitch = pr[1];
    u.onend = function () { berikut(g); };
    u.onerror = function (e) { if (e.error !== 'interrupted' && e.error !== 'canceled') berikut(g); };
    ss.speak(u);
    /* Sebagian ponsel tidak mengirim tanda selesai: langkah tetap berjalan. */
    jam = setTimeout(function () { if (g === giliran && !ss.speaking) berikut(g); }, lama + 2500);
  }
  function mulai() {
    if (w.hasAttribute('data-tamat')) { w.removeAttribute('data-tamat'); i = 0; n = 0; gambar(); }
    keadaan(true);
    if (!bersuara) { kabar.textContent = 'Peramban ini belum mendukung suara. Panduan berjalan dengan tulisan.'; baca(); return; }
    S.siap(function () {
      if (!S.adaSuara('id')) kabar.textContent = 'Suara Bahasa Indonesia belum terpasang di perangkat ini. Pasang lewat Setelan, Bahasa, Keluaran teks ke suara.';
      if (main) baca();
    });
  }
  function pindah(k) { var m = main; diam(); w.removeAttribute('data-tamat'); i = Math.max(0, Math.min(L.length - 1, k)); n = 0; gambar(true); if (m) baca(); else keadaan(false); try { history.replaceState(null, '', '#' + L[i].id); } catch (e) { /* abaikan */ } }

  putar.addEventListener('click', function () { if (main) { diam(); keadaan(false); } else mulai(); });
  $('[data-pdk-lanjut]').addEventListener('click', function () { pindah(i + 1); });
  $('[data-pdk-mundur]').addEventListener('click', function () { pindah(i - 1); });
  $('[data-pdk-laju]').addEventListener('click', function () { laju = LAJU[(LAJU.indexOf(laju) + 1) % LAJU.length]; this.textContent = String(laju).replace('.', ',') + '×'; if (main) { diam(); baca(); } });
  $$('[data-pdk-langkah]').forEach(function (b, j) { b.addEventListener('click', function () { pindah(j); if (!main) mulai(); }); });
  document.addEventListener('visibilitychange', function () { if (document.hidden && main) { diam(); keadaan(false); } });
  window.addEventListener('pagehide', diam);
  var awal = location.hash.slice(1), k = L.findIndex(function (x) { return x.id === awal; }); if (k > 0) i = k;
  gambar();
})();
