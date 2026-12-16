import json, re, collections
from brandmod import brand, allrows
from qnorm import parse, normalise

print('=== A. where size lives for apparel rows')
hasvar=sum(1 for r in allrows if r.get('variants'))
print('rows carrying a variants field: %d of %d'%(hasvar,len(allrows)))
def vkeys(r):
    v=r.get('variants') or ''
    return re.findall(r"'(\w+)':",str(v))
ks=collections.Counter()
for r in allrows[:3000]:
    for k in set(vkeys(r)): ks[k]+=1
print('keys inside variants:', ks.most_common())

print('\n=== B. dedupe, apparel restored')
PACK=re.compile(r'(\d+)\s*(قرص|اقراص|كبسولة|كبسولات|كيس|اكياس|أكياس|امبول|امبولات|فيال|شريط|قطعة|قطعه|اقلام|سرنجة|سرنجات|باتشات)')
def pack_of(nm):
    m=PACK.search(nm or ''); return normalise(m.group(0)) if m else ''
groups=collections.defaultdict(list)
for r in allrows:
    nm=r.get('name_ar') or ''; p=parse(nm)
    groups[(normalise(nm),normalise(p['strength']),normalise(p['form']),pack_of(nm))].append(r)
dups={k:v for k,v in groups.items() if len(v)>1}
safe=[]; cross=[]
for k,v in dups.items():
    if len({r['merchant_id'] for r in v})==1: safe.append(sorted(v,key=lambda r:(r.get('price_cents') or 0)))
    else: cross.append(v)
drugsafe=[v for v in safe if (v[0].get('category') or '').startswith('أدوي')]
restored=[v for v in safe if not (v[0].get('category') or '').startswith('أدوي')]
removed=[r for v in drugsafe for r in v[1:]]
print('groups: %d · within merchant %d · cross merchant %d'%(len(dups),len(safe),len(cross)))
print('restored apparel and household groups: %d, holding %d rows'%(len(restored),sum(len(v) for v in restored)))
print('removal now limited to drug groups: %d groups, %d rows removed'%(len(drugsafe),len(removed)))
print('rows left in the catalogue after that removal: %d'%(len(allrows)-len(removed)))
print('\napparel groups: do their rows differ in variants or sku?')
diff=0; same=0
for v in restored:
    if len({(str(r.get('variants')),r.get('sku')) for r in v})>1: diff+=1
    else: same+=1
print('  groups whose rows differ in variants or sku: %d · identical in both: %d'%(diff,same))
for v in restored[:4]:
    print('   %s · %d rows · variants %s'%((v[0].get('name_ar') or '')[:34],len(v),[str(r.get('variants'))[:30] for r in v][:3]))
multi=[v for v in drugsafe if len({r.get('price_cents') for r in v})>1]
print('\n=== C. the price-spread groups, drug rows only: %d'%len(multi))
with open('/downloads/dedup_price_spread.tsv','w') as f:
    f.write('name\tmerchant\tprices\tpacks\tids\n')
    for v in multi:
        nm=v[0].get('name_ar') or ''
        f.write('%s\t%s\t%s\t%s\t%s\n'%(nm.replace('\t',' '),v[0]['merchant_id'],
            ', '.join(str(r.get('price_cents')) for r in v),
            ' | '.join((r.get('unit') or '') for r in v),
            ', '.join(str(r['id']) for r in v)))
for v in sorted(multi,key=lambda v:-len(v))[:12]:
    print('   %-44s m%s · %s'%((v[0].get('name_ar') or '')[:42],v[0]['merchant_id'],
        ', '.join('%s (%s)'%(r.get('price_cents'),r.get('unit') or 'no unit') for r in v)))
print('full list written to /downloads/dedup_price_spread.tsv (%d groups)'%len(multi))
with open('/downloads/dedup_removed.tsv','w') as f:
    f.write('id\tname\tmerchant\tprice_cents\tgroup_kept_id\n')
    for v in drugsafe:
        for r in v[1:]:
            f.write('%s\t%s\t%s\t%s\t%s\n'%(r['id'],(r.get('name_ar') or '').replace('\t',' '),r['merchant_id'],r.get('price_cents'),v[0]['id']))
print('removed-rows file rewritten with drug groups only: %d rows'%len(removed))
