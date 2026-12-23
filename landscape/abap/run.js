// Runs real ABAP programs against the simulated database. The ABAP is turned into JavaScript by @abaplint/transpiler
// and executed with @abaplint/runtime. What that runtime lacks is added here: report events, the selection screen,
// list output with columns, SUBMIT, and a few standard function modules.
import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { statements, outside, references } from './parse.js';
import { sources as catalogueSources, functionGroups } from './catalogue.js';
import { raw as dictionary } from '../../core/dictionary.js';

const require = createRequire(import.meta.url), here = p => fileURLToPath(new URL(p, import.meta.url));
const VERSION = '16'; // part of the cache key: raise it when the generated code changes
let lib; const load = () => {
  if (lib) return lib; lib = { ...require('@abaplint/transpiler'), rt: require('@abaplint/runtime'), core: require('@abaplint/core') };
  // The runtime refuses "structure = table with header line". In ABAP that copies the header line.
  const { Structure, Table } = lib.rt.types, set = Structure.prototype.set; Structure.prototype.set = function (x) { return set.call(this, x instanceof Table && x.getOptions()?.withHeader ? x.getHeader() : x); };
  return lib;
};

/* Runs one program and returns its list as an array of text lines.
   params: { p_bukrs: '1000', s_lifnr: '0000100001' | ['a','b'] | { from, to } | [{ sign, option, low, high }] }, field names in any case
   opts:   seed (whose sources to use), sources (Map name -> ABAP text, wins over seed), tables (extra dictionary tables in the format of
           tables.json, e.g. PRCD_ELEMENTS for a repaired program), date and time for SY-DATUM and SY-UZEIT, user, write (default false: changes are refused)
   The array also has .messages (texts of MESSAGE statements) and .files (written with OPEN DATASET, name -> text). */
export async function runReport(dbPath, program, params = {}, opts = {}) {
  const { rt } = load(), sql = new DatabaseSync(dbPath, { readOnly: !opts.write });
  const all = opts.sources instanceof Map ? new Map([...(opts.seed ? catalogueSources(opts.seed) : []), ...opts.sources]) : catalogueSources(opts.seed ?? 'ravi');
  const job = new Job(rt, sql, all, opts);
  try { await job.start(program.toUpperCase(), params); if (opts.write) await job.db.commit(); } finally { sql.close(); delete globalThis.abap; }
  return Object.assign(job.list.lines(), { messages: job.messages, files: Object.fromEntries(Object.entries(job.files).map(([k, v]) => [k, Buffer.from(v).toString('utf8')])) });
}

// COLLECT in the runtime searches from the top every time. This keeps an index per table and builds it again when rows were added, removed or moved.
// Programs that change rows in place (MODIFY, ASSIGNING) keep the slow way.
const collected = new WeakMap();
function fastCollect(slow, source, target) {
  const { types: t } = lib.rt; if (target === undefined && source instanceof t.Table) { target = source; source = source.getHeader(); }
  const row = target.getRowType?.(); if (target.constructor !== t.Table || target.getOptions()?.primaryKey?.keyFields?.length || !(row instanceof t.Structure) || !(source instanceof t.Structure)) return slow(source, target);
  let ix = collected.get(target); const rows = target.array(), sy = abap.builtin.sy.get();
  if (!ix) {
    const f = Object.entries(row.get()), sums = f.filter(([, v]) => v instanceof t.Packed || v instanceof t.Integer).map(([n]) => n), names = f.filter(([n]) => !sums.includes(n)).map(([n]) => n);
    if (Object.keys(source.get()).join() !== f.map(([n]) => n).join() || names.some(n => typeof row.get()[n].get() !== 'string')) return slow(source, target); collected.set(target, ix = { names, sums, at: null, n: -1 });
  }
  const key = r => { const o = r.get(); let k = ''; for (const n of ix.names) k += o[n].get().trimEnd() + '\0'; return k; }, index = () => { ix.at = new Map(); rows.forEach((r, i) => { const x = key(r); if (!ix.at.has(x)) ix.at.set(x, i); }); };
  if (ix.n !== rows.length || (ix.n && rows[ix.n - 1] !== ix.last)) index(); const k = key(source); let i = ix.at.get(k); if (i !== undefined && key(rows[i]) !== k) { index(); i = ix.at.get(k); }
  if (i === undefined) { abap.statements.append({ source, target }); i = target.array().length - 1; ix.at.set(k, i); }
  else { const o = rows[i].get(), a = source.get(); for (const n of ix.sums) o[n].set(abap.operators.add(o[n], a[n])); }
  ix.n = target.array().length; ix.last = target.array()[ix.n - 1]; sy.subrc.set(0); sy.tabix.set(i + 1);
}

