// Row 05, finance: bills in yen (no decimals) and Kuwaiti dinar (three), negative postings, year-end entries in the special periods.
// Hidden in it: amounts and taxes that are off by the decimals, a day without an exchange rate, a year opened again after the audit, a tax rate that changed in September 2025.
import { addDays, fiscal, pad, r2, sum, weekday } from '../../core/util.js';
import { ACC } from '../../setup/company.js';
import { A, DE } from '../finance/setup.js';
import { taxOf } from '../finance/india.js';
import { ABROAD } from '../finance/reverse.js';
import { homeState } from '../../modules/fi-gst.js';
import { glAccount, put, range } from '../kit.js';
import { clock, vendor } from './own.js';
import { acc, at, bank, GD, lastDay, later, months, mostly, must, per, rateOn, reopened, supplier, truth, weekDay } from './fin-kit.js';

let creator; import('../../setup/users.js').then(m => { creator = m.creator; }); // not at the top: users.js needs the list of areas first
const E = { SPRAS: 'E' }, CHANGE = '20250922', OLD = addDays(CHANGE, -1), CODE = 'H1'; // the day India changed its GST rates
const X = { design: acc(801500), stockDown: acc(231600), stockReserve: acc(303900), doubtful: acc(209200), allowance: acc(140800), leave: acc(439500), leaveDue: acc(193400), late: acc(479500), lateDue: acc(193500), debitVendors: acc(159500), regroup: acc(160950), tax: acc(290500), taxDue: acc(177500) };
const YEN = [['Kitayama Seimitsu Co., Ltd.', 'Hamamatsu', '430-0911', '4-12 Itaya-machi', '00 81 53 4820117'], ['Aozora Keisoku K.K.', 'Okayama', '700-0901', '2-7 Honmachi', '00 81 86 2264108'], ['Minato Junkatsu Kogyo K.K.', 'Niigata', '950-0087', '1-3 Higashi-Odori', '00 81 25 2470933'], ['Shirakaba Seiki Co., Ltd.', 'Nagano', '380-0824', '1121 Minami-Ishido', '00 81 26 2281440']];
const DINAR = [['Al Rawabi Marine Services Co.', 'Shuwaikh', '70654', 'Block 3, Pepsi Street', '00 965 2481 3390'], ['Dana Coast Storage W.L.L.', 'Shuaiba', '65001', 'Industrial Area, Street 12', '00 965 2326 4471'], ['Noor Al Khaleej Technical Co.', 'Ahmadi', '61008', 'East Ahmadi, Block 7', '00 965 2398 5126']];
const BUYERS = { JPY: [['Hoshizora Jozo K.K.', 'Fukuoka', '812-0011', '5-9 Hakata Ekimae', '00 81 92 4118260'], ['Tokiwa Suido Kiki K.K.', 'Sendai', '980-0021', '3-1 Chuo', '00 81 22 2236714']], KWD: [['Marsa Desalination Company K.S.C.', 'Az Zour', '65003', 'Coastal Road 40', '00 965 2395 1108'], ['Burgan Fields Water Services Co.', 'Mina Abdullah', '64003', 'Block 9, Street 21', '00 965 2326 9035']] };

// What is fixed from the start. Drawn once, because settings and history both need it.
const plans = new WeakMap();
function planOf(sys, c) {
  if (plans.has(sys)) return plans.get(sys); const r = sys.rng.fork('edges/05/plan'), workdays = []; for (let d = addDays(c.start, 60); d <= addDays(c.end, -25); d = addDays(d, 1)) if (![0, 6].includes(weekday(d)) && +d.slice(6) > 3 && +d.slice(6) < 26 && !/(0126|0303|0314|0501|0815|1002|1020|1021|1108|1109|1225)$/.test(d)) workdays.push(d);
  const missing = {}; for (const w of ['JPY', 'KWD']) { const l = [], n = r.int(5, 6); for (const d of r.shuffle(workdays)) if (l.length < n && l.every(x => x.slice(0, 6) !== d.slice(0, 6))) l.push(d); missing[w] = l.sort(); }
  const p = { missing }; plans.set(sys, p); return p;
}

