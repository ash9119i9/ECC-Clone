/* SAP Business Workflow, live. A work item is there before the decision, the document waits for it, and a person with the right to do so decides.

THE CONTRACT. ctx is the context of a running transaction (sys.run), h is what history(h) of an area gets, db is sys.db, date is YYYYMMDD. Ids of flows and work items are 12 digits.
  start(ctx, { wf:'WS90000012', objtype, key, text, initiator, container:{}, element?, event? }) -> flow     the top work item. container: name -> text, kept in SWW_CONT. event: true when an event started it
  ask(ctx, flow, { task, text, agents:[users] | rule:{ id, container }, step?, due:{ remind, escalate }?, events:[names]?, container? , background? }) -> item
        rule: found in RULES of org.js ('AC00000168' { user } is the superior; add your own with rule(id, (db, container, date) => users)). step: node number in the definition, otherwise from SWDSSTEPS.
        due: days until the reminder and until the escalation. Without it the days of the step (SWDSSTEPS DES_END and LATE_END) count, if it has any. events: events of the object that end the item.
  decide(ctx, item, { how:'approve'|'reject'|'done', user = ctx.user, text?, event? }) -> { flow, task, how }    the user must be an agent or an active substitute, otherwise SAP's refusal. text: the reason, kept as a note. event: ended by an event, nobody is checked
  forward(ctx, item, { from, to })    reserve(ctx, item, user)    cancel(ctx, flow, why?)    finish(ctx, flow)    fail(ctx, item, { code, message, name?, variable? })
  addAgent(ctx, item, user, why?)     one more agent, as the escalation does
  openItems(db, { objtype, key } | { user }) -> rows of SWWWIHEAD     flowOf(db, item)    headOf(db, item)    objectOf(db, item) -> { objtype, key }    valueOf(db, flow, name)
  who(db, item, date) -> { agents, substitutes }     inboxOf(db, user, date)     canAct(h, user, date)     superior(db, user, date) -> { user } | null      (org.js)
  substitute(ctx, { user, rep, from, to, active = true })
  pickActor(h, item, date) -> { user, as } | null     who really decides that day: an agent who is there, else a substitute (as: for whom), else nobody yet
  plan(h, item, fn, { from, wait? })     puts the decision into the queue after a realistic wait. fn(e, actor) runs once, on a day on which somebody can act, while the item is still open. wait: days instead of the usual habit
  mail(ctx, { from, to:[users], subject, text }) -> { objtp, objyr, objno }     SAPoffice mail
Events, as SAP does it: a transaction calls ctx.raise(objtype, key, event, data) (core/system.js). Items that wait for the event end (SWEINSTCOU), and workflows that are linked to it and switched on (SWETYPECOU) start.
  define(wf, { begin(ctx, { objtype, key, event, data }), next(ctx, { flow, item, task, how, user, text, data }), cancelOn(event, task) -> true })     begin: an event of a linked object arrived; next: an item of the flow ended; cancelOn: the event ends the whole flow instead of the item
  method(task, fn(ctx, { item, how, text, user, objtype, key }))     what SBWP runs for an item of this task, for example the release transaction. Without one SBWP only calls decide()
  react(task, fn(h, { id, flow, wf, task, objtype, key, date, time }))     only in the two simulated years: called when an item of this task was made, to plan what its agent will do: plan(h, x.id, (e, actor) => h.run(...))
Transactions: SBWP { item, how, text?, forward?, reserve? } decide, forward or reserve from the inbox; SBWP { substitute: { rep, from, to, active? } } names a substitute. SWIA { item | flow, action:'forward'|'cancel'|'restart', to? } the administrator. */
import { addDays, pad, weekday } from '../../core/util.js';
import { guid } from '../legacy/workflow.js';
import { pack } from '../../connector/clusters.js';
import { put } from '../kit.js';
import { RULES, canAct, rows, substitutesOf, who } from './org.js';
export * from './org.js';

const DONE = ['COMPLETED', 'CANCELLED'], ADMIN = 'WF-BATCH';
export const tables = 'SWWWIHEAD SWWLOGHIST SWW_CONTOB SWW_CONT SWW_WI2OBJ SWP_HEADER SWPSTEPLOG SWWORGTASK SWWUSERWI SWWWIDEADL SWWWIRET SWEINSTCOU SWELOG HRUS_D2 SOOD SOFM SOC3 SOUD'.split(' ');
export const indexes = [['SWWUSERWI', 'WI_ID'], ['SWWWIHEAD', 'TOP_WI_ID'], ['SWEINSTCOU', 'OBJKEY'], ['SWEINSTCOU', 'RECID'], ['SWW_CONTOB', 'OBJKEY'], ['SWPSTEPLOG', 'WI_ID'], ['HRP1001', 'OBJID'], ['PA0105', 'USRID'], ['SWW_WI2OBJ', 'CLIENT', 'WI_ID']];
const DEFS = new Map(), METHODS = new Map(), REACT = new Map(); export const react = (task, fn) => REACT.set(task, fn); export const define = (wf, d) => DEFS.set(wf, d), method = (task, fn) => METHODS.set(task, fn), definition = wf => DEFS.get(wf);

