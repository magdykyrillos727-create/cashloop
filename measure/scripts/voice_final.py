import json, csv, random, collections, re
from brandmod import brand, words, allrows, FORMS, GEN
from qnorm import parse, normalise
g=open('/tmp/cl/pilot/verify_phon.py').read()
gen=g.split("sample=[")[0].split('from phon_key import key_of')[1]
ns={'json':json,'random':random,'collections':collections}
exec('from phon_key import key_of\n'+gen,ns); variant=ns['variant']
CLASS=[('مسكن',['مسكن','بنادول','بانادول','باراسيتامول','ايبوبروفين','ديكلوفين','اسبرين','كتافلام','فولتارين','بروفين','سيتال','ابيمول']),
       ('مضاد حيوي',['مضاد حيوي','اوجمنتين','اموكسيسيلين','ازيثرومايسين','سيبروفلوكساسين','كلاريثروميسين','دوكسيسيكلين','سيفاليكسين','سيفترياكسون','ميترونيدازول']),
       ('ضغط',['ضغط','املوديبين','ليزينوبريل','فالسارتان','كونكور','بيسوبرولول','اتينولول','اندباميد','هيدروكلوروثيازيد','كانديسارتان','نيفيديبين','كارفيديلول']),
       ('سكر',['سكر','ميتفورمين','جليمبريد','انسولين','سيتاجليبتين','جلوكوفاج','دياميكرون','امباجليفلوزين','بيوجليتازون','ليناجليبتين']),
       ('فيتامينات',['فيتامين','كالسيوم','حديد','زنك','اوميجا','ماغنسيوم','فوليك','ب12','د3']),
       ('جلدية',['كريم','مرهم','لوشن','سيروم','غسول','شامبو'])]
def _toks(nm):
    return [t[2:] if t.startswith('ال') and len(t)>3 else t for t in normalise(nm).split()]
def klass(nm):
    toks=set(_toks(nm)); joined=' '+' '.join(_toks(nm))+' '
    for k,ws in CLASS:
        for w in ws:
            wn=normalise(w)
            if (' '+wn+' ') in joined if ' ' in wn else (wn in toks): return k
    return 'أخرى'
Q50=json.load(open('/tmp/cl/pilot/questions50.json'))
Q91=[x for x in json.load(open('/tmp/cl/questions.json')) if x.get('exp_id')]
used={str(x['exp_id']) for x in Q50+Q91 if x.get('exp_id')}
disp={str(o['id']) for o in json.load(open('/tmp/cl/pilot/writings.json'))}
ho={str(x['exp_id']) for x in json.load(open('/tmp/cl/pilot/heldout.json'))['clean']}
by=collections.defaultdict(list)
for r in allrows:
    i=str(r['id'])
    if not (r.get('category') or '').startswith('أدوي') or i in used or i in disp or i in ho: continue
    b=brand(r.get('name_ar') or '')
    if len(b)<4 or b in GEN: continue
    by[klass(r.get('name_ar') or '')].append(r)
SPOKEN={'500':'خمسمية','1000':'ألف','250':'ميتين وخمسين','100':'مية','50':'خمسين','20':'عشرين','10':'عشرة','5':'خمسة',
        '40':'أربعين','30':'تلاتين','80':'تمانين','25':'خمسة وعشرين','75':'خمسة وسبعين','150':'مية وخمسين','200':'ميتين',
        '400':'ربعمية','600':'ستمية','300':'تلتمية','2':'اتنين','3':'تلاتة','4':'أربعة','12.5':'اتناشر ونص'}
random.seed(11)
def make_q(r):
    b=brand(r.get('name_ar') or ''); fw=[t for t in words(r.get('name_ar') or '') if t in FORMS]
    k=random.choice([0,1,2])
    if k==1 and fw: return '%s %s'%(fw[0],b)
    if k==2:
        raw=next((t for t in words(r.get('name_ar') or '') if t[:1].isdigit()),'')
        if raw: return '%s %s'%(b,raw)
    return b
order=['مسكن','مضاد حيوي','ضغط','سكر','فيتامينات','جلدية']
clean=[]
for k in order:
    cand=by.get(k,[])[:]; random.shuffle(cand)
    take=3 if k=='جلدية' else 2
    for r in cand[:take]: clean.append((k,r))
while len(clean)<15:
    for k in order:
        if len(clean)>=15: break
        cand=by.get(k,[])
        for r in cand:
            if (k,r) in clean: continue
            clean.append((k,r)); break
clean=clean[:15]
out=[]; seen=set()
for k,r in clean:
    q=make_q(r)
    if q in seen: continue
    seen.add(q); out.append(dict(split='clean',cls=k,q=q,r=r))
mut=[]
for x in out:
    for _ in range(15):
        m=variant(x['q'])
        if normalise(m)==normalise(x['q']): continue
        if re.sub(r'\D','',m)!=re.sub(r'\D','',x['q']): continue
        mut.append(dict(split='mutated',cls=x['cls'],q=m,r=x['r'])); break
spoken=[]
for k in ['مسكن','مضاد حيوي','ضغط','سكر','فيتامينات','جلدية']:
    if len(spoken)>=5: break
    for r in by.get(k,[]):
        p=parse(r.get('name_ar') or ''); b=brand(r.get('name_ar') or '')
        m=re.match(r'^(\d+(?:\.\d+)?)\s*(mg|g|mcg)$',p['strength'].split('+')[0] or '')
        if not m or len(b)<5: continue
        num=m.group(1); num=num[:-2] if num.endswith('.0') else num
        if num not in SPOKEN: continue
        spoken.append(dict(split='spoken',cls=k,q='عايز %s %s'%(b,SPOKEN[num]),r=r)); break
rows=out+mut+spoken
with open('/downloads/voice_eval_questions.csv','w',newline='',encoding='utf-8') as f:
    w=csv.writer(f); w.writerow(['query_id','query_text','expected_sku','expected_name','split','class','expected_id'])
    for i,x in enumerate(rows,1):
        r=x['r']; w.writerow(['v%02d'%i,x['q'],r.get('sku') or '',r.get('name_ar') or '',x['split'],x['cls'],str(r['id'])])
print('rows %d'%len(rows), collections.Counter(x['split'] for x in rows).most_common())
print('classes:', collections.Counter(x['cls'] for x in rows).most_common())
for x in rows: print('  %-8s %-10s %-24s -> %s'%(x['split'],x['cls'],x['q'][:24],(x['r'].get('name_ar') or '')[:42]))
