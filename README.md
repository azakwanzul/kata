# Kata

Five small learning games in one site: Spanish, Mandarin, Japanese, Arabic and Geography. A round takes about three minutes. What you miss comes back sooner, what you know comes back later.

**Play: https://azakwanzul.github.io/kata/**

<p><img src="docs/home.jpg" width="230" alt="Home screen with five games"> <img src="docs/mandarin.jpg" width="230" alt="Mandarin question with pinyin and a sounds like spelling"> <img src="docs/geography.jpg" width="230" alt="Geography question with four flags"></p>

- **Over 11,000 words** with example sentences, and 197 countries plus landmarks, cities, rivers, mountains and seas.
- **Readable for beginners**: romaji for Japanese, pinyin and a "sounds like" line for Mandarin, Latin letters for Arabic.
- **Spaced repetition** with the FSRS method, separate for each game.
- **Private and offline**: no account, progress stays on your device, works without internet after the first visit.
- **Optional sync** between phone and computer, through a Google Sheet you own.
- Plain HTML, CSS and JavaScript. No framework, and no build step for the app.

On an iPhone, open the link in Safari, then Share, Add to Home Screen.

## Run it yourself

```bash
python3 -m http.server 5178
```

Run that inside the project folder, then open http://localhost:5178. Progress is saved in that browser only. In Settings, Save a backup moves it to another device or address.

## Sync phone and computer

Progress is kept in your own Google Sheet, through the small script in `backend/Code.gs`.

1. Create a Google Sheet, then open **Extensions > Apps Script**.
2. Replace everything there with [`backend/Code.gs`](backend/Code.gs) and save.
3. **Deploy > New deployment > Web app**. Execute as: **Me**. Who has access: **Anyone**. Allow access when Google asks.
4. Copy the web app address (ending in `/exec`). That is your sync code.
5. In Kata open **Sync phone and computer** on the home page, paste the code and press **Connect**. Do the same on your other device. On iPhone, do it inside the Kata icon, not in Safari.

Keep the code private and never commit it: anyone who has it can read and change your progress. After changing the script, use **Deploy > Manage deployments > Edit > New version**, which keeps the same address.

## Folders

| Where | What |
|-|-|
| `index.html`, `css/`, `js/` | The app |
| `js/memory.js` | Review timing, daily limits, streaks |
| `js/engine.js` | Builds a round and scores it |
| `js/sync.js`, `backend/Code.gs` | Sync between devices |
| `js/lang.js`, `js/geo.js` | Questions and wrong options |
| `games/index.js` | Settings of each game |
| `data/`, `img/`, `fonts/` | Everything the games show, made by `tools/` |
| `sw.js` | Offline support |
| `docs/spot-check.md` | Random sample of every game, for reading by eye |
| `tools/report/` | Flags from the data build, test and simulation results |

## Check it

```bash
npm test
```

```bash
npm run simulate
```

```bash
node tools/spot.mjs 123
```

`npm test` builds about 54,000 questions and looks for unfair ones. `npm run simulate` plays 30 days as a good, average and poor learner. `tools/spot.mjs` writes a new random sample (change the number).

## Change the data

- Wrong meaning: add it to `tools/fix.json`. Word to leave out: add it to `tools/drop.json`.
- Then rebuild:

```bash
tools/.venv/bin/python tools/build_lang.py && node tools/build_geo.mjs && tools/.venv/bin/python tools/build_names.py && tools/.venv/bin/python tools/build_fonts.py
```

- The scripts read the downloaded source files in `tools/cache/`, which is not part of the repository. `fetch_geo.py` and `build_assets.py` download their own. The dictionary, sentence and frequency files were downloaded by hand from the places listed in `CREDITS.md`.
- Change `kata-data-v1` in `sw.js` to the next number whenever anything in `data/`, `img/` or `fonts/` changes. Otherwise returning visitors keep the old copy.

## Credits

See [CREDITS.md](CREDITS.md).
