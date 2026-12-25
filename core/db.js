// The database under the simulated ECC: SQLite, one table per dictionary table, same names and fields. SAP's views are views here too (views.js).
import { DatabaseSync } from 'node:sqlite';
import { tables, initial, convert } from './dictionary.js';
import { VIEWS, isView, viewSql } from './views.js';

const q = n => `"${n}"`;
// All CREATE statements as one text, in one transaction. Doing them one by one takes many times longer.
let text; const schema = () => text ??= 'BEGIN;' + Object.values(tables).filter(t => !isView(t.name)).map(t => {
  const cols = t.fields.map(f => `${q(f.name)} ${f.num ? 'NUMERIC' : 'TEXT'} NOT NULL DEFAULT ${f.num ? 0 : `'${initial(f)}'`}`);
  return `CREATE TABLE ${q(t.name)} (${cols.join(', ')}${t.keys.length ? `, PRIMARY KEY (${t.keys.map(q).join(', ')})` : ''});`;
}).join('\n') + Object.keys(VIEWS).map(viewSql).join('\n') + 'COMMIT;';
export class Db {
  constructor(path, { create = false, readOnly = false, mandt = '800' } = {}) {
    this.sql = new DatabaseSync(path, { readOnly });
    this.mandt = mandt; this.cache = new Map(); this.buffer = new Map();
    if (create) {
      this.sql.exec('PRAGMA journal_mode=MEMORY; PRAGMA synchronous=OFF;');
      if (path !== ':memory:') this.sql.exec('PRAGMA cache_size=-2000000;'); // 2 GB of pages stay in memory: SQLite's own 2 MB are far too few for the large company
      this.sql.exec(schema());
    }
  }
  prep(s) { let p = this.cache.get(s); if (!p) this.cache.set(s, p = this.sql.prepare(s)); return p; }
  table(name) { const t = tables[name]; if (!t) throw new Error(`Table ${name} is not in the dictionary`); return t; }
  base(name) { if (isView(name)) throw new Error(`${name} is a view of ${VIEWS[name].from.join(', ')} and cannot be written`); return this.table(name); }
  field(t, n) { const f = t.byName[n]; if (!f) throw new Error(`Field ${t.name}-${n} does not exist`); return f; }
  client(t) { const f = t.fields[0]; return f?.type === 'CLNT' ? f.name : null; }

  insert(name, row) {
    this.buffer.delete(name); const t = this.base(name); for (const k in row) this.field(t, k);
    const c = this.client(t); const r = c && row[c] === undefined ? { ...row, [c]: this.mandt } : row;
    // Only the given fields are sent. The rest get SAP's initial values from the table definition.
    const ks = Object.keys(r).filter(k => r[k] !== undefined && r[k] !== null && r[k] !== ''), vals = ks.map(k => convert(name, t.byName[k], r[k]));
    try { this.prep(`INSERT INTO ${q(name)} (${ks.map(q).join(',')}) VALUES (${ks.map(() => '?').join(',')})`).run(...vals); }
    catch (e) { throw new Error(`${e.message} [${name} ${t.keys.map(k => r[k]).join('/')}]`); }
  }
  // where: { FIELD: value | [values] | { op: '>=', v } }. An empty array matches nothing.
  where(t, w = {}) {
    const parts = [], args = []; const c = this.client(t);
    if (c && w[c] === undefined) { parts.push(`${q(c)}=?`); args.push(this.mandt); }
    for (const [k, v] of Object.entries(w)) {
      const f = this.field(t, k);
      if (Array.isArray(v)) { parts.push(v.length ? `${q(k)} IN (${v.map(() => '?').join(',')})` : '0'); args.push(...v.map(x => convert(t.name, f, x))); }
      else if (v && typeof v === 'object') { if (!['=', '<>', '<', '<=', '>', '>=', 'LIKE'].includes(v.op)) throw new Error(`Bad operator ${v.op}`); parts.push(`${q(k)} ${v.op} ?`); args.push(v.op === 'LIKE' ? v.v : convert(t.name, f, v.v)); }
      else { parts.push(`${q(k)}=?`); args.push(convert(t.name, f, v)); }
    }
    return { s: parts.length ? ' WHERE ' + parts.join(' AND ') : '', args };
  }
  // Settings are read again and again and rarely change, so they stay in memory, as in SAP's table buffer. A write or a rollback empties it.
  select(name, w, o) {
    if (!'CGSE'.includes(this.table(name).delivery || '-') || name === 'NRIV') return this.read(name, w, o);
    let b = this.buffer.get(name); if (!b) this.buffer.set(name, b = new Map());
    const k = JSON.stringify([w, o]); if (!b.has(k)) b.set(k, this.read(name, w, o).map(Object.freeze)); return [...b.get(k)];
  }
  read(name, w, { order, limit, fields } = {}) {
    const t = this.table(name), { s, args } = this.where(t, w);
    if (fields) fields.forEach(n => this.field(t, n));
    return this.prep(`SELECT ${fields ? fields.map(q).join(',') : '*'} FROM ${q(name)}${s}${order ? ' ORDER BY ' + order : ''}${limit ? ' LIMIT ' + Number(limit) : ''}`).all(...args);
  }
  one(name, w = {}) { return this.select(name, w, { limit: 1 })[0]; }
  rollback(statement) { this.sql.exec(statement); this.buffer.clear(); }
  count(name, w) { const t = this.table(name), { s, args } = this.where(t, w); return this.prep(`SELECT COUNT(*) n FROM ${q(name)}${s}`).get(...args).n; }
  update(name, w, set) {
    this.buffer.delete(name);
    const t = this.base(name), { s, args } = this.where(t, w), ks = Object.keys(set);
    const vals = ks.map(k => convert(name, this.field(t, k), set[k]));
    return this.prep(`UPDATE ${q(name)} SET ${ks.map(k => q(k) + '=?').join(',')}${s}`).run(...vals, ...args).changes;
  }
  delete(name, w) { this.buffer.delete(name); const t = this.base(name), { s, args } = this.where(t, w); return this.prep(`DELETE FROM ${q(name)}${s}`).run(...args).changes; }
  // Free SQL, for reports and checks only. Never for posting.
  query(s, ...args) { return this.prep(s).all(...args); }
  index(name, ...fields) { this.base(name); this.sql.exec(`CREATE INDEX IF NOT EXISTS ${q(`${name}~${fields.join('_')}`)} ON ${q(name)} (${fields.map(q).join(',')})`); }
  close() { this.cache.clear(); this.sql.close(); }
}
