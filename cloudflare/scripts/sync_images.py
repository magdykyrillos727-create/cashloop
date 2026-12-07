#!/usr/bin/env python3
"""Copy the catalogue photos into the Pages site root, so the paths the data names resolve.

    python3 cloudflare/scripts/sync_images.py [site_root]

site_root defaults to cloudflare/site; pass the built site directory that is actually published.

The data is the source of truth: every product's image_file says img/products/hyper/<sku>.jpg.
The site publishes from cloudflare/site, so this copies public/img/products/hyper there before
a deploy. It never deletes: the 942 WebP photos from the earlier catalogue stay where they are.
The copy is generated, so cloudflare/site/img/products/hyper is in .gitignore.
"""
import os, shutil, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SETS = ['hyper', 'ext']  # hyper: the Hyper One catalogue; ext: the cached product images
SRC = os.path.join(ROOT, 'public', 'img', 'products')
DST = os.path.join(sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'cloudflare', 'site'),
                   'img', 'products')


def main():
    for name in SETS:
        src, dst = os.path.join(SRC, name), os.path.join(DST, name)
        if not os.path.isdir(src):
            print('skip %s: no %s' % (name, src))
            continue
        os.makedirs(dst, exist_ok=True)
        copied = kept = 0
        for f in sorted(os.listdir(src)):
            s, d = os.path.join(src, f), os.path.join(dst, f)
            if os.path.exists(d) and os.path.getsize(d) == os.path.getsize(s):
                kept += 1
                continue
            shutil.copy2(s, d)
            copied += 1
        print('%s: copied %d, already there %d, %d files in %s' % (name, copied, kept, len(os.listdir(dst)), dst))


if __name__ == '__main__':
    main()
