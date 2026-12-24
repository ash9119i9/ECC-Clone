// The ABAP dictionary around our tables. landscape/landscape.js writes tables, fields, domains and data elements with what the table pages say; this adds what stands on the pages of the domains,
// data elements and foreign keys themselves (dictionary.json, from sapdatasheet.org): fixed values, conversion exits, labels, parameter IDs, search helps, cardinality, packages.
// What follows from that: DD05S (fields of a foreign key), DD06L (clusters and pools), DD09L (technical settings), DDFTX (labels as the screens load them).
import { existsSync, readFileSync } from 'node:fs';
import { raw, tables, custom } from '../../core/dictionary.js';
import { isView } from '../../core/views.js';
import { pad } from '../../core/util.js';
import { inserter } from './fill.js';

let data; export const pages = () => { const f = new URL('dictionary.json', import.meta.url); return data ??= existsSync(f) ? JSON.parse(readFileSync(f)) : { domains: {}, elements: {}, keys: {}, tables: {}, packages: {}, others: {} }; };
const A = { AS4LOCAL: 'A' }, closed = s => (s.match(/\(/g) || []).length > (s.match(/\)/g) || []).length && s.length < 60 ? s + ')' : s;
const own = n => /^[ZY]/.test(n) || n in custom.elements;

export function dictionary(sys) {
  const { db } = sys, P = pages(), ins = inserter(db), run = (s, ...a) => db.prep(s).run(...a), one = (s, ...a) => db.prep(s).get(...a);
  const packs = new Set(db.query('SELECT DEVCLASS d FROM TDEVC').map(x => x.d)), sw = new Map(db.query("SELECT DISTINCT DEVCLASS d,COMPONENT c,CRELEASE r FROM TADIR WHERE COMPONENT<>'' ").map(x => [x.d, x]));
  const pack = (n, on = '') => { if (!n || packs.has(n)) return; packs.add(n); ins('TDEVC', { DEVCLASS: n, CTEXT: P.packages[n], AS4USER: 'SAP', PDEVCLASS: 'SAP', CREATED_BY: 'SAP', CREATED_ON: on || '00000000' }); if (P.packages[n]) ins('TDEVCT', { DEVCLASS: n, SPRAS: 'E', CTEXT: P.packages[n].slice(0, 60) }); tadir('DEVC', n, n, on); };
  const tadir = (OBJECT, n, DEVCLASS, on) => { if (n.length <= 40) ins('TADIR', { PGMID: 'R3TR', OBJECT, OBJ_NAME: n, SRCSYSTEM: 'SAP', AUTHOR: 'SAP', DEVCLASS, MASTERLANG: 'D', CREATED_ON: on || '00000000', COMPONENT: sw.get(DEVCLASS)?.c || '', CRELEASE: sw.get(DEVCLASS)?.r || '' }, true); };

  // Domains: text, fixed values, how a value is written on the screen
  for (const { n } of db.query('SELECT DOMNAME n FROM DD01L ORDER BY 1')) {
    const d = own(n) ? null : P.domains[n]; if (!d) continue; const [text, out, exit, flags, check, on, values, pk] = d;
    run(`UPDATE DD01L SET OUTPUTLEN=CASE WHEN ?='0' THEN OUTPUTLEN ELSE ? END,CONVEXIT=?,SIGNFLAG=?,LOWERCASE=?,ENTITYTAB=?,VALEXI=?,AS4DATE=? WHERE DOMNAME=?`, String(out), pad(out, 6), exit.slice(0, 5), flags.includes('S') ? 'X' : '', flags.includes('L') ? 'X' : '', check === '*' ? '' : check, values.length ? 'X' : '', on || '20140101', n);
    if (text) ins('DD01T', { DOMNAME: n, DDLANGUAGE: 'E', ...A, DDTEXT: text.slice(0, 60) }, true); pack(pk, on); if (pk) tadir('DOMA', n, pk, on);
    if (values.length && !one("SELECT 1 FROM DD07L WHERE DOMNAME=? LIMIT 1", n)) values.forEach(([lo, hi, t], i) => { const k = { DOMNAME: n, ...A, VALPOS: i + 1, DOMVALUE_L: lo.slice(0, 10) }; ins('DD07L', { ...k, DOMVALUE_H: hi.slice(0, 10) }); ins('DD07T', { ...k, DDLANGUAGE: 'E', DDTEXT: t.slice(0, 60) }); });
  }
  // Data elements: the four labels, the parameter that remembers the last value, the search help, whether changes are logged. VALEXI and CONVEXIT come from the domain, as in the nametab.
  for (const { n } of db.query('SELECT ROLLNAME n FROM DD04L ORDER BY 1')) {
    const e = own(n) ? null : P.elements[n]; if (!e) continue; const [text, l1, s1, l2, s2, l3, s3, l4, s4, param, help, field, comp, flags, on, pk] = e;
    run(`UPDATE DD04L SET MEMORYID=?,LOGFLAG=?,HEADLEN=?,SCRLEN1=?,SCRLEN2=?,SCRLEN3=?,SHLPNAME=?,SHLPFIELD=?,DEFFDNAME=?,NOHISTORY=?,REFKIND='D',AS4DATE=? WHERE ROLLNAME=?`, param, flags.includes('C') ? 'X' : '', pad(l4, 2), pad(l1, 2), pad(l2, 2), pad(l3, 2), help, field, comp, flags.includes('N') ? 'X' : '', on || '20140101', n);
    run(`UPDATE DD04T SET DDTEXT=CASE WHEN ?='' THEN DDTEXT ELSE ? END,REPTEXT=?,SCRTEXT_S=?,SCRTEXT_M=?,SCRTEXT_L=? WHERE ROLLNAME=? AND DDLANGUAGE='E'`, text, text.slice(0, 60), s4.slice(0, 55), s1.slice(0, 10), s2.slice(0, 20), s3.slice(0, 40), n);
    if (param) ins('TPARA', { PARAMID: param }, true); pack(pk, on); if (pk) tadir('DTEL', n, pk, on);
  }
  run(`UPDATE DD04L SET (CONVEXIT,LOWERCASE,SIGNFLAG,VALEXI,ENTITYTAB)=(SELECT d.CONVEXIT,d.LOWERCASE,d.SIGNFLAG,d.VALEXI,d.ENTITYTAB FROM DD01L d WHERE d.DOMNAME=DD04L.DOMNAME) WHERE DOMNAME IN (SELECT DOMNAME FROM DD01L)`);
  // Our tables: the day of the last change, texts whose closing bracket was lost
  for (const [t, [on, pk]] of Object.entries(P.tables)) if (raw[t] && !raw[t].by) { if (on) run("UPDATE DD02L SET AS4DATE=? WHERE TABNAME=? AND AS4USER='SAP'", on, t); pack(pk, on); if (pk) tadir('TABL', t, pk, on); }
  for (const x of db.query("SELECT TABNAME n,DDTEXT t FROM DD02T WHERE DDLANGUAGE='E' AND DDTEXT LIKE '%(%'")) if (closed(x.t) !== x.t) run("UPDATE DD02T SET DDTEXT=? WHERE TABNAME=? AND DDLANGUAGE='E'", closed(x.t), x.n);
  // Check and value tables we have no fields of: SAP's dictionary knows them, so their names and texts are there
  const known = new Set(db.query('SELECT TABNAME n FROM DD02L').map(x => x.n)), table = n => { if (known.has(n)) return; known.add(n); ins('DD02L', { TABNAME: n, ...A, TABCLASS: 'TRANSP', MAINFLAG: 'X', AS4USER: 'SAP', AS4DATE: '20140101', AS4TIME: '120000', MASTERLANG: 'D', EXCLASS: 1 }); const text = P.others[n]; if (text) ins('DD02T', { TABNAME: n, DDLANGUAGE: 'E', ...A, DDTEXT: text.slice(0, 60) }); };

  // Foreign keys: kind and cardinality from the page. Fields whose check table the table page only shows as * get their key here.
  const kinds = new Set(['KEY', 'REF', 'TEXT', 'TEMP']);
  for (const [t, rows] of Object.entries(P.keys)) if (tables[t]) for (const [f, check, , kind, left, right] of rows) if (check && check !== '*' && check.length <= 30 && raw[t].fields.some(x => x.name === f)) {
    const k = { FRKART: kinds.has(kind) ? kind : '', CARDLEFT: left.slice(0, 2), CARD: right.slice(0, 2) };
    if (!run("UPDATE DD08L SET CHECKTABLE=?,FRKART=?,CARDLEFT=?,CARD=? WHERE TABNAME=? AND FIELDNAME=?", check, k.FRKART, k.CARDLEFT, k.CARD, t, f).changes) ins('DD08L', { TABNAME: t, FIELDNAME: f, ...A, CHECKTABLE: check, ...k });
    run("UPDATE DD03L SET CHECKTABLE=? WHERE TABNAME=? AND FIELDNAME=?", check, t, f);
  }
  for (const x of db.query("SELECT DISTINCT CHECKTABLE n FROM DD08L UNION SELECT DISTINCT ENTITYTAB FROM DD01L WHERE ENTITYTAB<>''")) table(x.n);
  // Which field of our table stands for which key field of the check table: the client, the field itself, then a field of the same name or, if there is only one, of the same domain. Nothing fits: the key is generic there.
  for (const x of db.query('SELECT TABNAME t,FIELDNAME f,CHECKTABLE c FROM DD08L ORDER BY 1,2')) {
    const of = raw[x.c]?.fields.filter(k => k.key) ?? [], mine = raw[x.t]?.fields || custom.structures[x.t]?.fields || [], me = mine.find(m => m.name === x.f); if (!me || !of.length) continue;
    const hit = P.keys[x.t]?.find(r => r[0] === x.f)?.[2], at = of.find(k => k.name === hit) || of.filter(k => k.type !== 'CLNT').find(k => k.name === x.f) || of.filter(k => k.type !== 'CLNT' && k.type !== 'LANG').findLast(k => k.domain === me.domain) || (me.type === 'CLNT' ? of[0] : of.filter(k => k.type !== 'CLNT' && k.type !== 'LANG').at(-1));
    of.forEach((k, i) => { const same = mine.filter(m => m.domain && m.domain === k.domain && m !== me), y = k === at ? me : k.type === 'CLNT' ? mine.find(m => m.type === 'CLNT') : mine.find(m => m.name === k.name && m !== me) || (same.length === 1 ? same[0] : null); ins('DD05S', { TABNAME: x.t, FIELDNAME: x.f, PRIMPOS: i + 1, ...A, FORTABLE: y ? x.t : '*', FORKEY: y ? y.name : '*' }); });
  }

  // Pools and clusters: the physical tables behind the logical ones
  for (const x of db.query("SELECT SQLTAB s,TABCLASS c FROM DD02L WHERE TABCLASS IN ('POOL','CLUSTER') AND SQLTAB<>'' AND LENGTH(SQLTAB)<=10 GROUP BY 1 ORDER BY 1")) ins('DD06L', { SQLTAB: x.s, ...A, SQLCLASS: x.c, AS4USER: 'SAP', AS4DATE: '20140101', MASTERLANG: 'D' });
  db.buffer.clear();
}

