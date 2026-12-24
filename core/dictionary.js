// The ABAP dictionary: which tables exist and what each field may hold. tables.json, more-tables.json, third-tables.json and fourth-tables.json are SAP's tables, technical.json those of workflow, repository and system administration, generated.json holds tables SAP generates per company (profitability analysis: CE1..., CE4...),
// custom.json is the company's own part: Z tables, and own fields at the end of SAP's tables.
import { readFileSync } from 'node:fs';
const file = n => JSON.parse(readFileSync(new URL('../dictionary/' + n, import.meta.url)));
export const custom = file('custom.json');
export const raw = { ...file('extractor-tables.json'), ...file('fourth-tables.json'), ...file('technical.json'), ...file('third-tables.json'), ...file('generated.json'), ...file('more-tables.json'), ...file('tables.json'), ...custom.tables }, extra = file('supplement.json').fields;
for (const [t, fs] of Object.entries(extra)) for (const f of fs) if (!raw[t].fields.some(x => x.name === f.name)) raw[t].fields.push(f);
// fifth-fields.json: standard and industry fields that the first source leaves out, from a second one (fetch_fields.py). Each stands behind the field that it follows in SAP.
for (const [t, fs] of Object.entries(file('fifth-fields.json'))) for (const { after, ...f } of fs) if (!raw[t].fields.some(x => x.name === f.name)) raw[t].fields.splice(raw[t].fields.findIndex(x => x.name === after) + 1 || raw[t].fields.length, 0, f);
for (const x of Object.values(custom.structures)) raw[x.table].fields.push(...x.fields);
const NUM = new Set(['CURR', 'QUAN', 'DEC', 'INT1', 'INT2', 'INT4', 'FLTP', 'PREC']);

export const tables = {};
for (const [name, t] of Object.entries(raw)) {
  // Raw fields are left out, except in a key (written as hex digits, two for each byte) and the packed texts of clusters. The people of a leave request (areas/approvals/other/leave.js) are raw identifiers too, and its note is a long text.
  const fields = t.fields.filter(f => f.key && f.type === 'RAW' || !['RAW', 'LRAW', 'LCHR', 'RSTR', 'STRG'].includes(f.type) || ['CLUSTD', 'SDATA', 'KNBLK'].includes(f.name) || /^PTREQ_(HEADER|ITEMS|NOTICE)$/.test(name))
    .map(f => ({ ...f, num: NUM.has(f.type) }));
  tables[name] = { name, text: t.text, category: t.category, delivery: t.delivery, ...(t.by && { by: t.by, documented: t.documented }), fields, keys: fields.filter(f => f.key).map(f => f.name), byName: Object.fromEntries(fields.map(f => [f.name, f])) };
}

export const initial = f => f.num ? 0 : f.type === 'DATS' ? '00000000' : f.type === 'TIMS' ? '000000' : f.type === 'NUMC' ? '0'.repeat(f.len) : '';

// Turns one value into what SAP would store, or throws. Nothing is cut off quietly.
export function convert(table, f, v) {
  if (v === undefined || v === null || v === '') return initial(f);
  if (f.num) {
    const n = Number(v);
    if (!Number.isFinite(n)) throw new Error(`${table}-${f.name}: "${v}" is not a number`);
    if (f.type === 'FLTP') return n;
    const r = Number(n.toFixed(f.dec));
    if (Math.abs(r - n) > 1e-6) throw new Error(`${table}-${f.name}: ${v} has more than ${f.dec} decimals`);
    if (!f.type.startsWith('INT') && Math.abs(r) >= 10 ** (f.len - f.dec)) throw new Error(`${table}-${f.name}: ${v} does not fit ${f.len},${f.dec}`);
    return r;
  }
  let s = String(v);
  if (f.type === 'NUMC') { if (!/^\d*$/.test(s)) throw new Error(`${table}-${f.name}: "${s}" is not NUMC`); s = s.padStart(f.len, '0'); }
  if (f.type === 'DATS' && !/^\d{8}$/.test(s)) throw new Error(`${table}-${f.name}: "${s}" is not a date YYYYMMDD`);
  if (f.type === 'TIMS' && !/^\d{6}$/.test(s)) throw new Error(`${table}-${f.name}: "${s}" is not a time HHMMSS`);
  if (f.len && s.length > (f.type === 'RAW' ? 2 * f.len : f.len) && f.type !== 'LRAW') throw new Error(`${table}-${f.name}: "${s}" is longer than ${f.len}`);
  return s.trimEnd();
}
