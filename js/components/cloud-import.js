/**
 * Alur utama MyFile: tempel link folder awan → daftar isi → unduh ZIP / ambil ke My Files.
 * Saat ini yang bisa dibaca langsung: Google Drive. Penyedia lain → panduan jujur.
 */
import { html, setHtml, formatBytes, fileKind, KIND_LABEL } from '../core/utils.js';
import { ico } from './icons.js';
import { createProgress } from './progress.js';
import { toast } from './toast.js';
import { parseLink, providerGuide, createDrive, DriveError } from '../core/drive.js';
import { getGoogleConfig } from '../core/google-config.js';
import { currentToken, signIn, signOut } from '../core/google-auth.js';
import { buildZip, downloadBlob } from '../core/download.js';
import { addFiles } from '../core/workspace.js';
import { logHistory } from '../core/history.js';
import { splitExt } from '../core/filename.js';

const BIG_ZIP = 500 * 1024 * 1024;
const MAX_ROWS = 400;

/** Jalur ZIP unik (tanpa membedakan huruf besar/kecil). */
export function jalurUnik(paths) {
  const seen = new Set();
  return paths.map((p) => {
    let out = p, n = 2;
    while (seen.has(out.toLowerCase())) {
      const i = p.lastIndexOf('/');
      const dir = p.slice(0, i + 1), base = p.slice(i + 1);
      const { stem, ext } = splitExt(base);
      out = `${dir}${stem}_${n++}${ext}`;
    }
    seen.add(out.toLowerCase());
    return out;
  });
}

