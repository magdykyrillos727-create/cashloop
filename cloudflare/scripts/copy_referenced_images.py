#!/usr/bin/env python3
"""Copy every photo the built catalogue names into the site being published.

    python3 scripts/copy_referenced_images.py <site_out_dir>

The catalogue data is the source of truth: every product's image_url is a path like
/img/products/ext/<hash>.webp. Two copies of that folder existed - the repository's public/img, where the
localiser writes new photos, and cloudflare/public/img, an older copy the deploy was assembled from - so a
photo that only ever landed in the repository's copy was named by the data and missing from the deploy.
The card then fell back to a grey placeholder while the data looked perfectly correct.

This reads the paths out of the built data and copies exactly those files, preferring the repository copy
and falling back to the project copy. Nothing is deleted and nothing unreferenced is shipped, which also
keeps the deployment under the Pages file limit. Missing photos are printed and make the build fail: a
green build that ships a card with no photo is worse than a red one.
"""
import glob
import json
import os
import shutil
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SOURCES = [os.path.join(ROOT, 'public'), os.path.join(ROOT, 'cloudflare', 'public')]
KEYS = ('image_url', 'image_fallback', 'image', 'img')


def collect(node, out):
    if isinstance(node, dict):
        for k, v in node.items():
            if k in KEYS and isinstance(v, str) and v.startswith('/img/'):
                out.add(v.split('?')[0])
            else:
                collect(v, out)
    elif isinstance(node, list):
        for v in node:
            collect(v, out)


def main():
    out_dir = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'cloudflare', 'site', 'out')
    refs = set()
    for f in glob.glob(os.path.join(out_dir, 'data', '**', '*.json'), recursive=True):
        try:
            collect(json.load(open(f)), refs)
        except Exception:
            continue
    copied = present = missing = 0
    missing_list = []
    for p in sorted(refs):
        dst = os.path.join(out_dir, p.lstrip('/'))
        if os.path.exists(dst):
            present += 1
            continue
        src = next((os.path.join(s, p.lstrip('/')) for s in SOURCES
                    if os.path.exists(os.path.join(s, p.lstrip('/')))), None)
        if not src:
            missing += 1
            if len(missing_list) < 10:
                missing_list.append(p)
            continue
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        shutil.copy2(src, dst)
        copied += 1
    print('images: %d named, %d already there, %d copied, %d missing' % (len(refs), present, copied, missing))
    if missing:
        print('missing: ' + ', '.join(missing_list))
        sys.exit('the data names %d photos this deploy does not have' % missing)


if __name__ == '__main__':
    main()
