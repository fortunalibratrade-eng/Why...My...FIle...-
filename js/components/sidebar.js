import { html, setHtml, raw, formatBytes } from '../core/utils.js';
import { ico } from './icons.js';
import { files, totalSize } from '../core/workspace.js';
import { settings } from '../core/settings.js';
import { storageEstimate } from '../core/storage.js';
import { on } from '../core/events.js';
import { TOOLS, CATEGORIES } from '../core/registry.js';

const NAV = [
  { label: 'Menu' },
  { path: '/', text: 'Beranda', icon: 'home' },
  { path: '/files', text: 'My Files', icon: 'files', count: true },
  { path: '/import', text: 'Impor', icon: 'import' },
  { path: '/tools', text: 'Fitur', icon: 'grid', children: [
    ...TOOLS.map((t) => ({ path: t.path, num: t.num, text: t.title, cat: t.cat, locked: t.locked })),
  ] },
  { path: '/history', text: 'Riwayat', icon: 'history' },
  { label: 'Sistem' },
  { path: '/settings', text: 'Pengaturan', icon: 'settings' },
  { path: '/help', text: 'Bantuan', icon: 'help' },
  { path: '/about', text: 'Tentang', icon: 'info' },
];

let current = '/';
let toolsOpen = false;

function renderNav(nav) {
  setHtml(nav, html`${NAV.map((n) => {
    if (n.label) return html`<div class="nav-label">${n.label}</div>`;
    const cur = (p) => (p === current ? 'page' : false);
    const open = toolsOpen || current.startsWith('/tools/');
    return html`
      <div class="nav-row">
        <a class="nav-item" href="#${n.path}" ${cur(n.path) ? raw('aria-current="page"') : ''}>${ico(n.icon, { cls: 'nav-ico' })}${n.text}${n.count ? html`<span class="nav-count" data-count>${files.length || ''}</span>` : ''}</a>
        ${n.children ? html`<button class="nav-chev-btn" type="button" data-toggle aria-expanded="${open}" aria-controls="subnav-tools" aria-label="Tampilkan atau sembunyikan sub-menu Fitur">${ico('chevron', { size: 14 })}</button>` : ''}
      </div>
      ${n.children ? html`<div class="subnav ${open ? 'open' : ''}" id="subnav-tools">${n.children.map((c, i) =>
        html`${i === 0 || n.children[i - 1].cat !== c.cat ? html`<div class="subgroup">${CATEGORIES.find((k) => k[0] === c.cat)?.[1] || ''}</div>` : ''}<a class="nav-item" href="#${c.path}" ${cur(c.path) ? raw('aria-current="page"') : ''}><span class="subnum">${c.locked ? ico('lock', { size: 11 }) : c.num}</span>${c.text}</a>`)}</div>` : ''}`;
  })}`);
}

async function renderFooter(el) {
  const est = settings.persist ? await storageEstimate() : null;
  const pct = est && est.quota ? Math.max(1, Math.round((est.usage / est.quota) * 100)) : 0;
  setHtml(el, html`
    <div>
      <div class="ws-head"><span>${settings.persist ? 'Penyimpanan perangkat' : 'Workspace sesi'}</span><b>${est && settings.persist ? `${formatBytes(est.usage)} / ${formatBytes(est.quota)}` : `${files.length} file · ${formatBytes(totalSize())}`}</b></div>
      ${est && settings.persist ? html`<div class="ws-bar" aria-hidden="true"><i style="width:${pct}%"></i></div>` : ''}
    </div>
    <div class="privacy-pill">${ico('lock')}<span>Diproses di perangkat Anda.<br>File tidak diunggah.</span></div>`);
}

export function mountSidebar({ nav, footer }) {
  nav.addEventListener('click', (e) => {
    const t = e.target.closest('[data-toggle]');
    if (t) { toolsOpen = t.getAttribute('aria-expanded') !== 'true'; renderNav(nav); nav.querySelector('[data-toggle]')?.focus(); }
  });
  const refresh = () => { renderFooter(footer); const c = nav.querySelector('[data-count]'); if (c) c.textContent = files.length || ''; };
  on('files', refresh);
  on('settings', refresh);
  renderNav(nav); renderFooter(footer);
  return {
    setCurrent(path) { current = path; if (path.startsWith('/tools/')) toolsOpen = true; renderNav(nav); },
  };
}
