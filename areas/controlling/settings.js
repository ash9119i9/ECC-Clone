// Settings and master data for asset accounting and controlling.
import * as germany from './germany.js';
import { ACC } from '../../setup/company.js';
import { addDays, pad } from '../../core/util.js';
import { glAccount, range, put, lines, acc } from '../kit.js';
import { settings as profitCentres } from './pca.js';
import { settings as profitability, gaps } from './copa-settings.js';
import { CENTRES, IDLE, CLOSED, LATE, HIERARCHY, VENDORS, CLASSES, ASSET_ACCOUNTS, CYCLES, SEGMENTS, FIGURES, LOCATIONS, ORDER_TYPES } from './data.js';

// The files in setup/ import areas/index.js, which waits for this folder. A plain import would wait for itself forever, so they are fetched on the side and ready long before the build starts.
let creator, luw, REGION, gstCheck;
import('../../setup/users.js').then(m => ({ creator, luw } = m)); import('../../setup/customizing.js').then(m => ({ REGION } = m)); import('../../setup/master.js').then(m => ({ gstCheck } = m));

export const maker = (...a) => creator(...a); // who would have made something on that day
export const CHART = 'RPIN', E = { SPRAS: 'E' }, GOLIVE = '20140401';
// Asset transaction types: type|group|text|flags|offsetting type|type for additions of the same year|document type
// Flags: C capitalizes, D deactivates, R revenue, G gain or loss, X not for manual use, P earlier year
const TYPES = lines(`100|10|External asset acquisition|C|||AA
101|10|Acquisition for a negative asset|C|||AA
103|10|Incidental costs, non-deduct. input tax (fol. yrs)|C|||AA
105|10|Credit memo in invoice year|C|||AA
110|10|In-house acquisition|C|||AA
115|10|Settlement from CO to assets|CX|||AA
120|10|Goods receipt|C|||WE
121|10|Goods receipt for production order|C|||WE
160|12|Credit memo in following years|P|||AA
180|15|Down payment||||AA
200|20|Retirement without revenue|DGP||250|AA
210|20|Retirement with revenue|DRGP||260|AA
250|25|Retirement of current-yr acquis., w/o revenue|DG|||AA
260|25|Retirement of current-yr acquis., with revenue|DRG|||AA
300|30|Retirmt transfer of prior-yr acquis. frm cap.asset|DP|310|320|AA
310|31|Acquiring transfer of prior-yr acquis. frm cap.asset|CP|||AA
320|32|Retirmt transfer of current-yr acquis.|D|330||AA
330|33|Acquiring transfer of current-yr acquis.|C|||AA
331|33|Acq. transfer from AuC, final settlement, prior yrs|CXP|||AA
336|33|Acq. transfer from AuC, final settlement, curr. yr|CX|||AA
340|30|Retirmt transfer of prior-year bal. from AuC, item|DXP|341|345|AA
341|31|Acquis. transfer of prior-yr bal. from AuC, item|CXP|||AA
345|32|Retirmt transfer of current-yr acq. from AuC, item|DX|346||AA
346|33|Acquis. transfer of current-yr acq. from AuC, item|CX|||AA
400|40|Post-capitalization|CP|||AA
500|50|Manual ordinary depreciation on prior-yr acquis.|P|||AF
600|60|Unscheduled dep. on prior-year acquis.|P|||AF
650|65|Unplanned depreciation on current-year acquis.||||AF
700|70|Write-up ordinary and special depreciation||||AF
970|97|Take-over of an asset acquired in an earlier year|XP|||UE
971|97|Take-over of current-year acquisitions|X|||UE`);
const STATUS = lines(`I0001|CRTD|Created
I0002|REL|Released
I0022|BUDG|Budgeted
I0028|SETC|Settlement rule created
I0045|TECO|Technically completed
I0046|CLSD|Closed
I0076|DLFL|Deletion flag`);

