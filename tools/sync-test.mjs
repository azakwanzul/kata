// Plays on two pretend devices against the real backend/Code.gs running on a pretend sheet.
import fs from 'fs'; import vm from 'vm'; import assert from 'assert'; import { merge, same, syncAll, squeeze, unsqueeze, isAddress } from '../js/sync.js';
import { freshState, record, finishRound, today, isLearned } from '../js/memory.js';
let seed = 5; const rng = () => (seed = seed * 16807 % 2147483647) / 2147483647, clone = x => structuredClone(x);
function sheetServer() {
  let cells = null, max = 26; const sheet = { getLastRow: () => cells.length, getLastColumn: () => Math.max(0, ...cells.map(r => r.reduce((m, v, i) => v !== '' && v !== undefined ? i + 1 : m, 0))), getMaxColumns: () => max, insertColumnsAfter: (a, n) => max += n, setFrozenRows() { },
    getRange: (r, c, h, w) => { assert.ok(c + w - 1 <= max, 'outside the sheet'); return { setValues: v => { for (const x of v[0]) if (typeof x === 'string') { assert.ok(x.length <= 50000, 'cell too long'); assert.ok(!/^[=+\-@]/.test(x)); } while (cells.length < r) cells.push([]); v[0].forEach((x, i) => cells[r - 1][c - 1 + i] = x); }, getValues: () => [Array.from({ length: w }, (_, i) => cells[r - 1]?.[c - 1 + i] ?? '')] }; } };
  const ctx = vm.createContext({ Date, console: { error: e => { throw e; } }, LockService: { getScriptLock: () => ({ waitLock() { }, releaseLock() { } }) }, ContentService: { MimeType: { JSON: 1 }, createTextOutput: t => ({ setMimeType: () => t }) }, SpreadsheetApp: { flush() { }, getActiveSpreadsheet: () => ({ getSheetByName: () => cells && sheet, insertSheet: () => { cells = []; return sheet; } }) } });
  vm.runInContext(fs.readFileSync(new URL('../backend/Code.gs', import.meta.url), 'utf8'), ctx); const post = b => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(b) } }));
  return { post, hello: () => JSON.parse(ctx.doGet()), wipe: () => cells = null, width: () => sheet.getLastColumn() };
}
const ids = ['spanish', 'arabic'];
function device(srv) { const S = Object.fromEntries(ids.map(i => [i, freshState()])), kv = new Map(), D = { S, kv, lose: 0, before: null,
  async sync() { return syncAll(ids, { get: async i => S[i], put: async (i, was, now) => { S[i] = same(S[i], was) ? now : merge(was, S[i], now); }, kv: { get: async k => clone(kv.get(k)), set: async (k, v) => v === null ? kv.delete(k) : kv.set(k, clone(v)) },
    ask: async b => { if (D.before && b.op === 'put') { const f = D.before; D.before = null; await f(); } const a = srv.post(b); if (D.lose && b.op === 'put') { D.lose--; throw new Error('no answer'); } if (a.error) throw new Error(a.error); return a; } }); },
  round(g, d, n = 15, words = 60) { const s = S[g]; s.meta.started ||= d; for (let i = 0; i < n; i++) { const ok = rng() < .8; record(s, 'w' + (rng() * words | 0) + '|meaning', { type: rng() < .5 ? 'a' : 'b', correct: ok, ms: 2000 + rng() * 5000, d, confused: ok ? null : 'w1' }); D.all[g] = (D.all[g] || 0) + 1; D.pts[g] = (D.pts[g] || 0) + 10; } finishRound(s, d, n * 10); }, all: {}, pts: {} }; return D; }
const answers = s => Object.values(s.cards).reduce((a, c) => a + c.seen, 0), dayAll = s => Object.values(s.meta.days).reduce((a, d) => a + d.all, 0);
const check = (ds, note) => { for (const g of ids) { const want = ds.reduce((a, d) => a + (d.all[g] || 0), 0), pts = ds.reduce((a, d) => a + (d.pts[g] || 0), 0); for (const d of ds) { assert.ok(same(d.S[g], ds[0].S[g]), note + ': devices differ'); assert.equal(answers(d.S[g]), want, note + ': answers'); assert.equal(dayAll(d.S[g]), want, note + ': days'); assert.equal(d.S[g].meta.points, pts, note + ': points'); } } };

