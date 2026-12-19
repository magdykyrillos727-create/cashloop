// صورة واحدة على منتجين مختلفين: الفحص لازم يوقف البناء، مش يتقال في تعليق.
//
// الدرس: 15541 و15542 و15543 كان ليهم نفس الصورة، والعميل شاف شريط أقراص تحت اسم «٧ أكياس» فافتكر إن
// الاسم غلط. الفحص ده بيدّي الملف شاردين فيهما صورة مشتركة جديدة، ولازم يرجع بكود فشل؛ وبعدين شارد نضيف
// ولازم يعدّي. من غير ما يقرا site/out (اللي مش في الريبو).
//
//   node cloudflare/test_photo_guard.mjs
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const out = [];
let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); };

const dir = mkdtempSync(join(tmpdir(), 'photoguard-'));
const shards = join(dir, 'p');
mkdirSync(shards, { recursive: true });
const baseline = join(dir, 'baseline.json');
writeFileSync(baseline, JSON.stringify({ images: {} }));

const run = (rows) => {
  writeFileSync(join(shards, '0.json'), JSON.stringify(rows));
  const r = spawnSync('python3', [join(here, 'scripts', 'check_photo_unique.py')], {
    encoding: 'utf8', env: { ...process.env, PHOTO_SHARDS: shards, PHOTO_BASELINE: baseline },
  });
  return { code: r.status, text: `${r.stdout || ''}${r.stderr || ''}` };
};

const shared = run({
  1: { id: 1, image_url: '/img/products/ext/same.webp' },
  2: { id: 2, image_url: '/img/products/ext/same.webp' },
});
check('one image on two different products fails the build', shared.code === 1, shared.text.trim().split('\n')[0]);

const clean = run({
  1: { id: 1, image_url: '/img/products/ext/one.webp' },
  2: { id: 2, image_url: '/img/products/ext/two.webp' },
  3: { id: 3, image_url: '/img/placeholder.svg' },
  4: { id: 4, image_url: '/img/placeholder.svg' },
});
check('different images pass, and the shared placeholder is not counted', clean.code === 0, clean.text.trim().split('\n')[0]);

// خط الأساس: صورة موجودة قبل كده بتعدّي، وزيادة صف عليها بتوقف.
const up = spawnSync('python3', [join(here, 'scripts', 'check_photo_unique.py'), '--update'], {
  encoding: 'utf8', env: { ...process.env, PHOTO_SHARDS: shards, PHOTO_BASELINE: baseline },
});
check('the baseline can be written on purpose', up.status === 0);
const same = run({ 1: { id: 1, image_url: '/img/products/ext/one.webp' }, 2: { id: 2, image_url: '/img/products/ext/two.webp' } });
check('an existing baseline passes unchanged', same.code === 0, same.text.trim().split('\n')[0]);
const grown = run({ 1: { id: 1, image_url: '/img/products/ext/one.webp' }, 2: { id: 2, image_url: '/img/products/ext/one.webp' } });
check('a baseline image that gains a product stops the build', grown.code === 1, grown.text.trim().split('\n')[0]);

rmSync(dir, { recursive: true, force: true });
for (const l of out) if (l.startsWith('FAIL')) console.log(l);
console.log(`\n${out.length - failed}/${out.length} checks passed`);
process.exit(failed ? 1 : 0);
