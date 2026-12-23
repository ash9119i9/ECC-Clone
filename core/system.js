// One simulated ECC system. Everything that changes data goes through run(): a user starts a transaction,
// SAP checks the permission, the posting happens completely or not at all, and the use is recorded.
import { Db } from './db.js';
import { tables } from './dictionary.js';
import { fiscal, pad, Rng } from './util.js';

export class SapError extends Error { constructor(id, no, text) { super(`${id}${no}: ${text}`); this.id = id; this.no = no; this.sap = true; } }

export class Ecc {
  constructor(path, { create = false, seed = 'ravi', truth = null } = {}) {
    this.db = new Db(path, { create }); this.seed = seed; this.rng = new Rng(seed); this.gaps = this.rng.fork('gaps'); this.truth = truth;
    this.handlers = {}; this.usage = new Map(); this.failed = []; this.agrCache = new Map(); this.checkAuth = true;
  }
  register(...modules) { for (const m of modules) Object.assign(this.handlers, m); return this; }
  // Returns { ok, result } or { ok: false, message }. A SapError rolls everything back, including number ranges.
  run(tcode, { user, date, time = '100000' }, params = {}) {
    const h = this.handlers[tcode]; if (!h) throw new Error(`Transaction ${tcode} is not built`);
    const ctx = new Ctx(this, tcode, user, date, time);
    if (this.checkAuth && !this.allowed(user, tcode)) { this.failed.push({ tcode, user, date, message: 'S#077' }); return { ok: false, message: `S#077: You are not authorized to use transaction ${tcode}` }; }
    this.use('T', tcode, user, date);
    const own = !this.inLuw; if (own) { this.db.sql.exec('BEGIN'); this.inLuw = true; } else this.db.sql.exec('SAVEPOINT s');
    try { const result = h(ctx, params); ctx.flushChanges(); if (own) { if (!this.bulk) this.db.sql.exec('COMMIT'); } else this.db.sql.exec('RELEASE s'); return { ok: true, result }; }
    catch (e) { this.db.rollback(own ? 'ROLLBACK' : 'ROLLBACK TO s; RELEASE s'); if (!e.sap) throw e; this.failed.push({ tcode, user, date, message: e.message }); return { ok: false, message: e.message }; }
    finally { if (own) this.inLuw = false; }
  }
  // Many postings in one database transaction, for speed. Each run() is still all or nothing.
  batch(fn) { this.db.sql.exec('BEGIN'); this.inLuw = true; try { const r = fn(); this.db.sql.exec('COMMIT'); return r; } catch (e) { this.db.rollback('ROLLBACK'); throw e; } finally { this.inLuw = false; } }
  allowed(user, tcode) {
    let s = this.agrCache.get(user);
    if (!s) { const roles = this.db.select('AGR_USERS', { UNAME: user }).map(r => r.AGR_NAME); s = new Set(this.db.select('AGR_1251', { AGR_NAME: roles, OBJECT: 'S_TCODE', DELETED: '' }).map(r => r.LOW)); this.agrCache.set(user, s); }
    return s.has(tcode) || s.has('*');
  }
  // kind T transaction, R report, F function module. Kept by month, like the call monitor's collected data.
  use(kind, object, user, date, n = 1, caller = '') { const k = [kind, object, user, date.slice(0, 6), caller].join('|'); this.usage.set(k, (this.usage.get(k) || 0) + n); }
  close() { this.db.close(); }
}

