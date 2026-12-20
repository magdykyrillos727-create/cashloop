# -*- coding: utf-8 -*-
"""Reference normalizer — the single source of truth for query + bank normalisation.
Order: unify orthography -> strip filler -> longest-match first (applied by caller).
"""
import re, unicodedata

DIAC = re.compile(r"[\u064B-\u0652\u0670\u0640]")          # tashkeel + tatweel
FILLER = ["يا عم","يا باشا","لو سمحت","من فضلك","ممكن","عايز اعرف","محتاج اعرف",
          "هو فيه","فيه ايه","ايه","بقى","كده","طب","طيب","دلوقتي","لو تكرمت",
          "حاجه","حاجة","دوا","دواء","عندي","عندى","محتاج","عايز","بقاله","بقالها",
          "ومش","مش","ومضايقني","مضايقني","تعبني","ومش قادر","مش قادر","قادر",
          "من","في","على","عن","مع","انا","احنا","لو","سمحت","دكتور","ياريت"]
# orthographic unification (strict)
STRICT = {"أ":"ا","إ":"ا","آ":"ا","ٱ":"ا","ى":"ي","ئ":"ي","ؤ":"و","ة":"ه","گ":"ك","پ":"ب","ڤ":"ف"}
# extra unification used only for the loose key (Upper-Egypt pronunciation + common misspellings)
LOOSE = {"ق":"ج","ض":"د","ذ":"ز","ظ":"ز","ث":"س"}
NEG = ["مش","ما","لا","مفيش","بدون","غير","مت"]

def base(s):
    s = unicodedata.normalize("NFKC", s)
    s = DIAC.sub("", s)
    s = re.sub(r"[^\w\s\u0600-\u06FF]", " ", s)
    s = re.sub(r"[\u0660-\u0669]", lambda m: str(ord(m.group())-0x0660), s)
    s = re.sub(r"\s+", " ", s).strip()
    return s

def strict(s):
    s = base(s)
    for a,b in STRICT.items(): s = s.replace(a,b)
    return re.sub(r"(.)\1{2,}", r"\1\1", s)

def drop_filler(s):
    for f in sorted(FILLER, key=len, reverse=True):
        s = re.sub(r"(^|\s)"+re.escape(f)+r"(\s|$)", " ", s)
    return re.sub(r"\s+"," ",s).strip()

def loose(s):
    s = strict(s)
    for a,b in LOOSE.items(): s = s.replace(a,b)
    s = re.sub(r"(.)\1+", r"\1", s)          # collapse doubles
    return s

def has_negation(s):
    toks = strict(s).split()
    return any(t in NEG for t in toks) or any(t.startswith("م") and len(t)>3 and t in NEG for t in toks)

def key(s, mode="strict"):
    s = drop_filler(strict(s))
    return s if mode=="strict" else loose(s)

def grams(s, n=3):
    s = loose(drop_filler(strict(s)))
    return {s[i:i+n] for i in range(max(0,len(s)-n+1))} or {s}

def jac(a,b):
    A,B = grams(a), grams(b)
    return len(A&B)/max(1,len(A|B))

_PREFIX=("ال","ل","ب","و","ف")
def toks(s):
    """matching tokens: filler dropped, prefixes stripped when the rest is a word"""
    s = drop_filler(strict(s))
    s = loose(s)
    out=[]
    for t in s.split():
        if len(t)<=2: continue
        out.append(t)
        for p in _PREFIX:
            if t.startswith(p) and len(t)>len(p)+2:
                out.append(t[len(p):])
    return out
