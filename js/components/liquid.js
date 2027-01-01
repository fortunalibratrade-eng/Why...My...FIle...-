// Mesin air "liquid glass" (permukaan gelombang pegas-peredam, aliran tuang, percikan, gelembung, tetes kondensasi).
// Diadaptasi dari referensi pengguna (liquid_glass_pipeline_loading.html). Dipakai bersama oleh:
//  - kotak langkah Alur kerja berantai (orientasi 'v': air naik dari bawah)
//  - bar progres (orientasi 'h': air maju dari kiri ke kanan)
// Semua digambar di <canvas> 2D; satu loop rAF bersama yang berhenti sendiri saat semuanya tenang.

const lite = () => document.documentElement.classList.contains('lite');
const motionOff = () => document.documentElement.dataset.motion === 'off';

/* ---------- warna ---------- */
let _cx = null;
/** Normalisasi warna CSS apa pun (rgb, color-mix, hex) menjadi [r,g,b]. */
export function rgbOf(css, fallback = [95, 211, 154]) {
  try {
    _cx = _cx || document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    _cx.canvas.width = _cx.canvas.height = 1; _cx.clearRect(0, 0, 1, 1);
    _cx.fillStyle = '#000'; _cx.fillStyle = css; _cx.fillRect(0, 0, 1, 1);
    const d = _cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]];
  } catch { return fallback; }
}
const mix = (c, t, k) => c.map((v, i) => Math.round(v + (t[i] - v) * k));
/** Palet dari satu warna dasar (+ opsional warna dalam). */
export function paletteFrom(base, deep) {
  const d = deep || mix(base, [0, 0, 0], 0.5), top = mix(base, [255, 255, 255], 0.38), men = mix(base, [255, 255, 255], 0.86);
  const a = (c, al) => `rgba(${c[0]},${c[1]},${c[2]},${al})`;
  return { rgb: base.join(', '), bright: a(mix(base, [255, 255, 255], 0.5), 1), top: a(top, 0.86), mid: a(base, 0.82), deep: a(d, 0.92), meniscus: a(men, 0.97), stream: a(mix(base, [255, 255, 255], 0.78), 0.9) };
}

