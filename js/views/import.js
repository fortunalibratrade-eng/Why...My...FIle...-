import { html, setHtml } from '../core/utils.js';
import { ico } from '../components/icons.js';
import { mountDropzone } from '../components/dropzone.js';
import { ingest } from '../components/ingest.js';
import { pickFolder, supportsFolderAccess } from '../core/import.js';
import { toast } from '../components/toast.js';
import { settings } from '../core/settings.js';

export function mount(root, { navigate }) {
  const fsa = supportsFolderAccess();
  setHtml(root, html`
    <section class="card hero">
      <div class="overline">Masukkan File</div>
      <h1>Impor ke <em>My Files</em>.</h1>
      <div class="rule"></div>
      <p>Semua impor terjadi di perangkat Anda. File dibaca langsung dari disk saat diproses dan tidak dikirim ke server mana pun.</p>
    </section>

    <section class="card panel" aria-labelledby="i1">
      <div class="step-head"><span class="step-num">CARA 01</span></div>
      <h2 id="i1">File dari perangkat</h2>
      <p class="sub">PDF, gambar, atau jenis file apa pun. Anda juga bisa menjatuhkan folder atau ZIP langsung ke area ini.</p>
      <div id="dz"></div>
    </section>

    <section class="card panel" aria-labelledby="i2">
      <div class="step-head"><span class="step-num">CARA 02</span></div>
      <h2 id="i2">Folder dari perangkat</h2>
      <p class="sub">Membaca semua file tingkat-atas di folder (subfolder tidak diimpor, sama seperti skrip PDF Toolbox).</p>
      <div class="row"><button class="btn btn-primary" type="button" id="pickDir">${ico('files')} Pilih folder…</button></div>
      <div class="notice mt">${ico('info')}<span>${fsa
        ? html`<b>Browser Anda mendukung akses folder.</b> Setelah impor, nama baru dari fitur Rapikan nama bisa ditulis langsung ke folder aslinya (izin tulis diminta saat Anda menerapkan, bukan sekarang).`
        : html`<b>Browser Anda membaca folder, tetapi tidak bisa menulis balik ke folder asli</b> (Firefox/Safari). Hasil proses diunduh sebagai file atau ZIP. Untuk rename langsung di folder, gunakan Chrome atau Edge.`}</span></div>
    </section>

    <section class="card panel" aria-labelledby="i3">
      <div class="step-head"><span class="step-num">CARA 03</span></div>
      <h2 id="i3">Dari Google Drive</h2>
      <p class="sub">Integrasi langsung ke Drive (Google Picker + OAuth) belum tersedia. Tempel-URL-folder tidak mungkin dilakukan dari browser murni karena pembatasan keamanan Google (CORS). Cara yang bekerja sekarang:</p>
      <ol class="help-list">
        <li>Di Google Drive, klik kanan folder → <b>Download</b>. Drive menyiapkan satu file <b>.zip</b>.</li>
        <li>Jatuhkan file ZIP itu ke area <b>Cara 01</b> di atas.</li>
        <li>${settings.autoUnzip ? html`ZIP <b>diekstrak otomatis</b> di browser Anda; isinya langsung muncul di My Files.` : html`Aktifkan <b>Ekstrak ZIP otomatis</b> di Pengaturan agar isinya langsung muncul di My Files.`}</li>
      </ol>
    </section>`);

  mountDropzone(root.querySelector('#dz'), {
    onItems: async (items, ignored) => { const r = await ingest(items, { ignored }); if (r?.added) navigate('/files'); },
  });
  root.querySelector('#pickDir').addEventListener('click', async () => {
    try { const r = await pickFolder(); if (r.items.length || r.ignored) { const x = await ingest(r.items, r); if (x?.added) navigate('/files'); } }
    catch (e) { console.error(e); toast('Folder tidak bisa dibaca. Coba pilih file satu per satu.', 'err'); }
  });
}
