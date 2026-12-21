/**
 * Pembaca universal: file apa pun yang didukung → blok dokumen / tabel / slide.
 * Hanya konten (teks, judul, tabel, gambar). Tata letak asli tidak dipertahankan — itu batas konversi di browser.
 */
import * as O from './office.js';
import { prosesGambar } from './image-ops.js';
import { bukaPdf } from './pdf-render.js';

export const extOf = (n) => (/\.([a-z0-9]+)$/i.exec(n)?.[1] || '').toLowerCase();
const IMG = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'avif'];
export const EXT = {
  gambar: IMG, teks: ['txt', 'md', 'log', 'json'], tabel: ['csv', 'tsv'], html: ['html', 'htm'],
  word: ['docx', 'odt'], excel: ['xlsx', 'ods'], ppt: ['pptx', 'odp'], pdf: ['pdf'],
};
export const SEMUA = Object.values(EXT).flat();
export const kelas = (n) => { const e = extOf(n); return Object.keys(EXT).find((k) => EXT[k].includes(e)) || null; };

const bytes = async (f) => new Uint8Array(await f.arrayBuffer());
const decodeTeks = async (f) => new TextDecoder('utf-8').decode(await f.arrayBuffer()).replace(/^\ufeff/, '');
const stem = (n) => n.replace(/\.[^.]+$/, '');

async function gambarBlok(file) {
  const r = await prosesGambar(file, { format: 'jpg', quality: 0.9, maxSisi: 3000 });
  return { t: 'img', bytes: new Uint8Array(await r.blob.arrayBuffer()), type: 'jpeg', w: r.width, h: r.height };
}

/** Gabungkan baris PDF yang terpotong otomatis menjadi paragraf (heuristik ringan). */
function barisKePar(teks) {
  const out = []; let cur = '';
  for (const raw of teks.split('\n')) {
    const ln = raw.trimEnd();
    if (!ln.trim()) { if (cur) out.push(cur); cur = ''; continue; }
    if (cur && cur.length > 60 && !/[.:;!?)\]”"]$/.test(cur) && /^[a-z0-9(“"]/.test(ln.trim())) cur += ' ' + ln.trim();
    else { if (cur) out.push(cur); cur = ln.trim(); }
  }
  if (cur) out.push(cur);
  return out;
}

function htmlKeBlok(src) {
  const doc = new DOMParser().parseFromString(src, 'text/html');
  doc.querySelectorAll('script,style,noscript,template').forEach((e) => e.remove());
  const out = [];
  const walk = (el) => {
    for (const c of el.children) {
      const tag = c.tagName.toLowerCase();
      if (/^h[1-6]$/.test(tag)) out.push({ t: 'h', text: c.textContent.trim(), level: Math.min(3, +tag[1]) });
      else if (tag === 'table') { const rows = [...c.querySelectorAll('tr')].map((r) => [...r.children].map((x) => x.textContent.trim())); if (rows.length) out.push({ t: 'table', rows }); }
      else if (tag === 'p' || tag === 'li' || tag === 'pre' || tag === 'blockquote') { const t = c.textContent.trim(); if (t) out.push({ t: 'p', text: tag === 'li' ? '• ' + t : t }); }
      else if (c.children.length) walk(c);
      else { const t = c.textContent.trim(); if (t) out.push({ t: 'p', text: t }); }
    }
  };
  walk(doc.body);
  return out.filter((b) => b.text !== '' || b.rows);
}
const htmlKeTabel = (src) => [...new DOMParser().parseFromString(src, 'text/html').querySelectorAll('table')].map((t, i) => ({ name: `Tabel ${i + 1}`, rows: [...t.querySelectorAll('tr')].map((r) => [...r.children].map((x) => x.textContent.trim())) }));

