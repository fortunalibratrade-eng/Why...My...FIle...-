import { PdfError } from '../core/pdf-ops.js';
import { normalisasiNama, namaUnik } from '../core/filename.js';
import { files } from '../core/workspace.js';
import { formatBytes } from '../core/utils.js';

export const BIG_FILE = 150 * 1024 * 1024;
export const BIG_TOTAL = 400 * 1024 * 1024;

/** Pesan Indonesia untuk error apa pun; error tak dikenal tidak membocorkan stack ke pengguna. */
export function errMsg(e) {
  if (e instanceof PdfError) return e.message;
  console.error(e);
  if (e?.name === 'RangeError' || /memory|allocation/i.test(e?.message || '')) return 'Memori browser tidak cukup. Coba file yang lebih sedikit atau lebih kecil.';
  const d = String(e?.message || e || '').replace(/\s+/g, ' ').slice(0, 110);
  return 'Terjadi kesalahan tak terduga' + (d ? ` (${d})` : '') + '. Coba lagi, atau gunakan file yang lebih kecil.';
}

/** Peringatan untuk ukuran besar (proses berjalan di RAM), atau null. */
export function sizeWarning(entries) {
  const total = entries.reduce((n, f) => n + f.size, 0);
  const big = entries.filter((f) => f.size > BIG_FILE);
  if (big.length) return `${big.length} file lebih dari ${formatBytes(BIG_FILE)} (mis. “${big[0].name}”). Prosesnya bisa lambat atau gagal di perangkat dengan RAM kecil.`;
  if (total > BIG_TOTAL) return `Total ${formatBytes(total)} cukup besar untuk diproses di browser. Jika gagal, proses lebih sedikit file sekaligus.`;
  return null;
}

/** Nama keluaran: dinormalisasi, berakhiran .pdf, unik terhadap My Files. */
export function namaKeluaran(input, fallback, extra = []) {
  let n = (input || '').trim() || fallback;
  if (!/\.pdf$/i.test(n)) n += '.pdf';
  n = normalisasiNama(n) || fallback;
  const dipakai = new Set([...files.map((f) => f.name), ...extra].map((x) => x.toLowerCase()));
  return namaUnik(n, dipakai);
}
