// Mix-ups: two things you took for each other. Every wrong pick is already kept with its card (conf), this finds the pairs in it. Pure logic.
import { keyOf, asked } from './memory.js';
import { clash } from './lang.js';
const SKILLS = { meaning: ['word-mean', 'mean-word'], letter: ['let-sound', 'sound-let'], flag: ['flag-name', 'name-flag'], location: ['map-name'], capital: ['of-cap'], place: ['pin-name', 'photo-name'], name: ['fname'] };
export const pairId = (a, b, skill) => [a, b].sort().join('~') + '|' + skill;
const count = (S, a, b, skill) => (S.cards[keyOf(a, skill)]?.conf?.[b] || 0) + (S.cards[keyOf(b, skill)]?.conf?.[a] || 0);
/** Both answers could be right, or both look the same, so telling them apart cannot be asked */
const same = (g, a, b, skill) => a.pack !== b.pack || !!a.letter !== !!b.letter || (a.letter ? a.set !== b.set || a.t === b.t : g.geo ? skill === 'flag' && (a.twin?.includes(b.id) || b.twin?.includes(a.id)) : clash(a, b) || (g.lang === 'ja' || g.lang === 'ur' ? a.t === b.t : g.lang === 'zh' && a.r === b.r));
const typesOf = (g, env, x, skill) => SKILLS[skill].filter(t => g.can(t, x, env) && !env.hide?.has(keyOf(x.id, skill) + '~' + t));

/** Pairs still to work on, the most mixed up first. A pair is done after a clean answer on two different days, and comes back if you mix it up again. */
export function pairs(g, S, env) {
  const may = asked(S, g), out = new Map();
  for (const k in S.cards) {
    const i = k.lastIndexOf('|'), id = k.slice(0, i), skill = k.slice(i + 1); if (!SKILLS[skill] || !may(k)) continue; const a = env.byId.get(id); if (!a || a.verb || a.fam || a.phrase || a.gram) continue;
    for (const o in S.cards[k].conf) {
      const p = pairId(id, o, skill), b = env.byId.get(o); if (out.has(p) || !b || b === a || !may(keyOf(o, skill)) || same(g, a, b, skill)) continue;
      if (!S.cards[keyOf(o, skill)] && !env.skip?.(b, skill)) continue;                       // only picked by chance: you have not met it yet
      if (!typesOf(g, env, a, skill).length || !typesOf(g, env, b, skill).length) continue;
      const n = count(S, id, o, skill), m = S.meta.pairs?.[p]; if (m && m.r >= 2 && m.n >= n) continue;
      out.set(p, { id: p, a, b, skill, n, last: Math.max(S.cards[k].lastMiss ?? 0, S.cards[keyOf(o, skill)]?.lastMiss ?? 0) });
    }
  }
  return [...out.values()].sort((x, y) => y.n - x.n || y.last - x.last);
}
/** Each pair is asked both ways, the second one later in the round, and the other half is always among the choices. */
export function pairSlots(g, S, env, n = 6) {
  const used = new Set(), l = []; for (const p of pairs(g, S, env)) { const k = [p.a.id, p.b.id]; if (k.some(x => used.has(x))) continue; k.forEach(x => used.add(x)); l.push(p); if (l.length === n) break; }
  const slot = (p, x, o, i) => { const t = typesOf(g, env, x, p.skill); return { key: keyOf(x.id, p.skill), item: x, skill: p.skill, kind: 'train', vs: o.id, force: t[i % t.length] }; }, turn = l.map(() => env.rng() < .5), r = env.rng() < .5 ? 1 : 0;
  return [...l.map((p, i) => turn[i] ? slot(p, p.a, p.b, i + r) : slot(p, p.b, p.a, i + r)), ...l.map((p, i) => turn[i] ? slot(p, p.b, p.a, i + r) : slot(p, p.a, p.b, i + r))];
}
/** After an answer in a Mix-ups round. Only the first answer of a day can count as clean. */
export function pairSeen(S, s, right, d) {
  const id = pairId(s.item.id, s.vs, s.skill), P = S.meta.pairs ??= {}, m = P[id] || { r: 0, d: -1 };
  P[id] = { n: count(S, s.item.id, s.vs, s.skill), r: !right ? 0 : m.d === d ? m.r : (m.n < count(S, s.item.id, s.vs, s.skill) ? 0 : m.r) + 1, d, at: Date.now() };
}
