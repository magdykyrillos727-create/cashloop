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
HO=json.load(open('/tmp/cl/pilot/heldout.json'))
byid={str(r['id']):r for r in allrows}
CORP=[('clean',[(x['exp_id'],x['q']) for x in HO['clean']]),('mutated',[(x['exp_id'],x['q']) for x in HO['mutated']])]
for label,corpus in CORP:
    cls=collections.Counter(); pairs=[]; exp_in2=0; asks=0
    for exp,text in corpus:
        h=rule_hits(text)
        if len(h)<2: continue
        if h[0]['score']<=0: continue
        gap=(h[0]['score']-h[1]['score'])/h[0]['score']
        if gap!=0: continue
        asks+=1
        a,b=h[0],h[1]
        ids=[a['id'],b['id']]
        if exp in ids:
            exp_in2+=1
            if exp==b['id']: cls['expected is the second card']+=1
            else: cls['expected is the first card']+=1
        if a['merchant']==b['merchant'] and a['name']==b['name']: cls['two cards are the same product at the same pharmacy']+=1
        if a['brand']==b['brand']:
            if (a['strength'],a['form'],a['pack'])==(b['strength'],b['form'],b['pack']):
                cls['same brand, same strength, form and pack (only pharmacy or price differ)']+=1
                kind='identical'
            else:
                cls['same brand, different strength, form or pack']+=1
                kind='variant'
        else:
            cls['different brands, so different products']+=1
            kind='different'
        pairs.append((kind,text,a,b,exp))
    print('\n%s: asks at the tie threshold %d'%(label,asks))
    for k,v in cls.most_common(): print('   %-70s %d'%(k,v))
    print('   the expected product is one of the two shown: %d of %d'%(exp_in2,asks))
    print('   different-brand pairs, worst cases:')
    for kind,text,a,b,exp in [p for p in pairs if p[0]=='different'][:4]:
        print('      «%s»'%text[:30])
        print('         A %-44s %-8s %-6s pack %-4s'%(a['name'][:42],a['strength'] or '-',a['form'] or '-',a['pack'] or '-'))
        print('         B %-44s %-8s %-6s pack %-4s'%(b['name'][:42],b['strength'] or '-',b['form'] or '-',b['pack'] or '-'))
    print('   identical pairs, examples:')
    for kind,text,a,b,exp in [p for p in pairs if p[0]=='identical'][:2]:
        print('      «%s» A %s (m%s) vs B %s (m%s) same strength %s'%(text[:26],a['name'][:34],a['merchant'],b['name'][:34],b['merchant'],a['strength'] or '-'))
