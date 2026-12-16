import json,re,collections,sys,csv
sys.path.insert(0,'/tmp/cl/pilot')
from qnorm import normalise
out=json.load(open('/tmp/cl/pilot/fields6.json'))
N=len(out)
CAT=set('''طقم بنطلون قميص شورت جاكيت جينز فستان صندل حذاء حفاضات غسول كريم شامبو صابون معجون عيش مسحوق حليب لبن جبن زبادي
مكرونة ارز رز دقيق سكر ملح عسل شاي قهوة عصير مياه ماء بسكوت حلوى شوكولاتة مقرمشات منظف مناديل فوط معطر مزيل لوشن سيروم ماسك
زيت بلسم تونر ماسكارا احمر أسود اسود ابيض أبيض ازرق أزرق رمادي بيج بني اخضر أخضر اصفر أصفر وردي زيتوني كحلي موف برتقالي ذهبي فضي
كبسولات كبسولة كبسوله كبسول اقراص أقراص قرص امبول امبولات تحاميل تحميلة بخاخ محلول مرهم قطرة قطره لبوس فوار فيال سبراي اكياس شراب
حبوب برشام نقط لاصق جل كيس مضمضة بودرة مسحوق سائل مرطب غسيل مبيض معقم مطهر منعم مزيل عبوة علبة قطعة عدد حجم مقاس لون الوان اصلي
مستورد للبشرة للبشره للشعر للاطفال للرجال للنساء رجالي نسائي اطفال أطفال حريمي ولادي كبار صغار جاف دهني حساسة عادي جديد
قطع اكياس كيس شريط زجاجة قنينة فتلة حبة وحدة وحدات ساشيه فلتر فلاتر قلم اقلام سرنجة باتش لفة رول شمع عطر برفان ديودرنت
مشروب مشروبات حلوى حلويات مخبوزات مجمدات البان بقالة منظفات ورقيات عناية شخصية ادوية أدوية مكمل فيتامين فيتامينات'''.split())
FORM=set('''كريم شراب اقراص قرص كبسولات كبسوله كبسول محلول بخاخ مرهم جل زيت مسحوق سائل بودرة لوشن سيروم شامبو صابون معجون ماسك
بلسم تونر قطرة قطره لبوس فوار فيال امبول تحاميل حقن اكياس كيس غسول معطر مزيل منعم منظف مبيض معقم مطهر مناديل فوط حفاضات'''.split())
KNOWN=set('''ليبتون نسكافيه كلوركس بريل جهينة نستله كادبوري كوكاكولا بيبسي شيبسي دوريتوس لوريال نيفيا ديتول لايف سنسوداين كولجيت
اريال بيرسيل فيري فاين مولفيكس اولكر ايديتا المراعي بيتي نادك تويننجز العروبة ابو عوف امتنان زين هاي نوكس تراي لونا اكوا نانو بيو
هيرشيز كيتكات جالاكسي كادبوري بونتياك هاينز ماكدونالدز ستاربكس ايفا دوف ريكسونا هيد اند شولدرز بانتين هيربال سنتروم بروفين بنادول
اوجمنتين كونجستال كتافلام فولتارين زنتاك نيكوريت فيتاسيد سيباميد بيوديرما افين سيتافيل لاروش بوندز جونسون سودو كريم بيبانثين
ايفا سكين كير اوندا نايك اديداس بوما ريبوك كالفن كلاين ليفايز زارا اتش اند ام مانجو كوتونيل لاكتاسيد بيبي لاين مولتسان
تويست اند جو شلال ماكسيل فيبا داوني بريل تايد برسيل جيف كومفورت سيلكت اريال كلورينو هاربيك داك فام فليت شيبسي تايجر
دومتي جرين لاند لونا لافيدا هاينز هيلز زواني سنتاليفاي جاست بيفوفال فيزون متونكس سيفترياكسون جانوميت بريكسين بناديل فيكس'''.split())
def toks(nm): return normalise(nm).split()
# lexicon: ngrams 1..3 at the head of 3+ products, no category/form/number words
cnt=collections.Counter()
for x in out:
    t=toks(x['name'])[:4]
    for n in (1,2,3):
        if len(t)>=n:
            g=t[:n]
            if any(w in CAT or w in FORM or re.search(r'\d',w) or len(w)<2 for w in g): continue
            cnt[' '.join(g)]+=1
