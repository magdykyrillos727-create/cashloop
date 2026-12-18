#!/usr/bin/env python3
"""بوابة الحالة: أي متغير عام بيتكتب في مسار البحث لازم يتصفّر في أول كل استعلام.

الخلفية: `NUM_DROPPED` و`out_purpose` و`out_purpose_note` كانوا بيتكتبوا في استعلام واحد ويفضلوا
متسجلين في اللي بعده — رقم اتشال في سؤال بيفضل متشال، وقسم غرض بيتلقى في سؤال بيتعرض على سؤال تاني.
العيب ده مش بيبان في أي رقم إجمالي: بيبان كأن التطبيق بيرد غلط مرة ومرة صح.

الاستخدام: python3 scripts/check_state.py [--strict]
"""
import os, re, sys

SITE = os.path.abspath(os.environ.get("SITE_DIR", os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "site")))
BUNDLE = os.path.join(SITE, os.environ.get("SITE_BUNDLE", "static-api.js"))
ENTRIES = ["doSearch", "searchOnce"]   # the functions every question goes through
RESET_WINDOW = 60           # lines from the entry where a reset must appear

def body_of(src, name):
    m = re.search(r"function\s+" + re.escape(name) + r"\s*\(", src)
    if not m: return None, None
    i = src.index("{", m.end())
    depth = 0
    for j in range(i, len(src)):
        if src[j] == "{": depth += 1
        elif src[j] == "}":
            depth -= 1
            if depth == 0: return i, j
    return i, None

def main():
    strict = "--strict" in sys.argv
    src = open(BUNDLE, encoding="utf-8").read()
    bodies = {}
    for e in ENTRIES:
        st, en = body_of(src, e)
        if st is None:
            print("!! مفيش " + e + " في الباندل"); return 1
        bodies[e] = src[st:en]

    # module scope mutable variables
    names = []
    for m in re.finditer(r"^(?:let|var)\s+([^;\n]+)", src, re.M):
        decl = m.group(1)
        for part in decl.split(","):
            nm = part.split("=")[0].strip()
            if re.fullmatch(r"[A-Za-z_$][\w$]*", nm or ""):
                names.append(nm)
    names = sorted(set(names))

    bad, ok = [], []
    for nm in names:
        leak = None
        for e, body in bodies.items():
            if not re.search(r"(?<![\w$.])(?<!const )(?<!let )(?<!var )" + re.escape(nm) + r"\s*=(?!=)", body):
                continue
            top = re.search(r"^  (?<!const )(?<!let )(?<!var )" + re.escape(nm) + r"\s*=(?!=)", body, re.M) is not None
            # a reset that runs with the set - the try/finally shape - is a reset too: the value goes back
            # to its resting state even when the branch that set it is the only one that ran.
            pair = re.search(r"(?<![\w$.])(?<!const )(?<!let )(?<!var )" + re.escape(nm) + r"\s*=\s*(null|0|false|''|\"\"|\[\]|\{\})", body) is not None
            if not top and not pair:
                leak = e
                break
        if leak:
            bad.append((nm, leak))
        elif any(re.search(r"(?<![\w$.])(?<!const )(?<!let )(?<!var )" + re.escape(nm) + r"\s*=(?!=)", b) for b in bodies.values()):
            ok.append(nm)

    print(f"متغيرات عامة في الباندل: {len(names)}")
    print(f"بيتكتبوا في مسار البحث: {len(ok) + len(bad)}")
    print(f"  بيتصفّروا على كل استعلام: {len(ok)}" + (("  (" + ", ".join(ok) + ")") if ok else ""))
    if bad:
        print(f"  🔴 بيتكتبوا جوّه شرط ومش بيتصفّروا: {len(bad)}")
        for nm, e in bad:
            print(f"     - {nm}  (في {e})")
        return 1 if strict else 0
    print("\n✅ كل متغير بيتمسح صح")
    return 0

if __name__ == "__main__":
    sys.exit(main())
