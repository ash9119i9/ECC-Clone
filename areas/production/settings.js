// Settings of production planning, product costing and quality inspection, for plant 1010 in company code 1000.
import { pad } from '../../core/util.js';
import { glAccount, t030, range, put, lines, acc } from '../kit.js';

import { settings as serials } from './serials.js';

export const PLANT = '1010', BUKRS = '1000', KOKRS = '1000';
// Accounts and cost elements of this area. The secondary ones (43 activity, 41 overhead) exist only in controlling.
export const KSTAR = Object.fromEntries(Object.entries({ semiStock: 790000, semiUse: 405000, output: 895000, prdOrder: 281500, wip: 793000, wipChange: 893000, revaluation: 231500, rawUse: 400000, packUse: 404000, SETUP: 617000, LABOUR: 619000, MACH: 620000, materialOverhead: 655100, productionOverhead: 655200, wipElement: 672000 }).map(([k, v]) => [k, acc(v)]));
export const COST_CENTRE = { machine: '0000101100', assembly: '0000101200', paint: '0000101300', quality: '0000101500', stores: '0000101600' };
export const COSTED = { klvar: 'PPC1', kalka: '01', bwvar: '001', tvers: '01', kalsm: 'PP-PC1' };
export const CONTROLLERS = { product: '001', raw: '002', pack: '003', assembly: '004', machined: '005' };

// SAP's status numbers. The numbers of PRT, PDLV, SETC, MANC, GMPS and MACM are from memory, not checked.
export const STATUS = { CRTD: 'I0001', REL: 'I0002', PRT: 'I0007', CNF: 'I0009', PCNF: 'I0010', PDLV: 'I0011', DLV: 'I0012', PRC: 'I0016', SETC: 'I0028', TECO: 'I0045', CLSD: 'I0046', VCAL: 'I0074', DLFL: 'I0076', GMPS: 'I0321', MACM: 'I0340' };
const STATUS_TEXT = `CRTD|Created
REL|Released
PRT|Printed
CNF|Confirmed
PCNF|Partially confirmed
PDLV|Partially delivered
DLV|Delivered
PRC|Pre-costed
SETC|Settlement rule created
TECO|Technically completed
CLSD|Closed
VCAL|Variances calculated
DLFL|Deletion Flag
GMPS|Goods movement posted
MACM|Material committed`;

// Activity price per hour by cost centre and fiscal year. The estimate of a year uses the price of that year.
export const RATES = { [COST_CENTRE.machine]: { SETUP: 265, MACH: 215, LABOUR: 290 }, [COST_CENTRE.assembly]: { SETUP: 285, MACH: 60, LABOUR: 285 }, [COST_CENTRE.paint]: { SETUP: 320, MACH: 180, LABOUR: 320 } };
export const YEARS = ['2023', '2024', '2025', '2026'];
export const rateOf = (kostl, lstar, year) => Math.round(RATES[kostl][lstar] * (1 + 0.055 * (+year - 2024)) / 5) * 5;
export const ACTIVITIES = ['SETUP', 'MACH', 'LABOUR'];
// Reasons of a variance (TRUG): 00 for scrap, 01 for rework
export const REASONS = [['0010', 'Material defect'], ['0020', 'Machine or tool fault'], ['0030', 'Operator error'], ['0040', 'Wrong drawing or program'], ['0050', 'Set-up pieces'], ['0110', 'Rework: dimension off'], ['0120', 'Rework: surface'], ['0130', 'Rework: failed test']];

