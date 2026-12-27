/* Dijalankan sinkron di <head> agar semua pengaturan tampilan terpasang sebelum halaman tergambar (tanpa kilatan). */
(function () {
  var d = document.documentElement;
  // Warna kustom (aksen bebas + nuansa latar). Dipakai juga oleh settings.js lewat window.__colors.apply.
  var HEX = /^#[0-9a-fA-F]{6}$/;
  function rgb(h) { var n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function hex(c) { return '#' + c.map(function (v) { v = Math.max(0, Math.min(255, Math.round(v))); return (v < 16 ? '0' : '') + v.toString(16); }).join(''); }
  function toHsl(c) {
    var r = c[0] / 255, g = c[1] / 255, b = c[2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, h = 0, s = 0, dd = mx - mn;
    if (dd) { s = l > .5 ? dd / (2 - mx - mn) : dd / (mx + mn); h = mx === r ? (g - b) / dd + (g < b ? 6 : 0) : mx === g ? (b - r) / dd + 2 : (r - g) / dd + 4; h /= 6; }
    return [h, s, l];
  }
  function fromHsl(a) {
    var h = a[0], s = a[1], l = a[2];
    if (!s) return [l * 255, l * 255, l * 255];
    var q = l < .5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    var f = function (t) { if (t < 0) t += 1; if (t > 1) t -= 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < .5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
    return [f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255];
  }
  function mix(a, b, t) { var x = rgb(a), y = rgb(b); return hex([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]); }
  var BASE = { dark: { '--bg-base': '#0D0C0A', '--bg-1': '#12110e', '--bg-2': '#0a0908', '--surface-3': '#181612' }, light: { '--bg-base': '#F2EFE9', '--bg-1': '#f6f3ee', '--bg-2': '#eae5da', '--surface-3': '#fffdf9' } };
  window.__colors = {
    valid: function (h) { return typeof h === 'string' && HEX.test(h); },
    /** Aksen kustom: terang di tema gelap (L≥.64), gelap di tema terang (L≤.36) agar tetap terbaca; warna (hue) tetap pilihan pengguna. */
    accent: function (h) { var a = toHsl(rgb(h)); return { d: hex(fromHsl([a[0], a[1], Math.max(a[2], .64)])), l: hex(fromHsl([a[0], a[1], Math.min(a[2], .36)])) }; },
    apply: function (s, theme) {
      var st = document.documentElement.style, P;
      if (s.accent === 'custom' && HEX.test(s.accentHex || '')) { var a = window.__colors.accent(s.accentHex); st.setProperty('--ac-d', a.d); st.setProperty('--ac-l', a.l); }
      else { st.removeProperty('--ac-d'); st.removeProperty('--ac-l'); }
      P = BASE[theme === 'light' ? 'light' : 'dark'];
      if (HEX.test(s.bgHex || '')) {
        var amt = Math.max(0, Math.min(45, +s.bgAmt >= 0 ? +s.bgAmt : 18)) / 100;
        for (var k in P) st.setProperty(k, mix(P[k], s.bgHex, k === '--surface-3' ? amt * .8 : amt));
      } else for (var k2 in P) st.removeProperty(k2);
    }
  };
  try {
    var s = JSON.parse(localStorage.getItem('myfile.settings') || '{}');
    var t = s.theme || 'dark';
    if (t === 'auto') t = matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
    d.setAttribute('data-theme', t);
    window.__colors.apply(s, t);
    if (s.lite) d.classList.add('lite');
    if (+s.glassBlur >= 4 && +s.glassBlur <= 48) d.style.setProperty('--gl-blur', (+s.glassBlur) + 'px');
    var D = { accent: 'gold', density: 'comfy', fs: 'md', radius: 'soft', motion: 'full', bg: 'rich', heading: 'serif', style: 'classic' };
    for (var k in D) d.setAttribute('data-' + k, typeof s[k] === 'string' && /^[a-z]{2,9}$/.test(s[k]) ? s[k] : D[k]);
    d.classList.add('intro-on'); // video pembuka selalu diputar (hanya dilewati bila berkas video tidak ada / gagal dimuat)
  } catch (e) { /* storage diblokir: pakai default */ }
  // Urutan: loading dulu → setelah 100% video pembuka (window.__reveal dipanggil dari main.js) → aplikasi.
  window.__introP = new Promise(function (res) { window.__introRes = res; });
  var ended = false, outTimer = 0;
  function endIntro() {
    if (d.classList.contains('intro-done')) return;
    clearTimeout(outTimer);
    d.classList.add('intro-done');
    try { sessionStorage.setItem('myfile.introSeen', '1'); } catch (e2) { /* abaikan */ }
    try { if (window.AlhazaIntro) window.AlhazaIntro.destroy(); } catch (e3) { /* abaikan */ }
    if (window.__fsLeave) window.__fsLeave();
    window.__introEnd = performance.now();
    window.__introRes();
  }
  // penutup: video mendorong masuk + mekar cahaya, lalu aplikasi naik halus
  function outro(fast) {
    if (ended) return; ended = true;
    d.classList.add('vid-out');
    outTimer = setTimeout(endIntro, fast ? 700 : 1250);
  }
  // Intro AL-HAZA = animasi WebGL + suara sintetis (assets/intro/alhaza.js), bukan berkas video.
  // Selama loading: shader dikompilasi, font dimuat, skor suara dirender → progres NYATA lewat window.__vidFrac (0..1).
  function prepare() {
    if (!d.classList.contains('intro-on')) { window.__vidState = 'none'; return; }
    window.__vidFrac = 0; window.__vidState = 'loading';
    var tick = function () { if (window.__onVid) window.__onVid(); };
    var fin = function (st) { window.__vidState = st; window.__vidFrac = 1; tick(); };
    var sc = document.createElement('script');
    sc.src = 'assets/intro/alhaza.js?v=1';
    sc.onerror = function () { window.__vidErr = 'alhaza.js gagal dimuat'; fin('none'); };
    sc.onload = function () {
      window.AlhazaIntro.prepare(function (f) { window.__vidFrac = Math.min(0.97, f); tick(); }).then(function (ok) { fin(ok ? 'ready' : 'none'); }, function () { fin('none'); });
    };
    document.head.appendChild(sc);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', prepare); else prepare();

  function fsEnter(el) { try { var f = el.requestFullscreen || el.webkitRequestFullscreen || el.msRequestFullscreen; if (f) { var r = f.call(el, { navigationUI: 'hide' }); if (r && r.catch) r.catch(function () {}); } } catch (e4) { /* tetap menutup layar lewat CSS */ } }
  function fsLeave() { try { var f = document.exitFullscreen || document.webkitExitFullscreen; if (f && (document.fullscreenElement || document.webkitFullscreenElement)) { var r = f.call(document); if (r && r.catch) r.catch(function () {}); } } catch (e5) { /* abaikan */ } }
  window.__fsLeave = fsLeave;

  // Apakah video ada & siap diputar? (menunggu maks 4 dtk). Dipakai main.js untuk memutuskan menampilkan tombol Masuk.
  window.__vidReady = function () {
    return new Promise(function (ok) {
      if (!d.classList.contains('intro-on')) return ok(false);
      var t0 = Date.now();
      (function chk() {
        if (window.__vidState === 'ready') return ok(true);
        if (window.__vidState !== 'loading' || Date.now() - t0 > 120000) return ok(false);
        setTimeout(chk, 80);
      })();
    });
  };
  // Dipanggil LANGSUNG dari ketukan tombol Masuk (syarat browser: layar penuh + suara butuh gestur pengguna).
  // Tidak ada tombol lewati, tombol suara, atau pintasan keyboard: video diputar bersuara sampai habis.
  window.__reveal = function () {
    if (!d.classList.contains('intro-on') || window.__vidState !== 'ready' || !window.AlhazaIntro) { endIntro(); return window.__introP; }
    var vid = document.getElementById('vid');
    fsEnter(vid);
    try { window.AlhazaIntro.prime(); } catch (e0) { /* tanpa suara */ }
    d.classList.add('vid-on');
    try { window.AlhazaIntro.start(function () { outro(false); }, function () { outro(true); }); } catch (e1) { outro(true); }
    setTimeout(function () { outro(false); }, 24000); // jaring pengaman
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
