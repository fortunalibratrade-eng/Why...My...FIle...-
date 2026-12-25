/**
 * Penulis & pembaca format Office/OpenDocument sederhana, murni JavaScript (JSZip), tanpa server.
 * Cakupan JUJUR: teks, judul, tabel, dan gambar. Tata letak/font/gaya dokumen asli TIDAK dipertahankan.
 *
 * Model blok dokumen:
 *   { t:'p', text } | { t:'h', text, level:1-3 } | { t:'table', rows:[[..]] }
 *   { t:'img', bytes:Uint8Array, type:'png'|'jpeg', w, h }  (w,h dalam piksel) | { t:'pb' } (pindah halaman)
 */
const Z = () => globalThis.JSZip;
export class OfficeError extends Error {}

// ------------------------------------------------------------------ util
const BAD_XML = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g;
export const xmlEsc = (s) => String(s ?? '').replace(BAD_XML, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
export const xmlDec = (s) => String(s).replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (m, e) => {
  if (e[0] === '#') { const c = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); try { return String.fromCodePoint(c); } catch { return ''; } }
  return ENT[e.toLowerCase()] ?? m;
});
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const colName = (i) => { let s = ''; for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s; return s; };
const colIndex = (ref) => { const m = /^([A-Z]+)/.exec(ref); let n = 0; for (const ch of m[1]) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
const isNum = (v) => typeof v === 'number' || (typeof v === 'string' && /^-?(0|[1-9]\d{0,14})(\.\d+)?$/.test(v));

function fit(w, h, maxW, maxH) { const s = Math.min(1, maxW / w, maxH / h); return [Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s))]; }
const zipOut = (zip) => zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE', compressionOptions: { level: 6 } });
const mime = (t) => (t === 'png' ? 'image/png' : 'image/jpeg');

