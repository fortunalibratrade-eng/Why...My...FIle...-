/**
 * Kunci Google untuk impor Drive. Prioritas: yang disimpan pengguna di Pengaturan,
 * lalu nilai bawaan di js/config.js (diisi pemilik situs). Disimpan terpisah dari
 * pengaturan lain supaya "Atur ulang pengaturan" tidak menghapusnya.
 */
import { CONFIG } from '../config.js';

const KEY = 'myfile.google';

function read() {
  try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; }
}

export function getGoogleConfig() {
  const u = read();
  return {
    apiKey: (u.apiKey || CONFIG.googleApiKey || '').trim(),
    clientId: (u.clientId || CONFIG.googleClientId || '').trim(),
    fromSite: !u.apiKey && !!CONFIG.googleApiKey,
  };
}

export const getUserGoogle = () => ({ apiKey: read().apiKey || '', clientId: read().clientId || '' });

export function setGoogleConfig({ apiKey = '', clientId = '' }) {
  try { localStorage.setItem(KEY, JSON.stringify({ apiKey: apiKey.trim(), clientId: clientId.trim() })); } catch { /* diblokir */ }
}

export function clearGoogleConfig() {
  try { localStorage.removeItem(KEY); } catch { /* abaikan */ }
}
