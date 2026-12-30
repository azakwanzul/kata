// Extra questions: building sentences, tones, verb forms, Arabic roots, phrases. Also the rounds behind the trainers. Pure logic.
import { level, retr, keyOf, stability, told } from './memory.js';
import { pairSlots } from './pairs.js';
import { bare, clash, strip, tones } from './lang.js';
import { roundOf, typedType, split } from './engine.js';
import { sentencesFor } from './stage.js';
const shuffle = (a, r) => { for (let i = a.length - 1; i > 0; i--) { const j = r() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const WHO = { je: 'I', tu: 'you', il: 'he or she', nous: 'we', vous: 'you, polite or several', ils: 'they', yo: 'I', tú: 'you', él: 'he or she', nosotros: 'we', ellos: 'they', أَنَا: 'I', هُوَ: 'he', هِيَ: 'she', نَحْنُ: 'we', هُمْ: 'they', میں: 'I', تم: 'you', وہ: 'he, she or it', ہم: 'we' };
export const SAID = { میں: 'maiñ', تم: 'tum', وہ: 'vo', ہم: 'ham' };   // the Urdu ones in Latin letters
export const TENSE = { present: 'present, it happens now', past: 'past, it happened', 'used to': 'past habit, used to do', future: 'future, it will happen' };
export const SCENES = { food: 'Eating out', travel: 'Travelling', shop: 'Shopping', meet: 'Meeting people' };

/** verbs, roots and phrases as things that can be reviewed like words */
export function extraItems(lang, ex, byWord) {
  const o = []; if (!ex) return o;
  for (const t of ['present', 'past', 'used to', 'future']) (ex.verbs || []).forEach((v, i) => { const f = v.q.filter(q => q[0] === t); if (f.length) o.push({ id: `${v.id}:${t}`, verb: 1, n: v.n, ...(v.r && { r: v.r }), g: v.g, tense: t, f, all: v.q, _i: ({ present: 0, past: 8, 'used to': 26, future: 34 })[t] + i }); });
  (ex.roots || []).forEach((r, i) => { const l = r.l.map(id => byWord.get(id)).filter(Boolean), u = []; for (const x of l) if (!u.some(y => clash(x, y))) u.push(x); if (u.length > 1) o.push({ id: r.id, fam: 1, n: r.n, l, u, _i: i }); });
  (ex.phrases || []).forEach((p, i) => o.push({ ...p, phrase: 1, _i: i })); return o;
}
export const TYPES = [
  { id: 'order', skill: 'meaning', min: 2, w: .8 }, { id: 'tone', skill: 'reading', min: 0 },
  { id: 'verb-pick', skill: 'verb', min: 0 }, { id: 'verb-type', skill: 'verb', min: 1, w: 2, typed: 1 },
  { id: 'root-word', skill: 'root', min: 0 }, { id: 'root-mean', skill: 'root', min: 0 },
  { id: 'phrase-mean', skill: 'phrase', min: 0 }, { id: 'phrase-pick', skill: 'phrase', min: 0 }, { id: 'phrase-order', skill: 'phrase', min: 1 }];
export const skillOf = x => x.verb ? 'verb' : x.fam ? 'root' : x.phrase ? 'phrase' : null;

// ---- putting a sentence in order
const EDGE = /^[^\p{L}\p{N}]+|[^\p{L}\p{N}\p{M}]+$/gu;
const FIRST = /^(Le|La|Les|L['’]|Un|Une|Des|Du|De|D['’]|Je|J['’]|Tu|Il|Elle|On|Nous|Vous|Ils|Elles|Ce|C['’]|Cet|Cette|Ces|Ça|Cela|Ceci|Mon|Ma|Mes|Ton|Ta|Tes|Son|Sa|Ses|Notre|Nos|Votre|Vos|Leur|Leurs|Ne|N['’]|Pas|Est|Es|Y|En|Où|Que|Qu['’]|Qui|Quand|Quel|Quelle|Quels|Quelles|Comment|Combien|Pourquoi|Avec|Sans|Dans|Sur|Sous|Pour|Par|À|A|As|Au|Aux|Si|Et|Mais|Ou|Voici|Voilà|Tout|Tous|Toute|Toutes|Rien|Personne|Chaque|Plus|Trop|Très|Bien|Aujourd['’]hui|Demain|Hier|Maintenant|Ici|Peut|Peux|Puis|Veux|Avez|Êtes|Avait|Était|Quelqu['’]un)(?=$|[-\s\p{Ll}\p{Lu}])/u;
/** the parts to put in order: { t: what is shown, r: romaji or pinyin } */
export function parts(lang, s) {
  if (s._o) return s._o; let l;
  if (lang === 'es' || lang === 'fr' || lang === 'ar') { l = s.t.map(t => t[0]).join('').split(/\s+/).map(w => w.replace(EDGE, '')).filter(Boolean).map(t => ({ t })); if (lang === 'es' && l[0] && l[0].t !== 'Yo' && !s.name) l[0].t = /^(El|La|Los|Las|Un|Una|Yo|Tú|Él|Ella|Nosotros|Ellos|Ellas|Usted|Ustedes|No|Me|Te|Se|Nos|Le|Les|Lo|Mi|Tu|Su|Mis|Tus|Sus|Es|Está|Esta|Este|Esto|Eso|Ese|Esa|Hay|Qué|Cómo|Dónde|Cuándo|Cuánto|Cuál|Quién|Por|Para|Con|Sin|En|De|A|Si|Y|Pero|Aquí|Ahora|Hoy|Ayer|Mañana|Muy|Nunca|Siempre|Todo|Todos|Algo|Alguien|Nadie|Nada|Quiero|Tengo|Estoy|Soy|Vamos|Voy|Fue|Era|Son)$/.test(l[0].t) ? l[0].t.toLowerCase() : l[0].t; if (lang === 'es' && l[0]?.t === 'Yo') l[0].t = 'yo'; if (lang === 'fr' && l[0] && !s.name) l[0].t = l[0].t.replace(FIRST, w => w.toLowerCase()); }
  else l = s.t.filter(t => /[\p{L}\p{N}]/u.test(t[0])).map(t => ({ t: t[0], r: t.length > 1 ? t.at(-1) : '' }));
  return s._o = l;
}
export const orderable = (lang, s) => { const p = parts(lang, s); return p.length >= 3 && p.length <= 8 && new Set(p.map(x => x.t)).size > 2 && (lang === 'es' || lang === 'fr' || lang === 'ar' || p.every(x => x.r || /^[A-Za-z0-9]+$/.test(x.t))) && !/[.?!。？！۔؟].+[.?!。？！۔؟]/.test(s.t.map(t => t[0]).join('')); };
function orderQ(lang, s, env) { const good = parts(lang, s); let bank = good.map((p, i) => ({ ...p, i })); for (let k = 0; k < 6; k++) { shuffle(bank, env.rng); if (bank.some((b, i) => b.t !== good[i].t)) break; } return { ask: 'Build the sentence', order: good, bank, s, prompt: { kind: 'text', text: s.en }, hints: false, opts: [], a: -1 }; }
export const inOrder = (q, picked) => picked.length === q.order.length && picked.every((p, i) => p.t === q.order[i].t);

export function can(lang, t, x, env) {
  if (x.verb) return t === 'verb-pick' || (t === 'verb-type' && env.settings.typing !== 'off'); if (x.fam) return t.startsWith('root'); if (x.phrase) return t.startsWith('phrase') && (t !== 'phrase-order' || orderable(lang, x));
  if (t === 'order') return env.settings.order !== false && sentencesFor(env, x).some(s => orderable(lang, s));
  if (t === 'tone') return lang === 'zh' && toneOpts(x).length >= 3; return false;
}
const toneOpts = x => x._to ??= x.r ? [...new Set(tones(x.r))].filter(r => !x.nr?.includes(r)) : [];
const seenOf = (env, x, skill) => env.S.cards[keyOf(x.id, skill)]?.seen || 0;
const opt = (good, bad, env) => { const o = shuffle([good, ...bad], env.rng); return { opts: o, a: o.indexOf(good) }; };
const SMALL = new Set('i im you he she it its we they is am are was were do does did a an the to of in on at my your his her this that these those have has had for and so too very please here there now just really be can could would will ill me us not dont'.split(' '));
const keyWords = e => new Set(e.toLowerCase().replace(/'/g, '').split(/[^a-z]+/).filter(w => w && !SMALL.has(w))); // two phrases about the same thing would be unfair side by side
const akin = (a, b) => { const A = a._k ??= keyWords(a.en), B = b._k ??= keyWords(b.en); if (!A.size || !B.size) return true; for (const w of A) if (B.has(w)) return true; return a.t.map(t => t[0]).join('') === b.t.map(t => t[0]).join(''); };
function pickSome(list, ok, n, env) { const l = shuffle([...list], env.rng), out = []; for (const x of l) { if (!ok(x) || out.some(y => akinAny(x, y))) continue; out.push(x); if (out.length === n) break; } return out; }
const akinAny = (a, b) => a.phrase ? akin(a, b) : clash(a, b);

export function make(lang, t, x, env) {
  if (x.verb) {
    const [, who, want, rom] = x.f[seenOf(env, x, 'verb') % x.f.length], base = { who, want, rom, prompt: { kind: 'verb', r: x.r, who: who === 'je' && /^[aeiouhéèêâîôûœ]/.test(want) ? "j'" : who, en: WHO[who], verb: x.n, g: x.g, tense: x.tense } };
    if (t === 'verb-type') return { ...base, ask: 'Type the right form', typed: 1, skill: 'verb', hints: false, opts: [], a: -1 };
    const near = shuffle(x.all.filter(f => f[1] === who && f[0] !== x.tense), env.rng), same = shuffle(x.f.filter(f => f[1] !== who), env.rng), bad = []; for (const f of [...same.slice(0, 2), ...near, ...same.slice(2)]) if (bad.length < 3 && f[2] !== want && !bad.some(b => b[2] === f[2])) bad.push(f);
    return { ...base, ask: 'Pick the right form', hints: false, grid: 1, ...opt({ kind: 'form', id: x.id, text: want, rom }, bad.map((b, i) => ({ kind: 'form', id: 'x' + i, text: b[2], rom: b[3] })), env) };
  }
  if (x.fam) {
    const n = seenOf(env, x, 'root'), good = x.u[n % x.u.length], near = env.words.filter(w => w.root && w.root !== good.root && Math.abs(w._i - good._i) < 900 && !x.l.includes(w));
    if (t === 'root-word') { const bad = pickSome(near, w => !clash(w, good), 3, env); return { ask: 'Which word comes from this root?', prompt: { kind: 'root', root: x.n, g: x.u.filter(w => w !== good).slice(0, 2).map(w => w.g.split(',')[0]).join(', ') }, hints: false, ...opt({ kind: 'word', id: x.id, item: good, plain: 1 }, bad.map((w, i) => ({ kind: 'word', id: 'x' + i, item: w, plain: 1 })), env) }; }
    const fam = pickSome(x.u, w => w !== good, 2, env), bad = [...fam, ...pickSome(near, w => !clash(w, good) && !fam.some(f => clash(f, w)), 3 - fam.length, env)]; return { ask: 'This word comes from the root. What does it mean?', prompt: { kind: 'root', root: x.n, item: good }, hints: false, ...opt({ kind: 'text', id: x.id, text: good.g }, bad.map((w, i) => ({ kind: 'text', id: 'x' + i, text: w.g })), env) };
  }
  if (x.phrase) {
    if (t === 'phrase-order') return orderQ(lang, x, env); const bad = pickSome(env.data.extras.filter(p => p.phrase), p => p !== x && !akin(p, x), 3, env);
    return t === 'phrase-mean' ? { ask: 'What does it mean?', prompt: { kind: 'sent', s: x }, hints: false, s: x, ...opt({ kind: 'text', id: x.id, text: x.en }, bad.map((p, i) => ({ kind: 'text', id: 'x' + i, text: p.en })), env) } : { ask: 'How do you say it?', prompt: { kind: 'text', text: x.en }, hints: false, s: x, ...opt({ kind: 'gsent', id: x.id, s: x }, bad.map((p, i) => ({ kind: 'gsent', id: 'x' + i, s: p })), env) };
  }
  if (t === 'order') { const l = sentencesFor(env, x).filter(s => orderable(lang, s)); return orderQ(lang, l[seenOf(env, x, 'meaning') % l.length], env); }
  if (t === 'tone') { const bad = shuffle([...toneOpts(x)], env.rng).slice(0, 3); return { ask: 'Which tones are right?', note: 'ā high and flat, á rising, ǎ dipping, à falling', prompt: { kind: 'tone', item: x, flat: strip(x.r) }, hints: false, grid: 1, ...opt({ kind: 'reading', id: x.id, text: x.r }, bad.map((r, i) => ({ kind: 'reading', id: 'x' + i, text: r })), env) }; }
}

// ---- rounds for the trainers
/** cands: [key, item, skill, forced type]. What is due first, then new ones (each twice), then what is weakest. */
export function trainRound(S, env, d, cands, { n = 12, fresh = 4 } = {}) {
  const know = told(S); cands = cands.filter(c => !know(c[0]));
  const due = [], nu = [], old = []; for (const c of cands) { const k = S.cards[c[0]]; (!k ? nu : k.due <= d ? due : old).push(c); } const r = c => retr(S.cards[c[0]], d) + (S.cards[c[0]].day === d ? .3 : 0); due.sort((a, b) => r(a) - r(b)); old.sort((a, b) => r(a) - r(b));
  const N = nu.slice(0, Math.max(fresh, Math.ceil((n - due.length - old.length) / 2))), mid = [...due, ...old].slice(0, Math.max(0, n - N.length * 2)), slot = ([key, item, skill, force]) => ({ key, item, skill, force, kind: 'train' });
  const h = mid.length >> 1, q = [...shuffle([...mid.slice(0, h), ...N], env.rng), ...shuffle([...mid.slice(h), ...N], env.rng)].slice(0, n + 2).map(slot);
  for (let i = 1; i < q.length; i++) if (q[i].item === q[i - 1].item) { const j = q.findIndex((s, m) => m > i && s.item !== q[i].item); if (j > 0) [q[i], q[j]] = [q[j], q[i]]; } return roundOf(q);
}
const metWords = (S, env) => { const m = env.words.filter(x => S.cards[keyOf(x.id, 'meaning')] || env.skip(x, 'meaning')); return m.length >= 12 ? m : [...new Set([...m, ...env.words.slice(0, 60)])]; };
export const orderRound = (g, S, env, d, n = 8) => { const l = metWords(S, env).filter(x => g.can('order', x, env)), known = l.filter(x => S.cards[keyOf(x.id, 'meaning')]), w = x => { const c = S.cards[keyOf(x.id, 'meaning')]; return (c ? (c.ok.order || 0) * .5 + (c.day === d ? .6 : 0) - Math.min(stability(c), 20) / 40 : 1) + env.rng() * .6; }, p = (known.length >= n ? known : l).map(x => [w(x), x]).sort((a, b) => a[0] - b[0]).slice(0, n); return roundOf(p.map(([, x]) => ({ key: keyOf(x.id, 'meaning'), item: x, skill: 'meaning', force: 'order', kind: 'drill' }))); };
export const toneRound = (S, env, d) => trainRound(S, env, d, metWords(S, env).filter(x => can('zh', 'tone', x, env)).map(x => [keyOf(x.id, 'reading'), x, 'reading', 'tone']), { n: 12, fresh: 5 });
export const kindRound = (S, env, d, list, o) => trainRound(S, env, d, list.map(x => [keyOf(x.id, skillOf(x)), x, skillOf(x)]), o);
/** The pairs you mix up most */
export const pairRound = (g, S, env, n) => roundOf(pairSlots(g, S, env, n));
/** Reviews only, for the daily mix */
export function dueRound(g, S, env, due, n = 10) { const q = [], ids = new Set(); for (const k of due) { const [id, skill] = split(k), x = env.byId.get(id); if (!x || ids.has(id) || !g.types.some(t => t.skill === skill && g.can(t.id, x, env))) continue; ids.add(id); q.push({ key: k, item: x, skill, kind: 'due' }); if (q.length === n) break; } return roundOf(q); }
/** Every answer typed, weakest first, for a badge */
export function bossRound(g, S, env, d, items, n = 15) { const c = []; for (const x of items) { const sk = g.skills(x, { ...env, skip: () => false, check: null, settings: { ...env.settings, readings: false, topics: [] } }).map(s => keyOf(x.id, s)).filter(k => typedType(g, k, env)); if (sk.length) c.push([sk.reduce((a, k) => Math.min(a, S.cards[k] ? retr(S.cards[k], d) : .5), 1) + env.rng() * .5, sk[env.rng() * sk.length | 0], x]); } c.sort((a, b) => a[0] - b[0]); return roundOf(shuffle(c.slice(0, n), env.rng).map(([, key, item]) => ({ key, item, skill: split(key)[1], force: typedType(g, key, env), kind: 'drill' }))); }

// ---- geography games
export function path(env, a, b) { const from = new Map([[a, null]]), q = [a]; while (q.length) { const id = q.shift(); if (id === b) { const p = []; for (let x = b; x; x = from.get(x)) p.unshift(x); return p; } for (const n of env.byId.get(id)?.nb || []) if (!from.has(n) && env.byId.get(n)) { from.set(n, id); q.push(n); } } return null; }
export function newTrip(env) { const l = env.data.packs.country.filter(x => x._i < 120 && x.nb?.length); for (let i = 0; i < 400; i++) { const a = l[env.rng() * l.length | 0], b = l[env.rng() * l.length | 0], p = a !== b && path(env, a.id, b.id); if (p && p.length >= 4 && p.length <= 7) return { a, b, p }; } const p = path(env, 'MY', 'FR'); return { a: env.byId.get('MY'), b: env.byId.get('FR'), p }; }
/** Clues for one country, hard ones first */
export function clues(x, env, big) {
  const names = ids => ids.map(i => env.byId.get(i)?.n).filter(Boolean).join(', '), l = [
    x.pop && x.area && `About ${big(x.pop)} people live here, on ${x.area.toLocaleString('en')} km².`, x.hist && x.hist + '.', x.r && `It is in ${x.r}.`, x.cur && `People pay with the ${x.cur}.`, x.food && `A famous dish here is ${x.food}.`, x.lang?.length && `Official language: ${x.lang.join(', ')}.`,
    x.nb?.length ? `It borders ${names(x.nb)}.` : 'It has no land border in this game.', x.cap?.length && !x.nocap && `Its capital is ${x.cap[0]}.`].filter(t => t && !t.toLowerCase().includes(x.n.toLowerCase())); return [...l, { flag: x.id }];
}
