import { html, setHtml } from '../core/utils.js';
import { settings } from '../core/settings.js';

export function confirmDialog({ title, body, okText = 'Lanjutkan', cancelText = 'Batal', danger = false }) {
  if (typeof HTMLDialogElement === 'undefined') return Promise.resolve(globalThis.confirm(`${title}\n\n${body}`));
  return new Promise((resolve) => {
    const d = document.createElement('dialog');
    d.className = 'modal';
    d.setAttribute('aria-labelledby', 'dlgTitle');
    setHtml(d, html`
      <h3 id="dlgTitle">${title}</h3>
      <p>${body}</p>
      <div class="row end">
        <button class="btn btn-ghost" type="button" data-r="0">${cancelText}</button>
        <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" type="button" data-r="1">${okText}</button>
      </div>`);
    let result = false;
    d.addEventListener('click', (e) => {
      const b = e.target.closest('[data-r]');
      if (b) { result = b.dataset.r === '1'; d.close(); }
    });
    d.addEventListener('close', () => { d.remove(); resolve(result); });
    document.body.appendChild(d);
    d.showModal();
    d.querySelector('[data-r="0"]').focus();
  });
}

/** Hormati pengaturan "Konfirmasi operasi". */
export const askConfirm = (opts) => (settings.confirm ? confirmDialog(opts) : Promise.resolve(true));
