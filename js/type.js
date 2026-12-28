// Checks a typed answer. Kind to small slips, strict about a different word. Pure logic, no screen code.
import { clash, bare } from './lang.js'; import { SAID } from './extra.js';
const plain = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').normalize('NFC');
/** Letters added, missing, changed or swapped */
export function slips(a, b) {
  const m = a.length, n = b.length; if (Math.abs(m - n) > 2) return 9; const d = Array.from({ length: m + 1 }, (_, i) => [i]); for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) { d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] !== b[j - 1])); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1); } return d[m][n];
}
const ART = { es: /^(el|la|los|las|un|una) (?=.)/, fr: /^(le |la |les |un |une |l |l['’])(?=.)/ };
const room = n => n >= 9 ? 2 : n >= 5 ? 1 : 0;

// ---- the same answer written in different ways
export const FOLD = {
  es: s => plain(s).replace(/[^a-z ]/g, '').replace(/ +/g, ' ').trim(),
  fr: s => plain(s).replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/['’-]/g, ' ').replace(/[^a-z ]/g, '').replace(/ +/g, ' ').trim(),
  zh: s => plain(s.replace(/[üǖǘǚǜ]/g, 'v')).replace(/u:/g, 'v').replace(/[^a-z]/g, '').replace(/yv/g, 'yu').replace(/([nl])(v|yu)(?!a)/g, '$1u'),
  ja: s => plain(s).replace(/[^a-z]/g, '').replace(/sy(?=[auo])/g, 'sh').replace(/(ty|cy)(?=[auo])/g, 'ch').replace(/(zy|jy)(?=[auo])/g, 'j').replace(/si/g, 'shi').replace(/ti/g, 'chi').replace(/tu/g, 'tsu').replace(/(^|[^sc])hu/g, '$1fu').replace(/[zd]i/g, 'ji').replace(/du/g, 'zu').replace(/tch|cch/g, 'ch').replace(/ssh/g, 'sh').replace(/m(?=[bp])/g, 'n').replace(/([a-z])\1/g, '$1').replace(/ou/g, 'o').replace(/wo$/, 'o'),
  ar: s => bare(s).replace(/ـ/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ؤ/g, 'و').replace(/[ئى]/g, 'ي').replace(/ء/g, '').replace(/ة/g, 'ه').replace(/[^ء-ي ]/g, '').trim(),
  ur: s => /[\u0600-\u06ff]/.test(s) ? bare(s).replace(/ـ/g, '').replace(/[أإٱ]/g, 'ا').replace(/ي|ى/g, 'ی').replace(/ك/g, 'ک').replace(/[ةه]/g, 'ہ').replace(/ۂ/g, 'ہ').replace(/ؤ/g, 'و').replace(/[^\u0621-\u06d3]/g, '') : plain(s).replace(/ʿ|ʾ/g, '').replace(/w/g, 'v').replace(/x/g, 'kh').replace(/aa/g, 'a').replace(/ee/g, 'i').replace(/oo/g, 'u').replace(/[^a-z]/g, '').replace(/([a-z])\1/g, '$1').replace(/cch/g, 'ch').replace(/chh/g, 'ch').replace(/([aeiou])h$/, '$1'),   // Urdu letters, or Latin letters the way people type them
  geo: s => plain(s).replace(/[ʻʼ'’.]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').replace(/\bst\b/g, 'saint').replace(/\bmt\b/g, 'mount').replace(/\b(the|of|de)\b/g, ' ').replace(/ +/g, ' ').trim()
};
const ALSO = { 'United States': 'usa,us,america,united states of america', 'United Kingdom': 'uk,great britain,britain', Türkiye: 'turkey', Myanmar: 'burma', 'Timor-Leste': 'east timor', Czechia: 'czech republic', "Côte d'Ivoire": 'ivory coast', 'Cabo Verde': 'cape verde', Eswatini: 'swaziland', 'DR Congo': 'democratic republic of the congo,drc,congo kinshasa', Congo: 'republic of the congo,congo brazzaville', 'Central African Republic': 'car', 'United Arab Emirates': 'uae,emirates', 'Vatican City': 'vatican,holy see', 'North Macedonia': 'macedonia', 'Bosnia and Herzegovina': 'bosnia', 'Papua New Guinea': 'png', 'Trinidad and Tobago': 'trinidad', 'Antigua and Barbuda': 'antigua', 'Saint Vincent and the Grenadines': 'saint vincent', 'Saint Kitts and Nevis': 'saint kitts', Netherlands: 'holland', 'São Tomé and Príncipe': 'sao tome', Micronesia: 'federated states of micronesia', Penang: 'pulau pinang', Malacca: 'melaka', 'Kuala Lumpur': 'kl',
  'Washington, D.C.': 'washington,washington dc', Kyiv: 'kiev', Naypyidaw: 'nay pyi taw', Ulaanbaatar: 'ulan bator', 'Sri Jayawardenepura Kotte': 'kotte,sri jayawardenepura', Malé: 'male', 'Yaren District': 'yaren', 'Mexico City': 'ciudad de mexico', 'New York': 'nyc,new york city', Mumbai: 'bombay', Kolkata: 'calcutta', Chennai: 'madras', Bengaluru: 'bangalore', Guangzhou: 'canton', 'Ho Chi Minh City': 'saigon,ho chi minh,hcmc', Yangon: 'rangoon', Beijing: 'peking', Chattogram: 'chittagong', 'Los Angeles': 'la', Haora: 'howrah', 'Rio de Janeiro': 'rio', İzmir: 'izmir', 'George Town': 'georgetown', Busan: 'pusan', Daegu: 'taegu',
  Yangtze: 'yangzi,chang jiang', 'Yellow River': 'yellow,huang he', Irrawaddy: 'ayeyarwady', 'St. Lawrence': 'saint lawrence', 'Rio Grande': 'rio bravo', Dnieper: 'dnipro', Pamirs: 'pamir', 'Tian Shan': 'tien shan', 'Rocky Mountains': 'rockies', Himalayas: 'himalaya', 'Appalachian Mountains': 'appalachians', 'Carpathian Mountains': 'carpathians', 'Ural Mountains': 'urals', 'Persian Gulf': 'arabian gulf,gulf', 'Sea of Japan': 'east sea,japan sea', 'Celebes Sea': 'sulawesi sea', 'South China Sea': 'east sea', 'Mediterranean Sea': 'med', 'Strait of Malacca': 'malacca strait', 'Strait of Gibraltar': 'gibraltar strait', 'Gulf of California': 'sea of cortez', 'Korea Strait': 'tsushima strait', 'Taiwan Strait': 'formosa strait',
  'Petronas Towers': 'petronas twin towers,twin towers,klcc', 'Great Wall of China': 'great wall', Colosseum: 'coliseum', 'Great Pyramid of Giza': 'great pyramid,pyramids,pyramids of giza,giza', 'Sydney Opera House': 'opera house', 'Christ the Redeemer': 'cristo redentor', 'Mount Fuji': 'fuji,fujisan', 'Leaning Tower of Pisa': 'tower of pisa,pisa tower,pisa', 'Marina Bay Sands': 'mbs', 'Golden Gate Bridge': 'golden gate', 'Acropolis of Athens': 'acropolis,parthenon', "Saint Basil's Cathedral": 'saint basils,saint basil', 'Great Sphinx of Giza': 'sphinx,great sphinx', 'Mount Kilimanjaro': 'kilimanjaro', 'Mount Kinabalu': 'kinabalu', 'Hạ Long Bay': 'halong bay,halong', 'Shwedagon Pagoda': 'shwedagon', 'Mount Bromo': 'bromo', 'Mount Rushmore': 'rushmore', 'Easter Island': 'moai,rapa nui', Uluru: 'ayers rock', 'Neuschwanstein Castle': 'neuschwanstein', 'Potala Palace': 'potala', 'Terracotta Army': 'terracotta warriors,terracotta soldiers', 'Itsukushima Shrine': 'itsukushima,miyajima', 'Iguazu Falls': 'iguacu falls,iguazu', 'Salar de Uyuni': 'uyuni,uyuni salt flat', 'Galápagos Islands': 'galapagos', 'Mount Everest': 'everest', 'Trevi Fountain': 'trevi', 'Plitvice Lakes National Park': 'plitvice lakes,plitvice', 'Hungarian Parliament Building': 'hungarian parliament,parliament building', 'Banaue Rice Terraces': 'banaue,rice terraces', 'Oriental Pearl Tower': 'oriental pearl,pearl tower', 'Great Mosque of Djenné': 'djenne mosque,djenne', 'Chichen Itza': 'chichen,el castillo', Kaaba: 'kabah,kaabah,mecca', 'Niagara Falls': 'niagara', 'Forbidden City': 'imperial palace', 'Edinburgh Castle': 'edinburgh' };
const CUT = { river: / ?\b(river|rio|sungai)\b ?/g, mountain: / ?\b(mountains?|mount|range|mts|highlands)\b ?/g, sea: / ?\bsea\b ?/g, city: / ?\bcity\b ?/g };
const seen = new Map(), geoForms = (n, pack) => { const k = pack + '|' + n; if (!seen.has(k)) seen.set(k, forms(n, pack)); return seen.get(k); };
const forms = (n, pack) => [n, ...(ALSO[n]?.split(',') || [])].flatMap(t => { const f = FOLD.geo(t.toLowerCase()), c = CUT[pack] ? f.replace(CUT[pack], ' ').trim() : f; return c && c !== f ? [f, c] : [f]; });

/** want: what it should have been. Gives { ok, slip, exact, other, retry } */
export function judge(g, x, q, text, env) {
  const raw = text.normalize('NFC').trim().toLowerCase(); if (!raw) return null; if (g.study) return g.judge(x, q, text, env);
  if (g.geo) {
    const cap = q.skill === 'capital', pack = cap ? 'capital' : x.pack, good = (cap ? x.cap : [x.n]).flatMap(n => geoForms(n, pack)), t = FOLD.geo(raw), cut = CUT[pack] ? t.replace(CUT[pack], ' ').trim() : t; if (!t) return null;
    if (good.includes(t) || (cut && good.includes(cut))) return { ok: true, exact: true };
    let near = 9, len = 0; for (const w of good) for (const v of [t, cut]) { const s = v ? slips(v, w) : 9; if (s < near) { near = s; len = w.length; } }
    let best = 9, who = null; for (const o of env.all) { if (o === x || o.pack !== x.pack) continue; for (const w of (cap ? o.cap || [] : [o.n]).flatMap(n => geoForms(n, pack))) { const s = slips(t, w); if (s < best && !good.includes(w)) { best = s; who = o; } } }
    if (near <= room(len) && near < best) return { ok: true, slip: true };
    return { ok: false, other: best === 0 || best < near && best <= 1 ? who.id : null };
  }
  if (g.lang === 'ur') return urdu(x, q, raw, env);
  if (x.verb) { // one letter changes the person, so only a missing accent or a slip away from the ending is forgiven
    const fr = g.lang === 'fr', es = g.lang === 'es' || fr, t = (es ? raw : bare(raw)).replace(/[.!?¡¿]/g, '').replace(/’/g, "'").replace(fr ? /^(je |j'|tu |il |elle |on |nous |vous |ils |elles )(?=.)/ : es ? /^(yo|tú|tu|él|el|ella|usted|nosotros|nosotras|ellos|ellas|ustedes) (?=.)/ : /^(أنا|انا|هو|هي|نحن|هم) (?=.)/, '').trim(), f = fr ? FOLD.fr : es ? FOLD.es : FOLD.ar, w = q.want, clear = s => fr ? s.trim().replace(/ay(?=e)/g, 'ai').replace(/^((?:suis|es) .*é)e$/, '$1') : es ? s : bare(s); if (!f(t)) return null;   // paye and paie are both right, and so is je suis allée
    if (clear(t) === clear(w)) return { ok: true, exact: true }; const o = x.all.find(a => clear(a[2]) === clear(t)); if (o) return { ok: false, say: `That is the form for ${o[1]}, ${o[0]}.` };
    if (f(t) === f(w) || (es && w.length > 6 && slips(f(t), f(w)) === 1 && f(t).slice(-3) === f(w).slice(-3))) return { ok: true, slip: true }; return { ok: false };
  }
  const L = g.lang, f = FOLD[L], ways = o => L === 'zh' ? [o.r] : L === 'ja' ? [o.t] : [o.w], script = /[぀-ヿ一-鿿]/.test(raw), key = o => o._f ??= f(ways(o)[0].toLowerCase()), noArt = s => ART[L] ? s.replace(ART[L], '') : s;
  const whole = f(raw), t = noArt(whole), same = o => script ? raw === o.w || raw === o.r : key(o) === t || (L === 'fr' && key(o) === whole) || (L === 'ar' && !/^ال/.test(bare(o.w)) && t.startsWith('ال') && t.slice(2) === key(o) && !env.words.some(y => key(y) === t)); if (!t && !script) return null;
  const said = L === 'fr' && /^(le|la|un|une) /.exec(raw)?.[1], sx = { le: 'm', la: 'f' }[x.a] || (x.sx === 'm' || x.sx === 'f' ? x.sx : ''), wrongArt = said ? !!sx && (said === 'le' || said === 'un' ? 'm' : 'f') !== sx : L === 'es' && x.a && /^(el|la) /.test(raw) && !x.a.split('/').includes(raw.split(' ')[0]);
  if (L === 'ja' && !script && raw !== x.t) { const o = env.words.find(o => o.t === raw && f(o.t) === key(x)); if (o && plain(o.t) !== x.t) return { retry: true, length: true, other: o.id }; }   // ie and iie, koko and kōkō
  if (same(x)) { const bareRaw = ART[L] ? raw.replace(/’/g, "'").replace(ART[L], '') : raw; return { ok: true, exact: script || L === 'zh' || (!wrongArt && (bareRaw === ways(x)[0].toLowerCase() || (L === 'ar' && bare(raw) === bare(x.w)) || (L === 'ja' && raw.replace(/[ '’-]/g, '') === plain(x.t).replace(/[ ']/g, '') && !/[āīūēō]/.test(x.t)))) }; }
  const twin = env.words.filter(o => o !== x && same(o));
  const fits = twin.find(o => clash(x, o)) || (x.alt?.some(a => f(a) === t) && { w: x.alt.find(a => f(a) === t) }); if (fits) return { retry: true, other: fits.id };
  if (twin.length) return { ok: false, other: twin[0].id };
  if (script) return { ok: false };
  for (const w of [key(x)]) {
    const s = slips(t, w); if (s > room(w.length)) continue;
    if (L === 'es') { const V = /[aeiou]$/; if (t.length === w.length && s === 1 && t.at(-1) !== w.at(-1) && V.test(t) && V.test(w)) continue; if (x.pos === 'verb' && /[aei]r$/.test(w) && t.slice(-2) !== w.slice(-2)) continue; }   // perro and perra, hablar and hablas are not typing slips
    if (L === 'fr') { if (x.pos === 'adj' && (t === w + 'e' || w === t + 'e')) continue; if (x.pos === 'verb' && /(er|ir|re)$/.test(w) && t.slice(-2) !== w.slice(-2)) continue; }   // petit and petite, parler and parlez
    return { ok: true, slip: true };
  }
  return { ok: false };
}

/** Urdu: in Urdu or Latin letters. Marks over Latin letters are not needed, and a woman may write the forms a woman says. */
const HER = [[/تا(?= |$)/g, 'تی'], [/تے(?= |$)/g, 'تی'], [/تھ[اے]$/, 'تھی'], [/گ[اے]$/, 'گی'], [/tā(?= |$)|te(?= |$)/g, 'tī'], [/th(ā|e)$/, 'thī'], [/g(ā|e)$/, 'gī']], her = s => HER.reduce((a, [f, t]) => a.replace(f, t), s);
function urdu(x, q, raw, env) {
  const f = FOLD.ur, script = /[\u0600-\u06ff]/.test(raw), way = o => script ? o.w : o.t || '';
  if (x.verb) {
    const t = f(raw), k = script ? 2 : 3, no = f(raw.replace(script ? /^(میں|تم|وہ|ہم) (?=.)/ : /^(maiñ|main|mai|mein|tum|vo|voh|wo|woh|ham|hum) (?=.)/, '')); if (!t) return null; const w = script ? q.want : q.rom || x.f.find(a => a[2] === q.want)?.[3] || ''; if (!w) return { ok: false };
    if ([w, her(w), w.replace(/thīñ$/, 'thī')].some(v => f(v) === no || f(v) === t)) return { ok: true, exact: true }; const o = x.all.find(a => a[2] !== q.want && f(a[k]) === no); return o ? { ok: false, say: `That is the form for ${script ? o[1] : SAID[o[1]]}, ${o[0]}.` } : { ok: false };
  }
  const t = f(raw), key = o => (script ? o._u ??= f(o.w) : o._l ??= f(o.t || '')); if (!t) return null; const w = key(x); if (!w) return { ok: false };
  if (t === w) return { ok: true, exact: script || raw === x.t || plain(raw) === plain(x.t) };
  const twin = env.words.filter(o => o !== x && key(o) === t), fits = twin.find(o => clash(x, o)) || (script && x.alt?.some(a => f(a) === t) && { w: x.alt.find(a => f(a) === t) }); if (fits) return { retry: true, other: fits.id }; if (twin.length) return { ok: false, other: twin[0].id };
  if (slips(t, w) > room(w.length)) return { ok: false }; const end = script ? /[اےی]$/ : /[aeiou]$/; if (t.length === w.length && t.at(-1) !== w.at(-1) && end.test(t) && end.test(w)) return { ok: false }; if (x.pos === 'verb' && t.slice(-2) !== w.slice(-2)) return { ok: false };   // baṛā and baṛī, karnā and kartā are not typing slips
  return { ok: true, slip: true };
}

/** The country someone typed, or null */
export function findCountry(env, text) {
  const t = FOLD.geo(text.normalize('NFC').trim().toLowerCase()), L = env.data.packs.country; if (!t) return null; const hit = L.find(x => geoForms(x.n, 'country').includes(t)); if (hit) return hit;
  let best = 9, who = null, tie = false; for (const x of L) for (const w of geoForms(x.n, 'country')) { const s = slips(t, w); if (s > room(w.length)) continue; if (s < best) { best = s; who = x; tie = false; } else if (s === best && who !== x) tie = true; } return tie ? null : who;
}
