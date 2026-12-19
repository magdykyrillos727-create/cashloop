#!/usr/bin/env python3
"""Give a product the photo that was collected for its own barcode.

The mapping is barcode -> product_id, made by the photo collection and written to site/data/image_map.json. It is
applied to the published rows here, at build time: the database is not touched, and a row that is not in the map
keeps the tile it already has. Nothing is matched by name - a photo on the wrong product is worse than no photo.
"""
import json
import os
import sys


def main(out_dir):
    data = os.path.join(out_dir, 'data')
    map_path = os.path.join(data, 'image_map.json')
    if not os.path.exists(map_path):
        print('image map: none')
        return
    with open(map_path, encoding='utf-8') as f:
        m = json.load(f)
    changed = 0
    rows_changed = 0
    for name in os.listdir(os.path.join(data, 'p')):
        if not name.endswith('.json'):
            continue
        path = os.path.join(data, 'p', name)
        with open(path, encoding='utf-8') as f:
            rows = json.load(f)
        if not isinstance(rows, dict):
            continue
        touched = False
        for pid, row in rows.items():
            want = m.get(str(pid))
            if not want or not isinstance(row, dict):
                continue
            if row.get('image_url') != want:
                row['image_url'] = want
                rows_changed += 1
                touched = True
        if touched:
            with open(path, 'w', encoding='utf-8') as f:
                json.dump(rows, f, ensure_ascii=False, separators=(',', ':'))
            changed += 1
    print('image map: %d products carry their own photo (%d buckets rewritten)' % (rows_changed, changed))


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'out')
