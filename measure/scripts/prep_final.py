"""Prepare everything for the vector run: variants on disk, cached current-pipeline decisions,
and alpha/threshold calibration on the design set."""
import json, os, time, random, collections, bisect, urllib.request, sys, re
sys.path.insert(0,'/tmp/cl/pilot')
import numpy as np
import phon_key
from qnorm import parse, normalise
from ts_measure import create, import_rows, HOST, KEY
from brandmod import brand, words, allrows

OUT='/workspace/cl_prep'
os.makedirs(OUT,exist_ok=True)
t0=time.time()
raw=json.load(open('/tmp/cl/pilot/embeddings.json'))
W=json.load(open('/tmp/cl/pilot/writings_killed.json'))
removed=set()
for line in open('/downloads/dedup_removed.tsv').read().strip().split('\n')[1:]: removed.add(line.split('\t')[0])
for line in open('/downloads/deleted_meaningless.tsv').read().strip().split('\n')[1:]: removed.add(line.split('\t')[0])
served=[r for r in allrows if str(r['id']) not in removed]
ids=[str(r['id']) for r in served if str(r['id']) in raw]
M=np.array([raw[i] for i in ids],dtype=np.float32)
def norm(X):
    n=np.linalg.norm(X,axis=1,keepdims=True); n[n==0]=1; return X/n
M=norm(M)
mu=M.mean(axis=0,keepdims=True); X=M-mu
C=(X.T@X)/len(X); w,Vc=np.linalg.eigh(C); order=np.argsort(w)[::-1][:256]; P=Vc[:,order]
V256p=norm((X@P).astype(np.float32))
np.save(OUT+'/V1024.npy',M); np.save(OUT+'/V256trunc.npy',norm(M[:,:256].copy())); np.save(OUT+'/V256pca.npy',V256p)
np.save(OUT+'/pca_mean.npy',mu); np.save(OUT+'/pca_comp.npy',P)
json.dump(ids,open(OUT+'/ids.json','w'))
print('variants saved: %d rows · 1024 %.1f MB · 256 %.1f MB · pca keeps %.1f%% variance (%.0f s)'%(
    len(ids),M.nbytes/1e6,V256p.nbytes/1e6,100*w[order].sum()/w.sum(),time.time()-t0))

docs=[]
for r in served:
    p=parse(r.get('name_ar') or '')
    docs.append(dict(id=str(r['id']),name_ar=r.get('name_ar') or '',name_en=r.get('name_en') or '',
        brand_key=brand(r.get('name_ar') or ''),strength=p['strength'],form=p['form'],pack=p.get('pack') or '',
        category=r.get('category') or '',merchant_id=r['merchant_id'],price=r.get('price_cents') or 0,
        in_stock=1 if r.get('in_stock') else 0,writings=[x for x in W.get(str(r['id']),[]) if x][:16]))
schema={'name':'gC','fields':[{'name':'name_ar','type':'string'},{'name':'name_en','type':'string'},
  {'name':'brand_key','type':'string','facet':True},{'name':'strength','type':'string'},{'name':'form','type':'string'},
  {'name':'pack','type':'string'},{'name':'category','type':'string'},{'name':'merchant_id','type':'int32'},
  {'name':'price','type':'int32'},{'name':'in_stock','type':'int32'},{'name':'writings','type':'string[]'}]}
for a in range(30):
    try:
        create('gC',schema); break
    except Exception: time.sleep(1)
ok=0
for i in range(0,len(docs),2000): ok+=import_rows('gC',docs[i:i+2000])[0]
print('indexed %d (%.0f s)'%(ok,time.time()-t0))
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
BASE={'collection':'gC','query_by':'name_ar,name_en','prefix':False,'per_page':50,'include_fields':F}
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
    state='pick'; 
    if not h: state='notfound'
    elif len(h)>=2 and h[0]['score']>0 and (h[0]['score']-h[1]['score'])/h[0]['score']==0: state='ask'
    return dict(state=state,cards=h[:2],top20=[y['id'] for y in h[:20]])
byid={str(r['id']):r for r in allrows}
SIB={}
groups=collections.defaultdict(list)
PACK=re.compile(r'(\d+)\s*(قرص|اقراص|كبسولة|كبسولات|كيس|اكياس|أكياس|امبول|امبولات|فيال|شريط|قطعة|قطعه|اقلام|سرنجة|سرنجات|باتشات)')
def pack_of(nm):
    m=PACK.search(nm or ''); return normalise(m.group(0)) if m else ''
