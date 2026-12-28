"""Urdu letters and Latin letters: shared by build_ur.py. The Latin spelling follows Wiktionary, written the way learners know it: sh, ch, kh. ḵh is خ, ḡh is غ, ñ marks a vowel said through the nose."""
import re, unicodedata
HAR = 'ًٌٍَُِّْٰٖٗ٘ـ\u200c\u200d\u200e\u200f\u0615\u06e1'
MAP = {'ي':'ی','ك':'ک','ه':'ہ','ى':'ی','ۂ':'ہ','ە':'ہ','ة':'ہ','ۃ':'ہ','ٴ':'','ۓ':'ئے'}
def plain(s): return ''.join(MAP.get(c, c) for c in unicodedata.normalize('NFC', s) if c not in HAR)
def bare(s): return plain(s).replace('ں٘', 'ں').replace('ن٘', 'ن')
KEEPH = {'jagah','vajah','tah','subah','tarah','gunah','nigah','shah','rah','siyah','panah','kah','fatah','sulah','islah','allah','bih','valah'}
def rom(s, w=''):
    s = unicodedata.normalize('NFD', s).replace('\u0360', '\u0303').replace('ṉ', 'n\u0303')
    s = s.replace('v\u0303', 'o\u0303')
    s = re.sub(r"['’‘ʻʼʾʿ`]", 'ʿ', s); s = re.sub(r'(^|[\s-])ʿ', r'\1', s); s = re.sub(r'ʿ(?=\s|$)', '', s)
    if 'ع' not in w: s = s.replace('ʿ', '')
    s = re.sub(r'(?<=[aeiou\u0304])ʿ(?=[aeiou])', '', s)
    s = s.replace('n\u0307', 'n')                                     # ṅ
    s = s.replace('s\u0301', 'sh').replace('s\u030c', 'sh').replace('z\u030c', 'zh').replace('s\u0323', 's').replace('z\u0323', 'z').replace('h\u0323', 'h').replace('t\u0324', 't').replace('z\u0331','z').replace('s\u0331','s')
    s = s.replace('cch', 'c\u0001').replace('cc', 'c\u0002').replace('ch', '\u0003').replace('c\u0001', 'cchh').replace('c\u0002', 'cch').replace('\u0003', 'chh'); s = re.sub(r'c(?!c?h)', 'ch', s)
    s = s.replace('g\u0307', 'g\u0304h').replace('x', 'k\u0331h').replace('q\u0323', 'q')
    s = re.sub('([aeiou]\u0304?)\u0303([iu]?)', '\\1\\2n\u0303', s)     # a nasal vowel
    s = re.sub('a([iu])\u0303', 'a\\1n\u0303', s)
    s = unicodedata.normalize('NFC', s).strip(' .')
    if w and w.split()[-1:] and w.split()[-1][-1:] == 'ہ' and re.search(r'[^āaeiou\s]ah$|iah$', s) and unicodedata.normalize('NFD', s).split()[-1] not in KEEPH: s = s[:-1]
    return s
