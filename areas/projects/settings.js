// Settings of the Project System and of investment management.
import { pad } from '../../core/util.js';
import { acc, glAccount, lines, put, range } from '../kit.js';
import { creator } from '../sales/late.js';

export const KOKRS = '1000', BUKRS = '1000', PLANT = '1010';
// Accounts of the project business. They are apart from those of the pump business, as the auditors asked for.
export const PS = Object.fromEntries(Object.entries({
  revenue: 805000, equipment: 406000, works: 418000, requests: 170010, wip: 793100, wipChange: 893100, reserve: 193100, reserveChange: 893110, loss: 193200, lossChange: 893120, hours: 618000, settle: 652000, results: 672100, capitalised: 811000,
}).map(([k, v]) => [k, acc(v)]));
export const ACTIVITY = 'ENGHRS', ORDER = 'ZPRJ', ITEM = 'TAO', RETENTION = '010';
export const CUSTOMER = 'ZCUST01', INVEST = 'ZINVEST', NETWORK = 'PS02', RESPONSIBLE = 101;
export const USER_STATUS = { ZPS_CUST: [['E0001', 'BID', 'Bid', 10], ['E0002', 'EXEC', 'In execution', 20], ['E0003', 'HOLD', 'Stopped by the customer', 30], ['E0004', 'HAND', 'Handed over', 40]], ZPS_INV: [['E0001', 'REQ', 'Requested', 10], ['E0002', 'APPR', 'Approved', 20], ['E0003', 'USE', 'In use', 30]] };