LEX={g for g,c in cnt.items() if c>=3}
LEX|=KNOWN
def norm_brand(b): return b.replace('-',' ').strip()
def brand3(x):
    t=toks(x['name'])
    # 1) longest lexicon ngram anywhere, prefer earliest
    best=None
    for i in range(0,min(len(t),6)):
        for n in (3,2,1):
            if i+n<=len(t):
                g=' '.join(t[i:i+n])
                if g in LEX:
                    if best is None or (i<best[0]) or (i==best[0] and n>best[1]): best=(i,n,g)
    if best: return best[2],'قاموس'
    # 2) latin token anywhere that recurs
    for w in (x['name'] or '').split():
        lw=w.strip('.,-()|').lower()
        if re.fullmatch(r'[a-z][a-z&\'-]{2,}',lw):
            if cnt.get(lw,0)>=2 or lw in {k.lower() for k in KNOWN}: return lw,'لاتيني'
    # 3) Arabic 'من X' tail
    nm=x['name'] or ''
    if ' من ' in nm:
        tail=re.split(r'[-–|،,]|\d',nm.rsplit(' من ',1)[1])[0].strip()
        w=[y for y in normalise(tail).split() if y not in CAT and y not in FORM and len(y)>2]
        if w and cnt.get(w[0],0)>=2: return w[0],'من'
    # 4) last dash segment for retail names
    segs=[s.strip() for s in re.split(r'\s*[-–|]\s*',nm) if s.strip()]
    if len(segs)>=2:
        w=[y for y in normalise(segs[-1]).split() if y not in CAT and y not in FORM and len(y)>2 and not re.search(r'\d',y)]
        if w and cnt.get(w[0],0)>=2: return w[0],'آخر مقطع'
    # 5) first non-category Arabic token that recurs
    w=[y for y in t if y not in CAT and y not in FORM and len(y)>2 and not re.search(r'\d',y)]
    if w and cnt.get(w[0],0)>=2: return w[0],'أول كلمة متكررة'
    return '','مفيش'
for x in out:
    b,src=brand3(x); x['brand3']=b; x['bsrc']=src
json.dump(out,open('/tmp/cl/pilot/fields7.json','w'),ensure_ascii=False)
print('lexicon ngrams',len(LEX),'(auto %d + known %d)'%(len(LEX-KNOWN),len(KNOWN&LEX)))
c=collections.Counter(x['bsrc'] for x in out)
print('source split:',dict(c.most_common()))
print('filled %d/%d = %.1f%%'%(sum(1 for x in out if x['brand3']),N,100*sum(1 for x in out if x['brand3'])/N))
print('drugs filled %.1f%% | non %.1f%%'%(100*sum(1 for x in out if x['drug'] and x['brand3'])/sum(1 for x in out if x['drug']),
      100*sum(1 for x in out if not x['drug'] and x['brand3'])/sum(1 for x in out if not x['drug'])))
TESTS=['Hyperone Beef Hawawshi - 5 Sandwiches - Regular/Spicy','طقم رياضي رجالي - أحمر','جينز رجالي - زيتوني - ايجوير',
'قميص أطفال - رمادي - اندورا','بنطلون رجالي - أسود','غسول فم مبيض تراي كير لونا','ليبتون شاي خرز أسود','قهوة العروبة المطحونة مع الهيل',
'زين للتحميص فول سوداني','مسحوق غسيل ABC أوتوماتيك','نسكافيه جولد لاتيه ١٢ كيس','Avon On Duty رول أون','8 قطع استربس + 4 عيش',
'طقم رياضي أطفال - بيج','Onda صندل بورتو','بلسم شراب علاج الكحة للأطفال','هاي نوكس | ٢٠ كبسولة','بريكسبيبرازول كلافيتا فارما',
'اكوا ايس جل','نانو ريبير جل','بيو-سولاري','شاي أحمد شاي أحمد- شاي المساء منزوع الكافيين (الشاي الأسود)']
print('\n=== the 22 examples from the review')
for t in TESTS:
    fake={'name':t,'brand':''}
    b,src=brand3(fake)
    print('%-52s -> %-18s [%s]'%(t[:52],b,src))
# same 100 rows as the first sample
ids=[r['id'] for r in csv.DictReader(open('/downloads/sample_brand.csv',encoding='utf-8-sig'))]
byid={x['id']:x for x in out}
rows=[byid[i] for i in ids if i in byid]
ch=sum(1 for x in rows if x['brand']!=x['brand3'])
with open('/downloads/sample_brand_v2.csv','w',newline='',encoding='utf-8-sig') as f:
    w=csv.writer(f); w.writerow(['id','الاسم','الماركة القديمة','الماركة الجديدة','مصدر الماركة','دوا'])
    for x in rows: w.writerow([x['id'],x['name'],x['brand'],x['brand3'],x['bsrc'],'نعم' if x['drug'] else 'لا'])
print('\nsame 100 rows: %d rows, changed %d'%(len(rows),ch))
