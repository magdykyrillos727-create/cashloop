"""Voice-path measurement: transcript -> current chain -> product. Reads a CSV of
query_id,transcribed_text and joins it to /downloads/voice_eval_questions.csv.

Run with --dry to validate the input file without touching the index.
Reports two separate accuracies:
  A. transcription alone: did the drug name survive the ears (exact brand, or within edit distance 2)?
  B. reach: did the chain put the expected product first, in the top 3, in the top 10, or nowhere?
and the cross-tab: whose fault each failure is.
"""
import csv, sys, json, time, collections, bisect, urllib.request, re, os
sys.path.insert(0,'/tmp/cl/pilot')
import phon_key
from qnorm import parse, normalise
from brandmod import brand, words, allrows

TRANS=sys.argv[1] if len(sys.argv)>1 else '/downloads/voice_transcripts.csv'
DRY='--dry' in sys.argv
EXP='/downloads/voice_eval_questions.csv'
exp={}
for row in csv.DictReader(open(EXP,encoding='utf-8')):
    exp[row['query_id']]=row
tr=list(csv.DictReader(open(TRANS,encoding='utf-8')))
print('expected rows %d · transcript rows %d'%(len(exp),len(tr)))
missing=[r for r in tr if r.get('query_id') not in exp]
print('transcript rows with no expected match: %d'%len(missing))
if missing: print('   ids:', [r['query_id'] for r in missing][:10])
if DRY:
    print('dry run only: nothing was searched. columns found:', sorted(tr[0].keys()) if tr else 'none')
    raise SystemExit
def ed(a,b,cap=3):
    if abs(len(a)-len(b))>cap: return cap+1
    prev=list(range(len(b)+1))
    for i,ca in enumerate(a,1):
        cur=[i]+[0]*len(b)
        for j,cb in enumerate(b,1):
            cur[j]=min(prev[j]+1,cur[j-1]+1,prev[j-1]+(ca!=cb))
        prev=cur
    return prev[-1]
# --- index of the served catalogue
removed=set()
for line in open('/downloads/dedup_removed.tsv').read().strip().split('\n')[1:]: removed.add(line.split('\t')[0])
for line in open('/downloads/deleted_meaningless.tsv').read().strip().split('\n')[1:]: removed.add(line.split('\t')[0])
served=[r for r in allrows if str(r['id']) not in removed]
W=json.load(open('/tmp/cl/pilot/writings_killed.json'))
from ts_measure import create, import_rows, HOST, KEY
docs=[]
for r in served:
    p=parse(r.get('name_ar') or '')
    docs.append(dict(id=str(r['id']),sku=r.get('sku') or '',name_ar=r.get('name_ar') or '',name_en=r.get('name_en') or '',
        brand_key=brand(r.get('name_ar') or ''),strength=p['strength'],form=p['form'],
        merchant_id=r['merchant_id'],price=r.get('price_cents') or 0,in_stock=1 if r.get('in_stock') else 0,
        writings=[x for x in W.get(str(r['id']),[]) if x][:16]))
schema={'name':'gV','fields':[{'name':'sku','type':'string'},{'name':'name_ar','type':'string'},{'name':'name_en','type':'string'},
  {'name':'brand_key','type':'string','facet':True},{'name':'strength','type':'string'},{'name':'form','type':'string'},
  {'name':'merchant_id','type':'int32'},{'name':'price','type':'int32'},{'name':'in_stock','type':'int32'},
  {'name':'writings','type':'string[]'}]}
for a in range(30):
    try:
        create('gV',schema); break
    except Exception: time.sleep(1)
ok=0
for i in range(0,len(docs),2000): ok+=import_rows('gV',docs[i:i+2000])[0]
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
BASE={'collection':'gV','query_by':'name_ar,name_en','prefix':False,'per_page':30,'include_fields':'id,brand_key,strength'}
def conv(r): return [dict(id=str(h['document']['id']),brand=h['document'].get('brand_key',''),strength=h['document'].get('strength',''))
                     for h in r.get('hits',[])]
