#!/usr/bin/env python3
"""Upload a static directory to a Cloudflare Pages project by asset hash, then deploy it.

    deploy_pages.py <project> <root> [--exclude prefix] [--message text]

Assets are content addressed: only files whose bytes the project does not already hold are
uploaded, so a rebuild that changes a few data files uploads a few files.
"""
import base64, hashlib, json, os, sys, time, urllib.error, urllib.request, uuid

ACC = '219423902723dc3f9f042ebc8a9d6516'
TOKEN = open('/tmp/cf.env').read().split('=', 1)[1].strip()
CT = {'.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
      '.mp4': 'video/mp4', '.js': 'application/javascript', '.css': 'text/css',
      '.json': 'application/json', '.html': 'text/html', '.webmanifest': 'application/manifest+json',
      '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.txt': 'text/plain'}


def api(path, data=None, method='POST', auth=None):
    req = urllib.request.Request('https://api.cloudflare.com/client/v4' + path,
        data=json.dumps(data).encode() if data is not None else None, method=method,
        headers={'Authorization': 'Bearer ' + (auth or TOKEN), 'Content-Type': 'application/json'})
    try:
        return json.loads(urllib.request.urlopen(req, timeout=120).read().decode())
    except urllib.error.HTTPError as e:
        return {'success': False, 'status': e.code, 'body': e.read().decode()[:300]}


def main():
    project, root = sys.argv[1], sys.argv[2]
    excludes = [a for i, a in enumerate(sys.argv) if i > 2 and sys.argv[i - 1] == '--exclude']
    message = 'deploy'
    if '--message' in sys.argv:
        message = sys.argv[sys.argv.index('--message') + 1]

    files = []
    for dp, _, fs in os.walk(root):
        for f in fs:
            full = os.path.join(dp, f)
            rel = '/' + os.path.relpath(full, root)
            if any(rel.startswith(x) for x in excludes):
                continue
            files.append((rel, full))
    files.sort()

    man, hashes = {}, set()
    for rel, full in files:
        h = hashlib.sha256(open(full, 'rb').read()).hexdigest()
        man[rel] = h + os.path.splitext(rel)[1].lower()
        hashes.add(man[rel])
    print('files', len(files), 'assets', len(hashes), flush=True)

    tok = api('/accounts/%s/pages/projects/%s/upload-token' % (ACC, project), method='GET')
    jwt = tok.get('jwt') or (tok.get('result') or {}).get('jwt')
    if not jwt:
        print('NO UPLOAD TOKEN', str(tok)[:200]); return 1

    hs = sorted(hashes)
    missing = set()
    # The project answers a hash check 500 at a time and an upload 60 at a time, and one call at a time spent the whole
    # deploy on round trips: 35 checks then 289 uploads, none of them dependent on each other. Six at a time finishes
    # inside one sitting; the calls are independent, so the order they come back in does not matter.
    from concurrent.futures import ThreadPoolExecutor
    def check(chunk):
        r = api('/pages/assets/check-missing', {'hashes': chunk}, auth=jwt)
        return set(r.get('result') or [])
    with ThreadPoolExecutor(max_workers=6) as ex:
        for got in ex.map(check, [hs[i:i + 500] for i in range(0, len(hs), 500)]):
            missing |= got
    print('missing', len(missing), flush=True)

    todo = [(rel, full) for rel, full in files if man[rel] in missing]
    def batch_of(chunk):
        out = []
        for rel, full in chunk:
            b = open(full, 'rb').read()
            out.append({'key': man[rel], 'value': base64.b64encode(b).decode(),
                        'metadata': {'contentType': CT.get(os.path.splitext(rel)[1].lower(), 'application/octet-stream')},
                        'base64': True})
        return out
    def send(chunk):
        r = api('/pages/assets/upload', batch_of(chunk), auth=jwt)
        return r.get('success'), str(r)[:250]
    chunks = [todo[i:i + 60] for i in range(0, len(todo), 60)]
    done = 0
    with ThreadPoolExecutor(max_workers=8) as ex:
        for ok, err in ex.map(send, chunks):
            if not ok:
                print('UPLOAD ERR', err); return 1
            done += 1
            if done % 40 == 0:
                print('  uploaded %d/%d batches' % (done, len(chunks)), flush=True)
    print('uploaded', len(todo), flush=True)
    up = api('/pages/assets/upsert-hashes', {'hashes': sorted(hashes)}, auth=jwt)
    print('upsert-hashes', up.get('success'), len(hashes), flush=True)

    boundary = '----d' + uuid.uuid4().hex
    parts = []
    def field(n, v):
        parts.append(('--' + boundary + '\r\nContent-Disposition: form-data; name="' + n + '"\r\n\r\n' + v + '\r\n').encode())
    field('manifest', json.dumps(man))
    field('branch', 'main')
    field('commit_message', message)
    body = b''.join(parts) + ('--' + boundary + '--\r\n').encode()
    req = urllib.request.Request('https://api.cloudflare.com/client/v4/accounts/%s/pages/projects/%s/deployments' % (ACC, project),
        data=body, method='POST',
        headers={'Authorization': 'Bearer ' + TOKEN, 'Content-Type': 'multipart/form-data; boundary=' + boundary})
    try:
        d = json.loads(urllib.request.urlopen(req, timeout=180).read().decode())
        res = d.get('result') or {}
        print('DEPLOYED', d.get('success'), res.get('url'), (res.get('latest_stage') or {}).get('status'))
    except urllib.error.HTTPError as e:
        print('DEPLOY ERR', e.code, e.read().decode()[:300]); return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
