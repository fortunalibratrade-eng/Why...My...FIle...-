/**
 * Kerangka halaman fitur: pilih file dari My Files (atau tambah langsung) → opsi → jalankan → hasil.
 * Setiap fitur hanya perlu menyediakan `options`, `read`, dan `run`.
 */
import { html, raw, setHtml, formatBytes, KIND_LABEL } from '../core/utils.js';
import { sfx } from '../core/sfx.js';
import { ico } from '../components/icons.js';
import { mountDropzone } from '../components/dropzone.js';
import { ingest } from '../components/ingest.js';
import { renderResults } from '../components/results.js';
import { createProgress } from '../components/progress.js';
import { askConfirm } from '../components/confirm.js';
import { toast } from '../components/toast.js';
import { files, buffer, addGenerated, selection } from '../core/workspace.js';
import { splitExt, namaUnik } from '../core/filename.js';
import { jumlahHalaman } from '../core/pdf-ops.js';
import { on } from '../core/events.js';
import { logHistory } from '../core/history.js';
import { sizeWarning, errMsg } from './common.js';
import { mountPreview } from '../components/preview.js';

const KINDS = { pdf: ['pdf'], img: ['img'] };
const extOf = (n) => (/\.([a-z0-9]+)$/i.exec(n)?.[1] || '').toLowerCase();

/** Nama hasil konversi: "<nama><ext>", unik terhadap My Files dan nama lain yang sedang dibuat. */
export function namaBaru(nama, ext, dipakai = new Set(), tambah = '') {
  const { stem } = splitExt(nama);
  const ada = new Set([...files.map((f) => f.name), ...dipakai].map((x) => x.toLowerCase()));
  const n = namaUnik(`${stem}${tambah}${ext}`, ada);
  dipakai.add(n);
  return n;
}

/** Nama hasil: "<nama>_<sufiks><ext>", unik terhadap My Files dan nama lain yang sedang dibuat. */
export function namaHasil(nama, sufiks, ext = '.pdf', dipakai = new Set()) {
  const { stem } = splitExt(nama);
  const ada = new Set([...files.map((f) => f.name), ...dipakai].map((x) => x.toLowerCase()));
  const n = namaUnik(`${stem}_${sufiks}${ext}`, ada);
  dipakai.add(n);
  return n;
}

