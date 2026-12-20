#!/usr/bin/env python3
"""يحوّل شاردات الـ embeddings (int8 base64) لمصفوفة numpy عادية + أسماء + ids.

  python3 scripts/emb_load.py --src /tmp/embv/emb --out /tmp/vec
يكتب: X.npy (float32 L2-normalized) · ids.npy · names.json
"""
import argparse, base64, glob, json, os
import numpy as np

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--src', default='/tmp/embv/emb')
    ap.add_argument('--out', default='/tmp/vec')
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    files = sorted(glob.glob(os.path.join(a.src, 'shard-*.json')))
    ids, names, chunks = [], [], []
    dims = None
    for f in files:
        d = json.load(open(f))
        dims = d['dims']
        for pid, nm, b in zip(d['ids'], d['names'], d['v']):
            raw = base64.b64decode(b)
            assert len(raw) == dims, (len(raw), dims)
            chunks.append(np.frombuffer(raw, dtype=np.int8))
            ids.append(pid); names.append(nm)
    X = np.stack(chunks).astype(np.float32)
    n = np.linalg.norm(X, axis=1, keepdims=True)
    n[n == 0] = 1.0
    X /= n
    np.save(os.path.join(a.out, 'X.npy'), X)
    np.save(os.path.join(a.out, 'ids.npy'), np.array(ids, dtype=np.int64))
    json.dump(names, open(os.path.join(a.out, 'names.json'), 'w'), ensure_ascii=False)
    print(json.dumps({'vectors': int(X.shape[0]), 'dims': int(X.shape[1]), 'files': len(files)}))

if __name__ == '__main__':
    main()
