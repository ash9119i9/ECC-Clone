// The only door to ECC for the intelligence layer. It hides the limits of the RFC interface, and it knows nothing about what is behind the transport.
import { isSecret } from './auth.js';
import { packedCandidates } from './format.js';

export class LocalTransport {
  constructor(rfc) { this.rfc = rfc; }
  async call(name, importing) { return this.rfc.call(name, importing); }
  async file(name) { return this.rfc.file(name); }
}
export class HttpTransport {
  constructor(url = 'http://127.0.0.1:4700') { this.url = url.replace(/\/$/, ''); }
  async #get(path, init) {
    const r = await fetch(this.url + path, init), b = await r.json();
    if (b.error) throw Object.assign(new Error(b.error.message), { key: b.error.key });
    return b;
  }
  call(name, importing = {}) { return this.#get('/rfc', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ function: name, importing }) }); }
  file(name) { return this.#get(`/file/${encodeURIComponent(name)}`); }
}

const WA = 512, LINE = 72;
const NUM = new Set(['P', 'b', 's', 'F']), isNum = f => NUM.has(f.inttype) || f.type === 'INT4';
export const literal = v => typeof v === 'number' ? (Number.isInteger(v) ? String(v) : `'${v}'`) : `'${String(v).replaceAll("'", "''") || ' '}'`;

// Cuts a condition into lines of at most 72 characters, only between words and never inside a text.
export function toOptions(cond) {
  const lines = [], word = /'(?:[^']|'')*'|[^\s']+/g; let cur = '';
  if (cond.replace(word, '').trim()) throw new Error(`A quote is not closed in: ${cond}`);
  for (const w of cond.match(word) ?? []) {
    if (w.length > LINE) throw new Error(`This value is too long for one OPTIONS line (${LINE}): ${w}`);
    if (cur && cur.length + 1 + w.length > LINE) { lines.push(cur); cur = w; } else cur = cur ? `${cur} ${w}` : w;
  }
  if (cur) lines.push(cur);
  return lines.map(TEXT => ({ TEXT }));
}
// where: ABAP text, a list of ABAP texts (all must hold), or { FIELD: value | [values] | { op, v } | { between: [a, b] } }.
export function whereText(w) {
  if (!w) return ''; if (typeof w === 'string') return w.trim(); if (Array.isArray(w)) return w.filter(Boolean).map(x => `( ${x} )`).join(' AND ');
  return Object.entries(w).map(([f, v]) => {
    if (Array.isArray(v)) { if (!v.length) throw new Error(`${f}: the list is empty`); return `${f} IN ( ${v.map(literal).join(' , ')} )`; }
    if (v && typeof v === 'object') return v.between ? `${f} BETWEEN ${literal(v.between[0])} AND ${literal(v.between[1])}` : `${f} ${v.op} ${literal(v.v)}`;
    return `${f} = ${literal(v)}`;
  }).join(' AND ');
}
const and = (...c) => c.filter(Boolean).map(x => `( ${x} )`).join(' AND ');

// Key ranges. A bound is a list of values for the first key fields. "after" means > bound, "upto" means <= bound: together they cover every row once.
const side = (keys, b, op, lastOp) => { let s = ''; for (let i = b.length - 1; i >= 0; i--) { const k = keys[i].name, v = literal(b[i]); s = i === b.length - 1 ? `${k} ${lastOp} ${v}` : `${k} ${op} ${v} OR ${k} = ${v} AND ( ${s} )`; } return s; };
function rangeText(keys, lo, hi) {
  const c = []; let n = 0; // equal leading fields become a plain "=", so the database can use its index
  if (lo && hi) while (n < Math.min(lo.length, hi.length) - 1 && lo[n] === hi[n]) { c.push(`${keys[n].name} = ${literal(lo[n])}`); n++; }
  const rest = keys.slice(n), a = lo?.slice(n), b = hi?.slice(n);
  if (a) { if (a.length > 1) c.push(`${rest[0].name} >= ${literal(a[0])}`); c.push(a.length > 1 ? `( ${side(rest, a, '>', '>')} )` : side(rest, a, '>', '>')); }
  if (b) { if (b.length > 1) c.push(`${rest[0].name} <= ${literal(b[0])}`); c.push(b.length > 1 ? `( ${side(rest, b, '<', '<=')} )` : side(rest, b, '<', '<=')); }
  return c.join(' AND ');
}
const cmp = (a, b) => { for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1; return 0; };

