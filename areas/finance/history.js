// Two years of deeper finance. Company 3000 does everything itself, in its own calendar. 1000 and 2000 get what buying alone doesn't have: down payments, cheques, parked and recurring documents, accruals, bank work.
import { addDays, daysBetween, pad, r2, sum, weekday } from '../../core/util.js';
import { ACC } from '../../setup/company.js';
import { iban } from '../../modules/fi.js';
import { afterMaster } from './settings.js';
import { taxOf, STATE } from './india.js'; import { homeState } from '../../modules/fi-gst.js';
import { history as newLedger, takeOver } from './ledger.js';
import { pastDe } from './past-de.js';
import { A, DE } from './setup.js';
const HOLIDAYS_DE = new Set(['20250418', '20250421', '20250529', '20250609', '20260403', '20260406', '20260514', '20260525']), FIXED_DE = new Set(['0101', '0501', '1003', '1031', '1224', '1225', '1226', '1231']);
const offDe = d => weekday(d) % 6 === 0 || FIXED_DE.has(d.slice(4)) || HOLIDAYS_DE.has(d), deDay = d => { while (offDe(d)) d = addDays(d, 1); return d; };
const monthOf = d => `${d.slice(4, 6)}/${d.slice(0, 4)}`, lastDay = d => addDays((d.slice(4, 6) === '12' ? +d.slice(0, 4) + 1 + '01' : d.slice(0, 4) + pad(+d.slice(4, 6) + 1, 2)) + '01', -1), before = d => addDays(d.slice(0, 6) + '01', -1);
const must = r => { if (!r.ok) throw new Error('Opening of company 3000: ' + r.message); return r.result; }, kst = k => k.padStart(10, '0');

// ---------- Before December 2024 ----------
export function opening(sys, c) {
  afterMaster(sys, iban);
  const r = sys.rng.fork('finance/opening'), U = sys.users, eve = addDays(c.start, -1), who = { user: U.batch, date: '20240102', time: '071500' }, F = sys.master.finance, bukrs = DE;
  must(sys.run('OB52', who, { bukrs, from: '2023012', to: '2024012' }));
  must(sys.run('FB50', who, { bukrs, budat: '20231231', opening: true, text: 'Opening balance', items: [{ hkont: ACC.bank, shkzg: 'S', wrbtr: 640000 }, { hkont: ACC.equity, shkzg: 'H', wrbtr: 250000 }, { hkont: ACC.retained, shkzg: 'H', wrbtr: 390000 }] }));
  for (const t of ['F.07', 'F.16']) must(sys.run(t, who, { bukrs, gjahr: '2024' }));
  // Not paid yet on 30 November. Everything else of the first eleven months is made in past-de.js.
  const old = F.customers.filter(x => x.from < '20240901'), sup = F.vendors.filter(v => v.from < '20240901' && v.waers === 'EUR' && !v.freq), [ar] = U.by.de_ar, [ap] = U.by.de_ap, some = [];
  for (let i = 0; i < 38; i++) { const k = r.pick(old), late = r.chance(0.12), d = deDay(addDays(eve, -(late ? r.int(90, 240) : r.int(3, 40)))); some.push([d, 'FB70', ar, { kunnr: k.id, bldat: d, bktxt: 'Service call', sgtxt: 'Service call', items: [{ hkont: A.serviceRevenue, wrbtr: r2(k.size * (0.5 + r.next())), mwskz: k.tax }] }]); }
  for (let i = 0; i < 24; i++) { const v = r.pick(sup), d = deDay(addDays(eve, -r.int(3, 28))); some.push([d, 'FB60', ap, { lifnr: v.id, bldat: addDays(d, -2), xblnr: pad(r.int(10000, 99999), 5), bktxt: v.text, items: [{ hkont: v.hkont, kostl: v.kostl, wrbtr: r2(v.lo + r.next() * (v.hi - v.lo) * 0.5), mwskz: v.tax }] }]); }
  let no = 4090; for (const [d, t, user, p] of some.sort((x, y) => x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0)) sys.run(t, { user, date: d, time: pad(r.int(8, 16), 2) + pad(r.int(0, 59), 2) + pad(r.int(0, 59), 2) }, { bukrs, budat: d, opening: true, ...(t === 'FB70' && { xblnr: 'RE24' + pad(no += r.int(1, 3), 5) }), ...p });
  groupBills(sys, c, eve);
  // Recurring entries that were set up earlier. The first ones run in December.
  const start = d => ({ user: U.by.de_head[0], date: d, time: '111500' }), rent = F.vendors.find(v => v.hkont === ACC.rent), car = F.vendors.find(v => v.hkont === A.leasing), over = r.chance(0.5), end = r.pick(['20250630', '20250831', '20250930']);
  must(sys.run('FBD1', start('20241115'), { bukrs, lifnr: rent.id, first: '20241201', last: '20281231', day: 1, budat: '20241115', xblnr: 'MV-2023/14', text: 'Rent Speicherweg 14', items: [{ hkont: rent.hkont, kostl: rent.kostl, wrbtr: rent.base, mwskz: 'V1' }] }));
  must(sys.run('FBD1', start('20241118'), { bukrs, lifnr: car.id, first: '20241215', last: over ? '20991231' : end, day: 15, budat: '20241118', xblnr: 'LV 88120', text: `Leasing vans, until ${monthOf(end)}`, items: [{ hkont: car.hkont, kostl: car.kostl, wrbtr: car.base, mwskz: 'V1' }] }));
  // India: maintenance contracts and a monthly provision
  const fixed = new Set(sys.truth.flatMap(t => /VENDOR/.test(t.kind) ? t.key.split('+') : [])), vs = r.shuffle(sys.master.vendors.filter(v => v.waers === 'INR' && !v.avoid && !v.oneTime && !fixed.has(v.lifnr) && v.from < '20240101')), cc = b => r.pick(sys.master.costCentres.filter(k => (k.bukrs || '1000') === b)).kostl, W = ['Maintenance lift and crane', 'Software maintenance', 'Pest control contract', 'Fire alarm service', 'Rent of copy machines', 'Garden and yard service', 'Water cooler hire', 'Guard service night shift', 'Weighbridge calibration contract', 'Air conditioning service', 'Generator service contract', 'Waste collection', 'Phone system rent', 'Canteen equipment hire'], plan = r.shuffle(W);
  const ends = ['20250331', '20250531', '20250731', '20250930', '20251231', '20260331'], wrong = r.int(6, 8), late = new Set(r.shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]).slice(0, wrong));
  for (const [i, text] of plan.entries()) { const b = i % 3 === 2 ? '2000' : '1000', v = vs.find(x => x.bukrs.includes(b)); if (!v) continue; vs.splice(vs.indexOf(v), 1); const until = i < 11 ? r.pick(ends) : '20271231', bad = late.has(i), on = addDays('20241104', i % 5 + 7 * Math.floor(i / 5));
    must(sys.run('FBD1', { user: U.controller, date: on, time: '15' + pad(r.int(0, 59), 2) + '20' }, { bukrs: b, lifnr: v.lifnr, first: '202412' + pad(5 + i * 3 % 22, 2), last: bad ? r.pick(['20991231', '20991231', '20301231']) : until, budat: on, xblnr: 'AMC/' + r.int(100, 999), text: `${text}, until ${monthOf(until)}`, items: [{ hkont: ACC.repairs, kostl: cc(b), wrbtr: r.int(8, 90) * 500, mwskz: taxOf(sys.db, v.lifnr, b) }] })); }
  must(sys.run('FBD1', { user: U.controller, date: '20241112', time: '161000' }, { bukrs: '1000', first: '20241227', last: '20271231', day: 27, budat: '20241112', text: 'Bonus provision', items: [{ hkont: A.salary, shkzg: 'S', kostl: cc('1000'), wrbtr: r.int(8, 20) * 10000 }, { hkont: A.provisions, shkzg: 'H', wrbtr: 0 }].map((x, _, a) => ({ ...x, wrbtr: a[0].wrbtr })) }));
}

