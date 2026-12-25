// Inventory management and valuation: goods movements (MIGO), plus the helpers that purchasing and invoice verification share.
import { r2, r3, sum, pad, addDays, daysBetween } from '../core/util.js';
import { post, periodOpen, exchangeRate } from './fi-post.js';
import { receipt, remark } from './habits.js';

export const indexes = [
  ['MSEG', 'MANDT', 'MATNR', 'WERKS', 'SOBKZ'], ['MSEG', 'MANDT', 'SOBKZ', 'BUKRS', 'LIFNR'], ['RSEG', 'MANDT', 'LFBNR'], ['RESB', 'MANDT', 'EBELN', 'EBELP'], ['BKPF', 'MANDT', 'AWTYP', 'AWKEY'], ['EINA', 'MANDT', 'LIFNR', 'MATNR'], ['KONH', 'MANDT', 'VAKEY'],
  ['ESSR', 'MANDT', 'EBELN', 'EBELP'], ['BSIK', 'MANDT', 'BUKRS', 'LIFNR', 'XBLNR'], ['BSAK', 'MANDT', 'BUKRS', 'LIFNR', 'XBLNR'],
];

// ---------- Settings ----------
export const flag = v => v === true || v === 'X' ? 'X' : '';
const pos5 = v => pad(v, 5);

export const rateOn = (ctx, from, to, date) => from === to ? 1 : exchangeRate(ctx, from, to, date);
export const controllingArea = (ctx, bukrs) => ctx.db.one('TKA02', { BUKRS: bukrs })?.KOKRS || '';

// Account determination in T030. BWMOD, KOMOK and BKLAS may each be blank in the table, which means "for all".
export function account(ctx, ktopl, ktosl, { bwkey = '', komok = '', bklas = '', optional = false, shkzg = 'S' } = {}) {
  const bwmod = bwkey ? ctx.db.one('T001K', { BWKEY: bwkey })?.BWMOD ?? '' : '';
  let best = null, top = -1;
  for (const r of ctx.db.select('T030', { KTOPL: ktopl, KTOSL: ktosl })) {
    if ((r.BWMOD && r.BWMOD !== bwmod) || (r.KOMOK && r.KOMOK !== komok) || (r.BKLAS && r.BKLAS !== bklas)) continue;
    if (ktosl === 'GBB' && r.KOMOK !== komok) continue;
    const score = (r.KOMOK ? 4 : 0) + (r.BKLAS ? 2 : 0) + (r.BWMOD ? 1 : 0); if (score > top) [best, top] = [r, score];
  }
  const a = best && (shkzg === 'H' && best.KONTH || best.KONTS);
  if (!a && !optional) ctx.error('M8', '147', `Account determination for entry ${ktopl} ${ktosl} ${bwmod || '____'} ${komok || '___'} ${bklas || '____'} not possible`);
  return a || null;
}

// One accounting line from a signed amount: plus is debit. v is local currency, w is document currency.
const KEYS = { BSX: ['89', '99', 'M'], WRX: ['86', '96'], PRD: ['83', '93'], GBB: ['81', '91'], KBS: ['81', '91'], KON: ['85', '95'], KDM: ['83', '93'], DIF: ['83', '93'], AUM: ['83', '93'], BUV: ['40', '50'], FR1: ['40', '50'], FR2: ['40', '50'], FR3: ['40', '50'] };
export function line(ktosl, hkont, v, w, more = {}) {
  const k = KEYS[ktosl], debit = v ? v > 0 : w > 0;
  return { bschl: k[debit ? 0 : 1], shkzg: debit ? 'S' : 'H', koart: k[2] || 'S', hkont, dmbtr: Math.abs(r2(v)), wrbtr: Math.abs(r2(w)), ktosl, ...more };
}

// Material postings are possible in the current MM period (MARV) and, when allowed, in the one before. FI must have the period open as well.
export function checkPeriod(ctx, bukrs, budat) {
  const { gjahr, monat } = ctx.fiscal(bukrs, budat), m = ctx.db.one('MARV', { BUKRS: bukrs }), per = gjahr + monat;
  if (m && per !== m.LFGJA + m.LFMON && !(m.XRUEM && per === m.VMGJA + m.VMMON)) ctx.error('M7', '053', `Posting only possible in periods ${m.LFGJA}/${m.LFMON} and ${m.VMGJA}/${m.VMMON} in company code ${bukrs}`);
  if (!periodOpen(ctx.db, bukrs, '+', gjahr, monat)) ctx.error('F5', '201', `Posting period ${monat} ${gjahr} is not open`);
  if (!periodOpen(ctx.db, bukrs, 'M', gjahr, monat)) ctx.error('F5', '286', `Period ${monat}/${gjahr} is not open for account type M and G/L`);
}

export function costCentre(ctx, bukrs, kostl, date) {
  const kokrs = controllingArea(ctx, bukrs);
  const r = ctx.db.one('CSKS', { KOKRS: kokrs, KOSTL: kostl, DATBI: { op: '>=', v: date }, DATAB: { op: '<=', v: date } });
  if (!r) ctx.error('KI', '161', `Cost center ${kokrs}/${kostl} does not exist on ${date}.`);
  if (r.BKZKP) ctx.error('KI', '170', `Cost center ${kokrs}/${kostl} locked for primary postings at this time`);
  if (r.BUKRS && r.BUKRS !== bukrs) ctx.error('KI', '100', `The CO account assignment object belongs to company code ${r.BUKRS}, not ${bukrs}`);
  return r;
}

// ---------- Purchasing documents ----------
// Orders and scheduling agreements. any: contracts as well.
export function purchaseOrder(ctx, ebeln, ebelp, { released = true, any = false } = {}) {
  const ko = ctx.db.one('EKKO', { EBELN: ebeln }); if (!ko || !(any || ko.BSTYP === 'F' || ko.BSTYP === 'L')) ctx.error('M8', '010', `Purchase order ${ebeln} does not exist`);
  if (released && ko.FRGRL) ctx.error('ME', '390', `Purchasing document ${ebeln} not yet released`);
  if (ebelp === undefined) return { ko };
  const po = ctx.db.one('EKPO', { EBELN: ebeln, EBELP: pos5(ebelp) }); if (!po) ctx.error('ME', '706', `Item ${ebelp} of purchasing document ${ebeln} does not exist`);
  if (po.LOEKZ) ctx.error('ME', '713', `Item ${ebelp} for purchasing document ${ebeln} has deletion indicator ${po.LOEKZ}`);
  return { ko, po };
}
export const history = (ctx, ebeln, ebelp) => ctx.db.select('EKBE', { EBELN: ebeln, EBELP: ebelp });
const sg = r => r.SHKZG === 'S' ? 1 : -1;
export const sameRef = (r, ref) => r.LFBNR === ref.LFBNR && r.LFGJA === ref.LFGJA && r.LFPOS === ref.LFPOS;
// What was received and invoiced for a PO item, in order units, local and document currency. With ref only for that goods receipt.
export function position(rows, ref) {
  const p = { grq: 0, grv: 0, grw: 0, irq: 0, irv: 0, irw: 0 };
  for (const r of rows) {
    const k = r.VGABE === '1' ? 'gr' : r.VGABE === '2' ? 'ir' : null; if (!k || (ref && !sameRef(r, ref))) continue;
    p[k + 'q'] += sg(r) * r.MENGE; p[k + 'v'] += sg(r) * r.AREWR; p[k + 'w'] += sg(r) * r.AREWW;
  }
  for (const k in p) p[k] = k.endsWith('q') ? r3(p[k]) : r2(p[k]);
  // Still on the GR/IR account: plus is received and not invoiced, minus is invoiced and not received.
  return { ...p, q: r3(p.grq - p.irq), v: r2(p.grv - p.irv), w: r2(p.grw - p.irw) };
}
// Takes a quantity off an open quantity, with its share of the value. The last piece takes all that is left, so nothing stays behind through rounding.
export function take(openQ, openV, openW, q) {
  if (openQ <= 0 || q <= 0) return { q: 0, v: 0, w: 0 };
  return q >= openQ ? { q: openQ, v: openV, w: openW } : { q, v: r2(openV * q / openQ), w: r2(openW * q / openQ) };
}
// The price belongs to the order price unit, which may differ from the order unit (BPUMZ/BPUMN).
export const priceQty = (po, q) => r3(q * (po.BPUMZ || 1) / (po.BPUMN || 1));
export const orderValue = (po, q) => r2(q * (po.BPUMZ || 1) / (po.BPUMN || 1) * po.NETPR / (po.PEINH || 1));
export const toBase = (po, q) => r3(q * (po.UMREZ || 1) / (po.UMREN || 1));
// The line of an item with account assignment. K, F: cost. A: the asset itself, on its balance sheet account (posting keys 70 and 75, transaction type 100 external acquisition).
export const assigned = (ass, v, w) => ass.ANLN1 ? { ...line('KBS', ass.SAKTO, v, w), bschl: (v ? v > 0 : w > 0) ? '70' : '75', koart: 'A', ktosl: 'ANL', anln1: ass.ANLN1, anln2: ass.ANLN2 || '0000', ANBWA: '100' } : { ...line('KBS', ass.SAKTO, v, w), kostl: ass.KOSTL, prctr: ass.PRCTR, ...(ass.NPLNR ? { aufnr: ass.NPLNR, aufpl: ass.AUFPL, aplzl: ass.APLZL } : { aufnr: ass.AUFNR }), ...(+ass.PS_PSP_PNR && { projk: ass.PS_PSP_PNR }) };
export function assignment(ctx, po) { const k = ctx.db.one('EKKN', { EBELN: po.EBELN, EBELP: po.EBELP }); if (!k) ctx.error('M7', '081', `No account assignment for purchase order ${po.EBELN} item ${po.EBELP}`); return k; }

// Info record and valid price for vendor and material. The plant record goes before the one for the whole purchasing organisation.
export function infoRecord(ctx, { lifnr, matnr, ekorg, werks, esokz = '0', date }) {
  const { db } = ctx, a = matnr && db.one('EINA', { LIFNR: lifnr, MATNR: matnr, LOEKZ: '' }); if (!a) return null;
  const es = db.select('EINE', { INFNR: a.INFNR, EKORG: ekorg, ESOKZ: esokz, LOEKZ: '' }), e = es.find(x => x.WERKS === werks) || es.find(x => !x.WERKS); if (!e) return null;
  const w = { KAPPL: 'M', KSCHL: 'PB00', LIFNR: lifnr, MATNR: matnr, EKORG: ekorg, ESOKZ: esokz, DATBI: { op: '>=', v: date } };
  const valid = (t, x) => { const r = db.select(t, x, { order: 'DATBI', limit: 1 })[0]; return r && r.DATAB <= date ? r : null; };
  const c = valid('A017', { ...w, WERKS: werks || '' }) || valid('A018', w), p = c && db.one('KONP', { KNUMH: c.KNUMH, KSCHL: 'PB00', LOEVM_KO: '' });
  return { a, e, knumh: p ? c.KNUMH : '', netpr: p ? p.KBETR : e.NETPR, peinh: (p ? p.KPEIN : e.PEINH) || 1, waers: (p ? p.KONWA : e.WAERS) || e.WAERS };
}

// ---------- Stock ----------
const perOf = ({ gjahr, monat }) => gjahr + monat;
/* Kinds of own stock: field in MARD, month before, the same two for a batch in MCHB, text. The key is MSEG-INSMK: blank unrestricted, X in quality inspection, S blocked.
   R (returns from customers, not valuated) and U (on the way between two storage locations) have no code of their own in MSEG. */
export const KINDS = { '': ['LABST', 'VMLAB', 'CLABS', 'CVMLA', 'Unrestricted-use'], X: ['INSME', 'VMINS', 'CINSM', 'CVMIN', 'In Quality Insp.'], S: ['SPEME', 'VMSPE', 'CSPEM', 'CVMSP', 'Blocked'], R: ['RETME', 'VMRET', 'CRETM', 'CVMRE', 'Blocked returns'], U: ['UMLME', 'VMUML', 'CUMLM', 'CVMUM', 'Stock in transfer'] };
/* Stock kept for one sales order item (E) or one WBS element (Q). It has its own quantity table and its own value table; MARD and MBEW don't include it.
   An owner is { sobkz: 'E', vbeln, posnr } or { sobkz: 'Q', projk }. */
