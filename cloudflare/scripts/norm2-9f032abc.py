# -*- coding: utf-8 -*-
"""v2: التقسيم دايمًا · لام الجر قبل التوكنة · أقل عدد كلمات · شيل سوابق متعددة"""
import re, unicodedata
from norm import base, strict, loose, drop_filler

PRE=("ال","ل","ب","و","ف","ا","ت","ي","ن","م")
_VOCAB=set()
def set_vocab(v): 
    global _VOCAB; _VOCAB=set(v)

def _seg(s, vocab, maxl):
    n=len(s); best=[None]*(n+1); best[0]=[]
    for i in range(n):
        if best[i] is None: continue
        for j in range(min(n,i+maxl), i, -1):
            w=s[i:j]
            if w in vocab:
                c=best[i]+[w]
                if best[j] is None or len(c)<len(best[j]): best[j]=c
        if best[i+1] is None: best[i+1]=best[i]+[s[i]]
    return best[n] or [s]

def tokens2(s, vocab=None):
    vocab = _VOCAB if vocab is None else vocab
    maxl = max((len(v) for v in vocab), default=8)
    s = drop_filler(strict(s)); s = loose(s)
    out=[]
    for t in s.split():
        if len(t)<=2: continue
        forms={t}
        # strip up to 2 prefixes if remainder is a known word
        cur=t
        for _ in range(2):
            for p in PRE:
                if cur.startswith(p) and len(cur)-len(p)>=3:
                    rest=cur[len(p):]
                    if rest in vocab: forms.add(rest); cur=rest; break
        known = any(f in vocab for f in forms)
        if not known and len(t)>=5:
            pieces=_seg(t, vocab, maxl)
            if len(pieces)<=3 and all(p in vocab or len(p)==1 for p in pieces) and any(p in vocab for p in pieces):
                forms |= set(p for p in pieces if len(p)>1)
        out.extend(forms)
    return out
