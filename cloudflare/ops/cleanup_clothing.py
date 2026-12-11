#!/usr/bin/env python3
"""Take the clothing section's duplicates off the shelf, without losing a product, a price or a photo.

    python3 ops/cleanup_clothing.py --dry-run        # plan from the built catalogue, print counts, no writes
    python3 ops/cleanup_clothing.py --apply          # read D1, check the plan against it, write, count again

The owner's four decisions (23:22, 2026-12-10):
  1. the demo rows go (تيشرت قطن 250, بنطلون جينز 450, جاكيت شتوي 900 - ids 16, 17, 19)
  2. the colour matrix is cleaned: each colour in its own product, and the colours that exist only inside a
     matrix become products of their own, so nothing is lost
  3. a (Pack of 2) row that repeats a size at the same price is a label, not a second product
  4. products that are the same record twice become one

Nothing is deleted except a pack row whose stock moves to the row that stays. Everything else is `hidden=1`,
which the catalogue export, the shelf, the search, the cart and the order path already skip, and which can be
put back with one UPDATE. Any product this script is not sure about is left alone and printed for the owner.

Before it writes anything it counts products, variants, photos and stock; after it writes it counts again and
refuses to call the run a success unless the numbers add up.
"""
import argparse
import collections
import glob
import json
import os
import re
import subprocess
import sys

MERCHANT = 4                       # محل الأناقة, the store under review
DEMO_IDS = {16, 17, 19}            # the three rows that open the section with a basket icon
DEMO_IMAGE = '/img/fb-hyper.svg'   # the placeholder art those rows were created with
PACK_RE = re.compile(r'\(?\s*pack\s*(?:of)?\s*(\d+)\s*\)?', re.I)
BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

PRODUCT_COLS = ['id', 'merchant_id', 'sku', 'name_ar', 'name_en', 'category', 'subcategory', 'unit',
                'price_cents', 'image_url', 'emoji', 'in_stock', 'rx', 'price_on_request', 'hidden']
VARIANT_COLS = ['id', 'product_id', 'kind', 'size', 'colour', 'colour_ar', 'unit_label', 'price', 'price_cents',
                'stock']


# ---------------------------------------------------------------- reading

def d1(sql):
    r = subprocess.run(['npx', '--yes', 'wrangler@3.114.0', 'd1', 'execute', 'cashloop', '--remote', '--json',
                        '--command', sql], capture_output=True, text=True, cwd=BASE)
    if r.returncode != 0:
        sys.exit('d1 query failed: ' + (r.stderr or r.stdout)[-500:])
    try:
        return json.loads(r.stdout)[0]['results']
    except Exception:
        sys.exit('d1 answered something that is not a result: ' + (r.stdout or r.stderr)[-500:])


def load_d1():
    prods = {p['id']: p for p in d1('SELECT %s FROM products WHERE merchant_id=%d ORDER BY id'
                                    % (', '.join(PRODUCT_COLS), MERCHANT))}
    # the table needs its alias: the columns are selected as v.<name>, and without it SQLite reads
    # "v.kind" as a missing column instead of a qualified one.
    vs = d1('SELECT %s FROM product_variants v ORDER BY v.product_id, v.id' % ', '.join('v.' + c for c in VARIANT_COLS)
            .replace('v.id', 'id').replace('v.product_id', 'product_id'))
    for v in vs:
        if v.get('price') is None:
            v['price'] = v.get('price_cents') or 0
        if not v.get('unit_label'):
            v['unit_label'] = v.get('size') or ''
        if not v.get('colour'):
            v['colour'] = v.get('colour_ar') or ''
        v['stock'] = v.get('stock') or 0
    by = collections.defaultdict(list)
    for v in vs:
        by[v['product_id']].append(v)
    for p in prods.values():
        p['variants'] = by.get(p['id'], [])
    return prods


def built_max_id():
    """The highest product id anywhere in the built catalogue, so a new row never lands on an id another
    store already uses. The clothes store's own ids stop far below the restaurants' and the hypermarket's."""
    hi = 0
    for f in glob.glob(os.path.join(BASE, 'site/out/data/m/*/*.json')):
        for p in json.load(open(f, encoding='utf-8')):
            if int(p['id']) > hi:
                hi = int(p['id'])
    return hi


def load_built():
    """The built catalogue is what the phone draws, so the dry run plans against exactly that."""
    prods = {}
    for f in glob.glob(os.path.join(BASE, 'site/out/data/m/%d/*.json' % MERCHANT)):
        for p in json.load(open(f, encoding='utf-8')):
            prods[p['id']] = p
    return prods


