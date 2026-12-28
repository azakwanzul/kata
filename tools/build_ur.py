"""Builds data/urdu/{words,sent,dict}.json and tools/report/ur.txt.
Sources: Wiktionary through kaikki.org (words, readings, forms, example sentences), Tatoeba (sentences), FrequencyWords (order).
Lists read by Claude, an AI: core_ur.txt, more_ur.txt, new_ur.txt (words the dictionary lacks), ur_sent.txt (readings put right, sentences left out).
usage: tools/.venv/bin/python tools/build_ur.py [--list]   --list prints every sentence with its reading"""
import difflib, json, re, sys, zlib, collections
from pathlib import Path
from build_lang import T, C, BLOCK, BADTAG, NFC, core_rows, confirms, pieces, stemset, pairs, write, dedupe, ext_pic, labeler, pick_sents, LINED
from ur_text import bare, rom, plain
WORD = re.compile(r'[\u0600-\u06ff]+'); PUNCT = {'۔': '.', '؟': '?', '،': ',', '؛': ';'}
SPELL = {'لئیے':'لیے','لئے':'لیے','لیئے':'لیے','جائو':'جاؤ','کوئ':'کوئی','گئ':'گئی','چاہئیے':'چاہیے','چاہئے':'چاہیے','چاہیئے':'چاہیے','بتائو':'بتاؤ','کھائو':'کھاؤ','آئو':'آؤ','بھائ':'بھائی','نھیں':'نہیں','بتاو':'بتاؤ','جاو':'جاؤ','اپ':'آپ','ٹوم':'ٹام','سکول':'اسکول','مجہے':'مجھے','ھے':'ہے','ہوی':'ہوئی','ھوں':'ہوں','ہوے':'ہوئے','نیہں':'نہیں','بلکل':'بالکل','چائیے':'چاہیے','چاھتا':'چاہتا','چاھتی':'چاہتی','یے':'یہ','مئیری':'میری','مئری':'میری','شائد':'شاید','آو':'آؤ','چھہ':'چھ','تمھیں':'تمہیں','تمھارے':'تمہارے','تمھارا':'تمہارا','تمھاری':'تمہاری','تمھارا':'تمہارا','انچے':'اونچے','گاری':'گاڑی','امتہان':'امتحان','مسلہ':'مسئلہ','ریادہ':'زیادہ','دیادہ':'زیادہ','زیارہ':'زیادہ','تمیں':'تمہیں','شورع':'شروع','براے':'برائے','پلیس':'پولیس','لکا':'لگا','امریکا':'امریکہ','باسٹن':'بوسٹن','آیں':'آئیں','سٹیشن':'اسٹیشن','پہنج':'پہنچ','فورا':'فورا'}
# small words: the reading used when nothing below says otherwise
READ = dict(x.split('=') for x in '''ہے=hai ہیں=haiñ ہوں=hūñ ہو=ho تھا=thā تھی=thī تھے=the تھیں=thīñ کہ=ki اسے=use انہیں=unheñ انہوں=unhoñ اس=us ان=un یہ=ye وہ=vo نے=ne کو=ko کا=kā کی=kī کے=ke سے=se پر=par پہ=pe تو=to نہ=na نا=nā
مجھے=mujhe مجھ=mujh ہمیں=hameñ تمہیں=tumheñ تجھے=tujhe تیری=terī تیرے=tere تیرا=terā میرا=merā میری=merī میرے=mere تمہارا=tumhārā تمہاری=tumhārī تمہارے=tumhāre ہمارا=hamārā ہماری=hamārī ہمارے=hamāre اپنا=apnā اپنی=apnī اپنے=apne آپ=āp
کس=kis کسی=kisī کسے=kise کوئی=koī جس=jis جن=jin جسے=jise کتنا=kitnā کتنی=kitnī کتنے=kitne کیسا=kaisā کیسی=kaisī کیسے=kaise کیا=kyā کیوں=kyūñ اتنا=itnā اتنی=itnī اتنے=itne ایسا=aisā ایسی=aisī ایسے=aise جیسا=jaisā جیسی=jaisī جیسے=jaise ویسے=vaise
کل=kal بس=bas پتہ=patā ہوا=huā ہوئی=huī ہوئے=hue دیا=diyā دی=dī دیے=diye دو=do لیا=liyā لی=lī لیے=liye لو=lo گیا=gayā گئی=gaī گئے=gae گئیں=gaīñ کیے=kiye کر=kar اب=ab صبح=subah ادھر=idhar باہر=bāhar بہتر=bihtar کون=kaun دور=dūr سو=sau ملک=mulk عمر=umr بعد=baʿd پہلے=pahle والا=vālā والی=vālī والے=vāle والوں=vāloñ ہی=hī بھی=bhī تک=tak ہاں=hāñ جی=jī سب=sab
بارے=bāre ہوگا=hogā ہوگی=hogī ہوگئی=ho gaī دیر=der مادری=mādrī برائے=barāe مہربانی=mehrbānī فوت=faut لیٹ=leṭ ٹی=ṭī وی=vī فلم=film ٹینس=ṭainis بوسٹن=Bosṭan لندن=Landan ٹوکیو=Ṭokyo جاپان=Jāpān آسٹریلیا=Āsṭreliyā پاکستان=Pākistān فرانس=Frāñs جرمنی=Jarmanī امریکہ=Amrīka کینیڈا=Kaineḍā
ٹام=Ṭām ٹوم=Ṭom میری=merī مریم=Maryam جان=jān سامی=Sāmī لیلی=Lailā یاسین=Yāsīn پیر=pīr سر=sar بچے=bacche بچوں=bacchoñ سونے=sone کار=kār بلی=billī ہفتہ=hafta وعدہ=vaʿda جلد=jald کہیں=kahīñ تازہ=tāza چین=Chīn چھوٹی=chhoṭī حادثہ=hādisa کمرہ=kamra چھٹی=chhuṭṭī بتایا=batāyā بتائی=batāī بتائیں=batāeñ
لوگوں=logoñ گھر=ghar ساتھ=sāth دونوں=donoñ تینوں=tīnoñ خدا=ḵhudā مت=mat ارے=are مل=mil بن=ban چل=chal رکھ=rakh رہ=rah کہہ=kah سن=sun بتا=batā دے=de لے=le جا=jā آ=ā پی=pī کھا=khā سو=so اٹھ=uṭh پڑ=paṛ نکل=nikal ڈال=ḍāl بیٹھ=baiṭh سمجھ=samajh دیکھ=dekh لکھ=likh پڑھ=paṛh بول=bol چاہ=chāh سوچ=soch'''.split() if '=' in x)
READ['سو'] = 'sau'; READ.update({'اسی': 'isī', 'پتا': 'patā', 'پتے': 'patte', 'گا': 'gā', 'گی': 'gī', 'گے': 'ge', 'مجھ': 'mujh', 'چکا': 'chukā', 'چکی': 'chukī', 'چکے': 'chuke', 'پاس': 'pās', 'ٹھیک': 'ṭhīk', 'دن': 'din', 'اکیلے': 'akele'})
NAMES = {'ٹام','مریم','سامی','لیلی','یاسین','بوسٹن','لندن','ٹوکیو','جاپان','آسٹریلیا','پاکستان','فرانس','جرمنی','امریکہ','کینیڈا','چین','اردو','یورپ','کراچی','لاہور','پیرس','میکسیکو','کشمیر','بھارت','سنگاپور','محمد','علی','جون','کیوبا','صحارا','دبئی'}
VOW = 'اآےیوؤئ'

