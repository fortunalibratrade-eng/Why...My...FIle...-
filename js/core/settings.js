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
};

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
