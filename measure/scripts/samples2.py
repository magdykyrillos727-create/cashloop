import json,re,collections,random,sys,csv
sys.path.insert(0,'/tmp/cl/pilot')
from qnorm import normalise
out=json.load(open('/tmp/cl/pilot/fields5.json'))
N=len(out)
FORMJ=set('كريم شراب اقراص قرص كبسولات كبسوله كبسول محلول بخاخ مرهم جل زيت مسحوق سائل بودره لوشن سيروم شامبو صابون معجون ماسك شاي قهوه عصير مياه ماء لبن حليب جبن زبادي مكرونه ارز رز دقيق سكر ملح عسل شوكولاتة بسكوت حلوى مقرمشات منظف تيشيرت بنطلون قميص شورت جاكيت جينز فستان صندل حذاء حفاضات مناديل فوط علبه عبوه قطعه'.split())
UNITW=set('مل ملل جم جرام مجم مج لتر كجم كيلو قرص اقراص كبسوله كبسولات شريط عبوه علبه قطعه قطع كيس اكياس فيال امبول منديل غسله حبه وحده وحدات mg ml g kg iu mcg % ٪'.split())
FOODW=set('شاي قهوة عصير مياه ماء لبن حليب جبن زبادي مكرونه ارز رز دقيق سكر ملح عسل شوكولاتة بسكوت حلوى مقرمشات'.split())
DRUGW=set('كبسولات كبسولة كبسوله كبسول اقراص قرص امبول امبولات تحاميل تحميلة فيال لبوس حقن فوار'.split())
bc=collections.Counter(x['brand'] for x in out)
def fb(x):
    b=x['brand']
    if not b: return 'فاضية'
    if re.search(r'\d',b): return 'فيها رقم'
    if b in FORMJ: return 'كلمة شكل'
    if b in UNITW: return 'وحدة'
    if len(b.replace(' ',''))<=2: return 'حرف أو حرفين'
    if len(b.split())>2: return 'أكتر من كلمتين'
    return 'سليمة'
def fs(x):
    v=x['size']
    if not v: return 'فاضي'
    u,n=v.split(':'); n=float(n)
    if n<=0: return 'صفر'
    if u in ('مل','جم') and n<5: return 'صغير جدا'
    if u=='مل' and n>5000: return 'كبير جدا'
    if u=='جم' and n>20000: return 'كبير جدا'
    return 'سليم'
def fc(x):
    v=x['count']
    if not v: return 'فاضي'
    n=int(v)
    if n<=0: return 'صفر'
    if n>500: return 'أكتر من ٥٠٠'
    if x['size'] and v==x['size'].split(':')[1].split('.')[0]: return 'نفس رقم الحجم'
    return 'سليم'
def ff(x):
    v=x['form']
    if not v: return 'فاضي'
    if x['drug'] and v in FOODW: return 'كلمة أكل في صف دوا'
    if (not x['drug']) and v in DRUGW: return 'كلمة دوا في صف غير دوا'
    return 'سليم'
def fst(x):
    v=x['strength']
    if not v: return 'فاضي'
    if not re.search(r'mg|mcg|iu|%',v): return 'مل/جم = حجم مش تركيز'
    nums=[float(t) for t in re.findall(r'\d+(?:\.\d+)?',v)]
    if any(n>20000 for n in nums): return 'رقم كبير جدا'
    if x['count'] and any(abs(n-float(x['count']))<0.001 for n in nums): return 'نفس رقم العدد'
    return 'سليم'
def fln(x):
    v=x.get('line2') or ''
    if not v: return 'فاضي'
    if re.search(r'\d',v): return 'فيه رقم'
    if len(v.split())==1 and v in FORMJ: return 'كلمة شكل'
    return 'سليم'