# ---------------------------------------------------------------- labels

def size_base(label):
    """The size a pack label repeats: 'M (Pack of 2)' -> 'M'."""
    return PACK_RE.sub('', str(label or '')).strip()


def pack_count(label):
    m = PACK_RE.search(str(label or ''))
    return int(m.group(1)) if m else 0


def colours_of(vs):
    out = []
    for v in vs:
        c = str(v.get('colour') or '').strip()
        if c and c not in out:
            out.append(c)
    return out


def name_colour(name, cols):
    """The colour a product's own name names, longest match first ('بني فاتح' beats 'بني')."""
    n = str(name or '')
    best = ''
    for c in cols:
        if c and c != '—' and c in n and len(c) > len(best):
            best = c
    return best


def rename_for(name, old, new):
    """The same name with the colour swapped, so the new row reads like the row it came from."""
    n = str(name or '')
    if old and old in n:
        return re.sub(re.escape(old), new, n, count=1)
    return n + ' - ' + new


# ---------------------------------------------------------------- the plan

ID_FLOOR = 0


def build_plan(prods):
    """Plan against the section as it will be after the split, not as it is now: a colour that gets its own
    row is a product like any other, and two rows can only be called copies once each holds one colour."""
    plan = {'hide_demo': [], 'split': [], 'pack_drop': [], 'dup_hide': [], 'unsure': []}
    live = {pid: p for pid, p in prods.items() if not p.get('hidden')}

    # 1. the demo rows
    for pid, p in sorted(live.items()):
        if pid in DEMO_IDS or str(p.get('image_url') or '') == DEMO_IMAGE:
            plan['hide_demo'].append(pid)

    # 2. the colour matrix: one product per colour, and a colour that exists only inside a matrix gets its
    #    own row so it stays on sale. The variants are moved, never copied, so stock and price do not change.
    # a new row's id has to be free in the whole products table, not just in this store: the clothes ids
    # stop in the 11 000s and the restaurants and the hypermarket already own 11 700 upwards.
    next_id = max(max(prods), ID_FLOOR) + 1
    virtual = []
    for pid, p in sorted(live.items()):
        if pid in plan['hide_demo']:
            continue
        vs = p.get('variants') or []
        cols = colours_of(vs)
        own = name_colour(p.get('name_ar') or p.get('name') or '', cols) if len(cols) > 1 else ''
        if len(cols) > 1 and not own:
            plan['unsure'].append((pid, 'أكتر من لون والاسم مش بيسمّي لون', '/'.join(cols)))
            virtual.append((pid, p, vs))
            continue
        if not own:
            virtual.append((pid, p, vs))
            continue
        virtual.append((pid, p, [v for v in vs if str(v.get('colour') or '').strip() == own]))
        for c in cols:
            if c == own:
                continue
            moved = [v for v in vs if str(v.get('colour') or '').strip() == c]
            if not moved:
                continue
            rec = dict(p)
            rec['name_ar'] = rename_for(p.get('name_ar') or p.get('name') or '', own, c)
            rec['name_en'] = rename_for(p.get('name_en') or '', own, c) if p.get('name_en') else ''
            plan['split'].append({
                'from': pid, 'colour': c, 'new_id': next_id,
                'name_ar': rec['name_ar'], 'name_en': rec['name_en'],
                'sku': (p.get('sku') or ('CL-%04d' % pid)) + '-%d' % next_id,
                'image_url': p.get('image_url') or '', 'price_cents': p.get('price_cents') or 0,
                'category': p.get('category'), 'subcategory': p.get('subcategory'),
                'unit': p.get('unit'), 'emoji': p.get('emoji'),
                'in_stock': p.get('in_stock', 1), 'rx': p.get('rx', 0),
                'price_on_request': p.get('price_on_request', 0),
                'variants': [v['id'] for v in moved],
            })
            virtual.append((next_id, rec, moved))
            next_id += 1

    # 3. a (Pack of N) row that repeats a size at the same price is a label, not a second product. The stock
    #    moves to the row that stays, so the shop does not lose a single piece.
    for pid, rec, vs in virtual:
        plain = {}
        for v in vs:
            lab = str(v.get('unit_label') or v.get('size') or '')
            if pack_count(lab):
                continue
            plain[(str(v.get('colour') or '').strip(), size_base(lab), v.get('price') or 0)] = v
        for v in vs:
            lab = str(v.get('unit_label') or v.get('size') or '')
            if not pack_count(lab):
                continue
            key = (str(v.get('colour') or '').strip(), size_base(lab), v.get('price') or 0)
            keep = plain.get(key)
            if keep:
                plan['pack_drop'].append({'product': pid, 'drop': v['id'], 'keep': keep['id'], 'label': lab,
                                          'stock': v.get('stock') or 0, 'colour': key[0]})
            else:
                plan['unsure'].append((pid, 'صف باكدج مالوش صف تاني بنفس السعر',
                                       '%s · %s' % (lab, v.get('price'))))

    # 4. two rows that are the same record: same name, category, price, photo and the same units at the same
    #    prices. Anything less than that is not a copy and is left for the owner.
    def sig(rec, vs):
        return (rec.get('name_ar') or '', rec.get('category') or '', rec.get('subcategory') or '',
                rec.get('price_cents') or 0, rec.get('image_url') or '',
                tuple(sorted((str(v.get('colour') or ''), size_base(v.get('unit_label') or v.get('size') or ''),
                              v.get('price') or 0, v.get('stock') or 0) for v in vs)))

    groups = collections.OrderedDict()
    for pid, rec, vs in sorted(virtual):
        groups.setdefault(sig(rec, vs), []).append((pid, rec))
    for sg, members in groups.items():
        if len(members) < 2:
            continue
        keep = members[0][0]
        for other, rec in members[1:]:
            plan['dup_hide'].append({'keep': keep, 'hide': other, 'name': sg[0]})

    # 5. the same name twice without being the same record: the owner decides, the run does not.
    byname = collections.defaultdict(list)
    for pid, rec, vs in virtual:
        byname[rec.get('name_ar') or ''].append((pid, rec, vs))
    merged = {d['hide'] for d in plan['dup_hide']}
    for nm, members in byname.items():
        if len(members) < 2:
            continue
        left = [m for m in members if m[0] not in merged]
        if len(left) < 2:
            continue
        for pid, rec, vs in left[1:]:
            plan['unsure'].append((pid, 'نفس الاسم ومش نفس السجل — عايز قرار', nm[:40]))
    return plan


