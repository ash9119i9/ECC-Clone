// Logistics invoice verification: MIRO, MR8M, MRBR, consignment settlement MRKO and the GR/IR account maintenance MR11.
import { r2, r3, sum, pad, fiscal, addDays, daysBetween } from '../core/util.js';
import { post, changeDocument, shownRate, storedRate } from './fi-post.js';
import { taxLines, taxSide, terms as paymentTerms } from './fi.js';
import { bill, taxed } from './habits.js';
import { account, assigned, assignment, checkPeriod, costKey, history, infoRecord, line, orderOwner, orderValue, owed, owned, ownerKey, perPrice, position, priceQty, purchaseOrder, rateOn, sameRef, take, toBase, valuate } from './mm-inventory.js';

// RBKP-KURSF is the rate for one unit of money, as in BKPF. Read back, it becomes the rate post() works with. They differ only for currencies without two decimals (TCURX).
const rateOf = (ctx, rb) => storedRate(ctx.db, { ...rb, HWAER: company(ctx, rb.BUKRS).WAERS }) || 1;
const REASONS = ['SPGRP', 'SPGRM', 'SPGRT']; // price, quantity, date
const awkey = r => r.BELNR + r.GJAHR;
const company = (ctx, bukrs) => ctx.db.one('T001', { BUKRS: bukrs }) || ctx.error('F5', '165', `Company code ${bukrs} is not defined`);
const accountingDoc = (ctx, rb) => ctx.db.one('BKPF', { AWTYP: 'RMRP', AWKEY: awkey(rb), BUKRS: rb.BUKRS });
const header = (ctx, p) => ctx.db.one('RBKP', { BELNR: p.belnr, GJAHR: p.gjahr }) || ctx.error('M8', '451', 'Document does not exist');

// Who an order item is paid for: ass, the account assignment that is charged at once, or owner, whose stock has its own value (EBEW, QBEW). kn is the row in EKKN for both.
const sides = (ctx, po) => { const kn = po.KNTTP ? assignment(ctx, po) : null, owner = orderOwner(ctx, po, kn); return { kn, owner, ass: owner ? null : kn }; };
const india = t001 => t001.LAND1 === 'IN';

// ---------- Tolerances, T169G ----------
// A limit works when "check limit" is set. With neither flag set, a value above zero counts.
function limits(ctx, bukrs, key) {
  const t = ctx.db.one('T169G', { BUKRS: bukrs, TOLSL: key }); if (!t) return null;
  const on = (v, ja, ne) => ja || (!ne && v > 0) ? v : Infinity;
  return { low: on(t.WERT1, t.XW1JA, t.XW1NE), high: on(t.WERT2, t.XW2JA, t.XW2NE), lowPct: on(t.PROZ1, t.XP1JA, t.XP1NE), highPct: on(t.PROZ2, t.XP2JA, t.XP2NE) };
}
const outside = (l, value, pct) => !!l && (value > 0 ? value > l.high || pct > l.highPct : value < 0 && (-value > l.low || -pct > l.lowPct));
/* Blocking reasons for one invoice item. w: invoiced net amount, expected: what the order says, both in document currency.
   received, invoiced: totals for the PO item (or for the goods receipt with GR-based invoice verification), this invoice included. */
function blockingReasons(ctx, bukrs, { po, w, expected, received, invoiced, kursf, budat }) {
  const out = [], diff = r2((w - expected) * kursf);
  if (outside(limits(ctx, bukrs, 'PP'), diff, expected ? (w - expected) / expected * 100 : 100)) out.push('SPGRP');
  if (po.WEPOS && !po.WEUNB) {
    const over = r3(invoiced - received), value = r2(orderValue(po, over) * kursf);
    if (over > 0) {
      const key = received > 0 ? 'DQ' : 'DW', l = limits(ctx, bukrs, key); // DW: nothing received yet. Without a DW entry SAP always blocks.
      if (key === 'DW' && !l ? true : outside(l, value, received > 0 ? over / received * 100 : 0)) out.push('SPGRM');
    }
  }
  const st = limits(ctx, bukrs, 'ST');
  if (st) { const e = ctx.db.one('EKET', { EBELN: po.EBELN, EBELP: po.EBELP }); if (e && e.EINDT > budat && r2(daysBetween(budat, e.EINDT) * w * kursf) > st.high) out.push('SPGRT'); }
  return out;
}

// ---------- MIRO ----------
/* Besides goods: an item with `kschl` is a planned delivery cost of the order item (freight, customs). It may come from any vendor and in any currency.
   beznk: delivery costs nobody planned, shared out over the items by value. importTax: [{ mwskz, base }], tax on imports that the customs office collects on a value of its own. */
