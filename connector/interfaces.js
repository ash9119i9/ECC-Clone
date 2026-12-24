// Names, parameters, exceptions and structures of SAP's function modules (interfaces.json, written by fetch_interfaces.py), and how a value looks in such a structure.
import { readFileSync } from 'node:fs';
import { tables } from '../core/dictionary.js';

export class RfcError extends Error { constructor(key, message) { super(message); this.key = key; } }
export const raise = (key, message) => { throw new RfcError(key, message); };

const raw = JSON.parse(readFileSync(new URL('./interfaces.json', import.meta.url), 'utf8'));
// { NAME: { text, group, groupText, include, remote, p: [[class, name, type, default, 'X' if optional, text]], x: [[exception, text]] } }
export const FUNCTIONS = raw.functions;
const NUM = new Set(['CURR', 'QUAN', 'DEC', 'FLTP', 'INT1', 'INT2', 'INT4']);
const rowType = n => n === 'BAPIRETTAB' ? 'BAPIRET2' : n === 'RODPS_T_CONTEXT' ? 'RODPS_S_CONTEXT' : n.replace(/^RODPS_REPL_T_/, 'RODPS_REPL_S_'); // table types and their rows
const memo = new Map();
// A structure of a function module, or a table of the dictionary, in the shape of core/dictionary.js.
export function struct(name) {
  name = rowType(name); if (tables[name]) return tables[name]; const s = raw.structures[name]; if (!s) return;
  if (!memo.has(name)) { const fields = s.f.map(x => { const [n, elem, domain, type, len, dec, text, from] = x.split('|'); return { name: n, elem, domain, type, len: +len, dec: +dec, text, num: NUM.has(type), key: false, check: '', from }; });
    memo.set(name, { name, text: s.text, category: 'INTTAB', fields, keys: [], byName: Object.fromEntries(fields.map(f => [f.name, f])) }); }
  return memo.get(name);
}
export const isStructure = name => !tables[name] && Object.hasOwn(raw.structures, name);
// 'BAPIEKKO-PO_NUMBER' is a field, 'BAPIEKKO' a structure, 'ODQ_BOOLEAN' a data element that we only know by name.
export function typeOf(type) { const [s, f] = type.split('-'), t = struct(s); return f ? { field: t?.byName[f] } : t ? { struct: t } : {}; }
export const initial = f => f.num ? 0 : f.type === 'DATS' ? '00000000' : f.type === 'TIMS' ? '000000' : f.type === 'NUMC' ? '0'.repeat(f.len) : '';
export function value(f, v) {
  if (v === undefined || v === null || v === '') return initial(f);
  if (f.num) return f.type === 'FLTP' ? Number(v) : +Number(v).toFixed(f.dec); v = String(v);
  return f.type === 'NUMC' ? v.padStart(f.len, '0').slice(-f.len) : f.len ? v.slice(0, /RAW/.test(f.type) ? 2 * f.len : f.len).trimEnd() : v; // bytes stand as hex digits
}
export const complete = (s, row = {}) => { const o = {}; for (const f of s.fields) o[f.name] = value(f, row[f.name]); return o; };

