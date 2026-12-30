// The memory system. Pure logic, no screen code, one state object per game.
// Dates are whole day numbers. A "card" is one skill of one item, e.g. "perro|meaning" or "FR|flag".
import { fsrs, createEmptyCard, Rating } from '../vendor/ts-fsrs.js';
import { pushOn, newLimit, rate } from './push.js';

const sched = r => fsrs({ enable_short_term: false, enable_fuzz: false, request_retention: r, maximum_interval: 365 }), F = sched(0.9), FP = [.6, .65, .7, .75, .8, .85].map(sched);   // aiming for 50% waits longer before a review while it is too easy, so each one is a real effort
const later = S => FP[Math.max(0, Math.min(5, Math.round((.85 - (rate(S, 40) - .5) * 1.2 - .6) / .05)))];
const DAY = 864e5;
export const dayOf = (ms = Date.now()) => Math.floor((ms - new Date(ms).getTimezoneOffset() * 6e4 - 3 * 36e5) / DAY); // a day starts at 3 am
const date = d => new Date(d * DAY);

export const freshState = () => ({ cards: {}, meta: { points: 0, streak: 0, best: 0, lastDay: 0, days: {}, times: {}, first: [], started: 0 }, settings: {} });
export const keyOf = (id, skill) => id + '|' + skill;
export const today = (S, d) => (S.meta.days[d] ??= { rev: 0, neu: 0, skl: 0, rounds: 0, ok: 0, all: 0, plus: 0 });

// ---- grading from right or wrong and speed, against your own usual time for this question type
const median = a => { const b = [...a].sort((x, y) => x - y); return b[b.length >> 1]; };
export function grade(S, type, correct, ms) {
  if (!correct) return Rating.Again;
  const t = S.meta.times[type] || [];
  if (t.length < 8 || ms > 60000) return Rating.Good;
  const m = median(t);
  return ms > m * 1.8 ? Rating.Hard : ms < m * 0.65 ? Rating.Easy : Rating.Good;
}

const typesOk = c => { const n = Object.keys(c.ok).length; return c.one && n ? 2 : n; };   // some study cards have only one kind of question
export const retr = (c, d) => c.f ? F.retrievability({ ...c.f, due: date(c.due), last_review: date(c.last) }, date(Math.max(d, c.last))) : 0;
export const stability = c => c?.f ? c.f.stability : 0;
/** 0 new, 1 just met, 2 getting there, 3 strong */
export const level = c => { const s = stability(c); return !c || typesOk(c) < 1 ? 0 : s < 4 ? 1 : s < 14 || typesOk(c) < 2 ? 2 : 3; };

// pick the quietest day close to the target so reviews do not bunch up
function settle(S, d, days) {
  if (days < 4) return d + days;
  const w = Math.max(1, Math.round(days * 0.15)), load = {};
  for (const k in S.cards) { const x = S.cards[k].due; if (x >= d + days - w && x <= d + days + w) load[x] = (load[x] || 0) + 1; }
  let best = d + days, min = Infinity;
  for (let i = 0; i <= w; i++) for (const x of [d + days - i, d + days + i]) if ((load[x] || 0) < min) { min = load[x] || 0; best = x; }
  return best;
}

