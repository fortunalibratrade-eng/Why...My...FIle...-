/**
 * Klien Google Drive v3 untuk browser (fetch). Tidak menyentuh DOM, `fetch` dapat disuntik
 * sehingga seluruh logika bisa diuji dengan Drive tiruan.
 *
 * Dua mode akses:
 *  - API key  : folder/file yang dibagikan "siapa saja yang memiliki link"
 *  - OAuth    : token pengguna (scope drive.readonly) untuk folder pribadi
 */

export const FOLDER = 'application/vnd.google-apps.folder';
const APPS = 'application/vnd.google-apps.';

/** Berkas Google-native diekspor ke PDF (batas ekspor Google: ±10 MB). */
export const EXPORT_PDF = new Set(['document', 'presentation', 'spreadsheet', 'drawing'].map((s) => APPS + s));
const SKIP_REASON = {
  [APPS + 'form']: 'Google Form tidak bisa diunduh',
  [APPS + 'site']: 'Google Site tidak bisa diunduh',
  [APPS + 'map']: 'Google My Maps tidak bisa diunduh',
  [APPS + 'script']: 'Apps Script dilewati',
  [APPS + 'jam']: 'Jamboard dilewati',
};

export class DriveError extends Error {
  constructor(code, message, status = 0, detail = '') { super(message); this.name = 'DriveError'; this.code = code; this.status = status; this.detail = detail; }
}

// ---------------------------------------------------------------- parse tautan
const PROVIDERS = [
  ['dropbox', 'Dropbox', /(^|\.)dropbox(usercontent)?\.com$/],
  ['onedrive', 'OneDrive / SharePoint', /(^|\.)(1drv\.ms|onedrive\.live\.com|sharepoint\.com)$/],
  ['mega', 'MEGA', /(^|\.)mega\.(nz|io)$/],
  ['icloud', 'iCloud Drive', /(^|\.)icloud\.com$/],
  ['box', 'Box', /(^|\.)box\.com$/],
  ['mediafire', 'MediaFire', /(^|\.)mediafire\.com$/],
  ['wetransfer', 'WeTransfer', /(^|\.)(wetransfer\.com|we\.tl)$/],
  ['pcloud', 'pCloud', /(^|\.)(pcloud\.com|pcloud\.link)$/],
  ['yandex', 'Yandex Disk', /(^|\.)(disk\.yandex\.\w+|yadi\.sk)$/],
];

/**
 * @returns {{provider:'gdrive', id:string, hint:'folder'|'file'|null, resourceKey?:string}
 *          |{provider:string, label:string}|null}
 */
