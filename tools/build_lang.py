"""Builds data/<lang>/{words,sent,dict}.json from open sources and writes tools/report/<lang>.txt with everything it flagged.
usage: tools/.venv/bin/python tools/build_lang.py [es fr zh ja ar]"""
import json, re, sys, math, os, bz2, gzip, csv, random, itertools, unicodedata, collections
from pathlib import Path
T = Path(__file__).parent; C = T/'cache'; OUT = T.parent/'data'; REP = T/'report'; REP.mkdir(exist_ok=True)
NAME = {'es':'spanish','fr':'french','zh':'mandarin','ja':'japanese','ar':'arabic','ur':'urdu'}
TATO = {'es':'spa','fr':'fra','zh':'cmn','ja':'jpn','ar':'ara','ur':'urd'}
EXT_TARGET = 3000   # Spanish and Mandarin have no limit, see more_es.txt and more_zh.txt
NFC = lambda s: unicodedata.normalize('NFC', s)
BLOCK = re.compile(r"\b(sex\w*|rape\w*|kill\w*|suicid\w*|murder\w*|hitler|nazi\w*|fuck\w*|shit\w*|bitch\w*|damn|whore|prostitut\w*|penis|pee|dick|hooker|virgin|vagina|nude|naked|slut|porn\w*|drunk|corpse|tortur\w*|terroris\w*|breasts?|buttocks|arse|ass|asshole|testic\w*|semen|masturbat\w*|faggot|slave|feces|excrement|urine|piss\w*|fart\w*|damned|bastard|idiot|condom|orgasm|erotic|heroin|cocaine|genital\w*|nigg\w*|jew\w*|god damn)\b", re.I)
BADTAG = {'vulgar','slang','derogatory','offensive','obsolete','archaic','dated','historical','rare','uncommon','dialectal','misspelling','nonstandard','ethnic','slur','letter'}
STOP = {'a','an','the','to','of','be','some','one','somebody','someone','something','sb','sth','etc'}

# ---------- shared helpers ----------
def norm_piece(p):
    p = re.sub(r'\(.*?\)|\[.*?\]|“.*?”', '', p).lower().strip(' .!?"\'')
    return re.sub(r'\s+', ' ', re.sub(r'^(to|a|an|the|be|to be) ', '', p)).strip()
def pieces(glosses, n=12):
    out = []
    for g in glosses:
        g = re.sub(r'\((?:[^()]|\([^()]*\))*\)|\[.*?\]', '', g)
        for p in re.split(r'[,;/:]|\bor\b', g):
            p = norm_piece(p)
            if p and len(p) < 32 and p not in out: out.append(p)
    return out[:n]
def short_gloss(glosses, verb=False):
    for g in glosses:
        g = re.sub(r'\((?:[^()]|\([^()]*\))*\)|\[.*?\]|“.*?”', '', g); g = re.sub(r'\s+', ' ', g).strip(' .')
        ps = [p.strip() for p in re.split(r'[,;/:]', g) if p.strip()]
        ps = [p for p in ps if len(p) <= 26 and not re.search(r'[^\x20-\x7eéèêïñçāīū’]', p)]
        if not ps: continue
        out = ps[0]
        if len(ps) > 1 and len(ps[0] + ps[1]) <= 24 and norm_piece(ps[1]) != norm_piece(ps[0]): out += ', ' + ps[1]
        if verb and not out.startswith('to '): out = 'to ' + out
        return re.sub(r', to ', ', ', out) if verb else out
IRR = {f: b for b, fs in {'go':'went gone goes','tell':'told','say':'said','come':'came','give':'gave given','take':'took taken','see':'saw seen','eat':'ate eaten','drink':'drank','sleep':'slept','do':'did done does','have':'has had',
 'know':'knew known','think':'thought','buy':'bought','sell':'sold','pay':'paid','find':'found','teach':'taught','understand':'understood','forget':'forgot forgotten','run':'ran running','sit':'sat sitting','stand':'stood','swim':'swam swimming','sing':'sang',
 'write':'wrote written writing','speak':'spoke spoken','hear':'heard','leave':'left','begin':'began begun beginning','send':'sent','drive':'drove driven','lose':'lost','win':'won winning','break':'broke broken','feel':'felt','fall':'fell fallen','meet':'met','bring':'brought','get':'got gotten getting',
 'make':'made making','keep':'kept','hold':'held','wear':'wore worn','throw':'threw thrown','catch':'caught','build':'built','spend':'spent','cut':'cutting','put':'putting','choose':'chose chosen','fly':'flew flown flies','grow':'grew grown','draw':'drew drawn','ride':'rode ridden','rise':'rose risen','wake':'woke',
 'steal':'stole stolen','hide':'hid hidden','fight':'fought','lend':'lent','lie':'lay lying','show':'shown','become':'became','child':'children','man':'men','woman':'women','foot':'feet','tooth':'teeth','person':'people','good':'better best','bad':'worse worst','mouse':'mice','life':'lives','knife':'knives','wife':'wives','stop':'stopped stopping','plan':'planned'}.items() for f in fs.split()}
def stemset(s): s = re.sub(r"[a-z']+", lambda m: IRR.get(m[0], m[0]), s.lower()); return _stem(s)
def _stem(s): return {re.sub(r'(ies|y|es|s|ing|ed|e)$', '', w) if len(w) > 4 or (len(w) == 4 and w[-1] == 's') else w for w in re.findall(r"[a-z']+", s.lower())} - STOP
EQ = {'neighbour':'neighbor','colour':'color','film':'movie','mobile phone':'cell phone','plane':'airplane','shop':'store','glasses':'eyeglasses','coat':'overcoat','fast':'quick','thank you':'thanks',
      'to speak':'to talk','exam':'examination','right (correct)':'correct','to like':'liking','holiday':'vacation','ship':'boat','free':'freedom','safe':'safety','or':'disjunction','girl':'gal','rich':'wealthy','dress':'skirt','on top of':'above','under':'below','sick':'fall ill','love':'romance', 'photo':'photograph'}
def confirms(concept, glosses):
    for c in (concept, EQ.get(concept)):
        if c:
            want = stemset(re.sub(r'\(.*?\)', '', c)) or set(c.split())
            if any(want <= (stemset(g) | set(g.split())) for g in glosses): return True
    return False
OKAY = {}   # manual confirmations: lang -> {word: reason}, see confirmed.json
if (T/'confirmed.json').exists(): OKAY = json.load(open(T/'confirmed.json'))
def load_freq(f):
    d = {}
    for i, l in enumerate(open(C/f, encoding='utf-8')):
        p = l.split(' ')
        if len(p) == 2: d.setdefault(NFC(p[0]), (i+1, int(p[1])))
    return d
OM = {o['emoji'].replace('️',''): o for o in json.load(open(C/'openmoji.json'))}
def core_rows():
    FR, MORE, last = {}, collections.defaultdict(list), ''
    for l in open(T/'core_fr.txt', encoding='utf-8'):   # '+english|pos|topic|french' is a word only French needs, placed after the line above it
        if l[0] == '+': MORE[last].append(l[1:].rstrip('\n').split('|'))
        elif l[0] != '#': last, FR[last] = l.rstrip('\n').split('=', 1)
    for l in open(T/'core_words.txt', encoding='utf-8'):
        if l.startswith('#') or not l.strip(): continue
        en, pos, top, es, zh, ja, ar, pic = l.rstrip('\n').split('|')
        yield dict(en=en, pos=pos, top=top, es=es, fr=FR.get(en, '-'), zh=zh, ja=ja, ar=NFC(ar), pic=OM[pic.replace('️','')]['hexcode'] if pic else '')
        for e, p, t, w in MORE[en]: yield dict(en=e, pos=p, top=t, es='-', fr=w, zh='-', ja='-', ar='-', pic='')
PICNAME = {}
for o in OM.values():
    if o['group'] in ('animals-nature','food-drink','objects','travel-places','activities') and not o['skintone']:
        PICNAME.setdefault(re.sub(r'[“”]', '', o['annotation'].lower()), o['hexcode'])
PICBLOCK = {'door','seat','stop','map','mirror','cross','court','test','match','label','link','bow','nail','crown','barber','gear','trident','sled','foggy','volcano eruption','order'} - {'door','map','mirror','crown','volcano'}
def tsv(name):
    with bz2.open(C/name, 'rt', encoding='utf-8') as f:
        for l in f: yield l.rstrip('\n').split('\t')
_eng = None
def english():
    global _eng
    if _eng is None: _eng = {r[0]: r[2] for r in tsv('eng_s.bz2') if 6 < len(r[2]) < 70}
    return _eng
