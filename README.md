# Kata

Seven small learning games in one site: Urdu, Mandarin, Spanish, Geography, Japanese, Arabic and French. A round takes about three minutes. It aims for half of your answers to be right: above that it gets harder, below that it gets easier.

**Play: https://azakwanzul.github.io/kata/**

<p><img src="docs/home.jpg" width="230" alt="Home screen with the games"> <img src="docs/mandarin.jpg" width="230" alt="Mandarin question with pinyin and a sounds like spelling"> <img src="docs/geography.jpg" width="230" alt="Geography question: find a country on the map"></p>

- **Aims for 50% right**: each question is picked so your chance is near half. Doing well brings harder question types, longer waits before reviews and words from further ahead. It can be switched off in Settings.
- **Words, then grammar, then sentences**: a language starts with word questions only. Grammar opens at 150 known words, sentence questions at 300. Known means answered right, or skipped by the level test. A sentence is only used when every other word in it is known and its grammar was met, so the word being practised is the one new thing.
- **Right on first try chart**: each subject's rating page also shows your share right on first tries over time, next to what Kata guessed and the 50% aim.
- **A rating for each subject**, worked out like a chess rating, with a chart of how it goes up and down.
- **About 28,800 words**, most in Mandarin (11,366) and Spanish (6,946). About two thirds have example sentences, and 197 countries plus landmarks, cities, rivers, mountains and seas.
- **Typed answers** once you know a word. Small slips still count, and Arabic has its own on-screen keys.
- **Overview and Practise** for every game: today's round and where you stand on one short page, and every kind of practice, by topic or continent, on another.
- **Level test** in every game, so it skips what you already know. In Geography it only asks about what is ticked.
- **I know this**: one tap on a question and that word, or that one thing about a place, is not asked again.
- **Mix-ups**: a round of pairs you took for each other, asked both ways and shown side by side, until you get them right on two different days.
- **Grammar**: short notes and questions built from real sentences, 107 topics in six languages. The notes were written by Claude, an AI.
- **Daily mix**: one button on the home screen that goes through what is due in every game.
- **Build sentences, verb forms, tones and roots**: put real sentences in order, type 280 Spanish, French, Arabic and Urdu verbs, pick Mandarin tones, and learn Arabic word families.
- **Short stories and situations**: tap any word for its meaning, and practise phrases for eating out, travel, shops and meeting people.
- **Map games**: a 60 second sprint, travel from one country to another over land, and guess the country from clues. Also money, famous food and a little history.
- **Yours**: add your own words, write memory tricks, set a goal with a date, win a badge for each section, read your week, and hide a bad question with one tap.
- **Malay links**: marks words a Malay speaker half knows, and warns when the meaning is different.
- **Roots**: after an answer you see where the word comes from, its English relatives, and words you already know that share a part, such as *diànnǎo* computer = electric + brain.
- **Word by word English**: a second line that keeps the order of the original, like "To-me pleases the tea". About 5,500 short sentences so far, written by Claude, an AI.
- **Readable for beginners**: romaji for Japanese, pinyin for Mandarin, "sounds like" lines for Mandarin, Spanish and French, Latin letters for Urdu, and optional ones for Arabic. Urdu can switch to the slanted Nastaliq style.
- **Spaced repetition** with the FSRS method, separate for each game.
- **Private and offline**: no account, progress stays on your device, works without internet after the first visit.
- **Locked and in sync**: opens with a code, and phone and computer share progress through a Google Sheet.
- Plain HTML, CSS and JavaScript. No framework, and no build step for the app.

On an iPhone, open the link in Safari, then Share, Add to Home Screen.

## Written by an AI

The short meanings of about 3,000 Mandarin words and about 460 Spanish words, the five stories per language with their word meanings, the Malay links, the famous dishes, the history lines, the grammar notes, the word by word lines, the English relatives of words and most meanings of the parts of Chinese and Japanese words were written by Claude, an AI, and have not been checked by a teacher. The app says so where they appear.

Words, sentences, verb forms and map facts come from the sources in `CREDITS.md`. Regular Arabic verb forms are made by rule from two forms in Wiktionary. About one French form in five has no pronunciation there, so its sounds like line follows spelling rules.

## Run it yourself

```bash
python3 -m http.server 5178
```

Run that inside the project folder, then open http://localhost:5178. Progress is saved in that browser only. In Settings, Save a backup moves it to another device or address.

## Lock and sync

The live site is for its owner: it opens with a code, then keeps phone and computer in step through the owner's Google Sheet. The script in `backend/Code.gs` checks the code (10 wrong tries an hour at most), so neither the code nor any progress is in this repository. This lock protects the progress. The app itself is open source.