function MIRO(ctx, p) {
  const budat = p.budat || ctx.date, bldat = p.bldat || budat, s = p.credit ? -1 : 1, items = p.items || [];
  if (!items.length) ctx.error('M8', '603', 'No invoice items selected');
  const first = purchaseOrder(ctx, items[0].ebeln).ko, bukrs = p.bukrs || first.BUKRS, t001 = company(ctx, bukrs), lifnr = p.lifnr || first.LIFNR, waers = p.waers || (items.every(it => it.kschl) ? t001.WAERS : first.WAERS);
  checkPeriod(ctx, bukrs, budat);
  const { gjahr } = ctx.fiscal(p.bukrs, budat), kursf = first.KUFIX && waers === first.WAERS ? first.WKURS : rateOn(ctx, waers, t001.WAERS, budat), xblnr = (p.xblnr || '').slice(0, 16);
  const belnr = p.parked?.invoice || ctx.number('RE_BELEG', '01', { year: gjahr }), id = { BELNR: belnr, GJAHR: gjahr }, net = new Map(), blocked = new Set();
  const doc = { bukrs, budat, bldat, s, kursf, waers, xblnr, id, lines: [], t001, period: ctx.fiscal(p.bukrs, budat), parked: p.parked };
  items.forEach((it, i) => {
    const w = r2(it.wrbtr); if (!(w > 0)) ctx.error('F5', '696', 'Enter an amount');
    const { ko, po } = purchaseOrder(ctx, it.ebeln, it.ebelp);
    if (ko.BUKRS !== bukrs) ctx.error('M8', '023', `Purchase order ${ko.EBELN} not created in company code ${ko.BUKRS}`);
    if (it.kschl) { const mwskz = it.mwskz || po.MWSKZ; net.set(mwskz, r2((net.get(mwskz) || 0) + w)); return costItem(ctx, doc, ko, po, it, i, w, mwskz); }
    if (ko.LIFNR !== lifnr && ko.LIFRE !== lifnr) ctx.error('M8', '286', `Different invoicing party ${ko.LIFRE || ko.LIFNR} planned in purchase order ${ko.EBELN}`);
    if (ko.WAERS !== waers) ctx.error('M8', '095', `Currency entered differs from currency ${ko.WAERS} in PO ${ko.EBELN}`);
    if (!po.REPOS) ctx.error('ME', '714', `No invoice expected for item ${po.EBELP} of purchasing document ${po.EBELN}`);
    const mwskz = it.mwskz || po.MWSKZ; net.set(mwskz, r2((net.get(mwskz) || 0) + w));
    for (const r of invoiceItem(ctx, doc, ko, po, it, i, w, mwskz)) blocked.add(r);
  });
  const other = r2(p.beznk || 0); if (other) unplanned(ctx, doc, items, other), net.set([...net.keys()][0], r2([...net.values()][0] + other));

  return finish(ctx, doc, { lifnr, net, beznk: other, importTax: p.importTax, gross: p.gross, zterm: p.zterm || (lifnr === first.LIFNR ? first.ZTERM : ''), zlspr: p.zlspr, reasons: [...blocked], ekgrp: first.EKGRP, bktxt: p.bktxt, text: p.text, noted: p.noted });
}
// The end of every vendor invoice. The item lines are in doc.lines already; here come tax, vendor line, RBKP and the accounting document. net: net amount by tax code.
function finish(ctx, doc, { lifnr, net, gross: given, zterm, zlspr, reasons = [], ekgrp, bktxt, text, noted: before = {}, beznk = 0, importTax = [] }) {
  const { db } = ctx, { bukrs, budat, bldat, s, kursf, waers, xblnr, id, lines, t001 } = doc, other = s > 0 ? 'S' : 'H', taxes = []; let tax = 0;
  for (const [mwskz, base] of [...net, ...importTax.map(t => [t.mwskz, t.base])]) for (const t of taxLines(ctx, bukrs, mwskz, base, bldat)) {
    const hw = r2(t.hwste * kursf), side = taxSide(t, other); tax = r2(tax + (t.owed ? -t.hwste : t.hwste));
    lines.push({ bschl: side === 'S' ? '40' : '50', shkzg: side, koart: 'S', hkont: t.hkont, wrbtr: t.hwste, dmbtr: hw, mwskz, ktosl: t.ktosl, XAUTO: 'X' });
    taxes.push({ ...t, shkzg: side, hwbas: r2(base * kursf), hwste: hw });
  }
  // The vendor's gross amount must agree with items and tax. A small rest, within tolerance key BD, is written off.
  const total = r2(sum([...net.values()]) + tax), gross = r2(given ?? total), rest = r2(gross - total);
  if (rest) {
    const l = limits(ctx, bukrs, 'BD'), hw = r2(rest * kursf);
    if (!l || outside(l, hw, 0) || (hw > 0 ? l.high : l.low) === Infinity) ctx.error('M8', '534', `Balance not zero: ${rest} ${waers} debits: ${total} credits: ${gross}`);
    lines.push(line('DIF', account(ctx, t001.KTOPL, 'DIF', { shkzg: s * hw > 0 ? 'S' : 'H' }), s * hw, s * rest));
  }
  duplicateCheck(ctx, { bukrs, lifnr, xblnr, bldat, waers, gross, shkzg: s > 0 ? 'H' : 'S' });

  // Two kinds of block. RBKP-ZLSPR holds only what a person (or the payment terms) set. A block for a difference is in RBKP_BLOCKED, in RSEG-SPGR* and, as R, on the vendor item.
  const terms = paymentTerms(ctx, zterm || db.one('LFB1', { LIFNR: lifnr, BUKRS: bukrs })?.ZTERM || '', { bldat, budat }), manual = zlspr || terms.zlspr || '';
  const note = ctx.tcode === 'MIRO' ? bill(ctx, { bukrs, lifnr, bldat, xblnr, land: t001.LAND1 }) : before, { REINDAT, SGTXT = text, ...noted } = note, xmwst = ctx.tcode === 'MIRO' && tax ? taxed(ctx, lifnr + xblnr) : '', due = addDays(terms.zfbdt, terms.zbd3t || terms.zbd2t || terms.zbd1t || 0), codes = [...net.keys()], dmbtr = r2(sum(lines, l => l.shkzg === other ? l.dmbtr : -l.dmbtr));
  lines.unshift({ bschl: s > 0 ? '31' : '21', shkzg: s > 0 ? 'H' : 'S', koart: 'K', lifnr, wrbtr: gross, dmbtr, mwskz: codes.length > 1 ? '**' : codes[0], ...terms, zlspr: reasons.length ? 'R' : manual, sgtxt: SGTXT, ...noted });
  db.insert('RBKP', { ...id, BLART: 'RE', BLDAT: bldat, BUDAT: budat, USNAM: ctx.user, TCODE: ctx.tcode, CPUDT: ctx.date, CPUTM: ctx.time, VGART: 'RD', XBLNR: xblnr, BUKRS: bukrs, LIFNR: lifnr, WAERS: waers, KURSF: waers === t001.WAERS ? 1 : shownRate(db, waers, t001.WAERS, kursf), RMWWR: gross, WMWST1: tax, MWSKZ1: codes[0], MWSKZ2: codes[1], ZTERM: terms.zterm, ZBD1T: terms.zbd1t, ZBD1P: terms.zbd1p, ZBD2T: terms.zbd2t, ZBD2P: terms.zbd2p, ZBD3T: terms.zbd3t,
    XRECH: s > 0 ? 'X' : '', BEZNK: beznk, BKTXT: bktxt, XRBTX: codes.length > 1 ? 'X' : '', RBSTAT: '5', ZLSPR: manual, ZFBDT: terms.zfbdt, REINDAT, SGTXT, ...noted, XMWST: xmwst, WWERT: waers === t001.WAERS ? '' : budat });
  for (const kind of [reasons.length && 'A', manual && 'M']) if (kind) db.insert('RBKP_BLOCKED', { MRM_ZLSPR: kind, BUKRS: bukrs, GJAHR: id.GJAHR, LIFNR: lifnr, BELNR: id.BELNR, USNAM: ctx.user, BUDAT: budat, EKGRP: ekgrp, FAELL: due });
  const fi = post(ctx, { ...(doc.parked && { parked: { belnr: doc.parked.belnr } }), reindat: REINDAT, xmwst, bukrs, blart: 'RE', bldat, budat, waers, kursf, xblnr, bktxt, awtyp: 'RMRP', awkey: awkey(id), glvor: 'RMRP', lines: lines.map(l => l.ktosl === 'BSX' ? { ...l, BUSTW: 'RE01', ERFMG: l.menge, ERFME: l.menge ? l.meins : '' } : l), taxes });
  const v = india(t001) && db.select('BSEG', { BUKRS: bukrs, BELNR: fi.belnr, GJAHR: fi.gjahr || id.GJAHR, KOART: 'K' }, { fields: ['GST_PART', 'PLC_SUP', 'BUPLA'], limit: 1 })[0]; if (v?.GST_PART) db.update('RBKP', id, v);
  if (reasons.includes('SPGRP')) ctx.raise('BUS2081', id.BELNR + id.GJAHR, 'BLOCKEDPRICE', { program: 'SAPLMR1M' });
  return { belnr: id.BELNR, gjahr: id.GJAHR, blocked: reasons, accounting: fi.belnr };
}

