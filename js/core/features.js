/** Daftar fitur (dipakai Beranda & halaman Fitur). Penomoran mengikuti menu skrip asli. */
export const FEATURES = [
  { num: '01', path: '/tools/rename', icon: 'rename', title: 'Rapikan nama + cek nomor hilang',
    desc: 'Menormalkan nama PDF (nomor jadi 3 digit, spasi jadi “_”) tanpa mengubah nomor asli, lalu menandai nomor yang hilang atau ganda. Selalu ada pratinjau sebelum diterapkan.' },
  { num: '02', path: '/tools/merge', icon: 'merge', title: 'Gabungkan PDF',
    desc: 'Satukan banyak PDF menjadi satu dokumen: otomatis dari rentang 001 sampai nomor tertinggi, atau pilih dan urutkan sendiri.' },
  { num: '03', path: '/tools/compress', icon: 'compress', title: 'Kompres PDF',
    desc: 'Perkecil ukuran PDF dengan tiga tingkat. Ukuran sebelum dan sesudah ditampilkan, dan hasil yang tidak lebih kecil tidak akan ditawarkan.' },
  { num: '04', path: '/tools/split', icon: 'split', title: 'Pisahkan PDF',
    desc: 'Pecah PDF menjadi satu file per halaman, atau ekstrak halaman tertentu seperti 1-3, 5, 8- menjadi satu PDF baru.' },
];
