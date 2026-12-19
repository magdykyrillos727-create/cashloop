// The assistant console: what each request did and what it cost, for the owner's eyes only.
//
// Why it exists: on 2026-12-11 the day's D1 row allowance ran out before noon and nobody could say which
// requests spent it. Every answer from the Worker already counts its own rows (x-d1-rows); this keeps those
// numbers, one row per request, so the question "what spent the allowance" is answered from the app instead
// of from Cloudflare's dashboard the next morning.
//
// What is deliberately NOT here: audio, transcripts, or what anybody said. A typed sentence is kept only
// when the caller is the owner himself; a spoken request keeps the tool names and the counts of what they
// returned, never the words. Rows older than RETENTION_DAYS are deleted when the console is opened.

export const RETENTION_DAYS = 7;
export const LIMIT = 5000000;
// The account-wide cap on whole-catalogue statements a day (env FULL_SCAN_CAP_PER_DAY, default 60).
export const SCAN_CAP = 60;

const DAY = () => new Date().toISOString().slice(0, 10);

// One row per request, written after the answer is sent. A log that cannot be written must never cost the
// caller an answer, so every failure here is swallowed.
export async function logRequest(env, row) {
  try {
    const ts = new Date().toISOString();
    await env.DB.prepare(
      `INSERT INTO assistant_console (ts, day, kind, path, text, tools, rows_read, rows_written, statements, ms, heavy, user_id)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`
    ).bind(
      ts, ts.slice(0, 10), row.kind || 'api', String(row.path || '').slice(0, 80),
      row.text == null ? null : String(row.text).slice(0, 300),
      String(row.tools || '').slice(0, 200),
      Math.max(0, Number(row.rows) || 0),
      // The two budgets are separate on D1, so both numbers are kept: reads decide the daily allowance, writes
      // decide the one that runs out first.
      Math.max(0, Number(row.writes) || 0), Math.max(0, Number(row.statements) || 0),
      Math.max(0, Math.round(Number(row.ms) || 0)),
      (Number(row.rows) || 0) > 20000 ? 1 : 0, row.userId || null
    ).run();
  } catch (e) {
    // no console row, no broken request
  }
}

// The tools a request used, in order, as name:count. Payloads are never kept: a count answers "did the
// search find anything" without keeping the rows or the sentence that asked for them.
export function toolsFrom(response) {
  const out = [];
  if (!response || typeof response !== 'object') return '';
  const push = (name, n) => out.push(`${name}:${Number(n) || 0}`);
  if (Array.isArray(response.items)) push(response.intent === 'confirm' ? 'confirm' : 'basket', response.items.length);
  if (Array.isArray(response.results)) push('search', response.results.length);
  if (Array.isArray(response.suggestions)) push('suggest', response.suggestions.length);
  if (response.mode === 'question') push('question', 1);
  return out.join(' | ');
}

export async function prune(env) {
  const cut = new Date(Date.now() - RETENTION_DAYS * 86400000).toISOString();
  try {
    await env.DB.prepare('DELETE FROM assistant_console WHERE ts < ?').bind(cut).run();
  } catch (e) {
    // an old row that cannot be deleted is not a reason to fail a page
  }
}

// Today's rows read by the assistant's own requests. It is the number this console can stand behind: D1's
// daily total also counts the shelf pages, the staff sheet, TTS and anything run outside the Worker, and the
// database does not expose that counter to SQL. The page says exactly which number it is showing, so nobody
// reads it as the whole day.
// Until migration 0023 is applied the table is not there. The console then says so instead of failing: a page
// that 500s because it is early is a page nobody trusts.
export async function ready(env) {
  try {
    await env.DB.prepare('SELECT 1 FROM assistant_console LIMIT 1').first();
    return true;
  } catch (e) {
    return false;
  }
}

// What one action costs, per kind of action: the average, the worst, and how many of them walked the whole
// catalogue. That is the number the owner asked for - "a search, a browse and a cart each take a limited,
// sane number of reads" - and it is read from the same log, once, when the console opens.
const ACTIONS = [
  ['/search', 'بحث'], ['/assistant', 'مساعد'], ['/assistant/voice', 'صوت'], ['/live/search', 'لايف بحث'],
  ['/cart', 'سلة'], ['/cart/items', 'إضافة للسلة'], ['/quote', 'فاتورة'], ['/orders', 'أوردر'],
  ['/orders/direct', 'أوردر مباشر'], ['/settings', 'تحميل الصفحة'], ['/me', 'تحميل الحساب'],
];

