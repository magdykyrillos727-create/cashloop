// Photos: every card's picture is served from this project. A catalogue row that points at another server is
// not a shipped photo, so the build replaces it with the product's own file or the sector placeholder, and
// the build check fails when any external reference survives.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, cpSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const py = (code) => execFileSync('python3', ['-c', code], { cwd: here, encoding: 'utf8' }).trim();
let fail = 0;
const ok = (cond, msg) => { if (!cond) { fail++; console.log('FAIL ' + msg); } else console.log('ok   ' + msg); };

// 1. An external URL is not "the product's own photo": resolve falls through to the file named by its code.
const resolved = py(`
import sys, json
sys.path.insert(0, 'scripts')
from imageresolve import resolve
idx = {'99': '/img/products/ext/99.webp'}
p = {'id': 99, 'image_url': 'https://cdn.example.com/a.png'}
print(json.dumps(resolve(p, idx, {})))
`);
const [url, how] = JSON.parse(resolved);
ok(url === '/img/products/ext/99.webp' && how === 'bound:99', 'an external photo gives way to the file named by the product code');

// 2. With no file of its own, the row comes back empty so the build can put the sector placeholder on it.
const bare = JSON.parse(py(`
import sys, json
sys.path.insert(0, 'scripts')
from imageresolve import resolve
print(json.dumps(resolve({'id': 7, 'image_url': 'http://elsewhere.example/b.jpg'}, {}, {})))
`));
ok(bare[0] === '' && bare[1] === 'none', 'an external photo with no local file resolves to nothing, never to the external URL');

// 3. The build check fails on an external reference, and passes when the run says it republishes live data.
const out = mkdtempSync(join(tmpdir(), 'imgchk-'));
mkdirSync(join(out, 'data', 'm', '3'), { recursive: true });
writeFileSync(join(out, 'data', 'm', '3', '0.json'), JSON.stringify([
  { id: 1, image_url: '/img/products/ext/1.webp' },
  { id: 2, image_url: 'https://cdn.example.com/x.png' },
]));
mkdirSync(join(out, 'img', 'products', 'ext'), { recursive: true });
writeFileSync(join(out, 'img', 'products', 'ext', '1.webp'), 'x');
const run = (extra) => {
  try { execFileSync('python3', ['scripts/check_images.py', out, ...extra], { cwd: here, encoding: 'utf8' }); return 0; }
  catch (e) { return e.status || 1; }
};
ok(run([]) !== 0, 'a card loading its photo from another server fails the build check');
ok(run(['--allow-external-refs']) === 0, 'republishing an already-live catalogue may carry them, with a warning');
rmSync(out, { recursive: true, force: true });

// 4. A card naming a local file the deploy does not carry still fails, whatever the flags.
const out2 = mkdtempSync(join(tmpdir(), 'imgchk2-'));
mkdirSync(join(out2, 'data', 'm', '3'), { recursive: true });
writeFileSync(join(out2, 'data', 'm', '3', '0.json'), JSON.stringify([{ id: 3, image_url: '/img/products/ext/missing.webp' }]));
const run2 = (extra) => {
  try { execFileSync('python3', ['scripts/check_images.py', out2, ...extra], { cwd: here, encoding: 'utf8' }); return 0; }
  catch (e) { return e.status || 1; }
};
ok(run2([]) !== 0 && run2(['--allow-external-refs']) !== 0, 'a missing photo file fails the check in every mode');
rmSync(out2, { recursive: true, force: true });

// 5. The catalogue the site is built from carries no external photo today. This one needs a build, and the
// delivery package ships the source without site/out on purpose - so without a build it says what it needs
// and steps aside instead of failing. A suite that is red on a fresh package teaches people to ignore red.
if (!existsSync(join(here, 'site', 'out', 'data', 'm'))) {
  console.log('skip the built catalogue has no external photo reference - no build in site/out (run: python3 site/build.py && ./site/assemble.sh)');
} else {
const live = py(`
import json, os
ext = 0
base = 'site/out/data/m'
for mid in os.listdir(base):
    d = os.path.join(base, mid)
    if not os.path.isdir(d): continue
    for f in os.listdir(d):
        if f.endswith('.json'):
            for r in json.load(open(os.path.join(d, f))):
                if (r.get('image_url') or '').startswith('http'): ext += 1
print(ext)
`);
ok(live === '0', 'the built catalogue has no external photo reference (found ' + live + ')');
}

console.log(fail ? `\n${fail} FAILED` : '\nALL PASS');
process.exit(fail ? 1 : 0);
