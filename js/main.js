import { applyTheme, settings, setSetting, resolvedTheme } from './core/settings.js';
import { start, navigate, currentPath } from './core/router.js';
import { setQuery, restore } from './core/workspace.js';
import { on } from './core/events.js';
import { mountSidebar } from './components/sidebar.js';
import { ico } from './components/icons.js';
import { setHtml, html } from './core/utils.js';
import { toast } from './components/toast.js';

const $ = (s) => document.querySelector(s);

applyTheme();

// ---- pustaka klasik (pdf-lib, JSZip) harus sudah dimuat
if (!globalThis.PDFLib || !globalThis.JSZip) {
  $('#view').innerHTML = '<div class="notice err" role="alert"><span>Pustaka pemrosesan gagal dimuat. Periksa bahwa folder <b>assets/vendor</b> ikut ter-deploy, lalu muat ulang.</span></div>';
}

// ---- topbar
const menuBtn = $('#menuBtn'), sidebar = $('#sidebar'), scrim = $('#scrim');
setHtml(menuBtn, ico('menu'));
setHtml($('#searchIco'), ico('search', { size: 16 }));
const mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
$('#kbdHint').textContent = mac ? '⌘K' : 'Ctrl K';

const themeBtn = $('#themeToggle');
function paintTheme() {
  const dark = resolvedTheme() === 'dark';
  setHtml(themeBtn, ico(dark ? 'sun' : 'moon'));
  themeBtn.setAttribute('aria-label', dark ? 'Ganti ke tema terang' : 'Ganti ke tema gelap');
  themeBtn.title = themeBtn.getAttribute('aria-label');
}
themeBtn.addEventListener('click', () => setSetting('theme', resolvedTheme() === 'dark' ? 'light' : 'dark'));
on('settings', paintTheme);
paintTheme();

// ---- menu mobile
const narrow = matchMedia('(max-width: 960px)');
function setMenu(open) {
  sidebar.classList.toggle('open', open);
  scrim.classList.toggle('show', open);
  menuBtn.setAttribute('aria-expanded', String(open));
  sidebar.inert = narrow.matches && !open; // tidak bisa difokus saat tersembunyi
}
menuBtn.addEventListener('click', () => setMenu(!sidebar.classList.contains('open')));
scrim.addEventListener('click', () => setMenu(false));
narrow.addEventListener('change', () => setMenu(false));
addEventListener('keydown', (e) => { if (e.key === 'Escape' && sidebar.classList.contains('open')) { setMenu(false); menuBtn.focus(); } });
setMenu(false);

// ---- pencarian global (memfilter My Files)
const search = $('#searchInput');
search.addEventListener('input', () => { setQuery(search.value); if (currentPath() !== '/files' && search.value) navigate('/files'); });
search.addEventListener('keydown', (e) => { if (e.key === 'Escape') { search.value = ''; setQuery(''); search.blur(); } });
addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); search.focus(); search.select(); }
});

// ---- sidebar + router
const side = mountSidebar({ nav: $('#nav'), footer: $('#sidebarFooter') });
on('persist-error', () => toast('Penyimpanan di perangkat gagal (penuh atau diblokir browser). File tetap tersedia selama halaman terbuka.', 'warn', 7000));

addEventListener('unhandledrejection', (e) => { console.error(e.reason); });

(async () => {
  if (settings.persist) { const n = await restore(); if (n) toast(`${n} file dipulihkan dari penyimpanan perangkat.`); }
  start({
    root: $('#view'),
    onRoute(path, route) {
      side.setCurrent(path);
      $('#topbarTitle').textContent = route.title;
      $('#crumbNum').textContent = route.num;
      setMenu(false);
    },
  });
})();
