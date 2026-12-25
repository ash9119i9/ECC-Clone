// Two years of buying in the new plants: requisitions, orders, changes, receipts, inspection, bills, blocked bills and consignment. The weekly payment run of the company pays.
// Two ways to an order, as in the factory of the normal company: what production needs comes from the planning run, everything else is ordered when it reaches its reorder point.
import { readFileSync } from 'node:fs';
import { addDays, daysBetween, weekday, pad, r2, r3, sum } from '../../core/util.js';
import { homeTax } from '../../modules/fi-gst.js';
import { workdays } from '../production/shop.js';
import { routing } from '../production/structure.js';
import { staff, receiver, round, WHOLE } from './who.js';
import { plan as salesPlan } from './13-selling.js';
const { measured: M, invented: V } = JSON.parse(readFileSync(new URL('../../simulation/calibration.json', import.meta.url)));
const INR = { USD: 84, EUR: 92 }; // rough, only to choose a sensible quantity
// Rupees a year that the departments of a plant of weight 1 take from the stores
const USE = { factory: 9e6, dc: 1.6e6, service: 2.5e6 };

// Some suppliers of spares leave their goods with us and are paid for what we take. That needs its own info record.
function opening(sys) {
  const { db } = sys, G = sys.group, r = sys.rng.fork('group/consignment'); G.consignment = [];
  // Planning counts with the delivery time of the usual supplier. Parts have a fixed safety stock, larger for what takes long.
  const usual = new Map(); for (const s of G.sources) { const k = s.matnr + '|' + s.werks, o = usual.get(k); if (!o || (s.weight || 0) > (o.weight || 0)) usual.set(k, s); }
  // The low-level code: planning goes from the products down to what is bought
  const parts = new Set(G.materials.flatMap(m => (m.bom || []).map(i => i.matnr))); for (const m of G.materials) if (m.level !== undefined || parts.has(m.matnr)) db.update('MARA', { MATNR: m.matnr }, { DISST: '00' + (m.level ?? 4) });
  for (const m of G.materials) for (const w of m.werks) {
    const k = { MATNR: m.matnr, WERKS: w }, a = db.select('MARC', k, { fields: ['DISMM', 'PLIFZ', 'BESKZ'] })[0], own = a?.BESKZ === 'E', days = usual.get(m.matnr + '|' + w)?.plifz, n = m.need?.[w] || 0; if (!a) continue; const set = !own && days && a.PLIFZ !== days ? { PLIFZ: days } : {};
    if (a.DISMM === 'PD' && n && m.level !== 0 && (own || days)) { const safe = n * (own ? 9 : 14 + Math.min(14, Math.round(days * 0.35))) / 30; Object.assign(set, { RWPRO: '', EISBE: WHOLE.has(m.meins) ? Math.ceil(safe) : r2(safe) }); }
    // Dear parts come every month, the small ones every second month
    if (a.DISMM === 'PD' && n) { const value = n * (m.price || 0); set.DISLS = m.level === 0 ? value > 25e5 ? 'W2' : 'MB' : value > (own ? 12e5 : 4e5) ? 'MB' : 'M2'; }
    // Days in our own shop for a lot of that size
    if (own && n && m.plnnr) { const days = workdays(routing(db, m.plnnr).ops, Math.max(1, n * { W2: 0.5, MB: 1, M2: 2 }[set.DISLS || 'MB'])) + 1; if (days > 4) set.DZEIT = Math.min(15, days); } if (Object.keys(set).length) db.update('MARC', k, set);
  }
  for (const p of G.plants) {
    const fit = r.shuffle(G.sources.filter(s => s.werks === p.werks && G.byMat.get(s.matnr)?.type === 'ERSA' && G.byVendor.get(s.lifnr)?.group === 'ZDOM')), firms = new Set(); let left = Math.max(4, Math.round(12 * p.weight));
    for (const s of fit) {
      if (!left) break; if (!firms.has(s.lifnr) && firms.size >= 3) continue; const a = db.one('EINA', { LIFNR: s.lifnr, MATNR: s.matnr }), e = a && db.select('EINE', { INFNR: a.INFNR, EKORG: '1000', ESOKZ: '0' }, { limit: 1 })[0]; if (!e || db.count('EINE', { INFNR: a.INFNR, ESOKZ: '2' })) continue;
      db.insert('EINE', { ...e, ESOKZ: '2', WERKS: p.werks, WEBRE: '', EBELN: '', EBELP: '', DATLB: '' }); firms.add(s.lifnr); G.consignment.push(s); left--;
    }
  }
}

