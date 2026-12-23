// Turns a screen described in data (screens/defs) into blocks the page can draw: fields, tables, filters.
// Values from outside go into SQL only as parameters. Table and field names come from the dictionary or from our own definitions.
import { DatabaseSync } from 'node:sqlite';
import { statSync } from 'node:fs';
import { tables as DICT } from '../core/dictionary.js';
import { addDays } from '../core/util.js';
import { LABELS, MEANING, CODES } from './fields.js';
import { money, qty, date, time, plain, store, kindOf, readDate, bare, isSecret } from './format.js';

export class Clean extends Error { constructor(message, status = 400) { super(message); this.status = status; } } // safe to show
// Salaries stand in the same tables as payments to suppliers: these rows are left out.
export const PAY_ROWS = { REGUH: "t.PERNR='00000000'", PAYR: "t.PERNR='00000000'" };
export const PAY = new Set('ZHR_LOAN PA0008 PA0009 PA0014 PA0015 PCL2 T510 PPOIX PPOPX PPDIT'.split(' '));
export const PAY_NOTE = 'Not shown. Pay and bank details of employees are left out of these screens on purpose.';
const q = n => `"${n}"`, LIMIT = 200, RESERVED = new Set(['page', 'size', 'sort', 'view', 'all', 'q', 'plant']);
const OWN = /^(DMBTR|SALK3|VERPR|STPRS|SALKV|HSL|UM\d\d|UMSAV|HWBAS|HWSTE|WAVWR|KLIMK|SKFOR|SAUFT|SSOBL|KANSW|ANSWL|KNAFA|NAFA|ANBTR|WT_QSSHH|WT_QBSHH|RBETR|REEWR|ENWRT|URWRT|WRTZL|WRTBM|MHNGH|SALHW|FAEHW)/;
export const show = v => encodeURIComponent(v), url = (code, ...keys) => '/' + [code, ...keys.map(k => encodeURIComponent(short0(k)))].join('/');
// Only long numbers lose their zeros in a link. A plant 0001 must stay as it is.
const short0 = k => /^\d{10,}$/.test(k) ? bare(k) : String(k);

