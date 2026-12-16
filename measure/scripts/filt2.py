"""Three diagnoses: bare number without a unit, transcript filler words, and why «أوميجا» alone returns nothing."""
import json, sys, csv, time, collections, bisect, urllib.request, re
sys.path.insert(0,'/tmp/cl/pilot')
import phon_key
from qnorm import parse, normalise
from ts_measure import create, import_rows, HOST, KEY
from brandmod import brand, words, allrows

removed=set()
for line in open('/downloads/dedup_removed.tsv').read().strip().split('\n')[1:]: removed.add(line.split('\t')[0])
for line in open('/downloads/deleted_meaningless.tsv').read().strip().split('\n')[1:]: removed.add(line.split('\t')[0])
served=[r for r in allrows if str(r['id']) not in removed]
W=json.load(open('/tmp/cl/pilot/writings_killed.json'))
docs=[]
for r in served:
    p=parse(r.get('name_ar') or '')
    docs.append(dict(id=str(r['id']),sku=r.get('sku') or '',name_ar=r.get('name_ar') or '',name_en=r.get('name_en') or '',
        brand_key=brand(r.get('name_ar') or ''),strength=p['strength'],form=p['form'],
        merchant_id=r['merchant_id'],price=r.get('price_cents') or 0,in_stock=1 if r.get('in_stock') else 0,
        writings=[x for x in W.get(str(r['id']),[]) if x][:16]))
schema={'name':'gW','fields':[{'name':'sku','type':'string'},{'name':'name_ar','type':'string'},{'name':'name_en','type':'string'},
  {'name':'brand_key','type':'string','facet':True},{'name':'strength','type':'string'},{'name':'form','type':'string'},
  {'name':'merchant_id','type':'int32'},{'name':'price','type':'int32'},{'name':'in_stock','type':'int32'},
  {'name':'writings','type':'string[]'}]}
for a in range(30):
    try:
        create('gW',schema); break
    except Exception: time.sleep(1)
ok=0
for i in range(0,len(docs),2000): ok+=import_rows('gW',docs[i:i+2000])[0]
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
BASE={'collection':'gW','query_by':'name_ar,name_en','prefix':False,'per_page':30,'include_fields':'id,brand_key,strength,form,name_ar'}
AR='٠١٢٣٤٥٦٧٨٩'; TR=str.maketrans(AR+'۰۱۲۳۴۵۶۷۸۹','0123456789'*2)
def dg(s): return (s or '').translate(TR)
SZ=re.compile(r'(\d+(?:[.,]\d+)?)\s*(لتر|كيلو|كجم|كج|مللي|ملل|مل|ملي|جرام|جم|mg|ml|g|kg)(?![a-z\u0621-\u064a])')
SZB={'مل':1,'لتر':1000,'جم':1,'كجم':1000}
CT=re.compile(r'(\d+)\s*(قرص|اقراص|أقراص|كبسولة|كبسولات|كبسوله|كبسول|كيس|اكياس|امبول|فيال|شريط|قطعة|قطعه|حبة|حبه)')
def size_of_name(nm):
    m=SZ.search(dg(nm))
    if not m: return ''
    n=float(m.group(1).replace(',','.')); u=m.group(2)
    u={'مللي':'مل','مل':'مل','ml':'مل','لتر':'لتر','كيلو':'كجم','كجم':'كجم','كج':'كجم','kg':'كجم','جرام':'جم','جم':'جم','g':'جم'}.get(u,u)
    return '%s:%g'%(u,n*SZB.get(u,1))
def count_of_name(nm):
    m=CT.search(dg(nm)); return m.group(1) if m else ''
def conv(r): return [dict(id=str(h['document']['id']),brand=h['document'].get('brand_key',''),strength=h['document'].get('strength',''),
                     form=h['document'].get('form',''),nm=h['document'].get('name_ar',''),size=size_of_name(h['document'].get('name_ar','')),
                     count=count_of_name(h['document'].get('name_ar','')))
                     for h in r.get('hits',[])]
def known(text):
    k=set()
    for T in words(text)[:4]:
        if len(T)>=4:
            k.add(T); k|={b for b in lev1(T) if b in bybrand}; k|=sp(T)
    return k