# ---------- the dictionary
ENT = collections.defaultdict(list); FORMS = collections.defaultdict(dict); EX = []
for l in open(C/'ur-src/kaikki-ur.jsonl', encoding='utf-8'):
    d = json.loads(l); b = bare(d['word']); fs = d.get('forms', []); R = [f['form'] for f in fs if 'romanization' in f.get('tags', [])]
    ss = [x for x in d['senses'] if x.get('glosses') and not x.get('form_of') and not x.get('alt_of')]; good = [x for x in ss if not set(x.get('tags', [])) & (BADTAG - {'slang'})]
    can = next((f for f in fs if 'canonical' in f.get('tags', [])), None); tg = can['tags'] if can else []
    e = dict(b=b, t=rom(R[0], b) if R else '', p=d['pos'], g=[x['glosses'][-1] for x in good], all=[x['glosses'][-1] for x in ss], v=NFC(can['form']) if can else '', sx={'m': 'm', 'f': 'f'}.get((re.search(r'\) (m or f|f or m|m|f)\b', (d.get('head_templates') or [{}])[0].get('expansion', '')) or [0, ''])[1], ''))
    e['pl'] = next(([plain(f['form']), rom(f['roman'], bare(f['form']))] for f in fs if f.get('source') == 'declension' and set(f.get('tags', [])) == {'direct', 'plural'} and f.get('roman')), None)
    ENT[b].append(e); own = {}
    for f in fs:
        if f.get('source') and f.get('roman') and ' ' not in f['form'] and ' ' not in f['roman']: own.setdefault(bare(f['form']), rom(f['roman'], bare(f['form'])))
    e['forms'] = own
    for x in d['senses']:
        for q in x.get('examples', []):
            en = q.get('english') or q.get('translation')
            if en and q.get('text') and q.get('roman') and q.get('type') == 'example' and not q.get('ref'): EX.append((q['text'], q['roman'], en.strip(), d['word']))
