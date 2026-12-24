// Self-check of purchasing, inventory and invoice verification against a small fixture. Run: node modules/mm.check.js
import assert from 'node:assert/strict';
import { Ecc } from '../core/system.js';
import { r2, r3, sum, pad } from '../core/util.js';
import purchasing from './mm-purchasing.js';
import inventory, { history, indexes, position } from './mm-inventory.js';
import invoice from './mm-invoice.js';

const start = performance.now(), sys = new Ecc(':memory:', { create: true, seed: 'mm-check' }), { db } = sys; sys.checkAuth = false; sys.register(purchasing, inventory, invoice); for (const i of indexes) db.index(...i);
const acc = n => pad(n, 10), M = n => pad(n, 18), V = n => pad(n, 10), ins = (t, ...rows) => rows.forEach(r => db.insert(t, r));
const GRIR = acc(191100), RAW = acc(300000), USE = acc(400000), SRV = acc(417000), PRD = acc(281000), DIF = acc(283000), KDM = acc(230000), KON = acc(191200), CC = acc(1100);

// ---------- Fixture ----------
ins('T001', { BUKRS: '1000', WAERS: 'INR', KTOPL: 'RPCA', LAND1: 'IN', PERIV: 'V3' }); ins('T001K', { BWKEY: '1010', BWMOD: '0001', BUKRS: '1000' }); ins('T001W', { WERKS: '1010', EKORG: '1000', BWKEY: '1010' }); ins('TKA02', { BUKRS: '1000', KOKRS: '1000' });
ins('T001B', { RRCTY: '0', BUKRS: '1000', MKOAR: '+', FRYE1: '2025', FRPE1: '001', TOYE1: '2025', TOPE1: '012' }); ins('MARV', { BUKRS: '1000', LFGJA: '2025', LFMON: '04', VMGJA: '2025', VMMON: '03', XRUEM: 'X' });
if (db.table('T005').byName.KALSM) ins('T005', { LAND1: 'IN', KALSM: 'TAXINN' });
for (const [b, n] of [['WE', '50'], ['WA', '49'], ['RE', '51'], ['KP', '48']]) ins('T003', { BLART: b, NUMKR: n });
for (const [a, x] of [[160000, { MITKZ: 'K' }], [191100, { XOPVW: 'X', XKRES: 'X', XSALH: 'X' }], [191200], [300000], [399999], [400000, { pl: 1 }], [417000, { pl: 1 }], [281000, { pl: 1 }], [283000, { pl: 1 }], [230000, { pl: 1 }], [890000, { pl: 1 }], [231000, { pl: 1 }], [154010], [154011], [154012]]) { const { pl, ...s } = x || {}; ins('SKA1', { KTOPL: 'RPCA', SAKNR: acc(a), GVTYP: pl ? 'X' : '', XBILK: pl ? '' : 'X' }); ins('SKB1', { BUKRS: '1000', SAKNR: acc(a), ...s }); }
const t030 = (k, m, b, a, mod = '0001') => ins('T030', { KTOPL: 'RPCA', KTOSL: k, BWMOD: mod, KOMOK: m, BKLAS: b, KONTS: a, KONTH: a });
t030('BSX', '', '3000', RAW); t030('WRX', '', '', GRIR); t030('PRD', '', '', PRD); t030('KON', '', '3000', KON); t030('DIF', '', '', DIF, ''); t030('KDM', '', '', KDM, ''); for (const [k, a] of [['VBR', 400000], ['BSA', 399999], ['VNG', 890000], ['INV', 231000]]) t030('GBB', k, '3000', acc(a));
for (const c of ['G1', 'I1', 'V0']) ins('T007A', { KALSM: 'TAXINN', MWSKZ: c, MWART: 'V' });
[['G1', 'JICG', 'JIC', 90, 154010], ['G1', 'JISG', 'JIS', 90, 154011], ['I1', 'JIIG', 'JII', 180, 154012]].forEach(([c, k, s, p, a], i) => { const nr = pad(i + 1, 10); ins('KONH', { KNUMH: nr, KVEWE: 'A', KOTABNR: '003', KAPPL: 'TX', KSCHL: k, VAKEY: 'TAXINNIN' + c, DATAB: '20170701', DATBI: '99991231' }); ins('KONP', { KNUMH: nr, KOPOS: 1, KAPPL: 'TX', KSCHL: k, KRECH: 'A', KBETR: p, KONWA: '%' }); ins('T030K', { KTOPL: 'RPCA', KTOSL: s, MWSKZ: c, KONTS: acc(a), KONTH: acc(a) }); });
[['JICG', 'JIC'], ['JISG', 'JIS'], ['JIIG', 'JII']].forEach(([k, s], i) => ins('T683S', { KVEWE: 'A', KAPPL: 'TX', KALSM: 'TAXINN', STUNR: 100 + i, ZAEHK: 0, KSCHL: k, KVSL1: s }));
for (const [o, n, f, y, s] of [['EINKBELEG', '45', 4500000000], ['BANF', '01', 10000000], ['AENDBELEG', '01', 1], ['LEISTUNG', '01', 1000000000], ['KONH', '01', 100], ['MATBELEG', '02', 4900000000, 2025], ['MATBELEG', '03', 5000000000, 2025], ['MATBELEG', '02', 4900000000, 2026], ['MATBELEG', '03', 5000000000, 2026], ['RE_BELEG', '01', 5105600000, 2025], ...['50', '49', '51', '48'].map(n => ['RF_BELEG', n, n * 1e8, 2025, '1000'])]) ins('NRIV', { OBJECT: o, SUBOBJECT: s || '', NRRANGENR: n, TOYEAR: y || 0, FROMNUMBER: pad(f, 10), TONUMBER: '9999999999' });
ins('T161', { BSTYP: 'F', BSART: 'NB', NUMKI: '45', PINCR: 10 }); for (const p of ['0', '1', '2', '3', '9']) ins('T163', { PSTYP: p, WEUNB: p === '1' || p === '2' ? 'X' : '' }); ins('T163K', { KNTTP: 'K', KZVBR: 'V', KOMOK: 'VBR' });
for (const b of ['101', '102', '122', '161', '201', '202', '261', '311', '411', '541', '551', '561', '701', '702', '262', '301', '302', '303', '304', '305', '306', '309', '310', '313', '315', '321', '322', '343', '344', '350', '351', '352', '453', '531', '532', '553', '555', '601', '602', '641', '642', '643', '645', '651', '652', '653', '654', '657', '412', '221', '222', '281']) ins('T156', { BWART: b });
ins('T052', { ZTERM: 'N030', ZDART: 'B', ZTAG1: 30 }); ins('CSKS', { KOKRS: '1000', KOSTL: CC, DATBI: '99991231', DATAB: '20200101', BUKRS: '1000', PRCTR: 'PC1000' });
ins('TCURR', { KURST: 'M', FCURR: 'USD', TCURR: 'INR', GDATU: String(99999999 - 20250701), UKURS: 80 }, { KURST: 'M', FCURR: 'USD', TCURR: 'INR', GDATU: String(99999999 - 20250715), UKURS: 84 });
ins('T169G', { BUKRS: '1000', TOLSL: 'PP', WERT2: 2000, XW2JA: 'X', PROZ2: 5, XP2JA: 'X' }, { BUKRS: '1000', TOLSL: 'DQ', WERT2: 5000, XW2JA: 'X' }, { BUKRS: '1000', TOLSL: 'BD', WERT1: 10, XW1JA: 'X', WERT2: 10, XW2JA: 'X' }); // no DW: SAP then blocks invoices without a receipt
// Release: above 500000 plant head (GT-LE), above 5000000 also finance director (GT)
ins('T16FG', { FRGGR: '01', FRGOT: '2', FRGKL: 'RP_PO_RELEASE' }); ins('T16FC', { FRGGR: '01', FRGCO: 'PH' }, { FRGGR: '01', FRGCO: 'FD' }); ins('T16FS', { FRGGR: '01', FRGSX: 'S1', FRGC1: 'PH' }, { FRGGR: '01', FRGSX: 'S2', FRGC1: 'PH', FRGC2: 'FD' });
ins('T16FV', { FRGGR: '01', FRGSX: 'S1', FRGCO: 'PH', FRGA1: 'X' }, { FRGGR: '01', FRGSX: 'S2', FRGCO: 'PH', FRGA1: 'X' }, { FRGGR: '01', FRGSX: 'S2', FRGCO: 'FD', FRGA1: '+', FRGA2: 'X' });
ins('T16FK', { FRGGR: '01', FRGSX: 'S1', FRGKX: 'B' }, { FRGGR: '01', FRGSX: 'S1', FRGA1: 'X', FRGKX: 'R' }, { FRGGR: '01', FRGSX: 'S2', FRGKX: 'B' }, { FRGGR: '01', FRGSX: 'S2', FRGA1: 'X', FRGKX: 'B' }, { FRGGR: '01', FRGSX: 'S2', FRGA1: 'X', FRGA2: 'X', FRGKX: 'R' }); ins('T16FB', { FRGKE: 'B', KZFAE: '4' }, { FRGKE: 'R', KZFRE: 'X', KZFAE: '6' });
ins('KLAH', { CLINT: 218, KLART: '032', CLASS: 'RP_PO_RELEASE' }); ins('CABN', { ATINN: 1042, ATNAM: 'RP_PO_VALUE', ATFOR: 'CURR', ATTAB: 'CEKKO', ATFEL: 'GNETW' });
for (const [s, c, f, t] of [['S1', '5', 500000, 5000000], ['S2', '8', 5000000, 0]]) { ins('KSSK', { OBJEK: '01' + s, MAFID: 'O', KLART: '032', CLINT: 218 }); ins('AUSP', { OBJEK: '01' + s, ATINN: 1042, ATZHL: 1, MAFID: 'O', KLART: '032', ATFLV: f, ATFLB: t, ATCOD: c }); }
const [VEN, IMP] = [V(100001), V(100002)]; for (const [l, w] of [[VEN, 'INR'], [IMP, 'USD']]) { ins('LFA1', { LIFNR: l, NAME1: 'Vendor', LAND1: 'IN', SPRAS: 'E' }); ins('LFB1', { LIFNR: l, BUKRS: '1000', AKONT: acc(160000), ZTERM: 'N030', REPRF: l === VEN ? 'X' : '' }); ins('LFM1', { LIFNR: l, EKORG: '1000', WAERS: w, ZTERM: 'N030', EKGRP: '001' }); }
let lastMat = 0; const newMat = (x = {}) => { const m = M(++lastMat); ins('MARA', { MATNR: m, MTART: 'ROH', MATKL: 'R1', MEINS: 'ST' }); ins('MAKT', { MATNR: m, SPRAS: 'E', MAKTX: 'Material ' + lastMat, MAKTG: 'MATERIAL ' + lastMat }); ins('MARC', { MATNR: m, WERKS: '1010', EKGRP: '001', PLIFZ: 10, PRCTR: 'PC2000' }); ins('MBEW', { MATNR: m, BWKEY: '1010', VPRSV: 'V', PEINH: 1, BKLAS: '3000', ...x }); return m; };
ins('T023', { MATKL: 'S1', BKLAS: '3000' }); ins('USR02', { BNAME: 'TEST', USTYP: 'A' }, { BNAME: 'WMS', USTYP: 'C' }); ins('T158G', { GMCODE: '01', TCODE: 'MB01' }); ins('T169V', { BUKRS: '1000', VSTKI: 'G1' });

