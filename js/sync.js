// Keeps two devices in step through a Google Sheet. Each device remembers the last copy both sides agreed on (the base),
// so when both have played it can add up what each did since, instead of one replacing the other. No screen code.
import { canFreeze } from './memory.js';
import { join } from './rating.js';
const canon = v => Array.isArray(v) ? '[' + v.map(x => canon(x === undefined ? null : x)).join() + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join() + '}' : JSON.stringify(v);
export const same = (a, b) => a === b || canon(a ?? null) === canon(b ?? null);
const clone = x => JSON.parse(JSON.stringify(x)), keys = (...o) => [...new Set(o.flatMap(x => Object.keys(x || {})))];
export const isEmpty = S => !Object.keys(S.cards).length && !S.meta.started && !S.meta.era;

/** Join what this device (L) and the other side (R) did since the base (B). B is null the first time two devices meet. */
export function merge(B, L, R) {
  if (B) {
    const l = L.meta.era || 0, r = R.meta.era || 0; if (l !== r) return clone(l > r ? L : R);     // a reset or a loaded backup replaces what was there
    if (same(L, B)) return clone(R); if (same(R, B)) return clone(L);
  }
  // first meeting: answer times are never equal by chance, so a shared one means one side was loaded from a backup of the other
  const lt = new Set(Object.values(L.meta.times || {}).flat()), kin = !B && Object.values(R.meta.times || {}).flat().some(t => lt.has(t));
  const num = (l = 0, r = 0, b) => B ? Math.max(0, l + r - (b || 0)) : kin ? Math.max(l, r) : l + r;
  const nums = (l, r, b) => { const o = {}; for (const k of keys(l, r)) { const n = num(l?.[k], r?.[k], b?.[k]); if (n) o[k] = n; } return o; };
  const cards = {};
  for (const k of keys(R.cards, L.cards)) {
    const l = L.cards[k], r = R.cards[k], b = B?.cards[k];
    if (!l || !r) cards[k] = l || r; else if (kin && same(l, r)) cards[k] = l; else if (b && same(l, b)) cards[k] = r; else if (b && same(r, b)) cards[k] = l;
    else { // both practised it: the later one decides when it returns, and the counts add up
      const a = l.last !== r.last ? (l.last > r.last ? l : r) : l.failed !== r.failed ? (l.failed ? l : r) : l.due <= r.due ? l : r;
      cards[k] = { ...a, ok: nums(l.ok, r.ok, b?.ok), conf: nums(l.conf, r.conf, b?.conf), seen: num(l.seen, r.seen, b?.seen), miss: num(l.miss, r.miss, b?.miss), since: Math.min(l.since, r.since) };
      const lm = Math.max(l.lastMiss ?? -1, r.lastMiss ?? -1); if (lm >= 0) cards[k].lastMiss = lm;
    }
  }
  const lm = L.meta, rm = R.meta, bm = B?.meta || {}, pick = (l, r, b) => B && same(l, b) ? r : B && same(r, b) ? l : undefined;
  const lastDay = Math.max(lm.lastDay || 0, rm.lastDay || 0), days = {};
  for (const d of keys(lm.days, rm.days)) if (+d >= lastDay - 120 || !lastDay) { const o = {}; for (const k of keys(lm.days?.[d], rm.days?.[d])) o[k] = num(lm.days?.[d]?.[k], rm.days?.[d]?.[k], bm.days?.[d]?.[k]); days[d] = o; }
  const times = {}; for (const t of keys(lm.times, rm.times)) { const l = lm.times?.[t] || [], r = rm.times?.[t] || []; times[t] = [...new Set([...r, ...l])].slice(-40); }
  const froze = new Set([...(lm.froze || []), ...(rm.froze || [])].filter(x => !(days[x]?.rounds > 0))); let run = 0;
  for (let k = lastDay; ; k--) { if (days[k]?.rounds > 0) run++; else if (run && days[k - 1]?.rounds > 0 && (froze.has(k) || canFreeze([...froze], k))) froze.add(k); else break; }      // one missed day a week is forgiven
  const ends = [lm, rm].filter(m => m.lastDay === lastDay).map(m => m.streak || 0), streak = lastDay ? Math.max(run, ...ends) : 0;
  const meta = { ...rm, ...lm, points: num(lm.points, rm.points, bm.points), lastDay, streak, best: Math.max(lm.best || 0, rm.best || 0, streak), days, times, first: pick(lm.first, rm.first, bm.first) || [...(kin ? [] : rm.first || []), ...(lm.first || [])].slice(-40), started: Math.min(...[lm.started, rm.started].filter(Boolean), Infinity) };
  if (!isFinite(meta.started)) meta.started = 0; const era = Math.max(lm.era || 0, rm.era || 0); if (era) meta.era = era;
  delete meta.froze; if (froze.size) meta.froze = [...froze].sort((a, b) => a - b).slice(-12);
  const late = (l, r) => !l ? r : !r ? l : l.at !== r.at ? (l.at > r.at ? l : r) : canon(l) >= canon(r) ? l : r;      // own words, memory tricks and reports: the newest version of each
  for (const [f, join] of [['own', late], ['tricks', late], ['rep', late], ['know', late], ['pairs', late], ['badges', (l, r) => Math.min(l || r, r || l)], ['read', (l, r) => Math.min(l || r, r || l)], ['games', (l, r) => Math.max(l || 0, r || 0)], ['mocks', (l, r) => l || r]]) { const o = {}; for (const k of keys(rm[f], lm[f])) o[k] = join(lm[f]?.[k], rm[f]?.[k]); if (Object.keys(o).length) meta[f] = o; }
  const el = join(bm.elo, lm.elo, rm.elo); if (el) meta.elo = el;
  const ps = B ? pick(lm.push, rm.push, bm.push) : undefined, pl = ps ?? ((lm.lastDay || 0) >= (rm.lastDay || 0) ? lm.push || rm.push : rm.push || lm.push); if (pl) meta.push = pl; else delete meta.push;   // how hard it is now: whoever played last
  const place = (lm.place?.at || 0) >= (rm.place?.at || 0) ? lm.place : rm.place; if (place) meta.place = place;       // the newest level test counts
  const settings = {}; for (const k of keys(L.settings, R.settings, B?.settings)) { const l = L.settings[k], r = R.settings[k], v = B ? (same(l, B.settings[k]) ? r : l) : r ?? l; if (v !== undefined) settings[k] = v; }
  return clone({ cards, meta, settings });
}

