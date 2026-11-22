import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalisasiNama, ambilNomor, namaRapi, urutkanByNomor, namaUnik,
  rencanaRename, analisisNomor, filesRentang, splitExt,
} from '../js/core/filename.js';

test('ambilNomor: angka paling depan, petik/spasi diabaikan', () => {
  assert.equal(ambilNomor('018_pasien.pdf'), 18);
  assert.equal(ambilNomor('018 pasien.pdf'), 18);
  assert.equal(ambilNomor("'018_pasien.pdf"), 18);
  assert.equal(ambilNomor('laporan_01.pdf'), null);
  assert.equal(ambilNomor('x.pdf'), null);
});

test('normalisasiNama', () => {
  assert.equal(normalisasiNama("a  b 'c'"), 'a_b_c');
  assert.equal(normalisasiNama('__a__b__'), 'a_b');
});

test('namaRapi: nomor asli dipertahankan, 3 digit', () => {
  assert.equal(namaRapi('18 pasien.pdf'), '018_pasien.pdf');
  assert.equal(namaRapi("'7  Budi  Santoso.pdf"), '007_Budi_Santoso.pdf');
  assert.equal(namaRapi('021.pdf'), '021.pdf');
  assert.equal(namaRapi('1234 x.pdf'), '1234_x.pdf'); // tidak dipotong
  assert.equal(namaRapi('018-abc.pdf'), '018-abc.pdf');
  assert.equal(namaRapi('tanpa nomor.pdf'), 'tanpa_nomor.pdf');
});

test('urutkanByNomor: numerik, lalu nama; tanpa nomor di belakang', () => {
  const r = urutkanByNomor(['10_a.pdf', '2_b.pdf', 'z.pdf', 'a.pdf', '2_a.pdf']);
  assert.deepEqual(r, ['2_a.pdf', '2_b.pdf', '10_a.pdf', 'a.pdf', 'z.pdf']);
});

test('namaUnik: akhiran _2, _3 sebelum ekstensi, tidak peka huruf besar', () => {
  const s = new Set(['a.pdf', 'a_2.pdf']);
  assert.equal(namaUnik('A.pdf', s), 'A_3.pdf');
  assert.equal(namaUnik('b.pdf', s), 'b.pdf');
});

test('rencanaRename: bentrok nama diberi _2, nama lama tidak ditimpa', () => {
  const r = rencanaRename(['1 a.pdf', '001_a.pdf', '2 b.pdf']);
  const by = Object.fromEntries(r.map((x) => [x.lama, x.baru]));
  assert.equal(by['001_a.pdf'], '001_a.pdf');
  assert.equal(by['1 a.pdf'], '001_a_2.pdf');
  assert.equal(by['2 b.pdf'], '002_b.pdf');
  assert.equal(new Set(r.map((x) => x.baru.toLowerCase())).size, 3);
});

test('rencanaRename: menghormati nama lain di folder', () => {
  const r = rencanaRename(['3 x.pdf'], ['003_x.pdf']);
  assert.equal(r[0].baru, '003_x_2.pdf');
});

test('rencanaRename: tidak menghasilkan nama tersembunyi', () => {
  const r = rencanaRename(['_ .pdf']);
  assert.equal(r[0].baru, '_ .pdf');
  assert.equal(r[0].berubah, false);
});

test('analisisNomor: hilang, duplikat, tanpa nomor', () => {
  const a = analisisNomor(['001.pdf', '002.pdf', '005.pdf', '005_b.pdf', 'x.pdf']);
  assert.equal(a.maks, 5);
  assert.deepEqual(a.hilang, [3, 4]);
  assert.deepEqual(a.duplikat, [5]);
  assert.equal(a.tanpaNomor, 1);
  assert.equal(a.unik, 3);
  assert.equal(analisisNomor(['x.pdf']).maks, null);
});

test('filesRentang: hanya bernomor >=1, urut', () => {
  const r = filesRentang(['3.pdf', '0.pdf', 'x.pdf', '1.pdf']);
  assert.deepEqual(r.items, ['1.pdf', '3.pdf']);
  assert.equal(r.maks, 3);
});

test('splitExt', () => {
  assert.deepEqual(splitExt('a.b.pdf'), { stem: 'a.b', ext: '.pdf' });
  assert.deepEqual(splitExt('noext'), { stem: 'noext', ext: '' });
  assert.deepEqual(splitExt('.hidden'), { stem: '.hidden', ext: '' });
});