// ---------- what the engine remembers of one system ----------
const state = sys => sys.approvals?.r ? sys.approvals : sys.approvals = Object.assign(sys.approvals ?? {}, { r: sys.rng.fork('approvals/engine'), last: '', versions: new Map(), links: null, traceFrom: '99999999', event: sys.rng.fork('approvals/events').int(600000, 2500000), mail: 200000 });
export { state };
// Steps of one transaction follow each other by a second, so the log can be read in order.
const sec = t => +t.slice(0, 2) * 3600 + +t.slice(2, 4) * 60 + +t.slice(4), hms = s => pad(Math.floor(s / 3600), 2) + pad(Math.floor(s / 60) % 60, 2) + pad(s % 60, 2);
function tick(ctx) { const A = state(ctx.sys), l = A.last; let t = sec(ctx.time); if (l.slice(0, 8) === ctx.date) { const s = sec(l.slice(8)); if (s >= t && s - t < 300) t = Math.min(86399, s + 1); } const time = hms(t); A.last = ctx.date + time; return time; }
const stamp = (d, t) => +(d + t);
function nextId(ctx) { // the numbers of all work items; those of other clients and lost buffers leave gaps
  const id = ctx.number('SWW_WIID', '01', { len: 12 }), gap = state(ctx.sys).r.int(0, 8); if (gap) ctx.db.update('NRIV', { OBJECT: 'SWW_WIID', SUBOBJECT: '', NRRANGENR: '01', TOYEAR: '0000' }, { NRLEVEL: pad(+id + gap, 20) }); return id;
}
export const headOf = (db, item) => db.one('SWWWIHEAD', { WI_ID: item }), flowOf = (db, item) => headOf(db, item)?.TOP_WI_ID;
export const objectOf = (db, item) => { const o = db.select('SWW_CONTOB', { WI_ID: item }, { order: 'TAB_INDEX' }).find(x => x.OBJTYPE !== 'SOFM'); return o && { objtype: o.OBJTYPE, key: o.OBJKEY }; };
export const valueOf = (db, item, name) => db.one('SWW_CONT', { WI_ID: item, ELEMENT: name, TAB_INDEX: 0 })?.VALUE;
const setValue = (db, item, name, v, i = 0) => { const k = { WI_ID: item, ELEMENT: name, TAB_INDEX: i }; if (v === undefined || v === null) return; v = String(v).slice(0, 255); if (db.count('SWW_CONT', k)) db.update('SWW_CONT', k, { VALUE: v, ELEMLENGTH: v.length }); else db.insert('SWW_CONT', { ...k, ELEMLENGTH: v.length, TYPE: 'C', VALUE: v }); };
function log(ctx, item, METHOD, user, more = {}, time = tick(ctx)) { const n = rows(ctx.db, 'SELECT COUNT(*) n FROM SWWLOGHIST WHERE CLIENT=? AND WI_ID=?', ctx.db.mandt, item)[0].n; ctx.db.insert('SWWLOGHIST', { WI_ID: item, METHOD, METH_EDATE: ctx.date, METH_ETIME: time, LOG_COUNT: n + 1, METH_USER: user, TIMESTAMP: stamp(ctx.date, time), ...more }); return time; }
const ELEMENT = { BUS2081: 'INCOMINGINVOICE', FIPP: 'PARKEDDOCUMENT', BUS2009: 'REQUISITIONITEM', BUS2105: 'REQUISITION', BUS2012: 'PURCHASINGDOCUMENT', BUS2013: 'PURCHASINGDOCUMENT', BUS2014: 'PURCHASINGDOCUMENT' };

