import { html, setHtml } from '../core/utils.js';
import { ico } from './icons.js';
import { pickFiles, fromDataTransfer } from '../core/import.js';

/**
 * Area drag & drop + klik/keyboard untuk memilih file.
 * @param {HTMLElement} el
 * @param {{onItems:(items:any[], ignored:number)=>void, title?:string, hint?:string, accept?:string}} o
 */
export function mountDropzone(el, { onItems, title = 'Jatuhkan file atau folder di sini', hint = 'atau klik untuk memilih dari perangkat', accept = '' }) {
  el.className = 'dropzone';
  el.tabIndex = 0;
  el.setAttribute('role', 'button');
  el.setAttribute('aria-label', `${title}. ${hint}`);
  setHtml(el, html`${ico('import', { size: 28 })}<strong>${title}</strong><small>${hint}</small>`);

  const choose = async () => { const items = await pickFiles({ accept }); if (items.length) onItems(items, 0); };
  el.addEventListener('click', choose);
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(); } });
  el.addEventListener('dragover', (e) => { e.preventDefault(); el.classList.add('over'); });
  el.addEventListener('dragleave', () => el.classList.remove('over'));
  el.addEventListener('drop', async (e) => {
    e.preventDefault();
    el.classList.remove('over');
    const { items, ignored } = await fromDataTransfer(e.dataTransfer);
    onItems(items, ignored);
  });
}
