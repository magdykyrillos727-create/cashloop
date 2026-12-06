// One command for the whole full-catalogue number.
//
// Runs every shard of the 40,000-case local-logic test, in batches small enough for a small box, and prints
// one line: cases run, passed, failed, rate, and the failure groups summed across all shards. Every candidate
// fix gets measured the same way, on the complete shelf, before it ships.
//
// Usage: node src/test-full.js [--cases 40000] [--shards 20] [--batch 4] [--fresh]
//        --fresh deletes the rank cache first, so the number is a cold-start number.
const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const arg = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
const CASES = +(arg('cases', 40000));
const SHARDS = +(arg('shards', 20));
const BATCH = +(arg('batch', 4));
const CACHE = process.env.RANK_CACHE || '/tmp/cashloop-rank-cache.json';
if (args.includes('--fresh')) { try { fs.unlinkSync(CACHE); } catch (e) {} }

const runShard = s => new Promise(resolve => {
  execFile(process.execPath, [path.join(__dirname, 'test-local.js')], {
    env: { ...process.env, SHARD: String(s), SHARDS: String(SHARDS), CASES: String(CASES) },
    maxBuffer: 8 << 20,
  }, (err, stdout) => {
    try { resolve(JSON.parse(stdout)); } catch (e) { resolve({ ran: 0, pass: 0, fail: 0, groups: [], error: String(err || e).slice(0, 200) }); }
  });
});

(async () => {
  const all = [];
  for (let s = 0; s < SHARDS; s += BATCH) {
    const batch = [];
    for (let i = s; i < Math.min(s + BATCH, SHARDS); i++) batch.push(runShard(i));
    all.push(...await Promise.all(batch));
    process.stderr.write(`shards ${s}-${Math.min(s + BATCH, SHARDS) - 1} done\n`);
  }
  const groups = new Map();
  let ran = 0, pass = 0, fail = 0, errors = 0;
  for (const d of all) {
    ran += d.ran || 0; pass += d.pass || 0; fail += d.fail || 0;
    if (d.error) errors++;
    for (const [k, v] of d.groups || []) groups.set(k, (groups.get(k) || 0) + v);
  }
  console.log(JSON.stringify({
    full_catalogue: true, cases: ran, pass, fail, rate: ran ? +(100 * pass / ran).toFixed(2) : 0,
    shards: SHARDS, shard_errors: errors,
    groups: [...groups.entries()].sort((a, b) => b[1] - a[1]),
  }, null, 1));
})();
