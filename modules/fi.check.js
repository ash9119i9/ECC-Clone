// Self-check for finance, on its own small company. Run: node modules/fi.check.js
import assert from 'node:assert/strict';
import { Ecc } from '../core/system.js';
import fi, { indexes, dueDate } from './fi.js';
import { post, clear } from './fi-post.js';
import * as rep from './reports.js';

const A = n => String(n).padStart(10, '0'), V1 = A(100000), V2 = A(100001), V3 = A(100002), KOST = A(4110), eq = assert.deepEqual;
const BANK = A(113100), OUT = A(113105), REC = A(160000), GRIR = A(191100), STOCK = A(300000), CGST = A(154010), SGST = A(154011), OFFICE = A(476000), RENT = A(470000), REVENUE = A(800000), RETAINED = A(900000), DISC = A(276000), EXCH = A(230000), EQUITY = A(70000), TDS = A(175000), TAKEOVER = A(399999), V4 = A(100003);

export function fixture() {
  const sys = new Ecc(':memory:', { create: true }), { db } = sys, ins = (t, ...rows) => rows.forEach(r => db.insert(t, r)); sys.checkAuth = false;
  indexes.forEach(i => db.index(...i));
  ins('T001', { BUKRS: '1000', LAND1: 'IN', WAERS: 'INR', KTOPL: 'RPCA', PERIV: 'V3', OPVAR: '1000' }); ins('TKA02', { BUKRS: '1000', KOKRS: '1000' });
  for (const k of '+SKM') ins('T001B', { RRCTY: '0', BUKRS: '1000', MKOAR: k, FRYE1: 2025, FRPE1: 1, TOYE1: 2025, TOPE1: 12 });
  for (const [b, n, r] of [['SA', '01', ''], ['AB', '01', ''], ['KR', '19', 'KA'], ['KA', '17', ''], ['KG', '17', ''], ['KZ', '17', ''], ['ZP', '20', ''], ['WE', '50', ''], ['RE', '51', '']]) ins('T003', { BLART: b, NUMKR: n, STBLA: r });
  for (const y of [2024, 2025, 2026]) for (const n of ['01', '17', '19', '20', '50', '51']) ins('NRIV', { OBJECT: 'RF_BELEG', SUBOBJECT: '1000', NRRANGENR: n, TOYEAR: y, FROMNUMBER: n + '00000000', TONUMBER: n + '99999999' });
  ins('NRIV', { OBJECT: 'AENDBELEG', NRRANGENR: '01', TOYEAR: 0, FROMNUMBER: '0000000001', TONUMBER: '9999999999' }, { OBJECT: 'KREDITOR', NRRANGENR: '01', TOYEAR: 0, FROMNUMBER: V1, TONUMBER: A(199999) }, { OBJECT: 'RK_BELEG', SUBOBJECT: '1000', NRRANGENR: '01', TOYEAR: 0, FROMNUMBER: '0000000001', TONUMBER: '0099999999' });
  ins('T059P', { LAND1: 'IN', WITHT: 'C1', WT_BASE: '1', WT_POSTM: '1', WT_DOPOST: 'X' }); ins('T059Z', { LAND1: 'IN', WITHT: 'C1', WT_WITHCD: 'C2', QPROZ: 100, QSATZ: 2 }); ins('TKA01', { KOKRS: '1000', WAERS: 'INR' });
  ins('T042I', { ZBUKR: '1000', HBKID: 'HDFC', ZLSCH: 'T', HKTID: 'CUR01', UKONT: OUT });
  for (const [n, pl, x] of [[BANK, 0, { HBKID: 'HDFC', HKTID: 'CUR01' }], [OUT, 0, { XOPVW: 'X', HBKID: 'HDFC', HKTID: 'CUR01' }], [REC, 0, { MITKZ: 'K' }], [GRIR, 0, { XOPVW: 'X', XSALH: 'X' }], [STOCK, 0], [CGST, 0, { XINTB: 'X' }], [SGST, 0], [OFFICE, 1], [RENT, 1], [REVENUE, 1], [RETAINED, 0], [DISC, 1], [EXCH, 1], [EQUITY, 0], [TDS, 0, { XOPVW: 'X' }], [TAKEOVER, 0]]) {
    ins('SKA1', { KTOPL: 'RPCA', SAKNR: n, GVTYP: pl ? 'X' : '', XBILK: pl ? '' : 'X' }); ins('SKB1', { BUKRS: '1000', SAKNR: n, WAERS: 'INR', XKRES: 'X', ...x });
  }
  for (const k of [OFFICE, RENT]) ins('CSKB', { KOKRS: '1000', KSTAR: k, DATAB: '20140401', DATBI: '99991231' });
  ins('CSKS', { KOKRS: '1000', KOSTL: KOST, DATAB: '20140401', DATBI: '99991231', BUKRS: '1000', PRCTR: 'PC1000' });
  for (const [k, s, m = ''] of [['SKE', DISC], ['KDF', EXCH], ['WRX', GRIR], ['WIT', TDS], ['BIL', RETAINED, 'X']]) ins('T030', { KTOPL: 'RPCA', KTOSL: k, BWMOD: k === 'WRX' ? '0001' : '', KOMOK: m, KONTS: s, KONTH: s });
  ins('T030', { KTOPL: 'RPCA', KTOSL: 'BSX', BWMOD: '0001', BKLAS: '3000', KONTS: STOCK, KONTH: STOCK }); ins('T001K', { BWKEY: '1010', BWMOD: '0001', BUKRS: '1000' });
  ins('T005', { LAND1: 'IN', KALSM: 'TAXINN' }); for (const k of ['G1', 'V0']) ins('T007A', { KALSM: 'TAXINN', MWSKZ: k, MWART: 'V' });
  [['JICG', 'JIC', CGST], ['JISG', 'JIS', SGST]].forEach(([c, k, acc], i) => { ins('KONH', { KNUMH: A(i + 1), KVEWE: 'A', KOTABNR: 3, KAPPL: 'TX', KSCHL: c, VAKEY: 'TAXINNING1', DATAB: '20170701', DATBI: '99991231' }); ins('KONP', { KNUMH: A(i + 1), KOPOS: 1, KAPPL: 'TX', KSCHL: c, KBETR: 90 }); ins('T683S', { KVEWE: 'A', KAPPL: 'TX', KALSM: 'TAXINN', STUNR: 100 + i, KSCHL: c, KVSL1: k }); ins('T030K', { KTOPL: 'RPCA', KTOSL: k, MWSKZ: 'G1', KONTS: acc, KONTH: acc }); });
  ins('T052', { ZTERM: 'Z030', ZDART: 'B', ZTAG1: 30 }, { ZTERM: 'Z214', ZDART: 'B', ZTAG1: 14, ZPRZ1: 2, ZTAG2: 30 }); ins('T008', { ZAHLS: 'A' }, { ZAHLS: 'R', XOZSP: 'X' });
  ins('T042', { BUKRS: '1000', ZBUKR: '1000' }); ins('T042B', { ZBUKR: '1000', MINDH: 1 }); ins('T042E', { ZBUKR: '1000', ZLSCH: 'T', XFWAE: 'X' }); ins('T042Z', { LAND1: 'IN', ZLSCH: 'T', XBKKT: 'X', BLART: 'ZP' }); ins('T012', { BUKRS: '1000', HBKID: 'HDFC', BANKS: 'IN', BANKL: 'HDFC0000001' }); ins('T012K', { BUKRS: '1000', HBKID: 'HDFC', HKTID: 'CUR01', BANKN: '501', HKONT: BANK });
  ins('T077K', { KTOKK: 'KRED', NUMKR: '01' }); ins('TCURR', { KURST: 'M', FCURR: 'USD', TCURR: 'INR', GDATU: String(99999999 - 20250401), UKURS: 80, FFACT: 1, TFACT: 1 }, { KURST: 'M', FCURR: 'USD', TCURR: 'INR', GDATU: String(99999999 - 20250701), UKURS: 82, FFACT: 1, TFACT: 1 });
  sys.register(fi, { // stand-ins for what MM does
    GR: (c, p) => { c.db.insert('MKPF', { MBLNR: p.nr, MJAHR: 2025, BUDAT: p.budat }); c.db.insert('MSEG', { MBLNR: p.nr, MJAHR: 2025, ZEILE: 1, SHKZG: 'S', DMBTR: p.v, WERKS: '1010' }); c.db.insert('EKBE', { EBELN: '4500000001', EBELP: p.pos, VGABE: '1', GJAHR: 2025, BELNR: p.nr, BUZEI: 1, SHKZG: 'S', MENGE: 1, DMBTR: p.v, AREWR: p.v });
      return post(c, { bukrs: '1000', blart: 'WE', bldat: p.budat, budat: p.budat, awtyp: 'MKPF', awkey: p.nr + '2025', glvor: 'RMWE', lines: [{ bschl: '89', shkzg: 'S', hkont: STOCK, wrbtr: p.v, matnr: 'M1', werks: '1010' }, { bschl: '96', shkzg: 'H', hkont: GRIR, wrbtr: p.v, ebeln: '4500000001', ebelp: p.pos, ktosl: 'WRX' }] }); },
    IR: (c, p) => { c.db.insert('RBKP', { BELNR: p.nr, GJAHR: 2025, BUKRS: '1000', RBSTAT: '5', RMWWR: p.v }); c.db.insert('EKBE', { EBELN: '4500000001', EBELP: p.pos, VGABE: '2', GJAHR: 2025, BELNR: p.nr, BUZEI: 1, SHKZG: 'S', MENGE: 1, DMBTR: p.v, AREWR: p.v });
      return post(c, { bukrs: '1000', blart: 'RE', bldat: p.budat, budat: p.budat, awtyp: 'RMRP', awkey: p.nr + '2025', glvor: 'RMRP', lines: [{ bschl: '31', shkzg: 'H', koart: 'K', lifnr: V1, wrbtr: p.v }, { bschl: '86', shkzg: 'S', hkont: GRIR, wrbtr: p.v, ebeln: '4500000001', ebelp: p.pos, ktosl: 'WRX' }] }); },
    RAW: (c, p) => post(c, p),
    BREAK: (c, p) => { post(c, p.doc); c.error('XX', '001', 'late failure'); } });
  ins('EKKO', { EBELN: '4500000001', BUKRS: '1000' }); ins('EKPO', { EBELN: '4500000001', EBELP: 10 }, { EBELN: '4500000001', EBELP: 20 });
  return sys;
}

