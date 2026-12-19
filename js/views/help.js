import { html, setHtml } from '../core/utils.js';

export function mount(root) {
  setHtml(root, html`
    <section class="card hero">
      <div class="overline">Panduan</div>
      <h1>Cara <em>menggunakan</em> MyFile.</h1>
      <div class="rule"></div>
      <p>Dari link folder atau file di perangkat sampai hasil siap diunduh.</p>
    </section>
    <section class="card panel">
      <ol class="help-list">
        <li>Di <b>Beranda</b>, tempel link folder Google Drive lalu tekan <b>Analisis</b> — atau tambahkan file, folder, atau ZIP dari perangkat.</li>
        <li>Unduh semuanya sebagai <b>ZIP</b>, atau ambil ke <b>My Files</b> untuk diolah dengan fitur (gabung, pisah, kompres, putar, watermark, gambar ke PDF, dan lainnya).</li>
        <li>Pilih file, periksa pratinjau atau pengaturan, lalu jalankan.</li>
        <li>Unduh hasilnya (satuan atau ZIP), simpan ke folder (Chrome/Edge), atau tambahkan ke My Files.</li>
      </ol>
    </section>
    <section class="card panel faq" aria-label="Pertanyaan umum">
      <h2 class="panel-title" style="margin-bottom:6px">Pertanyaan umum</h2>
      <details><summary>Apakah file saya diunggah?</summary><p>Tidak. Pemrosesan terjadi di browser Anda; MyFile tidak punya server. Satu-satunya koneksi keluar adalah ke Google (googleapis.com) untuk <b>membaca/mengunduh</b> folder Drive yang Anda tempel — file mengalir masuk ke browser Anda, bukan keluar. Anda bisa memverifikasinya di tab Network pada DevTools.</p></details>
      <details><summary>Apakah file asli saya berubah?</summary><p>Tidak, kecuali Anda sendiri memilih “Terapkan ke folder asli” di fitur Rapikan nama (khusus Chrome/Edge, dengan izin dan konfirmasi). Gabung, kompres, dan pisah selalu menghasilkan file baru.</p></details>
      <details><summary>Kenapa nomor yang hilang tidak dibuat?</summary><p>Sesuai skrip aslinya: nomor asli tidak pernah di-renumber. 018, 019, 021 tetap 018, 019, 021; nomor 020 dilaporkan hilang.</p></details>
      <details><summary>Bagaimana hasil kompres PDF?</summary><p>Ada dua mode. <b>Pertahankan teks</b> hanya merapikan struktur PDF — teks tetap bisa dicari, tetapi hasilnya sering hanya sedikit lebih kecil. <b>Kompres gambar</b> mengubah tiap halaman menjadi gambar JPEG — jauh lebih kecil untuk PDF hasil scan atau penuh foto, tetapi teks tidak lagi bisa diseleksi atau dicari. Hasil yang tidak lebih kecil dari aslinya tidak ditawarkan.</p></details>
      <details><summary>Bisakah mengimpor dari Google Drive lewat link?</summary><p>Bisa, bila pemilik situs sudah mengisi API key Google (lihat Pengaturan → Google Drive). Folder harus dibagikan “siapa saja yang memiliki link”; untuk folder pribadi, aktifkan Masuk dengan Google. Dokumen Google diekspor ke PDF. Google Form/Site tidak bisa diunduh.</p></details>
      <details><summary>Dropbox, OneDrive, MEGA, dll.?</summary><p>Belum bisa dibaca langsung dari browser (butuh kunci developer masing-masing dan tidak mengizinkan akses lintas situs). Unduh folder sebagai ZIP dari layanannya, lalu jatuhkan ke MyFile.</p></details>
      <details><summary>Seberapa bagus konversi ke Word/Excel/PowerPoint?</summary><p>Konversi memindahkan <b>isi</b>: teks, judul, tabel, dan gambar. Tata letak, font, warna, dan gaya dokumen asli tidak dipertahankan — itu batas mesin konversi yang berjalan murni di browser. PDF hasil scan menjadi gambar (OCR belum ada). Format lama .doc/.xls/.ppt tidak bisa dibaca atau dibuat; pakai .docx/.xlsx/.pptx atau .rtf. PDF → PowerPoint menghasilkan satu slide gambar per halaman.</p></details>
      <details><summary>Fitur apa yang tidak ada?</summary><p>OCR, konversi yang meniru tata letak Office dengan presisi, kunci/buka kata sandi PDF, dan redaksi permanen. Semuanya butuh server atau mesin khusus untuk hasil yang benar, jadi sengaja tidak dipalsukan.</p></details>
      <details><summary>Apa itu Fitur Spesial yang terkunci?</summary><p>Rapikan nama + cek nomor dipisah sebagai fitur spesial dan dikunci untuk saat ini. Gembok ini hanya pagar tampilan di situs statis (kunci disimpan sebagai hash, bukan teks polos), bukan perlindungan data.</p></details>
      <details><summary>PDF berkata sandi atau rusak?</summary><p>PDF yang dilindungi kata sandi tidak diproses; buka proteksinya dulu. File rusak dilaporkan dengan nama filenya dan tidak menghentikan file lain.</p></details>
      <details><summary>Batas ukuran file?</summary><p>Proses berjalan di memori browser. PDF ratusan MB atau puluhan file besar sekaligus bisa lambat atau gagal di perangkat dengan RAM kecil; Anda akan diberi peringatan untuk ukuran yang besar.</p></details>
      <details><summary>Browser apa yang didukung?</summary><p>Chrome, Edge, Firefox, dan Safari versi terbaru untuk semua fitur proses. Menulis langsung ke folder asli dan “Simpan ke folder” hanya tersedia di Chrome/Edge; browser lain memakai unduhan atau ZIP.</p></details>
    </section>`);
}
