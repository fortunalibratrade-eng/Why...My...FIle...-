/* Suara antarmuka — seluruhnya disintesis WebAudio (tanpa berkas audio, tanpa dengung/latar).
   1) Suara klik: hanya saat tombol/kontrol benar-benar DIKLIK (event "click" — menggulir tidak berbunyi). Pilihan di Pengaturan → Suara.
   2) Suara khusus (mewah): pratinjau mulai dibuat, pratinjau siap, hasil konversi selesai, dan galat.
   Browser baru mengizinkan suara setelah gestur pertama; klik pertama itulah yang membukanya. */
import { settings } from './settings.js';

let ctx = null, master = null, verb = null, echo = null, last = 0, scale = 1, lastPop = 0;
const SEL = 'button, a[href], [role="button"], [role="tab"], [role="menuitem"], [role="switch"], summary, select, input[type="checkbox"], input[type="radio"], input[type="button"], input[type="submit"], .btn, [data-go], [data-act]';

export const CLICK_KINDS = ['lembut', 'kaca', 'kayu', 'mekanik', 'off'];

function build() {
  if (ctx) return ctx;
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = 0.9;
  const comp = ctx.createDynamicsCompressor(); master.connect(comp); comp.connect(ctx.destination);
  // gema halus + "ruang" (reverb dari derau yang meluruh) untuk suara mewah
  echo = ctx.createDelay(1); echo.delayTime.value = 0.23; const fb = ctx.createGain(); fb.gain.value = 0.28; const ew = ctx.createGain(); ew.gain.value = 0.3;
  echo.connect(fb); fb.connect(echo); echo.connect(ew); ew.connect(master);
  const len = Math.floor(ctx.sampleRate * 1.8), ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
  verb = ctx.createConvolver(); verb.buffer = ir; const vw = ctx.createGain(); vw.gain.value = 0.55; verb.connect(vw); vw.connect(master);
  return ctx;
}

const noiseBuf = (sec) => { const n = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; return b; };

/** Satu nada: envelope halus, opsional lewat reverb/gema. */
function tone(f, t, { dur = 0.6, vol = 0.07, type = 'sine', att = 0.008, wet = 0, glide = 0, to = master } = {}) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (glide) o.frequency.exponentialRampToValueAtTime(f * glide, t + dur * 0.5);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol * scale), t + att); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(to); if (wet) { const w = ctx.createGain(); w.gain.value = wet; g.connect(w); w.connect(verb); w.connect(echo); }
  o.start(t); o.stop(t + dur + 0.05);
}
function hit(t, { f = 3000, q = 1, vol = 0.05, dur = 0.02, type = 'highpass' } = {}) {
  const s = ctx.createBufferSource(); s.buffer = noiseBuf(dur + 0.01); const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
  const g = ctx.createGain(); g.gain.setValueAtTime(Math.max(0.0002, vol * scale), t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(fl); fl.connect(g); g.connect(master); s.start(t); s.stop(t + dur + 0.02);
}

const CLICKS = {
  lembut(t, p) { tone(1480 * p, t, { dur: 0.095, vol: 0.11, glide: 0.62 }); tone(2220 * p, t, { dur: 0.07, vol: 0.05, glide: 0.62 }); hit(t, { f: 3500, vol: 0.04 }); },
  kaca(t, p) { tone(2640 * p, t, { dur: 0.16, vol: 0.075, wet: 0.35 }); tone(3960 * p, t, { dur: 0.1, vol: 0.04, wet: 0.35 }); tone(5280 * p, t, { dur: 0.05, vol: 0.02 }); },
  kayu(t, p) { tone(420 * p, t, { dur: 0.075, vol: 0.2, type: 'triangle', glide: 0.45 }); hit(t, { f: 900, q: 2, vol: 0.09, dur: 0.03, type: 'bandpass' }); },
  mekanik(t, p) { hit(t, { f: 2600 * p, q: 1.4, vol: 0.12, dur: 0.018, type: 'bandpass' }); tone(150 * p, t, { dur: 0.05, vol: 0.14, type: 'triangle', glide: 0.6 }); hit(t + 0.045, { f: 1800, q: 1.2, vol: 0.05, dur: 0.012, type: 'bandpass' }); },
};

const CUES = {
  /** pratinjau mulai dibuat: kilau udara halus naik (sangat pelan) */
  previewStart(t) {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf(0.5); const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 3; bp.frequency.setValueAtTime(1800, t); bp.frequency.exponentialRampToValueAtTime(7000, t + 0.42);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05, t + 0.2); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.48); s.connect(bp); bp.connect(g); g.connect(master); g.connect(verb); s.start(t); s.stop(t + 0.55);
    tone(1174.7, t + 0.05, { dur: 0.5, vol: 0.03, wet: 0.5 });
  },
  /** pratinjau siap: dua denting kaca naik (E6 → B6) */
  previewReady(t) {
    [[1318.5, 0], [1975.5, 0.11]].forEach(([f, d]) => { tone(f, t + d, { dur: 1.1, vol: 0.075, wet: 0.7 }); tone(f * 2, t + d, { dur: 0.5, vol: 0.022, wet: 0.5 }); tone(f * 3.01, t + d, { dur: 0.25, vol: 0.01 }); });
  },
  /** hasil selesai: arpeggio Cmaj9 yang mewah + pad rendah + kilau */
  success(t) {
    tone(130.8, t, { dur: 2.2, vol: 0.05, att: 0.25, wet: 0.4 }); tone(196, t + 0.02, { dur: 2.0, vol: 0.028, att: 0.3, wet: 0.4 });
    [523.25, 659.25, 783.99, 987.77, 1174.7, 1568].forEach((f, i) => { const d = t + 0.04 + i * 0.085; tone(f, d, { dur: 1.7, vol: 0.062 - i * 0.004, wet: 0.75 }); tone(f * 2, d, { dur: 0.7, vol: 0.016, wet: 0.5, type: 'triangle' }); });
    tone(2093, t + 0.62, { dur: 1.6, vol: 0.04, wet: 0.9 }); hit(t + 0.6, { f: 7500, vol: 0.02, dur: 0.25 });
  },
  /** galat: dua nada turun yang lembut (tidak mengagetkan) */
  error(t) { tone(392, t, { dur: 0.45, vol: 0.07, type: 'triangle', wet: 0.3 }); tone(311.1, t + 0.16, { dur: 0.7, vol: 0.07, type: 'triangle', wet: 0.3 }); },
};

