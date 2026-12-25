// Two years in maintenance: machines break, plans fall due, parts are taken, hours are booked, orders are completed.
import { addDays, weekday, pad, r2 } from '../../core/util.js';
import { CODES, codeOf, EXTERNAL, monthEnd } from './settings.js';

const words = (kat, group) => CODES[kat][group].split('|');
const fault = (r, e, damage = r.int(0, 5)) => ({ group: e.group, fecod: codeOf(damage), oteil: codeOf(r.chance(0.7) ? damage : r.int(0, 5)), urcod: codeOf(r.int(0, 6)), qmtxt: `${words('C', e.group)[damage]}, ${e.text}`.slice(0, 40), part: words('B', e.group)[damage] });
const partsOf = (r, e, max = 3) => r.shuffle(e.spares).slice(0, r.int(1, max)).map(s => ({ matnr: s.matnr, menge: s.price > 3000 ? 1 : r.int(1, 4) }));

// Old orders that were never finished, and the backlog of the last weeks before the start.
export function opening(sys, c) {
  const r = sys.rng.fork('maintenance opening'), { equipment } = sys.master.maintenance, on = d => sys.db.select('USR02', { BNAME: [...sys.users.by.pmplanner, ...sys.users.by.pmsuper], ERDAT: { op: '<=', v: d } }, { order: 'BNAME', fields: ['BNAME'] })[0]?.BNAME || 'BATCHUSER', days = [];
  for (let i = r.int(20, 35); i > 0; i--) days.push(r.chance(0.6) ? addDays('20210601', r.int(0, 1200)) : addDays(c.start, -r.int(3, 60)));
  for (const d of days.sort()) { const e = r.pick(equipment.filter(x => !x.off && x.spares.length)), f = fault(r, e), when = { user: on(d), date: d, time: pad(r.int(9, 17), 2) + '2000' }, o = sys.run('IW31', when, { auart: r.chance(0.7) ? 'PM01' : 'PM02', equnr: e.equnr, ktext: f.qmtxt, priok: '3', gstrp: d, gltrp: addDays(d, 10), ops: [{ text: `Repair ${f.part}`, hours: r.int(2, 9), persons: r.int(1, 2) }], parts: r.chance(0.5) ? partsOf(r, e, 2) : [], release: r.chance(0.8) }); if (o.ok && d > '20230410' && r.chance(0.6)) sys.run('IW41', { ...when, user: 'BATCHUSER' }, { aufnr: o.result.aufnr, hours: r.int(1, 4), pernr: sys.master.hr.staff.find(p => p.dept === 'MNT' && p.hire < d && !sys.master.hr.isAway(p.pernr, d))?.pernr, text: 'Work started' }); }
}

