// Reverse charge: GST that the receiver of a service owes the state himself. In India that is so for services bought abroad, for transport by a goods transport agency that doesn't
// charge the tax, and for lawyers. The bill shows no tax. Our tax code posts it twice: as tax we owe, and as input tax we may use once the owed tax has been paid in cash.
// Condition types JICR, JISR, JIIR and account keys JRC, JRS, JRI are those of SAP's GST notes for the procedure TAXINN.
import { addDays, pad, r2, sum, weekday } from '../../core/util.js';
import { ACC } from '../../setup/company.js';
import { homeState, homeTax } from '../../modules/fi-gst.js';
import { acc, glAccount, lines, put, range } from '../kit.js';
import { A } from './setup.js';

const E = { SPRAS: 'E' }, INDIA = ['1000', '2000'];
// Input tax that waits for the payment, and tax owed: central, state, integrated
export const WAITING = [154013, 154014, 154015].map(acc), OWED = [175013, 175014, 175015].map(acc), INPUT = [ACC.cgst, ACC.sgst, ACC.igst];
const KEYS = [['JICG', 'JICR', 'JIC', 'JRC', 'IN: CGST Rev. Charge', 125, 'IN: RCM CGST', 'CGST'], ['JISG', 'JISR', 'JIS', 'JRS', 'IN: SGST Rev. Charge', 135, 'IN: RCM SGST', 'SGST'], ['JIIG', 'JIIR', 'JII', 'JRI', 'IN: IGST Rev. Charge', 145, 'IN: RCM IGST', 'IGST']];
// tax code|text|rate of CGST and SGST each, or of IGST|2 in two halves, 1 in one
const CODES = lines(`R1|RCM 18% (CGST 9% + SGST 9%), tax owed by us|90|2
R2|RCM 18% (IGST 18%), tax owed by us|180|1
R3|RCM 5% goods transport (CGST 2.5% + SGST 2.5%)|25|2
R4|RCM 5% goods transport (IGST 5%)|50|1`);
export const ABROAD = 'R2';
// The tax code for a service under reverse charge from a supplier at home. what: road (goods transport) or law
export const codeAtHome = (db, lifnr, bukrs, what) => homeTax(db, lifnr, bukrs) === 'G1' ? what === 'road' ? 'R3' : 'R1' : what === 'road' ? 'R4' : 'R2';
// Service codes of the bills, with the text of the Indian tariff
const SAC = lines(`998212|Legal advisory and representation services, other fields of law
998331|Engineering advisory services
998346|Technical testing and analysis services
998431|On-line text based information, such as books and databases
998596|Events, exhibitions, conventions and trade shows
997331|Licensing services for the right to use computer software`);