_cap = None
def tidy(g, verb=False):
    """lower case unless English normally writes the word with a capital; no leading article; verbs start with 'to'"""
    global _cap
    if _cap is None:
        _cap = collections.Counter()
        for e in english().values():
            for w in re.findall(r"[A-Za-z]+", e)[1:]: _cap[w] += 1
    g = re.sub(r'^(a|an|the) ', '', g); f = re.match(r'[A-Za-z]+', g)
    if f and f[0][0].isupper() and not f[0].isupper() and _cap[f[0].lower()] >= _cap[f[0]]: g = g[0].lower() + g[1:]
    return 'to ' + g if verb and not g.startswith('to ') else g
DROP = json.load(open(T/'drop.json')) if (T/'drop.json').exists() else {}
FIRST = json.load(open(T/'first_list.json'))   # the Spanish and Mandarin lists before they grew: these words keep their order, because old level tests count places in it
def more(lang):
    return [l.rstrip('\n') for l in open(T/f'more_{lang}.txt', encoding='utf-8') if l.strip() and l[0] != '#']
def grow(lang, core, ext, key):
    """Puts words added later (nu) between the first ones, where their key says. The first words keep their order."""
    at = {w: i for i, w in enumerate(FIRST[lang])}; old = sorted((w for w in ext if w['w'] in at), key=lambda w: at[w['w']]); new = sorted((w for w in ext if w['w'] not in at), key=lambda w: key(w['w'])); out = []; i = 0
    for w in new: w['nu'] = 1
    for w in old:
        k = key(w['w'])
        while i < len(new) and key(new[i]['w']) < k: out.append(new[i]); i += 1
        out.append(w)
    out += new[i:]; got = [w['w'] for w in core + out if not w.get('nu')]; assert got == FIRST[lang], ('first words moved', [w for w in FIRST[lang] if w not in set(got)][:20], [w for w in got if w not in at][:20])
    return core + out
def pairs(lang):
    """(id, sentence, english) for short clean sentences"""
    t = TATO[lang]; E = english(); link = {}
    for a, b, *_ in tsv(f'{t}_l.bz2'):
        if b in E and (a not in link or len(E[b]) < len(E[link[a]])): link[a] = b
    for r in tsv(f'{t}_s.bz2'):
        if r[0] in link and not BLOCK.search(E[link[r[0]]]): yield r[0], NFC(r[2]), E[link[r[0]]]
def write(lang, words, sents, dic, rep):
    FIX = json.loads((T/'fix.json').read_text(encoding='utf-8')).get(lang, {}); DR = set(DROP.get(lang, [])); words = [w for w in words if w['tier'] == 1 or w['w'] not in DR]
    for w in words:   # meanings corrected by hand after reading the lists
        if w['w'] in FIX: w['g'] = FIX[w['w']]; w['pos'] = ('noun' if w['w'] not in ('のんびり', '幾分', '欲しい', 'ذَاهِب') else 'adj') if w['pos'] == 'verb' and not w['g'].startswith('to ') else w['pos']; w['s'] = sorted(set(w['s']) | set(pieces([w['g']])))
    keep = {w['id'] for w in words}; sents = {k: v for k, v in sents.items() if k in keep}; at = {w['id']: i for i, w in enumerate(words)}
    for l in sents.values():   # word ids become places in the final list; a word that was dropped counts as one in no list
        for x in l:
            x.pop('_k', None); x.pop('_l', None); u0 = x.pop('u', []); u = [at[i] for i in u0 if i in at]; miss = x.pop('x', 0) + len(u0) - len(u)
            if u: x['u'] = sorted(u)
            if miss: x['x'] = miss
        if any(not x.get('x') for x in l): l[:] = [x for x in l if not x.get('x')]   # a sentence with a word in no list can never be shown, so only keep one if nothing else exists
    d = OUT/NAME[lang]; d.mkdir(parents=True, exist_ok=True); dump = lambda o: json.dumps(o, ensure_ascii=False, separators=(',',':'))
    (d/'words.json').write_text(dump([{k: v for k, v in w.items() if v not in (None, '', [], False)} for w in words]), encoding='utf-8')
    (d/'sent.json').write_text(dump(sents), encoding='utf-8'); (d/'dict.json').write_text(dump(dic), encoding='utf-8')
    core = [w for w in words if w['tier'] == 1]
    head = [f'{NAME[lang]}: {len(words)} words ({len(core)} core), {len(sents)} with sentences, {sum(1 for w in words if w.get("pic"))} with pictures, dictionary {len(dic)}',
            f'core words without a sentence or a picture: {sum(1 for w in core if w["id"] not in sents and not w.get("pic"))}']
    (REP/f'{lang}.txt').write_text('\n'.join(head + rep), encoding='utf-8'); print('\n'.join(head), '\nflags:', len(rep))
def dedupe(words, rep):
    seen, out = {}, []
    for w in words:
        if w['id'] in seen: rep.append(f'DUPLICATE dropped: {w["id"]} = {w["g"]} (kept {seen[w["id"]]})'); continue
        seen[w['id']] = w['g']; out.append(w)
    return out
def ext_pic(w, used):
    p = PICNAME.get(norm_piece(w['g'].split(',')[0])) if w['pos'] == 'noun' else None
    return p if p and norm_piece(w['g'].split(',')[0]) not in PICBLOCK else ''
NAMES = {'Tom','Mary','John','Ken','Ziri','Sami','Layla','Yanni','Carlos','María','Juan','Pedro','汤姆','玛丽','约翰','トム','メアリー','ケン','توم','ماري','سامي','ليلى','زيري'}
def labeler(words, lemma, free):
    """Gives a sentence the ids of the other listed words it uses ('u') and how many of its words are in no list ('x').
    lemma(token) -> word id or None. free(token) -> True for small grammar words, names and numbers, which need no learning."""
    pos = {w['id']: i for i, w in enumerate(words)}; new = {w['id'] for w in words if w.get('nu')}
    def lab(s, wid, toks):
        u, x = [], 0
        for t in toks:
            if not t or re.fullmatch(r'[\d\W_]+', t) or t in NAMES: continue
            i = lemma(t)
            if i in new and free(t): continue   # small words that were free before they joined the list stay free
            if i is None: x += 0 if free(t) else 1
            elif i != wid and i not in u: u.append(i)
        s['u'] = u; s['x'] = x; s['_k'] = (x > 0, max((pos.get(i, 99999) for i in u), default=0))
    return lab
LINED = {int(l.split('|')[0]) for f in (T/'literal').glob('*.txt') for l in open(f, encoding='utf-8') if l[0].isdigit()}
def pick_sents(cands, n=16):
    more = [c for c in cands if any(re.search(r'\w', t[0]) for i, t in enumerate(c[1]['t']) if i != c[1]['b'])]; cands = more or cands   # a gap with nothing around it teaches nothing
    cands.sort(key=lambda c: (c[1].get('_k', (0, 0))[0], c[1]['n'] not in LINED, c[1].get('_k', (0, 0)), c[0])); out, seen = [], set()   # first the ones that have a word by word line, then sentences made of the most common words first, so a beginner can read them
    for _, s in cands:
        k = s['en']
        if k in seen: continue
        seen.add(k); out.append(s)
        if len(out) == n: break
    return out

# ---------- Spanish and French ----------
def wiki(f):
    D = collections.defaultdict(list)
    for l in open(C/f, encoding='utf-8'):
        d = json.loads(l); D[NFC(d['w'])].append(d)
    return D
def allg(ss): return list(dict.fromkeys(g for s in ss for g in s['g']))
class Evidence:
    """Picks the dictionary meaning that real Tatoeba translations support. No support, no place in the game."""
    def __init__(self): self.n = 0; self.df = collections.Counter(); self.by = collections.defaultdict(list)
    def add(self, keys, en):
        st = frozenset(stemset(en)); self.n += 1; self.df.update(st)
        for k in set(keys):
            if len(self.by[k]) < 600: self.by[k].append(st)
    def best(self, key, glosses, verb=False):
        S = self.by.get(key, []); res = []
        if len(S) < 2: return None
        for gi, g in enumerate(glosses):
            g = re.sub(r'\((?:[^()]|\([^()]*\))*\)|\[.*?\]|“.*?”', '', g); gv = g.strip().startswith('to ')
            for p in re.split(r'[,;/:]', g):
                p = re.sub(r'\s+', ' ', p).strip(' .!?'); q = re.sub(r'^to ', '', p); P = stemset(q)
                if not P or len(p) > 24 or len(q.split()) > 3 or re.search(r'[^\x20-\x7eéèñç’]', p): continue
                h = sum(P <= x for x in S); rate = h / len(S); base = max(min(self.df[x] for x in P), 1) / self.n; lift = rate / base
                if h >= 2 and rate >= .12 and lift >= 6: res.append((rate * math.log(lift) / (1 + .03 * gi), rate, p if not gv or p.startswith('to ') else 'to ' + p, P))
        res.sort(key=lambda r: -r[0])
        if not res: return None
        a = res[0]; b = next((r for r in res[1:] if not (r[3] & a[3]) and r[1] >= .45 * a[1] and r[2].startswith('to ') == a[2].startswith('to ')), None)
        return a[2] + (', ' + re.sub('^to ', '', b[2]) if b and len(a[2] + b[2]) < 24 else '')
