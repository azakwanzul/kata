"""Reading help (pinyin, romaji) for the optional foreign country names -> data/geography/names.json"""
import json, re, sys
from pathlib import Path
T = Path(__file__).parent; sys.path.insert(0, str(T)); from build_lang import romaji, K2H
from pypinyin import pinyin, Style
from janome.tokenizer import Tokenizer
tk = Tokenizer(); out = {}; C = json.loads((T.parent/'data/geography/countries.json').read_text())
FIX = {'日本': 'にほん', '中国': 'ちゅうごく', '中華人民共和国': 'ちゅうか・じんみん・きょうわこく', '大韓民国': 'だいかんみんこく', 'モンゴル国': 'モンゴルこく', 'ドミニカ国': 'ドミニカこく', '東ティモール': 'ひがし・ティモール', '南スーダン': 'みなみ・スーダン', '北マケドニア': 'きた・マケドニア'}
for c in C:
    j, z = c['ln']['ja'], c['ln']['zh']; rd = FIX.get(j) or '・'.join(t.reading if t.reading != '*' else t.surface for t in tk.tokenize(j))
    out[c['id']] = dict(ja=' '.join(romaji(p) for p in re.split('[・＝=]+', rd) if p), zh=''.join(x[0] for x in pinyin(z, style=Style.TONE)))
    s = out[c['id']]['ja'].replace('kyōwa koku', 'kyōwakoku').replace('shuchō koku', 'shuchōkoku'); s = re.sub(r'(?<=\S)(kyōwakoku|gasshūkoku)$', r' \1', s); out[c['id']]['ja'] = {'chōsenminshushugijinmin kyōwakoku': 'chōsen minshu shugi jinmin kyōwakoku'}.get(s, s)
    if c['id'] == 'BA': out['BA']['ja'] = 'bosunia herutsegobina'
    if re.search('[一-鿿]', j): print(c['n'], j, out[c['id']]['ja'], end=' | ')
(T.parent/'data/geography/names.json').write_text(json.dumps(out, ensure_ascii=False)); print(len(out)); print([ (c['ln']['zh'], out[c['id']]['zh']) for c in C[:40]])
print([c['n'] for c in C if re.search('[一-鿿ぁ-ヿ]', out[c['id']]['ja'])])
