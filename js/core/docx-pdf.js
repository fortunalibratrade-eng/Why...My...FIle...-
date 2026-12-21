/**
 * Word (.docx) → PDF yang setia pada tampilan: font, ukuran, tebal/miring/garis bawah/warna, rata kiri-tengah-kanan-justify,
 * indentasi, spasi baris & antarparagraf, daftar bernomor/berpoin, tabel (garis, warna latar, sel gabung kolom), gambar,
 * ukuran & margin halaman, pindah halaman, header/footer (nomor halaman), judul bergaya.
 *
 * Batasan jujur: hanya 14 font standar PDF (Times/Helvetica/Courier) — font lain dipetakan ke yang paling mirip;
 * aksara non-Latin tidak didukung; kotak teks, bentuk, rumus, dan footnote tidak digambar.
 * Tanpa DOM: berjalan di browser dan Node (untuk uji). Bergantung pada global JSZip dan PDFLib.
 */
import { bersihWinAnsi } from './office.js';

export class DocxError extends Error {}

// ------------------------------------------------------------------ XML mini
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const dec = (s) => (s.indexOf('&') < 0 ? s : s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (m, e) => {
  if (e[0] === '#') { const c = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); try { return String.fromCodePoint(c); } catch { return ''; } }
  return ENT[e.toLowerCase()] ?? m;
}));
const TAG = /<(\/?)([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
const ATTR = /([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
export function parseXml(src) {
  src = src.replace(/^\uFEFF/, '').replace(/<\?[\s\S]*?\?>/g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (m, t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;'));
  const root = { n: '#root', a: {}, c: [], t: '' };
  const st = [root];
  TAG.lastIndex = 0;
  let m;
  while ((m = TAG.exec(src))) {
    const top = st[st.length - 1];
    if (m[5] !== undefined) { top.t += dec(m[5]); continue; }
    if (m[1]) { if (st.length > 1) st.pop(); continue; }
    const a = {};
    if (m[3]) { ATTR.lastIndex = 0; let q; while ((q = ATTR.exec(m[3]))) a[q[1]] = dec(q[2] ?? q[3]); }
    const node = { n: m[2], a, c: [], t: '' };
    top.c.push(node);
    if (!m[4]) st.push(node);
  }
  return root.c[0] || root;
}
const kids = (n, name) => (n ? n.c.filter((x) => x.n === name) : []);
const kid = (n, name) => n?.c.find((x) => x.n === name);
const val = (n, name, attr = 'w:val') => kid(n, name)?.a[attr];
const num = (v) => (v === undefined || v === '' || Number.isNaN(+v) ? undefined : +v);
const on = (n, name) => { const k = kid(n, name); if (!k) return undefined; const v = k.a['w:val']; return !(v === '0' || v === 'false' || v === 'off' || v === 'none'); };
const tw = (v) => (num(v) === undefined ? undefined : num(v) / 20); // twips → pt

// ------------------------------------------------------------------ properti
function parseRPr(n) {
  if (!n) return {};
  const o = {};
  const f = kid(n, 'w:rFonts');
  if (f) { o.fontTheme = f.a['w:asciiTheme'] || f.a['w:hAnsiTheme']; o.font = f.a['w:ascii'] || f.a['w:hAnsi'] || f.a['w:cs'] || f.a['w:eastAsia']; if (!f.a['w:ascii'] && !f.a['w:hAnsi'] && !o.fontTheme) o.fontTheme = undefined; }
  const sz = num(val(n, 'w:sz')); if (sz) o.size = sz / 2;
  for (const [k, tag] of [['b', 'w:b'], ['i', 'w:i'], ['strike', 'w:strike'], ['caps', 'w:caps'], ['smallCaps', 'w:smallCaps'], ['hidden', 'w:vanish']]) { const v = on(n, tag); if (v !== undefined) o[k] = v; }
  const u = val(n, 'w:u'); if (u !== undefined) o.u = u !== 'none';
  const c = val(n, 'w:color'); if (c) o.color = c;
  const va = val(n, 'w:vertAlign'); if (va) o.vert = va;
  const hl = val(n, 'w:highlight'); if (hl) o.highlight = hl;
  const sh = kid(n, 'w:shd'); if (sh && sh.a['w:fill'] && sh.a['w:fill'] !== 'auto') o.shade = sh.a['w:fill'];
  const sp = num(val(n, 'w:spacing')); if (sp !== undefined) o.charSp = sp / 20;
  const rs = val(n, 'w:rStyle'); if (rs) o.rStyle = rs;
  return o;
}
function parsePPr(n) {
  if (!n) return {};
  const o = {};
  const jc = val(n, 'w:jc'); if (jc) o.jc = jc;
  const ind = kid(n, 'w:ind');
  if (ind) {
    o.ind = {};
    const l = tw(ind.a['w:left'] ?? ind.a['w:start']), r = tw(ind.a['w:right'] ?? ind.a['w:end']), fl = tw(ind.a['w:firstLine']), hg = tw(ind.a['w:hanging']);
    if (l !== undefined) o.ind.left = l; if (r !== undefined) o.ind.right = r;
    if (hg !== undefined) { o.ind.first = -hg; o.ind.firstSet = true; } else if (fl !== undefined) { o.ind.first = fl; o.ind.firstSet = true; }
  }
  const sp = kid(n, 'w:spacing');
  if (sp) {
    o.sp = {};
    const b = tw(sp.a['w:before']), a = tw(sp.a['w:after']), ln = num(sp.a['w:line']);
    if (b !== undefined) o.sp.before = b; if (a !== undefined) o.sp.after = a;
    if (ln !== undefined) { o.sp.line = ln; o.sp.rule = sp.a['w:lineRule'] || 'auto'; }
    if (sp.a['w:beforeLines'] && b === undefined) o.sp.before = (num(sp.a['w:beforeLines']) / 100) * 12;
    if (sp.a['w:afterLines'] && a === undefined) o.sp.after = (num(sp.a['w:afterLines']) / 100) * 12;
  }
  for (const [k, tag] of [['keepNext', 'w:keepNext'], ['keepLines', 'w:keepLines'], ['pageBreakBefore', 'w:pageBreakBefore'], ['widow', 'w:widowControl'], ['ctx', 'w:contextualSpacing']]) { const v = on(n, tag); if (v !== undefined) o[k] = v; }
  const np = kid(n, 'w:numPr');
  if (np) o.numPr = { id: val(np, 'w:numId'), lvl: num(val(np, 'w:ilvl')) ?? 0, has: !!kid(np, 'w:numId') };
  const tabs = kid(n, 'w:tabs');
  if (tabs) o.tabs = kids(tabs, 'w:tab').map((t) => ({ pos: tw(t.a['w:pos']), type: t.a['w:val'] || 'left', leader: t.a['w:leader'] || 'none' })).filter((t) => t.pos !== undefined);
  const sh = kid(n, 'w:shd'); if (sh && sh.a['w:fill'] && sh.a['w:fill'] !== 'auto') o.shade = sh.a['w:fill'];
  const pb = kid(n, 'w:pBdr'); if (pb) { o.bdr = {}; for (const s of ['top', 'bottom', 'left', 'right']) { const b = kid(pb, 'w:' + s); if (b && b.a['w:val'] && b.a['w:val'] !== 'nil' && b.a['w:val'] !== 'none') o.bdr[s] = { w: (num(b.a['w:sz']) || 4) / 8, color: b.a['w:color'] }; } }
  const fp = kid(n, 'w:framePr');
  if (fp && (fp.a['w:x'] !== undefined || fp.a['w:y'] !== undefined || fp.a['w:xAlign'] || fp.a['w:yAlign'])) o.frame = { x: tw(fp.a['w:x']), y: tw(fp.a['w:y']), w: tw(fp.a['w:w']), h: tw(fp.a['w:h']), hA: fp.a['w:hAnchor'] || 'text', vA: fp.a['w:vAnchor'] || 'text', xAlign: fp.a['w:xAlign'] };
  const ps = val(n, 'w:pStyle'); if (ps) o.pStyle = ps;
  return o;
}
const mergeP = (a, b) => ({ ...a, ...b, ind: { ...a.ind, ...b.ind }, sp: { ...a.sp, ...b.sp } });
const mergeR = (a, b) => ({ ...a, ...b });

// ------------------------------------------------------------------ paket & gaya
async function bukaZip(buf) {
  if (!globalThis.JSZip) throw new DocxError('Pustaka ZIP belum dimuat.');
  try { return await globalThis.JSZip.loadAsync(buf); } catch { throw new DocxError('File .docx rusak atau bukan dokumen Word.'); }
}
const norm = (base, target) => {
  if (target.startsWith('/')) return target.slice(1);
  const parts = (base + '/' + target).split('/'); const out = [];
  for (const p of parts) { if (p === '..') out.pop(); else if (p && p !== '.') out.push(p); }
  return out.join('/');
};
async function bacaRels(zip, path) {
  const f = zip.file(path); const map = {};
  if (!f) return map;
  const x = parseXml(await f.async('string'));
  for (const r of x.c) if (r.n === 'Relationship') map[r.a.Id] = { type: (r.a.Type || '').split('/').pop(), target: r.a.Target, ext: r.a.TargetMode === 'External' };
  return map;
}

function bangunGaya(x, theme) {
  const out = { styles: {}, def: { p: {}, r: {} }, defaultP: null, defaultT: null };
  if (!x) return out;
  const dd = kid(x, 'w:docDefaults');
  if (dd) { out.def.r = parseRPr(kid(kid(dd, 'w:rPrDefault'), 'w:rPr')); out.def.p = parsePPr(kid(kid(dd, 'w:pPrDefault'), 'w:pPr')); }
  for (const s of kids(x, 'w:style')) {
    const id = s.a['w:styleId']; if (!id) continue;
    const st = { id, type: s.a['w:type'], based: val(s, 'w:basedOn'), p: parsePPr(kid(s, 'w:pPr')), r: parseRPr(kid(s, 'w:rPr')), tbl: null };
    const tp = kid(s, 'w:tblPr'); if (tp) st.tbl = parseTblPr(tp);
    out.styles[id] = st;
    if (s.a['w:default'] === '1' && st.type === 'paragraph') out.defaultP = id;
    if (s.a['w:default'] === '1' && st.type === 'table') out.defaultT = id;
  }
  out.theme = theme;
  return out;
}
function resolveStyle(G, id, kind, guard = 0) {
  if (!id || !G.styles[id] || guard > 12) return { p: {}, r: {} };
  const s = G.styles[id];
  const base = s.based ? resolveStyle(G, s.based, kind, guard + 1) : {};
  return kind === 'p' ? { p: mergeP(base.p || {}, s.p), r: mergeR(base.r || {}, s.r) } : { p: mergeP(base.p || {}, s.p), r: mergeR(base.r || {}, s.r) };
}
function parseTblPr(tp) {
  const o = {};
  const bd = kid(tp, 'w:tblBorders');
  if (bd) { o.borders = {}; for (const s of ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']) { const b = kid(bd, 'w:' + s); if (b) o.borders[s] = brd(b); } }
  const w = kid(tp, 'w:tblW'); if (w) o.w = { type: w.a['w:type'], v: num(w.a['w:w']) };
  const jc = val(tp, 'w:jc'); if (jc) o.jc = jc;
  const ind = kid(tp, 'w:tblInd'); if (ind) o.ind = tw(ind.a['w:w']);
  const cm = kid(tp, 'w:tblCellMar');
  if (cm) { o.mar = {}; for (const s of ['top', 'left', 'bottom', 'right', 'start', 'end']) { const m = kid(cm, 'w:' + s); if (m) o.mar[s === 'start' ? 'left' : s === 'end' ? 'right' : s] = tw(m.a['w:w']); } }
  return o;
}
function brd(b) {
  const v = b.a['w:val'];
  if (!v || v === 'nil' || v === 'none') return null;
  return { w: Math.max(0.25, (num(b.a['w:sz']) || 4) / 8), color: b.a['w:color'] && b.a['w:color'] !== 'auto' ? b.a['w:color'] : '000000' };
}

function bangunNomor(x) {
  const out = { abs: {}, num: {} };
  if (!x) return out;
  for (const a of kids(x, 'w:abstractNum')) {
    const lv = {};
    for (const l of kids(a, 'w:lvl')) {
      lv[num(l.a['w:ilvl']) ?? 0] = { start: num(val(l, 'w:start')) ?? 1, fmt: val(l, 'w:numFmt') || 'decimal', text: val(l, 'w:lvlText') ?? '', p: parsePPr(kid(l, 'w:pPr')), r: parseRPr(kid(l, 'w:rPr')), suff: val(l, 'w:suff') || 'tab' };
    }
    out.abs[a.a['w:abstractNumId']] = lv;
  }
  for (const n of kids(x, 'w:num')) {
    const ov = {};
    for (const o of kids(n, 'w:lvlOverride')) { const s = num(val(o, 'w:startOverride')); if (s !== undefined) ov[num(o.a['w:ilvl']) ?? 0] = s; }
    out.num[n.a['w:numId']] = { abs: val(n, 'w:abstractNumId'), ov };
  }
  return out;
}
const ROMAN = [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']];
function fmtNum(n, fmt) {
  switch (fmt) {
    case 'lowerLetter': case 'upperLetter': { let s = ''; let k = n; while (k > 0) { s = String.fromCharCode(97 + ((k - 1) % 26)) + s; k = Math.floor((k - 1) / 26); } return fmt === 'upperLetter' ? s.toUpperCase() : s; }
    case 'lowerRoman': case 'upperRoman': { let s = ''; let k = n; for (const [v, r] of ROMAN) while (k >= v) { s += r; k -= v; } return fmt === 'upperRoman' ? s.toUpperCase() : s; }
    case 'decimalZero': return String(n).padStart(2, '0');
    case 'none': return '';
    default: return String(n);
  }
}
/** Simbol font (Symbol/Wingdings, area privat) → karakter yang ada di WinAnsi. */
function bulletChar(t) {
  if (!t) return '\u2022';
  const c = t.codePointAt(0);
  if (c >= 0xf000) return c === 0xf0a7 || c === 0xf0fc ? '-' : '\u2022';
  if ('•●○◦▪■□◘◙'.includes(t[0])) return t[0] === '○' || t[0] === '◦' ? 'o' : '\u2022';
  if (c === 0x2013 || c === 0x2014 || c === 0x2212 || c === 0x2010) return '-';
  if (/^[\x20-\x7e\xa1-\xff]$/.test(t[0])) return t[0];
  return '\u2022';
}

// ------------------------------------------------------------------ font
const FAM = (name) => {
  const n = String(name || '').toLowerCase();
  if (!n) return null;
  if (/courier|consolas|mono|menlo|monaco|lucida console|typewriter|fixed/.test(n)) return 'C';
  if (/times|cambria|georgia|garamond|palatino|book antiqua|bookman|century|minion|baskerville|didot|liberation serif|noto serif|merriweather|playfair|constantia|serif/.test(n) && !/sans/.test(n)) return 'T';
  return 'H';
};
const FONT_KEY = { T: ['Times-Roman', 'Times-Bold', 'Times-Italic', 'Times-BoldItalic'], H: ['Helvetica', 'Helvetica-Bold', 'Helvetica-Oblique', 'Helvetica-BoldOblique'], C: ['Courier', 'Courier-Bold', 'Courier-Oblique', 'Courier-BoldOblique'] };
const HL = { yellow: 'FFFF00', green: '00FF00', cyan: '00FFFF', magenta: 'FF00FF', blue: '0000FF', red: 'FF0000', darkBlue: '000080', darkCyan: '008080', darkGreen: '008000', darkMagenta: '800080', darkRed: '800000', darkYellow: '808000', darkGray: '808080', lightGray: 'C0C0C0', black: '000000', white: 'FFFFFF' };
const hex = (h) => { const m = /^[0-9a-f]{6}$/i.exec(h || ''); return m ? [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255] : [0, 0, 0]; };

// ------------------------------------------------------------------ parse dokumen
const EMU = 12700;
function parseDokumen({ zip, rels, G, N, media }) {
  const ctr = {}; // penghitung nomor per numId:level
  let lostChars = 0;

  const runProps = (pStyleR, pDirectR, rn) => {
    const rp = parseRPr(rn);
    const cs = rp.rStyle ? resolveStyle(G, rp.rStyle, 'p').r : {};
    return mergeR(mergeR(mergeR(G.def.r, pStyleR), cs), rp);
  };

  /** Isi paragraf → daftar atom mentah. */
  function paraItems(p, pStyleR, pDirectR) {
    const items = [];
    let fld = null; // { instr, phase, result }
    const pushText = (t, rpr) => { if (t) items.push({ k: 'text', text: t, r: rpr }); };
    const walk = (nodes, inheritR) => {
      for (const n of nodes) {
        switch (n.n) {
          case 'w:r': run(n); break;
          case 'w:hyperlink': case 'w:ins': case 'w:smartTag': case 'w:sdt': case 'w:sdtContent': case 'w:customXml': case 'w:fldSimple':
            if (n.n === 'w:fldSimple') { const ins = n.a['w:instr'] || ''; if (/\bPAGE\b/.test(ins)) { items.push({ k: 'field', f: 'PAGE', r: runProps(pStyleR, pDirectR, kid(kid(n, 'w:r'), 'w:rPr')) }); break; } if (/NUMPAGES/.test(ins)) { items.push({ k: 'field', f: 'NUMPAGES', r: runProps(pStyleR, pDirectR, kid(kid(n, 'w:r'), 'w:rPr')) }); break; } }
            walk(n.c, inheritR); break;
          case 'mc:AlternateContent': { const ch = kid(n, 'mc:Choice') || kid(n, 'mc:Fallback'); if (ch) walk(ch.c, inheritR); break; }
          case 'w:proofErr': case 'w:bookmarkStart': case 'w:bookmarkEnd': case 'w:del': case 'w:pPr': break;
          default: break;
        }
      }
    };
    const run = (r) => {
      const rpr = runProps(pStyleR, pDirectR, kid(r, 'w:rPr'));
      for (const ch of r.c) {
        switch (ch.n) {
          case 'w:fldChar': {
            const t = ch.a['w:fldCharType'];
            if (t === 'begin') fld = { instr: '', phase: 'instr' };
            else if (t === 'separate' && fld) { fld.phase = 'result'; if (/\bPAGE\b/.test(fld.instr) && !/PAGEREF/.test(fld.instr)) items.push({ k: 'field', f: 'PAGE', r: rpr }); else if (/NUMPAGES/.test(fld.instr)) items.push({ k: 'field', f: 'NUMPAGES', r: rpr }); else fld.keep = true; }
            else if (t === 'end') fld = null;
            break;
          }
          case 'w:instrText': if (fld) fld.instr += ch.t; break;
          case 'w:t': if (!fld || (fld.phase === 'result' && fld.keep)) pushText(ch.t, rpr); break;
          case 'w:tab': if (!fld || fld.phase === 'result') items.push({ k: 'tab', r: rpr }); break;
          case 'w:br': { const t = ch.a['w:type']; items.push(t === 'page' ? { k: 'pagebreak', r: rpr } : t === 'column' ? { k: 'pagebreak', r: rpr } : { k: 'br', r: rpr }); break; }
          case 'w:cr': items.push({ k: 'br', r: rpr }); break;
          case 'w:noBreakHyphen': pushText('-', rpr); break;
          case 'w:sym': { const c = parseInt(ch.a['w:char'] || '0', 16); pushText(c >= 0xf000 ? bulletChar(String.fromCodePoint(c)) : String.fromCodePoint(c || 63), rpr); break; }
          case 'w:drawing': { const im = drawing(ch); if (im) items.push({ ...im, r: rpr }); break; }
          case 'mc:AlternateContent': { const c = kid(ch, 'mc:Choice') || kid(ch, 'mc:Fallback'); const d = c && (function find(nn) { for (const x of nn.c) { if (x.n === 'w:drawing') return x; const f = find(x); if (f) return f; } return null; })(c); if (d) { const im = drawing(d); if (im) items.push({ ...im, r: rpr }); } break; }
          default: break;
        }
      }
    };
    walk(p.c.filter((x) => x.n !== 'w:pPr'), {});
    return items;
  }

  function drawing(d) {
    const inl = kid(d, 'wp:inline') || kid(d, 'wp:anchor');
    if (!inl) return null;
    const ext = kid(inl, 'wp:extent'); if (!ext) return null;
    let blip = null;
    const find = (n) => { if (n.n === 'a:blip') { blip = n; return; } n.c.forEach(find); };
    find(inl);
    if (!blip) return { k: 'img', w: +ext.a.cx / EMU, h: +ext.a.cy / EMU, id: null, floating: inl.n === 'wp:anchor' };
    const rid = blip.a['r:embed'];
    const crop = (() => { let c = null; const f = (n) => { if (n.n === 'a:srcRect') c = n.a; else n.c.forEach(f); }; f(inl); return c; })();
    let pos = null;
    if (inl.n === 'wp:anchor' && !kid(inl, 'wp:wrapTopAndBottom')) {
      const ph = kid(inl, 'wp:positionH'), pv = kid(inl, 'wp:positionV');
      const g = (n) => (n ? { rel: n.a.relativeFrom, off: kid(n, 'wp:posOffset') ? +kid(n, 'wp:posOffset').t / EMU : null, align: kid(n, 'wp:align')?.t?.trim() } : null);
      pos = { h: g(ph), v: g(pv), behind: inl.a.behindDoc === '1' };
    }
    return { k: 'img', w: +ext.a.cx / EMU, h: +ext.a.cy / EMU, id: rid, crop: crop ? { l: (+crop.l || 0) / 1e5, t: (+crop.t || 0) / 1e5, r: (+crop.r || 0) / 1e5, b: (+crop.b || 0) / 1e5 } : null, floating: inl.n === 'wp:anchor', pos };
  }

  function paragraf(p, tctx) {
    const pp = parsePPr(kid(p, 'w:pPr'));
    const styleId = pp.pStyle || G.defaultP;
    const rs = resolveStyle(G, styleId, 'p');
    let P = mergeP(mergeP(mergeP(G.def.p, tctx?.p || {}), rs.p), pp);
    // penomoran: dari paragraf langsung atau dari gaya
    let label = null;
    let np = pp.numPr?.has ? pp.numPr : (rs.p.numPr?.has ? { ...rs.p.numPr, lvl: pp.numPr?.lvl ?? rs.p.numPr.lvl } : null);
    if (np && np.id !== '0' && N.num[np.id]) {
      const nu = N.num[np.id]; const lv = N.abs[nu.abs]?.[np.lvl];
      if (lv) {
        const key = (l) => nu.abs + ':' + l;
        for (let l = np.lvl + 1; l < 9; l++) delete ctr[key(l)];
        ctr[key(np.lvl)] = (ctr[key(np.lvl)] ?? ((nu.ov[np.lvl] ?? lv.start) - 1)) + 1;
        const cnt = (l) => ctr[key(l)] ?? ((N.abs[nu.abs]?.[l]?.start ?? 1));
        let text = lv.text;
        if (lv.fmt === 'bullet') text = bulletChar(lv.text);
        else text = text.replace(/%(\d)/g, (m, d) => fmtNum(cnt(+d - 1), N.abs[nu.abs]?.[+d - 1]?.fmt || 'decimal'));
        label = { text, r: lv.r, suff: lv.suff };
        // indentasi level dipakai kecuali paragraf menimpa
        const li = lv.p.ind || {};
        P = { ...P, ind: { ...li, ...Object.fromEntries(Object.entries(rs.p.ind || {})), ...(pp.ind || {}) } };
        if (!pp.ind?.firstSet && !rs.p.ind?.firstSet && li.firstSet) P.ind.first = li.first;
        if (pp.ind?.left === undefined && rs.p.ind?.left === undefined && li.left !== undefined) P.ind.left = li.left;
      }
    }
    const sectPr = kid(kid(p, 'w:pPr'), 'w:sectPr');
    const items = paraItems(p, mergeR(tctx?.r || {}, rs.r), {});
    return { t: 'p', P, label, items, styleId, sect: sectPr ? parseSect(sectPr) : null, rBase: mergeR(mergeR(G.def.r, tctx?.r || {}), rs.r) };
  }

  function parseSect(s) {
    const pg = kid(s, 'w:pgSz'), mar = kid(s, 'w:pgMar'), pn = kid(s, 'w:pgNumType');
    const ref = {};
    for (const t of ['headerReference', 'footerReference']) for (const r of kids(s, 'w:' + t)) ref[(t[0] === 'h' ? 'h' : 'f') + ':' + (r.a['w:type'] || 'default')] = r.a['r:id'];
    const w = tw(pg?.a['w:w']) ?? 595.3, h = tw(pg?.a['w:h']) ?? 841.9;
    const land = pg?.a['w:orient'] === 'landscape' && w < h;
    return {
      w: land ? h : w, h: land ? w : h,
      top: tw(mar?.a['w:top']) ?? 72, bottom: tw(mar?.a['w:bottom']) ?? 72, left: tw(mar?.a['w:left'] ?? mar?.a['w:start']) ?? 72, right: tw(mar?.a['w:right'] ?? mar?.a['w:end']) ?? 72,
      header: tw(mar?.a['w:header']) ?? 36, footer: tw(mar?.a['w:footer']) ?? 36,
      titlePg: on(s, 'w:titlePg') ?? false, start: num(pn?.a['w:start']), type: val(s, 'w:type') || 'nextPage', ref,
    };
  }

  function tabel(t) {
    const tp = parseTblPr(kid(t, 'w:tblPr') || { c: [] });
    const sid = val(kid(t, 'w:tblPr'), 'w:tblStyle') || G.defaultT;
    const ts = sid && G.styles[sid] ? (function res(id, g) { const s = G.styles[id]; if (!s || g > 8) return {}; const b = s.based ? res(s.based, g + 1) : {}; return { ...b, ...(s.tbl || {}), borders: { ...b.borders, ...s.tbl?.borders }, mar: { ...b.mar, ...s.tbl?.mar } }; })(sid, 0) : {};
    const T = { ...ts, ...tp, borders: { ...ts.borders, ...tp.borders }, mar: { ...ts.mar, ...tp.mar } };
    const tctx = sid && G.styles[sid] ? resolveStyle(G, sid, 'p') : null;
    const grid = kids(kid(t, 'w:tblGrid'), 'w:gridCol').map((g) => tw(g.a['w:w']) || 0);
    const rows = [];
    for (const tr of kids(t, 'w:tr')) {
      const trp = kid(tr, 'w:trPr');
      const row = { header: !!kid(trp, 'w:tblHeader'), cant: !!kid(trp, 'w:cantSplit'), h: tw(kid(trp, 'w:trHeight')?.a['w:val']), cells: [] };
      let col = 0;
      const cellNodes = [];
      const collect = (nn) => { for (const c of nn.c) { if (c.n === 'w:tc') cellNodes.push(c); else if (c.n === 'w:sdt' || c.n === 'w:sdtContent') collect(c); } };
      collect(tr);
      for (const tc of cellNodes) {
        const cp = kid(tc, 'w:tcPr');
        const span = num(val(cp, 'w:gridSpan')) || 1;
        const vm = kid(cp, 'w:vMerge');
        const cb = kid(cp, 'w:tcBorders');
        const borders = {}; if (cb) for (const s of ['top', 'left', 'bottom', 'right']) { const b = kid(cb, 'w:' + s) || (s === 'left' ? kid(cb, 'w:start') : s === 'right' ? kid(cb, 'w:end') : null); if (b) borders[s] = brd(b) || 'none'; }
        const shd = kid(cp, 'w:shd');
        row.cells.push({ col, span, vmerge: vm ? (vm.a['w:val'] === 'restart' ? 'start' : 'cont') : null, w: tw(kid(cp, 'w:tcW')?.a['w:w']), borders, fill: shd && shd.a['w:fill'] && shd.a['w:fill'] !== 'auto' ? shd.a['w:fill'] : null, valign: val(cp, 'w:vAlign') || 'top', blocks: blokKonten(tc.c, tctx) });
        col += span;
      }
      rows.push(row);
    }
    return { t: 'tbl', T, grid, rows };
  }

  function blokKonten(nodes, tctx) {
    const out = [];
    for (const n of nodes) {
      if (n.n === 'w:p') out.push(paragraf(n, tctx));
      else if (n.n === 'w:tbl') out.push(tabel(n));
      else if (n.n === 'w:sdt') { const sc = kid(n, 'w:sdtContent'); if (sc) out.push(...blokKonten(sc.c, tctx)); }
    }
    return out;
  }
  return { blokKonten, parseSect, lost: () => lostChars };
}

// ------------------------------------------------------------------ layout
const NAT = { T: 1.15, H: 1.15, C: 1.13 };
const DEFAULT_SIZE = 10;

export async function docxKePdf(buf, { signal, onProgress, decodeImage } = {}) {
  const L = globalThis.PDFLib;
  if (!L) throw new DocxError('Pustaka PDF belum dimuat.');
  const zip = await bukaZip(buf);
  const docF = zip.file('word/document.xml');
  if (!docF) throw new DocxError('Bukan dokumen Word yang valid (word/document.xml tidak ada).');
  onProgress?.(0.05, 'Membaca gaya & isi');
  const rels = await bacaRels(zip, 'word/_rels/document.xml.rels');
  const stylesF = zip.file('word/styles.xml'), numF = zip.file('word/numbering.xml'), setF = zip.file('word/settings.xml'), coreF = zip.file('docProps/core.xml');
  const themeF = zip.file('word/theme/theme1.xml');
  let theme = {};
  if (themeF) { const t = await themeF.async('string'); theme = { major: /<a:majorFont>\s*<a:latin typeface="([^"]*)"/.exec(t)?.[1], minor: /<a:minorFont>\s*<a:latin typeface="([^"]*)"/.exec(t)?.[1] }; }
  const G = bangunGaya(stylesF ? parseXml(await stylesF.async('string')) : null, theme);
  const N = bangunNomor(numF ? parseXml(await numF.async('string')) : null);
  const settings = setF ? parseXml(await setF.async('string')) : null;
  const evenOdd = !!on(settings, 'w:evenAndOddHeaders');
  const defTab = tw(val(settings, 'w:defaultTabStop')) || 36;
  const doc = parseXml(await docF.async('string'));
  const body = kid(doc, 'w:body');
  if (!body) throw new DocxError('Isi dokumen tidak ditemukan.');
  const P = parseDokumen({ zip, rels, G, N });
  const blocks = P.blokKonten(body.c);
  const finalSect = P.parseSect(kid(body, 'w:sectPr') || { n: 'x', a: {}, c: [] });

  const pdf = await L.PDFDocument.create();
  const fontCache = {};
  const fonts = {};
  for (const fam of ['T', 'H', 'C']) for (let i = 0; i < 4; i++) fonts[fam + i] = await pdf.embedFont(FONT_KEY[fam][i]);
  const themeFont = (r) => (r.fontTheme ? (/major/i.test(r.fontTheme) ? theme.major : theme.minor) : null);
  const famOf = (r) => FAM(r.font || themeFont(r)) || 'T'; // tanpa info font → Times (default Word lama), kecuali tema menyebut sans
  const fontOf = (r) => fonts[famOf(r) + ((r.b ? 1 : 0) + (r.i ? 2 : 0))];
  let diganti = 0;
  const clean = (s) => { const c = bersihWinAnsi(s.replace(/\t/g, ' ')); diganti += c.diganti; return c.text; };
  void fontCache;

  // ---- gambar
  const imgCache = {};
  const catatan = new Set();
  async function ambilGambar(id) {
    if (!id) return null;
    if (id in imgCache) return imgCache[id];
    imgCache[id] = null;
    const rel = rels[id]; if (!rel || rel.ext) return null;
    const f = zip.file(norm('word', rel.target));
    if (!f) return null;
    const bytes = await f.async('uint8array');
    const ext = (rel.target.split('.').pop() || '').toLowerCase();
    try {
      if (ext === 'png') imgCache[id] = await pdf.embedPng(bytes);
      else if (ext === 'jpg' || ext === 'jpeg') imgCache[id] = await pdf.embedJpg(bytes);
      else if (decodeImage) { const png = await decodeImage(bytes, ext); if (png) imgCache[id] = await pdf.embedPng(png); }
      if (!imgCache[id]) catatan.add(`Gambar berformat .${ext} tidak bisa disertakan.`);
    } catch { catatan.add('Ada gambar yang tidak bisa dibaca dan dilewati.'); }
    return imgCache[id];
  }

  // ---- halaman
  const pages = []; // { sect, ops:[], num }
  let sect = null, sectIdx = 0, pageNo = 0, pg = null, y = 0, lastPageStartOfSection = false;
  const hf = {}; // cache header/footer terurai: key → blocks
  async function muatHF(kind, rid) {
    if (!rid) return null;
    const key = kind + rid; if (key in hf) return hf[key];
    const rel = rels[rid]; hf[key] = null;
    if (!rel) return null;
    const path = norm('word', rel.target);
    const f = zip.file(path); if (!f) return null;
    const x = parseXml(await f.async('string'));
    hf[key] = { blocks: P.blokKonten(x.c), rels: await bacaRels(zip, path.replace(/([^/]+)$/, '_rels/$1.rels')) };
    return hf[key];
  }
  const measureHF = async (s, which) => {
    // tinggi header/footer tipikal (untuk menentukan batas isi)
    let h = 0;
    for (const t of ['default', 'first']) {
      const e = await muatHF(which, s.ref[(which === 'header' ? 'h' : 'f') + ':' + t]);
      if (!e) continue;
      const ops = []; const tmp = { x: s.left, w: s.w - s.left - s.right, y: 0 };
      h = Math.max(h, await tataBlok(e.blocks, tmp, ops, { measureOnly: true, pageNum: 99, pageTotal: 99 }));
    }
    return h;
  };

  function mulaiSection(s) {
    sect = s; sect.bodyTop = s.top; sect.bodyBottom = s.h - s.bottom;
  }
  async function halamanBaru() {
    pageNo++;
    pg = { sect, ops: [], num: pageNo, secPage: pages.filter((p) => p.sect === sect).length + 1 };
    pages.push(pg);
    y = sect.bodyTop;
  }

  // ---- tata letak paragraf
  // Lebar TANPA kerning (pdf-lib menggambar tanpa kerning, jadi pengukuran harus sama).
  const wOf = (font, size, text) => {
    const sf = font.embedder?.font, enc = font.embedder?.encoding;
    if (!sf || !enc || !sf.getWidthOfGlyph) return font.widthOfTextAtSize(text, size);
    let w = 0;
    for (const ch of text) { try { w += sf.getWidthOfGlyph(enc.encodeUnicodeCodePoint(ch.codePointAt(0)).name); } catch { w += 500; } }
    return (w * size) / 1000;
  };

  /** Pecah items → atom terukur. */
  async function atomisasi(par, ctx) {
    const atoms = [];
    const base = par.rBase;
    const size0 = base.size || DEFAULT_SIZE;
    if (par.label) {
      const lr = mergeR(base, par.label.r);
      const lbl = clean(par.label.text);
      const f = fontOf(lr), sz = lr.size || size0;
      atoms.push({ k: 'label', text: lbl, font: f, size: sz, w: wOf(f, sz, lbl), r: lr });
      atoms.push({ k: par.label.suff === 'space' ? 'space' : par.label.suff === 'nothing' ? 'nil' : 'tab', size: sz, font: f, w: wOf(f, sz, ' '), r: lr, isLabelTab: true });
    }
    for (const it of par.items) {
      const r = it.r || base;
      if (r.hidden) continue;
      const font = fontOf(r); let size = r.size || size0;
      let rise = 0;
      if (r.vert === 'superscript') { rise = size * 0.35; size *= 0.65; } else if (r.vert === 'subscript') { rise = -size * 0.12; size *= 0.65; }
      const common = { font, size, r, rise };
      if (it.k === 'text') {
        let t = it.text.replace(/\r?\n/g, ' ');
        const sc = r.smallCaps && !r.caps;
        if (r.caps) t = t.toUpperCase();
        t = clean(t);
        // pecah menjadi kata & spasi
        const parts = t.split(/( +)/);
        for (const w of parts) {
          if (!w) continue;
          if (w[0] === ' ') atoms.push({ k: 'space', text: w, ...common, w: wOf(font, size, w) });
          else if (sc) { const up = w.toUpperCase(); atoms.push({ k: 'word', text: up, ...common, size: size * 0.82, w: wOf(font, size * 0.82, up) }); }
          else atoms.push({ k: 'word', text: w, ...common, w: wOf(font, size, w) + (r.charSp ? r.charSp * w.length : 0) });
        }
      } else if (it.k === 'tab') atoms.push({ k: 'tab', ...common, w: 0 });
      else if (it.k === 'br') atoms.push({ k: 'br', ...common, w: 0 });
      else if (it.k === 'pagebreak') atoms.push({ k: 'pagebreak', ...common, w: 0 });
      else if (it.k === 'field') {
        const s = it.f === 'PAGE' ? String(ctx.pageNum ?? '1') : String(ctx.pageTotal ?? '1');
        atoms.push({ k: 'word', text: s, ...common, w: wOf(font, size, s) });
      } else if (it.k === 'img') {
        const img = await ambilGambar(it.id);
        if (it.pos) { ctx.floats?.push({ img, w: it.w, h: it.h, pos: it.pos, crop: it.crop }); continue; }
        atoms.push({ k: 'img', ...common, img, iw: it.w, ih: it.h, crop: it.crop, w: it.w, h: it.h });
      }
    }
    return atoms;
  }

  /** Susun atom menjadi baris. */
  function barisKan(atoms, par, width) {
    const P = par.P; const ind = P.ind || {};
    const left = ind.left || 0, right = ind.right || 0, first = ind.first || 0;
    const tabs = [...(P.tabs || [])].filter((t) => t.type !== 'clear').sort((a, b) => a.pos - b.pos);
    if (par.label || first < 0) { /* tab implisit di indent kiri bila hanging */ }
    const lines = [];
    let line = null; let n = 0;
    const avail = (isFirst) => width - right - (left + (isFirst ? first : 0));
    const newLine = () => { line = { atoms: [], x0: left + (lines.length === 0 ? first : 0), maxW: avail(lines.length === 0), isFirst: lines.length === 0, brk: false, pb: false }; lines.push(line); };
    newLine();
    const curW = () => line.atoms.reduce((s, a) => s + a.w, 0);
    const tabStop = (x) => { // x relatif ke tepi kiri area teks
      for (const t of tabs) if (t.pos > x + 0.5) return t;
      if (first < 0 && x < left - 0.5) return { pos: left, type: 'left', leader: 'none' };
      const nx = Math.floor((x + 0.5) / defTab + 1) * defTab; return { pos: nx, type: 'left', leader: 'none' };
    };
    const justif = P.jc === 'both' || P.jc === 'distribute';
    const tol = () => (justif ? 0.6 + 0.1 * line.atoms.reduce((t, q) => t + (q.k === 'space' ? q.w : 0), 0) : 0.6);
    const trimEnd = () => { while (line.atoms.length && line.atoms[line.atoms.length - 1].k === 'space') line.atoms.pop(); };
    for (let i = 0; i < atoms.length; i++) {
      const a = atoms[i];
      if (a.k === 'br') { line.brk = true; newLine(); continue; }
      if (a.k === 'pagebreak') { line.pb = true; line.brk = true; newLine(); continue; }
      if (a.k === 'nil') continue;
      if (a.k === 'tab') {
        const x = line.x0 + curW();
        const st = tabStop(x);
        if (st.type === 'right' || st.type === 'center' || st.type === 'decimal') {
          // lebar teks sampai tab berikutnya / akhir paragraf
          let w = 0; for (let j = i + 1; j < atoms.length && atoms[j].k !== 'tab' && atoms[j].k !== 'br' && atoms[j].k !== 'pagebreak'; j++) w += atoms[j].w;
          const target = st.type === 'right' ? st.pos - w : st.pos - w / 2;
          a.w = Math.max(0, target - x); a.leader = st.leader;
        } else a.w = Math.max(0, st.pos - x);
        if (x + a.w > line.x0 + line.maxW + 0.01 && line.atoms.length) { /* tab melewati batas: tetap di baris */ a.w = Math.max(0, line.x0 + line.maxW - x); }
        line.atoms.push(a); continue;
      }
      if (a.k === 'space') { if (line.atoms.length) line.atoms.push(a); continue; }
      // kata / label / gambar
      if (curW() + a.w > line.maxW + tol() && line.atoms.some((q) => q.k !== 'space' && q.k !== 'tab')) {
        trimEnd(); newLine();
      }
      if (a.k === 'img' && a.w > line.maxW) { const s = line.maxW / a.w; a.h *= s; a.w = line.maxW; }
      if (a.k === 'word' && a.w > line.maxW + 0.01) {
        // kata lebih panjang dari baris: potong per karakter
        let rest = a.text;
        while (rest) {
          let k = rest.length; while (k > 1 && wOf(a.font, a.size, rest.slice(0, k)) > Math.max(10, line.maxW - curW())) k--;
          const piece = rest.slice(0, k); rest = rest.slice(k);
          line.atoms.push({ ...a, text: piece, w: wOf(a.font, a.size, piece) });
          if (rest) { trimEnd(); newLine(); }
        }
        continue;
      }
      line.atoms.push(a);
    }
    for (const l of lines) { while (l.atoms.length && l.atoms[l.atoms.length - 1].k === 'space') l.atoms.pop(); }
    if (lines.length > 1 && !lines[lines.length - 1].atoms.length && !lines[lines.length - 1].pb) lines.pop();
    return lines;
  }

  const lineMetrics = (l, par) => {
    const sp = par.P.sp || {};
    let size = 0, imgH = 0;
    for (const a of l.atoms) { if (a.k === 'img') imgH = Math.max(imgH, a.h); else size = Math.max(size, a.size || 0); }
    if (!size && !imgH) size = par.rBase.size || DEFAULT_SIZE;
    const fam = FAM(par.rBase.font || themeFont(par.rBase)) || 'T';
    const nat = Math.max(size * (NAT[fam] || 1.15), imgH ? imgH + size * 0.2 : 0);
    let h = nat;
    if (imgH) return { h: nat, nat, size: size || par.rBase.size || DEFAULT_SIZE, imgH };
    if (sp.line !== undefined) {
      if (sp.rule === 'exact') h = sp.line / 20;
      else if (sp.rule === 'atLeast') h = Math.max(nat, sp.line / 20);
      else h = nat * (sp.line / 240);
    }
    return { h, nat, size: size || par.rBase.size || DEFAULT_SIZE, imgH };
  };

  function gambarBaris(line, x, yTop, m, par, ops, contentW, justifyExtra, ctx) {
    const baseline = yTop + (m.imgH ? m.h : Math.min(m.nat, m.h)) - m.size * 0.22;
    let cx = x;
    const ind = par.P.ind || {};
    const lineW = line.atoms.reduce((s, a) => s + a.w, 0);
    const boxW = line.maxW;
    const jc = par.P.jc || 'left';
    let extra = 0, spaces = 0;
    if (jc === 'center') cx += Math.max(0, (boxW - lineW) / 2);
    else if (jc === 'right' || jc === 'end') cx += Math.max(0, boxW - lineW);
    else if ((jc === 'both' || jc === 'distribute') && justifyExtra && !line.brk) {
      spaces = line.atoms.filter((a) => a.k === 'space').length;
      if (spaces) extra = (boxW - lineW) / spaces;
    }
    void ind; void contentW; void ctx;
    for (const a of line.atoms) {
      if (a.k === 'space') {
        if (a.r.shade || a.r.highlight) { /* sorot lewat spasi */ ops.push({ t: 'rect', x: cx, y: baseline - m.size * 0.8, w: a.w + extra, h: m.size * 1.05, fill: hex(a.r.highlight ? HL[a.r.highlight] || 'FFFF00' : a.r.shade) }); }
        cx += a.w + extra; continue;
      }
      if (a.k === 'tab') {
        if (a.leader && a.leader !== 'none' && a.w > 4) {
          const ch = a.leader === 'hyphen' ? '-' : a.leader === 'underscore' ? '_' : '.';
          const f = a.font, cw = wOf(f, a.size, ch + ' ');
          const cnt = Math.floor((a.w - 2) / cw);
          if (cnt > 0) ops.push({ t: 'text', x: cx + a.w - cnt * cw, y: baseline, font: f, size: a.size, str: (ch + ' ').repeat(cnt).trimEnd(), color: hex(a.r.color) });
        }
        cx += a.w; continue;
      }
      if (a.k === 'img') {
        ops.push({ t: 'img', x: cx, y: baseline + m.size * 0.22 - a.h + (m.imgH ? 0 : 0), w: a.w, h: a.h, img: a.img, crop: a.crop, ph: !a.img });
        cx += a.w; continue;
      }
      if (a.r.highlight || a.r.shade) ops.push({ t: 'rect', x: cx, y: baseline - a.size * 0.82, w: a.w, h: a.size * 1.08, fill: hex(a.r.highlight ? HL[a.r.highlight] || 'FFFF00' : a.r.shade) });
      const col = hex(a.r.color && a.r.color !== 'auto' ? a.r.color : '000000');
      if (a.text) ops.push({ t: 'text', x: cx, y: baseline + (a.rise ? -a.rise : 0), font: a.font, size: a.size, str: a.text, color: col, sp: a.r.charSp });
      if (a.r.u) ops.push({ t: 'line', x1: cx, x2: cx + a.w, y: baseline + a.size * 0.12, w: Math.max(0.5, a.size / 24), color: col });
      if (a.r.strike) ops.push({ t: 'line', x1: cx, x2: cx + a.w, y: baseline - a.size * 0.28, w: Math.max(0.5, a.size / 26), color: col });
      cx += a.w;
    }
  }

  /** Tata satu paragraf mulai dari region.y; mengembalikan tinggi (mode ukur) atau menggambar & paginasi. */
  async function tataParagraf(par, region, ops, o) {
    const width = region.w;
    const ctx = { pageNum: o.pageNum ?? pg?.num ?? 1, pageTotal: o.pageTotal ?? 1, floats: o.measureOnly ? null : [] };
    const atoms = await atomisasi(par, ctx);
    const fr = par.P.frame;
    const lines = barisKan(atoms, par, fr && fr.w ? Math.min(fr.w, width + 1e4) : width);
    const sp = par.P.sp || {};
    const before = sp.before || 0;
    const after = par.P.ctx && o.nextStyle !== undefined && o.nextStyle === par.styleId ? 0 : (sp.after || 0);
    const metrics = lines.map((l) => lineMetrics(l, par));
    const total = metrics.reduce((s, m) => s + m.h, 0);
    if (o.measureOnly) return fr ? 0 : before + total + after;
    if (!pg) await halamanBaru();
    const floatOps = (yPara) => {
      for (const f of ctx.floats) {
        const pos = f.pos; const S = sect;
        const ax = (a, rel, wd) => { const base = rel === 'page' ? 0 : S.left; const span = rel === 'page' ? S.w : S.w - S.left - S.right; if (a.off !== null && a.off !== undefined && !a.align) return base + a.off; if (a.align === 'center') return base + (span - wd) / 2; if (a.align === 'right') return base + span - wd; return base; };
        const ay = (a, rel, ht) => { if (rel === 'paragraph' || rel === 'line') return yPara + (a.off || 0); const base = rel === 'page' ? 0 : S.top; const span = rel === 'page' ? S.h : S.h - S.top - S.bottom; if (a.off !== null && a.off !== undefined && !a.align) return base + a.off; if (a.align === 'center') return base + (span - ht) / 2; if (a.align === 'bottom') return base + span - ht; return base; };
        const x = ax(pos.h || { off: 0 }, pos.h?.rel, f.w), yy = ay(pos.v || { off: 0 }, pos.v?.rel, f.h);
        const op = { t: 'img', x, y: yy, w: f.w, h: f.h, img: f.img, crop: f.crop, ph: !f.img };
        if (pos.behind) pg.ops.unshift(op); else pg.ops.push(op);
      }
    };
    if (fr) {
      // paragraf berbingkai (framePr) dengan posisi mutlak: tidak memakai alur halaman
      const S = sect; const w0 = fr.w || (S.w - (fr.x || 0) - 10);
      const ox = fr.hA === 'page' ? (fr.x ?? 0) : fr.hA === 'margin' ? S.left + (fr.x ?? 0) : S.left + (fr.x ?? 0);
      const oy = fr.vA === 'page' ? (fr.y ?? 0) : fr.vA === 'margin' ? S.top + (fr.y ?? 0) : y + (fr.y ?? 0);
      let yy = oy;
      for (let k = 0; k < lines.length; k++) { gambarBaris(lines[k], ox + lines[k].x0, yy, metrics[k], par, pg.ops, w0, k < lines.length - 1 && !lines[k].brk, ctx); yy += metrics[k].h; }
      floatOps(oy);
      return 0;
    }

    let startNewPage = false;
    if (par.P.pageBreakBefore) startNewPage = true;
    const room = () => (o.bottom ?? sect.bodyBottom) - y;
    let spaceBefore = before;
    if (o.prevCtx && par.P.ctx && o.prevCtx.styleId === par.styleId) spaceBefore = 0;
    if (startNewPage && !(o.tableCell)) { if (pg && pg.ops.length) { await halamanBaru(); spaceBefore = 0; } else if (!pg) await halamanBaru(); }
    else if (!pg) await halamanBaru();

    let idx = 0;
    const yStartPara = y + spaceBefore;
    // keepNext: perlu muat bersama blok berikutnya
    if (!o.tableCell && par.P.keepNext && o.lookahead) {
      const need = spaceBefore + (par.P.keepLines ? total : metrics.slice(0, Math.min(2, metrics.length)).reduce((s, m) => s + m.h, 0)) + o.lookahead;
      if (need > room() && pg.ops.length && need < sect.bodyBottom - sect.bodyTop) { await halamanBaru(); spaceBefore = o.keepSpace ? spaceBefore : 0; }
    }
    let first = true;
    while (idx < lines.length) {
      let avail = room() - (first ? spaceBefore : 0);
      let take = 0, h = 0;
      while (idx + take < lines.length && h + metrics[idx + take].h <= avail + 0.01) { h += metrics[idx + take].h; take++; }
      const remaining = lines.length - idx;
      if (par.P.keepLines && first && take < remaining && pg.ops.length) take = 0;
      if (par.P.widow !== false) {
        if (take > 0 && take < remaining) { if (remaining - take < 2) take = Math.max(0, take - 1); if (first && take === 1 && remaining > 1) take = 0; }
      }
      if (take === 0) {
        if (!pg.ops.length && y <= sect.bodyTop + 0.5) take = 1; // halaman kosong pun tak muat: paksa 1 baris agar tidak macet
        else { await halamanBaru(); first = first && false; spaceBefore = 0; continue; }
      }
      if (first) y += spaceBefore;
      for (let k = 0; k < take; k++) {
        const l = lines[idx + k], m = metrics[idx + k];
        const x = region.x + l.x0;
        const justify = idx + k < lines.length - 1 && !l.brk;
        gambarBaris(l, x, y, m, par, pg.ops, width, justify, ctx);
        y += m.h;
        if (l.pb && idx + k < lines.length - 1) { idx += k + 1; take = -1; break; }
      }
      if (take === -1) { await halamanBaru(); first = false; spaceBefore = 0; continue; }
      // label garis/bingkai paragraf
      if (par.P.bdr && Object.keys(par.P.bdr).length) {
        const x1 = region.x + (par.P.ind?.left || 0), x2 = region.x + width - (par.P.ind?.right || 0);
        const top = y - h;
        for (const [s, b] of Object.entries(par.P.bdr)) {
          if (s === 'bottom') pg.ops.push({ t: 'line', x1, x2, y: y + 1, w: b.w, color: hex(b.color) });
          if (s === 'top') pg.ops.push({ t: 'line', x1, x2, y: top - 1, w: b.w, color: hex(b.color) });
        }
      }
      idx += take; first = false;
      if (idx < lines.length) await halamanBaru();
    }
    if (ctx.floats.length) floatOps(yStartPara);
    y += after;
    return 0;
  }

  // ---- tabel
  async function tataTabel(tb, region, ops, o) {
    const T = tb.T;
    const avail = region.w;
    const ncol = Math.max(tb.grid.length, ...tb.rows.map((r) => r.cells.reduce((s, c) => s + c.span, 0)), 1);
    let cols = tb.grid.length ? [...tb.grid] : Array.from({ length: ncol }, () => avail / ncol);
    while (cols.length < ncol) cols.push((cols.reduce((s, c) => s + c, 0) / (cols.length || 1)) || 50);
    let sum = cols.reduce((s, c) => s + c, 0);
    if (!sum) { cols = cols.map(() => avail / ncol); sum = avail; }
    if (T.w?.type === 'dxa' && T.w.v) { const tw2 = T.w.v / 20; if (tw2 < sum * 1.5) cols = cols.map((c) => (c * tw2) / sum); sum = cols.reduce((s, c) => s + c, 0); }
    else if (T.w?.type === 'pct' && T.w.v) { const t2 = (avail * T.w.v) / 5000; cols = cols.map((c) => (c * t2) / sum); sum = t2; }
    if (sum > avail + 0.5) { cols = cols.map((c) => (c * avail) / sum); sum = avail; }
    let x0 = region.x + (T.ind || 0);
    if (T.jc === 'center') x0 = region.x + (avail - sum) / 2; else if (T.jc === 'right' || T.jc === 'end') x0 = region.x + avail - sum;
    const mar = { top: 0, left: 5.4, bottom: 0, right: 5.4, ...T.mar };
    const bd = T.borders || {};
    const xAt = (c) => x0 + cols.slice(0, c).reduce((s, v) => s + v, 0);
    const wAt = (c, s) => cols.slice(c, c + s).reduce((v, w) => v + w, 0);
    const headerRows = []; for (const r of tb.rows) { if (r.header) headerRows.push(r); else break; }

    const rowLayout = async (row) => {
      // ukur tinggi tiap sel dengan menata ke ops sementara
      const cellRes = [];
      let maxH = row.h || 0;
      for (const cell of row.cells) {
        const cw = wAt(cell.col, cell.span) - mar.left - mar.right;
        const tmpOps = []; const save = { y, pg };
        let h = 0;
        for (const b of cell.blocks) h += await tataBlokMeasure(b, { x: 0, w: Math.max(10, cw) });
        y = save.y; pg = save.pg; void tmpOps;
        cellRes.push({ cell, h: h + mar.top + mar.bottom + 1 });
        if (cell.vmerge !== 'cont') maxH = Math.max(maxH, h + mar.top + mar.bottom + 1);
      }
      return { cellRes, h: maxH };
    };

    const drawRow = async (row, lay, top) => {
      for (const { cell } of lay.cellRes) {
        const cx = xAt(cell.col), cw = wAt(cell.col, cell.span);
        if (cell.fill) pg.ops.push({ t: 'rect', x: cx, y: top, w: cw, h: lay.h, fill: hex(cell.fill) });
        // isi
        const innerH = lay.cellRes.find((c) => c.cell === cell).h - mar.top - mar.bottom - 1;
        let oy = top + mar.top;
        if (cell.valign === 'center') oy += (lay.h - mar.top - mar.bottom - innerH) / 2; else if (cell.valign === 'bottom') oy += lay.h - mar.top - mar.bottom - innerH;
        if (cell.vmerge !== 'cont') {
          const saveY = y;
          y = oy;
          for (const b of cell.blocks) await tataBlok([b], { x: cx + mar.left, w: cw - mar.left - mar.right }, pg.ops, { tableCell: true, bottom: 1e9, pageNum: pg.num });
          y = saveY;
        }
        // garis
        const edge = (s) => {
          if (cell.borders[s] === 'none') return null;
          if (cell.borders[s]) return cell.borders[s];
          const isFirstRow = row === tb.rows[0], isLastRow = row === tb.rows[tb.rows.length - 1];
          const isFirstCol = cell.col === 0, isLastCol = cell.col + cell.span >= ncol;
          if (s === 'top') return isFirstRow ? bd.top : bd.insideH;
          if (s === 'bottom') return isLastRow ? bd.bottom : bd.insideH;
          if (s === 'left') return isFirstCol ? bd.left : bd.insideV;
          return isLastCol ? bd.right : bd.insideV;
        };
        for (const s of ['top', 'bottom', 'left', 'right']) {
          const b = edge(s); if (!b) continue;
          if (cell.vmerge === 'cont' && s === 'top') continue;
          const col = hex(b.color);
          if (s === 'top') pg.ops.push({ t: 'line', x1: cx, x2: cx + cw, y: top, w: b.w, color: col });
          else if (s === 'bottom') pg.ops.push({ t: 'line', x1: cx, x2: cx + cw, y: top + lay.h, w: b.w, color: col });
          else if (s === 'left') pg.ops.push({ t: 'line', x1: cx, x2: cx, y1: top, y2: top + lay.h, w: b.w, color: col, v: true });
          else pg.ops.push({ t: 'line', x1: cx + cw, x2: cx + cw, y1: top, y2: top + lay.h, w: b.w, color: col, v: true });
        }
      }
    };

    for (let ri = 0; ri < tb.rows.length; ri++) {
      const row = tb.rows[ri];
      const lay = await rowLayout(row);
      const bottom = sect.bodyBottom;
      if (!pg) await halamanBaru();
      if (y + lay.h > bottom && pg.ops.length) {
        await halamanBaru();
        // ulangi baris judul
        if (!row.header) for (const hr of headerRows) { const hl = await rowLayout(hr); await drawRow(hr, hl, y); y += hl.h; }
      }
      await drawRow(row, lay, y);
      y += lay.h;
    }
    y += 2;
  }

  // ukur tinggi blok (tanpa menggambar) di area sempit — untuk sel tabel
  async function tataBlokMeasure(b, region) {
    if (b.t === 'p') return tataParagraf(b, region, null, { measureOnly: true, pageNum: pg?.num ?? 1, pageTotal: 1 });
    if (b.t === 'tbl') {
      let h = 0;
      for (const r of b.rows) { let mh = r.h || 0; for (const c of r.cells) { let ch = 0; for (const bb of c.blocks) ch += await tataBlokMeasure(bb, { x: 0, w: Math.max(10, region.w / Math.max(1, r.cells.length) - 11) }); mh = Math.max(mh, ch + 2); } h += mh; }
      return h;
    }
    return 0;
  }

  /** Tata daftar blok. Mengembalikan total tinggi bila measureOnly. */
  async function tataBlok(list, region, ops, o = {}) {
    if (o.measureOnly) { let h = 0; for (const b of list) h += await tataBlokMeasure(b, region); return h; }
    let prev = null;
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (b.t === 'p') {
        let look = 0;
        if (b.P.keepNext && !o.tableCell) {
          const nx = list[i + 1];
          if (nx?.t === 'p') { const m = await tataParagraf(nx, region, null, { measureOnly: true, pageNum: pg?.num ?? 1 }); look = Math.min(m, (nx.rBase.size || DEFAULT_SIZE) * 3.2); }
          else look = 40;
        }
        await tataParagraf(b, region, ops, { ...o, prevCtx: prev, lookahead: look, nextStyle: list[i + 1]?.t === 'p' ? list[i + 1].styleId : null });
        prev = { styleId: b.styleId };
        if (b.sect && !o.tableCell && b !== list[list.length - 1] || (b.sect && !o.tableCell)) { await akhiriSection(b.sect); }
      } else if (b.t === 'tbl') { await tataTabel(b, region, ops, o); prev = null; }
    }
    return 0;
  }

  let pendingSect = null;
  async function akhiriSection(nextEndSect) {
    // paragraf ber-sectPr = akhir section; section berikutnya dimulai halaman baru (kecuali "continuous")
    pendingSect = nextEndSect;
    sectionsDone.push({ sect, upTo: pages.length });
    const ns = nextEndSect;
    void ns;
  }
  const sectionsDone = [];

  // ---- jalankan layout
  // Pemetaan section: sectPr pada paragraf mendefinisikan section yang DIAKHIRI paragraf itu.
  const sectList = [];
  { // kumpulkan sectPr berurutan: tiap paragraf ber-sectPr menutup satu section
    const walkS = (list) => { for (const b of list) if (b.t === 'p' && b.sect) sectList.push(b.sect); };
    walkS(blocks);
    sectList.push(finalSect);
  }
  for (const s of sectList) { s.hh = await measureHF(s, 'header'); s.fh = await measureHF(s, 'footer'); }
  let si = 0;
  const useSect = (i) => { const s = sectList[Math.min(i, sectList.length - 1)]; s.bodyTop = Math.max(s.top, (s.hh ? s.header + s.hh + 4 : 0)); s.bodyBottom = s.h - Math.max(s.bottom, (s.fh ? s.footer + s.fh + 4 : 0)); return s; };
  sect = useSect(0);
  onProgress?.(0.15, 'Menata halaman');
  await halamanBaru();
  const region = () => ({ x: sect.left, w: sect.w - sect.left - sect.right });
  let count = 0;
  for (let i = 0; i < blocks.length; i++) {
    if (signal?.aborted) throw new DOMException('Dibatalkan', 'AbortError');
    const b = blocks[i];
    if (b.t === 'p') {
      let look = 0;
      if (b.P.keepNext) { const nx = blocks[i + 1]; if (nx?.t === 'p') { const m = await tataParagraf(nx, region(), null, { measureOnly: true, pageNum: pg.num }); look = Math.min(m, (nx.rBase.size || DEFAULT_SIZE) * 3.2); } else look = 40; }
      await tataParagraf(b, region(), pg.ops, { lookahead: look, nextStyle: blocks[i + 1]?.t === 'p' ? blocks[i + 1].styleId : null, prevCtx: i > 0 && blocks[i - 1].t === 'p' ? { styleId: blocks[i - 1].styleId } : null });
      if (b.sect) {
        si++;
        const nextType = sectList[Math.min(si, sectList.length - 1)].type;
        sect = useSect(si);
        if (i < blocks.length - 1 && nextType !== 'continuous') await halamanBaru();
        else if (i < blocks.length - 1) { /* continuous: lanjut di halaman yang sama */ }
        if (sect.start) pageNo = sect.start - 1 + (nextType !== 'continuous' ? 0 : 0);
      }
    } else if (b.t === 'tbl') {
      await tataTabel(b, region(), pg.ops, {});
    }
    if (++count % 20 === 0) { onProgress?.(0.15 + 0.6 * (i / blocks.length), `Menata halaman ${pages.length}`); await new Promise((r) => setTimeout(r, 0)); }
  }
  // buang halaman kosong terakhir (dibuat oleh page break di akhir)
  while (pages.length > 1 && !pages[pages.length - 1].ops.length) pages.pop();
  void pendingSect; void lastPageStartOfSection; void sectIdx;

  // ---- header/footer + gambar ke PDF
  onProgress?.(0.8, 'Menyusun PDF');
  const total = pages.length;
  for (const p of pages) {
    const s = p.sect;
    const isFirst = s.titlePg && p.secPage === 1;
    const even = evenOdd && p.num % 2 === 0;
    for (const which of ['header', 'footer']) {
      const k = (which === 'header' ? 'h' : 'f') + ':' + (isFirst ? 'first' : even ? 'even' : 'default');
      let e = await muatHF(which, s.ref[k]);
      if (!e && !isFirst && even) e = await muatHF(which, s.ref[(which === 'header' ? 'h' : 'f') + ':default']);
      if (!e) continue;
      const save = { y, pg };
      const reg = { x: s.left, w: s.w - s.left - s.right };
      const fake = { sect: s, ops: p.ops, num: p.num };
      pg = fake;
      if (which === 'header') { y = s.header; } else {
        const h = await tataBlok(e.blocks, reg, null, { measureOnly: true, pageNum: p.num, pageTotal: total });
        y = s.h - s.footer - h;
      }
      const savedBottom = sect;
      sect = { ...s, bodyBottom: 1e9, bodyTop: 0 };
      const relsBackup = rels; void relsBackup;
      await tataBlok(e.blocks, reg, p.ops, { pageNum: p.num, pageTotal: total, bottom: 1e9 });
      sect = savedBottom; y = save.y; pg = save.pg;
    }
  }

  // ---- render
  for (let n = 0; n < pages.length; n++) {
    const p = pages[n];
    const page = pdf.addPage([p.sect.w, p.sect.h]);
    const H = p.sect.h;
    for (const op of p.ops) {
      if (op.t === 'rect') page.drawRectangle({ x: op.x, y: H - op.y - op.h, width: op.w, height: op.h, color: L.rgb(...op.fill) });
      else if (op.t === 'line') {
        if (op.v) page.drawLine({ start: { x: op.x1, y: H - op.y1 }, end: { x: op.x2, y: H - op.y2 }, thickness: op.w, color: L.rgb(...op.color) });
        else page.drawLine({ start: { x: op.x1, y: H - op.y }, end: { x: op.x2, y: H - op.y }, thickness: op.w, color: L.rgb(...op.color) });
      } else if (op.t === 'text') {
        if (op.str) page.drawText(op.str, { x: op.x, y: H - op.y, size: op.size, font: op.font, color: L.rgb(...op.color), ...(op.sp ? { characterSpacing: op.sp } : {}) });
      } else if (op.t === 'img') {
        if (op.img) {
          let { x, y: yy, w, h } = op;
          const iw = op.img.width, ih = op.img.height;
          if (op.crop && (op.crop.l || op.crop.r || op.crop.t || op.crop.b)) {
            // pangkas lewat clip: gambar diperbesar, bagian luar dipotong dengan kotak putih tidak mungkin → gunakan skala & offset sederhana
            const fw = 1 - op.crop.l - op.crop.r, fh = 1 - op.crop.t - op.crop.b;
            if (fw > 0.05 && fh > 0.05) { const W = w / fw, Hh = h / fh; page.pushOperators(L.pushGraphicsState(), L.moveTo(x, H - yy - h), L.lineTo(x + w, H - yy - h), L.lineTo(x + w, H - yy), L.lineTo(x, H - yy), L.closePath(), L.clip(), L.endPath()); page.drawImage(op.img, { x: x - op.crop.l * W, y: H - yy - h - op.crop.b * Hh, width: W, height: Hh }); page.pushOperators(L.popGraphicsState()); continue; }
          }
          void iw; void ih;
          page.drawImage(op.img, { x, y: H - yy - h, width: w, height: h });
        } else {
          page.drawRectangle({ x: op.x, y: H - op.y - op.h, width: op.w, height: op.h, borderColor: L.rgb(0.6, 0.6, 0.6), borderWidth: 0.6 });
        }
      }
    }
    if (n % 10 === 0) { onProgress?.(0.8 + 0.18 * (n / pages.length), `Menggambar halaman ${n + 1}/${pages.length}`); await new Promise((r) => setTimeout(r, 0)); }
  }
  if (coreF) { const t = /<dc:title>([^<]*)/.exec(await coreF.async('string'))?.[1]; if (t) try { pdf.setTitle(dec(t)); } catch { /* abaikan */ } }
  pdf.setProducer('MyFile'); pdf.setCreator('MyFile');
  const bytes = await pdf.save();
  if (diganti) catatan.add(`${diganti} karakter non-Latin diganti “?”.`);
  return { bytes, halaman: pages.length, diganti, catatan: [...catatan] };
}
