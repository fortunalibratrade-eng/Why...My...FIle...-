/**
 * Pratinjau sebelum eksekusi: menjalankan operasi yang sama pada file pertama (tanpa menyimpan apa pun)
 * dan menampilkan "Sebelum" vs "Sesudah". Memori dibersihkan setiap kali diperbarui.
 *
 * getJob() → null | { error } | { input: entri My Files, run(signal) → [{name, bytes, mime?, meta?}], note? }
 */
import { html, setHtml, formatBytes, fileKind } from '../core/utils.js';
import { sfx } from '../core/sfx.js';
import { ico } from './icons.js';
import { buffer } from '../core/workspace.js';
import { errMsg } from '../tools/common.js';

const AUTO_MAX = 8 * 1024 * 1024;      // pratinjau otomatis hanya untuk input ≤ 8 MB
const sizeOf = (o) => o.bytes.byteLength ?? o.bytes.size ?? 0;
const mimeOf = (o) => o.mime || o.bytes.type || (/\.pdf$/i.test(o.name) ? 'application/pdf' : /\.(jpe?g)$/i.test(o.name) ? 'image/jpeg' : /\.png$/i.test(o.name) ? 'image/png' : /\.webp$/i.test(o.name) ? 'image/webp' : 'application/octet-stream');

/** Sisi pratinjau: satu dokumen/gambar dengan navigasi halaman. */
export function makeSide() {
  let session = null, url = '', n = 1, total = 1, seq = 0;
  const free = async () => { if (url) URL.revokeObjectURL(url); url = ''; const s = session; session = null; try { await s?.destroy(); } catch { /* abaikan */ } };
  return {
    async load(host, { name, size, data, mime, meta, plain }) {
      await free();
      n = 1; total = 1;
      let kind = fileKind(name, mime);
      host.innerHTML = '';
      let approx = '';
      if (!plain && kind !== 'pdf' && kind !== 'img') {
        // Word/Excel/PowerPoint/teks/CSV/HTML: gambarkan lewat mesin konversi agar terlihat seperti dokumennya
        try {
          const { keBerkasPdf } = await import('../core/convert.js');
          const { SEMUA } = await import('../core/convert.js');
          const ext = (name.split('.').pop() || '').toLowerCase();
          if (SEMUA.includes(ext)) {
            const r = await keBerkasPdf(new File([data], name), {});
            data = r.bytes; kind = 'pdf';
            approx = r.setia ? 'tampilan setia' : 'tampilan isi (tanpa tata letak asli)';
          }
        } catch { /* jatuh ke kartu file */ }
      }
      const cap = (extra = '') => html`<div class="pv-cap"><b>${name}</b><span>${formatBytes(size)}${extra}${meta ? ' · ' + meta : ''}</span></div>`;
      if (kind === 'pdf') {
        const { bukaPdf } = await import('../core/pdf-render.js');
        session = await bukaPdf(data instanceof Blob ? await data.arrayBuffer() : data, name);
        total = session.numPages;
        const paint = async () => {
          const my = ++seq;
          const blob = await session.halamanBlob(n, { lebarMaks: 560, quality: 0.85 });
          if (my !== seq) return;
          if (url) URL.revokeObjectURL(url);
          url = URL.createObjectURL(blob);
          setHtml(host, html`<div class="pv-page"><img src="${url}" alt="Halaman ${n} dari ${total}: ${name}"></div>
            <div class="pv-nav"><button type="button" class="icon-btn" data-pg="-1" aria-label="Halaman sebelumnya" ${n <= 1 ? 'disabled' : ''}>${ico('chevron', { size: 14 })}</button><span class="mono">${n} / ${total}</span><button type="button" class="icon-btn" data-pg="1" aria-label="Halaman berikutnya" ${n >= total ? 'disabled' : ''}>${ico('chevron', { size: 14 })}</button></div>
            ${cap(`${meta && /halaman/.test(meta) ? "" : ` · ${total} halaman`}${approx ? ' · ' + approx : ''}`)}`);
        };
        host.onclick = (e) => { const b = e.target.closest('[data-pg]'); if (!b) return; n = Math.min(total, Math.max(1, n + +b.dataset.pg)); paint(); };
        await paint();
      } else if (kind === 'img') {
        const blob = data instanceof Blob ? data : new Blob([data], { type: mime });
        url = URL.createObjectURL(blob);
        host.onclick = null;
        setHtml(host, html`<div class="pv-page"><img src="${url}" alt="${name}"></div>${cap()}`);
      } else {
        host.onclick = null;
        setHtml(host, html`<div class="pv-file"><span class="file-icon type-${kind}" aria-hidden="true">${(name.split('.').pop() || 'FILE').toUpperCase().slice(0, 4)}</span><p>Berkas ini tidak punya tampilan gambar di browser. Isinya baru bisa dilihat setelah diunduh dan dibuka di aplikasinya.</p></div>${cap()}`);
      }
    },
    free,
  };
}

