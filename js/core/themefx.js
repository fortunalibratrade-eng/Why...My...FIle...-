/* Animasi ganti tema: gelembung kaca keluar dari tombol, lalu satu per satu PECAH (cincin + percikan + bunyi "plip"),
   dan di tengah efek tema baru dipasang sehingga seluruh warna perlahan berganti (transisi CSS ±1,2 dtk).
   Dilewati otomatis bila animasi dimatikan / mode hemat / gerak dikurangi. */
import { settings } from './settings.js';
import { sfx } from './sfx.js';

let lastPt = null, busy = false;
addEventListener('pointerdown', (e) => { lastPt = { x: e.clientX, y: e.clientY }; }, true);
addEventListener('keydown', () => { lastPt = null; }, true);

const calm = () => settings.motion === 'off' || settings.lite || document.documentElement.dataset.q === 'low' || matchMedia('(prefers-reduced-motion: reduce)').matches;

function origin() {
  if (lastPt) return lastPt;
  const b = document.getElementById('themeToggle')?.getBoundingClientRect();
  return b ? { x: b.left + b.width / 2, y: b.top + b.height / 2 } : { x: innerWidth - 40, y: 34 };
}

/** @returns {boolean} true bila efek dijalankan (apply dipanggil oleh efek), false bila harus diterapkan langsung. */
function play(toTheme, apply) {
  if (busy || calm() || document.hidden) return false;
  busy = true;
  const root = document.documentElement, dpr = Math.min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight;
  const cv = document.createElement('canvas');
  cv.width = W * dpr; cv.height = H * dpr;
  cv.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;z-index:9998;pointer-events:none';
  cv.setAttribute('aria-hidden', 'true');
  document.body.appendChild(cv);
  const g = cv.getContext('2d'); g.scale(dpr, dpr);
  const o = origin(), toLight = toTheme === 'light', small = W < 560;
  // warna gelembung mengikuti tema TUJUAN
  const tint = toLight ? { fill: '255,250,238', rim: '205,178,112', glow: '233,214,160', wash: '246,242,234' } : { fill: '30,36,52', rim: '150,175,230', glow: '90,120,200', wash: '13,12,10' };
  const toward = Math.atan2(H * 0.5 - o.y, W * 0.5 - o.x);
  const qk = { mid: 0.6, ultra: 1.35 }[document.documentElement.dataset.q] || 1, N = Math.round((small ? 26 : 42) * qk), T0 = performance.now(), TOTAL = 2300, APPLY_AT = 420;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const bubbles = Array.from({ length: N }, (_, i) => {
    const ang = toward + rnd(-1.15, 1.15); // menyebar ke arah isi layar (bukan keluar layar)
    const sp = rnd(200, 640);
    return { x: o.x, y: o.y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, r: 0, R: rnd(16, small ? 44 : 84), born: rnd(0, 380), pop: rnd(560, 1750), wob: rnd(0, 6.28), popped: false, popT: 0, sound: i % 3 === 0 };
  });
  const drops = []; const rings = [];
  let applied = false, wash = 0;
  const finish = () => { cv.remove(); busy = false; root.classList.remove('theme-fx'); };

  let prev = T0;
  function frame(now) {
    const t = now - T0, dt = Math.min(0.05, (now - prev) / 1000 || 1 / 60); prev = now;
    if (!applied && t >= APPLY_AT) { applied = true; root.classList.add('theme-fx'); apply(); setTimeout(() => root.classList.remove('theme-fx'), 1500); }
    g.clearRect(0, 0, W, H);
    // gelombang warna lembut yang meluas dari tombol (membantu transisi terasa "menyapu")
    const wr = Math.max(0, (t - 200) / 1500), wrR = Math.hypot(Math.max(o.x, W - o.x), Math.max(o.y, H - o.y)) * Math.min(1, wr * 1.25);
    wash = Math.sin(Math.min(1, wr) * Math.PI) * 0.34;
    if (wrR > 1) { const gr = g.createRadialGradient(o.x, o.y, wrR * 0.55, o.x, o.y, wrR); gr.addColorStop(0, `rgba(${tint.wash},0)`); gr.addColorStop(0.85, `rgba(${tint.wash},${wash})`); gr.addColorStop(1, `rgba(${tint.glow},0)`); g.fillStyle = gr; g.beginPath(); g.arc(o.x, o.y, wrR, 0, 6.2832); g.fill(); }
    for (const b of bubbles) {
      if (b.popped) continue;
      const tt = t - b.born; if (tt < 0) continue;
      if (tt >= b.pop) {
        b.popped = true; rings.push({ x: b.x, y: b.y, r: b.r, R: b.r * 2.1, t: 0 });
        for (let k = 0; k < 7; k++) { const a = rnd(0, 6.28), s = rnd(60, 180); drops.push({ x: b.x, y: b.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 30, r: rnd(1.2, 2.8), life: 1 }); }
        if (b.sound && sfx.pop) sfx.pop(b.r);
        continue;
      }
      const k = Math.min(1, tt / 260);
      b.r = b.R * (1 - Math.pow(1 - k, 3)) * (1 + 0.06 * Math.sin(tt / 90 + b.wob));
      const dr = Math.pow(0.992, dt * 60); b.vx *= dr; b.vy = b.vy * dr - 6 * dt; b.x += b.vx * dt + Math.sin(tt / 240 + b.wob) * 0.45; b.y += b.vy * dt;
      // tubuh gelembung: kaca bening + pelangi tipis di tepi + kilau
      const pr = Math.max(0, (tt - (b.pop - 140)) / 140); // sesaat sebelum pecah menggembung
      const r = b.r * (1 + pr * 0.14), a = 1 - pr * 0.3;
      const gr = g.createRadialGradient(b.x - r * 0.3, b.y - r * 0.35, r * 0.05, b.x, b.y, r);
      gr.addColorStop(0, `rgba(${tint.fill},${0.10 * a})`); gr.addColorStop(0.72, `rgba(${tint.fill},${0.16 * a})`); gr.addColorStop(0.93, `rgba(${tint.rim},${0.42 * a})`); gr.addColorStop(1, `rgba(${tint.rim},${0.08 * a})`);
      g.fillStyle = gr; g.beginPath(); g.arc(b.x, b.y, r, 0, 6.2832); g.fill();
      g.lineWidth = 1.2; g.strokeStyle = `rgba(${tint.rim},${0.55 * a})`; g.stroke();
      g.shadowColor = `rgba(${tint.glow},${0.5 * a})`; g.shadowBlur = 12; g.strokeStyle = `rgba(${tint.glow},${0.18 * a})`; g.stroke(); g.shadowBlur = 0;
      g.fillStyle = `rgba(255,255,255,${0.62 * a})`; g.beginPath(); g.ellipse(b.x - r * 0.38, b.y - r * 0.42, r * 0.2, r * 0.11, -0.7, 0, 6.2832); g.fill();
      g.fillStyle = `rgba(${tint.glow},${0.2 * a})`; g.beginPath(); g.ellipse(b.x + r * 0.3, b.y + r * 0.4, r * 0.18, r * 0.07, -0.7, 0, 6.2832); g.fill();
    }
    for (let i = rings.length - 1; i >= 0; i--) { const q = rings[i]; q.t += dt * 4; const e = 1 - Math.pow(1 - Math.min(1, q.t), 3); const r = q.r + (q.R - q.r) * e; g.lineWidth = 1.6 * (1 - e) + 0.3; g.strokeStyle = `rgba(${tint.rim},${0.8 * (1 - e)})`; g.beginPath(); g.arc(q.x, q.y, r, 0, 6.2832); g.stroke(); if (q.t >= 1) rings.splice(i, 1); }
    for (let i = drops.length - 1; i >= 0; i--) { const d = drops[i]; d.vy += 260 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.vx *= 0.97; d.life -= dt * 1.7; if (d.life <= 0) { drops.splice(i, 1); continue; } g.fillStyle = `rgba(${tint.rim},${0.8 * d.life})`; g.beginPath(); g.arc(d.x, d.y, d.r * d.life + 0.3, 0, 6.2832); g.fill(); }
    if (t < TOTAL || drops.length || rings.length) requestAnimationFrame(frame); else finish();
  }
  requestAnimationFrame(frame);
  setTimeout(() => { if (busy) { if (!applied) apply(); finish(); } }, TOTAL + 1500); // jaring pengaman
  return true;
}

globalThis.__themeFx = { play };
export const themeFx = { play };
