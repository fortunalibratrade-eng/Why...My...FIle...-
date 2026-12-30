/**
 * Alur Kerja Berantai (Fitur Spesial): susun beberapa langkah lalu jalankan sekaligus di memori,
 * mis. Rapikan nama → Ubah ke PDF → Gabungkan → Kompres. Hanya hasil akhir yang dibuat; file asli tidak berubah.
 */
import { sfx } from '../core/sfx.js';
import { html, raw, esc, setHtml, formatBytes } from '../core/utils.js';
import { ico } from '../components/icons.js';
import { mountTool } from './kit.js';
import { makeSide } from '../components/preview.js';
import { SEMUA, keBerkasPdf } from '../core/convert.js';
import * as O from '../core/office.js';
import * as P from '../core/pdf-ops.js';
import { kompresGambar, PRESET_KOMPRES } from '../core/pdf-render.js';
import { rencanaRename, analisisNomor, analisisRinci, urutkanByNomor, daftar3, splitExt, namaUnik } from '../core/filename.js';

const isPdf = (n) => /\.pdf$/i.test(n);
const opt = (list, def) => list.map(([v, l]) => `<option value="${v}" ${v === def ? 'selected' : ''}>${l}</option>`).join('');

/** Definisi langkah. `perlu`: butuh semua file sudah PDF. `jadi`: setelahnya semua file pasti PDF. */
const STEPS = {
  cek: { short: 'CEK FILE', label: 'Cek file', info: 'Memeriksa tiap file: kosong, rusak, terkunci, atau jenis tidak didukung. File bermasalah dilewati dan dilaporkan.', def: {} },
  rapikan: { short: 'RAPIKAN NAMA', label: 'Rapikan nama + cek nomor', info: 'Nomor 3 digit, spasi → “_”; memeriksa nomor hilang/ganda. Bila ada masalah alur BERHENTI dan menampilkan rinciannya.', def: { berhenti: 'ya' }, field: (p) => `<label>Jika ada nomor hilang / ganda / tanpa nomor <select class="input" data-k="berhenti">${opt([['ya', 'Berhenti & tanya saya (disarankan)'], ['lanjut', 'Lanjut saja, catat di laporan']], p.berhenti)}</select></label>` },
  topdf: { short: 'CONVERT ALL TO PDF', label: 'Ubah semua ke PDF', info: 'Gambar, teks, CSV, HTML, Word, Excel, PowerPoint → PDF.', def: {}, jadi: true },
  merge: { short: 'GABUNG PDF', label: 'Gabungkan jadi satu PDF', info: 'Satu file hasil: gabungan.pdf.', def: { urut: 'nomor' }, perlu: true, jadi: true, field: (p) => `<label>Urutan <select class="input" data-k="urut">${opt([['nomor', 'Menurut nomor di nama'], ['tetap', 'Urutan daftar']], p.urut)}</select></label>` },
  compress: { short: 'KOMPRES', label: 'Kompres PDF', info: 'Hasil yang tidak lebih kecil tidak dipakai.', def: { level: 'ebook' }, perlu: true, field: (p) => `<label>Tingkat <select class="input" data-k="level">${opt([['screen', 'Tinggi (≈72 dpi, gambar)'], ['ebook', 'Sedang (≈150 dpi, gambar)'], ['printer', 'Rendah (≈216 dpi, gambar)'], ['struktur', 'Pertahankan teks (aman)']], p.level)}</select></label>` },
  pagenum: { short: 'NOMOR HALAMAN', label: 'Nomor halaman', info: 'Cetak nomor di setiap halaman.', def: { posisi: 'bawah-tengah' }, perlu: true, field: (p) => `<label>Posisi <select class="input" data-k="posisi">${opt([['bawah-tengah', 'Bawah tengah'], ['bawah-kanan', 'Bawah kanan'], ['atas-kanan', 'Atas kanan']], p.posisi)}</select></label>` },
  watermark: { short: 'WATERMARK', label: 'Watermark', info: 'Teks diagonal tipis (huruf Latin).', def: { teks: 'DRAFT' }, perlu: true, field: (p) => `<label>Teks <input class="input" data-k="teks" maxlength="40" value="${esc(p.teks)}"></label>` },
  rotate: { short: 'PUTAR HALAMAN', label: 'Putar semua halaman', info: 'Putar seluruh halaman.', def: { derajat: '90' }, perlu: true, field: (p) => `<label>Arah <select class="input" data-k="derajat">${opt([['90', '90° kanan'], ['180', '180°'], ['-90', '90° kiri']], p.derajat)}</select></label>` },
  cleanmeta: { short: 'BERSIHKAN METADATA', label: 'Bersihkan metadata', info: 'Hapus judul, penulis, dan info pembuat.', def: {}, perlu: true },
};
const PRESETS = [
  ['Arsip rapi', [['cek'], ['rapikan'], ['topdf'], ['merge'], ['compress']]],
  ['Gabung + kompres', [['cek'], ['merge'], ['compress']]],
  ['Siap kirim', [['cek'], ['rapikan'], ['merge'], ['pagenum'], ['cleanmeta'], ['compress']]],
];

/** Periksa satu file; mengembalikan alasan bila bermasalah, atau '' bila baik. */
async function cekBerkas(d) {
  if (!d.data?.byteLength) return 'file kosong';
  const e = (/\.([a-z0-9]+)$/i.exec(d.name)?.[1] || '').toLowerCase();
  if (!SEMUA.includes(e)) return `jenis .${e || '?'} tidak didukung`;
  const b = d.data;
  try {
    if (e === 'pdf') {
      if (String.fromCharCode(...b.subarray(0, 5)) !== '%PDF-') return 'bukan PDF yang valid';
      try { const pd = await globalThis.PDFLib.PDFDocument.load(b, { updateMetadata: false }); if (!pd.getPageCount()) return 'PDF tanpa halaman'; } catch (x) { return /encrypt/i.test(x.message) ? 'PDF terkunci (password)' : 'PDF rusak'; }
    } else if (['docx', 'xlsx', 'pptx', 'odt', 'ods', 'odp'].includes(e)) {
      if (!(b[0] === 0x50 && b[1] === 0x4b)) return 'bukan berkas Office yang valid (atau format lama)';
    } else if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'].includes(e)) {
      try { (await createImageBitmap(new Blob([b]))).close?.(); } catch { return 'gambar rusak'; }
    }
  } catch { return 'tidak bisa dibaca'; }
  return '';
}
const memTinggi = (batas = 0.82) => { const m = performance.memory; return !!m && m.usedJSHeapSize / m.jsHeapSizeLimit > batas; };
const tidur = (ms) => new Promise((r) => setTimeout(r, ms));
const gerakMati = () => document.documentElement.dataset.motion === 'off' || matchMedia('(prefers-reduced-motion: reduce)').matches;