// Labels as the screens and lists load them, one line for each field
export function labels(db) {
  db.prep(`INSERT OR IGNORE INTO DDFTX (TABNAME,FIELDNAME,DDLANGUAGE,POSITION,DOMNAME,ROLLNAME,SCRLEN1,SCRLEN2,SCRLEN3,HEADLEN,SCRTEXT_S,SCRTEXT_M,SCRTEXT_L,REPTEXT,FIELDTEXT) SELECT f.TABNAME,f.FIELDNAME,t.DDLANGUAGE,f.POSITION,f.DOMNAME,f.ROLLNAME,e.SCRLEN1,e.SCRLEN2,e.SCRLEN3,e.HEADLEN,t.SCRTEXT_S,t.SCRTEXT_M,t.SCRTEXT_L,t.REPTEXT,t.DDTEXT FROM DD03L f CROSS JOIN DD02L d ON d.TABNAME=f.TABNAME AND d.TABCLASS<>'INTTAB' CROSS JOIN DD04L e ON e.ROLLNAME=f.ROLLNAME AND e.AS4LOCAL='A' CROSS JOIN DD04T t ON t.ROLLNAME=f.ROLLNAME AND t.AS4LOCAL='A' WHERE f.AS4LOCAL='A'`).run();
}

// Technical settings (transaction SE13). SAP sets them table by table, and no public source lists them all, so these follow SAP's own rules for new tables (help.sap.com, "Technical settings of a database table"):
// data class: APPL0 master data, APPL1 movements, APPL2 settings, the system's own classes for repository and dictionary. Buffering: small settings that are read far more than written; never movements.
const MASTER = /^(MA(RA|KT|RC|RD|RM|PL|ST|EX|LG|PE)|M(BEW|VKE|LGN|LGT|LEA|CH1|CHA|DMA)|KN[ABV]|KNM|LF[ABM]|EIN[AE]|EORD|ADR|SADR|SK[AB]|CSK|CEPC|CSL|CRC|CRH|EQU|EQK|IFL|ILO|IHPA|PA\d{4}|HRP|ANL[ABZ]|BNKA|ST(KO|PO|AS|ZU)|PLKO|PLPO|PLAS|PLFL|KON[PHM]$|A\d{3}|DRA|PROJ|PRPS|PRTE|QP|QINF|QMAT|KLAH|KSS|CAB|CAW|AUSP|INOB|MPLA|MPOS|LAGP|TOA|US[RHT]|AGR_|UST)/;
export const dataClass = t => t.by ? 'USER1' : /^(DD|D010)/.test(t.name) ? 'SDIC' : /^(REPO|TRDIR|D020|TADIR|TDEVC|TFDIR|TLIB|ENLF|SEO|SMOD|VRS|E07|WBCR|CROSS|ENH|BADI|SXS|SXC)/.test(t.name) ? 'SSEXC' : /^DOK/.test(t.name) ? 'SDOCU' : /^(TST0|TSP0)/.test(t.name) ? 'SPOOL' : 'CGESW'.includes(t.delivery || '-') ? 'APPL2' : MASTER.test(t.name) ? 'APPL0' : 'APPL1';
const buffering = t => { // [PUFFERUNG, key fields of the generic buffer, BUFALLOW]
  const small = 'CGES'.includes(t.delivery || '-') && !/^(NRIV|T001B|MARV|TCURR|REPOSRC|DD|D010|T100$)/.test(t.name), keys = t.fields.filter(f => f.key); if (!small || !keys.length) return ['', 0, 'N'];
  if (/^TCUR[FNV]$|^T001$|^T000$/.test(t.name)) return ['X', 0, 'X']; const lang = keys.findIndex(k => k.type === 'LANG'); return lang >= 0 && lang < 2 && keys.length > lang + 1 ? ['G', lang + 1, 'X'] : ['X', 0, 'X'];
};
// Size category: how many rows fit into the first extents. Limits for a row of one hundred bytes, from the input help of the field: 6,500, 26,000, 100,000, 420,000, 1.7 million.
const LIMITS = [0.65e6, 2.6e6, 10e6, 42e6, 170e6, 680e6, 2.7e9]; export const sizeCategory = (rows, width) => { const i = LIMITS.findIndex(l => rows * width < l); return i < 0 ? 8 : i; };
export const width = t => t.fields.reduce((s, f) => s + (['CURR', 'QUAN', 'DEC'].includes(f.type) ? Math.floor(f.len / 2) + 1 : f.type.startsWith('INT') ? 4 : f.type === 'FLTP' ? 8 : Math.min(f.len, 2000)), 0);
export function technical(sys, rows) {
  const { db } = sys, ins = inserter(db), logged = new Set(db.query('SELECT DISTINCT TABNAME t FROM DBTABLOG').map(x => x.t));
  for (const t of Object.values(tables)) { if (isView(t.name) || t.category === 'INTTAB') continue; const [PUFFERUNG, n, BUFALLOW] = buffering(t);
    ins('DD09L', { TABNAME: t.name, ...A, TABKAT: String(sizeCategory(rows.get(t.name) || 0, width(t))), TABART: dataClass(t), PUFFERUNG, SCHFELDANZ: n, BUFALLOW, PROTOKOLL: logged.has(t.name) ? 'X' : '', AS4USER: t.by ? db.prep('SELECT AS4USER u FROM DD02L WHERE TABNAME=?').get(t.name)?.u : 'SAP', AS4DATE: db.prep('SELECT AS4DATE d FROM DD02L WHERE TABNAME=?').get(t.name)?.d || '20140101' }); }
  if (!db.count('TPROT')) for (const t of logged) if (!tables[t]?.by) ins('TPROT', { DEVCLASS: db.prep("SELECT DEVCLASS d FROM TADIR WHERE PGMID='R3TR' AND OBJECT='TABL' AND OBJ_NAME=?").get(t)?.d || 'SAP', TABNAME: t, PROTFLAG: 'X' });
}

