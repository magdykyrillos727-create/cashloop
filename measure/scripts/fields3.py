import json,re,collections,random
out=json.load(open('/tmp/cl/pilot/fields2.json'))
B=r'(?<![\u0621-\u064a])'
E=r'(?![\u0621-\u064a])'
FORM_W=['كبسولات','كبسولة','كبسوله','كبسول','اقراص','أقراص','امبول','امبولات','تحاميل','تحميلة','بخاخة','بخاخه','بخاخ','محلول','معلق',
 'مرهم','كريم','قطرة','قطره','قطرات','لبوس','فوار','فيال','سبراي','اكسبري','اكياس','أكياس','شراب','قرص','حبوب','برشام','نقط','لاصق','جل',
 'كيس','مضمضة','مضمضه','غسول','شامبو','صابون','معجون','بودرة','بودره','مسحوق','ساشيه','حقن','سائل','سايل','مرطب','لوشن','سيروم','ماسك',
 'زيت','مناديل','فوط','حفاضات','شاي','قهوة','عصير','مياه','ماء','لبن','حليب','جبن','زبادي','مكرونة','ارز','رز','دقيق','سكر','ملح','عسل',
 'فيتامين','حفاض','رول','شمع','عطر','برفان','مزيل','ديو','منعم','منظف','معطر','مبيد','بطارية']
FORM_RE=re.compile(B+'(?:ال)?(?:'+'|'.join(sorted(map(re.escape,FORM_W),key=len,reverse=True))+')'+E)
FLAV_W=['ليمون','ليموني','برتقال','برتقالي','فراولة','فراوله','تفاح','خوخ','مانجو','كولا','كرز','عنب','اناناس','أناناس','بطيخ','نعناع','عسل',
 'فانيليا','فانيلا','شوكولاتة','شوكولاته','كراميل','بندق','فستق','جوز','لوز','تمر','موز','رمان','توت','خالي الدسم','كامل الدسم','قليل الدسم',
 'منزوع الدسم','لايت','دايت','اطفال','أطفال','للاطفال','للأطفال','كيدز','رجالي','نسائي','حساسة','حساسه','جاف','دهني','فواكه','خضار',
 'دجاج','لحم','تونة','شيدر','موزاريلا','بالعسل','سالمون','تونا','جمبري','سبايسي','حار','مضغ','اكسترا','ماكس']
FLAV_RE=re.compile(B+'(?:ال)?(?:'+'|'.join(sorted(map(re.escape,FLAV_W),key=len,reverse=True))+')'+E)
for x in out:
    m=FORM_RE.search(x['name']); x['form']=m.group(0) if m else ''
    m=FLAV_RE.search(x['name']); x['flav']=m.group(0) if m else ''
json.dump(out,open('/tmp/cl/pilot/fields3.json','w'),ensure_ascii=False)
N=len(out); D=[x for x in out if x['drug']]; ND=[x for x in out if not x['drug']]
print('N=%d drugs=%d non=%d'%(N,len(D),len(ND)))
for f in ('brand','size','count','form','flav','strength'):
    a=sum(1 for x in out if x[f]); d=sum(1 for x in D if x[f]); n=sum(1 for x in ND if x[f])
    print('%-9s all %6d/%6d %5.1f%% | drugs %6d/%6d %5.1f%% | non %6d/%6d %5.1f%%'%(f,a,N,100*a/N,d,len(D),100*d/len(D),n,len(ND),100*n/len(ND)))
# flavour applicability
FOOD={'مشروبات','بقالة','وجبات خفيفة','البان','مجمدات','مخبوزات','حلويات','مكسرات','توابل','زيوت','فطور','اطفال','أطفال'}
food=[x for x in out if any(x['name'] and True for _ in [0])]
rows=json.load(open('/tmp/cl/pilot/full18067.json'))
cat={str(r['id']):(r.get('category') or '') for r in rows}
food=[x for x in out if cat.get(x['id'],'') in FOOD]
print('food-ish rows',len(food),'flav filled',sum(1 for x in food if x['flav']),'=%.1f%%'%(100*sum(1 for x in food if x['flav'])/max(1,len(food))))
print('categories present:',collections.Counter(cat.values()).most_common(8))
# strength purity
sz=0
for x in D:
    if x['strength'] and not re.search(r'mg|mcg|iu|%',x['strength']): sz+=1
print('drug strength entries that are ml/g only (i.e. size not strength):',sz,'of',sum(1 for x in D if x['strength']))
def uniq(f,sub):
    c=collections.Counter(f(x) for x in sub); u=sum(1 for x in sub if c[f(x)]==1); return u,len(sub),100*u/len(sub)
keys=[('brand',lambda x:(x['brand'],)),('brand+size',lambda x:(x['brand'],x['size'])),
 ('brand+count',lambda x:(x['brand'],x['count'])),('brand+size+form',lambda x:(x['brand'],x['size'],x['form'])),
 ('brand+strength',lambda x:(x['brand'],x['strength'])),('brand+strength+count',lambda x:(x['brand'],x['strength'],x['count'])),
 ('brand+strength+count+form',lambda x:(x['brand'],x['strength'],x['count'],x['form'])),
 ('brand+size+count+form',lambda x:(x['brand'],x['size'],x['count'],x['form'])),
 ('brand+size+count+form+flav',lambda x:(x['brand'],x['size'],x['count'],x['form'],x['flav'])),
 ('all six',lambda x:(x['brand'],x['size'],x['count'],x['form'],x['flav'],x['strength'])),
 ('full name',lambda x:(x['name'],))]
print()
for nm,f in keys:
    u1,n1,p1=uniq(f,D); u2,n2,p2=uniq(f,out)
    print('%-30s drugs %5d/%5d %5.1f%% | all %5d/%5d %5.1f%%'%(nm,u1,n1,p1,u2,n2,p2))
bc=collections.Counter(x['brand'] for x in out)
rec=sum(c for b,c in bc.items() if c>=2)
print('\nbrands total %d ; rows whose brand recurs (>=2 products) %d = %.1f%% ; one-off brand rows %d'%(len(bc),rec,100*rec/N,N-rec))
print('rows with brand empty',sum(1 for x in out if not x['brand']))
print('rows with no field at all',sum(1 for x in out if not any(x[f] for f in ('brand','size','count','form','flav','strength'))))
print('\n=== sanity non-drug 10 (fixed form/flav)')
random.seed(11)
for x in random.sample(ND,10): print('%-50s -> %-20s | S=%-8s C=%-3s F=%-7s T=%s'%(x['name'][:50],x['brand'][:20],x['size'],x['count'],x['form'],x['flav']))
