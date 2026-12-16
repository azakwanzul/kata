// One database per game, so nothing one game does can touch another. Reset = delete that database.
import { freshState } from './memory.js';
const open = name => new Promise((ok, no) => { const r = indexedDB.open(name, 1); r.onupgradeneeded = () => r.result.createObjectStore('s'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const run = async (name, mode, fn) => { const db = await open(name); try { return await new Promise((ok, no) => { const t = db.transaction('s', mode), q = fn(t.objectStore('s')); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error); }); } finally { db.close(); } };
const db = g => 'kata-' + g;
export async function load(g) { await queue[g]; const v = await run(db(g), 'readonly', s => s.get('state')).catch(() => null), f = freshState(); return v ? { cards: v.cards || {}, meta: { ...f.meta, ...v.meta }, settings: v.settings || {} } : f; }
const queue = {};
export const save = (g, S) => { const copy = structuredClone(S); return queue[g] = (queue[g] || Promise.resolve()).then(() => run(db(g), 'readwrite', s => s.put(copy, 'state'))).catch(e => console.warn('could not save', e)); };
export const reset = async g => { await queue[g]; await new Promise((ok, no) => { const r = indexedDB.deleteDatabase(db(g)); r.onsuccess = ok; r.onerror = () => no(r.error); r.onblocked = ok; }); };
export const pack = (g, S) => JSON.stringify({ app: 'kata', game: g, version: 1, saved: new Date().toISOString(), state: S });
export function unpack(g, text) {
  let d; try { d = JSON.parse(text); } catch { throw new Error('That file is not a Kata backup.'); }
  if (d?.app !== 'kata' || typeof d.state?.cards !== 'object' || !d.state.meta) throw new Error('That file is not a Kata backup.');
  if (d.game !== g) throw new Error(`That backup is for ${String(d.game)[0].toUpperCase() + String(d.game).slice(1)}, not for this game.`);
  for (const k in d.state.cards) { const c = d.state.cards[k]; if (typeof c?.due !== 'number' || typeof c.ok !== 'object') throw new Error('That backup looks damaged.'); }
  const f = freshState(); return { cards: d.state.cards, meta: { ...f.meta, ...d.state.meta }, settings: d.state.settings || {} };
}
export const app = { get: k => run('kata-app', 'readonly', s => s.get(k)).catch(() => undefined), set: (k, v) => run('kata-app', 'readwrite', s => s.put(v, k)).catch(() => { }) };
