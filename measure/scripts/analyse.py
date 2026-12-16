import json, re, collections
def norm(s):
    s=str(s or '').lower()
    s=re.sub(r'[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]','',s)
    s=re.sub(r'[\u0623\u0625\u0622\u0671]','\u0627',s)
    s=s.replace('\u0649','\u064A').replace('\u0629','\u0647').replace('\u0624','\u0648').replace('\u0626','\u064A').replace('\u0686','\u062C')
    return re.sub(r'[^\w\u0621-\u064A0-9]+',' ',s).strip()
Q={q['q']:q for q in json.load(open('/tmp/cl/questions.json'))}
C={r['q']:r for r in json.load(open('/tmp/cl/results.json'))}
RAW={r['q']:r for r in json.load(open('/tmp/cl/pilot/f_raw.json'))}
ENR={r['q']:r for r in json.load(open('/tmp/cl/pilot/f_enr.json'))}
PURE={r['q']:r for r in json.load(open('/tmp/cl/pilot/v4_pure.json'))}
HYB={r['q']:r for r in json.load(open('/tmp/cl/pilot/v4_hybrid.json'))}
cat={}
for f in __import__('glob').glob('/tmp/cl/data/p/*.json'):
    for k,v in json.load(open(f)).items(): cat[int(k)]=v
tgt=[q for q in Q if Q[q].get('exp_id')]
N=len(tgt)
def st(D,key='rank'):
    r=[D[q][key] for q in tgt if D[q].get(key)]
    return dict(one=sum(1 for q in tgt if D[q][key]==1), t3=sum(1 for q in tgt if D[q][key] and D[q][key]<=3),
                t5=sum(1 for q in tgt if D[q][key] and D[q][key]<=5), in20=len(r),
                mean=sum(r)/len(r) if r else 0)
cols={'current':{q:{'rank':C[q]['exp_rank']} for q in Q},
      'ts_raw':{q:{'rank':RAW[q]['rank']} for q in Q},
      'ts_enriched':{q:{'rank':ENR[q]['rank']} for q in Q},
      'pure':PURE,'hybrid':HYB}
print('denominator: %d questions of 100 with a real expected product' % N)
for k,v in cols.items():
    s=st(v); print('  %-12s #1 %2d · top3 %2d · top5 %2d · in20 %2d/%d · mean %.2f' % (k,s['one'],s['t3'],s['t5'],s['in20'],N,s['mean']))

resc_raw=[q for q in tgt if not RAW[q]['rank'] and HYB[q]['rank']]
resc_enr=[q for q in tgt if not ENR[q]['rank'] and HYB[q]['rank']]
lost_enr=[q for q in tgt if ENR[q]['rank'] and not HYB[q]['rank']]
print('\nhybrid rescues of the 52 raw misses:', len(resc_raw), resc_raw)
print('hybrid rescues of the 44 enriched misses:', len(resc_enr))
print('enriched hits that hybrid loses:', len(lost_enr), lost_enr)

# attribute-error classification for hybrid misses
def nums(s): return set(re.findall(r'\d+', norm(s)))
attrib=collections.Counter(); examples=collections.defaultdict(list)
for q in tgt:
    if HYB[q]['rank']: continue
    exp=cat[int(Q[q]['exp_id'])]; en=norm(exp.get('name_ar'))
    ebrand=(en.split() or [''])[0]; enum=nums(exp.get('name_ar'))
    verdict='plain miss'
    for rid,nm in zip(HYB[q]['ids'][:5], HYB[q]['names'][:5]):
        rn=norm(nm); rbrand=(rn.split() or [''])[0]
        if rbrand==ebrand and rbrand:
            verdict='same brand, different variant' if nums(nm)!=enum else 'same brand, other row'
            break
        if cat[int(rid)].get('category')==exp.get('category') and set(rn.split())&set(en.split()):
            verdict='same shelf and type, other brand'
    attrib[verdict]+=1
    if len(examples[verdict])<4: examples[verdict].append((q, HYB[q]['names'][0][:50] if HYB[q]['names'] else ''))
print('\nattribute analysis on hybrid misses (%d):' % sum(attrib.values()))
for k,v in attrib.most_common(): print('  %-32s %d  %s' % (k,v,examples[k]))
json.dump({'cols':{k:st(v) for k,v in cols.items()},'resc_raw':resc_raw,'resc_enr':resc_enr,
           'lost_enr':lost_enr,'attrib':dict(attrib)}, open('/tmp/cl/pilot/analysis.json','w'), ensure_ascii=False, indent=1)
