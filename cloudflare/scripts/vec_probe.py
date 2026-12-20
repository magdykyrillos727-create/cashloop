#!/usr/bin/env python3
"""يقيس مسار المتجهات على أسئلة حقيقية ونصوص عشوائية: s1/s2 والهامش.

  python3 scripts/vec_probe.py --dir /tmp/vec --queries /tmp/vec/queries.json --out /tmp/vec/probe.json

1) بياخد متجه كل سؤال من Workers AI (bge-m3) عن طريق /live/embed-batch (دفعات ١٠٠).
2) بيدوّر: dot مع ١٢٨ سنترويد → nprobe=2 شارد → top-5.
3) بيطبع توزيع s1 وs2 والهامش s1-s2 للسؤالين، ونسبة اللي هيعدي حاجز الهامش 0.03،
   وكمان نسبة اللي هيعدي التأكيد الحرفي (٣ حروف متتالية مشتركة).
"""
import argparse, base64, json, os, urllib.request
import numpy as np

API = 'https://cashloop-api.cashloop.workers.dev/live/embed-batch'


def embed(texts, cache):
    if os.path.exists(cache):
        d = np.load(cache)
        if d.shape[0] == len(texts):
            return d
    rows = []
    for i in range(0, len(texts), 100):
        chunk = texts[i:i + 100]
        req = urllib.request.Request(API, data=json.dumps({'texts': chunk}).encode('utf8'),
                                     headers={'content-type': 'application/json', 'Origin': 'https://cashloop.pages.dev', 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'}, method='POST')
        with urllib.request.urlopen(req, timeout=120) as r:
            d = json.load(r)
        if not d.get('ok'):
            raise SystemExit('embed failed: %s' % str(d)[:200])
        for b in d['rows']:
            raw = base64.b64decode(b)
            rows.append(np.frombuffer(raw, dtype=np.int8).astype(np.float32) / 127.0)
        print('embedded %d/%d' % (len(rows), len(texts)), flush=True)
    Q = np.stack(rows)
    Q /= np.maximum(np.linalg.norm(Q, axis=1, keepdims=True), 1e-9)
    np.save(cache, Q)
    return Q


def literal_ok(q, name, k=3):
    qn = ''.join(ch for ch in q if ch.isalpha())
    nn = ''.join(ch for ch in name if ch.isalpha())
    for i in range(len(qn) - k + 1):
        if qn[i:i + k] in nn:
            return True
    return False


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dir', default='/tmp/vec')
    ap.add_argument('--queries', default='/tmp/vec/queries.json')
    ap.add_argument('--out', default='/tmp/vec/probe.json')
    ap.add_argument('--nprobe', type=int, default=2)
    ap.add_argument('--topk', type=int, default=5)
    a = ap.parse_args()
    man = json.load(open(os.path.join(a.dir, 'out', 'manifest.json')))
    scale = man['scale']; k = man['k']; dims = man['dims']
    Cq = np.fromfile(os.path.join(a.dir, 'out', 'centroids.bin'), dtype=np.int8).reshape(k, dims).astype(np.float32)
    C = Cq / 127.0 * scale
    C /= np.maximum(np.linalg.norm(C, axis=1, keepdims=True), 1e-9)
    names = json.load(open(os.path.join(a.dir, 'names.json')))
    # ids في الشاردات معرّفات منتجات، وnames مصفوفة بترتيب التوليد. لازم خريطة،
    # وإلا الاسم اللي بيطلع مش اسم المنتج اللي المتجه بتاعه (والفحص الحرفي يبقى غلط).
    ids_all = np.load(os.path.join(a.dir, 'ids.npy'))
    id2name = {int(pid): names[i] for i, pid in enumerate(ids_all)}

    shards = {}
    def shard(j):
        if j in shards: return shards[j]
        b = open(os.path.join(a.dir, 'out', 'c%03d.bin' % j), 'rb').read()
        n = man['files'][j]['n']
        ids = np.frombuffer(b[:4 * n], dtype='<i4')
        V = np.frombuffer(b[4 * n:], dtype=np.int8).reshape(n, -1).astype(np.float32) / 127.0 * scale
        V /= np.maximum(np.linalg.norm(V, axis=1, keepdims=True), 1e-9)
        shards[j] = (ids, V)
        return shards[j]

    qs = json.load(open(a.queries))
    real, rand = qs['real'], qs['random']
    Qr = embed(real, os.path.join(a.dir, 'qreal.npy'))
    Qx = embed(rand, os.path.join(a.dir, 'qrand.npy'))

    def run(Q, texts):
        out = []
        for i in range(Q.shape[0]):
            cs = C @ Q[i]
            top = np.argsort(-cs)[:a.nprobe]
            cand_ids, cand_sims = [], []
            for j in top:
                ids, V = shard(int(j))
                s = V @ Q[i]
                cand_ids.append(ids); cand_sims.append(s)
            ids = np.concatenate(cand_ids); s = np.concatenate(cand_sims)
            o = np.argsort(-s)[:a.topk]
            s1 = float(s[o[0]]); s2 = float(s[o[1]]) if len(o) > 1 else 0.0
            out.append({'q': texts[i], 's1': round(s1, 4), 's2': round(s2, 4),
                        'margin': round(s1 - s2, 4),
                        'top1_id': int(ids[o[0]]),
                        'top1': id2name.get(int(ids[o[0]]), ''),
                        'lit': literal_ok(texts[i], id2name.get(int(ids[o[0]]), '')),
                        'top5': [id2name.get(int(ids[j]), '') for j in o]})
        return out

    R = run(Qr, real); X = run(Qx, rand)

    def stats(rows, label):
        s1 = np.array([r['s1'] for r in rows]); m = np.array([r['margin'] for r in rows])
        lit = np.array([r['lit'] for r in rows])
        pass_margin = m < 0.03
        both = pass_margin & lit
        return {'set': label, 'n': len(rows),
                's1_mean': round(float(s1.mean()), 4), 's1_p10': round(float(np.percentile(s1, 10)), 4),
                's1_p50': round(float(np.percentile(s1, 50)), 4), 's1_p90': round(float(np.percentile(s1, 90)), 4),
                'margin_mean': round(float(m.mean()), 4), 'margin_p50': round(float(np.percentile(m, 50)), 4),
                'margin_lt_003': int(pass_margin.sum()), 'literal_ok': int(lit.sum()),
                'gate_pass': int(both.sum()), 'gate_pass_pct': round(100.0 * both.mean(), 1)}

    res = {'manifest': {kk: man[kk] for kk in ('k', 'dims', 'n', 'scale', 'cap')},
           'stats': [stats(R, 'real500'), stats(X, 'random200')],
           'rows_real': R, 'rows_random': X}
    json.dump(res, open(a.out, 'w'), ensure_ascii=False, indent=1)
    print(json.dumps(res['stats'], ensure_ascii=False, indent=1))


if __name__ == '__main__':
    main()