export function customizing(sys) {
  const { db } = sys, ins = (t, ...rows) => put(sys, t, ...rows), by = 'BATCHUSER', day = '20170628', near = INDIA.some(b => homeState(db, b) === '13');
  for (const [i, [, cond, , key, text, step, keyText, tax]] of KEYS.entries()) {
    ins('T685', { KVEWE: 'A', KAPPL: 'TX', KSCHL: cond, KOZGF: 'JTAX' }); ins('T685T', { ...E, KVEWE: 'A', KAPPL: 'TX', KSCHL: cond, VTEXT: text.slice(0, 20) }); ins('T685A', { KAPPL: 'TX', KSCHL: cond, KRECH: 'A', KOAID: 'D', KNEGA: 'X' });
    ins('T683S', { KVEWE: 'A', KAPPL: 'TX', KALSM: 'TAXINN', STUNR: step, ZAEHK: 0, KSCHL: cond, STUNB: 100, KVSL1: key }); ins('T687', { KAPPL: 'TX', KVSL1: key }); ins('T687T', { ...E, KAPPL: 'TX', KVSL1: key, VTEXT: keyText }); ins('T007B', { KTOSL: key, STGRP: '1', STBKZ: '2' });
    for (const [nr, t, mwskz] of [[WAITING[i], `Input ${tax} reverse charge, tax not paid yet`, '<'], [OWED[i], `${tax} owed under reverse charge`, '>']]) { for (const bukrs of INDIA) glAccount(sys, { saknr: +nr, text: t, type: 'B', open: true, mwskz, by, on: day, bukrs }); db.update('SKB1', { SAKNR: nr }, { XSALH: 'X' }); } // kept in rupees whatever the currency of the bill
  }
  let n = +db.one('NRIV', { OBJECT: 'KONH', NRRANGENR: '01' }).NRLEVEL;
  for (const [k, text, rate, halves] of CODES) {
    if (halves === '2' && !near) continue; // our transporters and lawyers sit in Maharashtra and around
    ins('T007A', { KALSM: 'TAXINN', MWSKZ: k, MWART: 'V' }); ins('T007S', { ...E, KALSM: 'TAXINN', MWSKZ: k, TEXT1: text });
    KEYS.forEach(([own, back, ownKey, backKey], i) => { if (halves === '2' ? i === 2 : i < 2) return;
      ins('T030K', { KTOPL: 'RPCA', KTOSL: ownKey, MWSKZ: k, KONTS: WAITING[i], KONTH: WAITING[i] }, { KTOPL: 'RPCA', KTOSL: backKey, MWSKZ: k, KONTS: OWED[i], KONTH: OWED[i] });
      for (const [KSCHL, KBETR] of [[own, +rate], [back, -rate]]) { const KNUMH = pad(++n, 10); db.insert('KONH', { KNUMH, ERNAM: by, ERDAT: day, KVEWE: 'A', KOTABNR: 3, KAPPL: 'TX', KSCHL, VAKEY: 'TAXINNIN' + k, DATAB: '20170701', DATBI: '99991231' }); db.insert('KONP', { KNUMH, KOPOS: 1, KAPPL: 'TX', KSCHL, STFKZ: 'A', KRECH: 'A', KBETR, KONWA: '%', MWSK1: k }); ins('A003', { KAPPL: 'TX', KSCHL, ALAND: 'IN', MWSKZ: k, KNUMH }); } });
  }
  db.update('NRIV', { OBJECT: 'KONH', NRRANGENR: '01' }, { NRLEVEL: pad(n, 20) });
  for (const [STEUC, TEXT1] of SAC) { ins('T604F', { LAND1: 'IN', STEUC }); ins('T604N', { ...E, LAND1: 'IN', STEUC, TEXT1: TEXT1.slice(0, 60) }); }
}

// ---------- The two years ----------
const TOWNS = [['Pune', '4110', '13', '27', '020'], ['Satara', '4150', '13', '27', '02162'], ['Nashik', '4220', '13', '27', '0253'], ['Belgaum', '5900', '10', '29', '0831'], ['Surat', '3950', '06', '24', '0261']];
const FOREIGN = [
  { key: 'lab', names: ['Normtest Prueflabor GmbH', 'Hansa Werkstoffpruefung GmbH'], land: 'DE', ort: 'Hamburg', plz: '20457', street: 'Brooktorkai 11', tel: '+49 40 3007 114', waers: 'EUR' },
  { key: 'software', names: ['Cadenza Modelling Software Inc', 'Bluegrain Design Software Inc'], land: 'US', ort: 'Columbus', plz: '43215', street: '88 East Broad Street', tel: '+1 614 555 0142', waers: 'USD' },
  { key: 'study', names: ['Studio Idraulica Moretti Srl', 'Studio Tecnico Ferrante Srl'], land: 'IT', ort: 'Brescia', plz: '25121', street: 'Via San Faustino 31', tel: '+39 030 377 210', waers: 'EUR' },
  { key: 'fair', names: ['Messebau Hansen GmbH', 'Rheinland Messeservice GmbH'], land: 'DE', ort: 'Duesseldorf', plz: '40474', street: 'Stockumer Kirchstrasse 61', tel: '+49 211 456 0190', waers: 'EUR' }];
