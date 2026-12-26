Video pembuka AL-HAZA. MyFile memilih berkas otomatis menurut bentuk layar:

  16-9_al-haza.mp4  1280x720  — laptop, desktop, TV, tablet datar (lanskap)
  9-16_al-haza.mp4  720x1280  — HP & tablet tegak (potret)

Nama lain yang juga dikenali (urut): 16x9 / 169 / 16:9  dan  9x16 / 916 / 9:16.
(Hindari ":" di nama berkas — tidak boleh di Windows.)
Layar 4:3 atau lebar biasa → versi 16:9 dengan "cover"; layar >2.2:1 (ultrawide) → "contain".
Jika berkas tidak ada, intro dilewati otomatis. Saran: H.264 + AAC, di bawah ±10 MB.

Mengganti video dengan nama yang sama:
  - Browser kini selalu mengecek versi terbaru (tidak lagi memakai salinan lama). Di GitHub Pages perubahan
    bisa butuh ±1–10 menit; muat ulang dengan Ctrl+F5 (HP: hapus data situs).
  - Video baru yang tidak diputar hampir selalu karena CODEC. Browser umumnya hanya mau H.264 (video) + AAC (suara);
    video dari HP/kamera sering H.265/HEVC. Ubah dengan:
      ffmpeg -i asli.mp4 -c:v libx264 -profile:v high -pix_fmt yuv420p -crf 23 -c:a aac -b:a 128k -movflags +faststart 16-9_al-haza.mp4
  - Alasan kegagalan tercatat di Console browser (F12): "[MyFile] video … dilewati — …".
