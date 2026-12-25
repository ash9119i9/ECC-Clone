// Two years in human resources: people come, move and leave, take leave, work overtime and are paid every month.
import { addDays, weekday, pad, daysBetween } from '../../core/util.js';
import { PAYABLE, monthEnd, isScaled, levels, scalePay } from './settings.js';
import { PAY, merit, deptOf } from './people.js';

const nextMonth = m => addDays(monthEnd(m + '01'), 1).slice(0, 6), lastMonth = m => addDays(m + '01', -1).slice(0, 6);
const AREAS = [['RP', '1000'], ['RX', '2000']];

// November 2024 was paid before the start. Its tax and contributions are still due.
export function opening(sys, c) {
  const month = lastMonth(c.start.slice(0, 6)), user = sys.users.by.payroll[0], at = (d, time) => ({ user, date: month + d, time });
  for (const [i, [abkrs, bukrs]] of AREAS.entries()) { const t = (h, m) => `${h}${pad(m + i * 23, 2)}${pad(17 + i * 24, 2)}`; sys.run('PA03', at('27', t(10, 4)), { abkrs, do: 'release' }); sys.run('PC00_M40_CALC', at('27', t(10, 9)), { abkrs, month }); sys.run('PA03', at('27', t(15, 12)), { abkrs, do: 'exit' }); sys.run('PC00_M99_CIPE', at('28', t(11, 6)), { abkrs, month, budat: month + '28' }); sys.run('PC00_M99_CDTA', at('28', t(15, 3)), { abkrs, month, zaldt: month + '29' }); sys.run('F-07', at('29', t(12, 8)), { bukrs, hkont: PAYABLE.net, budat: month + '29', text: 'Net salaries', xblnr: abkrs + month }); }
}

