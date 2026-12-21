/** Halaman "Convert ke PDF / Word / Excel / PowerPoint": file apa pun yang didukung → format tujuan. */
import { html } from '../core/utils.js';
import { mountTool, namaBaru } from './kit.js';
import * as O from '../core/office.js';
import { EXT, SEMUA, extOf, keBlok, keBerkasPdf, pdfKeDocxPersis, keTabel, keSlide } from '../core/convert.js';
import { PdfError } from '../core/pdf-ops.js';

const MIME = {
  pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', odt: 'application/vnd.oasis.opendocument.text', rtf: 'application/rtf',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', ods: 'application/vnd.oasis.opendocument.spreadsheet', csv: 'text/csv',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', odp: 'application/vnd.oasis.opendocument.presentation',
};
const val = (r, s) => r.querySelector(s)?.value ?? '';
const fmtSel = (opts, def) => html`<div class="field"><label for="oFmt">Format tujuan</label><select class="input" id="oFmt">${opts.map(([v, l]) => html`<option value="${v}" ${v === def ? 'selected' : ''}>${l}</option>`)}</select></div>`;
const wrapErr = (fn) => async (...a) => { try { return await fn(...a); } catch (e) { if (e instanceof O.OfficeError) throw new PdfError(e.message); throw e; } };
const info = (c) => (c.length ? c.join(' ') : undefined);

export const mountToPdf = (root) => mountTool(root, {
  overline: 'Convert ke PDF', title: ['Semua file ', 'ke PDF', ''], icon: 'merge', runLabel: 'Ubah ke PDF', history: 'Convert ke PDF', zipName: 'konversi_pdf.zip',
  intro: 'Ubah gambar, teks, CSV, HTML, Word, Excel, PowerPoint, dan OpenDocument menjadi PDF. File Word (.docx) dibuat semirip aslinya: font, rata teks, spasi, daftar, tabel, gambar, margin, dan nomor halaman. PowerPoint (.pptx) menjadi satu halaman per slide dengan posisi, gambar, dan warna sesuai aslinya. Format lain dipindahkan isinya (teks, judul, tabel dengan garis, gambar). Font di PDF memakai Times/Helvetica/Courier terdekat dan hanya aksara Latin yang didukung. Lihat pratinjau sebelum menjalankan.',
  exts: SEMUA.filter((e) => !EXT.pdf.includes(e)), multi: true,
  options: () => html`<div class="field"><label for="oMode">Hasil</label><select class="input" id="oMode"><option value="terpisah">Satu PDF per file</option><option value="satu">Gabungkan semuanya jadi satu PDF</option></select></div>`,
  read: (r) => ({ mode: val(r, '#oMode') }),
  run: wrapErr(async ({ items, opts, onProgress, signal, used }) => {
    const hasil = []; const potong = [];
    for (let i = 0; i < items.length; i++) {
      const f = items[i];
      const r = await keBerkasPdf(f.file, { signal, onProgress: (p, l) => onProgress((i + p) / items.length, `${f.name} · ${l || ''}`) });
      const meta = info([`${r.halaman} halaman`, r.diganti ? `${r.diganti} karakter non-Latin diganti “?”` : '', ...r.catatan]);
      if (opts.mode === 'satu') { potong.push(r.bytes); continue; }
      hasil.push({ name: namaBaru(f.name, '.pdf', used), bytes: r.bytes, mime: MIME.pdf, meta });
      onProgress((i + 1) / items.length, f.name);
    }
    if (opts.mode === 'satu') {
      const out = await PDFLib.PDFDocument.create(); let n = 0;
      for (const b of potong) { const d = await PDFLib.PDFDocument.load(b); (await out.copyPages(d, d.getPageIndices())).forEach((pg) => { out.addPage(pg); n++; }); }
      hasil.push({ name: namaBaru(items.length === 1 ? items[0].name : 'gabungan', '.pdf', used), bytes: await out.save(), mime: MIME.pdf, meta: `${n} halaman` });
    }
    return hasil;
  }),
});

