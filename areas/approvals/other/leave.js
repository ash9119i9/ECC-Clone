/* Leave requests of employees with a SAP user (ESS). Tables PTREQ_*: a request keeps one row in PTREQ_HEADER for each status it had, the highest VERSION_NO is the current one. PTREQ_ACTOR names the people, PTREQ_ATTABSDATA the leave, PTREQ_NOTICE the words.
   SENT starts WS12300111. The chief (rule AC00000168) decides in task TS12300097, long leave needs the chief's chief as well (TVARVC ZHR_LEAVE_LEVEL2_DAYS). RPTARQPOST writes approved requests to infotype 2001 every evening and ends the workflow.
   ESS runs in the browser, not in a transaction: call() does what sys.run() does, for a function module or a report. PTARQ is the transaction for tests and administration. */
import { addDays, pad, weekday } from '../../../core/util.js';
import { Ctx } from '../../../core/system.js';
import { guid } from '../../legacy/workflow.js';
import { PA61 } from '../../maintenance/people.js';
import { MOLGA } from '../../maintenance/settings.js';
import * as W from '../engine.js';

export const WF = 'WS12300111', TASK = 'TS12300097'; const TYPE = 'PTREQ', CLASS = 'CL_PT_REQ_WF_ATTRIBS', WEBMO = 'IN_STAFF', ZONE = 'INDIA';
export function call(sys, kind, name, { user, date, time }, fn) {
  const ctx = new Ctx(sys, '', user, date, time), own = !sys.inLuw; if (name) sys.use(kind, name, user, date); if (own) { sys.db.sql.exec('BEGIN'); sys.inLuw = true; } else sys.db.sql.exec('SAVEPOINT l');
  try { const result = fn(ctx); ctx.flushChanges(); sys.db.sql.exec(own ? 'COMMIT' : 'RELEASE l'); return { ok: true, result }; } catch (e) { sys.db.rollback(own ? 'ROLLBACK' : 'ROLLBACK TO l; RELEASE l'); if (!e.sap) throw e; sys.failed.push({ tcode: name, user, date, message: e.message }); return { ok: false, message: e.message }; } finally { if (own) sys.inLuw = false; }
}
const ids = sys => (sys.leaveIds ??= sys.rng.fork('approvals/leave-ids')), stamp = ctx => +(ctx.date + ctx.time);
function actor(ctx, pernr) { const { db, sys } = ctx, k = { ACTOR_TYPE: 'P', PLVAR: '01', OTYPE: 'P', OBJID: pernr }, old = db.select('PTREQ_ACTOR', k, { limit: 1 })[0]; if (old) return old.ACTOR_ID; const ACTOR_ID = guid(ids(sys)); db.insert('PTREQ_ACTOR', { ACTOR_ID, ...k }); return ACTOR_ID; }
export const current = (db, id) => db.select('PTREQ_HEADER', { REQUEST_ID: id }, { order: 'VERSION_NO DESC', limit: 1 })[0];
export const dataOf = (db, h) => { const i = db.select('PTREQ_ITEMS', { ITEM_LIST_ID: h.ITEM_LIST_ID }, { limit: 1 })[0]; return db.one('PTREQ_ATTABSDATA', { ITEM_ID: i.ITEM_INS }); };
const isFree = (db, pernr, from, to) => !W.rows(db, 'SELECT 1 FROM PA2001 WHERE MANDT=? AND PERNR=? AND BEGDA<=? AND ENDDA>=? LIMIT 1', db.mandt, pernr, to, from).length;
export const secondLevel = db => +(db.select('TVARVC', { NAME: 'ZHR_LEAVE_LEVEL2_DAYS' }, { limit: 1 })[0]?.LOW || 999);