// ---------- Tools ----------
const go = (t, p, date = '20250710') => { const r = sys.run(t, { user: 'TEST', date }, /^M[EM]/.test(t) ? p : { budat: date, ...p }); assert.ok(r.ok, `${t}: ${r.message}`); return r.result; };
const COUNT = ['EKKO', 'EKPO', 'EKBE', 'KONV', 'NAST', 'MKPF', 'MSEG', 'MARD', 'MKOL', 'RBKP', 'RSEG', 'RBKP_BLOCKED', 'BKPF', 'BSEG', 'BSET', 'BSIK', 'BSIS', 'RESB', 'GLT0', 'CDHDR', 'CDPOS', 'ESSR', 'ESLL', 'ESLH'];
const shot = () => COUNT.map(t => db.count(t)).join() + JSON.stringify([db.query('SELECT OBJECT,NRRANGENR,NRLEVEL FROM NRIV'), db.query('SELECT MATNR,LBKUM,SALK3,VERPR FROM MBEW'), db.query('SELECT EBELN,EBELP,ELIKZ,EREKZ FROM EKPO'), db.query('SELECT WEMNG FROM EKET')]);
const fails = (msg, t, p, date = '20250710') => { const before = shot(), r = sys.run(t, { user: 'TEST', date }, /^M[EM]/.test(t) ? p : { budat: date, ...p }); assert.equal(r.ok, false, `${t} should fail with ${msg}`); assert.ok(r.message.startsWith(msg), `expected ${msg}, got ${r.message}`); assert.equal(shot(), before, `${t} left something behind after ${msg}`); };
const order = (matnr, menge, netpr, x = {}, h = {}) => go('ME21N', { bukrs: '1000', ekorg: '1000', lifnr: VEN, ...h, items: [{ matnr, menge, netpr, werks: '1010', lgort: '0001', mwskz: 'G1', ...x }] }).ebeln;
const receive = (ebeln, menge, x = {}, date) => go('MIGO', { bwart: '101', xblnr: 'DC1', items: [{ ebeln, ebelp: '00010', menge }], ...x }, date);
const back = (bwart, ebeln, menge, d, date) => go('MIGO', { bwart, items: [bwart === '102' ? { smbln: d.mblnr, sjahr: d.mjahr, smblp: '0001', ...(menge && { menge }) } : { ebeln, ebelp: '00010', menge, lfbnr: d.mblnr, lfgja: d.mjahr }] }, date);
let ref = 0; const bill = (ebeln, menge, wrbtr, x = {}, h = {}, date) => go('MIRO', { lifnr: VEN, bldat: '20250710', xblnr: 'INV' + ++ref, ...h, items: [{ ebeln, ebelp: '00010', menge, wrbtr, ...x }] }, date);
const mbew = m => { const r = db.one('MBEW', { MATNR: m, BWKEY: '1010' }); return [r.LBKUM, r.SALK3, r.VERPR]; };
const grir = e => r2(sum(db.select('BSIS', { HKONT: GRIR, ZUONR: e + '00010' }), r => r.SHKZG === 'S' ? r.DMBTR : -r.DMBTR)) + 0;
const item = e => db.one('EKPO', { EBELN: e, EBELP: '00010' });
const fi = (typ, key) => db.select('BKPF', { AWTYP: typ, AWKEY: key }).flatMap(k => db.select('BSEG', { BUKRS: '1000', BELNR: k.BELNR, GJAHR: k.GJAHR }, { order: 'BUZEI' })).map(b => [b.BSCHL, b.KTOSL, b.HKONT, b.DMBTR]);
const inv = r => fi('RMRP', r.belnr + r.gjahr), mat = r => fi('MKPF', r.mblnr + r.mjahr), blocked = r => db.count('RBKP_BLOCKED', { BELNR: r.belnr });

