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

const SHEET_COLUMNS = ['sku', 'barcode', 'name_ar', 'price', 'in_stock'];

// A sheet may declare itself complete for one store. Only a complete sheet may retire
// anything: a small hand-made file must never wipe a shelf. The marker is a line in the file
// itself, not something inferred from the row count.
const COMPLETE_MARKER = '#cashloop-sheet: complete';

import { activatePass, passLeft, passesFor } from './passes.js';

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

export async function staffWho(req, env) {
  const h = req.headers.get('authorization') || '';
  const token = (h.replace(/^Bearer\s+/i, '').trim() || req.headers.get('x-staff-token') || '').trim();
  if (!token) return null;
  const row = await env.DB.prepare(
    'SELECT token_hash, merchant_id, role, label FROM staff_tokens WHERE token_hash = ? AND revoked_at IS NULL'
  ).bind(await sha256hex(token)).first();
  return row || null;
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
    [p.sku, p.barcode, p.name_ar, p.price_on_request ? '' : (p.price_cents / 100).toFixed(p.price_cents % 100 ? 2 : 0), p.in_stock]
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
      `SELECT id, sku, barcode, name_ar, price_cents, in_stock FROM products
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
      report.added.push({ line_no: r.line_no, sku: r.sku, name_ar: r.name_ar, price_cents: r.price_cents, in_stock: r.in_stock });
      continue;
    }
    const fields = [];
    if (cur.price_cents !== r.price_cents) fields.push(['price_cents', cur.price_cents, r.price_cents]);
    if (cur.in_stock !== r.in_stock) fields.push(['in_stock', cur.in_stock, r.in_stock]);
    if (r.name_ar && cur.name_ar !== r.name_ar) fields.push(['name_ar', cur.name_ar, r.name_ar]);
    if (r.barcode && (cur.barcode || '') !== r.barcode) fields.push(['barcode', cur.barcode || '', r.barcode]);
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
        `INSERT INTO products (merchant_id, sku, barcode, name_ar, price_cents, in_stock, updated_at)
         VALUES (?,?,?,?,?,?,datetime('now'))`
      ).bind(merchantId, a.sku, a.barcode || null, a.name_ar || a.sku, a.price_cents, a.in_stock)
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

  // A complete sheet is authoritative: anything the store sells that the sheet does not name
  // stops being sold. Nothing is deleted; order rows point at these ids and the archive has to
  // survive so a list can be reviewed later. One statement, no full table pulled into memory.
  let retired = 0;
  if (complete) {
    const skus = [...new Set(rows.map((r) => r.sku).filter(Boolean))];
    for (let i = 0; i < skus.length; i += 100) {
      const slice = skus.slice(i, i + 100);
      await env.DB.prepare(
        `INSERT OR IGNORE INTO import_skus (run_id, sku) VALUES ${slice.map(() => '(?,?)').join(',')}`
      ).bind(...slice.flatMap((sku) => [runId, sku])).run();
    }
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

// ---- routes -----------------------------------------------------------------------------

export async function staffRoute(req, env, url, path) {
  const who = await staffWho(req, env);
  if (!who) return json({ error: 'غير مصرح' }, 401);
  // the admin board reads the same lists, but only an admin token may
  if (path.startsWith('/admin/')) {
    if (who.role !== 'admin') return json({ error: 'غير مصرح' }, 401);
    path = '/staff/' + path.slice('/admin/'.length);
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

  if (path === '/staff/orders' && req.method === 'GET') {
    const merchantId = merchantFor(who, url, null);
    const limit = Math.min(Number(url.searchParams.get('limit') || 50), 200);
    const q = merchantId
      ? await env.DB.prepare(
          `SELECT o.id, o.public_id, o.status, o.total_cents, o.cashback_cents, o.placed_at
             FROM orders o WHERE o.merchant_id = ? OR EXISTS (SELECT 1 FROM order_items i WHERE i.order_id = o.id AND i.merchant_id = ?)
            ORDER BY o.id DESC LIMIT ?`
        ).bind(merchantId, merchantId, limit).all()
      : await env.DB.prepare(
          'SELECT id, public_id, status, total_cents, cashback_cents, placed_at FROM orders ORDER BY id DESC LIMIT ?'
        ).bind(limit).all();
    return json({ orders: q.results || [] });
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
