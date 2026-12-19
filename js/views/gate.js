/** Pembungkus fitur terkunci: tampilkan form kata sandi, lalu muat fitur aslinya. */
import { html, setHtml } from '../core/utils.js';
import { ico } from '../components/icons.js';
import { isUnlocked, unlock } from '../core/lock.js';

export function gated(root, ctx, loader, title) {
  let inner = null, dead = false;
  async function open() {
    const m = await loader();
    if (dead) return;
    root.textContent = '';
    inner = m.mount(root, ctx);
  }
  if (isUnlocked()) { open(); return () => { dead = true; if (typeof inner === 'function') inner(); }; }

  let fails = 0, wait = 0;
  setHtml(root, html`
    <section class="card hero">
      <div class="overline">Fitur Spesial</div>
      <h1>${title} <em>terkunci</em>.</h1>
      <div class="rule"></div>
      <p>Fitur ini dikunci untuk saat ini. Masukkan kunci untuk membukanya selama sesi browser ini.</p>
    </section>
    <section class="card panel" style="max-width:520px">
      <form id="gForm" novalidate>
        <div class="field"><label for="gPass">Kunci</label>
          <div class="input-field">${ico('lock')}<input id="gPass" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" aria-describedby="gErr" placeholder="Masukkan kunci…"></div></div>
        <div class="row mt"><button class="btn btn-primary" type="submit" id="gGo">${ico('lock')} Buka</button></div>
        <p class="hint mt" id="gErr" role="alert"></p>
      </form>
      <p class="hint mt">Catatan: gembok ini hanya pagar tampilan pada situs statis, bukan keamanan data.</p>
    </section>`);
  const err = root.querySelector('#gErr'), inp = root.querySelector('#gPass'), btn = root.querySelector('#gGo');
  inp.focus();
  root.querySelector('#gForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (Date.now() < wait) { err.textContent = `Tunggu ${Math.ceil((wait - Date.now()) / 1000)} detik.`; return; }
    btn.disabled = true;
    try {
      if (await unlock(inp.value)) { await open(); return; }
      fails++; wait = Date.now() + Math.min(30, 2 ** fails) * 1000;
      err.textContent = 'Kunci salah.'; inp.select();
    } catch (x) { err.textContent = x.message; }
    btn.disabled = false;
  });
  return () => { dead = true; if (typeof inner === 'function') inner(); };
}