// These ranges are buffered in the application server. Numbers still in the buffer are lost when it restarts, so real systems have gaps here.
const BUFFERED = new Set(['MATBELEG', 'AENDBELEG', 'RK_BELEG']);
export class Ctx {
  constructor(sys, tcode, user, date, time) { Object.assign(this, { sys, db: sys.db, tcode, user, date, time }); this.changes = []; }
  // Fiscal year and period of a date in a company code. The variant is in T001-PERIV.
  fiscal(bukrs, date) { return fiscal(date, this.db.one('T001', { BUKRS: bukrs })?.PERIV || 'V3'); }
  error(id, no, text) { throw new SapError(id, no, text); }
  // Next number from NRIV. year is '0000' for ranges that don't depend on the year.
  number(object, nr, { sub = '', year = '0000', len = 10 } = {}) {
    const key = { OBJECT: object, SUBOBJECT: sub, NRRANGENR: nr, TOYEAR: year };
    const r = this.db.one('NRIV', key); if (!r) this.error('NR', '751', `Number range ${object} ${sub} ${nr} ${year} does not exist`);
    const cur = BigInt(r.NRLEVEL || 0), from = BigInt(r.FROMNUMBER), skip = BUFFERED.has(object) && this.sys.gaps.chance(0.004) ? BigInt(this.sys.gaps.int(1, 9)) : 0n, n = (cur < from ? from : cur + 1n) + skip;
    if (n > BigInt(r.TONUMBER)) this.error('NR', 'INTERVAL_OVERFLOW', `Number range ${object} ${nr} is used up`);
    this.db.update('NRIV', key, { NRLEVEL: pad(n, 20) }); return pad(n, len);
  }
  // Remembers a change for CDHDR and CDPOS. changes: [{ tab, key, field, old, new, ind }]. ind: U changed, I created, D deleted.
  changeDoc(objectclas, objectid, changes) { if (changes.length) this.changes.push({ objectclas, objectid, changes }); }
  // Updates a row and records every field that really changed.
  updateLogged(objectclas, objectid, table, where, set) {
    const rows = this.db.select(table, where); const t = tables[table];
    for (const old of rows) {
      const diff = Object.keys(set).filter(f => String(old[f]) !== String(set[f]));
      if (!diff.length) continue;
      const key = Object.fromEntries(t.keys.map(k => [k, old[k]]));
      const money = { cuky: old.WAERS || (old.EBELN && this.db.one('EKKO', { EBELN: old.EBELN })?.WAERS) || '', unit: old.MEINS || '' };
      this.db.update(table, key, Object.fromEntries(diff.map(f => [f, set[f]])));
      this.changeDoc(objectclas, objectid, diff.map(f => ({ tab: table, key: t.keys.map(k => String(old[k]).padEnd(t.byName[k].len)).join('').trimEnd(), field: f, old: old[f], new: set[f], ind: 'U', ...money })));
    }
  }
  flushChanges() {
    const by = new Map(); for (const c of this.changes) { const k = c.objectclas + '|' + c.objectid; if (!by.has(k)) by.set(k, { ...c, changes: [] }); by.get(k).changes.push(...c.changes); }
    for (const c of by.values()) {
      const nr = this.number('AENDBELEG', '01');
      this.db.insert('CDHDR', { OBJECTCLAS: c.objectclas, OBJECTID: c.objectid, CHANGENR: nr, USERNAME: this.user, UDATE: this.date, UTIME: this.time, TCODE: this.tcode, CHANGE_IND: c.changes.every(x => x.ind === 'I') ? 'I' : 'U', LANGU: 'E' });
      const seen = new Map(); for (const x of c.changes) { const k = `${x.tab}|${x.key}|${x.field}|${x.ind}`; if (seen.has(k)) seen.get(k).new = x.new; else seen.set(k, { ...x }); }
      const fmt = (v, x) => { const f = tables[x.tab]?.byName[x.field]; return f?.num ? Number(v).toFixed(f.dec).padStart(f.len + 2) : String(v ?? ''); };
      const sign = x => { const y = tables[x.tab]?.byName[x.field]?.type; return y === 'CURR' && x.cuky ? { CUKY_OLD: x.cuky, CUKY_NEW: x.cuky } : y === 'QUAN' && x.unit ? { UNIT_OLD: x.unit, UNIT_NEW: x.unit } : {}; };
      for (const x of seen.values()) this.db.insert('CDPOS', { OBJECTCLAS: c.objectclas, OBJECTID: c.objectid, CHANGENR: nr, TABNAME: x.tab, TABKEY: x.key, FNAME: x.ind === 'I' ? 'KEY' : x.field, CHNGIND: x.ind, ...sign(x), VALUE_NEW: x.ind === 'I' ? '' : fmt(x.new, x), VALUE_OLD: x.ind === 'I' ? '' : fmt(x.old, x) });
    }
    this.changes = [];
  }
}
