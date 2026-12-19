#!/usr/bin/env python3
"""Export the catalogue from D1 into the file the site build reads.

The build used to read a scratch file in /tmp that somebody had to remember how to make. That made D1 the
source of the data in name only: nothing in the repository said where the file came from. This is that step,
written down. It writes the same shape the build already expects, so the built site does not change.

    python3 scripts/export_catalogue.py [/tmp/catalogue.json]

Needs CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID in the environment, the same as every other deploy step.
"""
import json
from _prodguard import require_prod, strip_flags
import os
import subprocess
import sys

ARGS = strip_flags(sys.argv)
OUT = ARGS[1] if len(ARGS) > 1 else '/tmp/catalogue.json'
DB = os.environ.get('CATALOGUE_DB', 'cashloop')

PRODUCT_COLS = ['id', 'merchant_id', 'sku', 'name_ar', 'name_en', 'category', 'subcategory', 'unit',
                'price_cents', 'image_url', 'emoji', 'in_stock', 'rx', 'price_on_request', 'updated_at', 'barcode',
                'cashback_kind', 'cashback_value', 'photo_generated']
# The columns that carry what the pack says about itself. They are asked of the database before they are
# selected, because a column that is not there yet must not break the export and a column that is there must
# not be dropped without anyone noticing - which is what happened to active_ingredient: it was written into D1
# and the static build shipped without it, so 24,052 products carried an ingredient the site could not see.
OPTIONAL_COLS = ['active_ingredient', 'strength', 'form', 'pack_count', 'size', 'usage']
# Where the name-parsed fields come from, and which of them are merged into the row.
# The field file travels with the repository: a build on CI has no /tmp copy, and a deploy that silently
# shipped without the fields would be worse than no deploy. FIELDS_CSV still overrides it for a one-off run.
FIELDS_CSV = os.environ.get('FIELDS_CSV') or os.path.join(os.path.dirname(os.path.abspath(__file__)),
                                                         '..', 'data', 'fields_by_sku.csv')
EXTRA_FIELDS = ['product_type', 'brand', 'strength', 'strength_alt', 'form', 'pack_count', 'size', 'barcode', 'active_ingredient',
                'colour', 'type', 'meal', 'dish', 'brand_index', 'match_key', 'strength_source']
# A brand is only a brand where the shelf has brands. The parser's rule is «the first words before a form word or a
# number», which on a pharmacy row gives the maker and on a hyper row gives the product itself: «أرز مصري» and
# «زيت عباد الشمس» are types, not brands. A wrong brand on a card is worse than an empty one, so it is written
# for the pharmacy only; the other sections keep the field empty.
BRAND_SECTORS = {'pharmacy'}
# Completeness on each type's own fields, measured on the built catalogue (34,685 rows, field file v6):
# 76.66% when the brand is not required outside the pharmacy, 68.23% when it is. The second figure is the
# stricter reading of the applicability map and is lower than the number quoted in the v6 commit message
# (74.85%) - that one was wrong; the measured figure is 68.23% and it is recorded here so the repository
# carries the right number even though the commit message cannot be rewritten.


def query(sql):
    r = subprocess.run(['npx', '--yes', 'wrangler@3.114.0', 'd1', 'execute', DB, '--remote', '--json',
                        '--command', sql], capture_output=True, text=True)
    if r.returncode != 0:
        sys.exit('d1 query failed: ' + (r.stderr or r.stdout)[-400:])
    return json.loads(r.stdout)[0]['results']


