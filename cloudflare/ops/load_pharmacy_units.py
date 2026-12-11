#!/usr/bin/env python3
"""Load the pharmacy unit file - the chips under a drug - into D1.

A medicine is sold as a strip or as a box, each at its own price, and the shelf draws those as chips.
This script makes the database say exactly what the file says and nothing more: a unit row the file no
longer has is deleted (that is how a strip chip priced at the whole box stops being shown), a row it adds
is inserted, and a row that already matches is left alone so its id - the id a cart line points at - does
not move under a basket somebody is holding.

    python3 ops/load_pharmacy_units.py pharmacy_catalogue_units.csv --check
    python3 ops/load_pharmacy_units.py pharmacy_catalogue_units.csv --apply

--check reads D1 and prints the plan, and writes nothing. --apply writes it and then reads the database
back and compares it with the file row by row.

The file's own rules, which this script does not second-guess: the price on a row is the price of that one
unit, never multiplied or divided, and a drug the file does not list gets no chips rather than a guessed
price. Product-level price_cents is left untouched: with chips present the card and the cart price the
chosen chip, and the product price is only the fallback for a drug that has no chips at all.

Needs CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID in the environment, like every other deploy step.
"""
import csv
import json
import os
import subprocess
import sys
from decimal import Decimal

DB = os.environ.get('CATALOGUE_DB', 'cashloop')
MERCHANT = 3          # صيدلية الشفاء; checked below against the name, not trusted as a number
STOCK = 1             # the pharmacy's unit rows are all stock 1; the shelf only asks whether it is there


def d1(sql, want_rows=True):
    r = subprocess.run(['npx', '--yes', 'wrangler@3.114.0', 'd1', 'execute', DB, '--remote', '--json',
                        '--command', sql], capture_output=True, text=True)
    if r.returncode != 0:
        sys.exit('d1 failed: ' + (r.stderr or r.stdout)[-600:])
    out = json.loads(r.stdout)
    if isinstance(out, dict):
        out = [out]
    if not out[0].get('success'):
        sys.exit('d1 refused: ' + json.dumps(out[0])[:400])
    return out[0]['results'] if want_rows else []


def cents(s):
    return int((Decimal(s) * 100).to_integral_value())


def read_file(path):
    """{(sku, unit_ar): {'price': cents, 'per_count': int, 'unit_code': str}}"""
    want = {}
    with open(path, encoding='utf-8-sig') as fh:
        for r in csv.DictReader(fh):
            sku = (r.get('sku') or '').strip()
            unit_ar = (r.get('unit_ar') or '').strip()
            if not sku or not unit_ar:
                sys.exit(f'a row without sku or unit_ar: {r}')
            if not (r.get('price_egp') or '').strip():
                sys.exit(f'{sku} {unit_ar} has no price - the file is not usable')
            key = (sku, unit_ar)
            if key in want:
                sys.exit(f'{sku} {unit_ar} appears twice in the file')
            want[key] = {'price': cents(r['price_egp']),
                         'per_count': int(r['units_in_unit']) if (r.get('units_in_unit') or '').strip() else None,
                         'unit_code': (r.get('unit_code') or '').strip()}
    return want


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    if not args:
        sys.exit('usage: load_pharmacy_units.py <file.csv> [--check|--apply]')
    path = args[0]
    # Reading is the default. Writing needs the word --apply, so a run that was meant to look cannot load.
    mode = 'apply' if '--apply' in sys.argv else 'check'

    name = d1(f'SELECT id, name FROM merchants WHERE id = {MERCHANT}')[0]
    if 'صيدلية' not in (name['name'] or ''):
        sys.exit(f'merchant {MERCHANT} is {name["name"]!r}, not the pharmacy - stopping')

    want = read_file(path)

    prod = {}
    for p in d1(f'SELECT id, sku FROM products WHERE merchant_id = {MERCHANT} AND sku IS NOT NULL'):
        prod[p['sku']] = p['id']
    missing = sorted({s for s, _ in want} - set(prod))
    if missing:
        sys.exit(f'{len(missing)} sku in the file are not on the pharmacy shelf, e.g. {missing[:5]}')

    have = d1(f'SELECT v.id, p.sku, v.unit_label, v.price, v.kind FROM product_variants v '
              f'JOIN products p ON p.id = v.product_id WHERE p.merchant_id = {MERCHANT}')
    keep, drop = [], []
    for v in have:
        key = (v['sku'], (v['unit_label'] or '').strip())
        w = want.get(key)
        if w and w['price'] == v['price'] and (v['kind'] or '') == 'unit':
            keep.append(v['id'])
            w['have'] = True
        else:
            drop.append(v)

    add = [k for k, w in want.items() if not w.get('have')]
    print(f'file: {len(want)} unit rows over {len({s for s, _ in want})} drugs')
    print(f'D1  : {len(have)} unit rows')
    print(f'keep {len(keep)}, delete {len(drop)}, insert {len(add)}')

    gone = sorted({(v['sku'], v['unit_label'], v['price']) for v in drop})
    for sku, label, price in gone[:12]:
        print(f'  delete {sku} {label} {price / 100:.2f}')
    if len(gone) > 12:
        print(f'  ... and {len(gone) - 12} more')
    for sku, label in add[:12]:
        print(f'  insert {sku} {label} {want[(sku, label)]["price"] / 100:.2f}')
    if len(add) > 12:
        print(f'  ... and {len(add) - 12} more')

    # A drug whose only rows are deleted loses its chips entirely; say how many, because that is a shelf
    # change a person can see, not a tidy-up.
    left = {s for s, _ in want}
    lose_all = sorted({v['sku'] for v in drop} - left)
    print(f'drugs losing their chips entirely: {len(lose_all)}')

    if mode == 'check':
        print('check only, nothing written')
        return

    stmts = []
    if drop:
        ids = ','.join(str(v['id']) for v in drop)
        stmts.append(f'DELETE FROM product_variants WHERE id IN ({ids});')
    for i in range(0, len(add), 60):
        rows = []
        for sku, label in add[i:i + 60]:
            w = want[(sku, label)]
            pc = 'NULL' if w['per_count'] is None else str(w['per_count'])
            rows.append(f"({prod[sku]},'{label}',NULL,{w['price']},{STOCK},'unit','{label}',{pc},{w['price']})")
        stmts.append('INSERT INTO product_variants (product_id, size, colour, price_cents, stock, kind, '
                     'unit_label, per_count, price) VALUES ' + ','.join(rows) + ';')
    for s in stmts:
        d1(s, want_rows=False)
    print(f'wrote {len(stmts)} statements')

    # Read it back and compare with the file, row for row. The file is the answer; the database has to match.
    now = d1(f'SELECT p.sku, v.unit_label, v.price, v.per_count FROM product_variants v '
             f'JOIN products p ON p.id = v.product_id WHERE p.merchant_id = {MERCHANT}')
    got = {(r['sku'], (r['unit_label'] or '').strip()): (r['price'], r['per_count']) for r in now}
    bad = [(k, want[k]['price'], got.get(k)) for k in want if got.get(k, (None,))[0] != want[k]['price']]
    extra = [k for k in got if k not in want]
    print(f'read back: {len(now)} unit rows; mismatched {len(bad)}, extra {len(extra)}')
    if bad:
        print('MISMATCH', bad[:6])
        sys.exit(1)
    if extra:
        print('EXTRA', extra[:6])
        sys.exit(1)
    print('OK: the database matches the file')


if __name__ == '__main__':
    main()
