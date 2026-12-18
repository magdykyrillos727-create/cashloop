"""The tokenizer the build used is the tokenizer the manifest names, and it still cuts every name to itself.

Run after build.py and before the deploy:  python3 scripts/check_tokenizer.py site/out

Two failures stop the build:

  * the digest in manifest.json is not the digest of scripts/tokenizer.py - the data was cut by one version of
    the function and the page will cut the question with another. That is the bug that cost seven versions.
  * a name on the shelf stops cutting to itself - norm(norm(x)) != norm(x), or a name with letters cuts to
    nothing. Either one means a row can no longer be found by asking for its own name.

An empty result is not proof of health: the counts are printed so a run over a short shelf is visible.
"""
import glob
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from tokenizer import norm, digest  # noqa: E402

OUT = sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith('--') else os.path.join(HERE, '..', 'site', 'out')
DATA = os.path.join(OUT, 'data')


def main():
    man_path = os.path.join(DATA, 'manifest.json')
    if not os.path.exists(man_path):
        sys.exit('STOP: no manifest at %s - build first' % man_path)
    man = json.load(open(man_path))
    stamped = man.get('tokenizer')
    here = digest()
    if not stamped:
        sys.exit('STOP: manifest.json has no tokenizer version. The page and the build cannot be compared, '
                 'and a silent disagreement is how a fixed search stays broken.')
    if stamped != here:
        sys.exit('STOP: manifest says tokenizer %s, scripts/tokenizer.py is %s. The data was cut by one version '
                 'and the page cuts the question with another.' % (stamped, here))

    files = [f for f in sorted(glob.glob(os.path.join(DATA, 'p', '*.json'))) if not os.path.basename(f).startswith('_')]
    if not files:
        sys.exit('STOP: no p/ shards under %s' % os.path.join(DATA, 'p'))
    rows = 0
    empty = []
    not_idem = []
    for f in files:
        shard = json.load(open(f))
        for pid, row in shard.items():
            name = row.get('name_ar') or row.get('name_en') or ''
            if not name:
                continue
            rows += 1
            a = norm(name)
            if not a:
                empty.append((pid, name))
                continue
            if norm(a) != a:
                not_idem.append((pid, name))
    if empty or not_idem:
        for pid, name in (empty + not_idem)[:5]:
            print('  ✗ %s  %s' % (pid, name))
        sys.exit('STOP: %d names cut to nothing, %d do not cut to themselves.' % (len(empty), len(not_idem)))
    print('tokenizer %s ok: %d names cut to themselves across %d shards' % (stamped, rows, len(files)))


if __name__ == '__main__':
    main()
