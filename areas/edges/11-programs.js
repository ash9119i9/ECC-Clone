// Row 11, own programs: what is inside the saved variants, queries that users built, more changes to SAP's code.
// Edge cases: fixed values in the code, totals that are wrong only at the end of the year, calls to things that were deleted, a job whose variant has an old date. The programs are in landscape/abap/edges.js.
import { addDays, pad, weekday } from '../../core/util.js';
import { tables as DD } from '../../core/dictionary.js';
import { pack, unpack } from '../../connector/clusters.js';
import { build } from '../../landscape/abap/catalogue.js';
import { statements, outside } from '../../landscape/abap/parse.js';
import { put } from '../kit.js';
import { clock, who, work } from './own.js';

const E = { LANGU: 'E' }, HEAD = 'SELNAME KIND SIGN OPTION LOW HIGH VTYPE VNAME'.split(' ');
export const variantLines = db => { const out = new Map(); for (const v of db.query(`SELECT REPORT r,VARIANT v,CLUSTD d FROM VARI WHERE RELID='VA' AND CLUSTD<>'' ORDER BY REPORT,VARIANT,SRTF2`)) out.set(v.r + '|' + v.v, [...(out.get(v.r + '|' + v.v) || []), v.d]); for (const [k, l] of out) out.set(k, unpack(l).map(([, x]) => Object.fromEntries(x.split('\t').map((y, i) => [HEAD[i], y])))); return out; };
// Selection fields of a report: [name, S or P, field it is made for, must be filled]
const fieldsOf = text => [...text.matchAll(/\b(s_\w+)\s+FOR\s+([\w-]+)([^,.]*)/gi)].map(m => [m[1].toUpperCase(), 'S', m[2].toUpperCase(), /OBLIGATORY/i.test(m[3])]).concat([...text.matchAll(/\b(p_\w+)(?:\(\d+\))?\s+(?:(?:LIKE|TYPE)\s+([\w-]+)|AS CHECKBOX)([^,.]*)/gi)].map(m => [m[1].toUpperCase(), 'P', (m[2] || 'CHECK').toUpperCase(), /OBLIGATORY/i.test(m[3] || '')])).filter((x, i, a) => a.findIndex(y => y[0] === x[0]) === i);
const typeOf = f => { const [t, n] = f.split('-'); return DD[t]?.byName[n]; }, isDate = f => f[2] === 'SY-DATUM' || typeOf(f[2])?.type === 'DATS';
const row = (SELNAME, KIND, x = {}) => ({ SELNAME, KIND, SIGN: KIND === 'S' && x.LOW !== undefined ? 'I' : '', OPTION: KIND === 'S' && x.LOW !== undefined ? 'EQ' : '', LOW: '', HIGH: '', VTYPE: '', VNAME: '', ...x });
const save = (sys, report, variant, by, day, text, rows, change = []) => {
  const { db } = sys, k = { REPORT: report, VARIANT: variant }; put(sys, 'VARID', { ...k, ENAME: by, EDAT: day, ETIME: '143200', MLANGU: 'E' }); if (change[0]) db.update('VARID', k, { AENAME: change[1], AEDAT: change[0], AETIME: '101500' }); if (!db.count('VARIT', { ...E, ...k })) db.insert('VARIT', { ...E, ...k, VTEXT: text.slice(0, 30) });
  db.sql.prepare(`DELETE FROM VARI WHERE REPORT=? AND VARIANT=? AND RELID='VA'`).run(report, variant); db.buffer.delete('VARI'); pack(rows.map((x, i) => [String(i + 1), HEAD.map(h => x[h] ?? '').join('\t')])).forEach((CLUSTD, SRTF2) => db.insert('VARI', { RELID: 'VA', ...k, SRTF2, VDATE: change[0] || day, VTIME: '143200', VERNR: '1', CLUSTR: CLUSTD.length / 2, CLUSTD }));
};