def good_senses(d): return [s for s in d['s'] if not s['fo'] and not (set(s['t']) & BADTAG)]
POSMAP = {'intj':('intj','phrase','noun','adv'),'num':('num','adj'),'conj':('conj','adv','prep'),'prep':('prep','adv','conj','noun','prep_phrase'),'pron':('pron','det','adv','particle'),'adv':('adv','phrase','particle','intj','adj','prep_phrase','noun'),'adj':('adj','det','num','noun','pron'),'noun':('noun',),'verb':('verb',)}
ELIDED = {'l':'le','d':'de','j':'je','qu':'que','n':'ne','s':'se','c':'ce','m':'me','t':'te','jusqu':'jusque','lorsqu':'lorsque','puisqu':'puisque','quoiqu':'quoique'}
ROMANCE = {   # what differs between the two languages built from Wiktionary
    'es': dict(word=r'[a-záéíóúüñ]+', tok=r'\w+', near=r'\b(el|la|los|las|un|una|mi|tu|su|este|esta|ese|esa|aquel|aquella|al|del|de|en|con|sin|por|para|nuestro|nuestra|mucho|mucha|poco|poca|hay|qué|tengo|tiene|otro|otra|gran|buen|buena|algún|alguna|ningún|ninguna|cada|más|como|es|son) $'),
    'fr': dict(word=r"[a-zàâäçéèêëîïôöùûüœæ'-]+", tok=r"(?:aujourd'hui|quelqu'un|peut-être|là-bas|après-midi|grand-(?:père|mère)s?|week-ends?|rendez-vous|petit-déjeuner|\w+)", near=r"\b((le|la|les|un|une|mon|ma|mes|ton|ta|tes|son|sa|ses|notre|votre|vos|nos|leur|ce|cet|cette|ces|au|aux|du|des|de|en|dans|avec|sans|pour|par|sur|quel|quelle|autre|grand|grande|petit|petite|bon|bonne|chaque|plus|comme|est|sont|a|ai|as|avez|avons) |[ld]')$")}
def build_rom(L):
    R = ROMANCE[L]; TOK = re.compile(R['tok'], re.I); fr = L == 'fr'
    D = wiki(f'{L}.jsonl'); F = load_freq(f'freq_{L}.txt'); rep = []; words = []
    if fr: F = {**F, **{k: F[k + "'"] for k in ELIDED if k + "'" in F}}
    def texts():
        for i, s, en in pairs(L): yield i, s.replace('’', "'").replace('\u202f', '\u00a0') if fr else s, en
    def gender(ds):
        g = {x for d in ds for s in good_senses(d)[:2] for x in s['t'] if x in ('masculine','feminine')}
        ga = next((d['ga'][0] for d in ds if d['ga'] and d['ga'][0]), '')
        if ga and ga[0] in 'mf': g = {'m':{'masculine'},'f':{'feminine'}}[ga[0]] if ga[:2] not in ('mf','m-','mfbysense') or ga in ('m','f') else {'masculine','feminine'}
        return g
    AART = {'agua','aula','arma','alma','águila','área','hambre','hacha','ala','ama','ave','arte','habla','ancla','arpa','alba','aula','asma','hada'}
    FIXED = {'mar':'el','azúcar':'el','color':'el','gafas':'las','vacaciones':'las','arte':'el','soldado':'el','médico':'el','calor':'el','puente':'el'}
    ASP = {w for w, ds in D.items() if any(d.get('h') for d in ds)} | {'onze', 'oui', 'ouistiti', 'yaourt', 'yacht', 'yoga', 'yen'} if fr else set()   # le héros, le onze: no l'
    FIXED_FR = {'mort':'feminine','amour':'masculine','après-midi':'masculine','bus':'masculine','gens':'masculine'}
    MANY = {'cheveux', 'gens', 'vacances', 'toilettes', 'lunettes', 'vêtements', 'nouvelles', 'parents', 'maths', 'mathématiques', 'ciseaux', 'fiançailles', 'environs', 'alentours', 'frais', 'épinards', 'pâtes', 'funérailles', 'ténèbres'}
    def article_fr(w, ds):   # (article, m or f): l' and les hide the gender, so it is kept beside them
        g = {'masculine', 'feminine'} & {FIXED_FR.get(w)} or gender(ds); sx = 'm/f' if len(g) == 2 else 'f' if 'feminine' in g else 'm' if g else ''
        if not sx: return '', ''
        if w in MANY: return 'les', sx
        if re.match('[aeiouhàâéèêîïôûœæ]', w) and w not in ASP: return "l'", sx
        return {'m': 'le', 'f': 'la', 'm/f': 'le/la'}[sx], ''
    def article(w, ds):
        if w in FIXED: return FIXED[w]
        g = gender(ds)
        if w == 'vacaciones': return 'las'
        if len(g) == 2: return 'el/la'
        if 'feminine' in g: return 'el' if w in AART else 'la'
        return 'el' if 'masculine' in g else ''
    def mk(w, pos, g, top, pic, tier, alts=()):
        ds = [d for d in D.get(w, []) if d['p'] in POSMAP.get(pos, (pos,))]
        gl = allg(s for d in ds for s in good_senses(d))
        e = dict(id=w, w=w, pos=pos, g=g, top=top, pic=pic, tier=tier, alt=list(alts), s=pieces(gl))
        if pos == 'noun':
            if fr: e['a'], e['sx'] = article_fr(w, ds); a = e['a']
            else: a = article(w, ds); e['a'] = a; e['f'] = 1 if a == 'el' and 'feminine' in gender(ds) else 0
            if not a and tier == 1: rep.append(f'NO GENDER: {w}')
        return e, gl
    skip = set()
    for r in core_rows():
        if r[L] == '-': continue
        w, *alts = r[L].split(';')
        e, gl = mk(w, r['pos'], r['en'], r['top'], r['pic'], 1, alts)
        if not gl: gl = allg(s for d in D.get(w, []) for s in d['s']); e['s'] = pieces(gl)
        if not gl: rep.append(f'NOT IN DICTIONARY, dropped: {w} = {r["en"]}'); continue
        if not confirms(r['en'], gl) and w not in OKAY.get(L, {}): rep.append(f'MEANING NOT CONFIRMED, dropped: {w} = {r["en"]} | source: {"; ".join(gl[:4])[:120]}'); continue
        for a in alts:
            if a not in D: rep.append(f'alternative not in dictionary: {a}')
        e['rank'] = min([F.get(x, (99999,))[0] for x in (w,)]); words.append(e); skip |= {w, *alts}
    words.sort(key=lambda e: 0); words = dedupe(words, rep)
    score = collections.Counter()
    for w, (rk, n) in F.items():
        ds = D.get(w)
        if not ds: continue
        lem = any(d['p'] in ('noun','verb','adj','adv') and good_senses(d) and not d['s'][0]['fo'] for d in ds)
        tg = {t for d in ds for s in d['s'] for t in s['fo'] if t} - {w}
        tot = (1 if lem else 0) + len(tg)
        if lem: score[w] += n/tot
        for t in tg: score[t] += n/tot
    lemma = {}
    for w in F:
        for d in D.get(w, []):
            for s in d['s']:
                for t in s['fo']:
                    if t: lemma.setdefault(w, set()).add(t)
    EV = Evidence()
    for i, s, en in texts():
        ts = [ELIDED.get(t, t) if fr else t for t in map(str.lower, TOK.findall(s))]
        if len(ts) < 14: EV.add([k for t in ts for k in ({t} if t in D else set()) | lemma.get(t, set())], en)
    ext = []; noev = 0; HAND = {r[0]: r for r in (l.split('|') for l in more('es'))} if L == 'es' else {}
    for w, _ in score.most_common():
        if L != 'es' and len(ext) >= EXT_TARGET: break
        if w in skip or w in HAND or len(w) < 3 or not re.fullmatch(R['word'], w): continue
        ds = [d for d in D.get(w, []) if d['p'] in ('noun','verb','adj','adv','conj','prep','pron','det') and good_senses(d)]
        if not ds or any('past' in x['t'] for d in D.get(w, []) for x in d['s'][:1]): continue
        opt = [(d, EV.best(w, allg(good_senses(d)))) for d in ds]; opt = [(d, g) for d, g in opt if g]
        if not opt: noev += 1; continue
        full = EV.best(w, allg(s for d in ds for s in good_senses(d)))
        d, g = next(((d, g) for d, g in opt if g.split(',')[0] == full.split(',')[0]), opt[0]); gl = allg(good_senses(d))
        if any(BLOCK.search(x) for x in gl) or norm_piece(g) == w or w in DROP.get(L, []): continue
        g = tidy(g, d['p'] == 'verb')
        e, _g = mk(w, d['p'], g, '', '', 2); 
        if d['p'] == 'noun' and not e['a']: continue
        if fr and d['p'] == 'noun': e['a'], e['sx'] = article_fr(w, [d])   # the gender that goes with this meaning: la tour, le tour
        elif d['p'] == 'noun' and len(gender([d])) == 2 and w.endswith('a'): e['a'] = article(w, [d])
        e['pic'] = ext_pic(e, None); ext.append(e)
    for w, pos, g in HAND.values():
        e, gl = mk(w, pos, g, '', '', 2); assert w not in skip, w
        if not gl or (pos == 'noun' and not e['a']): rep.append(f'HAND WORD NOT IN DICTIONARY AS {pos}, dropped: {w}'); continue
        for part in g.split(','):
            if not confirms(part.strip(), gl): rep.append(f'HAND MEANING NOT BACKED: {w} = {part.strip()} | source: {"; ".join(gl[:4])[:120]}')
        e['s'] = list(dict.fromkeys([*pieces([g]), *e['s']])); e['pic'] = ext_pic(e, None); ext.append(e)
    rep.append(f'extended words left out of the game, no sentence evidence for the meaning: {noev}'); DR = set(DROP.get(L, [])); words = grow('es', words, [e for e in ext if e['w'] not in DR], lambda w: (-score[w], w)) if L == 'es' else words + ext
    VERBY = {w['w'] for w in words if w['pos'] == 'noun' and any(d['p'] == 'verb' for d in D.get(w['w'], []))} if L == 'es' else set()
    idx = {w['w']: w for w in words}; cand = collections.defaultdict(list); rk = lambda t: F.get(t, (60000,))[0]
    def lem(t):
        t = t.lower(); t = ELIDED.get(t, t) if fr else t; w = idx.get(t)
        if w: return w['id']
        for d in D.get(t, []):
            for x in d['s']:
                for f in x['fo']:
                    if f in idx: return idx[f]['id']
    lab = labeler(words, lem, lambda t: rk(t.lower()) <= 150 or (t[0].isupper() and t.lower() not in F))
    for i, s, en in texts():
        toks = TOK.findall(s)
        if not 3 <= len(toks) <= 9: continue
        low = [t.lower() for t in toks]; hard = max(rk(t) for t in low)
        for m in TOK.finditer(s):
            w = idx.get(m[0].lower())
            if not w or len(cand[w['id']]) > 400 or low.count(m[0].lower()) > 1: continue
            if w['tier'] == 1 and not confirms(w['g'], [en]) and w['pos'] in ('noun','verb','adj'): continue
            if w['tier'] == 2 and not any(p and stemset(p) and stemset(p) <= stemset(en) for p in w['s'][:4]): continue
            nounlike = w['pos'] != 'noun' or re.search(R['near'], s[:m.start()].lower())
            if not nounlike and w['w'] in VERBY: continue   # ayuda: the help, or he helps?
            x = {'t': [[s[:m.start()]], [m[0]], [s[m.end():]]], 'b': 1, 'en': en, 'n': int(i)}; lab(x, w['id'], TOK.findall(s[:m.start()]) + TOK.findall(s[m.end():]))
            cand[w['id']].append((hard + len(s)*40 + (3000 if 'Tom' in s else 0) + (0 if nounlike else 9000), x))
    sents = {k: pick_sents(v) for k, v in cand.items() if v}
    dic = []
    def art(w, d): return '|'.join(x for x in article_fr(w, [d]) if x) if fr else {'masculine':'el','feminine':'la'}.get(next(iter(gender([d])), ''), '')
    for w, ds in D.items():
        for d in ds:
            gl = [s['g'][-1] for s in d['s'] if not s['fo'] and 'vulgar' not in s['t']]
            if gl and d['p'] not in ('name','character','symbol'): dic.append([w, art(w, d) if d['p'] == 'noun' else '', '; '.join(gl[:3])[:80], rk(w) if rk(w) < 60000 else 0])
    write(L, words, sents, dic, rep)

