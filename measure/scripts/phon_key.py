"""Phonetic key for Arabic drug names: strength and dosage form are separated out BEFORE folding,
so 457 مج and 1 جم never collapse; the brand core is then folded to a consonant skeleton."""
import re, unicodedata
TASHKEEL=re.compile(r'[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]')
AR_DIGITS='٠١٢٣٤٥٦٧٨٩'
STRENGTH_UNITS={'مجم':'mg','مج':'mg','مل':'ml','ملل':'ml','جم':'g','جرام':'g','كجم':'kg','كيلو':'kg','لتر':'l','%':'%','mg':'mg','ml':'ml','gm':'g','iu':'iu','م.و':'iu','وحدة':'iu'}
STRENGTH_RE=re.compile(r'(\d+(?:[.,]\d+)?)\s*(مجم|مج|ملل|مل|جم|جرام|كجم|كيلو|لتر|%|mg|ml|gm|iu|م\.و|وحدة)')
RATIO_RE=re.compile(r'(\d+(?:[.,]\d+)?)\s*/\s*(\d+(?:[.,]\d+)?)')
FORMS=['كبسولات','كبسولة','كبسوله','اقراص','أقراص','امبول','امبولات','تحاميل','بخاخة','بخاخه','بخاخ','محلول','معلق','مرهم','كريم','قطرة','قطره','قطرات','لبوس','فوار','فيال','سبراي','اكياس','أكياس','شراب','اقراص','قرص','كبسولة','حبوب','برشام','نقط','لاصق','جل','كيس','تحميلة','لبوسة']
PACK_WORDS=['قرص','اقراص','أقراص','كبسولة','كبسوله','كبسولات','شريط','عبوة','عبوه','علبة','علبه','كيس','اكياس','أكياس','امبول','فيال','لبوس','تحميلة','تحميله','منديل','فتلة','فتله']
FORM_RE=re.compile('|'.join(sorted(set(FORMS),key=len,reverse=True)))
PACK_RE=re.compile(r'(\d+)\s*(?:' + '|'.join(sorted(set(PACK_WORDS),key=len,reverse=True)) + ')')
# words that say what the drug is for or how it is taken, not which drug it is: they repeat across
# dozens of brands, so they never belong in an identity key
STOP={'مضاد','حيوي','مضادحيوي','مسكن','خافض','للالام','للالم','للحراره','للحرارة','للصداع','للاسنان','للالاسنان','للبرد','للكحه','للكحة',
      'للجيوب','للانف','للأنف','للحساسيه','للحساسية','للقولون','للمعده','للمعدة','للضغط','للسكر','فيتامين','فيتامينات','مكمل','مكملات',
      'غذائي','بطعم','برايحه','برائحة','ممتد','المفعول','سريع','مركز','معوي','موضعي','تحت','الجلد','بالفم','للاطفال','للأطفال','للرضع',
      'للكبار','للنساء','للرجال','ومضاد','خافضه','مهضم','ملين','منشط','مقوي','للوقايه','للوقاية','لعلاج','علاج'}
FOLD={'چ':'ج','گ':'ج','ڤ':'ف','پ':'ب','ق':'ك','ط':'ت','ث':'س','ذ':'ز','ظ':'ز','ض':'ز',
      'ع':'ا','ء':'ا','أ':'ا','إ':'ا','آ':'ا','ٱ':'ا','ة':'ه','ى':'ي','ئ':'ي','ؤ':'و'}
LONG=set('اوي')
def normalize(s):
    s=str(s or '')
    s=''.join(str(AR_DIGITS.index(c)) if c in AR_DIGITS else c for c in s)
    s=TASHKEEL.sub('',s)
    s=unicodedata.normalize('NFKC',s).lower()
    return s
def split_name(name):
    """returns (brand_core_tokens, strength_norm, form, pack_count)"""
    s=normalize(name)
    strengths=[]
    for m in STRENGTH_RE.finditer(s):
        v=m.group(1).replace(',','.')
        u=STRENGTH_UNITS.get(m.group(2),m.group(2))
        strengths.append('%s%s'%(v,u))
    for m in RATIO_RE.finditer(s):
        strengths.append('%s/%s'%(m.group(1),m.group(2)))
    core=STRENGTH_RE.sub(' ',s)
    core=RATIO_RE.sub(' ',core)
    packs=[m.group(1) for m in PACK_RE.finditer(core)]
    core=PACK_RE.sub(' ',core)
    forms=[]
    for m in FORM_RE.finditer(core):
        forms.append(m.group(0))
    core=FORM_RE.sub(' ',core)
    tokens=[t for t in re.split(r'[^\w\u0621-\u064A0-9]+',core) if t]
    tokens=[t for t in tokens if not re.fullmatch(r'\d+(\.\d+)?',t)]
    tokens=[t for t in tokens if t not in STOP]
    return tokens,strengths,(forms[0] if forms else ''),(packs[0] if packs else '')
def fold_token(t):
    if t.startswith('ال') and len(t)>=5: t=t[2:]      # definite article
    t=''.join(FOLD.get(c,c) for c in t)
    t=''.join(c for c in t if c not in LONG) or t[:1]
    out=[]
    for c in t:
        if not out or out[-1]!=c: out.append(c)
    return ''.join(out)
def key_of(name):
    tokens,strengths,form,pack=split_name(name)
    core=''.join(fold_token(t) for t in tokens)
    return dict(key=core or fold_token(normalize(name)),strength='+'.join(sorted(set(strengths))),
                form=form,pack=pack,tokens=tokens)
if __name__=='__main__':
    for n in ['بنادول اكسترا اوبتيزورب 24 قرص','اوجمنتين مضاد حيوي 457 مج 70 مل شراب','اوجمنتين مضاد حيوي 1جم | 14 قرص',
              'بانادول مايجرين اقراص مسكن للصداع النصفي','اليرفين 120 مجم اقراص','كتافلام 50 مجم اقراص']:
        print('%-46s %s'%(n[:44],key_of(n)))
