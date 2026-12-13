// Minimal D1 shim over node:sqlite (FTS5 + trigram available), enough for the Worker's search code.
import { DatabaseSync } from 'node:sqlite';
const clean = (a) => a.map((v) => (v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v));
const plain = (r) => (r ? { ...r } : r);
class Stmt {
  constructor(db, sql, args = []) { this.db = db; this.sql = sql; this.args = args; }
  bind(...a) { return new Stmt(this.db, this.sql, clean(a)); }
  async all() { const rows = this.db.prepare(this.sql).all(...this.args).map(plain); return { results: rows, success: true, meta: { rows_read: rows.length } }; }
  async first(col) { const r = plain(this.db.prepare(this.sql).get(...this.args)); if (!r) return null; return col ? r[col] : r; }
  async run() { const x = this.db.prepare(this.sql).run(...this.args); return { success: true, meta: { changes: Number(x.changes), last_row_id: Number(x.lastInsertRowid) } }; }
  async raw() { return this.db.prepare(this.sql).all(...this.args).map((r) => Object.values(r)); }
}
export class D1 {
  constructor(db) { this.db = db; }
  prepare(sql) { return new Stmt(this.db, sql); }
  async batch(stmts) { const out = []; for (const s of stmts) out.push(await s.run()); return out; }
  async exec(sql) { this.db.exec(sql); return { count: 1 }; }
}
export function openDb() { return new DatabaseSync(':memory:', { enableForeignKeyConstraints: false }); }