const typed = po => po.BWTAR ? { BWTAR: po.BWTAR } : {}; // the valuation type of an item, on all its lines
// What an invoice adds to (or takes off) the value of an item after its receipt: to the assigned cost, or to stock as far as stock is left, the rest to price differences.
function revalue(ctx, doc, po, diff, diffW, q, x) {
  const { t001, period } = doc; if (!diff && !diffW) return 0;
  const { ass, owner } = sides(ctx, po); if (ass) { doc.lines.push({ ...assigned(ass, diff, diffW), ...x }); return 0; }
  const val = valuate(ctx, { matnr: po.MATNR, bwkey: po.WERKS, dv: diff, cover: toBase(po, q), period, owner, charg: po.BWTAR }), bk = { bwkey: po.WERKS, bklas: val.m.BKLAS }, prd = r2(diff - val.bsx), sw = diff ? r2(diffW * val.bsx / diff) : 0;
  if (val.bsx) doc.lines.push({ ...line('BSX', account(ctx, t001.KTOPL, 'BSX', bk), val.bsx, sw), ...x, prctr: val.prctr, BUSTW: 'RE01', VPRSV: val.m.VPRSV, ...owned(owner) }); if (prd) doc.lines.push({ ...line('PRD', account(ctx, t001.KTOPL, 'PRD', { ...bk, shkzg: prd > 0 ? 'S' : 'H' }), prd, r2(diffW - sw)), ...x, prctr: val.prctr, ...owned(owner) }); return val.bsx;
}
// One planned delivery cost: clears what the receipts put on the clearing account (EKBZ). The rest is a difference in the value of the goods.
function costItem(ctx, doc, ko, po, it, i, w, mwskz) {
  const { db } = ctx, { s, kursf, id, bukrs, t001 } = doc, key = { EBELN: po.EBELN, EBELP: po.EBELP }, k = db.select('KONV', { KNUMV: ko.KNUMV, KPOSN: pad(po.EBELP, 6), KSCHL: it.kschl })[0]; if (!k) ctx.error('M8', '014', `No delivery costs exist for purchase order ${po.EBELN} ${po.EBELP}`);
  const cost = { STUNR: k.STUNR, ZAEHK: k.ZAEHK }, p = { q: 0, v: 0, irq: 0 }; for (const z of db.select('EKBZ', { ...key, ...cost })) { const d = (z.VGABE === '1') === (z.SHKZG === 'S') ? 1 : -1; p.q += d * z.MENGE; p.v += d * z.AREWR; if (z.VGABE === '2') p.irq -= d * z.MENGE; }
  const openQ = r3(s * p.q), openV = r2(s * p.v), q = r3(it.menge ?? Math.max(openQ, 0)), t = take(openQ, openV, 0, q), iv = r2(w * kursf), cw = kursf === 1 ? t.v : r2(t.v / kursf), x = { matnr: po.MATNR, werks: po.WERKS, ebeln: po.EBELN, ebelp: po.EBELP, mwskz, ...typed(po) };
  const diff = r2(s * (iv - t.v)), kvsl = costKey(ctx, ko, po, cost), shkzg = s > 0 ? 'S' : 'H', buzei = pad(i + 1, 6); if (t.v) doc.lines.push({ ...line(kvsl, account(ctx, t001.KTOPL, kvsl, { bwkey: po.WERKS, shkzg }), s * t.v, s * cw), ...x, menge: q, meins: po.MEINS });
  const toStock = revalue(ctx, doc, po, diff, r2(s * (w - cw)), q || p.irq || po.MENGE, x);
  db.insert('RSEG', { ...id, BUZEI: buzei, ...key, MATNR: po.MATNR, BWKEY: po.WERKS, BUKRS: bukrs, WERKS: po.WERKS, WRBTR: w, SHKZG: shkzg, MWSKZ: mwskz, MENGE: q, BSTME: po.MEINS, BPMNG: priceQty(po, q), BPRME: po.BPRME, MEINS: po.LMEIN || po.MEINS, PSTYP: po.PSTYP, KNTTP: po.KNTTP, XEKBZ: 'X', KSCHL: k.KSCHL, ...cost, BUSTW: 'RE01', XLIFO: '', MATBF: po.MATNR, STOCK_POSTING: toStock, SGTXT: it.text, HSN_SAC: india(t001) ? po.J_1BNBM : '' });
  db.insert('EKBZ', { ...key, ...cost, VGABE: '2', ...id, BUZEI: buzei.slice(2), BEWTP: 'M', BUDAT: doc.budat, MENGE: q, BPMNG: priceQty(po, q), DMBTR: iv, WRBTR: w, WAERS: doc.waers, AREWR: t.v, AREWW: cw, SHKZG: shkzg, XBLNR: doc.xblnr, LIFNR: k.LIFNR, KSCHL: k.KSCHL, HSWAE: t001.WAERS, REEWR: iv, REFWR: w, CPUDT: ctx.date, CPUTM: ctx.time, ERNAM: ctx.user, WKURS: kursf });
}
function unplanned(ctx, doc, items, total) {
  const base = sum(items, it => it.wrbtr); let left = total;
  items.forEach((it, i) => {
    const w = i === items.length - 1 ? left : r2(total * it.wrbtr / base), { po } = purchaseOrder(ctx, it.ebeln, it.ebelp); left = r2(left - w); const s = doc.s; revalue(ctx, doc, po, r2(s * w * doc.kursf), s * w, it.menge || po.MENGE, { matnr: po.MATNR, werks: po.WERKS, ebeln: po.EBELN, ebelp: po.EBELP, mwskz: it.mwskz || po.MWSKZ, ...typed(po) });
    ctx.db.update('RSEG', { ...doc.id, BUZEI: pad(i + 1, 6) }, { BNKAN: w });
  });
}
// One invoice item: RSEG, order history, the GR/IR line and the price difference. Returns the blocking reasons.
function invoiceItem(ctx, doc, ko, po, it, i, w, mwskz) {
  const { db } = ctx, { s, kursf, id, bukrs, t001, period } = doc, service = po.PSTYP === '9', rows = history(ctx, po.EBELN, po.EBELP), { kn, owner, ass } = sides(ctx, po), viaGrir = po.WEPOS && !po.WEUNB && po.PSTYP !== '1';
  let ref = null;
  if (po.WEBRE && viaGrir) {
    if (!it.lfbnr) ctx.error('M8', '312', 'No goods receipt exists: You cannot enter the invoice');
    ref = rows.find(r => r.VGABE === '1' && (!it.lfgja || r.GJAHR === it.lfgja) && ((r.LFBNR === it.lfbnr && (!it.lfpos || r.LFPOS === pad(it.lfpos, 4))) || (r.BELNR === it.lfbnr && (!it.lfpos || r.BUZEI === pad(it.lfpos, 4)))));
    if (!ref) ctx.error('M8', '429', `Enter a reference to a valid goods receipt (line ${po.EBELP})`);
  }
  const pos = position(rows, ref), later = it.menge === 0, iv = r2(w * kursf); // quantity 0 is a subsequent debit or credit: value only
  const openQ = r3(s * pos.q), openV = r2(s * pos.v), openW = r2(s * pos.w);
  let q = later ? 0 : r3(it.menge ?? (viaGrir ? Math.max(openQ, 0) : po.MENGE)), t;
  if (service && !later) { t = openQ > 0 && openW > 0 ? w >= openW ? { q: openQ, v: openV, w: openW } : { q: r3(openQ * w / openW), v: r2(openV * w / openW), w } : { q: 0, v: 0, w: 0 }; q = t.q || r3(w / (po.NETPR / po.PEINH || 1)); } // services are settled by value
  else t = viaGrir ? take(openQ, openV, openW, q) : { q: 0, v: 0, w: 0 };
  if (!later && !(q > 0)) ctx.error('M8', '137', 'Posting with quantity zero not allowed');
  if (ref && s > 0 && q > Math.max(openQ, 0)) ctx.error('M8', '504', 'Quantity invoiced greater than goods receipt quantity');
  if (s < 0 && q > (po.RETPO ? openQ : pos.irq)) ctx.error('M8', '080', 'Reversal quantity greater than quantity invoiced to date');

  // What was received is cleared at its receipt value. What is invoiced before the receipt stays on GR/IR at the invoice price.
  let clearW = 0, clearV = 0;
  if (viaGrir && !later) { const rest = r3(q - t.q), rw = service && t.q ? 0 : !t.q ? w : r2(w * rest / q); clearW = r2(t.w + rw); clearV = r2(t.v + (rest === q ? iv : rw * kursf)); }
  const priceV = r2((w - clearW) * kursf), fx = kursf === 1 ? 0 : r2(iv - clearV - priceV), kdm = fx && !ass ? account(ctx, t001.KTOPL, 'KDM', { bwkey: po.WERKS, optional: true, shkzg: s * fx > 0 ? 'S' : 'H' }) : null;
  const diff = r2(s * (iv - clearV - (kdm ? fx : 0))), diffW = r2(s * (w - clearW)), x = { matnr: po.MATNR, werks: po.WERKS, ebeln: po.EBELN, ebelp: po.EBELP, mwskz, ...typed(po) }, unit = { menge: q, meins: po.MEINS };
  if (clearV || clearW) doc.lines.push({ ...line('WRX', account(ctx, t001.KTOPL, 'WRX', { bwkey: po.WERKS, shkzg: s > 0 ? 'S' : 'H' }), s * clearV, s * clearW), ...x, ...unit, ...(q && perPrice(po, q)) });
  if (kdm) doc.lines.push({ ...line('KDM', kdm, s * fx, 0), ...x });
  let toStock = 0, val = null;
  if (ass) { if (diff || diffW) doc.lines.push({ ...assigned(ass, diff, diffW), ...x, ...(viaGrir ? {} : unit) }); }
  else {
    val = valuate(ctx, { matnr: po.MATNR, bwkey: po.WERKS, dv: diff, cover: toBase(po, q || pos.irq), period, owner, charg: po.BWTAR }); toStock = val.bsx;
    x.prctr = val.prctr; Object.assign(x, owned(owner)); const prd = r2(diff - toStock), bk = { bwkey: po.WERKS, bklas: val.m.BKLAS }, sw = diff ? r2(diffW * toStock / diff) : 0;
    if (toStock) doc.lines.push({ ...line('BSX', account(ctx, t001.KTOPL, 'BSX', bk), toStock, sw), ...x, VPRSV: val.m.VPRSV });
    if (prd) doc.lines.push({ ...line('PRD', account(ctx, t001.KTOPL, 'PRD', { ...bk, shkzg: prd > 0 ? 'S' : 'H' }), prd, r2(diffW - sw)), ...x });
  }

  const invoiced = r3(pos.irq + s * q), expected = later ? w : service && t.w ? t.w : po.PSTYP === '1' ? limitLeft(ctx, po, rows, w) : service ? w : orderValue(po, q);
  const why = s < 0 || later ? [] : blockingReasons(ctx, bukrs, { po, w, expected, received: pos.grq, invoiced, kursf, budat: doc.budat });
  const total = r3(position(rows).irq + s * q), final = po.PSTYP !== '1' && ko.BSTYP !== 'L' && !later && (po.RETPO ? -total : total) >= po.MENGE ? 'X' : ''; if (!later && final !== po.EREKZ && po.PSTYP !== '1') db.update('EKPO', { EBELN: po.EBELN, EBELP: po.EBELP }, { EREKZ: final });
  const buzei = pad(i + 1, 6), refKey = ref ? { LFBNR: ref.LFBNR, LFGJA: ref.LFGJA, LFPOS: ref.LFPOS } : {}, shkzg = s > 0 ? 'S' : 'H';
  db.insert('RSEG', { ...id, BUZEI: buzei, EBELN: po.EBELN, EBELP: po.EBELP, ZEKKN: kn?.ZEKKN || 0, MATNR: po.MATNR, BWKEY: po.WERKS, BUKRS: bukrs, WERKS: po.WERKS, WRBTR: w, SHKZG: shkzg, MWSKZ: mwskz, MENGE: q, BSTME: po.MEINS, BPMNG: priceQty(po, q), BPRME: po.BPRME, MEINS: po.LMEIN || po.MEINS, PSTYP: po.PSTYP, KNTTP: po.KNTTP,
    BWTAR: po.BWTAR, BKLAS: val?.m.BKLAS, LBKUM: val?.m.LBKUM || 0, SALK3: val?.m.SALK3 || 0, VMSAL: val?.m.VMSAL || 0, VRKUM: val?.m.VMKUM || 0, EREKZ: final, EXKBE: 'X', TBTKZ: later ? 'X' : '', ...Object.fromEntries(why.map(r => [r, 'X'])), BUSTW: ass ? 'RE02' : 'RE01', XBLNR: ref?.XBLNR, ...refKey, MATBF: po.MATNR, STOCK_POSTING: toStock, SGTXT: it.text, HSN_SAC: india(t001) ? po.J_1BNBM : '' });
  if (kn) db.insert('RBCO', { ...id, BUZEI: buzei, COBL_NR: '0001', WRBTR: w, KOKRS: kn.KOKRS, KOSTL: kn.KOSTL, AUFNR: kn.AUFNR, ANLN1: kn.ANLN1, ANLN2: kn.ANLN2, PRCTR: kn.PRCTR, VBELN: kn.VBELN, VBELP: kn.VBELP, PS_PSP_PNR: kn.PS_PSP_PNR, NPLNR: kn.NPLNR, AUFPL: kn.AUFPL, APLZL: kn.APLZL, SAKNR: kn.SAKTO, MENGE: q, MEINS: po.MEINS, BPMNG: priceQty(po, q), MWSKZ: mwskz, ZEKKN: kn.ZEKKN, BUKRS: bukrs, SHKZG: shkzg, WERKS: po.WERKS });
  if (po.PSTYP === '1') limitUsed(ctx, po, shkzg === 'S' ? w : -w);
  db.insert('EKBE', { EBELN: po.EBELN, EBELP: po.EBELP, ZEKKN: kn?.ZEKKN || 0, VGABE: later ? '3' : '2', ...id, BUZEI: buzei.slice(2), BEWTP: later ? 'N' : 'Q', BUDAT: doc.budat, MENGE: q, BPMNG: priceQty(po, q), DMBTR: iv, WRBTR: w, WAERS: doc.waers, AREWR: clearV, AREWW: clearW, HSWAE: t001.WAERS, REEWR: iv, REFWR: w, SHKZG: shkzg,
    XBLNR: doc.xblnr, ...refKey, CPUDT: ctx.date, CPUTM: ctx.time, BLDAT: doc.bldat, MATNR: po.MATNR, EMATN: po.EMATN, WERKS: po.WERKS, ERNAM: ctx.user, MWSKZ: mwskz, KUDIF: kdm ? r2(s * fx) : 0, WKURS: kursf });
  return why;
}
// Limit item: what may still be invoiced under the overall limit.
const limitUsed = (ctx, po, w) => { const u = ctx.db.one('ESUH', { PACKNO: po.PACKNO }); if (u) ctx.db.update('ESUH', { PACKNO: po.PACKNO }, { ACTVALUE: r2(u.ACTVALUE + w) }); };
const limitLeft = (ctx, po, rows, w) => { const max = ctx.db.one('ESUH', { PACKNO: po.PACKNO })?.SUMLIMIT || po.NETWR, used = sum(rows.filter(r => r.VGABE === '2'), r => r.SHKZG === 'S' ? r.WRBTR : -r.WRBTR); return Math.min(w, Math.max(0, r2(max - used))); };