export class Engine {
  constructor(file, screens) { this.file = file; this.screens = screens; this.open(); }
  // The system may be built again while we run, so look at the file before each request.
  open() {
    const s = statSync(this.file), mark = `${s.ino}|${s.size}|${s.mtimeMs}`; if (mark === this.mark) return;
    this.sql?.close(); this.sql = new DatabaseSync(this.file, { readOnly: true }); this.mark = mark; this.stmts = new Map(); this.filled = new Map(); this.memo = new Map(); this.counts = null;
    this.names = new Set(this.sql.prepare("SELECT name FROM sqlite_master WHERE type IN ('table','view')").all().map(r => r.name).filter(n => DICT[n])); this.views = new Set(this.sql.prepare("SELECT name FROM sqlite_master WHERE type='view'").all().map(r => r.name));
    // Day a bill is due: base date plus the longest payment term.
    this.sql.function('due', { deterministic: true }, (d, a, b, c) => d > '00000000' ? addDays(d, Number(c || b || a || 0)) : '');
    this.today = this.names.has('BKPF') && this.sql.prepare('SELECT MAX(CPUDT) d FROM BKPF').get().d || '20261130'; this.codes = new Map();
    if (this.names.has('DD07T')) for (const r of this.all("SELECT DOMNAME, DOMVALUE_L, DDTEXT FROM DD07T WHERE DDLANGUAGE='E'")) { if (!this.codes.has(r.DOMNAME)) this.codes.set(r.DOMNAME, {}); this.codes.get(r.DOMNAME)[r.DOMVALUE_L] = r.DDTEXT; }
  }
  // What identifies a line: the row number, in a view (no row numbers) its key fields.
  keysOf(table) { return this.views?.has(table) ? DICT[table].keys.map(k => 't.' + q(k)) : ['t.rowid']; }
  idOf(table) { const k = this.keysOf(table); return k.length > 1 ? `json_array(${k.join(',')})` : k[0]; }
  byId(table, id) { return this.keysOf(table).length > 1 ? JSON.parse(id) : [id]; }
  request() { this.open(); this.seen = new Map(); }
  prep(s) { let p = this.stmts.get(s); if (!p) { if (this.stmts.size > 800) this.stmts.clear(); this.stmts.set(s, p = this.sql.prepare(s)); } return p; }
  all(s, ...a) { return this.prep(s).all(...a); }
  get(s, ...a) { return this.prep(s).get(...a); }
  has(t) { if (!this.filled.has(t)) this.filled.set(t, this.names.has(t) && !!this.get(`SELECT 1 x FROM ${q(t)} LIMIT 1`)); return this.filled.get(t); }
  field(t, f) { const x = DICT[t]?.byName[f]; if (!x) throw new Error(`No field ${t}-${f}`); return x; }
  client(t) { const f = DICT[t].fields[0]; return f?.type === 'CLNT' ? f.name : null; }
  // where: { FIELD: value | [values] | { op, v } }
  where(t, w, a = '') {
    const parts = [], args = [], c = this.client(t), p = a ? a + '.' : ''; if (c && !(c in w)) { parts.push(`${p}${q(c)}='800'`); }
    for (const [k, v] of Object.entries(w)) {
      this.field(t, k); if (Array.isArray(v)) { parts.push(v.length ? `${p}${q(k)} IN (${v.map(() => '?')})` : '0'); args.push(...v); }
      else if (v && typeof v === 'object') { if (!['<>', '<', '<=', '>', '>=', 'LIKE'].includes(v.op)) throw new Error('Bad operator'); parts.push(`${p}${q(k)} ${v.op} ?`); args.push(v.v); } else { parts.push(`${p}${q(k)}=?`); args.push(v); }
    }
    return { sql: parts.join(' AND ') || '1', args };
  }
  rows(t, w = {}, { order = '', limit = LIMIT, fields } = {}) { if (!this.names.has(t)) return []; const x = this.where(t, w); return this.all(`SELECT ${fields ? fields.split(',').map(f => q(this.field(t, f).name)).join(',') : '*'} FROM ${q(t)} WHERE ${x.sql}${order ? ' ORDER BY ' + order : ''} LIMIT ${+limit}`, ...x.args); }
  one(t, w) { const k = t + JSON.stringify(w); if (!this.seen) this.seen = new Map(); if (!this.seen.has(k)) this.seen.set(k, this.rows(t, w, { limit: 1 })[0]); return this.seen.get(k); }
  count(t, w = {}) { if (!this.names.has(t)) return 0; const x = this.where(t, w); return this.get(`SELECT COUNT(*) n FROM ${q(t)} WHERE ${x.sql}`, ...x.args).n; }
  sum(sql, ...a) { return this.get(sql, ...a)?.n ?? 0; }
  yesterday() { return addDays(this.today, -1); }
  dateToday() { return date(this.today); }
  userName(u) { const a = this.one('USR21', { BNAME: u }); return a && this.one('ADRP', { PERSNUMBER: a.PERSNUMBER })?.NAME_TEXT || ''; }
  companyCurrency(b) { return this.one('T001', b ? { BUKRS: b } : {})?.WAERS || 'INR'; }

  // ---- what a value means
  meaning(t, f) { let x = MEANING[`${t}.${f.name}`]; if (x === undefined) x = MEANING[f.domain]; if (x === undefined) x = MEANING[f.name]; return typeof x === 'string' ? MEANING[x] : x; }
  fixed(t, f) { return CODES[`${t}.${f.name}`] ?? this.codes.get(f.domain) ?? CODES[f.domain] ?? CODES[f.name]; }
  look(m, v, row) { const w = { [m.k]: v }; for (const [k, x] of Object.entries(m.extra)) { if (!Array.isArray(x)) w[k] = x; else { const y = x.map(n => row[n] || row['h.' + n]).find(Boolean); if (y) w[k] = y; } } return this.one(m.t, w); }
  link(open) { return open && this.find(open[0], open.slice(1)).length ? url(...open) : undefined; }
  // A value as { v: shown, t: its text, h: link, tip: text goes into the tooltip }, or a plain string.
  cell(t, f, v, row = {}, compact = false) {
    if (v === null || v === undefined || v === '') return ''; if (isSecret(t, f.name)) return 'not shown'; const s = plain(f, v); if (s === '' && f.type !== 'CHAR') return ''; if (f.num || f.type === 'DATS') return s;
    const m = this.meaning(t, f); let text, open, tip, shown = s;
    if (typeof m === 'function') { const x = m(v, row, this, t, f.name); if (x) ({ text, open, tip, show: shown = s } = x); }
    else if (m) { const hit = this.look(m, v, row); if (hit) { text = m.text && hit[m.text]; open = m.open?.(v, { ...row, BUKRS: row.BUKRS || row['h.BUKRS'] }); tip = m.tip; } }
    if (!text && !open) { const c = this.fixed(t, f); text = c?.[v] ?? c?.[String(v).trim() || ' ']; if (v === 'X' && f.len === 1 && (!text || /^(yes|set flag|x)$/i.test(text))) return 'Yes'; if (!text && f.type === 'NUMC' && !s) return ''; }
    const h = this.link(open), r = { v: shown }; if (h) r.h = h; if (text) r[tip || compact ? 'tip' : 't'] = text; return h || text ? r : shown;
  }