// Secondary indexes SAP delivers, beside those of areas/edges/15-age.js. Source: web.mit.edu/sais/org/admincomputing/dev/indexes.htm, which lists the indexes of a running system for FI and CO.
const INDEXES = { BKPF: { 3: 'MANDT BUKRS BSTAT BLART', 4: 'MANDT AWTYP AWKEY AWSYS', 5: 'MANDT BUKRS CPUDT BSTAT', 6: 'MANDT BUKRS BLDAT BSTAT' }, BSID: { 1: 'MANDT KUNNR BUKRS GJAHR BELNR BUZEI' }, BSAD: { 1: 'MANDT KUNNR BUKRS AUGDT AUGBL GJAHR BELNR BUZEI' }, COSP: { 1: 'OBJNR MANDT LEDNR VERSN WRTTP GJAHR VRGNG' }, COSS: { 1: 'OBJNR MANDT LEDNR VERSN WRTTP GJAHR VRGNG' }, COBK: { O: 'REFBT REFBN KOKRS REFBK REFGJ' }, COOI: { 1: 'MANDT LEDNR OBJNR GJAHR WRTTP VERSN SAKTO HRKFT VRGNG VBUND PARGB BEKNZ TWAER' } };
export function indexes(sys) {
  const ins = inserter(sys.db); for (const [SQLTAB, l] of Object.entries(INDEXES)) for (const [INDEXNAME, fields] of Object.entries(l)) if (tables[SQLTAB] && !sys.db.count('DD12L', { SQLTAB, INDEXNAME })) { ins('DD12L', { SQLTAB, INDEXNAME, ...A, AS4USER: 'SAP', AS4DATE: '20130412', DBSTATE: '' }); fields.split(' ').forEach((FIELDNAME, i) => ins('DD17S', { SQLTAB, INDEXNAME, POSITION: pad(i + 1, 4), ...A, FIELDNAME })); }
}
