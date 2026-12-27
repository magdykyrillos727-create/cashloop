#!/usr/bin/env python3
"""بوابة التوصيل: كل حقل وكل ملف اتبنى لازم يكون متوصل.

الفكرة: الحقل اللي بيتخزن ومش بيوصل للملفات، أو الملف اللي بيتبني ومحدش بيطلبه،
بيطلع تحذير بالاسم بدل ما يعدي بالسكات.

الاستخدام:
    python3 scripts/check_wiring.py [--strict]
--strict يخلي التحذير فشل (exit 1) عشان الـbuild يقف.
"""
import json, glob, os, re, sys

SRC = os.environ.get("CATALOGUE_SRC", "/tmp/catalogue_replace.json")
OUT = os.environ.get("SITE_OUT", "/tmp/cl/cloudflare/site/out")
BUNDLE = os.environ.get("SITE_BUNDLE", "static-api.js")

SRC_DIR = os.environ.get("SRC_DIR", os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "src"))
CHAIN = ["assistant.js", "search-core-worker.mjs", "index.js", "segment.mjs", "hybrid-search.mjs",
         "search-core-43c82e31.mjs", "symptom-index.mjs", "symptom-match-v2.mjs", "classify.mjs"]


def load_bundle():
    p = os.path.join(OUT, BUNDLE)
    return open(p, encoding="utf-8").read() if os.path.exists(p) else ""


def load_chain():
    """مسار المساعد: الملفات اللي الباندل مابيورثهاش.

    البوابة كانت بتقرا `site/static-api.js` بس — فكل /data اللي المساعد بيطلبها (escalate ·
    symptoms · sem · promo · idx) كانت خارج الفحص، وده اللي خلّى ٦ مكوّنات تفضل ميتة
    أسبوع والبوابة بتقول «كل حاجة متوصلة». الفحص بقى على الاثنين.
    """
    out = []
    for name in CHAIN:
        p = os.path.join(SRC_DIR, name)
        if os.path.exists(p):
            out.append((name, open(p, encoding="utf-8").read()))
    return out

def catalogue_keys():
    # **عيب قديم:** كان بيرجّع قاموس واحد والمستدعي بيفكّ اتنين → `ValueError` كل مرة الكتالوج
    # مش موجود. يعني البوابة **بتقع** بدل ما تحذّر، ومحدش شافها بتشتغل.
    if not os.path.exists(SRC):
        return {}, 0
    d = json.load(open(SRC, encoding="utf-8"))
    def collect(node, out):
        if isinstance(node, list):
            for x in node: collect(x, out)
        elif isinstance(node, dict):
            if "name_ar" in node or "name" in node: out.append(node)
            else:
                for v in node.values(): collect(v, out)
    rows = []
    collect(d, rows)
    keys = {}
    for r in rows:
        if isinstance(r, dict):
            for k in r: keys[k] = keys.get(k, 0) + 1
    return keys, len(rows)

def shipped_keys():
    rows = {}
    for f in glob.glob(os.path.join(OUT, "data", "p", "*.json")):
        rows.update(json.load(open(f, encoding="utf-8")))
    if not rows: return {}, 0
    keys = {}
    for r in rows.values():
        # **_build.json بيحط `products: 48700` (رقم) جنب الصفوف** — فـ`for k in r` بيقع على int
        # وبيوقف البوابة. الصف اللي مش dict بيتخطى، والعدّاد بيفضل صح.
        if not isinstance(r, dict): continue
        for k in r: keys[k] = keys.get(k, 0) + 1
    return keys, len(rows)

def main():
    strict = "--strict" in sys.argv
    b = load_bundle()
    warnings = []
    if not b:
        print("!! مفيش باندل في", os.path.join(OUT, BUNDLE)); return 1

    ck, cn = catalogue_keys()
    sk, sn = shipped_keys()
    print(f"الكتالوج: {cn} صف · المرفوع: {sn} صف\n")
    print(f"{'الحقل':<18}{'في الكتالوج':>12}{'في المرفوع':>12}{'في الكود':>10}  الحكم")
    for k in sorted(ck):
        in_ship = k in sk
        used = bool(re.search(r"\b" + re.escape(k) + r"\b", b))
        if in_ship and used:   verdict = "✅ متوصل"
        elif in_ship and not used: verdict = "⚠️ بيوصل ومش مستخدم"
        elif not in_ship and used: verdict = "⚠️ مستخدم ومش بيوصل"
        else:                  verdict = "🔴 متبني ومش متوصل"
        print(f"{k:<18}{ck[k]:>12}{sk.get(k,0):>12}{'نعم' if used else 'لأ':>10}  {verdict}")
        if verdict.startswith(("⚠️", "🔴")):
            warnings.append(f"حقل {k}: {verdict}")

    # ملفات البيانات: كل ملف بيتبني — مين بيطلبه؟
    print("\nملفات البيانات:")
    for f in sorted(glob.glob(os.path.join(OUT, "data", "*"))):
        name = os.path.basename(f)
        if os.path.isdir(f):
            ref = f"/data/{name}/" in b
        else:
            ref = name in b
        if not ref:
            print(f"  🔴 {name:<22} مبني ومحدش بيطلبه")
            warnings.append(f"ملف {name}: مبني ومحدش بيطلبه")

    # الملفات اللي الباندل بيطلبها — موجودة؟
    print("\nطلبات الباندل:")
    for m in sorted(set(re.findall(r"/data/([a-zA-Z0-9_\-]+\.json)", b))):
        ok = os.path.exists(os.path.join(OUT, "data", m))
        if not ok:
            print(f"  ⚠️ {m:<22} مذكور في الكود ومش موجود (اتأكد إنه مش بيتطلب فعلًا)")
            warnings.append(f"طلب {m}: 404")

    # مسار المساعد: كل /data بيطلبها، موجودة؟
    chain = load_chain()
    if not chain:
        print("\n!! مسار المساعد مش موجود في", SRC_DIR)
    else:
        print("\nمسار المساعد (%d ملف):" % len(chain))
        want = {}
        for name, src in chain:
            for m in re.findall(r"/data/([a-zA-Z0-9_\-]+(?:\.json)?)", src):
                want.setdefault(m, set()).add(name)
        for m in sorted(want):
            base = m if m.endswith(".json") else m + ".json"
            ok = os.path.exists(os.path.join(OUT, "data", base)) or os.path.isdir(os.path.join(OUT, "data", m))
            if not ok:
                print(f"  ⚠️ {m:<22} بيطلبه {','.join(sorted(want[m]))} ومش موجود")
                warnings.append(f"مسار المساعد يطلب {m}: مش موجود")

    print()
    if warnings:
        print(f"**{len(warnings)} تحذير:**")
        for w in warnings: print("  -", w)
        return 1 if strict else 0
    print("كل حاجة متوصلة ✅")
    return 0

if __name__ == "__main__":
    sys.exit(main())
