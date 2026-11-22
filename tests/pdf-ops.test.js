import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
globalThis.PDFLib = require('/opt/npm-tools/node_modules/pdf-lib');
const { PDFDocument } = globalThis.PDFLib;
const ops = await import('../js/core/pdf-ops.js');

/** PDF uji: tiap halaman diberi lebar unik (w0 + i) agar urutan bisa diverifikasi. */
async function buatPdf(jumlah, w0) {
  const d = await PDFDocument.create();
  for (let i = 0; i < jumlah; i++) d.addPage([w0 + i, 200]);
  return d.save();
}
const lebar = async (bytes) => (await PDFDocument.load(bytes)).getPages().map((p) => Math.round(p.getWidth()));

test('gabungPdf: urutan dipertahankan, jumlah halaman benar', async () => {
  const a = await buatPdf(2, 100), b = await buatPdf(3, 200), c = await buatPdf(1, 300);
  const { bytes, pages } = await ops.gabungPdf([
    { name: 'a.pdf', buffer: a }, { name: 'b.pdf', buffer: async () => b }, { name: 'c.pdf', buffer: c },
  ]);
  assert.equal(pages, 6);
  assert.deepEqual(await lebar(bytes), [100, 101, 200, 201, 202, 300]);
});

test('gabungPdf: daftar kosong ditolak', async () => {
  await assert.rejects(() => ops.gabungPdf([]), ops.PdfError);
});

test('pisahPerHalaman: satu file per halaman', async () => {
  const r = await ops.pisahPerHalaman(await buatPdf(3, 50), 'x.pdf');
  assert.equal(r.length, 3);
  assert.deepEqual(r.map((x) => x.index), [1, 2, 3]);
  assert.deepEqual(await Promise.all(r.map(async (x) => (await lebar(x.bytes))[0])), [50, 51, 52]);
});

test('parseRentang: valid, urutan dipertahankan, duplikat dibuang', () => {
  assert.deepEqual(ops.parseRentang('1-3, 5, 8-', 9), [1, 2, 3, 5, 8, 9]);
  assert.deepEqual(ops.parseRentang('5,1-2,2', 9), [5, 1, 2]);
});
test('parseRentang: error berpesan jelas', () => {
  assert.throws(() => ops.parseRentang('', 5), /Isi rentang/);
  assert.throws(() => ops.parseRentang('0', 5), /di luar jangkauan/);
  assert.throws(() => ops.parseRentang('6', 5), /di luar jangkauan/);
  assert.throws(() => ops.parseRentang('4-2', 5), /terbalik/);
  assert.throws(() => ops.parseRentang('a-b', 5), /tidak dikenali/);
  assert.throws(() => ops.parseRentang('1-9', 5), /di luar jangkauan/);
});

test('ekstrakHalaman: hanya halaman terpilih, sesuai urutan', async () => {
  const out = await ops.ekstrakHalaman(await buatPdf(5, 10), 'x.pdf', [4, 1]);
  assert.deepEqual(await lebar(out), [13, 10]);
});

test('kompresStruktur: hasil tetap PDF valid dengan halaman sama', async () => {
  const src = await buatPdf(4, 70);
  const out = await ops.kompresStruktur(src, 'x.pdf');
  assert.equal((await PDFDocument.load(out)).getPageCount(), 4);
});

test('file rusak -> PdfError berpesan, bukan crash', async () => {
  await assert.rejects(() => ops.jumlahHalaman(new TextEncoder().encode('bukan pdf'), 'rusak.pdf'),
    (e) => e instanceof ops.PdfError && /rusak\.pdf/.test(e.message));
});