# ---------- Mandarin ----------
TONES = {'a':'āáǎà','e':'ēéěè','i':'īíǐì','o':'ōóǒò','u':'ūúǔù','ü':'ǖǘǚǜ'}
def mark(syl):
    m = re.fullmatch(r'([A-Za-zü:]+)([1-5])', syl.replace('u:', 'ü').replace('v', 'ü'))
    if not m: return syl
    s, t = m[1], int(m[2])
    if t == 5: return s
    i = next((s.index(v) for v in ('a','e') if v in s), None)
    if i is None: i = s.index('o') if 'ou' in s else max((s.rfind(v) for v in 'aeiouü'), default=-1)
    return s if i < 0 else s[:i] + TONES[s[i]][t-1] + s[i+1:]
def join_syl(ss): return ''.join(("'" if i and unicodedata.normalize('NFD', x)[0] in 'aoe' else '') + x for i, x in enumerate(ss))
def pyjoin(p): return join_syl([mark(s) for s in p.split()]) if len(p.split()) < 5 else ' '.join(mark(s) for s in p.split())
def cedict():
    D = collections.defaultdict(list); tr, si = set(), set()
    for l in gzip.open(C/'cedict.gz', 'rt', encoding='utf-8'):
        m = re.match(r'(\S+) (\S+) \[(.*?)\] /(.*)/', l)
        if m: D[m[2]].append((m[3], m[4].split('/'))); tr |= set(m[1]); si |= set(m[2])
    return D, tr - si