  // ---- columns: 'FIELD', 'FIELD:Label', 'FIELD!' (text only in the tooltip), 'h.FIELD' (joined table), or { k, label, type, sql | fn }
  cols(spec, def) { return [spec].flat().flatMap(x => typeof x === 'string' ? x.split(',').map(s => s.trim()).filter(Boolean) : [x]).map(x => this.col(x, def)); }
  col(x, def) {
    if (typeof x === 'object') return { hint: '', type: 'text', num: ['cur', 'qty', 'num'].includes(x.type), ...x, f: x.f ?? { name: x.k, domain: x.mean, len: x.len ?? 99, type: x.type === 'date' ? 'DATS' : 'CHAR' } };
    const a = /^(?:([a-z]\w*)\.)?([A-Z0-9_/]+)(?::([^!]*))?(!)?$/.exec(x); if (!a) throw new Error(`Bad column ${x}`); const t = a[1] ? def.joins[a[1]][0] : def.table, f = this.field(t, a[2]), type = kindOf(f);
    return { k: (a[1] ? a[1] + '.' : '') + f.name, alias: a[1] ?? 't', t, f, label: a[3] || LABELS[f.name] || f.text.slice(0, 40), hint: f.name, type, num: f.num, compact: !!a[4] };
  }
  expr(c) { return c.sql ? `(${c.sql})` : `${c.alias}.${q(c.f.name)}`; }
  currency(c, r, parent = {}) {
    if (c.cur) return r[c.cur] || parent[c.cur] || (/^[A-Z]{3}$/.test(c.cur) ? c.cur : 'INR');
    const n = c.f.name, of = x => x.BUKRS || x['h.BUKRS'] || x.BUKRS_VF || x.ZBUKR || (x.BWKEY || x.WERKS) && this.one('T001K', { BWKEY: x.BWKEY || x.WERKS })?.BUKRS, own = this.companyCurrency(of(r) || of(parent));
    if (c.own || OWN.test(n)) return own; const any = x => x.WAERS || x.WAERK || x.TWAER || x.KWAER || x['h.WAERS'] || x['h.WAERK']; return any(r) || any(parent) || own;
  }
  unit(c, r, parent = {}) {
    const n = c.f.name, own = /^VGW\d\d$/.test(n) ? n.replace('VGW', 'VGE') : /^ISM\d\d$/.test(n) ? n.replace('ISM', 'ILE') in r ? n.replace('ISM', 'ILE') : n.replace('ISM', 'VGE') : { ISMNW: 'ISMNE', ARBEI: 'ARBEH' }[n]; if (own) return r[own] || r['v.' + own] || '';
    const any = x => (/^(KWMENG|LFIMG|FKIMG|KBMENG|WMENG|BMENG)$/.test(n) && x.VRKME) || (/^(BRGEW|NTGEW|BTGEW)$/.test(n) ? x.GEWEI : x.MEINS || x.GMEIN || x.MEINH || x.BMEIN || x.AMEIN || x.MENGENEINH || x['h.GMEIN'] || x['k.GMEIN']); return c.unit ? r[c.unit] ?? parent[c.unit] ?? '' : any(r) || any(parent) || '';
  }
  // Rows of values into rows of cells. A unit that is the same everywhere moves into the column head.
  draw(cols, rows, parent) {
    const out = rows.map(() => []), heads = cols.map(c => {
      const h = { k: c.k, label: c.label, hint: c.hint, num: !!c.num }, us = c.type === 'cur' ? rows.map(r => this.currency(c, r, parent)) : c.type === 'qty' ? rows.map(r => this.unit(c, r, parent)) : null, same = us && new Set(us.filter((_, i) => rows[i][c.k])).size < 2;
      if (same && us) h.unit = us.find((_, i) => rows[i][c.k]) ?? us[0] ?? '';
      rows.forEach((r, i) => {
        const v = r[c.k]; let x; if (c.fn) x = c.fn(r, this, parent) ?? ''; else if (v === null || v === undefined || v === '') x = ''; else if (c.type === 'cur') x = money(v, us[i], us[i] === 'JPY' ? 0 : 2); else if (c.type === 'qty') x = qty(v); else if (c.type === 'num') x = qty(v, 5); else if (c.type === 'date' && c.sql) x = date(v);
        else x = this.cell(c.t ?? '', c.f, v, r, c.compact); if (us && !same && x !== '' && us[i]) x = { v: x, u: us[i] }; out[i].push(x);
      }); return h;
    }); return { cols: heads, rows: out };
  }

