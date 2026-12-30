// Words first, then grammar, then sentences. A language game opens grammar at GRAMMAR known words and sentence questions at SENTENCES.
// A sentence is only used when every other word in it is known and every grammar point in it was met, so the word practised is the one new thing. Pure logic.
import { keyOf } from './memory.js';
export const GRAMMAR = 150, SENTENCES = 300;
const okCount = c => c ? Object.values(c.ok).reduce((a, b) => a + b, 0) : 0;
/** Skipped by the level test. Words the 50% aim only jumped over do not count: nobody has seen you answer them. */
const tested = (env, x, skill) => { const p = env.place, k = keyOf(x.id, skill); return !!p && !env.S.cards[k] && x._i < (p.n?.[skill === 'grammar' ? 'grammar' : 'words'] || 0) && !env.missed.has(k); };
/** What you know now: words (their places in the list) and grammar topics. Kept until the next answer. */
export function known(env) {
  if (env._known) return env._known; const S = env.S, K = new Set(), M = new Set();
  for (const x of env.data.words || []) { const c = S.cards[keyOf(x.id, 'meaning')]; if ((c && okCount(c)) || env.told?.(x, 'meaning') || tested(env, x, 'meaning')) K.add(x._i); }
  for (const x of env.grammar || []) if (S.cards[keyOf(x.id, 'grammar')] || tested(env, x, 'grammar')) M.add(x.id);
  return env._known = { K, M, n: K.size, stage: K.size >= SENTENCES ? 3 : K.size >= GRAMMAR ? 2 : 1 };
}
export const forget = env => { env._known = null; };
/** Can be read with what you know. me = the word being practised, own = the grammar topic being practised. */
export const readable = (env, s, me = -1, own = '') => { const { K, M } = known(env); return !s.x && (s.u || []).every(i => i === me || K.has(i)) && (s.g || []).every(g => g === own || M.has(g)); };
/** Sentences that have a word by word line come first. */
const litFirst = (env, l) => { const T = env.data?.lit; return T ? [...l.filter(s => T[s.n]), ...l.filter(s => !T[s.n])] : l; };
/** Sentences for practising this word, or none yet. */
export function sentencesFor(env, x) { const l = env.sents?.[x.id]; const c = env.S.cards[keyOf(x.id, 'meaning')]; if (!l || x.own || known(env).stage < 3 || (c ? okCount(c) < 2 : !tested(env, x, 'meaning'))) return []; return litFirst(env, l.filter(s => readable(env, s, x._i))); }
/** Example sentences to show after an answer: only ones you can read, at any stage. */
export const examplesFor = (env, x) => litFirst(env, (env.sents?.[x.id] || []).filter(s => readable(env, s, x._i)));
/** A grammar topic opens once enough words are known to read three of its sentences. */
export const grammarReady = (env, t) => known(env).stage >= 2 && t.q.filter(q => readable(env, q, -1, t.id)).length >= 3;
export const grammarQs = (env, t, l) => { const r = l.filter(q => readable(env, q, -1, t.id)); if (r.length) return r; const { K } = known(env), n = q => (q.x || 0) + (q.u || []).filter(i => !K.has(i)).length, low = Math.min(...l.map(n)); return l.filter(q => n(q) === low); };   // a topic met before this rule: the fewest unknown words
