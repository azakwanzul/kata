// The level test. It looks for the point in the learning order where you stop knowing things, asking nearest to its best guess each time. No screen code.
import { keyOf } from './memory.js';
const STEPS = 60, SOFT = .075, at = i => (i + .5) / STEPS, sig = x => 1 / (1 + Math.exp(-x)), hash = s => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 7);

/** What each game tests: the list in learning order, how to ask, how many questions. */
export function lanes(g, env) {
  const D = env.data, L = (id, name, list, type, skill, count, bend = .5) => ({ id, name, list, type, skill, count, bend, p: Array(STEPS).fill(1 / STEPS), used: new Set(), miss: [] });
  if (!g.geo) return [L('words', 'Words', D.words, 'word-mean', 'meaning', 20), L('grammar', 'Grammar', D.grammar, 'gram', 'grammar', 9, 1)];
  // only what is ticked in Settings
  const C = D.packs.country, on = new Set(env.settings.packs); return [L('flag', 'Flags', C, 'flag-name', 'flag', 7, 1), L('location', 'Countries on the map', C, 'map-name', 'location', 7, 1), L('capital', 'Capitals', C.filter(x => x.cap?.length && !x.nocap), 'cap-of', 'capital', 7, 1), L('landmark', 'Landmarks', D.packs.landmark, 'photo-name', 'place', 6, 1), L('city', 'Cities', D.packs.city, 'pin-name', 'place', 6, 1)].filter(l => on.has(l.list === D.packs.landmark ? 'landmark' : l.list === D.packs.city ? 'city' : 'country'));
}
const pos = (l, i) => Math.pow((i + .5) / l.list.length, l.bend), back = (l, t) => Math.pow(Math.max(0, t), 1 / l.bend) * l.list.length;
const middle = (l, q) => { let s = 0; for (let i = 0; i < STEPS; i++) if ((s += l.p[i]) >= q) return at(i); return 1; };

export function nextItem(l, rng) {
  const want = back(l, Math.min(.99, l.used.size ? middle(l, .5) + (rng() - .5) * .05 : .3)); let best, gap = Infinity;
  for (let i = 0; i < l.list.length; i++) if (!l.used.has(i) || (l.id === 'grammar' && l.used.size >= l.list.length)) { const d = Math.abs(i - want); if (d < gap) { gap = d; best = i; } }
  l.used.add(best); return best;
}
/** One answer moves the estimate. Four choices and an honest "I don't know" leave about one lucky answer in eight. */
export function learn(l, i, right) {
  const x = pos(l, i); let sum = 0; for (let k = 0; k < STEPS; k++) { const know = sig((at(k) - x) / SOFT), p = .13 + .83 * know; sum += l.p[k] *= right ? p : 1 - p; } l.p = l.p.map(p => p / sum);
  if (!right) l.miss.push(keyOf(l.list[i].id, l.skill));
}
/** How many from the start to skip: a careful guess, where most should be known. */
export const cutoff = l => Math.max(0, Math.round(back(l, middle(l, .45) - SOFT * .55)));

export function finishTest(S, g, env, ls, d) {
  // in Geography, what this test left out keeps its earlier result
  const old = g.geo && S.meta.place, was = new Set(ls.map(l => l.id)), n = old ? { ...old.n } : {}, miss = old ? (old.miss || []).filter(k => { const i = k.lastIndexOf('|'), x = env.byId.get(k.slice(0, i)); return x && !was.has(env.lane(x, k.slice(i + 1))); }) : [];
  for (const l of ls) { let c = cutoff(l); if (l.id === 'capital' && c) c = l.list[Math.min(c, l.list.length - 1)]._i; n[l.id] = c; for (const k of l.miss) { const x = env.byId.get(k.slice(0, k.lastIndexOf('|'))); if (x._i < c) miss.push(k); } }
  if (g.geo && was.has('city')) { const share = n.city / env.data.packs.city.length; for (const k of ['river', 'mountain', 'sea']) n[k] = Math.round(env.data.packs[k].length * share * .3); }
  const fresh = l => was.has(l) || (was.has('city') && ['river', 'mountain', 'sea'].includes(l));
  S.meta.place = { at: Date.now(), n, miss, v: 2 }; S.meta.first = []; if (S.meta.push) { for (const o of [S.meta.push.j ??= {}, S.meta.push.n ??= {}]) for (const k in o) if (!g.geo || fresh(k)) delete o[k]; } S.meta.started ||= d; S.meta.starterSeen = 1;
  // easy cards you never missed can wait, so today is not full of them
  for (const k in S.cards) { const i = k.lastIndexOf('|'), x = env.byId.get(k.slice(0, i)), s = k.slice(i + 1), c = S.cards[k]; if (!x || c.miss) continue; const lane = x.gram ? 'grammar' : g.geo ? (x.pack === 'country' ? s : x.pack) : 'words'; if (fresh(lane) && x._i < (n[lane] || 0)) c.due = Math.max(c.due, d + 14 + hash(k) % 21); }
  return { n };
}