  // ---- filters typed by people: 1000 | 1000,2000 | a..b | >5 | <>x | text* | =
  cond(c, text) {
    const e = this.expr(c), kind = c.type, one = s => { if (kind === 'date') { const d = readDate(s); if (!d) throw new Clean(`"${s}" is not a date. Use for example 2026-11-30 (${c.label}).`); return d; } if (['cur', 'qty', 'num'].includes(kind)) { const n = Number(s.replace(/,/g, '')); if (s.trim() === '' || !Number.isFinite(n)) throw new Clean(`"${s}" is not a number (${c.label}).`); return n; } return c.sql ? c.f.len < 99 ? store(c.f, s) : s : store(c.f, s); };
    if (text.length > 200) throw new Clean(`The filter for ${c.label} is too long.`); text = text.trim(); let a;
    if (text === '=') return { sql: c.num ? `${e}=0` : `(${e}='' OR ${e} GLOB '0*' AND ${e} NOT GLOB '*[^0]*')`, args: [] }; if (text === '<>') return { sql: c.num ? `${e}<>0` : `(${e}<>'' AND ${e} GLOB '*[^0]*')`, args: [] };
    if ((a = /^(.*)\.\.(.*)$/.exec(text))) { const lo = a[1].trim(), hi = a[2].trim(), s = [], args = []; if (lo) { s.push(`${e}>=?`); args.push(one(lo)); } if (hi) { s.push(`${e}<=?`); args.push(kind === 'date' ? readDate(hi, true) ?? one(hi) : one(hi)); } return { sql: s.length ? `(${s.join(' AND ')})` : '1', args }; }
    if ((a = /^(>=|<=|<>|>|<|=)(.+)$/.exec(text))) return { sql: `${e}${a[1]}?`, args: [one(a[2])] };
    if (kind === 'date' && /^\d{4}(-\d\d)?$/.test(text)) return { sql: `${e} BETWEEN ? AND ?`, args: [one(text), readDate(text, true)] };
    if (c.num || kind === 'date') return { sql: `${e}=?`, args: [one(text)] };
    const like = s => s.replace(/[\\%_]/g, '\\$&').replace(/\*/g, '%'); if (text.includes('*')) return { sql: `${e} LIKE ? ESCAPE '\\'`, args: [like(text)] };
    const m = c.sql ? null : this.meaning(c.t, c.f); if (text.includes(',') && (m || c.f.len <= 12)) { const v = text.split(',').map(x => x.trim()).filter(Boolean).slice(0, 100).map(one); return { sql: `${e} IN (${v.map(() => '?')})`, args: v }; }
    // A name instead of a number: look the number up.
    if (m?.t && m.text && /[a-z]{3}/i.test(text) && this.names.has(m.t) && !this.one(m.t, { [m.k]: one(text) })) return { sql: `(${e}=? OR ${e} IN (SELECT ${q(m.k)} FROM ${q(m.t)} WHERE ${q(m.text)} LIKE ? ESCAPE '\\'))`, args: [one(text), `%${like(text)}%`] };
    if (!m && !this.fixed(c.t, c.f) && c.f.len > 12) return { sql: `${e} LIKE ? ESCAPE '\\'`, args: [`%${like(text)}%`] }; return { sql: `${e}=?`, args: [one(text)] };
  }
  filterCol(k, def, cols) { const c = [...cols, ...(def.filters ? this.cols(def.filters, def) : [])].find(x => x.k === k && (!x.fn || x.sql)); if (c) return c; try { const x = this.col(k, def); if (!isSecret(x.t, x.f.name)) return x; } catch { /* below */ } throw new Clean(`There is no field ${k.slice(0, 40)} here.`); }
  options(c) {
    if (c.options) return c.options; const f = this.fixed(c.t, c.f), m = this.meaning(c.t, c.f); if (c.type === 'date') return null;
    if (m?.t && !m.open && !m.tip && this.names.has(m.t)) { const w = Object.fromEntries(Object.entries(m.extra).filter(([, v]) => !Array.isArray(v))), r = this.rows(m.t, w, { limit: 61, order: q(m.k) }), seen = new Map(r.map(x => [x[m.k], x[m.text]])); return r.length && r.length < 61 ? [...seen] : null; }
    return f && Object.keys(f).length ? Object.entries(f).filter(([k]) => k.trim()).slice(0, 60) : null;
  }

