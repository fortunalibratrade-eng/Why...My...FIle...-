# MyFile — File Atelier

Toolbox PDF yang berjalan **sepenuhnya di browser**. Statis (HTML + CSS + JavaScript ES modules), tanpa build step, tanpa server, tanpa akun — siap di-host di **GitHub Pages**.

## Tampilan (v1.8)

- **Logo** dari lembar desain pemilik (dokumen + M + F), palet Obsidian `#0D0C0A` · Champagne `#D1B46A` · Alabaster `#F2EFE9`; ikon di `assets/favicon.svg`.
- **Video pembuka AL-HAZA (v1.9, setelah loading 100%):** memutar video Anda dari `assets/video/` — dipilih otomatis menurut bentuk layar: **`16-9_al-haza.mp4`** (1280×720, laptop/desktop/TV/tablet datar) dan **`9-16_al-haza.mp4`** (720×1280, HP & tablet tegak; dibuat dari video 16:9 dengan logo dikomposisi ulang di tengah dan latar dari tepi video yang dihaluskan agar menyatu; ±0,8 MB). Layar lain memakai `object-fit: cover` (aman untuk 20:9, 4:3, HP lanskap); layar super lebar >2,2:1 memakai `contain`. Nama lain yang dikenali: `16x9`/`169`/`16:9` dan `9x16`/`916`/`9:16` (hindari ":" — dilarang di Windows). **Video diunduh penuh ke memori selama loading** (progresnya ikut menggerakkan bilah: 70% langkah aplikasi + 30% unduhan video; dekoder dipanaskan) sehingga saat diputar tidak ada buffering/lag, juga di HP yang mengabaikan `preload`. Setelah loading 100% muncul tombol **Masuk** — satu ketukan ini wajib dari browser agar video bisa **layar penuh** (Fullscreen API) dan **bersuara**. Video lalu diputar bersuara sampai habis: **tidak ada tombol lewati, tombol suara, atau pintasan keyboard**, dan tidak bisa dijeda (jeda otomatis dilanjutkan). Pembukaan sinematik (garis cahaya → tirai terbelah, gelombang kejut emas, fokus dari blur); penutup: iris menutup menjadi titik cahaya yang meledak lembut ke aplikasi, lalu keluar dari layar penuh. Intro diputar tiap membuka MyFile; satu-satunya pengecualian: bila berkas video tidak ada / gagal dimuat, intro dilewati agar aplikasi tidak macet (jaring pengaman juga mengakhiri video yang macet). iPhone tidak mengizinkan layar penuh untuk elemen biasa: di sana video tetap menutupi seluruh layar.
- **Loading (halus, ringan di HP):** cincin progres + aurora, debu emas, kisi, cincin orbit, teks berkilau, penanda langkah; progres *nyata* (langkah aplikasi + unduhan video). Di HP/layar sentuh efek berat (blur, kisi, lapisan debu kedua) dimatikan, dan semua animasi di bawah video dihentikan saat video diputar.
- **Suara (`js/core/sfx.js`, WebAudio, tanpa berkas, tanpa dengung):** (1) *Suara klik* — hanya saat tombol/kontrol benar-benar diklik (menggulir tidak berbunyi); pilihan di Pengaturan → Penampilan: Lembut, Kaca, Kayu, Mekanik, Senyap (memilih langsung memutar contoh). (2) *Suara khusus (mewah)* — kilau udara saat pratinjau mulai dibuat, denting kaca saat pratinjau siap, arpeggio Cmaj9 + pad + reverb saat hasil konversi selesai, dua nada lembut saat galat; bisa dimatikan. Uji: `tests/e2e-sound.cjs`.
- **Responsif untuk semua perangkat (v1.10):** diaudit otomatis di 16 ukuran (320 px s.d. 2560 px, HP tegak/lanskap, tablet, laptop, ultrawide) × 30 halaman: tanpa geser samping, tanpa elemen terpotong, menu selalu muat di layar. Di layar sentuh/≤820 px: target ketuk ≥40 px, kotak centang 24 px, input 16 px (iOS tidak memperbesar saat fokus), toggle lebih besar. Tabel My Files menjadi kartu bertumpuk di ≤560 px; filter bisa digeser; nama file tidak patah huruf; teks terkecil dinaikkan. Dukungan area aman (notch) lewat `viewport-fit=cover` + `env(safe-area-inset-*)`, tinggi memakai `dvh`, penyesuaian HP lanskap (tinggi <480 px), layar ≤360 px, dan lebar konten bertambah di layar ≥1700/2400 px. Uji: `tests/e2e-responsive.cjs`. Catatan: diuji dengan emulasi Chromium, bukan perangkat fisik.
- **Transisi tema gelembung (v1.11):** saat ganti Gelap↔Terang, gelembung berwarna tema tujuan muncul dari tombol, menyebar lalu pecah (ada ring + percikan + bunyi *pop*), dan seluruh warna berubah perlahan. Dilewati otomatis bila Animasi = Mati / hemat daya / *reduced motion*. **Warna kustom:** aksen bisa warna apa saja (Pengaturan → Aksen → Kustom; kecerahan disesuaikan otomatis agar teks tetap terbaca) plus *tint* warna latar 0–45%. **Volume klik** punya slider sendiri (5–100%). Uji: `tests/e2e-theme.cjs`. Catatan: efek gelembung dicek lewat tangkapan layar, bunyi belum pernah didengar langsung.
- **Tema Glassmorphism 2.0 (v1.12):** Pengaturan → Penampilan → *Gaya tema* → **Glass 2.0**. Kaca buram berlapis (blur + saturasi), tepi bercahaya & refraksi pelangi halus, kilau spekular yang mengikuti penunjuk, tombol pil glossy, input/toggle/tab kaca, bilah atas mengambang, gerak latar yang pelan. **Foto latar terpisah untuk tema gelap dan terang**: 6 foto bawaan masing-masing (assets/bg), mode *Acak* (ganti tiap sesi + tombol Acak ulang), *Foto saya* (unggah gambar sendiri; dikecilkan lalu disimpan hanya di IndexedDB perangkat), atau tanpa foto (mesh gradien kaca). Slider kekuatan blur 4–48 px. Otomatis lebih opak saat mode hemat daya, *reduced transparency*, atau peramban tanpa `backdrop-filter`. Foto bawaan dibuat prosedural (bukan foto kamera asli). Uji: `tests/e2e-glass.cjs`; `e2e-responsive` kini memakai Glass (jalankan `CLASSIC=1` untuk Klasik).
- **Kualitas tampilan & Pengaturan baru (v1.13):** Pengaturan → *Kualitas & resolusi*: **Otomatis** (bawaan), Rendah, Sedang, Tinggi, Ultra. Otomatis menebak dari perangkat (inti CPU, RAM, layar sentuh, hemat data, preferensi gerak/transparansi) lalu menurunkan satu tingkat sendiri bila kelancaran layar terukur <40 fps (hasil diingat; pengukuran dilewati di otomatisasi uji). Efeknya: Rendah = tanpa blur/animasi + foto 960 px; Sedang = blur ±55%, tanpa gerak latar, foto 1440; Tinggi = efek penuh, foto 1920; Ultra = blur 125%, kaca lebih jenuh, berkas cahaya menyapu latar, foto 2560 + gelembung tema lebih banyak. Tata letak Pengaturan dirombak: kartu bergrup (Tema, Kualitas, Foto latar, Warna, Bentuk, Gerak, Suara, Umum…), chip navigasi cepat yang menempel, ringkasan status di atas. Foto latar kini punya 4 ukuran (`d1-s/-m/.jpg/-x`). Uji: `e2e-glass.cjs` (30 cek).
- **Menu Liquid Glass (v1.13.1):** menu yang keluar saat logo diklik kini berupa lempeng kaca tebal: bibir tepi bercahaya, refraksi pelangi di sisi kanan/bawah, kolom navigasi sebagai ubin kaca bersarang, ikon bola kaca, item aktif berupa kapsul gelap berkilau (tema gelap: kapsul putih beku), kartu pembuat berwarna pelangi dengan tombol WhatsApp kapsul gelap. Berlaku di gaya Klasik & Glass 2.0 (`assets/css/liquid.css`); otomatis opak di kualitas Rendah / mode hemat / transparansi dikurangi.
- **Tata letak rapi & gerak halus (v1.14):** `assets/css/layout.css`. Hero lebih ringkas; Beranda & Impor memakai dua kolom berdampingan di layar lebar; grid kartu seragam tanpa kartu yatim (Beranda 8 fitur populer, 4 kolom); halaman Semua Fitur kini 2–3 kolom kelompok dengan kartu ringkas satu baris; halaman fitur dibatasi 960 px agar nyaman dibaca; ritme jarak seragam. Gerak: satu keluarga easing (expo-out), animasi hanya transform/opacity, masuk halaman & kartu bertahap (stagger), menu logo buka/tutup lebih panjang & lembut, dialog/toast/toggle (pegas halus), dan semua dimatikan otomatis di mode hemat / Gerak Mati / reduced-motion.
- **Penyempurnaan konversi (v1.15):** (1) Word→PowerPoint memecah paragraf panjang & slide penuh (≤~800 karakter/slide, “(lanjutan)”), juga untuk PPTX/ODP. (2) PDF→Excel menebak kolom dari posisi x teks, angka (`1.234,50`, `Rp 15.000`, `(15)`) jadi angka sungguhan, nol di depan (`007`) tetap teks; “1.500” dibaca 1500 (kebiasaan Indonesia). (3) Markdown (.md) kini di-parse: judul, daftar bertingkat/bernomor, tabel pipa, blok kode (Courier), tebal/miring/kode/tautan dibersihkan; .md→Excel mengambil tabelnya. (4) HTML `<ol>` bernomor, `<ul>` bertingkat. (5) Teks non-Latin di PDF: diakritik (İ Ș Ł Việt…), Sirilik & Yunani dialihkan ke huruf Latin terdekat; CJK/Arab tetap “?” (font Unicode butuh fontkit yang tak ada di vendor). (6) PPTX→Word/PDF/PPT membawa gambar slide (PNG/JPEG). (7) Tabel kecil di PDF memakai font lebih besar & lebar halaman. (8) ODT→PDF font 12 pt + catatan bahwa tata letak disederhanakan. (10) File teks kosong→PDF kini ditolak dengan pesan jelas. (12) `manifest.webmanifest`, ikon 192/512, `theme-color`, Open Graph (gambar OG relatif; kartu pratinjau sosial butuh URL absolut saat deploy). Uji baru: `tests/convert-pure.test.js`.
- **Alur kerja berantai baru (v1.16):** alur mulai **kosong**; tombol **＋** membuka daftar langkah (Cek file, Rapikan nama, Ubah ke PDF, Gabung, Kompres, Nomor halaman, Watermark, Putar, Bersihkan metadata) dan pengguna menambah bebas, dalam urutan apa pun; klik kotak untuk mengatur/geser/hapus; kotak SELESAI otomatis di ujung. Saat dijalankan tiap kotak terisi **seperti air** (gelombang) hingga 100% lalu hijau, **panah tergambar** ke kotak berikutnya; bila ada masalah (file rusak dilewati, nomor hilang/ganda, kompres tak lebih kecil, karakter diganti) kotak **kuning** sebentar lalu **hijau** lagi saat selesai; gagal = merah. Setiap langkah menampilkan info proses (teks status langsung + keterangan di bawah kotak). Langkah baru **Cek file** (kosong/rusak/terkunci/jenis tak didukung → dilewati & dilaporkan). Animasi mati otomatis di mode Gerak Mati / reduced-motion. Uji: `tests/e2e-flow.cjs` (18 cek).
- **Liquid fill & pratinjau sinkron (v1.17):** air di tiap kotak kini realistis (3 lapis gelombang SVG berbeda kecepatan/arah, gradasi kedalaman, gelembung naik, kilau kaca, warna hijau/kuning/merah berubah halus; dimatikan di mode hemat/Gerak Mati). Pratinjau bawaan diganti **Pratinjau langkah** yang mengikuti proses: Cek file & Rapikan nama menampilkan **laporan** per file (✓/⚠/✕, nama lama→baru, nomor hilang/ganda); langkah lain (Ubah ke PDF, Gabung, Kompres, dll.) menampilkan **Sebelum/Sesudah** langsung per file; selama/sesudah jalan klik kotak mana pun untuk melihat hasil langkah itu, “Edit alur” untuk mengubah lagi. Uji: `e2e-flow.cjs` (24 cek).
- **Tata letak lebar kiri–kanan & kaca lebih nyata (v1.18):** `assets/css/wide.css`. Kontainer melebar (1240 → 1500 → 1760 px menurut layar); hero teks kiri + ilustrasi kaca melayang di kanan (disisipkan router, mati di mode hemat/gerak mati); halaman fitur ≥1040 px berpola **kiri = pilih file (menempel saat scroll) | kanan = pengaturan & jalankan**, hasil selebar penuh (alur berantai tetap lebar penuh); Tentang & Bantuan sisi-ke-sisi; Pengaturan 2–3 kolom. Di bawah 1040 px semuanya kembali satu kolom; tombol ≥44 px di ponsel. Kaca: bibir atas terang, ketebalan (bayangan dalam bawah), kaustik emas di bawah panel, kolom input cekung, dan **refraksi lensa SVG** pada bilah atas (Chromium, kualitas Tinggi/Ultra). Router memberi `data-route` pada tiap halaman.
- **Alur berantai lebih mulus + nama hasil (v1.19):** level air kini digerakkan lewat `transform` (compositor) dan **merayap otomatis** menuju ~92% selama langkah berat (gabung/kompres/convert), sehingga tidak macet di satu angka lalu melompat 100%; kemajuan nyata hanya menaikkan level (tak pernah menurun); tiap langkah menunggu air benar-benar terisi sebelum panah muncul. Pratinjau langsung dibatasi (≥1,6 dtk antar render, berkas >3 MB atau non-PDF ditampilkan ringan saat proses, versi penuh setelah langkah selesai) supaya halaman tidak nge-freeze; ada jeda yield di antara berkas. **Kotak SELESAI bisa diklik**: nama hasil *Otomatis* (nama dari alur; `_hasil` bila sama dengan asli) atau *Nama sendiri* (nama dasar, awalan, akhiran, tanggal; banyak file diberi nomor `_1,_2`) dengan contoh langsung. `THROTTLE=4 node tests/e2e-flow.cjs` menguji CPU lambat (27 cek).
- **Video intro diganti nama sama (v1.19.1):** unduhan video memakai `cache: 'no-cache'` (sebelumnya `force-cache` → browser bisa memutar salinan lama/rusak yang tersimpan); jenis berkas dideteksi dari header (mp4/webm), bukan dipaksa mp4; dekoder yang tak kunjung siap tidak lagi menggantung (12 dtk lalu coba nama berikutnya); penyebab gagal dicatat di Console dan `window.__vidErr` (mis. codec H.265 tidak didukung). Panduan ffmpeg H.264+AAC ada di `assets/video/README.txt`.
- **Intro AL-HAZA baru (v1.22):** video lama diganti animasi buatan sendiri (WebGL + suara sintetis Web Audio, `assets/intro/alhaza.js`, tanpa berkas video). Urutan: loading (shader, font, skor suara disiapkan; progres nyata) → tombol Masuk → layar penuh + suara → ±14 dtk → penutup halus → aplikasi. Tanpa tombol lewati/jeda. Bila WebGL tidak tersedia, intro dilewati otomatis. Folder `assets/video` dihapus.
- **Tata letak 5 area sesuai sketsa (v1.23):** semua halaman fitur (Alur berantai, Gabung, Pisah, Kompres, Ubah format, dll.) kini memakai grid yang sama: A Penjelasan | B Pilih file → C Susun/Pengaturan & jalankan | D Hasil / Pratinjau (Sebelum/Sesudah) → E Hasil akhir selebar penuh. Di bawah 1040 px semuanya menumpuk A→E. Kelas `pl-a`…`pl-e` di `assets/css/wide.css`; `kit.js` mendukung `sideHtml` untuk panel D khusus.
- **Alur berantai hemat memori (v1.24):** sebelumnya semua file dimuat ke RAM sekaligus (192 file/1 GB → memori 92%). Kini tiap dokumen hanya rujukan ke file; byte dibaca satu-satu lalu dilepas; pratinjau besar (>3 MB) hanya teks; penjaga memori (`performance.memory`, Chrome) menghentikan proses dengan pesan jelas sebelum tab crash. **Urutan cerdas:** bila ada Kompres setelah Gabung dan file besar (≥100 MB atau ≥40 file), Kompres otomatis dipindah sebelum Gabung (isi hasil sama). Panel menampilkan beban memori (Ringan/Sedang/Berat), saran + tombol Terapkan, dan opsi mematikan otomatis. Batas: Gabung tetap membangun satu dokumen besar di memori.
- **Alur berantai: lihat hasil tiap langkah + Buat baru (v1.25):** setelah selesai, klik kotak langkah mana pun (mis. Watermark) untuk melihat hasil dan pratinjau Sebelum/Sesudah langkah itu; untuk file besar dipilih file contoh yang kecil agar tetap bisa dirender. Tombol **＋ Buat baru** (di samping Batal) mengosongkan pilihan file & hasil lama tetapi mempertahankan susunan langkah dan pengaturannya — cukup pilih file lagi.
- **Ganti tema “tirai cahaya” (v1.20):** gelembung dihapus. Tema baru menyapu keluar dari tombol sebagai lingkaran yang membesar mulus (View Transitions API, digerakkan GPU, 1,25 dtk, kurva in-out), tepinya bercahaya lembut dan tema lama sedikit mengecil/meredup di belakangnya; transisi CSS lain dibekukan selama efek agar tidak patah. Browser tanpa View Transitions mendapat pudar halus + gelombang yang sama. Otomatis dilewati di mode hemat / Gerak Mati / reduced-motion. (Entri v1.11 di atas sudah digantikan.)
- **Alur berantai: kotak rapi, liquid glass, air agresif (v1.21):** semua kotak seragam (128×76 px, teks seimbang & tak terpotong, “WATERMARK”/“BERSIHKAN METADATA” muat; 100×68 di ponsel); kotak/＋/menu memakai kaca cair yang mengikuti tema (variabel `--gl-*`, aksen tema, terang/gelap, Klasik maupun Glass); warna air = hijau/kuning/merah dipadu aksen tema. Air lebih agresif tapi tetap mulus: 3 gelombang cepat dengan amplitudo berdenyut, 8 gelembung, naik dengan sedikit melampaui (spring), merayap ±16 dtk menuju 92%, kilatan saat selesai + tanda ✓. Teks berhalo agar terbaca di atas air maupun kaca terang.
- **Menu tersembunyi:** klik logo **MyFile** di kiri atas → panel turun dari logo (Esc / klik di luar / pilih item untuk menutup; navigasi panah & Tab terjebak di dalam panel; fokus kembali ke logo). Isinya navigasi + 22 fitur per kelompok.
- **Pengaturan → Penampilan:** tema (gelap/terang/sistem), 6 warna aksen, kepadatan, ukuran huruf, sudut, huruf judul, animasi (penuh/tenang/mati), latar. Tersimpan di browser dan dipasang sebelum halaman tergambar (tanpa kilatan).
- **Pratinjau sebelum eksekusi:** di setiap fitur ada panel *Sebelum | Sesudah* — operasi yang sama dijalankan pada file pertama (tanpa menyimpan apa pun) dan halaman hasilnya ditampilkan, dengan navigasi halaman. Otomatis untuk file kecil; file besar / proses berat memakai tombol *Perbarui pratinjau*.
- **Pembuat & kontak:** kartu "Zainal Parhan" di menu logo dan halaman Tentang, dengan tombol chat WhatsApp (`js/core/author.js`).
- Uji browser opsional: `node tests/e2e-ui.cjs`, `tests/e2e-preview.cjs`, `tests/e2e-intro.cjs`, `tests/e2e-docx.cjs`, `tests/e2e-convert.cjs` (mengukur kemiripan teks & jumlah halaman sebelum/sesudah konversi) (butuh Playwright dan server statis di port 8765).

