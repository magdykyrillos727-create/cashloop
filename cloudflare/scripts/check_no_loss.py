"""Nothing falls out between builds.

The rule from him: every photo and every product row stays fixed in the code and in the repository. Adding
something new must never take something old away. So every build compares itself against a baseline that is
committed in the repository, and stops if anything is missing:

  * a store lost product rows,
  * a store lost products that had a real photo (they went back to a placeholder or to nothing),
  * a photo file that the repository carried is gone from both photo trees.

  python3 scripts/check_no_loss.py site/out            # compare and fail on any loss
  python3 scripts/check_no_loss.py site/out --update   # accept the current state as the new baseline

An intentional removal (a product deleted on purpose, a photo replaced by a better one) is a decision, so it
is made by running --update in the same commit and saying why in the message. Nothing disappears silently.
"""
import json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))   # cloudflare/
BASE = os.path.join(ROOT, 'site', 'build_baseline.json')
OUT = sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith('--') else 'site/out'
UPDATE = '--update' in sys.argv


def store_rows(out):
    """Every product the built data carries, per store: how many, how many with a real photo, and which."""
    data = os.path.join(out, 'data', 'm')
    stores = {}
    for mid in sorted(os.listdir(data), key=lambda x: int(x) if x.isdigit() else 0):
        d = os.path.join(data, mid)
        if not os.path.isdir(d):
            continue
        rows = []
        for f in sorted(os.listdir(d)):
            if not f.endswith('.json'):
                continue
            try:
                chunk = json.load(open(os.path.join(d, f)))
            except Exception:
                continue
            if isinstance(chunk, list):
                rows.extend(chunk)
        photo = []
        placeholder = none = 0
        for p in rows:
            u = str(p.get('image_url') or '')
            if u.startswith('/img/products/'):
                photo.append(int(p.get('id')))
            elif u.startswith('/img/fb-') or u == '':
                none += 1 if u == '' else 0
                placeholder += 1 if u.startswith('/img/fb-') else 0
            else:
                placeholder += 1
        stores[mid] = {'rows': len(rows), 'photo': len(photo), 'photo_ids': sorted(photo),
                       'placeholder': placeholder, 'none': none}
    return stores


def photo_files():
    """Every photo file the repository carries, from both trees, by relative path."""
    names = set()
    for tree in ('public/img/products', 'cloudflare/public/img/products'):
        base = os.path.join(os.path.dirname(ROOT), tree)
        if not os.path.isdir(base):
            continue
        for dirpath, _dirs, files in os.walk(base):
            for f in files:
                if f.lower().endswith(('.jpg', '.jpeg', '.png', '.webp', '.svg')):
                    names.add(os.path.relpath(os.path.join(dirpath, f), base).replace(os.sep, '/'))
    return sorted(names)


now = {'stores': store_rows(OUT), 'photo_files': photo_files()}

if UPDATE or not os.path.exists(BASE):
    json.dump(now, open(BASE, 'w'), ensure_ascii=False, separators=(',', ':'), sort_keys=True)
    print('no-loss baseline %s: %d stores, %d products, %d with a photo, %d photo files'
          % ('written' if UPDATE else 'created',
             len(now['stores']), sum(s['rows'] for s in now['stores'].values()),
             sum(s['photo'] for s in now['stores'].values()), len(now['photo_files'])))
    sys.exit(0)

old = json.load(open(BASE))
problems = []

for mid, was in old['stores'].items():
    is_ = now['stores'].get(mid)
    if not is_:
        problems.append('store %s is gone from the build (it had %d products)' % (mid, was['rows']))
        continue
    if is_['rows'] < was['rows']:
        problems.append('store %s lost %d product rows (%d -> %d)' % (mid, was['rows'] - is_['rows'], was['rows'], is_['rows']))
    if is_['photo'] < was['photo']:
        lost = sorted(set(was['photo_ids']) - set(is_['photo_ids']))
        problems.append('store %s lost %d products that had a real photo (%d -> %d), ids: %s'
                        % (mid, was['photo'] - is_['photo'], was['photo'], is_['photo'],
                           ', '.join(str(i) for i in lost[:15]) + (' ...' if len(lost) > 15 else '')))

# A generated photo is a normal photo, and it is listed in the registry next to the files. A registry entry
# whose file is not there is a loss the same way any other is.
reg = os.path.join(ROOT, 'public', 'img', 'products', 'ai_images.json')
if os.path.exists(reg):
    try:
        # The registry is written by more than one batch, so it is read in both shapes: a list of paths, and
        # the older {images:[{path:...}]}. A registry that cannot be read is a failure, not a pass.
        raw = json.load(open(reg))
        items = raw.get('images') if isinstance(raw, dict) else raw
        for it in (items or []):
            if isinstance(it, dict):
                rel = str(it.get('path') or '')
            else:
                rel = str(it or '')
            rel = rel.replace('/img/products/', '', 1)
            if rel and rel not in now['photo_files']:
                problems.append('a generated photo listed in ai_images.json is not in the repository: %s' % rel)
    except Exception as e:
        problems.append('ai_images.json cannot be read: %s' % e)

have = set(now['photo_files'])
gone = [f for f in old['photo_files'] if f not in have]
if gone:
    problems.append('%d photo files the repository carried are gone: %s'
                    % (len(gone), ', '.join(gone[:15]) + (' ...' if len(gone) > 15 else '')))

if problems:
    print('NO-LOSS CHECK FAILED - something that was there is not there now:')
    for p in problems:
        print('  - ' + p)
    print('If the removal is intended, run: python3 scripts/check_no_loss.py %s --update' % OUT)
    print('and say why in the commit message.')
    sys.exit(1)

print('no-loss check passed: %d stores, %d products, %d with a photo, %d photo files - nothing missing'
      % (len(now['stores']), sum(s['rows'] for s in now['stores'].values()),
         sum(s['photo'] for s in now['stores'].values()), len(now['photo_files'])))
