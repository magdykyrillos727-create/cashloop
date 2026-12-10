// The whole suite in one command: `node run_tests.mjs` (or `npm test` from this folder).
//
// Every test file runs in its own process, in name order, and the run fails if any of them fails. It is the
// same command a person types, the one ops/deploy.sh runs before it publishes, and the one the GitHub
// workflow runs on every push to main - so a change that breaks a rule is stopped by a command rather than
// by somebody remembering to look.
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
// Files that need a live Cloudflare account or the network are named here and stay out of the offline run;
// everything else runs every time.
const OFFLINE_SKIP = new Set(['test_tts.mjs']);
const files = readdirSync(here).filter((f) => /^test_.*\.mjs$/.test(f) && !OFFLINE_SKIP.has(f)).sort();

const rows = [];
let failed = 0;
for (const f of files) {
  const started = Date.now();
  const r = spawnSync(process.execPath, [f], { cwd: here, encoding: 'utf8' });
  const out = `${r.stdout || ''}${r.stderr || ''}`;
  const ok = r.status === 0;
  const last = out.trim().split('\n').filter((l) => l.trim()).pop() || '(no output)';
  const ms = Date.now() - started;
  if (!ok) { failed++; console.log(`\n--- ${f} ---\n${out.trim()}`); }
  rows.push(`${ok ? 'PASS' : 'FAIL'} ${f.padEnd(22)} ${String(ms).padStart(5)}ms  ${last.slice(0, 80)}`);
}
console.log(rows.join('\n'));
console.log(`\n${files.length - failed}/${files.length} test files passed`);
process.exit(failed ? 1 : 0);
