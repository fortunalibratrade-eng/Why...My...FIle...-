import { html, setHtml } from '../core/utils.js';
import { ico } from '../components/icons.js';
import { files, pdfs, rename } from '../core/workspace.js';
import { on } from '../core/events.js';
import { rencanaRename, analisisNomor, daftar3, fmt3 } from '../core/filename.js';
import { buildZip, downloadBlob } from '../core/download.js';
import { supportsFolderAccess } from '../core/import.js';
import { terapkanKeFolder } from '../core/fs-rename.js';
import { askConfirm } from '../components/confirm.js';
import { logHistory } from '../core/history.js';
import { toast } from '../components/toast.js';
import { createProgress } from '../components/progress.js';
import { errMsg } from './common.js';

const MAX_CHIPS = 200, MAX_ROWS = 500;

export function mount(root) {
  let showSame = false;
  let report = null; // ringkasan hasil terapan terakhir
  let busy = false;  // tahan render ulang selama menerapkan

  const rencana = () => {
    const list = pdfs();
    const plan = rencanaRename(list.map((f) => f.name), files.filter((f) => f.kind !== 'pdf').map((f) => f.name));
    const byName = new Map(list.map((f) => [f.name, f]));
    return plan.map((p) => ({ ...p, entry: byName.get(p.lama) }));
  };

  function draw() {
    const plan = rencana();
    const a = analisisNomor(plan.map((p) => p.lama));
    const berubah = plan.filter((p) => p.berubah);
    const bisaFolder = supportsFolderAccess() && berubah.some((p) => p.entry.dirHandle);
    const rows = (showSame ? plan : berubah).slice(0, MAX_ROWS);

    setHtml(root, html`
      <section class="card hero">
        <div class="overline">Fitur 01</div>
        <h1>Rapikan nama + <em>cek nomor</em>.</h1>
        <div class="rule"></div>
        <p>Nomor di depan nama dijadikan 3 digit tanpa mengubah nomor aslinya, spasi menjadi “_”, petik dibuang. Lalu dicek nomor mana yang hilang atau ganda. Tidak ada yang berubah sebelum Anda menerapkannya.</p>
      </section>

      ${!plan.length ? html`<div class="card panel"><div class="empty">${ico('rename', { size: 34 })}<h3>Belum ada PDF</h3><p>Tambahkan PDF ke My Files untuk dianalisis.</p><a class="btn btn-primary" href="#/import">${ico('import')} Tambah file</a></div></div>` : html`
      <section class="grid grid-3" style="margin-bottom:22px" aria-label="Ringkasan">
        <div class="card stat-card"><div class="stat-over">Total PDF</div><div class="stat-value">${a.total}</div><div class="stat-sub">${a.unik} nomor unik · ${a.tanpaNomor} tanpa nomor</div></div>
        <div class="card stat-card"><div class="stat-over">Nomor tertinggi</div><div class="stat-value">${a.maks ? fmt3(a.maks) : '—'}</div><div class="stat-sub">${a.maks ? `rentang 001 – ${fmt3(a.maks)}` : 'tidak ada PDF bernomor'}</div></div>
        <div class="card stat-card"><div class="stat-over">Perlu dirapikan</div><div class="stat-value">${berubah.length}</div><div class="stat-sub">dari ${a.total} file</div></div>
      </section>

      <section class="card panel" aria-labelledby="chk-h">
        <h2 id="chk-h">Hasil pemeriksaan nomor</h2>
        <div class="stack mt">
          ${a.maks === null ? html`<div class="notice warn">${ico('alert')}<span>Tidak ada PDF dengan nomor di awal nama file.</span></div>`
            : a.hilang.length ? html`<div><div class="notice err">${ico('alert')}<span><b>${a.hilang.length} nomor hilang</b> dari 001 sampai ${fmt3(a.maks)}.</span></div>
                <div class="chips mt" aria-label="Nomor hilang">${a.hilang.slice(0, MAX_CHIPS).map((n) => html`<span class="chip miss">${fmt3(n)}</span>`)}${a.hilang.length > MAX_CHIPS ? html`<span class="hint">… dan ${a.hilang.length - MAX_CHIPS} lainnya</span>` : ''}</div></div>`
            : html`<div class="notice">${ico('check')}<span><b>Tidak ada nomor hilang</b> dari 001 sampai ${fmt3(a.maks)}.</span></div>`}
          ${a.duplikat.length ? html`<div><div class="notice warn">${ico('alert')}<span><b>${a.duplikat.length} nomor ganda</b> (lebih dari satu file dengan nomor yang sama).</span></div>
                <div class="chips mt" aria-label="Nomor ganda">${a.duplikat.slice(0, MAX_CHIPS).map((n) => html`<span class="chip dup">${fmt3(n)}</span>`)}</div></div>` : ''}
        </div>
        <p class="hint mt">Nomor asli tidak diurutkan ulang dan nomor yang hilang tidak dibuat. Contoh: 018, 019, 021 tetap 018, 019, 021.</p>
      </section>

      <section class="card panel" aria-labelledby="pv-h">
        <h2 id="pv-h">Pratinjau perubahan nama</h2>
        <div class="row" style="margin:14px 0 18px">
          <label class="row" style="gap:8px;cursor:pointer"><input type="checkbox" id="showSame" ${showSame ? 'checked' : ''}> <span class="hint">Tampilkan juga yang sudah rapi</span></label>
        </div>
        ${rows.length ? html`<div class="tbl-wrap"><table class="file-table">
          <thead><tr><th scope="col">No.</th><th scope="col">Nama</th><th scope="col">Status</th></tr></thead>
          <tbody>${rows.map((p) => html`<tr>
            <td class="mono faint">${p.nomor === null ? '—' : fmt3(p.nomor)}</td>
            <td>${p.berubah ? html`<span class="old-name">${p.lama}</span><span class="arrow" aria-label="menjadi">→</span><b class="mono" style="font-weight:500">${p.baru}</b>` : html`<span>${p.lama}</span>`}</td>
            <td>${p.berubah ? html`<span class="badge badge-ok"><span class="dot"></span>Diubah</span>` : html`<span class="badge badge-mute">Sudah rapi</span>`}</td></tr>`)}</tbody></table></div>
          ${(showSame ? plan : berubah).length > MAX_ROWS ? html`<p class="hint mt">Menampilkan ${MAX_ROWS} baris pertama; semua perubahan tetap diterapkan.</p>` : ''}`
        : html`<div class="notice">${ico('check')}<span><b>Semua nama sudah rapi.</b> Tidak ada yang perlu diubah.</span></div>`}

        <div id="prog" style="margin-top:18px"></div>
        <div class="row mt">
          <button class="btn btn-primary" type="button" id="applyWs" ${berubah.length ? '' : 'disabled'}>${ico('check')} Terapkan di My Files</button>
          ${supportsFolderAccess() ? html`<button class="btn btn-ghost" type="button" id="applyDir" ${bisaFolder ? '' : 'disabled'} title="${bisaFolder ? '' : 'Tersedia untuk file yang diimpor lewat Pilih folder (Chrome/Edge).'}">${ico('files')} Terapkan ke folder asli</button>` : ''}
          <button class="btn btn-ghost" type="button" id="zip">${ico('zip')} Unduh ZIP (nama rapi)</button>
        </div>
        <p class="hint mt">${supportsFolderAccess() ? '“Terapkan ke folder asli” menulis ulang file dengan nama baru lalu menghapus yang lama (file lain tidak disentuh); hanya untuk file dari “Pilih folder”. ' : 'Browser ini tidak bisa mengganti nama langsung di folder asli; gunakan ZIP. '}“Terapkan di My Files” hanya mengubah nama di aplikasi.</p>
        ${report ? html`<div class="notice ${report.gagal.length ? 'warn' : ''} mt" role="status">${ico(report.gagal.length ? 'alert' : 'check')}<span>${report.teks}${report.gagal.length ? html`<ul style="margin:8px 0 0 18px">${report.gagal.slice(0, 8).map((g) => html`<li><b>${g.nama}</b>: ${g.alasan}</li>`)}</ul>` : ''}</span></div>` : ''}
      </section>`}`);

    if (!plan.length) return;
    const prog = createProgress(root.querySelector('#prog'));

    root.querySelector('#showSame').addEventListener('change', (e) => { showSame = e.target.checked; draw(); });

    root.querySelector('#applyWs').addEventListener('click', async () => {
      if (!(await askConfirm({ title: `Ganti ${berubah.length} nama?`, body: 'Nama file diubah di My Files. File asli di perangkat Anda tidak berubah.', okText: 'Terapkan' }))) return;
      busy = true;
      berubah.forEach((p) => rename(p.entry.id, p.baru));
      busy = false;
      report = { gagal: [], teks: `${berubah.length} nama diubah di My Files.` };
      logHistory({ op: 'Rapikan nama', count: berubah.length, status: a.hilang.length || a.duplikat.length ? 'warn' : 'ok', note: a.hilang.length ? `${a.hilang.length} nomor hilang` : '' });
      toast(`${berubah.length} nama diubah.`);
      draw();
    });

    root.querySelector('#applyDir')?.addEventListener('click', async () => {
      const target = berubah.filter((p) => p.entry.dirHandle);
      if (!(await askConfirm({ title: `Ganti nama ${target.length} file di folder asli?`, body: 'Setiap file ditulis ulang dengan nama baru, diverifikasi ukurannya, baru file lama dihapus. File yang bentrok nama dilewati. Browser akan meminta izin tulis.', okText: 'Ganti nama di folder', danger: true }))) return;
      busy = true;
      try {
        const r = await terapkanKeFolder(target.map((p) => ({ entry: p.entry, baru: p.baru })), (f, l) => prog.set(f, l));
        report = { gagal: r.gagal, teks: `${r.ok} file diganti namanya di folder asli${r.gagal.length ? `, ${r.gagal.length} dilewati.` : '.'}` };
        logHistory({ op: 'Rapikan nama (folder asli)', count: r.ok, status: r.gagal.length ? 'warn' : 'ok' });
        toast(report.teks, r.gagal.length ? 'warn' : 'ok');
      } catch (e) { toast(errMsg(e), 'err'); }
      busy = false;
      prog.hide(); draw();
    });

    root.querySelector('#zip').addEventListener('click', async () => {
      try {
        const blob = await buildZip(plan.map((p) => ({ path: p.baru, data: p.entry.file })), (pc) => prog.set(pc / 100, 'Menyusun ZIP…'));
        downloadBlob(blob, 'pdf_rapi.zip');
        logHistory({ op: 'Rapikan nama (ZIP)', count: plan.length, status: a.hilang.length ? 'warn' : 'ok' });
        toast('ZIP berisi nama rapi diunduh.');
      } catch (e) { toast(errMsg(e), 'err'); }
      prog.hide();
    });
  }

  draw();
  return on('files', () => { if (!busy) draw(); });
}
