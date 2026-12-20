/**
 * Alur Kerja Berantai (Fitur Spesial): susun beberapa langkah lalu jalankan sekaligus di memori,
 * mis. Rapikan nama → Ubah ke PDF → Gabungkan → Kompres. Hanya hasil akhir yang dibuat; file asli tidak berubah.
 */
import { html, raw, esc, setHtml, formatBytes } from '../core/utils.js';
import { ico } from '../components/icons.js';
import { mountTool } from './kit.js';
import { SEMUA, keBlok } from '../core/convert.js';
import * as O from '../core/office.js';
import * as P from '../core/pdf-ops.js';
import { kompresGambar, PRESET_KOMPRES } from '../core/pdf-render.js';
import { rencanaRename, analisisNomor, urutkanByNomor, daftar3, splitExt, namaUnik } from '../core/filename.js';

const isPdf = (n) => /\.pdf$/i.test(n);
const opt = (list, def) => list.map(([v, l]) => `<option value="${v}" ${v === def ? 'selected' : ''}>${l}</option>`).join('');

/** Definisi langkah. `perlu`: butuh semua file sudah PDF. `jadi`: setelahnya semua file pasti PDF. */
const STEPS = {
  rapikan: { label: 'Rapikan nama + cek nomor', info: 'Nomor 3 digit, spasi → “_”; melaporkan nomor hilang/ganda.', def: {} },
  topdf: { label: 'Ubah semua ke PDF', info: 'Gambar, teks, CSV, HTML, Word, Excel, PowerPoint → PDF.', def: {}, jadi: true },
  merge: { label: 'Gabungkan jadi satu PDF', info: 'Satu file hasil: gabungan.pdf.', def: { urut: 'nomor' }, perlu: true, jadi: true, field: (p) => `<label>Urutan <select class="input" data-k="urut">${opt([['nomor', 'Menurut nomor di nama'], ['tetap', 'Urutan daftar']], p.urut)}</select></label>` },
  compress: { label: 'Kompres PDF', info: 'Hasil yang tidak lebih kecil tidak dipakai.', def: { level: 'ebook' }, perlu: true, field: (p) => `<label>Tingkat <select class="input" data-k="level">${opt([['screen', 'Tinggi (≈72 dpi, gambar)'], ['ebook', 'Sedang (≈150 dpi, gambar)'], ['printer', 'Rendah (≈216 dpi, gambar)'], ['struktur', 'Pertahankan teks (aman)']], p.level)}</select></label>` },
  pagenum: { label: 'Nomor halaman', info: 'Cetak nomor di setiap halaman.', def: { posisi: 'bawah-tengah' }, perlu: true, field: (p) => `<label>Posisi <select class="input" data-k="posisi">${opt([['bawah-tengah', 'Bawah tengah'], ['bawah-kanan', 'Bawah kanan'], ['atas-kanan', 'Atas kanan']], p.posisi)}</select></label>` },
  watermark: { label: 'Watermark', info: 'Teks diagonal tipis (huruf Latin).', def: { teks: 'DRAFT' }, perlu: true, field: (p) => `<label>Teks <input class="input" data-k="teks" maxlength="40" value="${esc(p.teks)}"></label>` },
  rotate: { label: 'Putar semua halaman', info: 'Putar seluruh halaman.', def: { derajat: '90' }, perlu: true, field: (p) => `<label>Arah <select class="input" data-k="derajat">${opt([['90', '90° kanan'], ['180', '180°'], ['-90', '90° kiri']], p.derajat)}</select></label>` },
  cleanmeta: { label: 'Bersihkan metadata', info: 'Hapus judul, penulis, dan info pembuat.', def: {}, perlu: true },
};
const PRESETS = [
  ['Arsip rapi', [['rapikan'], ['topdf'], ['merge'], ['compress']]],
  ['Gabung + kompres', [['merge'], ['compress']]],
  ['Siap kirim', [['rapikan'], ['merge'], ['pagenum'], ['cleanmeta'], ['compress']]],
];