export function customizing(sys, c) {
  const { db } = sys, E = { SPRAS: 'E' }, r = sys.rng.fork('area/projects/settings'), it = (t, ...rows) => put(sys, t, ...rows), by = creator(c, r, '20150601', 'basis'), ON = '20150601';
  // ---- Accounts and cost elements
  for (const [k, t, o] of [['revenue', 'Revenue pumping stations', { cost: '11', fstag: 'G029', mwskz: '+' }], ['equipment', 'Equipment bought for projects', { cost: '01', mwskz: '-' }], ['works', 'Site works by subcontractors', { cost: '01', mwskz: '-' }],
    ['requests', 'Down payment requests to customers', { type: 'B', fstag: 'G067', mitkz: 'D' }], ['wip', 'Project work not yet invoiced', { type: 'B' }], ['reserve', 'Reserve for costs of projects', { type: 'B' }], ['loss', 'Provision for project losses', { type: 'B' }],
    ['wipChange', 'Change in project work', { fstag: 'G001' }], ['reserveChange', 'Change in reserve for costs', { fstag: 'G001' }], ['lossChange', 'Change in provision project losses', { fstag: 'G001' }],
    ['hours', 'Engineering hours', { cost: '43' }], ['settle', 'Settlement of projects', { cost: '21' }], ['results', 'Results analysis projects', { cost: '31' }]]) glAccount(sys, { saknr: PS[k], text: t, by, on: ON, ...o });
  for (const a of ['0000140000', '0000171000']) it('T074', { KTOPL: 'RPCA', KOART: 'D', UMSKZ: 'F', HKONT: a, SKONT: PS.requests }); it('T074T', { ...E, KOART: 'D', SHBKZ: 'F', KTEXT: 'Pmt req', LTEXT: 'Down payment request' });
  it('T053R', { BUKRS, RSTGR: RETENTION }); it('T053S', { ...E, BUKRS, RSTGR: RETENTION, TXT20: 'Retention money', TXT40: 'Retention money until end of warranty' });

  // ---- Project definition and WBS: types, profiles, people responsible come with the master data
  for (const [k, t] of [['01', 'Customer project'], ['02', 'Building'], ['03', 'Machines and equipment'], ['04', 'Development'], ['05', 'Service contract']]) { it('TCJ1', { PRART: k }); it('TCJ1T', { LANGU: 'E', PRART: k, PRATX: t }); }
  const common = { KALID: 'IN', VGPLF: '3', EWPLF: '3', PLNAW: 'N', TRMEQ: '', KOKRS, WAERS: 'INR', BUKRS, WERKS: PLANT, ZTEHT: 'TAG', CHGKZ: 'X', PLINT: '', IDENT: '', ABGSL: '', STRAT: '' };
  it('TCJ41', { PROFIDPROJ: CUSTOMER, ...common, STSPD: 'ZPS_CUST', STSPR: 'ZPS_CUST', BPROF: 'ZCUST', APROF: 'ZPS_CO', PRART: '01', VPROF: NETWORK, KZBWS: 'M', BESTA: 'X', ABGSL: 'ZREV', PRCTR: 'PC1000', VKORG: '1000', VTWEG: '20', SPART: '00', LEVELS: 4 }, { PROFIDPROJ: INVEST, ...common, STSPD: 'ZPS_INV', STSPR: 'ZPS_INV', BPROF: 'ZINV', IMPRF: 'ZAUC', APROF: 'ZPS_IM', PRART: '03', PRCTR: 'PC1000', LEVELS: 3 }, { PROFIDPROJ: '0000001', ...common, WERKS: '', BUKRS: '', BPROF: '', LEVELS: 0 });
  const spare = r.pick([['ZRANDD', 'Development projects'], ['ZSERVIC', 'Service projects'], ['ZEVENT', 'Trade fairs and events']]); it('TCJ41', { PROFIDPROJ: spare[0], ...common, BPROF: 'ZCUST', LEVELS: 2, PRART: '04' });
  for (const [k, t] of [[CUSTOMER, 'Pumping stations for customers'], [INVEST, 'Own investments'], ['0000001', 'Standard project profile'], spare]) it('TCJ4T', { ...E, PROFIDPROJ: k, PROFI_TXT: t });
  sys.truth?.push({ kind: 'SETTING_UNUSED', sub: 'settings', key: `TCJ41/${spare[0]}`, objects: ['TCJ41', spare[0]], fact: `The project profile ${spare[0]} was set up for this company but never used`, expected: 'do not migrate', note: 'TCJ41' });

  // ---- User status
  for (const [p, list] of Object.entries(USER_STATUS)) {
    it('TJ20', { STSMA: p, PFLSP: 'E' }); it('TJ20T', { ...E, STSMA: p, TXT: p === 'ZPS_CUST' ? 'Customer projects' : 'Investment projects' }); for (const o of ['PDN', 'PRN']) it('TJ21', { STSMA: p, OBTYP: o });
    list.forEach(([k, s, t, n], i) => { it('TJ30', { STSMA: p, ESTAT: k, INIST: i ? '' : 'X', STONR: n, NSONR: i ? n - 10 : n, HSONR: 40, LINEP: 1, STATP: 1 }); it('TJ30T', { ...E, STSMA: p, ESTAT: k, TXT04: s, TXT30: t }); });
  }
  for (const [k, s, t] of [['I0043', 'LKD', 'Locked'], ['I0118', 'AALK', 'Account assignment locked'], ['I0055', 'BUDL', 'Budget locked']]) { it('TJ02', { ISTAT: k }); if (!db.count('TJ02T', { ISTAT: k, SPRAS: 'E' })) it('TJ02T', { ISTAT: k, SPRAS: 'E', TXT04: s, TXT30: t }); }
  for (const o of ['PDN', 'PRN', 'NPN', 'NPH']) for (const [s, first] of [['I0001', 'X'], ['I0002', ''], ['I0045', ''], ['I0046', '']]) it('TJ04', { OBTYP: o, ISTAT: s, INIST: first });

  // ---- Settlement profiles: to profitability analysis, or to assets and cost centres
  const profile = { HPROZ: 'X', MAXBR: 20, PROZE: 'X', BLART: 'AA', RESAU: 24 }; it('TKB1A', { APROF: 'ZPS_CO', ...profile, ABBOB: '1', ABPRO: '1', KOVOR: 'BO', ERSCH: 'E1' }, { APROF: 'ZPS_IM', ...profile, ABANL: '1', ABKST: '1', ABPRO: '1', KOVOR: 'FX' });

  // ---- Networks: order type, profile, control keys
  it('T003O', { CLIENT: '800', AUART: NETWORK, AUTYP: '20', NUMKR: '04', APROF: 'ZPS_CO', RESZ1: '000', RESZ2: '000', CHGKZ: 'X', OBLIGO: '1', SCOPE: 'OC' }); it('T003P', { CLIENT: '800', ...E, AUART: NETWORK, TXT: 'Network, costs on activities' });
  it('T399X', { WERKS: PLANT, AUART: NETWORK, PLNTY: '0', AUTYP: '20', CHGKZ_HEAD: 'X', CHGKZ_OPR: 'X', VORNR_DEL: '0010', AOB_KEY: '1', OBJNR_VORG: 'X', KLVARP: 'PPC1', KLVARI: 'PPC2' });
  it('TCN41', { PLNAW: 'N', PROFIDNETZ: NETWORK, STEUS_WORK: 'PS01', STEUS_FRMD: 'PS02', STEUS_PRIM: 'PS03', STEUS_SERV: 'PS05', KSTAR_FRMD: PS.equipment, KSTAR_COST: PS.works, KSTAR_SERV: PS.works, DAUNE: 'TAG', ARBEH: 'STD', WAERS: 'INR', BUKRS, VORNR_DEL: '0010', AUART: NETWORK, WERKS: PLANT, DISPO: '001', AOB_KEY: '1', EKORG: '1000', EKGRP: '003', EKGRP_FRMD: '003', MATKL: '09003', LSTVAR: '', NETSTUFE: '01' });
  for (const [k, t, o] of [['PS01', 'Internal processing', { RUEK: '1', KALKZ: 'X', KAPA: 'X', TERM: 'X' }], ['PS02', 'External processing', { RUEK: '2', KALKZ: 'X', TERM: 'X', LIEF: '+' }], ['PS03', 'General costs', { RUEK: '3', KALKZ: 'X' }], ['PS05', 'Services', { RUEK: '2', KALKZ: 'X', TERM: 'X', SERVICE: 'X' }]]) { it('T430', { PLNAW: 'N', STEUS: k, ...o }); it('T430T', { ...E, PLNAW: 'N', STEUS: k, TXT: t }); }
  for (const [k, t] of [['PSCIVIL', 'Civil works of the pump house'], ['PSCOMM', 'Commissioning and trial run']]) { it('T435', { VLSCH: k }); it('T435T', { ...E, VLSCH: k, TXT: t }); }
  range(sys, 'AUFTRAG', '04', '000000900000', '000000999999', { level: 900000 + r.int(20, 90) }); range(sys, 'PROJ_NR', '01', '00000001', '99999999', { level: r.int(60, 240) }); range(sys, 'PRPS_NR', '01', '00000001', '99999999', { level: r.int(900, 2600) }); range(sys, 'MLST', '01', '000000000001', '999999999999', { level: r.int(200, 700) });
  range(sys, 'BPBK', '01', '0000000001', '9999999999', { level: r.int(300, 1500) }); range(sys, 'IMPR', '01', '00000001', '99999999', { level: r.int(20, 80) }); range(sys, 'IMAK', '01', '000000000001', '999999999999', { level: r.int(20, 80) });

  // ---- Budget: warning and refusal by profile. The limits differ from company to company.
  const warn = r.pick([85, 90, 95]), stop = r.pick([1, 50000, 100000]); // the percentage field ends at 99.99, so the refusal is an amount above the budget
  sys.master ??= {};
  for (const [p, w, s] of [['ZCUST', warn, 0], ['ZINV', r.pick([80, 90]), stop]]) { it('TBPFC', { PROFIL: p, APPLIK: 'P', VGROUP: '++++', ACTION: '1', SIGN: '+', PROZENT: w, AKTIV: 'X' }); it('TBPFC', { PROFIL: p, APPLIK: 'P', VGROUP: '++++', ACTION: '2', SIGN: '+', PROZENT: 99.99, AKTIV: 'X' }); if (s) it('TBPFC', { PROFIL: p, APPLIK: 'P', VGROUP: '++++', ACTION: '3', SIGN: '+', WKGXXX: s, AKTIV: 'X' }); }
  it('TAI08', { PRART: 'ZCAP', IPPOS: '0000000010', BPPOSIT: '1' }, { PRART: 'ZCAP', IPPOS: '0000000020', BPPOSIT: '2' });
  // Results analysis of this controlling area. Production has version 000 already.
  it('TKKAP', { KOKRS, VERSA: '000', FIBUP: 'X', BUABG: 'X', VALUTYP: '0' });
  it('TKB9A', { ERSCH: 'E1' }); it('TKB9B', { ...E, ERSCH: 'E1', STEXT: 'Projects to CO-PA' }); for (const z of ['010', '020', '030']) it('TKB9C', { ERSCH: 'E1', ERZUO: z });

  // ---- Activity type of the engineers
  it('CSLA', { KOKRS, LSTAR: ACTIVITY, DATBI: '99991231', DATAB: '20140401', LEINH: 'STD', LATYP: '1', LATYPI: '1', ERSDA: ON, USNAM: by, KSTTY: '*', AUSFK: 1, VKSTA: PS.hours, TARKZ: '001', TARKZ_I: '001' }); it('CSLT', { ...E, KOKRS, LSTAR: ACTIVITY, DATBI: '99991231', KTEXT: 'Engineering hours', LTEXT: 'Engineering hours for projects', MCTXT: 'ENGINEERING HOURS' });

  // ---- Sales side: order type with milestone billing, down payment request, account assignment group for projects
  if (!db.count('TVAK', { AUART: 'TA' })) return;
  it('TVAK', { AUART: ORDER, KOPGR: 'TA', LFARV: '', FKARV: '', FKARA: 'F2', NUMKI: '01', NUMKE: '02', INCPO: 10, UEVOR: 'UER1', TRVOG: '0', VBTYP: 'C', KLIMP: '', KALVG: 'A', KAPPL: 'V1', KSCHL: 'BA00', KALSM: 'V10000', FEHGR: '11', TXTGR: '01', PARGR: 'TA', DATVO: 'X', ERNAM: by }); it('TVAKT', { ...E, AUART: ORDER, BEZEI: 'Project order' });
  it('TVAP', { PSTYV: ITEM, FKREL: 'I', PRSFD: 'X', POSAR: '', LFREL: '', ETERL: '', FEHGR: '20', PARGR: 'N', TXTGR: '01', GWREL: 'X', FPART: '01', ERNAM: 'SAP' }); it('TVAPT', { ...E, PSTYV: ITEM, VTEXT: 'Milestone billing' }); it('T184', { AUART: ORDER, MTPOS: '0005', PSTYV: ITEM, ERNAM: by });
  it('TVKM', { KTGRM: '04' }); it('TVKMT', { ...E, KTGRM: '04', VTEXT: 'Projects' }); for (const g of ['01', '02', '03']) for (const [k, a] of [['ERL', PS.revenue], ['ERS', '0000888000'], ['ERF', '0000808000']]) it('C001', { KAPPL: 'V', KSCHL: 'KOFI', KTOPL: 'RPCA', VKORG: '1000', KTGRD: g, KTGRM: '04', KVSL1: k, SAKN1: a });
  const f2 = db.one('TVFK', { FKART: 'F2' }), { MANDT, ...bill } = f2; it('TVFK', { ...bill, FKART: 'FAZ', FKTYP: 'P', FKARTS: 'FAS', KSCHL: 'RD00', ERNAM: 'SAP' }, { ...bill, FKART: 'FAS', VBTYP: 'N', FKTYP: 'P', FKARTS: '', ERNAM: 'SAP' }); it('TVFKT', { ...E, FKART: 'FAZ', VTEXT: 'Down payment request' }, { ...E, FKART: 'FAS', VTEXT: 'Canc. down pymt req.' });
  for (const f of ['F2', 'FAZ']) it('TVCPF', { FKARN: f, AUARV: ORDER, GRBED: 1, GRURK: 1, GRUKO: 1, ORDNR_FI: 'B', XBLNR_FI: 'E' }, { FKARN: f, AUARV: ORDER, PSTYV: ITEM, GRBED: 2, GRURP: 1, KNPRS: 'D', PLMIN: '+', FKMGK: 'A', POSVO: 'X', PFKUR: 'C' });
}
// The price of an hour of an engineer, for each year and all periods
export const RATE = { 2023: 725, 2024: 780, 2025: 840, 2026: 910 };
export const periodFields = (prefix, v) => Object.fromEntries(Array.from({ length: 12 }, (_, i) => [prefix + pad(i + 1, 3), v]));
