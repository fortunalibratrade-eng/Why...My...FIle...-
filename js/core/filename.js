/**
 * Logika nama file & penomoran.
 * Port dari rapikan_pdf.py (PDF TOOLBOX) — murni string, tanpa DOM, bisa diuji.
 * Aturan inti yang dipertahankan:
 *  - nomor ASLI tidak pernah di-renumber, hanya diformat 3 digit
 *  - spasi -> "_", petik dihapus, "_" berulang dijadikan satu
 *  - nama hasil tidak boleh menimpa file lain (diberi akhiran _2, _3, ...)
 */

/** Pisahkan "nama.ext" -> { stem, ext } ("" jika tanpa ekstensi). */
export function splitExt(name) {
  const i = name.lastIndexOf('.');
  if (i <= 0) return { stem: name, ext: '' };
  return { stem: name.slice(0, i), ext: name.slice(i) };
}

export function isPdfName(name) {
  return /\.pdf$/i.test(name);
}

/** spasi -> _, petik dihapus, _ berulang -> satu, _ di tepi dibuang. */
export function normalisasiNama(nama) {
  return nama
    .replaceAll(' ', '_')
    .replaceAll("'", '')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
}

/** Angka paling depan nama file (boleh didahului petik/spasi), atau null. */
export function ambilNomor(nama) {
  const m = /^'?\s*(\d+)/.exec(nama);
  return m ? parseInt(m[1], 10) : null;
}

/** Nama rapi: nomor asli jadi 3 digit + sisa nama dinormalisasi. */
export function namaRapi(namaLama) {
  const m = /^'?\s*(\d+)([\s\S]*)$/.exec(namaLama);
  if (!m) return normalisasiNama(namaLama);
  const nomor = String(parseInt(m[1], 10)).padStart(3, '0');
  let sisa = normalisasiNama(m[2]);
  if (sisa && !/^[_\-.]/.test(sisa)) sisa = '_' + sisa;
  return nomor + sisa;
}

/** Pembanding: bernomor dulu (urut angka lalu nama), tanpa nomor di belakang. */
export function bandingkanNomor(a, b) {
  const na = ambilNomor(a), nb = ambilNomor(b);
  if ((na === null) !== (nb === null)) return na === null ? 1 : -1;
  if (na !== nb && na !== null) return na - nb;
  const la = a.toLowerCase(), lb = b.toLowerCase();
  return la < lb ? -1 : la > lb ? 1 : 0;
}

/** Salinan terurut dari daftar item. `getName` mengambil nama dari item. */
export function urutkanByNomor(items, getName = (x) => x) {
  return [...items].sort((a, b) => bandingkanNomor(getName(a), getName(b)));
}

/** Nama unik terhadap `terpakai` (Set huruf kecil). Tidak memodifikasi set. */
export function namaUnik(nama, terpakai) {
  if (!terpakai.has(nama.toLowerCase())) return nama;
  const { stem, ext } = splitExt(nama);
  for (let i = 2; ; i++) {
    const kandidat = `${stem}_${i}${ext}`;
    if (!terpakai.has(kandidat.toLowerCase())) return kandidat;
  }
}

/**
 * Rencana rename (dry-run). Tidak mengubah apa pun.
 * @param {string[]} names nama file lama, dalam urutan proses
 * @param {string[]} [namaLain] nama lain di folder yang sama (tidak ikut di-rename)
 * @returns {{lama:string, baru:string, berubah:boolean, nomor:number|null}[]}
 *
 * Perbedaan dari skrip Python: tidak ada rename-sementara. Nama baru dijamin tidak
 * bentrok dengan nama LAMA file mana pun di folder (kecuali dirinya sendiri), sehingga
 * urutan penerapan bebas bentrok dan tidak ada file ".__TEMP__" yang bisa tertinggal.
 */
