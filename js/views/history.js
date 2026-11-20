import { html, setHtml, formatDateTime } from '../core/utils.js';
import { ico } from '../components/icons.js';
import { getHistory, clearHistory } from '../core/history.js';
import { on } from '../core/events.js';
import { settings } from '../core/settings.js';
import { confirmDialog } from '../components/confirm.js';

const BADGE = { ok: ['badge-ok', 'Sukses'], warn: ['badge-warn', 'Perhatian'], err: ['badge-err', 'Gagal'] };

export function mount(root) {
  function draw() {
    const items = getHistory();
    setHtml(root, html`
      <section class="card hero">
        <div class="overline">Catatan Aktivitas</div>
        <h1><em>Riwayat</em> operasi file.</h1>
        <div class="rule"></div>
        <p>Jejak operasi di browser ini. Hanya metadata yang disimpan (waktu, jenis operasi, jumlah) — tanpa isi atau nama file Anda — dan tidak pernah dikirim ke mana pun.</p>
      </section>
      <section class="card panel">
        ${!settings.history ? html`<div class="notice warn" style="margin-bottom:18px">${ico('alert')}<span>Pencatatan riwayat sedang dimatikan di Pengaturan.</span></div>` : ''}
        ${items.length ? html`
          <div class="tbl-wrap"><table class="file-table">
            <thead><tr><th scope="col">Waktu</th><th scope="col">Operasi</th><th scope="col">Jumlah</th><th scope="col">Status</th></tr></thead>
            <tbody>${items.map((h) => html`<tr>
              <td class="mono">${formatDateTime(h.ts)}</td>
              <td>${h.op}${h.note ? html`<div class="hint">${h.note}</div>` : ''}</td>
              <td class="mono">${h.count}</td>
              <td><span class="badge ${BADGE[h.status]?.[0] || 'badge-mute'}"><span class="dot"></span>${BADGE[h.status]?.[1] || h.status}</span></td></tr>`)}</tbody>
          </table></div>
          <div class="row mt"><span class="spacer"></span><button class="btn btn-danger btn-sm" type="button" id="clr">Hapus riwayat</button></div>`
        : html`<div class="empty">${ico('history', { size: 34 })}<h3>Belum ada riwayat</h3><p>Operasi yang Anda jalankan akan tercatat di sini.</p></div>`}
      </section>`);
    root.querySelector('#clr')?.addEventListener('click', async () => {
      if (await confirmDialog({ title: 'Hapus semua riwayat?', body: 'Catatan operasi di browser ini akan dihapus. Tindakan ini tidak bisa dibatalkan.', okText: 'Hapus', danger: true })) clearHistory();
    });
  }
  draw();
  return on('history', draw);
}
