import { emit } from './events.js';
import { settings } from './settings.js';
import { uid } from './utils.js';

const KEY = 'myfile.history';
const MAX = 100;

function load() {
  try { const a = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? a : []; }
  catch { return []; }
}
let items = load();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(items)); } catch { /* abaikan */ } };

export const getHistory = () => items;

/** Catat operasi. Hanya metadata (tanpa isi file). status: 'ok' | 'warn' | 'err'. */
export function logHistory({ op, count, status = 'ok', note = '' }) {
  if (!settings.history) return;
  items = [{ id: uid(), ts: Date.now(), op, count, status, note }, ...items].slice(0, MAX);
  save();
  emit('history');
}

export function clearHistory() {
  items = [];
  try { localStorage.removeItem(KEY); } catch { /* abaikan */ }
  emit('history');
}