// A group of cost centres (class 0101), cost elements (0102), orders (0103) or profit centres (0106). An existing group is replaced.
export function group(db, setclass, setname, text, { nodes = [], values = [] }) {
  const key = { SETCLASS: setclass, SUBCLASS: setclass === '0102' ? 'RPCA' : setclass === '0103' ? '' : '1000', SETNAME: setname }, [tab, field] = { '0101': ['CCSS', 'KOSTL'], '0102': ['CCSS', 'KSTAR'], '0103': ['CCSS', 'AUFNR'], '0106': ['GLPCT', 'RPRCTR'] }[setclass];
  for (const t of ['SETHEADER', 'SETHEADERT', 'SETNODE', 'SETLEAF']) db.delete(t, key);
  db.insert('SETHEADER', { ...key, SETTYPE: nodes.length ? 'S' : 'B', XUNIQ: '', CREUSER: 'BATCHUSER', CREDATE: GOLIVE, UPDUSER: 'BATCHUSER', UPDDATE: GOLIVE, TABNAME: tab, FIELDNAME: field, SET_OLANGU: 'E' }); db.insert('SETHEADERT', { ...key, LANGU: 'E', DESCRIPT: text });
  nodes.forEach((n, i) => db.insert('SETNODE', { ...key, LINEID: i + 1, SUBSETCLS: setclass, SUBSETSCLS: key.SUBCLASS, SUBSETNAME: n, SEQNR: i + 1 }));
  values.forEach((v, i) => { const [a, b = a] = [v].flat(); db.insert('SETLEAF', { ...key, LINEID: i + 1, VALSIGN: 'I', VALOPTION: a === b ? 'EQ' : 'BT', VALFROM: a, VALTO: b, SEQNR: i + 1 }); });
}
// The values of a group with everything below it, as [from, to].
export function members(db, setclass, setname, subclass = setclass === '0102' ? 'RPCA' : '1000') {
  const key = { SETCLASS: setclass, SUBCLASS: subclass, SETNAME: setname };
  return [...db.select('SETLEAF', key, { order: 'LINEID' }).map(l => [l.VALFROM, l.VALTO]), ...db.select('SETNODE', key, { order: 'LINEID' }).flatMap(n => members(db, n.SUBSETCLS, n.SUBSETNAME, n.SUBSETSCLS))];
}
export function costCentre(db, k, { from = GOLIVE, to = '99991231', by = 'BATCHUSER' } = {}) {
  if (db.count('CSKS', { KOKRS: '1000', KOSTL: k.kostl })) return db.update('CSKS', { KOKRS: '1000', KOSTL: k.kostl }, { KHINR: k.khinr });
  db.insert('CSKS', { KOKRS: '1000', KOSTL: k.kostl, DATBI: to, DATAB: from, ERSDA: from, USNAM: by, BUKRS: k.bukrs, KOSAR: k.kosar, VERAK: 'Department head', WAERS: 'INR', KHINR: k.khinr, PRCTR: 'PC' + k.bukrs, WERKS: k.werks, OBJNR: 'KS1000' + k.kostl, SPRAS: 'E', LAND1: 'IN' });
  db.insert('CSKT', { ...E, KOKRS: '1000', KOSTL: k.kostl, DATBI: to, KTEXT: k.text.slice(0, 20).trim(), LTEXT: k.text, MCTXT: k.text.toUpperCase().slice(0, 20).trim() });
}

