// People who join, change jobs and leave during the two years. sys.staff knows who sits on which chair on a given day.
import { Rng, addDays, pad, weekday } from '../core/util.js';

const CLOSED = new Set(['0126', '0501', '0815', '1002', '1225', '1020', '1021', '1108', '1109', '0314', '0303']), open = d => { while (weekday(d) === 0 || CLOSED.has(d.slice(4))) d = addDays(d, 1); return d; }, before = d => { do d = addDays(d, -1); while (weekday(d) === 0 || CLOSED.has(d.slice(4))); return d; };
// Jobs where one person is named by a function of its own, or where a hidden problem belongs to one person.
const FIXED = new Set(['basis', 'master', 'findir', 'planthead', 'controller', 'accountant', 'auditor', 'salesmgr', 'depthead', 'counter', 'stock', 'hradmin']);
// Changes of job inside the company: from, to
const CAREER = [['requester', 'planner'], ['operator', 'scheduler'], ['pmtech', 'pmsuper'], ['pmsuper', 'pmplanner'], ['shipping', 'billing'], ['billing', 'ar'], ['ap', 'ar'], ['buyer', 'sourcing'], ['warehouse', 'stores'], ['pmtech', 'pmplanner'], ['operator', 'engineer'], ['ap', 'assetacc'], ['costing', 'costacc']];

/* The plan for one company: [{ date, last, leaver, joiner, mover? }]. The leaver works until `last`, from `date` somebody else has the chair:
   the joiner, or a mover from another job, whose own chair the joiner takes. people: the roster. newPerson makes a user like the one who is replaced. */
export function staffing(c, people, newPerson) {
  const r = new Rng(c.seed).fork('staffing'), days = [], out = [], moved = new Set(), free = j => { const all = people.filter(p => !p.lastLogon && p.job === j), left = all.filter(p => !moved.has(p.id)); return FIXED.has(j) || left.length <= all.length / 2 && left.length < all.length ? [] : left; };
  for (let d = addDays(c.start, 45); d < addDays(c.end, -40); d = addDays(d, 1)) if (d.endsWith('01') || d.endsWith('16')) days.push(d);
  const jobs = [...new Set(people.map(p => p.job))].filter(j => !FIXED.has(j)), n = r.int(15, 21), dates = r.shuffle(days).concat(r.shuffle(days)).slice(0, n).sort();
  for (const [i, d] of dates.entries()) {
    const date = open(d), last = before(date), career = i % 3 === 1 && r.shuffle(CAREER).find(([a, b]) => free(a).length && free(b).length), job = career ? career[1] : r.pick(r.shuffle(jobs).filter(j => free(j).length)); if (!job) continue;
    const leaver = r.pick(free(job)); moved.add(leaver.id); const mover = career && r.pick(free(career[0])); if (mover) moved.add(mover.id);
    const seat = mover || leaver, joiner = newPerson(seat, addDays(date, -r.pick([0, 0, 1, 2, 3, 5])));
    moved.add(joiner.id); out.push({ date, last, leaver, joiner, mover, how: r.weighted([['closed', 45], ['locked', 30], ['open', 25]]), late: r.int(1, 38), keeps: !!mover && r.chance(0.4) });
  }
  return out;
}

/* Puts the plan to work. Lists in sys.users always hold the people of today; an id somebody remembered is turned into today's person when a transaction starts.
   only: for a mover, the transactions of the old job alone. Those go to the joiner, the others stay with the mover. */
export function keepSeats(sys, plan, only, lists) {
  const swaps = plan.map(p => ({ date: p.date, pairs: p.mover ? [[p.mover.id, p.joiner.id], [p.leaver.id, p.mover.id]] : [[p.leaver.id, p.joiner.id]] })), next = new Map(), prev = new Map();
  for (const p of plan) { next.set(p.leaver.id, { date: p.date, to: (p.mover || p.joiner).id }); if (p.mover) next.set(p.mover.id, { date: p.date, to: p.joiner.id, only: only(p) }); prev.set(p.joiner.id, { date: p.date, to: (p.mover || p.leaver).id }); }
  const swap = (x, pairs) => { for (const k of Object.keys(x)) if (typeof x[k] === 'string') { for (const [a, b] of pairs) if (x[k] === a) { x[k] = b; break; } } else if (x[k] && typeof x[k] === 'object') swap(x[k], pairs); };
  let done = 0, first = null, today;
  const S = sys.staff = {
    plan, tasks: [],
    who(user, tcode, date) { for (let i = 0, n; i < 4; i++) { n = next.get(user); if (n && date >= n.date && (!n.only || n.only.has(tcode))) { user = n.to; continue; } n = prev.get(user); if (n && date < n.date) { user = n.to; continue; } break; } return user; },
    // The lists as they were on a day, for work that is recorded afterwards
    on(date) { const u = structuredClone(first ?? { users: sys.users, show: lists() }); for (const s of first ? swaps : []) if (s.date <= date) { swap(u.users, s.pairs); swap(u.show, s.pairs); } return u; },
    go(date) { for (const t of S.tasks.filter(t => !t.done && t.date <= date).sort((a, b) => a.date + a.time < b.date + b.time ? -1 : 1)) { t.done = true; t.run(); } while (done < swaps.length && swaps[done].date <= date) { first ??= structuredClone({ users: sys.users, show: lists() }); swap(sys.users, swaps[done].pairs); swap(lists(), swaps[done].pairs); done++; } },
  };
  Object.defineProperty(sys, 'now', { configurable: true, enumerable: true, get: () => today, set(d) { if (d && d !== today) S.go(d); today = d; } });
  const run = sys.run; S.batch = []; S.seen = new Map();
  sys.run = function (tcode, who, params) { const user = S.who(who.user, tcode, who.date), x = run.call(sys, tcode, user === who.user ? who : { ...who, user }, params); S.seen.set(user, who.date); if (x.ok && (user === sys.users.batch || tcode === 'F150')) S.batch.push([tcode, who.date, who.time ?? '100000', params?.bukrs ?? '', user, params?.bsark ?? '']); return x; };
  return S;
}

