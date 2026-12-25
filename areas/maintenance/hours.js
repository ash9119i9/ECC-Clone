// Hours of maintenance that were typed twice. Most are taken back within days (IW45). Some are noticed only after the month was settled: the cost centre of that month keeps
// the cost, and a later month gets the credit.
import { addDays, daysBetween, pad, r2 } from '../../core/util.js';

const next = (d, n) => { const m = +d.slice(0, 4) * 12 + +d.slice(4, 6) - 1 + n; return pad(Math.floor(m / 12), 4) + pad(m % 12 + 1, 2); };
export const KINDS = ['HOURS_CANCELLED_LATE', 'HOURS_CANCELLED_LATE_DECOY'];

export function history(h) {
  const { sys, c, q, last, U, m, run, plan, workday } = h, { db } = sys, by = U.by, r = h.rng.fork('maintenance/hours'); if (!sys.handlers.IW45 || !sys.handlers.KO88) return;
  const live = m.maintenance.equipment.filter(e => !e.off && e.spares.length), crew = d => m.hr.staff.filter(p => p.dept === 'MNT' && /^W/.test(p.persk) && p.hire <= d && !(p.left && p.left <= d) && !m.hr.isAway(p.pernr, d)), clerk = l => { const a = l.filter(u => sys.allowed(u, 'IW45')); return r.pick(a.length ? a : l); }, at = () => pad(r.int(8, 17), 2) + pad(r.int(0, 59), 2) + pad(r.int(0, 59), 2);
  // how: late (a later month, after the settlement), same (weeks later, still the same month), first (the first days of the next month, posted into the old one)
  const span = daysBetween(c.start, last), n = x => Math.round(x * Math.min(1, span / 730)), kinds = [...Array(n(r.int(8, 10))).fill('late'), ...Array(n(r.int(3, 5))).fill('same'), ...Array(n(r.int(3, 4))).fill('first')];
  kinds.forEach((how, i) => {
    const wide = Math.max(1, span - 75), some = addDays(c.start, 6 + Math.floor((i + r.next()) * wide / kinds.length)), month = some.slice(0, 6), day = workday(how === 'same' ? month + pad(r.int(2, 6), 2) : how === 'first' ? month + pad(r.int(20, 26), 2) : some); if (day < addDays(c.start, 2) || day > last) return;
    q.push(day, at(), e => {
      const eq = r.pick(live), text = r.pick(['Bearing noise', 'Belt worn', 'Guard loose', 'Oil leak', 'Coupling out of line', 'Sensor fails', 'Hose leaks', 'Valve sticks']), hours = r.pick([2, 2.5, 3, 4, 4.5, 6, 7.5]), two = r.chance(0.4), o = run(e, 'IW31', r.pick(by.pmplanner), { auart: r.chance(0.8) ? 'PM01' : 'PM02', equnr: eq.equnr, ktext: `${text}, ${eq.text}`.slice(0, 40), priok: r.pick(['2', '3', '3', '4']), gstrp: e.date, gltrp: addDays(e.date, r.int(2, 9)), ops: [{ text: r.pick(['Find the cause and repair', 'Repair', 'Change and test']), hours, persons: two ? 2 : 1 }], parts: [], release: true }); if (!o.ok) return; const { aufnr } = o.result;
      plan(e, r.int(0, 2), f => {
        const men = r.shuffle(crew(f.date)).slice(0, two ? 2 : 1); if (!men.length) return; const done = r.pick(['Repaired', 'Part changed', 'Done, tested', '']); men.forEach((p, k) => run(f, 'IW41', r.pick(by.pmtech), { aufnr, vornr: '0010', hours, pernr: p.pernr, budat: f.date, isdd: f.date, final: k === men.length - 1, text: done }));
        // the paper list comes to the office later and is typed again
        plan(f, r.int(1, 3), g => { if (how !== 'late' && g.date.slice(0, 6) !== f.date.slice(0, 6)) return; const x = run(g, 'IW41', r.pick(by.pmtech), { aufnr, vornr: '0010', hours, pernr: men[0].pernr, budat: g.date, isdd: f.date, final: true, text: r.pick([done, 'From the list of the shift', '']) }); if (!x.ok) return;
          plan(g, r.int(0, 3), k => run(k, 'IW32', r.pick(by.pmsuper), { aufnr, do: 'teco' }));
          const month = g.date.slice(0, 6), end = addDays(next(month, 1) + '01', -1), to = how === 'late' ? next(month, r.weighted([[1, 5], [2, 3], [4, 1]])) + pad(r.int(7, 26), 2) : how === 'same' ? addDays(g.date, r.int(8, 14)) : next(month, 1) + '01', when = workday(to); if (when > last || (how === 'same' && when.slice(0, 6) !== month)) return;
          q.push(when, at(), k => { const row = db.one('AFRU', { RUECK: x.result.rueck, RMZHL: x.result.rmzhl }); if (!row || row.STOKZ) return; run(k, 'IW45', clerk(by.pmsuper), { rueck: row.RUECK, rmzhl: row.RMZHL, budat: how === 'first' ? end : k.date }); }); });
      });
    });
  });
}

