import collections
from brandmod import allrows, FORMS, UNITS
from qnorm import normalise
import re
EMPTY=set('ادويه دواء دوا منتجات منتج اصناف صنف اخرى اخر اخري عام'.split())
NUM=re.compile(r'^\d+(\.\d+)?$')
def cls(nm):
    from brandmod import words
    toks=[t for t in words(nm) if t]
    real=[t for t in toks if not (NUM.match(t) or t in UNITS or t in FORMS or t in EMPTY)]
    return toks,real
buckets=collections.Counter(); short=[]
for r in allrows:
    toks,real=cls(r.get('name_ar') or '')
    if not real: buckets['meaningless']+=1
    elif len(real)==1 and len(toks)<=3: buckets['form word plus one real token']+=1; short.append((r['id'],r.get('name_ar') or '',real[0]))
    elif len(real)==1: buckets['one real token, longer name']+=1
    else: buckets['normal']+=1
print(buckets.most_common())
print('\nform word plus one real token (the near misses), first 15:')
for i,nm,t in short[:15]: print('   %s · %s · the token: %s'%(i,nm[:44],t))
print('total near misses:',len(short))