export async function perAction(env) {
  const day = DAY();
  const r = await env.DB.prepare(
    `SELECT path, COUNT(*) AS n, COALESCE(AVG(rows_read),0) AS avg, COALESCE(MAX(rows_read),0) AS worst,
            COALESCE(SUM(heavy),0) AS heavy
       FROM assistant_console WHERE day = ? GROUP BY path`
  ).bind(day).all();
  const by = new Map(((r && r.results) || []).map((x) => [x.path, x]));
  return ACTIONS.filter(([p]) => by.has(p)).map(([p, label]) => {
    const x = by.get(p);
    return { path: p, label, n: Number(x.n), avg: Math.round(Number(x.avg)), worst: Number(x.worst), heavy: Number(x.heavy) };
  });
}

export async function scanBudget(env) {
  const day = DAY();
  try {
    const r = await env.DB.prepare('SELECT scans FROM scan_budget WHERE day = ?').bind(day).first();
    return { used: Number((r && r.scans) || 0), cap: SCAN_CAP };
  } catch (e) {
    return { used: null, cap: SCAN_CAP };
  }
}

export async function totals(env) {
  const day = DAY();
  const r = await env.DB.prepare(
    `SELECT COUNT(*) AS requests, COALESCE(SUM(rows_read),0) AS rows, COALESCE(MAX(rows_read),0) AS worst,
            COALESCE(SUM(heavy),0) AS heavy
       FROM assistant_console WHERE day = ?`
  ).bind(day).first();
  const rows = Number((r && r.rows) || 0);
  return {
    day,
    requests: Number((r && r.requests) || 0),
    rows_read: rows,
    worst_request: Number((r && r.worst) || 0),
    heavy: Number((r && r.heavy) || 0),
    limit: LIMIT,
    left: Math.max(0, LIMIT - rows),
    pct: Math.min(100, Math.round((rows / LIMIT) * 1000) / 10),
    retention_days: RETENTION_DAYS,
    actions: await perAction(env),
    scans: await scanBudget(env),
  };
}