# ---------------------------------------------------------------- counts

def counts(prods):
    live = [p for p in prods.values() if not p.get('hidden')]
    vs = [v for p in live for v in (p.get('variants') or [])]
    return {
        'products': len(live),
        'variants': len(vs),
        'stock': sum(v.get('stock') or 0 for v in vs),
        'photos': len({p.get('image_url') for p in live if p.get('image_url')}),
        'price_sum': sum(p.get('price_cents') or 0 for p in live),
    }


def print_plan(prods, plan):
    before = counts(prods)
    hide = len(plan['hide_demo']) + len(plan['dup_hide'])
    after = {
        'products': before['products'] - hide + len(plan['split']),
        'variants': before['variants'] - len(plan['pack_drop']),
        'stock': before['stock'],
        'photos': before['photos'],
        'price_sum': before['price_sum'],
    }
    print('merchant %d' % MERCHANT)
    print('  demo rows to hide          %d  %s' % (len(plan['hide_demo']), plan['hide_demo'][:8]))
    print('  copies to hide             %d' % len(plan['dup_hide']))
    for d in plan['dup_hide'][:10]:
        print('      %s keeps, %s hidden  %s' % (d['keep'], d['hide'], d['name'][:40]))
    print('  colours to split out       %d products, %d new products'
          % (len({s['from'] for s in plan['split']}), len(plan['split'])))
    print('  pack rows to fold          %d rows on %d products'
          % (len(plan['pack_drop']), len({x['product'] for x in plan['pack_drop']})))
    for x in plan['pack_drop'][:8]:
        print('      %s %s -> stock moves to variant %s' % (x['product'], x['label'], x['keep']))
    if plan['unsure']:
        print('  left alone, needs the owner (%d)' % len(plan['unsure']))
        for pid, why, detail in plan['unsure'][:10]:
            print('      %s  %s  %s' % (pid, why, detail))
    print('  products  %d -> %d' % (before['products'], after['products']))
    print('  variants  %d -> %d' % (before['variants'], after['variants']))
    print('  stock     %d -> %d' % (before['stock'], after['stock']))
    print('  photos    %d distinct' % before['photos'])
    return before, after


# ---------------------------------------------------------------- writing

