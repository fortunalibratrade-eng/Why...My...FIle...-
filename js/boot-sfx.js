/* Suara loading (disintesis WebAudio — tanpa berkas audio). Browser menahan suara sampai ada ketukan/tombol pertama;
   tombol "Suara" di pojok kanan bawah dan ketukan apa pun akan mengaktifkannya. Pilihan on/off di Pengaturan → Penampilan. */
const KEY = 'myfile.settings';
const NOTES = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
let ctx = null, master = null, pad = null, started = false;
const pref = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}').sound !== 'off'; } catch { return true; } };
const store = (v) => { try { const s = JSON.parse(localStorage.getItem(KEY) || '{}'); s.sound = v ? 'on' : 'off'; localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* abaikan */ } };
let on = pref();
const btn = () => document.getElementById('bootSnd');

function paintBtn() {
  const b = btn(); if (!b) return;
  const running = ctx && ctx.state === 'running';
  b.setAttribute('aria-pressed', String(on));
  b.classList.toggle('need', on && !running);
  const tx = document.getElementById('bootSndTx');
  if (tx) tx.textContent = !on ? 'Senyap' : running ? 'Suara aktif' : 'Ketuk untuk suara';
}

function build() {
  if (ctx) return;
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (!AC) return;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = on ? 0.9 : 0; master.connect(ctx.destination);
  // gema halus
  const dl = ctx.createDelay(1); dl.delayTime.value = 0.28; const fb = ctx.createGain(); fb.gain.value = 0.32; const wet = ctx.createGain(); wet.gain.value = 0.35;
  dl.connect(fb); fb.connect(dl); dl.connect(wet); wet.connect(master); master.__echo = dl;
  ctx.addEventListener('statechange', paintBtn);
}

function startPad() {
  if (started || !ctx || ctx.state !== 'running') return;
  started = true;
  const g = ctx.createGain(); g.gain.value = 0; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500; lp.Q.value = 2;
  [110, 164.81, 220.5, 329.6].forEach((f, i) => { const o = ctx.createOscillator(); o.type = i % 2 ? 'triangle' : 'sine'; o.frequency.value = f; o.detune.value = (i - 1.5) * 6; o.connect(lp); o.start(); });
  const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.18; lg.gain.value = 140; lfo.connect(lg); lg.connect(lp.frequency); lfo.start();
  lp.connect(g); g.connect(master); pad = { g, lp };
  g.gain.linearRampToValueAtTime(0.05, ctx.currentTime + 1.5);
}

function tone(freq, t0, dur = 0.7, vol = 0.07, type = 'sine') {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.value = freq; g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(master); g.connect(master.__echo); o.start(t0); o.stop(t0 + dur + 0.05);
}

export const sfx = {
  get enabled() { return on; },
  get running() { return !!ctx && ctx.state === 'running'; },
  init() {
    build(); paintBtn();
    const wake = async () => {
      if (!on) return; build(); if (ctx) { try { await ctx.resume(); } catch { /* abaikan */ } startPad(); paintBtn(); }
    };
    wake(); // berhasil bila browser mengizinkan
    for (const ev of ['pointerdown', 'keydown', 'touchstart']) addEventListener(ev, wake, { passive: true });
    btn()?.addEventListener('click', async (e) => {
      e.stopPropagation(); on = !on; store(on); build();
      if (ctx) { master.gain.setTargetAtTime(on ? 0.9 : 0, ctx.currentTime, 0.05); if (on) { try { await ctx.resume(); } catch { /* */ } startPad(); } }
      paintBtn();
    });
  },
  /** Dipanggil setiap kali progres berubah: pad makin terang. */
  progress(p) { if (pad && ctx) { pad.lp.frequency.setTargetAtTime(420 + p * 9, ctx.currentTime, 0.4); pad.g.gain.setTargetAtTime(0.045 + p * 0.0008, ctx.currentTime, 0.4); } },
  step(i) { if (!on || !this.running) return; tone(NOTES[Math.min(i, NOTES.length - 1)], ctx.currentTime + 0.01, 0.9, 0.06); },
  done() { if (!on || !this.running) return; const t = ctx.currentTime + 0.02; [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => tone(f, t + i * 0.085, 1.4, 0.07, 'triangle')); if (pad) pad.g.gain.setTargetAtTime(0.0001, t + 0.6, 0.5); },
  whoosh() {
    if (!on || !this.running) return;
    const n = ctx.sampleRate * 1.1, buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const s = ctx.createBufferSource(); s.buffer = buf; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.2; const g = ctx.createGain(); const t = ctx.currentTime;
    bp.frequency.setValueAtTime(250, t); bp.frequency.exponentialRampToValueAtTime(4200, t + 0.9); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.45); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
    s.connect(bp); bp.connect(g); g.connect(master); s.start(t);
  },
  /** Sembunyikan tombol suara setelah loading. */
  hideBtn() { btn()?.classList.add('hide'); },
};
