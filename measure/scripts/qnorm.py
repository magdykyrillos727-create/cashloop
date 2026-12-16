"""Query-side normalisation, mechanical guard, collision rule and the substitution measurement.
Nothing here touches the index: it is all computed from what the customer said plus the catalogue's key set."""
import json, re, unicodedata, collections
AR='٠١٢٣٤٥٦٧٨٩'
TASH=re.compile(r'[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]')
STR_UNITS={'ميكروجرام':'mcg','مايكروجرام':'mcg','ميكروغرام':'mcg','مكجم':'mcg','mcg':'mcg','ug':'mcg',
 'مليجرام':'mg','ميلليجرام':'mg','ملجم':'mg','مجم':'mg','مج':'mg','mg':'mg',
 'وحده دوليه':'iu','وحدات دوليه':'iu','iu':'iu','i.u':'iu',
 'جرام':'g','جم':'g','gm':'g','g':'g','ملل':'ml','مل':'ml','ml':'ml','كجم':'kg','كيلو':'kg','لتر':'l','%':'%'}
STR_ALT='|'.join(re.escape(k) for k in sorted(STR_UNITS,key=len,reverse=True))
STR_RE=re.compile(r'(\d+(?:[.,]\d+)?)\s*(%s)'%STR_ALT)
RATIO_RE=re.compile(r'(\d+(?:[.,]\d+)?)\s*/\s*(\d+(?:[.,]\d+)?)')
FORMS=['كبسولات','كبسولة','كبسوله','اقراص','امبول','تحاميل','بخاخة','بخاخه','بخاخ','محلول','معلق','مرهم','كريم','قطرة','قطره','لبوس','فوار','فيال','سبراي','اكياس','شراب','قرص','حبوب','برشام','نقط','لاصق','جل','كيس','تحميلة']
FORM_RE=re.compile('|'.join(sorted(FORMS,key=len,reverse=True)))
PACK_RE=re.compile(r'(\d+)\s*(?:قرص|اقراص|كبسولة|كبسوله|كبسولات|شريط|عبوة|عبوه|علبة|علبه|كيس|اكياس|امبول|فيال|لبوس|تحميلة|منديل|فتلة)')
def unify_numbers(s):
    s=''.join(str(AR.index(c)) if c in AR else c for c in str(s or ''))
    s=s.replace('٫','.').replace(',','.')
    s=re.sub(r'(?<=\d),(?=\d{3}\b)','',s)
    return s
def normalise(s):
    s=unify_numbers(s)
    s=TASH.sub('',s)
    s=unicodedata.normalize('NFKC',s).lower()
    for a,b in [('ة','ه'),('ى','ي'),('أ','ا'),('إ','ا'),('آ','ا'),('ٱ','ا'),('ء','ا'),('ئ','ي'),('ؤ','و'),('چ','ج'),('گ','ج')]:
        s=s.replace(a,b)
    s=re.sub(r'[^\w\u0621-\u064A0-9.%/]+',' ',s)
    return ' '.join(s.split())
def parse(name):
    """returns dict(name_key, strength, form, pack, tokens)"""
    s=normalise(name)
    st=[]; 
    for m in STR_RE.finditer(s): st.append(m.group(1).replace(',','.')+STR_UNITS.get(m.group(2),m.group(2)))
    for m in RATIO_RE.finditer(s): st.append(m.group(1)+'/'+m.group(2))
    core=STR_RE.sub(' ',s); core=RATIO_RE.sub(' ',core)
    pack=''
    m=PACK_RE.search(core)
    if m: pack=m.group(1)
    core=PACK_RE.sub(' ',core)
    form=''
    m=FORM_RE.search(core)
    if m: form=m.group(0)
    core=FORM_RE.sub(' ',core)
    toks=[t for t in core.split() if t and not re.fullmatch(r'\d+(\.\d+)?',t)]
    return dict(name_key=' '.join(toks),strength='+'.join(sorted(set(st))),form=form,pack=pack,tokens=toks)
# ---- rule 2: phonetic substitution table (cross-class only; within-class is already folded away)
SUBST={'س':['ص','ث'],'ص':['س'],'د':['ض','ذ'],'ض':['د'],'ت':['ط'],'ط':['ت'],'ك':['ق'],'ق':['ك','غ'],
       'ه':['ح','ة'],'ح':['ه','خ'],'ز':['ذ','س'],'ذ':['ز','د'],'ث':['س','ت','ف'],'ف':['ث'],'غ':['ق','خ'],
       'خ':['ح','غ'],'ع':['ا'],'ر':['ل'],'ل':['ر','ن'],'م':['ب'],'ب':['م'],'ن':['ل'],'ي':['ى'],'و':['ؤ']}
def variants_one(tok):
    out=set()
    for i,c in enumerate(tok):
        for alt in SUBST.get(c,[]):
            out.add(tok[:i]+alt+tok[i+1:])
    return out
def variants_two(tok):
    out=set(variants_one(tok))
    for i,c in enumerate(tok):
        for alt in SUBST.get(c,[]):
            base=tok[:i]+alt+tok[i+1:]
            for j in range(len(base)):
                if j==i: continue
                for alt2 in SUBST.get(base[j],[]):
                    out.add(base[:j]+alt2+base[j+1:])
    return out
# ---- mechanical guard: every token must come from the product's own name or the approved street table
DICT=json.load(open('/downloads/layer2_dialect_dictionary_clean-a6e11cf4.json'))
STREET=set()
for e in DICT['categories']+DICT['pharmacy_classes']:
    for w in (e.get('dialect_words') or []):
        for t in normalise(w).split(): STREET.add(t)
def guard_ok(tokens, own_tokens):
    own=set(normalise(' '.join(own_tokens)).split())
    return all(t in own or t in STREET for t in tokens)
if __name__=='__main__':
    print('street table size',len(STREET))
    for n in ['بنادول اكسترا اوبتيزورب ٢٤ قرص','اوجمنتين مضاد حيوي ٤٥٧ مج 70 مل شراب','التهاب الحلق 457 مجم']:
        print(' ',n,'->',parse(n))
