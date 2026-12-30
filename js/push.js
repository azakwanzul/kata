// Aim for 50%. Every question gets a guess of how likely you are to get it right. The next one is picked so that chance sits near half:
// right more than half the time means harder questions, newer and rarer items; right less often means easier ones. Pure logic, no screen code.
import { retr, keyOf, level, today } from './memory.js';
export const AIM = .5, KEEP = 40;
const sig = x => 1 / (1 + Math.exp(-x)), logit = p => Math.log(p / (1 - p)), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), SOFT = .075;
export const pushOn = (S, g) => (S.settings.push ?? g?.defaults?.push) === true;
export const mem = S => { const m = S.meta.push ??= {}; m.r ??= []; m.t ??= {}; m.k ??= {}; m.j ??= {}; m.n ??= {}; m.u ??= {}; return m; };
const peek = S => S.meta.push || {};

/** Share of first tries right lately (a repeat minutes after the answer proves little), pulled towards half while there are few answers. */
export function rate(S, n = 24) { const r = (peek(S).r || []).slice(-n); return (r.reduce((a, b) => a + b, 0) + 3) / (r.length + 6); }
export const lately = S => { const r = (peek(S).r || []).slice(-24); return { n: r.length, p: r.length ? r.reduce((a, b) => a + b, 0) / r.length : 0 }; };
/** The chance to look for now. It leans the other way when the last answers were not near half. */
export const aimNow = S => clamp(AIM - 1.3 * (rate(S) - AIM), .12, .88);

// ---- how far into the list you are. Right on a first look moves it ahead, wrong moves it back.
export const spot = (env, lane, i) => Math.pow((Math.max(0, i) + .5) / env.size(lane), lane === 'words' ? .5 : 1), place = (env, lane, t) => Math.round(Math.pow(clamp(t, 0, .97), lane === 'words' ? 2 : 1) * env.size(lane) - .5);
export function front(S, env, lane) {
  const j = peek(S).j?.[lane]; if (j !== undefined) return j; const c = env._front ??= {}; if (c[lane] !== undefined) return c[lane]; let low = Infinity;
  for (const x of env.items) { if (x.own || env.check.has(x.id)) continue; for (const s of env.skillsOf(x)) if (env.lane(x, s) === lane && !S.cards[keyOf(x.id, s)] && !env.told?.(x, s)) low = Math.min(low, x._i); }
  return c[lane] = Math.max(env.place?.n[lane] || 0, isFinite(low) ? low : 0);
}
const moves = (g, x, lane) => !g.study && lane && lane !== 'grammar' && !x.own && !x.verb && !x.fam && !x.phrase;
function step(S, g, env, x, skill, right) {
  const m = mem(S); if (g.study) { const u = m.u[x.u] ??= [0, 0]; u[0] += right ? 1 : 0; u[1]++; return; }
  const lane = env.lane(x, skill); if (!moves(g, x, lane)) return; const at = front(S, env, lane), n = m.n[lane] = (m.n[lane] || 0) + 1, lean = 2 * (right ? 1 - aimNow(S) : aimNow(S)), by = (.012 + .03 / (1 + n / 12)) * lean;   // too easy lately: bigger steps ahead, smaller ones back
  if (spot(env, lane, x._i) < spot(env, lane, at) - .12) return;                      // far below the edge says nothing about the edge
  const to = place(env, lane, spot(env, lane, at) + (right ? by : -by)); m.j[lane] = Math.max(0, right ? Math.max(at + 1, to) : Math.min(at, to));
}