// ---------- Settings ----------
export function customizing(sys, c) {
  const { db } = sys, r = sys.rng.fork('edges/05/settings'), P = planOf(sys, c), by = creator(c, r, '20241104', 'basis'), ins = (t, ...rows) => put(sys, t, ...rows);
  // Currencies that don't have two decimals. SAP delivers this list.
  for (const [k, n] of [['BHD', 3], ['CLP', 0], ['IDR', 0], ['IQD', 3], ['JOD', 3], ['JPY', 0], ['KRW', 0], ['KWD', 3], ['LYD', 3], ['OMR', 3], ['TND', 3], ['VND', 0]]) ins('TCURX', { CURRKEY: k, CURRDEC: n });
  ins('TCURC', { WAERS: 'KWD', ISOCD: 'KWD', XPRIMARY: 'X' }); ins('TCURT', { ...E, WAERS: 'KWD', LTEXT: 'Kuwaiti Dinar', KTEXT: 'Dinar' }, { ...E, WAERS: 'JPY', LTEXT: 'Japanese Yen', KTEXT: 'Yen' });
  ins('T005', { LAND1: 'KW', LANDK: 'KW', LNPLZ: 5, SPRAS: 'A', INTCA: 'KW', INTCA3: 'KWT', INTCN3: '414', LANDA: 'KW', WAERS: 'KWD' }); ins('T005T', { ...E, LAND1: 'KW', LANDX: 'Kuwait', LANDX50: 'Kuwait' });
  bank(sys, ['JP', '0151112', 'Kaede Trust Bank', 'Tokyo', 'KAEDJPJTXXX'], ['JP', '0187204', 'Hokuriku Shoko Bank', 'Niigata', 'HOKSJPJ1XXX'], ['KW', '000071', 'Bank of the Dunes', 'Kuwait City', 'DUNEKWKWXXX']);
  // Rates: monthly until the two years begin, then one for every weekday. On a few days nobody entered one.
  for (const [w, start, ff, sd] of [['JPY', 55.6, 100, .0035], ['KWD', 274.5, 1, .0016]]) {
    for (const k of ['M', '1001', '1002']) ins('TCURF', { KURST: k, FCURR: w, TCURR: 'INR', GDATU: GD('19990101'), FFACT: ff, TFACT: 1 }); let v = start; const no = new Set(P.missing[w]), row = d => ins('TCURR', { KURST: 'M', FCURR: w, TCURR: 'INR', GDATU: GD(d), UKURS: +v.toFixed(5), FFACT: ff, TFACT: 1 }), step = k => { v = Math.max(start * .94, Math.min(start * 1.12, v * (1 + (r.next() - .48) * sd * k))); };
    for (const d of months('20240401', '20241130')) { step(4); row(d); } for (let d = c.start; d <= c.end; d = addDays(d, 1)) if (weekday(d) % 6 || d === c.start) { step(1.6); if (!no.has(d)) row(d); }
  }
  // Reversal reasons that post negative, and the companies and document types that allow it
  for (const [k, text] of [['03', 'Actual reversal in current period'], ['04', 'Actual reversal in closed period']]) { ins('T041C', { STGRD: k, XNEGP: 'X', XABWD: k === '04' ? 'X' : '' }); ins('T041CT', { ...E, STGRD: k, TXT40: text }); }
  db.update('T003', { BLART: ['SA', 'AB', 'KA', 'DA', 'KR', 'DR'] }, { XNEGP: 'X' }); db.update('T001', { BUKRS: ['1000', DE] }, { XNEGP: 'X' });
  // Accounts for the year-end work. They are no cost elements, so controlling does not see them.
  const gl = (nr, text, type, x = {}) => glAccount(sys, { saknr: nr, text, type, by, on: '20241104', ...x });
  gl(X.design, 'Engineering fees from abroad', 'P', { fstag: 'G029' }); gl(X.stockDown, 'Write-down of slow moving stock', 'P'); gl(X.stockReserve, 'Reserve for slow moving stock', 'B'); gl(X.doubtful, 'Doubtful debts', 'P'); gl(X.allowance, 'Allowance for doubtful debts', 'B'); gl(X.leave, 'Leave not taken, year end', 'P'); gl(X.leaveDue, 'Provision for leave not taken', 'B');
  gl(X.late, 'Late bills of the old year', 'P'); gl(X.lateDue, 'Bills not yet received', 'B'); gl(X.debitVendors, 'Vendors with a debit balance', 'B'); gl(X.regroup, 'Payables, regrouping', 'B'); gl(X.tax, 'Income tax, correction at year end', 'P'); gl(X.taxDue, 'Income tax, correction of the provision', 'B');
  // A tax code of its own for goods that went from 12 to 5 percent. For suppliers in our state in two halves, else in one.
  const near = homeState(db, '1000') === '13', model = near ? 'G2' : 'I1', text = near ? 'Input GST reduced rate (CGST + SGST)' : 'Input IGST reduced rate'; P.near = near; let kn = +db.one('NRIV', { OBJECT: 'KONH', NRRANGENR: '01' }).NRLEVEL;
  ins('T007A', { ...db.one('T007A', { KALSM: 'TAXINN', MWSKZ: model }), MWSKZ: CODE }); ins('T007S', { ...E, KALSM: 'TAXINN', MWSKZ: CODE, TEXT1: text }); for (const t of db.select('T030K', { KTOPL: 'RPCA', MWSKZ: model })) ins('T030K', { ...t, MWSKZ: CODE });
  for (const h of db.select('KONH', { VAKEY: 'TAXINNIN' + model }, { order: 'KSCHL' })) { const p = db.one('KONP', { KNUMH: h.KNUMH }); [['20170701', OLD, near ? 60 : 120, '20170628'], [CHANGE, '99991231', near ? 25 : 50, '20250919']].forEach(([DATAB, DATBI, KBETR, day]) => { const KNUMH = pad(++kn, 10); db.insert('KONH', { ...h, KNUMH, VAKEY: 'TAXINNIN' + CODE, DATAB, DATBI, ERDAT: day, ERNAM: creator(c, r, day, 'basis') }); db.insert('KONP', { ...p, KNUMH, KBETR, MWSK1: CODE }); }); put(sys, 'A003', { KAPPL: 'TX', KSCHL: h.KSCHL, ALAND: 'IN', MWSKZ: CODE, KNUMH: pad(kn, 10) }); }
  db.update('NRIV', { OBJECT: 'KONH', NRRANGENR: '01' }, { NRLEVEL: kn });
}