function move(ctx, h, STATUS, more = {}, note) { const { db } = ctx, VERSION_NO = +h.VERSION_NO + 1; db.insert('PTREQ_HEADER', { ...h, VERSION_NO, STATUS, NEXT_PROCESSOR_I: '', MOD_USER: ctx.user, MOD_TIMESTAMP: stamp(ctx), ...more }); if (note) notice(ctx, h.REQUEST_ID, VERSION_NO, note); return VERSION_NO; }
const notice = (ctx, REQUEST_ID, VERSION_NO, NOTICE_TEXT) => ctx.db.insert('PTREQ_NOTICE', { REQUEST_ID, VERSION_NO, MOD_USER: ctx.user, MOD_TIMESTAMP: stamp(ctx), MOD_TIMEZONE: ZONE, NOTICE_TEXT });
// The engine writes an object of the business object repository. A request is a class: SWW_WI2OBJ says so (category CL).
const asClass = (ctx, wi) => ctx.db.update('SWW_WI2OBJ', { WI_ID: wi }, { CATID: 'CL', TYPEID: CLASS });
const day = d => `${d.slice(6)}.${d.slice(4, 6)}.${d.slice(0, 4)}`;

/* { awart, begda, endda, days, note? } of the user himself, or { pernr } entered by the administrator -> { id, status, workitem } */
export function request(ctx, p) {
  const { db, sys } = ctx, pernr = p.pernr || W.pernrOf(db, ctx.user, ctx.date) || ctx.error('HRTIM_ABS_REQ', '075', `No personnel number defined for system user name ${ctx.user}`); if (!db.count('PA0001', { PERNR: pernr })) ctx.error('HRTIM_ABS_REQ', '011', `Personnel number ${pernr} does not exist`);
  const w = db.one('T554S_WEB', { WEBMO, MOABW: MOLGA, SUBTY: p.awart, ENDDA: '99991231' }) || ctx.error('HRTIM_ABS_REQ', '023', 'The request cannot currently be processed'); if (!isFree(db, pernr, p.begda, p.endda)) ctx.error('HRTIM_ABS_REQ', '124', `Conflict with another absence from ${day(p.begda)} to ${day(p.endda)}`);
  const user = W.userOf(db, pernr, ctx.date) ?? ctx.user, boss = w.APPROVAL_PROCESS ? W.superior(db, user, ctx.date)?.user || ctx.error('HRTIM_ABS_REQ', '039', `Unable to determine supervisor for user ${user} on date ${day(ctx.date)}`) : null, r = ids(sys), id = guid(r), list = guid(r), item = guid(r), me = actor(ctx, pernr), next = boss ? actor(ctx, W.pernrOf(db, boss, ctx.date)) : '';
  db.insert('PTREQ_ATTABSDATA', { ITEM_ID: item, OPERATION: 'INS', INFOTYPE: '2001', ATTABS_HOURS: p.days * 8, PERNR: pernr, SUBTY: p.awart, ENDDA: p.endda, BEGDA: p.begda, ABWTG: p.days, KALTG: Math.round((Date.UTC(+p.endda.slice(0, 4), p.endda.slice(4, 6) - 1, +p.endda.slice(6)) - Date.UTC(+p.begda.slice(0, 4), p.begda.slice(4, 6) - 1, +p.begda.slice(6))) / 864e5) + 1, ALLDF: 'X', ABRTG: p.days, ABRST: p.days * 8 });
  db.insert('PTREQ_ITEMS', { ITEM_LIST_ID: list, ITEM_LIST_NO: 1, ITEM_INS: item, REQUEST_ITEMTYPE: 'ABS' });
  const h = { REQUEST_ID: id, VERSION_NO: 1, REQUEST_TYPE: 'ABSREQ', STATUS: 'SENT', INITIATOR_INS: p.pernr ? '' : me, OWNER_INS: me, NEXT_PROCESSOR_I: next, RESPONSIBLE_INS: next, ITEM_LIST_ID: list, MOD_USER: ctx.user, MOD_TIMESTAMP: stamp(ctx), MOD_TIMEZONE: ZONE }; db.insert('PTREQ_HEADER', h); if (p.note) notice(ctx, id, 1, p.note);
  if (!boss) { move(ctx, h, 'APPROVED'); return { id, status: 'APPROVED' }; } // no approval needed for this type
  const words = `Leave request of employee ${pernr}, ${day(p.begda)} to ${day(p.endda)}`;
  const flow = W.start(ctx, { wf: WF, objtype: TYPE, key: id, element: 'REQ_ATTRIBS', text: words, initiator: user, event: false }); asClass(ctx, flow); const wi = W.ask(ctx, flow, { task: TASK, text: words, rule: { id: 'AC00000168', container: { user } }, container: { LEVEL: '1' } }); asClass(ctx, wi); db.update('PTREQ_HEADER', { REQUEST_ID: id, VERSION_NO: 1 }, { WORKITEM_ID: wi }); return { id, status: 'SENT', workitem: wi };
}
export function withdraw(ctx, { id, note }) {
  const { db } = ctx, h = current(db, id) || ctx.error('HRTIM_ABS_REQ', '013', 'Request does not exist'); if (!['SENT', 'APPROVED'].includes(h.STATUS)) ctx.error('HRTIM_ABS_REQ', '042', 'The request cannot currently be retracted'); move(ctx, h, 'WITHDRAWN', {}, note); const f = flowOfRequest(db, id); if (f) W.cancel(ctx, f, '', ctx.user);
}
export const flowOfRequest = (db, id) => W.rows(db, "SELECT i.WI_ID w FROM SWW_CONTOB o JOIN SWWWIHEAD i ON i.CLIENT=o.CLIENT AND i.WI_ID=o.WI_ID WHERE o.CLIENT=? AND o.OBJKEY=? AND i.WI_TYPE='F' ORDER BY 1 DESC LIMIT 1", db.mandt, id)[0]?.w;
W.define(WF, { next(ctx, { flow, item, how, user, text }) {
  const { db } = ctx, { key } = W.objectOf(db, flow), h = current(db, key); if (h.STATUS !== 'SENT') return; if (how === 'reject') { move(ctx, h, 'REJECTED', {}, text); W.finish(ctx, flow); return; }
  const d = dataOf(db, h), second = W.valueOf(db, item, 'LEVEL') === '1' && d.ABWTG >= secondLevel(db) ? W.superior(db, W.who(db, item, ctx.date).agents[0] ?? user, ctx.date)?.user : null;
  if (second && second !== user) { const wi = W.ask(ctx, flow, { task: TASK, text: `${W.headOf(db, flow).WI_TEXT}, second approval`, agents: [second], container: { LEVEL: '2' } }); asClass(ctx, wi); db.update('PTREQ_HEADER', { REQUEST_ID: key, VERSION_NO: h.VERSION_NO }, { NEXT_PROCESSOR_I: actor(ctx, W.pernrOf(db, second, ctx.date)), WORKITEM_ID: wi }); return; }
  move(ctx, h, 'APPROVED');
} });
// RPTARQPOST: approved requests become infotype 2001. A request that can't be posted gets the status ERROR.
export function RPTARQPOST(ctx) {
  const { db } = ctx, out = { posted: 0, errors: 0 }; for (const x of W.rows(db, "SELECT a.REQUEST_ID i FROM PTREQ_HEADER a WHERE a.MANDT=? AND a.STATUS='APPROVED' AND NOT EXISTS (SELECT 1 FROM PTREQ_HEADER b WHERE b.MANDT=a.MANDT AND b.REQUEST_ID=a.REQUEST_ID AND b.VERSION_NO=a.VERSION_NO+1) ORDER BY a.MOD_TIMESTAMP, 1", db.mandt)) {
    const h = current(db, x.i), d = dataOf(db, h), one = { pernr: d.PERNR, awart: d.SUBTY, begda: d.BEGDA, endda: d.ENDDA, days: d.ABWTG }, r = call(ctx.sys, 'R', '', ctx, c => PA61(c, { list: [one] })), good = r.ok && r.result.booked > 0 && !isFree(db, d.PERNR, d.BEGDA, d.ENDDA); move(ctx, h, good ? 'POSTED' : 'ERROR'); out[good ? 'posted' : 'errors']++; const f = flowOfRequest(db, x.i); if (f && good) W.finish(ctx, f);
  }
  db.delete('PTREQ_BATCH', { JOB_NUMB: 1 }); db.insert('PTREQ_BATCH', { JOB_NUMB: 1, JOB_TIMESTAMP: stamp(ctx), JOB_TIMEZONE: ZONE, MODUSER: ctx.user }); return out;
}
/* PTARQ { do: 'request' | 'withdraw' | 'post' | 'show', ... } */
function PTARQ(ctx, p) { return { request: () => request(ctx, p), withdraw: () => withdraw(ctx, p), post: () => RPTARQPOST(ctx), show: () => current(ctx.db, p.id) || ctx.error('HRTIM_ABS_REQ', '013', 'Request does not exist') }[p.do || 'show'](); }
export const handlers = { PTARQ };
export const indexes = [['PTREQ_HEADER', 'STATUS'], ['PTREQ_ACTOR', 'OBJID']];

