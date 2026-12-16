import json,re,collections,sys,csv
sys.path.insert(0,'/tmp/cl/pilot')
from qnorm import normalise
out=json.load(open('/tmp/cl/pilot/fields6.json'))
N=len(out)
CAT=set('''طقم بنطلون قميص شورت جاكيت جينز فستان صندل حذاء حفاضات غسول كريم شامبو صابون معجون عيش مسحوق حليب لبن جبن زبادي
مكرونة ارز رز دقيق سكر ملح عسل شاي قهوة عصير مياه ماء بسكوت حلوى شوكولاتة مقرمشات منظف مناديل فوط معطر مزيل لوشن سيروم ماسك
زيت بلسم تونر ماسكارا احمر أسود اسود ابيض أبيض ازرق أزرق رمادي بيج بني اخضر أخضر اصفر أصفر وردي زيتوني كحلي موف برتقالي ذهبي فضي
كبسولات كبسولة كبسوله كبسول اقراص أقراص قرص امبول امبولات تحاميل تحميلة بخاخ محلول مرهم قطرة قطره لبوس فوار فيال سبراي اكياس شراب
حبوب برشام نقط لاصق جل كيس مضمضة بودرة سائل مرطب غسيل مبيض معقم مطهر منعم مزيل عبوة علبة قطعة عدد حجم مقاس لون الوان اصلي
مستورد للبشرة للبشره للشعر للاطفال للرجال للنساء رجالي نسائي اطفال أطفال حريمي ولادي كبار صغار جاف دهني حساسة عادي جديد
قطع اكياس شريط زجاجة قنينة فتلة حبة وحدة وحدات ساشيه فلتر فلاتر قلم اقلام سرنجة باتش لفة رول شمع عطر برفان ديودرنت
مشروب مشروبات حلويات مخبوزات مجمدات البان بقالة منظفات ورقيات عناية ادوية أدوية مكمل فيتامين فيتامينات قهوه شاى عيش رياضي رياضيه استربس علاج للعلاج كحه برد سعال خافض مسكن مضاد مبيضه معدنيه غازيه مشكل مشكله مجم مل جم لتر كجم مج ملجم ميكروجرام وحده وحدات مهبلي فيال امبول
كرتونة كرتونه برطمان برطمانة كوب اكواب بلاستيك ورق قصدير اكياس'''.split())
DESC=set('''للتحميص التحميص المطحون المطحونة الطازج الطازجة الفاخر الفاخرة الاصلي الأصلي جامبو عائلي كبير صغير اكسترا سوبر ماكس
بلس فورت دوبل دبل سوفت لايت سادة ساده كلاسيك بريميوم برميوم ادفانس ادڤانس خاص مميز جديد اوتوماتيك اتوماتيك مركزة مركز
معتدل خفيف خفيفه ثقيل قوي'''.split())
FORM=set('''كريم شراب اقراص قرص كبسولات كبسوله كبسول محلول بخاخ مرهم جل مسحوق سائل بودرة لوشن سيروم شامبو صابون معجون ماسك
بلسم تونر قطرة قطره لبوس فوار فيال امبول تحاميل حقن كيس اكياس غسول معطر مزيل منعم منظف مبيض معقم مطهر مناديل فوط حفاضات زيت'''.split())
KNOWN=set('''ليبتون نسكافيه كلوركس بريل جهينة نستله كادبوري كوكاكولا بيبسي شيبسي دوريتوس لوريال نيفيا ديتول لايف سنسوداين كولجيت
اريال بيرسيل فيري فاين مولفيكس اولكر ايديتا المراعي بيتي نادك تويننجز العروبة ابو عوف امتنان زين هاي نوكس تراي كير لونا اكوا نانو بيو
هيرشيز كيتكات جالاكسي هاينز ايفا دوف ريكسونا بانتين سنتروم بروفين بنادول اوجمنتين كونجستال كتافلام فولتارين زنتاك فيتاسيد
سيباميد بيوديرما افين سيتافيل لاروش جونسون بيبانثين اوندا نايك اديداس بوما ريبوك ليفايز زارا مانجو مولتسان شلال ماكسيل فيبا داوني تايد جيف
سيلكت هاربيك داك دومتي جرين لاند لافيدا هيلز سنتاليفاي جاست بيفوفال فيزون متونكس جانوميت بريكسين بناديل فيكس كيتو كيتل
شيبسي تايجر بريتو تشيتوس لايز شيتوس امريكانا فريش هرفست فرجللو بيتي جاردينيا بونجورنو بيجيو
samsung lg apple sony hp dell nike adidas puma reebok levis zara mango avon dove eva sunsilk pantene clear head nivea
colgate sensodyne oral-b gillette venus always whisper pampers huggies fine mol fix kleenex
lipton nescafe nescafe nescafé maggi knorr heinz cadbury nestle pepsi coca fanta sprite mirinda schweppes red bull
ariel persil tide omo downy comfort clorox domestos pril fairy cif johnson bayer novartis pfizer gsk sanofi
abc hyperone carrefour metro spinneys seoudi omar market kheir alfa beta gourmet'''.split())
KNOWN2={'هاي نوكس','تراي كير','اكوا ايس','نانو ريبير','بيو سولاري','لايف بوي','سن اند شولدرز','هيد اند شولدرز','ابو عوف','جرين لاند','شاي احمد','احمد تي','بي اند بي','صن كروس','سي زنك','ايفا سكين','تويننجز'}
KNOWN.discard('لايف')
KNOWN|=KNOWN2
def toks(nm): return normalise(nm).replace('-',' ').split()
head=collections.Counter(); anytok=collections.Counter()
for x in out:
    t=toks(x['name'])[:4]
    for n in (1,2):
        if len(t)>=n: head[' '.join(t[:n])]+=1
    for w in t: anytok[w]+=1
