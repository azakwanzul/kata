# Keep only the word histories of Kata's words from a kaikki.org Wiktionary extract.
# usage: python3 -I tools/slim_etymology.py spanish kaikki.org-dictionary-Spanish.jsonl tools/cache/ety-spanish.json

import json,sys,re,unicodedata
l,f=sys.argv[1:3]; import os; B=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../data/')
W=json.load(open(B+l+'/words.json')); W=W.get('words',W) if isinstance(W,dict) else W
bare=lambda s:re.sub('[\u064b-\u0652\u0670\u0640]','',s)
key=(lambda s:bare(s)) if l=='arabic' else (lambda s:s)
want=set(key(w['w']) for w in W)
if l=='mandarin': want|=set(c for w in W for c in w['w'])
out={}
pat=re.compile(r'"word": "((?:[^"\\]|\\.)*)"')
for line in open(f,encoding='utf8'):
    ws=pat.findall(line)
    if not any((json.loads('"'+w+'"') if '\\' in w else w) in want for w in ws): continue
    d=json.loads(line)
    if d['word'] not in want: continue
    can=[x['form'] for x in d.get('forms',[]) if 'canonical' in x.get('tags',[])][:1]
    out.setdefault(d['word'],[]).append(dict(p=d.get('pos'),c=can,e=d.get('etymology_text','').strip(),t=[(t['name'],{k:v for k,v in t['args'].items() if v}) for t in d.get('etymology_templates',[])][:12],g=[(s.get('glosses') or [''])[-1] for s in d.get('senses',[])][:3],r=[r['word'] for r in d.get('related',[])][:15],fo=[y.get('word') for s in d.get('senses',[]) for y in s.get('form_of',[])][:2]))
json.dump(out,open(sys.argv[3],'w'),ensure_ascii=False)
print(l,'words',len(want),'found',len(out),'with etymology',sum(any(e['e'] or e['t'] for e in v) for v in out.values()))