// WBS elements, network activities and profitability segments as cost objects, on a system of their own.
function objects() {
  const sys = fixture(), { db } = sys, ins = (t, ...rows) => rows.forEach(r => db.insert(t, r)), at = { user: 'TESTER', date: '20250410' };
  for (const [n, o] of [[1, {}], [2, { FAKKZ: 'X' }], [3, { BELKZ: '' }], [4, {}]]) ins('PRPS', { PSPNR: n, POSID: 'P-' + n, OBJNR: 'PR0000000' + n, PBUKR: '1000', PRCTR: 'PCP', BELKZ: 'X', ...o });
  for (const [n, s] of [[1, 'I0002'], [2, 'I0002'], [3, 'I0002'], [4, 'I0046']]) ins('JEST', { OBJNR: 'PR0000000' + n, STAT: s });
  ins('AUFK', { AUFNR: '000000900000', AUTYP: '20', OBJNR: 'NT000000900000', BUKRS: '1000' }); ins('AFKO', { AUFNR: '000000900000', AUFPL: 77 }); ins('CSKB', { KOKRS: '1000', KSTAR: REVENUE, DATAB: '20140401', DATBI: '99991231', KATYP: '11' });
  const go = x => sys.run('RAW', at, { bukrs: '1000', blart: 'SA', bldat: at.date, budat: at.date, lines: [{ shkzg: 'S', hkont: OFFICE, wrbtr: 100, ...x }, { shkzg: 'H', hkont: STOCK, wrbtr: 100 }] }), coep = d => db.select('COEP', { BELNR: db.one('COBK', { REFBN: d.belnr, REFGJ: d.gjahr })?.BELNR || '-' }).map(r => [r.OBJNR, r.WKGBTR]);
  const a = go({ projk: '1' }).result, b = go({ aufnr: '000000900000', aplzl: 3, projk: '1' }).result, c = go({ paobjnr: '12' }).result, d = sys.run('RAW', at, { bukrs: '1000', blart: 'SA', bldat: at.date, budat: at.date, lines: [{ shkzg: 'S', hkont: STOCK, wrbtr: 50 }, { shkzg: 'H', hkont: REVENUE, wrbtr: 50, projk: '2' }] }).result;
  eq([coep(a), coep(b), coep(c), coep(d)], [[['PR00000001', 100]], [['NV000000007700000003', 100]], [], [['PR00000002', -50]]]); eq(db.select('BSEG', { BELNR: b.belnr, BUZEI: '001' }).map(r => [r.AUFNR, r.NPLNR, r.AUFPL, r.APLZL, r.PROJK, r.PRCTR]), [['', '000000900000', '0000000077', '00000003', '00000001', 'PCP']]);
  for (const [x, code] of [[{ projk: '9' }, 'CJ021'], [{ projk: '3' }, 'CJ051'], [{ projk: '4' }, 'BS013']]) assert.ok(go(x).message.startsWith(code), code);
  const back = sys.run('FB08', at, { ...b, stgrd: '01' }); assert.ok(back.ok, back.message); eq(db.select('COSP', { OBJNR: 'NV000000007700000003' }).map(r => [r.BEKNZ, r.WKG001]).sort(), [['H', -100], ['S', 100]]); sys.close();
}

