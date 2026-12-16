import { GAMES, ORDER, PACKS, loadPack, makeEnv } from '../games/index.js';
import { dayOf, freshState, plan, finishRound, summary, level, stability, keyOf, isLearned, today, trickiest, pointLevel, streakNow } from './memory.js';
import { practice, buildRound, current, answer, split } from './engine.js';
import { bare } from './lang.js';
import * as store from './store.js';
import { soundsLike } from './sound.js';
import { merge, syncAll, talk, SHEET } from './sync.js';
import { lanes, nextItem, learn, finishTest } from './place.js';
import { mapView, around } from './map.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)], main = $('#main'), top = $('#top');
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const I = { home: '<path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>', globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3.500 6 3.500 9s-.5 6-3.500 9c-3-3-3.500-6-3.500-9s.5-6 3.500-9z"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', ok: '<path d="M5 13l4.500 4.500L19 7"/>', gear: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.01"/>' };
const icon = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`, mark = g => g.geo ? icon('globe') : `<span class="${g.lang}" lang="${g.tag}">${g.mark}</span>`;
const json = async p => { const r = await fetch(p); if (!r.ok) throw new Error('Could not load ' + p); return r.json(); };
const toast = (t, ms = 3200) => { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), ms); };
const plural = (n, w) => `${n.toLocaleString('en')} ${n === 1 ? w.replace(/s$/, '') : w}`;

// ---- one open game at a time
let G, S, E, gate = Promise.resolve(); const locked = f => gate = gate.then(f, f), packs = {}; const D = () => dayOf();
async function open(id) {
  const g = GAMES[id]; document.body.dataset.game = id; document.documentElement.dataset.game = id;
  packs[id] ??= loadPack(g, json).catch(e => { delete packs[id]; throw e; }); const data = await packs[id];
  await locked(async () => { S = await store.load(id); G = g; refreshEnv(data); }); store.app.set('last', id);
  if (g.font) document.fonts?.load(`20px "Kata ${{ mandarin: 'SC', japanese: 'JP', arabic: 'AR' }[g.font]}"`, { mandarin: '字', japanese: 'あ', arabic: 'ع' }[g.font]);
  offline(g, data);
}
function refreshEnv(data = E.data) { E = makeEnv(G, data, S); }
const save = () => { dirty = true; return store.save(G.id, S); };

// ---- keeping phone and computer in step, through a Google Sheet. Off until an address is added.
let dirty = true, syncing = null, again = false, syncAt = 0, syncBad = '', token = ''; const bad = { offline: 'You are offline. It will sync when you are back.', 'no answer': 'The sheet did not answer. It will try again.', busy: 'The sheet is busy. It will try again.', 'not kata': 'The sheet did not answer. It will try again.', wrong: 'That is not the code.', wait: 'Too many wrong codes. Try again in an hour.', 'no code': 'No code is set yet. Type one in the Code tab of the Kata sync sheet, in cell B1.', invalid: 'The sheet refused the data.' };
function sync() { // one at a time
  if (syncing) { again = true; return syncing; }
  return syncing = (async () => {
    if (!SHEET || !token) return; let moved = [];
    do { again = false; dirty = false; syncNote();
      try { moved.push(...await syncAll(ORDER, { ask: b => talk({ ...b, token }), kv: store.app, get: id => G?.id === id && S ? S : store.load(id),
        put: (id, was, now) => locked(async () => { if (G?.id === id && S) { const n = merge(was, JSON.parse(JSON.stringify(S)), now); S.cards = n.cards; S.meta = n.meta; S.settings = n.settings; await store.save(id, S); } else await store.save(id, merge(was, JSON.parse(JSON.stringify(await store.load(id))), now)); }) })); syncAt = Date.now(); syncBad = ''; store.app.set('sync-at', syncAt); }
      catch (e) { dirty = true; if (e.message === 'locked') { await setToken(''); setTimeout(route); return; } syncBad = bad[e.message] || 'Something in the sheet could not be read.'; again = false; if (!bad[e.message]) console.error(e); }
    } while (again);
    if (moved.length && state === 'idle') { const [id, page = ''] = location.hash.replace(/^#\/?/, '').split('/'); if (!id && $('.cards')) home(); else if (moved.includes(id) && G?.id === id) { refreshEnv(); if (!page && $('.hero')) hub(); } }
    if (moved.includes(G?.id) && state !== 'idle') stale = true;
  })().finally(() => { syncing = null; syncNote(); });
}
let stale = false; const ago = t => { const m = Math.round((Date.now() - t) / 6e4); return m < 1 ? 'just now' : m < 60 ? plural(m, 'minutes') + ' ago' : m < 1440 ? plural(Math.round(m / 60), 'hours') + ' ago' : plural(Math.round(m / 1440), 'days') + ' ago'; };
const syncText = () => syncing ? 'Syncing…' : syncBad || (syncAt ? 'Synced ' + ago(syncAt) : 'Not synced yet');
function syncNote() { $$('[data-sync]').forEach(e => e.textContent = syncText()); }
function syncPage() {
  document.body.removeAttribute('data-game'); document.documentElement.removeAttribute('data-game'); bar('');
  if (!SHEET) { location.hash = '#/'; return; }
  main.innerHTML = `<h1>Sync</h1><section class="hero" style="margin-top:14px"><b role="status" data-sync>${esc(syncText())}</b><p class="quiet small" style="margin:6px 0 0">It syncs by itself while you play and when you open or leave Kata. If you play on both phone and computer, both count.</p><div class="row"><button class="btn go" type="button" id="now">Sync now</button><button class="btn" type="button" id="lock">Lock this device</button></div></section><p class="quiet small">To change your code, edit cell B1 in the Code tab of your Kata sync sheet. Every device then asks for the new one.</p>`;
  $('#now').onclick = () => sync(); $('#lock').onclick = async () => { if (syncing) await syncing; await setToken(''); route(); };
}
const setToken = t => { token = t; return store.app.set('token', t); };
function lockPage() {
  document.body.removeAttribute('data-game'); document.documentElement.removeAttribute('data-game'); top.innerHTML = ''; document.title = 'Kata';
  main.innerHTML = `<form id="gate" style="max-width:340px;margin:18vh auto 0"><h1>Kata</h1><p style="margin-top:12px"><label for="code">Type your code to open it.</label></p><input class="search" id="code" type="password" autocomplete="current-password" autocapitalize="off" spellcheck="false" required><p class="small" id="msg" role="status"></p><button class="btn go wide" id="on">Open</button></form>`;
  const on = $('#on'), msg = $('#msg'), code = $('#code'); code.focus();
  $('#gate').onsubmit = async e => {
    e.preventDefault(); on.disabled = true; msg.textContent = 'Checking…';
    try { await setToken((await talk({ op: 'unlock', code: code.value })).token); } catch (e) { on.disabled = false; msg.textContent = e.message === 'offline' ? 'You are offline. Opening a new device needs internet once.' : e.message === 'no answer' ? 'No answer. Please try again.' : bad[e.message] || 'That did not work. Please try again.'; code.select(); return; }
    syncBad = ''; msg.textContent = 'Getting your progress…'; await sync(); route();
  };
}
function offline(g, data) { // quietly keep this game's pictures for use without internet
  if (!navigator.serviceWorker || offline[g.id]) return; offline[g.id] = 1;
  const files = g.geo ? ['countries', 'places', 'world', 'my', 'us', 'shapes', 'names'] : ['words', 'sent', 'grammar', ...(g.starter ? ['starter'] : [])], u = [...files.map(f => `data/${g.id}/${f}.json`), ...(g.font ? [`fonts/${g.font}.woff2`] : []), ...(g.geo ? [...data.packs.country.map(c => flag(c.id)), ...data.packs.landmark.map(l => `img/place/${l.img}`)] : new Set(data.words.filter(w => w.pic).map(w => `img/pic/${w.pic}.svg`)))];
  navigator.serviceWorker.ready.then(r => setTimeout(() => r.active?.postMessage({ keep: u }), 3000));
}

// ---- drawing words
const flag = id => `img/flag/${id.toLowerCase()}.svg`, picture = (p, alt = '') => `<img class="pic" src="img/pic/${p}.svg" alt="${esc(alt)}" width="132" height="132">`;
const cardOf = (id, skill = 'meaning') => S.cards[keyOf(id, skill)];
function wants(setting, item, force) { if (force) return setting !== 'off' || force === 2; if (setting === 'always' || setting === 'first') return true; if (setting === 'off') return false; return level(cardOf(item.id)) < 3; }
const latin = () => (G.lang === 'ja' && E.settings.romaji === 'first') || (G.lang === 'zh' && E.settings.pinyin === 'first'); // romaji or pinyin big, the script small
/** o.hide = reading is what is being asked, o.force = show every hint, o.plain = no article */
const snd = py => G.lang === 'zh' && E.settings.sounds !== false ? soundsLike(py) : '', sndLine = (py, c = 'h snd') => { const t = snd(py); return t ? `<span class="${c}" title="Sounds like">${esc(t)}</span>` : ''; };
function word(x, o = {}) {
  const s = E.settings, L = G.lang; if (!L) return esc(x.n); let t = esc(x.w), h = '';
  if (x.letter) return `<span class="w"><span class="t ${L}" lang="${G.tag}">${t}</span>${o.force ? `<span class="h rom">${esc(x.t)}</span>` : ''}</span>`;
  if (L === 'es') return `<span class="w"><span class="t es" lang="es">${x.a && !o.plain ? x.a + ' ' : ''}${t}</span></span>`;
  if (latin() && !o.hide && (x.r || x.t)) { const r = L === 'zh' ? x.r : x.t; return `<span class="w"><span class="t rom">${esc(r)}</span><span class="h ${L} scr" lang="${G.tag}">${t}</span>${L === 'zh' ? sndLine(r) : ''}</span>`; }
  if (L === 'zh') h = !o.hide && x.r && wants(s.pinyin, x, o.force) ? x.r : '';
  if (L === 'ja') { if (!o.hide && x.r && wants(s.furigana, x, o.force)) t = `<ruby>${t}<rt>${esc(x.r)}</rt></ruby>`; h = !o.hide && wants(s.romaji, x, o.force) ? x.t : ''; }
  if (L === 'ar') { if (o.hide || !wants(s.harakat, x, o.force)) t = esc(bare(x.w)); h = !o.hide && wants(s.translit, x, o.force) ? x.t : ''; }
  return `<span class="w"><span class="t ${L}" lang="${G.tag}"${L === 'ar' ? ' dir="rtl"' : ''}>${t}</span>${h ? `<span class="h rom">${esc(h)}</span>${sndLine(h)}` : ''}</span>`;
}
const hidden = x => G.lang && !x.letter && G.lang !== 'es' && ((G.lang === 'zh' && x.r && !wants(E.settings.pinyin, x)) || (G.lang === 'ja' && (!wants(E.settings.romaji, x) || (x.r && !wants(E.settings.furigana, x)))) || (G.lang === 'ar' && (!wants(E.settings.harakat, x) || !wants(E.settings.translit, x))));
function sentence(s, { gap = false, x, force } = {}) {
  const L = G.lang, st = E.settings; if (L === 'es' || L === 'ar') return `<div class="sent run ${L}" lang="${G.tag}" dir="${L === 'ar' ? 'rtl' : 'ltr'}">${s.t.map((t, i) => i === s.b ? (gap ? '<span class="gap" role="img" aria-label="blank"></span>' : `<mark>${esc(t[0])}</mark>`) : esc(t[0])).join('')}</div>`;
  const py = force || st.pinyin !== 'off', ro = force || st.romaji !== 'off', fu = force || st.furigana !== 'off';
  if (latin()) return `<div class="sent lat">${s.t.map((t, i) => { const r = t.at(-1), hit = i === s.b; if (hit && gap) return '<span class="tok"><span class="gap" role="img" aria-label="blank"></span><small>&nbsp;</small></span>'; return `<span class="tok${hit ? ' hit' : ''}"><span class="rom">${esc(t.length > 1 && r ? r : t[0])}</span><small class="${L}" lang="${G.tag}">${t.length > 1 && r ? esc(t[0]) : '&nbsp;'}</small></span>`; }).join('')}</div>${L === 'zh' && E.settings.sounds !== false ? `<div class="snd line" title="Sounds like">${s.t.map((t, i) => i === s.b && gap ? '___' : t[1] ? soundsLike(t[1]) : '').filter(Boolean).map(esc).join(' ')}</div>` : ''}`;
  return `<div class="sent ${L}" lang="${G.tag}">${s.t.map((t, i) => { if (i === s.b && gap) return '<span class="tok"><span class="gap" role="img" aria-label="blank"></span><small>&nbsp;</small></span>'; const kana = L === 'ja' && t[1] && fu, sub = L === 'zh' ? (py ? t[1] : '') : (ro ? t[2] : ''); return `<span class="tok${i === s.b ? ' hit' : ''}"><span>${kana ? `<ruby>${esc(t[0])}<rt>${esc(t[1])}</rt></ruby>` : esc(t[0])}</span><small class="rom">${esc(sub || '') || '&nbsp;'}</small></span>`; }).join('')}</div>${L === 'zh' && py && E.settings.sounds !== false ? `<div class="snd line" title="Sounds like">${s.t.map((t, i) => i === s.b && gap ? '___' : t[1] ? soundsLike(t[1]) : '').filter(Boolean).map(esc).join(' ')}</div>` : ''}`;
}
const shape = (id, cls = 'shape') => `<svg class="${cls}" viewBox="0 0 600 600" aria-hidden="true"><path d="${E.data.shapes[id].d}"/></svg>`;

// ---- top bar with the five games
function bar(now) { top.innerHTML = `<nav class="bar" aria-label="Games"><a class="tab" href="#/" aria-label="Home"${now === 'home' ? ' aria-current="page"' : ''}>${icon('home')}</a><span class="sp"></span>${ORDER.map(id => `<a class="tab" data-game="${id}" href="#/${id}" aria-label="${GAMES[id].name}" title="${GAMES[id].name}"${now === id ? ' aria-current="page"' : ''}>${mark(GAMES[id])}</a>`).join('')}</nav>`; }
const tabs = (g, at) => `<nav class="sub" aria-label="${g.name}">${[['', 'Play'], ...(g.geo ? [['atlas', 'Atlas']] : [['grammar', 'Grammar'], ['search', 'Dictionary']]), ['progress', 'Progress'], ['settings', 'Settings']].map(([p, n]) => `<a href="#/${g.id}${p && '/' + p}"${p === at ? ' aria-current="page"' : ''}>${n}</a>`).join('')}</nav>`;

async function home() {
  document.body.removeAttribute('data-game'); document.documentElement.removeAttribute('data-game'); bar('home'); const st = await Promise.all(ORDER.map(id => store.load(id)));
  main.innerHTML = `<h1>Pick a game</h1><div class="cards">${ORDER.map((id, i) => { const g = GAMES[id], m = summary(st[i], D(), g); return `<a class="gcard" data-game="${id}" href="#/${id}"><span class="mark">${mark(g)}</span><span><b>${g.name}</b><span class="st">${m.started ? `${m.streak ? plural(m.streak, 'days') + ' in a row, ' : ''}${m.learned} learned` : 'Not started yet'}</span></span><span class="pill num">${!m.started ? 'Start' : m.due ? m.due + ' due' : 'Play'}</span></a>`; }).join('')}</div>${SHEET ? `<p class="center small" style="margin-top:26px"><a href="#/sync"><span data-sync>${esc(syncText())}</span></a></p>` : ''}<p class="center small"><a href="#/about">About and credits</a></p>`;
}

function hub() {
  const m = summary(S, D(), G), T = S.meta.days[D()] || {};
  const line = !m.started ? (G.geo ? 'Flags, maps, shapes and capitals, starting with places you probably know.' : 'Short rounds of 15 questions, starting with the most useful words.') : m.due ? `${plural(m.due, G.unit === 'places' ? 'questions' : G.unit)} ready to review${m.fresh ? `, and ${m.fresh} new` : ''}.` : m.fresh ? `${plural(m.fresh, 'new ' + G.unit)} today.` : 'You are done for today. Extra rounds are light practice.';
  const st = G.id !== 'arabic' && G.starter?.length && !E.settings.starter.length && !S.meta.starterSeen;
  main.innerHTML = `${tabs(G, '')}<section class="hero"><h1>${G.name}</h1><p class="quiet" style="margin-top:8px">${line}</p><a class="btn go wide" href="#/${G.id}/play">${m.started ? 'Play a round' : 'Start'}</a>${m.started && !m.due && !m.fresh ? '<button class="btn wide" id="more" type="button">Add 5 new ones today</button>' : ''}</section>
  ${!S.meta.place ? `<section class="hero" style="margin-top:12px"><b>Too easy?</b><p class="quiet small" style="margin:4px 0 0">Take a short level test. ${G.name} then skips what you know and starts where it gets hard.</p><div class="row"><a class="btn" href="#/${G.id}/test">Find my level</a></div></section>` : ''}
  ${st ? `<section class="hero" style="margin-top:12px"><b>New to the script?</b><p class="quiet small" style="margin:4px 0 0">${G.id === 'arabic' ? 'The alphabet pack mixes a few letters into your rounds.' : 'The kana packs mix a few letters into your rounds. You do not need them, every word shows romaji.'}</p><div class="row">${G.starter.map(k => `<button class="btn" type="button" data-st="${k}">${k === 'letters' ? 'Add the alphabet' : 'Add ' + k}</button>`).join('')}<button class="btn" type="button" data-st="">Skip</button></div></section>` : ''}
  ${m.started ? `<div class="stats num"><div><b>${m.streak}</b><span>day streak</span></div><div><b>${m.learned}</b><span>learned</span></div><div><b>${m.level}</b><span>level</span></div><div><b>${m.points.toLocaleString('en')}</b><span>points</span></div></div>` : ''}`;
  $('#more')?.addEventListener('click', () => { today(S, D()).plus = 5; save(); go('play'); });
  $$('[data-st]').forEach(b => b.onclick = () => { const k = b.dataset.st; if (k) S.settings.starter = [...new Set([...(S.settings.starter || []), k])]; S.meta.starterSeen = 1; save(); refreshEnv(); hub(); if (k) toast('Added to your rounds. You can change this in Settings.'); });
}
const go = p => { location.hash = `#/${G.id}${p ? '/' + p : ''}`; };

// ---- playing
let R = null, drill = null, t0 = 0, state = 'idle', timer = 0, sel = null, mv = null;
async function play() {
  const d = D(); S.meta.started ||= d; const topics = drill; drill = null; R = topics ? practice(G, topics) : buildRound(G, S, E, d); R.topics = topics; if (!R.q.length) { main.innerHTML = '<p class="center">Nothing to play with these settings. Switch something on in Settings.</p>'; return; }
  top.innerHTML = `<div class="bar"><a class="tab" href="#/${G.id}" aria-label="Leave this round">${icon('x')}</a><div class="prog" role="progressbar" aria-label="Round progress" aria-valuemin="0" aria-valuemax="100"><i style="width:0"></i></div><span class="combo num" aria-live="off"></span></div>`; show();
}
function progress() { const p = Math.round(R.pos / R.q.length * 100); $('.prog i').style.width = p + '%'; $('.prog').setAttribute('aria-valuenow', p); $('.combo').textContent = R.combo > 1 ? R.combo + ' in a row' : ''; }
function opt(o, i) {
  const key = `<span class="k num">${i + 1}</span>`; let h, c = '', l = '';
  switch (o.kind) { case 'word': case 'letter': h = word(o.item, { hide: o.hide, plain: o.plain }); break; case 'pic': h = picture(o.pic, o.label); c = 'vis'; l = `Picture ${i + 1}`; h = h.replace(/alt="[^"]*"/, 'alt=""'); break; case 'flag': h = `<img class="flag" src="${flag(o.id)}" alt="">`; c = 'vis'; l = `Flag ${i + 1}`; break; case 'shape': h = shape(o.id); c = 'vis'; l = `Shape ${i + 1}`; break; case 'photo': h = `<img class="photo" src="img/place/${o.item.img}" alt="">`; c = 'vis'; l = `Photo ${i + 1}`; break; case 'reading': h = `<span class="w"><span class="t ${G.lang === 'zh' ? 'rom' : G.lang}" lang="${G.tag}">${esc(o.text)}</span>${o.rom ? `<span class="h rom">${esc(o.rom)}</span>` : ''}</span>`; break; case 'foreign': h = `<span class="w"><span class="t ${o.lang}" lang="${o.lang}" dir="auto">${esc(o.text)}</span>${o.rom ? `<span class="h rom">${esc(o.rom)}</span>` : ''}</span>`; break; case 'gform': { const [a, r] = [o.f[0], o.f.length > 1 ? o.f.at(-1) : ''], L = G.lang, big = latin(); h = `<span class="w"><span class="t ${big ? 'rom' : L}" lang="${big ? '' : G.tag}"${L === 'ar' ? ' dir="rtl"' : ''}>${esc(big ? r : a)}</span>${r ? `<span class="h ${big ? L + ' scr' : 'rom'}">${esc(big ? a : r)}</span>` : ''}</span>`; break; } case 'gsent': h = sentence(o.s, {}); c = 'long'; break; default: h = `<span class="${o.rom ? 'rom' : ''}">${esc(o.text)}</span>`; }
  return `<button class="opt ${c}" type="button" data-i="${i}"${l ? ` aria-label="${l}"` : ''}>${key}${h}</button>`;
}
function prompt(q) {
  const p = q.prompt; switch (p.kind) {
    case 'pic': return picture(p.pic, 'Picture to name'); case 'word': return `<div class="big">${word(p.item, { hide: p.hide })}</div>`; case 'letter': return `<div class="big">${word(p.item)}</div>`;
    case 'gap': return `<div>${sentence(p.s, { gap: true, x: p.item })}<p class="en">${esc(p.s.en)}</p></div>`;
    case 'text': return `<div><div class="bigtext ${p.script ? 'ja' : p.rom ? 'rom' : ''}">${esc(p.text)}</div>${p.sub ? `<div class="rom quiet">${esc(p.sub)}</div>` : ''}${p.py ? sndLine(p.py, 'snd line') : ''}</div>`; case 'flag': return `<img class="flag${p.label ? ' s' : ''}" src="${flag(p.item.id)}" alt="${p.label ? 'Flag of ' + esc(p.item.n) : 'Flag to name'}">`;
    case 'shape': case 'shapeName': return shape(p.item.id); case 'photo': return `<img class="photo" src="img/place/${p.item.img}" alt="Photo of the place to name">`; case 'foreign': return `<div><div class="bigtext ${p.lang}" lang="${p.lang}" dir="auto">${esc(p.text)}</div>${p.rom ? `<div class="rom quiet">${esc(p.rom)}</div>` : ''}</div>`;
    case 'map': case 'tap': case 'pins': return '<div class="map" id="qmap"></div>';
  } return '';
}
function drawMap(box, q) {
  const p = q.prompt, m = E.data.maps[p.map], full = [0, 0, m.w, m.h]; let view = full, x = p.item;
  const small = p.map === 'world';
  if (p.kind === 'map') { const b = p.pin ? (x.b || [...x.c, ...x.c]) : m.c[x.id].b, real = m.c[x.id]; view = small ? around(x.c, real ? mainBox(real) : b, m, { min: p.pin ? (x.pack === 'city' ? 420 : 340) : 240, times: p.pin ? 1.9 : 3 }) : full; const v = mapView(box, m, { view, dots: !p.pin, label: 'Map with one place highlighted' }); if (p.pin) paint(v, x); else { v.mark(x.id, 'hi'); if (m.c[x.id].t) v.ring(x.id); } return v; }
  if (p.kind === 'pins') { const c = p.items.map(i => i.c), xs = c.map(a => a[0]), ys = c.map(a => a[1]), pad = 60; if (p.items[0].l || p.items[0].p) for (const i of p.items) { xs.push(i.b[0], i.b[2]); ys.push(i.b[1], i.b[3]); } const v = mapView(box, m, { view: [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad], dots: false, label: 'Map with four numbered pins' }); p.items.forEach(i => i.l ? v.path(i.l, 'river') : i.p && v.path(i.p, 'area')); p.items.forEach((i, n) => v.pin(i.c, n + 1)); return v; }
  if (small) view = tapView(m, x.id); else if (innerWidth < 600) { const c = m.c[x.id]; view = around(c.c, c.b, m, { min: p.map === 'us' ? 420 : 460, times: 3, jitter: .5 }); }
  const v = mapView(box, m, { view, label: 'Map. Tap a place.', onTap: id => { if (state !== 'ask') return; if (sel) v.mark(sel, 'sel', false); sel = id; v.mark(id, 'sel'); const b = $('#check'); b.disabled = false; b.focus({ preventScroll: true }); } }); return v;
}
const tapView = (m, id) => { const c = m.c[id], b = mainBox(c), s = Math.max(b[2] - b[0], b[3] - b[1]); return around(c.c, b, m, { min: c.t ? 170 : Math.min(560, Math.max(220, s * 11)), times: 3, jitter: .5 }); };
const mainBox = c => { const w = Math.min(c.b[2] - c.b[0], 900), h = Math.min(c.b[3] - c.b[1], 500); return [c.c[0] - w / 2, c.c[1] - h / 2, c.c[0] + w / 2, c.c[1] + h / 2]; };
function paint(v, x) { if (x.l) v.path(x.l, 'river'); else if (x.p) v.path(x.p, 'area'); if (x.pack === 'city' || x.pack === 'landmark' || (!x.l && !x.p)) v.pin(x.c); else if (x.b && Math.max(x.b[2] - x.b[0], x.b[3] - x.b[1]) < 26) v.pin(x.c); }
function show() {
  clearTimeout(timer); const nx = R.q[R.pos]; if (nx?.item.gram && !S.cards[nx.key] && !nx.told && !R.topics) return lesson(nx);
  const q = current(R, G, S, E); if (!q) return finish(); state = 'ask'; sel = null; progress(); const s = R.q[R.pos], mapy = ['map', 'tap', 'pins', 'photo'].includes(q.prompt.kind);
  const hid = G.lang && q.hints !== false && [q.prompt.item, ...q.opts.map(o => o.item)].some(x => x && hidden(x));
  main.innerHTML = `<div class="play"><p class="ask" id="ask">${esc(q.ask)}${q.prompt.kind === 'tap' || q.prompt.kind === 'shapeName' ? ` <b style="color:var(--ink)">${esc(q.prompt.item.n)}</b>` : ''}${s.kind === 'new' ? ' <span class="pill" style="margin-left:6px">New</span>' : ''}</p><div class="prompt${mapy ? ' mapy' : ''}">${prompt(q)}</div>${q.note ? `<p class="quiet small center">${q.note}</p>` : ''}${q.opts.length ? `<div class="opts${q.grid ? ' grid' : ''}" role="group" aria-labelledby="ask">${q.opts.map(opt).join('')}</div>` : '<button class="btn go wide" id="check" type="button" disabled>This one</button>'}${hid ? '<button class="btn" id="hint" type="button">Show reading help</button>' : ''}<div id="fb"></div></div>`;
  scrollTo(0, 0); mv = $('#qmap') ? drawMap($('#qmap'), q) : null; $$('.opt').forEach(b => b.onclick = () => pick(+b.dataset.i)); $('#check')?.addEventListener('click', () => sel && pick(sel));
  $('#hint')?.addEventListener('click', e => { e.target.remove(); if (q.prompt.kind === 'word') $('.prompt .big').innerHTML = word(q.prompt.item, { force: 2 }); $$('.opt').forEach((b, i) => { const o = q.opts[i]; if (o.kind === 'word') b.innerHTML = `<span class="k num">${i + 1}</span>` + word(o.item, { force: 2, plain: o.plain }); }); });
  t0 = performance.now();
}
function lesson(s) { // the note comes before the first question about a topic
  state = 'told'; progress(); const x = s.item; main.innerHTML = `<div class="play"><p class="ask">New grammar</p><section class="hero"><h1 style="font-size:25px">${x.n}</h1><p class="note">${x.x}</p>${sample(x)}</section><button class="btn go wide" type="button" id="next">Try it</button></div>`; scrollTo(0, 0);
  const n = $('#next'); n.onclick = () => { s.told = 1; R.q.forEach(q => { if (q.item === x) q.told = 1; }); next(); }; n.focus({ preventScroll: true });
}
const sample = (x, from = -1, n = 1) => x.q.slice(from, from < 0 ? undefined : from + n).map(q => `<div class="ex">${sentence(q, {})}<p class="en">${esc(q.en)} <a class="small" href="https://tatoeba.org/sentences/show/${q.n}" target="_blank" rel="noopener" aria-label="Sentence source on Tatoeba">source</a></p></div>`).join('');
function pick(v) {
  if (state !== 'ask') return; state = 'told'; const ms = performance.now() - t0, q = current(R, G, S, E), s = R.q[R.pos], tap = q.a < 0, correct = tap ? v === s.item.id : v === q.a, got = tap ? v : q.opts[v].id, d = D();
  const before = S.cards[s.key]?.miss || 0, res = answer(R, G, S, E, d, { correct, ms, confused: correct || /^x\d/.test(got) ? null : got }); save(); progress(); $('#hint')?.remove();
  if (tap) { mv.mark(v, 'sel', false); mv.mark(s.item.id, 'ok'); if (!correct) mv.mark(v, 'no'); mv.ring(s.item.id); const m = E.data.maps[q.prompt.map]; if (!correct) mv.text(m.c[s.item.id].c, s.item.n); $('#check').remove(); }
  $$('.opt').forEach((b, i) => { b.disabled = true; const g = i === q.a, w = i === v && !correct; b.classList.add(g ? 'good' : w ? 'bad' : 'dim'); const o = q.opts[i]; if (o.kind === 'word' && o.hide) b.innerHTML = '<span class="k"></span>' + word(o.item, { force: 1 }); if (g || w) $('.k', b).innerHTML = icon(g ? 'ok' : 'x'); });
  feedback(q, s, correct, got, res, before + (correct ? 0 : 1));
}
function feedback(q, s, correct, got, res, misses) {
  const x = s.item, other = got !== x.id && E.byId.get(got), f = $('#fb'), auto = correct && !G.geo && E.settings.auto !== false, good = ['Right', 'Yes', 'Correct', 'Got it'][R.total % 4];
  const picked = !correct && other && q.type !== 'borders' ? `You picked ${G.geo ? esc(other.n) : `<bdi lang="${G.tag}">${esc(other.w)}</bdi> ${G.lang === 'es' ? '' : `<span class="rom">${esc(other.t && G.lang !== 'zh' ? other.t : other.r || '')}</span>`} (${esc(other.g)})`}.` : '';
  f.innerHTML = `<section class="fb" data-l="${G.lang || 'geo'}" aria-live="polite"><div class="head ${correct ? 'y' : 'n'}">${`<svg class="i" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">${I[correct ? 'ok' : 'x']}</svg>`}${correct ? `${good} <span class="num">+${res.gain}</span>` : 'Not this time'}</div>${G.geo ? geoCard(x, q, s) : langCard(x, correct, s)}${picked ? `<p class="small quiet" style="margin:0">${picked}</p>` : ''}${misses >= 6 && !correct && !x.gram ? help(x, s) : ''}<button class="btn go wide next" type="button" id="next">${res.done ? 'See how it went' : 'Next'}</button></section>`;
  if (G.geo) geoMap(x, q); const n = $('#next'); n.onclick = next; n.focus({ preventScroll: true }); requestAnimationFrame(() => f.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }));
  if (auto) { const hold = () => clearTimeout(timer); timer = setTimeout(next, 2000); $('.fb').addEventListener('pointerdown', hold); $('.fb').addEventListener('wheel', hold, { passive: true }); }
}
const next = () => { if (state !== 'told') return; state = 'idle'; clearTimeout(timer); show(); };
function langCard(x, correct, s) {
  if (x.gram) { const q = s.question.s; return `<div>${sentence(q, {})}<p class="en">${esc(q.en)} <a class="small" href="https://tatoeba.org/sentences/show/${q.n}" target="_blank" rel="noopener" aria-label="Sentence source on Tatoeba">source</a></p></div><details${correct ? '' : ' open'}><summary>${x.n}</summary><p class="note small">${x.x}</p></details>`; }
  if (x.letter) return `<div class="main big">${word(x, { force: 1 })}</div>${x.forms ? `<p class="quiet small" style="margin:0">At the start, middle and end of a word: <span class="ar" lang="ar" dir="rtl" style="font-size:24px">${x.forms.map(esc).join('، ')}</span></p>` : ''}`;
  const ss = E.sents[x.id], st = ss?.[(S.cards[s.key].seen - 1) % ss.length]; return `<div class="main">${x.pic ? picture(x.pic) : ''}<div style="flex:1">${word(x, { force: 1 })}<div>${esc(x.g)}</div>${extra(x)}</div></div>${st ? `<div>${sentence(st, { x })}<p class="en">${esc(st.en)} <a class="small" href="https://tatoeba.org/sentences/show/${st.n}" target="_blank" rel="noopener" aria-label="Sentence source on Tatoeba">source</a></p></div>` : ''}`;
}
const extra = x => [x.pl && `Plural: <bdi class="ar" lang="ar">${esc(x.pl[0])}</bdi> <span class="rom">${esc(x.pl[1])}</span>`, G.lang === 'ar' && x.root && `Root: <bdi class="ar" lang="ar">${esc([...x.root].join(' ').replace(/\s+/g, ' '))}</bdi>`, x.f && G.lang === 'es' && 'Feminine, but it takes <i>el</i> in the singular', x.one && 'Vowel marks confirmed by one source only'].filter(Boolean).map(t => `<div class="small quiet">${t}</div>`).join('');
function help(x, s) { // missed six times or more
  const c = S.cards[s.key], worst = Object.entries(c.conf).sort((a, b) => b[1] - a[1])[0], o = worst && E.byId.get(worst[0]); let h = '';
  if (o) h += `<div><b class="small">Often mixed up</b><div class="vs" style="margin-top:8px">${[x, o].map(i => `<div>${G.geo ? `${E.data.shapes[i.id] ? shape(i.id).replace('class="shape"', 'class="shape" style="height:90px"') : ''}<b>${esc(i.n)}</b>` : `${word(i, { force: 1 })}<div class="small">${esc(i.g || i.t)}</div>`}</div>`).join('')}</div></div>`;
  if (x.k?.length) h += `<p class="small" style="margin:0">Kanji: ${x.k.map(k => `<span class="ja" lang="ja">${esc(k[0])}</span> ${esc(k[1])}`).join(', ')} <span class="rom quiet">(${esc(x.t)})</span></p>`;
  const ss = E.sents?.[x.id]; if (ss?.length > 1) { const t = ss[c.seen % ss.length]; h += `<div><b class="small">Another sentence</b>${sentence(t, { x })}<p class="en">${esc(t.en)}</p></div>`; } return h;
}
const big = n => n >= 1e9 ? (n / 1e9).toFixed(1) + ' billion' : n >= 1e6 ? (n / 1e6).toFixed(n < 1e7 ? 1 : 0) + ' million' : n.toLocaleString('en');
function facts(x) { const f = []; if (x.cap?.length) f.push([x.cap.length > 1 ? 'Capitals' : 'Capital', x.nocap && x.pack === 'country' && !['SG', 'MC', 'VA', 'SM'].includes(x.id) ? 'Sources disagree, so this is not asked' : x.cap.join(', ')]); if (x.pop) f.push(['People', 'about ' + big(x.pack === 'city' ? x.pop : x.pop)]); if (x.area) f.push(['Area', x.area.toLocaleString('en') + ' km²']); if (x.lang?.length) f.push([x.lang.length > 1 ? 'Official languages' : 'Official language', x.lang.join(', ') + (x.more ? ' and others' : '')]); if (x.iso) f.push([x.iso2 ? 'Countries' : 'Country', [x.iso, x.iso2].filter(Boolean).map(i => E.byId.get(i)?.n).join(' and ')]); const l = E.settings.names; if (l && x.ln?.[l]) f.push(['Name', x.ln[l] + (x.rn?.[l] ? ` (${x.rn[l]})` : '')]); return `<dl class="facts">${f.map(([a, b]) => `<dt>${a}</dt><dd>${esc(b)}</dd>`).join('')}</dl>`; }
const thing = { river: 'River', mountain: 'Mountain range', sea: 'Sea', landmark: 'Landmark', city: 'City' };
function geoCard(x, q) { const credit = x.img ? `<p class="small quiet" style="margin:0">Photo: ${esc(x.by || 'unknown')}, ${esc(x.lic)}, <a href="${esc(x.src)}" target="_blank" rel="noopener">source</a></p>` : ''; return `<div class="main">${x.pack === 'country' ? `<img class="flag" style="width:84px" src="${flag(x.id)}" alt="Flag of ${esc(x.n)}">` : x.img && q.type === 'name-photo' ? '' : E.data.shapes[x.id] ? `<div style="width:84px;height:84px">${shape(x.id)}</div>` : ''}<div style="flex:1"><b style="font-size:21px">${esc(x.n)}</b>${facts(x)}</div></div>${q.type === 'name-tap' ? '' : '<div class="map mini" id="fmap"></div>'}${credit}`; }
function locate(box, x) { // where it is, with the neighbours named
  const key = x.pack === 'my' || x.pack === 'us' ? x.pack : 'world', m = E.data.maps[key], c = m.c[x.id], v = mapView(box, m, { view: key === 'world' ? around(x.c, c ? mainBox(c) : x.b || [...x.c, ...x.c], m, { min: c?.t ? 130 : 260, times: 2.2 }) : key === 'us' ? around(x.c, c.b, m, { min: 420, times: 2.4 }) : [0, 0, m.w, m.h], label: `${x.n} on the map` });
  if (c) { v.mark(x.id, 'hi'); if (c.t) v.ring(x.id); const nb = [...(x.nb || [])].map(id => [id, m.c[id]]).filter(n => n[1]).sort((a, b) => (b[1].b[2] - b[1].b[0]) - (a[1].b[2] - a[1].b[0])).slice(0, 9), put = [x.c]; nb.forEach(([id]) => v.mark(id, 'nb')); const V = v.view, u = V[2] / Math.max(box.clientWidth, 300); for (const [id, n] of nb) { const [a, b] = n.c; if (a < V[0] || a > V[0] + V[2] || b < V[1] || b > V[1] + V[3] || put.some(p => Math.abs(p[0] - a) < 62 * u && Math.abs(p[1] - b) < 15 * u)) continue; put.push(n.c); v.text(n.c, E.byId.get(id)?.n || '', 12); } v.text(c.t ? [c.c[0], c.c[1] - u * 24] : c.c, x.n, 14); }
  else { paint(v, x); const u = v.view[2] / Math.max(box.clientWidth, 300); v.text([x.c[0], x.c[1] - u * 18], x.n, 14); } return v;
}
const geoMap = (x) => { const b = $('#fmap'); if (b) locate(b, x); };
function finish() {
  state = 'idle'; const d = D(), lv = pointLevel(S.meta.points); finishRound(S, d, R.points); save().then(sync); const m = summary(S, d, G), up = m.level > lv, miss = [...R.missed.values()]; bar(G.id);
  main.innerHTML = `<section class="sum"><p class="quiet" style="margin:0">Round done</p><div class="pts num">+${R.points}</div><p>${R.right} of ${R.total} right${R.bestCombo > 2 ? `, best run ${R.bestCombo}` : ''}.${up ? ` You reached level ${m.level}.` : ''}</p><p class="quiet">${R.newIds.size ? plural(R.newIds.size, 'new ' + G.unit) + '. ' : ''}${plural(m.streak, 'days')} in a row. ${m.due ? `${m.due} still due today.` : 'Nothing else due today.'}</p></section>${miss.length ? `<h2>Coming back soon</h2><ul class="list">${miss.map(s => `<li>${rowName(s.item)}<span class="g">${rowInfo(s.item, s.skill)}</span></li>`).join('')}</ul>` : ''}<div class="row" style="margin-top:22px"><button class="btn go" style="flex:1" type="button" id="again">Play again</button><a class="btn" style="flex:1" href="#/${G.id}">Done</a></div>`;
  $('#again').onclick = () => { drill = R.topics; play(); }; $('#again').focus({ preventScroll: true }); scrollTo(0, 0);
}
const rowName = x => x.gram ? `<span>${x.n}</span>` : G.geo ? `<span>${esc(x.n)}</span>` : word(x, { force: 1 }), rowInfo = (x, skill) => x.gram ? 'grammar' : G.geo ? esc({ flag: 'flag', shape: 'shape', location: 'on the map', capital: 'capital: ' + (x.cap || []).join(', '), name: 'name', place: thing[x.pack] || 'place' }[skill] || '') : esc(x.letter ? x.set : x.g);
addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey || e.altKey || /INPUT|SELECT/.test(e.target.tagName)) return; if (state === 'ask' && /^[1-4]$/.test(e.key)) { const q = current(R, G, S, E); if (q.opts.length >= +e.key) { e.preventDefault(); pick(+e.key - 1); } } else if (state === 'told' && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); $('#next')?.click(); } else if (state === 'test' && /^[0-4]$/.test(e.key)) { e.preventDefault(); (e.key === '0' ? $('#dunno') : $$('.opt')[e.key - 1])?.click(); } });

