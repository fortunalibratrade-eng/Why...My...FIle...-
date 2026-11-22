/**
 * Menerapkan rename ke folder asli lewat File System Access API (Chrome/Edge).
 * Aman: file baru ditulis & diverifikasi dulu, baru yang lama dihapus; tidak pernah menimpa;
 * tidak ada file sementara; kegagalan satu file tidak menghentikan yang lain.
 */
import { ensureWritable } from './import.js';
import { writeToDir } from './download.js';
import { replaceBacking } from './workspace.js';

/** @param {{entry:any, baru:string}[]} pasangan  @returns {{ok:number, gagal:{nama:string, alasan:string}[]}} */
export async function terapkanKeFolder(pasangan, onProgress) {
  const hasil = { ok: 0, gagal: [] };
  const grup = new Map();
  for (const p of pasangan) {
    if (!p.entry.dirHandle) { hasil.gagal.push({ nama: p.entry.name, alasan: 'Tidak berasal dari folder yang bisa ditulis.' }); continue; }
    if (!grup.has(p.entry.dirHandle)) grup.set(p.entry.dirHandle, []);
    grup.get(p.entry.dirHandle).push(p);
  }

  let i = 0;
  const total = pasangan.length;
  for (const [dir, list] of grup) {
    if (!(await ensureWritable(dir))) {
      list.forEach((p) => hasil.gagal.push({ nama: p.entry.name, alasan: 'Izin tulis ke folder ditolak.' }));
      i += list.length;
      continue;
    }
    for (const { entry, baru } of list) {
      const lama = entry.name;
      onProgress?.(i++ / total, lama);
      try {
        if (lama.toLowerCase() === baru.toLowerCase()) throw new Error('Hanya beda huruf besar/kecil; dilewati demi keamanan.');
        let ada = true;
        try { await dir.getFileHandle(baru); } catch (e) { if (e?.name === 'NotFoundError') ada = false; else throw e; }
        if (ada) throw new Error(`“${baru}” sudah ada di folder.`);

        const sumber = entry.fileHandle ? await entry.fileHandle.getFile() : entry.file; // versi terbaru dari disk
        const fh = await writeToDir(dir, baru, sumber);
        const tulis = await fh.getFile();
        if (tulis.size !== sumber.size) {
          await dir.removeEntry(baru).catch(() => {});
          throw new Error('Ukuran hasil tulis tidak cocok; file lama dibiarkan utuh.');
        }
        await dir.removeEntry(lama);
        replaceBacking(entry.id, { name: baru, file: tulis, fileHandle: fh });
        hasil.ok++;
      } catch (e) {
        hasil.gagal.push({ nama: lama, alasan: e?.message || 'Gagal.' });
      }
    }
  }
  onProgress?.(1, '');
  return hasil;
}