def build_zh():
    import jieba, logging; jieba.setLogLevel(logging.ERROR)
    from pypinyin import pinyin, Style
    D, trad = cedict(); F = load_freq('freq_zh_cn.txt'); rep = []; words = []
    H = {x['s']: x for x in json.load(open(C/'hsk.json'))}
    def info(w, force=None):
        al = [(p, [re.sub(r'\s*\(?CL:.*', '', x) for x in g if not x.startswith('CL:')]) for p, g in D.get(w, [])]; low = [x for x in al if not x[0][0].isupper()]
        ents = [(p, [x for x in g if x]) for p, g in (low or al) if any(g) and not re.match(r'(old )?variant of|used in|see ', g[0])]
        if not ents: return None
        rs = {}
        for p, g in ents: rs.setdefault(p.lower(), []).extend(x for s in g for x in re.split(r';', s) if not re.search(r'\(Tw\)|surname|variant|abbr\.| pr\. ', x))
        want = ' '.join(x[0] for x in pinyin(w, style=Style.TONE3, neutral_tone_with_five=True)).replace('v', 'u:')
        if force: want = force
        key = want if want in rs else next(iter(rs))
        return key, rs[key], [pyjoin(k) for k in rs if k != key], want in rs
    def mk(w, pos, g, top, pic, tier, alts=(), force=None):
        x = info(w, force)
        if not x: return None
        num, gl, other, sure = x
        return dict(id=w, w=w, r=pyjoin(num), nr=other, pos=pos, g=g, top=top, pic=pic, tier=tier, alt=list(alts), s=pieces(gl)), gl, sure
    skip = set()
    for r in core_rows():
        if r['zh'] == '-': continue
        main, *alts = r['zh'].split(';'); w, _, fo = main.partition('/'); x = mk(w, r['pos'], r['en'], r['top'], r['pic'], 1, alts, fo)
        if not x: rep.append(f'NOT IN DICTIONARY, dropped: {w} = {r["en"]}'); continue
        e, gl, sure = x
        if not confirms(r['en'], gl) and w not in OKAY.get('zh', {}): rep.append(f'MEANING NOT CONFIRMED, dropped: {w} = {r["en"]} | source: {"; ".join(gl[:5])[:120]}'); continue
        if not sure and len(D[w]) > 1 and not fo: rep.append(f'READING from first dictionary entry, check: {w} {e["r"]}')
        words.append(e); skip |= {w, *alts}
    EV = Evidence(); noev = 0
    for i, s, en in pairs('zh'):
        if len(s) < 26 and not set(s) & trad: EV.add([t for t in jieba.cut(s)], en)
    words = dedupe(words, rep); ext = []
    PM = {'v':'verb','n':'noun','a':'adj','d':'adv','vn':'verb','an':'adj','ad':'adv'}
    lv = lambda x: min([int(l[1:]) for l in x['l'] if l[0] in 'on' and l[1:].isdigit()] or [9])
    first = set(FIRST['zh']); HAND = {}; OUT_ = set()
    for l in more('zh'):
        if l[0] == '-': OUT_.add(l[1:]); continue
        k, g = l.split('=', 1); w, _, fo = k.partition('/'); HAND[w] = (g, ' '.join({'一': 'yi1', '不': 'bu4'}.get(c, p) if p[-1] != '5' else p for c, p in zip(w, fo.replace('ü', 'u:').split())) if fo else None)
    order = {w: (max(0, lv(x) - 2), F.get(w, (60000,))[0], w) for w, x in H.items()}; base = lambda w: w[:-1] if w[-1] == '儿' and len(w) > 2 else None
    BAD = re.compile(r"^(old |archaic |erhua )?variant of|^used in|^see |surname|\(Tw\)|^abbr\. for|also pr\.|\(old\)|\(archaic\)|\(literary\)|\(dialect\)|Taiwan pr|^\(bound form\)$|^CL:|^also written|^equivalent of"); none = []
    for w in sorted(H, key=order.get):
        x = H[w]; hand = HAND.get(w)
        if w in skip or w in OUT_: continue
        if w in first:   # the first list: the meaning comes from the sentences, as before
            i = info(w); rs = collections.defaultdict(list)
            for p, gs in D[w]:
                if not p[0].isupper(): rs[p.lower()] += [re.sub(r'\s*\(?CL:.*', '', y) for g in gs for y in g.split(';')]
            allr = [y for v in rs.values() for y in v]; g = EV.best(w, allr); own = [p for p, v in rs.items() if EV.best(w, v) and EV.best(w, v).split(',')[0] == g.split(',')[0]]; num = i[0] if i[0] in own else own[0] if own else i[0]; g = tidy(g); gl = None
        else:            # added later: the first short dictionary meaning, or the one in more_zh.txt
            rs = collections.OrderedDict()
            for p, gs in D.get(w, []):
                if not (p[0].isupper() and len(D[w]) > 1): rs.setdefault(p.lower(), []).extend(y.strip() for g in gs for y in g.split(';'))
            want = hand and hand[1] or ' '.join(p[0] for p in pinyin(w, style=Style.TONE3, neutral_tone_with_five=True)).replace('v', 'u:'); flat = re.sub(r'\d', '', want)
            num = want if want in rs else next((p for p in rs if re.sub(r'\d', '', p) == flat), None) if not (hand and hand[1]) else want
            num = num or next(iter(rs), None) or want; al = rs.get(num) or [y for v in rs.values() for y in v]; gl = [y for y in al if y and not BAD.search(y)] or al
            if not hand:
                if w in DROP.get('zh', []) or not rs: none.append(w); continue
                g = short_gloss(gl) if gl else None
                if not g: none.append(w); continue
                g = tidy(re.sub(r'^lit\. ', '', re.sub(r"\bsb('s)?\b", r'someone\1', re.sub(r'\bsth\b', 'something', g))))
            else:
                g = hand[0]
                for part in g.split(','):
                    if rs and '(' not in part and not confirms(part.strip(), al): rep.append(f'HAND MEANING NOT BACKED: {w} {num} = {part.strip()} | source: {"; ".join(al[:4])[:110]}')
        pos = 'verb' if g.startswith('to ') else next((PM[p] for p in x.get('p', []) if p in PM and PM[p] != 'verb'), 'noun')
        if gl is None: e, _, _ = mk(w, pos, g, '', '', 2, (), num)
        else: e = dict(id=w, w=w, r=pyjoin(num), nr=[pyjoin(k) for k in rs if k != num], pos=pos, g=g, top='', pic='', tier=2, alt=[], s=list(dict.fromkeys([*pieces([g]), *pieces(gl)])))
        e['pic'] = ext_pic(e, None); ext.append(e)
    have = {e['w']: e for e in words + ext}; twin = lambda e: base(e['w']) in have and e['w'] not in first and stemset(e['g']) & stemset(have[base(e['w'])]['g']); ext = [e for e in ext if not twin(e)]   # 女孩儿 is 女孩 again
    rep.append(f'HSK words with no short meaning, left out: {len(none)}: ' + ' '.join(none)); rep.append('hand words that are not in the HSK list: ' + ' '.join(w for w in HAND if w not in H))
    words = grow('zh', words, ext, lambda w: order[w]); ext = []
    rep.append(f'extended words left out of the game, no sentence evidence for the meaning: {noev}'); words += ext; idx = {w['w']: w for w in words}; cand = collections.defaultdict(list)
    tr = {}
    for r in tsv('cmn_t.bz2'):
        if r[2] == 'Latn': tr[r[0]] = re.sub(r'[^a-z]', '', r[4].lower().replace('u:', 'u').replace('ü','u').replace('v','u'))
    rk = lambda t: F.get(t, (30000,))[0]; checked = 0; lab = labeler(words, lambda t: idx[t]['id'] if t in idx else None, lambda t: rk(t) <= 150)
    for i, s, en in pairs('zh'):
        if not 4 <= len(s) <= 16 or set(s) & trad or '於' in s or re.search(r'[A-Za-z0-9α-ωΑ-Ω]', s): continue
        toks = list(jieba.cut(s)); hard = max(rk(t) for t in toks if re.match(r'\w', t)) if any(re.match(r'\w', t) for t in toks) else 9e9
        hit = [k for k, t in enumerate(toks) if t in idx and toks.count(t) == 1]
        if not hit: continue
        py = [p[0] for p in pinyin(s, style=Style.TONE, errors=lambda x: list(x))]
        if len(py) != len(s): continue
        ok = i in tr and re.sub(r'[^a-z]', '', ''.join(c for c in unicodedata.normalize('NFD', ''.join(py).lower()) if not unicodedata.combining(c))) == tr[i]
        checked += ok; out = []; p = 0
        for t in toks: out.append([t, join_syl(py[p:p+len(t)])] if re.match(r'\w', t) else [t]); p += len(t)
        for k in hit:
            w = idx[toks[k]]
            if len(cand[w['id']]) > 400: continue
            if not (confirms(w['g'].split(',')[0], [en]) or any(stemset(q) and stemset(q) <= stemset(en) for q in w['s'][:6])) and w['pos'] in ('noun','verb','adj'): continue
            o = [list(x) for x in out]; o[k] = [toks[k], w['r']]; x = {'t': o, 'b': k, 'en': en, 'n': int(i)}; lab(x, w['id'], [t for j, t in enumerate(toks) if j != k and re.match(r'\w', t)])
            cand[w['id']].append((hard + len(s)*300 - (3000 if ok else 0) + (3000 if '汤姆' in s else 0), x))
    sents = {k: pick_sents(v) for k, v in cand.items() if v}
    dic = [[w, pyjoin(p), '; '.join(x for x in g if 'CL:' not in x)[:80], rk(w) if rk(w) < 30000 else 0] for w, es in D.items() for p, g in es if not re.match(r'(old )?variant of', g[0])]
    write('zh', words, sents, dic, rep)

# ---------- Japanese ----------
K2H = lambda s: ''.join(chr(ord(c) - 0x60) if 'ァ' <= c <= 'ヶ' else c for c in s)
ROM = {}
for row, cs in {'':'あいうえお','k':'かきくけこ','s':'さしすせそ','t':'たちつてと','n':'なにぬねの','h':'はひふへほ','m':'まみむめも','r':'らりるれろ','g':'がぎぐげご','z':'ざじずぜぞ','d':'だぢづでど','b':'ばびぶべぼ','p':'ぱぴぷぺぽ'}.items():
    for v, c in zip('aiueo', cs): ROM[c] = row + v
ROM.update({'や':'ya','ゆ':'yu','よ':'yo','わ':'wa','を':'o','ん':'n','し':'shi','ち':'chi','つ':'tsu','ふ':'fu','じ':'ji','ぢ':'ji','づ':'zu','ゔ':'vu','ゐ':'i','ゑ':'e'})
for c, b in {'き':'ky','ぎ':'gy','し':'sh','じ':'j','ち':'ch','に':'ny','ひ':'hy','び':'by','ぴ':'py','み':'my','り':'ry'}.items():
    for v, s in zip('auo', 'ゃゅょ'): ROM[c+s] = b + v
ROM.update({'ふぁ':'fa','ふぃ':'fi','ふぇ':'fe','ふぉ':'fo','てぃ':'ti','でぃ':'di','うぃ':'wi','うぇ':'we','うぉ':'wo','しぇ':'she','じぇ':'je','ちぇ':'che','ゔぁ':'va','ゔぃ':'vi','ゔぇ':'ve','ゔぉ':'vo','でゅ':'dyu','とぅ':'tu','どぅ':'du','つぁ':'tsa','ふゅ':'fyu'})
MAC = {'a':'ā','i':'ī','u':'ū','e':'ē','o':'ō'}
def romaji(k, verb=False):
    """Hepburn with long vowel marks. A verb's final u stays separate (omou, not omō)."""
    k = K2H(k); out = ''; i = 0; dbl = False
    while i < len(k):
        c = k[i:i+2] if k[i:i+2] in ROM else k[i]; i += len(c)
        if c == 'っ': dbl = True; continue
        if c == 'ー': out = out[:-1] + MAC.get(out[-1:], out[-1:]); continue
        r = ROM.get(c, c)
        if dbl: r = ('t' if r.startswith('ch') else r[:1]) + r; dbl = False
        if c in 'あいうえお' and out and not (verb and i >= len(k) and c == 'う'):
            p = out[-1]
            if (p == 'o' and c in 'うお') or (p == 'u' and c == 'う') or (p == 'a' and c == 'あ') or (p == 'e' and c == 'え'): out = out[:-1] + MAC[p]; continue
        if r[0] in 'aiueoy' and out.endswith('n') and k[i-len(c)-1:i-len(c)] == 'ん': out += "'"
        out += r
    return out
