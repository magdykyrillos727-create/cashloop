#!/usr/bin/env python3
"""The fingerprint is computed last, over everything that is published.

It used to be computed in build.py, which runs before assemble.sh - so r.json, boot.json, the merged letter index,
the word shards and the taxonomy shards were written afterwards and were not part of it. One fingerprint could then
describe two deployments with different contents, which is how a fix could be live and look like it was not.

Now it is the last step of assemble.sh: every file under data/ (except the manifest itself and the build stamps)
contributes its path and its size, and the result is written back into the manifest as `generated`. A file added by
a later step is in it without anyone having to remember to add it.

    python3 scripts/stamp_fingerprint.py site/out
"""
import hashlib
import json
import os
import sys

SKIP = {'manifest.json', 'BUILD.json', '_build.json'}


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out')
    data = os.path.join(out, 'data')
    man_path = os.path.join(data, 'manifest.json')
    if not os.path.exists(man_path):
        print('stamp_fingerprint: no manifest in %s' % data)
        return 1
    man = json.load(open(man_path, encoding='utf-8'))

    h = hashlib.sha256()
    files = 0
    total = 0
    for root, dirs, names in os.walk(data):
        dirs.sort()
        for name in sorted(names):
            if name in SKIP:
                continue
            p = os.path.join(root, name)
            rel = os.path.relpath(p, data).replace(os.sep, '/')
            size = os.path.getsize(p)
            # The content, not only the size: a price that goes from 4495 to 4496 is the same length and a
            # different shelf, and a fingerprint that cannot see it is the bug this file exists to end.
            h.update(('%s\t%d\t' % (rel, size)).encode())
            with open(p, 'rb') as fh:
                for chunk in iter(lambda: fh.read(1 << 20), b''):
                    h.update(chunk)
            h.update(b'\n')
            files += 1
            total += size

    # The pictures are part of what is published: a build that swaps a photo and keeps the same fingerprint would be
    # one fingerprint describing two shelves. They live outside data/, so they are hashed here by content as well.
    img = os.path.join(out, 'img')
    img_files = 0
    if os.path.isdir(img):
        for root, dirs, names in os.walk(img):
            dirs.sort()
            for name in sorted(names):
                p = os.path.join(root, name)
                rel = os.path.relpath(p, out).replace(os.sep, '/')
                size = os.path.getsize(p)
                h.update(('%s\t%d\t' % (rel, size)).encode())
                with open(p, 'rb') as fh:
                    for chunk in iter(lambda: fh.read(1 << 20), b''):
                        h.update(chunk)
                h.update(b'\n')
                img_files += 1

    digest = h.hexdigest()[:16]
    old = man.get('generated')
    man['generated'] = digest
    man['data_files'] = files
    man['data_bytes'] = total
    man['image_files'] = img_files
    json.dump(man, open(man_path, 'w', encoding='utf-8'), ensure_ascii=False)
    json.dump({'generated': digest, 'data_files': files, 'data_bytes': total, 'image_files': img_files},
              open(os.path.join(data, 'BUILD.json'), 'w', encoding='utf-8'), ensure_ascii=False)
    print('fingerprint: %s (%s) over %d data files and %d image files, %.1f MB'
          % (digest, 'changed' if old != digest else 'unchanged', files, img_files, total / 1e6))
    return 0


if __name__ == '__main__':
    sys.exit(main())
