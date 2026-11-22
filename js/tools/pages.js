/** Fitur-fitur PDF/gambar berbasis kerangka `kit`. Setiap export = satu halaman fitur. */
import { html, formatBytes } from '../core/utils.js';
import { mountTool, namaHasil } from './kit.js';
import * as ops from '../core/pdf-ops.js';
import { PdfError, parseRentang } from '../core/pdf-ops.js';
import { bukaPdf } from '../core/pdf-render.js';
import { prosesGambar, untukPdf, FORMAT } from '../core/image-ops.js';
import { splitExt } from '../core/filename.js';

const val = (root, s) => root.querySelector(s)?.value ?? '';
const num = (root, s, d = 0) => { const n = parseFloat(String(val(root, s)).replace(',', '.')); return Number.isFinite(n) ? n : d; };
const rangeField = (hint = 'Kosongkan untuk semua halaman. Contoh: 1-3, 5, 8-') => html`
  <div class="field" style="max-width:520px"><label for="oRange">Halaman</label>
  <input class="input mono" id="oRange" autocomplete="off" spellcheck="false" placeholder="semua halaman"><span class="hint" id="oPages">${hint}</span></div>`;
const pagesHint = (n, root) => { const el = root.querySelector('#oPages'); if (el) el.textContent = `PDF ini ${n} halaman. Kosongkan untuk semua. Contoh: 1-3, 5, 8-`; };
const sel = (id, label, opts, def) => html`<div class="field"><label for="${id}">${label}</label><select class="input" id="${id}">${opts.map(([v, l]) => html`<option value="${v}" ${v === def ? 'selected' : ''}>${l}</option>`)}</select></div>`;
const grid = (...c) => html`<div class="row" style="align-items:flex-start;gap:18px">${c}</div>`;
const mm = (x) => (x * 72) / 25.4;
const tidakAda = (n) => { if (!n) throw new PdfError('Pilih file terlebih dahulu.'); };

export const mountRotate = (root) => mountTool(root, {
  overline: 'Edit', title: ['', 'Putar', ' halaman PDF'], intro: 'Putar semua halaman atau sebagian saja, 90° / 180° / 270°.', icon: 'compress', runLabel: 'Putar', history: 'Putar PDF',
  accept: 'pdf', needPages: true, onPages: pagesHint,
  options: () => grid(sel('oDeg', 'Arah putar', [['90', '90° searah jarum jam'], ['180', '180°'], ['-90', '90° berlawanan jarum jam']], '90'), rangeField()),
  read: (r, { pages }) => ({ derajat: +val(r, '#oDeg'), halaman: parseRentang(val(r, '#oRange'), pages || 1, { kosongSemua: true }) }),
  run: async ({ item, opts, buf }) => [{ name: namaHasil(item.name, 'diputar'), bytes: await ops.putarHalaman(await buf(item), item.name, opts), meta: `${opts.halaman.length} halaman diputar` }],
});

export const mountRemove = (root) => mountTool(root, {
  overline: 'Atur', title: ['', 'Hapus', ' halaman PDF'], intro: 'Buang halaman yang tidak diperlukan. Isi daftar halaman yang akan dihapus.', icon: 'trash', runLabel: 'Hapus halaman', history: 'Hapus halaman',
  accept: 'pdf', needPages: true, onPages: pagesHint,
  options: () => html`<div class="field" style="max-width:520px"><label for="oRange">Halaman yang dihapus</label><input class="input mono" id="oRange" autocomplete="off" spellcheck="false" placeholder="mis. 2, 5-7"><span class="hint" id="oPages">Contoh: 2, 5-7</span></div>`,
  read: (r, { pages }) => ({ halaman: parseRentang(val(r, '#oRange'), pages || 1) }),
  confirmTitle: (_, o) => `Hapus ${o.halaman.length} halaman?`,
  run: async ({ item, opts, buf }) => [{ name: namaHasil(item.name, 'dihapus'), bytes: await ops.hapusHalaman(await buf(item), item.name, opts.halaman), meta: `${opts.halaman.length} halaman dibuang` }],
});

