import test from 'node:test';
import assert from 'node:assert/strict';
import { parseLink, createDrive, DriveError, providerGuide } from '../js/core/drive.js';

// ---------- Drive tiruan
const A = 'application/vnd.google-apps.';
const bytes = (s) => new TextEncoder().encode(s);
const DB = {
  ROOT: { id: 'ROOT', name: 'Folder_Drive_2026', mimeType: A + 'folder', kids: ['f1', 'SUB', 'doc1', 'form1', 'sc1', 'scF', 'f2'] },
  SUB: { id: 'SUB', name: 'Laporan', mimeType: A + 'folder', kids: ['f3', 'SUB2'] },
  SUB2: { id: 'SUB2', name: 'Dalam', mimeType: A + 'folder', kids: ['f4'] },
  f1: { id: 'f1', name: '1 satu.pdf', mimeType: 'application/pdf', size: '5', body: 'ISI-1' },
  f2: { id: 'f2', name: 'foto.jpg', mimeType: 'image/jpeg', size: '4', body: 'JPEG' },
  f3: { id: 'f3', name: '2/dua.pdf', mimeType: 'application/pdf', size: '5', body: 'ISI-2' }, // "/" di nama
  f4: { id: 'f4', name: 'dalam.pdf', mimeType: 'application/pdf', size: '5', body: 'ISI-4' },
  doc1: { id: 'doc1', name: 'Notulen', mimeType: A + 'document', body: 'PDF-EKSPOR' },
  form1: { id: 'form1', name: 'Survei', mimeType: A + 'form' },
  sc1: { id: 'sc1', name: 'Pintasan ke satu', mimeType: A + 'shortcut', shortcutDetails: { targetId: 'f1', targetMimeType: 'application/pdf' } },
  scF: { id: 'scF', name: 'Pintasan folder', mimeType: A + 'shortcut', shortcutDetails: { targetId: 'ROOT', targetMimeType: A + 'folder' } },
};
function mockFetch({ failFirst429 = 0, forceError = null, log = [] } = {}) {
  let n429 = failFirst429;
  const j = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });
  return async (u, { signal, headers } = {}) => {
    const url = new URL(u); log.push({ url: u, headers: headers || {} });
    if (signal?.aborted) throw Object.assign(new Error('abort'), { name: 'AbortError' });
    if (forceError) return j({ error: forceError.body }, forceError.status);
    if (n429 > 0) { n429--; return j({ error: { errors: [{ reason: 'rateLimitExceeded' }] } }, 403); }
    const m = /\/files\/([^/]+)(\/export)?$/.exec(url.pathname);
    if (m) {
      const f = DB[decodeURIComponent(m[1])];
      if (!f) return j({ error: { code: 404, message: 'File not found' } }, 404);
      if (m[2]) return new Response(bytes(f.body), { headers: { 'content-type': 'application/pdf' } });
      if (url.searchParams.get('alt') === 'media') {
        const b = bytes(f.body), mid = Math.ceil(b.length / 2);
        return new Response(new ReadableStream({ start(c) { c.enqueue(b.slice(0, mid)); c.enqueue(b.slice(mid)); c.close(); } }), { headers: { 'content-type': f.mimeType } });
      }
      const { kids, body, ...pub } = f; return j(pub);
    }
    if (url.pathname.endsWith('/files')) {
      const parent = /'([^']+)' in parents/.exec(url.searchParams.get('q'))[1];
      const all = (DB[parent]?.kids || []).map((k) => { const { kids, body, ...pub } = DB[k]; return pub; });
      const start = Number(url.searchParams.get('pageToken') || 0), page = 3; // paginasi kecil
      const slice = all.slice(start, start + page);
      return j({ files: slice, ...(start + page < all.length ? { nextPageToken: String(start + page) } : {}) });
    }
    return j({ error: { code: 400, message: 'bad' } }, 400);
  };
}
const fast = () => Promise.resolve();

