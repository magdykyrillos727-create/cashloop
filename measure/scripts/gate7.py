"""Final: writings with the clip/split killer, full-catalogue index, held-out measurement."""
import json, sys, random, collections, bisect, re, urllib.request, time, os
sys.path.insert(0,'/tmp/cl/pilot')
import phon_key
from qnorm import parse, normalise
from ts_measure import create, import_rows, HOST, KEY
from brandmod import brand, words, allrows, FORMS

FP={'بخاخ':'بخاخه','بخاخه':'بخاخ','قطره':'قطرة','قطرة':'قطره','قطرات':'قطرة','فيال':'فيال',
    'امبول':'امبولات','امبولات':'امبول','تحاميل':'تحميله','تحميله':'تحاميل','كبسوله':'كبسولات',
    'كبسولات':'كبسوله','اقراص':'قرص','قرص':'اقراص','لبوس':'لبوسه','لبوسه':'لبوس','اكياس':'كيس',
    'كيس':'اكياس','محلول':'محلول','معلق':'معلق','فوار':'فوار','سبراي':'سبراي','جل':'جل','نقط':'قطره'}
N_KILL=20
def folds(t):
    out=[]
    for a,b in (('ا','أ'),('ا','إ')):
        if a in t: out.append(t.replace(a,b))
    if t.endswith('ه'): out.append(t[:-1]+'ة')
    if 'ي' in t: out.append(t.replace('ي','ى'))
    return out
def posfolds(t):
    out=[]
    for i,c in enumerate(t):
        if c=='ا': out.append(t[:i]+'أ'+t[i+1:]); out.append(t[:i]+'إ'+t[i+1:])
        elif c=='ي': out.append(t[:i]+'ى'+t[i+1:])
        elif c=='ه' and i==len(t)-1: out.append(t[:i]+'ة')
    return out
def candidates(name):
    """safe routes only; the other writing of the form is dropped; clips and splits returned separately"""
    p=parse(name); B=brand(name); toks=words(name)
    fw=[t for t in toks if t in FORMS]; F=fw[0] if fw else ''
    S=p['strength'].split('+')[0]
    raw=''
    for t in toks:
        if t[:1].isdigit() and t!=S: raw=t; break
    main=[]; risky=[]
    if B:
        main.append((B,'brand'))
        if F:
            main.append(('%s %s'%(F,B),'form+brand'))
            main.append(('%s %s'%(B,F),'brand+form'))
        if S:
            main.append(('%s %s'%(B,S),'brand+strength'))
            main.append(('%s%s'%(B,S),'brandstrength'))
            if F: main.append(('%s %s %s'%(F,B,S),'form+brand+strength'))
        if raw and raw!=S: main.append(('%s %s'%(B,raw),'brand+printed strength'))
        if len(B)>=6:
            m=len(B)//2
            risky.append(('%s %s'%(B[:m],B[m:]),'split'))
            risky.append((B[:4],'clip'))
        for v in folds(B): main.append((v,'brand fold'))
        for v in posfolds(B): main.append((v,'brand fold pos'))
    if S: main.append((' '.join(t for t in toks if t!=S),'name minus strength'))
    if F: main.append((' '.join(t for t in toks if t!=F),'name minus form'))
    for v in folds(name): main.append((v,'name fold'))
    for v in posfolds(name): main.append((v,'name fold pos'))
    return main,risky
drugrows=[r for r in allrows if (r.get('category') or '').startswith('أدوي')]
# document frequency over the risky routes only, then kill the frequent ones
df=collections.Counter()
for r in drugrows:
    _,risky=candidates(r.get('name_ar') or '')
    for w,_ in risky: df[w]+=1
killed=0; kept_risky=0
W={}
for r in drugrows:
    main,risky=candidates(r.get('name_ar') or '')
    ws=[]
    for w,_ in main+risky:
        if not w or w in ws: continue
        if w in df and df[w]>N_KILL:
            killed+=1 if w not in ws else 0
            continue
        ws.append(w)
    for w,_ in risky:
        if w in ws: kept_risky+=1
    W[str(r['id'])]=ws[:16]
n=[len(v) for v in W.values()]
print('writings, safe routes, form-other dropped, clip/split killed above df %d:'%N_KILL)
print('  min %d · mean %.2f · max %d · rows below 10: %d'%(min(n),sum(n)/len(n),max(n),sum(1 for x in n if x<10)))
print('  clip/split writings dropped: %d · kept: %d'%(killed,kept_risky))
dist=collections.Counter(n); print('  distribution:', sorted(dist.items()))
# ---- index on the full catalogue
docs=[]
for r in allrows:
    p=parse(r.get('name_ar') or '')
    docs.append(dict(id=str(r['id']),name_ar=r.get('name_ar') or '',name_en=r.get('name_en') or '',
        brand_key=brand(r.get('name_ar') or ''),strength=p['strength'],form=p['form'],category=r.get('category') or '',
        merchant_id=r['merchant_id'],price=r.get('price_cents') or 0,in_stock=1 if r.get('in_stock') else 0,
        writings=W.get(str(r['id']),[])))
