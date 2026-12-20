// node cloudflare/test_live_escalate.mjs — أي واجهة بتقرا /live/search لازم تحترم escalate.
//
// العيب اللي ده بيمنعه: الـAPI رجّع «الحالة دي محتاجة دكتور» بصفر صفوف، والصفحة خدت الصفوف بس (items)
// ورمت escalate، فكملت بحث وورّت العميل منتجات لحالة خطرة. الرد الصح كان بيوصل وبيترمي.
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const site = path.join(root, 'site');
let pass = 0; const bad = [];
const ok = (n, c, x = '') => { if (c) pass++; else bad.push(n + (x ? ' :: ' + x : '')); };

const readers = readdirSync(site).filter((f) => /\.(js|html)$/.test(f))
  .filter((f) => readFileSync(path.join(site, f), 'utf8').includes('/live/search'));
ok('فيه قارئ واحد على الأقل لـ/live/search', readers.length > 0);
for (const f of readers) {
  const src = readFileSync(path.join(site, f), 'utf8');
  ok(`${f} بيقرا escalate من الرد`, /escalate/.test(src));
  ok(`${f} بيفضّي الصفوف لما escalate`, /escalate\s*\?\s*\[\]/.test(src) || /if\s*\(\s*(?:result|j)\.escalate\s*\)/.test(src));
}

const live = readFileSync(path.join(site, 'live.js'), 'utf8');
const gate = live.indexOf('if (result.escalate)');
const hits = live.indexOf('liveState.hits = result.items.filter');
ok('live.js: بوابة escalate قبل تعيين الصفوف', gate > 0 && hits > 0 && gate < hits, `gate=${gate} hits=${hits}`);
ok('live.js: البوابة بترجع صفر صفوف', /if \(result\.escalate\) \{[\s\S]{0,200}items: \[\]/.test(live));
ok('live.js: الصفوف بتتفضّى جوه البوابة', /if \(result\.escalate\) \{[\s\S]{0,140}liveState\.hits = \[\]/.test(live));

console.log(`\nقرّاء /live/search: ${readers.join(' · ') || 'مفيش'}`);
console.log(bad.length ? `${bad.length} فشل\n  ` + bad.join('\n  ') : `${pass} فحص نجحوا — ALL PASS`);
process.exit(bad.length ? 1 : 0);