F = collections.Counter()
for l in open(C/'ur-src/freq_ur.txt', encoding='utf-8'): w, n = l.split(); F[bare(w)] += int(n)

# ---------- forms by rule, for verbs, adjectives and nouns
def short(t): return re.sub(r'(?<=[aiuāīūeo])((?:chh|ch|kh|gh|th|dh|ph|bh|jh|sh|ṭh|ḍh|ṛh|[^aeiouāīū]))a([^aeiouāīūh]h?)$', r'\1\2', t)
def verb_forms(w, t):
    s, r = w[:-2], t[:-2]; o = {s: r}; v = s[-1] in 'اآوی' and r[-1] in 'āoīeū'
    if t.endswith('nnā') and w.endswith('ننا'): r = t[:-2]
    for a, b in (('نا','nā'),('نے','ne'),('نی','nī'),('تا','tā'),('تے','te'),('تی','tī'),('تیں','tīñ')): o[s + a] = r + b
    if v:
        for a, b in (('یا','yā'),('ئے','e'),('ئی','ī'),('ئیں','eñ'),('ؤں','ūñ'),('ؤ','o'),('ئیے','iye'),('ؤں گا','ūñgā'),('ئے گا','egā')): o[s + a] = r + b
        for a, b in (('ؤنگا','ūñgā'),('ؤں','ūñ')): o[s + a] = r + b
    else:
        q = short(r)
        for a, b in (('ا','ā'),('ے','e'),('ی','ī'),('یں','eñ'),('وں','ūñ'),('و','o'),('یے','iye'),('ئے','iye'),('ونگا','ūñgā')): o[s + a] = q + b
    return o
IRR = {'کرنا': {'کیا':'kiyā','کی':'kī','کیے':'kiye','کیجیے':'kījiye','کیجئے':'kījiye'}, 'جانا': {'گیا':'gayā','گئی':'gaī','گئے':'gae','گئیں':'gaīñ'}, 'دینا': {'دیا':'diyā','دی':'dī','دیے':'diye','دے':'de','دو':'do','دیں':'deñ','دوں':'dūñ','دیجیے':'dījiye','دیجئے':'dījiye'}, 'لینا': {'لیا':'liyā','لی':'lī','لے':'le','لو':'lo','لیں':'leñ','لوں':'lūñ','لیجیے':'lījiye'}, 'پینا': {'پیا':'piyā','پی':'pī','پیے':'piye','پیو':'piyo'}, 'ہونا': {'ہوا':'huā','ہوئی':'huī','ہوئے':'hue','ہوئیں':'huīñ','ہوگا':'hogā','ہوگی':'hogī','ہونگے':'hoñge','ہے':'hai','ہیں':'haiñ','ہوں':'hūñ','ہو':'ho','تھا':'thā','تھی':'thī','تھے':'the','تھیں':'thīñ'}}
def adj_forms(w, t):
    if w.endswith('یا') and t.endswith('yā'): return {w: t, w[:-1] + 'ی': t[:-2] + 'ī', w[:-2] + 'ئی': t[:-2] + 'ī', w[:-2] + 'ئے': t[:-2] + 'e', w[:-1] + 'ے': t[:-1] + 'e'}
    return {w: t, w[:-1] + 'ے': t[:-1] + 'e', w[:-1] + 'ی': t[:-1] + 'ī'} if w[-1] == 'ا' and t[-1] == 'ā' else {w: t}
def noun_forms(w, t, sx):
    if w[-1] in 'اہ' and t[-1] in 'āa' and sx == 'm': return {w: t, w[:-1] + 'ے': t[:-1] + 'e', w[:-1] + 'وں': t[:-1] + 'oñ'}
    if w[-1] == 'ی' and t[-1] == 'ī': return {w: t, **({w + 'اں': t[:-1] + 'iyāñ'} if sx == 'f' else {}), w + 'وں': t[:-1] + 'iyoñ'}
    if w[-1] in 'اوہیے': return {w: t}
    return {w: t, **({w + 'یں': t + 'eñ'} if sx == 'f' else {}), w + 'وں': t + 'oñ'}