FIELDS=[('brand','brand',fb),('size','size',fs),('count','count',fc),('form','form',ff),('strength','strength',fst),('line','line2',fln)]
random.seed(2026)
print('=== flags per field')
for key,attr,fl in FIELDS:
    filled=[x for x in out if x.get(attr)]
    c=collections.Counter(fl(x) for x in filled)
    ok=c.get('سليمة',0)+c.get('سليم',0)
    print('%-9s filled %6d | مفيش علامة %6d = %5.1f%% | %s'%(key,len(filled),ok,100*ok/len(filled),dict(c.most_common(4))))
for key,attr,fl in FIELDS:
    filled=[x for x in out if x.get(attr)]
    samp=random.sample(filled,100)
    with open('/downloads/sample_%s.csv'%key,'w',newline='',encoding='utf-8-sig') as f:
        w=csv.writer(f); w.writerow(['id','الاسم','القيمة المستخرجة','الملاحظة الميكانيكية','دوا'])
        for x in samp: w.writerow([x['id'],x['name'],x[attr],fl(x),'نعم' if x['drug'] else 'لا'])
    print('wrote /downloads/sample_%s.csv'%key)
short=[x for x in out if x['brand'] and len(x['brand'].replace(' ',''))<=2]
c=collections.Counter(x['brand'] for x in short)
print('\n1-2 letter brands: rows %d distinct %d'%(len(short),len(c)))
print('top:',c.most_common(15))
cls=collections.Counter()
for x in short:
    b=x['brand']
    cls['كلمة شكل' if b in FORMJ else 'وحدة' if b in UNITW else 'متكررة (ماركة حقيقية)' if bc[b]>=2 else 'حرفين مش معروف']+=1
print(cls)
for thr in (2,3,5):
    rec={b for b,c2 in bc.items() if c2>=thr}
    print('lexicon >=%d: brands %d, rows %.1f%%'%(thr,len(rec),100*sum(c2 for b,c2 in bc.items() if b in rec)/N))
print('\n=== line dictionary')
GEN=FORMJ|{'للبشره','للبشرة','بال','من','على','في','مع','او','أو','اكسترا','ماكس','بلس','فورت','جديد','اول','الاول','للغسيل','متعدد','الاغراض'}
def rem(x):
    toks=normalise(x['name']).split()
    drop=set(normalise(x['brand']).split())
    for f in ('size','count','form','flav','strength'):
        drop|=set(normalise(x[f] or '').split())
    return [t for t in toks if t not in drop and t not in GEN and len(t)>1 and not re.search(r'\d',t)]
D=[x for x in out if x['drug']]
cnt=collections.Counter()
for x in D:
    for t in set(rem(x)): cnt[t]+=1
for thr in (3,5):
    DIC={t for t,c2 in cnt.items() if c2>=thr}
    for x in out:
        hits=[t for t in normalise(x['name']).split() if t in DIC]
        x['line_d%d'%thr]=' '.join(hits[:2])
    def uniq(f,sub):
        c2=collections.Counter(f(x) for x in sub); u=sum(1 for x in sub if c2[f(x)]==1); return u,len(sub),100*u/len(sub)
    print('dictionary thr=%d size=%d'%(thr,len(DIC)))
    for nm,f in [('no line',lambda x:(x['brand'],x['strength'],x['count'],x['form'])),
                 ('free remainder',lambda x:(x['brand'],x['strength'],x['count'],x['form'],x.get('line2'))),
                 ('dictionary',lambda x:(x['brand'],x['strength'],x['count'],x['form'],x['line_d%d'%thr]))]:
        u1,n1,p1=uniq(f,D); u2,n2,p2=uniq(f,out)
        print('  %-16s drugs %5d/%5d %5.1f%% | all %5d/%5d %5.1f%%'%(nm,u1,n1,p1,u2,n2,p2))
    print('  coverage thr=%d: drugs %.1f%% | all %.1f%%'%(thr,100*sum(1 for x in D if x['line_d%d'%thr])/len(D),100*sum(1 for x in out if x['line_d%d'%thr])/N))
print('distinct remainder tokens in drugs:',len(cnt),'| >=3:',sum(1 for t,c2 in cnt.items() if c2>=3))
json.dump(out,open('/tmp/cl/pilot/fields6.json','w'),ensure_ascii=False)
