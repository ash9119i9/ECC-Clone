// The ODP replication interface (RODPS_REPL_*) for the DataSources of the service API, context SAPI. landscape/extractors.js says which there are and how each one reads.
// SAP no longer permits this interface for programs that aren't SAP's (note 3255746), and since the security notes of June 2026 a patched system refuses them. So it is off unless createRfc gets { odp: true }.
// The database of the stand-in doesn't move. A first delta request delivers everything, the next one delivers nothing. With { odpInit: 'YYYYMMDD' } the first one stops at that day and the next one brings what changed after it.
import { SOURCES, fieldsOf } from '../landscape/extractors.js';
import { raise, value, inRange } from './interfaces.js';
import { formatPacked } from './format.js';
import { message, TEXT } from './bapi.js';

Object.assign(TEXT, {
  'RODPS_REPL 500': 'Source &1 does not support deltas', 'RODPS_REPL 503': 'No data for source &1 available to repeat request', 'RODPS_REPL 505': 'Pointer &1 does not contain source &2 or is no longer available', 'RODPS_REPL 511': 'Package &1 has not been extracted yet',
  'RODPS_REPL 512': 'Pointer &1 must first be closed', 'RODPS_REPL 515': 'No subscription found for &1 &2 &3 &4. Reset not required.', 'RODPS_REPL 518': 'Source &1 not found or not released (program RODPS_OS_EXPOSE)', 'RODPS_REPL 519': '&1 is not a valid context',
});
export const REFUSED = 'The ODP replication interface is not permitted for programs that are not SAP\'s (SAP note 3255746). The stand-in answers with { odp: true } or --odp 1';
const CHUNK = 250, SEMANTICS = { TRAN: 'F', ATTR: 'P', TEXT: 'T' }, q = n => `"${n}"`;
const width = f => f.num ? Math.max(f.len, f.dec + 1) + 2 : f.len; // room for the point and the sign
const QUEUE = [{ name: 'ODQ_CHANGEMODE', type: 'CHAR', len: 1, dec: 0, text: 'Change mode of a data record in the delta', num: false }, { name: 'ODQ_ENTITYCNTR', type: 'DEC', len: 19, dec: 0, text: 'Number of data units', num: true }];