export async function rows(env, limit = 200) {
  const r = await env.DB.prepare(
    `SELECT id, ts, kind, path, text, tools, rows_read, ms, heavy
       FROM assistant_console ORDER BY id DESC LIMIT ?`
  ).bind(Math.max(1, Math.min(500, Number(limit) || 200))).all();
  return (r && r.results) || [];
}

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// The page. One load, one read of the log; no polling, no interval, nothing that costs a read while it sits
// open. The refresh button is the only thing that asks again.
export function page(t) {
  const left = t.left.toLocaleString('en-US');
  const used = t.rows_read.toLocaleString('en-US');
  const bar = t.pct;
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>كونسول المساعد</title>
<style>
 body{font:15px/1.6 system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;margin:0;background:#f6f7f9;color:#14181f}
 .wrap{max-width:900px;margin:0 auto;padding:16px}
 h1{font-size:18px;margin:8px 0 12px}
 .hdr{background:#fff;border-radius:14px;padding:14px;box-shadow:0 1px 2px rgba(0,0,0,.06)}
 .big{font-size:26px;font-weight:700}
 .bar{height:10px;background:#e7eaef;border-radius:6px;overflow:hidden;margin:10px 0 6px}
 .bar i{display:block;height:100%;background:#1f6feb;width:${bar}%}
 .sub{color:#667085;font-size:13px}
 .tbl{overflow-x:auto;border-radius:14px;margin-top:14px;-webkit-overflow-scrolling:touch}
 table{width:100%;border-collapse:collapse;background:#fff;table-layout:fixed}
 th:nth-child(1),td:nth-child(1){width:52px}
 th:nth-child(2),td:nth-child(2){width:104px}
 td{word-break:break-word;overflow-wrap:anywhere}
 td .k{word-break:break-all;overflow-wrap:anywhere}
 th,td{padding:7px 8px;text-align:right;font-size:12.5px;border-bottom:1px solid #eef0f3;vertical-align:top}
 th{background:#f0f2f5;font-weight:600;font-size:11.5px;color:#475467;white-space:nowrap}
 tr.heavy td{background:#fff4f2}
 .n{font-variant-numeric:tabular-nums;white-space:nowrap}
 .k{font-size:11px;color:#667085}
 button{font:inherit;padding:8px 14px;border-radius:10px;border:1px solid #d0d5dd;background:#fff;cursor:pointer}
</style></head><body><div class="wrap">
<h1>كونسول المساعد</h1>
<div class="hdr">
  <div class="sub">صفوف قرأها المساعد واللايف النهاردة (${esc(t.day)})</div>
  <div class="big">${used} <span class="sub">من 5,000,000</span></div>
  <div class="bar"><i></i></div>
  <div class="sub">فاضل ${left} صف · ${t.pct}% مستهلك · ${t.requests} طلب · أتقل طلب ${t.worst_request.toLocaleString('en-US')} صف · ${t.heavy} طلب عدّى 20 ألف</div>
  <div class="sub" style="margin-top:8px">الرقم ده بيعد طلبات المساعد واللايف بس. إجمالي D1 اليوم بيزيد عليه: صفحات الرف، ورقة المحل، الصوت التوليدي، وسكربتات النشر والصيانة — دول ليهم حدودهم لوحدهم ومش محسوبين هنا.</div>
</div>
<div class="hdr" style="margin-top:12px">
  <b>اللي بياخده كل نوع حركة النهاردة</b>
  <div class="sub">متوسط القراءات لكل حركة، وأقصى حركة، وكام حركة مسحت الكتالوج كله (لازم تكون صفر)</div>
  <table style="margin-top:8px"><thead><tr><th>الحركة</th><th>عدد</th><th>متوسط صفوف</th><th>أقصى</th><th>مسح كامل</th></tr></thead><tbody>
  ${(t.actions || []).map((a) => `<tr class="${a.heavy ? 'heavy' : ''}"><td>${esc(a.label)}</td><td class="n">${a.n}</td><td class="n">${a.avg.toLocaleString('en-US')}</td><td class="n">${a.worst.toLocaleString('en-US')}</td><td class="n">${a.heavy || 0}</td></tr>`).join('')
    || '<tr><td colspan="5" class="sub">لسه مفيش حركات مسجلة النهاردة</td></tr>'}
  </tbody></table>
  <div class="sub" style="margin-top:8px">ميزانية المسح الكامل: ${t.scans && t.scans.used != null ? t.scans.used + ' من ' + t.scans.cap : 'لسه ماتسجلتش'} — كل مسحة كاملة بتقرأ حوالي 18,000 صف، والسقف اليومي ${t.scans ? t.scans.cap : 60} مسحة.</div>
</div>
<div style="margin-top:12px;display:flex;gap:8px;align-items:center">
  <button onclick="load()">تحديث</button>
  <span class="sub">البيانات بتتمسح بعد ${t.retention_days} أيام. مفيش صوت ولا كلام متسجل: الجملة بتتحفظ لكلامك المكتوب بس، والصوت بيتحفظ منه اسم الأداة وعدد نتايجها.</span>
</div>
<div class="tbl"><table><thead><tr><th>الوقت</th><th>الطلب</th><th>الجملة / الأداة</th></tr></thead>
<tbody id="rows"><tr><td colspan="3" class="sub">بيحمّل…</td></tr></tbody></table></div>
</div>
<script>
async function load(){
  const tb=document.getElementById('rows');
  const r=await fetch('/console/rows?limit=200',{headers:{'x-token':localStorage.getItem('token')||''}});
  if(!r.ok){tb.innerHTML='<tr><td colspan="3" class="sub">مش مسموح</td></tr>';return}
  const j=await r.json();
  tb.innerHTML=(j.rows||[]).map(x=>'<tr class="'+(x.heavy?'heavy':'')+'"><td class="n">'+x.ts.slice(11,19)+'</td><td>'+x.kind+'<div class="k">'+x.path+'</div><div class="k">'+x.rows_read.toLocaleString('en-US')+' صف · '+x.ms.toLocaleString('en-US')+' مللي</div></td><td>'+(x.text?x.text.replace(/[<>&]/g,'')+'<div class="k">'+x.tools+'</div>':x.tools||'—')+'</td></tr>').join('')||'<tr><td colspan="3" class="sub">مفيش حاجة لسه</td></tr>';
}
load();
</script></body></html>`;
}
