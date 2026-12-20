#!/usr/bin/env python3
"""الدورة الميكانيكية لتعديلات مراجعة Gemini على bank_ar_v4.json.

١. rx_class: كل إجراء/شخص/تحليل بيتشال وينتقل pharmacist_note — على الـ٤٠٠ كلهم.
٢. escalate مقابل منتج آمن: القايمة الصريحة من Gemini بتبقى escalate=false والـred_flags بتفضل.
٣. تصليحات رقمية صريحة (age_min · pregnancy · إعادة تسمية).
٤. تقرير أعداد + فحص (escalate مع shelf) و(escalate=false بلا منتج).
"""
import json, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = os.path.join(ROOT, 'bank', 'bank_ar_v4.json')
b = json.load(open(P))
meta = b['symptom_meta_final']
by = {s['sid']: s for s in meta}

NOT_A_DRUG = ['خلع', 'تحليل', 'تحاليل', 'طوارئ', 'دكتور', 'إيقاف النزيف', 'ايقاف النزيف', 'جبيرة',
              'تمارين', 'راحة', 'كمادات', 'سحب', 'كشف', 'أشعة', 'اشعة', 'عملية', 'جراحة', 'غسيل',
              'استشارة', 'متابعة', 'قياس', 'اختبار', 'مساج', 'تدليك']
rx_moved = 0; rx_rows = 0
for s in meta:
    rx = s.get('rx_class') or []
    keep = []
    for x in rx:
        if any(k in str(x) for k in NOT_A_DRUG):
            note = (s.get('pharmacist_note') or '').strip()
            add = f'إجراء مش دوا: {x}'
            if add not in note:
                s['pharmacist_note'] = (note + ' · ' + add).strip(' ·') if note else add
            rx_moved += 1
        else:
            keep.append(x)
    if keep != rx:
        s['rx_class'] = keep; rx_rows += 1

SAFE = {'S342', 'S362', 'S363', 'S373', 'S158', 'S161', 'S182', 'S329'}
esc_flipped = 0
for sid in SAFE:
    s = by.get(sid)
    if s and s.get('escalate'):
        s['escalate'] = False
        s['escalate_note'] = 'فيه منتج آمن (مراجعة Gemini) — الترشيح شغال والـred_flags بتحمي.'
        esc_flipped += 1

NUM = {'S052': {'age_min': 0}, 'S236': {'age_min': 6}, 'S369': {'age_min': 24}, 'S068': {'age_min': 6},
       'S088': {'escalate': True}, 'S077': {'pregnancy': 'refer'}, 'S296': {'pregnancy': 'refer'}}
num_fixed = 0
for sid, patch in NUM.items():
    s = by.get(sid)
    if not s: continue
    for k, v in patch.items():
        if s.get(k) != v: s[k] = v; num_fixed += 1

RENAME = {'S368': 'التسنين', 'S056': 'التهاب زور'}
renamed = 0
for sid, name in RENAME.items():
    s = by.get(sid)
    if s and s.get('symptom') != name:
        s['symptom'] = name; renamed += 1

sym = json.load(open(os.path.join(ROOT, 'site', 'data', 'symptoms.json')))
shelved = {i['sid'] for i in sym['items'] if i.get('shelf')}
esc_with_shelf = [s['sid'] for s in meta if s.get('escalate') and s['sid'] in shelved]
no_prod = [s['sid'] for s in meta if not s.get('escalate') and not (s.get('otc_class') or s.get('rx_class'))]

json.dump(b, open(P, 'w'), ensure_ascii=False, indent=1)
rep = {'rx_moved': rx_moved, 'rx_rows': rx_rows, 'escalate_flipped': esc_flipped,
       'numeric_fixed': num_fixed, 'renamed': renamed,
       'escalate_with_shelf': esc_with_shelf, 'no_product_rows': len(no_prod)}
json.dump(rep, open(os.path.join(ROOT, 'bank', 'review_apply_report.json'), 'w'), ensure_ascii=False, indent=1)
print(json.dumps(rep, ensure_ascii=False))