export function parseLink(text) {
  const t = String(text || '').trim();
  if (!t) return null;
  if (/^[\w-]{20,}$/.test(t)) return { provider: 'gdrive', id: t, hint: null };

  let u;
  try { u = new URL(/^[a-z]+:\/\//i.test(t) ? t : 'https://' + t); } catch { return null; }
  const host = u.hostname.toLowerCase();
  if (!host.includes('.')) return null;
  const rk = u.searchParams.get('resourcekey') || undefined;

  if (host === 'drive.google.com' || host === 'docs.google.com') {
    let m = /\/folders\/([\w-]+)/.exec(u.pathname);
    if (m) return { provider: 'gdrive', id: m[1], hint: 'folder', resourceKey: rk };
    m = /\/(?:file|document|spreadsheets|presentation|forms|drawings)\/d\/([\w-]+)/.exec(u.pathname);
    if (m) return { provider: 'gdrive', id: m[1], hint: 'file', resourceKey: rk };
    const id = u.searchParams.get('id');
    if (id && /^[\w-]+$/.test(id)) return { provider: 'gdrive', id, hint: u.pathname.includes('folderview') ? 'folder' : null, resourceKey: rk };
    return null;
  }
  for (const [provider, label, re] of PROVIDERS) if (re.test(host)) return { provider, label };
  return { provider: 'other', label: host };
}

/** Panduan jujur untuk penyedia selain Google Drive. */
export function providerGuide(provider, label) {
  const dl = {
    dropbox: 'Buka link, klik Unduh (Download) pada folder — Dropbox menyiapkan satu file ZIP.',
    onedrive: 'Buka link, pilih semua file, lalu klik Unduh — OneDrive menyiapkan ZIP.',
    mega: 'Buka link, lalu unduh folder (MEGA menyiapkan ZIP lewat aplikasinya atau “Download as ZIP”).',
    icloud: 'Buka link, pilih file, lalu Unduh.',
    box: 'Buka link, klik ⋯ → Unduh pada folder (ZIP).',
    mediafire: 'Buka link dan unduh folder sebagai ZIP.',
    wetransfer: 'Buka link, klik Unduh (WeTransfer menyiapkan ZIP).',
    pcloud: 'Buka link dan unduh sebagai ZIP.',
    yandex: 'Buka link dan klik “Unduh semua” (ZIP).',
  }[provider] || 'Buka link itu di browser dan unduh isinya (sebaiknya sebagai ZIP).';
  return `${label} belum bisa dibaca langsung dari browser: layanan ini membutuhkan kunci developer dan tidak mengizinkan pembacaan link folder dari situs lain. Cara yang bekerja sekarang: ${dl} Lalu jatuhkan ZIP itu ke MyFile — isinya diekstrak di perangkat Anda.`;
}

// ---------------------------------------------------------------- util
const clean = (n) => String(n || '').replace(/[\\/\u0000-\u001f]/g, '_').trim() || 'tanpa_nama';
const defaultSleep = (ms, signal) => new Promise((res, rej) => {
  const t = setTimeout(res, ms);
  signal?.addEventListener('abort', () => { clearTimeout(t); rej(new DriveError('abort', 'Dibatalkan.')); }, { once: true });
});

function mapError(status, body) {
  const e = body?.error || {};
  const reason = e.errors?.[0]?.reason || e.status || '';
  const msg = String(e.message || '');
  if (status === 400 && /api key/i.test(msg)) return ['key', 'API key tidak valid. Periksa kunci di Pengaturan.'];
  if (status === 400) return ['bad', 'Permintaan ke Google ditolak (400). Pastikan link benar.'];
  if (status === 401) return ['auth', 'Sesi masuk Google berakhir atau tidak sah. Masuk dengan Google lagi.'];
  if (status === 404) return ['notfound', 'Tidak ditemukan. Link salah, atau folder tidak dibagikan sebagai “siapa saja yang memiliki link”. Untuk folder pribadi, masuk dengan Google.'];
  if (status === 403) {
    if (/accessNotConfigured|SERVICE_DISABLED/i.test(reason + msg)) return ['api-off', 'Google Drive API belum diaktifkan di proyek Google Cloud untuk kunci ini.'];
    if (/referer|ipRefererBlocked|API_KEY_HTTP_REFERRER/i.test(reason + msg)) return ['referrer', 'API key dibatasi ke alamat situs lain. Tambahkan alamat situs ini ke “HTTP referrers” kunci tersebut.'];
    if (/downloadQuotaExceeded/i.test(reason)) return ['quota-dl', 'Kuota unduh file ini di Google habis (terlalu banyak diunduh). Coba lagi nanti.'];
    if (/rateLimit|userRateLimit|quotaExceeded|dailyLimit/i.test(reason + msg)) return ['rate', 'Batas permintaan Google tercapai. Tunggu sebentar lalu coba lagi.'];
    if (/exportSizeLimit/i.test(reason + msg)) return ['too-big', 'Dokumen Google terlalu besar untuk diekspor (batas ±10 MB).'];
    if (/cannotDownload|fileNotDownloadable/i.test(reason + msg)) return ['no-download', 'Pemilik melarang file ini diunduh.'];
    return ['forbidden', 'Tidak punya izin membuka ini. Pastikan dibagikan sebagai “siapa saja yang memiliki link”, atau masuk dengan Google.'];
  }
  if (status === 429) return ['rate', 'Batas permintaan Google tercapai. Tunggu sebentar lalu coba lagi.'];
  return ['http', `Google membalas dengan galat ${status}.`];
}
const retryable = (code, status) => code === 'rate' || [500, 502, 503, 504].includes(status);

// ---------------------------------------------------------------- klien
/**
 * @param {{apiKey?:string, getToken?:()=>string|null, fetchImpl?:typeof fetch, sleep?:Function, base?:string, retries?:number}} o
 */
export function createDrive({ apiKey = '', getToken = () => null, fetchImpl, sleep = defaultSleep, base = 'https://www.googleapis.com/drive/v3', retries = 3 } = {}) {
  const doFetch = (...a) => (fetchImpl || globalThis.fetch).apply(globalThis, a);

  function hdrs(keys) {
    const h = {};
    const tok = getToken();
    if (tok) h.Authorization = `Bearer ${tok}`;
    const rk = (keys || []).filter((k) => k?.id && k?.key).map((k) => `${k.id}/${k.key}`).join(',');
    if (rk) h['X-Goog-Drive-Resource-Keys'] = rk;
    return h;
  }
  function url(path, params = {}) {
    const q = new URLSearchParams({ supportsAllDrives: 'true', ...params });
    if (apiKey) q.set('key', apiKey);
    return `${base}${path}?${q}`;
  }

  async function request(u, { signal, headers } = {}) {
    for (let attempt = 0; ; attempt++) {
      let res;
      try { res = await doFetch(u, { signal, headers }); }
      catch (e) {
        if (signal?.aborted || e?.name === 'AbortError') throw new DriveError('abort', 'Dibatalkan.');
        throw new DriveError('network', 'Tidak bisa menjangkau Google. Periksa koneksi internet, dan pastikan pemblokir iklan/ekstensi tidak memblokir www.googleapis.com.');
      }
      if (res.ok) return res;
      let body = null;
      try { body = await res.clone().json(); } catch { /* bukan JSON */ }
      const [code, msg] = mapError(res.status, body);
      if (attempt < retries && retryable(code, res.status)) { await sleep(400 * 2 ** attempt + Math.random() * 200, signal); continue; }
      const e = body?.error || {};
      const detail = `HTTP ${res.status} · ${e.errors?.[0]?.reason || e.status || '-'} · ${String(e.message || '').slice(0, 200)}`;
      throw new DriveError(code, msg, res.status, detail);
    }
  }
  const json = async (u, o) => (await request(u, o)).json();

  async function meta(id, { resourceKey, signal } = {}) {
    return json(url(`/files/${encodeURIComponent(id)}`, { fields: 'id,name,mimeType,size,modifiedTime,resourceKey,shortcutDetails' }),
      { signal, headers: hdrs([{ id, key: resourceKey }]) });
  }

  async function listFolder(id, { resourceKey, signal } = {}) {
    const out = [];
    let pageToken;
    do {
      const d = await json(url('/files', {
        q: `'${id}' in parents and trashed = false`,
        fields: 'nextPageToken,files(id,name,mimeType,size,modifiedTime,resourceKey,shortcutDetails)',
        pageSize: '1000', orderBy: 'folder,name', includeItemsFromAllDrives: 'true',
        ...(pageToken ? { pageToken } : {}),
      }), { signal, headers: hdrs([{ id, key: resourceKey }]) });
      out.push(...(d.files || []));
      pageToken = d.nextPageToken;
    } while (pageToken);
    return out;
  }

  /** Normalisasi satu item Drive menjadi entri berkas (atau folder). */
  function toItem(f, path) {
    let mime = f.mimeType, id = f.id, rk = f.resourceKey, size = f.size;
    if (mime === APPS + 'shortcut' && f.shortcutDetails) {
      mime = f.shortcutDetails.targetMimeType; id = f.shortcutDetails.targetId; rk = f.shortcutDetails.targetResourceKey; size = undefined;
      if (mime === FOLDER) return { skip: true, folder: false, id, name: clean(f.name), path: path + clean(f.name), mime, reason: 'Pintasan folder dilewati', size: 0 };
    }
    if (mime === FOLDER) return { folder: true, id, name: clean(f.name), rk };
    const name = clean(f.name);
    const base = { id, name, path: path + name, mime, size: size ? Number(size) : 0, modified: f.modifiedTime, resourceKey: rk };
    if (EXPORT_PDF.has(mime)) {
      const n = /\.pdf$/i.test(name) ? name : name + '.pdf';
      return { ...base, name: n, path: path + n, exportAs: 'application/pdf', mime: 'application/pdf', size: 0, native: true };
    }
    if (SKIP_REASON[mime]) return { ...base, skip: true, reason: SKIP_REASON[mime] };
    if (mime.startsWith(APPS)) return { ...base, skip: true, reason: 'Jenis Google ini tidak bisa diunduh' };
    return base;
  }

  /**
   * Pindai folder (atau satu file) secara rekursif.
   * @returns {{name:string, isFolder:boolean, items:object[], folders:number, truncated:boolean}}
   */
  async function scan(id, { resourceKey, hint, signal, onProgress, maxFiles = 5000, maxDepth = 12, concurrency = 4 } = {}) {
    const root = await meta(id, { resourceKey, signal });
    if (root.mimeType !== FOLDER) {
      const it = toItem(root, '');
      return { name: root.name, isFolder: false, items: it.folder ? [] : [it], folders: 0, truncated: false };
    }
    if (hint === 'file') { /* petunjuk salah: tetap lanjut sebagai folder */ }
    const items = [];
    let folders = 1, truncated = false, active = 0;
    const queue = [{ id, rk: root.resourceKey || resourceKey, prefix: '', depth: 0 }];
    await new Promise((resolve, reject) => {
      let failed = false;
      const pump = () => {
        if (failed) return;
        while (active < concurrency && queue.length) {
          const job = queue.shift();
          active++;
          listFolder(job.id, { resourceKey: job.rk, signal }).then((files) => {
            for (const f of files) {
              const it = toItem(f, job.prefix);
              if (it.folder) {
                if (job.depth + 1 > maxDepth) { truncated = true; continue; }
                folders++;
                queue.push({ id: it.id, rk: it.rk, prefix: `${job.prefix}${it.name}/`, depth: job.depth + 1 });
              } else if (items.length >= maxFiles) truncated = true;
              else items.push(it);
            }
            onProgress?.({ files: items.length, folders });
          }).then(() => { active--; if (!queue.length && !active) resolve(); else pump(); },
            (e) => { failed = true; reject(e); });
        }
        if (!queue.length && !active) resolve();
      };
      pump();
    });
    items.sort((a, b) => a.path.localeCompare(b.path, 'id', { numeric: true }));
    return { name: root.name, isFolder: true, items, folders, truncated };
  }

  /** Unduh satu berkas sebagai Blob (dengan progres byte). */
  async function download(item, { signal, onBytes } = {}) {
    const u = item.exportAs
      ? url(`/files/${encodeURIComponent(item.id)}/export`, { mimeType: item.exportAs })
      : url(`/files/${encodeURIComponent(item.id)}`, { alt: 'media' });
    const res = await request(u, { signal, headers: hdrs([{ id: item.id, key: item.resourceKey }]) });
    const type = res.headers.get('content-type') || item.mime || 'application/octet-stream';
    if (!res.body?.getReader) { const b = await res.blob(); onBytes?.(b.size); return b; }
    const reader = res.body.getReader();
    const chunks = [];
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        onBytes?.(value.byteLength);
      }
    } catch (e) {
      if (signal?.aborted || e?.name === 'AbortError') throw new DriveError('abort', 'Dibatalkan.');
      throw new DriveError('network', 'Unduhan terputus di tengah jalan.');
    }
    return new Blob(chunks, { type: item.mime || type });
  }

  /**
   * Unduh banyak berkas (paralel terbatas). Kegagalan satu berkas tidak menghentikan yang lain.
   * @returns {Promise<{item:object, blob?:Blob, error?:string}[]>}
   */
  async function downloadMany(items, { concurrency = 3, signal, onBytes, onItem } = {}) {
    const results = new Array(items.length);
    let next = 0;
    async function worker() {
      while (next < items.length) {
        if (signal?.aborted) throw new DriveError('abort', 'Dibatalkan.');
        const i = next++;
        const item = items[i];
        onItem?.(item, 'start', i);
        try { results[i] = { item, blob: await download(item, { signal, onBytes }) }; onItem?.(item, 'ok', i); }
        catch (e) {
          if (e.code === 'abort') throw e;
          results[i] = { item, error: e.message }; onItem?.(item, 'error', i, e.message);
        }
      }
    }
    await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
    return results;
  }

  /** Uji kunci: berhasil bila API key valid, Drive API aktif, dan referrer cocok. */
  async function ping({ signal } = {}) {
    try {
      await json(url('/files', { pageSize: '1', fields: 'files(id)' }), { signal, headers: hdrs() });
    } catch (e) {
      // Tanpa login, Google menjawab 403/404/401 untuk daftar "file saya". Artinya kunci DITERIMA
      // (sampai ke API); hanya kunci salah / API belum aktif / referrer salah yang berarti gagal.
      if (e instanceof DriveError && ['forbidden', 'notfound', 'auth'].includes(e.code)) return true;
      throw e;
    }
    return true;
  }

  return { meta, listFolder, scan, download, downloadMany, ping };
}
