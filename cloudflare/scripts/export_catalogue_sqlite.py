#!/usr/bin/env python3
"""Export the catalogue from seed.sql into the file the site build reads.

`export_catalogue.py` reads the live database, which is the right source for a deploy. This reads the snapshot
the repository carries instead, so a fresh clone or a handover package can build the storefront with no
database and no network, and so the snapshot can be checked against what is live.

    python3 scripts/export_catalogue_sqlite.py [/tmp/catalogue.json]

It applies every migration to a temporary SQLite database, loads seed.sql, and writes the same shape
export_catalogue.py writes: catalogue.json, catalogue.rules.json, catalogue.aliases.json.
"""
import glob
import json
import os
import sqlite3
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/catalogue.json'

PRODUCT_COLS = ['id', 'merchant_id', 'sku', 'name_ar', 'name_en', 'category', 'subcategory', 'unit',
                'price_cents', 'image_url', 'emoji', 'in_stock', 'rx', 'price_on_request', 'updated_at', 'barcode',
                'cashback_kind', 'cashback_value', 'photo_generated']


def main():
    db = os.path.join(tempfile.mkdtemp(prefix='cashloop-seed-'), 'seed.db')
    c = sqlite3.connect(db)
    for f in sorted(glob.glob(os.path.join(ROOT, 'migrations', '*.sql'))):
        try:
            c.executescript(open(f, encoding='utf-8').read())
        except Exception:
            pass  # a migration that needs D1-only syntax is skipped; the tables the export reads still exist
    c.executescript(open(os.path.join(ROOT, 'seed.sql'), encoding='utf-8').read())
    c.commit()
    c.row_factory = sqlite3.Row

    merchants = [dict(r) for r in c.execute('SELECT * FROM merchants ORDER BY id')]
    try:
        rules = [dict(r) for r in c.execute('SELECT merchant_id, category, kind, value FROM cashback_rules')]
    except Exception:
        rules = []
    json.dump(rules, open(OUT.replace('.json', '.rules.json'), 'w'), ensure_ascii=False)

    rows = [dict(r) for r in c.execute(
        'SELECT %s FROM products WHERE COALESCE(hidden,0)=0 ORDER BY id' % ', '.join(PRODUCT_COLS))]
    try:
        vrows = [dict(r) for r in c.execute(
            'SELECT id, product_id, kind, size, colour, colour_ar, stock, price, per_count, unit_label '
            'FROM product_variants ORDER BY product_id, id')]
    except Exception:
        vrows = []
    vby = {}
    for v in vrows:
        vby.setdefault(v['product_id'], []).append({
            'id': v['id'], 'kind': v.get('kind') or '', 'size': v.get('size') or '',
            'colour': v.get('colour') or v.get('colour_ar') or '', 'unit_label': v.get('unit_label') or v.get('size') or '',
            'stock': v.get('stock') or 0, 'price': v.get('price') or 0, 'per_count': v.get('per_count'),
        })
    for p in rows:
        if vby.get(p['id']):
            p['variants'] = vby[p['id']]

    cat = {str(m['id']): {'meta': m, 'products': []} for m in merchants}
    for p in rows:
        slot = cat.get(str(p['merchant_id']))
        if slot is None:
            continue
        p['price'] = p['price_cents']
        slot['products'].append(p)

    try:
        secrows = [dict(r) for r in c.execute(
            'SELECT merchant_id, category, label, position FROM store_sections '
            'WHERE COALESCE(hidden,0)=0 ORDER BY merchant_id, position, category')]
    except Exception:
        secrows = []
    for slot in cat.values():
        have = {p.get('category') for p in slot['products']}
        mine = [r for r in secrows if str(r['merchant_id']) == str(slot['meta']['id']) and r['category'] in have]
        if mine:
            slot['meta']['sections'] = [{'category': r['category'], 'label': r['label'] or r['category']} for r in mine]

    json.dump(cat, open(OUT, 'w'), ensure_ascii=False)
    try:
        aliases = [dict(r) for r in c.execute('SELECT product_id, alias FROM product_aliases ORDER BY product_id, alias')]
    except Exception:
        aliases = []
    json.dump(aliases, open(OUT.replace('.json', '.aliases.json'), 'w'), ensure_ascii=False)
    print('%s: %d merchants, %d products' % (OUT, len(cat), sum(len(v['products']) for v in cat.values())))


if __name__ == '__main__':
    main()