function insertItem(ctx, x) { // a row of SWWWIHEAD with its object and its link to the object
  const { db } = ctx, id = nextId(ctx), time = tick(ctx), top = x.flow ?? id, A = state(ctx.sys);
  db.insert('SWWWIHEAD', { WI_ID: id, WI_TYPE: x.type, WI_LANG: 'E', WI_TEXT: x.text.slice(0, 120), WI_STAT: x.stat, WI_CD: ctx.date, WI_CT: time, WI_CRUSER: ADMIN, WI_CHCKWI: x.flow ?? '', WI_CBFB: x.flow ? 'SWP_CALLBACK_WI' : '', WI_RH_TASK: x.task, WI_PRIO: 5, WI_COMP_EV: x.events?.length ? 'X' : '', TOP_WI_ID: top, PARENT_WI: x.flow ?? '', TOP_TASK: x.wf, CREA_TMP: stamp(ctx.date, time), WI_CREATOR: x.flow ? 'WI' + x.flow : 'US' + x.initiator, ...x.head });
  db.insert('SWW_CONTOB', { WI_ID: id, ELEMENT: x.element, TAB_INDEX: 0, TYPE: 'O', OBJTYPE: x.objtype, OBJKEY: x.key }); db.insert('SWW_WI2OBJ', { GUID: guid(A.r), WI_ID: id, TOP_WI_ID: top, WI_RH_TASK: x.task, CREA_TMP: stamp(ctx.date, time), CATID: 'BO', INSTID: x.key, TYPEID: x.objtype, WI_RELTYPE: '01' });
  return [id, time];
}
export function start(ctx, { wf, objtype, key, text, initiator = ctx.user, container = {}, element = ELEMENT[objtype] ?? 'LEADINGOBJECT', event = false }) {
  const { db } = ctx, A = state(ctx.sys); if (!A.versions.has(wf)) A.versions.set(wf, rows(db, "SELECT MAX(VERSION) v FROM SWDSHEADER WHERE WFD_ID=? AND ACTIV='X'", wf)[0].v ?? '0001'); const v = A.versions.get(wf);
  const [id, time] = insertItem(ctx, { type: 'F', stat: 'STARTED', task: wf, wf, text, objtype, key, element, initiator, head: { WFD_ID: wf, WFD_VERSION: v, WFD_EXETYP: 'S' } }); log(ctx, id, event ? 'SWW_WI_CREATE_VIA_EVENT_INTERN' : 'SWW_WI_CREATE', ADMIN, {}, time);
  for (const [k, x] of Object.entries({ ...container, _WF_INITIATOR: 'US' + initiator })) setValue(db, id, k, x);
  const name = db.select('HRS1000', { OTYPE: 'WS', OBJID: wf.slice(2) }, { limit: 1 })[0]?.STEXT ?? text; db.insert('SWP_HEADER', { WF_ID: id, WFD_ID: wf, WFD_VERS: v, WFD_EXETYP: 'S', WFD_NAME: name.slice(0, 40), PRIORITY: 5, WF_INITIAT: 'US' + initiator, NODE_COUNT: 0 }); return id;
}
const DUE = { WIS: 1 }, UNIT = { TAG: 1, D: 1, STD: 1 / 24, WCH: 7 };
export function ask(ctx, flow, { task, text, agents, rule: by, step, due, events = [], container = {}, background = false }) {
  const { db, sys } = ctx, A = state(sys), f = headOf(db, flow); if (!f) throw new Error(`Workflow ${flow} does not exist`); const o = objectOf(db, flow), def = db.select('SWDSSTEPS', { WFD_ID: f.WFD_ID, VERSION: f.WFD_VERSION, EXETYP: 'S', TASK: task }, { order: 'NODEID', limit: 1 })[0];
  const users = [...new Set(agents ?? (by ? (RULES[by.id] ?? (() => []))(db, by.container, ctx.date) : []))].filter(Boolean);
  const [id, time] = insertItem(ctx, { flow, type: background ? 'B' : 'W', stat: 'READY', task, wf: f.WFD_ID, text, element: '_WI_OBJECT_ID', ...o, events }); log(ctx, id, 'SWW_WI_CREATE', ADMIN, {}, time);
  const n = rows(db, 'SELECT COUNT(*) n, SUM(TASK_ID=?) same FROM SWPSTEPLOG WHERE CLIENT=? AND WF_ID=?', task, db.mandt, flow)[0]; db.insert('SWPSTEPLOG', { WF_ID: flow, NODE_ID: step ?? def?.NODEID ?? 10 * n.n + 4, NODE_P_IND: n.same || 0, LOG_DATE: ctx.date, LOG_TIME: time, LOG_COUNT: n.n + 1, WI_ID: id, TASK_ID: task }); db.update('SWP_HEADER', { WF_ID: flow }, { NODE_COUNT: n.n + 1 });
  for (const [k, x] of Object.entries(container)) setValue(db, id, k, x);
  if (!background) for (const u of users) { db.insert('SWWORGTASK', { WI_ID: id, ORG_OBJ: 'US' + u, TASK_OBJ: task }); db.insert('SWWUSERWI', { USER_ID: u, WI_ID: id }); }
  let last = +(rows(db, 'SELECT MAX(RECINSTNUM) m FROM SWEINSTCOU WHERE CLIENT=?', db.mandt)[0].m ?? 0); A.inst = Math.max(A.inst ?? A.r.int(40000, 90000), last); for (const EVENT of events) db.insert('SWEINSTCOU', { RECINSTNUM: ++A.inst, OBJTYPE: o.objtype, EVENT, RECTYPE: 'WORKITEM', OBJKEY: o.key, RECID: id, RECINDEX: 0 });
  const days = (b, u, n) => DUE[b] ? Math.round(n * (UNIT[u] ?? 1)) : 0, remind = due?.remind ?? days(def?.DES_END_B, def?.DES_END_U, def?.DES_END_O), late = due?.escalate ?? days(def?.LATE_END_B, def?.LATE_END_U, def?.LATE_END_O);
  if (!background && (remind || late)) { const end = k => k ? addDays(ctx.date, k) : ''; db.insert('SWWWIDEADL', { WI_ID: id, WI_DED: end(remind), WI_DET: remind ? time : '', WI_DEACT: remind ? 'SWW_WI_DEADLINE_CALLBACK' : '', WI_LED: end(late), WI_LET: late ? time : '', WI_LEACT: late ? 'SWW_WI_DEADLINE_CALLBACK' : '' }); }
  const x = { id, flow, wf: f.WFD_ID, task, ...o, date: ctx.date, time, remind, late, background }; if (A.h) { A.watch?.(x); REACT.get(task)?.(A.h, x); } return id;
}
// The end of an item: gone from the inboxes, no longer waiting for events, noted in the steps of the flow.
function close(ctx, w, status, { user = '', time, result = '' }) {
  const { db } = ctx, key = { WI_ID: w.WI_ID }; db.update('SWWWIHEAD', key, { WI_STAT: status, WI_AED: ctx.date, WI_AAGENT: user, WI_DH_STAT: '' }); if (w.WI_TYPE === 'F') return; db.delete('SWWUSERWI', key); db.delete('SWEINSTCOU', { RECID: w.WI_ID });
  for (const s of rows(db, 'SELECT NODE_ID, NODE_P_IND, LOG_DATE, LOG_TIME, LOG_COUNT FROM SWPSTEPLOG WHERE CLIENT=? AND WI_ID=?', db.mandt, w.WI_ID)) db.update('SWPSTEPLOG', { WF_ID: w.TOP_WI_ID, ...s }, { WI_AGENT: user, WI_AED: ctx.date, WI_AET: time, RETURNCODE: status === 'COMPLETED' ? '0' : '', RETURNVAL: result });
}
const open = (ctx, item) => { const w = headOf(ctx.db, item); if (!w) throw new Error(`Work item ${item} does not exist`); if (DONE.includes(w.WI_STAT)) ctx.error('WL', '712', `Work item "${item}" cannot be executed in status "${w.WI_STAT}"`); return w; };
// As whom may a user take the item: '' as its agent, a name as the substitute of that agent, undefined not at all.
export function rightTo(db, item, user, date) { const { agents } = who(db, item, date); return agents.includes(user) ? '' : agents.find(a => substitutesOf(db, a, date).includes(user)); }
export function decide(ctx, item, { how = 'done', user = ctx.user, text, event = false, data } = {}) {
  const { db } = ctx, w = open(ctx, item), A = state(ctx.sys); if (!event && w.WI_TYPE !== 'B' && rightTo(db, item, user, ctx.date) === undefined) ctx.error('SWF_RUN', '808', `User ${user} is not the agent of the work item`);
  if (!event && w.WI_STAT === 'SELECTED' && w.WI_AAGENT && w.WI_AAGENT !== user) ctx.error('WL', '718', `Work item "${item}" is already being processed by another agent`);
  if (!event && w.WI_TYPE !== 'B' && A.r.chance(0.3)) log(ctx, item, 'SWW_WI_SELECT', user); const time = log(ctx, item, event ? 'SWW_WI_COMP_EVENT_RECEIVE_IBF' : 'SWW_WI_EXECUTE_NEW', user);
  if (how !== 'done') setValue(db, item, '_WI_RESULT', how === 'approve' ? '0001' : '0002'); if (text) { const m = mail(ctx, { from: user, to: [], subject: how === 'reject' ? 'Reason for the refusal' : 'Note on the decision', text }); db.insert('SWW_CONTOB', { WI_ID: item, ELEMENT: '_ATTACH_OBJECTS', TAB_INDEX: 1, TYPE: 'O', OBJTYPE: 'SOFM', OBJKEY: `FOL29000000000004${m.objtp}${m.objyr}${m.objno}` }); db.update('SWWWIHEAD', { WI_ID: item }, { NOTE_EXIST: 'X', NOTE_COUNT: 1 }); }
  close(ctx, w, 'COMPLETED', { user: event ? '' : user, time, result: how === 'done' ? '' : how === 'approve' ? '0001' : '0002' });
  const x = { flow: w.TOP_WI_ID, item, task: w.WI_RH_TASK, how, user, text, data }; if (headOf(db, w.TOP_WI_ID).WI_STAT === 'STARTED') DEFS.get(w.TOP_TASK)?.next?.(ctx, x); return { flow: x.flow, task: x.task, how };
}
const live = (db, flow) => db.select('SWWWIHEAD', { TOP_WI_ID: flow }, { order: '+WI_ID' }).filter(x => x.WI_ID !== flow && !DONE.includes(x.WI_STAT));
export function finish(ctx, flow) { const f = headOf(ctx.db, flow); if (DONE.includes(f.WI_STAT)) return; for (const w of live(ctx.db, flow)) close(ctx, w, 'CANCELLED', { time: log(ctx, w.WI_ID, 'SWW_WI_STATUS_CHANGE_NEW', ADMIN) }); close(ctx, f, 'COMPLETED', { time: log(ctx, flow, 'SWW_WI_STATUS_CHANGE_NEW', ADMIN) }); }
export function cancel(ctx, flow, why = '', user = ADMIN) { const f = headOf(ctx.db, flow); if (DONE.includes(f.WI_STAT)) return; for (const w of live(ctx.db, flow)) close(ctx, w, 'CANCELLED', { time: log(ctx, w.WI_ID, why === 'event' ? 'SWW_WI_COMP_EVENT_RECEIVE_IBF' : 'SWW_WI_STATUS_CHANGE_NEW', user) }); close(ctx, f, 'CANCELLED', { time: log(ctx, flow, 'SWW_WI_STATUS_CHANGE_NEW', ADMIN) }); }
export function fail(ctx, item, { code = 5, message, name = '', variable = '', area = 'SO', number = '013' }) {
  const { db } = ctx, w = headOf(db, item), time = log(ctx, item, 'SWW_WI_EXECUTE_NEW', ADMIN, { CODE: code, ERRORTYPE: 1, WORKAREA: area, MESSAGE: number, VARIABLE1: message ?? variable, MSGTYPE: 'E' }); for (const id of new Set([item, w.TOP_WI_ID])) db.update('SWWWIHEAD', { WI_ID: id }, { WI_STAT: 'ERROR' });
  db.delete('SWWUSERWI', { WI_ID: item }); db.insert('SWWWIRET', { WI_ID: item, CODE: code, ERRORTYPE: 1, WORKAREA: area, MESSAGE: number, NAME: name, VARIABLE1: variable || message, WI_AED: ctx.date, WI_AET: time });
}
function give(ctx, item, user, task, FORWARD) { const { db } = ctx; if (!db.count('SWWORGTASK', { WI_ID: item, ORG_OBJ: 'US' + user })) db.insert('SWWORGTASK', { WI_ID: item, ORG_OBJ: 'US' + user, TASK_OBJ: task, FORWARD }); if (!db.count('SWWUSERWI', { USER_ID: user, WI_ID: item })) db.insert('SWWUSERWI', { USER_ID: user, WI_ID: item, FORWARD }); }
export function forward(ctx, item, { from, to }, by = from ?? ctx.user) {
  const { db } = ctx, w = open(ctx, item); if (w.WI_TYPE !== 'W') ctx.error('WL', '721', `Work items of type "${w.WI_TYPE}" cannot be forwarded`); if (db.one('USR02', { BNAME: to })?.USTYP !== 'A') ctx.error('WL', '263', `User ${to} is not a dialog user: Forwarding is not possible`);
  if (by !== ctx.sys.users?.basis && by !== ADMIN && rightTo(db, item, by, ctx.date) === undefined) ctx.error('SWF_RUN', '808', `User ${by} is not the agent of the work item`);
  log(ctx, item, 'SWW_WI_FORWARD', by, { PARA_NAM_1: 'NEW_AGENT', PARA_VAL_1: 'US' + to }); for (const a of from ? [from] : who(db, item, ctx.date).agents) { db.delete('SWWORGTASK', { WI_ID: item, ORG_OBJ: 'US' + a }); db.delete('SWWUSERWI', { USER_ID: a, WI_ID: item }); } give(ctx, item, to, w.WI_RH_TASK, 'X'); db.update('SWWWIHEAD', { WI_ID: item }, { WI_FORW_BY: by, WI_STAT: 'READY', WI_AAGENT: '' });
}
export function addAgent(ctx, item, user) { const w = open(ctx, item); if (who(ctx.db, item, ctx.date).agents.includes(user)) return false; give(ctx, item, user, w.WI_RH_TASK, 'X'); log(ctx, item, 'SWW_WI_FORWARD', ADMIN, { PARA_NAM_1: 'NEW_AGENT', PARA_VAL_1: 'US' + user }); return true; }
export function reserve(ctx, item, user = ctx.user) { const w = open(ctx, item); if (rightTo(ctx.db, item, user, ctx.date) === undefined) ctx.error('SWF_RUN', '808', `User ${user} is not the agent of the work item`); if (w.WI_STAT !== 'READY') ctx.error('WL', '718', `Work item "${item}" is already being processed by another agent`); log(ctx, item, 'SWW_WI_SELECT', user); ctx.db.update('SWWWIHEAD', { WI_ID: item }, { WI_STAT: 'SELECTED', WI_AAGENT: user }); }
export function openItems(db, { objtype, key, user }) {
  return user ? rows(db, "SELECT i.* FROM SWWUSERWI u JOIN SWWWIHEAD i ON i.CLIENT=u.MANDT AND i.WI_ID=u.WI_ID WHERE u.MANDT=? AND u.USER_ID=? AND i.WI_STAT IN ('READY','SELECTED','STARTED') ORDER BY i.WI_ID", db.mandt, user)
    : rows(db, "SELECT i.* FROM SWW_CONTOB o JOIN SWWWIHEAD i ON i.CLIENT=o.CLIENT AND i.WI_ID=o.WI_ID WHERE o.CLIENT=? AND o.OBJKEY=? AND o.OBJTYPE=? AND i.WI_TYPE='W' AND i.WI_STAT IN ('READY','SELECTED','STARTED') ORDER BY i.WI_ID", db.mandt, key, objtype);
}
export function substitute(ctx, { user, rep, from = ctx.date, to = '99991231', active = true }) {
  const { db } = ctx, k = { US_NAME: user, REP_NAME: rep, BEGDA: from }, x = { ENDDA: to, ACTIVE: active ? 'X' : '' }; for (const u of [user, rep]) if (!db.count('USR02', { BNAME: u })) ctx.error('01', '124', `User ${u} does not exist`); if (db.count('HRUS_D2', k)) db.update('HRUS_D2', k, x); else db.insert('HRUS_D2', { ...k, ...x });
}
// ---------- events ----------
export function onEvent(ctx, objtype, key, event, data = {}) {
  const { db, sys } = ctx, A = state(sys); if (!A.links) A.prepare?.(); A.links ??= Map.groupBy(rows(db, "SELECT OBJTYPE o, EVENT e, RECTYPE r, RECFB f FROM SWETYPECOU WHERE ENABLED='X'"), x => x.o + '|' + x.e);
  const trace = (RECTYPE, RECID, RECFB) => { A.event += A.r.int(1, 30); if (ctx.date >= A.traceFrom) db.insert('SWELOG', { EVENT_ID: A.event, RECTYPE, RECID, RECFB, OBJTYPE: objtype, OBJKEY: key, EVENT: event, EV_PROGRAM: data.program ?? 'SAPLMEPO', EV_DATE: ctx.date, EV_TIME: ctx.time, EV_USER: ctx.user }); };
  for (const x of rows(db, "SELECT RECID r FROM SWEINSTCOU WHERE CLIENT=? AND OBJKEY=? AND OBJTYPE=? AND EVENT=? ORDER BY RECINSTNUM", db.mandt, key, objtype, event)) {
    const w = headOf(db, x.r); if (!w || DONE.includes(w.WI_STAT) || !db.count('SWEINSTCOU', { RECID: x.r })) continue; const code = valueOf(db, w.TOP_WI_ID, 'RELEASECODE'); if (data.code && code && code !== data.code) continue;
    trace('WORKITEM', x.r, 'SWW_WI_COMP_EVENT_RECEIVE_IBF'); if (DEFS.get(w.TOP_TASK)?.cancelOn?.(event, w.WI_RH_TASK)) cancel(ctx, w.TOP_WI_ID, 'event', ctx.user); else decide(ctx, x.r, { how: { RELEASED: 'approve', REJECTED: 'reject' }[event] ?? 'done', user: ctx.user, event: ctx.sys.approvals.executing !== x.r, text: data.text, data });
  }
  if (data.free) A.free?.(ctx, objtype, key);
  for (const l of A.links.get(objtype + '|' + event) ?? []) { const flow = DEFS.get(l.r)?.begin?.(ctx, { objtype, key, event, data }); if (flow) trace(l.r, flow, l.f || 'SWW_WI_CREATE_VIA_EVENT_IBF'); }
}
// ---------- SAPoffice ----------
export function mail(ctx, { from = ADMIN, to = [], subject, text }) {
  const { db } = ctx, A = state(ctx.sys), objyr = pad(+ctx.date.slice(2, 4) + 18, 2), objno = pad(A.mail += A.r.int(1, 5), 12), objtp = 'RAW', t = ctx.time;
  db.insert('SOOD', { OBJTP: objtp, OBJYR: objyr, OBJNO: objno, OBJLA: 'E', OBJNAM: to.length ? 'MESSAGE' : 'NOTE', OBJDES: subject.slice(0, 50), OWNNAM: from, CRONAM: from, CRDAT: ctx.date, CRTIM: t, CHONAM: from, CHDAT: ctx.date, CHTIM: t, FILE_EXT: 'TXT', OBJLEN: text.length, OBJSNS: 'O' });
  const file = (FOLYR, FOLNO, x = {}) => db.insert('SOFM', { FOLTP: 'FOL', FOLYR, FOLNO, DOCTP: objtp, DOCYR: objyr, DOCNO: objno, RCDAT: ctx.date, RCTIM: t, ...x }); if (!to.length) file('29', '000000000004');
  for (const u of new Set(to)) { let s = db.select('SOUD', { SAPNAM: u }, { limit: 1 })[0]; if (!s) { const no = pad(20 + db.count('SOUD'), 12); s = { USRTP: 'USR', USRYR: '29', USRNO: no, SAPNAM: u, USRNAM: u, CRONAM: u, CRDAT: '20140401', INBYR: '29', INBNO: pad(900 + +no * 3, 12), OUTYR: '29', OUTNO: pad(901 + +no * 3, 12) }; db.insert('SOUD', s); } file(s.INBYR, s.INBNO, { SNDEX: '' }); }
  pack([['', text]]).forEach((CLUSTD, SRTF2) => db.insert('SOC3', { RELID: 'SO', SRTFD: objtp + objyr + objno, SRTF2, CLUSTR: CLUSTD.length / 2, CLUSTD })); return { objtp, objyr, objno };
}
// ---------- transactions ----------
const again = (ctx, r) => { if (!r.ok) { const [, id, no, text] = r.message.match(/^(\w+?)(\d{3}): (.*)$/) ?? [0, '00', '001', r.message]; ctx.error(id, no, text); } return r.result; }; // the refusal of the transaction behind an item is the refusal of the item
function SBWP(ctx, p) {
  const { db, sys } = ctx, A = state(sys); if (p.substitute) return substitute(ctx, { ...p.substitute, user: ctx.user }); if (!p.item) return { items: 0 }; if (p.forward) return forward(ctx, p.item, { from: rightTo(db, p.item, ctx.user, ctx.date) || ctx.user, to: p.forward }, ctx.user); if (p.reserve) return reserve(ctx, p.item);
  const w = open(ctx, p.item); if (rightTo(db, p.item, ctx.user, ctx.date) === undefined) ctx.error('SWF_RUN', '808', `User ${ctx.user} is not the agent of the work item`); const fn = METHODS.get(w.WI_RH_TASK); if (!fn) return decide(ctx, p.item, p);
  A.executing = p.item; try { const result = fn(ctx, { ...p, ...objectOf(db, p.item), user: ctx.user, call: (t, q) => again(ctx, sys.run(t, { user: ctx.user, date: ctx.date, time: ctx.time }, q)) }); if (!DONE.includes(headOf(db, p.item).WI_STAT)) decide(ctx, p.item, p); return result; } finally { A.executing = null; }
}
function SWIA(ctx, p) {
  if (p.action === 'cancel') return cancel(ctx, p.flow ?? flowOf(ctx.db, p.item), 'admin', ctx.user); if (p.action === 'forward') return forward(ctx, p.item, { from: p.from, to: p.to }, ctx.sys.users.basis);
  if (p.action === 'restart') { const w = headOf(ctx.db, p.item); if (w?.WI_STAT !== 'ERROR') ctx.error('SWF_RUN', '621', "Unable to restart Workflow (Status <> 'ERROR')"); ctx.db.update('SWWWIHEAD', { WI_ID: p.item }, { WI_STAT: 'READY', RETRY_CNT: +w.RETRY_CNT + 1 }); ctx.db.update('SWWWIHEAD', { WI_ID: w.TOP_WI_ID }, { WI_STAT: 'STARTED' }); ctx.db.delete('SWWWIRET', { WI_ID: p.item }); if (w.WI_TYPE === 'B') decide(ctx, p.item, { user: ADMIN }); }
}
export const handlers = { SBWP, SWIA };

