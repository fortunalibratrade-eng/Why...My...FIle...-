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
export function parseRentang(teks, total, { kosongSemua = false } = {}) {
  const bagian = String(teks).split(',').map((s) => s.trim()).filter(Boolean);
  if (!bagian.length) {
    if (kosongSemua) return Array.from({ length: total }, (_, i) => i + 1);
    throw new PdfError('Isi rentang halaman, contoh: 1-3, 5, 8-');
  }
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

// ======================================================================
// Fitur tambahan (semua murni di browser, tanpa DOM)
// ======================================================================
const derajatOk = (d) => ((Math.round(d / 90) * 90) % 360 + 360) % 360;

/** Putar halaman (null = semua). Rotasi ditambahkan ke rotasi yang sudah ada. */
export async function putarHalaman(buffer, nama, { derajat = 90, halaman = null } = {}) {
  const { degrees } = lib();
  const d = await muat(buffer, nama);
  const target = halaman || d.getPageIndices().map((i) => i + 1);
  for (const n of target) {
    const p = d.getPage(n - 1);
    p.setRotation(degrees(derajatOk(p.getRotation().angle + derajat)));
  }
  return selesai(d, { useObjectStreams: true });
}

/** Hapus halaman (1-based). Tidak boleh menghapus semuanya. */
export async function hapusHalaman(buffer, nama, halaman) {
  const d = await muat(buffer, nama);
  const hapus = new Set(halaman);
  if (!hapus.size) throw new PdfError('Pilih halaman yang akan dihapus.');
  if (hapus.size >= d.getPageCount()) throw new PdfError('Tidak bisa menghapus semua halaman.');
  [...hapus].sort((a, b) => b - a).forEach((n) => d.removePage(n - 1));
  return selesai(d, { useObjectStreams: true });
}

/** Susun ulang: `susunan` = [{ index (1-based halaman asal), rotasi (derajat tambahan) }] sesuai urutan baru. */
export async function susunHalaman(buffer, nama, susunan) {
  if (!susunan.length) throw new PdfError('Tidak ada halaman tersisa.');
  const { degrees } = lib();
  const src = await muat(buffer, nama);
  const out = await dokumenBaru();
  const pages = await out.copyPages(src, susunan.map((s) => s.index - 1));
  pages.forEach((p, i) => {
    if (susunan[i].rotasi) p.setRotation(degrees(derajatOk(p.getRotation().angle + susunan[i].rotasi)));
    out.addPage(p);
  });
  return selesai(out, { useObjectStreams: true });
}

const WIN_ANSI = /^[\u0020-\u007e\u00a0-\u00ff\u20ac\u2018\u2019\u201c\u201d\u2013\u2014\u2022\u2026]*$/;
function cekTeks(teks) {
  if (!WIN_ANSI.test(teks)) throw new PdfError('Teks hanya boleh huruf Latin (A–Z, angka, tanda baca, aksen Eropa). Huruf non-Latin seperti Arab, Kanji, atau emoji belum didukung.');
}

/** Nomor halaman: posisi kb|kt|tengah-bawah|ka|kt-atas|... */
export async function nomorHalaman(buffer, nama, { posisi = 'bawah-tengah', mulai = 1, format = '{n}', ukuran = 11, halaman = null, margin = 28 } = {}) {
  const L = lib();
  const d = await muat(buffer, nama);
  cekTeks(format);
  const font = await d.embedFont(L.StandardFonts.Helvetica);
  const total = d.getPageCount();
  const target = new Set(halaman || d.getPageIndices().map((i) => i + 1));
  d.getPages().forEach((p, i) => {
    if (!target.has(i + 1)) return;
    const teks = format.replaceAll('{n}', String(mulai + i)).replaceAll('{total}', String(total + mulai - 1));
    const { x0, y0, w, h } = kotakTampil(p);
    const tw = font.widthOfTextAtSize(teks, ukuran);
    const [v, hz] = posisi.split('-');
    const x = hz === 'kiri' ? x0 + margin : hz === 'kanan' ? x0 + w - margin - tw : x0 + (w - tw) / 2;
    const y = v === 'atas' ? y0 + h - margin - ukuran * 0.8 : y0 + margin;
    p.drawText(teks, { x, y, size: ukuran, font, color: L.rgb(0.15, 0.15, 0.15) });
  });
  return selesai(d, { useObjectStreams: true });
}

/** Kotak halaman yang terlihat (mengabaikan rotasi: koordinat diberikan pada ruang halaman asli). */
function kotakTampil(p) {
  const b = p.getCropBox?.() || p.getMediaBox();
  return { x0: b.x, y0: b.y, w: b.width, h: b.height };
}

/** Watermark teks diagonal/horizontal di tengah halaman. */
export async function watermarkTeks(buffer, nama, { teks, ukuran = 56, opacity = 0.2, rotasi = 45, halaman = null, warna = [0.5, 0.5, 0.5] } = {}) {
  if (!String(teks || '').trim()) throw new PdfError('Isi teks watermark.');
  cekTeks(teks);
  const L = lib();
  const d = await muat(buffer, nama);
  const font = await d.embedFont(L.StandardFonts.HelveticaBold);
  const target = new Set(halaman || d.getPageIndices().map((i) => i + 1));
  const tw = font.widthOfTextAtSize(teks, ukuran), th = font.heightAtSize(ukuran);
  const r = (rotasi * Math.PI) / 180;
  d.getPages().forEach((p, i) => {
    if (!target.has(i + 1)) return;
    const { x0, y0, w, h } = kotakTampil(p);
    // titik awal teks sehingga pusat teks jatuh di pusat halaman
    const cx = x0 + w / 2, cy = y0 + h / 2;
    const x = cx - (tw / 2) * Math.cos(r) + (th / 4) * Math.sin(r);
    const y = cy - (tw / 2) * Math.sin(r) - (th / 4) * Math.cos(r);
    p.drawText(teks, { x, y, size: ukuran, font, color: L.rgb(...warna), opacity, rotate: L.degrees(rotasi) });
  });
  return selesai(d, { useObjectStreams: true });
}

/** Potong pinggir halaman (satuan pt). Hanya mengubah area tampil; isi tetap ada di file. */
export async function cropHalaman(buffer, nama, { atas = 0, bawah = 0, kiri = 0, kanan = 0, halaman = null } = {}) {
  const d = await muat(buffer, nama);
  const target = new Set(halaman || d.getPageIndices().map((i) => i + 1));
  d.getPages().forEach((p, i) => {
    if (!target.has(i + 1)) return;
    const b = p.getMediaBox();
    const w = b.width - kiri - kanan, h = b.height - atas - bawah;
    if (w < 20 || h < 20) throw new PdfError(`Pemotongan terlalu besar untuk halaman ${i + 1}: sisa area terlalu kecil.`);
    p.setCropBox(b.x + kiri, b.y + bawah, w, h);
  });
  return selesai(d, { useObjectStreams: true });
}

const UKURAN = { A4: [595.28, 841.89], Letter: [612, 792] };
/**
 * Gambar → PDF. `gambar` = [{ bytes:Uint8Array, type:'jpg'|'png', width, height }] (piksel).
 * ukuran: 'asli' (halaman = ukuran gambar) | 'A4' | 'Letter'; margin dalam pt.
 */
export async function gambarKePdf(gambar, { ukuran = 'A4', orientasi = 'auto', margin = 0, onProgress } = {}) {
  if (!gambar.length) throw new PdfError('Pilih minimal satu gambar.');
  const d = await dokumenBaru();
  for (let i = 0; i < gambar.length; i++) {
    const g = gambar[i];
    const img = g.type === 'png' ? await d.embedPng(g.bytes) : await d.embedJpg(g.bytes);
    let pw, ph;
    if (ukuran === 'asli') { pw = g.width * 0.75; ph = g.height * 0.75; }
    else {
      [pw, ph] = UKURAN[ukuran] || UKURAN.A4;
      const land = orientasi === 'landscape' || (orientasi === 'auto' && g.width > g.height);
      if (land) [pw, ph] = [ph, pw];
    }
    const m = ukuran === 'asli' ? 0 : margin;
    const skala = Math.min((pw - 2 * m) / g.width, (ph - 2 * m) / g.height);
    const w = g.width * skala, h = g.height * skala;
    const pg = d.addPage([pw, ph]);
    pg.drawImage(img, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h });
    onProgress?.((i + 1) / gambar.length);
  }
  return selesai(d, { useObjectStreams: true });
}

