/* New suppliers and changes of sensitive vendor data.
   Dual control as SAP has it: T055F names the sensitive fields. A change is stored at once, but the vendor gets LFA1-CONFS or LFB1-CONFS 1 (to be confirmed), and the payment program passes it by until somebody else confirms with FK08.
   2 means refused: nothing is undone, the vendor stays blocked until the data are changed again and confirmed. Payments by hand (F-53) are possible all the time. The codes 1 and 2 are from memory.
   WS90000021 is the company's own workflow for a new supplier: purchasing, tax data, accounts. A refusal goes back to the one who made the supplier. */
import { addDays, pad, weekday } from '../../../core/util.js';
import { need } from '../../../modules/fi.js';
import { hooks } from '../../../modules/fi-post.js';
import * as W from '../engine.js';
import { text } from './settings.js';

const WF = 'WS90000021', PUR = 'TS90000051', TAX = 'TS90000052', ACC = 'TS90000053', COR = 'TS90000054', NEXT = { [PUR]: TAX, [TAX]: ACC };
export const isOpen = (db, lifnr) => W.rows(db, "SELECT i.WI_ID w FROM SWW_CONTOB o JOIN SWWWIHEAD i ON i.CLIENT=o.CLIENT AND i.WI_ID=o.WI_ID WHERE o.CLIENT=? AND o.OBJKEY=? AND o.OBJTYPE='LFA1' AND i.WI_TYPE='F' AND i.WI_STAT='STARTED'", db.mandt, lifnr)[0]?.w;

// ---------- dual control ----------
const sensitive = db => { const by = {}; for (const { FELDN } of db.select('T055F', { KOART: 'K' })) { const [t, f] = FELDN.split('-'); (by[t] ??= new Set()).add(f); } return by; };
hooks.vendor.push((ctx, lifnr, isNew) => {
  const { db, sys } = ctx, S = sensitive(db); let general = false; const companies = new Set();
  for (const c of ctx.changes) if (c.objectclas === 'KRED' && c.objectid === lifnr) for (const x of c.changes) {
    const f = S[x.tab]; if (!f) continue; const bukrs = x.tab === 'LFB1' ? x.key.slice(13, 17) : null;
    if (x.field === 'KEY' && x.tab !== 'LFBK') { const row = db.one(x.tab, { LIFNR: lifnr, ...(bukrs && { BUKRS: bukrs }) }); if (!row || ![...f].some(n => row[n])) continue; } else if (x.field !== 'KEY' && !f.has(x.field)) continue;
    if (bukrs) companies.add(bukrs); else general = true;
  }
  if (general) db.update('LFA1', { LIFNR: lifnr }, { CONFS: '1' }); for (const b of companies) db.update('LFB1', { LIFNR: lifnr, BUKRS: b }, { CONFS: '1' });
  if (isNew) ctx.raise('LFA1', lifnr, 'CREATED', { program: 'SAPMF02K' }); if (general || companies.size) sys.other?.pending?.(ctx, lifnr);
});
// Who changed something sensitive since the last confirmation
export function changers(db, lifnr) {
  const S = sensitive(db), out = new Map(); for (const x of W.rows(db, "SELECT h.CHANGENR n, h.USERNAME u, h.TCODE t, h.UDATE||h.UTIME w, p.TABNAME a, p.FNAME f FROM CDHDR h JOIN CDPOS p ON p.MANDANT=h.MANDANT AND p.OBJECTCLAS=h.OBJECTCLAS AND p.OBJECTID=h.OBJECTID AND p.CHANGENR=h.CHANGENR WHERE h.MANDANT=? AND h.OBJECTCLAS='KRED' AND h.OBJECTID=? ORDER BY h.UDATE, h.UTIME, h.CHANGENR", db.mandt, lifnr)) {
    if (x.t === 'FK08' && x.f === 'CONFS') out.clear(); else if (S[x.a] && (x.f === 'KEY' || S[x.a].has(x.f))) out.set(x.u, x.w); } return out;
}
/* FK08 { lifnr, bukrs?, refuse? } confirms or refuses the changes of one vendor, general data and all company codes unless one is named. */
function FK08(ctx, p) {
  need(ctx, p, 'lifnr'); const { db } = ctx, a = db.one('LFA1', { LIFNR: p.lifnr }) || ctx.error('F2', '163', `Vendor ${p.lifnr} has not been created`), b = db.select('LFB1', { LIFNR: p.lifnr, ...(p.bukrs && { BUKRS: p.bukrs }) }).filter(x => x.CONFS), done = [];
  if (!a.CONFS && !b.length) ctx.error('F2', '035', 'No changes were made'); if (changers(db, p.lifnr).has(ctx.user)) ctx.error('F2', '365', 'You are not allowed to confirm changes, only to display them');
  const set = { CONFS: p.refuse ? '2' : '' }, when = p.refuse ? {} : { UPDAT: ctx.date, UPTIM: ctx.time };
  const mark = (t, k) => { ctx.updateLogged('KRED', p.lifnr, t, k, set); if (!p.refuse) db.update(t, k, when); done.push(t); }; if (a.CONFS) mark('LFA1', { LIFNR: p.lifnr }); for (const x of b) mark('LFB1', { LIFNR: p.lifnr, BUKRS: x.BUKRS }); return { lifnr: p.lifnr, confirmed: !p.refuse, parts: done.length };
}
// FK09 { refused? }: the vendors that wait for a confirmation, or those that were refused.
const FK09 = (ctx, p) => { const CONFS = p.refused ? '2' : '1', { db } = ctx; return { vendors: [...new Set([...db.select('LFA1', { CONFS }, { fields: ['LIFNR'], order: 'LIFNR' }), ...db.select('LFB1', { CONFS }, { fields: ['LIFNR'], order: 'LIFNR' })].map(x => x.LIFNR))] }; };
export const handlers = { FK08, FK09 };