function history(h) {
  const { sys, c, q, U, off, rng, plan, posted, mostly, seen, last } = h, { db } = sys, G = h.group; if (!G.sources.length) return;
  const V1 = G.byVendor, X = G.byMat, P = new Map(G.plants.map(p => [p.werks, p])), who = staff(h), run = h.run, ready = (s, d) => [s, V1.get(s.lifnr), ...(s.matnr ? [X.get(s.matnr)] : [])].every(x => x && !x.avoid && (!x.from || x.from <= d));
  const planned = new Set(db.query(`SELECT "MATNR"||"WERKS" k FROM "MARC" WHERE "DISMM"='PD'`).map(x => x.k)), offers = Map.groupBy([...G.sources].sort((a, b) => (b.weight || 0) - (a.weight || 0)), s => s.matnr + s.werks);
  const store = (p, e) => who(p, 'warehouse', e, 'MIGO'), clerk = () => mostly(U.ap), money = s => (s.netpr / (s.peinh || 1)) * (INR[V1.get(s.lifnr).waers] || 1), num = (n, u) => WHOLE.has(u) ? Math.max(1, Math.round(n)) : r3(Math.max(0.1, Math.round(n * 10) / 10));
  const habit = new Map(), ref = (v, e) => (rng.fork(v.lifnr).pick(['INV', 'GST/', 'B-', 'TI', '']) + e.date.slice(2, 4) + pad(rng.int(1, 99999), 5)).slice(0, 16), tax = (v, s) => s.mwskz || (v.group === 'ZIMP' || v.taxCode === 'V0' ? 'V0' : homeTax(db, v.lifnr, s.werks)), lines = () => Math.min(V.maxItems, Math.max(1, Math.round(rng.quantile(M.itemsPerPo))));

  // ---------- one order from start to end ----------
  // want: [{ s: source, n: quantity, banfn, bnfpo, eindt }]. way: 'plan' from the planning run, 'cons' consignment, 'direct' for a cost centre, else for the stores
  function order(e, p, want, way = '') {
    const v = V1.get(want[0].s.lifnr), calm = way === 'plan', items = want.map(({ s, n, banfn, bnfpo, eindt }) => { const x = X.get(s.matnr); return { matnr: s.matnr, werks: p.werks, lgort: x.type === 'ERSA' ? p.lgort.spare : x.type === 'HAWA' || x.type === 'FERT' ? p.lgort.fin : p.lgort.raw, menge: n, eindt: eindt || addDays(e.date, s.plifz || 10), mwskz: tax(v, s), pstyp: way === 'cons' ? '2' : '0', ...(way === 'direct' && { knttp: 'K', kostl: rng.pick(centres(p)) }), ...(banfn && { banfn, bnfpo }) }; });
    const create = (f, banfn) => {
      const user = who(p, 'buyer', f, 'ME21N', v.lifnr), r = run(f, 'ME21N', user, { bsart: v.group === 'ZIMP' ? 'ZIMP' : 'NB', bukrs: '1000', ekorg: c.ekorg, ekgrp: c.ekgrp[parseInt(v.lifnr, 10) % c.ekgrp.length], lifnr: v.lifnr, bedat: f.date, waers: v.waers || 'INR', items: banfn ? items.map((it, i) => ({ ...it, eindt: addDays(f.date, want[i].s.plifz || 10), banfn, bnfpo: pad((i + 1) * 10, 5) })) : items }); if (!r.ok) return null;
      const po = { ebeln: r.result.ebeln, p, v, bukrs: '1000', buyer: user, date: f.date, calm, plan: calm, early: !calm && !way && !v.webre && rng.chance(M.invoiceDatedBeforeOrder * 2.2), items: db.select('EKPO', { EBELN: r.result.ebeln }, { order: 'EBELP' }).map((k, i) => ({ ebelp: k.EBELP, menge: k.MENGE, netpr: k.NETPR, peinh: k.PEINH || 1, kind: k.PSTYP, webre: k.WEBRE, werks: k.WERKS, lgort: k.LGORT, matnr: k.MATNR, meins: k.MEINS, mwskz: k.MWSKZ, knttp: k.KNTTP, plifz: k.PLIFZ || 10, due: items[i].eindt, got: 0, billed: 0, receipts: [] })) };
      if (!calm && !way) for (const it of po.items) rows.get(it.matnr + p.werks)?.coming.push({ left: () => it.dead ? 0 : r3(it.menge - it.got), until: addDays(f.date, it.plifz * 1.6 + 25) });
      h.release(f, po, () => goOn(po)); return po;
    };
    if (calm || way === 'cons' || !rng.chance(M.requisitionShare * 1.1)) return create(e);
    const r = run(e, 'ME51N', who(p, 'requester', e, 'ME51N'), { items: items.map(({ mwskz, eindt, ...it }) => ({ ...it, lfdat: eindt, ekgrp: c.ekgrp[0] })) }); if (r.ok) h.approved(e, r.result.banfn, f => plan(f, rng.pick([0, 1, 1, 2]), g => create(g, r.result.banfn))); else plan(e, 1, f => create(f));
  }
  const open = its => its.filter(i => !i.webre && i.kind === '0' && !i.never && !i.dead), aheadShare = Math.min(0.85, M.invoiceBeforeReceipt * 1.25 / Math.max(0.05, sum(G.vendors, v => v.webre ? 0 : 1) / G.vendors.length));
  function goOn(po) {
    const from = po.free; if (!po.calm) for (const it of po.items) {
      if (rng.chance(M.itemDeleted)) { plan(from, rng.int(1, 6), e => { if (!it.got && !it.billed) it.dead = run(e, 'ME22N', po.buyer, { ebeln: po.ebeln, items: [{ ebelp: it.ebelp, loekz: 'L' }] }).ok; }); continue; }
      if (rng.chance(M.quantityChanged * 1.35)) plan(from, rng.int(0, 3), e => change(e, po, it, { menge: num(it.menge * rng.pick([0.5, 0.8, 1.1, 1.25, 2]), it.meins) }));
      if (it.kind === '0' && rng.chance(M.priceChanged * 1.2 * (1 - M.priceChangeAfterReceipt))) plan(from, rng.int(0, 3), e => change(e, po, it, { netpr: r2(it.netpr * (1 + rng.int(-6, 9) / 100)) }));
    }
    // Lines that arrive within some days of each other come together. A supplier of raw material has his habits, the others follow the measured times.
    if (!habit.has(po.v.lifnr)) habit.set(po.v.lifnr, rng.weighted([[-2, 20], [0, 45], [2, 20], [5, 15]])); const waves = new Map(), gone = daysBetween(po.date, from.date), pace = po.items.every(i => i.plifz <= 10) && rng.chance(0.3) ? 0 : rng.quantile(V.deliveryPace);
    for (const it of po.items) {
      if (!po.calm && rng.chance(M.noReceipt - M.itemDeleted)) { it.never = true; continue; }
      let w = po.calm ? Math.max(1, daysBetween(from.date, it.due) + habit.get(po.v.lifnr) + rng.weighted([[-5, 5], [-3, 12], [-1, 18], [0, 25], [1, 15], [3, 12], [6, 8], [12, 4], [20, 1]])) : pace ? Math.max(1, Math.round(it.plifz * pace - gone + (rng.chance(0.15) ? rng.int(1, 9) : rng.chance(0.06) ? rng.int(20, 45) : 0))) : rng.int(1, 3); w = [...waves.keys()].find(k => k >= w && k - w <= 5) ?? w; if (!waves.has(w)) waves.set(w, []); waves.get(w).push(it);
    }
    for (const [w, its] of waves) plan(from, w, e => receive(e, po, its)); const its = open(po.items); if (!po.calm && its.length && (po.early || rng.chance(aheadShare))) plan(from, po.early ? 1 : Math.max(0, Math.max(...its.map(i => i.plifz)) * pace - gone) * 0.5, e => bill(e, po, its, { ahead: true }));
  }
  function change(e, po, it, set) {
    if (it.dead || (set.menge && (it.got || it.billed)) || !run(e, 'ME22N', po.buyer, { ebeln: po.ebeln, items: [{ ebelp: it.ebelp, ...set }] }).ok) return;
    Object.assign(it, set); if (it.got && set.netpr) seen.priceAfterGr.add(`${po.ebeln}/${it.ebelp}`); h.release(e, po, () => {});
  }
  const waits = po => db.select('EKKO', { EBELN: po.ebeln }, { fields: ['FRGRL'] })[0].FRGRL === 'X', at = (doc, i) => ({ lfbnr: doc.mblnr, lfgja: doc.mjahr, lfpos: pad(i + 1, 4) });
  function receive(e, po, its) {
    its = its.filter(i => !i.dead && i.menge > i.got); if (!its.length) return; if (waits(po)) return plan(e, 2, f => receive(f, po, its)); const { p } = po;
    const parts = its.map(it => { const left = r3(it.menge - it.got); return { it, n: !it.got && rng.chance(po.calm ? 0.07 : M.moreThanOneReceipt) ? Math.min(left, num(left * rng.pick([0.25, 0.4, 0.5, 0.6]), it.meins)) : left }; }), budat = posted(e, po.date);
    const r = run(e, 'MIGO', store(p, e), { bwart: '101', budat, bldat: addDays(e.date, -rng.int(0, 2)), xblnr: 'DN' + pad(rng.int(1, 9999999), 7), items: parts.map(({ it, n }) => ({ ebeln: po.ebeln, ebelp: it.ebelp, matnr: it.matnr, werks: it.werks, lgort: it.lgort, menge: n })) }); if (!r.ok) return;
    const doc = { mblnr: r.result.mblnr, mjahr: r.result.mjahr, date: budat }; parts.forEach(({ it, n }, i) => { it.got = r3(it.got + n); it.receipts.push({ ...at(doc, i), n }); });
    const rest = parts.filter(x => x.it.menge > x.it.got).map(x => x.it); if (rest.length && (po.calm || rng.chance(0.85))) plan(e, rng.int(4, po.calm ? 14 : 30), f => receive(f, po, rest));
    const lots = db.select('QAMB', { MBLNR: doc.mblnr, MJAHR: doc.mjahr, TYP: '1' }, { order: 'PRUEFLOS', fields: ['PRUEFLOS'] }).map(l => l.PRUEFLOS); if (lots.length) plan(e, rng.pick([0, 1, 1, 2, 3]), f => inspect(f, po, lots));
    if (!lots.length && rng.chance(M.receiptCancelled)) plan(e, rng.int(0, 3), f => { if (parts.some(x => x.it.billed)) return; const x = run(f, 'MIGO', store(p, f), { bwart: '102', budat: f.date, bldat: f.date, items: parts.map(({ it, n }, i) => ({ ebeln: po.ebeln, ebelp: it.ebelp, matnr: it.matnr, werks: it.werks, lgort: it.lgort, menge: n, smbln: doc.mblnr, sjahr: doc.mjahr, smblp: pad(i + 1, 4), ...at(doc, i) })) }); if (!x.ok) return; doc.gone = true; for (const { it, n } of parts) it.got = r3(it.got - n); plan(f, rng.int(1, 5), g => receive(g, po, parts.map(y => y.it))); });
    if (!lots.length && rng.chance(0.012)) plan(e, rng.int(1, 4), f => sendBack(f, po, doc, parts[0], 0));
    if (!po.calm) for (const { it } of parts) if (it.kind === '0' && rng.chance(M.priceChanged * M.priceChangeAfterReceipt)) plan(e, rng.int(1, 6), f => change(f, po, it, { netpr: r2(it.netpr * (1 + rng.int(2, 9) / 100)) }));
    const due = parts.map(x => x.it).filter(it => it.kind === '0' && (po.calm ? !rng.chance(0.01) : it.billed || !rng.chance(M.noInvoice * 0.5))); if (due.length) plan(e, Math.max(1, po.calm ? rng.int(2, 14) : rng.quantile(M.daysReceiptToInvoice)), f => bill(f, po, due, { doc }));
    for (const { it } of parts) if (it.kind === '2') for (let i = rng.int(1, 3); i > 0; i--) plan(e, rng.int(2, 30), f => takeOut(f, po, it, 0.3 + rng.next() * 0.6));
  }
  // Poor goods go back and are delivered again
  function sendBack(e, po, doc, { it, n: got }, i) {
    if (doc.gone || it.billed || it.kind !== '0') return; const n = WHOLE.has(it.meins) ? Math.max(1, Math.floor(got * 0.2)) : r3(Math.max(0.1, Math.floor(got * 2) / 10)); if (n >= got || !run(e, 'MIGO', store(po.p, e), { bwart: '122', budat: e.date, bldat: e.date, items: [{ ebeln: po.ebeln, ebelp: it.ebelp, matnr: it.matnr, werks: it.werks, lgort: it.lgort, menge: n, ...at(doc, i), grund: '0002' }] }).ok) return;
    it.got = r3(it.got - n); const rec = it.receipts.find(x => x.lfbnr === doc.mblnr && x.lfgja === doc.mjahr); if (rec) rec.n = r3(rec.n - n); plan(e, rng.int(5, 20), f => receive(f, po, [it]));
  }
  // The laboratory measures a sample. What it refuses is blocked, and later used after all or scrapped.
  function inspect(e, po, lots) {
    const user = who(po.p, 'qa', e, 'QA11'); for (const prueflos of lots) {
      const l = db.select('QALS', { PRUEFLOS: prueflos }, { fields: ['MATNR', 'WERK', 'LAGORTVORG', 'LMENGEZUB', 'STAT35'] })[0], bad = rng.chance(0.04), marks = db.select('QAMV', { PRUEFLOS: prueflos, SATZSTATUS: '0' }, { order: 'MERKNR', fields: ['MERKNR', 'TOLERANZOB', 'TOLERANZUN'] }); if (l.STAT35 || !l.LMENGEZUB) continue;
      if (marks.length && !run(e, 'QE51N', user, { prueflos, results: marks.map((k, i) => { const span = k.TOLERANZOB - k.TOLERANZUN, mid = (k.TOLERANZOB + k.TOLERANZUN) / 2 + (rng.next() - 0.5) * span * 0.4, w = span * (0.05 + rng.next() * 0.2); return { merknr: k.MERKNR, mean: r3(mid), min: r3(mid - w), max: bad && !i ? r3(k.TOLERANZOB + span * 0.15) : r3(mid + w) }; }) }).ok) continue;
      if (!bad) { run(e, 'QA11', user, { prueflos, code: rng.chance(0.08) ? 'A2' : 'A', post: { free: l.LMENGEZUB } }); continue; } if (!run(e, 'QA11', user, { prueflos, code: 'R', post: { blocked: l.LMENGEZUB } }).ok) continue;
      plan(e, rng.int(4, 20), f => { const it = { matnr: l.MATNR, werks: l.WERK, lgort: l.LAGORTVORG, menge: l.LMENGEZUB }; run(f, 'MIGO', store(po.p, f), { bwart: rng.chance(0.7) ? '343' : '555', budat: f.date, bldat: f.date, items: [{ ...it, kostl: po.p.kostl.store, grund: '0002' }] }); });
    }
  }
  function takeOut(e, po, it, share) {
    const have = db.one('MKOL', { MATNR: it.matnr, WERKS: it.werks, LGORT: it.lgort, CHARG: '', SOBKZ: 'K', LIFNR: po.v.lifnr })?.SLABS || 0, n = WHOLE.has(it.meins) ? Math.floor(have * share) : Math.floor(have * share * 10) / 10; if (n > 0) run(e, 'MIGO', store(po.p, e), { bwart: '201', budat: e.date, bldat: e.date, items: [{ matnr: it.matnr, werks: it.werks, lgort: it.lgort, menge: n, sobkz: 'K', lifnr: po.v.lifnr, kostl: rng.pick(centres(po.p)), ...receiver(sys, po.p, e.date, it.matnr) }] });
  }
  function bill(e, po, its, { doc, ahead } = {}) {
    if (doc?.gone) return; if (waits(po)) return plan(e, 3, f => bill(f, po, its, { doc, ahead })); const { p, v } = po, differs = po.calm ? 0.08 : V.invoicePriceDiffers * 1.35;
    const list = its.filter(i => !i.dead).map(it => {
      const rec = doc && it.receipts.find(x => x.lfbnr === doc.mblnr && x.lfgja === doc.mjahr); let n = r3((ahead ? it.menge : it.webre && rec ? rec.n : it.got) - it.billed); if (n <= 0) return null; if (!it.webre && !po.calm && rng.chance(V.invoiceQuantityDiffers)) n = WHOLE.has(it.meins) ? Math.ceil(n * 1.1) : r3(Math.round(n * 11) / 10);
      const price = it.netpr * (rng.chance(differs) ? 1 + rng.pick([-0.02, 0.01, 0.02, 0.03, 0.04, 0.06, 0.08, 0.12, 0.15]) : 1); return { it, n, x: { ebeln: po.ebeln, ebelp: it.ebelp, menge: n, wrbtr: Math.max(0.01, r2(n * price / it.peinh)), mwskz: it.mwskz, ...(it.webre && rec && { lfbnr: rec.lfbnr, lfgja: rec.lfgja, lfpos: rec.lfpos }) } };
    }).filter(Boolean); if (!list.length) return;
    const user = clerk(), bldat = po.early && ahead ? addDays(po.date, -rng.int(2, 15)) : addDays(e.date, -rng.int(0, Math.min(9, Math.max(0, daysBetween(po.date, e.date))))), xblnr = ref(v, e), x = { bukrs: '1000', lifnr: v.lifnr, bldat, budat: posted(e, [po.date, bldat, doc?.date || ''].sort().at(-1)), xblnr, items: list.map(l => l.x) }, r = run(e, 'MIRO', user, x); if (!r.ok) return;
    const inv = { belnr: r.result.belnr, gjahr: r.result.gjahr }, blocked = r.result.blocked?.length; for (const l of list) l.it.billed = r3(l.it.billed + l.n); if (bldat < po.date) seen.afterInvoice.push(...list.map(l => `${po.ebeln}/${l.it.ebelp}`));
    if (rng.chance(M.invoiceCancelled)) return plan(e, rng.int(0, 4), f => { const y = run(f, 'MR8M', user, { ...inv, budat: f.date }); if (!y.ok) return; for (const l of list) l.it.billed = r3(l.it.billed - l.n); const pair = [y.result.fi, y.result.original]; if (pair[0] && rng.chance(0.85)) plan(f, rng.int(1, 25), g => pair.every(d => db.count('BSIK', { BUKRS: '1000', LIFNR: v.lifnr, BELNR: d.belnr, GJAHR: d.gjahr })) && run(g, 'F-44', clerk(), { bukrs: '1000', lifnr: v.lifnr, budat: g.date, items: pair.map(d => ({ belnr: d.belnr, gjahr: d.gjahr, buzei: '001' })) })); plan(f, rng.int(1, 6), g => bill(g, po, its, { doc, ahead })); });
    if (blocked) plan(e, rng.int(3, 40), f => db.count('RBKP_BLOCKED', { BELNR: inv.belnr, GJAHR: inv.gjahr }) && (sys.approvals?.pay ?? ((g, u, y) => run(g, 'MRBR', u, y)))(f, clerk(), inv));
    else if (rng.chance(M.creditMemo)) plan(e, rng.int(5, 25), f => { const l = list[0], back = WHOLE.has(l.it.meins) ? Math.max(1, Math.round(l.n * 0.1)) : r3(Math.round(l.n) / 10); if (back > 0 && back <= l.n && run(f, 'MIRO', user, { ...x, credit: true, bldat: f.date, budat: f.date, xblnr: 'CN' + xblnr.slice(-8), items: [{ ...l.x, menge: back, wrbtr: Math.max(0.01, r2(l.x.wrbtr * back / l.n)) }] }).ok) l.it.billed = r3(l.it.billed - back); });
  }

  // ---------- what the stores keep ----------
  /* { s: sources, p, x, day: use a day, min, max, coming }. The use is the sales plan and what the departments take; after two months what really left the store counts as well. */
  const rows = new Map(), centres = p => [...p.kostl.make || [], p.kostl.office, p.kostl.repair, p.kostl.store].filter(Boolean), gauss = () => Math.sqrt(-2 * Math.log(1 - rng.next())) * Math.cos(2 * Math.PI * rng.next());
  for (const p of G.plants) {
    const list = [...offers].filter(([k, l]) => l[0].werks === p.werks && !planned.has(k)).map(([, s]) => ({ s, p, x: X.get(s[0].matnr), coming: [], sold: G.salesPlan?.get(`${s[0].matnr}|${p.werks}`) || 0 })).filter(y => y.x), used = list.filter(y => ['ERSA', 'VERP'].includes(y.x.type) && !y.sold), w = used.map(y => rng.chance(0.12) ? 0 : (y.x.need?.[p.werks] ? y.x.need[p.werks] * money(y.s[0]) : 1) * Math.exp(gauss() * 0.5)), all = sum(w);
    used.forEach((y, i) => { y.year = all ? USE[p.kind] * p.weight * w[i] / all / Math.max(0.01, money(y.s[0])) : 0; y.often = Math.min(9 * (0.4 + rng.next() * 1.4), WHOLE.has(y.x.meins) ? y.year : 1e9); }); for (const y of list) { y.plan = y.sold / 30.4 + (y.year || 0) / 365; level(y, y.plan); rows.set(y.x.matnr + p.werks, y); }
  }
  // A customer takes about 20,000 worth of one thing at once, so what is sold in few large lots needs more in the store.
  function level(y, day) { const value = day * 365 * money(y.s[0]), cover = value > 2e6 ? 14 : value > 6e5 ? 25 : value > 2e5 ? 40 : value > 5e4 ? 75 : value > 1e4 ? 130 : 220, u = y.x.meins; y.day = day; const need = day * ((y.s[0].plifz || 10) + V.safetyDays), lump = y.sold ? Math.max(1, 12000 / money(y.s[0])) : 0; y.min = day ? Math.max(1, round(need + Math.sqrt(need * lump), u)) : 0; y.max = day ? Math.max(y.min + 1, round(y.min + day * cover, u)) : 0; }
  // What left the stores in the last sixty days, for all plants in one read: the reorder points follow it.
  function review(e) {
    const from = addDays(e.date, -60), out = new Map(db.query(`SELECT "MATNR"||"WERKS" k,SUM("MENGE") n FROM "MSEG" WHERE "MANDT"='800' AND "BUDAT_MKPF">=? AND "SHKZG"='H' AND "BWART" IN ('201','261','601','641','351','551') AND "SOBKZ"='' AND "WERKS" IN (${G.plants.map(p => `'${p.werks}'`)}) GROUP BY 1`, from).map(x => [x.k, x.n])); for (const [k, y] of rows) level(y, Math.max(y.plan * 0.35, (y.plan + 2 * (out.get(k) || 0) / 60) / 3));
  }
  const owed = Object.fromEntries(G.plants.map(p => [p.werks, { cons: rng.next(), direct: rng.next(), service: rng.next() }])), missing = y => round(y.max - y.sure, y.x.meins), value = () => rng.quantile(M.itemValueEur) * V.inrPerEur, qty = (val, s) => round(val / money(s), X.get(s.matnr).meins);
  function desk(e, p) {
    const have = new Map(db.query(`SELECT "MATNR" m,SUM("LABST"+"INSME") n FROM "MARD" WHERE "MANDT"='800' AND "WERKS"=? GROUP BY 1`, p.werks).map(x => [x.m, x.n])), mine = [...rows.values()].filter(y => y.p === p && y.max), orders = new Map(), taken = new Set(), pick = y => { const all = y.s.filter(s => ready(s, e.date)); return all.length > 1 && rng.chance(0.2) ? rng.pick(all) : all[0]; };
    for (const y of mine) { y.coming = y.coming.filter(z => z.until >= e.date && z.left() > 0); y.sure = (have.get(y.x.matnr) || 0) + sum(y.coming, z => z.left()); }
    for (const y of mine.filter(y => y.sure <= y.min).sort((a, b) => a.sure / a.min - b.sure / b.min)) { const s = pick(y); if (!s) continue; const l = orders.get(s.lifnr) || []; orders.set(s.lifnr, l); if (l.length < V.maxItems) { l.push({ y, s, n: missing(y) }); taken.add(y); } }
    for (const [lifnr, l] of orders) { const n = lines(); if (n > l.length) for (const y of mine.filter(y => !taken.has(y) && y.sure < y.min + (y.max - y.min) * 0.5).sort((a, b) => a.sure / a.max - b.sure / b.max)) { if (l.length >= n) break; const s = y.s.find(s => s.lifnr === lifnr && ready(s, e.date)); if (s) { l.push({ y, s, n: missing(y) }); taken.add(y); } } }
    const o = owed[p.werks]; for (const l of orders.values()) { for (const { y, n } of l) y.coming.push({ left: () => n, until: addDays(e.date, 3) }); plan(e, 0, f => order(f, p, l)); const n = l.length * 1.25; o.cons += n * M.consignment; o.direct += n * V.costCentreShare; o.service += n * M.service; }
    while (o.cons >= 1) { const l = G.consignment.filter(s => s.werks === p.werks && ready(s, e.date)); if (!l.length) break; const s0 = rng.pick(l), want = rng.shuffle(l.filter(s => s.lifnr === s0.lifnr)).slice(0, lines()).map(s => ({ s, n: qty(value() * V.smallOrders, s) })); o.cons -= want.length; plan(e, 0, f => order(f, p, want, 'cons')); }
    while (o.direct >= 1) { const l = mine.filter(y => y.year && ready(y.s[0], e.date) && V1.get(y.s[0].lifnr).group !== 'ZIMP'); if (!l.length) break; const y0 = rng.pick(l), want = [y0, ...rng.shuffle(l.filter(y => y !== y0 && y.s[0].lifnr === y0.s[0].lifnr))].slice(0, lines()).map(y => ({ s: y.s[0], n: qty(value() * V.smallOrders, y.s[0]) })); o.direct -= want.length; plan(e, 0, f => order(f, p, want, 'direct')); }
    while (o.service >= 1) { o.service--; plan(e, 0, f => service(f, p)); }
  }
  // The departments fetch what they need, up to six things on one slip
  function fetch(e, p) {
    const slips = new Map(); for (const y of rows.values()) if (y.p === p && y.often && rng.chance(y.often / 52)) { const k = rng.pick(centres(p)); if (!slips.has(k)) slips.set(k, []); slips.get(k).push({ y, n: y.year / y.often * (0.3 + rng.next() * 1.4) }); }
    for (const [kostl, l] of slips) for (let i = 0; i < l.length; i += 6) plan(e, rng.int(0, 4), f => {
      const items = l.slice(i, i + 6).map(({ y, n }) => { const b = db.select('MARD', { MATNR: y.x.matnr, WERKS: p.werks, LABST: { op: '>', v: 0 } }, { order: 'LABST DESC', limit: 1, fields: ['LGORT', 'LABST'] })[0], m = b && Math.min(num(n, y.x.meins), WHOLE.has(y.x.meins) ? Math.floor(b.LABST) : b.LABST); return m > 0 && { matnr: y.x.matnr, werks: p.werks, lgort: b.LGORT, menge: m, kostl, ...receiver(sys, p, f.date, kostl) }; }).filter(Boolean); if (items.length) run(f, 'MIGO', store(p, f), { bwart: '201', budat: f.date, bldat: f.date, items });
    });
  }
  function service(e, p) {
    const mine = (G.services || []).filter(s => s.werks === p.werks && s.po && !s.monthly && ready({ lifnr: s.lifnr }, e.date)); if (!mine.length) return; const s = rng.pick(mine), v = V1.get(s.lifnr), txt = s.txt.slice(0, 40), val = r2(Math.round(s.typical * (0.5 + rng.next() * 1.1) / 50) * 50) || 500, user = who(p, 'buyer', e, 'ME21N');
    const r = run(e, 'ME21N', user, { bsart: 'NB', bukrs: '1000', ekorg: c.ekorg, ekgrp: c.ekgrp[1], lifnr: v.lifnr, bedat: e.date, items: [{ txz01: txt, matkl: s.matkl, hkont: s.hkont, menge: 1, meins: 'LE', netpr: val, werks: p.werks, eindt: addDays(e.date, 20), mwskz: tax(v, { mwskz: s.mwskz, werks: p.werks }), pstyp: '9', knttp: 'K', kostl: s.kostl || rng.pick(centres(p)) }] }); if (!r.ok) return; const po = { ebeln: r.result.ebeln, v, bukrs: '1000', buyer: user, date: e.date };
    h.release(e, po, f0 => plan(f0, rng.quantile(M.daysOrderToReceipt), f => { const got = run(f, 'ML81N', who(p, 'requester', f, 'ML81N'), { ebeln: po.ebeln, ebelp: '00010', budat: f.date, value: val, text: txt }); if (!got.ok) return; const k = db.one('EKPO', { EBELN: po.ebeln });
      plan(f, Math.max(1, rng.quantile(M.daysReceiptToInvoice)), g => run(g, 'MIRO', clerk(), { bukrs: '1000', lifnr: v.lifnr, bldat: addDays(g.date, -rng.int(0, 2)), budat: g.date, xblnr: ref(v, g), items: [{ ebeln: po.ebeln, ebelp: '00010', menge: 1, wrbtr: val, mwskz: k.MWSKZ, ...(k.WEBRE && { lfbnr: got.result.lblni || got.result.mblnr, lfgja: got.result.mjahr, lfpos: '0001' }) }] })); }));
  }
  // Once a week the buyers turn the requisitions of the planning run into orders, one for each supplier. All plants in one read.
  const tried = new Map(); function fromPlan(e) {
    const by = new Map(); for (const x of db.query(`SELECT "BANFN" b,"BNFPO" i,"MATNR" m,"WERKS" w,"MENGE"-"BSMNG" n,"LFDAT" d FROM "EBAN" WHERE "MANDT"='800' AND "EBAKZ"='' AND "LOEKZ"='' AND "ESTKZ"='B' AND "FRGRL"='' AND "WERKS" IN (${G.plants.map(p => `'${p.werks}'`)}) AND "FRGDT"<=? ORDER BY 1`, addDays(e.date, 6))) {
      const all = (offers.get(x.m + x.w) || []).filter(s => ready(s, e.date)), t = tried.get(x.b) || 0; if (!all.length) continue; tried.set(x.b, t + 1); const s = all[t ? t % all.length : all.length > 1 && rng.chance(0.12) ? 1 : 0], k = x.w + s.lifnr; if (!by.has(k)) by.set(k, []); by.get(k).push({ s, n: x.n, banfn: x.b, bnfpo: x.i, eindt: [x.d, addDays(e.date, Math.max(2, Math.round((s.plifz || 8) * 0.8)))].sort().at(-1) });
    }
    for (const l of by.values()) for (let i = 0; i < l.length; i += 12) plan(e, rng.int(0, 1), f => order(f, P.get(l[0].s.werks), l.slice(i, i + 12), 'plan'));
  }

  for (let d = c.start; d <= last; d = addDays(d, 1)) {
    const wd = weekday(d); if (d.slice(6) === '01' && daysBetween(c.start, d) > 58) q.push(d, '001500', review); if (wd === 1) plan(d, 0, fromPlan);
    for (const p of G.plants) { if (!off(d) && (wd === 1 + p.nr % 3 || wd === 4 + p.nr % 2)) q.push(d, `08${pad(rng.int(0, 59), 2)}${pad(rng.int(0, 59), 2)}`, e => desk(e, p)); if (wd === 1) q.push(d, '074000', e => fetch(e, p)); }
  }
}
// Quicker access for all topics that work with this master data, and what every plant needs in a month: the plan of the sales department, then down the parts lists.
const index = G => { G.byVendor = new Map(G.vendors.map(v => [v.lifnr, v])); G.byMat = new Map(G.materials.map(x => [x.matnr, x])); };
function master(sys) {
  const G = sys.group; index(G); if (!G.goods.length) return; const { all } = salesPlan(G), add = (x, w, n) => { x.need[w] = (x.need[w] || 0) + n; };
  for (const x of G.materials) if (!x.idle) x.need = {}; for (const [k, n] of all) { const [m, w] = k.split('|'); add(G.byMat.get(m), w, n); }
  for (const level of [0, 1, 2, 3]) for (const x of G.materials) if (x.level === level && !x.idle) for (const i of x.bom || []) { const y = G.byMat.get(i.matnr); if (!i.bulk && !y.idle) add(y, x.home, (x.need[x.home] || 0) * i.menge * 1.02); }
}
export default { master, opening: (sys, c) => { index(sys.group); opening(sys, c); }, history };
