/* Boot berurutan dengan progres NYATA: setiap langkah di bawah benar-benar dimuat sebelum bilah maju. */
const $ = (s) => document.querySelector(s);
const t0 = performance.now();

const boot = {
  el: $('#boot'), fill: $('#bootFill'), msg: $('#bootMsg'), pct: $('#bootPct'), p: 0,
  set(p, msg) {
    this.p = Math.max(this.p, p);
    this.fill?.style.setProperty('--p', String(this.p / 100));
    if (this.pct) this.pct.textContent = Math.round(this.p) + '%';
    if (msg && this.msg) this.msg.textContent = msg;
    this.el?.setAttribute('aria-valuenow', String(Math.round(this.p)));
  },
  async finish() {
    this.set(100, 'Siap');
    // tahan sebentar agar animasi logo selesai & tidak berkedip bila memuat sangat cepat
    const quick = document.documentElement.dataset.motion === 'off' || matchMedia('(prefers-reduced-motion: reduce)').matches;
    const wait = quick ? 0 : Math.max(0, 1500 - (performance.now() - t0));
    await new Promise((r) => setTimeout(r, wait + 120));
    window.__myfileReady = true;
    this.el?.classList.add('done');
    setTimeout(() => this.el?.remove(), 700);
  },
  fail(text) { if (this.msg) this.msg.textContent = text; },
};

async function main() {
  boot.set(4, 'Memuat pengaturan…');
  const { applyTheme, settings, setSetting, resolvedTheme } = await import('./core/settings.js');
  applyTheme();
  boot.set(14, 'Memeriksa pustaka PDF & ZIP…');

  // pustaka klasik (defer) sudah dieksekusi sebelum modul ini; periksa benar-benar ada
  if (!globalThis.PDFLib || !globalThis.JSZip) {
    boot.fail('Pustaka pemrosesan gagal dimuat — pastikan folder assets/vendor ikut ter-deploy.');
    $('#view').innerHTML = '<div class="notice err" role="alert"><span>Pustaka pemrosesan gagal dimuat. Periksa bahwa folder <b>assets/vendor</b> ikut ter-deploy, lalu muat ulang.</span></div>';
    await boot.finish();
    return;
  }
  boot.set(26, 'Memuat mesin inti…');
  const [{ start, navigate, currentPath }, ws, { on }, utils, { ico }, { toast }] = await Promise.all([
    import('./core/router.js'),
    import('./core/workspace.js'),
    import('./core/events.js'),
    import('./core/utils.js'),
    import('./components/icons.js'),
    import('./components/toast.js'),
  ]);
  boot.set(48, 'Menyusun menu & tampilan…');
  const { mountMenu } = await import('./components/menu.js');
  const { logoMark } = await import('./components/logo.js');
  const { setHtml } = utils;
  boot.set(60, 'Menyiapkan header…');

  setHtml($('#brandLogo'), logoMark());
  setHtml($('#searchIco'), ico('search', { size: 16 }));
  const mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  $('#kbdHint').textContent = mac ? '⌘K' : 'Ctrl K';

  const themeBtn = $('#themeToggle');
  const paintTheme = () => {
    const dark = resolvedTheme() === 'dark';
    setHtml(themeBtn, ico(dark ? 'sun' : 'moon'));
    themeBtn.setAttribute('aria-label', dark ? 'Ganti ke tema terang' : 'Ganti ke tema gelap');
    themeBtn.title = themeBtn.getAttribute('aria-label');
  };
  themeBtn.addEventListener('click', () => setSetting('theme', resolvedTheme() === 'dark' ? 'light' : 'dark'));
  on('settings', paintTheme);
  paintTheme();

  const chip = $('#wsChip');
  const paintChip = () => { const n = ws.files.length; chip.hidden = !n; setHtml(chip, utils.html`${ico('files', { size: 15 })}<b>${n}</b><span> file</span>`); chip.setAttribute('aria-label', `My Files: ${n} file`); };
  on('files', paintChip); paintChip();

  const menu = mountMenu({ btn: $('#brandBtn'), panel: $('#menuPanel'), scrim: $('#scrim'), chev: $('#brandChev') });

  const search = $('#searchInput');
  search.addEventListener('input', () => { ws.setQuery(search.value); if (currentPath() !== '/files' && search.value) navigate('/files'); });
  search.addEventListener('keydown', (e) => { if (e.key === 'Escape') { search.value = ''; ws.setQuery(''); search.blur(); } });
  addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); menu.close(); search.focus(); search.select(); }
  });
  on('persist-error', () => toast('Penyimpanan di perangkat gagal (penuh atau diblokir browser). File tetap tersedia selama halaman terbuka.', 'warn', 7000));
  addEventListener('unhandledrejection', (e) => { console.error(e.reason); });

  boot.set(70, settings.persist ? 'Memulihkan file tersimpan…' : 'Menyiapkan workspace…');
  if (settings.persist) { const n = await ws.restore(); if (n) setTimeout(() => toast(`${n} file dipulihkan dari penyimpanan perangkat.`), 1800); }

  // bilah rute (muncul tiap pindah halaman setelah aplikasi siap)
  const bar = $('#routeBar');
  let barT = 0;
  const barStart = () => { clearTimeout(barT); bar.className = 'route-bar run'; };
  const barDone = () => { bar.className = 'route-bar end'; barT = setTimeout(() => { bar.className = 'route-bar'; }, 450); };

  boot.set(84, 'Memuat halaman…');
  await start({
    root: $('#view'),
    onRoute(path, route) {
      menu.setCurrent(path);
      $('#topbarTitle').textContent = route.title;
      $('#crumbNum').textContent = route.num;
      if (window.__myfileReady) barStart();
    },
    onLoaded() { if (window.__myfileReady) barDone(); },
  });
  await boot.finish();
}

main().catch((e) => {
  console.error(e);
  boot.fail('Gagal memulai MyFile. Muat ulang halaman; bila berulang, periksa bahwa semua file ikut ter-deploy.');
});