/* ---------- mesin ---------- */
export class Liquid {
  constructor(canvas, { orient = 'v', cols } = {}) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d'); this.orient = orient;
    this.cols = cols || (lite() ? 32 : orient === 'h' ? 44 : 56);
    this.W = 200; this.H = 100; this.w = 200; this.h = 100; this.dpr = 1; // W,H nyata; w,h bingkai internal (v: sama, h: tertukar)
    this.hs = new Float32Array(this.cols); this.vs = new Float32Array(this.cols);
    this.ld = new Float32Array(this.cols); this.rd = new Float32Array(this.cols);
    this.splashes = []; this.bubbles = []; this.beads = [];
    this.pour = 0; this.scroll = 0; this.aggr = 1.45;
  }
  resize() {
    const r = this.canvas.getBoundingClientRect(); if (r.width < 6 || r.height < 6) return false;
    this.dpr = Math.min(window.devicePixelRatio || 1, lite() ? 1 : 1.5);
    this.W = r.width; this.H = r.height;
    if (this.orient === 'h') { this.w = r.height; this.h = r.width; } else { this.w = r.width; this.h = r.height; }
    this.canvas.width = Math.round(r.width * this.dpr); this.canvas.height = Math.round(r.height * this.dpr);
    return true;
  }
  reset() { this.hs.fill(0); this.vs.fill(0); this.splashes.length = this.bubbles.length = this.beads.length = 0; this.pour = 0; }
  baseY(p) { return this.h - 2 - p * (this.h * 0.89); }
  splash(nx, force, warn = false, level = 0.5) {
    const n = this.cols, i = Math.max(2, Math.min(n - 3, Math.round(nx * (n - 1)))), f = force * this.aggr;
    this.vs[i] += f; this.vs[i - 1] += f * 0.65; this.vs[i + 1] += f * 0.65; this.vs[i - 2] -= f * 0.34; this.vs[i + 2] -= f * 0.34;
    const cnt = Math.min(lite() ? 8 : 20, Math.max(4, Math.floor(Math.abs(f) * 0.045))), sx = nx * this.w, sy = this.baseY(level);
    for (let k = 0; k < cnt; k++) {
      const ang = -Math.PI / 2 + (Math.random() - 0.5) * 1.45, spd = (55 + Math.random() * 145) * (0.7 + this.aggr * 0.35);
      this.splashes.push({ x: sx + (Math.random() - 0.5) * 14, y: sy, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, r: 1.2 + Math.random() * 2.2, life: 1, warn });
    }
  }
  /** true bila masih ada gerakan yang perlu digambar. */
  awake() {
    if (this.pour > 0.02 || this.splashes.length || this.bubbles.length || this.beads.length) return true;
    for (let i = 0; i < this.cols; i++) if (Math.abs(this.hs[i]) > 0.04 || Math.abs(this.vs[i]) > 0.5) return true;
    return false;
  }
  /** Fisika dipecah jadi langkah kecil (maks ~1/75 dtk) supaya tetap stabil & halus walau frame-rate turun. */
  step(dt, level, pouring, warn, accelX, rotVel, t) {
    const k = dt > 0.0135 ? Math.min(3, Math.ceil(dt / 0.0135)) : 1, d = dt / k;
    for (let i = 0; i < k; i++) this.sub(d, level, pouring, warn, accelX, rotVel, t - dt + d * (i + 1));
  }
  sub(dt, level, pouring, warn, accelX, rotVel, t) {
    const n = this.cols, w = this.w, h = this.h, pN = Math.max(0, Math.min(1, level)), base = this.baseY(pN), A = this.aggr;
    this.pour += ((pouring && pN < 0.995 ? 1 : 0) - this.pour) * Math.min(1, dt * 11); this.scroll += dt * 14;
    if (this.pour > 0.15 && pN < 0.995) {
      const c = n >> 1, cf = (54 + Math.random() * 28) * A * this.pour;
      this.vs[c] += cf * dt * 16; this.vs[c - 2] -= cf * 0.48 * dt * 16; this.vs[c + 2] -= cf * 0.48 * dt * 16;
      if (Math.random() < (lite() ? 0.2 : 0.42)) {
        const ang = -Math.PI / 2 + (Math.random() - 0.5) * 1.35, spd = (55 + Math.random() * 110) * (0.7 + A * 0.35);
        this.splashes.push({ x: w * 0.5 + (Math.random() - 0.5) * 8, y: base + this.hs[c], vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, r: 1.1 + Math.random() * 2, life: 1, warn });
      }
      if (pN > 0.1 && this.bubbles.length < (lite() ? 8 : 22) && Math.random() < 0.42) {
        this.bubbles.push({ x: w * 0.5 + (Math.random() - 0.5) * 20, y: base + 6 + Math.random() * 12, vx: (Math.random() - 0.5) * 44, vy: 28 + Math.random() * 52, r: 1.1 + Math.random() * 2.1, ph: Math.random() * 6.28 });
      }
    }
    const slosh = (accelX * 1.65 + rotVel * 240) * (0.75 + A * 0.65), tens = 195 + A * 55, damp = Math.max(0.85, 2 - A * 0.42), spread = 0.28, maxA = h * 0.34;
    for (let i = 0; i < n; i++) {
      const norm = i / (n - 1) - 0.5;
      const boil = warn ? Math.sin(t * 16 + i * 0.55) * 130 + (Math.random() - 0.5) * 85 : (pN > 0.04 && pN < 0.995 ? Math.sin(t * 3 + i * 0.26) * 10 : 0);
      const a = -tens * this.hs[i] - damp * this.vs[i] + slosh * norm + boil;
      this.vs[i] += a * dt; if (!Number.isFinite(this.vs[i])) this.vs[i] = 0;
      this.hs[i] += this.vs[i] * dt;
      if (this.hs[i] > maxA) { this.hs[i] = maxA; this.vs[i] *= -0.45; } else if (this.hs[i] < -maxA) { this.hs[i] = -maxA; this.vs[i] *= -0.45; }
    }
    for (let pass = 0; pass < (lite() ? 3 : 6); pass++) {
      for (let i = 0; i < n; i++) {
        if (i > 0) { this.ld[i] = spread * (this.hs[i] - this.hs[i - 1]); this.vs[i - 1] += this.ld[i] * (dt * 60 * 0.4); }
        if (i < n - 1) { this.rd[i] = spread * (this.hs[i] - this.hs[i + 1]); this.vs[i + 1] += this.rd[i] * (dt * 60 * 0.4); }
      }
      for (let i = 0; i < n; i++) { if (i > 0) this.hs[i - 1] += this.ld[i] * 0.32; if (i < n - 1) this.hs[i + 1] += this.rd[i] * 0.32; }
    }
    for (let i = this.splashes.length - 1; i >= 0; i--) {
      const s = this.splashes[i]; s.vy += 600 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt * 1.4;
      if (s.x < 4 || s.x > w - 4) { if (this.beads.length < 12 && s.y < base - 6) this.beads.push({ x: s.x < 4 ? 5 : w - 5, y: s.y, vy: 8 + Math.random() * 14, r: 1.4 + Math.random() * 1.4 }); this.splashes.splice(i, 1); continue; }
      if (s.life <= 0 || s.y > h + 6) this.splashes.splice(i, 1);
    }
    for (let i = this.beads.length - 1; i >= 0; i--) { const b = this.beads[i]; b.y += b.vy * dt; if (b.y >= base - 2) this.beads.splice(i, 1); }
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i]; b.ph += dt * 7.2; b.x += (b.vx + Math.sin(b.ph) * 18) * dt; b.vx *= 0.94; b.y -= b.vy * dt;
      const ci = Math.max(0, Math.min(n - 1, Math.round((b.x / w) * (n - 1)))); if (b.y <= base + this.hs[ci] + 2) this.bubbles.splice(i, 1);
    }
    if (warn && this.bubbles.length < 14 && Math.random() < 0.25) this.bubbles.push({ x: 12 + Math.random() * (w - 24), y: h - 6, vx: (Math.random() - 0.5) * 20, vy: 42 + Math.random() * 55, r: 1.2 + Math.random() * 2.2, ph: Math.random() * 6.28 });
  }
  render(level, pal, t, warn = false) {
    const ctx = this.ctx, w = this.w, h = this.h, n = this.cols, pN = Math.max(0, Math.min(1, level)), base = this.baseY(pN), st = w / (n - 1), d = this.dpr;
    ctx.save();
    if (this.orient === 'h') ctx.setTransform(0, d, -d, 0, this.W * d, 0); else ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const sy = (i) => { const e = Math.min(i, n - 1 - i), men = e < 5 ? -Math.pow((5 - e) / 5, 2) * 3 : 0; return base + this.hs[i] + men + Math.sin(t * 4.8 + i * 0.45) * 0.55; };
    const trace = () => {
      ctx.beginPath(); ctx.moveTo(0, h + 6); ctx.lineTo(0, sy(0));
      for (let i = 0; i < n - 1; i++) { const x1 = i * st, y1 = sy(i), x2 = (i + 1) * st, y2 = sy(i + 1); ctx.quadraticCurveTo(x1, y1, (x1 + x2) / 2, (y1 + y2) / 2); }
      ctx.lineTo(w, sy(n - 1)); ctx.lineTo(w, h + 6); ctx.closePath();
    };
    if (pN > 0.005) {
      ctx.save(); trace(); ctx.clip();
      const g = ctx.createLinearGradient(0, base - 12, 0, h); g.addColorStop(0, pal.top); g.addColorStop(0.38, pal.mid); g.addColorStop(1, pal.deep);
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      const ag = ctx.createRadialGradient(w / 2, base + 18, 6, w / 2, h * 0.6, w * 0.72);
      ag.addColorStop(0, warn ? 'rgba(254,249,195,.22)' : 'rgba(220,255,250,.18)'); ag.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = ag; ctx.fillRect(0, 0, w, h);
      for (const b of this.bubbles) { ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 6.2832); ctx.fillStyle = 'rgba(255,255,255,.2)'; ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,.68)'; ctx.lineWidth = 0.8; ctx.stroke(); }
      const lr = ctx.createLinearGradient(0, 0, 14, 0); lr.addColorStop(0, 'rgba(255,255,255,.22)'); lr.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = lr; ctx.fillRect(0, 0, 14, h);
      const rr = ctx.createLinearGradient(w - 14, 0, w, 0); rr.addColorStop(0, 'rgba(255,255,255,0)'); rr.addColorStop(1, 'rgba(255,255,255,.18)'); ctx.fillStyle = rr; ctx.fillRect(w - 14, 0, 14, h);
      ctx.restore();
      ctx.save(); ctx.beginPath();
      for (let i = 0; i < n; i++) { const px = i * st, py = sy(i); if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
      ctx.strokeStyle = pal.meniscus; ctx.lineWidth = 2.6;
      if (!lite()) { ctx.save(); ctx.lineWidth = 7; ctx.strokeStyle = warn ? 'rgba(250,204,21,.2)' : `rgba(${pal.rgb},.2)`; ctx.stroke(); ctx.restore(); }
      ctx.stroke();
      for (let i = 2; i < n - 2; i++) { const sl = Math.abs(this.hs[i + 1] - this.hs[i - 1]); if (sl > 2.4) { ctx.beginPath(); ctx.arc(i * st, sy(i), Math.min(2.6, sl * 0.42), 0, 6.2832); ctx.fillStyle = `rgba(255,255,255,${Math.min(0.85, sl * 0.14)})`; ctx.fill(); } }
      ctx.restore();
    }
    if (this.pour > 0.05 && pN < 0.995) {
      const ty = Math.max(8, sy(n >> 1) + 2), cx = w / 2, w0 = 5.6 * this.pour;
      ctx.save(); ctx.beginPath(); ctx.moveTo(cx - w0, 0); ctx.lineTo(cx + w0, 0);
      for (let y = 0; y <= ty; y += 8) ctx.lineTo(cx + w0 / Math.sqrt(1 + y * 0.022) + Math.sin(this.scroll - y * 0.16) * 0.8, y);
      for (let y = ty; y >= 0; y -= 8) ctx.lineTo(cx - w0 / Math.sqrt(1 + y * 0.022) + Math.sin(this.scroll - y * 0.16) * 0.8, y);
      ctx.closePath(); ctx.fillStyle = pal.stream; ctx.fill(); ctx.restore();
    }
    for (const s of this.splashes) { ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.2832); ctx.fillStyle = s.warn ? `rgba(254,249,195,${s.life * 0.92})` : `rgba(226,255,250,${s.life * 0.92})`; ctx.fill(); }
    for (const b of this.beads) { ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 6.2832); ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.fill(); }
    ctx.restore();
  }
}

