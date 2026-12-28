// Roots and word by word lines: every entry belongs to a real word or sentence, nothing is empty, and only words already known are used as ties. node tools/roots-test.mjs
import fs from 'fs'; import assert from 'assert/strict'; import { GAMES, loadPack, makeEnv } from '../games/index.js'; import { freshState } from '../js/memory.js'; import { rootOf, kin, malayKin } from '../js/roots.js'; import { known, examplesFor } from '../js/stage.js';
const get = async p => JSON.parse(fs.readFileSync(new URL('../' + p, import.meta.url))), flat = s => s.toLowerCase().replace(/['’\s-]/g, ''), ok = s => typeof s === 'string' && s.trim() && !/[—–]|undefined|null/.test(s);
for (const id of ['spanish', 'french', 'mandarin', 'japanese', 'arabic', 'urdu']) {
  const g = GAMES[id], data = await loadPack(g, get), S = freshState(), by = new Map(data.words.map(x => [x.id, x])), bad = [], say = (x, t) => bad.push(`${x} ${t}`); S.meta.place = { at: 1, n: { words: 400 }, miss: [] }; const env = makeEnv(g, data, S);
  for (const [k, r] of Object.entries(data.roots)) {
    const x = by.get(k); if (!x) { say(k, 'no such word'); continue; } if (!Object.keys(r).length) say(k, 'empty');
    if (r.b && !(ok(r.b[0]) && r.b[0] !== x.w && ok(r.b[2]))) say(x.w, 'base ' + r.b); if (r.o && !(ok(r.o[0]) && ok(r.o[1]))) say(x.w, 'origin ' + r.o); if ('e' in r && !ok(r.e) && r.e !== 'null') say(x.w, 'relatives');
    if (r.p) { if (r.p.length < 2) say(x.w, 'one part'); for (const p of r.p) if (!ok(p[0]) || !x.w.includes(id === 'urdu' ? p[0].slice(0, -1) : p[0]) || !ok(p[2])) say(x.w, 'part ' + p); if (id === 'mandarin' && flat(r.p.map(p => p[1]).join('')) !== flat(x.r)) say(x.w, `${x.r} is not ${r.p.map(p => p[1])}`); }
    if (r.r && !/^\p{L}( \p{L}){1,4}$/u.test(r.r)) say(x.w, 'root letters ' + r.r);
  }
  const { K } = known(env); let tied = 0, kins = 0; for (const x of data.words) { const r = rootOf(env, x); if (r) tied++; const k = kin(env, x); if (k.length) kins++; for (const o of k) if (!K.has(o._i) || o === x) say(x.w, 'tied to a word not known: ' + o.w); const m = malayKin(env, x); if (m && data.extra.malay[m.o.id][2]) say(x.w, 'Malay false friend'); }
  const ns = new Set([...Object.values(data.sents).flat(), ...data.extra.phrases].map(q => q.n)); for (const [n, t] of Object.entries(data.lit)) { if (!ns.has(+n)) say(n, 'no such sentence'); if (!ok(t) || t.length > 120 || !/^[\x20-\x7e€à-ÿ]+$/i.test(t)) say(n, t); }
  let has = 0, all = 0; for (const x of data.words.slice(0, 400)) { const l = examplesFor(env, x); if (l.length) { all++; if (data.lit[l[0].n]) has++; if (l.findIndex(q => !data.lit[q.n]) < l.findLastIndex(q => data.lit[q.n]) && l.some(q => !data.lit[q.n])) say(x.w, 'a line comes late'); } }
  assert.deepEqual(bad.slice(0, 12), [], `${id}: ${bad.length} problems`);
  console.log(`${id}: ${tied} of ${data.words.length} words have a root or a tie, ${kins} share a part with one of the 400 known. ${Object.keys(data.lit).length} word by word lines. Of the first 400 words with an example, ${Math.round(has / all * 100)}% show a line first`);
}
