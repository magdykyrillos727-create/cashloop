// Staff: the catalogue write path and the merchant sheet.
//
// Every route here needs a staff token: `Authorization: Bearer <token>`. The token itself is
// never stored, only its sha256, so a copy of the database does not hand anyone a login.
// A merchant token is pinned to one merchant_id; an admin token has merchant_id NULL and may
// act on any merchant.
//
// The sheet is the merchant's own file format, unchanged from the app he uses today:
//
//     sku,barcode,name_ar,price,in_stock
//
// price is in pounds, as he writes it; the database keeps piasters, so 223 becomes 22300.
// Nothing here writes money, orders or wallet entries. It only touches products.

// The sheet's columns. image_url is last and optional in both directions: a sheet without the column, or
// with it blank on a row, says nothing about that row's photo, so the photo already on the product stays.
// Only a value in the cell changes it - a photo must never be lost because a merchant re-uploaded a sheet.
const SHEET_COLUMNS = ['sku', 'barcode', 'name_ar', 'price', 'in_stock', 'image_url'];

// What the sheet screen needs for one product, and what a change is compared against.
const SCREEN_COLUMNS =
  'id, merchant_id, sku, barcode, name_ar, name_en, category, subcategory, unit, price_cents, price_on_request, in_stock, rx, image_url, updated_at, cashback_kind, cashback_value';

// Cashback on a product is the shop's own decision, so the shop's own screen sets it: a rate in basis
// points ("percent", 300 = 3%) or a fixed amount in piasters per unit ("amount"), and nothing at all to
// follow the shop's rate. Anything else is refused rather than written.
function readCashback(body) {
  if (body.cashback_kind === undefined && body.cashback_value === undefined && body.cashback === undefined) return null;
  const kind = String((body.cashback_kind !== undefined ? body.cashback_kind : (body.cashback && body.cashback.kind)) || '').trim();
  const raw = body.cashback_value !== undefined ? body.cashback_value : (body.cashback ? body.cashback.value : null);
  // No kind and no value is "follow the shop" (the screen clears it that way). A value with no kind is a
  // malformed request, not a clear: it used to wipe the product's own setting without saying so.
  if (!kind) {
    const v = typeof raw === 'string' ? raw.trim() : raw;
    if (v !== null && v !== undefined && v !== '') return { error: 'نوع الكاش باك مطلوب مع القيمة' };
    return { cashback_kind: null, cashback_value: null };
  }
  if (kind !== 'percent' && kind !== 'amount') return { error: 'نوع الكاش باك لازم نسبة أو مبلغ' };
  const v = asInt(raw);
  if (v === null || v < 0) return { error: 'قيمة الكاش باك مش رقم' };
  if (kind === 'percent' && v > 10000) return { error: 'النسبة أكبر من 100%' };
  return { cashback_kind: kind, cashback_value: v };
}

// An empty box is not a zero. Number(' ') and Number('') are both 0, and Number(true) is 1, so a blank
// price or a blank cashback used to be written as a real 0 - a product given away, or a rate wiped.
const asInt = (v) => {
  if (typeof v === 'boolean' || Array.isArray(v)) return null;
  const s = typeof v === 'string' ? v.trim() : v;
  if (s === null || s === undefined || s === '') return null;
  const n = Math.round(Number(s));
  return Number.isFinite(n) ? n : null;
};

// The price arrives as piasters, or as pounds the way the sheet writes them. Anything that is not a
// number is refused here instead of becoming 0 further down.
function priceCentsFrom(body) {
  if (body.price_cents !== undefined) {
    const c = asInt(body.price_cents);
    if (c === null) return { error: 'السعر مش رقم' };
    return { cents: c };
  }
  const p = body.price;
  const s = typeof p === 'string' ? p.trim() : p;
  if (s === null || s === undefined || s === '' || typeof s === 'boolean' || Array.isArray(s)) return { error: 'السعر مش رقم' };
  const n = Number(s);
  if (!Number.isFinite(n)) return { error: 'السعر مش رقم' };
  return { cents: Math.round(n * 100) };
}

// A sheet may declare itself complete for one store. Only a complete sheet may retire
// anything: a small hand-made file must never wipe a shelf. The marker is a line in the file
// itself, not something inferred from the row count.
const COMPLETE_MARKER = '#cashloop-sheet: complete';

import { activatePass, passLeft, passesFor } from './passes.js';
// The order board moves an order with the same functions the app already uses, so a delivery credits
// cashback exactly once and a cancel refunds exactly once. Nothing here re-implements either.
import { deliverGuard, markDelivered, cancelOrderByStaff, publicId } from './orders.js';

export function splitSheet(csvText) {
  let complete = false;
  const kept = [];
  for (const line of String(csvText || '').split(/\r?\n/)) {
    if (line.trim().toLowerCase() === COMPLETE_MARKER) { complete = true; continue; }
    kept.push(line);
  }
  return { complete, csv: kept.join('\n') };
}

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

async function sha256hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// A shop or admin code is a password that never changes unless someone changes it, so it has an age too.
// Seven days, and the admin code can issue a fresh one without me: an expiry with no way to rotate would
// just lock him out of his own panel.
// A product photo: the ceiling for one picture, and the budget for all of them together. The free database
// has 500 MB for everything, so this is one number for the whole account - a single shop allowed to fill it
// would take the catalogue down with it.
const IMAGE_MAX_BYTES = 400 * 1024;
const IMAGE_BUDGET_BYTES = 300 * 1024 * 1024;
const STAFF_TOKEN_DAYS = 7;

export async function staffWho(req, env) {
  const h = req.headers.get('authorization') || '';
  const token = (h.replace(/^Bearer\s+/i, '').trim() || req.headers.get('x-staff-token') || '').trim();
  if (!token) return null;
  const row = await env.DB.prepare(
    'SELECT token_hash, merchant_id, role, label, created_at FROM staff_tokens WHERE token_hash = ? AND revoked_at IS NULL'
  ).bind(await sha256hex(token)).first();
  if (!row) return null;
  if (row.created_at) {
    const issued = Date.parse(String(row.created_at).replace(' ', 'T') + (String(row.created_at).includes('T') ? '' : 'Z'));
    if (Number.isFinite(issued) && Date.now() - issued > STAFF_TOKEN_DAYS * 86400000) return { expired: true };
  }
  return row;
}

// A merchant token may only touch its own catalogue. An admin token may name any merchant.
function merchantFor(who, url, body) {
  const asked = Number(url.searchParams.get('merchant') || (body && body.merchant) || 0) || null;
  if (who.role === 'admin') return asked;
  if (asked && asked !== who.merchant_id) return null;
  return who.merchant_id;
}

// ---- CSV in and out -------------------------------------------------------------------

