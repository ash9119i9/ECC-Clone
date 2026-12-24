// Orders that were on the shop floor on the evening before the two years, so that work in process does not start at zero.
import { addDays, pad, r2, sum, weekday } from '../../core/util.js';
import { floor, crewOf } from './shop.js';
import { PLANT } from './settings.js';

const VALUE = 26e6, COVER = [8, 8, 10], FREE = ['20241101', '20241115']; // worth in process at standard cost, days of need in one order by level, public holidays
export function begun(sys, c, r, must) {
  const { db } = sys, P = sys.master.production, by = sys.users.by, eve = addDays(c.start, -1), days = [], events = []; for (let d = addDays(eve, -19); d <= eve; d = addDays(d, 1)) if (weekday(d) && !FREE.includes(d)) days.push(d);
  const ground = floor(days), who = l => l?.length ? r.pick(l) : sys.users.batch, batch = (date, time) => ({ user: sys.users.batch, date, time }), at = (d, t, user, code, p, then) => events.push({ d, t, user, code, p, then }), clock = (from, to) => pad(r.int(from, to), 2) + pad(r.int(0, 59), 2) + pad(r.int(0, 59), 2);
  const crew = crewOf(sys), person = (o, from, to) => { const l = crew(o.centre.kostl, from, to, eve); return l.length ? r.pick(l) : 0; };
  // Which materials: the ones with the most work first, until the value is reached
  const pool = r.shuffle([...P.products.map(s => ({ s, level: 0 })), ...P.semi.filter(s => s.level < 3).map(s => ({ s, level: s.level }))].filter(x => P.need.get(x.s.x.matnr) > 0 && !P.noTime.includes(x.s))), orders = []; let value = 0;
  for (const { s, level } of pool) {
    if (value >= VALUE) break; const matnr = s.x.matnr, menge = Math.max(2, Math.ceil(P.need.get(matnr) * COVER[level] / 30)), start = days.at(-r.int(3, 9)), res = sys.run('CO01', { user: who(sys.users.planners), date: days[Math.max(0, days.indexOf(start) - 2)], time: clock(9, 17) }, { matnr, menge, gstrp: start, gltrp: addDays(eve, r.int(2, 6)) }); if (!res.ok) continue;
    const o = { ...res.result, level, start, done: 0 }; orders.push(o); value += menge * db.query(`SELECT "STPRS"/"PEINH" p FROM "MBEW" WHERE "MANDT"='800' AND "MATNR"=? AND "BWKEY"='1010'`, matnr)[0].p * 0.85;
    let m = ground.minute(start, clock(9, 14)); at(start, '0640' + pad(r.int(0, 59), 2), who(by.scheduler), 'CO05N', { orders: [o.aufnr], print: true, force: true }); at(start, clock(7, 8), who(sys.users.warehouse[PLANT]), 'MB26', { aufnr: o.aufnr, budat: start });
    for (const [i, op] of o.route.entries()) { // operation by operation, as far as it was finished on that evening
      if (i === o.route.length - 1) break; const pace = r.int(92, 110) / 100, t = ground.take(op, menge, pace, m); m = t.to; if (m >= days.length * 960 - 60) break; const [from, time] = ground.date(t.from), [to, until] = ground.date(t.to, true); o.done = i + 1;
      at(to, until.slice(0, 4) + '59', who(by.operator), 'CO11N', { aufnr: o.aufnr, vornr: op.VORNR, final: true, share: pace, budat: to, times: [{ from, at: time, to, until, pernr: person(op, from, to), crew: t.k, good: menge, bad: 0 }] });
    }
  }
  // Their parts were in stock before
  const parts = new Map(); for (const o of orders) for (const b of db.select('RESB', { RSNUM: o.rsnum, SCHGT: '', SHKZG: 'H' }, { fields: ['MATNR', 'BDMNG'] })) parts.set(b.MATNR, (parts.get(b.MATNR) || 0) + b.BDMNG);
  const items = [...parts].map(([matnr, n]) => ({ matnr, werks: PLANT, lgort: '0001', menge: Math.ceil(n * 10) / 10 })), first = days[0]; let stock = 0;
  for (let i = 0; i < items.length; i += 40) { const d = must(sys.run('MIGO', batch(first, '040000'), { bwart: '561', budat: first, bldat: first, bktxt: 'Stock production', items: items.slice(i, i + 40) })); stock = r2(stock + db.query(`SELECT SUM("DMBTR") v FROM "MSEG" WHERE "MBLNR"=? AND "MJAHR"=?`, d.mblnr, d.mjahr)[0].v); }
  for (const e of events.sort((a, b) => a.d + a.t < b.d + b.t ? -1 : a.d + a.t > b.d + b.t ? 1 : 0)) must(sys.run(e.code, { user: e.user, date: e.d, time: e.t }, e.p));
  must(sys.run('CO43', batch(eve, '224000'), { budat: eve })); must(sys.run('KKAO', batch(eve, '225000'), { budat: eve })); must(sys.run('CO88', batch(eve, '231000'), { budat: eve, text: 'Opening balance WIP' }));
  P.begun = orders; return stock;
}
