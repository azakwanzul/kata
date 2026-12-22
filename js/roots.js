// The root of a word, tied to something already known: English, Malay or another word of the same language. Pure logic, the screen code draws it.
import { known } from './stage.js';
const HAN = /\p{Script=Han}/u, DULL = new Set('子的了儿着们');
const partsOf = (env, x) => { // what a word can share with others
  const r = env.data.roots?.[x.id] || {}, L = env.lang; if (L === 'zh' || L === 'ja') return [...new Set([...x.w].filter(c => HAN.test(c) && !DULL.has(c)))];
  if (L === 'ar') { const k = (r.r || x.root || '').replace(/[^\p{L}]/gu, ''); return k.length > 2 ? [k] : []; } return [...new Set([r.b?.[0], x.w].filter(Boolean))]; };
const index = env => env.data._kin ??= (() => { const m = new Map(); for (const x of env.data.words) for (const p of partsOf(env, x)) m.has(p) ? m.get(p).push(x) : m.set(p, [x]); return m; })();
/** Words he already knows that share a part with this one, most common first. */
export function kin(env, x, n = 2) { if (!env.data.roots || x.own) return []; const { K } = known(env), out = new Set(); const base = env.data.roots[x.id]?.b?.[0]; for (const p of partsOf(env, x)) for (const o of index(env).get(p) || []) if (o !== x && o.w !== x.w && o.w !== base && K.has(o._i)) out.add(o); return [...out].sort((a, b) => a._i - b._i).slice(0, n); }
/** The Malay link of the word itself, or of another word from the same Arabic root. Warnings about false friends are not passed on. */
export function malayKin(env, x) { const M = env.extra?.malay; if (!M || env.lang !== 'ar' || M[x.id]) return null; for (const p of partsOf(env, x)) for (const o of index(env).get(p) || []) { const m = M[o.id]; if (o !== x && m && !m[2]) return { o, m: m[0] }; } return null; }
/** Everything to say about the root of a word, or null. */
export function rootOf(env, x) { if (x.own || x.letter) return null; const r = env.data.roots?.[x.id], k = kin(env, x), m = malayKin(env, x), rr = env.lang === 'ar' ? r?.r || (x.root && [...x.root.replace(/[^\p{L}]/gu, '')].join(' ')) : ''; return r || k.length || m || rr ? { ...r, r: rr, kin: k, malay: m } : null; }