def sql_for(plan, prods):
    out = []
    q = lambda s: "'" + str(s).replace("'", "''") + "'" if s is not None else 'NULL'
    for s in plan['split']:
        out.append(
            'INSERT INTO products (id, merchant_id, sku, name_ar, name_en, category, subcategory, unit, '
            'price_cents, image_url, emoji, in_stock, rx, price_on_request) VALUES (%d, %d, %s, %s, %s, %s, %s, %s, '
            '%d, %s, %s, %d, %d, %d);' % (
                s['new_id'], MERCHANT, q(s['sku']), q(s['name_ar']), q(s['name_en'] or None), q(s['category']),
                q(s['subcategory']), q(s['unit']), s['price_cents'], q(s['image_url']), q(s['emoji']),
                int(s['in_stock'] or 1), int(s['rx'] or 0), int(s['price_on_request'] or 0)))
        out.append('UPDATE product_variants SET product_id = %d WHERE id IN (%s);'
                   % (s['new_id'], ','.join(str(i) for i in s['variants'])))
    for x in plan['pack_drop']:
        if x['stock']:
            out.append('UPDATE product_variants SET stock = stock + %d WHERE id = %d;' % (x['stock'], x['keep']))
        out.append('DELETE FROM product_variants WHERE id = %d;' % x['drop'])
    hide = plan['hide_demo'] + [d['hide'] for d in plan['dup_hide']]
    if hide:
        out.append('UPDATE products SET hidden = 1 WHERE id IN (%s);' % ','.join(str(i) for i in hide))
    return out


def apply(plan, prods):
    stmts = sql_for(plan, prods)
    path = '/tmp/cleanup_clothing.sql'
    with open(path, 'w', encoding='utf-8') as fh:
        fh.write('-- cleanup_clothing.py %s\n' % __import__('datetime').datetime.now().isoformat(timespec='seconds'))
        fh.write('\n'.join(stmts) + '\n')
    print('  %d statements -> %s' % (len(stmts), path))
    r = subprocess.run(['npx', '--yes', 'wrangler@3.114.0', 'd1', 'execute', 'cashloop', '--remote',
                        '--file', path], capture_output=True, text=True, cwd=BASE)
    if r.returncode != 0:
        sys.exit('apply failed: ' + (r.stderr or r.stdout)[-800:])
    print(r.stdout.strip().splitlines()[-1] if r.stdout.strip() else 'applied')


def verify(before, plan, after_prods):
    after = counts(after_prods)
    want = {
        'products': before['products'] - len(plan['hide_demo']) - len(plan['dup_hide']) + len(plan['split']),
        'variants': before['variants'] - len(plan['pack_drop']),
        'stock': before['stock'],
    }
    ok = True
    for k, v in want.items():
        good = after[k] == v
        ok = ok and good
        print('  %-9s want %-7d got %-7d %s' % (k, v, after[k], 'ok' if good else 'MISMATCH'))
    # every photo the shop had is still on a visible product
    photos_before = {p.get('image_url') for p in prods_visible(plan)}
    photos_after = {p.get('image_url') for p in after_prods.values() if not p.get('hidden')}
    lost = {x for x in photos_before if x and x not in photos_after}
    print('  photos    %d before, %d after%s' % (len(photos_before), len(photos_after),
                                                 '' if not lost else '  MISSING: %s' % list(lost)[:5]))
    ok = ok and not lost
    # no visible product carries more than one colour any more
    multi = [pid for pid, p in after_prods.items() if not p.get('hidden') and len(colours_of(p.get('variants') or [])) > 1]
    print('  products with more than one colour: %d%s' % (len(multi), '' if not multi else '  ' + str(multi[:6])))
    ok = ok and not multi
    print('CLEANUP ' + ('OK' if ok else 'FAILED'))
    return ok


def prods_visible(plan):
    """The products that were visible before the run, for the photo comparison."""
    return [p for p in PRODS.values() if not p.get('hidden')]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dry-run', action='store_true')
    ap.add_argument('--apply', action='store_true')
    ap.add_argument('--check', action='store_true', help='read D1 and say what would still change, write nothing')
    a = ap.parse_args()
    global PRODS, ID_FLOOR
    PRODS = load_built() if a.dry_run else load_d1()
    ID_FLOOR = built_max_id() if a.dry_run else (d1('SELECT MAX(id) AS m FROM products')[0]['m'] or 0)
    plan = build_plan(PRODS)
    before, _ = print_plan(PRODS, plan)
    if a.check:
        left = sum(len(plan[k]) for k in ('hide_demo', 'split', 'pack_drop', 'dup_hide'))
        print('  check: %d rows would still change (nothing written)' % left)
        return
    if a.dry_run:
        with open('/tmp/cleanup_clothing_plan.json', 'w', encoding='utf-8') as fh:
            json.dump(plan, fh, ensure_ascii=False, indent=1)
        print('  plan -> /tmp/cleanup_clothing_plan.json (nothing written)')
        return
    apply(plan, PRODS)
    verify(before, plan, load_d1())


if __name__ == '__main__':
    main()
