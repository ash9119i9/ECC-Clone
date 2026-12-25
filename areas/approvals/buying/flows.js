// The workflows of purchasing: which steps they have, what the inbox runs, and what the people of the two years do with their items.
import { readFileSync } from 'node:fs';
import { addDays, pad, r2 } from '../../../core/util.js';
import { openCodes } from '../../../modules/mm-purchasing.js';
import { ask, canAct, decide, define, fail, finish, mail, method, openItems, plan, react, start, state, valueOf, who } from '../engine.js';
const { releaseDays } = JSON.parse(readFileSync(new URL('../../../simulation/calibration.json', import.meta.url))).invented;
const REL = 'TS20000166', DONE = 'TS20000168', REFUSED = 'TS65400035', PRICE = 'WS90000027', WORD = { BUS2012: 'purchase order', BUS2014: 'contract', BUS2013: 'scheduling agreement' }, isPerson = (db, u) => db.select('USR02', { BNAME: u }, { fields: ['USTYP'] })[0]?.USTYP === 'A';
// ---------- purchase orders, contracts, scheduling agreements: one workflow for each release code ----------
const release = {
  cancelOn: (event, task) => event === 'SIGNIFICANTLYCHANGED' && task === REL,
  begin(ctx, { objtype, key, data }) {
    const { db } = ctx, ko = db.one('EKKO', { EBELN: key }), items = db.select('EKPO', { EBELN: key, LOEKZ: '' }, { order: 'EBELP', fields: ['EBELP', 'WERKS', 'NETWR'] }), word = WORD[objtype], wf = { BUS2012: 'WS90000012', BUS2014: 'WS20000079', BUS2013: 'WS20000078' }[objtype];
    const kostl = data.code === 'CC' ? db.select('EKKN', { EBELN: key }, { order: 'EBELP,ZEKKN', fields: ['KOSTL'] }).map(k => k.KOSTL).filter(Boolean) : [], flow = start(ctx, { wf, objtype, key, text: `Release of ${word} ${key}`, initiator: ko.ERNAM, event: true, container: { RELEASECODE: data.code, RELEASEGROUP: data.frggr } });
    ask(ctx, flow, { task: REL, text: `Release ${word} ${key}`, rule: { id: 'AC20000027', container: { frggr: data.frggr, frgco: data.code, werks: items[0]?.WERKS, kostl } }, due: { remind: 3, escalate: 7 }, events: ['RELEASED', 'REJECTED', 'SIGNIFICANTLYCHANGED'] }); return flow;
  },
  next(ctx, { flow, item, task, how, user, text }) {
    if (task !== REL) return finish(ctx, flow); const { db } = ctx, key = valueKey(db, flow), ko = db.one('EKKO', { EBELN: key }), word = WORD[{ F: 'BUS2012', K: 'BUS2014', L: 'BUS2013' }[ko.BSTYP]], to = isPerson(db, ko.ERNAM) ? ko.ERNAM : how === 'reject' ? ctx.sys.users.buyers[0] : null; if (!to) return finish(ctx, flow);
    if (how !== 'reject') return ask(ctx, flow, { task: DONE, text: `Release of ${word} effected ${key}`, agents: [to] }); // the one who made the document hears of each code and confirms it
    mail(ctx, { from: user, to: [to], subject: `${word[0].toUpperCase() + word.slice(1)} ${key} refused`, text: text || 'Refused.' }); ask(ctx, flow, { task: REFUSED, text: `${word[0].toUpperCase() + word.slice(1)} ${key} was refused`, agents: [to], events: ['SIGNIFICANTLYCHANGED'], container: { RELEASECODE: valueOf(db, flow, 'RELEASECODE') } });
  },
};
const valueKey = (db, flow) => db.select('SWW_CONTOB', { WI_ID: flow, TAB_INDEX: 0 }, { limit: 1 })[0].OBJKEY; for (const wf of ['WS90000012', 'WS20000078', 'WS20000079']) define(wf, release);
const codeOf = (db, item) => valueOf(db, db.one('SWWWIHEAD', { WI_ID: item }).TOP_WI_ID, 'RELEASECODE');
method(REL, (ctx, { item, key, objtype, how, text, call }) => call({ BUS2014: ['ME35K'], BUS2013: ['ME35L'] }[objtype]?.find(t => ctx.sys.handlers[t] && ctx.sys.allowed(ctx.user, t)) ?? 'ME29N', { ebeln: key, frgco: codeOf(ctx.db, item), reject: how === 'reject', text }));
method(REFUSED, (ctx, { key, items, call }) => items && call('ME22N', { ebeln: key, items }));
// ---------- requisitions: by item (BUS2009) or as a whole (BUS2105) ----------
const request = {
  cancelOn: (event, task) => event === 'SIGNIFICANTLYCHANGED' && !task.endsWith('35'),
  begin(ctx, { objtype, key, data }) {
    const { db } = ctx, whole = objtype === 'BUS2105', b = db.select('EBAN', whole ? { BANFN: key } : { BANFN: key.slice(0, 10), BNFPO: key.slice(10) }, { order: 'BNFPO', limit: 1 })[0], name = whole ? key : `${key.slice(0, 10)} ${key.slice(10)}`;
    const flow = start(ctx, { wf: whole ? 'WS90000015' : 'WS00000038', objtype, key, text: `Release of requisition ${name}`, initiator: b.ERNAM, event: true, container: { RELEASECODE: data.code, RELEASEGROUP: data.frggr } });
    ask(ctx, flow, { task: whole ? 'TS90000034' : 'TS00007986', text: `Release requisition ${name}`, rule: { id: 'AC00000148', container: { frggr: data.frggr, frgco: data.code, werks: b.WERKS } }, due: { remind: 3, escalate: 7 }, events: ['RELEASED', 'REJECTED', 'SIGNIFICANTLYCHANGED'] }); return flow;
  },
  next(ctx, { flow, task, how, user, text }) {
    if (!['TS90000034', 'TS00007986'].includes(task)) return finish(ctx, flow); const { db } = ctx, key = valueKey(db, flow), b = db.select('EBAN', { BANFN: key.slice(0, 10) }, { limit: 1, order: 'BNFPO' })[0], to = isPerson(db, b.ERNAM) ? b.ERNAM : null, name = key.length > 10 ? `${key.slice(0, 10)} ${key.slice(10)}` : key; if (!to) return finish(ctx, flow);
    if (how !== 'reject') return ask(ctx, flow, { task: 'TS00008018', text: `Release of requisition effected ${name}`, agents: [to] }); mail(ctx, { from: user, to: [to], subject: `Requisition ${name} refused`, text: text || 'Refused.' }); ask(ctx, flow, { task: 'TS90000035', text: `Requisition ${name} was refused`, agents: [to], events: ['SIGNIFICANTLYCHANGED'] });
  },
};
define('WS00000038', request); define('WS90000015', request);
for (const t of ['TS90000034', 'TS00007986']) method(t, (ctx, { item, key, how, text, call }) => call('ME54N', { banfn: key.slice(0, 10), bnfpo: key.slice(10) || 10, frgco: codeOf(ctx.db, item), reject: how === 'reject', text }));
method('TS90000035', (ctx, { key, items, call }) => items && call('ME52N', { banfn: key.slice(0, 10), items }));
// ---------- bills blocked for their price: a mail, the buyer checks, accounts payable releases ----------
const invoice = (db, key) => db.one('RBKP', { BELNR: key.slice(0, 10), GJAHR: key.slice(10) });
define(PRICE, {
  begin(ctx, { objtype, key }) {
    const { db, sys } = ctx, A = state(sys); if (!A.h || ctx.date < A.priceSince) return; const x = invoice(db, key), e = db.query('SELECT MIN(EBELN) e FROM RSEG WHERE MANDT=? AND BELNR=? AND GJAHR=?', db.mandt, x.BELNR, x.GJAHR)[0].e, buyer = db.one('EKKO', { EBELN: e })?.ERNAM ?? sys.users.buyers[0], name = `${x.BELNR} ${x.GJAHR}`;
    const flow = start(ctx, { wf: PRICE, objtype, key, text: `Blocked invoice ${name}, order ${e}`, initiator: x.USNAM, event: true, container: { PURCHASEORDER: e, BUYER: buyer } }), m = ask(ctx, flow, { task: 'TS90000032', text: `Mail about blocked invoice ${name}`, background: true }), r = A.priceRandom; A.priceCount = (A.priceCount ?? 0) + 1;
    // Sometimes the mail finds no address and the flow stops. One that fell over a few days ago waits for the nightly restart.
    if (A.priceLost > 0 && r.chance(0.03) && ctx.date < addDays(A.h.last, -40)) { A.priceLost--; fail(ctx, m, { message: ' Recipient has no address in office system', variable: buyer, name: 'SENDTASKDESCRIPTION' }); return flow; }
    if ((sys.legacy?.retries?.length ?? 0) < (sys.legacy ? A.priceWaits : 1) && A.priceCount > 40 && ctx.date >= addDays(A.h.last, -4)) { db.update('SWWWIHEAD', { WI_ID: m }, { RETRY_CNT: 1 }); if (sys.legacy) (sys.legacy.retries ??= []).push(sys.legacy.retry = { id: flow, d: ctx.date, item: m }); return flow; }
    mail(ctx, { to: isPerson(db, buyer) ? [buyer] : [], subject: `Invoice ${name} is blocked`, text: `Invoice ${name} for order ${e} is blocked for payment because its price is not the one of the order. Please check the price.` }); decide(ctx, m, { user: 'WF-BATCH' }); return flow;
  },
  next(ctx, { flow, task }) {
    const { db } = ctx, x = invoice(db, valueKey(db, flow)), name = `${x.BELNR} ${x.GJAHR}`; if (task === 'TS90000032') return ask(ctx, flow, { task: 'TS90000031', text: `Check price: invoice ${name}, order ${valueOf(db, flow, 'PURCHASEORDER')}`, agents: [valueOf(db, flow, 'BUYER')] });
    if (task === 'TS90000031') return ask(ctx, flow, { task: 'TS20000704', text: `Process blocked invoice ${name}`, agents: [x.USNAM] }); finish(ctx, flow);
  },
});
method('TS20000704', (ctx, { key, call }) => call('MRBR', { belnr: key.slice(0, 10), gjahr: key.slice(10) }));