function csvCell(v) {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

export function sheetCsv(rows) {
  const head = SHEET_COLUMNS.join(',');
  const body = rows.map((p) =>
    // A price-on-request row has no price to print: the sheet shows it blank rather than 0, so nobody
    // writes a zero back over it.
    [p.sku, p.barcode, p.name_ar, p.price_on_request ? '' : (p.price_cents / 100).toFixed(p.price_cents % 100 ? 2 : 0), p.in_stock, p.image_url || '']
      .map(csvCell)
      .join(',')
  );
  return [COMPLETE_MARKER, head, ...body].join('\n') + '\n';
}

// Tolerant CSV parse: quoted cells, doubled quotes, CRLF, a header line that may be in any order.
export function parseSheet(text) {
  const rows = [];
  let cell = '';
  let line = [];
  let quoted = false;
  const push = () => {
    line.push(cell);
    cell = '';
  };
  const endLine = () => {
    if (line.length) rows.push(line);
    line = [];
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') push();
    else if (c === '\n') {
      push();
      endLine();
    } else if (c === '\r') {
      // handled by the \n that follows
    } else cell += c;
  }
  if (cell.length || line.length) {
    push();
    endLine();
  }

  if (!rows.length) return { header: SHEET_COLUMNS, rows: [] };
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const idx = {};
  for (const col of SHEET_COLUMNS) idx[col] = header.indexOf(col);
  if (idx.sku < 0) throw new Error('الملف مش فيه عمود sku');
  const out = [];
  for (let r = 1; r < rows.length; r++) {
    const cells = rows[r];
    if (!cells.length || cells.every((c) => !String(c).trim())) continue;
    const get = (col) => (idx[col] >= 0 ? (cells[idx[col]] ?? '').trim() : '');
    const priceText = get('price').replace(/[^\d.\-]/g, '');
    out.push({
      line_no: r + 1,
      sku: get('sku'),
      barcode: get('barcode'),
      name_ar: get('name_ar'),
      price_cents: priceText === '' ? null : Math.round(Number(priceText) * 100),
      in_stock: get('in_stock') === '' ? 1 : Number(get('in_stock')) ? 1 : 0,
      image_url: get('image_url'),
    });
  }
  return { header, rows: out };
}

// ---- the diff ---------------------------------------------------------------------------

// What this sheet would do, without writing anything. Rows come back as a report the merchant
// can read before he commits: added, changed (with old and new value), unchanged, failed.
export async function diffSheet(env, merchantId, rows, complete = false) {
  const report = { added: [], changed: [], unchanged: 0, failed: [], retired: [] };
  const bySku = new Map();
  const skus = rows.map((r) => r.sku).filter(Boolean);
  for (let i = 0; i < skus.length; i += 90) {
    const slice = skus.slice(i, i + 90);
    const q = await env.DB.prepare(
      `SELECT id, sku, barcode, name_ar, price_cents, in_stock, image_url FROM products
        WHERE merchant_id = ? AND sku IN (${slice.map(() => '?').join(',')})`
    ).bind(merchantId, ...slice).all();
    for (const p of q.results || []) bySku.set(p.sku, p);
  }

  const seen = new Set();
  for (const r of rows) {
    if (!r.sku) {
      report.failed.push({ line_no: r.line_no, sku: '', error: 'مفيش sku' });
      continue;
    }
    if (seen.has(r.sku)) {
      report.failed.push({ line_no: r.line_no, sku: r.sku, error: 'sku مكرر في الملف' });
      continue;
    }
    seen.add(r.sku);
    // A blank price on a row that already exists is not a zero: it means the merchant still has no
    // price for it, so the row is left exactly as it is.
    if (r.price_cents === null) {
      if (bySku.has(r.sku)) { report.unchanged++; continue; }
      report.failed.push({ line_no: r.line_no, sku: r.sku, error: 'السعر مطلوب' });
      continue;
    }
    if (!Number.isFinite(r.price_cents) || r.price_cents < 0) {
      report.failed.push({ line_no: r.line_no, sku: r.sku, error: 'السعر مش رقم' });
      continue;
    }
    const cur = bySku.get(r.sku);
    if (!cur) {
      report.added.push({ line_no: r.line_no, sku: r.sku, barcode: r.barcode, name_ar: r.name_ar, price_cents: r.price_cents, in_stock: r.in_stock, image_url: r.image_url || '' });
      continue;
    }
    const fields = [];
    if (cur.price_cents !== r.price_cents) fields.push(['price_cents', cur.price_cents, r.price_cents]);
    if (cur.in_stock !== r.in_stock) fields.push(['in_stock', cur.in_stock, r.in_stock]);
    if (r.name_ar && cur.name_ar !== r.name_ar) fields.push(['name_ar', cur.name_ar, r.name_ar]);
    if (r.barcode && (cur.barcode || '') !== r.barcode) fields.push(['barcode', cur.barcode || '', r.barcode]);
    // A blank image cell is not "delete the photo": the row says nothing about the photo, so it stays.
    if (r.image_url && (cur.image_url || '') !== r.image_url) fields.push(['image_url', cur.image_url || '', r.image_url]);
    if (fields.length) report.changed.push({ line_no: r.line_no, sku: r.sku, id: cur.id, fields });
    else report.unchanged++;
  }
  return report;
}

function summarise(report) {
  return {
    rows_in: report.added.length + report.changed.length + report.unchanged + report.failed.length,
    added: report.added.length,
    changed: report.changed.length,
    unchanged: report.unchanged,
    failed: report.failed.length,
    retired: report.retired ? report.retired.length : 0,
    complete: !!report.complete,
  };
}

// ---- apply ------------------------------------------------------------------------------

// Writes the diff in one batch per call. `run_id` lets a large sheet arrive in chunks: the
// first call without a run_id opens the run, every later chunk posts the same run_id, and the
// run is finished when chunks_done reaches chunks_expected.
export async function applySheet(env, who, merchantId, rows, runId, chunk, chunks, complete = false) {
  const report = await diffSheet(env, merchantId, rows, complete);
  const counts = summarise(report);

  let run = runId
    ? await env.DB.prepare('SELECT * FROM import_runs WHERE id = ?').bind(runId).first()
    : null;
  if (runId && !run) return { error: 'run مش موجود', code: 404 };
  if (run && run.merchant_id !== merchantId) return { error: 'run لمحل تاني', code: 403 };

  const stmts = [];
  for (const a of report.added) {
    stmts.push(
      env.DB.prepare(
        `INSERT INTO products (merchant_id, sku, barcode, name_ar, price_cents, in_stock, image_url, updated_at)
         VALUES (?,?,?,?,?,?,?,datetime('now'))`
      ).bind(merchantId, a.sku, a.barcode || null, a.name_ar || a.sku, a.price_cents, a.in_stock, a.image_url || null)
    );
  }
  for (const c of report.changed) {
    const sets = [];
    const vals = [];
    for (const [field, , next] of c.fields) {
      sets.push(`${field} = ?`);
      vals.push(next);
    }
    stmts.push(
      env.DB.prepare(`UPDATE products SET ${sets.join(', ')}, updated_at = datetime('now') WHERE id = ?`).bind(...vals, c.id)
    );
  }


  if (!run) {
    const opened = await env.DB.prepare(
      `INSERT INTO import_runs (merchant_id, kind, rows_in, added, changed, unchanged, failed, chunks_expected, created_by)
       VALUES (?,?,?,?,?,?,?,?,?)`
    )
      .bind(merchantId, 'apply', counts.rows_in, counts.added, counts.changed, counts.unchanged, counts.failed, chunks || 1, who.label || who.role)
      .run();
    runId = opened.meta.last_row_id;
  } else {
    await env.DB.prepare(
      `UPDATE import_runs SET rows_in = rows_in + ?, added = added + ?, changed = changed + ?,
         unchanged = unchanged + ?, failed = failed + ? WHERE id = ?`
    )
      .bind(counts.rows_in, counts.added, counts.changed, counts.unchanged, counts.failed, runId)
      .run();
  }

  if (stmts.length) await env.DB.batch(stmts);

  // Every chunk records the SKUs it carried, not only a chunk that calls itself complete. The retirement
  // below reads the union of the whole run, so it has to be there whichever chunk declared the sheet
  // complete - and the batch is 50 rows of two values, because D1 allows 100 bound values per statement
  // and 100 rows of (?,?) is 200. At 100 it threw after the products of the chunk were already written.
  const skus = [...new Set(rows.map((r) => r.sku).filter(Boolean))];
  for (let i = 0; i < skus.length; i += 50) {
    const slice = skus.slice(i, i + 50);
    await env.DB.prepare(
      `INSERT OR IGNORE INTO import_skus (run_id, sku) VALUES ${slice.map(() => '(?,?)').join(',')}`
    ).bind(...slice.flatMap((sku) => [runId, sku])).run();
  }

  // the report: only what changed or failed, with the old and the new value
  const lines = [];
  for (const c of report.changed) {
    for (const [field, before, after] of c.fields) {
      lines.push(
        env.DB.prepare(
          'INSERT INTO import_rows (run_id, line_no, sku, action, field, old_value, new_value) VALUES (?,?,?,?,?,?,?)'
        ).bind(runId, c.line_no, c.sku, 'changed', field, String(before), String(after))
      );
    }
  }
  for (const f of report.failed) {
    lines.push(
      env.DB.prepare('INSERT INTO import_rows (run_id, line_no, sku, action, error) VALUES (?,?,?,?,?)').bind(
        runId,
        f.line_no,
        f.sku,
        'failed',
        f.error
      )
    );
  }
  if (lines.length) await env.DB.batch(lines);

  const done = await env.DB.prepare(
    `UPDATE import_runs SET chunks_done = chunks_done + 1,
       finished_at = CASE WHEN chunks_done + 1 >= chunks_expected THEN datetime('now') ELSE finished_at END
     WHERE id = ? RETURNING chunks_done, chunks_expected, finished_at`
  ).bind(runId).first();

  // A complete sheet is authoritative: anything the store sells that the sheet does not name stops being
  // sold. Only on the last chunk of the run - a chunk of a sheet is not the sheet, and retiring on every
  // chunk emptied a shelf of every product that happened to arrive in a later one. Nothing is deleted;
  // order rows point at these ids and the archive has to survive so a list can be reviewed later.
  let retired = 0;
  if (complete && done && done.chunks_done === done.chunks_expected) {
    const gone = await env.DB.prepare(
      `SELECT p.id FROM products p
        WHERE p.merchant_id = ? AND p.in_stock = 1
          AND NOT EXISTS (SELECT 1 FROM import_skus s WHERE s.run_id = ? AND s.sku = p.sku)`
    ).bind(merchantId, runId).all();
    const ids = (gone.results || []).map((r) => r.id);
    retired = ids.length;
    for (let i = 0; i < ids.length; i += 100) {
      const slice = ids.slice(i, i + 100);
      await env.DB.prepare(
        `UPDATE products SET in_stock = 0, updated_at = datetime('now') WHERE id IN (${slice.map(() => '?').join(',')})`
      ).bind(...slice).run();
    }
  }

  return {
    run_id: runId,
    ...counts,
    chunk: chunk || 1,
    chunks_done: done ? done.chunks_done : null,
    chunks_expected: done ? done.chunks_expected : null,
    finished: !!(done && done.finished_at),
    sample_added: report.added.slice(0, 5),
    sample_changed: report.changed.slice(0, 5),
    failed_lines: report.failed.slice(0, 20),
    retired,
  };
}

// ---- the shelf catches up -----------------------------------------------------------------

// The customer shelves are static files, built from D1. A price a shop saves here is in the database at
// once, but the shelf a customer sees keeps the old number until the site is built again. Rather than
// teach every shelf to read live rows, the save asks for a rebuild: one run of the publish workflow
// builds the catalogue from D1 and deploys it. A shop typing five prices is one deploy, not five, so
// asks inside the same minute are dropped - the next run is already going to include them.
const PUBLISH_GAP_SECONDS = 60;

async function pingPublish(env, reason) {
  const token = env.GITHUB_DISPATCH_TOKEN;
  if (!token) return { skipped: 'no token' };
  try {
    const row = await env.DB.prepare("SELECT value FROM settings WHERE key = 'publish_last_at'").first();
    const last = row ? Number(row.value) || 0 : 0;
    const now = Math.floor(Date.now() / 1000);
    if (now - last < PUBLISH_GAP_SECONDS) return { skipped: 'too soon', waited: now - last };
    await env.DB.prepare(
      "INSERT INTO settings (key, value) VALUES ('publish_last_at', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    ).bind(String(now)).run();
    const r = await fetch('https://api.github.com/repos/magdykyrillos727-create/cashloop/dispatches', {
      method: 'POST',
      headers: {
        authorization: 'Bearer ' + token,
        accept: 'application/vnd.github+json',
        'content-type': 'application/json',
        'user-agent': 'cashloop-worker',
      },
      body: JSON.stringify({ event_type: 'catalogue-changed', client_payload: { reason, at: new Date(now * 1000).toISOString() } }),
    });
    return { status: r.status };
  } catch (e) {
    // a rebuild that cannot be asked for must never fail the save: the price is already in the database
    return { error: String((e && e.message) || e).slice(0, 120) };
  }
}

// ---- routes -----------------------------------------------------------------------------

export async function staffRoute(req, env, url, path) {
  const who = await staffWho(req, env);
  if (!who) return json({ error: 'غير مصرح' }, 401);
  if (who.expired) return json({ error: 'الكود ده انتهى، محتاج كود جديد من الإدارة', code: 'expired' }, 401);
  // the admin board reads the same lists, but only an admin token may
  if (path.startsWith('/admin/')) {
    if (who.role !== 'admin') return json({ error: 'غير مصرح' }, 401);
    path = '/staff/' + path.slice('/admin/'.length);
  }
  // A shop code may name its own shop and nothing else. merchantFor answers null for two very different
  // callers - an admin with no shop picked, and a shop asking for someone else's - and the list routes
  // read null as "no filter", which handed any shop code every other shop's products, orders and import
  // runs. Refusing the second caller here closes it for every route at once.
  const askedShop = Number(url.searchParams.get('merchant') || 0) || null;
  if (who.role !== 'admin' && askedShop && askedShop !== who.merchant_id) {
    return json({ error: 'مش من حقك' }, 403);
  }

  // A new shop or admin code, issued by the admin and shown once. Without this an expiring code would
  // leave a shop with no way back into its own panel.
  if (path === '/staff/token' && req.method === 'POST') {
    if (who.role !== 'admin') return json({ error: 'غير مصرح' }, 403);
    const body = (await req.json().catch(() => null)) || {};
    const role = body.role === 'admin' ? 'admin' : 'merchant';
    const merchantId = role === 'admin' ? null : Number(body.merchant_id) || null;
    if (role === 'merchant' && !merchantId) return json({ error: 'محتاج merchant_id' }, 400);
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    const code = 'cl-' + [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
    await env.DB.prepare('INSERT INTO staff_tokens (token_hash, merchant_id, role, label) VALUES (?,?,?,?)')
      .bind(await sha256hex(code), merchantId, role, String(body.label || '').slice(0, 60) || role)
      .run();
    return json({ ok: true, code, role, merchant_id: merchantId, days: STAFF_TOKEN_DAYS }, 201);
  }

  if (path === '/staff/sheet' && req.method === 'GET') {
    const merchantId = merchantFor(who, url, null);
    if (!merchantId) return json({ error: 'محتاج merchant' }, 400);
    const q = await env.DB.prepare(
      'SELECT sku, barcode, name_ar, price_cents, price_on_request, in_stock FROM products WHERE merchant_id = ? ORDER BY sku'
    ).bind(merchantId).all();
    const rows = q.results || [];
    const csv = sheetCsv(rows);
    return new Response(csv, {
      status: 200,
      headers: {
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition': `attachment; filename="sheet-${merchantId}.csv"`,
        'cache-control': 'no-store',
      },
    });
  }

  if (path === '/staff/sheet/dry' && req.method === 'POST') {
    const body = await req.json().catch(() => null);
    if (!body || !body.csv) return json({ error: 'csv مطلوب' }, 400);
    const merchantId = merchantFor(who, url, body);
    if (!merchantId) return json({ error: 'محتاج merchant' }, 400);
    const sheet = splitSheet(body.csv);
    const parsed = parseSheet(sheet.csv);
    const report = await diffSheet(env, merchantId, parsed.rows, sheet.complete);
    return json({ dry: true, ...summarise(report), complete_sheet: sheet.complete,
      sample_added: report.added.slice(0, 10), sample_changed: report.changed.slice(0, 10),
      failed_lines: report.failed.slice(0, 50),
      // retirements are computed on apply, in one statement over the sheet's own skus; a dry
      // run does not read the shelf to predict them.
      retired_note: sheet.complete ? 'التراجع بيتحسب وقت التطبيق' : null });
  }

  if (path === '/staff/sheet/apply' && req.method === 'POST') {
    const body = await req.json().catch(() => null);
    if (!body || !body.csv) return json({ error: 'csv مطلوب' }, 400);
    const merchantId = merchantFor(who, url, body);
    if (!merchantId) return json({ error: 'محتاج merchant' }, 400);
    const sheet = splitSheet(body.csv);
    const parsed = parseSheet(sheet.csv);
    const out = await applySheet(env, who, merchantId, parsed.rows, body.run_id || null, body.chunk || 1, body.chunks || 1, sheet.complete);
    return json(out, out.error ? out.code || 400 : 200);
  }

  // The delivery pass is activated by the admin, and only by the admin: the money arrives by transfer
  // outside the app, and this is the record that it arrived. No payment flow is invented here.
  if (path === '/staff/pass' && req.method === 'POST') {
    if (who.role !== 'admin') return json({ error: 'غير مصرح' }, 401);
    const b = await req.json().catch(() => null);
    if (!b) return json({ error: 'بيانات مطلوبة' }, 400);
    const phone = String(b.phone || '').replace(/[^0-9]/g, '');
    let userId = b.user_id ? String(b.user_id) : null;
    if (!userId && phone) {
      const u = await env.DB.prepare('SELECT id FROM users WHERE phone=?').bind(phone).first();
      if (!u) return json({ error: 'مفيش مستخدم بالرقم ده' }, 404);
      userId = u.id;
    }
    if (!userId) return json({ error: 'محتاج user_id أو phone' }, 400);
    const out = await activatePass(env, {
      userId, deliveries: b.deliveries, priceCents: b.price_cents,
      paidVia: b.paid_via || 'transfer', activatedBy: who.label || 'admin', note: b.note || null,
    });
    return json(out);
  }
  if (path === '/staff/pass' && req.method === 'GET') {
    if (who.role !== 'admin') return json({ error: 'غير مصرح' }, 401);
    const phone = String(url.searchParams.get('phone') || '').replace(/[^0-9]/g, '');
    let userId = url.searchParams.get('user_id') || null;
    if (!userId && phone) {
      const u = await env.DB.prepare('SELECT id FROM users WHERE phone=?').bind(phone).first();
      if (!u) return json({ error: 'مفيش مستخدم بالرقم ده' }, 404);
      userId = u.id;
    }
    if (!userId) return json({ error: 'محتاج user_id أو phone' }, 400);
    return json({ user_id: userId, deliveries_left: await passLeft(env, userId), passes: await passesFor(env, userId) });
  }
  if (path === '/staff/products' && req.method === 'GET') {
    const merchantId = merchantFor(who, url, null);
    const limit = Math.min(Number(url.searchParams.get('limit') || 50), 200);
    const offset = Number(url.searchParams.get('offset') || 0);
    const q = merchantId
      ? await env.DB.prepare('SELECT id, sku, name_ar, price_cents, in_stock FROM products WHERE merchant_id = ? ORDER BY id LIMIT ? OFFSET ?').bind(merchantId, limit, offset).all()
      : await env.DB.prepare('SELECT id, merchant_id, sku, name_ar, price_cents, in_stock FROM products ORDER BY id LIMIT ? OFFSET ?').bind(limit, offset).all();
    return json({ products: q.results || [], limit, offset });
  }

  // ---- the order board ------------------------------------------------------------------
  // The list a shop works from, and the admin's list across every shop. A shop code only ever sees
  // orders that carry its own lines. Nothing here writes money: delivering calls the same
  // markDelivered the customer route uses, and cancelling is the admin's alone.
  if (path === '/staff/orders' && req.method === 'GET') {
    const merchantId = merchantFor(who, url, null);
    const limit = Math.min(Number(url.searchParams.get('limit') || 50), 200);
    const status = String(url.searchParams.get('status') || '').trim();
    const shop = Number(url.searchParams.get('shop') || 0) || null;
    // An admin with no shop picked reads every shop; a shop code is pinned to its own.
    const scope = who.role === 'admin' ? shop : merchantId;
    const where = [];
    const vals = [];
    if (scope) {
      where.push('(o.merchant_id = ? OR EXISTS (SELECT 1 FROM order_items i WHERE i.order_id = o.id AND i.merchant_id = ?))');
      vals.push(scope, scope);
    }
    if (status && status !== 'all') {
      where.push('o.status = ?');
      vals.push(status);
    }
    const sql = `SELECT o.id, o.public_id, o.status, o.total_cents, o.cashback_cents, o.placed_at, o.merchant_id,
                        (SELECT COUNT(*) FROM order_items i WHERE i.order_id = o.id) AS items_count,
                        (SELECT COALESCE(SUM(i.qty),0) FROM order_items i WHERE i.order_id = o.id) AS units,
                        (SELECT COALESCE(u.name,'') FROM users u WHERE u.id = o.user_id) AS customer_name,
                        (SELECT COALESCE(u.phone,'') FROM users u WHERE u.id = o.user_id) AS customer_phone,
                        (SELECT m.name FROM merchants m WHERE m.id = o.merchant_id) AS merchant_name
                   FROM orders o ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
                  ORDER BY o.id DESC LIMIT ?`;
    const q = await env.DB.prepare(sql).bind(...vals, limit).all();
    // The admin's list spans every shop, so it also carries the shop names for the quick filter.
    const shops = who.role === 'admin'
      ? (await env.DB.prepare('SELECT id, name FROM merchants ORDER BY name').all()).results || []
      : [];
    return json({ orders: q.results || [], role: who.role, shops, status: status || 'all', shop: scope || 0 });
  }

  // One order, with everything the board shows: the lines, the customer, the address, the money
  // split and the trail of what changed.
  const odetail = path.match(/^\/staff\/orders\/(\d+)$/);
  if (odetail && req.method === 'GET') {
    const gate = await deliverGuard(env, Number(odetail[1]), who);
    if (gate.error) return json({ error: gate.error }, gate.code || 403);
    const order = await env.DB.prepare(
      `SELECT o.*, (SELECT m.name FROM merchants m WHERE m.id = o.merchant_id) AS merchant_name,
              (SELECT COALESCE(u.name,'') FROM users u WHERE u.id = o.user_id) AS customer_name,
              (SELECT COALESCE(u.phone,'') FROM users u WHERE u.id = o.user_id) AS customer_phone
         FROM orders o WHERE o.id = ?`
    ).bind(Number(odetail[1])).first();
    const items = await env.DB.prepare(
      `SELECT i.id, i.product_id, i.merchant_id, i.name_snapshot, i.unit_price_cents, i.qty, i.line_total_cents,
              (SELECT m.name FROM merchants m WHERE m.id = i.merchant_id) AS merchant_name
         FROM order_items i WHERE i.order_id = ? ORDER BY i.id`
    ).bind(order.id).all();
    const events = await env.DB.prepare(
      'SELECT from_status, to_status, actor, note, created_at FROM order_events WHERE order_id = ? ORDER BY id'
    ).bind(order.id).all();
    return json({ order, items: items.results || [], events: events.results || [], role: who.role });
  }

  // تأكيد: the shop says it has the order. Only a placed order moves, and only once.
  const oconfirm = path.match(/^\/staff\/orders\/(\d+)\/confirm$/);
  if (oconfirm && req.method === 'POST') {
    const id = Number(oconfirm[1]);
    const gate = await deliverGuard(env, id, who);
    if (gate.error) return json({ error: gate.error }, gate.code || 403);
    // The status is the condition, not something read a moment earlier: two taps cannot both win, and a
    // cancel or a delivery that lands between the read and the write cannot be overwritten back to
    // confirmed. No row changed means someone else moved the order first, and that is a 409.
    const upd = await env.DB.prepare(
      "UPDATE orders SET status='confirmed', updated_at=datetime('now') WHERE id=? AND status='placed'"
    ).bind(id).run();
    if (!upd.meta || !upd.meta.changes) {
      const now = await env.DB.prepare('SELECT status FROM orders WHERE id = ?').bind(id).first();
      if (!now) return json({ error: 'الطلب مش موجود' }, 404);
      return json({ error: 'الطلب مش جديد، اتغيّر قبل كده', status: now.status }, 409);
    }
    await env.DB.prepare('INSERT INTO order_events (order_id,from_status,to_status,actor,note) VALUES (?,?,?,?,?)')
      .bind(id, 'placed', 'confirmed', who.label || who.role, 'المحل أكد الطلب').run();
    return json({ ok: true, status: 'confirmed' });
  }

  // تم التسليم: the only place cashback is created, through the same function the app already uses.
  const odeliver = path.match(/^\/staff\/orders\/(\d+)\/deliver$/);
  if (odeliver && req.method === 'POST') {
    const id = Number(odeliver[1]);
    const gate = await deliverGuard(env, id, who);
    if (gate.error) return json({ error: gate.error }, gate.code || 403);
    const r = await markDelivered(env, { orderId: id, actor: who.label || who.role });
    return r.error ? json({ error: r.error, status: r.status, credited: r.credited }, r.code || 400) : json(r);
  }

  // إلغاء: admin only. A shop code can move an order forward, never send money back.
  const ocancel = path.match(/^\/staff\/orders\/(\d+)\/cancel$/);
  if (ocancel && req.method === 'POST') {
    if (who.role !== 'admin') return json({ error: 'الإلغاء للإدارة بس' }, 403);
    const r = await cancelOrderByStaff(env, { orderId: Number(ocancel[1]), actor: who.label || 'admin' });
    return r.error ? json({ error: r.error }, r.code || 400) : json(r);
  }

  // ---- the sheet screen: read one shop's shelf ------------------------------------------

  // A counter sale. The cashier rings up what the customer is holding, takes the cash, and the customer
  // walks out with it. It is a real order - the same orders and order_items rows, the same invoice - but it
  // belongs to no account, carries no delivery and no cashback, and it is delivered the moment it is paid.
  // Every price comes from the shelf, never from the phone at the counter.
  if (path === '/staff/sale' && req.method === 'POST') {
    const merchantId = who.role === 'admin' ? Number(url.searchParams.get('merchant') || 0) || null : who.merchant_id;
    if (!merchantId) return json({ error: 'اختار المحل الأول' }, 400);
    const body = (await req.json().catch(() => null)) || {};
    const items = Array.isArray(body.items) ? body.items : [];
    const ids = [...new Set(items.map((i) => Number(i.product_id) || 0).filter(Boolean))];
    if (!ids.length) return json({ error: 'مفيش أصناف في البيعة' }, 400);
    const rows = await env.DB.prepare(
      `SELECT p.id, p.name_ar, p.name_en, p.price_cents, p.price_on_request
         FROM products p WHERE p.merchant_id = ? AND p.id IN (${ids.map(() => '?').join(',')})`
    ).bind(merchantId, ...ids).all();
    const byId = new Map((rows.results || []).map((r) => [Number(r.id), r]));
    const vids = [...new Set(items.map((i) => Number(i.variant_id) || 0).filter(Boolean))];
    const vrows = vids.length ? await env.DB.prepare(
      `SELECT id, product_id, size, price_cents, stock, unit_label FROM product_variants WHERE id IN (${vids.map(() => '?').join(',')})`
    ).bind(...vids).all() : { results: [] };
    const vById = new Map((vrows.results || []).map((v) => [Number(v.id), v]));
    const lines = [];
    let subtotal = 0;
    for (const it of items) {
      const p = byId.get(Number(it.product_id) || 0);
      if (!p) return json({ error: 'الصنف مش على رف المحل ده' }, 400);
      const qty = Math.max(1, Math.min(99, Number(it.qty) || 1));
      const v = it.variant_id ? vById.get(Number(it.variant_id)) : null;
      if (it.variant_id && (!v || Number(v.product_id) !== Number(p.id))) return json({ error: 'الوحدة دي مش بتاعة الصنف ده' }, 400);
      const price = v ? Number(v.price_cents) : Number(p.price_cents);
      if (!price || p.price_on_request) return json({ error: `السعر مش متسجل لـ${p.name_ar || p.name_en}` }, 400);
      const name = `${p.name_ar || p.name_en}${v && v.unit_label ? ' ' + v.unit_label : ''}`;
      const lineTotal = price * qty;
      subtotal += lineTotal;
      lines.push({ product_id: p.id, variant_id: v ? v.id : null, name, unit: v ? (v.unit_label || '') : '',
        price_cents: price, qty, line_total_cents: lineTotal });
    }
    const invoice = { merchant_id: merchantId, subtotal_cents: subtotal, delivery_fee_cents: 0,
      cashback_cents: 0, total_cents: subtotal, items: lines };
    // dry=1 answers the same invoice without writing anything, so the cashier screen can show the total
    // before the customer hands over the money.
    if (String(url.searchParams.get('dry') || '') === '1') return json({ dry: true, invoice });
    const id = publicId();
    const stmts = [
      env.DB.prepare(
        `INSERT INTO orders (public_id,user_id,merchant_id,merchant_count,address_text,subtotal_cents,delivery_fee_cents,cashback_cents,total_cents,status)
         VALUES (?,?,?,1,?,?,0,0,?,'delivered')`
      ).bind(id, 'counter:' + merchantId, merchantId, 'بيع من الكاشير', subtotal, subtotal),
    ];
    for (const l of lines) {
      stmts.push(env.DB.prepare(
        `INSERT INTO order_items (order_id,merchant_id,product_id,variant_id,name_snapshot,unit_price_cents,qty,line_total_cents)
         SELECT id,?,?,?,?,?,?,? FROM orders WHERE public_id=?`
      ).bind(merchantId, l.product_id, l.variant_id, l.name, l.price_cents, l.qty, l.line_total_cents, id));
    }
    stmts.push(env.DB.prepare(
      `INSERT INTO order_events (order_id,from_status,to_status,actor,note)
       SELECT id,NULL,'delivered','cashier','اتدفعت كاش على الكاشير' FROM orders WHERE public_id=?`
    ).bind(id));
    // What is sold comes off the shelf. Stock lives on the sellable unit (product_variants), not on the
    // product row - a product has no stock column - so only a line that names its unit takes stock down.
    for (const l of lines) {
      if (l.variant_id) stmts.push(env.DB.prepare('UPDATE product_variants SET stock = MAX(0, stock - ?) WHERE id = ?').bind(l.qty, l.variant_id));
    }
    try {
      await env.DB.batch(stmts);
    } catch (e) {
      // A shop's own staff is told what the database refused, so a counter that cannot ring a sale says why
      // instead of "something went wrong" while a customer waits.
      return json({ error: 'مش قادر أسجل البيعة: ' + (e && e.message ? e.message : 'خطأ') }, 500);
    }
    const sale = await env.DB.prepare('SELECT id, public_id, total_cents, placed_at FROM orders WHERE public_id=?').bind(id).first();
    return json({ sale, invoice });
  }
  if (path === '/staff/shelf' && req.method === 'GET') {
    const merchantId = merchantFor(who, url, null);
    if (!merchantId) return json({ error: 'محتاج merchant' }, 400);
    const q = String(url.searchParams.get('q') || '').trim();
    const cat = String(url.searchParams.get('category') || '').trim();
    const limit = Math.min(Math.max(Number(url.searchParams.get('limit') || 40) || 40, 1), 200);
    const offset = Math.max(Number(url.searchParams.get('offset') || 0) || 0, 0);
    const where = ['merchant_id = ?'];
    const vals = [merchantId];
    if (q) {
      where.push('(name_ar LIKE ? OR name_en LIKE ? OR sku LIKE ? OR barcode LIKE ?)');
      const like = '%' + q + '%';
      vals.push(like, like, like, like);
    }
    if (cat) {
      where.push('category = ?');
      vals.push(cat);
    }
    const total = await env.DB.prepare(`SELECT COUNT(*) AS n FROM products WHERE ${where.join(' AND ')}`)
      .bind(...vals)
      .first();
    const rows = await env.DB.prepare(
      `SELECT ${SCREEN_COLUMNS} FROM products WHERE ${where.join(' AND ')} ORDER BY name_ar LIMIT ? OFFSET ?`
    )
      .bind(...vals, limit, offset)
      .all();
    const cats = await env.DB.prepare(
      'SELECT category, COUNT(*) AS n FROM products WHERE merchant_id = ? GROUP BY category ORDER BY n DESC'
    )
      .bind(merchantId)
      .all();
    const m = await env.DB.prepare(
      'SELECT id, name, sector, sector_ar, cashback_bp, show_cashback, open FROM merchants WHERE id = ?'
    )
      .bind(merchantId)
      .first();
    // The category cashback rules, so the screen shows what is set instead of guessing it.
    const rules = await env.DB.prepare(
      'SELECT category, kind, value FROM cashback_rules WHERE merchant_id = ? ORDER BY category'
    )
      .bind(merchantId)
      .all();
    return json({
      merchant: m,
      role: who.role,
      total: total ? total.n : 0,
      limit,
      offset,
      products: rows.results || [],
      categories: cats.results || [],
      rules: rules.results || [],
    });
  }

  // The shop's own numbers: how many orders, how much money, and how much cashback went back. Every figure
  // is read from the same order rows the orders tab lists - one source, so a number on the header can never
  // disagree with the rows underneath it. A basket that spans stores pays each store for its own lines, so
  // sales are the shop's item lines, never the whole order total.
  // Cancelled orders count nowhere: they are not orders the shop earned on.
  if (path === '/staff/stats' && req.method === 'GET') {
    const merchantId = merchantFor(who, url, null);
    if (!merchantId) return json({ error: 'محتاج merchant' }, 400);
    const row = await env.DB.prepare(
      `WITH mine AS (
         SELECT o.id, o.status, o.placed_at, o.cashback_cents
           FROM orders o
          WHERE o.status <> 'cancelled'
            AND (o.merchant_id = ?
                 OR EXISTS (SELECT 1 FROM order_items i WHERE i.order_id = o.id AND i.merchant_id = ?))
       ),
       lines AS (
         SELECT i.order_id, i.qty, i.line_total_cents
           FROM order_items i JOIN mine m ON m.id = i.order_id
          WHERE i.merchant_id = ?
       )
       SELECT
         (SELECT COUNT(*) FROM mine) AS orders_all,
         (SELECT COUNT(*) FROM mine WHERE date(placed_at) = date('now')) AS orders_today,
         (SELECT COUNT(*) FROM mine WHERE placed_at >= date('now','start of month')) AS orders_month,
         (SELECT COUNT(*) FROM mine m WHERE m.status = 'delivered') AS orders_delivered,
         (SELECT COALESCE(SUM(line_total_cents),0) FROM lines) AS sales_all_cents,
         (SELECT COALESCE(SUM(i.line_total_cents),0) FROM order_items i
            JOIN mine m ON m.id = i.order_id
           WHERE i.merchant_id = ? AND m.status = 'delivered') AS sales_delivered_cents,
         (SELECT COALESCE(SUM(qty),0) FROM lines) AS units,
         (SELECT COALESCE(SUM(m.cashback_cents),0) FROM mine m WHERE m.status = 'delivered') AS cashback_cents`
    ).bind(merchantId, merchantId, merchantId, merchantId).first();
    // The photo budget is one number for the whole account, not per shop: the free database has 500 MB for
    // everything, and one shop allowed to fill it would take the catalogue down with it.
    const imgs = await env.DB.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(size_bytes),0) AS b FROM product_images').first();
    const imgBytes = Number(imgs && imgs.b || 0);
    return json({
      merchant_id: merchantId,
      images: { count: Number(imgs && imgs.n || 0), bytes: imgBytes, budget: IMAGE_BUDGET_BYTES, warn: imgBytes >= IMAGE_BUDGET_BYTES * 0.8 },
      orders: {
        all: Number(row.orders_all || 0),
        today: Number(row.orders_today || 0),
        month: Number(row.orders_month || 0),
        delivered: Number(row.orders_delivered || 0),
      },
      sales_all_cents: Number(row.sales_all_cents || 0),
      sales_delivered_cents: Number(row.sales_delivered_cents || 0),
      units: Number(row.units || 0),
      cashback_cents: Number(row.cashback_cents || 0),
    });
  }

  // Cashback set on a whole category, or on the whole shop. Precedence stays what it is: a product's own
  // setting first, then its category's, then the shop's rate. A category is a rate or a fixed amount; the
  // shop itself is a rate only, because a fixed amount on every line of every shelf is not a cashback.
  // Both the shop's own code and the admin code may write this, and every write leaves a staff_edits row.
  if (path === '/staff/cashback' && req.method === 'POST') {
    const body = await req.json().catch(() => null);
    if (!body) return json({ error: 'بيانات مطلوبة' }, 400);
    const merchantId = merchantFor(who, url, body);
    if (!merchantId) return json({ error: 'محتاج merchant' }, 400);
    const cb = readCashback(body);
    if (!cb) return json({ error: 'حدد الكاش باك' }, 400);
    if (cb.error) return json({ error: cb.error }, 400);
    const category = String(body.category == null ? '' : body.category).trim();
    const actor = who.label || who.role;
    if (!category) {
      if (cb.cashback_kind !== 'percent') return json({ error: 'كاش باك المحل نسبة مئوية بس' }, 400);
      const cur = await env.DB.prepare('SELECT cashback_bp FROM merchants WHERE id = ?').bind(merchantId).first();
      if (!cur) return json({ error: 'المحل مش موجود' }, 404);
      await env.DB.prepare('UPDATE merchants SET cashback_bp = ? WHERE id = ?')
        .bind(cb.cashback_value, merchantId)
        .run();
      await env.DB.prepare(
        'INSERT INTO staff_edits (merchant_id, product_id, action, field, old_value, new_value, actor, note) VALUES (?,?,?,?,?,?,?,?)'
      )
        .bind(merchantId, null, 'category', 'cashback', String(cur.cashback_bp ?? ''), String(cb.cashback_value), actor, 'كل المحل')
        .run();
      return json({ ok: true, shop_bp: cb.cashback_value });
    }
    const cur = await env.DB.prepare(
      'SELECT kind, value FROM cashback_rules WHERE merchant_id = ? AND category = ?'
    )
      .bind(merchantId, category)
      .first();
    const before = cur ? `${cur.kind}:${cur.value}` : '';
    if (!cb.cashback_kind) {
      // An empty box on the screen means the category follows the shop's rate again.
      await env.DB.prepare('DELETE FROM cashback_rules WHERE merchant_id = ? AND category = ?')
        .bind(merchantId, category)
        .run();
    } else {
      await env.DB.prepare(
        `INSERT INTO cashback_rules (merchant_id, category, kind, value, updated_at) VALUES (?,?,?,?,datetime('now'))
         ON CONFLICT(merchant_id, category) DO UPDATE SET kind = excluded.kind, value = excluded.value, updated_at = datetime('now')`
      )
        .bind(merchantId, category, cb.cashback_kind, cb.cashback_value)
        .run();
    }
    const after = cb.cashback_kind ? `${cb.cashback_kind}:${cb.cashback_value}` : '';
    await env.DB.prepare(
      'INSERT INTO staff_edits (merchant_id, product_id, action, field, old_value, new_value, actor, note) VALUES (?,?,?,?,?,?,?,?)'
    )
      .bind(merchantId, null, 'category', 'cashback', before, after, actor, category)
      .run();
    const publish = await pingPublish(env, 'cashback:' + merchantId + ':' + category);
    return json({ ok: true, category, kind: cb.cashback_kind || null, value: cb.cashback_value, publish });
  }

  // One product changed on the phone. Only the fields the screen actually sends are written, and every
  // field that really changed leaves a staff_edits row with the value before and after.
  // ---- a product photo the shop took on its phone -------------------------------------------
  // The phone shrinks the picture before it leaves (WebP, longest side 800, target under 80 KB), so what
  // arrives is small. The server still refuses anything over the ceiling, and the budget is a hard number:
  // the free database has 500 MB for everything, so photos cannot be allowed to fill it quietly.
  if (path === '/staff/product/image' && req.method === 'POST') {
    const body = await req.json().catch(() => null);
    if (!body) return json({ error: 'بيانات مطلوبة' }, 400);
    const merchantId = merchantFor(who, url, body);
    if (!merchantId) return json({ error: 'محتاج merchant' }, 400);
    const productId = Number(body.product_id) || 0;
    if (!productId) return json({ error: 'محتاج product_id' }, 400);
    const owns = await env.DB.prepare('SELECT id FROM products WHERE id = ? AND merchant_id = ?')
      .bind(productId, merchantId).first();
    if (!owns) return json({ error: 'المنتج مش في محلك' }, 404);
    const raw = String(body.data || '');
    const m = raw.match(/^data:(image\/[a-z+]+);base64,([A-Za-z0-9+/=]+)$/i);
    if (!m) return json({ error: 'الصورة مش مقروءة' }, 400);
    const mime = m[1].toLowerCase();
    if (!['image/webp', 'image/jpeg', 'image/png'].includes(mime)) return json({ error: 'نوع الصورة مش مدعوم' }, 400);
    const bin = Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0));
    if (!bin.length) return json({ error: 'الصورة فاضية' }, 400);
    if (bin.length > IMAGE_MAX_BYTES) {
      return json({ error: 'الصورة كبيرة — ' + Math.round(bin.length / 1024) + ' كيلو، والحد ' + (IMAGE_MAX_BYTES / 1024), code: 'too_big' }, 413);
    }
    const used = await env.DB.prepare('SELECT COALESCE(SUM(size_bytes),0) AS n FROM product_images').first();
    const already = await env.DB.prepare('SELECT size_bytes FROM product_images WHERE product_id = ?').bind(productId).first();
    const total = Number(used && used.n || 0) - Number(already && already.size_bytes || 0) + bin.length;
    if (total > IMAGE_BUDGET_BYTES) {
      return json({ error: 'مساحة الصور خلصت — كلّم الإدارة', code: 'budget', used: Number(used && used.n || 0), budget: IMAGE_BUDGET_BYTES }, 507);
    }
    await env.DB.prepare(
      "INSERT INTO product_images (product_id, merchant_id, mime, bytes, size_bytes, width, height, updated_at) VALUES (?,?,?,?,?,?,?,datetime('now')) ON CONFLICT(product_id) DO UPDATE SET mime = excluded.mime, bytes = excluded.bytes, size_bytes = excluded.size_bytes, width = excluded.width, height = excluded.height, updated_at = datetime('now')"
    ).bind(productId, merchantId, mime, bin, bin.length, Number(body.width) || null, Number(body.height) || null).run();
    const imageUrl = '/img/p/' + productId + '.webp';
    await env.DB.prepare('UPDATE products SET image_url = ? WHERE id = ? AND merchant_id = ?')
      .bind(imageUrl, productId, merchantId).run();
    await env.DB.prepare(
      'INSERT INTO staff_edits (merchant_id, product_id, action, field, old_value, new_value, actor, note) VALUES (?,?,?,?,?,?,?,?)'
    ).bind(merchantId, productId, 'changed', 'image_url', null, Math.round(bin.length / 1024) + ' KB', who.label || who.role, 'صورة من التليفون').run();
    return json({ ok: true, image_url: imageUrl, size_bytes: bin.length, used: total, budget: IMAGE_BUDGET_BYTES });
  }

  // Removing the shop's own photo puts the placeholder back. It never touches a row the shop does not own.
  if (path === '/staff/product/image' && req.method === 'DELETE') {
    const merchantId = merchantFor(who, url, null);
    if (!merchantId) return json({ error: 'محتاج merchant' }, 400);
    const productId = Number(url.searchParams.get('product_id') || 0) || 0;
    if (!productId) return json({ error: 'محتاج product_id' }, 400);
    const owns = await env.DB.prepare('SELECT id FROM products WHERE id = ? AND merchant_id = ?')
      .bind(productId, merchantId).first();
    if (!owns) return json({ error: 'المنتج مش في محلك' }, 404);
    await env.DB.prepare('DELETE FROM product_images WHERE product_id = ? AND merchant_id = ?').bind(productId, merchantId).run();
    await env.DB.prepare('UPDATE products SET image_url = NULL WHERE id = ? AND merchant_id = ?').bind(productId, merchantId).run();
    await env.DB.prepare(
      'INSERT INTO staff_edits (merchant_id, product_id, action, field, old_value, new_value, actor, note) VALUES (?,?,?,?,?,?,?,?)'
    ).bind(merchantId, productId, 'changed', 'image_url', 'uploaded', null, who.label || who.role, 'شيل الصورة').run();
    return json({ ok: true });
  }

  if (path === '/staff/product' && req.method === 'POST') {
    const body = await req.json().catch(() => null);
    if (!body) return json({ error: 'بيانات مطلوبة' }, 400);
    const merchantId = merchantFor(who, url, body);
    if (!merchantId) return json({ error: 'محتاج merchant' }, 400);
    const id = asInt(body.id);
    if (!id) return json({ error: 'محتاج id المنتج' }, 400);
    const cur = await env.DB.prepare(
      `SELECT ${SCREEN_COLUMNS} FROM products WHERE id = ? AND merchant_id = ?`
    )
      .bind(id, merchantId)
      .first();
    if (!cur) return json({ error: 'المنتج مش في المحل ده' }, 404);

    const next = {};
    // The price arrives the way the screen has it: piasters, or pounds as the sheet writes them.
    if (body.price_cents !== undefined || body.price !== undefined) {
      const pr = priceCentsFrom(body);
      if (pr.error || pr.cents < 0) return json({ error: 'السعر مش رقم' }, 400);
      next.price_cents = pr.cents;
    }
    for (const f of ['name_ar', 'name_en', 'category', 'subcategory', 'unit', 'image_url', 'sku', 'barcode']) {
      if (body[f] === undefined) continue;
      // An empty photo box is the merchant not touching the photo, not asking for it to be removed. A
      // blank used to be written as '', which is how a saved product lost its picture.
      if (f === 'image_url' && body[f] !== null && !String(body[f]).trim()) continue;
      next[f] = body[f] === null ? null : String(body[f]).trim();
    }
    if (next.name_ar !== undefined && !next.name_ar) return json({ error: 'الاسم مطلوب' }, 400);
    // A blank sku is not "no sku": it is the key the sheet matches on, and an empty one makes every later
    // import of that row fail to find it.
    if (next.sku !== undefined && !next.sku) return json({ error: 'الكود مطلوب' }, 400);
    for (const f of ['in_stock', 'rx', 'price_on_request']) {
      if (body[f] !== undefined) next[f] = Number(body[f]) ? 1 : 0;
    }
    const cb = readCashback(body);
    if (cb && cb.error) return json({ error: cb.error }, 400);
    if (cb) {
      next.cashback_kind = cb.cashback_kind;
      next.cashback_value = cb.cashback_value;
    }

    const changed = [];
    for (const [f, v] of Object.entries(next)) {
      if (String(cur[f] === null || cur[f] === undefined ? '' : cur[f]) === String(v === null || v === undefined ? '' : v)) continue;
      changed.push([f, cur[f], v]);
    }
    if (!changed.length) return json({ ok: true, changed: [], product: cur });

    await env.DB.prepare(
      `UPDATE products SET ${changed.map(([f]) => `${f} = ?`).join(', ')}, updated_at = datetime('now')
        WHERE id = ? AND merchant_id = ?`
    )
      .bind(...changed.map(([, , v]) => v), id, merchantId)
      .run();
    await env.DB.batch(
      changed.map(([f, before, after]) =>
        env.DB.prepare(
          'INSERT INTO staff_edits (merchant_id, product_id, action, field, old_value, new_value, actor) VALUES (?,?,?,?,?,?,?)'
        ).bind(merchantId, id, 'changed', f, String(before ?? ''), String(after ?? ''), who.label || who.role)
      )
    );
    const fresh = await env.DB.prepare(`SELECT ${SCREEN_COLUMNS} FROM products WHERE id = ?`).bind(id).first();
    const publish = await pingPublish(env, 'product:' + id);
    return json({ ok: true, changed: changed.map(([f, before, after]) => ({ field: f, from: before, to: after })), product: fresh, publish });
  }

  // A new product from the screen. It needs a name and a price (or "price on request"); the sku is made
  // here when the shop has none, because the sheet and the archive key on it.
  if (path === '/staff/product/new' && req.method === 'POST') {
    const body = await req.json().catch(() => null);
    if (!body) return json({ error: 'بيانات مطلوبة' }, 400);
    const merchantId = merchantFor(who, url, body);
    if (!merchantId) return json({ error: 'محتاج merchant' }, 400);
    const nameAr = String(body.name_ar || '').trim();
    if (!nameAr) return json({ error: 'الاسم مطلوب' }, 400);
    const onRequest = Number(body.price_on_request) ? 1 : 0;
    let cents = null;
    if (body.price_cents !== undefined || body.price !== undefined) {
      const pr = priceCentsFrom(body);
      if (pr.error) {
        if (!onRequest) return json({ error: 'السعر مطلوب' }, 400);
      } else cents = pr.cents;
    }
    if (!onRequest && (cents === null || cents < 0)) {
      return json({ error: 'السعر مطلوب' }, 400);
    }
    const sku = String(body.sku || '').trim() || 'S' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 5).toUpperCase();
    const dup = await env.DB.prepare('SELECT id FROM products WHERE merchant_id = ? AND sku = ?').bind(merchantId, sku).first();
    if (dup) return json({ error: 'الـ sku مستعمل في المحل ده', code: 'sku_taken' }, 409);
    const ins = await env.DB.prepare(
      `INSERT INTO products (merchant_id, sku, barcode, name_ar, name_en, category, subcategory, unit, price_cents,
         price_on_request, in_stock, rx, image_url, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,datetime('now'))`
    )
      .bind(
        merchantId,
        sku,
        body.barcode ? String(body.barcode).trim() : null,
        nameAr,
        body.name_en ? String(body.name_en).trim() : null,
        body.category ? String(body.category).trim() : null,
        body.subcategory ? String(body.subcategory).trim() : null,
        body.unit ? String(body.unit).trim() : null,
        onRequest ? (cents || 1) : cents,
        onRequest,
        body.in_stock === undefined ? 1 : Number(body.in_stock) ? 1 : 0,
        Number(body.rx) ? 1 : 0,
        body.image_url ? String(body.image_url).trim() : null
      )
      .run();
    const id = ins.meta.last_row_id;
    await env.DB.prepare(
      'INSERT INTO staff_edits (merchant_id, product_id, action, field, old_value, new_value, actor, note) VALUES (?,?,?,?,?,?,?,?)'
    )
      .bind(merchantId, id, 'added', null, null, nameAr, who.label || who.role, sku)
      .run();
    const fresh = await env.DB.prepare(`SELECT ${SCREEN_COLUMNS} FROM products WHERE id = ?`).bind(id).first();
    const publish = await pingPublish(env, 'new:' + id);
    return json({ ok: true, product: fresh, publish }, 201);
  }

  // A category's name, renamed across the whole shop at once. Categories are a word on each product, so
  // this is one UPDATE and one record of it - not one row per product in the log.
  if (path === '/staff/category' && req.method === 'POST') {
    const body = await req.json().catch(() => null);
    if (!body) return json({ error: 'بيانات مطلوبة' }, 400);
    const merchantId = merchantFor(who, url, body);
    if (!merchantId) return json({ error: 'محتاج merchant' }, 400);
    const from = String(body.from || '').trim();
    const to = String(body.to || '').trim();
    if (!from || !to) return json({ error: 'محتاج اسم القسم القديم والجديد' }, 400);
    if (from === to) return json({ ok: true, moved: 0 });
    const r = await env.DB.prepare(
      "UPDATE products SET category = ?, updated_at = datetime('now') WHERE merchant_id = ? AND category = ?"
    )
      .bind(to, merchantId, from)
      .run();
    const moved = (r.meta && r.meta.changes) || 0;
    await env.DB.prepare(
      'INSERT INTO staff_edits (merchant_id, product_id, action, field, old_value, new_value, actor, note) VALUES (?,?,?,?,?,?,?,?)'
    )
      .bind(merchantId, null, 'category', 'category', from, to, who.label || who.role, String(moved) + ' products')
      .run();
    const publish = await pingPublish(env, 'category:' + from);
    return json({ ok: true, moved, from, to, publish });
  }

  // What a shop changed lately, newest first: the screen shows the last few under the sheet.
  if (path === '/staff/edits' && req.method === 'GET') {
    const merchantId = merchantFor(who, url, null);
    if (!merchantId) return json({ error: 'محتاج merchant' }, 400);
    const limit = Math.min(Number(url.searchParams.get('limit') || 20) || 20, 100);
    const q = await env.DB.prepare(
      `SELECT e.id, e.product_id, e.action, e.field, e.old_value, e.new_value, e.actor, e.note, e.at, p.name_ar
         FROM staff_edits e LEFT JOIN products p ON p.id = e.product_id
        WHERE e.merchant_id = ? ORDER BY e.id DESC LIMIT ?`
    )
      .bind(merchantId, limit)
      .all();
    return json({ edits: q.results || [] });
  }

  if (path === '/staff/imports' && req.method === 'GET') {
    const merchantId = merchantFor(who, url, null);
    const q = await env.DB.prepare(
      'SELECT id, merchant_id, kind, rows_in, added, changed, unchanged, failed, chunks_done, chunks_expected, created_by, created_at, finished_at FROM import_runs WHERE (? IS NULL OR merchant_id = ?) ORDER BY id DESC LIMIT 50'
    ).bind(merchantId, merchantId).all();
    return json({ runs: q.results || [] });
  }

  return json({ error: 'مش موجود' }, 404);
}