// SAP only looks when LFB1-REPRF is set, and only finds an invoice that is the same in every one of these fields.
function duplicateCheck(ctx, d) {
  if (!d.xblnr || !ctx.db.one('LFB1', { LIFNR: d.lifnr, BUKRS: d.bukrs })?.REPRF) return;
  const w = { BUKRS: d.bukrs, LIFNR: d.lifnr, XBLNR: d.xblnr, BLDAT: d.bldat, WAERS: d.waers, SHKZG: d.shkzg };
  for (const t of ['BSIK', 'BSAK']) for (const r of ctx.db.select(t, w, { fields: ['BUKRS', 'BELNR', 'GJAHR', 'WRBTR', 'QBSHB'] })) {
    if (r2(r.WRBTR + r.QBSHB) !== d.gross) continue; // the item is smaller by the withholding tax
    const k = ctx.db.one('BKPF', { BUKRS: r.BUKRS, BELNR: r.BELNR, GJAHR: r.GJAHR }); if (k.STBLG) continue;
    if (k.AWTYP === 'RMRP' && ctx.db.one('RBKP', { BELNR: k.AWKEY.slice(0, 10), GJAHR: k.AWKEY.slice(10, 14) })?.STBLG) continue;
    ctx.error('M8', '108', `Check if invoice already entered under accounting doc. no. ${r.BELNR} ${r.GJAHR}`);
  }
}