def known(text):
    k=set()
    for T in words(text)[:4]:
        if len(T)>=4:
            k.add(T); k|={b for b in lev1(T) if b in bybrand}; k|=sp(T)
    return k
def chain(text):
    h=conv(qq(dict(BASE,q=text,query_by='name_ar,name_en,writings',query_by_weights='10,6,6')))
    if not (h and h[0]['brand'] in known(text)):
        c=cands(text)
        if c: h=conv(qq(dict(BASE,q=' '.join(c),query_by='name_ar',filter_by='brand_key:=['+','.join(c)+']')))
    q=parse(text)['strength']
    if q:
        qs=set(q.split('+'))
        f=[y for y in h if y['strength'] and set(y['strength'].split('+'))&qs]
        if f: h=f
    return [y['id'] for y in h]
byid={str(r['id']):r for r in allrows}
st=collections.Counter(); rows=[]
for r in tr:
    qid=r['query_id']; e=exp.get(qid)
    if not e: continue
    text=(r.get('transcribed_text') or '').strip()
    split=e['split']; exp_id=e['expected_id']; exp_sku=e['expected_sku']
    b=brand(e['expected_name']); toks=[t for t in words(text) if t]
    if not text: heard='empty'
    elif b and b in toks: heard='exact'
    elif b and any(ed(b,t)<=2 for t in toks if len(t)>=3): heard='near'
    else: heard='lost'
    if not text: ids=[]
    else: ids=chain(text)
    rank=(ids.index(exp_id)+1) if exp_id in ids else None
    reach='first' if rank==1 else ('top3' if rank and rank<=3 else ('top10' if rank and rank<=10 else ('none' if ids else 'noresult')))
    st[(split,'heard_'+heard)]+=1
    st[(split,'reach_'+reach)]+=1
    st[('all','heard_'+heard)]+=1
    st[('all','reach_'+reach)]+=1
    if heard=='lost' and reach in ('first','top3','top10'): st[('all','heard lost but found anyway')]+=1
    if heard in ('exact','near') and reach in ('none','noresult'): st[('all','heard it and search lost it')]+=1
    rows.append((qid,split,e['class'],heard,reach,text,e['query_text'],exp_sku))
print('\nper split: heard / reach')
for split in ('clean','mutated','spoken','all'):
    keys=[k for k in st if k[0]==split]
    if not keys: continue
    n=sum(v for k,v in st.items() if k[0]==split and k[1].startswith('heard_'))
    heard={k[1][6:]:v for k,v in st.items() if k[0]==split and k[1].startswith('heard_')}
    reach={k[1][6:]:v for k,v in st.items() if k[0]==split and k[1].startswith('reach_')}
    print('  %-8s n=%2d  heard %s  reach %s'%(split,n,heard,reach))
print('\nA. transcription alone, exact and near kept separate:')
for split in ('clean','mutated','spoken','all'):
    n=sum(v for k,v in st.items() if k[0]==split and k[1].startswith('heard_'))
    if not n: continue
    ex=st[(split,'heard_exact')]; ne=st[(split,'heard_near')]; lo=st[(split,'heard_lost')]; em=st[(split,'heard_empty')]
    print('  %-8s n=%2d  exact %2d (%.0f%%) . near %2d (%.0f%%) . lost %2d (%.0f%%) . empty %d'%(
        split,n,ex,100*ex/n,ne,100*ne/n,lo,100*lo/n,em))
print('B. reach, all: first %d · top3 %d · top10 %d · none %d'%(
    st[('all','reach_first')],st[('all','reach_top3')],st[('all','reach_top10')],st[('all','reach_none')]+st[('all','reach_noresult')]))
print('\nwhose fault:')
print('  transcription lost the name: %d · of those the chain still reached it: %d'%(
    st[('all','heard_lost')],st[('all','heard lost but found anyway')]))
print('  transcription kept the name and the search lost it: %d'%st[('all','heard it and search lost it')])
print('\nper question:')
for qid,split,cls,heard,reach,text,orig,sku in rows:
    print('  %-5s %-8s %-10s heard %-5s reach %-8s «%s» (orig «%s»)'%(qid,split,cls,heard,reach,text[:26],orig[:22]))
