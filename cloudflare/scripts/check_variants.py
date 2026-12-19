#!/usr/bin/env python3
"""بوابة الأحجام: كل مقاس في الكتالوج لازم يكون في الملفات اللي التطبيق بيقراها.

الخلفية: الفيتشر اتبنى ١٤ ديسمبر والأحجام موجودة في D1 (٧٥٤٣ فاريانت على ٢٤٨٢ منتج)، وبالرغم من كده
اللينك فضل سنة كاملة بيوري مقاس واحد لكل وجبة. السبب إن slim_p.py كان بيعدّي على كل صف ويشيل حقول
«مالهاش قارئ»، و`variants` كان مكتوب في القايمة دي — فالحقل اتشال من الملفات المنشورة والداتا نفسها
سليمة. التوثيق مش كفاية: السكربت ده بيمنع التكرار.

    python3 scripts/check_variants.py /tmp/catalogue.json site/out
    python3 scripts/check_variants.py --self-test

بيقارن الكتالوج اللي البناء قراه بالملفات اللي البناء كتبها:
  * كل منتج عنده variants في الكتالوج لازم يظهر في data/detail (أو data/p لو لسه مش متقسّم) بنفس
    الـid ونفس السعر لكل مقاس.
  * عدد الفاريانتس الكلي لازم يطابق.
بيرجع 1 (ويفشل البناء) لو فيه أي فرق، ويطبع أول عشرة اختلافات.
"""
import json
import os
import sys


def load_catalogue(path):
    with open(path, encoding='utf-8') as fh:
        cat = json.load(fh)
    rows = {}
    for _mid, v in cat.items():
        for p in v.get('products') or []:
            if p.get('variants'):
                rows[str(p['id'])] = {int(x['id']): int(x.get('price') or 0) for x in p['variants']}
    return rows


def load_built(out):
    """كل الفاريانتس اللي اتكتبت فعليًا في الملفات المنشورة، من detail/ وp/ الاتنين."""
    got = {}
    for sub in ('detail', 'p'):
        d = os.path.join(out, 'data', sub)
        if not os.path.isdir(d):
            continue
        for name in os.listdir(d):
            if not name.endswith('.json'):
                continue
            try:
                rows = json.load(open(os.path.join(d, name), encoding='utf-8'))
            except Exception:
                continue
            for pid, row in rows.items():
                vs = row.get('variants') if isinstance(row, dict) else None
                if not vs:
                    continue
                got.setdefault(str(pid), {})
                for x in vs:
                    got[str(pid)][int(x['id'])] = int(x.get('price') or 0)
    return got


def compare(want, got, limit=10):
    problems = []
    missing = sorted(set(want) - set(got))
    for pid in missing[:limit]:
        problems.append(f'منتج {pid}: عنده {len(want[pid])} مقاس في الكتالوج ومفيش ولا واحد في المنشور')
    for pid in sorted(set(want) & set(got)):
        w, g = want[pid], got[pid]
        if w != g:
            problems.append(f'منتج {pid}: الكتالوج {w} والمنشور {g}')
        if len(problems) >= limit:
            break
    total_want = sum(len(v) for v in want.values())
    total_got = sum(len(v) for v in got.values())
    return problems, total_want, total_got, len(want), len(got)


def self_test():
    """بيانات صغيرة: الفحص لازم يمسك الفقد، ويعدّي لما كل حاجة موجودة."""
    want = {'1': {11: 16000, 12: 19000}, '2': {13: 5000}}
    ok = {'1': {11: 16000, 12: 19000}, '2': {13: 5000}}
    bad = {'1': {11: 16000, 12: 19000}}
    p_ok, *_ = compare(want, ok)
    p_bad, tw, tg, np_, ng = compare(want, bad)
    fails = []
    if p_ok:
        fails.append('الفحص رفض حالة سليمة: ' + '; '.join(p_ok))
    if not p_bad:
        fails.append('الفحص عدّى منتج ضايع مقاسه')
    if not (tw == 3 and tg == 2 and np_ == 2 and ng == 1):
        fails.append(f'الأرقام غلط: {tw} {tg} {np_} {ng}')
    for f in fails:
        print('FAIL ' + f)
    print('ALL PASS' if not fails else f'{len(fails)} FAILED')
    return 0 if not fails else 1


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    if '--self-test' in sys.argv:
        return self_test()
    if len(args) < 2:
        print(__doc__)
        return 2
    cat, out = args[0], args[1]
    want = load_catalogue(cat)
    got = load_built(out)
    problems, tw, tg, nw, ng = compare(want, got)
    print(f'variants: الكتالوج {tw} على {nw} منتج · المنشور {tg} على {ng} منتج')
    if problems:
        for p in problems:
            print('X ' + p)
        print(f'X الأحجام مش مطابقة — البناء هيوقف ({len(problems)} اختلاف على الأقل)')
        return 1
    print('OK كل مقاس في الكتالوج وصل للملفات المنشورة')
    return 0


if __name__ == '__main__':
    sys.exit(main())
