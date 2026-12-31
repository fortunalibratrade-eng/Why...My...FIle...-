/* Boot berurutan dengan progres NYATA: setiap langkah di bawah benar-benar dimuat sebelum bilah maju. */
import { sfx } from './core/sfx.js';
import './core/themefx.js';
import { apply as applyQuality, probe as probeQuality } from './core/quality.js';
import './core/bgphoto.js';
applyQuality();
addEventListener('load', () => setTimeout(probeQuality, 2500));
sfx.init();
const $ = (s) => document.querySelector(s);
const t0 = performance.now();
const STEPS = [...document.querySelectorAll('#bootSteps li')];

const quick = () => document.documentElement.dataset.motion === 'off' || matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Progres: `real` = langkah yang benar-benar selesai. Yang digambar (`shown`) mengejar `real` dengan kecepatan
 * terbatas setelah animasi pembuka selesai, agar gerakannya terlihat halus — tidak pernah melampaui `real`.
 */
const boot = {
  lq: null,
  /** Bilah air cair (liquid.js) menggantikan garis emas di pemuat awal. */
  async liquid() {
    try {
      const host = document.querySelector('.boot-bar'); if (!host || quick()) return;
      const { liquidBar } = await import('./components/liquid.js');
      const box = document.createElement('div'); host.appendChild(box); host.classList.add('liquid');
      this.lq = liquidBar(box, { base: [209, 180, 106], height: 16 }); this.lq.set(this.shown / 100);
    } catch { /* tetap pakai garis emas */ }
  },
  el: $('#boot'), fill: $('#bootFill'), msg: $('#bootMsg'), pct: $('#bootPct'), real: 0, shown: 0, events: [], reached: null, last: 0,
  set(p, msg) {
    this.real = Math.max(this.real, p);
    if (msg) this.events.push([p, msg]);
    this.kick();
  },
  /** Target progres: 70% langkah aplikasi + 30% unduhan video pembuka (bila ada) — keduanya NYATA. */
  target() { const vf = window.__vidFrac; return vf === undefined ? this.real : this.real * 0.7 + 30 * vf; },
  kick() { if (!this.raf) { this.last = performance.now(); this.raf = requestAnimationFrame((t) => this.tick(t)); } },
  tick(t) {
    this.raf = 0;
    const dt = Math.min(64, t - this.last); this.last = t;
    const tg = this.target();
    this.shown = quick() ? tg : Math.min(tg, this.shown + Math.max(dt * 0.03, (tg - this.shown) * dt * 0.0022));
    this.paint();
    if (this.shown < tg) this.kick();
    else if (this.shown >= 100) this.reached?.();
  },
  paint() {
    const p = this.shown;
    this.el?.style.setProperty('--p', String(p / 100));
    this.fill?.style.setProperty('--p', String(p / 100));
    this.lq?.set(p / 100);
    if (this.pct) this.pct.textContent = Math.round(p) + '%';
    const vf = window.__vidFrac;
    const ev = vf !== undefined && vf < 1 && this.real >= 100 ? [0, `Menyiapkan animasi pembuka… ${Math.round(vf * 100)}%`] : [...this.events].reverse().find(([x]) => x <= p + 0.01);
    if (ev && this.msg && !this.el?.classList.contains('failed')) this.msg.textContent = ev[1];
    this.el?.setAttribute('aria-valuenow', String(Math.round(p)));
    const on = p >= 100 ? STEPS.length : Math.min(STEPS.length, Math.floor(p / 16));
    STEPS.forEach((li, i) => li.classList.toggle('on', i < on));
  },
  async finish() {
    this.set(100, 'Siap');
    await new Promise((r) => { this.reached = r; this.kick(); if (this.shown >= 100) r(); });
    await new Promise((r) => setTimeout(r, quick() ? 0 : 350));
    window.__myfileReady = true;
    await new Promise((r) => setTimeout(r, quick() ? 0 : 650)); // beri waktu bunyi "selesai" dan 100% terlihat
    if (!this.bad && await window.__vidReady()) {
      // satu ketukan diperlukan browser agar video bisa layar penuh DAN bersuara
      const go = $('#bootGo');
      if (go) {
        go.hidden = false; if (this.msg) this.msg.textContent = 'Siap — ketuk Masuk untuk memulai';
        await new Promise((r) => go.addEventListener('click', () => { go.hidden = true; window.__reveal(); r(); }, { once: true }));
      }
      await window.__introP;
    } else document.documentElement.classList.add('intro-done');
    this.el?.classList.add('done');
    setTimeout(() => this.el?.remove(), 900);
  },
  fail(text) { this.bad = true; this.el?.classList.add('failed'); if (this.msg) this.msg.textContent = text; },
};

window.__onVid = () => boot.kick();

async function main() {
  boot.liquid();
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
