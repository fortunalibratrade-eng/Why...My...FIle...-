/** Sumber file: pemilih file, pemilih folder, drag & drop (termasuk folder). Hanya lokal. */

export const supportsFolderAccess = () => typeof window.showDirectoryPicker === 'function';

function pickViaInput({ multiple = true, accept = '', directory = false } = {}) {
  return new Promise((resolve) => {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.multiple = multiple || directory;
    if (accept) inp.accept = accept;
    if (directory) inp.webkitdirectory = true;
    inp.hidden = true;
    document.body.appendChild(inp);
    let done = false;
    const finish = (v) => { if (done) return; done = true; inp.remove(); resolve(v); };
    inp.addEventListener('change', () => finish([...inp.files]));
    inp.addEventListener('cancel', () => finish([]));
    inp.click();
  });
}

export async function pickFiles(opts) {
  return (await pickViaInput(opts)).map((file) => ({ file }));
}

/** Baca file tingkat-atas sebuah folder (sama seperti skrip aslinya: tanpa subfolder). */
export async function readDirHandle(dirHandle) {
  const items = [];
  let ignored = 0;
  for await (const [, h] of dirHandle.entries()) {
    if (h.kind === 'file') items.push({ file: await h.getFile(), fileHandle: h, dirHandle });
    else ignored++;
  }
  return { items, ignored, folderName: dirHandle.name };
}

/** @returns {{items:{file:File,fileHandle?:any,dirHandle?:any}[], ignored:number, folderName?:string}} */
export async function pickFolder() {
  if (supportsFolderAccess()) {
    try {
      const dir = await window.showDirectoryPicker({ id: 'myfile', mode: 'read' });
      return await readDirHandle(dir);
    } catch (e) {
      if (e?.name === 'AbortError') return { items: [], ignored: 0 };
      throw e;
    }
  }
  const all = await pickViaInput({ directory: true });
  const top = all.filter((f) => (f.webkitRelativePath.match(/\//g) || []).length === 1);
  return {
    items: top.map((file) => ({ file })),
    ignored: all.length - top.length,
    folderName: all[0]?.webkitRelativePath.split('/')[0],
  };
}

async function readEntries(entry) {
  const out = [];
  const reader = entry.createReader();
  for (;;) {
    const batch = await new Promise((res, rej) => reader.readEntries(res, rej));
    if (!batch.length) break;
    out.push(...batch);
  }
  return out;
}

/** Baca hasil drop. Item harus diambil SINKRON dari DataTransfer sebelum await apa pun. */
export async function fromDataTransfer(dt) {
  const tasks = [...dt.items].filter((i) => i.kind === 'file').map((item) => ({
    entry: item.webkitGetAsEntry?.(),
    handle: item.getAsFileSystemHandle?.(),
    file: item.getAsFile(),
  }));
  const items = [];
  let ignored = 0;
  for (const t of tasks) {
    const handle = await Promise.resolve(t.handle).catch(() => null);
    if (handle?.kind === 'directory') {
      const r = await readDirHandle(handle);
      items.push(...r.items); ignored += r.ignored;
    } else if (t.entry?.isDirectory) {
      for (const e of await readEntries(t.entry)) {
        if (e.isFile) items.push({ file: await new Promise((res, rej) => e.file(res, rej)) });
        else ignored++;
      }
    } else if (t.file) {
      items.push({ file: t.file, fileHandle: handle?.kind === 'file' ? handle : undefined });
    }
  }
  return { items, ignored };
}

/** Pastikan izin tulis ke folder (harus dipanggil dari klik pengguna). */
export async function ensureWritable(dirHandle) {
  const opt = { mode: 'readwrite' };
  if ((await dirHandle.queryPermission?.(opt)) === 'granted') return true;
  return (await dirHandle.requestPermission?.(opt)) === 'granted';
}