export const mountPageNum = (root) => mountTool(root, {
  overline: 'Edit', title: ['Tambah ', 'nomor', ' halaman'], intro: 'Cetak nomor halaman di setiap halaman. Gunakan {n} untuk nomor dan {total} untuk jumlah.', icon: 'rename', runLabel: 'Beri nomor', history: 'Nomor halaman',
  accept: 'pdf', multi: true, perItem: true,
  options: () => grid(
    sel('oPos', 'Posisi', [['bawah-tengah', 'Bawah tengah'], ['bawah-kanan', 'Bawah kanan'], ['bawah-kiri', 'Bawah kiri'], ['atas-tengah', 'Atas tengah'], ['atas-kanan', 'Atas kanan'], ['atas-kiri', 'Atas kiri']], 'bawah-tengah'),
    html`<div class="field"><label for="oFmt">Format</label><input class="input mono" id="oFmt" value="{n}" autocomplete="off"></div>`,
    html`<div class="field"><label for="oStart">Mulai dari</label><input class="input mono" id="oStart" type="number" value="1" min="0" style="width:90px"></div>`,
    html`<div class="field"><label for="oSize">Ukuran huruf</label><input class="input mono" id="oSize" type="number" value="11" min="6" max="40" style="width:90px"></div>`),
  read: (r) => ({ posisi: val(r, '#oPos'), format: val(r, '#oFmt') || '{n}', mulai: Math.round(num(r, '#oStart', 1)), ukuran: num(r, '#oSize', 11) }),
  run: async ({ item, opts, buf }) => [{ name: namaHasil(item.name, 'bernomor'), bytes: await ops.nomorHalaman(await buf(item), item.name, opts) }],
});

export const mountWatermark = (root) => mountTool(root, {
  overline: 'Edit', title: ['Tambah ', 'watermark', ''], intro: 'Tempel teks (mis. RAHASIA, DRAFT) di tengah setiap halaman. Hanya huruf Latin yang didukung.', icon: 'merge', runLabel: 'Beri watermark', history: 'Watermark',
  accept: 'pdf', multi: true, perItem: true,
  options: () => grid(
    html`<div class="field"><label for="oTxt">Teks</label><input class="input" id="oTxt" value="DRAFT" maxlength="60" autocomplete="off"></div>`,
    html`<div class="field"><label for="oSize">Ukuran</label><input class="input mono" id="oSize" type="number" value="64" min="12" max="200" style="width:90px"></div>`,
    sel('oOp', 'Transparansi', [['0.1', 'Sangat tipis'], ['0.2', 'Tipis'], ['0.35', 'Sedang'], ['0.55', 'Tebal']], '0.2'),
    sel('oRot', 'Arah', [['45', 'Diagonal'], ['0', 'Mendatar']], '45')),
  read: (r) => ({ teks: val(r, '#oTxt'), ukuran: num(r, '#oSize', 64), opacity: num(r, '#oOp', 0.2), rotasi: num(r, '#oRot', 45) }),
  run: async ({ item, opts, buf }) => [{ name: namaHasil(item.name, 'watermark'), bytes: await ops.watermarkTeks(await buf(item), item.name, opts) }],
});

export const mountCrop = (root) => mountTool(root, {
  overline: 'Edit', title: ['', 'Potong', ' halaman PDF'], intro: 'Buang pinggiran halaman (dalam milimeter). Isi di luar area tetap ada di file, hanya tidak ditampilkan.', icon: 'split', runLabel: 'Potong', history: 'Potong halaman',
  accept: 'pdf', needPages: true, onPages: pagesHint,
  options: () => html`${grid(...['Atas', 'Bawah', 'Kiri', 'Kanan'].map((s) => html`<div class="field"><label for="oc${s}">${s} (mm)</label><input class="input mono" id="oc${s}" type="number" min="0" value="0" style="width:90px"></div>`))}${rangeField()}`,
  read: (r, { pages }) => ({ atas: mm(num(r, '#ocAtas')), bawah: mm(num(r, '#ocBawah')), kiri: mm(num(r, '#ocKiri')), kanan: mm(num(r, '#ocKanan')), halaman: parseRentang(val(r, '#oRange'), pages || 1, { kosongSemua: true }) }),
  validate: (o) => { if (!(o.atas || o.bawah || o.kiri || o.kanan)) throw new PdfError('Isi minimal satu sisi yang dipotong.'); },
  run: async ({ item, opts, buf }) => [{ name: namaHasil(item.name, 'dipotong'), bytes: await ops.cropHalaman(await buf(item), item.name, opts) }],
});

