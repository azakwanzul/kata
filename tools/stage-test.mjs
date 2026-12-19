// Words first, then grammar, then sentences. A simulated learner who knows the first N words must never be shown a sentence
// with an unknown word or unmet grammar, and this prints how many words still get sentence questions. node tools/stage-test.mjs
import fs from 'fs'; import { known, readable, sentencesFor, examplesFor, grammarReady, grammarQs, forget, GRAMMAR, SENTENCES } from '../js/stage.js'; import { keyOf } from '../js/memory.js';
const get = p => JSON.parse(fs.readFileSync(new URL('../' + p, import.meta.url))); let bad = 0;
for (const g of ['spanish', 'mandarin', 'japanese', 'arabic']) {
  const words = get(`data/${g}/words.json`).map((w, i) => ({ ...w, _i: i })), sents = get(`data/${g}/sent.json`), grammar = get(`data/${g}/grammar.json`).map(t => ({ ...t, gram: 1 }));
  const row = [];
  for (const N of [100, 150, 300, 500, 1000, 2000]) {
    const cards = {}; for (const w of words.slice(0, N)) cards[keyOf(w.id, 'meaning')] = { ok: { meaning: 2 } };
    const env = { S: { cards }, data: { words }, sents, grammar }; forget(env);
    const open = grammar.filter(t => grammarReady(env, t)); for (const t of open) cards[keyOf(t.id, 'grammar')] = {}; forget(env);
    const k = known(env); let with_ = 0, ex = 0;
    for (const w of words.slice(0, N)) { const l = sentencesFor(env, w); if (l.length) with_++; if (examplesFor(env, w).length) ex++;
      for (const s of [...l, ...examplesFor(env, w)]) if (s.x || (s.u || []).some(i => i !== w._i && i >= N) || (s.g || []).some(t => !cards[keyOf(t, 'grammar')])) bad++; }
    for (const t of open) for (const q of grammarQs(env, t, t.q)) if (q.x || (q.u || []).some(i => i >= N)) bad++;
    row.push(`${N} known: stage ${k.stage}, grammar ${open.length}/${grammar.length}, sentence questions for ${with_} words, examples for ${ex}`);
  }
  console.log(g + '\n  ' + row.join('\n  '));
}
console.log(bad ? `FAIL: ${bad} sentences with something unknown` : 'ok: no sentence shows an unknown word or unmet grammar'); process.exit(bad ? 1 : 0);
