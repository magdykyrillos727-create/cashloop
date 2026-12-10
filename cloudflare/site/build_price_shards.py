#!/usr/bin/env python3
"""Write the small price shards the invoice reads.

The search buckets in data/p/ are keyed by product id modulo 24, so one merchant's products are
scattered across 24 files of about 320 KB each. Opening a basket of two items used to pull one of
those whole files. These shards are per store and per 200 product ids: about 14 KB each.

    data/pp/<merchant_id>/<product_id // 200>.json
    {"<product_id>": {"p": price_piasters, "n": name, "u": unit, "r": 1 if price on request}}

Usage: build_price_shards.py catalogue.json /path/to/site
"""
import json, os, shutil, sys

SHARD = 200

def main(cat_path, site):
    cat = json.load(open(cat_path))
    # Product first, then its category, then the shop's rate - which the shard reader already knows. So a
    # rule at either of the first two levels is written onto the row, and a product with neither carries
    # nothing and falls back to the shop.
    rules = {}
    rpath = cat_path.replace('.json', '.rules.json')
    if os.path.exists(rpath):
        for r in json.load(open(rpath)):
            rules[(int(r['merchant_id']), r.get('category') or '')] = (r['kind'], r.get('value') or 0)
    out = os.path.join(site, 'data', 'pp')
    shutil.rmtree(out, ignore_errors=True)
    os.makedirs(out, exist_ok=True)
    files = total = 0
    for mid, m in cat.items():
        prods = None
        for v in m.values():
            if isinstance(v, list) and v and isinstance(v[0], dict) and 'price' in v[0]:
                prods = v
                break
        if not prods:
            continue
        shards = {}
        for p in prods:
            s = p['id'] // SHARD
            row = {"p": p['price'], "n": p['name_ar'] or p['name'], "u": p.get('unit') or ''}
            if p.get('price_on_request'):
                row["r"] = 1
            # The product's own cashback, when it has one: a rate in basis points (k) or an amount in
            # piasters (c). Absent means the line takes the shop's rate.
            cbk = p.get('cashback_kind') or None
            cbv = p.get('cashback_value') or 0
            if not cbk:
                r = rules.get((int(mid), p.get('category') or ''))
                if r:
                    cbk, cbv = r
            if cbk:
                row["k"] = cbk
                row["c"] = cbv
            # The unit the customer picked decides the line, so its price travels with the shard. Only
            # sellable units: a clothing size is picked on the page, not priced in the basket.
            vm = {str(v['id']): {"p": v.get('price') or 0, "l": v.get('unit_label') or ''}
                  for v in (p.get('variants') or [])
                  if v.get('kind') != 'size' and (v.get('price') or 0) > 0}
            if vm:
                row["v"] = vm
            shards.setdefault(s, {})[str(p['id'])] = row
        d = os.path.join(out, str(mid))
        os.makedirs(d, exist_ok=True)
        for s, mp in shards.items():
            f = os.path.join(d, f'{s}.json')
            with open(f, 'w') as fh:
                json.dump(mp, fh, ensure_ascii=False, separators=(',', ':'))
            files += 1
            total += os.path.getsize(f)
    print(f'{files} shards, {total} bytes')

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
