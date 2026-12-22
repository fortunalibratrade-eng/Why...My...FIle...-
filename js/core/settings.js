import { emit } from './events.js';

const KEY = 'myfile.settings';
export const DEFAULTS = {
  theme: 'dark',      // 'dark' | 'light' | 'auto'
  lite: false,        // mode hemat efek
  confirm: true,      // minta konfirmasi sebelum memproses
  persist: false,     // simpan workspace di IndexedDB (perangkat ini)
  history: true,      // catat riwayat (metadata saja)
  autoUnzip: true,    // ekstrak ZIP saat diimpor
  level: 'ebook',     // level kompres bawaan
  // --- Penampilan
  accent: 'gold',     // gold | rose | emerald | sky | violet | mono
  density: 'comfy',   // comfy | compact
  fs: 'md',           // sm | md | lg  (ukuran huruf)
  radius: 'soft',     // sharp | soft | round
  motion: 'full',     // full | calm | off
  bg: 'rich',         // rich | plain
  heading: 'serif',   // serif | sans
  intro: 'always',    // always | session | off (video pembuka)
  sound: 'on',        // on | off (suara loading & video)
};

/** Pilihan Penampilan: [nilai, label, keterangan]. Satu sumber untuk UI Pengaturan. */
export const LOOK = {
  accent: [['gold', 'Champagne'], ['rose', 'Mawar'], ['emerald', 'Zamrud'], ['sky', 'Langit'], ['violet', 'Ungu'], ['mono', 'Monokrom']],
  density: [['comfy', 'Nyaman', 'Lega, mudah disentuh'], ['compact', 'Ringkas', 'Lebih banyak isi per layar']],
  fs: [['sm', 'Kecil'], ['md', 'Sedang'], ['lg', 'Besar']],
  radius: [['sharp', 'Tegas'], ['soft', 'Lembut'], ['round', 'Bulat']],
  motion: [['full', 'Penuh', 'Semua animasi'], ['calm', 'Tenang', 'Animasi singkat saja'], ['off', 'Mati', 'Tanpa animasi']],
  bg: [['rich', 'Berlapis', 'Cahaya & tekstur halus'], ['plain', 'Polos', 'Latar rata, paling ringan']],
  heading: [['serif', 'Serif', 'Editorial, elegan'], ['sans', 'Sans', 'Modern, tegas']],
  intro: [['always', 'Selalu', 'Tiap membuka MyFile'], ['session', 'Sekali per sesi', 'Tidak diulang saat reload'], ['off', 'Mati', 'Langsung ke aplikasi']],
  sound: [['on', 'Hidup', 'Nada loading & suara video'], ['off', 'Mati', 'Senyap']],
};
const ATTR = ['accent', 'density', 'fs', 'radius', 'motion', 'bg', 'heading', 'intro', 'sound'];

function load() {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; }
  catch { return { ...DEFAULTS }; }
}
export const settings = load();

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* diblokir: tetap jalan di memori */ }
}

export function resolvedTheme() {
  if (settings.theme === 'auto') return matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  return settings.theme;
}

export function applyTheme() {
  document.documentElement.setAttribute('data-theme', resolvedTheme());
  document.documentElement.classList.toggle('lite', !!settings.lite);
  for (const k of ATTR) {
    const v = LOOK[k].some(([x]) => x === settings[k]) ? settings[k] : DEFAULTS[k];
    document.documentElement.setAttribute('data-' + k, v);
  }
}

export function setSetting(key, value) {
  settings[key] = value;
  save();
  applyTheme();
  emit('settings', { key, value });
}

export function resetSettings() {
  Object.assign(settings, DEFAULTS);
  save();
  applyTheme();
  emit('settings', { key: '*' });
}

matchMedia('(prefers-color-scheme: light)').addEventListener?.('change', () => {
  if (settings.theme === 'auto') applyTheme();
});