# ---------- the word list
rep, words = [], []; POSN = {'postp': 'prep', 'prep': 'prep', 'intj': 'intj', 'det': 'adj', 'part': 'adv', 'particle': 'adv', 'num': 'num', 'phrase': 'adv', 'name': 'noun', 'suffix': 'adj', 'contraction': 'adv'}; FITS = {'intj': ('intj', 'noun', 'phrase', 'adv', 'particle'), 'adv': ('adv', 'particle', 'adj', 'postp', 'prep', 'noun', 'conj'), 'prep': ('postp', 'prep', 'adv', 'particle'), 'pron': ('pron', 'det', 'particle', 'adj'), 'adj': ('adj', 'det', 'num', 'noun', 'pron', 'suffix'), 'num': ('num', 'adj'), 'conj': ('conj', 'adv'), 'noun': ('noun', 'name', 'phrase'), 'verb': ('verb',)}
FIXT = {'توڑنا': 'toṛnā', 'طالب علم': 'tālib-e-ilm', 'لیموں': 'līmūñ', 'فلم': 'film', 'چھ': 'chhe', 'فون': 'fon', 'توانائی': 'tavānāī', 'توہین': 'tauhīn', 'تیراک': 'tairāk', 'چند': 'chand', 'بچت': 'bachat', 'چوکیدار': 'chaukīdār', 'حق': 'haq', 'مرتبہ': 'martaba', 'مشغلہ': 'mashḡhala', 'مستحق': 'mustahiq', 'ہنسنا': 'hañsnā', 'مہمان': 'mehmān', 'چہرہ': 'chehra', 'صحت': 'sehat', 'بہتر': 'behtar', 'بیوقوف': 'bevaqūf', 'پہلا': 'pahlā', 'غلطی': 'ḡhalatī', 'اعتماد': 'eʿtimād', 'اعتراض': 'eʿtirāz', 'گردش': 'gardish', 'لہذا': 'lihāzā', 'وجہ': 'vajah', 'توبہ': 'tauba', 'خواب': 'ḵhāb', 'اضافہ': 'izāfa', 'مسئلہ': 'masʾala', 'موقع': 'mauqa', 'تعلق': 'taʿalluq', 'مطالعہ': 'mutāliʿa', 'بعض': 'baʿz', 'یعنی': 'yaʿnī', 'مقدمہ': 'muqaddama', 'انجام': 'anjām', 'سنجیدہ': 'sanjīda', 'خنجر': 'ḵhanjar', 'پنجرہ': 'pinjra', 'ڈائن': 'ḍāin', 'شہزادہ': 'shahzāda', 'معافی': 'muʿāfī', 'معاف': 'muʿāf', 'معاملہ': 'muʿāmala', 'معاہدہ': 'muʿāhada', 'معاشرہ': 'muʿāshara', 'جماعت': 'jamāʿat', 'تعارف': 'taʿāruf', 'تعجب': 'taʿajjub', 'ابتدائی': 'ibtidāī', 'زیادہ': 'ziyāda', 'دنیا': 'duniyā', 'خاص': 'ḵhās', 'ہفتہ': 'hafta', 'گھنٹہ': 'ghanṭa', 'بھیڑیا': 'bheṛiyā', 'گھونسلہ': 'ghoñsla', 'عمارت': 'imārat', 'مہنگا': 'mahangā', 'پیر': 'pīr', 'روشنی': 'roshnī', 'پیاسا': 'piyāsā', 'پیاس': 'piyās', 'پیاز': 'piyāz', 'پیار': 'piyār', 'پیارا': 'piyārā'}
FIXT.update({'طرح': 'tarah', 'مبارک': 'mubārak', 'سالگرہ': 'sālgirah', 'صبح': 'subah', 'جمعرات': 'jumerāt', 'غصہ': 'ḡhussa', 'فاصلہ': 'fāsila', 'عموما': 'umūman', 'اللہ': 'allāh', 'محنت': 'mehnat', 'بہترین': 'behtarīn', 'منع': 'mana', 'ضائع': 'zāe', 'معاف کرنا': 'muʿāf karnā', 'انڈا': 'anḍā'})
SEX = {'چاول': 'm', 'خیال': 'm'}   # the dictionary entry has these wrong
GLOSS = {('وہ', 'he'): 'he, she, that', ('یہ', 'this'): 'this, he or she (near)', ('کل', 'tomorrow'): 'tomorrow, yesterday', ('روز', 'daily'): 'day, daily', ('پر', 'on top of'): 'on', ('کے', 'of'): 'of'}
PLNO = set('محبت برف مدد حفاظت معذرت فکر اجازت موت جان بارش'.split())
def find(w, g, pos='', at=''):
    es = [e for e in ENT.get(bare(w), []) if e['t'] and (not at or e['t'] == at)]; ok = lambda e: not pos or e['p'] in FITS.get(pos, (pos,)); ps = [x.strip() for x in g.split(',')]
    for G in ('g', 'all'):
        for e in sorted(es, key=lambda e: not ok(e)):
            if ok(e) and any(confirms(re.sub(r'\s*\(.*?\)', '', x), e[G]) or confirms(x, e[G]) for x in ps): return e
