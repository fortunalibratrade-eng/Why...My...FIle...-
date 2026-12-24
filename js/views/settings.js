import { html, setHtml, raw } from '../core/utils.js';
import { ico } from '../components/icons.js';
import { sfx } from '../core/sfx.js';
import { settings, setSetting, resetSettings, LOOK, DEFAULTS } from '../core/settings.js';
import { on } from '../core/events.js';
import * as ws from '../core/workspace.js';
import { requestPersistent } from '../core/storage.js';
import { clearHistory } from '../core/history.js';
import { PRESET_KOMPRES } from '../core/pdf-render.js';
import { confirmDialog } from '../components/confirm.js';
import { toast } from '../components/toast.js';
import { getUserGoogle, getGoogleConfig, setGoogleConfig, clearGoogleConfig } from '../core/google-config.js';
import { createDrive } from '../core/drive.js';
import { PHOTOS, saveCustom, clearCustom, clearAllCustom, hasCustom, reroll } from '../core/bgphoto.js';

const SW_COLOR = { gold: '#D1B46A', rose: '#e59cab', emerald: '#72cea0', sky: '#7db8ee', violet: '#b9a0f3', mono: '#F2EFE9' };
const SW = [
  ['lite', 'Mode hemat efek', 'Matikan blur, tekstur grain, dan animasi. Disarankan untuk perangkat lama atau baterai hemat.'],
  ['confirm', 'Konfirmasi operasi', 'Minta persetujuan sebelum menggabungkan, mengompres, memisahkan, atau mengganti nama.'],
  ['autoUnzip', 'Ekstrak ZIP otomatis', 'Saat file ZIP diimpor (mis. hasil unduh folder Google Drive), isinya diekstrak ke My Files.'],
  ['history', 'Catat riwayat', 'Simpan metadata operasi (waktu, jenis, jumlah) di browser ini. Nama dan isi file tidak dicatat.'],
  ['persist', 'Simpan My Files di perangkat', 'File disalin ke penyimpanan browser (IndexedDB) agar tetap ada setelah ditutup. Tetap hanya di perangkat ini. Mati = My Files kosong saat halaman dimuat ulang.'],
];