export function customizing(sys, c) {
  const { db } = sys, r = sys.rng.fork('controlling/settings'), by = creator(c, r, '20140318', 'basis'), companies = c.companies.map(x => x.bukrs), flag = (f, x) => f.includes(x) ? 'X' : ''; let copa;
  luw(sys, () => {
    // --- Accounts. The asset accounts become reconciliation accounts: nobody posts to them by hand.
    const own = accounts => { for (const [saknr, text, x = {}] of accounts) glAccount(sys, { saknr, text, by, ...x }); }, asset = { type: 'B', fstag: 'G007', mitkz: 'A', ktoks: 'ANL.' }, cost = { cost: '01' };
    own([[2010, 'Acc. depreciation buildings', asset], [11010, 'Acc. depreciation plant and machinery', asset], [12000, 'Vehicles', asset], [12010, 'Acc. depreciation vehicles', asset], [21010, 'Acc. depreciation furniture', asset], [22000, 'Computers and IT equipment', asset], [22010, 'Acc. depreciation IT equipment', asset],
      [23000, 'Office equipment', asset], [23010, 'Acc. depreciation office equipment', asset], [24000, 'Low value assets', asset], [24010, 'Acc. depreciation low value assets', asset], [31000, 'Software and licences', asset], [31010, 'Acc. amortisation software', asset], [32000, 'Assets under construction', asset],
      [199990, 'Clearing asset acquisition', { type: 'B' }], [165000, 'Term loan from bank', { type: 'B' }], [165100, 'Cash credit from bank', { type: 'B' }], [240000, 'Interest on term loan', { fstag: 'G001' }], [240100, 'Interest on cash credit', { fstag: 'G001' }], [200010, 'Loss on scrapped assets', { fstag: 'G001' }], [250000, 'Gain on asset sale', { fstag: 'G001' }], [820000, 'Revenue from asset sale', { fstag: 'G029' }], [825000, 'Clearing asset sale', { fstag: 'G001' }],
      [211000, 'Depreciation', cost], [211100, 'Depreciation buildings', cost], [211200, 'Depreciation furniture', cost], [211300, 'Depreciation vehicles', cost], [211400, 'Depreciation IT equipment', cost], [211500, 'Depreciation office equipment', cost], [211600, 'Depreciation low value assets', cost], [211700, 'Amortisation software', cost],
      [440100, 'Training', { ...cost, mwskz: '-' }], [472000, 'Fuel and water', { ...cost, mwskz: '-' }], [475000, 'Insurance', { ...cost, mwskz: '-' }], [478100, 'Software subscriptions', { ...cost, mwskz: '-' }], [811000, 'Own work capitalised', { cost: '22' }],
      [631000, 'Assessment utilities', { cost: '42' }], [632000, 'Assessment canteen and personnel', { cost: '42' }], [633000, 'Assessment IT services', { cost: '42' }], [634000, 'Assessment export office', { cost: '42' }], [635000, 'Assessment maintenance', { cost: '42' }], [651000, 'Settlement of orders', { cost: '21' }]]);
    db.update('SKB1', { SAKNR: ASSET_ACCOUNTS.flatMap(x => x.slice(1, 3)).filter(Boolean).map(acc) }, { MITKZ: 'A' });

    // --- Chart of depreciation with three areas: 01 book, 15 income tax India (rates per block of assets), 20 cost accounting
    put(sys, 'T096', { AFAPL: CHART, BPLAKT: 'X', AFAPLO: '0IN' });
    for (const [a, short, text, gl] of [['01', 'Book', 'Book depreciation, Companies Act', '1'], ['15', 'Income tax', 'Depreciation as per Income Tax Act', '0'], ['20', 'Cost acctg', 'Cost accounting depreciation', '0']]) {
      const main = a === '01'; put(sys, 'T093', { AFAPL: CHART, AFABER: a, XSTORE: 'X', BUHBKT: gl, AFABEO: 'X', VZANSW: '+', VZREST: '0', VZNAFA: '-', VZSAFA: '0', VZAAFA: a === '15' ? '0' : '-', VZINVZ: '0', VZAWMA: '0', VZINDW: '0', VZINDA: '0', VZZINS: '0', VIEW0: 1, VIEW1: main ? 1 : 0 });
      put(sys, 'T093A', { AFAPL: CHART, AFABE: a, WRTAFB: main ? '00' : '01', PARAFB: '00', XWRTID: main ? '' : 'X', CURTP: '10' }); put(sys, 'T093T', { ...E, AFAPL: CHART, AFABER: a, AFBKTX: short, AFBTXT: text });
      for (const b of companies) put(sys, 'T093B', { BUKRS: b, AFABE: a, WAERS: 'INR', RUNDEN: 0, GWGWRT: 5000, GWGBST: 5000, ABGJA: 2023, AFRHY: 1, PERIV: c.periv });
    }
    for (const b of companies) { put(sys, 'T093C', { BUKRS: b, BUKRSN: b, PERIV: c.periv, MONMIT: 15, DATUM: '20240331', AFAPL: CHART, XANUEB: 0, LGJAHR: 2023, AFBLRT: 'AF', APERBLRT: 'AA', MWSKZVA: 'V0', MWSKZAA: 'A0' }); put(sys, 'T093D', { BUKRS: b, AFABER: '01', AFBRHY: 1, AFBKST: 'X', AFBAUF: 'X', AFBLPE: 12, AFBLGJ: 2023, AFBANZ: 1, STATUS: 0 }); }
    for (const [k, text, cut] of [['0000', 'No depreciation', ''], ['LINA', 'Straight-line over life to book value zero', ''], ['RPS5', 'Straight-line over life, 5 % residual value', 'I05'], ['GWG', 'Low value assets, 100 % at once', ''], ['IT10', 'Income tax block 10 %, half below 180 days', ''], ['IT15', 'Income tax block 15 %, half below 180 days', ''], ['IT40', 'Income tax block 40 %, half below 180 days', '']]) { put(sys, 'T090NA', { AFAPL: CHART, AFASL: k, XAKTIV: 'X', ANHWSL: cut }); put(sys, 'T090NAT', { ...E, AFAPL: CHART, AFASL: k, AFATXT: text }); }
    for (const k of CLASSES) {
      const auc = k.ktogr === '00040000', low = k.ktogr === '00050000';
      put(sys, 'ANKA', { ANLKL: k.anlkl, ERNAM: by, ERDAT: '20140318', NUMKR: k.numkr, KTOGR: k.ktogr, FELEI: 'S' + k.anlkl.slice(4, 6) + '0', INKEN: auc ? '' : 'X', XAKTIV: auc ? '' : 'X', MEINS: 'EA', XOPVW: auc ? 'X' : '' });
      put(sys, 'ANKT', { ...E, ANLKL: k.anlkl, TXK20: k.text.slice(0, 20).trim(), TXK50: k.text });
      for (const [a, [life, afasl, rate]] of Object.entries(k.terms)) put(sys, 'ANKB', { ANLKL: k.anlkl, AFAPL: CHART, AFABE: a, BDATU: '99991231', ADATU: '19000101', ERNAM: by, ERDAT: '20140318', AFASL: afasl, NDJAR: life, NDPER: low && a !== '15' ? 1 : 0, NAPRZ: rate, XGWGK: low ? 1 : 0 });
    }
    for (const k of CLASSES) put(sys, 'T095A', { KTOGR: k.ktogr }); put(sys, 'T091', { ANHWSL: 'I05' });
    for (const [w, list] of Object.entries(LOCATIONS)) for (const [k, text] of Object.entries(list)) put(sys, 'T499S', { WERKS: w, STAND: k, KTEXT: text });
    for (const [k, cost, depr, expense] of ASSET_ACCOUNTS) {
      const key = { KTOPL: 'RPCA', KTOGR: k.padStart(8, '0'), AFABE: '01' };
      put(sys, 'T095', { ...key, KTANSW: acc(cost), KTANSG: acc(199990), KTERLW: acc(825000), KTVERK: acc(825000), KTMEHR: acc(250000), KTMIND: ACC_LOSS, KTREST: acc(200010), KTVBAB: acc(825000), KTENAK: acc(250000), KTCOAB: k === '40000' ? ACC.repairs : '' });
      if (depr) put(sys, 'T095B', { ...key, KTNAFB: acc(depr), KTNAFG: acc(expense), KTNAFU: acc(expense), KTAAFB: acc(depr), KTAAFG: acc(expense), KTAAFU: acc(expense), KTNZUS: acc(250000), KTAZUS: acc(250000) });
    }
    for (const [t, g, text, f, off, cur, blart] of TYPES) { put(sys, 'TABW', { BWASL: t, BWAGRP: g, XVERGA: flag(f, 'P'), XAKTIV: flag(f, 'C'), XDEAKT: flag(f, 'D'), XABGMM: flag(f, 'G'), XERLOS: flag(f, 'R'), XABUCH: flag(f, 'X'), ANSHKZ: /^[23][05]|^3[24]0|^210|^260|^105|^160/.test(t) && !['330', '310'].includes(t) ? 'H' : 'S', BWASLG: off, BWASLN: cur, BLART: blart, XUMBHI: ['300', '310', '320', '330'].includes(t) ? 'X' : '' }); put(sys, 'TABWT', { ...E, BWASL: t, BWATXT: text.slice(0, 50) }); }
    for (const g of new Set(TYPES.map(t => t[1]))) put(sys, 'TABWG', { BWAGRP: g, XZUGNE: ['10', '33'].includes(g) ? 'X' : '', XZUGDA: ['10', '31', '33'].includes(g) ? 'X' : '', XANTEI: /^[23]/.test(g) ? 1 : 0, VZJSAL: ['10', '12', '15', '31', '33', '40'].includes(g) ? '+' : /^[23]/.test(g) ? '-' : '' });


    // --- Controlling
    for (let y = 2023; y <= 2027; y++) put(sys, 'TKA00', { KOKRS: '1000', GJAHR: y, KOSTS: '1', AUFTR: '1', OAUFT: '1', RKBUK: 'X', ANLAA: 'X', PCRCH: '1' });
    profitCentres(sys);
    put(sys, 'TKA09', { KOKRS: '1000', VERSN: '000', ACTUAL: 'X', PLANNING: 'X' }, { KOKRS: '1000', VERSN: '001', PLANNING: 'X', REFVS: '000' });
    for (const k of 'FHWVLES') put(sys, 'TKA05', { KOSAR: k, BKZER: k === 'V' ? '' : 'X', PKZER: k === 'V' ? '' : 'X' });
    for (const [t, text, scope] of ORDER_TYPES) { put(sys, 'T003O', { AUART: t, AUTYP: '01', NUMKR: '03', APROF: t === 'ZINV' ? 'RPINV' : 'RPOH', BPROF: 'RPBUD', LAYOUT: 'RP01', SCOPE: scope, CHGKZ: 'X' }); put(sys, 'T003P', { ...E, AUART: t, TXT: text }); }
    for (const [s, short, text] of STATUS) { put(sys, 'TJ02', { ISTAT: s }); put(sys, 'TJ02T', { ...E, ISTAT: s, TXT04: short, TXT30: text }); }

    // --- Number ranges and an own document type: asset invoices are kept apart from other bills
    put(sys, 'T003', { BLART: 'ZA', NUMKR: '19', STBLA: 'KA', KOARS: 'AKMS', XKOAA: 'X', XKOAK: 'X', XKOAM: 'X', XKOAS: 'X' }); put(sys, 'T003T', { ...E, BLART: 'ZA', LTEXT: 'Vendor invoice asset' });
    for (const b of companies) for (const k of CLASSES) range(sys, 'ANLAGENNUM', k.numkr, +k.numkr * 10000, pad(+k.numkr * 10000 + 9999, 12), { sub: b });
    range(sys, 'AUFTRAG', '03', 600000, '000000699999', { level: 600000 + r.int(150, 700) }); range(sys, 'CO_ABRECHN', '01', 1, '0099999999', { level: r.int(300, 1500) });

    copa = profitability(sys, c, { by, r: sys.rng.fork('controlling/copa'), creator });
    germany.customizing(sys, { by, day: '20231016' });

    // --- Cost centres
    for (const k of [...CENTRES, LATE]) costCentre(db, k, { by });
    const idle = r.shuffle(IDLE).slice(0, r.int(2, 4)), closed = r.shuffle(CLOSED).slice(0, r.int(2, 4)), centre = ([k, bukrs, werks, kosar, khinr, text, to]) => ({ kostl: acc(k), bukrs, werks, kosar, khinr, text, to });
    sys.controlling = { idle: idle.map(centre), closed: closed.map(centre), copa };
    for (const k of sys.controlling.idle) costCentre(db, k, { by: creator(c, r, '20220401', 'basis'), from: `${r.int(2018, 2023)}0401` });
    for (const k of sys.controlling.closed) costCentre(db, k, { by, to: k.to });

    // --- Statistical key figures, and the allocation cycles with their segments. T811K names the cost elements (kind 1), senders (2), receivers (3) and the key figure (4), T811F the weight or percentage of each receiver.
    for (const f of FIGURES) put(sys, 'TKA03', { KOKRS: '1000', STAGR: f.stagr, MSEHI: f.unit, GRTYP: f.grtyp });
    for (const y of CYCLES) put(sys, 'T811C', { TAB: 'CCSS', CYCLE: y.cycle, SDATE: y.start, KUMUFLAG: y.sum, EDATE: '99991231', CRDATE: addDays(y.start, -4), PUSER: by, MODDATE: addDays(y.start, -4), MODUSER: by, ITERFLAG: '', ALART: y.kind, IPKNZ: 'I', NEGTEST: 1 });
    const seen = {}; for (const g of SEGMENTS) {
      const key = { TAB: 'CCSS', CYCLE: g.cycle, SDATE: CYCLES.find(y => y.cycle === g.cycle).start, SEQNR: seen[g.cycle] = (seen[g.cycle] || 0) + 1 }, k = (kind, field, values) => values.forEach(([a, b = a], i) => put(sys, 'T811K', { ...key, SETKIND: kind, POS: i + 1, FIELD: field, VALMIN: a, VALMAX: b === a ? '' : b }));
      put(sys, 'T811S', { ...key, NAME: g.name, SEQPOS: key.SEQNR, SRULE: '1', RRULE: g.percent ? '3' : '1', NEGTEST: 1, SPERCENT: 100, ASACC: g.own }); k('1', 'KSTAR', [g.kstar]); k('2', 'KOSTL', g.from.map(x => [x])); k('3', 'KOSTL', g.to.map(x => [x])); if (g.stagr) k('4', 'STAGR', [[g.stagr]]);
      g.to.forEach((x, i) => put(sys, 'T811F', { ...key, SRFLAG: 'R', FPOS: i + 1, ELEMENT1: x, VALUE: (g.percent ? g.percent[i] : 100).toFixed(2) }));
    }
    group(db, '0102', 'RP_COST', 'All costs', { nodes: ['RP_MATERIAL', 'RP_PERSONNEL', 'RP_DEPRECIATION', 'RP_OVERHEAD', 'RP_SECONDARY'] }); group(db, '0102', 'RP_MATERIAL', 'Material', { values: [['0000400000', '0000419999']] }); group(db, '0102', 'RP_PERSONNEL', 'Personnel', { values: [['0000420000', '0000449999']] });
    group(db, '0102', 'RP_DEPRECIATION', 'Depreciation', { values: [['0000211000', '0000211999']] }); group(db, '0102', 'RP_OVERHEAD', 'Other overhead', { values: [['0000450000', '0000479999']] }); group(db, '0102', 'RP_SECONDARY', 'Allocations', { values: [['0000600000', '0000699999']] });
  });
}
const ACC_LOSS = '0000200000', HOME = { Pune: ['27', '411'], Nashik: ['27', '422'], Rajkot: ['24', '360'], Coimbatore: ['33', '641'], Kanpur: ['09', '208'], Kochi: ['32', '682'], Hyderabad: ['36', '500'] };