// ---------- MR8M ----------
function MR8M(ctx, p) {
  const { db } = ctx, old = header(ctx, p), budat = p.budat || ctx.date, period = ctx.fiscal(old.BUKRS, budat);
  if (old.STBLG) ctx.error('M8', '351', `Document already reversed with document ${old.STBLG} (fiscal year ${old.STJAH})`);
  if (old.BLART === 'KP') ctx.error('M8', '415', `Document ${old.BELNR} ${old.GJAHR} is an account maintenance document`);
  checkPeriod(ctx, old.BUKRS, budat);
  const bk = accountingDoc(ctx, old), fid = { BUKRS: old.BUKRS, BELNR: bk.BELNR, GJAHR: bk.GJAHR }, ktopl = company(ctx, old.BUKRS).KTOPL, kursf = rateOf(ctx, old);
  const belnr = ctx.number('RE_BELEG', '01', { year: period.gjahr }), id = { BELNR: belnr, GJAHR: period.gjahr }, flip = x => x === 'S' ? 'H' : 'S', lines = [];
  const back = { 70: '75', 75: '70', 31: '21', 21: '31', 40: '50', 50: '40', 81: '91', 91: '81', 83: '93', 93: '83', 85: '95', 95: '85', 86: '96', 96: '86', 89: '99', 99: '89' };
  for (const b of db.select('BSEG', fid, { order: 'BUZEI' })) {
    const v = b.SHKZG === 'S' ? -b.DMBTR : b.DMBTR, w = b.SHKZG === 'S' ? -b.WRBTR : b.WRBTR, x = { matnr: b.MATNR, werks: b.WERKS, ebeln: b.EBELN, ebelp: b.EBELP, mwskz: b.MWSKZ, menge: b.MENGE, meins: b.MEINS, prctr: b.PRCTR, ...(b.KTOSL === 'KON' && { zuonr: b.ZUONR }), ...(b.VBEL2 && { VBEL2: b.VBEL2, POSN2: b.POSN2 }), ...(b.BWTAR && { BWTAR: b.BWTAR }) };
    if (b.KTOSL === 'BSX') { // the stock may have gone since; then the rest is a price difference
      const po = b.EBELN && db.one('EKPO', { EBELN: b.EBELN, EBELP: b.EBELP }), owner = po ? sides(ctx, po).owner : null; Object.assign(x, owned(owner)); const val = valuate(ctx, { matnr: b.MATNR, bwkey: b.BWKEY, dv: v, period, owner, charg: b.BWTAR }), prd = r2(v - val.bsx), sw = r2(w * val.bsx / v);
      if (val.bsx) lines.push({ ...line('BSX', b.HKONT, val.bsx, sw), ...x, BUSTW: 'RE01', VPRSV: val.m.VPRSV, ERFMG: b.ERFMG, ERFME: b.ERFME });
      if (prd) lines.push({ ...line('PRD', account(ctx, ktopl, 'PRD', { bwkey: b.BWKEY, bklas: val.m.BKLAS }), prd, r2(w - sw)), ...x });
    } else lines.push({ bschl: back[b.BSCHL] || b.BSCHL, shkzg: flip(b.SHKZG), koart: b.KOART, hkont: b.HKONT, lifnr: b.LIFNR, ...(b.KOART === 'A' && { anln1: b.ANLN1, anln2: b.ANLN2, ANBWA: b.ANBWA }), wrbtr: b.WRBTR, dmbtr: b.DMBTR, ktosl: b.KTOSL, ...x, kostl: b.KOSTL, aufnr: b.AUFNR, XAUTO: b.XAUTO,
      ...(b.KOART === 'K' ? { zterm: b.ZTERM, zfbdt: b.ZFBDT, zbd1t: b.ZBD1T, zbd2t: b.ZBD2T, zbd3t: b.ZBD3T, zbd1p: b.ZBD1P, zbd2p: b.ZBD2P, rebzg: bk.BELNR, rebzj: bk.GJAHR, rebzz: b.BUZEI } : {}) });
  }
  for (const g of db.select('RSEG', { BELNR: old.BELNR, GJAHR: old.GJAHR }, { order: 'BUZEI' })) {
    db.insert('RSEG', { ...g, ...id, SHKZG: flip(g.SHKZG), SPGRP: '', SPGRM: '', SPGRT: '', EREKZ: '', STOCK_POSTING: -g.STOCK_POSTING }); if (!g.EBELN) continue; // consignment settlement: no order behind it
    if (g.XEKBZ) { for (const e of db.select('EKBZ', { EBELN: g.EBELN, EBELP: g.EBELP, STUNR: g.STUNR, ZAEHK: g.ZAEHK, VGABE: '2', GJAHR: old.GJAHR, BELNR: old.BELNR, BUZEI: g.BUZEI.slice(2) })) db.insert('EKBZ', { ...e, ...id, SHKZG: flip(e.SHKZG), BUDAT: budat, CPUDT: ctx.date, CPUTM: ctx.time, ERNAM: ctx.user }); continue; }
    const po = db.one('EKPO', { EBELN: g.EBELN, EBELP: g.EBELP }), viaGrir = po.WEPOS && !po.WEUNB && po.PSTYP !== '1';
    for (const e of db.select('EKBE', { EBELN: g.EBELN, EBELP: g.EBELP, VGABE: ['2', '3'], GJAHR: old.GJAHR, BELNR: old.BELNR, BUZEI: g.BUZEI.slice(2) })) {
      const row = { ...e, ...id, SHKZG: flip(e.SHKZG), BUDAT: budat, CPUDT: ctx.date, CPUTM: ctx.time, ERNAM: ctx.user, KUDIF: -e.KUDIF };
      if (po.PSTYP === '1') limitUsed(ctx, po, row.SHKZG === 'S' ? e.WRBTR : -e.WRBTR);
      db.insert('EKBE', row); const pos = position(history(ctx, g.EBELN, g.EBELP), po.WEBRE ? e : undefined);
      if (e.VGABE === '2' && viaGrir && !pos.q && (pos.v || pos.w)) { // quantities agree again, so nothing may stay on GR/IR
        const add = row.SHKZG === 'S' ? 1 : -1; db.update('EKBE', { EBELN: e.EBELN, EBELP: e.EBELP, ZEKKN: e.ZEKKN, VGABE: '2', ...id, BUZEI: e.BUZEI }, { AREWR: r2(e.AREWR + add * pos.v), AREWW: r2(e.AREWW + add * pos.w) });
        const a = sides(ctx, po).ass, x = { matnr: po.MATNR, werks: po.WERKS, ebeln: po.EBELN, ebelp: po.EBELP };
        lines.push({ ...line('WRX', account(ctx, ktopl, 'WRX', { bwkey: po.WERKS }), pos.v, pos.w), ...x }, a ? { ...assigned(a, -pos.v, -pos.w), ...x } : { ...line('PRD', account(ctx, ktopl, 'PRD', { bwkey: po.WERKS, bklas: g.BKLAS }), -pos.v, -pos.w), ...x });
      }
      if (e.VGABE === '2' && po.EREKZ && po.PSTYP !== '1' && position(history(ctx, g.EBELN, g.EBELP)).irq < po.MENGE) db.update('EKPO', { EBELN: g.EBELN, EBELP: g.EBELP }, { EREKZ: '' });
    }
  }
  for (const c of db.select('RBCO', { BELNR: old.BELNR, GJAHR: old.GJAHR })) db.insert('RBCO', { ...c, ...id, SHKZG: flip(c.SHKZG) });
  db.insert('RBKP', { ...old, ...id, BUDAT: budat, USNAM: ctx.user, TCODE: ctx.tcode, CPUDT: ctx.date, CPUTM: ctx.time, XRECH: old.XRECH ? '' : 'X', IVTYP: '5', ZLSPR: '', STBLG: old.BELNR, STJAH: old.GJAHR });
  db.update('RBKP', { BELNR: old.BELNR, GJAHR: old.GJAHR }, { STBLG: belnr, STJAH: period.gjahr }); db.delete('RBKP_BLOCKED', { BELNR: old.BELNR, GJAHR: old.GJAHR });
  db.update('RKWA', { BELNR: old.BELNR, GJAHR: old.GJAHR }, { STATUS: '00', BELNR: '', GJAHR: '', BUZEI: '' }); // a reversed settlement leaves its withdrawals open again
  const taxes = db.select('BSET', fid, { order: 'BUZEI' }).map(t => ({ mwskz: t.MWSKZ, hkont: t.HKONT, shkzg: flip(t.SHKZG), hwbas: t.HWBAS, hwste: t.HWSTE, ktosl: t.KTOSL, kschl: t.KSCHL, kbetr: t.KBETR }));
  const fi = post(ctx, { reindat: old.REINDAT, xmwst: old.XMWST, bukrs: old.BUKRS, blart: 'RE', bldat: old.BLDAT, budat, waers: old.WAERS, kursf, xblnr: old.XBLNR, bktxt: old.BKTXT, awtyp: 'RMRP', awkey: belnr + period.gjahr, glvor: 'RMRP', lines, taxes });
  // Both vendor items stay open. Somebody has to clear them, with F-44 or through the payment run.
  return { belnr, gjahr: period.gjahr, bukrs: old.BUKRS, fi: { belnr: fi.belnr, gjahr: fi.gjahr }, original: { belnr: bk.BELNR, gjahr: bk.GJAHR } };
}

