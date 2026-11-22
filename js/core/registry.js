/** Sumber tunggal daftar fitur: dipakai router, sidebar, Beranda, dan halaman Fitur. */
const pg = (n) => () => import('../tools/pages.js').then((m) => ({ mount: m[n] }));

export const CATEGORIES = [
  ['atur', 'Atur PDF', 'Gabung, pisah, susun halaman'],
  ['optimal', 'Optimalkan', 'Perkecil dan perbaiki'],
  ['ke', 'Ke PDF', 'Buat PDF dari file lain'],
  ['dari', 'Dari PDF', 'Ambil gambar dan teks'],
  ['edit', 'Edit PDF', 'Putar, nomor, watermark, tanda tangan'],
  ['file', 'File & gambar', 'Rapikan nama, alat gambar'],
];

export const TOOLS = [
  { id: 'merge', cat: 'atur', icon: 'merge', title: 'Gabungkan PDF', desc: 'Satukan banyak PDF menjadi satu, urut menurut nomor atau pilihan Anda.', load: () => import('../tools/merge.js'), popular: true },
  { id: 'split', cat: 'atur', icon: 'split', title: 'Pisahkan PDF', desc: 'Satu file per halaman, atau ekstrak halaman tertentu seperti 1-3, 5, 8-.', load: () => import('../tools/split.js'), popular: true },
  { id: 'remove', cat: 'atur', icon: 'trash', title: 'Hapus halaman', desc: 'Buang halaman yang tidak diperlukan dari PDF.', load: pg('mountRemove') },
  { id: 'organize', cat: 'atur', icon: 'grid', title: 'Organisir halaman', desc: 'Lihat miniatur, putar, hapus, dan geser urutan halaman.', load: () => import('../tools/organize.js').then((m) => ({ mount: m.mountOrganize })) },
  { id: 'compress', cat: 'optimal', icon: 'compress', title: 'Kompres PDF', desc: 'Perkecil ukuran dengan tiga tingkat; hasil yang tidak lebih kecil tidak ditawarkan.', load: () => import('../tools/compress.js'), popular: true },
  { id: 'repair', cat: 'optimal', icon: 'check', title: 'Perbaiki PDF', desc: 'Susun ulang PDF dengan struktur rusak ringan ke file yang bersih.', load: pg('mountRepair') },
  { id: 'img2pdf', cat: 'ke', icon: 'import', title: 'Gambar ke PDF', desc: 'Gabungkan JPG, PNG, WebP menjadi satu PDF. Ukuran, orientasi, dan margin bisa diatur.', load: pg('mountImg2Pdf'), popular: true },
  { id: 'pdf2img', cat: 'dari', icon: 'download', title: 'PDF ke gambar', desc: 'Ubah setiap halaman menjadi JPG atau PNG.', load: pg('mountPdf2Img'), popular: true },
  { id: 'pdf2text', cat: 'dari', icon: 'rename', title: 'PDF ke teks', desc: 'Ambil teks dari PDF berisi teks asli (bukan hasil scan).', load: pg('mountText') },
  { id: 'rotate', cat: 'edit', icon: 'compress', title: 'Putar halaman', desc: 'Putar semua halaman atau sebagian: 90°, 180°, 270°.', load: pg('mountRotate') },
  { id: 'pagenum', cat: 'edit', icon: 'rename', title: 'Nomor halaman', desc: 'Cetak nomor halaman dengan posisi, format, dan nomor awal pilihan.', load: pg('mountPageNum') },
  { id: 'watermark', cat: 'edit', icon: 'merge', title: 'Watermark', desc: 'Tempel teks seperti DRAFT atau RAHASIA di setiap halaman.', load: pg('mountWatermark') },
  { id: 'crop', cat: 'edit', icon: 'split', title: 'Potong halaman', desc: 'Buang pinggiran halaman dalam milimeter.', load: pg('mountCrop') },
  { id: 'sign', cat: 'edit', icon: 'rename', title: 'Tanda tangan & stempel', desc: 'Tempel gambar tanda tangan atau stempel ke halaman PDF.', load: pg('mountSign') },
  { id: 'meta', cat: 'edit', icon: 'info', title: 'Metadata PDF', desc: 'Lihat, ubah, atau bersihkan judul, penulis, dan kata kunci.', load: pg('mountMeta') },
  { id: 'rename', cat: 'file', icon: 'rename', title: 'Rapikan nama + cek nomor', desc: 'Normalkan nama PDF (nomor 3 digit, spasi jadi “_”) dan tandai nomor hilang atau ganda.', load: () => import('../tools/rename.js') },
  { id: 'imgtools', cat: 'file', icon: 'compress', title: 'Alat gambar', desc: 'Ubah format, perkecil, kompres, dan putar gambar.', load: pg('mountImgTools') },
].map((t, i) => ({ ...t, path: `/tools/${t.id}`, num: String(i + 1).padStart(2, '0') }));

export const byCat = (c) => TOOLS.filter((t) => t.cat === c);
export const toolByPath = (p) => TOOLS.find((t) => t.path === p);
