/** Latar foto untuk gaya Glass 2.0: foto bawaan (acak / pilihan) atau foto sendiri (disimpan lokal di IndexedDB). */
import { settings, resolvedTheme } from './settings.js';
import { photoSuffix } from './quality.js';

export const PHOTOS = {
  dark: [['d1', 'Aurora'], ['d2', 'Nebula'], ['d3', 'Samudra'], ['d4', 'Senja'], ['d5', 'Zamrud'], ['d6', 'Rubi']],
  light: [['l1', 'Fajar'], ['l2', 'Lavender'], ['l3', 'Mint'], ['l4', 'Persik'], ['l5', 'Langit'], ['l6', 'Mutiara']],
};
const KEYS = { dark: 'photoDark', light: 'photoLight' };
const DB = 'myfile-bg', ST = 'p';
const urls = {};         // blob URL foto sendiri per mode
let layer = null, cur = '', flip = 0, seq = 0;

function idb() {
  return new Promise((res, rej) => {
    if (!('indexedDB' in globalThis)) return rej(new Error('IndexedDB tidak tersedia'));
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(ST);
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function tx(mode, fn) {
  const db = await idb();
  return new Promise((res, rej) => {
    const t = db.transaction(ST, mode); let q;
    try { q = fn(t.objectStore(ST)); } catch (e) { db.close(); return rej(e); }
    t.oncomplete = () => { db.close(); res(q?.result); };
    t.onerror = t.onabort = () => { db.close(); rej(t.error); };
  });
}

/** Perkecil lalu simpan foto pengguna (maks 2200 px, JPEG) agar ringan. */
export async function saveCustom(mode, file) {
  if (!file || !/^image\//.test(file.type)) throw new Error('Pilih berkas gambar (JPG, PNG, WebP).');
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 2200 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); bmp.close?.();
  const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.86));
  if (!blob) throw new Error('Gagal memproses gambar.');
  await tx('readwrite', (s) => s.put(blob, mode));
  if (urls[mode]) URL.revokeObjectURL(urls[mode]); delete urls[mode];
}
export async function clearCustom(mode) {
  try { await tx('readwrite', (s) => s.delete(mode)); } catch { /* abaikan */ }
  if (urls[mode]) URL.revokeObjectURL(urls[mode]); delete urls[mode];
}
export async function clearAllCustom() { await clearCustom('dark'); await clearCustom('light'); }
export async function hasCustom(mode) { try { return !!(await tx('readonly', (s) => s.get(mode))); } catch { return false; } }
async function customUrl(mode) {
  if (urls[mode]) return urls[mode];
  try { const b = await tx('readonly', (s) => s.get(mode)); if (b) return (urls[mode] = URL.createObjectURL(b)); } catch { /* abaikan */ }
  return '';
}

function rolled(mode) {
  const k = 'myfile.rnd.' + mode;
  try { const v = sessionStorage.getItem(k); if (v) return v; } catch { /* abaikan */ }
  const list = PHOTOS[mode], id = list[Math.floor(Math.random() * list.length)][0];
  try { sessionStorage.setItem(k, id); } catch { /* abaikan */ }
  return id;
}
/** Acak ulang foto (pilih yang berbeda dari sebelumnya). */
export function reroll(mode) {
  const old = rolled(mode), list = PHOTOS[mode].map((x) => x[0]).filter((x) => x !== old && !new RegExp(`/${x}(-[smx])?\\.jpg$`).test(cur));
  const id = list[Math.floor(Math.random() * list.length)];
  try { sessionStorage.setItem('myfile.rnd.' + mode, id); } catch { /* abaikan */ }
  update();
}
export function chosenId(mode) {
  const v = settings[KEYS[mode]];
  return v === 'random' ? rolled(mode) : v;
}

function ensureLayer() {
  if (layer) return layer;
  layer = document.createElement('div'); layer.className = 'bg-photo'; layer.setAttribute('aria-hidden', 'true');
  layer.innerHTML = '<i></i><i></i>';
  document.body.prepend(layer);
  return layer;
}

export async function update() {
  const d = document.documentElement, my = ++seq;
  if (settings.style !== 'glass') { d.removeAttribute('data-photo'); if (layer) layer.hidden = true; cur = ''; return; }
  const mode = resolvedTheme(), id = chosenId(mode);
  let url = '';
  if (id === 'custom') url = await customUrl(mode);
  else if (id !== 'none') url = `assets/bg/${id}${photoSuffix()}.jpg`;
  if (my !== seq) return;
  const L = ensureLayer(); L.hidden = false;
  if (!url) { d.removeAttribute('data-photo'); cur = ''; L.querySelectorAll('i').forEach((i) => i.classList.remove('on')); return; }
  d.setAttribute('data-photo', 'on');
  if (url === cur) return;
  const img = new Image(); img.src = url;
  try { await img.decode(); } catch { /* tetap pasang */ }
  if (my !== seq) return;
  const [a, b] = L.querySelectorAll('i'), next = flip ? a : b, prev = flip ? b : a; flip ^= 1;
  next.style.backgroundImage = `url("${url}")`;
  next.classList.add('on'); prev.classList.remove('on'); cur = url;
}
globalThis.__bgPhoto = { update };

// kilau kaca mengikuti penunjuk (hanya gaya kaca & animasi tidak dimatikan)
let raf = 0, last = null;
addEventListener('pointermove', (e) => {
  const d = document.documentElement;
  if (d.dataset.style !== 'glass' || d.dataset.motion === 'off' || d.classList.contains('lite') || d.dataset.q === 'mid' || e.pointerType === 'touch') return;
  last = e; if (raf) return;
  raf = requestAnimationFrame(() => {
    raf = 0; const t = last.target.closest?.('.card, .btn, .seg, .input, .badge, .toggle');
    if (!t) return;
    const r = t.getBoundingClientRect(); if (!r.width || !r.height) return;
    t.style.setProperty('--mx', ((last.clientX - r.left) / r.width * 100).toFixed(1) + '%');
    t.style.setProperty('--my', ((last.clientY - r.top) / r.height * 100).toFixed(1) + '%');
  });
}, { passive: true });

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', update); else update();