// Packages from sapdatasheet.org. SAPL... is the main program of a function group: the directory has the group, not the program
const PACKAGE = { SAPMM07M: 'MB', RM07DOCS: 'MB', RVADDN01: 'VLD', RIAUFK20: 'IWO1', RFITEMAP: 'FREP', RFDOPO00: 'FREP', SAPMF05A: 'FBAS' };
const FREQ = { daily: 'every night', weekly: 'every week', monthly: 'every month' };
function master(sys, c) { // before the landscape: what the transports need
  const cat = build(sys.seed), P = sys.ownPrograms = { cat, edge: cat.objects.filter(o => o.edge), mods: [], stale: [] }, r = sys.rng.fork('edges/11/requests'), more = sys.moreRequests ??= [], late = d => { while (!weekday(d)) d = addDays(d, 1); return d; };
  // Changes to SAP's own code. The modification assistant knows them all.
  const MODS = r.shuffle([['SAPMM07M', 'DYNP', '0410', 'Goods receipt: show the lorry number', ['  MODULE lorry_out.']], ['SAPLMR1M', 'DYNP', '6000', 'Invoice: tax number of the vendor in the header', ['  MODULE taxno_out.']], ['RFITEMAP', 'FORM', 'ITEM_FORMAT', 'Vendor items: column for the plant', ["  it_items-u_werks = bseg-werks."]], ['RM07DOCS', 'FORM', 'LISTE_AUSGEBEN', 'Material documents: user name behind the date', ["  WRITE: 95 mkpf-usnam."]], ['RVADDN01', 'FORM', 'ITEM_PRINT', 'Delivery note: heat number', ["  PERFORM heat_number_print USING vbdpl-charg."]], ['RIAUFK20', 'FORM', 'FELDAUSWAHL', 'Order list: own field for the area', ["  object_tab-zzarea = viaufkst-ilart."]], ['RFDOPO00', 'FORM', 'AUSGABE', 'Open dealer items: dealer class', ["  WRITE: 120 kna1-kukla."]], ['SAPLCOKO1', 'CUAD', 'MAIN', 'Production order: menu entry for the drawing', ['  FCODE ZDRW']], ['SAPMF05A', 'DYNP', '0302', 'Vendor items: text field longer', ['  BSEG-SGTXT 50']]]).slice(0, r.int(5, 7));
  for (const [prog, type, unit, text, lines] of MODS) more.push(({ there }) => { const d = late(addDays('20140610', r.int(0, 3000))), m = { prog, type, unit, lines, d, by: r.pick(there(d)) }; P.mods.push(m); return [d, m.by, text, [type === 'FORM' ? ['LIMU', 'REPS', prog] : ['LIMU', type, type === 'DYNP' ? prog.padEnd(40) + unit : prog]], m.ref = {}]; });
  // The things that programs still call, and the request that deleted them
  const gone = P.edge.filter(o => o.edge.missing && o.edge.kind !== 'M'); if (gone.length) more.push(({ there }) => { const d = r.pick(['20190814', '20191106', '20200212']); return [d, r.pick(there(d)), 'Clean up: old utilities and excise', gone.map(o => o.edge.kind === 'F' ? ['LIMU', 'FUNC', o.edge.missing] : ['R3TR', 'PROG', o.edge.missing]), P.cleanup = { d }]; });
  { const d = '20190605', list = [['R3TR', 'AQBG', 'ZMANAGEMENT'], ['R3TR', 'AQSG', 'ZSALES_DOCS'], ['R3TR', 'AQQU', 'ZMANAGEMENT  ORDERS_REGION']]; more.push(({ there }) => [d, P.queryBy = r.pick(there(d)), 'Queries for the management, all clients', list, P.queryRequest = {}]); }
}

