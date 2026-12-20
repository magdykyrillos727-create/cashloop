#!/usr/bin/env python3
"""يدمج ملف رفوف من Gemini (shelf-bN.json) في site/data/symptoms.json — بالـsid، ويستبدل القديم."""
import json, os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = sys.argv[1]
d = json.load(open(src))
rows = d.get('rows') or []
p = os.path.join(ROOT, 'site', 'data', 'symptoms.json')
sym = json.load(open(p))
by = {i['sid']: i for i in sym['items']}
n = 0
for r in rows:
    it = by.get(r.get('sid'))
    if not it: continue
    n += 1
    it['say'] = r.get('say') or None
    it['shelf'] = r.get('shelf') or None
    it['shelf_nav_only'] = bool(r.get('shelf_nav_only'))
    it['product_note'] = r.get('product_note') or None
    it['referral'] = True
sym['shelf_batches'] = sorted({str(x) for x in ((sym.get('shelf_batches') or []) + [d.get('batch') or os.path.basename(src)])})
sym['with_say'] = sum(1 for i in sym['items'] if i.get('say'))
json.dump(sym, open(p, 'w'), ensure_ascii=False)
print(f"{os.path.basename(src)}: merged {n} rows · with say {sym['with_say']} · batches {sym['shelf_batches']}")
