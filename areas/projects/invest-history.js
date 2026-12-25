// Own investments: programme, request, budget, orders, monthly settlement to the assets under construction, final assets. One element runs out of budget, some projects are in use and were never made assets.
import { addDays, pad, r2, sum } from '../../core/util.js';
import { INVEST } from './settings.js';
import { fy } from './schedule.js';
import { auc } from './invest.js';
import { openCommitment, projectBalance, wholeOf } from './totals.js';

const POSITIONS = [['CAPEX', 'Investments of the factory', '', 1], ['CAPEX-BLD', 'Land and buildings', 'CAPEX', 0.45], ['CAPEX-MCH', 'Machines and lines', 'CAPEX', 0.4], ['CAPEX-ENV', 'Energy and environment', 'CAPEX', 0.15]];
/* kind, text, position, first day, days, money, elements: key, text, share, suppliers, service, class of the final asset or '' for costs of the department, trouble */
const IDEAS = [
  ['hall', 'Extension of the assembly hall', 'CAPEX-BLD', '20250113', 290, [21, 30], [['01', 'Plans, permits, soil test', 0.03, 'testing', 1, ''], ['02', 'Foundation and structure', 0.62, 'civil', 1, '00001100'], ['03', 'Electrical installation', 0.2, 'panels', 0, '00001100'], ['04', 'Overhead crane 10 t', 0.15, 'machines', 0, '00002000']], 'returned'],
  ['air', 'Compressed air station', 'CAPEX-BLD', '20250414', 130, [3, 5], [['01', 'Compressors and dryer', 0.7, 'machines', 0, '00002000'], ['02', 'Pipes in the halls', 0.3, 'pipes', 0, '00002000']], 'forgotten'],
  ['line', 'Machining line with two CNC centres', 'CAPEX-MCH', '20250609', 190, [15, 24], [['01', 'CNC machining centres', 0.76, 'machines', 0, '00002000'], ['02', 'Foundation and air supply', 0.17, 'civil', 1, '00002000'], ['03', 'Training of the operators', 0.07, 'testing', 1, '']], 'refused'],
  ['bench', 'Test bench for large units', 'CAPEX-MCH', '20250901', 140, [6, 10], [['01', 'Test bench, tank and piping', 0.7, 'pipes', 0, '00002000'], ['02', 'Measuring and control system', 0.3, 'panels', 0, '00002000']], 'forgotten'],
  ['water', 'Fire water tank and ring main', 'CAPEX-BLD', '20260112', 120, [4, 6], [['01', 'Tank with foundation', 0.55, 'civil', 1, '00001100'], ['02', 'Ring main and hydrants', 0.45, 'pipes', 0, '00002000']], 'forgotten'],
  ['solar', 'Solar plant on the factory roof', 'CAPEX-ENV', '20260504', 290, [9, 15], [['01', 'Panels and inverters', 0.72, 'panels', 0, '00002000'], ['02', 'Steel structure and erection', 0.28, 'erection', 1, '00002000']], 'running'],
  ['store', 'High racks for the finished goods store', 'CAPEX-MCH', '20251117', 120, [4, 7], [['01', 'Racks and conveyors', 0.85, 'machines', 0, '00002000'], ['02', 'Fire protection', 0.15, 'pipes', 0, '00002000']], 'plain']];
const mio = v => Math.round(v * 10) * 1e5;
export function programme(run, own, head, y, date) { const v = own.people[head]; run('IM01', { gjahr: y, vernr: v }, date); run('IM11', { gjahr: y, items: POSITIONS.map(([posid, text, up]) => ({ posid, text, up })) }, date); }
export const money = (y, r) => ({ gjahr: y, items: POSITIONS.map(([posid, , , s]) => ({ posid, value: mio((y === '2024' ? 75 : 110) * s) })), text: `Budget ${y}, approved by the board` });

