/* Dijalankan sinkron di <head> agar semua pengaturan tampilan terpasang sebelum halaman tergambar (tanpa kilatan). */
(function () {
  var d = document.documentElement;
  try {
    var s = JSON.parse(localStorage.getItem('myfile.settings') || '{}');
    var t = s.theme || 'dark';
    if (t === 'auto') t = matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
    d.setAttribute('data-theme', t);
    if (s.lite) d.classList.add('lite');
    var D = { accent: 'gold', density: 'comfy', fs: 'md', radius: 'soft', motion: 'full', bg: 'rich', heading: 'serif' };
    for (var k in D) d.setAttribute('data-' + k, typeof s[k] === 'string' && /^[a-z]{2,8}$/.test(s[k]) ? s[k] : D[k]);
    d.classList.add('intro-on'); // video pembuka selalu diputar (hanya dilewati bila berkas video tidak ada / gagal dimuat)
  } catch (e) { /* storage diblokir: pakai default */ }
  // Urutan: loading dulu → setelah 100% video pembuka (window.__reveal dipanggil dari main.js) → aplikasi.
  window.__introP = new Promise(function (res) { window.__introRes = res; });
  var vEl = null, ended = false, outTimer = 0;
  function endIntro() {
    if (d.classList.contains('intro-done')) return;
    clearTimeout(outTimer);
    d.classList.add('intro-done');
    try { sessionStorage.setItem('myfile.introSeen', '1'); } catch (e2) { /* abaikan */ }
    try { if (vEl) { vEl.pause(); vEl.removeAttribute('src'); vEl.load(); } } catch (e3) { /* abaikan */ }
    if (window.__fsLeave) window.__fsLeave();
    window.__introEnd = performance.now();
    window.__introRes();
  }
  // penutup: iris menutup jadi titik cahaya yang meledak lembut, lalu aplikasi muncul
  function outro(fast) {
    if (ended) return; ended = true;
    d.classList.add('vid-out');
    outTimer = setTimeout(endIntro, fast ? 700 : 1250);
  }
  // Nama berkas dicoba berurutan (":" tidak boleh ada di nama berkas Windows, jadi ada alternatif). Layar tegak: 9:16 dulu.
  function sources() {
    var base = 'assets/video/', n = '_al-haza.mp4';
    var wide = ['16:9', '16-9', '16x9'].map(function (x) { return base + encodeURIComponent(x).replace(/%3A/g, ':') + n; });
    var tall = ['9:16', '9-16', '9x16'].map(function (x) { return base + encodeURIComponent(x).replace(/%3A/g, ':') + n; });
    return innerHeight > innerWidth ? tall.concat(wide) : wide;
  }
  function prepare() {
    vEl = document.getElementById('vidEl');
    if (!vEl || !d.classList.contains('intro-on')) return;
    var list = sources(), i = 0;
    vEl.addEventListener('error', function next() { if (++i < list.length) { vEl.src = list[i]; } else { vEl.__fail = true; } });
    vEl.src = list[0];
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', prepare); else prepare();

  function fsEnter(el) { try { var f = el.requestFullscreen || el.webkitRequestFullscreen || el.msRequestFullscreen; if (f) { var r = f.call(el, { navigationUI: 'hide' }); if (r && r.catch) r.catch(function () {}); } } catch (e4) { /* tetap menutup layar lewat CSS */ } }
  function fsLeave() { try { var f = document.exitFullscreen || document.webkitExitFullscreen; if (f && (document.fullscreenElement || document.webkitFullscreenElement)) { var r = f.call(document); if (r && r.catch) r.catch(function () {}); } } catch (e5) { /* abaikan */ } }
  window.__fsLeave = fsLeave;

  // Apakah video ada & siap diputar? (menunggu maks 4 dtk). Dipakai main.js untuk memutuskan menampilkan tombol Masuk.
  window.__vidReady = function () {
    return new Promise(function (ok) {
      if (!d.classList.contains('intro-on') || !vEl) return ok(false);
      var t0 = Date.now();
      (function chk() {
        if (vEl.readyState >= 3) return ok(true);
        if (vEl.__fail || Date.now() - t0 > 4000) return ok(false);
        setTimeout(chk, 60);
      })();
    });
  };
  // Dipanggil LANGSUNG dari ketukan tombol Masuk (syarat browser: layar penuh + suara butuh gestur pengguna).
  // Tidak ada tombol lewati, tombol suara, atau pintasan keyboard: video diputar bersuara sampai habis.
  window.__reveal = function () {
    if (!d.classList.contains('intro-on') || !vEl || vEl.readyState < 2) { endIntro(); return window.__introP; }
    var vid = document.getElementById('vid');
    fsEnter(vid);
    vEl.muted = false; vEl.volume = 1; vEl.currentTime = 0;
    d.classList.add('vid-on');
    if (window.__sfx) window.__sfx.whoosh();
    var p = vEl.play();
    if (p && p.catch) p.catch(function () { vEl.muted = true; return vEl.play(); }).catch(function () { outro(true); });
    vEl.addEventListener('ended', function () { outro(false); });
    vEl.addEventListener('error', function () { outro(true); });
    // jaring pengaman: video macet / sangat panjang
    var dur = isFinite(vEl.duration) ? vEl.duration : 20;
    setTimeout(function () { outro(false); }, Math.min(dur, 120) * 1000 + 4000);
    var lastT = -1, stuck = 0;
    var iv = setInterval(function () {
      if (ended) return clearInterval(iv);
      if (vEl.currentTime === lastT && !vEl.paused) { if (++stuck > 16) outro(true); } else stuck = 0;
      if (vEl.paused && !vEl.ended) vEl.play().catch(function () {}); // tidak bisa dijeda
      lastT = vEl.currentTime;
    }, 500);
    vid.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    return window.__introP;
  };
  // Jaring pengaman: jika aplikasi tak kunjung siap (skrip gagal dimuat), beri tahu alasannya.
  setTimeout(function () {
    if (window.__myfileReady) return;
    var m = document.getElementById('bootMsg');
    if (m) m.textContent = 'Memuat lebih lama dari biasa… periksa koneksi lalu muat ulang.';
  }, 12000);
})();