// ---------- WS90000021 ----------
// The agents are the holders of the roles that stand behind the task (HRP1001, relation 007), but not the one who made the supplier.
export function agentsOf(db, task, date, not) {
  const roles = W.rows(db, "SELECT SOBID r FROM HRP1001 WHERE MANDT=? AND OTYPE='TS' AND OBJID=? AND RELAT='007' AND SCLAS='AG' AND BEGDA<=? AND ENDDA>=? ORDER BY 1", db.mandt, task.slice(2), date, date).map(x => x.r.trim());
  const all = [...new Set(roles.flatMap(r => W.usersOf(db, 'AG', r, date)))].filter(u => { const x = db.one('USR02', { BNAME: u }); return x?.USTYP === 'A' && !x.UFLAG && x.GLTGB >= date; }); return all.filter(u => u !== not);
}
const initiator = (db, flow) => W.valueOf(db, flow, '_WF_INITIATOR')?.slice(2), nameOf = (db, lifnr) => `${+lifnr} ${db.one('LFA1', { LIFNR: lifnr })?.NAME1 ?? ''}`.trim();
const step = (ctx, flow, task, lifnr) => W.ask(ctx, flow, { task, text: `${text(task)}, ${nameOf(ctx.db, lifnr)}`, agents: agentsOf(ctx.db, task, ctx.date, initiator(ctx.db, flow)) });
W.define(WF, {
  begin(ctx, { key }) { if (isOpen(ctx.db, key)) return; const flow = W.start(ctx, { wf: WF, objtype: 'LFA1', key, element: 'VENDOR', text: `New vendor ${nameOf(ctx.db, key)}`, initiator: ctx.user, event: true }); step(ctx, flow, PUR, key); return flow; },
  next(ctx, { flow, item, task, how }) {
    const { db } = ctx, { key } = W.objectOf(db, flow);
    if (task === COR) return void step(ctx, flow, W.valueOf(db, item, 'REFUSED_STEP') || PUR, key);
    if (how === 'reject') return void W.ask(ctx, flow, { task: COR, text: `${text(COR)}, ${nameOf(db, key)}`, agents: [initiator(db, flow)], container: { REFUSED_STEP: task } });
    if (NEXT[task]) return void step(ctx, flow, NEXT[task], key); W.finish(ctx, flow); ctx.sys.other?.approved?.(ctx, key);
  },
});