class Stop extends Error { constructor(kind) { super(kind); this.kind = kind; } }
let loads = 0;
class Job {
  constructor(rt, sql, all, opts) {
    this.all = all; this.opts = opts; this.messages = []; this.files = {}; this.list = new List(rt.types); this.depth = 0; this.slow = true;
    const abap = this.abap = new rt.ABAP({ console: new rt.MemoryConsole(), dataset: new rt.MemoryDataset(this.files) }); globalThis.abap = abap;
    this.db = new Client(sql, !!opts.write, new Set(Object.entries({ ...dictionary, ...opts.tables }).filter(([, t]) => t.fields[0]?.name === 'MANDT').map(([n]) => n))); abap.context.databaseConnections.DEFAULT = this.db; abap.rt = this;
    const sy = abap.builtin.sy.get(), date = opts.date ?? '20261130', set = (k, v) => sy[k]?.set(v);
    abap.statements.getTime = o => { const f = o?.field; if (f) f.set(f instanceof rt.types.Date ? date : opts.time ?? '090000'); else { set('datum', date); set('datlo', date); set('uzeit', opts.time ?? '090000'); set('timlo', opts.time ?? '090000'); } };
    abap.statements.getTime(); set('mandt', '800'); set('uname', opts.user ?? 'BATCHUSER'); set('sysid', 'PRD'); set('saprl', '750'); set('dbsys', 'ORACLE'); set('langu', 'E'); set('batch', '');
    abap.statements.write = (v, o) => this.list.write(v, o); abap.statements.newLine = () => this.list.newLine(); abap.statements.message = o => this.message(o);
    abap.Classes.KERNEL_AUTHORITY_CHECK = { call: async () => sy.subrc.set(0) }; // the runner may read everything
    for (const n of ['CX_SY_DYN_CALL_ILLEGAL_FUNC', 'CX_SY_CONVERSION_NO_NUMBER', 'CX_SY_CONVERSION_OVERFLOW', 'CX_SY_ZERODIVIDE', 'CX_SY_OPEN_SQL_DB', 'CX_SY_RANGE_OUT_OF_BOUNDS', 'CX_SY_DYNAMIC_OSQL_SEMANTICS']) abap.Classes[n] = class extends Error { async constructor_(o = {}) { this.message = n + ' ' + Object.values(o).map(x => x?.get?.() ?? '').join(' '); return this; } };
    const select = abap.statements.select.bind(abap.statements), { Structure, Table, HashedTable, FieldSymbol } = rt.types; this.inOrder = false;
    abap.statements.select = async (target, ...rest) => {
      let t = target; while (t instanceof FieldSymbol) t = t.getPointer(); if (t instanceof Table || t instanceof HashedTable) t = t.getRowType();
      this.db.names = this.inOrder && t instanceof Structure ? Object.keys(t.get()) : null; try { return await select(target, ...rest); } finally { this.db.names = null; }
    };
    const collect = abap.statements.collect.bind(abap.statements); abap.statements.collect = (a, b) => this.slow ? collect(a, b) : fastCollect(collect, a, b);
    standardFunctions(abap, this);
  }
  async start(name, params) {
    const js = await compile(name, this.all, this.opts.tables), sy = this.abap.builtin.sy.get(); this.params = Object.fromEntries(Object.entries(params).map(([k, v]) => [k.toLowerCase(), v]));
    const wasSlow = this.slow; this.slow = js.slow;
    const used = new Set(), saved = this.used; this.used = used; sy.cprog.set(name); sy.repid?.set?.(name);
    for (const f of js.modules) await import(`${pathToFileURL(f)}?n=${++loads}`);
    try { const m = await import(`${pathToFileURL(js.main)}?n=${++loads}`); if (m.$main) await m.$main(); } catch (e) { if (!(e instanceof Stop)) { e.message = `${name}: ${e.message}`; throw e; } }
    this.used = saved; this.slow = wasSlow; const left = Object.keys(this.params).filter(k => !used.has(k)); if (left.length) throw new Error(`${name} has no selection field ${left.join(', ')}`);
  }
  // Called from the generated code.
  param(name, field, must) {
    const v = this.params[name]; this.used.add(name); const { types } = lib.rt;
    if (v !== undefined) {
      if (field instanceof types.Table) {
        field.clear();
        for (const x of Array.isArray(v) ? v : [v]) {
          const o = x && typeof x === 'object' ? 'from' in x ? { sign: 'I', option: 'BT', low: x.from, high: x.to } : { sign: 'I', option: 'EQ', high: '', ...x } : { sign: 'I', option: /[*]/.test(x) ? 'CP' : 'EQ', low: x, high: '' };
          const row = field.getRowType().clone(); for (const k of ['sign', 'option', 'low', 'high']) row.get()[k].set(o[k] ?? ''); this.abap.statements.append({ source: row, target: field });
        }
      } else field.set(v === true ? 'X' : v === false ? '' : v);
    }
    if (must && this.abap.compare.initial(field instanceof types.Table ? new types.Character(1).set(field.array().length ? 'X' : '') : field)) throw new Error(`Fill in the required field ${name}`);
  }
  async flow(ev) {
    const guard = async f => { try { await f?.({}); } catch (e) { if (!(e instanceof Stop) || e.kind !== 'STOP') throw e; } };
    await guard(ev.init); ev.params(); await guard(ev.screen); this.list.top = ev.top; await guard(ev.start); await guard(ev.end);
  }
  stop(kind) { throw new Stop(kind); }
  async submit(name, params) {
    name = (typeof name === 'string' ? name : name.get()).trim().toUpperCase(); if (++this.depth > 5) throw new Error('SUBMIT nested too deeply');
    if (!this.all.has(name)) { this.messages.push(`Report ${name} is not in the custom code`); this.depth--; return; }
    const val = v => v?.array ? v.array().map(r => Object.fromEntries(['sign', 'option', 'low', 'high'].map(k => [k, r.get()[k].get()]))) : v?.get ? v.get() : v;
    const saved = [this.params, this.list.top, this.abap.builtin.sy.get().cprog.get()]; this.list.newLine(); this.list.top = null;
    await this.start(name, Object.fromEntries(Object.entries(params).map(([k, v]) => [k, val(v)])));
    [this.params, this.list.top] = saved; this.abap.builtin.sy.get().cprog.set(saved[2]); this.list.newLine(); this.depth--;
  }
  async message(o) {
    const g = v => v === undefined ? '' : typeof v === 'string' ? v : String(v.get()), id = g(o.id).trim().toUpperCase(), no = g(o.number).padStart(3, '0'), type = g(o.type).toUpperCase(), sy = this.abap.builtin.sy.get(), args = (o.with || []).map(x => this.list.text(x).trim());
    let text = o.exceptionOrText ? g(o.exceptionOrText) : this.db.sql.prepare('SELECT TEXT FROM T100 WHERE SPRSL=? AND ARBGB=? AND MSGNR=?').get('E', id, no)?.TEXT ?? `${id}${no} ${args.map((_, i) => '&' + (i + 1)).join(' ')}`;
    let n = 0; text = text.replace(/&(\d)?/g, (_, d) => args[d ? d - 1 : n++] ?? '').trimEnd(); sy.msgid.set(id); sy.msgno.set(no); sy.msgty.set(type); args.forEach((a, i) => sy['msgv' + (i + 1)]?.set(a));
    if (o.into) o.into.set(text); else { this.messages.push(`${type}: ${text}`); if ('EAX'.includes(type)) throw new Stop('MESSAGE'); }
    return text;
  }
}