# ---------- 3. the «أوميجا» diagnosis, before anything else
print('\n=== «أوميجا» diagnosis')
raw=conv(qq(dict(BASE,q='اوميجا',query_by='name_ar,name_en,writings',query_by_weights='10,6,6')))
print('raw search for اوميجا returns %d hits; first five: %s'%(len(raw),[(y['id'],y['brand']) for y in raw[:5]]))
print('first hit brand in known(اوميجا)? %s'%(bool(raw) and raw[0]['brand'] in known('اوميجا')))
print('known brands for اوميجا:', sorted(known('اوميجا'))[:10])
print('cands(اوميجا):', cands('اوميجا'))
print('is اوميجا itself a brand token? %s'%('اوميجا' in bybrand))
print('products whose brand token is اوميجا: %d'%len(bybrand.get('اوميجا',[])))
omega=[r for r in served if 'اوميجا' in normalise(r.get('name_ar') or '')]
print('served rows whose name contains اوميجا: %d'%len(omega))
print('their brand tokens:', collections.Counter(brand(r.get('name_ar') or '') for r in omega).most_common(6))
if raw:
    print('top 5 raw hit ids:', [y['id'] for y in raw[:5]])
print('is the expected v10 row inside the raw top 10? %s'%('14514' in [y['id'] for y in raw[:10]]))
def chain(text,strip_bare=False,strip_filler=False):
    t=text
    if strip_filler: t=strip_fill(t)
    if strip_bare: t=strip_bare_num(t)
    h=conv(qq(dict(BASE,q=t,query_by='name_ar,name_en,writings',query_by_weights='10,6,6')))
    if not (h and h[0]['brand'] in known(t)):
        c=cands(t)
        if c: h=conv(qq(dict(BASE,q=' '.join(c),query_by='name_ar',filter_by='brand_key:=['+','.join(c)+']')))
    q=parse(t)['strength']
    if q:
        qs=set(q.split('+'))
        f=[y for y in h if y['strength'] and set(y['strength'].split('+'))&qs]
        if f: h=f
    return [y['id'] for y in h]
FILLER=set('عايز عاوز عايزه عاوزة محتاج محتاجه ممكن لو سمحت فضلك من ارسل ارسلي شرب هات اديني عندكم عندك فيه في بليز please ابعت ابعته بتاع بتاعة بتاعي دوا دواء علاج حاجه حاجة اللي انا انت هو هي ياريت بقى كمان تاني برضه'.split())

PUNCT=re.compile(r"[.,؟?!،؛:؛\'\"()\[\]-]")
FILLER=set('عايز عاوز عايزه عاوزة محتاج محتاجه ممكن لو سمحت فضلك من ارسل ارسلي شرب هات اديني عندكم عندك فيه في بليز please ابعت ابعته بتاع بتاعة بتاعي دوا دواء علاج حاجه حاجة اللي انا انت هو هي ياريت بقى كمان تاني برضه'.split())
UNITS=set('mg g ml mcg مج مجم ملجم جم مل ملل قرص اقراص كبسوله كبسولات كيس اكياس شريط امبول فيال'.split())
def strip_fill(t):
    t=PUNCT.sub(' ',t)
    return ' '.join(w for w in t.split() if normalise(w) not in FILLER)
def strip_bare_num(t):
    t=PUNCT.sub(' ',t); toks=t.split()
    if not toks: return t
    last=normalise(toks[-1])
    if re.fullmatch(r'\d+(\.\d+)?',last): return ' '.join(toks[:-1])
    return t



EDGE=".,؟?!،؛:\'\"()[]-"
def strip_fill(t):
    out=[]
    for w in t.split():
        w2=w.strip(EDGE)
        if not w2: continue
        if normalise(w2) in FILLER: continue
        out.append(w2)
    return ' '.join(out)
def strip_bare_num(t):
    toks=t.split()
    if len(toks)<2: return t
    last=toks[-1].strip(EDGE)
    if re.fullmatch(r'\d+(\.\d+)?',last): return ' '.join(toks[:-1])
    return t

HO=json.load(open('/tmp/cl/pilot/heldout.json'))
def run(t):
    h=conv(qq(dict(BASE,q=t,query_by='name_ar,name_en,writings',query_by_weights='10,6,6')))
    ok=bool(h) and h[0]['brand'] in known(t)
    if not ok:
        c=cands(t)
        if c: h=conv(qq(dict(BASE,q=' '.join(c),query_by='name_ar',filter_by='brand_key:=['+','.join(c)+']')))
    q=parse(t)['strength']
    if q:
        qs=set(q.split('+'))
        f=[y for y in h if y['strength'] and set(y['strength'].split('+'))&qs]
        if f: h=f
    return [y['id'] for y in h], ok
