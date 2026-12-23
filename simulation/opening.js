// What the company already had when our two years begin: stock and unpaid bills from before. The balances and the totals of the months before are made in past.js, their documents are archived.
import { ACC } from '../setup/company.js';
import { addDays, r2, pad, weekday } from '../core/util.js';
import { homeTax } from '../modules/fi-gst.js';
import { balance } from '../modules/fi-post.js';
import { archiveRuns, archiving, centreFor, COSTS, past, suppliers } from './past.js';
const must = r => { if (!r.ok) throw new Error('Opening position: ' + r.message); return r.result; };

export function opening(sys, c) {
  const r = sys.rng.fork('opening'), { db } = sys, m = sys.master, U = sys.users, eve = addDays(c.start, -1), who = { user: U.batch, date: eve, time: '030000' };
  for (const co of c.companies) must(sys.run('OB52', who, { bukrs: co.bukrs, from: '2023012', to: '2024008' }));
  // Stock on hand: what the last orders left of the materials in use (see begun.js), and something of two thirds of the others. It is entered at the start of the last month, before anybody takes from it.
  const month = eve.slice(0, 6) + '01', early = { ...who, date: month };
  for (const p of c.plants) {
    const items = m.materials.filter(x => x.werks.includes(p.werks) && !(p.werks === '1020' && x.type === 'ROH') && (!x.from || x.from <= eve) && r.chance(0.65) | m.begun.stock.has(x.matnr + p.werks)).map(x => { const whole = ['EA', 'PC', 'NOS', 'ST', 'ROL', 'SET'].includes(x.meins), value = (p.bukrs === '1000' ? 1 : 0.4) * (8000 + 90000 * r.next() ** 3), n = m.begun.stock.get(x.matnr + p.werks) ?? value / x.price; if (n < 0.5) return null; return { matnr: x.matnr, werks: p.werks, lgort: x.lgort || '0001', menge: whole ? Math.max(1, Math.round(n)) : Math.max(0.1, Math.round(n * 10) / 10) }; }).filter(Boolean);
    for (let i = 0; i < items.length; i += 40) must(sys.run('MIGO', early, { bwart: '561', budat: month, bldat: month, bktxt: 'Stock ' + p.werks, items: items.slice(i, i + 40) }));
  }
  // Document numbers of the years before: as many as the company uses in a year
  const USED = { 1000: { '01': 11800, 14: 3900, 17: 190, 19: 580, 20: 3300, 48: 60, 49: 13900, 50: 7800, 51: 5900 }, 2000: { '01': 1480, 14: 800, 17: 60, 19: 175, 20: 330, 48: 9, 49: 1440, 50: 330, 51: 310 } };
  for (const co of c.companies) for (const [nr, n] of Object.entries(USED[co.bukrs] || {})) for (const [y, part] of [['2023', 0.94], ['2024', 0.62]]) { const k = { OBJECT: 'RF_BELEG', SUBOBJECT: co.bukrs, NRRANGENR: nr, TOYEAR: y }, x = db.one('NRIV', k); if (x) db.update('NRIV', k, { NRLEVEL: pad(+x.FROMNUMBER + Math.round(n * part * (0.95 + r.next() * 0.1)), 20) }); }
  // Unpaid bills, entered day by day. Nearly all are of the last weeks and get paid when they are due. A few are old: in dispute, or money the supplier owes us.
  const NET = { Z015: 15, Z030: 30, Z045: 45, Z060: 60, Z210: 45, Z120: 120 }, one = list => r.weighted(list);
  for (const co of c.companies) {
    const b = co.bukrs, big = b === '1000', { goods, service } = suppliers(sys, b), home = goods.filter(x => x[0].waers === 'INR'), costs = COSTS.filter(x => x[3] === 'V' && x[0] !== 474050).map(x => [pad(x[0], 10), big ? x[1] : x[2]]), centres = (m.costCentres || []).filter(k => (k.bukrs || '1000') === b), n = big ? 410 : 70, bills = []; let mm = +(db.one('NRIV', { OBJECT: 'RE_BELEG', NRRANGENR: '01', TOYEAR: '2024' })?.NRLEVEL || 5105604000), mm23 = +(db.one('NRIV', { OBJECT: 'RE_BELEG', NRRANGENR: '01', TOYEAR: '2023' })?.NRLEVEL || 5105604000); if (!service.length && !home.length) continue;
    for (let i = 0; i < n; i++) {
      const old = r.chance(big ? 0.035 : 0.06), stock = home.length > 0 && r.chance(0.74), v = stock ? one(home) : r.pick(service), term = NET[db.one('LFB1', { LIFNR: v.lifnr, BUKRS: b })?.ZTERM] ?? 30, debit = old && r.chance(0.35); let d = addDays(eve, -(old ? r.int(120, 260) : r.int(1, term + 6))); while (weekday(d) === 0) d = addDays(d, -1); if (d < '20240301') d = '20240301';
      const wrbtr = r2((stock ? 6000 + 980000 * r.next() ** 4 : 2000 + 420000 * r.next() ** 4) * (big ? 1 : 0.7) * (old ? 0.4 : 1) + r.int(0, 99) / 100); bills.push({ d, v, old, debit, stock: stock && !old, wrbtr, account: one(costs) });
    }
    bills.sort((x, y) => x.d < y.d ? -1 : x.d > y.d ? 1 : 0); const late = bills.filter(x => x.d >= '20240401').length; mm -= late * 4; mm23 -= (bills.length - late) * 4;
    for (const { d, v, old, debit, stock, wrbtr, account } of bills) {
      const year = d < '20240401' ? '2023' : '2024', nr = pad(year === '2024' ? mm += r.int(1, 4) : mm23 += r.int(1, 4), 10), t = debit ? 'FB65' : 'FB60', user = U.ap?.length ? r.pick(U.ap) : U.batch;
      sys.run(t, { user, date: d, time: pad(r.int(9, 18), 2) + pad(r.int(0, 59), 2) + pad(r.int(0, 59), 2) }, { bukrs: b, lifnr: v.lifnr, bldat: addDays(d, -r.int(0, 6)), budat: d, xblnr: (debit ? 'DN' : r.pick(['INV', 'INV', 'TI', 'B/'])) + d.slice(2, 4) + pad(r.int(1, 99999), 5), opening: true, withhold: d >= eve.slice(0, 6) + '01', ...(old && !debit && r.chance(0.8) ? { zlspr: 'A' } : {}),
        ...(stock && { blart: 'RE', tcode: 'MIRO', awtyp: 'RMRP', awkey: nr + year, glvor: 'RMRP' }), items: [stock ? { hkont: ACC.grir, wrbtr, mwskz: v.code, zuonr: '45000' + pad(r.int(11000, 29900), 5) } : { hkont: account, kostl: centreFor(db, b, account, r) ?? (centres.length ? r.pick(centres).kostl : undefined), wrbtr, mwskz: homeTax(db, v.lifnr, b) }] });
    }
  }
}