// ------------------------------------------------------------------ DOCX
export async function buatDocx(blok) {
  const zip = new (Z())();
  const rels = []; let imgN = 0, id = 1;
  const run = (text, rpr = '') => String(text).split('\n').map((ln, i) => `${i ? '<w:r><w:br/></w:r>' : ''}<w:r>${rpr ? `<w:rPr>${rpr}</w:rPr>` : ''}<w:t xml:space="preserve">${xmlEsc(ln)}</w:t></w:r>`).join('');
  const body = blok.map((b) => {
    if (b.t === 'h') return `<w:p><w:pPr><w:pStyle w:val="Heading${Math.min(3, b.level || 1)}"/></w:pPr>${run(b.text)}</w:p>`;
    if (b.t === 'pb') return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
    if (b.t === 'table') {
      const n = Math.max(1, ...b.rows.map((r) => r.length));
      return `<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="0" w:type="auto"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((s) => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="999999"/>`).join('')}</w:tblBorders></w:tblPr><w:tblGrid>${'<w:gridCol w:w="2000"/>'.repeat(n)}</w:tblGrid>${b.rows.map((r) => `<w:tr>${Array.from({ length: n }, (_, i) => `<w:tc><w:tcPr><w:tcW w:w="2000" w:type="dxa"/></w:tcPr><w:p>${run(r[i] ?? '')}</w:p></w:tc>`).join('')}</w:tr>`).join('')}</w:tbl><w:p/>`;
    }
    if (b.t === 'img') {
      const n = ++imgN, rid = `rIdImg${n}`, ext = b.type === 'png' ? 'png' : 'jpeg';
      zip.file(`word/media/image${n}.${ext}`, b.bytes);
      rels.push(`<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image${n}.${ext}"/>`);
      const [w, h] = fit(b.w, b.h, 600, 880).map((x) => x * 9525);
      const did = id++;
      return `<w:p><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${w}" cy="${h}"/><wp:docPr id="${did}" name="Gambar ${did}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${did}" name="image${n}.${ext}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${w}" cy="${h}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
    }
    return `<w:p>${run(b.text ?? '')}</w:p>`;
  }).join('');
  const hasImg = imgN > 0;
  zip.file('[Content_Types].xml', `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${hasImg ? '<Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/>' : ''}<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`);
  zip.file('_rels/.rels', `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`);
  zip.file('word/_rels/document.xml.rels', `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdSt" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>${rels.join('')}</Relationships>`);
  const hs = (n, sz) => `<w:style w:type="paragraph" w:styleId="Heading${n}"><w:name w:val="heading ${n}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="80"/><w:outlineLvl w:val="${n - 1}"/></w:pPr><w:rPr><w:b/><w:sz w:val="${sz}"/></w:rPr></w:style>`;
  zip.file('word/styles.xml', `${XML}<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:lang w:val="id-ID"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>${hs(1, 36)}${hs(2, 30)}${hs(3, 26)}<w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/><w:tblPr><w:tblCellMar><w:left w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style></w:styles>`);
  zip.file('word/document.xml', `${XML}<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`);
  return zipOut(zip);
}

// ------------------------------------------------------------------ XLSX
/** sheets: [{ name, rows:[[...]] }]. Angka murni jadi numerik; "007" tetap teks. */
export async function buatXlsx(sheets) {
  if (!sheets.length) throw new OfficeError('Tidak ada data.');
  const zip = new (Z())();
  const names = []; const used = new Set();
  const nm = (s, i) => { let n = String(s || `Sheet${i + 1}`).replace(/[\\/?*[\]:]/g, '_').slice(0, 31) || `Sheet${i + 1}`; let k = 2; while (used.has(n.toLowerCase())) n = n.slice(0, 28) + `_${k++}`; used.add(n.toLowerCase()); return n; };
  sheets.forEach((s, i) => {
    names.push(nm(s.name, i));
    const rows = s.rows.slice(0, 1_048_576);
    const maxc = Math.min(16384, Math.max(1, ...rows.map((r) => r.length)));
    const widths = Array(maxc).fill(8);
    const rx = rows.map((r, ri) => {
      const cells = r.slice(0, maxc).map((v, ci) => {
        if (v === '' || v == null) return '';
        const str = String(v);
        widths[ci] = Math.max(widths[ci], Math.min(60, str.length + 2));
        const ref = colName(ci) + (ri + 1);
        if (isNum(v)) return `<c r="${ref}"><v>${str}</v></c>`;
        return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xmlEsc(str.slice(0, 32767))}</t></is></c>`;
      }).join('');
      return `<row r="${ri + 1}">${cells}</row>`;
    }).join('');
    zip.file(`xl/worksheets/sheet${i + 1}.xml`, `${XML}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols>${widths.map((w, c) => `<col min="${c + 1}" max="${c + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rx}</sheetData></worksheet>`);
  });
  zip.file('[Content_Types].xml', `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`);
  zip.file('_rels/.rels', `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  zip.file('xl/workbook.xml', `${XML}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${names.map((n, i) => `<sheet name="${xmlEsc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`);
  zip.file('xl/_rels/workbook.xml.rels', `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${names.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${names.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
  zip.file('xl/styles.xml', `${XML}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`);
  return zipOut(zip);
}

// ------------------------------------------------------------------ PPTX
const NS_P = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
const SW = 12192000, SH = 6858000;
/** slides: [{ title?:string, lines?:string[], image?:{bytes,type,w,h} }] */
export async function buatPptx(slides) {
  if (!slides.length) throw new OfficeError('Tidak ada slide.');
  const zip = new (Z())();
  const grp = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
  const para = (t, sz, b) => `<a:p><a:r><a:rPr lang="id-ID" sz="${sz}"${b ? ' b="1"' : ''} dirty="0"/><a:t>${xmlEsc(t)}</a:t></a:r></a:p>`;
  const box = (id, name, x, y, w, h, paras) => `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${h}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody><a:bodyPr wrap="square" rtlCol="0"><a:normAutofit/></a:bodyPr><a:lstStyle/>${paras}</p:txBody></p:sp>`;
  let media = 0; const exts = new Set();
  slides.forEach((s, i) => {
    let sp = ''; const rel = ['<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>'];
    const M = 457200;
    if (s.image) {
      const ext = s.image.type === 'png' ? 'png' : 'jpeg'; exts.add(ext);
      const n = ++media; zip.file(`ppt/media/image${n}.${ext}`, s.image.bytes);
      rel.push(`<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image${n}.${ext}"/>`);
      const sc = Math.min(SW / s.image.w, SH / s.image.h);
      const w = Math.round(s.image.w * sc), h = Math.round(s.image.h * sc);
      sp += `<p:pic><p:nvPicPr><p:cNvPr id="2" name="Gambar ${i + 1}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId2"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="${Math.round((SW - w) / 2)}" y="${Math.round((SH - h) / 2)}"/><a:ext cx="${w}" cy="${h}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`;
    } else {
      if (s.title) sp += box(2, 'Judul', M, 300000, SW - 2 * M, 1000000, para(s.title.slice(0, 200), 3600, true));
      if (s.lines?.length) sp += box(3, 'Isi', M, s.title ? 1450000 : 400000, SW - 2 * M, SH - (s.title ? 1450000 : 400000) - 400000, s.lines.map((l) => para(l.slice(0, 600), 2000)).join(''));
    }
    zip.file(`ppt/slides/slide${i + 1}.xml`, `${XML}<p:sld ${NS_P}><p:cSld><p:spTree>${grp}${sp}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`);
    zip.file(`ppt/slides/_rels/slide${i + 1}.xml.rels`, `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rel.join('')}</Relationships>`);
  });
  const clr = (n, v) => `<a:${n}><a:srgbClr val="${v}"/></a:${n}>`;
  const ln = '<a:ln w="9525" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/></a:ln>';
  const fill = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
  zip.file('ppt/theme/theme1.xml', `${XML}<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="MyFile"><a:themeElements><a:clrScheme name="MyFile"><a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1><a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1>${clr('dk2', '1F2937')}${clr('lt2', 'F3F4F6')}${clr('accent1', '4472C4')}${clr('accent2', 'ED7D31')}${clr('accent3', 'A5A5A5')}${clr('accent4', 'FFC000')}${clr('accent5', '5B9BD5')}${clr('accent6', '70AD47')}${clr('hlink', '0563C1')}${clr('folHlink', '954F72')}</a:clrScheme><a:fontScheme name="MyFile"><a:majorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="MyFile"><a:fillStyleLst>${fill}${fill}${fill}</a:fillStyleLst><a:lnStyleLst>${ln}${ln}${ln}</a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst>${fill}${fill}${fill}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`);
  zip.file('ppt/slideMasters/slideMaster1.xml', `${XML}<p:sldMaster ${NS_P}><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree>${grp}</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>`);
  zip.file('ppt/slideMasters/_rels/slideMaster1.xml.rels', `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/></Relationships>`);
  zip.file('ppt/slideLayouts/slideLayout1.xml', `${XML}<p:sldLayout ${NS_P} type="blank" preserve="1"><p:cSld name="Kosong"><p:spTree>${grp}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`);
  zip.file('ppt/slideLayouts/_rels/slideLayout1.xml.rels', `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/></Relationships>`);
  zip.file('ppt/presentation.xml', `${XML}<p:presentation ${NS_P} saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 2}"/>`).join('')}</p:sldIdLst><p:sldSz cx="${SW}" cy="${SH}"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`);
  zip.file('ppt/_rels/presentation.xml.rels', `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>${slides.map((_, i) => `<Relationship Id="rId${i + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${i + 1}.xml"/>`).join('')}</Relationships>`);
  zip.file('[Content_Types].xml', `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${exts.has('png') ? '<Default Extension="png" ContentType="image/png"/>' : ''}${exts.has('jpeg') ? '<Default Extension="jpeg" ContentType="image/jpeg"/>' : ''}<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>${slides.map((_, i) => `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`).join('')}</Types>`);
  zip.file('_rels/.rels', `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/></Relationships>`);
  return zipOut(zip);
}

// ------------------------------------------------------------------ OpenDocument (ODT / ODS / ODP)
const ODF_NS = 'xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:presentation="urn:oasis:names:tc:opendocument:xmlns:presentation:1.0"';
function odfPack(mt, content, pics, styles) {
  const zip = new (Z())();
  zip.file('mimetype', mt, { compression: 'STORE' });
  zip.file('META-INF/manifest.xml', `${XML}<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2"><manifest:file-entry manifest:full-path="/" manifest:media-type="${mt}"/><manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>${styles ? '<manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/>' : ''}${pics.map((p) => `<manifest:file-entry manifest:full-path="${p.path}" manifest:media-type="${p.mime}"/>`).join('')}</manifest:manifest>`);
  zip.file('content.xml', content);
  if (styles) zip.file('styles.xml', styles);
  pics.forEach((p) => zip.file(p.path, p.bytes));
  return zipOut(zip);
}

export async function buatOdt(blok) {
  const pics = [];
  const body = blok.map((b) => {
    if (b.t === 'h') return `<text:h text:outline-level="${Math.min(3, b.level || 1)}" text:style-name="H">${xmlEsc(b.text)}</text:h>`;
    if (b.t === 'pb') return '<text:p text:style-name="PB"/>';
    if (b.t === 'table') { const n = Math.max(1, ...b.rows.map((r) => r.length)); return `<table:table table:name="T${pics.length}_${Math.random().toString(36).slice(2, 7)}"><table:table-column table:number-columns-repeated="${n}"/>${b.rows.map((r) => `<table:table-row>${Array.from({ length: n }, (_, i) => `<table:table-cell office:value-type="string"><text:p>${xmlEsc(r[i] ?? '')}</text:p></table:table-cell>`).join('')}</table:table-row>`).join('')}</table:table>`; }
    if (b.t === 'img') {
      const ext = b.type === 'png' ? 'png' : 'jpg', path = `Pictures/img${pics.length + 1}.${ext}`;
      pics.push({ path, bytes: b.bytes, mime: mime(b.type) });
      const [w, h] = fit(b.w, b.h, 600, 880).map((x) => ((x / 96) * 2.54).toFixed(3) + 'cm');
      return `<text:p><draw:frame draw:name="Gambar${pics.length}" text:anchor-type="as-char" svg:width="${w}" svg:height="${h}"><draw:image xlink:href="${path}" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad"/></draw:frame></text:p>`;
    }
    return String(b.text ?? '').split('\n').map((l) => `<text:p>${xmlEsc(l)}</text:p>`).join('');
  }).join('');
  const content = `${XML}<office:document-content ${ODF_NS} office:version="1.2"><office:automatic-styles><style:style style:name="PB" style:family="paragraph"><style:paragraph-properties fo:break-before="page"/></style:style><style:style style:name="H" style:family="paragraph"><style:text-properties fo:font-weight="bold"/></style:style></office:automatic-styles><office:body><office:text>${body}</office:text></office:body></office:document-content>`;
  return odfPack('application/vnd.oasis.opendocument.text', content, pics);
}

export async function buatOds(sheets) {
  if (!sheets.length) throw new OfficeError('Tidak ada data.');
  const used = new Set();
  const tabs = sheets.map((s, i) => {
    let n = String(s.name || `Sheet${i + 1}`).replace(/[\\/?*[\]:]/g, '_').slice(0, 31); let k = 2; while (used.has(n.toLowerCase())) n = n.slice(0, 28) + `_${k++}`; used.add(n.toLowerCase());
    const maxc = Math.max(1, ...s.rows.map((r) => r.length));
    return `<table:table table:name="${xmlEsc(n)}"><table:table-column table:number-columns-repeated="${maxc}"/>${s.rows.map((r) => `<table:table-row>${Array.from({ length: maxc }, (_, c) => { const v = r[c]; if (v === '' || v == null) return '<table:table-cell/>'; return isNum(v) ? `<table:table-cell office:value-type="float" office:value="${v}"><text:p>${v}</text:p></table:table-cell>` : `<table:table-cell office:value-type="string"><text:p>${xmlEsc(v)}</text:p></table:table-cell>`; }).join('')}</table:table-row>`).join('')}</table:table>`;
  }).join('');
  const content = `${XML}<office:document-content ${ODF_NS} office:version="1.2"><office:body><office:spreadsheet>${tabs}</office:spreadsheet></office:body></office:document-content>`;
  return odfPack('application/vnd.oasis.opendocument.spreadsheet', content, []);
}

export async function buatOdp(slides) {
  if (!slides.length) throw new OfficeError('Tidak ada slide.');
  const pics = [];
  const W = 28, H = 15.75;
  const pages = slides.map((s, i) => {
    let fr = '';
    if (s.image) {
      const ext = s.image.type === 'png' ? 'png' : 'jpg', path = `Pictures/img${pics.length + 1}.${ext}`;
      pics.push({ path, bytes: s.image.bytes, mime: mime(s.image.type) });
      const sc = Math.min(W / s.image.w, H / s.image.h), w = s.image.w * sc, h = s.image.h * sc;
      fr = `<draw:frame draw:name="Gambar${i + 1}" svg:x="${((W - w) / 2).toFixed(3)}cm" svg:y="${((H - h) / 2).toFixed(3)}cm" svg:width="${w.toFixed(3)}cm" svg:height="${h.toFixed(3)}cm"><draw:image xlink:href="${path}" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad"/></draw:frame>`;
    } else {
      if (s.title) fr += `<draw:frame draw:name="Judul${i + 1}" svg:x="1.2cm" svg:y="0.8cm" svg:width="25.6cm" svg:height="2.4cm"><draw:text-box><text:p text:style-name="T">${xmlEsc(s.title)}</text:p></draw:text-box></draw:frame>`;
      if (s.lines?.length) fr += `<draw:frame draw:name="Isi${i + 1}" svg:x="1.2cm" svg:y="${s.title ? '3.6' : '1'}cm" svg:width="25.6cm" svg:height="${s.title ? '11' : '13.5'}cm"><draw:text-box>${s.lines.map((l) => `<text:p>${xmlEsc(l)}</text:p>`).join('')}</draw:text-box></draw:frame>`;
    }
    return `<draw:page draw:name="Slide${i + 1}" draw:master-page-name="Default">${fr}</draw:page>`;
  }).join('');
  const content = `${XML}<office:document-content ${ODF_NS} office:version="1.2"><office:automatic-styles><style:style style:name="T" style:family="paragraph"><style:text-properties fo:font-size="28pt" fo:font-weight="bold"/></style:style></office:automatic-styles><office:body><office:presentation>${pages}</office:presentation></office:body></office:document-content>`;
  const styles = `${XML}<office:document-styles ${ODF_NS} office:version="1.2"><office:automatic-styles><style:page-layout style:name="PL"><style:page-layout-properties fo:page-width="${W}cm" fo:page-height="${H}cm" style:print-orientation="landscape"/></style:page-layout></office:automatic-styles><office:master-styles><style:master-page style:name="Default" style:page-layout-name="PL"/></office:master-styles></office:document-styles>`;
  return odfPack('application/vnd.oasis.opendocument.presentation', content, pics, styles);
}

// ------------------------------------------------------------------ RTF (teks saja)
export function buatRtf(blok) {
  const enc = (s) => String(s).replace(/[\\{}]/g, (c) => '\\' + c).replace(/\t/g, '\\tab ').replace(/\n/g, '\\line ').replace(/[^\u0000-\u007f]/g, (c) => { const n = c.codePointAt(0); const u = n > 0xffff ? [0xd800 + ((n - 0x10000) >> 10), 0xdc00 + ((n - 0x10000) & 0x3ff)] : [n]; return u.map((x) => `\\u${x > 32767 ? x - 65536 : x}?`).join(''); });
  const out = blok.map((b) => {
    if (b.t === 'h') return `\\pard\\sb200\\sa80\\b\\fs${[0, 36, 30, 26][Math.min(3, b.level || 1)]} ${enc(b.text)}\\b0\\fs22\\par`;
    if (b.t === 'table') return b.rows.map((r) => `\\pard ${r.map(enc).join('\\tab ')}\\par`).join('\n') + '\n\\pard\\par';
    if (b.t === 'pb') return '\\page';
    if (b.t === 'img') return '\\pard [gambar tidak disertakan pada RTF]\\par';
    return `\\pard\\sa120 ${enc(b.text ?? '')}\\par`;
  }).join('\n');
  return new TextEncoder().encode(`{\\rtf1\\ansi\\ansicpg1252\\deff0\\uc1{\\fonttbl{\\f0\\fswiss Calibri;}}\\paperw11906\\paperh16838\\margl1440\\margr1440\\margt1440\\margb1440\\f0\\fs22\n${out}\n}`);
}

// ------------------------------------------------------------------ CSV
export function deteksiDelimiter(teks) {
  const baris = teks.split(/\r?\n/).slice(0, 10).filter(Boolean);
  let best = ',', bestScore = 0;
  for (const d of [',', ';', '\t', '|']) {
    const counts = baris.map((l) => l.split(d).length - 1);
    if (!counts.length || counts[0] === 0) continue;
    const konsisten = counts.every((c) => c === counts[0]);
    const score = counts[0] * (konsisten ? 10 : 1);
    if (score > bestScore) { bestScore = score; best = d; }
  }
  return bestScore ? best : null;
}
export function parseCsv(teks, delim) {
  const d = delim || deteksiDelimiter(teks) || ',';
  const rows = []; let row = [], cur = '', q = false;
  const src = teks.replace(/^\ufeff/, '');
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (q) { if (c === '"') { if (src[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"' && cur === '') q = true;
    else if (c === d) { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && src[i + 1] === '\n') i++; row.push(cur); cur = ''; rows.push(row); row = []; }
    else cur += c;
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
  return rows.filter((r) => !(r.length === 1 && r[0] === ''));
}
export function buatCsv(rows, delim = ',') {
  const q = (v) => { const s = String(v ?? ''); return new RegExp(`["\\n\\r${delim === '\t' ? '\\t' : delim}]`).test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return new TextEncoder().encode('\ufeff' + rows.map((r) => r.map(q).join(delim)).join('\r\n') + '\r\n');
}

// ------------------------------------------------------------------ PEMBACA (berbasis regex: tanpa DOM, teruji di Node)
async function bukaZip(buf, nama) {
  try { return await Z().loadAsync(buf); } catch { throw new OfficeError(`"${nama}" bukan file Office yang valid atau rusak.`); }
}
const teksDari = (xml, tag) => { const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'g'); let o = ''; for (const m of xml.matchAll(re)) o += xmlDec(m[1]); return o; };

function paraDocx(x) {
  let t = '';
  for (const m of x.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\/>|<w:br\/>|<w:br [^>]*\/>/g)) t += m[1] !== undefined ? xmlDec(m[1]) : m[0].startsWith('<w:tab') ? '\t' : '\n';
  return t;
}
export async function bacaDocx(buf, nama = 'dokumen.docx') {
  const zip = await bukaZip(buf, nama);
  const f = zip.file('word/document.xml');
  if (!f) throw new OfficeError(`"${nama}" bukan dokumen Word (.docx). File .doc lama tidak didukung.`);
  const xml = await f.async('string');
  const out = [];
  for (const m of xml.matchAll(/<w:tbl>[\s\S]*?<\/w:tbl>|<w:p[ >][\s\S]*?<\/w:p>/g)) {
    if (m[0].startsWith('<w:tbl>')) {
      const rows = [...m[0].matchAll(/<w:tr[ >][\s\S]*?<\/w:tr>/g)].map((r) => [...r[0].matchAll(/<w:tc>[\s\S]*?<\/w:tc>/g)].map((c) => [...c[0].matchAll(/<w:p[ >][\s\S]*?<\/w:p>/g)].map((p) => paraDocx(p[0])).join('\n')));
      if (rows.length) out.push({ t: 'table', rows });
    } else {
      const text = paraDocx(m[0]);
      const h = /<w:pStyle w:val="(?:Heading|Judul|Title)(\d?)"/i.exec(m[0]);
      if (h) out.push({ t: 'h', text, level: Math.min(3, +h[1] || 1) });
      else out.push({ t: 'p', text });
    }
  }
  return trimBlok(out);
}
function trimBlok(b) { while (b.length && b[b.length - 1].t === 'p' && !b[b.length - 1].text.trim()) b.pop(); return b; }

/** Hitung rumus sederhana yang tidak punya nilai tersimpan (+ - * / ( ) , SUM/AVERAGE/MIN/MAX/COUNT, referensi sel). Tanpa eval. */
function hitungRumus(rows, pending) {
  const cache = new Map();
  const cellVal = (ci, rn) => { const k = rn + ':' + ci; if (cache.has(k)) return cache.get(k); const p = pending.find((q) => q.ri === undefined && q.rn === rn && q.ci === ci); let v; if (p) { cache.set(k, 0); v = evalF(p.f); } else { const raw = rows[rn - 1]?.[ci]; v = raw === '' || raw === undefined ? 0 : Number(raw); if (Number.isNaN(v)) v = 0; } cache.set(k, v); return v; };
  const rng = (a, b) => { const ra = /^\$?([A-Z]+)\$?(\d+)$/.exec(a), rb = /^\$?([A-Z]+)\$?(\d+)$/.exec(b); const out = []; if (!ra || !rb) return out; const c0 = colIndex(ra[1] + '1'), c1 = colIndex(rb[1] + '1'), r0 = +ra[2], r1 = +rb[2]; for (let r = Math.min(r0, r1); r <= Math.max(r0, r1); r++) for (let c = Math.min(c0, c1); c <= Math.max(c0, c1); c++) out.push(cellVal(c, r)); return out; };
  function evalF(f) {
    const tk = f.replace(/\s+/g, '').match(/\$?[A-Z]+\$?\d+:\$?[A-Z]+\$?\d+|\$?[A-Z]+\$?\d+|[A-Z]+(?=\()|\d+\.?\d*(?:[eE][-+]?\d+)?|[-+*/(),^]/g) || [];
    let i = 0;
    const peek = () => tk[i], next = () => tk[i++];
    const prim = () => {
      const t = next();
      if (t === undefined) throw new Error('rumus');
      if (t === '(') { const v = expr(); next(); return v; }
      if (t === '-') return -prim(); if (t === '+') return prim();
      if (/^\d/.test(t)) return parseFloat(t);
      if (/^[A-Z]+$/.test(t) && peek() === '(') {
        next(); const args = [];
        while (peek() !== ')' && peek() !== undefined) { if (peek() === ',') { next(); continue; } if (/:/.test(peek())) { const [a, b] = next().split(':'); args.push(...rng(a, b)); } else args.push(expr()); }
        next();
        switch (t) { case 'SUM': return args.reduce((a, b) => a + b, 0); case 'AVERAGE': return args.length ? args.reduce((a, b) => a + b, 0) / args.length : 0; case 'MIN': return Math.min(...args); case 'MAX': return Math.max(...args); case 'COUNT': return args.length; case 'ABS': return Math.abs(args[0]); case 'ROUND': return +args[0].toFixed(args[1] || 0); default: throw new Error('fungsi'); }
      }
      const m = /^\$?([A-Z]+)\$?(\d+)$/.exec(t); if (m) return cellVal(colIndex(m[1] + '1'), +m[2]);
      throw new Error('rumus');
    };
    const pow = () => { let v = prim(); while (peek() === '^') { next(); v = v ** prim(); } return v; };
    const term = () => { let v = pow(); while (peek() === '*' || peek() === '/') v = next() === '*' ? v * pow() : v / pow(); return v; };
    const expr = () => { let v = term(); while (peek() === '+' || peek() === '-') v = next() === '+' ? v + term() : v - term(); return v; };
    const r = expr(); return i >= tk.length ? r : (() => { throw new Error('rumus'); })();
  }
  for (const p of pending) {
    try { const v = evalF(p.f); if (Number.isFinite(v)) { rows[p.rn - 1] ??= []; while (rows[p.rn - 1].length < p.ci) rows[p.rn - 1].push(''); rows[p.rn - 1][p.ci] = String(+v.toFixed(10)); } } catch { /* rumus tak dikenal: biarkan kosong */ }
  }
}

export async function bacaXlsx(buf, nama = 'tabel.xlsx') {
  const zip = await bukaZip(buf, nama);
  const wb = zip.file('xl/workbook.xml');
  if (!wb) throw new OfficeError(`"${nama}" bukan file Excel (.xlsx). File .xls lama tidak didukung.`);
  const wbx = await wb.async('string');
  const relx = await zip.file('xl/_rels/workbook.xml.rels').async('string');
  const target = Object.fromEntries([...relx.matchAll(/<Relationship\b[^>]*>/g)].map((m) => [/Id="([^"]+)"/.exec(m[0])?.[1], /Target="([^"]+)"/.exec(m[0])?.[1]]));
  const ss = zip.file('xl/sharedStrings.xml') ? [...(await zip.file('xl/sharedStrings.xml').async('string')).matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => teksDari(m[1], 't')) : [];
  const sheets = [];
  for (const m of wbx.matchAll(/<sheet\b[^>]*>/g)) {
    const name = xmlDec(/name="([^"]*)"/.exec(m[0])?.[1] || `Sheet${sheets.length + 1}`);
    const rid = /r:id="([^"]+)"/.exec(m[0])?.[1];
    let path = target[rid] || ''; path = path.startsWith('/') ? path.slice(1) : 'xl/' + path;
    const sf = zip.file(path); if (!sf) continue;
    const sx = await sf.async('string');
    const rows = []; const pending = [];
    for (const r of sx.matchAll(/<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)) {
      const rn = +(/\br="(\d+)"/.exec(r[0])?.[1] || rows.length + 1);
      const cells = [];
      for (const c of (r[1] || '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const ref = /\br="([A-Z]+)\d+"/.exec(c[1])?.[1]; if (!ref) continue;
        const t = /\bt="([^"]+)"/.exec(c[1])?.[1];
        const inner = c[2] || ''; let v = '';
        if (t === 's') v = ss[+(/<v>([\s\S]*?)<\/v>/.exec(inner)?.[1] ?? -1)] ?? '';
        else if (t === 'inlineStr') v = teksDari(inner, 't');
        else v = xmlDec(/<v>([\s\S]*?)<\/v>/.exec(inner)?.[1] ?? '');
        cells[colIndex(ref + '1')] = v;
        const fm = /<f\b[^>]*>([\s\S]*?)<\/f>/.exec(inner);
        if (fm && v === '') pending.push({ rn, ci: colIndex(ref + '1'), f: xmlDec(fm[1]) });
      }
      while (rows.length < rn - 1) rows.push([]);
      rows[rn - 1] = Array.from(cells, (x) => x ?? '');
    }
    if (pending.length) hitungRumus(rows, pending);
    while (rows.length && rows[rows.length - 1].every((x) => x === '')) rows.pop();
    sheets.push({ name, rows });
  }
  return sheets;
}

/** Ukuran & jenis PNG/JPEG dari header; null bila bukan keduanya. */
export function ukuranGambar(b) {
  if (b[0] === 0x89 && b[1] === 0x50) return { type: 'png', w: (b[16] << 24 | b[17] << 16 | b[18] << 8 | b[19]) >>> 0, h: (b[20] << 24 | b[21] << 16 | b[22] << 8 | b[23]) >>> 0 };
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) { if (b[i] !== 0xff) { i++; continue; } const m = b[i + 1]; if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { type: 'jpeg', h: b[i + 5] << 8 | b[i + 6], w: b[i + 7] << 8 | b[i + 8] }; i += 2 + (b[i + 2] << 8 | b[i + 3]); }
  }
  return null;
}
export async function bacaPptx(buf, nama = 'slide.pptx') {
  const zip = await bukaZip(buf, nama);
  const names = Object.keys(zip.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => parseInt(a.match(/(\d+)\.xml/)[1], 10) - parseInt(b.match(/(\d+)\.xml/)[1], 10));
  if (!names.length) throw new OfficeError(`"${nama}" bukan presentasi PowerPoint (.pptx). File .ppt lama tidak didukung.`);
  const slides = [];
  for (const n of names) {
    const x = await zip.file(n).async('string');
    const lines = [...x.matchAll(/<a:p>[\s\S]*?<\/a:p>/g)].map((p) => teksDari(p[0], 'a:t')).filter((t) => t.trim());
    lines.images = [];
    try { // gambar slide (PNG/JPEG) sesuai urutan kemunculan
      const rf = zip.file(n.replace('slides/', 'slides/_rels/') + '.rels');
      const rels = rf ? await rf.async('string') : '';
      const map = {}; for (const m of rels.matchAll(/<Relationship\b[^>]*>/g)) { const id = /Id="([^"]+)"/.exec(m[0])?.[1], tg = /Target="([^"]+)"/.exec(m[0])?.[1]; if (id && tg) map[id] = tg; }
      for (const m of x.matchAll(/<a:blip\b[^>]*r:embed="([^"]+)"/g)) {
        let tg = map[m[1]]; if (!tg || !/\.(png|jpe?g)$/i.test(tg)) continue;
        tg = tg.startsWith('/') ? tg.slice(1) : 'ppt/' + tg.replace(/^\.\.\//, '');
        const f = zip.file(tg); if (!f) continue;
        const bytes = await f.async('uint8array'); const dim = ukuranGambar(bytes); if (dim) lines.images.push({ bytes, ...dim });
      }
    } catch { /* gambar opsional */ }
    slides.push(lines);
  }
  return slides;
}

export async function bacaOdf(buf, nama = 'berkas.odt') {
  const zip = await bukaZip(buf, nama);
  const f = zip.file('content.xml');
  if (!f) throw new OfficeError(`"${nama}" bukan berkas OpenDocument yang valid.`);
  const x = await f.async('string');
  const mt = (await zip.file('mimetype')?.async('string')) || '';
  const para = (s) => [...s.matchAll(/<text:(p|h)\b[^>]*>([\s\S]*?)<\/text:\1>/g)].map((m) => ({ h: m[1] === 'h', text: xmlDec(m[2].replace(/<text:tab\/>/g, '\t').replace(/<text:line-break\/>/g, '\n').replace(/<text:s(?: text:c="(\d+)")?\/>/g, (_, n) => ' '.repeat(+n || 1)).replace(/<[^>]+>/g, '')) }));
  if (/spreadsheet/.test(mt) || /<office:spreadsheet>/.test(x)) {
    const sheets = [];
    for (const t of x.matchAll(/<table:table\b[^>]*table:name="([^"]*)"[^>]*>([\s\S]*?)<\/table:table>/g)) {
      const rows = [];
      for (const r of t[2].matchAll(/<table:table-row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/table:table-row>)/g)) {
        const rep = Math.min(+(/number-rows-repeated="(\d+)"/.exec(r[1])?.[1] || 1), 50);
        const row = [];
        for (const c of (r[2] || '').matchAll(/<table:(?:covered-)?table-cell\b([^>]*?)(?:\/>|>([\s\S]*?)<\/table:(?:covered-)?table-cell>)/g)) {
          const crep = Math.min(+(/number-columns-repeated="(\d+)"/.exec(c[1])?.[1] || 1), 200);
          const val = /office:value="([^"]*)"/.exec(c[1])?.[1];
          const txt = val !== undefined ? xmlDec(val) : para(c[2] || '').map((p) => p.text).join('\n');
          for (let i = 0; i < crep; i++) row.push(txt);
        }
        while (row.length && row[row.length - 1] === '') row.pop();
        for (let i = 0; i < rep; i++) rows.push([...row]);
      }
      while (rows.length && !rows[rows.length - 1].length) rows.pop();
      sheets.push({ name: xmlDec(t[1]), rows });
    }
    return { tipe: 'sheet', sheets };
  }
  if (/presentation/.test(mt) || /<office:presentation>/.test(x)) {
    return { tipe: 'slides', slides: [...x.matchAll(/<draw:page\b[\s\S]*?<\/draw:page>/g)].map((p) => para(p[0]).map((q) => q.text).filter((s) => s.trim())) };
  }
  return { tipe: 'text', blok: trimBlok(para(x).map((p) => (p.h ? { t: 'h', text: p.text, level: 1 } : { t: 'p', text: p.text }))) };
}

