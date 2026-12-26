/* Animasi ganti tema: "tirai cahaya" — tema baru menyapu keluar dari tombol sebagai lingkaran yang membesar mulus,
   dengan tepi bercahaya lembut (gelombang cahaya) dan tema lama yang sedikit mundur/meredup di belakangnya.
   Memakai View Transitions API (digerakkan GPU, tetap lancar); browser tanpa API itu mendapat pudar halus.
   Dilewati otomatis bila animasi dimatikan / mode hemat / gerak dikurangi. */

import { settings } from './settings.js';

let lastPt = null, busy = false;
addEventListener('pointerdown', (e) => { lastPt = { x: e.clientX, y: e.clientY }; }, true);
addEventListener('keydown', () => { lastPt = null; }, true);

const calm = () => {
  return settings.motion === 'off' || settings.lite || document.documentElement.dataset.motion === 'off' || document.documentElement.classList.contains('lite') || document.documentElement.dataset.q === 'low' || matchMedia('(prefers-reduced-motion: reduce)').matches;
};

function origin() {
  if (lastPt) return lastPt;
  const b = document.getElementById('themeToggle')?.getBoundingClientRect();
  return b ? { x: b.left + b.width / 2, y: b.top + b.height / 2 } : { x: innerWidth - 40, y: 34 };
}

const EASE = 'cubic-bezier(.72, 0, .18, 1)';
const DUR = 1250;

/** @returns {boolean} true bila efek dijalankan (apply dipanggil oleh efek), false bila harus diterapkan langsung. */
function play(toTheme, apply) {
  if (busy || calm() || document.hidden) return false;
  busy = true;
  const root = document.documentElement, W = innerWidth, H = innerHeight, o = origin();
  const R = Math.hypot(Math.max(o.x, W - o.x), Math.max(o.y, H - o.y)) + 8;
  const toLight = toTheme === 'light';

  // gelombang cahaya di tepi lingkaran (elemen terpisah, hanya transform + opacity → GPU)
  const ring = document.createElement('div');
  ring.className = 'theme-wave'; ring.setAttribute('aria-hidden', 'true');
  const D = R * 2;
  ring.style.cssText = `position:fixed;left:${o.x - R}px;top:${o.y - R}px;width:${D}px;height:${D}px;z-index:2147483000;pointer-events:none;border-radius:50%;` +
    `--rc:${toLight ? '255,246,224' : '150,178,255'};--rg:${toLight ? '236,204,140' : '96,120,214'};transform:scale(0);opacity:0;will-change:transform,opacity`;
  document.body.appendChild(ring);

  let done = false;
  const finish = () => { if (done) return; done = true; ring.remove(); root.classList.remove('theme-vt', 'theme-fx'); busy = false; };
  // skala & opacity dipisah: skala memakai kurva yang sama dengan lingkaran isi agar tepinya tepat menempel
  const ringAnim = () => {
    ring.animate([{ opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], { duration: DUR, easing: 'linear', fill: 'forwards' });
    return ring.animate([{ transform: 'scale(0)' }, { transform: 'scale(1)' }], { duration: DUR, easing: EASE, fill: 'forwards' });
  };

  if (typeof document.startViewTransition === 'function') {
    root.classList.add('theme-vt');
    let vt;
    try { vt = document.startViewTransition(() => { apply(); }); } catch { finish(); return false; }
    vt.ready.then(() => {
      root.animate(
        { clipPath: [`circle(0px at ${o.x}px ${o.y}px)`, `circle(${R}px at ${o.x}px ${o.y}px)`] },
        { duration: DUR, easing: EASE, pseudoElement: '::view-transition-new(root)', fill: 'both' });
      root.animate(
        { transform: ['scale(1)', 'scale(.965)'], filter: ['brightness(1)', toLight ? 'brightness(1.12)' : 'brightness(.7)'], transformOrigin: [`${o.x}px ${o.y}px`, `${o.x}px ${o.y}px`] },
        { duration: DUR, easing: EASE, pseudoElement: '::view-transition-old(root)', fill: 'both' });
      ringAnim();
    }).catch(() => { ringAnim(); });
    vt.finished.then(finish, finish);
    setTimeout(finish, DUR + 2500); // jaring pengaman
    return true;
  }

  // cadangan: pudar halus (tanpa View Transitions)
  root.classList.add('theme-fx'); apply();
  ringAnim().finished.then(finish, finish);
  setTimeout(() => root.classList.remove('theme-fx'), 1500);
  setTimeout(finish, DUR + 2500);
  return true;
}

globalThis.__themeFx = { play };
export const themeFx = { play };
