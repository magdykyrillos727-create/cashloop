"""What the margin-rule asks actually look like: can a customer resolve them in one turn?"""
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
        brand_key=brand(r.get('name_ar') or ''),strength=p['strength'],form=p['form'],pack=p.get('pack') or '',
        category=r.get('category') or '',merchant_id=r['merchant_id'],price=r.get('price_cents') or 0,
        in_stock=1 if r.get('in_stock') else 0,writings=[w for w in W.get(str(r['id']),[]) if w][:16]))
schema={'name':'gA','fields':[{'name':'name_ar','type':'string'},{'name':'name_en','type':'string'},
  {'name':'brand_key','type':'string','facet':True},{'name':'strength','type':'string'},{'name':'form','type':'string'},
  {'name':'pack','type':'string'},{'name':'category','type':'string'},{'name':'merchant_id','type':'int32'},
  {'name':'price','type':'int32'},{'name':'in_stock','type':'int32'},{'name':'writings','type':'string[]'}]}
for a in range(30):
    try:
        create('gA',schema); break
    except Exception: time.sleep(1)
ok=0
for i in range(0,len(docs),2000): ok+=import_rows('gA',docs[i:i+2000])[0]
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
F='id,name_ar,brand_key,strength,form,pack,merchant_id,price,in_stock,text_match'
BASE={'collection':'gA','query_by':'name_ar,name_en','prefix':False,'per_page':120,'include_fields':F}
def conv(r):
    return [dict(id=str(h['document']['id']),name=h['document'].get('name_ar',''),brand=h['document'].get('brand_key',''),
                 strength=h['document'].get('strength',''),form=h['document'].get('form',''),pack=h['document'].get('pack',''),
                 merchant=h['document'].get('merchant_id'),price=h['document'].get('price',0),
                 stock=h['document'].get('in_stock',0),score=float(h.get('text_match') or 0)) for h in r.get('hits',[])]
def raw(text): return conv(qq(dict(BASE,q=text,query_by='name_ar,name_en,writings',query_by_weights='10,6,6')))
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

import re
HO=json.load(open('/tmp/cl/pilot/heldout.json'))
def qstrength(t):
    p=parse(t); return p.get('strength') or ''
def numset(s):
    return {round(float(x),3) for x in re.findall(r'\d+(?:\.\d+)?',s or '')}
def outcome(text,exp):
    h=rule_hits(text)
    if len(h)<2 or h[0]['score']<=0: return 'noresult',h,None
    gap=(h[0]['score']-h[1]['score'])/h[0]['score'] if h[0]['score'] else 0
    if gap==0: return 'ask',h,gap
    return ('correct' if h[0]['id']==str(exp) else 'wrong'),h,gap
def report(label,corpus):
    base=collections.Counter(); rows=[]
    for exp,text in corpus:
        cls,h,gap=outcome(text,exp)
        base[cls]+=1
        if cls in ('correct','wrong'):
            a,b=h[0],h[1]; qs=qstrength(text)
            rows.append(dict(q=text,exp=str(exp),cls=cls,r1=a['brand']!=b['brand'],
                r3=bool(qs) and not (numset(a['strength']) & numset(qs)),a=a['name'],b=b['name'],qs=qs,as_=a['strength']))
    n=len(corpus)
    print('\n### %s (n=%d)'%(label,n))
    print('baseline: correct %d | silent wrong %d | ask(tie) %d | noresult %d'%(base['correct'],base['wrong'],base['ask'],base['noresult']))
    for name,fn in (('R1 brand',lambda x:x['r1']),('R3 strength',lambda x:x['r3']),('R1+R3',lambda x:x['r1'] or x['r3'])):
        conv=[x for x in rows if fn(x)]; won=[x for x in conv if x['cls']=='wrong']; lost=[x for x in conv if x['cls']=='correct']
        print('  %-12s converts %3d | caught %2d of %2d silent-wrong | unnecessary %3d | final correct %.1f%% silent %.1f%% ask %.1f%% nf %.1f%%'%(
            name,len(conv),len(won),base['wrong'],len(lost),100*(base['correct']-len(lost))/n,100*(base['wrong']-len(won))/n,
            100*(base['ask']+len(conv))/n,100*base['noresult']/n))
    print('  overlap: both %d | brand only %d | strength only %d'%(len([x for x in rows if x['r1'] and x['r3']]),
        len([x for x in rows if x['r1'] and not x['r3']]),len([x for x in rows if x['r3'] and not x['r1']])))
    print('  unnecessary-ask samples:')
    for x in [y for y in rows if (y['r1'] or y['r3']) and y['cls']=='correct'][:4]:
        print('     «%s» A=%s | B=%s | qs=%s a_str=%s'%(x['q'][:24],x['a'][:28],x['b'][:28],x['qs'],x['as_'] or '-'))
    print('  caught samples:')
    for x in [y for y in rows if (y['r1'] or y['r3']) and y['cls']=='wrong'][:4]:
        print('     «%s» A=%s | B=%s'%(x['q'][:24],x['a'][:28],x['b'][:28]))
report('mutated 337',[(x['exp_id'],x['q']) for x in HO['mutated']])
report('clean 168',[(x['exp_id'],x['q']) for x in HO['clean']])
