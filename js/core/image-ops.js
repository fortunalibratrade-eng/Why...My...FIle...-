/** Operasi gambar di browser (canvas). Tidak ada unggahan. */
const MAKS_PIKSEL = 40_000_000;

export class ImageError extends Error {}

/** Decode gambar dengan orientasi EXIF diterapkan. */
export async function bacaGambar(file) {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new ImageError(`"${file.name}" bukan gambar yang bisa dibaca browser ini (mis. HEIC/RAW).`);
  }
}

const toBlob = (canvas, type, q) =>
  new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new ImageError('Format ini tidak didukung browser Anda.'))), type, q));

export const FORMAT = { jpg: ['image/jpeg', '.jpg'], png: ['image/png', '.png'], webp: ['image/webp', '.webp'] };

/**
 * Konversi/ubah ukuran/putar. maxSisi=0 → ukuran asli. rotasi: 0|90|180|270.
 * Hasil JPEG diberi latar putih (transparansi hilang).
 */
export async function prosesGambar(file, { format = 'jpg', quality = 0.85, maxSisi = 0, rotasi = 0 } = {}) {
  const bmp = await bacaGambar(file);
  try {
    let w = bmp.width, h = bmp.height;
    if (w * h > MAKS_PIKSEL) throw new ImageError(`"${file.name}" terlalu besar (${w}×${h}).`);
    let s = maxSisi && Math.max(w, h) > maxSisi ? maxSisi / Math.max(w, h) : 1;
    const tw = Math.max(1, Math.round(w * s)), th = Math.max(1, Math.round(h * s));
    const swap = rotasi === 90 || rotasi === 270;
    const c = document.createElement('canvas');
    c.width = swap ? th : tw; c.height = swap ? tw : th;
    const ctx = c.getContext('2d', { alpha: format !== 'jpg' });
    if (format === 'jpg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); }
    ctx.translate(c.width / 2, c.height / 2);
    ctx.rotate((rotasi * Math.PI) / 180);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bmp, -tw / 2, -th / 2, tw, th);
    const blob = await toBlob(c, FORMAT[format][0], quality);
    if (format === 'webp' && blob.type !== 'image/webp') throw new ImageError('Browser Anda tidak bisa membuat WebP.');
    c.width = c.height = 0;
    return { blob, width: swap ? th : tw, height: swap ? tw : th };
  } finally { bmp.close?.(); }
}

/** Untuk Gambar→PDF: selalu dirender ulang ke JPEG (orientasi EXIF benar, latar putih). */
export async function untukPdf(file, { quality = 0.9 } = {}) {
  const r = await prosesGambar(file, { format: 'jpg', quality });
  return { ...r, type: 'jpg' };
}
