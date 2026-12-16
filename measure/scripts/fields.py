import json,re,collections,sys
sys.path.insert(0,'/tmp/cl/pilot')
from qnorm import parse, normalise
import brandmod
from brandmod import brand as brand_drug, allrows

AR='٠١٢٣٤٥٦٧٨٩'; EN='0123456789'
TR=str.maketrans(AR+'۰۱۲۳۴۵۶۷۸۹','0123456789'+'0123456789')
def digits(s): return (s or '').translate(TR)

SIZE_UNITS=[('لتر','لتر'),('كيلو','كجم'),('كجم','كجم'),('كج','كجم'),('مللي','مل'),('ملل','مل'),('مل','مل'),
            ('ملي','مل'),('جرام','جم'),('جم','جم'),('جالون','جالون'),('اونص','اوز'),('oz','اوز'),('ounce','اوز'),
            ('kg','كجم'),('ml','مل'),('gm','جم'),('g','جم'),('l','لتر'),('ل','لتر'),('باوند','باوند'),('lb','باوند')]
SIZE_RE=re.compile(r'(\d+(?:[.,]\d+)?)\s*(لتر|كيلو|كجم|كج|مللي|ملل|مل|ملي|جرام|جم|جالون|اونص|oz|ounce|kg|ml|gm|g|l|ل|باوند|lb)(?![a-z\u0621-\u064a])')
COUNT_W=['قرص','اقراص','أقراص','كبسولة','كبسولات','كبسوله','كيس','اكياس','أكياس','امبول','امبولات','فيال','شريط',
 'قطعة','قطعه','حبة','حبه','حبوب','سرنجة','سرنجه','سرنجات','باتش','باتشات','قلم','اقلام','لفة','لفه','منديل','حفاضة','حفاضه',
 'ساشيه','ساشي','كوب','عبوة','عبوه','زجاجة','زجاجه','قنينة','فوطه','فتلة','فتله','جرعة','جرعه','كيسين','اكياس']
COUNT_RE=re.compile(r'(\d+)\s*(%s)'%'|'.join(sorted(map(re.escape,COUNT_W),key=len,reverse=True)))
MULT_RE=re.compile(r'(\d+)\s*[x×*]\s*(\d+)|(\d+)\s*\'?s\b')
FORM_W=['كبسولات','كبسولة','كبسوله','اقراص','أقراص','امبول','امبولات','تحاميل','تحميلة','تحميله','بخاخة','بخاخه','بخاخ','محلول','معلق',
 'مرهم','كريم','قطرة','قطره','قطرات','لبوس','فوار','فيال','سبراي','سبري','اكياس','أكياس','شراب','قرص','حبوب','برشام','نقط','لاصق','جل',
 'كيس','مضمضة','مضمضه','غسول','شامبو','صابون','معجون','بودرة','بودره','مسحوق','ساشيه','حقن','سائل','سايل','مرطب','لوشن','سيروم','ماسك',
 'زيت','مناديل','فوط','حفاضات','شاي','قهوة','عصير','مياه','ماء','لبن','حليب','جبن','زبادي','مكرونة','ارز','رز','دقيق','سكر','ملح','عسل']
FORM_RE=re.compile('|'.join(sorted(map(re.escape,FORM_W),key=len,reverse=True)))
FLAV_W=['ليمون','ليموني','برتقال','برتقالي','فراولة','فراوله','تفاح','خوخ','مانجو','كولا','كرز','عنب','اناناس','أناناس','بطيخ','نعناع','عسل',
 'فانيليا','فانيلا','شوكولاتة','شوكولاته','كراميل','بندق','فستق','جوز','لوز','تمر','موز','رمان','توت','خالي الدسم','كامل الدسم','قليل الدسم',
 'منزوع الدسم','لايت','دايت','اطفال','أطفال','للاطفال','للأطفال','كيدز','رجالي','نسائي','حساسة','حساسه','جاف','دهني','عادي','فواكه','خضار',
 'دجاج','لحم','تونة','جبنة','شيدر','موزاريلا','بالعسل','بالمكسرات','سادة','ساده','مضغ','فوار']
FLAV_RE=re.compile('|'.join(sorted(map(re.escape,FLAV_W),key=len,reverse=True)))

