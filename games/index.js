// One settings entry per game. The engine is shared, everything here is what makes a game different.
import { langGame } from '../js/lang.js';
import { extraItems } from '../js/extra.js';
import { geoGame } from '../js/geo.js';
import { placed, told } from '../js/memory.js';

const common = { push: true, newPerDay: 8, typing: 'more' };
export const GAMES = {
  spanish: { id: 'spanish', name: 'Spanish', mark: 'ñ', lang: 'es', tag: 'es', unit: 'words', ...langGame('es'), defaults: { ...common, sounds: true } },
  french: { id: 'french', name: 'French', mark: 'ç', lang: 'fr', tag: 'fr', unit: 'words', sounds: true, ...langGame('fr'), defaults: { ...common, sounds: true } },
  mandarin: { id: 'mandarin', name: 'Mandarin', mark: '字', lang: 'zh', tag: 'zh-Hans', unit: 'words', font: 'mandarin', ...langGame('zh'), defaults: { ...common, pinyin: 'first', sounds: true, readings: false } },
  japanese: { id: 'japanese', name: 'Japanese', mark: 'あ', lang: 'ja', tag: 'ja', unit: 'words', font: 'japanese', starter: ['hiragana', 'katakana'], ...langGame('ja'), defaults: { ...common, romaji: 'first', furigana: 'fade', readings: false, starter: [] } },
  arabic: { id: 'arabic', name: 'Arabic', mark: 'ع', lang: 'ar', tag: 'ar', rtl: true, unit: 'words', font: 'arabic', starter: ['letters'], ...langGame('ar'), defaults: { ...common, harakat: 'always', translit: 'off', readings: true, starter: [] } },
  urdu: { id: 'urdu', name: 'Urdu', mark: 'ٹ', lang: 'ur', tag: 'ur', rtl: true, unit: 'words', font: 'arabic', starter: ['letters'], ...langGame('ur'), defaults: { ...common, translit: 'always', nastaliq: false, readings: false, starter: ['letters'] } },
  geography: { id: 'geography', name: 'Geography', mark: 'globe', geo: true, unit: 'places', ...geoGame(), defaults: { ...common, packs: ['country', 'landmark'], names: '', topics: ['money', 'food', 'history'] } },
};
export const ORDER = ['urdu', 'mandarin', 'spanish', 'geography', 'japanese', 'arabic', 'french'];
export const PACKS = { country: 'Countries', landmark: 'Landmarks', my: 'Malaysian states', us: 'US states', city: 'Major cities', river: 'Rivers', mountain: 'Mountain ranges', sea: 'Seas and straits' };

/** Loads the data pack of one game. getJson(path) lets the simulation use the same code. */
export async function loadPack(g, getJson) {
  const D = `data/${g.id}/`;
  if (g.study) return g.readPack(await getJson(D + 'pack.json'));
  if (!g.geo) {
    const none = () => ({}), [words, sents, starter, grammar, extra, roots, lit, sounds] = await Promise.all([getJson(D + 'words.json'), getJson(D + 'sent.json'), g.starter ? getJson(D + 'starter.json') : {}, getJson(D + 'grammar.json'), getJson(D + 'extra.json'), getJson(D + 'roots.json').catch(none), getJson(D + 'lit.json').catch(none), g.sounds ? getJson(D + 'sounds.json').catch(none) : null]);
    grammar.forEach((x, i) => { x._i = i; x.gram = true; });
    words.forEach((w, i) => { w._i = i; w.s ||= []; w.alt ||= []; });
    const letters = Object.entries(starter).flatMap(([set, l]) => l.map(x => ({ ...x, set, letter: true }))); letters.forEach((x, i) => x._i = i);
    return { words, sents, letters, grammar, extra, roots, lit, sounds, extras: extraItems(g.lang, extra, new Map(words.map(w => [w.id, w]))) };
  }
  const [countries, places, world, my, us, shapes, names, extra] = await Promise.all(['countries', 'places', 'world', 'my', 'us', 'shapes', 'names', 'extra'].map(f => getJson(D + f + '.json')));
  const packs = { country: countries.map(c => ({ ...c, ...extra[c.id], c: world.c[c.id].c, rn: names[c.id] })), my: my.items.map(c => ({ ...c, c: my.map.c[c.id].c })), us: us.items.map(c => ({ ...c, c: us.map.c[c.id].c })) };
  for (const k of ['landmark', 'city', 'river', 'mountain', 'sea']) packs[k] = places[k];
  const all = []; for (const k in packs) packs[k].forEach((x, i) => { x.pack = k; x._i = i; all.push(x); });
  return { all, packs, shapes, maps: { world, my: my.map, us: us.map } };
}

