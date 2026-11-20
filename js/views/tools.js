import { html, setHtml } from '../core/utils.js';
import { ico } from '../components/icons.js';
import { FEATURES } from '../core/features.js';

export function mount(root) {
  setHtml(root, html`
    <section class="card hero">
      <div class="overline">Pilihan Operasi</div>
      <h1>Pilih <em>fitur</em> PDF.</h1>
      <div class="rule"></div>
      <p>Semua operasi berjalan di browser dan memakai file dari My Files. Hasilnya tidak pernah menimpa file asli.</p>
    </section>
    <section class="grid grid-2">
      ${FEATURES.map((f) => html`
        <a class="card feat-card" href="#${f.path}">
          <div class="feat-top"><div class="feat-num">${f.num}</div><div class="feat-ico">${ico(f.icon, { size: 18 })}</div></div>
          <h3>${f.title}</h3><div class="feat-rule"></div><p>${f.desc}</p>
        </a>`)}
    </section>`);
}
