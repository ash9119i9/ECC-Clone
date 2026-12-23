// How a project is set up, step by step: structure, plan, budget, networks, order, release. Used for the projects of the two years and for those that had begun before.
import { addDays, pad, r2, sum } from '../../core/util.js';
import { CUSTOMER, ORDER } from './settings.js';
import { fy } from './schedule.js';

/* Returns [wait in days, transaction, user, parameters, what to keep of the result]. Parameters are worked out when the step runs. */
export function steps(s, own, U) {
  const { p } = s, who = own.people, man = p.head, control = U.projco[0], id = k => s.id(k), site = p.site_, ref = p.ref = { nets: {}, mlst: [] };
  const budget = () => { const second = s.wbs.filter(w => w.up === p.pspid), of = w => Object.keys(s.plan).filter(k => id(k).startsWith(w.posid)), years = w => { const y = {}; for (const k of of(w)) for (const [a, v] of Object.entries(s.spread(k, s.plan[k] * 1.04))) y[a] = r2((y[a] || 0) + Math.round(v / 1000) * 1000); return y; }, items = second.map(w => ({ projk: w.posid, years: years(w) })), top = {}; for (const i of items) for (const [y, v] of Object.entries(i.years)) top[y] = r2((top[y] || 0) + v); const last = Object.keys(top).sort().at(-1); top[last] = r2(top[last] + Math.round(s.cost * 0.05 / 1000) * 1000); return { text: 'Original budget', items: [{ projk: p.pspid, years: top }, ...items] }; };
  const network = (key, head, text, start, list, by = man) => [0, 'CN21', by, () => ({ projk: id(head), text, start, ops: list.map(o => ({ text: o.text, days: Math.max(2, o.days), hours: o.hours, steus: o.steus, sakto: o.sakto, arbid: own.arbid, persons: o.hours > 300 ? 3 : 2, cost: o.steus ? Math.round(sum(s.buy.filter(b => b.key === o.key && b.op !== undefined), b => b.value)) : 0, projk: id(o.key || head), after: o.after })), milestones: s.milestones.filter(m => m.net === key).map(m => ({ op: m.op, text: m.text, pct: m.pct, bill: true, usage: '00010' })) }), r => { ref.nets[key] = r; s.milestones.filter(m => m.net === key).forEach((m, i) => { m.mlst = r.milestones[i]; }); }];
  return [
    [0, 'CJ20N', man, () => ({ pspid: p.pspid, text: p.text, profile: CUSTOMER, vernr: who[man], astnr: '1', start: p.start, end: s.planEnd, spsnr: own.standard, mask: 'XX-00000-00-00-00', wbs: s.wbs.map(w => w.vernr === undefined && w.posid.startsWith(id('04')) ? { ...w, vernr: who[site] } : w) }), r => { ref.top = r.wbs[p.pspid]; ref.wbs = r.wbs; }],
    [1, 'CJ40', control, () => ({ text: 'Cost plan of the offer', items: Object.keys(s.plan).map(k => ({ projk: id(k), years: s.spread(k, s.plan[k]) })) })], [2, 'CJ30', control, budget],
    network('design', '01', 'Engineering', p.start, s.ops.design), network('site', '04', 'Work at site', s.at(0.22), s.ops.site),
    [3, 'VA01', U.salesrep[p.seed % U.salesrep.length], e => ({ auart: ORDER, vkorg: '1000', vtweg: '20', kunnr: p.k.kunnr, bstnk: `WO/${p.start.slice(2, 4)}/${pad(1000 + p.seed * 37, 4)}`, bstdk: p.start, vdatu: s.planEnd, text: p.text, items: [{ matnr: own.matnr, menge: 1, netpr: p.value, text: p.text, werks: '1010' }],
      project: { projk: p.pspid, plan: [{ pct: Math.round(p.advance * 100), down: true, date: addDays(e.date, 14) }, ...s.milestones.map(m => ({ pct: m.pct, mlst: m.mlst, date: planned(s, m) }))] } }), r => { ref.vbeln = r.vbeln; }],
    [2, 'CJ20N', man, () => ({ pspid: p.pspid, do: 'release' })],
  ];
}
const planned = (s, m) => m.net === 'design' ? s.at(0.25) : s.at(s.ops.site[m.op].b);
export { fy };