{ const o = { ids: [], state: freshState() }; o.state.meta.note = '字あع'; assert.ok(same((await unsqueeze(await squeeze(o))).state, o.state)); }
{ const srv = sheetServer(), a = device(srv), b = device(srv); assert.equal(srv.hello().app, 'kata'); await a.sync(); a.round('spanish', 100); await a.sync(); await b.sync(); check([a, b], 'copy to a new device');
  a.round('spanish', 101); b.round('spanish', 101); b.round('arabic', 101); await a.sync(); await b.sync(); await a.sync(); check([a, b], 'both played'); assert.equal(a.S.spanish.meta.streak, 2);
  a.round('spanish', 102); b.round('spanish', 103); await b.sync(); await a.sync(); await b.sync(); assert.equal(b.S.spanish.meta.streak, 4, 'streak joins days from both devices'); check([a, b], 'streak');
  const n = srv.post({ op: 'get', have: {} }).games.spanish.rev; await a.sync(); await b.sync(); assert.equal(srv.post({ op: 'get', have: {} }).games.spanish.rev, n, 'quiet when nothing changed');
  a.S.spanish.settings.newPerDay = 5; b.S.spanish.settings.auto = false; await a.sync(); await b.sync(); await a.sync(); assert.deepEqual({ ...a.S.spanish.settings }, { newPerDay: 5, auto: false });
  const era = freshState(); era.meta.era = 1e12; a.S.spanish = era; a.all.spanish = b.all.spanish = a.pts.spanish = b.pts.spanish = 0; await a.sync(); await b.sync(); check([a, b], 'reset reaches the other device'); assert.equal(Object.keys(b.S.spanish.cards).length, 0);
  srv.wipe(); a.round('arabic', 104); await a.sync(); await b.sync(); check([a, b], 'sheet emptied by mistake'); }
{ const srv = sheetServer(), a = device(srv), b = device(srv); a.round('spanish', 50); b.S.spanish = clone(a.S.spanish); await a.sync(); await b.sync(); check([a, b], 'phone was loaded from a backup, nothing counted twice');
  const c = device(srv); c.round('spanish', 51); await c.sync(); await a.sync(); await b.sync(); check([a, b, c], 'a third device with its own progress'); }
let syncs = 0, lost = 0, races = 0;
for (let t = 0; t < 150; t++) { // random play, lost answers, races, for three devices
  const srv = sheetServer(), ds = [device(srv), device(srv), device(srv)]; let d = 200;
  for (let i = 0; i < 40; i++) { const x = ds[rng() * 3 | 0], y = ds[rng() * 3 | 0], r = rng(); if (r < .5) x.round(ids[rng() * 2 | 0], d, 1 + (rng() * 15 | 0)); else { if (rng() < .25) { x.lose = 1; lost++; } if (rng() < .25 && x !== y) { races++; x.before = () => y.sync().catch(() => { }); } await x.sync().catch(e => assert.equal(e.message, 'no answer')); x.before = null; syncs++; } if (rng() < .25) d++; }
  for (const x of ds) { x.lose = 0; await x.sync(); } for (const x of ds) await x.sync(); check(ds, 'random ' + t); }
{ const srv = sheetServer(), a = device(srv), b = device(srv), s = a.S.spanish; for (let i = 0; i < 6000; i++) record(s, 'palabra' + i + '|meaning', { type: 'a', correct: rng() < .8, ms: 2000 + rng() * 5000, d: 300, confused: 'x' + i }); s.meta.started = 300; a.all.spanish = 6000; const t = performance.now(); await a.sync(); await b.sync(); check([a, b], 'huge'); console.log(`6,000 memory cards take ${srv.width() - 3} cells, two syncs ${Math.round(performance.now() - t)} ms`); }
assert.ok(isAddress('https://script.google.com/macros/s/AKfycbxxxxxxxxxxxxxxxxxxxxxxxxxxxxx/exec')); assert.ok(!isAddress('https://evil.example/macros/s/AKfycbxxxxxxxxxxxxxxxxxxxxxxxxxxxxx/exec')); assert.ok(isAddress('https://script.google.com/a/macros/bu.edu/s/AKfycbxxxxxxxxxxxxxxxxxxxxxxxxxxxxx/exec'));
console.log(`sync: all passed, ${syncs} random syncs with ${lost} lost answers and ${races} races, nothing lost or counted twice`);
