#!/usr/bin/env python3
"""بوابة الباندل: الملف اللي هيترفع هو النسخة اللي اتقاست، مش نسخة قديمة سايبة.

الخلفية: assemble.sh بينسخ site/static-api.js للـout. الملف ده كان v224 بينما الشغل الحقيقي
كان v250 — يعني البناء كان هيرفع نسخة من غير أي إصلاح، ومحدش كان هيعرف.

الاستخدام: python3 scripts/check_bundle.py [--expect SHA]
الـsha المتوقع في site/BUNDLE.sha لو مش متحدد.
"""
import hashlib, os, sys, glob

def sha(p):
    h = hashlib.sha256()
    with open(p, "rb") as f:
        for b in iter(lambda: f.read(1 << 20), b""):
            h.update(b)
    return h.hexdigest()

def main():
    site = os.path.abspath(os.environ.get("SITE_DIR",
        os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "site")))
    main_bundle = os.path.join(site, "static-api.js")
    if not os.path.exists(main_bundle):
        print("!! مفيش site/static-api.js"); return 1
    expect = None
    for i, a in enumerate(sys.argv):
        if a == "--expect" and i + 1 < len(sys.argv): expect = sys.argv[i + 1]
    if not expect:
        rec = os.path.join(site, "BUNDLE.sha")
        if os.path.exists(rec):
            expect = open(rec, encoding="utf-8").read().split()[0]
    got = sha(main_bundle); size = os.path.getsize(main_bundle)
    print(f"site/static-api.js  {size} bytes  {got}")
    if expect and got != expect:
        print(f"X  مش مطابق للمقاس: المتوقع {expect}")
        print("   البناء هيوقف. حدّث site/static-api.js بالنسخة اللي اتقاست، أو BUNDLE.sha لو التغيير مقصود.")
        return 1
    other = []
    for p in glob.glob(os.path.join(site, "**", "static-api*.js"), recursive=True):
        ap = os.path.abspath(p)
        if ap == main_bundle: continue
        if os.sep + "out" + os.sep in ap and "static-api-v" not in os.path.basename(ap): continue
        other.append((os.path.relpath(ap, site), sha(p), os.path.getsize(p)))
    if other:
        print(f"\n! {len(other)} نسخة تانية في المشروع:")
        for rel, h, n in sorted(other):
            print(f"   {rel:<46}{n:>9} bytes  {h[:12]}  {'نفس النسخة' if h == got else 'مختلفة'}")
    print("\nOK الباندل مطابق" if expect else "\n! مفيش sha متسجل — سجّل واحد في site/BUNDLE.sha")
    return 0

if __name__ == "__main__":
    sys.exit(main())
