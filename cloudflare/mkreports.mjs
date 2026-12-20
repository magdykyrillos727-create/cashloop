import Database from 'better-sqlite3';
import fs from 'node:fs';
const db = new Database('/tmp/bench.db', { readonly: true });
const norm = (x) => String(x || '').toLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/gu,'')
  .replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ئ/g,'ي').replace(/ؤ/g,'و').replace(/ة/g,'ه')
  .replace(/[^\p{L}\p{N} ]+/gu,' ').replace(/\s+/g,' ').trim();

// ── ١) تقرير المكررات: نفس الاسم المطبّع + نفس السعر + نفس المتجر ──────────────
const rows = db.prepare('SELECT id, merchant_id, name_ar, price_cents, in_stock FROM products').all();
const g = new Map();
for (const r of rows) {
  const k = norm(r.name_ar) + '|' + r.price_cents + '|' + r.merchant_id;
  if (!g.has(k)) g.set(k, []);
  g.get(k).push(r);
}
const dups = [...g.values()].filter((a) => a.length > 1);
const dupRows = dups.sort((a, b) => b.length - a.length);
const md = ['# تقرير المكررات في الكتالوج', '',
  `المصدر: نسخة محلية من قاعدة اللايف (backup ٢٠٢٦-١٢-١٩). المفتاح: الاسم بعد التطبيع + السعر + المتجر.`,
  '', `- إجمالي الأصناف: ${rows.length}`, `- مجموعات مكررة: ${dupRows.length}`,
  `- أصناف زائدة (تكرار): ${dupRows.reduce((n, a) => n + a.length - 1, 0)}`, '',
  '| # | الاسم | السعر (جنيه) | المتجر | الأيديهات | متاح |', '|---|---|---|---|---|---|'];
dupRows.slice(0, 400).forEach((a, i) => {
  md.push(`| ${i + 1} | ${a[0].name_ar.replace(/\|/g, '/')} | ${(a[0].price_cents / 100).toFixed(2)} | ${a[0].merchant_id} | ${a.map((x) => x.id).join(' · ')} | ${a.map((x) => x.in_stock).join(' · ')} |`);
});
md.push('', 'مفيش حاجة اتشالت. القرار قرارك.');
fs.writeFileSync('/downloads/cashloop-duplicates.md', md.join('\n'));

// ── ٢) ملف الـ١٢٠ سؤال: كل سطر فشل بتفاصيله ─────────────────────────────────
const d = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const nameOf = new Map(db.prepare('SELECT id, name_ar FROM products').all().map((r) => [Number(r.id), r.name_ar]));
const L = d.results.flatMap((r) => (r.lines || []).map((l) => ({ ...l, question: r.text || l.text })));
const fail = L.filter((l) => l.verdict !== 'match');
const out = ['# ملف أسئلة الفشل — ١٢٠ سؤال · ٦٠٠ سطر (قياس محلي)', '',
  `المحرك: FTS5 (products_fts) · ${d.summary.pct.match}% match · ${d.summary.pct.wrong}% wrong · ${d.summary.pct.asked}% asked`,
  '', `عدد السطور الفاشلة: ${fail.length} من ${L.length}`, '',
  '| # | السؤال | البند | المطلوب | اللي رجع | الحكم | السبب | استعلام FTS | عدد | أول ٣ أسماء |',
  '|---|---|---|---|---|---|---|---|---|---|'];
fail.forEach((l, i) => {
  const ids = l.fts_ids || [];
  const top3 = ids.slice(0, 3).map((id) => nameOf.get(Number(id)) || id).join(' · ').replace(/\|/g, '/');
  out.push(`| ${i + 1} | ${String(l.question || '').replace(/\|/g, '/')} | ${String(l.q || l.want_name || '').replace(/\|/g, '/')} | ${String(l.want_name || '').replace(/\|/g, '/')} | ${String(l.got_name || '—').replace(/\|/g, '/')} | ${l.verdict} | ${String(l.reason || '').replace(/\|/g, '/')} | \`${String(l.fts_q || '—').replace(/\|/g, '/')}\` | ${ids.length || 0} | ${top3 || '—'} |`);
});
fs.writeFileSync('/downloads/cashloop-failures-120.md', out.join('\n'));
console.log(JSON.stringify({ dups: dupRows.length, dupExtra: dupRows.reduce((n, a) => n + a.length - 1, 0), fail: fail.length, lines: L.length }));