def uh(w): return w.replace('ة','ه').replace('أ','ا').replace('إ','ا').replace('آ','ا')
CATU={uh(x) for x in CAT}|CAT
FORMU={uh(x) for x in FORM}|FORM
def strip_al(w): return w[2:] if w.startswith('ال') and len(w)>3 else w
def okword(w):
    w2=strip_al(w)
    DESCU={uh(x) for x in DESC}
    return uh(w) not in CATU and uh(w2) not in CATU and uh(w) not in FORMU and uh(w2) not in FORMU and uh(w) not in DESCU and uh(w2) not in DESCU and len(w)>1 and not re.search(r'\d',w)
LEX1={g for g,c in head.items() if c>=3 and ' ' not in g and okword(g)}
LEX1.discard('لايف')
LEX2={g for g,c in head.items() if c>=3 and ' ' in g and all(okword(w) for w in g.split()) and g.split()[1] not in DESC}
def brand4(x):
    t=toks(x['name'])
    # KNOWN first, longest match
    for n in (3,2,1):
        for i in range(0,min(len(t),6)):
            if i+n<=len(t):
                g=' '.join(t[i:i+n])
                if g in KNOWN: return g,'مؤكد (قايمة معروفة)'
    # lexicon 2-token then 1-token, never starting on a category word
    for i in range(0,min(len(t),6)):
        if not okword(t[i]): continue
        if i+1<len(t):
            g=' '.join(t[i:i+2])
            if g in LEX2: return g,'مؤكد (قاموس ٢ كلمة)'
        if t[i] in LEX1: return t[i],'مؤكد (قاموس)'
    # latin token
    for w in (x['name'] or '').split():
        lw=w.strip('.,-()|/').lower()
        if re.fullmatch(r'[a-z][a-z&\'-]{2,}',lw) and lw not in {'the','and','with','for','new','soft','plus','max','free','pack','offer','value','family','regular','spicy','duty','care','on'}:
            if anytok.get(lw,0)>=2 or lw in KNOWN: return lw,'مش متأكد (لاتيني)'
    # 'من X'
    nm=x['name'] or ''
    if ' من ' in nm:
        tail=re.split(r'[-–|،,]|\d',nm.rsplit(' من ',1)[1])[0].strip()
        w=[y for y in toks(tail) if okword(y) and anytok.get(y,0)>=3]
        if w: return w[0],'مش متأكد (بعد «من»)'
    # last dash segment
    segs=[s.strip() for s in re.split(r'\s*[-–|]\s*',nm) if s.strip()]
    if len(segs)>=2:
        w=[y for y in toks(segs[-1]) if okword(y) and anytok.get(y,0)>=3]
        if w: return w[0],'مش متأكد (آخر مقطع)'
    # drugs: the old first-token rule was ~85% right, keep it as its own tier
    if x.get('drug') and x.get('brand'): return x['brand'],'قديم (دوا)'
    # first recurring non-category token
    w=[y for y in t if okword(y) and anytok.get(y,0)>=3]
    if w: return w[0],'مش متأكد (أول كلمة متكررة)'
    return '','مفيش'
