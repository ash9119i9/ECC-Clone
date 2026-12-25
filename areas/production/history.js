// Two years on the shop floor: planning at night, orders and releases in the morning, two shifts of work, quality, month end.
import { addDays, weekday, daysBetween, r3, pad, sum, fiscal } from '../../core/util.js';
import { missing } from './orders.js';
import { balance, isStatus } from '../co.js';
import { STATUS as S, PLANT } from './settings.js';
import { versions, centre } from './structure.js';
import { floor, elapsed, crewOf, DAY } from './shop.js';
import { buying } from './buying.js';
import { closeNow } from './periods.js';
import { activityTotals } from './closing.js';
import { receivers } from './costing.js';

export function history(h) {
  const { sys, c, q, last, U, off, rng, mostly, plan, mats } = h, { db } = sys, P = sys.master.production, by = sys.users.by, buy = buying(h), eye = { db };
  const planner = U.planners, scheduler = by.scheduler, crew = by.operator, inspector = by.qainsp, clerk = by.costing, engineer = by.engineer, store = () => mostly(U.warehouse[PLANT]), days = daysBetween(c.start, last) + 1;
  const info = new Map(); for (const [list, level] of [[P.products, 0], [P.configurable || [], 0], [P.semi, undefined]]) for (const s of list) info.set(s.x.matnr, { s, level: level ?? s.level });
  P.seen = { twice: [], cancelled: [], typo: [], noIssue: [], stuck: [], neverClosed: [] };

  // ---- time on the shop floor: two shifts from 6 to 22, Sundays only in the rush at the end of March
  const rush = d => d.slice(4) >= '0305' && d.slice(4) <= '0331', closed = d => off(d) && !(rush(d) && weekday(d) === 0), hour = () => pad(rng.int(6, 21), 2) + pad(rng.int(0, 59), 2) + pad(rng.int(0, 59), 2);
  const shop = (e, wait, fn) => { let d = addDays(e.date, wait), t; while (closed(d)) d = addDays(d, 1); if (d === e.date) { const m = +e.time.slice(0, 2) * 60 + +e.time.slice(2, 4) + rng.int(10, 150); if (m > 1319) { d = addDays(d, 1); while (closed(d)) d = addDays(d, 1); t = '06' + pad(rng.int(0, 59), 2) + pad(rng.int(0, 59), 2); } else t = pad(Math.floor(m / 60), 2) + pad(m % 60, 2) + pad(rng.int(0, 59), 2); } else t = hour(); if (d <= last) q.push(d, t, fn); };
  // Weeks in which half of the machines of a work centre stand still
  const live = P.centres.filter(x => !x.dead && !/PACK|TEST/.test(x.arbpl)), broken = Array.from({ length: Math.max(1, Math.round(days / 110)) }, () => { const from = addDays(c.start, rng.int(20, Math.max(21, days - 15))); return { id: live[rng.int(0, live.length - 1)].id, from, to: addDays(from, rng.int(4, 9)) }; });
  // The floor: machines, their weeks standing still, and the people of the three cost centres
  const shifts = []; for (let d = c.start; shifts.length < days + 60; d = addDays(d, 1)) if (d > last ? weekday(d) : !closed(d)) shifts.push(d); const ground = floor(shifts), now = e => ground.minute(e.date, e.time), weak = rng.shuffle(live.filter(x => !/ASSY|PAINT/.test(x.arbpl))).slice(0, 2).map(x => x.id), bad = Array.from({ length: Math.max(1, Math.round(days / 75)) }, () => { const from = addDays(c.start, rng.int(5, Math.max(6, days - 10))); return { id: live[rng.int(0, live.length - 1)].id, from, to: addDays(from, rng.int(5, 12)) }; });
  for (const b of broken) if (b.from <= last) q.push(b.from, '055500', () => ground.block({ ARBID: b.id, centre: centre(db, b.id) }, ground.minute(b.to, '220000')));
  const during = (list, id, d) => list.some(b => b.id === id && b.from <= d && b.to >= d);
  // Who did the work is known when it is reported: somebody of the cost centre who was employed and present on these days.
  const crewAt = crewOf(sys), here = (t, today) => { if (!t.kostl) return t; const { kostl, ...x } = t, l = crewAt(kostl, t.from, t.to, today); return { ...x, pernr: l.length ? rng.pick(l) : 0 }; };
  const run = (e, code, user, p) => h.run(e, code, user, p.times ? { ...p, times: p.times.map(t => here(t, e.date)) } : p);
  // Pieces lost at one operation: one or two in a hundred over the whole order, more on the two weak work centres and in bad weeks
  const scrapOf = (o, op, n, d) => { const rate = (o.level === 0 ? 0.004 : 0.026) / o.ops * (weak.includes(op.ARBID) ? 3 : 1) * (during(broken, op.ARBID, d) || during(bad, op.ARBID, d) ? 7 : 1), most = Math.max(1, Math.ceil(n * 0.08)); return n < 3 ? 0 : rng.chance(n * rate / ((1 + most) / 2)) ? rng.int(1, most) : 0; };
  // One operation on the floor: from and to in minutes, dates for the confirmation
  const work = (o, i, n, ready) => { const op = o.route[i], pace = o.pace * rng.int(94, 106) / 100, t = ground.take(op, n, pace, ready), [from, at] = ground.date(t.from), [to, until] = ground.date(t.to, true), lost = scrapOf(o, op, n, from); return { ...t, op, pace, lost, n, time: { from, at, to, until, crew: t.k, kostl: op.centre.kostl, good: n - lost, bad: lost } }; };
  const entry = m => { const [d, t] = ground.date(m, true); return [d, pad(Math.floor((+t.slice(0, 2) * 60 + +t.slice(2, 4) + rng.int(1, 9)) / 60), 2) + pad((+t.slice(2, 4) + 60) % 60, 2) + pad(rng.int(0, 59), 2)]; }, book = (m, fn) => { const [d, t] = entry(m); if (d && d <= last) q.push(d, t, fn); };

  // ---- orders
  const waiting = [], promised = new Map(), stock = m => m.includes('|') ? (([m, v, n]) => sum(db.select('MSKA', { MATNR: m, WERKS: PLANT, SOBKZ: 'E', VBELN: v, POSNR: n }, { fields: ['KALAB'] }), x => x.KALAB))(m.split('|')) : db.query(`SELECT SUM("LABST") s FROM "MARD" WHERE "MANDT"='800' AND "MATNR"=? AND "WERKS"='1010'`, m)[0].s || 0, finished = new Set(), completed = [], accept = [];
  function born(o, start) {
    const x = info.get(o.matnr); if (!x) return; const k = { ...o, ...x, start, tries: 0, pace: rng.int(88, 111) / 100 };
    k.kind = sum(k.route, r => elapsed(r, k.menge)) < DAY * (x.level === 3 ? 2 : 1) || rng.chance(0.3) ? 'whole' : 'step'; k.extra = x.level > 1 && rng.chance(0.03) && k.menge >= 10 ? Math.max(1, Math.round(k.menge * 0.04)) : 0; waiting.push(k); return k; // extra: a few pieces more than ordered
  }
  // The planner turns planned orders into production orders two days before they start, in the rush earlier. A few by hand, and some large lots are split.
  function convert(e) {
    const until = addDays(e.date, rush(e.date) ? 5 : weekday(e.date) === 5 ? 4 : 2), list = db.query(`SELECT "PLNUM" p,"MATNR" m,"GSMNG" n,"PSTTR" s,"DISPO" d FROM "PLAF" WHERE "MANDT"='800' AND "PLWRK"='1010' AND "PSTTR"<=? ORDER BY "DISPO" DESC,1`, until), user = mostly(planner); if (!list.length) return;
    const start = x => x.s < e.date ? e.date : x.s, some = list.filter(() => rng.chance(0.06)), rest = list.filter(x => !some.includes(x)), big = [];
    if (rest.length) { const r = run(e, 'CO41', user, { list: rest.map(x => ({ plnum: x.p })) }); if (r.ok) r.result.forEach((o, i) => { const k = born(o, start(rest[i])); if (k && k.level > 0 && k.menge >= 20 && rng.chance(0.06)) big.push(k); }); }
    for (const x of some) h.plan(e, 0, f => { if (!db.count('PLAF', { PLNUM: x.p })) return; const r = run(f, 'CO40', user, { plnum: x.p }); if (r.ok) born(r.result, start(x) < f.date ? f.date : start(x)); });
    for (const k of big) h.plan(e, 0, f => { const n = Math.ceil(k.menge * 0.6), r = waiting.includes(k) && run(f, 'CO02', user, { aufnr: k.aufnr, menge: n }); if (!r?.ok) return; const rest = k.menge - n; k.menge = n; const two = run(f, 'CO01', user, { matnr: k.matnr, menge: rest, gstrp: addDays(f.date, 3), text: `Rest of ${k.aufnr.replace(/^0+/, '')}` }); if (two.ok) born(two.result, addDays(f.date, 3)); });
  }
  // Each morning the scheduler releases what starts and has its parts. Orders with missing parts wait, and are started without them when it lasts too long.
  const parts = o => db.select('RESB', { RSNUM: o.rsnum, SCHGT: '' }, { fields: ['MATNR', 'BDMNG', 'SOBKZ', 'KDAUF', 'KDPOS', 'SHKZG'] }).filter(p => p.SHKZG !== 'S').map(p => p.SOBKZ ? { MATNR: [p.MATNR, p.KDAUF, p.KDPOS].join('|'), BDMNG: p.BDMNG } : p); // a part of the order stock is counted for that order only
  function releases(e) {
    const go = [], force = [], drop = [], left = new Map(), free = m => { if (!left.has(m)) left.set(m, stock(m) - (promised.get(m) || 0)); return left.get(m); };
    for (const o of [...waiting].sort((a, b) => a.start < b.start ? -1 : a.start > b.start ? 1 : b.level - a.level)) {
      if (o.start > addDays(e.date, o.level === 3 ? 1 : 0) || o.stay) continue; o.parts ||= parts(o); if (o.lot !== o.menge) { o.lot = o.menge; o.parts = parts(o); }
      const short = o.parts.filter(p => free(p.MATNR) < p.BDMNG); o.tries++;
      if (short.length && o.tries >= 2 && o.menge >= 4 && !o.owner) { // enough parts for a good part of the lot: the scheduler starts with that, planning brings the rest again
        const n = Math.floor(o.menge * Math.min(...short.map(p => free(p.MATNR) / p.BDMNG)) * 0.99); if (n >= Math.max(2, o.menge * 0.35) && run(e, 'CO02', mostly(scheduler), { aufnr: o.aufnr, menge: n }).ok) { o.lot = o.menge = n; o.extra = 0; o.parts = parts(o); short.length = 0; } }
      if (short.length) { if (o.tries > (o.owner ? 90 : 30)) drop.push(o); else if (!o.owner && o.tries >= 7 && short.length < 3 && short.length < o.parts.length && rng.chance(0.01)) { force.push(o); o.short = true; } else { if (o.tries === 1 && rng.chance(0.008)) h.plan(e, 0, f => run(f, 'CO02', mostly(scheduler), { aufnr: o.aufnr, release: true })); continue; } }
      else go.push(o); if (!drop.includes(o)) for (const p of o.parts) { left.set(p.MATNR, free(p.MATNR) - p.BDMNG); promised.set(p.MATNR, (promised.get(p.MATNR) || 0) + p.BDMNG); }
    }
    const start = (list, more) => { if (!list.length) return; const r = run(e, 'CO05N', mostly(scheduler), { orders: list.map(o => o.aufnr), print: true, ...more }); for (const o of list) { waiting.splice(waiting.indexOf(o), 1); if (r.ok) { o.begun = e.date; issue(e, o); } else unpromise(o); } };
    const known = o => isStatus(db, 'OR' + o.aufnr, S.REL); for (const o of go.filter(known)) { waiting.splice(waiting.indexOf(o), 1); o.begun = e.date; issue(e, o); }
    start(go.filter(o => !known(o))); start(force, { force: true }); if (drop.length) { run(e, 'COHV', planner[0], { orders: drop.map(o => o.aufnr), action: 'delete' }); drop.forEach(o => waiting.splice(waiting.indexOf(o), 1)); }
  }
  const unpromise = o => { for (const p of o.parts || []) promised.set(p.MATNR, Math.max(0, (promised.get(p.MATNR) || 0) - p.BDMNG)); };
  function issue(e, o) {
    if (o.level === 3) return shop(e, rng.chance(0.4) ? 1 : 0, f => { unpromise(o); make(f, o); }); // blanks take their material when they are confirmed
    shop(e, 0, f => { unpromise(o); if (o.level > 0 && lucky('noIssue')) { P.seen.noIssue.push(o.aufnr); return make(f, o); } // nobody booked the parts
      const r = run(f, 'MB26', store(), { aufnr: o.aufnr, budat: f.date, force: true }); const go = g => shop(g, rng.pick([0, 0, 1]), i => make(i, o)); if (r.ok && r.result.short.length) later(f, o, 1, go); else go(f); });
  }
  // What was missing is taken as soon as it is there. The work begins with the last part; after about two months the order is built with what there is.
  const later = (e, o, n, go) => shop(e, rng.int(1, 2), f => { const l = missing(eye, o.rsnum), open = db.count('RESB', { RSNUM: o.rsnum, KZEAR: '', XLOEK: '', SCHGT: '' }); if (!open) return go?.(f); if (l.length < open) { const r = run(f, 'MB26', store(), { aufnr: o.aufnr, budat: f.date, force: true }); if (r.ok && !r.result.short.length) return go?.(f); } if (n === 40) { go?.(f); go = null; } if (n < 90) later(f, o, n + 1, go); });

  // ---- the work itself
  const left = { twice: rng.int(6, 10), typo: rng.int(4, 7), noIssue: rng.int(2, 4), stuck: rng.int(6, 9), undone: rng.int(3, 5) }, share = { twice: 0.006, typo: 0.002, noIssue: 0.0015, stuck: 0.009, undone: 0.004 }, lucky = k => left[k] > 0 && rng.chance(share[k] * Math.max(1, 730 / days)) && left[k]-- > 0;
  const who = () => mostly(crew), side = sys.rng.fork('by-products on the floor'), WHY = ['0010', '0010', '0020', '0020', '0030', '0030', '0040', '0050'], AGAIN = ['0110', '0110', '0120', '0120', '0130'];
  function make(e, o) {
    if (o.level > 0 && e.date < addDays(last, -340) && lucky('stuck')) { P.seen.stuck.push(o.aufnr); const n = Math.ceil(o.menge * 0.5), w = work(o, 0, n, now(e)); return book(w.to, f => run(f, 'CO11N', who(), { aufnr: o.aufnr, vornr: '0010', lmnga: n, share: w.pace, budat: f.date, times: [{ ...w.time, good: n, bad: 0 }] })); } // begun and then forgotten
    if (o.kind === 'step') return step(e, o, 0, o.menge + o.extra);
    // All operations are confirmed together at the end. Each one takes its machines when the one before is finished.
    const list = [], next = (i, n, m) => { const w = work(o, i, n, m); list.push(w); n -= w.lost; if (i < o.ops - 1) return book(w.to, () => next(i + 1, n, w.to));
      if (rng.chance(0.02) && n >= 10) { const x = w.time, gone = rng.int(1, Math.ceil(n * 0.05)); x.good = n -= gone; } // a few pieces are not found again
      const p = { aufnr: o.aufnr, grund: rng.pick(WHY), final: true, share: r3(sum(list, w => w.pace) / list.length) }; if (lucky('typo')) { p.share = o.pace * 10; P.seen.typo.push(o.aufnr); } // minutes typed with one digit too many
      book(w.to, f => { const r = run(f, 'CO15', who(), { ...p, budat: f.date, times: list.map(w => w.time) }); if (r.ok) shop(f, 0, g => receipt(g, o, n, true, sum(list, w => w.lost))); }); };
    next(0, o.menge + o.extra, now(e));
  }
  // Operation by operation, n pieces. What runs over several days is confirmed at the end of each day, and what the last operation finishes goes to the store in parts.
  function step(e, o, i, n) {
    const w = work(o, i, n, now(e)), end = i === o.ops - 1, base = { aufnr: o.aufnr, vornr: w.op.VORNR, grund: rng.pick(WHY), share: w.pace }; let done = 0;
    if (w.to - w.from > 1.2 * DAY) for (let m = (Math.floor(w.from / DAY) + 1) * DAY; m < w.to - 240; m += DAY) { const k = Math.floor((n - w.lost) * (m - w.from) / (w.to - w.from)) - done; if (k < 1 || m - w.from < 300) continue; const [, at] = ground.date(m - DAY), first = !done; done += k;
      book(m, f => { const [d, until] = ground.date(m, true); if (!run(f, 'CO11N', who(), { ...base, lmnga: k, budat: f.date, times: [{ ...w.time, good: k, bad: 0, to: d, until, ...(!first && { from: d, at }) }] }).ok) return; if (end) shop(f, 0, g => receipt(g, o, k, false)); }); }
    const rest = n - w.lost - done, time = { ...w.time, good: rest, bad: w.lost, ...(done && { from: w.time.to, at: '060000' }) }, p = { ...base, final: true, times: [time] }; if (o.level === 0 && lucky('typo')) { /* seconds typed as minutes */ p.share = r3(w.pace * 60); P.seen.typo.push(o.aufnr); }
    book(w.to, f => { p.budat = f.date; p.times = [here(time, f.date)];
      const go = g => { o.lost = (o.lost || 0) + w.lost; if (end) shop(g, 0, x => receipt(x, o, rest, true, o.lost)); else shop(g, rng.chance(0.12) ? 1 : 0, x => step(x, o, i + 1, n - w.lost)); };
      if (rng.chance(0.01)) { const v = run(f, 'CO11N', who(), { ...p, times: [{ ...p.times[0], good: Math.max(1, Math.round(rest * 1.5)) }] }); if (v.ok) return shop(f, 0, g => { const m = v.result.made[0]; if (run(g, 'CO13', mostly(scheduler), { rueck: m.rueck, rmzhl: m.rmzhl, budat: g.date }).ok) run({ ...g, time: soon(g) }, 'CO11N', who(), { ...p, budat: g.date }); go(g); }); } // wrong quantity, cancelled and typed again
      // Some pieces are not right yet: they are reported as rework, done again on the next day and only then good
      if (rest >= 4 && p.share < 3 && side.chance(0.045)) { const k = side.int(1, Math.max(1, Math.ceil(rest * 0.12))), v = run(f, 'CO11N', who(), { ...p, final: false, rmnga: k, ...(!w.lost && { grund: side.pick(AGAIN) }), times: [{ ...p.times[0], good: rest - k }] }); if (!v.ok) return;
        return shop(f, 1, g => { const m = Math.round(k * w.op.VGW03 * side.int(60, 130)) / 100, from = Math.max(361, +g.time.slice(0, 2) * 60 + +g.time.slice(2, 4) - Math.ceil(m)), hm = pad(Math.floor(from / 60), 2) + pad(from % 60, 2) + '00'; run(g, 'CO11N', who(), { ...base, share: undefined, text: 'Rework', final: true, budat: g.date, mins: [0, Math.round(k * w.op.VGW02 * 5) / 10, m], times: [here({ from: g.date, at: hm, to: g.date, until: g.time, crew: 1, kostl: w.op.centre.kostl, good: k, bad: 0 }, g.date)] }).ok && go(g); }); }
      const user = who(), r = run(f, 'CO11N', user, p); if (!r.ok) return;
      if (!end && p.share < 3) { // the same sheet typed in twice; now and then somebody notices
        if (lucky('twice')) { const g = { ...f, time: soon(f) }, s = run(g, 'CO11N', crew.find(u => u !== user), copy(r.result.made[0])); if (s.ok) P.seen.twice.push([r.result.made[0], s.result.made[0]]); }
        else if (lucky('undone')) { const g = { ...f, time: soon(f) }, s = run(g, 'CO11N', crew.find(u => u !== user), copy(r.result.made[0])); if (s.ok) shop(g, 0, x => { const m = s.result.made[0]; if (run(x, 'CO13', scheduler[0], { rueck: m.rueck, rmzhl: m.rmzhl, budat: x.date }).ok) P.seen.cancelled.push([r.result.made[0], m]); }); }
      }
      go(f); });
  }
  const copy = m => { const x = db.select('AFRU', { RUECK: m.rueck, RMZHL: m.rmzhl }, { fields: ['AUFNR', 'VORNR', 'LMNGA', 'BUDAT', 'XMNGA', 'ISM01', 'ISM02', 'ISM03', 'PERNR', 'ANZMA', 'ISDD', 'ISDZ', 'IEDD', 'IEDZ'] })[0]; return { aufnr: x.AUFNR, vornr: x.VORNR, lmnga: x.LMNGA, xmnga: x.XMNGA, final: true, budat: x.BUDAT, mins: [x.ISM01, x.ISM02, x.ISM03], times: [{ from: x.ISDD, at: x.ISDZ, to: x.IEDD, until: x.IEDZ, pernr: x.PERNR, crew: x.ANZMA }] }; };
  const soon = e => { const m = Math.min(1435, +e.time.slice(0, 2) * 60 + +e.time.slice(2, 4) + rng.int(2, 25)); return pad(Math.floor(m / 60), 2) + pad(m % 60, 2) + pad(rng.int(0, 59), 2); };
  function receipt(e, o, n, final, lost = 0) {
    const r = run(e, 'MIGO_GO', store(), { aufnr: o.aufnr, menge: n, final, budat: e.date }); if (!r.ok) return; if (r.result.lot) shop(e, rng.pick([0, 1, 1]), f => inspect(f, o, r.result.lot, n));
    else if (rng.chance(0.006)) shop(e, 0, f => { const x = run(f, 'MIGO_GO', store(), { aufnr: o.aufnr, menge: n, cancel: true, smbln: r.result.mblnr, sjahr: r.result.mjahr, budat: f.date }); if (x.ok) shop(f, 0, g => run(g, 'MIGO_GO', store(), { aufnr: o.aufnr, menge: n, final, budat: g.date })); }); // booked by mistake, taken back and booked again
    if (!final) return; for (const l of db.select('QALS', { AUFNR: o.aufnr, ART: '03' }, { fields: ['PRUEFLOS'] })) shop(e, 0, f => { if (run(f, 'QE01', mostly(inspector), { prueflos: l.PRUEFLOS, fail: lost && rng.chance(0.5) ? 1 : 0, spread: () => rng.next() }).ok) accept.push(l.PRUEFLOS); });
    finished.add(o.aufnr); completed.push({ aufnr: o.aufnr, on: e.date, keep: o.short });
    if (o.level > 1 && db.count('RESB', { RSNUM: o.rsnum, SHKZG: 'S' })) shop(e, 0, f => run(f, 'MB26', store(), { aufnr: o.aufnr, byproducts: true, budat: f.date, share: Math.min(1.3, (n + lost) / o.menge * side.int(85, 112) / 100) })); // turnings are weighed and go to the yard
    if (lost >= 3 && rng.chance(0.4)) { const l = db.select('QALS', { AUFNR: o.aufnr }, { fields: ['PRUEFLOS'] })[0]; if (l) shop(e, 0, f => run(f, 'QF11', mostly(inspector), { prueflos: l.PRUEFLOS, code: rng.pick(['M01', 'M02', 'M03', 'M04', 'M05', 'M06']), menge: lost })); }
  }
  // ---- quality
  function inspect(e, o, lot, n) {
    const poor = rng.chance(0.05), user = mostly(inspector); if (!run(e, 'QE01', user, { prueflos: lot, fail: poor ? 1 : 0, spread: () => rng.next() }).ok) return; if (!poor) return void accept.push(lot);
    shop(e, 0, f => { const bad = Math.min(n, rng.int(1, Math.max(1, Math.ceil(n * 0.15)))), scrap = rng.chance(0.25) ? bad : 0, block = bad - scrap, code = bad === n ? 'R' : 'AK'; if (!run(f, 'QA14', user, { prueflos: lot, code, scrap, block }).ok) return;
      const m = run(f, 'QF11', user, { prueflos: lot, code: rng.pick(['M01', 'M02', 'M03', 'M04', 'M05', 'M06']), menge: bad }); if (m.ok) plan(f, rng.int(4, 40), g => rng.chance(0.85) && run(g, 'QM02', inspector[0], m.result)); if (block) shop(f, rng.int(2, 8), g => repair(g, o, block)); });
  }
  // Blocked pieces: scrapped, or repaired with a rework order that takes them out of stock and brings them back
  function repair(e, o, n) {
    const lgort = db.select('MARD', { MATNR: o.matnr, WERKS: PLANT, SPEME: { op: '>=', v: n } }, { fields: ['LGORT'] })[0]?.LGORT; if (!lgort) return; const move = (f, bwart, x) => run(f, 'MIGO', store(), { bwart, budat: f.date, bldat: f.date, items: [{ matnr: o.matnr, werks: PLANT, lgort, menge: n, ...x }] });
    if (rng.chance(0.3)) return void move(e, '555', { kostl: '0000101500', grund: '0001' }); if (!move(e, '343', { umlgo: lgort }).ok) return;
    const seal = o.s.items.find(i => i.x.type === 'ROH' && !i.bulk && i.x.matkl === '01005')?.x.matnr, r = run(e, 'CO01', planner[0], { matnr: o.matnr, auart: 'PP02', menge: n, gstrp: e.date, gltrp: addDays(e.date, 5), text: 'Rework ' + db.one('MAKT', { MATNR: o.matnr, SPRAS: 'E' }).MAKTX.slice(0, 32), items: [{ matnr: o.matnr, menge: n }, ...(seal ? [{ matnr: seal, menge: n }] : [])], ops: [{ arbpl: 'ASSY-01', text: 'Take apart and repair', setup: 10, mach: 0, labour: rng.int(30, 90) }, { arbpl: 'TEST-01', text: 'Test again', setup: 5, mach: 10, labour: 12 }] }); if (!r.ok) return; const a = r.result.aufnr;
    shop(e, 0, f => { if (missing(eye, r.result.rsnum).length || !run(f, 'CO02', scheduler[0], { aufnr: a, release: true, print: true }).ok || !run(f, 'MB26', store(), { aufnr: a, budat: f.date, force: true }).ok) return; shop(f, 1, g => { const k = { route: r.result.route, ops: 2, level: 0, pace: rng.int(85, 125) / 100 }, w = work(k, 0, n, now(g)), v = work(k, 1, n, w.to); book(v.to, g => { if (run(g, 'CO15', who(), { aufnr: a, final: true, share: k.pace, budat: g.date, times: [w, v].map(x => ({ ...x.time, good: n, bad: 0 })) }).ok) shop(g, 0, i => { if (run(i, 'MIGO_GO', store(), { aufnr: a, menge: n, budat: i.date, final: true }).ok) completed.push({ aufnr: a, on: i.date }); }); }); }); });
  }

  // ---- the week and the month
  const night = (d, t, code, p) => q.push(d, t + pad(rng.int(0, 59), 2), e => run(e, code, U.batch, p)), done = [];
  function complete(e) { // orders that are delivered are completed once a week; a few are overlooked
    const now = completed.filter(x => x.on <= addDays(e.date, -2) && !(x.keep && x.on > addDays(e.date, -25))); if (!now.length) return; for (const x of now) completed.splice(completed.indexOf(x), 1); const list = now.filter(x => { if (rng.chance(0.985)) return true; P.seen.neverClosed.push(x.aufnr); return false; });
    for (let i = 0; i < list.length; i += 80) if (run(e, 'COHV', mostly(planner), { orders: list.slice(i, i + 80).map(x => x.aufnr), action: 'teco' }).ok) done.push(...list.slice(i, i + 80).map(x => ({ aufnr: x.aufnr, on: e.date })));
  }
  const close = e => { const list = done.filter(x => x.on < addDays(e.date, -45) && !balance(db, 'OR' + x.aufnr)); if (!list.length) return; for (const x of list) done.splice(done.indexOf(x), 1); run(e, 'COHV', clerk[0], { orders: list.map(x => x.aufnr), action: 'close' }); };
  const plants = [PLANT, ...receivers(db)]; for (let d = c.start; d <= last; d = addDays(d, 1)) {
    const wd = weekday(d), dd = d.slice(6);
    if (!closed(d)) { q.push(d, '0605' + pad(rng.int(0, 59), 2), releases); q.push(d, `07${pad(rng.int(5, 50), 2)}00`, convert); if (!off(d)) q.push(d, `16${pad(rng.int(0, 59), 2)}30`, e => { const l = accept.splice(0); if (l.length) run(e, 'QA16', mostly(inspector), { lots: l }); }); }
    if (d === c.start) q.push(d, '223000', e => run(e, 'MDBT', U.batch, { date: addDays(d, 1) })); else if (wd === 0) night(d, '2230', 'MDBT', { date: addDays(d, 1), lists: d > addDays(last, -7) });
    if (wd === 1) plan(d, 0, buy.desk); if (wd === 6 || (dd === '01' && off(d))) q.push(d, '130000', e => off(d) ? 0 : complete(e));
    if (dd === '01' && d > c.start) { const budat = addDays(d, -1); ['CO43', 'KKAO', 'KKS1', 'CO88'].forEach((t, i) => night(d, `0${2 + (i >> 1)}${i % 2 ? 40 : 10}`, t, { budat })); night(d, '0225', 'CO8B', { budat }); if (d.slice(4, 6) !== '04') night(d, '0440', 'MP38', { date: d, since: c.start }); }
    if (dd === '02') plan(d, 0, e => run(e, 'MD61', planner[0], { werks: PLANT, date: e.date }));
    if (dd === '05') plan(d, 0, close);
    // The standard prices of the new year: estimated on 25 March, checked and marked, released in the first night. First the factory, then the plants it supplies.
    const year = `${d.slice(0, 4)}0401`; if (d.slice(4) === '0325') plants.forEach((werks, i) => night(d, `19${pad(i * 25, 2)}`, 'CK40N', { werks, date: year })); if (d.slice(4) === '0328') plan(d, 0, e => plants.forEach(werks => run(e, 'CK24', clerk[0], { werks, date: year, action: 'mark' }))); if (d.slice(4) === '0401') { plants.forEach((werks, i) => night(d, `00${25 + i * 10}`, 'CK24', { werks, date: d, action: 'release' })); night(d, '0440', 'MP38', { date: d, since: c.start }); }
  }
  // The orders that were in work on the evening before go on where they stood
  for (const x of P.begun || []) { const o = born(x, x.start); waiting.pop(); Object.assign(o, { kind: 'step', extra: 0, begun: x.start }); plan(c.start, rng.int(0, 1), e => shop(e, 0, f => step(f, o, x.done, o.menge))); }
  // Engineers correct a quantity or a time now and then
  for (let i = Math.round(days / 40); i > 0; i--) q.push(h.workday(addDays(c.start, rng.int(10, Math.max(11, days - 5)))) <= last ? h.workday(addDays(c.start, rng.int(10, Math.max(11, days - 40)))) : c.start, h.clock(), e => {
    const s = rng.pick(P.semi.filter(x => x.level < 3 && !x.wrong && !P.noTime.includes(x))), it = s.items.find(x => x.x.type === 'ROH' && !x.bulk && x.x.meins === 'KG'); if (it && rng.chance(0.6)) return void run(e, 'CS02', engineer[0], { matnr: s.x.matnr, idnrk: it.x.matnr, menge: r3(it.menge * rng.pick([0.95, 0.97, 1.03, 1.05])) });
    const o = db.select('PLPO', { PLNTY: 'N', PLNNR: s.plnnr, VORNR: '0010' }, { fields: ['VGW03'] })[0]; if (o?.VGW03) run(e, 'CA02', engineer[0], { plnnr: s.plnnr, vornr: '0010', labour: r3(o.VGW03 * rng.pick([0.92, 0.95, 1.05, 1.08])) }); });
  // KIND BOM_COMPONENT_OBSOLETE: in the last weeks some parts are blocked, on two days, while BOMs still use them
  for (const [lo, hi, few] of [[12, 25, 3], [30, 50, 3]]) { const blockDay = h.workday(addDays(last, -rng.int(lo, hi))); if (days > 60 && blockDay <= last) q.push(blockDay, '113000', e => {
    const used = new Set([...P.products, ...P.semi].flatMap(s => s.items.filter(i => i.x.type === 'ROH' && !i.bulk && (!i.x.from || i.x.from < c.start)).map(i => i.x.matnr))), at = new Map(db.query('SELECT "IDNRK" m,COUNT(DISTINCT "STLNR") n FROM "STPO" WHERE "STLTY"=? GROUP BY 1', 'M').map(x => [x.m, x.n])), pick = rng.shuffle([...used].filter(n => at.get(n) <= 3).sort()).slice(0, rng.int(few, few + 1)); /* parts of one to three BOMs, nobody blocks a common screw */ run(e, 'MM17', engineer[0], { matnrs: pick, mmsta: '01' });
  }); }
  // Created by mistake and never used: no costs, so nothing to worry about
  for (let i = 0; i < 4; i++) plan(addDays(c.start, rng.int(5, Math.max(6, Math.min(days, 300)))), 0, e => { const s = rng.pick(P.semi.filter(x => x.level < 3 && versions(db, x.x.matnr, PLANT).length)); run(e, 'CO01', planner.at(-1), { matnr: s.x.matnr, menge: rng.int(1, 5), gstrp: e.date, gltrp: addDays(e.date, 10) }); });
  // The scrap dealer empties the yard every few weeks
  for (let d = addDays(c.start, 38); d <= last; d = addDays(d, 42)) plan(d, side.int(0, 4), e => {
    const items = db.select('MARD', { MATNR: P.waste, WERKS: PLANT, LABST: { op: '>', v: 200 } }, { order: 'MATNR', fields: ['MATNR', 'LGORT', 'LABST'] }).map(x => ({ matnr: x.MATNR, werks: PLANT, lgort: x.LGORT, menge: Math.floor(x.LABST * side.int(80, 97) / 100), kostl: '0000101600', text: 'Collected by scrap dealer', WEMPF: 'DEALER' })); if (items.length) run(e, 'MIGO', store(), { bwart: '201', budat: e.date, bldat: e.date, items }); });
  // Screws and washers lie open at the line (bulk items of the BOMs). Once a month what was used is booked to the assembly shop: small quantities of small value.
  for (let d = addDays(c.start, 24); d <= last; d = addDays(d, 30)) plan(d, rng.int(0, 3), e => {
    const picker = h.m.demand?.person(rng, '0000101200'), items = db.select('MARD', { MATNR: P.bulk, WERKS: PLANT, LABST: { op: '>', v: 0 } }, { order: 'MATNR, LGORT', fields: ['MATNR', 'LGORT', 'LABST'] }).map(x => ({ matnr: x.MATNR, werks: PLANT, lgort: x.LGORT, menge: Math.floor(Math.min(x.LABST * rng.int(8, 20) / 100, 15000 / (mats.get(x.MATNR)?.price || 1))), kostl: '0000101200', WEMPF: picker })).filter(x => x.menge > 0);
    if (items.length) run(e, 'MIGO', store(), { bwart: '201', budat: e.date, bldat: e.date, items }); });
  q.push(last, '235959', () => { const f = fiscal(last), end = () => { closeNow(db); activityTotals(db, f.gjahr, f.monat); }; sys.inLuw ? end() : sys.batch(end); }); // the stock at the end of the last closed period

  // Without a sales area the finished goods leave by goods issues, each product as often as the first forecast says
  if (!sys.handlers.VA01) for (let d = c.start; d <= last; d = addDays(d, 1)) if (!off(d)) q.push(d, '173000', e => {
    const items = []; for (const p of P.products) { let n = 0, want = P.month.get(p.x.matnr) / 25; while (want > 0) { if (rng.next() < want) n++; want--; } const have = db.select('MARD', { MATNR: p.x.matnr, WERKS: PLANT, LGORT: '0002' }, { fields: ['LABST'] })[0]?.LABST || 0; n = Math.min(n, have); if (n > 0) items.push({ matnr: p.x.matnr, werks: PLANT, lgort: '0002', menge: n }); }
    if (items.length) run(e, 'MIGO', store(), { bwart: '601', budat: e.date, bldat: e.date, vgart: 'WL', blart: 'WL', items }); });
}
