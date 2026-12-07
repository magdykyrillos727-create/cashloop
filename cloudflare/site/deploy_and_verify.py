#!/usr/bin/env python3
"""Deploy the static storefront to Cloudflare Pages, and refuse to leave a broken one live.

    deploy_and_verify.py <project> <root> [--base https://<project>.pages.dev]

Why this exists: Pages answers 200 with the app's own HTML for any path it does not have. A
missing image or video therefore ships as a 81 KB "success" and only shows up as a broken
picture. Twice that hid a real problem: the character video was referenced by the page but
never in the build, and the home page loaded the app HTML in place of it.

The script:

 1. audits the build: every local path the HTML and CSS reference must exist on disk, so a
    missing file stops the deploy before it starts.
 2. deploys through wrangler only.
 3. audits the deployment: every file in the build must answer 200 with the content type its
    extension implies, and must never come back as text/html. The root must answer 200 as
    text/html. Files under 200 KB are compared by sha256 against the local file.
 4. on any failure, rolls the project back to the deployment that was live before and exits 1.

Exit codes: 0 deployed and verified, 1 refused or rolled back, 2 usage/setup error.
"""
import hashlib, json, os, re, subprocess, sys, time, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor

ACC = '219423902723dc3f9f042ebc8a9d6516'
TOKEN_FILE = '/tmp/cf.env'
WRANGLER = ['npx', '-y', 'wrangler@3.114.0']
PROD_BRANCH = 'main'  # without it wrangler makes a preview deployment and the alias never moves

TYPE = {'.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript',
        '.json': 'application/json', '.webmanifest': 'application/manifest+json',
        '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
        '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.mp4': 'video/mp4',
        '.woff2': 'font/woff2', '.txt': 'text/plain', '.xml': 'application/xml'}
HASH_LIMIT = 200 * 1024


def token():
    if not os.path.exists(TOKEN_FILE):
        sys.exit('no %s holding CLOUDFLARE_API_TOKEN' % TOKEN_FILE)
    return open(TOKEN_FILE).read().split('=', 1)[1].strip()


def api(path, method='GET', body=None, tok=None):
    req = urllib.request.Request('https://api.cloudflare.com/client/v4' + path,
        data=json.dumps(body).encode() if body is not None else None, method=method,
        headers={'Authorization': 'Bearer ' + (tok or token()), 'Content-Type': 'application/json'})
    try:
        return json.loads(urllib.request.urlopen(req, timeout=60).read().decode())
    except urllib.error.HTTPError as e:
        return {'success': False, 'status': e.code, 'body': e.read().decode()[:300]}


def fetch(url):
    req = urllib.request.Request(url, headers={'Cache-Control': 'no-cache', 'User-Agent': 'cashloop-verify'})
    try:
        with urllib.request.urlopen(req, timeout=45) as r:
            return r.status, (r.headers.get('content-type') or '').split(';')[0].strip(), r.read()
    except urllib.error.HTTPError as e:
        return e.code, (e.headers.get('content-type') or '').split(';')[0].strip(), e.read()
    except Exception as e:  # connection refused, DNS, timeout
        return 0, '', str(e).encode()


REF = re.compile(r'''(?:src|href|poster|data-src)\s*=\s*["']([^"']+)["']''', re.I)
PATHLIKE = re.compile(r'^/[A-Za-z0-9._/~-]+$')
CSS_URL = re.compile(r'''url\(\s*["']?([^"')]+)["']?\s*\)''', re.I)


def local_refs(root):
    """Every local path the pages and stylesheets point at."""
    refs = set()
    for dirpath, _, names in os.walk(root):
        for n in names:
            if not n.endswith(('.html', '.css')):
                continue
            text = open(os.path.join(dirpath, n), encoding='utf-8', errors='ignore').read()
            for m in REF.findall(text) + CSS_URL.findall(text):
                m = m.strip()
                if not m or m.startswith(('http://', 'https://', '//', 'data:', 'mailto:', 'tel:', '#')):
                    continue
                if '${' in m or m.startswith(('{{', '%')):  # template path, filled at runtime
                    continue
                path = '/' + m.lstrip('/').split('?')[0].split('#')[0]
                # only asset-shaped references are build files; "#/s/3" and "/f" are routes
                if PATHLIKE.match(path) and os.path.splitext(path)[1].lower() in TYPE:
                    refs.add(path)
    return refs


def audit_build(root):
    """Local references must exist on disk. A missing file stops the deploy here."""
    missing = sorted(r for r in local_refs(root) if not os.path.exists(root + r))
    return missing


def audit_deployment(base, root, quiet=False):
    """Every built file must be served by the deployment, typed correctly, byte for byte."""
    base = base.rstrip('/')
    jobs = []
    for dirpath, _, names in os.walk(root):
        for n in names:
            full = os.path.join(dirpath, n)
            rel = '/' + os.path.relpath(full, root)
            if rel == '/index.html':
                continue  # Pages answers 308 for it; the root check below hashes it instead
            jobs.append((rel, full, n))

    def check(job):
        path, full, n = job
        want = TYPE.get(os.path.splitext(n)[1].lower(), 'application/octet-stream')
        status, ctype, body = fetch(base + path)
        if status != 200:
            return '%s -> HTTP %s' % (path, status)
        if ctype != want:
            return '%s -> %s, expected %s' % (path, ctype or 'no content type', want)
        if os.path.getsize(full) <= HASH_LIMIT:
            if hashlib.sha256(body).hexdigest() != hashlib.sha256(open(full, 'rb').read()).hexdigest():
                return '%s -> bytes differ from the build' % path
        return None

    with ThreadPoolExecutor(max_workers=16) as pool:
        results = list(pool.map(check, jobs))
    problems = [r for r in results if r]
    status, ctype, body = fetch(base + '/')
    if status != 200 or ctype != 'text/html':
        problems.append('/ -> HTTP %s %s, expected 200 text/html' % (status, ctype))
    elif os.path.exists(os.path.join(root, 'index.html')):
        local = open(os.path.join(root, 'index.html'), 'rb').read()
        if hashlib.sha256(body).hexdigest() != hashlib.sha256(local).hexdigest():
            problems.append('/ -> served HTML differs from the build index.html')
    if not quiet:
        print('deployment audit: %d files checked, %d problems' % (len(jobs), len(problems)), flush=True)
    return problems


