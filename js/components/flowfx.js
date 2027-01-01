// Efek visual Alur berantai: air di tiap kotak (kanvas, mesin liquid.js) + pipa SVG ortogonal antar kotak.
// Kontrak DOM dipertahankan: .fl-node[data-n][data-s][--p], atribut baru data-lv (level air 0..1, ±10×/detik).
import { Liquid, paletteFrom, rgbOf, addActor, removeActor, wake, motionOff } from './liquid.js';

const NS = 'http://www.w3.org/2000/svg';
const run0 = (n) => n.dataset.s === 'run' || n.dataset.s === 'warn';
const el = (n, a = {}) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); return e; };
const WARN = [250, 204, 21];

/** Jalur siku-siku dengan sudut membulat dari daftar titik. */
export function orthoRounded(pts, r = 10) {
  if (pts.length < 2) return '';
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const [px, py] = pts[i - 1], [cx, cy] = pts[i], [nx, ny] = pts[i + 1];
    const l1 = Math.hypot(cx - px, cy - py), l2 = Math.hypot(nx - cx, ny - cy), rr = Math.min(r, l1 / 2, l2 / 2);
    if (rr < 0.5) { d += `L${cx} ${cy}`; continue; }
    const ax = cx + ((px - cx) / l1) * rr, ay = cy + ((py - cy) / l1) * rr, bx = cx + ((nx - cx) / l2) * rr, by = cy + ((ny - cy) / l2) * rr;
    d += `L${ax.toFixed(1)} ${ay.toFixed(1)}Q${cx} ${cy} ${bx.toFixed(1)} ${by.toFixed(1)}`;
  }
  const L = pts[pts.length - 1]; return d + `L${L[0]} ${L[1]}`;
}