def add(w, g, pos, top='', pic='', tier=2, at='', alts=(), own=None):
    e = None if own else find(w, g, pos, at); b = bare(w)
    if not e and not own:
        rep.append(f'MEANING NOT CONFIRMED: {w} = {g} | there: ' + ' ; '.join(f'{x["t"]} {x["p"]} {"/".join(x["all"][:3])[:70]}' for x in ENT.get(b, [])[:4])); return
    t = FIXT.get(b) if b in FIXT and not at else own['t'] if own else e['t']; p = pos or (e['p'] if e['p'] in FITS else POSN.get(e['p'], 'noun'))
    if (p == 'noun' and e and e['p'] in ('adj', 'det')) or w in ('ٹیڑھا', 'بھورا', 'بیوقوف'): p = 'adj'
    g = GLOSS.get((w, g), g); sx = SEX.get(b) or (own['sx'] if own else e['sx']) if p == 'noun' else ''; x = dict(id=w, w=w, t=t, pos=p, g=g, top=top, pic=pic, tier=tier, alt=list(alts), s=pieces(([g] + e['g']) if e else [g], 8), sx=sx, ai=1 if own else 0)
    if p == 'verb': fo = {b: t} if not b.endswith('نا') else {**verb_forms(b, t), **IRR.get(b, {})} if ' ' not in w else {}
    elif p == 'adj': fo = adj_forms(b, t)
    elif p == 'noun': fo = noun_forms(b, t, sx)
    else: fo = {b: t}
    x['_f'] = fo
    if p == 'noun' and ' ' not in w and w not in PLNO:
        pl = [w[:-1] + 'ے', t[:-1] + 'e'] if sx == 'm' and w[-1] in 'اہ' and t[-1] in 'āa' else [w[:-1] + 'یاں', t[:-1] + 'iyāñ'] if sx == 'f' and w[-1] == 'ی' and t[-1] == 'ī' else [w + 'یں', t + 'eñ'] if sx == 'f' and w[-1] not in 'اوہیےںء' and t[-1] not in 'āaīūoe' else None
        if pl and e and e['pl'] and bare(e['pl'][0]) == bare(pl[0]): x['pl'] = pl   # shown only when the dictionary has the same plural
    if not pic and tier == 2: x['pic'] = ext_pic(x, None)
    x['nr'] = sorted({y['t'] for y in ENT.get(b, []) if y['t'] and y['t'] != t}); words.append(x); return x
CORE, PLUS = {}, []
for l in open(T/'core_ur.txt', encoding='utf-8'):
    l = l.strip()
    if l[0] == '+': PLUS.append(l[1:].split('|'))
    elif l[0] != '#': k, v = l.split('=', 1); CORE[k] = v.split(';')
NEW = [l.rstrip('\n').split('|') for l in open(T/'new_ur.txt', encoding='utf-8') if l[0] != '#']; NEWC = {n[5]: n for n in NEW if len(n) > 5}; used = set()
def put(en, w, pos, top, pic, tier, alts=()):
    n = next((n for n in NEW if n[0] == w), None); used.add(w)
    if find(w, en, pos) or not n: return add(w, en, pos, top, pic, tier, alts=alts)
    return add(w, n[4], n[2], top, pic, tier, alts=alts, own=dict(t=n[1], sx=n[3]))
seen_core = set()
for r in core_rows():
    en = r['en']
    if en in CORE and en not in seen_core: seen_core.add(en); w, *alts = CORE[en]; put(en, w, r['pos'], r['top'], r['pic'], 1, alts)
    if en == 'this':
        for e, p, tp, w in PLUS: put(e, w, p, tp, '', 1)
