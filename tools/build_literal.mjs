// Word by word lines: tools/literal/<game>.txt -> data/<game>/lit.json { sentence number: line }. Lines that only repeat the normal English are left out.
import fs from 'fs'; const U = p => new URL(p, import.meta.url), J = p => JSON.parse(fs.readFileSync(U(p))), flat = s => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
for (const g of ['spanish', 'french', 'mandarin', 'japanese', 'arabic', 'urdu']) {
  const en = new Map(Object.values(J(`../data/${g}/sent.json`)).flat().map(q => [q.n, q])); for (const q of J(`../data/${g}/extra.json`).phrases) en.set(q.n, q);
  const out = {}; let same = 0, odd = [];
  for (const l of fs.readFileSync(U(`literal/${g}.txt`), 'utf8').split('\n')) { if (!l || l[0] === '#') continue; const i = l.indexOf('|'), n = +l.slice(0, i), t = l.slice(i + 1), q = en.get(n); if (!q) { odd.push('no sentence ' + n); continue; } if (flat(t) === flat(q.en)) { same++; continue; } out[n] = t;
    if (process.argv[2] === '--check') { const A = new Set(flat(t).split(' ').map(w => w.slice(0, 4))); if (!flat(q.en).split(' ').some(w => w.length > 2 && !['the', 'you', 'are', 'and', 'not'].includes(w) && A.has(w.slice(0, 4)))) odd.push(`${n} ${q.t.map(x => x[0]).join('')} | ${q.en} | ${t}`); } }
  fs.writeFileSync(U(`../data/${g}/lit.json`), JSON.stringify(out)); console.log(g, Object.keys(out).length, 'lines,', same, 'same as the English'); odd.forEach(o => console.log('  ' + o));
}
