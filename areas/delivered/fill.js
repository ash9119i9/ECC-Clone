// Writing many rows: every value goes through the dictionary, as in core/db.js. With `skip` a row whose key is there already is left alone.
import { convert } from '../../core/dictionary.js';
export const inserter = db => {
  const made = new Map();
  return (table, row, skip = false) => {
    const t = db.base(table), ks = Object.keys(row).filter(k => row[k] !== undefined && row[k] !== null && row[k] !== ''), key = table + skip + ks.join(); let s = made.get(key);
    if (!s) { const c = db.client(t), own = c && !(c in row) ? [c] : []; for (const k of ks) db.field(t, k); s = { own, st: db.sql.prepare(`INSERT ${skip ? 'OR IGNORE ' : ''}INTO "${table}" (${[...own, ...ks].map(k => `"${k}"`)}) VALUES (${[...own, ...ks].map(() => '?')})`) }; made.set(key, s); db.buffer.delete(table); }
    try { return s.st.run(...(s.own.length ? [db.mandt] : []), ...ks.map(k => convert(table, t.byName[k], row[k]))).changes; } catch (e) { throw new Error(`${e.message} [${table} ${t.keys.map(k => row[k]).join('/')}]`); }
  };
};
// Rows from a query over tables that are already there. Only into an empty table, so nothing another part wrote is touched. Returns how many.
export function derived(sys, table, sql, map = x => x) { const { db } = sys; if (db.count(table)) return 0; const ins = inserter(db); let n = 0; for (const r of db.query(sql)) { const x = map(r); for (const y of Array.isArray(x) ? x : x ? [x] : []) n += ins(table, y, true); } db.buffer.delete(table); return n; }
