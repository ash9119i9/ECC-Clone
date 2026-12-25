// Two years of work: people order, approve, receive, invoice, correct and pay. Every step is a transaction through sys.run().
import { readFileSync } from 'node:fs';
import { addDays, weekday, daysBetween, r2, r3, pad, fiscal, sum } from '../core/util.js';
import { homeTax } from '../modules/fi-gst.js';
import { everyday } from './everyday.js';
import { opening, money } from './opening.js';
import { atDepot, demand, round, WHOLE } from './demand.js';
import { begun } from './begun.js';
import { AREAS, each, has } from '../areas/index.js';
const cal = JSON.parse(readFileSync(new URL('./calibration.json', import.meta.url)));
// The orders of the logistics area are changed and disputed less often. The rest makes up for it, so that all orders together are like the measured ones.
const M = { ...cal.measured }, V = { ...cal.invented };
if (has('logistics')) { for (const k of ['quantityChanged', 'priceChanged', 'itemDeleted']) M[k] *= 1.15; V.invoicePriceDiffers *= 1.4; }
// Sales orders its trading goods in a simple way, without requisitions, changes or price differences. The other orders make up for that, so that all together stay like the real ones. (noReceipt includes the deleted lines.)
const atDealer = has('sales') ? 0.5 : 0.3; if (has('sales')) { for (const [k, x] of Object.entries({ requisitionShare: 1.25, itemDeleted: 1.7, noReceipt: 1.8, noInvoice: 1.2, invoiceBeforeReceipt: 1.4, quantityChanged: 1.3, priceChanged: 1.2 })) M[k] *= x; V.invoicePriceDiffers *= 1.5; }
// The hard cases buy small things that come fast. The slow suppliers of the other orders are a little slower, nearer to the measured one in ten that needs more than 34 days.
if (has('edges')) V.deliveryPace = V.deliveryPace.map(([p, x]) => [p, p >= 0.9 ? x * 1.12 : x]);
// The problems that cross areas bring about a thousand order lines that are never consignment and seldom disputed. The normal orders make up for that as well.
if (has('chains')) { for (const [k, x] of Object.entries({ consignment: 1.6, noInvoice: 1.25, invoiceBeforeReceipt: 1.35, requisitionShare: 1.2, quantityChanged: 1.2, priceChanged: 1.25 })) M[k] *= x; V.invoicePriceDiffers *= 1.2; V.deliveryPace = V.deliveryPace.map(([p, x]) => [p, p >= 0.9 ? x * 1.28 : p >= 0.5 ? x * 1.08 : x]); }

// Events in time order. Equal times keep the order they were planned in.
class Queue {
  constructor() { this.h = []; this.n = 0; }
  less(a, b) { return a.k < b.k || (a.k === b.k && a.n < b.n); }
  push(date, time, fn) { const h = this.h; let i = h.push({ k: date + time, n: this.n++, date, time, fn }) - 1; while (i && this.less(h[i], h[(i - 1) >> 1])) { const p = (i - 1) >> 1; [h[i], h[p]] = [h[p], h[i]]; i = p; } }
  pop() { const h = this.h, top = h[0], last = h.pop(); if (h.length) { h[0] = last; for (let i = 0; ;) { let m = i; for (const c of [2 * i + 1, 2 * i + 2]) if (c < h.length && this.less(h[c], h[m])) m = c; if (m === i) break; [h[i], h[m]] = [h[m], h[i]]; i = m; } } return top; }
}

