#!/usr/bin/env python3
"""Copy the catalogue photos into the Pages site root, so the paths the data names resolve.

    python3 cloudflare/scripts/sync_images.py

The data is the source of truth: every product's image_file says img/products/hyper/<sku>.jpg.
The site publishes from cloudflare/site, so this copies public/img/products/hyper there before
a deploy. It never deletes: the 942 WebP photos from the earlier catalogue stay where they are.
The copy is generated, so cloudflare/site/img/products/hyper is in .gitignore.
"""
import os, shutil, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC = os.path.join(ROOT, 'public', 'img', 'products', 'hyper')
DST = os.path.join(ROOT, 'cloudflare', 'site', 'img', 'products', 'hyper')


def main():
    if not os.path.isdir(SRC):
        sys.exit('no %s — run data/hyper/fetch-images.sh first' % SRC)
    os.makedirs(DST, exist_ok=True)
    copied = kept = 0
    for name in sorted(os.listdir(SRC)):
        s, d = os.path.join(SRC, name), os.path.join(DST, name)
        if os.path.exists(d) and os.path.getsize(d) == os.path.getsize(s):
            kept += 1
            continue
        shutil.copy2(s, d)
        copied += 1
    total = len(os.listdir(DST))
    print('copied %d, already there %d, %d files in %s' % (copied, kept, total, DST))


if __name__ == '__main__':
    main()
