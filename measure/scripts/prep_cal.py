"""Ranking-level calibration on the design set: alpha for RRF, and how much a vector rescue can add.
No decision thresholds are invented: the comparison is top-1 and top-20 accuracy plus the rescue gain."""
import json, os, time, collections, bisect, urllib.request, sys, re
sys.path.insert(0,'/tmp/cl/pilot')
import numpy as np
from qnorm import parse, normalise
from ts_measure import create, import_rows, HOST, KEY
from brandmod import brand, words, allrows
OUT='/workspace/cl_prep'
ids=json.load(open(OUT+'/ids.json'))
pos={i:k for k,i in enumerate(ids)}
V={'1024':np.load(OUT+'/V1024.npy'),'256t':np.load(OUT+'/V256trunc.npy'),'256p':np.load(OUT+'/V256pca.npy')}
mu=np.load(OUT+'/pca_mean.npy'); P=np.load(OUT+'/pca_comp.npy')
cache=json.load(open(OUT+'/pipeline_cache.json'))
SIB=cache['sib']; pipe=cache['cache']
removed=set()
for line in open('/downloads/dedup_removed.tsv').read().strip().split('\n')[1:]: removed.add(line.split('\t')[0])
for line in open('/downloads/deleted_meaningless.tsv').read().strip().split('\n')[1:]: removed.add(line.split('\t')[0])
served=[r for r in allrows if str(r['id']) not in removed]
W=json.load(open('/tmp/cl/pilot/writings_killed.json'))
docs=[]
for r in served:
    p=parse(r.get('name_ar') or '')
    docs.append(dict(id=str(r['id']),name_ar=r.get('name_ar') or '',name_en=r.get('name_en') or '',
        brand_key=brand(r.get('name_ar') or ''),strength=p['strength'],form=p['form'],pack=p.get('pack') or '',
        category=r.get('category') or '',merchant_id=r['merchant_id'],price=r.get('price_cents') or 0,
        in_stock=1 if r.get('in_stock') else 0,writings=[x for x in W.get(str(r['id']),[]) if x][:16]))
schema={'name':'gD','fields':[{'name':'name_ar','type':'string'},{'name':'name_en','type':'string'},
  {'name':'brand_key','type':'string','facet':True},{'name':'strength','type':'string'},{'name':'form','type':'string'},
  {'name':'pack','type':'string'},{'name':'category','type':'string'},{'name':'merchant_id','type':'int32'},
  {'name':'price','type':'int32'},{'name':'in_stock','type':'int32'},{'name':'writings','type':'string[]'}]}
for a in range(30):
    try:
        create('gD',schema); break
    except Exception: time.sleep(1)
ok=0
for i in range(0,len(docs),2000): ok+=import_rows('gD',docs[i:i+2000])[0]
bybrand=collections.defaultdict(list)
for r in served:
    b=brand(r.get('name_ar') or '')
    if b: bybrand[b].append(r)
BRANDS=sorted(bybrand); ALPHA=sorted({c for t in BRANDS for c in t})
def lev1(t):
    out={t}
    for i in range(len(t)): out.add(t[:i]+t[i+1:])
    for i in range(len(t)):
        for c in ALPHA:
            if c!=t[i]: out.add(t[:i]+c+t[i+1:])
    for i in range(len(t)+1):
        for c in ALPHA: out.add(t[:i]+c+t[i:])
    return out
def sp(t,minb=4,minc=4):
    out=set()
    if len(t)>=minb:
        for i in range(minb,len(t)+1):
            if t[:i] in bybrand: out.add(t[:i])
    if len(t)>=minc:
        lo=bisect.bisect_left(BRANDS,t)
        for b in BRANDS[lo:lo+200]:
            if not b.startswith(t): break
            if b!=t: out.add(b)
    return out
def cands(q):
    for T in words(q)[:3]:
        if len(T)<4: continue
        if T in bybrand: return [T]
        hit=[b for b in lev1(T) if b in bybrand]
        if hit: return hit[:8]
        s=list(sp(T))
        if s: return s[:8]
    return []
def qq(body):
    r=urllib.request.Request(HOST+'/multi_search',data=json.dumps({'searches':[body]}).encode(),method='POST',
        headers={'X-TYPESENSE-API-KEY':KEY,'Content-Type':'application/json'})
    with urllib.request.urlopen(r,timeout=60) as resp: return json.loads(resp.read().decode())['results'][0]
F='id,brand_key,strength,form,pack,merchant_id,price,in_stock,text_match'
BASE={'collection':'gD','query_by':'name_ar,name_en','prefix':False,'per_page':50,'include_fields':F}
def conv(r):
    return [dict(id=str(h['document']['id']),brand=h['document'].get('brand_key',''),strength=h['document'].get('strength',''),
                 form=h['document'].get('form',''),pack=h['document'].get('pack',''),merchant=h['document'].get('merchant_id'),
                 price=h['document'].get('price',0),stock=h['document'].get('in_stock',0),score=float(h.get('text_match') or 0))
            for h in r.get('hits',[])]
