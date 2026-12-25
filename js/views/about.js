import { html, setHtml } from '../core/utils.js';
import { AUTHOR, waLink } from '../core/author.js';
import { ico } from '../components/icons.js';

export const VERSION = '1.17.0';
export const BUILD = '2026.11';

export function mount(root) {
  setHtml(root, html`
    <section class="card hero">
      <div class="overline">Tentang Aplikasi</div>
      <h1><em>MyFile</em> — File Atelier.</h1>
      <div class="rule"></div>
      <p>Toolbox PDF berestetika editorial yang berjalan sepenuhnya di browser. Statis, tanpa server dan tanpa akun, sehingga bisa dihosting di GitHub Pages.</p>
    </section>
    <section class="grid grid-3" style="margin-bottom:22px">
      <div class="card stat-card"><div class="stat-over">Versi</div><div class="stat-value sm mono">${VERSION}</div><div class="stat-sub">stable</div></div>
      <div class="card stat-card"><div class="stat-over">Build</div><div class="stat-value sm mono">${BUILD}</div><div class="stat-sub">November 2026</div></div>
      <div class="card stat-card"><div class="stat-over">Pemrosesan</div><div class="stat-value sm">Lokal</div><div class="stat-sub">tanpa unggahan</div></div>
    </section>
    <section class="card panel">
      <div class="overline">Pembuat</div>
      <h2 class="panel-title">${AUTHOR.name}</h2>
      <p class="sub">MyFile dibuat dan dirawat oleh ${AUTHOR.name}. Ada masalah, saran fitur, atau ingin mengobrol langsung? Kirim pesan lewat WhatsApp.</p>
      <div class="row"><a class="btn btn-primary" href="${waLink()}" target="_blank" rel="noopener noreferrer">${ico('chat')} Chat WhatsApp · ${AUTHOR.waDisplay}</a></div>
      <p class="hint mt">Saat menulis pesan, sebutkan fitur yang dipakai dan pesan error yang muncul agar lebih cepat dibantu. Jangan kirim isi file pribadi.</p>
    </section>
    <section class="card panel">
      <h2 class="panel-title">Pustaka yang dibundel</h2>
      <p class="sub">Dimuat dari situs ini sendiri, bukan dari CDN.</p>
      <dl class="kv">
        <dt>pdf-lib 1.17.1</dt><dd>MIT — gabung, pisah, ekstrak, susun PDF</dd>
        <dt>PDF.js 6.2</dt><dd>Apache-2.0 — merender halaman untuk kompres mode gambar</dd>
        <dt>JSZip 3.10</dt><dd>MIT — membuat dan membuka ZIP</dd>
        <dt>JetBrains Mono</dt><dd>SIL OFL 1.1 — font monospace</dd>
      </dl>
      <p class="hint mt">Teks lisensi ada di <span class="mono">assets/vendor/LICENSES.txt</span>.</p>
    </section>`);
}
