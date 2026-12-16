// "Sounds like" spelling for Spanish, for English readers: gracias -> GRAH-syahs. Made by rule from the spelling. Latin American sounds. Capitals carry the stress.
const FIX = { méxico: 'MEH-hee-koh', mexicano: 'meh-hee-KAH-noh', mexicana: 'meh-hee-KAH-nah', mexicanos: 'meh-hee-KAH-nohs', mexicanas: 'meh-hee-KAH-nahs', texas: 'TEH-hahs' };
const ONE = { a: 'ah', e: 'eh', i: 'ee', o: 'oh', u: 'oo' }, FALL = { ai: 'igh', ei: 'ay', oi: 'oy', au: 'aow', eu: 'ehw', ou: 'oh' }, GLIDE = { i: 'y', u: 'w' }, AC = { á: 'a', é: 'e', í: 'i', ó: 'o', ú: 'u' };
const weak = v => (v.s === 'i' || v.s === 'u') && !v.acc, joins = (a, b) => !b.cut && a.s !== b.s && (weak(a) || weak(b));
function sounds(w) {
  const out = [], C = s => out.push({ s }); let cut = false;
  for (let i = 0; i < w.length; i++) {
    const c = w[i], n = w[i + 1] || '', soft = /[eiéí]/.test(n), two = c + n;
    if (/[aeiouáéíóúü]/.test(c)) { out.push({ v: 1, s: AC[c] || (c === 'ü' ? 'u' : c), acc: !!AC[c], cut }); cut = false; continue; }
    if (c === 'h') { cut = !!out.at(-1)?.v; continue; }
    if (two === 'ch') { C('ch'); i++; } else if (two === 'll') { C('y'); i++; } else if (two === 'rr') { C('rr'); i++; } else if (two === 'sh') { C('sh'); i++; }
    else if (two === 'qu') { C('k'); i++; } else if (two === 'gu' && /[eiéí]/.test(w[i + 2] || '')) { C('gh'); i++; } else if (c === 'g') C(soft ? 'h' : 'g'); else if (c === 'c') C(soft ? 's' : 'k');
    else if (c === 'x') { if (!i) C('s'); else if (/[aeiouáéíóú]/.test(n)) { C('k'); C('s'); } else if (n === 'h') { C('k'); C('s'); } else C(/c[eiéí]/.test(w.slice(i + 1, i + 3)) ? 'k' : 'ks'); }
    else if (c === 'y') { if (/[aeiouáéíóú]/.test(n)) C('y'); else { out.push({ v: 1, s: 'i', acc: false, cut, y: 1 }); } }
    else if (c === 'z') C('s'); else if (c === 'j') C('h'); else if (c === 'v') C('b'); else if (c === 'ñ') C('ny'); else if (/[bdfklmnprstw]/.test(c)) C(c); else return null;
    cut = false;
  } return out;
}
function nucleus(v, onset, coda) {
  let s = v.map(x => x.s), pre = ''; if (s.length > 1 && weak(v[0])) { pre = GLIDE[s[0]]; s = s.slice(1); if (pre === 'y' && /y$/.test(onset)) pre = ''; }
  const k = s.join(''), body = s.length > 1 ? (FALL[k] || s.map(x => ONE[x]).join('')) : ONE[k]; return (body === 'igh' && !onset && !pre ? 'eye' : pre + body) + (coda === 's' && body === 'ay' ? 'ss' : coda);
}
export function esWord(word) {
  const w = word.normalize('NFC').toLowerCase(); if (FIX[w]) return FIX[w]; const p = sounds(w); if (!p?.some(x => x.v)) return '';
  const syl = []; let cons = [], on = [];
  for (let i = 0; i < p.length;) {
    if (!p[i].v) { cons.push(p[i++].s); continue; } const v = [p[i++]];
    while (i < p.length && p[i].v && v.length < 3 && joins(v.at(-1), p[i]) && !(v.length === 2 && !weak(v[0])) && !(v.length === 2 && !weak(p[i]))) v.push(p[i++]);
    if (!syl.length) on = cons; else { const n = cons.length, pair = n > 1 && /^(k|g|gh|p|b|f)[lr]$|^[td]r$/.test(cons[n - 2] + cons[n - 1]) ? 2 : 1, cutAt = Math.max(0, n - pair); syl.at(-1).coda = cons.slice(0, cutAt); on = cons.slice(cutAt); }
    syl.push({ on, v, coda: [] }); cons = [];
  } syl.at(-1).coda = cons;
  let st = syl.findIndex(s => s.v.some(v => v.acc)); if (st < 0) st = /[aeiouns]$/.test(w) ? Math.max(0, syl.length - 2) : syl.length - 1;
  return syl.map((s, i) => { const c = s.coda.join('').replace(/^h$/, ''), t = nucleus(s.v, s.on.join(''), c), r = s.on.join('') + t; return syl.length > 1 && (i === st || (/mente$/.test(w) && syl.length > 2 && i === syl.length - 2)) ? r.toUpperCase() : r; }).join('-');
}
/** A whole sentence. Names inside it stay as written. */
export const esSounds = (t, start = true) => { const l = (t || '').match(/\p{L}+/gu) || [], o = l.map((w, i) => (i || !start) && /^\p{Lu}/u.test(w) ? w : esWord(w)); return o.every(Boolean) ? o.join(' ') : ''; };
