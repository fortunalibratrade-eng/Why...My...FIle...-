import { html, setHtml, formatBytes, formatDateTime, KIND_LABEL } from '../core/utils.js';
import { ico } from '../components/icons.js';
import * as ws from '../core/workspace.js';
import { on } from '../core/events.js';
import { urutkanByNomor } from '../core/filename.js';
import { downloadBlob } from '../core/download.js';
import { confirmDialog } from '../components/confirm.js';
import { toast } from '../components/toast.js';

const SORTS = {
  nomor: (a) => urutkanByNomor(a, (f) => f.name),
  nama: (a) => [...a].sort((x, y) => x.name.localeCompare(y.name, 'id', { numeric: true })),
  ukuran: (a) => [...a].sort((x, y) => y.size - x.size),
  terbaru: (a) => [...a].sort((x, y) => y.added - x.added),
};
const FILTERS = { semua: () => true, pdf: (f) => f.kind === 'pdf', img: (f) => f.kind === 'img', lain: (f) => f.kind !== 'pdf' && f.kind !== 'img' };
const FLABEL = { semua: 'Semua', pdf: 'PDF', img: 'Gambar', lain: 'Lainnya' };

export function mount(root, { navigate }) {
  let sort = 'nomor', filter = 'semua';

  function view() {
    const q = ws.query.trim().toLowerCase();
    return SORTS[sort](ws.files.filter(FILTERS[filter])).filter((f) => !q || f.name.toLowerCase().includes(q));
  }

  function draw() {
    const rows = view();
    const sel = ws.selection;
    const selPdf = [...sel].map(ws.get).filter((f) => f?.kind === 'pdf').length;
    const allOn = rows.length > 0 && rows.every((f) => sel.has(f.id));
    const someOn = rows.some((f) => sel.has(f.id));

    setHtml(root, html`
      <section class="card hero">
        <div class="overline">Workspace</div>
        <h1><em>My Files</em> Anda.</h1>
        <div class="rule"></div>
        <p>Daftar file yang sedang dikelola. Menghapus file di sini hanya mengeluarkannya dari My Files; file di perangkat Anda tidak tersentuh.</p>
      </section>

      <section class="card panel" style="padding:24px 28px">
        <div class="row" style="margin-bottom:18px">
          <div class="seg" role="group" aria-label="Filter tipe">
            ${Object.keys(FILTERS).map((k) => html`<button type="button" data-f="${k}" aria-pressed="${filter === k}">${FLABEL[k]}</button>`)}
          </div>
          <span class="spacer"></span>
          <label class="sr-only" for="sortSel">Urutkan</label>
          <select class="input" id="sortSel" style="width:auto">
            <option value="nomor" ${sort === 'nomor' ? 'selected' : ''}>Urut nomor</option>
            <option value="nama" ${sort === 'nama' ? 'selected' : ''}>Urut nama</option>
            <option value="ukuran" ${sort === 'ukuran' ? 'selected' : ''}>Terbesar dulu</option>
            <option value="terbaru" ${sort === 'terbaru' ? 'selected' : ''}>Terbaru dulu</option>
          </select>
          <a class="btn btn-primary btn-sm" href="#/import">${ico('import', { size: 14 })} Tambah file</a>
        </div>

        ${sel.size ? html`
          <div class="row" style="margin-bottom:16px" role="status">
            <span class="badge badge-ok"><span class="dot"></span>${sel.size} dipilih</span>
            ${selPdf >= 2 ? html`<a class="btn btn-ghost btn-sm" href="#/tools/merge">Gabungkan</a>` : ''}
            ${selPdf >= 1 ? html`<a class="btn btn-ghost btn-sm" href="#/tools/compress">Kompres</a>` : ''}
            ${selPdf === 1 ? html`<a class="btn btn-ghost btn-sm" href="#/tools/split">Pisahkan</a>` : ''}
            <button class="btn btn-danger btn-sm" type="button" id="delSel">${ico('trash', { size: 14 })} Keluarkan dari My Files</button>
          </div>` : ''}

        ${rows.length ? html`
          <div class="tbl-wrap">
            <table class="file-table">
              <thead><tr>
                <th class="chk"><input type="checkbox" id="chkAll" aria-label="Pilih semua yang tampil" ${allOn ? 'checked' : ''}></th>
                <th scope="col">Nama</th><th scope="col">Tipe</th><th scope="col" class="num">Ukuran</th><th scope="col">Diubah</th><th scope="col"><span class="sr-only">Aksi</span></th>
              </tr></thead>
              <tbody>
                ${rows.map((f) => html`<tr>
                  <td class="chk"><input type="checkbox" data-id="${f.id}" aria-label="Pilih ${f.name}" ${sel.has(f.id) ? 'checked' : ''}></td>
                  <td><div class="fname-cell"><span class="file-icon type-${f.kind}" aria-hidden="true">${KIND_LABEL[f.kind]}</span><span class="name">${f.name}</span></div></td>
                  <td><span class="mono faint">${KIND_LABEL[f.kind]}</span></td>
                  <td class="mono num">${formatBytes(f.size)}</td>
                  <td class="mono faint">${formatDateTime(f.lastModified)}</td>
                  <td><div class="row" style="flex-wrap:nowrap;justify-content:flex-end;gap:4px">
                    <button class="icon-btn" style="width:32px;height:32px" type="button" data-dl="${f.id}" aria-label="Unduh ${f.name}">${ico('download', { size: 15 })}</button>
                    <button class="icon-btn" style="width:32px;height:32px" type="button" data-rm="${f.id}" aria-label="Keluarkan ${f.name} dari My Files">${ico('trash', { size: 15 })}</button>
                  </div></td></tr>`)}
              </tbody>
            </table>
          </div>
          <div class="row mt"><span class="hint">${rows.length} dari ${ws.files.length} file tampil</span><span class="spacer"></span><button class="btn btn-danger btn-sm" type="button" id="clearAll">Kosongkan My Files</button></div>`
        : html`<div class="empty">${ico('files', { size: 34 })}<h3>${ws.files.length ? 'Tidak ada yang cocok' : 'My Files masih kosong'}</h3><p>${ws.files.length ? 'Ubah filter atau kata pencarian.' : 'Tambahkan file dari perangkat Anda untuk mulai memproses.'}</p>${ws.files.length ? '' : html`<a class="btn btn-primary" href="#/import">${ico('import')} Tambah file</a>`}</div>`}
      </section>`);

    const all = root.querySelector('#chkAll');
    if (all) all.indeterminate = !allOn && someOn;
  }

  root.addEventListener('click', async (e) => {
    const f = e.target.closest('[data-f]');
    if (f) { filter = f.dataset.f; draw(); return; }
    const dl = e.target.closest('[data-dl]');
    if (dl) { const en = ws.get(dl.dataset.dl); if (en) downloadBlob(en.file, en.name); return; }
    const rm = e.target.closest('[data-rm]');
    if (rm) { ws.remove([rm.dataset.rm]); return; }
    if (e.target.closest('#delSel')) { ws.remove([...ws.selection]); toast('File dikeluarkan dari My Files.'); return; }
    if (e.target.closest('#clearAll')) {
      if (await confirmDialog({ title: 'Kosongkan My Files?', body: 'Semua file dikeluarkan dari My Files. File asli di perangkat Anda tidak dihapus.', okText: 'Kosongkan', danger: true })) ws.clear();
    }
  });
  root.addEventListener('change', (e) => {
    if (e.target.id === 'sortSel') { sort = e.target.value; draw(); return; }
    if (e.target.id === 'chkAll') {
      const rows = view();
      e.target.checked ? rows.forEach((r) => ws.selection.add(r.id)) : rows.forEach((r) => ws.selection.delete(r.id));
      draw(); return;
    }
    const c = e.target.closest('[data-id]');
    if (c) { ws.toggleSelect(c.dataset.id, c.checked); draw(); }
  });

  draw();
  const offs = [on('files', draw), on('query', draw)];
  return () => offs.forEach((o) => o());
}
