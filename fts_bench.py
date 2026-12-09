import json, subprocess, sys, time, re

words = sys.argv[1:]
TOK = "/home/sandbox/.vault/cloudflare-api-token-cashloop-pages-deploy-b3a01f/password"
token = open(TOK).read().strip()
env = {"CLOUDFLARE_API_TOKEN": token, "CLOUDFLARE_ACCOUNT_ID": "219423902723dc3f9f042ebc8a9d6516",
       "PATH": "/usr/local/bin:/usr/bin:/bin:/usr/local/sbin:/usr/sbin:/sbin"}

def run(sql):
    p = subprocess.run(["npx", "--yes", "wrangler@3.114.0", "d1", "execute", "cashloop", "--remote", "--json", "--command", sql],
                       capture_output=True, text=True, env=env, cwd="/downloads/cfw/cloudflare", timeout=120)
    out = p.stdout
    i = out.find("[")
    if i < 0:
        return None, None, (p.stderr or out)[:300]
    try:
        d = json.loads(out[i:])
    except Exception as e:
        return None, None, str(e)
    r = d[0]
    return [row for row in r.get("results", [])], r.get("meta", {}), None

for w in words:
    like_sql = ("SELECT p.id FROM products p JOIN merchants m ON m.id=p.merchant_id "
                f"WHERE p.in_stock=1 AND (p.name_ar LIKE '%{w}%' OR p.name_en LIKE '%{w}%') LIMIT 500")
    def fold(x):
        y = x.replace('أ','ا').replace('إ','ا').replace('آ','ا').replace('ى','ي').replace('ة','ه').replace('ؤ','و').replace('ئ','ي')
        if re.match(r'^(وال|بال|كال|فال|لل)', y) and len(y) > 3: y = y[3:]
        elif y.startswith('ال') and len(y) > 3: y = y[2:]
        return y
    terms = ' OR '.join(f'"{fold(t)}"*' for t in w.split())
    fts_sql = f"SELECT rowid AS id FROM products_fts WHERE products_fts MATCH '{terms}' LIMIT 500"
    t0 = time.time(); like_rows, like_meta, err1 = run(like_sql); t1 = time.time()
    fts_rows, fts_meta, err2 = run(fts_sql); t2 = time.time()
    if err1 or err2:
        print(f"{w}: ERROR like={err1} fts={err2}")
        continue
    L = set(r["id"] for r in like_rows)
    F = set(r["id"] for r in fts_rows)
    print(f"{w} | LIKE n={len(L)} rows_read={like_meta.get('rows_read')} dur={like_meta.get('duration')} wall={round(t1-t0,1)}s"
          f" | FTS n={len(F)} rows_read={fts_meta.get('rows_read')} dur={fts_meta.get('duration')} wall={round(t2-t1,1)}s"
          f" | FTS-not-in-LIKE={len(F-L)} LIKE-not-in-FTS={len(L-F)}")
    if L - F:
        print("   missing from FTS (first 8):", sorted(list(L - F))[:8])
