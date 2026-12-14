"""Starter alphabets, pictures (OpenMoji), flags (flag-icons) and font subsets (Noto, OFL)."""
import json, unicodedata, subprocess, urllib.request, shutil, sys
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
T = Path(__file__).parent; R = T.parent; C = T/'cache'; D = R/'data'
def get(u, p):
    p = Path(p)
    if p.exists() and p.stat().st_size: return True
    r = subprocess.run(['curl','-sfL','--retry','3','-A','kata-data-builder/0.1','-o',str(p),u])
    if r.returncode: print('missing', u)
    return r.returncode == 0
sys.path.insert(0, str(T)); from build_lang import romaji, translit
# kana: the letters are Unicode facts, sounds use the same romaji rules as the app
G = 'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをんがぎぐげござじずぜぞだぢづでどばびぶべぼぱぴぷぺぽ'
OFF = ord('ア') - ord('あ')
kana = lambda off, name: [dict(id=chr(ord(c)+off), w=chr(ord(c)+off), t='wo (o)' if c == 'を' else {'ぢ':'ji (di)','づ':'zu (du)'}.get(c, romaji(c)), g=name) for c in G]
(D/'japanese/starter.json').write_text(json.dumps({'hiragana': kana(0, 'hiragana'), 'katakana': kana(OFF, 'katakana')}, ensure_ascii=False))
AR = [('ا','alif','ā'),('ب','bāʾ','b'),('ت','tāʾ','t'),('ث','thāʾ','th'),('ج','jīm','j'),('ح','ḥāʾ','ḥ'),('خ','khāʾ','kh'),('د','dāl','d'),('ذ','dhāl','dh'),('ر','rāʾ','r'),('ز','zāy','z'),('س','sīn','s'),('ش','shīn','sh'),('ص','ṣād','ṣ'),('ض','ḍād','ḍ'),('ط','ṭāʾ','ṭ'),('ظ','ẓāʾ','ẓ'),('ع','ʿayn','ʿ'),('غ','ghayn','gh'),('ف','fāʾ','f'),('ق','qāf','q'),('ك','kāf','k'),('ل','lām','l'),('م','mīm','m'),('ن','nūn','n'),('ه','hāʾ','h'),('و','wāw','w'),('ي','yāʾ','y')]
Z = '‍'
(D/'arabic/starter.json').write_text(json.dumps({'letters': [dict(id=c, w=c, t=f'{s} ({n})' , g=n, forms=[c+Z, Z+c+Z, Z+c] if c not in 'ادذرزو' else [c, Z+c, Z+c]) for c, n, s in AR]}, ensure_ascii=False))
W = {n: json.load(open(D/n/'words.json')) for n in ('spanish','mandarin','japanese','arabic')}
pics = {w['pic'] for ws in W.values() for w in ws if w.get('pic')}
OMV = 'https://raw.githubusercontent.com/hfg-gmuend/openmoji/master/color/svg/'
with ThreadPoolExecutor(12) as ex: ok = sum(ex.map(lambda h: get(OMV + h + '.svg', R/'img/pic'/f'{h}.svg'), pics))
print('pictures', ok, '/', len(pics))
F = 'https://github.com/google/fonts/raw/main/ofl/'
src = {'latin':'andika/Andika-Regular.ttf','latin-bold':'andika/Andika-Bold.ttf','sc':'notosanssc/NotoSansSC%5Bwght%5D.ttf','jp':'notosansjp/NotoSansJP%5Bwght%5D.ttf','ar':'notonaskharabic/NotoNaskhArabic%5Bwght%5D.ttf','hk':'hankengrotesk/HankenGrotesk%5Bwght%5D.ttf','os':'notosans/NotoSans%5Bwdth,wght%5D.ttf'}
for k, u in src.items(): get(F + u, C/f'{k}.ttf')
from fontTools.ttLib import TTFont
need = "āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜüñ¿¡ḥṣṭḍẓʿʾĀĪŪḤṢṬḌẒʾōŌ"
for k in ('latin','hk','os'):
    cm = TTFont(C/f'{k}.ttf').getBestCmap(); print(k, 'missing:', [c for c in need if ord(c) not in cm])