// ---------- 1. Three-way match, partial receipt, moving average ----------
{
  const m = newMat(), e = order(m, 100, 10), d = receive(e, 40); assert.deepEqual(mbew(m), [40, 400, 10]);
  assert.deepEqual(mat(d), [['89', 'BSX', RAW, 400], ['96', 'WRX', GRIR, 400]]);
  const s = db.one('MSEG', { MBLNR: d.mblnr }), h = db.one('EKBE', { EBELN: e, VGABE: '1' }); assert.deepEqual([s.BWART, s.SHKZG, s.KZBEW, s.MENGE, s.DMBTR, s.LFBNR, s.BUKRS, s.BUZEI, s.VPRSV], ['101', 'S', 'B', 40, 400, d.mblnr, '1000', '001', 'V']); assert.deepEqual([s.PRCTR, s.TCODE2_MKPF, db.one('BSEG', { MATNR: m, KTOSL: 'BSX' }).PRCTR], ['PC2000', 'MIGO_GR', 'PC2000']); assert.deepEqual([h.BEWTP, h.BELNR, h.BUZEI, h.SHKZG, h.AREWR], ['E', d.mblnr, '0001', 'S', 400]);
  const r = bill(e, 40, 400); assert.deepEqual(r.blocked, []);
  assert.deepEqual(inv(r), [['31', '', acc(160000), 472], ['86', 'WRX', GRIR, 400], ['40', 'JIC', acc(154010), 36], ['40', 'JIS', acc(154011), 36]]);
  assert.equal(grir(e), 0); assert.equal(db.one('EKET', { EBELN: e }).WEMNG, 40); assert.deepEqual([item(e).ELIKZ, item(e).EREKZ], ['', '']);
  const k = db.one('RBKP', { BELNR: r.belnr }), g = db.one('RSEG', { BELNR: r.belnr }), q = db.one('EKBE', { EBELN: e, VGABE: '2' }); assert.deepEqual([k.RMWWR, k.WMWST1, k.ZTERM, k.ZLSPR, k.RBSTAT], [472, 72, 'N030', '', '5']); assert.deepEqual([g.BUZEI, g.MENGE, g.WRBTR, g.SHKZG], ['000001', 40, 400, 'S']); assert.deepEqual([q.BEWTP, q.BUZEI, q.SHKZG, q.AREWR, q.REEWR], ['Q', '0001', 'S', 400, 400]);
  assert.equal(db.one('BSET', { MWSKZ: 'G1', KSCHL: 'JICG' }).KBETR, 90);
  // Dearer second receipt: order price 13 for the rest. 40 x 10 + 60 x 13 = 1180, 11.80 each
  go('ME22N', { ebeln: e, items: [{ ebelp: '00010', netpr: 13 }] }); receive(e, 60); assert.deepEqual(mbew(m), [100, 1180, 11.8]); assert.equal(item(e).ELIKZ, 'X');
  // Issue 50, then an invoice 0.50 too dear per piece: 30 in total, stock covers 50 of 60, so 25 to stock and 5 to price differences
  const w = go('MIGO', { bwart: '201', items: [{ matnr: m, werks: '1010', lgort: '0001', menge: 50, kostl: CC }] }); assert.deepEqual(mat(w), [['99', 'BSX', RAW, 590], ['81', 'GBB', USE, 590]]); assert.equal(db.one('MSEG', { MBLNR: w.mblnr }).SAKTO, USE);
  const r2_ = bill(e, 60, 810); assert.deepEqual(inv(r2_).slice(1, 4), [['86', 'WRX', GRIR, 780], ['89', 'BSX', RAW, 25], ['83', 'PRD', PRD, 5]]); assert.deepEqual(r2_.blocked, []); assert.deepEqual(mbew(m), [50, 615, 12.3]); assert.equal(grir(e), 0); assert.equal(item(e).EREKZ, 'X');
  assert.equal(db.count('CDPOS', { OBJECTID: e, FNAME: 'NETPR' }), 1);
}
// ---------- 2. Release exactly at the limits ----------
{
  const m = newMat(), of = v => go('ME21N', { bukrs: '1000', lifnr: VEN, items: [{ matnr: m, menge: 1, netpr: v, werks: '1010', lgort: '0001', mwskz: 'V0' }] });
  assert.deepEqual([499999.99, 500000, 500000.01, 5000000, 5000000.01].map(v => { const r = of(v); return r.frgsx + r.frgke; }), ['', '', 'S1B', 'S1B', 'S2B']);
  const a = of(500000.01).ebeln; fails('ME390', 'MIGO', { bwart: '101', items: [{ ebeln: a, ebelp: '00010', menge: 1 }] }); fails('ME390', 'MIRO', { items: [{ ebeln: a, ebelp: '00010', menge: 1, wrbtr: 1 }] }); assert.equal(db.one('NAST', { OBJKY: a }).VSTAT, '0');
  const state = e => { const k = db.one('EKKO', { EBELN: e }); return [k.PROCSTAT, k.RLWRT]; }, log = e => db.count('CDPOS', { OBJECTID: e, FNAME: 'PROCSTAT' }); assert.deepEqual([state(of(10).ebeln), state(a)], [['02', 0], ['03', 0]]);
  assert.equal(go('ME29N', { ebeln: a, frgco: 'PH' }).released, true); assert.equal(db.one('NAST', { OBJKY: a }).VSTAT, '1'); fails('ME106', 'ME29N', { ebeln: a, frgco: 'PH' });
  assert.equal(go('ME22N', { ebeln: a, items: [{ ebelp: '00010', netpr: 500000.02 }] }).frgke, 'B'); go('ME29N', { ebeln: a, frgco: 'PH' }); assert.equal(go('ME22N', { ebeln: a, items: [{ ebelp: '00010', netpr: 500000 }] }).frgke, ''); assert.deepEqual([state(a), log(a)], [['02', 500000.02], 4]); receive(a, 1); // 03 > 05 > 03 > 05 > 02
  const b = of(5000000.01).ebeln; fails('SE154', 'ME29N', { ebeln: b, frgco: 'FD' }); assert.equal(go('ME29N', { ebeln: b, frgco: 'PH' }).released, false); assert.deepEqual([state(b), log(b)], [['03', 5000000.01], 0]); assert.deepEqual(go('ME29N', { ebeln: b, frgco: 'FD' }), { ebeln: b, frgke: 'R', frgzu: 'XX', released: true }); assert.deepEqual([state(b)[0], log(b)], ['05', 1]);
  // The limit is a table entry, not code
  db.update('AUSP', { OBJEK: '01S1' }, { ATFLV: 1000 }); assert.equal(of(1000.01).frgsx, 'S1'); assert.equal(of(1000).frgsx, ''); db.update('AUSP', { OBJEK: '01S1' }, { ATFLV: 500000 });
}
// ---------- 3. Price blocks follow T169G ----------
{
  const m = newMat(), e = order(m, 1000, 100, { mwskz: 'V0' }); receive(e, 1000);
  assert.deepEqual(bill(e, 100, 10500).blocked, []); // exactly 5 percent
  const a = bill(e, 100, 10501); assert.deepEqual(a.blocked, ['SPGRP']); assert.equal(blocked(a), 1); const v = db.one('BSIK', { BELNR: a.accounting }); assert.equal(v.ZLSPR, 'R'); assert.equal(db.one('RBKP', { BELNR: a.belnr }).ZLSPR, ''); assert.equal(db.one('RBKP_BLOCKED', { BELNR: a.belnr }).MRM_ZLSPR, 'A');
  assert.deepEqual(bill(e, 200, 22000 / 11 * 10 + 2000.01).blocked, ['SPGRP']); // 2000.01 is above the absolute limit
  db.update('T169G', { TOLSL: 'PP' }, { PROZ2: 6 }); assert.deepEqual(bill(e, 100, 10501).blocked, []); assert.equal(go('MRBR', { belnr: a.belnr, gjahr: a.gjahr, auto: true }).released, true); db.update('T169G', { TOLSL: 'PP' }, { PROZ2: 5 });
  assert.equal(db.one('BSIK', { BELNR: a.accounting }).ZLSPR, ''); assert.equal(db.one('BSEG', { BELNR: a.accounting, KOART: 'K' }).ZLSPR, ''); assert.equal(db.one('RBKP', { BELNR: a.belnr }).ZLSPR, ''); assert.equal(blocked(a), 0); assert.equal(db.count('CDPOS', { OBJECTCLAS: 'BELEG', FNAME: 'ZLSPR' }), 1); assert.equal(db.count('CDPOS', { TABNAME: 'RBKP' }), 0);
  fails('M8382', 'MRBR', { belnr: a.belnr, gjahr: a.gjahr });
  const q = bill(e, 550, 55000); assert.deepEqual(q.blocked, []); // 50 too many = 5000, exactly the limit
  const o = bill(e, 1, 100); assert.deepEqual(o.blocked, ['SPGRM']); assert.equal(go('MRBR', { belnr: o.belnr, gjahr: o.gjahr, auto: true }).released, false); assert.equal(go('MRBR', { belnr: o.belnr, gjahr: o.gjahr }).released, true);
  // A block typed in stays in RBKP-ZLSPR, survives the automatic release and goes with a manual one
  const h = go('MIRO', { lifnr: VEN, xblnr: 'HOLD', zlspr: 'A', items: [{ ebeln: order(newMat(), 1, 10, { mwskz: 'V0', wepos: false }), ebelp: '00010', menge: 1, wrbtr: 10 }] }), z = () => [db.one('RBKP', { BELNR: h.belnr }).ZLSPR, db.one('BSIK', { BELNR: h.accounting }).ZLSPR, db.count('RBKP_BLOCKED', { BELNR: h.belnr, MRM_ZLSPR: 'M' })]; assert.deepEqual([h.blocked, z()], [[], ['A', 'A', 1]]);
  assert.equal(go('MRBR', { ...h, auto: true }).released, false); assert.equal(go('MRBR', { belnr: h.belnr, gjahr: h.gjahr }).released, true); assert.deepEqual(z(), ['A', '', 0]);
}
// ---------- 4. Invoice before receipt, then automatic release ----------
{
  const m = newMat(), e = order(m, 10, 50, { mwskz: 'V0' }), r = bill(e, 10, 510); assert.deepEqual(r.blocked, ['SPGRM']); assert.equal(grir(e), 510); assert.equal(go('MRBR', { belnr: r.belnr, gjahr: r.gjahr, auto: true }).released, false);
  receive(e, 10); assert.deepEqual(mbew(m), [10, 510, 51]); assert.equal(grir(e), 0); // valued at the invoice price
  assert.deepEqual(go('MRBR', { bukrs: '1000', auto: true }).released.map(x => x.belnr), [r.belnr]); assert.equal(db.one('BSIK', { BELNR: r.accounting }).ZLSPR, '');
}
// ---------- 5. Over-delivery, returns, cancellation ----------
{
  const m = newMat(), e = order(m, 100, 10, { uebto: 5, untto: 2, mwskz: 'V0' }); fails('M7022', 'MIGO', { bwart: '101', items: [{ ebeln: e, ebelp: '00010', menge: 105.001 }] });
  const d = receive(e, 98); assert.equal(item(e).ELIKZ, 'X'); receive(e, 7); fails('M7022', 'MIGO', { bwart: '101', items: [{ ebeln: e, ebelp: '00010', menge: 0.001 }] });
  back('122', e, 20, d); assert.deepEqual(mbew(m), [85, 850, 10]); assert.equal(item(e).ELIKZ, ''); assert.equal(db.one('EKET', { EBELN: e }).WEMNG, 85); const l = db.one('EKBE', { EBELN: e, BWART: '122' }); assert.deepEqual([l.SHKZG, l.LFBNR, l.AREWR], ['H', d.mblnr, 200]);
  fails('M7022', 'MIGO', { bwart: '122', items: [{ ebeln: e, ebelp: '00010', menge: 79, lfbnr: d.mblnr }] }); const r = bill(e, 85, 850); assert.equal(grir(e), 0);
  const c = go('MIRO', { lifnr: VEN, credit: true, xblnr: 'CN1', items: [{ ebeln: e, ebelp: '00010', menge: 5, wrbtr: 50 }] }); assert.deepEqual(inv(c), [['21', '', acc(160000), 50], ['96', 'WRX', GRIR, 50]]); back('122', e, 5, d); assert.equal(grir(e), 0); assert.deepEqual(mbew(m), [80, 800, 10]);
  // Cancellation at a changed average: the receipt value goes out, SMBLN names the document
  const n = newMat(), f = order(n, 20, 10, { mwskz: 'V0' }), x = receive(f, 10); go('MIGO', { bwart: '561', items: [{ matnr: n, werks: '1010', lgort: '0001', menge: 10, exbwr: 200 }] }); assert.deepEqual(mbew(n), [20, 300, 15]);
  const y = back('102', f, 0, x); assert.deepEqual(mbew(n), [10, 200, 20]); assert.equal(db.one('MSEG', { MBLNR: y.mblnr }).SMBLN, x.mblnr); assert.equal(grir(f), 0);
  fails('M7022', 'MIGO', { bwart: '102', items: [{ smbln: x.mblnr, sjahr: x.mjahr, smblp: '0001' }] });
  fails('M7021', 'MIGO', { bwart: '201', items: [{ matnr: n, werks: '1010', lgort: '0001', menge: 10.001, kostl: CC }] }); // no negative stock
  // Goods used up before the return: only the rest of the stock value can leave the stock account, the difference is PRD
  const g = order(n, 10, 30, { mwskz: 'V0' }), z = receive(g, 10); go('MIGO', { bwart: '201', items: [{ matnr: n, werks: '1010', lgort: '0001', menge: 10, kostl: CC }] }); assert.deepEqual(mbew(n), [10, 250, 25]); assert.deepEqual(mat(back('122', g, 10, z)), [['99', 'BSX', RAW, 250], ['93', 'PRD', PRD, 50], ['86', 'WRX', GRIR, 300]]); assert.deepEqual(mbew(n), [0, 0, 25]); assert.equal(grir(g), 0);
  // Reversed invoice: both vendor items stay open, GR/IR open again, then invoiced properly
  const s = go('MR8M', { belnr: r.belnr, gjahr: r.gjahr }); assert.equal(db.one('RBKP', { BELNR: r.belnr }).STBLG, s.belnr); assert.deepEqual([s.bukrs, s.original], ['1000', { belnr: r.accounting, gjahr: '2025' }]); assert.deepEqual([r.accounting, s.fi.belnr].map(b => db.one('BSIK', { BELNR: b, GJAHR: '2025' }).SHKZG), ['H', 'S']); assert.equal(db.one('RBKP', { BELNR: s.belnr }).IVTYP, '5'); assert.equal(db.count('BKPF', { BELNR: [r.accounting, s.fi.belnr], STBLG: '' }), 2); assert.equal(grir(e), -850); fails('F5361', 'MR8M', { belnr: r.belnr, gjahr: r.gjahr }); bill(e, 85, 850); assert.equal(grir(e), 0);
}
// ---------- 6. Invoice verification based on the goods receipt ----------
{
  const m = newMat(), e = order(m, 100, 10, { webre: true, mwskz: 'V0' }), a = receive(e, 30), b = receive(e, 20); fails('M8312', 'MIRO', { items: [{ ebeln: e, ebelp: '00010', menge: 30, wrbtr: 300 }] });
  fails('M8504', 'MIRO', { items: [{ ebeln: e, ebelp: '00010', menge: 31, wrbtr: 310, lfbnr: a.mblnr }] }); const r = bill(e, 30, 300, { lfbnr: a.mblnr, lfgja: a.mjahr, lfpos: '0001' }), g = db.one('RSEG', { BELNR: r.belnr }); assert.deepEqual([g.LFBNR, g.LFPOS, g.XBLNR], [a.mblnr, '0001', 'DC1']);
  assert.equal(grir(e), -200); fails('M7049', 'MIGO', { bwart: '102', items: [{ smbln: a.mblnr, sjahr: a.mjahr }] }); back('102', e, 0, b); assert.equal(grir(e), 0);
}
// ---------- 7. Services ----------
{
  const e = go('ME21N', { bukrs: '1000', lifnr: VEN, items: [{ txz01: 'Pump overhaul', matkl: 'S1', menge: 1, netpr: 10000, werks: '1010', pstyp: 'D', knttp: 'K', kostl: CC, hkont: SRV, mwskz: 'G1', webre: true }] }).ebeln, s = go('ML81N', { ebeln: e, ebelp: '00010', value: 4000, text: 'First stage' });
  assert.deepEqual(mat(s), [['81', 'KBS', SRV, 4000], ['96', 'WRX', GRIR, 4000]]); const h = db.one('ESSR', { LBLNI: s.lblni }), o = db.one('ESLL', { PACKNO: h.PACKNO }); assert.equal(h.NETWR, 4000); assert.equal(db.one('ESLL', { PACKNO: o.SUB_PACKNO }).NETWR, 4000); assert.equal(db.one('MSEG', { MBLNR: s.mblnr }).KOSTL, CC); assert.equal(db.one('EKBE', { EBELN: e, VGABE: '1' }).LFBNR, s.lblni);
  fails('SE363', 'ML81N', { ebeln: e, ebelp: '00010', value: 6000.01 }); fails('SE390', 'MIGO', { bwart: '101', items: [{ ebeln: e, ebelp: '00010', menge: 1 }] }); assert.deepEqual(bill(e, 1, 4000, { lfbnr: s.mblnr }).blocked, []); assert.equal(grir(e), 0);
  const t = go('ML81N', { ebeln: e, ebelp: '00010', value: 6000 }); assert.equal(item(e).ELIKZ, 'X'); bill(e, 1, 6000, { lfbnr: t.lblni }); assert.equal(grir(e), 0); assert.equal(db.count('RBCO', { KOSTL: CC, SAKNR: SRV }), 2);
}
// ---------- 8. Consignment and subcontracting ----------
{
  const m = newMat(), e = order(m, 100, undefined, { pstyp: 'K' }), d = receive(e, 60); assert.equal(mat(d).length, 0); assert.deepEqual(mbew(m), [0, 0, 0]); assert.equal(db.one('MKOL', { MATNR: m }).SLABS, 60); assert.equal(db.count('MARD', { MATNR: m }), 0); assert.equal(db.one('MSEG', { MBLNR: d.mblnr }).SOBKZ, 'K'); fails('ME714', 'MIRO', { items: [{ ebeln: e, ebelp: '00010', menge: 60, wrbtr: 1 }] });
  ins('EINA', { INFNR: '5300000001', MATNR: m, LIFNR: VEN, MEINS: 'ST' }); ins('EINE', { INFNR: '5300000001', EKORG: '1000', ESOKZ: '2', NETPR: 7, PEINH: 1, WAERS: 'INR' }); const k = go('MIGO', { bwart: '411K', items: [{ matnr: m, werks: '1010', lgort: '0001', menge: 10, lifnr: VEN }] });
  assert.equal(item(e).SOBKZ, 'K'); assert.deepEqual(mat(k), [['89', 'BSX', RAW, 70], ['95', 'KON', KON, 70]]); assert.equal(db.one('MKOL', { MATNR: m }).SLABS, 50); assert.deepEqual(mbew(m), [10, 70, 7]); fails('M7021', 'MIGO', { bwart: '411K', items: [{ matnr: m, werks: '1010', lgort: '0001', menge: 51, lifnr: VEN }] });
  // Withdrawal for consumption, one given back, then the settlement: 10 (own stock) + 20 - 5 pieces at 7
  const use = { matnr: m, werks: '1010', lgort: '0001', menge: 20, kostl: CC, sobkz: 'K', lifnr: VEN }, u = go('MIGO', { bwart: '201', items: [use] }), slabs = () => db.one('MKOL', { MATNR: m }).SLABS, owing = () => r2(sum(db.select('BSEG', { HKONT: KON }), b => b.SHKZG === 'H' ? b.DMBTR : -b.DMBTR)) + 0;
  assert.deepEqual(mat(u), [['81', 'GBB', USE, 140], ['95', 'KON', KON, 140]]); assert.deepEqual(mbew(m), [10, 70, 7]); assert.equal(slabs(), 30); const us = db.one('MSEG', { MBLNR: u.mblnr }); assert.deepEqual([us.SOBKZ, us.LIFNR, us.DMBTR, us.KOSTL], ['K', VEN, 140, CC]);
  fails('M7021', 'MIGO', { bwart: '201', items: [{ ...use, menge: 31 }] }); fails('M7071', 'MIGO', { bwart: '201', items: [{ ...use, lifnr: undefined }] }); go('MIGO', { bwart: '202', items: [{ smbln: u.mblnr, sjahr: u.mjahr, smblp: '0001', menge: 5 }] }); assert.equal(slabs(), 35); assert.equal(owing(), 175);
  const settle = () => go('MRKO', { bukrs: '1000', lifnr: VEN, budat: '20250710' }).documents, [x] = settle(); assert.equal(x.amount, 175); assert.deepEqual(inv(x), [['31', '', acc(160000), 206.5], ['85', 'KON', KON, 70], ['85', 'KON', KON, 140], ['95', 'KON', KON, 35], ['40', 'JIC', acc(154010), 15.75], ['40', 'JIS', acc(154011), 15.75]]); assert.equal(owing(), 0); assert.deepEqual(settle(), []);
  assert.deepEqual(db.select('RSEG', { BELNR: x.belnr }, { order: 'BUZEI' }).map(g => [g.LFBNR, g.LIFNR, g.SHKZG, g.EBELN]).slice(0, 2), [[k.mblnr, VEN, 'S', ''], [u.mblnr, VEN, 'S', '']]); go('MR8M', { belnr: x.belnr, gjahr: x.gjahr }); assert.equal(owing(), 175); assert.equal(settle()[0].amount, 175); assert.equal(owing(), 0); // cancelled, so settled again
  const part = newMat(), fin = newMat(); go('MIGO', { bwart: '561', items: [{ matnr: part, werks: '1010', lgort: '0001', menge: 100, exbwr: 500 }] }); go('MIGO', { bwart: '541', items: [{ matnr: part, werks: '1010', lgort: '0001', menge: 40, lifnr: VEN }] }); assert.deepEqual(mbew(part), [100, 500, 5]); assert.equal(db.one('MARD', { MATNR: part }).LABST, 60);
  const s = order(fin, 10, 20, { pstyp: 'L', mwskz: 'V0' }), g = go('MIGO', { bwart: '101', items: [{ ebeln: s, ebelp: '00010', menge: 10, components: [{ matnr: part, menge: 30 }] }] }); assert.deepEqual(mbew(part), [70, 350, 5]); assert.deepEqual(mbew(fin), [10, 350, 35]); assert.equal(grir(s), -200);
  back('102', s, 0, g); assert.deepEqual([mbew(part), mbew(fin)], [[100, 500, 5], [0, 0, 35]]); assert.equal(grir(s), 0); fails('M7021', 'MIGO', { bwart: '101', items: [{ ebeln: s, ebelp: '00010', menge: 10, components: [{ matnr: part, menge: 41 }] }] });
  // Components planned in the order: RESB, taken by the receipt without naming them
  const w = order(fin, 10, 20, { pstyp: 'L', mwskz: 'V0', components: [{ matnr: part, menge: 30 }] }), h = receive(w, 4), b = () => { const r = db.one('RESB', { EBELN: w }); return [r.BDMNG, r.ENMNG, r.KZEAR, r.BAUGR]; }; assert.deepEqual(b(), [30, 12, '', fin]); assert.equal(db.one('EKET', { EBELN: w }).RSNUM, db.one('RESB', { EBELN: w }).RSNUM);
  const c = db.one('MSEG', { MBLNR: h.mblnr, BWART: '543' }); assert.deepEqual([c.SOBKZ, c.SHKZG, c.MENGE, c.DMBTR, c.LIFNR, c.XAUTO], ['O', 'H', 12, 60, VEN, 'X']); receive(w, 6); assert.deepEqual(b(), [30, 30, 'X', fin]); assert.deepEqual(mbew(fin), [10, 350, 35]);
}
// ---------- 9. Duplicate invoices ----------
{
  const m = newMat(), e = order(m, 100, 10, { mwskz: 'V0' }); receive(e, 100); const p = { lifnr: VEN, bldat: '20250708', xblnr: 'A/77', items: [{ ebeln: e, ebelp: '00010', menge: 10, wrbtr: 100 }] }, first = go('MIRO', p); fails('M8108', 'MIRO', p);
  for (const x of [{ xblnr: 'A-77' }, { bldat: '20250709' }]) go('MIRO', { ...p, ...x }); go('MR8M', first); go('MIRO', p); db.update('LFB1', { LIFNR: VEN }, { REPRF: '' }); go('MIRO', p); db.update('LFB1', { LIFNR: VEN }, { REPRF: 'X' }); // each of these gets through, as in SAP
  // Withholding tax makes the vendor item smaller. The check still compares the gross amount.
  ins('SKA1', { KTOPL: 'RPCA', SAKNR: acc(192000), XBILK: 'X' }); ins('SKB1', { BUKRS: '1000', SAKNR: acc(192000) }); t030('WIT', '', '', acc(192000), ''); ins('T059P', { LAND1: 'IN', WITHT: 'Q1', WT_POSTM: '1', WT_DOPOST: 'X' }); ins('T059Z', { LAND1: 'IN', WITHT: 'Q1', WT_WITHCD: 'Q1', QPROZ: 100, QSATZ: 10 }); ins('LFBW', { LIFNR: VEN, BUKRS: '1000', WITHT: 'Q1', WT_WITHCD: 'Q1', WT_SUBJCT: 'X' });
  const t = { ...p, xblnr: 'TDS1' }, v = go('MIRO', t); assert.equal(db.one('BSIK', { BELNR: v.accounting }).WRBTR, 90); fails('M8108', 'MIRO', t); go('MR8M', v); assert.equal(sum(db.select('BSEG', { HKONT: acc(192000) }), r => r.SHKZG === 'S' ? r.DMBTR : -r.DMBTR), 0); go('MIRO', t); db.delete('LFBW', { LIFNR: VEN });
}
// ---------- 10. Foreign currency ----------
{
  const m = newMat(), e = order(m, 10, 100, { mwskz: 'V0' }, { lifnr: IMP }), k = db.one('EKKO', { EBELN: e }); assert.deepEqual([k.WAERS, k.WKURS], ['USD', 80]); const d = receive(e, 10); assert.deepEqual(mbew(m), [10, 80000, 8000]); const b = db.one('BKPF', { AWTYP: 'MKPF', AWKEY: d.mblnr + d.mjahr }); assert.deepEqual([b.WAERS, b.KURSF], ['USD', 80]);
  const r = bill(e, 10, 1010, {}, { lifnr: IMP }, '20250720'); assert.deepEqual(inv(r), [['31', '', acc(160000), 84840], ['86', 'WRX', GRIR, 80000], ['83', 'KDM', KDM, 4000], ['89', 'BSX', RAW, 840]]); assert.equal(db.one('BSIK', { BELNR: r.accounting }).WRBTR, 1010); assert.equal(grir(e), 0); assert.deepEqual(mbew(m), [10, 80840, 8084]);
  assert.equal(go('ME21N', { bukrs: '1000', lifnr: IMP, items: [{ matnr: m, menge: 1, netpr: 6250.01, werks: '1010', mwskz: 'V0' }] }).frgsx, 'S1'); assert.equal(go('ME21N', { bukrs: '1000', lifnr: IMP, items: [{ matnr: m, menge: 1, netpr: 6250, werks: '1010', mwskz: 'V0' }] }).frgsx, ''); // 500000.80 and 500000.00 INR
}
// ---------- 11. Requisition, info record price, small differences, MR11, standard price, units, periods ----------
{
  const m = newMat(); ins('EINA', { INFNR: '5300000002', MATNR: m, LIFNR: VEN, MEINS: 'ST', LMEIN: 'ST' }); ins('EINE', { INFNR: '5300000002', EKORG: '1000', ESOKZ: '0', NETPR: 12.5, PEINH: 1, WAERS: 'INR', UEBTO: 10, WEBRE: 'X', BPRME: 'ST' }); ins('A018', { KAPPL: 'M', KSCHL: 'PB00', LIFNR: VEN, MATNR: m, EKORG: '1000', ESOKZ: '0', DATBI: '99991231', DATAB: '20250101', KNUMH: '0000000099' }); ins('KONP', { KNUMH: '0000000099', KOPOS: 1, KAPPL: 'M', KSCHL: 'PB00', KRECH: 'C', KBETR: 12.5, KONWA: 'INR', KPEIN: 1 });
  go('ME12', { lifnr: VEN, matnr: m, netpr: 13, datab: '20250705' }); const { banfn } = go('ME51N', { items: [{ matnr: m, menge: 30, werks: '1010', lgort: '0001', ekgrp: '001' }] }), e = go('ME21N', { bukrs: '1000', lifnr: VEN, items: [{ banfn, bnfpo: '00010', menge: 20, mwskz: 'V0' }] }).ebeln, p = item(e), k = db.one('KONV', { KNUMV: db.one('EKKO', { EBELN: e }).KNUMV });
  assert.deepEqual([p.NETPR, p.NETWR, p.UEBTO, p.WEBRE, p.BANFN], [13, 260, 10, 'X', banfn]); assert.deepEqual([k.KSCHL, k.KBETR, k.KWERT, k.KPOSN], ['PB00', 13, 260, '000010']); const b = db.one('EBAN', { BANFN: banfn }); assert.deepEqual([b.BSMNG, b.STATU, b.EBELN, b.EBAKZ, b.BANPR], [20, 'B', e, '', '02']); assert.deepEqual([p.STATU, db.one('EKET', { EBELN: e }).ESTKZ, b.ESTKZ], ['', 'R', 'R']); assert.deepEqual(db.select('A018', { MATNR: m }, { order: 'DATBI' }).map(a => a.DATBI), ['20250704', '99991231']);
  const f = order(newMat(), 10, 100, { mwskz: 'V0' }); receive(f, 10); const s = bill(f, 5, 500, {}, { gross: 510 }); assert.deepEqual(inv(s).at(-1), ['83', 'DIF', DIF, 10]); fails('M8534', 'MIRO', { gross: 510.01, items: [{ ebeln: f, ebelp: '00010', menge: 5, wrbtr: 500 }] });
  const c = go('MR11', { ebeln: f, ebelp: '00010' }); assert.equal(c.amount, 500); assert.equal(grir(f), 0); assert.deepEqual(inv(c), [['86', 'WRX', GRIR, 500], ['99', 'BSX', RAW, 500]]); assert.equal(db.one('RBKP', { BELNR: c.belnr }).BLART, 'KP'); assert.equal(db.one('EKBE', { BELNR: c.belnr }).BEWTP, 'K'); fails('M8889', 'MR11', { ebeln: f, ebelp: '00010' });
  const std = newMat({ VPRSV: 'S', STPRS: 9 }), g = order(std, 10, 10, { mwskz: 'V0' }), d = receive(g, 10); assert.deepEqual(mat(d), [['89', 'BSX', RAW, 90], ['83', 'PRD', PRD, 10], ['96', 'WRX', GRIR, 100]]); assert.deepEqual(mbew(std), [10, 90, 10]); assert.deepEqual(inv(bill(g, 10, 104)).slice(1), [['86', 'WRX', GRIR, 100], ['83', 'PRD', PRD, 4]]); assert.equal(grir(g), 0);
  const box = newMat(); ins('MARM', { MATNR: box, MEINH: 'KAR', UMREZ: 12, UMREN: 1 }); const u = order(box, 5, 120, { meins: 'KAR', mwskz: 'V0' }); receive(u, 5); assert.deepEqual(mbew(box), [60, 600, 10]); const sg = db.one('MSEG', { EBELN: u }); assert.deepEqual([sg.MENGE, sg.MEINS, sg.ERFMG, sg.ERFME], [60, 'ST', 5, 'KAR']); bill(u, 5, 600); assert.equal(grir(u), 0);
  go('MIGO', { bwart: '311', items: [{ matnr: box, werks: '1010', lgort: '0001', umlgo: '0003', menge: 20 }] }); go('MIGO', { bwart: '551', items: [{ matnr: box, werks: '1010', lgort: '0003', menge: 1 }] }); go('MIGO', { bwart: '702', items: [{ matnr: box, werks: '1010', lgort: '0003', menge: 1 }] }); assert.deepEqual(db.select('MARD', { MATNR: box }, { order: 'LGORT' }).map(x => x.LABST), [40, 18]); assert.deepEqual(mbew(box), [58, 580, 10]);
  const w = order(newMat(), 1, 10, { mwskz: 'V0' }); fails('M7053', 'MIGO', { bwart: '101', items: [{ ebeln: w, ebelp: '00010', menge: 1 }] }, '20250901'); receive(w, 1, {}, '20250630'); go('MM02', { matnr: box, werks: '1010', maktx: 'Seal kit', plifz: 5 }); assert.equal(db.count('CDPOS', { OBJECTCLAS: 'MATERIAL', OBJECTID: box }), 2);
  const y = order(newMat(), 10.125, 8, { mwskz: 'V0' }); go('ME22N', { ebeln: y, items: [{ ebelp: '00010', menge: 12.375, eindt: '20250801' }] }); assert.deepEqual([item(y).NETWR, db.one('EKET', { EBELN: y }).EINDT], [99, '20250801']); // quantities with three decimals
  // One bad item among good ones: nothing at all is posted
  const x = order(newMat(), 10, 10, { mwskz: 'V0' }); fails('M7022', 'MIGO', { bwart: '101', items: [{ ebeln: x, ebelp: '00010', menge: 5 }, { ebeln: x, ebelp: '00010', menge: 6 }] });
}
// ---------- 12. Random mix: whatever happens, the books agree ----------
const quick = () => {
  const { rng } = sys, orders = [], t0 = performance.now(), n0 = db.count('BKPF'); let done = 0, refused = 0; const run = (t, p) => { const r = sys.run(t, { user: 'TEST', date: '20250712' }, p); r.ok ? done++ : refused++; return r.ok && r.result; };
  for (let i = 0; i < 1500; i++) {
    if (orders.length < 5 || rng.chance(.25)) { const m = rng.chance(.3) || !orders.length ? newMat() : rng.pick(orders).m, webre = rng.chance(.4), usd = rng.chance(.15), r = run('ME21N', { bukrs: '1000', lifnr: usd ? IMP : VEN, items: [{ matnr: m, menge: rng.int(1, 300), netpr: rng.int(50, 90000) / 100, werks: '1010', lgort: '0001', mwskz: rng.pick(['G1', 'I1', 'V0']), webre, uebto: 10 }] }); if (r) orders.push({ e: r.ebeln, m, webre, lif: usd ? IMP : VEN, gr: [], ir: [] }); continue; }
    const o = rng.pick(orders), p = item(o.e), k = rng.next(), key = { ebeln: o.e, ebelp: '00010' }, g = o.gr.length && rng.pick(o.gr);
    if (k < .35) { const r = run('MIGO', { bwart: '101', budat: '20250712', items: [{ ...key, menge: rng.int(1, Math.ceil(p.MENGE)) }] }); if (r) o.gr.push(r); }
    else if (k < .65) { const q = rng.int(1, Math.ceil(p.MENGE)), r = run('MIRO', { lifnr: o.lif, xblnr: 'R' + i, budat: rng.chance(.5) ? '20250712' : '20250716', items: [{ ...key, menge: rng.chance(.5) && g && o.webre ? undefined : q, wrbtr: r2(q * p.NETPR * rng.int(95, 106) / 100) || 1, lfbnr: g?.mblnr }] }); if (r) o.ir.push(r); }
    else if (k < .72 && g) run('MIGO', { bwart: rng.pick(['102', '122']), budat: '20250712', items: [{ ...key, menge: rng.int(1, 40), smbln: undefined, lfbnr: g.mblnr, lfgja: g.mjahr }] });
    else if (k < .78 && g) run('MIGO', { bwart: '102', budat: '20250712', items: [{ smbln: g.mblnr, sjahr: g.mjahr, smblp: '0001' }] });
    else if (k < .84 && o.ir.length) run('MR8M', { ...rng.pick(o.ir), budat: '20250712' });
    else if (k < .88 && o.ir.length) run('MIRO', { credit: true, lifnr: o.lif, xblnr: 'C' + i, budat: '20250712', items: [{ ...key, menge: rng.int(1, 20), wrbtr: r2(rng.int(1, 20) * p.NETPR) || 1, lfbnr: g?.mblnr }] });
    else if (k < .97) run('MIGO', { bwart: '201', budat: '20250712', items: [{ matnr: o.m, werks: '1010', lgort: '0001', menge: rng.int(1, 100), kostl: CC }] });
    else run('ME22N', { ebeln: o.e, items: [{ ebelp: '00010', netpr: r2(p.NETPR * 1.1) }] });
  }
  // Before the clean-up: where received and invoiced quantities agree, nothing may be left on GR/IR
  for (const o of orders) { const rows = history({ db }, o.e, '00010'); for (const ref of o.webre ? rows.filter(r => r.VGABE === '1') : [undefined]) { const x = position(rows, ref); if (!x.q) assert.deepEqual([x.v + 0, x.w + 0], [0, 0], `rest on GR/IR of ${o.e}`); else assert.ok(x.q * x.v >= 0, `sign of GR/IR of ${o.e}`); } }
  for (const o of orders) { sys.run('MR11', { user: 'TEST', date: '20250712' }, { ebeln: o.e, ebelp: '00010', budat: '20250712' }); assert.equal(grir(o.e), 0, `GR/IR of ${o.e} is ${grir(o.e)}`); }
  assert.ok(done > 700, `${done} done, ${refused} refused: ${JSON.stringify(sys.failed.slice(-5))}`); return { done, refused, documents: db.count('BKPF') - n0, ms: Math.round(performance.now() - t0) };
};
const mix = quick();

