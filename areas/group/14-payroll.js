// The people of the new plants, month by month: payroll of their own areas, leave, overtime, people who come and go, raises and bonus. Their offices send the papers to the same HR department.
import { addDays, daysBetween, pad, weekday } from '../../core/util.js';
import { ESI_LIMIT, PAYABLE, isScaled, levels, monthEnd, scalePay } from '../maintenance/settings.js';
import { merit } from '../maintenance/people.js';
import { areas, extras, salary } from './hr.js';
import { person } from './places.js';
const nextMonth = m => addDays(monthEnd(m + '01'), 1).slice(0, 6), bukrs = '1000', quoted = G => areas(G).map(x => `'${x}'`).join(',');

// November 2024 was paid before the start
function opening(sys, c) {
  if (!sys.group.employees) return; const month = addDays(c.start.slice(0, 6) + '01', -1).slice(0, 6), user = sys.users.by.payroll[0], go = (d, time, t, p) => { const x = sys.run(t, { user, date: month + d, time }, p); if (!x.ok) throw new Error(`${t} ${month}: ${x.message}`); };
  areas(sys.group).forEach((abkrs, i) => { const t = (h, m) => h + pad(m + i * 6, 2) + pad(8 + i * 13, 2); go('27', t('10', 51), 'PA03', { abkrs, do: 'release' }); go('27', t('11', 12), 'PC00_M40_CALC', { abkrs, month }); go('27', t('16', 5), 'PA03', { abkrs, do: 'exit' }); go('28', t('11', 38), 'PC00_M99_CIPE', { abkrs, month, budat: month + '28' }); go('28', t('15', 34), 'PC00_M99_CDTA', { abkrs, month, zaldt: month + '29' }); go('29', t('12', 19), 'F-07', { bukrs, hkont: PAYABLE.net, budat: month + '29', text: 'Net salaries', xblnr: abkrs + month, only: abkrs + month }); });
}

