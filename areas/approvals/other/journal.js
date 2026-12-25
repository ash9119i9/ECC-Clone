/* Release of parked documents (FI). T001-WFVAR gives the variant of a company; without one nothing is released. VBWF01 says from which amount, VBWF05 which path for document type and release group (LFB1-FRGRP), VBWF06 how many levels for an amount, VBWF09 who (linked objects in HRP1001).
   A document that needs a release carries VBKPF-XWFFR, after the last level XFRGE with day and user. FBV0 refuses it before that. A change of a field in VBWF04 takes the release back and it starts again.
   Workflows: WS10000051 when a release is needed, otherwise WS00400004 (somebody completes the document), both started by the event FIPP CREATED. */
import { addDays, pad, r2, sum } from '../../../core/util.js';
import { hooks } from '../../../modules/fi-post.js';
import * as W from '../engine.js';
import { EXTERNAL, PATHS, objectOf, text } from './settings.js';

export const REL = 'WS10000051', COMPLETE = 'WS00400004', ASK = 'TS90000041', CHANGE = 'TS90000042', PLAIN = 'TS00407848';
const idOf = k => k.AUSBK + k.BELNR + k.GJAHR, keyOf = o => ({ AUSBK: o.slice(0, 4), BELNR: o.slice(4, 14), GJAHR: o.slice(14, 18) }), docOf = k => ({ bukrs: k.AUSBK, belnr: k.BELNR, gjahr: k.GJAHR }), label = k => `${k.AUSBK} ${k.BELNR} ${k.GJAHR}`, money = v => Math.round(v).toLocaleString('en-US');
export function amountOf(db, k) { const s = db.select('VBSEGS', k, { fields: ['SHKZG', 'DMBTR'] }), [v] = db.select('VBSEGK', k, { fields: ['DMBTR'] }); return v ? v.DMBTR : r2(sum(s.filter(x => x.SHKZG === 'S'), x => x.DMBTR)); }
// What the settings ask for: { variant, path, levels } or null
export function needs(ctx, { bukrs, blart, lifnr, amount }) {
  const { db } = ctx, WFVAR = db.one('T001', { BUKRS: bukrs })?.WFVAR; if (!WFVAR) return null; const v = db.one('VBWF01', { WFVAR }) || ctx.error('FP', '124', `Workflow variant ${WFVAR} does not exist`); if (!v.XWFBU || amount < v.HWBWF) return null;
  const FRGRP = lifnr ? db.one('LFB1', { LIFNR: lifnr, BUKRS: bukrs })?.FRGRP || '' : '', p = db.one('VBWF05', { WFVAR, BLART: blart, FRGRP }); if (!p?.FRWEG) return null;
  const step = db.select('VBWF06', { WFVAR, FRWEG: p.FRWEG }, { order: 'HWBIS' }).find(x => +x.HWBIS >= amount); return step ? { variant: WFVAR, path: p.FRWEG, levels: +step.SUBN1_LVL } : null;
}
// The users who release on a level: the positions linked to the line of VBWF09 with the first amount that is large enough. The one who parked never releases (VBWF01-XERRL is empty).
export function agents(db, { variant, path, level, amount, not }, date) {
  const x = db.select('VBWF09', { WFVAR: variant, FRWEG: path, STUFE: pad(level, 2) }, { order: 'HWBIS' }).find(y => +y.HWBIS >= amount); if (!x) return [];
  const seats = W.rows(db, "SELECT OBJID o FROM HRP1001 WHERE MANDT=? AND OTYPE='S' AND SCLAS=? AND SOBID=? AND BEGDA<=? AND ENDDA>=? ORDER BY 1", db.mandt, EXTERNAL, objectOf(x), date, date).map(y => y.o), out = seats.flatMap(s => W.holders(db, s, date)), list = out.filter(u => u !== not);
  return list.length ? list : out.map(u => W.superior(db, u, date)?.user).filter(u => u && u !== not);
}
const flowsOf = (db, o) => W.rows(db, "SELECT i.WI_ID w, i.TOP_TASK t FROM SWW_CONTOB o JOIN SWWWIHEAD i ON i.CLIENT=o.CLIENT AND i.WI_ID=o.WI_ID WHERE o.CLIENT=? AND o.OBJKEY=? AND o.OBJTYPE='FIPP' AND i.WI_TYPE='F' AND i.WI_STAT='STARTED' ORDER BY 1", db.mandt, o);
const header = (db, k) => db.one('VBKPF', { ...k, BUKRS: k.AUSBK }), logged = (ctx, k, set) => ctx.updateLogged('BELEGV', ctx.db.mandt + idOf(k), 'VBKPF', { ...k, BUKRS: k.AUSBK }, set);