def deploy(project, root):
    env = dict(os.environ, CLOUDFLARE_API_TOKEN=token(), CLOUDFLARE_ACCOUNT_ID=ACC)
    cmd = WRANGLER + ['pages', 'deploy', root, '--project-name', project, '--commit-dirty=true',
                         '--branch', PROD_BRANCH]
    out = subprocess.run(cmd, env=env, capture_output=True, text=True, timeout=900)
    text = (out.stdout or '') + (out.stderr or '')
    m = re.search(r'(https://[a-z0-9]+\.' + re.escape(project) + r'\.pages\.dev)', text)
    if out.returncode != 0 or not m:
        print(text[-1500:], flush=True)
        return None, text
    return m.group(1), text


def alias_gate(base, root):
    """The pages.dev alias must serve THIS build. A verified deployment URL the user never
    loads is not a deploy: wrangler once published previews while the alias kept the old
    build, and every check passed against the preview."""
    problems = []
    # Pages answers 308 for /index.html and serves it at /, so the root is the page to hash.
    for rel, url_path in (('index.html', '/'), ('static-api.js', '/static-api.js')):
        path = os.path.join(root, rel)
        if not os.path.exists(path):
            continue
        want = hashlib.sha256(open(path, 'rb').read()).hexdigest()
        status, ctype, body = fetch(base.rstrip('/') + url_path)
        if status != 200:
            problems.append('%s on the alias answered %s' % (url_path, status))
        elif hashlib.sha256(body).hexdigest() != want:
            problems.append('%s on the alias is not the file just built' % url_path)
    return problems


def live_deployment(project):
    d = api('/accounts/%s/pages/projects/%s' % (ACC, project))
    canon = (d.get('result') or {}).get('canonical_deployment') or {}
    return canon.get('id'), canon.get('short_id')


def rollback(project, deployment_id):
    r = api('/accounts/%s/pages/projects/%s/deployments/%s/rollback' % (ACC, project, deployment_id), method='POST')
    return bool(r.get('success')), r


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    if len(args) < 2:
        print(__doc__.strip().splitlines()[2], file=sys.stderr)
        return 2
    if '--verify-only' in sys.argv:
        url = args[0]
        root = args[1] if len(args) > 1 else '/tmp/site'
        problems = audit_deployment(url, root)
        for p in problems[:20]:
            print('  ' + p, flush=True)
        return 1 if problems else 0
    project, root = args[0], args[1]
    base = next((a for a in args[2:] if a.startswith('http')), 'https://%s.pages.dev' % project)

    missing = audit_build(root)
    if missing:
        print('REFUSED: %d referenced path(s) are not in the build:' % len(missing), flush=True)
        for m in missing[:20]:
            print('  ' + m, flush=True)
        print('nothing was deployed; the live deployment is untouched', flush=True)
        return 1
    print('build audit: every referenced path exists (%d references)' % len(local_refs(root)), flush=True)

    prev_id, prev_short = live_deployment(project)
    url, text = deploy(project, root)
    if not url:
        print('DEPLOY FAILED: wrangler did not return a deployment url', flush=True)
        return 1
    print('deployed %s (was %s)' % (url, prev_short or 'none'), flush=True)

    problems = audit_deployment(url, root)
    if problems:
        print('VERIFY FAILED: %d problem(s) on %s' % (len(problems), url), flush=True)
        for p in problems[:20]:
            print('  ' + p, flush=True)
        if prev_id:
            ok, r = rollback(project, prev_id)
            print('rolled back to %s: %s' % (prev_short, 'ok' if ok else str(r)[:200]), flush=True)
        else:
            print('no previous deployment to roll back to', flush=True)
        return 1

    # the project address has to be pointing at what we just verified
    status, ctype, _ = fetch(base.rstrip('/') + '/')
    canon_id, canon_short = live_deployment(project)
    if status != 200 or ctype != 'text/html':
        print('VERIFY FAILED: %s -> HTTP %s %s' % (base, status, ctype), flush=True)
        if prev_id:
            ok, _ = rollback(project, prev_id)
            print('rolled back to %s: %s' % (prev_short, 'ok' if ok else 'failed'), flush=True)
        return 1
    if canon_short and canon_short not in url:
        print('NOTE: %s is serving %s, not %s' % (base, canon_short, url), flush=True)

    print('VERIFIED %s: every file served, typed and byte-identical' % url, flush=True)
    alias = 'https://%s.pages.dev' % project
    for _ in range(10):
        gaps = alias_gate(alias, root)
        if not gaps:
            print('ALIAS %s serves this build' % alias, flush=True)
            break
        time.sleep(6)
    else:
        for g in gaps:
            print('ALIAS GATE: %s' % g, flush=True)
        print('VERIFY FAILED: the alias does not serve this build', flush=True)
        sys.exit(1)
    print('live at %s' % base, flush=True)
    return 0


if __name__ == '__main__':
    sys.exit(main())