export function settings(sys, c) {
  serials(sys);
  const { db } = sys, add = (t, ...rows) => put(sys, t, ...rows), E = { SPRAS: 'E' }, by = 'BATCHUSER', on = '20140401';
  // Accounts
  glAccount(sys, { saknr: 790000, text: 'Semi-finished products', type: 'B', auto: true });
  glAccount(sys, { saknr: 793000, text: 'Work in process', type: 'B' });
  glAccount(sys, { saknr: 405000, text: 'Semi-finished products consumed', cost: '01' });
  glAccount(sys, { saknr: 895000, text: 'Production output', cost: '01' });
  glAccount(sys, { saknr: 893000, text: 'Change in work in process' });
  glAccount(sys, { saknr: 281500, text: 'Price differences production orders' });
  for (const [k, text, cat] of [['SETUP', 'Set-up time', '43'], ['MACH', 'Machine time', '43'], ['LABOUR', 'Labour time', '43'], ['materialOverhead', 'Material overhead', '41'], ['productionOverhead', 'Production overhead', '41']]) glAccount(sys, { saknr: +KSTAR[k], text, cost: cat });
  // Semi-finished stock takes the same accounts as finished stock, except for the stock itself and what is consumed.
  for (const r of db.select('T030', { KTOPL: 'RPCA', BKLAS: '7920' })) if (!db.count('T030', { KTOPL: 'RPCA', KTOSL: r.KTOSL, BWMOD: r.BWMOD, KOMOK: r.KOMOK, BKLAS: '7900' })) db.insert('T030', { ...r, BKLAS: '7900' });
  t030(sys, 'BSX', { bklas: '7900', s: 790000 }); for (const k of ['VBR', 'VBO', 'VAX']) t030(sys, 'GBB', { komok: k, bklas: '7900', s: 405000 });
  t030(sys, 'PRD', { komok: 'PRF', s: 281500 });

  // Why pieces are lost or have to be done again. Waste that is worth something, such as turnings, is a material of its own.
  for (const [g, t] of REASONS) { put(sys, 'TRUG', { WERKS: PLANT, GRUND: g }); put(sys, 'TRUGT', { SPRAS: 'E', WERKS: PLANT, GRUND: g, GRDTX: t }); }
  if (!db.count('T134', { MTART: 'ABF' })) { db.insert('T134', { ...db.one('T134', { MTART: 'ROH' }), MTART: 'ABF', BSEXT: '1' }); db.insert('T134T', { SPRAS: 'E', MTART: 'ABF', MTBEZ: 'Waste' }); }
  put(sys, 'T023', { MATKL: '07002', BKLAS: '7900' }); put(sys, 'T023T', { SPRAS: 'E', MATKL: '07002', WGBEZ: 'Semi-finished' });
  glAccount(sys, { saknr: +KSTAR.wipElement, text: 'WIP results analysis', cost: '31' });

  // Configurable products. Object names of the number ranges from memory.
  const fert = db.one('T134', { MTART: 'FERT' }), fertText = db.select('T134T', { MTART: 'FERT' }); if (!db.count('T134', { MTART: 'KMAT' })) { db.insert('T134', { ...fert, MTART: 'KMAT', KZKFG: 'X' }); for (const t of fertText) db.insert('T134T', { ...t, MTART: 'KMAT', MTBEZ: 'Configurable material' }); }
  put(sys, 'T023', { MATKL: '07003', BKLAS: '7920' }); put(sys, 'T023T', { SPRAS: 'E', MATKL: '07003', WGBEZ: 'Configured' });
  range(sys, 'CU_INOB', '01', '000000000000000001', '000000000999999999'); range(sys, 'IB_SYMBOL', '01', '000000000001', '000999999999'); range(sys, 'KALKNR', '02', '000200000000', '000299999999');
  for (const [k, v, t] of [['KE', 'KEV', 'Sales order stock, no consumption'], ['KEK', '046', 'Make-to-order configurable material'], ['VSF', '101', 'Planning with final assembly'], ['KSL', '030', 'Sale from stock']]) { add('T459A', { BEDAE: k, BEDAR: v }); add('T459W', { SPRAS: 'E', BEDAE: k, BDTXT: t.slice(0, 30) }); }
  add('T459K', { BEDAR: '046', ATPPR: 'X', BEDSD: 'X', KNTTP: 'M', KZBWS: 'M', KONFI: '+', KALKU: 'A', AUART: '', PLNKZ: '', KALVAR: 'PPC4', KALSM_K: COSTED.kalsm }, { BEDAR: 'KEV', ATPPR: 'X', BEDSD: 'X', KNTTP: 'E', KZBWS: 'A', KALKU: 'A' }, { BEDAR: '030', ATPPR: 'X', BEDSD: 'X' }, { BEDAR: '101', ZUVKZ: '1', PLNKZ: '1' });
  for (const [b, sh, text] of [['281', 'H', 'GI for network'], ['282', 'S', 'RE for network']]) { put(sys, 'T156', { BWART: b, SHKZG: sh, KZGRU: '', BUSTR: b }); put(sys, 'T156T', { SPRAS: 'E', BWART: b, SOBKZ: '', KZBEW: '', BTEXT: text }); }
  put(sys, 'T156', { BWART: '531', SHKZG: 'S', XSTBW: '', KZGRU: '.', BUSTR: '531', RSTYP: 'F' }, { BWART: '532', SHKZG: 'H', XSTBW: 'X', KZGRU: '.', BUSTR: '532', RSTYP: '' }); put(sys, 'T156T', { SPRAS: 'E', BWART: '531', KZBEW: '', BTEXT: 'Receipt by-product' }, { SPRAS: 'E', BWART: '532', KZBEW: '', BTEXT: 'RE receipt by-prod.' }); // the same rows as in logistics/movements.js, for builds without that area

  // Order types. The number range group 01 of object AUFTRAG belongs to production.
  for (const [b, sh, text] of [['350', 'S', 'TR blocked to QI'], ['553', 'H', 'GI scrapping QI']]) { put(sys, 'T156', { BWART: b, SHKZG: sh, KZGRU: b === '553' ? '+' : '.', BUSTR: b }); put(sys, 'T156T', { SPRAS: 'E', BWART: b, SOBKZ: '', KZBEW: '', BTEXT: text }); }
  range(sys, 'AUFTRAG', '01', '000001000000', '000003999999');
  for (const [a, t, plnty] of [['PP01', 'Standard production order', 'N'], ['PP02', 'Rework order', ''], ['PP03', 'Prototype and sample order', 'N']]) {
    add('T003O', { AUART: a, AUTYP: '10', NUMKR: '01', APROF: '10', PPROF: '', RELKZ: '', CHGKZ: 'X', SCOPE: 'PR' }); add('T003P', { ...E, AUART: a, TXT: t });
    add('T399X', { WERKS: PLANT, AUART: a, PLNTY: plnty, AUTYP: '10', KLVARP: COSTED.klvar, KLVARI: 'PPC2', AWSLS: '000001', ABGSL: 'FERT', DPROBO: '', VORNR_DEL: '0010', CHGKZ_HEAD: 'X', FLG_ERF_H: 'X' });
  }
  for (const [o, nr, a, b, len] of [['PLAF', '01', 1, 999999999], ['RESB', '01', 1, 999999999], ['AUFPL', '01', 1000000000, 1999999999], ['RUECK', '01', 1, 999999999], ['MDTB', '01', 1, 999999999], ['CO_BELNR', '01', 100000000, 199999999], ['PRCHG', '01', 1, 999999999], ['KBED', '01', 1, 999999999], ['PBIM', '01', 1, 999999999]]) range(sys, o, nr, pad(a, 10), pad(b, 10));
  range(sys, 'QLOSE', '03', '030000000000', '039999999999'); range(sys, 'QLOSE', '04', '040000000000', '049999999999'); range(sys, 'QMEL_NR', '02', '000200000000', '000299999999');

  // People and rules of planning
  for (const [d, n, tel] of [['001', 'Finished products', '4201'], ['002', 'Raw material', '4202'], ['003', 'Packaging', '4203'], ['004', 'Assemblies', '4204'], ['005', 'Machined parts', '4205']]) add('T024D', { WERKS: PLANT, DISPO: d, DSNAM: n, DSTEL: tel, EKGRP: d === '003' ? '003' : '001', PRCTR: 'PC1000' });
  for (const [f, t] of [['001', 'Assembly line'], ['002', 'Machine shop'], ['003', 'Blanks and cutting']]) add('T024F', { WERKS: PLANT, FEVOR: f, TXT: t });
  for (const [k, f, m, t] of [['PD', 'D', '', 'MRP'], ['VB', 'B', 'X', 'Manual reorder point planning'], ['VV', 'S', '', 'Forecast-based planning'], ['ND', 'N', '', 'No planning']]) { add('T438A', { DISMM: k, DISVF: f, KZMEB: m, PROKZ: k === 'VV' ? '+' : '' }); add('T438T', { ...E, DISMM: k, DIBEZ: t }); }
  for (const [k, v, x, n] of [['EX', 'S', 'E'], ['FX', 'S', 'F'], ['HB', 'S', 'H'], ['TB', 'P', 'T', 1], ['WB', 'P', 'W', 1], ['W2', 'P', 'W', 2], ['MB', 'P', 'M', 1], ['M2', 'P', 'M', 2]]) add('T439A', { DISLS: k, LOSVF: v, LOSKZ: x, PERAZ: n || 0 });
  for (const w of c.plants) add('T436A', { WERKS: w.werks, FHORI: '000', ERHOR: '010', SICHZ: '001', VORGZ: '001', FREIZ: '005' });
  add('T399D', { WERKS: PLANT, PLAHZ: '100', NKPAF: '01', NKRES: '01', NKDIS: '01', MXBST: '099', KWOCH: 'X', AUART: 'NB' });
  add('T460A', { WERKS: PLANT, SOBSL: '50', BESKZ: 'E', SOBES: '', DUMPS: 'X' }, { WERKS: PLANT, SOBSL: '30', BESKZ: 'F', SOBES: '3' }, { WERKS: PLANT, SOBSL: '10', BESKZ: 'F', SOBES: '2' });
  for (const [k, t, x] of [['01', 'Blocked for purchasing', { DEINK: 'B', DDISP: 'A', DBEST: 'A' }], ['02', 'Obsolete, use up stock', { DEINK: 'B', DSTLP: 'A', DDISP: 'B' }]]) { add('T141', { MMSTA: k, ...x }); add('T141T', { ...E, MMSTA: k, MTSTB: t }); }

  add('T450', { TCODE: 'MD01', MDAKT: 'A' }, { TCODE: 'MDBT', MDAKT: 'A' });
  for (const [k, t] of [['F07', 7], ['F10', 10], ['F14', 14], ['F21', 21], ['F28', 28]]) add('T438R', { WERKS: PLANT, RWPRO: k, RWPER: 'M', RWANZ: 3, RWART: '1', RWNTG: 30, RW1TG: t, RW3TG: t });
  for (const [k, short, long] of [['WB', 'Stock', 'Stock'], ['PP', 'IndReq', 'Indep.reqm'], ['VC', 'CusOrd', 'Cust.order'], ['AR', 'OrdRes', 'Order res.'], ['PA', 'PldOrd', 'Pld order'], ['FE', 'PrdOrd', 'Prod.order'], ['BA', 'PurRqs', 'Purch.req.'], ['BE', 'POitem', 'PO item'], ['SB', 'DepReq', 'Dep.reqm']]) add('T457T', { ...E, DELKZ: k, DELB0: short, DELB1: long });

  // Control keys and BOM settings. Application P of the task lists is production.
  for (const [k, t, x] of [['PP01', 'In-house production', { KAPA: 'X' }], ['PP02', 'External processing', { LIEF: '+' }], ['PP03', 'In-house production, milestone', { KAPA: 'X', RUEK: '1' }], ['PP04', 'No confirmation', { KAPA: 'X', RUEK: '3', RUDR: '' }]]) { add('T430', { PLNAW: 'P', STEUS: k, TERM: 'X', KALKZ: 'X', RUEK: '2', RUDR: 'X', LODR: 'X', VRGD: 'X', ...x }); add('T430T', { ...E, PLNAW: 'P', STEUS: k, TXT: t }); }
  for (const [k, x] of [['L', { MATIN: '+', KZBSF: 'X' }], ['N', { MATIN: '.' }], ['R', { MATIN: '+', KZBSF: 'X', RTPOS: 'X' }], ['T', { MATIN: '-', TXPOS: 'X' }], ['D', { MATIN: '-', DKPOS: 'X' }], ['K', { MATIN: '-', KLPOS: 'X' }]]) add('T418', { POSTP: k, MNGVZ: k === 'L' || k === 'N' ? '.' : '+', ...x });
  for (const [k, x] of [['1', { PMPFE: '+', PMPKA: '.', PMPKO: '-' }], ['2', { PMPKO: '+', PMPFE: '.' }], ['3', { PMPFE: '.', PMPKO: '.', PMPKA: '.' }], ['4', { PMPIN: '+', PMPER: '.' }], ['5', { PMPRV: '+' }], ['6', { PMPKA: '+' }]]) add('T416', { STLAN: k, ...x });
  for (const [k, x] of [['1', {}], ['2', { FREIF: 'X' }], ['3', { PKLP: 'X' }], ['4', { FREIF: 'X', PKLP: 'X' }]]) add('T412', { PLNST: k, FLG_CHK: 'X', ...x });
  for (const v of ['1', '3', '5', '009']) add('TC23', { PLANV: v }); add('TC24', { WERKS: PLANT, VERAN: '001', KTEXT: 'Factory foremen' });
  for (const [k, t] of [['SAP001', 'SAP_01'], ['SAP002', 'SAP_02 * operation quantity / base quantity'], ['SAP005', 'SAP_01'], ['SAP006', 'SAP_02 * operation quantity / base quantity'], ['SAP007', 'SAP_03 * operation quantity / base quantity']]) add('TC25', { IDENT: k, FTEXT: t, GENER: 'X', VKALK: 'X', VKAPA: 'X', VTERM: 'X' });
  add('TC26', { KAPAR: '001' }, { KAPAR: '002', PER: 'X' }); add('TCO01', { AUTYP: '10', PLNAW: 'P', FLG_SEQ: 'X', FLG_QSS: 'X' }); add('TCO43', { WERKS: PLANT, CO_PRODPRF: '000001', FLG_PR_REL: 'X', AUART: 'PP01', AUTYP: '10' });
  for (const a of ['PP01', 'PP02', 'PP03']) add('TCO41', { WERKS: PLANT, AUART: a, STEUS: 'PP01', PLNME: 'EA', VERWE: '1', UMREN: 1, UMREZ: 1, BMSCH: 1, IVORNR: '0010' });
  for (const [s, t] of [['10', 'Withdrawal from alternative plant'], ['30', 'Subcontracting'], ['50', 'Phantom assembly']]) add('T460T', { ...E, WERKS: PLANT, SOBSL: s, LTEXT: t });

  // Costing: variants, valuation, costing sheet with two overheads
  add('TCK03', { KLVAR: 'PPC1', KALKA: '01', BWVAR: '001', TERID: 'PC01', FEHLST: 3, KPROF: '' }, { KLVAR: 'PPC2', KALKA: '10', BWVAR: '007', TERID: 'PC05', FEHLST: 3 }, { KLVAR: 'PPC4', KALKA: '20', BWVAR: '009', TERID: 'PC01', FEHLST: 3 }); // PPC4: sales order costing, from memory
  add('TCK01', { KALKA: '01', BZOBJ: '0', UPDTM: '1', DTKEY: '1', ANWER: '+', TERID: 'PC01', BVKEY: 'X' }, { KALKA: '10', BZOBJ: '5', UPDTO: '1', ANWER: '+', TERID: 'PC05' }, { KALKA: '20', BZOBJ: '0', UPDTO: '1', ANWER: '+', TERID: 'PC01' }); for (const [k, t] of [['0', 'Material'], ['5', 'Production order']]) add('TCK23', { ...E, BZOBJ: k, TXKLA: t });
  add('TCK05', { BWVAR: '001', BWSM1: '3', BWSM2: '2', BWSE1: '1', KALSM: COSTED.kalsm, VERSN: '000' }, { BWVAR: '007', BWSM1: '7', BWSE1: '7', KALSM: COSTED.kalsm, VERSN: '000' }, { BWVAR: '009', BWSM1: '7', BWSE1: '7', KALSM: COSTED.kalsm, VERSN: '000' });
  add('T683', { KVEWE: 'A', KAPPL: 'KA', KALSM: COSTED.kalsm });
  for (const [k, t] of [['B000', 'Material'], ['B100', 'Activities'], ['C000', 'Material overhead'], ['C100', 'Production overhead']]) { add('T685', { KVEWE: 'A', KAPPL: 'KA', KSCHL: k }); add('T685T', { ...E, KVEWE: 'A', KAPPL: 'KA', KSCHL: k, VTEXT: t }); }
  for (const [n, k, a, b] of [[10, 'B000', 0, 0], [20, 'C000', 10, 10], [30, 'B100', 0, 0], [40, 'C100', 30, 30]]) add('T683S', { KVEWE: 'A', KAPPL: 'KA', KALSM: COSTED.kalsm, STUNR: n, ZAEHK: '01', KSCHL: k, STUNB: a, STUN2: b });
  const ctx = db.one('NRIV', { OBJECT: 'KONH', NRRANGENR: '01' }); let nr = Number(ctx.NRLEVEL);
  for (const [k, pct] of [['C000', OVERHEAD.material], ['C100', OVERHEAD.production]]) { const knumh = pad(++nr, 10); db.insert('KONH', { KNUMH: knumh, ERNAM: by, ERDAT: on, KVEWE: 'A', KAPPL: 'KA', KSCHL: k, VAKEY: KOKRS + '1', DATAB: on, DATBI: '99991231' }); db.insert('KONP', { KNUMH: knumh, KOPOS: 1, KAPPL: 'KA', KSCHL: k, KRECH: 'A', KBETR: pct * 10, KONWA: '%' }); }
  db.update('NRIV', { OBJECT: 'KONH', NRRANGENR: '01' }, { NRLEVEL: pad(nr, 20) });
  add('TKKAP', { KOKRS, VERSA: '000', RUNDZ: 0, FIBUP: 'X', BUABG: 'X', VALUTYP: '0' });

  // Activity types and their plan prices (KP26): one price for all periods of a year
  for (const [l, t, unit] of [['SETUP', 'Set-up', 'STD'], ['MACH', 'Machine hours', 'STD'], ['LABOUR', 'Labour hours', 'STD']]) { add('CSLA', { KOKRS, LSTAR: l, DATBI: '99991231', DATAB: on, LEINH: unit, LATYP: '1', LATYPI: '1', ERSDA: on, USNAM: by, KSTTY: '*', AUSFK: 1, VKSTA: KSTAR[l], TARKZ: '001', TARKZ_I: '001' }); add('CSLT', { ...E, KOKRS, LSTAR: l, DATBI: '99991231', KTEXT: t, LTEXT: t, MCTXT: t.toUpperCase() }); }
  for (const k in RATES) for (const l of ACTIVITIES) for (const y of YEARS) { const row = { LEDNR: '00', OBJNR: `KL${KOKRS}${k}${l}`, GJAHR: y, WRTTP: '01', VERSN: '000', TARKZ: '001', PERBL: '016', VRGNG: 'RKP2' }; for (let p = 1; p <= 12; p++) { row['TKG' + pad(p, 3)] = row['TOG' + pad(p, 3)] = rateOf(k, l, y); row['TKE' + pad(p, 3)] = row['TOE' + pad(p, 3)] = 1; } add('COST', row); }

  // Status texts
  for (const [code, t] of lines(STATUS_TEXT)) { add('TJ02', { ISTAT: STATUS[code] }); add('TJ02T', { ISTAT: STATUS[code], SPRAS: 'E', TXT04: code, TXT30: t }); }
  add('TJ02', { ISTAT: 'I0360' }); add('TJ02T', { ISTAT: 'I0360', SPRAS: 'E', TXT04: 'NOPR', TXT30: 'Notification in process' }); add('TJ02', { ISTAT: 'I0072' }); add('TJ02T', { ISTAT: 'I0072', SPRAS: 'E', TXT04: 'NOCO', TXT30: 'Notification completed' });

  // Quality: inspection types 03 (during production) and 04 (receipt from production), catalogs for decisions and defects
  for (const [a, t] of [['03', 'In-process inspection for production order'], ['04', 'Final inspection at goods receipt']]) { add('TQ30', { ART: a, QMART: 'F3' }); add('TQ30T', { SPRACHE: 'E', ART: a, KURZTEXT: t.slice(0, 40), LTXA1: t.slice(0, 40) }); add('TQ31', { HERKUNFT: a }); add('TQ32', { HERKUNFT: a, VARIANTE: '01', ART: a }); }
  for (const [s, t, x] of [['I0002', 'REL', 'Released'], ['I0218', 'UD', 'Usage decision has been made']]) { add('TJ02', { ISTAT: s }); add('TJ02T', { ISTAT: s, SPRAS: 'E', TXT04: t, TXT30: x }); }
  add('QPAM', { WERKS: PLANT, KATALOGART: '3', AUSWAHLMGE: 'UD', KSP01: 'E', KTX01: 'Usage decision', ERSTELLER: by, E_DATUM: on, VERWENDUNG: 'X', STATUS: '2' });
  add('TQ80', { QMART: 'F3', QMTYP: '02', HERKZ: 'Q3', FEKAT: '9', RBNR: '' });
  const codes = { 3: ['UD', [['A', 'Accept'], ['AK', 'Accept with restriction'], ['R', 'Reject']]], 9: ['MECH', [['M01', 'Dimension out of tolerance'], ['M02', 'Porosity in casting'], ['M03', 'Leak at test pressure'], ['M04', 'Paint damage'], ['M05', 'Vibration too high'], ['M06', 'Wrong part fitted']]] };
  for (const [kat, [grp, list]] of Object.entries(codes)) { add('QPGR', { KATALOGART: kat, CODEGRUPPE: grp, ERSTELLER: by, E_DATUM: on, STATUS: '2' }); for (const [k, t] of list) { add('QPCD', { KATALOGART: kat, CODEGRUPPE: grp, CODE: k, ERSTELLER: by, E_DATUM: on }); add('QPCT', { KATALOGART: kat, CODEGRUPPE: grp, CODE: k, SPRACHE: 'E', KURZTEXT: t }); } }
}
// Overhead rates in percent: on raw material and packaging, and on activity costs.
export const OVERHEAD = { material: 3, production: 36 };
// Production overhead pays for the cost centres that serve the shops: maintenance, quality laboratory, production planning, tool room. Shares of what they cost, in percent.
export const SUPPORT = [['0000101400', 41], ['0000101500', 26], ['0000101900', 19], ['0000101700', 14]];
// The cost centres that carry the overheads of a plant, and the one that pays for scrap found by the laboratory. Plants of the large company have their own (db.overheads, written by areas/group).
export const overheadsOf = (db, werks) => db.overheads?.get(werks) || { material: COST_CENTRE.stores, support: SUPPORT, quality: COST_CENTRE.quality };
