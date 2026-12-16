import json,re,collections,random,sys
sys.path.insert(0,'/tmp/cl/pilot')
from qnorm import parse, normalise
from brandmod import brand as brand_drug, allrows, GEN
rows=allrows
AR='٠١٢٣٤٥٦٧٨٩'; TR=str.maketrans(AR+'۰۱۲۳۴۵۶۷۸۹','0123456789'*2)
def digits(s): return (s or '').translate(TR)
def isdrug(r): return (r.get('category') or '').startswith('أدوي')
LEX=collections.Counter()
for r in rows:
    if isdrug(r):
        b=brand_drug(r.get('name_ar') or '')
        if b: LEX[b]+=1
LEXS=set(LEX)
SIZE_RE=re.compile(r'(\d+(?:[.,]\d+)?)\s*(لتر|كيلو|كجم|كج|مللي|ملل|مل|ملي|جرام|جم|جالون|اونص|oz|ounce|kg|ml|gm|g|l|ل|باوند|lb)(?![a-z\u0621-\u064a])')
BASE={'مل':1,'لتر':1000,'جم':1,'كجم':1000,'اوز':28.35,'باوند':453.6,'جالون':3785}
COUNT_W=['قرص','اقراص','أقراص','كبسولة','كبسولات','كبسوله','كبسول','كيس','اكياس','أكياس','امبول','امبولات','فيال','شريط',
 'قطعة','قطعه','حبة','حبه','حبوب','سرنجة','سرنجه','سرنجات','باتش','باتشات','قلم','اقلام','لفة','لفه','منديل','حفاضة','حفاضه',
 'ساشيه','ساشي','كوب','عبوة','عبوه','زجاجة','زجاجه','قنينة','فوطه','فتلة','فتله','جرعة','جرعه','فلتر','فلاتر','برشام','نقطة','نقطه']
COUNT_RE=re.compile(r'(\d+)\s*(%s)'%'|'.join(sorted(map(re.escape,COUNT_W),key=len,reverse=True)))
MULT_RE=re.compile(r'(\d+)\s*[x×*]\s*(\d+)')
FORM_W=['كبسولات','كبسولة','كبسوله','كبسول','اقراص','أقراص','امبول','امبولات','تحاميل','تحميلة','تحميله','بخاخة','بخاخه','بخاخ','محلول','معلق',
 'مرهم','كريم','قطرة','قطره','قطرات','لبوس','فوار','فيال','سبراي','سبري','اكياس','أكياس','شراب','قرص','حبوب','برشام','نقط','لاصق','جل',
 'كيس','مضمضة','مضمضه','غسول','شامبو','صابون','معجون','بودرة','بودره','مسحوق','ساشيه','حقن','سائل','سايل','مرطب','لوشن','سيروم','ماسك',
 'زيت','مناديل','فوط','حفاضات','شاي','قهوة','عصير','مياه','ماء','لبن','حليب','جبن','زبادي','مكرونة','ارز','رز','دقيق','سكر','ملح','عسل',
 'مكمل','فيتامين','حفاض','رول','شمع','عطر','برفان','مزيل','ديو','منعم','منظف','معطر','مبيد','بطارية']
FORM_RE=re.compile('|'.join(sorted(map(re.escape,FORM_W),key=len,reverse=True)))
FLAV_W=['ليمون','ليموني','برتقال','برتقالي','فراولة','فراوله','تفاح','خوخ','مانجو','كولا','كرز','عنب','اناناس','أناناس','بطيخ','نعناع','عسل',
 'فانيليا','فانيلا','شوكولاتة','شوكولاته','كراميل','بندق','فستق','جوز','لوز','تمر','موز','رمان','توت','خالي الدسم','كامل الدسم','قليل الدسم',
 'منزوع الدسم','لايت','دايت','اطفال','أطفال','للاطفال','للأطفال','كيدز','رجالي','نسائي','حساسة','حساسه','جاف','دهني','فواكه','خضار',
 'دجاج','لحم','تونة','شيدر','موزاريلا','بالعسل','سالمون','تونا','جمبري','سبايسي','حار','مضغ','فوار','اكسترا','ماكس']
FLAV_RE=re.compile('|'.join(sorted(map(re.escape,FLAV_W),key=len,reverse=True)))
GENW=set(GEN)|set('كريم شراب اقراص كبسولات محلول بخاخ مرهم جل زيت مسحوق سائل بودرة لوشن سيروم شامبو صابون معجون ماسك مناديل فوط حفاضات شاي قهوة عصير مياه ماء لبن حليب جبن زبادي مكرونة ارز رز دقيق سكر ملح عسل شوكولاتة بسكوت حلوى مقرمشات منظف تيشيرت بنطلون قميص طقم شورت جاكيت جينز فستان صندل حذاء شاورما ماكينة صانعة جهاز عدد علبة عبوة قطعة حجم مقاس لون اصلي مستورد'.split())
def size_of(r):
    u=digits(r.get('unit') or '')
    for src in (u, digits(r.get('name_ar') or ''), digits(r.get('name_en') or '')):
        m=SIZE_RE.search(src)
        if m:
            n=float(m.group(1).replace(',','.')); un=m.group(2); base=BASE.get(un,1)
            return '%s:%g'%(un,n*base)
    return ''