export function mountPipeline(root) {
  let steps = [];
  const clone = (id) => ({ id, p: { ...STEPS[id].def } });
  const host = () => root.querySelector('#pipe');

  function draw() {
    const h = host(); if (!h) return;
    setHtml(h, html`
      <div class="row" style="gap:8px;align-items:center"><span class="hint">Contoh cepat:</span>${PRESETS.map(([n], i) => html`<button class="btn btn-ghost btn-sm" type="button" data-preset="${i}">${n}</button>`)}</div>
      <ol class="pipe-list mt" aria-label="Langkah alur kerja">${steps.length ? steps.map((s, i) => html`
        <li class="pipe-step"><span class="pipe-n">${i + 1}</span>
          <div class="pipe-body"><b>${STEPS[s.id].label}</b><span class="hint">${STEPS[s.id].info}</span>${STEPS[s.id].field ? html`<div class="pipe-field" data-i="${i}">${raw(STEPS[s.id].field(s.p))}</div>` : ''}</div>
          <span class="mini-btns">
            <button type="button" data-mv="${i}" data-d="-1" aria-label="Naikkan langkah ${i + 1}" ${i === 0 ? 'disabled' : ''}>${ico('up', { size: 14 })}</button>
            <button type="button" data-mv="${i}" data-d="1" aria-label="Turunkan langkah ${i + 1}" ${i === steps.length - 1 ? 'disabled' : ''}>${ico('down', { size: 14 })}</button>
            <button type="button" data-rm="${i}" aria-label="Hapus langkah ${i + 1}">${ico('trash', { size: 14 })}</button></span>
        </li>`) : html`<li class="hint">Belum ada langkah. Tambahkan di bawah atau pilih contoh cepat.</li>`}</ol>
      <div class="row mt"><select class="input" id="pAdd" aria-label="Pilih langkah">${Object.entries(STEPS).map(([k, v]) => html`<option value="${k}">${v.label}</option>`)}</select><button class="btn btn-ghost" type="button" id="pAddBtn">${ico('check')} Tambah langkah</button></div>`);
  }

  return mountTool(root, {
    overline: 'Fitur Spesial', title: ['', 'Alur kerja', ' berantai'], icon: 'merge', runLabel: 'Jalankan semua langkah', history: 'Alur kerja berantai', zipName: 'alur_kerja.zip',
    intro: 'Susun beberapa langkah lalu jalankan sekaligus: misalnya Rapikan nama → Ubah ke PDF → Gabungkan → Kompres. Setiap langkah memakai hasil langkah sebelumnya; hanya hasil akhir yang dibuat. File asli tidak diubah.',
    pickTitle: 'Pilih file yang akan diproses', optTitle: 'Susun langkah & jalankan',
    exts: SEMUA, multi: true, previewManual: true,
    options: () => html`<div id="pipe"></div>`,
    afterOptions: (r) => {
      draw();
      r.addEventListener('click', (e) => {
        const t = e.target;
        const pre = t.closest('[data-preset]'); if (pre) { steps = PRESETS[+pre.dataset.preset][1].map(([id]) => clone(id)); draw(); return; }
        if (t.closest('#pAddBtn')) { steps.push(clone(r.querySelector('#pAdd').value)); draw(); return; }
        const rm = t.closest('[data-rm]'); if (rm) { steps.splice(+rm.dataset.rm, 1); draw(); return; }
        const mv = t.closest('[data-mv]');
        if (mv) { const i = +mv.dataset.mv, j = i + +mv.dataset.d; if (steps[j]) { [steps[i], steps[j]] = [steps[j], steps[i]]; draw(); } }
      });
      r.addEventListener('change', (e) => {
        const f = e.target.closest('.pipe-field [data-k]'); if (!f) return;
        steps[+f.closest('.pipe-field').dataset.i].p[f.dataset.k] = f.value;
      });
      r.addEventListener('input', (e) => {
        const f = e.target.closest('.pipe-field input[data-k]'); if (f) steps[+f.closest('.pipe-field').dataset.i].p[f.dataset.k] = f.value;
      });
    },
    read: () => ({ steps: steps.map((s) => ({ id: s.id, p: { ...s.p } })) }),
    validate: (o, sel) => {
      if (!o.steps.length) throw new P.PdfError('Tambahkan minimal satu langkah.');
      let semuaPdf = sel.every((f) => isPdf(f.name));
      o.steps.forEach((s, i) => {
        if (STEPS[s.id].perlu && !semuaPdf) throw new P.PdfError(`Langkah ${i + 1} (${STEPS[s.id].label}) butuh PDF, tetapi ada file non-PDF. Tambahkan “Ubah semua ke PDF” sebelumnya.`);
        if (STEPS[s.id].jadi) semuaPdf = true;
      });
      if (o.steps.some((s) => s.id === 'watermark' && !String(s.p.teks).trim())) throw new P.PdfError('Isi teks watermark.');
    },
    confirmTitle: (sel, o) => `Jalankan ${o.steps.length} langkah pada ${sel.length} file?`,
    run: async ({ items, opts, buf, signal, onProgress }) => {
      let docs = [];
      for (const f of items) docs.push({ name: f.name, data: new Uint8Array(await buf(f)), mime: f.file?.type || '' });
      const notes = [];
      const total = opts.steps.length;
      for (let si = 0; si < total; si++) {
        const s = opts.steps[si], lab = STEPS[s.id].label;
        const prog = (k, n) => onProgress((si + (n ? k / n : 0)) / total, `Langkah ${si + 1}/${total} · ${lab}`);
        const cek = () => { if (signal.aborted) throw new P.PdfError('Dibatalkan.'); };
        prog(0, 1);
        if (s.id === 'rapikan') {
          const plan = rencanaRename(docs.map((d) => d.name));
          const byName = new Map(docs.map((d) => [d.name, d]));
          const baru = plan.map((p) => ({ ...byName.get(p.lama), name: p.baru }));
          const a = analisisNomor(docs.map((d) => d.name));
          docs = baru;
          const ch = plan.filter((p) => p.berubah).length;
          notes.push(`Rapikan: ${ch} nama diubah${a.hilang.length ? `; nomor hilang: ${daftar3(a.hilang)}` : ''}${a.duplikat.length ? `; nomor ganda: ${daftar3(a.duplikat)}` : ''}${a.tanpaNomor ? `; ${a.tanpaNomor} tanpa nomor` : ''}.`);
        } else if (s.id === 'topdf') {
          const out = []; const used = new Set(docs.filter((d) => isPdf(d.name)).map((d) => d.name.toLowerCase()));
          for (let i = 0; i < docs.length; i++) {
            cek(); prog(i, docs.length);
            const d = docs[i];
            if (isPdf(d.name)) { out.push(d); continue; }
            const { blok } = await keBlok(new File([d.data], d.name, { type: d.mime }), { signal });
            if (!blok.length) throw new P.PdfError(`"${d.name}" tidak berisi konten.`);
            const r = await O.blokKePdf(blok);
            const nama = namaUnik(`${splitExt(d.name).stem}.pdf`, used); used.add(nama.toLowerCase());
            out.push({ name: nama, data: r.bytes, mime: 'application/pdf' });
          }
          docs = out;
        } else if (s.id === 'merge') {
          const urut = s.p.urut === 'nomor' ? urutkanByNomor(docs, (d) => d.name) : docs;
          const r = await P.gabungPdf(urut.map((d) => ({ name: d.name, buffer: d.data })), { signal, onProgress: (p) => onProgress((si + p) / total, `Langkah ${si + 1}/${total} · ${lab}`) });
          docs = [{ name: 'gabungan.pdf', data: r.bytes, mime: 'application/pdf' }];
          notes.push(`Gabung: ${urut.length} file → ${r.pages} halaman.`);
        } else {
          const out = [];
          for (let i = 0; i < docs.length; i++) {
            cek(); prog(i, docs.length);
            const d = docs[i]; let data = d.data;
            if (s.id === 'compress') {
              const b = s.p.level === 'struktur' ? await P.kompresStruktur(d.data, d.name) : await kompresGambar(d.data.buffer.slice(d.data.byteOffset, d.data.byteOffset + d.data.byteLength), d.name, PRESET_KOMPRES[s.p.level], { signal });
              if (b.byteLength < d.data.byteLength) { notes.push(`Kompres ${d.name}: ${formatBytes(d.data.byteLength)} → ${formatBytes(b.byteLength)}.`); data = b; }
              else notes.push(`Kompres ${d.name}: tidak lebih kecil, file dipertahankan.`);
            } else if (s.id === 'pagenum') data = await P.nomorHalaman(d.data, d.name, { posisi: s.p.posisi });
            else if (s.id === 'watermark') data = await P.watermarkTeks(d.data, d.name, { teks: s.p.teks });
            else if (s.id === 'rotate') data = await P.putarHalaman(d.data, d.name, { derajat: +s.p.derajat });
            else if (s.id === 'cleanmeta') data = await P.setMetadata(d.data, d.name, { bersihkan: true });
            out.push({ ...d, data });
          }
          docs = out;
        }
      }
      return docs.map((d, i) => ({ name: d.name, bytes: d.data, mime: isPdf(d.name) ? 'application/pdf' : d.mime || undefined, meta: i === 0 ? notes.join(' ').slice(0, 600) : undefined }));
    },
  });
}