/** The list new items are taken from, in learning order, for the current settings. */
export function makeEnv(g, data, S, { rng = Math.random } = {}) {
  const settings = { ...g.defaults, ...S.settings }; let items, own = [];
  if (g.study) items = g.order(data, settings); else if (g.geo) {
    const on = settings.packs.filter(p => data.packs[p]), lists = on.map(p => data.packs[p]), main = on.includes('country') ? data.packs.country : null; items = [];
    if (main && on.length > 1) { // two or three countries, then one from the other packs in turn
      const rest = on.filter(p => p !== 'country').map(p => [...data.packs[p]]), gap = on.length === 2 && on.includes('landmark') ? 4 : 2; let r = 0;
      main.forEach((c, i) => { items.push(c); if (i >= 7 && i % gap === gap - 1) for (let t = 0; t < rest.length; t++) { const l = rest[r++ % rest.length]; if (l.length) { items.push(l.shift()); break; } } }); rest.forEach(l => items.push(...l));
    } else { const ls = lists.map(l => [...l]); while (ls.some(l => l.length)) for (const l of ls) if (l.length) items.push(l.shift()); }
  } else {
    const st = data.letters.filter(l => settings.starter?.includes(l.set)); items = [];
    if (st.length) { const w = [...data.words]; while (st.length) items.push(...st.splice(0, 5), ...w.splice(0, 3)); items.push(...w); } else items = data.words;
    // your own words come first, then the ones you asked to learn soon
    const O = Object.entries(S.meta.own || {}).filter(([, o]) => !o.off).sort((a, b) => a[1].at - b[1].at), by = new Map(data.words.map(x => [x.id, x])), soon = O.map(([id, o]) => o.w ? null : by.get(id)).filter(Boolean);
    own = O.filter(([, o]) => o.w).map(([id, o]) => ({ id, w: o.w, r: o.r, t: o.t, a: o.a, sx: o.sx, g: o.g, pos: /^to /.test(o.g) ? 'verb' : 'noun', s: [], alt: [], own: 1, _i: 300 }));
    if (O.length) items = [...own, ...soon, ...items.filter(x => !soon.includes(x))];
  }
  // what you said you know is never new again
  const T = told(S), know = (x, s) => T(x.id + '|' + s), all0 = { settings: { ...settings, topics: [] } }; if (S.meta.know) items = items.filter(x => g.geo ? !g.all(x, all0).every(s => know(x, s)) : g.study || !know(x, x.letter ? 'letter' : 'meaning'));
  const pool = g.geo || g.study ? data.all : [...data.words, ...data.letters, ...data.grammar, ...data.extras], base = data._by ??= new Map(pool.map(x => [x.id, x])), byId = own.length ? { get: id => base.get(id) || own.find(x => x.id === id) } : base;
  // after a level test: skip what you know, start with what the test caught, and slip in one known item in six as a check
  const J = settings.push ? S.meta.push?.j || {} : {}, P0 = placed(S, data.words), P = P0 || (Object.keys(J).length ? { n: {} } : null), N = l => J[l] ?? P?.n[l] ?? 0, miss = new Set(P?.miss), lane = (x, s) => x.gram ? 'grammar' : g.geo ? (x.pack === 'country' ? s : x.pack) : x.letter ? '' : 'words';
  const skip = g.study ? x => settings.known.includes(x.u) : (x, s) => know(x, s) || !!P && !x.own && !x.verb && !x.fam && !x.phrase && x._i < N(lane(x, s)) && !S.cards[x.id + '|' + s] && !miss.has(x.id + '|' + s);
  const size = l => l === 'words' ? data.words.length : l === 'grammar' ? data.grammar.length : (data.packs?.[l] || data.packs?.country || [1]).length;
  let check = new Set();
  if (g.study) items = items.filter(x => !skip(x)); else if (P) {
    const first = [], fresh = [], known = [], env0 = { S, settings: { ...settings, topics: [] }, skip, told: know }, has = new Set(Object.keys(S.cards).map(k => k.slice(0, k.lastIndexOf('|')))), mid = new Set([...miss].map(k => k.slice(0, k.lastIndexOf('|'))));
    for (const x of items) { if (x.own) continue; if (mid.has(x.id)) first.push(x); else if (g.geo ? g.skills(x, env0).length : !skip(x, 'meaning')) fresh.push(x); else if (!has.has(x.id)) known.push(x); }
    check = new Set(known.map(x => x.id)); known.sort((a, b) => (a._i * 7919 + 13) % 1009 - (b._i * 7919 + 13) % 1009); items = [...own, ...first];
    fresh.forEach((x, i) => { items.push(x); if (i % 5 === 4 && known.length) items.push(known.shift()); }); items.push(...known);
  }
  // questions you reported: that kind of question, or only that sentence, stays away
  const hide = new Set(), badN = new Set(); let sents = data.sents; for (const r of Object.values(S.meta.rep || {})) if (!r.off) { if (r.n) { badN.add(r.n); if (sents?.[r.id]?.some(s => s.n === r.n)) { if (sents === data.sents) sents = { ...sents }; sents[r.id] = sents[r.id].filter(s => s.n !== r.n); if (!sents[r.id].length) delete sents[r.id]; } } else hide.add(r.key + '~' + r.t); }
  const ids = S => { const o = new Set(); for (const k in S.cards) o.add(k.slice(0, k.lastIndexOf('|'))); const on = new Set(items); return [...o].filter(id => on.has(byId.get(id))); };
  return { S, rng, lang: g.lang, settings, items, byId, all: data.all, words: own.length ? [...own, ...data.words] : data.words, own, letters: data.letters, sents, hide, badN, extra: data.extra, startedIds: ids, grammar: data.grammar, skip, told: know, check, place: P0, missed: miss, data, lane, size, skillsOf: x => g.geo ? g.all(x, { settings: { ...settings, topics: [] } }) : g.study ? [] : ['meaning'] };
}