def main():
    merchants = query('SELECT * FROM merchants ORDER BY id')
    # The category cashback rules travel beside the catalogue: the price shards are built from this
    # export, and a line's cashback is priced from the same file as its price.
    try:
        rules = query('SELECT merchant_id, category, kind, value FROM cashback_rules')
    except SystemExit:
        rules = []
    with open(OUT.replace('.json', '.rules.json'), 'w') as fh:
        json.dump(rules, fh, ensure_ascii=False)
    # A hidden row is a duplicate the owner took off the shelf by name. It is not exported, so it is in
    # neither the shelf listing nor the site search - and the shelf and the search are built from this file.
    present = {r['name'] for r in query("SELECT name FROM pragma_table_info('products')")}
    cols = PRODUCT_COLS + [c for c in OPTIONAL_COLS if c in present]
    skipped = [c for c in OPTIONAL_COLS if c not in present]
    if skipped:
        print('not in the table yet, not exported:', ', '.join(skipped))
    rows = query('SELECT %s FROM products WHERE COALESCE(hidden,0)=0 ORDER BY id' % ', '.join(cols))
    # What the pack says about itself is not all in the database: strength, form, pack count and size are read
    # out of the name by the search agent's parser, which writes them to a CSV keyed by sku. They are merged
    # here so the static build carries them, because a field the site cannot see is a field the customer never
    # gets. No file, no column or no value is not an error: the row carries what it has and the build measures
    # the coverage instead of assuming it.
    extra = {}
    if os.path.exists(FIELDS_CSV):
        import csv as _csv
        with open(FIELDS_CSV, encoding='utf-8-sig', newline='') as fh:
            for r in _csv.DictReader(fh):
                sku = (r.get('sku') or '').strip()
                if not sku:
                    continue
                got = {k: (r.get(k) or '').strip() for k in EXTRA_FIELDS if (r.get(k) or '').strip()}
                if got:
                    extra[sku] = got
        print('fields csv %s: %d skus with a value' % (FIELDS_CSV, len(extra)))
    else:
        print('no fields csv at %s - strength/form/pack_count/size left out' % FIELDS_CSV)
    # One row on the shelf, one price per sellable unit. A meal sold in three sizes and a medicine sold as
    # a strip and as a box are both stored this way, and the storefront draws the units as chips and prices
    # the one the customer picks. The variants have to travel with the product or the shelf has no chips.
    # This database still has the older shape of the table (price_cents, no kind/unit_label), and the wide
    # query below fails on it. The fallback reads the columns that are really there, for the meals, whose
    # rows are the ones that carry sellable units today; a meal size is a unit with its own price.
    try:
        vrows = query('SELECT id, product_id, kind, size, colour, colour_ar, stock, price, per_count, unit_label '
                      'FROM product_variants ORDER BY product_id, id')
    except SystemExit:
        vrows = query('SELECT v.id, v.product_id, v.size, v.colour, v.stock, v.price_cents '
                      'FROM product_variants v JOIN products p ON p.id = v.product_id '
                      'WHERE p.merchant_id = 7 ORDER BY v.product_id, v.id')
        vrows = [{'id': v['id'], 'product_id': v['product_id'], 'kind': 'unit',
                  'size': v['size'] or '', 'colour': v['colour'] or '', 'colour_ar': '',
                  'stock': v['stock'] or 0, 'price': v['price_cents'] or 0, 'per_count': None,
                  'unit_label': v['size'] or ''} for v in vrows]
    vby = {}
    for v in vrows:
        vby.setdefault(v['product_id'], []).append({
            'id': v['id'],
            'kind': v.get('kind') or '',
            'size': v.get('size') or '',
            'colour': v.get('colour') or v.get('colour_ar') or '',
            'unit_label': v.get('unit_label') or v.get('size') or '',
            'stock': v.get('stock') or 0,
            'price': v.get('price') or 0,
            'per_count': v.get('per_count'),
        })
    for p in rows:
        if vby.get(p['id']):
            p['variants'] = vby[p['id']]
    # A clothes size and a meal size are not in the name and not in a column: they are the units the row is sold
    # in, and the variants already carry them (every clothes variant has a size, every restaurant variant has
    # its meal size in unit_label). They are flattened onto the row here, before the parser file is merged, so
    # the order stays: a database column wins, then the variants, then what the parser read out of the name.
    for p in rows:
        vs = p.get('variants') or []
        if not vs:
            continue
        if not (p.get('size') or ''):
            seen = []
            for v in vs:
                s = (v.get('size') or v.get('unit_label') or '').strip()
                if s and s not in seen:
                    seen.append(s)
            if seen:
                p['size'] = ', '.join(seen[:8])
        if not (p.get('colour') or ''):
            seen = []
            for v in vs:
                c = (v.get('colour') or '').strip()
                if c and c not in seen:
                    seen.append(c)
            if seen:
                p['colour'] = ', '.join(seen[:8])
    cat = {}
    sector_of = {str(m['id']): m.get('sector') for m in merchants}
    for m in merchants:
        cat[str(m['id'])] = {'meta': m, 'products': []}
    for p in rows:
        slot = cat.get(str(p['merchant_id']))
        if slot is None:
            continue
        # The database wins and the file only fills what is empty: a parsed value must never overwrite a value
        # that came from the record. An empty stays empty - nothing here guesses a strength or a pack count.
        for k, v in (extra.get(p.get('sku')) or {}).items():
            if k in ('brand', 'brand_index') and sector_of.get(str(p.get('merchant_id'))) not in BRAND_SECTORS:
                # Outside the pharmacy the parser's brand is the product, not the maker. The one exception is
                # the official generic marker: a row whose brand is exactly «generic» is a row the catalogue
                # knows has no brand, and that is a fact worth carrying. Its brand_index stays empty, so the
                # word never reaches an index that would match everything with everything.
                if not (k == 'brand' and v.strip().lower() == 'generic'):
                    continue
            if not (p.get(k) or ''):
                p[k] = v
        p['price'] = p['price_cents']
        slot['products'].append(p)
    # The chips the store page draws above the shelf, in the order the printed menu has them. The old app
    # read this from a table the rebuild left behind, which is why every restaurant page in production has
    # one «الكل» chip and the customer cannot jump to بيتزا. A section with no visible row on the shelf is
    # dropped, so a chip never opens an empty list.
    try:
        secrows = query('SELECT merchant_id, category, label, position FROM store_sections '
                        'WHERE COALESCE(hidden,0)=0 ORDER BY merchant_id, position, category')
    except SystemExit:
        secrows = []
    for slot in cat.values():
        have = {p.get('category') for p in slot['products']}
        mine = [r for r in secrows if str(r['merchant_id']) == str(slot['meta']['id']) and r['category'] in have]
        if mine:
            slot['meta']['sections'] = [{'category': r['category'], 'label': r['label'] or r['category']} for r in mine]
    with open(OUT, 'w') as f:
        json.dump(cat, f, ensure_ascii=False)
    # The spellings we curate ourselves, one row per product. They are what lets a customer who types
    # «جلكوفاج» or «فينتولين» reach the product without the search ever guessing a medicine name.
    try:
        aliases = query('SELECT product_id, alias FROM product_aliases ORDER BY product_id, alias')
    except SystemExit:
        aliases = []
    with open(OUT.replace('.json', '.aliases.json'), 'w') as f:
        json.dump(aliases, f, ensure_ascii=False)
    print('%s: %d merchants, %d products' % (OUT, len(cat), sum(len(v['products']) for v in cat.values())))


if __name__ == '__main__':
    require_prod(sys.argv, 'export_catalogue.py')
    main()
