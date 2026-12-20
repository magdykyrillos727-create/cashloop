#!/usr/bin/env python3
"""يبني site/data/symptoms.json من bank_ar_v4.json + bank_cat_map.json.

لكل عَرَض: الصياغات (٤٠٠ عَرَض · ١٬٤٢٧ صياغة)، والقسم اللي بيترشح منه في الكتالوج (بالخريطة
المراجَعة)، والمواد (otc/rx)، والأعلام الحمرا. الكتالوج مااتلمسش — ده ملف بيانات منشور.
"""
import json, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
bank = json.load(open(os.path.join(ROOT, 'bank', 'bank_ar_v4.json')))
cmapdoc = json.load(open(os.path.join(ROOT, 'bank', 'bank_cat_map.json')))
cmap = cmapdoc['labels']
CATS = set(cmapdoc.get('catalogue_categories') or [])

def fold(s):
    s = str(s or '')
    s = re.sub(r'[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]', '', s)
    s = s.replace('أ','ا').replace('إ','ا').replace('آ','ا').replace('ٱ','ا').replace('ة','ه').replace('ى','ي').replace('ئ','ي').replace('ؤ','و')
    s = re.sub(r'[٠-٩]', lambda m: str('٠١٢٣٤٥٦٧٨٩'.index(m.group())), s)
    return re.sub(r'\s+', ' ', s).strip()

meta = {s['sid']: s for s in bank['symptom_meta_final']}
items = []
for s in bank['symptoms_final']:
    m = meta.get(s['sid'], {})
    prim = None
    for d in (m.get('differential') or []):
        c = d.get('cat')
        p = c if c in CATS else cmap.get(c, {}).get('primary')
        if p: prim = p; break
    # عَرَض مفيش له differential: القسم بيتاخد من المادة اللي في البنك نفسه (otc_class/rx_class)
    # عن طريق الليبل اللي بيعرّفها، وبعدين primary بتاعه من نفس الخريطة المراجَعة — مفيش تخمين قسم.
    if not prim:
        for a in (m.get('otc_class') or []) + (m.get('rx_class') or []):
            for label, v in cmap.items():
                if a in (v.get('predicate', {}).get('actives') or []):
                    prim = v.get('primary'); break
            if prim: break
    items.append({
        'sid': s['sid'],
        'symptom': s['symptom'],
        'phrasings': s.get('phrasings') or [],
        'folded': sorted({fold(p) for p in (s.get('phrasings') or []) + [s['symptom']]}, key=lambda x: -len(x.split())),
        'category': prim,
        'otc_class': m.get('otc_class') or [],
        'rx_class': m.get('rx_class') or [],
        'red_flags': m.get('red_flags') or [],
        'escalate': bool(m.get('escalate')),
        'duration_days': m.get('duration_days'),
        'pregnancy': m.get('pregnancy'),
    })
doc = {'version': 1, 'symptoms': len(items),
       'phrasings': sum(len(i['folded']) for i in items),
       'note': 'مولّد من bank_ar_v4.json + bank_cat_map.json. القسم من الخريطة المراجَعة، مش من اسم التصنيف.',
       'items': items}
out = os.path.join(ROOT, 'site', 'data', 'symptoms.json')
json.dump(doc, open(out, 'w'), ensure_ascii=False)
print('symptoms:', len(items), 'phrasings:', doc['phrasings'], 'with category:', sum(1 for i in items if i['category']))
print('no category:', [i['sid'] for i in items if not i['category']][:10])
print('saved', out, os.path.getsize(out)//1024, 'KB')
