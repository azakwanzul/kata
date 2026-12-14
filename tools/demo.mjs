// Writes 30 day made-up histories as backup files, only for testing screens. node tools/demo.mjs
import fs from 'fs'; import { GAMES, ORDER, loadPack } from '../games/index.js'; import { freshState, dayOf } from '../js/memory.js'; import { pack } from '../js/store.js'; import { play } from './simulate.mjs';
const get = async p => JSON.parse(fs.readFileSync(new URL('../' + p, import.meta.url)));
for (const id of ORDER) { const g = GAMES[id], S = freshState(); if (g.geo) S.settings = { packs: ['country', 'landmark', 'my', 'us', 'city', 'river', 'mountain', 'sea'], names: 'ja' }; play(g, await loadPack(g, get), 'good', 30, { S, from: dayOf() - 30 }); fs.writeFileSync(new URL(`./cache/demo-${id}.json`, import.meta.url), pack(id, S)); console.log(id, Object.keys(S.cards).length); }