// What company 2000 owed company 1000 for pumps on the last day, in both books. 1000 sends the bill, 2000 enters it a week later. past.js gives the bills of 1000 their billing numbers.
function groupBills(sys, c, eve) {
  const { db } = sys, U = sys.users, r = sys.rng.fork('finance/group'), lifnr = db.one('LFA1', { VBUND: 'C1000' })?.LIFNR; if (!lifnr || !db.count('KNB1', { KUNNR: 'C2000', BUKRS: '1000' }) || !db.count('LFB1', { LIFNR: lifnr, BUKRS: '2000' })) return;
  const work = d => { while (weekday(d) === 0) d = addDays(d, -1); return d; }, clock = () => pad(r.int(9, 17), 2) + pad(r.int(0, 59), 2) + pad(r.int(0, 59), 2); let no = 9700000 + r.int(1, 9999);
  for (const back of [68, 60, 53, 46, 39, 32, 25, 18, 12]) {
    const d = work(addDays(eve, -back - r.int(0, 3))), on = work(addDays(d, r.int(6, 11))), net = r.int(29000, 44000) * 100, wrbtr = r2(net * 1.18), xblnr = pad(++no, 10), year = '2024';
    must(sys.run('F-22', { user: U.batch, date: eve, time: '050500' }, { bukrs: '1000', kunnr: 'C2000', bldat: d, budat: d, xblnr, opening: true, items: [{ hkont: ACC.openingStock, wrbtr }] }));
    let mm = +(db.query(`SELECT MAX(SUBSTR("AWKEY",1,10)) n FROM "BKPF" WHERE "MANDT"=? AND "AWTYP"='RMRP' AND "GJAHR"=? AND "BUDAT"<=?`, db.mandt, year, on)[0].n || 5105600000) + 1; while (db.count('BKPF', { AWTYP: 'RMRP', AWKEY: mm + year })) mm++;
    must(sys.run('FB60', { user: r.pick(U.ap), date: on, time: clock() }, { bukrs: '2000', lifnr, bldat: d, budat: on, xblnr, opening: true, blart: 'RE', tcode: 'MIRO', awtyp: 'RMRP', awkey: mm + year, glvor: 'RMRP', items: [{ hkont: ACC.grir, wrbtr: net, mwskz: taxOf(sys.db, lifnr, '2000'), zuonr: '45000' + pad(r.int(11000, 29900), 5) }] }));
  }
}

