"""Where a product's photo comes from, decided once and the same way everywhere.

A photo belongs to a product by its stable code - barcode, then sku, then row id - never by its position
in a sheet and never by a path that only the database remembers. Two records make that true:

  public/img/products/<group>/<key>.<ext>   a photo file named after the product's own code
  public/img/bindings.json                  the committed map: any stable key -> the file that is its photo

bindings.json is written from the catalogue by scripts/image_bind.py, so a photo whose file is named after
something the row no longer carries (an old barcode, a supplier code) still comes back after a refresh.
"""
import json, os

EXT = ('.webp', '.jpg', '.jpeg', '.png')
PLACEHOLDER_PREFIX = '/img/fb-'


def load_index(img_dir):
    """key -> site-relative path, for every photo file in the tree."""
    index = {}
    if not os.path.isdir(img_dir):
        return index
    for group in sorted(os.listdir(img_dir)):
        gdir = os.path.join(img_dir, group)
        if not os.path.isdir(gdir):
            continue
        for name in sorted(os.listdir(gdir)):
            stem, ext = os.path.splitext(name)
            if ext.lower() not in EXT:
                continue
            index.setdefault(stem, '/img/products/%s/%s' % (group, name))
    return index


def load_bindings(path):
    try:
        return json.load(open(path))
    except Exception:
        return {}


def keys_for(p):
    out = []
    for k in (p.get('barcode'), p.get('sku'), p.get('id')):
        if k is None:
            continue
        s = str(k).strip()
        if s:
            out.append(s)
    return out


def resolve(p, index, bindings=None, exists=None):
    """(image_url, how) for one product. how is own | bound:<key> | placeholder | none."""
    bindings = bindings or {}
    cur = (p.get('image_url') or '').strip()
    # A photo on someone else's server is not a photo this project ships. The catalogue has carried a few of
    # those (pharmacy rows copied from a supplier feed) and the rule the owner set is that every photo is
    # served from the project, so an external URL is ignored here: the row falls through to its own file by
    # code, and to the placeholder in build.py when it has none.
    if cur.lower().startswith(('http://', 'https://')):
        cur = ''
    if cur and not cur.startswith(PLACEHOLDER_PREFIX):
        if exists is None or exists(cur):
            return cur, 'own'
    # A row put back on the placeholder was put there on purpose: a generated photo showed the wrong
    # product. A binding must not quietly undo that decision and put the same wrong photo back.
    if cur and cur.startswith(PLACEHOLDER_PREFIX):
        return cur, 'placeholder'
    for k in keys_for(p):
        if k in bindings:
            return bindings[k], 'bound:' + k
    for k in keys_for(p):
        if k in index:
            return index[k], 'bound:' + k
    return cur, ('placeholder' if cur else 'none')
