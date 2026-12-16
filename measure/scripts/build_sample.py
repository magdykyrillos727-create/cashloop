import json, glob, random, collections, re
prods = {}
for f in glob.glob('/tmp/cl/data/p/*.json'):
    prods.update({int(k): v for k, v in json.load(open(f)).items()})
Q = json.load(open('/tmp/cl/questions.json'))
aliases = json.load(open('/tmp/cl/pilot/aliases.json'))

picked = {}
def add(pid, why):
    if pid in prods and pid not in picked:
        picked[pid] = why

for q in Q:
    if q.get('exp_id'): add(q['exp_id'], 'expected answer')
for a in aliases: add(int(a['p']), 'has alias row')

def first_tokens(name):
    w = re.sub(r'[^\w\u0621-\u064A0-9 ]', ' ', (name or '').lower()).split()
    return [x for x in w if len(x) >= 3 and not x.startswith('ال')][:1]
by_first = collections.defaultdict(list)
for pid, p in prods.items():
    for t in first_tokens(p.get('name_ar')):
        by_first[t].append(pid)
for q in Q:
    if not q.get('exp_id'): continue
    p = prods.get(q['exp_id'])
    if not p: continue
    for t in first_tokens(p.get('name_ar')):
        n = 0
        for pid in by_first[t]:
            if n >= 4: break
            if pid not in picked and prods[pid]['merchant_id'] == p['merchant_id']:
                add(pid, 'same brand as an expected answer'); n += 1

rnd = random.Random(20261216)
strata = collections.defaultdict(list)
for pid, p in prods.items():
    if pid in picked: continue
    if p['merchant_id'] in (7, 8): continue
    strata[(p['merchant_id'], p.get('category') or '')].append(pid)
TARGET = 500
quota = {3: 0.42, 1: 0.44, 4: 0.08, 9: 0.06}
need = TARGET - len(picked)
for m, share in quota.items():
    want = int(need * share)
    keys = [k for k in strata if k[0] == m]
    got = 0
    idx = {k: 0 for k in keys}
    for k in keys: rnd.shuffle(strata[k])
    while got < want:
        moved = False
        for k in keys:
            if got >= want: break
            if idx[k] < len(strata[k]):
                add(strata[k][idx[k]], 'spread sample'); idx[k] += 1; got += 1; moved = True
        if not moved: break
for k in sorted(strata):
    for pid in strata[k]:
        if len(picked) >= TARGET: break
        add(pid, 'top-up sample')
    if len(picked) >= TARGET: break

sample = [dict(prods[pid], _why=picked[pid]) for pid in picked]
json.dump(sample, open('/tmp/cl/pilot/sample500.json', 'w'), ensure_ascii=False, indent=1)
c = collections.Counter((s['merchant_id'], s.get('category') or '') for s in sample)
print('sample size', len(sample))
print('by merchant', collections.Counter(s['merchant_id'] for s in sample))
print('reasons', collections.Counter(s['_why'] for s in sample))
print('categories', len(c))
for k, v in sorted(c.items())[:30]: print('  ', k, v)