export function mountTool(root, spec) {
  const kinds = KINDS[spec.accept] || ['pdf'];
  const multi = !!spec.multi;
  const pickTitleDefault = spec.exts ? 'Pilih file' : null;
  let order = [];                 // id urut
  const checked = new Set();
  let pages = null;
  let busy = false;
  let known = new Set();

  const hasPv = spec.preview !== false || !!spec.sideHtml;
  root.classList.toggle('no-pv', !hasPv);
  setHtml(root, html`
    <section class="card hero pl-a">
      <div class="overline">${spec.overline || 'Fitur'}</div>
      <h1>${spec.title[0]}<em>${spec.title[1] || ''}</em>${spec.title[2] || ''}</h1>
      <div class="rule"></div>
      <p>${spec.intro}</p>
    </section>
    <section class="card panel pl-b" aria-labelledby="k1">
      <div class="step-head"><span class="step-num">LANGKAH 01</span></div>
      <h2 id="k1">${spec.pickTitle || pickTitleDefault || (multi ? `Pilih ${spec.accept === 'img' ? 'gambar' : 'PDF'}` : 'Pilih PDF')}</h2>
      <div class="mt" id="kPick"></div>
      <div id="kAdd" class="mt"></div>
    </section>
    <section class="card panel pl-c" aria-labelledby="k2">
      <div class="step-head"><span class="step-num">LANGKAH 02</span></div>
      <h2 id="k2">${spec.optTitle || 'Pengaturan & jalankan'}</h2>
      <div id="kOpts" class="mt"></div>
      ${spec.addToWs === false ? '' : html`<label class="row mt" style="gap:8px;cursor:pointer"><input type="checkbox" id="kWs" ${spec.wsDefault === false ? '' : 'checked'}> <span>Tambahkan hasil ke My Files</span></label>`}
      <div id="kWarn" class="mt"></div>
      <div id="kProg" style="margin-top:18px"></div>
      <div class="row mt"><button class="btn btn-primary" type="button" id="kRun">${ico(spec.icon || 'check')} ${spec.runLabel || 'Jalankan'}</button><button class="btn btn-ghost" type="button" id="kCancel" hidden>Batal</button>${spec.onReset ? html`<button class="btn btn-ghost" type="button" id="kNew" hidden>＋ Buat baru</button>` : ''}<span class="hint" id="kSum" aria-live="polite"></span></div>
      <p class="hint mt" id="kErr" role="alert"></p>
    </section>
    ${hasPv ? html`<section class="card panel pl-d" aria-labelledby="k3">
      <div class="step-head"><span class="step-num">PRATINJAU</span></div>
      <h2 id="k3">Hasil / Pratinjau</h2>
      ${spec.sideHtml ? raw(spec.sideHtml) : html`<div id="kPv" class="mt"></div>`}
    </section>` : ''}
    <section class="card panel pl-e" aria-labelledby="k4">
      <div class="step-head"><span class="step-num">HASIL AKHIR</span></div>
      <h2 id="k4">Hasil akhir</h2>
      <p class="hint pl-ehint">File hasil dan tombol unduh muncul di sini setelah proses selesai.</p>
      <div id="kOut" class="mt"></div>
    </section>`);

  const $ = (s) => root.querySelector(s);
  const prog = createProgress($('#kProg'));
  const byId = (id) => files.find((f) => f.id === id);
  const exts = spec.exts ? new Set(spec.exts) : null;
  const cands = () => files.filter((f) => (exts ? exts.has(extOf(f.name)) : kinds.includes(f.kind)));
  const items = () => order.filter((id) => checked.has(id)).map(byId).filter(Boolean);

  if (spec.options) setHtml($('#kOpts'), spec.options());
  spec.afterOptions?.(root);

  // ---- pratinjau: jalankan operasi yang sama pada file pertama, tanpa menyimpan
  let skipPv = false;
  const pv = spec.preview === false ? null : mountPreview($('#kPv'), {
    getJob() {
      const sel = items();
      if (!sel.length || sel.length < (spec.min || 1)) return null;
      let opts;
      try { opts = spec.read ? spec.read(root, { items: sel, pages }) : {}; spec.validate?.(opts, sel, pages); }
      catch (e) { return { error: e.message }; }
      const target = spec.perItem || !multi ? [sel[0]] : sel;
      return {
        input: sel[0],
        manual: !!spec.previewManual || target.length > 3,
        run: (signal) => spec.run({ items: target, item: target[0], opts, pages, signal, buf: (f) => buffer(f), used: new Set(), onProgress() {}, preview: true }),
      };
    },
  });
  if (pv) for (const ev of ['input', 'change']) $('#kOpts').addEventListener(ev, () => { if (!busy) pv.invalidate(); });

  function sync() {
    const list = cands();
    const ids = new Set(list.map((f) => f.id));
    order = order.filter((id) => ids.has(id));
    for (const id of [...checked]) if (!ids.has(id)) checked.delete(id);
    const baru = list.filter((f) => !known.has(f.id));
    baru.forEach((f) => { order.push(f.id); });
    // pilih otomatis: berkas baru yang ditambahkan; saat pertama kali, yang dipilih di My Files (atau satu-satunya)
    const first = known.size === 0;
    let pre = baru;
    if (first) pre = selection.size ? baru.filter((f) => selection.has(f.id)) : (baru.length === 1 ? baru : []);
    if (multi) pre.forEach((f) => checked.add(f.id));
    else if (pre.length) { checked.clear(); checked.add(pre[pre.length - 1].id); }
    known = new Set(list.map((f) => f.id));
  }

  async function updateInfo() {
    const sel = items();
    pages = null;
    const tot = sel.reduce((n, f) => n + f.size, 0);
    $('#kSum').textContent = sel.length ? `${sel.length} file · ${formatBytes(tot)}` : 'Belum ada file dipilih';
    $('#kRun').disabled = busy || sel.length < (spec.min || 1);
    const w = sizeWarning(sel);
    setHtml($('#kWarn'), w ? html`<div class="notice warn">${ico('alert')}<span>${w}</span></div>` : '');
    if (spec.needPages && !multi && sel.length === 1) {
      const id = sel[0].id;
      try { const n = await jumlahHalaman(await buffer(sel[0]), sel[0].name); if (items()[0]?.id === id) { pages = n; $('#kSum').textContent += ` · ${n} halaman`; spec.onPages?.(n, root); } }
      catch (e) { $('#kSum').textContent = e.message; }
    }
    spec.onSelect?.(sel, root);
    if (!busy && !skipPv) pv?.invalidate();
    skipPv = false;
  }

  function drawPick() {
    const list = order.map(byId).filter(Boolean);
    setHtml($('#kPick'), list.length ? html`
      ${multi ? html`<div class="row"><button class="btn btn-ghost btn-sm" type="button" data-all="1">Pilih semua</button><button class="btn btn-ghost btn-sm" type="button" data-all="0">Kosongkan</button><span class="hint" aria-live="polite">${items().length} dari ${list.length} dipilih${spec.accept === 'img' || multi ? ' · urutan = urutan hasil' : ''}</span></div>` : ''}
      <div class="pick-list scroll-list ${multi ? 'mt' : ''}" role="${multi ? 'group' : 'radiogroup'}" aria-label="Daftar file">
        ${list.map((f, i) => html`
          <div class="pick-row">
            <input type="${multi ? 'checkbox' : 'radio'}" name="kpick" id="kp-${f.id}" data-id="${f.id}" ${checked.has(f.id) ? 'checked' : ''}>
            <label class="name" for="kp-${f.id}">${f.name}</label>
            <span class="size">${formatBytes(f.size)}</span>
            ${multi ? html`<span class="mini-btns">
              <button type="button" data-up="${i}" aria-label="Naikkan ${f.name}" ${i === 0 ? 'disabled' : ''}>${ico('up', { size: 14 })}</button>
              <button type="button" data-down="${i}" aria-label="Turunkan ${f.name}" ${i === list.length - 1 ? 'disabled' : ''}>${ico('down', { size: 14 })}</button></span>` : ''}
          </div>`)}
      </div>` : html`<div class="notice warn">${ico('alert')}<span>Belum ada ${exts ? 'file yang didukung' : kinds.map((k) => KIND_LABEL[k]).join('/')} di My Files. Tambahkan lewat area di bawah, atau menu <b>Impor</b>.</span></div>`);
  }

  function refresh() { drawPick(); updateInfo(); }

  mountDropzone($('#kAdd'), {
    title: exts ? 'Tambah file dari perangkat' : `Tambah ${kinds.map((k) => KIND_LABEL[k]).join('/')} dari perangkat`, hint: 'jatuhkan di sini atau klik untuk memilih',
    accept: exts ? [...exts].map((e) => '.' + e).join(',') : spec.accept === 'img' ? 'image/*' : '.pdf,application/pdf',
    onItems: (it, ignored) => ingest(it, { ignored }),
  });

  root.addEventListener('click', (e) => {
    const all = e.target.closest('[data-all]');
    if (all) { all.dataset.all === '1' ? order.forEach((id) => checked.add(id)) : checked.clear(); refresh(); return; }
    const up = e.target.closest('[data-up]'), down = e.target.closest('[data-down]');
    if (up || down) {
      const i = +(up || down).dataset[up ? 'up' : 'down'], j = up ? i - 1 : i + 1;
      if (j >= 0 && j < order.length) { [order[i], order[j]] = [order[j], order[i]]; drawPick(); updateInfo(); }
    }
  });
  root.addEventListener('change', (e) => {
    const c = e.target.closest('[data-id]');
    if (!c) return;
    if (!multi) checked.clear();
    c.checked ? checked.add(c.dataset.id) : checked.delete(c.dataset.id);
    refresh();
  });

  sync(); refresh();
  const off = on('files', () => { if (busy) return; sync(); refresh(); });

  $('#kRun').addEventListener('click', async () => {
    const sel = items();
    $('#kErr').textContent = '';
    if (sel.length < (spec.min || 1)) return;
    let opts = {};
    try { opts = spec.read ? spec.read(root, { items: sel, pages }) : {}; spec.validate?.(opts, sel, pages); }
    catch (e) { $('#kErr').textContent = e.message; return; }
    if (!(await askConfirm({ title: spec.confirmTitle ? spec.confirmTitle(sel, opts) : `${spec.runLabel || 'Jalankan'}?`, body: 'Hasilnya dibuat sebagai file baru; file asli tidak diubah.', okText: spec.runLabel || 'Jalankan' }))) return;

    busy = true; $('#kRun').disabled = true; if ($('#kNew')) $('#kNew').hidden = true;
    const ac = new AbortController();
    const cancel = $('#kCancel'); cancel.hidden = false; cancel.onclick = () => ac.abort();
    try {
      prog.set(0, 'Memulai…');
      const used = new Set();
      let outputs = [];
      const ctx = { opts, pages, signal: ac.signal, buf: (f) => buffer(f), used, onProgress: (p, l) => prog.set(p, l) };
      if (spec.perItem) {
        for (let i = 0; i < sel.length; i++) {
          if (ac.signal.aborted) throw new Error('abort');
          const f = sel[i];
          const part = await spec.run({ ...ctx, items: [f], item: f, onProgress: (p, l) => prog.set((i + p) / sel.length, `${i + 1}/${sel.length} · ${l || f.name}`) });
          outputs.push(...part);
        }
      } else outputs = await spec.run({ ...ctx, items: sel, item: sel[0] });
      if (!outputs.length) throw new Error('empty');
      prog.hide();
      const addWs = $('#kWs')?.checked;
      if (addWs) for (const o of outputs) o.name = (await addGenerated(o.name, o.bytes, o.mime || (/\.pdf$/i.test(o.name) ? 'application/pdf' : 'application/octet-stream'))).name;
      renderResults($('#kOut'), outputs, { zipName: spec.zipName || 'hasil_myfile.zip', alreadyInWorkspace: !!addWs });
      logHistory({ op: spec.history || spec.runLabel, count: sel.length, status: 'ok' });
      sfx.cue('success');
      if ($('#kNew')) $('#kNew').hidden = false;
      toast(spec.doneMsg ? spec.doneMsg(outputs, sel) : `Selesai: ${outputs.length} file dibuat.`);
      $('#kOut').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } catch (e) {
      prog.hide();
      if (ac.signal.aborted) toast('Dibatalkan.', 'warn');
      else { sfx.cue('error'); const m = e.message === 'empty' ? 'Tidak ada hasil yang bisa dibuat.' : errMsg(e); $('#kErr').textContent = m; toast(m, 'err'); logHistory({ op: spec.history || spec.runLabel, count: sel.length, status: 'err', note: m.slice(0, 120) }); }
    }
    cancel.hidden = true; busy = false; skipPv = true; refresh();
  });

  // "Buat baru": pilih ulang FILE saja; susunan langkah/pengaturan tetap
  $('#kNew')?.addEventListener('click', () => {
    if (busy) return;
    sync(); checked.clear(); $('#kOut').replaceChildren(); $('#kErr').textContent = ''; $('#kNew').hidden = true;
    spec.onReset?.(root); refresh();
    root.querySelector('.pl-b')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    toast('Pilih file baru; susunan langkah tetap dipakai.');
  });

  return () => { off(); pv?.destroy(); spec.cleanup?.(); root.classList.remove('no-pv'); };
}
