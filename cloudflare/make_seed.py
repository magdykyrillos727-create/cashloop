import json, sys

cat = json.load(open('/tmp/catalogue.json'))
out = []
out.append('-- generated from the live catalogue snapshot; committed so a fresh D1 rebuilds from the repo\n')
out.append('PRAGMA foreign_keys=OFF;\n')
def q(s):
    if s is None: return 'NULL'
    return "'" + str(s).replace("'", "''") + "'"

for mid, v in cat.items():
    m = v['meta']
    out.append(
        "INSERT OR REPLACE INTO merchants (id,name,sector,sector_ar,cashback_bp,show_cashback,open,emoji) VALUES "
        f"({m['id']},{q(m['name'])},{q(m['sector'])},{q(m.get('sector_ar'))},{m.get('cashback_bp') or 0},"
        f"{m.get('show_cashback') or 0},{m.get('open') or 1},{q(m.get('emoji'))});\n")

rows = []
for mid, v in cat.items():
    for p in v['products']:
        rows.append(
            f"({p['id']},{p['merchant_id']},{q(p.get('sku'))},{q(p.get('name_ar') or p.get('name'))},"
            f"{q(p.get('name_en'))},{q(p.get('category'))},{q(p.get('subcategory'))},{q(p.get('unit'))},"
            f"{int(p.get('price') or 0)},{q(p.get('image_url'))},{q(p.get('emoji'))},"
            f"{1 if p.get('in_stock',1) else 0},{1 if p.get('rx') else 0},"
            f"{1 if p.get('price_on_request') else 0})")
        if len(rows) >= 200:
            out.append("INSERT OR REPLACE INTO products (id,merchant_id,sku,name_ar,name_en,category,subcategory,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request) VALUES\n" + ",\n".join(rows) + ";\n")
            rows = []
if rows:
    out.append("INSERT OR REPLACE INTO products (id,merchant_id,sku,name_ar,name_en,category,subcategory,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request) VALUES\n" + ",\n".join(rows) + ";\n")

# variants, where the source has them
vrows = []
for mid, v in cat.items():
    for p in v['products']:
        for var in (p.get('variants') or []):
            vrows.append(f"({var['id']},{p['id']},{q(var.get('size'))},{q(var.get('colour'))},"
                         f"{int(var.get('price') or p.get('price') or 0)},{int(var.get('stock') or 0)})")
if vrows:
    for i in range(0, len(vrows), 200):
        out.append("INSERT OR REPLACE INTO product_variants (id,product_id,size,colour,price_cents,stock) VALUES\n" + ",\n".join(vrows[i:i+200]) + ";\n")

open('/tmp/cashloop-backend/seed.sql', 'w').write(''.join(out))
print('seed.sql written', len(''.join(out)), 'bytes')
