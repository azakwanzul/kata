// A rating for each subject, worked out like a chess rating. Every question has its own rating: rarer words, harder kinds of question
// and longer gaps since you last saw it are worth more. Right moves yours up, wrong moves it down, by how surprising the result was. Pure logic.
import { HARD, luck, front, spot } from './push.js';
import { keyOf } from './memory.js';
export const SURE = 30; const LAST = 100, FLOOR = 100, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
/** What an item is worth by its place in the learning order */
function base(g, env, x, skill) {
  if (g.study) return { term: 850, fx: 950, calc: 1050, q: 1050 }[x.ty]; if (x.own) return 900; if (x.letter) return 450; if (x.gram) return 600 + 800 * spot(env, 'grammar', x._i); if (x.verb) return 750 + x._i * 5; if (x.fam) return 1000; if (x.phrase) return 850;
  const lane = env.lane(x, skill); if (g.geo) return 600 + 1300 * spot(env, lane, x._i) + ({ shape: 200, capital: 100, money: 200, food: 150, history: 100, name: 150 }[skill] || 0); return 400 + 1900 * spot(env, lane, x._i);
}
/** The rating of one question now. card is what you knew before the answer. */
export function worth(g, env, s, t, card, d) { return base(g, env, s.item, s.skill) + (HARD[t.id] ?? (t.typed ? 1.5 : 0)) * 110 + (card ? Math.min(380, 75 * Math.log2(1 + Math.max(0, d - card.last))) : g.study ? 100 : 0); }
/** Where a rating starts: near the place in the list you have already reached. */
export function startAt(g, S, env) { if (g.study) return 800; const lane = g.geo ? 'flag' : 'words', at = front(S, env, lane); return Math.round(clamp((g.geo ? 600 + 1300 * spot(env, lane, at) : 400 + 1900 * spot(env, lane, at)), 500, 2000)); }

/** Call before the answer is saved. Only the first answer to a card each day counts, so repeating one cannot lift the rating. */
export function rate(g, S, env, d, s, type, right) {
  const card = S.cards[s.key]; if (card?.day === d) return 0; const t = g.types.find(x => x.id === type), e = S.meta.elo ??= { v: startAt(g, S, env), n: 0, h: {}, l: [] }; if (!e.l.length) e.l.push(e.v);
  const l = luck(g, t), p = l + (1 - l) / (1 + 10 ** ((worth(g, env, s, t, card, d) - e.v) / 400)), k = e.n < SURE ? 40 : e.n < 120 ? 24 : e.n < 400 ? 14 : 9, was = e.v;
  e.v = Math.round(Math.max(FLOOR, e.v + k * ((right ? 1 : 0) - p)) * 10) / 10; e.n++; e.h[d] = e.v; e.l.push(e.v); if (e.l.length > LAST + 1) e.l.shift(); return e.v - was;
}
/** { v, n, sure, today, week, best } or null before the first answer */
export function now(S, d) {
  const e = S.meta.elo; if (!e?.n) return null; const days = Object.keys(e.h).map(Number).sort((a, b) => a - b), before = k => { const l = days.filter(x => x < k); return l.length ? e.h[l.at(-1)] : e.l.length > e.n ? e.l[0] : null; }, diff = k => { const b = before(k); return b === null ? null : Math.round(e.v) - Math.round(b); };
  return { v: Math.round(e.v), n: e.n, sure: e.n >= SURE, today: e.h[d] === undefined ? 0 : diff(d), week: diff(d - 6), best: Math.round(Math.max(...Object.values(e.h))), days };
}
/** Points for the chart: by answer, or one per day with the last rating of that day. Days without play keep the rating. */
export function series(S, d, range) {
  const e = S.meta.elo; if (!e?.n) return []; if (range === 'last') return e.l.map((v, i) => ({ x: i, v })); const ks = Object.keys(e.h).map(Number).sort((a, b) => a - b), from = range === 'all' ? ks[0] : Math.max(ks[0], d - +range + 1), out = []; let v = e.h[ks.filter(k => k <= from).at(-1)];
  for (let k = from; k <= d; k++) { const hit = e.h[k] !== undefined; if (hit) v = e.h[k]; out.push({ x: k, v, hit }); } return out;
}
/** Two devices: what each gained since they last agreed adds up. */
export function join(b, l, r) {
  if (!l || !r) return l || r; const big = l.n >= r.n ? l : r; if (!b) return big; const n = l.n + r.n - b.n, v = Math.round(Math.max(FLOOR, l.v + r.v - b.v) * 10) / 10; if (l.n === b.n) return r; if (r.n === b.n) return l;
  const h = {}; for (const k of new Set([...Object.keys(l.h), ...Object.keys(r.h)])) { const x = l.h[k], y = r.h[k], z = b.h[k]; h[k] = x === undefined ? y : y === undefined || y === z ? x : x === z ? y : big.h[k]; } const last = Math.max(...Object.keys(h).map(Number)); h[last] = v; return { v, n, h, l: [...big.l, v].slice(-LAST - 1) };
}