export function mountPipeline(root) {
  let steps = [], sel = -1, running = false, menuOpen = false;
  // ---- "otak hemat memori": perkiraan beban + urutan cerdas
  let selItems = [], smartOn = true, smartMsg = '';
  const MB = (b) => (b >= 1e9 ? (b / 1e9).toFixed(1) + ' GB' : Math.max(1, Math.round(b / 1e6)) + ' MB');
  const total = () => selItems.reduce((n, f) => n + f.size, 0);
  const berat = () => total() >= 100e6 || selItems.length >= 40;
  /** Perkiraan puncak memori (byte) untuk urutan langkah `ids`. Heuristik: file dibaca satu-satu; setelah Gabung semuanya satu dokumen besar. */
  function puncak(ids) {
    const ukuran = selItems.map((f) => f.size), tot = ukuran.reduce((a, b) => a + b, 0), mx = Math.max(0, ...ukuran);
    let cur = tot, held = 0, merged = false, pk = mx * 3;
    for (const id of ids) {
      if (id === 'merge') { pk = Math.max(pk, cur * 2.4 + mx); merged = true; held = cur; continue; }
      if (id === 'cek' || id === 'rapikan') { pk = Math.max(pk, held + mx); continue; }
      const k = id === 'compress' ? 3.5 : id === 'topdf' ? 3 : 2.6;
      pk = Math.max(pk, merged ? cur * k : held + mx * k);
      if (id === 'compress') cur *= 0.6;
      if (id !== 'topdf') held = cur;
    }
    return pk;
  }
  /** Kompres setelah Gabung → dipindah sebelum Gabung (tiap file dikompres kecil-kecil). Isi halaman hasil akhir sama. */
  function optimal(list) {
    const m = list.findIndex((x) => x.id === 'merge');
    if (m < 0) return { steps: list, changed: false };
    const naik = list.filter((x, i) => i > m && x.id === 'compress');
    if (!naik.length) return { steps: list, changed: false };
    const sisa = list.filter((x) => !naik.includes(x));
    sisa.splice(sisa.findIndex((x) => x.id === 'merge'), 0, ...naik);
    return { steps: sisa, changed: true };
  }
  function smartDraw() {
    const el = root.querySelector('#flSmart'); if (!el) return;
    if (!steps.length || !selItems.length) { el.hidden = true; return; }
    el.hidden = false;
    const ids = steps.map((x) => x.id), pk = puncak(ids), lv = pk < 300e6 ? ['ringan', 'Ringan'] : pk < 900e6 ? ['sedang', 'Sedang'] : ['berat', 'Berat'];
    const o = optimal(steps), pk2 = o.changed ? puncak(o.steps.map((x) => x.id)) : pk;
    setHtml(el, html`<div class="fl-mem"><span class="fl-chip ${lv[0]}"><i></i>Beban memori: ${lv[1]}</span><span class="hint">${selItems.length} file · ${MB(total())} · perkiraan puncak ±${MB(pk)}. File dibaca satu-satu, bukan sekaligus.</span></div>
      ${o.changed ? html`<div class="fl-tip"><span>💡 <b>Saran:</b> pindahkan <b>Kompres</b> sebelum <b>Gabung</b> — hasil akhir sama, puncak memori turun ke ±${MB(pk2)}.</span><button class="btn btn-ghost btn-sm" type="button" data-smart-apply>Terapkan</button></div>` : ''}
      <label class="inl fl-auto"><input type="checkbox" data-smart-auto ${smartOn ? 'checked' : ''}> Urutan cerdas otomatis untuk file besar <span class="hint">(≥100 MB atau ≥40 file)</span></label>
      ${smartMsg ? html`<div class="fl-tip ok">✓ ${smartMsg}</div>` : ''}`);
  }
  let finRows = null, contoh = [], snap = [], liveI = -1, pinI = -1, ranState = false, pvMode = '', pvSeq = 0, pvBusy = false, pvPending = null;
  const sideIn = makeSide(), sideOut = makeSide();
  let pvLast = 0, pvTimer = 0, creepT = 0;
  const outCfg = { mode: 'auto', nama: '', awalan: '', akhiran: '', tanggal: false };
  const raf2 = () => new Promise((r) => { const t = setTimeout(r, 90); requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(t); r(); })); });
  const tglIni = () => new Date().toISOString().slice(0, 10);
  const bersih = (t) => String(t || '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 100);
  /** Nama hasil akhir sesuai pilihan di kotak SELESAI. */
  function namai(docs, asli) {
    const used = new Set(); const a = new Set(asli.map((x) => x.toLowerCase()));
    return docs.map((d, i) => {
      const { stem, ext } = splitExt(d.name); let base;
      if (outCfg.mode === 'custom') {
        const n = bersih(outCfg.nama);
        base = n ? (docs.length > 1 ? `${n}_${i + 1}` : n) : stem;
        base = bersih(outCfg.awalan) + base + bersih(outCfg.akhiran) + (outCfg.tanggal ? '_' + tglIni() : '');
      } else base = a.has(d.name.toLowerCase()) ? stem + '_hasil' : stem;
      const nama = namaUnik((base || 'hasil') + ext, used); used.add(nama.toLowerCase());
      return { ...d, name: nama };
    });
  }
  const contohNama = () => {
    if (outCfg.mode !== 'custom') return 'otomatis: nama dari alur (gabungan.pdf, atau nama file + “_hasil” bila tidak berubah)';
    const n = bersih(outCfg.nama) || 'nama-file-asli';
    return bersih(outCfg.awalan) + n + bersih(outCfg.akhiran) + (outCfg.tanggal ? '_' + tglIni() : '') + '.pdf';
  };
  const clone = (id) => ({ id, p: { ...STEPS[id].def } });
  const host = () => root.querySelector('#pipe');
  const resetSt = () => { clearTimeout(pvTimer); clearTimeout(creepT); snap = []; contoh = []; nodeMem = {}; finRows = null; liveI = -1; pinI = -1; ranState = false; pvMode = ''; pvSeq++; pvPending = null; };
  const ARROW = '<svg class="fl-arrow-svg" viewBox="0 0 60 20" aria-hidden="true"><path class="fl-line" d="M2 10H52"/><path class="fl-head" d="M44 3l9 7-9 7"/></svg>';

  const nodeHtml = (i) => {
    const stp = STEPS[steps[i].id];
    return html`<div class="fl-cell"><button type="button" class="fl-node ${i === sel ? 'sel' : ''}" data-n="${i}" data-s="idle" style="--p:0" aria-label="Langkah ${i + 1}: ${stp.label}. Klik untuk mengatur."><span class="fl-fill"><svg class="fl-w w2" viewBox="0 0 240 12" preserveAspectRatio="none" aria-hidden="true"><path d="M0 8Q15 2 30 8T60 8T90 8T120 8T150 8T180 8T210 8T240 8V12H0Z"/></svg><svg class="fl-w w3" viewBox="0 0 240 12" preserveAspectRatio="none" aria-hidden="true"><path d="M0 9Q6 6 12 9T24 9T36 9T48 9T60 9T72 9T84 9T96 9T108 9T120 9T132 9T144 9T156 9T168 9T180 9T192 9T204 9T216 9T228 9T240 9V12H0Z"/></svg><svg class="fl-w" viewBox="0 0 240 12" preserveAspectRatio="none" aria-hidden="true"><path d="M0 9Q10 4 20 9T40 9T60 9T80 9T100 9T120 9T140 9T160 9T180 9T200 9T220 9T240 9V12H0Z"/></svg><span class="fl-bubs"><i class="fl-b b1"></i><i class="fl-b b2"></i><i class="fl-b b3"></i><i class="fl-b b4"></i><i class="fl-b b5"></i><i class="fl-b b6"></i><i class="fl-b b7"></i><i class="fl-b b8"></i></span></span><span class="fl-lab">${stp.short}</span></button><span class="fl-cap" data-c="${i}" aria-hidden="true"></span></div><span class="fl-arrow" data-a="${i}">${raw(ARROW)}</span>`;
  };

  function draw(keep) {
    const h = host(); if (!h) return;
    if (!keep) resetSt();
    const cur = sel === 'fin' ? null : steps[sel];
    setHtml(h, html`
      <div class="row" style="gap:8px;align-items:center;flex-wrap:wrap"><span class="hint">Contoh cepat:</span>${PRESETS.map(([n], i) => html`<button class="btn btn-ghost btn-sm" type="button" data-preset="${i}">${n}</button>`)}${steps.length ? html`<button class="btn btn-ghost btn-sm" type="button" data-clear="1">Kosongkan</button>` : ''}</div>
      <div class="flow mt" id="flow" role="group" aria-label="Alur kerja">
        ${steps.map((_, i) => nodeHtml(i))}
        ${steps.length ? html`<div class="fl-cell"><button type="button" class="fl-node fl-end ${sel === 'fin' ? 'sel' : ''}" data-n="fin" data-s="idle" style="--p:0" aria-label="Selesai. Klik untuk mengatur nama file hasil."><span class="fl-fill"><svg class="fl-w w2" viewBox="0 0 240 12" preserveAspectRatio="none" aria-hidden="true"><path d="M0 8Q15 2 30 8T60 8T90 8T120 8T150 8T180 8T210 8T240 8V12H0Z"/></svg><svg class="fl-w w3" viewBox="0 0 240 12" preserveAspectRatio="none" aria-hidden="true"><path d="M0 9Q6 6 12 9T24 9T36 9T48 9T60 9T72 9T84 9T96 9T108 9T120 9T132 9T144 9T156 9T168 9T180 9T192 9T204 9T216 9T228 9T240 9V12H0Z"/></svg><svg class="fl-w" viewBox="0 0 240 12" preserveAspectRatio="none" aria-hidden="true"><path d="M0 9Q10 4 20 9T40 9T60 9T80 9T100 9T120 9T140 9T160 9T180 9T200 9T220 9T240 9V12H0Z"/></svg><span class="fl-bubs"><i class="fl-b b1"></i><i class="fl-b b2"></i><i class="fl-b b3"></i><i class="fl-b b4"></i><i class="fl-b b5"></i><i class="fl-b b6"></i><i class="fl-b b7"></i><i class="fl-b b8"></i></span></span><span class="fl-lab">SELESAI</button></span><span class="fl-cap" data-c="fin" aria-hidden="true"></span></div>` : ''}
        <div class="fl-addwrap"><button type="button" class="fl-add" id="flAdd" aria-haspopup="true" aria-expanded="${menuOpen}" aria-label="Tambah langkah">+</button>
          <div class="fl-menu" id="flMenu" role="menu" ${menuOpen ? '' : 'hidden'}>${Object.entries(STEPS).map(([k, v]) => html`<button type="button" role="menuitem" data-add="${k}"><b>${v.label}</b><span class="hint">${v.info}</span></button>`)}</div></div>
      </div>
      <div class="fl-smart" id="flSmart" hidden></div>
      ${steps.length ? '' : html`<p class="hint fl-empty">Alur masih kosong. Tekan <b>＋</b> untuk menambah langkah apa saja, dalam urutan yang Anda mau, atau pilih contoh cepat.</p>`}
      ${sel === 'fin' ? html`<div class="fl-detail" id="flDetail"><div class="fl-dhead"><b>Selesai — nama file hasil</b></div>
        <span class="hint">Atur nama file yang akan diunduh/disimpan. Berlaku untuk semua hasil alur ini.</span>
        <div class="fl-opt" id="flOpt">
          <div class="seg" role="group" aria-label="Mode nama"><button type="button" aria-pressed="${outCfg.mode === 'auto'}" data-om="auto">Otomatis</button><button type="button" aria-pressed="${outCfg.mode === 'custom'}" data-om="custom">Nama sendiri</button></div>
          ${outCfg.mode === 'custom' ? html`<div class="fl-grid"><label>Nama dasar<input class="input" data-o="nama" value="${outCfg.nama}" placeholder="kosong = pakai nama dari alur" maxlength="100"></label><label>Awalan<input class="input" data-o="awalan" value="${outCfg.awalan}" maxlength="40" placeholder="mis. 2026_"></label><label>Akhiran<input class="input" data-o="akhiran" value="${outCfg.akhiran}" maxlength="40" placeholder="mis. _final"></label></div>
          <label class="inl"><input type="checkbox" data-o="tanggal" ${outCfg.tanggal ? 'checked' : ''}> Tambahkan tanggal hari ini</label>
          <span class="hint">Bila hasil lebih dari satu file, diberi nomor: nama_1, nama_2, …</span>` : ''}
          <div>Contoh: <span class="fl-ex" id="flEx">${contohNama()}</span></div>
        </div></div>` : ''}
      ${cur ? html`<div class="fl-detail" id="flDetail"><div class="fl-dhead"><b>${sel + 1}. ${STEPS[cur.id].label}</b>
          <span class="mini-btns"><button type="button" data-mv="${sel}" data-d="-1" aria-label="Geser ke kiri" ${sel === 0 ? 'disabled' : ''}>${ico('up', { size: 14 })}</button><button type="button" data-mv="${sel}" data-d="1" aria-label="Geser ke kanan" ${sel === steps.length - 1 ? 'disabled' : ''}>${ico('down', { size: 14 })}</button><button type="button" data-rm="${sel}" aria-label="Hapus langkah">${ico('trash', { size: 14 })}</button></span></div>
          <span class="hint">${STEPS[cur.id].info}</span>${STEPS[cur.id].field ? html`<div class="pipe-field" data-i="${sel}">${raw(STEPS[cur.id].field(cur.p))}</div>` : ''}</div>` : (steps.length && sel !== 'fin' ? html`<p class="hint fl-empty">Klik sebuah kotak untuk mengatur, menggeser, atau menghapusnya.</p>` : '')}
      <div class="fl-status" id="flStatus" role="status" aria-live="polite"></div>`);
    smartDraw();
    if (ranState && !running) pvRestore(); else pvIdle();
  }
  /** Setelah selesai: pulihkan warna/isi kotak & pratinjau yang sedang dipilih (draw() membangun ulang DOM). */
  function pvRestore() {
    for (const [k, m] of Object.entries(nodeMem)) { const n = $n(k === 'fin' ? 'fin' : +k); if (!n) continue; n.dataset.s = m.s === 'run' ? 'done' : m.s; n.style.setProperty('--dur', '0s'); n.style.setProperty('--p', m.s === 'err' ? 0.5 : 1); if (m.cap) { const c = $c(k === 'fin' ? 'fin' : +k); if (c) { c.textContent = m.cap; c.title = m.cap; } } }
    if (pinI >= 0) $n(pinI)?.classList.add('pin');
    if (pinI === -2) $n('fin')?.classList.add('pin');
    if (pinI === -2 && finRows) pvFinal();
    else if (pinI >= 0 && snap[pinI]) pvShow(pinI);
    else if (liveI >= 0 && snap[liveI]) pvShow(liveI);
    else pvIdle();
  }
  function pvFinal() {
    const b = pvBody(); if (!b || !finRows) return; pvMode = 'fin';
    pvSub('Selesai · hasil akhir');
    const tot = finRows.reduce((n, r) => n + r.size, 0);
    setHtml(b, html`<div class="fl-chips"><span class="chip">${finRows.length} file hasil</span><span class="chip">${formatBytes(tot)}</span><span class="chip">dari ${finRows.awal} file asli</span></div><div class="fl-rep">${finRows.map((r) => html`<div class="fl-row ok"><span class="ic" aria-hidden="true">✓</span><span class="nm">${r.nama}</span><span class="st">${formatBytes(r.size)}</span></div>`)}</div><p class="hint">Klik kotak langkah mana pun untuk melihat hasil dan pratinjau langkah itu.</p>`);
  }

  // ---- pratinjau yang selaras dengan proses
  const pvBody = () => root.querySelector('#flPvBody');
  const pvSub = (t) => { const e = root.querySelector('#flPvSub'); if (e) e.textContent = t || ''; };
  function pvIdle() {
    const b = pvBody(); if (!b) return; pvMode = 'idle';
    pvSub('');
    setHtml(b, html`<div class="pv"><div class="pv-grid"><figure class="pv-side"><figcaption>Sebelum</figcaption><div class="pv-empty"><span class="hint">file asli</span></div></figure><figure class="pv-side pv-after"><figcaption>Sesudah</figcaption><div class="pv-empty"><span class="hint">hasil langkah</span></div></figure></div></div>${steps.length ? html`<p class="hint">Tekan <b>Jalankan semua langkah</b>. Di sini tampil apa yang sedang dikerjakan: laporan untuk Cek file &amp; Rapikan nama, atau pratinjau Sebelum/Sesudah untuk langkah lain. Setelah selesai, klik kotak mana pun untuk melihat hasil langkahnya.</p>` : html`<p class="hint">Pratinjau akan muncul di sini saat alur dijalankan.</p>`}`);
  }
  const ikon = { ok: '✓', warn: '⚠', bad: '✕' };
  function pvWork(i, msg) {
    const b = pvBody(); if (!b) return; pvMode = 'work';
    pvSub(`Langkah ${i + 1} · ${STEPS[opsRun?.[i]?.id || steps[i]?.id]?.label || ''}`);
    setHtml(b, html`<div class="fl-work"><span class="fl-drop" aria-hidden="true"></span><div><b>Sedang dikerjakan…</b><p class="hint">${msg || ''}</p></div></div>`);
  }
  const nomorChip = (n) => String(n).padStart(3, '0');
  /** Rincian penomoran: apa yang hilang, apa yang ganda, apa yang tanpa nomor. */
  function rincianHtml(a) {
    const nm = (x) => html`<code>${x}</code>`;
    return html`<div class="fl-detail">
      <div class="fl-sum"><b>${a.total}</b> file · nomor <b>${a.min === null ? '—' : nomorChip(a.min)} – ${a.maks === null ? '—' : nomorChip(a.maks)}</b> · <span class="${a.hilang.length ? 'bad' : 'ok'}">${a.hilang.length} hilang</span> · <span class="${a.duplikat.length ? 'bad' : 'ok'}">${a.duplikat.length} nomor ganda</span> · <span class="${a.tanpaNomor.length ? 'bad' : 'ok'}">${a.tanpaNomor.length} tanpa nomor</span></div>
      ${a.hilang.length ? html`<details open class="fl-sec miss"><summary>✕ Nomor hilang (${a.hilang.length})</summary><p class="fl-big">${a.hilangText}</p><p class="hint">Tidak ada file bernomor ini di antara 001 dan ${nomorChip(a.maks)}. Periksa apakah file belum diunggah atau salah ketik nomor.</p></details>` : ''}
      ${a.duplikat.length ? html`<details open class="fl-sec dup"><summary>⚠ Nomor ganda (${a.duplikat.length})</summary>${a.duplikat.map((d) => html`<div class="fl-dup"><b>${nomorChip(d.no)}</b> dipakai ${d.files.length} file: ${d.files.map((f) => nm(f))}</div>`)}<p class="hint">Dua file dengan nomor sama: pastikan mana yang benar, ganti nomor salah satunya.</p></details>` : ''}
      ${a.tanpaNomor.length ? html`<details open class="fl-sec dup"><summary>⚠ Tanpa nomor di awal nama (${a.tanpaNomor.length})</summary><div class="fl-dup">${a.tanpaNomor.map((f) => nm(f))}</div><p class="hint">File ini akan diurutkan di akhir (menurut abjad) saat digabung.</p></details>` : ''}
      ${a.bermasalah ? '' : html`<p class="fl-okline">✓ Nomor lengkap dari 001 sampai ${nomorChip(a.maks)}, tidak ada yang ganda, semua file bernomor.</p>`}
    </div>`;
  }
  let waitDec = null;
  /** Hentikan alur & minta keputusan pengguna. Mengembalikan 'go' atau 'stop'. */
  function pvDecide(i, a, plan, signal) {
    return new Promise((resolve) => {
      const b = pvBody(); if (!b) { resolve('go'); return; }
      pvMode = 'dec'; pinI = -1; liveI = i;
      pvSub(`Langkah ${i + 1} · Rapikan nama + cek nomor — MENUNGGU KEPUTUSAN`);
      const ch = plan.filter((q) => q.berubah);
      setHtml(b, html`<div class="fl-decide" role="alertdialog" aria-label="Penomoran bermasalah"><div class="fl-dhead"><span class="ic">⚠</span><div><b>Alur dihentikan sementara</b><p class="hint">Ada masalah penomoran. Periksa rincian di bawah sebelum melanjutkan — hasil gabungan bisa salah urut atau tidak lengkap.</p></div></div>
        ${rincianHtml(a)}
        <details class="fl-sec"><summary>Perubahan nama yang akan dilakukan (${ch.length})</summary><div class="fl-rep">${ch.length ? ch.map((q) => html`<div class="fl-row ok"><span class="nm"><s>${q.lama}</s><i>${q.baru}</i></span></div>`) : html`<p class="hint">Tidak ada nama yang perlu diubah.</p>`}</div></details>
        <div class="row mt"><button class="btn btn-primary" type="button" data-dec="go">Lanjutkan tetap</button><button class="btn btn-ghost" type="button" data-dec="stop">Hentikan — saya perbaiki file dulu</button></div></div>`);
      const fin = (v) => { waitDec = null; signal?.removeEventListener('abort', onAb); resolve(v); };
      const onAb = () => fin('stop');
      signal?.addEventListener('abort', onAb);
      waitDec = fin;
      b.closest('.panel')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  }
  function pvReport(i, rows, chips, detail) {
    const b = pvBody(); if (!b) return; pvMode = 'rep';
    pvSub(`Langkah ${i + 1} · ${STEPS[opsRun?.[i]?.id || steps[i]?.id]?.label || ''} — laporan pemeriksaan`);
    setHtml(b, html`${detail ? rincianHtml(detail) : ''}${chips?.length ? html`<div class="fl-chips">${chips.map((c) => html`<span class="chip ${c.k || ''}">${c.t}</span>`)}</div>` : ''}<div class="fl-rep">${rows.map((r) => html`<div class="fl-row ${r.k}"><span class="ic" aria-hidden="true">${ikon[r.k]}</span><span class="nm">${r.baru ? html`<s>${r.nama}</s><i>${r.baru}</i>` : r.nama}</span><span class="st">${r.st || ''}</span></div>`)}</div>`);
    const rep = b.querySelector('.fl-rep'); if (rep) rep.scrollTop = rep.scrollHeight;
  }
  async function pvCompare(i, s) {
    const b = pvBody(); if (!b) return;
    if (pvBusy) { pvPending = [i, s]; return; }
    pvBusy = true; const my = ++pvSeq;
    try {
      if (pvMode !== 'cmp') {
        pvMode = 'cmp';
        setHtml(b, html`<div class="pv"><div class="pv-grid"><figure class="pv-side"><figcaption>Sebelum</figcaption><div data-i></div></figure><figure class="pv-side pv-after"><figcaption>Sesudah</figcaption><div data-o></div></figure></div><p class="hint" data-n></p></div>`);
      }
      pvSub(`Langkah ${i + 1} · ${STEPS[opsRun?.[i]?.id || steps[i]?.id]?.label || ''}`);
      const ld = (x) => ({ name: x.name, size: x.size ?? x.data.byteLength, data: x.data.byteLength ? x.data.slice() : x.data, mime: x.mime || '', meta: x.meta });
      await Promise.all([sideIn.load(b.querySelector('[data-i]'), { ...ld(s.before), plain: s.plain }), sideOut.load(b.querySelector('[data-o]'), { ...ld(s.after), plain: s.plain || (s.after.size ?? 0) > 3e6 })]);
      if (my === pvSeq) { const n = b.querySelector('[data-n]'); if (n) n.textContent = s.note || ''; }
    } catch { if (pvMode === 'cmp') { const n = b.querySelector('[data-n]'); if (n) n.textContent = 'Pratinjau halaman tidak bisa ditampilkan untuk berkas ini.'; } }
    pvBusy = false;
    if (pvPending) { const [pi, ps] = pvPending; pvPending = null; if (pi === liveI || pi === pinI) pvCompare(pi, ps); }
  }
  /** Simpan hasil langkah; tampilkan bila langkah itu yang sedang diikuti. */
  function pvPut(i, snapItem) {
    if (snapItem.t === 'cmp') {
      const besar = (x) => (x.size ?? x.data?.byteLength ?? 0) > 3e6;
      snapItem.plain = !snapItem.final && (besar(snapItem.before) || !isPdf(snapItem.before.name)) || (snapItem.final && besar(snapItem.before));
      if (!snapItem.final) { // simpan contoh terbaik (file kecil agar bisa dirender) untuk dilihat lagi saat kotak diklik
        if (!contoh[i] || (!snapItem.plain && contoh[i].plain)) contoh[i] = snapItem;
        // jangan membanjiri halaman dengan render saat proses berjalan
        const dt = Date.now() - pvLast;
        if (dt < 1600) { snap[i] = snapItem; clearTimeout(pvTimer); pvTimer = setTimeout(() => { if (pinI >= 0 ? pinI === i : liveI === i) { pvLast = Date.now(); pvShow(i); } }, 1600 - dt); return; }
        pvLast = Date.now();
      }
    }
    snap[i] = snapItem;
    if (pinI >= 0 ? pinI === i : liveI === i) pvShow(i);
  }
  function pvShow(i) {
    const s = snap[i]; if (!s) { pvWork(i, 'menunggu giliran…'); return; }
    if (s.t === 'rep') pvReport(i, s.rows, s.chips, s.detail); else if (s.t === 'cmp') pvCompare(i, s); else pvWork(i, s.msg);
  }
  let opsRun = null;

  // ---- pembaruan visual saat berjalan (tanpa menggambar ulang agar transisi air tetap halus)
  const $n = (k) => host()?.querySelector(`.fl-node[data-n="${k}"]`);
  const $c = (k) => host()?.querySelector(`.fl-cap[data-c="${k}"]`);
  const $a = (i) => host()?.querySelector(`.fl-arrow[data-a="${i}"]`);
  const status = (t, cls = '') => { const e = host()?.querySelector('#flStatus'); if (e) { e.textContent = t; e.className = 'fl-status ' + cls; } };
  let nodeMem = {};
  const setNode = (k, s, p, cap, dur) => {
    nodeMem[k] = { ...(nodeMem[k] || {}), s, ...(cap != null ? { cap } : {}) };
    const n = $n(k); if (!n) return;
    n.dataset.s = s;
    if (p != null) { n.style.setProperty('--dur', (dur ?? 0.8) + 's'); n.style.removeProperty('--ease'); n.style.setProperty('--p', p); }
    if (cap != null) { const c = $c(k); if (c) { c.textContent = cap; c.title = cap; } }
  };
  const visP = (n) => { try { const f = n.querySelector('.fl-fill'); const m = new DOMMatrix(getComputedStyle(f).transform); return 1 - m.m42 / (f.offsetHeight || 1); } catch { return 0; } };
  /** Air merayap pelan menuju ~92% memakai transisi CSS (jalan di compositor, tetap mulus walau proses berat memblokir halaman). */
  const creep = (i) => { const n = $n(i); if (!n || n.dataset.s === 'done') return; n.style.setProperty('--dur', '16s'); n.style.setProperty('--ease', 'cubic-bezier(.1,.72,.25,1)'); n.style.setProperty('--p', 0.92); };
  const gerak = () => !gerakMati();
  const ui = {
    hold: (i, on) => { const n = $n(i); if (n) n.dataset.s = on ? 'warn' : 'run'; },
    start: async (i) => {
      setNode(i, 'run', 0.2, 'Mulai…', 0.55);
      $n(i)?.scrollIntoView?.({ block: 'nearest', inline: 'center', behavior: gerak() ? 'smooth' : 'auto' });
      await raf2(); creep(i);
    },
    prog: (i, p, msg) => {
      const n = $n(i); if (!n) return;
      if (msg) { const c = $c(i); if (c) { c.textContent = msg; c.title = msg; } }
      const target = Math.min(0.94, p * 0.94);
      if (target > visP(n) + 0.04) { // kemajuan nyata melampaui perkiraan: naikkan, lalu lanjut merayap
        n.style.setProperty('--dur', '.7s'); n.style.removeProperty('--ease'); n.style.setProperty('--p', target);
        clearTimeout(creepT); creepT = setTimeout(() => creep(i), 650);
      }
    },
    warn: async (i, msg) => { const n = $n(i); if (!n) return; n.dataset.s = 'warn'; const c = $c(i); if (c) { c.textContent = '⚠ ' + msg; c.title = msg; } status(`Langkah ${i + 1}: ${msg}`, 'warn'); if (gerak()) await tidur(900); n.dataset.s = 'run'; },
    done: async (i, cap, last) => {
      clearTimeout(creepT);
      setNode(i, 'done', 1, cap, 0.9);
      await raf2();
      if (gerak()) await tidur(880);
      const a = $a(i); if (a) a.classList.add('on');
      if (gerak() && !last) await tidur(460);
    },
    err: (i, msg) => { setNode(i, 'err', null, '✕ ' + msg); status(msg, 'err'); },
  };

  return mountTool(root, {
    overline: 'Fitur Spesial', title: ['', 'Alur kerja', ' berantai'], icon: 'merge', runLabel: 'Jalankan semua langkah', history: 'Alur kerja berantai', zipName: 'alur_kerja.zip',
    intro: 'Susun alur sendiri: mulai dari kosong, tekan ＋ untuk menambah langkah apa saja dalam urutan bebas (mis. Cek file → Ubah ke PDF → Gabung → Kompres), lalu jalankan. Tiap langkah terisi seperti air sampai 100% dan menampilkan infonya. File asli tidak diubah.',
    pickTitle: 'Pilih file yang akan diproses', optTitle: 'Susun alur & jalankan',
    exts: SEMUA, multi: true, preview: false,
    sideHtml: '<div class="fl-pv" id="flPv"><div class="fl-pv-head"><h3>Pratinjau langkah</h3><span class="hint" id="flPvSub"></span><button class="btn btn-ghost btn-sm" type="button" data-edit hidden>Edit alur</button></div><div class="fl-pv-body" id="flPvBody"></div></div>',
    cleanup: () => { sideIn.free(); sideOut.free(); },
    options: () => html`<div id="pipe"></div>`,
    afterOptions: (r) => {
      draw();
      r.addEventListener('click', (e) => {
        const t = e.target;
        if (t.closest('[data-edit]')) { draw(); return; }
        const dc = t.closest('[data-dec]'); if (dc && waitDec) { waitDec(dc.dataset.dec); return; }
        if (waitDec) return;
        const pn = t.closest('.fl-node[data-n]');
        if (pn && (running || ranState) && pn.dataset.n !== 'fin') {
          const i = +pn.dataset.n; if (!snap[i]) return;
          pinI = (pinI === i && running) ? -1 : i;
          r.querySelectorAll('.fl-node.pin').forEach((x) => x.classList.remove('pin')); if (pinI >= 0) pn.classList.add('pin');
          pvShow(pinI >= 0 ? pinI : (liveI >= 0 ? liveI : i)); return;
        }
        if (t.closest('[data-smart-apply]')) { const o = optimal(steps); steps = o.steps; sel = -1; smartMsg = 'Urutan dioptimalkan: Kompres sebelum Gabung.'; draw(); return; }
        if (running) return;
        const addb = t.closest('#flAdd');
        if (addb) { menuOpen = !menuOpen; const m = r.querySelector('#flMenu'); m.hidden = !menuOpen; addb.setAttribute('aria-expanded', menuOpen); if (menuOpen) m.querySelector('button')?.focus(); return; }
        const ad = t.closest('[data-add]'); if (ad) { steps.push(clone(ad.dataset.add)); sel = steps.length - 1; menuOpen = false; draw(); return; }
        if (menuOpen && !t.closest('.fl-addwrap')) { menuOpen = false; r.querySelector('#flMenu').hidden = true; r.querySelector('#flAdd').setAttribute('aria-expanded', 'false'); }
        const pre = t.closest('[data-preset]'); if (pre) { steps = PRESETS[+pre.dataset.preset][1].map(([id]) => clone(id)); sel = -1; draw(); return; }
        if (t.closest('[data-clear]')) { steps = []; sel = -1; draw(); return; }
        const om = t.closest('[data-om]'); if (om) { outCfg.mode = om.dataset.om; draw(true); return; }
        const nd = t.closest('.fl-node[data-n]'); if (nd && nd.dataset.n === 'fin') { sel = sel === 'fin' ? -1 : 'fin'; if (ranState && !running) pinI = -2; draw(true); return; }
        if (nd && nd.dataset.n !== 'fin') { sel = sel === +nd.dataset.n ? -1 : +nd.dataset.n; draw(true); return; }
        const rm = t.closest('[data-rm]'); if (rm) { steps.splice(+rm.dataset.rm, 1); sel = Math.min(sel, steps.length - 1); draw(); return; }
        const mv = t.closest('[data-mv]');
        if (mv) { const i = +mv.dataset.mv, j = i + +mv.dataset.d; if (steps[j]) { [steps[i], steps[j]] = [steps[j], steps[i]]; sel = j; draw(); } }
      });
      r.addEventListener('keydown', (e) => { if (e.key === 'Escape' && menuOpen) { menuOpen = false; r.querySelector('#flMenu').hidden = true; r.querySelector('#flAdd').setAttribute('aria-expanded', 'false'); r.querySelector('#flAdd').focus(); } });
      r.addEventListener('change', (e) => {
        if (e.target.closest('[data-smart-auto]')) { smartOn = e.target.checked; return; }
        const o = e.target.closest('#flOpt input[type=checkbox][data-o]'); if (o) { outCfg.tanggal = o.checked; const ex = r.querySelector('#flEx'); if (ex) ex.textContent = contohNama(); return; }
        const f = e.target.closest('.pipe-field [data-k]'); if (!f) return;
        steps[+f.closest('.pipe-field').dataset.i].p[f.dataset.k] = f.value;
      });
      r.addEventListener('input', (e) => {
        const o = e.target.closest('#flOpt [data-o]');
        if (o) { outCfg[o.dataset.o] = o.type === 'checkbox' ? o.checked : o.value; const ex = r.querySelector('#flEx'); if (ex) ex.textContent = contohNama(); const c = r.querySelector('.fl-cap[data-c="fin"]'); if (c) c.textContent = outCfg.mode === 'custom' ? 'nama: ' + (bersih(outCfg.nama) || 'sendiri') : 'nama: otomatis'; return; }
        const f = e.target.closest('.pipe-field input[data-k]'); if (f) steps[+f.closest('.pipe-field').dataset.i].p[f.dataset.k] = f.value;
      });
    },
    onReset: () => { resetSt(); sel = -1; running = false; smartMsg = ''; draw(); },
    onSelect: (sel2) => { selItems = sel2; smartDraw(); },
    read: () => { smartMsg = ''; if (smartOn && berat()) { const o = optimal(steps); if (o.changed) { steps = o.steps; sel = -1; smartMsg = 'Urutan dioptimalkan otomatis: Kompres dijalankan sebelum Gabung (hasil akhir sama, memori jauh lebih hemat).'; draw(); } } return { steps: steps.map((s) => ({ id: s.id, p: { ...s.p } })), out: { ...outCfg } }; },
    validate: (o, sel2) => {
      if (!o.steps.length) throw new P.PdfError('Alur masih kosong. Tekan ＋ untuk menambah langkah.');
      let semuaPdf = sel2.every((f) => isPdf(f.name));
      o.steps.forEach((s, i) => {
        if (STEPS[s.id].perlu && !semuaPdf) throw new P.PdfError(`Langkah ${i + 1} (${STEPS[s.id].label}) butuh PDF, tetapi ada file non-PDF. Tambahkan “Ubah semua ke PDF” sebelumnya.`);
        if (STEPS[s.id].jadi) semuaPdf = true;
      });
      if (o.steps.some((s) => s.id === 'watermark' && !String(s.p.teks).trim())) throw new P.PdfError('Isi teks watermark.');
    },
    confirmTitle: (sel2, o) => `Jalankan ${o.steps.length} langkah pada ${sel2.length} file?`,
    run: async ({ items, opts, buf, signal, onProgress }) => {
      running = true; sel = -1; draw(); // tampilan bersih: semua kotak kosong
      opsRun = opts.steps;
      host()?.classList.add('running'); root.querySelector('#flow')?.classList.add('running');
      let si = 0;
      try {
        // Hemat memori: file TIDAK dimuat sekaligus. Tiap dokumen hanya menyimpan rujukan (src) ke file di disk; byte dibaca saat dibutuhkan lalu dilepas.
        let docs = items.map((f) => ({ name: f.name, size: f.size, mime: f.file?.type || '', src: f }));
        const muat = async (d) => d.data || new Uint8Array(await buf(d.src));
        const lihat = (d, b) => ({ name: d.name, mime: d.mime, size: b.byteLength, data: b.byteLength > 3e6 ? new Uint8Array(0) : b });
        const jaga = async () => { await tidur(0); if (!memTinggi()) return; await tidur(120); if (memTinggi(0.92)) throw new P.PdfError('Memori browser hampir habis. Kurangi jumlah file per proses (mis. bagi dua kelompok), atau tutup tab lain lalu coba lagi.'); };
        const notes = [];
        const total = opts.steps.length;
        for (si = 0; si < total; si++) {
          const s = opts.steps[si], lab = STEPS[s.id].label;
          const cek = () => { if (signal.aborted) throw new P.PdfError('Dibatalkan.'); };
          const prog = (k, n, msg) => { const f = n ? k / n : 0; onProgress((si + f) / total, `Langkah ${si + 1}/${total} · ${lab}`); ui.prog(si, f, msg || `${Math.round(f * 100)}%`); if (msg) status(`Langkah ${si + 1}/${total} · ${lab} — ${msg}`); };
          liveI = si; pinI = -1; host()?.querySelectorAll('.fl-node.pin').forEach((x) => x.classList.remove('pin')); snap[si] = { t: 'work', msg: 'memulai…' }; pvWork(si, 'memulai…');
          await ui.start(si); status(`Langkah ${si + 1}/${total} · ${lab} — memulai…`);
          let cap = ''; const warns = [];
          await tidur(0);
          if (s.id === 'cek') {
            const ok = [], bad = [], rows = [];
            for (let i = 0; i < docs.length; i++) {
              cek(); await tidur(0); prog(i, docs.length, `memeriksa ${docs[i].name} (${i + 1}/${docs.length})`);
              const m = await cekBerkas({ name: docs[i].name, data: await muat(docs[i]) }); await jaga(); if (m) bad.push(`${docs[i].name}: ${m}`); else ok.push(docs[i]);
              rows.push({ k: m ? 'bad' : 'ok', nama: docs[i].name, st: m || formatBytes(docs[i].size) });
              pvPut(si, { t: 'rep', rows: [...rows], chips: [{ t: `${i + 1}/${docs.length} diperiksa` }, { t: `${ok.length} baik` }, ...(bad.length ? [{ t: `${bad.length} bermasalah`, k: 'miss' }] : [])] });
              if (docs.length < 40 && gerak()) await tidur(120);
            }
            if (!ok.length) throw new P.PdfError(`Semua file bermasalah — ${bad.slice(0, 3).join('; ')}.`);
            docs = ok; cap = `${ok.length} file baik`;
            if (bad.length) { warns.push(`${bad.length} file dilewati (${bad[0]})`); notes.push(`Cek: dilewati — ${bad.join('; ')}.`); cap += `, ${bad.length} dilewati`; } else notes.push(`Cek: ${ok.length} file baik.`);
          } else if (s.id === 'rapikan') {
            prog(0, 1, 'menyusun nama baru…');
            const plan = rencanaRename(docs.map((d) => d.name));
            const byName = new Map(docs.map((d) => [d.name, d]));
            const baru = plan.map((p) => ({ ...byName.get(p.lama), name: p.baru }));
            const a = analisisNomor(docs.map((d) => d.name));
            const rin = analisisRinci(docs.map((d) => d.name));
            if (s.p.berhenti !== 'lanjut' && rin.bermasalah) {
              await ui.warn(si, `ada masalah nomor — alur dihentikan (${rin.hilang.length} hilang, ${rin.duplikat.length} ganda, ${rin.tanpaNomor.length} tanpa nomor)`);
              status(`Berhenti di langkah ${si + 1}: menunggu keputusan Anda di panel Hasil / Pratinjau.`, 'warn');
              ui.hold(si, true); sfx.cue('error');
              const kep = await pvDecide(si, rin, plan, signal);
              ui.hold(si, false);
              if (kep === 'stop') throw new P.PdfError(signal.aborted ? 'Dibatalkan.' : `Dihentikan di langkah Rapikan nama: ${rin.hilang.length ? `nomor hilang ${rin.hilangText}` : ''}${rin.duplikat.length ? `${rin.hilang.length ? '; ' : ''}nomor ganda ${rin.duplikat.map((d) => nomorChip(d.no)).join(', ')}` : ''}${rin.tanpaNomor.length ? `${rin.hilang.length || rin.duplikat.length ? '; ' : ''}${rin.tanpaNomor.length} file tanpa nomor` : ''}. Perbaiki file lalu jalankan lagi.`);
              pvMode = ''; status(`Langkah ${si + 1}: dilanjutkan tetap atas keputusan Anda.`, 'warn');
            }
            docs = baru;
            const ch = plan.filter((p) => p.berubah).length;
            const mk = `${a.hilang.length ? `nomor hilang: ${daftar3(a.hilang)}` : ''}${a.duplikat.length ? `${a.hilang.length ? '; ' : ''}nomor ganda: ${daftar3(a.duplikat)}` : ''}`;
            notes.push(`Rapikan: ${ch} nama diubah${mk ? `; ${mk}` : ''}${a.tanpaNomor ? `; ${a.tanpaNomor} tanpa nomor` : ''}.`);
            cap = `${ch} nama diubah`; if (mk) warns.push(mk);
            pvPut(si, { t: 'rep', detail: rin, rows: plan.map((q) => ({ k: 'ok', nama: q.lama, baru: q.berubah ? q.baru : '', st: q.berubah ? 'diubah' : 'sudah rapi' })), chips: [{ t: `${ch} nama diubah` }, ...(a.hilang.length ? [{ t: `nomor hilang: ${daftar3(a.hilang)}`, k: 'miss' }] : []), ...(a.duplikat.length ? [{ t: `nomor ganda: ${daftar3(a.duplikat)}`, k: 'dup' }] : []), ...(a.tanpaNomor ? [{ t: `${a.tanpaNomor} tanpa nomor`, k: 'dup' }] : []), ...(!mk && !a.tanpaNomor ? [{ t: 'nomor lengkap, tidak ada yang hilang/ganda' }] : [])] });
          } else if (s.id === 'topdf') {
            const out = []; const used = new Set(docs.filter((d) => isPdf(d.name)).map((d) => d.name.toLowerCase())); let n = 0;
            for (let i = 0; i < docs.length; i++) {
              cek(); await tidur(0); const d = docs[i]; prog(i, docs.length, `${isPdf(d.name) ? 'melewati' : 'mengubah'} ${d.name} (${i + 1}/${docs.length})`);
              if (isPdf(d.name)) { out.push(d); continue; }
              let r; try { r = await keBerkasPdf(new File([await muat(d)], d.name, { type: d.mime }), { signal }); } catch (e) { if (e instanceof O.OfficeError) throw new P.PdfError(e.message); throw e; }
              if (r.diganti) warns.push(`${r.diganti} karakter di ${d.name} diganti “?”`);
              const nama = namaUnik(`${splitExt(d.name).stem}.pdf`, used); used.add(nama.toLowerCase());
              out.push({ name: nama, data: r.bytes, size: r.bytes.byteLength, mime: 'application/pdf' }); n++; await jaga();
              pvPut(si, { t: 'cmp', before: lihat(d, await muat(d)), after: lihat(out[out.length - 1], out[out.length - 1].data), note: `${i + 1}/${docs.length} · ${d.name} → ${nama}${r.setia === false ? ' (tampilan isi, bukan tata letak asli)' : ''}` });
            }
            docs = out; cap = `${n} diubah ke PDF`;
          } else if (s.id === 'merge') {
            const urut = s.p.urut === 'nomor' ? urutkanByNomor(docs, (d) => d.name) : docs;
            prog(0, 1, `menggabungkan ${urut.length} file…`); pvPut(si, { t: 'work', msg: `menggabungkan ${urut.length} file: ${urut.slice(0, 4).map((d) => d.name).join(', ')}${urut.length > 4 ? ', …' : ''}` });
            const r = await P.gabungPdf(urut.map((d) => ({ name: d.name, buffer: () => muat(d) })), { signal, onProgress: (p) => prog(p, 1, `menggabungkan ${urut.length} file… ${Math.round(p * 100)}%`) });
            docs = [{ name: 'gabungan.pdf', data: r.bytes, size: r.bytes.byteLength, mime: 'application/pdf' }];
            notes.push(`Gabung: ${urut.length} file → ${r.pages} halaman.`); cap = `${r.pages} halaman`;
            let after = lihat(docs[0], docs[0].data), note = `${urut.length} file digabung menjadi ${r.pages} halaman (kiri: file pertama, kanan: hasil gabungan).`;
            if (docs[0].size > 3e6) { // hasil besar tidak dirender: buat contoh kecil dari beberapa file pertama agar tetap ada pratinjau
              const kecil = urut.filter((d) => d.size <= 1.5e6).slice(0, 3);
              if (kecil.length) { try { const sm = await P.gabungPdf(kecil.map((d) => ({ name: d.name, buffer: () => muat(d) })), { signal }); after = lihat({ name: 'gabungan (contoh).pdf', mime: 'application/pdf' }, sm.bytes); note = `${urut.length} file digabung menjadi ${r.pages} halaman (${formatBytes(docs[0].size)}). Pratinjau memakai contoh: gabungan ${kecil.length} file pertama.`; } catch { /* tetap teks */ } }
            }
            pvPut(si, { t: 'cmp', before: lihat(urut[0], await muat(urut[0])), after, note });
          } else {
            const out = []; let hemat = 0, tdk = 0;
            for (let i = 0; i < docs.length; i++) {
              cek(); await tidur(0); const d = docs[i]; const d0 = await muat(d); let data = d0; prog(i, docs.length, `${lab}: ${d.name} (${i + 1}/${docs.length})`);
              if (s.id === 'compress') {
                const b = s.p.level === 'struktur' ? await P.kompresStruktur(d0, d.name) : await kompresGambar(d0.buffer.slice(d0.byteOffset, d0.byteOffset + d0.byteLength), d.name, PRESET_KOMPRES[s.p.level], { signal });
                if (b.byteLength < d0.byteLength) { notes.push(`Kompres ${d.name}: ${formatBytes(d0.byteLength)} → ${formatBytes(b.byteLength)}.`); hemat += d0.byteLength - b.byteLength; data = b; }
                else { notes.push(`Kompres ${d.name}: tidak lebih kecil, file dipertahankan.`); tdk++; warns.push(`${d.name} sudah optimal, tidak lebih kecil`); }
              } else if (s.id === 'pagenum') data = await P.nomorHalaman(d0, d.name, { posisi: s.p.posisi });
              else if (s.id === 'watermark') data = await P.watermarkTeks(d0, d.name, { teks: s.p.teks });
              else if (s.id === 'rotate') data = await P.putarHalaman(d0, d.name, { derajat: +s.p.derajat });
              else if (s.id === 'cleanmeta') data = await P.setMetadata(d0, d.name, { bersihkan: true });
              out.push({ name: d.name, mime: d.mime, size: data.byteLength, data }); await jaga();
              pvPut(si, { t: 'cmp', before: lihat(d, d0), after: lihat(d, data), note: `${i + 1}/${docs.length} · ${d.name}${s.id === 'compress' ? `: ${formatBytes(d0.byteLength)} → ${formatBytes(data.byteLength)}` : ''}` });
            }
            docs = out; cap = s.id === 'compress' ? (hemat ? `hemat ${formatBytes(hemat)}` : 'sudah optimal') : `${docs.length} file`;
          }
          if (warns.length) await ui.warn(si, warns[0] + (warns.length > 1 ? ` (+${warns.length - 1})` : ''));
          if (contoh[si]) pvPut(si, { ...contoh[si], final: true, plain: undefined, note: `Hasil: ${cap}. ${contoh[si].note || ''}` });
          await ui.done(si, cap, false);
          status(`Langkah ${si + 1}/${total} · ${lab} selesai — ${cap}`);
        }
        const asliNama = items.map((f) => f.name);
        docs = namai(docs, asliNama);
        setNode('fin', 'done', 1, `${docs.length} file: ${docs[0].name}${docs.length > 1 ? ' …' : ''}`); ranState = true; root.querySelector('[data-edit]')?.removeAttribute('hidden');
        status(`Semua ${total} langkah selesai — ${docs.length} file hasil.`, 'ok');
        finRows = docs.map((d) => ({ nama: d.name, size: d.size ?? d.data?.byteLength ?? 0 })); finRows.awal = items.length;
        const hasil = []; for (const d of docs) hasil.push(await muat(d));
        return docs.map((d, i) => ({ name: d.name, bytes: hasil[i], mime: isPdf(d.name) ? 'application/pdf' : d.mime || undefined, meta: i === 0 ? notes.join(' ').slice(0, 600) : undefined }));
      } catch (e) {
        if (signal.aborted) { ui.err(si, 'Dibatalkan'); } else ui.err(si, e.message || 'Gagal');
        throw e;
      } finally { running = false; ranState = true; root.querySelector('[data-edit]')?.removeAttribute('hidden'); root.querySelector('#flow')?.classList.remove('running'); }
    },
  });
}
