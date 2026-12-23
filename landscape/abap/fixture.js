// A very small ECC database for testing the ABAP programs and postHistory. It is not the simulated company.
import { rmSync } from 'node:fs';
import { Ecc, Ctx } from '../../core/system.js';
import { addDays, pad, fiscal, r2 } from '../../core/util.js';
import { ACC } from '../../setup/company.js';
import { post, clear } from '../../modules/fi-post.js';

export function fixture(path, { receipts = 40 } = {}) {
  rmSync(path, { force: true }); const sys = new Ecc(path, { create: true, seed: 'fixture', truth: [] }), { db } = sys, ins = (t, r) => db.insert(t, r); db.sql.exec('BEGIN');
  ins('T001', { BUKRS: '1000', BUTXT: 'Fixture Pumps', WAERS: 'INR', KTOPL: 'RPCA', LAND1: 'IN', PERIV: 'V3' });
  for (const [w, n] of [['1010', 'Test factory'], ['1020', 'Test depot']]) { ins('T001W', { WERKS: w, NAME1: n, BWKEY: w }); ins('T001K', { BWKEY: w, BUKRS: '1000' }); }
  for (const [b, n] of [['WE', '50'], ['RE', '51'], ['ZP', '20'], ['SA', '01'], ['WA', '49'], ['KR', '19']]) ins('T003', { BLART: b, NUMKR: n });
  for (const y of ['2024', '2025', '2026', '2027']) { for (const n of ['01', '19', '20', '49', '50', '51']) ins('NRIV', { OBJECT: 'RF_BELEG', SUBOBJECT: '1000', NRRANGENR: n, TOYEAR: y, FROMNUMBER: n + '00000000', TONUMBER: n + '99999999' }); }
  ins('NRIV', { OBJECT: 'EDIDOC', NRRANGENR: '01', TOYEAR: '0000', FROMNUMBER: '0000000000000001', TONUMBER: '9999999999999999' });
  ins('T001B', { RRCTY: '0', BUKRS: '1000', MKOAR: '+', FRYE1: '2024', FRPE1: '001', TOYE1: '2027', TOPE1: '012' });
  for (const a of ['bankOut', 'vendor', 'grir', 'rawStock', 'cgst', 'sgst', 'tds', 'rawUse', 'priceDiff']) { ins('SKA1', { KTOPL: 'RPCA', SAKNR: ACC[a], XBILK: a === 'rawUse' || a === 'priceDiff' ? '' : 'X' }); ins('SKB1', { BUKRS: '1000', SAKNR: ACC[a], WAERS: 'INR', MITKZ: a === 'vendor' ? 'K' : '', XOPVW: a === 'grir' ? 'X' : '', XKRES: 'X' }); ins('SKAT', { SPRAS: 'E', KTOPL: 'RPCA', SAKNR: ACC[a], TXT20: a }); }
  const vendors = ['0000100001', '0000100002', '0000100003'], mats = ['000000000000001001', '000000000000001002', '000000000000001003'];
  vendors.forEach((v, i) => { ins('LFA1', { LIFNR: v, NAME1: ['Alpha Castings', 'Beta Bearings', 'Gamma Seals'][i], LAND1: 'IN', ORT01: 'Pune', KTOKK: 'KRED', STCD3: '27ABCDE1234F1Z' + i }); ins('LFB1', { LIFNR: v, BUKRS: '1000', AKONT: ACC.vendor, ZTERM: '0030' }); ins('LFM1', { LIFNR: v, EKORG: '1000', WAERS: 'INR' }); });
  mats.forEach((m, i) => { ins('MARA', { MATNR: m, MTART: 'ROH', MATKL: '00' + (i + 1), MEINS: 'EA' }); ins('MAKT', { MATNR: m, SPRAS: 'E', MAKTX: ['Casting', 'Bearing', 'Seal ring'][i] }); ins('T023T', { SPRAS: 'E', MATKL: '00' + (i + 1), WGBEZ: ['Castings', 'Bearings', 'Seals'][i] }); for (const w of ['1010', '1020']) { ins('MARC', { MATNR: m, WERKS: w, DISPO: '001' }); ins('MARD', { MATNR: m, WERKS: w, LGORT: '0001', LABST: i === 2 ? 5 : 100 }); ins('MBEW', { MATNR: m, BWKEY: w, BKLAS: '3000', VPRSV: 'V', VERPR: 100, STPRS: 0, PEINH: 1, LBKUM: 100, SALK3: 10000 }); } });
  ins('T685T', { SPRAS: 'E', KVEWE: 'A', KAPPL: 'M', KSCHL: 'PB00', VTEXT: 'Gross price' }); ins('T685T', { SPRAS: 'E', KVEWE: 'A', KAPPL: 'M', KSCHL: 'FRB1', VTEXT: 'Freight' });
  const inv = []; let k = 0;
  for (let i = 0; i < receipts; i++) {
    const ebeln = String(4500000001 + i), v = vendors[i % 3], m = mats[i % 3], w = i % 4 ? '1010' : '1020', bedat = addDays('20260115', Math.floor(i * 300 / receipts)), qty = 50 + i % 20, price = 100 + (i % 7) * 4, knumv = pad(i + 1, 10), wms = w === '1010' ? 'WMSUSER' : 'WHCLERK';
    ins('EKKO', { EBELN: ebeln, BUKRS: '1000', BSTYP: 'F', BSART: 'NB', LIFNR: v, EKORG: '1000', EKGRP: '00' + (1 + i % 4), WAERS: 'INR', WKURS: 1, BEDAT: bedat, KNUMV: knumv, FRGKE: i % 9 === 8 ? 'B' : 'R', AEDAT: bedat, ERNAM: 'BUYER1', ZTERM: '0030' });
    ins('EKPO', { EBELN: ebeln, EBELP: '00010', MATNR: m, TXZ01: 'Item ' + i, WERKS: w, BUKRS: '1000', MATKL: '00' + (i % 3 + 1), MENGE: qty, MEINS: 'EA', NETPR: price, PEINH: 1, NETWR: qty * price, WEPOS: 'X', REPOS: 'X', WEBRE: 'X' });
    ins('EKET', { EBELN: ebeln, EBELP: '00010', ETENR: '0001', EINDT: addDays(bedat, 10), MENGE: qty });
    ins('KONV', { KNUMV: knumv, KPOSN: '000010', STUNR: '001', ZAEHK: '01', KAPPL: 'M', KSCHL: 'PB00', KBETR: price, KPEIN: 1, KMEIN: 'EA', WAERS: 'INR', KWERT: qty * price }); ins('KONV', { KNUMV: knumv, KPOSN: '000010', STUNR: '020', ZAEHK: '01', KAPPL: 'M', KSCHL: 'FRB1', KBETR: 50, KPEIN: 1, WAERS: 'INR', KWERT: 50 });
    if (i % 5 === 4) continue; // not delivered
    const part = i % 7 === 6 ? 20 : qty, budat = addDays(bedat, 8 + i % 9), mblnr = String(5000000001 + k++), mjahr = budat.slice(0, 4), val = r2(part * price), tax = r2(val * .09), ctx = new Ctx(sys, 'MIGO', wms, budat, '101500'), xblnr = 'DC' + pad(i + 1, 6);
    ins('MKPF', { MBLNR: mblnr, MJAHR: mjahr, VGART: 'WE', BLART: 'WE', BLDAT: budat, BUDAT: budat, CPUDT: budat, CPUTM: '101500', USNAM: wms, TCODE: 'MIGO', XBLNR: xblnr }); ins('MSEG', { MBLNR: mblnr, MJAHR: mjahr, ZEILE: '0001', BWART: '101', MATNR: m, WERKS: w, LGORT: '0001', LIFNR: v, SHKZG: 'S', WAERS: 'INR', DMBTR: val, MENGE: part, MEINS: 'EA', ERFMG: part, ERFME: 'EA', EBELN: ebeln, EBELP: '00010', BUKRS: '1000' });
    const ref = { EBELN: ebeln, EBELP: '00010', ZEKKN: '00', BUZEI: '0001', WAERS: 'INR', BLDAT: budat, MATNR: m, WERKS: w };
    ins('EKBE', { ...ref, VGABE: '1', GJAHR: mjahr, BELNR: mblnr, BEWTP: 'E', BWART: '101', BUDAT: budat, MENGE: part, DMBTR: val, WRBTR: val, SHKZG: 'S', XBLNR: xblnr, LFGJA: mjahr, LFBNR: mblnr, LFPOS: '0001', CPUDT: budat });
    post(ctx, { bukrs: '1000', blart: 'WE', bldat: budat, budat, awtyp: 'MKPF', awkey: mblnr + mjahr, xblnr, lines: [{ bschl: '89', shkzg: 'S', koart: 'S', hkont: ACC.rawStock, wrbtr: val, matnr: m, werks: w }, { bschl: '96', shkzg: 'H', koart: 'S', hkont: ACC.grir, wrbtr: val, ebeln, ebelp: '00010', matnr: m, werks: w }] });
    if (i % 8 === 7) continue; // no invoice yet
    const ib = addDays(budat, 4), bill = 'INV' + pad(i % 11 === 10 ? i - 1 : i, 5), gross = r2(val + 2 * tax);
    const d = post(ctx, { bukrs: '1000', blart: 'RE', bldat: ib, budat: ib, xblnr: bill, awtyp: 'RMRP', awkey: String(5100000001 + i) + fiscal(ib).gjahr, lines: [{ bschl: '31', shkzg: 'H', koart: 'K', lifnr: v, wrbtr: gross, zfbdt: ib, zbd1t: 30, zterm: '0030' }, { bschl: '86', shkzg: 'S', koart: 'S', hkont: ACC.grir, wrbtr: val, ebeln, ebelp: '00010', mwskz: 'G1', matnr: m, werks: w }, { bschl: '40', shkzg: 'S', koart: 'S', hkont: ACC.cgst, wrbtr: tax, mwskz: 'G1' }, { bschl: '40', shkzg: 'S', koart: 'S', hkont: ACC.sgst, wrbtr: tax, mwskz: 'G1' }], taxes: [{ mwskz: 'G1', hkont: ACC.cgst, shkzg: 'S', hwbas: val, hwste: tax, ktosl: 'JIC', kschl: 'JICG', kbetr: 90 }, { mwskz: 'G1', hkont: ACC.sgst, shkzg: 'S', hwbas: val, hwste: tax, ktosl: 'JIS', kschl: 'JISG', kbetr: 90 }] });
    ins('EKBE', { ...ref, VGABE: '2', GJAHR: d.gjahr, BELNR: String(5100000001 + i), BEWTP: 'Q', BUDAT: ib, MENGE: part, DMBTR: val, WRBTR: val, SHKZG: 'S', XBLNR: bill, LFGJA: mjahr, LFBNR: mblnr, LFPOS: '0001', CPUDT: ib }); ins('RBKP', { BELNR: String(5100000001 + i), GJAHR: d.gjahr, BLART: 'RE', BLDAT: ib, BUDAT: ib, CPUDT: ib, USNAM: 'APCLERK', TCODE: 'MIRO', XBLNR: bill, BUKRS: '1000', LIFNR: v, WAERS: 'INR', RMWWR: gross, VGART: 'RD' });
    if (i % 3 === 0) inv.push({ v, d, gross, ib, bill, tds: r2(val * .02) });
  }
  for (const x of inv) {
    const pd = addDays(x.ib, 32), ctx = new Ctx(sys, 'F110', 'BATCHUSER', pd, '180000'); if (pd > '20261130') continue; const p = post(ctx, { bukrs: '1000', blart: 'ZP', bldat: pd, budat: pd, lines: [{ bschl: '25', shkzg: 'S', koart: 'K', lifnr: x.v, wrbtr: x.gross }, { bschl: '50', shkzg: 'H', koart: 'S', hkont: ACC.bankOut, wrbtr: r2(x.gross - x.tds) }, { bschl: '50', shkzg: 'H', koart: 'S', hkont: ACC.tds, wrbtr: x.tds, zuonr: x.v, sgtxt: 'TDS 194Q ' + x.v, LIFNR: x.v }] });
    clear(ctx, [{ table: 'BSIK', bukrs: '1000', belnr: x.d.belnr, gjahr: x.d.gjahr, buzei: '001' }, { table: 'BSIK', bukrs: '1000', belnr: p.belnr, gjahr: p.gjahr, buzei: '001' }], { augbl: p.belnr, augdt: pd });
    const id = { LAUFD: pd, LAUFI: 'RUN1', XVORL: '', ZBUKR: '1000', LIFNR: x.v, KUNNR: '', EMPFG: '', VBLNR: p.belnr }; if (!db.one('REGUH', id)) { ins('REGUH', { ...id, WAERS: 'INR', ZNME1: 'Vendor ' + x.v, ZALDT: pd, RZAWE: 'T', HBKID: 'BANK1', RBETR: -r2(x.gross - x.tds), RWBTR: -r2(x.gross - x.tds), ZBNKL: 'TEST0000001', ZBNKN: '00110022' }); ins('REGUP', { ...id, BUKRS: '1000', BELNR: x.d.belnr, GJAHR: x.d.gjahr, BUZEI: '001', XBLNR: x.bill, BLART: 'RE', BLDAT: x.ib, SHKZG: 'H', DMBTR: x.gross, WRBTR: x.gross, WAERS: 'INR' }); }
  }
  for (let i = 0; i < 6; i++) ins('EBAN', { BANFN: pad(10000001 + i, 10), BNFPO: '00010', BSART: 'NB', EKGRP: '001', ERNAM: 'PLANNER', TXZ01: 'Need ' + i, MATNR: mats[i % 3], WERKS: '1010', MENGE: 10 + i, MEINS: 'EA', BADAT: '20261101', LFDAT: addDays('20261125', i), PREIS: 100, PEINH: 1, EBELN: i > 3 ? '4500000001' : '' });
  ins('CDHDR', { OBJECTCLAS: 'EINKBELEG', OBJECTID: '4500000003', CHANGENR: '0000000001', USERNAME: 'BUYER1', UDATE: '20260601', UTIME: '120000', TCODE: 'ME22N', CHANGE_IND: 'U' }); ins('CDPOS', { OBJECTCLAS: 'EINKBELEG', OBJECTID: '4500000003', CHANGENR: '0000000001', TABNAME: 'EKPO', TABKEY: '800450000000300010', FNAME: 'NETPR', CHNGIND: 'U', VALUE_NEW: '         112.00', VALUE_OLD: '         100.00' });
  ins('USR02', { BNAME: 'BUYER1', USTYP: 'A', CLASS: 'PURCHASE', TRDAT: '20260110', ERDAT: '20200101', GLTGB: '99991231' }); ins('USR02', { BNAME: 'APCLERK', USTYP: 'A', TRDAT: '20261128', ERDAT: '20200101' });
  db.sql.exec('COMMIT'); return sys;
}
