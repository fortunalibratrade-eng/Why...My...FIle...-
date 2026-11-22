import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
globalThis.PDFLib = require('/opt/npm-tools/node_modules/pdf-lib');
const { PDFDocument } = globalThis.PDFLib;
const ops = await import('../js/core/pdf-ops.js');

async function buatPdf(n, w0 = 300) {
  const d = await PDFDocument.create();
  for (let i = 0; i < n; i++) d.addPage([w0 + i, 400]);
  return d.save();
}
const load = (b) => PDFDocument.load(b);
const lebar = async (b) => (await load(b)).getPages().map((p) => Math.round(p.getWidth()));
// PNG 1x1 merah
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==', 'base64');

test('parseRentang: kosong = semua bila diizinkan', () => {
  assert.deepEqual(ops.parseRentang('', 3, { kosongSemua: true }), [1, 2, 3]);
  assert.throws(() => ops.parseRentang('', 3), ops.PdfError);
});

test('putarHalaman: semua / sebagian, akumulatif', async () => {
  const src = await buatPdf(3);
  const a = await ops.putarHalaman(src, 'x', { derajat: 90 });
  assert.deepEqual((await load(a)).getPages().map((p) => p.getRotation().angle), [90, 90, 90]);
  const b = await ops.putarHalaman(a, 'x', { derajat: 270, halaman: [2] });
  assert.deepEqual((await load(b)).getPages().map((p) => p.getRotation().angle), [90, 0, 90]);
  const c = await ops.putarHalaman(src, 'x', { derajat: -90, halaman: [1] });
  assert.equal((await load(c)).getPage(0).getRotation().angle, 270);
});

test('hapusHalaman: benar & menolak hapus semua', async () => {
  const src = await buatPdf(4);
  assert.deepEqual(await lebar(await ops.hapusHalaman(src, 'x', [2, 4])), [300, 302]);
  await assert.rejects(ops.hapusHalaman(src, 'x', [1, 2, 3, 4]), ops.PdfError);
  await assert.rejects(ops.hapusHalaman(src, 'x', []), ops.PdfError);
});

test('susunHalaman: urutan + rotasi + duplikat', async () => {
  const src = await buatPdf(3);
  const out = await ops.susunHalaman(src, 'x', [{ index: 3, rotasi: 0 }, { index: 1, rotasi: 90 }, { index: 3, rotasi: 0 }]);
  const d = await load(out);
  assert.deepEqual(await lebar(out), [302, 300, 302]);
  assert.deepEqual(d.getPages().map((p) => p.getRotation().angle), [0, 90, 0]);
  await assert.rejects(ops.susunHalaman(src, 'x', []), ops.PdfError);
});

test('nomorHalaman & watermark: valid, tolak non-Latin', async () => {
  const src = await buatPdf(2);
  const n = await ops.nomorHalaman(src, 'x', { format: 'Hal {n} / {total}', mulai: 1 });
  assert.equal((await load(n)).getPageCount(), 2);
  assert.ok(n.byteLength > src.byteLength);
  await assert.rejects(ops.nomorHalaman(src, 'x', { format: '第{n}页' }), ops.PdfError);
  const w = await ops.watermarkTeks(src, 'x', { teks: 'RAHASIA', halaman: [1] });
  assert.ok(w.byteLength > src.byteLength);
  await assert.rejects(ops.watermarkTeks(src, 'x', { teks: '   ' }), ops.PdfError);
  await assert.rejects(ops.watermarkTeks(src, 'x', { teks: 'こんにちは' }), ops.PdfError);
});

test('cropHalaman: ukuran crop box benar, tolak terlalu besar', async () => {
  const src = await buatPdf(2, 300);
  const out = await ops.cropHalaman(src, 'x', { atas: 10, bawah: 20, kiri: 30, kanan: 40 });
  const b = (await load(out)).getPage(0).getCropBox();
  assert.equal(Math.round(b.width), 230); assert.equal(Math.round(b.height), 370);
  await assert.rejects(ops.cropHalaman(src, 'x', { kiri: 200, kanan: 200 }), ops.PdfError);
});

test('gambarKePdf: A4, asli, orientasi otomatis', async () => {
  const g = [{ bytes: PNG, type: 'png', width: 100, height: 50 }, { bytes: PNG, type: 'png', width: 50, height: 100 }];
  const a4 = await load(await ops.gambarKePdf(g, { ukuran: 'A4' }));
  assert.equal(a4.getPageCount(), 2);
  const [p1, p2] = a4.getPages();
  assert.ok(p1.getWidth() > p1.getHeight()); // lanskap
  assert.ok(p2.getWidth() < p2.getHeight()); // potret
  const asli = await load(await ops.gambarKePdf([g[0]], { ukuran: 'asli' }));
  assert.equal(Math.round(asli.getPage(0).getWidth()), 75);
  await assert.rejects(ops.gambarKePdf([]), ops.PdfError);
});

test('metadata: baca, ubah, bersihkan', async () => {
  const src = await buatPdf(1);
  const m = await ops.setMetadata(src, 'x', { judul: 'Judul', penulis: 'Aku', kataKunci: 'a, b' });
  const r = await ops.bacaMetadata(m, 'x');
  assert.equal(r.judul, 'Judul'); assert.equal(r.penulis, 'Aku'); assert.match(r.kataKunci, /a/);
  const c = await ops.setMetadata(m, 'x', { bersihkan: true });
  assert.equal((await ops.bacaMetadata(c, 'x')).judul, '');
});

test('perbaikiPdf & tempelGambar', async () => {
  const src = await buatPdf(3);
  const r = await ops.perbaikiPdf(src, 'x');
  assert.equal(r.halaman, 3);
  await assert.rejects(ops.perbaikiPdf(new Uint8Array([1, 2, 3]), 'rusak.pdf'), ops.PdfError);
  const t = await ops.tempelGambar(src, 'x', { gambar: PNG, type: 'png', halaman: [1, 3], posisi: 'atas-kiri' });
  assert.ok(t.byteLength > src.byteLength);
});