// ---- the guess
export const HARD = { type: 1.7, 'verb-type': 1.5, 'term-type': 1.5, 'calc-type': .9, order: 1, 'phrase-order': 1, 'name-tap': .7, 'mean-word': .4, gap: .6, 'read-word': .4, 'gram-full': .5, 'def-term': -.2, q: .7, 'calc-pick': .7, fx: .4, 'shape-name': .3, 'name-shape': .2 };
export const luck = (g, t) => t.typed || /order$/.test(t.id) ? 0 : t.id === 'name-tap' ? .04 : g.study ? 1 / 3 : .25, hard = t => HARD[t.id] ?? (t.typed ? 1.5 : 0);
const who = (c, kind, d) => !c ? 'new' : kind === 'again' || c.day === d ? 'again' : 'old';
function knows(g, S, env, d, s) {
  const c = S.cards[s.key], x = s.item;
  if (c) { if (c.day === d) return c.failed ? .1 : 1.4; return logit(clamp(retr(c, d), .05, .97)) - (Object.keys(c.ok).length ? 0 : .8) - (level(c) < 2 ? .3 : 0); }
  if (x.gram) return .4; if (g.study) { const u = peek(S).u || {}, a = u[x.u] || [0, 0]; let k = 0, n = 0; for (const y of x._t ??= env.data.units.get(x.u).topic.units) { const v = u[y.id]; if (v) { k += v[0]; n += v[1]; } } const base = (k + 1.6) / (n + 4), p = (a[0] + base * 3) / (a[1] + 3); return logit(clamp((p - 1 / 3) * 1.5, .06, .94)); }
  const lane = env.lane(x, s.skill); if (!moves(g, x, lane)) return -1.2; return clamp(-.7 + (spot(env, lane, front(S, env, lane)) - spot(env, lane, x._i)) / SOFT, -4, 3);
}
/** Chance of a right answer for one slot and one kind of question */
export function chance(g, S, env, d, s, t) { const m = peek(S), k = sig(knows(g, S, env, d, s) - hard(t) + (m.t?.[t.id] || 0) + (m.k?.[who(S.cards[s.key], s.kind, d)] || 0)), l = luck(g, t); return l + (1 - l) * k; }

/** Kinds of question that make sense here. Something new is not asked by typing unless you probably know it, or it is a sum. */
function open(g, S, env, d, s, types) { if (S.cards[s.key]) return types; const l = types.filter(t => (!t.typed && !/order$/.test(t.id) && t.id !== 'tone') || t.id === 'calc-type' || knows(g, S, env, d, s) > 1.2); return l.length ? l : types; }
export function choose(g, S, env, d, s, types, aim = aimNow(S)) {
  const c = S.cards[s.key], last = s.avoid ?? c?.lt, l = open(g, S, env, d, s, types).map(t => { const p = chance(g, S, env, d, s, t); return { t, p, w: (t.w || 1) * Math.exp(-Math.abs(p - aim) / .07) * (t.id === last ? .35 : 1) * (c && !c.ok[t.id] ? 1.4 : 1) }; }); if (!l.length) return null;
  let r = env.rng() * l.reduce((a, b) => a + b.w, 0); for (const x of l) if ((r -= x.w) <= 0) return x.t.id; return l.at(-1).t.id;
}
const gap = (g, S, env, d, s, types, aim) => Math.min(...open(g, S, env, d, s, types).map(t => Math.abs(chance(g, S, env, d, s, t) - aim)));

const COST = { due: 0, gnew: 0, gmore: 0, again: 0, skill: .02, new: .03, weak: .05, extra: .12 };
/** Just before a question is made: if it would be too easy or too hard right now, bring forward one that fits better. */
export function tune(R, g, S, env, d, typesOf) {
  const s = R.q[R.pos]; if (!R.pool || !s || s.question || s.force || s.core || !['due', 'skill', 'new', 'weak', 'extra'].includes(s.kind)) return;
  const aim = aimNow(S), prev = R.q[R.pos - 1]?.item, cost = x => gap(g, S, env, d, x, typesOf(x), aim) + (COST[x.kind] ?? .1), now = cost(s), fresh = x => x.kind === 'new' || x.kind === 'skill', full = R.q.filter((x, i) => fresh(x) && (i < R.pos || x.question)).length >= R.room; if (now < .06) return;
  const busy = new Set(R.log.map(l => l.key)); for (const x of R.q) busy.add(x.key); let best = null, low = now - .04;
  R.q.forEach((x, i) => { if (i > R.pos && !x.question && !x.force && !x.core && x.item !== prev && ['due', 'skill', 'new', 'weak', 'extra'].includes(x.kind)) { const c = cost(x); if (c < low) { low = c; best = { i }; } } });
  R.pool.forEach((x, i) => { if ((full && fresh(x)) || busy.has(x.key) || x.item === prev || R.q.some(y => y.item === x.item)) return; const c = cost(x) + .03; if (c < low) { low = c; best = { p: i }; } });
  if (!best) return; if (best.i) [R.q[R.pos], R.q[best.i]] = [R.q[best.i], R.q[R.pos]]; else { const [x] = R.pool.splice(best.p, 1); if (s.kind !== 'extra') R.pool.push(s); R.q[R.pos] = x; }
}