## Fitur

**Alur utama:** tempel link folder Google Drive → MyFile menampilkan semua isinya (struktur folder, jenis, ukuran) → *Unduh ZIP* (struktur folder dipertahankan), *Ambil ke My Files*, atau langsung pakai fitur.

**22 fitur** dalam 10 kelompok (semua lokal di browser):

| Kelompok | Fitur |
|---|---|
| Convert ke PDF | Semua file → PDF (gambar, teks, CSV, JSON, HTML, docx/xlsx/pptx, odt/ods/odp), Gambar → PDF |
| Convert ke Word | Semua file (PDF, gambar, teks, tabel, Excel, PowerPoint, ODF) → .docx / .odt / .rtf |
| Convert ke Excel / Spreadsheet | CSV, JSON, HTML/Word (tabel), PDF, ODS/XLSX → .xlsx / .ods / .csv |
| Convert ke PowerPoint | PDF, gambar, teks, Word, Excel, CSV → .pptx / .odp |
| Dari PDF | PDF → gambar (JPG/PNG), PDF → teks |
| Atur PDF | Gabungkan, Pisahkan, Hapus halaman, Organisir halaman (miniatur) |
| Optimalkan | Kompres, Perbaiki |
| Edit PDF | Putar, Nomor halaman, Watermark, Potong, Tanda tangan & stempel, Metadata |
| Gambar | Alat gambar (format, ukuran, kualitas, putar) |
| **Fitur Spesial 🔒** | **Alur kerja berantai** (susun beberapa langkah lalu jalankan sekaligus: rapikan nama → ke PDF → gabung → kompres → nomor halaman → watermark → putar → bersihkan metadata) dan Rapikan nama + cek nomor (port `rapikan_pdf.py`) — terkunci; kunci diatur di `js/core/lock.js` (hash SHA-256). Ini pagar tampilan pada situs statis, **bukan** keamanan data. |