const SPECIAL = {
  E: { table: 'MSKA', value: 'EBEW', text: 'Sales order stock', kinds: { '': ['KALAB', 'KAVLA'], X: ['KAINS', 'KAVIN'], S: ['KASPE', 'KAVSP'] }, total: { '': 'SALAB', X: 'SAINS', S: 'SASPE' } },
  Q: { table: 'MSPR', value: 'QBEW', text: 'Project stock', kinds: { '': ['PRLAB', 'PRVLA'], X: ['PRINS', 'PRVIN'], S: ['PRSPE', 'PRVSP'] } } };
export const ownerKey = o => o.sobkz === 'E' ? { SOBKZ: 'E', VBELN: o.vbeln, POSNR: pad(o.posnr, 6) } : { SOBKZ: 'Q', PSPNR: pad(o.projk, 8) };
export function ownerOf(ctx, sobkz, it) {
  if (!SPECIAL[sobkz]) return null;
  if (sobkz === 'E' && !(it.vbeln && +it.posnr)) ctx.error('CO', '527', 'Enter sales order item'); if (sobkz === 'Q' && !+it.projk) ctx.error('M8', '316', 'Enter a WBS element');
  return sobkz === 'E' ? { sobkz, vbeln: it.vbeln, posnr: pad(it.posnr, 6) } : { sobkz, projk: pad(it.projk, 8) };
}
// What an order buys for a sales order or a project, by its account assignment category (T163K-SOBKZ). Null when the goods are ours or are consumed at once.
export function orderOwner(ctx, po, ass) {
  const z = po.KNTTP && po.MATNR && ctx.db.one('T163K', { KNTTP: po.KNTTP })?.SOBKZ; if (!SPECIAL[z]) return null; const k = ass || assignment(ctx, po);
  return z === 'E' && k.VBELN || z === 'Q' && +k.PS_PSP_PNR ? ownerOf(ctx, z, { vbeln: k.VBELN, posnr: k.VBELP, projk: k.PS_PSP_PNR }) : null;
}
const marked = o => !o ? {} : o.sobkz === 'E' ? { SOBKZ: 'E', MAT_KDAUF: o.vbeln, MAT_KDPOS: o.posnr, KDAUF: o.vbeln, KDPOS: o.posnr, KZBWS: 'M' } : { SOBKZ: 'Q', MAT_PSPNR: o.projk, PS_PSP_PNR: o.projk, KZBWS: 'M' }; // M: valued on its own, in EBEW or QBEW
const ownerIn = s => ({ vbeln: s.MAT_KDAUF, posnr: s.MAT_KDPOS, projk: +s.MAT_PSPNR ? s.MAT_PSPNR : s.PS_PSP_PNR }); // of a line in MSEG
export const owned = o => o?.sobkz === 'E' ? { VBEL2: o.vbeln, POSN2: o.posnr } : {}; // on the accounting line
const VENDOR_KINDS = { '': ['SLABS', 'SVMLA', 'LBLAB', 'LBVLA'], X: ['SINSM', 'SVMIN', 'LBINS', 'LBVIN'], S: ['SSPEM', 'SVMSP'] };
// Adds dq to one kind of stock: own stock of a storage location in MARD (and MCHB for a batch), a vendor's consignment stock in MKOL, our stock at a subcontractor in MSLB (there).
// SAP refuses a posting that would make it negative, unless plant (T001K), storage location (T001L) and material (MARC) all allow that.
function stock(ctx, matnr, werks, lgort, dq, meins, period, { vendor, there, owner, insmk = '', charg = '' } = {}) {
  const { db } = ctx; if (!lgort && !there) ctx.error('M7', '039', 'Enter a storage location');
  if (!charg && !owner && (!vendor || there) && splitValued(ctx, matnr, werks)) ctx.error('M7', '018', `Enter a valuation type for material ${matnr} ${werks}`); // also where no value moves: transfers, stock in quality inspection, returns
  if (owner) return ownedStock(ctx, matnr, werks, lgort, dq, meins, period, owner, insmk, charg);
  const k = KINDS[insmk], [t, f, old, text] = there ? ['MSLB', 'LBLAB', 'LBVLA', 'SC Stock with subcontractor'] : vendor ? ['MKOL', VENDOR_KINDS[insmk][0], VENDOR_KINDS[insmk][1], 'Consignment'] : ['MARD', k[0], k[1], k[4]];
  const key = { MATNR: matnr, WERKS: werks, ...(there ? { CHARG: charg, SOBKZ: 'O', LIFNR: vendor } : { LGORT: lgort, ...(vendor && { CHARG: charg, SOBKZ: 'K', LIFNR: vendor }) }) };
  const deficit = n => ctx.error('M7', '021', there ? `Deficit of ${text} ${-n} ${meins} : ${matnr} ${werks}` : `Deficit of SL ${text} ${-n} ${meins} : ${matnr} ${werks} ${lgort}${charg && ' ' + charg}`);
  const book = (t, key, f, old, first, ok) => {
    const r = db.one(t, key), n = r3((r?.[f] || 0) + dq); if (n < 0 && !ok()) deficit(n);
    if (!r) return db.insert(t, { ...key, ...first, LFGJA: period.gjahr, LFMON: period.monat, [f]: n, ERSDA: ctx.date });
    const set = { [f]: n }, cur = r.LFGJA + r.LFMON, per = perOf(period);
    if (per > cur) Object.assign(set, { LFGJA: period.gjahr, LFMON: period.monat }, there ? { LBVLA: r.LBLAB } : Object.fromEntries((vendor ? Object.values(VENDOR_KINDS) : Object.values(KINDS).map(k => t === 'MCHB' ? [k[2], k[3]] : k)).map(([a, b]) => [b, r[a]]))); else if (per < cur) set[old] = r3(r[old] + dq);
    db.update(t, key, set);
  };
  const own = !there && !vendor, negative = () => own && !charg && db.one('T001K', { BWKEY: werks })?.XBKNG === 'X' && db.one('T001L', { WERKS: werks, LGORT: lgort })?.XBLGO === 'X' && db.one('MARC', { MATNR: matnr, WERKS: werks })?.XMCNG === 'X';
  if (!db.count(t, key) && !db.count('MARC', { MATNR: matnr, WERKS: werks })) ctx.error('M3', '351', `Material ${matnr} not maintained in plant ${werks}`);
  if (own && charg) book('MCHB', { ...key, CHARG: charg }, k[2], k[3], { ERNAM: ctx.user }, () => false);
  book(t, key, f, old, there ? {} : vendor ? { ERNAM: ctx.user } : { PSTAT: 'L' }, negative);
}
function ownedStock(ctx, matnr, werks, lgort, dq, meins, period, owner, insmk, charg) {
  const { db } = ctx, S = SPECIAL[owner.sobkz], [f, old] = S.kinds[insmk] || ctx.error('M7', '157', `Stock type ${insmk} not supported`), key = { MATNR: matnr, WERKS: werks, LGORT: lgort, CHARG: charg, ...ownerKey(owner) }, r = db.one(S.table, key), n = r3((r?.[f] || 0) + dq), now = { LFGJA: period.gjahr, LFMON: period.monat }; if (!r && owner.sobkz === 'E' && !db.count('VBAP', { VBELN: owner.vbeln, POSNR: owner.posnr })) ctx.error('V1', '331', `Item ${owner.posnr} does not exist`);
  if (n < 0) ctx.error('M7', '021', `Deficit of ${S.text} ${-n} ${meins} : ${matnr} ${werks} ${lgort} ${owner.vbeln ? owner.vbeln + ' ' + owner.posnr : owner.projk}`);
  if (!r) { if (!db.count('MARC', { MATNR: matnr, WERKS: werks })) ctx.error('M3', '351', `Material ${matnr} not maintained in plant ${werks}`); db.insert(S.table, { ...key, ...now, [f]: n, ERSDA: ctx.date }); }
  else { const set = { [f]: n }, cur = r.LFGJA + r.LFMON, per = perOf(period); if (per > cur) Object.assign(set, now, Object.fromEntries(Object.values(S.kinds).map(([a, b]) => [b, r[a]]))); else if (per < cur) set[old] = r3(r[old] + dq); db.update(S.table, key, set); }
  if (!S.total) return; const all = { MATNR: matnr, WERKS: werks, ...ownerKey(owner) }, m = db.one('MSSA', all), g = S.total[insmk]; // MSSA: the same over all storage locations
  if (m) db.update('MSSA', all, { ...now, [g]: r3(m[g] + dq) }); else db.insert('MSSA', { ...all, ...now, [g]: r3(dq), ERSDA: ctx.date, KZBWS: 'M' });
}
// Stock that belongs to a plant but to no storage location: on the way from another plant after 303 (MARC-UMLMC) or for a stock transport order (MARC-TRAME).
function onTheWay(ctx, matnr, werks, field, dq, meins) {
  const r = ctx.db.select('MARC', { MATNR: matnr, WERKS: werks }, { fields: [field] })[0]; if (!r) ctx.error('M3', '351', `Material ${matnr} not maintained in plant ${werks}`);
  const n = r3(r[field] + dq); if (n < 0) ctx.error('M7', '021', `Deficit of ${field === 'TRAME' ? 'Stock in transit' : 'Stock in transfer'} ${-n} ${meins} : ${matnr} ${werks}`); ctx.db.update('MARC', { MATNR: matnr, WERKS: werks }, { [field]: n });
}

