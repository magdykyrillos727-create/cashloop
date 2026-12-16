import json,re,collections,sys,csv,io
sys.path.insert(0,'/tmp/cl/pilot')
from qnorm import normalise
out=json.load(open('/tmp/cl/pilot/fields8.json'))
N=len(out)
def uh(w): return (w or '').replace('ة','ه').replace('أ','ا').replace('إ','ا').replace('آ','ا')
CATRAW='''طقم بنطلون قميص شورت جاكيت جينز فستان صندل حذاء حذاا حزاء سنيكر سنيكرز تيشيرت تىشيرت بلوزه بلوزة عباية عبايه
غسول كريم شامبو صابون معجون عيش بطاطس مسحوق حليب لبن جبن زبادي مكرونة ارز رز دقيق سكر ملح عسل شاي قهوة عصير مياه ماء
بسكوت حلوى شوكولاتة مقرمشات منظف مناديل فوط معطر مزيل لوشن سيروم ماسك بلسم تونر ماسكارا غسالة اطباق أطباق غساله
احمر أسود اسود ابيض أبيض ازرق أزرق رمادي رصاصي رصاصى بيج بني اخضر أخضر اصفر أصفر وردي زيتوني كحلي موف برتقالي ذهبي فضي
كبسولات كبسولة كبسوله كبسول اقراص أقراص قرص امبول امبولات تحاميل تحميلة بخاخ محلول مرهم قطرة قطره لبوس فوار فيال سبراي
اكياس شراب حبوب برشام نقط لاصق جل كيس مضمضة بودرة سائل مرطب غسيل مبيض معقم مطهر منعم عبوة علبة قطعة عدد حجم مقاس لون الوان
اصلي مستورد للبشرة للبشره للشعر للاطفال للرجال للنساء للعنايه للعناية رجالي نسائي نسايي حريمي ولادي اطفال أطفال كبار صغار
جاف دهني حساسة عادي جديد قطع شريط زجاجة قنينة فتلة حبة وحدة وحدات ساشيه فلتر فلاتر قلم اقلام سرنجة باتش لفة رول شمع عطر برفان
ديودرنت مشروب مشروبات حلويات مخبوزات مجمدات البان بقالة منظفات ورقيات عناية ادوية أدوية مكمل فيتامين فيتامينات
رياضي رياضيه استربس علاج للعلاج كحه برد سعال خافض مسكن مضاد مبيضه معدنيه غازيه مشكل مشكله
مجم مل جم لتر كجم مج ملجم ميكروجرام وحده وحدات مهبلي فارما فارماسي اكتوبر أكتوبر قطن بوليستر جلد سنيكرز
نيو كولد كوبي كوبى ديبفريز فريش تي دي بطاطس استربس عيش
fresh chicken liver beef milk cheese butter juice water bread potato potatoes tomato pasta rice sugar salt soap shampoo cream'''.split()
CAT={uh(x) for x in CATRAW}
DESC={uh(x) for x in '''للتحميص التحميص المطحون المطحونة الطازج الطازجة الفاخر الفاخرة الاصلي جامبو عائلي كبير صغير اكسترا سوبر ماكس
بلس فورت دوبل دبل سوفت لايت سادة ساده كلاسيك بريميوم برميوم ادفانس ادڤانس خاص مميز جديد اوتوماتيك اتوماتيك مركزة مركز
معتدل خفيف خفيفه ثقيل قوي جولد جولد'''.split()}
FORM={uh(x) for x in '''كريم شراب اقراص قرص كبسولات كبسوله كبسول محلول بخاخ مرهم جل مسحوق سائل بودرة لوشن سيروم شامبو صابون معجون ماسك
بلسم تونر قطرة قطره لبوس فوار فيال امبول تحاميل حقن كيس اكياس غسول معطر مزيل منعم منظف مبيض معقم مطهر مناديل فوط حفاضات زيت'''.split()}
KNOWN={'ليبتون','نسكافيه','كلوركس','بريل','جهينة','نستله','كادبوري','كوكاكولا','بيبسي','شيبسي','دوريتوس','لوريال','نيفيا','ديتول',
'لايف بوي','سنسوداين','كولجيت','اريال','بيرسيل','فيري','فاين','مولفيكس','اولكر','ايديتا','المراعي','بيتي','نادك','تويننجز',
'العروبه','ابو عوف','امتنان','زين','هاي نوكس','تراي كير','لونا','اكوا ايس','نانو ريبير','بيو سولاري','هيرشيز','كيتكات','جالاكسي',
'هاينز','ايفا','دوف','ريكسونا','بانتين','سنتروم','بروفين','بنادول','اوجمنتين','كونجستال','كتافلام','فولتارين','زنتاك','فيتاسيد',
'سيباميد','بيوديرما','افين','سيتافيل','لاروش','جونسون','بيبانثين','اوندا','نايك','اديداس','بوما','ريبوك','ليفايز','زارا','مانجو',
'مولتسان','شلال','ماكسيل','فيبا','داوني','تايد','جيف','سيلكت','هاربيك','داك','دومتي','جرين لاند','لافيدا','هيلز','سنتاليفاي','جاست',
'بيفوفال','فيزون','متونكس','جانوميت','بريكسين','بناديل','فيكس','ايفا سكين','بي اند بي','صن كروس','سي زنك','شاي احمد','احمد تي',
'اوكسي','ايجوير','اندورا','هايبر وان','هايبرون','كارفور','سبينس','سعودي','خير','الفا','بيتا','جورميه','هايبر','فريش','ديبفريز',
'samsung','lg','apple','sony','hp','dell','nike','adidas','puma','reebok','levis','zara','mango','avon','dove','eva','sunsilk',
'pantene','clear','head','nivea','colgate','sensodyne','gillette','venus','always','whisper','pampers','huggies','fine','mol','fix',
'kleenex','lipton','nescafe','maggi','knorr','heinz','cadbury','nestle','pepsi','coca','fanta','sprite','mirinda','schweppes',
'ariel','persil','tide','omo','downy','comfort','clorox','domestos','pril','fairy','cif','johnson','bayer','novartis','pfizer',
'abc','hyperone','carrefour','spinneys','seoudi','onda','avon','loreal','garnier','ponds','vaseline','sally','oxy'}
def toks(nm): return normalise(nm).replace('-',' ').split()
head=collections.Counter(); anytok=collections.Counter()
for x in out:
    t=toks(x['name'])[:4]
    for n in (1,2):
        if len(t)>=n: head[' '.join(t[:n])]+=1
    for w in t: anytok[w]+=1
