/**
 * PowerPoint (.pptx) → PDF: satu halaman per slide, seukuran slide. Membaca posisi bentuk, teks (ukuran, tebal/miring, warna,
 * rata, poin), isian warna datar, gambar, tabel, dan latar. Placeholder mewarisi posisi/ukuran huruf dari layout & master.
 * Batas jujur: tanpa gradien/bayangan/efek, grafik (chart), SmartArt, animasi, dan font non-standar (dipetakan ke Times/Helvetica/Courier).
 */
import { parseXml } from './docx-pdf.js';
import { bersihWinAnsi } from './office.js';

const kids = (n, name) => (n ? n.c.filter((x) => x.n === name) : []);
const kid = (n, name) => n?.c.find((x) => x.n === name);
const find = (n, name) => { if (!n) return null; if (n.n === name) return n; for (const c of n.c) { const r = find(c, name); if (r) return r; } return null; };
const EMU = 12700;
const norm = (base, target) => { if (target.startsWith('/')) return target.slice(1); const out = []; for (const p of (base + '/' + target).split('/')) { if (p === '..') out.pop(); else if (p && p !== '.') out.push(p); } return out.join('/'); };
const hex = (h) => [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255];
async function rels(zip, path) {
  const f = zip.file(path); const m = {}; if (!f) return m;
  for (const r of parseXml(await f.async('string')).c) m[r.a.Id] = { type: (r.a.Type || '').split('/').pop(), target: r.a.Target };
  return m;
}
const famOf = (n) => { n = String(n || '').toLowerCase(); if (/courier|consolas|mono/.test(n)) return 'C'; if (/times|cambria|georgia|garamond|serif|palatino/.test(n) && !/sans/.test(n)) return 'T'; return 'H'; };
const FONTS = { T: ['Times-Roman', 'Times-Bold', 'Times-Italic', 'Times-BoldItalic'], H: ['Helvetica', 'Helvetica-Bold', 'Helvetica-Oblique', 'Helvetica-BoldOblique'], C: ['Courier', 'Courier-Bold', 'Courier-Oblique', 'Courier-BoldOblique'] };