export function mountPreview(host, { getJob, title = 'Pratinjau hasil' }) {
  setHtml(host, html`
    <div class="pv" aria-live="polite">
      <div class="pv-head">
        <div><h3>${title}</h3><p class="hint">Lihat hasilnya dulu sebelum dijalankan. Tidak ada yang disimpan; file asli tidak diubah.</p></div>
        <button class="btn btn-ghost btn-sm" type="button" data-pv-run>${ico('check', { size: 14 })} Perbarui pratinjau</button>
      </div>
      <p class="pv-status hint" data-pv-status>Pilih file untuk melihat pratinjau.</p>
      <div class="pv-grid" hidden>
        <figure class="pv-side"><figcaption>Sebelum</figcaption><div data-pv-in></div></figure>
        <figure class="pv-side pv-after"><figcaption>Sesudah</figcaption><div data-pv-out></div></figure>
      </div>
      <p class="hint pv-more" data-pv-more hidden></p>
    </div>`);
  const $ = (s) => host.querySelector(s);
  const status = $('[data-pv-status]'), grid = $('.pv-grid'), more = $('[data-pv-more]');
  const sideIn = makeSide(), sideOut = makeSide();
  let seq = 0, timer = 0, ac = null, dead = false;

  async function refresh() {
    const my = ++seq;
    ac?.abort(); ac = new AbortController();
    const job = getJob();
    if (!job) { grid.hidden = true; more.hidden = true; status.textContent = 'Pilih file untuk melihat pratinjau.'; return; }
    if (job.error) { grid.hidden = true; more.hidden = true; status.textContent = job.error; return; }
    status.textContent = 'Membuat pratinjau…';
    sfx.cue('previewStart');
    try {
      const f = job.input;
      const inBuf = f ? await buffer(f) : null;
      const outs = await job.run(ac.signal);
      if (my !== seq || dead) return;
      if (!outs?.length) throw new Error('empty');
      grid.hidden = false;
      const jobs = [];
      if (f) jobs.push(sideIn.load($('[data-pv-in]'), { name: f.name, size: f.size, data: inBuf, mime: f.mime || f.file?.type || '' }));
      else $('[data-pv-in]').innerHTML = '';
      const o = outs[0];
      jobs.push(sideOut.load($('[data-pv-out]'), { name: o.name, size: sizeOf(o), data: o.bytes, mime: mimeOf(o), meta: o.meta }));
      await Promise.all(jobs);
      if (my !== seq || dead) return;
      const total = outs.reduce((n, x) => n + sizeOf(x), 0);
      grid.hidden = false;
      status.textContent = job.note || '';
      const extra = outs.length > 1 ? `Menampilkan hasil pertama dari ${outs.length} file (total ${formatBytes(total)}): ${outs.slice(1, 5).map((x) => x.name).join(', ')}${outs.length > 5 ? ', …' : ''}.` : '';
      more.textContent = extra; more.hidden = !extra;
      sfx.cue('previewReady');
    } catch (e) {
      if (my !== seq || dead || ac.signal.aborted) return;
      grid.hidden = true; more.hidden = true; sfx.cue('error');
      status.textContent = e.message === 'empty' ? 'Pratinjau belum bisa dibuat dari pengaturan ini.' : `Pratinjau gagal: ${errMsg(e)}`;
    }
  }

  $('[data-pv-run]').addEventListener('click', refresh);
  return {
    /** Dipanggil saat pilihan file/opsi berubah. Otomatis hanya untuk input kecil. */
    invalidate({ auto = true } = {}) {
      clearTimeout(timer);
      const job = getJob();
      if (!job || job.error || !auto || (job.input && job.input.size > AUTO_MAX) || job.manual) {
        seq++; ac?.abort();
        if (!job) { grid.hidden = true; more.hidden = true; status.textContent = 'Pilih file untuk melihat pratinjau.'; }
        else if (job.error) { grid.hidden = true; more.hidden = true; status.textContent = job.error; }
        else if (grid.hidden) status.textContent = 'Klik “Perbarui pratinjau” untuk melihat hasilnya (otomatis dimatikan untuk file besar atau proses berat).';
        else status.textContent = 'Pengaturan berubah — klik “Perbarui pratinjau”.';
        return;
      }
      timer = setTimeout(refresh, 450);
    },
    refresh,
    destroy() { dead = true; clearTimeout(timer); ac?.abort(); sideIn.free(); sideOut.free(); },
  };
}
