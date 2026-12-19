/**
 * Gembok untuk "Fitur Spesial". PENTING & JUJUR: situs ini statis (tanpa server), jadi gembok ini
 * hanya pagar tampilan. Kata sandi tidak disimpan polos (hanya hash SHA-256), tetapi siapa pun yang
 * paham developer tools tetap bisa melewatinya. Jangan dipakai untuk melindungi data rahasia.
 */
const HASH = 'ca0d17e169d8065950db7e9b106f60ae53ef5844450e2f35d6f2b333568edda5';
const KEY = 'myfile.unlock';
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

export const isUnlocked = () => { try { return sessionStorage.getItem(KEY) === HASH; } catch { return false; } };
export const lockAgain = () => { try { sessionStorage.removeItem(KEY); } catch { /* abaikan */ } };

export async function unlock(pass) {
  if (!globalThis.crypto?.subtle) throw new Error('Browser ini tidak mendukung verifikasi (butuh HTTPS atau localhost).');
  const h = hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('myfile:special:v1:' + String(pass).trim())));
  if (h !== HASH) return false;
  try { sessionStorage.setItem(KEY, HASH); } catch { /* tetap lanjut untuk sesi ini */ }
  return true;
}