export const mountMeta = (root) => mountTool(root, {
  overline: 'Edit', title: ['Ubah ', 'metadata', ' PDF'], intro: 'Lihat dan ubah judul, penulis, subjek, dan kata kunci — atau bersihkan semuanya sebelum dibagikan.', icon: 'rename', runLabel: 'Simpan metadata', history: 'Metadata PDF',
  accept: 'pdf',
  options: () => html`<div class="row" style="align-items:flex-start;gap:18px">${[['Judul', 'oJ'], ['Penulis', 'oP'], ['Subjek', 'oS'], ['Kata kunci (pisah koma)', 'oK']].map(([l, id]) => html`<div class="field" style="min-width:220px"><label for="${id}">${l}</label><input class="input" id="${id}" autocomplete="off"></div>`)}</div>
    <label class="row mt" style="gap:8px"><input type="checkbox" id="oClean"> <span>Bersihkan semua metadata</span></label><p class="hint mt" id="oInfo"></p>`,
  onSelect: async (items, r) => {
    const f = items[0]; const info = r.querySelector('#oInfo');
    if (!f) { info.textContent = ''; return; }
    try {
      const m = await ops.bacaMetadata(await f.file.arrayBuffer(), f.name);
      if (items[0]?.id !== f.id) return;
      r.querySelector('#oJ').value = m.judul; r.querySelector('#oP').value = m.penulis; r.querySelector('#oS').value = m.subjek; r.querySelector('#oK').value = m.kataKunci;
      info.textContent = `${m.halaman} halaman · dibuat dengan: ${m.pembuat || m.produsen || 'tidak diketahui'}`;
    } catch (e) { info.textContent = e.message; }
  },
  read: (r) => ({ judul: val(r, '#oJ'), penulis: val(r, '#oP'), subjek: val(r, '#oS'), kataKunci: val(r, '#oK'), bersihkan: r.querySelector('#oClean').checked }),
  run: async ({ item, opts, buf }) => [{ name: namaHasil(item.name, 'metadata'), bytes: await ops.setMetadata(await buf(item), item.name, opts) }],
});

export const mountRepair = (root) => mountTool(root, {
  overline: 'Optimalkan', title: ['', 'Perbaiki', ' PDF'], intro: 'Membaca PDF dengan toleransi tinggi lalu menyusun ulang ke file bersih. Menolong struktur rusak ringan; isi yang benar-benar hilang tidak bisa dipulihkan.', icon: 'check', runLabel: 'Perbaiki', history: 'Perbaiki PDF',
  accept: 'pdf', multi: true, perItem: true,
  run: async ({ item, buf }) => { const r = await ops.perbaikiPdf(await buf(item), item.name); return [{ name: namaHasil(item.name, 'diperbaiki'), bytes: r.bytes, meta: `${r.halaman} halaman` }]; },
});

export const mountText = (root) => mountTool(root, {
  overline: 'Dari PDF', title: ['PDF ke ', 'teks', ''], intro: 'Ambil teks dari PDF yang berisi teks asli. PDF hasil scan (gambar) tidak punya teks — OCR belum tersedia.', icon: 'rename', runLabel: 'Ekstrak teks', history: 'PDF ke teks',
  accept: 'pdf', multi: true, perItem: true, addToWs: false,
  run: async ({ item, buf, signal, onProgress }) => {
    const p = await bukaPdf(await buf(item), item.name);
    try {
      let out = '';
      for (let i = 1; i <= p.numPages; i++) {
        if (signal.aborted) throw new PdfError('Dibatalkan.');
        out += `\n\n===== Halaman ${i} =====\n\n${await p.teks(i)}`;
        onProgress(i / p.numPages, `Halaman ${i}/${p.numPages}`);
      }
      if (!out.replace(/===== Halaman \d+ =====/g, '').trim()) throw new PdfError(`"${item.name}" tidak berisi teks yang bisa diambil (kemungkinan hasil scan).`);
      return [{ name: namaHasil(item.name, 'teks', '.txt'), bytes: new Blob([out.trim() + '\n'], { type: 'text/plain;charset=utf-8' }), mime: 'text/plain' }];
    } finally { await p.destroy(); }
  },
});

