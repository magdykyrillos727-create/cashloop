"""Served index: dedupe and meaningless rows removed, then the ask path measured with the three fixes."""
import json, sys, random, collections, bisect, re, urllib.request, time
sys.path.insert(0,'/tmp/cl/pilot')
import phon_key
from qnorm import parse, normalise
from ts_measure import create, import_rows, HOST, KEY
from brandmod import brand, words, allrows, FORMS, UNITS
W=json.load(open('/tmp/cl/pilot/writings_killed.json'))
EMPTY=set('ادويه دواء دوا منتجات منتج اصناف صنف اخرى اخر اخري عام'.split())
NUM=re.compile(r'^\d+(\.\d+)?$')
PACK=re.compile(r'(\d+)\s*(قرص|اقراص|كبسولة|كبسولات|كيس|اكياس|أكياس|امبول|امبولات|فيال|شريط|قطعة|قطعه|اقلام|سرنجة|سرنجات|باتشات)')
def pack_of(nm):
    m=PACK.search(nm or ''); return normalise(m.group(0)) if m else ''
# --- removals
groups=collections.defaultdict(list)
for r in allrows:
    nm=r.get('name_ar') or ''; p=parse(nm)
    groups[(normalise(nm),normalise(p['strength']),normalise(p['form']),pack_of(nm))].append(r)
removed=set()
for k,v in groups.items():
    if len(v)>1 and len({r['merchant_id'] for r in v})==1 and (v[0].get('category') or '').startswith('أدوي'):
        for r in sorted(v,key=lambda r:(r.get('price_cents') or 0))[1:]: removed.add(str(r['id']))
meaningless=set()
for r in allrows:
    toks=[t for t in words(r.get('name_ar') or '') if t]
    if toks and all(NUM.match(t) or t in UNITS or t in FORMS or t in EMPTY for t in toks): meaningless.add(str(r['id']))
served=[r for r in allrows if str(r['id']) not in removed and str(r['id']) not in meaningless]
print('catalogue %d · dedupe removed %d · meaningless removed %d · served %d'%(len(allrows),len(removed),len(meaningless),len(served)))
HO=json.load(open('/tmp/cl/pilot/heldout.json'))
ho_ids={x['exp_id'] for x in HO['clean']}|{x['exp_id'] for x in HO['mutated']}
print('held-out expected products that the removals delete: %d of %d'%(len(ho_ids&(removed|meaningless)),len(ho_ids)))
docs=[]
for r in served:
    p=parse(r.get('name_ar') or '')
    docs.append(dict(id=str(r['id']),name_ar=r.get('name_ar') or '',name_en=r.get('name_en') or '',
        brand_key=brand(r.get('name_ar') or ''),strength=p['strength'],form=p['form'],pack=p.get('pack') or '',
        category=r.get('category') or '',merchant_id=r['merchant_id'],price=r.get('price_cents') or 0,
        in_stock=1 if r.get('in_stock') else 0,writings=[w for w in W.get(str(r['id']),[]) if w][:16]))
schema={'name':'gB','fields':[{'name':'name_ar','type':'string'},{'name':'name_en','type':'string'},
  {'name':'brand_key','type':'string','facet':True},{'name':'strength','type':'string'},{'name':'form','type':'string'},
  {'name':'pack','type':'string'},{'name':'category','type':'string'},{'name':'merchant_id','type':'int32'},
  {'name':'price','type':'int32'},{'name':'in_stock','type':'int32'},{'name':'writings','type':'string[]'}]}
for a in range(30):
    try:
        create('gB',schema); break
    except Exception: time.sleep(1)
ok=0
for i in range(0,len(docs),2000): ok+=import_rows('gB',docs[i:i+2000])[0]
print('indexed %d'%ok)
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
F='id,name_ar,brand_key,strength,form,pack,merchant_id,price,in_stock,text_match'
BASE={'collection':'gB','query_by':'name_ar,name_en','prefix':False,'per_page':120,'include_fields':F}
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
byid={str(r['id']):r for r in allrows}
SIB={}
for k,v in groups.items():
    if len(v)>1 and len({r['merchant_id'] for r in v})==1 and (v[0].get('category') or '').startswith('أدوي'):
        keep=sorted(v,key=lambda r:(r.get('price_cents') or 0))[0]
        for r in v: SIB[str(r['id'])]=str(keep['id'])
def expid(i): return SIB.get(i,i)
def qs(q):
    p=parse(q); return set(p['strength'].split('+')) if p['strength'] else set()
def strength_filter(text,h):
    q=qs(text)
    if not q: return h,False
    f=[y for y in h if y['strength'] and set(y['strength'].split('+'))&q]
    return (f,True) if not f else (f,False)
def decide(text):
    """returns dict(state, cards, expected_ok) where state in pick/ask/notfound"""
    h=rule_hits(text)
    h,ask_strength=strength_filter(text,h)
    if not h: return dict(state='notfound',cards=[])
    if ask_strength: return dict(state='ask',cards=h[:2])
    if len(h)>=2 and h[0]['score']>0:
        s1,s2=h[0]['score'],h[1]['score']
        if (s1-s2)/s1==0: return dict(state='ask',cards=h[:2])
    return dict(state='pick',cards=h[:1])
