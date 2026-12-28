// Questions for the language games. Pure logic: returns plain objects, the screen code draws them.
import { level } from './memory.js';
import { keyOf } from './memory.js';
import * as X from './extra.js';
import { sentencesFor, grammarQs } from './stage.js';
const TYPE_ASK = { es: 'Type it in Spanish', fr: 'Type it in French', zh: 'Type the pinyin. Tones are not needed', ja: 'Type it in romaji', ar: 'Type it in Arabic', ur: 'Type it in Urdu or Latin letters' };

const shuffle = (a, r) => { for (let i = a.length - 1; i > 0; i--) { const j = r() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const strip = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
export const bare = s => s.replace(/[ً-ْٰ]/g, '');
const DOTS = { ب: 'ٮ', ت: 'ٮ', ث: 'ٮ', ن: 'ٮ', ي: 'ٮ', ج: 'ح', خ: 'ح', ذ: 'د', ز: 'ر', ش: 'س', ض: 'ص', ظ: 'ط', غ: 'ع', ف: 'ٯ', ق: 'ٯ', ة: 'ه', أ: 'ا', إ: 'ا', آ: 'ا', ى: 'ٮ', پ: 'ٮ', ٹ: 'ٮ', ں: 'ٮ', ی: 'ٮ', چ: 'ح', ڈ: 'د', ڑ: 'ر', ژ: 'ر', گ: 'ک' };
const skeleton = s => [...bare(s)].map(c => DOTS[c] || c).join('');
function lev(a, b) { const m = a.length, n = b.length; if (Math.abs(m - n) > 4) return 9; let p = Array.from({ length: n + 1 }, (_, i) => i); for (let i = 1; i <= m; i++) { const c = [i]; for (let j = 1; j <= n; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); p = c; } return p[n]; }
const alike = (a, b) => 1 - lev(a, b) / Math.max(a.length, b.length, 1);
const words = g => new Set(g.toLowerCase().replace(/^to /, '').split(/[^a-z]+/).filter(w => w.length > 2));

/** Could both be right? Shared meaning, shared picture, listed as a variant, or the same text. */
export function clash(a, b) {
  if (a.id === b.id || a.w === b.w || a.g === b.g || (a.pic && a.pic === b.pic)) return true;
  if (a.alt?.includes(b.w) || b.alt?.includes(a.w) || a.alt?.some(x => b.alt?.includes(x))) return true;
  const A = a._s ??= new Set([...(a.s || []), ...a.g.toLowerCase().split(/, /).map(x => x.replace(/^to /, '').replace(/ \(.*/, ''))]), B = b._s ??= new Set([...(b.s || []), ...b.g.toLowerCase().split(/, /).map(x => x.replace(/^to /, '').replace(/ \(.*/, ''))]);
  for (const x of A) if (B.has(x)) return true;
  const ga = a._m ??= words(a.g), gb = b._m ??= words(b.g); for (const x of ga) if (gb.has(x)) return true;
  return false;
}
function near(lang, a, b) { // how easily are these two written words confused
  if (lang === 'zh') { const c = [...a.w].some(x => b.w.includes(x)) ? 2 : 0, t = strip(a.r) === strip(b.r) ? 3 : 0; return c + t + (a.w.length === b.w.length ? 1 : 0); }
  if (lang === 'ja') { const k = [...a.w].some(x => /[一-鿿]/.test(x) && b.w.includes(x)) ? 2 : 0; return k + 2 * alike(a.r || a.w, b.r || b.w) + (a.w.length === b.w.length ? 1 : 0) + (!!a.r === !!b.r ? 1 : 0); }
  if (lang === 'ar') { const s = skeleton(a.w) === skeleton(b.w) ? 4 : 0, r = a.root && a.root === b.root ? 3 : 0; return s + r + 2 * alike(bare(a.w), bare(b.w)); }
  if (lang === 'ur') return 2 * alike(strip(a.t), strip(b.t)) + (skeleton(a.w) === skeleton(b.w) ? 2 : 0) + alike(a.w, b.w);
  return 3 * alike(strip(a.w), strip(b.w));
}

/** Three believable wrong answers. by: 'word' (they will read the word), 'mean' (they will read English), 'pic' */
export function distract(lang, item, env, by, n = 3, sameSkill = 'meaning') {
  const conf = env.S.cards[keyOf(item.id, sameSkill)]?.conf || {}, R = env.rng, at = item._i, cand = [];
  for (const o of env.words) {
    if (Math.abs(o._i - at) > 700 && !conf[o.id]) continue; if (by === 'pic' && !o.pic) continue; if (clash(item, o) || sameSound(lang, item, o)) continue; if (item.pic === '1F44B' && /bye|see you/.test(o.g)) continue;   // a waving hand is hello and goodbye
    let s = R() * (env.soft ? 7 : 1.6) + (conf[o.id] ? 3 + conf[o.id] : 0);
    s += o.pos === item.pos ? 3 : -2; if (item.top && o.top === item.top) s += 3; if (Math.abs(o._i - at) < 150) s += 0.8; if (env.S.cards[keyOf(o.id, 'meaning')]) s += 0.7;
    if (by === 'mean') s -= Math.abs(o.g.length - item.g.length) / 5 + (o.g.includes(',') !== item.g.includes(',') ? 1 : 0); else if (by === 'word') s += near(lang, item, o) - Math.abs(o.w.length - item.w.length) / 4;
    cand.push([s, o]);
  }
  cand.sort((a, b) => b[0] - a[0]); const out = []; for (const [, o] of cand) { if (out.some(x => clash(x, o) || sameSound(lang, x, o))) continue; out.push(o); if (out.length === n) break; } return out;
}
const sameSound = (lang, a, b) => lang === 'ja' ? a.t === b.t : lang === 'ur' ? a.t === b.t || a.w === b.w : lang === 'zh' && a.r === b.r; // in romaji or pinyin alone they would look the same

// ---- wrong readings
const TM = ['āáǎà', 'ēéěè', 'īíǐì', 'ōóǒò', 'ūúǔù', 'ǖǘǚǜ'];
export function tones(r) { const out = []; for (let i = 0; i < r.length; i++) for (const set of TM) { const k = set.indexOf(r[i]); if (k >= 0) for (let t = 0; t < 4; t++) if (t !== k) out.push(r.slice(0, i) + set[t] + r.slice(i + 1)); } return out; }
const SWAP = [['zh', 'z'], ['ch', 'c'], ['sh', 's'], ['n', 'l'], ['x', 's'], ['q', 'c'], ['j', 'z']], isV = c => /[aeiouü]/.test(strip(c || ''));
function pinyinSlips(r) { const out = []; for (const [a, b] of SWAP) { if (r.startsWith(a) && isV(r[a.length])) out.push(b + r.slice(a.length)); else if (r.startsWith(b) && isV(r[b.length])) out.push(a + r.slice(b.length)); } return out.flatMap(x => [x, ...tones(x).slice(0, 2)]).filter(x => { const b = strip(x); return b && !/^([zcs]h?i[aeioungü]|[jqx][aeo]|[zcs]h?ü)/.test(b); }); }
const KANA = 'かがきぎくぐけげこごさざしじすずせぜそぞただちぢつづてでとどはばひびふぶへべほぼ';
function kanaSlips(k) {
  const o = new Set(); for (let i = 0; i < k.length; i++) {
    const c = k[i], p = k[i - 1]; if ((c === 'う' || c === 'い') && i > 0 && /[おこそとのほもよろごぞどぼぽょゅうくすつぬふむゆるけせてねへめれえげぜでべぺ]/.test(p)) o.add(k.slice(0, i) + k.slice(i + 1));
    if (/[こそとのほもろごぞどぼぽょゅ]/.test(c) && k[i + 1] !== 'う' && k[i + 1] !== 'お') o.add(k.slice(0, i + 1) + 'う' + k.slice(i + 1));
    if (c === 'っ') o.add(k.slice(0, i) + k.slice(i + 1)); else if (i > 0 && /[かきくけこさしすせそたちつてとぱぴぷぺぽ]/.test(c) && p !== 'っ' && p !== 'ん') o.add(k.slice(0, i) + 'っ' + k.slice(i));
    const j = KANA.indexOf(c); if (j >= 0 && c !== 'ぢ' && c !== 'づ') { const x = KANA[j ^ 1]; if (x !== 'ぢ' && x !== 'づ') o.add(k.slice(0, i) + x + k.slice(i + 1)); }
  } return [...o];
}

// ---- kana to latin letters (same rules as the data builder)
const ROW = { '': 'あいうえお', k: 'かきくけこ', s: 'さしすせそ', t: 'たちつてと', n: 'なにぬねの', h: 'はひふへほ', m: 'まみむめも', r: 'らりるれろ', g: 'がぎぐげご', z: 'ざじずぜぞ', d: 'だぢづでど', b: 'ばびぶべぼ', p: 'ぱぴぷぺぽ' }, ROM = {};
for (const r in ROW) [...ROW[r]].forEach((c, i) => ROM[c] = r + 'aiueo'[i]); Object.assign(ROM, { や: 'ya', ゆ: 'yu', よ: 'yo', わ: 'wa', を: 'o', ん: 'n', し: 'shi', ち: 'chi', つ: 'tsu', ふ: 'fu', じ: 'ji', ぢ: 'ji', づ: 'zu' });
for (const [c, b] of Object.entries({ き: 'ky', ぎ: 'gy', し: 'sh', じ: 'j', ち: 'ch', に: 'ny', ひ: 'hy', び: 'by', ぴ: 'py', み: 'my', り: 'ry' })) [...'ゃゅょ'].forEach((s, i) => ROM[c + s] = b + 'auo'[i]);
const MAC = { a: 'ā', u: 'ū', e: 'ē', o: 'ō' };
export function romaji(k, verb = false) { let out = '', dbl = false; for (let i = 0; i < k.length;) { const c = ROM[k.slice(i, i + 2)] ? k.slice(i, i + 2) : k[i]; i += c.length; if (c === 'っ') { dbl = true; continue; } if (c === 'ー') { out = out.slice(0, -1) + (MAC[out.at(-1)] || out.at(-1)); continue; } let r = ROM[c] || c; if (dbl) { r = (r.startsWith('ch') ? 't' : r[0]) + r; dbl = false; } const p = out.at(-1); if (p === 'n' && k[i - c.length - 1] === 'ん' && 'aiueoy'.includes(r[0])) out += "'"; if ('あいうえお'.includes(c) && out && !(verb && i >= k.length && c === 'う') && ((p === 'o' && 'うお'.includes(c)) || (p === 'u' && c === 'う') || (p === 'a' && c === 'あ') || (p === 'e' && c === 'え'))) { out = out.slice(0, -1) + MAC[p]; continue; } out += r; } return out; }

const UV = ['aiu', 'āa', 'īe', 'ūo'], urduSlips = t => { const o = new Set(); [...t].forEach((c, i) => { for (const s of UV) if (s.includes(c)) for (const d of s) if (d !== c && !/[aeiouāīū]/.test(t[i + 1] || '') && !/[aeiouāīū]/.test(t[i - 1] || '')) o.add(t.slice(0, i) + d + t.slice(i + 1)); }); return [...o].filter(x => !/[aiuo]$/.test(x) || /[aiuo]$/.test(t)); };   // believable, but no real reading
export function readingOptions(lang, item, env) {
  const good = lang === 'ar' ? [item.w, item.t] : lang === 'ur' ? [item.t, ''] : lang === 'ja' ? [item.r, item.t] : [item.r, '']; let bad;
  if (lang === 'ar') bad = shuffle([...(item.rx || [])], env.rng);
  else if (lang === 'ur') bad = shuffle(urduSlips(item.t), env.rng).map(x => [x, '']);
  else if (lang === 'zh') { const t = shuffle(tones(item.r), env.rng), s = shuffle(pinyinSlips(item.r), env.rng); bad = [...t.slice(0, 2), ...s.slice(0, 1), ...t.slice(2)].map(x => [x, '']); const b = strip(item.r); const pool = env.words.filter(o => o.r && o.w.length === item.w.length && strip(o.r) !== b && !clash(item, o)).map(o => [alike(strip(o.r), b) + env.rng() * .3, o.r]).sort((a, b) => b[0] - a[0]).slice(0, 6); bad.push(...pool.map(x => [x[1], ''])); }
  else { const v = shuffle(kanaSlips(item.r), env.rng).filter(x => !/^[っんー]|っ$|っ[あいうえおなにぬねのまみむめもらりるれろ]/.test(x)), verb = item.pos === 'verb' && item.w.endsWith('う'); bad = v.map(x => [x, romaji(x, verb)]); const pool = env.words.filter(o => o.r && o.r.length === item.r.length && o.r !== item.r && !clash(item, o)); for (let i = 0; i < 12 && pool.length; i++) { const o = pool[env.rng() * pool.length | 0]; bad.push([o.r, o.t]); } }
  const no = new Set([good[0], ...(item.nr || [])]), seen = new Set([good[1] || good[0]]), out = []; for (const b of bad) { const k = b[1] || b[0]; if (no.has(b[0]) || seen.has(k)) continue; seen.add(k); out.push(b); if (out.length === 3) break; } return [good, ...out];
}

const TYPES = [
  { id: 'pic-word', skill: 'meaning', min: 0 }, { id: 'word-pic', skill: 'meaning', min: 0 }, { id: 'word-mean', skill: 'meaning', min: 0 }, { id: 'mean-word', skill: 'meaning', min: 1 }, { id: 'gap', skill: 'meaning', min: 1, w: 1.3 }, { id: 'type', skill: 'meaning', min: 2, w: 1.5, typed: 1 },
  { id: 'read', skill: 'reading', min: 0 }, { id: 'read-word', skill: 'reading', min: 1 },
  { id: 'let-sound', skill: 'letter', min: 0 }, { id: 'sound-let', skill: 'letter', min: 0 }, { id: 'gram', skill: 'grammar', min: 0 }, { id: 'gram-full', skill: 'grammar', min: 1 }];
const XT = new Set(['order', 'tone', 'verb-pick', 'verb-type', 'root-word', 'root-mean', 'phrase-mean', 'phrase-pick', 'phrase-order']);

/** makes the rules object for one language */
export function langGame(lang) {
  const hasReading = item => lang !== 'es' && lang !== 'fr' && (lang === 'ja' ? !!item.r && item.r.length > 1 : lang === 'ar' ? (item.rx || []).length >= 3 : lang === 'ur' ? !!item.t && urduSlips(item.t).filter(x => !item.nr?.includes(x)).length >= 3 : !!item.r), gapsFor = (env, x) => sentencesFor(env, x).filter(s => !s.i);   // in some Urdu sentences the word stands in another form, good to read but not to fill in
  const opt = (list, good, env) => { const o = shuffle([good, ...list], env.rng); return { opts: o, a: o.indexOf(good) }; };
  return {
    lang, types: [...TYPES, ...X.TYPES], adaptive: true,
    skills: (item, env) => X.skillOf(item) ? [X.skillOf(item)] : item.gram ? ['grammar'] : item.letter ? ['letter'] : hasReading(item) && env.settings.readings !== false ? ['meaning', 'reading'] : ['meaning'],
    can(t, item, env) {
      if (item.gram || t.startsWith('gram')) return !!item.gram && t.startsWith('gram');
      if (item.letter) return t === 'let-sound' || t === 'sound-let';
      if (XT.has(t) || X.skillOf(item)) return X.can(lang, t, item, env);
      if (t === 'type') return env.settings.typing !== 'off' && !!(lang === 'zh' ? item.r : lang === 'ja' ? item.t : item.w);
      switch (t) { case 'pic-word': case 'word-pic': return !!item.pic; case 'word-mean': case 'mean-word': return true; case 'gap': return gapsFor(env, item).length > 0; case 'read': case 'read-word': return hasReading(item) && env.settings.readings !== false; } return false;
    },
    make(t, item, env) {
      if (XT.has(t)) return X.make(lang, t, item, env);
      if (item.gram) { const L0 = env.badN?.size ? item.q.filter(q => !env.badN.has(q.n)) : item.q, Q = grammarQs(env, item, L0.length ? L0 : item.q), q = Q[(env.S.cards[keyOf(item.id, 'grammar')]?.seen || 0) % Q.length], full = t === 'gram-full', at = q.t[q.b], all = [at, ...q.o].map((f, i) => full ? { kind: 'gsent', id: i ? 'x' + i : item.id, s: { ...q, t: q.t.map((x, j) => j === q.b ? f : x) } } : { kind: 'gform', id: i ? 'x' + i : item.id, f });
        return { ask: full ? 'Which sentence is right?' : 'Fill the gap', prompt: full ? { kind: 'text', text: q.en, big: 1 } : { kind: 'gap', s: q, item }, s: q, hints: false, grid: !full && all.every(x => x.f.at(-1).length < 14), ...opt(all.slice(1), all[0], env) }; }
      const c = env.S.cards[keyOf(item.id, item.letter ? 'letter' : t.includes('read') ? 'reading' : 'meaning')], lv = level(c), W = x => ({ kind: 'word', id: x.id, item: x }), M = x => ({ kind: 'text', id: x.id, text: x.g }), P = x => ({ kind: 'pic', id: x.id, pic: x.pic, label: x.g });
      const hints = !(lv >= 3);
      if (item.letter) { const same = env.letters.filter(x => x !== item && x.set === item.set && x.t !== item.t), conf = c?.conf || {}; same.sort((a, b) => score(b) - score(a)); function score(x) { x._r ??= 0; return (conf[x.id] || 0) * 3 + ((lang === 'ar' || lang === 'ur') && skeleton(x.w) === skeleton(item.w) ? 2.5 : 0) + (Math.abs(x._i - item._i) < 12 ? 1.2 : 0) + ((x._i * 7919 + item._i * 31 + (env.S.meta.points % 97)) % 10) / 5; } const bad = []; for (const x of same) if (!bad.some(y => y.t === x.t)) { bad.push(x); if (bad.length === 3) break; } const L = x => ({ kind: 'letter', id: x.id, item: x }), S = x => ({ kind: 'text', id: x.id, text: x.t, rom: 1 });
        return t === 'let-sound' ? { ask: 'What sound is this?', prompt: L(item), grid: 1, ...opt(bad.map(S), S(item), env) } : { ask: 'Which letter makes this sound?', prompt: { kind: 'text', text: item.t, rom: 1, big: 1 }, grid: 1, ...opt(bad.map(L), L(item), env) }; }
      if (t === 'type') return { ask: TYPE_ASK[lang], typed: 1, skill: 'meaning', prompt: { kind: 'text', text: item.g, pic: item.pic, big: 1 }, note: lang === 'ar' && item.pos === 'verb' ? 'For verbs, the dictionary form: he did it.' : '', hints: false, opts: [], a: -1 };
      switch (t) {
        case 'pic-word': return { ask: 'Pick the word', prompt: P(item), hints, ...opt(distract(lang, item, env, 'word').map(W), W(item), env) };
        case 'word-pic': return { ask: 'Pick the picture', prompt: W(item), hints, grid: 1, ...opt(distract(lang, item, env, 'pic').map(P), P(item), env) };
        case 'word-mean': return { ask: 'What does it mean?', prompt: W(item), hints, ...opt(distract(lang, item, env, 'mean').map(M), M(item), env) };
        case 'mean-word': return { ask: 'Pick the word', prompt: { kind: 'text', text: item.g, big: 1 }, hints, ...opt(distract(lang, item, env, 'word').map(W), W(item), env) };
        case 'gap': { const ss = gapsFor(env, item), s = ss[(c?.seen || 0) % ss.length]; const G = x => ({ kind: 'word', id: x.id, item: x, plain: 1 }); return { ask: 'Fill the gap', s, prompt: { kind: 'gap', s, item }, hints, ...opt(distract(lang, item, env, 'word').map(G), G(item), env) }; }
        case 'read': { const o = readingOptions(lang, item, env).map((x, i) => ({ kind: 'reading', id: i ? 'x' + i : item.id, text: x[0], rom: x[1] })); return { ask: 'How is this read?', prompt: { kind: 'word', item, hide: 1 }, hints: false, grid: lang !== 'ar', ...opt(o.slice(1), o[0], env) }; }
        case 'read-word': { const bad = distract(lang, item, env, 'word', 3, 'reading').filter(x => lang === 'ar' || lang === 'ur' || (x.r || x.w) !== (item.r || item.w)); const H = x => ({ kind: 'word', id: x.id, item: x, hide: 1 }); const list = bad.length >= 3 ? bad : distract(lang, item, env, 'word', 6).filter(x => (x.r || x.w) !== item.r).slice(0, 3); return { ask: 'Which word is read like this?', prompt: { kind: 'text', text: lang === 'ar' || lang === 'ur' ? item.t : item.r, rom: lang === 'ja' ? 0 : 1, sub: lang === 'ja' ? item.t : '', py: lang === 'zh' ? item.r : '', script: lang === 'ja', big: 1 }, hints: false, ...opt(list.map(H), H(item), env) }; }
      }
    }
  };
}