// A document was parked (changed: FBV2 changed it)
hooks.parked.push((ctx, key, changed) => {
  const { db } = ctx, h = header(db, key), o = idOf(key); if (!h) return; const [v] = db.select('VBSEGK', key), amount = amountOf(db, key), n = needs(ctx, { bukrs: key.AUSBK, blart: h.BLART, lifnr: v?.LIFNR, amount }), K = { ...key, BUKRS: key.AUSBK };
  if (changed) {
    db.update('VBKPF', K, { UPDDT: ctx.date, UPDTM: ctx.time, USUPD: ctx.user }); const reset = resets(ctx); if (!reset || (!h.XWFFR && !n)) return;
    if (h.XFRGE) logged(ctx, key, { XFRGE: '', RELDT: '', RELTM: '', USREL: '' }); for (const x of W.openItems(db, { objtype: 'FIPP', key: o })) if (x.WI_RH_TASK === CHANGE) W.decide(ctx, x.WI_ID, { how: 'done', user: ctx.user, event: true, data: { changed: true } }); for (const f of flowsOf(db, o)) W.cancel(ctx, f.w, 'event', ctx.user);
  }
  db.update('VBKPF', K, n ? { XWFFR: 'X', XPRFG: 'X', FRWEG: n.path, SUBN1_LVL: n.levels, FRATH: amount, USCMP: ctx.user } : { XWFFR: '', FRWEG: '', SUBN1_LVL: 0, FRATH: 0 });
  if (flowsOf(db, o).length) return; ctx.raise('FIPP', o, 'CREATED', { program: 'SAPLFVFB' });
});
// Does this change touch a field that VBWF04 names? The parked lines have the account in SAKNR, the settings speak of BSEG-HKONT.
function resets(ctx) { const F = { S: new Set(ctx.db.select('VBWF04', { KOART: 'S' }).filter(x => x.XUNVL).map(x => x.FNWFN.split('-')[1])), K: new Set(ctx.db.select('VBWF04', { KOART: 'K' }).filter(x => x.XUNVL).map(x => x.FNWFN.split('-')[1])) }; return ctx.changes.some(c => c.objectclas === 'BELEGV' && c.changes.some(x => (x.tab === 'VBSEGS' && F.S.has(x.field === 'SAKNR' ? 'HKONT' : x.field)) || (x.tab === 'VBSEGK' && F.K.has(x.field)))); }
hooks.unpark.push((ctx, h) => { if (h.XWFFR && !h.XFRGE) ctx.error('FP', '190', 'Function cannot be executed for documents that have not been released'); });
hooks.parkedEnd.push((ctx, key, how) => { for (const f of flowsOf(ctx.db, idOf(key))) if (how === 'POSTED') { for (const x of W.openItems(ctx.db, { objtype: 'FIPP', key: idOf(key) })) W.decide(ctx, x.WI_ID, { how: 'done', user: ctx.user, event: true }); W.finish(ctx, f.w); } else W.cancel(ctx, f.w, 'event', ctx.user); });

const start = (ctx, wf, key, x) => { const h = header(ctx.db, keyOf(key)); return [W.start(ctx, { wf, objtype: 'FIPP', key, event: true, initiator: h.USNAM, ...x }), h]; };
function level(ctx, flow, key, n) {
  const { db } = ctx, k = keyOf(key), h = header(db, k), amount = amountOf(db, k), variant = db.one('T001', { BUKRS: k.AUSBK }).WFVAR, not = h.USUPD || h.USNAM;
  return W.ask(ctx, flow, { task: ASK, text: `${text(ASK)} ${label(k)}, ${money(amount)} ${h.HWAER}, level ${n} of ${+h.SUBN1_LVL}`, agents: agents(db, { variant, path: h.FRWEG, level: n, amount, not }, ctx.date), container: { RELEASE_LEVEL: pad(n, 2) } });
}
W.define(REL, {
  begin(ctx, { key }) { const h = header(ctx.db, keyOf(key)); if (!h?.XWFFR) return; const [flow] = start(ctx, REL, key, { text: `Release of parked document ${label(keyOf(key))}`, container: { APPROVAL_PATH: h.FRWEG, LEVELS: h.SUBN1_LVL } }); level(ctx, flow, key, 1); return flow; },
  next(ctx, { flow, item, task, how, data }) {
    const { db } = ctx, { key } = W.objectOf(db, flow), k = keyOf(key), h = header(db, k); if (!h) return; if (task === CHANGE) return void (data?.changed ? W.finish(ctx, flow) : level(ctx, flow, key, 1)); // nothing changed that takes the release back: it is asked for again
    if (how === 'reject') return void W.ask(ctx, flow, { task: CHANGE, text: `${text(CHANGE)} ${label(k)}`, agents: [h.USUPD || h.USNAM] }); if (how !== 'approve') return;
    const n = +W.valueOf(db, item, 'RELEASE_LEVEL'); if (n < +h.SUBN1_LVL) return void level(ctx, flow, key, n + 1);
    logged(ctx, k, { XFRGE: 'X', RELDT: ctx.date, RELTM: ctx.time, USREL: ctx.user }); W.finish(ctx, flow); ctx.raise('FIPP', key, 'RELEASED', { program: 'SAPLFVFB' }); ctx.sys.other?.done?.(ctx, key);
  },
});
W.define(COMPLETE, { begin(ctx, { key }) { const h = header(ctx.db, keyOf(key)); if (!h || h.XWFFR) return; const t = `Complete parked document ${label(keyOf(key))}`, [flow] = start(ctx, COMPLETE, key, { text: t }); W.ask(ctx, flow, { task: PLAIN, text: t, agents: [h.USNAM, ...W.usersOf(ctx.db, 'AG', 'Z_FI_GL_PERIODIC', ctx.date).filter(u => ctx.db.one('USR02', { BNAME: u })?.USTYP === 'A')].slice(0, 3) }); return flow; }, next() {} });