// ------------------------------------------------------------------ Teks → PDF (pdf-lib)
const CP1252 = new Set([0x20ac, 0x201a, 0x0192, 0x201e, 0x2026, 0x2020, 0x2021, 0x02c6, 0x2030, 0x0160, 0x2039, 0x0152, 0x017d, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2013, 0x2014, 0x02dc, 0x2122, 0x0161, 0x203a, 0x0153, 0x017e, 0x0178]);
const TR_KHUSUS = { 'İ': 'I', 'ı': 'i', 'Ł': 'L', 'ł': 'l', 'Đ': 'D', 'đ': 'd', 'Ħ': 'H', 'ħ': 'h', 'ŉ': "'n", 'ĸ': 'k', 'Ŀ': 'L', 'ŀ': 'l', 'Ə': 'E', 'ə': 'e', 'ẞ': 'SS', '№': 'No', '−': '-', '‐': '-', '‑': '-', '‒': '-', '―': '-', '‹': '<', '›': '>', '′': "'", '″': '"', '→': '->', '←': '<-', '↔': '<->', '≤': '<=', '≥': '>=', '≠': '!=', '≈': '~', '✓': 'v', '✔': 'v', '☐': '[ ]', '☑': '[x]', '◦': 'o', '▪': '-', '■': '-', '€': '€' };
const TR_CYR = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya', і: 'i', ї: 'yi', є: 'ye', ґ: 'g', ў: 'u' };
const TR_GRK = { α: 'a', β: 'b', γ: 'g', δ: 'd', ε: 'e', ζ: 'z', η: 'i', θ: 'th', ι: 'i', κ: 'k', λ: 'l', μ: 'm', ν: 'n', ξ: 'x', ο: 'o', π: 'p', ρ: 'r', σ: 's', ς: 's', τ: 't', υ: 'y', φ: 'f', χ: 'ch', ψ: 'ps', ω: 'o' };
/** Huruf di luar WinAnsi → padanan Latin terdekat (diakritik dibuang, Sirilik/Yunani dilatinkan); null bila tak ada. */
export function alihkanLatin(c) {
  if (TR_KHUSUS[c] !== undefined) return TR_KHUSUS[c];
  const lo = c.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), up = c.toLowerCase() !== c;
  const m = TR_CYR[lo] ?? TR_GRK[lo];
  if (m !== undefined) return up ? m.charAt(0).toUpperCase() + m.slice(1) : m;
  const d = c.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (d !== c && /^[\x20-\x7e\xa1-\xff]+$/.test(d)) return d;
  return null;
}
/** Ganti karakter di luar WinAnsi dengan padanan Latin (atau "?") dan hitung yang benar-benar menjadi "?". */
export function bersihWinAnsi(s) {
  let n = 0;
  const t = String(s).replace(/\r/g, '').replace(/\t/g, '    ').replace(/[\u00a0\u2007\u202f]/g, ' ').replace(/[\u200b-\u200d\ufeff]/g, '').replace(/[^\n]/gu, (c) => {
    const k = c.codePointAt(0);
    if ((k >= 0x20 && k <= 0x7e) || (k >= 0xa1 && k <= 0xff) || CP1252.has(k)) return c;
    const a = alihkanLatin(c); if (a !== null) return a;
    n++; return '?';
  });
  return { text: t, diganti: n };
}

