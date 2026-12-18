#!/usr/bin/env python3
"""Three files that turn seven boot requests, six index requests and twenty-four row requests into three.

A first search asks for one file per merchant for the same letter, one file per boot list, and every product
shard. On Cloudflare's free plan a Worker may make 50 subrequests in one request, and the assistant's first search
came to 51 - one over - which is why this exists.

    /data/r.json          the ranking projection of every product, one file instead of 24
    /data/boot.json       the seven lists the page loads at boot, one file instead of 7
    /data/idx/<hex>.json  the letter index merged across merchants, one file instead of 6

The files they are made from stay where they are: nothing here removes a path the bundle may still ask for.

    python3 scripts/merge_boot.py site/out
"""
import glob
import json
import os
import sys

BOOT = ['synonyms', 'intent', 'head', 'head_cat', 'purpose', 'stopwords', 'aliases2']
SEP = '\u0001'


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out')
    data = os.path.join(out, 'data')

    # 1) r.json: every product once, with the six fields a result list draws and nothing else, in the order the
    # bundle reads them by position: name, price, image, category, unit, in_stock. A search that showed its twenty
    # rows out of p/ would have to fetch 13-16 of the 24 shards to find them; this is one request for all of it.
    rank = {}
    for f in sorted(glob.glob(os.path.join(data, 'p', '*.json'))):
        rows = json.load(open(f, encoding='utf-8'))
        for pid, r in (rows.items() if isinstance(rows, dict) else []):
            if not isinstance(r, dict):
                continue
            rank[pid] = [r.get('name_ar') or '', int(r.get('price_cents') or 0), r.get('image_url') or '',
                         r.get('category') or '', r.get('unit') or '', 1 if r.get('in_stock') else 0,
                         r.get('name_en') or '',
                         int(r.get('merchant_id') or 0)]
    body = json.dumps(rank, ensure_ascii=False, separators=(',', ':')).encode()
    open(os.path.join(data, 'r.json'), 'wb').write(body)
    print('r.json: %d rows, %d bytes' % (len(rank), len(body)))

    # 2) boot.json: the seven lists, keyed by the name the page asks for them by.
    boot = {}
    for name in BOOT:
        p = os.path.join(data, name + '.json')
        if os.path.exists(p):
            boot[name] = json.load(open(p, encoding='utf-8'))
    body = json.dumps(boot, ensure_ascii=False, separators=(',', ':')).encode()
    open(os.path.join(data, 'boot.json'), 'wb').write(body)
    print('boot.json: %d lists (%s), %d bytes'
          % (len(boot), ', '.join(sorted(boot)), len(body)))

    # 3) idx/<hex>.json: one letter, every merchant, one file.
    merged = {}
    for d in sorted(glob.glob(os.path.join(data, 'idx', '*'))):
        if not os.path.isdir(d):
            continue
        for f in glob.glob(os.path.join(d, '*.json')):
            name = os.path.basename(f)
            if name.startswith('_'):
                continue
            try:
                part = json.load(open(f, encoding='utf-8'))
            except Exception:
                continue
            dst = merged.setdefault(name, {})
            for key, ids in part.items():
                dst.setdefault(key, [])
                dst[key].extend(x for x in ids if x not in dst[key])
    total = 0
    for name, rows in merged.items():
        body = json.dumps(rows, ensure_ascii=False, separators=(',', ':')).encode()
        open(os.path.join(data, 'idx', name), 'wb').write(body)
        total += len(body)
    print('idx: %d letters merged, %d bytes' % (len(merged), total))
    return 0


if __name__ == '__main__':
    sys.exit(main())
