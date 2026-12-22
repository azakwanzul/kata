// "Sounds like" spelling for pinyin, for English readers: nǐhǎo -> nee-haow. Made by rule. It gives the sound only, the pinyin marks give the tone.
const START = { zh: 'j', ch: 'ch', sh: 'sh', q: 'ch', x: 'sh', z: 'dz', c: 'ts' };
const END = { a: 'ah', o: 'waw', e: 'uh', ai: 'igh', ei: 'ay', ao: 'aow', ou: 'oh', an: 'ahn', en: 'un', ang: 'ahng', eng: 'ung', ong: 'oong', er: 'ar',
  i: 'ee', ia: 'yah', ie: 'yeh', iao: 'yaow', iu: 'yoh', ian: 'yen', in: 'een', iang: 'yahng', ing: 'eeng', iong: 'yoong',
  u: 'oo', ua: 'wah', uo: 'waw', uai: 'wigh', ui: 'way', uan: 'wahn', un: 'wun', uang: 'wahng', ü: 'yoo', üe: 'weh', üan: 'wen', ün: 'yoon' };
const WHOLE = { yi: 'ee', ya: 'yah', ye: 'yeh', yao: 'yaow', you: 'yoh', yan: 'yen', yin: 'een', yang: 'yahng', ying: 'eeng', yong: 'yoong', yo: 'yaw', yu: 'yoo', yue: 'yweh', yuan: 'ywen', yun: 'yoon',
  wu: 'woo', wa: 'wah', wo: 'waw', wai: 'why', wei: 'way', wan: 'wahn', wen: 'wun', wang: 'wahng', weng: 'wung',
  zhi: 'jrr', chi: 'chrr', shi: 'shrr', ri: 'rrr', zi: 'dzz', ci: 'tsz', si: 'sss', a: 'ah', o: 'aw', e: 'uh', ai: 'eye', ei: 'ay', ao: 'aow', ou: 'oh', an: 'ahn', en: 'un', ang: 'ahng', er: 'ar', lo: 'law', r: 'r' };
const PART = /(?:zh|ch|sh|[bpmfdtnlgkhjqxrzcsyw])?[aeiouü]+(?:(?:ng?)?r(?![aeiouü])|ng(?![aeiouü])|n(?![aeiouü]))?/gy;
function one(s) {
  if (WHOLE[s]) return WHOLE[s];
  const [, a, b] = /^(zh|ch|sh|[bpmfdtnlgkhjqxrzcsyw])?(.*)$/.exec(s), e = END[/^[jqx]$/.test(a || '') && b[0] === 'u' ? 'ü' + b.slice(1) : b];
  if (a && e && b !== 'er') return (START[a] || a) + e;
  if (s.length > 2 && s.endsWith('r')) { const t = one(s.replace(/(ng)r$|n?r$/, '$1')); return t && (t + 'r').replace('hr', 'r'); } return '';   // huār, the extra r of the north
}
/** The syllables of a pinyin word. Empty when a part is not pinyin. */
export function parts(py) {
  const s = py.normalize('NFD').replace(/[̀́̄̌]/g, '').normalize('NFC').toLowerCase(), out = [];
  for (const w of s.split(/[\s'’\-·,，]+/).filter(Boolean)) { let i = 0; PART.lastIndex = 0; for (let m; i < w.length && (m = PART.exec(w)); i = PART.lastIndex) out.push(m[0]); if (i < w.length) return []; } return out;
}
export function soundsLike(py) { const p = parts(py || '').map(one); return p.length && p.every(Boolean) ? p.join('-') : ''; }