// What the caller sends, checked by type. No conversion exit runs at an RFC: '100001' is not vendor 0000100001.
const given = (f, v, what) => {
  if (f.num) { const n = Number(v); if (v === '' || Number.isNaN(n)) raise('RFC_CONVERSION_FAILURE', `${what} is not a number`); return n; }
  const s = String(v ?? '').trimEnd(); if (f.len && s.length > f.len) raise('RFC_CONVERSION_FAILURE', `${what} has at most ${f.len} characters`);
  if (['NUMC', 'DATS', 'TIMS'].includes(f.type) && !/^\d*$/.test(s)) raise('RFC_CONVERSION_FAILURE', `${what} has digits only`);
  return f.type === 'NUMC' ? s.padStart(f.len, '0') : f.type === 'DATS' && s === '00000000' ? '' : s;
};
export function importing(name, sent) {
  const out = {};
  for (const [cls, p, type, def] of FUNCTIONS[name].p) {
    if (cls === 'E') continue; const t = typeOf(type), v = sent[p];
    const row = (r, what) => { const o = {}; for (const [k, x] of Object.entries(r)) { if (!t.struct) { o[k] = x; continue; } const f = t.struct.byName[k] ?? raise('RFC_INVALID_PARAMETER', `${what} has no field ${k}`); o[k] = given(f, x, `${what}-${k}`); } return o; };
    if (cls === 'T') out[p] = (v ?? []).map(r => row(r, p));
    else if (t.struct) { if (v !== undefined && (v === null || typeof v !== 'object')) raise('RFC_INVALID_PARAMETER', `${p} is a structure`); out[p] = row(v ?? {}, p); }
    else { const d = v ?? (/^'(.*)'$/.exec(def)?.[1] ?? (/^\d+$/.test(def) ? def : '')); out[p] = t.field ? (t.field.num && d === '' ? 0 : given(t.field, d, p)) : typeof d === 'string' ? d.trimEnd() : d; }
  }
  return out;
}
// Everything the interface names comes back, with initial values where there is nothing to say.
export function exporting(name, { E = {}, T = {} }) {
  const out = { EXPORTING: {}, TABLES: {} };
  for (const [cls, p, type] of FUNCTIONS[name].p) {
    if (cls === 'I') continue; const t = typeOf(type);
    if (cls === 'T') out.TABLES[p] = (T[p] ?? []).map(r => t.struct ? complete(t.struct, r) : r);
    else out.EXPORTING[p] = t.struct ? (Array.isArray(E[p]) ? E[p].map(r => complete(t.struct, r)) : complete(t.struct, E[p])) : t.field ? value(t.field, E[p]) : E[p] ?? '';
  }
  return out;
}
// A selection table (SIGN, OPTION, LOW, HIGH) as SQL. In a pattern * stands for any text, + for one character, # makes the next one literal.
const OP = { EQ: '=', NE: '<>', LT: '<', LE: '<=', GT: '>', GE: '>=' };
export function inRange(col, list, f, { low = 'LOW', high = 'HIGH' } = {}) {
  const args = [], yes = [], no = [], v = x => { args.push(f ? value(f, x) : x ?? ''); return '?'; };
  const pattern = x => { args.push(String(x ?? '').replace(/#(.)|([%_\\])|(\*)|(\+)/g, (m, esc, sql, any, one) => esc ? (/[%_\\]/.test(esc) ? '\\' + esc : esc) : sql ? '\\' + sql : any ? '%' : one ? '_' : m)); return `? ESCAPE '\\'`; };
  const sorted = [...list.filter(r => r.SIGN !== 'E'), ...list.filter(r => r.SIGN === 'E')];
  for (const r of sorted) {
    if (!/^[IE]$/.test(r.SIGN ?? '')) raise('SYSTEM_FAILURE', `A selection table has the sign "${r.SIGN ?? ''}" (SAPSQL_IN_ITAB_ILLEGAL_SIGN)`);
    const o = r.OPTION, a = r[low], b = r[high], s = OP[o] ? `${col} ${OP[o]} ${v(a)}` : o === 'BT' ? `${col} BETWEEN ${v(a)} AND ${v(b)}` : o === 'NB' ? `NOT ${col} BETWEEN ${v(a)} AND ${v(b)}` : o === 'CP' ? `${col} LIKE ${pattern(a)}` : o === 'NP' ? `NOT ${col} LIKE ${pattern(a)}` : raise('SYSTEM_FAILURE', `A selection table has the option "${o ?? ''}" (SAPSQL_IN_ITAB_ILLEGAL_OPTION)`);
    (r.SIGN === 'I' ? yes : no).push(s);
  }
  const sql = [yes.length && `(${yes.join(' OR ')})`, ...no.map(s => `NOT (${s})`)].filter(Boolean).join(' AND ');
  return { sql, args };
}
