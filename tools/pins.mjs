// Are the numbers on "Where is ...?" maps far enough apart to read on a phone?
import fs from 'fs'; import { GAMES, PACKS, loadPack, makeEnv } from '../games/index.js'; import { geoGame, pinGap } from '../js/geo.js';
const data = await loadPack(GAMES.geography, async p => JSON.parse(fs.readFileSync(new URL('../' + p, import.meta.url)))), env = makeEnv(GAMES.geography, data, { cards: {}, settings: { packs: Object.keys(PACKS) } }), g = geoGame(); const low = []; let n = 0;
for (const x of data.all) if (['city', 'river', 'mountain', 'sea', 'landmark'].includes(x.pack) && g.can('name-pin', x, env)) for (let i = 0; i < 20; i++) { n++; const q = g.make('name-pin', x, env), k = pinGap(q.prompt.items); if (k < .1) low.push([x.n, k.toFixed(3)].join(' ')); }
console.log(n, 'maps, numbers too close on', low.length, [...new Set(low)].slice(0, 20));