/** Seluruh file → { blok, catatan } */
export async function keBlok(file, { signal, onProgress } = {}) {
  const k = kelas(file.name), e = extOf(file.name), catatan = [];
  if (k === 'gambar') return { blok: [await gambarBlok(file)], catatan };
  if (k === 'teks') {
    let s = await decodeTeks(file);
    if (e === 'json') { try { s = JSON.stringify(JSON.parse(s), null, 2); } catch { /* biarkan apa adanya */ } }
    return { blok: s.split(/\r?\n/).map((t) => ({ t: 'p', text: t })), catatan };
  }
  if (k === 'tabel') return { blok: [{ t: 'table', rows: O.parseCsv(await decodeTeks(file), e === 'tsv' ? '\t' : undefined) }], catatan };
  if (k === 'html') return { blok: htmlKeBlok(await decodeTeks(file)), catatan };
  if (k === 'word') {
    if (e === 'docx') return { blok: await O.bacaDocx(await bytes(file), file.name), catatan };
    const r = await O.bacaOdf(await bytes(file), file.name); return { blok: r.blok || [], catatan };
  }
  if (k === 'excel') {
    const sh = e === 'xlsx' ? await O.bacaXlsx(await bytes(file), file.name) : (await O.bacaOdf(await bytes(file), file.name)).sheets;
    return { blok: sh.flatMap((s) => [{ t: 'h', text: s.name, level: 2 }, { t: 'table', rows: s.rows }]), catatan };
  }
  if (k === 'ppt') {
    const sl = e === 'pptx' ? await O.bacaPptx(await bytes(file), file.name) : (await O.bacaOdf(await bytes(file), file.name)).slides;
    catatan.push('Gambar dan desain slide tidak ikut; hanya teks.');
    return { blok: sl.flatMap((l, i) => [{ t: 'h', text: `Slide ${i + 1}${l[0] ? ': ' + l[0] : ''}`, level: 2 }, ...l.slice(1).map((t) => ({ t: 'p', text: t }))]), catatan };
  }
  if (k === 'pdf') {
    const p = await bukaPdf(await file.arrayBuffer(), file.name);
    const blok = []; let scan = 0;
    try {
      for (let i = 1; i <= p.numPages; i++) {
        if (signal?.aborted) throw new O.OfficeError('Dibatalkan.');
        onProgress?.(i / p.numPages, `Halaman ${i}/${p.numPages}`);
        const t = await p.teks(i);
        if (blok.length) blok.push({ t: 'pb' });
        if (t.trim()) { blok.push({ t: 'h', text: `Halaman ${i}`, level: 3 }); barisKePar(t).forEach((x) => blok.push({ t: 'p', text: x })); }
        else {
          scan++;
          const b = await p.halamanBlob(i, { lebarMaks: 1400, quality: 0.85 });
          const bm = await createImageBitmap(b);
          blok.push({ t: 'img', bytes: new Uint8Array(await b.arrayBuffer()), type: 'jpeg', w: bm.width, h: bm.height }); bm.close?.();
        }
      }
    } finally { await p.destroy(); }
    if (scan) catatan.push(`${scan} halaman tanpa teks (hasil scan) disisipkan sebagai gambar — OCR belum tersedia.`);
    return { blok, catatan };
  }
  throw new O.OfficeError(`Jenis file "${file.name}" belum didukung.`);
}

/** Seluruh file → { sheets:[{name,rows}], catatan } */
export async function keTabel(file, { signal, onProgress } = {}) {
  const k = kelas(file.name), e = extOf(file.name), catatan = [];
  if (k === 'tabel') return { sheets: [{ name: stem(file.name).slice(0, 31), rows: O.parseCsv(await decodeTeks(file), e === 'tsv' ? '\t' : undefined) }], catatan };
  if (k === 'teks') {
    const s = await decodeTeks(file);
    if (e === 'json') {
      let j; try { j = JSON.parse(s); } catch { throw new O.OfficeError(`"${file.name}" bukan JSON yang valid.`); }
      const arr = Array.isArray(j) ? j : (j && typeof j === 'object' ? Object.entries(j).map(([key, value]) => ({ kunci: key, nilai: typeof value === 'object' ? JSON.stringify(value) : value })) : [{ nilai: j }]);
      if (arr.every((r) => Array.isArray(r))) return { sheets: [{ name: 'JSON', rows: arr.map((r) => r.map((x) => (x && typeof x === 'object' ? JSON.stringify(x) : x ?? ''))) }], catatan };
      const keys = [...new Set(arr.flatMap((r) => (r && typeof r === 'object' ? Object.keys(r) : ['nilai'])))];
      return { sheets: [{ name: 'JSON', rows: [keys, ...arr.map((r) => keys.map((key) => { const v = r && typeof r === 'object' ? r[key] : r; return v && typeof v === 'object' ? JSON.stringify(v) : v ?? ''; }))] }], catatan };
    }
    const d = O.deteksiDelimiter(s);
    if (d) return { sheets: [{ name: stem(file.name).slice(0, 31), rows: O.parseCsv(s, d) }], catatan };
    catatan.push('Tidak ada pemisah kolom terdeteksi; setiap baris menjadi satu sel.');
    return { sheets: [{ name: 'Teks', rows: s.split(/\r?\n/).map((l) => [l]) }], catatan };
  }
  if (k === 'excel') return { sheets: e === 'xlsx' ? await O.bacaXlsx(await bytes(file), file.name) : (await O.bacaOdf(await bytes(file), file.name)).sheets, catatan };
  if (k === 'html') { const t = htmlKeTabel(await decodeTeks(file)); if (!t.length) throw new O.OfficeError(`"${file.name}" tidak berisi tabel.`); return { sheets: t, catatan }; }
  if (k === 'word') {
    const { blok } = await keBlok(file);
    const tabel = blok.filter((b) => b.t === 'table');
    if (tabel.length) return { sheets: tabel.map((t, i) => ({ name: `Tabel ${i + 1}`, rows: t.rows })), catatan };
    catatan.push('Tidak ada tabel di dokumen; setiap paragraf menjadi satu baris.');
    return { sheets: [{ name: 'Teks', rows: blok.filter((b) => b.text).map((b) => [b.text]) }], catatan };
  }
  if (k === 'ppt') { const { blok } = await keBlok(file); catatan.push('Hanya teks slide.'); return { sheets: [{ name: 'Slide', rows: blok.filter((b) => b.text).map((b) => [b.text]) }], catatan }; }
  if (k === 'pdf') {
    const p = await bukaPdf(await file.arrayBuffer(), file.name); const rows = [];
    try {
      for (let i = 1; i <= p.numPages; i++) {
        if (signal?.aborted) throw new O.OfficeError('Dibatalkan.');
        onProgress?.(i / p.numPages, `Halaman ${i}/${p.numPages}`);
        for (const ln of (await p.teks(i)).split('\n')) if (ln.trim()) rows.push(ln.trim().split(/\t|\s{2,}/));
      }
    } finally { await p.destroy(); }
    if (!rows.length) throw new O.OfficeError(`"${file.name}" tidak berisi teks (kemungkinan hasil scan). OCR belum tersedia.`);
    catatan.push('Kolom ditebak dari spasi lebar; periksa hasilnya. Tabel kompleks mungkin tidak rapi.');
    return { sheets: [{ name: 'PDF', rows }], catatan };
  }
  throw new O.OfficeError(`"${file.name}" tidak bisa dijadikan tabel.`);
}

