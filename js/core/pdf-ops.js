/**
 * Operasi PDF murni di browser memakai pdf-lib (global PDFLib).
 * Tidak ada akses DOM di berkas ini, jadi bisa diuji di Node.
 */
import { tick } from './utils.js';

export class PdfError extends Error {}

const lib = () => {
  const L = globalThis.PDFLib;
  if (!L) throw new PdfError('Pustaka pdf-lib belum dimuat.');
  return L;
};

const bufOf = async (src) => (typeof src === 'function' ? src() : src);

async function muat(buffer, nama) {
  try {
    return await lib().PDFDocument.load(buffer, { updateMetadata: false });
  } catch (e) {
    if (/encrypt/i.test(`${e?.name} ${e?.message}`)) {
      throw new PdfError(`"${nama}" dilindungi kata sandi. Buka proteksinya dulu, lalu coba lagi.`);
    }
    throw new PdfError(`"${nama}" bukan PDF yang valid atau rusak.`);
  }
}

function dokumenBaru() {
  const d = lib().PDFDocument.create();
  return d;
}
async function selesai(doc, opsi) {
  doc.setProducer('MyFile');
  doc.setCreator('MyFile');
  return doc.save(opsi);
}

/** Jumlah halaman. */
export async function jumlahHalaman(buffer, nama = 'file') {
  return (await muat(buffer, nama)).getPageCount();
}

/**
 * Gabungkan PDF sesuai urutan `items`.
 * @param {{name:string, buffer:ArrayBuffer|(()=>Promise<ArrayBuffer>)}[]} items
 * @returns {Promise<{bytes:Uint8Array, pages:number}>}
 */
export async function gabungPdf(items, { onProgress, signal } = {}) {
  if (!items.length) throw new PdfError('Tidak ada PDF yang dipilih.');
  const out = await dokumenBaru();
  let pages = 0;
  for (let i = 0; i < items.length; i++) {
    if (signal?.aborted) throw new PdfError('Dibatalkan.');
    const it = items[i];
    onProgress?.(i / items.length, `${i + 1}/${items.length} · ${it.name}`);
    const src = await muat(await bufOf(it.buffer), it.name);
    const copied = await out.copyPages(src, src.getPageIndices());
    copied.forEach((p) => out.addPage(p));
    pages += copied.length;
    await tick();
  }
  onProgress?.(1, 'Menyimpan…');
  return { bytes: await selesai(out), pages };
}

/** Satu file per halaman. */
export async function pisahPerHalaman(buffer, nama, { onProgress, signal } = {}) {
  const src = await muat(buffer, nama);
  const n = src.getPageCount();
  const hasil = [];
  for (let i = 0; i < n; i++) {
    if (signal?.aborted) throw new PdfError('Dibatalkan.');
    const d = await dokumenBaru();
    const [p] = await d.copyPages(src, [i]);
    d.addPage(p);
    hasil.push({ index: i + 1, bytes: await selesai(d) });
    onProgress?.((i + 1) / n, `Halaman ${i + 1}/${n}`);
    if (i % 5 === 4) await tick();
  }
  return hasil;
}

/**
 * Parse rentang halaman 1-based: "1-3, 5, 8-" (urutan dipertahankan, duplikat dibuang).
 * @throws {PdfError} pesan Indonesia bila tidak valid
 */
export function parseRentang(teks, total) {
  const bagian = String(teks).split(',').map((s) => s.trim()).filter(Boolean);
  if (!bagian.length) throw new PdfError('Isi rentang halaman, contoh: 1-3, 5, 8-');
  const hasil = [];
  const lihat = new Set();
  const tambah = (n) => { if (!lihat.has(n)) { lihat.add(n); hasil.push(n); } };
  for (const b of bagian) {
    let m;
    if ((m = /^(\d+)$/.exec(b))) {
      const n = +m[1];
      if (n < 1 || n > total) throw new PdfError(`Halaman ${n} di luar jangkauan (1–${total}).`);
      tambah(n);
    } else if ((m = /^(\d+)\s*-\s*(\d*)$/.exec(b))) {
      const a = +m[1], z = m[2] === '' ? total : +m[2];
      if (a < 1 || z > total) throw new PdfError(`Rentang "${b}" di luar jangkauan (1–${total}).`);
      if (a > z) throw new PdfError(`Rentang "${b}" terbalik (awal lebih besar dari akhir).`);
      for (let n = a; n <= z; n++) tambah(n);
    } else {
      throw new PdfError(`Format "${b}" tidak dikenali. Contoh: 1-3, 5, 8-`);
    }
  }
  return hasil;
}

/** Ekstrak halaman (1-based) menjadi satu PDF baru. */
export async function ekstrakHalaman(buffer, nama, halaman) {
  const src = await muat(buffer, nama);
  const d = await dokumenBaru();
  const copied = await d.copyPages(src, halaman.map((n) => n - 1));
  copied.forEach((p) => d.addPage(p));
  return selesai(d);
}

/** Optimasi struktural: teks tetap bisa dicari. Hasilnya sering hanya sedikit lebih kecil. */
export async function kompresStruktur(buffer, nama) {
  const src = await muat(buffer, nama);
  return selesai(src, { useObjectStreams: true });
}

/** Susun PDF baru dari gambar JPEG halaman demi halaman (dipakai mode kompres gambar). */
export async function pdfDariJpeg(halaman, { onProgress } = {}) {
  const d = await dokumenBaru();
  for (let i = 0; i < halaman.length; i++) {
    const { jpeg, width, height } = halaman[i];
    const img = await d.embedJpg(jpeg);
    const pg = d.addPage([width, height]);
    pg.drawImage(img, { x: 0, y: 0, width, height });
    onProgress?.((i + 1) / halaman.length);
  }
  return selesai(d, { useObjectStreams: true });
}