/** Blok → PDF. Teks: Helvetica (hanya aksara Latin); tabel: Courier; gambar diskalakan ke halaman. */
export async function blokKePdf(blok, { ukuran = 11 } = {}) {
  const L = globalThis.PDFLib;
  const d = await L.PDFDocument.create();
  const F = await d.embedFont(L.StandardFonts.Helvetica), FB = await d.embedFont(L.StandardFonts.HelveticaBold), FM = await d.embedFont(L.StandardFonts.Courier);
  const wide = blok.some((x) => x.t === 'table' && Math.max(0, ...x.rows.map((r) => r.length)) > 7);
  const PW = wide ? 841.89 : 595.28, PH = wide ? 595.28 : 841.89, M = 48, W = PW - 2 * M;
  let page = d.addPage([PW, PH]), y = PH - M, diganti = 0;
  const baru = () => { page = d.addPage([PW, PH]); y = PH - M; };
  const need = (h) => { if (y - h < M) baru(); };
  const wrap = (txt, font, size, width) => {
    const out = [];
    for (const para of txt.split('\n')) {
      let line = '';
      for (const word of para.split(/(?<= )/)) {
        const cand = line + word;
        if (font.widthOfTextAtSize(cand.trimEnd(), size) <= width) { line = cand; continue; }
        if (line) { out.push(line.trimEnd()); line = ''; }
        let w = word;
        while (font.widthOfTextAtSize(w.trimEnd(), size) > width) { let i = w.length; while (i > 1 && font.widthOfTextAtSize(w.slice(0, i), size) > width) i--; out.push(w.slice(0, i)); w = w.slice(i); }
        line = w;
      }
      out.push(line.trimEnd());
    }
    return out;
  };
  const tulis = (txt, font, size, lead, color = L.rgb(0.1, 0.1, 0.1)) => {
    const c = bersihWinAnsi(txt); diganti += c.diganti;
    for (const ln of wrap(c.text, font, size, W)) { need(lead); y -= lead; if (ln) page.drawText(ln, { x: M, y: y + (lead - size) * 0.3, size, font, color }); }
  };
  for (const b of blok) {
    if (b.t === 'pb') { baru(); continue; }
    if (b.t === 'h') { y -= 6; tulis(b.text, FB, [0, 18, 15, 13][Math.min(3, b.level || 1)], 24); y -= 2; continue; }
    if (b.t === 'table') {
      const n = Math.max(1, ...b.rows.map((r) => r.length)), fs = n > 10 ? 7.5 : n > 6 ? 9 : n > 3 ? 10 : 11, pad = 3.5, lead = fs * 1.3;
      const txt = b.rows.map((r) => Array.from({ length: n }, (_, i) => { const v = bersihWinAnsi(String(r[i] ?? '')); diganti += v.diganti; return v.text; }));
      // lebar kolom: sebanding dengan isi (kata terpanjang ≤ lebar ≤ isi terpanjang), lalu diskalakan ke lebar halaman
      const lw = (t, f) => f.widthOfTextAtSize(t, fs);
      const minW = [], natW = [];
      for (let c = 0; c < n; c++) {
        let mn = 14, nt = 14;
        txt.forEach((r, ri) => { const f = ri === 0 ? FB : F; const t = r[c]; nt = Math.max(nt, lw(t.replace(/\s+/g, ' '), f)); for (const w of t.split(/\s+/)) mn = Math.max(mn, Math.min(lw(w, f), 90)); });
        minW.push(mn + 2 * pad + 1); natW.push(nt + 2 * pad + 1);
      }
      let cols = natW.slice(); const tot = () => cols.reduce((x, y2) => x + y2, 0);
      if (tot() > W) {
        const extra = W - minW.reduce((x, y2) => x + y2, 0);
        if (extra <= 0) cols = minW.map((m) => (m * W) / minW.reduce((x, y2) => x + y2, 0));
        else { const room = natW.map((v, i) => v - minW[i]); const rs = room.reduce((x, y2) => x + y2, 0) || 1; cols = minW.map((m, i) => m + (room[i] * extra) / rs); }
      }
      if (tot() < W) { const f = Math.min(W / tot(), 1.8); cols = cols.map((v) => v * f); }
      const x0 = M, num = (t) => /^[-+]?[\d.,]+%?$/.test(t.trim());
      const grid = L.rgb(0.62, 0.62, 0.62);
      const drawRow = (r, ri, hdr) => {
        const f = ri === 0 || hdr ? FB : F;
        const cells = r.map((t, c) => wrap(t, f, fs, cols[c] - 2 * pad));
        const h = Math.max(...cells.map((l) => l.length)) * lead + 2 * pad - 2;
        return { cells, h, f };
      };
      const draw = (row, ri) => {
        need(row.h); const top = y; y -= row.h;
        let x = x0;
        for (let c = 0; c < n; c++) {
          if (ri === 0) page.drawRectangle({ x, y, width: cols[c], height: row.h, color: L.rgb(0.93, 0.92, 0.88) });
          page.drawRectangle({ x, y, width: cols[c], height: row.h, borderColor: grid, borderWidth: 0.5 });
          row.cells[c].forEach((ln, li) => { if (!ln) return; const tw2 = row.f.widthOfTextAtSize(ln, fs); const tx = num(txt[ri][c]) && ri > 0 ? x + cols[c] - pad - tw2 : x + pad; page.drawText(ln, { x: tx, y: top - pad - fs * 0.9 - li * lead + 1, size: fs, font: row.f, color: L.rgb(0.1, 0.1, 0.1) }); });
          x += cols[c];
        }
      };
      const rows = txt.map((r, ri) => drawRow(r, ri));
      for (let ri = 0; ri < rows.length; ri++) {
        if (ri > 0 && y - rows[ri].h < M) { baru(); if (rows.length > 1) draw(rows[0], 0); }
        draw(rows[ri], ri);
      }
      y -= 10; continue;
    }
    if (b.t === 'img') {
      const img = b.type === 'png' ? await d.embedPng(b.bytes) : await d.embedJpg(b.bytes);
      const sc = Math.min(W / b.w, (PH - 2 * M) / b.h, 1.5); const w = b.w * sc, h = b.h * sc;
      need(h); y -= h; page.drawImage(img, { x: M + (W - w) / 2, y, width: w, height: h }); y -= 8; continue;
    }
    if (!String(b.text ?? '').trim()) { y -= ukuran * 0.8; continue; }
    if (b.mono) { tulis(b.text, FM, ukuran - 1.5, (ukuran - 1.5) * 1.35); continue; }
    tulis(b.text, F, ukuran, ukuran * 1.45); y -= 3;
  }
  return { bytes: await d.save({ useObjectStreams: true }), diganti, halaman: d.getPageCount() };
}
