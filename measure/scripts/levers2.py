"""Layer-1 levers, held-out set only, one at a time, with the cost of each ask."""
import json, sys, random, collections, bisect, urllib.request, time
sys.path.insert(0,'/tmp/cl/pilot')
import phon_key
from qnorm import parse, normalise
from ts_measure import create, import_rows, HOST, KEY
from brandmod import brand, words, allrows
W=json.load(open('/tmp/cl/pilot/writings_killed.json'))
docs=[]
for r in allrows:
    p=parse(r.get('name_ar') or '')
    docs.append(dict(id=str(r['id']),name_ar=r.get('name_ar') or '',name_en=r.get('name_en') or '',
        brand_key=brand(r.get('name_ar') or ''),strength=p['strength'],form=p['form'],category=r.get('category') or '',
        merchant_id=r['merchant_id'],price=r.get('price_cents') or 0,in_stock=1 if r.get('in_stock') else 0,
        writings=[w for w in W.get(str(r['id']),[]) if w][:16]))
schema={'name':'g9','fields':[{'name':'name_ar','type':'string'},{'name':'name_en','type':'string'},
  {'name':'brand_key','type':'string','facet':True},{'name':'strength','type':'string'},{'name':'form','type':'string'},
  {'name':'category','type':'string'},{'name':'merchant_id','type':'int32'},{'name':'price','type':'int32'},
  {'name':'in_stock','type':'int32'},{'name':'writings','type':'string[]'}]}
for a in range(30):
    try:
        create('g9',schema); break
    except Exception: time.sleep(1)
ok=0
for i in range(0,len(docs),2000): ok+=import_rows('g9',docs[i:i+2000])[0]
print('indexed %d'%ok)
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
F='id,name_ar,brand_key,strength,form,in_stock,category,text_match'
BASE={'collection':'g9','query_by':'name_ar,name_en','prefix':False,'per_page':120,'include_fields':F}
def conv(r):
    return [dict(id=str(h['document']['id']),brand=h['document'].get('brand_key',''),strength=h['document'].get('strength',''),
                 form=h['document'].get('form',''),stock=h['document'].get('in_stock',0),cat=h['document'].get('category',''),
                 score=float(h.get('text_match') or 0)) for h in r.get('hits',[])]
def raw(text):
    return conv(qq(dict(BASE,q=text,query_by='name_ar,name_en,writings',query_by_weights='10,6,6')))
def known_brands(text):
    known=set()
    for T in words(text)[:4]:
        if len(T)>=4:
            known.add(T); known|={b for b in lev1(T) if b in bybrand}; known|=sp(T)
    return known
def rule_hits(text):
    first=raw(text)
    if first and first[0]['brand'] in known_brands(text): return first
    c=cands(text)
    if not c: return first
    return conv(qq(dict(BASE,q=' '.join(c),query_by='name_ar',filter_by='brand_key:=['+','.join(c)+']')))
HO=json.load(open('/tmp/cl/pilot/heldout.json'))
CORP=[('clean',[(x['exp_id'],x['q']) for x in HO['clean']]),('mutated',[(x['exp_id'],x['q']) for x in HO['mutated']])]
byid={str(r['id']):r for r in allrows}
def qs(q):
    p=parse(q); return set(p['strength'].split('+')) if p['strength'] else set()
CACHE={}
def get(text):
    if text not in CACHE: CACHE[text]=rule_hits(text)
    return CACHE[text]
def evaluate(corpus,lever):
    st=collections.Counter()
    for exp,text in corpus:
        h=get(text); ex=byid[exp]; exb=brand(ex.get('name_ar') or ''); expp=parse(ex.get('name_ar') or '')
        h2,asked=lever(text,h,ex)
        ids=[y['id'] for y in h2]
        rank=(ids.index(exp)+1) if exp in ids else None
        if rank: st['found']+=1
        if rank and rank<=20: st['top']+=1
        if asked:
            st['asks']+=1
            if h and h[0]['id']==exp: st['ask_cost']+=1
            else: st['ask_good']+=1
        elif rank==1: st['first']+=1
        if h2 and not asked:
            t=h2[0]
            if t['id']!=exp and t['brand']!=exb and (not expp['strength'] or t['strength']==expp['strength']) and (not expp['form'] or t['form']==expp['form']):
                st['safe']+=1
    return st
def noop(t,h,e): return h,False
def lv_strength(t,h,e):
    q=qs(t)
    if not q: return h,False
    f=[y for y in h if y['strength'] and set(y['strength'].split('+'))&q]
    return (f,False) if f else (h,False)
def lv_strength_ask(t,h,e):
    q=qs(t)
    if not q: return h,False
    f=[y for y in h if y['strength'] and set(y['strength'].split('+'))&q]
    return (f,True) if not f else (f,False)
def lv_stock(t,h,e): return [y for y in h if y['stock']],False
def mk_margin(th,ties=True):
    def f(t,h,e):
        if len(h)<2: return h,False
        s1,s2=h[0]['score'],h[1]['score']
        if s1<=0: return h,False
        gap=(s1-s2)/s1
        if (ties and gap==0) or gap<th: return h,True
        return h,False
    return f
def lv_prefix(t,h,e):
    if not h: return h,False
    b=brand(t)
    if len(b)<3 or not h[0]['brand']: return h,False
    return (h, h[0]['brand'][:3]!=b[:3])
def lv_combo(t,h,e):
    h1,a1=lv_strength(t,h,e)
    if a1: return h1,True
    h2,a2=lv_prefix(t,h1,e)
    if a2: return h2,True
    h3,a3=mk_margin(0.0)(t,h2,e)
    return h3,a3
LEVERS=[('base',noop),('1 strength filter',lv_strength),('1b strength or ask',lv_strength_ask),
        ('3 margin tie only',mk_margin(0.0)),('3 margin < 1%',mk_margin(0.01)),('3 margin < 5%',mk_margin(0.05)),
        ('4 stock filter',lv_stock),('5 prefix guard',lv_prefix),('all safe levers',lv_combo)]
for label,corpus in CORP:
    print('\n%s (n=%d)  found / top20 / first / wrong-drug-first / asks (of which cost, good)'%(label,len(corpus)))
    for nm,fn in LEVERS:
        s=evaluate(corpus,fn)
        print('   %-18s %3d %3d %3d   safe %2d   asks %3d  (%d cost, %d good)'%(nm,s['found'],s['top'],s['first'],s['safe'],s['asks'],s['ask_cost'],s['ask_good']))
print('\nquestions stating a strength: clean %d/%d · mutated %d/%d'%(
    sum(1 for e,t in CORP[0][1] if qs(t)),len(CORP[0][1]),sum(1 for e,t in CORP[1][1] if qs(t)),len(CORP[1][1])))
print('questions whose top card is out of stock: clean %d · mutated %d'%(
    sum(1 for e,t in CORP[0][1] if get(t) and get(t)[0]['stock']==0),
    sum(1 for e,t in CORP[1][1] if get(t) and get(t)[0]['stock']==0)))
gaps=collections.Counter()
for e,t in CORP[1][1]:
    h=get(t)
    if len(h)>1 and h[0]['score']>0: gaps[round((h[0]['score']-h[1]['score'])/h[0]['score'],3)]+=1
print('mutated score gap between first and second, distribution:', sorted(gaps.items())[:12])
