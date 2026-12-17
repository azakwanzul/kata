// Study games such as CFA Level 1: terms, exam style questions, number questions, and "does it go up or down". Pure logic, no screen code.
import { CALC, numbers, show } from './calc.js';
import { slips } from './type.js';
const shuffle = (a, r) => { for (let i = a.length - 1; i > 0; i--) { const j = r() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const KINDS = { term: 'Terms', q: 'Exam style questions', calc: 'Numbers', fx: 'Up or down' };
const DIR = { up: 'Goes up', down: 'Goes down', same: 'Stays the same' }, ORDER3 = ['up', 'down', 'same'];
const fold = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ'’.]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').replace(/\b(the|a|an)\b/g, ' ').replace(/ +/g, ' ').trim();
const one = s => s.split(' ').map(w => w.length > 3 ? w.replace(/ies$/, 'y').replace(/([^s])s$/, '$1') : w).join(' ');   // covenants and covenant are the same answer
const ALSO = { 'net present value': 'npv', 'internal rate of return': 'irr', 'weighted average cost of capital': 'wacc', 'effective annual rate': 'ear', 'initial public offering': 'ipo', 'special purpose acquisition company': 'spac', 'special purpose entity': 'spe', 'leveraged buyout': 'lbo', 'management buyout': 'mbo', 'capital asset pricing model': 'capm', 'security market line': 'sml', 'capital market line': 'cml', 'capital allocation line': 'cal', 'investment policy statement': 'ips', 'value at risk': 'var', 'conditional value at risk': 'cvar', 'real estate investment trust': 'reit', 'exchange-traded fund': 'etf', 'return on equity': 'roe', 'return on invested capital': 'roic', 'price-to-earnings ratio': 'pe,pe ratio', 'price-to-book ratio': 'pb,pb ratio', 'enterprise value': 'ev', 'arbitrage pricing theory': 'apt', 'central limit theorem': 'clt', 'Herfindahl-Hirschman Index': 'hhi', 'quantitative easing': 'qe', 'deferred tax liability': 'dtl', 'deferred tax asset': 'dta', 'yield to maturity': 'ytm', 'loan-to-value ratio': 'ltv', 'debt service coverage ratio': 'dscr,dscr ratio', 'credit default swap': 'cds', 'forward rate agreement': 'fra', 'repurchase agreement': 'repo', 'cash conversion cycle': 'ccc', 'coefficient of variation': 'cv', 'coefficient of determination': 'r squared,r2', 'days of sales outstanding': 'dso', 'option-adjusted spread': 'oas', 'price value of a basis point': 'pvbp', 'collateralized mortgage obligation': 'cmo', 'collateralized debt obligation': 'cdo', 'public-private partnership': 'ppp', 'strategic asset allocation': 'saa', 'tactical asset allocation': 'taa' };
const typable = x => x.n.length <= 32 && x.n.split(' ').length <= 4;
const keys = x => x._f ??= [x.n, ...(ALSO[x.n]?.split(',') || [])].map(n => one(fold(n)));

export const TYPES = [
  { id: 'term-def', skill: 'term', min: 0 }, { id: 'def-term', skill: 'term', min: 0 }, { id: 'term-type', skill: 'term', min: 1, w: 1.5, typed: 1 },
  { id: 'q', skill: 'q', min: 0 }, { id: 'fx', skill: 'fx', min: 0 }, { id: 'calc-pick', skill: 'calc', min: 0 }, { id: 'calc-type', skill: 'calc', min: 1, w: 1.5, typed: 1 }];

export function readPack(p) {
  const units = new Map(), calc = new Map(CALC.map(c => [`${c.u}:${c.id}`, c]));
  for (const t of p.topics) for (const u of t.units) { u.topic = t; u.items = []; units.set(u.id, u); }
  p.items.forEach((x, i) => { x._i = i; units.get(x.u).items.push(x); if (x.ty === 'calc') x.make = calc.get(`${x.u}:${x.c}`); });
  for (const u of units.values()) { u.terms = u.items.filter(x => x.ty === 'term'); u.mix = blend(u.items); }
  return { topics: p.topics, units, items: p.items, all: p.items };
}
/** inside a unit: two terms, then something that uses them */
function blend(l) { const t = l.filter(x => x.ty === 'term'), o = ['q', 'calc', 'fx'].map(k => l.filter(x => x.ty === k)), rest = []; while (o.some(a => a.length)) for (const a of o) if (a.length) rest.push(a.shift()); const out = [], each = Math.max(1, Math.round(t.length / Math.max(1, rest.length))); while (t.length || rest.length) { out.push(...t.splice(0, each)); if (rest.length) out.push(rest.shift()); } return out; }
/** the learning order: one unit at a time, with the topics taking turns by their exam weight */
export function order(data, s) {
  const kinds = new Set(s.kinds?.length ? s.kinds : Object.keys(KINDS)), keep = l => l.filter(x => kinds.has(x.ty)), on = data.topics.filter(t => !s.focus || t.id === s.focus), seq = [];
  for (const t of on) t.units.forEach((u, i) => seq.push([(i + .5) / t.units.length, u]));
  return seq.sort((a, b) => a[0] - b[0]).flatMap(([, u]) => keep(u.mix));
}

export function studyGame() {
  const skills = x => [x.ty];
  return {
    study: true, types: TYPES, skills, all: skills, order, readPack, judge,
    can(t, x, env) { const ty = TYPES.find(y => y.id === t); if (ty.skill !== x.ty || (ty.typed && env.settings.typing === 'off')) return false; return t !== 'term-type' || typable(x); },
    make(t, x, env) {
      const base = { skill: x.ty, hints: false, opts: [], a: -1 }, text = (id, text) => ({ kind: 'text', id, text }), put = (good, bad) => { const o = shuffle([good, ...bad], env.rng); return { opts: o, a: o.indexOf(good) }; };
      if (x.ty === 'term') {
        if (t === 'term-type') return { ...base, ask: 'Type the term', typed: 1, want: x.n, prompt: { kind: 'study', text: x.g }, note: `${x.n.split(/[ -]/).length === 1 ? '1 word' : x.n.split(/[ -]/).length + ' words'}, starts with ${x.n[0]}` };
        const bad = shuffle(env.data.units.get(x.u).terms.filter(y => y !== x), env.rng).slice(0, 2), name = t === 'def-term';
        return { ...base, ask: name ? 'Which term is this?' : 'What does it mean?', prompt: { kind: 'study', text: name ? x.g : x.n, big: !name }, ...put(text(x.id, name ? x.n : x.g), bad.map(y => text(y.id, name ? y.n : y.g))) };
      }
      if (x.ty === 'q') return { ...base, ask: 'Pick the best answer', prompt: { kind: 'study', text: x.n, pic: x.pic }, ...put(text(x.id, x.a), x.b.map((b, i) => text('x' + i, b))) };
      if (x.ty === 'fx') { const [what, d] = x.v[(env.S.cards[x.id + '|fx']?.seen || 0) % x.v.length]; return { ...base, ask: 'What happens?', what, prompt: { kind: 'study', text: x.n, sub: what }, opts: ORDER3.map(k => text(k === d ? x.id : 'x' + ORDER3.indexOf(k), DIR[k])), a: ORDER3.indexOf(d) }; }
      const n = numbers(x.make, env.rng), q = { ...base, ask: t === 'calc-type' ? 'Work it out and type the answer' : 'Work it out', prompt: { kind: 'study', text: n.q }, num: n.want, unit: n.u, want: n.text, work: n.w };
      return t === 'calc-type' ? { ...q, typed: 1, number: 1, note: `${{ '%': 'In percent', $: 'In dollars', million: 'In millions', thousand: 'In thousands', days: 'In days' }[n.u[0]] || 'A number'}, ${n.u[1] ? n.u[1] + (n.u[1] === 1 ? ' decimal' : ' decimals') : 'no decimals'}` } : { ...q, opts: n.opts.map((s, i) => text(i === n.a ? x.id : 'x' + i, s)), a: n.a };
    }
  };
}

/** Checks a typed term or number. { ok, exact, slip, other, say } or { retry, msg } */
export function judge(x, q, text, env) {
  if (!text.trim()) return null;
  if (q.number) {
    const s = text.replace(/[,\s$]/g, '').replace(/[−–]/g, '-').replace(/%|x|times|million|thousand|days|m$/gi, ''), v = s === '' ? NaN : Number(s); if (!isFinite(v)) return { retry: true, msg: 'Type a number only, like 12.5.' };
    const room = Math.max(.6 * 10 ** -q.unit[1], Math.abs(q.num) * .004), near = n => Math.abs(n - q.num) <= room;
    if (near(v)) return { ok: true, exact: true }; if (q.unit[0] === '%' && near(v * 100)) return { retry: true, msg: 'The answer is in percent, so 0.05 is typed as 5.' }; if (near(-v)) return { ok: false, say: 'The size is right, but the sign is not.' }; return { ok: false };
  }
  const t = one(fold(text)), good = keys(x); if (!t) return null; if (good.includes(t)) return { ok: true, exact: true };
  const other = env.data.items.find(y => y.ty === 'term' && y !== x && keys(y).includes(t)); if (other) return { ok: false, other: other.id };
  const joined = t.replace(/ /g, ''); if (good.some(g => { const h = g.replace(/ /g, ''), n = h.length; return h === joined || slips(joined, h) <= (n >= 12 ? 2 : n >= 6 ? 1 : 0); })) return { ok: true, slip: true };
  return { ok: false };
}

// ---- practice exam
/** How many questions each topic gets, from the middle of its exam weight */
export function share(topics, n) { const mid = topics.map(t => (t.w[0] + t.w[1]) / 2), sum = mid.reduce((a, b) => a + b, 0), raw = mid.map(m => m / sum * n), got = raw.map(Math.floor); let left = n - got.reduce((a, b) => a + b, 0); raw.map((r, i) => [r - got[i], i]).sort((a, b) => b[0] - a[0]).slice(0, left).forEach(([, i]) => got[i]++); return got; }
const MIX = { q: 1, calc: .62, fx: .45, term: .07 };   // how often each kind comes up, compared with exam style questions
export function examRound(g, env, n, topicId) {
  const topics = env.data.topics.filter(t => !topicId || t.id === topicId), many = share(topics, n), rng = env.rng, out = [];
  topics.forEach((t, i) => {
    const pool = t.units.flatMap(u => u.items).filter(x => g.types.some(y => y.skill === x.ty && !y.typed && !env.hide.has(`${x.id}|${x.ty}~${y.id}`))), used = {};
    for (let k = 0; k < many[i] && pool.length; k++) { let best = -1, at = 0; pool.forEach((x, j) => { const s = rng() ** (1 / MIX[x.ty]) / (1 + (used[x.u] || 0)); if (s > best) { best = s; at = j; } }); const [x] = pool.splice(at, 1); used[x.u] = (used[x.u] || 0) + 1; const ty = { q: 'q', fx: 'fx', calc: 'calc-pick', term: rng() < .5 ? 'term-def' : 'def-term' }[x.ty], q = g.make(ty, x, env); q.type = ty; out.push({ item: x, q, topic: t.id, pick: -1, flag: false }); }
  });
  return out;
}
export const typeName = x => ({ term: 'term', q: 'question', calc: 'numbers', fx: 'up or down' })[x.ty];

// ---- small line drawings: option profit at expiry and yield curves
const LINES = { 'long-call': [[0, 92], [100, 92], [190, 12]], 'short-call': [[0, 28], [100, 28], [190, 108]], 'long-put': [[10, 12], [100, 92], [200, 92]], 'short-put': [[10, 108], [100, 28], [200, 28]], 'covered-call': [[10, 108], [100, 28], [200, 28]], 'protective-put': [[0, 92], [100, 92], [190, 12]], upward: [[0, 95], [40, 68], [90, 46], [140, 34], [200, 27]], inverted: [[0, 27], [40, 48], [90, 68], [140, 80], [200, 87]] };
export function drawing(id) {
  const l = LINES[id], curve = id === 'upward' || id === 'inverted', name = curve ? 'Yield curve' : 'Profit at expiry', d = curve ? `M${l[0].map((v, i) => v + (i ? 0 : 30))}` + l.slice(1).map((p, i) => { const a = l[i]; return ` C${a[0] + 30 + 14},${a[1] + (p[1] - a[1]) * .55} ${p[0] + 30 - 18},${p[1]} ${p[0] + 30},${p[1]}`; }).join('') : 'M' + l.map(p => `${p[0] + 30},${p[1]}`).join(' L');
  return `<svg class="draw" viewBox="0 0 250 150" role="img" aria-label="${name}${curve ? `, ${id === 'upward' ? 'rising' : 'falling'} with maturity` : ''}"><path class="ax" d="M30 6V118M30 ${curve ? 118 : 60}H236"/>${curve ? '' : '<path class="dash" d="M130 14V108"/><text x="130" y="124" text-anchor="middle">exercise price</text><text x="26" y="64" text-anchor="end">0</text>'}<path class="ln" d="${d}"/><text x="236" y="${curve ? 136 : 144}" text-anchor="end">${curve ? 'maturity' : 'stock price'}</text><text x="36" y="13">${curve ? 'yield' : 'profit'}</text></svg>`;
}