// ---------- The two years ----------
export function history(h) {
  pastDe(h.sys, h.c, addDays(h.c.start, -1)); takeOver(h.sys, h.c); newLedger(h);
  const { sys, c, q, last, U, m, rng: r, mostly } = h, { db } = sys, F = m.finance, [AP] = U.by.de_ap, [AR] = U.by.de_ar, [HEAD] = U.by.de_head, run = h.run, INDIA = c.companies.map(x => x.bukrs), days = daysBetween(c.start, last) + 1;
  const clock = () => pad(r.weighted([[8, 9], [9, 14], [10, 14], [11, 12], [12, 5], [13, 9], [14, 12], [15, 10], [16, 5]]), 2) + pad(r.int(0, 59), 2) + pad(r.int(0, 59), 2), at = (d, t, fn) => { if (d <= last && d >= c.start) q.push(d, t, fn); };
  // Work in Hamburg some days later, on a German working day. Same day means later that day.
  const de = (from, wait, fn) => { const [day, time] = typeof from === 'string' ? [from] : [from.date, from.time], d = deDay(addDays(day, Math.max(0, Math.round(wait)))); at(d, d === day && time ? h.later(time) : clock(), fn); }, india = (from, wait, fn) => { const d = addDays(from.date || from, Math.max(0, Math.round(wait))); if (d <= last) h.plan(from, wait, fn); };
  const bank = (bukrs, e) => { if (e.date <= last) ((sys.bank ||= {})[bukrs] ||= { events: [] }).events.push(e); return e; }, cc = b => r.pick(m.costCentres.filter(k => (k.bukrs || '1000') === b)).kostl, some = (n, lo, hi) => Array.from({ length: n }, () => r2(r.int(lo, hi) + r.int(0, 99) / 100));
  const open = (bukrs, hkont, w = {}) => db.select('BSIS', { BUKRS: bukrs, HKONT: hkont, ...w }, { order: 'GJAHR, BELNR, BUZEI' }), item = (table, x) => ({ table, belnr: x.BELNR, gjahr: x.GJAHR, buzei: x.BUZEI }), per = d => { const y = d.slice(0, 4); return y + '0' + d.slice(4, 6); };
  const once = (n, p) => Array.from({ length: n }, () => 0).reduce(s => s + (r.chance(p) ? 1 : 0), 0), spread = (n, from = 5, to = days - 8) => to <= from ? [] : Array.from({ length: Math.round(n * Math.min(1, days / 730) + (days < 730 ? r.next() : 0)) }, () => addDays(c.start, r.int(from, to))).sort();
  let bill = r.int(4210, 4290), report = r.int(20100, 30900); const invoiceNo = e => 'RE' + e.date.slice(2, 4) + pad(++bill, 5), paid = new Set();

  // ===== Company 3000 =====
  const mistakes = { copy: r.int(4, 8), fixed: r.int(2, 4) }, copyDays = new Set(spread(mistakes.copy + mistakes.fixed, 20)); let copies = 0;
  function service(e, k, text, wrbtr, contract) {
    const no = invoiceNo(e), p = { bukrs: DE, kunnr: k.id, bldat: e.date, budat: e.date, xblnr: no, bktxt: text, sgtxt: text, items: [{ hkont: A.serviceRevenue, wrbtr, mwskz: k.tax }] }, x = run(e, 'FB70', AR, p); if (!x.ok) return;
    const inv = x.result; if (r.chance(0.978)) collect(e, k, inv); if (contract) return;
    // The same service report is billed a second time. Some of these are noticed.
    const due = [...copyDays].find(d => d <= e.date); if (due && wrbtr > 600) { copyDays.delete(due); const noticed = ++copies % 3 === 0; de(e, r.int(2, 16), f => { const no2 = invoiceNo(f), y = run(f, 'FB70', AR, { ...p, bldat: f.date, budat: f.date, xblnr: no2 }); if (y.ok && noticed) de(f, r.int(2, 9), g => paid.has(y.result.belnr + y.result.gjahr) || run(g, 'FB08', HEAD, { bukrs: DE, belnr: y.result.belnr, gjahr: y.result.gjahr, budat: g.date, stgrd: '01' })); else if (y.ok && r.chance(0.5)) collect(f, k, y.result); }); return; }
    if (r.chance(0.035)) de(e, r.int(3, 18), f => { if (paid.has(inv.belnr + inv.gjahr)) return; run(f, 'FB75', AR, { bukrs: DE, kunnr: k.id, bldat: f.date, budat: f.date, xblnr: 'GS' + f.date.slice(2, 4) + pad(r.int(100, 999), 5), bktxt: 'Credit for ' + no, sgtxt: 'Credit for ' + no, rebzg: inv.belnr, rebzj: inv.gjahr, rebzz: '001', items: [{ hkont: A.serviceRevenue, wrbtr: r2(wrbtr * r.pick([0.05, 0.1, 0.2])), mwskz: k.tax }] }); });
    else if (r.chance(0.02)) de(e, r.int(1, 6), f => run(f, 'FB02', AR, { bukrs: DE, belnr: inv.belnr, gjahr: inv.gjahr, buzei: '001', sgtxt: text + ', order no. ' + r.int(1000, 9999) }));
  }
  // The customer pays: usually with our numbers in the text, sometimes without, now and then several invoices together.
  function collect(e, k, inv) {
    const line = db.select('BSID', { BUKRS: DE, KUNNR: k.id, BELNR: inv.belnr }, { fields: ['ZFBDT', 'ZBD1T', 'ZBD1P', 'ZBD2T'] })[0]; if (!line) return; const early = line.ZBD1P && r.chance(0.6), net = daysBetween(e.date, line.ZFBDT) + +(line.ZBD2T || line.ZBD1T), day = deDay(addDays(e.date, Math.max(3, early ? r.int(6, 13) : net + k.slow + r.int(-3, 6))));
    at(day, '070000', f => {
      const list = db.select('BSID', { BUKRS: DE, KUNNR: k.id, UMSKZ: '', BSTAT: '' }, { order: 'GJAHR, BELNR', fields: ['BELNR', 'GJAHR', 'BUZEI', 'XBLNR', 'WRBTR', 'SHKZG', 'ZFBDT', 'ZBD1T', 'ZBD1P', 'ZBD2T', 'REBZG', 'BUDAT'] }).filter(x => !paid.has(x.BELNR + x.GJAHR) && x.BUDAT <= f.date), me = list.find(x => x.BELNR === inv.belnr && x.GJAHR === inv.gjahr); if (!me) return;
      const more = r.chance(0.2) ? list.filter(x => x !== me && x.SHKZG === 'S' && addDays(x.ZFBDT, +(x.ZBD2T || x.ZBD1T)) <= addDays(f.date, 4)).slice(0, 3) : [], all = [me, ...more], credit = list.filter(x => x.SHKZG === 'H' && all.some(i => i.BELNR === x.REBZG)); all.push(...credit);
      const off = x => x.SHKZG === 'S' && x.ZBD1P && f.date <= addDays(x.ZFBDT, +x.ZBD1T + 1) ? r2(x.WRBTR * x.ZBD1P / 100) : 0, disc = r2(sum(all, off)), amount = r2(sum(all, x => x.SHKZG === 'S' ? x.WRBTR : -x.WRBTR) - disc); if (amount <= 0) return; all.forEach(x => paid.add(x.BELNR + x.GJAHR));
      const clear = !r.chance(0.055), refs = all.map(x => x.XBLNR).join(' '), ev = bank(DE, { date: f.date, int: clear ? 'CUST' : 'UNKN', amount, partner: k.name.slice(0, 55), text: clear ? [refs, k.name] : [r.pick(['Payment as agreed', 'Zahlung', 'Your invoice of last month', 'Rechnung', 'Service']) + ' ' + k.name, ''] });
      const work = (g, tries) => { if (!ev.found) return tries < 5 && de(g, 3, z => work(z, tries + 1)); const { kukey, esnum } = ev.found; if (db.one('FEBEP', { KUKEY: kukey, ESNUM: esnum }).EPERL) return; run(g, 'FEBAN', AR, { kukey, esnum, budat: g.date, blart: 'DZ', auglv: 'EINGZAHL', kunnr: k.id, text: 'Incoming payment', items: all.map(x => item('BSID', x)), lines: disc ? [{ hkont: ACC.cashDiscount, shkzg: 'S', wrbtr: disc }] : [] }); };
      if (clear || !r.chance(0.09)) de(f, clear ? 6 : r.quantile([[0, 3], [0.6, 9], [0.9, 28], [1, 62]]), g => work(g, 0)); // the rest is never sorted out
    });
  }
  const released = (e, d, fn) => (sys.other?.released ?? ((f, k, go) => go(f)))(e, d, fn); // a parked document waits for its release (areas/approvals)
  function germanBill(e, v, text = v.text, share = r.next() ** 2) {
    const wrbtr = r2(v.freq ? v.base * (0.94 + r.next() * 0.12) : v.lo + share * (v.hi - v.lo)), p = { bukrs: DE, lifnr: v.id, bldat: addDays(e.date, -r.int(0, 6)), budat: e.date, waers: v.waers, xblnr: r.pick(['R-', 'RG', '', '2']) + e.date.slice(2, 4) + pad(r.int(1, 99999), 5), bktxt: text, items: [{ hkont: v.hkont, kostl: v.kostl, wrbtr, mwskz: v.tax }], ...(r.chance(0.02) && { zlspr: 'A' }) };
    if (p.bldat < v.from) return; if (r.chance(0.07)) { const x = run(e, 'FV60', AP, { ...p, text }); if (x.ok && !r.chance(0.09)) de(e, r.quantile([[0, 0], [0.7, 4], [1, 16]]), g => released(g, x.result, f => run(f, 'FBV0', HEAD, { bukrs: DE, belnr: x.result.belnr, gjahr: x.result.gjahr, ...(p.budat.slice(0, 6) !== f.date.slice(0, 6) && p.budat.slice(0, 4) === f.date.slice(0, 4) && { budat: f.date }) }))); return; }
    const x = run(e, 'FB60', AP, p); if (x.ok && p.zlspr) de(e, r.int(5, 30), f => db.count('BSIK', { BUKRS: DE, LIFNR: v.id, BELNR: x.result.belnr, GJAHR: x.result.gjahr }) && run(f, 'FB02', AP, { ...x.result, gross: undefined, buzei: '001', zlspr: '' }));
    return x;
  }
  const contracts = F.customers.filter(k => k.contract), adhoc = F.vendors.filter(v => !v.freq), monthly = F.vendors.filter(v => v.freq === 'monthly'), regular = F.customers.map((k, i) => [k, 1 / (i % 17 + 3)]);
  // The average invoice has to pay the salaries and the office. Where the customers came out too small for that, they all buy a little more.
  const busy = Math.max(1, 4300 / (sum(regular, ([k, w]) => k.from < c.start ? k.size * w : 0) / sum(regular, x => x[1])));
  for (let d = c.start; d <= last; d = addDays(d, 1)) {
    const dd = +d.slice(6), mm = d.slice(4, 6), y = d.slice(0, 4), wd = weekday(d);
    if (dd === 1) {
      at(d, '000300', e => { const p = before(d); run(e, 'OB52', HEAD, { bukrs: DE, from: per(p), to: per(d), ...(mm === '02' && { from2: String(y - 1) + '013', to2: String(y - 1) + '016' }), ...(mm === '04' && { from2: per(d), to2: per(d) }) }); if (mm === '01') for (const t of ['F.07', 'F.16']) run(e, t, HEAD, { bukrs: DE, gjahr: y }); });
      for (const k of contracts) if (k.from < d) de(d, r.int(0, 4), e => service(e, k, `Maintenance contract ${monthOf(d)}`, k.contract, true));
      for (const v of monthly) if (v.from < d) de(d, r.int(2, 20), e => germanBill(e, v, `${v.text} ${monthOf(before(d))}`));
      if (r.chance(0.95)) bank(DE, { date: deDay(d), int: 'CHRG', amount: -some(1, 14, 62)[0], text: ['Account charges ' + monthOf(before(d))] }); if (['01', '04', '07', '10'].includes(mm)) bank(DE, { date: deDay(d), int: 'INTR', amount: some(1, 40, 900)[0], text: ['Interest ' + monthOf(before(d))] });
      de(addDays(d, 23), 0, salaries); de(addDays(d, 8), 0, taxes);
    }
    if (dd === 1 || dd === 15) at(d, '050000', e => run(e, 'F.14', U.batch, { bukrs: [DE], to: d }));
    if (!offDe(d)) {
      for (let i = once(5, 0.42); i > 0; i--) at(d, clock(), e => { const k = r.weighted(regular); if (k.from >= e.date) return; const no = ++report; service(e, k, r.pick(['Service call', 'Repair on site', 'Commissioning', 'Inspection', 'Spare parts and fitting']) + ' SR' + no, r2(Math.max(180, k.size * busy * (0.35 + r.next() * 1.3)))); });
      for (let i = once(3, 0.45); i > 0; i--) at(d, clock(), e => { const v = r.pick(adhoc); if (v.from < e.date) germanBill(e, v); });
      if (wd === 2 || wd === 5) at(d, '063' + r.int(0, 9) + '10', e => run(e, 'FF_5', U.batch, { bukrs: DE, budat: d }));
      if (wd === 3) at(d, '16' + pad(r.int(5, 50), 2) + '00', payRun);
    }
  }
  function payRun(e) {
    const due = db.select('BSIK', { BUKRS: DE, SHKZG: 'H', UMSKZ: '', ZLSPR: '', BUDAT: { op: '<', v: e.date } }, { fields: ['LIFNR', 'BELNR', 'BUDAT', 'ZFBDT', 'ZBD1T', 'ZBD2T'] }).filter(x => addDays(x.ZFBDT, +(x.ZBD2T || x.ZBD1T)) < addDays(e.date, 7)), hold = due.length > 3 && r.chance(0.3) ? [r.pick(due)].map(x => ({ lifnr: x.LIFNR, belnr: x.BELNR })) : undefined;
    const x = run(e, 'F110', AP, { laufi: 'D' + DE, budat: e.date, nedat: addDays(e.date, 7), bukrs: [DE], hold }); if (!x.ok) return;
    for (const p of x.result.payments) { if (p.chect) bank(DE, { date: deDay(addDays(e.date, r.int(3, 20))), int: 'CHOU', chect: p.chect }); else if (p.waers === 'EUR' && r.chance(0.012)) sentBack(e, DE, p, HEAD, HEAD); }
  }
  // The bank could not deliver a transfer. The clearing is taken back, the vendor's bank details are corrected and the next run pays again.
  function sentBack(e, bukrs, p, user, clerk) {
    const wait = bukrs === DE ? de : india; wait(e, r.int(6, 9), f => { if (db.count('BSIS', { BUKRS: bukrs, HKONT: ACC.bankOut, BELNR: p.belnr, GJAHR: p.gjahr })) return; const ev = bank(bukrs, { date: f.date, int: 'RETN', amount: p.amount, partner: '', text: [`Return ${p.belnr}`, 'Account closed'] }), work = (g, n) => {
      const ob = ev.found; if (!ob) return n < 5 && wait(g, 3, z => work(z, n + 1)); const a = run(g, 'FBRA', clerk, { bukrs, augbl: p.belnr, gjahr: p.gjahr }); if (!a.ok) return; const x = db.select('BSIK', { BUKRS: bukrs, LIFNR: p.lifnr, BELNR: p.belnr, GJAHR: p.gjahr }, { fields: ['WRBTR'] })[0], disc = r2(x.WRBTR - p.amount); run({ ...g, time: h.later(g.time) }, 'FEBAN', user, { lines: disc ? [{ hkont: ACC.cashDiscount, shkzg: 'S', wrbtr: disc }] : [], kukey: ob.kukey, esnum: ob.esnum, budat: g.date, text: 'Returned payment', items: [{ table: 'BSIK', belnr: p.belnr, gjahr: p.gjahr, buzei: '001' }] });
      const b = db.one('LFBK', { LIFNR: p.lifnr }); if (b) { const f2 = { ...g, time: h.later(h.later(g.time)) }; run(f2, 'FK02', bukrs === DE ? HEAD : U.masterData[0], { lifnr: p.lifnr, bukrs, bank: { old: { banks: b.BANKS, bankl: b.BANKL, bankn: b.BANKN }, new: { bankn: digits(b.BANKN) } } }); } }; wait(f, r.int(3, 6), g => work(g, 0)); });
  }
  const digits = n => n.replace(/\d/g, (x, i) => i < 3 ? x : String(r.int(0, 9)));
  function salaries(e) {
    const s = monthOf(e.date), gross = [['301100', 24000, 26500], ['301200', 27000, 31500], ['302100', 15000, 17500], ['309100', 17500, 19500]].map(([k, lo, hi]) => ({ hkont: A.salary, kostl: kst(k), shkzg: 'S', wrbtr: some(1, lo, hi)[0] })), t = r2(sum(gross, x => x.wrbtr)), social = r2(t * 0.205), tax = r2(t * 0.168), own = r2(t * 0.202), z = 'PAY' + e.date.slice(0, 6);
    const x = run(e, 'FB50', HEAD, { bukrs: DE, budat: e.date, text: 'Salaries ' + s, items: [...gross, { hkont: A.socialCost, kostl: kst('309100'), shkzg: 'S', wrbtr: social }, { hkont: A.wageTax, shkzg: 'H', wrbtr: tax, zuonr: z }, { hkont: A.social, shkzg: 'H', wrbtr: r2(social + own), zuonr: z }, { hkont: A.netPay, shkzg: 'H', wrbtr: r2(t - tax - own), zuonr: z }] }); if (!x.ok) return;
    const line = buzei => [{ table: 'BSIS', ...x.result, buzei }], pay = (wait, buzei, amount, text) => de(e, wait, f => run(f, 'F-04', HEAD, { bukrs: DE, budat: f.date, text, items: line(buzei), lines: [{ hkont: ACC.bank, shkzg: 'H', wrbtr: amount, valut: f.date }] })); pay(2, '008', r2(t - tax - own), 'Net pay ' + s); pay(16, '006', tax, 'Wage tax ' + s);
    const ev = bank(DE, { date: deDay(addDays(e.date, 3)), int: 'DEBI', amount: -r2(social + own), partner: 'Health insurance', text: ['Social insurance ' + s] }), work = (g, n) => { if (!ev.found) return n < 4 && de(g, 2, z2 => work(z2, n + 1)); run(g, 'FEBAN', HEAD, { ...ev.found, budat: g.date, text: 'Social insurance ' + s, items: line('007') }); }; de(e, 7, g => work(g, 0));
  }
  // VAT of the month before: output less input tax is moved to one account and paid by the 10th.
  function taxes(e) {
    const p = before(e.date), f = p.slice(0, 4), items = [A.ust19, A.vst19, A.vst7].map(k => [k, r2(sum(db.select('GLT0', { BUKRS: DE, RYEAR: f, RACCT: k }), g => g['HSL' + p.slice(4, 6)]))]).filter(x => x[1]).map(([hkont, v]) => ({ hkont, shkzg: v > 0 ? 'H' : 'S', wrbtr: Math.abs(v) })), due = r2(sum(items, x => x.shkzg === 'S' ? x.wrbtr : -x.wrbtr)); if (!items.length || !due) return;
    const x = run(e, 'FB50', HEAD, { bukrs: DE, budat: p, bldat: e.date, text: 'VAT return ' + monthOf(p), items: [...items, { hkont: A.vat, shkzg: due > 0 ? 'H' : 'S', wrbtr: Math.abs(due), zuonr: p.slice(0, 6) }] }); if (!x.ok) return;
    run({ ...e, time: h.later(e.time) }, 'F-04', HEAD, { bukrs: DE, budat: e.date, text: 'VAT ' + monthOf(p), items: [{ table: 'BSIS', ...x.result, buzei: pad(items.length + 1, 3) }], lines: [{ hkont: ACC.bank, shkzg: due > 0 ? 'H' : 'S', wrbtr: Math.abs(due), valut: e.date }] });
  }
  // Customers who pay in advance, and advances to suppliers
  for (const d of spread(26, 10)) de(d, 0, e => { const k = r.pick(F.customers.filter(x => x.from < e.date && x.tax === 'A1')), wrbtr = r.int(4, 40) * 250, no = 'AN' + e.date.slice(2, 4) + pad(r.int(100, 9999), 5), x = run(e, 'F-29', AR, { bukrs: DE, kunnr: k.id, budat: e.date, wrbtr, xblnr: no, text: 'Advance ' + no }); if (x.ok && !r.chance(0.08)) de(e, r.int(18, 70), f => { const text = 'Overhaul, advance ' + no, y = run(f, 'FB70', AR, { bukrs: DE, kunnr: k.id, bldat: f.date, budat: f.date, xblnr: invoiceNo(f), bktxt: 'Final invoice', sgtxt: text, items: [{ hkont: A.serviceRevenue, wrbtr: r2(wrbtr * (1.4 + r.next() * 2)), mwskz: 'A1' }] }); if (y.ok) de(f, r.int(0, 2), g => run(g, 'F-39', AR, { bukrs: DE, kunnr: k.id, budat: g.date, text, items: [{ ...x.result, buzei: '002' }], invoice: { ...y.result } })); }); });
  for (const d of spread(16, 10)) de(d, 0, e => { const v = r.pick(adhoc.filter(x => x.hi > 3000 && x.waers === 'EUR' && x.from < e.date)); if (!v) return; const wrbtr = r2(v.hi * r.pick([0.2, 0.3, 0.4])), x = run(e, 'F-47', AP, { bukrs: DE, lifnr: v.id, budat: e.date, wrbtr, xblnr: 'AZ' + r.int(1000, 9999), text: 'Advance ' + v.text }); if (!x.ok) return; de(e, r.int(1, 6), f => { const y = run(f, 'F-48', AP, { bukrs: DE, lifnr: v.id, budat: f.date, request: { belnr: x.result.belnr, gjahr: x.result.gjahr }, zlsch: 'U' }); if (y.ok && !r.chance(0.12)) de(f, r.int(15, 60), g => { const z = run(g, 'FB60', AP, { bukrs: DE, lifnr: v.id, bldat: g.date, budat: g.date, xblnr: 'SR' + r.int(10000, 99999), bktxt: v.text, items: [{ hkont: v.hkont, kostl: v.kostl, wrbtr: r2(v.hi * (0.8 + r.next() * 0.4)), mwskz: v.tax }] }); if (z.ok) de(g, r.int(0, 3), k => run(k, 'F-54', AP, { bukrs: DE, lifnr: v.id, budat: k.date, text: 'Advance settled', items: [y.result], invoice: { ...z.result } })); }); }); });

  // ===== All companies: the end of the month =====
  const clerkOf = b => b === DE ? HEAD : b === '2000' ? U.accountant : r.pick([U.controller, U.accountant]), wait = b => b === DE ? de : india, months = []; for (let d = c.start.slice(0, 6) + '01'; d <= last; d = addDays(lastDay(d), 1)) months.push(d);
  const skipped = new Map([...INDIA, DE].map(b => [b, months.length > 5 ? r.shuffle(months.slice(2, -2)).slice(0, Math.ceil(r.int(...{ 1000: [5, 6], 2000: [2, 3], [DE]: [1, 2] }[b]) * Math.min(1, months.length / 24))) : []])); // some valuations are forgotten
  // November was closed by the same people at the start of December
  const nov = addDays(c.start, -1); for (const b of INDIA) at(h.workday(addDays(c.start, 1)), clock(), e => { const u = clerkOf(b); run(e, 'F.05', u, { bukrs: b, date: nov, back: c.start }); run({ ...e, time: h.later(e.time) }, 'F.19', u, { bukrs: b, date: nov, back: c.start }); });
  const partners = [['1000', '2000', 'INR', 380000, 760000, 'Shared services'], ['1000', DE, 'EUR', 9000, 17000, 'Engineering support'], [DE, '1000', 'EUR', 2500, 7000, 'Warranty work'], [DE, '2000', 'EUR', 800, 3400, 'Trade fair costs'], ['2000', DE, 'EUR', 700, 2600, 'Export handling']]; let ic = r.int(1040, 1090);
  for (const d of months) {
    const end = lastDay(d), next = addDays(end, 1), when = b => b === DE ? deDay(addDays(end, 2)) : h.workday(addDays(end, 2));
    for (const b of [...INDIA, DE]) {
      // Costs of the month that are not billed yet
      for (let i = r.int(b === '1000' ? 2 : 0, b === '1000' ? 4 : 2); i > 0; i--) { const t = r.pick(['Electricity', 'Legal fees', 'Freight', 'Temporary staff', 'Travel']), k = { Electricity: A.power, 'Legal fees': A.legal, Freight: ACC.freight, 'Temporary staff': ACC.services, Travel: A.travel }[t], w = b === DE ? r.int(4, 60) * 100 : r.int(6, 120) * 2500; wait(b)(addDays(end, -r.int(0, 2)), 0, e => { if (e.date.slice(0, 6) > next.slice(0, 6)) return; const budat = e.date > end ? end : e.date; run(e, 'FBS1', clerkOf(b), { bukrs: b, budat, stodt: next, text: `Accrual ${t} ${monthOf(d)}`, items: [{ hkont: k, kostl: b === DE ? kst('309100') : cc(b), shkzg: 'S', wrbtr: w }, { hkont: A.provisions, shkzg: 'H', wrbtr: w }] }); }); }
      at(when(b), clock(), e => { const u = clerkOf(b); if (!skipped.get(b).includes(d)) run(e, 'F.05', u, { bukrs: b, date: end, back: next }); if (b !== DE) run({ ...e, time: h.later(e.time) }, 'F.19', u, { bukrs: b, date: end, back: next }); });
      at(b === DE ? deDay(addDays(end, 4)) : h.workday(addDays(end, 4)), clock(), e => run(e, 'F.81', b === DE ? HEAD : U.accountant, { bukrs: b, to: next }));
      if (b !== DE) at(h.workday(d.slice(0, 6) + '08'), '150500', e => challan(e, b));
    }
    // Costs between the companies: one entry in both books, or each side on its own, with the usual mistakes
    for (const [from, to, waers, lo, hi, text] of partners) {
      if (lo < 1000 && !r.chance(0.6)) continue; const no = `IC${pad(++ic, 5)}-${d.slice(2, 6)}`, wrbtr = r2(r.int(lo, hi) + r.int(0, 99) / 100), dayOf = b => b === DE ? deDay(addDays(end, -r.int(1, 4))) : h.workday(addDays(end, -r.int(1, 5))), u = clerkOf(from), cost = { hkont: A.groupCost, shkzg: 'S', kostl: to === DE ? kst('309100') : cc(to) }, gain = { hkont: A.recharge, shkzg: 'H' }, day = dayOf(from); if (day.slice(0, 6) !== d.slice(0, 6)) continue;
      if (r.chance(0.6)) { at(day, clock(), e => { const x = run(e, 'FB01', u, { bukrs: from, budat: e.date, waers, xblnr: no, text: `${text} ${monthOf(d)}`, items: [{ ...gain, wrbtr, vbund: 'C' + to }, { ...cost, bukrs: to, wrbtr, vbund: 'C' + from }] }); if (x.ok && r.chance(0.04)) wait(from)(e, r.int(1, 4), f => { if (f.date.slice(0, 6) === e.date.slice(0, 6)) run(f, 'FBU8', u, { bvorg: x.result.bvorg, stgrd: '01', budat: f.date }); }); }); continue; }
      const kind = r.weighted([['same', 50], ['late', 14], ['amount', 20], ['missing', 16]]), other = kind !== 'amount' ? wrbtr : r.chance(0.5) ? Math.round(wrbtr) : r2(wrbtr + r.pick([-1, 1]) * r.pick([90, 270, 900, 100])), acct = (a, b) => db.one('T001U', { VBUKR: a, ABUKR: b, KOMOK: '' }).KONTS;
      at(day, clock(), e => run(e, 'FB50', u, { bukrs: from, budat: e.date, waers, xblnr: no, text: `${text} ${monthOf(d)}`, items: [{ hkont: acct(from, to), shkzg: 'S', wrbtr, zuonr: no, vbund: 'C' + to }, { ...gain, wrbtr, vbund: 'C' + to }] }));
      if (kind !== 'missing') { const late = kind === 'late' ? r.int(8, 24) : r.int(0, 2), g = to === DE ? deDay(addDays(day, late)) : h.workday(addDays(day, late)); at(g, clock(), e => run(e, 'FB50', clerkOf(to), { bukrs: to, budat: kind !== 'late' && e.date > end ? end : e.date, waers, xblnr: no, text: `${text} ${monthOf(d)}`, items: [{ ...cost, wrbtr: other, vbund: 'C' + from }, { hkont: acct(to, from), shkzg: 'H', wrbtr: other, zuonr: no, vbund: 'C' + from }] })); }
    }
    if (['03', '06', '09', '12'].includes(d.slice(4, 6))) for (const [a, b] of [['1000', '2000'], ['1000', DE], ['2000', DE]]) at(h.workday(addDays(next, 11)), '143000', e => settle(e, a, b, end));
  }
  // Once a quarter the companies compare their clearing accounts. What agrees is paid, what doesn't stays open.
  function settle(e, a, b, until) {
    const acct = (x, y) => db.one('T001U', { VBUKR: x, ABUKR: y, KOMOK: '' }).KONTS, mine = Map.groupBy(open(a, acct(a, b), { BUDAT: { op: '<=', v: until } }).filter(x => x.XBLNR), x => x.XBLNR), yours = Map.groupBy(open(b, acct(b, a), { BUDAT: { op: '<=', v: until } }).filter(x => x.XBLNR), x => x.XBLNR), net = l => r2(sum(l, x => x.SHKZG === 'S' ? x.WRBTR : -x.WRBTR)), same = [...mine].filter(([k, l]) => yours.has(k) && net(l) === -net(yours.get(k)));
    if (!same.length) return; const amount = r2(sum(same, x => net(x[1]))), waers = same[0][1][0].WAERS; if (!amount) return; const text = `Settlement ${monthOf(until)}`;
    for (const [i, bukrs, sets, v] of [[0, a, same.map(x => x[1]), amount], [1, b, same.map(x => yours.get(x[0])), -amount]]) run({ ...e, time: pad(+e.time + i * 1700, 6) }, 'F-04', bukrs === DE ? HEAD : U.accountant, { bukrs, budat: e.date, waers, text, items: sets.flat().map(x => item('BSIS', x)), lines: [{ hkont: ACC.bank, shkzg: v > 0 ? 'S' : 'H', wrbtr: Math.abs(v), valut: e.date }] });
  }
  function challan(e, bukrs) { const x = db.select('BSIS', { BUKRS: bukrs, HKONT: ACC.tds, SHKZG: 'S', BUDAT: { op: '>=', v: addDays(e.date, -12) } }, { order: 'BUDAT DESC', limit: 5 }).find(i => /^TDS payment/.test(i.SGTXT)); if (x) run(e, 'J1INCHLN', U.accountant, { bukrs, budat: e.date, payment: { belnr: x.BELNR, gjahr: x.GJAHR, buzei: x.BUZEI }, challan: pad(r.int(1, 99999), 5) }); }

  // ===== 1000 and 2000 =====
  // For the bank: cheques of the last payment run come back after some days or weeks. A few never do.
  const known = new Map();
  for (let d = c.start; d <= last; d = addDays(d, 1)) {
    const wd = weekday(d); if (wd === 3) at(d, '233000', e => INDIA.forEach(b => { newCheques(e, b); for (const x of db.select('REGUH', { LAUFD: d, LAUFI: 'W' + b, XVORL: '', RZAWE: 'T' }, { order: 'LIFNR, VBLNR', fields: ['VBLNR', 'LIFNR', 'RWBTR'] })) if (r.chance(0.006)) sentBack(e, b, { belnr: x.VBLNR, gjahr: db.select('BSAK', { BUKRS: b, LIFNR: x.LIFNR, AUGDT: d, AUGBL: x.VBLNR }, { limit: 1, fields: ['AUGGJ'] })[0].AUGGJ, lifnr: x.LIFNR, amount: -x.RWBTR }, U.accountant, mostly(U.ap)); })); if (d.slice(6) === '01' || d.slice(6) === '15' || d.slice(6) === '27') at(d, '051000', e => run(e, 'F.14', U.batch, { bukrs: INDIA, to: d })); if (h.off(d)) continue;
    if (r.chance(0.17)) at(d, h.clock(), advance); if (r.chance(0.24)) at(d, h.clock(), parked); if (r.chance(0.2)) at(d, h.clock(), received); if (r.chance(0.12)) at(d, h.clock(), edited); if (r.chance(0.04)) at(d, h.clock(), byHand);
    if (d.slice(6) === '28') for (const b of INDIA) { bank(b, { date: d, int: 'CHRG', amount: -some(1, 400, 5200)[0], text: ['Bank charges ' + monthOf(d)] }); at(h.workday(addDays(d, 9)), h.clock(), e => charges(e, b)); }
  }
  function charges(e, bukrs) { for (const x of db.select('BSIS', { BUKRS: bukrs, HKONT: A.unknown }, { order: 'GJAHR, BELNR' }).filter(x => /^Bank charges/.test(x.SGTXT))) { const k = db.select('FEBEP', { KUKEY: x.ZUONR.slice(0, 8), ESNUM: +x.ZUONR.slice(8) })[0]; if (k && !k.EPERL) run(e, 'FEBAN', U.accountant, { kukey: k.KUKEY, esnum: k.ESNUM, budat: e.date, text: x.SGTXT, lines: [{ hkont: A.charges, kostl: cc(bukrs), shkzg: 'S', wrbtr: x.WRBTR }] }); } }
  function newCheques(e, bukrs) {
    for (const x of db.select('PAYR', { ZBUKR: bukrs, CHECT: { op: '>', v: known.get(bukrs) || '' } }, { order: 'CHECT', fields: ['CHECT', 'VBLNR', 'GJAHR', 'HBKID', 'HKTID'] })) {
      known.set(bukrs, x.CHECT); const p = r.next(); if (p < 0.055) continue; // nobody hands it in
      if (p < 0.075) { india(e, r.int(6, 40), f => { if (run(f, 'FCH9', mostly(U.ap), { bukrs, chect: x.CHECT, voidr: r.pick(['01', '02', '03']) }).ok) run({ ...f, time: h.later(f.time) }, 'FBZ5', mostly(U.ap), { bukrs, belnr: x.VBLNR, gjahr: x.GJAHR }); }); continue; }
      if (p < 0.09) { india(e, r.int(4, 30), f => run(f, 'FCH8', mostly(U.ap), { bukrs, chect: x.CHECT, budat: f.date })); continue; }
      const day = h.workday(addDays(e.date, Math.round(r.quantile([[0, 2], [0.5, 8], [0.9, 25], [1, 70]])))); if (bukrs === '1000') bank(bukrs, { date: day, int: 'CHOU', chect: x.CHECT }); else india(day, 1, f => run(f, 'FCHR', U.accountant, { bukrs, budat: f.date, cheques: [{ chect: x.CHECT, date: day }] }));
    }
  }
  const taxed = lifnr => db.count('LFBW', { LIFNR: lifnr }) > 0;
  function advance(e) {
    const po = r.shuffle(db.select('EKKO', { BEDAT: { op: '>=', v: addDays(e.date, -4) }, BUKRS: INDIA, FRGKE: { op: '<>', v: 'B' } }, { order: 'EBELN', fields: ['EBELN', 'BUKRS', 'LIFNR', 'WAERS', 'BSART'] })).filter(k => ['NB', 'ZIMP'].includes(k.BSART) && !taxed(k.LIFNR)).find(k => { k.v = sum(db.select('EKPO', { EBELN: k.EBELN, LOEKZ: '' }, { fields: ['NETWR', 'PSTYP'] }), x => x.PSTYP === '0' ? x.NETWR : 0); return k.v * (k.WAERS === 'INR' ? 1 : 85) > 60000; }); if (!po) return;
    const { BUKRS: bukrs, LIFNR: lifnr, EBELN: ebeln } = po, u = mostly(U.ap), wrbtr = Math.max(100, Math.round(po.v * r.pick([0.1, 0.2, 0.25, 0.3]) / 100) * 100), x = run(e, 'F-47', u, { bukrs, lifnr, budat: e.date, waers: po.WAERS, wrbtr, ebeln, ebelp: '00010', xblnr: 'PI' + pad(r.int(1, 9999), 4), text: 'Advance for ' + ebeln }); if (!x.ok) return;
    india(e, r.int(1, 7), f => { const y = run(f, 'F-48', u, { bukrs, lifnr, budat: f.date, request: { belnr: x.result.belnr, gjahr: x.result.gjahr }, text: 'Advance for ' + ebeln }); if (!y.ok || r.chance(0.07)) return; const items = [{ belnr: y.result.belnr, gjahr: y.result.gjahr }];
      const look = (g, n) => { // the invoice of this order, while it is still open
        const inv = [...new Set(db.select('RSEG', { EBELN: ebeln, SHKZG: 'S' }, { fields: ['BELNR', 'GJAHR'] }).map(z => z.BELNR + z.GJAHR))].flatMap(k => { const b = db.one('RBKP', { BELNR: k.slice(0, 10), GJAHR: k.slice(10) }); return b && !b.STBLG ? db.select('BSIK', { BUKRS: bukrs, LIFNR: lifnr, XBLNR: b.XBLNR, SHKZG: 'H', UMSKZ: '' }) : []; }).find(i => i.BUDAT <= g.date && i.WAERS === po.WAERS && i.WRBTR >= wrbtr);
        if (inv) return run(g, 'F-54', mostly(U.ap), { bukrs, lifnr, budat: g.date, text: 'Advance for ' + ebeln, items, invoice: { belnr: inv.BELNR, gjahr: inv.GJAHR, buzei: inv.BUZEI } }); if (n < 13) return india(g, 6, z => look(z, n + 1)); if (po.WAERS !== 'INR' || r.chance(0.35)) return;
        const ev = bank(bukrs, { date: h.workday(addDays(g.date, r.int(3, 20))), int: 'UNKN', amount: wrbtr, partner: '', text: ['Refund of advance ' + ebeln] }), work = (z, k) => { if (!ev.found) return k < 6 && india(z, 4, w => work(w, k + 1)); run(z, 'FEBAN', U.accountant, { ...ev.found, budat: z.date, text: 'Refund of advance ' + ebeln, items: [{ table: 'BSIK', ...items[0], buzei: '001' }] }); }; india(ev.date, 5, z => work(z, 0)); };
      india(f, 6, g => look(g, 0)); });
  }
  const local = m.vendors.filter(v => v.waers === 'INR' && !v.avoid && !v.oneTime && !sys.truth.some(t => /VENDOR/.test(t.kind) && t.key.includes(v.lifnr)));
  function parked(e) {
    const bukrs = r.chance(0.8) ? '1000' : '2000', gl = r.chance(0.2), w = r.int(8, 300) * 250; let x;
    if (gl) x = run(e, 'FBV1', U.accountant, { bukrs, budat: e.date, text: r.pick(['Correction cost centre', 'Reclass travel cost', 'Reclass freight']), items: [{ hkont: A.travel, kostl: cc(bukrs), shkzg: 'S', wrbtr: w }, { hkont: A.travel, kostl: cc(bukrs), shkzg: 'H', wrbtr: w }] });
    else { const v = r.pick(local.filter(z => z.bukrs.includes(bukrs) && (!z.from || z.from < e.date))), a = r.pick([ACC.office, ACC.repairs, A.legal, A.adverts]); x = run(e, 'FV60', mostly(U.ap), { bukrs, lifnr: v.lifnr, bldat: addDays(e.date, -r.int(1, 9)), budat: e.date, xblnr: 'B-' + e.date.slice(2, 4) + pad(r.int(1, 99999), 5), text: r.pick(['Printing', 'Audit fee', 'Repairs office', 'Advert local paper', 'Consulting']), items: [{ hkont: a, kostl: cc(bukrs), wrbtr: w, mwskz: v.taxCode || taxOf(db, v.lifnr, bukrs) }] }); }
    if (x.ok && !r.chance(0.07)) india(e, r.quantile([[0, 0], [0.7, 4], [0.95, 12], [1, 28]]), g => released(g, x.result, f => run(f, 'FBV0', r.pick([U.controller, U.accountant]), { ...x.result, ...(f.date.slice(0, 6) !== e.date.slice(0, 6) && f.date.slice(4, 6) !== '04' && { budat: f.date }) })));
  }
  function received(e) {
    const bukrs = r.chance(0.75) ? '1000' : '2000', amount = r2(r.int(4, 900) * 250 + (r.chance(0.4) ? r.int(1, 9999) / 100 : 0)), text = r.pick(['Scrap sale lot ' + r.int(10, 99), 'Insurance claim ' + r.int(10000, 99999), 'Refund excess payment', 'NEFT ' + r.int(100000, 999999), 'RTGS ' + r.int(100000, 999999), 'Rent deposit back']), ev = bank(bukrs, { date: e.date, int: 'UNKN', amount, partner: '', text: [text] }); if (r.chance(0.09)) return;
    const work = (g, n) => { if (!ev.found) return n < 5 && india(g, 4, z => work(z, n + 1)); run(g, 'FEBAN', U.accountant, { ...ev.found, budat: g.date, text, lines: [{ hkont: A.otherIncome, shkzg: 'H', wrbtr: amount }] }); }; india(e, r.quantile([[0, 5], [0.6, 14], [0.9, 40], [1, 85]]), g => work(g, 0));
  }
  function edited(e) { const list = db.select('BSIK', { BUKRS: INDIA, SHKZG: 'H', UMSKZ: '', ZLSPR: '', BUDAT: { op: '>=', v: addDays(e.date, -25) } }, { order: 'BUKRS, BELNR', limit: 80, fields: ['BUKRS', 'BELNR', 'GJAHR', 'BUZEI', 'ZFBDT', 'LIFNR'] }); if (!list.length) return; const x = r.pick(list), key = { bukrs: x.BUKRS, belnr: x.BELNR, gjahr: x.GJAHR, buzei: x.BUZEI }, u = mostly(U.ap), what = r.next(); run(e, 'FB02', u, { ...key, ...(what < 0.45 ? { sgtxt: r.pick(['Checked with stores', 'Copy of bill received', 'Agreed with supplier', 'See mail of supplier']) } : what < 0.75 ? { zfbdt: addDays(x.ZFBDT, r.int(5, 20)) } : { zlspr: 'A' }) }); if (what >= 0.75) india(e, r.int(4, 25), f => db.count('BSIK', { BUKRS: x.BUKRS, LIFNR: x.LIFNR, BELNR: x.BELNR, GJAHR: x.GJAHR }) && run(f, 'FB02', u, { ...key, zlspr: '' })); }
  // A cheque is written by hand for a supplier at the counter. Its number is entered afterwards.
  function byHand(e) { const list = db.select('LFB1', { BUKRS: '1000', ZWELS: 'CT' }, { fields: ['LIFNR'] }).flatMap(v => db.select('BSIK', { BUKRS: '1000', LIFNR: v.LIFNR, SHKZG: 'H', ZLSPR: '', UMSKZ: '', BUDAT: { op: '<=', v: e.date } }, { limit: 3, order: 'BELNR' })); if (!list.length) return; const x = r.pick(list), u = mostly(U.ap), y = run(e, 'F-53', u, { bukrs: '1000', lifnr: x.LIFNR, budat: e.date, zlsch: 'C', items: [{ belnr: x.BELNR, gjahr: x.GJAHR, buzei: x.BUZEI }] }); if (y.ok) { const top = db.select('PAYR', { ZBUKR: '1000' }, { order: 'CHECT DESC', limit: 1, fields: ['CHECT'] })[0]?.CHECT || '100000'; run({ ...e, time: h.later(e.time) }, 'FCH5', u, { bukrs: '1000', belnr: y.result.belnr, gjahr: y.result.gjahr, chect: pad(+top + 1, 6) }); } }

  // ===== Things that should not happen, and harmless ones that look alike =====
  // Work on a Sunday by a person
  for (const d of spread(r.int(5, 9), 12)) { let s = d; while (weekday(s)) s = addDays(s, 1); const b = r.weighted([['1000', 6], ['2000', 2], [DE, 2]]), w = b === DE ? r.int(5, 70) * 100 : r.int(4, 200) * 1000; at(s, pad(r.int(10, 22), 2) + pad(r.int(0, 59), 2) + '12', e => run(e, 'FB50', clerkOf(b), { bukrs: b, budat: e.date, text: r.pick(['Correction', 'Reclass', 'Adjustment']), items: [{ hkont: A.legal, kostl: b === DE ? kst('309100') : cc(b), shkzg: 'S', wrbtr: w }, { hkont: r.pick([A.adverts, A.travel]), kostl: b === DE ? kst('309100') : cc(b), shkzg: 'H', wrbtr: w }] })); }
  // Three entries went to the wrong account and are reversed together
  for (const d of spread(3, 20)) india(d, 0, e => { const wrong = [1, 2, 3].flatMap(i => { const w = r.int(4, 90) * 500, x = run({ ...e, time: pad(+e.time.slice(0, 4), 4) + pad(i * 15, 2) }, 'FB50', U.accountant, { bukrs: '1000', budat: e.date, text: 'Reclass travel ' + i, items: [{ hkont: A.adverts, kostl: cc('1000'), shkzg: 'S', wrbtr: w }, { hkont: A.travel, kostl: cc('1000'), shkzg: 'H', wrbtr: w }] }); return x.ok ? [{ belnr: x.result.belnr, gjahr: x.result.gjahr }] : []; }); if (wrong.length) india(e, 1, f => run(f, 'F.80', U.accountant, { bukrs: '1000', documents: wrong, stgrd: '01', budat: f.date })); });
  // An old month is opened again for one entry and closed afterwards
  for (const d of spread(r.int(3, 6), 130)) { const b = r.weighted([['1000', 5], ['2000', 2], [DE, 3]]), day = b === DE ? deDay(d) : h.workday(d); at(day, '18' + pad(r.int(5, 35), 2) + '00', e => {
    const f = x => { const y = sys.db.one('T001', { BUKRS: b }).PERIV === 'K4' ? per(x) : (+x.slice(4, 6) > 3 ? x.slice(0, 4) + '0' + pad(+x.slice(4, 6) - 3, 2) : +x.slice(0, 4) - 1 + '0' + pad(+x.slice(4, 6) + 9, 2)); return y; }, prev = before(e.date), old = before(before(before(prev))), u = b === DE ? HEAD : U.controller, w = b === DE ? r.int(20, 300) * 100 : r.int(40, 900) * 1000; if (b === DE && old.slice(0, 4) !== e.date.slice(0, 4)) return;
    if (!run(e, 'OB52', u, { bukrs: b, from: f(old), to: f(e.date) }).ok) return; const up = r.chance(0.5); run({ ...e, time: pad(+e.time + 700, 6) }, 'FB50', u, { bukrs: b, budat: old, bldat: old, text: r.pick(['Late accrual', 'Cost of ' + monthOf(old), 'Correction']), items: [{ hkont: ACC.services, kostl: b === DE ? kst('301200') : cc(b), shkzg: up ? 'S' : 'H', wrbtr: w }, { hkont: A.provisions, shkzg: up ? 'H' : 'S', wrbtr: w }] }); run({ ...e, time: pad(+e.time + 1400, 6) }, 'OB52', u, { bukrs: b, from: f(prev), to: f(e.date) }); }); }
  // Entries of the auditors in the special period 13: allowed, although they are late
  for (const y of ['2024', '2025']) { const t = `${+y + 1}02`; for (let i = r.int(1, 3); i > 0; i--) { const w = r.int(8, 90) * 100, d = deDay(t + pad(r.int(8, 24), 2)); at(d, clock(), e => run(e, 'FB50', HEAD, { bukrs: DE, budat: y + '1231', monat: '13', text: 'Audit adjustment ' + y, items: [{ hkont: A.legal, kostl: kst('309100'), shkzg: 'S', wrbtr: w }, { hkont: A.provisions, shkzg: 'H', wrbtr: w }] })); } }
  // The bank account of a supplier is changed, the next run pays, and the old account comes back
  for (const d of spread(r.int(8, 11), 15)) { let t = d; while (weekday(t) !== 1 || h.off(t)) t = addDays(t, 1); at(t, h.clock(), e => {
    const pay = addDays(e.date, 2), due = db.select('BSIK', { BUKRS: '1000', SHKZG: 'H', ZLSPR: '', UMSKZ: '', WAERS: 'INR' }, { order: 'BELNR', fields: ['LIFNR', 'WRBTR', 'ZFBDT', 'ZBD1T', 'ZBD2T', 'ZBD3T'] }).filter(x => { const n = addDays(x.ZFBDT, +(x.ZBD3T || x.ZBD2T || x.ZBD1T)); return n >= addDays(pay, -6) && n < addDays(pay, 7) && x.WRBTR > 20000 && local.some(v => v.lifnr === x.LIFNR); }).filter(x => /T/.test(db.one('LFB1', { LIFNR: x.LIFNR, BUKRS: '1000' }).ZWELS)); if (!due.length) return; const { LIFNR: lifnr } = r.pick(due), b = db.one('LFBK', { LIFNR: lifnr }); if (!b) return;
    const u = r.pick(U.masterData), was = { banks: b.BANKS, bankl: b.BANKL, bankn: b.BANKN }, now = { ...was, bankn: digits(b.BANKN) }; if (run(e, 'FK02', u, { lifnr, bukrs: '1000', bank: { old: was, new: { bankn: now.bankn } } }).ok) india(e, r.int(6, 20), f => run(f, 'FK02', u, { lifnr, bukrs: '1000', bank: { old: now, new: { bankn: was.bankn } } })); }); }
  // A clerk takes the usual tax code although the supplier sits in another state, or the other way round
  { const z = sys.rng.fork('finance/tax code'), home = homeState(db, '1000'), there = v => { const x = db.one('LFA1', { LIFNR: v.lifnr }); return x?.STCD3 && STATE[x.REGIO] === x.STCD3.slice(0, 2) ? x.REGIO : ''; }, far = z.shuffle(local.filter(v => v.taxCode !== 'V0' && ![home, ''].includes(there(v)))), near = z.shuffle(local.filter(v => v.taxCode !== 'V0' && there(v) === home)), W = z.shuffle([['Repair of pallet trucks', ACC.repairs], ['Printed labels', ACC.office], ['Advice on contract', A.legal], ['Stand at trade fair', A.adverts], ['Repair of roof', ACC.repairs], ['Stationery', ACC.office], ['Freight to customer', ACC.freight], ['Temporary staff', ACC.services], ['Training material', ACC.office], ['Notary fees', A.legal]]);
    for (const [i, d] of z.shuffle(spread(z.int(8, 10), 20)).entries()) { const v = (i % 3 === 2 ? near : far).pop(), [text, hkont] = W[i % W.length], b = v?.bukrs.includes('2000') && z.chance(0.6) ? '2000' : '1000', wrbtr = z.int(9, 480) * 250; if (!v || !v.bukrs.includes(b)) continue;
      india(d, 0, e => (!v.from || v.from < e.date) && run(e, 'FB60', z.pick(U.ap), { bukrs: b, lifnr: v.lifnr, bldat: addDays(e.date, -z.int(1, 9)), budat: e.date, xblnr: z.pick(['', 'INV/', 'T-']) + z.int(1000, 99999), bktxt: text, items: [{ hkont, kostl: cc(b), wrbtr, mwskz: i % 3 === 2 ? 'I1' : 'G1' }] })); } }
  // Ordinary changes in Hamburg
  for (const d of spread(9, 10)) de(d, 0, e => { const v = r.pick(F.vendors.filter(x => x.from < e.date)); if (r.chance(0.5)) run(e, 'FK02', HEAD, { lifnr: v.id, bukrs: DE, lfb1: { zterm: r.pick(['0002', 'Z030', 'Z015']) } }); else { const b = db.one('LFBK', { LIFNR: v.id }); if (b) run(e, 'FK02', HEAD, { lifnr: v.id, bukrs: DE, bank: { old: { banks: b.BANKS, bankl: b.BANKL, bankn: b.BANKN }, new: { bankn: digits(b.BANKN) } } }); } });
}