/** Seluruh file → { slides:[{title?,lines?,image?}], catatan } */
export async function keSlide(file, { signal, onProgress } = {}) {
  const k = kelas(file.name), catatan = [];
  if (k === 'gambar') { const g = await gambarBlok(file); return { slides: [{ image: g }], catatan }; }
  if (k === 'pdf') {
    const p = await bukaPdf(await file.arrayBuffer(), file.name); const slides = [];
    try {
      for (let i = 1; i <= p.numPages; i++) {
        if (signal?.aborted) throw new O.OfficeError('Dibatalkan.');
        onProgress?.(i / p.numPages, `Halaman ${i}/${p.numPages}`);
        const b = await p.halamanBlob(i, { lebarMaks: 1600, quality: 0.85 });
        const bm = await createImageBitmap(b);
        slides.push({ image: { bytes: new Uint8Array(await b.arrayBuffer()), type: 'jpeg', w: bm.width, h: bm.height } }); bm.close?.();
      }
    } finally { await p.destroy(); }
    catatan.push('Setiap halaman PDF menjadi gambar pada satu slide (tidak bisa diedit sebagai teks).');
    return { slides, catatan };
  }
  if (k === 'ppt') {
    const e = extOf(file.name);
    const sl = e === 'pptx' ? await O.bacaPptx(await bytes(file), file.name) : (await O.bacaOdf(await bytes(file), file.name)).slides;
    catatan.push('Hanya teks slide yang dipindahkan; gambar dan desain tidak ikut.');
    return { slides: sl.map((l) => ({ title: l[0] || '', lines: l.slice(1) })), catatan };
  }
  if (k === 'excel' || k === 'tabel') {
    const { sheets } = await keTabel(file); const slides = [];
    for (const s of sheets) for (let i = 0; i < Math.max(1, s.rows.length); i += 12) slides.push({ title: sheets.length > 1 ? s.name : stem(file.name), lines: s.rows.slice(i, i + 12).map((r) => r.join('  |  ')) });
    return { slides, catatan };
  }
  const { blok, catatan: c2 } = await keBlok(file, { signal, onProgress });
  const slides = []; let cur = null;
  const flush = () => { if (cur && (cur.title || cur.lines.length)) slides.push(cur); cur = null; };
  for (const b of blok) {
    if (b.t === 'h') { flush(); cur = { title: b.text, lines: [] }; }
    else if (b.t === 'img') { flush(); slides.push({ image: b }); }
    else if (b.t === 'table') { flush(); for (let i = 0; i < b.rows.length; i += 12) slides.push({ title: 'Tabel', lines: b.rows.slice(i, i + 12).map((r) => r.join('  |  ')) }); }
    else if (b.t === 'p' && b.text.trim()) { if (!cur) cur = { title: slides.length ? '' : stem(file.name), lines: [] }; if (cur.lines.length >= 7) { const t = cur.title; flush(); cur = { title: t ? `${t} (lanjutan)` : '', lines: [] }; } cur.lines.push(b.text); }
  }
  flush();
  if (!slides.length) throw new O.OfficeError(`"${file.name}" tidak berisi konten yang bisa dijadikan slide.`);
  return { slides, catatan: [...catatan, ...c2] };
}