// ---------- The two years ----------
export function history(h) {
  const { sys, c, U, last, m } = h, { db } = sys, P = planOf(sys, c), r = h.rng, go = (e, t, u, p) => must(h, e, t, u, p), ap = () => mostly(r, U.ap), centre = b => { const l = m.costCentres.filter(k => (k.bukrs || '1000') === b); return l[r.int(0, l.length - 1)].kostl; }, wd = d => weekDay(h, d), stored = (w, v) => r2(v * (w === 'JPY' ? .01 : 10)), taxAbroad = w => w === 'JPY' && db.count('T007A', { KALSM: 'TAXINN', MWSKZ: ABROAD }) ? ABROAD : 'V0'; // services from Japan are used here, so we owe the GST. The yard and the port in Kuwait are not in India
  const plan = (d, fn, a = 9, b = 16) => at(h, d, clock(r, a, b), fn);

  // --- Suppliers and customers in yen and dinar
  const [y1, y2] = r.shuffle(YEN), [k1, k2] = r.shuffle(DINAR), mk = (x, waers, bukrs, zterm, bankl, digits) => ({ name: x[0], ort: x[1], plz: x[2], street: x[3], tel: x[4], land: waers === 'JPY' ? 'JP' : 'KW', waers, bukrs, zterm, bankl, digits });
  // Every contract has a fixed amount per month. wrong: months where the point is in the wrong place; fixed: the same mistake, but noticed and put right the same day.
  const contracts = [
    { x: mk(y1, 'JPY', '1000', 'Z030', '0151112', 7), text: 'Remote service test bench', hkont: ACC.services, fee: r.int(32, 58) * 10000, from: 8, wrong: r.int(3, 4), off: [1 / 100], fixed: 1, ref: n => `KS-${n}` },
    { x: mk(y2, 'JPY', '1000', 'Z030', '0187204', 7), text: 'Online access lubricant data', hkont: ACC.office, hsn: '998431', fee: r.int(18, 29) * 1000, from: 10, wrong: r.int(2, 3), off: [100, 1 / 100], fixed: 1, ref: n => `A${n}/JP` },
    { x: mk(k1, 'KWD', '2000', 'Z030', '000071', 10), text: 'Storage yard Shuaiba', hkont: ACC.rent, fee: r.int(210, 390) + .5, from: 12, wrong: r.int(2, 3), off: [1 / 10, 10], fixed: 1, ref: n => `INV-${n}` }];
  for (const [i, k] of contracts.entries()) {
    const w = k.x.waers, b = k.x.bukrs, kostl = centre(b), v = supplier(h, r, addDays(c.start, k.from), k.x), list = months(addDays(c.start, 40), addDays(last, -12)); let no = r.int(110, 880), taken = new Set(), some = n => { const l = []; while (l.length < n && taken.size < list.length - 4) { const j = r.int(3, list.length - 2); if (!taken.has(j)) { taken.add(j); l.push(j); } } return l; }; const bad = some(k.wrong), put_ = some(k.fixed);
    list.forEach((d0, j) => { const d = wd(addDays(d0, r.int(4, 11))); if (d > last) return; const xblnr = k.ref(no += r.int(1, 6)), p = v => ({ bukrs: b, lifnr: k.v.lifnr, bldat: addDays(d0, r.int(0, 2)), budat: d, waers: w, xblnr, bktxt: k.text.slice(0, 25), sgtxt: `${k.text} ${d0.slice(4, 6)}/${d0.slice(0, 4)}`, items: [{ hkont: k.hkont, kostl, wrbtr: v, mwskz: taxAbroad(w), hsn: k.hsn }] }), right = stored(w, k.fee), off = k.off[j % k.off.length];
      plan(d, e => { const u = ap(); if (put_.includes(j)) { const x = go(e, 'FB60', u, p(r2(right * off))); if (x) { go({ ...e, time: later(e.time, 34) }, 'FB08', U.controller, { bukrs: b, belnr: x.belnr, gjahr: x.gjahr, stgrd: b === '1000' ? '03' : '01', budat: d }); go({ ...e, time: later(e.time, 51) }, 'FB60', u, p(right)); } } else go(e, 'FB60', u, p(bad.includes(j) ? r2(right * off) : right)); }, 9, 14); });
    k.v = v; k.kostl = kostl;
  }
  // Now and then other work: spare parts, visits, handling. Some of it on the days without a rate, some with a rate typed in from the bank's paper, some on a Saturday.
  const side = { JPY: [contracts[0], () => r.int(80, 460) * 1000, ACC.repairs, ['Calibration of load cells', 'Visit of the service engineer', 'Repair of controller card']], KWD: [contracts[2], () => r.int(150, 2400) / 4, ACC.freight, ['Handling at the port', 'Crane for unloading', 'Repacking of crates']] }; let ref = r.int(2000, 7000);
  const extra = (w, d, how) => plan(d, e => { const [k, amount, hkont, texts] = side[w], x = rateOn(db, w, 'INR', d); go(e, 'FB60', ap(), { bukrs: k.x.bukrs, lifnr: k.v.lifnr, bldat: addDays(d, -r.int(2, 6)), budat: d, waers: w, xblnr: `${w[0]}${ref += r.int(3, 40)}`, bktxt: 'See attached', sgtxt: r.pick(texts), ...(how === 'typed' && { kursf: +(x.stored * (1 + r.pick([-1, 1]) * r.int(18, 60) / 10000)).toFixed(3) }), items: [{ hkont, kostl: k.kostl, wrbtr: stored(w, amount()), mwskz: taxAbroad(w) }] }); });
  for (const w of ['JPY', 'KWD']) { P.missing[w].forEach((d, i) => { extra(w, d, i === 1 ? 'typed' : ''); if (i === 0 && r.chance(.5)) extra(w, d, 'typed'); }); for (let i = 0; i < 6; i++) { let d = addDays(c.start, r.int(50, 700)); if (i < 2) while (weekday(d) !== 6 || h.off(d)) d = addDays(d, 1); else d = wd(d); if (!P.missing[w].includes(d)) extra(w, d); } }

  // Customers: engineering fees billed by the export company, paid one to three months later
  for (const [w, lo, hi, step] of [['JPY', 60, 240, 10000], ['KWD', 9, 70, 50]]) {
    const [name, ort, pin, street, tel] = r.pick(BUYERS[w]), k = {}, made = wd(addDays(c.start, r.int(9, 16))); plan(made, e => { k.nr = go(e, 'XD01', U.masterData[0], { x: { ktokd: 'ZEXP', name, land: w === 'JPY' ? 'JP' : 'KW', ort, pin, regio: '', street, tel, waers: w, bukrs: '2000', zterm: 'Z045', limit: r.int(20, 60) * 100000, busab: '01' } })?.kunnr; });
    const n = r.int(9, 12); for (let i = 0; i < n; i++) { const d = wd(addDays(c.start, 40 + Math.round(i * 640 / n) + r.int(0, 25))), open = i === n - 1, waits = r.int(35, 95);
      plan(d, e => { const x = go(e, 'F-22', mostly(r, U.by.ar || U.ap), { bukrs: '2000', kunnr: k.nr, bldat: d, budat: d, waers: w, zterm: 'Z045', xblnr: `EF${d.slice(2, 4)}${pad(200 + i * 3, 5)}`, sgtxt: r.pick(['Design review pumping station', 'Hydraulic study', 'Drawings and data sheets', 'Commissioning support, remote']), items: [{ hkont: X.design, wrbtr: stored(w, r.int(lo, hi) * step), mwskz: 'A0' }] });
        const to = wd(addDays(d, waits)); if (x && !open) plan(to > d ? to : addDays(d, 1), f => { const b = db.select('BSID', { BUKRS: '2000', BELNR: x.belnr, GJAHR: x.gjahr })[0]; if (b) go(f, 'F-28', mostly(r, U.by.ar || U.ap), { bukrs: '2000', kunnr: k.nr, budat: f.date, waers: w, amount: b.WRBTR, items: [{ belnr: x.belnr, gjahr: x.gjahr }], xblnr: `TT${r.int(10000, 99999)}`, text: 'Transfer from abroad' }); }, 11, 15); }); }
  }

  // --- Suppliers at home: goods whose tax rate changed, and one who rounds the tax on his bills to whole rupees
  const trades = [['Safety Wear', A.adverts, 'Gloves and safety shoes', 60, 480], ['Paper Mills', ACC.office, 'Cartons and paper', 40, 300]], goods = trades.map(([t, hkont, text, lo, hi], i) => ({ v: vendor(h, r, addDays(c.start, 6 + i * 3), t, { zterm: 'Z030' }), hkont: i ? hkont : acc(440000), text, lo, hi, kostl: centre('1000'), no: r.int(300, 900) }));
  const bill = (g, bldat, budat, x = {}) => plan(budat, e => go(e, 'FB60', ap(), { bukrs: '1000', lifnr: g.v.lifnr, bldat, budat, xblnr: `${g.v.name.slice(0, 2).toUpperCase()}/${pad(g.no += r.int(1, 9), 4)}`, bktxt: g.text.slice(0, 25), sgtxt: g.text, ...x, items: [{ hkont: g.hkont, kostl: g.kostl, wrbtr: r.int(g.lo, g.hi) * 100 + r.int(0, 3) * 25, mwskz: CODE }] }));
  for (const g of goods) for (const d0 of months(addDays(c.start, 31), last)) { if (d0.startsWith('202509')) continue; const d = wd(addDays(d0, r.int(8, 22))); if (d <= last) bill(g, addDays(d, -r.int(2, 6)), d); }
  const before = (a, b) => addDays('20250922', -r.int(a, b)), after = (a, b) => wd(addDays('20250922', r.int(a, b)));
  for (const g of goods) { bill(g, before(8, 16), wd(before(3, 6))); const d = before(2, 9); bill(g, d, after(3, 15), { txdat: d }); } // bought before the change, entered with the old rate or before the change: right
  { const d = before(2, 6); bill(goods[1], d, after(16, 30), { txdat: d }); }
  bill(goods[0], before(3, 8), after(1, 12)); if (r.chance(.6)) bill(goods[1], before(3, 8), after(4, 18)); // bought before the change, but entered with the new rate
  for (let i = r.int(5, 7); i > 0; i--) { const d = after(6, 75); bill(goods[i % 2], addDays(d, -r.int(1, 4)), d, { txdat: before(1, 4) }); } // delivered after the change, still with the old rate
  const [van, van2] = [12, 15].map(n => ({ v: vendor(h, r, addDays(c.start, n), r.pick(['Couriers', 'Roadways', 'Cargo Movers']), { zterm: 'Z015' }), no: r.int(1000, 4000), kostl: centre('1000') })), vans = months(addDays(c.start, 31), last), round = new Set(r.shuffle(vans.map((_, i) => i)).slice(0, r.int(8, 11)));
  vans.forEach((d0, i) => { const { v: who } = i % 3 === 1 ? van2 : van, d = wd(addDays(d0, r.int(6, 24))); if (d <= last) plan(d, e => { let net = r2(r.int(4100, 26000) + r.int(1, 99) / 100); if (round.has(i)) while (Math.abs(r2(net * .18) - Math.round(net * .18)) < .06) net = r2(net + .37); go(e, 'FB60', ap(), { bukrs: '1000', lifnr: who.lifnr, bldat: addDays(d, -r.int(1, 5)), budat: d, xblnr: `CN${van.no += r.int(5, 60)}`, bktxt: 'Courier and parcels', ...(round.has(i) && { wmwst: Math.round(net * .18) }), items: [{ hkont: ACC.freight, kostl: van.kostl, wrbtr: net, mwskz: taxOf(db, who.lifnr, '1000') }] }); }); });

  // --- Wrong entries taken back with a reversal that posts negative: the totals go down on the side where they went up
  const [HEAD] = U.by.de_head; for (let i = r.int(4, 6); i > 0; i--) { const de = i % 3 === 0, d = wd(addDays(c.start, 30 + i * 100 + r.int(0, 60))); if (d > addDays(last, -3)) continue; const [hkont, text] = r.pick([[A.legal, 'Audit fee, wrong company'], [A.power, 'Electricity, entered twice'], [A.travel, 'Travel, wrong amount'], [A.insurance, 'Insurance, wrong period']]), amount = r.int(30, 900) * (de ? 10 : 100);
    plan(d, e => { const u = de ? HEAD : U.accountant, b = de ? DE : '1000', x = go(e, 'FB50', u, { bukrs: b, budat: d, text, items: [{ hkont, kostl: de ? '0000309100' : van.kostl, shkzg: 'S', wrbtr: amount }, { hkont: A.provisions, shkzg: 'H', wrbtr: amount }] }); if (x) go({ ...e, time: later(e.time, r.int(20, 140)) }, 'FB08', u, { bukrs: b, belnr: x.belnr, gjahr: x.gjahr, stgrd: '03', budat: d }); }, 10, 14); }

  yearEnd(h, r, HEAD);

  // --- Somebody widened the open periods for an account type and never closed them again
  const eve = (() => { let d = last; while (h.off(d) || weekday(d) === 6) d = addDays(d, -1); return d; })(), wide = r.shuffle([['1000', 'K', U.controller, 5], ['1000', 'A', U.controller, 7], ['1000', 'M', U.accountant, 3], ['2000', 'S', U.accountant, 4], ['2000', 'D', U.controller, 3], ['2000', 'K', U.accountant, 8], [DE, 'S', HEAD, 6], [DE, 'K', HEAD, 4], ['4000', 'S', U.controller, 3], ['4000', 'D', U.controller, 5]]).filter(([b]) => db.count('T001', { BUKRS: b })).slice(0, r.int(6, 7));
  wide.forEach(([bukrs, mkoar, u, back], i) => at(h, eve, `19${pad(8 + i * 7, 2)}${pad(r.int(0, 59), 2)}`, e => { const t = db.one('T001', { BUKRS: bukrs }), f = d => { const x = fiscal(d, t.PERIV); return x.gjahr + pad(+x.monat, 3); }; let d = e.date; for (let j = 0; j < back; j++) d = addDays(d.slice(0, 6) + '01', -1); go(e, 'OB52', u, { bukrs, from: f(d), to: f(last), mkoar }); }));
}

