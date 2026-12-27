import { html, setHtml, formatBytes, tick } from '../core/utils.js';
import { ico } from '../components/icons.js';
import { mountSelector } from '../components/selector.js';
import { renderResults } from '../components/results.js';
import { mountPreview } from '../components/preview.js';
import { createProgress } from '../components/progress.js';
import { askConfirm } from '../components/confirm.js';
import { toast } from '../components/toast.js';
import { kompresStruktur } from '../core/pdf-ops.js';
import { kompresGambar, PRESET_KOMPRES } from '../core/pdf-render.js';
import { buffer, files } from '../core/workspace.js';
import { splitExt, namaUnik } from '../core/filename.js';
import { settings } from '../core/settings.js';
import { logHistory } from '../core/history.js';
import { sizeWarning, errMsg } from './common.js';

export function mount(root) {
  let mode = 'gambar';
  setHtml(root, html`
    <section class="card hero pl-a">
      <div class="overline">Fitur 03</div>
      <h1><em>Kompres</em> PDF.</h1>
      <div class="rule"></div>
      <p>Perkecil ukuran PDF. File asli tidak ditimpa; hasil diberi akhiran <span class="mono">_compressed.pdf</span>, dan hasil yang tidak lebih kecil dari aslinya tidak ditawarkan.</p>
    </section>
    <section class="card panel pl-b" aria-labelledby="c1">
      <div class="step-head"><span class="step-num">LANGKAH 01</span></div>
      <h2 id="c1">Pilih PDF</h2>
      <div class="mt" id="sel"></div>
    </section>
    <section class="card panel pl-c" aria-labelledby="c2">
      <div class="step-head"><span class="step-num">LANGKAH 02</span></div>
      <h2 id="c2">Metode &amp; tingkat kompresi</h2>
      <fieldset style="border:none" class="mt"><legend class="label" style="margin-bottom:10px">Metode</legend>
        <div class="opts">
          <label class="opt"><input type="radio" name="mode" value="gambar" checked><span><b>Kompres gambar</b><small>Tiap halaman dijadikan gambar JPEG. Paling kecil, cocok untuk scan/foto. Teks tidak bisa dicari atau diseleksi.</small></span></label>
          <label class="opt"><input type="radio" name="mode" value="struktur"><span><b>Pertahankan teks</b><small>Hanya merapikan struktur PDF. Teks tetap bisa dicari, tetapi hasilnya sering hanya sedikit lebih kecil.</small></span></label>
        </div>
      </fieldset>
      <fieldset style="border:none;margin-top:20px" id="lvlSet"><legend class="label" style="margin-bottom:10px">Tingkat (metode gambar)</legend>
        <div class="opts">
          ${Object.entries(PRESET_KOMPRES).map(([k, v]) => html`<label class="opt"><input type="radio" name="lvl" value="${k}" ${settings.level === k ? 'checked' : ''}><span><b>${v.label}</b><small>${v.ket}</small></span></label>`)}
        </div>
      </fieldset>
      <div id="warn" class="mt"></div>
      <div id="prog" style="margin-top:18px"></div>
      <div class="row mt"><button class="btn btn-primary" type="button" id="run">${ico('compress')} Kompres</button><button class="btn btn-ghost" type="button" id="cancel" hidden>Batal</button><span class="hint" id="sum" aria-live="polite"></span></div>
      <p class="hint mt" id="err" role="alert"></p>
    </section>
    <section class="card panel pl-d" aria-labelledby="k3">
      <div class="step-head"><span class="step-num">PRATINJAU</span></div>
      <h2 id="k3">Hasil / Pratinjau</h2>
      <div id="pv" class="mt"></div>
    </section>
    <section class="card panel pl-e" aria-labelledby="k4">
      <div class="step-head"><span class="step-num">HASIL AKHIR</span></div>
      <h2 id="k4">Hasil akhir</h2>
      <p class="hint pl-ehint">File hasil dan tombol unduh muncul di sini setelah proses selesai.</p>
      <div id="sumTbl" class="mt"></div>
      <div id="out" class="mt"></div>
    </section>`);

  const $ = (s) => root.querySelector(s);
  const prog = createProgress($('#prog'));
  const pv = mountPreview($('#pv'), {
    title: 'Pratinjau kompresi',
    getJob() {
      const items = sel?.items() || [];
      if (!items.length) return null;
      const f = items[0];
      const lvl = root.querySelector('input[name="lvl"]:checked')?.value || 'ebook';
      return {
        input: f, manual: true,
        note: 'Pratinjau mengompres file pertama saja, agar Anda bisa menilai kualitas dan ukurannya.',
        run: async (signal) => {
          const buf = await buffer(f);
          const bytes = mode === 'gambar' ? await kompresGambar(buf, f.name, PRESET_KOMPRES[lvl], { signal }) : await kompresStruktur(buf, f.name);
          const hemat = Math.round((1 - bytes.byteLength / f.size) * 100);
          return [{ name: f.name.replace(/\.pdf$/i, '') + '_compressed.pdf', bytes, meta: bytes.byteLength < f.size ? `${formatBytes(f.size)} → ${formatBytes(bytes.byteLength)} (−${hemat}%)` : 'tidak lebih kecil dari aslinya' }];
        },
      };
    },
  });
  let sel = null; // diisi setelah mountSelector (onChange sudah dipanggil sekali selama mount)
  sel = mountSelector($('#sel'), { verbRentang: 'Mengompres', onChange });

  function onChange() {
    if (!sel) return;
    const items = sel.items();
    $('#sum').textContent = items.length ? `${items.length} file · ${formatBytes(items.reduce((n, f) => n + f.size, 0))}` : 'Belum ada file dipilih';
    $('#run').disabled = !items.length;
    pv.invalidate();
    const w = sizeWarning(items);
    setHtml($('#warn'), w ? html`<div class="notice warn">${ico('alert')}<span>${w}</span></div>` : '');
  }
  onChange();

  root.addEventListener('change', (e) => {
    if (e.target.name === 'mode' || e.target.name === 'lvl') pv.invalidate();
    if (e.target.name === 'mode') { mode = e.target.value; $('#lvlSet').style.opacity = mode === 'gambar' ? '1' : '.45'; $('#lvlSet').disabled = mode !== 'gambar'; }
  });

  $('#run').addEventListener('click', async () => {
    const items = sel.items();
    $('#err').textContent = '';
    if (!items.length) return;
    const lvl = root.querySelector('input[name="lvl"]:checked')?.value || 'ebook';
    if (!(await askConfirm({ title: `Kompres ${items.length} PDF?`, body: mode === 'gambar' ? 'Halaman diubah menjadi gambar JPEG; teks tidak akan bisa diseleksi atau dicari pada hasilnya. File asli tidak diubah.' : 'File asli tidak diubah.', okText: 'Kompres' }))) return;

    const btn = $('#run'); btn.disabled = true;
    const outputs = [], rows = [], dipakai = new Set(files.map((f) => f.name.toLowerCase()));
    const ac = new AbortController();
    const cancel = $('#cancel'); cancel.hidden = false; cancel.onclick = () => ac.abort();
    for (let i = 0; i < items.length; i++) {
      if (ac.signal.aborted) break;
      const f = items[i];
      const base = (p, l) => prog.set((i + p) / items.length, `${i + 1}/${items.length} · ${f.name}${l ? ' · ' + l : ''}`);
      base(0);
      await tick();
      try {
        const buf = await buffer(f);
        const bytes = mode === 'gambar'
          ? await kompresGambar(buf, f.name, PRESET_KOMPRES[lvl], { onProgress: base, signal: ac.signal })
          : await kompresStruktur(buf, f.name);
        const hemat = 1 - bytes.byteLength / f.size;
        if (bytes.byteLength < f.size) {
          const { stem } = splitExt(f.name);
          const nama = namaUnik(`${stem}_compressed.pdf`, dipakai); dipakai.add(nama.toLowerCase());
          outputs.push({ name: nama, bytes, meta: `${formatBytes(f.size)} → ${formatBytes(bytes.byteLength)} (−${Math.round(hemat * 100)}%)` });
          rows.push({ f, sesudah: bytes.byteLength, status: 'ok' });
        } else {
          rows.push({ f, sesudah: bytes.byteLength, status: 'same' });
        }
      } catch (e) {
        if (ac.signal.aborted) break;
        rows.push({ f, status: 'err', pesan: errMsg(e) });
      }
    }
    prog.hide(); cancel.hidden = true;
    if (ac.signal.aborted) toast('Dibatalkan. Hasil yang sudah selesai tetap ditampilkan.', 'warn');

    const ok = rows.filter((r) => r.status === 'ok').length, gagal = rows.filter((r) => r.status === 'err').length;
    setHtml($('#sumTbl'), html`<section class="card panel"><div class="overline">Ringkasan</div>
      <div class="tbl-wrap mt"><table class="file-table">
        <thead><tr><th scope="col">Nama</th><th scope="col" class="num">Sebelum</th><th scope="col" class="num">Sesudah</th><th scope="col" class="num">Hemat</th><th scope="col">Status</th></tr></thead>
        <tbody>${rows.map((r) => html`<tr>
          <td><span class="name">${r.f.name}</span></td>
          <td class="mono num">${formatBytes(r.f.size)}</td>
          <td class="mono num">${r.sesudah ? formatBytes(r.sesudah) : '—'}</td>
          <td class="mono num">${r.status === 'ok' ? '−' + Math.round((1 - r.sesudah / r.f.size) * 100) + '%' : '—'}</td>
          <td>${r.status === 'ok' ? html`<span class="badge badge-ok"><span class="dot"></span>Lebih kecil</span>`
            : r.status === 'same' ? html`<span class="badge badge-warn" title="Hasil tidak lebih kecil dari aslinya, jadi tidak ditawarkan.">Tidak lebih kecil</span>`
            : html`<span class="badge badge-err" title="${r.pesan}">Gagal</span>`}${r.status === 'err' ? html`<div class="hint">${r.pesan}</div>` : ''}</td></tr>`)}</tbody></table></div>
      ${rows.some((r) => r.status === 'same') ? html`<p class="hint mt">Untuk file “Tidak lebih kecil”, PDF-nya sudah efisien atau hampir seluruhnya teks. Coba metode lain atau tingkat lebih tinggi.</p>` : ''}
    </section>`);
    renderResults($('#out'), outputs, { zipName: 'pdf_compressed.zip' });
    logHistory({ op: 'Kompres PDF', count: items.length, status: gagal ? 'warn' : ok ? 'ok' : 'warn', note: `${ok} lebih kecil${gagal ? `, ${gagal} gagal` : ''}` });
    toast(ok ? `${ok} dari ${items.length} file berhasil diperkecil.` : 'Tidak ada hasil yang lebih kecil dari aslinya.', ok ? 'ok' : 'warn');
    btn.disabled = false; onChange();
  });

  return () => { pv.destroy(); sel.destroy(); };
}