// Queries in SQ01. [user group, text, [[query, title, info set, author's job, runs a month, [fields]]]]
const QUERIES = [
  ['ZPURCHASE', 'Purchasing', [['OPEN_PO_VALUE', 'Open orders with value', 'ZPO_ITEMS', 'at_MM', 9, 'EKKO-LIFNR EKKO-BEDAT EKPO-MATNR EKPO-MENGE EKPO-NETWR'], ['PO_NO_TEXT', 'Orders without short text', 'ZPO_ITEMS', 'at_MM', 0, 'EKPO-EBELN EKPO-EBELP EKPO-TXZ01'], ['VENDOR_PHONE', 'Phone list of vendors', 'ZVENDOR', 'at_MM', 3, 'LFA1-LIFNR LFA1-NAME1 LFA1-TELF1 LFA1-ORT01'], ['SCRAP_VENDORS', 'Buyers of scrap', 'ZVENDOR', 'at_MM', 0, 'LFA1-LIFNR LFA1-NAME1']]],
  ['ZFINANCE', 'Finance', [['BLOCKED_ITEMS', 'Vendor items blocked for payment', 'ZVENDOR_ITEMS', 'at_FI', 12, 'BSIK-LIFNR BSIK-BELNR BSIK-ZLSPR BSIK-DMBTR'], ['MSME_ITEMS', 'Items of small vendors', 'ZVENDOR_ITEMS', 'at_FI', 4, 'BSIK-LIFNR LFA1-MINDK BSIK-ZFBDT BSIK-DMBTR'], ['OLD_ADVANCES', 'Advances older than a year', 'ZVENDOR_ITEMS', 'at_FI', 1, 'BSIK-LIFNR BSIK-UMSKZ BSIK-BUDAT BSIK-DMBTR']]],
  ['ZSTORES', 'Stores', [['STOCK_NO_BIN', 'Stock without a bin', 'ZSTOCK', 'at_MM', 6, 'MARD-MATNR MARD-LGORT MARD-LABST MARD-LGPBE'], ['BLOCKED_STOCK', 'Blocked stock', 'ZSTOCK', 'at_MM', 2, 'MARD-MATNR MARD-WERKS MARD-SPEME']]],
  ['ZSALES', 'Sales', [['DEALER_LIST', 'Dealers by region', 'ZDEALER', 'at_SD', 7, 'KNA1-KUNNR KNA1-NAME1 KNA1-REGIO KNA1-ORT01'], ['ORDERS_MONTH', 'Orders of the month', 'ZSALES_ITEMS', 'at_SD', 15, 'VBAK-VBELN VBAK-KUNNR VBAK-ERDAT VBAP-MATNR VBAP-NETWR'], ['TEST1', 'test', 'ZSALES_ITEMS', 'at_SD', 0, 'VBAK-VBELN']]],
];
const SETS = { ZPO_ITEMS: ['J', 'EKKO', 'Purchase orders with items'], ZVENDOR: ['D', 'LFA1', 'Vendors'], ZVENDOR_ITEMS: ['J', 'BSIK', 'Open vendor items with names'], ZSTOCK: ['D', 'MARD', 'Stock per storage location'], ZDEALER: ['D', 'KNA1', 'Dealers'], ZSALES_ITEMS: ['J', 'VBAK', 'Sales orders with items'], ZSALES_DOCS: ['J', 'VBAK', 'Sales orders by region'] };
const queryName = (area, g, q) => `AQ${area}${g.padEnd(12, '=')}${q.padEnd(14, '=')}`;
function queries(sys, c, r) {
  const { db } = sys, S = sys.ownPrograms, list = S.queries = [], staff = j => [].concat(sys.users?.[j] ?? []).filter(Boolean), sets = new Set(), at = r2 => addDays('20140901', r2.int(0, 3600));
  const blob = (RELID, SRTFD, lines, table) => pack(lines).forEach((CLUSTD, SRTF2) => db.insert(table, { RELID, SRTFD, SRTF2, CLUSTR: CLUSTD.length / 2, CLUSTD }));
  const program = (n, title, by, day, tabs, fields) => { put(sys, 'TRDIR', { NAME: n, SUBC: '1', CNAM: by, CDAT: day, UNAM: by, UDAT: day, VERN: '000001', RSTAT: 'K', APPL: '*', FIXPT: 'X' }); put(sys, 'TRDIRT', { NAME: n, SPRSL: 'E', TEXT: title }); const f = fields.split(' '), t = [...new Set(f.map(x => x.split('-')[0]))], main = t[0]; sys.sources.set(n, `REPORT ${n.toLowerCase()} LINE-SIZE 130 NO STANDARD PAGE HEADING.\n* Generated by the query. Changes are lost.\nTABLES: ${t.join(', ').toLowerCase()}.\nSELECT-OPTIONS sp$00001 FOR ${f[0].toLowerCase()}.\nSTART-OF-SELECTION.\n  SELECT * FROM ${main.toLowerCase()} WHERE ${f[0].split('-')[1].toLowerCase()} IN sp$00001.\n    WRITE: / ${f.filter(x => x.startsWith(main)).map(x => x.toLowerCase()).join(', ')}.\n  ENDSELECT.\n`); for (const x of tabs) put(sys, 'D010TAB', { MASTER: n, TABNAME: x }); };
  for (const [g, text, qs] of QUERIES) {
    db.insert('AQLTS', { SPRSL: 'E', CLAS: g, TINDX: 0, HEAD: 'G', MAXL: 80, TEXT: `User group ${text}` });
    for (const [q, title, set, job, n, fields] of qs) { if (n === 0 && !r.chance(0.8)) continue; const by = r.pick(staff(job).length ? staff(job) : ['SAPADMIN']), from = db.one('USR02', { BNAME: by })?.ERDAT || '20140901', day = [at(r), addDays(from, r.int(20, 200))].sort().at(-1), d = day > addDays(c.end, -40) ? addDays(c.end, -r.int(60, 300)) : day, prog = queryName('H0', g, q), tabs = [...new Set(fields.split(' ').map(x => x.split('-')[0]))];
      db.insert('AQLQCAT', { NUM: g, QNUM: q, CLAS: set }); db.insert('AQLTQ', { SPRSL: 'E', NUM: g, QNUM: q, TINDX: 0, HEAD: 'X', MAXL: 80, TEXT: title }); fields.split(' ').forEach((f, i) => db.insert('AQLTQ', { SPRSL: 'E', NUM: g, QNUM: q, TINDX: i + 1, MAXL: 40, TEXT: (typeOf(f)?.text || f).slice(0, 60) }));
      blob('QU', g.padEnd(12) + q, [['HEAD', `${set}\t${by}\t${d}`], ...fields.split(' ').map(f => ['FIELD', f])], 'AQLDB'); program(prog, title, by, d, tabs, fields); list.push({ prog, g, q, by, n, job }); sets.add(set); }
  }
  for (const s of sets) { const [ART, t, text] = SETS[s]; db.insert('AQLSCAT', { CLAS: s, ART, TSTRUC: t }); db.insert('AQLTS', { SPRSL: 'E', CLAS: s, TINDX: 0, HEAD: 'X', MAXL: 80, TEXT: text }); }
  { const by = S.queryBy, g = 'ZMANAGEMENT', q = 'ORDERS_REGION', s = 'ZSALES_DOCS', d = '20190605', f = 'VBAK-VKORG VBAK-VKBUR VBAK-NETWR'; db.insert('AQGQCAT', { NUM: g, QNUM: q, CLAS: s }); db.insert('AQGSCAT', { CLAS: s, ART: 'J', TSTRUC: 'VBAK' }); db.insert('AQGTB', { SPRSL: 'E', NUM: g, MAXL: 80, TEXT: 'Management, all clients' }); db.insert('AQGTQ', { SPRSL: 'E', NUM: g, QNUM: q, HEAD: 'X', MAXL: 80, TEXT: 'Orders by region' }); db.insert('AQGTS', { SPRSL: 'E', CLAS: s, HEAD: 'X', MAXL: 80, TEXT: SETS[s][2] });
    blob('QU', g.padEnd(12) + q, [['HEAD', `${s}\t${by}\t${d}`], ...f.split(' ').map(x => ['FIELD', x])], 'AQGDB'); program(queryName('ZZ', g, q), 'Orders by region', by, d, ['VBAK'], f); for (const [OBJECT, OBJ_NAME] of [['AQBG', g], ['AQSG', s], ['AQQU', g.padEnd(13) + q]]) put(sys, 'TADIR', { PGMID: 'R3TR', OBJECT, OBJ_NAME, SRCSYSTEM: 'DEV', AUTHOR: by, DEVCLASS: 'ZDEV', MASTERLANG: 'E', CREATED_ON: d }); list.push({ prog: queryName('ZZ', g, q), g, q, by, n: 5, job: 'at_CO' }); }
}