// ---------- the two years ----------
const REASONS = { [PUR]: ['Contact person and telephone are missing', 'The firm delivers under this address no longer, please check'], [TAX]: ['The telephone number on the registration certificate is another one', 'Address on the GST certificate differs, please check'], [ACC]: ['Cancelled cheque is missing, telephone for a call back too', 'Nobody answers under this number'] };
export function history(h) {
  const { sys, U } = h, { db } = sys, r = h.rng.fork('vendors'), O = sys.other, waiting = new Map(), workday = d => { while (h.off(d) || weekday(d) === 6) d = addDays(d, 1); return d; }, push = (e, days, fn) => { const d = workday(addDays(e.date, days || +(e.time > '193000'))), t = d === e.date ? h.later(e.time) : h.clock(); if (d <= h.last) h.q.push(d, t, fn); };
  const users = () => [U.accountant, U.controller];
  // ---- confirm or refuse. A vendor with open bills is looked at before the next payment run.
  O.confirm = (e, lifnr, refuse) => { const by = changers(db, lifnr), list = users().filter(u => !by.has(u)), u = list.length ? r.weighted(list.map((x, i) => [x, 3 - i * 2])) : null; return u && h.run(e, 'FK08', u, { lifnr, refuse }); };
  const open = lifnr => db.one('LFA1', { LIFNR: lifnr }).CONFS === '1' || db.count('LFB1', { LIFNR: lifnr, CONFS: '1' }) > 0;
  O.pending = (ctx, lifnr) => {
    if (O.hold?.has(lifnr) || isOpen(db, lifnr)) return; const e = { date: ctx.date, time: ctx.time }, busy = db.count('BSIK', { LIFNR: lifnr }) > 0, next = h.off(addDays(e.date, 1)) || weekday(addDays(e.date, 1)) === 6;
    push(e, busy ? next ? 0 : r.weighted([[0, 6], [1, 3]]) : r.weighted([[0, 5], [1, 4], [2, 2], [4, 1], [6, 0.4]]), f => { if (!open(lifnr) || O.hold?.has(lifnr)) return; if (busy || !r.chance(0.07)) return O.confirm(f, lifnr); if (!O.confirm(f, lifnr, true)?.ok) return; // refused: the holder of the account is another name than on the cheque. It is corrected and confirmed afterwards
      push(f, r.int(1, 3), g => { const b = db.one('LFBK', { LIFNR: lifnr }), u = U.masterData?.[0], name = db.one('LFA1', { LIFNR: lifnr }).NAME1.slice(0, 50); if (b && u) h.run(g, 'FK02', u, { lifnr, bank: { old: { banks: b.BANKS, bankl: b.BANKL, bankn: b.BANKN }, new: { koinh: b.KOINH === name ? `${name} CA` : name } } }); }); });
  };
  // ---- the steps of the new supplier
  O.vendorReady = (e, lifnr, fn) => { if (!isOpen(db, lifnr)) return fn(e); if (!waiting.has(lifnr)) waiting.set(lifnr, []); waiting.get(lifnr).push(fn); };
  O.approved = (ctx, lifnr) => { const l = waiting.get(lifnr); waiting.delete(lifnr); if (l) for (const fn of l) h.q.push(ctx.date, h.later(ctx.time), fn); };
  const refused = new Set(), wait = () => r.weighted([[0, 7], [1, 4], [2, 1.2], [3, 0.4]]);
  const decide = x => W.plan(h, x.id, (e, a) => {
    if (x.task !== PUR && !db.count('LFB1', { LIFNR: x.key })) return push(e, 1, f => { if (W.stillOpen(db, { id: x.id, date: x.date, time: x.time, task: x.task })) decide(x); }); // purchasing made it, accounting hasn't added its part yet
    if (!refused.has(x.key) && !O.slow?.has(x.key) && r.chance(x.task === PUR ? 0.03 : 0.07)) { refused.add(x.key); return h.run(e, 'SBWP', a.user, { item: x.id, how: 'reject', text: r.pick(REASONS[x.task]) }); }
    // An agent who has changed to another job since the item was made no longer has FK08: the next colleague in the list does it, or everybody waits a day
    if (x.task === ACC && open(x.key) && !sys.allowed(a.user, 'FK08')) { const by = changers(db, x.key), user = W.who(db, x.id, e.date).agents.find(u => !by.has(u) && sys.allowed(u, 'FK08') && W.canAct(h, u, e.date)); if (!user) return push(e, 1, () => W.stillOpen(db, { id: x.id, date: x.date, time: x.time, task: x.task }) && decide(x)); a = { user, as: '' }; }
    if (x.task === ACC && open(x.key)) { const y = sys.run('FK08', { user: a.user, date: e.date, time: e.time }, { lifnr: x.key }); if (!y.ok) return; }
    sys.run('SBWP', { user: a.user, date: e.date, time: e.time }, { item: x.id, how: 'approve' });
  }, { wait: O.slow?.has(x.key) ? r.int(2, 4) : wait() });
  for (const t of [PUR, TAX, ACC]) W.react(t, (_, x) => decide(x));
  W.react(COR, (_, x) => W.plan(h, x.id, (e, a) => {
    const v = db.one('LFA1', { LIFNR: x.key }), t = ['FK02', 'XK02', 'MK02'].find(y => sys.allowed(a.user, y)), dial = v.TELF1.split(' ')[0] || '020'; if (t) sys.run(t, { user: a.user, date: e.date, time: e.time }, { lifnr: x.key, lfa1: { telf1: `${dial} ${r.int(2000000, 7999999)}` } });
    sys.run('SBWP', { user: a.user, date: e.date, time: e.time }, { item: x.id, how: 'done' });
  }, { wait: r.weighted([[0, 4], [1, 4], [2, 2]]) }));
}
export { ACC, COR, PUR, TAX, WF };
