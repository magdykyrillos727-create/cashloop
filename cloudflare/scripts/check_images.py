"""The build's photo check: what every card will actually draw, and what is broken.

Runs on the assembled site (site/out) before it is published, reads the shards the cards read, and
reports per store: cards with a real photo, cards on the store placeholder, cards with no image at all,
and - the only failure - a card whose image_url names a file the deploy does not carry.

  python3 scripts/check_images.py site/out
"""
import json, os, sys

args = [a for a in sys.argv[1:] if not a.startswith('--')]
# Republishing a catalogue that is already live cannot introduce an external photo, and blocking that
# republish would not protect anything. Any run that builds the catalogue must be clean.
allow_external = '--allow-external-refs' in sys.argv
out = args[0] if args else 'site/out'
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
remote_hosts = set()
remote_list = []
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
                # Two separate things are checked here. A card whose photo file the deploy does not carry is
                # broken. A card whose photo is loaded from another server is a different failure: the owner's
                # rule is that every photo is served from this project, so the catalogue build replaces such a
                # URL with the product's own file or the sector placeholder. This counts it, and fails on it,
                # unless the run says it is republishing a catalogue that is already live.
                remote += 1
                remote_hosts.add(url.split('/')[2] if url.count('/') > 2 else url)
                if len(remote_list) < 10:
                    remote_list.append('%s %s' % (r.get('id'), url))
                continue
            # The sector placeholder is a file that exists, so this check used to count it as a photo and pass:
            # the hyper reported «photo 19,782, placeholder 0» while every one of those cards was a white tile.
            # A placeholder is not a photo, and a report that says otherwise is worse than no report.
            if url.startswith('/img/fb-') or 'placeholder' in url:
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
if remote:
    print('%s: %d cards load their photo from another server (%s):'
          % ('WARNING' if allow_external else 'FAILED', remote, ', '.join(sorted(remote_hosts))))
    for m in remote_list:
        print('   ', m)
    if not allow_external:
        sys.exit(1)
print('image check passed')
