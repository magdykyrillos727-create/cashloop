#!/usr/bin/env python3
"""صورة واحدة لمنتجين مختلفين: الفحص ده بيمنعها من الرجوع.

الحكاية: 15541 و15542 و15543 (كلير اير ٤ مجم: ٧ أقراص · ١٤ قرص · ٧ أكياس) كان ليهم نفس الصورة،
فالعميل شاف شريط أقراص تحت اسم «٧ أكياس» وافتكر إن الاسم غلط. الاسم كان صح، والصورة هي اللي غلط.

فيه ١٨٦ صورة في الكتالوج مشتركة بين أكتر من صف من قبل (صور مشتركة بين عبوّات نفس المنتج، أو صور
مصدرها واحد). مش من حق الفحص يفشّل البناء على حاجة موجودة قبل ما يتولد. فالمقارنة بتحصل مع خط أساس
محفوظ في الريبو (`data/photo-duplicates-baseline.json`): أي صورة **جديدة** تبقى مشتركة، أو صورة في
الخط الأساسي زاد عدد صفوفها، بتوقف البناء.

    python3 scripts/check_photo_unique.py            # يتأكد من البناء في site/out
    python3 scripts/check_photo_unique.py --update    # يعيد كتابة خط الأساس (بقرار، مش تلقائي)
"""
import glob
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
SHARDS = os.environ.get('PHOTO_SHARDS') or os.path.join(ROOT, 'site', 'out', 'data', 'p')
BASELINE = os.environ.get('PHOTO_BASELINE') or os.path.join(ROOT, '..', 'data', 'photo-duplicates-baseline.json')


def shared_images():
    seen = {}
    for f in glob.glob(os.path.join(SHARDS, '*.json')):
        with open(f, encoding='utf-8') as fh:
            rows = json.load(fh)
        for row in rows.values():
            if not isinstance(row, dict):
                continue
            img = row.get('image_url') or ''
            if not img or '/placeholder' in img or '/img/fb-' in img or img.startswith('http'):
                continue
            seen.setdefault(img, []).append(row.get('id'))
    return {k: v for k, v in seen.items() if len(v) > 1}


def main():
    if not os.path.isdir(SHARDS):
        print('needs a build — skipped: site/out is not here (run: python3 site/build.py && ./site/assemble.sh)')
        return 0
    current = shared_images()
    if '--update' in sys.argv:
        os.makedirs(os.path.dirname(BASELINE), exist_ok=True)
        with open(BASELINE, 'w', encoding='utf-8') as fh:
            json.dump({'note': 'الصور المشتركة الموجودة وقت إنشاء الفحص؛ أي اشتراك جديد يوقف البناء',
                       'images': {k: sorted(v) for k, v in sorted(current.items())}}, fh, ensure_ascii=False, indent=1)
        print(f'baseline written: {len(current)} shared images')
        return 0
    try:
        with open(BASELINE, encoding='utf-8') as fh:
            base = json.load(fh).get('images', {})
    except FileNotFoundError:
        print(f'FAIL: no baseline at {BASELINE} (run with --update once, and commit it)')
        return 1
    problems = []
    for img, ids in current.items():
        old = base.get(img)
        if old is None:
            problems.append(f'صورة جديدة مشتركة بين {len(ids)} منتجات: {img} → {sorted(ids)[:6]}')
        elif len(ids) > len(old):
            problems.append(f'صورة كانت على {len(old)} منتج وبقت على {len(ids)}: {img} → {sorted(ids)[:6]}')
    if problems:
        print(f'FAIL: {len(problems)} صورة مشتركة زيادة على خط الأساس')
        for p in problems[:12]:
            print('  ·', p)
        return 1
    print(f'ok: {len(current)} صورة مشتركة، مفيش واحدة جديدة ({len(base)} في خط الأساس)')
    return 0


if __name__ == '__main__':
    sys.exit(main())
