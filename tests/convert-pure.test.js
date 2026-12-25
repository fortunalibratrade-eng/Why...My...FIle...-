import test from 'node:test';
import assert from 'node:assert/strict';
import { JSZip, PDFLib } from './_libs.js';
globalThis.JSZip = JSZip; globalThis.PDFLib = PDFLib;
const C = await import('../js/core/convert.js');
const O = await import('../js/core/office.js');

test('Markdown: judul, daftar, tabel, kode, tanda inline', () => {
  const b = C.mdKeBlok('# Judul\n\nIni **tebal** dan _miring_ dengan `kode` serta [tautan](https://x.id).\n\n- satu\n- dua\n  - anak\n1. pertama\n2. kedua\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\n```\nlet x = 1;\n```\n\n---\n> kutipan');
  assert.equal(b[0].t, 'h'); assert.equal(b[0].text, 'Judul');
  assert.equal(b[1].text, 'Ini tebal dan miring dengan kode serta tautan (https://x.id).');
  const tx = b.filter((x) => x.t === 'p').map((x) => x.text);
  assert.ok(tx.includes('• satu')); assert.ok(tx.includes('    • anak')); assert.ok(tx.includes('1. pertama')); assert.ok(tx.includes('2. kedua'));
  const t = b.find((x) => x.t === 'table'); assert.deepEqual(t.rows, [['A', 'B'], ['1', '2']]);
  assert.ok(b.some((x) => x.mono && x.text === 'let x = 1;'));
  assert.ok(tx.includes('“kutipan”'));
  assert.ok(!tx.some((x) => /\*\*|```|---/.test(x)));
});

test('keAngka: format angka & nol di depan', () => {
  assert.equal(C.keAngka('1.234,50'), '1234.50'); assert.equal(C.keAngka('1,234.50'), '1234.50');
  assert.equal(C.keAngka('1,234'), '1234'); assert.equal(C.keAngka('12,5'), '12.5');
  assert.equal(C.keAngka('1.234.567'), '1234567'); assert.equal(C.keAngka('-42'), '-42'); assert.equal(C.keAngka('(15)'), '-15');
  assert.equal(C.keAngka('007'), null); assert.equal(C.keAngka('abc'), null); assert.equal(C.keAngka('12%'), null);
  assert.equal(C.keAngka('Rp 15.000'), '15000');
});

test('kolomDariBaris: kolom dari posisi x', () => {
  const g = (s, x, w = 30) => ({ s, x, w });
  const rows = C.kolomDariBaris([[g('Nama', 50), g('Qty', 200), g('Harga', 300)], [g('Budi', 50), g('3', 200), g('1.500', 300)], [g('Ani', 50), g('10', 200), g('2.000', 300)], [g('Catatan akhir', 50)]]);
  assert.deepEqual(rows[0], ['Nama', 'Qty', 'Harga']); assert.deepEqual(rows[1], ['Budi', '3', '1500']); assert.deepEqual(rows[3], ['Catatan akhir']);
});

test('pecahTeks: paragraf panjang dipecah di batas kalimat', () => {
  const t = Array.from({ length: 40 }, (_, i) => `Kalimat nomor ${i} berisi cukup banyak kata.`).join(' ');
  const p = C.pecahTeks(t, 420); assert.ok(p.length > 3); assert.ok(p.every((x) => x.length <= 460)); assert.equal(p.join(' '), t);
});

test('Latin: diakritik, Sirilik, Yunani dialihkan; CJK tetap "?"', () => {
  assert.equal(O.bersihWinAnsi('İstanbul Șoseaua Łódź').text, 'Istanbul Soseaua Lódz');
  assert.equal(O.bersihWinAnsi('Привет Ελλάδα').text, 'Privet Ellada');
  assert.equal(O.bersihWinAnsi('Việt Nam').text, 'Viet Nam');
  const r = O.bersihWinAnsi('日本'); assert.equal(r.text, '??'); assert.equal(r.diganti, 2);
});

test('blokKePdf: tabel kecil dan blok kode menghasilkan PDF valid', async () => {
  const r = await O.blokKePdf([{ t: 'table', rows: [['A', 'B'], ['1', '2']] }, { t: 'p', text: 'let x = 1;', mono: true }, { t: 'p', text: 'Привет' }]);
  assert.equal(r.halaman, 1); assert.equal(r.diganti, 0);
});