export const mountToWord = (root) => mountTool(root, {
  overline: 'Convert ke Word', title: ['Semua file ', 'ke Word', ''], icon: 'rename', runLabel: 'Ubah ke Word', history: 'Convert ke Word', zipName: 'konversi_word.zip',
  intro: 'Ubah PDF, gambar, teks, CSV, HTML, Excel, PowerPoint, atau OpenDocument menjadi .docx, .odt, atau .rtf yang bisa diedit. Untuk PDF ada dua mode: tata letak persis (posisi, font, warna, dan gambar sama dengan PDF; teks tetap bisa diedit per baris) atau teks mengalir (mudah diedit, tata letak sederhana). Format lain: yang dipindahkan teks, judul, tabel, dan gambar. PDF hasil scan disisipkan sebagai gambar (OCR belum tersedia). Format .doc lama tidak bisa dibuat; gunakan .docx atau .rtf — keduanya terbuka di Word.',
  exts: SEMUA, multi: true, perItem: true,
  options: () => html`${fmtSel([['docx', 'Word (.docx)'], ['odt', 'OpenDocument Text (.odt)'], ['rtf', 'Rich Text (.rtf) — teks saja']], 'docx')}<div class="field"><label for="oLay">Untuk file PDF</label><select class="input" id="oLay"><option value="persis" selected>Tata letak persis (posisi sama dengan PDF) — .docx</option><option value="alur">Teks mengalir (mudah diedit, tata letak sederhana)</option></select></div>`,
  read: (r) => ({ fmt: val(r, '#oFmt'), lay: val(r, '#oLay') }),
  run: wrapErr(async ({ item, opts, onProgress, signal, used }) => {
    if (opts.fmt === 'docx' && opts.lay === 'persis' && extOf(item.name) === 'pdf') {
      const r = await pdfKeDocxPersis(item.file, { signal, onProgress });
      return [{ name: namaBaru(item.name, '.docx', used), bytes: r.bytes, mime: MIME.docx, meta: info([`${r.halaman} halaman`, ...r.catatan]) }];
    }
    const { blok, catatan } = await keBlok(item.file, { signal, onProgress });
    if (!blok.length) throw new PdfError(`"${item.name}" tidak berisi konten.`);
    const bytes = opts.fmt === 'docx' ? await O.buatDocx(blok) : opts.fmt === 'odt' ? await O.buatOdt(blok) : O.buatRtf(blok);
    const c = [...catatan]; if (opts.fmt === 'rtf' && blok.some((b) => b.t === 'img')) c.push('Gambar tidak disertakan pada RTF.');
    return [{ name: namaBaru(item.name, '.' + opts.fmt, used), bytes, mime: MIME[opts.fmt], meta: info(c) }];
  }),
});

export const mountToExcel = (root) => mountTool(root, {
  overline: 'Convert ke Excel', title: ['Semua file ', 'ke Excel', ''], icon: 'grid', runLabel: 'Ubah ke Excel', history: 'Convert ke Excel', zipName: 'konversi_excel.zip',
  intro: 'Ubah CSV/TSV, JSON, teks bertabel, HTML (tabel), Word (tabel), OpenDocument, atau PDF menjadi .xlsx, .ods, atau .csv. Angka dikenali otomatis; kode berawalan nol (mis. 007) tetap teks. Dari PDF, kolom hanya ditebak dari spasi.',
  exts: [...EXT.tabel, ...EXT.teks, ...EXT.html, ...EXT.word, ...EXT.excel, ...EXT.ppt, ...EXT.pdf], multi: true, perItem: true,
  options: () => fmtSel([['xlsx', 'Excel (.xlsx)'], ['ods', 'OpenDocument Spreadsheet (.ods)'], ['csv', 'CSV (.csv) — satu file per sheet']], 'xlsx'),
  read: (r) => ({ fmt: val(r, '#oFmt') }),
  run: wrapErr(async ({ item, opts, onProgress, signal, used }) => {
    const { sheets, catatan } = await keTabel(item.file, { signal, onProgress });
    const rows = sheets.reduce((n, s) => n + s.rows.length, 0);
    if (!rows) throw new PdfError(`"${item.name}" tidak berisi data.`);
    if (opts.fmt === 'csv') return sheets.map((s) => ({ name: namaBaru(item.name, '.csv', used, sheets.length > 1 ? '_' + s.name.replace(/[^\w.-]+/g, '_') : ''), bytes: O.buatCsv(s.rows), mime: MIME.csv, meta: `${s.rows.length} baris` }));
    const bytes = opts.fmt === 'xlsx' ? await O.buatXlsx(sheets) : await O.buatOds(sheets);
    return [{ name: namaBaru(item.name, '.' + opts.fmt, used), bytes, mime: MIME[opts.fmt], meta: info([`${sheets.length} sheet · ${rows} baris`, ...catatan]) }];
  }),
});

export const mountToPpt = (root) => mountTool(root, {
  overline: 'Convert ke PowerPoint', title: ['Semua file ', 'ke PowerPoint', ''], icon: 'compress', runLabel: 'Ubah ke PowerPoint', history: 'Convert ke PowerPoint', zipName: 'konversi_ppt.zip',
  intro: 'Ubah PDF (tiap halaman = satu slide gambar), gambar (satu slide per gambar), atau teks/Word/Excel/CSV (judul + poin) menjadi .pptx atau .odp. Slide teks sederhana tanpa desain khusus; slide dari PDF berupa gambar, bukan teks yang bisa diedit.',
  exts: SEMUA, multi: true, perItem: true,
  options: () => fmtSel([['pptx', 'PowerPoint (.pptx)'], ['odp', 'OpenDocument Presentation (.odp)']], 'pptx'),
  read: (r) => ({ fmt: val(r, '#oFmt') }),
  run: wrapErr(async ({ item, opts, onProgress, signal, used }) => {
    const { slides, catatan } = await keSlide(item.file, { signal, onProgress });
    if (slides.length > 500) throw new PdfError(`Terlalu banyak slide (${slides.length}); batas 500.`);
    const bytes = opts.fmt === 'pptx' ? await O.buatPptx(slides) : await O.buatOdp(slides);
    return [{ name: namaBaru(item.name, '.' + opts.fmt, used), bytes, mime: MIME[opts.fmt], meta: info([`${slides.length} slide`, ...catatan]) }];
  }),
});
