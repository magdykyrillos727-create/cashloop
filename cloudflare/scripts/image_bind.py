"""Write the committed photo map: stable key -> photo file.

Run it whenever photos are added or a catalogue is imported. It reads the catalogue export and records,
for every product that has a photo file, the product's own codes pointing at that file:

  { "6225000047730": "/img/products/hyper/6225000047730.jpg", "HY-1452": "...", "6852": "..." }

So a photo whose file is named after a barcode the row no longer carries - or a row that arrives from a
new sheet with its image column blank - still finds its photo. The file is committed with the code.

  python3 scripts/image_bind.py /tmp/catalogue.json
"""
import json, os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from imageresolve import load_index, resolve, PLACEHOLDER_PREFIX  # noqa: E402

here = os.path.dirname(os.path.abspath(__file__))
root = os.path.dirname(here)
cat_path = sys.argv[1] if len(sys.argv) > 1 else '/tmp/catalogue.json'
cat = json.load(open(cat_path))
img_root = os.path.join(root, 'public', 'img')
index = load_index(os.path.join(img_root, 'products'))
out_path = os.path.join(img_root, 'bindings.json')
old = {}
try:
    old = json.load(open(out_path))
except Exception:
    pass

bindings = {}
counts = {'own': 0, 'bound': 0, 'placeholder': 0, 'none': 0}
for v in cat.values():
    for p in v['products']:
        url, how = resolve(p, index, old)
        if how == 'own' or how.startswith('bound:'):
            counts['own' if how == 'own' else 'bound'] += 1
            if url.startswith(PLACEHOLDER_PREFIX) or not url:
                continue
            for k in (p.get('barcode'), p.get('sku'), p.get('id')):
                if k is None:
                    continue
                s = str(k).strip()
                if s:
                    bindings[s] = url
        else:
            counts[how] += 1

json.dump(bindings, open(out_path, 'w'), ensure_ascii=False, indent=0, sort_keys=True)
print('bindings: %d keys -> %s' % (len(bindings), out_path))
print('photos from the product row: %d, recovered by a stable key: %d, placeholder: %d, none: %d'
      % (counts['own'], counts['bound'], counts['placeholder'], counts['none']))