export async function bacaMetadata(buffer, nama) {
  const d = await muat(buffer, nama);
  const tgl = (x) => (x instanceof Date && !Number.isNaN(+x) ? x.toISOString() : '');
  return {
    judul: d.getTitle() || '', penulis: d.getAuthor() || '', subjek: d.getSubject() || '',
    kataKunci: d.getKeywords() || '', pembuat: d.getCreator() || '', produsen: d.getProducer() || '',
    dibuat: tgl(d.getCreationDate()), diubah: tgl(d.getModificationDate()), halaman: d.getPageCount(),
  };
}

/** Ubah metadata. Nilai kosong = dikosongkan. `bersihkan` menghapus semuanya. */
export async function setMetadata(buffer, nama, { judul = '', penulis = '', subjek = '', kataKunci = '', bersihkan = false } = {}) {
  const d = await muat(buffer, nama);
  d.setTitle(bersihkan ? '' : judul);
  d.setAuthor(bersihkan ? '' : penulis);
  d.setSubject(bersihkan ? '' : subjek);
  d.setKeywords(bersihkan || !kataKunci ? [] : kataKunci.split(',').map((k) => k.trim()).filter(Boolean));
  d.setCreator(''); d.setProducer('');
  return d.save({ useObjectStreams: true });
}