/** Record one answer. repeat = it already came up in this round after a miss. typeCount = how many question types exist for this skill. */
export function record(S, key, { type, correct, ms = 5000, d, repeat = false, typeCount = 2, confused = null, solo = false, push = false, sure = false }) {
  const isNew = !S.cards[key], c = S.cards[key] ??= { f: null, ok: {}, seen: 0, miss: 0, conf: {}, due: d, last: d, day: -1, since: d }, T = today(S, d);
  if (solo) c.one = 1; c.seen++; T.all++; if (correct) T.ok++;
  const rating = grade(S, type, correct, ms);
  if (correct) {
    if (!repeat) c.ok[type] = (c.ok[type] || 0) + 1;
    if (ms < 60000) { const t = S.meta.times[type] ??= []; t.push(ms); if (t.length > 40) t.shift(); }
  } else { c.miss++; c.lastMiss = d; if (confused) c.conf[confused] = (c.conf[confused] || 0) + 1; }
  c.lt = type;
  const firstToday = c.day !== d;
  if (firstToday || (!correct && !c.failed)) {
    if (firstToday && !isNew && c.due <= d) T.rev++;
    const prev = c.f ? { ...c.f, due: date(c.due), last_review: date(c.last) } : createEmptyCard(date(d));
    const { card } = (push ? later(S) : F).next(prev, date(d), rating);
    c.f = { stability: card.stability, difficulty: card.difficulty, reps: card.reps, lapses: card.lapses, state: card.state, elapsed_days: card.elapsed_days || 0, scheduled_days: card.scheduled_days, learning_steps: 0 };
    c.last = d; c.day = d; c.failed = !correct;
    let days = correct ? card.scheduled_days : 1;                                 // a miss always returns tomorrow
    days = Math.max(1, Math.round(days * (1 - 0.5 * Math.min(1, c.miss / c.seen * 1.5))));  // often missed means more often seen
    if (push && correct) days = Math.min(365, Math.round(days * (S.meta.push?.x || 1)));
    if (typesOk(c) < Math.min(2, typeCount) && !(push && sure && correct)) days = Math.min(days, push && rate(S) > .6 ? 8 : 2);            // one lucky guess proves little
    c.due = settle(S, d, days);
  }
  return { isNew, rating, card: c };
}

// ---- what today looks like
export const REVIEW_CAP = 45, PUSH_CAP = 90;
/** Days that were missed but did not end the streak. One a week at most. */
export const canFreeze = (froze, day) => !(froze || []).some(x => Math.abs(x - day) < 7);
/** every word or place met, without grammar, verbs, roots and phrases */
export const isExtra = k => /^[gvrp]:/.test(k);
export const metCount = S => { const o = new Set(); for (const k in S.cards) if (!isExtra(k)) o.add(k.slice(0, k.lastIndexOf('|'))); return o.size; };
/** A goal: n more words by a date. Gives how many new ones that means today. The last days are for reviews only. */
export function goalNow(S, d) {
  const g = S.settings.goal; if (!g) return null; const met = metCount(S), got = Math.max(0, met - g.from), left = Math.max(0, g.n - got), neu = S.meta.days[d]?.neu || 0, rest = g.by - g.at > 21 ? 5 : 0, days = g.by - rest - d + 1;
  if (d > g.by) return { over: true, got, left, n: g.n, by: g.by }; const need = left ? Math.ceil((left + neu) / Math.max(1, days)) : 0; return { got, left, n: g.n, by: g.by, perDay: Math.min(40, need), tight: need > 40, done: !left };
}
export const hiddenKeys = S => { const o = new Set(), r = S.meta.rep || {}; for (const k in r) if (r[k].all && !r[k].off) o.add(r[k].key); return o; };
/** What you said you know: a whole word, or one thing about a place (its flag, its capital) */
export const told = S => { const K = S.meta.know; if (!K) return () => false; const on = k => K[k] && !K[k].off; return k => !!(on(k) || on(k.slice(0, k.lastIndexOf('|')))); };
/** key: the word, or place|skill. If it was one of today's new ones, another new one may take its place. */
export function setKnown(S, key, d) { (S.meta.know ??= {})[key] = { at: Date.now() }; const know = told(S); if (Object.keys(S.cards).some(k => S.cards[k].since === d && (k === key || k.slice(0, k.lastIndexOf('|')) === key) && know(k))) { const T = today(S, d); T.plus = (T.plus || 0) + 1; } }
/** Tells which saved cards the game may ask, with the settings of now and without what you said you know */
export const asked = (S, cfg) => { const know = told(S); if (!cfg?.asks) return k => !know(k); const set = { ...cfg.defaults, ...S.settings }; return k => !know(k) && cfg.asks(k, set); };
export function plan(S, d, cfg = {}) {
  const T = S.meta.days[d] || { rev: 0, neu: 0, skl: 0, plus: 0 }, due = [];
  const noRead = (S.settings.readings ?? cfg.defaults?.readings) === false, no = hiddenKeys(S), may = asked(S, cfg); for (const k in S.cards) if (S.cards[k].due <= d && !(noRead && k.endsWith('|reading')) && !no.has(k) && may(k)) due.push(k);
  due.sort((a, b) => retr(S.cards[a], d) - retr(S.cards[b], d));                   // weakest first
  const push = pushOn(S, cfg), cap = S.settings.cap || (push ? PUSH_CAP : REVIEW_CAP), left = Math.max(0, Math.min(due.length, cap - T.rev));  // after a break the rest waits for tomorrow
  const goal = goalNow(S, d), aim = goal && !goal.over && !goal.done; let limit = push ? Math.max(newLimit(S), aim ? goal.perDay : 0) : aim ? goal.perDay : S.settings.newPerDay ?? cfg.defaults?.newPerDay ?? 8; const ft = S.meta.first.slice(-20);
  if (!push && cfg.adaptive && !aim && ft.length >= 12 && ft.reduce((a, b) => a + b, 0) / ft.length >= 0.8) limit *= 2;   // you already know these, move faster
  const load = Math.min(1, Math.max(due.length, T.rev + left) / cap), room = Math.round(limit * Math.min(1, Math.max(0, 1.35 - 1.35 * load)));
  return { due: due.slice(0, left), waiting: due.length - left, newLeft: Math.max(0, room - T.neu) + (T.plus || 0), skillLeft: Math.max(0, room - T.skl) };
}

