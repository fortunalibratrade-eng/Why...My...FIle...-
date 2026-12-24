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
  style: 'classic',   // classic | glass (Glassmorphism 2.0)
  photoDark: 'random',  // latar foto tema gelap: random | d1..d6 | custom | none
  photoLight: 'random', // latar foto tema terang: random | l1..l6 | custom | none
  quality: 'auto',    // auto | low | mid | high | ultra (resolusi/efek)
  glassBlur: 24,      // kekuatan blur kaca (px) 4–48
  accentHex: '',      // warna aksen kustom (#rrggbb) bila accent === 'custom'
  bgHex: '',          // nuansa latar kustom (#rrggbb), kosong = bawaan
  bgAmt: 18,          // kekuatan nuansa latar 0–45 (%)
  sfxVol: 60,         // volume suara klik 5–100
  sfxClick: 'lembut', // lembut | kaca | kayu | mekanik | off (suara klik tombol)
  sfxCue: 'mewah',    // mewah | off (suara khusus pratinjau & hasil selesai)
};

/** Pilihan Penampilan: [nilai, label, keterangan]. Satu sumber untuk UI Pengaturan. */
export const LOOK = {
  accent: [['gold', 'Champagne'], ['rose', 'Mawar'], ['emerald', 'Zamrud'], ['sky', 'Langit'], ['violet', 'Ungu'], ['mono', 'Monokrom'], ['custom', 'Kustom']],
  style: [['classic', 'Klasik', 'Obsidian & champagne'], ['glass', 'Glass 2.0', 'Kaca bening, foto latar']],
  density: [['comfy', 'Nyaman', 'Lega, mudah disentuh'], ['compact', 'Ringkas', 'Lebih banyak isi per layar']],
  fs: [['sm', 'Kecil'], ['md', 'Sedang'], ['lg', 'Besar']],
  radius: [['sharp', 'Tegas'], ['soft', 'Lembut'], ['round', 'Bulat']],
  motion: [['full', 'Penuh', 'Semua animasi'], ['calm', 'Tenang', 'Animasi singkat saja'], ['off', 'Mati', 'Tanpa animasi']],
  bg: [['rich', 'Berlapis', 'Cahaya & tekstur halus'], ['plain', 'Polos', 'Latar rata, paling ringan']],
  heading: [['serif', 'Serif', 'Editorial, elegan'], ['sans', 'Sans', 'Modern, tegas']],
  sfxClick: [['lembut', 'Lembut', 'Tik halus & bersih'], ['kaca', 'Kaca', 'Denting kristal singkat'], ['kayu', 'Kayu', 'Ketukan hangat'], ['mekanik', 'Mekanik', 'Klik tombol papan ketik'], ['off', 'Senyap', 'Tanpa suara klik']],
  sfxCue: [['mewah', 'Mewah', 'Denting & arpeggio elegan'], ['off', 'Senyap', 'Tanpa suara khusus']],
};
const ATTR = ['style', 'accent', 'density', 'fs', 'radius', 'motion', 'bg', 'heading'];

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
  document.documentElement.classList.toggle('lite', !!settings.lite || document.documentElement.dataset.q === 'low');
  window.__colors?.apply(settings, resolvedTheme());
  globalThis.__q?.apply();
  globalThis.__bgPhoto?.update();
  for (const k of ATTR) {
    const v = LOOK[k].some(([x]) => x === settings[k]) ? settings[k] : DEFAULTS[k];
    document.documentElement.setAttribute('data-' + k, v);
  }
}

export function setSetting(key, value) {
  settings[key] = value;
  save();
  if (key === 'theme') {
    // ganti tema dengan animasi gelembung pecah; tema baru dipasang di tengah efek lalu memudar perlahan
    const fx = globalThis.__themeFx;
    if (fx && fx.play(resolvedTheme(), () => { applyTheme(); emit('settings', { key, value }); })) return;
  }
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
