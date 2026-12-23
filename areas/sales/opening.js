// What was there on the evening before the two years: unpaid invoices, a few old disputes, payments nobody assigned, and goods on the shelf.
import { ACC } from '../../setup/company.js';
import { addDays, pad, r2, sum } from '../../core/util.js';
import { MONTH } from './customizing.js';

const must = r => { if (!r.ok) throw new Error('Opening of sales: ' + r.message); return r.result; };
export function opening(sys, c) {
  const { db } = sys, S = sys.master.sales, r = sys.rng.fork('area/sales/opening'), eve = addDays(c.start, -1), who = { user: sys.users.batch, date: eve, time: '050000' };
  // Stock: the products only as far as nobody else has put them there
  const depot = new Set(sys.master.logistics?.depot || []), stock = { 1010: [], 1020: [], 2010: [] }, there = Object.fromEntries(db.query(`SELECT "MATNR"||"WERKS" k, SUM("LABST") n FROM "MARD" WHERE "MANDT"=? GROUP BY 1`, db.mandt).map(x => [x.k, x.n]));
  const heavy = sum(S.goods.filter(g => g.kind === 'spare'), g => g.weight); // trading goods: seven weeks of sales, what sells well lies there in larger numbers
  for (const g of S.goods) { if (g.kind === 'service' || (g.from && g.from > eve)) continue; for (const w of g.kind === 'spare' ? ['1010', '1020'] : g.orgs.includes('2000') ? ['1010', '2010'] : ['1010']) { const value = g.kind === 'spare' ? 26e6 * (w === '1010' ? 0.59 : 0.41) * g.weight / heavy * r.int(60, 140) / 100 : w === '2010' ? r.int(115, 455) * 1000 : r.int(250, 740) * 1000, n = Math.max(1, Math.round(value / g.cost)) - (there[g.matnr + w] || 0); if (n > 0 && r.chance(0.92)) stock[w].push({ matnr: g.matnr, werks: w, lgort: '0002', menge: n }); } }
  for (const matnr of depot) if (!there[matnr + '1020']) stock[1020].push({ matnr, werks: '1020', lgort: '0002', menge: r.int(2, 6) }); // a few pumps for the workshops around the depot
  for (const [w, items] of Object.entries(stock)) for (let i = 0; i < items.length; i += 40) must(sys.run('MIGO', who, { bwart: '561', budat: eve, bldat: eve, bktxt: 'Stock ' + w, items: items.slice(i, i + 40) }));
  // Open items: the sales of the last weeks that are not paid yet, by the terms and habits of each customer
  const DAYS = { '0001': 0, Z015: 15, Z030: 30, Z045: 45, Z060: 60, Z210: 45 }, buyers = S.customers.filter(x => x.share && !x.cpd && x.from < '20240601'), nr = { n: 9000000 + r.int(1, 99999) };
  const post = (t, x, date, wrbtr, more = {}) => must(sys.run(t, who, { bukrs: x.bukrs, kunnr: x.head || x.kunnr, bldat: date, budat: date, xblnr: pad(++nr.n, 10), waers: x.waers, zterm: x.zterm, opening: true, items: [{ hkont: ACC.openingStock, wrbtr }], ...more }));
  for (const [bukrs, month] of Object.entries(MONTH)) {
    for (const x of buyers.filter(x => x.bukrs === bukrs && x.kind !== 'branch')) {
      const window = Math.min(200, Math.max(4, DAYS[x.zterm] + x.pay.late)), due = x.share * month * 1.18 * (bukrs === '1000' ? 1.17 : 0.97) * window / 30 / (x.waers === 'INR' ? 1 : 85), n = Math.min(4, Math.max(1, Math.round(window / 22))); if (due * (x.waers === 'INR' ? 1 : 85) < 4000 || r.chance(0.12)) continue;
      for (let i = 0; i < n; i++) post('F-22', x, addDays(eve, -Math.min(r.int(1, Math.max(2, window)), 243)), r2(due / n * r.int(60, 140) / 100));
    }
    const some = r.shuffle(buyers.filter(x => x.bukrs === bukrs && x.waers === 'INR' && x.kind === 'dealer')); // old disputes and forgotten credits
    for (const x of some.slice(0, r.int(5, 9))) post('F-22', x, addDays('20240405', r.int(0, 80)), r2(r.int(3, 90) * 1000 + r.int(0, 99) / 7)); for (const x of some.slice(9, 9 + r.int(3, 6))) post('F-27', x, addDays('20240410', r.int(0, 180)), r2(r.int(1, 30) * 1000 + r.int(0, 999)), { zterm: '' });
  }
  must(sys.run('F.28', who, {}));
  for (const { bukrs } of c.companies) { const left = r2(sum(db.select('GLT0', { BUKRS: bukrs, RACCT: ACC.openingStock }), g => sum(Object.keys(g).filter(k => /^HSL(VT|\d)/.test(k)), k => g[k]))); if (left) must(sys.run('FB50', who, { bukrs, budat: eve, bldat: eve, opening: true, text: 'Opening balance customers', items: [{ hkont: ACC.openingStock, shkzg: left > 0 ? 'H' : 'S', wrbtr: Math.abs(left) }, { hkont: ACC.retained, shkzg: left > 0 ? 'S' : 'H', wrbtr: Math.abs(left) }] })); }
}
