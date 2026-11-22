/**
 * Konfigurasi situs (opsional). Isi sekali oleh pemilik situs agar semua pengunjung
 * bisa memakai impor Google Drive tanpa memasukkan kunci sendiri.
 *
 *  googleApiKey  : API key Google Cloud (Drive API aktif). WAJIB dibatasi ke "HTTP referrers"
 *                  alamat situs Anda dan ke Google Drive API saja — kunci ini terlihat publik.
 *                  Cukup untuk folder/file berbagi "siapa saja yang memiliki link".
 *  googleClientId: OAuth Client ID (Web application). Hanya perlu bila ingin membuka folder
 *                  PRIBADI lewat "Masuk dengan Google". Kosongkan jika tidak dipakai.
 *
 * Langkah pembuatan ada di README.md ("Mengaktifkan impor Google Drive").
 */
export const CONFIG = {
  googleApiKey: '',
  googleClientId: '',
};