export function mountCloudImport(host, { navigate } = {}) {
  let scan = null;                 // hasil pemindaian
  let rows = [];                   // item + kind
  const chosen = new Set();        // indeks terpilih
  let filter = 'semua';
  let showAll = false;
  let busy = false;
  let ac = null;
  let drive = null;
  let destroyed = false;

  setHtml(host, html`
    <form class="input-row" id="cForm" novalidate>
      <label class="input-field">${ico('cloud')}<span class="sr-only">Link folder atau file</span>
        <input id="cLink" type="url" inputmode="url" autocomplete="off" spellcheck="false" placeholder="Tempel link folder Google Drive di sini…" aria-label="Link folder atau file awan"></label>
      <button class="btn btn-primary" type="submit" id="cGo">${ico('search')} Analisis</button>
    </form>
    <div class="cloud-status" id="cStat" role="status" aria-live="polite"></div>
    <div id="cSetup"></div>
    <div id="cProg" style="margin-top:14px"></div>
    <div id="cRes"></div>`);

  const $ = (s) => host.querySelector(s);
  const prog = createProgress($('#cProg'));
  const status = (t, cls = '') => { $('#cStat').className = 'cloud-status ' + cls; $('#cStat').textContent = t; };

  function setup() {
    const g = getGoogleConfig();
    const signed = !!currentToken();
    if (g.apiKey || signed) {
      setHtml($('#cSetup'), g.clientId ? html`<p class="hint">${signed ? 'Masuk dengan Google aktif (folder pribadi bisa dibaca). ' : 'Folder pribadi? '}<button class="btn btn-ghost btn-sm" type="button" id="cAuth">${signed ? 'Keluar' : 'Masuk dengan Google'}</button></p>` : '');
      return;
    }
    setHtml($('#cSetup'), html`<div class="notice warn mt">${ico('alert')}<span><b>Kunci Google belum diisi.</b> Agar MyFile bisa membaca folder Drive, pemilik situs perlu membuat API key Google (gratis, sekali saja). <a href="#/settings" style="color:var(--gold-bright);text-decoration:underline">Buka Pengaturan → Google Drive</a> untuk panduan langkah demi langkah. Sementara itu, Anda bisa mengunduh folder dari Drive sebagai ZIP dan menjatuhkannya ke area impor file.</span></div>`);
  }
  setup();

  host.addEventListener('click', async (e) => {
    if (e.target.closest('#cAuth')) {
      if (currentToken()) { signOut(); setup(); return; }
      try { await signIn(getGoogleConfig().clientId); toast('Berhasil masuk dengan Google.'); setup(); }
      catch (err) { toast(err.message, 'err'); }
    }
  });

  $('#cForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (busy) return;
    const text = $('#cLink').value.trim();
    scan = null; chosen.clear(); setHtml($('#cRes'), '');
    if (!text) { status('Tempel link folder terlebih dahulu.', 'st-err'); return; }
    const p = parseLink(text);
    if (!p) { status('Itu bukan link yang dikenali. Tempel link folder/file Google Drive, contoh: https://drive.google.com/drive/folders/…', 'st-err'); return; }
    if (p.provider !== 'gdrive') { status(''); setHtml($('#cRes'), html`<div class="notice warn">${ico('info')}<span>${providerGuide(p.provider, p.label)}</span></div>`); return; }
    const g = getGoogleConfig();
    if (!g.apiKey && !currentToken()) { status('Kunci Google belum diisi (lihat panduan di atas).', 'st-err'); return; }

    drive = createDrive({ apiKey: g.apiKey, getToken: currentToken });
    busy = true; ac = new AbortController(); $('#cGo').disabled = true;
    status('Membaca isi folder…', 'st-run');
    try {
      scan = await drive.scan(p.id, {
        resourceKey: p.resourceKey, hint: p.hint, signal: ac.signal,
        onProgress: (x) => status(`Membaca isi folder… ${x.files ?? 0} file ditemukan`, 'st-run'),
      });
      rows = scan.items.map((it) => ({ ...it, kind: fileKind(it.name, it.mime) }));
      rows.forEach((r, i) => { if (!r.skip) chosen.add(i); });
      showAll = false; filter = 'semua';
      status('');
      drawResult();
    } catch (err) {
      status(err instanceof DriveError ? err.message : 'Gagal membaca folder. Coba lagi.', 'st-err');
      if (err?.detail) { const d = document.createElement('div'); d.className = 'cloud-path'; d.textContent = 'Detail teknis dari Google: ' + err.detail; $('#cStat').appendChild(d); }
      if (!(err instanceof DriveError)) console.error(err);
    }
    busy = false; ac = null; $('#cGo').disabled = false;
  });

  const FIL = { semua: () => true, pdf: (r) => r.kind === 'pdf', img: (r) => r.kind === 'img', lain: (r) => r.kind !== 'pdf' && r.kind !== 'img' };
  const FLAB = { semua: 'Semua', pdf: 'PDF', img: 'Gambar', lain: 'Lainnya' };

  const selected = () => [...chosen].sort((a, b) => a - b).map((i) => rows[i]).filter((r) => r && !r.skip);
  const unknownSize = (list) => list.filter((r) => r.native).length;

  function drawResult(state = new Map()) {
    const ok = rows.filter((r) => !r.skip);
    const skipped = rows.length - ok.length;
    const total = ok.reduce((n, r) => n + (r.size || 0), 0);
    const kinds = {};
    ok.forEach((r) => { kinds[KIND_LABEL[r.kind]] = (kinds[KIND_LABEL[r.kind]] || 0) + 1; });
    const visible = rows.map((r, i) => [r, i]).filter(([r]) => FIL[filter](r));
    const shown = showAll ? visible : visible.slice(0, MAX_ROWS);
    const sel = selected();
    const selSize = sel.reduce((n, r) => n + (r.size || 0), 0);
    const allOn = visible.filter(([r]) => !r.skip).every(([, i]) => chosen.has(i)) && visible.some(([r]) => !r.skip);

    setHtml($('#cRes'), html`
      <div class="cloud-result">
        <div class="overline">Folder ditemukan</div>
        <h3>${scan.name}</h3>
        <div class="grid grid-3 mt">
          <div class="card stat-card"><div class="stat-over">File</div><div class="stat-value">${ok.length}</div><div class="stat-sub">${Object.entries(kinds).map(([k, n]) => `${n} ${k}`).join(' · ') || '—'}</div></div>
          <div class="card stat-card"><div class="stat-over">Total ukuran</div><div class="stat-value">${formatBytes(total)}</div><div class="stat-sub">${unknownSize(ok) ? `${unknownSize(ok)} dokumen Google (ukuran dihitung saat diekspor)` : 'dari metadata Drive'}</div></div>
          <div class="card stat-card"><div class="stat-over">Subfolder</div><div class="stat-value">${scan.folders}</div><div class="stat-sub">${skipped ? `${skipped} dilewati` : 'struktur dipertahankan di ZIP'}</div></div>
        </div>
        ${scan.truncated ? html`<div class="notice warn mt">${ico('alert')}<span>Folder sangat besar; hanya sebagian yang dibaca (batas 5.000 file atau 12 tingkat). Pecah menjadi beberapa link jika perlu.</span></div>` : ''}

        <div class="row mt" style="justify-content:space-between">
          <div class="filter-chips" role="group" aria-label="Filter jenis">${Object.keys(FLAB).map((k) => html`<button type="button" data-f="${k}" aria-pressed="${filter === k ? 'true' : 'false'}" ${filter === k ? html`style="border-color:var(--border-gold);color:var(--gold-bright)"` : ''}>${FLAB[k]}</button>`)}</div>
          <span class="hint" aria-live="polite">${sel.length} dipilih · ${formatBytes(selSize)}${unknownSize(sel) ? ' + dokumen Google' : ''}</span>
        </div>

        <div class="tbl-wrap mt"><table class="file-table">
          <thead><tr>
            <th class="chk"><input type="checkbox" id="cAll" aria-label="Pilih semua yang tampil" ${allOn ? 'checked' : ''}></th>
            <th>Nama &amp; lokasi</th><th>Jenis</th><th class="num">Ukuran</th><th>Status</th></tr></thead>
          <tbody>${shown.map(([r, i]) => html`
            <tr>
              <td class="chk"><input type="checkbox" data-i="${i}" aria-label="Pilih ${r.name}" ${chosen.has(i) ? 'checked' : ''} ${r.skip ? 'disabled' : ''}></td>
              <td><b style="overflow-wrap:anywhere">${r.name}</b>${r.path !== r.name ? html`<span class="cloud-path">${r.path.slice(0, r.path.length - r.name.length) || '/'}</span>` : ''}</td>
              <td><span class="badge">${KIND_LABEL[r.kind]}${r.native ? ' · Google' : ''}</span></td>
              <td class="num mono">${r.skip ? '—' : r.native ? '≈ PDF' : formatBytes(r.size || 0)}</td>
              <td class="row-state ${r.skip ? 'st-skip' : state.get(i)?.cls || ''}">${r.skip ? r.reason : state.get(i)?.text || ''}</td>
            </tr>`)}</tbody></table></div>
        ${visible.length > shown.length ? html`<p class="hint mt">Menampilkan ${shown.length} dari ${visible.length}. <button class="btn btn-ghost btn-sm" type="button" id="cMore">Tampilkan semua</button> (semua tetap ikut diproses sesuai pilihan.)</p>` : ''}

        ${total > BIG_ZIP ? html`<div class="notice warn mt">${ico('alert')}<span>Total lebih dari ${formatBytes(BIG_ZIP)}. ZIP disusun di memori browser — di perangkat dengan RAM kecil bisa gagal. Pilih sebagian file, atau gunakan komputer.</span></div>` : ''}

        <div class="row mt">
          <button class="btn btn-primary" type="button" id="cZip" ${sel.length && !busy ? '' : 'disabled'}>${ico('zip')} Unduh ZIP (${sel.length})</button>
          <button class="btn btn-ghost" type="button" id="cWs" ${sel.length && !busy ? '' : 'disabled'}>${ico('import')} Ambil ke My Files</button>
          <button class="btn btn-ghost" type="button" id="cStop" ${busy ? '' : 'hidden'}>Batal</button>
        </div>
        <p class="hint mt">File diunduh langsung dari Google ke browser Anda; tidak lewat server MyFile. “Ambil ke My Files” meratakan folder (nama bentrok diberi akhiran _2); ZIP mempertahankan struktur folder.</p>
      </div>`);
  }

  const res = $('#cRes');
  res.addEventListener('click', (e) => {
    const f = e.target.closest('[data-f]');
    if (f) { filter = f.dataset.f; drawResult(); return; }
    if (e.target.closest('#cMore')) { showAll = true; drawResult(); return; }
    if (e.target.closest('#cStop')) { ac?.abort(); return; }
    if (e.target.closest('#cZip')) run('zip');
    if (e.target.closest('#cWs')) run('ws');
  });
  res.addEventListener('change', (e) => {
    if (e.target.id === 'cAll') {
      const idx = rows.map((r, i) => [r, i]).filter(([r]) => FIL[filter](r) && !r.skip).map(([, i]) => i);
      idx.forEach((i) => (e.target.checked ? chosen.add(i) : chosen.delete(i)));
      drawResult(); return;
    }
    const i = e.target.dataset?.i;
    if (i !== undefined) { e.target.checked ? chosen.add(+i) : chosen.delete(+i); drawResult(); }
  });

  async function run(mode) {
    if (busy) return;
    const items = selected();
    if (!items.length) return;
    busy = true; ac = new AbortController();
    const state = new Map();
    const idxOf = new Map(rows.map((r, i) => [r, i]));
    let doneBytes = 0, done = 0;
    drawResult(state);
    prog.set(0, 'Mengunduh…');
    try {
      const out = await drive.downloadMany(items, {
        signal: ac.signal,
        onBytes: (n) => { doneBytes += n; },
        onItem: (it, ev, _i, msg) => {
          const k = idxOf.get(rows.find((r) => r.id === it.id && r.path === it.path));
          if (ev === 'start') state.set(k, { text: 'mengunduh…', cls: 'st-run' });
          if (ev === 'ok') { done++; state.set(k, { text: 'selesai', cls: 'st-ok' }); }
          if (ev === 'error') { done++; state.set(k, { text: msg, cls: 'st-err' }); }
          prog.set(done / items.length * 0.9, `${done}/${items.length} file · ${formatBytes(doneBytes)}`);
        },
      });
      const okList = out.filter((o) => o.blob);
      const failed = out.length - okList.length;
      if (!okList.length) throw new DriveError('http', 'Tidak ada file yang berhasil diunduh. Lihat kolom Status.');

      if (mode === 'zip') {
        const paths = jalurUnik(okList.map((o) => o.item.path));
        prog.set(0.9, 'Menyusun ZIP…');
        const blob = await buildZip(okList.map((o, i) => ({ path: paths[i], data: o.blob })), (pc) => prog.set(0.9 + pc / 1000, 'Menyusun ZIP…'));
        const zname = `${(scan.name || 'folder').replace(/[^\w.\- ]+/g, '_').slice(0, 60)}.zip`;
        downloadBlob(blob, zname);
        toast(`ZIP siap: ${okList.length} file · ${formatBytes(blob.size)}${failed ? ` · ${failed} gagal` : ''}`, failed ? 'warn' : 'ok');
        logHistory({ op: 'Unduh folder awan → ZIP', count: okList.length, status: failed ? 'warn' : 'ok' });
      } else {
        const r = await addFiles(okList.map((o) => ({ file: new File([o.blob], o.item.name, { type: o.item.mime || o.blob.type, lastModified: Date.parse(o.item.modified) || Date.now() }) })));
        toast(`${r.added} file masuk My Files${r.skipped ? ` · ${r.skipped} duplikat dilewati` : ''}${failed ? ` · ${failed} gagal` : ''}`, failed ? 'warn' : 'ok');
        logHistory({ op: 'Impor folder awan', count: r.added, status: failed ? 'warn' : 'ok' });
        if (r.added && !failed && navigate) { prog.hide(); busy = false; navigate('/files'); return; }
      }
    } catch (err) {
      if (ac?.signal.aborted) toast('Dibatalkan.', 'warn');
      else { toast(err instanceof DriveError ? err.message : 'Gagal mengunduh. Coba lagi.', 'err'); if (!(err instanceof DriveError)) console.error(err); }
    }
    prog.hide(); busy = false; ac = null;
    if (!destroyed) drawResult(state);
  }

  return () => { destroyed = true; ac?.abort(); };
}