export function invest(h, { r: all, by, control, own, purchase, at, plan }) {
  const { sys, c, last, U, run } = h, { db } = sys, r = all.fork('invest'), man = by.projman.at(-1), chief = by.planthead?.[0] || U.plantHead?.[1000]; if (!sys.master.controlling) return;
  for (const [y, d] of [['2025', '20250402'], ['2026', '20260402']]) at(d, e => { programme((t, p) => run(e, t, control, p), own, by.projman[0], y); run(e, 'IM32', control, money(y, r)); });
  const keep = r.int(6, 7), list = own.investments = IDEAS.filter(x => keep === 7 || x[0] !== 'store').map(([kind, text, posid, start, days, [a, b], parts, trouble], i) => ({ kind, text, posid, start: addDays(start, r.int(0, 20)), days: days + r.int(-10, 25), value: Math.round(r.int(a * 10, b * 10)) * 1e5, parts, trouble, i }));
  const numbers = new Map(); for (const x of list) { const y = x.start.slice(2, 4), n = (numbers.get(y) || 500) + 1; numbers.set(y, n); x.pspid = `IP-${y}${pad(n, 3)}`; go(x); }
  // A wish that the board refused, and one that nobody has decided yet
  at(addDays('20250915', r.int(0, 30)), e => { const k = run(e, 'IMA11', control, { text: 'Own foundry for castings', posid: 'CAPEX-BLD', gjahr: '2025', value: 85e6, plan: -4.2e6, back: 11.5 }); if (k.ok) plan(e, r.int(20, 50), f => run(f, 'IMA11', control, { posnr: k.result.posnr, refuse: true })); });
  at(addDays('20261005', r.int(0, 20)), e => run(e, 'IMA11', control, { text: 'Second paint line', posid: 'CAPEX-MCH', gjahr: '2026', value: 17.5e6, plan: 2.1e6, back: 5.8 }));

  function go(x) {
    const y0 = fy(x.start), id = k => x.pspid + (k && '-' + k), day = f => addDays(x.start, Math.round(f * x.days)), end = day(1), cost = k => Math.round(x.value * k[2] / 1e4) * 1e4, years = v => { const y1 = fy(end); return y1 === y0 ? { [y0]: v } : { [y0]: Math.round(v * 0.7), [y1]: v - Math.round(v * 0.7) }; };
    at(addDays(x.start, -14), e => { const k = run(e, 'IMA11', control, { text: x.text, posid: x.posid, gjahr: y0 < '2025' ? '2024' : fy(e.date), value: x.value, plan: Math.round(x.value * 0.2), back: r.int(30, 65) / 10, wish: end }); if (!k.ok) return; const { posnr } = k.result; plan(e, r.int(5, 12), f => { run(f, 'IMA11', control, { posnr, approve: true });
      const made = run(f, 'CJ20N', man, { pspid: x.pspid, text: x.text, profile: INVEST, vernr: own.people[man], astnr: '2', start: x.start, end, mask: 'XX-00000-00', wbs: [{ posid: x.pspid, text: x.text, plan: true, start: x.start, end }, ...x.parts.map(([k, text, , , , cls]) => ({ posid: id(k), text, up: x.pspid, acct: true, plan: true, prart: cls === '00001100' ? '02' : '03', ...(!cls && { cc: own.kostl }) }))] }); if (!made.ok) return; x.wbs = made.result.wbs;
      run(f, 'IMA11', control, { posnr, pspid: x.pspid }); plan(f, 1, g => { run(g, 'CJ40', control, { text: 'Plan of the request', items: x.parts.map(k => ({ projk: id(k[0]), years: years(cost(k)) })) }); run({ ...g, time: '180500' }, 'CJ30', control, { text: 'Approved by the board', items: [{ projk: x.pspid, years: years(sum(x.parts, cost)) }, ...x.parts.map(k => ({ projk: id(k[0]), years: years(cost(k)) }))] }); run({ ...g, time: '181500' }, 'CJ20N', man, { pspid: x.pspid, estat: 'E0002' }); run({ ...g, time: '182000' }, 'CJ20N', man, { pspid: x.pspid, do: 'release' }); buy(g.date); }); }); });
    function buy() {
      x.parts.forEach((k, n) => { const [key, text, , kind, service] = k, pool = own.vendors[kind], v = pool[x.i % pool.length], a = 0.05 + n * 0.12, b = 0.45 + n * 0.12, tight = x.trouble === 'refused' && key === '02', value = Math.round(cost(k) * (tight ? 1.19 : r.int(91, 98) / 100) / 500) * 500;
        at(day(a), e => purchase(e, { lifnr: v.lifnr, name: v.name, items: service ? [{ text, value }] : [{ text: text.split(',')[0].slice(0, 40), value: Math.round(value * 0.7) }, { text: 'Accessories and cables', value: Math.round(value * 0.3) }], target: { knttp: 'P', projk: id(key) }, service: !!service, parts: (service ? [[b - 0.2, 0.3], [b, 0.4], [b + 0.25, 0.3]] : [[b, 0.7], [b + 0.2, 0.3]]).map(([f, share]) => ({ date: day(Math.min(f, 0.95)), share })), head: man, request: !service && !tight,
          refused: (f, o, again) => { if (!/budget/.test(o.message) || x.more) return; x.more = true; plan(f, r.int(3, 9), g => { const add = Math.round(cost(k) * 0.25 / 1e4) * 1e4; if (run(g, 'CJ37', control, { text: 'Harder ground than expected', items: [{ projk: x.pspid, years: { [fy(g.date)]: add } }, { projk: id(key), years: { [fy(g.date)]: add } }] }).ok) plan(g, 1, again); }); } })); });
      if (x.trouble === 'returned') at(day(1.02), e => { const e4 = x.parts.at(-1), give = Math.round(cost(e4) * 0.015 / 1000) * 1000; run(e, 'CJ38', control, { text: 'Not needed any more', items: [{ projk: x.pspid, years: { [fy(e.date)]: give } }, { projk: id(e4[0]), years: { [fy(e.date)]: give } }] }); });
      if (x.trouble === 'running') return; at(day(1.04), e => { run(e, 'CJ20N', man, { pspid: x.pspid, estat: 'E0003' }); if (run({ ...e, time: '181000' }, 'CJ20N', man, { pspid: x.pspid, do: 'teco' }).ok) x.teco = e.date; });
      if (x.trouble !== 'forgotten') at(addDays(day(1.04), 32 + r.int(0, 12)), e => capital(e)); }
    // The final assets: one for each class. What stands on the assets under construction goes there.
    function capital(e) {
      if (!x.teco || openCommitment(db, wholeOf(db, x.wbs[x.pspid])) || projectBalance(db, wholeOf(db, x.wbs[x.pspid]))) return plan(e, 15, capital); const man = by.assetacc[0], groups = Map.groupBy(x.parts.filter(k => k[5]), k => k[5]); for (const [cls, parts] of groups) {
        const z = run(e, 'AS01', man, { bukrs: '1000', anlkl: cls, txt50: (groups.size > 1 && parts.length === 1 ? parts[0][1] : x.text).slice(0, 50), kostl: cls === '00001100' ? '0000101200' : '0000101100', werks: '1010' }); if (!z.ok) return;
        for (const k of parts) { const a = auc(db, id(k[0])); if (run(e, 'AIAB', man, { ...a, rules: [{ konty: 'AN', anln1: z.result.anln1, anln2: z.result.anln2, prozs: 100 }] }).ok) run(e, 'AIBU', man, { ...a, budat: e.date, text: `Completed ${x.pspid}` }); } }
      plan(e, r.int(20, 60), f => { if (!projectBalance(db, wholeOf(db, x.wbs[x.pspid]))) run(f, 'CJ20N', control, { pspid: x.pspid, do: 'close' }); });
    }
  }
  // Settlement at the end of each month
  const after = d => +d.slice(4, 6) === 12 ? `${+d.slice(0, 4) + 1}0101` : d.slice(0, 4) + pad(+d.slice(4, 6) + 1, 2) + '01', nth = (d, n) => { for (;; d = addDays(d, 1)) if (!h.off(d) && !--n) return d; };
  for (let d = after(c.start.slice(0, 6) + '01'); d <= last; d = after(d)) { const budat = addDays(d, -1); at(nth(d, 4), e => { for (const x of list) if (x.wbs && db.count('JEST', { OBJNR: 'PR' + x.wbs[x.pspid], STAT: ['I0002', 'I0045'], INACT: '' })) run(e, 'CJ88', control, { pspid: x.pspid, budat }); }, '174500'); }
}
