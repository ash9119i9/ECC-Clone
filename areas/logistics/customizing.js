// Settings of logistics: delivery costs, contracts and releases, batches, warehouse management, quality, stock counts.
import { pad } from '../../core/util.js';
import { glAccount, put, range, t030 } from '../kit.js';
import { movementTypes } from './movements.js';
const E = { SPRAS: 'E' }, ON = '20140401', WHO = 'BATCHUSER';
export const WH = '101', WH_PLANT = '1010', WH_LGORT = '0003'; // the maintenance stores of the factory are run with bins
export const YEARS = ['2023', '2024', '2025', '2026', '2027'];

export function customizing(sys) {
  const { db } = sys; movementTypes(sys);

  // --- Delivery costs. FR1 freight (there already), FR2 insurance, FR3 customs duty: each on a clearing account of its own.
  glAccount(sys, { saknr: 192150, text: 'Insurance clearing', type: 'B', open: true, auto: true }); glAccount(sys, { saknr: 192200, text: 'Customs duty clearing', type: 'B', open: true, auto: true });
  for (const nr of ['0000192100', '0000192150', '0000192200']) db.update('SKB1', { SAKNR: nr }, { XSALH: 'X' }); // imports are billed in rupees, so only the local amount has to match
  t030(sys, 'FR2', { bwmod: '', s: 192150 }); t030(sys, 'FR3', { bwmod: '', s: 192200 }); put(sys, 'T687', { KAPPL: 'M', KVSL1: 'FR3' });
  for (const [k, text, knt, koaid] of [['ZINS', 'Transit insurance %', 'C', 'B'], ['JCDB', 'IN: Basic customs', 'D', 'B'], ['ZSWS', 'Social welfare surch', 'D', 'B'], ['GRWR', 'Statistical value', '', 'B']]) {
    put(sys, 'T685', { KVEWE: 'A', KAPPL: 'M', KSCHL: k }); put(sys, 'T685T', { ...E, KVEWE: 'A', KAPPL: 'M', KSCHL: k, VTEXT: text }); put(sys, 'T685A', { KAPPL: 'M', KSCHL: k, KRECH: 'A', KNTYP: knt, KOAID: koaid, KPOSI: 'X', KMANU: '' });
  }
  for (const [k, t] of [['FRA1', 'F'], ['FRB1', 'F'], ['FRC1', 'F'], ['SKTO', 'E']]) db.update('T685A', { KAPPL: 'M', KSCHL: k }, { KNTYP: t });
  // Duty is due on price, freight and insurance together, the surcharge on the duty. Cash discount and the value for the customs statistics are shown only.
  const step = (s, z, k, from, to, key, stat = '') => put(sys, 'T683S', { KVEWE: 'A', KAPPL: 'M', KALSM: 'RM0000', STUNR: s, ZAEHK: z, KSCHL: k, STUNB: from, STUN2: to, KVSL2: key, KSTAT: stat });
  step(32, 1, 'ZINS', 20, 0, 'FR2'); step(33, 1, 'JCDB', 20, 32, 'FR3'); step(34, 1, 'ZSWS', 33, 33, 'FR3'); step(50, 1, 'GRWR', 20, 32, '', 'X'); db.update('T683S', { KVEWE: 'A', KAPPL: 'M', KALSM: 'RM0000', KSCHL: 'SKTO' }, { KSTAT: 'X' });

  // --- Contracts: used beyond their end or quantity the system only warns
  for (const [id, n] of [['06', '041'], ['06', '042'], ['06', '078'], ['ME', '876']]) put(sys, 'T160M', { MSGVS: '00', ARBGB: id, MSGNR: n, MSGTP: 'W' });
  put(sys, 'T163G', { BSTAE: '0001', BLFDN: 1, EBTYP: 'AB', KZDIS: 'X' }, { BSTAE: '0001', BLFDN: 2, EBTYP: 'LA', KZDIS: 'X' });
  // Requisitions for orders and assets above a value are released by the head of the department: group 02, class for CEBAN
  const next = (t, f) => pad(Number(db.select(t, {}, { order: `"${f}" DESC`, limit: 1, fields: [f] })[0]?.[f] || 0) + 1, 10), clint = next('KLAH', 'CLINT'), value = next('CABN', 'ATINN'), knttp = pad(Number(value) + 1, 10);
  put(sys, 'KLAH', { CLINT: clint, KLART: '032', CLASS: 'RP_PR_RELEASE', STATU: '1', ANAME: WHO, ADATU: ON, VONDT: ON, BISDT: '99991231' });
  put(sys, 'CABN', { ATINN: value, ATNAM: 'RP_PR_VALUE', ATFOR: 'CURR', ANZST: 15, ANZDZ: 2, ATKON: 'S', ATINT: 'X', ATTAB: 'CEBAN', ATFEL: 'GSWRT', ATMST: '1', ANAME: WHO, ADATU: ON }, { ATINN: knttp, ATNAM: 'RP_PR_KNTTP', ATFOR: 'CHAR', ANZST: 1, ATTAB: 'CEBAN', ATFEL: 'KNTTP', ATMST: '1', ANAME: WHO, ADATU: ON });
  put(sys, 'T16FG', { FRGGR: '02', FRGOT: '1', FRGKL: 'RP_PR_RELEASE' }); put(sys, 'T16FH', { ...E, FRGGR: '02', FRGGT: 'Requisitions' }); put(sys, 'T16FC', { FRGGR: '02', FRGCO: 'DH' }); put(sys, 'T16FD', { ...E, FRGGR: '02', FRGCO: 'DH', FRGCT: 'Department head' });
  put(sys, 'T16FS', { FRGGR: '02', FRGSX: 'R1', FRGC1: 'DH' }); put(sys, 'T16FT', { ...E, FRGGR: '02', FRGSX: 'R1', FRGXT: 'Department head' }); put(sys, 'T16FV', { FRGGR: '02', FRGSX: 'R1', FRGCO: 'DH', FRGA1: 'X' }); put(sys, 'T16FK', { FRGGR: '02', FRGSX: 'R1', FRGKX: 'X' }, { FRGGR: '02', FRGSX: 'R1', FRGA1: 'X', FRGKX: '2' });
  put(sys, 'T161S', { FRGKZ: 'X' }, { FRGKZ: '1', FRANG: 'X' }, { FRGKZ: '2', FRANG: 'X', FRBST: 'X', KZFAE: '4' });
  put(sys, 'KSSK', { OBJEK: '02R1', MAFID: 'O', KLART: '032', CLINT: clint, ZAEHL: 10, STATU: '1', STDCL: 'X' }); const ausp = { OBJEK: '02R1', MAFID: 'O', KLART: '032' };
  put(sys, 'AUSP', { ...ausp, ATINN: value, ATZHL: 1, ATFLV: 50000, ATCOD: '8' }, { ...ausp, ATINN: knttp, ATZHL: 1, ATWRT: 'A', ATCOD: '1' }, { ...ausp, ATINN: knttp, ATZHL: 2, ATWRT: 'F', ATCOD: '1' });

  // --- Batches, inspection lots, stock counts
  range(sys, 'BATCH_CLT', '01', '0000000001', '9999999999', { level: 0 }); range(sys, 'QLOSE', '01', '010000000001', '019999999999');
  range(sys, 'MATBELEG', '01', '0100000000', '0199999999', { years: YEARS });
  range(sys, 'PRCHG', '01', '0000000001', '0999999999');
  for (const w of ['1010', '1020', '2010']) put(sys, 'T159L', { WERKS: w, BSTAR: '1', XAMEI: 'X', VGART: 'WV' });
  // At the depot spares may be issued before their receipt is booked, for the materials that allow it.
  db.update('T001K', { BWKEY: '1020' }, { XBKNG: 'X' }); db.update('T001L', { WERKS: '1020', LGORT: '0003' }, { XBLGO: 'X' });

  // --- Quality of purchased goods: inspection type 01, usage decisions in catalogue 3
  put(sys, 'TQ30', { ART: '01', PPLVERW: '5', VEMENGE: '01', STSMA: '' });
  const code = (kat, grp, c, text) => { put(sys, 'QPGR', { KATALOGART: kat, CODEGRUPPE: grp, ERSTELLER: WHO, E_DATUM: ON, STATUS: '2' }); put(sys, 'QPCD', { KATALOGART: kat, CODEGRUPPE: grp, CODE: c, ERSTELLER: WHO, E_DATUM: ON }); put(sys, 'QPCT', { KATALOGART: kat, CODEGRUPPE: grp, CODE: c, SPRACHE: 'E', KURZTEXT: text }); };
  for (const [c, text, rate, points] of [['A', 'Accepted', 'A', 100], ['A2', 'Accepted with concession', 'A', 60], ['R', 'Rejected, blocked', 'R', 1], ['R2', 'Rejected, back to supplier', 'R', 1]]) { code('3', '01', c, text); for (const w of ['1010', '1020']) put(sys, 'QPAC', { WERKS: w, KATALOGART: '3', AUSWAHLMGE: '01', CODEGRUPPE: '01', CODE: c, VERSIONAM: '000001', GUELTIGAB: ON, VERSIONCD: '000001', BEWERTUNG: rate, QKENNZAHL: points, ERSTELLER: WHO, E_DATUM: ON }); }
  for (const [c, text] of [['01', 'OK'], ['02', 'Rust or scratches'], ['03', 'Wrong marking']]) code('1', 'SURFACE', c, text);
  CHARACTERISTICS.forEach(([k, text, unit], i) => put(sys, 'QPMK', { ZAEHLER: '1010', MKMNR: k, VERSION: '000001', WERKS: '1010', GUELTIGAB: ON, SORTFELD: text.toUpperCase(), KONSISTENT: 'X', AUTOR: WHO, DATES: ON, MERKGEW: '02', STELLEN: 2, MASSEINHSW: unit }));

  // --- Warehouse 101
  put(sys, 'T300', { LGNUM: WH }); put(sys, 'T320', { WERKS: WH_PLANT, LGORT: WH_LGORT, LGNUM: WH }); for (const o of ['LVS_TBNUM', 'LVS_TANUM', 'LVS_LQNUM']) range(sys, o, '01', '0000000001', '9999999999', { sub: WH });
  for (const [t, neg] of [['001', ''], ['002', ''], ['901', 'X'], ['902', 'X'], ['910', 'X'], ['911', 'X'], ['916', 'X'], ['921', 'X'], ['998', 'X'], ['999', 'X']]) { put(sys, 'T301', { LGNUM: WH, LGTYP: t }); put(sys, 'T331', { LGNUM: WH, LGTYP: t, NEGAT: neg, STEIN: t === '001' ? 'L' : t === '002' ? 'F' : '', STAUS: neg ? '' : 'F', MISCH: t === '002' ? 'X' : '', KZINV: neg ? '' : 'ST', QUEIN: neg ? '' : 'X', QUAUS: neg ? '' : 'X' }); }
  // kind E into the warehouse, A out of it. type and bin outside the racks where the goods wait
  for (const [n, kind, type, bin] of [[101, 'E', '902', ''], [102, 'A', '902', ''], [201, 'A', '911', ''], [202, 'E', '911', ''], [601, 'A', '916', ''], [602, 'E', '916', ''], [261, 'A', '910', ''], [262, 'E', '910', ''], [309, 'U', '921', 'TRANSFER'], [310, 'A', '921', 'TRANSFER'], [561, 'E', '998', 'AUFNAHME'], [711, 'A', '999', 'DIFF'], [712, 'E', '999', 'DIFF'], [999, 'U', '', '']])
    put(sys, 'T333', { LGNUM: WH, BWLVS: n, TRART: kind, VLTYP: kind === 'E' ? type : '', VLPLA: kind === 'E' ? bin : '', NLTYP: kind === 'A' ? type : '', NLPLA: kind === 'A' ? bin : '', BETYP: n < 200 && n > 100 ? 'B' : [201, 202].includes(n) ? 'K' : '', TBMAN: 'X' });
  for (let a = 1; a <= 5; a++) for (let s = 1; s <= 14; s++) for (let l = 1; l <= 4; l++) put(sys, 'LAGP', { LGNUM: WH, LGTYP: '001', LGPLA: `${pad(a, 2)}-${pad(s, 2)}-${pad(l, 2)}`, LGBER: '001', MAXQU: 1, KZLER: 'X', REIHF: `${pad(a, 2)}${pad(s, 2)}${pad(l, 2)}`, UNAME: WHO });
  for (let s = 1; s <= 60; s++) put(sys, 'LAGP', { LGNUM: WH, LGTYP: '002', LGPLA: 'S-' + pad(s, 3), LGBER: '001', MAXQU: 9, KZLER: 'X', REIHF: pad(s, 6), UNAME: WHO });
  for (const [t, p] of [['921', 'TRANSFER'], ['998', 'AUFNAHME'], ['999', 'DIFF']]) put(sys, 'LAGP', { LGNUM: WH, LGTYP: t, LGPLA: p, LGBER: '001', KZDYN: '', UNAME: WHO });
  range(sys, 'LVS_IVNUM', '01', '0000000001', '9999999999', { sub: WH }); const W = { LGNUM: WH }, N = { ...E, ...W };
  put(sys, 'T300T', { ...N, LNUMT: 'Maintenance stores 1010' }); for (const [t, text] of [['001', 'Racks'], ['002', 'Fixed shelves'], ['901', 'GR area for production'], ['902', 'GR area external rcpts'], ['910', 'GI area general'], ['911', 'GI area for cost center'], ['916', 'Shipping area deliveries'], ['921', 'Posting change area'], ['998', 'Init. entry of inventory'], ['999', 'Differences']]) { put(sys, 'T301T', { ...N, LGTYP: t, LTYPT: text }); put(sys, 'T302', { ...W, LGTYP: t, LGBER: '001' }); }
  // Bin types and storage type search: fast movers on their shelf, the rest in the racks
  for (const t of ['R1', 'S1']) put(sys, 'T303', { ...W, LPTYP: t }); db.update('LAGP', { ...W, LGTYP: '001' }, { LPTYP: 'R1' }); db.update('LAGP', { ...W, LGTYP: '002' }, { LPTYP: 'S1' }); put(sys, 'T304', { ...W, LGBKZ: '001' });
  for (const k of ['001', '002']) { put(sys, 'T305', { ...W, LGTKZ: k }); for (const z of ['A', 'E']) put(sys, 'T334T', { ...W, KZEAR: z, LGTKZ: k, LGTY0: k, ...(k === '002' && { LGTY1: '001' }) }); }

  // --- Reasons for a movement. How the depot gets spares from the factory. Special stocks, status codes of inspection lots.
  for (const [b, ...g] of [['102', 1], ['122', 1, 2, 3], ['551', 1, 2], ['553', 1, 2], ['555', 1, 2]]) for (const x of g) put(sys, 'T157D', { BWART: b, GRUND: x });
  put(sys, 'T460A', { WERKS: '1020', SOBSL: '40', BESKZ: 'F', SOBES: '7', WRK02: '1010' }); put(sys, 'T460T', { ...E, WERKS: '1020', SOBSL: '40', LTEXT: 'Stock transfer (proc.from plant 1010)' });
  for (const [k, text] of [['E', 'Orders on hand'], ['K', 'Consignment (vendor)'], ['O', 'Parts prov. vendor'], ['Q', 'Project stock'], ['V', 'Ret. pkg w. customer'], ['W', 'Consignment (cust.)']]) { put(sys, 'T148', { SOBKZ: k }); put(sys, 'T148T', { ...E, SOBKZ: k, SOTXT: text }); }
  put(sys, 'T163F', { ...E, EBTYP: 'AB', EBTXT: 'Order Acknowledgment', EBUEB: 'Confirmed qty' }, { ...E, EBTYP: 'LA', EBTXT: 'Inbound Delivery', EBUEB: 'Delivered qty' });
  for (const [s, short, text] of [['I0002', 'REL', 'Released'], ['I0218', 'UD', 'Usage decision has been made']]) { put(sys, 'TJ02', { ISTAT: s }); put(sys, 'TJ02T', { ...E, ISTAT: s, TXT04: short, TXT30: text }); }
}
// Characteristics of the inspection plans: name, text, unit, lower limit, upper limit
export const CHARACTERISTICS = [['HARDNESS', 'Hardness', '', 50, 80], ['DIAMETER', 'Diameter deviation', 'MM', -0.2, 0.2], ['TENSILE', 'Tensile strength', '', 480, 720], ['SHOREA', 'Shore A', '', 60, 75]];