def size_of(r):
    u=digits(r.get('unit') or '')
    m=SIZE_RE.search(u)
    if m:
        v=m.group(1).replace(',','.')+m.group(2)
        n=float(m.group(1).replace(',','.')); unit=m.group(2)
        base={'مل':1,'لتر':1000,'جم':1,'كجم':1000,'اوز':28.35,'باوند':453.6,'جالون':3785}.get(unit,1)
        return unit+':'+str(round(n*base,1)), u.strip()
    for src in (digits(r.get('name_ar') or ''), digits(r.get('name_en') or '')):
        m=SIZE_RE.search(src)
        if m:
            n=float(m.group(1).replace(',','.')); unit=m.group(2)
            base={'مل':1,'لتر':1000,'جم':1,'كجم':1000,'اوز':28.35,'باوند':453.6,'جالون':3785}.get(unit,1)
            return unit+':'+str(round(n*base,1)), (r.get('name_ar') or '')
    return '',''
def count_of(r):
    for src in (digits(r.get('name_ar') or ''), digits(r.get('name_en') or '')):
        m=COUNT_RE.search(src)
        if m: return m.group(1)
        m=MULT_RE.search(src)
        if m: return m.group(1) or m.group(3) or ''
    return ''
def form_of(r):
    nm=r.get('name_ar') or ''
    m=FORM_RE.search(nm)
    if m: return m.group(0)
    m=FORM_RE.search(r.get('name_en') or '')
    return m.group(0) if m else ''
def flav_of(r):
    m=FLAV_RE.search(r.get('name_ar') or '')
    if m: return m.group(0)
    m=FLAV_RE.search(r.get('name_en') or '')
    return m.group(0) if m else ''
STOPBRAND=set('كريم شراب اقراص كبسولات محلول بخاخ مرهم جل زيت مسحوق سائل بودرة لوشن سيروم شامبو صابون معجون ماسك مناديل فوط حفاضات شاي قهوة عصير مياه ماء لبن حليب جبن زبادي مكرونة ارز رز دقيق سكر ملح عسل شوكولاتة بسكوت حلوى مقرمشات منظف صابون تيشيرت بنطلون قميص طقم شورت جاكيت جينز فستان صندل حذاء مفتاح'.split())
def brand_b(r):
    nm=r.get('name_ar') or ''
    if ' من ' in nm:
        tail=nm.rsplit(' من ',1)[1]
        tail=re.split(r'\s*[-–|]\s*|\d',tail)[0].strip()
        if tail: return ' '.join(tail.split()[:3])
    en=(r.get('name_en') or '').split(' - ')[0].split(',')[0].strip()
    if en:
        toks=[t for t in en.split() if not re.fullmatch(r'[\d.,%/]+',t)]
        return ' '.join(toks[:2]).lower()
    return brand_drug(nm)

rows=allrows
def isdrug(r): return (r.get('category') or '').startswith('أدوي')
out=[]
for r in rows:
    d=isdrug(r)
    bd=brand_drug(r.get('name_ar') or '')
    bb=brand_b(r)
    b=bd if d else (bb or bd)
    p=parse(r.get('name_ar') or '')
    sz,src=size_of(r); ct=count_of(r); fm=form_of(r) or p.get('form',''); fl=flav_of(r)
    out.append(dict(id=str(r['id']),drug=d,name=r.get('name_ar') or '',brand=b,brand_alt=(bb if d else bd),
        size=sz,count=ct,form=fm,flav=fl,strength=p.get('strength',''),unit=digits(r.get('unit') or '')))
json.dump(out,open('/tmp/cl/pilot/fields.json','w'),ensure_ascii=False)
N=len(out); D=sum(1 for x in out if x['drug'])
print('N=%d drugs=%d nondrug=%d'%(N,D,N-D))
def cov(field):
    for lbl,sub in (('drugs',[x for x in out if x['drug']]),('non',[x for x in out if not x['drug']]),('all',out)):
        k=sum(1 for x in sub if x[field])
        print('  %-9s %-9s filled %6d / %6d  = %5.1f%%   empty %6d'%(field,lbl,k,len(sub),100*k/len(sub),len(sub)-k))
for f in ('brand','size','count','form','flav','strength'):
    cov(f)
print('\nany field empty (all five):', sum(1 for x in out if not (x['brand'] and x['size'] and x['count'] and x['form'] and x['flav'])))
print('name has no digit at all:', sum(1 for x in out if not re.search(r'\d',digits(x['name']))), ' drug:', sum(1 for x in out if x['drug'] and not re.search(r'\d',digits(x['name']))))
print('unit field empty:', sum(1 for x in out if not x['unit']))
print('brand_alt (the other rule) coverage:', sum(1 for x in out if x['brand_alt']))