export function finishRound(S, d, points) {
  const m = S.meta, T = today(S, d); T.rounds++; m.points += points;
  if (m.lastDay !== d) { const saved = m.lastDay === d - 2 && m.streak > 0 && canFreeze(m.froze, d - 1); if (saved) m.froze = [...(m.froze || []), d - 1].slice(-12); m.streak = m.lastDay === d - 1 || saved ? m.streak + 1 : 1; m.lastDay = d; m.best = Math.max(m.best, m.streak); }
  const old = Object.keys(m.days).filter(x => x < d - 120); for (const x of old) delete m.days[x];
}
export const streakNow = (S, d) => S.meta.lastDay >= d - 1 || (S.meta.lastDay === d - 2 && canFreeze(S.meta.froze, d - 1)) ? S.meta.streak : 0;
export const pointLevel = p => Math.floor(Math.sqrt(p / 120)) + 1;
/** learned = right in two question types and expected to last a week */
export const isLearned = c => c && typesOk(c) >= 2 && stability(c) >= 7;
export function summary(S, d, cfg) {
  const p = plan(S, d, cfg), ids = new Map(), know = told(S);
  for (const k in S.cards) { if (isExtra(k)) continue; const id = k.slice(0, k.lastIndexOf('|')), c = S.cards[k], o = ids.get(id) || { l: false, g: false }; if (isLearned(c)) o.l = true; else if (!know(k)) o.g = true; ids.set(id, o); }
  let learned = 0, growing = 0; for (const o of ids.values()) if (o.l) learned++; else if (o.g) growing++;
  return { push: pushOn(S, cfg), due: p.due.length, fresh: p.newLeft, learned, growing, streak: streakNow(S, d), started: !!S.meta.started, level: pointLevel(S.meta.points), points: S.meta.points };
}
export const trickiest = (S, n = 10, cfg) => { const may = asked(S, cfg); return Object.entries(S.cards).filter(([k, c]) => c.miss > 0 && may(k)).sort((a, b) => b[1].miss - stability(b[1]) / 10 - (a[1].miss - stability(a[1]) / 10)).slice(0, n); };

/** The level test says "you know the first N words". Words added to the list later (nu) sit in between, so an older test is read against the words it knew:
 * N moves to where its last word is now, and the words added before that point count as missed, so they get taught. Nothing is stored. */
export function placed(S, words) {
  const p = S.meta.place; if (!p || p.v || !p.n?.words || !words?.some(w => w.nu)) return p;
  let left = p.n.words, i = 0; const miss = [...p.miss || []]; for (; i < words.length && left > 0; i++) if (words[i].nu) miss.push(keyOf(words[i].id, 'meaning')); else left--;
  return { ...p, n: { ...p.n, words: i }, miss };
}
