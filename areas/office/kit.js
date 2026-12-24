// Small helpers for the everyday transactions.
import { pad } from '../../core/util.js';
export const END = '99991231', BLANK = '00000000';
export const need = (ctx, p, ...names) => { for (const n of names) if (p[n] === undefined || p[n] === '' || (Array.isArray(p[n]) && !p[n].length)) ctx.error('00', '055', 'Fill in all required entry fields'); };
export const upper = o => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k.toUpperCase(), v]));
// The key of a row as CDPOS keeps it: client and key fields, each as long as the field.
export const keyOf = (db, table, row) => { const t = db.table(table); return t.keys.map(k => String(k === 'MANDT' || k === 'CLIENT' ? db.mandt : row[k] ?? '').padEnd(t.byName[k].len)).join('').trimEnd(); };
// Inserts a row and remembers it for the change document.
export function add(ctx, cls, id, table, row) { ctx.db.insert(table, row); ctx.changeDoc(cls, id, [{ tab: table, key: keyOf(ctx.db, table, row), field: 'KEY', ind: 'I' }]); return row; }
export function remove(ctx, cls, id, table, row) { const { db } = ctx, k = Object.fromEntries(db.table(table).keys.filter(k => k !== 'MANDT').map(k => [k, row[k]])); db.delete(table, k); ctx.changeDoc(cls, id, [{ tab: table, key: keyOf(db, table, row), field: 'KEY', ind: 'D' }]); }
// The highest number used so far, for things whose numbers have no range here. extra: more conditions
export const highest = (db, table, field, where = '') => db.query(`SELECT MAX("${field}") n FROM "${table}" ${where}`)[0].n || 0;
export const plus1 = (n, len) => pad(BigInt(n || 0) + 1n, len);
export const caps = (s, n) => String(s || '').toUpperCase().slice(0, n).trim();