for k in CORE:
    if k not in seen_core: rep.append('core concept not in core_words.txt: ' + k)
have = {(w['w'], w['t']) for w in words}; ext0 = len(words)
for l in open(T/'more_ur.txt', encoding='utf-8'):
    if l[0] == '#' or '=' not in l: continue
    w, g = l.strip().split('=', 1); w, _, at = w.partition('@'); add(w, g, 'verb' if g.startswith('to ') else '', at=at)
for w, t, p, sx, g, *_ in NEW:
    if w in used: continue
    e = find(w, g, p); same = e and re.sub('[ -]', '', e['t']) == re.sub('[ -]', '', t); FIXT.setdefault(bare(w), t); add(w, g, p, own=None if same else dict(t=t, sx=sx))
allw = words[:]; ALTF = {}
for x in allw:
    for a in x['alt']:   # the other word for the same thing also reads and counts as known
        e = find(a, x['g'], x['pos']); t = FIXT.get(bare(a)) or (e['t'] if e else ''); 
        if t: ALTF.update({f: (r, x) for f, r in (verb_forms(bare(a), t) if x['pos'] == 'verb' else adj_forms(bare(a), t) if x['pos'] == 'adj' else noun_forms(bare(a), t, x['sx']) if x['pos'] == 'noun' else {bare(a): t}).items()})
def score(x): return sum(F.get(f, 0) for f in x['_f']) if x['pos'] != 'verb' else sum(F.get(f, 0) for f in list(x['_f'])[:14])
core, ext = words[:ext0], words[ext0:]; ext.sort(key=lambda x: -score(x))
out, ids = [], {}
for x in core + ext:
    k = (x['w'], x['t'], x['pos'] == 'verb')
    if k in ids: rep.append(f'TWICE: {x["w"]} {x["t"]} {x["g"]} (kept {ids[k]})'); continue
    if any(x['w'] == y['w'] for y in out): x['id'] = f'{x["w"]} {x["t"]}' + (' v' if any(y['id'] == f'{x["w"]} {x["t"]}' for y in out) else '')
    ids[k] = x['g']; out.append(x)
words = out; byid = {w['id']: w for w in words}; assert len(byid) == len(words)

# ---------- readings of the words in a sentence
FT, LEM = collections.defaultdict(list), collections.defaultdict(list)
for x in words:
    for f, r in x['_f'].items():
        if (r, x['id']) not in FT[f]: FT[f].append((r, x['id']))
for f, (r, x) in ALTF.items(): FT[f].append((r, x['id'])) if not FT.get(f) else None
SOFT = {}
for b, es in ENT.items():
    for e in es:
        if e['t'] and e['g']: SOFT.setdefault(b, e['t'])
        for f, r in e['forms'].items(): SOFT.setdefault(f, r)
EXTRA = {}; SKIP, FIXS = set(), {}
if (T/'ur_sent.txt').exists():
    for l in open(T/'ur_sent.txt', encoding='utf-8'):
        l = l.split('#')[0].strip()
        if l.startswith('-'): SKIP |= {int(x) for x in l[1:].split()}
        elif l.startswith('='): f, r = l[1:].split('|'); EXTRA[f] = r
        elif '|' in l: n, r = l.split('|', 1); FIXS[int(n)] = dict(p.split('=') for p in r.split(';'))
