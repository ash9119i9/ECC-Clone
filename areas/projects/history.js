// Two years of customer projects: work, purchases, milestones, money, month end, and what goes wrong.
import { addDays, daysBetween, pad, r2, r3, sum } from '../../core/util.js';
import { isStatus } from '../co.js';
import { BUKRS, PS, RETENTION } from './settings.js';
import { fy } from './schedule.js';
import { steps } from './begin.js';
import { TRAVEL } from './opening.js';
import { invest } from './invest-history.js';
import { objectsOf, openCommitment, projectBalance, wholeOf } from './totals.js';

export function history(h) {
  const { sys, c, q, last, U, run, off, vendors: known, release } = h, { db } = sys, own = sys.master.projects, r = h.rng.fork('history'); if (!own?.stories) return; const by = U.by, control = by.projco[0], tools = { r, by, control, own };
  // The same habits as in simulation/history.js, from numbers of our own, so that the rest of the company does not change with the projects.
  const luck = h.rng.fork('clock'), two = n => pad(n, 2), clock = () => two(luck.weighted([[8, 8], [9, 14], [10, 15], [11, 14], [12, 8], [14, 11], [15, 12], [16, 10], [17, 6]])) + two(luck.int(0, 59)) + two(luck.int(0, 59)), mostly = list => luck.weighted(list.map((u, i) => [u, 1 / (i + 1.4)])), saturday = d => daysBetween('20240106', d) % 7 === 0, workday = d => { while (off(d) || (saturday(d) && luck.chance(0.8))) d = addDays(d, 1); return d; };
  const plan = (e, wait, fn) => { const d = workday(addDays(e.date, wait)), m = Math.min(1435, +e.time.slice(0, 2) * 60 + +e.time.slice(2, 4) + luck.int(3, 150)); if (d <= last) q.push(d, d === e.date ? two(Math.floor(m / 60)) + two(m % 60) + two(luck.int(0, 59)) : clock(), fn); }, posted = e => { const dd = +e.date.slice(6), back = dd <= 3 && luck.chance(0.4) ? dd : 0, d = addDays(e.date, -back); return d >= c.start ? d : e.date; };
  // On a day or the next working day; with a time exactly then. Nothing happens before the two years or after them.
  const at = (d, fn, time) => { if (d < c.start) d = c.start; if (!time) d = workday(d); if (d <= last) q.push(d, time || clock(), fn); }, code = lifnr => db.select('LFA1', { LIFNR: lifnr }, { fields: ['REGIO'] })[0].REGIO === db.select('T001W', { WERKS: '1010' })[0].REGIO ? 'G1' : 'I1', bill = (e, x) => `${x.slice(0, 3).toUpperCase()}/${e.date.slice(2, 4)}-${pad(r.int(1, 9999), 4)}`;
  // An order with receipts and invoices. target: account assignment of the items. Used by the investment projects too.
  function purchase(e, { lifnr, name, items, target, service, parts, head = by.projman[0], request, done, refused }) {
    const buyer = mostly(U.buyers), tax = code(lifnr), lines = items.map(i => ({ txz01: i.text.slice(0, 40), matkl: service ? '09003' : i.matkl || '02002', menge: service ? 100 : i.menge || 1, meins: service ? 'LE' : i.meins || 'ST', netpr: r2(i.value / (service ? 100 : i.menge || 1)), werks: '1010', eindt: parts.at(-1).date > e.date ? parts.at(-1).date : addDays(e.date, 10), mwskz: tax, pstyp: service ? '9' : '0', hkont: service ? PS.works : PS.equipment, ...target }));
    const order = (f, banfn) => {
      const o = run(f, 'ME21N', buyer, { bsart: 'NB', bukrs: BUKRS, ekorg: c.ekorg, ekgrp: '003', lifnr, bedat: f.date, items: lines.map((l, i) => banfn ? { ...l, banfn, bnfpo: pad((i + 1) * 10, 5) } : l) }); if (!o.ok) return refused?.(f, o, () => order(f, banfn)); const { ebeln } = o.result;
      release(f, { ebeln, bukrs: BUKRS, buyer, date: f.date, v: known.get(lifnr) || { lifnr } }, g => parts.forEach((x, n) => at(x.date > g.date ? x.date : addDays(g.date, 1 + n * 3), k => receive(k, ebeln, x, n === parts.length - 1)))); done?.(f, ebeln);
    };
    const receive = (f, ebeln, x, final) => {
      const got = service ? items.map((i, n) => { const v = final ? r2(i.value - sum(parts.slice(0, -1), y => r2(i.value * y.share / sum(parts, z => z.share)))) : r2(i.value * x.share / sum(parts, z => z.share)), a = run(f, 'ML81N', mostly(by.siteeng), { ebeln, ebelp: pad((n + 1) * 10, 5), budat: f.date, value: v, text: `${i.text.slice(0, 28)} part ${parts.indexOf(x) + 1}`, final }); return a.ok && { ebelp: pad((n + 1) * 10, 5), v, menge: r3(v / lines[n].netpr), lfbnr: a.result.lblni, lfgja: a.result.mjahr }; })
        : (() => { const k = items.map((i, n) => [i, n]).filter(([, n]) => final ? n >= Math.floor(items.length * parts.slice(0, -1).length / parts.length) : n >= Math.floor(items.length * parts.indexOf(x) / parts.length) && n < Math.floor(items.length * (parts.indexOf(x) + 1) / parts.length)); if (!k.length) return []; const a = run(f, 'MIGO', mostly(U.warehouse[1010]), { bwart: '101', budat: f.date, bldat: f.date, bktxt: 'Site delivery', items: k.map(([i, n]) => ({ ebeln, ebelp: pad((n + 1) * 10, 5), menge: i.menge || 1 })) }); return a.ok ? k.map(([i, n], z) => ({ ebelp: pad((n + 1) * 10, 5), v: r2(lines[n].netpr * (i.menge || 1)), menge: i.menge || 1, lfbnr: a.result.mblnr, lfgja: a.result.mjahr, lfpos: pad(z + 1, 4) })) : []; })();
      const list = got.filter(Boolean); if (list.length) plan(f, r.int(3, 21), g => run(g, 'MIRO', mostly(U.ap), { bukrs: BUKRS, lifnr, bldat: addDays(g.date, -r.int(1, 6)), budat: posted(g), xblnr: bill(g, name), items: list.map(l => ({ ebeln, ebelp: l.ebelp, menge: l.menge, wrbtr: l.v, mwskz: tax, lfbnr: l.lfbnr, lfgja: l.lfgja, lfpos: l.lfpos || '0001' })) }));
    };
    if (!request) return order(e); const q1 = run(e, 'ME51N', head, { items: lines.map(({ netpr, eindt, mwskz, ...l }) => ({ ...l, preis: netpr, lfdat: eindt, ekgrp: '003' })) }); if (!q1.ok) return refused?.(e, q1, () => purchase(e, { lifnr, name, items, target, service, parts, head, done })); const { banfn } = q1.result;
    plan(e, r.int(1, 5), f => { const locked = db.select('EBAN', { BANFN: banfn, FRGRL: 'X' }, { order: 'BNFPO' }); for (const b of locked) run(f, 'ME54N', by.depthead?.[0] || U.plantHead?.[1000], { banfn, bnfpo: b.BNFPO, frgco: 'DH' }); plan(f, locked.length ? 1 : 0, g => order(g, banfn)); });
  }
  Object.assign(tools, { purchase, at, plan });

  // ---------- Money from the customer
  const invoices = (p) => db.select('VBFA', { VBELV: p.ref.vbeln, VBTYP_N: 'M' }).map(x => x.VBELN).filter(v => !(p.seen ||= new Set()).has(v)), openItem = (kunnr, w) => db.select('BSID', { BUKRS, KUNNR: kunnr, ...w }, { order: 'BUDAT, BELNR' });
  function collect(e, p) {
    for (const v of invoices(p)) {
      const i = openItem(p.k.kunnr, { BELNR: v })[0]; if (!i) continue; p.seen.add(v); const down = openItem(p.k.kunnr, { UMSKZ: 'A', ZUONR: p.ref.vbeln })[0]; let part = null; if (down && down.WRBTR <= i.WRBTR) plan(e, r.int(1, 5), f => { const d = run(f, 'F-39', by.ar[0], { bukrs: BUKRS, kunnr: p.k.kunnr, budat: f.date, text: `Down payment ${p.pspid}`, items: [{ belnr: down.BELNR, gjahr: down.GJAHR, buzei: down.BUZEI }], invoice: { belnr: i.BELNR, gjahr: i.GJAHR, buzei: i.BUZEI } }); if (d.ok) part = { ...d.result, buzei: '002' }; });
      plan(e, (+i.ZBD1T || 30) + Math.round(p.k.slow * r.int(50, 150) / 100), f => { const residual = r2(Math.round(i.WRBTR * p.retention)), amount = r2(i.WRBTR - residual - (part?.amount || 0)); if (!db.count('BSID', { BUKRS, KUNNR: p.k.kunnr, BELNR: i.BELNR, GJAHR: i.GJAHR })) return;
        run(f, 'F-28', mostly(by.ar), { bukrs: BUKRS, kunnr: p.k.kunnr, budat: f.date, xblnr: `RTGS${pad(r.int(1, 999999), 6)}`, text: `Payment ${p.pspid}`, amount, items: [{ belnr: i.BELNR, gjahr: i.GJAHR, buzei: i.BUZEI, residual, rstgr: RETENTION }, ...(part ? [{ belnr: part.belnr, gjahr: part.gjahr, buzei: part.buzei }] : [])] }); });
    }
  }
  // The retention money comes long after the handing over, in one sum
  const retention = (p, day) => at(day, e => { const list = openItem(p.k.kunnr, { UMSKZ: '' }).filter(i => i.RSTGR === RETENTION && i.ZUONR === p.ref.vbeln || (p.kept && i.WRBTR === p.kept && i.BUDAT < c.start)); if (list.length) run(e, 'F-28', by.ar[0], { bukrs: BUKRS, kunnr: p.k.kunnr, budat: e.date, xblnr: `RTGS${pad(r.int(1, 999999), 6)}`, text: `Retention ${p.pspid}`, amount: r2(sum(list, i => i.WRBTR)), items: list.map(i => ({ belnr: i.BELNR, gjahr: i.GJAHR, buzei: i.BUZEI })) }); });

  // ---------- One project
  const live = [], net = (p, n) => p.ref.nets[n].aufnr, dead = p => p.stopped || p.teco;
  function go(s) {
    const { p } = s, id = k => s.id(k), T = x => !x.done && x; live.push(s);
    for (const o of s.hours.filter(T)) at(o.date, e => { if (dead(p)) return; const m = o.final && s.milestones.find(m => m.net === o.net && m.op === o.op), hold = m && p.trouble === 'unbilled' && m.net === 'site' && m.op === 3; run(e, 'CN25', o.net === 'design' && r.chance(0.5) ? by.siteeng.at(-1) : p.site_, { aufnr: net(p, o.net), vornr: pad((o.op + 1) * 10, 4), hours: o.hours, budat: e.date, final: o.final, kostl: own.kostl, pernr: engineer(e.date), text: s.ops[o.net][o.op].text, hold }); if (m && !hold) for (const n of [1, 3, 6]) plan(e, n, f => collect(f, p)); });
    for (const b of s.buy) { const rest = b.parts.filter(T); if (!rest.length) continue; const share = sum(rest, x => x.share), pool = own.vendors[b.kind], v = pool[(p.seed + b.key.length) % pool.length], value = Math.round(b.value * share / 100) * 100, w = b.texts.length === 1 ? [1] : [0.5, 0.3, 0.2], target = b.op === undefined ? { knttp: 'P', projk: id(b.key) } : { knttp: 'N', nplnr: net(p, 'site'), vornr: pad((b.op + 1) * 10, 4) };
      at(b.order, e => { if (!dead(p)) purchase(e, { lifnr: v.lifnr, name: v.name, items: b.texts.map((text, i) => ({ text, value: Math.round(value * w[i]) })), target, service: b.service, parts: rest.map(x => ({ ...x })), head: p.head, request: r.chance(0.6) }); }); }
    for (const x of s.travel.filter(T)) at(x.date, e => travel(e, p, x));
    if (T(s.goods)) at(s.goods.date, e => { // our own machines, from the finished goods
      if (dead(p)) return; let left = s.goods.value; const list = r.shuffle(db.query(`SELECT d."MATNR" m, d."LGORT" l, d."LABST" n, CASE WHEN v."VPRSV"='S' THEN v."STPRS" ELSE v."VERPR" END/MAX(v."PEINH",1) p FROM "MARD" d JOIN "MARA" a ON a."MANDT"=d."MANDT" AND a."MATNR"=d."MATNR" JOIN "MBEW" v ON v."MANDT"=d."MANDT" AND v."MATNR"=d."MATNR" AND v."BWKEY"=d."WERKS" AND v."BWTAR"='' WHERE d."WERKS"='1010' AND a."MTART"='FERT' AND d."LABST">=12 ORDER BY 1,2`).filter(x => x.p > 15000)), items = []; for (const x of list) { const n = Math.min(Math.floor(left / x.p), Math.floor(x.n / 4), 8); if (n < 1) continue; items.push({ matnr: x.m, werks: '1010', lgort: x.l, menge: n, projk: p.ref.wbs[id('02-01')] }); left -= n * x.p; if (items.length === 4) break; }
      if (items.length) run(e, 'MIGO', mostly(U.warehouse[1010]), { bwart: '221', budat: e.date, bldat: e.date, bktxt: p.pspid, items }); });
    if (T(s.special)) at(s.special.order, e => stockFor(e, s));
    // The customer is asked for the down payment when the order is there
    if (!p.begun) at(addDays(p.start, r.int(14, 24)), e => { if (!p.ref.vbeln) return; const net = p.value * Math.round(p.advance * 100) / 100, days = r.int(15, 45), d = run(e, 'F-37', control, { bukrs: BUKRS, kunnr: p.k.kunnr, budat: e.date, due: addDays(e.date, 14), wrbtr: r2(net), vbeln: p.ref.vbeln, text: `Down payment request ${p.pspid}` }); if (d.ok) plan(e, days, f => run(f, 'F-29', by.ar[0], { bukrs: BUKRS, kunnr: p.k.kunnr, budat: f.date, wrbtr: r2(net), zuonr: p.ref.vbeln, xblnr: `RTGS${pad(r.int(1, 999999), 6)}`, text: `Down payment ${p.pspid}`, request: { belnr: d.result.belnr, gjahr: d.result.gjahr } })); });
    if (p.trouble === 'late') { // the site is handed over months too late; dates move, and money moves from the reserve to the erection
      const days = Math.round(p.days * 0.35); at(s.at(0.45), e => { run(e, 'CN22', p.head, { aufnr: net(p, 'site'), shift: Math.round(days * 0.6), from: 0 }); run(e, 'CJ20N', p.head, { pspid: p.pspid, dates: { end: addDays(s.planEnd, Math.round(days * 0.6)), forecast: true, all: true } }); }); at(s.at(0.8), e => { run(e, 'CN22', p.head, { aufnr: net(p, 'site'), shift: Math.round(days * 0.4), from: 2 }); run(e, 'CJ20N', p.head, { pspid: p.pspid, dates: { end: addDays(s.planEnd, days), forecast: true, all: true } }); run(e, 'CJ37', control, { text: 'Longer time at site', items: [{ projk: id('04'), years: { [fy(e.date)]: Math.round(s.cost * 0.03 / 1000) * 1000 } }] }); }); }
    if (p.trouble === 'loss') at(s.real(0.55), e => run(e, 'CJ40', control, { text: 'Rock in the ground, more foundation work', items: s.wbs.filter(w => w.acct && (w.posid.startsWith(id('03')) || w.posid === id('04-01'))).map(w => { const k = w.posid.slice(p.pspid.length + 1); return { projk: w.posid, years: { [fy(e.date)]: Math.max(1000, Math.round((s.spend[k] - s.plan[k]) / 1000) * 1000) } }; }) }));
    if (s.halt) at(s.halt, e => { run(e, 'CJ20N', p.head, { pspid: p.pspid, estat: 'E0003' }); run({ ...e, time: '183000' }, 'CJ20N', p.head, { pspid: p.pspid, do: 'lock' }); p.stopped = e.date; });
    if (s.teco && !p.teco) at(s.teco, e => { run(e, 'CJ20N', p.head, { pspid: p.pspid, estat: 'E0004' }); if (run({ ...e, time: '182000' }, 'CJ20N', p.head, { pspid: p.pspid, do: 'teco' }).ok) p.teco = e.date; });
    const handed = s.teco; if (handed) { retention(p, addDays(handed, p.k.slow > 38 ? 400 : r.int(170, 330)));
      const late = p.trouble === 'open' ? r.int(80, 120) : p.trouble === 'closed' && p.seed % 2 ? 0 : r.chance(0.45) ? r.int(8, 25) : 0; if (late) at(addDays(handed, late), e => { if (p.teco && !isStatus(db, 'PR' + p.ref.top, 'I0046')) travel(e, p, { value: r.int(60, 260) * 100, site: true, text: 'Repair of the plaster after handing over' }); });
      if (p.trouble !== 'open') for (let n = 0; n < 4; n++) at(addDays(handed, (p.trouble === 'closed' ? 55 : 95) + n * 31), e => close(e, p)); }
  }
  // Who can report hours: employed and there. Papers of leavers and of absences come late, so the diary of the personnel part counts as well.
  const hr = sys.master.hr, employed = 'SELECT DISTINCT a."PERNR" p FROM "PA0001" a JOIN "PA0000" s ON s."MANDT"=a."MANDT" AND s."PERNR"=a."PERNR" AND s."STAT2"=\'3\' AND s."BEGDA"<=? AND s."ENDDA">=? WHERE a."KOSTL"=? AND a."BEGDA"<=? AND a."ENDDA">=? ORDER BY 1';
  function engineer(d) { const left = new Set((hr?.staff || []).filter(x => x.left && x.left <= d).map(x => x.pernr)), l = db.query(employed, d, d, own.kostl, d, d).filter(x => !left.has(x.p) && !hr?.isAway?.(x.p, d) && !db.count('PA2001', { PERNR: x.p, BEGDA: { op: '<=', v: d }, ENDDA: { op: '>=', v: d } })); return l.length ? r.pick(l).p : ''; }
  function close(e, p) { if (!p.teco || db.count('FPLT', { FPLNR: db.select('FPLA', { VBELN: p.ref.vbeln }).map(x => x.FPLNR), FKSAF: { op: '<>', v: 'C' } })) return; const list = wholeOf(db, p.ref.top); if (isStatus(db, 'PR' + p.ref.top, 'I0046') || projectBalance(db, list) || openCommitment(db, list) || objectsOf(db, list).some(o => projectBalance0(o)) || db.count('MSPR', { PSPNR: list, PRLAB: { op: '>', v: 0 } })) return; run(e, 'CJ20N', control, { pspid: p.pspid, do: 'close' }); }
  const projectBalance0 = o => r2(sum(['COSP', 'COSS'].flatMap(t => db.select(t, { LEDNR: '00', OBJNR: o, WRTTP: '04' })), x => sum(Array.from({ length: 16 }, (_, i) => x['WKG' + pad(i + 1, 3)]))));
  function travel(e, p, x) {
    if (p.stopped) return; const v = sys.master.controlling?.vendors?.travel, text = x.text || (x.site ? 'Site office, labour and diesel' : 'Travel of the engineers'), item = { hkont: x.site ? PS.works : TRAVEL, projk: p.ref.wbs[p.pspid + '-05'], wrbtr: x.value, sgtxt: `${text} ${p.pspid}`.slice(0, 50) };
    if (v && !x.site) return run(e, 'FB60', mostly(U.ap), { bukrs: BUKRS, lifnr: v.lifnr, bldat: addDays(e.date, -r.int(1, 5)), budat: e.date, xblnr: bill(e, v.name), bktxt: text.slice(0, 25), items: [{ ...item, mwskz: v.tax[1000] }] });
    const w = own.vendors.erection[p.seed % 2]; return run(e, 'FB60', mostly(U.ap), { bukrs: BUKRS, lifnr: w.lifnr, bldat: addDays(e.date, -r.int(1, 5)), budat: e.date, xblnr: bill(e, w.name), bktxt: text.slice(0, 25), items: [{ ...item, mwskz: code(w.lifnr) }] });
  }
  // Bought parts that lie in stock for this project alone, and go to the site later. Once a part of them was too much and stays there.
  function stockFor(e, s) {
    const { p } = s, src = h.m.sources.filter(x => x.esokz === '0' && x.werks === '1010' && (!x.from || x.from <= e.date) && !known.get(x.lifnr)?.avoid && (x.waers || 'INR') === 'INR' && ['ERSA', 'ROH', 'HAWA'].includes(h.mats.get(x.matnr)?.type) && ['EA', 'ST', 'SET', 'NOS'].includes(h.mats.get(x.matnr)?.meins)).map(x => ({ ...x, price: x.netpr / (x.peinh || 1) })).filter(x => x.price > 800 && x.price < s.special.value / 2); if (!src.length || p.stopped) return;
    const one = r.pick(src), menge = Math.max(2, Math.min(60, Math.round(s.special.value / one.price))), v = known.get(one.lifnr), buyer = mostly(U.buyers), projk = p.ref.wbs[s.id('02-01')], tax = one.mwskz || v?.taxCode || 'G1', o = run(e, 'ME21N', buyer, { bsart: 'NB', bukrs: BUKRS, ekorg: c.ekorg, ekgrp: c.ekgrp[0], lifnr: one.lifnr, bedat: e.date, items: [{ matnr: one.matnr, werks: '1010', lgort: '0001', menge, eindt: s.special.receipt, mwskz: tax, pstyp: '0', knttp: 'Q', projk }] }); if (!o.ok) return; const { ebeln } = o.result;
    release(e, { ebeln, bukrs: BUKRS, buyer, date: e.date, v }, f => at(s.special.receipt > f.date ? s.special.receipt : addDays(f.date, 8), g => {
      const a = run(g, 'MIGO', mostly(U.warehouse[1010]), { bwart: '101', budat: g.date, bldat: g.date, bktxt: p.pspid, items: [{ ebeln, ebelp: '00010', menge }] }); if (!a.ok) return; const po = db.one('EKPO', { EBELN: ebeln, EBELP: '00010' }); plan(g, r.int(4, 18), k => run(k, 'MIRO', mostly(U.ap), { bukrs: BUKRS, lifnr: one.lifnr, bldat: addDays(k.date, -2), budat: k.date, xblnr: bill(k, v?.name || 'INV'), items: [{ ebeln, ebelp: '00010', menge, wrbtr: r2(po.NETWR), mwskz: tax, ...(po.WEBRE && { lfbnr: a.result.mblnr, lfgja: a.result.mjahr, lfpos: '0001' }) }] }));
      const used = p.trouble === 'loss' ? Math.max(1, Math.floor(menge * 0.7)) : menge; if (s.special.issue) at(s.special.issue > g.date ? s.special.issue : addDays(g.date, 5), k => { if (dead(p)) return; const lgort = db.select('MSPR', { MATNR: one.matnr, PSPNR: projk, PRLAB: { op: '>', v: 0 } })[0]?.LGORT; if (lgort) run(k, 'MIGO', mostly(U.warehouse[1010]), { bwart: '221', budat: k.date, bldat: k.date, bktxt: p.pspid, items: [{ matnr: one.matnr, werks: '1010', lgort, menge: used, sobkz: 'Q', projk }] }); });
    }));
  }

  // ---------- The projects begin
  for (const s of own.stories) {
    const { p } = s; if (p.start > last) continue; if (p.begun) { go(s); continue; }
    const todo = steps(s, own, by); const next = (d, i) => { if (i === todo.length) return go(s); const [wait, t, user, params, keep] = todo[i]; at(addDays(d, wait), e => { const res = run(e, t, user, params(e)); if (!res.ok) return; keep?.(res.result); next(e.date, i + 1); }); }; next(p.start, 0);
  }
  // ---------- Month end, on the fourth and fifth working day
  const firstOf = d => `${d.slice(0, 6)}01`, after = d => +d.slice(4, 6) === 12 ? `${+d.slice(0, 4) + 1}0101` : d.slice(0, 4) + pad(+d.slice(4, 6) + 1, 2) + '01', nth = (d, n) => { for (;; d = addDays(d, 1)) if (!off(d) && !--n) return d; };
  for (let d = after(firstOf(c.start)); d <= last; d = after(d)) { const budat = addDays(d, -1); at(nth(d, 4), e => { for (const { p } of live) if (p.ref.vbeln && !isStatus(db, 'PR' + p.ref.top, 'I0046')) run(e, 'KKA2', control, { pspid: p.pspid, budat }); }, '161500'); at(nth(d, 4), e => { for (const { p } of live) if (p.ref.vbeln && !isStatus(db, 'PR' + p.ref.top, 'I0046')) run(e, 'CJ88', control, { pspid: p.pspid, budat }); }, '173000'); }
  invest(h, tools);
}
