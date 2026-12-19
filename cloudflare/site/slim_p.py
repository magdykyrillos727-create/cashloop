#!/usr/bin/env python3
"""Turn the built p/ shards into search records and move the rest to detail/.

A search result reads fourteen fields; everything else (sku, the source breadcrumb, the barcode, the three-way
size fields, the unit price) is only needed once a product page opens. Splitting them takes p from about 680 to
303 bytes a row: 33.3 MB down to 14.75 MB on 48,663 rows. Run after build.py and before assemble.sh.
"""
import json, os, sys

# form and strength are search data: the bundle filters on qf.form, keeps only the rows of the form asked for,
# scores a strength match +4 and reports a strength difference. They stay on every search shard.
# The fields a search or a card reads, counted in the bundle, the core and every page file: id 44, name_ar 63,
# name_en 16, category 2, price_cents 25, price 40 (the page), in_stock 10, image_url 2, unit 12, form 28,
# strength 23, merchant_id 8, brand_ar 1. no_brand, code_type and sold_by_weight have no reader anywhere - not a
# dot, not a bracket - so they stop travelling with every search shard.
KEEP = {'id','merchant_id','name_ar','name_en','category','price_cents','price','in_stock','image_url','unit',
        'brand_ar','form','strength','variants'}

# The fields a product page draws and the search does not rank on. They go in their own thin file, one per
# bucket, fetched when a product page opens.
# form and strength are NOT here: the bundle filters and scores on both (qf.form, qf.strength - a form ask keeps
# only the rows of that form and a strength match adds 4), and it reads nothing outside p/. Moving them out cost
# 18 of 300 on top-1 before anyone noticed. A field is only page data when nothing in the search reads it.
# The order here IS the contract with the page: index.html reads a[0] as form, a[1] as manufacturer, a[2] as
# strength, a[3] as active_ingredient, a[4] as pack_count and a[5] as subcategory. Four fields in this list
# against six readers shifted every value by two, and the live page showed the active ingredient as the maker
# and the section as the ingredient. Six, in this order, is the only list that matches.
PAGE = ['form','manufacturer','strength','active_ingredient','pack_count','subcategory','strength_alt']

# The fields the ranking reads and nothing else: what a candidate needs to be scored and shown in a list. A search
# that loads every product shard to rank pays for the images, the unit and the merchant of 48,700 rows it will not
# return. /data/r/ is the same rows with only these six fields - about a quarter of the bytes - and the full row is
# fetched for the page of results, not for the ranking.
# Only the two fields the ranking actually reads, as one string per row: «name_ar\u001f in_stock». Six fields came
# to 1.92 MB on the wire for a wide question; two come to 0.85. The id is the key, so it is not repeated inside.
RANK_SEP = '\u0001'
RANK = ['name_ar', 'in_stock']

# Fields nothing reads: internal provenance and parser bookkeeping. They stay in the source catalogue and stop
# being uploaded - 12.7 MB of the deploy carried no reader at all.
INTERNAL = {'category_theirs','price_source','category_101','unit_form','unit_size','total_unit','ppu_unit',
            'unit_count','subcategory_source','photo_generated','manufacturer_dataset','barcode_source',
            'strength_source','match_key','price_egp','source_url','product_type','dish','meal','type','emoji',
            'price_on_request','updated_at','brand_index','unit_kind','price_per_unit',
            # The last eight, and none of them has a reader: the storefront draws the product page from p/ and df/,
            # and the merchant and admin panels read D1. `rx` stays in the database for the panels; it is not a
            # badge on the customer's page. detail/ is now empty and stops being written.
            'sku','total','rx','barcode','brand','size','colour'}
# `variants` is NOT internal. It is in KEEP above because the shard itself is what answers /api/p/<merchant>/<id>
# (static-api.js:2923) and the product page draws its size chips from that answer (index.html:695). It was listed
# as a field with no reader, so every meal was published with one size and one price - «بيتزا تشيكن رانش» وسط ١٦٠
# and its كبير ١٩٠ were both in D1 and neither reached the page.
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), 'out')

def main():
    pdir = os.path.join(OUT, 'data', 'p')
    ddir = os.path.join(OUT, 'data', 'detail')
    fdir = os.path.join(OUT, 'data', 'df')
    rdir = os.path.join(OUT, 'data', 'r')
    os.makedirs(ddir, exist_ok=True)
    os.makedirs(rdir, exist_ok=True)
    rank_before = rank_after = 0
    os.makedirs(fdir, exist_ok=True)
    raw_before = raw_after = 0
    raw_before_delta = 0
    for name in sorted(os.listdir(pdir)):
        if not name.endswith('.json') or name.startswith('_'): continue
        path = os.path.join(pdir, name)
        rows = json.load(open(path))
        slim, detail = {}, {}
        for pid, row in rows.items():
            s = {k: v for k, v in row.items() if k in KEEP and v not in ('', None)}
            slim[pid] = s
            extra = {k: v for k, v in row.items() if k not in KEEP and k not in PAGE and k not in INTERNAL and v not in ('', None)}
            if extra: detail[pid] = extra
        _before = os.path.getsize(path)
        raw_before += _before
        raw_before_delta = _before
        body = json.dumps(slim, ensure_ascii=False, separators=(',', ':')).encode()
        open(path, 'wb').write(body); raw_after += len(body)
        open(os.path.join(ddir, name), 'wb').write(
            json.dumps(detail, ensure_ascii=False, separators=(',', ':')).encode())
        page = {pid: [row.get(k) or '' for k in PAGE] for pid, row in rows.items()
                if any(row.get(k) for k in PAGE)}
        open(os.path.join(fdir, name), 'wb').write(
            json.dumps(page, ensure_ascii=False, separators=(',', ':')).encode())
        rank = {pid: RANK_SEP.join('' if row.get(k) is None else str(row.get(k)) for k in RANK)
                for pid, row in rows.items()}
        open(os.path.join(rdir, name), 'wb').write(
            json.dumps(rank, ensure_ascii=False, separators=(',', ':')).encode())
        rank_before += raw_before_delta
        rank_after += os.path.getsize(os.path.join(rdir, name))
    print(f"slim p: {raw_before} -> {raw_after} bytes ({raw_after / max(1, raw_before):.0%}), detail in {ddir}")
    print(f"rank projection: {rank_after} bytes in {rdir} ({rank_after / max(1, raw_before):.0%} of the full rows)")

if __name__ == '__main__':
    main()
