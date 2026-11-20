import { html, setHtml, formatBytes } from '../core/utils.js';
import { ico } from '../components/icons.js';
import { FEATURES } from '../core/features.js';
import { files, pdfs, totalSize } from '../core/workspace.js';
import { on } from '../core/events.js';
import { analisisNomor, daftar3 } from '../core/filename.js';
import { mountDropzone } from '../components/dropzone.js';
import { ingest } from '../components/ingest.js';
import { pickFolder } from '../core/import.js';
import { toast } from '../components/toast.js';

export function mount(root, { navigate }) {
  function draw() {
    const p = pdfs();
    const a = analisisNomor(p.map((f) => f.name));
    setHtml(root, html`
      <section class="card hero">
        <div class="overline">Selamat Datang</div>
        <h1>Atelier file pribadi<br>yang bekerja <em>di perangkat Anda</em>.</h1>
        <div class="rule"></div>
        <p>Gabungkan, pisahkan, kompres, dan rapikan nama PDF langsung di browser. File tidak pernah meninggalkan perangkat: tanpa unggahan, tanpa akun.</p>
      </section>

      <section class="card panel" aria-labelledby="add-h">
        <div class="step-head"><span class="step-num">LANGKAH 01</span></div>
        <h2 id="add-h">Tambahkan file ke My Files</h2>
        <p class="sub">Jatuhkan file, folder, atau ZIP (misalnya hasil unduh folder Google Drive). Subfolder tidak ikut diimpor.</p>
        <div id="dz"></div>
        <div class="row mt">
          <button class="btn btn-ghost" type="button" id="pickDir">${ico('files')} Pilih folder…</button>
          <a class="btn btn-ghost" href="#/import">Semua cara impor ${ico('arrow')}</a>
        </div>
      </section>

      <section class="grid grid-3" style="margin-bottom:22px" aria-label="Ringkasan workspace">
        <div class="card stat-card"><div class="stat-over">File di My Files</div><div class="stat-value">${files.length}</div><div class="stat-sub">${p.length} PDF · ${files.length - p.length} lainnya</div></div>
        <div class="card stat-card"><div class="stat-over">Total ukuran</div><div class="stat-value">${formatBytes(totalSize()).split(' ')[0]}<span class="unit">${formatBytes(totalSize()).split(' ')[1]}</span></div><div class="stat-sub">dibaca dari disk saat diproses</div></div>
        <div class="card stat-card"><div class="stat-over">Nomor PDF</div><div class="stat-value">${a.maks ? String(a.maks).padStart(3, '0') : '—'}</div><div class="stat-sub">${a.maks ? `${a.hilang.length} hilang · ${a.duplikat.length} ganda` : 'belum ada PDF bernomor'}</div></div>
      </section>

      ${a.maks && (a.hilang.length || a.duplikat.length) ? html`
        <div class="notice warn" style="margin-bottom:22px" role="status">${ico('alert')}<span>
          ${a.hilang.length ? html`Ada <b>${a.hilang.length} nomor hilang</b>${a.hilang.length <= 12 ? ' (' + daftar3(a.hilang) + ')' : ''}. ` : ''}
          ${a.duplikat.length ? html`<b>${a.duplikat.length} nomor ganda</b>. ` : ''}
          <a href="#/tools/rename" style="color:var(--gold-bright);text-decoration:underline">Buka Rapikan nama</a> untuk detailnya.</span></div>` : ''}

      <div class="overline" style="margin:8px 0 16px">Fitur</div>
      <section class="grid grid-2" aria-label="Fitur">
        ${FEATURES.map((f) => html`
          <a class="card feat-card" href="#${f.path}">
            <div class="feat-top"><div class="feat-num">${f.num}</div><div class="feat-ico">${ico(f.icon, { size: 18 })}</div></div>
            <h3>${f.title}</h3><div class="feat-rule"></div><p>${f.desc}</p>
          </a>`)}
      </section>`);

    mountDropzone(root.querySelector('#dz'), { onItems: (items, ignored) => ingest(items, { ignored }) });
    root.querySelector('#pickDir').addEventListener('click', async () => {
      try { const r = await pickFolder(); if (r.items.length || r.ignored) await ingest(r.items, r); }
      catch (e) { console.error(e); toast('Folder tidak bisa dibaca. Coba lewat Impor → file.', 'err'); }
    });
  }
  draw();
  return on('files', draw);
}