// ---------- 13. Year of the material document, transaction codes ----------
{
  const day = '20260115', m = newMat(), e = order(m, 10, 10, { mwskz: 'V0', webre: true }), early = receive(e, 2); db.update('MARV', { BUKRS: '1000' }, { LFGJA: '2025', LFMON: '10', VMGJA: '2025', VMMON: '09' }); // January 2026 is period 10 of fiscal year 2025
  const d = receive(e, 5, {}, day), s = db.one('MSEG', { MBLNR: d.mblnr, MJAHR: '2026' }), h = db.one('EKBE', { EBELN: e, BELNR: d.mblnr, GJAHR: '2026' }); assert.equal(d.mjahr, '2026'); assert.equal(db.one('MKPF', { MBLNR: d.mblnr, MJAHR: '2026' }).BUDAT, day); assert.deepEqual([s.GJAHR, s.LFBJA, h.LFGJA], ['2025', '2026', '2026']); assert.equal(db.one('BKPF', { AWKEY: d.mblnr + '2026' }).GJAHR, '2025');
  const r = bill(e, 5, 50, { lfbnr: d.mblnr, lfgja: d.mjahr, lfpos: '0001' }, {}, day); assert.equal(r.gjahr, '2025'); assert.equal(db.one('RSEG', { BELNR: r.belnr }).LFGJA, '2026');
  const c = go('MIGO', { bwart: '102', items: [{ smbln: early.mblnr, sjahr: early.mjahr, smblp: '0001' }] }, day), x = db.one('MSEG', { MBLNR: c.mblnr, MJAHR: '2026' }); assert.deepEqual([x.SJAHR, x.LFBJA, x.MJAHR], ['2025', '2025', '2026']); assert.equal(grir(e), 0);
  const code = (p, user = 'TEST') => { const r = sys.run('MIGO', { user, date: day }, { budat: day, ...p }); assert.ok(r.ok, r.message); const k = db.one('MKPF', { MBLNR: r.result.mblnr, MJAHR: r.result.mjahr }); return k.TCODE2; }, own = { matnr: m, werks: '1010', lgort: '0001', menge: 1 };
  assert.deepEqual([code({ bwart: '201', items: [{ ...own, kostl: CC }] }), code({ bwart: '311', items: [{ ...own, umlgo: '0002' }] }), code({ bwart: '561', items: [{ ...own, exbwr: 10 }] })], ['MIGO_GI', 'MIGO_TR', 'MIGO_GI']);
  assert.deepEqual([code({ bwart: '101', items: [{ ebeln: e, ebelp: '00010', menge: 1 }] }, 'WMS'), code({ bwart: '201', items: [{ ...own, kostl: CC }] }, 'WMS')], ['MB01', 'MB1A']); // MB1A: not in T158G here, SAP's delivered value
}