// The database driver the runtime expects, on top of Node's own SQLite. Reads the file directly.
class Client {
  constructor(sql, write, clients) { this.sql = sql; this.canWrite = write; this.name = 'sqlite'; this.open = false; this.names = null; this.clients = clients; }
  async connect() {} async disconnect() {} async execute(s) { for (const x of [s].flat()) if (x) this.sql.exec(x); }
  async beginTransaction() { if (!this.open) { this.sql.exec('BEGIN'); this.open = true; } } async commit() { if (this.open) { this.sql.exec('COMMIT'); this.open = false; } } async rollback() { if (this.open) { this.sql.exec('ROLLBACK'); this.open = false; } }
  async change(s) { if (!this.canWrite) throw new Error(`The program changes data (${s.slice(0, 60)}). Pass { write: true } on a copy of the database`); await this.beginTransaction(); try { const dbcnt = Number(this.sql.prepare(s).run().changes); return { subrc: dbcnt ? 0 : 4, dbcnt }; } catch (e) { if (/no such/.test(e.message)) throw e; return { subrc: 4, dbcnt: 0 }; } }
  delete(o) { return this.change(`DELETE FROM ${o.table}${o.where ? ' WHERE ' + o.where : ''}`); }
  update(o) { return this.change(`UPDATE ${o.table} SET ${o.set.join(', ')} WHERE ${o.where}`); }
  insert(o) { return this.change(`INSERT INTO ${o.table} (${o.columns.map(c => `"${c}"`).join(',')}) VALUES (${o.values.join(',')})`); }
  text(o) { return o.select.replace(/'((?:[^']|'')*)'/g, (_, x) => `'${x.trimEnd()}'`).replace(/ UP TO (\d+) ROWS(.*)/is, '$2 LIMIT $1').replace(/ ORDER BY PRIMARY KEY/i, o.primaryKey ? ' ORDER BY ' + o.primaryKey.join(', ') : '').replace(/ ASCENDING/ig, ' ASC').replace(/ DESCENDING/ig, ' DESC').replace(/~/g, '.').replace(/ LIMIT 0$/, ''); }
  // Open SQL reads only the logon client. The key starts with MANDT, so this also makes the reads fast.
  scoped(s) {
    const m = s.replace(/'(?:[^']|'')*'/g, x => "'" + '_'.repeat(x.length - 2) + "'"), find = (re, i = 0) => { let d = 0; for (; i < m.length; i++) { if (m[i] === '(') d++; else if (m[i] === ')') d--; else if (!d && m[i] === ' ' && re.test(m.slice(i, i + 12))) return i; } return -1; };
    const from = find(/^ FROM /i); if (from < 0) return s; const end = find(/^ (GROUP BY|ORDER BY|HAVING|LIMIT) /i, from), stop = end < 0 ? s.length : end, w = find(/^ WHERE /i, from), src = m.slice(from, w < 0 ? stop : w), conds = [];
    for (const [, left, t, a] of src.matchAll(/(LEFT (?:OUTER )?JOIN |FROM |JOIN )"?(\w+)"?(?: AS "?(\w+)"?)?/gi)) if (!/^LEFT/i.test(left) && this.clients.has(t.toUpperCase())) conds.push(`"${a ?? t}"."mandt" = '800'`);
    if (!conds.length) return s; return w < 0 ? `${s.slice(0, stop)} WHERE ${conds.join(' AND ')}${s.slice(stop)}` : `${s.slice(0, w)} WHERE ${conds.join(' AND ')} AND (${s.slice(w + 7, stop)})${s.slice(stop)}`;
  }
  prep(s) { const st = this.sql.prepare(this.scoped(s)); st.setReturnArrays(true); return [st, st.columns().map(c => c.name.toLowerCase())]; }
  // names: without CORRESPONDING the first column goes to the first field, whatever it is called.
  row(cols, r) { const o = {}, c = this.names ?? cols; for (let i = 0; i < cols.length; i++) if (c[i]) o[c[i]] = r[i]; return o; }
  async select(o) { const s = this.text(o); let st, cols; try { [st, cols] = this.prep(s); } catch (e) { throw new Error(`${e.message} in ${s.slice(0, 300)}`); } return { rows: st.all().map(r => this.row(cols, r)) }; }
  async openCursor(o) { const [st, cols] = this.prep(this.text(o)), it = st.iterate(); return { fetchNextCursor: async n => { const rows = []; for (let x; rows.length < (n || Infinity) && !(x = it.next()).done;) rows.push(this.row(cols, x.value)); return { rows }; }, closeCursor: async () => it.return?.() }; }
}

