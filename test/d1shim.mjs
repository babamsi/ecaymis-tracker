// Minimal stand-in for Cloudflare D1 over Node's built-in SQLite, for local tests only.
import { DatabaseSync } from 'node:sqlite';

const norm = (v) => (v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v);
const isRead = (sql) => /^\s*(SELECT|WITH|PRAGMA)/i.test(sql);

export function makeD1(file = ':memory:') {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA foreign_keys = ON');

  class Stmt {
    constructor(sql, params = []) {
      this.sql = sql;
      this.params = params;
    }
    bind(...p) {
      return new Stmt(this.sql, p.map(norm));
    }
    _exec() {
      const st = db.prepare(this.sql);
      if (isRead(this.sql)) {
        const rows = st.all(...this.params);
        return { results: rows.map((r) => ({ ...r })), success: true, meta: { changes: 0, last_row_id: 0 } };
      }
      const r = st.run(...this.params);
      return { results: [], success: true, meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } };
    }
    async all() {
      return this._exec();
    }
    async run() {
      return this._exec();
    }
    async first(col) {
      const r = this._exec().results[0] || null;
      return r && col ? r[col] : r;
    }
  }

  return {
    _db: db,
    prepare: (sql) => new Stmt(sql),
    async batch(stmts) {
      db.exec('BEGIN');
      try {
        const out = stmts.map((s) => s._exec());
        db.exec('COMMIT');
        return out;
      } catch (e) {
        db.exec('ROLLBACK');
        throw new Error('D1_ERROR: ' + e.message);
      }
    },
  };
}
