#!/usr/bin/env python3
"""يرفع مفاتيح البنك (اللي بيعملها kv_pack.py) على Workers KV بالـ API.

محتاج توكن Cloudflare فيه صلاحية Account · Workers KV Storage · Edit،
والـ namespace id. التوكن من CLOUDFLARE_API_TOKEN في البيئة (أو /tmp/cf.env).

  python3 scripts/kv_pack.py --out /tmp/kvkeys
  python3 scripts/kv_upload.py --dir /tmp/kvkeys --namespace <id> --dry-run
  python3 scripts/kv_upload.py --dir /tmp/kvkeys --namespace <id> --account <acct>

بيرفع بمفاتيح متوازية (٦ في نفس الوقت) وبيطبع كل فشل بنصه، وملخص في الآخر.
"""
import argparse, json, os, sys, time, urllib.request, urllib.error
from concurrent.futures import ThreadPoolExecutor

API = 'https://api.cloudflare.com/client/v4'


def put_one(acct, ns, token, path, key, value):
    url = '%s/accounts/%s/storage/kv/namespaces/%s/values/%s' % (API, acct, ns, urllib.parse.quote(key, safe=''))
    req = urllib.request.Request(url, data=value.encode('utf8'), method='PUT')
    req.add_header('Authorization', 'Bearer ' + token)
    req.add_header('Content-Type', 'text/plain; charset=utf-8')
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            body = r.read().decode('utf8', 'replace')
            return key, r.status, body[:200]
    except urllib.error.HTTPError as e:
        return key, e.code, e.read().decode('utf8', 'replace')[:300]
    except Exception as e:
        return key, 0, str(e)[:200]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dir', default='/tmp/kvkeys')
    ap.add_argument('--namespace', required=True)
    ap.add_argument('--account', default=os.environ.get('CLOUDFLARE_ACCOUNT_ID', ''))
    ap.add_argument('--token-env', default='CLOUDFLARE_API_TOKEN')
    ap.add_argument('--workers', type=int, default=6)
    ap.add_argument('--dry-run', action='store_true')
    a = ap.parse_args()
    token = os.environ.get(a.token_env, '')
    if not token:
        sys.exit('missing %s' % a.token_env)
    if not a.account:
        sys.exit('missing --account')

    files = sorted(f for f in os.listdir(a.dir) if not f.startswith('_'))
    meta = json.load(open(os.path.join(a.dir, '_meta.json'), encoding='utf8'))
    print('keys %d · bytes %d · shards %d' % (meta['count'], meta['total_bytes'], meta['shards']))
    if a.dry_run:
        print('dry-run: nothing uploaded'); return

    t0 = time.time()
    ok = fail = 0
    with ThreadPoolExecutor(max_workers=a.workers) as ex:
        futs = []
        for f in files:
            key = f.replace('__', '/')
            val = open(os.path.join(a.dir, f), encoding='utf8').read()
            futs.append(ex.submit(put_one, a.account, a.namespace, token, f, key, val))
        for fu in futs:
            key, st, body = fu.result()
            if st == 200:
                ok += 1
            else:
                fail += 1
                print('FAIL %s %s %s' % (key, st, body))
    print(json.dumps({'ok': ok, 'fail': fail, 'seconds': round(time.time() - t0, 1)}, ensure_ascii=False))


if __name__ == '__main__':
    import urllib.parse
    main()
