// "Sounds like" spelling for French, for English readers: bonjour -> boh(n)-zhoor. French spelling hides the sound, so each word is looked up in a table
// made from Wiktionary's pronunciations (tools/build_sounds.mjs). This file only joins the words: l'eau, les amis. Pure logic.
const CUT = { j: 'zh', c: 's', l: 'l', m: 'm', n: 'n', s: 's', t: 't', d: 'd', qu: 'k', jusqu: 'zhews-k', lorsqu: 'lohr-sk', puisqu: 'pwee-sk', quelqu: 'kehl-k' };
/** these always carry their last letter over to a word that starts with a vowel */
const LINK = Object.assign(Object.create(null), ...['les', 'des', 'mes', 'tes', 'ses', 'ces', 'nos', 'vos', 'aux', 'nous', 'vous', 'ils', 'elles', 'deux', 'trois', 'très', 'dans', 'chez', 'sans'].map(w => ({ [w]: 'z' })), ...['on', 'un', 'mon', 'ton', 'son', 'en'].map(w => ({ [w]: 'n' })));
const NOT = /^(et|ou|où|à|au|aux|aussi|avec|avant|après|hier|ici|alors|aujourd'hui|un|une|en)$/, PRON = /^(il|ils|elle|elles|on)$/, open = s => /^[aeiouw]/.test(s);
const PART = /___|\d+|aujourd'hui|(?:jusqu|lorsqu|puisqu|quelqu|qu|[cdjlmnst])'|\p{L}+/giu;
/** T: the table { word: spelling }, with ! in front when nothing may join on to it (le héros). Empty when a word is missing. */
export function frSounds(text, T) {
  const t = (text || '').normalize('NFC').replace(/’/g, "'"), l = [...t.matchAll(PART)].map(m => ({ w: m[0], k: m[0].toLowerCase(), at: m.index, end: m.index + m[0].length })), out = []; let pre = '', prev = null;
  for (const p of l) {
    const gap = prev ? t.slice(prev.end, p.at) : ''; if (p.w === '___' || /\d/.test(p.w)) { out.push(pre ? pre + ' ' + p.w : p.w); pre = ''; prev = null; continue; }
    if (p.k.endsWith("'") && CUT[p.k.slice(0, -1)]) { pre += CUT[p.k.slice(0, -1)]; prev = null; continue; }
    if (p.k === 't' && gap === '-') { pre = 't'; prev = p; continue; }                    // a-t-il
    let s = T[p.k]; if (!s) { if (!/^\p{Lu}/u.test(p.w)) return ''; s = '!' + p.w; }        // a name stays as it is written
    const free = s[0] !== '!'; if (!free) s = s.slice(1);
    if (free && open(s) && !pre && prev) {
      if (/^[\s\u00a0]+$/.test(gap) && LINK[prev.k] && !NOT.test(p.k) && !(prev.hy && /^(nous|vous|ils|elles|on)$/.test(prev.k))) pre = LINK[prev.k];
      else if (gap === '-' && PRON.test(p.k) && /[td]$/.test(prev.k)) pre = 't';
      else if (gap === '-' && /^(y|en)$/.test(p.k) && /s$/.test(prev.k)) pre = 'z'; }
    out.push(pre + s); pre = ''; prev = { ...p, hy: gap === '-' };
  }
  if (pre) out.push(pre); return out.join(' ');
}