export function check() {
  const sys = fixture(), { db } = sys;
  const run = (t, date, p) => { const r = sys.run(t, { user: 'TESTER', date }, p); assert.ok(r.ok, `${t}: ${r.message}`); return r.result; };
  const refuse = (t, date, p, code) => { const before = dump(db), r = sys.run(t, { user: 'TESTER', date }, p); assert.ok(!r.ok, `${t} should be refused with ${code}`); assert.ok(r.message.startsWith(code), `${t}: expected ${code}, got ${r.message}`); assert.equal(dump(db), before, `${t} left something behind`); };
  const lines = d => db.select('BSEG', { BUKRS: '1000', BELNR: d.belnr, GJAHR: d.gjahr }, { order: 'BUZEI' }).map(l => [l.BSCHL, l.KOART, l.HKONT, l.SHKZG, l.DMBTR]);
  const bal = (acct, y = '2025') => rep.trialBalance(db, { bukrs: '1000', gjahr: y }).find(r => r.hkont === acct)?.balance ?? 0;
  const vendor = (lifnr, date) => { const r = rep.vendorBalances(db, { bukrs: '1000', date }).find(x => x.lifnr === lifnr); eq([r.lfc1, r.lines], [r.items, r.items], 'vendor balance three ways'); return r.items; };

  objects();

  // Vendor master, with change documents.
  const lfb1 = { bukrs: '1000', akont: REC, zterm: 'Z030', zwels: 'T', reprf: 'X' }, bank = { banks: 'IN', bankl: 'HDFC0000002', bankn: '77001' };
  for (const [i, name1] of ['Steel House', 'Office Mart', 'Blocked Trader'].entries()) eq(run('FK01', '20250401', { ktokk: 'KRED', lfa1: { name1, land1: 'IN', ort01: 'Pune' }, lfb1: { ...lfb1, ...(i === 1 && { zterm: 'Z214' }) }, lfm1: { ekorg: '1000', waers: 'INR' }, lfbk: { ...bank, bankn: '7700' + i } }).lifnr, [V1, V2, V3][i]);
  eq(db.select('CDPOS', { OBJECTCLAS: 'KRED', OBJECTID: V1 }).map(c => [c.TABNAME, c.FNAME, c.CHNGIND]).sort(), [['LFA1', 'KEY', 'I'], ['LFB1', 'KEY', 'I'], ['LFBK', 'KEY', 'I'], ['LFM1', 'KEY', 'I']]);
  run('FK02', '20250402', { lifnr: V1, bank: { old: { ...bank, bankn: '77000' }, new: { ...bank, bankn: '88000' } } }); run('FK02', '20250403', { lifnr: V1, bukrs: '1000', lfb1: { zterm: 'Z214' } }); run('FK02', '20250403', { lifnr: V1, bukrs: '1000', lfb1: { zterm: 'Z030' } });
  eq(db.select('CDPOS', { OBJECTCLAS: 'KRED', OBJECTID: V1, TABNAME: 'LFBK' }).map(c => [c.CHNGIND, c.TABKEY.slice(-5)]).sort(), [['D', '77000'], ['I', '77000'], ['I', '88000']]);
  eq(db.select('CDPOS', { OBJECTCLAS: 'KRED', FNAME: 'ZTERM' }).map(c => [c.VALUE_OLD, c.VALUE_NEW]), [['Z030', 'Z214'], ['Z214', 'Z030']]);
  refuse('FK01', '20250401', { ktokk: 'KRED', lfa1: { name1: 'X', land1: 'IN' }, lfb1: { bukrs: '1000', akont: BANK } }, 'F2068');

  // G/L posting, invoice with tax, and everything SAP refuses.
  run('FB50', '20250405', { bukrs: '1000', budat: '20250405', text: 'Capital', items: [{ hkont: BANK, shkzg: 'S', wrbtr: 100000 }, { hkont: EQUITY, shkzg: 'H', wrbtr: 100000 }] });
  const inv = { bukrs: '1000', lifnr: V1, bldat: '20250410', budat: '20250412', xblnr: 'S-1', items: [{ hkont: OFFICE, kostl: KOST, wrbtr: 1000, mwskz: 'G1' }] };
  const i1 = run('FB60', '20250412', inv);
  eq(i1.belnr, '1900000000'); eq(lines(i1), [['31', 'K', REC, 'H', 1180], ['40', 'S', OFFICE, 'S', 1000], ['40', 'S', CGST, 'S', 90], ['40', 'S', SGST, 'S', 90]]);
  eq(db.select('BSET', { BELNR: i1.belnr }).map(t => [t.KTOSL, t.HWBAS, t.HWSTE, t.KBETR]), [['JIC', 1000, 90, 90], ['JIS', 1000, 90, 90]]);
  const k1 = db.one('BSIK', { BELNR: i1.belnr }); eq([k1.ZFBDT, k1.ZTERM, k1.ZBD1T, k1.XBLNR, k1.ZUONR, k1.MONAT], ['20250410', 'Z030', 30, 'S-1', 'S-1', '01']); eq(dueDate(k1).net, '20250510'); eq(db.one('BSEG', { BELNR: i1.belnr, BUZEI: 2 }).PRCTR, 'PC1000');
  const cb = db.one('COBK', { REFBN: i1.belnr }), ce = db.select('COEP', { BELNR: cb.BELNR }); eq([cb.BELNR, cb.AWTYP, cb.REFBN + cb.AWORG, cb.VRGNG, cb.PERAB, cb.GJAHR], ['0000000001', 'BKPF', i1.belnr + '10002025', 'COIN', '001', '2025']);
  eq(ce.map(e => [e.OBJNR, e.KSTAR, e.WKGBTR, e.WOGBTR, e.WRTTP, e.VERSN, e.BEKNZ, e.PERIO, e.REFBZ_FI, e.GKOAR, e.GKONT]), [['KS1000' + KOST, OFFICE, 1000, 1000, '04', '000', 'S', '001', '002', 'K', V1]]);
  refuse('FB60', '20250413', inv, 'F5117'); run('FB60', '20250413', { ...inv, xblnr: 'S-2' });
  refuse('FB60', '20250413', { ...inv, xblnr: 'S-3', gross: 1100 }, 'F5702'); refuse('FB60', '20250413', { ...inv, xblnr: 'S-3', items: [{ hkont: OFFICE, wrbtr: 1000 }] }, 'KI235'); refuse('FB60', '20250413', { ...inv, xblnr: 'S-3', items: [{ hkont: OFFICE, kostl: A(99), wrbtr: 1 }] }, 'KI161');
  refuse('FB60', '20250413', { ...inv, xblnr: 'S-3', items: [{ hkont: OFFICE, kostl: KOST, wrbtr: 1000, mwskz: 'XX' }] }, 'FF704'); refuse('FB60', '20250413', { ...inv, xblnr: 'S-3', lifnr: A(5) }, 'F5104');
  const two = (hkont, budat = '20250415', a = 10, b = 10) => ({ bukrs: '1000', budat, items: [{ hkont, shkzg: 'S', wrbtr: a }, { hkont: BANK, shkzg: 'H', wrbtr: b }] });
  refuse('FB50', '20250415', two(REC), 'F5354'); refuse('FB50', '20240415', two(EQUITY, '20240415'), 'F5201'); refuse('FB50', '20250415', two(EQUITY, '20250415', 10, 9), 'F5702'); refuse('FB50', '20250415', two(A(1)), 'F5506'); refuse('FB50', '20250415', two(CGST), 'F5562');
  refuse('BREAK', '20250415', { doc: { bukrs: '1000', blart: 'SA', bldat: '20250415', budat: '20250415', lines: [{ shkzg: 'S', hkont: BANK, wrbtr: 5 }, { shkzg: 'H', hkont: EQUITY, wrbtr: 5 }] } }, 'XX001');
  refuse('RAW', '20250415', { bukrs: '1000', blart: 'SA', bldat: '20250415', budat: '20250415', lines: [{ bschl: '40', shkzg: 'H', hkont: BANK, wrbtr: 5 }, { bschl: '50', shkzg: 'H', hkont: EQUITY, wrbtr: 5 }] }, 'F5628');
  eq(vendor(V1, '20250430'), -2360);

  // Reversal.
  const i3 = run('FB60', '20250414', { ...inv, xblnr: 'S-9' }), r3 = run('FB08', '20250416', { bukrs: '1000', belnr: i3.belnr, gjahr: '2025', budat: '20250416', stgrd: '01' });
  eq(lines(r3), [['22', 'K', REC, 'S', 1180], ['50', 'S', OFFICE, 'H', 1000], ['50', 'S', CGST, 'H', 90], ['50', 'S', SGST, 'H', 90]]);
  const [h, hr] = [i3, r3].map(d => db.one('BKPF', { BUKRS: '1000', BELNR: d.belnr, GJAHR: '2025' })); eq([h.STBLG, h.STJAH, h.STGRD, hr.STBLG, hr.STGRD, hr.BLART], [r3.belnr, '2025', '01', i3.belnr, '01', 'KA']);
  eq(db.count('BSIK', { LIFNR: V1 }), 2); eq(db.select('BSAK', { LIFNR: V1 }).map(r => [r.AUGBL, r.AUGDT, r.AUGGJ]), [[r3.belnr, '20250416', '2025'], [r3.belnr, '20250416', '2025']]);
  refuse('FB08', '20250417', { bukrs: '1000', belnr: i3.belnr, gjahr: '2025', stgrd: '01' }, 'F5361'); run('FB60', '20250417', { ...inv, xblnr: 'S-9', items: [{ hkont: OFFICE, kostl: KOST, wrbtr: 1000, mwskz: 'V0' }] }); // a reversed document is no duplicate

  const [co1, co2] = [i3, r3].map(d => db.one('COBK', { REFBN: d.belnr })); eq([co1.STOKZ, co1.STFLG, co2.STOKZ, co2.STFLG, co2.AWREF_REV, db.one('COEP', { BELNR: co2.BELNR }).WKGBTR], ['X', '', '', 'X', i3.belnr, -1000]);

  // Payment run: V1 net after 30 days, V2 with 2 percent discount, one item blocked, V3 blocked.
  const i4 = run('FB60', '20250501', { ...inv, lifnr: V2, xblnr: 'O-1', bldat: '20250501', budat: '20250501' }), i5 = run('FB60', '20250501', { ...inv, lifnr: V2, xblnr: 'O-2', bldat: '20250501', budat: '20250501' }), i6 = run('FB60', '20250402', { ...inv, lifnr: V3, xblnr: 'B-1', bldat: '20250402', budat: '20250402' });
  refuse('FB02', '20250502', { bukrs: '1000', belnr: i5.belnr, gjahr: '2025', buzei: '001', zlspr: 'Q' }, 'FZ024'); run('FB02', '20250502', { bukrs: '1000', belnr: i5.belnr, gjahr: '2025', buzei: '001', zlspr: 'A', bktxt: 'in dispute' });
  eq([db.one('BSIK', { BELNR: i5.belnr }).ZLSPR, db.one('BSEG', { BELNR: i5.belnr, BUZEI: 1 }).ZLSPR, db.one('BKPF', { BELNR: i5.belnr }).BKTXT], ['A', 'A', 'in dispute']); eq(db.select('CDPOS', { OBJECTCLAS: 'BELEG' }).map(c => [c.OBJECTID, c.TABNAME, c.FNAME, c.VALUE_NEW]).sort(), [['8001000' + i5.belnr + '2025', 'BKPF', 'BKTXT', 'in dispute'], ['8001000' + i5.belnr + '2025', 'BSEG', 'ZLSPR', 'A']]);
  run('FK05', '20250502', { lifnr: V3, bukrs: '1000', zahls: 'A' });
  const p1 = run('F110', '20250512', { laufi: 'RUN1', budat: '20250512', nedat: '20250519', bukrs: ['1000'] });
  eq(p1.payments.map(p => [p.lifnr, p.amount, p.discount, p.items]), [[V1, 3360, 0, 3], [V2, 1156.4, 23.6, 1]]); eq(p1.exceptions.map(e => [e.lifnr, e.belnr, e.reason]), [[V2, i5.belnr, 'Item is blocked for payment'], [V3, i6.belnr, 'Account blocked for payment']]);
  const pay2 = p1.payments[1]; eq(pay2.belnr, '2000000001'); eq(lines(pay2), [['25', 'K', REC, 'S', 1180], ['50', 'S', OUT, 'H', 1156.4], ['50', 'S', DISC, 'H', 23.6]]);
  const paid = db.one('BSAK', { BELNR: i4.belnr }), seg = db.one('BSEG', { BELNR: i4.belnr, BUZEI: 1 }); eq([paid.AUGBL, paid.AUGDT, seg.AUGBL, seg.AUGDT, seg.AUGCP], [pay2.belnr, '20250512', pay2.belnr, '20250512', '20250512']);
  eq(db.select('REGUH', { LAUFI: 'RUN1', XVORL: '' }, { order: 'LIFNR, VBLNR' }).map(r => [r.LIFNR, r.VBLNR, r.RWBTR, r.RWSKT, r.UBHKT]), [[V1, '2000000000', -3360, 0, OUT], [V2, '', 0, 0, ''], [V2, '2000000001', -1156.4, -23.6, OUT], [V3, '', 0, 0, '']]); eq(db.select('REGUP', { LAUFI: 'RUN1', XVORL: '', VBLNR: '' }, { order: 'LIFNR' }).map(r => r.POKEN), ['003', '006']);
  eq(db.select('REGUH', { LAUFI: 'RUN1', XVORL: 'X' }, { order: 'LIFNR, VBLNR' }).map(r => [r.LIFNR, r.VBLNR, r.RWBTR]), [[V1, 'F110000001', -3360], [V2, '', 0], [V2, 'F110000002', -1156.4], [V3, '', 0]]);
  refuse('F110', '20250513', { laufi: 'RUN1', laufd: '20250512', budat: '20250512', nedat: '20250519', bukrs: ['1000'] }, 'FZ333'); refuse('FB08', '20250513', { bukrs: '1000', belnr: i4.belnr, gjahr: '2025', stgrd: '01' }, 'F5308'); refuse('FB02', '20250513', { bukrs: '1000', belnr: i4.belnr, gjahr: '2025', buzei: '001', zlspr: 'A' }, 'F5189');
  eq([vendor(V1, '20250531'), vendor(V2, '20250531')], [0, -1180]); eq(rep.openItems(db, { bukrs: '1000', date: '20250430' }).length, 4);

  // Bank statement, manual payment, credit memo, foreign currency.
  eq(run('FF_5', '20250514', { bukrs: '1000', budat: '20250514' }).documents.length, 2); eq([bal(OUT), bal(BANK), db.count('BSIS', { HKONT: OUT })], [0, 100000 - 4516.4, 0]);
  const m = run('F-53', '20250610', { bukrs: '1000', lifnr: V3, budat: '20250610', items: [{ belnr: i6.belnr, gjahr: '2025', buzei: '001' }] }); eq([m.belnr.slice(0, 2), m.amount], ['17', 1180]); refuse('F-53', '20250610', { bukrs: '1000', lifnr: V3, budat: '20250610', items: [{ belnr: i6.belnr, gjahr: '2025', buzei: '001' }] }, 'F5059');
  const c = run('FB65', '20250611', { ...inv, lifnr: V2, xblnr: 'C-1', bldat: '20250611', budat: '20250611', items: [{ hkont: OFFICE, kostl: KOST, wrbtr: 200, mwskz: 'G1' }] }), both = [{ belnr: i5.belnr, gjahr: '2025' }, { belnr: c.belnr, gjahr: '2025' }];
  eq(lines(c)[0], ['21', 'K', REC, 'S', 236]); refuse('F-44', '20250612', { bukrs: '1000', lifnr: V2, budat: '20250612', items: both }, 'F5263'); const rest = run('F-44', '20250612', { bukrs: '1000', lifnr: V2, budat: '20250612', items: both, residual: true });
  eq(rest.residual, 944); eq(db.select('BSIK', { LIFNR: V2 }).map(r => [r.BELNR, r.BUZEI, r.DMBTR, r.REBZG, r.ZLSPR]), [[rest.belnr, '002', 944, i5.belnr, 'A']]);
  const c2 = run('FB65', '20250613', { ...inv, lifnr: V2, xblnr: 'C-2', bldat: '20250613', budat: '20250613', items: [{ hkont: OFFICE, kostl: KOST, wrbtr: 800, mwskz: 'G1' }] }), z = run('F-44', '20250614', { bukrs: '1000', lifnr: V2, budat: '20250614', items: [{ belnr: rest.belnr, gjahr: '2025', buzei: '002' }, { belnr: c2.belnr, gjahr: '2025' }] });
  eq([db.one('BKPF', { BELNR: z.belnr, GJAHR: '2025' }).BSTAT, db.count('BSEG', { BELNR: z.belnr, GJAHR: '2025' }), db.count('BSIK', { LIFNR: V2 })], ['A', 0, 0]);
  run('FB60', '20250615', { ...inv, lifnr: V2, xblnr: 'U-1', bldat: '20250615', budat: '20250615', waers: 'USD', zterm: 'Z030', items: [{ hkont: OFFICE, kostl: KOST, wrbtr: 100 }] });
  eq(run('F110', '20250714', { laufi: 'RUN2', budat: '20250714', nedat: '20250721', bukrs: ['1000'] }).payments.map(p => [p.waers, p.amount]), [['USD', 100]]); eq(bal(EXCH), 200); eq(vendor(V2, '20250731'), 0);

  // GR/IR: position 10 is fully invoiced, position 20 is not.
  const g = run('GR', '20250701', { nr: '5000000001', pos: '00010', v: 500, budat: '20250701' }); run('GR', '20250702', { nr: '5000000002', pos: '00020', v: 300, budat: '20250702' }); run('IR', '20250703', { nr: '5100000001', pos: '00010', v: 500, budat: '20250703' });
  db.insert('MBEW', { MATNR: 'M1', BWKEY: '1010', BKLAS: '3000', LBKUM: 2, SALK3: 800 });
  refuse('FB08', '20250704', { bukrs: '1000', belnr: g.belnr, gjahr: '2025', stgrd: '01' }, 'F5673'); eq(run('F.13', '20250731', { bukrs: '1000', budat: '20250731' }), { documents: 1, cleared: 2 });
  eq(db.select('BSIS', { HKONT: GRIR }).map(r => [r.ZUONR, r.DMBTR]), [['450000000100020', 300]]); eq(rep.grirList(db, { bukrs: '1000' }).map(r => [r.ebelp, r.received, r.invoiced, r.account, r.open, r.diff]), [['00010', 500, 500, 0, 0, 0], ['00020', 300, 0, -300, -300, 0]]); eq(rep.stockValue(db).map(r => [r.hkont, r.mbew, r.gl]), [[STOCK, 800, 800]]);
  eq(rep.agedPayables(db, { bukrs: '1000', date: '20250815' }).map(r => [r.lifnr, r.d60, r.total]), [[V1, -500, -500]]);

  // Withholding tax: 2 percent of the amount before GST. The vendor gets less, the payment pays what is left, a reversal takes everything back.
  eq(run('FK01', '20250801', { ktokk: 'KRED', lfa1: { name1: 'Repair Shop', land1: 'IN' }, lfb1, lfbk: { ...bank, bankn: '77009' } }).lifnr, V4); db.insert('LFBW', { LIFNR: V4, BUKRS: '1000', WITHT: 'C1', WT_SUBJCT: 'X', WT_WITHCD: 'C2', QSREC: 'CO' });
  const wt = { ...inv, lifnr: V4, xblnr: 'T-1', bldat: '20250801', budat: '20250801' }, t1 = run('FB60', '20250801', wt), wi = d => db.select('WITH_ITEM', { BELNR: d.belnr }).map(w => [w.BUZEI, w.WITHT, w.WT_WITHCD, w.WT_QSSHH, w.WT_QBSHH, w.HKONT, w.AUGBL]);
  eq([t1.gross, lines(t1)], [1180, [['31', 'K', REC, 'H', 1160], ['40', 'S', OFFICE, 'S', 1000], ['40', 'S', CGST, 'S', 90], ['40', 'S', SGST, 'S', 90], ['50', 'S', TDS, 'H', 20]]]); eq(wi(t1), [['001', 'C1', 'C2', -1000, -20, TDS, '']]);
  refuse('FB60', '20250801', wt, 'F5117'); const t2 = run('FB60', '20250802', { ...wt, xblnr: 'T-2' }), t3 = run('FB08', '20250803', { bukrs: '1000', belnr: t2.belnr, gjahr: '2025', budat: '20250803', stgrd: '01' });
  eq(lines(t3).at(-1), ['40', 'S', TDS, 'S', 20]); eq(wi(t3), [['001', 'C1', 'C2', 1000, 20, TDS, t3.belnr]]); eq(lines(run('FB65', '20250804', { ...wt, xblnr: 'T-3', items: [{ hkont: OFFICE, kostl: KOST, wrbtr: 100 }] })).map(l => [l[0], l[4]]), [['21', 98], ['50', 100], ['40', 2]]);
  const back = run('RAW', '20250804', { bukrs: '1000', blart: 'RE', bldat: '20250801', budat: '20250804', lines: db.select('BSEG', { BELNR: t1.belnr, GJAHR: '2025' }, { order: 'BUZEI' }).map(l => ({ bschl: l.KOART === 'K' ? '21' : l.SHKZG === 'S' ? '50' : '40', shkzg: l.SHKZG === 'S' ? 'H' : 'S', koart: l.KOART, hkont: l.HKONT, lifnr: l.LIFNR, wrbtr: l.WRBTR, ktosl: l.KTOSL, kostl: l.KOSTL, mwskz: l.MWSKZ, ...(l.KOART === 'K' && { rebzg: t1.belnr, rebzj: '2025', rebzz: '001' }) })) }); // what MR8M does
  eq(wi(back), [['001', 'C1', 'C2', 1000, 20, TDS, '']]); run('FB60', '20250805', { ...wt, xblnr: 'T-4', items: [{ hkont: OFFICE, kostl: KOST, wrbtr: 5000 }] }); const wp = run('F110', '20250915', { laufi: 'RUN3', budat: '20250915', nedat: '20250922', bukrs: ['1000'], lifnr: V4 });
  eq(wp.payments.map(p => [p.amount, p.items]), [[5000 - 100 - 98, 4]]); eq(wi(t1)[0].at(-1), wp.payments[0].belnr); eq(vendor(V4, '20250930'), 0);

  // Take-over at go-live: G/L balances, an old vendor item with its own dates and without withholding, a vendor in debit. Then the monthly receipts.
  run('FB50', '20250402', { bukrs: '1000', budat: '20250401', opening: true, text: 'Take-over', items: [{ hkont: STOCK, shkzg: 'S', wrbtr: 50 }, { hkont: TAKEOVER, shkzg: 'H', wrbtr: 50 }] }); db.update('MBEW', { MATNR: 'M1' }, { SALK3: 850 });
  const old = run('FB60', '20250402', { bukrs: '1000', lifnr: V4, bldat: '20240117', budat: '20250401', zfbdt: '20240120', xblnr: 'OLD-77', opening: true, items: [{ hkont: TAKEOVER, wrbtr: 700 }] }), o1 = db.one('BSIK', { BELNR: old.belnr }); eq([o1.BLDAT, o1.ZFBDT, o1.XBLNR, o1.DMBTR, o1.BUDAT, o1.CPUDT], ['20240117', '20240120', 'OLD-77', 700, '20250401', '20250402']); eq(wi(old), []);
  run('FB65', '20250402', { bukrs: '1000', lifnr: V4, bldat: '20240220', budat: '20250401', xblnr: 'OLD-78', opening: true, items: [{ hkont: TAKEOVER, wrbtr: 900 }] }); eq([bal(TAKEOVER), vendor(V4, '20250430')], [-250, 200]); eq(rep.openItems(db, { bukrs: '1000', date: '20250430' }).filter(i => i.lifnr === V4).map(i => [i.amount, i.due]), [[900, '20240220'], [-700, '20240219']]);

  // Late entry: every handler posts into the old period, with the real entry date.
  const late = (t, p) => { const n = db.query('SELECT MAX(rowid) n FROM BKPF')[0].n, r = run(t, '20251104', p), docs = db.query('SELECT * FROM BKPF WHERE rowid>?', n); assert.ok(docs.length, t); for (const d of docs) eq([d.BUDAT, d.CPUDT, d.MONAT, d.GJAHR], ['20251030', '20251104', '07', '2025'], t); return r; }, day = '20251030', x = { ...inv, lifnr: V2, bldat: '20250901', budat: day };
  late('FB50', { bukrs: '1000', budat: day, blart: 'SA', text: 'Customer receipts', items: [{ hkont: BANK, shkzg: 'S', wrbtr: 60 }, { hkont: REVENUE, shkzg: 'H', wrbtr: 60 }] }); const l1 = late('FB60', { ...x, xblnr: 'N-1' }), l2 = late('FB60', { ...x, xblnr: 'N-2' }), l3 = late('FB60', { ...x, xblnr: 'N-3' }); late('FB08', { bukrs: '1000', belnr: l1.belnr, gjahr: '2025', budat: day, stgrd: '01' }); const l4 = late('FB65', { ...x, xblnr: 'N-4' });
  late('F-44', { bukrs: '1000', lifnr: V2, budat: day, items: [{ belnr: l3.belnr, gjahr: '2025' }, { belnr: l4.belnr, gjahr: '2025' }] }); late('F-53', { bukrs: '1000', lifnr: V2, budat: day, items: [{ belnr: l2.belnr, gjahr: '2025' }] }); late('FB60', { ...x, xblnr: 'N-5' }); eq(late('F110', { laufi: 'RUN4', budat: day, nedat: '20251106', bukrs: ['1000'], lifnr: V2 }).payments.length, 1);
  assert.ok(late('FF_5', { bukrs: '1000', budat: day }).documents.length >= 2); run('GR', '20251104', { nr: '5000000003', pos: '00010', v: 40, budat: day }); run('IR', '20251104', { nr: '5100000003', pos: '00010', v: 40, budat: day }); eq(late('F.13', { bukrs: '1000', budat: day }).cleared, 2); db.update('MBEW', { MATNR: 'M1' }, { SALK3: 890 });
  const cleared = db.one('BSEG', { BELNR: l2.belnr, BUZEI: 1 }); eq([cleared.AUGDT, cleared.AUGCP], [day, '20251104']); eq(vendor(V2, '20251031'), 0);

  // Year end. The late posting after the carryforward must also reach the new opening balances.
  run('FB50', '20250901', { bukrs: '1000', budat: '20250901', items: [{ hkont: BANK, shkzg: 'S', wrbtr: 5000 }, { hkont: REVENUE, shkzg: 'H', wrbtr: 5000 }] });
  refuse('OB52', '20260401', { bukrs: '1000', from: '2026001', to: '2025012' }, 'F5275'); run('OB52', '20260401', { bukrs: '1000', from: '2025012', to: '2026012' }); eq(['01', '01', '02'].map(monat => run('MMPV', '20260401', { bukrs: '1000', gjahr: '2025', monat }).moved), [true, false, true]); for (let m = 3; m <= 13; m++) run('MMPV', '20260401', { bukrs: '1000', gjahr: m > 12 ? '2026' : '2025', monat: (m - 1) % 12 + 1 }); refuse('MMPV', '20260402', { bukrs: '1000', gjahr: '2026', monat: '03' }, 'M7053'); eq(db.select('MARV', {}).map(m => [m.LFGJA, m.LFMON, m.VMGJA, m.VMMON, m.VJGJA, m.VJMON]), [['2026', '01', '2025', '12', '2025', '12']]);
  const profit = -Number([OFFICE, DISC, EXCH, REVENUE].reduce((s, k) => s + bal(k), 0).toFixed(2)), bank25 = bal(BANK);
  run('F.16', '20260401', { bukrs: '1000', gjahr: '2026' }); run('F.07', '20260401', { bukrs: '1000', gjahr: '2026' }); eq([bal(BANK, '2026'), bal(OFFICE, '2026'), bal(RETAINED, '2026'), db.one('LFC1', { LIFNR: V1, GJAHR: '2026' }).UMSAV], [bank25, 0, -profit, -540]);
  run('FB50', '20260403', { ...two(EQUITY, '20260403', 70, 70) }); run('FB60', '20260405', { ...inv, xblnr: 'L-1', bldat: '20260331', budat: '20260331' }); eq([Number((bal(RETAINED, '2026') + profit).toFixed(2)), db.one('LFC1', { LIFNR: V1, GJAHR: '2026' }).UMSAV], [1000, -1720]);
  for (const gjahr of ['2025', '2026']) for (const monat of ['03', '12']) eq(rep.trialBalance(db, { bukrs: '1000', gjahr, monat }), rep.trialBalanceFromLines(db, { bukrs: '1000', gjahr, monat }));
  eq(vendor(V1, '20260430'), -1720); const before = dump(db); run('F.16', '20260406', { bukrs: '1000', gjahr: '2026' }); run('F.07', '20260406', { bukrs: '1000', gjahr: '2026' }); assert.equal(dump(db), before, 'carryforward can be repeated');

  // The books agree. Then break one thing at a time: each must be found, and the repair must make it clean again.
  eq(rep.reconcile(db), []);
  const found = (sql, ...checks) => { db.sql.exec('BEGIN'); db.sql.exec(sql); const got = new Set(rep.reconcile(db).map(x => x.check)); db.sql.exec('ROLLBACK'); for (const x of checks) assert.ok(got.has(x), `${sql}\n  should be found by ${x}, found by ${[...got]}`); };
  const at = d => `BELNR='${d.belnr}' AND GJAHR='${d.gjahr}'`;
  found(`UPDATE BSEG SET DMBTR=DMBTR+1 WHERE ${at(i1)} AND BUZEI='002'`, 'DOCUMENT_BALANCE', 'LINES_VS_GLT0', 'BSIS_VS_LINES'); found(`DELETE FROM BSEG WHERE ${at(i1)}`, 'HEADER_WITHOUT_LINES', 'LINES_VS_GLT0'); found(`DELETE FROM BKPF WHERE ${at(i1)}`, 'LINES_WITHOUT_HEADER');
  found(`UPDATE GLT0 SET HSL01=HSL01+5 WHERE RACCT='${REC}' AND DRCRK='H' AND RYEAR='2025'`, 'LINES_VS_GLT0', 'LEDGER_VS_SUBLEDGER', 'CARRYFORWARD_GL'); found(`UPDATE LFC1 SET UM01H=UM01H+5 WHERE LIFNR='${V1}'`, 'LINES_VS_LFC1', 'CARRYFORWARD_VENDOR'); found(`UPDATE GLT0 SET HSLVT=HSLVT+1 WHERE RACCT='${BANK}' AND RYEAR='2026' AND DRCRK='S'`, 'CARRYFORWARD_GL'); found(`UPDATE GLT0 SET HSLVT=0`, 'CARRYFORWARD_GL');
  found(`DELETE FROM BSIK WHERE LIFNR='${V1}'`, 'LINES_NOT_IN_BSIK_BSAK', 'LEDGER_VS_SUBLEDGER'); found(`UPDATE BSAK SET DMBTR=DMBTR-1 WHERE ${at(i4)}`, 'BSAK_VS_LINES', 'CLEARING_BALANCE'); found(`UPDATE BSAS SET AUGBL='0199999999' WHERE HKONT='${GRIR}'`, 'BSAS_VS_LINES', 'CLEARING_WITHOUT_DOCUMENT'); found(`UPDATE BKPF SET STBLG='' WHERE ${at(r3)}`, 'REVERSAL_LINK');
  found(`DELETE FROM BSET WHERE ${at(i1)}`, 'TAX_LINES_VS_BSET'); found(`DELETE FROM MKPF WHERE MBLNR='5000000001'`, 'ORIGIN_MISSING', 'PO_HISTORY_WITHOUT_DOCUMENT'); found(`UPDATE BKPF SET AWKEY='51000000992025' WHERE AWTYP='RMRP'`, 'ORIGIN_MISSING', 'INVOICE_WITHOUT_ACCOUNTING'); found(`UPDATE BKPF SET AWKEY='50000000992025' WHERE AWTYP='MKPF'`, 'MATERIAL_DOC_WITHOUT_ACCOUNTING');
  found(`DELETE FROM EKPO WHERE EBELP='00020'`, 'LINE_WITHOUT_PO_ITEM'); found(`UPDATE MBEW SET SALK3=SALK3-10`, 'STOCK_VS_LEDGER'); found(`UPDATE EKBE SET AREWR=1 WHERE BELNR='5000000002'`, 'GRIR_VS_PO_HISTORY'); found(`UPDATE REGUH SET VBLNR='2099999999' WHERE LIFNR='${V1}'`, 'PAYMENT_WITHOUT_DOCUMENT');
  found(`DELETE FROM COEP WHERE BELNR='0000000001'`, 'COST_LINES_VS_COEP'); found(`UPDATE COEP SET WOGBTR=1 WHERE BELNR='0000000001'`, 'COST_LINES_VS_COEP'); found(`UPDATE WITH_ITEM SET WT_QBSHH=-21 WHERE ${at(t1)}`, 'WITHHOLDING_VS_LINES');
  eq(rep.reconcile(db), []); sys.close();
  goLive();
}
// A system with a past: balances posted into the last period of the old year and carried forward give real opening balances.
function goLive() {
  const sys = fixture(), { db } = sys, run = (t, p, date = '20250402') => { const r = sys.run(t, { user: 'MIGRATION', date }, p); assert.ok(r.ok, `${t}: ${r.message}`); return r.result; };
  run('OB52', { bukrs: '1000', from: '2024012', to: '2025012' }); const v = run('FK01', { ktokk: 'KRED', lfa1: { name1: 'Old Vendor', land1: 'IN' }, lfb1: { bukrs: '1000', akont: REC, zterm: 'Z030', zwels: 'T' } }).lifnr, day = { bukrs: '1000', budat: '20250331', opening: true };
  run('FB50', { ...day, items: [{ hkont: BANK, shkzg: 'S', wrbtr: 9000 }, { hkont: EQUITY, shkzg: 'H', wrbtr: 7000 }, { hkont: TAKEOVER, shkzg: 'H', wrbtr: 2000 }] }); run('FB60', { ...day, lifnr: v, bldat: '20241105', xblnr: 'OLD-1', items: [{ hkont: TAKEOVER, wrbtr: 2000 }] });
  run('F.16', { bukrs: '1000', gjahr: '2025' }); run('F.07', { bukrs: '1000', gjahr: '2025' });
  eq(rep.trialBalance(db, { bukrs: '1000', gjahr: '2025' }).map(r => [r.hkont, r.opening, r.balance]), [[EQUITY, -7000, -7000], [BANK, 9000, 9000], [REC, -2000, -2000]]); eq(db.one('LFC1', { LIFNR: v, GJAHR: '2025' }).UMSAV, -2000); eq(rep.reconcile(db), []);
  // Now the first document is archived. Only after the archive run is that in order, and wrong totals are still found: before the cut-off when the month does not balance, after it on every account.
  const doc = db.select('BSEG', { HKONT: EQUITY })[0].BELNR, checks = () => [...new Set(rep.reconcile(db).map(x => x.check))]; for (const t of ['BKPF', 'BSEG', 'BSIS']) db.delete(t, { BUKRS: '1000', BELNR: doc }); eq(checks(), ['LINES_VS_GLT0']); run('SARA', { object: 'FI_DOCUMNT', comments: '1000 to 31.03.2025', files: [[1, 5000]] }); eq(checks(), []);
  run('FB50', { bukrs: '1000', budat: '20250402', items: [{ hkont: BANK, shkzg: 'S', wrbtr: 50 }, { hkont: EQUITY, shkzg: 'H', wrbtr: 50 }] }); const wrong = (field, hkont, side, v) => { db.sql.exec(`UPDATE GLT0 SET ${field}=${field}+${v} WHERE RACCT='${hkont}' AND DRCRK='${side}' AND RYEAR='${field === 'HSL01' ? 2025 : 2024}'`); const x = checks(); db.sql.exec(`UPDATE GLT0 SET ${field}=${field}-${v} WHERE RACCT='${hkont}' AND DRCRK='${side}' AND RYEAR='${field === 'HSL01' ? 2025 : 2024}'`); return x; };
  assert.ok(wrong('HSL01', BANK, 'S', 5).includes('LINES_VS_GLT0')); assert.ok(wrong('HSL12', BANK, 'S', 5).includes('LEDGER_BALANCE')); assert.ok(wrong('HSL12', REC, 'H', 5).includes('LINES_VS_GLT0')); eq(checks(), []); sys.close();
}
// Everything in the tables that a refused transaction could have touched, number ranges included.
function dump(db) { return JSON.stringify(['NRIV', 'BKPF', 'BSEG', 'BSET', 'BSIK', 'BSAK', 'BSIS', 'BSAS', 'GLT0', 'LFC1', 'LFA1', 'LFB1', 'LFBK', 'CDHDR', 'CDPOS', 'REGUH', 'REGUP', 'WITH_ITEM', 'COBK', 'COEP', 'T001B', 'MARV'].map(t => db.query(`SELECT * FROM ${t}`))); }

if (process.argv[1] === import.meta.filename) { const t = Date.now(); check(); console.log(`Finance check passed in ${Date.now() - t} ms`); }
