// One settings entry per game. The engine is shared, everything here is what makes a game different.
import { langGame } from '../js/lang.js';
import { geoGame } from '../js/geo.js';

const common = { newPerDay: 8 };
export const GAMES = {
  spanish: { id: 'spanish', name: 'Spanish', mark: 'ñ', lang: 'es', tag: 'es', unit: 'words', ...langGame('es'), defaults: { ...common } },
  mandarin: { id: 'mandarin', name: 'Mandarin', mark: '字', lang: 'zh', tag: 'zh-Hans', unit: 'words', font: 'mandarin', ...langGame('zh'), defaults: { ...common, pinyin: 'fade', sounds: true, readings: true } },
  japanese: { id: 'japanese', name: 'Japanese', mark: 'あ', lang: 'ja', tag: 'ja', unit: 'words', font: 'japanese', starter: ['hiragana', 'katakana'], ...langGame('ja'), defaults: { ...common, romaji: 'always', furigana: 'fade', readings: true, starter: [] } },
  arabic: { id: 'arabic', name: 'Arabic', mark: 'ع', lang: 'ar', tag: 'ar', rtl: true, unit: 'words', font: 'arabic', starter: ['letters'], ...langGame('ar'), defaults: { ...common, harakat: 'always', translit: 'always', readings: true, starter: [] } },
  geography: { id: 'geography', name: 'Geography', mark: 'globe', geo: true, unit: 'places', ...geoGame(), defaults: { ...common, packs: ['country', 'landmark'], names: '' } }
};
export const ORDER = ['spanish', 'mandarin', 'japanese', 'arabic', 'geography'];
export const PACKS = { country: 'Countries', landmark: 'Landmarks', my: 'Malaysian states', us: 'US states', city: 'Major cities', river: 'Rivers', mountain: 'Mountain ranges', sea: 'Seas and straits' };

/** Loads the data pack of one game. getJson(path) lets the simulation use the same code. */
export async function loadPack(g, getJson) {
  const D = `data/${g.id}/`;
  if (!g.geo) {
    const [words, sents, starter] = await Promise.all([getJson(D + 'words.json'), getJson(D + 'sent.json'), g.starter ? getJson(D + 'starter.json') : {}]);
    words.forEach((w, i) => { w._i = i; w.s ||= []; w.alt ||= []; });
    const letters = Object.entries(starter).flatMap(([set, l]) => l.map(x => ({ ...x, set, letter: true }))); letters.forEach((x, i) => x._i = i);
    return { words, sents, letters };
  }
  const [countries, places, world, my, us, shapes, names] = await Promise.all(['countries', 'places', 'world', 'my', 'us', 'shapes', 'names'].map(f => getJson(D + f + '.json')));
  const packs = { country: countries.map(c => ({ ...c, c: world.c[c.id].c, rn: names[c.id] })), my: my.items.map(c => ({ ...c, c: my.map.c[c.id].c })), us: us.items.map(c => ({ ...c, c: us.map.c[c.id].c })) };
  for (const k of ['landmark', 'city', 'river', 'mountain', 'sea']) packs[k] = places[k];
  const all = []; for (const k in packs) packs[k].forEach((x, i) => { x.pack = k; x._i = i; all.push(x); });
  return { all, packs, shapes, maps: { world, my: my.map, us: us.map } };
}

/** The list new items are taken from, in learning order, for the current settings. */
export function makeEnv(g, data, S, { rng = Math.random } = {}) {
  const settings = { ...g.defaults, ...S.settings }; let items;
  if (g.geo) {
    const on = settings.packs.filter(p => data.packs[p]), lists = on.map(p => data.packs[p]), main = on.includes('country') ? data.packs.country : null; items = [];
    if (main && on.length > 1) { // two or three countries, then one from the other packs in turn
      const rest = on.filter(p => p !== 'country').map(p => [...data.packs[p]]), gap = on.length === 2 && on.includes('landmark') ? 4 : 2; let r = 0;
      main.forEach((c, i) => { items.push(c); if (i >= 7 && i % gap === gap - 1) for (let t = 0; t < rest.length; t++) { const l = rest[r++ % rest.length]; if (l.length) { items.push(l.shift()); break; } } }); rest.forEach(l => items.push(...l));
    } else { const ls = lists.map(l => [...l]); while (ls.some(l => l.length)) for (const l of ls) if (l.length) items.push(l.shift()); }
  } else {
    const st = data.letters.filter(l => settings.starter?.includes(l.set)); items = [];
    if (st.length) { const w = [...data.words]; while (st.length) items.push(...st.splice(0, 5), ...w.splice(0, 3)); items.push(...w); } else items = data.words;
  }
  const pool = g.geo ? data.all : [...data.words, ...data.letters], byId = data._by ??= new Map(pool.map(x => [x.id, x])), on = new Set(items);
  const ids = S => { const o = new Set(); for (const k in S.cards) o.add(k.slice(0, k.lastIndexOf('|'))); return [...o].filter(id => on.has(byId.get(id))); };
  return { S, rng, settings, items, byId, all: data.all, words: data.words, letters: data.letters, sents: data.sents, startedIds: ids, data };
}
