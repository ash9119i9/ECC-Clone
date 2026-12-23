// The command field: a transaction code, a code with a number, a table, a program, any document number, or a name.
import { tables as DICT } from '../core/dictionary.js';
import { url } from './engine.js';
import { plain } from './format.js';
// Where names are looked up: table, text field, key, screen, what it is.
const NAMES = [['LFA1', 'NAME1', 'LIFNR', 'FK03', 'Supplier'], ['KNA1', 'NAME1', 'KUNNR', 'XD03', 'Customer'], ['MAKT', 'MAKTX', 'MATNR', 'MM03', 'Material'], ['SKAT', 'TXT50', 'SAKNR', 'FS10N', 'Ledger account'], ['CSKT', 'KTEXT', 'KOSTL', 'KS03', 'Cost centre'], ['ANLA', 'TXT50', 'BUKRS,ANLN1,ANLN2', 'AS03', 'Asset'], ['EQKT', 'EQKTX', 'EQUNR', 'IE03', 'Equipment'], ['PA0001', 'ENAME', 'PERNR', 'PA20', 'Employee'], ['TRDIRT', 'TEXT', 'NAME', 'SE38', 'Program'], ['TRDIR', 'NAME', 'NAME', 'SE38', 'Program'], ['USR02', 'BNAME', 'BNAME', 'SU01', 'User'], ['ADRP', 'NAME_TEXT', 'PERSNUMBER', 'SU01', 'User'], ['RBKP', 'XBLNR', 'BELNR,GJAHR', 'MIR4', 'Invoice with their number'], ['VBAK', 'BSTNK', 'VBELN', 'VA03', 'Order with customer\'s number'], ['BKPF', 'XBLNR', 'BUKRS,BELNR,GJAHR', 'FB03', 'Accounting document with reference'], ['LFA1', 'STCD3', 'LIFNR', 'FK03', 'Supplier with GST number'], ['KNA1', 'STCD3', 'KUNNR', 'XD03', 'Customer with GST number']];

export function search(e, q) {
  const rows = [], seen = new Set(), add = (what, v, h, name) => { if (!h || seen.has(h)) return; seen.add(h); rows.push([what, { v, h }, name ?? '']); }, number = /^\d+$/.test(q);
  if (number || /^[\w-]{2,18}$/.test(q)) for (const d of e.screens.values()) if (d.key && !['MD04', 'MMBE', 'CS03', 'CK13'].includes(d.code) && e.has(d.table)) for (const r of e.find(d.code, [q], 5)) { const keys = d.key.split(','); add(d.titleOf?.(r, e) ?? d.title, keys.map(k => plain(e.field(d.table, k), r[k])).join(' / '), url(d.code, ...keys.map(k => r[k])), d.name?.(r, e)); }
  if (q.length > 2) for (const [t, f, k, code, what] of NAMES) if (e.has(t) && rows.length < 60) for (const r of e.rows(t, { [f]: { op: 'LIKE', v: `%${q.replace(/[%_]/g, '')}%` }, ...(DICT[t].byName.SPRAS && DICT[t].byName.SPRAS.key ? { SPRAS: 'E' } : {}) }, { limit: 8 })) { let keys = k.split(',').map(x => r[x]); if (t === 'ADRP') { keys = [e.one('USR21', { PERSNUMBER: r.PERSNUMBER })?.BNAME]; if (!keys[0]) continue; } if (t === 'SKAT') { const b = e.one('SKB1', { SAKNR: r.SAKNR })?.BUKRS; if (!b) continue; keys = [b, r.SAKNR]; } const h = url(code, ...keys); add(what, k.split(',').map((x, i) => t === 'ADRP' ? keys[0] : plain(e.field(t, x), r[x])).join(' / '), h, r[f]); }
  if (q.length > 2 && !number) for (const d of e.screens.values()) if (!d.key && !d.hidden && d.title.toLowerCase().includes(q.toLowerCase())) add('Screen', d.title, '/' + d.code, d.area);
  return rows;
}
// Returns { go } for one clear target, or { say } when there is none.
export function command(e, text) {
  const q = text.trim().replace(/^\/[no]/i, '').slice(0, 100).trim(); if (!q) return { go: '/' }; const [w, ...rest] = q.split(/[\s/]+/), W = w.toUpperCase(), d = e.screens.get(W);
  if (/^(SE16N?|SE17)$/.test(W)) return { go: rest[0] ? '/SE16/' + encodeURIComponent(rest[0].toUpperCase()) : '/SE16' }; if (W === 'SE11' || W === 'SE12') return { go: rest[0] ? '/SE11/' + encodeURIComponent(rest[0].toUpperCase()) : '/SE16' }; if (W === 'HOME' || W === 'SESSION_MANAGER') return { go: '/' };
  if (d?.key) { if (!rest.length) return { go: '/' + (d.list ?? d.code) }; const r = e.find(d.code, rest, 2), keys = d.key.split(','); return r.length === 1 || r.length && d.keyOrder ? { go: url(d.code, ...keys.map(k => r[0][k])) } : { go: '/' + [d.code, ...rest.map(encodeURIComponent)].join('/') }; }
  if (d) { const f = rest.length && !d.key && d.filters && e.has(d.table) && e.cols(d.filters, d)[0]; return { go: '/' + d.code + (f ? `?${f.k}=${encodeURIComponent(rest.join(' '))}` : '') }; }
  if (!rest.length && DICT[W]) return { go: '/SE16/' + encodeURIComponent(W) }; if (!rest.length && e.one('TRDIR', { NAME: W })) return { go: url('SE38', W) };
  const t = e.one('TSTC', { TCODE: W }), hits = search(e, q); if (hits.length === 1) return { go: hits[0][1].h }; if (hits.length) return { go: '/search?q=' + encodeURIComponent(q) };
  if (t) return e.programs?.get(t.PGMNA) ? { go: url('SE38', t.PGMNA) } : { say: `${W} (${e.one('TSTCT', { TCODE: W, SPRSL: 'E' })?.TTEXT ?? 'no description'}) exists in the system, but these screens have no page for it.` }; return { say: `Nothing found for "${q}". Try a transaction code such as ME23N, a document number, or part of a name.` };
}