// Money from customers every week, and withheld tax paid over on the 7th. There are no customers in the system, so the receipt goes straight to revenue.
export function money({ sys, c, q, last, U, run, off, clock, customers = true }) {
  for (const [day, upto] of Object.entries(archiveRuns)) if (day < c.start) archiving(sys, day, upto); else q.push(day < last ? day : last, '223000', e => archiving(sys, e.date, upto));
  past(sys, c); const r = sys.rng.fork('money');
  // The company collects harder when little money is left, so its bank account stays positive.
  const cash = bukrs => balance(sys.db, bukrs, ACC.bank, sys.now);
  for (let d = c.start; d <= last; d = addDays(d, 1)) for (const co of c.companies) {
    const share = co.bukrs === '1000' ? 1 : 0.2;
    if (customers && !off(d) && r.chance(0.3)) q.push(d, clock(), e => { const wrbtr = r2(r.int(1500, 6200) * 1000 * share * (cash(co.bukrs) < 2e7 * share ? 3 : 1) + r.int(0, 9999) / 100); run(e, 'FB50', U.accountant, { bukrs: co.bukrs, budat: e.date, text: 'Customer receipts', items: [{ hkont: ACC.bank, shkzg: 'S', wrbtr }, { hkont: ACC.revenue, shkzg: 'H', wrbtr }] }); });
    if (d.slice(6) === '07') { let p = d; while (off(p)) p = addDays(p, 1); if (p <= last) q.push(p, '113000', e => { const due = -r2(sys.db.query(`SELECT SUM(CASE WHEN i."SHKZG"='S' THEN i."DMBTR" ELSE -i."DMBTR" END) v FROM "BSIS" i JOIN "BKPF" k ON k."MANDT"=i."MANDT" AND k."BUKRS"=i."BUKRS" AND k."BELNR"=i."BELNR" AND k."GJAHR"=i."GJAHR" WHERE i."MANDT"=? AND i."BUKRS"=? AND i."HKONT"=? AND k."CPUDT"||k."CPUTM"<=?`, sys.db.mandt, co.bukrs, ACC.tds, e.date + e.time)[0].v || 0); if (due > 0) run(e, 'FB50', U.accountant, { bukrs: co.bukrs, budat: e.date, text: 'TDS payment', items: [{ hkont: ACC.tds, shkzg: 'S', wrbtr: due }, { hkont: ACC.bank, shkzg: 'H', wrbtr: due }] }); }); }
  }
}
