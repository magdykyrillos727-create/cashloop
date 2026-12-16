"""Final brand token rule.

Base = v2: the first whole token that is not a form word, not a generic word and not a
quantity or unit word, minimum length 2.

Narrow additions:
 1. a token starting with a digit is a quantity, never a brand (2400وحدهمل)
 2. a short letter+digit token (دي3, ب12) is never a brand
 3. the vitamin letter that follows فيتامين/فيتامينات (دي, سي, بي, دال, اي) is junk, not a
    brand. Scanning continues past it, so a real brand written after it is still found:
    فيتامين د3 اون تارجت -> اون, فيتامين د3 ... كبسولة فيتاكير -> فيتاكير,
    فيتامين سي بلس سيديكو -> سيديكو, فيتامين د3 ليبوزومال -> ليبوزومال.
 4. a few pure descriptors are generic: دولية, مستورد, عالمية. Inside a vitamin name the
    words بلس, فورت, كيدز, مضغ, كومبلكس, اللسان, تحت, وفيتامين are skipped as well.
"""
import json, re
import phon_key
from qnorm import parse, normalise

FORMS=set('كبسولات كبسوله كبسولة اقراص قرص امبول امبولات تحاميل تحميله بخاخه بخاخة بخاخ محلول معلق مرهم كريم قطره قطرة قطرات لبوس لبوسه فوار فيال سبراي اكياس شراب حبوب برشام نقط لاصق جل كيس مضمضه غسول شامبو صابون معجون بودره ساشيه حقن مركب سائل'.split())
UNITS=set('مل ملل جم جرام مجم مج لتر كجم كيلو قرص اقراص كبسوله كبسولات شريط عبوه عبوة علبه قطعه قطع كيس اكياس فتله زجاجه قزازه فيال امبول منديل غسله حبه وحده وحدات'.split())
GEN=set(phon_key.STOP)
allrows=json.load(open('/tmp/cl/pilot/full18067.json'))
for r in allrows:
    for f in (r.get('category'),r.get('subcategory')):
        for t in normalise(f or '').split(): GEN.add(t)
GEN|=set('مسحوق مشروب زيت معطر معجون فيتامين حليب ملح مطهر بهارات عصير جبنه ورق فوليك مرطب صوص شاور سيروم ذره شعر كفته مكسرات سجق مربي لوبيا علبه قطع سكر شاي بن لبن ماء مياه عسل ارز رز بيض دقيق زبادي صابون تيشيرت بنطلون قميص طقم شورت جاكيت جينز حذاا فستان صندل عبايه مكرونه بوت كريب تشيكن حلوى بسكوت شوكولاته مقرمشات منظف مناديل دواا مكمل'.split())
GEN|=set('دوليه دولية مستورد مستورده عالميه عالمية'.split())
VITSKIP=set('بلس فورت كيدز مضغ كومبلكس اللسان تحت وفيتامين'.split())
UNITRE=re.compile(r'^\d+(\.\d+)?(مل|جم|مجم|مج|لتر|كجم|كيلو|قرص|اقراص|كبسوله|كبسولات|شريط|عبوه|قطعه|كيس|اكياس|فتله|زجاجه|قزازه|فيال|امبول|منديل|غسله|وحده|%|mg|ml|g|iu)?$')
VITRE=re.compile(r'^[\u0621-\u064a]{1,3}\d+$')
VITWORD={'فيتامين','فيتامينات'}

def words(name):
    out=[]
    for t in normalise(name).split():
        m=re.match(r'^([^\d]+)(\d.*)$',t)
        if m and m.group(1) and not UNITRE.match(m.group(1)):
            out.append(m.group(1)); out.append(m.group(2))
        else: out.append(t)
    return out

def brand(name):
    prev=''; seen_vit=False
    for t in words(name):
        if t[:1].isdigit() or UNITRE.match(t) or t in UNITS or t in FORMS or t in GEN:
            prev=t; continue
        if seen_vit and t in VITSKIP:
            prev=t; continue
        if prev in VITWORD and (VITRE.match(t) or len(t)<=3):
            seen_vit=True; prev=t; continue
        if VITRE.match(t):
            return ''
        if len(t)<2:
            prev=t; continue
        return t
    return ''