// ---------- MRBR ----------
// With belnr one invoice, without it all blocked invoices (optionally of one company code). auto releases an item only when its reason is gone.
function MRBR(ctx, p) {
  const { db } = ctx;
  if (!p.belnr) { const out = []; for (const b of db.select('RBKP_BLOCKED', p.bukrs ? { BUKRS: p.bukrs } : {}, { order: 'GJAHR, BELNR' })) if (b.MRM_ZLSPR === 'A' && release(ctx, header(ctx, { belnr: b.BELNR, gjahr: b.GJAHR }), true).released) out.push({ belnr: b.BELNR, gjahr: b.GJAHR }); return { released: out }; }
  const rb = header(ctx, p); if (!db.count('RBKP_BLOCKED', { BELNR: rb.BELNR, GJAHR: rb.GJAHR })) ctx.error('M8', '382', `Invoice ${rb.BELNR} ${rb.GJAHR} is not blocked for payment`);
  return release(ctx, rb, !!p.auto);
}
function release(ctx, rb, auto) {
  const { db } = ctx, id = { BELNR: rb.BELNR, GJAHR: rb.GJAHR }, left = new Set(), kursf = rateOf(ctx, rb), oid = rb.BELNR + rb.GJAHR;
  const kinds = db.select('RBKP_BLOCKED', id).map(b => b.MRM_ZLSPR), manual = kinds.includes('M'); if (auto && !kinds.includes('A')) return { belnr: rb.BELNR, gjahr: rb.GJAHR, released: false, blocked: ['ZLSPR'] };
  for (const g of db.select('RSEG', id)) {
    const had = REASONS.filter(r => g[r]); if (!had.length) continue; let still = [];
    if (auto) {
      const po = db.one('EKPO', { EBELN: g.EBELN, EBELP: g.EBELP }), rows = history(ctx, g.EBELN, g.EBELP), pos = position(rows, po.WEBRE ? g : undefined), own = rows.find(r => r.VGABE === '2' && r.BELNR === rb.BELNR && r.GJAHR === rb.GJAHR && r.BUZEI === g.BUZEI.slice(2));
      const expected = po.PSTYP === '9' ? own.AREWW : po.PSTYP === '1' ? limitLeft(ctx, po, rows.filter(r => r !== own), g.WRBTR) : orderValue(po, g.MENGE);
      const now = blockingReasons(ctx, rb.BUKRS, { po, w: g.WRBTR, expected, received: pos.grq, invoiced: pos.irq, kursf, budat: ctx.date }); still = had.filter(r => now.includes(r));
    }
    still.forEach(r => left.add(r)); const gone = had.filter(r => !still.includes(r)); if (gone.length) ctx.updateLogged('INCOMINGINVOICE', oid, 'RSEG', { ...id, BUZEI: g.BUZEI }, Object.fromEntries(gone.map(r => [r, ''])));
  }
  if (left.size) return { belnr: rb.BELNR, gjahr: rb.GJAHR, released: false, blocked: [...left] };
  // The block goes from RBKP_BLOCKED and from the vendor item. RBKP-ZLSPR stays as it was entered. An automatic release leaves a manual block alone.
  const keep = auto && manual; db.delete('RBKP_BLOCKED', keep ? { ...id, MRM_ZLSPR: 'A' } : id); unblockPayment(ctx, accountingDoc(ctx, rb), keep ? rb.ZLSPR : ''); if (keep) return { belnr: rb.BELNR, gjahr: rb.GJAHR, released: false, blocked: ['ZLSPR'] };
  return { belnr: rb.BELNR, gjahr: rb.GJAHR, released: true, blocked: [] };
}
// Takes the payment block off the vendor item (or leaves the manual one), with a change document of class BELEG. A paid item keeps it.
function unblockPayment(ctx, k, zlspr) {
  const id = { BUKRS: k.BUKRS, BELNR: k.BELNR, GJAHR: k.GJAHR };
  for (const b of ctx.db.select('BSEG', { ...id, KOART: 'K' }, { fields: ['BUZEI', 'AUGBL'] })) if (!b.AUGBL) changeDocument(ctx, { bukrs: k.BUKRS, belnr: k.BELNR, gjahr: k.GJAHR, buzei: b.BUZEI }, { ZLSPR: zlspr });
}

