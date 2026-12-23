// The table browser: every table of the system with its field descriptions, and one record at a time.
import { tables as DICT } from '../core/dictionary.js';
import { Clean, PAY, PAY_NOTE, PAY_ROWS } from './engine.js';
import { plain, store, isSecret } from './format.js';
const raw = (t, keys) => `/SE16/${t}/` + keys.map(k => encodeURIComponent(k === '' ? ' ' : k)).join('/'), visible = t => t.fields.filter(f => !isSecret(t.name, f.name));

export function tableList(e, query) {
  e.counts ??= new Map([...e.names].map(t => [t, e.get(`SELECT COUNT(*) n FROM "${t}"`).n])); const q = (query.q ?? '').slice(0, 60).toLowerCase(), all = query.all === '1', page = Math.max(1, Math.floor(+query.page) || 1), size = 100, sort = query.sort || 'NAME';
  let rows = [...e.names].map(t => ({ t, text: DICT[t].text, n: e.counts.get(t) })).filter(x => (all || x.n) && (!q || x.t.toLowerCase().includes(q) || x.text.toLowerCase().includes(q))); rows.sort((a, b) => sort.endsWith('ROWS') ? (sort[0] === '-' ? b.n - a.n : a.n - b.n) : (sort[0] === '-' ? -1 : 1) * a.t.localeCompare(b.t));
  return { name: 'Table browser', title: 'Tables', key: '', blocks: [{ type: 'filters', items: [{ k: 'q', label: 'Name or description', hint: '', kind: 'text', value: query.q ?? '' }, { k: 'all', label: 'Show', hint: '', kind: 'select', options: [['1', 'Empty tables too']], any: 'Tables with data', value: all ? '1' : '' }] },
    { type: 'table', main: true, sort, cols: [{ k: 'NAME', label: 'Table', sort: true }, { label: 'Description' }, { k: 'ROWS', label: 'Lines', num: true, sort: true }, { label: 'Fields', num: true }, { label: 'Structure' }], rows: rows.slice((page - 1) * size, page * size).map(x => [{ v: x.t, h: '/SE16/' + encodeURIComponent(x.t) }, x.text + (PAY.has(x.t) ? ' (not shown: pay data)' : ''), x.n.toLocaleString('en-IN'), String(DICT[x.t].fields.length), { v: 'Fields', h: '/SE11/' + encodeURIComponent(x.t) }]), total: rows.length, page, size }] };
}
const known = (e, name) => { const t = DICT[name.toUpperCase()]; if (!t) throw new Clean(`There is no table ${name.slice(0, 40)}.`, 404); return t; };
export function tableDef(e, name, query) {
  const t = known(e, name), all = query.all === '1', keys = t.keys.filter(k => t.byName[k].type !== 'CLNT'), base = { code: 'SE16', table: t.name, ...(PAY_ROWS[t.name] && { sql: PAY_ROWS[t.name] }), cols: keys, sort: keys.slice(0, 3).join(',') }; let use = visible(t).map(f => f.name);
  if (!all && e.names.has(t.name)) { const cols = e.cols(base.cols, base), ids = e.ids(base, {}, query, cols, 50, 50 * (Math.max(1, Math.floor(+query.page) || 1) - 1)), rows = ids.map(i => e.get(`SELECT * FROM "${t.name}" t WHERE ${e.keysOf(t.name).map(k => k + '=?').join(' AND ')}`, ...e.byId(t.name, i))); use = use.filter(f => keys.includes(f) || query[f] || t.byName[f].type !== 'CLNT' && rows.some(r => r[f] !== '' && r[f] !== 0 && !/^0+$/.test(r[f]))); }
  return { ...base, title: `Table ${t.name}`, cols: [...(t.keys.length ? [{ k: 'ROW', label: 'Record', fn: r => ({ v: 'Open', h: raw(t.name, keys.map(k => r[k])) }) }] : []), ...use], filters: keys.slice(0, 8), fieldList: visible(t).filter(f => f.type !== 'CLNT').map(f => [f.name, f.text]) };
}
export function tableData(e, name, query) {
  const t = known(e, name), head = { title: `Table ${t.name}`, name: t.text, key: '', links: [{ v: 'Fields and descriptions', h: '/SE11/' + encodeURIComponent(t.name) }] }; if (PAY.has(t.name)) return { ...head, blocks: [{ type: 'note', text: PAY_NOTE }] };
  if (!e.has(t.name)) return { ...head, blocks: [{ type: 'note', text: 'This table is empty in this system.' }], empty: true }; const d = tableDef(e, name, query), m = e.list(d, query); Object.assign(m.blocks[0], { fieldList: d.fieldList, wide: true, all: query.all === '1' }); return { ...head, ...m };
}
export function record(e, name, args) {
  const t = known(e, name); if (PAY.has(t.name)) return { title: `Table ${t.name}`, name: t.text, key: '', blocks: [{ type: 'note', text: PAY_NOTE }] }; const keys = t.keys.filter(k => t.byName[k].type !== 'CLNT'); if (args.length !== keys.length || !e.names.has(t.name)) throw new Clean(`A record of ${t.name} needs ${keys.length} key fields: ${keys.join(', ')}.`, 404);
  const val = (k, v) => t.byName[k].num ? Number(v) : v === ' ' ? '' : v, r = e.rows(t.name, Object.fromEntries(keys.map((k, i) => [k, val(k, args[i])])), { limit: 1 })[0] ?? e.rows(t.name, Object.fromEntries(keys.map((k, i) => [k, val(k, store(t.byName[k], args[i]))])), { limit: 1 })[0]; if (!r) throw new Clean('This record does not exist.', 404); if (PAY_ROWS[t.name] && +r.PERNR) throw new Clean('Pay data is not shown.', 403);
  const cols = e.cols(visible(t).map(f => f.name), { table: t.name }), d = e.draw(cols, [r]), items = d.cols.map((c, i) => ({ label: t.byName[c.k].text || c.label, hint: c.hint, unit: c.unit, num: c.num, cell: d.rows[0][i] })), full = (x, i) => x.cell !== '' && !(cols[i].num && !r[cols[i].k]);
  return { title: `Table ${t.name}`, name: 'One record', key: keys.map(k => plain(t.byName[k], r[k])).join(' / '), blocks: [{ type: 'fields', title: 'Filled fields', items: items.filter(full) }, { type: 'note', text: `${items.length - items.filter(full).length} more fields are empty.` }] };
}
export function structure(e, name) {
  const t = known(e, name), val = f => { const c = e.fixed(t.name, f); return c ? Object.entries(c).slice(0, 12).map(([k, v]) => `${k.trim() || '(empty)'} = ${v}`).join('; ') : ''; };
  return { title: `Table ${t.name}`, name: t.text, key: '', links: [{ v: 'Show the data', h: '/SE16/' + encodeURIComponent(t.name) }], blocks: [{ type: 'table', total: t.fields.length, page: 1, size: 1000, title: 'Fields', cols: ['Field', 'Key', 'Description', 'Type', 'Length', 'Domain', 'Checked against', 'Allowed values'].map((label, i) => ({ label, num: i === 4 })), rows: t.fields.map(f => [f.name, f.key ? 'Yes' : '', f.text + (isSecret(t.name, f.name) ? ' (not shown)' : ''), f.type, f.len + (f.dec ? ',' + f.dec : ''), f.domain, DICT[f.check] ? { v: f.check, h: '/SE11/' + f.check } : '', val(f)]) }] };
}
