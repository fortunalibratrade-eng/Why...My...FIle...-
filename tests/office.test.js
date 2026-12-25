import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { JSZip, PDFLib } from './_libs.js';
import fs from 'node:fs';
globalThis.JSZip = JSZip;
globalThis.PDFLib = PDFLib;
const O = await import('../js/core/office.js');

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==', 'base64');
const BLOK = [
  { t: 'h', text: 'Judul & <Utama>', level: 1 },
  { t: 'p', text: 'Paragraf pertama dengan “kutip”, é dan 日本語.' },
  { t: 'p', text: 'Baris satu\nBaris dua' },
  { t: 'table', rows: [['Nama', 'Nilai'], ['Budi', '90'], ['Ani', '007']] },
  { t: 'img', bytes: new Uint8Array(PNG), type: 'png', w: 1, h: 1 },
  { t: 'pb' },
  { t: 'h', text: 'Bab 2', level: 2 },
  { t: 'p', text: 'Akhir.' },
];
const SHEETS = [{ name: 'Data', rows: [['Nama', 'Skor', 'Kode'], ['Budi', '90.5', '007'], ['A & B', '-3', 'x<y']] }, { name: 'Data', rows: [['dua']] }];
const SLIDES = [{ title: 'Pembuka', lines: ['satu', 'dua & tiga'] }, { image: { bytes: new Uint8Array(PNG), type: 'png', w: 4, h: 3 } }];
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'myfile-office-'));

test('DOCX: tulis lalu baca kembali', async () => {
  const b = await O.buatDocx(BLOK); fs.writeFileSync(`${out}/t.docx`, b);
  const r = await O.bacaDocx(b);
  assert.equal(r[0].t, 'h'); assert.equal(r[0].text, 'Judul & <Utama>');
  assert.ok(r.some((x) => x.t === 'p' && x.text.includes('日本語')));
  assert.ok(r.some((x) => x.t === 'p' && x.text === 'Baris satu\nBaris dua'));
  const tb = r.find((x) => x.t === 'table'); assert.deepEqual(tb.rows[2], ['Ani', '007']);
});

test('XLSX: angka numerik, "007" teks, nama sheet unik, baca kembali', async () => {
  const b = await O.buatXlsx(SHEETS); fs.writeFileSync(`${out}/t.xlsx`, b);
  const r = await O.bacaXlsx(b);
  assert.equal(r.length, 2); assert.notEqual(r[0].name.toLowerCase(), r[1].name.toLowerCase());
  assert.deepEqual(r[0].rows[1], ['Budi', '90.5', '007']);
  assert.deepEqual(r[0].rows[2], ['A & B', '-3', 'x<y']);
  const sx = await (await globalThis.JSZip.loadAsync(b)).file('xl/worksheets/sheet1.xml').async('string');
  assert.match(sx, /<c r="B2"><v>90.5<\/v><\/c>/); assert.match(sx, /<c r="C2" t="inlineStr">/);
  await assert.rejects(O.buatXlsx([]), O.OfficeError);
});

test('PPTX: tulis lalu baca teks', async () => {
  const b = await O.buatPptx(SLIDES); fs.writeFileSync(`${out}/t.pptx`, b);
  const r = await O.bacaPptx(b);
  assert.equal(r.length, 2); assert.deepEqual([...r[0]], ['Pembuka', 'satu', 'dua & tiga']); assert.equal(r[1].length, 0);
  assert.equal(r[1].images.length, 1); assert.equal(r[1].images[0].type, 'png'); assert.equal(r[1].images[0].w, 1);
});

test('ODT/ODS/ODP: tulis lalu baca kembali; mimetype entri pertama', async () => {
  const odt = await O.buatOdt(BLOK), ods = await O.buatOds(SHEETS), odp = await O.buatOdp(SLIDES);
  fs.writeFileSync(`${out}/t.odt`, odt); fs.writeFileSync(`${out}/t.ods`, ods); fs.writeFileSync(`${out}/t.odp`, odp);
  for (const z of [odt, ods, odp]) assert.equal(Object.keys((await globalThis.JSZip.loadAsync(z)).files)[0], 'mimetype');
  const a = await O.bacaOdf(odt); assert.equal(a.tipe, 'text'); assert.ok(a.blok.some((x) => x.text.includes('Paragraf pertama')));
  const s = await O.bacaOdf(ods); assert.equal(s.tipe, 'sheet'); assert.deepEqual(s.sheets[0].rows[1], ['Budi', '90.5', '007']);
  const p = await O.bacaOdf(odp); assert.equal(p.tipe, 'slides'); assert.deepEqual(p.slides[0], ['Pembuka', 'satu', 'dua & tiga']);
});

test('RTF: struktur dasar dan escape Unicode', () => {
  const s = Buffer.from(O.buatRtf(BLOK)).toString('latin1'); fs.writeFileSync(`${out}/t.rtf`, s, 'latin1');
  assert.ok(s.startsWith('{\\rtf1')); assert.ok(s.trimEnd().endsWith('}'));
  assert.match(s, /\\u233\?/); // é
});

test('CSV: kutip, delimiter otomatis, round trip', () => {
  const rows = O.parseCsv('a;b;c\r\n1;"x;y";"he said ""hi"""\r\n2;;\r\n');
  assert.deepEqual(rows, [['a', 'b', 'c'], ['1', 'x;y', 'he said "hi"'], ['2', '', '']]);
  assert.equal(O.deteksiDelimiter('a\tb\n1\t2'), '\t'); assert.equal(O.deteksiDelimiter('hanya teks biasa'), null);
  const back = O.parseCsv(new TextDecoder().decode(O.buatCsv(rows)));
  assert.deepEqual(back, rows);
});

test('blokKePdf: halaman, teks non-Latin diganti & dihitung, gambar & tabel', async () => {
  const r = await O.blokKePdf(BLOK); fs.writeFileSync(`${out}/t.pdf`, r.bytes);
  assert.ok(r.halaman >= 2); assert.equal(r.diganti, 3); // 日本語
  const many = Array.from({ length: 200 }, (_, i) => ({ t: 'p', text: `Baris ${i} `.repeat(20) }));
  assert.ok((await O.blokKePdf(many)).halaman > 5);
});

test('pembaca menolak file salah dengan pesan jelas', async () => {
  await assert.rejects(O.bacaDocx(new Uint8Array([1, 2, 3])), O.OfficeError);
  const z = new globalThis.JSZip(); z.file('x.txt', 'a'); const b = await z.generateAsync({ type: 'uint8array' });
  await assert.rejects(O.bacaXlsx(b), /bukan file Excel/); await assert.rejects(O.bacaPptx(b), /bukan presentasi/); await assert.rejects(O.bacaOdf(b), /OpenDocument/);
});
