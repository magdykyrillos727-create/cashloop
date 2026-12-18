#!/usr/bin/env python3
"""Split the word index (pk_v.json) into one file per first letter.

The whole index is one file: 1.78 MB on disk, 805 KB over the wire after compression, and a first search has to
download all of it before it can answer anything. A search only ever looks at the words it was asked for, and a
word's file is decided by its first letter, so the page can fetch the two or three letters a question needs
instead of the whole index.

The bucket name is the contract with the bundle, and it is deliberately ASCII so a file name never needs
encoding in a URL:

    word "سكر"   -> ar-0633      (an Arabic letter, as its code point in hex)
    word "panadol" -> lat-p      (a Latin letter, lowercased)
    word "30"    -> num          (a digit)
    anything else -> other

    python3 scripts/split_pk.py site/out

Writes site/out/data/pk/<bucket>.json and site/out/data/pk/index.json. pk_v.json stays where it is: the bundle
still loads it until it reads the shards, and nothing here removes it.
"""
import json
import os
import sys


def bucket_of(word):
    """The bucket a word belongs to. ASCII, stable, and the same rule the bundle has to implement."""
    w = str(word or '')
    if not w:
        return 'other'
    c = w[0]
    if c.isdigit():
        return 'num'
    if 'a' <= c.lower() <= 'z':
        return 'lat-' + c.lower()
    if '\u0600' <= c <= '\u06ff' or '\u0750' <= c <= '\u077f':
        return 'ar-%04x' % ord(c)
    return 'other'


def split_meta(out):
    """The taxonomy name file, split the same way: one file per product bucket.

    meta.json is 2.81 MB and every search reads a handful of ids from it. Split by id % buckets, the page (and the
    Worker) can fetch the one or two buckets its results fall in instead of the whole file. meta.json stays where
    it is until the bundle reads the shards.
    """
    src = os.path.join(out, 'data', 'meta.json')
    if not os.path.exists(src):
        return
    meta = json.load(open(src, encoding='utf-8'))
    manifest = json.load(open(os.path.join(out, 'data', 'manifest.json'), encoding='utf-8'))
    nb = int(manifest.get('buckets') or 24)
    buckets = {}
    for pid, v in meta.items():
        try:
            b = int(pid) % nb
        except Exception:
            b = 0
        buckets.setdefault(b, {})[pid] = v
    d = os.path.join(out, 'data', 'meta')
    os.makedirs(d, exist_ok=True)
    index = {}
    total = 0
    for b in range(nb):
        rows = buckets.get(b, {})
        body = json.dumps(rows, ensure_ascii=False, separators=(',', ':')).encode()
        open(os.path.join(d, '%d.json' % b), 'wb').write(body)
        index[str(b)] = {'rows': len(rows), 'bytes': len(body)}
        total += len(body)
    open(os.path.join(d, 'index.json'), 'w', encoding='utf-8').write(
        json.dumps({'buckets': index, 'rows': len(meta), 'bytes': total}, ensure_ascii=False, indent=0))
    big = max(index.values(), key=lambda v: v['bytes'])
    print('split_meta: %d rows -> %d files, %d bytes (largest %d KB)'
          % (len(meta), nb, total, big['bytes'] // 1024))


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out')
    src = os.path.join(out, 'data', 'pk_v.json')
    if not os.path.exists(src):
        print('split_pk: no %s, nothing to split' % src)
        return 0
    words = json.load(open(src, encoding='utf-8'))
    buckets = {}
    for w, v in words.items():
        buckets.setdefault(bucket_of(w), {})[w] = v
    d = os.path.join(out, 'data', 'pk')
    os.makedirs(d, exist_ok=True)
    index = {}
    total = 0
    for name, rows in sorted(buckets.items()):
        body = json.dumps(rows, ensure_ascii=False, separators=(',', ':')).encode()
        open(os.path.join(d, name + '.json'), 'wb').write(body)
        index[name] = {'words': len(rows), 'bytes': len(body)}
        total += len(body)
    open(os.path.join(d, 'index.json'), 'w', encoding='utf-8').write(
        json.dumps({'buckets': index, 'words': len(words), 'bytes': total}, ensure_ascii=False, indent=0))
    big = sorted(index.items(), key=lambda kv: -kv[1]['bytes'])[:3]
    split_meta(out)
    print('split_pk: %d words -> %d files, %d bytes (largest: %s)'
          % (len(words), len(index), total, ', '.join('%s %dKB' % (k, v['bytes'] // 1024) for k, v in big)))
    return 0


if __name__ == '__main__':
    sys.exit(main())