/** After an answer: was the guess too high or too low? Shown says what it thought. */
export function learnFrom(g, S, env, d, s, t, right, shown) {
  const m = mem(S), e = (right ? 1 : 0) - shown.p; m.t[t] = clamp((m.t[t] || 0) + .18 * e, -3, 3); m.k[shown.who] = clamp((m.k[shown.who] || 0) + .22 * e, -2.5, 2.5);
  if (!s.force && s.kind !== 'again') { m.r.push(right ? 1 : 0); if (m.r.length > KEEP) m.r.shift(); const T = today(S, d); T.f1 = (T.f1 || 0) + 1; T.r1 = (T.r1 || 0) + (right ? 1 : 0); T.p1 = (T.p1 || 0) + Math.round(shown.p * 100); (m.h ??= []).push(Math.round(shown.p * 100) * 2 + (right ? 1 : 0)); if (m.h.length > 100) m.h.shift(); }   // kept for the chart of first tries right: each day, and the last 100 (guess*2 + right)
  if (shown.who === 'old' && !s.force) m.x = clamp((m.x || 1) * (right ? 1.05 : .95), 1, 4);   // reviews still easy: wait a little longer each time
  if (shown.who === 'new') step(S, g, env, s.item, s.skill, right);
}
export const before = (g, S, env, d, s, t) => ({ p: chance(g, S, env, d, s, t), who: who(S.cards[s.key], s.kind, d) });

/** Reviews open, compared with how many questions you usually answer in a day */
export function busy(S, d, due) { const l = []; for (const k in S.meta.days) if (+k < d && +k > d - 15 && S.meta.days[k].all > 5) l.push(S.meta.days[k].all); const usual = l.length ? l.reduce((a, b) => a + b, 0) / l.length : 45; return due / Math.max(30, usual); }
/** How many new ones fit in a day: more while it is easy, fewer while it is hard. */
export const newLimit = S => Math.round(20 * clamp(1 + (rate(S, KEEP) - AIM) * 4, .4, 2.5));
/** New ones to choose from: the next in line, some from further ahead, and a few you may know already. */
export function freshPool(g, S, env, ok, n = 14) {
  const near = [], far = [], known = []; const seen = env.items.filter(ok); for (const x of seen) (env.check.has(x.id) ? known : near).push(x);
  for (let i = n, gapN = 2; i < near.length && far.length < 12; i += gapN, gapN = Math.ceil(gapN * 1.45)) far.push(near[i]); const from = env.place?.n?.words || 0, back = g.lang ? known.filter(x => x._i >= from).sort((a, b) => a._i - b._i) : [], sure = known.filter(x => !g.lang || x._i < from).slice(0, 6); if (!back.length) return [...near.slice(0, n), ...far, ...sure];
  // common words it jumped over were never shown, and grammar and sentences wait for them: every second new word is the most common one left behind
  const mix = []; for (let i = 0; i < n; i++) { if (back[i]) mix.push(back[i]); if (near[i]) mix.push(near[i]); } return [...mix, ...far, ...sure];
}
/** Share of first tries right over time, next to what Kata guessed. range: 'last' (last 100, ten at a time), or days back ('30', 'all'). */
export function rightSeries(S, d, range) {
  if (range === 'last') { const h = peek(S).h || [], out = []; for (let i = 9; i < h.length; i++) { const w = h.slice(i - 9, i + 1); out.push({ x: i, v: w.reduce((a, b) => a + b % 2, 0) * 10, g: w.reduce((a, b) => a + (b >> 1), 0) / 10, n: 10 }); } return out; }
  const ks = Object.keys(S.meta.days).map(Number).filter(k => S.meta.days[k].f1 > 0).sort((a, b) => a - b); if (!ks.length) return [];
  const from = range === 'all' ? ks[0] : d - +range + 1; return ks.filter(k => k >= from && k <= d).map(k => { const T = S.meta.days[k]; return { x: k, v: 100 * T.r1 / T.f1, g: T.p1 / T.f1, n: T.f1 }; });
}
