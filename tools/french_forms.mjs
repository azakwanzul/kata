// French verb and adjective forms from Wiktionary. Verbs: the full tables (tools/slim_verbs_fr.py). Adjectives: tools/cache/fr.jsonl. Used by build_grammar.mjs and build_extra.mjs.
import fs from 'fs'; import readline from 'readline'; const at = p => new URL(p, import.meta.url);
export const PN = ['fs', 'ss', 'ts', 'fp', 'sp', 'tp'], SUBJ = { "j'": 'fs', je: 'fs', tu: 'ss', il: 'ts', elle: 'ts', on: 'ts', nous: 'fp', vous: 'sp', ils: 'tp', elles: 'tp' };
export const ETRE = new Set('aller venir arriver partir entrer naître mourir rester tomber devenir revenir repartir'.split(' '));   // only the ones that never take avoir
let done; export const frenchForms = () => done ??= (async () => {
  const T = JSON.parse(fs.readFileSync(at('cache/verbs-fr.json'))), V = new Map(), ADJ = new Map(), OF = new Map(), put = (w, x) => { if (w) V.has(w) ? V.get(w).push(x) : V.set(w, [x]); };
  for (const v in T) for (const t in T[v]) t === 'part' ? put(T[v].part, [v, 'part', '']) : T[v][t].forEach((w, i) => put(w, [v, t, PN[i]]));
  for await (const l of readline.createInterface({ input: fs.createReadStream(at('cache/fr.jsonl')) })) {
    if (!l.includes('form-of') || !l.includes('"p": "adj"')) continue; const e = JSON.parse(l);
    for (const s of e.s) { const lem = s.fo?.[0], m = lem && /^(feminine singular|masculine plural|feminine plural|feminine|plural) of/.exec(s.g.at(-1)); if (!m) continue; const k = { 'feminine singular': 'f', feminine: 'f', 'masculine plural': 'mp', plural: 'mp', 'feminine plural': 'fp' }[m[1]], o = ADJ.get(lem) || ADJ.set(lem, { m: lem }).get(lem); if (!o[k]) { o[k] = e.w; OF.set(e.w, [lem, k]); } } }
  for (const [lem, o] of ADJ) { if (o.f && o.fp !== o.f + 's') { OF.delete(o.fp); o.fp = o.f + 's'; } if (o.f) OF.set(o.fp, [lem, 'fp']); OF.set(lem, [lem, 'm']); }   // the feminine plural is always feminine + s, so regional forms such as bones drop out
  const form = (v, t, pn = '') => t === 'part' ? T[v]?.part : T[v]?.[t]?.[PN.indexOf(pn)] || undefined, is = (w, t, pn) => (V.get(w.toLowerCase()) || []).find(x => x[1] === t && (!pn || x[2] === pn));
  /** past participle, also with the endings e, s, es */
  const part = w => { for (const c of ['', 'e', 's', 'es']) if (w.endsWith(c)) { const v = is(w.slice(0, w.length - c.length), 'part'); if (v) return v; } };
  return { V, form, is, part, ADJ, OF };
})();