const ROAD = ['Shivneri Goods Carriers', 'Tuljai Roadlines', 'Panhala Transport Company', 'Girnar Lorry Service', 'Koyna Goods Transport', 'Bhimashankar Roadlines'], LAW = ['Deshmukh Law Chambers', 'Nyayasetu Legal Associates', 'Kale and Gokhale Advocates', 'Vidhi Mitra Legal'];
const ROUTES = ['Pune to Mumbai port', 'Pune to Surat', 'Castings from Kolhapur', 'Crates to Chennai', 'Return load from Nagpur', 'Bar stock from Jalna'], CASES = ['Opinion on supply contract', 'Labour court, hearing', 'Recovery notice to customer', 'Lease deed, draft', 'Arbitration, two sittings', 'Trade mark reply'];
const LETTERS = 'ABCDEFGHJKLMNPRSTUVWXYZ';

export function history(h) {
  const { sys, c, q, last, U, run } = h, { db } = sys, r = sys.rng.fork('finance/reverse charge'), clock = (a, b) => `${pad(r.int(a, b), 2)}${pad(r.int(0, 59), 2)}${pad(r.int(0, 59), 2)}`, work = d => { while (h.off(d) || weekday(d) === 6) d = addDays(d, 1); return d; };
  const at = (d, a, b, fn) => { if (d <= last) q.push(d, clock(a, b), fn); }, later = (t, min) => { const n = Math.min(1439, +t.slice(0, 2) * 60 + +t.slice(2, 4) + min); return pad(Math.floor(n / 60), 2) + pad(n % 60, 2) + t.slice(4); }, ap = () => { const l = U.ap; return r.weighted(l.map((u, i) => [u, 1 / (i + 1.4)])); };
  const cost = Object.fromEntries(INDIA.map(b => [b, r.shuffle(sys.master.costCentres.filter(k => (k.bukrs || '1000') === b)).map(k => k.kostl)])), centre = b => r.pick(cost[b]);
  // A supplier, made with FK01 by the master data team in the first weeks
  const supplier = (day, x) => {
    const v = { ...x }; at(work(addDays(c.start, day)), 10, 12, e => {
      const user = U.masterData[0], abroad = v.land !== 'IN', up = (s, n) => s.toUpperCase().slice(0, n).trim(), [ort, plz, regio, state, dial] = abroad ? [v.ort, v.plz, '', '', ''] : v.town, post = abroad ? plz : plz + pad(r.int(1, 48), 2), street = v.street || `${r.int(1, 180)}, ${r.pick(['Station Road', 'Transport Nagar', 'Court Road', 'Ring Road'])}`, tel = v.tel || `${dial} ${r.int(2000000, 7999999)}`, L = n => Array.from({ length: n }, () => r.pick([...LETTERS])).join('');
      const banks = db.select('BNKA', { BANKS: v.land }, { order: 'BANKL', fields: ['BANKL'] }), x1 = run(e, 'FK01', user, { ktokk: abroad ? 'ZIMP' : 'ZSRV', lfa1: { ANRED: 'Company', NAME1: v.name, ORT01: ort, PSTLZ: post, STRAS: street, LAND1: v.land, REGIO: regio, TELF1: tel, ...(!abroad && { STCD3: `${state}${L(5)}${pad(r.int(1, 9999), 4)}${L(1)}1Z${L(1)}`, STKZU: 'X' }) },
        lfb1: [{ BUKRS: v.bukrs, AKONT: abroad ? ACC.vendorImport : ACC.vendor, ZTERM: v.zterm || 'Z030', ZWELS: abroad ? 'I' : 'T', ZUAWA: '012', REPRF: 'X', FDGRV: abroad ? 'A2' : 'A1', ...(v.wt && { QLAND: 'IN' }) }], lfbk: [{ BANKS: v.land, BANKL: r.pick(banks).BANKL, BANKN: String(r.int(1, 9)) + pad(r.int(0, 999999999), 9), KOINH: v.name, ...(!abroad && { BKONT: '11' }) }],
        ...(v.buy && { lfm1: [{ EKORG: c.ekorg || '1000', WAERS: v.waers, ZTERM: v.zterm || 'Z030', EKGRP: '003' }] }) });
      if (!x1.ok) return; v.lifnr = x1.result.lifnr; if (v.wt) db.insert('LFBW', { LIFNR: v.lifnr, BUKRS: v.bukrs, WITHT: 'J1', WT_SUBJCT: 'X', WT_WITHCD: 'J1', QSREC: 'OT' });
      const z = sys.staff.ctx('FK01', sys.staff.who(user, 'FK01', e.date), e.date, e.time), a = z.number('ADRNR', '01'); z.newAddress(a); z.flushChanges(); db.update('LFA1', { LIFNR: v.lifnr }, { ADRNR: a });
      db.insert('ADRC', { ADDRNUMBER: a, DATE_FROM: '00010101', DATE_TO: '99991231', TITLE: '0003', NAME1: v.name, CITY1: ort, POST_CODE1: post, STREET: street, COUNTRY: v.land, REGION: regio, LANGU: 'E', SORT1: up(v.name.replace(/[^A-Za-z]/g, ''), 10), TEL_NUMBER: tel, ADDR_GROUP: 'BP', MC_NAME1: up(v.name, 25), MC_CITY1: up(ort, 25), MC_STREET: up(street, 25), TIME_ZONE: abroad ? '' : 'INDIA' });
    }); return v;
  };
  const f = Object.fromEntries(FOREIGN.map((x, i) => [x.key, supplier(3 + i * 2, { ...x, name: r.pick(x.names), bukrs: ['study', 'fair'].includes(x.key) ? '2000' : '1000', buy: x.key === 'lab', no: r.int(110, 900) })]));
  const roads = r.shuffle(ROAD).slice(0, 3).map((name, i) => supplier(4 + i, { name, land: 'IN', town: i === 1 ? r.pick(TOWNS.slice(3)) : r.pick(TOWNS.slice(0, 3)), bukrs: i === 1 ? '2000' : '1000', zterm: 'Z015', waers: 'INR', no: r.int(1000, 6000), own: i === 2 })), laws = r.shuffle(LAW).slice(0, 2).map((name, i) => supplier(8 + i, { name, land: 'IN', town: TOWNS[i * 2], bukrs: i ? '2000' : '1000', waers: 'INR', wt: true, no: r.int(10, 90) }));

  // --- The bills: [day, supplier, account, text, service code, amount, kind]. own: this transporter charges the tax himself
  const list = [], add = (d, v, hkont, text, hsn, net, what) => { d = work(d); if (d <= last) list.push({ d, v, hkont, text, hsn, net, what }); }, month = (from, fn) => { for (let d = addDays(c.start, 32).slice(0, 6) + '01', i = 0; d <= last; d = addDays(d, 32).slice(0, 6) + '01', i++) if (i >= from) fn(d, i); };
  const seat = r.int(62, 140) * 10; month(0, (d, i) => { add(addDays(d, r.int(2, 9)), f.software, ACC.services, `Design software, ${d.slice(4, 6)}/${d.slice(0, 4)}`, '997331', seat + (i > 11 ? 80 : 0), 'abroad'); });
  month(0, (d, i) => { if (i % 3 !== 2) add(addDays(d, r.int(8, 25)), f.study, ACC.services, r.pick(['Flow study impeller', 'Vibration analysis, report', 'Drawing check base frame', 'Stress calculation casing']), '998331', r.int(12, 95) * 100, 'abroad'); });
  month(1, (d, i) => { if (i % 2) add(addDays(d, r.int(4, 22)), f.lab, ACC.services, r.pick(['Material test, castings', 'Corrosion test, shafts', 'Type test certificate', 'Seal ring test series']), '998346', r.int(9, 60) * 50, 'order'); });
  month(2, (d, i) => { if (i % 5 === 1) add(addDays(d, r.int(3, 24)), f.fair, A.adverts, r.pick(['Stand at pump fair, Duesseldorf', 'Stand hire and set-up, fair', 'Fair stand, second half']), '998596', r.int(20, 90) * 100, 'fair'); });
  month(0, d => { for (const [v, n] of [[roads[0], 2], [roads[1], 1], [roads[2], 1]]) for (let k = 0; k < n; k++) add(addDays(d, r.int(2 + k * 13, 13 + k * 13)), v, ACC.freight, `Lorry ${r.pick(ROUTES)}`, '996511', r.int(45, 420) * 100, v.own ? 'charged' : 'road'); });
  month(0, (d, i) => { for (const [k, v] of laws.entries()) if (i % 2 === k) add(addDays(d, r.int(3, 24)), v, A.legal, r.pick(CASES), '998212', r.int(8, 90) * 500, 'law'); });
  list.sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
  // Booked without the tax. Some of it is noticed within weeks, taken back and booked again. Some of the input tax is used before the tax is paid.
  const pick = (l, n) => new Set(r.shuffle(l).slice(0, n)), abroad = list.filter(x => ['abroad', 'order'].includes(x.what)), home = list.filter(x => ['road', 'law'].includes(x.what)), share = list.at(-1)?.d >= addDays(c.start, 600) ? 1 : .5, n = (a, b) => Math.ceil(r.int(a, b) * share);
  const free = new Set([...pick(abroad, n(8, 10)), ...pick(home, n(8, 10))]), back = new Set([...pick(abroad.filter(x => !free.has(x) && x.what === 'abroad'), 2), ...pick(home.filter(x => !free.has(x)), 2)]), early = pick(list.filter(x => !free.has(x) && !back.has(x) && ['abroad', 'road', 'law'].includes(x.what) && +x.d.slice(6) < 24), n(7, 9));
  for (const x of list) {
    const { v, d, net } = x, b = v.bukrs, kostl = centre(b), text = x.text.slice(0, 50), ref = `${v.name.slice(0, 2).toUpperCase()}/${v.no += r.int(1, 9)}`, right = () => x.what === 'fair' ? 'V0' : x.what === 'charged' ? homeTax(db, v.lifnr, b) : ['abroad', 'order'].includes(x.what) ? ABROAD : codeAtHome(db, v.lifnr, b, x.what);
    if (x.what === 'order') { ordered(x, ref, kostl, text, right); continue; }
    const wrong = free.has(x) || back.has(x), user = ap(), days = r.int(1, 5), book = (e, mwskz, bldat) => run(e, 'FB60', user, { bukrs: b, lifnr: v.lifnr, bldat, budat: e.date, waers: v.waers, xblnr: ref, bktxt: text.slice(0, 25), sgtxt: text, items: [{ hkont: x.hkont, kostl, wrbtr: net, mwskz, hsn: x.hsn }] });
    at(d, 9, 16, e => { if (!v.lifnr) return; const bldat = addDays(e.date, -days), z = book(e, wrong ? 'V0' : right(), bldat); if (!z.ok) return;
      if (back.has(x)) { const g = work(addDays(e.date, r.int(1, 3))); at(g, 10, 15, y => { if (run(y, 'FB08', U.controller, { bukrs: b, belnr: z.result.belnr, gjahr: z.result.gjahr, stgrd: '01', budat: y.date }).ok) book({ ...y, time: later(y.time, r.int(8, 50)) }, right(), bldat); }); }
      if (early.has(x)) { const g = work(addDays(e.date, r.int(0, 3))); q.push(g, g === e.date ? later(e.time, 25) : clock(10, 16), y => use(y, b, [z.result], `Input tax ${ref}`)); } });
  }
  // A test at the institute: ordered, released, confirmed, billed
  function ordered(x, ref, kostl, text, right) {
    const { v } = x, b = v.bukrs; at(work(addDays(x.d, -r.int(14, 24))), 10, 15, e => {
      if (!v.lifnr) return; const mwskz = right(), o = run(e, 'ME21N', U.buyers[+v.lifnr % U.buyers.length], { bukrs: b, ekorg: c.ekorg || '1000', ekgrp: '003', lifnr: v.lifnr, waers: v.waers, items: [{ txz01: text.slice(0, 40), matkl: '09003', menge: 1, meins: 'LE', netpr: x.net, werks: '1010', eindt: addDays(e.date, 20), mwskz, knttp: 'K', kostl, hkont: x.hkont, hsn: x.hsn }] }); if (!o.ok) return; const { ebeln } = o.result;
      h.release(e, { ebeln, bukrs: b }, g => { const d = work(g.date > addDays(x.d, -3) ? addDays(g.date, 2) : addDays(x.d, -3)); at(d, 9, 15, m => { const w = run(m, 'MIGO', r.pick(U.warehouse['1010']), { bwart: '101', budat: m.date, bldat: m.date, xblnr: ref, items: [{ ebeln, ebelp: 10, menge: 1 }] }); if (!w.ok) return;
        at(work(addDays(m.date, r.int(2, 6))), 9, 16, k => run(k, 'MIRO', ap(), { bukrs: b, lifnr: v.lifnr, bldat: addDays(m.date, 1), budat: k.date, xblnr: ref, text, items: [{ ebeln, ebelp: 10, menge: 1, wrbtr: x.net, mwskz: free.has(x) ? 'V0' : mwskz, ...(db.one('EKPO', { EBELN: ebeln, EBELP: '00010' }).WEBRE && { lfbnr: w.result.mblnr, lfgja: w.result.mjahr, lfpos: '0001' }) }] })); }); }, { quick: true }); });
  }

  // --- Moves the input tax of some documents to the normal input tax accounts, where the next return uses it (F-04)
  function use(e, bukrs, docs, text) {
    const items = docs.flatMap(d => db.select('BSIS', { BUKRS: bukrs, HKONT: WAITING, GJAHR: d.gjahr, BELNR: d.belnr }, { order: 'BUZEI' })); if (!items.length) return;
    const lines = WAITING.map((w, i) => [INPUT[i], r2(sum(items.filter(x => x.HKONT === w), x => x.SHKZG === 'S' ? x.DMBTR : -x.DMBTR))]).filter(x => x[1]).map(([hkont, v]) => ({ hkont, shkzg: v > 0 ? 'S' : 'H', wrbtr: Math.abs(v) }));
    return run(e, 'F-04', U.accountant, { bukrs, budat: e.date, text, items: items.map(x => ({ table: 'BSIS', belnr: x.BELNR, gjahr: x.GJAHR, buzei: x.BUZEI })), lines });
  }
  // --- Once a month the tax of the month before is paid, always in money, and then its input tax may be used. Once company 2000 forgets it and pays two months together.
  const missed = r.int(5, 18); month(1, (d0, i) => INDIA.forEach((b, k) => { if (b === '2000' && i === missed) return; const d = work(addDays(d0, r.int(16, 18))); at(d, 11, 15, e => {
    const end = addDays(e.date.slice(0, 6) + '01', -1), items = db.select('BSIS', { BUKRS: b, HKONT: OWED, BUDAT: { op: '<=', v: end } }, { order: 'BUDAT, BELNR, BUZEI' }), all = r2(sum(items, x => x.SHKZG === 'H' ? x.DMBTR : -x.DMBTR)); if (all <= 0) return; const of = `${end.slice(4, 6)}/${end.slice(0, 4)}`;
    if (run(e, 'F-04', U.accountant, { bukrs: b, budat: e.date, text: 'RCM payment ' + of, items: items.map(x => ({ table: 'BSIS', belnr: x.BELNR, gjahr: x.GJAHR, buzei: x.BUZEI })), lines: [{ hkont: ACC.bank, shkzg: 'H', wrbtr: all, valut: e.date }] }).ok) use({ ...e, time: later(e.time, r.int(6, 40)) }, b, [...new Map(items.map(x => [x.GJAHR + x.BELNR, { belnr: x.BELNR, gjahr: x.GJAHR }])).values()], 'Input tax RCM ' + of);
  }); }));
}

