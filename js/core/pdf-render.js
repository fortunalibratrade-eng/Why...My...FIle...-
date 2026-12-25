/**
 * Render halaman PDF ke JPEG dengan pdf.js (dimuat malas, hanya saat dipakai).
 * Dipakai untuk "Kompres PDF — mode gambar".
 */
import { tick } from './utils.js';
import { PdfError, pdfDariJpeg } from './pdf-ops.js';

const DIR = new URL('../../assets/vendor/pdfjs/', import.meta.url).href;
let pdfjsPromise;
export function muatPdfjs() {
  pdfjsPromise ??= import('../../assets/vendor/pdfjs/pdf.min.js').then((m) => {
    m.GlobalWorkerOptions.workerSrc = DIR + 'pdf.worker.min.js';
    return m;
  });
  return pdfjsPromise;
}

/** 1 satuan viewport = 1 pt = 1/72 inci. */
export const PRESET_KOMPRES = {
  screen: { label: 'Tinggi', ket: '≈72 dpi · file paling kecil', scale: 1.0, quality: 0.5 },
  ebook: { label: 'Sedang', ket: '≈150 dpi · seimbang', scale: 2.0, quality: 0.68 },
  printer: { label: 'Rendah', ket: '≈216 dpi · kualitas terbaik', scale: 3.0, quality: 0.82 },
};
const MAKS_PIKSEL = 14_000_000; // batas aman memori kanvas per halaman

const blobJpeg = (canvas, q) =>
  new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('Gagal membuat JPEG'))), 'image/jpeg', q));

export async function kompresGambar(buffer, nama, preset, { onProgress, signal } = {}) {
  const pdfjs = await muatPdfjs();
  let task, doc;
  try {
    task = pdfjs.getDocument({
      data: new Uint8Array(buffer.slice(0)), // salinan: pdf.js memindahkan buffer ke worker
      isEvalSupported: false,
      wasmUrl: DIR + 'wasm/',
      standardFontDataUrl: DIR + 'standard_fonts/',
      cMapUrl: DIR + 'cmaps/',
      cMapPacked: true,
      iccUrl: DIR + 'iccs/',
    });
    doc = await task.promise;
  } catch (e) {
    await task?.destroy?.().catch?.(() => {});
    if (e?.name === 'PasswordException') throw new PdfError(`"${nama}" dilindungi kata sandi.`);
    throw new PdfError(`"${nama}" bukan PDF yang valid atau rusak.`);
  }
  const halaman = [];
  const canvas = document.createElement('canvas');
  try {
    for (let i = 1; i <= doc.numPages; i++) {
      if (signal?.aborted) throw new PdfError('Dibatalkan.');
      const page = await doc.getPage(i);
      const v1 = page.getViewport({ scale: 1 });
      const s = Math.min(preset.scale, Math.sqrt(MAKS_PIKSEL / (v1.width * v1.height)));
      const vp = page.getViewport({ scale: s });
      canvas.width = Math.max(1, Math.floor(vp.width));
      canvas.height = Math.max(1, Math.floor(vp.height));
      const ctx = canvas.getContext('2d', { alpha: false });
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, canvas, viewport: vp }).promise;
      const blob = await blobJpeg(canvas, preset.quality);
      halaman.push({ jpeg: new Uint8Array(await blob.arrayBuffer()), width: v1.width, height: v1.height });
      page.cleanup();
      onProgress?.(i / doc.numPages * 0.9, `Halaman ${i}/${doc.numPages}`);
      await tick();
    }
  } finally {
    canvas.width = canvas.height = 0;
    await task.destroy();
  }
  return pdfDariJpeg(halaman, { onProgress: (p) => onProgress?.(0.9 + p * 0.1, 'Menyusun PDF…') });
}

