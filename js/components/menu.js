import { html, setHtml, raw, formatBytes } from '../core/utils.js';
import { ico } from './icons.js';
import { files, totalSize } from '../core/workspace.js';
import { settings } from '../core/settings.js';
import { on } from '../core/events.js';
import { TOOLS, CATEGORIES } from '../core/registry.js';
import { AUTHOR, waLink } from '../core/author.js';

const NAV = [
  { path: '/', text: 'Beranda', icon: 'home', hint: 'Mulai dari sini' },
  { path: '/files', text: 'My Files', icon: 'files', hint: 'File yang sedang dikelola', count: true },
  { path: '/import', text: 'Impor', icon: 'import', hint: 'Dari perangkat atau link folder' },
  { path: '/tools', text: 'Semua fitur', icon: 'grid', hint: 'Daftar lengkap alat' },
  { path: '/history', text: 'Riwayat', icon: 'history', hint: 'Catatan operasi' },
  { path: '/settings', text: 'Pengaturan', icon: 'settings', hint: 'Penampilan & preferensi' },
  { path: '/help', text: 'Bantuan', icon: 'help', hint: 'Panduan singkat' },
  { path: '/about', text: 'Tentang', icon: 'info', hint: 'Versi & pembuat' },
];

let n = 0;
const st = () => raw(`style="--i:${n++}"`);
const wsText = () => `${settings.persist ? 'Tersimpan di perangkat · ' : 'Sesi ini · '}${files.length} file · ${formatBytes(totalSize())}`;

function render(panel, current) {
  n = 0;
  setHtml(panel, html`
    <div class="menu-grid">
      <div class="menu-col menu-nav">
        <div class="menu-label" ${st()}>Navigasi</div>
        ${NAV.map((x) => html`<a class="m-item" ${st()} href="#${x.path}" ${x.path === current ? raw('aria-current="page"') : ''}>
          <span class="m-ico">${ico(x.icon)}</span>
          <span class="m-txt"><b>${x.text}</b><small>${x.hint}</small></span>
          ${x.count ? html`<span class="m-count" data-count>${files.length || ''}</span>` : ''}
        </a>`)}
        <div class="m-author" ${st()}>
          <div class="m-author-top"><span class="m-avatar" aria-hidden="true">ZP</span><div><b>${AUTHOR.name}</b><small>${AUTHOR.role}</small></div></div>
          <p>Ada kendala atau ingin bertanya langsung? Hubungi saya lewat WhatsApp.</p>
          <a class="m-wa" href="${waLink()}" target="_blank" rel="noopener noreferrer">${ico('chat', { size: 16 })}<span>Chat WhatsApp<small>${AUTHOR.waDisplay}</small></span></a>
        </div>
      </div>
      <div class="menu-col menu-tools">
        <div class="menu-label" ${st()}>Fitur <span class="menu-label-n">${TOOLS.length} alat</span></div>
        <div class="menu-cats">
          ${CATEGORIES.map(([id, name]) => {
    const list = TOOLS.filter((t) => t.cat === id);
    if (!list.length) return '';
    return html`<section class="m-cat" ${st()} aria-label="${name}">
              <h3>${name}</h3>
              ${list.map((t) => html`<a class="m-tool" href="#${t.path}" ${t.path === current ? raw('aria-current="page"') : ''}><span class="m-tnum">${t.locked ? ico('lock', { size: 12 }) : t.num}</span><span>${t.title}</span></a>`)}
            </section>`;
  })}
        </div>
      </div>
    </div>
    <div class="menu-foot" ${st()}>
      <span class="menu-priv">${ico('lock', { size: 14 })} Diproses di perangkat Anda — file tidak diunggah.</span>
      <span class="menu-ws mono" data-ws>${wsText()}</span>
    </div>`);
}

/** Menu tersembunyi yang membuka dari logo ke bawah. */
export function mountMenu({ btn, panel, scrim, chev }) {
  let current = '/';
  let open = false;
  let timer = 0;
  setHtml(chev, ico('down', { size: 15 }));
  const items = () => [...panel.querySelectorAll('a[href]')];
  const motionOff = () => document.documentElement.dataset.motion === 'off' || matchMedia('(prefers-reduced-motion: reduce)').matches;

  function set(v, { focusBtn = true } = {}) {
    if (v === open) return;
    open = v;
    clearTimeout(timer);
    btn.setAttribute('aria-expanded', String(v));
    btn.setAttribute('aria-label', v ? 'Tutup menu MyFile' : 'Menu MyFile');
    document.documentElement.classList.toggle('menu-open', v);
    scrim.classList.toggle('show', v);
    if (v) {
      render(panel, current);
      panel.hidden = false; panel.inert = false;
      void panel.offsetWidth; // paksa reflow agar transisi berjalan dari keadaan tertutup
      panel.classList.add('open');
      const first = panel.querySelector('[aria-current="page"]') || items()[0];
      setTimeout(() => first?.focus({ preventScroll: true }), motionOff() ? 0 : 120);
    } else {
      panel.classList.remove('open');
      panel.inert = true;
      const done = () => { if (!open) panel.hidden = true; };
      if (motionOff()) done(); else timer = setTimeout(done, 340);
      if (focusBtn) btn.focus({ preventScroll: true });
    }
  }

  btn.addEventListener('click', () => set(!open));
  scrim.addEventListener('click', () => set(false, { focusBtn: false }));
  panel.addEventListener('click', (e) => { if (e.target.closest('a[href]')) set(false, { focusBtn: false }); });
  addEventListener('keydown', (e) => {
    if (!open) return;
    if (e.key === 'Escape') { e.preventDefault(); set(false); return; }
    if (e.key === 'Tab') {
      const list = [btn, ...items()];
      const i = list.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); list[list.length - 1].focus(); }
      else if (!e.shiftKey && i === list.length - 1) { e.preventDefault(); btn.focus(); }
    }
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && panel.contains(document.activeElement)) {
      e.preventDefault();
      const list = items(); const i = list.indexOf(document.activeElement);
      list[(i + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length].focus();
    }
  });
  addEventListener('hashchange', () => set(false, { focusBtn: false }));
  const refresh = () => {
    const c = panel.querySelector('[data-count]'); if (c) c.textContent = files.length || '';
    const w = panel.querySelector('[data-ws]'); if (w) w.textContent = wsText();
  };
  on('files', refresh); on('settings', refresh);
  panel.hidden = true; panel.inert = true;
  return { setCurrent(p) { current = p; }, close: () => set(false, { focusBtn: false }), isOpen: () => open };
}
