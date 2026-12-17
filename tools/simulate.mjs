// Plays the real engine for 30 days with three made-up learners. node tools/simulate.mjs [game...]
import fs from 'fs'; import { GAMES, ORDER, loadPack, makeEnv } from '../games/index.js';
import { freshState, plan, finishRound, summary, stability } from '../js/memory.js'; import { buildRound, current, answer, ROUND } from '../js/engine.js';
const get = async p => JSON.parse(fs.readFileSync(new URL('../' + p, import.meta.url)));
const rngOf = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
// a learner: memory of each skill fades with time, each look makes it last longer
const WHO = { good: { base: 4.5, grow: 2.4, know: .25, slip: .03, rounds: 3 }, average: { base: 2.2, grow: 1.9, know: .08, slip: .06, rounds: 2 }, poor: { base: 1, grow: 1.5, know: .02, slip: .12, rounds: 2 } };
export function play(g, data, who, days, { seed = 7, gap = null, S = freshState(), from = 20000, push, log } = {}) {
  const W = WHO[who], rng = rngOf(seed), mind = {}, out = []; let bad = 0, dupes = 0; if (push !== undefined) S.settings.push = push;
  for (let i = 0; i < days; i++) {
    const d = from + i; if (gap && i >= gap[0] && i < gap[1]) { out.push({ i, skip: 1 }); continue; }
    const env = makeEnv(g, data, S, { rng }), p0 = plan(S, d, g), row = { i, due: p0.due.length, wait: p0.waiting, rev: 0, neu: 0, q: 0, ok: 0, misses: 0, fq: 0, fok: 0 }; S.meta.started ||= d;
    for (let r = 0; r < W.rounds; r++) {
      const R = buildRound(g, S, env, d); let last; if (!R.q.length) break;
      while (R.pos < R.q.length) {
        const q = current(R, g, S, env, d), s = R.q[R.pos]; if (last === s.key) dupes++; last = s.key;
        globalThis.TY ??= {}; const ty = TY[g.id] ??= [0, 0]; ty[1]++; if (q.typed) ty[0]++; if (q.a >= 0) { const o = q.opts; if (o.length !== (g.study ? 3 : 4) || new Set(o.map(x => x.id)).size !== o.length || !o[q.a]) { bad++; if (bad < 4) console.log('BAD', g.id, q.type, s.key, o.length); } }
        const m = mind[s.key] ??= { s: 0, at: d, hard: .6 + rng() * .9, known: rng() < W.know * 3 * Math.exp(-(s.item._i || 0) / (env.items.length * .12)) }, p = m.known ? .95 : m.s ? Math.exp(-(d - m.at) / (m.s * 5)) * (1 - W.slip) : 0, pt = q.a < 0 ? p ** 2.2 : p, chance = pt + (1 - pt) * (q.a < 0 ? .03 : 1 / q.opts.length + .02), ok = rng() < chance;
        const wrong = ok ? null : q.a >= 0 ? q.opts.filter((_, j) => j !== q.a)[rng() * (q.opts.length - 1) | 0].id : null;
        const res = answer(R, g, S, env, d, { correct: ok, ms: (2200 + rng() * 2600) * (p > .8 ? .8 : 1.5), confused: wrong });
        if (m.at !== d || !m.s) m.s = m.s ? (ok ? m.s * (1 + (W.grow - 1) / m.hard) : Math.max(W.base * .6, m.s * .5)) : W.base / m.hard; m.at = d; row.q++; if (s.kind !== 'again') { row.fq++; if (ok) row.fok++; } if (ok) row.ok++; else row.misses++; log?.(s.kind, q.type, ok);
      }
      if (R.q.length > ROUND + 4) bad++; finishRound(S, d, R.points);
    }
    const T = S.meta.days[d] || {}; row.rev = T.rev || 0; row.neu = T.neu || 0; row.elo = S.meta.elo?.v; out.push(row);
  }
  const end = from + days + 6, keeps = Object.values(mind).filter(m => !m.known && m.s).reduce((a, m) => a + Math.exp(-(end - m.at) / (m.s * 5)), 0); return { S, out, bad, dupes, keeps };
}
if (process.argv[1].endsWith('simulate.mjs')) {
  const only = process.argv.slice(2), run = only.length ? only : ORDER, rep = [], say = s => { console.log(s); rep.push(s); };
  say('game       learner  | items  learned  still known a week later | questions a day: first week, last week | right, first tries by week | most reviews in a day | most waiting, at end | looks per word in week 2-4: often missed, rarely missed');
  for (const id of run) {
    const g = GAMES[id], data = await loadPack(g, get);
    for (const push of [false, true]) for (const who of ['good', 'average', 'poor']) {
      const { S, out, bad, dupes, keeps } = play(g, data, who, 30, { push }), a = (f, x) => x.reduce((s, r) => s + f(r), 0) / x.length, cards = Object.values(S.cards), sum = summary(S, 20030, g);
      const seen = cards.filter(c => c.since < 20016).map(c => ({ rate: c.miss / c.seen, per: c.seen })), hi = seen.filter(c => c.rate >= .3), lo = seen.filter(c => c.rate <= .1), m = x => x.length ? (x.reduce((s, c) => s + c.per, 0) / x.length).toFixed(1) + ` (${x.length})` : '-';
      say(`${id.padEnd(10)} ${(who + (push ? ' 50%' : ' old')).padEnd(12)} | ${String(sum.learned + sum.growing).padStart(5)}  ${String(sum.learned).padStart(6)}  ${keeps.toFixed(0).padStart(5)} | ${a(r => r.q, out.slice(0, 7)).toFixed(0).padStart(4)}, ${a(r => r.q, out.slice(-7)).toFixed(0)}`.padEnd(75) + `| ${(100 * out.reduce((s, r) => s + r.ok, 0) / out.reduce((s, r) => s + r.q, 0)).toFixed(0)}% (${[0, 7, 14, 21].map(i => (100 * a(r => r.fok, out.slice(i, i + 7)) / a(r => r.fq, out.slice(i, i + 7))).toFixed(0)).join(' ')}) | ${Math.max(...out.map(r => r.rev))} | ${Math.max(...out.map(r => r.wait))}, ${out.at(-1).wait} | ${m(hi)}, ${m(lo)}${bad ? '  BAD ' + bad : ''}${dupes ? '  same twice in a row ' + dupes : ''}`);
    }
    const b = play(g, data, 'average', 40, { gap: [15, 29] }).out; say(`   two weeks away, then: ${b.slice(29, 37).map(r => `${r.due}+${r.wait} waiting`).join(', ')}`);
  }
  // games never touch each other
  const st = {}, datas = {}; for (const id of ORDER) { st[id] = freshState(); datas[id] = await loadPack(GAMES[id], get); } const alone = JSON.stringify(play(GAMES.arabic, datas.arabic, 'poor', 10, { S: freshState() }).S), before = {};
  for (const id of ORDER) before[id] = JSON.stringify(st[id]); play(GAMES.spanish, datas.spanish, 'good', 30, { S: st.spanish }); for (const id of ORDER) if (id !== 'spanish' && before[id] !== JSON.stringify(st[id])) say('LEAK ' + id);
  const after = JSON.stringify(play(GAMES.arabic, datas.arabic, 'poor', 10, { S: st.arabic }).S); say(`games kept apart: ${alone === after && !['mandarin', 'japanese', 'geography'].some(id => before[id] !== JSON.stringify(st[id])) ? 'yes (Arabic played after 30 days of Spanish is identical to Arabic played alone)' : 'NO'}`);
  fs.writeFileSync(new URL('./report/simulation.txt', import.meta.url), rep.join('\n'));
}

if (globalThis.TY) console.log('typed answers, share of all questions in 30 days: ' + Object.entries(TY).map(([k, v]) => `${k} ${(v[0] / v[1] * 100).toFixed(0)}%`).join(', '));