// The list: a page of text lines with a cursor, as the WRITE statement sees it. Numbers are shown as 1,234.50 and dates as 31.12.2026.
class List {
  constructor(types) { this.t = types; this.out = []; this.cur = null; this.col = 0; this.f = {}; this.top = null; this.busy = false; this.fresh = true; }
  lines() { return [...this.out, ...(this.cur === null ? [] : [this.cur])].map(l => l.trimEnd()); }
  newLine() { if (this.cur !== null) this.out.push(this.cur); this.cur = null; this.col = 0; }
  async head() { if (!this.top || this.busy || !this.fresh) return; this.busy = true; this.fresh = false; const f = this.f; this.f = {}; await this.top({}); this.newLine(); this.f = f; this.busy = false; }
  async fmt(f) { if (!f.to) await this.head(); this.f = f; }
  async uline(n = 120) { await this.head(); this.newLine(); this.out.push('-'.repeat(n)); }
  async skip(n = 1) { await this.head(); n = typeof n === 'number' ? n : n.get(); this.newLine(); for (let i = 0; i < n; i++) this.out.push(''); }
  text(v, f = {}) {
    const t = this.t; while (v instanceof t.FieldSymbol) v = v.getPointer(); if (typeof v === 'string' || typeof v === 'number') return String(v);
    if (v instanceof t.Date) { const s = v.get(); return s === '00000000' ? f.nozero ? '' : '00.00.0000' : `${s.slice(6, 8)}.${s.slice(4, 6)}.${s.slice(0, 4)}`; }
    if (v instanceof t.Time) { const s = v.get(); return `${s.slice(0, 2)}:${s.slice(2, 4)}:${s.slice(4, 6)}`; }
    if (v instanceof t.Packed || v instanceof t.Integer || v instanceof t.Float) {
      const dec = f.dec ?? (v instanceof t.Packed ? v.getDecimals() : 0), s = v instanceof t.Packed ? v.toFixed(dec) : Number(v.getRaw?.() ?? v.get()).toFixed(v instanceof t.Float ? dec || 2 : 0);
      if (f.nozero && !Number(s)) return ''; const neg = s[0] === '-', [a, b] = s.replace('-', '').split('.'); return a.replace(/\B(?=(\d{3})+$)/g, ',') + (b ? '.' + b : '') + (neg ? '-' : f.nosign ? '' : ' ');
    }
    if (v instanceof t.Structure) return Object.values(v.get()).map(x => this.text(x)).join('');
    let s = String(v.get()); if (f.alpha) s = s.replace(/^0+(?=.)/, ''); if (f.nozero && /^0*$/.test(s)) s = ''; return s;
  }
  width(v) { const t = this.t; while (v instanceof t.FieldSymbol) v = v.getPointer(); if (v instanceof t.Packed) { const d = v.getLength() * 2 - 1, i = d - v.getDecimals(); return d + (v.getDecimals() ? 1 : 0) + Math.floor((i - 1) / 3) + 1; } if (v instanceof t.Integer) return 11; return typeof v === 'object' && v.getLength && !(v instanceof t.Date) && !(v instanceof t.Time) ? v.getLength() : 0; }
  write(v, o = {}) {
    const f = this.f, t = this.t; this.f = {}; let raw = v; while (raw instanceof t.FieldSymbol) raw = raw.getPointer();
    const num = raw instanceof t.Packed || raw instanceof t.Integer || raw instanceof t.Float; let s = this.text(v, f);
    if (o.target) { const n = o.target.getLength?.() ?? 0; o.target.set(num && !f.left ? s.padStart(n) : s); return; }
    if (f.nl || o.newLine) this.newLine(); this.cur ??= '';
    const w = f.len ?? (this.width(raw) || s.length);
    if (num && s.length > w) { s = s.trimEnd(); if (s.length > w) s = s.replaceAll(',', ''); if (s.length > w) s = '*' + s.slice(s.length - w + 1); }
    s = (num && !f.left) || f.right ? s.trim() === s.trimEnd() && num ? s.padStart(w) : s.trimEnd().padStart(w) : f.center ? s.trimEnd().padStart(Math.floor((w + s.trimEnd().length) / 2)).padEnd(w) : s.padEnd(w); s = s.slice(0, w);
    const at = f.pos ? f.pos - 1 : this.col; this.cur = this.cur.padEnd(at).slice(0, at) + s + this.cur.slice(at + s.length); this.col = at + s.length + (f.nogap ? 0 : 1); this.fresh = false;
  }
  table(rows, cols) { this.newLine(); const all = [cols.map(c => c.text), ...rows.map(r => cols.map(c => { const x = r.get()[c.name]; return x === undefined ? '' : this.text(x, c.alpha ? { alpha: 1 } : {}).trim(); }))], w = cols.map((_, i) => Math.max(...all.map(r => r[i].length))); all.forEach((r, i) => { this.out.push(r.map((x, j) => i && cols[j].num ? x.padStart(w[j]) : x.padEnd(w[j])).join(' | ')); if (!i) this.out.push(w.map(n => '-'.repeat(n)).join('-+-')); }); }
}

// A few SAP function modules that classic reports call.
function standardFunctions(abap, job) {
  const F = abap.FunctionModules, { types } = lib.rt, s = v => v === undefined ? '' : String(v.get()), alphaIn = (v, n) => /^\d+$/.test(v.trim()) ? v.trim().padStart(n, '0') : v;
  const fiscal = d => +d.slice(4, 6) >= 4 ? [d.slice(0, 4), String(+d.slice(4, 6) - 3).padStart(3, '0')] : [String(+d.slice(0, 4) - 1), String(+d.slice(4, 6) + 9).padStart(3, '0')];
  F.CONVERSION_EXIT_ALPHA_INPUT = async i => i.importing.output.set(alphaIn(s(i.exporting.input), i.importing.output.getLength()));
  F.CONVERSION_EXIT_ALPHA_OUTPUT = async i => i.importing.output.set(s(i.exporting.input).replace(/^0+(?=.)/, ''));
  F.DATE_TO_PERIOD_CONVERT = F.FI_PERIOD_DETERMINE = async i => { const [y, p] = fiscal(s(i.exporting.i_date ?? i.exporting.i_budat)); i.importing.e_gjahr?.set(y); (i.importing.e_buper ?? i.importing.e_monat)?.set(i.importing.e_monat ? p.slice(1) : p); };
  F.GET_CURRENT_YEAR = async i => { const [y] = fiscal(s(i.exporting?.date) || abap.builtin.sy.get().datum.get()); i.importing.curry?.set(y); };
  F.RP_LAST_DAY_OF_MONTHS = async i => { const d = s(i.exporting.day_in), x = new Date(Date.UTC(+d.slice(0, 4), +d.slice(4, 6), 0)); i.importing.last_day_of_month.set(d.slice(0, 6) + String(x.getUTCDate()).padStart(2, '0')); };
  F.SAPGUI_PROGRESS_INDICATOR = async () => {};
  F.REUSE_ALV_FIELDCATALOG_MERGE = async () => {};
  F.REUSE_ALV_GRID_DISPLAY = F.REUSE_ALV_LIST_DISPLAY = async i => {
    const tab = i.tables.t_outtab, row = tab.getRowType().get(), cat = i.exporting?.it_fieldcat; const cols = cat?.array().length ? cat.array().map(r => r.get()).filter(r => !s(r.no_out)?.trim()).map(r => { const name = s(r.fieldname).trim().toLowerCase(); return { name, text: (s(r.seltext_l) || s(r.seltext_m) || s(r.seltext_s) || name).trim() || name, alpha: s(r.no_zero) === 'X' }; }) : Object.keys(row).map(name => ({ name, text: name }));
    for (const c of cols) c.num = row[c.name] instanceof types.Packed || row[c.name] instanceof types.Integer; job.list.table(tab.array(), cols);
  };
}