// ---------- 15. Kinds of stock, plants, batches ----------
db.update('MARV', { BUKRS: '1000' }, { LFGJA: '2025', LFMON: '04', VMGJA: '2025', VMMON: '03' });
ins('T001K', { BWKEY: '1020', BWMOD: '0001', BUKRS: '1000' }); ins('T001W', { WERKS: '1020', EKORG: '1000', BWKEY: '1020' }); ins('T163', { PSTYP: '7', WEUNB: 'X' }); ins('T161', { BSTYP: 'F', BSART: 'UB', NUMKI: '45', PINCR: 10 }); ins('AUFK', { AUFNR: V(1000001), AUART: 'PP01', AUTYP: '10', BUKRS: '1000', KOKRS: '1000', OBJNR: 'OR' + V(1000001) });
const AUM = acc(281500), COGS = acc(420000), OUT = acc(421000); for (const a of [AUM, COGS, OUT]) ins('SKA1', { KTOPL: 'RPCA', SAKNR: a, GVTYP: 'X' }), ins('SKB1', { BUKRS: '1000', SAKNR: a, WAERS: 'INR' });
t030('AUM', '', '', AUM); t030('GBB', 'VAX', '3000', COGS); t030('GBB', 'AUF', '3000', OUT); const ORDER = V(1000001);
const twoPlants = (a = {}, b = {}) => { const m = newMat(a); ins('MARC', { MATNR: m, WERKS: '1020', EKGRP: '001', PRCTR: 'PC3000' }); ins('MBEW', { MATNR: m, BWKEY: '1020', VPRSV: 'V', PEINH: 1, BKLAS: '3000', ...b }); return m; };
const mb = (m, w = '1010') => { const r = db.one('MBEW', { MATNR: m, BWKEY: w }); return [r.LBKUM, r.SALK3]; }, sl = (m, lgort = '0001', werks = '1010') => { const r = db.one('MARD', { MATNR: m, WERKS: werks, LGORT: lgort }) || {}; return [r.LABST || 0, r.INSME || 0, r.SPEME || 0, r.RETME || 0, r.UMLME || 0]; };
const move = (bwart, matnr, menge, x = {}) => go('MIGO', { bwart, items: [{ matnr, werks: '1010', lgort: '0001', menge, ...x }] }), undo = (bwart, d, smblp = 1) => go('MIGO', { bwart, items: [{ smbln: d.mblnr, sjahr: d.mjahr, smblp }] }), segs = d => db.select('MSEG', { MBLNR: d.mblnr, MJAHR: d.mjahr }, { order: 'ZEILE' });
{
  const m = twoPlants(), e = order(m, 100, 10, { mwskz: 'V0' }), d = receive(e, 100, { items: [{ ebeln: e, ebelp: '00010', menge: 100, insmk: 'X' }] }); assert.deepEqual([sl(m), mb(m), segs(d)[0].INSMK], [[0, 100, 0, 0, 0], [100, 1000], 'X']);
  fails('M7021', 'MIGO', { bwart: '201', items: [{ matnr: m, werks: '1010', lgort: '0001', menge: 1, kostl: CC }] }); // quality stock can't be used
  const t = move('321', m, 80); assert.deepEqual([sl(m), mb(m), segs(t).map(s => [s.SHKZG, s.INSMK, s.XAUTO]), mat(t)], [[80, 20, 0, 0, 0], [100, 1000], [['H', 'X', ''], ['S', '', 'X']], []]); move('350', m, 15); assert.deepEqual(sl(m), [80, 5, 15, 0, 0]);
  move('322', m, 5); move('344', m, 5); move('343', m, 4); assert.deepEqual(sl(m), [74, 10, 16, 0, 0]); assert.deepEqual(mat(move('553', m, 1, { kostl: CC })), [['99', 'BSX', RAW, 10], ['81', 'GBB', acc(890000), 10]]); move('555', m, 6, { aufnr: ORDER }); assert.deepEqual([sl(m), mb(m)], [[74, 9, 10, 0, 0], [93, 930]]); assert.equal(db.one('BSEG', { MATNR: m, HKONT: acc(890000), AUFNR: ORDER }).DMBTR, 60);
  go('MIGO', { bwart: '122', items: [{ ebeln: e, ebelp: '00010', menge: 10, lfbnr: d.mblnr, lfgja: d.mjahr, insmk: 'S' }] }); assert.deepEqual([sl(m), mb(m), segs(go('MIGO', { bwart: '313', items: [{ matnr: m, werks: '1010', lgort: '0001', umlgo: '0002', menge: 4 }] })).length], [[74, 9, 0, 0, 0], [83, 830], 2]); assert.deepEqual([sl(m), sl(m, '0002')], [[70, 9, 0, 0, 0], [0, 0, 0, 0, 4]]); move('315', m, 4, { lgort: '0002' }); assert.deepEqual(sl(m, '0002'), [4, 0, 0, 0, 0]);
  bill(e, 90, 900);
  // Customers send goods back: 651 without a value, 453 brings the value; 653 does both at once
  const w = { vgart: 'WL', blart: 'WA' }, x = { VBELN_IM: '0080000001', VBELP_IM: '000010' }, r = go('MIGO', { bwart: '651', ...w, items: [{ matnr: m, werks: '1010', lgort: '0002', menge: 3, ...x }] }); assert.deepEqual([sl(m, '0002'), mb(m), mat(r), segs(r)[0].VBELN_IM], [[4, 0, 0, 3, 0], [83, 830], [], x.VBELN_IM]);
  assert.deepEqual(mat(move('453', m, 2, { lgort: '0002' })), [['89', 'BSX', RAW, 20], ['91', 'GBB', COGS, 20]]); go('MIGO', { bwart: '652', items: [{ matnr: m, werks: '1010', lgort: '0002', menge: 1 }] }); assert.deepEqual([sl(m, '0002'), mb(m)], [[6, 0, 0, 0, 0], [85, 850]]);
  const g = move('601', m, 10), b = undo('602', g); assert.deepEqual(mat(b), [['89', 'BSX', RAW, 100], ['91', 'GBB', COGS, 100]]); const c = move('653', m, 5); assert.deepEqual([sl(m), mb(m)], [[75, 9, 0, 0, 0], [90, 900]]); undo('654', c); move('657', m, 1); assert.deepEqual([sl(m), mb(m)], [[70, 9, 1, 0, 0], [86, 860]]);
  // By-product and own production into quality inspection
  assert.deepEqual(mat(move('531', m, 2, { aufnr: ORDER })), [['89', 'BSX', RAW, 20], ['91', 'GBB', OUT, 20]]); go('MIGO', { bwart: '101', items: [{ matnr: m, werks: '1010', lgort: '0001', menge: 3, aufnr: ORDER, insmk: 'X' }] }); assert.deepEqual([sl(m), mb(m)], [[72, 12, 1, 0, 0], [91, 910]]);
}
{ // From plant to plant: one step with standard price at the receiver, two steps, and back
  const m = twoPlants({}, { VPRSV: 'S', STPRS: 12, VERPR: 12 }); move('561', m, 100, { exbwr: 1000 }); const t = move('301', m, 10, { umwrk: '1020' }); assert.deepEqual([mb(m), mb(m, '1020'), mat(t)], [[90, 900], [10, 120], [['99', 'BSX', RAW, 100], ['89', 'BSX', RAW, 120], ['93', 'AUM', AUM, 20]]]); undo('302', t); assert.deepEqual([mb(m), mb(m, '1020')], [[100, 1000], [0, 0]]);
  const a = move('303', m, 20, { umwrk: '1020', umlgo: '0001' }); assert.deepEqual([mb(m), mb(m, '1020'), sl(m, '0001', '1020'), db.one('MARC', { MATNR: m, WERKS: '1020' }).UMLMC], [[80, 800], [20, 240], [0, 0, 0, 0, 0], 20]); const b = move('305', m, 15, { werks: '1020' }); assert.deepEqual([mat(b), sl(m, '0001', '1020')], [[], [15, 0, 0, 0, 0]]); fails('M7021', 'MIGO', { bwart: '305', items: [{ matnr: m, werks: '1020', lgort: '0001', menge: 6 }] }); undo('306', b); undo('304', a); assert.deepEqual([mb(m), mb(m, '1020')], [[100, 1000], [0, 0]]);
  const n = newMat(); assert.deepEqual(mat(move('309', m, 5, { ummat: n })), [['99', 'BSX', RAW, 50], ['89', 'BSX', RAW, 50]]); assert.deepEqual([mb(m), mb(n)], [[95, 950], [5, 50]]);
  // Stock transport order: value moves with 351, the receipt is quantity only
  const e = go('ME21N', { bsart: 'UB', bukrs: '1000', ekorg: '1000', reswk: '1010', items: [{ matnr: m, menge: 30, werks: '1020', lgort: '0001', pstyp: '7' }] }).ebeln, line = { ebeln: e, ebelp: '00010', menge: 30, lgort: '0001' }; const s = go('MIGO', { bwart: '351', items: [line] }); assert.deepEqual([mb(m), mb(m, '1020'), db.one('MARC', { MATNR: m, WERKS: '1020' }).TRAME, db.one('EKET', { EBELN: e }).WAMNG], [[65, 650], [30, 360], 30, 30]); assert.deepEqual(db.select('EKBE', { EBELN: e }).map(h => [h.VGABE, h.BEWTP, h.BWART]), [['6', 'U', '351']]);
  const r = go('MIGO', { bwart: '101', items: [{ ebeln: e, ebelp: '00010', menge: 20 }] }); assert.deepEqual([mat(r), sl(m, '0001', '1020'), item(e).ELIKZ, db.one('EKET', { EBELN: e }).WEMNG], [[], [20, 0, 0, 0, 0], '', 20]); go('MIGO', { bwart: '102', items: [{ smbln: r.mblnr, sjahr: r.mjahr, smblp: '0001' }] }); undo('352', s); assert.deepEqual([mb(m), mb(m, '1020'), db.one('EKET', { EBELN: e }).WAMNG], [[95, 950], [0, 0], 0]);
  go('MIGO', { bwart: '641', vgart: 'WL', items: [{ ...line, menge: 5, VBELN_IM: '0080000002' }] }); assert.deepEqual([db.one('MARC', { MATNR: m, WERKS: '1020' }).TRAME, mb(m)], [5, [90, 900]]); fails('M8010', 'MIGO', { bwart: '641', items: [{ ebeln: '4599999999', ebelp: '00010', menge: 1 }] }); fails('M7873', 'MIGO', { bwart: '641', items: [{ ebeln: order(newMat(), 1, 1), ebelp: '00010', menge: 1 }] });
}
{ // Batches: every receipt its own, issues take the one that expires first, a transfer keeps the batch
  const m = twoPlants(); for (const w of ['1010', '1020']) db.update('MARC', { MATNR: m, WERKS: w }, { XCHPF: 'X' }); db.update('MARA', { MATNR: m }, { XCHPF: 'X', MHDHB: 100 });
  const e = order(m, 100, 10, { mwskz: 'V0' }), get = (menge, x) => receive(e, menge, { items: [{ ebeln: e, ebelp: '00010', menge, ...x }] }), a = segs(get(40, { hsdat: '20250601', licha: 'H-77' }))[0].CHARG, b = segs(get(60, { hsdat: '20250501' }))[0].CHARG, have = c => db.one('MCHB', { MATNR: m, WERKS: '1010', LGORT: '0001', CHARG: c }).CLABS;
  assert.notEqual(a, b); assert.deepEqual([have(a), have(b), sl(m)[0], db.one('MCH1', { MATNR: m, CHARG: a }).VFDAT, db.one('MCH1', { MATNR: m, CHARG: a }).LICHA], [40, 60, 100, '20250909', 'H-77']);
  const g = go('MIGO', { bwart: '201', items: [{ matnr: m, werks: '1010', lgort: '0001', menge: 70, kostl: CC }, { matnr: m, werks: '1010', lgort: '0001', menge: 5, kostl: CC }] }); assert.deepEqual([segs(g).map(s => [s.CHARG, s.MENGE]), g.lines], [[[b, 60], [a, 5], [a, 10]], [['0001', '0003'], ['0002']]]); assert.deepEqual([have(a), have(b), sl(m)[0]], [25, 0, 25]);
  undo('262', move('261', m, 5, { kostl: CC })); assert.equal(have(a), 25); move('303', m, 10, { umwrk: '1020', umlgo: '0001' }); const t = move('305', m, 10, { werks: '1020' }); assert.equal(segs(t)[0].CHARG, a); assert.equal(db.one('MCHB', { MATNR: m, WERKS: '1020', LGORT: '0001', CHARG: a }).CLABS, 10); move('322', m, 5); assert.equal(db.one('MCHB', { MATNR: m, WERKS: '1010', CHARG: a }).CINSM, 5);
  for (const x of db.select('MARD', { MATNR: m })) assert.equal(sum(db.select('MCHB', { MATNR: m, WERKS: x.WERKS, LGORT: x.LGORT }), c => c.CLABS), x.LABST);
}
// ---------- 16. Stock of a sales order (E) and of a project (Q) ----------
{
  const SO = { sobkz: 'E', vbeln: '0000012345', posnr: 10 }, WBS = '00000077', PS = { sobkz: 'Q', projk: WBS }; ins('VBAP', { VBELN: SO.vbeln, POSNR: '000010' }, { VBELN: SO.vbeln, POSNR: '000020' }); ins('T163K', { KNTTP: 'E', KZVBR: 'E', KOMOK: 'VAX', SOBKZ: 'E' }, { KNTTP: 'Q', KZVBR: 'P', KOMOK: 'VBR', SOBKZ: 'Q' }); ins('PRPS', { PSPNR: WBS, POSID: 'C-0001-01', OBJNR: 'PR' + WBS, PBUKR: '1000', PKOKR: '1000', BELKZ: 'X' });
  const so = (m, p = '000010') => db.one('MSKA', { MATNR: m, WERKS: '1010', LGORT: '0001', SOBKZ: 'E', VBELN: SO.vbeln, POSNR: p }), ev = (m, p = '000010') => { const r = db.one('EBEW', { MATNR: m, BWKEY: '1010', VBELN: SO.vbeln, POSNR: p }); return r && [r.LBKUM, r.SALK3]; }, qv = m => { const r = db.one('QBEW', { MATNR: m, BWKEY: '1010', PSPNR: WBS }); return r && [r.LBKUM, r.SALK3]; };
  // Bought for the order: stock of the order, not consumption. Ours stays as it is.
  const m = newMat(); move('561', m, 10, { exbwr: 100 }); const e = order(m, 20, 15, { mwskz: 'V0', knttp: 'E', hkont: USE }); db.update('EKKN', { EBELN: e }, { VBELN: SO.vbeln, VBELP: 10 }); const d = receive(e, 20, { items: [{ ebeln: e, ebelp: '00010', menge: 20, lgort: '0001' }] }), s = segs(d)[0];
  assert.deepEqual([mat(d), so(m).KALAB, ev(m), mb(m), sl(m)[0]], [[['89', 'BSX', RAW, 300], ['96', 'WRX', GRIR, 300]], 20, [20, 300], [10, 100], 10]); assert.deepEqual([s.SOBKZ, s.MAT_KDAUF, s.MAT_KDPOS, s.KDAUF, s.KZBWS, s.LBKUM], ['E', SO.vbeln, '000010', SO.vbeln, 'M', 0]); assert.deepEqual([db.one('BSEG', { MATNR: m, KTOSL: 'BSX', VBEL2: SO.vbeln }).POSN2, db.one('MSSA', { MATNR: m }).SALAB], ['000010', 20]);
  back('102', e, 5, d); assert.deepEqual([so(m).KALAB, ev(m)], [15, [15, 225]]); assert.deepEqual(mat(move('261', m, 5, { ...SO, aufnr: ORDER })), [['99', 'BSX', RAW, 75], ['81', 'GBB', USE, 75]]); fails('M7021', 'MIGO', { bwart: '261', items: [{ matnr: m, werks: '1010', lgort: '0001', menge: 11, aufnr: ORDER, ...SO }] }); fails('M7021', 'MIGO', { bwart: '261', items: [{ matnr: m, werks: '1010', lgort: '0001', menge: 1, aufnr: ORDER, ...SO, posnr: 20 }] }); fails('CO527', 'MIGO', { bwart: '261E', items: [{ matnr: m, werks: '1010', lgort: '0001', menge: 1, aufnr: ORDER }] });
  assert.deepEqual(mat(move('201', m, 1, { ...SO, kostl: CC })), [['99', 'BSX', RAW, 15], ['81', 'GBB', USE, 15]]); const f = move('411', m, 4, SO); assert.deepEqual([mat(f), so(m).KALAB, ev(m), mb(m), segs(f).map(x => [x.SHKZG, x.SOBKZ, x.MAT_KDAUF, x.DMBTR])], [[['99', 'BSX', RAW, 60], ['89', 'BSX', RAW, 60]], 5, [5, 75], [14, 160], [['H', 'E', SO.vbeln, 60], ['S', '', '', 60]]]);
  move('412', m, 7, SO); assert.deepEqual([so(m).KALAB, ev(m), mb(m)], [12, [12, 155], [7, 80]]);
  // Made for the order, at its standard price, delivered and taken back
  const p = newMat({ VPRSV: 'S', STPRS: 500, VERPR: 500 }), r = go('MIGO', { bwart: '101', items: [{ matnr: p, werks: '1010', lgort: '0001', menge: 2, aufnr: ORDER, insmk: 'X', ...SO }] }); assert.deepEqual([mat(r), so(p).KAINS, ev(p), mb(p)], [[['89', 'BSX', RAW, 1000], ['91', 'GBB', OUT, 1000]], 2, [2, 1000], [0, 0]]);
  move('321', p, 2, SO); assert.deepEqual([so(p).KALAB, so(p).KAINS], [2, 0]); const g = go('MIGO', { bwart: '601', vgart: 'WL', items: [{ matnr: p, werks: '1010', lgort: '0001', menge: 2, ...SO, VBELN_IM: '0080000009' }] }); assert.deepEqual([mat(g), so(p).KALAB, ev(p), segs(g)[0].MAT_KDAUF], [[['99', 'BSX', RAW, 1000], ['81', 'GBB', COGS, 1000]], 0, [0, 0], SO.vbeln]); undo('602', g); assert.deepEqual([so(p).KALAB, ev(p)], [2, [2, 1000]]);
  assert.deepEqual(mat(move('561', p, 1, { ...SO, posnr: 20 })), [['89', 'BSX', RAW, 500], ['99', 'GBB', acc(399999), 500]].map(x => x[1] === 'GBB' ? ['91', ...x.slice(1)] : x));
  // A dearer invoice, a write-off and a reversal change the value of the order's stock, not ours. Requisition and order name the item from the start.
  const y = newMat(); db.update('MARC', { MATNR: y }, { STEUC: '84139190' }); move('561', y, 10, { exbwr: 100 }); const { banfn } = go('ME51N', { items: [{ matnr: y, menge: 8, werks: '1010', lgort: '0001', ekgrp: '001', knttp: 'E', vbeln: SO.vbeln, posnr: 10, hkont: USE }] }), z = order(y, 8, 15, { mwskz: 'V0', banfn, bnfpo: 10 }), zi = item(z), zk = db.one('EKKN', { EBELN: z });
  assert.deepEqual([db.one('EBKN', { BANFN: banfn }).VBELP, db.one('EBAN', { BANFN: banfn }).SOBKZ, zi.KNTTP, zi.SOBKZ, zi.KZBWS, zi.J_1BNBM, zk.VBELN, zk.VBELP], ['000010', 'E', 'E', 'E', 'M', '84139190', SO.vbeln, '000010']);
  receive(z, 8, { items: [{ ebeln: z, ebelp: '00010', menge: 8, lgort: '0001' }] }); const zr = bill(z, 6, 96); assert.deepEqual([inv(zr).slice(1), ev(y), mb(y)], [[['86', 'WRX', GRIR, 90], ['89', 'BSX', RAW, 6]], [8, 126], [10, 100]]); assert.deepEqual([db.one('RBCO', { BELNR: zr.belnr }).VBELN, db.one('RSEG', { BELNR: zr.belnr }).HSN_SAC, db.one('BSEG', { BELNR: zr.accounting, KTOSL: 'BSX' }).VBEL2], [SO.vbeln, '84139190', SO.vbeln]);
  move('261', y, 7, { ...SO, aufnr: ORDER }); const zc = go('MR11', { ebeln: z, ebelp: '00010' }); assert.deepEqual([inv(zc), ev(y), mb(y), grir(z)], [[['86', 'WRX', GRIR, 30], ['99', 'BSX', RAW, 15], ['93', 'PRD', PRD, 15]], [1, 0.75], [10, 100], 0]);
  // Project stock
  const q = newMat(), o = order(q, 10, 20, { mwskz: 'V0', knttp: 'Q', hkont: USE }); db.update('EKKN', { EBELN: o }, { PS_PSP_PNR: WBS }); const t = receive(o, 10, { items: [{ ebeln: o, ebelp: '00010', menge: 10, lgort: '0001' }] }); assert.deepEqual([segs(t)[0].MAT_PSPNR, qv(q), mb(q), db.one('MSPR', { MATNR: q }).PRLAB], [WBS, [10, 200], [0, 0], 10]);
  const u = move('221', q, 4, PS); assert.deepEqual([mat(u), db.one('BSEG', { MATNR: q, KTOSL: 'GBB', PROJK: WBS }).DMBTR, qv(q)], [[['99', 'BSX', RAW, 80], ['81', 'GBB', USE, 80]], 80, [6, 120]]); undo('222', u); assert.deepEqual(qv(q), [10, 200]); move('411', q, 3, PS); assert.deepEqual([qv(q), mb(q)], [[7, 140], [3, 60]]); move('412', q, 1, PS); move('261', q, 2, { ...PS, aufnr: ORDER }); const b = move('221', q, 2, { projk: WBS }); assert.deepEqual([qv(q), mb(q), segs(b)[0].SOBKZ, segs(b)[0].PS_PSP_PNR], [[6, 120], [0, 0], '', WBS]); fails('M8316', 'MIGO', { bwart: '221', items: [{ matnr: q, werks: '1010', lgort: '0001', menge: 1 }] });
}
// ---------- Split valuation: each type has its own value, and nothing moves without a type, not even inside the plant ----------
{ const m = newMat({ BWTTY: 'H' }), at = { matnr: m, werks: '1010', lgort: '0001' }, row = t => { const x = db.one('MBEW', { MATNR: m, BWKEY: '1010', BWTAR: t }); return [x.LBKUM, x.SALK3]; }, kinds = d => db.select('MSEG', { MBLNR: d.mblnr, MJAHR: d.mjahr }, { order: 'ZEILE' }).map(x => x.BWTAR), go1 = (bwart, menge, x) => go('MIGO', { bwart, items: [{ ...at, menge, ...x }] });
  for (const BWTAR of ['HOME', 'AWAY']) ins('MBEW', { MATNR: m, BWKEY: '1010', BWTAR, BWTTY: 'H', VPRSV: 'V', PEINH: 1, BKLAS: '3000' });
  go1('561', 10, { charg: 'HOME', exbwr: 100 }); go1('561', 10, { charg: 'AWAY', exbwr: 300 }); assert.deepEqual([row('HOME'), row('AWAY'), row('')], [[10, 100], [10, 300], [20, 400]]);
  for (const [bwart, x] of [['201', { kostl: CC }], ['311', { umlgo: '0002' }], ['344', { umlgo: '0001' }], ['651', {}]]) fails('M7018', 'MIGO', { bwart, items: [{ ...at, menge: 2, ...x }] });
  assert.deepEqual([kinds(go1('311', 4, { charg: 'AWAY', umlgo: '0002' })), kinds(go1('201', 2, { charg: 'AWAY', kostl: CC }))], [['AWAY', 'AWAY'], ['AWAY']]); assert.deepEqual([row('HOME'), row('AWAY'), row('')], [[10, 100], [8, 240], [18, 340]]); }