// ---------- Year end: entries in the periods 13 to 16, different in every company ----------
function yearEnd(h, r, HEAD) {
  const { sys, U, last } = h, { db } = sys, go = (e, t, u, p) => must(h, e, t, u, p), wd = d => weekDay(h, d);
  const debit = (b, y1) => { const rows = db.query(`SELECT "LIFNR" l,SUM(CASE "SHKZG" WHEN 'S' THEN "DMBTR" ELSE -"DMBTR" END) v FROM (SELECT "LIFNR","SHKZG","DMBTR","BUDAT","AUGDT","BUKRS" FROM "BSIK" UNION ALL SELECT "LIFNR","SHKZG","DMBTR","BUDAT","AUGDT","BUKRS" FROM "BSAK") WHERE "BUKRS"=? AND "BUDAT"<=? AND ("AUGDT" IN ('','00000000') OR "AUGDT">?) GROUP BY 1`, b, y1, y1); return r2(sum(rows, x => Math.max(0, x.v))); };
  // name: [text, debit, credit, amount, period, taken back in the new year]
  const K = { stock: ['Slow moving stock, write-down', X.stockDown, X.stockReserve, () => r.int(180, 900) * 1000, '13'], doubtful: ['Doubtful debts, list of the auditor', X.doubtful, X.allowance, () => r.int(90, 600) * 1000, '14'], leave: ['Leave not taken', X.leave, X.leaveDue, () => r.int(120, 700) * 1000, '13', true], late: ['Bills received after the close', X.late, X.lateDue, () => r.int(60, 420) * 1000, '13', true], regroup: ['Vendors with a debit balance', X.debitVendors, X.regroup, debit, '14', true], tax: ['Income tax, final calculation', X.tax, X.taxDue, () => r.int(100, 800) * 1000, '15'], group: ['Correction for the group accounts', X.late, X.lateDue, () => r.int(50, 260) * 1000, '16', true] };
  const which = { 1000: { 2024: ['stock', 'leave', 'late', 'regroup', 'tax'], 2025: ['stock', 'leave', 'doubtful', 'regroup', 'tax', 'group'] }, 2000: { 2024: ['doubtful', 'leave', 'tax'], 2025: ['late', 'regroup', 'tax'] }, [DE]: { 2024: ['leave', 'late'], 2025: ['doubtful', 'leave', 'group'] } };
  for (const [b, years] of Object.entries(which)) for (const [y, kinds] of Object.entries(years)) {
    const de = b === DE, end = de ? y + '1231' : +y + 1 + '0331', open = de ? +y + 1 + '0205' : +y + 1 + '0506', user = de ? HEAD : U.controller, year = p => y + '0' + p; let d = wd(addDays(open, r.int(0, 4)));
    const [from, to] = [d, wd(addDays(open, de ? 20 : 38))]; at(h, from, '084500', e => go(e, 'OB52', user, { bukrs: b, ...normal(db, b), from2: year(13), to2: year(16) }));
    for (const k of kinds.sort((a, b) => K[a][4] - K[b][4])) { d = wd(addDays(d, r.int(1, de ? 4 : 6))); const [text, S, H, value, monat, back] = K[k], day = d; at(h, day, clock(r, 10, 16), e => { const raw = value(b, end), v = r2(de && k !== 'regroup' ? raw / 50 : raw); if (v < 500) return; const items = (S, H) => [{ hkont: S, shkzg: 'S', wrbtr: v }, { hkont: H, shkzg: 'H', wrbtr: v }];
      if (go(e, 'FB50', r.chance(.7) || de ? user : U.accountant, { bukrs: b, bldat: day, budat: end, monat, text: `${text} ${y}`, items: items(S, H) }) && back) { const next = wd(addDays(day, r.int(9, 20))); if (next <= last) at(h, next, clock(r, 10, 16), f => go(f, 'FB50', user, { bukrs: b, budat: next, text: `${text} ${y}, taken back`, items: items(H, S) })); } }); }
    at(h, to > d ? to : wd(addDays(d, 1)), '181500', e => go(e, 'OB52', user, { bukrs: b, ...normal(db, b), from2: '0000000', to2: '0000000' })); // closed again
    // Entries for March (December) while the books were still open for them
    const early = wd(addDays(end, r.int(8, 20))); at(h, early, clock(r, 10, 15), e => go(e, 'FB50', user, { bukrs: b, budat: end, text: `Correction ${end.slice(4, 6)}/${end.slice(0, 4)}`, items: late(r, de) }));
    // Months after the audit the old year is opened once more
    if (y === '2024' ? !de || r.chance(.5) : r.chance(.8)) { const again = wd(addDays(open, r.int(75, 150))); if (again < addDays(last, -4)) at(h, again, '11' + pad(r.int(0, 30), 2) + '10', e => reopened(h, e, user, b, year(12), year(12), f => { for (let i = 0, n = r.int(1, 2); i < n; i++) go({ ...f, time: later(f.time, i * 6) }, 'FB50', user, { bukrs: b, budat: end, text: r.pick([`Forgotten in ${end.slice(0, 4)}`, 'Found by the auditor', `Bill of ${end.slice(4, 6)}/${end.slice(0, 4)}`]), items: late(r, de) }); })); }
  }
}
const late = (r, de) => { const v = r.int(20, 260) * (de ? 25 : 1000); return [{ hkont: X.late, shkzg: 'S', wrbtr: v }, { hkont: X.lateDue, shkzg: 'H', wrbtr: v }]; };
const normal = (db, b) => { const x = db.one('T001B', { RRCTY: '0', BUKRS: db.one('T001', { BUKRS: b }).OPVAR, MKOAR: '+' }); return { from: x.FRYE1 + pad(+x.FRPE1, 3), to: x.TOYE1 + pad(+x.TOPE1, 3) }; };