// ---------- what the people do in the two years ----------
const REASONS = ['The price is higher than last time. Please ask for another offer.', 'Too much for this quarter. Please order what is needed for the next two months.', 'Please check with the store first, there is still stock.', 'Not in the budget of this cost centre. Please reduce.', 'The delivery date is too late for this quantity.', 'Payment terms are not the ones we agreed. Please talk to the supplier again.'];
/* Waiting time. As before the whole way takes one draw of releaseDays, with the finance director two. It is shared among the codes of the strategy, so five levels do not take five times as long. */
function waitOf(h, key, s, zu) {
  const A = state(h.sys), r = A.r2, l = [1, 2, 3, 4, 5, 6, 7, 8].map(i => s['FRGC' + i]).filter(Boolean), at = zu.trim().length; if (at === 0 || !A.waits.has(key)) { const draw = () => Math.ceil(r.quantile(releaseDays)); let days = A.quick.has(key) ? 1 : draw() + (l.includes('FD') ? draw() : 0); if (l.length === 1 && l[0] === 'CC') days = Math.round(days * 0.4); const w = l.map(() => 0); while (days-- > 0) w[r.int(0, l.length - 1)]++; A.waits.set(key, w); }
  return A.waits.get(key)[at] ?? 0;
}
const goneForGood = (h, u, d) => !canAct(h, u, d) && !canAct(h, u, addDays(d, 25)) && !canAct(h, u, addDays(d, 60));
// Who releases when the workflow found nobody or names somebody who left: the person who really has the job. No inbox, so the transaction itself.
const really = (h, code, bukrs) => { const { sys } = h, P = sys.approvals.people; return code === 'PH' ? sys.users.plantHead[bukrs] ?? P.PH : P[code] ?? P.PH; };
react(REL, (h, x) => {
  const { sys } = h, { db } = sys, A = state(sys), r = A.r2, ko = db.one('EKKO', { EBELN: x.key }), s = db.one('T16FS', { FRGGR: ko.FRGGR, FRGSX: ko.FRGSX }), code = codeOf(db, x.id), agents = who(db, x.id, x.date).agents, list = { K: 'ME35K', L: 'ME35L' }[ko.BSTYP] ?? ''; let wait = waitOf(h, x.key, s, ko.FRGZU); if (A.hands.has(x.key)) return;
  if (!agents.length || agents.every(a => goneForGood(h, a, x.date))) { const go = (e, n = 0) => { const k = db.one('EKKO', { EBELN: x.key }); if (k.FRGRL !== 'X' || k.PROCSTAT === '08' || !stillItem(db, x)) return; const u = really(h, code, ko.BUKRS); if (n < 60 && !canAct(h, u, e.date)) return h.plan(e, 1, f => go(f, n + 1)); h.run(e, sys.allowed(u, list) ? list : 'ME29N', u, { ebeln: x.key, frgco: code }); }; return h.plan({ date: x.date, time: x.time }, wait, go); }
  if (!A.quick.has(x.key) && r.chance(0.018)) wait += r.int(8, 15); if (A.ignored.has(x.key)) return; // lies in the inbox until somebody else gets it
  plan(h, x.id, (e, actor) => {
    if (A.hands.has(x.key) || A.ignored.has(x.key)) return; const { ERNAM } = ko, round = A.rounds.get(x.key) ?? 1, force = A.force.get(x.key + code); if (force) actor = { user: force, as: actor.user };
    if ((A.mustRefuse.has(x.key) && round === 1) || A.may.has(x.key) && round < 4 && r.chance(round > 1 ? 0.15 : 0.11) && !db.count('EKBE', { EBELN: x.key })) { const y = h.run(e, 'SBWP', actor.user, { item: x.id, how: 'reject', text: r.pick(REASONS) }); if (y.ok) { A.rounds.set(x.key, round + 1); A.refusals = (A.refusals ?? 0) + 1; } return; }
    const byList = !list && !force && !actor.as && sys.office && +x.key % 5 === 0 && sys.allowed(actor.user, 'ME28'), direct = !force && !actor.as && r.chance(0.12); // some go to the release transaction by habit, and the item disappears by itself
    const y = byList ? h.run(e, 'ME28', actor.user, { documents: [x.key], ebeln: x.key, frgco: code }) : direct ? h.run(e, sys.allowed(actor.user, list) ? list : 'ME29N', actor.user, { ebeln: x.key, frgco: code }) : h.run(e, 'SBWP', actor.user, { item: x.id, how: 'approve' }); if (!y.ok) h.plan(e, 1, f => stillItem(db, x) && h.run(f, 'ME29N', really(h, code, ko.BUKRS), { ebeln: x.key, frgco: code }));
  }, { wait });
});
const stillItem = (db, x) => openItems(db, { objtype: x.objtype, key: x.key }).some(w => w.WI_ID === x.id);
for (const task of ['TS90000034', 'TS00007986']) react(task, (h, x) => {
  const { sys } = h, { db } = sys, A = state(sys), r = A.r2, banfn = x.key.slice(0, 10), code = codeOf(db, x.id), t = sys.handlers.ME55 && x.key.length > 10 && +banfn % 4 === 0 ? (+banfn % 8 ? 'ME54' : 'ME55') : '', bnfpo = x.key.slice(10) || 10, wait = code === 'DH' ? r.int(0, 3) : r.int(0, 1);
  plan(h, x.id, (e, actor) => { const round = A.rounds.get(banfn) ?? 1; if (A.may.has(banfn) && round < 4 && (A.mustRefuse.has(banfn) && round === 1 || r.chance(0.1))) { if (h.run(e, 'SBWP', actor.user, { item: x.id, how: 'reject', text: r.pick(REASONS) }).ok) A.rounds.set(banfn, round + 1); return; }
    if (t && !actor.as && code === 'DH' && sys.allowed(actor.user, t)) h.run(e, t, actor.user, { banfn, bnfpo, frgco: code, items: [{ banfn, bnfpo }] }); else if (!h.run(e, 'SBWP', actor.user, { item: x.id, how: 'approve' }).ok) h.plan(e, 1, f => stillItem(db, x) && h.run(f, 'ME54N', really(h, code, '1000'), { banfn, bnfpo, frgco: code })); }, { wait });
});
// The buyer gets a refused order back: fewer, cheaper, or not at all. Then the release starts again.
react(REFUSED, (h, x) => plan(h, x.id, (e, actor) => {
  const { sys } = h, { db } = sys, A = state(sys), r = A.r2, again = A.reenter.get(x.key); if (again) return again(e, actor, x); const items = db.select('EKPO', { EBELN: x.key, LOEKZ: '' }, { order: 'EBELP' }), what = r.weighted([['less', 5], ['price', 4], ['none', A.may.get(x.key) === 'keep' ? 0 : 2]]);
  const whole = p => ['ST', 'EA', 'PC', 'NOS', 'LE', 'SET'].includes(p.MEINS), f = r.pick([0.5, 0.6, 0.75, 0.8]), cheaper = r.pick([0.93, 0.95, 0.96, 0.97]);
  h.run(e, 'SBWP', actor.user, { item: x.id, how: 'done', items: items.map(p => what === 'none' ? { ebelp: p.EBELP, loekz: 'L' } : what === 'less' && p.MENGE > 1 ? { ebelp: p.EBELP, menge: whole(p) ? Math.max(1, Math.round(p.MENGE * f)) : Math.max(1, Math.round(p.MENGE * f * 10) / 10) } : { ebelp: p.EBELP, netpr: Math.max(0.01, r2(p.NETPR * cheaper)) }) });
}, { wait: state(h.sys).r2.int(0, 3) }));
react('TS90000035', (h, x) => plan(h, x.id, (e, actor) => {
  const { sys } = h, { db } = sys, r = state(sys).r2, b = db.select('EBAN', { BANFN: x.key.slice(0, 10), LOEKZ: '', ...(x.key.length > 10 && { BNFPO: x.key.slice(10) }) }, { order: 'BNFPO' }), f = r.pick([0.7, 0.8, 0.9]), drop = b.length > 1 && r.chance(0.5) ? b.at(-1).BNFPO : null, k = r.chance(0.12);
  h.run(e, 'SBWP', actor.user, { item: x.id, how: 'done', items: b.map(i => k || i.BNFPO === drop ? { bnfpo: i.BNFPO, loekz: true } : { bnfpo: i.BNFPO, preis: r2(i.PREIS * f) }) });
}, { wait: state(h.sys).r2.int(0, 4) }));
// Not everybody confirms that a release was effected.
const care = (A, u) => { if (!A.care.has(u)) A.care.set(u, A.r2.weighted([[0.98, 5], [0.9, 3], [0.55, 1]])); return A.care.get(u); };
for (const task of [DONE, 'TS00008018']) react(task, (h, x) => { const A = state(h.sys), r = A.r2, u = who(h.sys.db, x.id, x.date).agents[0]; if (r.chance(care(A, u))) plan(h, x.id, (e, actor) => actor.as || h.run(e, 'SBWP', actor.user, { item: x.id }), { wait: r.weighted([[0, 5], [1, 4], [2, 2], [5, 1], [12, 1]]) }); });
react('TS90000031', (h, x) => { const { db } = h.sys, A = state(h.sys), r = A.r2, u = who(db, x.id, x.date).agents[0]; if (r.chance(Math.max(0.5, care(A, u)))) plan(h, x.id, (e, actor) => { if (!actor.as && db.count('RBKP_BLOCKED', { BELNR: x.key.slice(0, 10), GJAHR: x.key.slice(10) })) h.run(e, 'SBWP', actor.user, { item: x.id }); }, { wait: r.int(0, 9) }); });

