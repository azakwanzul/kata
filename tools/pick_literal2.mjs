// Second pick for word by word lines: sentences somebody can already read after 150, 400 and 800 words with no grammar yet, where no line exists yet. node tools/pick_literal2.mjs <game>
import fs from 'fs';
const J = p => JSON.parse(fs.readFileSync(new URL(p, import.meta.url))), g = process.argv[2], W = J(`../data/${g}/words.json`), sents = J(`../data/${g}/sent.json`), lit = J(`../data/${g}/lit.json`), same = new Set(fs.readFileSync(new URL(`literal/${g}.txt`, import.meta.url), 'utf8').split('\n').map(l => +l.split('|')[0]));
const got = new Map(), has = n => lit[n] || same.has(n) || got.has(n);
for (const K of [150, 400, 800]) { const need = new Map(), pool = new Map(); W.slice(0, K).forEach((x, i) => { const l = (sents[x.id] || []).filter(q => !q.x && (q.u || []).every(j => j < K) && !(q.g || []).length); if (l.length && !l.some(q => has(q.n))) { need.set(i, 1); for (const q of l) { const o = pool.get(q.n) || { q, own: new Set() }; o.own.add(i); pool.set(q.n, o); } } });
  while (need.size) { let b, bs = -1; for (const o of pool.values()) { let c = 0; for (const i of o.own) if (need.has(i)) c++; const s = c && c - o.q.en.length / 300; if (s > bs) { bs = s; b = o; } } b.own.forEach(i => need.delete(i)); got.set(b.q.n, b.q); } }
for (const q of got.values()) console.log(q.n + '|' + q.t.map(t => t[0]).join('') + '|' + q.en);
