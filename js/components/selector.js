/**
 * Pemilih PDF dengan dua mode (meniru skrip asli):
 *  - "rentang": otomatis semua PDF bernomor 001..tertinggi
 *  - "manual": centang file dan atur urutan
 */
import { html, setHtml, formatBytes } from '../core/utils.js';
import { ico } from './icons.js';
import { pdfs, selection, buffer } from '../core/workspace.js';
import { on } from '../core/events.js';
import { filesRentang, urutkanByNomor, fmt3, ambilNomor } from '../core/filename.js';

export function mountSelector(host, { onChange, verbRentang = 'Proses' } = {}) {
  let mode = 'rentang';
  let order = [];            // id urut (manual)
  const checked = new Set(); // id tercentang (manual)
  let first = true;          // hanya impor awal yang dicentang otomatis

  function sync() {
    const list = pdfs();
    const ids = new Set(list.map((f) => f.id));
    order = order.filter((id) => ids.has(id));
    for (const id of [...checked]) if (!ids.has(id)) checked.delete(id);
    const baru = urutkanByNomor(list.filter((f) => !order.includes(f.id)), (f) => f.name);
    const pre = !first ? [] : selection.size ? baru.filter((f) => selection.has(f.id)) : baru;
    order.push(...baru.map((f) => f.id));
    pre.forEach((f) => checked.add(f.id));
    if (list.length) first = false;
  }

  const byId = (id) => pdfs().find((f) => f.id === id);
  function items() {
    if (mode === 'rentang') return filesRentang(pdfs(), (f) => f.name).items;
    return order.filter((id) => checked.has(id)).map(byId).filter(Boolean);
  }

  function render() {
    const list = pdfs();
    const r = filesRentang(list, (f) => f.name);
    setHtml(host, html`
      <div class="seg" role="tablist" aria-label="Metode pemilihan">
        <button type="button" role="tab" data-mode="rentang" aria-selected="${mode === 'rentang'}">${r.maks ? `Rentang 001 – ${fmt3(r.maks)}` : 'Rentang bernomor'}</button>
        <button type="button" role="tab" data-mode="manual" aria-selected="${mode === 'manual'}">Pilih manual</button>
      </div>
      <div class="mt">
        ${mode === 'rentang' ? (r.items.length ? html`
            <p class="hint">${verbRentang} <b>${r.items.length}</b> PDF bernomor 001–${fmt3(r.maks)}, diurutkan menurut nomor. Nomor yang hilang tidak dibuat dan tidak ikut diproses.</p>
            <div class="pick-list scroll-list mt">
              ${r.items.map((f) => html`<div class="pick-row"><span class="ord">${fmt3(ambilNomor(f.name))}</span><span class="name">${f.name}</span><span class="size">${formatBytes(f.size)}</span></div>`)}
            </div>`
          : html`<div class="notice warn">${ico('alert')}<span>Tidak ada PDF bernomor di awal nama. Gunakan <b>Pilih manual</b>, atau rapikan nama dulu di fitur Rapikan nama.</span></div>`)
        : (order.length ? html`
            <div class="row"><button class="btn btn-ghost btn-sm" type="button" data-all="1">Pilih semua</button><button class="btn btn-ghost btn-sm" type="button" data-all="0">Kosongkan</button><span class="hint" aria-live="polite">${items().length} dari ${order.length} dipilih</span></div>
            <div class="pick-list scroll-list mt">
              ${order.map((id, i) => { const f = byId(id); return html`
                <div class="pick-row">
                  <input type="checkbox" id="sel-${id}" data-id="${id}" ${checked.has(id) ? 'checked' : ''}>
                  <label class="name" for="sel-${id}">${f.name}</label>
                  <span class="size">${formatBytes(f.size)}</span>
                  <span class="mini-btns">
                    <button type="button" data-up="${i}" aria-label="Naikkan ${f.name}" ${i === 0 ? 'disabled' : ''}>${ico('up', { size: 14 })}</button>
                    <button type="button" data-down="${i}" aria-label="Turunkan ${f.name}" ${i === order.length - 1 ? 'disabled' : ''}>${ico('down', { size: 14 })}</button>
                  </span>
                </div>`; })}
            </div>`
          : html`<div class="notice warn">${ico('alert')}<span>Belum ada PDF di My Files. Tambahkan lewat menu <b>Impor</b>.</span></div>`)}
      </div>`);
    onChange?.();
  }

  host.addEventListener('click', (e) => {
    const m = e.target.closest('[data-mode]');
    if (m) { mode = m.dataset.mode; render(); return; }
    const all = e.target.closest('[data-all]');
    if (all) { all.dataset.all === '1' ? order.forEach((id) => checked.add(id)) : checked.clear(); render(); return; }
    const up = e.target.closest('[data-up]'), down = e.target.closest('[data-down]');
    if (up || down) {
      const i = +(up || down).dataset[up ? 'up' : 'down'], j = up ? i - 1 : i + 1;
      if (j >= 0 && j < order.length) { [order[i], order[j]] = [order[j], order[i]]; render(); }
    }
  });
  host.addEventListener('change', (e) => {
    const c = e.target.closest('[data-id]');
    if (c) { c.checked ? checked.add(c.dataset.id) : checked.delete(c.dataset.id); onChange?.(); render(); }
  });

  sync(); render();
  const off = on('files', () => { sync(); render(); });
  return { items, mode: () => mode, maks: () => filesRentang(pdfs(), (f) => f.name).maks, destroy: off, buffer };
}
