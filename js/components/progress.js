import { html, setHtml } from '../core/utils.js';

/** Bilah progres beraksesibilitas. */
export function createProgress(host) {
  host.hidden = true;
  setHtml(host, html`<div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" aria-label="Kemajuan proses">
    <div class="progress-head"><span data-l></span><span class="mono" data-p>0%</span></div>
    <div class="progress-track"><div class="progress-fill" data-f></div></div></div>`);
  const bar = host.firstElementChild;
  const l = host.querySelector('[data-l]'), p = host.querySelector('[data-p]'), f = host.querySelector('[data-f]');
  return {
    set(frac, label = '') {
      host.hidden = false;
      const pct = Math.max(0, Math.min(100, Math.round(frac * 100)));
      f.style.width = pct + '%';
      p.textContent = pct + '%';
      if (label) l.textContent = label;
      bar.setAttribute('aria-valuenow', String(pct));
    },
    hide() { host.hidden = true; },
  };
}
