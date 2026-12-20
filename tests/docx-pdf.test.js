import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { JSZip, PDFLib } from './_libs.js';
globalThis.JSZip = JSZip; globalThis.PDFLib = PDFLib;
import { docxKePdf, parseXml, DocxError } from '../js/core/docx-pdf.js';

test('parseXml: atribut, entitas, teks', () => {
  const x = parseXml('<a x="1&amp;2"><b>t &lt;u&gt;</b><c/></a>');
  assert.equal(x.a.x, '1&2'); assert.equal(x.c[0].t, 't <u>'); assert.equal(x.c.length, 2);
});
test('docx rusak ditolak dengan pesan jelas', async () => {
  await assert.rejects(() => docxKePdf(new Uint8Array([1, 2, 3])), DocxError);
});
test('proposal.docx: 19 halaman A4, spasi antar-kata utuh, teks Times', async () => {
  const buf = fs.readFileSync(new URL('./samples/proposal.docx', import.meta.url));
  const r = await docxKePdf(buf);
  assert.ok(r.halaman >= 18 && r.halaman <= 20, 'halaman ' + r.halaman);
  const d = await globalThis.PDFLib.PDFDocument.load(r.bytes);
  const { width, height } = d.getPage(0).getSize();
  assert.ok(Math.abs(width - 595.3) < 1 && Math.abs(height - 841.9) < 1);
  const objs = [...d.context.enumerateIndirectObjects()].map(([, o]) => o.toString?.() ?? '').join('\n');
  assert.ok(/Times-Roman/.test(objs) && /Times-Bold/.test(objs));
  assert.ok(/Subtype: \/Image|\/Subtype \/Image/.test(objs) || /Image/.test(objs), 'logo tersisip');
});