// ---------- the two years ----------
const TEXTS = { '0000417000': ['Reclass external services', 'Correction external services'], '0000418000': ['Site works to right centre', 'Correction site works'], '0000471000': ['Electricity shares by meter', 'Correction electricity'], '0000474050': ['Freight outward to right centre', 'Correction freight'], '0000451000': ['Repairs to right cost centre', 'Reclass repairs'], '0000478000': ['Audit fee shares', 'Reclass legal fees'], '0000477000': ['Trade fair shares', 'Reclass advertising'] };
const WHY = ['Cost centre is wrong, please check', 'Paper with the calculation is missing', 'Amount does not agree with the list', 'Belongs to last month, please explain in the text', 'Please split by meter reading first'];
export function history(h) {
  const { sys, U, last } = h, { db } = sys, r = h.rng.fork('journal'), O = sys.other, waiting = new Map(), run = (e, t, u, p) => sys.run(t, { user: u, date: e.date, time: e.time }, p), wait = () => r.weighted([[0, 8], [1, 6], [2, 2.5], [3, 1], [6, 0.35]]);
  // Posts at once, or as soon as the last level has released. fn(e) posts.
  O.released = (e, doc, fn) => { const k = { AUSBK: doc.bukrs, BELNR: doc.belnr, GJAHR: doc.gjahr }, v = header(db, k); if (!v?.XWFFR || v.XFRGE) return fn(e); const o = idOf(k); waiting.set(o, fn); };
  O.done = (ctx, o) => { const fn = waiting.get(o); waiting.delete(o); if (fn) h.q.push(ctx.date, h.later(ctx.time), fn); };
  const tries = new Map(), special = O.special = new Map(); // special: document -> what its people do with it, from problems.js
  const smooth = new Set(); // released without a question: O.smooth is set while such a document is parked
  W.react(ASK, (_, x) => { if (O.next) special.set(x.key, O.next); if (O.smooth) smooth.add(x.key); if (special.get(x.key)?.ask) return special.get(x.key).ask(x); W.plan(h, x.id, (e, a) => { const no = !smooth.has(x.key) && (tries.get(x.key) || 0) < 2 && r.chance(tries.has(x.key) ? 0.12 : 0.1); if (no) tries.set(x.key, (tries.get(x.key) || 0) + 1); h.run(e, 'SBWP', a.user, { item: x.id, how: no ? 'reject' : 'approve', ...(no && { text: r.pick(WHY) }) }); }, { wait: smooth.has(x.key) ? 0 : wait() }); });
  // The refused document: another cost centre, sometimes a smaller amount, or it is thrown away. The change starts the release again.
  W.react(CHANGE, (_, x) => { if (special.get(x.key)?.change) return special.get(x.key).change(x); W.plan(h, x.id, (e, a) => {
    const k = keyOf(x.key), v = header(db, k); if (!v) return; if (!sys.handlers.FBV2) return sys.run('SBWP', { user: a.user, date: e.date, time: e.time }, { item: x.id, how: 'done' }); /* a build without areas/office */ const p = docOf(k), s = db.select('VBSEGS', k, { order: 'BZKEY' }), gl = !db.count('VBSEGK', k), who = sys.allowed(a.user, 'FBV2') ? a.user : U.accountant; if (gl && r.chance(0.12)) { waiting.delete(x.key); return run(e, 'FBV2', who, { ...p, delete: true }); }
    const other = centres(k.AUSBK, s[0].KOSTL), line = s.find(y => y.SHKZG === 'S'), less = gl && r.chance(0.35) ? Math.round(line.WRBTR * (0.8 + r.next() * 0.15) / 100) * 100 : 0;
    const items = less ? s.map(y => ({ buzei: y.BZKEY, wrbtr: less, sgtxt: `${y.SGTXT}, corrected`.slice(0, 50) })) : [{ buzei: line.BZKEY, ...(line.KOSTL && other && { kostl: other }), sgtxt: `${line.SGTXT}, corrected`.slice(0, 50) }]; const y = run(e, 'FBV2', who, { ...p, items });
    if (y.ok && !W.rows(db, "SELECT 1 FROM SWWWIHEAD WHERE WI_ID=? AND WI_STAT IN ('COMPLETED','CANCELLED')", x.id).length) sys.run('SBWP', { user: a.user, date: e.date, time: e.time }, { item: x.id, how: 'done' });
  }, { wait: r.weighted([[0, 5], [1, 4], [3, 1]]) }); });
  // Cost centres that are open today, and stay so as far as the master data say
  const centres = (bukrs, not) => { const l = O.centres(bukrs).filter(k => k !== not); return l.length ? r.pick(l) : undefined; };
  const small = new Set((sys.group?.plants || []).flatMap(p => Object.values(p.kostl || {}).flat())); // the centres of the large company's new plants are too small for these amounts
  O.centres = bukrs => W.rows(db, "SELECT DISTINCT KOSTL k FROM CSKS WHERE MANDT=? AND KOKRS='1000' AND BUKRS=? AND BKZKP='' AND DATAB<=? AND DATBI='99991231' ORDER BY 1", db.mandt, bukrs, sys.now).map(x => x.k).filter(k => !sys.master.controlling?.idle.some(x => x.kostl === k) && !sys.chains?.centres?.has(k) && !small.has(k)); // nothing is moved to or from a centre without costs
  /* Journal entries between cost centres: the same account on both sides, so neither profit nor stock changes. About two a week, more at the end of a month, most around the first limits, a few in the millions. */
  O.entry = (e, user, { bukrs = '1000', amount, hkont, sgtxt, from, to, tcode = 'FV50', ...more }) => { const a = from ?? centres(bukrs), b = to ?? centres(bukrs, a); if (!a || !b) return { ok: false, message: 'no cost centre' }; return h.run(e, tcode, user, { bukrs, budat: e.date, bldat: e.date, text: sgtxt, items: [{ hkont, kostl: a, shkzg: 'S', wrbtr: amount }, { hkont, kostl: b, shkzg: 'H', wrbtr: amount }], ...more }); };
  O.accounts = Object.keys(TEXTS).filter(k => ['1000', '2000'].every(b => db.count('SKB1', { BUKRS: b, SAKNR: k })) && db.count('CSKB', { KSTAR: k })); if (!O.accounts.length) return;
  O.post = (e, d) => { const v = header(db, { AUSBK: d.bukrs, BELNR: d.belnr, GJAHR: d.gjahr }); if (!v) return; const sameMonth = v.BUDAT.slice(0, 6) === e.date.slice(0, 6); h.run(e, 'FBV0', r.pick([U.controller, U.accountant]), { ...d, ...(!sameMonth && e.date.slice(4, 6) !== '04' && { budat: e.date }) }); };
  const one = e => {
    const bukrs = r.weighted([['1000', 7], ['2000', 3]]), up = sys.release?.[bukrs]; if (!up) return; const top = up.at(-1), amount = Math.round(r.quantile([[0, up[0] * 0.25], [0.3, up[0]], [0.62, up[1]], [0.84, up[2]], [0.96, top], [1, top * 1.6]]) / 100) * 100 + r.weighted([[0, 4], [50, 1], [75, 1]]), hkont = r.pick(O.accounts), t = r.pick(TEXTS[hkont]);
    const x = O.entry(e, U.accountant, { bukrs, amount, hkont, sgtxt: t }); if (!x.ok) return; O.released(e, x.result, f => h.plan(f, r.int(0, 2), g => O.post(g, x.result)));
  };
  for (let d = h.c.start; d <= last; d = addDays(d, 1)) if (!h.off(d) && r.chance(+d.slice(6) > 24 || +d.slice(6) < 4 ? 0.65 : 0.26)) h.q.push(d, h.clock(), one);
}
export { idOf, keyOf, docOf, header, TEXTS, PATHS };