KANJI = re.compile(r'[一-鿿々]')
def jmdict():
    S, byform = {}, collections.defaultdict(list)
    for e in re.findall(r'<entry>.*?</entry>', gzip.open(C/'jmdict.gz', 'rt', encoding='utf-8').read(), re.S):
        ks = re.findall(r'<keb>(.*?)</keb>', e)
        rs = [(m[0], re.findall(r'<re_restr>(.*?)</re_restr>', m[1]), 'ok;' in m[1] or 'ik;' in m[1] or 'sk;' in m[1]) for m in re.findall(r'<r_ele>\s*<reb>(.*?)</reb>(.*?)</r_ele>', e, re.S)]
        sen = [([re.sub('&quot;', '"', g) for g in re.findall(r'<gloss[^>]*>(.*?)</gloss>', s)], re.findall(r'<misc>&(.*?);', s), re.findall(r'<pos>&(.*?);', s)) for s in re.findall(r'<sense>(.*?)</sense>', e, re.S)]
        x = dict(q=re.search(r'<ent_seq>(\d+)', e)[1], k=ks, r=rs, s=sen, pri=len(re.findall(r'_pri>', e))); S[x['q']] = x
        for f in ks + [r[0] for r in rs]: byform[f].append(x)
    return S, byform
def build_ja():
    from janome.tokenizer import Tokenizer
    S, BF = jmdict(); F = load_freq('freq_ja.txt'); rep = []; words = []
    KD = {m[0]: '; '.join(re.findall(r'<meaning>(.*?)</meaning>', m[1])[:3]) for m in re.findall(r'<character>\s*<literal>(.*?)</literal>(.*?)</character>', gzip.open(C/'kanjidic.gz', 'rt', encoding='utf-8').read(), re.S)}
    def readings(w): return [r[0] for x in BF.get(w, []) if w in x['k'] for r in x['r'] if not r[2] and (not r[1] or w in r[1])]
    def mk(w, rd, pos, g, top, pic, tier, gl, alts=()):
        h = K2H(rd); verb = pos == 'verb' and w.endswith('う')
        e = dict(id=w if not KANJI.search(w) or rd == w else w, w=w, r=h if KANJI.search(w) else '', t=romaji(h if KANJI.search(w) else w, verb), nr=sorted({K2H(x) for x in readings(w)} - {h}) if KANJI.search(w) else [],
                    pos=pos, g=g, top=top, pic=pic, tier=tier, alt=list(alts), s=pieces(gl), k=[[c, KD[c]] for c in w if c in KD])
        if w in ('こんにちは','こんばんは','では','それでは','または','あるいは','実は','もしくは','とは','には'): e['t'] = {'または': 'mata wa', '実は': 'jitsu wa'}.get(w, e['t'][:-2] + 'wa')
        return e
    skip = set()
    for r in core_rows():
        if r['ja'] == '-': continue
        main, *alts = r['ja'].split(';'); w, _, rd = main.partition('/'); rd = rd or w
        es = [x for x in BF.get(w, []) if any(K2H(y[0]) == K2H(rd) for y in x['r'])]
        if w == '私たち': es = es or BF.get('私達', [])
        gl = [g for x in sorted(es, key=lambda x: -x['pri']) for s in x['s'] for g in s[0]]
        if not gl: rep.append(f'NOT IN DICTIONARY, dropped: {w} ({rd}) = {r["en"]}'); continue
        if not confirms(r['en'], gl) and w not in OKAY.get('ja', {}): rep.append(f'MEANING NOT CONFIRMED, dropped: {w} {romaji(rd)} = {r["en"]} | source: {"; ".join(gl[:6])[:120]}'); continue
        words.append(mk(w, rd, r['pos'], r['en'], r['top'], r['pic'], 1, gl, alts)); skip |= {w, K2H(rd), *[a.split('/')[0] for a in alts]}
    words = dedupe(words, rep); rows = []; EV = Evidence(); noev = 0; tk = Tokenizer(); TOK = {}
    for i, s, en in pairs('ja'):
        if len(s) <= 24: TOK[i] = ts = list(tk.tokenize(s)); EV.add([t.base_form for t in ts] + [t.surface for t in ts], en)
    for n in (5, 4, 3, 2, 1):
        for q, kana, kanji, g in list(csv.reader(open(C/f'jlpt_n{n}.csv', encoding='utf-8')))[1:]:
            kanji = re.split(r'[,;、･・]', kanji)[0].strip(); kana = re.split(r'[,;、･・]', kana)[0].strip(); w = kanji or kana
            stem = w if len(w) < 2 or 'う' > K2H(w[-1]) else w
            rows.append((n, min(F.get(w, (99999,))[0], F.get(w[:-1], (99999,))[0] + 200 if len(w) > 2 else 99999), q, kana, kanji, g))
    rows.sort(key=lambda r: (-r[0], r[1])); ext = []; seen = set(skip)
    for n, _, q, kana, kanji, g in rows:
        if len(ext) >= EXT_TARGET: break
        x = S.get(q)
        if not x or K2H(kana) not in [K2H(r[0]) for r in x['r']]: rep.append(f'JLPT reading not in JMdict, skipped: {kanji} {kana}'); continue
        w = kanji or kana
        if 'uk' in x['s'][0][1] or not kanji: w = kana
        if w in seen or K2H(w) in skip or '～' in w or '~' in w: continue
        ps = x['s'][0][2]; pos = 'verb' if any(re.match(r'v(1|5|k|s-|z|r|n)', p) for p in ps) else 'adj' if any(p.startswith('adj-i') or p == 'adj-na' for p in ps[:1]) else 'adv' if ps[:1] == ['adv'] else 'noun'
        gl = [y for s in x['s'] for y in s[0]]; s1 = EV.best(w, [re.sub(r',(?=\S)', ', ', g.strip('"'))] + gl)
        if not s1: noev += 1; continue
        if any(BLOCK.search(y) for y in gl + [g]): continue
        s1 = tidy(s1)
        if w in DROP.get('ja', []): continue
        if pos == 'verb' and not s1.startswith('to '): s1 = 'to ' + s1
        if s1.startswith('to ') and pos != 'verb': pos = 'verb'
        e = mk(w, kana, pos, s1, '', '', 2, [g] + gl); e['pic'] = ext_pic(e, None); ext.append(e); seen.add(w)
    rep.append(f'extended words left out of the game, no sentence evidence for the meaning: {noev}'); words += ext; idx = {w['w']: w for w in words}; cand = collections.defaultdict(list)
    tr = {}
    for r in tsv('jpn_t.bz2'):
        if r[2] == 'Hrkt': tr[r[0]] = K2H(re.sub(r'\[[^|\]]*\|([^\]]*)\]', lambda m: m[1].replace('|', ''), r[4]))
    bad = n = 0; clean = lambda s: re.sub(r'[^ぁ-んー]', '', s); byk = {}
    for w in words: byk.setdefault(w['w'], w['id']); byk.setdefault(K2H(w['w']), w['id'])
    lab = labeler(words, lambda t: byk.get(t) or byk.get(K2H(t)), lambda t: F.get(t, (99999,))[0] <= 150)
    for i, s, en in pairs('ja'):
        if not 4 <= len(s) <= 18 or i not in tr or re.search(r'[A-Za-z0-9０-９]', s): continue
        ts = TOK.get(i) or list(tk.tokenize(s)); n += 1
        rd = [K2H(t.reading) if t.reading != '*' else K2H(t.surface) for t in ts]
        if clean(''.join(rd)) != clean(tr[i]): bad += 1; continue
        hit = [k for k, t in enumerate(ts) if t.surface in idx and (idx[t.surface].get('r') or K2H(t.surface)) == rd[k] and t.part_of_speech.split(',')[0] not in ('助詞','助動詞','記号')]
        ph = [K2H(t.phonetic) if t.phonetic != '*' else K2H(t.surface) for t in ts]
        for k in hit:
            w = idx[ts[k].surface]
            if len(cand[w['id']]) > 300 or sum(t.surface == w['w'] for t in ts) > 1: continue
            if not (confirms(w['g'].split(',')[0], [en]) or any(stemset(q) and stemset(q) <= stemset(en) for q in w['s'][:6])) and w['pos'] in ('noun','verb','adj'): continue
            out, b, vb, lm = [], None, False, []
            for j, t in enumerate(ts):
                p = t.part_of_speech.split(','); glue = out and j not in (k, k+1) and vb and (p[0] == '助動詞' or p[1] in ('接続助詞','接尾') and t.surface in ('て','で','ば','た','れる','られる','せる','させる') or (p[0] == '動詞' and p[1] in ('非自立','接尾')))
                if j == k+1 and w['pos'] in ('verb','adj') and p[0] == '助動詞' and t.surface not in ('です','だ','でしょ','でしょう','だろ','らしい'): b = None; break
                if j == k: b = len(out)
                if glue: out[-1][0] += t.surface; out[-1][1] += rd[j]; out[-1][2] += ph[j]
                elif p[0] == '記号': out.append([t.surface]); lm.append(''); vb = False
                else: out.append([t.surface, rd[j], ph[j]]); lm.append('' if p[0] in ('助詞','助動詞') or p[1] in ('固有名詞','数','非自立','接尾') else t.base_form if t.base_form != '*' else t.surface); vb = p[0] in ('動詞','形容詞') 
                if p[0] == '助動詞' and glue: vb = True
            if b is None: continue
            o = [x if len(x) == 1 else [x[0], x[1] if KANJI.search(x[0]) else '', romaji(x[2], True)] for x in out]; o[b][2] = w['t']; x = {'t': o, 'b': b, 'en': en, 'n': int(i)}; lab(x, w['id'], [l for j, l in enumerate(lm) if j != b])
            cand[w['id']].append((len(s)*10 + (200 if 'トム' in s else 0) + max(0, 12 - len(s)) * 2, x))
    rep.append(f'sentences dropped because two furigana sources disagreed: {bad} of {n}')
    sents = {k: pick_sents(v) for k, v in cand.items() if v}; dic = []
    for x in S.values():
        w = x['k'][0] if x['k'] and 'uk' not in (x['s'][0][1] if x['s'] else []) else x['r'][0][0]
        g = [y for s in x['s'] if 'vulg' not in s[1] for y in s[0]]
        if g: dic.append([w, K2H(x['r'][0][0]) if KANJI.search(w) else '', '; '.join(g[:5])[:80], 1 if x['pri'] else 0, romaji(x['r'][0][0], any(p.startswith('v5u') for q in x['s'] for p in q[2]))])
    write('ja', words, sents, dic, rep)

