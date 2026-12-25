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

/** Markdown → blok: judul, daftar, tabel pipa, kode; tanda tebal, miring, kode dan tautan dibersihkan. */
function inlineMd(t) {
  return t.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\[([^\]]+)\]\(([^)\s]+)[^)]*\)/g, (m, a, u) => (a === u ? a : `${a} (${u})`))
    .replace(/(\*\*|__)(.+?)\1/g, '$2').replace(/(^|[\s(])[*_]([^*_\s][^*_]*?)[*_](?=[\s).,;:!?]|$)/g, '$1$2').replace(/~~(.+?)~~/g, '$1').replace(/`([^`]+)`/g, '$1').replace(/<\/?[a-z][^>]*>/gi, '').replace(/\\([\\`*_{}\[\]()#+\-.!|>])/g, '$1');
}
export function mdKeBlok(src) {
  const out = []; const L = src.replace(/^\ufeff/, '').split(/\r?\n/);
  let para = [], i = 0;
  const flush = () => { if (para.length) { out.push({ t: 'p', text: inlineMd(para.join(' ')) }); para = []; } };
  const cells = (l) => l.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => inlineMd(c.trim().replace(/\\\|/g, '|')));
  while (i < L.length) {
    const ln = L[i];
    if (/^\s*(```|~~~)/.test(ln)) { // blok kode
      flush(); const tag = ln.trim().slice(0, 3); i++;
      while (i < L.length && !L[i].trim().startsWith(tag)) { out.push({ t: 'p', text: L[i], mono: true }); i++; }
      i++; continue;
    }
    if (!ln.trim()) { flush(); i++; continue; }
    let m;
    if ((m = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/.exec(ln))) { flush(); out.push({ t: 'h', text: inlineMd(m[2]), level: Math.min(3, m[1].length) }); i++; continue; }
    if (/^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(ln) && !para.length) { i++; continue; }
    if (/^\s{0,3}(=+|-+)\s*$/.test(ln) && para.length === 1) { out.push({ t: 'h', text: inlineMd(para[0]), level: /=/.test(ln) ? 1 : 2 }); para = []; i++; continue; }
    if (ln.includes('|') && i + 1 < L.length && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(L[i + 1])) { // tabel pipa
      flush(); const rows = [cells(ln)]; i += 2;
      while (i < L.length && L[i].trim() && L[i].includes('|')) { rows.push(cells(L[i])); i++; }
      out.push({ t: 'table', rows }); continue;
    }
    if ((m = /^(\s*)([-*+]|\d{1,3}[.)])\s+(?:\[( |x|X)\]\s+)?(.*)$/.exec(ln))) {
      flush(); const lvl = Math.min(3, Math.floor(m[1].replace(/\t/g, '    ').length / 2));
      const mark = /\d/.test(m[2]) ? m[2].replace(')', '.') : (m[3] ? (m[3] === ' ' ? '☐' : '☑') : '•');
      let t = m[4]; i++;
      while (i < L.length && /^\s{2,}\S/.test(L[i]) && !/^\s*([-*+]|\d{1,3}[.)])\s/.test(L[i])) { t += ' ' + L[i].trim(); i++; }
      out.push({ t: 'p', text: '    '.repeat(lvl) + (mark === '☐' || mark === '☑' ? '[' + (mark === '☑' ? 'x' : ' ') + '] ' : mark + ' ') + inlineMd(t) }); continue;
    }
    if ((m = /^\s{0,3}>\s?(.*)$/.exec(ln))) { flush(); out.push({ t: 'p', text: '“' + inlineMd(m[1]) + '”' }); i++; continue; }
    para.push(ln.trim()); i++;
  }
  flush();
  return out.filter((b) => b.rows || b.mono || b.text !== '');
}

function htmlKeBlok(src) {
  const doc = new DOMParser().parseFromString(src, 'text/html');
  doc.querySelectorAll('script,style,noscript,template').forEach((e) => e.remove());
  const out = [];
  const daftar = (list, lvl) => {
    let n = +list.getAttribute('start') || 1; const ol = list.tagName.toLowerCase() === 'ol';
    for (const li of list.children) {
      if (li.tagName.toLowerCase() !== 'li') continue;
      const kl = li.cloneNode(true); kl.querySelectorAll('ul,ol').forEach((x) => x.remove());
      const t = kl.textContent.replace(/\s+/g, ' ').trim();
      if (t) out.push({ t: 'p', text: '    '.repeat(Math.min(lvl, 3)) + (ol ? `${n}. ` : lvl ? '◦ ' : '• ') + t });
      n++;
      for (const sub of li.children) if (/^(ul|ol)$/i.test(sub.tagName)) daftar(sub, lvl + 1);
    }
  };
  const walk = (el) => {
    for (const c of el.children) {
      const tag = c.tagName.toLowerCase();
      if (/^h[1-6]$/.test(tag)) out.push({ t: 'h', text: c.textContent.trim(), level: Math.min(3, +tag[1]) });
      else if (tag === 'table') { const rows = [...c.querySelectorAll('tr')].map((r) => [...r.children].map((x) => x.textContent.trim())); if (rows.length) out.push({ t: 'table', rows }); }
      else if (tag === 'ul' || tag === 'ol') daftar(c, 0);
      else if (tag === 'p' || tag === 'pre' || tag === 'blockquote') { const t = c.textContent.trim(); if (t) out.push({ t: 'p', text: t }); }
      else if (tag === 'li') { const t = c.textContent.trim(); if (t) out.push({ t: 'p', text: '• ' + t }); }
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
    if (e === 'md') return { blok: mdKeBlok(s), catatan };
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
    catatan.push(e === 'pptx' ? 'Teks dan gambar slide ikut; warna latar dan animasi tidak.' : 'Hanya teks slide yang ikut; gambar dan desain tidak.');
    return { blok: sl.flatMap((l, i) => [{ t: 'h', text: `Slide ${i + 1}${l[0] ? ': ' + l[0] : ''}`, level: 2 }, ...l.slice(1).map((t) => ({ t: 'p', text: t })), ...(l.images || []).map((g) => ({ t: 'img', ...g }))]), catatan };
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

/** "1.234,50" / "1,234.50" / "-12" → string angka baku, atau null bila bukan angka (nol di depan = tetap teks). */
export function keAngka(t) {
  const x = t.trim().replace(/^\((.*)\)$/, '-$1');
  if (!/^[-+]?(?:Rp\.?\s?|\$|€)?\s?\d[\d.,]*$/.test(x)) return null;
  let v = x.replace(/^[-+]?(?:Rp\.?\s?|\$|€)?\s?/, (m) => (m.trim().startsWith('-') ? '-' : '')).replace(/\s/g, '');
  const neg = v.startsWith('-'); if (neg) v = v.slice(1);
  const dots = (v.match(/\./g) || []).length, com = (v.match(/,/g) || []).length;
  if (dots && com) { const dec = v.lastIndexOf('.') > v.lastIndexOf(',') ? '.' : ','; const g = dec === '.' ? ',' : '.'; v = v.split(g).join('').replace(dec, '.'); }
  else if (com) v = com > 1 || /^\d{1,3}(,\d{3})+$/.test(v) ? v.replace(/,/g, '') : v.replace(',', '.');
  else if (dots === 1 && /^[1-9]\d{0,2}\.\d{3}$/.test(v)) v = v.replace('.', '');
  else if (dots > 1) { if (!/^\d{1,3}(\.\d{3})+$/.test(v)) return null; v = v.replace(/\./g, ''); }
  if (!/^\d+(\.\d+)?$/.test(v)) return null;
  if (/^0\d/.test(v)) return null;
  if (v.replace('.', '').length > 15) return null;
  return (neg ? '-' : '') + v;
}
/** Segmen per baris (dengan posisi x) → baris sel; kolom ditentukan dari posisi awal teks yang berulang. */
export function kolomDariBaris(lines) {
  const multi = lines.filter((l) => l.length > 1);
  const starts = []; // klaster posisi x
  for (const l of multi) for (const g of l) { const k = starts.find((q) => Math.abs(q.x - g.x) <= 5); if (k) { k.n++; k.x = (k.x * (k.n - 1) + g.x) / k.n; } else starts.push({ x: g.x, n: 1 }); }
  const min = Math.max(2, Math.ceil(multi.length * 0.25));
  const cols = starts.filter((q) => q.n >= min).map((q) => q.x).sort((a, b) => a - b);
  return lines.map((l) => {
    if (cols.length < 2 || l.length < 2) return [l.map((g) => g.s).join(' ')];
    const row = Array(cols.length).fill('');
    for (const g of l) { let ci = 0; for (let i = 0; i < cols.length; i++) if (cols[i] <= g.x + 5) ci = i; row[ci] = row[ci] ? row[ci] + ' ' + g.s : g.s; }
    while (row.length > 1 && row[row.length - 1] === '') row.pop();
    return row.map((v) => { const n = keAngka(v); return n === null ? v : n; });
  });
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
    if (e === 'md') {
      const bl = mdKeBlok(s); const tb = bl.filter((b) => b.t === 'table');
      if (tb.length) return { sheets: tb.map((t, i) => ({ name: `Tabel ${i + 1}`, rows: t.rows.map((r) => r.map((v) => keAngka(v) ?? v)) })), catatan };
      catatan.push('Tidak ada tabel di dokumen; setiap paragraf menjadi satu baris.');
      return { sheets: [{ name: 'Teks', rows: bl.filter((b) => b.text).map((b) => [b.text]) }], catatan };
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
  if (k === 'ppt') { const { blok } = await keBlok(file); catatan.push('Hanya teks slide (gambar tidak masuk ke tabel).'); return { sheets: [{ name: 'Slide', rows: blok.filter((b) => b.text).map((b) => [b.text]) }], catatan }; }
  if (k === 'pdf') {
    const p = await bukaPdf(await file.arrayBuffer(), file.name); const sheets = []; let adaTabel = false;
    try {
      for (let i = 1; i <= p.numPages; i++) {
        if (signal?.aborted) throw new O.OfficeError('Dibatalkan.');
        onProgress?.(i / p.numPages, `Halaman ${i}/${p.numPages}`);
        const r = kolomDariBaris(await p.segmenBaris(i));
        if (r.length) { sheets.push(r); if (r.some((x) => x.length > 1)) adaTabel = true; }
      }
    } finally { await p.destroy(); }
    if (!sheets.length) throw new O.OfficeError(`"${file.name}" tidak berisi teks (kemungkinan hasil scan). OCR belum tersedia.`);
    const rows = sheets.flat();
    catatan.push(adaTabel ? 'Kolom ditebak dari posisi teks di halaman dan angka diubah menjadi angka sungguhan; periksa hasilnya. Tabel kompleks (sel gabungan, tanpa jarak antar kolom) mungkin tidak rapi.' : 'Tidak terdeteksi kolom; setiap baris teks menjadi satu baris sel.');
    return { sheets: [{ name: 'PDF', rows }], catatan };
  }
  throw new O.OfficeError(`"${file.name}" tidak bisa dijadikan tabel.`);
}

/** Satu slide bertubuh terlalu banyak → beberapa slide (lanjutan). */
function bagiSlide(title, lines) {
  const ls = lines.flatMap((x) => pecahTeks(x, 420)); const out = []; let cur = [], n = 0;
  for (const l of ls) { if (cur.length && (cur.length >= 9 || n + l.length > 900)) { out.push(cur); cur = []; n = 0; } cur.push(l); n += l.length; }
  out.push(cur);
  return out.map((x, i) => ({ title: i && title ? `${title} (lanjutan)` : title, lines: x }));
}
/** Pecah teks panjang di batas kalimat/kata agar muat di satu slide. */
export function pecahTeks(t, maks) {
  if (t.length <= maks) return [t];
  const out = []; let cur = '';
  for (const w of t.split(/(?<=[.!?;:])\s+|\s+/)) {
    if (cur && (cur + ' ' + w).length > maks) { out.push(cur); cur = w; } else cur = cur ? cur + ' ' + w : w;
  }
  if (cur) out.push(cur);
  return out;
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
    catatan.push(e === 'pptx' ? 'Teks dan gambar slide dipindahkan (gambar menjadi slide tersendiri); desain/animasi tidak ikut.' : 'Hanya teks slide yang dipindahkan; gambar dan desain tidak ikut.');
    return { slides: sl.flatMap((l) => [...bagiSlide(l[0] || '', l.slice(1)), ...(l.images || []).map((g) => ({ image: g }))]), catatan };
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
    else if (b.t === 'p' && b.text.trim()) {
      for (const potong of pecahTeks(b.text.trim(), 420)) {
        if (!cur) cur = { title: slides.length ? '' : stem(file.name), lines: [] };
        const jml = cur.lines.reduce((n, l) => n + l.length, 0);
        if (cur.lines.length >= 7 || (cur.lines.length && jml + potong.length > 800)) { const t = cur.title.replace(/ \(lanjutan\)$/, ''); flush(); cur = { title: t ? `${t} (lanjutan)` : '', lines: [] }; }
        cur.lines.push(potong);
      }
    }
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
  if (!blok.some((b) => b.rows || b.bytes || (b.text && b.text.trim()))) throw new O.OfficeError(`"${file.name}" tidak berisi konten.`);
  const r = await O.blokKePdf(blok, { ukuran: kelas(file.name) === 'word' ? 12 : 11 });
  if (kelas(file.name) === 'word') catatan.push('Tata letak ODT disederhanakan (teks, judul, tabel, gambar); jumlah halaman bisa berbeda dari aslinya.');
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
