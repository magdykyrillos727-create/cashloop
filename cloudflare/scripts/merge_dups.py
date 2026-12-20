#!/usr/bin/env python3
"""دمج عناقيد التكرار اللي Gemini طلعها — بحذر.

بيدمج بس العناقيد اللي صفوفها متطابقة فعلًا (نفس escalate · otc_class · rx_class · الحمل/السن · القسم).
أي عنقود فيه فرق حقيقي (التهاب حلق فيروسي مقابل بكتيري) بيتسيب ويتسجل — «مش متأكد = متدمجش».
الـphrasings وred_flags بتتجمع مش بتترمي.
"""
import json, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
B = os.path.join(ROOT, 'bank', 'bank_ar_v4.json')
b = json.load(open(B))
meta = {s['sid']: s for s in b['symptom_meta_final']}
items = {s['sid']: s for s in b['symptoms_final']}
clusters = json.load(open(os.path.join(ROOT, 'bank', 'dup-index.json')))['clusters']

def sig(sid):
    m = meta.get(sid) or {}
    cats = tuple(sorted(d.get('cat') for d in (m.get('differential') or [])))
    return (bool(m.get('escalate')), tuple(sorted(m.get('otc_class') or [])),
            tuple(sorted(m.get('rx_class') or [])), m.get('pregnancy'), m.get('age_min'), cats)

merged, skipped, drop = [], [], set()
for c in clusters:
    sids = [s for s in (c.get('sids') or []) if s in meta and s in items]
    if len(sids) < 2: continue
    if len({sig(s) for s in sids}) != 1:
        skipped.append({'name': c.get('name'), 'sids': sids, 'why': 'الصفوف مختلفة في القسم/الترشيح/الحمل — محتاجة حكم'})
        continue
    keep = max(sids, key=lambda s: len(items[s].get('phrasings') or []))
    kp = list(items[keep].get('phrasings') or [])
    krf = list(meta[keep].get('red_flags') or [])
    for s in sids:
        if s == keep: continue
        for p in items[s].get('phrasings') or []:
            if p not in kp: kp.append(p)
        for rf in meta[s].get('red_flags') or []:
            if rf not in krf: krf.append(rf)
        drop.add(s)
    items[keep]['phrasings'] = kp
    meta[keep]['red_flags'] = krf
    meta[keep]['merged_from'] = [s for s in sids if s != keep]
    merged.append({'name': c.get('name'), 'keep': keep, 'from': [s for s in sids if s != keep]})

b['symptoms_final'] = [s for s in b['symptoms_final'] if s['sid'] not in drop]
b['symptom_meta_final'] = [s for s in b['symptom_meta_final'] if s['sid'] not in drop]
json.dump(b, open(B, 'w'), ensure_ascii=False, indent=1)
rep = {'merged_clusters': len(merged), 'dropped_rows': len(drop),
       'skipped_clusters': len(skipped), 'merged': merged, 'skipped': skipped}
json.dump(rep, open(os.path.join(ROOT, 'bank', 'dup_merge_report.json'), 'w'), ensure_ascii=False, indent=1)
print(json.dumps({'merged_clusters': len(merged), 'dropped_rows': len(drop), 'skipped': len(skipped)}, ensure_ascii=False))
for s in skipped[:6]: print('  skipped:', s['name'], s['sids'])
