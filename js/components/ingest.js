import { addFiles } from '../core/workspace.js';
import { logHistory } from '../core/history.js';
import { toast } from './toast.js';

/** Masukkan item ke workspace dan tampilkan ringkasan yang jujur (termasuk yang dilewati/diganti nama). */
export async function ingest(items, { ignored = 0, folderName = '' } = {}) {
  if (!items.length) { toast(ignored ? 'Folder hanya berisi subfolder — subfolder tidak ikut diimpor.' : 'Tidak ada file untuk ditambahkan.', 'warn'); return null; }
  let r;
  try { r = await addFiles(items); }
  catch (e) { console.error(e); toast('Gagal menambahkan file.', 'err'); return null; }
  const parts = [];
  if (r.added) parts.push(`${r.added} file ditambahkan`);
  if (r.unzipped) parts.push(`${r.unzipped} ZIP diekstrak`);
  if (r.skipped) parts.push(`${r.skipped} duplikat dilewati`);
  if (r.renamed) parts.push(`${r.renamed} diganti nama (nama sama)`);
  if (ignored) parts.push(`${ignored} subfolder tidak diimpor`);
  toast(parts.join(' · ') || 'Tidak ada perubahan.', r.added ? 'ok' : 'warn');
  r.errors.forEach((m) => toast(m, 'warn'));
  if (r.added) logHistory({ op: folderName ? `Impor folder "${folderName}"` : 'Impor file', count: r.added, status: r.errors.length ? 'warn' : 'ok' });
  return r;
}
