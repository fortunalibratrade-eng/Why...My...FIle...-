/* Dijalankan sinkron di <head> agar tema/mode hemat terpasang sebelum halaman tergambar (tanpa kilatan). */
(function () {
  try {
    var s = JSON.parse(localStorage.getItem('myfile.settings') || '{}');
    var t = s.theme || 'dark';
    if (t === 'auto') t = matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', t);
    if (s.lite) document.documentElement.classList.add('lite');
  } catch (e) { /* storage diblokir: pakai default */ }
})();
