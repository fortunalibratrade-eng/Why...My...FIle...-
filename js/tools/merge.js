import { html, setHtml, formatBytes } from '../core/utils.js';
import { ico } from '../components/icons.js';
import { mountSelector } from '../components/selector.js';
import { renderResults } from '../components/results.js';
import { mountPreview } from '../components/preview.js';
import { createProgress } from '../components/progress.js';
import { askConfirm } from '../components/confirm.js';
import { toast } from '../components/toast.js';
import { gabungPdf } from '../core/pdf-ops.js';
import { buffer, addGenerated } from '../core/workspace.js';
import { fmt3 } from '../core/filename.js';
import { logHistory } from '../core/history.js';
import { namaKeluaran, sizeWarning, errMsg } from './common.js';

export function mount(root) {
  setHtml(root, html`
    <section class="card hero pl-a">
      <div class="overline">Fitur 02</div>
      <h1><em>Gabungkan</em> PDF.</h1>
      <div class="rule"></div>
      <p>Satukan banyak PDF menjadi satu dokumen, urut menurut nomor atau urutan pilihan Anda. File asli tidak berubah.</p>
    </section>
    <section class="card panel pl-b" aria-labelledby="m1">
      <div class="step-head"><span class="step-num">LANGKAH 01</span></div>
      <h2 id="m1">Pilih PDF</h2>
      <div class="mt" id="sel"></div>
    </section>
    <section class="card panel pl-c" aria-labelledby="m2">
      <div class="step-head"><span class="step-num">LANGKAH 02</span></div>
      <h2 id="m2">Nama hasil &amp; jalankan</h2>
      <div class="field mt" style="max-width:520px">
        <label for="outName">Nama file hasil</label>
        <input class="input mono" id="outName" autocomplete="off" spellcheck="false">
        <span class="hint">Ekstensi .pdf ditambahkan otomatis; nama yang sudah dipakai diberi akhiran _2, _3.</span>
      </div>
      <label class="row mt" style="gap:8px;cursor:pointer"><input type="checkbox" id="addWs" checked> <span>Tambahkan hasil ke My Files</span></label>
      <div id="warn" class="mt"></div>
      <div id="prog" style="margin-top:18px"></div>
      <div class="row mt"><button class="btn btn-primary" type="button" id="run">${ico('merge')} Gabungkan</button><button class="btn btn-ghost" type="button" id="cancel" hidden>Batal</button><span class="hint" id="sum" aria-live="polite"></span></div>
      <p class="hint mt" id="err" role="alert"></p>
    </section>
    <section class="card panel pl-d" aria-labelledby="k3">
      <div class="step-head"><span class="step-num">PRATINJAU</span></div>
      <h2 id="k3">Hasil / Pratinjau</h2>
      <div id="pv" class="mt"></div>
    </section>
    <section class="card panel pl-e" aria-labelledby="k4">
      <div class="step-head"><span class="step-num">HASIL AKHIR</span></div>
      <h2 id="k4">Hasil akhir</h2>
      <p class="hint pl-ehint">File hasil dan tombol unduh muncul di sini setelah proses selesai.</p>
      <div id="out" class="mt"></div>
    </section>`);

  const $ = (s) => root.querySelector(s);
  let dirty = false;
  const prog = createProgress($('#prog'));
  const nameEl = $('#outName');
  nameEl.addEventListener('input', () => { dirty = true; });

  const pv = mountPreview($('#pv'), {
    getJob() {
      const items = sel?.items() || [];
      if (!items.length) return null;
      return {
        input: items[0], manual: items.length > 4,
        note: items.length > 1 ? `Pratinjau menggabungkan ${items.length} file; navigasi ‹ › untuk melihat halaman hasil.` : '',
        run: async (signal) => {
          const { bytes, pages } = await gabungPdf(items.map((f) => ({ name: f.name, buffer: () => buffer(f) })), { signal });
          return [{ name: namaKeluaran(nameEl.value, 'gabungan.pdf'), bytes, meta: `${pages} halaman dari ${items.length} file` }];
        },
      };
    },
  });
  let sel = null; // diisi setelah mountSelector (onChange sudah dipanggil sekali selama mount)
  sel = mountSelector($('#sel'), { verbRentang: 'Menggabungkan', onChange });
  function onChange() {
    if (!sel) return;
    const items = sel.items();
    if (!dirty) nameEl.value = sel.mode() === 'rentang' && sel.maks() ? `gabungan_001-${fmt3(sel.maks())}.pdf` : 'gabungan.pdf';
    const total = items.reduce((n, f) => n + f.size, 0);
    $('#sum').textContent = items.length ? `${items.length} file · ${formatBytes(total)}` : 'Belum ada file dipilih';
    $('#run').disabled = items.length < 1;
    const w = sizeWarning(items);
    pv.invalidate();
    setHtml($('#warn'), w ? html`<div class="notice warn">${ico('alert')}<span>${w}</span></div>` : '');
  }
  onChange();

  $('#run').addEventListener('click', async () => {
    const items = sel.items();
    $('#err').textContent = '';
    if (!items.length) return;
    if (!(await askConfirm({ title: `Gabungkan ${items.length} PDF?`, body: 'Hasilnya dibuat sebagai file baru; file asli tidak diubah.', okText: 'Gabungkan' }))) return;
    const nama = namaKeluaran(nameEl.value, 'gabungan.pdf');
    const btn = $('#run'); btn.disabled = true;
    const ac = new AbortController();
    const cancel = $('#cancel'); cancel.hidden = false; cancel.onclick = () => ac.abort();
    try {
      const { bytes, pages } = await gabungPdf(
        items.map((f) => ({ name: f.name, buffer: () => buffer(f) })),
        { onProgress: (p, l) => prog.set(p, l), signal: ac.signal },
      );
      prog.hide();
      const addWs = $('#addWs').checked;
      let finalName = nama;
      if (addWs) finalName = (await addGenerated(nama, bytes)).name;
      renderResults($('#out'), [{ name: finalName, bytes, meta: `${pages} halaman dari ${items.length} file` }], { zipName: 'gabungan.zip', alreadyInWorkspace: addWs });
      logHistory({ op: 'Gabungkan PDF', count: items.length, status: 'ok' });
      toast(`Selesai: ${pages} halaman digabung.`);
      $('#out').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } catch (e) {
      prog.hide();
      if (ac.signal.aborted) toast('Dibatalkan.', 'warn');
      else {
        const m = errMsg(e); $('#err').textContent = m; toast(m, 'err');
        logHistory({ op: 'Gabungkan PDF', count: items.length, status: 'err', note: m.slice(0, 120) });
      }
    }
    cancel.hidden = true; btn.disabled = false; onChange();
  });

  return () => { pv.destroy(); sel.destroy(); };
}