// ---------- Batches ----------
// Split valuation: every quantity in the plant belongs to a valuation type
const splitValued = (ctx, matnr, werks) => !!ctx.db.select('MBEW', { MATNR: matnr, BWKEY: werks, BWTAR: '' }, { fields: ['BWTTY'] })[0]?.BWTTY;
const batchManaged = (ctx, matnr, werks) => !!matnr && ctx.db.select('MARC', { MATNR: matnr, WERKS: werks }, { fields: ['XCHPF'] })[0]?.XCHPF === 'X';
// A new batch, or an old one in a plant that did not have it yet. The expiry date comes from the production date and the shelf life in the material master (MARA-MHDHB, days).
function batch(ctx, matnr, werks, it, more = {}) {
  const { db } = ctx, m = db.select('MARA', { MATNR: matnr }, { fields: ['MHDHB', 'MHDRZ'] })[0]; let old = it.charg && db.one('MCH1', { MATNR: matnr, CHARG: it.charg });
  const charg = it.charg || (db.one('NRIV', { OBJECT: 'BATCH_CLT', SUBOBJECT: '', NRRANGENR: '01', TOYEAR: '0000' }) ? ctx.number('BATCH_CLT', '01') : pad(db.count('MCH1') + 1, 10));
  if (!old) {
    const hsdat = it.hsdat || '', vfdat = it.vfdat || (hsdat && m.MHDHB ? addDays(hsdat, m.MHDHB) : '');
    if (m.MHDRZ && vfdat && it.fresh && daysBetween(it.fresh, vfdat) < m.MHDRZ) ctx.error('12', '007', `Shortfall of ${m.MHDRZ - daysBetween(it.fresh, vfdat)} days against remaining shelf life in current item (${it.matnr} ${it.charg || ''})`);
    old = { MATNR: matnr, CHARG: charg, ERSDA: ctx.date, ERNAM: ctx.user, HSDAT: hsdat, VFDAT: vfdat, LICHA: it.licha, LWEDT: it.fresh || '', ...more }; db.insert('MCH1', old);
  }
  if (!db.count('MCHA', { MATNR: matnr, WERKS: werks, CHARG: charg })) { const f = db.table('MCHA').byName; db.insert('MCHA', { ...Object.fromEntries(Object.entries(old).filter(([k]) => f[k] && k !== 'MANDT')), WERKS: werks, ERSDA: ctx.date, ERNAM: ctx.user }); }
  return charg;
}
// Which batches a quantity comes from: first expired, first out. Batches past their date are only used when nothing else is left.
export function pickBatches(ctx, { matnr, werks, lgort, menge, insmk = '', vendor, there, owner, date }) {
  const f = owner ? SPECIAL[owner.sobkz].kinds[insmk][0] : there ? 'LBLAB' : vendor ? VENDOR_KINDS[insmk][0] : KINDS[insmk][2], t = owner ? SPECIAL[owner.sobkz].table : there ? 'MSLB' : vendor ? 'MKOL' : 'MCHB', w = { MATNR: matnr, WERKS: werks, ...(owner ? { LGORT: lgort, ...ownerKey(owner) } : there ? { SOBKZ: 'O', LIFNR: vendor } : { LGORT: lgort, ...(vendor && { SOBKZ: 'K', LIFNR: vendor }) }), [f]: { op: '>', v: 0 } };
  const rows = ctx.db.select(t, w, { fields: ['CHARG', f] }).map(r => ({ charg: r.CHARG, have: r[f], vfdat: r.CHARG && ctx.db.one('MCH1', { MATNR: matnr, CHARG: r.CHARG })?.VFDAT || '00000000' })), late = r => r.vfdat !== '00000000' && r.vfdat < date ? 1 : 0;
  rows.sort((a, b) => late(a) - late(b) || (a.vfdat === b.vfdat ? a.charg < b.charg ? -1 : 1 : a.vfdat < b.vfdat ? -1 : 1));
  const out = []; let left = r3(menge); for (const r of rows) { if (left <= 0) break; const n = Math.min(left, r.have); out.push({ charg: r.charg, menge: n }); left = r3(left - n); }
  if (left > 0) ctx.error('M7', '021', `Deficit of ${there ? 'SC Stock with subcontractor' : 'SL ' + KINDS[insmk][4]} ${left} : ${matnr} ${werks} ${lgort || ''}`); return out;
}
// Fills in the batch of an item. Goods going out may need several batches: then the item is split, the first part keeps its place and the others follow at the end.
function withBatches(doc, bwart, sobkz, it) {
  const { ctx, budat } = doc; if (it.bwtar && !it.charg) it = { ...it, charg: it.bwtar }; if (it.charg || it.smbln || it.ebeln || !batchManaged(ctx, it.matnr, it.werks)) return [it]; // a reference brings its own batch; order items are handled in orderItem
  const M = MOVES[bwart], T = TRANSFERS[bwart], made = fromOrder(it) && ORDER_MOVES[bwart], dir = made ? made[0] : M ? M[0] : bwart === '542' ? 0 : -1, insmk = M?.[2] ?? T?.[0] ?? '';
  if (dir > 0) { const last = !made && !['561', '501', '531'].includes(bwart) && ctx.db.select('MCHB', { MATNR: it.matnr, WERKS: it.werks, LGORT: it.lgort }, { order: 'CHARG DESC', limit: 1, fields: ['CHARG'] })[0]; return [{ ...it, charg: last ? last.CHARG : batch(ctx, it.matnr, it.werks, { hsdat: budat, ...it }) }]; }
  if (['305', '306'].includes(bwart)) return [it]; // the batch is on the way, see plantItem
  return pickBatches(ctx, { matnr: it.matnr, werks: it.werks, lgort: it.lgort, menge: it.menge, insmk, vendor: sobkz === 'K' || bwart === '542' ? it.lifnr : undefined, there: bwart === '542', owner: bwart === '412' ? null : ownerOf(ctx, sobkz, it), date: budat }).map(b => ({ ...it, ...b }));
}
// The price of a material in a new sales order or project stock. Areas add functions (ctx, owner, matnr, bwkey) => { VPRSV, STPRS, PEINH, KALN1, ... } or nothing, for example from the costing of the sales order; without one the material master counts.
export const ownPrices = [];
function ownValue(ctx, owner, key) {
  const { db } = ctx, t = SPECIAL[owner.sobkz].value, k = { ...key, ...ownerKey(owner) }, r = db.one(t, k); if (r) return r;
  const m = db.one('MBEW', key); if (!m) return null; let own; for (const f of ownPrices) if ((own = f(ctx, owner, key.MATNR, key.BWKEY))) break;
  return db.insert(t, { ...k, VPRSV: m.VPRSV, VERPR: m.VPRSV === 'V' ? m.VERPR : m.STPRS, STPRS: m.STPRS, PEINH: m.PEINH || 1, BKLAS: m.BKLAS, LFGJA: '0000', LFMON: '00', ...own }), db.one(t, k);
}
// Valuated stock in MBEW, or with an owner in EBEW or QBEW. dq in base units. dv is the value to be posted; without it the movement is valued at the current price.
// Returns prctr, the profit centre of the material in the plant, and bsx, the part that goes to the stock account. dv - bsx is a price difference: always with standard price,
// with moving average only when the stock no longer covers it. cover is the quantity a later price difference belongs to.
/* Below zero, where plant and material allow it: goods go out at the last price. When they come in at another price, the part that fills the hole is valued at the old price and the difference is a price difference;
   as soon as the stock is above zero again, the new price counts.
   Split valuation (MBEW-BWTTY): each valuation type has a row of its own, and the row with a blank type is the sum of them. charg is the valuation type, which is also the batch the quantity is kept under. m is then the row of the type. */
export function valuate(ctx, { matnr, bwkey, dq = 0, dv, cover = 0, period, owner, charg = '' }) {
  const table = owner ? SPECIAL[owner.sobkz].value : 'MBEW', key = { MATNR: matnr, BWKEY: bwkey, BWTAR: '' }, m = owner ? ownValue(ctx, owner, key) : ctx.db.one('MBEW', key); if (owner) Object.assign(key, ownerKey(owner)); if (!m) ctx.error('M7', '090', `Accounting data not yet maintained for material ${matnr} ${bwkey}`);
  const prctr = () => ctx.db.select('MARC', { MATNR: matnr, WERKS: bwkey }, { fields: ['PRCTR'] })[0]?.PRCTR || '';
  if (m.BWTTY && !owner) {
    const type = { ...key, BWTAR: charg }, t = charg && ctx.db.one('MBEW', type) || ctx.error('M7', '018', `Enter a valuation type for material ${matnr} ${bwkey}`), bsx = value(ctx, 'MBEW', type, t, { dq, dv, cover, period }), n = r3(m.LBKUM + dq), v = r2(m.SALK3 + bsx);
    roll(ctx, 'MBEW', key, m, { LBKUM: n, SALK3: v, SALKV: v, ...(n && { VERPR: r2(v / n * (m.PEINH || 1)) }) }, dq, bsx, period); return { m: t, bsx, prctr: prctr() };
  }
  return { m, bsx: value(ctx, table, key, m, { dq, dv, cover, period, owner }), prctr: prctr() };
}
const mayOweStock = (ctx, matnr, werks) => ctx.db.one('T001K', { BWKEY: werks })?.XBKNG === 'X' && ctx.db.select('MARC', { MATNR: matnr, WERKS: werks }, { fields: ['XMCNG'] })[0]?.XMCNG === 'X';
// Values one row of MBEW, EBEW or QBEW and saves it. Returns the part that goes to the stock account.
function value(ctx, table, key, m, { dq, dv, cover, period, owner }) {
  const q = m.LBKUM, v = m.SALK3, nq = r3(q + dq), pe = m.PEINH || 1; let bsx;
  if (nq < 0 && (owner || m.BWTAR || !mayOweStock(ctx, m.MATNR, m.BWKEY))) ctx.error('M7', '021', `Deficit of valuated stock ${-nq} : ${m.MATNR} ${m.BWKEY}${m.BWTAR && ' ' + m.BWTAR}${owner ? ' ' + SPECIAL[owner.sobkz].text : ''}`);
  if (m.VPRSV === 'S') bsx = dq ? r2(r2(nq * m.STPRS / pe) - v) : 0;
  else if (dq && !nq) bsx = r2(-v);
  else if (dv === undefined) bsx = q ? r2(v * dq / q) : r2(dq * m.VERPR / pe);
  else if (q < 0 || nq < 0) bsx = dq ? r2((nq > 0 ? r2(nq * dv / dq) : r2(nq * m.VERPR / pe)) - v) : 0;
  else if (!dq) { bsx = nq ? r2(dv * (cover > nq ? nq / cover : 1)) : 0; if (v + bsx < 0) bsx = 0; }
  else bsx = v + dv < 0 ? r2(v * dq / q) : r2(dv);
  const nv = r2(v + bsx), salkv = m.VPRSV === 'S' ? (nq < 0 ? r2(nq * m.VERPR / pe) : nq ? r2(m.SALKV + (dv ?? (q ? m.SALKV * dq / q : bsx))) : 0) : nv;
  const set = { LBKUM: nq, SALK3: nv, SALKV: salkv }; if (nq > 0) set.VERPR = r2(Math.max(0, salkv) / nq * pe);
  roll(ctx, table, key, m, set, dq, bsx, period); return bsx;
}
// Saves new stock values and keeps the ones of the month and the year before.
function roll(ctx, table, key, m, set, dq, bsx, period) {
  const q = m.LBKUM, v = m.SALK3, pe = m.PEINH || 1, cur = m.LFGJA + m.LFMON, per = perOf(period);
  if (per > cur) {
    Object.assign(set, { LFGJA: period.gjahr, LFMON: period.monat, VMKUM: q, VMSAL: v, VMVPR: m.VPRSV, VMVER: m.VERPR, VMSTP: m.STPRS, VMPEI: pe, VMBKL: m.BKLAS, VMSAV: m.SALKV });
    if (period.gjahr > m.LFGJA) Object.assign(set, { VJKUM: q, VJSAL: v, VJVPR: m.VPRSV, VJVER: m.VERPR, VJSTP: m.STPRS, VJPEI: pe, VJBKL: m.BKLAS, VJSAV: m.SALKV });
  } else if (per < cur) Object.assign(set, { VMKUM: r3(m.VMKUM + dq), VMSAL: r2(m.VMSAL + bsx) });
  ctx.db.update(table, key, set);
}

// ---------- Material documents ----------
// A movement type here says: direction, account modification of GBB (blank: no value), kind of stock. T156 only says that the type exists.
const PO_MOVES = { 101: 1, 102: -1, 122: -1, 123: 1, 161: -1, 162: 1 };
const MOVES = { 201: [-1, 'VBR'], 202: [1, 'VBR'], 221: [-1, 'VBR'], 222: [1, 'VBR'], 281: [-1, 'VBR'], 282: [1, 'VBR'], 261: [-1, 'VBR'], 262: [1, 'VBR'], 551: [-1, 'VNG'], 552: [1, 'VNG'], 553: [-1, 'VNG', 'X'], 554: [1, 'VNG', 'X'], 555: [-1, 'VNG', 'S'], 556: [1, 'VNG', 'S'],
  561: [1, 'BSA'], 562: [-1, 'BSA'], 563: [1, 'BSA', 'X'], 564: [-1, 'BSA', 'X'], 565: [1, 'BSA', 'S'], 566: [-1, 'BSA', 'S'], 501: [1, 'ZOB'], 502: [-1, 'ZOB'], 531: [1, 'ZOF'], 532: [-1, 'ZOF'],
  701: [1, 'INV'], 702: [-1, 'INV'], 703: [1, 'INV', 'X'], 704: [-1, 'INV', 'X'], 707: [1, 'INV', 'S'], 708: [-1, 'INV', 'S'], 601: [-1, 'VAX'], 602: [1, 'VAX'], 643: [-1, 'VAX'], 644: [1, 'VAX'], 645: [-1, 'VAX'], 646: [1, 'VAX'],
  651: [1, '', 'R'], 652: [-1, '', 'R'], 653: [1, 'VAX'], 654: [-1, 'VAX'], 655: [1, 'VAX', 'X'], 656: [-1, 'VAX', 'X'], 657: [1, 'VAX', 'S'], 658: [-1, 'VAX', 'S'] };
// OBYC has its own modifications for receipts without an order. Where nobody filled them in, the usual ones are taken.
const KOMOK_ELSE = { ZOB: 'BSA', ZOF: 'AUF' };
// With a production order and no purchase order: 101 receives what was made, 102 takes it back.
const ORDER_MOVES = { 101: [1, 'AUF'], 102: [-1, 'AUF'] };
const fromOrder = it => it.aufnr && !it.ebeln;
// Transfers inside a plant: from this kind of stock into that one. Out of returns stock (R) the goods become ours again and get a value, against cost of sales.
const TRANSFERS = { 311: ['', ''], 312: ['', ''], 313: ['', 'U'], 314: ['U', ''], 315: ['U', ''], 316: ['', 'U'], 321: ['X', ''], 322: ['', 'X'], 323: ['X', 'X'], 325: ['S', 'S'], 343: ['S', ''], 344: ['', 'S'], 349: ['S', 'X'], 350: ['X', 'S'],
  453: ['R', ''], 454: ['', 'R'], 457: ['R', 'X'], 458: ['X', 'R'], 459: ['R', 'S'], 460: ['S', 'R'], 411: ['', ''], 412: ['', ''], 541: ['', ''], 542: ['', ''] };
