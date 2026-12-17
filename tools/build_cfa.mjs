// Turns the CFA text files in tools/cfa/ into data/cfa/pack.json, and checks them. node tools/build_cfa.mjs
// @ topic | name | exam weight | icon    # unit | name    > note    - term = meaning    ? question, + right, x wrong, ! why    ~ event | thing: up/down/same | ! why
import fs from 'fs'; import { CALC } from '../js/calc.js';
const dir = new URL('./cfa/', import.meta.url), topics = [], items = [], bad = []; let T, U, Q;
const hash = s => { let h = 5381; for (const c of s) h = (h * 33 ^ c.codePointAt(0)) >>> 0; return h.toString(36); }, slug = s => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
for (const file of fs.readdirSync(dir).filter(f => f.endsWith('.txt')).sort()) fs.readFileSync(new URL(file, dir), 'utf8').split('\n').forEach((line, i) => {
  const at = `${file}:${i + 1}`, c = line[0], rest = line.slice(1).trim(); if (!line.trim()) return; if (/—|–/.test(line)) bad.push(at + ' long dash');
  if (c === '@') { const [id, name, w, icon] = rest.split(/ ?\| ?/); topics.push(T = { id, name, w: w.split('-').map(Number), icon, units: [] }); }
  else if (c === '#') { const [id, name] = rest.split(/ ?\| ?/); T.units.push(U = { id, name, note: [] }); }
  else if (c === '>') U.note.push(rest);
  else if (c === '-') { const j = rest.indexOf(' = '); if (j < 0) return bad.push(at + ' no meaning'); items.push({ ty: 'term', id: 't:' + U.id + ':' + slug(rest.slice(0, j)), u: U.id, n: rest.slice(0, j), g: rest.slice(j + 3) }); }
  else if (c === '?') { const m = rest.match(/^\^([\w-]+) (.*)/); items.push(Q = { ty: 'q', id: 'q:' + U.id + ':' + hash(rest), u: U.id, n: m ? m[2] : rest, b: [], ...(m && { pic: m[1] }), at }); }
  else if (c === '+') Q.a = rest; else if (c === 'x') Q.b.push(rest); else if (c === '!') Q.x = rest;
  else if (c === '~') { const p = rest.split(/ ?\| ?/), why = p.at(-1).startsWith('! ') ? p.pop().slice(2) : bad.push(at + ' no reason'), v = p.slice(1).map(t => { const k = t.lastIndexOf(': '), d = t.slice(k + 2).trim(); if (!['up', 'down', 'same'].includes(d)) bad.push(at + ' ' + t); return [t.slice(0, k), d]; }); items.push({ ty: 'fx', id: 'e:' + U.id + ':' + hash(p[0]), u: U.id, n: p[0], v, x: why }); }
  else bad.push(at + ' not understood: ' + line.slice(0, 40));
});
const units = new Map(topics.flatMap(t => t.units.map(u => [u.id, u])));
for (const c of CALC) { if (!units.has(c.u)) bad.push('number question without unit ' + c.id); items.push({ ty: 'calc', id: `n:${c.u}:${c.id}`, u: c.u, n: c.n, g: c.form, c: c.id }); }
const ids = new Set(), names = new Map(), small = new Set('the a an of to in on and or for with at by from that is be it its as one per rate rates risk price value return cash bond bonds stock shares market firm debt cost income asset assets'.split(' '));
for (const x of items) {
  if (ids.has(x.id)) bad.push('same id ' + x.id); ids.add(x.id);
  if (x.ty === 'term') { const k = x.n.toLowerCase(); if (names.has(k)) bad.push(`term twice: ${x.n} in ${names.get(k)} and ${x.u}`); names.set(k, x.u); const w = k.split(/[^a-z]+/).filter(w => w.length > 3 && !small.has(w)), hit = w.filter(w => new RegExp(`\\b${w.slice(0, -1)}`, 'i').test(x.g)); if (w.length && hit.length === w.length) console.log(`gives itself away: ${x.n} = ${x.g}`); if (x.g.length > 95) console.log('long meaning: ' + x.n); }
  if (x.ty === 'q') { if (!x.a || !x.x || x.b.length !== 2) bad.push(x.at + ' incomplete'); if (new Set([x.a, ...x.b]).size !== 3) bad.push(x.at + ' same option twice'); delete x.at; }
}
for (const u of units.values()) { const n = items.filter(x => x.u === u.id && x.ty === 'term').length; if (n < 5) bad.push(u.id + ' has few terms'); if (!u.note.length) bad.push(u.id + ' has no note'); }
if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
const q = items.filter(x => x.ty === 'q'), longest = q.filter(x => x.a.length > Math.max(...x.b.map(b => b.length)) + 4).length, shortest = q.filter(x => x.a.length < Math.min(...x.b.map(b => b.length)) - 4).length;
fs.mkdirSync(new URL('../data/cfa/', import.meta.url), { recursive: true }); fs.writeFileSync(new URL('../data/cfa/pack.json', import.meta.url), JSON.stringify({ topics, items }));
console.log(`${topics.length} topics, ${units.size} units, ${names.size} terms, ${q.length} questions, ${items.filter(x => x.ty === 'fx').length} up or down, ${CALC.length} with numbers. Right answer clearly longest in ${longest}, clearly shortest in ${shortest}.`);
