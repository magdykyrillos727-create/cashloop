#!/usr/bin/env python3
"""Point every empty card at the drawn tile instead of the white square.

The catalogue names /img/placeholder.svg for a product with no photo - 36,290 cards. That file was a white square
with a red line, so a store read as empty boxes. The tile is a real 1.4 KB webp; this rewrites the name in the
published data so the cards draw it. Nothing else about a row changes.
"""
import json
import os
import sys

OLD = '/img/placeholder.svg'
NEW = '/img/placeholder.webp'


def walk(root):
    changed = 0
    for dirpath, _dirs, files in os.walk(root):
        for name in files:
            if not name.endswith('.json'):
                continue
            path = os.path.join(dirpath, name)
            try:
                with open(path, 'r', encoding='utf-8') as f:
                    text = f.read()
            except (OSError, UnicodeDecodeError):
                continue
            if OLD not in text:
                continue
            with open(path, 'w', encoding='utf-8') as f:
                f.write(text.replace(OLD, NEW))
            changed += 1
    return changed


if __name__ == '__main__':
    root = sys.argv[1] if len(sys.argv) > 1 else 'out/data'
    print('placeholder: %d files point at the drawn tile' % walk(root))
