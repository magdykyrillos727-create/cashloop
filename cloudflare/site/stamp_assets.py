import hashlib, os, re, subprocess, sys

out = sys.argv[1] if len(sys.argv) > 1 else 'out'
p = os.path.join(out, 'index.html')
html = open(p, encoding='utf-8').read()


def repl(m):
    quote, path = m.group('q'), m.group('p')
    f = os.path.join(out, path.lstrip('/'))
    if not os.path.exists(f):
        return m.group(0)
    h = hashlib.md5(open(f, 'rb').read()).hexdigest()[:8]
    return f'{quote}{path}?v={h}{quote}'


html2, n = re.subn(r'(?P<q>["\'])(?P<p>/(?:[A-Za-z0-9_.-]+\.(?:js|css)))\?v=[^"\']*(?P=q)', repl, html)
# The build he is running, printed at the bottom of the page, so "which version are you on?" is answered by reading
# it instead of by guessing. The short commit is the same string the Worker reports at /api/version.
try:
    sha = subprocess.run(['git', 'rev-parse', '--short', 'HEAD'], capture_output=True, text=True, check=True).stdout.strip()
except Exception:
    sha = 'unknown'
html2 = html2.replace('__BUILD__', sha or 'unknown')
open(p, 'w', encoding='utf-8').write(html2)
print(f'stamped {n} asset links with their own content hash, build {sha or "unknown"}')
