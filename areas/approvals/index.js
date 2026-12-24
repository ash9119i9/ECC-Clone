// Approvals: the workflow engine, and what waits for a decision. buying/ has purchase orders, contracts, requisitions and blocked bills, other/ the rest (vendors, bank details, journal entries, leave).
// other/ goes first: its master() gives the heads of departments a SAP user, whom the release codes of buying/ then name.
// Both parts plug in like an area (CONTRACT.md, "Areas"). A part that is not there is left out.
import { existsSync } from 'node:fs';
import * as engine from './engine.js';
import * as deadlines from './deadlines.js';
// After two years some orders went through all five approvals, and somebody else than the chief approved a leave. Neither may depend on luck.
function verify({ db, truth }, c, assert) {
  if (!db.count('T16FS', { FRGGR: '01', FRGSX: 'C4' }) || db.query("SELECT CAST(julianday(date(substr(MAX(AEDAT),1,4)||'-'||substr(MAX(AEDAT),5,2)||'-'||substr(MAX(AEDAT),7,2)))-julianday(substr(?,1,4)||'-'||substr(?,5,2)||'-'||substr(?,7,2)) AS INTEGER) n FROM EKKO", c.start, c.start, c.start)[0].n < 700) return;
  assert.ok(db.count('EKKO', { FRGGR: '01', FRGSX: 'C4', FRGZU: 'XXXXX' }) > 0, 'no order with five approvals'); if (db.count('PTREQ_HEADER')) assert.ok(truth.some(t => t.kind === 'LEAVE_APPROVED_BY_OTHER'), 'nothing to find for LEAVE_APPROVED_BY_OTHER');
}
const own = { customizing: engine.customizing, history: h => { engine.begin(h); deadlines.history(h); }, handlers: { ...engine.handlers, ...deadlines.handlers }, indexes: engine.indexes, tables: engine.tables, reconcile: engine.reconcile, verify };
const parts = [own]; for (const n of ['other', 'buying']) if (existsSync(new URL(`./${n}/index.js`, import.meta.url))) { const m = await import(`./${n}/index.js`); parts.push(m.default ?? m); }
const all = (name, ...args) => { for (const p of parts) p[name]?.(...args); }, joined = name => Object.assign({}, ...parts.map(p => p[name] || {})), list = name => parts.flatMap(p => p[name] || []);
// Transactions that both parts add to the same role stay both.
const more = {}; for (const p of parts) for (const [role, t] of Object.entries(p.moreTcodes || {})) more[role] = [more[role], t].filter(Boolean).join(' ');
export default {
  early: true, jobs: list('jobs'), jobTitles: joined('jobTitles'), jobClasses: joined('jobClasses'), roles: joined('roles'), tcodes: joined('tcodes'), moreTcodes: more, handlers: joined('handlers'), indexes: list('indexes'), tables: [...new Set(list('tables'))],
  customizing: (sys, c) => all('customizing', sys, c), master: (sys, c) => all('master', sys, c), opening: (sys, c) => all('opening', sys, c), landscape: (sys, c) => all('landscape', sys, c),
  history: h => all('history', h), after: (sys, c) => all('after', sys, c), derive: (sys, c) => all('derive', sys, c), damage: (sys, c) => all('damage', sys, c), verify: (sys, c, assert) => all('verify', sys, c, assert),
  reconcile: (db, ...x) => parts.flatMap(p => p.reconcile?.(db, ...x) || []),
};