test('parseLink: berbagai bentuk link Drive', () => {
  const id = '1AbCdEfGhIjKlMnOpQrStUvWxYz012345';
  assert.deepEqual(parseLink(`https://drive.google.com/drive/folders/${id}?usp=sharing`), { provider: 'gdrive', id, hint: 'folder', resourceKey: undefined });
  assert.equal(parseLink(`https://drive.google.com/drive/u/1/folders/${id}`).id, id);
  assert.equal(parseLink(`https://drive.google.com/file/d/${id}/view`).hint, 'file');
  assert.equal(parseLink(`https://docs.google.com/document/d/${id}/edit`).hint, 'file');
  assert.equal(parseLink(`https://drive.google.com/open?id=${id}`).id, id);
  assert.equal(parseLink(`drive.google.com/folderview?id=${id}`).hint, 'folder');
  assert.equal(parseLink(`https://drive.google.com/drive/folders/${id}?resourcekey=0-abc`).resourceKey, '0-abc');
  assert.equal(parseLink(id).id, id);
});
test('parseLink: penyedia lain & sampah', () => {
  assert.equal(parseLink('https://www.dropbox.com/sh/abc/xyz?dl=0').provider, 'dropbox');
  assert.equal(parseLink('https://1drv.ms/f/s!abc').provider, 'onedrive');
  assert.equal(parseLink('https://mega.nz/folder/abc#key').provider, 'mega');
  assert.equal(parseLink('https://contoh.org/x').provider, 'other');
  assert.equal(parseLink(''), null);
  assert.equal(parseLink('bukan link ##'), null);
  assert.match(providerGuide('dropbox', 'Dropbox'), /ZIP/);
});

test('scan: rekursif, paginasi, path bersarang, "/" di nama dibersihkan', async () => {
  const log = [];
  const d = createDrive({ apiKey: 'KUNCI', fetchImpl: mockFetch({ log }), sleep: fast });
  const r = await d.scan('ROOT');
  assert.equal(r.name, 'Folder_Drive_2026'); assert.equal(r.isFolder, true);
  assert.equal(r.folders, 3); // ROOT + SUB + SUB2
  const paths = r.items.map((i) => i.path);
  assert.ok(paths.includes('1 satu.pdf') && paths.includes('Laporan/2_dua.pdf') && paths.includes('Laporan/Dalam/dalam.pdf'), paths.join(' | '));
  assert.ok(log.every((x) => x.url.includes('key=KUNCI')), 'semua request membawa API key');
  assert.ok(log.some((x) => x.url.includes('pageToken=3')), 'paginasi diikuti');
});

test('scan: Google Docs → PDF, Form dilewati, pintasan file → target, pintasan folder dilewati', async () => {
  const d = createDrive({ apiKey: 'K', fetchImpl: mockFetch(), sleep: fast });
  const r = await d.scan('ROOT');
  const by = Object.fromEntries(r.items.map((i) => [i.path, i]));
  assert.equal(by['Notulen.pdf'].exportAs, 'application/pdf');
  assert.equal(by['Survei'].skip, true); assert.match(by['Survei'].reason, /Form/);
  assert.equal(by['Pintasan ke satu'].id, 'f1');
  assert.equal(by['Pintasan folder'].skip, true);
});

test('scan: satu berkas (bukan folder)', async () => {
  const d = createDrive({ apiKey: 'K', fetchImpl: mockFetch(), sleep: fast });
  const r = await d.scan('f1');
  assert.equal(r.isFolder, false); assert.equal(r.items.length, 1); assert.equal(r.items[0].name, '1 satu.pdf');
});

test('scan: batas jumlah berkas menandai truncated', async () => {
  const d = createDrive({ apiKey: 'K', fetchImpl: mockFetch(), sleep: fast });
  const r = await d.scan('ROOT', { maxFiles: 2 });
  assert.equal(r.items.length, 2); assert.equal(r.truncated, true);
});

test('download: isi utuh, progres byte, ekspor Google Docs', async () => {
  const d = createDrive({ apiKey: 'K', fetchImpl: mockFetch(), sleep: fast });
  const r = await d.scan('ROOT');
  let total = 0;
  const f1 = r.items.find((i) => i.path === '1 satu.pdf');
  const blob = await d.download(f1, { onBytes: (n) => { total += n; } });
  assert.equal(await blob.text(), 'ISI-1'); assert.equal(total, 5);
  const doc = r.items.find((i) => i.path === 'Notulen.pdf');
  assert.equal(await (await d.download(doc)).text(), 'PDF-EKSPOR');
});

