import { TOOLS } from './registry.js';

/** Router hash (#/path): GitHub Pages tidak punya rewrite server, jadi hash adalah yang paling aman. */
const routes = {
  '/':               { title: 'Beranda',            num: '01', load: () => import('../views/home.js') },
  '/files':          { title: 'My Files',           num: '02', load: () => import('../views/files.js') },
  '/import':         { title: 'Impor',              num: '03', load: () => import('../views/import.js') },
  '/tools':          { title: 'Fitur',              num: '04', load: () => import('../views/tools.js') },
  '/history':        { title: 'Riwayat',            num: '05', load: () => import('../views/history.js') },
  '/settings':       { title: 'Pengaturan',         num: '06', load: () => import('../views/settings.js') },
  '/help':           { title: 'Bantuan',            num: '07', load: () => import('../views/help.js') },
  '/about':          { title: 'Tentang',            num: '08', load: () => import('../views/about.js') },
};

for (const t of TOOLS) routes[t.path] = { title: t.title, num: 'F' + t.num, load: t.load };

export const currentPath = () => {
  const p = location.hash.replace(/^#/, '') || '/';
  return p.length > 1 ? p.replace(/\/+$/, '') : p;
};
export const navigate = (path) => { location.hash = '#' + path; };

let cleanup = null;
let seq = 0;

export function start({ root, onRoute, onLoaded }) {
  async function render() {
    const my = ++seq;
    const path = currentPath();
    const route = routes[path] || { title: 'Tidak ditemukan', num: '—', load: () => import('../views/notfound.js') };
    try { cleanup?.(); } catch (e) { console.error(e); }
    cleanup = null;
    onRoute?.(path, route);
    root.setAttribute('aria-busy', 'true');
    try {
      const mod = await route.load();
      if (my !== seq) return; // navigasi lain sudah menggantikan
      root.innerHTML = '';
      const host = document.createElement('div');
      host.className = 'view' + (/^\/tools\/[^/]+/.test(path) ? ' view-tool' : '');
      root.appendChild(host);
      host.dataset.route = path.split('/')[1] || 'home';
      cleanup = (await mod.mount(host, { path, navigate })) || null;
      for (const h of host.querySelectorAll('.hero')) if (!h.querySelector('.hero-art')) h.insertAdjacentHTML('beforeend', '<div class="hero-art" aria-hidden="true"><i></i><i></i><i></i><b></b></div>');
    } catch (e) {
      console.error(e);
      if (my !== seq) return;
      root.innerHTML = '<div class="notice err" role="alert"><span>Halaman gagal dimuat. Muat ulang halaman, lalu coba lagi.</span></div>';
    } finally {
      if (my === seq) { root.removeAttribute('aria-busy'); onLoaded?.(path); }
    }
    const main = document.getElementById('main');
    main.scrollTo?.({ top: 0 });
    window.scrollTo({ top: 0 });
    document.title = `${route.title} — MyFile`;
    if (my === seq && !render.first) main.focus({ preventScroll: true });
    render.first = false;
  }
  render.first = true;
  addEventListener('hashchange', render);
  return render();
}