// ---------- the two years ----------
export function customizing(sys) { sys.onEvent = onEvent; const r = sys.rng.fork('approvals/numbers'); put(sys, 'NRIV', { OBJECT: 'SWW_WIID', NRRANGENR: '01', TOYEAR: '0000', FROMNUMBER: '000000000001', TONUMBER: '999999999999', NRLEVEL: pad(r.int(1800000, 4600000), 20) }); put(sys, 'TNRO', { OBJECT: 'SWW_WIID', DOMLEN: 'SWW_WIID', PERCENTAGE: 5, BUFFER: 'X', NOIVBUFFER: 20 }); }
export function begin(h) { const A = state(h.sys); A.h = h; A.links = null; A.traceFrom = addDays(h.last, -h.sys.rng.fork('approvals/trace').int(3, 9)); A.r2 = h.sys.rng.fork('approvals/people'); A.habit = new Map(); for (const w of rows(h.sys.db, "SELECT WI_ID id, WI_RH_TASK task, TOP_WI_ID flow, TOP_TASK wf, WI_CD date, WI_CT time FROM SWWWIHEAD WHERE CLIENT=? AND WI_TYPE='W' AND WI_STAT='READY' ORDER BY WI_ID", h.sys.db.mandt)) REACT.get(w.task)?.(h, { ...w, ...objectOf(h.sys.db, w.id) }); }
// Still the same open item? A refused transaction takes its items back, and their numbers are used again.
export const stillOpen = (db, x) => { const w = headOf(db, x.id); return w && w.WI_CD === x.date && w.WI_CT === x.time && w.WI_RH_TASK === x.task && ['READY', 'SELECTED', 'STARTED'].includes(w.WI_STAT) ? w : null; };
// How fast somebody looks into the inbox: most the same or the next day, one or two people let things lie.
const pace = (A, user) => { if (!A.habit.has(user)) A.habit.set(user, A.r2.weighted([[0.7, 4], [1, 6], [1.6, 2]])); return A.habit.get(user); };
export function pickActor(h, item, date) {
  const { db } = h.sys, agents = who(db, item, date).agents, w = headOf(db, item); if (w?.WI_STAT === 'SELECTED' && w.WI_AAGENT) return canAct(h, w.WI_AAGENT, date) ? { user: w.WI_AAGENT, as: '' } : null;
  const there = agents.find(a => canAct(h, a, date)); if (there) return { user: there, as: '' }; for (const a of agents) for (const s of substitutesOf(db, a, date)) if (canAct(h, s, date)) return { user: s, as: a }; return null;
}
export function plan(h, item, fn, { from, wait } = {}) {
  const { sys } = h, { db } = sys, A = state(sys), w = headOf(db, item), x = { id: item, date: w.WI_CD, time: w.WI_CT, task: w.WI_RH_TASK }, r = A.r2, first = who(db, item, w.WI_CD).agents[0], days = wait ?? r.weighted([[0, 40], [1, 30], [2, 14], [3, 7], [5, 5], [8, 2]]) * pace(A, first), at = from ?? { date: w.WI_CD, time: w.WI_CT }; let tries = 0;
  const look = e => { if (!stillOpen(db, x)) return; const actor = pickActor(h, item, e.date); if (!actor) return ++tries < 90 && h.plan(e, 1, look); fn(e, actor); }; h.plan(at, Math.round(days), look);
}