**Word → PDF (v1.6):** file `.docx` kini dikonversi dengan mesin tata letak sendiri (`js/core/docx-pdf.js`) yang membaca gaya, penomoran, tabel, gambar, margin, header/footer & nomor halaman. Pada contoh nyata (proposal 19 halaman, Times New Roman, spasi 1,5, rata kiri-kanan, logo) hasilnya 19 halaman dengan posisi baris sangat dekat dengan render LibreOffice. Batas jujur: hanya font standar PDF (Times/Helvetica/Courier; font lain dipetakan ke yang terdekat sehingga pemenggalan baris bisa sedikit berbeda), tanpa aksara non-Latin, kotak teks/bentuk/rumus/catatan kaki tidak digambar. Bila `.docx` gagal dibaca, otomatis jatuh ke mode isi-saja dengan catatan. **Pratinjau** kini menampilkan halaman asli Word di sisi "Sebelum" (dan Excel/PowerPoint/teks sebagai tampilan isi).

**PDF → Word, tata letak persis (v1.7):** `js/core/pdf-docx.js`. Tiap halaman PDF menjadi satu halaman Word seukuran aslinya; teks menjadi bingkai per baris di posisi mutlak (font, ukuran, tebal/miring, warna), sedangkan gambar, garis, kotak, dan warna latar digabung menjadi satu gambar latar per halaman (dirender tanpa teks). Pada uji PDF 19 halaman (cover + logo + teks justify) hasilnya 19 halaman dengan teks 100% sama dan posisi nyaris identik di render LibreOffice. Pilihan lain: *Teks mengalir* (mudah diedit, tata letak sederhana). Batas jujur: teks diedit per baris (bukan paragraf yang mengalir), font dipetakan ke Times/Arial/Courier atau nama font yang dikenali (jika font tidak terpasang di komputer pembuka, tampilan bisa bergeser), teks diputar tidak didukung, PDF scan menjadi gambar (tanpa OCR), dan belum diuji di Microsoft Word sungguhan.