// ---- grammar notes
function grammar() {
  const L = E.grammar, stat = x => { const c = cardOf(x.id, 'grammar'); return c ? KN[Math.max(1, level(c))] : E.skip(x, 'grammar') ? 'Skipped by your level test' : 'Not met yet'; };
  main.innerHTML = `${tabs(G, 'grammar')}<p class="quiet">${L.length} topics, easier ones first. One new topic a day joins your rounds. You can also read and practise any of them here.</p><div class="topics">${L.map((x, i) => `<details class="topic"><summary><span><b>${x.n}</b><span class="small quiet">${stat(x)}</span></span></summary><p class="note">${x.x}</p>${sample(x, 0, 3)}<button class="btn go" type="button" data-g="${i}">Practise this</button></details>`).join('')}</div><div class="row" style="margin-top:20px"><button class="btn" type="button" id="mix">Mixed practice</button></div><p class="small quiet" style="margin-top:14px">Notes were written by Claude, an AI, for this app. The sentences come from Tatoeba.</p>`;
  $$('[data-g]').forEach(b => b.onclick = () => { drill = [L[b.dataset.g]]; go('play'); });
  $('#mix').onclick = () => { const met = L.filter(x => cardOf(x.id, 'grammar') || E.skip(x, 'grammar')), a = [...(met.length > 2 ? met : L.slice(0, 5))].sort(() => Math.random() - .5); drill = a.slice(0, 10); go('play'); };
}