/* Those who wait for a release. wait(e, po, then): then(e) runs when the order is free. A deleted order never gets there. What was changed on the way is written back into po.items.
   waitRequest does the same for a requisition. pay: somebody in accounts payable releases a blocked bill, from the inbox when the item is there. */
export function begin(h) {
  const { sys, q } = h, { db } = sys, A = state(sys), W = new Map(), P = new Map(); Object.assign(A, { waits: new Map(), rounds: new Map(), care: new Map(), quick: new Set(), hands: new Set(), ignored: new Set(), may: new Map(), mustRefuse: new Set(), force: new Map(), reenter: new Map(), priceRandom: sys.rng.fork('approvals/price') }); A.priceSince = addDays(h.c.start, A.priceRandom.int(0, 60)); A.priceLost = A.priceRandom.int(7, 10); A.priceWaits = A.priceRandom.int(3, 4);
  A.wait = (e, po, then, { quick } = {}) => { if (quick) A.quick.add(po.ebeln); if (po.items?.[0]?.ebelp && !po.calm && !quick) A.may.set(po.ebeln, A.may.get(po.ebeln) ?? true); if (po.waiting) return po.waiting.push(then); po.waiting = [then]; W.set(po.ebeln, po); };
  A.waitRequest = (e, banfn, then, { may } = {}) => { if (may) A.may.set(banfn, true); const open = db.select('EBAN', { BANFN: banfn, FRGRL: 'X', LOEKZ: '' }, { limit: 1 }).length; if (!open) return then(e); P.set(banfn, then); };
  const fire = (e, key) => {
    const po = W.get(key), k = po && db.one('EKKO', { EBELN: key }); if (!po || !k || k.FRGRL === 'X') return; W.delete(key); const all = po.waiting ?? []; po.waiting = null; po.free ||= e;
    if (po.items?.[0]?.ebelp) for (const it of po.items) { const p = db.one('EKPO', { EBELN: key, EBELP: it.ebelp }); if (!p) continue; if (p.LOEKZ) it.dead = true; else if (!it.got) Object.assign(it, { menge: p.MENGE, netpr: p.NETPR, peinh: p.PEINH || 1 }); } if (!db.count('EKPO', { EBELN: key, LOEKZ: '' })) return; for (const t of all) t(e);
  };
  // All codes that come before this one are given by the people who have them. For an order whose release somebody else plays.
  A.before = (e, ebeln, code) => { for (let n = 0; n < 8; n++) { const k = db.one('EKKO', { EBELN: ebeln }), l = openCodes(db, db.one('T16FS', { FRGGR: k.FRGGR, FRGSX: k.FRGSX }) ?? {}, k.FRGZU); if (!l.length || l.includes(code) || !h.run(e, 'ME29N', really(h, l[0], k.BUKRS), { ebeln, frgco: l[0] }).ok) return; } };
  A.free = (ctx, objtype, key) => { if (objtype.startsWith('BUS201')) { if (W.has(key)) q.push(ctx.date, ctx.time, e => fire(e, key)); } else if (P.has(key.slice(0, 10))) q.push(ctx.date, ctx.time, e => { const b = key.slice(0, 10), then = P.get(b); if (!then || db.count('EBAN', { BANFN: b, FRGRL: 'X', LOEKZ: '' })) return; P.delete(b); if (db.count('EBAN', { BANFN: b, LOEKZ: '' })) then(e); }); };
  A.raised = (item, now) => { const w = db.one('SWWWIHEAD', { WI_ID: item }), o = db.select('SWW_CONTOB', { WI_ID: item }, { limit: 1, order: 'TAB_INDEX' })[0]; if (![REL, 'TS90000034', 'TS00007986'].includes(w.WI_RH_TASK) || A.ignored.has(o.OBJKEY) || A.hands.has(o.OBJKEY)) return; plan(h, item, (e, actor) => h.run(e, 'SBWP', actor.user, { item, how: 'approve' }), { from: now, wait: A.r2.int(0, 2) }); };
  A.pay = (e, user, inv) => {
    const x = openItems(db, { objtype: 'BUS2081', key: inv.belnr + inv.gjahr }).find(w => w.WI_RH_TASK === 'TS20000704'); if (!x || !canAct(h, user, e.date)) return h.run(e, 'MRBR', user, inv); const { agents } = who(db, x.WI_ID, e.date);
    if (!agents.includes(user)) { if (!canAct(h, agents[0], e.date) || !h.run(e, 'SBWP', agents[0], { item: x.WI_ID, forward: user }).ok) return h.run(e, 'MRBR', user, inv); } return h.run(e, 'SBWP', user, { item: x.WI_ID });
  };
}