export function reconcile(db) {
  const out = [], check = (n, s) => { for (const x of rows(db, s)) out.push(`${n}: ${Object.values(x).join(' ')}`); };
  check('item open although the flow has ended', "SELECT i.WI_ID FROM SWWWIHEAD i JOIN SWWWIHEAD t ON t.CLIENT=i.CLIENT AND t.WI_ID=i.TOP_WI_ID WHERE i.WI_TYPE<>'F' AND t.WI_STAT IN ('COMPLETED','CANCELLED') AND i.WI_STAT NOT IN ('COMPLETED','CANCELLED')");
  check('item that ended before it began', "SELECT WI_ID FROM SWWWIHEAD WHERE WI_AED>'00000000' AND WI_AED<WI_CD"); check('open item without inbox entry', "SELECT i.WI_ID FROM SWWWIHEAD i WHERE i.WI_TYPE='W' AND i.WI_STAT='READY' AND EXISTS (SELECT 1 FROM SWWORGTASK o WHERE o.CLIENT=i.CLIENT AND o.WI_ID=i.WI_ID) AND NOT EXISTS (SELECT 1 FROM SWWUSERWI u WHERE u.MANDT=i.CLIENT AND u.WI_ID=i.WI_ID)");
  check('completed by somebody who was no agent', "SELECT i.WI_ID, i.WI_AAGENT FROM SWWWIHEAD i WHERE i.WI_TYPE='W' AND i.WI_STAT='COMPLETED' AND i.WI_AAGENT<>'' AND NOT EXISTS (SELECT 1 FROM SWWORGTASK o WHERE o.CLIENT=i.CLIENT AND o.WI_ID=i.WI_ID AND (o.ORG_OBJ='US'||i.WI_AAGENT OR EXISTS (SELECT 1 FROM HRUS_D2 s WHERE s.MANDT=i.CLIENT AND s.US_NAME=substr(o.ORG_OBJ,3) AND s.REP_NAME=i.WI_AAGENT)))"); return out;
}
