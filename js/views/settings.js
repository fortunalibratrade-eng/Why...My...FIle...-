import { html, setHtml, raw } from '../core/utils.js';
import { ico } from '../components/icons.js';
import { settings, setSetting, resetSettings } from '../core/settings.js';
import * as ws from '../core/workspace.js';
import { requestPersistent } from '../core/storage.js';
import { clearHistory } from '../core/history.js';
import { PRESET_KOMPRES } from '../core/pdf-render.js';
import { confirmDialog } from '../components/confirm.js';
import { toast } from '../components/toast.js';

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
      <section class="card settings-card" aria-label="Pengaturan">
        <div class="setting-row">
          <div class="setting-info"><h4><label for="themeSel">Tema</label></h4><p>Noir dengan aksen champagne, kertas krem, atau ikuti sistem.</p></div>
          <select class="input" id="themeSel" style="width:auto">
            ${[['dark', 'Gelap'], ['light', 'Terang'], ['auto', 'Ikuti sistem']].map(([v, l]) => html`<option value="${v}" ${settings.theme === v ? 'selected' : ''}>${l}</option>`)}
          </select>
        </div>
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

      <section class="card panel mt" aria-labelledby="data-h">
        <h2 id="data-h">Data di browser ini</h2>
        <p class="sub">MyFile menyimpan: pengaturan dan riwayat (localStorage), serta file di My Files hanya jika opsi simpan aktif (IndexedDB).</p>
        <div class="row">
          <button class="btn btn-ghost" type="button" id="resetSet">Atur ulang pengaturan</button>
          <button class="btn btn-ghost" type="button" id="clrHist">Hapus riwayat</button>
          <button class="btn btn-danger" type="button" id="wipe">${ico('trash')} Hapus semua data MyFile</button>
        </div>
      </section>`);
  }

  root.addEventListener('change', (e) => {
    if (e.target.id === 'themeSel') setSetting('theme', e.target.value);
    if (e.target.id === 'lvlSel') setSetting('level', e.target.value);
  });

  root.addEventListener('click', async (e) => {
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
    if (e.target.closest('#resetSet')) { resetSettings(); draw(); toast('Pengaturan dikembalikan ke bawaan.'); }
    if (e.target.closest('#clrHist')) { clearHistory(); toast('Riwayat dihapus.'); }
    if (e.target.closest('#wipe')) {
      if (!(await confirmDialog({ title: 'Hapus semua data MyFile?', body: 'Pengaturan, riwayat, dan salinan file tersimpan akan dihapus, dan My Files dikosongkan. File asli di perangkat Anda tidak tersentuh.', okText: 'Hapus semua', danger: true }))) return;
      await ws.wipePersisted().catch(() => {});
      try { localStorage.removeItem('myfile.settings'); localStorage.removeItem('myfile.history'); } catch { /* abaikan */ }
      ws.clear(); clearHistory(); resetSettings(); draw();
      toast('Semua data MyFile dihapus.');
    }
  });

  draw();
}