// ---- compile -------------------------------------------------------------------------------------------------
const memo = new Map();
async function compile(name, all, extra = {}) {
  const src = all.get(name); if (!src) throw new Error(`Program ${name} is not in the sources`);
  const inc = expand(src, all), fms = needed(inc, all), key = createHash('sha256').update([VERSION, inc, ...fms.map(f => f.text), JSON.stringify(extra)].join('\0')).digest('hex').slice(0, 20), dir = here(`./.cache/${key}/`);
  if (memo.has(key)) return memo.get(key);
  if (!existsSync(dir)) {
    const { Transpiler, core } = load(), files = [], add = (f, c) => files.push(new core.MemoryFile(f, c)), low = name.toLowerCase();
    add(`${low}.prog.abap`, adapt(inc));
    const groups = Map.groupBy(fms, f => f.group); for (const [g, list] of groups) functionGroup(g.toLowerCase(), list, all, add);
    ddic([inc, ...fms.map(f => f.text)].join('\n'), { ...dictionary, ...STRUCTURES, ...extra }, add); if (/\bslis\b/i.test(inc)) { add('slis.type.abap', SLIS); add('slis.type.xml', xml('LCL_OBJECT_TYPE', '<DDTEXT>ALV types</DDTEXT>')); }
    const out = await new Transpiler({ addCommonJS: false, unknownTypes: 'runtimeError', ignoreSourceMap: true }).run(new core.Registry().addFiles(files)); const tmp = here(`./.cache/tmp-${process.pid}-${key}/`); mkdirSync(tmp, { recursive: true });
    const keep = out.objects.filter(o => ['PROG', 'FUGR', 'TYPE', 'TABL', 'DTEL'].includes(o.object.type)); for (const o of keep) writeFileSync(tmp + o.filename.replace(/[^\w.]/g, '_'), o.chunk.getCode().replace(/\.get\(\)\.(\/[a-z0-9_/]+)(?=\.get\(\))/g, '.get()["$1"]'));
    writeFileSync(tmp + 'index.json', JSON.stringify({ main: keep.find(o => o.object.type === 'PROG').filename, modules: keep.filter(o => o.object.type !== 'PROG').map(o => o.filename.replace(/[^\w.]/g, '_')) }));
    try { renameSync(tmp, dir); } catch (e) { if (!existsSync(dir)) throw e; }
  }
  const ix = JSON.parse(readFileSync(dir + 'index.json')), r = { main: dir + ix.main, modules: ix.modules.map(m => dir + m), slow: /\b(ASSIGNING|REFERENCE INTO)\b|^\s*(MODIFY|ASSIGN)\b/im.test(inc) }; memo.set(key, r); return r;
}
function expand(src, all, depth = 0) {
  if (depth > 5) throw new Error('INCLUDE nested too deeply');
  return src.split('\n').map(l => { const m = /^\s*INCLUDE\s+(\w+)\s*\./i.exec(l); if (!m || /^(structure|type)$/i.test(m[1])) return l; const t = all.get(m[1].toUpperCase()); if (!t) throw new Error(`Include ${m[1]} is missing`); return expand(t, all, depth + 1); }).join('\n');
}
// The custom function modules a program can reach. With a dynamic call that may be any of them.
function needed(src, all) {
  const isFm = t => /^\s*FUNCTION\s/im.test(t), out = new Map(), todo = [src]; const groups = functionGroups;
  while (todo.length) { const r = references(todo.pop(), () => false); const names = [...r.functions, ...([...r.dynamic].some(d => d[0] !== '(') ? [...all.keys()].filter(n => /^Z_/.test(n)) : [])]; for (const n of names) if (all.has(n) && isFm(all.get(n)) && !out.has(n)) { out.set(n, { name: n, text: all.get(n), group: groups(n) }); todo.push(all.get(n)); } }
  return [...out.values()].sort((a, b) => a.name < b.name ? -1 : 1);
}

