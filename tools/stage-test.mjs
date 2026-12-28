// Words first, then grammar, then sentences. A simulated learner who knows the first N words must never be shown a sentence
// with an unknown word or unmet grammar, and this prints how many words still get sentence questions. node tools/stage-test.mjs
import fs from 'fs'; import { known, readable, sentencesFor, examplesFor, grammarReady, grammarQs, forget, GRAMMAR, SENTENCES } from '../js/stage.js'; import { keyOf } from '../js/memory.js';
const get = p => JSON.parse(fs.readFileSync(new URL('../' + p, import.meta.url))); let bad = 0;
for (const g of ['spanish', 'mandarin', 'japanese', 'arabic', 'urdu']) {
  const words = get(`data/${g}/words.json`).map((w, i) => ({ ...w, _i: i })), sents = get(`data/${g}/sent.json`), grammar = get(`data/${g}/grammar.json`).map(t => ({ ...t, gram: 1 }));
  const row = [];
  for (const N of [100, 150, 300, 500, 1000, 2000]) {
    const cards = {}; for (const w of words.slice(0, N)) cards[keyOf(w.id, 'meaning')] = { ok: { meaning: 2 } };
    const env = { S: { cards, meta: {} }, data: { words }, sents, grammar }; forget(env);
    const open = grammar.filter(t => grammarReady(env, t)); for (const t of open) cards[keyOf(t.id, 'grammar')] = {}; forget(env);
    const k = known(env); let with_ = 0, ex = 0;
    for (const w of words.slice(0, N)) { const l = sentencesFor(env, w); if (l.length) with_++; if (examplesFor(env, w).length) ex++;
      for (const s of [...l, ...examplesFor(env, w)]) if (s.x || (s.u || []).some(i => i !== w._i && i >= N) || (s.g || []).some(t => !cards[keyOf(t, 'grammar')])) bad++; }
    for (const t of open) for (const q of grammarQs(env, t, t.q)) if (q.x || (q.u || []).some(i => i >= N)) bad++;
    row.push(`${N} known: stage ${k.stage}, grammar ${open.length}/${grammar.length}, sentence questions for ${with_} words, examples for ${ex}`);
  }
  console.log(g + '\n  ' + row.join('\n  '));
}
{ // the same through real rounds, where the 50% aim jumps ahead: known means answered right, never jumped over
  const { GAMES, loadPack, makeEnv } = await import('../games/index.js'), M = await import('../js/memory.js'), En = await import('../js/engine.js');
  for (const id of ['spanish', 'mandarin', 'japanese', 'arabic', 'urdu']) { const g = GAMES[id], data = await loadPack(g, async p => get(p)), S = M.freshState(); let seed = 7, shown = 0, wrong = 0, early = 0; const rng = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const met = i => Object.keys(S.cards[data.words[i].id + '|meaning']?.ok || {}).length > 0;
    for (let d = 100; d < 122; d++) for (let k = 0; k < 3; k++) { const env = makeEnv(g, data, S, { rng }), R = En.buildRound(g, S, env, d); while (R.pos < R.q.length) { const q = En.current(R, g, S, env, d), x = R.q[R.pos].item; if (q.s && !x.own && !x.phrase) { shown++; const real = data.words.filter((w, i) => met(i)).length; if (real < (x.gram ? GRAMMAR : SENTENCES)) early++; if (q.s.x || (q.s.u || []).some(i => i !== x._i && !met(i))) wrong++; } En.answer(R, g, S, env, d, { correct: rng() < .7, ms: 3000 }); } M.finishRound(S, d, 1); }
    const n = known(makeEnv(g, data, S)).n, real = data.words.filter((w, i) => met(i)).length; if (n !== real) bad++; bad += wrong + early; console.log(`${id}: 66 real rounds, ${real} words known, ${shown} sentence and grammar questions, ${wrong} with an unknown word, ${early} too early`); if (!shown) bad++; } }
console.log(bad ? `FAIL: ${bad} sentences with something unknown` : 'ok: no sentence shows an unknown word or unmet grammar'); process.exit(bad ? 1 : 0);
