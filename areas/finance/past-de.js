// Company 3000 before December 2024. The system went live there on 1 January 2024 with the balances of the year before. The documents of the first eleven months are archived, only what was not paid yet is still there.
import { pad, r2, sum } from '../../core/util.js';
import { ACC } from '../../setup/company.js';
import { Totals, spread } from '../../simulation/past.js';
import { A, DE } from './setup.js';
// Costs of a usual month: account, from, to, cost centre, and whether a bill with 19 % tax comes for it
const COSTS = [[A.salary, 60000, 64000, '301100'], [A.salary, 23000, 25000, '309100'], [A.socialCost, 17000, 18200, '309100'], [ACC.rent, 8393, 8393, '309100', 1], [A.leasing, 3183, 3183, '309100', 1], [ACC.services, 34000, 47000, '301200', 1], [ACC.repairs, 7500, 15000, '301100', 1], [ACC.freight, 1500, 3600, '301100', 1], [A.power, 1100, 1300, '309100', 1], [ACC.telecom, 780, 830, '309100', 1], [A.travel, 800, 4200, '302100'], [ACC.office, 1500, 3000, '309100', 1], [A.adverts, 4000, 16000, '302100', 1], [A.legal, 1400, 4500, '309100', 1], [A.groupCost, 12000, 16500, '309100']], TAXES = [A.vst19, A.ust19];

export function pastDe(sys, c, eve) {
  const { db } = sys, F = sys.master.finance, r = sys.rng.fork('past ' + DE), t = new Totals(db, DE, 2023, 23), n = 23, buyers = F.customers.filter(x => x.from < '20240601' && x.tax === 'A1'), sellers = F.vendors.filter(v => v.from < '20240601' && v.waers === 'EUR' && v.tax === 'V1'), wait = i => i === n - 1 ? 0 : i === n - 2 ? 1 : r.weighted([[1, 70], [2, 30]]); let before = 0;
  for (let i = 12; i < n; i++) {
    let all = 0; for (const [hkont, lo, hi, k, bill] of COSTS) {
      const v = r2(lo + r.next() * (hi - lo) - (k === '309100' || hkont !== A.salary ? Math.max(0, t.month(i, hkont)) : 0)); all += Math.max(0, v); if (v < 50) continue; const kostl = k.padStart(10, '0'), own = sellers.filter(x => x.hkont === hkont); t.gl(i, hkont, v); t.cost(i, hkont, kostl, v);
      if (!bill) { t.gl(i, ACC.bank, -v); continue; } const tax = r2(v * 0.19), v1 = r.pick(own.length ? own : sellers); t.gl(i, A.vst19, tax); t.trade('K', i, v1.id, ACC.vendor, r2(v + tax), { w: 'EUR', wait: wait(i), via: ACC.bankOut });
    }
    const rest = r2(all * (1.05 + r.next() * 0.05) + t.month(i, A.serviceRevenue)); if (rest > 1000) { const some = r.shuffle(buyers).slice(0, 24); for (const [x, net] of spread(rest, some.map(x => [x, x.size || 1]))) { const tax = r2(net * 0.19); t.trade('D', i, x.id, ACC.customer, r2(net + tax), { w: 'EUR', wait: wait(i) }); t.gl(i, A.serviceRevenue, -net); t.gl(i, A.ust19, -tax); } }
// The tax return moves the tax of the month to one account, and it is paid in the next month. The return for November is still to come in December.
    t.gl(i, A.vat, -before); t.gl(i, ACC.bank, before); before = 0; if (i < n - 1) { TAXES.forEach(a => { const v = t.month(i, a); t.gl(i, a, -v); before = r2(before + v); }); t.gl(i, A.vat, before); }
  }
  const left = [...Array(n).keys()].map(i => t.month(i, ACC.openingStock)); left.forEach((v, i) => { if (v) t.book(i, [ACC.openingStock, -v], [ACC.retained]); });
  // The balances of the last day are simply what all months add up to, the go-live entry is one of them
  const end = new Map(); for (const [k, x] of t.g) { const [, a, w] = k.split('|'), z = end.get(a + '|' + w) || [0, 0], add = f => sum(Object.keys(x).filter(y => y.startsWith(f)), y => x[y]); end.set(a + '|' + w, [r2(z[0] + add('HSL')), r2(z[1] + add('TSL'))]); }
  t.write({ db, sys, date: eve, time: '235500', user: sys.users.batch, error: (a, b, m) => { throw new Error(`The past of ${DE}: ${a}${b} ${m}`); } }, end, db.one('TKA02', { BUKRS: DE })?.KOKRS || DE);
}
