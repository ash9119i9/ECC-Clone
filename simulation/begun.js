// What was under way when our two years begin: goods ordered in the last months that had not arrived yet, or had arrived without a bill.
// Every material is followed backwards from the last evening, as it was bought each time its stock ran low. What came and was billed before is archived. The rest is ordered here through the normal transactions with its old dates.
import { addDays, daysBetween, sum, weekday } from '../core/util.js';
import { round } from './demand.js';
const CYCLE = { WB: 7, W2: 14, MB: 30, M2: 60, EX: 7 }; // days that one lot of the planning run covers, by lot size key

/* usual: the sources of a material, best one first. Gives:
   stock    quantity on the shelf on the last evening for each row of the demand, less what came in the last month (the opening entry brings it)
   lines    { s: source, menge, date (ordered), old: { due, bill, partly } }. Areas may add konnr/ktpnr, or take a line out with gone: true
   raw(need) adds the raw material and packing of the factory: need is a Map with the use of a month. Gives what came in the last month. */
export function begun(sys, c, { V, M, usual }) {
  const r = sys.rng.fork('begun'), m = sys.master, eve = addDays(c.start, -1), month = eve.slice(0, 6) + '01', lines = [], stock = new Map(), vendors = new Map(m.vendors.map(v => [v.lifnr, v])), mats = new Map(m.materials.map(x => [x.matnr, x]));
  const ready = (s, d) => [s, vendors.get(s.lifnr), mats.get(s.matnr)].every(x => !x.from || x.from < d), working = d => weekday(d) ? d : addDays(d, 1);
  // One line that is still open or not billed, or nothing when it is history already
  function line(s, menge, date, wait, lag, more = {}) {
    const due = working(addDays(date, Math.max(2, Math.round(wait)))), bill = addDays(due, Math.max(1, Math.round(lag))); if (due < month || (due <= eve && bill < c.start) || !ready(s, date)) return null;
    const x = { s, menge, date, old: { due, bill, partly: due > eve && date < addDays(eve, -12) && r.chance(0.09) ? r.pick([0.25, 0.4, 0.5]) : 0 }, ...more }; lines.push(x); return x;
  }
  // One material, back in time: how much is on its way and how much came in the last month
  function follow(s, meins, daily, every, wait, lag) {
    const first = r.next() * every, lot = round(daily * every, meins); let coming = 0, came = 0;
    for (let ago = first; ago < s.plifz * 2.2 + 45; ago += every) { const x = line(s, lot, working(addDays(eve, -Math.ceil(ago) - 1)), wait(s), lag()); if (!x) continue; if (x.old.due > eve) { coming += lot * (1 - x.old.partly); came += lot * x.old.partly; } else came += lot; }
    return { first, coming, came };
  }
  for (const x of m.demand.rows) {
    if (!x.max) continue; const daily = x.all / 365, every = Math.max(3, (x.max - x.min) / daily), s = !x.via && x.src.find(s => ready(s, addDays(eve, -60)));
    const f = s ? follow(s, x.meins, daily, every, s => 1 + s.plifz * r.quantile(V.deliveryPace), () => r.quantile(M.daysReceiptToInvoice)) : { first: r.next() * every, coming: 0, came: 0 };
    stock.set(x.matnr + x.werks, Math.max(0, Math.max(x.safe * 0.5, x.max - daily * f.first - f.coming) - f.came));
  }
  // Work days are more regular with the raw material: planning asks for it long before.
  let came; const raw = need => {
    if (came) return came; came = new Map();
    for (const [matnr, n] of need) { const x = mats.get(matnr), s = ['ROH', 'VERP'].includes(x?.type) && n > 0 && usual.find(s => s.matnr === matnr && s.werks === '1010' && s.esokz === '0' && ready(s, addDays(eve, -60))); if (!s) continue; const every = CYCLE[sys.db.one('MARC', { MATNR: matnr, WERKS: '1010' })?.DISLS] || 14; came.set(matnr, follow(s, x.meins, n / 30, every, s => s.plifz + r.weighted([[-2, 18], [0, 30], [2, 25], [5, 15], [11, 9], [20, 3]]), () => r.quantile(M.daysReceiptToInvoice)).came); }
    return came;
  };
  // Lines for the same supplier from the same days went into one order
  const orders = () => {
    const groups = new Map(), out = []; for (const x of lines.filter(x => !x.gone).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0)) {
      const k = [x.s.lifnr, x.s.werks, x.s.esokz, x.knttp].join(), g = groups.get(k); if (g && g.want.length < V.maxItems && daysBetween(g.date, x.date) <= 5 && !g.want.some(y => y.s === x.s) && x.old.due > addDays(g.want[0].date, 1)) { g.want.push(x); continue; }
      const o = { date: x.date, want: [x], knttp: x.knttp, bsart: vendors.get(x.s.lifnr).group === 'ZIMP' ? 'ZIMP' : 'NB' }; groups.set(k, o); out.push(o);
    }
    return out;
  };
  return { stock, lines, line, raw, orders, month, perDay: sum(m.demand.rows.filter(x => x.max && !x.via), x => x.all / 365 / Math.max(1, x.max - x.min)) };
}