/* User administration of the two years, done on its day: users made, locked and unlocked, roles given and taken, with the change documents SAP writes
   (USH02 and USH04 for the user, CDHDR class PFCG for the roles). admin(date): who did it. */
export function administration(sys, c, ctx, admin) {
  const { db, staff } = sys, r = sys.rng.fork('administration'), ids = new Set(), time = () => `${pad(r.weighted([[9, 2], [10, 5], [11, 6], [12, 3], [14, 3], [15, 4], [16, 5], [17, 3]]), 2)}${pad(r.int(0, 59), 2)}${pad(r.int(0, 59), 2)}`;
  staff.ctx = ctx;
  const task = (date, run) => { const t = time(); staff.tasks.push({ date, time: t, run: () => run(t) }); };
  const log = (BNAME, MODDA, MODTI, x = {}) => { const u = db.one('USR02', { BNAME }), key = BNAME + MODDA + MODTI; if (!u || ids.has(key)) return; ids.add(key); db.insert('USH02', { BNAME, MODDA, MODTI, MODBE: admin(MODDA), TCODE: 'SU01', GLTGV: u.GLTGV, GLTGB: '99991231', USTYP: u.USTYP, CLASS: u.CLASS, CODVN: u.CODVN, ...x }); };
  const roles = (user, date, time, list, ind) => { if (!list.length) return; const x = ctx('PFCG', admin(date), date, time); for (const a of list) x.changeDoc('PFCG', a.AGR_NAME, [{ tab: 'AGR_USERS', key: '800' + a.AGR_NAME.padEnd(30) + user.padEnd(12) + a.FROM_DAT + (ind === 'I' ? '99991231' : a.TO_DAT), ind }]); x.flushChanges(); db.insert('USH04', { BNAME: user, MODDA: date, MODTI: time, MODBE: admin(date), NRPRO: list.length }); };
  // Users of earlier years: the day they were made and the day they were locked
  for (const u of db.select('USR02', { ERDAT: { op: '<', v: c.start } }, { order: 'BNAME' })) { const d = u.ERDAT; log(u.BNAME, d, time(), { UFLAG: 0 }); if (u.UFLAG && u.TRDAT < c.start) log(u.BNAME, addDays(u.TRDAT, r.int(2, 60)), time(), { UFLAG: u.UFLAG }); }
  for (const p of staff.plan) {
    const j = p.joiner, seat = p.mover || p.leaver;
    task(j.created, t => { // The roles somebody in the same chair collected over the years come too.
      for (const a of db.select('AGR_USERS', { UNAME: seat.id, TO_DAT: '99991231' }, { order: 'AGR_NAME' })) if (/_OWN_REPORTS$|^Z_C_/.test(a.AGR_NAME) && !db.count('AGR_USERS', { AGR_NAME: a.AGR_NAME, UNAME: j.id })) { db.insert('AGR_USERS', { AGR_NAME: a.AGR_NAME, UNAME: j.id, FROM_DAT: j.created, TO_DAT: '99991231', CHANGE_DAT: j.created, CHANGE_TIM: t }); const PROFILE = db.query("SELECT substr(MIN(AUTH),1,10) p FROM AGR_1251 WHERE AGR_NAME=? AND AUTH<>''", a.AGR_NAME)[0]?.p; if (PROFILE && !db.count('UST04', { BNAME: j.id, PROFILE })) db.insert('UST04', { BNAME: j.id, PROFILE }); }
      sys.agrCache.delete(j.id); log(j.id, j.created, t); roles(j.id, j.created, t, db.select('AGR_USERS', { UNAME: j.id }, { order: 'AGR_NAME' }), 'I'); });
    if (p.how !== 'open') task(addDays(p.last, p.how === 'closed' ? 0 : p.late), t => { const d = addDays(p.last, p.how === 'closed' ? 0 : p.late); log(p.leaver.id, d, t, p.how === 'closed' ? { GLTGB: p.last } : { UFLAG: 64 }); roles(p.leaver.id, d, t, db.select('AGR_USERS', { UNAME: p.leaver.id, TO_DAT: p.last }, { order: 'AGR_NAME' }), 'D'); });
    if (p.mover) { const now = () => db.select('AGR_USERS', { UNAME: p.mover.id }, { order: 'AGR_NAME' }); task(p.date, t => { log(p.mover.id, p.date, t); roles(p.mover.id, p.date, t, now().filter(a => a.FROM_DAT === p.date), 'I'); }); if (!p.keeps) { const d = addDays(p.date, p.late); task(d, t => roles(p.mover.id, d, t, now().filter(a => a.TO_DAT === d), 'D')); } }
  }
  // Forgotten passwords: locked after wrong attempts, unlocked by the administrator the same day
  for (let d = c.start; d <= c.end; d = addDays(d, 1)) if (weekday(d) && !CLOSED.has(d.slice(4)) && r.chance(0.16)) task(d, t => { const u = r.pick(db.select('USR02', { USTYP: 'A', UFLAG: 0, GLTGV: { op: '<', v: d }, GLTGB: '99991231', TRDAT: { op: '>', v: d } }, { order: 'BNAME', fields: ['BNAME'] })); if (u) log(u.BNAME, d, t, { UFLAG: 0, PWDINITIAL: 1 }); });
}
