/** Informasi pembuat — satu tempat agar mudah diubah. */
export const AUTHOR = {
  name: 'Zainal Parhan',
  role: 'Pembuat MyFile',
  waNumber: '6287755046663',
  waDisplay: '0877-5504-6663',
};
export const waLink = (text = 'Halo Zainal, saya pengguna MyFile. ') => `https://wa.me/${AUTHOR.waNumber}?text=${encodeURIComponent(text)}`;