FIRSTS = {'کہ','اور','تو','لیکن','اگر','جب','اب','کل','آج','کیا','پھر','ہاں','نہیں','کیونکہ','مگر','کبھی','شاید','کاش','ارے'}
START = {0}
WRONG = re.compile(r'(?<!ک)(?<!لی)(?<!س)(?<!آگ)(?<!چاہی)(?<!پہل)(?<!پیچھ)ے ہے(?!\w)|ے گے(?!\w)|(?<!\w)جیت گے|ؤ (?:گا|گی)(?!\w)|(?<!ہ)و (?:گا|گی)(?!\w)|(?<!م)(?<!نہ)یں ہے(?!\w)|یاں ہے')
def polite(ws): return any(w == 'آپ' and not (i + 1 < len(ws) and ws[i+1] in ('کا','کی','کے','کو','نے','سے','پر','ہی')) and not (i and ws[i-1] == 'اپنے') for i, w in enumerate(ws)) and ws[-1] in ('ہے','ہو','گا') # āp takes haiñ
def read(toks, i, en):
    w = toks[i]; nx = toks[i+1] if i + 1 < len(toks) else ''; pv = toks[i-1] if i else ''
    if w == 'میں': return 'maiñ' if i in START or pv == 'میں' or pv in FIRSTS or nx == 'نے' else 'meñ'
    if w in ('اس', 'ان', 'اسے', 'انہیں') and re.search(r'\b(this|these|here)\b', en, re.I): return {'اس': 'is', 'ان': 'in', 'اسے': 'ise', 'انہیں': 'inheñ'}[w]
    if w == 'کیا' and i and 'نے' in toks[:i] and (not nx or nx in ('ہے','تھا','ہوگا')): return 'kiyā'
    if w == 'کیا' and nx in ('گیا','جا','جاتا','جائے'): return 'kiyā'
    if w == 'ہوں' and nx == 'گے': return 'hoñ'
    if w == 'سو' and re.match('رہ|سک|گیا|گئ|جا|زیادہ', nx): return 'so'
    if w == 'پر' and not i: return 'par'
    if w in EXTRA: return EXTRA[w]
    if w in READ: return READ[w]
    if w in FT: return FT[w][0][0]
    return SOFT.get(w)
def lemma(w, r): i = lemma0(w, r); return i if i in byid else None
def lemma0(w, r):
    c = FT.get(w, []); hit = [i for t, i in c if t == r] or [i for t, i in c if re.sub('[ʿʾ]', '', t) == re.sub('[ʿʾ]', '', r or '')]
    if w in ('ہوں','ہیں','ہو') and byid.get('ہے'): return 'ہے'
    if w in ('تھی','تھے','تھیں'): return 'تھا'
    if w == 'کی' or w == 'کے': return 'کا'
    if w == 'مجھے' or w == 'مجھ': return 'میں'
    if w in ('اس','ان','اسے','انہیں','انہوں'): return 'وہ'
    if w in ('ہمیں',): return 'ہم'
    if w in ('تمہیں',): return 'تم'
    if w == 'پتا' and r == 'patā': return 'پتہ'
    if w in BASE: return BASE[w]
    return hit[0] if hit else None
BASE = {f: b for b, fs in {'میرا': 'میرے میری', 'تمہارا': 'تمہارے تمہاری', 'ہمارا': 'ہمارے ہماری', 'تیرا': 'تیرے تیری', 'تو': '', 'پتا': '', 'کون': 'کس کسے', 'کوئی': 'کسی', 'جو': 'جس جن جسے جنہیں', 'کتنا': 'کتنے کتنی', 'چکنا': 'چکا چکی چکے', 'بارے میں': 'بارے', 'مادری زبان': 'مادری'}.items() for f in fs.split()}
FREE = {'نے','ہی','پہ','رہا','رہی','رہے','گا','گی','گے','کہہ','یہیں','سا','سی','اسی'}
lab = labeler(words, lambda t: lemma(*t.split('\t')) if '\t' in t else None, lambda t: t.split('\t')[0] in FREE | NAMES)
def tokens(s, en, given=None):
    s = plain(re.sub(r'\s+', ' ', s)).strip(); s = re.sub(r'\s*[.](?=\s|$)', '۔', s).replace('?', '؟'); s = re.sub(r'\s+([۔؟،!])', r'\1', s)
    if re.search(r'[^\u0600-\u06ff !۔؟،]|[0-9٠-٩۰-۹]', s): return None
    START.clear(); START.add(0); k = 0
    for part in re.split('[۔؟،؛!]', s): START.add(k); k += len(WORD.findall(part))
    ws = [SPELL.get(w, w) for w in WORD.findall(re.sub('[۔؟،؛]', ' ', s))]; rs = given or [read(ws, i, en) for i in range(len(ws))]
    if WRONG.search(' '.join(ws)) or polite(ws): return None   # a plural with hai, āp with ho and the like
    if given and len(rs) == len(ws):   # keep our spelling of a word; the example only settles which of our readings it is
        for i, w in enumerate(ws):
            o = read(ws, i, en); c = {t for t, _ in FT.get(w, [])} | {o, READ.get(w)} - {None} | ({'maiñ', 'meñ'} if w == 'میں' else {'is', 'us'} if w == 'اس' else {'in', 'un'} if w == 'ان' else {'ise', 'use'} if w == 'اسے' else set()); c.discard(None)
            if c: rs[i] = max(sorted(c), key=lambda t: difflib.SequenceMatcher(None, t, rs[i]).ratio())
    if not all(rs) or len(rs) != len(ws): return [w for w, r in zip(ws, rs) if not r]
    t = []; i = 0
    for part in re.findall(r'[^\s۔؟،؛!]+|[۔؟،؛!]|\s+', s):
        if part.isspace(): t.append([' '])
        elif part[0] in '۔؟،؛!': t.append([part])
        else: t.append([ws[i], rs[i]]); i += 1
    return t