// Between plants or materials. Where the goods go: S storage location of the other plant, W on the way after 303 (MARC-UMLMC), T in transit for a stock transport order (MARC-TRAME). back: takes the other one back.
const PLANT_MOVES = { 301: { to: 'S' }, 302: { to: 'S', back: '301' }, 303: { to: 'W' }, 304: { to: 'W', back: '303' }, 305: { from: 'W', to: 'S' }, 306: { from: 'W', to: 'S', back: '305' }, 309: { to: 'S' }, 310: { to: 'S', back: '309' }, 351: { to: 'T' }, 352: { to: 'T', back: '351' }, 641: { to: 'T' }, 642: { to: 'T', back: '641' } };
const TRANSFER = b => b in TRANSFERS || b in PLANT_MOVES;
// The transaction code kept in MKPF-TCODE2. On the MIGO screen it depends on the kind of posting. An interface has no screen: its code comes from T158G, by GM code.
const POSTED_AS = { '01': ['MIGO_GR', 'MB01'], '03': ['MIGO_GI', 'MB1A'], '04': ['MIGO_TR', 'MB1B'], '05': ['MIGO_GI', 'MB1C'] };
function postedAs(ctx, bwart) {
  if (ctx.tcode !== 'MIGO') return ctx.tcode;
  const kind = bwart in PO_MOVES ? '01' : TRANSFER(bwart) ? '04' : ['VBR', 'VNG'].includes(MOVES[bwart]?.[1]) ? '03' : '05', byInterface = ['B', 'C'].includes(ctx.db.one('USR02', { BNAME: ctx.user })?.USTYP);
  return byInterface ? ctx.db.one('T158G', { GMCODE: kind })?.TCODE || POSTED_AS[kind][1] : POSTED_AS[kind][0];
}

// Work that follows a material document: inspection lots, transfer requirements. Areas add functions (ctx, doc) here; doc.segs are the lines (MSEG), already saved.
export const followers = [];