export const mountPdf2Img = (root) => mountTool(root, {
  overline: 'Dari PDF', title: ['PDF ke ', 'gambar', ''], intro: 'Ubah setiap halaman PDF menjadi gambar JPG atau PNG.', icon: 'import', runLabel: 'Ubah ke gambar', history: 'PDF ke gambar',
  accept: 'pdf', multi: true, perItem: true, addToWs: true, wsDefault: false, zipName: 'halaman_gambar.zip',
  options: () => grid(sel('oFmt', 'Format', [['jpg', 'JPG (lebih kecil)'], ['png', 'PNG (tajam)']], 'jpg'), sel('oScale', 'Resolusi', [['1', 'Rendah (≈72 dpi)'], ['1.5', 'Sedang (≈108 dpi)'], ['2', 'Tinggi (≈144 dpi)'], ['3', 'Sangat tinggi (≈216 dpi)']], '2')),
  read: (r) => ({ format: val(r, '#oFmt'), scale: num(r, '#oScale', 2) }),
  run: async ({ item, opts, buf, signal, onProgress }) => {
    const p = await bukaPdf(await buf(item), item.name);
    const outs = [];
    try {
      const w = String(p.numPages).length;
      const [mime, ext] = FORMAT[opts.format];
      for (let i = 1; i <= p.numPages; i++) {
        if (signal.aborted) throw new PdfError('Dibatalkan.');
        const blob = await p.halamanBlob(i, { scale: opts.scale, format: mime, quality: 0.9 });
        outs.push({ name: `${splitExt(item.name).stem}_hal${String(i).padStart(w, '0')}${ext}`, bytes: blob, mime });
        onProgress(i / p.numPages, `Halaman ${i}/${p.numPages}`);
      }
    } finally { await p.destroy(); }
    return outs;
  },
});

const bacaFile = (file) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(new Uint8Array(r.result)); r.onerror = () => rej(new PdfError('Gambar tidak bisa dibaca.')); r.readAsArrayBuffer(file); });

export const mountImg2Pdf = (root) => mountTool(root, {
  overline: 'Ke PDF', title: ['Gambar ke ', 'PDF', ''], intro: 'Gabungkan gambar (JPG, PNG, WebP…) menjadi satu PDF. Urutan mengikuti daftar di bawah; orientasi foto dari kamera otomatis benar.', icon: 'merge', runLabel: 'Buat PDF', history: 'Gambar ke PDF',
  accept: 'img', multi: true, zipName: 'gambar_pdf.zip',
  options: () => grid(sel('oSize', 'Ukuran halaman', [['A4', 'A4'], ['Letter', 'Letter'], ['asli', 'Sesuai gambar']], 'A4'), sel('oOri', 'Orientasi', [['auto', 'Otomatis'], ['portrait', 'Potret'], ['landscape', 'Lanskap']], 'auto'), sel('oMar', 'Margin', [['0', 'Tanpa'], ['18', 'Kecil'], ['36', 'Sedang']], '0'), sel('oQ', 'Kualitas', [['0.8', 'Hemat'], ['0.9', 'Baik'], ['0.97', 'Terbaik']], '0.9')),
  read: (r) => ({ ukuran: val(r, '#oSize'), orientasi: val(r, '#oOri'), margin: num(r, '#oMar'), quality: num(r, '#oQ', 0.9) }),
  run: async ({ items, opts, onProgress, signal }) => {
    const g = [];
    for (let i = 0; i < items.length; i++) {
      if (signal.aborted) throw new PdfError('Dibatalkan.');
      const r = await untukPdf(items[i].file, { quality: opts.quality });
      g.push({ bytes: new Uint8Array(await r.blob.arrayBuffer()), type: r.type, width: r.width, height: r.height });
      onProgress(i / items.length * 0.9, `${i + 1}/${items.length} · ${items[i].name}`);
    }
    const bytes = await ops.gambarKePdf(g, opts);
    return [{ name: namaHasil(items.length === 1 ? items[0].name : 'gambar', 'pdf', '.pdf'), bytes, meta: `${items.length} gambar` }];
  },
});

