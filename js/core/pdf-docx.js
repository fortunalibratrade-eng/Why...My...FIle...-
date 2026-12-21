/**
 * PDF → Word dengan tata letak persis: setiap halaman PDF = satu halaman Word seukuran aslinya, margin 0.
 * Teks = bingkai (frame) per baris di posisi mutlak, tetap bisa diedit; gambar/garis/kotak/warna latar = satu gambar latar
 * per halaman (dirender tanpa teks). Cocok untuk melihat hasil yang sama; bukan untuk mengalirkan ulang teks.
 */
import { xmlEsc } from './office.js';

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const KNOWN = ['Calibri', 'Cambria', 'Arial', 'Times New Roman', 'Courier New', 'Verdana', 'Tahoma', 'Georgia', 'Consolas', 'Segoe UI', 'Trebuchet MS', 'Century Gothic', 'Garamond', 'Book Antiqua', 'Palatino Linotype', 'Comic Sans MS'];
/** Nama font PDF → nama font Word + kelas metrik (T serif, H sans, C mono). */
export function petaFont(name, family) {
  const raw = String(name || '').replace(/^[A-Z]{6}\+/, '').replace(/[-,_]?(Bold|Italic|Oblique|Regular|Roman|MT|PS|BoldItalic|Light|Medium|Semibold)+$/gi, '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/-/g, ' ').trim();
  const lc = (raw + ' ' + (family || '')).toLowerCase();
  const hit = KNOWN.find((k) => lc.includes(k.toLowerCase()));
  if (/courier|mono|consolas|menlo|typewriter/.test(lc)) return { font: hit || 'Courier New', k: 'C' };
  if (hit) return { font: hit, k: /times|cambria|georgia|garamond|palatino|book antiqua/i.test(hit) ? 'T' : 'H' };
  if (/times|serif|roman|minion|charter|baskerville|didot|bodoni/.test(lc) && !/sans/.test(lc)) return { font: 'Times New Roman', k: 'T' };
  return { font: 'Arial', k: 'H' };
}
const ASC = { T: 0.891, H: 0.905, C: 0.833 };
const GENERIC = { T: 'serif', H: 'sans-serif', C: 'monospace' };
let _ctx;
function lebarAlami(text, run, f) {
  try {
    _ctx ??= document.createElement('canvas').getContext('2d');
    _ctx.font = `${run.italic ? 'italic ' : ''}${run.bold ? 'bold ' : ''}100px "${f.font}", ${GENERIC[f.k]}`;
    return (_ctx.measureText(text).width * run.size) / 100;
  } catch { return null; }
}
const tw = (pt) => Math.round(pt * 20);
const emu = (pt) => Math.round(pt * 12700);

export async function buatDocxPersis(pages, { onProgress } = {}) {
  if (!globalThis.JSZip) throw new Error('Pustaka ZIP belum dimuat.');
  const zip = new globalThis.JSZip();
  const rels = []; let imgN = 0; let did = 1;
  let teksTotal = 0;
  const sect = (w, h) => `<w:sectPr><w:pgSz w:w="${tw(w)}" w:h="${tw(h)}"/><w:pgMar w:top="0" w:right="0" w:bottom="0" w:left="0" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr>`;
  const kecil = '<w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/><w:rPr><w:sz w:val="2"/></w:rPr>';
  const body = [];
  pages.forEach((pg, pi) => {
    // gambar latar (di belakang teks)
    let anchor = '';
    if (pg.bg) {
      const n = ++imgN, rid = `rIdImg${n}`, ext = pg.bg.type === 'png' ? 'png' : 'jpeg', id = did++;
      zip.file(`word/media/image${n}.${ext}`, pg.bg.bytes);
      rels.push(`<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image${n}.${ext}"/>`);
      const cx = emu(pg.w), cy = emu(pg.h);
      anchor = `<w:r><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="${pi + 1}" behindDoc="1" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:posOffset>0</wp:posOffset></wp:positionH><wp:positionV relativeFrom="page"><wp:posOffset>0</wp:posOffset></wp:positionV><wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/><wp:docPr id="${id}" name="Latar halaman ${pi + 1}"/><wp:cNvGraphicFramePr/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${id}" name="latar${n}.${ext}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:anchor></w:drawing></w:r>`;
    }
    body.push(`<w:p><w:pPr>${kecil.replace('<w:rPr>', '<w:rPr>')}</w:pPr>${anchor}</w:p>`);
    for (const L of pg.lines) {
      const runs = L.runs.filter((r) => r.text.length);
      if (!runs.length) continue;
      const fs = runs.map((r) => petaFont(r.name, r.family));
      const maxSize = Math.max(...runs.map((r) => r.size));
      const kBase = fs[runs.findIndex((r) => r.size === maxSize)].k;
      const top = L.y - ASC[kBase] * maxSize;
      const x0 = runs[0].x;
      const totalW = runs[runs.length - 1].x + runs[runs.length - 1].w - x0;
      const frameW = Math.min(pg.w - x0 - 2, totalW * 1.08 + 6);
      const xml = runs.map((r, i) => {
        const f = fs[i];
        let sp = '';
        const nat = lebarAlami(r.text, r, f);
        if (nat && r.w > 0 && r.text.length > 1) {
          const per = (r.w - nat) / r.text.length;
          if (Math.abs((r.w - nat) / r.w) < 0.3 && Math.abs(per) > 0.02) sp = `<w:spacing w:val="${Math.round(per * 20)}"/>`;
        }
        const col = r.color && r.color !== '000000' ? `<w:color w:val="${r.color}"/>` : '';
        teksTotal += r.text.length;
        return `<w:r><w:rPr><w:rFonts w:ascii="${f.font}" w:hAnsi="${f.font}" w:cs="${f.font}"/>${r.bold ? '<w:b/>' : ''}${r.italic ? '<w:i/>' : ''}${col}${sp}<w:sz w:val="${Math.max(2, Math.round(r.size * 2))}"/></w:rPr><w:t xml:space="preserve">${xmlEsc(r.text)}</w:t></w:r>`;
      }).join('');
      body.push(`<w:p><w:pPr><w:framePr w:w="${tw(frameW)}" w:hSpace="0" w:wrap="around" w:vAnchor="page" w:hAnchor="page" w:x="${tw(x0)}" w:y="${tw(Math.max(0, top))}"/><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/></w:pPr>${xml}</w:p>`);
    }
    const last = pi === pages.length - 1;
    body.push(last ? '<w:p><w:pPr>' + kecil + '</w:pPr></w:p>' : `<w:p><w:pPr>${kecil.replace('<w:rPr>', '<w:rPr>')}${sect(pg.w, pg.h)}</w:pPr></w:p>`);
    onProgress?.((pi + 1) / pages.length);
  });
  const lastPg = pages[pages.length - 1];
  zip.file('[Content_Types].xml', `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`);
  zip.file('_rels/.rels', `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`);
  zip.file('word/_rels/document.xml.rels', `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdSt" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>${rels.join('')}</Relationships>`);
  zip.file('word/styles.xml', `${XML}<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:sz w:val="20"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style></w:styles>`);
  zip.file('word/document.xml', `${XML}<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><w:body>${body.join('')}${sect(lastPg.w, lastPg.h)}</w:body></w:document>`);
  const bytes = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  return { bytes, teks: teksTotal };
}
