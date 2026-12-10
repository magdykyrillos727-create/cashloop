"""The build's photo check: what every card will actually draw, and what is broken.

Runs on the assembled site (site/out) before it is published, reads the shards the cards read, and
reports per store: cards with a real photo, cards on the store placeholder, cards with no image at all,
and - the only failure - a card whose image_url names a file the deploy does not carry.

  python3 scripts/check_images.py site/out
"""
import json, os, sys

out = sys.argv[1] if len(sys.argv) > 1 else 'site/out'
data = os.path.join(out, 'data', 'm')
if not os.path.isdir(data):
    print('image check: no built data at %s' % data)
    sys.exit(1)

names = {}
try:
    merch = json.load(open(os.path.join(out, 'data', 'merchants.json')))
    for m in (merch if isinstance(merch, list) else merch.get('merchants', [])):
        names[str(m.get('id'))] = m.get('name') or str(m.get('id'))
except Exception:
    pass

total = photo = placeholder = none = missing = remote = 0
missing_list = []
for mid in sorted(os.listdir(data), key=lambda x: int(x) if x.isdigit() else 0):
    d = os.path.join(data, mid)
    if not os.path.isdir(d):
        continue
    t = p = ph = n = 0
    for f in sorted(os.listdir(d)):
        if not f.endswith('.json'):
            continue
        try:
            rows = json.load(open(os.path.join(d, f)))
        except Exception:
            continue
        for r in rows:
            t += 1
            url = (r.get('image_url') or '').strip()
            if not url:
                n += 1
                continue
            if url.startswith(('http://', 'https://')):
                # A photo hosted outside the deploy is not a file the deploy has to carry: the browser draws it
                # from its own host. Counted and printed so the split stays visible, never a build failure.
                remote += 1
                p += 1
                continue
            if url.startswith('/img/fb-'):
                ph += 1
                continue
            if not os.path.exists(os.path.join(out, url.lstrip('/'))):
                missing += 1
                if len(missing_list) < 20:
                    missing_list.append('%s %s' % (r.get('id'), url))
                continue
            p += 1
    total += t
    photo += p
    placeholder += ph
    none += n
    print('%-22s cards %5d  photo %5d  placeholder %5d  no image %4d' % (names.get(mid, mid)[:22], t, p, ph, n))

print('---')
print('all stores: cards %d, photo %d (of them hosted outside the deploy %d), placeholder %d, no image %d, broken reference %d'
      % (total, photo, remote, placeholder, none, missing))
if missing:
    print('FAILED: %d cards name a file the deploy does not carry:' % missing)
    for m in missing_list:
        print('   ', m)
    sys.exit(1)
print('image check passed')
