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
  // Urutan baru: loading dulu → setelah 100% baru animasi AL-HAZA (window.__reveal dipanggil dari main.js).
  window.__introP = new Promise(function (res) { window.__introRes = res; });
  function endIntro() {
    if (d.classList.contains('intro-done')) return;
    d.classList.add('intro-done');
    try { sessionStorage.setItem('myfile.introSeen', '1'); } catch (e) { /* abaikan */ }
    window.__introEnd = performance.now();
    window.__introRes();
  }
  window.__reveal = function () {
    if (!d.classList.contains('intro-on')) { endIntro(); return window.__introP; }
    d.classList.add('reveal-on');
    setTimeout(endIntro, 7600);
    setTimeout(function () { addEventListener('pointerdown', endIntro, { once: true }); addEventListener('keydown', endIntro, { once: true }); }, 500);
    return window.__introP;
  };
  // Jaring pengaman: jika aplikasi tak kunjung siap (skrip gagal dimuat), beri tahu alasannya.
  setTimeout(function () {
    if (window.__myfileReady) return;
    var m = document.getElementById('bootMsg');
    if (m) m.textContent = 'Memuat lebih lama dari biasa… periksa koneksi lalu muat ulang.';
  }, 12000);
})();