export const mountImgTools = (root) => mountTool(root, {
  overline: 'Gambar', title: ['', 'Alat', ' gambar'], intro: 'Ubah format, perkecil ukuran, kompres, atau putar gambar — semuanya di perangkat Anda. Transparansi hilang bila dikonversi ke JPG.', icon: 'compress', runLabel: 'Proses gambar', history: 'Alat gambar',
  accept: 'img', multi: true, perItem: true, zipName: 'gambar_diproses.zip',
  options: () => grid(sel('oFmt', 'Format hasil', [['jpg', 'JPG'], ['png', 'PNG'], ['webp', 'WebP']], 'jpg'), sel('oMax', 'Sisi terpanjang', [['0', 'Ukuran asli'], ['3840', '3840 px (4K)'], ['2560', '2560 px'], ['1920', '1920 px (Full HD)'], ['1280', '1280 px'], ['800', '800 px']], '0'), sel('oQ', 'Kualitas (JPG/WebP)', [['0.6', 'Hemat'], ['0.8', 'Baik'], ['0.92', 'Tinggi']], '0.8'), sel('oRot', 'Putar', [['0', 'Tidak'], ['90', '90° kanan'], ['180', '180°'], ['270', '90° kiri']], '0')),
  read: (r) => ({ format: val(r, '#oFmt'), maxSisi: num(r, '#oMax'), quality: num(r, '#oQ', 0.8), rotasi: num(r, '#oRot') }),
  run: async ({ item, opts }) => {
    const r = await prosesGambar(item.file, opts);
    const ext = FORMAT[opts.format][1];
    return [{ name: namaHasil(item.name, 'proses', ext), bytes: r.blob, mime: FORMAT[opts.format][0], meta: `${r.width}×${r.height}` }];
  },
});

export const mountSign = (root) => {
  let sig = null;
  return mountTool(root, {
    overline: 'Edit', title: ['', 'Tanda tangan', ' & stempel'], intro: 'Tempel gambar tanda tangan atau stempel (PNG transparan paling baik, atau JPG) ke halaman PDF. Ini bukan tanda tangan digital bersertifikat.', icon: 'rename', runLabel: 'Tempel gambar', history: 'Tanda tangan',
    accept: 'pdf', needPages: true, onPages: (n, r) => { const el = r.querySelector('#oPages'); if (el) el.textContent = `PDF ini ${n} halaman. Kosongkan = halaman terakhir.`; },
    options: () => html`<div class="field" style="max-width:520px"><label for="oImg">Gambar tanda tangan / stempel</label><input class="input" id="oImg" type="file" accept="image/png,image/jpeg"><span class="hint" id="oImgInfo">Pilih berkas PNG atau JPG dari perangkat.</span></div>
      <div class="mt">${grid(sel('oPos', 'Posisi', [['bawah-kanan', 'Kanan bawah'], ['bawah-kiri', 'Kiri bawah'], ['bawah-tengah', 'Tengah bawah'], ['tengah-tengah', 'Tengah'], ['atas-kanan', 'Kanan atas'], ['atas-kiri', 'Kiri atas']], 'bawah-kanan'), sel('oW', 'Lebar', [['15', 'Kecil'], ['25', 'Sedang'], ['40', 'Besar']], '25'), rangeField('Kosongkan = halaman terakhir. Contoh: 1, 3-4'))}</div>`,
    afterOptions: (r) => r.querySelector('#oImg').addEventListener('change', async (e) => {
      const f = e.target.files[0]; sig = null;
      const info = r.querySelector('#oImgInfo');
      if (!f) return;
      if (!/^image\/(png|jpeg)$/.test(f.type)) { info.textContent = 'Hanya PNG atau JPG.'; return; }
      sig = { bytes: await bacaFile(f), type: f.type === 'image/png' ? 'png' : 'jpg' }; info.textContent = `${f.name} · ${formatBytes(f.size)}`;
    }),
    read: (r, { pages }) => { if (!sig) throw new PdfError('Pilih gambar tanda tangan terlebih dahulu.'); return { gambar: sig.bytes, type: sig.type, posisi: val(r, '#oPos'), lebarPersen: num(r, '#oW', 25), halaman: val(r, '#oRange').trim() ? parseRentang(val(r, '#oRange'), pages || 1) : null }; },
    run: async ({ item, opts, buf }) => [{ name: namaHasil(item.name, 'ttd'), bytes: await ops.tempelGambar(await buf(item), item.name, opts) }],
  });
};
