// The storefront's search bundle, running on the server.
//
// The browser loads /static-api.js and it fetches /data/*.json. Here the same bundle runs in a vm with the same
// globals it expects, except that fetch reads the files from disk instead of the network. Nothing is copied and
// nothing is reimplemented: one search engine, two hosts.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const DATA = process.env.SEARCH_DATA_DIR || path.join(__dirname, '..', 'public', 'data');
const BUNDLE = process.env.SEARCH_BUNDLE || path.join(__dirname, '..', 'public', 'static-api.js');

let ctx = null;

function boot() {
  if (ctx) return ctx;
  const store = new Map();
  const localStorage = {
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: k => store.delete(k),
  };
  const fetchFromDisk = async (url) => {
    const p = String(url).split('?')[0];
    if (process.env.SEARCH_LOG_FETCH) {
      try { fs.appendFileSync(process.env.SEARCH_LOG_FETCH, p + '\n'); } catch (e) {}
    }
    try {
      const buf = fs.readFileSync(path.join(DATA, p.replace(/^\/data\//, '').replace(/^\//, '')));
      return new Response(buf.toString('utf8'), { status: 200, headers: { 'content-type': 'application/json' } });
    } catch (e) {
      return new Response('not found', { status: 404 });
    }
  };
  const sandbox = {
    localStorage, console, setTimeout, clearTimeout, setInterval, clearInterval,
    URLSearchParams, Map, Set, Promise, JSON, Object, Array, String, Number, Error, Date, Math, RegExp,
    isFinite, isNaN, encodeURIComponent, decodeURIComponent, Response, Request, Headers, AbortController,
    TextEncoder, TextDecoder, atob, btoa,
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  sandbox.fetch = fetchFromDisk;
  sandbox.location = { href: 'https://cashloop.local/', hash: '', origin: 'https://cashloop.local' };
  sandbox.navigator = { userAgent: 'node' };
  sandbox.addEventListener = () => {};
  sandbox.document = {
    querySelector: () => null, querySelectorAll: () => [], addEventListener: () => {},
    createElement: () => ({ style: {}, appendChild() {} }), body: { appendChild() {} }, head: { appendChild() {} },
  };
  const code = fs.readFileSync(BUNDLE, 'utf8');
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox, { filename: BUNDLE });
  ctx = sandbox;
  return ctx;
}

// The bundle answers its own API path; this is the same call the page makes.
async function search(q, opts) {
  const s = boot();
  const url = '/api/search?q=' + encodeURIComponent(String(q || '')) + (opts && opts.merchant ? '&m=' + opts.merchant : '');
  const res = await s.fetch(url);
  return res.json();
}

module.exports = { search, boot };
