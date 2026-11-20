# MyFile — File Atelier

Toolbox PDF yang berjalan **sepenuhnya di browser**. Statis (HTML + CSS + JavaScript ES modules), tanpa build step, tanpa server, tanpa akun — siap di-host di **GitHub Pages**.

## Fitur

| # | Fitur | Keterangan |
|---|---|---|
| 01 | Rapikan nama + cek nomor | Port dari `rapikan_pdf.py`: nomor asli jadi 3 digit (tidak di-renumber), spasi → `_`, petik dibuang; cek nomor hilang & ganda. Pratinjau (dry-run) dulu; terapkan di My Files, ke folder asli (Chrome/Edge), atau unduh ZIP. |
| 02 | Gabungkan PDF | Rentang `001 – maks` otomatis, atau pilih manual + atur urutan. |
| 03 | Kompres PDF | Mode *Kompres gambar* (halaman → JPEG, 3 tingkat) atau *Pertahankan teks* (optimasi struktur). Hasil yang tidak lebih kecil dari aslinya tidak ditawarkan. |
| 04 | Pisahkan PDF | Satu file per halaman (ZIP/folder `nama_pages`) atau ekstrak rentang `1-3, 5, 8-`. |
| — | My Files, Impor, Riwayat, Pengaturan | Impor file/folder/ZIP (drag & drop), simpan opsional di IndexedDB, tema gelap/terang/sistem, mode hemat efek. |

## Deploy ke GitHub Pages

1. Buat repository, lalu unggah **seluruh isi folder ini** (termasuk `assets/vendor`, dan berkas `.nojekyll`).
2. **Settings → Pages → Build and deployment → Source: Deploy from a branch** → branch `main`, folder `/ (root)` → Save.
3. Buka `https://<username>.github.io/<repo>/`.

Tidak ada langkah build. Semua path relatif, jadi berjalan di subpath repo. Routing memakai hash (`#/tools/merge`) sehingga tidak butuh rewrite server.

## Jalankan lokal

```bash
python3 -m http.server 8080      # lalu buka http://localhost:8080
npm test                          # uji unit logika nama & operasi PDF (Node 20+)
```
> Buka lewat `http://`, bukan `file://` — ES modules tidak berjalan dari `file://`.

## Struktur

```
index.html                 kerangka + Content-Security-Policy
assets/css/style.css       token desain (noir + champagne), komponen
assets/vendor/             pdf-lib, JSZip, PDF.js (+wasm, font, cmaps), lisensi
js/main.js                 bootstrap
js/core/                   router, settings, workspace, import, history, storage
  filename.js              logika nama/nomor (port Python, murni, teruji)
  pdf-ops.js               gabung/pisah/ekstrak/kompres-struktur (pdf-lib, murni)
  pdf-render.js            render halaman → JPEG (PDF.js, dimuat malas)
  fs-rename.js             rename ke folder asli (tulis → verifikasi → hapus lama)
js/components/             sidebar, dropzone, selector, results, toast, dialog
js/views/ , js/tools/      halaman & alat (dimuat malas lewat import())
tests/                     node --test
```

## Privasi (dapat diverifikasi)

`index.html` memasang CSP dengan `connect-src 'self' blob:` — browser memblokir koneksi ke host lain, jadi file tidak bisa terkirim ke mana pun. Semua pustaka dibundel (tanpa CDN). Riwayat hanya menyimpan metadata (waktu, jenis, jumlah).

> Jika kelak menambah integrasi (mis. Google Drive), **perlebar CSP seperlunya** dan perbarui pernyataan privasi di Bantuan/Tentang.

## Keterbatasan (jujur)

- **Google Drive langsung belum ada.** Tempel-URL-folder tidak mungkin dari browser murni (CORS). Jalur yang bekerja: Drive → klik kanan folder → *Download* (ZIP) → jatuhkan ZIP ke MyFile (diekstrak lokal). Integrasi Google Picker + OAuth adalah tahap berikutnya.
- **Kompres mode gambar** mengubah halaman menjadi gambar: teks tidak bisa dicari/diseleksi. Mode *Pertahankan teks* aman tetapi sering hanya sedikit lebih kecil. Tidak ada Ghostscript di browser.
- **Rename langsung ke folder asli & "Simpan ke folder"** hanya di Chrome/Edge (File System Access API). Firefox/Safari memakai unduh/ZIP.
- Pemrosesan di RAM browser di thread utama: PDF ratusan MB atau puluhan file besar sekaligus bisa lambat/gagal di perangkat RAM kecil (ada peringatan & tombol Batal).
- PDF berkata sandi tidak diproses.
- Font: Playfair Display & Inter **tidak dibundel** (tidak bisa diunduh saat build). Aplikasi memakai cadangan serif/sans sistem. Untuk tampilan persis desain awal, taruh berkas font di `assets/fonts/` dan tambahkan `@font-face` di `style.css`; jangan memakai Google Fonts bila ingin klaim "tanpa permintaan eksternal" tetap benar.

## Lisensi pustaka pihak ketiga

pdf-lib (MIT), PDF.js (Apache-2.0), JSZip (MIT), JetBrains Mono (OFL) — lihat `assets/vendor/LICENSES.txt`.