export function goodsMovement(ctx, p) {
  const { db } = ctx, budat = p.budat || ctx.date, bldat = p.bldat || budat, items = p.items || [];
  if (!items.length) ctx.error('VL', '323', 'Select at least one item');
  const doc = { ctx, budat, bldat, period: null, segs: [], fi: [], companies: new Map() };
  const first = db.one('T001K', { BWKEY: items[0].werks || '' })?.BUKRS || (items[0].ebeln && db.one('EKKO', { EBELN: items[0].ebeln })?.BUKRS); doc.period = ctx.fiscal(first || '', budat); // all plants of one document share a fiscal year variant
  doc.plant = werks => {
    if (!doc.companies.has(werks)) {
      const k = db.one('T001K', { BWKEY: werks }); if (!k) ctx.error('M7', '892', `Plant ${werks} does not exist`);
      const t = db.one('T001', { BUKRS: k.BUKRS }); checkPeriod(ctx, k.BUKRS, budat); doc.companies.set(werks, { bukrs: k.BUKRS, ktopl: t.KTOPL, waers: t.WAERS, kokrs: controllingArea(ctx, k.BUKRS) });
    }
    return doc.companies.get(werks);
  };
  // The year of a material document is the calendar year of the posting date. The accounting document has the fiscal year.
  const goodsReceipt = String(p.bwart || items[0].bwart).slice(0, 3) in PO_MOVES, made = goodsReceipt && fromOrder(items[0]);
  doc.tcode = postedAs(ctx, String(p.bwart || items[0].bwart).slice(0, 3)); doc.mjahr = budat.slice(0, 4); doc.lvs = !!p.lvs; /* comes from the bins: they need no transfer */ doc.mblnr = ctx.number('MATBELEG', goodsReceipt ? '03' : '02', { year: doc.mjahr }); doc.xblnr = p.xblnr || '';
  const blart = goodsReceipt ? 'WE' : p.blart || 'WA'; doc.vgart = made ? 'WF' : p.vgart || blart; // WF: receipt for an order, WL: goods issue for a delivery
  const parts = [], lines = items.map(() => []); // which lines of the material document belong to which item
  items.forEach((it, i) => {
    const bw = String(it.bwart || p.bwart), bwart = bw.slice(0, 3), sobkz = it.sobkz || bw.slice(3);
    if (!db.one('T156', { BWART: bwart })) ctx.error('M7', '220', 'Movement type does not exist');
    if (bwart in PO_MOVES !== goodsReceipt) ctx.error('M7', '019', `Combination of movement type ${bwart} and function selected not possible`);
    if (it.menge !== undefined && !(it.menge > 0)) ctx.error('M7', '040', 'Enter a quantity');
    const work = x => { const n = doc.segs.length; single(doc, bwart, sobkz, x); for (const s of doc.segs.slice(n)) lines[i].push(s.ZEILE); }, [first, ...more] = withBatches(doc, bwart, sobkz, it); work(first); for (const x of more) parts.push(() => work(x));
  });
  for (const f of parts) f();
  function single(doc, bwart, sobkz, it) {
    if (goodsReceipt) return fromOrder(it) ? plainItem(doc, bwart, sobkz, it) : orderItem(doc, bwart, it);
    if (bwart in MOVES) { const seg = plainItem(doc, bwart, sobkz, it); if (it.ebeln && ['643', '644', '645', '646'].includes(bwart)) sent(doc, bwart, it, seg); if (bwart === '645') orderItem(doc, '101', { ebeln: it.ebeln, ebelp: it.ebelp, menge: it.menge, meins: it.meins, lgort: it.umlgo, XAUTO: 'X' }); return; }
    if (bwart in TRANSFERS) return transferItem(doc, bwart, sobkz, it);
    if (bwart in PLANT_MOVES) return plantItem(doc, bwart, it);
    ctx.error('M7', '873', `Movement type ${bwart} is not allowed`);
  }
  db.insert('MKPF', { MBLNR: doc.mblnr, MJAHR: doc.mjahr, VGART: doc.vgart, BLART: blart, BLDAT: bldat, BUDAT: budat, CPUDT: ctx.date, CPUTM: ctx.time, USNAM: ctx.user, TCODE: doc.tcode.slice(0, 4), TCODE2: doc.tcode, XBLNR: doc.xblnr, BKTXT: p.bktxt, LE_VBELN: items[0].VBELN_IM, ...(goodsReceipt && !made && ctx.tcode === 'MIGO' && receipt(ctx, doc.mblnr)) });
  // One accounting document per company code, currency and rate. Lines carry the number of their material document line.
  const groups = new Map(); for (const l of doc.fi) if (l.dmbtr || l.wrbtr) { const k = `${l.bukrs}|${l.waers}|${l.kursf}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(l); }
  for (const ls of groups.values()) {
    const fx = ls[0].kursf, { belnr, gjahr } = post(ctx, { bukrs: ls[0].bukrs, blart, bldat, budat, waers: ls[0].waers, kursf: fx, xblnr: doc.xblnr, bktxt: p.bktxt, awtyp: 'MKPF', awkey: doc.mblnr + doc.mjahr, glvor: goodsReceipt ? 'RMWE' : 'RMWA', lines: ls.map(({ seg, bukrs, waers, kursf, ...l }) => ({ ...l, ...(seg?.BWTAR && { BWTAR: seg.BWTAR }), ...(l.ktosl === 'BSX' && seg && { BUSTW: seg.BUSTW || 'WA01', VPRSV: seg.VPRSV, ERFMG: seg.ERFMG, ERFME: seg.ERFME }) })) });
    ls.forEach((l, i) => { if (l.seg && !l.seg.BELNR) Object.assign(l.seg, { BELNR: belnr, BUZEI: pad(i + 1, 3), GJAHR: gjahr }); });
  }
  const managed = new Map(); for (const s of doc.segs) { const at = s.WERKS + s.LGORT; if (s.LGORT && !managed.has(at)) managed.set(at, db.one('T320', { WERKS: s.WERKS, LGORT: s.LGORT })?.LGNUM || ''); s.LGNUM = managed.get(at) || ''; db.insert('MSEG', s); }
  // What we took from a vendor's consignment stock waits in RKWA until MRKO settles it. Status 00 open, 01 settled.
  for (const s of doc.segs) if (s.SOBKZ === 'K' && s.KZBEW !== 'B' && s.DMBTR) db.insert('RKWA', { MBLNR: s.MBLNR, MJAHR: s.MJAHR, ZEILE: s.ZEILE, STATUS: '00', BLDAT: bldat, BUDAT: budat, BUKRS: s.BUKRS, SOBKZ: 'K', LIFNR: s.LIFNR, WERKS: s.WERKS, MATNR: s.MATNR, SHKZG: s.SHKZG, BWAER: s.WAERS, WRBTR: s.DMBTR, BSTME: s.MEINS, BSTMG: s.MENGE, PRCTR: s.PRCTR });
  for (const f of followers) f(ctx, doc);
  if (!doc.lvs && doc.segs.some(s => s.LGNUM)) for (const h of db.select('LTBK', { MBLNR: doc.mblnr, MJAHR: doc.mjahr })) for (const b of db.select('LTBP', { LGNUM: h.LGNUM, TBNUM: h.TBNUM })) db.update('MSEG', { MBLNR: doc.mblnr, MJAHR: doc.mjahr, ZEILE: b.MBPOS }, { LGTYP: h.VLTYP || h.NLTYP, BWLVS: h.BWLVS, TBNUM: h.TBNUM, TBPOS: b.TBPOS }); // the line names its transfer requirement
  return { mblnr: doc.mblnr, mjahr: doc.mjahr, lines };
}

// Adds a MSEG row. The caller fills in the rest.
function segment(doc, s) {
  const { ctx } = doc, c = doc.plant(s.WERKS), row = { MBLNR: doc.mblnr, MJAHR: doc.mjahr, ZEILE: pad(doc.segs.length + 1, 4), LINE_ID: pad(doc.segs.length + 1, 6), BUKRS: c.bukrs, GJAHR: doc.period.gjahr, WAERS: c.waers, ERFMG: s.MENGE, ERFME: s.MEINS, MATBF: s.MATNR,
    VGART_MKPF: doc.vgart, BUDAT_MKPF: doc.budat, CPUDT_MKPF: ctx.date, CPUTM_MKPF: ctx.time, USNAM_MKPF: ctx.user, XBLNR_MKPF: doc.xblnr, TCODE2_MKPF: doc.tcode, ...s };
  if (row.CHARG && !row.BWTAR && !['E', 'Q', 'K'].includes(row.SOBKZ) && splitValued(ctx, row.MATNR, row.WERKS)) row.BWTAR = row.CHARG; // lines without a value have their valuation type too
  doc.segs.push(row); return row;
}
const valued = val => ({ LBKUM: val.m.LBKUM, SALK3: val.m.SALK3, VPRSV: val.m.VPRSV, WERTU: 'X', ...(val.m.BWTAR && { BWTAR: val.m.BWTAR }) }); // stock before the posting
const given = it => Object.fromEntries(Object.entries(it).filter(([k]) => /^[A-Z]/.test(k))); // other MSEG fields, in capitals
function material(ctx, matnr) { const m = matnr && ctx.db.select('MARA', { MATNR: matnr }, { fields: ['MEINS'] })[0]; if (!m) ctx.error('M3', '305', `The material ${matnr || ''} does not exist or is not activated`); return m; }

// Goods that came in for inspection may have been released since: then they are taken from unrestricted stock.
// Goods whose inspection lot was decided are free, even when other lots of the material still wait.
const decided = (ctx, was, q) => { const a = was.INSMK === 'X' && ctx.db.select('QAMB', { MBLNR: was.MBLNR, MJAHR: was.MJAHR, ZEILE: was.ZEILE, TYP: '1' }, { limit: 1 })[0], l = a && ctx.db.one('QALS', { PRUEFLOS: a.PRUEFLOS }); return !!l && l.LMENGEZUB < q; };
const inKind = (ctx, was, lgort) => { const o = SPECIAL[was.SOBKZ] && ownerOf(ctx, was.SOBKZ, ownerIn(was)), k = { MATNR: was.MATNR, WERKS: was.WERKS, LGORT: lgort }; return (o ? ctx.db.one(SPECIAL[o.sobkz].table, { ...k, CHARG: was.CHARG, ...ownerKey(o) })?.[SPECIAL[o.sobkz].kinds[was.INSMK][0]] : ctx.db.one('MARD', k)?.[KINDS[was.INSMK][0]]) || 0; };
const kindNow = (ctx, was, q, lgort) => decided(ctx, was, q) ? '' : was.INSMK && was.SOBKZ !== 'K' && inKind(ctx, was, lgort) < q ? '' : was.INSMK;
// Purchased goods with an active inspection type 01 (QMAT) arrive in quality inspection stock.
const inspected = (ctx, matnr, werks) => ctx.db.select('MARC', { MATNR: matnr, WERKS: werks }, { fields: ['QMATV'] })[0]?.QMATV === 'X' && ctx.db.one('QMAT', { ART: '01', MATNR: matnr, WERKS: werks })?.AKTIV === 'X';
// Goods receipt for a purchase order, its cancellation (102) and the return to the vendor (122, 161).
function orderItem(doc, bwart, it) {
  const { ctx, budat, period } = doc, { db } = ctx;
  let ref = null, src = null;
  if (bwart === '102' && it.smbln) {
    src = db.one('MSEG', { MBLNR: it.smbln, MJAHR: it.sjahr || doc.mjahr, ZEILE: pad(it.smblp || 1, 4) }); if (!src) ctx.error('M7', '061', 'Document does not contain any items');
    it = { ebeln: src.EBELN, ebelp: src.EBELP, menge: src.ERFMG, ...it };
  }
  const { ko, po } = purchaseOrder(ctx, it.ebeln, it.ebelp), dir = PO_MOVES[bwart], service = po.PSTYP === '9', werks = po.WERKS, c = doc.plant(werks);
  if (!po.WEPOS) ctx.error('M7', '036', `No goods receipt possible for purchase order ${po.EBELN} ${po.EBELP}`);
  if (service && !it.lblni && bwart !== '102') ctx.error('M7', '036', `No goods receipt possible for purchase order ${po.EBELN} ${po.EBELP}`);
  if (po.PSTYP === '7') return transportReceipt(doc, bwart, it, ko, po, src);
  if (!!po.RETPO !== ['161', '162'].includes(bwart)) ctx.error('M7', '873', `Movement type ${bwart} is not allowed`);
  const rows = history(ctx, po.EBELN, po.EBELP), all = position(rows);
  const q = r3(it.meins && it.meins !== po.MEINS && it.meins === po.LMEIN ? it.menge * po.UMREN / po.UMREZ : it.menge), base = toBase(po, q);
  if (!(q > 0)) ctx.error('M7', '040', 'Enter a quantity');

  // The goods receipt this one refers to. A goods receipt refers to itself.
  if (['102', '122', '123'].includes(bwart)) {
    const nr = it.smbln || it.lfbnr, yr = it.sjahr || it.lfgja, ln = it.smblp || it.lfpos;
    if (nr) { ref = rows.find(r => r.VGABE === '1' && ((r.BELNR === nr && (!ln || r.BUZEI === pad(ln, 4))) || (r.LFBNR === nr && (!ln || r.LFPOS === pad(ln, 4)))) && (!yr || r.GJAHR === yr)); if (!ref) ctx.error('M7', '036', `No goods receipt possible for purchase order ${po.EBELN} ${po.EBELP}`); }
    else if (po.WEBRE) ctx.error('M7', '018', 'Enter Reference Document');
    const own = ref ? position(rows, ref) : all;
    if (bwart !== '123' && q > own.grq) ctx.error('M7', '022', `PU GR quantity exceeded by ${r3(q - own.grq)} ${po.MEINS}`);
    if (bwart === '102' && po.WEBRE && q > own.q && !db.one('T156', { BWART: bwart }).XWSBR) ctx.error('M7', '464', `A provisional/final invoice already exists for material document ${ref.LFBNR}`);
  } else {
    const after = Math.abs(r3(all.grq + dir * q)), max = r3(po.MENGE * (1 + po.UEBTO / 100)), over = r3(after - max);
    if (over > 0 && !po.UEBTK && !service && dir * (po.RETPO ? -1 : 1) > 0) ctx.error('M7', '022', `PU Ordered quantity exceeded by ${over} ${po.MEINS} : ${po.MATNR} ${werks}`);
  }

  // Value on the GR/IR account. Goods already invoiced come in at the invoice value, the rest at the order price.
  const kursf = ko.KUFIX ? ko.WKURS : rateOn(ctx, ko.WAERS, c.waers, budat), free = po.PSTYP === '2' || po.WEUNB; let v = 0, w = 0;
  if (free) ; // consignment or not valuated: quantity only
  else if (ref) {
    const g = position(rows.filter(r => r.VGABE === '1'), ref), t = bwart === '123' ? { v: r2(ref.AREWR * q / ref.MENGE), w: r2(ref.AREWW * q / ref.MENGE) } : take(g.grq, g.grv, g.grw, q); ({ v, w } = t);
    const open = po.WEBRE ? position(rows, ref) : all; if (dir < 0 && q === open.q && open.v > 0) ({ v, w } = open); // GR and IR quantities now agree, so the account must be zero
  } else {
    const t = po.WEBRE ? take(0) : take(-dir * all.q, -dir * all.v, -dir * all.w, q), rest = r3(q - t.q);
    w = r2(t.w + (it.value ?? orderValue(po, rest))); v = r2(t.v + (it.value ?? orderValue(po, rest)) * kursf);
  }

  const kn = po.KNTTP ? assignment(ctx, po) : null, owner = orderOwner(ctx, po, kn), ass = owner ? null : kn, own = !ass && po.PSTYP !== '2', fc = { bukrs: c.bukrs, waers: free ? c.waers : ko.WAERS, kursf };
  const consigned = po.PSTYP === '2', toStock = !ass && po.MATNR, was = toStock && (src || ref && db.one('MSEG', { MBLNR: ref.BELNR, MJAHR: ref.GJAHR, ZEILE: ref.BUZEI })), lgort = toStock ? it.lgort || was?.LGORT || po.LGORT : '', insmk = toStock ? it.insmk ?? (was ? kindNow(ctx, was, base, lgort) : dir > 0 && !consigned && inspected(ctx, po.MATNR, werks) ? 'X' : po.INSMK) : '';
  let charg = toStock ? it.charg || it.bwtar || was?.CHARG || po.BWTAR || '' : ''; if (toStock && !was && batchManaged(ctx, po.MATNR, werks)) charg = batch(ctx, po.MATNR, werks, { hsdat: doc.bldat, ...it, fresh: budat }, { LIFNR: ko.LIFNR });
  const seg = segment(doc, { BWART: bwart, MATNR: po.MATNR, EMATN: po.EMATN, WERKS: werks, LGORT: lgort, CHARG: charg, INSMK: insmk, VFDAT: charg && db.one('MCH1', { MATNR: po.MATNR, CHARG: charg })?.VFDAT, SOBKZ: po.PSTYP === '2' ? 'K' : '', ...marked(owner), LIFNR: ko.LIFNR, SHKZG: dir > 0 ? 'S' : 'H', DMBTR: v, MENGE: base, MEINS: po.LMEIN || po.MEINS, ERFMG: q, ERFME: po.MEINS, BPMNG: priceQty(po, q), BPRME: po.BPRME, BSTMG: q, BSTME: po.MEINS, LSMNG: q, LSMEH: po.MEINS, ABLAD: kn?.ABLAD,
    EBELN: po.EBELN, EBELP: po.EBELP, KZBEW: 'B', KZVBR: ass ? po.KZVBR : '', SGTXT: it.text ?? (bwart === '101' && !service ? remark(ctx, doc.mblnr + po.EBELP) : undefined), GRUND: it.grund || 0, WEUNB: po.WEUNB, KOKRS: ass?.KOSTL ? ass.KOKRS : '', KOSTL: ass?.KOSTL, SAKTO: ass?.SAKTO, PRCTR: ass?.PRCTR, AUFNR: ass?.AUFNR, ANLN1: ass?.ANLN1, ANLN2: ass?.ANLN2, ...(ass && +ass.PS_PSP_PNR && { PS_PSP_PNR: ass.PS_PSP_PNR }), ...(ass?.NPLNR && { NPLNR: ass.NPLNR, AUFPL: ass.AUFPL, APLZL: ass.APLZL }), ZEKKN: kn?.ZEKKN || 0,
    BUSTM: toStock && own ? 'ME01' : '', BUSTW: free ? '' : ass ? 'WE06' : 'WE01', MENGU: toStock ? 'X' : '', MWSKZ: po.MWSKZ, ...given(it) });
  const refKey = ref ? { LFBNR: ref.LFBNR, LFGJA: ref.LFGJA, LFPOS: ref.LFPOS } : { LFBNR: it.lblni || doc.mblnr, LFGJA: doc.mjahr, LFPOS: it.lblni ? '0001' : seg.ZEILE };
  Object.assign(seg, { LFBNR: refKey.LFBNR, LFBJA: refKey.LFGJA, LFPOS: refKey.LFPOS }); if (bwart === '102' && ref) Object.assign(seg, { SMBLN: it.smbln || ref.BELNR, SJAHR: it.smbln ? it.sjahr || doc.mjahr : ref.GJAHR, SMBLP: pad(it.smblp || ref.BUZEI, 4) });

  const x = { ebeln: po.EBELN, ebelp: po.EBELP, matnr: po.MATNR, werks, menge: base, meins: seg.MEINS, seg, ...fc }, s = dir, extra = free ? [] : deliveryCosts(ctx, ko, po, q, kursf, ref), more = r2(sum(extra, k => k.v)), moreW = r2(sum(extra, k => k.w));
  if (consigned) stock(ctx, po.MATNR, werks, lgort, dir * base, seg.MEINS, period, { vendor: ko.LIFNR, insmk, charg });
  if (ass) { if (!free) doc.fi.push({ ...assigned(ass, s * r2(v + more), s * r2(w + moreW)), ...x }); }
  else if (own) {
    if (!po.MATNR) ctx.error('M7', '081', `No account assignment for purchase order ${po.EBELN} item ${po.EBELP}`);
    // Subcontracting: the vendor used up our components. Their value becomes part of the finished material.
    let parts = 0; if (po.PSTYP === '3') parts = components(doc, bwart, it, ko, po, ref, q, seg, fc);
    stock(ctx, po.MATNR, werks, lgort, dir * base, seg.MEINS, period, { owner, insmk, charg });
    const dv = r2(s * (v + more) + parts), dw = s * (w + moreW) + parts / kursf, val = valuate(ctx, { matnr: po.MATNR, bwkey: werks, dq: dir * base, dv, period, owner, charg }), diff = r2(dv - val.bsx), bw = diff ? r2(val.bsx / kursf) : r2(dw), bk = { bwkey: werks, bklas: val.m.BKLAS };
    Object.assign(seg, valued(val), { DMBTR: Math.abs(val.bsx), PRCTR: val.prctr }); const y = { ...x, zuonr: budat, prctr: val.prctr, ...owned(owner) };
    doc.fi.push({ ...line('BSX', account(ctx, c.ktopl, 'BSX', bk), val.bsx, bw), ...y });
    if (diff) doc.fi.push({ ...line('PRD', account(ctx, c.ktopl, 'PRD', { ...bk, shkzg: diff > 0 ? 'S' : 'H' }), diff, r2(dw - bw)), ...y });
    if (parts) seg.BUALT = Math.abs(r2(s * v)); if (more) seg.BNBTR = more;
  }
  if (!free) doc.fi.push({ ...line('WRX', account(ctx, c.ktopl, 'WRX', { bwkey: werks, shkzg: s > 0 ? 'H' : 'S' }), -s * v, -s * w), ...x, ...perPrice(po, q) });

  for (const k of extra) {
    doc.fi.push({ ...line(k.key, account(ctx, c.ktopl, k.key, { bwkey: werks, shkzg: s > 0 ? 'H' : 'S' }), -s * k.v, -s * k.w), ...x });
    db.insert('EKBZ', { EBELN: po.EBELN, EBELP: po.EBELP, STUNR: k.stunr, ZAEHK: k.zaehk, VGABE: '1', GJAHR: doc.mjahr, BELNR: doc.mblnr, BUZEI: seg.ZEILE, BEWTP: 'F', BUDAT: budat, MENGE: q, BPMNG: priceQty(po, q), DMBTR: k.v, WRBTR: k.w, WAERS: ko.WAERS, AREWR: k.v, AREWW: k.w, SHKZG: seg.SHKZG, XBLNR: doc.xblnr, LIFNR: k.lifnr, KSCHL: k.kschl, HSWAE: c.waers, CPUDT: ctx.date, CPUTM: ctx.time, ERNAM: ctx.user, WKURS: kursf });
  }

  // Order history, schedule line and "delivery completed" follow at once, so that a second item of the same document sees them.
  const net = r3(all.grq + dir * q) * (po.RETPO ? -1 : 1), done = ko.BSTYP !== 'L' && net >= r3(po.MENGE * (1 - po.UNTTO / 100)) - 1e-9 || !!it.elikz; seg.ELIKZ = done && dir > 0 ? 'X' : '';
  db.insert('EKBE', { EBELN: po.EBELN, EBELP: po.EBELP, ZEKKN: kn?.ZEKKN || 0, VGABE: '1', GJAHR: doc.mjahr, BELNR: doc.mblnr, BUZEI: seg.ZEILE, BEWTP: 'E', BWART: bwart, BUDAT: budat, MENGE: q, BPMNG: priceQty(po, q), DMBTR: v, WRBTR: w, WAERS: ko.WAERS, AREWR: v, AREWW: w, HSWAE: c.waers,
    SHKZG: seg.SHKZG, ELIKZ: seg.ELIKZ, XBLNR: doc.xblnr, ...refKey, GRUND: seg.GRUND, CPUDT: ctx.date, CPUTM: ctx.time, BLDAT: doc.bldat, MATNR: po.MATNR, EMATN: po.EMATN, WERKS: werks, ERNAM: ctx.user, MWSKZ: po.MWSKZ, LSMNG: q, LSMEH: po.MEINS, WKURS: kursf, CHARG: charg });
  schedule(ctx, po, net); if (done !== !!po.ELIKZ && (done || dir < 0)) db.update('EKPO', { EBELN: po.EBELN, EBELP: po.EBELP }, { ELIKZ: done ? 'X' : '' });
}
/* Planned delivery costs of a receipt: the conditions of the item that have an accrual key (KONV-KVSL2, FR1 freight, FR3 customs), shared out by quantity.
   A return or cancellation takes back what the receipt had. */
function deliveryCosts(ctx, ko, po, q, kursf, ref) {
  const { db } = ctx; if (ref) { const g = db.one('EKBE', { EBELN: po.EBELN, EBELP: po.EBELP, VGABE: '1', GJAHR: ref.GJAHR, BELNR: ref.BELNR, BUZEI: ref.BUZEI }); return db.select('EKBZ', { EBELN: po.EBELN, EBELP: po.EBELP, VGABE: '1', GJAHR: ref.GJAHR, BELNR: ref.BELNR, BUZEI: ref.BUZEI }, { order: 'STUNR, ZAEHK' }).map(z => ({ stunr: z.STUNR, zaehk: z.ZAEHK, kschl: z.KSCHL, lifnr: z.LIFNR, key: costKey(ctx, ko, po, z), v: r2(z.AREWR * q / g.MENGE), w: r2(z.AREWW * q / g.MENGE) })); }
  return db.select('KONV', { KNUMV: ko.KNUMV, KPOSN: pad(po.EBELP, 6) }, { order: 'STUNR, ZAEHK' }).filter(k => k.KVSL2 && !k.KSTAT && k.KWERT).map(k => { const w = k.KWERT * q / po.MENGE; return { stunr: k.STUNR, zaehk: k.ZAEHK, kschl: k.KSCHL, lifnr: k.LIFNR, key: k.KVSL2, v: r2(w * kursf), w: r2(w) }; });
}
// Account key of one delivery cost of an item.
export const costKey = (ctx, ko, po, z) => ctx.db.one('KONV', { KNUMV: ko.KNUMV, KPOSN: pad(po.EBELP, 6), STUNR: z.STUNR, ZAEHK: z.ZAEHK })?.KVSL2 || 'FR1';
// Spreads the received quantity over the schedule lines, earliest first.
function schedule(ctx, po, received) {
  const ls = ctx.db.select('EKET', { EBELN: po.EBELN, EBELP: po.EBELP }, { order: 'ETENR', fields: ['ETENR', 'MENGE', 'WEMNG'] }); let left = received;
  ls.forEach((l, i) => { const n = i === ls.length - 1 ? left : Math.min(left, l.MENGE); left = r3(left - n); if (n !== l.WEMNG) ctx.db.update('EKET', { EBELN: po.EBELN, EBELP: po.EBELP, ETENR: l.ETENR }, { WEMNG: n }); });
}
// 543/544: components consumed from the stock at the subcontractor, as given with the receipt or as planned in the order (RESB). Returns their value, plus for a receipt.
function components(doc, bwart, it, ko, po, ref, q, parent, fc) {
  const { ctx, period } = doc, out = PO_MOVES[bwart] > 0; const plan = ctx.db.select('RESB', { EBELN: po.EBELN, EBELP: po.EBELP, XLOEK: '' }); let total = 0, list = it.components || plan.map(b => ({ matnr: b.MATNR, menge: r3(b.BDMNG * q / po.MENGE) }));
  if (!out && ref) { const seg = ctx.db.one('MSEG', { MBLNR: ref.BELNR, MJAHR: ref.GJAHR, ZEILE: ref.BUZEI }); list = ctx.db.select('MSEG', { MBLNR: ref.BELNR, MJAHR: ref.GJAHR, BWART: '543', PARENT_ID: seg.LINE_ID }).map(m => ({ matnr: m.MATNR, charg: m.CHARG, menge: r3(m.MENGE * q / seg.BSTMG), dv: r2(m.DMBTR * q / seg.BSTMG) })); }
  list = list.flatMap(k => out && !k.charg && batchManaged(ctx, k.matnr, po.WERKS) ? pickBatches(ctx, { matnr: k.matnr, werks: po.WERKS, menge: k.menge, vendor: ko.LIFNR, there: true, date: doc.budat }).map(b => ({ ...k, ...b })) : [k]);
  for (const k of list) {
    const m = material(ctx, k.matnr); stock(ctx, k.matnr, po.WERKS, '', out ? -k.menge : k.menge, m.MEINS, period, { vendor: ko.LIFNR, there: true, charg: k.charg || '' });
    const need = plan.find(b => b.MATNR === k.matnr); if (need) { need.ENMNG = r3(Math.max(0, need.ENMNG + (out ? k.menge : -k.menge))); ctx.db.update('RESB', { RSNUM: need.RSNUM, RSPOS: need.RSPOS, RSART: need.RSART }, { ENMNG: need.ENMNG, KZEAR: need.ENMNG >= need.BDMNG ? 'X' : '' }); }
    const val = valuate(ctx, { matnr: k.matnr, bwkey: po.WERKS, dq: out ? -k.menge : k.menge, dv: k.dv, period, charg: k.charg }); total = r2(total - val.bsx);
    const seg = segment(doc, { BWART: out ? '543' : '544', XAUTO: 'X', MATNR: k.matnr, WERKS: po.WERKS, CHARG: k.charg, SOBKZ: 'O', LIFNR: ko.LIFNR, SHKZG: out ? 'H' : 'S', DMBTR: Math.abs(val.bsx), MENGE: k.menge, MEINS: m.MEINS, EBELN: po.EBELN, EBELP: po.EBELP, KZBEW: 'B', PRCTR: val.prctr, RSNUM: need?.RSNUM, RSPOS: need?.RSPOS, PARENT_ID: parent.LINE_ID, LINE_DEPTH: '01', ...valued(val) });
    doc.fi.push({ ...line('BSX', account(ctx, doc.plant(po.WERKS).ktopl, 'BSX', { bwkey: po.WERKS, bklas: val.m.BKLAS }), val.bsx, r2(val.bsx / fc.kursf)), matnr: k.matnr, werks: po.WERKS, menge: k.menge, meins: m.MEINS, prctr: val.prctr, zuonr: doc.budat, seg, ...fc });
  }
  return total;
}

// Goods issue, scrap, first stock, count differences, returns from customers.
function plainItem(doc, bwart, sobkz, it) {
  const { ctx, budat, period } = doc; let [dir, komok, insmk = ''] = fromOrder(it) && ORDER_MOVES[bwart] || MOVES[bwart], src = null;
  if (it.smbln) { src = ctx.db.one('MSEG', { MBLNR: it.smbln, MJAHR: it.sjahr || doc.mjahr, ZEILE: pad(it.smblp || 1, 4) }); if (!src) ctx.error('M7', '061', 'Document does not contain any items'); it = { matnr: src.MATNR, werks: src.WERKS, lgort: src.LGORT, charg: src.CHARG, menge: src.MENGE, kostl: src.KOSTL, aufnr: src.NPLNR || src.AUFNR, ...(src.NPLNR && { aufpl: src.AUFPL, aplzl: src.APLZL }), lifnr: src.LIFNR, ...ownerIn(src), insmk: insmk ? undefined : src.INSMK, ...it }; sobkz = src.SOBKZ; }
  if (!insmk && it.insmk && goodsKind(bwart)) insmk = it.insmk; // receipts from production may go into quality inspection
  const m = material(ctx, it.matnr), c = doc.plant(it.werks), use = komok === 'VBR' || komok === 'VNG', charg = it.charg || '';
  if (['201', '202'].includes(bwart) && !it.kostl) ctx.error('M7', '018', 'Enter Cost Center');
  if (['261', '262'].includes(bwart) && !it.aufnr && !it.kostl) ctx.error('KD', '006', 'Enter an existing order');
  if (['221', '222'].includes(bwart) && !+it.projk) ctx.error('M8', '316', 'Enter a WBS element'); if (['281', '282'].includes(bwart) && !(it.aufnr && it.aufpl)) ctx.error('M7', '294', 'Enter a network');
  if (!(it.menge > 0)) ctx.error('M7', '040', 'Enter a quantity');
  if (charg && dir > 0) batch(ctx, it.matnr, it.werks, { hsdat: budat, ...it });
  const cc = it.kostl && use ? costCentre(ctx, c.bukrs, it.kostl, budat) : null; const owner = ownerOf(ctx, sobkz, it), wbs = ['221', '222'].includes(bwart) ? pad(it.projk, 8) : undefined, net = it.aufpl ? { aufpl: it.aufpl, aplzl: it.aplzl } : null; if (sobkz && !owner) return withdrawal(doc, bwart, sobkz, it, { m, c, cc, src, dir, komok, use });
  stock(ctx, it.matnr, it.werks, it.lgort, dir * it.menge, m.MEINS, period, { owner, insmk, charg });
  const plain = { BWART: bwart, MATNR: it.matnr, WERKS: it.werks, LGORT: it.lgort, CHARG: charg, INSMK: insmk === 'R' ? '' : insmk, SHKZG: dir > 0 ? 'S' : 'H', MENGE: r3(it.menge), MEINS: m.MEINS, GRUND: it.grund || 0, SGTXT: it.text, SMBLN: src?.MBLNR, SJAHR: src?.MJAHR, SMBLP: src?.ZEILE, MENGU: 'X', ...marked(owner) };
  if (!komok) return segment(doc, { ...plain, BUSTM: 'MA01', ...given(it) }); // returns stock is not valuated
  const value = it.exbwr ?? (src ? r2(src.DMBTR * it.menge / src.MENGE) : undefined);
  const val = valuate(ctx, { matnr: it.matnr, bwkey: it.werks, dq: dir * it.menge, dv: value === undefined ? undefined : dir * value, period, owner, charg }), full = value === undefined ? val.bsx : dir * value, diff = r2(full - val.bsx), bk = { bwkey: it.werks, bklas: val.m.BKLAS };
  const off = it.hkont || gbb(ctx, c.ktopl, { ...bk, komok, shkzg: dir > 0 ? 'H' : 'S' }), fc = { bukrs: c.bukrs, waers: c.waers, kursf: 1 };
  const seg = segment(doc, { ...plain, DMBTR: Math.abs(val.bsx), EXBWR: it.exbwr || 0, KOKRS: cc ? c.kokrs : '', KOSTL: cc ? it.kostl : '', PRCTR: cc?.PRCTR || val.prctr, ...(net ? { NPLNR: it.aufnr, AUFPL: net.aufpl, APLZL: net.aplzl } : { AUFNR: it.aufnr }), ...(wbs && { PS_PSP_PNR: wbs }), SAKTO: off, KZVBR: use ? 'V' : '', BUSTM: 'MA01', BUSTW: 'WA01', ...(goodsKind(bwart) && { KZBEW: 'F' }), ...valued(val), ...given(it) });
  const x = { matnr: it.matnr, werks: it.werks, menge: seg.MENGE, meins: m.MEINS, zuonr: budat, seg, ...fc };
  doc.fi.push({ ...line('BSX', account(ctx, c.ktopl, 'BSX', bk), val.bsx, val.bsx), ...x, prctr: val.prctr, ...owned(owner) }, { ...line('GBB', off, -full, -full), ...x, ...owned(owner), ...(cc || it.aufnr || wbs ? { kostl: cc ? it.kostl : '', prctr: cc?.PRCTR, aufnr: it.aufnr, aufps: it.aufps, ...net, projk: wbs } : {}) });
  if (diff) doc.fi.push({ ...line('PRD', account(ctx, c.ktopl, 'PRD', bk), diff, diff), ...x, prctr: val.prctr });
  return seg;
}
const goodsKind = bwart => ['101', '102', '531', '532'].includes(bwart);
const gbb = (ctx, ktopl, o) => account(ctx, ktopl, 'GBB', { ...o, optional: o.komok in KOMOK_ELSE }) || account(ctx, ktopl, 'GBB', { ...o, komok: KOMOK_ELSE[o.komok] });
// Goods issue from a vendor's consignment stock. The goods were never ours: MBEW stays as it is, and the consumption is owed to the vendor at the consignment price until MRKO settles it.
function withdrawal(doc, bwart, sobkz, it, { m, c, cc, src, dir, komok, use }) {
  const { ctx, period } = doc, q = r3(it.menge); if (sobkz !== 'K' || !use || !it.lifnr) ctx.error('M7', '071', 'Enter a vendor for special stock K');
  stock(ctx, it.matnr, it.werks, it.lgort, dir * q, m.MEINS, period, { vendor: it.lifnr, charg: it.charg || '' });
  const v = src ? r2(src.DMBTR * q / src.MENGE) : consignmentValue(doc, it, q, c), bk = { bwkey: it.werks, bklas: ctx.db.one('MBEW', { MATNR: it.matnr, BWKEY: it.werks, BWTAR: '' })?.BKLAS || '' }, off = it.hkont || account(ctx, c.ktopl, 'GBB', { ...bk, komok, shkzg: dir > 0 ? 'H' : 'S' });
  const seg = segment(doc, { BWART: bwart, MATNR: it.matnr, WERKS: it.werks, LGORT: it.lgort, CHARG: it.charg, SOBKZ: 'K', LIFNR: it.lifnr, SHKZG: dir > 0 ? 'S' : 'H', DMBTR: v, MENGE: q, MEINS: m.MEINS, KOKRS: cc ? c.kokrs : '', KOSTL: cc ? it.kostl : '', PRCTR: cc?.PRCTR, AUFNR: it.aufnr, SAKTO: off, KZVBR: 'V', GRUND: it.grund || 0, SGTXT: it.text,
    SMBLN: src?.MBLNR, SJAHR: src?.MJAHR, SMBLP: src?.ZEILE, MENGU: 'X', ...given(it) });
  const x = { matnr: it.matnr, werks: it.werks, menge: q, meins: m.MEINS, seg, bukrs: c.bukrs, waers: c.waers, kursf: 1 };
  doc.fi.push({ ...line('GBB', off, -dir * v, -dir * v), ...x, zuonr: doc.budat, kostl: cc ? it.kostl : '', prctr: cc?.PRCTR, aufnr: it.aufnr }, { ...line('KON', account(ctx, c.ktopl, 'KON', bk), dir * v, dir * v), ...x, zuonr: owed(seg) });
}
// The liability carries the material document line as assignment, so that the settlement can be matched to it.
export const owed = s => s.MBLNR + s.MJAHR + s.ZEILE;
function consignmentValue({ ctx, budat }, it, q, c) {
  const info = infoRecord(ctx, { lifnr: it.lifnr, matnr: it.matnr, ekorg: ctx.db.one('T001W', { WERKS: it.werks })?.EKORG || '1000', werks: it.werks, esokz: '2', date: budat }); if (!info?.netpr) ctx.error('ME', '076', `No consignment price data created for vendor ${it.lifnr}`);
  return r2(q * info.netpr / info.peinh * rateOn(ctx, info.waers || c.waers, c.waers, budat));
}

// Transfers inside a plant: between storage locations (311, 313/315), between kinds of stock (321, 322, 343, 344, 350, 453...), consignment to own stock (411 K), to and from a subcontractor (541/542). Two lines; SAP makes the second one itself.
function transferItem(doc, bwart, sobkz, it) {
  const { ctx, budat, period } = doc, [from, to] = TRANSFERS[bwart];
  if (it.smbln) { const s = ctx.db.one('MSEG', { MBLNR: it.smbln, MJAHR: it.sjahr || doc.mjahr, ZEILE: pad(it.smblp || 1, 4) }); if (!s) ctx.error('M7', '061', 'Document does not contain any items'); it = { matnr: s.MATNR, werks: s.WERKS, lgort: s.UMLGO || s.LGORT, umlgo: s.LGORT, charg: s.CHARG, menge: s.MENGE, lifnr: s.LIFNR, ...ownerIn(s), ...it }; sobkz ||= s.SOBKZ; }
  const m = material(ctx, it.matnr), c = doc.plant(it.werks), q = r3(it.menge), charg = it.charg || '', owner = ownerOf(ctx, sobkz, it), base = { BWART: bwart, MATNR: it.matnr, WERKS: it.werks, CHARG: charg, MENGE: q, MEINS: m.MEINS, SGTXT: it.text, GRUND: it.grund || 0, MENGU: 'X', ...(it.smbln && { SMBLN: it.smbln, SJAHR: it.sjahr || doc.mjahr, SMBLP: pad(it.smblp || 1, 4) }) };
  if (!(q > 0)) ctx.error('M7', '040', 'Enter a quantity');
  const other = { UMMAT: it.matnr, UMWRK: it.werks, UMLGO: it.umlgo || it.lgort, UMCHA: charg };
  const twice = (a, b) => [segment(doc, { ...base, SHKZG: 'H', ...a, ...other, ...given(it) }), segment(doc, { ...base, SHKZG: 'S', XAUTO: 'X', PARENT_ID: pad(doc.segs.length, 6), LINE_DEPTH: '01', ...b })];
  const x = seg => ({ matnr: it.matnr, werks: it.werks, menge: q, meins: m.MEINS, zuonr: budat, seg, bukrs: c.bukrs, waers: c.waers, kursf: 1 });
  if ((bwart === '411' || bwart === '412') && owner) return release(doc, bwart, it, { owner, c, m, q, charg, twice, x });
  if (bwart === '411' || bwart === '412') {
    if (sobkz !== 'K' || !it.lifnr) ctx.error('M7', '071', 'Enter a vendor for special stock K');
    stock(ctx, it.matnr, it.werks, it.lgort, -q, m.MEINS, period, { vendor: it.lifnr, charg });
    const v = consignmentValue(doc, it, q, c); stock(ctx, it.matnr, it.werks, it.lgort, q, m.MEINS, period, { charg }); const val = valuate(ctx, { matnr: it.matnr, bwkey: it.werks, dq: q, dv: v, period, charg }), diff = r2(v - val.bsx), bk = { bwkey: it.werks, bklas: val.m.BKLAS };
    const [own, seg] = twice({ LGORT: it.lgort, SOBKZ: 'K', LIFNR: it.lifnr, DMBTR: v }, { LGORT: it.lgort, LIFNR: it.lifnr, DMBTR: val.bsx, PRCTR: val.prctr, ...valued(val) });
    doc.fi.push({ ...line('BSX', account(ctx, c.ktopl, 'BSX', bk), val.bsx, val.bsx), ...x(seg), prctr: val.prctr }, { ...line('KON', account(ctx, c.ktopl, 'KON', bk), -v, -v), ...x(seg), zuonr: owed(own) });
    if (diff) doc.fi.push({ ...line('PRD', account(ctx, c.ktopl, 'PRD', bk), diff, diff), ...x(seg), prctr: val.prctr });
  } else if (bwart === '541' || bwart === '542') {
    if (!it.lifnr) ctx.error('M8', '190', 'Enter a vendor');
    const out = bwart === '541', own = { LGORT: it.lgort, LIFNR: it.lifnr }, there = { SOBKZ: 'O', LIFNR: it.lifnr };
    stock(ctx, it.matnr, it.werks, '', out ? q : -q, m.MEINS, period, { vendor: it.lifnr, there: true, charg });
    stock(ctx, it.matnr, it.werks, it.lgort, out ? -q : q, m.MEINS, period, { charg }); twice(out ? own : there, out ? there : own);
  } else {
    const umlgo = it.umlgo || it.lgort, code = k => k === 'R' || k === 'U' ? '' : k; if (umlgo === it.lgort && from === to) ctx.error('M7', '039', 'Enter a storage location');
    stock(ctx, it.matnr, it.werks, it.lgort, -q, m.MEINS, period, { owner, insmk: from, charg }); stock(ctx, it.matnr, it.werks, umlgo, q, m.MEINS, period, { owner, insmk: to, charg });
    const [a, b] = twice({ LGORT: it.lgort, INSMK: code(from), ...marked(owner) }, { LGORT: umlgo, INSMK: code(to), ...marked(owner) });
    if ((from === 'R') !== (to === 'R')) {
      const s = from === 'R' ? 1 : -1, val = valuate(ctx, { matnr: it.matnr, bwkey: it.werks, dq: s * q, period, charg }), bk = { bwkey: it.werks, bklas: val.m.BKLAS }, seg = s > 0 ? b : a; Object.assign(seg, valued(val), { DMBTR: Math.abs(val.bsx), PRCTR: val.prctr });
      doc.fi.push({ ...line('BSX', account(ctx, c.ktopl, 'BSX', bk), val.bsx, val.bsx), ...x(seg), prctr: val.prctr }, { ...line('GBB', gbb(ctx, c.ktopl, { ...bk, komok: 'VAX', shkzg: s > 0 ? 'H' : 'S' }), -val.bsx, -val.bsx), ...x(seg), prctr: val.prctr });
    }
  }
}

// 411 E, Q: stock of a sales order or a project becomes ours. 412 the other way. The value goes along; where a standard price stops it, the difference is a price difference of the transfer (AUM).
function release(doc, bwart, it, { owner, c, m, q, charg, twice, x }) {
  const { ctx, period } = doc, free = bwart === '411', lgort = it.lgort, umlgo = it.umlgo || lgort, to = free ? null : owner, from = free ? owner : null;
  stock(ctx, it.matnr, it.werks, lgort, -q, m.MEINS, period, { owner: from, charg }); stock(ctx, it.matnr, it.werks, umlgo, q, m.MEINS, period, { owner: to, charg });
  const a = valuate(ctx, { matnr: it.matnr, bwkey: it.werks, dq: -q, period, owner: from, charg }), v = r2(-a.bsx), b = valuate(ctx, { matnr: it.matnr, bwkey: it.werks, dq: q, dv: v, period, owner: to, charg }), diff = r2(v - b.bsx);
  const [sa, sb] = twice({ LGORT: lgort, DMBTR: v, PRCTR: a.prctr, ...valued(a), ...marked(from) }, { LGORT: umlgo, DMBTR: Math.abs(b.bsx), PRCTR: b.prctr, ...valued(b), ...marked(to) }), bk = val => ({ bwkey: it.werks, bklas: val.m.BKLAS }), bsx = (val, seg, o) => ({ ...line('BSX', account(ctx, c.ktopl, 'BSX', bk(val)), val.bsx, val.bsx), ...x(seg), prctr: val.prctr, ...owned(o) });
  sa.UMSOK = to?.sobkz || ''; doc.fi.push(bsx(a, sa, from), bsx(b, sb, to)); if (diff) doc.fi.push({ ...line('AUM', account(ctx, c.ktopl, 'AUM', { ...bk(b), shkzg: diff > 0 ? 'S' : 'H' }), diff, diff), ...x(sb), prctr: b.prctr });
}

/* Between plants, or from one material to another. The value moves when the goods leave: out at the price of the sending side, in at that value (moving average) or at the standard price, with the difference on AUM.
   301 one step. 303 then 305 two steps. 351 or 641 (with a delivery) then 101 for a stock transport order. 309 material to material.
   Item: { matnr, werks, lgort, menge, umwrk, umlgo, ummat }. 305: { matnr, werks, lgort } of the receiving side. 351, 641: { ebeln, ebelp, menge, lgort of the sending plant }. Cancel with smbln, sjahr, smblp of the first line. */
function plantItem(doc, bwart, it) {
  const { ctx, budat, period } = doc, { db } = ctx, { from = 'S', to, back } = PLANT_MOVES[bwart]; let src = null, po = null, ko = null;
  if (back) {
    src = it.smbln && db.one('MSEG', { MBLNR: it.smbln, MJAHR: it.sjahr || doc.mjahr, ZEILE: pad(it.smblp || 1, 4) }); if (!src || src.BWART !== back) ctx.error('M7', '061', 'Document does not contain any items');
    it = { matnr: src.MATNR, werks: src.WERKS, lgort: src.LGORT, charg: src.CHARG, umwrk: src.UMWRK, umlgo: src.UMLGO, ummat: src.UMMAT, menge: src.MENGE, ebeln: src.EBELN, ebelp: src.EBELP, ...it };
  }
  if (it.ebeln) { ({ ko, po } = purchaseOrder(ctx, it.ebeln, it.ebelp)); if (po.PSTYP !== '7') ctx.error('M7', '873', `Movement type ${bwart} is not allowed`); it = { matnr: po.MATNR, werks: ko.RESWK, umwrk: po.WERKS, ...it, menge: toBase(po, it.menge) }; } else if (to === 'T') ctx.error('M7', '003', 'Enter a purchase order');
  const m = material(ctx, it.matnr), ummat = it.ummat || it.matnr, umwrk = it.umwrk || it.werks, q = r3(it.menge), un = ummat === it.matnr ? m : material(ctx, ummat), uq = it.ummenge ?? (un.MEINS === m.MEINS ? q : ctx.error('M7', '040', 'Enter a quantity'));
  if (from === 'S' && ummat === it.matnr && umwrk === it.werks) ctx.error('06', '753', 'Please enter a different material and/or a different plant');
  if (batchManaged(ctx, ummat, umwrk) && !it.charg) { if (from === 'S') { for (const b of pickBatches(ctx, { matnr: it.matnr, werks: it.werks, lgort: it.lgort, menge: q, date: budat })) plantItem(doc, bwart, { ...it, ...b, menge: po ? r3(b.menge * po.UMREN / po.UMREZ) : b.menge }); return; } it = { ...it, charg: comingBatch(ctx, it) }; }
  const A = { matnr: it.matnr, werks: it.werks, lgort: from === 'S' ? it.lgort : '', kind: from, q, meins: m.MEINS, charg: it.charg || '' }, B = { matnr: ummat, werks: umwrk, lgort: to === 'S' ? (from === 'W' ? it.lgort || it.umlgo : it.umlgo || it.lgort) : '', kind: to, q: uq, meins: un.MEINS, charg: it.charg ? it.umcha || it.charg : '' };
  const [a, b] = back ? [B, A] : [A, B]; // a loses, b gains
  const move = (x, dq) => x.kind === 'S' ? stock(ctx, x.matnr, x.werks, x.lgort, dq, x.meins, period, { charg: x.charg }) : onTheWay(ctx, x.matnr, x.werks, x.kind === 'W' ? 'UMLMC' : 'TRAME', dq, x.meins);
  if (b.charg) batch(ctx, b.matnr, b.werks, { ...it, charg: b.charg }, a.matnr === b.matnr ? {} : (o => o ? { VFDAT: o.VFDAT, HSDAT: o.HSDAT, LICHA: o.LICHA, LIFNR: o.LIFNR } : {})(db.one('MCH1', { MATNR: a.matnr, CHARG: a.charg })));
  move(a, -a.q); move(b, b.q);
  const base = x => ({ BWART: bwart, MATNR: x.matnr, WERKS: x.werks, LGORT: x.lgort, CHARG: x.charg, MENGE: x.q, MEINS: x.meins, SGTXT: it.text, MENGU: 'X', ...(po && { EBELN: po.EBELN, EBELP: po.EBELP, KZBEW: 'B' }), ...(src && { SMBLN: src.MBLNR, SJAHR: src.MJAHR, SMBLP: src.ZEILE }) });
  const s1 = segment(doc, { ...base(A), SHKZG: back ? 'S' : 'H', UMMAT: B.matnr, UMWRK: B.werks, UMLGO: B.lgort, UMCHA: B.charg, ...(po && { ERFMG: r3(q * po.UMREN / po.UMREZ), ERFME: po.MEINS }), ...given(it) }), s2 = segment(doc, { ...base(B), SHKZG: back ? 'H' : 'S', XAUTO: 'X', PARENT_ID: s1.LINE_ID, LINE_DEPTH: '01' }), [sa, sb] = back ? [s2, s1] : [s1, s2];
  if (a.matnr !== b.matnr || a.werks !== b.werks) {
    const ca = doc.plant(a.werks), cb = doc.plant(b.werks), old = back ? r2(src.DMBTR * q / src.MENGE) : undefined, va = valuate(ctx, { matnr: a.matnr, bwkey: a.werks, dq: -a.q, period, charg: a.charg }), v = -va.bsx, vb = valuate(ctx, { matnr: b.matnr, bwkey: b.werks, dq: b.q, dv: old ?? v, period, charg: b.charg }), diff = r2(v - vb.bsx);
    Object.assign(sa, valued(va), { DMBTR: Math.abs(va.bsx), PRCTR: va.prctr }); Object.assign(sb, valued(vb), { DMBTR: Math.abs(vb.bsx), PRCTR: vb.prctr });
    const put = (x, c, val, seg, k, hkont, v) => v && doc.fi.push({ ...line(k, hkont, v, v), matnr: x.matnr, werks: x.werks, menge: x.q, meins: x.meins, zuonr: budat, seg, prctr: val.prctr, bukrs: c.bukrs, waers: c.waers, kursf: 1 }), bk = (x, val) => ({ bwkey: x.werks, bklas: val.m.BKLAS });
    put(a, ca, va, sa, 'BSX', account(ctx, ca.ktopl, 'BSX', bk(a, va)), va.bsx); put(b, cb, vb, sb, 'BSX', account(ctx, cb.ktopl, 'BSX', bk(b, vb)), vb.bsx); if (diff) put(b, cb, vb, sb, 'AUM', account(ctx, cb.ktopl, 'AUM', { ...bk(b, vb), shkzg: diff > 0 ? 'S' : 'H' }), diff);
    if (ca.bukrs !== cb.bukrs) { const clearing = (x, y) => db.one('T001U', { VBUKR: x, ABUKR: y })?.KONTS || ctx.error('F5', '123', `Define posting key for company code clearing ${x}, ${y}`); put(a, ca, va, sa, 'BUV', clearing(ca.bukrs, cb.bukrs), v); put(b, cb, vb, sb, 'BUV', clearing(cb.bukrs, ca.bukrs), -v); }
  }
  if (po) sent(doc, bwart, { ...it, menge: r3(q * po.UMREN / po.UMREZ) }, s1);
}
// The batch that is on its way to a plant: the oldest one sent there that has not arrived in full.
function comingBatch(ctx, it) {
  const w = { MATNR: it.matnr, WERKS: it.werks, LGORT: '', CHARG: { op: '>', v: '' }, ...(it.ebeln && { EBELN: it.ebeln, EBELP: pos5(it.ebelp) }) }, left = new Map(); for (const s of ctx.db.select('MSEG', w, { order: 'MJAHR, MBLNR, ZEILE', fields: ['CHARG', 'SHKZG', 'MENGE'] })) left.set(s.CHARG, r3((left.get(s.CHARG) || 0) + sg(s) * s.MENGE));
  return [...left].find(([, n]) => n >= it.menge)?.[0] || [...left].sort((a, b) => b[1] - a[1])[0]?.[0] || '';
}
// Order history of what the sending plant issued (category U).
// The GR/IR line also shows the quantity in the unit of the price.
export const perPrice = (po, q) => ({ BPMNG: priceQty(po, q), BPRME: po.BPRME, PEINH: po.PEINH });
function sent(doc, bwart, it, seg) {
  const { ctx } = doc, { ko, po } = purchaseOrder(ctx, it.ebeln, it.ebelp), dir = seg.SHKZG === 'H' ? 1 : -1, c = doc.plant(seg.WERKS), key = { EBELN: po.EBELN, EBELP: po.EBELP };
  ctx.db.insert('EKBE', { ...key, ZEKKN: 0, VGABE: '6', GJAHR: doc.mjahr, BELNR: doc.mblnr, BUZEI: seg.ZEILE, BEWTP: 'U', BWART: bwart, BUDAT: doc.budat, MENGE: it.menge, BPMNG: it.menge, DMBTR: seg.DMBTR, WRBTR: seg.DMBTR, WAERS: c.waers, HSWAE: c.waers, SHKZG: seg.SHKZG, XBLNR: doc.xblnr, CPUDT: ctx.date, CPUTM: ctx.time, BLDAT: doc.bldat, MATNR: po.MATNR, EMATN: po.EMATN, WERKS: po.WERKS, ERNAM: ctx.user, LSMNG: it.menge, LSMEH: po.MEINS, CHARG: seg.CHARG });
  let left = dir * it.menge; for (const l of ctx.db.select('EKET', key, { order: dir > 0 ? 'ETENR' : 'ETENR DESC' })) { const n = dir > 0 ? Math.min(left, Math.max(0, r3(l.MENGE - l.WAMNG))) : -Math.min(-left, l.WAMNG); if (n) ctx.db.update('EKET', { ...key, ETENR: l.ETENR }, { WAMNG: r3(l.WAMNG + n) }); left = r3(left - n); }
  const all = r3(sum(ctx.db.select('EKET', key, { fields: ['WAMNG'] }), l => l.WAMNG)) >= po.MENGE ? 'X' : ''; if (all !== po.EGLKZ) ctx.db.update('EKPO', key, { EGLKZ: all }); // everything has left the other plant
}
// 101 for a stock transport order: from transit into the storage location. The value moved with the goods issue, so there is no accounting document.
function transportReceipt(doc, bwart, it, ko, po, src) {
  const { ctx, period } = doc, { db } = ctx, dir = PO_MOVES[bwart]; if (!['101', '102'].includes(bwart)) ctx.error('M7', '873', `Movement type ${bwart} is not allowed`); doc.plant(po.WERKS);
  const all = position(history(ctx, po.EBELN, po.EBELP)), q = r3(it.menge), base = toBase(po, q); if (!(q > 0)) ctx.error('M7', '040', 'Enter a quantity');
  const charg = it.charg || src?.CHARG || (batchManaged(ctx, po.MATNR, po.WERKS) ? comingBatch(ctx, { matnr: po.MATNR, werks: po.WERKS, menge: base, ebeln: po.EBELN, ebelp: po.EBELP }) : ''), lgort = it.lgort || src?.LGORT || po.LGORT, insmk = it.insmk ?? (src ? src.INSMK : po.INSMK);
  onTheWay(ctx, po.MATNR, po.WERKS, 'TRAME', -dir * base, po.LMEIN); stock(ctx, po.MATNR, po.WERKS, lgort, dir * base, po.LMEIN, period, { insmk, charg });
  const same = { BWART: bwart, MATNR: po.MATNR, EMATN: po.EMATN, WERKS: po.WERKS, CHARG: charg, MENGE: base, MEINS: po.LMEIN, ERFMG: q, ERFME: po.MEINS, EBELN: po.EBELN, EBELP: po.EBELP, KZBEW: 'B', MENGU: 'X', SGTXT: it.text };
  const seg = segment(doc, { ...same, LGORT: lgort, INSMK: insmk, SHKZG: dir > 0 ? 'S' : 'H', BPMNG: q, BPRME: po.BPRME, BSTMG: q, BSTME: po.MEINS, BUSTM: 'ME01', LFBNR: src?.LFBNR || doc.mblnr, LFBJA: src?.LFBJA || doc.mjahr, SMBLN: src?.MBLNR, SJAHR: src?.MJAHR, SMBLP: src?.ZEILE, ...given(it) }); seg.LFPOS = src?.LFPOS || seg.ZEILE;
  segment(doc, { ...same, SHKZG: dir > 0 ? 'H' : 'S', XAUTO: 'X', PARENT_ID: seg.LINE_ID, LINE_DEPTH: '01' });
  const net = r3(all.grq + dir * q), done = net >= r3(po.MENGE * (1 - po.UNTTO / 100)) - 1e-9 || !!it.elikz; seg.ELIKZ = done && dir > 0 ? 'X' : '';
  db.insert('EKBE', { EBELN: po.EBELN, EBELP: po.EBELP, ZEKKN: 0, VGABE: '1', GJAHR: doc.mjahr, BELNR: doc.mblnr, BUZEI: seg.ZEILE, BEWTP: 'E', BWART: bwart, BUDAT: doc.budat, MENGE: q, BPMNG: q, WAERS: ko.WAERS, HSWAE: ko.WAERS, SHKZG: seg.SHKZG, ELIKZ: seg.ELIKZ, XBLNR: doc.xblnr, LFBNR: seg.LFBNR, LFGJA: seg.LFBJA, LFPOS: seg.LFPOS, CPUDT: ctx.date, CPUTM: ctx.time, BLDAT: doc.bldat, MATNR: po.MATNR, EMATN: po.EMATN, WERKS: po.WERKS, ERNAM: ctx.user, LSMNG: q, LSMEH: po.MEINS, CHARG: charg });
  schedule(ctx, po, net); if (done !== !!po.ELIKZ && (done || dir < 0)) db.update('EKPO', { EBELN: po.EBELN, EBELP: po.EBELP }, { ELIKZ: done ? 'X' : '' });
}

export default { MIGO: goodsMovement };
