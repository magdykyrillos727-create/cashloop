"""Independent verification of the phonetic key. Shares no code with test_phon.py: different generator,
different mutation rules, different seed, different variant count. Only the key function is imported."""
import json, random, collections
from phon_key import key_of
random.seed(2026)
ACOUSTIC=[('س','ص'),('د','ض'),('ت','ط'),('ك','ق'),('ه','ح'),('ز','س'),('ذ','د'),('ث','ت'),
          ('غ','ق'),('خ','ح'),('ع','ء'),('ب','م'),('ر','ل'),('ف','ث'),('ن','ل')]
def rec_word(w):
    if not w: return w
    out=list(w)
    kind=random.choice(['acoustic','acoustic','boundary_split','initial_drop','tamarbuta','clip_final','vowel_drop','geminate','ya_alef'])
    if kind=='acoustic':
        idx=[i for i,c in enumerate(out) if any(c in p for p in ACOUSTIC)]
        if idx:
            i=random.choice(idx)
            for a,b in ACOUSTIC:
                if out[i]==a: out[i]=b; break
                if out[i]==b: out[i]=a; break
    elif kind=='boundary_split':
        if len(out)>4:
            i=random.randrange(2,len(out)-1); out.insert(i,' ')
    elif kind=='initial_drop':
        if out[0] in 'اأإآ': out=out[1:]
    elif kind=='tamarbuta':
        out[-1]='ه' if out[-1]=='ة' else ('ة' if out[-1]=='ه' else out[-1])
    elif kind=='clip_final':
        if len(out)>3: out=out[:-1]
    elif kind=='vowel_drop':
        idx=[i for i,c in enumerate(out) if c in 'اوي' and i>0]
        if idx: del out[random.choice(idx)]
    elif kind=='geminate':
        i=random.randrange(len(out)); out.insert(i,out[i])
    elif kind=='ya_alef':
        out=[('ى' if c=='ي' else ('ي' if c=='ى' else c)) for c in out]
    return ''.join(out)
def variant(raw):
    toks=raw.split()
    if len(toks)>1 and random.random()<0.35:
        i=random.randrange(len(toks)-1); toks[i:i+2]=[toks[i]+toks[i+1]]
    i=random.randrange(len(toks)); toks[i]=rec_word(toks[i])
    return ' '.join(toks)
sample=[r for r in json.load(open('/tmp/cl/pilot/sample500.json')) if (r.get('category') or '').startswith('أدوي')]
byform=collections.defaultdict(list)
for r in sample: byform[key_of(r['name_ar'])['form'] or '(none)'].append(r)
picked=[]
for f in sorted(byform,key=lambda f:-len(byform[f])): picked+=byform[f]
picked=picked[:100]
idx=collections.defaultdict(list)
for r in picked: idx[key_of(r['name_ar'])['key']].append(r)
print('independent generator · names %d · 8 variants each · seed 2026'%len(picked))
res=[]
for r in picked:
    for _ in range(8):
        v=variant(r['name_ar']); vk=key_of(v)['key']; cands=idx.get(vk,[])
        right=any(c['id']==r['id'] for c in cands)
        res.append(dict(name=r['name_ar'],variant=v,key=vk,right=right,n=len(cands),
                        wrong=(not right) and len(cands)>0,nothing=len(cands)==0))
tot=len(res)
print('\nvariants %d'%tot)
print('  recovered to the right product  %d (%.1f%%)'%(sum(1 for x in res if x['right']),100*sum(1 for x in res if x['right'])/tot))
print('  landed on a different drug only %d'%sum(1 for x in res if x['wrong']))
print('  matched nothing                 %d'%sum(1 for x in res if x['nothing']))
print('  recovered but key also matched another row: %d'%sum(1 for x in res if x['right'] and x['n']>1))
w=[x for x in res if x['wrong']]
if w:
    print('\nwrong-drug cases:')
    for x in w[:12]: print('   %-42s -> %s'%(x['variant'][:40],' / '.join(c['name_ar'][:30] for c in idx[x['key']])[:60]))
print('\nEXACT-KEY COLLISIONS AMONG THE %d REAL NAMES'%len(picked))
for k,group in sorted(idx.items(),key=lambda kv:-len(kv[1])):
    if len(group)<2: continue
    print('\n key %s (%d rows)'%(k,len(group)))
    for r in group:
        kk=key_of(r['name_ar'])
        print('    %-50s | strength=%-12s form=%-8s pack=%s'%(r['name_ar'][:48],kk['strength'] or '-',kk['form'] or '-',kk['pack'] or '-'))
    for i in range(len(group)):
        for j in range(i+1,len(group)):
            a,b=key_of(group[i]['name_ar']),key_of(group[j]['name_ar'])
            ss,sf,sp=a['strength']==b['strength'],a['form']==b['form'],a['pack']==b['pack']
            v='AMBIGUOUS at the same strength' if (ss and sf and sp) else ('pack only' if (ss and sf) else ('form' if ss else 'strength'))
            print('      %s ⟷ %s : %s'%(group[i]['name_ar'][:30],group[j]['name_ar'][:30],v))
