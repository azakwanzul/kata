"""Subset the open fonts to the characters each game really uses."""
import json, subprocess, sys
from pathlib import Path
T = Path(__file__).parent; R = T.parent; D = R/'data'; C = T/'cache'; F = R/'fonts'; B = T/'.venv/bin'
def chars(*fs): return ''.join(sorted(set(''.join(f.read_text(encoding='utf-8') for f in fs))))
L = ''.join(map(chr, range(0x20, 0x250))) + 'ḤḥṢṣṬṭḌḍẒẓʿʾĀāĪīŪūṯḏḵḡ–—‘’“”…•·×→←↑↓✓̣̀́̄̈̌'
def sub(src, out, text, w=None):
    f = C/f'{src}.ttf'
    if w: g = C/f'{src}-{w}.ttf'; subprocess.run([B/'fonttools','varLib.instancer',f,*w.split('_'),'-o',g,'-q'], check=True); f = g
    subprocess.run([B/'pyftsubset', f, f'--text={text}', f'--output-file={F/out}', '--flavor=woff2', '--layout-features=*'], check=True); print(out, (F/out).stat().st_size//1024, 'KB')
sub('hk', 'ui.woff2', L)
sub('os', 'roman.woff2', L, 'wdth=100_wght=400:700')
P = '，。！？、；：（）「」『』“”‘’…—·《》・ー〜～ '
sub('sc', 'mandarin.woff2', chars(D/'mandarin/words.json', D/'mandarin/sent.json') + P, 'wght=500')
sub('jp', 'japanese.woff2', chars(D/'japanese/words.json', D/'japanese/sent.json', D/'japanese/starter.json') + P, 'wght=500')
sub('ar', 'arabic.woff2', ''.join(map(chr, [*range(0x600, 0x700), *range(0x200b, 0x2010)])) + ' .،؟!', 'wght=400:700')
# Urdu can also be shown in Nastaliq, the slanted style of Pakistani print. Only the letters the game uses
sub('nq', 'nastaliq.woff2', ''.join(c for c in chars(D/'urdu/words.json', D/'urdu/sent.json', D/'urdu/starter.json', D/'urdu/extra.json', D/'urdu/grammar.json', D/'urdu/dict.json') if '\u0600' <= c <= '\u06ff') + ' .\u200c\u200d')
