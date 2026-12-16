import json, csv, re
from brandmod import allrows
from qnorm import parse, normalise
removed=set()
for line in open('/downloads/dedup_removed.tsv').read().strip().split('\n')[1:]: removed.add(line.split('\t')[0])
for line in open('/downloads/deleted_meaningless.tsv').read().strip().split('\n')[1:]: removed.add(line.split('\t')[0])
served=[r for r in allrows if str(r['id']) not in removed]
print('served rows %d'%len(served))
PACK=re.compile(r'(\d+)\s*(قرص|اقراص|كبسولة|كبسولات|كيس|اكياس|أكياس|امبول|امبولات|فيال|شريط|قطعة|قطعه|اقلام|سرنجة|سرنجات|باتشات)')
rows=[]
for r in served:
    nm=r.get('name_ar') or ''
    p=parse(nm)
    m=PACK.search(nm)
    rows.append(dict(sku=r.get('sku') or '', id=r['id'], name_en=r.get('name_en') or '', name_ar=nm,
        unit=r.get('unit') or '', strength_parsed=p['strength'], form_parsed=p['form'] or '',
        pack_parsed=(m.group(0) if m else ''), category=r.get('category') or '', subcategory=r.get('subcategory') or '',
        merchant_id=r['merchant_id'], in_stock=1 if r.get('in_stock') else 0, rx=r.get('rx') or 0))
cols=['sku','id','name_en','name_ar','unit','strength_parsed','form_parsed','pack_parsed','category','subcategory','merchant_id','in_stock','rx']
half=(len(rows)+1)//2
for name,part in (('catalog_served_part1',rows[:half]),('catalog_served_part2',rows[half:])):
    with open('/downloads/%s.csv'%name,'w',newline='',encoding='utf-8') as f:
        w=csv.DictWriter(f,fieldnames=cols); w.writeheader(); w.writerows(part)
with open('/downloads/catalog_served.jsonl','w',encoding='utf-8') as f:
    for r in rows: f.write(json.dumps(r,ensure_ascii=False)+'\n')
import os
for n in ('catalog_served_part1.csv','catalog_served_part2.csv','catalog_served.jsonl'):
    print(n, '%.2f MB'%(os.path.getsize('/downloads/'+n)/1e6))
print('rows per part: %d and %d'%(half,len(rows)-half))
print('with an English name: %d · with a parsed strength: %d · with a parsed form: %d · with a unit: %d'%(
    sum(1 for r in rows if r['name_en']),sum(1 for r in rows if r['strength_parsed']),
    sum(1 for r in rows if r['form_parsed']),sum(1 for r in rows if r['unit'])))
