// node cloudflare/test_symptom_index.mjs — طبقة الأعراض: نفي · حشو · أطول أول.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { matchSymptom, stripFillers } from './src/symptom-index.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const index = JSON.parse(readFileSync(path.join(root, 'site', 'data', 'symptoms.json'), 'utf8'));
let pass = 0; const bad = [];
const ok = (n, c, x = '') => { if (c) pass++; else bad.push(n + (x ? ' :: ' + x : '')); };

ok('الجدول فيه ٤٠٠ عَرَض بعد الدمج (٣٨٩)', index.items.length === index.symptoms && index.items.length >= 380, String(index.items.length));
ok('فيه صياغات مطبَّعة', index.phrasings > 1000, String(index.phrasings));

for (const [said, want] of [['عندي صداع نصفي','S002'],['حاسس بصداع نصفي','S002'],['صداع نصفي ومحتاج حاجة','S002'],['بقالي ٣ أيام عندي صداع','S001'],['عندي صداع','S001']]) {
  const r = matchSymptom(index, said);
  ok(`«${said}» → ${want}`, r && r.sid === want, JSON.stringify(r && { sid: r.sid, sym: r.symptom }));
}
const s2 = matchSymptom(index, 'عندي صداع نصفي');
const s1 = matchSymptom(index, 'عندي صداع');
ok('صداع نصفي ≠ صداع', s2 && s1 && s2.sid !== s1.sid, `${s2 && s2.sid} vs ${s1 && s1.sid}`);
for (const said of ['مش عندي صداع', 'مفيش صداع', 'مش عندي صداع بس عندي كحة']) {
  const r = matchSymptom(index, said);
  ok(`«${said}» منفي`, r && r.negated === true && !r.sid, JSON.stringify(r));
}
ok('الحشو بيتشال', stripFillers('عندي حاسس محتاج صداع') === 'صداع', stripFillers('عندي حاسس محتاج صداع'));
ok('المدة بتفضل', /\d/.test(stripFillers('بقالي ٣ أيام عندي صداع')), stripFillers('بقالي ٣ أيام عندي صداع'));
ok('الشدة بتفضل', stripFillers('عندي صداع شديد').includes('شديد'), stripFillers('عندي صداع شديد'));
const brand = matchSymptom(index, 'بنادول');
ok('براند مابيتحولش لعَرَض', !brand || !brand.sid, JSON.stringify(brand));

if (bad.length) { console.log(bad.length + ' فشل'); for (const b of bad) console.log('  ' + b); process.exit(1); }
console.log(pass + ' فحص نجحوا — ALL PASS');
