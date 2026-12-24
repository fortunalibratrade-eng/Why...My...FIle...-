/**
 * Kualitas tampilan: Rendah | Sedang | Tinggi | Ultra | Otomatis (bawaan).
 * Otomatis = menebak dari perangkat (inti CPU, RAM, layar sentuh, hemat data, preferensi aksesibilitas),
 * lalu menurunkan sendiri satu tingkat bila kelancaran layar terukur buruk (hasilnya diingat).
 * Hasil akhir dipasang sebagai <html data-q="low|mid|high|ultra"> + variabel --gl-blur + ukuran foto latar.
 */
import { settings } from './settings.js';

export const LEVELS = ['low', 'mid', 'high', 'ultra'];
export const NAMES = { low: 'Rendah', mid: 'Sedang', high: 'Tinggi', ultra: 'Ultra' };
export const QUALITY = [
  ['auto', 'Otomatis', 'Menyesuaikan perangkat'],
  ['low', 'Rendah', 'Ringan, tanpa blur'],
  ['mid', 'Sedang', 'Seimbang'],
  ['high', 'Tinggi', 'Efek penuh'],
  ['ultra', 'Ultra', 'Blur & foto maksimum'],
];
const BLUR = { low: 0, mid: 0.55, high: 1, ultra: 1.25 };
const PHOTO = { low: '-s', mid: '-m', high: '', ultra: '-x' };
const PROBE_KEY = 'myfile.qcap';
export const photoSuffix = () => PHOTO[document.documentElement.dataset.q] ?? '';

/** Tebakan dari perangkat: { level, why[] } */
export function detect() {
  const n = navigator, why = [];
  const cores = n.hardwareConcurrency || 4, mem = n.deviceMemory || 0;
  const coarse = matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad|Mobile/i.test(n.userAgent);
  const dpr = devicePixelRatio || 1, px = screen.width * screen.height * dpr * dpr;
  if (n.connection?.saveData) return { level: 'low', why: ['mode hemat data aktif'] };
  if (matchMedia('(prefers-reduced-transparency: reduce)').matches) return { level: 'low', why: ['perangkat meminta transparansi dikurangi'] };
  let score = 0;
  score += cores >= 8 ? 2 : cores >= 4 ? 1 : 0; why.push(`${cores} inti CPU`);
  if (mem) { score += mem >= 8 ? 2 : mem >= 4 ? 1 : 0; why.push(`RAM ≥ ${mem} GB`); } else score += coarse ? 1 : 1.5;
  if (coarse) { score -= 1; why.push('layar sentuh/HP'); }
  if (px > 8.5e6) { score -= 1; why.push('layar sangat padat'); }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { score -= 1; why.push('gerak dikurangi'); }
  const level = score >= 4.5 && !coarse ? 'ultra' : score >= 3 ? 'high' : score >= 1.5 ? 'mid' : 'low';
  return { level: coarse && level === 'ultra' ? 'high' : level, why };
}
function cap() { try { const v = localStorage.getItem(PROBE_KEY); return LEVELS.includes(v) ? v : ''; } catch { return ''; } }

let cur = { level: 'high', auto: true, why: [] };
/** Tingkat yang sedang dipakai + alasannya (untuk ditampilkan di Pengaturan). */
export function info() { return cur; }

export function resolve() {
  const q = settings.quality;
  if (LEVELS.includes(q)) return { level: q, auto: false, why: ['dipilih manual'] };
  const d = detect(), c = cap();
  let level = d.level; const why = [...d.why];
  if (c && LEVELS.indexOf(c) < LEVELS.indexOf(level)) { level = c; why.push('kelancaran layar terukur rendah'); }
  return { level, auto: true, why };
}

export function apply() {
  const d = document.documentElement; cur = resolve();
  const prev = d.dataset.q;
  d.dataset.q = cur.level; d.dataset.qmode = cur.auto ? 'auto' : 'manual';
  d.classList.toggle('lite', !!settings.lite || cur.level === 'low');
  const base = +settings.glassBlur >= 4 ? +settings.glassBlur : 24;
  d.style.setProperty('--gl-blur', Math.round(base * BLUR[cur.level]) + 'px');
  if (prev !== cur.level) globalThis.__bgPhoto?.update();
  return cur;
}

/** Ukur kelancaran sebentar (hanya mode Otomatis, dan bukan saat otomatisasi uji). */
let probed = false;
export function probe() {
  if (probed || navigator.webdriver || settings.quality !== 'auto' || document.hidden) return;
  probed = true;
  let n = 0, t0 = 0, worst = 0, last = 0;
  const step = (t) => {
    if (document.hidden) return;
    if (!t0) { t0 = last = t; } else { worst = Math.max(worst, t - last); last = t; }
    if (++n < 90) return requestAnimationFrame(step);
    const fps = (n - 1) / ((t - t0) / 1000);
    if (settings.quality === 'auto' && fps < 40 && cur.level !== 'low') {
      const lower = LEVELS[Math.max(0, LEVELS.indexOf(cur.level) - 1)];
      try { localStorage.setItem(PROBE_KEY, lower); } catch { /* abaikan */ }
      apply();
    }
  };
  requestAnimationFrame(step);
}
globalThis.__q = { apply, info, resolve };
