// Muat pustaka untuk uji di Node: pakai paket npm bila ada, jika tidak coba lokasi alat bawaan sandbox.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const tryReq = (name, fallback) => { try { return require(name); } catch { return require(fallback); } };
export const JSZip = tryReq('jszip', '/opt/npm-tools/node_modules/jszip');
export const PDFLib = tryReq('pdf-lib', '/opt/npm-tools/node_modules/pdf-lib');