schema={'name':'g7','fields':[{'name':'name_ar','type':'string'},{'name':'name_en','type':'string'},
  {'name':'brand_key','type':'string','facet':True},{'name':'strength','type':'string'},{'name':'form','type':'string'},
  {'name':'category','type':'string'},{'name':'merchant_id','type':'int32'},{'name':'price','type':'int32'},
  {'name':'in_stock','type':'int32'},{'name':'writings','type':'string[]'}]}
for a in range(30):
    try:
        create('g7',schema); break
    except Exception: time.sleep(1)
t0=time.time(); ok=0
for i in range(0,len(docs),2000): ok+=import_rows('g7',docs[i:i+2000])[0]
build_s=time.time()-t0
size=0
for root,dirs,files in os.walk('/tmp/tsdata12'):
    for f in files: size+=os.path.getsize(os.path.join(root,f))
print('\nindex: %d documents imported in %.1f s · data dir %.1f MB'%(ok,build_s,size/1e6))
# ---- measurement
g=open('/tmp/cl/pilot/verify_phon.py').read()
gen=g.split("sample=[")[0].split('from phon_key import key_of')[1]
ns={'json':json,'random':random,'collections':collections,'key_of':phon_key.key_of}
exec(gen,ns); variant=ns['variant']
bybrand=collections.defaultdict(list)
for r in allrows:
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
BASE={'collection':'g7','query_by':'name_ar,name_en','prefix':False,'per_page':120}
def hits(text,column):
    if column=='baseline': body=dict(BASE,q=text)
    elif column=='writings': body=dict(BASE,q=text,query_by='name_ar,name_en,writings',query_by_weights='10,6,6')
    else:
        first=hits(text,'writings')
        known=set()
        for T in words(text)[:4]:
            if len(T)>=4:
                known.add(T); known|={b for b in lev1(T) if b in bybrand}; known|=sp(T)
        if first and first[0][1] in known: return first
        c=cands(text)
        if not c: return first
        body=dict(BASE,q=' '.join(c),query_by='name_ar',filter_by='brand_key:=['+','.join(c)+']')
    r=qq(body)
    return [(str(h['document']['id']),h['document'].get('brand_key',''),h['document'].get('strength',''),
             h['document'].get('form',''),h['document'].get('category','')) for h in r.get('hits',[])]
byid={str(r['id']):r for r in allrows}
COLS=['baseline','writings','writings_rule']
def measure(label,corpus):
    print('\n%s (n=%d)'%(label,len(corpus)))
    R={}
    for c in COLS:
        r=[]; safe=[]
        for item in corpus:
            x=item[1]; text=item[2] if len(item)>2 else x['q']; exp=str(x['exp_id']); ex=byid[exp]
            h=hits(text,c); ids=[y[0] for y in h]
            r.append((ids.index(exp)+1) if exp in ids else None)
            if h:
                t=h[0]; exb=brand(ex.get('name_ar') or ''); expp=parse(ex.get('name_ar') or '')
                if t[0]!=exp and t[1]!=exb and (not expp['strength'] or t[2]==expp['strength']) and (not expp['form'] or t[3]==expp['form']):
                    safe.append((text,t[4][:12]))
        R[c]=r
        print('  %-13s found %3d · top20 %3d · first %3d · wrong-drug-first %d'%(c,sum(1 for v in r if v),sum(1 for v in r if v and v<=20),sum(1 for v in r if v==1),len(safe)))
    b=R['baseline']
    for c in COLS[1:]:
        print('  %-13s vs baseline: gained %d · lost or slipped %d'%(c,sum(1 for i in range(len(b)) if R[c][i] and not b[i]),sum(1 for i in range(len(b)) if b[i] and (not R[c][i] or R[c][i]>b[i]))))
    return R
HO=json.load(open('/tmp/cl/pilot/heldout.json'))
ho_clean=[(('HO',),dict(exp_id=x['exp_id'],q=x['q'])) for x in HO['clean']]
ho_mut=[(('HO',),dict(exp_id=x['exp_id'],q=x['q'])) for x in HO['mutated']]
Rho_c=measure('HELD-OUT clean',ho_clean)
Rho_m=measure('HELD-OUT mutated',ho_mut)
# tuned set, exact filter used before: expected product is a drug row with its brand in the query
Q50=json.load(open('/tmp/cl/pilot/questions50.json'))
Q91=[x for x in json.load(open('/tmp/cl/questions.json')) if x.get('exp_id')]
drugset=[r for r in drugrows]
bset={str(r['id']):brand(r.get('name_ar') or '') for r in drugset}
tuned=[]
for tag,Q in (('50',Q50),('91',Q91)):
    for x in Q:
        e=str(x['exp_id'])
        if e in bset and bset[e] and bset[e] in words(x['q']): tuned.append((tag,x))
random.seed(2026)
tuned_mut=[(tag,x,variant(x['q'])) for tag,x in tuned for _ in range(5)]
Rt_c=measure('TUNED clean (used in design)',tuned)
Rt_m=measure('TUNED mutated (used in design)',tuned_mut)
