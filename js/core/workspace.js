/**
 * Workspace "My Files": daftar file yang sedang dikelola.
 * File disimpan sebagai referensi File (dibaca malas dari disk), bukan salinan di RAM.
 * Dengan opsi "simpan di perangkat" isinya juga ditulis ke IndexedDB.
 */
import { emit } from './events.js';
import { settings } from './settings.js';
import { fileKind, uid } from './utils.js';
import { namaUnik, splitExt } from './filename.js';
import { idbPut, idbDelete, idbClear, idbAll } from './storage.js';

/** @type {Array<{id:string,name:string,size:number,kind:string,mime:string,lastModified:number,file:File,fileHandle?:any,dirHandle?:any,added:number}>} */
export const files = [];
export const selection = new Set();
export let query = '';

export const setQuery = (q) => { query = q; emit('query', q); };
export const get = (id) => files.find((f) => f.id === id);
export const pdfs = () => files.filter((f) => f.kind === 'pdf');
export const totalSize = () => files.reduce((n, f) => n + f.size, 0);
export const buffer = (entry) => entry.file.arrayBuffer();

const keyOf = (f) => `${f.name.toLowerCase()}|${f.size}|${f.lastModified}`;
const lower = () => new Set(files.map((f) => f.name.toLowerCase()));

function persist(entry) {
  if (!settings.persist) return;
  idbPut({
    id: entry.id, name: entry.name, size: entry.size, mime: entry.mime,
    lastModified: entry.lastModified, added: entry.added, blob: entry.file,
  }).catch((e) => emit('persist-error', e));
}

async function expandZip(file) {
  const JSZip = globalThis.JSZip;
  const zip = await JSZip.loadAsync(file);
  const out = [];
  const entries = Object.values(zip.files).filter(
    (z) => !z.dir && !/(^|\/)(__MACOSX|\.DS_Store|Thumbs\.db)(\/|$)/i.test(z.name),
  );
  for (const z of entries) {
    const base = z.name.split('/').pop();
    if (!base) continue;
    const blob = await z.async('blob');
    out.push({ file: new File([blob], base, { lastModified: z.date?.getTime?.() || Date.now() }) });
  }
  return out;
}

/**
 * Tambahkan file. Duplikat identik dilewati; nama bentrok diberi akhiran _2, _3.
 * @param {{file:File, fileHandle?:any, dirHandle?:any}[]} items
 * @returns {Promise<{added:number, skipped:number, renamed:number, unzipped:number, errors:string[]}>}
 */
export async function addFiles(items) {
  const res = { added: 0, skipped: 0, renamed: 0, unzipped: 0, errors: [] };
  const ada = new Set(files.map(keyOf));
  const nama = lower();
  const queue = [...items];

  while (queue.length) {
    const it = queue.shift();
    const f = it.file;
    if (!f || !f.name) continue;

    if (settings.autoUnzip && /\.zip$/i.test(f.name) && globalThis.JSZip) {
      try {
        const inner = await expandZip(f);
        res.unzipped += 1;
        queue.push(...inner);
        continue;
      } catch {
        res.errors.push(`"${f.name}" gagal dibuka sebagai ZIP, ditambahkan apa adanya.`);
      }
    }

    if (ada.has(keyOf(f))) { res.skipped++; continue; }

    let name = f.name;
    if (nama.has(name.toLowerCase())) {
      name = namaUnik(name, nama);
      res.renamed++;
    }
    const file = name === f.name ? f : new File([f], name, { type: f.type, lastModified: f.lastModified });
    const entry = {
      id: uid(), name, size: f.size, kind: fileKind(name, f.type), mime: f.type || '',
      lastModified: f.lastModified || Date.now(), file,
      fileHandle: name === f.name ? it.fileHandle : undefined,
      dirHandle: name === f.name ? it.dirHandle : undefined,
      added: Date.now(),
    };
    files.push(entry);
    ada.add(keyOf(f));
    nama.add(name.toLowerCase());
    persist(entry);
    res.added++;
  }
  emit('files');
  return res;
}

/** Tambahkan hasil proses (bytes) sebagai file baru; nama dijamin unik. */
export async function addGenerated(name, data, mime = 'application/pdf') {
  const unik = namaUnik(name, lower());
  const file = new File([data], unik, { type: mime, lastModified: Date.now() });
  const r = await addFiles([{ file }]);
  return { name: unik, ...r };
}

export function rename(id, newName) {
  const e = get(id);
  if (!e) return;
  e.name = newName;
  e.kind = fileKind(newName, e.mime);
  e.file = new File([e.file], newName, { type: e.mime, lastModified: e.lastModified });
  persist(e);
  emit('files');
}

/** Dipakai setelah rename ke folder asli: perbarui nama, file, dan handle. */
export function replaceBacking(id, { name, file, fileHandle }) {
  const e = get(id);
  if (!e) return;
  e.name = name; e.file = file; e.fileHandle = fileHandle; e.size = file.size;
  e.kind = fileKind(name, e.mime);
  persist(e);
  emit('files');
}

export function remove(ids) {
  const set = new Set(ids);
  for (let i = files.length - 1; i >= 0; i--) {
    if (set.has(files[i].id)) {
      selection.delete(files[i].id);
      if (settings.persist) idbDelete(files[i].id).catch(() => {});
      files.splice(i, 1);
    }
  }
  emit('files');
}

export function clear() {
  files.length = 0;
  selection.clear();
  if (settings.persist) idbClear().catch(() => {});
  emit('files');
}

export function toggleSelect(id, on) {
  if (on ?? !selection.has(id)) selection.add(id); else selection.delete(id);
  emit('selection');
}
export function setSelection(ids) {
  selection.clear();
  ids.forEach((i) => selection.add(i));
  emit('selection');
}

/** Muat ulang workspace dari IndexedDB (hanya bila opsi simpan aktif). */
export async function restore() {
  if (!settings.persist) return 0;
  try {
    const rows = await idbAll();
    rows.sort((a, b) => a.added - b.added);
    for (const r of rows) {
      const file = new File([r.blob], r.name, { type: r.mime, lastModified: r.lastModified });
      files.push({
        id: r.id, name: r.name, size: file.size, kind: fileKind(r.name, r.mime), mime: r.mime || '',
        lastModified: r.lastModified, file, added: r.added,
      });
    }
    emit('files');
    return rows.length;
  } catch (e) {
    emit('persist-error', e);
    return 0;
  }
}

/** Simpan seluruh isi workspace saat ini ke IndexedDB (dipanggil saat opsi diaktifkan). */
export async function persistAll() {
  for (const e of files) await idbPut({
    id: e.id, name: e.name, size: e.size, mime: e.mime, lastModified: e.lastModified, added: e.added, blob: e.file,
  });
}
export async function wipePersisted() { await idbClear(); }

export { splitExt };