export class EccClient {
  // pageSize: rows per call. dates: 'sap' keeps YYYYMMDD (sorts and compares as text), 'iso' gives YYYY-MM-DD and null for an empty date.
  constructor(transport, { pageSize = 5000, dates = 'sap' } = {}) { Object.assign(this, { transport, pageSize, dates }); this.infos = new Map(); this.calls = 0; }
  call(name, importing) { this.calls++; return this.transport.call(name, importing); }
  async ping() { await this.call('RFC_PING', {}); return true; }
  async systemInfo() { return (await this.call('RFC_SYSTEM_INFO', {})).EXPORTING.RFCSI_EXPORT; }

  async fieldInfo(name) {
    if (!this.infos.has(name)) {
      const r = await this.call('DDIF_FIELDINFO_GET', { TABNAME: name });
      this.infos.set(name, r.TABLES.DFIES_TAB.map(f => ({ name: f.FIELDNAME, key: f.KEYFLAG === 'X', type: f.DATATYPE, inttype: f.INTTYPE, len: +f.LENG, dec: +f.DECIMALS, text: f.FIELDTEXT, element: f.ROLLNAME, domain: f.DOMNAME, check: f.CHECKTABLE })));
    }
    return this.infos.get(name);
  }
  // Fields that this interface can't give, with the reason. Nothing is left out quietly: extract.js writes them in the manifest.
  async unreadable(name) {
    const info = await this.fieldInfo(name), kw = this.#keys(info).reduce((s, f) => s + f.len, 0);
    return info.map(f => ({ field: f.name, reason: isSecret(name, f.name) ? 'password data' : f.inttype === 'X' && f.type !== 'INT4' ? 'binary' : f.key ? '' : f.len > WA ? 'longer than 512 characters' : f.len + kw > WA ? 'does not fit in 512 characters together with the key' : '' })).filter(f => f.reason);
  }
  #keys(info) { const k = info.filter(f => f.key), rest = k.filter(f => f.type !== 'CLNT'); return rest.length ? rest : k; }

  async count(name) {
    const n = Number((await this.call('EM_GET_NUMBER_OF_ENTRIES', { IT_TABLES: [{ TABNAME: name }] })).TABLES.IT_TABLES[0]?.TABROWS);
    if (!(n >= 0)) throw new Error(`The system gives no row count for ${name}`); return n;
  }