function history(h) {
  const { sys, c, q, last, U, m, run, off, plan, group: G } = h, { db } = sys, all = G.employees; if (!all) return; const r = h.rng.fork('payroll'), hr = m.hr, admin = U.by.hradmin, paid = U.by.payroll, clerk = () => r.pick(admin), inv = G.inventor, share = all.length / 1000, vacant = [];
  const present = () => all.filter(p => !p.left && p.hire <= sys.now), workdays = (a, b) => { const l = []; for (let d = a; d <= b; d = addDays(d, 1)) if (!off(d)) l.push(d); return l; }, workday = d => { while (off(d)) d = addDays(d, 1); return d; }, busy = (p, day) => [...(hr.away.get(p.pernr) || [])].some(x => x >= day), some = x => Math.floor(x) + (r.chance(x % 1) ? 1 : 0), minute = () => pad(r.int(0, 59), 2) + pad(r.int(0, 59), 2);
  const plain = () => { const l = present().filter(p => !p.user && daysBetween(p.hire, sys.now) > 120 && !busy(p, sys.now)); return l.length ? r.pick(l) : null; }, plantOf = new Map(G.plants.map(p => [p.werks, p])), names = r.fork('names');
  const fresh = p => { for (let i = 0; ; i++) { const x = person(names, p.regio), k = `${x.first} ${x.last}`; if (G.names.has(k) && i < 40) continue; G.names.add(k); return x; } };

  // ---------- Coming and going. A new colleague takes the position that somebody left
  function hire(e, v) {
    const p = plantOf.get(v.werks), d = p.depts[v.dept], scaled = isScaled(v.persk), level = scaled ? (levels(v.persk) > 1 && r.chance(0.25) ? 2 : 1) : undefined, grown = 1.075 ** (daysBetween(c.start, e.date) / 365), basic = scaled ? scalePay(v.persk, level, e.date) : Math.round(salary(r, v.persk) * 0.85 * grown / 10) * 10;
    const x = inv.person(p, { hire: e.date, dept: v.dept, title: v.title, persk: v.persk, btrtl: d.btrtl, kostl: d.kostl, orgeh: d.orgeh, stell: hr.job(v.title), basic, level, replaces: true, plans: v.plans, ...(({ first, last, woman }) => ({ first, last, woman }))(fresh(p)) }); x.recurring = extras(r, v.persk);
    if (!run(e, 'PA40', clerk(), { massn: '01', person: x }).ok) return; x.werks = v.werks; all.push(x); plan(e, r.int(0, 3), f => { for (const y of f.date.slice(4) >= '1212' ? [0, 1] : [0]) run(f, 'PT_QTA00', U.batch, { year: String(+f.date.slice(0, 4) + y), pernr: x.pernr }); });
  }
  function leave(e, p, date, entered = 0) { // date: the first day without employment
    p.left = date; plan(e, entered, f => { if (!run(f, 'PA40', clerk(), { massn: '10', pernr: p.pernr, date, reason: r.weighted([['01', 7], ['02', 2], ['03', 1]]) }).ok) return; vacant.push({ werks: p.werks, dept: p.dept, title: p.title, persk: p.persk, plans: p.plans });
      const m1 = nextMonth(f.date.slice(0, 6)); if (r.chance(0.8)) plan(f, r.int(2, 12), g => run(g, 'PA30', clerk(), { pernr: p.pernr, infty: '0015', lgart: '3010', begda: m1 + '05', amount: Math.round(p.basic / 26 * r.int(3, 24)), number: 0 })); });
  }

  // ---------- Payroll, on the same days as for the others, a little later in the day
  function payroll(month) {
    const [calc, book, bank, payday] = workdays(month + '15', monthEnd(month + '01')).slice(-4), who = r.chance(0.86) ? paid[0] : paid.at(-1), at = (d, n, t, u, p) => { if (d <= last) q.push(d, pad(Math.floor(n / 60), 2) + pad(n % 60, 2) + pad(r.int(0, 59), 2), e => run(e, t, u, typeof p === 'function' ? p(e) : p)); };
    areas(G).forEach((abkrs, i) => {
      const t0 = 735 + i * 24 + r.int(0, 9); at(calc, t0, 'PA03', who, { abkrs, do: 'release' }); at(calc, t0 + r.int(2, 12), 'PC00_M40_CALC', who, { abkrs, month }); at(calc, t0 + r.int(100, 230), 'PA03', who, { abkrs, do: 'exit' }); at(book, r.int(600, 980), 'PC00_M99_CIPE', who, e => ({ abkrs, month, budat: e.date })); at(bank, r.int(600, 960), 'PC00_M99_CDTA', who, { abkrs, month, zaldt: payday });
      at(payday, 742 + i * 3, 'F-07', paid[0], e => ({ bukrs, hkont: PAYABLE.net, budat: e.date, upto: monthEnd(month + '01'), text: 'Net salaries', xblnr: abkrs + month, only: abkrs + month }));
    });
  }

  const months = []; for (let x = c.start.slice(0, 6); x + '01' <= last; x = nextMonth(x)) months.push(x); const late = new Set(r.shuffle(months.slice(1, -4)).slice(0, Math.max(1, Math.round(r.int(3, 5) * Math.min(1, share)))));
  for (const x of months) {
    payroll(x); const any = (n, fn) => { for (let i = some(n); i > 0; i--) { const d = x + pad(r.int(2, 24), 2); if (d >= c.start && d <= last) plan(d, 0, fn); } };
    any(share * r.int(4, 7), e => { const p = plain(); if (p) leave(e, p, addDays(e.date, r.int(1, 25))); }); any(share * r.int(4, 7), e => { const v = vacant.length && vacant.splice(r.int(0, vacant.length - 1), 1)[0]; if (v) hire(e, v); }); if (late.has(x)) any(1, e => { const p = plain(); if (p) leave(e, p, addDays(e.date, 1), r.int(62, 105)); });
    any(share * r.int(2, 6), e => { const p = plain(); if (p) run(e, 'PA30', clerk(), { pernr: p.pernr, infty: '0006', begda: e.date, street: `${r.pick(['Flat', 'House No', 'Door No'])} ${r.int(1, 190)}, ${r.pick(['Lake', 'Station', 'Temple', 'Garden', 'Market', 'School'])} Road` }); }); any(share * r.int(1, 3), e => { const p = plain(); if (p) { p.bank = inv.account(); run(e, 'PA30', clerk(), { pernr: p.pernr, infty: '0009', begda: e.date, ...p.bank }); } });
    // Shift allowances, attendance prizes, incentives and fines of the month
    const wd = workday(x + '12'); if (wd <= last && wd >= c.start) q.push(wd, '1130' + pad(r.int(0, 59), 2), e => { let t = 41400; const l = present().filter(p => /^W/.test(p.persk)), give = (n, lgart, f) => { for (const p of r.shuffle(l).slice(0, some(n * share))) { t += r.int(4, 25); const [amount, number = 0] = f(p); run({ date: e.date, time: pad(Math.floor(t / 3600), 2) + pad(Math.floor(t / 60) % 60, 2) + pad(t % 60, 2) }, 'PA30', admin.at(-1), { pernr: p.pernr, infty: '0015', lgart, amount, number, begda: x + '20' }); } };
      give(35, '1200', () => { const n = r.int(4, 12); return [n * 90, n]; }); give(30, '1210', () => { const n = r.int(5, 12); return [n * 45, n]; }); give(50, '1220', () => [500]); give(20, '1240', () => [50 * r.int(6, 40)]); give(4, '4120', () => [r.int(80, 900)]); });
    // July: the wage agreement for the workers, a rise of their own for the staff. October: bonus
    if (x.endsWith('07')) q.push(x > c.start.slice(0, 6) ? addDays(x + '01', -16) : c.start, '091500', () => {
      const day = x + '01', mass = workday(addDays(day, -r.int(4, 9))), one = clerk(); let n = 0; for (const p of present().filter(y => y.hire < addDays(day, -150))) {
        const pay = more => e => { if (p.left) return; const basic = more.level ? scalePay(p.persk, more.level, day) : more.basic; if (run(e, 'PA30', more.level ? one : clerk(), { pernr: p.pernr, infty: '0008', begda: day, action: true, ...more }).ok) Object.assign(p, { basic, level: more.level }); };
        if (isScaled(p.persk)) { const s = 32400 + Math.floor(n++ * 17); if (mass <= last) q.push(mass, pad(Math.floor(s / 3600), 2) + pad(Math.floor(s / 60) % 60, 2) + pad(s % 60, 2), pay({ level: Math.min(levels(p.persk), (p.level || 1) + (r.chance(0.27) ? 1 : 0)) })); }
        else { const pct = merit(r); if (pct) plan(addDays(day, -14), r.chance(0.04) ? r.int(45, 90) : r.int(0, 22), pay({ basic: Math.round(p.basic * (1 + pct / 100) / 10) * 10 })); }
      } });
    if (x.endsWith('10')) q.push(x + '01', '091000', () => { for (const p of present().filter(y => /^[WS]/.test(y.persk) && y.hire < addDays(x + '01', -90))) plan(x + '03', r.int(0, 9), e => p.left || run(e, 'PA30', clerk(), { pernr: p.pernr, infty: '0015', lgart: '3000', begda: x + '15', amount: Math.min(21000, Math.round(p.basic)) })); });
    any(share * 1.2, e => { const l = present().filter(p => /^[WT]/.test(p.persk) && !busy(p, sys.now)); if (!l.length) return; const p = r.pick(l), from = addDays(e.date, 1), to = addDays(from, r.int(9, 80)), part = r.int(14, 30), awart = r.chance(0.7) ? '0210' : '0220'; hr.mark(p.pernr, from, to); for (let d = from; d <= to; d = addDays(d, part)) { const end = addDays(d, part - 1) < to ? addDays(d, part - 1) : to; plan(d, r.int(1, 5), f => run(f, 'PA61', clerk(), { list: [{ pernr: p.pernr, awart, begda: d, endda: end, days: workdays(d, end).length }] })); } }); // illness and accidents
    any(share * 0.4, e => { const l = present().filter(y => y.sex === 'F' && y.married && !y.mother && !y.user && e.date.slice(0, 4) - y.birth.slice(0, 4) < 38); if (!l.length) return; const p = r.pick(l), from = addDays(e.date, r.int(28, 50)), to = addDays(from, 181); if (busy(p, from)) return; p.mother = true; hr.mark(p.pernr, from, to); run(e, 'PA61', clerk(), { list: [{ pernr: p.pernr, awart: '0230', begda: from, endda: to, days: workdays(from, to).length }] }); });
  }

  // ---------- Leave. Nobody takes more than the quota, and somebody who is alone in a job goes only for a day or two
  const rest = new Map(), key = (p, k, day) => p.pernr + k + day.slice(0, 4), quota = (p, k, day) => { const id = key(p, k, day); if (!rest.has(id)) { const x = db.select('PA2006', { PERNR: p.pernr, SUBTY: k, BEGDA: day.slice(0, 4) + '0101' }, { fields: ['ANZHL', 'KVERB'], limit: 1 })[0]; if (!x) return 0; rest.set(id, x.ANZHL - x.KVERB); } return rest.get(id); };
  const lone = new Set(G.plants.flatMap(p => Object.values(p.users).filter(l => l.length === 1).flat()));
  const absent = (p, awart, k, from, n) => { if (lone.has(p.user)) n = Math.min(n, 2); let to = addDays(from, n - 1); while (to > from && off(to)) to = addDays(to, -1); const days = workdays(from, to); if (off(from) || !days.length || p.left || days.some(x => hr.isAway(p.pernr, x)) || (k && quota(p, k, from) < days.length)) return null; if (k) rest.set(key(p, k, from), quota(p, k, from) - days.length); hr.mark(p.pernr, from, to); return { pernr: p.pernr, awart, begda: from, endda: to, days: days.length }; };
  for (let d = c.start; d <= last; d = addDays(d, 1)) {
    if (off(d)) continue; const wd = weekday(d);
    q.push(d, '003500', e => {
      const l = present(), before = [], enter = (x, wait) => x && plan(e, wait, f => run(f, 'PA61', clerk(), { list: [x] })); if (!l.length) return;
      for (let i = some(share * r.int(5, 11) * (/0[45]|1[012]/.test(d.slice(4, 6)) ? 1.3 : 0.9)); i > 0; i--) { const x = absent(r.pick(l), '0100', '10', workday(addDays(d, r.weighted([[r.int(1, 5), 3], [r.int(6, 45), 7]]))), r.weighted([[1, 3], [2, 3], [3, 3], [6, 2], [r.int(8, 14), 1.4]])); if (x) before.push(x); }
      for (let i = some(share * r.int(3, wd === 1 ? 13 : 9)); i > 0; i--) { const x = absent(r.pick(l), '0110', '20', d, r.weighted([[1, 7], [2, 3]])); if (x) before.push(x); }
      if (before.length) q.push(d, '0' + r.int(8, 9) + minute(), f => run(f, 'PA61', clerk(), { list: before })); for (let i = some(share * r.int(2, wd === 1 ? 12 : 7)); i > 0; i--) { const n = r.weighted([[1, 5], [2, 4], [3, 2], [5, 1]]); enter(absent(r.pick(l), '0200', '30', d, n), n + r.int(0, 2)); }
      if (r.chance(0.5 * share)) { const n = r.weighted([[1, 5], [2, 3], [4, 1]]), t = l.filter(p => /^[WT]/.test(p.persk)); if (t.length) enter(absent(r.pick(t), '0300', '', d, n), n + r.int(0, 3)); } // stayed away without leave
    });
    // Overtime of the week, entered on Monday, one list for each plant. The head of the plant approves it
    if (wd === 1) for (const p of G.plants) if (r.chance(p.kind === 'factory' ? 0.9 : 0.4)) q.push(d, '16' + minute(), e => {
      const week = workdays(addDays(d, -7), addDays(d, -1)), l = present().filter(x => x.werks === p.werks && /^W/.test(x.persk)), seen = new Set(), list = []; if (!week.length || !l.length) return;
      for (let i = some(p.weight * r.int(2, 6)); i > 0; i--) { const x = r.pick(l), day = r.pick(week), k = x.pernr + day; if (seen.has(k) || x.hire > day || hr.isAway(x.pernr, day)) continue; seen.add(k); list.push({ pernr: x.pernr, day, hours: r.pick([1.5, 2, 2, 3, 4]) }); } if (list.length) run(e, 'CAT2', clerk(), { list, approver: p.users.planthead[0] });
    });
  }
}
function verify(sys, c, assert) {
  const { db } = sys, q = (s, ...a) => db.query(s, ...a); if (!sys.group.employees) return; const cost = q(`SELECT substr(k."XBLNR",3) m, SUM(b."DMBTR") v FROM "BKPF" k JOIN "BSEG" b ON b."MANDT"=k."MANDT" AND b."BUKRS"=k."BUKRS" AND b."BELNR"=k."BELNR" AND b."GJAHR"=k."GJAHR" WHERE k."BLART"='PY' AND substr(k."XBLNR",1,2) IN (${quoted(sys.group)}) AND b."SHKZG"='S' AND b."KOSTL"<>'' GROUP BY 1 ORDER BY 1`), heads = q(`SELECT COUNT(DISTINCT "PERNR") n FROM "PA0001" WHERE "ABKRS" IN (${quoted(sys.group)})`)[0].n;
  assert.ok(cost.length, 'the payroll of the new plants is posted'); for (const x of cost) if (!x.m.endsWith('10')) assert.ok(x.v / heads > 24000 && x.v / heads < 42000, /* the normal company: about 33500 a head */ `payroll of ${x.m} is ${x.v} for ${heads} people`);
  assert.deepEqual(q(`SELECT x."PERNR" FROM "CATSDB" x JOIN "PA0001" o ON o."MANDT"=x."MANDT" AND o."PERNR"=x."PERNR" AND o."ABKRS" IN (${quoted(sys.group)}) JOIN "PA2001" l ON l."MANDT"=x."MANDT" AND l."PERNR"=x."PERNR" AND l."BEGDA"<=x."WORKDATE" AND l."ENDDA">=x."WORKDATE" LIMIT 3`), [], 'no overtime on leave');
  assert.deepEqual(q(`SELECT s."PERNR" FROM "PA0588" s JOIN "PA0008" p ON p."MANDT"=s."MANDT" AND p."PERNR"=s."PERNR" AND p."BEGDA"<=s."ENDDA" AND p."ENDDA">=s."BEGDA" WHERE p."BET01"+p."BET02"+p."BET03"+p."BET04">${ESI_LIMIT} LIMIT 3`), [], 'the insured earn less than the limit');
  assert.deepEqual(q(`SELECT "PERNR" FROM "PA2006" WHERE "KVERB">"ANZHL" LIMIT 3`), [], 'no quota is overdrawn');
}
export default { opening, history, verify };
