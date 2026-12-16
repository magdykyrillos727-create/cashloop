"""Script-only writings for every drug row: fill to a floor of 10 through safe routes only.
Safe routes = dosage form with the brand and brand with the form, the form written both ways,
the strength normalised and joined, the printed strength as written, the split, the clip,
and orthographic folds of the brand and of the full printed name. No dictionary, no model,
no edit distance, no prefix expansion."""
import json, collections
from brandmod import brand, words, allrows, FORMS
from qnorm import parse

FP={'بخاخ':'بخاخه','بخاخه':'بخاخ','قطره':'قطرة','قطرة':'قطره','قطرات':'قطرة','فيال':'فيال',
    'امبول':'امبولات','امبولات':'امبول','تحاميل':'تحميله','تحميله':'تحاميل','كبسوله':'كبسولات',
    'كبسولات':'كبسوله','اقراص':'قرص','قرص':'اقراص','لبوس':'لبوسه','لبوسه':'لبوس','اكياس':'كيس',
    'كيس':'اكياس','مرهم':'مرهم','كريم':'كريم','شراب':'شراب','حقن':'امبولات','محلول':'محلول',
    'معلق':'معلق','فوار':'فوار','سبراي':'سبراي','جل':'جل','نقط':'قطره','كبسولة':'كبسولات'}
def folds(text):
    out=[]
    for a,b in (('ا','أ'),('ا','إ')):
        if a in text: out.append(text.replace(a,b))
    if text.endswith('ه'): out.append(text[:-1]+'ة')
    if 'ي' in text: out.append(text.replace('ي','ى'))
    return out
def posfolds(text):
    out=[]
    for i,c in enumerate(text):
        if c=='ا':
            out.append(text[:i]+'أ'+text[i+1:]); out.append(text[:i]+'إ'+text[i+1:])
        elif c=='ي':
            out.append(text[:i]+'ى'+text[i+1:])
        elif c=='ه' and i==len(text)-1:
            out.append(text[:i]+'ة')
    return out
CAP=12
def writings(name):
    p=parse(name); B=brand(name)
    ws=[]; routes=[]
    def add(v,r):
        v=(v or '').strip()
        if v and v not in ws and len(ws)<CAP: ws.append(v); routes.append(r)
    toks=words(name)
    fw=[t for t in toks if t in FORMS]
    F=fw[0] if fw else ''
    F2=FP.get(F,'') if F else ''
    S=p['strength'].split('+')[0]
    rawS=''
    for t in toks:
        if t and t[0].isdigit() and t!=S: rawS=t; break
    if B:
        add(B,'brand')
        if F:
            add('%s %s'%(F,B),'form+brand')
            add('%s %s'%(B,F),'brand+form')
            if F2: add('%s %s'%(F2,B),'form2+brand')
        if S:
            add('%s %s'%(B,S),'brand+strength')
            add('%s%s'%(B,S),'brandstrength joined')
            if F: add('%s %s %s'%(F,B,S),'form+brand+strength')
            if F2: add('%s %s %s'%(F2,B,S),'form2+brand+strength')
        if rawS and rawS!=S: add('%s %s'%(B,rawS),'brand+printed strength')
        if len(B)>=6:
            m=len(B)//2
            add('%s %s'%(B[:m],B[m:]),'split')
            add(B[:4],'clip')
        for v in folds(B): add(v,'brand fold')
        for v in posfolds(B): add(v,'brand fold pos')
    if S:
        add(' '.join(t for t in toks if t!=S),'printed name minus strength')
    if F:
        add(' '.join(t for t in toks if t!=F),'printed name minus form')
    for v in folds(name): add(v,'printed-name fold')
    for v in posfolds(name): add(v,'printed-name fold pos')
    return ws,routes
rows=[r for r in allrows if (r.get('category') or '').startswith('أدوي')]
out=[]; cnt=collections.Counter(); short=[]
for r in rows:
    ws,rt=writings(r['name_ar'])
    out.append(dict(id=str(r['id']),writings=ws))
    cnt[len(ws)]+=1
    if len(ws)<10: short.append((r['name_ar'],len(ws),brand(r['name_ar']),rt,ws))
n=[len(o['writings']) for o in out]
print('drug rows %d | min %d | mean %.2f | max %d'%(len(out),min(n),sum(n)/len(n),max(n)))
print('distribution:', sorted(cnt.items()))
print('rows below 10: %d'%len(short))
for nm,k,B,rt,ws in short[:40]: print('   %-52s %d, brand=%s | %s'%(nm[:50],k,B or '(none)',', '.join(rt)))
json.dump(out,open('/tmp/cl/pilot/writings10.json','w'),ensure_ascii=False)
print('saved', len(out))