/** decode gambar non-PNG/JPEG (gif, webp, bmp…) → PNG, hanya di browser. */
async function keRasterPng(bytes) {
  if (typeof createImageBitmap !== 'function' || typeof document === 'undefined') return null;
  const bm = await createImageBitmap(new Blob([bytes]));
  const c = document.createElement('canvas'); c.width = bm.width; c.height = bm.height;
  c.getContext('2d').drawImage(bm, 0, 0); bm.close?.();
  const b = await new Promise((r) => c.toBlob(r, 'image/png'));
  return new Uint8Array(await b.arrayBuffer());
}

/** Satu file apa pun → PDF. .docx memakai mesin tata letak setia (font, rata teks, spasi, gambar, tabel, margin). */
export async function keBerkasPdf(file, { signal, onProgress } = {}) {
  if (extOf(file.name) === 'pptx') {
    try {
      const { pptxKePdf } = await import('./pptx-pdf.js');
      const r = await pptxKePdf(await bytes(file), { onProgress });
      return { bytes: r.bytes, halaman: r.halaman, diganti: r.diganti, catatan: r.catatan.filter((c) => !/non-Latin/.test(c)), setia: true };
    } catch (e) { if (e?.name === 'AbortError') throw e; /* jatuh ke mode isi */ }
  }
  if (extOf(file.name) === 'docx') {
    try {
      const { docxKePdf } = await import('./docx-pdf.js');
      const r = await docxKePdf(await bytes(file), { signal, onProgress, decodeImage: keRasterPng });
      return { bytes: r.bytes, halaman: r.halaman, diganti: r.diganti, catatan: r.catatan.filter((c) => !/karakter non-Latin/.test(c)), setia: true };
    } catch (e) {
      if (e?.name === 'AbortError') throw e;
      const { blok } = await keBlok(file, { signal, onProgress });
      if (!blok.length) throw e;
      const r = await O.blokKePdf(blok);
      return { bytes: r.bytes, halaman: r.halaman, diganti: r.diganti, catatan: ['Tata letak asli tidak bisa dibaca (' + (e.message || 'error') + '); hanya isi teks yang dipindahkan.'], setia: false };
    }
  }
  const { blok, catatan } = await keBlok(file, { signal, onProgress });
  if (!blok.length) throw new O.OfficeError(`"${file.name}" tidak berisi konten.`);
  const r = await O.blokKePdf(blok);
  return { bytes: r.bytes, halaman: r.halaman, diganti: r.diganti, catatan, setia: false };
}

/** PDF → .docx dengan tata letak persis (lihat pdf-docx.js). */
export async function pdfKeDocxPersis(file, { signal, onProgress } = {}) {
  const { buatDocxPersis } = await import('./pdf-docx.js');
  const p = await bukaPdf(await file.arrayBuffer(), file.name);
  const pages = []; let adaTeks = 0;
  try {
    for (let i = 1; i <= p.numPages; i++) {
      if (signal?.aborted) throw new O.OfficeError('Dibatalkan.');
      onProgress?.((i - 1) / p.numPages * 0.9, `Halaman ${i}/${p.numPages}`);
      let pg; try { pg = await p.layoutHalaman(i); } catch (e) { console.warn('layout halaman', i, e); pg = await p.layoutHalaman(i, { gambarSaja: true }); }
      adaTeks += pg.lines.length; if (pg.gambarSaja) adaTeks += 1; pages.push(pg);
      await new Promise((r) => setTimeout(r, 0));
    }
  } finally { await p.destroy(); }
  const { bytes: out, teks } = await buatDocxPersis(pages);
  const catatan = [];
  const gSaja = pages.filter((x) => x.gambarSaja).length;
  if (gSaja) catatan.push(`${gSaja} halaman disisipkan sebagai gambar (tampilan sama persis, teksnya tidak bisa diedit).`);
  if (!adaTeks) catatan.push('PDF ini tidak berisi teks (hasil scan): halamannya disisipkan sebagai gambar; OCR belum tersedia.');
  else catatan.push('Teks bisa diedit per baris; gambar, garis, dan warna latar menjadi satu gambar latar per halaman.');
  return { bytes: out, halaman: pages.length, catatan, teks };
}