// ---- packing: squeezed with gzip, then written as plain letters
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
const through = async (bytes, t) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(t)).arrayBuffer());
export async function squeeze(o) { const u = new TextEncoder().encode(JSON.stringify(o)); return typeof CompressionStream === 'undefined' ? 'js' + b64(u) : 'gz' + b64(await through(u, new CompressionStream('gzip'))); }
export async function unsqueeze(s) { let u = Uint8Array.from(atob(s.slice(2)), c => c.charCodeAt(0)); if (s.startsWith('gz')) u = await through(u, new DecompressionStream('gzip')); const o = JSON.parse(new TextDecoder().decode(u)); if (!o?.state?.cards || !o.state.meta) throw new Error('damaged'); o.state.settings ||= {}; o.ids ||= []; return o; }

// The address of the owner's sheet script. It is public: the script gives nothing without the owner's code.
// Empty it to run Kata without a lock and without sync.
export const SHEET = 'https://script.google.com/macros/s/AKfycbwdeRv83kcCi4WuBQ4zTFW-ZQ_5Bv2QhmYGXGb1o3DuWl-wFhHm3EsErYdBem4SRTf_/exec';
/** Talk to the sheet. Sent as plain text, because Google's scripts do not answer the check browsers make before sending JSON. */
export const talk = async (body, url = SHEET) => {
  const stop = new AbortController(), t = setTimeout(() => stop.abort(), 40000); let r, o;
  try { r = await fetch(url, { method: 'POST', body: JSON.stringify(body), signal: stop.signal, credentials: 'omit' }); o = await r.json(); } catch { throw new Error(navigator.onLine === false ? 'offline' : 'no answer'); } finally { clearTimeout(t); }
  if (o?.app !== 'kata') throw new Error('not kata'); if (o.error) throw new Error(o.error); return o;
};

/**
 * One full sync. get(id) gives the progress on this device, put(id, was, now) stores the joined progress (was = what get gave),
 * kv remembers the base. Returns the ids of games that changed here. A game the sheet does not know yet is left out, and named in `refused`.
 */
export async function syncAll(ids, { ask, get, put, kv }) {
  const recs = {}, have = {}; for (const id of ids) { recs[id] = await kv.get('base-' + id); have[id] = recs[id]?.rev || 0; }
  const got = (await ask({ op: 'get', have })).games, moved = []; moved.refused = [];
  for (const id of ids) try { if (await one(id, recs[id], got[id])) moved.push(id); } catch (e) { if (e.message !== 'invalid' || recs[id]) throw e; await kv.set('pend-' + id, null); moved.refused.push(id); }
  return moved;

  async function one(id, rec, far) {
    let changedHere = false;
    for (let go = 0; go < 5; go++) {
      const other = far?.data ? await unsqueeze(far.data) : null, pend = await kv.get('pend-' + id); let base = rec?.state || null;
      if (pend) { if (other?.ids.includes(pend.id)) base = pend.state; await kv.set('pend-' + id, null); }       // our last save did arrive, only the answer got lost
      const gone = far && !far.data, rev = far ? far.rev : rec?.rev || 0, R = other ? other.state : gone ? null : rec?.state || null, idsFar = other ? other.ids : gone ? [] : rec?.ids || [];
      const L = clone(await get(id)); if (!R && isEmpty(L)) return changedHere;
      const M = R ? merge(base, L, R) : L;
      if (!same(M, L)) { await put(id, L, M); changedHere = true; }                                              // first here, then note the new base
      if (R) { rec = { rev, state: R, ids: idsFar }; await kv.set('base-' + id, rec); }
      if (R && same(M, R)) return changedHere;
      const mark = Math.random().toString(36).slice(2) + Date.now().toString(36), all = [...idsFar, mark].slice(-30); await kv.set('pend-' + id, { id: mark, state: M });
      const a = await ask({ op: 'put', game: id, rev, data: await squeeze({ ids: all, state: M }) });
      if (a.conflict) { far = a.conflict; continue; }                                                            // the other device was faster, join again
      await kv.set('base-' + id, { rev: a.rev, state: M, ids: all }); await kv.set('pend-' + id, null); return changedHere;
    }
    throw new Error('busy');
  }
}