// By rule: the cancellation (AFRU-STZHL) is posted in a later period than the confirmation, and in between the order had passed on the cost of that period (KO88)
export function derive(sys) {
  const { db } = sys, dmy = d => `${d.slice(6)}.${d.slice(4, 6)}.${d.slice(0, 4)}`, add = (kind, x, fact, expected) => sys.truth.push({ kind, sub: 'transactions', key: `${x.k}/${x.z}`, objects: [x.a, x.k], fact, expected, note: 'AFRU-STZHL, AFRU-BUDAT, COEP' }); let near = 0;
  for (const x of db.query(`SELECT o."RUECK" k,o."RMZHL" z,o."AUFNR" a,o."PERNR" p,o."ISMNW" h,o."BUDAT" b,o."SKOSTL" s,o."BELNR_IST" n,c."BUDAT" cb,c."ERSDA" ce FROM "AFRU" c JOIN "AFRU" o ON o."MANDT"=c."MANDT" AND o."RUECK"=c."RUECK" AND o."RMZHL"=c."STZHL" JOIN "AUFK" k ON k."MANDT"=o."MANDT" AND k."AUFNR"=o."AUFNR" AND k."AUTYP"='30' WHERE c."MANDT"='800' AND c."STZHL"<>'00000000' ORDER BY 1,2`)) {
    const later = x.cb.slice(0, 6) > x.b.slice(0, 6), passed = later && db.query(`SELECT 1 FROM "COEP" l JOIN "COBK" h ON h."MANDT"=l."MANDT" AND h."KOKRS"=l."KOKRS" AND h."BELNR"=l."BELNR" WHERE l."MANDT"='800' AND l."OBJNR"=? AND h."VRGNG"='KOAO' AND h."BUDAT">=? AND h."BUDAT"<? AND h."CPUDT"<=? LIMIT 1`, 'OR' + x.a, x.b, x.cb.slice(0, 6) + '01', x.ce).length;
    if (passed) { const v = r2(db.query('SELECT SUM("WKGBTR") v FROM "COEP" WHERE "KOKRS"=? AND "BELNR"=? AND "OBJNR"=?', '1000', x.n, 'OR' + x.a)[0].v); add('HOURS_CANCELLED_LATE', x, `${x.h} hours of ${x.p} on order ${x.a}, posted on ${dmy(x.b)}, were cancelled on ${dmy(x.cb)}, after the order had passed the cost of ${x.b.slice(4, 6)}/${x.b.slice(0, 4)} on`, { hours: x.h, value: v, from: x.b.slice(0, 6), to: x.cb.slice(0, 6) }); }
    else if ((daysBetween(x.b, x.ce) > 6 || x.ce.slice(0, 6) > x.b.slice(0, 6)) && near++ < 9) add('HOURS_CANCELLED_LATE_DECOY', x, later ? 'Cancelled in the next month, but before the order was settled' : `Entered on ${dmy(x.ce)}, but posted in the month of the confirmation`, 'no finding');
  }
}
