import json, re, collections
import brandmod
from brandmod import allrows, FORMS, UNITRE, UNITS, GEN, VITSKIP, VITWORD, VITRE, words
from qnorm import parse, normalise

def brand3(name):
    """as brand(), but a two-character token is refused as a brand"""
    prev=''; seen_vit=False
    for t in words(name):
        if t[:1].isdigit() or UNITRE.match(t) or t in UNITS or t in FORMS or t in GEN:
            prev=t; continue
        if seen_vit and t in VITSKIP:
            prev=t; continue
        if prev in VITWORD and (VITRE.match(t) or len(t)<=3):
            seen_vit=True; prev=t; continue
        if VITRE.match(t): return ''
        if len(t)<3:
            prev=t; continue
        return t
    return ''
drugrows=[r for r in allrows if (r.get('category') or '').startswith('أدوي')]
ch=[]; two=collections.Counter()
for r in drugrows:
    nm=r.get('name_ar') or ''
    a=brandmod.brand(nm); b=brand3(nm)
    if a!=b: ch.append((nm,a,b))
    if a and len(a)==2: two[a]+=1
print('=== 1. two-letter brand tokens')
print('rows whose brand token is exactly two characters today: %d'%sum(two.values()))
print('distinct two-letter tokens: %d · most frequent: %s'%(len(two),two.most_common(20)))
print('rows that change under the refusal: %d'%len(ch))
toNone=[x for x in ch if not x[2]]
print('  of those, rows left with no brand at all: %d'%len(toNone))
print('  rows that move to a longer token: %d'%(len(ch)-len(toNone)))
for nm,a,b in ch[:25]: print('   %-50s %-4s -> %s'%(nm[:48],a,b or '(none)'))
lost=collections.Counter(x[1] for x in ch)
print('two-letter tokens involved, with counts:', lost.most_common())

print('\n=== 2. كيلو كالوري')
def strip_kcal(s):
    return re.sub(r'(كيلو\s*كالوري|كالوري|kcal|ك\.?كالوري)',' ',s)
kcal=[r for r in drugrows if re.search(r'(كيلو\s*كالوري|kcal|كالوري)',normalise(r.get('name_ar') or ''))]
print('drug rows writing calories: %d'%len(kcal))
for r in kcal[:8]:
    nm=r.get('name_ar') or ''
    print('   %-52s before %-8s after %s'%(nm[:50],parse(nm)['strength'] or '(none)',parse(strip_kcal(nm))['strength'] or '(none)'))

print('\n=== 3. zero and negative prices')
z=[r for r in allrows if (r.get('price_cents') or 0)<=0]
por=[r for r in z if r.get('price_on_request')]
genuine=[r for r in z if not r.get('price_on_request')]
print('rows at price 0 or below: %d of %d'%(len(z),len(allrows)))
print('  flagged price_on_request, i.e. deliberately not priced: %d'%len(por))
print('  genuinely zero without that flag: %d'%len(genuine))
neg=[r for r in allrows if (r.get('price_cents') or 0)<0]
print('  negative prices: %d'%len(neg))
for r in genuine[:10]: print('   %s · %s · merchant %s · price %s · category %s'%(r['id'],(r.get('name_ar') or '')[:42],r['merchant_id'],r.get('price_cents'),(r.get('category') or '')[:12]))
bycat=collections.Counter((r.get('category') or 'none')[:14] for r in genuine)
print('  genuine zeros by category:', bycat.most_common(6))

print('\n=== 4. no-strength rows, ten biggest brands under the new rule')
EXTRA=re.compile(r'(\d+(?:[.,]\d+)?)\s*(ميكروجرام|مايكروجرام|ميكروغرام|مكجم|mcg|ug|مليجرام|ميلليجرام|ملجم|مجم|مج|mg|وحده دوليه|وحدات دوليه|iu|i\.u|جرام|جم|gm|g|ملل|مل|ml|كجم|كيلو|لتر|%|l|kg)')
def has_strength(nm):
    s=strip_kcal(normalise(nm))
    return bool(EXTRA.search(s))
none_=[r for r in drugrows if not has_strength(r.get('name_ar') or '')]
big=collections.Counter()
for r in none_:
    b=brand3(r.get('name_ar') or '')
    if b: big[b]+=1
print('no strength anywhere: %d of %d (%.1f%%)'%(len(none_),len(drugrows),100*len(none_)/len(drugrows)))
for k,v in big.most_common(10):
    ex=[(r.get('name_ar') or '')[:42] for r in none_ if brand3(r.get('name_ar') or '')==k][:1]
    print('   %-12s %3d rows · %s'%(k,v,ex[0] if ex else ''))
