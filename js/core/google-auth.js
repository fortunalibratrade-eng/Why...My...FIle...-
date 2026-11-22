/**
 * "Masuk dengan Google" (token OAuth, scope drive.readonly) lewat Google Identity Services.
 * Skrip Google baru dimuat saat pengguna menekan tombol masuk — bukan saat halaman dibuka.
 * Token hanya disimpan di memori halaman (hilang saat ditutup).
 */
const SCOPE = 'https://www.googleapis.com/auth/drive.readonly';
let state = { token: null, exp: 0 };

export const currentToken = () => (state.token && Date.now() < state.exp - 30_000 ? state.token : null);

function loadGis() {
  return new Promise((resolve, reject) => {
    if (window.google?.accounts?.oauth2) return resolve();
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Skrip Masuk dengan Google gagal dimuat. Periksa koneksi atau pemblokir iklan.'));
    document.head.appendChild(s);
  });
}

export async function signIn(clientId) {
  if (!clientId) throw new Error('OAuth Client ID belum diisi di Pengaturan.');
  await loadGis();
  return new Promise((resolve, reject) => {
    const client = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: SCOPE,
      callback: (r) => {
        if (r.error) return reject(new Error(r.error_description || `Masuk gagal (${r.error}).`));
        state = { token: r.access_token, exp: Date.now() + (Number(r.expires_in) || 3600) * 1000 };
        resolve(r.access_token);
      },
      error_callback: (e) => reject(new Error(e?.type === 'popup_closed' ? 'Jendela masuk ditutup sebelum selesai.' : 'Tidak bisa membuka jendela masuk Google (popup diblokir?).')),
    });
    client.requestAccessToken({ prompt: '' });
  });
}

export function signOut() {
  const t = state.token;
  state = { token: null, exp: 0 };
  try { if (t) window.google?.accounts?.oauth2?.revoke?.(t, () => {}); } catch { /* abaikan */ }
}
