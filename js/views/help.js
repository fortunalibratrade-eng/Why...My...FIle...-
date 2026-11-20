import { html, setHtml } from '../core/utils.js';

export function mount(root) {
  setHtml(root, html`
    <section class="card hero">
      <div class="overline">Panduan</div>
      <h1>Cara <em>menggunakan</em> MyFile.</h1>
      <div class="rule"></div>
      <p>Empat langkah dari file di perangkat sampai hasil siap diunduh.</p>
    </section>
    <section class="card panel">
      <ol class="help-list">
        <li>Buka <b>Impor</b> dan tambahkan file, folder, atau ZIP ke <b>My Files</b>.</li>
        <li>Buka <b>Fitur</b> dan pilih operasi: rapikan nama, gabungkan, kompres, atau pisahkan.</li>
        <li>Pilih file, periksa pratinjau atau pengaturan, lalu jalankan.</li>
        <li>Unduh hasilnya (satuan atau ZIP), simpan ke folder (Chrome/Edge), atau tambahkan ke My Files.</li>
      </ol>
    </section>
    <section class="card panel faq" aria-label="Pertanyaan umum">
      <h2 class="panel-title" style="margin-bottom:6px">Pertanyaan umum</h2>
      <details><summary>Apakah file saya diunggah?</summary><p>Tidak. Semua pemrosesan terjadi di browser Anda dan halaman ini dikunci dengan Content-Security-Policy yang hanya mengizinkan koneksi ke situs ini sendiri. Anda bisa memverifikasinya di tab Network pada DevTools browser.</p></details>
      <details><summary>Apakah file asli saya berubah?</summary><p>Tidak, kecuali Anda sendiri memilih “Terapkan ke folder asli” di fitur Rapikan nama (khusus Chrome/Edge, dengan izin dan konfirmasi). Gabung, kompres, dan pisah selalu menghasilkan file baru.</p></details>
      <details><summary>Kenapa nomor yang hilang tidak dibuat?</summary><p>Sesuai skrip aslinya: nomor asli tidak pernah di-renumber. 018, 019, 021 tetap 018, 019, 021; nomor 020 dilaporkan hilang.</p></details>
      <details><summary>Bagaimana hasil kompres PDF?</summary><p>Ada dua mode. <b>Pertahankan teks</b> hanya merapikan struktur PDF — teks tetap bisa dicari, tetapi hasilnya sering hanya sedikit lebih kecil. <b>Kompres gambar</b> mengubah tiap halaman menjadi gambar JPEG — jauh lebih kecil untuk PDF hasil scan atau penuh foto, tetapi teks tidak lagi bisa diseleksi atau dicari. Hasil yang tidak lebih kecil dari aslinya tidak ditawarkan.</p></details>
      <details><summary>Bisakah mengimpor dari Google Drive?</summary><p>Belum langsung. Unduh folder dari Drive (klik kanan → Download) sebagai ZIP, lalu jatuhkan ZIP itu ke MyFile; isinya diekstrak di perangkat Anda.</p></details>
      <details><summary>PDF berkata sandi atau rusak?</summary><p>PDF yang dilindungi kata sandi tidak diproses; buka proteksinya dulu. File rusak dilaporkan dengan nama filenya dan tidak menghentikan file lain.</p></details>
      <details><summary>Batas ukuran file?</summary><p>Proses berjalan di memori browser. PDF ratusan MB atau puluhan file besar sekaligus bisa lambat atau gagal di perangkat dengan RAM kecil; Anda akan diberi peringatan untuk ukuran yang besar.</p></details>
      <details><summary>Browser apa yang didukung?</summary><p>Chrome, Edge, Firefox, dan Safari versi terbaru untuk semua fitur proses. Menulis langsung ke folder asli dan “Simpan ke folder” hanya tersedia di Chrome/Edge; browser lain memakai unduhan atau ZIP.</p></details>
    </section>`);
}
