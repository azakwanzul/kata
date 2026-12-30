// Questions for Geography. Pure logic.
import { level, keyOf } from './memory.js';
const shuffle = (a, r) => { for (let i = a.length - 1; i > 0; i--) { const j = r() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const TYPES = [
  { id: 'flag-name', skill: 'flag', min: 0 }, { id: 'name-flag', skill: 'flag', min: 0 },
  { id: 'map-name', skill: 'location', min: 0 }, { id: 'name-tap', skill: 'location', min: 1, w: 1.2 }, { id: 'borders', skill: 'location', min: 1 },
  { id: 'shape-name', skill: 'shape', min: 0 }, { id: 'name-shape', skill: 'shape', min: 0 },
  { id: 'cap-of', skill: 'capital', min: 0 }, { id: 'of-cap', skill: 'capital', min: 0 },
  { id: 'fname', skill: 'name', min: 0 }, { id: 'name-f', skill: 'name', min: 0 },
  { id: 'pin-name', skill: 'place', min: 0 }, { id: 'name-pin', skill: 'place', min: 0 }, { id: 'photo-name', skill: 'place', min: 0 }, { id: 'name-photo', skill: 'place', min: 0 },
  ...['flag', 'location', 'capital', 'place'].map(s => ({ id: 'type-' + s, skill: s, min: 2, w: 1.5, typed: 1 })),
  { id: 'money-of', skill: 'money', min: 0 }, { id: 'of-money', skill: 'money', min: 0 }, { id: 'food-of', skill: 'food', min: 0 }, { id: 'of-food', skill: 'food', min: 0 }, { id: 'history-of', skill: 'history', min: 0 }];
export const TOPICS = { money: 'Money', food: 'Famous food', history: 'A little history' }, FIELD = { money: 'cur', food: 'food', history: 'hist' };
const PACK = { 'MY-': 'my', 'US-': 'us', 'ct:': 'city', 'rv:': 'river', 'mt:': 'mountain', 'se:': 'sea', 'lm:': 'landmark' };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** How wide the map has to be to show all these places, and the smallest gap between two of their numbers as a share of it. */
export function pinGap(list) {
  const xs = [], ys = []; for (const i of list) { xs.push(i.c[0]); ys.push(i.c[1]); if (i.l || i.p) { xs.push(i.b[0], i.b[2]); ys.push(i.b[1], i.b[3]); } }
  const w = Math.max(Math.max(...xs) - Math.min(...xs) + 120, (Math.max(...ys) - Math.min(...ys) + 120) / .75); let d = 1e9;
  for (let a = 0; a < list.length; a++) for (let b = 0; b < a; b++) d = Math.min(d, dist(list[a].c, list[b].c)); return d / w;
}
// three places near x whose numbers will not sit on top of each other
function apart(x, ranked) {
  let best = ranked.slice(0, 3), g = -1;
  for (const min of [14, 30, 45, 60, 80, 105, 135, 170, 220, 280]) { const out = []; for (const o of ranked) { if ([x, ...out].every(y => dist(y.c, o.c) >= min)) out.push(o); if (out.length === 3) break; } if (out.length < 3) break; const k = pinGap([x, ...out]); if (k > g) { g = k; best = out; } if (k >= .12) break; }
  return best;
}

export function geoGame() {
  const C = x => x.pack === 'country', state = x => x.pack === 'my' || x.pack === 'us';
  const peers = (x, env) => env.all.filter(o => o.pack === x.pack && o !== x);
  // wrong options: rank by how believable they are for this question, with things you mixed up before on top
  function pick(item, env, skill, score, ok = () => true, n = 3) {
    const conf = env.S.cards[keyOf(item.id, skill)]?.conf || {};
    const c = peers(item, env).filter(o => o.n !== item.n && ok(o)).map(o => [score(o) + env.rng() * (env.soft ? 7 : 2) + (conf[o.id] ? 4 : 0) + (env.must === o.id ? 99 : 0), o]).sort((a, b) => b[0] - a[0]), out = [];
    for (const [, o] of c) { if (out.some(x => x.n === o.n || clashes(skill, x, o))) continue; out.push(o); if (out.length === n) break; } return out;
  }
  const clashes = (skill, a, b) => skill === 'flag' && (a.twin?.includes(b.id) || b.twin?.includes(a.id));
  const known = (o, env) => Math.max(0, 2.5 - o._i / 40);                                          // prefer names you may have heard of
  const region = (a, b) => (a.r && a.r === b.r ? 3 : a.ct && a.ct === b.ct ? 1.2 : 0) + (a.nb?.includes(b.id) ? 1.5 : 0);
  const close = (a, b, env) => 4 - Math.min(4, dist(a.c, b.c) / (C(a) ? 45 : state(a) ? 90 : 110));
  const names = (item, list, env) => { const o = shuffle([item, ...list], env.rng); return { opts: o.map(x => ({ kind: 'text', id: x.id, text: x.n })), a: o.indexOf(item) }; };
  const things = (kind, item, list, env) => { const o = shuffle([item, ...list], env.rng); return { opts: o.map(x => ({ kind, id: x.id, item: x })), a: o.indexOf(item), grid: 1 }; };
  const only = (x, env) => !env.all.some(o => o !== x && o.cur === x.cur), far = (x, o) => !x.nb?.includes(o.id) && !x.no?.includes(o.id), texts = (good, bad, env) => { const o = shuffle([good, ...bad], env.rng); return { opts: o.map(([id, text]) => ({ kind: 'text', id, text })), a: o.indexOf(good) }; };
  return {
    adaptive: true, types: TYPES,
    /** Is this saved card still wanted? What you switched off in Settings stays saved but is not asked. Countries are never asked by shape. */
    asks(key, set) { const i = key.lastIndexOf('|'), id = key.slice(0, i), s = key.slice(i + 1), pack = PACK[id.slice(0, 3)] || 'country'; return set.packs.includes(pack) && !(pack === 'country' && (s === 'shape' || (s === 'name' && !set.names) || (TOPICS[s] && !set.topics?.includes(s)))); },
    skills(x, env) { if (env.check?.has(x.id)) return this.all(x, env).filter(s => !TOPICS[s] && !env.told?.(x, s)).slice(-1); return this.all(x, env).filter(s => !env.skip?.(x, s)); },
    all(x, env) { if (C(x)) return ['flag', 'location', x.nocap ? 0 : 'capital', env.settings.names && x.ln?.[env.settings.names] ? 'name' : 0, ...Object.keys(TOPICS).filter(k => env.settings.topics?.includes(k) && x[FIELD[k]])].filter(Boolean); if (state(x)) return ['location', x.nosh ? 0 : 'shape', x.nocap ? 0 : 'capital'].filter(Boolean); return ['place']; },
    can(t, x, env) {
      if (t.startsWith('type-')) return env.settings.typing !== 'off' && (t === 'type-flag' ? C(x) && !x.twin?.length : t === 'type-location' ? C(x) || state(x) : t === 'type-capital' ? !!x.cap?.length && !x.nocap : !C(x) && !state(x));
      switch (t) { case 'flag-name': case 'name-flag': return C(x); case 'map-name': case 'name-tap': return C(x) || state(x); case 'borders': return (C(x) || x.pack === 'us') && x.nb?.length > 0 && x.nb.length < 12; case 'shape-name': case 'name-shape': return state(x) && !x.nosh; case 'cap-of': case 'of-cap': return !!x.cap?.length && !x.nocap; case 'fname': case 'name-f': return C(x) && !!env.settings.names && !!x.ln?.[env.settings.names]; case 'pin-name': return ['city', 'river', 'mountain', 'sea'].includes(x.pack); case 'name-pin': return ['city', 'river', 'mountain', 'sea'].includes(x.pack); case 'photo-name': case 'name-photo': return x.pack === 'landmark'; case 'money-of': return C(x) && !!x.cur; case 'of-money': return C(x) && !!x.cur && only(x, env); case 'food-of': case 'of-food': return C(x) && !!x.food; case 'history-of': return C(x) && !!x.hist; } return false;
    },
    make(t, x, env) {
      const noun = state(x) ? 'state' : 'country', map = state(x) ? x.pack : 'world';
      if (t.startsWith('type-')) { const skill = t.slice(5), base = { typed: 1, skill, opts: [], a: -1 }; if (skill === 'capital') return { ...base, ask: x.cap.length > 1 ? `Type a capital of ${x.n}` : `Type the capital of ${x.n}`, prompt: { kind: C(x) ? 'flag' : 'shape', item: x, label: 1 } }; const b = this.make(skill === 'flag' ? 'flag-name' : skill === 'location' ? 'map-name' : x.pack === 'landmark' ? 'photo-name' : 'pin-name', x, env); return { ...base, ask: b.ask + ' Type the name', prompt: b.prompt }; }
      switch (t) {
        case 'flag-name': case 'name-flag': { const L = pick(x, env, 'flag', o => (x.look?.includes(o.id) ? 5 : 0) + region(x, o) + known(o, env), o => !x.twin?.includes(o.id)); return t === 'flag-name' ? { ask: 'Whose flag is this?', prompt: { kind: 'flag', item: x }, ...names(x, L, env) } : { ask: 'Pick the flag', prompt: { kind: 'text', text: x.n, big: 1 }, ...things('flag', x, L, env) }; }
        case 'map-name': return { ask: `Which ${noun} is highlighted?`, prompt: { kind: 'map', map, item: x }, ...names(x, pick(x, env, 'location', o => close(x, o) * 1.3 + region(x, o)), env) };
        case 'name-tap': return { ask: `Find this ${noun} on the map`, prompt: { kind: 'tap', map, item: x }, opts: [], a: -1 };
        case 'borders': { const R = env.byId.get(x.nb[env.rng() * x.nb.length | 0]), bad = pick(x, env, 'location', o => close(x, o) * 1.5 + region(x, o), o => !x.nb.includes(o.id) && !x.nx?.includes(o.id) && !o.nb?.includes(x.id)); const o = shuffle([R, ...bad], env.rng); return { ask: `Which of these borders ${x.n}?`, prompt: { kind: 'shapeName', item: x }, opts: o.map(y => ({ kind: 'text', id: y.id, text: y.n })), a: o.indexOf(R) }; }
        case 'shape-name': case 'name-shape': { const sim = o => { const i = x.sim?.indexOf(o.id) ?? -1; return i >= 0 ? 4.5 - i * 0.5 : 0; }, L = pick(x, env, 'shape', o => sim(o) + region(x, o) * 0.8 + known(o, env), o => !o.nosh); return t === 'shape-name' ? { ask: `Which ${noun} has this shape?`, prompt: { kind: 'shape', item: x }, ...names(x, L, env) } : { ask: 'Pick the right shape', note: 'North is up. Not to scale.', prompt: { kind: 'text', text: x.n, big: 1 }, ...things('shape', x, L, env) }; }
        case 'cap-of': { const good = x.cap[0], no = new Set([...(x.cap || []), ...(x.capx || [])]), cand = []; (x.city || []).filter(c => !no.has(c)).slice(0, 3).forEach((c, i) => cand.push([5 - i + env.rng() * 2, c])); for (const o of peers(x, env)) if (o.cap?.length && !no.has(o.cap[0])) cand.push([region(x, o) + close(x, o) * 0.7 + known(o, env) + env.rng() * 2, o.cap[0], o.id]); cand.sort((a, b) => b[0] - a[0]); const bad = []; for (const c of cand) if (!bad.some(b => b[1] === c[1]) && bad.length < 3) bad.push(c); const o = shuffle([[0, good, x.id], ...bad], env.rng); return { ask: x.cap.length > 1 ? `Which is a capital of ${x.n}?` : `What is the capital of ${x.n}?`, prompt: { kind: C(x) ? 'flag' : 'shape', item: x, label: 1 }, opts: o.map(c => ({ kind: 'text', id: c[2] || c[1], text: c[1] })), a: o.findIndex(c => c[1] === good) }; }
        case 'of-cap': { const n = env.S.cards[keyOf(x.id, 'capital')]?.seen || 0, cap = x.cap[n % x.cap.length]; return { ask: `${cap} is ${x.cap.length > 1 ? 'a' : 'the'} capital of which ${noun}?`, prompt: { kind: 'text', text: cap, big: 1 }, ...names(x, pick(x, env, 'capital', o => region(x, o) + close(x, o) + known(o, env)), env) }; }
        case 'fname': { const l = env.settings.names; return { ask: 'Which country is this?', prompt: { kind: 'foreign', text: x.ln[l], rom: x.rn?.[l], lang: l }, ...names(x, pick(x, env, 'name', o => region(x, o) + known(o, env)), env) }; }
        case 'name-f': { const l = env.settings.names, o = shuffle([x, ...pick(x, env, 'name', o => region(x, o) + known(o, env), o => !!o.ln?.[l])], env.rng); return { ask: `Pick the name of ${x.n}`, prompt: { kind: 'flag', item: x, label: 1 }, opts: o.map(y => ({ kind: 'foreign', id: y.id, text: y.ln[l], rom: y.rn?.[l], lang: l })), a: o.indexOf(x) }; }
        case 'money-of': { const bad = []; for (const o of pick(x, env, 'money', o => region(x, o) + known(o, env), o => !!o.cur && o.cur !== x.cur, 40)) if (bad.length < 3 && !bad.some(b => b[1] === o.cur)) bad.push([o.id, o.cur]); return { ask: `What money do people use in ${x.n}?`, prompt: { kind: 'flag', item: x, label: 1 }, grid: 1, ...texts([x.id, x.cur], bad, env) }; }
        case 'of-money': return { ask: 'Which country uses this money?', prompt: { kind: 'text', text: x.cur, big: 1 }, ...names(x, pick(x, env, 'money', o => region(x, o) + known(o, env), o => !!o.cur), env) };
        case 'food-of': return { ask: 'Which country is best known for this dish?', prompt: { kind: 'text', text: x.food, big: 1 }, ...names(x, pick(x, env, 'food', o => region(x, o) + known(o, env) * 1.5, o => far(x, o)), env) };
        case 'of-food': return { ask: `Which dish is ${x.n} known for?`, prompt: { kind: 'flag', item: x, label: 1 }, ...texts([x.id, x.food], pick(x, env, 'food', o => region(x, o) + known(o, env), o => !!o.food && far(x, o) && !o.no?.includes(x.id)).map(o => [o.id, o.food]), env) };
        case 'history-of': return { ask: 'Which country is this about?', prompt: { kind: 'text', text: x.hist + '.' }, ...names(x, pick(x, env, 'history', o => region(x, o) + known(o, env) * 1.3), env) };
        case 'pin-name': { const w = { city: 'city', river: 'river', mountain: 'mountain range', sea: x.k === 'strait' ? 'strait' : 'sea' }[x.pack]; return { ask: `Which ${w} is this?`, prompt: { kind: 'map', map: 'world', item: x, pin: 1 }, ...names(x, pick(x, env, 'place', o => close(x, o) * 1.2 + (o.k === x.k ? 1 : 0) + (o.iso && o.iso === x.iso ? 1.5 : 0), o => x.pack !== 'sea' || !/Strait|Channel|Passage/.test(x.n) || o.k === 'strait'), env) }; }
        case 'name-pin': { const L = apart(x, pick(x, env, 'place', o => close(x, o), o => dist(o.c, x.c) > 14 && dist(o.c, x.c) < 900, 60)), o = shuffle([x, ...L], env.rng); return { ask: `Where is ${x.pack === 'city' || x.n === 'Hudson Bay' ? '' : 'the '}${x.n}?`, prompt: { kind: 'pins', map: 'world', items: o }, opts: o.map((y, i) => ({ kind: 'text', id: y.id, text: (y.l ? 'River ' : y.p ? 'Area ' : 'Pin ') + (i + 1) })), a: o.indexOf(x), grid: 1 }; }
        case 'photo-name': case 'name-photo': { const L = pick(x, env, 'place', o => (o.iso === x.iso ? 1.5 : 0) + close(x, o) + env.rng() * 2, o => dist(o.c, x.c) > 2); return t === 'photo-name' ? { ask: 'What place is this?', prompt: { kind: 'photo', item: x }, ...names(x, L, env) } : { ask: 'Pick the photo', prompt: { kind: 'text', text: x.n, big: 1 }, ...things('photo', x, L, env) }; }
      }
    }
  };
}