export function rencanaRename(names, namaLain = []) {
  const urut = urutkanByNomor(names);
  const terpakai = new Set([...names, ...namaLain].map((n) => n.toLowerCase()));
  const hasil = [];
  for (const lama of urut) {
    let baru = lama;
    const kandidat = namaRapi(lama);
    // Jangan hasilkan nama kosong / tersembunyi (mis. "_.pdf" -> ".pdf").
    if (kandidat !== lama && kandidat && !kandidat.startsWith('.')) {
      baru = namaUnik(kandidat, terpakai);
      terpakai.add(baru.toLowerCase());
    }
    hasil.push({ lama, baru, berubah: baru !== lama, nomor: ambilNomor(lama) });
  }
  return hasil;
}

/** Analisis nomor: tertinggi, hilang (1..max), duplikat — O(n). */
export function analisisNomor(names) {
  const hitung = new Map();
  let tanpaNomor = 0;
  for (const n of names) {
    const no = ambilNomor(n);
    if (no === null) { tanpaNomor++; continue; }
    hitung.set(no, (hitung.get(no) || 0) + 1);
  }
  const ditemukan = [...hitung.keys()].sort((a, b) => a - b);
  const maks = ditemukan.length ? ditemukan[ditemukan.length - 1] : null;
  const hilang = [];
  if (maks !== null) for (let i = 1; i <= maks; i++) if (!hitung.has(i)) hilang.push(i);
  const duplikat = ditemukan.filter((n) => hitung.get(n) > 1);
  return { total: names.length, tanpaNomor, unik: ditemukan.length, maks, hilang, duplikat };
}

/** File bernomor 1..maks, urut nomor lalu nama (untuk "Gabungkan 001 - maks"). */
export function filesRentang(items, getName = (x) => x) {
  const maks = analisisNomor(items.map(getName)).maks;
  if (maks === null) return { items: [], maks: null };
  const hasil = items.filter((it) => {
    const n = ambilNomor(getName(it));
    return n !== null && n >= 1 && n <= maks;
  });
  return { items: urutkanByNomor(hasil, getName), maks };
}

export const fmt3 = (n) => String(n).padStart(3, '0');

/** Format "001, 002, 005" dari daftar angka. */
export const daftar3 = (arr) => arr.map(fmt3).join(', ');

/** "3, 10–12, 20" dari daftar angka (3 digit). */
export function rentangNomor(arr) {
  const a = [...arr].sort((x, y) => x - y), out = [];
  for (let i = 0; i < a.length;) {
    let j = i; while (j + 1 < a.length && a[j + 1] === a[j] + 1) j++;
    const f = (n) => String(n).padStart(3, '0');
    out.push(j > i + 0 ? (j === i + 1 ? `${f(a[i])}, ${f(a[j])}` : `${f(a[i])}–${f(a[j])}`) : f(a[i]));
    i = j + 1;
  }
  return out.join(', ');
}

/** Analisis rinci penomoran: nomor hilang (dengan rentang), nomor ganda (beserta file-filenya), file tanpa nomor. */
export function analisisRinci(names) {
  const peta = new Map(), tanpa = [];
  for (const n of names) {
    const no = ambilNomor(n);
    if (no === null) { tanpa.push(n); continue; }
    if (!peta.has(no)) peta.set(no, []);
    peta.get(no).push(n);
  }
  const ada = [...peta.keys()].sort((a, b) => a - b);
  const maks = ada.length ? ada[ada.length - 1] : null, min = ada.length ? ada[0] : null;
  const hilang = [];
  if (maks !== null) for (let i = 1; i <= maks; i++) if (!peta.has(i)) hilang.push(i);
  const duplikat = ada.filter((n) => peta.get(n).length > 1).map((no) => ({ no, files: peta.get(no) }));
  return { total: names.length, bernomor: names.length - tanpa.length, unik: ada.length, min, maks, hilang, hilangText: rentangNomor(hilang), duplikat, tanpaNomor: tanpa, bermasalah: !!(hilang.length || duplikat.length || (tanpa.length && ada.length)) };
}