// Every cost centre of every area gets its place. Called when all areas have written their master data.
export function hierarchy(db, r) {
  const known = new Map(HIERARCHY.map(([n, up, text]) => [n, { up, text, values: new Set() }]));
  for (const k of db.select('CSKS', { KOKRS: '1000' }, { order: 'KOSTL, DATBI' })) { const g = k.KHINR || 'RPSTD'; if (!known.has(g)) known.set(g, { up: 'RPSTD', text: g, values: new Set() }); known.get(g).values.add(k.KOSTL); }
  for (const [n, g] of known) group(db, '0101', n, g.text, { nodes: [...known].filter(([, x]) => x.up === n).map(([m]) => m), values: [...g.values] });
  // Heads of the cost centres. Where there is a payroll it is a manager of that cost centre, else somebody who has a user.
  const bosses = Map.groupBy(db.query(`SELECT o."KOSTL" k, p."VORNA"||' '||p."NACHN" n FROM "PA0001" o JOIN "PA0002" p ON p."MANDT"=o."MANDT" AND p."PERNR"=o."PERNR" AND p."ENDDA"='99991231' WHERE o."ENDDA"='99991231' AND o."PERSK" IN ('D1','M1') AND o."BUKRS" IN ('1000','2000') ORDER BY o."PERNR"`), x => x.k), staff = r.shuffle([...new Set([...bosses.values()].flat().map(x => x.n))]), names = staff.length ? staff : db.query(`SELECT DISTINCT p."NAME_TEXT" n FROM "USR21" u JOIN "ADRP" p ON p."CLIENT"=u."MANDT" AND p."PERSNUMBER"=u."PERSNUMBER" WHERE p."NAME_TEXT" LIKE '% %' ORDER BY 1`).map(x => x.n); let i = 0;
  if (names.length) for (const k of db.select('CSKS', { KOKRS: '1000' }, { order: 'KOSTL, DATBI' })) db.update('CSKS', { KOKRS: '1000', KOSTL: k.KOSTL, DATBI: k.DATBI }, { VERAK: (bosses.get(k.KOSTL)?.[0].n || names[i++ % names.length]).slice(0, 20).trim() });
  // The other controlling areas have their own small offices: people with a role of that country head the cost centres.
  const abroad = db.query(`SELECT DISTINCT p."NAME_TEXT" n FROM "AGR_USERS" a JOIN "USR21" u ON u."MANDT"=a."MANDT" AND u."BNAME"=a."UNAME" JOIN "ADRP" p ON p."CLIENT"=u."MANDT" AND p."PERSNUMBER"=u."PERSNUMBER" WHERE a."AGR_NAME" LIKE 'Z\\_DE\\_%' ESCAPE '\\' ORDER BY 1`).map(x => x.n);
  if (abroad.length) db.select('CSKS', { VERAK: 'Department head' }, { order: 'KOKRS, KOSTL, DATBI' }).forEach((k, n) => db.update('CSKS', { KOKRS: k.KOKRS, KOSTL: k.KOSTL, DATBI: k.DATBI }, { VERAK: abroad[n % abroad.length].slice(0, 20).trim() }));
  // Without an operating concern nothing carries revenue inside controlling. Then revenue accounts are no cost elements and are followed in profit centre accounting only.
  if (!db.one('TKA01', { KOKRS: '1000' }).ERKRS) for (const k of db.select('CSKB', { KOKRS: '1000', KATYP: ['11', '12'] })) { db.delete('CSKB', { KOKRS: '1000', KSTAR: k.KSTAR }); db.delete('CSKA', { KTOPL: 'RPCA', KSTAR: k.KSTAR }); db.delete('CSKU', { KTOPL: 'RPCA', KSTAR: k.KSTAR }); }
  group(db, '0106', 'PCSTD', 'Profit centre hierarchy', { values: [...new Set(db.select('CEPC', { KOKRS: '1000' }, { order: 'PRCTR' }).map(p => p.PRCTR))] });
}