// ---- level test
function test() {
  const ls = lanes(G, E), order = ls.flatMap(l => Array(l.count).fill(l)), total = order.length; let n = 0; state = 'idle';
  main.innerHTML = `${tabs(G, '')}<section class="hero"><h1>Find my level</h1><p style="margin-top:8px">${total} questions. They get harder when you are right and easier when you are not, so nobody gets them all.</p><p class="quiet">Choose <b>I don't know</b> instead of guessing. That makes the result better. Your points and streak do not change.</p><button class="btn go wide" type="button" id="go">Start</button></section>`; $('#go').onclick = () => {
    top.innerHTML = `<div class="bar"><a class="tab" href="#/${G.id}" aria-label="Leave the test">${icon('x')}</a><div class="prog" role="progressbar" aria-label="Test progress" aria-valuemin="0" aria-valuemax="100"><i style="width:0"></i></div></div>`; ask(); };
  function ask() {
    if (n >= total) return done(); const l = order[n], i = nextItem(l, Math.random), q = G.make(l.type, l.list[i], E), mapy = ['map', 'photo'].includes(q.prompt.kind); state = 'test'; $('.prog i').style.width = Math.round(n / total * 100) + '%'; $('.prog').setAttribute('aria-valuenow', Math.round(n / total * 100));
    main.innerHTML = `<div class="play"><p class="ask" id="ask">${esc(q.ask)} <span class="pill" style="margin-left:6px">${l.name}</span></p><div class="prompt${mapy ? ' mapy' : ''}">${prompt(q)}</div><div class="opts${q.grid ? ' grid' : ''}" role="group" aria-labelledby="ask">${q.opts.map(opt).join('')}</div><button class="btn wide" type="button" id="dunno">I don't know</button></div>`; scrollTo(0, 0); if ($('#qmap')) drawMap($('#qmap'), q);
    const say = right => { if (state !== 'test') return; state = 'idle'; learn(l, i, right); n++; ask(); }; $$('.opt').forEach((b, j) => b.onclick = () => say(j === q.a)); $('#dunno').onclick = () => say(false);
  }
  function done() {
    state = 'idle'; const r = finishTest(S, G, E, ls, D()); save().then(sync); refreshEnv(); bar(G.id); const row = ls.map(l => { const c = r.n[l.id], all = l.id === 'capital' ? E.data.packs.country.length : l.list.length; return `<li><span>${l.name}</span><span class="g">${l.id === 'grammar' ? (c < all ? `starts at: ${l.list[c].n}` : 'you know these topics') : c ? `skips about the first ${c.toLocaleString('en')} of ${all.toLocaleString('en')}` : 'starts from the beginning'}</span></li>`; }).join('');
    main.innerHTML = `<section class="sum"><h1>Level found</h1><p class="quiet" style="margin-top:8px">${G.name} now starts where it gets hard for you.</p></section><ul class="list">${row}</ul><p class="small quiet" style="margin-top:14px">This is an estimate from ${total} answers. Now and then a skipped ${G.geo ? 'place' : 'word'} comes up as a check, and any you miss joins your reviews.${r.added.length ? ` Added to your rounds: ${r.added.map(k => PACKS[k].toLowerCase()).join(', ')}. You can change this in Settings.` : ''}</p><div class="row" style="margin-top:22px"><a class="btn go" style="flex:1" href="#/${G.id}/play">Play a round</a><a class="btn" style="flex:1" href="#/${G.id}">Done</a></div>`; scrollTo(0, 0);
  }
}

