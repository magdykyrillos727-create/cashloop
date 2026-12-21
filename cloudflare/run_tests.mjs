// The whole suite in one command: `node run_tests.mjs` (or `npm test` from this folder).
//
// Every test file runs in its own process, in name order, and the run fails if any of them fails. It is the
// same command a person types, the one ops/deploy.sh runs before it publishes, and the one the GitHub
// workflow runs on every push to main - so a change that breaks a rule is stopped by a command rather than
// by somebody remembering to look.
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
// Every test file runs, every time. Nothing in the suite needs a Cloudflare account, a key or the network:
// they all build their own throwaway SQLite database from migrations/. If a future test does need a live
// service, name it here and say why - a silently skipped test is a test nobody runs.
const OFFLINE_SKIP = new Set();
const files = readdirSync(here).filter((f) => /^test_.*\.mjs$/.test(f) && !OFFLINE_SKIP.has(f)).sort();

// حارس الحصة قبل أي مجموعة اختبارات: بنقرا عدّاد D1 من Analytics (مش من D1). الاختبارات نفسها محلية كلها،
// فمش بنوقفها — اللي بنوقفه هو أي فحص بيلمس الحي (ops/verify-live.sh). وبنمنع من الأصل إن اختبار يلمس
// الحي: أي ملف اختبار فيه fetch على الدومين الحقيقي بيفشّل السويت.
{
  const { spawnSync } = await import('node:child_process');
  const q = spawnSync(process.execPath, ['ops/d1_quota.mjs'], { cwd: here, encoding: 'utf8', env: { ...process.env, D1_QUOTA_STOP: '2' } });
  const line = String(q.stdout || '').split('\n').find((l) => l.startsWith('D1 rows read')) || '';
  if (line) console.log(line);
  const LIVE = /fetch\([^)]*(?:cashloop-api\.cashloop\.workers\.dev|cashloop\.pages\.dev)/;
  const touching = files.filter((f) => LIVE.test(readFileSync(join(here, f), 'utf8')));
  if (touching.length) {
    console.log(`FAIL ${touching.length} test file(s) call the live site: ${touching.join(', ')}`);
    console.log('الاختبارات على نسخة محلية أو على الملفات المنشورة — مفيش اختبار بيقرا من الحي.');
    process.exit(1);
  }
}

// **قائمة الأحمر المعروف.** كل تست فاشل على اللايف المنشور (أو على هارنس) بيتكتب هنا
// بالاسم + التاريخ + السبب. السويت بيفشل بس على تست **مش** في القائمة — فالتغيير الجديد
// بيتوقف، والعيب القديم اللي موجود على اللينك مش بيقفل النشر للأبد.
const KNOWN_FILE = join(here, 'ops', 'known-red.txt');
const known = new Map();
if (existsSync(KNOWN_FILE)) {
  for (const line of readFileSync(KNOWN_FILE, 'utf8').split('\n')) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const [name, ...rest] = t.split('#');
    known.set(name.trim(), rest.join('#').trim());
  }
}

const rows = [];
let failed = 0, newFailed = 0, knownFailed = 0, stale = [];
for (const f of files) {
  const started = Date.now();
  const r = spawnSync(process.execPath, [f], { cwd: here, encoding: 'utf8' });
  const out = `${r.stdout || ''}${r.stderr || ''}`;
  const ok = r.status === 0;
  const last = out.trim().split('\n').filter((l) => l.trim()).pop() || '(no output)';
  const ms = Date.now() - started;
  if (!ok) {
    failed++;
    if (known.has(f)) { knownFailed++; rows.push(`KNOWN ${f.padEnd(21)} ${String(ms).padStart(5)}ms  ${known.get(f).slice(0, 60)}`); }
    else { newFailed++; console.log(`\n--- ${f} ---\n${out.trim()}`); rows.push(`FAIL ${f.padEnd(22)} ${String(ms).padStart(5)}ms  ${last.slice(0, 80)}`); }
  } else {
    if (known.has(f)) stale.push(f);
    rows.push(`PASS ${f.padEnd(22)} ${String(ms).padStart(5)}ms  ${last.slice(0, 80)}`);
  }
}
console.log(rows.join('\n'));
if (stale.length) console.log(`\nnote: ${stale.length} known-red entr(ies) now pass — remove them from ops/known-red.txt: ${stale.join(', ')}`);
console.log(`\n${files.length - failed}/${files.length} test files passed · ${knownFailed} known-red · ${newFailed} new failure(s)`);
process.exit(newFailed ? 1 : 0);
