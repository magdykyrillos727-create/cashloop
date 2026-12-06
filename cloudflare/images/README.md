# Product images

Every image the storefront shows, as served by the old host today, recorded by URL and checksum so
the set can be moved without re-collecting anything.

- `manifest.json`: one row per file, `path` (as the app requests it, `/img/...`), `bytes`, `sha256`.
- 11,207 files, 11,096 unique contents (111 files are byte-identical duplicates).
- 51,495,588 bytes in total, 49.1 MB.
- Sizes: median 3.5 KB, p90 8.2 KB, largest 44.6 KB. Almost all WebP.

Verified against the live host on 2026-12-07: four files picked at random re-downloaded from
`https://cashloop.apexweaveapp.com` and hashed to the same sha256 as the manifest rows.

To verify the whole set after a move:

    python3 - <<'PY'
    import json, hashlib, urllib.request
    m = json.load(open('manifest.json'))
    bad = 0
    for r in m['images']:
        b = urllib.request.urlopen('https://<new-host>' + r['path']).read()
        if hashlib.sha256(b).hexdigest() != r['sha256'] or len(b) != r['bytes']:
            bad += 1; print('DIFF', r['path'])
    print('checked', len(m['images']), 'bad', bad)
    PY
