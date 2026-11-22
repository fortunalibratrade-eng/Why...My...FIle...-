/**
 * Daftar hasil proses: unduh per item, unduh semua (ZIP), simpan ke folder, tambah ke My Files.
 * outputs: [{name, bytes:Uint8Array, meta?:string}]
 */
import { html, setHtml, formatBytes, fileKind, KIND_LABEL } from '../core/utils.js';
import { ico } from './icons.js';
import { downloadBlob, buildZip, writeToDir } from '../core/download.js';

const sizeOf = (o) => o.bytes.byteLength ?? o.bytes.size ?? 0;
const mimeOf = (o) => o.mime || o.bytes.type || (/\.pdf$/i.test(o.name) ? 'application/pdf' : 'application/octet-stream');
const blobOf = (o) => (o.bytes instanceof Blob ? o.bytes : new Blob([o.bytes], { type: mimeOf(o) }));
import { supportsFolderAccess } from '../core/import.js';
import { namaUnik } from '../core/filename.js';
import { addGenerated } from '../core/workspace.js';
import { toast } from './toast.js';

export function renderResults(host, outputs, { zipName = 'hasil_myfile.zip', folderName = '', maxRows = 8, alreadyInWorkspace = false } = {}) {
  if (!outputs.length) { host.innerHTML = ''; return; }
  const total = outputs.reduce((n, o) => n + sizeOf(o), 0);
  const shown = outputs.slice(0, maxRows);
  let inWs = alreadyInWorkspace;

  setHtml(host, html`
    <div class="card panel" role="region" aria-label="Hasil proses">
      <div class="overline">Hasil</div>
      <h2 class="panel-title">${outputs.length} file siap · ${formatBytes(total)}</h2>
      <div class="mt">
        ${shown.map((o, i) => html`
          <div class="result-item">
            <span class="file-icon type-${fileKind(o.name, mimeOf(o))}" aria-hidden="true">${KIND_LABEL[fileKind(o.name, mimeOf(o))]}</span>
            <div class="grow"><b>${o.name}</b><span>${formatBytes(sizeOf(o))}${o.meta ? ' · ' + o.meta : ''}</span></div>
            <button class="btn btn-ghost btn-sm" type="button" data-dl="${i}">${ico('download', { size: 14 })} Unduh</button>
          </div>`)}
        ${outputs.length > maxRows ? html`<p class="hint mt">+ ${outputs.length - maxRows} file lainnya — sudah termasuk di "Unduh semua".</p>` : ''}
      </div>
      <div class="row mt">
        ${outputs.length > 1 ? html`<button class="btn btn-primary" type="button" data-zip>${ico('zip')} Unduh semua (.zip)</button>` : ''}
        ${supportsFolderAccess() ? html`<button class="btn btn-ghost" type="button" data-dir>${ico('files')} Simpan ke folder…</button>` : ''}
        <button class="btn btn-ghost" type="button" data-ws ${inWs ? 'disabled' : ''}>${ico('import')} ${inWs ? 'Sudah di My Files' : 'Tambah ke My Files'}</button>
      </div>
      <p class="hint mt" data-msg role="status"></p>
    </div>`);

  const msg = host.querySelector('[data-msg]');
  host.onclick = async (e) => {
    const dl = e.target.closest('[data-dl]');
    if (dl) { const o = outputs[+dl.dataset.dl]; downloadBlob(blobOf(o), o.name); return; }

    if (e.target.closest('[data-zip]')) {
      msg.textContent = 'Menyusun ZIP…';
      try {
        const blob = await buildZip(outputs.map((o) => ({ path: folderName ? `${folderName}/${o.name}` : o.name, data: o.bytes })));
        downloadBlob(blob, zipName);
        msg.textContent = `ZIP diunduh (${formatBytes(blob.size)}).`;
      } catch (err) { console.error(err); msg.textContent = ''; toast('Gagal membuat ZIP.', 'err'); }
      return;
    }

    if (e.target.closest('[data-dir]')) {
      try {
        const root = await window.showDirectoryPicker({ mode: 'readwrite', id: 'myfile-out' });
        let dir = root;
        if (folderName) {
          const ada = new Set();
          for await (const [n] of root.entries()) ada.add(n.toLowerCase());
          dir = await root.getDirectoryHandle(namaUnik(folderName, ada), { create: true });
        }
        const ada = new Set();
        for await (const [n] of dir.entries()) ada.add(n.toLowerCase());
        for (const o of outputs) {
          const n = namaUnik(o.name, ada); ada.add(n.toLowerCase());
          await writeToDir(dir, n, blobOf(o));
        }
        msg.textContent = `${outputs.length} file disimpan ke folder "${dir.name}". File yang sudah ada tidak ditimpa.`;
        toast(`${outputs.length} file disimpan ke folder.`);
      } catch (err) {
        if (err?.name !== 'AbortError') { console.error(err); toast('Gagal menyimpan ke folder. Gunakan unduh ZIP.', 'err'); }
      }
      return;
    }

    const ws = e.target.closest('[data-ws]');
    if (ws && !inWs) {
      for (const o of outputs) await addGenerated(o.name, o.bytes, mimeOf(o));
      inWs = true; ws.disabled = true; ws.lastChild.textContent = ' Sudah di My Files';
      toast(`${outputs.length} file ditambahkan ke My Files.`);
    }
  };
}