export async function pptxKePdf(buf, { onProgress } = {}) {
  const L = globalThis.PDFLib;
  const zip = await globalThis.JSZip.loadAsync(buf);
  const pres = zip.file('ppt/presentation.xml'); if (!pres) throw new Error('Bukan file PowerPoint yang valid.');
  const px = parseXml(await pres.async('string'));
  const sz = kid(px, 'p:sldSz'); const SW = +(sz?.a.cx || 9144000) / EMU, SH = +(sz?.a.cy || 6858000) / EMU;
  const prels = await rels(zip, 'ppt/_rels/presentation.xml.rels');
  const slidePaths = kids(kid(px, 'p:sldIdLst'), 'p:sldId').map((s) => norm('ppt', prels[s.a['r:id']]?.target || '')).filter((p) => zip.file(p));
  // tema warna
  const theme = {};
  const tf = zip.file('ppt/theme/theme1.xml');
  let themeFonts = {};
  if (tf) {
    const t = await tf.async('string');
    for (const m of t.matchAll(/<a:(dk1|lt1|dk2|lt2|accent[1-6]|hlink|folHlink)>\s*<a:(?:srgbClr val|sysClr val="[^"]*" lastClr)="([0-9A-Fa-f]{6})"/g)) theme[m[1]] = m[2];
    themeFonts = { major: /<a:majorFont>\s*<a:latin typeface="([^"]*)"/.exec(t)?.[1], minor: /<a:minorFont>\s*<a:latin typeface="([^"]*)"/.exec(t)?.[1] };
  }
  const clrMap = { bg1: 'lt1', tx1: 'dk1', bg2: 'lt2', tx2: 'dk2' };
  const colorOf = (n) => {
    const f = find(n, 'a:srgbClr') || find(n, 'a:schemeClr') || find(n, 'a:sysClr'); if (!f) return null;
    if (f.n === 'a:srgbClr') return f.a.val;
    if (f.n === 'a:sysClr') return f.a.lastClr || '000000';
    const v = f.a.val; return theme[clrMap[v] || v] || (v === 'bg1' ? 'FFFFFF' : '000000');
  };
  const pdf = await L.PDFDocument.create();
  const fonts = {}; for (const k of ['T', 'H', 'C']) for (let i = 0; i < 4; i++) fonts[k + i] = await pdf.embedFont(FONTS[k][i]);
  let diganti = 0; const catatan = new Set();
  const imgCache = {};
  const getImg = async (path) => {
    if (path in imgCache) return imgCache[path]; imgCache[path] = null;
    const f = zip.file(path); if (!f) return null;
    const bytes = await f.async('uint8array'); const ext = path.split('.').pop().toLowerCase();
    try { imgCache[path] = ext === 'png' ? await pdf.embedPng(bytes) : (ext === 'jpg' || ext === 'jpeg') ? await pdf.embedJpg(bytes) : null; } catch { /* abaikan */ }
    if (!imgCache[path]) catatan.add(`Gambar .${ext} tidak bisa disertakan.`);
    return imgCache[path];
  };
  const loadPart = async (path) => { const f = zip.file(path); return f ? parseXml(await f.async('string')) : null; };

  // placeholder dari layout/master: peta type/idx → { xfrm, lst }
  const phMap = (root) => {
    const m = [];
    const walk = (n) => { for (const c of n.c) { if (c.n === 'p:sp') { const ph = find(kid(c, 'p:nvSpPr'), 'p:ph'); if (ph) m.push({ type: ph.a.type || 'body', idx: ph.a.idx, xfrm: xf(kid(kid(c, 'p:spPr'), 'a:xfrm')), lst: kid(kid(c, 'p:txBody'), 'a:lstStyle') }); } else if (c.n === 'p:grpSp' || c.n === 'p:spTree') walk(c); } };
    walk(find(root, 'p:spTree') || root); return m;
  };
  const xf = (n) => { if (!n) return null; const o = kid(n, 'a:off'), e = kid(n, 'a:ext'); if (!o || !e) return null; return { x: +o.a.x / EMU, y: +o.a.y / EMU, w: +e.a.cx / EMU, h: +e.a.cy / EMU, rot: +(n.a.rot || 0) / 60000, chO: kid(n, 'a:chOff'), chE: kid(n, 'a:chExt') }; };
  const bgColor = (root) => { const bg = find(root, 'p:bg'); if (!bg) return null; const fill = find(bg, 'a:solidFill'); return fill ? colorOf(fill) : null; };

  for (let si = 0; si < slidePaths.length; si++) {
    const sp = slidePaths[si];
    const slide = await loadPart(sp); const srel = await rels(zip, sp.replace(/([^/]+)$/, '_rels/$1.rels'));
    const layPath = Object.values(srel).find((r) => r.type === 'slideLayout'); const lp = layPath ? norm('ppt/slides', layPath.target) : null;
    const layout = lp ? await loadPart(lp) : null; const lrel = lp ? await rels(zip, lp.replace(/([^/]+)$/, '_rels/$1.rels')) : {};
    const mpR = Object.values(lrel).find((r) => r.type === 'slideMaster'); const mp = mpR ? norm('ppt/slideLayouts', mpR.target) : null;
    const master = mp ? await loadPart(mp) : null;
    const lph = layout ? phMap(layout) : [], mph = master ? phMap(master) : [];
    const page = pdf.addPage([SW, SH]);
    const bg = bgColor(slide) || bgColor(layout) || bgColor(master) || 'FFFFFF';
    page.drawRectangle({ x: 0, y: 0, width: SW, height: SH, color: L.rgb(...hex(bg)) });
    const txStyle = (type) => kid(kid(master, 'p:txStyles'), /title/.test(type) ? 'p:titleStyle' : /body|subTitle|obj/.test(type) ? 'p:bodyStyle' : 'p:otherStyle');
    const findPh = (ph) => { if (!ph) return {}; const t = ph.a.type || 'body'; const byIdx = (arr) => arr.find((p) => ph.a.idx !== undefined && p.idx === ph.a.idx) || arr.find((p) => p.type === t) || (t === 'body' ? null : null); return { l: byIdx(lph), m: byIdx(mph) }; };

    const drawShapes = async (nodes, T) => { // T: transformasi grup {sx,sy,ox,oy}
      for (const n of nodes) {
        if (n.n === 'p:grpSp') {
          const gx = xf(kid(kid(n, 'p:grpSpPr'), 'a:xfrm'));
          let nt = T;
          if (gx && gx.chO && gx.chE) { const cx = +gx.chE.a.cx / EMU || gx.w, cy = +gx.chE.a.cy / EMU || gx.h; const sx = gx.w / cx, sy = gx.h / cy; nt = { sx: sx * T.sx, sy: sy * T.sy, ox: T.ox + (gx.x - (+gx.chO.a.x / EMU) * sx) * T.sx, oy: T.oy + (gx.y - (+gx.chO.a.y / EMU) * sy) * T.sy }; }
          await drawShapes(n.c, nt); continue;
        }
        const isPic = n.n === 'p:pic', isGF = n.n === 'p:graphicFrame';
        if (!['p:sp', 'p:cxnSp'].includes(n.n) && !isPic && !isGF) continue;
        const spPr = kid(n, 'p:spPr');
        const ph = find(kid(n, 'p:nvSpPr'), 'p:ph');
        const inh = findPh(ph);
        let g = isGF ? xf(kid(n, 'p:xfrm')) : xf(kid(spPr, 'a:xfrm')) || inh.l?.xfrm || inh.m?.xfrm;
        if (!g) continue;
        const X = T.ox + g.x * T.sx, Y = T.oy + g.y * T.sy, Wd = g.w * T.sx, Ht = g.h * T.sy;
        const py = SH - Y - Ht;
        if (isPic) {
          const blip = find(n, 'a:blip'); const rel = blip && srel[blip.a['r:embed']];
          const img = rel ? await getImg(norm('ppt/slides', rel.target)) : null;
          if (img) {
            const sr = find(n, 'a:srcRect');
            if (sr && (sr.a.l || sr.a.r || sr.a.t || sr.a.b)) { const l = +(sr.a.l || 0) / 1e5, r = +(sr.a.r || 0) / 1e5, t = +(sr.a.t || 0) / 1e5, b = +(sr.a.b || 0) / 1e5, fw = 1 - l - r, fh = 1 - t - b; if (fw > 0.05 && fh > 0.05) { const W2 = Wd / fw, H2 = Ht / fh; page.pushOperators(L.pushGraphicsState(), L.moveTo(X, py), L.lineTo(X + Wd, py), L.lineTo(X + Wd, py + Ht), L.lineTo(X, py + Ht), L.closePath(), L.clip(), L.endPath()); page.drawImage(img, { x: X - l * W2, y: py - b * H2, width: W2, height: H2 }); page.pushOperators(L.popGraphicsState()); continue; } }
            page.drawImage(img, { x: X, y: py, width: Wd, height: Ht });
          }
          continue;
        }
        if (isGF) { // tabel
          const tbl = find(n, 'a:tbl'); if (!tbl) { catatan.add('Grafik/diagram tidak ikut.'); continue; }
          const cols = kids(kid(tbl, 'a:tblGrid'), 'a:gridCol').map((c) => (+c.a.w / EMU) * T.sx);
          let yy = Y;
          for (const tr of kids(tbl, 'a:tr')) {
            const h = (+tr.a.h / EMU) * T.sy; let xx = X; let ci = 0;
            for (const tc of kids(tr, 'a:tc')) {
              const span = +(tc.a.gridSpan || 1); const w = cols.slice(ci, ci + span).reduce((a, b) => a + b, 0) || 60;
              const fill = find(kid(tc, 'a:tcPr'), 'a:solidFill');
              if (fill) page.drawRectangle({ x: xx, y: SH - yy - h, width: w, height: h, color: L.rgb(...hex(colorOf(fill) || 'FFFFFF')) });
              page.drawRectangle({ x: xx, y: SH - yy - h, width: w, height: h, borderColor: L.rgb(0.55, 0.55, 0.55), borderWidth: 0.5 });
              await texts(kid(tc, 'a:txBody'), { x: xx, y: yy, w, h }, null, {}, true);
              xx += w; ci += span;
            }
            yy += h;
          }
          continue;
        }
        // isian & garis tepi bentuk
        const fill = kid(spPr, 'a:solidFill');
        const ln = kid(spPr, 'a:ln'); const lnFill = kid(ln, 'a:solidFill');
        const geom = kid(spPr, 'a:prstGeom')?.a.prst;
        if ((fill || lnFill) && !ph) {
          const opts = { x: X, y: py, width: Wd, height: Ht };
          if (fill) opts.color = L.rgb(...hex(colorOf(fill) || 'FFFFFF'));
          if (lnFill) { opts.borderColor = L.rgb(...hex(colorOf(lnFill) || '000000')); opts.borderWidth = Math.max(0.5, +(ln.a.w || 12700) / EMU); }
          if (geom === 'ellipse') page.drawEllipse({ x: X + Wd / 2, y: py + Ht / 2, xScale: Wd / 2, yScale: Ht / 2, color: opts.color, borderColor: opts.borderColor, borderWidth: opts.borderWidth });
          else if (geom === 'line' || n.n === 'p:cxnSp') page.drawLine({ start: { x: X, y: py + Ht }, end: { x: X + Wd, y: py }, thickness: opts.borderWidth || 1, color: opts.borderColor || L.rgb(0, 0, 0) });
          else page.drawRectangle(opts);
        }
        const tb = kid(n, 'p:txBody');
        if (tb) await texts(tb, { x: X, y: Y, w: Wd, h: Ht }, inh, { ph }, false);
      }
    };

    /** gambar teks dalam kotak; ukuran huruf diwarisi: run → lstStyle (layout/master) → txStyles master → 18 */
    async function texts(tb, box, inh, ctx, inTable) {
      if (!tb) return;
      const bp = kid(tb, 'a:bodyPr') || { a: {}, c: [] };
      const li = bp.a.lIns !== undefined ? +bp.a.lIns / EMU : 7.2, ri = bp.a.rIns !== undefined ? +bp.a.rIns / EMU : 7.2, ti = bp.a.tIns !== undefined ? +bp.a.tIns / EMU : 3.6, bi = bp.a.bIns !== undefined ? +bp.a.bIns / EMU : 3.6;
      const type = ctx?.ph?.a.type || (ctx?.ph ? 'body' : 'other');
      const lvlProps = (lvl) => {
        const key = 'a:lvl' + (lvl + 1) + 'pPr';
        return [kid(kid(tb, 'a:lstStyle'), key), kid(inh?.l?.lst, key), kid(inh?.m?.lst, key), kid(txStyle(type), key)].filter(Boolean);
      };
      const pick = (props, attr, sub) => { for (const p of props) { const v = sub ? kid(p, 'a:defRPr')?.a[attr] : p.a[attr]; if (v !== undefined) return v; } return undefined; };
      let paras = [];
      for (const p of kids(tb, 'a:p')) {
        const ppr = kid(p, 'a:pPr'); const lvl = +(ppr?.a.lvl || 0); const lp = lvlProps(lvl);
        const algn = ppr?.a.algn || pick(lp, 'algn') || (type === 'ctrTitle' ? 'ctr' : 'l');
        const defSz = +(pick(lp, 'sz', true) || (inTable ? 1800 : 1800)) / 100;
        const defB = pick(lp, 'b', true) === '1', defI = pick(lp, 'i', true) === '1';
        let defColor = null; for (const q of lp) { const d = kid(q, 'a:defRPr'); const c = kid(d, 'a:solidFill'); if (c) { defColor = colorOf(c); break; } }
        const marL = +(ppr?.a.marL ?? pick(lp, 'marL') ?? 0) / EMU, indent = +(ppr?.a.indent ?? pick(lp, 'indent') ?? 0) / EMU;
        const bu = kid(ppr, 'a:buChar')?.a.char || (kid(ppr, 'a:buNone') ? null : (type.match(/body|obj/) && !kid(ppr, 'a:buNone') ? (kid(lvlProps(lvl)[0], 'a:buChar')?.a.char || (lp.some((q) => kid(q, 'a:buNone')) ? null : '•')) : null));
        const runs = [];
        for (const r of p.c) {
          if (r.n === 'a:br') { runs.push({ br: true }); continue; }
          if (r.n !== 'a:r' && r.n !== 'a:fld') continue;
          const rp = kid(r, 'a:rPr'); const t = kid(r, 'a:t')?.t ?? '';
          const lat = kid(rp, 'a:latin')?.a.typeface; const tfont = /^\+mj/.test(lat || '') ? themeFonts.major : /^\+mn/.test(lat || '') ? themeFonts.minor : lat;
          runs.push({ text: t, size: rp?.a.sz ? +rp.a.sz / 100 : defSz, bold: rp?.a.b !== undefined ? rp.a.b === '1' : defB, italic: rp?.a.i !== undefined ? rp.a.i === '1' : defI, u: rp?.a.u && rp.a.u !== 'none', color: colorOf(kid(rp, 'a:solidFill')) || defColor || (bgIsDark(bg) ? 'FFFFFF' : '000000'), fam: famOf(tfont || (type.match(/title/i) ? themeFonts.major : themeFonts.minor)) });
        }
        paras.push({ algn, runs, marL, indent, bu, size: runs.length ? Math.max(...runs.map((x) => x.size || 0)) : defSz, spc: (() => { const sb = kid(ppr, 'a:spcBef') || lp.map((q) => kid(q, 'a:spcBef')).find(Boolean); const pts = kid(sb, 'a:spcPts')?.a.val, pct = kid(sb, 'a:spcPct')?.a.val; return pts ? +pts / 100 : pct ? (+pct / 1e5) * (runs.length ? Math.max(...runs.map((x) => x.size || 0)) : defSz) : 0; })(), lnSpc: +(kid(kid(ppr, 'a:lnSpc'), 'a:spcPct')?.a.val || 100000) / 1e5, lvl });
      }
      const innerW = box.w - li - ri;
      const layoutAll = (scale) => {
        const out = []; let h = 0;
        for (const p of paras) {
          const lines = []; let cur = { items: [], w: 0, size: p.size * scale };
          const left = p.marL + Math.max(0, p.indent), avail = innerW - p.marL - 0;
          const push = () => { lines.push(cur); cur = { items: [], w: 0, size: p.size * scale }; };
          const bw = p.bu ? p.size * scale * 0.9 : 0;
          for (const r of p.runs) {
            if (r.br) { push(); continue; }
            const c = bersihWinAnsi(r.text); diganti += c.diganti;
            const f = fonts[r.fam + ((r.bold ? 1 : 0) + (r.italic ? 2 : 0))]; const size = r.size * scale;
            for (const w of c.text.split(/(?<= )/)) {
              const ww = f.widthOfTextAtSize(w, size); const maxW = avail - (p.bu && p.indent >= 0 ? bw : 0);
              if (cur.w + f.widthOfTextAtSize(w.trimEnd(), size) > maxW && cur.items.length) push();
              cur.items.push({ text: w, f, size, color: r.color, u: r.u, w: ww }); cur.w += ww; cur.size = Math.max(cur.size, size);
            }
          }
          lines.push(cur);
          const lh = (l) => l.size * 1.2 * p.lnSpc;
          const ph2 = lines.reduce((s, l) => s + lh(l), 0) + p.spc * scale;
          out.push({ p, lines, lh, bw, h: ph2 }); h += ph2;
        }
        return { out, h };
      };
      let scale = 1, res = layoutAll(1);
      if (!inTable && bp && find(bp, 'a:normAutofit') && res.h > box.h - ti - bi) { scale = Math.max(0.5, (box.h - ti - bi) / res.h); res = layoutAll(scale); }
      const anchor = bp.a.anchor || inh?.l?.anchor || (type.match(/title|ctrTitle/) ? 'ctr' : 't');
      let y0 = box.y + ti; const free = box.h - ti - bi - res.h;
      if (anchor === 'ctr') y0 += Math.max(0, free) / 2; else if (anchor === 'b') y0 += Math.max(0, free);
      let yy = y0;
      for (const P of res.out) {
        yy += P.p.spc * scale;
        P.lines.forEach((l, li2) => {
          const h = P.lh(l); const base = yy + h * 0.8;
          const left = box.x + li + P.p.marL + (li2 === 0 ? Math.min(0, P.p.indent) * 0 : 0);
          const lw = l.items.reduce((s, it) => s + it.w, 0) - (l.items.length ? l.items[l.items.length - 1].f.widthOfTextAtSize(' ', l.items[l.items.length - 1].size) * (/ $/.test(l.items[l.items.length - 1].text) ? 1 : 0) : 0);
          const avail = innerW - P.p.marL;
          let x = left + (P.p.bu && P.p.indent >= 0 ? P.bw : 0);
          if (P.p.algn === 'ctr') x = left + (avail - lw) / 2 + (P.p.bu ? 0 : 0); else if (P.p.algn === 'r') x = left + avail - lw;
          if (P.p.bu && li2 === 0) { const f0 = fonts['H0']; const cb = bersihWinAnsi(P.p.bu).text || '•'; page.drawText(cb, { x: left + Math.min(0, P.p.indent), y: SH - base, size: l.size, font: f0, color: L.rgb(...hex(l.items[0]?.color || '000000')) }); }
          for (const it of l.items) { if (it.text.trim()) page.drawText(it.text.trimEnd(), { x, y: SH - base, size: it.size, font: it.f, color: L.rgb(...hex(it.color)) }); if (it.u) page.drawLine({ start: { x, y: SH - base - 1.5 }, end: { x: x + it.w, y: SH - base - 1.5 }, thickness: 0.6, color: L.rgb(...hex(it.color)) }); x += it.w; }
          yy += h;
        });
      }
    }
    const tree = find(slide, 'p:spTree');
    await drawShapes(tree ? tree.c : [], { sx: 1, sy: 1, ox: 0, oy: 0 });
    onProgress?.((si + 1) / slidePaths.length, `Slide ${si + 1}/${slidePaths.length}`);
  }
  if (!slidePaths.length) throw new Error('Presentasi tidak berisi slide.');
  if (diganti) catatan.add(`${diganti} karakter non-Latin diganti “?”.`);
  return { bytes: await pdf.save({ useObjectStreams: true }), halaman: slidePaths.length, diganti, catatan: [...catatan] };
}
function bgIsDark(hexv) { const c = [0, 2, 4].map((i) => parseInt(hexv.slice(i, i + 2), 16)); return 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2] < 100; }