// ---------- MRKO ----------
/* Settles withdrawals from consignment stock: { bukrs, lifnr (all vendors if left out), budat, mwskz }. The vendor sends no bill, the material documents decide.
   One invoice per vendor (a credit memo when more was given back than taken) with one item for each withdrawal: consignment liability to vendor.
   RKWA has one row for each withdrawal, with the invoice that settled it. */
function MRKO(ctx, p) {
  const { db } = ctx, budat = p.budat || ctx.date, t001 = company(ctx, p.bukrs), period = ctx.fiscal(p.bukrs, budat), vendors = new Map(), documents = []; checkPeriod(ctx, p.bukrs, budat);
  for (const m of db.select('RKWA', { STATUS: '00', BUKRS: p.bukrs, ...(p.lifnr && { LIFNR: p.lifnr }), BUDAT: { op: '<=', v: budat } }, { order: 'LIFNR, MJAHR, MBLNR, ZEILE' }))
    vendors.set(m.LIFNR, [...(vendors.get(m.LIFNR) || []), { ...m, MENGE: m.BSTMG, MEINS: m.BSTME, DMBTR: m.WRBTR }]);
  for (const [lifnr, rows] of vendors) {
    const total = r2(sum(rows, m => m.SHKZG === 'H' ? m.DMBTR : -m.DMBTR)); if (!total) continue; // all of it was given back
    const s = total > 0 ? 1 : -1, id = { BELNR: ctx.number('RE_BELEG', '01', { year: period.gjahr }), GJAHR: period.gjahr }, net = new Map(), lines = [];
    rows.forEach((m, i) => {
      const v = m.SHKZG === 'H' ? m.DMBTR : -m.DMBTR, mwskz = p.mwskz || taxCode(ctx, m, budat), bklas = db.one('MBEW', { MATNR: m.MATNR, BWKEY: m.WERKS, BWTAR: '' })?.BKLAS || ''; net.set(mwskz, r2((net.get(mwskz) || 0) + s * v));
      lines.push({ ...line('KON', account(ctx, t001.KTOPL, 'KON', { bwkey: m.WERKS, bklas }), v, v), matnr: m.MATNR, werks: m.WERKS, menge: m.MENGE, meins: m.MEINS, mwskz, zuonr: owed(m) });
      db.insert('RSEG', { ...id, BUZEI: pad(i + 1, 6), MATNR: m.MATNR, MATBF: m.MATNR, BWKEY: m.WERKS, BUKRS: p.bukrs, WERKS: m.WERKS, WRBTR: m.DMBTR, SHKZG: v > 0 ? 'S' : 'H', MWSKZ: mwskz, MENGE: m.MENGE, BSTME: m.MEINS, BPMNG: m.MENGE, BPRME: m.MEINS, MEINS: m.MEINS, PSTYP: '2', BKLAS: bklas, LFBNR: m.MBLNR, LFGJA: m.MJAHR, LFPOS: m.ZEILE, LIFNR: lifnr });
      db.update('RKWA', { MBLNR: m.MBLNR, MJAHR: m.MJAHR, ZEILE: m.ZEILE }, { STATUS: '01', ...id, BUZEI: pad(i + 1, 6), MWSKZ: mwskz });
    });
    const { belnr, gjahr, accounting } = finish(ctx, { bukrs: p.bukrs, budat, bldat: budat, s, kursf: 1, waers: t001.WAERS, xblnr: p.xblnr || '', id, lines, t001 }, { lifnr, net, bktxt: p.bktxt });
    documents.push({ belnr, gjahr, lifnr, amount: total, accounting });
  }
  return { documents };
}
// Tax code of a settlement: from the consignment info record, else the standard one, else the default of the company code.
function taxCode(ctx, m, date) {
  const ekorg = ctx.db.one('T001W', { WERKS: m.WERKS })?.EKORG || '', of = esokz => infoRecord(ctx, { lifnr: m.LIFNR, matnr: m.MATNR, ekorg, werks: m.WERKS, esokz, date })?.e.MWSKZ;
  return of('2') || of('0') || ctx.db.one('T169V', { BUKRS: ctx.db.one('T001K', { BWKEY: m.WERKS }).BUKRS })?.VSTKI || '';
}

