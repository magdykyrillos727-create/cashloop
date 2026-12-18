#!/usr/bin/env python3
"""Turn the built p/ shards into search records and move the rest to detail/.

A search result reads fourteen fields; everything else (sku, the source breadcrumb, the barcode, the three-way
size fields, the unit price) is only needed once a product page opens. Splitting them takes p from about 680 to
303 bytes a row: 33.3 MB down to 14.75 MB on 48,663 rows. Run after build.py and before assemble.sh.
"""
import json, os, sys

KEEP = {'id','merchant_id','name_ar','name_en','category','price_cents','price','in_stock','image_url','unit',
        'brand_ar','no_brand','code_type','sold_by_weight'}
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), 'out')

def main():
    pdir = os.path.join(OUT, 'data', 'p')
    ddir = os.path.join(OUT, 'data', 'detail')
    os.makedirs(ddir, exist_ok=True)
    raw_before = raw_after = 0
    for name in sorted(os.listdir(pdir)):
        if not name.endswith('.json'): continue
        path = os.path.join(pdir, name)
        rows = json.load(open(path))
        slim, detail = {}, {}
        for pid, row in rows.items():
            s = {k: v for k, v in row.items() if k in KEEP and v not in ('', None)}
            slim[pid] = s
            extra = {k: v for k, v in row.items() if k not in KEEP and v not in ('', None)}
            if extra: detail[pid] = extra
        raw_before += os.path.getsize(path)
        body = json.dumps(slim, ensure_ascii=False, separators=(',', ':')).encode()
        open(path, 'wb').write(body); raw_after += len(body)
        open(os.path.join(ddir, name), 'wb').write(
            json.dumps(detail, ensure_ascii=False, separators=(',', ':')).encode())
    print(f"slim p: {raw_before} -> {raw_after} bytes ({raw_after / max(1, raw_before):.0%}), detail in {ddir}")

if __name__ == '__main__':
    main()
