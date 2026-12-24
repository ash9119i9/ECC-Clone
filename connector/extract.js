// Layer 1, the facts: copies whole tables to one JSON row per line, with a manifest that says exactly what was taken.
import { createHash } from 'node:crypto';
import { mkdirSync, openSync, writeSync, closeSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { masker } from './mask.js';
import { whereText } from './client.js';
import { FUNCTIONS, struct, typeOf } from './interfaces.js';
import { MAPS } from './bapi-maps.js';

// tables: names, or { name, where, fields }, or { odp: DATASOURCE, where, fields, mode }, or { bapi: NAME, calls: [importing, ...] } with one row { call, result } for each call. time: when the copy was taken, given by the caller. mask: { key, extra }, or false to switch masking off.
export async function extract(client, outDir, { tables, time, mask } = {}) {
  if (!tables?.length) throw new Error('Say which tables to extract');
  if (!time) throw new Error('Give the time of this extraction');
  const m = mask === false ? null : masker(mask ?? {}), done = [], failed = [];
  mkdirSync(outDir, { recursive: true });
  const infoOf = async t => { try { return await client.fieldInfo(t); } catch (e) { if (e.key === 'NOT_FOUND') return null; throw e; } };
  for (const x of tables) { const spec = typeof x === 'string' ? { name: x } : x; try { done.push(await (spec.odp ? source : spec.bapi ? bapi : one)(client, outDir, spec, m, time, infoOf)); } catch (e) { failed.push({ name: spec.name ?? spec.odp ?? spec.bapi, error: e.message }); } }
  if (failed.length) throw Object.assign(new Error(`Not extracted: ${failed.map(f => `${f.name} (${f.error})`).join('; ')}`), { done, failed });
  return done;
}

async function one(client, outDir, { name, where, fields }, m, time, infoOf) {
  const info = await client.fieldInfo(name), missing = await client.unreadable(name), filter = whereText(where);
  const list = fields ?? info.map(f => f.name).filter(n => !missing.some(u => u.field === n));
  const omitted = [...missing, ...info.filter(f => fields && !fields.includes(f.name) && !missing.some(u => u.field === f.name)).map(f => ({ field: f.name, reason: 'not asked for' }))];
  // STKZN decides if a vendor name is masked, so it must be there.
  if (m && name === 'LFA1' && !list.includes('STKZN')) throw new Error('LFA1 needs the field STKZN when masking is on');
  if (m && name === 'CDPOS' && !['TABNAME', 'FNAME'].every(f => list.includes(f))) throw new Error('CDPOS needs TABNAME and FNAME when masking is on');
  let expected; if (!filter) expected = await client.count(name); else { expected = 0; const k = info.find(f => f.key && f.type !== 'CLNT') ?? info[0]; for await (const _ of client.readTable(name, { fields: [k.name], where })) expected++; }

  const w = writer(outDir, name); try { for await (const r of client.readTable(name, { fields: list, where })) w.add(m ? await m.row(name, info, r, infoOf) : r); } catch (e) { w.drop(); throw e; }
  const { file, rows, bytes, sha256, keep } = w.end();
  if (rows !== expected) { w.drop(); throw new Error(`${rows} rows were read, but the system counts ${expected}`); }
  const manifest = { table: name, file, time, filter, fields: list.map(n => { const f = info.find(i => i.name === n); return { name: n, type: f.type, len: f.len, dec: f.dec, key: f.key }; }), omitted,
    masked: m ? m.fields(name, info).filter(f => list.includes(f)) : [], expected, countedBy: filter ? 'reading the keys with the same filter' : 'EM_GET_NUMBER_OF_ENTRIES', rows, bytes, sha256 };
  return keep(manifest);
}

// The file has its real name only when it is complete.
function writer(outDir, name) {
  const file = name.replaceAll('/', '#') + '.ndjson', path = join(outDir, file), tmp = path + '.partial', hash = createHash('sha256'), fd = openSync(tmp, 'w');
  let rows = 0, buf = '', bytes = 0, open = true;
  const flush = () => { const b = Buffer.from(buf); hash.update(b); let at = 0; while (at < b.length) at += writeSync(fd, b, at); bytes += b.length; buf = ''; }, close = () => { if (open) closeSync(fd); open = false; };
  return {
    add(r) { buf += JSON.stringify(r) + '\n'; rows++; if (buf.length > 1 << 20) flush(); }, drop() { close(); rmSync(tmp, { force: true }); },
    end() { flush(); close(); return { file, rows, bytes, sha256: hash.digest('hex'), keep(manifest) { renameSync(tmp, path); writeFileSync(path.replace(/ndjson$/, 'manifest.json'), JSON.stringify(manifest, null, 1) + '\n'); return manifest; } }; },
  };
}

// A DataSource. Master data has the field names of its table, and the medium text is the name. In all other sources the name of the field decides. Names of vendors stay only where the record says that the vendor is a company.
const MASTER = { '0VENDOR': 'LFA1', '0CUSTOMER': 'KNA1', '0COSTCENTER': 'CSKS' };
export function sourceKind(m, name, field) { const [, base, what] = /^(\w+?)_(ATTR|TEXT)$/.exec(name) ?? [], t = MASTER[base] ?? '', c = t && what === 'TEXT' && t !== 'CSKS' && /^TXT/.test(field) ? 'NAME1' : field; return { kind: m.kindOf(t, c, true), ifPerson: t === 'LFA1' && !m.kindOf(t, c, false) }; }
async function source(client, outDir, { odp: name, where, fields, mode = 'F', process }, m, time) {
  const info = await client.odpInfo(name), list = info.fields.filter(f => !fields || fields.includes(f.name)), kinds = m ? list.flatMap(f => { const { kind, ifPerson } = sourceKind(m, name, f.name); return kind ? [[f, kind, ifPerson]] : []; }) : [], company = list.some(f => f.name === 'STKZN');
  const w = writer(outDir, name); try { for await (const r of client.readOdp(name, { where, fields, mode, info, ...(process && { process }) })) { const keep = company && r.STKZN === ''; for (const [f, k, ifPerson] of kinds) if (!(ifPerson && keep)) r[f.name] = m.value(k, r[f.name], f.len); w.add(r); } } catch (e) { w.drop(); throw e; }
  const { file, rows, bytes, sha256, keep } = w.end();
  return keep({ dataSource: name, file, time, mode, filter: where ?? null, fields: list.map(({ name, type, len, dec }) => ({ name, type, len, dec })), omitted: info.fields.filter(f => !list.includes(f)).map(f => ({ field: f.name, reason: 'not asked for' })), masked: kinds.map(([f]) => f.name), expected: null, countedBy: 'nothing: the interface gives no count, only the mark of the last package', rows, bytes, sha256 });
}

// What to mask in a structure of a BAPI. bapi-maps.js knows the table field behind most fields. For the rest, such as the address of a one-time vendor, the name decides.
const NAMED = [['bank', /^(BANK_ACCT|IBAN|POBK_CURAC)$/], ['tax', /^(TAX_NO(_\d)?|VAT_REG_NO)$/], ['phone', /^(TELEPHONE\d?|TELEBOX|TELETEX|TELEX(_NO)?|TEL_NO|TEL1_\w+|FAX(_NUMBER|_NO|_EXTENS)?|\w+_PHONE)$/], ['mail', /^(E_MAIL|INTERNET|EMAIL_SRCH|R_MAIL)$/], ['name', /^(FIRSTNAME|LASTNAME|FULLNAME(_X)?|APPLICANT|PERSON_RESP|ORDERER_NA|REP_NAME|CC_NAME|NAME_LIST)$/]];
const structKinds = new Map();
function kindsOf(m, type) {
  const s = struct(type); if (!s) return []; if (!structKinds.has(type)) {
    const map = MAPS[s.name], at = f => { const x = map && new RegExp(`(?:^|\\s)${f}(?:=(\\S+))?(?=\\s|$)`).exec(map[1]); if (!x) return ['', '']; const b = (x[1] ?? f).replace(/^[\^~]/, '').split('@')[0]; return b.includes('-') ? b.split('-') : [map[0].split(' ')[0], b]; };
    structKinds.set(type, s.fields.map(f => [f, ...at(f.name)]));
  }
  const address = s.byName.STREET || s.name === 'BAPIORDERS';
  return structKinds.get(type).flatMap(([f, t, c]) => { const k = (t && m.kindOf(t, c, true)) || NAMED.find(([, r]) => r.test(f.name))?.[0] || (address && /^(NAME(_\d)?|STREET)$/.test(f.name) ? 'name' : undefined); return k && !f.num ? [[f, k]] : []; });
}
function maskBapi(m, name, values, seen) {
  const type = new Map(FUNCTIONS[name].p.map(([, p, t]) => [p, t])), out = {};
  for (const [p, v] of Object.entries(values)) {
    const t = type.get(p); if (!t || p === 'messages') { out[p] = v; continue; } const { field } = typeOf(t);
    if (field) { const k = kindsOf(m, t.split('-')[0]).find(([f]) => f.name === field.name)?.[1]; out[p] = k ? m.value(k, v, field.len) : v; continue; }
    const kinds = kindsOf(m, t), row = r => { const o = { ...r }; for (const [f, k] of kinds) if (o[f.name]) { o[f.name] = m.value(k, o[f.name], f.len); seen.add(`${p}-${f.name}`); } return o; }; out[p] = Array.isArray(v) ? v.map(row) : v && typeof v === 'object' ? row(v) : v;
  }
  return out;
}
async function bapi(client, outDir, { bapi: name, calls }, m, time) {
  if (!calls?.length) throw new Error('Say with which values to call it: calls: [{ ... }]'); if (m && !Object.hasOwn(FUNCTIONS, name)) throw new Error('the interface is not in interfaces.json, so nobody knows what to mask');
  const w = writer(outDir, name), seen = new Set(); let errors = 0;
  try { for (const importing of calls) { const r = await client.bapi(name, importing, { check: false }); if (r.messages.some(x => 'EA'.includes(x.type) && x.type)) errors++; w.add(m ? { call: maskBapi(m, name, importing, seen), result: maskBapi(m, name, r, seen) } : { call: importing, result: r }); } } catch (e) { w.drop(); throw e; }
  const { file, rows, bytes, sha256, keep } = w.end();
  return keep({ function: name, file, time, filter: null, omitted: [], masked: [...seen].sort(), expected: calls.length, countedBy: 'one row for each call', errors, rows, bytes, sha256 });
}