export function mount(root) {
  function draw() {
    setHtml(root, html`
      <section class="card hero">
        <div class="overline">Preferensi</div>
        <h1><em>Pengaturan</em> MyFile.</h1>
        <div class="rule"></div>
        <p>Pengaturan tersimpan di browser ini dan tidak dikirim ke mana pun.</p>
      </section>
      <section class="card panel" aria-labelledby="look-h">
        <div class="overline">Penampilan</div>
        <h2 id="look-h">Atur tampilan sesuka Anda</h2>
        <p class="sub">Perubahan langsung terlihat dan tersimpan di browser ini. Menu MyFile muncul saat logo di kiri atas diklik.</p>
        <div class="look-grid">
          <div class="look-row">
            <div><h4 id="lk-theme">Tema</h4><p>Obsidian gelap, alabaster terang, atau ikuti pengaturan perangkat.</p></div>
            <div class="theme-cards" role="radiogroup" aria-labelledby="lk-theme">
              ${[['dark', 'Gelap', 'tc-dark'], ['light', 'Terang', 'tc-light'], ['auto', 'Ikuti sistem', 'tc-auto']].map(([v, l, c]) => html`<label class="theme-card"><input type="radio" name="lk-theme" data-look="theme" value="${v}" ${settings.theme === v ? 'checked' : ''}><span><span class="tc-prev ${c}"></span>${l}</span></label>`)}
            </div>
          </div>
          <div class="look-row">
            <div><h4 id="lk-style">Gaya tema</h4><p>Klasik (obsidian &amp; champagne) atau <b>Glassmorphism 2.0</b>: kaca buram berlapis, tepi bercahaya, kilau yang mengikuti penunjuk, di atas foto latar.</p></div>
            <div class="style-cards" role="radiogroup" aria-labelledby="lk-style">
              ${LOOK.style.map(([v, l, h]) => html`<label class="theme-card"><input type="radio" name="lk-style" data-look="style" value="${v}" ${settings.style === v ? 'checked' : ''}><span><span class="sc-prev ${v === 'glass' ? 'sc-glass' : 'sc-classic'}"></span>${l}<small class="faint" style="font-weight:500">${h}</small></span></label>`)}
            </div>
          </div>
          <div class="look-row" id="glassOpts">
            <div><h4 id="lk-photo">Foto latar Glass 2.0</h4><p>Pilih foto berbeda untuk tema gelap &amp; terang. “Acak” memilih foto baru tiap sesi. Foto sendiri hanya disimpan di perangkat ini.</p></div>
            <div class="ph-group-wrap" style="display:grid;gap:18px;width:100%">
              ${['dark', 'light'].map((m) => html`<div class="ph-group"><h5>Tema ${m === 'dark' ? 'gelap' : 'terang'}</h5>
                <div class="ph-grid" role="radiogroup" aria-label="Foto tema ${m === 'dark' ? 'gelap' : 'terang'}">
                  ${[['random', 'Acak', ''], ...PHOTOS[m].map(([id, n]) => [id, n, id]), ['custom', 'Foto saya', ''], ['none', 'Tanpa foto', '']].map(([id, n, th]) => html`<label class="ph-opt"><input type="radio" name="ph-${m}" data-photo="${m}" value="${id}" ${settings[m === 'dark' ? 'photoDark' : 'photoLight'] === id ? 'checked' : ''}><span><i class="ph-th" ${th ? raw(`style="background-image:url('assets/bg/t-${th}.jpg')"`) : ''}>${id === 'random' ? raw('🎲') : id === 'custom' ? raw('🖼') : id === 'none' ? raw('∅') : ''}</i>${n}</span></label>`)}
                </div>
                <div class="ph-actions"><label class="btn btn-ghost btn-sm" style="cursor:pointer">Unggah foto…<input class="ph-file" type="file" accept="image/*" data-up="${m}"></label><button class="btn btn-ghost btn-sm" type="button" data-reroll="${m}">Acak ulang</button><button class="btn btn-ghost btn-sm" type="button" data-delcustom="${m}">Hapus foto saya</button><span class="hint" data-phmsg="${m}" role="status"></span></div>
              </div>`)}
              <div class="cc-row"><label class="cc-l" for="glBlur">Kekuatan kaca (blur)</label><input class="cc-range" id="glBlur" type="range" min="4" max="48" step="2" value="${settings.glassBlur}"><span class="cc-val" id="glBlurVal">${settings.glassBlur}px</span></div>
            </div>
          </div>
          <div class="look-row">
            <div><h4 id="lk-accent">Warna aksen</h4><p>Dipakai untuk tombol, sorotan, dan logo.</p></div>
            <div class="look-opts swatches" role="radiogroup" aria-labelledby="lk-accent">
              ${LOOK.accent.map(([v, l]) => html`<label class="look-opt"><input type="radio" name="lk-accent" data-look="accent" value="${v}" ${settings.accent === v ? 'checked' : ''}><span><i class="sw-dot ${v === 'custom' ? 'rainbow' : ''}" style="--sw:${SW_COLOR[v] || '#888'}"></i>${l}</span></label>`)}
            </div>
            <div class="custom-colors" id="customColors" ${settings.accent === 'custom' || settings.bgHex ? '' : ''}>
              <div class="cc-row"><label class="cc-l" for="ccAcc">Warna aksen kustom</label>
                <input class="cc-pick" id="ccAcc" type="color" value="${settings.accentHex || '#D1B46A'}" aria-label="Pilih warna aksen">
                <input class="input cc-hex" id="ccAccHex" type="text" inputmode="text" maxlength="7" spellcheck="false" value="${settings.accentHex || '#D1B46A'}" aria-label="Kode warna aksen (#RRGGBB)">
                <span class="cc-prev" aria-hidden="true"><i></i><b>Contoh tombol</b></span></div>
              <p class="faint" style="font-size:.78rem;margin:-4px 0 0">Semua warna boleh. Agar tetap terbaca, kecerahan disesuaikan otomatis (lebih terang di tema gelap, lebih gelap di tema terang); rona warna tetap pilihan Anda.</p>
              <div class="cc-row"><label class="cc-l" for="ccBg">Nuansa latar</label>
                <input class="cc-pick" id="ccBg" type="color" value="${settings.bgHex || '#3a5a9a'}" aria-label="Pilih nuansa latar">
                <input class="cc-range" id="ccBgAmt" type="range" min="0" max="45" step="1" value="${settings.bgAmt}" aria-label="Kekuatan nuansa latar">
                <span class="cc-val" id="ccBgVal">${settings.bgAmt}%</span>
                <button class="btn btn-ghost btn-sm" type="button" id="ccBgReset">Bawaan</button></div>
            </div>
          </div>
          ${[['density', 'Kepadatan', 'Seberapa lega jarak antar elemen.'], ['fs', 'Ukuran huruf', 'Memperbesar atau memperkecil seluruh teks.'], ['radius', 'Sudut', 'Ketegasan lengkung kartu dan tombol.'], ['heading', 'Huruf judul', 'Gaya tipografi judul halaman.'], ['motion', 'Animasi', 'Besar kecilnya gerak. “Mati” cocok bila mudah pusing atau perangkat lama.'], ['bg', 'Latar', 'Cahaya & tekstur halus, atau polos.'], ['sfxClick', 'Suara klik', 'Bunyi saat menekan tombol (menggulir layar tidak berbunyi). Pilih untuk mencoba.'], ['sfxCue', 'Suara khusus', 'Nada mewah saat pratinjau mulai & siap, serta saat hasil konversi selesai.']].map(([k, t, d]) => html`
          <div class="look-row">
            <div><h4 id="lk-${k}">${t}</h4><p>${d}</p></div>
            <div class="look-opts" role="radiogroup" aria-labelledby="lk-${k}">
              ${LOOK[k].map(([v, l, hint]) => html`<label class="look-opt"><input type="radio" name="lk-${k}" data-look="${k}" value="${v}" ${settings[k] === v ? 'checked' : ''}><span>${l}${hint ? html`<small>${hint}</small>` : ''}</span></label>`)}
            </div>
          </div>`)}
          <div class="look-row">
            <div><h4 id="lk-vol">Volume suara klik</h4><p>Dari kecil sampai kuat. Geser lalu lepas untuk mencoba.</p></div>
            <div class="cc-row"><span class="cc-val" aria-hidden="true">Kecil</span><input class="cc-range" id="sfxVol" type="range" min="5" max="100" step="5" value="${settings.sfxVol}" aria-labelledby="lk-vol"><span class="cc-val" aria-hidden="true">Kuat</span><span class="cc-val" id="sfxVolVal">${settings.sfxVol}%</span></div>
          </div>
        </div>
        <div class="look-preview" aria-label="Pratinjau">
          <div><h5>Pratinjau <em>MyFile</em></h5><p>Begini tampilan judul, tombol, dan lencana Anda.</p></div>
          <span class="badge badge-ok"><span class="dot"></span>Siap</span>
          <button class="btn btn-primary btn-sm" type="button" tabindex="-1">Tombol utama</button>
          <button class="btn btn-ghost btn-sm" type="button" tabindex="-1">Sekunder</button>
        </div>
        <div class="row mt"><button class="btn btn-ghost btn-sm" type="button" id="lookReset">Kembalikan penampilan bawaan</button></div>
      </section>
      <section class="card settings-card mt" aria-label="Pengaturan">
        <div class="setting-row">
          <div class="setting-info"><h4><label for="lvlSel">Tingkat kompresi bawaan</label></h4><p>Dipilih otomatis di fitur Kompres PDF.</p></div>
          <select class="input" id="lvlSel" style="width:auto">
            ${Object.entries(PRESET_KOMPRES).map(([k, v]) => html`<option value="${k}" ${settings.level === k ? 'selected' : ''}>${v.label} — ${v.ket}</option>`)}
          </select>
        </div>
        ${SW.map(([k, t, d]) => html`
          <div class="setting-row">
            <div class="setting-info"><h4 id="lbl-${k}">${t}</h4><p>${d}</p></div>
            <button class="toggle" type="button" role="switch" data-sw="${k}" aria-labelledby="lbl-${k}" aria-checked="${settings[k] ? 'true' : 'false'}"></button>
          </div>`)}
      </section>

      <section class="card panel mt" aria-labelledby="g-h">
        <h2 id="g-h">Google Drive (impor lewat link)</h2>
        <p class="sub">Agar MyFile bisa membaca folder Drive dari link, dibutuhkan <b>API key Google</b> milik Anda sendiri (gratis). Kunci disimpan hanya di browser ini. ${getGoogleConfig().fromSite ? 'Situs ini sudah membawa kunci bawaan dari pemiliknya; isi di bawah hanya bila ingin memakai kunci sendiri.' : ''}</p>
        <div class="row" style="align-items:flex-start;gap:18px">
          <div class="field" style="flex:1;min-width:260px"><label for="gKey">API key</label><input class="input mono" id="gKey" autocomplete="off" spellcheck="false" value="${getUserGoogle().apiKey}" placeholder="AIza…"></div>
          <div class="field" style="flex:1;min-width:260px"><label for="gCid">OAuth Client ID <span class="hint">(opsional — untuk folder pribadi)</span></label><input class="input mono" id="gCid" autocomplete="off" spellcheck="false" value="${getUserGoogle().clientId}" placeholder="xxxx.apps.googleusercontent.com"></div>
        </div>
        <div class="row mt"><button class="btn btn-primary" type="button" id="gSave">Simpan &amp; uji kunci</button><button class="btn btn-ghost" type="button" id="gClear">Hapus kunci</button><span class="hint" id="gMsg" role="status"></span></div>
        <details class="mt"><summary style="cursor:pointer;color:var(--gold-bright)">Cara membuat API key (±5 menit)</summary>
          <ol class="steps-list mt">
            <li>Buka <b>console.cloud.google.com</b> → buat <b>Project</b> baru.</li>
            <li><b>APIs &amp; Services → Library</b> → cari <b>Google Drive API</b> → <b>Enable</b>.</li>
            <li><b>Credentials → Create credentials → API key</b>. Salin kuncinya.</li>
            <li>Klik kunci itu → <b>Application restrictions: Websites</b> → tambahkan <code>https://USERNAME.github.io/*</code> (ganti dengan alamat situs Anda) dan <code>http://localhost:*/*</code>. Di <b>API restrictions</b>, pilih hanya <b>Google Drive API</b>.</li>
            <li>Tempel kunci di atas, lalu <b>Simpan &amp; uji kunci</b>.</li>
            <li><b>Folder pribadi?</b> Buat juga <b>OAuth consent screen</b> (External, mode Testing, tambahkan email Anda sebagai test user) dan <b>OAuth client ID → Web application</b> dengan Authorized JavaScript origins = alamat situs Anda. Tempel Client ID di atas.</li>
            <li>Agar semua pengunjung situs bisa memakai tanpa mengisi sendiri, pemilik situs menaruh kunci di <code>js/config.js</code>. Kunci API di situs statis selalu terlihat publik — itulah sebabnya pembatasan referrer + Drive API wajib.</li>
          </ol>
          <p class="hint">Hanya folder/file yang dibagikan “siapa saja yang memiliki link” yang bisa dibaca dengan API key. Dokumen Google (Docs/Sheets/Slides) diekspor ke PDF (batas ±10 MB).</p>
        </details>
      </section>

      <section class="card panel mt" aria-labelledby="data-h">
        <h2 id="data-h">Data di browser ini</h2>
        <p class="sub">MyFile menyimpan: pengaturan dan riwayat (localStorage), kunci Google yang Anda isi (localStorage), serta file di My Files hanya jika opsi simpan aktif (IndexedDB).</p>
        <div class="row">
          <button class="btn btn-ghost" type="button" id="resetSet">Atur ulang pengaturan</button>
          <button class="btn btn-ghost" type="button" id="clrHist">Hapus riwayat</button>
          <button class="btn btn-danger" type="button" id="wipe">${ico('trash')} Hapus semua data MyFile</button>
        </div>
      </section>`);
  }

  root.addEventListener('change', async (e) => {
    if (e.target.dataset?.look === 'accent' && e.target.value === 'custom' && !settings.accentHex) setSetting('accentHex', (root.querySelector('#ccAcc')?.value || '#d1b46a').toLowerCase());
    if (e.target.dataset?.look) { setSetting(e.target.dataset.look, e.target.value); if (e.target.dataset.look.startsWith('sfx')) sfx.preview(e.target.dataset.look, e.target.value); }
    if (e.target.id === 'lvlSel') setSetting('level', e.target.value);
    if (e.target.dataset?.photo && e.target.value === 'custom' && !(await hasCustom(e.target.dataset.photo))) { const mm = root.querySelector(`[data-phmsg="${e.target.dataset.photo}"]`); if (mm) mm.textContent = 'Belum ada foto Anda. Klik “Unggah foto…”.'; }
    if (e.target.dataset?.photo) setSetting(e.target.dataset.photo === 'dark' ? 'photoDark' : 'photoLight', e.target.value);
    if (e.target.dataset?.up) { const m = e.target.dataset.up, f = e.target.files?.[0], msg = root.querySelector(`[data-phmsg="${m}"]`); e.target.value = ''; if (f) saveCustom(m, f).then(() => { setSetting(m === 'dark' ? 'photoDark' : 'photoLight', 'custom'); root.querySelectorAll(`[data-photo="${m}"]`).forEach((r) => { r.checked = r.value === 'custom'; }); if (msg) msg.textContent = 'Foto dipakai ✓'; }).catch((er) => { if (msg) msg.textContent = er.message; }); }
    if (e.target.id === 'sfxVol') { setSetting('sfxVol', +e.target.value); sfx.preview('sfxVol'); }
  });

  // warna kustom: berlaku langsung saat memilih/menggeser
  const HEX = /^#[0-9a-fA-F]{6}$/;
  const setAcc = (hx) => { setSetting('accentHex', hx.toLowerCase()); if (settings.accent !== 'custom') { setSetting('accent', 'custom'); root.querySelectorAll('[data-look="accent"]').forEach((r) => { r.checked = r.value === 'custom'; }); } };
  root.addEventListener('input', (e) => {
    const id = e.target.id;
    if (id === 'ccAcc') { setAcc(e.target.value); const h = root.querySelector('#ccAccHex'); if (h) h.value = e.target.value.toUpperCase(); }
    else if (id === 'ccAccHex') { let x = e.target.value.trim(); if (x && x[0] !== '#') x = '#' + x; if (HEX.test(x)) { setAcc(x); const p = root.querySelector('#ccAcc'); if (p) p.value = x.toLowerCase(); } }
    else if (id === 'ccBg') { setSetting('bgHex', e.target.value.toLowerCase()); if (!+settings.bgAmt) { setSetting('bgAmt', 18); root.querySelector('#ccBgAmt').value = 18; root.querySelector('#ccBgVal').textContent = '18%'; } }
    else if (id === 'ccBgAmt') { setSetting('bgAmt', +e.target.value); root.querySelector('#ccBgVal').textContent = e.target.value + '%'; if (!settings.bgHex) { setSetting('bgHex', root.querySelector('#ccBg').value); } }
    else if (id === 'glBlur') { setSetting('glassBlur', +e.target.value); root.querySelector('#glBlurVal').textContent = e.target.value + 'px'; }
    else if (id === 'sfxVol') { root.querySelector('#sfxVolVal').textContent = e.target.value + '%'; }
  });
  root.addEventListener('click', (e) => { if (e.target.closest('#ccBgReset')) { setSetting('bgHex', ''); setSetting('bgAmt', 18); root.querySelector('#ccBgAmt').value = 18; root.querySelector('#ccBgVal').textContent = '18%'; } });

  root.addEventListener('click', async (e) => {
    const rr = e.target.closest('[data-reroll]');
    if (rr) { const m = rr.dataset.reroll; setSetting(m === 'dark' ? 'photoDark' : 'photoLight', 'random'); root.querySelectorAll(`[data-photo="${m}"]`).forEach((r) => { r.checked = r.value === 'random'; }); reroll(m); return; }
    const dc = e.target.closest('[data-delcustom]');
    if (dc) { const m = dc.dataset.delcustom; await clearCustom(m); const k = m === 'dark' ? 'photoDark' : 'photoLight'; if (settings[k] === 'custom') { setSetting(k, 'random'); root.querySelectorAll(`[data-photo="${m}"]`).forEach((r) => { r.checked = r.value === 'random'; }); } toast('Foto Anda dihapus dari perangkat ini.'); return; }
    const sw = e.target.closest('[data-sw]');
    if (sw) {
      const k = sw.dataset.sw, on = !settings[k];
      if (k === 'persist') {
        if (on) {
          try { await ws.persistAll(); await requestPersistent(); }
          catch { toast('Penyimpanan browser penuh atau diblokir. Opsi tidak diaktifkan.', 'err'); return; }
        } else if (ws.files.length) {
          if (!(await confirmDialog({ title: 'Matikan penyimpanan?', body: 'Salinan file di penyimpanan browser akan dihapus. File yang sedang tampil di My Files tetap ada sampai halaman dimuat ulang.', okText: 'Matikan', danger: true }))) return;
          await ws.wipePersisted().catch(() => {});
        } else { await ws.wipePersisted().catch(() => {}); }
      }
      setSetting(k, on);
      draw();
      return;
    }
    if (e.target.closest('#gSave')) {
      const msg = root.querySelector('#gMsg');
      setGoogleConfig({ apiKey: root.querySelector('#gKey').value, clientId: root.querySelector('#gCid').value });
      const k = getGoogleConfig();
      if (!k.apiKey) { msg.textContent = 'Tersimpan (tanpa API key).'; return; }
      msg.textContent = 'Menguji…';
      try { await createDrive({ apiKey: k.apiKey, retries: 0 }).ping(); msg.textContent = 'Kunci berfungsi ✓'; toast('Kunci Google berfungsi.'); }
      catch (err) { msg.textContent = err.message + (err.detail ? ` [${err.detail}]` : ''); }
      return;
    }
    if (e.target.closest('#gClear')) { clearGoogleConfig(); draw(); toast('Kunci Google dihapus dari browser ini.'); return; }
    if (e.target.closest('#lookReset')) { for (const k of [...Object.keys(LOOK), 'theme', 'photoDark', 'photoLight', 'glassBlur']) setSetting(k, DEFAULTS[k]); draw(); toast('Penampilan dikembalikan ke bawaan.'); return; }
    if (e.target.closest('#resetSet')) { resetSettings(); draw(); toast('Pengaturan dikembalikan ke bawaan.'); }
    if (e.target.closest('#clrHist')) { clearHistory(); toast('Riwayat dihapus.'); }
    if (e.target.closest('#wipe')) {
      if (!(await confirmDialog({ title: 'Hapus semua data MyFile?', body: 'Pengaturan, riwayat, dan salinan file tersimpan akan dihapus, dan My Files dikosongkan. File asli di perangkat Anda tidak tersentuh.', okText: 'Hapus semua', danger: true }))) return;
      await ws.wipePersisted().catch(() => {}); await clearAllCustom().catch(() => {});
      try { localStorage.removeItem('myfile.settings'); localStorage.removeItem('myfile.history'); clearGoogleConfig(); } catch { /* abaikan */ }
      ws.clear(); clearHistory(); resetSettings(); draw();
      toast('Semua data MyFile dihapus.');
    }
  });

  const off = on('settings', ({ key } = {}) => {
    if (key !== 'theme') return;
    root.querySelectorAll('[data-look="theme"]').forEach((r) => { r.checked = r.value === settings.theme; });
  });
  draw();
  return off;
}