  async #fetch(name, fields, cond, max = 0) {
    const { TABLES: T } = await this.call('RFC_READ_TABLE', { QUERY_TABLE: name, ROWCOUNT: max, OPTIONS: toOptions(cond), FIELDS: fields.map(f => ({ FIELDNAME: f.name })) });
    const at = T.FIELDS.map(f => [+f.OFFSET, +f.OFFSET + +f.LENGTH]), get = fields.map((f, i) => this.#decoder(name, f, at[i]));
    const rows = T.DATA.map(({ WA: s }) => get.map(g => g(s)));
    for (const [c, f] of fields.entries()) if (f.key && isNum(f)) for (const r of rows) if (r[c]?.cut) r[c] = await this.#keyValue(name, f, r[c].cut);
    return rows;
  }
  // A key that was cut, such as a time stamp with 21 digits: ask which of the possible values is there, halving the list each time.
  async #keyValue(name, f, cell) {
    const known = (this.keys ??= new Map()), id = `${name}|${f.name}|${cell}`; if (known.has(id)) return known.get(id);
    const there = async l => (await this.call('RFC_READ_TABLE', { QUERY_TABLE: name, OPTIONS: toOptions(`${f.name} BETWEEN '${l[0].toFixed(f.dec)}' AND '${l.at(-1).toFixed(f.dec)}'`), FIELDS: [{ FIELDNAME: f.name }] })).TABLES.DATA.some(d => d.WA.padEnd(f.len) === cell);
    let list = [packedCandidates(cell, f.len, f.dec).sort((a, b) => a - b)]; while (list.some(l => l.length > 1)) { const next = []; for (const l of list) for (const h of l.length > 1 ? [l.slice(0, l.length >> 1), l.slice(l.length >> 1)] : [l]) if (h.length === l.length || await there(h)) next.push(h); list = next; }
    if (list.length !== 1) throw new Error(`${name}-${f.name}: "${cell}" can't be read`); known.set(id, list[0][0]); return list[0][0];
  }
  #decoder(name, f, [a, b]) {
    if (!isNum(f)) { const iso = f.inttype === 'D' && this.dates === 'iso'; return s => { const v = s.slice(a, b).trimEnd(); return !iso ? v : /^(0*|)$/.test(v) ? null : `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6)}`; }; }
    return s => {
      const v = s.slice(a, b).trim(); if (v[0] === '*') return { cut: s.slice(a, b).padEnd(b - a) };
      const t = v.endsWith('-') ? '-' + v.slice(0, -1) : v, n = Number(t);
      if (t === '' || Number.isNaN(n)) throw new Error(`${name}-${f.name}: "${v}" is not a number`);
      return f.inttype !== 'F' && t.replace(/\D/g, '').length > 15 ? t : n; // too many digits for a number: stays text
    };
  }

  async *readTable(name, { fields, where, maxRows = Infinity } = {}) {
    if (!(maxRows > 0)) return;
    const info = await this.fieldInfo(name), by = new Map(info.map(f => [f.name, f])), keys = this.#keys(info), bad = new Map((await this.unreadable(name)).map(u => [u.field, u.reason]));
    const want = (fields ?? info.map(f => f.name).filter(n => !bad.has(n))).map(n => { if (!by.has(n)) throw new Error(`${name} has no field ${n}`); if (bad.has(n)) throw new Error(`${name}-${n} can't be read: ${bad.get(n)}`); return by.get(n); });
    if (!keys.length) throw new Error(`${name} has no key, so it can't be read safely in parts`);
    const kw = keys.reduce((s, f) => s + f.len, 0), slices = [[...keys]]; let left = WA - kw;
    for (const f of want) if (!keys.includes(f)) { if (f.len > left) { slices.push([...keys]); left = WA - kw; } slices.at(-1).push(f); left -= f.len; }
    const base = whereText(where), nk = keys.length, single = slices.length === 1;
    const pos = want.map(f => { for (let s = 0; s < slices.length; s++) { const i = slices[s].indexOf(f); if (i >= 0) return [s, i]; } });
    const id = r => r.slice(0, nk).join('\u0001'), raw = r => r.slice(0, nk).map((v, i) => keys[i].inttype === 'D' && this.dates === 'iso' ? (v ?? '0000-00-00').replaceAll('-', '') : v);
    let page = Math.min(this.pageSize, Math.max(maxRows, 1)), sent = 0;

    // The module promises no order, so "skip the first n rows" can miss or repeat rows. Instead every range of keys is read whole:
    // ask for one row more than a page, and if it comes, cut the range in two at a key that was seen.
    const todo = [{ lo: null, hi: null, probe: true }];
    while (todo.length) {
      const { lo, hi, probe } = todo.pop(), cond = and(base, rangeText(keys, lo, hi)), narrow = probe && !single;
      let first = await this.#fetch(name, narrow ? keys : slices[0], cond, page + 1);
      if (first.length > page) {
        const m = this.#split(keys, first.map(raw));
        if (!m) { if (page > 2e5) throw new Error(`${name}: too many rows share the same first 60 characters of the key`); page *= 4; todo.push({ lo, hi, probe }); continue; }
        todo.push({ lo: m, hi, probe: true }, { lo, hi: m, probe: false }); continue;
      }
      if (!first.length) continue;
      if (narrow) first = await this.#fetch(name, slices[0], cond);
      if (first.some((r, i) => i && cmp(raw(first[i - 1]), raw(r)) > 0)) first.sort((x, y) => cmp(raw(x), raw(y))); // so the same data always gives the same file
      const parts = [first]; let order; // each part repeats the key, and rows are joined by it
      for (const s of slices.slice(1)) {
        let p = await this.#fetch(name, s, cond);
        if (p.length !== first.length) throw new Error(`${name} changed while it was read. Read it again, best from a system copy that nobody uses`);
        if (p.some((r, i) => id(r) !== id(first[i]))) { order = new Map(p.map(r => [id(r), r])); p = first.map(r => order.get(id(r)) ?? (() => { throw new Error(`${name} changed while it was read`); })()); }
        parts.push(p);
      }
      for (let s = 0; s < slices.length; s++) await this.#repair(name, keys, slices[s], parts[s], cond, raw, id);
      for (let i = 0; i < first.length; i++) {
        const o = {}; for (let j = 0; j < want.length; j++) o[want[j].name] = parts[pos[j][0]][i][pos[j][1]];
        yield o; if (++sent >= maxRows) return;
      }
    }
  }
  #split(keys, rows) {
    // Values of 60 characters or more don't fit on one OPTIONS line, so a bound may be the start of a value.
    const short = r => { const out = []; for (const v of r) { const t = String(v); if (literal(t).length > 62) { let n = 60; while (literal(t.slice(0, n)).length > 62) n--; out.push(t.slice(0, n).trimEnd()); break; } out.push(v); } return out; };
    let sorted = true; for (let i = 1; sorted && i < rows.length; i++) sorted = cmp(rows[i - 1], rows[i]) <= 0;
    const s = sorted ? rows : [...rows].sort(cmp), start = sorted ? s.length - 2 : s.length >> 1;
    for (let d = 0; d < s.length; d++) for (const i of d ? [start - d, start + d] : [start]) if (i >= 0 && i < s.length - 1) {
      const m = short(s[i]); if (cmp(s[0], m) <= 0 && cmp(s.at(-1), m) > 0) return m;
    }
    return null;
  }
  // A number that was cut to "*..." is found again by asking the database which of the possible values the row has.
  async #repair(name, keys, fields, rows, cond, raw, id) {
    for (let c = keys.length; c < fields.length; c++) {
      const f = fields[c], cut = rows.filter(r => r[c]?.cut); if (!cut.length) continue;
      const memo = new Map(), cand = new Map(cut.map(r => { const k = r[c].cut; if (!memo.has(k)) memo.set(k, packedCandidates(k, f.len, f.dec)); return [id(r), memo.get(k)]; }));
      for (const r of cut) if (!cand.get(id(r)).length) throw new Error(`${name}-${f.name}: "${r[c].cut}" can't be read`);
      const text = v => `'${v.toFixed(f.dec)}'`;
      const solve = async set => {
        const open = set.filter(r => cand.get(id(r)).length > 1); if (!open.length) return;
        const values = [...new Set(open.flatMap(r => cand.get(id(r))))].sort((a, b) => a - b), mid = values[(values.length - 1) >> 1], low = [], high = [];
        const hit = new Set((await this.#fetch(name, keys, and(cond, `${f.name} BETWEEN ${text(values[0])} AND ${text(mid)}`))).map(id));
        for (const r of open) { const h = hit.has(id(r)); cand.set(id(r), cand.get(id(r)).filter(x => (x <= mid) === h)); (h ? low : high).push(r); }
        await solve(low); await solve(high);
      };
      await solve(cut);
      for (const r of cut) r[c] = cand.get(id(r))[0];
    }
  }

  async readProgram(name) {
    const r = await this.call('RPY_PROGRAM_READ', { PROGRAM_NAME: name, WITH_LOWERCASE: 'X' }), p = r.EXPORTING.PROG_INF;
    return { name, title: r.TABLES.TEXTELEMENTS.find(t => t.ID === 'R')?.ENTRY ?? '', type: p.PROG_TYPE, createdBy: p.CREAT_USER, createdOn: p.CREAT_DATE, changedBy: p.MOD_USER, changedOn: p.MOD_DATE, includes: r.TABLES.INCLUDE_TAB.map(i => i.INCLNAME), lines: r.TABLES.SOURCE_EXTENDED.map(l => l.LINE) };
  }

  // Interface and source of a function module, straight from its name.
  async readFunction(name) {
    const { EXPORTING: e, TABLES: t } = await this.call('RPY_FUNCTIONMODULE_READ_NEW', { FUNCTIONNAME: name }), list = l => l.map(p => ({ name: p.PARAMETER, type: p.TYP || p.DBFIELD || p.DBSTRUCT || '', optional: p.OPTIONAL === 'X', default: p.DEFAULT || '' }));
    return { name, title: e.SHORT_TEXT, group: e.FUNCTION_POOL, remote: e.REMOTE_CALL === 'R', importing: list(t.IMPORT_PARAMETER), exporting: list(t.EXPORT_PARAMETER), changing: list(t.CHANGING_PARAMETER), tables: list(t.TABLES_PARAMETER), exceptions: t.EXCEPTION_LIST.map(x => x.EXCEPTION), lines: e.NEW_SOURCE };
  }
  // A class: its sections and one include for each method. TMDIR says which method is in which include.
  async readClass(name) {
    const pool = name.padEnd(30, '='), methods = []; for await (const m of this.readTable('TMDIR', { where: { CLASSNAME: name } })) if (m.METHODNAME) methods.push(m);
    const sections = []; for (const x of ['CU', 'CO', 'CI']) sections.push(...(await this.readProgram(pool + x)).lines);
    const out = []; for (const m of methods.sort((a, b) => a.METHODINDX - b.METHODINDX)) out.push({ method: m.METHODNAME, include: `${pool}CM${Number(m.METHODINDX).toString(36).toUpperCase().padStart(3, '0')}` });
    for (const m of out) m.lines = (await this.readProgram(m.include)).lines; return { name, sections, methods: out };
  }
  // keys: { object, name, id, language }. Gives one text for each key, null where there is none.
  async readTexts(keys) {
    const out = []; for (let i = 0; i < keys.length; i += 200) {
      const part = keys.slice(i, i + 200), { TABLES: T } = await this.call('RFC_READ_TEXT', { TEXT_LINES: part.map(k => ({ TDOBJECT: k.object, TDNAME: k.name, TDID: k.id, TDSPRAS: k.language ?? 'E' })) }), by = new Map(), id = (...k) => k.join('|');
      for (const l of T.TEXT_LINES) { const k = id(l.TDOBJECT, l.TDNAME, l.TDID, l.TDSPRAS), old = by.get(k); by.set(k, old === undefined ? l.TDLINE : old + (['', '='].includes(l.TDFORMAT.trim()) ? (l.TDFORMAT.trim() ? '' : ' ') : '\n') + l.TDLINE); }
      out.push(...part.map(k => by.get(id(k.object, k.name, k.id, k.language ?? 'E')) ?? null));
    }
    return out;
  }

  // A BAPI. Gives its structures and tables by name, and the messages of RETURN in one form: { type, id, number, text }. A message of type E or A becomes an exception, unless check is false.
  // Keys are internal: vendor 0000100001. No password data, whatever the system sends.
  async bapi(name, importing = {}, { check = true } = {}) {
    const { EXPORTING, TABLES } = await this.call(name, importing), out = { ...EXPORTING, ...TABLES }, { RETURN: r = [] } = out; delete out.RETURN;
    for (const s of Object.values(EXPORTING)) if (s && typeof s === 'object') for (const f of ['BCODE', 'PASSCODE', 'BAPIPWD', 'PWDSALTEDHASH']) delete s[f];
    out.messages = [r].flat().filter(m => m.TYPE || m.MESSAGE).map(m => ({ type: m.TYPE, id: (m.ID || m.CODE?.slice(0, -3) || '').trim(), number: m.NUMBER ?? m.CODE?.slice(-3), text: m.MESSAGE }));
    const bad = check && out.messages.filter(m => 'EA'.includes(m.type)); if (bad?.length) throw Object.assign(new Error(`${name}: ${bad.map(m => m.text).join(' ')}`), { key: 'BAPI_ERROR', messages: out.messages });
    return out;
  }

  // DataSources through the ODP interface (RODPS_REPL_*). SAP permits it to its own programs only, see README.md.
  async #odp(name, importing) {
    const { EXPORTING: e, TABLES: t } = await this.call(`RODPS_REPL_${name}`, importing), bad = (t.ET_RETURN ?? []).filter(m => 'EA'.includes(m.TYPE) && m.TYPE);
    if (bad.length) throw Object.assign(new Error(bad.map(m => m.MESSAGE).join(' ')), { key: 'ODP_ERROR', number: bad[0].NUMBER }); return { ...e, ...t };
  }
  async odpList(pattern = '') { return (await this.#odp('ODP_GET_LIST', { I_SUBSCRIBER_TYPE: 'RFC', I_CONTEXT: 'SAPI', I_SEARCH_PATTERN: pattern })).ET_NODES.map(n => ({ name: n.NODENAME, text: n.DESCRIPTION, kind: { F: 'transactions', P: 'attributes', T: 'texts' }[n.SEMANTICS] ?? n.SEMANTICS })); }
  async odpInfo(name) {
    const d = await this.#odp('ODP_GET_DETAIL', { I_SUBSCRIBER_TYPE: 'RFC', I_CONTEXT: 'SAPI', I_ODPNAME: name });
    return { name, delta: d.E_SUPPORTS_DELTA === 'X', fields: d.ET_FIELDS.map(f => ({ name: f.NAME, type: f.TYPE, len: +f.LENGTH, dec: +f.DECIMALS, width: +f.OUTPUTLENG, selectable: f.SEL_EQUAL === 'X', text: f.DESCRIPTION })) };
  }
  // mode F: everything, D: what is new since the last time this process asked (the first time everything), R: the last delta again.
  // where: { FIELD: value | [values] | { between: [a, b] } | { like: 'A*' } }, only for selectable fields. The delta counts as fetched when the last row was taken. If the reader stops before, the next D gives the same rows again.
  async *readOdp(name, { mode = 'F', fields, where = {}, process = 'DEFAULT', subscriber = 'ECC_CLIENT', info } = {}) {
    info ??= await this.odpInfo(name); const by = new Map(info.fields.map(f => [f.name, f])), list = fields ? info.fields.filter(f => fields.includes(f.name)) : info.fields; for (const f of fields ?? []) if (!by.has(f)) throw new Error(`${name} has no field ${f}`);
    const IT_SELECT = Object.entries(where).flatMap(([FIELDNAME, v]) => (Array.isArray(v) ? v : [v]).map(x => ({ FIELDNAME, SIGN: 'I', ...(x?.between ? { OPT: 'BT', LOW: String(x.between[0]), HIGH: String(x.between[1]) } : x?.like ? { OPT: 'CP', LOW: x.like } : { OPT: 'EQ', LOW: String(x) }) })));
    const { E_POINTER: I_POINTER } = await this.#odp('ODP_OPEN', { I_SUBSCRIBER_TYPE: 'RFC', I_SUBSCRIBER_NAME: subscriber, I_SUBSCRIBER_PROCESS: process, I_CONTEXT: 'SAPI', I_ODPNAME: name, I_EXTRACTION_MODE: mode, I_EXPLICIT_CLOSE: 'X', IT_SELECT, IT_PROJECTION: fields ? list.map(f => ({ FIELDNAME: f.name })) : [] });
    let at = 0; const cut = list.map(f => [f, at, at += f.width]), size = at; let done = false;
    const read = s => { if (s.length !== size) throw new Error(`${name}: a record has ${s.length} characters, not ${size}`); const o = {}; for (const [f, a, b] of cut) o[f.name] = this.#odpValue(name, f, s.slice(a, b)); return o; };
    try {
      for (let parts = [], last = false; !last;) {
        const p = await this.#odp('ODP_FETCH', { I_POINTER }); last = p.E_NO_MORE_DATA === 'X';
        for (const d of p.ET_DATA) { parts.push(Buffer.isBuffer(d.DATA) ? d.DATA : Buffer.from(d.DATA, 'hex')); if (d.CONTINUATION === 'X') continue; yield read(Buffer.concat(parts).toString('utf8')); parts = []; }
        if (last && parts.length) throw new Error(`${name}: the last record is not complete`);
      }
      done = true;
    } finally { await this.#odp('ODP_CLOSE', { I_POINTER, I_SUBSCRIBER_FAILED: done ? '' : 'X' }); }
  }
  async odpReset(name, { process = 'DEFAULT', subscriber = 'ECC_CLIENT' } = {}) { await this.#odp('ODP_RESET', { I_SUBSCRIBER_TYPE: 'RFC', I_SUBSCRIBER_NAME: subscriber, I_SUBSCRIBER_PROCESS: process, I_CONTEXT: 'SAPI', I_ODPNAME: name }); }
  #odpValue(name, f, s) {
    if (/^(CURR|QUAN|DEC|INT\d|FLTP)$/.test(f.type)) { const v = s.trim(), t = v.endsWith('-') ? '-' + v.slice(0, -1) : v, n = Number(t); if (t === '' || Number.isNaN(n)) throw new Error(`${name}-${f.name}: "${v}" is not a number`); return t.replace(/\D/g, '').length > 15 && !Number.isSafeInteger(n * 10 ** f.dec) ? t : n; }
    const v = s.trimEnd(); return f.type === 'DATS' && this.dates === 'iso' ? /^(0*|)$/.test(v) ? null : `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6)}` : v;
  }

  // What changed. Only tables whose fields are marked for change documents write them; README.md has the list. since and to are days, both included.
  async *changes(objectClass, since, { to = '99991231', table } = {}) {
    const heads = []; for await (const h of this.readTable('CDHDR', { where: { OBJECTCLAS: objectClass, UDATE: { between: [since, to] } } })) heads.push(h);
    for (let i = 0; i < heads.length; i += 100) {
      const part = heads.slice(i, i + 100), by = new Map(part.map(h => [`${h.OBJECTID}|${h.CHANGENR}`, []]));
      for await (const p of this.readTable('CDPOS', { where: { OBJECTCLAS: objectClass, CHANGENR: part.map(h => h.CHANGENR), ...(table && { TABNAME: table }) } })) by.get(`${p.OBJECTID}|${p.CHANGENR}`)?.push({ table: p.TABNAME, key: p.TABKEY, field: p.FNAME, kind: p.CHNGIND, old: p.VALUE_OLD, new: p.VALUE_NEW });
      for (const h of part) yield { objectClass, id: h.OBJECTID, number: h.CHANGENR, date: h.UDATE, time: h.UTIME, user: h.USERNAME, transaction: h.TCODE, changes: by.get(`${h.OBJECTID}|${h.CHANGENR}`) };
    }
  }
  // Change pointers that no job has turned into IDocs yet. Reading doesn't mark them as done: that would be writing.
  changePointers(messageType) { return this.readTable('BDCP2', { where: { MESTYPE: messageType, PROCESS: '' } }); }

  // One IDoc with all its segments. RFC_READ_TABLE can't give EDID4-SDATA, it is longer than 512 characters.
  async readIdoc(number) {
    const k = { DOCUMENT_NUMBER: String(number).padStart(16, '0') }, control = (await this.call('EDI_DOCUMENT_OPEN_FOR_READ', k)).EXPORTING.IDOC_CONTROL;
    try { return { control, segments: (await this.call('EDI_SEGMENTS_GET_ALL', k)).TABLES.IDOC_CONTAINERS.map(s => ({ number: s.SEGNUM, parent: s.PSGNUM, level: s.HLEVEL, name: s.SEGNAM, data: s.SDATA })) }; }
    catch (e) { if (e.key === 'END_OF_DOCUMENT') return { control, segments: [] }; throw e; }
    finally { await this.call('EDI_DOCUMENT_CLOSE_READ', k); }
  }
  // Remote-enabled function modules by name, with * as the wildcard.
  async findFunctions(pattern) { try { return (await this.call('RFC_FUNCTION_SEARCH', { FUNCNAME: pattern })).TABLES.FUNCTIONS.map(f => ({ name: f.FUNCNAME, group: f.GROUPNAME, text: f.STEXT })); } catch (e) { if (e.key === 'NO_FUNCTION_FOUND') return []; throw e; } }

  // Two records of use, each with its own period. callMonitor has no users, workload has users but only the last months.
  async usage() {
    const months = (await this.call('SWNC_COLLECTOR_GET_DIRECTORY', {})).TABLES.DIRECTORY_KEYS.filter(d => d.COMPONENT === 'TOTAL' && d.PERIODTYPE === 'M').map(d => d.PERIODSTRT).sort(), workload = [];
    for (const m of months) {
      const { TABLES: T } = await this.call('SWNC_COLLECTOR_GET_AGGREGATES', { COMPONENT: 'TOTAL', PERIODTYPE: 'M', PERIODSTRT: m });
      for (const r of T.USERTCODE) workload.push({ month: m.slice(0, 6), kind: r.ENTRY_ID.slice(72) === 'T' ? 'transaction' : 'report', name: r.ENTRY_ID.slice(0, 72).trimEnd(), user: r.ACCOUNT, background: r.TASKTYPE === '04', count: Number(r.COUNT) });
      for (const r of T.RFCSRVR) workload.push({ month: m.slice(0, 6), kind: 'function', name: r.FUNC_NAME, user: r.USERID, background: false, count: Number(r.COUNTER) });
    }
    const callMonitor = (await this.transport.file('CALL_MONITOR')).map(r => ({ month: r.PERIOD, objectType: r.OBJECT_TYPE, object: r.OBJECT_NAME, procedure: r.PROC_NAME, rootType: r.ROOT_TYPE, root: r.ROOT_NAME, count: Number(r.COUNTER), lastUsed: r.LAST_USED }));
    const span = a => a.length ? [a.reduce((x, r) => r.month < x ? r.month : x, '999999'), a.reduce((x, r) => r.month > x ? r.month : x, '')] : null;
    return { callMonitor, callMonitorPeriod: span(callMonitor), workload, workloadPeriod: span(workload) };
  }
}