for x in out:
    b,src=brand4(x); x['brand4']=b; x['bsrc4']=src
json.dump(out,open('/tmp/cl/pilot/fields8.json','w'),ensure_ascii=False)
c=collections.Counter(x['bsrc4'] for x in out)
print('sources:',dict(c.most_common()))
A=sum(v for k,v in c.items() if k.startswith('مؤكد'))
B=sum(v for k,v in c.items() if k.startswith('مش متأكد'))
print('filled %d = %.1f%% | مؤكد %d = %.1f%% | مش متأكد %d = %.1f%% | فاضي %d = %.1f%%'%(A+B,100*(A+B)/N,A,100*A/N,B,100*B/N,c['مفيش'],100*c['مفيش']/N))
for lbl,sub in (('دوا',[x for x in out if x['drug']]),('غير دوا',[x for x in out if not x['drug']])):
    a=sum(1 for x in sub if x['bsrc4'].startswith('مؤكد')); b=sum(1 for x in sub if x['bsrc4'].startswith('مش'))
    print('%-9s مؤكد %5d = %5.1f%% | مش متأكد %5d = %5.1f%% | فاضي %5d'%(lbl,a,100*a/len(sub),b,100*b/len(sub),len(sub)-a-b))
TESTS=['Hyperone Beef Hawawshi - 5 Sandwiches - Regular/Spicy','طقم رياضي رجالي - أحمر','جينز رجالي - زيتوني - ايجوير',
'قميص أطفال - رمادي - اندورا','بنطلون رجالي - أسود','غسول فم مبيض تراي كير لونا','ليبتون شاي خرز أسود','قهوة العروبة المطحونة مع الهيل',
'زين للتحميص فول سوداني','مسحوق غسيل ABC أوتوماتيك','نسكافيه جولد لاتيه ١٢ كيس','Avon On Duty رول أون','8 قطع استربس + 4 عيش',
'طقم رياضي أطفال - بيج','Onda صندل بورتو','بلسم شراب علاج الكحة للأطفال','هاي نوكس | ٢٠ كبسولة','بريكسبيبرازول كلافيتا فارما',
'اكوا ايس جل','نانو ريبير جل','بيو-سولاري','شاي أحمد شاي أحمد- شاي المساء منزوع الكافيين (الشاي الأسود)']
print('\n=== 22 examples')
for t in TESTS:
    b,s=brand4({'name':t}); print('%-50s -> %-16s [%s]'%(t[:50],b,s))
ids=[r['id'] for r in csv.DictReader(open('/downloads/sample_brand.csv',encoding='utf-8-sig'))]
byid={x['id']:x for x in out}
rows=[byid[i] for i in ids if i in byid]
ch=sum(1 for x in rows if x['brand']!=x['brand4'])
with open('/downloads/sample_brand_v2.csv','w',newline='',encoding='utf-8-sig') as f:
    w=csv.writer(f); w.writerow(['id','الاسم','الماركة القديمة','الماركة الجديدة','الدرجة','دوا'])
    for x in rows: w.writerow([x['id'],x['name'],x['brand'],x['brand4'],x['bsrc4'],'نعم' if x['drug'] else 'لا'])
print('\nsame 100 rows changed %d'%ch)