// ---------- Answer key ----------
// Services that are not supplied in India although an Indian company pays: land and buildings abroad, fairs abroad, transport and handling abroad
const ELSEWHERE = /^(9965|9967|9972|998596)/;
export function derive(sys, c, { add, decoys }) {
  const { db } = sys, q = (s, ...a) => db.query(s, ...a), doc = x => `${x.BUKRS}/${x.BELNR}/${x.GJAHR}`, IN = q(`SELECT "BUKRS" b FROM "T001" WHERE "LAND1"='IN' ORDER BY 1`).map(x => x.b), marks = IN.map(() => '?');
  const bills = q(`SELECT k."BUKRS",k."BELNR",k."GJAHR",k."STBLG" s,v."LIFNR" l,a."LAND1" z,k."BUDAT" d,(SELECT GROUP_CONCAT(DISTINCT g."HSN_SAC") FROM "BSEG" g WHERE g."MANDT"=k."MANDT" AND g."BUKRS"=k."BUKRS" AND g."BELNR"=k."BELNR" AND g."GJAHR"=k."GJAHR" AND g."KOART"='S' AND g."HSN_SAC" LIKE '99%') h,
    (SELECT SUM(CASE g."SHKZG" WHEN 'S' THEN g."DMBTR" ELSE -g."DMBTR" END) FROM "BSEG" g WHERE g."MANDT"=k."MANDT" AND g."BUKRS"=k."BUKRS" AND g."BELNR"=k."BELNR" AND g."GJAHR"=k."GJAHR" AND g."HSN_SAC" LIKE '99%' AND g."BUZID"<>'T') v,(SELECT COUNT(*) FROM "BSET" t WHERE t."MANDT"=k."MANDT" AND t."BUKRS"=k."BUKRS" AND t."BELNR"=k."BELNR" AND t."GJAHR"=k."GJAHR" AND t."HWSTE"<>0) t
    FROM "BKPF" k JOIN "BSEG" v ON v."MANDT"=k."MANDT" AND v."BUKRS"=k."BUKRS" AND v."BELNR"=k."BELNR" AND v."GJAHR"=k."GJAHR" AND v."KOART"='K' AND v."SHKZG"='H' AND v."UMSKZ"='' JOIN "LFA1" a ON a."MANDT"=v."MANDT" AND a."LIFNR"=v."LIFNR"
    WHERE k."MANDT"=? AND k."BUKRS" IN (${marks}) AND k."BLART" IN ('KR','RE') AND k."BSTAT"='' AND k."XREVERSAL"<>'2' AND k."BUDAT">=? GROUP BY 1,2,3 ORDER BY 7,1,2`, db.mandt, ...IN, c.start).filter(x => x.h);
  const codes = x => x.h.split(','), day = d => `${d.slice(6)}.${d.slice(4, 6)}.${d.slice(0, 4)}`, law = x => codes(x).some(s => s.startsWith('99821')), road = x => codes(x).some(s => s.startsWith('9965'));
  const from = bills.filter(x => x.z !== 'IN'), taxable = x => codes(x).some(s => !ELSEWHERE.test(s)), none = from.filter(x => !x.t && taxable(x));
  for (const x of none) if (!x.s) add('RCM_FOREIGN_MISSED', doc(x), { objects: [doc(x), x.l], fact: `Service from a supplier in ${x.z}, code ${x.h}, posted on ${day(x.d)} without the tax we owe`, expected: { tax: r2(x.v * .18) } });
  decoys('RCM_FOREIGN_MISSED', none.filter(x => x.s).map(doc), 3, 'Booked without the tax too, but reversed and booked again'); decoys('RCM_FOREIGN_MISSED', from.filter(x => !x.t && !taxable(x)).map(doc), 5, 'A place abroad: fair, storage yard, handling at a foreign port. No tax in India');
  const ours = new Set(q(`SELECT DISTINCT v."LIFNR" l FROM "BSET" t JOIN "BSEG" v ON v."MANDT"=t."MANDT" AND v."BUKRS"=t."BUKRS" AND v."BELNR"=t."BELNR" AND v."GJAHR"=t."GJAHR" AND v."KOART"='K' WHERE t."MANDT"=? AND t."KTOSL" IN ('JRC','JRS','JRI')`, db.mandt).map(x => x.l)), at = bills.filter(x => x.z === 'IN' && (law(x) || road(x))), bare = at.filter(x => !x.t && ours.has(x.l));
  for (const x of bare) if (!x.s) add('RCM_DOMESTIC_MISSED', doc(x), { objects: [doc(x), x.l], fact: `${law(x) ? 'Lawyer' : 'Goods transport'}, posted on ${day(x.d)} without any tax`, expected: { tax: r2(x.v * (law(x) ? .18 : .05)) } });
  decoys('RCM_DOMESTIC_MISSED', bare.filter(x => x.s).map(doc), 3, 'Booked without the tax too, but reversed and booked again');   decoys('RCM_DOMESTIC_MISSED', at.filter(x => !x.s && !ours.has(x.l)).map(doc), 5, 'A transporter who charges the tax on the bill, or a small courier. Neither is a goods transport agency under reverse charge');
  // Input tax used before the tax was paid: both items of one bill, by the day they were cleared
  const cleared = q(`SELECT i."BUKRS",i."BELNR" n,i."GJAHR" y,i."AUGBL" "BELNR",i."AUGGJ" "GJAHR",i."AUGDT" d,i."DMBTR" v,(SELECT MIN(CASE WHEN o."AUGBL"='' THEN '99991231' ELSE o."AUGDT" END) FROM "BSEG" o WHERE o."MANDT"=i."MANDT" AND o."BUKRS"=i."BUKRS" AND o."BELNR"=i."BELNR" AND o."GJAHR"=i."GJAHR" AND o."HKONT" IN (${OWED.map(() => '?')})) p FROM "BSAS" i WHERE i."MANDT"=? AND i."BUKRS" IN (${marks}) AND i."HKONT" IN (${WAITING.map(() => '?')}) AND i."SHKZG"='S' ORDER BY 6,1,4`, ...OWED, db.mandt, ...IN, ...WAITING).filter(x => x.p);
  const moves = [...Map.groupBy(cleared, doc)], soon = l => l.filter(x => x.d < x.p); for (const [key, l] of moves) { const s = soon(l); if (s.length) add('RCM_CREDIT_EARLY', key, { objects: [...new Set(s.map(x => `${x.BUKRS}/${x.n}/${x.y}`))], fact: `Input tax used on ${day(s[0].d)}, the tax itself was ${s[0].p === '99991231' ? 'not paid until the last day' : 'paid on ' + day(s[0].p)}`, expected: { tax: r2(sum(s, x => x.v)) } }); }
  decoys('RCM_CREDIT_EARLY', moves.filter(([, l]) => !soon(l).length).map(x => x[0]), 6, 'Used on the day the tax was paid, or later');
}
export const KINDS = ['RCM_FOREIGN_MISSED', 'RCM_DOMESTIC_MISSED', 'RCM_CREDIT_EARLY'];
export function verify(sys, c, assert) {
  const none = (what, s, ...a) => assert.deepEqual(sys.db.query(s, ...a).slice(0, 3), [], what);
  none('tax owed under reverse charge has its input tax in the same document', `SELECT "BUKRS","BELNR","GJAHR" FROM "BSET" WHERE "KTOSL" IN ('JRC','JRS','JRI','JIC','JIS','JII') AND "MWSKZ" IN ('R1','R2','R3','R4') GROUP BY 1,2,3 HAVING ABS(SUM(CASE "SHKZG" WHEN 'S' THEN "HWSTE" ELSE -"HWSTE" END))>0.001`);
}