// ---------- Answer key ----------
export function derive(sys, c) {
  const { db } = sys, q = (s, ...a) => db.query(s, ...a), r = sys.rng.fork('edges/05/key'), few = (l, n) => r.shuffle(l).slice(0, n), key = x => `${x.b}/${x.n}/${x.j}`, info = x => [key(x), x.l || x.k].filter(Boolean), day = d => `${d.slice(6)}.${d.slice(4, 6)}.${d.slice(0, 4)}`;
  // The point in the wrong place: the same bill comes every month, once it is a hundred (yen) or ten times (dinar) as large or as small
  const X1 = truth(sys, 'AMOUNT_DECIMALS_WRONG', 'transactions', 'reverse the bill and enter the right amount'), dec = new Map(q('SELECT "CURRKEY" w,"CURRDEC" n FROM "TCURX"').map(x => [x.w, x.n]));
  const bills = q(`SELECT k."BUKRS" b,k."BELNR" n,k."GJAHR" j,k."WAERS" w,k."STBLG" s,k."BUDAT" d,g."LIFNR" l,g."WRBTR" v,(SELECT MIN(x."HKONT") FROM "BSEG" x WHERE x."MANDT"=k."MANDT" AND x."BUKRS"=k."BUKRS" AND x."BELNR"=k."BELNR" AND x."GJAHR"=k."GJAHR" AND x."KOART"='S' AND x."BUZID"<>'T') a FROM "BKPF" k JOIN "BSEG" g ON g."MANDT"=k."MANDT" AND g."BUKRS"=k."BUKRS" AND g."BELNR"=k."BELNR" AND g."GJAHR"=k."GJAHR" AND g."KOART"='K' WHERE k."MANDT"=? AND k."BLART"='KR' AND k."WAERS" IN (SELECT "CURRKEY" FROM "TCURX") ORDER BY k."BUDAT",1,2`, db.mandt), show = x => (x.v * 10 ** (2 - dec.get(x.w))).toLocaleString('en-US', { maximumFractionDigits: 3 }) + ' ' + x.w;
  const same = Map.groupBy(bills, x => [x.b, x.l, x.a, x.w].join('|')); for (const list of same.values()) for (const x of list) {
    const f = 10 ** Math.abs(2 - dec.get(x.w)), often = v => list.filter(z => !z.s && z.v === v).length, match = list.find(y => [x.v * f, x.v / f].some(v => Math.abs(v - y.v) < .005) && often(y.v) >= 3 && often(y.v) > often(x.v));
    if (match) X1[x.s ? 'no' : 'yes'](key(x), info(x), x.s ? `Entered as ${show(x)} instead of ${show(match)}, but reversed with ${x.s}` : `Entered as ${show(x)}. The other bills of this supplier on this account are ${show(match)}`, 'TCURX, BSEG-WRBTR'); else x.plain = !x.s; }
  for (const x of few(bills.filter(x => x.plain && same.get([x.b, x.l, x.a, x.w].join('|')).every(y => y === x || y.v !== x.v)), 3)) X1.no(key(x), info(x), `${show(x)}, an amount of its own for other work`, 'BSEG-WRBTR');
  // Tax that isn't what the rate gives
  const X2 = truth(sys, 'TAX_ROUNDED', 'transactions', 'accept it, the bill counts, but the tax return shows a difference');
  const taxed = q(`SELECT k."BUKRS" b,k."BELNR" n,k."GJAHR" j,MAX(g."LIFNR") l,k."XBLNR" x,s.t,s.w FROM (SELECT "BUKRS","BELNR","GJAHR",ROUND(SUM("HWSTE"),2) t,ROUND(SUM(ROUND("HWBAS"*"KBETR"/1000.0,2)),2) w FROM "BSET" WHERE "MANDT"=? GROUP BY 1,2,3) s JOIN "BKPF" k ON k."MANDT"=? AND k."BUKRS"=s."BUKRS" AND k."BELNR"=s."BELNR" AND k."GJAHR"=s."GJAHR" AND k."BLART"='KR' AND k."TCODE"='FB60' AND k."STBLG"='' AND k."WAERS"=k."HWAER" JOIN "BSEG" g ON g."MANDT"=k."MANDT" AND g."BUKRS"=k."BUKRS" AND g."BELNR"=k."BELNR" AND g."GJAHR"=k."GJAHR" AND g."KOART"='K' GROUP BY 1,2,3 ORDER BY 1,3,2`, db.mandt, db.mandt).map(x => ({ ...x, diff: r2(x.t - x.w) }));
  const odd = taxed.filter(x => Math.abs(x.diff) > .02 && Math.abs(x.diff) <= 1), who = new Set(odd.map(x => x.l)); for (const x of odd) X2.yes(key(x), info(x), `Tax ${x.t.toFixed(2)} on the bill, ${x.w.toFixed(2)} by the rate, difference ${x.diff.toFixed(2)}`, 'BSET-HWSTE, HWBAS, KBETR'); for (const x of few(taxed.filter(x => !x.diff && who.has(x.l)), 4)) X2.no(key(x), info(x), `Tax ${x.t.toFixed(2)}, as the rate gives`, 'BSET');
  // A weekday without a rate: SAP silently takes the last one
  const X3 = truth(sys, 'RATE_OLD_USED', 'transactions', 'enter the missing rate and correct the difference');
  for (const [w] of q(`SELECT "FCURR" w,COUNT(DISTINCT "GDATU") n FROM "TCURR" WHERE "KURST"='M' AND "TCURR"='INR' GROUP BY 1 HAVING n>200 ORDER BY 1`).map(x => [x.w])) { const has = new Set(q(`SELECT "GDATU" g FROM "TCURR" WHERE "KURST"='M' AND "TCURR"='INR' AND "FCURR"=?`, w).map(x => String(99999999 - +x.g))), sat = [];
    for (const x of q(`SELECT k."BUKRS" b,k."BELNR" n,k."GJAHR" j,k."BUDAT" d,k."KURSF" f,MAX(g."LIFNR") l,MAX(g."KUNNR") k FROM "BKPF" k JOIN "BSEG" g ON g."MANDT"=k."MANDT" AND g."BUKRS"=k."BUKRS" AND g."BELNR"=k."BELNR" AND g."GJAHR"=k."GJAHR" WHERE k."MANDT"=? AND k."WAERS"=? AND k."HWAER"='INR' AND k."BLART" IN ('KR','DR') AND k."STBLG"='' GROUP BY 1,2,3 ORDER BY 4,2`, db.mandt, w)) {
      if (has.has(x.d)) continue; const old = rateOn(db, w, 'INR', x.d); if (!(weekday(x.d) % 6)) { sat.push(x); continue; } const used = Math.abs(x.f - old.unit) < old.unit * 1e-4;
      if (used) X3.yes(key(x), info(x), `No ${w} rate for ${day(x.d)}, a working day. The rate of ${day(old.day)} was used`, 'TCURR-GDATU, BKPF-KURSF'); else X3.no(key(x), info(x), `No ${w} rate for ${day(x.d)}, but the rate was typed in: ${x.f} instead of ${old.unit.toFixed(5)}`, 'BKPF-KURSF'); }
    for (const x of few(sat, 2)) X3.no(key(x), info(x), `Posted on ${day(x.d)}, a Saturday. Rates are only entered from Monday to Friday`, 'TCURR'); }
  // Posting periods that are still open
  const X4 = truth(sys, 'PERIOD_STILL_OPEN', 'settings', 'close the old periods with OB52'), nr = (y, p, n) => +y * n + Math.min(+p, n), seen = new Set();
  for (const t of q('SELECT "BUKRS" b,"OPVAR" o,"PERIV" v FROM "T001" WHERE "OPVAR"<>\'\' ORDER BY 1')) { if (seen.has(t.o)) continue; seen.add(t.o); const f = fiscal(c.end, t.v || 'V3'), now = nr(f.gjahr, f.monat, 12), rows = db.select('T001B', { RRCTY: '0', BUKRS: t.o }, { order: 'MKOAR' }).map(x => ({ ...x, from: nr(x.FRYE1, x.FRPE1, 12), to: nr(x.TOYE1, x.TOPE1, 12) })), text = x => `${x.FRPE1}/${x.FRYE1} to ${x.TOPE1}/${x.TOYE1}`;
    for (const x of rows) if (x.to >= now && now - x.from > 2) X4.yes(`${t.o}/${x.MKOAR}`, [t.o], `Account type ${x.MKOAR} is open from ${text(x)}. It is period ${f.monat}/${f.gjahr}`, 'T001B'); const fine = rows.find(x => !(x.to >= now && now - x.from > 2)); if (fine) X4.no(`${t.o}/${fine.MKOAR}`, [t.o], fine.to < now ? `All closed since ${fine.TOPE1}/${fine.TOYE1}` : `Open from ${text(fine)}: this period and the one before`, 'T001B'); }
  // Entered in a normal period of a year after the last entry in its special periods
  const X5 = truth(sys, 'CLOSED_YEAR_POSTING', 'transactions', 'check who opened the year again and tell the auditor');
  for (const y of q(`SELECT "BUKRS" b,"GJAHR" j,MAX("CPUDT"||"CPUTM") t FROM "BKPF" WHERE "MANDT"=? AND "MONAT">'12' AND "BSTAT"='' GROUP BY 1,2 ORDER BY 1,2`, db.mandt)) { const list = q(`SELECT "BUKRS" b,"BELNR" n,"GJAHR" j,"MONAT" m,"CPUDT" d,"USNAM" u,"BKTXT" x,"CPUDT"||"CPUTM" t FROM "BKPF" WHERE "MANDT"=? AND "BUKRS"=? AND "GJAHR"=? AND "MONAT"='12' AND "BSTAT"='' AND "AWTYP"='BKPF' AND "CPUDT">"BUDAT" ORDER BY "CPUDT","BELNR"`, db.mandt, y.b, y.j);
    for (const x of list) if (x.t > y.t) X5.yes(key(x), info(x), `Period 12/${x.j}, entered on ${day(x.d)} by ${x.u}. The last entry of the closing was on ${day(y.t.slice(0, 8))}`, 'BKPF-CPUDT, MONAT'); for (const x of few(list.filter(x => x.t < y.t && x.x.startsWith('Correction')), 1)) X5.no(key(x), info(x), `Period 12/${x.j}, entered on ${day(x.d)}, before the closing entries`, 'BKPF-CPUDT'); }
  // The rate of another day
  const X6 = truth(sys, 'TAX_RATE_WRONG_DAY', 'transactions', 'reverse the bill and enter it with the rate of its day'), valid = Map.groupBy(q(`SELECT h."VAKEY" v,h."KSCHL" k,h."DATAB" a,h."DATBI" z,p."KBETR" r FROM "KONH" h JOIN "KONP" p ON p."MANDT"=h."MANDT" AND p."KNUMH"=h."KNUMH" WHERE h."MANDT"=? AND h."KAPPL"='TX' AND h."VAKEY" LIKE 'TAXINNIN%' ORDER BY 1,2,3`, db.mandt), x => x.v.slice(8) + x.k), changed = [...valid].filter(([, l]) => l.length > 1);
  for (const code of new Set(changed.map(([k]) => k.slice(0, 2)))) { const old = [], start = changed.find(([k]) => k.startsWith(code))[1][1].a;
    for (const x of q(`SELECT k."BUKRS" b,k."BELNR" n,k."GJAHR" j,k."BLDAT" i,k."BUDAT" d,s."KSCHL" c,s."KBETR" r,MAX(g."LIFNR") l FROM "BSET" s JOIN "BKPF" k ON k."MANDT"=s."MANDT" AND k."BUKRS"=s."BUKRS" AND k."BELNR"=s."BELNR" AND k."GJAHR"=s."GJAHR" JOIN "BSEG" g ON g."MANDT"=k."MANDT" AND g."BUKRS"=k."BUKRS" AND g."BELNR"=k."BELNR" AND g."GJAHR"=k."GJAHR" AND g."KOART"='K' WHERE s."MANDT"=? AND s."MWSKZ"=? AND k."BLART"='KR' AND k."STBLG"='' AND s."BUZEI"='001' GROUP BY 1,2,3 ORDER BY 5,2`, db.mandt, code)) {
      const right = valid.get(code + x.c).find(v => v.a <= x.i && v.z >= x.i)?.r, all = code + ' at ', whole = v => valid.has(code + 'JISG') ? v / 5 : v / 10; if (right !== x.r) X6.yes(key(x), info(x), `Bill of ${day(x.i)}, ${all}${whole(x.r)} %, but ${whole(right)} % was valid on that day`, 'BSET-KBETR, KONP, BKPF-BLDAT'); else if (x.i < start && x.d >= start) X6.no(key(x), info(x), `Bill of ${day(x.i)} entered on ${day(x.d)}, after the change, with ${whole(x.r)} %: the old rate was still right`, 'BKPF-BLDAT'); else if (x.i >= start && x.i < addDays(start, 70)) old.push(x); }
    for (const x of few(old, 2)) X6.no(key(x), info(x), `Bill of ${day(x.i)} with the new rate`, 'BSET-KBETR'); }
}

