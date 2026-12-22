// Builds data/<language>/roots.json: where a word comes from and what it is made of, to tie it to a word you know.
// Facts: Wiktionary through tools/slim_etymology.py (tools/cache/ety-*.json), KANJIDIC, CC-CEDICT. English relatives and the short
// character meanings are in tools/root_text.mjs, written by Claude, an AI. A word with nothing certain is left out.
// Shape: { id: { b: [base word, its reading, its meaning, ending], o: [language, form, meaning], e: 'English relatives', p: [[part, reading, meaning]], r: 'root letters' } }
import fs from 'fs'; import zlib from 'zlib'; import { ES, FR, ZH, ZH_MORE, ZH_SOUND, AR, JA, SKIP } from './root_text.mjs'; import { romaji, bare } from '../js/lang.js';
const U = p => new URL(p, import.meta.url), J = p => JSON.parse(fs.readFileSync(U(p))), W = g => { const w = J(`../data/${g}/words.json`); return w.words || w; }, table = s => new Map(s.split(';').map(e => { const i = e.indexOf('='); return [e.slice(0, i), e.slice(i + 1)]; }));
const flat = s => s.normalize('NFD').replace(/[^\x00-\x7f]/g, '').toLowerCase(), stop = new Set('to be a an the of or in on for with and at from someone something that is as by'.split(' ')), bits = s => flat(s).split(/[^a-z]+/).filter(w => w && !stop.has(w));
const kinds = { verb: ['verb'], noun: ['noun', 'name'], adj: ['adj'], adv: ['adv'] }, NO = /uncertain|unknown|disputed|unclear|possibly|perhaps|probably|presumably|obscure|speculat|may be|might|suggest|likely|alleg|hypothes|according to|deemed|thought/i;
const text = e => e.startsWith('Etymology tree') ? e.split('\n').slice(1).filter(l => l.length > 18 && /\b(from|From|Inherited|Borrowed|borrowing|Deverbal|Compound|equivalent|Clipping|Diminutive|Verbal noun)\b/.test(l)).join(' ') : e.replace(/\n/g, ' ');
/** The entries that mean the same as our word: another word with the same spelling can have another history. */
function entries(D, w, key) { const all = D[key] || [], g = new Set(bits(w.g)), same = e => e.g.some(t => bits(t).some(b => g.has(b) || (b.length > 4 && [...g].some(x => x.slice(0, 5) === b.slice(0, 5))))); const pos = all.filter(e => (kinds[w.pos] || [w.pos]).includes(e.p)); const hit = pos.filter(same); return hit.length ? hit : pos.length === 1 && all.length <= 2 ? pos : all.filter(same); }
const before = t => t.split(/\b(?:Compare|Cognate|cognate|Cf\.|cf\.|See also|Related|Doublet|doublet|Displaced|First attested|Akin|compare)\b/)[0];
const LANG = '(?:(?:Late|Vulgar|Medieval|New|Classical|Ecclesiastical|Old|Middle|Andalusian|Hispanic|Ancient|Koine|Renaissance|Ottoman) )*(?:Latin|Greek|Arabic|French|Italian|English|German|Gothic|Frankish|Catalan|Portuguese|Occitan|Nahuatl|Taíno|Taino|Quechua|Basque|Gaulish|Dutch|Japanese|Turkish|Persian|Malay|Russian|Sanskrit|Hebrew|Aramaic|Chinese)';
function ancestors(t, OLD = /Old Spanish|Proto/) { const o = []; for (const m of before(t).matchAll(new RegExp(`(?:from|From|of|via|through) (?:the )?(${LANG}) ((?:(?:in|ad|dē|ab|per|sub|ante|dies|diēs|Lūnae|Jovis|Mārtis) )?[^\\s,.;()]+(?: (?:hōrā|Deum|contra|dīes|Mercurī|Dominicus))?)(?: \\(([^)“]*)(?:“([^”]*)”)?[^)]*\\))?`, 'gu'))) { let [, l, f, rom, g] = m; if (OLD.test(l) || /^[*\-–[]|^(or|with|the|origin|nominative|sense|and|is|as|word|expression|plural|accusative|ad|ex|in|trademark)$|-$/.test(f)) continue; if (NO.test(t.slice(Math.max(0, m.index - 90), m.index).split('.').at(-1))) continue; if (/[^\u0000-\u024f\u1e00-\u1eff]/.test(f)) { f = (rom || '').split(',')[0].trim(); if (!f || /[^\u0000-\u024f\u0250-\u02ff\u1e00-\u1eff ]/.test(f)) continue; } o.push([l, f.replace(/[()]/g, ''), (g || '').replace(/[;:].*/, '').trim()]); } return o; }
const report = [], short = s => s.replace(/\s*\([^)]*\)/g, '').trim(), told = (w, o) => { if (o.o && !o.e) { const g = new Set(bits(w.g)); if (!o.o[2] || (bits(o.o[2]).length && bits(o.o[2]).every(x => g.has(x)))) delete o.o; } if (SKIP.includes(bare(w.w))) delete o.o; return o; };   // a tie that says nothing new is no tie
const write = (g, o, total) => { fs.writeFileSync(U(`../data/${g}/roots.json`), JSON.stringify(o)); const n = Object.keys(o).length; report.push(`${g}: ${n} of ${total} words, ${(JSON.stringify(o).length / 1024).toFixed(0)} KB`); };

