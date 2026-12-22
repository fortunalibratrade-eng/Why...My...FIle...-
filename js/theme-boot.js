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
    // animasi pembuka AL-HAZA: always | session | off (dilewati bila gerak dimatikan / diminta dikurangi)
    var mode = s.intro === 'off' || s.intro === 'session' ? s.intro : 'always';
    var calm = s.motion === 'off' || s.lite || matchMedia('(prefers-reduced-motion: reduce)').matches;
    var seen = false; try { seen = sessionStorage.getItem('myfile.introSeen') === '1'; } catch (e2) { /* abaikan */ }
    if (mode !== 'off' && !calm && !(mode === 'session' && seen)) d.classList.add('intro-on');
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

  function soundOn() { try { return JSON.parse(localStorage.getItem('myfile.settings') || '{}').sound !== 'off'; } catch (e) { return true; } }
  window.__reveal = function () {
    if (!d.classList.contains('intro-on') || !vEl) { endIntro(); return window.__introP; }
    var vid = document.getElementById('vid'), snd = document.getElementById('vdSnd'), skip = document.getElementById('vdSkip');
    // tunggu video siap (maks 4 dtk). Tidak ada berkas / gagal → lewati tanpa mengganggu.
    new Promise(function (ok) {
      var t0 = Date.now();
      (function chk() {
        if (vEl.readyState >= 3) return ok(true);
        if (vEl.__fail || Date.now() - t0 > 4000) return ok(false);
        setTimeout(chk, 60);
      })();
    }).then(function (ready) {
      if (!ready) { endIntro(); return; }
      var hasSound = soundOn();
      vEl.muted = !hasSound;
      d.classList.add('vid-on');
      if (window.__sfx) window.__sfx.whoosh();
      var go = function () { return vEl.play(); };
      vEl.currentTime = 0;
      go().catch(function () { // autoplay bersuara ditolak → putar tanpa suara + ajakan ketuk
        vEl.muted = true;
        return go();
      }).then(function () {
        if (hasSound && vEl.muted) vid.classList.add('muted');
      }).catch(function () { outro(true); });
      vEl.addEventListener('ended', function () { outro(false); });
      vEl.addEventListener('error', function () { outro(true); });
      // jaring pengaman: video macet / sangat panjang
      var dur = isFinite(vEl.duration) ? vEl.duration : 20;
      setTimeout(function () { outro(false); }, Math.min(dur, 60) * 1000 + 4000);
      var lastT = -1, stuck = 0;
      var iv = setInterval(function () {
        if (ended) return clearInterval(iv);
        if (vEl.currentTime === lastT && !vEl.paused) { if (++stuck > 12) outro(true); } else stuck = 0;
        lastT = vEl.currentTime;
      }, 500);
      var unmute = function () { if (vEl.muted && soundOn()) { vEl.muted = false; vid.classList.remove('muted'); } };
      snd.addEventListener('click', function (e) { e.stopPropagation(); unmute(); });
      vid.addEventListener('pointerdown', function (e) { if (e.target !== skip) unmute(); });
      skip.addEventListener('click', function (e) { e.stopPropagation(); outro(true); });
      addEventListener('keydown', function (e) { if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); outro(true); } });
    });
    return window.__introP;
  };
  // Jaring pengaman: jika aplikasi tak kunjung siap (skrip gagal dimuat), beri tahu alasannya.
  setTimeout(function () {
    if (window.__myfileReady) return;
    var m = document.getElementById('bootMsg');
    if (m) m.textContent = 'Memuat lebih lama dari biasa… periksa koneksi lalu muat ulang.';
  }, 12000);
})();