def chain2(text,sb=False,sf=False,zero_only=False):
    if zero_only:
        ids,ok=run(text)
        if ids: return ids,ok
        t=strip_fill(text) if sf else text
        t=strip_bare_num(t) if sb else t
        return run(t)
    t=strip_fill(text) if sf else text
    t=strip_bare_num(t) if sb else t
    return run(t)
def reach(ids,exp):
    if not ids: return 'noresult'
    if exp in ids[:1]: return 'first'
    if exp in ids[:10]: return 'top10'
    return 'none'
held=[(x['q'],str(x['exp_id'])) for x in HO['mutated']]
EXPMAP={row['query_id']:row for row in csv.DictReader(open('/downloads/voice_eval_questions.csv',encoding='utf-8'))}
voice=[]
for row in csv.DictReader(open('/downloads/transcripts_v1-37b60918.csv',encoding='utf-8')):
    e=EXPMAP.get(row['query_id'])
    if e and row['transcribed_text'].strip(): voice.append((row['query_id'],row['transcribed_text'].strip(),str(e['expected_id'])))

UNITW=set('مليجرام مليغرام مليجرامات ملليجرام ملليجرامات ملي جرام مجم ملجم ملغ مج مل مللي جرام جم ميكروجرام ميكروجرامات وحده وحدة دوليه دولية iu mg ml mcg gm'.split())
def strip_units(t):
    return ' '.join(w for w in t.split() if normalise(w.strip(EDGE)) not in UNITW)
def dedupe_adj(t):
    out=[]
    for w in t.split():
        if out and normalise(w)==normalise(out[-1]): continue
        out.append(w)
    return ' '.join(out)
def apply_all(text,sf=False,su=False,sb=False,dd=False):
    t=text
    if sf: t=strip_fill(t)
    if su: t=strip_units(t)
    if dd: t=dedupe_adj(t)
    if sb: t=strip_bare_num(t)
    return t
def chain3(text,**kw): return run(apply_all(text,**kw))

QFORM=['كبسولات','كبسولة','كبسوله','كبسول','اقراص','أقراص','قرص','امبول','تحاميل','تحميلة','بخاخة','بخاخه','بخاخ','محلول','معلق','مرهم','كريم',
 'قطرة','قطره','قطرات','لبوس','فوار','فيال','سبراي','اكياس','شراب','حبوب','برشام','نقط','لاصق','جل','كيس','غسول','شامبو','صابون','معجون',
 'بودرة','مسحوق','سائل','سايل','مرطب','لوشن','سيروم','ماسك','زيت','شاي','قهوة','عصير','مياه','لبن','حليب']
QFAM={'كبسولات':'caps','كبسولة':'caps','كبسوله':'caps','كبسول':'caps','اقراص':'tab','أقراص':'tab','قرص':'tab','برشام':'tab','حبوب':'tab',
 'امبول':'amp','فيال':'amp','تحاميل':'supp','تحميلة':'supp','لبوس':'supp','بخاخة':'spray','بخاخه':'spray','بخاخ':'spray','سبراي':'spray',
 'محلول':'liq','معلق':'liq','شراب':'liq','سائل':'liq','سايل':'liq','قطرة':'drop','قطره':'drop','قطرات':'drop','نقط':'drop','مرهم':'cream','كريم':'cream',
 'لوشن':'cream','مرطب':'cream','جل':'gel','فوار':'eff','اكياس':'sachet','كيس':'sachet','غسول':'wash','شامبو':'shampoo','صابون':'soap',
 'معجون':'paste','بودرة':'powder','مسحوق':'powder','ماسك':'mask','سيروم':'serum','زيت':'oil','شاي':'tea','قهوة':'coffee','عصير':'juice','مياه':'water','لبن':'milk','حليب':'milk'}
QFAM_OF={'caps':'caps','tab':'tab','amp':'amp','supp':'supp','spray':'spray','liq':'liq','drop':'drop','cream':'cream','gel':'gel','eff':'eff',
 'sachet':'sachet','wash':'wash','shampoo':'shampoo','soap':'soap','paste':'paste','powder':'powder','mask':'mask','serum':'serum','oil':'oil'}
