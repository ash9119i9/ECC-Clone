// SAP's own objects around the company's code: packages, programs, function modules, transactions and tables with their real names, short texts and packages.
// sap-objects.json was made from sapdatasheet.org. It has names only. SAP's source code isn't here, and the connector says so.
import { readFileSync } from 'node:fs';
import { tables } from '../core/dictionary.js';
import { addDays, pad } from '../core/util.js';
import { build } from './abap/catalogue.js';
import { TCODES } from '../setup/tcodes.js';

let data; export const sapObjects = () => data ??= JSON.parse(readFileSync(new URL('./sap-objects.json', import.meta.url)));
const rows = s => s ? s.split('\n').map(l => l.split('\t')) : [], hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
export function repository(sys, c) {
  const { db } = sys, S = sapObjects(), G = { SAP_APPL: '618', SAP_BASIS: '750', SAP_ABA: '750', SAP_HR: '608' };
  const add = (t, fields) => { const f = fields.split(' '), T = tables[t]; for (const x of f) if (!T.byName[x]) throw new Error(`${t}-${x}`); const st = db.sql.prepare(`INSERT OR IGNORE INTO "${t}" (${f.map(x => `"${x}"`)}) VALUES (${f.map(() => '?')})`); db.buffer.delete(t); return (...v) => st.run(...v); };
  const tadir = add('TADIR', 'PGMID OBJECT OBJ_NAME SRCSYSTEM AUTHOR DEVCLASS MASTERLANG CREATED_ON COMPONENT CRELEASE'), trdir = add('TRDIR', 'NAME SUBC CNAM CDAT UNAM UDAT VERN RSTAT RLOAD FIXPT UCCHECK SDATE IDATE STIME ITIME'), title = add('TRDIRT', 'NAME SPRSL TEXT');
  const waves = db.query("SELECT DISTINCT IMPLE_DATE d FROM PAT03 ORDER BY 1").map(x => x.d), born = n => addDays('19940301', hash(n) % 5400), changed = n => { const h = hash(n + '*'); return waves.length && h % 3 ? waves[h % waves.length] : addDays(born(n), h % 1500); };
  const obj = (type, n, pack) => tadir('R3TR', type, n, 'SAP', 'SAP', pack, 'D', born(n), S.packages[pack]?.[2] ?? 'SAP_APPL', G[S.packages[pack]?.[2]] ?? '');
  const prog = (n, subc, text) => { const d = changed(n); trdir(n, subc, 'SAP', born(n), 'SAP', d, pad(1 + hash(n) % 400, 6), subc === 'I' ? 'S' : 'K', 'D', 'X', 'X', d, d, '030000', '030000'); if (text) title(n, 'E', text); };
  // Packages and application components
  { const p = add('TDEVC', 'DEVCLASS CTEXT AS4USER PDEVCLASS DLVUNIT COMPONENT PARENTCL MAINPACK CREATED_BY CREATED_ON CHANGED_BY CHANGED_ON'), t = add('TDEVCT', 'DEVCLASS SPRAS CTEXT'), l = add('DF14L', 'FCTR_ID AS4LOCAL FSTUSER FSTDATE LSTUSER LSTDATE RELE PS_POSID'), n = add('DF14T', 'LANGU FCTR_ID AS4LOCAL NAME');
    for (const [k, [text, parent, unit, comp]] of Object.entries(S.packages)) { p(k, text, 'SAP', 'SAP', unit, comp, parent, '', 'SAP', born(k), 'SAP', born(k)); if (text) t(k, 'E', text); obj('DEVC', k, k); }
    for (const [k, [id, text, d, rel]] of Object.entries(S.components)) { l(k, 'A', 'SAP', d, 'SAP', d, rel.slice(0, 4), id); n('E', k, 'A', text); } }
  // Programs, includes, function groups with their modules
  for (const [p, s] of Object.entries(S.programs)) for (const [n, text] of rows(s)) { obj('PROG', n, p); prog(n, n[0] === 'M' || /^RSBDCOS|INC$/.test(n) ? 'I' : /^SAP(M|D)/.test(n) ? 'M' : '1', text); }
  { const g = add('TLIBG', 'AREA UNAME'), gt = add('TLIBT', 'SPRAS AREA AREAT'), f = add('TFDIR', 'FUNCNAME PNAME INCLUDE FMODE'), ft = add('TFTIT', 'SPRAS FUNCNAME STEXT'), e = add('ENLFDIR', 'FUNCNAME AREA ACTIVE'), inc = add('D010INC', 'MASTER INCLUDE');
    for (const [p, s] of Object.entries(S.groups)) for (const [n, text] of rows(s)) {
      obj('FUGR', n, p); g(n, 'SAP'); if (text) gt('E', n, text); prog('SAPL' + n, 'F', text); const mine = rows(S.functions[n]); if (!mine.length) continue;
      for (const i of [`L${n}TOP`, `L${n}UXX`, ...mine.map(x => `L${n}U${x[1]}`)]) { prog(i, 'I', ''); inc('SAPL' + n, i); }
      for (const [name, no, t, mode = ''] of mine) { f(name, 'SAPL' + n, no, mode); if (t) ft('E', name, t); e(name, n, 'X'); }
    }
    // The where-used entries of a deleted function module went with it, and one that runs in another system never had any. Only the text of the programs in abap/edges.js still names them.
    for (const { edge: x } of build(sys.seed).objects) for (const n of [x?.kind === 'F' && x.missing, x?.remote]) if (n) db.delete('CROSS', { TYPE: 'F', NAME: n });
    // Modules that SAP generates from a lock object, for the locks the company's programs set
    db.query("SELECT DISTINCT NAME n FROM CROSS WHERE TYPE='F' AND (NAME LIKE 'ENQUEUE_%' OR NAME LIKE 'DEQUEUE_%') AND NAME NOT IN (SELECT FUNCNAME FROM TFDIR) ORDER BY 1").forEach((x, i) => { const g = `/1BCDWBEN/SEN${pad(i >> 1, 4)}`; f(x.n, g.replace('BEN/', 'BEN/SAPL'), pad(1 + i % 2, 2), ''); ft('E', x.n, `${x.n[0] === 'E' ? 'Request lock for object' : 'Release lock on object'} ${x.n.slice(8)}`); e(x.n, g, 'X'); }); }
  // Transactions, the program of those we knew only by name, and the object checked at the start
  { const t = add('TSTC', 'TCODE PGMNA DYPNO'), tt = add('TSTCT', 'SPRSL TCODE TTEXT'), par = add('TSTCP', 'TCODE PARAM'), known = db.sql.prepare("UPDATE TSTC SET PGMNA=?, DYPNO=? WHERE TCODE=? AND PGMNA=''"), a = add('TSTCA', 'TCODE OBJCT FIELD VALUE'), called = new Set(rows(S.parameters).map(x => x[0]));
    for (const [n, p, pgm, text] of rows(S.transactions)) { const d = /^SAPM/.test(pgm) ? '0100' : '1000'; if (pgm) known.run(pgm, d, n); if (pgm || called.has(n) || db.count('TSTC', { TCODE: n })) { t(n, pgm, pgm ? d : '0000'); if (text) tt('E', n, text); obj('TRAN', n, p); } }
    for (const [n, v] of rows(S.parameters)) if (db.count('TSTC', { TCODE: n })) par(n, v); // parameter transactions: they call another one with values filled in
    for (const [n, x] of Object.entries(TCODES)) if (x.obj && db.count('TSTC', { TCODE: n })) for (const [f, v = ''] of x.fields) a(n, x.obj, f, v); }
  for (const [n, type, p] of rows(S.classes)) obj(type, n, p);
  // Tables. The field lists of the others aren't here, only their names: the connector refuses them, as for a user without the right.
  { const l = add('DD02L', 'TABNAME AS4LOCAL TABCLASS CONTFLAG MAINFLAG AS4USER AS4DATE AS4TIME MASTERLANG EXCLASS SQLTAB'), t = add('DD02T', 'TABNAME DDLANGUAGE AS4LOCAL DDTEXT'), K = { T: 'TRANSP', P: 'POOL', C: 'CLUSTER' };
    for (const [p, s] of Object.entries(S.tables)) for (const [n, text, k, dc = ''] of rows(s)) { obj('TABL', n, p); l(n, 'A', K[k], dc, k === 'T' ? 'X' : '', 'SAP', changed(n), '030000', 'D', '1', k === 'P' ? 'ATAB' : ''); if (text) t(n, 'E', 'A', text); }
    for (const [n, p] of Object.entries(S.ours)) if (tables[n] && !tables[n].by) obj('TABL', n, p); }
  // Whoever changed a program of SAP stands in its header.
  const own = db.query(`SELECT e.OBJ_NAME n, h.AS4USER u, MAX(h.AS4DATE) d FROM E071 e JOIN E070 h ON h.TRKORR=e.TRKORR WHERE e.OBJECT='REPS' AND h.STRKORR='' AND h.TRSTATUS='R' GROUP BY 1`);
  for (const x of own) if (!/^[ZY/]/.test(x.n)) db.sql.prepare("UPDATE TRDIR SET UNAM=?, UDAT=? WHERE NAME=? AND CNAM='SAP' AND UDAT<?").run(x.u, x.d, x.n, x.d);
}
