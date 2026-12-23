// Small helpers for the areas, so every setting is written the same way.
import { pad } from '../core/util.js';
export const lines = s => s.trim().split('\n').map(l => l.trim().split('|').map(x => x.trim()));
export const acc = n => pad(n, 10);
const DAY = '20140401', WHO = 'BATCHUSER';

/* A G/L account in every company code. type P profit and loss, B balance sheet. mitkz D, K or A makes it a reconciliation account.
   open: open items, items: line items (always on), cost: category of the cost element (01 cost, 11 revenue, 12 sales deduction, 21, 41, 42, 43 secondary), text: up to 50 characters. */
export function glAccount(sys, { saknr, text, type = 'P', fstag = type === 'P' ? 'G004' : 'G001', mitkz = '', open = false, auto = false, waers, mwskz = '', cost, ktoks = type === 'P' ? 'ERG.' : 'SAKO', by = WHO, on = DAY, bukrs }) {
  const { db } = sys, nr = acc(saknr), secondary = ['21', '31', '41', '42', '43'].includes(cost);
  if (!secondary && !db.count('SKA1', { KTOPL: 'RPCA', SAKNR: nr })) {
    db.insert('SKA1', { KTOPL: 'RPCA', SAKNR: nr, XBILK: type === 'P' ? '' : 'X', GVTYP: type === 'P' ? 'X' : '', KTOKS: ktoks, ERDAT: on, ERNAM: by, MCOD1: text.toUpperCase().slice(0, 25).trim() });
    db.insert('SKAT', { SPRAS: 'E', KTOPL: 'RPCA', SAKNR: nr, TXT20: text.slice(0, 20).trim(), TXT50: text.slice(0, 50), MCOD1: text.toUpperCase().slice(0, 25).trim() });
  }
  if (!secondary) for (const t of db.select('T001', bukrs ? { BUKRS: bukrs } : { KTOPL: 'RPCA' }, { order: 'BUKRS' })) if (!db.count('SKB1', { BUKRS: t.BUKRS, SAKNR: nr })) db.insert('SKB1', { BUKRS: t.BUKRS, SAKNR: nr, ERDAT: on, ERNAM: by, FSTAG: fstag, WAERS: waers || t.WAERS, MITKZ: mitkz, MWSKZ: mwskz, XOPVW: open ? 'X' : '', XKRES: 'X', XINTB: auto ? 'X' : '', ZUAWA: '001' });
  if (cost && !db.count('CSKB', { KOKRS: '1000', KSTAR: nr })) {
    db.insert('CSKA', { KTOPL: 'RPCA', KSTAR: nr, ERSDA: on, USNAM: by }); db.insert('CSKB', { KOKRS: '1000', KSTAR: nr, DATBI: '99991231', DATAB: DAY, KATYP: cost, ERSDA: on, USNAM: by });
    db.insert('CSKU', { SPRAS: 'E', KTOPL: 'RPCA', KSTAR: nr, KTEXT: text.slice(0, 20).trim(), LTEXT: text.slice(0, 40).trim(), MCTXT: text.toUpperCase().slice(0, 20).trim() });
  }
  return nr;
}
// Account determination, OBYC and similar. An existing row is replaced.
export function t030(sys, ktosl, { komok = '', bklas = '', bwmod = '0001', s, h = s }) {
  const key = { KTOPL: 'RPCA', KTOSL: ktosl, BWMOD: bwmod, KOMOK: komok, BKLAS: bklas }; sys.db.delete('T030', key); sys.db.insert('T030', { ...key, KONTS: acc(s), KONTH: acc(h) });
}
// A number range. years: one interval per year, e.g. ['2024','2025'].
export function range(sys, object, nr, from, to, { sub = '', years = ['0000'], level = 0, ext = '' } = {}) {
  const len = String(to).length; for (const y of years) if (!sys.db.count('NRIV', { OBJECT: object, SUBOBJECT: sub, NRRANGENR: nr, TOYEAR: y })) sys.db.insert('NRIV', { OBJECT: object, SUBOBJECT: sub, NRRANGENR: nr, TOYEAR: y, FROMNUMBER: pad(from, len), TONUMBER: String(to), NRLEVEL: pad(level, 20), EXTERNIND: ext });
  if (!sys.db.count('TNRO', { OBJECT: object })) sys.db.insert('TNRO', { OBJECT: object, YEARIND: years[0] !== '0000' ? 'X' : '', DOMLEN: 'CHAR10', PERCENTAGE: 10 });
}
export const has = (sys, table, where) => sys.db.count(table, where) > 0;
// Inserts rows unless the key is already there.
export function put(sys, table, ...rows) { const { keys } = sys.db.table(table); for (const r of rows) if (!sys.db.count(table, Object.fromEntries(keys.filter(k => k !== 'MANDT' && k !== 'CLIENT').map(k => [k, r[k] ?? ''])))) sys.db.insert(table, r); }
