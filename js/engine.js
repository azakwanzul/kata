// Builds and runs one round. Works for any game that offers: items, skills(item), types, can(type, item, env), make(type, item, env)
import { dayOf, plan, record, level, retr, stability, keyOf, today, asked } from './memory.js';
import { rate as rated } from './rating.js';
import { pairSeen } from './pairs.js';
import { grammarReady, forget } from './stage.js';
import { pushOn, choose, tune, before, learnFrom, freshPool, rate, busy } from './push.js';

export const ROUND = 15;
const shuffle = (a, r) => { for (let i = a.length - 1; i > 0; i--) { const j = r() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const split = key => { const i = key.lastIndexOf('|'); return [key.slice(0, i), key.slice(i + 1)]; };

export const typesFor = (g, item, skill, env) => g.types.filter(t => t.skill === skill && g.can(t.id, item, env) && !env.hide?.has(item.id + '|' + skill + '~' + t.id));

/** Choose a question type: easy ones first, harder ones as the item gets stronger, and one not proven yet when possible. */
export function pickType(g, env, item, skill, card, easy = false, push = null) {
  const all = typesFor(g, item, skill, env); if (!all.length) return null;
  if (push) return choose(g, env.S, env, push.d, push.s, all);
  const lv = level(card), min = t => t.typed && env.settings.typing === 'more' ? 1 : t.min; let ok = all.filter(t => min(t) <= lv); if (!ok.length) ok = [all.reduce((a, b) => b.min < a.min ? b : a)];
  const proven = card ? Object.keys(card.ok) : [];
  if (proven.length === 1 && ok.every(t => proven.includes(t.id))) { const nx = all.filter(t => !proven.includes(t.id)); if (nx.length) ok = [nx.reduce((a, b) => b.min < a.min ? b : a)]; }
  const w = ok.map(t => { let x = t.w || 1; if (easy) x *= t.min ? 0.2 : 2; else { if (!proven.includes(t.id)) x *= 4; x *= lv >= 2 ? 0.4 + t.min : 1; } if (card?.lt === t.id) x *= 0.15; return x; });
  let r = env.rng() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < ok.length; i++) if ((r -= w[i]) <= 0) return ok[i].id; return ok.at(-1).id;
}

const cardKeys = (S, g) => Object.keys(S.cards).filter(asked(S, g));

export function buildRound(g, S, env, d) {
  if (pushOn(S, g)) return pushRound(g, S, env, d);
  const p = plan(S, d, g), slots = [], used = new Set(), add = (key, kind) => { if (used.has(key)) return false; const [id, skill] = split(key), item = env.byId.get(id); if (!item || !typesFor(g, item, skill, env).length) return false; used.add(key); slots.push({ key, item, skill, kind }); return true; };
  // one new grammar topic a day: its note first, then four questions spread over the round
  const T0 = S.meta.days[d] || {}, topic = env.settings.grammar !== false && !(T0.grm > 0) && p.due.length < 30 && env.grammar?.find(x => !S.cards[keyOf(x.id, 'grammar')] && !env.skip?.(x, 'grammar') && grammarReady(env, x)), N = topic ? ROUND - 4 : ROUND;
  const oncePerItem = new Set(), addSpread = (key, kind) => { const id = split(key)[0]; if (oncePerItem.has(id)) return false; if (add(key, kind)) { oncePerItem.add(id); return true; } return false; };
  for (const k of p.due) { if (slots.length >= N) break; addSpread(k, 'due'); }
  for (const k of p.due) { if (slots.length >= N) break; add(k, 'due'); }
  for (const x of slots.filter(x => x.item.gram).slice(0, 3)) if (slots.length < N) slots.push({ ...x });      // a topic gets a second sentence
  // weak: missed lately, not due yet, not seen today
  const weak = cardKeys(S, g).filter(k => { const c = S.cards[k]; return c.miss > 1 && c.day !== d && c.due > d && d - (c.lastMiss ?? -99) < 21; }).sort((a, b) => retr(S.cards[a], d) - retr(S.cards[b], d));
  let n = 0; for (const k of weak) { if (slots.length >= N - 2 || n >= 3) break; if (addSpread(k, 'weak')) n++; }
  // new skills of items you already started (you know the flag, now the shape)
  let sk = p.skillLeft; const budget = () => N - slots.length;
  if (budget() > 1 && sk > 0) for (const id of env.startedIds(S)) {
    if (sk <= 0 || budget() < 3 || n >= 8) break; const item = env.byId.get(id); if (!item || oncePerItem.has(id)) continue; const sks = g.skills(item, env);
    for (let i = 1; i < sks.length; i++) if (!S.cards[keyOf(id, sks[i])]) { const pr = S.cards[keyOf(id, sks[i - 1])]; if (pr && pr.day !== d && Object.keys(pr.ok).length >= 2 && stability(pr) > 2 && addSpread(keyOf(id, sks[i]), 'skill')) { sk--; n++; } break; }
  }
  // new items, each shown twice in the round
  const room = Math.min(p.newLeft, Math.ceil(budget() / 2)), fresh = []; if (room > 0) for (const item of env.items) { if (fresh.length >= room) break; const sks = g.skills(item, env); if (!sks.length || sks.some(s => S.cards[keyOf(item.id, s)]) || oncePerItem.has(item.id)) continue; const key = keyOf(item.id, sks[0]); if (!typesFor(g, item, sks[0], env).length) continue; fresh.push({ key, item, skill: sks[0], kind: 'new' }); used.add(key); oncePerItem.add(item.id); }
  // nothing else to do: light practice of the least certain items
  const gap = N - slots.length - fresh.length * 2, extra = []; if (gap > 0) { const ks = cardKeys(S, g).filter(k => !used.has(k)).map(k => [k, retr(S.cards[k], d) + (S.cards[k].day === d ? 0.3 : 0) + env.rng() * 0.1]).sort((a, b) => a[1] - b[1]); const keep = slots.length; for (const [k] of ks) { if (slots.length - keep >= gap) break; addSpread(k, 'extra'); } for (const [k] of ks) { if (slots.length - keep >= gap) break; add(k, 'extra'); } extra.push(...slots.splice(keep)); const base = [...slots, ...extra]; for (let i = 0; base.length > 3 && extra.length < gap; i++) extra.push({ ...base[i % base.length], kind: 'extra' }); }
  // order: known items mixed with first looks, second looks later
  const seconds = fresh.map(s => ({ ...s, kind: 'second' })).slice(0, N - slots.length - extra.length - fresh.length), known = shuffle(slots, env.rng), q = [], half = Math.ceil((known.length + extra.length) / 2), A = known.slice(0, half), B = [...known.slice(half), ...extra];
  const mix = (x, y) => { const o = []; x = [...x]; y = [...y]; while (x.length || y.length) { if (x.length && (!y.length || x.length >= y.length)) o.push(x.shift()); else o.push(y.shift()); } return o; };
  q.push(...mix(A, fresh), ...mix(seconds, B));
  if (topic) { const key = keyOf(topic.id, 'grammar'); [1, 4, 8, 12].forEach((at, i) => q.splice(Math.min(at, q.length), 0, { key, item: topic, skill: 'grammar', kind: i ? 'gmore' : 'gnew' })); }
  for (let i = 1; i < q.length; i++) if (q[i].item === q[i - 1].item) { const j = q.findIndex((s, m) => m > i && s.item !== q[i].item && q[m + 1]?.item !== q[i].item); if (j > 0) [q[i], q[j]] = [q[j], q[i]]; }
  return roundOf(q);
}
/** A round that aims for half right. Reviews first, always some new ones, and a pool to swap from while you play. */
function pushRound(g, S, env, d) {
  const p = plan(S, d, g), T = S.meta.days[d] || {}, r = rate(S), ids = new Set(), q = [], pool = [];
  const slot = (key, kind) => { const [id, skill] = split(key), item = env.byId.get(id); return item && typesFor(g, item, skill, env).length ? { key, item, skill, kind } : null; }, put = (s, l = q) => { if (!s || ids.has(s.item.id)) return false; ids.add(s.item.id); l.push(s); return true; };
  const topic = env.settings.grammar !== false && (T.grm || 0) < (r > .6 ? 3 : 1) && (r > .5 || p.due.length < 45) && env.grammar?.find(x => !S.cards[keyOf(x.id, 'grammar')] && !env.skip?.(x, 'grammar') && grammarReady(env, x)), N = topic ? ROUND - 3 : ROUND;
  // the further above half, the more of the round is new. But with many reviews open nothing new comes in, or it would pile up and nothing would stick
  const load = busy(S, d, p.due.length + p.waiting) * (1 - Math.max(0, r - .5) * 1.5), want = Math.round((load > 1 ? 0 : load > .75 ? 2 : load > .45 ? 4 : 6) * Math.max(.5, Math.min(2, 1 + (r - .5) * 5)));
  for (const k of p.due) if (q.length < N - want) put(slot(k, 'due')); else put(slot(k, 'due'), pool);
  for (const id of env.startedIds(S)) { if (!want || pool.length > 60) break; const x = env.byId.get(id); if (!x || ids.has(id)) continue; const sk = g.skills(x, env); for (let i = 1; i < sk.length; i++) if (!S.cards[keyOf(id, sk[i])]) { const c = S.cards[keyOf(id, sk[i - 1])]; if (c && c.day !== d && Object.keys(c.ok).length) put(slot(keyOf(id, sk[i]), 'skill'), pool); break; } }
  const more = pool.filter(s => s.kind === 'skill').slice(0, Math.floor(want / 3)); for (const s of more) { q.push(s); pool.splice(pool.indexOf(s), 1); }
  const fresh = !want && q.length >= N ? [] : freshPool(g, S, env, x => { if (ids.has(x.id)) return false; const sk = g.skills(x, env); return sk.length && !sk.some(s => S.cards[keyOf(x.id, s)]) && typesFor(g, x, sk[0], env).length; });
  // a language round keeps up to three places for the common words the aim jumped over, even when they are easy
  const back = g.lang && want ? fresh.filter(x => env.check.has(x.id) && x._i >= (env.place?.n?.words || 0)).slice(0, 3) : []; for (const x of back) if (q.length < N) { const s = slot(keyOf(x.id, 'meaning'), 'new'); if (put(s)) s.core = 1; }
  for (const x of fresh) put(slot(keyOf(x.id, g.skills(x, env)[0]), 'new'), q.length < N ? q : pool);
  const rest = cardKeys(S, g).filter(k => S.cards[k].due > d).map(k => [k, retr(S.cards[k], d) + (S.cards[k].day === d ? .3 : 0) + env.rng() * .1]).sort((a, b) => a[1] - b[1]).slice(0, 40); for (const [k] of rest) put(slot(k, S.cards[k].miss > 1 && S.cards[k].day !== d ? 'weak' : 'extra'), q.length < N ? q : pool);
  const l = shuffle(q, env.rng); if (topic) { const key = keyOf(topic.id, 'grammar'); [1, 5, 10].forEach((at, i) => l.splice(Math.min(at, l.length), 0, { key, item: topic, skill: 'grammar', kind: i ? 'gmore' : 'gnew' })); }
  return Object.assign(roundOf(l), { pool, room: want + 2 });
}
/** A round on chosen items only, for practice. */
export function practice(g, items, n = 10) { const q = []; for (let i = 0; i < n && items.length; i++) { const item = items[i % items.length]; q.push({ key: keyOf(item.id, 'grammar'), item, skill: 'grammar', kind: 'drill' }); } return roundOf(q); }
/** Typed answers only, on things you have already got right. */
export function typingRound(g, S, env, d, n = 10) {
  const ks = cardKeys(S, g).filter(k => { const c = S.cards[k]; return Object.keys(c.ok).length && typedType(g, k, env); }).map(k => [k, retr(S.cards[k], d) + (S.cards[k].ok[typedType(g, k, env)] ? .4 : 0) + (S.cards[k].day === d ? .2 : 0) + env.rng() * .15]).sort((a, b) => a[1] - b[1]), q = [], ids = new Set();
  for (const [key] of ks) { const [id, skill] = split(key); if (ids.has(id)) continue; ids.add(id); q.push({ key, item: env.byId.get(id), skill, kind: 'drill', force: typedType(g, key, env) }); if (q.length === n) break; } return roundOf(q);
}
export const typedType = (g, key, env) => { const [id, skill] = split(key), x = env.byId.get(id); return x && g.types.find(t => t.typed && t.skill === skill && g.can(t.id, x, env) && !env.hide?.has(key + '~' + t.id))?.id; };
/** A round inside one section: what you met there and find hardest, plus up to five new ones. */
export function sectionRound(g, S, env, d, items) {
  const met = [], fresh = [], skipped = [];
  for (const x of items) { const sk = (g.all ? g.all(x, env) : g.skills(x, env)).filter(s => !env.told?.(x, s)), has = sk.filter(s => S.cards[keyOf(x.id, s)]), no = sk.filter(s => !S.cards[keyOf(x.id, s)] && typesFor(g, x, s, env).length);
    for (const s of has) if (typesFor(g, x, s, env).length) met.push([keyOf(x.id, s), x, s]); if (!no.length || (has.length && no.length && S.cards[keyOf(x.id, has.at(-1))].day === d)) continue; const s = no.find(s => !env.skip?.(x, s)); if (s) fresh.push([keyOf(x.id, s), x, s]); else if (!has.length) skipped.push([keyOf(x.id, no[0]), x, no[0]]); }
  met.sort((a, b) => score(a[0]) - score(b[0])); function score(k) { const c = S.cards[k]; return retr(c, d) + (c.day === d ? .3 : 0); }
  const ids = new Set(), slot = kind => ([key, item, skill]) => ({ key, item, skill, kind }), one = l => l.filter(([, x]) => !ids.has(x.id) && ids.add(x.id)), nu = one(fresh).slice(0, met.length > 4 ? 4 : 6), check = shuffle(one(skipped), env.rng).slice(0, nu.length < 3 ? 12 : 3), old = one(met).slice(0, Math.max(0, ROUND - nu.length * 2 - check.length)), mid = shuffle([...old.map(slot('extra')), ...check.map(slot('new'))], env.rng), h = mid.length >> 1;
  const q = [...shuffle([...mid.slice(0, h), ...nu.map(slot('new'))], env.rng), ...shuffle([...mid.slice(h), ...nu.map(slot('second'))], env.rng)];
  for (let i = 1; i < q.length; i++) if (q[i].item === q[i - 1].item) { const j = q.findIndex((s, m) => m > i && s.item !== q[i].item); if (j > 0) [q[i], q[j]] = [q[j], q[i]]; } return roundOf(q);
}
/** You said you know this one: it leaves the round, and others from the pool take its place. */
export function dropFrom(R, gone) {
  const n = R.q.length; R.q = R.q.filter((s, i) => i < R.pos || !gone(s)); if (!R.pool) return; R.pool = R.pool.filter(s => !gone(s)); let miss = n - R.q.length;
  for (const kind of ['new', '']) for (let i = 0; miss > 0 && i < R.pool.length; i++) { const s = R.pool[i]; if ((kind && s.kind !== kind) || R.q.some(q => q.item === s.item)) continue; R.pool.splice(i--, 1); R.q.push(s); miss--; }
}
export const roundOf = q => {
  return { q, pos: 0, points: 0, combo: 0, bestCombo: 0, right: 0, total: 0, missed: new Map(), newIds: new Set(), log: [] };
};

// never the same item twice in a row when anything else is left
function spread(R) { if (R.q[R.pos]?.kind === 'drill') return; const prev = R.q[R.pos - 1], now = R.q[R.pos]; if (!now || !prev || now.item !== prev.item) return; const j = R.q.findIndex((s, i) => i > R.pos && s.item !== prev.item); if (j > 0) R.q.splice(R.pos, 0, R.q.splice(j, 1)[0]); else if (now.kind === 'again' || now.kind === 'extra') R.q.length = R.pos; }

/** The question for the current slot (cached so a redraw does not change it). */
export function current(R, g, S, env, d = dayOf()) {
  const on = pushOn(S, g); if (on) tune(R, g, S, env, d, x => typesFor(g, x.item, x.skill, env)); const s = R.q[R.pos]; if (!s) return null;
  if (!s.question) { const c = S.cards[s.key], t = s.force || pickType(g, env, s.item, s.skill, s.kind === 'second' || s.kind === 'again' ? { ...(c || { ok: {} }), lt: s.avoid ?? c?.lt } : c, s.kind === 'again', on && { d, s }); env.soft = on && rate(S) < .42; env.must = s.vs; s.question = g.make(t, s.item, env); env.must = null; s.question.type = t; if (on) s.shown = before(g, S, env, d, s, g.types.find(x => x.id === t)); }
  return s.question;
}

export function answer(R, g, S, env, d, { correct, ms, confused }) {
  const s = R.q[R.pos], t = s.question.type, gram = s.item.gram, first = !R.log.some(l => l.key === s.key), types = typesFor(g, s.item, s.skill, env).length, on = pushOn(S, g);
  if (on && s.shown && s.kind !== 'drill') learnFrom(g, S, env, d, s, t, correct, s.shown);
  const elo = rated(g, S, env, d, s, t, correct), res = record(S, s.key, { type: t, correct, ms, d, repeat: s.kind === 'again', typeCount: types, confused, solo: !!g.study && types < 2, push: on, sure: !!g.types.find(x => x.id === t)?.typed });
  if (s.vs) pairSeen(S, s, correct, d);
  const T = today(S, d);
  if (res.isNew) { if (gram) T.grm = (T.grm || 0) + 1; else if (s.kind === 'new') { T.neu++; if (T.plus) T.plus = Math.max(0, T.plus - 1); S.meta.first.push(correct ? 1 : 0); if (S.meta.first.length > 40) S.meta.first.shift(); R.newIds.add(s.item.id); } else if (s.kind !== 'drill' && s.kind !== 'train') T.skl++; }
  let gain = 0; R.total++;
  if (correct) { R.combo++; R.right++; R.bestCombo = Math.max(R.bestCombo, R.combo); gain = 10 + Math.min(10, Math.floor(R.combo / 3) * 2); R.points += gain; } else R.combo = 0;
  R.log.push({ key: s.key, type: t, correct, ms, kind: s.kind });
  if (!correct && s.kind !== 'drill') {
    R.missed.set(s.key, s); const tries = R.q.filter((x, i) => i > R.pos && x.key === s.key).length;
    if (tries < (on ? 1 : 2) && !(on && s.kind === 'again') && R.q.length < ROUND + 4) {
      const again = () => ({ key: s.key, item: s.item, skill: s.skill, kind: 'again', avoid: t, ...(s.force && { force: s.force }), ...(s.vs && { vs: s.vs }) });
      const drop = () => { for (const kind of ['extra', 'weak', ...(on ? ['new'] : []), 'due', 'skill']) for (let i = R.q.length - 1; i > R.pos + 3; i--) if (R.q[i].kind === kind && !R.q[i].question) return R.q.splice(i, 1); };
      const left = R.q.length - R.pos - 1; let put = 0;
      if (s.kind !== 'again') { R.q.splice(Math.min(R.pos + 4, R.q.length), 0, again()); put++; }                       // after three others
      if (!on && (left >= 6 || s.kind === 'again') && !(s.kind === 'again' && left < 1 && R.q.length >= ROUND + 3)) { R.q.splice(Math.max(R.pos + 2, R.q.length - 1), 0, again()); put++; }   // and near the end
      while (put-- > 0 && R.q.length > ROUND) if (!drop()) break;
      while (R.q.length > ROUND + 4) { const i = R.q.findLastIndex(x => x.kind === 'again' && !x.question); if (i <= R.pos) break; R.q.splice(i, 1); }
    }
  }
  forget(env); R.pos++; spread(R); return { ...res, gain, elo, done: R.pos >= R.q.length, key: s.key, first };
}