/** Hubungkan efek ke host (#pipe). Dipanggil ulang setiap draw() — instance lama dibuang lewat destroy(). */
export function bindFlow(host) {
  const flow = host.querySelector('#flow'); if (!flow) return null;
  const nodes = [...flow.querySelectorAll('.fl-node')];
  const actors = [], obs = [];
  let dead = false;

  /* ---------- air per kotak ---------- */
  for (const n of nodes) {
    const cv = n.querySelector('canvas.fl-cv'); if (!cv) continue;
    const eng = new Liquid(cv, { orient: 'v' });
    const S = { level: 0, lv: 0, vis: true, cg: 0, s: 'idle', pal: null, palS: '', tLv: 0, lastPct: -1, wasDone: false };
    const rig = n.closest('.fl-rig'), pct = n.querySelector('.fl-pct');
    const palette = () => {
      const cs = getComputedStyle(n), wc = rgbOf(cs.getPropertyValue('--wc').trim() || '#5fd39a'), wd = rgbOf(cs.getPropertyValue('--wd').trim() || '#1f8f5b');
      S.pal = paletteFrom(wc, wd); S.palS = n.dataset.s;
    };
    const act = {
      update(dt, t) {
        if (dead || !n.isConnected) { removeActor(act); return false; }
        if (!S.vis && !run0(n)) return false;
        if (cv.width < 4 && !eng.resize()) return true;
        const s = n.dataset.s || 'idle', run = s === 'run' || s === 'warn';
        if (S.palS !== s || !S.pal) palette();
        if (rig && rig.dataset.s !== s) rig.dataset.s = s;
        const p = parseFloat(n.style.getPropertyValue('--p')) || 0, inst = n.style.getPropertyValue('--dur') === '0s' || motionOff();
        let target = s === 'idle' ? 0 : p;
        if (run && n.dataset.creep) { S.cg = Math.max(S.cg, p); S.cg += (0.92 - S.cg) * Math.min(1, dt * 0.13); target = Math.max(target, S.cg); } else if (!run) S.cg = 0;
        if (s === 'err') target = S.level; // gagal: air berhenti di tempat
        const before = S.level;
        if (inst || s === 'idle') { S.level = target; S.lv = 0; }
        else { // pegas teredam kritis: naik mulus tanpa patah, tanpa lonjakan kecepatan
          const k = s === 'done' ? 70 : 42, c = 2 * Math.sqrt(k);
          S.lv += ((target - S.level) * k - c * S.lv) * dt; S.level += S.lv * dt;
          if (S.level < 0) { S.level = 0; S.lv = 0; }
          if (Math.abs(S.level - target) < 0.0015 && Math.abs(S.lv) < 0.01) { S.level = target; S.lv = 0; }
        }
        const pouring = !inst && (run || (s === 'done' && S.level < 0.985)) && S.level < 0.995;
        if (s === 'done' && !S.wasDone && !inst) { eng.splash(0.5, 230, false, S.level); }
        S.wasDone = s === 'done';
        if (s === 'idle') eng.reset();
        if (!motionOff()) eng.step(dt, S.level, pouring, s === 'warn', 0, 0, t); else { eng.hs.fill(0); eng.vs.fill(0); }
        eng.render(S.level, S.pal, t, s === 'warn');
        S.tLv += dt; if (S.tLv > 0.1) { S.tLv = 0; n.dataset.lv = S.level.toFixed(2); const pc = Math.round(S.level * 100); if (pct && pc !== S.lastPct) { S.lastPct = pc; pct.textContent = s === 'idle' || s === 'err' ? '' : pc + '%'; } }
        return pouring || run || Math.abs(S.level - before) > 0.0005 || eng.awake() || (S.cg > 0 && run);
      },
    };
    actors.push(act); addActor(act);
    const wk = () => wake();
    const mo = new MutationObserver(wk); mo.observe(n, { attributes: true, attributeFilter: ['data-s', 'style', 'data-creep'] }); obs.push(mo);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => { eng.resize(); wk(); }) : null; ro?.observe(n); obs.push({ disconnect: () => ro?.disconnect() });
    if (typeof IntersectionObserver !== 'undefined') { const io = new IntersectionObserver((es) => { S.vis = es[es.length - 1].isIntersecting; if (S.vis) wk(); }); io.observe(n); obs.push(io); }
    n.addEventListener('pointerdown', (e) => {
      if (motionOff()) return; const r = n.getBoundingClientRect();
      eng.splash(Math.min(0.95, Math.max(0.05, (e.clientX - r.left) / r.width)), 170, false, Math.max(0.15, S.level)); wk();
    });
  }

  /* ---------- pipa ---------- */
  const svg = el('svg', { class: 'fl-pipes', 'aria-hidden': 'true' });
  const defs = el('defs');
  for (const [id, c] of [['i', 'var(--text-2)'], ['a', 'var(--wc-ok, #5fd39a)'], ['w', '#facc15']]) {
    const m = el('marker', { id: 'flh-' + id, viewBox: '0 0 10 10', refX: '8', refY: '5', markerWidth: '7', markerHeight: '7', orient: 'auto-start-reverse' });
    m.appendChild(el('path', { d: 'M1 1L9 5L1 9z', fill: c })); defs.appendChild(m);
  }
  svg.appendChild(defs); flow.prepend(svg);
  const cells = [...flow.querySelectorAll(':scope > .fl-cell')], add = flow.querySelector('.fl-addwrap');
  const pipes = [];
  const mkPipe = (i, dormant) => {
    const g = el('g', { class: 'pp fl-arrow' + (dormant ? ' dormant' : ''), 'data-a': dormant ? 'end' : i });
    const ch = el('path', { class: 'pp-ch' }), gd = el('path', { class: 'pp-gd' }), fl = el('path', { class: 'pp-fl' });
    g.append(ch, gd, fl); svg.appendChild(g);
    const P = { dormant, g, ch, gd, fl, state: 'idle', t: 0, packets: [], warn: false, len: 0 };
    pipes.push(P); return P;
  };
  for (let i = 0; i < cells.length - 1; i++) mkPipe(i, false);
  if (add && cells.length) mkPipe(cells.length - 1, true); // pipa putus-putus SELESAI → ＋

  const geom = () => {
    if (dead) return;
    const fr = flow.getBoundingClientRect(); if (fr.width < 10) return;
    svg.setAttribute('width', fr.width); svg.setAttribute('height', fr.height);
    const ends = cells.map((c) => { const r = c.getBoundingClientRect(), nd = c.querySelector('.fl-node'), h = nd ? nd.offsetHeight : 70; return { l: r.left - fr.left, r: r.right - fr.left, y: r.top - fr.top + h / 2, b: r.bottom - fr.top, t: r.top - fr.top }; });
    if (add) { const r = add.querySelector('.fl-add').getBoundingClientRect(); ends.push({ l: r.left - fr.left, r: r.right - fr.left, y: r.top - fr.top + r.height / 2, b: r.bottom - fr.top, t: r.top - fr.top }); }
    pipes.forEach((P, k) => {
      const a = ends[k], b = ends[k + 1]; if (!a || !b) return;
      const x1 = a.r, y1 = a.y, x2 = b.l, y2 = b.y; let pts;
      if (Math.abs(y2 - y1) < 8) pts = [[x1, y1], [x2, y1]];
      else { const yc = Math.round(a.b + (b.t - a.b) / 2 + 0), xa = x1 + 15, xb = x2 - 15; pts = [[x1, y1], [xa, y1], [xa, yc], [xb, yc], [xb, y2], [x2, y2]]; }
      const d = orthoRounded(pts, 11); P.ch.setAttribute('d', d); P.gd.setAttribute('d', d); P.fl.setAttribute('d', d);
      try { P.len = P.fl.getTotalLength(); } catch { P.len = 0; }
    });
  };
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => geom()) : null; ro?.observe(flow);
  requestAnimationFrame(geom); setTimeout(geom, 250);
  const onWin = () => geom(); window.addEventListener('resize', onWin);

  // paket (bola) yang berjalan di pipa aktif
  const pk = {
    update(dt) {
      if (dead || !flow.isConnected) { removeActor(pk); return false; }
      let busy = false;
      for (const P of pipes) {
        if (P.state !== 'active' || !P.len) continue;
        busy = true; P.t += dt * 1.2;
        if (!P.packets.length) for (let q = 0; q < 4; q++) { const c = el('circle', { class: 'pp-pk', r: q === 0 ? 4 : 3 }); P.g.appendChild(c); P.packets.push(c); }
        P.packets.forEach((c, q) => { const r0 = (((P.t + q * 0.22) % 1) + 1) % 1, u = r0 * r0 * (3 - 2 * r0) * 0.6 + r0 * 0.4, pt = P.fl.getPointAtLength(u * P.len); c.setAttribute('cx', pt.x); c.setAttribute('cy', pt.y); c.setAttribute('opacity', (Math.sin(u * Math.PI) * 0.95).toFixed(2)); });
      }
      return busy;
    },
  };
  addActor(pk);

  const api = {
    geom,
    /** Ubah status pipa i: 'idle' | 'active' | 'done'. warn=true memakai warna kuning. */
    pipe(i, state, warn = false) {
      const P = pipes[i]; if (!P || P.dormant) return; P.state = state; P.warn = warn;
      P.g.classList.toggle('active', state === 'active'); P.g.classList.toggle('warn', warn && state !== 'idle');
      P.g.classList.toggle('on', state === 'done');
      const mk = state === 'idle' ? 'i' : warn ? 'w' : 'a';
      P.fl.setAttribute('marker-end', state === 'idle' ? '' : `url(#flh-${mk})`); P.gd.setAttribute('marker-end', state === 'idle' ? `url(#flh-i)` : '');
      if (state !== 'active') { P.packets.forEach((c) => c.remove()); P.packets = []; P.t = 0; }
      geom(); wake();
    },
    destroy() { dead = true; actors.forEach(removeActor); removeActor(pk); obs.forEach((o) => o.disconnect()); ro?.disconnect(); window.removeEventListener('resize', onWin); svg.remove(); },
  };
  return api;
}