**PowerPoint → PDF (v1.7):** `js/core/pptx-pdf.js` — satu halaman per slide, posisi bentuk/teks, ukuran & warna huruf, poin, gambar, tabel, dan warna latar. Tanpa gradien, bayangan, grafik, SmartArt, dan animasi. **Excel/CSV → PDF:** tabel dengan garis, judul kolom berwarna, angka rata kanan, kolom disesuaikan isi, halaman landscape bila kolom banyak; rumus sederhana tanpa nilai tersimpan dihitung (+ − × ÷, SUM, AVERAGE, MIN, MAX, COUNT).

**Jujur soal konversi Office lainnya:** ODT/ODS/ODP → PDF, dan semua konversi *ke* Word/Excel/PowerPoint dari format Office lain, dibuat ulang dari *isi* (teks, judul, tabel, gambar); tata letak, font, dan gaya asli tidak ikut. Format lama .doc/.xls/.ppt tidak didukung (pakai .docx/.xlsx/.pptx/.rtf). PDF → PowerPoint = satu slide gambar per halaman. Hasil diuji terbuka di LibreOffice, python-docx, openpyxl, dan python-pptx; belum diuji di Microsoft Office sungguhan.

## Mengaktifkan impor Google Drive (wajib sekali, oleh pemilik situs)

