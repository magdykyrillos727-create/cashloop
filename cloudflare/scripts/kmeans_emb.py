#!/usr/bin/env python3
"""k-means على متجهات أسماء المنتجات: K=128 عنقود، L2، k-means++، وسقف ٢× المتوسط.

  python3 scripts/kmeans_emb.py --dir /tmp/vec --k 128 --iters 12 --out /tmp/vec/out

المخرجات (كلها int8، والمقياس في manifest.json):
  centroids.bin      128×1024 int8 (الصفوف مرتّبة بالحجم تنازليًا)
  c000.bin..c127.bin ids int32 LE + متجهات int8
  manifest.json      scale · sizes · shard bytes · sha
"""
import argparse, hashlib, json, os
import numpy as np


def kmeanspp(X, k, rng):
    n = X.shape[0]
    C = np.empty((k, X.shape[1]), dtype=np.float32)
    i = int(rng.integers(n))
    C[0] = X[i]
    d2 = np.maximum(0.0, 1.0 - X @ C[0])
    for j in range(1, k):
        p = d2 / d2.sum() if d2.sum() > 0 else None
        i = int(rng.choice(n, p=p))
        C[j] = X[i]
        d2 = np.minimum(d2, np.maximum(0.0, 1.0 - X @ C[j]))
    return C


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dir', default='/tmp/vec')
    ap.add_argument('--k', type=int, default=128)
    ap.add_argument('--iters', type=int, default=12)
    ap.add_argument('--cap-factor', type=float, default=2.0)
    ap.add_argument('--seed', type=int, default=7)
    ap.add_argument('--out', default='/tmp/vec/out')
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    rng = np.random.default_rng(a.seed)
    X = np.load(os.path.join(a.dir, 'X.npy'))
    ids = np.load(os.path.join(a.dir, 'ids.npy'))
    n, dims = X.shape
    C = kmeanspp(X, a.k, rng)
    hist = []
    for it in range(a.iters):
        sim = X @ C.T
        assign = sim.argmax(1)
        best = sim.max(1)
        counts = np.bincount(assign, minlength=a.k)
        # متوسط التشابه للعنقود نفسه: تحديث المتجهات
        newC = np.zeros_like(C)
        for j in range(a.k):
            m = assign == j
            if m.any():
                v = X[m].sum(0)
                nv = np.linalg.norm(v)
                newC[j] = v / nv if nv > 0 else C[j]
            else:
                newC[j] = X[int(rng.integers(n))]
        C = newC
        hist.append({'iter': it + 1, 'mean_best_sim': round(float(best.mean()), 4),
                     'empty': int((counts == 0).sum()), 'max_cluster': int(counts.max()),
                     'min_cluster': int(counts.min())})
        print(json.dumps(hist[-1]))

    # سقف ٢× المتوسط: الزيادة بتتنقل لأقرب عنقود لسه تحت السقف
    sim = X @ C.T
    assign = sim.argmax(1)
    cap = int(a.cap_factor * n / a.k)
    order = np.argsort(-sim.max(1))          # الأوضح انتماءً بيتثبت الأول
    counts = np.bincount(assign, minlength=a.k)
    moved = 0
    for i in order:
        j = assign[i]
        if counts[j] > cap:
            cand = np.argsort(-sim[i])
            for c in cand:
                if counts[c] < cap:
                    counts[j] -= 1; counts[c] += 1; assign[i] = c; moved += 1
                    break
    counts = np.bincount(assign, minlength=a.k)
    # ترقيم بالحجم تنازليًا
    rank = np.argsort(-counts)
    remap = np.empty(a.k, dtype=np.int64)
    remap[rank] = np.arange(a.k)
    assign = remap[assign]
    C = C[rank]
    counts = counts[rank]

    # مقياس واحد للاتنين: لازم يغطي أقصى قيمة في العناقيد وفي المتجهات نفسها،
    # وإلا المتجهات بتتشبع عند ١٢٧ والمسافات بتتكسر.
    scale = float(max(np.abs(C).max(), np.abs(X).max())) or 1.0
    Cq = np.clip(np.round(C / scale * 127.0), -127, 127).astype(np.int8)
    open(os.path.join(a.out, 'centroids.bin'), 'wb').write(Cq.tobytes())
    files = []
    for j in range(a.k):
        m = assign == j
        sel = np.where(m)[0]
        vec = np.clip(np.round(X[sel] / scale * 127.0), -127, 127).astype(np.int8)
        blob = ids[sel].astype('<i4').tobytes() + vec.tobytes()
        name = 'c%03d.bin' % j
        open(os.path.join(a.out, name), 'wb').write(blob)
        files.append({'name': name, 'n': int(sel.size), 'bytes': len(blob),
                      'sha': hashlib.sha256(blob).hexdigest()[:12]})
    man = {'v': 'vec-v1', 'k': a.k, 'dims': dims, 'n': int(n), 'scale': round(scale, 6),
           'cap': cap, 'moved_by_cap': moved, 'counts': counts.tolist(),
           'centroids': {'bytes': int(Cq.size), 'sha': hashlib.sha256(Cq.tobytes()).hexdigest()[:12]},
           'files': files, 'hist': hist}
    json.dump(man, open(os.path.join(a.out, 'manifest.json'), 'w'), ensure_ascii=False, indent=1)
    print(json.dumps({'k': a.k, 'n': n, 'cap': cap, 'moved': moved,
                      'sizes': [int(counts.min()), int(counts.max())],
                      'total_bytes': sum(f['bytes'] for f in files) + int(Cq.size)}))


if __name__ == '__main__':
    main()