for (const [g, T, OLD] of [['spanish', ES, /Old Spanish|Proto/], ['french', FR, /(Old|Middle) French|^French|Proto|Frankish/]]) { // Spanish and French: the word it is built on, the Latin or other word it comes from, an English relative
  const words = W(g), D = J(`cache/ety-${g}.json`), E = table(T), at = new Map(words.map(w => [w.w, w])), out = {};
  for (const w of words) { const o = {}, es = entries(D, w, w.w), t = es.map(e => text(e.e)).find(Boolean) || '', b = before(t);
    let m = [...b.matchAll(/(?<![\p{L}*-])(\p{Ll}{2,}) ?(?:\((?:“([^”]*)”)?[^)]*\) )?\+ ?\u200e?(-?\p{Ll}{2,})/gu)].find(m => !new RegExp(`(?:${LANG}) $`).test(b.slice(0, m.index)) && (at.has(m[1]) || D[m[1]]) && m[1] !== w.w && (m[3][0] === '-' || at.has(m[3])));
    if (m) o.b = [m[1], '', at.get(m[1])?.g || m[2] || '', m[3][0] === '-' ? m[3] : '+' + m[3] + '=' + at.get(m[3]).g]; else if ((m = b.match(/^(?:Deverbal from|From|Feminine of|Diminutive of|Augmentative of|Clipping of|Past participle of|Derived from|Shortening of|From the verb|Nominalization of|Clipped from) (\p{Ll}{3,})(?: \(“([^”]*)”\))?(?=[.,;]|$)/u)) && m[1] !== w.w && !/^(the|this|earlier|origin|sense|its)$/.test(m[1])) o.b = [m[1], '', at.get(m[1])?.g || m[2] || '', ''];
    if (o.b && !o.b[2]) delete o.b;
    if (!o.b) { const A = ancestors(t, OLD).filter(a => !/\+/.test(a[1])); if (A.length) o.o = A.find(a => a[2]) || A[0]; }
    const same = bits(w.g).find(x => x.length > 3 && (x.slice(0, 4) === flat(w.w).slice(0, 4))); if (E.has(w.w)) o.e = E.get(w.w); else if (same && o.o) o.e = same;
    told(w, o); if (Object.keys(o).length) out[w.id] = o; }
  for (const k of E.keys()) if (!at.has(k)) report.push(`${g}: relative for a word not in the list: ${k}`);
  write(g, out, words.length); }

