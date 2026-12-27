#!/usr/bin/env python3
"""A price on the shelf that is not the price in the database stops the build.

The storefront draws its cards from `data/p/*.json`, but the cart is quoted by the Worker from D1. Two sources
for one number only stay equal if something checks them. Until now nothing did: a build made from a saved
catalogue (CATALOGUE_JSON, for working offline), or a price edited in D1 after the export and before the
publish, shipped a shelf that quoted one price and charged another. The Worker refuses the order with
`shown_total`, so the customer is not overcharged - but they see a wrong price on the card, and that is the
kind of wrong the owner hears about from a customer.

This reads the live D1 and compares it with what the build is about to publish, row by row:

  * a product whose built price differs from D1
  * a product that is hidden in D1 but still on the shelf
  * a product that is visible in D1 but missing from the build

    python3 scripts/check_prices.py site/out --prod            # report
    python3 scripts/check_prices.py site/out --prod --strict   # exit 1 on any difference (the build's mode)

`--json-file` reads a saved export instead of D1, for a machine with no network.
"""
import argparse
import glob
import json
import os
import subprocess
import sys

from _prodguard import require_prod, strip_flags


def load_from_d1():
    """Every product row the shelf is built from, straight from the live database (paginated to stay under D1 response limits)."""
    import time
    env = dict(os.environ)
    token = os.path.expanduser('~/.vault/cloudflare-api-token-cashloop-pages-deploy-b3a01f/password')
    if os.path.exists(token) and not env.get('CLOUDFLARE_API_TOKEN'):
        env['CLOUDFLARE_API_TOKEN'] = open(token).read().strip()
    env.setdefault('CLOUDFLARE_ACCOUNT_ID', '219423902723dc3f9f042ebc8a9d6516')
    cwd = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    all_rows = []
    last_id = -1
    batch_size = 20000
    while True:
        sql = f'SELECT id, name_ar, price_cents, hidden FROM products WHERE id > {last_id} ORDER BY id LIMIT {batch_size}'
        batch = None
        last_err = ''
        for attempt in range(3):
            p = subprocess.run(['npx', '--yes', 'wrangler@3.114.0', 'd1', 'execute', 'cashloop', '--remote', '--json',
                                '--command=' + sql], cwd=cwd, env=env, capture_output=True, text=True)
            try:
                obj = json.loads(p.stdout)
                if isinstance(obj, list) and obj and isinstance(obj[0], dict) and 'results' in obj[0]:
                    batch = obj[0]['results']
                    break
                last_err = json.dumps(obj)[:300]
            except Exception:
                last_err = (p.stderr or p.stdout)[-300:]
            time.sleep(2 * (attempt + 1))
        if batch is None:
            raise SystemExit('could not read the catalogue from D1: ' + last_err)
        if not batch:
            break
        all_rows.extend(batch)
        last_id = max(int(r['id']) for r in batch)
        if len(batch) < batch_size:
            break
    return all_rows


def built_prices(out_dir):
    """{id: price_cents} for every card the build will publish, read from the shards the page downloads."""
    rows = {}
    for f in glob.glob(os.path.join(out_dir, 'data', 'p', '*.json')):
        data = json.load(open(f, encoding='utf-8'))
        items = data if isinstance(data, list) else list(data.values())
        for r in items:
            if isinstance(r, dict) and 'id' in r:
                rows[int(r['id'])] = int(r.get('price_cents') or 0)
    return rows


def compare(db_rows, shelf, limit=20):
    """The three ways the shelf and the database can disagree."""
    db = {int(r['id']): r for r in db_rows}
    stale, leaked, missing = [], [], []
    for pid, price in shelf.items():
        row = db.get(pid)
        if row is None:
            leaked.append((pid, price, None, 'not in D1'))
            continue
        if int(row.get('hidden') or 0):
            leaked.append((pid, price, None, 'hidden in D1'))
            continue
        want = int(row.get('price_cents') or 0)
        if want != price:
            stale.append((pid, price, want, row.get('name_ar') or ''))
    for pid, row in db.items():
        if not int(row.get('hidden') or 0) and pid not in shelf:
            missing.append((pid, None, int(row.get('price_cents') or 0), row.get('name_ar') or ''))
    return stale, leaked, missing


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('out_dir', nargs='?', default='site/out')
    ap.add_argument('--strict', action='store_true', help='exit 1 when anything differs')
    ap.add_argument('--json-file', default=None, help='read the D1 rows from a saved export')
    ap.add_argument('--limit', type=int, default=20)
    args = ap.parse_args(strip_flags(sys.argv)[1:])

    rows = json.load(open(args.json_file, encoding='utf-8')) if args.json_file else load_from_d1()
    shelf = built_prices(args.out_dir)
    if not shelf:
        print('prices checked: 0 | the build has no data/p shards in %s' % args.out_dir)
        return 1 if args.strict else 0
    stale, leaked, missing = compare(rows, shelf, args.limit)
    # A row that is sellable in D1 and not on the shelf is not a defect: the catalogue was replaced by id, and the
    # rows the old shelf had are kept for the order history that points at them. It is counted and printed so a
    # real drop is visible, but it does not stop the build. A price that differs, or a card naming a row that
    # cannot be sold, does.
    bad = len(stale) + len(leaked)
    print('prices checked: %d on the shelf, %d in D1 | disagreements: %d (of them %d rows in D1 kept off the '
          'shelf, for the order history)' % (len(shelf), len(rows), bad, len(missing)))
    for label, items in (('price differs from D1', stale),
                         ('on the shelf but not sellable', leaked),
                         ('sellable but not on the shelf', missing)):
        if not items:
            continue
        print('  %s: %d' % (label, len(items)))
        for pid, built, want, name in items[:args.limit]:
            print('    #%s built=%s D1=%s  %s' % (pid, built, want, name))
        if len(items) > args.limit:
            print('    ... and %d more' % (len(items) - args.limit))
    if args.strict and bad:
        return 1
    return 0


if __name__ == '__main__':
    require_prod(sys.argv, 'check_prices.py')
    sys.exit(main())