export function peopleHistory(h) {
  const { sys, c, q, last, U, m, run, off, plan, clock } = h, r = h.rng.fork('people'), { db } = sys, { staff, depts, vacant, inv, job, away, isAway, mark, cards } = m.hr, admin = U.by.hradmin, paid = U.by.payroll, hr = () => r.pick(admin), present = () => staff.filter(p => !p.left && p.hire <= sys.now);
  const workdays = (from, to) => { const l = []; for (let d = from; d <= to; d = addDays(d, 1)) if (!off(d)) l.push(d); return l; }, workday = d => { while (off(d)) d = addDays(d, 1); return d; }, busy = (p, day) => [...(away.get(p.pernr) || [])].some(x => x >= day), minute = () => pad(r.int(0, 59), 2) + pad(r.int(0, 59), 2);

  const open = (bukrs, hkont) => db.count('BSIS', { BUKRS: bukrs, HKONT: hkont, AUGBL: '', AUGDT: '' }) > 0; // few people of company 2000 are in the state insurance

  // ---- hiring, moving, leaving
  function hire(e, seat) {
    const d = depts[seat.dept], scaled = isScaled(seat.persk), level = scaled ? (levels(seat.persk) > 1 && r.chance(0.25) ? 2 : 1) : undefined, [lo, hi] = PAY[seat.persk] || [], grown = 1.075 ** (daysBetween(c.start, e.date) / 365), basic = scaled ? scalePay(seat.persk, level, e.date) : Math.round((lo + (hi - lo) * r.next() * 0.7) * grown / 10) * 10;
    const p = inv.person({ hire: e.date, bukrs: d.bukrs, persa: d.persa, btrtl: d.btrtl, kostl: d.kostl, orgeh: d.orgeh, dept: seat.dept, title: seat.title, persk: seat.persk, persg: seat.persk === 'TR' ? '3' : '1', stell: job(seat.title), basic, level, replaces: true, ...(seat.plans ? { plans: seat.plans } : { seat: { orgeh: d.orgeh, stell: job(seat.title), title: seat.title } }), ...seat.who }); if (/^[WT]/.test(p.persk) && r.chance(0.6)) p.recurring = [['4000', 450]];
    const x = run(e, 'PA40', hr(), { massn: '01', person: p }); if (!x.ok) return; staff.push(p); plan(e, r.int(0, 3), f => { for (const y of f.date.slice(4) >= '1212' ? [0, 1] : [0]) run(f, 'PT_QTA00', U.batch, { year: String(+f.date.slice(0, 4) + y), pernr: p.pernr }); });
  }
  function leave(e, p, date, { entered = 0, keep, closed } = {}) { // date: first day without employment
    p.left = date; p.keepsUser = keep; const go = f => { const x = run(f, 'PA40', hr(), { massn: '10', pernr: p.pernr, date, reason: r.weighted([['01', 7], ['02', 2], ['03', 1]]) }); if (!x.ok) return; if (p.plans && !closed) { const seat = { plans: p.plans, dept: p.dept, title: p.title, persk: p.persk }; vacant.push(seat); }
      const m1 = nextMonth(f.date.slice(0, 6)); if (r.chance(0.8)) plan(f, r.int(2, 12), g => run(g, 'PA30', hr(), { pernr: p.pernr, infty: '0015', lgart: '3010', begda: m1 + '05', amount: Math.round(p.basic / 26 * r.int(3, 24)), number: 0 })); };
    plan(e, entered, go);
  }
  const plain = () => r.pick(present().filter(p => !p.user && !p.shared && daysBetween(p.hire, sys.now) > 120 && !busy(p, sys.now)));
  function transfer(e) { const p = plain(), fit = p && vacant.filter(v => v.persk === p.persk && v.dept !== p.dept && depts[v.dept].bukrs === p.bukrs); if (!fit?.length) return; const v = r.pick(fit), d = depts[v.dept], date = nextMonth(e.date.slice(0, 6)) + '01'; if (date > last) return;
    if (!run(e, 'PA40', hr(), { massn: '02', pernr: p.pernr, date, plans: v.plans, orgeh: d.orgeh, kostl: d.kostl, stell: job(v.title), btrtl: d.btrtl, persa: d.persa }).ok) return; vacant.splice(vacant.indexOf(v), 1); if (p.plans) vacant.push({ plans: p.plans, dept: p.dept, title: p.title, persk: p.persk }); Object.assign(p, { plans: v.plans, dept: v.dept, title: v.title, kostl: d.kostl, orgeh: d.orgeh, persa: d.persa, btrtl: d.btrtl }); }
  // A correction that was paid and never posted is an open debit on the salaries payable. The monthly payment takes only the salaries of its own month.
  // ---- one month of payroll. The run is on the third working day before the last one.
  function payroll(month) {
    const days = workdays(month + '15', monthEnd(month + '01')), [calc, book, bank, payday] = days.slice(-4), next = nextMonth(month), due = d => { let x = next + d; while (off(x) || weekday(x) === 6) x = addDays(x, -1); return x; }; const at = (d, t, fn) => { if (d <= last) q.push(d, t, fn); }, who = r.chance(0.86) ? paid[0] : paid.at(-1), t0 = r.int(560, 700), hhmm = n => pad(Math.floor(n / 60), 2) + pad(n % 60, 2) + pad(r.int(0, 59), 2);
    AREAS.forEach(([abkrs, bukrs], i) => {
      const t = t0 + i * r.int(25, 80); at(calc, hhmm(t), e => run(e, 'PA03', who, { abkrs, do: 'release' })); at(calc, hhmm(t + r.int(2, 14)), e => run(e, 'PC00_M40_CALC', who, { abkrs, month })); at(calc, hhmm(t + r.int(90, 260)), e => run(e, 'PA03', who, { abkrs, do: 'exit' }));
      at(book, hhmm(r.int(580, 960)), e => run(e, 'PC00_M99_CIPE', who, { abkrs, month, budat: e.date })); at(bank, hhmm(r.int(590, 940)), e => run(e, 'PC00_M99_CDTA', who, { abkrs, month, zaldt: payday }));
      const pay = (d, t, hkont, text) => at(d, t, e => open(bukrs, hkont) && run(e, 'F-07', paid[0], { bukrs, hkont, budat: e.date, upto: monthEnd(month + '01'), text, xblnr: abkrs + month, ...(hkont === PAYABLE.net && { only: abkrs + month }) }));
      pay(payday, `12${i}000`, PAYABLE.net, 'Net salaries'); pay(due('07'), `12${i}500`, PAYABLE.tds, 'TDS on salaries'); pay(due('15'), `13${i}000`, PAYABLE.pf, 'Provident fund'); pay(due('15'), `13${i}500`, PAYABLE.pt, 'Professional tax'); pay(due('15'), `14${i}000`, PAYABLE.esi, 'State insurance'); pay(due('10'), `14${i}500`, PAYABLE.other, 'Deductions for others');
    });
  }

  // ---- the calendar
  const months = []; for (let x = c.start.slice(0, 6); x + '01' <= last; x = nextMonth(x)) months.push(x);
  { const x = lastMonth(months[0]), due = d => { let y = months[0] + d; while (off(y) || weekday(y) === 6) y = addDays(y, -1); return y; }; for (const [abkrs, bukrs] of AREAS) for (const [d, hkont, text] of [['07', PAYABLE.tds, 'TDS on salaries'], ['15', PAYABLE.pf, 'Provident fund'], ['15', PAYABLE.pt, 'Professional tax'], ['15', PAYABLE.esi, 'State insurance'], ['10', PAYABLE.other, 'Deductions for others']]) if (due(d) <= last) q.push(due(d), '1240' + pad(+bukrs / 100, 2), e => open(bukrs, hkont) && run(e, 'F-07', paid[0], { bukrs, hkont, budat: e.date, upto: monthEnd(x + '01'), text, xblnr: abkrs + x })); }
  // Employees with a SAP user who join, change jobs or leave: the same plan that user administration follows. Their successor gets a position of their own.
  const seats = (sys.staff?.plan || []).filter(x => x.date <= last), planned = new Set(seats.flatMap(x => [x.leaver.id, x.joiner.id, x.mover?.id])), holder = id => staff.find(p => p.user === id && !p.left);
  for (const x of seats) {
    const early = x.joiner.created < c.start ? c.start : x.joiner.created, card = cards.get(x.joiner.id), like = holder((x.mover || x.leaver).id), gone = holder(x.leaver.id); if (!like || !gone) continue;
    q.push(early, '084500', e => hire(e, { dept: deptOf(card, x.joiner.werks), title: like.title, persk: like.persk, who: { first: card.f, last: card.l, sex: /[ai]$/.test(card.f) ? 'F' : 'M', user: x.joiner.id, userFrom: x.joiner.created } }));
    if (x.mover) q.push(x.date, '091500', e => { const p = holder(x.mover.id), d = depts[gone.dept]; if (!p) return; const own = d.bukrs === p.bukrs ? d : p; /* somebody lent to the other company stays on the payroll and cost centre of the own one */ const y = run(e, 'PA40', hr(), { massn: '02', pernr: p.pernr, date: e.date, seat: { orgeh: d.orgeh, stell: job(gone.title), title: gone.title }, orgeh: d.orgeh, kostl: own.kostl, stell: job(gone.title), btrtl: own.btrtl, persa: own.persa }); if (y.ok) Object.assign(p, { plans: y.result.plans, dept: gone.dept, title: gone.title, kostl: own.kostl, orgeh: d.orgeh, persa: own.persa, btrtl: own.btrtl }); });
    plan(addDays(x.last, -r.int(0, 6)) < c.start ? c.start : addDays(x.last, -r.int(0, 6)), 0, e => { const p = holder(x.leaver.id); if (p) leave(e, p, addDays(x.last, 1), { closed: true }); }, h.clock());
  }
  const lateLeavers = new Set(r.shuffle(months.slice(1, -4)).slice(0, r.int(8, 10))), keepers = r.shuffle(months.slice(1, -3)).slice(0, r.int(5, 6)), sharedLater = r.pick(months);
  for (const x of months) {
    payroll(x); const any = (n, fn) => { for (let i = n; i > 0; i--) { const d = x + pad(r.int(2, 24), 2); if (d <= last) plan(d, 0, fn); } };
    any(r.int(3, 6), e => { const p = plain(); if (p) leave(e, p, addDays(e.date, r.int(1, 25))); }); any(r.int(3, 7), e => { const s = vacant.splice(r.int(0, vacant.length - 1), 1)[0]; if (s) hire(e, s); }); any(r.int(1, 3), transfer);
    any(r.int(2, 6), e => { const p = plain(); if (p) run(e, 'PA30', hr(), { pernr: p.pernr, infty: '0006', begda: e.date, street: `Flat ${r.int(1, 90)}, ${r.pick(['Lake', 'Hill', 'Garden', 'River'])} View` }); }); any(r.int(1, 3), e => { const p = plain(); if (p) { p.bank = inv.account(); run(e, 'PA30', hr(), { pernr: p.pernr, infty: '0009', begda: e.date, ...p.bank }); } });
    if (lateLeavers.has(x)) any(1, e => { const p = plain(); if (p) leave(e, p, addDays(e.date, 1), { entered: r.int(62, 110) }); }); // the papers reach the office weeks later
    if (keepers.includes(x)) any(1, e => { const p = r.pick(present().filter(y => y.user && !y.userGone && !planned.has(y.user) && [...U.requesters, ...U.buyers].includes(y.user) && !U.ap.includes(y.user))); if (!p) return; const until = addDays(e.date, 5 + r.int(45, 90)); leave(e, p, addDays(e.date, 5), { keep: true }); m.hr.keepers.add(p.user); if (until <= last) q.push(until, '235000', () => m.hr.keepers.delete(p.user)); }); // somebody else goes on with the password for some weeks
    if (x === sharedLater) any(1, e => { const a = plain(), b = plain(); if (a && b && a !== b) { b.bank = a.bank; b.shared = a.shared = true; run(e, 'PA30', hr(), { pernr: b.pernr, infty: '0009', begda: e.date, ...a.bank }); } });
    if (x.endsWith('12')) q.push(x + '13', '020000', e => run(e, 'PT_QTA00', U.batch, { year: String(+x.slice(0, 4) + 1) })); if (x.endsWith('01') && x !== months[0]) q.push(x + '02', '020000', e => run(e, 'PT_QTA00', U.batch, { year: x.slice(0, 4) }));
    // July: the next step of the wage agreement for the workers, entered in one go, and a rise of their own for the staff. A few are approved late and paid back to July.
    if (x.endsWith('07')) q.push(addDays(x + '01', -16), '090000', () => {
      const day = x + '01', mass = workday(addDays(day, -r.int(4, 9))), one = hr(); let n = 0; for (const p of present().filter(y => y.hire < addDays(day, -150))) {
        const pay = more => e => { if (p.left) return; const basic = more.level ? scalePay(p.persk, more.level, day) : more.basic; if (run(e, 'PA30', more.level ? one : hr(), { pernr: p.pernr, infty: '0008', begda: day, action: true, ...more }).ok) Object.assign(p, { basic, level: more.level }); };
        if (isScaled(p.persk)) { const s = 36000 + Math.floor(n++ * 21); if (mass <= last) q.push(mass, pad(Math.floor(s / 3600), 2) + pad(Math.floor(s / 60) % 60, 2) + pad(s % 60, 2), pay({ level: Math.min(levels(p.persk), (p.level || 1) + (r.chance(0.27) ? 1 : 0)) })); }
        else { const pct = merit(r); if (pct) plan(addDays(day, -14), r.chance(0.05) ? r.int(45, 90) : r.int(0, 22), pay({ basic: Math.round(p.basic * (1 + pct / 100) / 10) * 10 })); }
      }
    });
    if (x.endsWith('10')) q.push(x + '01', '090000', () => { for (const p of present().filter(y => /^[WS]/.test(y.persk) && y.hire < addDays(x + '01', -90))) plan(x + '03', r.int(0, 9), e => p.left || run(e, 'PA30', hr(), { pernr: p.pernr, infty: '0015', lgart: '3000', begda: x + '15', amount: Math.min(21000, Math.round(p.basic)) })); });
    // Away for weeks or months: illness, accidents, maternity. The doctor's papers come in parts.
    const long = (awart, who, days, part) => e => { const p = who(); if (!p) return; const from = addDays(e.date, 1), to = addDays(from, days - 1); if (busy(p, from)) return; mark(p.pernr, from, to); for (let d = from; d <= to; d = addDays(d, part)) { const end = addDays(d, part - 1) < to ? addDays(d, part - 1) : to; plan(d, r.int(1, 5), f => run(f, 'PA61', hr(), { list: [{ pernr: p.pernr, awart, begda: d, endda: end, days: workdays(d, end).length }] })); } }, worker = () => r.pick(present().filter(p => /^[WT]/.test(p.persk) && !busy(p, sys.now)));
    any(r.weighted([[0, 4], [1, 5], [2, 1]]), long('0210', worker, r.int(18, 110), r.int(14, 30))); any(r.weighted([[0, 5], [1, 5]]), long('0220', worker, r.int(5, 45), 21));
    any(r.weighted([[0, 6], [1, 4]]), e => { const p = r.pick(present().filter(y => y.sex === 'F' && y.married && !y.mother && e.date.slice(0, 4) - y.birth.slice(0, 4) < 38 && !planned.has(y.user))); if (!p) return; const from = addDays(e.date, r.int(28, 50)), to = addDays(from, 181); if (busy(p, from)) return; p.mother = true; mark(p.pernr, from, to); run(e, 'PA61', hr(), { list: [{ pernr: p.pernr, awart: '0230', begda: from, endda: to, days: workdays(from, to).length }] }); });
  }
  // Leave. Earned leave is asked for and entered before it starts, sick leave is entered when the person is back. Nobody takes more than the quota.
  const rest = new Map(), left = (p, k, day) => { const y = day.slice(0, 4), key = p.pernr + k + y; if (!rest.has(key)) { const x = db.select('PA2006', { PERNR: p.pernr, SUBTY: k, BEGDA: y + '0101' }, { fields: ['ANZHL', 'KVERB'], limit: 1 })[0]; if (!x) return 0; rest.set(key, x.ANZHL - x.KVERB); } return rest.get(key); }, take = (p, k, day, n) => rest.set(p.pernr + k + day.slice(0, 4), left(p, k, day) - n);
  // One absence, when the person is there on all these days and has enough quota. Returns the entry.
  const absent = (p, awart, k, from, n) => { let to = addDays(from, n - 1); while (to > from && off(to)) to = addDays(to, -1); const days = workdays(from, to); if (off(from) || !days.length || p.left || days.some(x => isAway(p.pernr, x)) || (k && left(p, k, from) < days.length)) return null; if (k) take(p, k, from, days.length); mark(p.pernr, from, to); return { pernr: p.pernr, awart, begda: from, endda: to, days: days.length }; };
  // Overtime of the week is entered on Monday. A few people have overtime on days on which they were on leave.
  const ghosts = new Map(); for (let i = r.int(9, 11); i > 0; i--) { const p = r.pick(staff.filter(x => /^W/.test(x.persk) && !x.left)); ghosts.set(p, r.pick([0.6, 0.3, 0.12])); }
  for (let d = c.start; d <= last; d = addDays(d, 1)) {
    if (off(d)) continue; const wd = weekday(d);
    q.push(d, '003000', e => { // decided before the day starts, so nobody gives them work; entered in the morning
      const all = present(), before = [], enter = (x, wait) => x && plan(e, wait, f => run(f, 'PA61', hr(), { list: [x] }));
      for (let i = Math.round(r.int(5, 11) * (/0[45]|1[012]/.test(d.slice(4, 6)) ? 1.3 : 0.9)); i > 0; i--) { const p = r.pick(all), x = absent(p, '0100', '10', workday(addDays(d, r.weighted([[r.int(1, 5), 3], [r.int(6, 45), 7]]))), r.weighted([[1, 3], [2, 3], [3, 3], [6, 2], [r.int(8, 14), 1.4]])); if (x) before.push(x); }
      for (let i = r.int(wd === 1 ? 6 : 3, wd === 1 ? 13 : 9); i > 0; i--) { const x = absent(r.pick(all), '0110', '20', d, r.weighted([[1, 7], [2, 3]])); if (x) before.push(x); }
      if (before.length) q.push(d, '0' + r.int(8, 9) + minute(), f => { const list = sys.other?.leave?.(f, before) ?? before; if (list.length) run(f, 'PA61', hr(), { list }); }); // people with a user ask for it in the portal (areas/approvals)
      for (let i = r.int(wd === 1 ? 5 : 2, wd === 1 ? 12 : 7); i > 0; i--) { const p = r.pick(all), n = r.weighted([[1, 5], [2, 4], [3, 2], [5, 1]]), x = absent(p, '0200', '30', d, n); enter(x, n + r.int(0, 2)); }
      if (r.chance(0.55)) { const n = r.weighted([[1, 5], [2, 3], [4, 1]]); enter(absent(r.pick(all.filter(p => /^[WT]/.test(p.persk))), '0300', '', d, n), n + r.int(0, 3)); } // stayed away without leave
    });
    if (wd === 1) q.push(d, '16' + pad(r.int(0, 59), 2) + '00', e => {
      const week = workdays(addDays(d, -7), addDays(d, -1)), list = [], seen = new Set(), add = (p, day) => { const k = p.pernr + day; if (seen.has(k) || p.hire > day || (p.left && day >= p.left)) return; seen.add(k); list.push({ pernr: p.pernr, day, hours: r.pick([1.5, 2, 2, 3, 4]) }); }, workers = present().filter(p => /^W/.test(p.persk)); if (!week.length) return;
      for (let i = r.int(25, 50); i > 0; i--) { const p = r.pick(workers), day = r.pick(week); if (!isAway(p.pernr, day)) add(p, day); }
      for (const [p, share] of ghosts) for (const day of week) if (!p.left && isAway(p.pernr, day) && r.chance(share)) add(p, day);
      if (list.length) run(e, 'CAT2', hr(), { list, approver: U.by.pmsuper[0] });
    });
  }
}
