// Writes docs/spot-check.md: a repeatable random sample of every game, for reading by eye.  node tools/spot.mjs [seed]
import fs from 'fs'; let s = +process.argv[2] || 77; const rng = () => (s = s * 16807 % 2147483647) / 2147483647, R = f => new URL('../' + f, import.meta.url), J = f => JSON.parse(fs.readFileSync(R('data/' + f))), pick = (a, n) => [...a].map(x => [rng(), x]).sort((a, b) => a[0] - b[0]).slice(0, n).map(x => x[1]); const out = ['# Spot check', '', 'Random samples taken by `tools/spot.mjs`. Type C = core word (checked list), e = extra word (picked by script).'];
for (const l of ['spanish', 'french', 'mandarin', 'japanese', 'arabic', 'urdu']) {
  const w = J(l + '/words.json'), t = J(l + '/sent.json'); out.push('', `## ${l[0].toUpperCase() + l.slice(1)}`, '', '| | Word | Reading | Meaning | Extra | Example | Translation |', '|-|-|-|-|-|-|-|');
  for (const x of [...pick(w.filter(x => x.tier === 1), 20), ...pick(w.filter(x => x.tier === 2), 35)]) { const q = t[x.id]?.[0], ja = l === 'japanese';
    out.push(`| ${[x.tier === 1 ? 'C' : 'e', (x.a ? x.a + (/'$/.test(x.a) ? '' : ' ') : '') + x.w, x.t || x.r || '', x.g, [x.sx, x.pl && 'plural ' + x.pl.join(' '), x.root && 'root ' + x.root].filter(Boolean).join(', '), q ? q.t.map(k => k[0]).join('') + (ja ? ' (' + q.t.map(k => k[2] || '').join(' ').replace(/\s+/g, ' ').trim() + ')' : '') : '', q?.en || ''].map(c => String(c).replace(/\|/g, '/')).join(' | ')} |`); }
}
const c = J('geography/countries.json'), n = new Map(c.map(x => [x.id, x.n])); out.push('', '## Geography', '', '| Country | Capital | Other cities | Land borders | People |', '|-|-|-|-|-|');
for (const x of pick(c, 55)) out.push(`| ${x.n} | ${x.cap.join(', ')}${x.nocap ? ' (not asked)' : ''} | ${x.city.join(', ')} | ${x.nb.map(i => n.get(i)).join(', ') || 'none'} | ${x.pop.toLocaleString('en')} |`);
fs.writeFileSync(R('docs/spot-check.md'), out.join('\n') + '\n'); console.log(out.length, 'lines');
