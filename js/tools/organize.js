/** Organisir halaman: lihat miniatur, putar, hapus, dan geser urutan halaman lalu simpan PDF baru. */
import { html, setHtml } from '../core/utils.js';
import { ico } from '../components/icons.js';
import { mountTool, namaHasil } from './kit.js';
import { susunHalaman, PdfError } from '../core/pdf-ops.js';
import { bukaPdf } from '../core/pdf-render.js';

const CAP = 300;

export function mountOrganize(root) {
  let st = [];            // [{ index, rot, del, url }]
  let curId = null, session = null, token = 0;

  const free = () => { st.forEach((p) => p.url && URL.revokeObjectURL(p.url)); st = []; };
  async function closeSession() { const s = session; session = null; try { await s?.destroy(); } catch { /* abaikan */ } }

  const grid = () => root.querySelector('#oGrid');
  function draw() {
    const g = grid(); if (!g) return;
    const aktif = st.filter((p) => !p.del).length;
    setHtml(g, st.length ? html`
      <p class="hint" aria-live="polite">${aktif} dari ${st.length} halaman akan disimpan. ${st.length > CAP ? `Miniatur hanya ditampilkan untuk ${CAP} halaman pertama.` : ''}</p>
      <div class="thumb-grid mt">${st.map((p, i) => html`
        <div class="thumb ${p.del ? 'del' : ''}" data-i="${i}">
          <div class="thumb-img">${p.url ? html`<img src="${p.url}" alt="Halaman ${p.index}" style="transform:rotate(${p.rot}deg)">` : html`<span>${p.index}</span>`}</div>
          <div class="thumb-bar"><b>${p.index}</b>
            <button type="button" data-a="l" aria-label="Geser halaman ${p.index} ke kiri" ${i === 0 ? 'disabled' : ''}>${ico('up', { size: 13 })}</button>
            <button type="button" data-a="r" aria-label="Geser halaman ${p.index} ke kanan" ${i === st.length - 1 ? 'disabled' : ''}>${ico('down', { size: 13 })}</button>
            <button type="button" data-a="rot" aria-label="Putar halaman ${p.index}">${ico('compress', { size: 13 })}</button>
            <button type="button" data-a="del" aria-label="${p.del ? 'Batalkan hapus' : 'Hapus'} halaman ${p.index}" aria-pressed="${p.del ? 'true' : 'false'}">${ico('trash', { size: 13 })}</button>
          </div></div>`)}</div>` : html`<p class="hint">Pilih satu PDF untuk melihat halamannya.</p>`);
  }

  return mountTool(root, {
    overline: 'Atur', title: ['', 'Organisir', ' halaman'], intro: 'Lihat miniatur setiap halaman, lalu putar, hapus, atau geser urutannya. Hasilnya PDF baru; file asli tidak berubah.', icon: 'grid', runLabel: 'Simpan PDF baru', history: 'Organisir halaman',
    accept: 'pdf', needPages: false, preview: false,
    options: () => html`<div id="oGrid"><p class="hint">Pilih satu PDF untuk melihat halamannya.</p></div>`,
    afterOptions: (r) => {
      r.addEventListener('click', (e) => {
        const b = e.target.closest('[data-a]'); if (!b) return;
        const i = +b.closest('.thumb').dataset.i, a = b.dataset.a;
        if (a === 'rot') st[i].rot = (st[i].rot + 90) % 360;
        if (a === 'del') st[i].del = !st[i].del;
        if (a === 'l' && i > 0) [st[i - 1], st[i]] = [st[i], st[i - 1]];
        if (a === 'r' && i < st.length - 1) [st[i + 1], st[i]] = [st[i], st[i + 1]];
        draw();
        const f = root.querySelectorAll('.thumb')[a === 'l' ? i - 1 : a === 'r' ? i + 1 : i]?.querySelector(`[data-a="${a}"]`);
        f?.focus();
      });
    },
    onSelect: async (items) => {
      const f = items[0];
      if (!f) { token++; curId = null; free(); await closeSession(); draw(); return; }
      if (f.id === curId) return;
      curId = f.id; const my = ++token;
      free(); await closeSession(); draw();
      try {
        const s = await bukaPdf(await f.file.arrayBuffer(), f.name);
        if (my !== token) { await s.destroy(); return; }
        session = s;
        st = Array.from({ length: s.numPages }, (_, i) => ({ index: i + 1, rot: 0, del: false, url: '' }));
        draw();
        for (let i = 0; i < Math.min(s.numPages, CAP); i++) {
          if (my !== token) return;
          const blob = await s.halamanBlob(i + 1, { lebarMaks: 180, quality: 0.7 });
          if (my !== token) return;
          const p = st.find((x) => x.index === i + 1);
          if (p) {
            p.url = URL.createObjectURL(blob);
            const el = grid()?.querySelector(`.thumb[data-i="${st.indexOf(p)}"] .thumb-img`);
            if (el) el.innerHTML = `<img src="${p.url}" alt="Halaman ${p.index}" style="transform:rotate(${p.rot}deg)">`;
          }
        }
      } catch (e) { if (my === token) { setHtml(grid(), html`<div class="notice err"><span>${e.message}</span></div>`); } }
    },
    read: () => {
      const susunan = st.filter((p) => !p.del).map((p) => ({ index: p.index, rotasi: p.rot }));
      if (!susunan.length) throw new PdfError('Semua halaman dihapus. Sisakan minimal satu.');
      return { susunan };
    },
    run: async ({ item, opts, buf }) => [{ name: namaHasil(item.name, 'diatur'), bytes: await susunHalaman(await buf(item), item.name, opts.susunan), meta: `${opts.susunan.length} halaman` }],
    cleanup: () => { token++; free(); closeSession(); },
  });
}