// Suppliers of overhead and assets. They stay out of sys.master.vendors, so nobody orders steel from the auditor.
export function master(sys, c) {
  const { db } = sys, r = sys.rng.fork('controlling/vendors'), L = () => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[r.int(0, 25)], A36 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ', vendors = {}; let day = '20240112';
  const banks = db.select('BNKA', { BANKS: 'IN' }, { order: 'BANKL' }).filter(b => !db.count('T012', { BANKL: b.BANKL }));
  luw(sys, () => {
    const next = (o, w = {}) => { const k = { OBJECT: o, NRRANGENR: '01', ...w }, x = db.one('NRIV', k), n = Number(x.NRLEVEL) < Number(x.FROMNUMBER) ? Number(x.FROMNUMBER) : Number(x.NRLEVEL) + 1; db.update('NRIV', k, { NRLEVEL: pad(n, 20) }); return pad(n, 10); };
    for (const w of VENDORS) {
      const v = w.ort === 'Pune' ? { ...w, ort: c.town, regio: REGION[c.town], gst: HOME[c.town][0], pin: HOME[c.town][1] + w.pin.slice(3) } : w; // the Pune firms move to the town of the company
      const lifnr = next('KREDITOR'), adr = next('ADRNR'), by = creator(c, r, day, 'master'), body = `${v.gst}${L()}${L()}${L()}${/Ltd/.test(v.name) ? 'C' : 'F'}${v.name[0]}${pad(r.int(1, 9999), 4)}${L()}1Z`, stcd3 = body + A36[(A36.indexOf(gstCheck(body)) + r.int(1, 35)) % 36], kurz = v.name.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
      const street = `${r.pick(['Office', 'Unit', 'Plot'])} ${r.int(1, 90)}, ${r.pick(['Ganesh Chambers', 'Trade Centre', 'Business Park', 'Station Road', 'Industrial Estate'])}`, tel = `0${r.int(20, 80)} 1${pad(r.int(0, 999999), 6)}`, up = (s, n) => s.toUpperCase().slice(0, n).trim();
      db.insert('LFA1', { LIFNR: lifnr, ANRED: 'Company', KTOKK: v.group, LAND1: 'IN', NAME1: v.name, ORT01: v.ort, PSTLZ: v.pin, REGIO: v.regio, STRAS: street, TELF1: tel, SORTL: kurz, MCOD1: up(v.name, 25), MCOD3: up(v.ort, 25), SPRAS: 'E', ADRNR: adr, ERDAT: day, ERNAM: by, STCD3: stcd3, STKZU: 'X' });
      db.insert('ADRC', { ADDRNUMBER: adr, DATE_FROM: '00010101', DATE_TO: '99991231', TITLE: '0003', NAME1: v.name, CITY1: v.ort, POST_CODE1: v.pin, STREET: street, COUNTRY: 'IN', REGION: v.regio, LANGU: 'E', SORT1: kurz, TEL_NUMBER: tel, ADDR_GROUP: 'BP', MC_NAME1: up(v.name, 25), MC_CITY1: up(v.ort, 25), MC_STREET: up(street, 25), DEFLT_COMM: 'LET', TIME_ZONE: 'INDIA', LANGU_CREA: 'E' });
      for (const b of v.bukrs) { db.insert('LFB1', { LIFNR: lifnr, BUKRS: b, ERDAT: day, ERNAM: by, AKONT: ACC.vendor, ZTERM: v.zterm, ZWELS: 'T', ZUAWA: '012', REPRF: 'X', QLAND: v.wt ? 'IN' : '' }); if (v.wt) db.insert('LFBW', { LIFNR: lifnr, BUKRS: b, WITHT: v.wt, WT_SUBJCT: 'X', QSREC: 'CO', WT_WITHCD: v.wt === 'C1' ? 'C2' : v.wt }); }
      if (banks.length) db.insert('LFBK', { LIFNR: lifnr, BANKS: 'IN', BANKL: r.pick(banks).BANKL, BANKN: String(r.int(10, 98)) + pad(r.int(0, 999999999), 9), KOINH: v.name, BKONT: '11' });
      const nr = next('AENDBELEG'); db.insert('CDHDR', { OBJECTCLAS: 'KRED', OBJECTID: lifnr, CHANGENR: nr, USERNAME: by, UDATE: day, UTIME: `1${r.int(0, 7)}${r.int(10, 59)}${r.int(10, 59)}`, TCODE: 'FK01', CHANGE_IND: 'I', LANGU: 'E' }); db.insert('CDPOS', { OBJECTCLAS: 'KRED', OBJECTID: lifnr, CHANGENR: nr, TABNAME: 'LFA1', TABKEY: db.mandt + lifnr, FNAME: 'KEY', CHNGIND: 'I' });
      vendors[v.key] = { ...v, lifnr, tax: { 1000: v.regio === REGION[c.town] ? 'G1' : 'I1', 2000: v.regio === REGION.Mumbai ? 'G1' : 'I1' } }; day = addDays(day, r.int(3, 24));
    }
  });
  Object.assign(sys.controlling.copa, gaps(sys, sys.rng.fork('controlling/copa/gaps'))); (sys.master ??= {}).controlling = { ...sys.controlling, vendors, centres: CENTRES }; germany.master(sys);
}
