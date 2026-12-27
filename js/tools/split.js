import { html, setHtml, formatBytes } from '../core/utils.js';
import { ico } from '../components/icons.js';
import { renderResults } from '../components/results.js';
import { mountPreview } from '../components/preview.js';
import { createProgress } from '../components/progress.js';
import { askConfirm } from '../components/confirm.js';
import { toast } from '../components/toast.js';
import { pisahPerHalaman, ekstrakHalaman, parseRentang, jumlahHalaman, PdfError } from '../core/pdf-ops.js';
import { pdfs, selection, buffer, addGenerated } from '../core/workspace.js';
import { on } from '../core/events.js';
import { urutkanByNomor, splitExt, fmt3, ambilNomor } from '../core/filename.js';
import { logHistory } from '../core/history.js';
import { namaKeluaran, sizeWarning, errMsg } from './common.js';

export function mount(root) {
  let pickedId = null, mode = 'tiap', pages = null, loadSeq = 0, pv = null;

  function ensurePick() {
    const list = pdfs();
    if (!list.some((f) => f.id === pickedId)) {
      const pre = list.find((f) => selection.has(f.id));
      pickedId = pre ? pre.id : null;
      pages = null;
    }
  }

  async function loadPages() {
    const f = pdfs().find((x) => x.id === pickedId);
    const my = ++loadSeq;
    pages = null; paintPages();
    if (!f) return;
    try { const n = await jumlahHalaman(await buffer(f), f.name); if (my === loadSeq) pages = n; }
    catch (e) { if (my === loadSeq) pages = e instanceof PdfError ? e.message : 'Tidak bisa dibaca'; }
    if (my === loadSeq) paintPages();
  }
  const paintPages = () => {
    const el = root.querySelector('#pg'); if (!el) return;
    el.textContent = pages === null ? (pickedId ? 'Membaca jumlah halaman…' : '') : typeof pages === 'number' ? `${pages} halaman` : pages;
    const run = root.querySelector('#run'); if (run) run.disabled = typeof pages !== 'number';
  };

  setHtml(root, html`<div id="ui"></div><section class="card panel pl-e" aria-labelledby="k4">
<div class="step-head"><span class="step-num">HASIL AKHIR</span></div>
<h2 id="k4">Hasil akhir</h2>
<p class="hint pl-ehint">File hasil dan tombol unduh muncul di sini setelah proses selesai.</p>
<div id="out" class="mt"></div>
    </section>`); // #out bertahan saat #ui digambar ulang
  const ui = root.querySelector('#ui');

  function draw() {
    ensurePick();
    const list = urutkanByNomor(pdfs(), (f) => f.name);
    setHtml(ui, html`
      <section class="card hero pl-a">
        <div class="overline">Fitur 04</div>
        <h1><em>Pisahkan</em> PDF.</h1>
        <div class="rule"></div>
        <p>Pecah satu PDF menjadi satu file per halaman, atau ekstrak halaman tertentu ke satu PDF baru. File asli tidak berubah.</p>
      </section>
      ${!list.length ? html`<div class="card panel"><div class="empty">${ico('split', { size: 34 })}<h3>Belum ada PDF</h3><p>Tambahkan PDF ke My Files untuk dipisahkan.</p><a class="btn btn-primary" href="#/import">${ico('import')} Tambah file</a></div></div>` : html`
      <section class="card panel pl-b" aria-labelledby="s1">
        <div class="step-head"><span class="step-num">LANGKAH 01</span></div>
        <h2 id="s1">Pilih satu PDF</h2>
        <div class="pick-list scroll-list mt" role="radiogroup" aria-labelledby="s1">
          ${list.map((f) => html`<div class="pick-row">
            <input type="radio" name="pdf" id="r-${f.id}" value="${f.id}" ${pickedId === f.id ? 'checked' : ''}>
            <label class="name" for="r-${f.id}"><span class="mono faint">${ambilNomor(f.name) === null ? '---' : fmt3(ambilNomor(f.name))}</span>  ${f.name}</label>
            <span class="size">${formatBytes(f.size)}</span></div>`)}
        </div>
        <p class="hint mt" id="pg" aria-live="polite"></p>
      </section>
      <section class="card panel pl-c" aria-labelledby="s2">
        <div class="step-head"><span class="step-num">LANGKAH 02</span></div>
        <h2 id="s2">Cara memisahkan</h2>
        <div class="opts mt">
          <label class="opt"><input type="radio" name="mode" value="tiap" ${mode === 'tiap' ? 'checked' : ''}><span><b>Satu file per halaman</b><small>Hasil: <span class="mono">nama_001.pdf, nama_002.pdf, …</span> dalam folder <span class="mono">nama_pages</span>.</small></span></label>
          <label class="opt"><input type="radio" name="mode" value="ekstrak" ${mode === 'ekstrak' ? 'checked' : ''}><span><b>Ekstrak halaman tertentu</b><small>Halaman terpilih digabung jadi satu PDF baru.</small></span></label>
        </div>
        <div class="field mt" id="rngBox" style="max-width:420px" ${mode === 'ekstrak' ? '' : 'hidden'}>
          <label for="rng">Halaman</label>
          <input class="input mono" id="rng" placeholder="1-3, 5, 8-" autocomplete="off" spellcheck="false">
          <span class="hint" id="rngHint">Pisahkan dengan koma. “8-” berarti halaman 8 sampai akhir.</span>
        </div>
        <div id="warn" class="mt"></div>
        <div id="prog" style="margin-top:18px"></div>
        <div class="row mt"><button class="btn btn-primary" type="button" id="run" disabled>${ico('split')} Pisahkan</button><button class="btn btn-ghost" type="button" id="cancel" hidden>Batal</button></div>
        <p class="hint mt" id="err" role="alert"></p>
      </section>
      <section class="card panel pl-d" aria-labelledby="k3">
        <div class="step-head"><span class="step-num">PRATINJAU</span></div>
        <h2 id="k3">Hasil / Pratinjau</h2>
        <div id="pv" class="mt"></div>
      </section>
      `}`);

    if (!list.length) return;
    const $ = (s) => root.querySelector(s);
    const prog = createProgress($('#prog'));
    const f0 = pdfs().find((f) => f.id === pickedId);
    const w = f0 && sizeWarning([f0]);
    if (w) setHtml($('#warn'), html`<div class="notice warn">${ico('alert')}<span>${w}</span></div>`);
    paintPages();
    pv?.destroy();
    pv = mountPreview($('#pv'), {
      getJob() {
        const f = pdfs().find((x) => x.id === pickedId);
        if (!f || typeof pages !== 'number') return null;
        const { stem } = splitExt(f.name);
        let halaman = [1];
        if (mode === 'ekstrak') { try { halaman = parseRentang($('#rng').value, pages); } catch (e) { return { error: e.message }; } }
        return {
          input: f,
          note: mode === 'tiap' ? `Akan menghasilkan ${pages} file; ini pratinjau file pertama (${stem}_001.pdf).` : `Akan menghasilkan 1 PDF berisi ${halaman.length} halaman.`,
          run: async () => [{ name: mode === 'tiap' ? `${stem}_${fmt3(1)}.pdf` : `${stem}_extract.pdf`, bytes: await ekstrakHalaman(await buffer(f), f.name, halaman), meta: mode === 'tiap' ? 'halaman 1' : `${halaman.length} halaman` }],
        };
      },
    });
    pv.invalidate();

    $('#run').addEventListener('click', async () => {
      const f = pdfs().find((x) => x.id === pickedId);
      if (!f || typeof pages !== 'number') return;
      $('#err').textContent = '';
      let halaman = null;
      if (mode === 'ekstrak') {
        try { halaman = parseRentang($('#rng').value, pages); $('#rng').removeAttribute('aria-invalid'); }
        catch (e) { $('#rng').setAttribute('aria-invalid', 'true'); $('#err').textContent = e.message; $('#rng').focus(); return; }
      }
      const { stem } = splitExt(f.name);
      const jml = mode === 'tiap' ? pages : halaman.length;
      if (!(await askConfirm({ title: mode === 'tiap' ? `Pisahkan menjadi ${pages} file?` : `Ekstrak ${jml} halaman?`, body: 'Hasilnya dibuat sebagai file baru; file asli tidak diubah.', okText: 'Pisahkan' }))) return;

      const btn = $('#run'); btn.disabled = true;
      const ac = new AbortController();
      const cancel = $('#cancel'); cancel.hidden = false; cancel.onclick = () => ac.abort();
      try {
        const buf = await buffer(f);
        if (mode === 'tiap') {
          const r = await pisahPerHalaman(buf, f.name, { onProgress: (p, l) => prog.set(p, l), signal: ac.signal });
          const outs = r.map((x) => ({ name: `${stem}_${fmt3(x.index)}.pdf`, bytes: x.bytes }));
          prog.hide();
          renderResults($('#out'), outs, { zipName: `${stem}_pages.zip`, folderName: `${stem}_pages`, maxRows: 6 });
          logHistory({ op: 'Pisahkan PDF', count: outs.length, status: 'ok', note: '1 → ' + outs.length });
          toast(`${outs.length} halaman dipisahkan.`);
        } else {
          prog.set(0.5, 'Mengekstrak…');
          const bytes = await ekstrakHalaman(buf, f.name, halaman);
          prog.hide();
          const nama = namaKeluaran(`${stem}_extract.pdf`, 'extract.pdf');
          renderResults($('#out'), [{ name: nama, bytes, meta: `${jml} halaman` }], { zipName: `${stem}_extract.zip` });
          logHistory({ op: 'Ekstrak halaman PDF', count: jml, status: 'ok' });
          toast(`${jml} halaman diekstrak.`);
        }
        $('#out').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      } catch (e) {
        prog.hide();
        if (ac.signal.aborted) toast('Dibatalkan.', 'warn');
        else { const m = errMsg(e); $('#err').textContent = m; toast(m, 'err'); logHistory({ op: 'Pisahkan PDF', count: 0, status: 'err', note: m.slice(0, 120) }); }
      }
      cancel.hidden = true; btn.disabled = false;
    });
  }

  root.addEventListener('input', (e) => { if (e.target.id === 'rng') pv?.invalidate(); });
  root.addEventListener('change', (e) => {
    if (e.target.name === 'pdf') { pickedId = e.target.value; loadPages().then(() => pv?.invalidate()); }
    if (e.target.name === 'mode') { mode = e.target.value; root.querySelector('#rngBox').hidden = mode !== 'ekstrak'; pv?.invalidate(); }
  });

  draw();
  loadPages().then(() => pv?.invalidate());
  const offF = on('files', () => { const was = pickedId; draw(); if (pickedId !== was || pages === null) loadPages().then(() => pv?.invalidate()); else paintPages(); });
  return () => { offF(); pv?.destroy(); };
}
