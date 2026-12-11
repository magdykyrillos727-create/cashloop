// A unit line on a product page is a unit and a count, never the shelf's own note.
//
// The owner found «الوحدة» printing the pharmacy's stock list - every pack size and its price, slashes and
// all - on زارلتو and on other pages, and a mix of English and Arabic on the same line. The cleaner is
// python (it runs inside the catalogue build), so this test runs its own self-check and then walks the
// built shelf, if there is one, looking for anything the rule forbids.
//
//   node cloudflare/test_unit_lines.mjs
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const out = [];
const check = (name, ok, extra = '') => { out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); return ok; };

// 1. the cleaner itself: the shapes the supplier sheets carried, and what each must become
{
  const r = spawnSync('python3', [join(here, 'scripts', 'clean_units.py'), '--selftest'], { encoding: 'utf8' });
  const text = `${r.stdout || ''}${r.stderr || ''}`;
  check('the cleaner turns every known shelf note into a clean unit', r.status === 0, (text.trim().split('\n').pop() || '').slice(0, 90));
  if (r.status !== 0) console.log(text);
}

// 2. the rule, as one predicate both sides agree on
// A decimal is allowed only as a size glued to a measure - «2.5 كجم», «1.5 لتر» - because there the number is
// the pack. Anywhere else on this line a decimal is what a price looks like.
const MEASURE = 'كجم|كيلو|كيلوجرام|جم|جرام|لتر|مل|ملي|مجم|مليجرام|ملجم';
const dirty = (line) => /[;]/.test(line) || /\//.test(line)
  || (/\d\.\d/.test(line) && !new RegExp(`^\\d+\\.\\d+\\s*(${MEASURE})$`).test(String(line).trim()));

// 3. every unit line in the built shelf, when the build is on disk. Skipped (not failed) without a build:
//    the package the owner receives ships the source, not the assembled site.
const roots = [join(here, 'site', 'out', 'data', 'm'), join(here, 'site', 'data', 'm')].filter((p) => existsSync(p));
if (!roots.length) {
  check('no built shelf on disk to walk (skipped)', true, 'run site/build.py first to include it');
} else {
  let rows = 0, bad = [], blanks = 0;
  for (const root of roots) {
    for (const m of readdirSync(root)) {
      const dir = join(root, m);
      if (!statSync(dir).isDirectory()) continue;
      for (const f of readdirSync(dir).filter((x) => x.endsWith('.json'))) {
        let list;
        try { list = JSON.parse(readFileSync(join(dir, f), 'utf8')); } catch { continue; }
        if (!Array.isArray(list)) continue;
        for (const p of list) {
          if (!p || typeof p.unit !== 'string') { blanks++; continue; }
          rows++;
          if (dirty(p.unit)) bad.push(`${p.sku || p.id}: ${p.unit}`);
        }
      }
    }
  }
  check('no unit line carries a ; or a / or a decimal', bad.length === 0,
    bad.length ? `${bad.length} dirty, first: ${bad[0].slice(0, 80)}` : `${rows} unit lines checked`);
  // A unit line that is still raw English is the other half of the complaint.
  let english = [];
  for (const root of roots) {
    for (const m of readdirSync(root)) {
      const dir = join(root, m);
      if (!statSync(dir).isDirectory()) continue;
      for (const f of readdirSync(dir).filter((x) => x.endsWith('.json'))) {
        let list;
        try { list = JSON.parse(readFileSync(join(dir, f), 'utf8')); } catch { continue; }
        if (!Array.isArray(list)) continue;
        // A garment's size letter (M, L, XL) is what that shelf calls its unit, not a leftover note.
        const sizeToken = (u) => /^[0-9]{0,3}\s*[XSML]{1,3}$/.test(u);
        for (const p of list) if (p && typeof p.unit === 'string' && /[A-Za-z]/.test(p.unit) && !sizeToken(p.unit)) english.push(`${p.sku || p.id}: ${p.unit}`);
      }
    }
  }
  check('no unit line is left in English', english.length === 0,
    english.length ? `${english.length}, first: ${english[0].slice(0, 80)}` : 'all Arabic');

  // «أسماء لاتينية فقط» came off the supplier sheet and means "this row has no Arabic name yet". Once the
  // name is Arabic the label is a lie the customer can read on the page, so it must not survive.
  const LATIN_ONLY = 'أسماء لاتينية فقط';
  let labelled = [];
  for (const root of roots) {
    for (const m of readdirSync(root)) {
      const dir = join(root, m);
      if (!statSync(dir).isDirectory()) continue;
      for (const f of readdirSync(dir).filter((x) => x.endsWith('.json'))) {
        let list;
        try { list = JSON.parse(readFileSync(join(dir, f), 'utf8')); } catch { continue; }
        if (!Array.isArray(list)) continue;
        for (const p of list) {
          if (!p || p.category !== LATIN_ONLY) continue;
          if (/[\u0621-\u064A]/.test(p.name_ar || '')) labelled.push(`${p.sku || p.id}: ${p.name_ar}`);
        }
      }
    }
  }
  check('no product says latin-names-only while showing an Arabic name', labelled.length === 0,
    labelled.length ? `${labelled.length}, first: ${labelled[0].slice(0, 80)}` : 'none');
}

console.log(out.join('\n'));
const failed = out.filter((l) => l.startsWith('FAIL'));
console.log(`\n${out.length - failed.length}/${out.length} passed`);
process.exit(failed.length ? 1 : 0);