// ---- dictionary
const dicts = {}, SIZE = { spanish: '2 MB', mandarin: '4 MB', japanese: '7 MB', arabic: '1 MB' };
const fold = s => s.normalize('NFD').replace(/[̀-ًͯ-ْٰʿʾ'’]/g, '').replace(/[أإآٱ]/g, 'ا').normalize('NFC').toLowerCase();
async function search() {
  const g = G, L = g.lang; main.innerHTML = `${tabs(g, 'search')}<label class="small quiet" for="s">Search in English${{ es: ' or Spanish', zh: ', characters or pinyin', ja: ', Japanese or romaji', ar: ', Arabic or Latin letters' }[L]}</label><input class="search" id="s" type="search" autocomplete="off" autocapitalize="off" spellcheck="false" dir="auto"><p class="quiet small" id="info" style="margin-top:10px" role="status">Loading the dictionary (about ${SIZE[g.id]}, only the first time).</p><ul class="list" id="hits"></ul>`;
  const box = $('#s'); box.focus({ preventScroll: true });
  try { dicts[g.id] ??= (await json(`data/${g.id}/dict.json`)).filter(r => L !== 'ar' || /[\u0600-\u06ff]/.test(r[0])).map(r => [r, fold(r[0]), fold(L === 'zh' ? r[1].replace(/\s/g, '') : r[4] || ''), L === 'ja' ? r[1] : '', r[2].toLowerCase()]); } catch { const i = $('#info'); if (i) i.textContent = 'The dictionary could not be loaded. It needs internet the first time.'; return; }
  const info = $('#info'), known = new Set(E.data.words.map(w => bare(w.w))); if (L === 'ar') for (const w of E.data.words) known.add(w.w); if (G !== g || !info) return; info.textContent = `${dicts[g.id].length.toLocaleString('en')} entries.`; let t; box.oninput = () => { clearTimeout(t); t = setTimeout(look, 120); }; if (box.value) look();
  function look() {
    const raw = box.value.trim().toLowerCase(), q = fold(raw), lat = q.replace(/\s/g, '').replace(/ou/g, L === 'ja' ? 'o' : 'ou').replace(/uu|oo/g, m => L === 'ja' ? m[0] : m), out = []; if (!q) { $('#hits').innerHTML = ''; info.textContent = `${dicts[g.id].length.toLocaleString('en')} entries.`; return; }
    const eng = new RegExp(`(^|[;,] ?)(to |the |an? )?${raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[;,(]| \\()`), part = new RegExp(`\\b${raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
    for (const e of dicts[g.id]) { let s = 0; if (e[1] === q || (e[3] && e[3] === q)) s = 100; else if (e[2] && e[2].replace(/\s/g, '') === lat) s = 90; else if (eng.test(e[4])) s = 80 - Math.min(20, e[4].search(eng) / 4); else if (e[1].startsWith(q) || e[3].startsWith(q)) s = 50 - e[1].length; else if (lat.length > 1 && e[2].startsWith(lat)) s = 40 - e[2].length; else if (raw.length > 2 && part.test(e[4])) s = 20; if (s) { const r = e[0][3]; out.push([s + (known.has(e[0][0]) ? 14 : 0) + (L === 'ja' ? (r ? 8 : 0) : r ? Math.max(0, 14 - Math.log2(r)) : -6), e[0]]); } }
    out.sort((a, b) => b[0] - a[0]); info.textContent = out.length ? `${plural(out.length, 'results')}${out.length > 50 ? ', showing the best 50' : ''}.` : 'Nothing found.';
    $('#hits').innerHTML = out.slice(0, 50).map(([, r]) => `<li><span class="w"><span class="t ${L}" lang="${g.tag}" dir="auto" style="font-size:22px">${L === 'es' && r[1] ? esc(r[1]) + ' ' : ''}${L === 'ja' && r[1] ? `<ruby>${esc(r[0])}<rt>${esc(r[1])}</rt></ruby>` : esc(r[0])}</span>${L !== 'es' ? `<span class="h rom">${esc(r[4] || (L === 'zh' ? r[1] : ''))}</span>${L === 'zh' ? sndLine(r[1]) : ''}` : ''}</span><span class="g">${esc(r[2])}</span></li>`).join('');
  }
}

// ---- progress and atlas
function progressPage() {
  const d = D(), m = summary(S, d, G), tr = trickiest(S), days = Array.from({ length: 30 }, (_, i) => S.meta.days[d - 29 + i]?.all || 0), max = Math.max(...days, 1), total = E.items.length;
  main.innerHTML = `${tabs(G, 'progress')}${!m.started ? '<p class="quiet">Play a round and your progress shows up here.</p>' : `<h1 class="num">${plural(m.learned, G.unit)} learned</h1><div class="split" role="img" aria-label="${m.learned} learned, ${m.growing} getting stronger, ${total} in total" style="margin-top:14px"><i style="width:${m.learned / total * 100}%"></i><i style="width:${m.growing / total * 100}%"></i></div><p class="quiet">${m.growing} getting stronger, ${(total - m.learned - m.growing).toLocaleString('en')} still to meet.${S.meta.place ? ' Words and places skipped by your level test are not counted as learned.' : ''} Learned means right in two kinds of question and likely to stick for a week or more.</p>
  <h2>Last 30 days</h2><div class="days" role="img" aria-label="${days.reduce((a, b) => a + b, 0)} answers in 30 days">${days.map(n => `<i style="height:${n / max * 100}%" title="${n} answers"></i>`).join('')}</div><p class="quiet small num" style="margin-top:6px">${days.reduce((a, b) => a + b, 0).toLocaleString('en')} answers. Best streak ${plural(S.meta.best, 'days')}.</p>
  <h2>Trickiest right now</h2>${tr.length ? `<ul class="list">${tr.map(([k, c]) => { const [id, sk] = split(k), x = E.byId.get(id); return x ? `<li>${rowName(x)}<span class="g">${rowInfo(x, sk)}<br><span class="small num">missed ${plural(c.miss, 'times')}</span></span></li>` : ''; }).join('')}</ul>` : '<p class="quiet">Nothing missed so far.</p>'}`}`;
}
const know = x => { const sk = G.all(x, E).filter(s => !E.skip(x, s)); if (!sk.length) return 3; const l = sk.map(s => level(cardOf(x.id, s))); if (!sk.some(s => cardOf(x.id, s))) return 0; const a = l.reduce((p, q) => p + q, 0) / sk.length; return a >= 2 ? 3 : a >= 1 ? 2 : 1; }, KN = ['Not met yet', 'Just met', 'Getting stronger', 'Strong'];
function atlas() {
  const keys = ['world', ...['my', 'us'].filter(p => E.settings.packs.includes(p))]; let at = 'world'; main.innerHTML = `${tabs(G, 'atlas')}${keys.length > 1 ? `<div class="row" style="margin-bottom:12px">${keys.map(k => `<button class="btn" type="button" data-m="${k}">${k === 'world' ? 'World' : PACKS[k]}</button>`).join('')}</div>` : ''}<div id="am"></div><div class="legend">${KN.map((n, i) => `<span><i class="k${i}"></i>${n}</span>`).join('')}</div><div id="info"><p class="quiet">Tap a country.</p></div>`;
  const draw = () => { const m = E.data.maps[at]; let last; $('#am').innerHTML = '<div class="map atlas"></div>'; const v = mapView($('#am .map'), m, { view: at === 'world' ? innerWidth < 600 ? [850, 150, 1750, 900] : [120, 80, m.w - 60, m.h - 120] : undefined, cls: id => { const x = E.byId.get(id); return x ? 'k' + know(x) : ''; }, label: 'Map coloured by how well you know each place', onTap: id => { if (last) v.mark(last, 'sel', false); last = id; v.mark(id, 'sel'); info(E.byId.get(id)); } }); };
  const info = x => { if (!x) return; $('#info').innerHTML = `<section class="fb"><div class="main">${E.data.shapes[x.id] ? `<div style="width:120px;height:120px;flex:none">${shape(x.id)}</div>` : ''}<div style="flex:1"><h1 style="font-size:24px">${esc(x.n)}</h1><p class="small quiet">${KN[know(x)]}</p>${x.pack === 'country' ? `<img class="flag" style="width:84px" src="${flag(x.id)}" alt="Flag of ${esc(x.n)}">` : ''}</div></div>${facts(x)}${x.nb?.length ? `<p style="margin:0"><span class="quiet">Borders</span> ${x.nb.map(n => esc(E.byId.get(n)?.n)).join(', ')}</p>` : x.pack === 'country' ? '<p class="quiet" style="margin:0">No land borders used in questions</p>' : ''}${E.data.shapes[x.id]?.cut ? '<p class="small quiet" style="margin:0">The outline shows the main land only.</p>' : ''}<div class="map mini" id="fmap"></div></section>`; geoMap(x); $('#info').scrollIntoView({ block: 'nearest' }); };
  $$('[data-m]').forEach(b => b.onclick = () => { at = b.dataset.m; draw(); }); draw();
}

// ---- settings
const pickOne = (k, name, sub, list) => `<div class="set"><div><label for="set-${k}">${name}</label>${sub ? `<div class="small quiet">${sub}</div>` : ''}</div><select id="set-${k}" data-k="${k}">${list.map(([v, n]) => `<option value="${v}"${String(E.settings[k] ?? '') === v ? ' selected' : ''}>${n}</option>`).join('')}</select></div>`;
const tick = (k, v, name, sub, on) => `<div class="set"><div><label for="t-${k}-${v}">${name}</label>${sub ? `<div class="small quiet">${sub}</div>` : ''}</div><input type="checkbox" id="t-${k}-${v}" data-t="${k}" data-v="${v}"${on ? ' checked' : ''}></div>`;
const FIRST = n => [['first', `Big, ${n} small`], ...FADE], FADE = [['always', 'Always'], ['fade', 'Fade as I learn'], ['off', 'Off']];
function settings() {
  const s = E.settings, L = G.lang; main.innerHTML = `${tabs(G, 'settings')}<p class="quiet small">These only change ${G.name}.</p>
  <div class="set"><div>New ${G.unit} a day<div class="small quiet">Fewer are added by themselves on days with many reviews.</div></div><div class="step"><button type="button" data-n="-1" aria-label="Fewer">−</button><output class="num">${s.newPerDay}</output><button type="button" data-n="1" aria-label="More">+</button></div></div>
  ${L === 'zh' ? pickOne('pinyin', 'Pinyin', 'The marks show the tone: ā high and flat, á rising, ǎ dipping, à falling', FIRST('characters')) + tick('sounds', '1', 'Sounds like spelling', 'Under the pinyin, nǐhǎo is nee-haow. Say aow as in now, igh as in high, oh as in go, ah as in father. A close guide, not exact.', s.sounds !== false) : ''}${L === 'ja' ? pickOne('romaji', 'Romaji', 'Japanese in Latin letters', FIRST('Japanese')) + pickOne('furigana', 'Furigana', 'Small kana above kanji', FADE) : ''}${L === 'ar' ? pickOne('harakat', 'Vowel marks', '', FADE) + pickOne('translit', 'Latin letters', '', FADE) : ''}
  ${L && L !== 'es' ? tick('readings', '1', 'Reading questions', L === 'zh' ? 'Pick the right pinyin and tone' : L === 'ja' ? 'Pick how a kanji word is read. Answers show romaji too.' : 'Pick the right vowels for a word without marks', s.readings !== false) : ''}${(G.starter || []).map(k => tick('starter', k, k === 'letters' ? 'Arabic alphabet pack' : k[0].toUpperCase() + k.slice(1) + ' pack', 'A few letters mixed into your rounds', s.starter.includes(k))).join('')}
  ${G.geo ? `<h2>What to play</h2>${Object.entries(PACKS).map(([k, n]) => tick('packs', k, n, `${E.data.packs[k].length} in all`, s.packs.includes(k))).join('')}${pickOne('names', 'Country names in another language', 'Adds name questions for countries you have met. Stays inside Geography.', [['', 'Off'], ['es', 'Spanish'], ['zh', 'Mandarin'], ['ja', 'Japanese'], ['ar', 'Arabic']])}` : tick('auto', '1', 'Move on after a right answer', 'Tap the answer card to stay longer', s.auto !== false)}
  ${G.geo ? '' : tick('grammar', '1', 'Grammar in my rounds', 'One new topic a day. The Grammar page works either way.', s.grammar !== false)}
  <div class="set"><div>Level test<div class="small quiet">${S.meta.place ? 'Taken ' + ago(S.meta.place.at) + '. Taking it again replaces the result.' : 'Skips what you already know.'}</div></div><a class="btn" href="#/${G.id}/test">${S.meta.place ? 'Take again' : 'Start'}</a></div>
  <h2>Your data</h2><p class="quiet small">${SHEET ? 'Saved on this device and in your Google Sheet.' : `Saved on this device only. A backup file moves ${G.name} to another device.`}</p><div class="row"><button class="btn" type="button" id="ex">Save a backup</button><button class="btn" type="button" id="im">Load a backup</button><input type="file" id="file" accept="application/json,.json" hidden><button class="btn danger" type="button" id="rs">Reset ${G.name}</button></div><div id="ask2"></div>`;
  const set = (k, v) => { S.settings[k] = v; save(); refreshEnv(); };
  $$('[data-n]').forEach(b => b.onclick = () => { const v = Math.max(0, Math.min(40, E.settings.newPerDay + +b.dataset.n)); set('newPerDay', v); $('output').textContent = v; }); $$('[data-k]').forEach(b => b.onchange = () => set(b.dataset.k, b.value));
  $$('[data-t]').forEach(b => b.onchange = () => { const k = b.dataset.t, v = b.dataset.v; if (k === 'packs' || k === 'starter') { const c = new Set(E.settings[k]); b.checked ? c.add(v) : c.delete(v); if (k === 'packs' && !c.size) { b.checked = true; return toast('Keep at least one switched on.'); } set(k, [...c]); if (k === 'starter') S.meta.starterSeen = 1; } else set(k, b.checked); });
  $('#ex').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([store.pack(G.id, S)], { type: 'application/json' })); a.download = `kata-${G.id}-${new Date().toISOString().slice(0, 10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
  const confirm = (text, yes, fn) => { $('#ask2').innerHTML = `<div class="hero" style="margin-top:14px" role="alertdialog" aria-label="Please confirm"><p style="margin:0">${text}</p><div class="row"><button class="btn danger" type="button" id="y">${yes}</button><button class="btn" type="button" id="n">Cancel</button></div></div>`; $('#n').focus(); $('#n').onclick = () => $('#ask2').innerHTML = ''; $('#y').onclick = fn; };
  $('#im').onclick = () => $('#file').click(); $('#file').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const n = store.unpack(G.id, await f.text()); confirm(`Replace your ${G.name} progress on this device with this backup? It holds ${Object.keys(n.cards).length.toLocaleString('en')} memory cards.`, 'Replace', async () => { S = n; S.meta.era = Date.now(); await save(); sync(); refreshEnv(); toast('Backup loaded.'); go(''); }); } catch (err) { toast(err.message, 5000); } };
  $('#rs').onclick = () => confirm(`Erase all ${G.name} progress, points and settings ${token ? 'on every synced device' : 'on this device'}? The other games stay as they are. This cannot be undone.`, 'Erase', async () => { await store.reset(G.id); S = freshState(); if (token) { S.meta.era = Date.now(); await save(); sync(); } refreshEnv(); toast(`${G.name} was reset.`); go(''); });
}

async function about() {
  document.body.removeAttribute('data-game'); document.documentElement.removeAttribute('data-game'); bar(''); const L = (t, u) => `<a href="${u}" target="_blank" rel="noopener">${t}</a>`, by = 'CC BY-SA 4.0';
  main.innerHTML = `<h1>About Kata</h1><p style="margin-top:12px">Five separate games. Each keeps its own progress on this device. Nothing is sent anywhere except to your own Google Sheet, which keeps your devices in step. Reviews are timed with the FSRS method: what you miss comes back sooner, what you know comes back later.</p>
  <h2>Maps</h2><p>Borders follow Natural Earth exactly as its free map draws them, which shows who controls an area on the ground. It is not a view on who it belongs to. For example it draws Crimea with Russia and most of Western Sahara with Morocco. Palestine, Taiwan, Kosovo and Vatican City are included as places to learn. Capitals are not asked where they are disputed or where sources disagree. Ukraine is asked by flag and map, not by outline. Western Sahara is on the map but not asked, because the source draws only part of it.</p><p>Outlines show the main land, north up, each centred on its own country. They are not to scale with each other.</p>
  <h2>Words</h2><p>The first 450 to 500 words of each language were picked by hand and checked against a dictionary. The rest were chosen by frequency and kept only when real translated sentences support the meaning. Mistakes are still possible. Arabic vowel marks were compared between two sources, and words confirmed by only one say so. Sentences are written by Tatoeba volunteers.</p><h2>Grammar</h2><p>The grammar notes were written by Claude, an AI, for this app, so they are not from a textbook. The questions are real Tatoeba sentences with one part blanked out. The wrong answers are other forms, made by rule. Spanish verb forms come from Wiktionary.</p>
  <h2>Sources</h2><ul class="list small">${[[L('Wiktionary', 'https://www.wiktionary.org') + ' through ' + L('kaikki.org', 'https://kaikki.org'), 'Spanish and Arabic words, ' + by], [L('CC-CEDICT', 'https://cc-cedict.org'), 'Chinese dictionary, ' + by], [L('JMdict and KANJIDIC2', 'https://www.edrdg.org'), `Japanese dictionary, property of the Electronic Dictionary Research and Development Group, used under its licence, ${by}`], [L('complete-hsk-vocabulary', 'https://github.com/drkameleon/complete-hsk-vocabulary'), 'Word levels, MIT'], [L('Jonathan Waller’s JLPT lists', 'https://www.tanos.co.uk/jlpt/'), 'Word levels, CC BY'], [L('FrequencyWords', 'https://github.com/hermitdave/FrequencyWords'), 'Word order from OpenSubtitles, ' + by], [L('Tatoeba', 'https://tatoeba.org'), 'Sentences, CC BY 2.0 FR. Each one links to its page with its authors'], [L('OpenMoji', 'https://openmoji.org'), 'Pictures, ' + by], [L('Natural Earth', 'https://www.naturalearthdata.com'), 'Maps, population, public domain'], [L('Wikidata', 'https://www.wikidata.org'), 'Capitals, borders, languages, area, CC0'], [L('countries by mledoze', 'https://github.com/mledoze/countries'), 'Second check on capitals, borders and languages, Open Database License 1.0'], [L('flag-icons', 'https://github.com/lipis/flag-icons'), 'Flags, MIT'], [L('ts-fsrs', 'https://github.com/open-spaced-repetition/ts-fsrs'), 'Review timing, MIT'], [L('Hanken Grotesk and Noto', 'https://fonts.google.com/noto'), 'Fonts, SIL Open Font License']].map(([a, b]) => `<li><span>${a}</span><span class="g">${b}</span></li>`).join('')}</ul><p class="small quiet" style="margin-top:12px">Word lists, meanings and sentences were selected, shortened and joined for this app, and stay under the licences above.</p><h2>Landmark photos</h2><div id="ph" class="small quiet">Loading…</div>`;
  const p = await json('data/geography/places.json').catch(() => null), b = $('#ph'); if (b) b.innerHTML = p ? p.landmark.map(l => `<a href="${esc(l.src)}" target="_blank" rel="noopener">${esc(l.n)}</a>: ${esc(l.by || 'unknown')}, ${esc(l.lic)}`).join('<br>') : 'Could not be loaded.';
}

// ---- moving between screens
let turn = 0; const PAGES = { '': hub, play, grammar, test, search, progress: progressPage, atlas, settings };
async function route() {
  const me = ++turn, [id, page = ''] = location.hash.replace(/^#\/?/, '').split('/'); state = 'idle'; clearTimeout(timer); scrollTo(0, 0); if (SHEET && !token) return lockPage();
  try {
    if (!id) { store.app.set('last', ''); await home(); } else if (id === 'about') await about(); else if (id === 'sync') await syncPage(); else if (GAMES[id]) {
      bar(id); document.body.dataset.game = id; if (G?.id !== id || !packs[id] || !E) { main.innerHTML = `<p class="quiet center">Opening ${GAMES[id].name}…</p>`; await open(id); } else store.app.set('last', id); if (me !== turn) return; if (stale) { stale = false; refreshEnv(); } document.documentElement.dataset.game = id; await (PAGES[page] || hub)();
    } else location.hash = '#/';
    document.title = GAMES[id] ? `${GAMES[id].name} · Kata` : 'Kata'; if (token && page !== 'play' && (dirty || Date.now() - syncAt > 6e4) && !syncBad) sync();
  } catch (e) { console.error(e); if (me === turn) main.innerHTML = `<div class="hero"><b>This could not be loaded.</b><p class="quiet">Check your internet connection. A game needs it the first time you open it.</p><button class="btn go" type="button" onclick="location.reload()">Try again</button></div>`; }
}
addEventListener('hashchange', route);
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'ask') t0 = -1e9; if (token && (document.hidden ? dirty : Date.now() - syncAt > 6e4)) sync(); });
addEventListener('online', () => { if (token) sync(); });
setInterval(() => { if (token && !document.hidden && navigator.onLine !== false && (dirty || Date.now() - syncAt > 12e4)) sync(); else syncNote(); }, 3e4); // by itself, also in the middle of a round // left mid question, so the time says nothing
token = await store.app.get('token') || ''; syncAt = await store.app.get('sync-at') || 0; if (token) sync();
if (!location.hash) { const last = await store.app.get('last'); if (last && GAMES[last]) history.replaceState(null, '', '#/' + last); } route();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { }); navigator.storage?.persist?.().catch(() => { });
