import { html, setHtml } from '../core/utils.js';
import { ico } from '../components/icons.js';

export function mount(root) {
  setHtml(root, html`<div class="card panel"><div class="empty">${ico('help', { size: 34 })}<h3>Halaman tidak ditemukan</h3><p>Alamat ini tidak ada di MyFile.</p><a class="btn btn-primary" href="#/">Kembali ke Beranda</a></div></div>`);
}