  // ---- one table block
  parse(def, fixed, query, cols) {
    const w = this.where(def.table, fixed, 't'), s = [w.sql], args = [...w.args]; if (def.sql) s.push(`(${def.sql})`);
    for (const [k, v] of Object.entries(query)) { if (RESERVED.has(k) || /^p\d+$/.test(k) || v === '') continue; const x = this.cond(this.filterCol(k, def, cols), v); s.push(x.sql); args.push(...x.args); }
    const joins = Object.entries(def.joins ?? {}).map(([a, [t, on, extra]]) => `LEFT JOIN ${q(t)} ${a} ON ${[...(this.client(t) ? [[this.client(t), `'800'`]] : []), ...on.split(',').map(x => { const [l, r = l] = x.trim().split('='); return [this.field(t, l).name, `t.${q(this.field(def.table, r).name)}`]; })].map(([l, r]) => `${a}.${q(l)}=${r}`).join(' AND ')}${extra ? ' AND ' + extra : ''}`).join(' ');
    return { from: `FROM ${q(def.table)} t ${joins}`, where: s.join(' AND '), args };
  }
  order(sort, def, cols) { return (sort ? sort.split(',') : []).map(s => { const d = s.startsWith('-'), k = s.replace(/^-/, ''); return this.expr(this.filterCol(k, def, cols)) + (d ? ' DESC' : ''); }).concat(this.keysOf(def.table)).join(', '); }
  fetcher(def, cols) { const joins = this.parse(def, {}, {}, cols).from, extra = cols.filter(c => c.sql || c.alias && c.alias !== 't').map(c => `, ${this.expr(c)} AS ${q(c.k)}`).join(''), more = Object.entries(def.joins ?? {}).flatMap(([a, [t]]) => ['BUKRS', 'WAERS', 'WAERK', 'GMEIN', 'MEINS', 'VBTYP', 'AWTYP', 'AWORG', 'REFBN', 'REFBK', 'REFGJ', 'VGE01', 'VGE02', 'VGE03', 'ARBEH'].filter(f => DICT[t].byName[f]).map(f => `, ${a}.${q(f)} AS ${q(a + '.' + f)}`)).join(''); const p = this.prep(`SELECT t.*${more}${extra} ${joins} WHERE ${this.keysOf(def.table).map(k => k + '=?').join(' AND ')} LIMIT 1`); return id => p.get(...this.byId(def.table, id)); }
  ids(def, fixed, query, cols, limit, offset = 0) { const p = this.parse(def, fixed, query, cols); return this.all(`SELECT ${this.idOf(def.table)} id ${p.from} WHERE ${p.where} ORDER BY ${this.order(query.sort || def.sort, def, cols)} LIMIT ? OFFSET ?`, ...p.args, limit, offset).map(r => r.id); }
  table(def, fixed = {}, query = {}, { size = 50, parent, pageKey = 'page' } = {}) {
    const cols = this.cols(def.cols, def), page = Math.max(1, Math.min(1e6, Math.floor(Number(query[pageKey]) || 1))); size = Math.max(1, Math.min(LIMIT, Math.floor(Number(query.size) || size)));
    if (def.rows) { const all = def.rows(this, parent) ?? [], d = this.draw(cols, all.slice((page - 1) * size, page * size), parent); return { type: 'table', ...d, total: all.length, page, size }; }
    if (!this.names.has(def.table)) return { type: 'table', cols: [], rows: [], total: 0, page: 1, size };
    const p = this.parse(def, fixed, query, cols), sums = cols.filter(c => def.sum?.includes(c.k)), byCo = sums.length && DICT[def.table].byName.BUKRS, x = this.all(`SELECT COUNT(*) n${sums.map((c, i) => `, SUM(${this.expr(c)}) s${i}`).join('')}${byCo ? ', t.BUKRS b' : ''} ${p.from} WHERE ${p.where}${byCo ? ' GROUP BY t.BUKRS' : ''}`, ...p.args);
    const total = x.reduce((a, r) => a + r.n, 0), get = this.fetcher(def, cols), rows = this.ids(def, fixed, query, cols, size, (page - 1) * size).map(get), d = this.draw(cols, rows, parent); d.cols.forEach((h, i) => { if (!cols[i].fn || cols[i].sql) h.sort = true; }); if (def.open) rows.forEach((r, i) => { const c = d.rows[i][0], h = this.link(def.open(r)); if (h) d.rows[i][0] = typeof c === 'object' ? { ...c, h } : { v: c, h }; });
    const totals = sums.map((c, i) => { const by = {}; for (const r of x) { const w = byCo ? this.companyCurrency(r.b) : 'INR'; by[w] = (by[w] ?? 0) + (r[`s${i}`] ?? 0); } return { label: c.label, v: Object.entries(by).map(([w, n]) => `${money(n, w)} ${w}`).join(' and ') }; });
    return { type: 'table', ...d, total, page, size, ...(sums.length && total ? { totals } : {}) };
  }