function landscape(sys, c) {
  const { db } = sys, P = sys.ownPrograms, r = sys.rng.fork('edges/11'), end = c.end, staff = j => [].concat(sys.users?.[j] ?? []).filter(Boolean); if (!sys.sources || !sys.jobs) return;
  queries(sys, c, r.fork('queries'));
  for (const m of P.mods) { const s = m.type === 'FORM' ? 'REPS' : m.type; db.insert('SMODILOG', { OBJ_TYPE: 'PROG', OBJ_NAME: m.prog, SUB_TYPE: s, SUB_NAME: m.type === 'DYNP' ? m.prog.padEnd(40) + m.unit : m.prog, INT_TYPE: m.type, INT_NAME: m.unit, OPERATION: 'MOD', MAIN_PROG: m.prog, INCLUDE: m.type === 'FORM' ? m.prog : '', MOD_LANGU: 'E', MOD_USER: m.by, MOD_DATE: m.d, MOD_TIME: '152000', TRKORR: m.ref.k }); if (!db.count('TRDIR', { NAME: m.prog })) { db.insert('TRDIR', { NAME: m.prog, SUBC: m.prog.startsWith('SAPM') ? 'M' : m.prog.startsWith('SAPL') ? 'F' : '1', CNAM: 'SAP', CDAT: '20010101', UNAM: m.by, UDAT: m.d, VERN: '000001' }); if (PACKAGE[m.prog]) put(sys, 'TADIR', { PGMID: 'R3TR', OBJECT: 'PROG', OBJ_NAME: m.prog, SRCSYSTEM: 'SAP', AUTHOR: 'SAP', DEVCLASS: PACKAGE[m.prog], MASTERLANG: 'D' }); } }
  // The changed lines of every modification, as the modification assistant keeps them
  const text = new Map(P.mods.map(m => [m.prog + m.unit, m.lines])); for (const m of db.select('SMODILOG', { OPERATION: 'MOD' }, { order: 'OBJ_NAME, SUB_TYPE, INT_NAME' })) { const lines = text.get(m.OBJ_NAME + m.INT_NAME) || [`  PERFORM z_${m.INT_NAME.toLowerCase().slice(0, 20)}.`]; pack([['', `*{   INSERT         ${m.TRKORR}`], ...lines.map(l => ['', l]), ['', '*}   INSERT']]).forEach((CLUSTD, SORTFIELD) => db.insert('SMODISRC', { RELID: 'MO', ...Object.fromEntries('OBJ_TYPE OBJ_NAME SUB_TYPE SUB_NAME INT_TYPE INT_NAME OPERATION'.split(' ').map(k => [k, m[k]])), SORTFIELD, VERSION: '1', CLUSTR: CLUSTD.length / 2, CLUSTD })); }

  // Variants. First the ones people saved for themselves
  const plain = P.cat.objects.filter(o => o.t === 'P' && o.use?.n && !o.use.menu && !o.use.via && !o.subc && o.runs !== undefined), withFields = plain.map(o => [o, fieldsOf(o.text)]).filter(([, f]) => f.length), used = new Set();
  const value = (f, q, on) => { const t = typeOf(f[2]), n = t?.name; if (isDate(f)) { const a = `${on.slice(0, 6)}01`; return q.chance(0.5) ? { VTYPE: 'D', VNAME: q.pick(['CURRENT MONTH', 'PREVIOUS MONTH', 'TODAY - 7']), LOW: '', HIGH: '', SIGN: 'I', OPTION: 'BT' } : { OPTION: 'BT', LOW: a, HIGH: addDays(a, 27) }; } if (n === 'BUKRS') return { LOW: '1000' }; if (n === 'WERKS') return { LOW: q.pick(['1010', '1010', '1020', '2010']) }; if (n === 'EKORG' || n === 'VKORG') return { LOW: '1000' }; if (['GJAHR', 'RYEAR', 'MJAHR'].includes(n)) return { LOW: on.slice(4, 6) > '03' ? on.slice(0, 4) : String(+on.slice(0, 4) - 1) }; return null; };
  for (const [o, f] of r.shuffle(withFields).slice(0, r.int(55, 75))) for (let i = r.weighted([[1, 5], [2, 3], [3, 1]]); i > 0; i--) {
    const users = [].concat(sys.users?.[o.use.who] ?? []).flat().filter(u => typeof u === 'string'); if (!users.length) break; const by = r.pick(users), from = [db.one('USR02', { BNAME: by })?.ERDAT || o.on, o.chg, '20140401'].sort().at(-1), room = (Date.UTC(+end.slice(0, 4), +end.slice(4, 6) - 1, +end.slice(6)) - Date.UTC(+from.slice(0, 4), +from.slice(4, 6) - 1, +from.slice(6))) / 864e5; if (room < 40) break; const day = addDays(from, r.int(5, room - 5)), nm = r.pick(['MONTHLY', 'PUNE', 'PLANT 1010', 'HO REPORT', 'REVIEW', 'WEEK', by.slice(0, 8), 'TEST', 'AUDIT', 'MGMT']), k = o.name + nm; if (used.has(k)) continue; used.add(k);
    save(sys, o.name, nm, by, day, { MONTHLY: 'Every month', PUNE: 'Pune', 'PLANT 1010': 'Plant 1010 only', 'HO REPORT': 'For the head office', REVIEW: 'Monthly review', WEEK: 'This week', TEST: 'test', AUDIT: 'For the auditors', MGMT: 'Management' }[nm] || `Own selection of ${by}`, f.map(x => { const v = value(x, r, day); return row(x[0], x[1], v || {}); }));
  }
  // Jobs of own reports with a variant. In some of them the dates were typed in and never moved.
  const dated = r.shuffle(withFields.filter(([o, f]) => o.kind === 'list' && f.some(x => x[1] === 'S' && isDate(x)) && !sys.jobs.some(j => j.program === o.name) && o.chg < '20240101')), by = [].concat(sys.users?.basisTeam ?? 'BATCHUSER')[0], n = r.int(6, 8);
  dated.slice(0, n + 4).forEach(([o, f], i) => {
    const stale = i < n, always = i === n, freq = r.pick(['weekly', 'monthly', 'monthly']), y = r.pick(['2022', '2023', '2024']), on = stale ? `${y}04${pad(r.int(6, 26), 2)}` : `2023${pad(r.int(1, 12), 2)}${pad(r.int(5, 25), 2)}`, dateField = f.find(x => x[1] === 'S' && isDate(x))[0], variant = r.pick(['MAIL_LIST', 'NIGHT', 'JOB1', 'AUTO']);
    save(sys, o.name, variant, by, on, stale ? r.pick(['For the job', 'Batch']) : 'For the job', f.map(x => x[0] === dateField ? row(x[0], 'S', stale ? { OPTION: 'BT', LOW: `${y}0401`, HIGH: `${+y + 1}0331` } : always ? { OPTION: 'GE', LOW: '20140401' } : { OPTION: 'BT', SIGN: 'I', LOW: '', HIGH: '', VTYPE: 'D', VNAME: 'PREVIOUS MONTH' }) : row(x[0], x[1], isDate(x) ? {} : value(x, r, on) || {})));
    const job = { name: `${o.name.slice(0, 24)}_J`, program: o.name, freq, time: `${pad(r.int(1, 4), 2)}${pad(r.int(0, 11) * 5, 2)}00`, user: 'BATCHUSER', variant, custom: true }; (sys.variants ??= {})[`${o.name}|${variant}`] = {}; sys.jobs.push(job); if (!stale) P.stale.push([o.name, variant, always ? 'The date is only a start, everything since 2014 is wanted' : 'The dates come from a variable (previous month)']);
  });
}
// Entries of the auditors after the year was closed, in the special period 13
function history(h) {
  const { q, run, U, last, rng } = h, { db } = h.sys;
  for (const y of [2025, 2026]) for (let i = rng.int(2, 4); i > 0; i--) { const d = work(h, `${y}${rng.pick(['04', '05'])}${pad(rng.int(8, 27), 2)}`), w = rng.int(30, 900) * 1000; if (d <= last && (h.sys.ownPrograms.audit = (h.sys.ownPrograms.audit || 0) + 1)) q.push(d, clock(rng, 10, 17), e => {
    const o = db.one('T001B', { BUKRS: '1000', MKOAR: '+' }), want = `${y - 1}013`; if (o.FRYE2 + o.FRPE2 !== want) run({ ...e, time: '095000' }, 'OB52', U.controller, { bukrs: '1000', from: o.FRYE1 + o.FRPE1, to: o.TOYE1 + o.TOPE1, from2: want, to2: `${y - 1}016` });
    run(e, 'FB50', U.controller, { bukrs: '1000', budat: `${y}0331`, bldat: `${y}0331`, monat: '13', text: `Audit entry ${y - 1}-${String(y).slice(2)}`, items: [{ hkont: rng.pick(['0000417000', '0000420000'].filter(a => db.count('SKB1', { BUKRS: '1000', SAKNR: a }))), kostl: '0000101400', shkzg: 'S', wrbtr: w }, { hkont: h.sys.provisions ??= db.query("SELECT s.SAKNR a FROM SKB1 s JOIN SKAT t ON t.SAKNR=s.SAKNR AND t.SPRAS='E' WHERE s.BUKRS='1000' AND t.TXT50 LIKE '%rovision%' AND s.MITKZ='' AND s.XINTB='' ORDER BY 1")[0].a, shkzg: 'H', wrbtr: w }] }); }); }
}
// What follows from the finished system
function after(sys, c) {
  const { db } = sys, P = sys.ownPrograms, r = sys.rng.fork('edges/11/after');
  // Every variant has a text and contents, also the ones of SAP's reports
  const full = new Set(db.query(`SELECT DISTINCT REPORT||'|'||VARIANT k FROM VARI WHERE CLUSTD<>''`).map(x => x.k)); for (const v of db.select('VARID', {}, { order: 'REPORT, VARIANT' })) { const k = `${v.REPORT}|${v.VARIANT}`; if (full.has(k)) continue; const p = sys.variants?.[k] || {}; save(sys, v.REPORT, v.VARIANT, v.ENAME, v.EDAT, 'For the job', Object.entries(p).map(([n, x]) => row(n.toUpperCase().slice(0, 8), n[0] === 's' ? 'S' : 'P', x === 'current period' ? { VTYPE: 'D', VNAME: 'CURRENT MONTH', SIGN: 'I', OPTION: 'BT' } : { LOW: String(x) }))); }
  for (const { prog, by, n } of P.queries) if (n) for (let m = c.start.slice(0, 6); m <= c.end.slice(0, 6); m = addDays(m + '28', 10).slice(0, 6)) { const k = r.int(0, n + 1), d = [m + pad(r.int(3, 20), 2), c.end].sort()[0], u = who(sys, by, 'SQ01', d); if (k && d >= c.start && u) sys.use('R', prog, u, d, k, 'SQ01'); }
}