def distinguishable(a,b):
    if a['merchant']!=b['merchant']: return True
    if (a['name'],a['strength'],a['form'],a['pack'])!=(b['name'],b['strength'],b['form'],b['pack']): return True
    return False

def ing_map():
    import csv,os
    for p in ('/downloads/active_ingredient.csv','/downloads/d1_ingredients.csv','/downloads/sku_ingredient.csv'):
        if os.path.exists(p):
            m={}
            for r in csv.DictReader(io.open(p,encoding='utf-8-sig')):
                m[str(r.get('sku') or '').strip()]=str(r.get('active_ingredient') or r.get('ingredient') or '').strip()
            return m,p
    return {},None
import io
ING,ingpath=ing_map()
def sku_of(i):
    r=byid.get(str(i)); return str(r.get('sku') or '') if r else ''
def report(label,corp):
    n=len(corp); base=collections.Counter(); rows=[]
    for exp,text in corp:
        e=expid(str(exp))
        h=rule_hits(text)
        h2,ask_str=strength_filter(text,h)
        plain=h2[0] if h2 else None
        # production state
        if not h2: state='notfound'
        elif ask_str: state='ask'
        elif len(h2)>=2 and h2[0]['score']>0 and (h2[0]['score']-h2[1]['score'])/h2[0]['score']==0: state='ask'
        else: state='pick'
        if state=='pick':
            base['correct' if plain['id']==e else 'wrong']+=1
        else: base[state]+=1
        if len(h2)>=2:
            a,b=h2[0],h2[1]; q=qs(text)
            r1=a['brand']!=b['brand']
            qb=set()
            for T in words(text)[:4]:
                if len(T)>=4:
                    if T in bybrand: qb.add(T)
                    qb|={x for x in lev1(T) if x in bybrand}
            r1q=bool(qb) and a['brand'] not in qb
            r3=bool(q) and bool(a['strength']) and not (set(a['strength'].split('+'))&q)
            r2=False
            if ING:
                ia,ib=ING.get(sku_of(a['id']),''),ING.get(sku_of(b['id']),'')
                r2=bool(ia) and bool(ib) and ia!=ib
            rows.append(dict(q=text,e=e,state=state,ok=(plain['id']==e if plain else False),r1=r1,r1q=r1q,r3=r3,r2=r2,
                             a=a['name'],b=b['name'],ab=a['brand'],bb=b['brand'],astr=a['strength']))
    print('\n### %s (n=%d) · ingredient file: %s'%(label,n,ingpath or 'MISSING'))
    print('production baseline: correct %d | silent wrong %d | ask %d | not found %d'%(base['correct'],base['wrong'],base['ask'],base['notfound']))
    auto=[x for x in rows if x['state']=='pick']
    for name,key in (('R1 card1vs2','r1'),('R1q querybrand','r1q'),('R2 ingredient','r2'),('R3 strength','r3'),('R1q+R2+R3','all')):
        if key=='all': conv=[x for x in auto if x['r1q'] or x['r2'] or x['r3']]
        else: conv=[x for x in auto if x[key]]
        won=[x for x in conv if not x['ok']]; lost=[x for x in conv if x['ok']]
        print('  %-13s converts %3d | caught silent-wrong %2d of %2d | unnecessary ask %3d'%(name,len(conv),len(won),base['wrong'],len(lost)))
        print('        final: correct %.1f%% | silent wrong %.1f%% | ask %.1f%% | not found %.1f%%'%(
            100*(base['correct']-len(lost))/n,100*(base['wrong']-len(won))/n,100*(base['ask']+len(conv))/n,100*base['notfound']/n))
    nf_c=nf_w=0; r3conv=0; r3won=0; r3lost=0
    for exp,text in corp:
        e=expid(str(exp)); h=rule_hits(text)
        if not h: continue
        a=h[0]; q=qs(text)
        ok=(a['id']==e)
        nf_c+=1 if ok else 0; nf_w+=0 if ok else 1
        fires=bool(q) and bool(a['strength']) and not (set(a['strength'].split('+'))&q)
        if fires:
            r3conv+=1; r3won+=0 if ok else 1; r3lost+=1 if ok else 0
    print('  R3 isolated (no strength filter in baseline): correct %d wrong %d -> converts %d caught %d unnecessary %d'%(nf_c,nf_w,r3conv,r3won,r3lost))
    print('  overlap: r1q only %d | card1vs2 only %d | both %d'%(
        len([x for x in auto if x['r1q'] and not x['r1']]),len([x for x in auto if x['r1'] and not x['r1q']]),
        len([x for x in auto if x['r1'] and x['r1q']])))
    print('  unnecessary-ask samples:')
    for x in [y for y in auto if (y['r1q'] or y['r3']) and y['ok']][:4]:
        print('     «%s» A=%s [%s] | B=%s [%s]'%(x['q'][:22],x['a'][:26],x['ab'],x['b'][:26],x['bb']))
    print('  caught samples:')
    for x in [y for y in auto if (y['r1q'] or y['r3']) and not y['ok']][:5]:
        print('     «%s» A=%s [%s] | B=%s [%s]'%(x['q'][:22],x['a'][:26],x['ab'],x['b'][:26],x['bb']))
report('mutated 337',[(x['exp_id'],x['q']) for x in HO['mutated']])
report('clean 168',[(x['exp_id'],x['q']) for x in HO['clean']])
