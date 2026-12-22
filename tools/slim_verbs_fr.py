# The full conjugation tables of French verbs from the kaikki.org Wiktionary extract.
# usage: python3 -I tools/slim_verbs_fr.py French.jsonl tools/cache/verbs-fr.json
import json, sys, re
P = {('first-person','singular'):0, ('second-person','singular'):1, ('third-person','singular'):2, ('first-person','plural'):3, ('second-person','plural'):4, ('third-person','plural'):5}
out = {}
for line in open(sys.argv[1], encoding='utf-8'):
    if '"conjugation"' not in line or '"pos": "verb"' not in line: continue
    d = json.loads(line)
    if d.get('pos') != 'verb' or d['word'] in out: continue
    o = {}
    for f in d.get('forms', []):
        t = set(f.get('tags', [])); w = re.sub(r"^(me |te |se |nous |vous |m'|t'|s')(?=.)", '', f['form'].replace('’', "'"))
        if f.get('source') != 'conjugation' or w in ('-', '—', '') or t & {'table-tags','inflection-template','multiword-construction','archaic','obsolete','dated','rare','dialectal','nonstandard','alternative'}: continue
        if 'participle' in t and 'past' in t: o.setdefault('part', w); continue
        if 'participle' in t or 'gerund' in t or 'infinitive' in t: continue
        k = 'imp' if 'imperative' in t else 'subj' if {'subjunctive','present'} <= t else None if 'subjunctive' in t or 'historic' in t else 'cond' if 'conditional' in t else 'fut' if 'future' in t else 'impf' if 'imperfect' in t else 'pres' if {'indicative','present'} <= t else None
        if not k: continue
        for (a, b), i in P.items():
            if a in t and b in t: o.setdefault(k, [''] * 6); o[k][i] = o[k][i] or w
    for k in ('fut', 'cond'):   # the usual spelling espérerai, not the 1990 one, and accueillerai, which the table has wrong
        if k in o and re.search('é[^aeiouy]+er$', d['word']): o[k] = [w and d['word'] + re.sub('^.*er(?=[^r]*$)', '', w) for w in o[k]]
        if k in o and d['word'].endswith('cueillir'): o[k] = [w.replace('cueillir', 'cueiller') for w in o[k]]
    if o.get('part') and 'pres' in o: out[d['word']] = o
json.dump(out, open(sys.argv[2], 'w'), ensure_ascii=False); print(len(out), 'verbs')
for v in ('aller', 'être', 'parler', 'manger', 'falloir', 'devoir'): print(v, json.dumps(out.get(v), ensure_ascii=False))