  // Leave out columns that hold nothing in any line, as long as all lines are on one page.
  tidy(t) {
    if (!t.total || t.total > t.size) return t; const keep = t.cols.map((c, j) => !j || t.rows.some(x => !['', '0', '0.00'].includes(x[j])));
    t.cols = t.cols.filter((_, j) => keep[j]); t.rows = t.rows.map(x => x.filter((_, j) => keep[j])); return t;
  }

  // ---- whole screens
  list(def, query) {
    const v = def.views ? def.views[query.view] ?? Object.values(def.views)[0] : null, d = v ? { ...def, ...v[1] } : def; if (def.views && query.view && !def.views[query.view]) throw new Clean('There is no such view.');
    if (!this.has(d.table)) return { blocks: [{ type: 'note', text: `No data. This system has nothing in table ${d.table} (${DICT[d.table].text}).` }], empty: true };
    const cols = this.cols(d.cols, d), t = this.table(d, {}, query, {}), filters = this.cols(d.filters ?? '', d).map(c => { const m = cols.find(x => x.k === c.k) ?? c, o = this.options(c); return { k: c.k, label: c.label, hint: c.hint, kind: m.type === 'date' ? 'date' : o ? 'select' : 'text', options: o ?? undefined, value: query[c.k] ?? '' }; });
    const known = new Set(filters.map(f => f.k)); for (const k in query) if (!RESERVED.has(k) && !known.has(k) && query[k] !== '') { const c = this.filterCol(k, d, cols); filters.push({ k, label: c.label, hint: c.hint, kind: 'text', value: query[k] }); }
    return { blocks: [{ type: 'filters', items: filters, views: def.views && Object.entries(def.views).map(([k, x]) => [k, x[0]]), view: query.view ?? (def.views ? Object.keys(def.views)[0] : ''), quick: d.quick?.(this) }, ...(d.note ? [{ type: 'note', text: d.note }] : []), { ...t, main: true, sort: query.sort || d.sort || '', csv: true }] };
  }
  // Rows of a detail screen that fit what was typed. The first value is the document number, the rest narrow it down in any order.
  find(code, args, limit = 1) {
    const def = this.screens.get(code); if (!def?.key || !this.names.has(def.table)) return []; const keys = def.key.split(','), main = def.find ?? keys[0]; args = args.filter(a => a !== undefined && a !== null && a !== '').map(String); if (!args.length) return [];
    const f = k => this.field(def.table, k), run = w => this.rows(def.table, { ...def.fixed, ...w }, { limit, order: def.keyOrder ?? '' }), ck = `${code}|${args}|${limit}`; if (!this.seen) this.seen = new Map(); if (this.seen.has(ck)) return this.seen.get(ck);
    let r = []; if (args.length >= keys.length) r = run(Object.fromEntries(keys.map((k, i) => [k, store(f(k), args[i])]))); if (!r.length) { const rest = keys.filter(k => k !== main); r = run({ [main]: store(f(main), args[0]), ...Object.fromEntries(rest.slice(0, args.length - 1).map((k, i) => [k, store(f(k), args[i + 1])])) }); }
    this.seen.set(ck, r); return r;
  }
  detail(def, args, query) {
    if (!this.has(def.table)) return { blocks: [{ type: 'note', text: `No data. This system has nothing in table ${def.table} (${DICT[def.table].text}).` }], empty: true };
    const keys = def.key.split(','), hits = this.find(def.code, args, 50); if (!hits.length) throw new Clean(`${def.title} ${args.map(bare).join(' / ')} does not exist in this system.`, 404);
    if (hits.length > 1 && !def.keyOrder) return { blocks: [{ type: 'note', text: 'There is more than one. Pick the one you mean.' }, { type: 'links', items: hits.map(r => ({ h: url(def.code, ...keys.map(k => r[k])), v: keys.map(k => plain(this.field(def.table, k), r[k])).join(' / ') })) }] };
    if (args.length !== keys.length) return { go: url(def.code, ...keys.map(k => hits[0][k])) };
    const spec = [def.head].flat().map(x => typeof x === 'string' ? ['', x] : x), cols = spec.map(x => this.cols(x[1], def)), flat = cols.flat(), id = this.get(`SELECT ${this.idOf(def.table)} id FROM ${q(def.table)} t WHERE ${keys.map(k => `${q(k)}=?`).join(' AND ')}${this.client(def.table) ? ` AND ${q(this.client(def.table))}='800'` : ''}${def.keyOrder ? ' ORDER BY ' + def.keyOrder : ''} LIMIT 1`, ...keys.map(k => hits[0][k])).id, r = this.fetcher(def, flat)(id);
    const self = url(def.code, ...keys.map(k => r[k])), kp = def.kpis?.(r, this)?.filter(Boolean), blocks = []; if (kp?.length) blocks.push({ type: 'kpis', items: kp.map(([label, v, sub, h]) => ({ label, v, sub, h })) });
    spec.forEach(([title], i) => { const d = this.draw(cols[i], [r], r), items = d.cols.map((c, j) => ({ label: c.label, hint: c.hint, unit: c.unit, cell: d.rows[0][j], num: c.num })).filter((x, j) => x.cell !== '' && !(cols[i][j].num && !r[cols[i][j].k])); for (const x of items) if (x.cell.h === self) delete x.cell.h; if (items.length) blocks.push({ type: 'fields', title, items }); });
    const flow = def.flow?.(r, this); if (flow) blocks.push({ type: 'flow', id: 'flow', title: 'Document flow', ...flow });
    (def.parts ?? []).forEach((p, i) => {
      if (p.block) { const b = p.block(this, r, query); if (b) blocks.push({ id: 'p' + i, title: p.title, ...(b.type === 'table' ? this.tidy(b) : b) }); return; } if (p.table && !this.names.has(p.table)) return;
      const fixed = !p.table ? {} : typeof p.on === 'function' ? p.on(r, this) : Object.fromEntries(p.on.split(',').map(x => { const [a, b = a] = x.trim().split('='); return [a, r[b]]; })); if (!fixed || Object.values(fixed).some(v => v === undefined || v === '' || /^0{8,}$/.test(v))) return;
      const t = this.table(p, fixed, { [`p${i}`]: query[`p${i}`] }, { size: p.size ?? 25, parent: r, pageKey: `p${i}` }); if (!t.total && !p.empty) return;
      if (p.table) this.tidy(t);
      blocks.push({ ...t, id: 'p' + i, title: p.title, pageKey: `p${i}`, empty: p.empty, note: p.note, more: p.more?.(r) }); for (const c of t.cols) delete c.sort;
    });
    const ch = def.changes?.(r); if (ch) { const rows = this.changes(ch); if (rows) blocks.push({ ...rows, id: 'changes', title: 'Changes' }); }
    return { name: def.name?.(r, this) ?? '', title: def.titleOf?.(r, this), key: keys.map(k => plain(this.field(def.table, k), r[k])).filter(Boolean).join(' / '), tags: def.tags?.(r, this)?.filter(Boolean), blocks };
  }
  // Who changed what: change documents (CDHDR) with their fields (CDPOS).
  changes(ids) {
    if (!this.names.has('CDHDR')) return; const LINES = 100, rows = [];
    for (const [cls, id] of ids) rows.push(...this.all(`SELECT h.USERNAME, h.UDATE, h.UTIME, h.TCODE, p.* FROM CDHDR h JOIN CDPOS p ON p.MANDANT=h.MANDANT AND p.OBJECTCLAS=h.OBJECTCLAS AND p.OBJECTID=h.OBJECTID AND p.CHANGENR=h.CHANGENR WHERE h.MANDANT='800' AND h.OBJECTCLAS=? AND h.OBJECTID=? ORDER BY h.UDATE DESC, h.UTIME DESC LIMIT ${LINES}`, cls, id));
    if (!rows.length) return; const cols = this.cols(['UDATE,UTIME', { k: 'USERNAME', label: 'User', hint: 'USERNAME', mean: 'USNAM' }, { k: 'what', label: 'What', hint: 'TABNAME-FNAME', fn: changeWhat }, { k: 'old', label: 'Old value', hint: 'VALUE_OLD', fn: r => changeValue(r, r.VALUE_OLD) }, { k: 'new', label: 'New value', hint: 'VALUE_NEW', fn: r => changeValue(r, r.VALUE_NEW) }, { k: 'TCODE', label: 'Transaction', hint: 'TCODE', mean: 'TCODE' }], { table: 'CDHDR' });
    return { type: 'table', ...this.draw(cols, rows), total: rows.length, page: 1, size: LINES, note: rows.length === LINES ? `The latest ${LINES} changes.` : undefined };
  }
  csv(def, query, write) {
    const v = def.views ? def.views[query.view] ?? Object.values(def.views)[0] : null, d = v ? { ...def, ...v[1] } : def; if (!this.names.has(d.table)) return write('');
    const cols = this.cols(d.cols, d), get = this.fetcher(d, cols), safe = s => { s = String(s ?? ''); if (/^[=+\-@\t]/.test(s) && !/^-?[\d.]+$/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    write('\ufeff' + cols.flatMap(c => [`${c.label}${c.hint ? ` (${c.hint})` : ''}`, ...(c.num || c.type === 'date' ? [] : [`${c.label}: text`])]).map(safe).join(',') + '\r\n');
    for (const id of this.ids(d, {}, query, cols, 20000)) { const r = get(id); write(cols.flatMap(c => { const x = r[c.k]; if (c.num) return [x ?? '']; if (c.type === 'date') return [/^\d{8}$/.test(x) && x > '00000000' ? `${x.slice(0, 4)}-${x.slice(4, 6)}-${x.slice(6)}` : '']; const y = c.fn ? c.fn(r, this) : this.cell(c.t ?? '', c.f, x, r); return typeof y === 'object' ? [y.v, y.t ?? y.tip ?? ''] : [y, '']; }).map(safe).join(',') + '\r\n'); }
  }
}
const fieldOf = r => DICT[r.TABNAME]?.byName[r.FNAME];
function changeWhat(r) { const f = fieldOf(r), item = { EKPO: [13, 18], EKET: [13, 18], RSEG: [17, 23], BSEG: [21, 24], MARC: [21, 25], MARD: [21, 25], VBAP: [13, 19], VBEP: [13, 19], LFB1: [13, 17], KNB1: [13, 17] }[r.TABNAME], sub = item && bare(r.TABKEY.slice(...item)); return { v: r.FNAME === 'KEY' ? `${{ I: 'Created', D: 'Deleted' }[r.CHNGIND] ?? 'Changed'}: ${DICT[r.TABNAME]?.text ?? r.TABNAME}` : (LABELS[r.FNAME] ?? f?.text ?? r.FNAME) + (sub ? ` (${sub})` : ''), tip: `${r.TABNAME}-${r.FNAME}` }; }
function changeValue(r, v) { const f = fieldOf(r); v = v.trim(); if (!v || !f) return v; if (PAY.has(r.TABNAME) || isSecret(r.TABNAME, r.FNAME)) return 'not shown'; if (f.num) { const n = Number(v.endsWith('-') ? '-' + v.slice(0, -1) : v); return Number.isFinite(n) ? plain(f, n) : v; } return plain(f, v); }