def raw(text): return conv(qq(dict(BASE,q=text,query_by='name_ar,name_en,writings',query_by_weights='10,6,6')))
def known(text):
    k=set()
    for T in words(text)[:4]:
        if len(T)>=4:
            k.add(T); k|={b for b in lev1(T) if b in bybrand}; k|=sp(T)
    return k
def pipeline(text):
    h=raw(text)
    if not (h and h[0]['brand'] in known(text)):
        c=cands(text)
        if c: h=conv(qq(dict(BASE,q=' '.join(c),query_by='name_ar',filter_by='brand_key:=['+','.join(c)+']')))
    q=parse(text)['strength']
    if q:
        qs=set(q.split('+'))
        f=[y for y in h if y['strength'] and set(y['strength'].split('+'))&qs]
        if f: h=f
    state='pick'
    if not h: state='notfound'
    elif len(h)>=2 and h[0]['score']>0 and (h[0]['score']-h[1]['score'])/h[0]['score']==0: state='ask'
    return dict(state=state,cards=h[:2],top20=[y['id'] for y in h[:20]],top1=h[0]['id'] if h else None)
def vq(v,kind):
    v=v.astype(np.float32)
    if kind=='256t': return (v[:256]/max(1e-9,np.linalg.norm(v[:256])))
    if kind=='256p':
        x=(v-mu[0])@P; return x/max(1e-9,np.linalg.norm(x))
    return v/max(1e-9,np.linalg.norm(v))
Q=json.load(open('/tmp/cl/pilot/qvecs.json'))
qs=[x for x in json.load(open('/tmp/cl/questions.json')) if x.get('exp_id')]
pairs=[(x['q'],np.array(Q[x['q']],dtype=np.float32),SIB.get(str(x['exp_id']),str(x['exp_id']))) for x in qs
       if x['q'] in Q and SIB.get(str(x['exp_id']),str(x['exp_id'])) in pos]
print('design questions: %d'%len(pairs))
print('\ndesign set, ranking level (no decision layer):')
cur1=cur20=0
rows=[]
for text,v,e in pairs:
    d=pipeline(text)
    if d['top1']==e: cur1+=1
    if e in d['top20']: cur20+=1
    rows.append((text,v,e,d))
print('   current chain      top1 %2d/%d (%.1f%%) · top20 %2d/%d (%.1f%%)'%(cur1,len(pairs),100*cur1/len(pairs),cur20,len(pairs),100*cur20/len(pairs)))
for kind,mat in V.items():
    v1=v20=0
    for text,v,e,d in rows:
        sc=mat@vq(v,kind); order=np.argsort(-sc)[:20]; vids=[ids[o] for o in order]
        if vids[0]==e: v1+=1
        if e in vids: v20+=1
    print('   vector only %-6s top1 %2d/%d (%.1f%%) · top20 %2d/%d (%.1f%%)'%(kind,v1,len(pairs),100*v1/len(pairs),v20,len(pairs),100*v20/len(pairs)))
def rrf(a,b,alpha,k=60):
    s=collections.defaultdict(float)
    for r,i in enumerate(a): s[i]+=1.0/(k+r+1)
    for r,i in enumerate(b): s[i]+=alpha/(k+r+1)
    return [i for i,_ in sorted(s.items(),key=lambda kv:-kv[1])]
print('\nRRF fusion, top1 and top20, alpha chosen here and then frozen:')
for kind,mat in V.items():
    for alpha in (0.3,0.5,1.0):
        f1=f20=0
        for text,v,e,d in rows:
            sc=mat@vq(v,kind); vids=[ids[o] for o in np.argsort(-sc)[:50]]
            fused=rrf(d['top20'],vids,alpha)
            if fused[0]==e: f1+=1
            if e in fused[:20]: f20+=1
        print('   %-6s alpha %.1f  top1 %2d/%d (%.1f%%) · top20 %2d/%d (%.1f%%)'%(kind,alpha,f1,len(pairs),100*f1/len(pairs),f20,len(pairs),100*f20/len(pairs)))
print('\nrescue only, on the design set: how many of the current pipeline failures would the vector have fixed')
for kind,mat in V.items():
    fixed=0; miss=0
    for text,v,e,d in rows:
        failed = d['state']=='notfound' or (d['state']=='ask' and e not in [c['id'] for c in d['cards']]) or (d['state']=='pick' and d['top1']!=e)
        if not failed: continue
        sc=mat@vq(v,kind); order=np.argsort(-sc)[:20]; vids=[ids[o] for o in order]
        if vids[0]==e: fixed+=1
        elif e in vids: miss+=1
    print('   %-6s would fix %d outright, would put the right product in the vector top20 for %d more'%(kind,fixed,miss))
print('\ntotal %.0f s'%(time.time()))