def count_of(r):
    for src in (digits(r.get('name_ar') or ''), digits(r.get('name_en') or '')):
        m=COUNT_RE.search(src)
        if m: return m.group(1)
        m=MULT_RE.search(src)
        if m: return m.group(1)
    return ''
def form_of(r):
    for src in (r.get('name_ar') or '', r.get('name_en') or ''):
        m=FORM_RE.search(src)
        if m: return m.group(0)
    return ''
def flav_of(r):
    for src in (r.get('name_ar') or '', r.get('name_en') or ''):
        m=FLAV_RE.search(src)
        if m: return m.group(0)
    return ''
def brand2(r):
    nm=r.get('name_ar') or ''
    toks=normalise(nm).split()
    for t in toks:
        if t in LEXS: return t
    if ' من ' in nm:
        tail=nm.rsplit(' من ',1)[1]
        tail=re.split(r'[-–|،,]|\d',tail)[0].strip()
        w=[x for x in tail.split() if normalise(x) not in GENW]
        if w: return ' '.join(w[:2])
    en=(r.get('name_en') or '').split(' - ')[0].split(',')[0].strip()
    if en:
        w=[t for t in en.split() if not re.fullmatch(r'[\d.,%/×*]+',t) and normalise(t) not in GENW]
        if w:
            o=[w[0]]
            for t in w[1:3]:
                if normalise(t)!=normalise(o[-1]): o.append(t)
            return ' '.join(o).lower().strip('.,-')
    w=[t for t in toks if t not in GENW and not re.fullmatch(r'[\d.,%]+',t) and len(t)>1]
    return w[0] if w else ''
out=[]
for r in rows:
    d=isdrug(r); nm=r.get('name_ar') or ''
    p=parse(nm); st=p.get('strength','')
    if st and '+' not in st: st=re.sub(r'(?<=[0-9])g(?![a-z])','',st)
    b=brand_drug(nm) if d else brand2(r)
    out.append(dict(id=str(r['id']),drug=d,name=nm,brand=b,size=size_of(r),count=count_of(r),
                    form=form_of(r) or p.get('form',''),flav=flav_of(r),strength=st,inlex=(normalise(b) in LEXS)))
json.dump(out,open('/tmp/cl/pilot/fields2.json','w'),ensure_ascii=False)
N=len(out); D=[x for x in out if x['drug']]; ND=[x for x in out if not x['drug']]
print('N=%d drugs=%d nondrug=%d'%(N,len(D),len(ND)))
print('\n=== coverage')
for f in ('brand','size','count','form','flav','strength'):
    a=sum(1 for x in out if x[f]); d=sum(1 for x in D if x[f]); n=sum(1 for x in ND if x[f])
    print('%-9s all %6d/%6d %5.1f%% | drugs %6d/%6d %5.1f%% | non %6d/%6d %5.1f%%'%(f,a,N,100*a/N,d,len(D),100*d/len(D),n,len(ND),100*n/len(ND)))
print('\nbrand known in drug lexicon:',sum(1 for x in out if x['inlex']),'/',N)
def uniq(f,sub):
    c=collections.Counter(f(x) for x in sub); u=sum(1 for x in sub if c[f(x)]==1)
    return u,len(sub),100*u/len(sub)
keys=[('brand',lambda x:(x['brand'],)),('brand+size',lambda x:(x['brand'],x['size'])),
 ('brand+count',lambda x:(x['brand'],x['count'])),('brand+size+form',lambda x:(x['brand'],x['size'],x['form'])),
 ('brand+strength',lambda x:(x['brand'],x['strength'])),('brand+strength+count',lambda x:(x['brand'],x['strength'],x['count'])),
 ('brand+strength+count+form',lambda x:(x['brand'],x['strength'],x['count'],x['form'])),
 ('brand+size+count+form',lambda x:(x['brand'],x['size'],x['count'],x['form'])),
 ('brand+size+count+form+flav',lambda x:(x['brand'],x['size'],x['count'],x['form'],x['flav'])),
 ('all six',lambda x:(x['brand'],x['size'],x['count'],x['form'],x['flav'],x['strength'])),
 ('full name',lambda x:(x['name'],))]
print('\n%-32s %-20s %-20s'%('key','drugs','all'))
for nm,f in keys:
    u1,n1,p1=uniq(f,D); u2,n2,p2=uniq(f,out)
    print('%-32s %5d/%5d %5.1f%%   %5d/%5d %5.1f%%'%(nm,u1,n1,p1,u2,n2,p2))
print('\n=== ambiguity left on brand+strength+count+form (drugs)')
k=lambda x:(x['brand'],x['strength'],x['count'],x['form'])
c=collections.Counter(k(x) for x in D)
amb=[x for x in D if c[k(x)]>1]
print('not unique:',len(amb),'in groups:',len({k(x) for x in amb}))
print('group sizes:',dict(sorted(collections.Counter(c[k(x)] for x in amb).items())[:6]))
print('\n=== sanity non-drug 10')
random.seed(3)
for x in random.sample(ND,10): print('%-50s -> %-20s | S=%-8s C=%-3s F=%-7s T=%s'%(x['name'][:50],x['brand'][:20],x['size'],x['count'],x['form'],x['flav']))
print('\n=== sanity drugs 8')
for x in random.sample(D,8): print('%-50s -> %-16s | S=%-8s C=%-3s F=%-7s ST=%s'%(x['name'][:50],x['brand'][:16],x['size'],x['count'],x['form'],x['strength']))