# ---------- Arabic ----------
HAR = 'ًٌٍَُِّْ'
def bare(s): return ''.join(c for c in NFC(s) if c not in HAR + 'ٰـ').replace('ٱ', 'ا')
CON = dict(zip('بتثجحخدذرزسشصضطظعغفقكلمنهويءأإؤئة', ['b','t','th','j','ḥ','kh','d','dh','r','z','s','sh','ṣ','ḍ','ṭ','ẓ','ʿ','gh','f','q','k','l','m','n','h','w','y','ʾ','ʾ','ʾ','ʾ','ʾ','']))
def translit(s):
    """Arabic with full vowel marks -> latin letters"""
    s = NFC(s); out = []; V = {'َ':'a','ُ':'u','ِ':'i','ً':'an','ٌ':'un','ٍ':'in'}; i = 0; n = len(s)
    while i < n:
        c = s[i]; ms = ''; j = i + 1
        while j < n and s[j] in HAR + 'ٰ': ms += s[j]; j += 1
        v = next((V[m] for m in ms if m in V), ''); prev = out[-1] if out else ''
        if c == 'ا' or c == 'ٱ' or c == 'ى':
            if v in ('an',): out.append('an')
            elif i == 0: out.append(v or ('a' if s[1:2] == 'ل' else ''))
            elif prev.endswith('a') and s[i-1] != 'ً': out[-1] = prev[:-1] + 'ā'
            elif prev.endswith('an'): pass
        elif c == 'آ': out.append(('' if i == 0 else 'ʾ') + 'ā')
        elif c == 'ـ': pass
        elif c in 'وي' and not v and 'ّ' not in ms and 'ْ' not in ms and prev.endswith('u' if c == 'و' else 'i'): out[-1] = prev[:-1] + ('ū' if c == 'و' else 'ī')
        elif c in CON:
            k = CON[c]
            if i == 0 and c in 'أإ': k = ''
            if 'ّ' in ms: k += k
            if 'ٰ' in ms: v = 'ā'
            out.append(k + v)
        i = j
    r = ''.join(out); r = re.sub(r'^al(?=.)', 'al-', r) if s.startswith('الْ') else re.sub(r'^al(sh|th|dh|.)', lambda m: 'a' + m[1][:len(m[1])//2 or 1] + '-', r) if s.startswith('ال') else r
    if s.endswith('اة'): r += 'h'
    if s.startswith('الْآ'): r = 'al-ʾā' + r.split('ā', 1)[1]
    return r
def fits(root, w):
    """Do the root letters appear in the word in order? Weak letters may drop out only when the word has none."""
    W = set('ويءاأإؤئآىٱ'); n = lambda x: ['W' if c in W else c for c in re.sub('[ًٌٍَُِْٰ ]', '', re.sub('(.)([ًٌٍَُِ]?)ّ([ًٌٍَُِ]?)', r'\1\1', NFC(x))) if c != 'ة']
    def sub(r, a): it = iter(a); return all(c in it for c in r)
    a, r = n(w), n(root); return sub(r, a) or ('W' not in a and sub([c for c in r if c != 'W'], a))
def build_ar():
    D0 = [json.loads(l) for l in open(C/'ar.jsonl', encoding='utf-8')]; F = load_freq('freq_ar.txt'); rep = []; words = []
    D = collections.defaultdict(list); ATT = collections.defaultdict(set); WD = collections.defaultdict(set)
    full = lambda x: re.sub(r'([ء-ي])(?=ا)(?<![اآىو])', lambda m: m[1] + '\u064e', NFC(x)).replace('\u064e\u064e', '\u064e')   # the short a before alif is always there, some entries leave it out
    canon = lambda d: [full(f[0]) for f in d['f'] if 'canonical' in f[2]] or [NFC(d['w'])]
    nrm = lambda s: re.sub(r'اِ(?=.ْ)', 'ا', NFC(s)).replace('ٱ', 'ا').replace('لَكِ', 'لٰكِ').replace('اً', 'ًا')
    for d in D0: 
        D[bare(d['w'])].append(d)
        for c in canon(d): ATT[bare(c)].add(nrm(c))
        for f in d['f']:
            if 'plural' in f[2] or 'non-past' in f[2]: ATT[bare(f[0])].add(nrm(f[0]))
    for x in json.load(open(C/'wd_ar_lex.json'))['results']['bindings']: v = x['lem']['value']; WD[bare(v)].add(nrm(v)); ATT[bare(v)].add(nrm(v))
    def variants(w, seed):
        """wrong readings: same letters, other short vowels. Never a reading that any source lists as real."""
        rnd = random.Random(seed); pos = [i for i, c in enumerate(w) if c in 'َُِ' and i < len(w) - 1 and not (w[i+1] in 'اويى' and (i+2 >= len(w) or w[i+2] not in HAR))]
        real = ATT[bare(w)] | {nrm(w)}; out = []
        combos = [(p,) for p in pos] + list(itertools.combinations(pos, 2)); opts = []
        for cb in combos:
            for vs in itertools.product('َُِ', repeat=len(cb)):
                x = list(w)
                for p, v in zip(cb, vs): x[p] = v
                x = ''.join(x)
                if x != w: opts.append(x)
        for i, c in enumerate(w):
            if c == 'ّ': opts.append(w[:i] + w[i+1:])
        rnd.shuffle(opts); tl = {translit(w)}
        for x in opts:
            if re.search('إ[َُ]|أِ', x): continue
            if nrm(x) in real or translit(x) in tl or any(nrm(x).rstrip(HAR) == r.rstrip(HAR) for r in real): continue
            tl.add(translit(x)); out.append([x, translit(x)])
            if len(out) == 4: break
        return out
    ROMAP = [('ṯ','th'),('ḵ','kh'),('ḏ','dh'),('ḡ','gh'),('š','sh'),('ʔ','ʾ'),('ʕ','ʿ')]
    def rom(s):
        for a, b in ROMAP: s = s.replace(a, b)
        return s.lstrip('ʾ')
    def mk(w, d, pos, g, top, pic, tier, gl, alts=()):
        rs = [f[0] for f in d['f'] if f[2] == ['romanization'] or 'romanization' in f[2]] if d else []
        t = translit(w); src = rom(rs[0]) if rs else ''
        if src and src != t: rep.append(f'transliteration differs from source: {w} mine {t} source {src}')
        e = dict(id=w, w=w, t=t, pos=pos, g=g, top=top, pic=pic, tier=tier, alt=list(alts), s=pieces(gl), rx=variants(w, w))
        if d and pos == 'noun':
            pl = next((NFC(f[0]) for f in d['f'] if 'plural' in f[2] and any(c in HAR for c in f[0]) and 'dual' not in f[2]), '')
            pl = re.sub(r'([ء-ي]ّ?)(?=ا)', lambda m: m[0] if m[1][0] in 'اآى' or (m[1] == 'و' and pl[m.start()-1:m.start()] == 'ُ') else m[1] + '\u064e', pl); pl = re.sub('[\u064e\u064f]$', '', NFC(pl))   # add the short a some entries leave out, drop case endings
            if pl and nrm(pl) != nrm(w) and w not in ('عِلِّيَّة', 'شِوَاء'): e['pl'] = [pl, translit(pl)]
            e['f'] = 1 if any('feminine' in f[2] for f in d['f'] if 'canonical' in f[2]) else 0
        if d:
            m = re.search(r'root ([ء-ي](?: [ء-ي]){2,3})', ' '.join(d['rc'])); rt = m[1] if m else next((' '.join(x for x in a if re.fullmatch('[ء-ي]', x or '')) for a in d['root']), '') if d['root'] else ''
            if not rt and d['root']: rt = next((x for x in d['root'][0] if re.fullmatch(r'[ء-ي]( [ء-ي]){2,3}', x or '')), '')
            e['root'] = rt if len(rt.split()) >= 3 and pos in ('noun', 'verb', 'adj') and fits(rt, w) and w not in ('اِسْم', 'قَهْوَة', 'جِعَة') else ''
        return e
    skip = set(); stats = collections.Counter()
    for r in core_rows():
        if r['ar'] == '-': continue
        w, *alts = r['ar'].split(';'); ds = [d for d in D.get(bare(w), []) if nrm(w) in {nrm(c) for c in canon(d)} or nrm(w).rstrip(HAR) in {nrm(c).rstrip(HAR) for c in canon(d)}]
        ds.sort(key=lambda d: (d['p'] not in POSMAP.get(r['pos'], (r['pos'],)), not confirms(r['en'], allg(good_senses(d)))))
        gl = allg(s for d in ds for s in good_senses(d))
        if not confirms(r['en'], gl): gl = allg(s for d in ds for s in d['s'] if not s['fo'] and not set(s['t']) & (BADTAG - {'rare'})) or allg(s for d in ds for s in d['s'])   # Wiktionary's "rare" tag here is often about one verb pattern
        okd = next((d for d in ds if confirms(r['en'], allg(good_senses(d)))), ds[0] if ds else None)
        if not gl: rep.append(f'VOWELLED FORM NOT IN WIKTIONARY, dropped: {w} = {r["en"]} | there: {", ".join(sorted(ATT[bare(w)]))[:100]}'); continue
        if not confirms(r['en'], gl) and w not in OKAY.get('ar', {}): rep.append(f'MEANING NOT CONFIRMED, dropped: {w} = {r["en"]} | source: {"; ".join(gl[:5])[:120]}'); continue
        e = mk(w, okd, r['pos'], r['en'], r['top'], r['pic'], 1, gl, alts)
        two = nrm(w).rstrip(HAR) in {x.rstrip(HAR) for x in WD[bare(w)]}; stats['two sources' if two else 'one source'] += 1
        if not two: e['one'] = 1; rep.append(f'vowel marks in one source only: {w} = {r["en"]}')
        words.append(e); skip |= {w, bare(w), *alts}
    rep.append(f'core vowel marks: {dict(stats)}'); words = dedupe(words, rep)
    score = collections.Counter()
    for w, (rk, n) in F.items():
        b = bare(w); tried = [(b, 1)] + [(b[len(p):], 1) for p in ('ال','وال','بال','لل','و') if b.startswith(p) and len(b) - len(p) >= 2]
        for x, _ in tried:
            if x in D: score[x] += n; break
    EV = Evidence(); VF = collections.defaultdict(set)
    for d in D0:
        if d['p'] == 'verb':
            b = bare(canon(d)[0]); np = next((bare(f[0]) for f in d['f'] if 'non-past' in f[2]), '')
            fs = {b} | {b + x for x in ('ت','نا','وا','ه','ها')} | ({p + np[1:] for p in 'يتأنا'} | {p + np[1:] + x for p in 'يت' for x in ('ون','ين','ه','ها')} if np else set())
            for f in fs: VF[f].add('v:' + b)
    for i, s, en in pairs('ar'):
        ks = []
        for m in re.findall(r'[ء-ْٰ]+', s):
            b = bare(m); ks += [b, *VF.get(b, ())]
            for p in ('ال','وال','بال','لل','و','ب','ل'):
                if b.startswith(p) and len(b) - len(p) >= 2: ks += [b[len(p):], *VF.get(b[len(p):], ())]
        EV.add(ks, en)
    ext = []; amb = 0; un = 0; noev = 0
    for b, _ in score.most_common():
        if len(ext) >= EXT_TARGET: break
        if b in skip or len(b) < 2: continue
        al = F.get('ال' + b, (0, 0))[1]; own = F.get(b, (0, 0))[1]
        cs = [d for d in D[b] if d['p'] in ('noun','adj','verb','adv','prep','conj','pron') and allg(good_senses(d))]; opt = []
        for d in cs:
            g = EV.best('v:' + b if d['p'] == 'verb' else b, allg(good_senses(d)))
            if g: opt.append((d, g))
        if not opt: noev += 1; continue
        top_ = EV.best(b, allg(s for d, _ in opt for s in good_senses(d))); d, g = next(((d, g) for d, g in opt if top_ and g.split(',')[0] == top_.split(',')[0]), opt[0]); w = canon(d)[0]
        if len({nrm(canon(x)[0]) for x, y in opt}) > 1 and len({nrm(canon(x)[0]) for x, y in opt if y.split(',')[0] == g.split(',')[0]}) > 1: amb += 1; continue
        if not any(c in HAR for c in w) or nrm(w) not in WD[b]: un += 1; continue
        gl = allg(good_senses(d)); g = tidy(g, d['p'] == 'verb')
        if any(BLOCK.search(x) for x in gl) or w in DROP.get('ar', []): continue
        e = mk(w, d, d['p'], g, '', '', 2, gl); e['pic'] = ext_pic(e, None); ext.append(e)
    rep.append(f'extended words skipped: {amb} ambiguous without vowel marks, {un} not confirmed by Wikidata, {noev} without sentence evidence'); words += ext
    idx = {}
    for w in words: idx.setdefault(bare(w['w']), w)
    cand = collections.defaultdict(list); rk = lambda t: F.get(t, (60000,))[0]
    def lem(t):
        b = bare(t)
        for p in ('', 'ال', 'و', 'ف', 'ب', 'ل', 'ك', 'وال', 'بال', 'فال', 'كال', 'لل', 'ول', 'وب', 'س'):
            if not b.startswith(p) or len(b) - len(p) < 2: continue
            c = b[len(p):]
            for q in ('', 'ه', 'ها', 'هم', 'هن', 'ك', 'كم', 'نا', 'ني', 'ي', 'ات', 'ون', 'ين', 'ان', 'ة'):
                if q and (not c.endswith(q) or len(c) - len(q) < 2): continue
                d = c[:len(c) - len(q)] if q else c
                for e in (d, d + 'ة', d[:-1] if d.endswith('ت') else None):
                    if e and e in idx: return idx[e]['id']
    lab = labeler(words, lem, lambda t: rk(bare(t)) <= 150)
    for i, s, en in pairs('ar'):
        if not 8 <= len(s) <= 48 or re.search(r'[A-Za-z]', s): continue
        ms = list(re.finditer(r'[ء-ْٰ]+', s))
        if not 2 <= len(ms) <= 8: continue
        hard = max(rk(bare(m[0])) for m in ms)
        for m in ms:
            b = bare(m[0]); w = idx.get(b); st = m.start()
            if not w and b.startswith('ال'): w = idx.get(b[2:]); st += 2 if w and s[m.start():m.start()+2] == 'ال' else 0
            if not w or len(cand[w['id']]) > 300: continue
            if not (confirms(w['g'].split(',')[0], [en]) or any(stemset(q) and stemset(q) <= stemset(en) for q in w['s'][:6])): continue
            x = {'t': [[s[:st]], [s[st:m.end()]], [s[m.end():]]], 'b': 1, 'en': en, 'n': int(i)}; lab(x, w['id'], [y[0] for y in ms if y.start() != m.start()])
            cand[w['id']].append((hard + len(s)*40, x))
    sents = {k: pick_sents(v) for k, v in cand.items() if v}; dic = []
    for d in D0:
        gl = [s['g'][-1] for s in d['s'] if not s['fo'] and 'vulgar' not in s['t']]
        if gl and d['p'] not in ('name','character','symbol','letter'): rs = [f[0] for f in d['f'] if 'romanization' in f[2]]; dic.append([canon(d)[0], '', '; '.join(gl[:3])[:80], rk(bare(d['w'])) if rk(bare(d['w'])) < 60000 else 0, rom(rs[0]) if rs else ''])
    write('ar', words, sents, dic, rep)

if __name__ == '__main__':
    for l in sys.argv[1:] or ['es','fr','zh','ja','ar']: print('==', l); build_rom(l) if l in ROMANCE else globals()['build_' + l]()
