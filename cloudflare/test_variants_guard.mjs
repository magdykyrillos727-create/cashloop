// بوابة الأحجام: الفحص اللي بيمنع إن المقاسات تفضل في D1 ومتوصلش للملفات اللي التطبيق بيقراها.
//
// الفيتشر اتبنى ١٤ ديسمبر، والأحجام كانت موجودة (٧٥٤٣ فاريانت على ٢٤٨٢ منتج)، واللينك فضل بيوري مقاس واحد
// لكل وجبة لأن slim_p.py كان بيشيل حقل `variants` من الملفات المنشورة. التوثيق مش كفاية — الاختبار ده بيشغّل
// نفس السكربت اللي assemble.sh بيشغّله قبل النشر: على بيانات صغيرة بيمسك الفقد، وعلى بناء حقيقي لو موجود
// بيتأكد إن كل مقاس وصل.
//
//   node cloudflare/test_variants_guard.mjs
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync, existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const script = join(here, 'scripts', 'check_variants.py');
const run = (args) => spawnSync('python3', [script, ...args], { cwd: here, encoding: 'utf8' });

const out = [];
let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); };

// 1. The guard's own two cases, so the check itself is tested and not just trusted.
const self = run(['--self-test']);
check('the guard passes a shelf where every size shipped, and fails one where a size went missing',
  self.status === 0 && /ALL PASS/.test(self.stdout || ''), (self.stdout || self.stderr).trim().split('\n').slice(-1)[0]);

// 2. A real pair of files: one catalogue with two sizes and a built site that lost one of them.
const ROOT = '/tmp/cashloop-variants-guard';
rmSync(ROOT, { recursive: true, force: true });
mkdirSync(join(ROOT, 'out', 'data', 'detail'), { recursive: true });
const cat = { 7: { meta: { id: 7 }, products: [
  { id: 11790, name_ar: 'بيتزا تشيكن رانش', variants: [{ id: 83, size: 'وسط', price: 16000 }, { id: 84, size: 'كبير', price: 19000 }] },
] } };
writeFileSync(join(ROOT, 'catalogue.json'), JSON.stringify(cat));
writeFileSync(join(ROOT, 'out', 'data', 'detail', '6.json'), JSON.stringify({
  '11790': { variants: [{ id: 83, size: 'وسط', price: 16000 }, { id: 84, size: 'كبير', price: 19000 }] },
}));
const good = run([join(ROOT, 'catalogue.json'), join(ROOT, 'out')]);
check('a build that carries both sizes passes', good.status === 0 && /OK/.test(good.stdout || ''), (good.stdout || good.stderr).trim().split('\n').slice(-1)[0]);

writeFileSync(join(ROOT, 'out', 'data', 'detail', '6.json'), JSON.stringify({
  '11790': { variants: [{ id: 83, size: 'وسط', price: 16000 }] },
}));
const short = run([join(ROOT, 'catalogue.json'), join(ROOT, 'out')]);
check('a build that lost the large size stops the deploy', short.status === 1 && /مش مطابقة/.test(short.stdout || ''), `status ${short.status}`);

writeFileSync(join(ROOT, 'out', 'data', 'detail', '6.json'), JSON.stringify({}));
const none = run([join(ROOT, 'catalogue.json'), join(ROOT, 'out')]);
check('a build that lost every size stops the deploy', none.status === 1, `status ${none.status}`);

// 3. The gate is wired where the deploy runs, not only available.
const asm = spawnSync('bash', ['-n', join(here, 'site', 'assemble.sh')], { encoding: 'utf8' });
const asmText = existsSync(join(here, 'site', 'assemble.sh')) ? readFileSync(join(here, 'site', 'assemble.sh'), 'utf8') : '';
check('assemble.sh runs the guard before it publishes', /check_variants\.py/.test(asmText), asm.status === 0 ? 'wired' : 'assemble.sh broken');

for (const l of out) if (l.startsWith('FAIL')) console.log(l);
console.log(`\n${out.length - failed}/${out.length} checks passed`);
process.exit(failed ? 1 : 0);