// ---------- the two years ----------
const NO = ['Month end closing, please take it a week later', 'Two colleagues are away in these days already', 'Audit is in the house, please choose other days', 'Please shorten, the shutdown needs you', 'Machine trial is planned, please move'], NOTE = ['Family function', 'Wedding in the family', 'Home town visit', 'Children have holidays', 'House repair', 'Pilgrimage with parents'];
export function history(h) {
  const { sys, last, U } = h, { db } = sys, r = h.rng.fork('leave'), O = sys.other, hr = sys.master.hr, answers = O.answers = new Map(), at = (d, t, fn) => { if (d <= last) h.q.push(d, t, fn); }; if (!hr) return;
  const free = d => h.off(d) || weekday(d) === 6, before = d => { do d = addDays(d, -1); while (free(d)); return d; }, after = (d, n) => { for (d = addDays(d, n); free(d);) d = addDays(d, 1); return d; }, job = new Set();
  const post = d => { if (job.has(d)) return; job.add(d); at(d, '213000', e => call(sys, 'R', 'RPTARQPOST', { user: U.batch, date: e.date, time: e.time }, RPTARQPOST)); };
  O.send = (e, user, p, answer) => { const x = call(sys, 'F', 'PT_ARQ_REQUEST_EXECUTE', { user, date: e.date, time: e.time }, ctx => { O.answer = answer; try { return request(ctx, p); } finally { O.answer = null; } }); if (x.ok && x.result.status === 'APPROVED') post(e.date); return x; };
  // The chief answers before the first day, nearly always. If nobody who may decide is there in time, the administrator passes the request on to the next chief.
  W.react(TASK, (_, x) => {
    const a = O.answer ?? {}, d = W.rows(db, 'SELECT d.BEGDA b FROM PTREQ_HEADER q JOIN PTREQ_ITEMS i ON i.MANDT=q.MANDT AND i.ITEM_LIST_ID=q.ITEM_LIST_ID JOIN PTREQ_ATTABSDATA d ON d.MANDT=q.MANDT AND d.ITEM_ID=i.ITEM_INS WHERE q.MANDT=? AND q.REQUEST_ID=? LIMIT 1', db.mandt, x.key)[0]; if (a.never) return;
    const stop = before(d.b), late = a.late, want = late ? after(d.b, late) : after(x.date, a.wait ?? r.weighted([[0, 5], [1, 5], [2, 3], [3, 1.5], [5, 0.5]])), days = []; if (late) days.push(want); else { const end = want < stop ? want : stop; for (let y = end; y >= x.date; y = addDays(y, -1)) if (!free(y)) days.push(y); for (let y = addDays(end, 1); y <= stop; y = addDays(y, 1)) if (!free(y)) days.push(y); if (!days.length) days.push(x.date); }
    if (a.to) return W.plan(h, x.id, (e, chief) => { h.run(e, 'SBWP', chief.user, { item: x.id, forward: a.to }); at(e.date, h.later(e.time), f => sys.run('SBWP', { user: a.to, date: f.date, time: f.time }, { item: x.id, how: 'approve' }).ok && post(f.date)); }, { wait: 0 }); // the chief has no time and passes it to a colleague
    const agents = W.who(db, x.id, x.date).agents, day = days.find(y => agents.some(u => W.canAct(h, u, y))) ?? days[0], time = day === x.date ? x.time < '150000' ? h.later(x.time) : pad(Math.min(235000, +x.time + 500), 6).replace(/[6-9](\d)$/, '5$1').replace(/^(..)[6-9]/, '$15') : h.clock();
    const go = (e, n = 0) => {
      const w = W.stillOpen(db, { id: x.id, date: x.date, time: x.time, task: x.task }); if (!w) return; let who = W.pickActor(h, x.id, e.date);
      if (!who) { const up = W.superior(db, agents[0], e.date)?.user; if (up && W.canAct(h, up, e.date)) { call(sys, 'T', '', { user: U.basis, date: e.date, time: e.time }, ctx => W.forward(ctx, x.id, { from: agents[0], to: up }, U.basis)); who = { user: up }; } else return n < 40 && at(after(e.date, 1), h.clock(), f => go(f, n + 1)); }
      const y = h.run(e, 'SBWP', who.user, { item: x.id, how: a.no ? 'reject' : 'approve', ...(a.no && { text: a.no }) }); if (y.ok) { post(e.date); a.then?.(e); }
    }; at(day, time, go);
  });
  /* Asked by the plan of the personnel department (areas/maintenance/people-history.js) for the absences of a day. Those of people with a user become requests. The rest is returned and entered from paper slips. */
  O.leave = (e, list) => list.filter(x => {
    const p = hr.staff.find(y => y.pernr === x.pernr), user = p?.user, u = user && db.one('USR02', { BNAME: user }); if (!u || sys.dormant?.has(user) || u.UFLAG || u.GLTGB < e.date || u.ERDAT > e.date || (p.userFrom && p.userFrom > e.date) || W.pernrOf(db, user, e.date) !== p.pernr) return true; if (x.awart === '0100' && !W.superior(db, user, e.date)) return true;
    const { pernr, ...own } = x, earned = x.awart === '0100', note = earned && r.chance(0.35) ? r.pick(NOTE) : undefined, send = (f, q = own, a) => O.send(f, user, { ...q, note }, a);
    // Refused at first: the wish was longer, or for other days. The next one is the leave that is really taken.
    if (earned && x.begda > addDays(e.date, 6) && r.chance(0.09)) { const longer = r.chance(0.5), end = longer ? after(own.endda, r.int(1, 4)) : after(own.endda, 7), wish = longer ? { ...own, endda: end, days: own.days + workdays(own.endda, end) } : { ...own, begda: after(own.begda, 7), endda: end, days: Math.max(1, workdays(before(after(own.begda, 7)), end)) }; if (isFree(db, pernr, wish.begda, wish.endda)) { send(e, wish, { no: r.pick(NO), wait: r.int(0, 1), then: f => at(after(f.date, 1), h.clock(), g => p.left || send(g)) }); return false; } }
    if (earned && O.odd?.(e, p, own)) return false; // problems.js takes this one
    send(e);
    // Plans change: another request, withdrawn some days later
    if (r.chance(0.035)) { const b = after(own.endda, r.int(12, 50)), n = r.int(1, 3), q = { awart: '0100', begda: b, endda: b, days: 1 }; for (let i = 1; i < n; i++) { q.endda = after(q.endda, 1); q.days++; } at(after(e.date, 1), h.clock(), f => { if (p.left || !isFree(db, pernr, q.begda, q.endda)) return; const y = O.send(f, user, q, { never: true }); if (y.ok) at(after(f.date, r.int(1, 4)), h.clock(), g => call(sys, 'F', 'PT_ARQ_REQUEST_EXECUTE', { user, date: g.date, time: g.time }, ctx => withdraw(ctx, { id: y.result.id, note: 'Plans have changed' }))); }); }
    return false;
  });
  function workdays(from, to) { let n = 0; for (let d = addDays(from, 1); d <= to; d = addDays(d, 1)) if (!free(d)) n++; return n; }
}
