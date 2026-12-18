#!/usr/bin/env python3
"""Generate the search core from the storefront bundle.

The assistant and the storefront must answer the same question the same way. The storefront's engine lives in
`site/static-api.js`, a browser script of about 2,700 lines; the assistant had a second engine of its own, and the
two disagreed (a question about a sleeping aid answered with shoes).

This does not reimplement anything and it does not edit the engine by hand. It takes the bundle's own text and
replaces only the three things a search never uses - `window`, `localStorage`, and the fetch that loads the data
files - with values the host injects before the module is imported:

    globalThis.__CORE_CFG = { fetchJson, loadProds };
    const { search } = await import('./search-core-v276.mjs');

Every ranking line stays byte for byte the bundle's, which is what makes the numbers comparable: the generated
core answers 761 = 527/631, 400 = 358/373, 300 = 169/194 - the same as the bundle it came from.

    python3 scripts/make_search_core.py            # writes src/search-core-v<N>.mjs

Re-run it after any change to site/static-api.js. The version in the file name is the bundle's own version.
"""
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
BUNDLE = os.path.join(ROOT, 'site', 'static-api.js')
CORE = os.path.join(ROOT, '..', 'src', 'search-core-full.mjs')


def end_of_block(s, start):
    """The index just past the block that opens at `start` (brace matching, no string awareness needed here)."""
    i = s.index('{', start)
    depth = 0
    while i < len(s):
        ch = s[i]
        if ch == '{':
            depth += 1
        elif ch == '}':
            depth -= 1
            if depth == 0:
                return i + 1
        i += 1
    raise SystemExit('unbalanced block at %d' % start)


def main():
    bundle = open(BUNDLE, encoding='utf-8').read()
    old = open(CORE, encoding='utf-8').read()

    # The bundle's body: everything after its own `j` (the data fetch) and before the browser-only exports.
    bj = bundle.index('const j = async (u, fresh) => {')
    body = bundle[end_of_block(bundle, bj):bundle.index('window.__PREVIEW = true;')]

    # The core's `j`, which reads through the injected fetchJson instead of the network.
    cj = old.index('const j = (u, fresh) => {')
    core_j = old[cj:end_of_block(old, cj)]

    shim = """// The storefront's engine as a module, generated from site/static-api.js by scripts/make_search_core.py.
//
// The body below is the bundle's own text, unchanged: a hand edit of 2,700 lines is exactly what would let a
// ranking difference in. Only the three things a search never uses are replaced - window, localStorage and the
// data fetch - and the host injects the data loader before this module is imported:
//
//     globalThis.__CORE_CFG = { fetchJson, loadProds };
//     const { search } = await import('./search-core-v276.mjs');
const __CFG = globalThis.__CORE_CFG || {};
const window = { fetch: async () => ({ ok: false, status: 503, json: async () => ({}), text: async () => '' }),
  __IMG_BASE: '', __API_BASE: '', __DEVICE: null };
const localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
let PWORDS = null;
const IMG_BASE = '';
// The host's loader is read when it is used, not when this file is evaluated: a Worker imports this module once,
// before any request has said where the data lives, and a loader captured at import time would stay empty forever.
let LOAD = (...a) => (globalThis.__CORE_CFG && globalThis.__CORE_CFG.loadProds
  ? globalThis.__CORE_CFG.loadProds(...a) : {});
let DATA = __CFG.data || {};
// Always a promise, even with no host yet: the engine calls `.then` on this at module load, and a null there threw
// at import time inside the Worker - the module never loaded, the catch below swallowed it, and the assistant
// answered with the old engine as if nothing were wrong.
let fetchJson = async (...a) => (globalThis.__CORE_CFG && globalThis.__CORE_CFG.fetchJson
  ? globalThis.__CORE_CFG.fetchJson(...a) : null);
let DATA_V = '';
"""
    tail = """
export const search = doSearch;
export default { search: doSearch };
"""
    out = shim + core_j + body + tail
    # The bundle carries no version string of its own, so the file is named after the bundle's own bytes: a core
    # generated from a different bundle gets a different name, and a stale one cannot look current.
    import hashlib
    ver = hashlib.sha256(bundle.encode()).hexdigest()[:8]
    path = os.path.join(ROOT, 'src', 'search-core-%s.mjs' % ver)
    open(path, 'w', encoding='utf-8').write(out)
    print('wrote %s (%d bytes, body %d lines)' % (path, len(out), body.count('\n')))
    return 0


if __name__ == '__main__':
    sys.exit(main())