const n = (db, s, ...a) => db.query(s, ...a)[0].n;
export default {
  needs: ['finance'],
  customizing, history, derive,
  verify(sys, c, assert) {
    const { db } = sys, q = s => db.query(s); assert.deepEqual(sys.edges.bad || [], [], 'every planned step of rows 03 and 05 works');
    assert.deepEqual(q(`SELECT BELNR,WAERS,KURSF FROM BKPF WHERE WAERS='JPY' AND HWAER='INR' AND (KURSF<0.4 OR KURSF>0.8) OR WAERS='KWD' AND HWAER='INR' AND (KURSF<230 OR KURSF>330)`), [], 'rates of yen and dinar are per unit');
    assert.deepEqual(q(`SELECT b.BUKRS,b.BELNR,b.DMBTR,b.WRBTR FROM BSEG b JOIN BKPF k ON k.MANDT=b.MANDT AND k.BUKRS=b.BUKRS AND k.BELNR=b.BELNR AND k.GJAHR=b.GJAHR WHERE k.WAERS='JPY' AND k.BLART IN ('KR','DR') AND ABS(b.DMBTR-b.WRBTR*100*k.KURSF)>1+b.DMBTR/10000`), [], 'yen stand without their decimals');
    assert.deepEqual(q(`SELECT k.BUKRS,k.BELNR FROM BKPF k JOIN T041C t ON t.STGRD=k.STGRD AND t.XNEGP='X' JOIN T001 c ON c.BUKRS=k.BUKRS AND c.XNEGP='X' WHERE k.STBLG<>'' AND k.XREVERSAL='2' AND EXISTS (SELECT 1 FROM BSEG b WHERE b.MANDT=k.MANDT AND b.BUKRS=k.BUKRS AND b.BELNR=k.BELNR AND b.GJAHR=k.GJAHR AND b.XNEGP='')`), [], 'a negative reversal is negative in every line');
    if (n(db, 'SELECT MAX(CPUDT) n FROM BKPF') > '20251231') assert.ok(n(db, `SELECT COUNT(*) n FROM BSAK WHERE WAERS IN ('JPY','KWD') AND BLART IN ('ZP','ZV','KZ')`) > 10, 'bills in yen and dinar are paid');
  },
  covers: {
    build: {
      Yen: db => n(db, "SELECT COUNT(*) n FROM BKPF WHERE WAERS='JPY'"), Dinar: db => n(db, "SELECT COUNT(*) n FROM BKPF WHERE WAERS='KWD'"),
      'Negative postings': db => n(db, "SELECT COUNT(*) n FROM BSEG WHERE XNEGP='X'"), 'More year-end entries': db => n(db, "SELECT COUNT(*) n FROM BKPF WHERE MONAT>'12' AND BSTAT=''"),
    },
    edges: { Rounding: ['AMOUNT_DECIMALS_WRONG', 'TAX_ROUNDED'], 'Rate missing for a day': ['RATE_OLD_USED'], 'Period reopened': ['PERIOD_STILL_OPEN', 'CLOSED_YEAR_POSTING'], 'Tax rate changed mid-year': ['TAX_RATE_WRONG_DAY'] },
  },
};
