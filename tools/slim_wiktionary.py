"""Stream a kaikki.org Wiktionary extract on stdin and keep only the fields Kata needs.
usage: curl -sL --compressed URL | python3 -I slim_wiktionary.py out.jsonl"""
import sys, json
KEEP = {'canonical','plural','romanization','non-past','feminine','masculine','construct','dual'}
out = open(sys.argv[1], 'w', encoding='utf-8'); n = 0
for line in sys.stdin:
    try: d = json.loads(line)
    except ValueError: continue
    s = [{'g': x['glosses'], 't': x.get('tags', []), 'fo': [y.get('word') for y in x.get('form_of', []) + x.get('alt_of', [])],
          'syn': [y.get('word') for y in x.get('synonyms', [])]} for x in d.get('senses', []) if x.get('glosses')]
    if not s: continue
    f = [[x['form'], x.get('roman'), x.get('tags', [])] for x in d.get('forms', []) if x.get('form') and not x.get('source') and set(x.get('tags', [])) & KEEP][:12]
    root = [list((x.get('args') or {}).values()) for x in d.get('etymology_templates', []) if 'root' in (x.get('name') or '')][:1]
    cats = [c if isinstance(c, str) else c.get('name') for c in d.get('categories', [])]
    rc = [c for c in cats if c and 'belonging to the root' in c]
    ga = [(x.get('args') or {}).get('1') for x in d.get('head_templates', [])][:1]
    more = {}   # French: how it sounds, and an h that blocks l'
    ipa = [x['ipa'] for x in d.get('sounds', []) if x.get('ipa')]
    if d.get('lang_code') == 'fr' and ipa: more['i'] = ipa[0]
    if any('aspirated h' in (c if isinstance(c, str) else c.get('name') or '') for x in [d, *d.get('senses', [])] for c in x.get('categories', [])): more['h'] = 1
    out.write(json.dumps({'w': d['word'], 'p': d.get('pos'), 's': s, 'f': f, 'root': root, 'rc': rc, 'ga': ga, **more}, ensure_ascii=False) + '\n'); n += 1
print(n, 'entries')