miss = collections.Counter(); ALL = []
for i, s, en in pairs('ur'):
    if int(i) in SKIP or not 5 <= len(s) <= 60: continue
    t = tokens(s, en)
    if t is None: continue
    if t and isinstance(t[0], str): miss.update(t); continue
    fx = FIXS.get(int(i), {})
    for x in t:
        if len(x) > 1 and x[0] in fx: x[1] = fx[x[0]]
    ALL.append((int(i), t, en))
nt = len(ALL); seen_en = set()
SRC = {}
for s, r, en, head in EX:
    n = 900000000 + zlib.crc32(s.encode()) % 90000000
    if n in SKIP or not 6 <= len(en) <= 60 or BLOCK.search(en) or n in seen_en or '\n' in s: continue
    given = [rom(x) for x in re.sub(r'[.,?!;:“”"()]', ' ', r).split()]; t = tokens(s, en, given)
    if not t or isinstance(t[0], str): continue
    fx = FIXS.get(n, {})
    for x in t:
        if len(x) > 1 and x[0] in fx: x[1] = fx[x[0]]
    SRC[n] = head; seen_en.add(n); ALL.append((n, t, en[0].upper() + en[1:]))
cand = collections.defaultdict(list); idx = {w['id']: i for i, w in enumerate(words)}; shown = {}; UNK = collections.Counter()
for n, t, en in ALL:
    at = [k for k, x in enumerate(t) if len(x) > 1]
    if not 2 <= len(at) <= 8: continue
    for k in at:
        w = lemma(*t[k])
        if not w: continue
        x = byid[w]; ps = [q for q in [*x['g'].split(', '), *x['s'][:6]] if stemset(q)]
        if x['top'] != 'grammar' and not any(confirms(q, [en]) or stemset(q) <= stemset(en) for q in ps): continue
        q = {'t': [[*y] for y in t], 'b': k, 'en': en, 'n': n}
        if t[k][0] != bare(x['w']): q['i'] = 1   # another form of the word: good to read, not to fill in
        lab(q, w, ['\t'.join(t[j]) for j in at if j != k])
        for j in at:
            if not lemma(*t[j]) and t[j][0] not in FREE | NAMES: UNK[tuple(t[j])] += 1
        if q['x']: continue   # holds a word of no list: never shown in the game, so left out
        cand[w].append((q.get('i', 0) * 500 + len(at) * 40 + sum(idx.get(lemma(*t[j]) or '', 3000) for j in at) / 10, q)); shown[n] = (t, en, q['x'])
if '--list' in sys.argv:
    for n, (t, en, x) in sorted(shown.items(), key=lambda kv: (kv[0] >= 9e8, kv[0])): print(f"{n}|{''.join(y[0] for y in t)}|{' '.join(y[1] for y in t if len(y) > 1)}|{en}|{x or ''}")
    print('missing', miss.most_common(150)); print('nolist', UNK.most_common(230)); sys.exit()
sents = {k: pick_sents(v) for k, v in cand.items()}; dic = []
for b, es in ENT.items():
    for e in es:
        if e['g'] and e['p'] not in ('name', 'character', 'symbol', 'letter', 'punct', 'suffix', 'prefix') and not any(BLOCK.search(x) for x in e['g'][:2]): dic.append([b, '', '; '.join(e['g'][:3])[:80], 0, e['t']])
order = {b: i + 1 for i, (b, _) in enumerate(F.most_common())}
for r in dic: r[3] = order.get(r[0], 0)
for w in words: w.pop('_f')
rep.insert(0, f'{sum(1 for w in words if w["ai"])} words not in the dictionary, written by Claude, an AI; {nt} Tatoeba sentences and {len(ALL) - nt} Wiktionary examples could be read, {len(shown)} fit a word')
write('ur', words, sents, dic, rep)
(C/'ur-src/heads.json').write_text(json.dumps({n: SRC[n] for n in sorted({q['n'] for l in sents.values() for q in l if q['n'] in SRC})}, ensure_ascii=False))   # the Wiktionary page of each example, for the credit