def okword(w):
    if len(w)<3 or re.search(r'\d',w): return False
    w2=w[2:] if w.startswith('ال') and len(w)>3 else w
    for s in (uh(w),uh(w2)):
        if s in CAT or s in FORM or s in DESC: return False
    return True
LEX2={g for g,c in head.items() if c>=3 and ' ' in g and all(okword(w) for w in g.split())}
LATIN_STOP={'the','and','with','for','new','soft','plus','max','free','pack','offer','value','family','regular','spicy','duty',
 'care','on','fresh','chicken','liver','beef','milk','water','oil','tea','coffee','rice','sugar','salt','soap','shampoo','cream'}
def brand6(x):
    t=toks(x['name'])
    for n in (3,2,1):
        for i in range(0,min(len(t),6)):
            if i+n<=len(t):
                g=' '.join(t[i:i+n])
                if g in KNOWN: return g,'مؤكد (قايمة معروفة)'
    for i in range(0,min(len(t),6)):
        if not okword(t[i]): continue
        if i+1<len(t):
            g=' '.join(t[i:i+2])
            if g in LEX2: return g,'مؤكد (قاموس كلمتين)'
    for w in (x['name'] or '').split():
        lw=w.strip('.,-()|/').lower()
        if re.fullmatch(r'[a-z][a-z&\'-]{2,}',lw) and lw not in LATIN_STOP:
            if anytok.get(lw,0)>=2 or lw in KNOWN: return lw,'مش متأكد (لاتيني)'
    if x.get('drug') and t and okword(t[0]): return t[0],'قديم (دوا)'
    return '','مفيش'
for x in out:
    b,s=brand6(x); x['brand6']=b; x['bsrc6']=s
json.dump(out,open('/tmp/cl/pilot/fields9.json','w'),ensure_ascii=False)
c=collections.Counter(x['bsrc6'] for x in out)
print('sources:',dict(c.most_common()))
print('filled %d = %.1f%% | فاضي %d = %.1f%%'%(N-c['مفيش'],100*(N-c['مفيش'])/N,c['مفيش'],100*c['مفيش']/N))
for lbl,sub in (('دوا',[x for x in out if x['drug']]),('غير دوا',[x for x in out if not x['drug']])):
    k=collections.Counter(x['bsrc6'] for x in sub)
    print('%-9s'%lbl,dict(k.most_common()))
TESTS=['Hyperone Beef Hawawshi - 5 Sandwiches','طقم رياضي رجالي - أحمر','جينز رجالي - زيتوني - ايجوير','قميص أطفال - رمادي - اندورا',
'غسول فم مبيض تراي كير لونا','ليبتون شاي خرز أسود','قهوة العروبة المطحونة مع الهيل','زين للتحميص فول سوداني','مسحوق غسيل ABC أوتوماتيك',
'نسكافيه جولد لاتيه','Avon On Duty رول أون','طقم رياضي أطفال - بيج','Onda صندل بورتو','بلسم شراب علاج الكحة للأطفال','هاي نوكس | ٢٠ كبسولة',
'بريكسبيبرازول كلافيتا فارما','اكوا ايس جل','نانو ريبير جل','بيو-سولاري','صوفي لايف جامي فيت كالسيوم','ديبفريز بطاطس','نوفا تي',
'رينوفو دي','كوباد تراي اوميجا','هيا نيو مام','بنطلون أطفال قطن','زيت سانوسان للعناية','تيشيرت نسائي','غسالة أطباق أوكسي',
'Fresh Chicken Liver','حذاء رياضي','امبيسيلين اكتوبر فارما','طقم رياضي - رصاصي']
print('\n=== 33 checks')
for t in TESTS:
    b,s=brand6({'name':t,'drug':False}); print('%-46s -> %-18s [%s]'%(t[:46],b,s))
ids=[r['id'] for r in csv.DictReader(open('/downloads/sample_brand.csv',encoding='utf-8-sig'))]
byid={x['id']:x for x in out}
rows=[byid[i] for i in ids if i in byid]
with io.open('/downloads/sample_brand_v3.csv','w',newline='',encoding='utf-8-sig') as f:
    w=csv.writer(f); w.writerow(['id','الاسم','ماركة الجولة ١','ماركة الجولة ٢','ماركة الجولة ٣','الدرجة','دوا'])
    for x in rows: w.writerow([x['id'],x['name'],x['brand'],x['brand4'],x['brand6'],x['bsrc6'],'نعم' if x['drug'] else 'لا'])
print('\nwrote sample_brand_v3.csv rows=%d'%len(rows))
