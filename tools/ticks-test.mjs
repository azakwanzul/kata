// What is switched off in Geography settings must never be asked, even when it was met before. node tools/ticks-test.mjs
import fs from 'fs'; import assert from 'assert/strict'; import { GAMES, ORDER, loadPack, makeEnv } from '../games/index.js'; import { freshState, plan, summary, trickiest, finishRound } from '../js/memory.js';
import { buildRound, current, answer, typingRound, typedType, split } from '../js/engine.js'; import { dueRound } from '../js/extra.js';
const g = GAMES.geography, data = await loadPack(g, async p => JSON.parse(fs.readFileSync(new URL('../' + p, import.meta.url)))), ALL = Object.keys(data.packs), TOP = ['money', 'food', 'history'];
for (const push of [true, false]) {
  let seed = 11; const rng = () => (seed = seed * 16807 % 2147483647) / 2147483647, S = freshState(), met = new Set(), run = (R, env, d, see) => { while (R.pos < R.q.length) { const q = current(R, g, S, env, d), s = R.q[R.pos]; see(s, q); answer(R, g, S, env, d, { correct: rng() < .6, ms: 3000 }); } };
  S.settings = { push, packs: ALL, names: 'es', topics: TOP }; S.meta.started = 100;
  for (let d = 100; d < 125; d++) for (let k = 0; k < 4; k++) { run(buildRound(g, S, makeEnv(g, data, S, { rng }), d), makeEnv(g, data, S, { rng }), d, (s, q) => { met.add(s.item.pack); assert.ok(s.skill !== 'shape' && !/shape/i.test(q.prompt.kind + q.type) && q.type !== 'borders' && !q.opts.some(o => o.kind === 'shape'), 'nothing shown as an outline'); }); finishRound(S, d, 1); }
  assert.ok(met.has('my') && met.has('us'), 'states were met first');
  for (const id of ['FR', 'JP', 'BR']) S.cards[id + '|shape'] = { f: null, ok: { 'shape-name': 1 }, seen: 3, miss: 9, conf: {}, due: 100, last: 100, day: 100, since: 100 };   // left over from before shapes were removed
  const kept = Object.keys(S.cards).length; S.settings = { push, packs: ['country', 'landmark'], names: '', topics: ['food'] }; let n = 0;
  const ok = (key, where) => { const [id, skill] = split(key), x = data.all.find(x => x.id === id); assert.ok(['country', 'landmark'].includes(x.pack) && !['shape', 'money', 'history', 'name'].includes(skill), `${where}: ${key} is switched off`); n++; };
  for (let d = 126; d < 150; d++) {
    const env = makeEnv(g, data, S, { rng }), due = plan(S, d, g).due; due.forEach(k => ok(k, 'due')); assert.equal(summary(S, d, g).due, due.length); trickiest(S, 12, g).forEach(([k]) => ok(k, 'trickiest'));
    dueRound(g, S, env, due).q.forEach(s => ok(s.key, 'mix')); typingRound(g, S, env, d).q.forEach(s => ok(s.key, 'typing'));
    for (let k = 0; k < 3; k++) { const R = buildRound(g, S, env, d); assert.ok(R.q.length >= 5); run(R, env, d, s => ok(s.key, 'round')); }
  }
  assert.ok(Object.keys(S.cards).length >= kept, 'progress is kept'); S.settings.packs = ALL; assert.ok(plan(S, 150, g).due.some(k => k.startsWith('MY-')) || Object.keys(S.cards).some(k => k.startsWith('MY-')), 'ticking it again brings it back');
  console.log(`aim for half ${push ? 'on' : 'off'}: ${n} places checked, nothing switched off came up`);
}
for (const id of ORDER) if (!GAMES[id].geo) assert.ok(!GAMES[id].types.some(t => /pic\b/.test(t.id) && t.id !== 'verb-pick'), id + ' has no picture questions'); console.log('no picture questions in the languages');