/* ---------- loop bersama ---------- */
const actors = new Set(); let raf = 0, last = 0, T = 0;
function loop(now) {
  raf = 0; const dt = Math.min(0.033, Math.max(0.001, (now - last) / 1000)); last = now; T += dt;
  let any = false;
  for (const a of actors) { try { if (a.update(dt, T)) any = true; } catch { /* satu aktor rusak tak boleh menghentikan yang lain */ } }
  if (any) raf = requestAnimationFrame(loop);
}
export function wake() { if (!raf && actors.size && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(loop); } }
export const addActor = (a) => { actors.add(a); wake(); return a; };
export const removeActor = (a) => { actors.delete(a); };
document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
export { motionOff };

/* ---------- bar progres cair (orientasi horizontal) ---------- */
/** Mengubah isi `host` menjadi tabung kaca berisi air yang maju kiri→kanan. Mengembalikan { set(p0..1), warn(bool), destroy() }. */
export function liquidBar(host, { base = [63, 174, 122], height = 26 } = {}) {
  host.classList.add('lq-bar'); host.style.height = height + 'px';
  const cv = document.createElement('canvas'); cv.className = 'lq-cv'; host.replaceChildren(cv);
  const eng = new Liquid(cv, { orient: 'h' }); eng.aggr = 1.0;
  const pal = paletteFrom(base), palW = paletteFrom([250, 204, 21], [146, 86, 0]);
  const S = { level: 0, target: 0, warnOn: false, last: -1 };
  const actor = {
    update(dt, t) {
      if (!eng.canvas.isConnected) return false;
      if (eng.canvas.width < 4 && !eng.resize()) return true;
      S.level += (S.target - S.level) * (1 - Math.exp(-dt / 0.3));
      const pouring = S.target - S.level > 0.003 && !motionOff();
      if (!motionOff()) eng.step(dt, S.level, pouring, S.warnOn, 0, 0, t); else { eng.hs.fill(0); eng.vs.fill(0); }
      eng.render(S.level, S.warnOn ? palW : pal, t, S.warnOn);
      return pouring || Math.abs(S.target - S.level) > 0.002 || eng.awake();
    },
  };
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => { if (eng.resize()) { eng.render(S.level, pal, T, false); wake(); } }) : null; ro?.observe(host);
  addActor(actor);
  return {
    set(p) { S.target = Math.max(0, Math.min(1, p)); wake(); },
    splash(nx = 0.5) { eng.splash(nx, 160, false, S.level); wake(); },
    warn(on) { S.warnOn = !!on; wake(); },
    destroy() { removeActor(actor); ro?.disconnect(); },
  };
}
