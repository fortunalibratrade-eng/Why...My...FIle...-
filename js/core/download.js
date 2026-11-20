/** Unduh Blob, simpan ke folder (File System Access API), dan bangun ZIP. */

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export const pdfBlob = (bytes) => new Blob([bytes], { type: 'application/pdf' });

export const supportsFolderAccess = () => typeof window.showDirectoryPicker === 'function';

/** Tulis satu file ke folder terpilih. Tidak pernah menimpa: pemanggil memberi nama unik. */
export async function writeToDir(dirHandle, name, data) {
  const fh = await dirHandle.getFileHandle(name, { create: true });
  const w = await fh.createWritable();
  try { await w.write(data); } finally { await w.close(); }
  return fh;
}

/**
 * ZIP di memori memakai JSZip (dibundel lokal). PDF sudah terkompresi -> STORE (cepat).
 * @param {{path:string, data:Uint8Array|Blob|ArrayBuffer}[]} entries
 */
export async function buildZip(entries, onProgress) {
  const JSZip = globalThis.JSZip;
  if (!JSZip) throw new Error('JSZip belum dimuat.');
  const zip = new JSZip();
  for (const e of entries) zip.file(e.path, e.data, { binary: true });
  return zip.generateAsync(
    { type: 'blob', compression: 'STORE', streamFiles: true },
    onProgress ? (m) => onProgress(m.percent) : undefined,
  );
}