for r in allrows:
    nm=r.get('name_ar') or ''; p=parse(nm)
    groups[(normalise(nm),normalise(p['strength']),normalise(p['form']),pack_of(nm))].append(r)
for k,v in groups.items():
    if len(v)>1 and len({r['merchant_id'] for r in v})==1 and (v[0].get('category') or '').startswith('أدوي'):
        keep=sorted(v,key=lambda r:(r.get('price_cents') or 0))[0]
        for r in v: SIB[str(r['id'])]=str(keep['id'])
HO=json.load(open('/tmp/cl/pilot/heldout.json'))
corp=[('clean',x['exp_id'],x['q']) for x in HO['clean']]+[('mut',x['exp_id'],x['q']) for x in HO['mutated']]
cache={}
st=collections.Counter()
for split,exp,text in corp:
    d=pipeline(text); cache[text]=d
    e=SIB.get(str(exp),str(exp)); ids_c=[c['id'] for c in d['cards']]
    if d['state']=='pick':
        st['auto']+=1
        st['auto correct' if ids_c and ids_c[0]==e else 'auto wrong']+=1
    elif d['state']=='notfound': st['notfound']+=1
    else:
        st['ask']+=1
        if e in ids_c:
            a,b=d['cards'][0],d['cards'][1] if len(d['cards'])>1 else None
            if b and (a['merchant']!=b['merchant'] or (a['strength'],a['form'],a['pack'])!=(b['strength'],b['form'],b['pack'])): st['ask answerable']+=1
            else: st['ask not distinguishable']+=1
        else: st['ask -> notfound']+=1
json.dump(dict(cache=cache,sib=SIB),open(OUT+'/pipeline_cache.json','w'))
print('current pipeline cached:', dict(st), '(%.0f s)'%(time.time()-t0))
correct=st['auto correct']+st['ask answerable']
print('reference: correct %d/%d = %.1f%% · notfound %d · silent wrong %d'%(correct,len(corp),100*correct/len(corp),
      st['notfound']+st['ask -> notfound'],st['auto wrong']))
# alpha calibration on the design set
Q=json.load(open('/tmp/cl/pilot/qvecs.json'))
qs=[x for x in json.load(open('/tmp/cl/questions.json')) if x.get('exp_id')]
pairs=[(x['q'],np.array(Q[x['q']],dtype=np.float32),str(x['exp_id'])) for x in qs if x['q'] in Q and SIB.get(str(x['exp_id']),str(x['exp_id'])) in set(ids)]
print('\ndesign-set questions for calibration: %d'%len(pairs))
def vq(v,kind):
    v=v.astype(np.float32)
    if kind=='256t': v=norm(v[:256].reshape(1,-1))[0]
    elif kind=='256p': v=norm(((v-mu[0])@P).reshape(1,-1))[0]
    else: v=norm(v.reshape(1,-1))[0]
    return v
mats={'1024':M,'256t':np.load(OUT+'/V256trunc.npy'),'256p':V256p}
idpos={i:k for k,i in enumerate(ids)}
def rrf(a,av,b,bv,k=60,alpha=1.0):
    s=collections.defaultdict(float)
    for r,i in enumerate(a): s[i]+=av/(k+r+1)
    for r,i in enumerate(b): s[i]+=alpha*bv/(k+r+1)
    return sorted(s.items(),key=lambda kv:-kv[1])
for kind,mat in mats.items():
    for alpha in (0.3,0.5,1.0):
        c=collections.Counter()
        for text,v,e in pairs:
            cur=pipeline(text)
            vec=vq(v,kind); sc=mat@vec; order=np.argsort(-sc)[:50]
            vids=[ids[o] for o in order]
            fused=rrf(cur['top20'],1.0,vids,1.0,alpha=alpha)
            top=[i for i,_ in fused][:2]
            if not top: c['notfound']+=1
            elif len(top)>1: c['ask']+=1; c['ask answerable' if e in top else 'ask -> notfound']+=1
            else: c['pick']+=1; c['pick correct' if top[0]==e else 'pick wrong']+=1
        print('   design %s alpha %.1f -> pick %d (correct %d) · ask %d (answerable %d) · notfound %d'%(
            kind,alpha,c['pick'],c['pick correct'],c['ask'],c['ask answerable'],c['notfound']))
print('done %.0f s'%(time.time()-t0))
