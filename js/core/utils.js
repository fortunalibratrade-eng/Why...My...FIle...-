/** Utilitas umum. Semua nilai yang masuk ke HTML wajib lewat html`` (auto-escape). */

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

/** Tandai string sebagai HTML tepercaya (jangan dipakai untuk data pengguna). */
export const raw = (s) => ({ __raw: String(s) });
const isRaw = (v) => v !== null && typeof v === 'object' && '__raw' in v;

/** Tagged template: nilai di-escape otomatis; hasil html`` bersarang & array aman. */
export function html(strings, ...vals) {
  let out = '';
  strings.forEach((s, i) => {
    out += s;
    if (i < vals.length) {
      const v = vals[i];
      if (Array.isArray(v)) out += v.map((x) => (isRaw(x) ? x.__raw : esc(x))).join('');
      else if (v === null || v === undefined) out += '';
      else out += isRaw(v) ? v.__raw : esc(v);
    }
  });
  return raw(out);
}
export const setHtml = (el, r) => { el.innerHTML = isRaw(r) ? r.__raw : esc(r); };

export function formatBytes(n) {
  if (!Number.isFinite(n) || n < 0) return '—';
  if (n < 1024) return `${n} B`;
  const u = ['KB', 'MB', 'GB', 'TB'];
  let i = -1;
  do { n /= 1024; i++; } while (n >= 1024 && i < u.length - 1);
  return `${n >= 100 ? n.toFixed(0) : n >= 10 ? n.toFixed(1) : n.toFixed(2)} ${u[i]}`;
}

export const uid = () =>
  (globalThis.crypto?.randomUUID?.() ?? `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);

/** Beri kesempatan UI menggambar ulang di antara pekerjaan berat. */
export const tick = () => new Promise((r) => setTimeout(r, 0));

export function fileKind(name, mime = '') {
  const n = name.toLowerCase();
  if (n.endsWith('.pdf') || mime === 'application/pdf') return 'pdf';
  if (/\.(jpe?g|png|webp|gif|bmp|avif|svg)$/.test(n) || mime.startsWith('image/')) return 'img';
  if (/\.(docx?|xlsx?|pptx?|odt|ods|odp|txt|rtf|csv)$/.test(n)) return 'doc';
  if (/\.(zip|rar|7z|tar|gz)$/.test(n)) return 'zip';
  if (/\.(mp4|mkv|mov|avi|webm)$/.test(n) || mime.startsWith('video/')) return 'vid';
  return 'etc';
}
export const KIND_LABEL = { pdf: 'PDF', img: 'IMG', doc: 'DOC', zip: 'ZIP', vid: 'VID', etc: 'FILE' };

export function formatDateTime(ts) {
  const d = new Date(ts);
  const bln = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const p = (x) => String(x).padStart(2, '0');
  return `${d.getDate()} ${bln[d.getMonth()]} ${d.getFullYear()} · ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
