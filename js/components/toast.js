import { html, setHtml } from '../core/utils.js';

/** type: 'ok' | 'warn' | 'err'. Pesan error memakai role=alert agar dibacakan pembaca layar. */
export function toast(msg, type = 'ok', ms) {
  const region = document.getElementById('toastRegion');
  if (!region) return;
  const el = document.createElement('div');
  el.className = `toast ${type === 'ok' ? '' : type}`.trim();
  if (type === 'err') el.setAttribute('role', 'alert');
  setHtml(el, html`<span class="toast-ico" aria-hidden="true">${type === 'ok' ? '✓' : '!'}</span><span>${msg}</span>`);
  region.appendChild(el);
  while (region.children.length > 4) region.firstElementChild.remove();
  setTimeout(() => el.remove(), ms ?? (type === 'err' ? 8000 : 3800));
}
