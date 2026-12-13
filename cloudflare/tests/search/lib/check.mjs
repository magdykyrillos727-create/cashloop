// A tiny test recorder: every file collects checks + metrics and writes out/<name>.<TAG>.json
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
export function suite(name) {
  const checks = [], metrics = {};
  const tag = process.env.TAG || 'run';
  return {
    // advisory: a policy question for the owner; reported, never counted as a failure
    soft(id, ok, detail = '') { checks.push({ id, ok: !!ok, soft: true, detail: String(detail).slice(0, 220) }); },
    // hard check: ok must be true
    check(id, ok, detail = '') { checks.push({ id, ok: !!ok, detail: String(detail).slice(0, 220) }); },
    // rate check: passes when ok/total >= min (min in 0..1)
    rate(id, ok, total, min, detail = '') { const r = total ? ok / total : 1; checks.push({ id, ok: r >= min, detail: `${ok}/${total} = ${(100 * r).toFixed(1)}% (need >= ${(100 * min).toFixed(0)}%) ${detail}`.slice(0, 260) }); metrics[id] = +(100 * r).toFixed(1); },
    metric(k, v) { metrics[k] = v; },
    finish() {
      const failed = checks.filter((c) => !c.ok && !c.soft);
      const advisory = checks.filter((c) => !c.ok && c.soft);
      fs.mkdirSync(path.join(HERE, '../out'), { recursive: true });
      fs.writeFileSync(path.join(HERE, `../out/${name}.${tag}.json`), JSON.stringify({ name, tag, total: checks.length, failed: failed.length, advisory: advisory.length, checks, metrics }, null, 1));
      console.log(`[${tag}] ${name}: ${checks.length - failed.length - advisory.length}/${checks.length} pass, ${failed.length} fail, ${advisory.length} advisory`);
      for (const c of advisory.slice(0, 6)) console.log(`   ADVISORY ${c.id} - ${c.detail}`);
      for (const c of failed.slice(0, 12)) console.log(`   FAIL ${c.id} - ${c.detail}`);
      return failed.length;
    },
  };
}