// ---------- MR11 ----------
// Writes off what is left on GR/IR for one PO item. With moving average the material takes the difference as far as it is still in stock, the rest is a price difference. Works like an invoice (or credit memo) without a vendor: document type KP, order history category K.
function MR11(ctx, p) {
  const { db } = ctx, budat = p.budat || ctx.date, { ko, po } = purchaseOrder(ctx, p.ebeln, p.ebelp), rows = history(ctx, po.EBELN, po.EBELP), t001 = company(ctx, ko.BUKRS), period = ctx.fiscal(ko.BUKRS, budat), { gjahr } = period, { kn, owner, ass } = sides(ctx, po);
  checkPeriod(ctx, ko.BUKRS, budat); const refs = [];
  if (po.WEBRE) { for (const r of rows) if (r.VGABE === '1' && !refs.some(x => sameRef(x, r))) refs.push(r); } else refs.push(null);
  const open = refs.map(ref => ({ ref, ...position(rows, ref) })).filter(o => o.v || o.w); if (!open.length) ctx.error('M8', '712', 'No GR documents found');
  const belnr = ctx.number('RE_BELEG', '01', { year: gjahr }), id = { BELNR: belnr, GJAHR: gjahr }, lines = [], total = r2(sum(open, o => o.v));
  const kursf = ko.WAERS === t001.WAERS ? 1 : rateOn(ctx, ko.WAERS, t001.WAERS, budat), blart = db.one('T003', { BLART: 'KP' }) ? 'KP' : 'AB';
  open.forEach((o, i) => {
    const s = o.v > 0 ? 'S' : 'H', q = Math.abs(o.q), v = Math.abs(o.v), w = Math.abs(o.w), x = { matnr: po.MATNR, werks: po.WERKS, ebeln: po.EBELN, ebelp: po.EBELP, ...typed(po) }, key = o.ref ? { LFBNR: o.ref.LFBNR, LFGJA: o.ref.LFGJA, LFPOS: o.ref.LFPOS } : {};
    lines.push({ ...line('WRX', account(ctx, t001.KTOPL, 'WRX', { bwkey: po.WERKS, shkzg: s }), o.v, o.w), ...x, menge: q, meins: po.MEINS });
    const m = ass || !po.MATNR ? null : db.one(owner ? owner.sobkz === 'E' ? 'EBEW' : 'QBEW' : 'MBEW', { MATNR: po.MATNR, BWKEY: po.WERKS, BWTAR: owner ? '' : po.BWTAR, ...(owner && ownerKey(owner)) }), toStock = revalue(ctx, { t001, period, lines }, po, r2(-o.v), r2(-o.w), q || Math.abs(o.irq) || po.MENGE, x);
    db.insert('RSEG', { ...id, BUZEI: pad(i + 1, 6), EBELN: po.EBELN, EBELP: po.EBELP, ZEKKN: kn?.ZEKKN || 0, MATNR: po.MATNR, BWKEY: po.WERKS, BUKRS: ko.BUKRS, WERKS: po.WERKS, WRBTR: w, SHKZG: s, MENGE: q, BSTME: po.MEINS, BPMNG: priceQty(po, q), BPRME: po.BPRME, MEINS: po.LMEIN || po.MEINS, PSTYP: po.PSTYP, KNTTP: po.KNTTP, BKLAS: m?.BKLAS, LBKUM: m?.LBKUM || 0, SALK3: m?.SALK3 || 0, EXKBE: 'X', STOCK_POSTING: toStock, ...key, HSN_SAC: india(t001) ? po.J_1BNBM : '' });
    db.insert('EKBE', { EBELN: po.EBELN, EBELP: po.EBELP, ZEKKN: kn?.ZEKKN || 0, VGABE: '2', ...id, BUZEI: pad(i + 1, 4), BEWTP: 'K', BUDAT: budat, MENGE: q, BPMNG: priceQty(po, q), DMBTR: v, WRBTR: w, WAERS: ko.WAERS, AREWR: v, AREWW: w, HSWAE: t001.WAERS, SHKZG: s, ...key, CPUDT: ctx.date, CPUTM: ctx.time, BLDAT: budat, MATNR: po.MATNR, EMATN: po.EMATN, WERKS: po.WERKS, ERNAM: ctx.user, WKURS: kursf });
  });
  db.insert('RBKP', { ...id, BLART: 'KP', BLDAT: budat, BUDAT: budat, USNAM: ctx.user, TCODE: ctx.tcode, CPUDT: ctx.date, CPUTM: ctx.time, VGART: 'RD', BUKRS: ko.BUKRS, LIFNR: ko.LIFNR, WAERS: ko.WAERS, KURSF: shownRate(db, ko.WAERS, t001.WAERS, kursf), XRECH: total > 0 ? 'X' : '', RBSTAT: '5' });
  const fi = post(ctx, { bukrs: ko.BUKRS, blart, bldat: budat, budat, waers: ko.WAERS, kursf, awtyp: 'RMRP', awkey: belnr + gjahr, glvor: 'RMRP', bktxt: p.bktxt, lines });
  return { belnr, gjahr, amount: total, accounting: fi.belnr };
}

export default { MIRO, MR8M, MRBR, MRKO, MR11 };