export function odp({ db, exists, one, rights = () => true, mandt, today, allowed = false, init = '' }) {
  const subs = new Map(), requests = new Map(); let count = 0;
  db.sql.function('sap_days', { deterministic: true }, (d, n) => { if (!+d) return ''; const x = new Date(Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6) + Number(n))); return x.toISOString().slice(0, 10).replaceAll('-', ''); });
  const released = n => { const s = Object.hasOwn(SOURCES, n) && exists.has('ROOSATTR') && one('ROOSATTR', { OLTPSOURCE: n })?.EXPOSE_EXTERNAL === 'X' && one('ROOSOURCE', { OLTPSOURCE: n, OBJVERS: 'A' }); return s ? { ...SOURCES[n], delta: s.DELTA } : null; };
  const fields = n => { const s = released(n); return [...fieldsOf(n), ...(s.delta ? QUEUE : [])]; };
  const error = (key, ...v) => ({ T: { ET_RETURN: [message('E', `RODPS_REPL ${key}`, ...v)] } }), say = text => ({ T: { ET_RETURN: [{ TYPE: 'E', ID: 'RODPS_REPL', MESSAGE: text }] } });
  const check = p => p.I_CONTEXT !== 'SAPI' ? error('519', p.I_CONTEXT) : !released(p.I_ODPNAME) ? error('518', p.I_ODPNAME) : !rights('S_RO_OSOA', { OLTPSOURCE: p.I_ODPNAME, OSOAAPCO: released(p.I_ODPNAME).appl }) ? say(`No authorization to extract from ${p.I_ODPNAME} (S_RO_OSOA)`) : null;
  const key = p => [p.I_SUBSCRIBER_TYPE, p.I_SUBSCRIBER_NAME, p.I_SUBSCRIBER_PROCESS, p.I_ODPNAME].join('|');

  // The rows of a source as SQL. from, to: only what changed after or up to a day.
  function query(n, select, list, { from, to }) {
    const s = released(n), all = fieldsOf(n), m = s.main ?? 'x', w = [`${m}.MANDT=?`], args = [mandt], day = s.on && `(${s.on})`; if (s.where) w.push(`(${s.where})`);
    if (day && to) { w.push(`${day}<=?`); args.push(to); } if (day && from) { w.push(`${day}>?`); args.push(from); }
    const by = new Map(); for (const x of select) by.set(x.FIELDNAME, [...by.get(x.FIELDNAME) ?? [], { ...x, OPTION: x.OPT }]);
    for (const [f, l] of by) { const c = all.find(a => a.name === f), r = inRange(`(${c.sql})`, l, c); w.push(r.sql); args.push(...r.args); }
    const cols = list.map(f => f.name === 'ODQ_CHANGEMODE' ? `'${from ? 'U' : 'C'}'` : f.name === 'ODQ_ENTITYCNTR' ? '1' : f.sql ?? 'NULL'), st = db.sql.prepare(`SELECT ${cols.join(',')} FROM ${s.from} WHERE ${w.join(' AND ')}`); st.setReturnArrays(true); return st.iterate(...args);
  }
  const start = r => { r.rows = query(r.name, r.select, r.list, r); r.done = false; r.package = 0; r.last = null; r.next = undefined; };
  function record(r, row) { // one record: every field in its fixed width, cut into pieces of 250 bytes, here as hex digits
    const b = Buffer.from(r.list.map((f, i) => { const v = value(f, row[i]); return f.num ? formatPacked(v, width(f), f.dec) : v.padEnd(f.len); }).join(''), 'utf8').toString('hex').toUpperCase(), out = [];
    for (let i = 0; i < b.length; i += 2 * CHUNK) out.push({ DATA: b.slice(i, i + 2 * CHUNK), CONTINUATION: i + 2 * CHUNK < b.length ? 'X' : '' }); return out;
  }

  const F = {
    RODPS_REPL_CONTEXT_GET_LIST: () => ({ T: { ET_CONTEXT: [{ CONTEXT: 'SAPI', DESCRIPTION: 'DataSources/Extractors' }] } }),
    RODPS_REPL_ODP_GET_LIST(p) {
      if (p.I_CONTEXT !== 'SAPI') return error('519', p.I_CONTEXT); const like = p.I_SEARCH_PATTERN ? new RegExp(`^${p.I_SEARCH_PATTERN.replace(/[.\\^$()[\]{}|?]/g, '\\$&').replaceAll('+', '.').replaceAll('*', '.*')}$`, 'i') : /./;
      return { T: { ET_NODES: Object.keys(SOURCES).filter(n => (like.test(n) || like.test(SOURCES[n].text)) && released(n)).sort().map(n => ({ NODENAME: n, LANGU: 'E', DESCRIPTION: SOURCES[n].text, IS_FOLDER: '', SEMANTICS: SEMANTICS[SOURCES[n].type], DISPLAY_NAME: n })) } };
    },
    RODPS_REPL_ODP_GET_DETAIL(p) {
      const no = check(p); if (no) return no; const n = p.I_ODPNAME, s = released(n), l = fields(n);
      return { E: { E_SUPPORTS_FULL: 'X', E_SUPPORTS_DELTA: s.delta ? 'X' : '', E_SUPPORTS_REALTIME: '', E_DISPLAY_NAME: n, E_SEMANTICS: SEMANTICS[s.type] }, T: {
        ET_FIELDS: l.map(f => ({ NAME: f.name, TYPE: f.type, LENGTH: f.len, DECIMALS: f.dec, OUTPUTLENG: width(f), SEL_EQUAL: f.selectable ? 'X' : '', SEL_BETWEEN: f.selectable ? 'X' : '', SEL_PATTERN: f.selectable && !f.num ? 'X' : '', DELTAFIELD: f.name === 'ODQ_CHANGEMODE' ? 'C' : f.name === 'ODQ_ENTITYCNTR' ? 'E' : f.name === 'ROCANCEL' ? 'R' : '', DESCRIPTION: f.text, SIGNFLAG: f.num ? 'X' : '', TRANSFER: 'X' })),
        ET_TEXTS: l.map(f => ({ NAME: f.name, LANGU: 'E', TXTSH: f.text.slice(0, 20), TXTMD: f.text.slice(0, 40), TXTLG: f.text })), ET_DELTAMODES: s.delta ? [{ CHANGEMODE: 'C', ENTITYCOUNTER: 1, USED_FOR_DELTAINIT: 'X' }, { CHANGEMODE: 'U', ENTITYCOUNTER: 1 }] : [] } };
    },
    RODPS_REPL_ODP_OPEN(p) {
      const no = check(p); if (no) return no; const n = p.I_ODPNAME, s = released(n), k = key(p), mode = p.I_EXTRACTION_MODE || 'F', all = fields(n); if (!'FDR'.includes(mode)) return say(`Extraction mode ${mode} is not known`);
      for (const x of p.IT_SELECT) if (!all.find(f => f.name === x.FIELDNAME)?.selectable) return say(`Selection by ${x.FIELDNAME} is not possible for ${n}`);
      for (const x of p.IT_PROJECTION) if (!all.some(f => f.name === x.FIELDNAME)) return say(`${n} has no field ${x.FIELDNAME}`);
      const wanted = new Set(p.IT_PROJECTION.map(x => x.FIELDNAME)), r = { key: k, name: n, mode, select: p.IT_SELECT, list: wanted.size ? all.filter(f => wanted.has(f.name)) : all, state: subs.get(k) };
      if (mode !== 'F') {
        if (!s.delta) return error('500', n); const open = [...requests].find(([, x]) => x.key === k && x.mode !== 'F' && !x.closed); if (open && mode === 'D') return error('512', open[0]);
        if (mode === 'R') { const old = requests.get(p.I_RECOVERY_POINTER) ?? r.state?.last; if (!old || old.key !== k) return error('503', n); Object.assign(r, { from: old.from, to: old.to, select: old.select, list: old.list, extension: old.extension, again: true }); if (open) open[1].closed = true; }
        else if (r.state) Object.assign(r, { from: r.state.until, select: r.state.select, extension: true }); // the selection of the first request stays
        else if (init) r.to = init;
      }
      r.until = r.to ?? today; start(r); const pointer = `${today}${String(++count).padStart(6, '0')}.000000000`; requests.set(pointer, r); return { E: { E_POINTER: pointer, E_DELTA_EXTENSION: r.extension ? 'X' : '' } };
    },
    RODPS_REPL_ODP_FETCH(p) {
      const r = requests.get(p.I_POINTER); if (!r || r.closed) return error('505', p.I_POINTER, r?.name ?? ''); const ask = +p.I_PACKAGE || (p.I_REDO ? r.package : r.package + 1), most = +p.I_MAXPACKAGESIZE || 52428800;
      if (!p.I_REDO || ask !== r.package) {
        if (ask < r.package) start(r); if (ask > r.package + 1 || r.done && ask > r.package) { if (!r.done) return error('511', String(ask)); return { E: { E_PACKAGE: p.I_PACKAGE, E_NO_MORE_DATA: 'X' } }; }
        while (r.package < ask) { const data = []; let size = 0; while (!r.done && size < most) { const x = r.next ?? r.rows.next(); r.next = undefined; if (x.done) { r.done = true; break; } const l = record(r, x.value); if (size && size + l.length * CHUNK > most) { r.next = x; break; } data.push(...l); size += l.length * CHUNK; } if (!r.done && !r.next) { const x = r.rows.next(); if (x.done) r.done = true; else r.next = x; } r.package++; r.last = data; }
      }
      return { E: { E_PACKAGE: String(r.package).padStart(6, '0'), E_NO_MORE_DATA: r.done ? 'X' : '' }, T: { ET_DATA: r.last } };
    },
    RODPS_REPL_ODP_CLOSE(p) {
      const r = requests.get(p.I_POINTER); if (!r || r.closed) return error('505', p.I_POINTER, r?.name ?? ''); r.closed = true; r.rows.return?.(); r.rows = r.last = null;
      if (r.mode !== 'F' && !p.I_SUBSCRIBER_FAILED) subs.set(r.key, { until: r.again && r.state ? r.state.until : r.until, select: r.select, last: r }); return {};
    },
    RODPS_REPL_ODP_RESET(p) { return subs.delete(key(p)) ? (requests.forEach(r => { if (r.key === key(p)) r.closed = true; }), {}) : error('515', p.I_SUBSCRIBER_TYPE, p.I_SUBSCRIBER_NAME, p.I_SUBSCRIBER_PROCESS, p.I_ODPNAME); },
  };
  return allowed ? F : Object.fromEntries(Object.keys(F).map(n => [n, () => raise('SYSTEM_FAILURE', REFUSED)]));
}
