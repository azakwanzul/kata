// Tests the rules that keep you near half right. node tools/push-test.mjs
import fs from 'fs'; import assert from 'assert/strict'; import { GAMES, ORDER, loadPack, makeEnv } from '../games/index.js'; import { freshState, plan } from '../js/memory.js'; import { aimNow, rate, newLimit, front, pushOn } from '../js/push.js'; import { buildRound, current, answer, ROUND } from '../js/engine.js'; import { merge } from '../js/sync.js'; import { play } from './simulate.mjs';
const get = async p => JSON.parse(fs.readFileSync(new URL('../' + p, import.meta.url))), withR = r => { const S = freshState(); S.meta.push = { r }; return S; };
assert.ok(aimNow(withR(Array(24).fill(1))) < .2, 'always right: look for hard ones'); assert.ok(aimNow(withR(Array(24).fill(0))) > .8, 'always wrong: look for easy ones'); assert.equal(aimNow(freshState()), .5); assert.ok(newLimit(withR(Array(40).fill(1))) > 40); assert.ok(newLimit(withR(Array(40).fill(0))) < 10);
assert.ok(pushOn(freshState(), GAMES.spanish)); assert.ok(!pushOn({ settings: { push: false } }, GAMES.spanish));
for (const id of ORDER) {
  const g = GAMES[id], data = await loadPack(g, get), end = {};
  for (const always of [true, false]) { // someone who gets everything right moves ahead, someone who gets everything wrong does not
    const S = freshState(); let typed = 0, all = 0, news = 0; for (let r = 0; r < 8; r++) { const env = makeEnv(g, data, S, { rng: Math.random }), R = buildRound(g, S, env, 100 + r); assert.ok(R.q.length >= ROUND, id); while (R.pos < R.q.length) { const q = current(R, g, S, env, 100 + r), s = R.q[R.pos]; if (r > 3) { all++; if (q.typed || q.order) typed++; } if (s.kind === 'new') news++; answer(R, g, S, env, 100 + r, { correct: always, ms: 3000 }); } assert.ok(R.q.length <= ROUND + 4, id + ' round too long ' + R.q.length); }
    const env = makeEnv(g, data, S); end[always] = { typed: typed / all, news, at: g.study ? 0 : front(S, env, g.geo ? 'flag' : 'words') };
  }
  assert.ok(end.true.typed > end.false.typed, id + ' typed more when always right'); assert.ok(end.true.news > end.false.news, id + ' more new ones when always right'); if (!g.study) assert.ok(end.true.at > end.false.at + 20, `${id} moves ahead ${end.true.at} ${end.false.at}`);
  for (const who of ['average', 'poor']) { const { out, S, bad, dupes } = play(g, data, who, 30, { push: true }), l = out.slice(7), p = l.reduce((a, r) => a + r.fok, 0) / l.reduce((a, r) => a + r.fq, 0); assert.equal(bad, 0); assert.equal(dupes, 0); assert.ok(p > .42 && p < .64, `${id} ${who} ${p}`); assert.ok(plan(S, 20030, g).waiting < 10, 'reviews do not pile up'); console.log(`${id} ${who}: ${(p * 100).toFixed(0)}% of first tries right`); }
}
const A = freshState(), B = JSON.parse(JSON.stringify(A)), L = JSON.parse(JSON.stringify(A)), R = JSON.parse(JSON.stringify(A)); R.meta.push = { r: [1, 0], j: { words: 90 } }; assert.deepEqual(merge(B, L, R).meta.push, R.meta.push); L.meta.push = { r: [1], j: {} }; L.meta.lastDay = 5; L.meta.points = 3; R.meta.lastDay = 4; assert.deepEqual(merge(B, L, R).meta.push, L.meta.push, 'the device that played last decides');
console.log('aim for half right: all passed');
