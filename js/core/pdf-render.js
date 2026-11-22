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
    async destroy() { canvas.width = canvas.height = 0; await task.destroy(); },
  };
}