export function plantHistory(h) {
  const { sys, c, q, last, U, m, run, off, plan, posted, mostly, release } = h, r = h.rng.fork('plant'), { db } = sys, { equipment, places } = m.maintenance, by = U.by, live = equipment.filter(e => !e.off && e.spares.length), weights = live.map(e => [e, e.weight]), staff = m.hr.staff;
  const tech = werks => werks === '1020' ? by.pmtech.at(-1) : r.pick(by.pmtech.slice(0, -1)), slip = { n: r.int(2, 5) };
  // Who did the work on a day: a worker of maintenance who was there. Now and then somebody types a wrong personnel number.
  // The work is spread: somebody who still has the hours that day, else the one with the least. others: who is on the job already.
  const load = new Map(), has = (p, day) => load.get(day + p.pernr) || 0, crew = day => staff.filter(p => p.dept === 'MNT' && /^W/.test(p.persk) && p.hire <= day && !(p.left && p.left <= day)), hands = (day, hours) => crew(day).filter(p => !m.hr.isAway(p.pernr, day) && has(p, day) + hours <= 8).length;
  const hand = (day, hours, others = []) => {
    const team = crew(day), wrong = slip.n > 0 && r.chance(0.0008) && team.filter(p => m.hr.isAway(p.pernr, day)); if (wrong?.length) { slip.n--; return r.pick(wrong).pernr; }
    const there = team.filter(p => !m.hr.isAway(p.pernr, day) && !others.includes(p.pernr)), free = there.filter(p => has(p, day) + hours <= 8), p = free.length ? r.pick(free) : there.reduce((a, b) => has(b, day) < has(a, day) ? b : a); load.set(day + p.pernr, has(p, day) + hours); return p.pernr;
  };
  const firms = m.vendors.filter(v => !v.avoid && v.group === 'ZSRV' && v.bukrs.includes('1000') && (!v.from || v.from < c.start) && (v.waers || 'INR') === 'INR' && db.count('LFM1', { LIFNR: v.lifnr, EKORG: c.ekorg })), buyer = v => U.buyers[parseInt(v.lifnr, 10) % U.buyers.length], stocked = (werks, x) => (db.one('MARD', { MATNR: x.matnr, WERKS: werks, LGORT: '0003' })?.LABST || 0) >= x.menge;
  const closing = new Set(), done = [], odd = { late: 0, inspection: 0 }, wish = { late: r.int(5, 9), inspection: r.int(4, 7) }; let extra = 500;

  // ---- one order from release to completion
  // o: { aufnr, equnr, auart, werks, ops: [{ hours, persons }], eq, qmnum, parts, outside, stop: { d, t, priok } when the machine stands still }
  function work(e, o) {
    const wants = o.parts?.length ? db.query(`SELECT "RSPOS" p, "MATNR" m, "BDMNG" n FROM "RESB" WHERE "MANDT"=? AND "RSNUM"=(SELECT "RSNUM" FROM "AFKO" WHERE "MANDT"=? AND "AUFNR"=?) ORDER BY 1`, db.mandt, db.mandt, o.aufnr).map(x => ({ rspos: x.p, matnr: x.m, menge: x.n })) : [];
    plan(e, o.stop ? (o.stop.priok === '1' || r.chance(0.7) ? 0 : 1) : r.int(0, 2), f => supply(f, o, wants, 0));
  }
  function supply(e, o, wants, tries) { // waits for parts that are not in stock, then goes on without them
    const ready = wants.filter(x => stocked(o.werks, x)), missing = wants.filter(x => !stocked(o.werks, x));
    if (ready.length) run(e, 'MIGO_GI', mostly(U.warehouse[o.werks]), { aufnr: o.aufnr, budat: e.date, items: ready });
    if (missing.length && (o.stop ? tries < 1 && r.chance(0.25) : tries < 3 && r.chance(0.7))) return plan(e, o.stop ? r.weighted([[r.int(1, 3), 3], [r.int(4, 16), 1]]) : r.int(4, 11), f => supply(f, o, missing, tries + 1)); labour(e, o);
  }
  function labour(e, o) {
    // Each operation takes its hours, day by day, and everybody on it confirms their own time. A machine that stands still is worked on in two shifts, other work waits until enough people are free. Some are kept free for breakdowns.
    const days = []; o.took = 0; o.ops.forEach((x, n) => { let rest = Math.max(0.5, Math.round(x.hours * (0.7 + r.next() * 0.7) * 2) / 2); o.took += rest; for (; rest > 0;) { const shifts = []; for (let s = o.stop ? 2 : 1; s > 0 && rest > 0; s--) { shifts.push(Math.min(8, rest)); rest -= shifts.at(-1); } days.push({ vornr: pad((n + 1) * 10, 4), persons: x.persons, shifts, final: rest <= 0 }); } });
    const step = (f, i, tries = 0) => { const x = days[i], back = i ? f.date : posted(f, e.date); if (!o.stop && tries < 9 && hands(back, x.shifts[0]) < x.persons + 4) return plan(f, 1, g => step(g, i, tries + 1)); const who = tech(o.werks), on = []; for (const hours of x.shifts) for (let k = 0; k < x.persons; k++) if (!k || hands(back, hours)) on.push([hand(back, hours, on.map(y => y[0])), hours]);
      on.forEach(([pernr, hours], n) => run(f, 'IW41', who, { aufnr: o.aufnr, vornr: x.vornr, hours, pernr, budat: back, isdd: back, final: x.final && n === on.length - 1, text: o.auart === 'PM01' ? r.pick(['Repaired and tested', 'Part changed', 'Adjusted', 'Repaired']) : 'Done as planned' }));
      if (i + 1 < days.length) plan(f, 1, g => step(g, i + 1)); else { o.last = back; finish(f, o); } };
    plan(e, o.stop ? 0 : r.int(0, 1), f => step(f, 0));
  }
  function finish(e, o) {
    if (o.auart === 'PM01' && r.chance(0.05) && o.eq.spares.length) { const x = { matnr: r.pick(o.eq.spares).matnr, menge: 1 }; if (stocked(o.werks, x)) run(e, 'MIGO_GI', mostly(U.warehouse[o.werks]), { aufnr: o.aufnr, budat: e.date, items: [x] }); } // taken without a reservation
    if (o.auart === 'PM03' && odd.inspection < wish.inspection && r.chance(0.004)) { const s = o.eq.spares.map(x => ({ matnr: x.matnr, menge: 1 })).find(x => stocked(o.werks, x)); if (s && run(e, 'MIGO_GI', mostly(U.warehouse[o.werks]), { aufnr: o.aufnr, budat: e.date, items: [s] }).ok) odd.inspection++; } // an inspection needs no parts
    if (o.qmnum) plan(e, o.stop && r.chance(0.3) ? r.int(1, 3) : 0, f => run(f, 'IW22', r.pick([...by.pmsuper, ...by.pmplanner]), { qmnum: o.qmnum, ...(o.stop && runsAgain(f, o)) }));
    if (r.chance(0.012)) return; // nobody completes it
    const wait = o.outside ? r.int(1, 6) : r.weighted([[r.int(0, 4), 80], [r.int(5, 20), 15], [r.int(30, 90), 5]]);
    const complete = f => { if (o.outside && !o.accepted && (o.tries = (o.tries || 0) + 1) < 9) return plan(f, 7, complete); if (run(f, 'IW32', r.pick(by.pmsuper), { aufnr: o.aufnr, do: 'teco' }).ok) { done.push({ aufnr: o.aufnr, date: f.date }); leftover(f, o); } }; plan(e, wait, complete);
  }
  // When the machine ran again: after the way to it and the work, or in the course of the last day of work.
  function runsAgain(e, o) {
    const mins = t => +t.slice(0, 2) * 60 + +t.slice(2, 4), now = e.date === o.last ? mins(e.time) : 1439, wait = { 1: r.int(10, 90), 2: r.int(30, 240) }[o.stop.priok] ?? r.int(60, 420);
    const at = o.last <= o.stop.d ? mins(o.stop.t) + wait + Math.round(o.took * 45) : r.int(500, 1200), end = Math.max(o.last <= o.stop.d ? mins(o.stop.t) + 5 : 0, Math.min(at, now, 1439)); return { ausbs: o.last <= o.stop.d ? o.stop.d : o.last, auztb: pad(Math.floor(end / 60), 2) + pad(end % 60, 2) + '00' };
  }
  // Parts booked on an order long after its work was done, and now and then on the day it was completed
  function leftover(e, o) {
    if (o.auart === 'PM03') return; const late = odd.late < wish.late && r.chance(0.003); if (!late && !r.chance(0.004)) return;
    plan(e, late ? r.int(5, 27) : 0, f => { const s = o.eq.spares.map(x => ({ matnr: x.matnr, menge: 1 })).find(x => stocked(o.werks, x)); if (s && run(f, 'MIGO_GI', mostly(U.warehouse[o.werks]), { aufnr: o.aufnr, budat: f.date, items: [s] }).ok && late) odd.late++; });
  }
  // A supplier does the work: purchase order for the order, service entry, invoice.
  function outside(e, o, text) {
    const v = r.pick(firms), val = r.int(8, 140) * 500, po0 = run(e, 'ME21N', buyer(v), { bsart: 'NB', bukrs: '1000', ekorg: c.ekorg, ekgrp: c.ekgrp[1], lifnr: v.lifnr, bedat: e.date, items: [{ txz01: text.slice(0, 40), matkl: '09001', menge: 1, meins: 'LE', netpr: val, werks: o.werks, eindt: addDays(e.date, 10), mwskz: v.taxCode || 'G1', pstyp: '9', knttp: 'F', aufnr: o.aufnr, hkont: EXTERNAL }] }); if (!po0.ok) { o.accepted = true; return; }
    const po = { ebeln: po0.result.ebeln, v, bukrs: '1000', buyer: buyer(v), date: e.date }; plan(e, 0, f => run(f, 'IW32', r.pick(by.pmplanner), { aufnr: o.aufnr, do: 'order', ebeln: po.ebeln, lifnr: v.lifnr }));
    release(e, po, f0 => plan(f0, r.int(2, 14), f => { const got = run(f, 'ML81N', r.pick(U.requesters), { ebeln: po.ebeln, ebelp: '00010', budat: f.date, value: val, text: text.slice(0, 40) }); if (!got.ok) return; o.accepted = true; const pos = db.one('EKPO', { EBELN: po.ebeln, EBELP: '00010' });
      plan(f, r.int(3, 25), g => run(g, 'MIRO', mostly(U.ap), { bukrs: '1000', lifnr: v.lifnr, bldat: addDays(g.date, -r.int(0, 2)), budat: g.date, xblnr: 'S' + g.date.slice(2, 4) + '/' + pad(r.int(1, 99999), 5), items: [{ ebeln: po.ebeln, ebelp: '00010', menge: 1, wrbtr: val, mwskz: pos.MWSKZ, ...(pos.WEBRE ? { lfbnr: got.result.lblni || got.result.mblnr, lfgja: got.result.mjahr, lfpos: '0001' } : {}) }] })); }));
  }

  // ---- from the malfunction to the order
  function breakdown(e, eq, damage) {
    if (eq.off) return;
    const f = fault(r, eq, damage), stop = r.chance(0.45), priok = r.weighted(stop ? [['1', 5], ['2', 6], ['3', 1]] : [['2', 2], ['3', 6], ['4', 2]]), hour = pad(Math.max(6, +e.time.slice(0, 2) - r.int(0, 2)), 2), start = +e.time.slice(0, 2) < 6 ? e.time : hour + (hour === e.time.slice(0, 2) ? '0000' : e.time.slice(2)), n = run(e, 'IW24', tech(eq.werks), { equnr: eq.equnr, ...f, priok, ausvn: e.date, auztv: start, breakdown: stop, task: codeOf(r.int(0, 3)), fetxt: r.pick(['Seen at start of shift', 'Reported by operator', 'Stopped during work', '']) }); if (!n.ok) return;
    plan(e, stop ? { 1: 0, 2: r.chance(0.8) ? 0 : 1 }[priok] ?? r.int(0, 2) : { 1: 0, 2: r.int(0, 1), 3: r.int(1, 5), 4: r.int(3, 14) }[priok], g => order(g, eq, { auart: 'PM01', qmnum: n.result.qmnum, text: f.qmtxt, part: f.part, priok, stop: stop && { d: e.date, t: start, priok } }));
  }
  function order(e, eq, { auart, qmnum, text, part, priok, stop }) {
    if (eq.off) return;
    const ext = firms.length && auart === 'PM01' && r.chance(0.08), hours = r.weighted([[r.int(1, 3), 5], [r.int(3, 8), 4], [r.int(8, 20), 1]]), persons = r.weighted(hours > 7 ? [[2, 5], [3, 3]] : hours > 2 ? [[1, 3], [2, 5], [3, 1]] : [[1, 3], [2, 2]]), parts = r.chance(0.62) ? partsOf(r, eq) : [], now = stop || priok < '3' || r.chance(0.6), user = r.pick(now ? [...by.pmsuper, ...by.pmplanner] : by.pmplanner);
    const n = run(e, 'IW31', user, { auart, equnr: eq.equnr, ktext: text, priok, gstrp: e.date, gltrp: addDays(e.date, r.int(1, 10)), qmnum, ops: [{ text: `${r.pick(['Repair', 'Replace', 'Check and repair'])} ${part.toLowerCase()}`, hours, persons }, ...(ext ? [{ text: 'Work by service firm', hours: 8, steus: 'PM03', sakto: EXTERNAL, matkl: '09001' }] : [])], parts, release: now }); if (!n.ok) return;
    const o = { aufnr: n.result.aufnr, equnr: eq.equnr, auart, werks: eq.werks, ops: [{ hours, persons }], eq, qmnum, parts, outside: ext, stop }, go = f => { if (ext) outside(f, o, text); work(f, o); };
    if (now) go(e); else if (r.chance(0.985)) plan(e, r.weighted([[r.int(1, 6), 8], [r.int(10, 40), 2]]), f => { if (r.chance(0.025)) return run(f, 'IW32', r.pick(by.pmplanner), { aufnr: o.aufnr, do: 'delete' }); if (run(f, 'IW32', r.pick(by.pmsuper), { aufnr: o.aufnr, do: 'release' }).ok) go(f); });
  }
  const request = (e, eq) => { if (eq.off) return; const part = r.pick(words('B', eq.group)), n = run(e, 'IW26', r.pick([...by.pmtech, ...by.pmsuper]), { equnr: eq.equnr, qmtxt: `${r.pick(['Modify', 'Improve access to', 'Renew', 'Check'])} ${part.toLowerCase()}, ${eq.text}`.slice(0, 40), priok: r.pick(['3', '4']) }); if (n.ok && r.chance(0.85)) plan(e, r.int(3, 40), f => order(f, eq, { auart: 'PM01', qmnum: n.result.qmnum, text: `Renew ${part.toLowerCase()}, ${eq.text}`.slice(0, 40), part, priok: '4' })); };
  const inspect = (e, eq) => { if (eq.off) return; const n = run(e, 'IW31', r.pick(by.pmplanner), { auart: 'PM03', equnr: eq.equnr, ktext: `Safety inspection ${eq.text}`.slice(0, 40), priok: '4', ops: [{ text: 'Inspect and record', hours: 2 }], parts: [], release: true }); if (n.ok) { const o = { aufnr: n.result.aufnr, equnr: eq.equnr, auart: 'PM03', werks: eq.werks, ops: [{ hours: 2, persons: 1 }], eq }; work(e, o); if (r.chance(0.13)) plan(e, 1, f => { const x = run(f, 'IW25', tech(eq.werks), { equnr: eq.equnr, qmtxt: `Inspection result ${eq.text}`.slice(0, 40), priok: '4', aufnr: o.aufnr }); if (x.ok) plan(f, 1, g => run(g, 'IW22', r.pick(by.pmsuper), { qmnum: x.result.qmnum })); }); } };

  // A large machine is taken apart, worn parts are changed, and it is tested. That takes three or four people some days.
  const large = live.filter(x => x.weight > 1), overhauled = new Set(), overhaul = e => { const eq = r.pick(large.filter(x => !x.off && !overhauled.has(x.equnr + e.date.slice(0, 4)))); if (!eq) return; overhauled.add(eq.equnr + e.date.slice(0, 4)); const persons = r.int(2, 4), ops = [['Take apart and clean', r.int(5, 9)], ['Change worn parts', r.int(7, 16)], ['Assemble, align and test run', r.int(5, 10)]].map(([text, hours]) => ({ text, hours, persons })), parts = partsOf(r, eq), n = run(e, 'IW31', r.pick(by.pmplanner), { auart: 'PM02', equnr: eq.equnr, ktext: `Overhaul ${eq.text}`.slice(0, 40), priok: '4', gstrp: e.date, gltrp: addDays(e.date, 12), ops, parts, release: true }); if (n.ok) work(e, { aufnr: n.result.aufnr, equnr: eq.equnr, auart: 'PM02', werks: eq.werks, ops, eq, parts }); };
  // Month end: the costs of last month go to the cost centres.
  function settle(e, budat) { for (const o of db.query(`SELECT "AUFNR" a FROM "AUFK" o WHERE "MANDT"=? AND "AUTYP"='30' AND "IDAT3"='00000000' AND ABS((SELECT COALESCE(SUM("WKGBTR"),0) FROM "COEP" WHERE "OBJNR"=o."OBJNR" AND "WRTTP"='04'))>0.005 ORDER BY 1`, db.mandt)) run(e, 'KO88', U.batch, { aufnr: o.a, budat }); }
  // A machine that was sold or scrapped in asset accounting should be taken out of use here as well. That is often forgotten.
  const seen = new Set(); function retired(e) { for (const x of db.query(`SELECT z."EQUNR" k FROM "ILOA" l JOIN "ANLA" a ON a."MANDT"=l."MANDT" AND a."BUKRS"=l."BUKRS" AND a."ANLN1"=l."ANLNR" AND a."ANLN2"=l."ANLUN" JOIN "EQUZ" z ON z."MANDT"=l."MANDT" AND z."ILOAN"=l."ILOAN" AND z."DATBI"='99991231' WHERE l."MANDT"=? AND l."ANLNR"<>'' AND a."DEAKT">'00000000' ORDER BY 1`, db.mandt)) { if (seen.has(x.k) || !known.has(x.k)) continue; seen.add(x.k); if (r.chance(0.4) && run(e, 'IE02', r.pick(by.pmmaster), { equnr: x.k, inactive: true }).ok) known.get(x.k).off = true; } }
  // ---- the calendar
  const known = new Map(equipment.map(e => [e.equnr, e])), needs = (equnr, auart, days) => { const eq = known.get(equnr); return auart === 'PM02' && eq?.spares.length && days >= 60 && r.chance(0.4) ? partsOf(r, eq, 2) : []; };
  for (let d = c.start; d <= last; d = addDays(d, 1)) {
    q.push(d, '013000', e => { const x = run(e, 'IP30', U.batch, { parts: needs }); if (x.ok) for (const o of x.result.orders) work(e, { ...o, eq: known.get(o.equnr), parts: [1] }); });
    if (sys.handlers.KO88 && d.slice(6) === '05') q.push(d, '023000', e => settle(e, addDays(d.slice(0, 6) + '01', -1))); if (d.slice(6) === '20') q.push(d, '173000', retired); if (off(d)) continue; const wd = weekday(d), k = wd === 6 ? 0.5 : 1;
    for (let i = Math.round(k * r.int(3, 8)); i > 0; i--) q.push(d, h.clock(), e => breakdown(e, r.weighted(weights)));
    if (r.chance(0.8 * k)) q.push(d, h.clock(), e => request(e, r.pick(live))); for (let i = r.int(1, 3); i > 0; i--) if (r.chance(k)) q.push(d, h.clock(), e => inspect(e, r.pick(live))); if (r.chance(0.3 * k)) q.push(d, h.clock(), overhaul);
    if (r.chance(0.07)) q.push(d, h.clock(), e => { const eq = r.pick(live.filter(x => !x.off)), p = r.pick(places.filter(x => x.werks === eq.werks)); run(e, 'IE02', r.pick(by.pmmaster), { equnr: eq.equnr, tplnr: p.tplnr }); });
    if (r.chance(0.035)) q.push(d, h.clock(), e => { const like = r.pick(live.filter(x => !x.off)), old = db.one('EQUI', { EQUNR: like.equnr }), p = r.pick(places.filter(x => x.werks === like.werks)), text = `${like.text.replace(/ \S+$/, '')} ${p.a}-${pad(++extra, 3)}`, x = run(e, 'IE01', r.pick(by.pmmaster), { eqart: old.EQART, text, tplnr: p.tplnr, abckz: '2', ansdt: e.date, answt: r2(old.ANSWT * 1.1), herst: old.HERST, serge: old.HERST.slice(0, 2).toUpperCase() + e.date.slice(2, 4) + '-' + r.int(10000, 99999), typbz: old.TYPBZ, invnr: `INV-${pad(extra, 5)}`, gewrk: db.select('EQUZ', { EQUNR: like.equnr }, { limit: 1 })[0].GEWRK, tidnr: `${p.a}-${pad(extra, 3)}` }); if (!x.ok) return;
      const eq = { ...like, off: false, equnr: x.result.equnr, text }; known.set(eq.equnr, eq); live.push(eq); weights.push([eq, 0.5]); if (r.chance(0.6)) plan(e, r.int(1, 10), f => { const days = r.pick([90, 180]), t = run(f, 'IP41', r.pick(by.pmmaster), { equnr: eq.equnr, text: `${days === 90 ? 'Quarterly' : 'Half-yearly'} service ${text}`.slice(0, 40), days, sort: days === 90 ? 'QUARTERLY' : 'HALF-YEARLY' }); if (t.ok) run(f, 'IP10', r.pick(by.pmmaster), { warpl: t.result.warpl, date: addDays(f.date, days) }); }); });
    if (sys.handlers.KO88 && d.slice(6) >= '10' && !closing.has(d.slice(0, 6))) { closing.add(d.slice(0, 6)); q.push(d, '190000', e => { const old = done.filter(o => o.date < addDays(d, -30)); if (!old.length) return; const x = run(e, 'IW38', r.pick(by.pmplanner), { orders: old.map(o => o.aufnr) }); if (x.ok) for (const o of old) if (db.count('JEST', { OBJNR: 'OR' + o.aufnr, STAT: 'I0046', INACT: '' })) done.splice(done.indexOf(o), 1); }); }
  }
  // Readings of the running hours at the start of each month
  for (const x of m.maintenance.points) { const speed = Math.max(1, x.daily); let base = x.hours; for (let d = c.start; d <= last; d = addDays(monthEnd(d), 1)) plan(d, r.int(0, 3), e => { const eq = known.get(x.equnr); if (eq.off) return; if (run(e, 'IK11', tech(eq.werks), { point: x.point, value: Math.round(base) }).ok) base += speed * 30 * (0.8 + r.next() * 0.4); }, h.clock()); }
  // Machines that fail again and again with the same damage, and others that fail as often, each time in another way
  const pool = r.shuffle(live.filter(e => e.weight < 1.5)); for (let i = r.int(6, 7); i > 0; i--) { const eq = pool.pop(), damage = r.int(0, 5); for (let d = addDays(c.start, r.int(3, 50)); d <= last; d = addDays(d, r.int(12, 35))) plan(d, 0, e => breakdown(e, eq, damage)); }
  for (let i = 2; i > 0; i--) { const eq = pool.pop(); let k = r.int(0, 5); for (let d = addDays(c.start, r.int(3, 50)); d <= last; d = addDays(d, r.int(18, 40))) { const damage = k++ % 6; plan(d, 0, e => breakdown(e, eq, damage)); } }
}