/**
 * "Perbaiki" PDF: baca dengan toleransi tinggi, lalu salin seluruh halaman ke dokumen bersih.
 * Menolong PDF dengan tabel xref/struktur rusak ringan; TIDAK bisa memulihkan isi yang hilang.
 */
export async function perbaikiPdf(buffer, nama) {
  let src;
  try {
    src = await lib().PDFDocument.load(buffer, { ignoreEncryption: false, throwOnInvalidObjectRefs: false, updateMetadata: false });
  } catch (e) {
    if (/encrypt/i.test(`${e?.message}`)) throw new PdfError(`"${nama}" dilindungi kata sandi.`);
    throw new PdfError(`"${nama}" terlalu rusak untuk diperbaiki di browser.`);
  }
  const out = await dokumenBaru();
  const pages = await out.copyPages(src, src.getPageIndices());
  pages.forEach((p) => out.addPage(p));
  return { bytes: await selesai(out, { useObjectStreams: true }), halaman: pages.length };
}

/**
 * Tanda tangan / stempel gambar. posisi: '<atas|tengah|bawah>-<kiri|tengah|kanan>'.
 * lebarPersen: lebar gambar relatif lebar halaman.
 */
export async function tempelGambar(buffer, nama, { gambar, type = 'png', halaman = null, posisi = 'bawah-kanan', lebarPersen = 25, margin = 36 } = {}) {
  const d = await muat(buffer, nama);
  const img = type === 'png' ? await d.embedPng(gambar) : await d.embedJpg(gambar);
  const target = new Set(halaman || [d.getPageCount()]);
  d.getPages().forEach((p, i) => {
    if (!target.has(i + 1)) return;
    const { x0, y0, w: pw, h: ph } = kotakTampil(p);
    const w = pw * (lebarPersen / 100), h = w * (img.height / img.width);
    const [v, hz] = posisi.split('-');
    const x = hz === 'kiri' ? x0 + margin : hz === 'kanan' ? x0 + pw - margin - w : x0 + (pw - w) / 2;
    const y = v === 'atas' ? y0 + ph - margin - h : v === 'bawah' ? y0 + margin : y0 + (ph - h) / 2;
    p.drawImage(img, { x, y, width: w, height: h });
  });
  return selesai(d, { useObjectStreams: true });
}
