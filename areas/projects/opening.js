// Projects that were running, or finished and not closed, on the evening before the two years. Their documents are archived; the structure, the totals and the open items are there.
import { Ctx } from '../../core/system.js';
import { ACC } from '../../setup/company.js';
import { addDays, daysBetween, pad, r2, sum } from '../../core/util.js';
import { activityObject } from '../co.js';
import { range } from '../kit.js';
import { costTotals } from '../../modules/fi-post.js';
import { ACTIVITY, BUKRS, PS, RATE, RETENTION } from './settings.js';
import { fy, story } from './schedule.js';
import { steps } from './begin.js';
import { objectsOf, refresh, wholeOf } from './totals.js';
import { money, programme } from './invest-history.js';
import { KKA2 as analyse, onAccount, segment } from './results.js';

export const TRAVEL = '0000474100';
export function opening(sys, c) {
  const own = sys.master.projects; if (!own?.list) return; const { db } = sys, eve = addDays(c.start, -1), U = sys.users.by, must = (t, user, date, p, time = '110000') => { const r = sys.run(t, { user, date, time }, p); if (!r.ok) throw new Error(`Opening of projects: ${t} ${r.message}`); return r.result; };
  for (const [o, to] of [['CO_ABRECHN', '0999999999'], ['AUFPL', '9999999999'], ['RUECK', '9999999999']]) if (!db.count('NRIV', { OBJECT: o })) range(sys, o, '01', '0000000001', to); // these come with controlling and production, when they are part of the build
  own.stories = own.list.map(p => story(c.seed, p, own.titles)); const r = sys.rng.fork('area/projects/opening'), ctx = { db, date: eve, time: '200000', user: sys.users.batch, tcode: 'CJEN', fiscal: (b, d) => ({ gjahr: fy(d), monat: pad((+d.slice(4, 6) + 8) % 12 + 1, 2) }) }; let debt = 0;
  // An old order has a lower number than the orders of today
  const series = { OBJECT: 'RV_BELEG', SUBOBJECT: '', NRRANGENR: '01', TOYEAR: '0000' }, older = (day, fn) => { const { NRLEVEL } = db.one('NRIV', series); db.update('NRIV', series, { NRLEVEL: pad(Number(NRLEVEL) - daysBetween(day, c.start) * 21, 20) }); const res = fn(); db.update('NRIV', series, { NRLEVEL }); return res; };
  for (const s of own.stories.filter(s => s.p.start < c.start)) {
    const { p } = s, old = d => d && d < c.start; let day = p.start; for (const [wait, t, user, params, keep] of steps(s, own, U)) { day = addDays(day, wait); const res = t === 'VA01' ? older(day, () => must(t, user, day, params({ date: day }))) : must(t, user, day, params({ date: day })); keep?.(res); } p.begun = true;
    // ---- Work done: totals of costs by month, without documents
    const add = (tab, o, kstar, vrgng, d, v, more = {}, qty = 0) => { const f = ctx.fiscal(BUKRS, d), x = r2(v); costTotals(ctx, tab, { OBJNR: o, GJAHR: f.gjahr, WRTTP: '04', KSTAR: kstar, VRGNG: vrgng, ...more, BEKNZ: more.BEKNZ || (x < 0 ? 'H' : 'S'), TWAER: 'INR' }, pad(f.monat, 3), { WTG: x, WOG: x, WKG: x, ...(qty && { MEG: qty }) }); }, el = k => 'PR' + p.ref.wbs[s.id(k)], act = (net, i) => 'NV' + p.ref.nets[net].aufpl + p.ref.nets[net].ops[i];
    for (const h of s.hours.filter(h => old(h.date))) { add('COSS', act(h.net, h.op), PS.hours, 'RKL', h.date, h.hours * RATE[fy(h.date)], { PAROB: activityObject(own.kostl, ACTIVITY) }, h.hours); const k = { AUFPL: p.ref.nets[h.net].aufpl, APLZL: p.ref.nets[h.net].ops[h.op] }; db.update('AFVV', k, { ISMNW: r2(db.one('AFVV', k).ISMNW + h.hours), ISDD: db.one('AFVV', k).ISDD === '00000000' ? h.date : db.one('AFVV', k).ISDD }); if (h.final) must('CN25', p.site_, h.date, { aufnr: p.ref.nets[h.net].aufnr, vornr: pad((h.op + 1) * 10, 4), final: true, text: 'Finished' }, '160000'); h.done = true; }
    for (const b of s.buy) for (const x of b.parts.filter(x => old(x.date))) { add('COSP', b.op === undefined ? el(b.key) : act('site', b.op), b.service ? PS.works : PS.equipment, 'COIN', x.date, b.value * x.share); x.done = true; }
    for (const x of s.travel.filter(x => old(x.date))) { add('COSP', el('05'), TRAVEL, 'COIN', x.date, x.value); x.done = true; } if (old(s.goods?.date)) { add('COSP', el('02-01'), ACC.rawUse, 'COIN', s.goods.date, s.goods.value); s.goods.done = true; } if (old(s.special?.order)) { add('COSP', el('02-01'), ACC.rawUse, 'COIN', old(s.special.issue) ? s.special.issue : eve, s.special.value); s.special.done = true; }
    // ---- Milestones reached so far were invoiced and paid, except for the retention money
    const plan = db.select('FPLT', { FPLNR: db.select('FPLA', { VBELN: p.ref.vbeln })[0].FPLNR }, { order: 'FPLTR' }), done = s.milestones.filter(m => old(db.select('MLST', { MLST_ZAEHL: m.mlst })[0].LST_ACTDT) && db.select('MLST', { MLST_ZAEHL: m.mlst })[0].LST_ACTDT !== '00000000'); let kept = 0;
    db.update('FPLT', { FPLNR: plan[0].FPLNR, FPLTR: plan[0].FPLTR }, { FKSAF: 'C', FAKSP: '', FKDAT: addDays(p.start, 20) });
    for (const m of done) { const l = plan.find(x => x.MLSTN === m.mlst), on = db.one('FPLT', { FPLNR: l.FPLNR, FPLTR: l.FPLTR }).FKDAT; db.update('FPLT', { FPLNR: l.FPLNR, FPLTR: l.FPLTR }, { FKSAF: 'C' }); add('COSP', 'PR' + p.ref.top, PS.revenue, 'COIN', on, -l.FAKWR); kept = r2(kept + l.FAKWR); m.done = true; }
    if (done.length === s.milestones.length) { db.update('VBUP', { VBELN: p.ref.vbeln }, { FKSAA: 'C', GBSTA: 'C' }); db.update('VBUK', { VBELN: p.ref.vbeln }, { FKSAK: 'C', GBSTK: 'C' }); }
    if (kept) { const v = r2(Math.round(kept * 1.18 * p.retention)); must('F-22', sys.users.batch, addDays(eve, -r.int(20, 90)), { bukrs: BUKRS, kunnr: p.k.kunnr, bldat: eve, budat: addDays(eve, -r.int(5, 60)), xblnr: pad(8000000 + r.int(1, 99999), 10), zterm: 'Z060', zuonr: p.ref.vbeln, opening: true, items: [{ hkont: ACC.openingStock, wrbtr: v }] }, '050000'); debt = r2(debt + v); p.kept = v; }
    if (old(s.teco)) { must('CJ20N', p.head, s.teco, { pspid: p.pspid, estat: 'E0004' }); must('CJ20N', p.head, s.teco, { pspid: p.pspid, do: 'teco' }, '113000'); p.teco = s.teco; }
    // ---- The month end of November: results analysis, what went to the profit, and the balance sheet
    const all = objectsOf(db, wholeOf(db, p.ref.top)); refresh(ctx, all); const res = analyse({ ...ctx, error: (a, b, t) => { throw new Error(t); } }, { pspid: p.pspid, budat: eve }); const top = 'PR' + p.ref.top; add('COSS', top, PS.settle, 'KOAO', eve, r2(res.revenue - res.cost + res.wip - res.reserve), { PAROB: segment(new Ctx(sys, 'CJ88', sys.users.batch, eve, '200000'), db.one('PRPS', { PSPNR: p.ref.top })), BEKNZ: 'A' }); refresh(ctx, all);
    for (const [v, bs, s1] of [[res.wip, PS.wip, 1], [res.reserve, PS.reserve, -1], [res.loss, PS.loss, -1]]) if (v) must('FB50', sys.users.batch, eve, { bukrs: BUKRS, budat: eve, bldat: eve, opening: true, text: 'Project values taken over', items: [{ hkont: bs, shkzg: s1 > 0 ? 'S' : 'H', wrbtr: v, zuonr: p.pspid }, { hkont: ACC.retained, shkzg: s1 > 0 ? 'H' : 'S', wrbtr: v, zuonr: p.pspid }] }, '051000');
  }
  if (sys.master.controlling) { programme((t, x, d) => must(t, U.projco[0], d, x), own, U.projman[0], '2024', '20240404'); must('IM32', U.projco[0], '20240408', money('2024')); }
  if (debt) must('FB50', sys.users.batch, eve, { bukrs: BUKRS, budat: eve, bldat: eve, opening: true, text: 'Opening balance projects', items: [{ hkont: ACC.openingStock, shkzg: 'S', wrbtr: debt }, { hkont: ACC.retained, shkzg: 'H', wrbtr: debt }] }, '052000');
}
export { RETENTION, onAccount, sum };