// ---------- Yen and dinar: amounts are stored with a moved point (TCURX), and RBKP shows the same rate for one unit of money as BKPF ----------
ins('TCURX', { CURRKEY: 'JPY', CURRDEC: 0 }, { CURRKEY: 'KWD', CURRDEC: 3 }); for (const [w, a, b] of [['JPY', .57, .61], ['KWD', 274.5, 281.3]]) ins('TCURR', { KURST: 'M', FCURR: w, TCURR: 'INR', GDATU: String(99999999 - 20250701), UKURS: a }, { KURST: 'M', FCURR: w, TCURR: 'INR', GDATU: String(99999999 - 20250715), UKURS: b });
for (const [w, rate, inner, price, more] of [['JPY', .57, 57, 12, 40], ['KWD', 274.5, 27.45, 25.5, 80], ['USD', 80, 80, 10, 30]]) { // price and more (billed above the order) as stored: 1,200 yen, 2.550 dinar, 10 dollars
  const v = V(100010 + db.count('LFA1')); ins('LFA1', { LIFNR: v, NAME1: w, LAND1: 'IN', SPRAS: 'E' }); ins('LFB1', { LIFNR: v, BUKRS: '1000', AKONT: acc(160000), ZTERM: 'N030' }); ins('LFM1', { LIFNR: v, EKORG: '1000', WAERS: w, ZTERM: 'N030', EKGRP: '001' });
  const m = newMat(), e = order(m, 100, price, { mwskz: 'V0' }, { lifnr: v }), net = price * 100; receive(e, 100); assert.deepEqual(mbew(m), [100, r2(net * inner), r2(price * inner)], `receipt in ${w}`);
  const r = bill(e, 100, net + more, {}, { lifnr: v }), rb = b => db.one('RBKP', { BELNR: b, GJAHR: '2025' }), bk = b => db.one('BKPF', { AWTYP: 'RMRP', AWKEY: b + '2025' }), of = b => db.select('BSEG', { BUKRS: '1000', BELNR: bk(b).BELNR, GJAHR: '2025' }).map(x => [x.HKONT, x.SHKZG, x.DMBTR, x.WRBTR]), sorted = l => l.map(String).sort();
  assert.deepEqual([rb(r.belnr).KURSF, bk(r.belnr).KURSF], [rate, rate], `rate of the invoice in ${w}`); assert.deepEqual(of(r.belnr).find(x => x[0] === acc(160000)), [acc(160000), 'H', r2((net + more) * inner), net + more]);
  assert.deepEqual(r.blocked, ['SPGRP'], `${more} too much in ${w} is above 2000 rupees`); assert.deepEqual(go('MRBR', { belnr: r.belnr, gjahr: '2025', auto: true }).blocked, ['SPGRP'], 'and is still too much when it is read again'); assert.ok(go('MRBR', { belnr: r.belnr, gjahr: '2025' }).released);
  const c = go('MR8M', { belnr: r.belnr, gjahr: '2025' }, '20250720'); assert.deepEqual([rb(c.belnr).KURSF, bk(c.belnr).KURSF], [rate, rate], 'the reversal keeps the old rate'); assert.deepEqual(sorted(of(c.belnr)), sorted(of(r.belnr).map(([a, s, d, x]) => [a, s === 'S' ? 'H' : 'S', d, x])), `reversal in ${w} equals the invoice`); assert.deepEqual(mbew(m), [100, r2(net * inner), r2(price * inner)]); assert.equal(grir(e), -r2(net * inner));
  bill(e, 90, price * 90, {}, { lifnr: v }); const k = go('MR11', { ebeln: e, ebelp: '00010' }); assert.equal(grir(e), 0); assert.deepEqual([rb(k.belnr).KURSF, bk(k.belnr).KURSF], [rate, rate], `rate of the account maintenance in ${w}`); assert.ok(of(k.belnr).some(x => x[0] === GRIR && x[2] === r2(price * 10 * inner) && x[3] === price * 10));
}
// ---------- Books ----------
assert.equal(db.count('BSEG', { KTOSL: 'BSX', PRCTR: '' }), 0, 'every stock line has a profit centre'); assert.equal(db.count('MSEG', { MJAHR: '2026', GJAHR: '2026' }), 0);
const signed = `SUM(CASE SHKZG WHEN 'S' THEN DMBTR ELSE -DMBTR END)`;
assert.equal(db.query(`SELECT BELNR FROM BSEG GROUP BY BUKRS,BELNR,GJAHR HAVING ABS(${signed})>0.001 OR ABS(SUM(CASE SHKZG WHEN 'S' THEN WRBTR ELSE -WRBTR END))>0.001`).length, 0, 'every document balances');
const stock = r2(db.query(`SELECT ${signed} v FROM BSEG WHERE HKONT=?`, RAW)[0].v), salk3 = r2(sum(['MBEW', 'EBEW', 'QBEW'], t => db.query(`SELECT SUM(SALK3) v FROM ${t} ${t === 'MBEW' ? `WHERE BWTAR=''` : ''}`)[0].v)); assert.equal(stock, salk3, 'stock account = sum of MBEW-SALK3');
assert.equal(db.query('SELECT MATNR FROM MBEW WHERE LBKUM<0 OR SALK3<0 OR (LBKUM=0 AND SALK3<>0)').length, 0);
for (const m of db.select('MBEW', { BWTAR: '' })) { const own = sum(db.select('MARD', { MATNR: m.MATNR, WERKS: m.BWKEY }), r => r.LABST + r.INSME + r.SPEME + r.UMLME) + sum(db.select('MARC', { MATNR: m.MATNR, WERKS: m.BWKEY }), r => r.UMLMC + r.TRAME), o = sum(db.select('MSEG', { MATNR: m.MATNR, SOBKZ: 'O' }), r => r.SHKZG === 'S' ? r.MENGE : -r.MENGE); assert.equal(r3(own + o), m.LBKUM, `stock quantity of ${m.MATNR}`); }
const hist = db.query(`SELECT EBELN, SUM(CASE WHEN (VGABE='1')=(SHKZG='S') THEN -AREWR ELSE AREWR END) v FROM EKBE WHERE VGABE IN ('1','2') GROUP BY EBELN`); for (const h of hist) assert.equal(r2(h.v) + 0, grir(h.EBELN), `order history and GR/IR of ${h.EBELN}`);
assert.equal(db.query('SELECT COUNT(*) n FROM MKPF k WHERE NOT EXISTS (SELECT 1 FROM MSEG s WHERE s.MBLNR=k.MBLNR AND s.MJAHR=k.MJAHR)')[0].n, 0);
console.log(`mm.check: all good. ${mix.done} random postings (${mix.refused} refused) in ${mix.ms} ms, ${db.count('BKPF')} accounting documents, stock ${stock}, total ${Math.round(performance.now() - start)} ms`);