def qfam(word):
    for w,f in QFAM.items():
        if w in word: return f
    return ''
SIZE_Q=re.compile(r'(\d+(?:[.,]\d+)?)\s*(مل|مللي|لتر|ل|جم|جرام|كجم|كيلو|mg|ml|g|kg)(?![a-z\u0621-\u064a])')
def qsize(t):
    m=SIZE_Q.search(t)
    if not m: return None
    n=float(m.group(1).replace(',','.')); u=m.group(2)
    if u in ('مللي','مل','ml'): u='مل'
    elif u in ('لتر','ل'): u='لتر'
    elif u in ('جرام','جم','g'): u='جم'
    elif u in ('كيلو','كجم','kg'): u='كجم'
    return (u,n)
def qcount(t):
    m=re.search(r'(\d+)\s*(قرص|اقراص|أقراص|كبسولة|كبسولات|كبسوله|كبسول|كيس|اكياس|امبول|فيال|شريط|قطعة|قطعه|حبة|حبه)',t)
    return m.group(1) if m else None
SIB={}
for x in HO['mutated']:
    SIB.setdefault(str(x['exp_id']),str(x['exp_id']))
def raw(q,n=50):
    return conv(qq(dict(BASE,q=q,query_by='name_ar,name_en,writings',query_by_weights='10,6,6',per_page=n)))
def numset(s):
    return {round(float(t),3) for t in re.findall(r'\d+(?:\.\d+)?',s or '')}
res=collections.defaultdict(lambda: collections.Counter())
detail=collections.defaultdict(list)
for x in HO['mutated']:
    q=x['q']; exp=str(x['exp_id'])
    cand=raw(q); ids=[y['id'] for y in cand]
    reach = exp in ids
    JUNK={'في','ال','من','على','عن','الى','ان','او','لا','ما','هو','هي','مع','و','ب','ل','جو'}
    qb={t for t in words(q) if t in bybrand and t not in JUNK and len(t)>2}
    qp=parse(q); qstr=qp.get('strength') or ''
    qf=qfam(q); qsz=qsize(q); qc=qcount(q)
    tests={}
    if qb: tests['brand_clean']=lambda y: y['brand'] in qb
    if qf: tests['شكل']=lambda y: QFAM_OF.get(qfam(y['form']),'')==qf
    if qstr: tests['تركيز']=lambda y: bool(numset(y['strength']) & numset(qstr))
    if qsz: tests['حجم']=lambda y: y['size'] and y['size'].split(':')[0]==qsz[0] and abs(float(y['size'].split(':')[1])-qsz[1])<0.01
    if qc: tests['عدد']=lambda y: y['count']==qc
    for name,f in tests.items():
        r=res[name]; r['fires']+=1
        if reach: r['reach']+=1
        kept=[y for y in cand if f(y)]
        kids=[y['id'] for y in kept]
        removed=len(ids)-len(kids)
        if reach and exp not in kids:
            r['excl']+=1; detail[name].append((q[:24],'استبعد الصح'))
        r['removed']+=removed-(1 if (reach and exp not in kids) else 0)
    if len(tests)>=2:
        r=res['كل الفلاتر مع بعض']; r['fires']+=1
        if reach: r['reach']+=1
        kept=cand
        for name,f in tests.items(): kept=[y for y in kept if f(y)]
        kids=[y['id'] for y in kept]
        if reach and exp not in kids: r['excl']+=1; detail['كل الفلاتر مع بعض'].append((q[:24],'استبعد الصح'))
        r['removed']+=len(ids)-len(kids)-(1 if (reach and exp not in kids) else 0)
print('\n=== false-exclusion on the 337 held-out (raw candidate pool of 50, no repair)')
print('%-18s %6s %8s %8s %8s %10s'%('filter','fires','answer reachable','excluded correct','false-excl %','wrong candidates removed'))
for name in ['ماركة','شكل','تركيز','حجم','عدد','كل الفلاتر مع بعض']:
    r=res.get(name)
    if not r: continue
    p=100*r['excl']/r['reach'] if r['reach'] else 0
    print('%-18s %6d %8d %8d %7.1f%% %10d'%(name,r['fires'],r['reach'],r['excl'],p,r['removed']))
for name,rows in detail.items():
    print(name,'examples:',rows[:6])