// ======================================================================
// Sesi baca PDF (pratinjau, PDF→gambar, PDF→teks)
// ======================================================================
/** Buka PDF dengan pdf.js. Panggil `.destroy()` setelah selesai. */
export async function bukaPdf(buffer, nama) {
  const pdfjs = await muatPdfjs();
  let task, doc;
  try {
    task = pdfjs.getDocument({
      data: new Uint8Array(buffer.slice(0)), isEvalSupported: false,
      wasmUrl: DIR + 'wasm/', standardFontDataUrl: DIR + 'standard_fonts/', cMapUrl: DIR + 'cmaps/', cMapPacked: true, iccUrl: DIR + 'iccs/',
    });
    doc = await task.promise;
  } catch (e) {
    await task?.destroy?.().catch?.(() => {});
    if (e?.name === 'PasswordException') throw new PdfError(`"${nama}" dilindungi kata sandi.`);
    throw new PdfError(`"${nama}" bukan PDF yang valid atau rusak.`);
  }
  const canvas = document.createElement('canvas');
  return {
    numPages: doc.numPages,
    /** Render halaman ke Blob. `lebarMaks` membatasi lebar piksel (untuk thumbnail). */
    async halamanBlob(n, { scale = 1, format = 'image/jpeg', quality = 0.9, lebarMaks = 0 } = {}) {
      const page = await doc.getPage(n);
      const v1 = page.getViewport({ scale: 1 });
      let s = scale;
      if (lebarMaks) s = lebarMaks / v1.width;
      s = Math.min(s, Math.sqrt(MAKS_PIKSEL / (v1.width * v1.height)));
      const vp = page.getViewport({ scale: s });
      canvas.width = Math.max(1, Math.floor(vp.width));
      canvas.height = Math.max(1, Math.floor(vp.height));
      const ctx = canvas.getContext('2d', { alpha: false });
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, canvas, viewport: vp }).promise;
      page.cleanup();
      return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('Gagal membuat gambar'))), format, quality));
    },
    /** Segmen teks per baris dengan posisi x (untuk menebak kolom tabel). */
    async segmenBaris(n) {
      const page = await doc.getPage(n);
      const tc = await page.getTextContent(); const its = [];
      for (const it of tc.items) {
        if (!('str' in it) || !it.str.trim() || !it.transform) continue;
        const sz = Math.hypot(it.transform[0], it.transform[1]) || 10;
        its.push({ s: it.str, x: it.transform[4], y: it.transform[5], w: it.width || it.str.length * sz * 0.5, sz });
      }
      page.cleanup();
      its.sort((a, b) => b.y - a.y || a.x - b.x);
      const lines = [];
      for (const it of its) { const l = lines.find((q) => Math.abs(q.y - it.y) <= Math.max(2, it.sz * 0.3)); if (l) l.it.push(it); else lines.push({ y: it.y, it: [it] }); }
      lines.sort((a, b) => b.y - a.y);
      return lines.map((l) => {
        l.it.sort((a, b) => a.x - b.x); const seg = [];
        for (const it of l.it) {
          const p = seg[seg.length - 1];
          if (p && it.x - (p.x + p.w) < it.sz * 0.7) { p.s += (it.x - (p.x + p.w) > it.sz * 0.12 ? ' ' : '') + it.s; p.w = it.x + it.w - p.x; }
          else seg.push({ s: it.s, x: it.x, w: it.w });
        }
        seg.forEach((g) => { g.s = g.s.trim(); });
        return seg;
      });
    },
    async teks(n) {
      const page = await doc.getPage(n);
      const tc = await page.getTextContent();
      let out = '', lastY = null;
      for (const it of tc.items) {
        if (!('str' in it)) continue;
        const y = it.transform?.[5];
        if (lastY !== null && y !== undefined && Math.abs(y - lastY) > 2) out += '\n';
        out += it.str;
        if (it.hasEOL) out += '\n';
        lastY = y;
      }
      page.cleanup();
      return out.replace(/\n{3,}/g, '\n\n').trim();
    },
    /**
     * Ekstrak tata letak satu halaman untuk konversi PDF→Word "persis":
     * teks per baris (posisi, ukuran, huruf tebal/miring, warna) + gambar latar berisi semua yang BUKAN teks
     * (gambar, garis, kotak, warna latar) dirender dengan operasi teks disaring.
     */
    async layoutHalaman(n, { dpi = 144, gambarSaja = false } = {}) {
      const pdfjs = await muatPdfjs();
      const page = await doc.getPage(n);
      const vp1 = page.getViewport({ scale: 1 });
      const W = vp1.width, H = vp1.height;
      const opl = await page.getOperatorList();
      const O = pdfjs.OPS; const TXT = new Set([O.showText, O.showSpacedText, O.nextLineShowText, O.nextLineSetSpacingShowText]);
      const skip = new Set(); opl.fnArray.forEach((f, i) => { if (TXT.has(f)) skip.add(i); });
      let tc = { items: [], styles: {} };
      try { tc = await page.getTextContent(); } catch { /* halaman tanpa teks terbaca */ }
      const finfo = {};
      for (const [id, st] of Object.entries(tc.styles || {})) {
        let f = null; try { f = page.commonObjs.has(id) ? page.commonObjs.get(id) : null; } catch { /* belum siap */ }
        const nm = f?.name || ''; finfo[id] = { family: st.fontFamily || '', name: nm, bold: !!f?.bold || /bold|black|heavy|semibold|demi/i.test(nm), italic: !!f?.italic || /italic|oblique/i.test(nm) };
      }
      const sc = Math.min(dpi / 72, Math.sqrt(MAKS_PIKSEL / (W * H)));
      const vp = page.getViewport({ scale: sc });
      const cw = Math.max(1, Math.floor(vp.width)), ch = Math.max(1, Math.floor(vp.height));
      const mk = () => { const c = document.createElement('canvas'); c.width = cw; c.height = ch; const x = c.getContext('2d', { alpha: false, willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, cw, ch); return [c, x]; };
      const [cA, xA] = mk(); const [cB, xB] = mk();
      let saring = !gambarSaja;
      if (saring) try { await page.render({ canvasContext: xA, canvas: cA, viewport: vp, operationsFilter: (i) => !skip.has(i) }).promise; } catch { saring = false; }
      if (saring) { try { await page.render({ canvasContext: xB, canvas: cB, viewport: vp }).promise; } catch { saring = false; } }
      if (!saring) { // cadangan: seluruh halaman menjadi gambar (tampilan tetap persis, teks tidak bisa diedit)
        xA.fillStyle = '#fff'; xA.fillRect(0, 0, cw, ch);
        await page.render({ canvasContext: xA, canvas: cA, viewport: vp }).promise;
        const blob = await new Promise((r) => cA.toBlob(r, 'image/jpeg', 0.9));
        const bytes = new Uint8Array(await blob.arrayBuffer());
        page.cleanup(); cA.width = cA.height = cB.width = cB.height = 0;
        return { w: W, h: H, lines: [], bg: { type: 'jpeg', bytes }, gambarSaja: true };
      }
      const dA = xA.getImageData(0, 0, cw, ch).data, dB = xB.getImageData(0, 0, cw, ch).data;
      let inked = false;
      for (let i = 0; i < dA.length; i += 28) if (dA[i] < 246 || dA[i + 1] < 246 || dA[i + 2] < 246) { inked = true; break; }
      let bg = null;
      if (inked) {
        let blob = await new Promise((r) => cA.toBlob(r, 'image/png'));
        let type = 'png';
        if (blob.size > 1_800_000) { blob = await new Promise((r) => cA.toBlob(r, 'image/jpeg', 0.88)); type = 'jpeg'; }
        bg = { type, bytes: new Uint8Array(await blob.arrayBuffer()) };
      }
      // warna teks: piksel yang paling berbeda antara render penuh dan render tanpa teks
      const warna = (x0, y0, x1, y1) => {
        x0 = Math.max(0, Math.floor(x0 * sc)); x1 = Math.min(cw, Math.ceil(x1 * sc)); y0 = Math.max(0, Math.floor(y0 * sc)); y1 = Math.min(ch, Math.ceil(y1 * sc));
        let best = 0, col = '000000';
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
          const i = (y * cw + x) * 4; const d = Math.abs(dA[i] - dB[i]) + Math.abs(dA[i + 1] - dB[i + 1]) + Math.abs(dA[i + 2] - dB[i + 2]);
          if (d > best) { best = d; col = [dB[i], dB[i + 1], dB[i + 2]].map((v) => v.toString(16).padStart(2, '0')).join(''); }
        }
        return best > 60 ? col : '000000';
      };
      // kumpulkan item → baris
      const lines = [];
      for (const it of tc.items) {
        if (!('str' in it) || !it.str || !it.transform) continue;
        const [a, b, , d, e, f] = it.transform;
        const size = Math.hypot(a, b) || Math.abs(d) || 10;
        if (Math.abs(b) > Math.abs(a) * 0.15) continue; // teks diputar: tidak didukung
        const [x, y] = vp1.convertToViewportPoint(e, f);
        const fi = finfo[it.fontName] || {};
        const run = { text: it.str, size, x, w: it.width, bold: fi.bold, italic: fi.italic, name: fi.name, family: fi.family };
        let line = null;
        for (let k = lines.length - 1; k >= Math.max(0, lines.length - 8); k--) {
          const L = lines[k];
          if (Math.abs(L.y - y) < size * 0.3 && x >= L.end - 1.5 && x - L.end < size * 1.8) { line = L; break; }
        }
        if (!line) { line = { y, x, end: x, runs: [], size }; lines.push(line); }
        const gap = x - line.end;
        if (line.runs.length && gap > size * 0.12 && !/\s$/.test(line.runs[line.runs.length - 1].text) && !/^\s/.test(run.text)) { run.text = ' ' + run.text; run.x = line.end; run.w += gap; }
        line.runs.push(run); line.end = x + it.width; line.size = Math.max(line.size, size);
      }
      for (const L of lines) for (const r of L.runs) { r.color = warna(r.x, L.y - r.size * 0.85, r.x + r.w, L.y + r.size * 0.25); }
      page.cleanup(); cA.width = cA.height = cB.width = cB.height = 0;
      return { w: W, h: H, lines, bg };
    },
    async destroy() { canvas.width = canvas.height = 0; await task.destroy(); },
  };
}