Google tidak mengizinkan akses Drive tanpa kunci developer. Gratis, ±5 menit:

1. console.cloud.google.com → buat Project → **Library → Google Drive API → Enable**.
2. **Credentials → API key**. Batasi: *Websites* = `https://USERNAME.github.io/*` dan `http://localhost:*/*`; *API restrictions* = hanya Drive API.
3. Tempel di `js/config.js` (`googleApiKey`) agar semua pengunjung bisa memakai, atau minta tiap pengguna mengisinya di **Pengaturan → Google Drive**. Kunci di situs statis selalu publik — pembatasan referrer + API itulah pengamannya.
4. Folder pribadi (opsional): OAuth consent screen (External, Testing, tambahkan test user) + OAuth client ID *Web application* dengan Authorized JavaScript origins = alamat situs; isi `googleClientId`.

Yang bisa dibaca: folder/file "siapa saja yang memiliki link" (API key) atau milik akun yang masuk (OAuth). Docs/Slides/Sheets/Drawings diekspor ke PDF (±10 MB); Form/Site/Maps dilewati dengan alasan. **Catatan:** alur Drive diuji dengan Google tiruan (unit + browser); belum diuji terhadap Google sungguhan karena butuh kunci Anda.

Dropbox/OneDrive/MEGA dll. belum bisa dibaca langsung (butuh kunci developer & CORS masing-masing) — aplikasi memberi panduan unduh ZIP lalu jatuhkan ke MyFile.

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
js/components/             menu (dropdown dari logo), logo, dropzone, selector, results, toast, dialog
js/views/ , js/tools/      halaman & alat (dimuat malas lewat import())
tests/                     node --test
```

## Privasi (dapat diverifikasi)

CSP di `index.html` hanya mengizinkan koneksi ke situs sendiri **dan** `googleapis.com` / `accounts.google.com` (untuk membaca Drive dan Masuk dengan Google). File mengalir *dari* Google *ke* browser Anda; tidak ada server MyFile dan tidak ada unggahan. Semua pustaka dibundel (tanpa CDN). Skrip Google baru dimuat saat tombol masuk ditekan. Kunci yang Anda isi hanya di localStorage browser ini.

## Keterbatasan (jujur)

- **Tidak ada di browser murni** (sengaja tidak dipalsukan): OCR, konversi Office→Word/Excel/PPT yang meniru tata letak, kunci/buka kata sandi PDF, redaksi permanen.
- Watermark/nomor halaman: hanya huruf Latin (font standar PDF).
- Tanda tangan di sini = menempel gambar, bukan tanda tangan digital bersertifikat.
- ZIP disusun di RAM: folder >±500 MB berisiko gagal di perangkat kecil (ada peringatan).
- **Kompres mode gambar** mengubah halaman menjadi gambar: teks tidak bisa dicari/diseleksi. Mode *Pertahankan teks* aman tetapi sering hanya sedikit lebih kecil. Tidak ada Ghostscript di browser.
- **Rename langsung ke folder asli & "Simpan ke folder"** hanya di Chrome/Edge (File System Access API). Firefox/Safari memakai unduh/ZIP.
- Pemrosesan di RAM browser di thread utama: PDF ratusan MB atau puluhan file besar sekaligus bisa lambat/gagal di perangkat RAM kecil (ada peringatan & tombol Batal).
- PDF berkata sandi tidak diproses.
- Font: Playfair Display & Inter **tidak dibundel** (tidak bisa diunduh saat build). Aplikasi memakai cadangan serif/sans sistem. Untuk tampilan persis desain awal, taruh berkas font di `assets/fonts/` dan tambahkan `@font-face` di `style.css`; jangan memakai Google Fonts bila ingin klaim "tanpa permintaan eksternal" tetap benar.

## Lisensi pustaka pihak ketiga

pdf-lib (MIT), PDF.js (Apache-2.0), JSZip (MIT), JetBrains Mono (OFL) — lihat `assets/vendor/LICENSES.txt`.

**Catatan v1.7.1 (PDF → Word):** pesan galat kini menyertakan alasan teknis singkat; bila satu halaman PDF gagal dianalisis, halaman itu dimasukkan ke Word sebagai gambar (tata letak tetap sama, teks tidak bisa disunting) dan dicatat di hasil.