// ---- The rules ----
const code = text => statements(text).map(s => outside(s.text, x => x.toUpperCase())), TEST = /^(IF|ELSEIF|CHECK|CASE|WHEN|WHILE|SELECT|DELETE|LOOP AT)\b/;
// Tests of the user name or a fiscal year against a fixed value
export const fixedValues = text => code(text).filter(s => TEST.test(s)).flatMap(s => [...s.matchAll(/\b(SY-UNAME|(?:[A-Z0-9_]+[-~])?(?:P_)?(?:GJAHR|RYEAR|MJAHR|LFGJA))\s*(?:=|<>|>=|<=|>|<|EQ|NE|GE|LE|GT|LT)\s*'([^']+)'/g)].map(m => [m[1], m[2]]));
export const calls = text => code(text).flatMap(s => { const out = []; let m; if ((m = /^CALL FUNCTION '([ZY][^']*)'/i.exec(s)) && !/ DESTINATION /.test(s)) out.push(['F', m[1].toUpperCase()]); if ((m = /^SUBMIT ([ZY]\w+)/.exec(s))) out.push(['R', m[1]]); if ((m = /\b([ZY]CL_\w+)=>(\w+)/.exec(s))) out.push(['M', `${m[1]}=>${m[2]}`]); return out; });
// A yearly total that leaves out periods, worked out from the tables: [year, what the report says, what is right]
export function yearTotals(db, spec, bukrs) {
  const [kind, low, high] = Array.isArray(spec) ? spec : spec === 'special' ? [spec, '0000400000', '0000899999'] : [spec, '0000410000', '0000479999'];
  const sum = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => `HSL${pad(a + i, 2)}`).join('+');
  if (kind === 'special') return db.query(`SELECT RYEAR y,ROUND(SUM(${sum(1, 12)}),2) a,ROUND(SUM(${sum(1, 16)}),2) b FROM GLT0 WHERE RLDNR='00' AND RRCTY='0' AND RVERS='001' AND BUKRS=? AND RACCT BETWEEN ? AND ? GROUP BY 1 HAVING ABS(SUM(${sum(13, 16)}))>1 ORDER BY 1`, bukrs, low, high);
  const x = (y, w) => db.query(`SELECT ROUND(COALESCE(SUM(CASE SHKZG WHEN 'S' THEN DMBTR ELSE -DMBTR END),0),2) n FROM BSIS WHERE BUKRS=? AND HKONT BETWEEN ? AND ? AND ${w}`, bukrs, low, high)[0].n; return ['2025'].map(y => ({ y, a: x(y, `BUDAT BETWEEN '${y}0101' AND '${y}1231'`), b: x(y, `GJAHR='${y}'`) })).filter(z => z.a !== z.b);
}
function derive(sys, c) {
  const { db } = sys, P = sys.ownPrograms, truth = x => sys.truth.push({ sub: 'code', ...x }), ran = new Set([...sys.usage.keys()].map(k => k.split('|')).filter(k => k[0] === 'R').map(k => k[1])), num = n => Number(n).toLocaleString('en-IN');
  const FM = new Set(db.query('SELECT FUNCNAME n FROM TFDIR').map(x => x.n)), PR = new Set(db.query('SELECT NAME n FROM TRDIR').map(x => x.n)), ME = new Set(db.query('SELECT CLSNAME||\'=>\'||CMPNAME n FROM SEOCOMPO').map(x => x.n));
  for (const o of P.cat.objects) {
    const key = o.name, fixed = o.t === 'P' && !o.subc && !o.exit ? fixedValues(o.text) : [], e = o.edge || {};
    if (fixed.length && ran.has(key)) truth({ kind: 'PROG_HARDCODED', key, objects: [key, ...new Set(fixed.map(x => x[1]))], fact: `${o.title}: the code tests ${[...new Set(fixed.map(([f, v]) => `${f} against ${v}`))].join(', ')}${e.hard ? `. It holds ${e.hard}` : ''}`, expected: 'move the value into a table or an authorization' }); else if (e.soft && !e.yearEnd) truth({ kind: 'PROG_HARDCODED_DECOY', key, objects: [key], fact: e.soft, expected: 'fine' });
    for (const [t, n] of new Set(calls(o.text).map(x => x.join('|'))).values().map(x => x.split('|')).filter(([t, n]) => !(t === 'F' ? FM : t === 'R' ? PR : ME).has(n))) { truth({ kind: 'PROG_CALLS_MISSING', key, objects: [key, n], fact: `Calls ${{ F: 'function module', R: 'report', M: 'method' }[t]} ${n}, which no longer exists. ${ran.has(key) ? 'The report itself is in use and breaks off when it gets there' : 'Nobody runs it any more'}`, expected: ran.has(key) ? 'repair' : 'delete' }); break; }
    if (e.remote) truth({ kind: 'PROG_CALLS_MISSING_DECOY', key, objects: [key, e.remote], fact: `${e.remote} is not in this system, because it runs in the warehouse system (DESTINATION WMS_PRD)`, expected: 'fine' });
    if (e.yearEnd === 'fine') truth({ kind: 'PROG_YEAR_END_WRONG_DECOY', key, objects: [key, 'GLT0'], fact: e.soft, expected: 'fine' }); else if (e.yearEnd && ran.has(key)) { const x = yearTotals(db, e.yearEnd, '1000').at(-1); if (x) truth({ kind: 'PROG_YEAR_END_WRONG', key, objects: [key, 'GLT0'], fact: String(e.yearEnd).startsWith('special') ? `Adds HSL01 to HSL12 only. The special periods 13 to 16 are missing: for company 1000 and ${x.y} it shows ${num(x.a)}, the ledger has ${num(x.b)}` : `Takes the calendar year for the fiscal year (April to March): for company 1000 and ${x.y} it shows ${num(x.a)}, the fiscal year has ${num(x.b)}`, expected: 'correct the periods', value: x.b }); }
  }
  // Jobs that still come back, with a variant whose dates were typed in and are long over
  const content = variantLines(db), limit = addDays(c.end, -365); for (const j of db.query(`SELECT DISTINCT p.PROGNAME p,p.VARIANT v,p.JOBNAME j FROM TBTCP p JOIN TBTCO o ON o.JOBNAME=p.JOBNAME AND o.JOBCOUNT=p.JOBCOUNT WHERE o.PERIODIC='X' AND p.VARIANT<>'' ORDER BY 1,2`)) {
    const old = (content.get(`${j.p}|${j.v}`) || []).find(x => /^\d{8}$/.test(x.HIGH) && x.HIGH < limit && ['BT', ''].includes(x.OPTION)); if (old && !sys.truth.some(t => t.kind === 'VARIANT_OLD_DATE' && t.key === `${j.p}/${j.v}`)) truth({ kind: 'VARIANT_OLD_DATE', key: `${j.p}/${j.v}`, objects: [j.p, j.v, j.j], fact: `Job ${j.j} runs again and again with ${old.SELNAME} from ${old.LOW} to ${old.HIGH}, so its list never changes`, expected: 'use a date variable or stop the job' }); }
  for (const [p, v, fact] of P.stale) if (db.count('TBTCP', { PROGNAME: p, VARIANT: v })) truth({ kind: 'VARIANT_OLD_DATE_DECOY', key: `${p}/${v}`, objects: [p, v], fact, expected: 'fine' });
}
function verify(sys, c, assert) {
  const { db } = sys, n = s => db.query(s)[0].n; assert.equal(n(`SELECT COUNT(*) n FROM VARID d WHERE NOT EXISTS (SELECT 1 FROM VARI v WHERE v.REPORT=d.REPORT AND v.VARIANT=d.VARIANT AND v.CLUSTD<>'')`), 0, 'variants without contents'); assert.equal(n(`SELECT COUNT(*) n FROM VARID d WHERE NOT EXISTS (SELECT 1 FROM VARIT v WHERE v.REPORT=d.REPORT AND v.VARIANT=d.VARIANT)`), 0, 'variants without a text');
  assert.equal(n(`SELECT COUNT(*) n FROM AQLQCAT q WHERE NOT EXISTS (SELECT 1 FROM AQLSCAT s WHERE s.CLAS=q.CLAS) OR NOT EXISTS (SELECT 1 FROM TRDIR t WHERE t.NAME LIKE 'AQH0'||q.NUM||'%'||q.QNUM||'%')`), 0, 'queries without info set or program'); assert.equal(n(`SELECT COUNT(*) n FROM SMODILOG l WHERE OPERATION='MOD' AND NOT EXISTS (SELECT 1 FROM E070 e WHERE e.TRKORR=l.TRKORR)`), 0, 'modification without its request');
  if (sys.ownPrograms.audit) assert.ok(n(`SELECT COUNT(*) n FROM BKPF WHERE BUKRS='1000' AND MONAT='13'`) > 0, 'audit entries in period 13'); // a short build ends before the first year-end
}
export default {
  master, landscape, history, after, derive, verify, tables: 'VARID VARIT VARI AQLQCAT AQLSCAT AQLTQ AQLTS AQLDB AQGQCAT AQGSCAT AQGTB AQGTQ AQGTS AQGDB SMODISRC SMODILOG'.split(' '),
  covers: {
    build: { 'Report variants': db => db.query(`SELECT COUNT(*) n FROM VARI WHERE CLUSTD<>''`)[0].n, 'User-built queries': db => db.count('AQLQCAT') + db.count('AQGQCAT'), 'More changes to SAP code': db => db.count('SMODILOG', { OPERATION: 'MOD' }) },
    edges: { 'Fixed values in code': ['PROG_HARDCODED'], 'Wrong results only at year end': ['PROG_YEAR_END_WRONG'], 'Program calling a deleted one': ['PROG_CALLS_MISSING', 'VARIANT_OLD_DATE'] },
  },
};