async function ready() {
  if (!build()) return false;
  if (ctx.state !== 'running') { try { await ctx.resume(); } catch { return false; } }
  return ctx.state === 'running';
}

export const sfx = {
  async click(kind = settings.sfxClick) {
    if (kind === 'off' || !CLICKS[kind]) return;
    const now = performance.now(); if (now - last < 60) return; last = now;
    if (!(await ready())) return;
    // volume 5–100 → skala 0.08–2.2 (kurva eksponensial agar geser terasa merata dari "kecil" ke "kuat")
    const v = Math.max(5, Math.min(100, +settings.sfxVol || 60)); scale = 2.2 * Math.pow(v / 100, 1.7);
    try { CLICKS[kind](ctx.currentTime + 0.005, 0.96 + Math.random() * 0.08); } finally { scale = 1; }
  },
  /** previewStart | previewReady | success | error — mengikuti pilihan "Suara khusus". */
  async cue(name, force = false) {
    if (!force && settings.sfxCue === 'off') return;
    if (CUES[name] && await ready()) CUES[name](ctx.currentTime + 0.01);
  },
  /** "Plip" gelembung pecah (animasi ganti tema); ukuran gelembung menentukan nada. */
  async pop(r = 20) {
    if (settings.sfxCue === 'off') return; const now = performance.now(); if (now - lastPop < 70) return; lastPop = now;
    if (!(await ready())) return; const t = ctx.currentTime + 0.005, f = 1500 - Math.min(r, 60) * 14 + Math.random() * 260;
    tone(f, t, { dur: 0.13, vol: 0.05, glide: 1.9, wet: 0.35 }); hit(t, { f: 4500, vol: 0.015, dur: 0.02 });
  },
  /** Dipakai Pengaturan untuk mencoba pilihan yang baru dipilih. */
  async preview(key, value) {
    if (key === 'sfxClick') { last = 0; return this.click(value); }
    if (key === 'sfxVol') { last = 0; return this.click(); }
    if (key === 'sfxCue' && value !== 'off') { await this.cue('previewReady', true); setTimeout(() => this.cue('success', true), 700); }
  },
  /** Pasang pendengar global (sekali). */
  init() {
    addEventListener('click', (e) => {
      if (!e.isTrusted || e.button > 0) return;
      const el = e.target instanceof Element ? e.target.closest(SEL) : null;
      if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true' || el.closest('[data-nosound],#boot,#vid')) return;
      this.click();
    }, true);
  },
};
