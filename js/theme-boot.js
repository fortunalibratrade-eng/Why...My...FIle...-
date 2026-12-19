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
  } catch (e) { /* storage diblokir: pakai default */ }
  // Jaring pengaman: jika aplikasi tak kunjung siap (skrip gagal dimuat), beri tahu alasannya.
  setTimeout(function () {
    if (window.__myfileReady) return;
    var m = document.getElementById('bootMsg');
    if (m) m.textContent = 'Memuat lebih lama dari biasa… periksa koneksi lalu muat ulang.';
  }, 12000);
})();