test('downloadMany: kegagalan satu berkas tidak menghentikan yang lain', async () => {
  DB.ghost = { id: 'ghost', name: 'hantu.pdf', mimeType: 'application/pdf', body: 'x' };
  const d = createDrive({ apiKey: 'K', fetchImpl: mockFetch(), sleep: fast });
  const items = [{ id: 'f1', name: 'a', mime: 'application/pdf' }, { id: 'nope', name: 'b', mime: 'application/pdf' }, { id: 'f4', name: 'c', mime: 'application/pdf' }];
  const res = await d.downloadMany(items, { concurrency: 2 });
  assert.equal(await res[0].blob.text(), 'ISI-1');
  assert.match(res[1].error, /Tidak ditemukan/);
  assert.equal(await res[2].blob.text(), 'ISI-4');
});

test('retry: 403 rateLimit dicoba ulang lalu berhasil', async () => {
  const log = [];
  const d = createDrive({ apiKey: 'K', fetchImpl: mockFetch({ failFirst429: 2, log }), sleep: fast });
  const m = await d.meta('f1');
  assert.equal(m.name, '1 satu.pdf'); assert.equal(log.length, 3);
});

test('error: pesan ramah untuk kunci salah, API mati, referrer, 404, privat', async () => {
  const mk = (status, body) => createDrive({ apiKey: 'K', fetchImpl: mockFetch({ forceError: { status, body } }), sleep: fast, retries: 0 });
  const code = async (status, body) => mk(status, body).meta('x').then(() => null, (e) => e);
  let e = await code(400, { message: 'API key not valid. Please pass a valid API key.' }); assert.equal(e.code, 'key');
  e = await code(403, { errors: [{ reason: 'accessNotConfigured' }], message: 'Drive API has not been used' }); assert.equal(e.code, 'api-off');
  e = await code(403, { errors: [{ reason: 'forbidden' }], message: 'Requests from referer https://x are blocked.' }); assert.equal(e.code, 'referrer');
  e = await code(404, { message: 'File not found' }); assert.equal(e.code, 'notfound'); assert.match(e.message, /siapa saja yang memiliki link/);
  e = await code(403, { errors: [{ reason: 'insufficientFilePermissions' }] }); assert.equal(e.code, 'forbidden');
  e = await code(401, { message: 'Invalid Credentials' }); assert.equal(e.code, 'auth');
});

test('error: jaringan gagal & pembatalan', async () => {
  const d = createDrive({ apiKey: 'K', fetchImpl: async () => { throw new TypeError('Failed to fetch'); }, sleep: fast });
  await assert.rejects(() => d.meta('x'), (e) => e instanceof DriveError && e.code === 'network');
  const ac = new AbortController(); ac.abort();
  const d2 = createDrive({ apiKey: 'K', fetchImpl: mockFetch(), sleep: fast });
  await assert.rejects(() => d2.meta('f1', { signal: ac.signal }), (e) => e.code === 'abort');
});

test('OAuth: header Authorization + resource key terkirim', async () => {
  const log = [];
  const d = createDrive({ getToken: () => 'TOKEN123', fetchImpl: mockFetch({ log }), sleep: fast });
  await d.meta('f1', { resourceKey: '0-rk' });
  assert.equal(log[0].headers.Authorization, 'Bearer TOKEN123');
  assert.equal(log[0].headers['X-Goog-Drive-Resource-Keys'], 'f1/0-rk');
  assert.ok(!log[0].url.includes('key='), 'tanpa API key bila hanya OAuth');
});

test('ping: 403 tanpa login = kunci diterima; kunci salah = gagal', async () => {
  const mk = (status, body) => createDrive({ apiKey: 'k', retries: 0, fetchImpl: async () => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }) });
  assert.equal(await mk(403, { error: { message: 'Login Required', errors: [{ reason: 'forbidden' }] } }).ping(), true);
  await assert.rejects(mk(400, { error: { message: 'API key not valid' } }).ping(), (e) => e.code === 'key');
  await assert.rejects(mk(403, { error: { message: 'x', errors: [{ reason: 'accessNotConfigured' }] } }).ping(), (e) => e.code === 'api-off');
});
