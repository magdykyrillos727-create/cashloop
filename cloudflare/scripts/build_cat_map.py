#!/usr/bin/env python3
"""خريطة تصنيفات البنك → أقسام الكتالوج، من البيانات مش من الأسماء.

لكل ليبل في البنك (٢٩) فيه شرط صفة: كلمات في الاسم أو مواد فعّالة أو شكل دوائي. الشرط بيتشغّل على
صفوف الكتالوج، والأقسام اللي المطابقات بتقع فيها بتتحوّل لخريطة موزونة (٢–٥ أقسام لكل ليبل).
ده الأساس اللي Gemini وصفه: GS1 GPC بيصنّف بصفات المنتج مش باسمه.
المخرَج: bank/bank_cat_map.json (v2) — الكتالوج مااتلمسش.
"""
import json, glob, collections, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = os.path.join(ROOT, 'site', 'out', 'data', 'p', '*.json')

# الشرط لكل ليبل: any = كلمات كافية لوحدها · all = لازم كلهم · actives = مواد فعّالة
RULES = {
 'مسكنات':        {'actives': ['باراسيتامول','ايبوبروفين','ديكلوفيناك','اسبرين','أسبرين','نابروكسين','ميتاميزول','ديكلوفين']},
 'برد وكحة':      {'any': ['كحة','برد','بلغم','زكام','انفلونزا','أنفلونزا','حلق','سعال']},
 'جهاز هضمي':     {'any': ['معدة','حموضة','قولون','اسهال','إسهال','امساك','إمساك','هضم','مغص','غازات','مضاد حيوي']},
 'فيتامينات':     {'any': ['فيتامين','فيتامينات','مكمل','كالسيوم','حديد','زنك','اوميجا','أوميجا','multivitamin']},
 'عيون':          {'any': ['عين','عيون','قطرة عين','نقط عين','eye']},
 'جلد ومطهرات':   {'any': ['كريم','مرهم','جل','لوشن','مطهر','بيتادين','فطري','حساسية جلد']},
 'أطفال':         {'any': ['اطفال','أطفال','رضع','بيبي','حفاض','حليب اطفال','حليب أطفال']},
 'مزمن':          {'any': ['ضغط','سكري','كوليسترول','قلب','غدة','درقية','صرع']},
 'أعلى':          {'any': []},
 'أسفل':          {'any': []},
 'إكسسوار':       {'any': []},
 'بقالة':         {'any': ['بقالة','ارز','أرز','سكر','ملح','مكرونة','زيت','دقيق','بقوليات']},
 'مشروبات':       {'any': ['مشروب','عصير','مياه','مياه غازية','كولا','شاي','قهوة','مشروبات']},
 'ألبان':         {'any': ['لبن','حليب','زبادي','رايب']},
 'أجبان':         {'any': ['جبن','جبنة','مشللل','رومي','شيدر','موتزاريلا']},
 'خضار':          {'any': ['خضار','طماطم','بطاطس','بصل','فاكهة','فواكه','ليمون']},
 'لحوم':          {'any': ['لحم','لحمة','فراخ','دجاج','سمك','بسطرمة','سجق']},
 'سندوتشات':      {'any': ['سندوتش','ساندوتش','توست','فينو']},
 'برجر':          {'any': ['برجر','برغر','burger']},
 'مشويات':        {'any': ['مشوي','مشويات','كباب','كفتة','شاورما']},
 'مخبوزات':       {'any': ['خبز','عيش','فينو','توست','بقسماط']},
 'سناكس':         {'any': ['شيبسي','مقرمش','سناك','بسكويت','شوكولاتة','حلويات','كيك']},
 'زيوت':          {'any': ['زيت','سمن','سمنة']},
 'معلبات':        {'any': ['معلب','صلصة','تونة','مخلل','مربى','عسل']},
 'توابل':         {'any': ['توابل','بهارات','كمون','فلفل','قرفة','ملح']},
 'منظفات':        {'any': ['منظف','كلور','صابون','غسيل','مطهر ارضيات','معطر']},
 'مستلزمات':      {'any': ['مناديل','فوط','حفاض','اكياس','أكياس','مستلزمات']},
 'عناية':         {'any': ['شامبو','كريم بشرة','غسول','مزيل عرق','معجون','فرشاة','عناية']},
 'أحذية':         {'any': ['حذاء','شبشب','كوتشي','صندل']},
}

def load_rows():
    rows = []
    for f in glob.glob(P):
        d = json.load(open(f))
        for pid, r in d.items():
            if isinstance(r, dict):
                rows.append({'id': pid, 'cat': r.get('category'),
                             'name': (r.get('name_ar') or '') + ' ' + (r.get('name_en') or '')})
    return rows

def main():
    rows = load_rows()
    cats = collections.Counter(r['cat'] for r in rows)
    out = {}
    for label, rule in RULES.items():
        hits = []
        for r in rows:
            nm = r['name']
            if rule.get('actives'):
                if any(a in nm for a in rule['actives']):
                    hits.append(r); continue
            if rule.get('any'):
                if any(t in nm for t in rule['any']):
                    hits.append(r)
        by = collections.Counter(h['cat'] for h in hits)
        total = sum(by.values()) or 1
        top = [{'cat': c, 'rows': n, 'weight': round(n / total, 3)} for c, n in by.most_common(5)]
        out[label] = {
            'categories': top,
            'matched_rows': sum(by.values()),
            'fallback_tokens': (rule.get('actives') or rule.get('any') or [])[:8],
            'predicate': rule,
        }
    doc = {'version': 2,
           'why': 'خريطة موزونة من صفات المنتج على ٤٨,٧٠٠ صف، مش من اسم التصنيف (GS1 GPC). الكتالوج مااتلمسش.',
           'catalogue_rows': len(rows), 'catalogue_categories': len(cats),
           'labels': out}
    p = os.path.join(ROOT, 'bank', 'bank_cat_map.json')
    json.dump(doc, open(p, 'w'), ensure_ascii=False, indent=1)
    print(f'{len(out)} ليبل · كتالوج {len(rows)} صف · {len(cats)} قسم')
    for label, v in sorted(out.items(), key=lambda x: -x[1]['matched_rows']):
        top = ' · '.join(f"{c['cat']}({c['rows']})" for c in v['categories'][:3]) or '—'
        print(f"  {label:12s} matched={v['matched_rows']:6d} → {top}")
    zero = [k for k, v in out.items() if v['matched_rows'] == 0]
    print('ليبلز بصفر مطابقة:', zero)

if __name__ == '__main__':
    main()
