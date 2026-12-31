import { html, setHtml } from '../core/utils.js';
import { liquidBar, rgbOf } from './liquid.js';

/** Bilah progres beraksesibilitas. */
export function createProgress(host) {
  host.hidden = true;
  setHtml(host, html`<div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" aria-label="Kemajuan proses">
    <div class="progress-head"><span data-l></span><span class="mono" data-p>0%</span></div>
    <div class="progress-track"><div class="progress-fill" data-f></div></div></div>`);
  const bar = host.firstElementChild;
  const l = host.querySelector('[data-l]'), p = host.querySelector('[data-p]'), f = host.querySelector('[data-f]');
  let lq = null;
  const warna = () => rgbOf(getComputedStyle(document.documentElement).getPropertyValue('--gold').trim() || '#d1b46a', [209, 180, 106]);
  const track = host.querySelector('.progress-track');
  const hidup = () => { if (lq || document.documentElement.dataset.motion === 'off') return; try { f.hidden = true; lq = liquidBar(track, { base: warna(), height: 14 }); } catch { f.hidden = false; } };
  return {
    set(frac, label = '') {
      host.hidden = false;
      const pct = Math.max(0, Math.min(100, Math.round(frac * 100)));
      f.style.width = pct + '%'; hidup(); lq?.set(frac);
      p.textContent = pct + '%';
      if (label) l.textContent = label;
      bar.setAttribute('aria-valuenow', String(pct));
    },
    hide() { host.hidden = true; },
  };
}
