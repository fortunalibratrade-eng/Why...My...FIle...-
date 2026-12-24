import { html, setHtml } from '../core/utils.js';
import { ico } from '../components/icons.js';
import { TOOLS, CATEGORIES } from '../core/registry.js';

export function mount(root) {
  let q = '';
  function draw(keepFocus) {
    const ok = (t) => !q || `${t.title} ${t.desc}`.toLowerCase().includes(q);
    const cats = CATEGORIES.map(([id, name, sub]) => [id, name, sub, TOOLS.filter((t) => t.cat === id && ok(t))]).filter((c) => c[3].length);
    setHtml(root, html`
      <section class="card hero">
        <div class="overline">Semua Fitur</div>
        <h1>Semua alat <em>PDF</em> di satu tempat.</h1>
        <div class="rule"></div>
        <p>${TOOLS.length} fitur dalam ${CATEGORIES.length} kelompok, semuanya berjalan di browser dan memakai file dari My Files. Hasil tidak pernah menimpa file asli.</p>
      </section>
      <div class="input-field">${ico('search')}<input id="tq" type="search" placeholder="Cari fitur… (mis. gabung, kompres, watermark)" aria-label="Cari fitur" value="${q}" autocomplete="off"></div>
      ${cats.length ? html`<div class="cat-cols">${cats.map(([id, name, sub, list]) => html`
        <div class="cat-block"><div class="cat-head"><div class="overline" style="margin:0">${name}</div><small>${sub}</small></div>
        <section class="grid cat-list" aria-label="${name}">${list.map((f) => html`
          <a class="card feat-card compact" href="#${f.path}">
            <div class="feat-top"><div class="feat-num">${f.num}</div><div class="feat-ico">${ico(f.icon, { size: 18 })}</div></div>
            <h3>${f.title}${f.locked ? html` <span class="badge">${ico('lock', { size: 11 })} terkunci</span>` : ''}</h3><div class="feat-rule"></div><p>${f.desc}</p>
          </a>`)}</section></div>`)}</div>` : html`<div class="notice warn mt">${ico('info')}<span>Tidak ada fitur yang cocok dengan “${q}”.</span></div>`}
      <div class="notice mt">${ico('info')}<span><b>Batas jujur konversi di browser:</b> file Office dibuat ulang dari <i>isi</i> (teks, judul, tabel, gambar) — tata letak, font, dan gaya dokumen asli tidak dipertahankan. Format lama (.doc, .xls, .ppt) tidak dapat dibaca atau dibuat. Belum tersedia karena butuh server/mesin khusus: OCR untuk PDF scan, kunci/buka kata sandi PDF, dan redaksi permanen.</span></div>`);
    if (keepFocus) { const i = root.querySelector('#tq'); i.focus(); i.setSelectionRange(q.length, q.length); }
  }
  root.addEventListener('input', (e) => { if (e.target.id === 'tq') { q = e.target.value.trim().toLowerCase(); draw(true); } });
  draw();
}