{ // Mandarin: the characters it is made of
  const words = W('mandarin'), Z = new Map([...table(ZH_MORE), ...table(ZH)]), at = new Map(words.map(w => [w.w, w])), out = {}, sound = new Set(ZH_SOUND), syl = s => s.toLowerCase().replace(/['’\s-]/g, '');
  const V = 'aeiouüāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ', one = new RegExp(`^(?:zh|ch|sh|[bpmfdtnlgkhjqxrzcsyw])?[${V}]+(?:ng|n|r)?`, 'i');
  const go = (s, c, k) => { if (s[0] === "'") s = s.slice(1); if (k === c.length) return s ? null : []; if (c[k] === '儿' && s === 'r') return ['r']; const m = s.match(one); if (!m) return null; for (let l = m[0].length; l > 0; l--) { const a = s.slice(0, l); if (!new RegExp(`[${V}]`).test(a) || (a.at(-1) === 'r' && flat(a) !== 'er')) continue; const z = go(s.slice(l), c, k + 1); if (z && !(z[0] && new RegExp(`^[${V}]`).test(z[0]) && s[l] !== "'" && c[k + 1] !== '儿')) return [a, ...z]; } return null; };
  const cut = (r, c) => { const parts = r.toLowerCase().split(/['’\s]+/); return parts.length === c.length ? parts : go(parts.join("'"), c, 0) || go(syl(r), c, 0); };
  const mean = x => Z.has(x) ? short(Z.get(x)).replace(/^to /, '') || Z.get(x) : short(at.get(x)?.g || '').replace(/^to /, '');
  for (const w of words) { const c = [...w.w]; if (c.length < 2 || c.length > 4 || sound.has(w.w) || !c.every(x => mean(x))) continue; const r = cut(w.r, c); out[w.id] = { p: c.map((x, i) => [x, r?.[i] || '', mean(x)]) }; }
  write('mandarin', out, words.length); }

{ // Japanese: the kanji with the part of the reading each one gives, or the foreign word it was taken from
  const words = W('japanese'), D = J('cache/ety-japanese.json'), Z = table(ZH), Y = table(JA), T = new Map(), K = new Map(), out = {}, hira = s => s.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 96));
  for (const m of zlib.gunzipSync(fs.readFileSync(U('cache/kanjidic.gz'))).toString().matchAll(/<character>[\s\S]*?<literal>(.)<\/literal>([\s\S]*?)<\/character>/gu)) K.set(m[1], [...m[2].matchAll(/<reading r_type="ja_(?:on|kun)">([^<]+)</g)].map(x => hira(x[1]).replace(/-/g, '')));
  for (const l of zlib.gunzipSync(fs.readFileSync(U('cache/cedict.gz'))).toString().split('\n')) { const m = l.match(/^(\S) (\S) /u); if (m && !T.has(m[1])) T.set(m[1], m[2]); }
  const V = { か: 'が', き: 'ぎ', く: 'ぐ', け: 'げ', こ: 'ご', さ: 'ざ', し: 'じ', す: 'ず', せ: 'ぜ', そ: 'ぞ', た: 'だ', ち: 'ぢ', つ: 'づ', て: 'で', と: 'ど', は: 'ばぱ', ひ: 'びぴ', ふ: 'ぶぷ', へ: 'べぺ', ほ: 'ぼぽ' };
  const reads = c => { const s = new Map(), add = (x, y) => s.has(x) || s.set(x, y); for (const r of K.get(c) || []) { const a = r.split('.')[0], d = r.replace('.', ''); if (a !== d) { add(a, d); for (const v of V[a[0]] || '') add(v + a.slice(1), d); } for (const x of [a, d]) { add(x, x); if (/[つちくき]$/.test(x) && x.length > 1) add(x.slice(0, -1) + 'っ', x); for (const v of V[x[0]] || '') { add(v + x.slice(1), v + x.slice(1)); if (/[つちくき]$/.test(x) && x.length > 1) add(v + x.slice(1, -1) + 'っ', v + x.slice(1)); } } } return [...s].sort((a, b) => b[0].length - a[0].length); };
  const fit = (c, r) => { if (!c.length) return r ? null : []; const [h, ...t] = c; if (!K.has(h)) return hira(h) === r[0] ? (x => x && [r[0], ...x])(fit(t, r.slice(1))) : null; for (const [x, y] of reads(h)) if (r.startsWith(x)) { const z = fit(t, r.slice(x.length)); if (z) return [y, ...z]; } return null; };
  for (const w of words) { const c = [...w.w.replace(/々/g, (m, i, s) => s[i - 1])], kan = c.filter(x => K.has(x)), o = {}; const es = entries(D, w, w.w), t = es.map(e => text(e.e)).find(Boolean) || '';
    if (/^[ァ-ヶー]+$/.test(w.w)) { const A = ancestors(t).filter(a => a[0] !== 'Japanese'); if (A.length && !/Clipping|clipping|Shorten|Abbrev|abbrev|Compound| \+ /.test(before(t))) o.o = [A[0][0], A[0][1], A[0][2]]; }
    else if (kan.length && w.k?.length && (kan.length > 1 || c.length > 1)) { const r = w.r ? fit(c, hira(w.r)) : null, gl = new Map(w.k), tpl = es.flatMap(e => e.t).find(([n, a]) => /^(com|compound|af|affix)$/.test(n) && a['2'] === kan[0] && a['3'] === kan[1] && a.t1 && a.t2 && kan.length === 2)?.[1], own = tpl && [tpl.t1, tpl.t2]; if (kan.length > 1) o.p = c.map((x, i) => K.has(x) ? [x, r ? romaji(r[i]).replace(/っ$/, '') : '', own ? own[kan.indexOf(x)] : Y.get(x) || Z.get(x) || Z.get(T.get(x)) || (gl.get(x) || '').split(/;\s*/)[0]] : null).filter(Boolean); if (o.p?.some(p => !p[2])) delete o.p; }
    if (Object.keys(o).length) out[w.id] = o; }
  write('japanese', out, words.length); }

{ // Arabic: the root letters, the simpler word it is built on, a relative in English
  const words = W('arabic'), D = J('cache/ety-arabic.json'), E = table(AR), out = {}, tr = s => s.replace(/ʕ/g, 'ʿ').replace(/[ʔ’]/g, 'ʾ').replace(/ḵ/g, 'kh').replace(/ḡ/g, 'gh').replace(/ḏ/g, 'dh').replace(/ṯ/g, 'th').replace(/š/g, 'sh').replace(/^ʾ/, ''), at = new Map(words.map(w => [w.w, w]));
  for (const w of words) { const o = {}, es = entries(D, w, bare(w.w)), t = es.map(e => text(e.e)).find(Boolean) || ''; let r = w.root;
    if (!r) for (const [n, a] of es.flatMap(e => e.t)) { const x = /root/.test(n) && n !== 'root' ? a['1'] : n === 'etymon' && a['2'] === ':root' ? (a['3'] || '').split('<')[0] : ''; if (/^[ء-ي]( [ء-ي]){2,3}$/.test(x)) { r = x; break; } }
    const wk = /[اويىأإآئؤء]/, rl = (r || '').split(' '), b3 = [...bare(w.w).replace(/^ال/, '')]; if (r && rl.length === 3 && b3.length === 3 && !b3.includes('ة') && b3.some((c, i) => wk.test(c) !== wk.test(rl[i]))) { if (!(rl[1] === rl[2])) report.push('root? ' + w.w + ' ' + r); if (wk.test(b3[1]) && !wk.test(rl[1]) && wk.test(rl[2])) r = ''; }
    if (r) o.r = r.trim();
    const m = before(t).match(/^(?:[\p{L} -]*\b)?(?:from|From|of|Of) (?:the )?(?:verb |noun |adjective |active participle of |passive participle of )*([\u0600-\u06ff]{2,}) \(([^,)“]+), “([^”]+)”\)/u); if (m && bare(m[1]) !== bare(w.w) && !NO.test(before(t).slice(0, m.index + 40))) o.b = [m[1], tr(m[2]), short(m[3].split(/[;,]/)[0]), ''];
    if (/^(?:Ultimately )?(?:Borrowed from|From) /i.test(t) && !o.b) { const A = ancestors(t).filter(a => /French|English|Italian|German|Greek|Latin|Persian|Turkish|Spanish|Chinese|Sanskrit/.test(a[0])); if (A.length) o.o = A.find(a => a[2]) || A[0]; }
    if (E.has(bare(w.w))) o.e = E.get(bare(w.w)); told(w, o); if (Object.keys(o).length) out[w.id] = o; }
  write('arabic', out, words.length); }
console.log(report.join('\n'));
