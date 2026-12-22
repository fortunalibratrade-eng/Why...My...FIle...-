/* Suara klik (disintesis WebAudio — tanpa berkas audio). Hanya ada satu suara: "tik" halus tiap kali pengguna mengklik/mengetuk
   tombol, tautan, atau kontrol. Tidak ada dengung/latar. Browser baru membunyikannya setelah gestur pertama — klik itu sendiri. */
let ctx = null, master = null, last = 0;
const SEL = 'button, a[href], [role="button"], [role="tab"], [role="menuitem"], summary, label, select, input, .btn, .card, [data-go], [data-act], [tabindex="0"]';

function build() {
  if (ctx) return ctx;
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = 0.9;
  const comp = ctx.createDynamicsCompressor(); master.connect(comp); comp.connect(ctx.destination);
  return ctx;
}

function blip() {
  const t = ctx.currentTime, p = 0.96 + Math.random() * 0.1; // variasi nada sangat kecil agar tidak monoton
  // badan "tik": dua nada sinus bersih, turun cepat
  [[1480, 0.11, 0.075], [2220, 0.05, 0.05]].forEach(([f, v, d]) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(f * p, t); o.frequency.exponentialRampToValueAtTime(f * p * 0.62, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.02);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + d + 0.06);
  });
  // sentuhan "klik" pendek (noise yang disaring)
  const n = Math.floor(ctx.sampleRate * 0.02), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = ctx.createBufferSource(); s.buffer = buf; const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3500; const g = ctx.createGain(); g.gain.value = 0.05;
  s.connect(hp); hp.connect(g); g.connect(master); s.start(t);
}

export const sfx = {
  async click() {
    const now = performance.now(); if (now - last < 45) return; last = now;
    if (!build()) return;
    if (ctx.state !== 'running') { try { await ctx.resume(); } catch { return; } }
    if (ctx.state === 'running') blip();
  },
  /** Pasang pendengar global (sekali). */
  init() {
    addEventListener('pointerdown', (e) => {
      if (e.button > 0) return;
      const el = e.target instanceof Element ? e.target.closest(SEL) : null;
      if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true' || el.closest('[data-nosound]')) return;
      this.click();
    }, true);
    addEventListener('keydown', (e) => { // Enter/Spasi pada tombol terfokus
      if ((e.key === 'Enter' || e.key === ' ') && e.target instanceof Element && e.target.matches('button, [role="button"], a[href], summary')) this.click();
    }, true);
  },
};
