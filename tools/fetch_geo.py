"""Wikidata facts and Wikimedia Commons landmark photos -> tools/cache, img/place"""
import json, subprocess, urllib.parse, re, html, time
from pathlib import Path
T = Path(__file__).parent; C = T/'cache'; IMG = T.parent/'img/place'; UA = 'kata-data-builder/0.1 (static learning app build script)'
def curl(u, *a): return subprocess.run(['curl','-sL','--retry','3','--retry-delay','3','-A',UA,*a,u], capture_output=True).stdout
def sparql(q, name):
    p = C/name
    if not p.exists() or p.stat().st_size < 500: p.write_bytes(curl('https://query.wikidata.org/sparql', '-G','--data-urlencode','format=json','--data-urlencode','query='+q)); time.sleep(2)
    return json.loads(p.read_text())['results']['bindings']
print(len(sparql('SELECT ?iso ?area (GROUP_CONCAT(DISTINCT ?ll;separator="|") AS ?langs) WHERE{?x wdt:P297 ?iso. OPTIONAL{?x wdt:P2046 ?area} OPTIONAL{?x wdt:P37 ?l. ?l rdfs:label ?ll. FILTER(lang(?ll)="en")}} GROUP BY ?iso ?area', 'wd_fact.json')))
print(len(sparql('SELECT ?iso ?cL WHERE{?x wdt:P300 ?iso; p:P36 ?s. ?s ps:P36 ?c. FILTER NOT EXISTS{?s pq:P582 ?e} FILTER(STRSTARTS(?iso,"US-")||STRSTARTS(?iso,"MY-")) ?c rdfs:label ?cL. FILTER(lang(?cL)="en")}', 'wd_subcap.json')))
# title on English Wikipedia -> shown name
L = """Eiffel Tower|Petronas Towers|Angkor Wat|Taj Mahal|Great Wall of China|Colosseum|Statue of Liberty|Machu Picchu|Great Pyramid of Giza|Big Ben|Sydney Opera House|Christ the Redeemer (statue)|Borobudur|Mount Fuji|Marina Bay Sands|Petra|Stonehenge|Leaning Tower of Pisa|Sagrada Família|Burj Khalifa|Golden Gate Bridge|Brandenburg Gate|Acropolis of Athens|Saint Basil's Cathedral|Hagia Sophia|Mount Kilimanjaro|Grand Canyon|Niagara Falls|Great Sphinx of Giza|Forbidden City|Batu Caves|Mount Kinabalu|Hạ Long Bay|Bagan|Shwedagon Pagoda|Wat Arun|Chocolate Hills|Merlion|Mount Bromo|Prambanan|Chichen Itza|Mount Rushmore|Easter Island|Uluru|Table Mountain|Victoria Falls|Neuschwanstein Castle|Alhambra|Mont-Saint-Michel|Santorini|Kaaba|Sultan Ahmed Mosque|Cappadocia|Potala Palace|Terracotta Army|Itsukushima Shrine|Gyeongbokgung|Golden Temple|Sigiriya|Moai|Iguazu Falls|Salar de Uyuni|Galápagos Islands|Mount Everest|Matterhorn|Tower Bridge|Buckingham Palace|Arc de Triomphe|Trevi Fountain|CN Tower|Space Needle|White House|Persepolis|Registan|Pamukkale|Plitvice Lakes National Park|Geirangerfjord|Giant's Causeway|Edinburgh Castle|Charles Bridge|Hungarian Parliament Building|Little Mermaid (statue)|Atomium|Kinderdijk|Banaue Rice Terraces|Taipei 101|Oriental Pearl Tower|Meteora|Timbuktu|Lalibela|Great Mosque of Djenné|Al-Khazneh|Wadi Rum|Abu Simbel""".split('|')
out = []
P = C/'landmarks.json'
if not P.exists():
    ent = {}
    for i in range(0, len(L), 45):
        u = 'https://www.wikidata.org/w/api.php?' + urllib.parse.urlencode(dict(action='wbgetentities', sites='enwiki', titles='|'.join(L[i:i+45]), props='claims|labels|sitelinks', languages='en', sitefilter='enwiki', format='json', redirects='yes', normalize='' ) | ({} ))
        u = u.replace('&normalize=', ''); d = json.loads(curl(u)); time.sleep(1)
        for q, e in d['entities'].items():
            if 'claims' in e: ent[e['sitelinks']['enwiki']['title']] = (q, e)
    val = lambda e, p: next((c['mainsnak']['datavalue']['value'] for c in sorted(e['claims'].get(p, []), key=lambda c: c['rank'] != 'preferred') if 'datavalue' in c['mainsnak']), None)
    cq = {val(e, 'P17')['id'] for q, e in ent.values() if val(e, 'P17')}; iso = {}
    cq = sorted(cq)
    for i in range(0, len(cq), 40):
        d = json.loads(curl('https://www.wikidata.org/w/api.php?' + urllib.parse.urlencode(dict(action='wbgetentities', ids='|'.join(cq[i:i+40]), props='claims', format='json'))))
        for q, e in d['entities'].items(): iso[q] = val(e, 'P297')
    ims = sorted({val(e, 'P18') for q, e in ent.values() if val(e, 'P18')}); INFO = {}
    for i in range(0, len(ims), 25):
        for k in range(6):
            raw = curl('https://commons.wikimedia.org/w/api.php?' + urllib.parse.urlencode(dict(action='query', titles='|'.join('File:'+x for x in ims[i:i+25]), prop='imageinfo', iiprop='url|extmetadata', iiurlwidth=640, format='json', maxlag=5)))
            try: r = json.loads(raw); r['query']; break
            except (ValueError, KeyError): print('waiting', raw[:80]); time.sleep(10 * (k + 1))
        for p in r['query']['pages'].values():
            if 'imageinfo' in p: INFO[p['title'][5:]] = p['imageinfo'][0]
        time.sleep(2)
    for t in L:
        if t not in ent: print('not found', t); continue
        q, e = ent[t]; im, co, xy = val(e, 'P18'), val(e, 'P17'), val(e, 'P625')
        if not (im and co and xy): print('incomplete', t); continue
        ii = INFO.get(im.replace('_',' '))
        if not ii: print('no image info', t); continue
        m = ii['extmetadata']; g = lambda k: re.sub(r'\s+', ' ', html.unescape(re.sub('<[^>]+>', '', m.get(k, {}).get('value', '')))).strip()
        lic = g('LicenseShortName')
        if not re.match(r'(CC|Public|PD|Attribution|Copyrighted free)', lic) or 'NC' in lic or 'ND' in lic: print('licence rejected', t, lic); continue
        fn = re.sub(r'[^a-z0-9]+', '-', t.lower().replace('ạ','a').replace('é','e').replace('í','i').replace('á','a')).strip('-') + '.jpg'
        out.append(dict(id='lm:'+q, n=re.sub(r' \(.*', '', t), iso=iso.get(co['id']), lat=xy['latitude'], lon=xy['longitude'], img=fn, by=g('Artist')[:80], lic=lic, src=ii['descriptionurl'], thumb=ii['thumburl']))
    P.write_text(json.dumps(out, ensure_ascii=False, indent=1))
out = json.loads(P.read_text())
for o in out:
    f = IMG/o['img']
    if not f.exists():
        raw = curl(o['thumb']); time.sleep(1.2)
        if raw[:2] not in (b'\xff\xd8', b'\x89P'): time.sleep(15); raw = curl(o['thumb'])
        if raw[:2] not in (b'\xff\xd8', b'\x89P'): print('bad image', o['n'], raw[:60]); continue
        f.write_bytes(raw); subprocess.run(['sips','-s','format','jpeg','-s','formatOptions','62','-Z','640',str(f),'--out',str(f)], capture_output=True)
print(len(out), 'landmarks', sum((IMG/o['img']).exists() for o in out), 'photos', sum(f.stat().st_size for f in IMG.glob('*.jpg'))//1024, 'KB')
for o in out: print(o['n'], o['iso'], o['lic'], end=' | ')