const DECL = /^(REPORT|PROGRAM|TABLES|TYPES|DATA|CONSTANTS|PARAMETERS?|SELECT-OPTIONS|RANGES|FIELD-SYMBOLS|TYPE-POOLS|INCLUDE (?:STRUCTURE|TYPE)|SELECTION-SCREEN)\b/;
const EVENTS = [[/^INITIALIZATION$/, 'init'], [/^AT SELECTION-SCREEN/, 'screen'], [/^START-OF-SELECTION$/, 'start'], [/^END-OF-SELECTION$/, 'end'], [/^TOP-OF-PAGE/, 'top'], [/^(AT LINE-SELECTION|AT USER-COMMAND|LOAD-OF-PROGRAM|END-OF-PAGE)/, 'none']];
const kernel = js => { if (js.includes("'")) js = js.replaceAll("'", '"'); return `WRITE '@KERNEL ${js}'.`; };
// Rewrites a report into the subset the transpiler knows: each event becomes a FORM, list statements become calls to the runner.
function adapt(src) {
  const decl = [], forms = [], ev = {}, fields = [], defaults = []; let block = 'start', form = null;
  for (const st of statements(src)) {
    const text = outside(st.text, x => x.replace(/\bsy-repid\b/gi, 'sy-cprog')), u = outside(text, x => x.toUpperCase());
    const e = !form && EVENTS.find(([re]) => re.test(u)); if (e) { block = e[1]; ev[block] ??= []; continue; }
    if (/^FORM\s/.test(u)) form = forms;
    if (!form && DECL.test(u)) {
      if (/^SELECTION-SCREEN/.test(u)) continue;
      const p = /^(PARAMETERS?|SELECT-OPTIONS) (\w+)/.exec(u); if (p) fields.push({ name: p[2].toLowerCase(), must: /OBLIGATORY/.test(u) });
      if (/^PARAM/.test(u)) { const [d, dflt] = parameter(text); decl.push(d); if (dflt) defaults.push(dflt); continue; }
      decl.push(/^REPORT|^PROGRAM/.test(u) ? u.split(' ').slice(0, 2).join(' ') + '.' : text + '.'); continue;
    }
    (form ?? (ev[block] ??= [])).push(...adaptOne(text, u)); if (u === 'ENDFORM') form = null;
  }
  const name = b => ev[b]?.length ? 'evt_' + b : 'null';
  const main = [...defaults, kernel(`await abap.rt.flow({init: ${name('init')}, params: () => {`), ...fields.map(f => kernel(`abap.rt.param("${f.name}", ${f.name}, ${f.must});`)), kernel(`}, screen: ${name('screen')}, start: ${name('start')}, end: ${name('end')}, top: ${name('top')}});`)];
  return [...decl, ...main, ...Object.entries(ev).filter(([b, l]) => l.length && b !== 'none').flatMap(([b, l]) => [`FORM evt_${b}.`, ...l, 'ENDFORM.']), ...forms].join('\n') + '\n';
}
// PARAMETERS becomes plain DATA plus an assignment of its default value.
function parameter(text) {
  const [, name, len = '', rest] = /^PARAMETERS?\s+(\w+)(\(\d+\))?\s*(.*)$/is.exec(text), d = /\bDEFAULT\s+('(?:[^']|'')*'|\S+)/i.exec(rest);
  const type = rest.replace(d?.[0] ?? '', '').replace(/\b(OBLIGATORY|LOWER CASE|NO-DISPLAY|VALUE CHECK|AS CHECKBOX|RADIOBUTTON GROUP \w+|USER-COMMAND \w+|MODIF ID \w+|MEMORY ID \w+|MATCHCODE OBJECT \w+|VISIBLE LENGTH \d+)\b/gi, '').trim();
  return [`DATA ${name}${len} ${type || 'TYPE c'}.`, d && `${name} = ${d[1]}.`];
}
// The JavaScript name of an ABAP field, or a literal.
function js(x) { if (/^['`]/.test(x)) return JSON.stringify(x.slice(1, -1)); if (/^\d+$/.test(x)) return x; const [a, ...rest] = x.toLowerCase().split('-'); const base = a === 'sy' ? 'abap.builtin.sy' : a.startsWith('<') ? `fs_${a.slice(1, -1)}_` : a; return [base, ...rest].join('.get().'); }
function adaptOne(text, u) {
  let m;
  if (/^WRITE\b/.test(u)) return list(text);
  if (/^ULINE/.test(u)) { m = /\((\d+)\)/.exec(u); return [kernel(`await abap.rt.list.uline(${m?.[1] ?? ''});`)]; }
  if ((m = /^SKIP(?: (\d+))?$/.exec(u))) return [kernel(`await abap.rt.list.skip(${m[1] ?? 1});`)];
  if (/^(NEW-PAGE|NEW-LINE)/.test(u)) return [kernel('abap.rt.list.newLine();')];
  if (/^(FORMAT|SET PF-STATUS|SET TITLEBAR|HIDE|POSITION|RESERVE|DETAIL|SET BLANK|PRINT-CONTROL|BREAK-POINT|SET CURSOR|WAIT)/.test(u)) return [];
  if (/^STOP$/.test(u)) return [kernel('abap.rt.stop("STOP");')];
  if (/^LEAVE (PROGRAM|LIST-PROCESSING|TO)/.test(u)) return [kernel('abap.rt.stop("LEAVE");')];
  if ((m = /^SUBMIT (\S+)(.*)$/i.exec(text))) {
    const name = m[1][0] === '(' ? js(m[1].slice(1, -1)) : JSON.stringify(m[1].toUpperCase()), w = [...m[2].matchAll(/WITH (\w+) (?:=|EQ|IN) ('[^']*'|\S+)/gi)].map(([, a, b]) => `"${a.toLowerCase()}": ${js(b)}`);
    return [kernel(`await abap.rt.submit(${name}, {${w.join(', ')}});`), ...(/AND RETURN/i.test(m[2]) ? [] : [kernel('abap.rt.stop("LEAVE");')])];
  }
  if ((m = /^(\w+)\[\] = (\w+)\[\]$/.exec(text))) return [`REFRESH ${m[1]}.`, `APPEND LINES OF ${m[2]} TO ${m[1]}.`];
  // Statements that work on a header line or a TABLES work area without naming it.
  if ((m = /^READ TABLE (\w+) /i.exec(text)) && !/\b(INTO|ASSIGNING|TRANSPORTING NO FIELDS)\b/.test(u)) return [`READ TABLE ${m[1]} INTO ${m[1]} ${text.slice(m[0].length)}.`];
  if ((m = /^SELECT (?:SINGLE )?\* FROM (\w+)/i.exec(text)) && !/\b(INTO|APPENDING)\b/.test(u)) return [`${m[0]} INTO ${m[1]}${text.slice(m[0].length)}.`];
  // Columns go into the fields from left to right, unless CORRESPONDING is written.
  if (!/^SELECT (SINGLE )?\*/.test(u) && (m = /^SELECT (SINGLE )?(.*?) (?:FROM|INTO|APPENDING) /s.exec(u)) && !/\bCORRESPONDING\b|\bINTO\s*\(/.test(u)) {
    const loop = !m[1] && !/\b(INTO|APPENDING) TABLE\b/.test(u), many = m[2].replace(/\([^)]*\)/g, '').trim().includes(' ');
    if (!loop) return [kernel('abap.rt.inOrder = true;'), text + '.', kernel('abap.rt.inOrder = false;')]; if (many && !/ AS /.test(u)) throw new Error(`Not supported by the runner, write INTO (a, b) or CORRESPONDING: ${text.slice(0, 80)}`);
  }
  return [text + '.'];
}
function list(text) {
  const m = /^WRITE\s*(?:AT\s+)?(\/)?(\d+)?(?:\((\d+)\))?(?:\s+|$)(.*)$/is.exec(text) ?? /^WRITE\s*(\/)?()()(.*)$/is.exec(text); let [, nl, pos, len, rest] = m; rest = rest.trim();
  if (!rest) return [kernel('await abap.rt.list.fmt({}); abap.rt.list.newLine();')];
  const lit = /^('(?:[^']|'')*')(?:\((\w{3})\))?/.exec(rest); let what = lit ? lit[1] : rest.split(' ')[0], opt = rest.slice(lit ? lit[0].length : what.length).trim();
  const own = !lit && /^([\w<>~-]+)\((\d+)\)$/.exec(what); if (own) { what = own[1]; len = own[2]; } if (/^sy-uline$/i.test(what)) return [kernel(`await abap.rt.list.uline(${len ?? ''});`)];
  if (/^sy-vline$/i.test(what)) what = "'|'";
  const o = outside(opt, x => x.toUpperCase()), to = /\bTO (\S+)/.exec(opt.replace(/\bto\b/, 'TO'));
  const f = { nl: nl && 1, pos: pos && +pos, len: len && +len, nozero: /NO-ZERO/.test(o) && 1, nogap: /NO-GAP/.test(o) && 1, left: /LEFT-JUSTIFIED/.test(o) && 1, right: /RIGHT-JUSTIFIED/.test(o) && 1, center: /CENTERED/.test(o) && 1, nosign: /NO-SIGN/.test(o) && 1, alpha: /==ALPHA/.test(opt) && 1, dec: /DECIMALS (\d)/.exec(o)?.[1], to: to && 1 };
  const clean = Object.fromEntries(Object.entries(f).filter(([, v]) => v).map(([k, v]) => [k, +v])); if (what === "''") what = "' '";
  return [kernel(`await abap.rt.list.fmt(${JSON.stringify(clean)});`), `WRITE ${what}${to ? ' TO ' + to[1] : ''}.`];
}

// ---- dictionary objects in the abapGit format ----------------------------------------------------------------
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const xml = (ser, body) => `<?xml version="1.0" encoding="utf-8"?>\n<abapGit version="v1.0.0" serializer="${ser}" serializer_version="v1.0.0"><asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0"><asx:values>${body}</asx:values></asx:abap></abapGit>`;
const SQLT = { INT2: 'INT2', INT1: 'INT1', LCHR: 'CHAR', LRAW: 'CHAR', PREC: 'INT2' };
function ddic(text, tabs, add) {
  const words = new Set((text.toUpperCase().match(/[A-Z_][A-Z0-9_]*/g) || [])), elems = new Map(), six = n => String(n).padStart(6, '0'), typ = f => `<DATATYPE>${SQLT[f.type] ?? f.type}</DATATYPE><LENG>${six(f.len)}</LENG><DECIMALS>${six(f.dec)}</DECIMALS>`;
  for (const [n, t] of Object.entries(tabs)) {
    const fields = t.fields.filter(f => !['RAW', 'RSTR', 'STRG', 'LRAW'].includes(f.type)); for (const f of fields) if (f.elem && words.has(f.elem) && !elems.has(f.elem)) elems.set(f.elem, f);
    if (words.has(n)) add(`${n.toLowerCase()}.tabl.xml`, xml('LCL_OBJECT_TABL', `<DD02V><TABNAME>${n}</TABNAME><DDLANGUAGE>E</DDLANGUAGE><TABCLASS>${t.category === 'INTTAB' ? 'INTTAB' : 'TRANSP'}</TABCLASS><DDTEXT>${esc(t.text)}</DDTEXT></DD02V><DD03P_TABLE>${fields.map(f => `<DD03P><FIELDNAME>${f.name}</FIELDNAME>${f.key ? '<KEYFLAG>X</KEYFLAG>' : ''}<ADMINFIELD>0</ADMINFIELD>${typ(f)}</DD03P>`).join('')}</DD03P_TABLE>`));
  }
  for (const [n, f] of elems) if (!tabs[n]) add(`${n.toLowerCase()}.dtel.xml`, xml('LCL_OBJECT_DTEL', `<DD04V><ROLLNAME>${n}</ROLLNAME><DDLANGUAGE>E</DDLANGUAGE><DDTEXT>${esc(f.text)}</DDTEXT>${typ(f)}</DD04V>`));
}
// The parameters of a function module stand in its comment block, as SE37 writes them.
export function functionInterface(text) {
  const r = { IMPORTING: [], EXPORTING: [], TABLES: [], CHANGING: [], EXCEPTIONS: [] }; let cur;
  for (const l of text.split('\n')) { const m = /^\*"\s+(.*?)\s*$/.exec(l); if (!m) continue; if (r[m[1]]) { cur = m[1]; continue; } if (!cur || !m[1]) continue; const p = /^(?:(?:VALUE|REFERENCE)\((\w+)\)|(\w+))(?:\s+(TYPE|LIKE|STRUCTURE)\s+(\S+))?(?:\s+(OPTIONAL|DEFAULT\s+(\S+)))?/.exec(m[1]); if (p) r[cur].push({ name: p[1] || p[2], value: /^VALUE/.test(m[1]), type: p[4], how: p[3], optional: !!p[5], def: p[6] }); }
  return r;
}
function functionGroup(g, list, all, add) {
  const G = g.toUpperCase(), items = list.map(f => { const i = functionInterface(f.text), one = (p, tag) => `<${tag}><PARAMETER>${p.name}</PARAMETER>${p.value ? '' : '<REFERENCE>X</REFERENCE>'}${p.optional ? '<OPTIONAL>X</OPTIONAL>' : ''}${p.def ? `<DEFAULT>${esc(p.def)}</DEFAULT>` : ''}<${tag === 'RSTBL' ? 'DBSTRUCT' : 'TYP'}>${p.type}</${tag === 'RSTBL' ? 'DBSTRUCT' : 'TYP'}></${tag}>`;
    return `<item><FUNCNAME>${f.name}</FUNCNAME><SHORT_TEXT>x</SHORT_TEXT><IMPORT>${i.IMPORTING.map(p => one(p, 'RSIMP')).join('')}</IMPORT><EXPORT>${i.EXPORTING.map(p => one(p, 'RSEXP')).join('')}</EXPORT><CHANGING>${i.CHANGING.map(p => one(p, 'RSCHA')).join('')}</CHANGING><TABLES>${i.TABLES.map(p => one(p, 'RSTBL')).join('')}</TABLES><EXCEPTION>${i.EXCEPTIONS.map(p => `<RSEXC><EXCEPTION>${p.name}</EXCEPTION></RSEXC>`).join('')}</EXCEPTION></item>`; });
  add(`${g}.fugr.xml`, xml('LCL_OBJECT_FUGR', `<AREAT>x</AREAT><INCLUDES><SOBJ_NAME>L${G}TOP</SOBJ_NAME><SOBJ_NAME>SAPL${G}</SOBJ_NAME></INCLUDES><FUNCTIONS>${items.join('')}</FUNCTIONS>`));
  add(`${g}.fugr.l${g}top.abap`, `FUNCTION-POOL ${g}.\n`); add(`${g}.fugr.sapl${g}.abap`, `INCLUDE l${g}top.\nINCLUDE l${g}uxx.\n`);
  for (const f of list) add(`${g}.fugr.${f.name.toLowerCase()}.abap`, statements(f.text).flatMap(({ text }) => adaptOne(text, outside(text, x => x.toUpperCase()))).join('\n') + '\n');
}
// SAP structures (not tables) that batch input programs use.
const struc = s => ({ text: 'Structure', category: 'INTTAB', fields: s.split(' ').map(f => { const [name, type, len] = f.split(':'); return { name, type, len: +len, dec: 0, elem: '' }; }) });
const STRUCTURES = {
  BDCDATA: struc('PROGRAM:CHAR:40 DYNPRO:NUMC:4 DYNBEGIN:CHAR:1 FNAM:CHAR:132 FVAL:CHAR:132'),
  BDCMSGCOLL: struc('TCODE:CHAR:20 DYNAME:CHAR:40 DYNUMB:CHAR:4 MSGTYP:CHAR:1 MSGSPRA:CHAR:1 MSGID:CHAR:20 MSGNR:CHAR:3 MSGV1:CHAR:100 MSGV2:CHAR:100 MSGV3:CHAR:100 MSGV4:CHAR:100'),
};
const SLIS = `TYPE-POOL slis.
TYPES: slis_fieldname(30) TYPE c, slis_formname(30) TYPE c.
TYPES: BEGIN OF slis_fieldcat_alv, row_pos TYPE i, col_pos TYPE i, fieldname TYPE slis_fieldname, tabname TYPE slis_fieldname, cfieldname TYPE slis_fieldname, qfieldname TYPE slis_fieldname,
  key(1) TYPE c, no_out(1) TYPE c, do_sum(1) TYPE c, no_zero(1) TYPE c, hotspot(1) TYPE c, just(1) TYPE c, outputlen TYPE i, seltext_l(40) TYPE c, seltext_m(20) TYPE c, seltext_s(10) TYPE c, ref_fieldname(30) TYPE c, ref_tabname(30) TYPE c, END OF slis_fieldcat_alv.
TYPES: slis_t_fieldcat_alv TYPE STANDARD TABLE OF slis_fieldcat_alv WITH DEFAULT KEY.
TYPES: BEGIN OF slis_layout_alv, zebra(1) TYPE c, colwidth_optimize(1) TYPE c, window_titlebar(70) TYPE c, END OF slis_layout_alv.
TYPES: BEGIN OF slis_sortinfo_alv, spos TYPE i, fieldname TYPE slis_fieldname, up(1) TYPE c, down(1) TYPE c, subtot(1) TYPE c, END OF slis_sortinfo_alv.
TYPES: slis_t_sortinfo_alv TYPE STANDARD TABLE OF slis_sortinfo_alv WITH DEFAULT KEY.
`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [db, prog, params = '{}', opts = '{}'] = process.argv.slice(2); if (!prog) { console.error('node run.js DATABASE PROGRAM \'{"p_bukrs":"1000"}\' \'{"seed":"ravi","date":"20261130"}\''); process.exit(1); }
  const r = await runReport(db, prog, JSON.parse(params), JSON.parse(opts)); for (const m of r.messages) console.error(m); console.log(r.join('\n')); for (const [k, v] of Object.entries(r.files)) console.log(`--- file ${k}\n${v}`);
}