// thin: only finance, the month ends and the hard cases happen, on the full master data and settings. Two years in seconds, for testing areas/edges.
export function history(sys, c, { days = daysBetween(c.start, c.end) + 1, log = () => {}, thin = false } = {}) {
  const m = sys.master, U = sys.users, vendors = new Map(m.vendors.map(v => [v.lifnr, v])), mats = new Map(m.materials.map(x => [x.matnr, x]));
  // A few suppliers get most of the orders, as in the measured data. The best known one comes first for each material.
  const liked = new Map(sys.rng.fork('suppliers').shuffle(m.vendors).map((v, i) => [v.lifnr, (v.group === 'ZIMP' ? 0.5 : 1) / (i + 3)]));
  const src = m.sources.filter(s => !vendors.get(s.lifnr)?.avoid), usual = [...src].sort((a, b) => liked.get(b.lifnr) - liked.get(a.lifnr)), stock = m.demand = demand(sys, c, V, usual), before = m.begun = begun(sys, c, { V, M, usual });
  opening(sys, c); each('opening', sys, c); if (m.production?.need) before.raw(m.production.need);
  const rng = sys.rng.fork('history'), q = new Queue(), last = addDays(c.start, days - 1);
  const seen = { split: [], dupInvoice: [], dupReceipt: [], afterInvoice: [], priceAfterGr: new Set() }, refused = new Map();
  const HOLIDAYS = new Set(['0126', '0501', '0815', '1002', '1225', ...['1020', '1021', '1108', '1109', '0314', '0303']]); // the last ones stand for Diwali and Holi of these years
  const off = d => weekday(d) === 0 || HOLIDAYS.has(d.slice(4));
  const workday = d => { while (off(d) || (weekday(d) === 6 && rng.chance(0.8))) d = addDays(d, 1); return d; };
  const clock = () => pad(rng.weighted([[8, 8], [9, 14], [10, 15], [11, 14], [12, 8], [13, 2], [14, 11], [15, 12], [16, 10], [17, 6], [18, 2]]), 2) + pad(rng.int(0, 59), 2) + pad(rng.int(0, 59), 2);
  // What is planned for the same day happens later that day, never before the step that caused it.
  const later = t => { let m = +t.slice(0, 2) * 60 + +t.slice(2, 4) + rng.int(3, 180); if (m > 1435) m = 1435; return pad(Math.floor(m / 60), 2) + pad(m % 60, 2) + pad(rng.int(0, 59), 2); };
  const plan = (from, wait, fn, time) => { const [day, at] = typeof from === 'string' ? [from] : [from.date, from.time]; let d = addDays(day, Math.max(0, Math.round(wait))); if (!time) { d = workday(d); if (+d.slice(6) > 15 && +d.slice(6) < 25 && rng.chance(0.06)) d = workday(d.slice(0, 6) + '27'); } if (d <= last) q.push(d, time || (d === day && at ? later(at) : clock()), fn); };
  // Some papers are entered days after the event. The posting date is then earlier than the entry date, often still in last month. More than three days back is refused by the stores checks.
  const posted = (e, notBefore = c.start) => { const dd = +e.date.slice(6), back = dd <= 3 && rng.chance(0.5) ? dd : rng.chance(0.09) ? rng.int(1, 3) : 0, d = addDays(e.date, -back); return back && d >= notBefore && d >= c.start ? d : e.date; };
  const mostly = list => rng.weighted(list.map((u, i) => [u, 1 / (i + 1.4)])); // some colleagues do more than others
  // Nobody posts on a day off or after leaving: a colleague who has the rights for it does it. Only the planted few (hr.keepers) still do now and then.
  const slip = sys.rng.fork('keepers'), teams = [...Object.values(sys.users.by || {}), ...Object.values(U)].filter(l => Array.isArray(l) && l.length > 1), gone = (u, d) => sys.master.hr?.gone?.(u, d) && !([...(sys.master.hr.keepers || [])].includes(u) && slip.chance(0.03));
  const present = (u, d, t) => { if (!gone(u, d)) return u; for (const l of teams) if (l.includes(u)) { const free = l.filter(x => !gone(x, d) && sys.allowed(x, t)); if (free.length) return mostly(free); } return u; };
  const run = (e, t, who, p) => { const user = present(who, e.date, t), r = sys.run(t, { user, date: e.date, time: e.time }, p); if (!r.ok) { const k = t + ' ' + r.message.replace(/\d{4,}/g, '#'); refused.set(k, (refused.get(k) || 0) + 1); } return r; };
  const plantCo = Object.fromEntries(c.plants.map(p => [p.werks, p.bukrs]));
  const ref = (v, e) => rng.fork(v.lifnr).pick(['INV', 'GST/', 'B-', 'TI', '']) + e.date.slice(2, 4) + pad(rng.int(1, 99999), 5);
  const buyerOf = (g => k => g[parseInt(k, 10) % g.length])(U.buyers);
  const byVendor = new Map();
  for (const s of src) { if (s.werks === '1020' && !atDepot(mats.get(s.matnr).matkl)) continue; const k = s.lifnr + s.werks + s.esokz; if (!byVendor.has(k)) byVendor.set(k, []); byVendor.get(k).push(s); }
  const groups = kind => rng.shuffle([...byVendor.values()].filter(g => g[0].esokz === kind)).map((g, i) => [g, 1 / (i + 3)]);
  const pools = { std: groups('0'), cons: groups('2'), sub: groups('3') };
  // Nothing is used before it was created.
  const ready = (s, d) => [s, vendors.get(s.lifnr), mats.get(s.matnr)].every(x => !x.from || x.from <= d);
  const lgort = x => x.lgort || (x.type === 'FERT' ? '0002' : x.type === 'ERSA' ? '0003' : '0001');
  const tax = (v, bukrs) => v.group === 'ZIMP' ? 'V0' : v.taxCode === 'V0' ? 'V0' : homeTax(sys.db, v.lifnr, bukrs);
  const value = () => rng.quantile(M.itemValueEur) * V.inrPerEur;
  const inr = { USD: 84, EUR: 92 }; // rough, only to choose a sensible quantity
  const qty = (val, s, x) => { const n = val / (inr[s.waers] || 1) / (s.netpr / (s.peinh || 1)); return WHOLE.has(x.meins) ? round(n, x.meins) : Math.max(1, Math.round(n * 10) / 10); };
  const lines = () => Math.min(V.maxItems, Math.max(1, Math.round(rng.quantile(M.itemsPerPo))));

  // ---- one order from start to end. want: [{ s: source, menge }]. calm: nobody changes it afterwards
  function order(e, { want, bsart = 'NB', knttp = '', calm, dates } = {}) {
    want = want.filter(w => ready(w.s, e.date)); if (!want.length) return null; const s0 = want[0].s, v = vendors.get(s0.lifnr), bukrs = plantCo[s0.werks];
    const items = want.map(({ s, menge }) => { const x = mats.get(s.matnr); return { matnr: s.matnr, werks: s.werks, lgort: lgort(x), menge, eindt: addDays(e.date, s.plifz || 10), mwskz: s.mwskz || tax(v, s.werks), pstyp: s.esokz === '2' ? '2' : s.esokz === '3' ? '3' : '0', knttp, kostl: knttp ? stock.centre(rng, x.matkl, s.werks) : undefined }; });
    want.forEach((w, i) => { const k = w.contract?.(); if (k) Object.assign(items[i], k); }); // an order from a contract
    for (const it of items) if (it.pstyp === '3') it.components = partsFor(it);
    const buyer = buyerOf(s0.lifnr), create = (f, banfn) => {
      const r = run(f, 'ME21N', buyer, { bsart, bukrs, ekorg: c.ekorg, ekgrp: c.ekgrp[parseInt(s0.lifnr, 10) % c.ekgrp.length], lifnr: v.lifnr, bedat: f.date, waers: v.waers || 'INR', items: items.map((it, i) => banfn ? { ...it, banfn, bnfpo: pad((i + 1) * 10, 5) } : it) });
      if (!r.ok) return null;
      const po = { ebeln: r.result.ebeln, v, bukrs, buyer, date: f.date, early: dates?.early, calm: !!calm, items: sys.db.select('EKPO', { EBELN: r.result.ebeln }, { order: 'EBELP' }).map((p, i) => ({ ebelp: p.EBELP, menge: p.MENGE, netpr: p.NETPR, peinh: p.PEINH || 1, kind: p.PSTYP, webre: p.WEBRE, werks: p.WERKS, lgort: p.LGORT, matnr: p.MATNR, meins: p.MEINS, mwskz: p.MWSKZ, uebto: p.UEBTO, knttp: p.KNTTP, plifz: p.PLIFZ || 10, got: 0, billed: 0, receipts: [], old: want[i]?.old })) };
      for (const it of po.items) if (!it.knttp && it.kind !== '2') stock.expect(it.matnr, it.werks, () => it.dead ? 0 : r3(it.menge - it.got), addDays(f.date, it.plifz * 1.5 + 25)); // what is still missing then is ordered again
      release(f, po, () => goOn(po)); return po;
    };
    if (bsart === 'NB' && !calm && rng.chance(M.requisitionShare * 1.15)) { const r = run(e, 'ME51N', rng.pick(U.requesters), { items: items.map(({ mwskz, eindt, ...it }) => ({ ...it, lfdat: eindt, ekgrp: c.ekgrp[0], preis: undefined })) }); plan(e, rng.pick([0, 1, 1, 2]), f => create(f, r.ok ? r.result.banfn : undefined)); }
    else return create(e);
  }
  // Raw material that a subcontractor needs from us: one that we have enough of, measured by weight, length or volume.
  function partsFor(it) {
    const list = sys.db.select('MARD', { WERKS: it.werks, LABST: { op: '>', v: 20 } }, { order: 'MATNR, LGORT', fields: ['MATNR', 'LGORT', 'LABST'] }).filter(x => { const k = mats.get(x.MATNR); return k?.type === 'ROH' && x.MATNR !== it.matnr && !WHOLE.has(k.meins); }); if (!list.length) return undefined;
    const x = rng.pick(list); return [{ matnr: x.MATNR, menge: r3(Math.max(1, Math.floor(x.LABST * (0.1 + rng.next() * 0.25)))), lgort: x.LGORT }];
  }
  // Hands over (541) what is still missing for the item. False when there is not enough in stock today.
  function supply(e, po, it) {
    for (const b of sys.db.select('RESB', { EBELN: po.ebeln, EBELP: it.ebelp }, { order: 'RSPOS' })) {
      const sent = it.sent?.[b.MATNR] || 0, n = r3(b.BDMNG - sent); if (n <= 0) continue; const from = sys.db.select('MARD', { MATNR: b.MATNR, WERKS: it.werks, LABST: { op: '>=', v: n } }, { order: 'LABST DESC', limit: 1 })[0]; if (!from) return false;
      if (!run(e, 'MIGO', mostly(U.warehouse[it.werks]), { bwart: '541', budat: e.date, bldat: e.date, items: [{ matnr: b.MATNR, werks: it.werks, lgort: from.LGORT, menge: n, lifnr: po.v.lifnr }] }).ok) return false; (it.sent ||= {})[b.MATNR] = r3(sent + n);
    }
    return true;
  }
  // then runs when the order is released. Who decides and when is the work of areas/approvals. Without it: the plant head first, then the finance director where a second approval is needed.
  function release(e, po, then, x) {
    const step = f => { const h = sys.db.one('EKKO', { EBELN: po.ebeln }); if (h.FRGKE !== 'B') { const all = po.waiting || []; po.waiting = null; po.free ||= f; return all.forEach(t => t(f)); } if (sys.approvals?.wait) return;
      plan(f, Math.ceil(rng.quantile(V.releaseDays)), g => { const k = sys.db.one('EKKO', { EBELN: po.ebeln }), code = k.FRGSX === 'S2' && (k.FRGZU || '').trim() ? 'FD' : 'PH'; if (k.FRGKE === 'B' && !run(g, sys.office && +po.ebeln % 5 === 0 ? 'ME28' : 'ME29N', code === 'PH' ? U.plantHead[po.bukrs] : U.financeDirector, { ebeln: po.ebeln, documents: [po.ebeln], frgco: code }).ok) return; step(g); }); };
    if (sys.approvals?.wait && sys.db.one('EKKO', { EBELN: po.ebeln }).FRGKE === 'B') return sys.approvals.wait(e, po, then, x); if (po.waiting) return po.waiting.push(then); po.waiting = [then]; step(e);
  }
  // The same for a requisition: then runs when all its items may be ordered.
  function approved(e, banfn, then, x) {
    if (sys.approvals?.waitRequest) return sys.approvals.waitRequest(e, banfn, then, x); const locked = sys.db.select('EBAN', { BANFN: banfn, FRGRL: 'X' }, { order: 'BNFPO' }); if (!locked.length) return then(e);
    plan(e, 1, f => { for (const b of locked) run(f, sys.handlers.ME55 && +banfn % 4 === 0 ? (+banfn % 8 ? 'ME54' : 'ME55') : 'ME54N', U.by?.depthead?.[0] ?? U.plantHead[1000], { banfn, bnfpo: b.BNFPO, frgco: 'DH', items: [{ banfn, bnfpo: b.BNFPO }] }); if (!sys.db.count('EBAN', { BANFN: banfn, FRGRL: 'X' })) then(f); });
  }
  // What was ordered before our two years: its bills and what else goes to the ledger come after they begin.
  const begins = (e, wait) => e.date < c.start ? Math.max(wait, daysBetween(e.date, c.start) + rng.int(0, 3)) : wait;
  function goOn(po) {
    const from = po.free;
    // Lines that arrive together, and bills that cover several lines, as suppliers send them.
    if (!po.calm) for (const it of po.items) { // split orders stay as they are, or they would no longer be splits
      if (rng.chance(M.itemDeleted)) { plan(from, rng.int(1, 6), e => { if (!it.got && !it.billed) { const r = run(e, 'ME22N', po.buyer, { ebeln: po.ebeln, items: [{ ebelp: it.ebelp, loekz: 'L' }] }); it.dead = r.ok; } }); continue; }
      if (rng.chance(M.quantityChanged * 1.35)) plan(from, rng.int(0, 3), e => change(e, po, it, { menge: r3(it.menge * rng.pick([0.5, 0.8, 1.1, 1.25, 2])) }));
      if (rng.chance(M.priceChanged * 1.2 * (1 - M.priceChangeAfterReceipt))) plan(from, rng.int(0, 3), e => change(e, po, it, { netpr: r2(it.netpr * (1 + rng.int(-6, 9) / 100)) }));
    }
    for (const it of po.items) if (it.kind === '3') plan(from, begins(from, rng.int(0, 1)), e => it.dead || supply(e, po, it));
    // The supplier needs about the planned delivery time, some a little less, some much more. What is on the shelf at a dealer comes at once.
    const pace = po.items.every(i => i.plifz <= 10) && rng.chance(atDealer) ? 0 : rng.quantile(V.deliveryPace), gone = daysBetween(po.date, from.date), waves = new Map(), wait = Math.max(1, Math.max(...po.items.map(i => i.plifz)) * pace - gone);
    for (const it of po.items) {
      const old = it.old; if (!(old && old.due < c.start) && rng.chance(M.noReceipt - M.itemDeleted)) { it.never = true; continue; }
      if (old?.partly) { const d = addDays(before.month, rng.int(4, 26)); if (d > from.date) plan(from, daysBetween(from.date, d), e => receive(e, po, [it], old.partly)); }
      let w = old ? Math.max(1, daysBetween(from.date, old.due)) : pace ? Math.max(1, Math.round(it.plifz * pace - gone + (rng.chance(0.15) ? rng.int(1, 9) : 0))) : rng.int(1, 3); w = [...waves.keys()].find(k => k >= w && k - w <= 5) ?? w; if (!waves.has(w)) waves.set(w, []); waves.get(w).push(it); // what is ready some days earlier travels with the rest
    }
    for (const [w, its] of waves) plan(from, Math.max(1, w), e => receive(e, po, its));
    // Many suppliers are paid by receipt only (WEBRE), so the others bill early more often to reach the measured share.
    if (po.early || rng.chance(aheadShare)) { const its = po.items.filter(i => !i.webre && i.kind === '0' && !i.never); const due = po.items[0].old?.due, w = begins(from, po.early ? 1 : Math.max(0, wait * 0.5)); if (its.length && !(due && addDays(from.date, w + 1) >= due)) plan(from, w, e => bill(e, po, its, { ahead: true })); }
  }
  const byOrder = src.filter(s => !vendors.get(s.lifnr)?.webre).length / src.length, aheadShare = Math.min(0.85, M.invoiceBeforeReceipt * 1.35 / Math.max(0.05, byOrder));
  function change(e, po, it, set) {
    if (it.dead || (set.menge && (it.got || it.billed))) return;
    if (set.menge && WHOLE.has(it.meins)) set.menge = Math.max(1, Math.round(set.menge));
    const r = run(e, 'ME22N', po.buyer, { ebeln: po.ebeln, items: [{ ebelp: it.ebelp, ...set }] }); if (!r.ok) return;
    Object.assign(it, set); if (it.got && set.netpr) seen.priceAfterGr.add(`${po.ebeln}/${it.ebelp}`);
    release(e, po, () => {});
  }
  function receive(e, po, its, share) {
    its = its.filter(i => !i.dead); if (!its.length) return;
    if (sys.db.one('EKKO', { EBELN: po.ebeln }).FRGKE === 'B') return plan(e, 2, f => receive(f, po, its));
    if (its.some(i => i.kind === '3' && !supply(e, po, i))) { po.tries = (po.tries || 0) + 1; return po.tries < 6 ? plan(e, 4, f => receive(f, po, its)) : undefined; } // our material has to be there first
    const wms = its[0].werks === '1010' && !its[0].knttp && po.v.group !== 'ZSRV' && rng.chance(0.45), user = wms ? U.wms : mostly(U.warehouse[its[0].werks]);
    const parts = its.map(it => { const open = r3(it.menge - it.got); let n = share ? open * share : open; if (!share && !it.got && rng.chance(M.moreThanOneReceipt)) n = open * rng.pick([0.25, 0.4, 0.5, 0.6]); n = WHOLE.has(it.meins) ? Math.max(1, Math.round(n)) : r3(Math.round(n * 10) / 10 || open); return { it, n: Math.min(n, open) }; }).filter(p => p.n > 0);
    if (!parts.length) return;
    const note = 'DN' + pad(rng.int(1, 9999999), 7), p = { bwart: '101', budat: posted(e, po.date), bldat: addDays(e.date, -rng.int(0, 2)), xblnr: note, bktxt: '', items: parts.map(({ it, n }) => ({ ebeln: po.ebeln, ebelp: it.ebelp, matnr: it.matnr, werks: it.werks, lgort: it.lgort, menge: n })) };
    const r = run(e, 'MIGO', user, p); if (!r.ok) return;
    const doc = { ...r.result, date: p.budat, lines: parts }; booked(e, po, doc);
    // The warehouse system sends the same delivery twice. SAP accepts it only when enough is still open.
    if (wms && e.date >= c.start && parts.every(x => r3(x.it.menge - x.it.got) >= x.n) && rng.chance(0.5)) { const e2 = { ...e, time: pad(Math.min(235959, +e.time + 3), 6) }, r2nd = run(e2, 'MIGO', user, p); if (r2nd.ok) { booked(e2, po, { ...r2nd.result, lines: parts }); seen.dupReceipt.push([r.result, r2nd.result, note]); parts.forEach(x => { x.it.twice = true; }); } }
    const rest = parts.filter(x => r3(x.it.menge - x.it.got) > 0 && !x.it.twice).map(x => x.it);
    if (rest.length && rng.chance(0.85)) plan(e, rng.int(4, 30), f => receive(f, po, rest));
    if (rng.chance(M.receiptCancelled)) { plan(e, rng.int(0, 3), f => { if (parts.some(x => x.it.billed)) return; const x = sys.office && +doc.mblnr % 2 ? run(f, 'MBST', U.warehouse[its[0].werks][0], { mblnr: doc.mblnr, mjahr: doc.mjahr, budat: f.date }) : run(f, 'MIGO', U.warehouse[its[0].werks][0], { bwart: '102', budat: f.date, bldat: f.date, items: parts.map(({ it, n }, i) => ({ ebeln: po.ebeln, ebelp: it.ebelp, matnr: it.matnr, werks: it.werks, lgort: it.lgort, menge: n, smbln: doc.mblnr, sjahr: doc.mjahr, smblp: pad(i + 1, 4), lfbnr: doc.mblnr, lfgja: doc.mjahr, lfpos: pad(i + 1, 4) })) }); if (x.ok) { doc.gone = true; parts.forEach(({ it, n }) => { it.got = r3(it.got - n); }); plan(f, rng.int(1, 5), g => receive(g, po, parts.map(y => y.it))); } }); }
    // Poor quality goes back to the supplier and is delivered again
    if (rng.chance(0.012)) plan(e, rng.int(1, 4), f => { const x = parts[0]; if (doc.gone || x.it.billed || x.it.twice || x.it.kind !== '0') return; const n = WHOLE.has(x.it.meins) ? Math.max(1, Math.floor(x.n * 0.2)) : r3(Math.max(0.1, Math.floor(x.n * 2) / 10)); if (n >= x.n) return; const back = run(f, 'MIGO', mostly(U.warehouse[x.it.werks]), { bwart: '122', budat: f.date, bldat: f.date, items: [{ ebeln: po.ebeln, ebelp: x.it.ebelp, matnr: x.it.matnr, werks: x.it.werks, lgort: x.it.lgort, menge: n, lfbnr: doc.mblnr, lfgja: doc.mjahr, lfpos: '0001', grund: '0002' }] }); if (back.ok) { x.it.got = r3(x.it.got - n); const rec = x.it.receipts.find(y => y.mblnr === doc.mblnr && y.mjahr === doc.mjahr); if (rec) rec.n = r3(rec.n - n); plan(f, rng.int(5, 20), g => receive(g, po, [x.it])); } });
    if (!po.calm) parts.forEach(({ it }) => { if (rng.chance(M.priceChanged * M.priceChangeAfterReceipt)) plan(e, rng.int(1, 6), f => change(f, po, it, { netpr: r2(it.netpr * (1 + rng.int(2, 9) / 100)) })); });
    const due = parts.filter(({ it }) => it.kind !== '2' && !it.noBill && !rng.chance(it.billed ? 1 : M.noInvoice * 0.5)).map(x => x.it);
    if (due.length) plan(e, due[0].old && e.date < c.start ? begins(e, daysBetween(e.date, due[0].old.bill)) : Math.max(1, rng.quantile(M.daysReceiptToInvoice)), f => bill(f, po, due, { doc }));
    for (const { it } of parts) if (it.kind === '2') for (let i = rng.int(1, 3); i > 0; i--) plan(e, begins(e, rng.int(2, 30)), f => takeOut(f, po, it, 0.3 + rng.next() * 0.6));
  }
  // Consignment stock belongs to the supplier until we take it out. What we took is settled once a month (MRKO).
  // Who takes it. The stores want a name on every slip.
  const signed = (matnr, werks, lgort) => { const kostl = stock.centre(rng, mats.get(matnr)?.matkl, werks); return { kostl, ...(lgort === '0003' && { WEMPF: stock.person(rng, kostl) }) }; };
  function takeOut(e, po, it, share) {
    const have = sys.db.one('MKOL', { MATNR: it.matnr, WERKS: it.werks, LGORT: it.lgort, CHARG: '', SOBKZ: 'K', LIFNR: po.v.lifnr })?.SLABS || 0, n = WHOLE.has(it.meins) ? Math.floor(have * share) : Math.floor(have * share * 10) / 10; if (n <= 0) return;
    run(e, 'MIGO', mostly(U.warehouse[it.werks]), { bwart: '201', budat: posted(e, e.date.slice(0, 6) + '01'), bldat: e.date, items: [{ matnr: it.matnr, werks: it.werks, lgort: it.lgort, menge: n, sobkz: 'K', lifnr: po.v.lifnr, ...signed(it.matnr, it.werks, it.lgort) }] });
  }
  function booked(e, po, doc) { doc.lines.forEach(({ it, n }, i) => { it.got = r3(it.got + n); it.receipts.push({ ...doc, pos: pad(i + 1, 4), n }); }); }
  function bill(e, po, its, { doc, ahead, kept } = {}) { // kept: a bill that was parked, with what was typed in then
    if (doc?.gone) return; if (sys.db.one('EKKO', { EBELN: po.ebeln }).FRGKE === 'B') return plan(e, 3, f => bill(f, po, its, { doc, ahead, kept }));
    const lines = kept?.lines || its.filter(i => !i.dead).map(it => {
      const rec = doc && it.receipts.find(x => x.mblnr === doc.mblnr && x.mjahr === doc.mjahr); let n = r3((ahead ? it.menge : it.webre && rec ? rec.n : it.got) - it.billed); if (n <= 0) return null;
      if (!it.webre && rng.chance(V.invoiceQuantityDiffers)) n = WHOLE.has(it.meins) ? Math.ceil(n * 1.1) : r3(Math.round(n * 11) / 10);
      const price = it.netpr * (rng.chance(V.invoicePriceDiffers) ? 1 + rng.pick([-0.02, 0.01, 0.02, 0.03, 0.04, 0.06, 0.08, 0.12, 0.15]) : 1);
      return { it, n, x: { ebeln: po.ebeln, ebelp: it.ebelp, menge: n, wrbtr: Math.max(0.01, r2(n * price / it.peinh)), mwskz: it.mwskz, ...(it.webre && rec ? { lfbnr: rec.mblnr, lfgja: rec.mjahr, lfpos: rec.pos } : {}) } };
    }).filter(Boolean);
    if (!lines.length) return;
    const user = kept?.user || mostly(U.ap), bldat = kept ? kept.p.bldat : po.early ? addDays(po.date, -rng.int(2, 15)) : addDays(e.date, -rng.int(0, Math.min(9, Math.max(0, daysBetween(po.date, e.date))))), xblnr = kept ? kept.p.xblnr : ref(po.v, e).slice(0, 16);
    const p = kept?.p || { bukrs: po.bukrs, lifnr: po.v.lifnr, bldat, budat: posted(e, [po.date, bldat, doc?.date || ''].sort().at(-1)), xblnr, items: lines.map(l => l.x) }; if (!kept && sys.office?.park(e, user, p, (f, d) => bill(f, po, its, { doc, ahead, kept: d && { ...d, p, lines } }))) return;
    const r = !kept ? run(e, 'MIRO', user, p) : kept.many ? run(e, 'MIR6', user, { documents: [kept] }) : run(e, 'MIR4', user, { belnr: kept.belnr, gjahr: kept.gjahr, action: 'post' }); if (!r.ok) { if (kept && run(e, 'MIR4', user, { belnr: kept.belnr, gjahr: kept.gjahr, action: 'delete' }).ok) plan(e, 1, f => bill(f, po, its, { doc, ahead })); return; }
    lines.forEach(l => { l.it.billed = r3(l.it.billed + l.n); }); const inv = kept?.many ? r.result[0] : r.result;
    if (bldat < po.date) seen.afterInvoice.push(...lines.map(l => `${po.ebeln}/${l.it.ebelp}`));
    if (rng.chance(M.invoiceCancelled)) return plan(e, rng.int(0, 4), f => { const x = run(f, 'MR8M', user, { belnr: inv.belnr, gjahr: inv.gjahr, budat: f.date }); if (x.ok) { if (x.result.fi && rng.chance(0.85)) plan(f, rng.int(1, 25), g => [x.result.fi, x.result.original].every(d => sys.db.count('BSIK', { BUKRS: po.bukrs, LIFNR: po.v.lifnr, BELNR: d.belnr, GJAHR: d.gjahr })) && run(g, 'F-44', mostly(U.ap), { bukrs: po.bukrs, lifnr: po.v.lifnr, budat: g.date, items: [x.result.fi, x.result.original].map(d => ({ belnr: d.belnr, gjahr: d.gjahr, buzei: '001' })) })); lines.forEach(l => { l.it.billed = r3(l.it.billed - l.n); }); plan(f, rng.int(1, 6), g => bill(g, po, its, { doc })); } });
    if (inv.blocked?.length) plan(e, rng.int(3, 40), f => sys.db.count('RBKP_BLOCKED', { BELNR: inv.belnr, GJAHR: inv.gjahr }) && (sys.approvals?.pay ?? ((e, u, p) => run(e, 'MRBR', u, p)))(f, mostly(U.ap), { belnr: inv.belnr, gjahr: inv.gjahr }));
    if (rng.chance(M.creditMemo) && !inv.blocked?.length) plan(e, rng.int(5, 25), f => { const l = lines[0], back = WHOLE.has(l.it.meins) ? Math.max(1, Math.round(l.n * 0.1)) : r3(Math.round(l.n) / 10); if (back <= 0 || back > l.n) return; const x = run(f, 'MIRO', user, { ...p, credit: true, bldat: f.date, budat: f.date, xblnr: 'CN' + xblnr.slice(-8), items: [{ ...l.x, menge: back, wrbtr: Math.max(0.01, r2(l.x.wrbtr * back / l.n)) }] }); if (x.ok) l.it.billed = r3(l.it.billed - back); });
    // The same bill is typed in again by a colleague, with the number written a little differently, so SAP's check stays quiet.
    const gross = r2(sum(lines, l => l.x.wrbtr)); if (gross >= 8000 && (po.v.waers || 'INR') === 'INR' && dupDay()) plan(e, rng.int(4, 30), f => { const x = run(f, 'FB60', mostly(U.ap), { bukrs: po.bukrs, lifnr: po.v.lifnr, bldat, budat: f.date, xblnr: rng.pick([xblnr + 'A', xblnr.replace(/^(\D*)/, '$1 ').trim(), xblnr.replace(/\D/g, ''), '0' + xblnr]).slice(0, 16), items: [{ hkont: m.repairAccount || '0000451000', kostl: stock.centre(rng, lines[0].it.matnr && mats.get(lines[0].it.matnr).matkl, lines[0].it.werks), wrbtr: gross, mwskz: lines[0].x.mwskz }] }); if (x.ok && x.result) seen.dupInvoice.push([po.bukrs, inv, x.result, xblnr]); });
  }
  let dupLeft = rng.int(7, 12); const dupDay = () => dupLeft > 0 && rng.chance(0.0016) && dupLeft--; // spread over the two years

  // ---- what happens every day, week and month
  const splits = new Set(); const splitDays = days - 40 > 0 ? days - 39 : days, splitGoal = Math.min(rng.fork('split').int(6, 11), splitDays); while (splits.size < splitGoal) splits.add(addDays(c.start, rng.int(0, splitDays - 1)));
  const limitOf = () => { const r = sys.db.query(`SELECT "ATFLV" v FROM "AUSP" WHERE "OBJEK"='01S1'`)[0]; return Number(r.v); };
  const jitter = t => t.slice(0, 2) + pad(rng.int(0, 2), 2) + pad(rng.int(0, 59), 2); // jobs start when a server is free
  const services = (m.services || []).map(s => ({ ...s, typical: Math.round(s.typical * V.serviceSize[s.bukrs] / 100) * 100 }));
  for (let d = c.start; d <= last; d = addDays(d, 1)) {
    const wd = weekday(d), dd = d.slice(6), day = d;
    if (dd === '01') q.push(d, '000100', e => {
      const f = fiscal(d), pf = fiscal(addDays(d, -1));
      for (const co of c.companies) {
        run(e, 'MMPV', U.batch, { bukrs: co.bukrs, gjahr: f.gjahr, monat: f.monat });
        run(e, 'OB52', U.controller, { bukrs: co.bukrs, from: pf.gjahr + pad(pf.monat, 3), to: f.gjahr + pad(f.monat, 3) });
        if (f.monat === '01') { run(e, 'F.07', U.controller, { bukrs: co.bukrs, gjahr: f.gjahr }); run(e, 'F.16', U.controller, { bukrs: co.bukrs, gjahr: f.gjahr }); }
      }
    });
    if (!off(d) && !thin) {
      const most = Math.round(V.ordersPerDay * (wd === 6 ? 0.15 : 1) * (0.7 + rng.next() * 0.6) * (+d.slice(4, 6) === 3 ? 1.25 : 1));
      q.push(d, '074500', e => desk(e, most)); q.push(d, '075000', takeFromStores);
    }
    if (splits.has(d) && !thin) { const day2 = workday(d); if (day2 <= last) q.push(day2, '143000', e => split(e)); }
    if (wd === 3) for (const co of c.companies) q.push(d, jitter('210000'), e => run(e, 'F110', U.batch, { laufi: 'W' + co.bukrs, budat: d, nedat: addDays(d, 7), bukrs: [co.bukrs] }));
    // The bank sends a statement on working days: on Thursday (Friday after a holiday) and on some Mondays
    if ((wd === 4 || (wd === 5 && off(addDays(d, -1))) || (wd === 1 && rng.chance(0.5))) && !off(d)) for (const co of c.companies) q.push(d, jitter('220000'), e => run(e, 'FF_5', U.batch, { bukrs: co.bukrs, budat: d }));
    // On the last working day of the month the open items that add up to zero are cleared, one company after the other
    if (!off(d)) { let next = addDays(d, 1); while (off(next)) next = addDays(next, 1); if (next.slice(4, 6) !== d.slice(4, 6)) c.companies.forEach((co, i) => q.push(d, pad(230000 + i * 1200 + rng.int(0, 5) * 100 + rng.int(0, 59), 6), e => run(e, 'F.13', U.batch, { bukrs: co.bukrs, budat: d }))); }
    // Every evening blocked bills are let go when the reason is gone, for example when the rest has arrived. The others wait for a person.
    if (!off(d)) q.push(d, jitter('213000'), e => run(e, 'MRBR', U.batch, {}));
    if (dd === '02') for (const co of c.companies) { const day3 = workday(d); if (day3 <= last) q.push(day3, clock(), e => run(e, 'MRKO', U.ap[0], { bukrs: co.bukrs, budat: e.date })); }
    if (dd === '05') for (const co of c.companies) monthly(workday(day), co.bukrs);
  }
  // Every morning the buyers look at what has reached its reorder point, and fill it up to the maximum stock. One order per supplier, with what else he sells and what runs low as well.
  const owed = { cons: 0, sub: 0, service: 0, direct: 0 };
  function desk(e, most) {
    const rows = stock.look(e.date), pick = x => { const all = x.src.filter(s => ready(s, e.date)); return all.length > 1 && rng.chance(0.2) ? rng.pick(all) : all[0]; }, orders = new Map(), missing = x => round(x.max - x.sure, x.meins), taken = new Set();
    for (const x of rows.filter(x => x.max && !x.via && x.sure <= x.min * (x.hold ?? 1)).sort((a, b) => a.sure / a.min - b.sure / b.min)) { const s = pick(x); if (!s) continue; const k = s.lifnr + s.werks; if (!orders.has(k)) { if (orders.size >= most) continue; orders.set(k, []); } const l = orders.get(k); if (l.length < V.maxItems) { l.push({ x, s, menge: missing(x) }); taken.add(x); } }
    for (const l of orders.values()) { const { lifnr } = l[0].s, n = lines(); for (const x of n > l.length ? rows.filter(x => x.werks === l[0].x.werks && x.max && !x.via && !x.hold && !taken.has(x) && x.sure < x.max * 0.7).sort((a, b) => a.sure / a.max - b.sure / b.max) : []) { if (l.length >= n) break; const s = x.src.find(s => s.lifnr === lifnr && ready(s, e.date)); if (s) { l.push({ x, s, menge: missing(x) }); taken.add(x); } } }
    const go = o => q.push(e.date, clock(), f => order(f, o));
    for (const l of orders.values()) {
      for (const { x, menge } of l) x.coming.push({ left: () => menge, until: addDays(e.date, 3) }); // until the order is written
      go({ want: l, bsart: vendors.get(l[0].s.lifnr).group === 'ZIMP' ? 'ZIMP' : 'NB', dates: { early: rng.chance(M.invoiceDatedBeforeOrder) } });
      const n = l.length * V.otherOrders; owed.cons += n * M.consignment; owed.sub += n * M.subcontracting; owed.service += n * M.service; owed.direct += n * V.costCentreShare;
    }
    for (const kind of ['cons', 'sub']) while (owed[kind] >= 1 && pools[kind].length) { const want = some(kind, e.date); owed[kind] -= want.length || 1; if (want.length) go({ want }); }
    while (owed.service >= 1 && services.length) { owed.service--; q.push(e.date, clock(), service); }
    while (owed.direct >= 1) { const want = direct(e.date); owed.direct -= want.length || 1; if (want.length) go({ want, knttp: 'K' }); }
  }
  // From the suppliers of consignment goods, or from those who work with our material
  function some(kind, day) { const g = rng.shuffle(rng.weighted(pools[kind]).filter(s => ready(s, day))).slice(0, lines()); return g.map(s => ({ s, menge: qty(value() * V.smallOrders, s, mats.get(s.matnr)) })); }
  // Bought for one department and never on stock
  function direct(day) {
    const fit = stock.rows.filter(x => x.year && x.src.length && vendors.get(x.src[0].lifnr).group !== 'ZIMP'); if (!fit.length) return []; const x = rng.pick(fit), all = x.src.filter(s => ready(s, day)), s = all.length > 1 && rng.chance(0.2) ? rng.pick(all) : all[0]; if (!s) return [];
    return [x, ...rng.shuffle(fit.filter(y => y !== x && y.werks === x.werks && y.src.some(t => t.lifnr === s.lifnr)))].slice(0, lines()).map(y => { const t = y.src.find(t => t.lifnr === s.lifnr); return { s: t, menge: qty(value() * V.smallOrders, t, mats.get(t.matnr)) }; });
  }
  // The departments fetch what they need. When the shelf is empty they take what is there and come back later.
  function takeFromStores(e) {
    const slips = new Map(); for (const x of stock.rows) if (x.often && (!x.from || x.from <= e.date) && rng.chance(x.often / 300)) { const kostl = stock.centre(rng, x.matkl, x.werks), k = x.werks + x.lgort + kostl; if (!slips.has(k)) slips.set(k, []); slips.get(k).push({ x, kostl, n: x.year / x.often * (0.3 + rng.next() * 1.4) }); }
    for (const l of slips.values()) for (let i = 0; i < l.length; i += 4) q.push(e.date, clock(), f => fetch(f, l.slice(i, i + 4)));
  }
  function fetch(e, list, again) {
    const { x: x0, kostl } = list[0], items = [], short = [];
    for (const l of list) { const { x } = l, have = sys.db.one('MARD', { MATNR: x.matnr, WERKS: x.werks, LGORT: x.lgort })?.LABST || 0, n = WHOLE.has(x.meins) ? Math.max(1, Math.round(l.n)) : r3(Math.max(0.5, Math.round(l.n * 2) / 2)), m = WHOLE.has(x.meins) ? Math.min(n, Math.floor(have)) : Math.min(n, have); if (m > 0) items.push({ matnr: x.matnr, werks: x.werks, lgort: x.lgort, menge: m, kostl, ...(x.lgort === '0003' && { WEMPF: stock.person(rng, kostl) }) }); if (n - m > n * 0.2) short.push({ x, kostl, n: n - m }); }
    if (items.length) { const day = posted(e); run(e, 'MIGO', mostly(U.warehouse[x0.werks]), { bwart: '201', budat: day, bldat: day, items }); }
    if (short.length && !again) plan(e, rng.int(4, 12), f => fetch(f, short, true));
  }
  // Raw material with a high use, for a really large purchase: one that was bought most in the last months.
  // Production plans its own purchases, so with production only parts that its orders use up within months are bought here.
  function rawSource(e, top, times = 1) {
    const local = src.filter(s => s.esokz === '0' && s.werks === '1010' && mats.get(s.matnr).type === 'ROH' && (vendors.get(s.lifnr).waers || 'INR') === 'INR' && ready(s, e.date) && s.netpr / (s.peinh || 1) < top / 20); if (!local.length) return null;
    if (m.production) { const used = new Map(sys.db.query(`SELECT "MATNR" m,SUM("DMBTR") v FROM "MSEG" WHERE "MANDT"=? AND "WERKS"='1010' AND "BWART"='261' AND "BUDAT_MKPF">=? GROUP BY 1`, sys.db.mandt, addDays(e.date, -120)).map(x => [x.m, x.v])), fit = local.filter(s => m.production.used.has(s.matnr) && used.get(s.matnr) > top * times); return fit.length ? rng.weighted(fit.map(s => [s, used.get(s.matnr)])) : null; }
    const bought = new Map(sys.db.query(`SELECT "MATNR" m,SUM("NETWR") v FROM "EKPO" WHERE "MANDT"=? AND "WERKS"='1010' AND "AEDAT">=? AND "MATNR"<>'' GROUP BY 1`, sys.db.mandt, addDays(e.date, -120)).map(x => [x.m, x.v])); return rng.weighted(local.map(s => [s, 1 + (bought.get(s.matnr) || 0)]));
  }
  function split(e, again = 0) { // One need, cut into orders that each stay under the approval limit
    const lim = limitOf(), k = rng.int(2, 3), s = rawSource(e, lim, k), pos = []; if (!s) return again < 8 ? plan(e, 15, f => split(f, again + 1)) : 0;
    const price = s.netpr / (s.peinh || 1), under = n => n * price <= lim ? n : Math.floor(lim * 0.97 / price); // round quantities must not lift it above the limit
    for (let i = 0; i < k; i++) { const po = order({ ...e, time: pad(143000 + i * 400 + rng.int(0, 59), 6) }, { want: [{ s, menge: under(qty(lim * (0.86 + rng.next() * 0.1), s, mats.get(s.matnr))) }], calm: true }); if (po) pos.push(po.ebeln); }
    if (pos.length > 1) seen.split.push(pos);
  }
  function service(e) {
    const s = rng.pick(services.filter(x => x.po && !x.monthly)) || rng.pick(services.filter(x => x.po)), v = s && vendors.get(s.lifnr); if (!v || v.avoid || (v.from && v.from > e.date)) return; const bukrs = s.bukrs || v.bukrs[0], val = r2(s.typical * (0.6 + rng.next() * 0.9)), buyer = buyerOf(s.lifnr);
    const r = run(e, 'ME21N', buyer, { bsart: 'NB', bukrs, ekorg: c.ekorg, ekgrp: c.ekgrp[1], lifnr: s.lifnr, bedat: e.date, items: [{ txz01: s.txt.slice(0, 40), matkl: s.matkl, menge: 1, meins: s.meins || 'LE', netpr: val, werks: s.werks || c.plants.find(p => p.bukrs === bukrs).werks, eindt: addDays(e.date, 20), mwskz: tax(v, bukrs), pstyp: '9', knttp: 'K', kostl: s.kostl, hkont: s.hkont }] }); if (!r.ok) return;
    const po = { ebeln: r.result.ebeln, v, bukrs, buyer, date: e.date };
    release(e, po, f0 => plan(f0, begins(f0, rng.quantile(M.daysOrderToReceipt)), f => {
      const got = run(f, 'ML81N', rng.pick(U.requesters), { ebeln: po.ebeln, ebelp: '00010', budat: f.date, value: val, text: s.txt.slice(0, 40) }); if (!got.ok) return;
      const pos = sys.db.one('EKPO', { EBELN: po.ebeln });
      plan(f, Math.max(1, rng.quantile(M.daysReceiptToInvoice)), g => run(g, 'MIRO', mostly(U.ap), { bukrs, lifnr: s.lifnr, bldat: addDays(g.date, -rng.int(0, 2)), budat: g.date, xblnr: ref(v, g).slice(0, 16), items: [{ ebeln: po.ebeln, ebelp: '00010', menge: 1, wrbtr: val, mwskz: pos.MWSKZ, ...(pos.WEBRE ? { lfbnr: got.result.lblni || got.result.mblnr, lfgja: got.result.mjahr, lfpos: '0001' } : {}) }] }));
    }));
  }
  // Rent, guards, cleaning, telephone, maintenance contracts: the same firms every month. Those with an order have one for the whole year.
  const yearly = new Map();
  function contract(e, s, months, then) {
    const v = vendors.get(s.lifnr), buyer = buyerOf(s.lifnr), r = run(e, 'ME21N', buyer, { bsart: 'NB', bukrs: s.bukrs, ekorg: c.ekorg, ekgrp: c.ekgrp[1], lifnr: s.lifnr, bedat: e.date, items: [{ txz01: s.txt.slice(0, 40), matkl: s.matkl, menge: months, meins: 'LE', netpr: s.typical, werks: s.werks, eindt: addDays(e.date, months * 30), mwskz: s.mwskz, pstyp: '9', knttp: 'K', kostl: s.kostl, hkont: s.hkont }] }); if (!r.ok) return;
    const po = { ebeln: r.result.ebeln, v, bukrs: s.bukrs, buyer, date: e.date }; yearly.set(s, po); release(e, po, then);
  }
  function monthly(d, bukrs) {
    if (d > last) return; const ks = m.costCentres.filter(k => (k.bukrs || '1000') === bukrs), month = d.slice(4, 6) + '/' + d.slice(0, 4);
    for (const s of services) {
      const v = vendors.get(s.lifnr); if (s.bukrs !== bukrs || s.oneTime || v.avoid || (v.from && v.from > d) || (s.monthly ? 0 : s.po || s.matkl === '09002' || !rng.chance(0.6))) continue; const val = r2(s.typical * (s.hkont === '0000470000' ? 1 : 0.92 + rng.next() * 0.16));
      if (!s.po) { plan(d, rng.int(1, 14), e => run(e, 'FB60', mostly(U.ap), { bukrs, lifnr: s.lifnr, bldat: addDays(e.date, -rng.int(1, 6)), budat: posted(e), xblnr: ref(v, e).slice(0, 16), items: [{ hkont: s.hkont, kostl: s.kostl, wrbtr: val, mwskz: s.mwskz, sgtxt: `${s.txt} ${month}`.slice(0, 50) }] })); continue; }
      const work = (e, final) => { const { ebeln } = yearly.get(s), got = run(e, 'ML81N', rng.pick(U.requesters), { ebeln, ebelp: '00010', budat: e.date, value: Math.min(val, s.typical), text: `${s.txt.slice(0, 32)} ${month}`, final }); if (!got.ok) return;
        const pos = sys.db.one('EKPO', { EBELN: ebeln }), n = r3(Math.min(val, s.typical) / pos.NETPR); plan(e, rng.int(2, 15), f => run(f, 'MIRO', mostly(U.ap), { bukrs, lifnr: s.lifnr, bldat: addDays(f.date, -rng.int(0, 2)), budat: f.date, xblnr: ref(v, f).slice(0, 16), items: [{ ebeln, ebelp: '00010', menge: n, wrbtr: Math.min(val, s.typical), mwskz: pos.MWSKZ, ...(pos.WEBRE ? { lfbnr: got.result.lblni, lfgja: got.result.mjahr, lfpos: '0001' } : {}) }] })); };
      const mm = +d.slice(4, 6), left = mm <= 3 ? 4 - mm : 16 - mm; plan(d, rng.int(0, 3), e => !yearly.has(s) || mm === 4 ? contract(e, s, left, f => plan(f, rng.int(2, 20), work)) : plan(e, rng.int(10, 22), f => work(f, left === 1)));
    }
    // What is not billed yet is accrued, and taken back in the next month. The finance area does this in its own way.
    if (!has('finance')) plan(d, 20, e => { const book = (f, sign) => run(f, 'FB50', U.controller, { bukrs, budat: f.date, text: 'Accrual ' + month, items: [{ hkont: '0000473000', shkzg: sign > 0 ? 'S' : 'H', wrbtr: 12500, kostl: ks[0].kostl }, { hkont: '0000193000', shkzg: sign > 0 ? 'H' : 'S', wrbtr: 12500 }] }); if (book(e, 1).ok) plan(e, 12, f => book(f, -1)); });
  }

  // Now and then something really large is bought, which also needs the finance director
  const big = e => { const lim = Number(sys.db.query(`SELECT "ATFLV" v FROM "AUSP" WHERE "OBJEK"='01S2'`)[0].v), s = rawSource(e, lim); return s && { want: [{ s, menge: qty(lim * (1.02 + rng.next() * 0.3), s, mats.get(s.matnr)) }], calm: true }; };
  if (!thin) everyday({ sys, c, q, rng, run, posted, mostly, clock, off, last, U, m, vendors, plantCo, seen, order, big, stock, plan });

  // Every area plans its own work. Each draws from its own random stream. An area with early: true also has work from before our two years.
  const h = { thin, sys, c, q, last, U, m, run, present, off, workday, clock, plan, posted, mostly, later, vendors, mats, plantCo, order, release, approved, seen, stock, group: kind => pools[kind], before };
  const areas = when => { for (const a of AREAS) if (!!a.early === when && (!thin || ['edges', 'chains', 'group', 'finance', 'approvals'].includes(a.name))) a.history?.({ ...h, rng: sys.rng.fork('area/' + a.name) }); };
  areas(true); if (!thin) earlier(); money({ sys, c, q, last, U, run, off, clock, customers: !has('sales') }); areas(false);

  // The orders that were open at the start, and the work of the last months that they need
  function earlier() {
    const more = { cons: 0, sub: 0, direct: 0 }, daily = before.perDay * 7 / 6 * V.otherOrders; let jobs = 0;
    for (let d = addDays(c.start, -75); d < c.start; d = addDays(d, 1)) { if (off(d)) continue; const wait = s => 1 + s.plifz * rng.quantile(V.deliveryPace);
      more.cons += daily * M.consignment; more.sub += d > before.month ? daily * M.subcontracting : 0; more.direct += daily / V.otherOrders * V.costCentreShare; jobs += d >= addDays(c.start, -25) ? daily * M.service : 0;
      for (const kind of ['cons', 'sub', 'direct']) while (more[kind] >= 1) { const want = kind === 'direct' ? direct(d) : pools[kind].length ? some(kind, d) : []; more[kind] -= want.length || 1; const w = Math.max(0, ...want.map(x => wait(x.s))), lag = kind === 'cons' ? 0 : rng.quantile(M.daysReceiptToInvoice); for (const x of want) { const y = before.line(x.s, x.menge, d, w, lag, { knttp: kind === 'direct' ? 'K' : '' }); if (y && kind === 'sub') y.gone = y.old.due < addDays(c.start, 2); } }
      while (jobs >= 1 && services.length) { jobs--; q.push(d, clock(), service); }
    }
    for (const { date, ...o } of before.orders()) q.push(date, clock(), e => order(e, o));
    while (q.h[0]?.date < c.start) { const e = q.pop(); sys.now = e.date; e.fn(e); }
  }

  let done = 0; while (q.h.length) { const e = q.pop(); sys.now = e.date; e.fn(e); if (++done % 5000 === 0) log(`${done} steps, ${e.date}`); }
  return { steps: done, refused: Object.fromEntries([...refused].sort((a, b) => b[1] - a[1])), seen };
}