To run your own copy without a lock, empty `SHEET` in `js/sync.js`. To use your own sheet:

1. Create a Google Sheet, open **Extensions > Apps Script**, paste [`backend/Code.gs`](backend/Code.gs) and save.
2. **Deploy > New deployment > Web app**. Execute as: **Me**. Who has access: **Anyone**.
3. Put the web app address in `SHEET` in `js/sync.js` and open Kata once. A tab called **Code** appears in the sheet. Type your code in B1.

After changing the script, use **Deploy > Manage deployments > Edit > New version**, which keeps the same address.

## Folders

| Where | What |
|-|-|
| `index.html`, `css/`, `js/` | The app |
| `js/memory.js` | Review timing, daily limits, streaks |
| `js/engine.js` | Builds a round and scores it |
| `js/push.js` | Keeps you near 50% right |
| `js/stage.js` | Words, grammar, sentences order, and which sentences you can read |
| `js/rating.js`, `js/rating-ui.js` | Ratings and their charts |
| `js/place.js` | The level test |
| `js/pairs.js` | Finds the pairs you mix up |
| `js/type.js` | Checks typed answers |
| `js/sound.js`, `js/sound-es.js`, `js/sound-fr.js` | "Sounds like" spelling |
| `js/sync.js`, `backend/Code.gs` | Sync between devices |
| `js/lang.js`, `js/geo.js` | Questions and wrong options |
| `js/roots.js` | Root of a word, and known words that share it |
| `js/extra.js` | Sentence building, verbs, tones, roots, phrases, boss rounds, land routes, clues |
| `js/more.js` | Screens for stories, goal, week, own words, reports and map games |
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

`npm test` builds about 106,000 questions and looks for unfair ones. `npm run simulate` plays 30 days as a good, average and poor learner, with the 50% aim off and on. `tools/spot.mjs` writes a new random sample (change the number).

## Change the data

- Wrong meaning: add it to `tools/fix.json`. Word to leave out: add it to `tools/drop.json`.
- Then rebuild:

```bash
tools/.venv/bin/python tools/build_lang.py && node tools/build_geo.mjs && tools/.venv/bin/python tools/build_names.py && tools/.venv/bin/python tools/build_fonts.py
```

- Grammar notes and the rules that pick questions are in `tools/build_grammar.mjs`. To drop a question, add it to `tools/grammar_drop.json`, then run `node tools/build_grammar.mjs`.
- Stories, Malay links, dishes and history lines are in `tools/extra_text.mjs`. To drop a phrase, add it to `tools/phrase_drop.json`. Then run `node tools/build_extra.mjs`, which also makes the verbs, roots and currencies.
- Word by word lines are in `tools/literal/`, one per sentence number. Then run `node tools/build_literal.mjs`. `tools/pick_literal2.mjs` lists the sentences that need one most.
- English relatives and meanings of parts are in `tools/root_text.mjs`. Then run `node tools/build_roots.mjs`, which takes word histories from Wiktionary, cut down first by `tools/slim_etymology.py`.
- More Spanish and Mandarin words are in `tools/more_es.txt` and `tools/more_zh.txt`. New words go between the old ones, which keep their order (`tools/first_list.json`), so an older level test still counts. After `build_lang.py`, run `build_grammar.mjs`, `build_roots.mjs`, `build_literal.mjs` and `build_fonts.py`.
- Urdu is built by `tools/build_ur.py` from the word files `tools/*_ur.txt`. After it, run `build_grammar.mjs urdu`, `build_extra.mjs urdu`, `build_roots.mjs` and `build_literal.mjs`.
- After rebuilding French words, run `node tools/clean_sent_fr.mjs`, which drops examples where a noun is really a verb.
- French sounds like lines come from the pronunciations in Wiktionary. Run `node tools/build_sounds.mjs` after any change to French words, sentences, grammar, verbs or stories.
- `build_extra.mjs` takes game names, such as `node tools/build_extra.mjs french`. Name the game, because phrases in the others can move and lose their progress.
- The scripts read the downloaded source files in `tools/cache/`, which is not part of the repository. `fetch_geo.py` and `build_assets.py` download their own. The dictionary, sentence and frequency files were downloaded by hand from the places listed in `CREDITS.md`.
- Change `kata-data-v1` in `sw.js` to the next number whenever anything in `data/`, `img/` or `fonts/` changes. Otherwise returning visitors keep the old copy.

## Credits

See [CREDITS.md](CREDITS.md).
