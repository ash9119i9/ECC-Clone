// Purchasing: requisition, purchase order, release, service entry, info record and material changes.
import { r2, r3, sum, pad, addDays, fiscal } from '../core/util.js';
import { keen, luck, references, tracking } from './habits.js';
import { account, assignment, controllingArea, costCentre, flag, goodsMovement, history, infoRecord, orderValue, position, priceQty, purchaseOrder, rateOn } from './mm-inventory.js';

const ITEM_CATEGORY = { '': '0', B: '1', K: '2', L: '3', U: '7', D: '9' }; // letters as on the screen, digits as stored
const category = v => ITEM_CATEGORY[v ?? ''] ?? String(v);
const local = (ctx, bukrs) => ctx.db.one('T001', { BUKRS: bukrs }) || ctx.error('F5', '165', `Company code ${bukrs} is not defined`);
// Internal numbers with their own range in NRIV if there is one, otherwise the next free number.
function next(ctx, object, table, field, len = 10) {
  if (ctx.db.one('NRIV', { OBJECT: object, SUBOBJECT: '', NRRANGENR: '01', TOYEAR: '0000' })) return ctx.number(object, '01', { len });
  const r = ctx.db.select(table, {}, { order: `"${field}" DESC`, limit: 1, fields: [field] })[0]; return pad(BigInt(r?.[field] || 0) + 1n, len);
}
function material(ctx, matnr, werks) {
  const m = ctx.db.select('MARA', { MATNR: matnr }, { fields: ['MEINS', 'BSTME', 'MATKL', 'MTART', 'LVORM', 'NTGEW', 'BRGEW', 'GEWEI', 'EAN11', 'VOLUM', 'VOLEH', 'MFRPN', 'MFRNR'] })[0]; if (!m) ctx.error('M3', '305', `The material ${matnr} does not exist or is not activated`);
  if (werks && !ctx.db.count('MARC', { MATNR: matnr, WERKS: werks })) ctx.error('M3', '351', `Material ${matnr} not maintained in plant ${werks}`);
  return { ...m, text: ctx.db.one('MAKT', { MATNR: matnr, SPRAS: 'E' })?.MAKTX || '' };
}
// The cost account of an assigned item: given, or from account determination by the valuation class of the material or material group.
function costAccount(ctx, bukrs, it, matkl, komok = 'VBR') {
  if (it.hkont) return it.hkont;
  const bklas = (it.matnr && ctx.db.one('MBEW', { MATNR: it.matnr, BWKEY: it.werks, BWTAR: '' })?.BKLAS) || ctx.db.one('T023', { MATKL: matkl || '' })?.BKLAS; if (!bklas) ctx.error('M8', '054', 'Enter a G/L account');
  return account(ctx, local(ctx, bukrs).KTOPL, 'GBB', { bwkey: it.werks, komok, bklas });
}

// What else an item is bought for, on the account assignment (EBKN, EKKN): a sales order item { vbeln, posnr }, a project { projk } or a network activity { nplnr, aufpl, aplzl }.
function purpose(ctx, it) {
  const { db } = ctx; if (!it.knttp) return {};
  if (it.vbeln) { const o = db.one('VBAP', { VBELN: it.vbeln, POSNR: pad(it.posnr, 6) }) || ctx.error('V1', '331', `Item ${it.posnr} does not exist`); return { VBELN: o.VBELN, VBELP: o.POSNR, PRCTR: o.PRCTR }; }
  if (it.nplnr) return { NPLNR: it.nplnr, AUFPL: it.aufpl, APLZL: it.aplzl }; return +it.projk ? { PS_PSP_PNR: it.projk } : {};
}
// The balance sheet account of an asset, from its account determination.
function assetAccount(ctx, bukrs, it) {
  if (it.hkont) return it.hkont; const a = ctx.db.one('ANLA', { BUKRS: bukrs, ANLN1: it.anln1 || '', ANLN2: it.anln2 || '0000' }); if (!a) ctx.error('AA', '001', `Asset ${it.anln1 || ''} not in company code ${bukrs}`);
  return ctx.db.one('T095', { KTOPL: local(ctx, bukrs).KTOPL, KTOGR: a.KTOGR, AFABE: '01' })?.KTANSW || ctx.error('KM', '863', `No account found for account determination key ${a.KTOGR} in chart of accounts ${local(ctx, bukrs).KTOPL}`);
}
// Purchasing messages are warnings, unless customizing (T160M) makes one an error. A warning does not stop the user.
export const warning = (ctx, id, no, text) => { if (ctx.db.one('T160M', { MSGVS: '00', ARBGB: id, MSGNR: no })?.MSGTP === 'E') ctx.error(id, no, text); };

// Goods with an owner go to the stock of a sales order (E) or project (Q) and are valued there (KZBWS M). Consignment is K.
const special = (ctx, it, pstyp) => { const s = pstyp === '2' ? 'K' : it.matnr && it.knttp && ctx.db.one('T163K', { KNTTP: it.knttp })?.SOBKZ || ''; return { SOBKZ: s, KZBWS: s === 'E' || s === 'Q' ? 'M' : '' }; };

// ---------- Quota arrangements ----------
/* Several suppliers share the need for a material (EQUK, EQUP). It counts only while it is valid and when the material master asks for it (MARC-USEQU). The next lot goes to the supplier with the lowest rating:
   (allocated quantity EQUP-QUMNG + base quantity EQUP-QUBMG) / quota EQUP-QUOTE. Requisitions and orders add to the allocated quantity. The quotas need not add up to 100. */
export function quotaOf(ctx, matnr, werks, date) {
  const { db } = ctx; if (!matnr || !db.select('MARC', { MATNR: matnr, WERKS: werks }, { fields: ['USEQU'] })[0]?.USEQU) return null;
  const k = db.select('EQUK', { MATNR: matnr, WERKS: werks, BDATU: { op: '>=', v: date } }, { order: 'BDATU', limit: 1 })[0]; return k && k.VDATU <= date ? { k, items: db.select('EQUP', { QUNUM: k.QUNUM }, { order: 'QUPOS' }) } : null;
}
export const nextSource = q => q.items.filter(i => i.QUOTE > 0 && !(i.MAXMG && i.QUMNG >= i.MAXMG)).map(i => [(i.QUMNG + i.QUBMG) / i.QUOTE, i]).sort((a, b) => a[0] - b[0] || (a[1].QUPOS < b[1].QUPOS ? -1 : 1))[0]?.[1];
function allocate(ctx, x, dq) { const key = x?.QUNUM && dq ? { QUNUM: x.QUNUM, QUPOS: x.QUPOS } : null, i = key && ctx.db.one('EQUP', key); if (i) ctx.db.update('EQUP', key, { QUMNG: r3(Math.max(0, i.QUMNG + dq)) }); }
const waiting = b => Math.max(0, r3(b.MENGE - b.BSMNG)); // of a requisition: not ordered yet
/* MEQ1 { matnr, werks, vdatu, bdatu, items: [{ lifnr, quote, qubmg, maxmg }] }: a new quota arrangement. An older one that is still valid ends the day before. */
function MEQ1(ctx, p) {
  const { db } = ctx, vdatu = p.vdatu || ctx.date, bdatu = p.bdatu || '99991231', w = { MATNR: p.matnr, WERKS: p.werks }; material(ctx, p.matnr, p.werks); if (!p.items?.length || bdatu < vdatu) ctx.error('06', '303', 'Please enter at least one vendor');
  for (const k of db.select('EQUK', w)) if (k.VDATU <= bdatu && k.BDATU >= vdatu) { if (k.VDATU >= vdatu) ctx.error('06', '513', 'Quota arrangement period already exists'); db.delete('EQUK', { ...w, BDATU: k.BDATU }); db.insert('EQUK', { ...k, BDATU: addDays(vdatu, -1) }); }
  const qunum = next(ctx, 'QUNUM', 'EQUK', 'QUNUM'); db.insert('EQUK', { ...w, BDATU: bdatu, VDATU: vdatu, QUNUM: qunum, ERDAT: ctx.date, ERNAM: ctx.user });
  p.items.forEach((it, i) => { if (!db.count('LFA1', { LIFNR: it.lifnr })) ctx.error('F2', '079', `Vendor ${it.lifnr} does not exist`); if (!(it.quote > 0)) ctx.error('00', '055', 'Fill in all required entry fields'); db.insert('EQUP', { QUNUM: qunum, QUPOS: pad(i + 1, 3), BESKZ: 'F', LIFNR: it.lifnr, QUOTE: it.quote, QUBMG: it.qubmg || 0, MAXMG: it.maxmg || 0 }); }); return { qunum };
}

// ---------- Requisition ----------
function ME51N(ctx, p) {
  const { db } = ctx, banfn = ctx.number('BANF', '01'), total = db.one('T161', { BSTYP: 'B', BSART: p.bsart || 'NB' })?.GSFRG; if (!p.items?.length) ctx.error('06', '110', 'Purchase requisition does not contain any items');
  p.items.forEach((it, i) => {
    if (it.vbeln) it = { ...it, knttp: it.knttp || 'M' }; const m = it.matnr ? material(ctx, it.matnr, it.werks) : null, key = { BANFN: banfn, BNFPO: pad((i + 1) * 10, 5) }, pstyp = category(it.pstyp), bukrs = db.one('T001K', { BWKEY: it.werks })?.BUKRS;
    if (!bukrs) ctx.error('M7', '892', `Plant ${it.werks} does not exist`); if (!(it.menge > 0)) ctx.error('M7', '040', 'Enter a quantity'); if (!m && !it.txz01) ctx.error('ME', '673', 'Please enter either material or short text');
    if (!m && !it.knttp) ctx.error('06', '026', 'Please enter material number or account assignment category');
    const quota = m && pstyp === '0' && !it.lifnr && !it.flief && !it.konnr && !it.reswk ? quotaOf(ctx, it.matnr, it.werks, it.lfdat || ctx.date) : null, source = quota && nextSource(quota); if (source) { it = { ...it, flief: source.LIFNR }; allocate(ctx, source, it.menge); }
    const v = m && db.one('MBEW', { MATNR: it.matnr, BWKEY: it.werks, BWTAR: '' }), peinh = it.peinh || (it.preis === undefined && v?.PEINH) || 1;
    db.insert('EBAN', { ...key, BSART: p.bsart || 'NB', BSTYP: 'B', STATU: 'N', ESTKZ: it.estkz || 'R', EKGRP: it.ekgrp, ERNAM: ctx.user, ERDAT: ctx.date, AFNAM: (it.afnam || ctx.user).slice(0, 12), TXZ01: it.txz01 || m.text, MATNR: it.matnr, EMATN: it.matnr, WERKS: it.werks, LGORT: it.lgort, ...special(ctx, it, pstyp), BANPR: '02', MATKL: it.matkl || m?.MATKL, MENGE: it.menge, MEINS: it.meins || m?.MEINS || (pstyp === '9' ? 'LE' : 'ST'),
      BADAT: ctx.date, LPEIN: '1', LFDAT: it.lfdat || addDays(ctx.date, 14), FRGDT: ctx.date, PREIS: it.preis ?? (v ? (v.VPRSV === 'S' ? v.STPRS : v.VERPR) : 0), PEINH: peinh, WAERS: local(ctx, bukrs).WAERS, PSTYP: pstyp, KNTTP: it.knttp, KZVBR: it.knttp ? 'V' : '', WEPOS: pstyp === '1' ? '' : 'X', REPOS: pstyp === '2' ? '' : 'X', EKORG: it.ekorg, LIFNR: it.lifnr, FLIEF: it.flief, RESWK: it.reswk, KONNR: it.konnr, KTPNR: it.konnr ? pad(it.ktpnr || 10, 5) : '', DISPO: it.dispo, BEDNR: it.bednr ?? tracking(ctx, banfn), BWTAR: it.bwtar, ...(source && { QUNUM: source.QUNUM, QUPOS: source.QUPOS }) });
    if (it.knttp) { const kokrs = controllingArea(ctx, bukrs), cc = it.kostl ? costCentre(ctx, bukrs, it.kostl, ctx.date) : null; db.insert('EBKN', { ...key, ZEBKN: 1, ERDAT: ctx.date, ERNAM: ctx.user, MENGE: it.menge, SAKTO: it.knttp === 'A' ? assetAccount(ctx, bukrs, it) : costAccount(ctx, bukrs, it, it.matkl), KOSTL: it.kostl, KOKRS: kokrs, PRCTR: cc?.PRCTR, AUFNR: it.aufnr, ANLN1: it.anln1, ANLN2: it.anln1 ? it.anln2 || '0000' : '', ...purpose(ctx, it) }); }
    if (!total) requisitionRelease(ctx, key);
  });
  if (total) requisitionTotal(ctx, banfn); return { banfn };
}

// ---------- Release strategy ----------
// ATCOD in AUSP: how the two values of a characteristic limit an interval.
const INTERVAL = { 1: (x, a) => x === a, 2: (x, a, b) => x >= a && x < b, 3: (x, a, b) => x >= a && x <= b, 4: (x, a, b) => x > a && x < b, 5: (x, a, b) => x > a && x <= b, 6: (x, a) => x < a, 7: (x, a) => x <= a, 8: (x, a) => x > a, 9: (x, a) => x >= a };
// Finds the strategy by classification: every characteristic of the class must fit the order (CEKKO). Several values of one characteristic are alternatives.
// frgot 2 orders and other purchasing documents (CEKKO), 1 requisitions (CEBAN).
export function findStrategy(ctx, cekko, frgot = '2') {
  const { db } = ctx, chars = new Map();
  const fits = a => {
    if (!chars.has(a.ATINN)) chars.set(a.ATINN, db.one('CABN', { ATINN: a.ATINN }) || {}); const c = chars.get(a.ATINN), x = cekko[c.ATFEL]; if (c.ATTAB !== (frgot === '1' ? 'CEBAN' : 'CEKKO') || x === undefined) return false;
    return ['CURR', 'NUM'].includes(c.ATFOR) ? !!INTERVAL[a.ATCOD]?.(x, r2(a.ATFLV), r2(a.ATFLB)) : [x].flat().includes(a.ATWRT);
  };
  for (const g of db.select('T16FG', { FRGOT: frgot }, { order: 'FRGGR' })) for (const s of db.select('T16FS', { FRGGR: g.FRGGR }, { order: 'FRGSX' })) {
    const objek = s.FRGGR + s.FRGSX, k = db.one('KSSK', { OBJEK: objek, KLART: '032', LKENZ: '' }); if (!k || db.one('KLAH', { CLINT: k.CLINT })?.CLASS !== g.FRGKL) continue;
    const by = new Map(); for (const a of db.select('AUSP', { OBJEK: objek, KLART: '032', LKENZ: '' })) by.set(a.ATINN, (by.get(a.ATINN) || false) || fits(a));
    if (by.size && [...by.values()].every(Boolean)) return s;
  }
  return null;
}
export const codesOf = s => [1, 2, 3, 4, 5, 6, 7, 8].map(i => s['FRGC' + i]);
// T16FK says which release indicator belongs to the codes that have released so far.
function indicator(ctx, s, frgzu) {
  const has = i => frgzu[i] === 'X', r = ctx.db.select('T16FK', { FRGGR: s.FRGGR, FRGSX: s.FRGSX }).find(x => codesOf(s).every((_, i) => (x['FRGA' + (i + 1)] === 'X') === has(i)));
  const frgke = r ? r.FRGKX : codesOf(s).every((c, i) => !c || has(i)) ? 'R' : 'B', t = ctx.db.one('T16FB', { FRGKE: frgke }); return { FRGKE: frgke, FRGRL: (t ? t.KZFRE : frgke === 'R') ? '' : 'X' };
}
// The codes that may release now: not yet done, and all codes that T16FV asks for first are there.
export const openCodes = (db, s, frgzu = '') => { const zu = frgzu.padEnd(8), l = codesOf(s); return l.filter((c, i) => { if (!c || zu[i] === 'X') return false; const v = db.one('T16FV', { FRGGR: s.FRGGR, FRGSX: s.FRGSX, FRGCO: c }); return !l.some((o, k) => o && k !== i && v?.['FRGA' + (k + 1)] === '+' && zu[k] !== 'X'); }); };
// Each code that may release now is an event. The workflow makes a work item of it.
function announce(ctx, objtype, key, s, frgzu, before) { const was = before === undefined ? [] : openCodes(ctx.db, s, before); for (const code of openCodes(ctx.db, s, frgzu)) if (!was.includes(code)) ctx.raise(objtype, key, 'RELEASESTEPCREATED', { code, frggr: s.FRGGR, frgsx: s.FRGSX }); }
// Requisitions are released item by item, or as a whole when the document type says so (T161-GSFRG). The indicator is explained in T161S: FRBST, an order may follow.
const cebanOf = (b, value) => ({ GSWRT: value, BSART: b.BSART, WERKS: b.WERKS, MATKL: b.MATKL, KNTTP: b.KNTTP, ESTKZ: b.ESTKZ, EKGRP: b.EKGRP }), worth = b => r2(b.MENGE * b.PREIS / (b.PEINH || 1));
function startRelease(ctx, key, s) { const frgkz = indicator(ctx, s, '').FRGKE, set = { FRGGR: s.FRGGR, FRGST: s.FRGSX, FRGZU: '', FRGKZ: frgkz, FRGRL: ctx.db.one('T161S', { FRGKZ: frgkz })?.FRBST ? '' : 'X', BANPR: '03' }; ctx.db.update('EBAN', key, set); }
function requisitionRelease(ctx, key) {
  const { db } = ctx; if (!db.count('T16FG', { FRGOT: '1' })) return; const b = db.one('EBAN', key), s = findStrategy(ctx, cebanOf(b, worth(b)), '1'); if (!s) return;
  startRelease(ctx, key, s); announce(ctx, 'BUS2009', key.BANFN + key.BNFPO, s, '');
}
function requisitionTotal(ctx, banfn) { const l = ctx.db.select('EBAN', { BANFN: banfn, LOEKZ: '' }, { order: 'BNFPO' }), s = l.length && findStrategy(ctx, cebanOf(l[0], r2(sum(l, worth))), '1'); if (!s) return; for (const b of l) startRelease(ctx, { BANFN: banfn, BNFPO: b.BNFPO }, s); announce(ctx, 'BUS2105', banfn, s, ''); }
// ME54N { banfn, bnfpo, frgco, reject, text }. A requisition that is released as a whole takes all its items. reject: refused, the requester has to change or delete it.
function ME54N(ctx, p) {
  const { db } = ctx, key = { BANFN: p.banfn, BNFPO: pad(p.bnfpo || 10, 5) }, b = db.one('EBAN', key); if (!b || b.LOEKZ) ctx.error('06', '275', `Purchase requisition ${p.banfn}, item ${p.bnfpo || 10}, does not exist`);
  const s = b.FRGST && db.one('T16FS', { FRGGR: b.FRGGR, FRGSX: b.FRGST }); if (!s) ctx.error('ME', '493', `Purchase requisition ${p.banfn} not subject to a release strategy`);
  const whole = !!db.one('T161', { BSTYP: 'B', BSART: b.BSART })?.GSFRG, items = whole ? db.select('EBAN', { BANFN: p.banfn, LOEKZ: '' }, { order: 'BNFPO' }) : [b], object = whole ? ['BUS2105', p.banfn] : ['BUS2009', p.banfn + key.BNFPO], set = (x, v) => ctx.updateLogged('BANF', p.banfn, 'EBAN', { BANFN: p.banfn, BNFPO: x.BNFPO }, v);
  if (b.BANPR === '08') ctx.error('ME', '102', 'Release prerequisite not fulfilled'); const zu = nextRelease(ctx, s, b.FRGZU, p.frgco);
  if (p.reject) { const f = indicator(ctx, s, '').FRGKE; for (const x of items) set(x, { FRGZU: '', FRGKZ: f, FRGRL: 'X', BANPR: '08' }); ctx.raise(...object, 'REJECTED', { code: p.frgco, text: p.text }); return { banfn: p.banfn, released: false, refused: true }; }
  const frgkz = indicator(ctx, s, zu).FRGKE, free = !!db.one('T161S', { FRGKZ: frgkz })?.FRBST; for (const x of items) set(x, { FRGZU: zu.join('').trimEnd(), FRGKZ: frgkz, FRGRL: free ? '' : 'X', BANPR: free ? '05' : '03', ...(free && { FRGDT: ctx.date }) });
  ctx.raise(...object, 'RELEASED', { code: p.frgco, free }); if (!free) announce(ctx, ...object, s, zu.join(''), b.FRGZU); return { banfn: p.banfn, released: free };
}
// ME52N { banfn, items: [{ bnfpo, menge?, preis?, loekz? }] }: changes a requisition. The release starts again when the strategy is another one, the value is higher or the item had been refused.
function ME52N(ctx, p) {
  const { db } = ctx; let whole = false, refused = false, b0; for (const it of p.items || []) {
    const key = { BANFN: p.banfn, BNFPO: pad(it.bnfpo || 10, 5) }, b = db.one('EBAN', key); if (!b) ctx.error('06', '275', `Purchase requisition ${p.banfn}, item ${it.bnfpo}, does not exist`); b0 ??= b; refused ||= b.BANPR === '08'; whole ||= !!db.one('T161', { BSTYP: 'B', BSART: b.BSART })?.GSFRG;
    ctx.updateLogged('BANF', p.banfn, 'EBAN', key, { ...(it.menge !== undefined && { MENGE: it.menge }), ...(it.preis !== undefined && { PREIS: it.preis }), ...(it.loekz !== undefined && { LOEKZ: flag(it.loekz) }) }); if (whole) continue; if (it.loekz) { if (b.FRGST) ctx.raise('BUS2009', p.banfn + key.BNFPO, 'SIGNIFICANTLYCHANGED'); continue; }
    const now = db.one('EBAN', key), s = findStrategy(ctx, cebanOf(now, worth(now)), '1'); if ((s?.FRGSX ?? '') === b.FRGST && worth(now) <= worth(b) && b.BANPR !== '08') continue; if (b.FRGST) ctx.raise('BUS2009', p.banfn + key.BNFPO, 'SIGNIFICANTLYCHANGED');
    if (s) { ctx.updateLogged('BANF', p.banfn, 'EBAN', key, { FRGGR: s.FRGGR, FRGST: s.FRGSX, FRGZU: '' }); startRelease(ctx, key, s); announce(ctx, 'BUS2009', p.banfn + key.BNFPO, s, ''); } else ctx.updateLogged('BANF', p.banfn, 'EBAN', key, { FRGGR: '', FRGST: '', FRGZU: '', FRGKZ: '', FRGRL: '', BANPR: '02' });
  }
  if (whole) { ctx.raise('BUS2105', p.banfn, 'SIGNIFICANTLYCHANGED'); requisitionTotal(ctx, p.banfn); } return { banfn: p.banfn };
}
// Processing state EKKO-PROCSTAT: 02 active (no release needed), 03 in release, 05 release completed, 08 refused.
const initialRelease = (ctx, s) => s ? { FRGGR: s.FRGGR, FRGSX: s.FRGSX, FRGZU: '', ...indicator(ctx, s, ''), PROCSTAT: '03' } : { FRGGR: '', FRGSX: '', FRGZU: '', FRGKE: '', FRGRL: '', PROCSTAT: '02' };
function cekko(ko, items) {
  const live = items.filter(i => !i.LOEKZ), one = f => { const s = new Set(live.map(i => i[f] ?? '')); return s.size === 1 ? [...s][0] : ''; };
  return { GNETW: r2(Math.max(sum(live, i => i.NETWR), ko.KTWRT || 0) * (ko.WKURS || 1)), BUKRS: ko.BUKRS, BSTYP: ko.BSTYP, BSART: ko.BSART, EKORG: ko.EKORG, EKGRP: ko.EKGRP, LIFNR: ko.LIFNR, WAERS: ko.WAERS, WERKS: one('WERKS'), MATKL: one('MATKL'), KNTTP: one('KNTTP'), PSTYP: one('PSTYP') };
}

// ---------- Messages to the vendor ----------
// The printed order: waits (VSTAT 0) until the order is released, then counts as sent.
function message(ctx, ko, change = false) {
  const { db } = ctx, w = { KAPPL: 'EF', OBJKY: ko.EBELN, KSCHL: 'NEU' }, sent = !ko.FRGRL, done = sent ? { VSTAT: '1', DATVR: ctx.date, UHRVR: ctx.time } : { VSTAT: '0' };
  if (db.one('NAST', { ...w, VSTAT: '0' })) { if (sent) db.update('NAST', { ...w, VSTAT: '0' }, done); return; }
  if (!change && db.one('NAST', w)) return;
  let t = Number(ctx.time); while (db.one('NAST', { ...w, ERDAT: ctx.date, ERUHR: pad(t, 6) })) t += t % 100 === 59 ? 41 : 1;
  db.insert('NAST', { ...w, SPRAS: ko.SPRAS, PARNR: ko.LIFNR, PARVW: 'LF', ERDAT: ctx.date, ERUHR: pad(t, 6), NACHA: '1', ANZAL: 1, VSZTP: '4', USNAM: ctx.user, AENDE: change ? 'X' : '', LDEST: 'LP01', DIMME: 'X', NAUTO: 'X', OBJTYPE: 'BUS2012', ...done });
}

// ---------- Purchase order ----------
// Price condition of an item. PB00 comes from the info record, PBXX is typed in.
function condition(ctx, ko, po, info) {
  const kschl = info ? 'PB00' : 'PBXX', st = ctx.db.select('T683S', { KVEWE: 'A', KAPPL: 'M', KALSM: ko.KALSM }).find(s => s.KSCHL === kschl), q = r2(priceQty(po, po.MENGE));
  ctx.db.insert('KONV', { KNUMV: ko.KNUMV, KPOSN: pad(po.EBELP, 6), STUNR: st?.STUNR || 1, ZAEHK: st?.ZAEHK || (info ? 1 : 2), KAPPL: 'M', KSCHL: kschl, KDATU: ko.BEDAT, KRECH: 'C', KAWRT: q, KBETR: po.NETPR, WAERS: ko.WAERS, KKURS: 1, KPEIN: po.PEINH, KMEIN: po.BPRME, KUMZA: po.BPUMN || 1, KUMNE: po.BPUMZ || 1, KNTYP: 'H', KHERK: info ? 'A' : 'C', KNUMH: info?.knumh, KOPOS: info?.knumh ? 1 : 0, KWERT: po.NETWR, KOAID: 'B', KMXWR: '', KAWRT_K: q, KWERT_K: po.NETWR });
}
/* Freight, insurance, customs and other additions to the price: from the info record (KONP behind the price) or typed in as costs: [{ kschl, kbetr, waers, kpein, lifnr }].
   The pricing procedure says what a percentage refers to: the value of step STUNB, or the sum of the steps STUNB to STUN2. Step 20 is the net value. Statistical steps (KSTAT) are only shown. Percentages are kept times ten, as SAP does. KVSL2 is the account key of the accrual. */
function supplements(ctx, ko, po, info, typed) {
  const { db } = ctx, list = typed || (info?.knumh ? db.select('KONP', { KNUMH: info.knumh, KOPOS: { op: '>', v: 1 }, LOEVM_KO: '' }).map(k => ({ kschl: k.KSCHL, kbetr: k.KBETR, waers: k.KONWA, kpein: k.KPEIN, lifnr: k.LIFNR, knumh: k.KNUMH, kopos: k.KOPOS })) : []), rows = []; if (!list.length) return rows;
  if (ko.ZBD1P) list.push({ kschl: 'SKTO', kbetr: -10 * ko.ZBD1P }); if (list.some(x => x.kschl === 'JCDB')) list.push({ kschl: 'GRWR', kbetr: 1000 }); // cash discount and the value for the customs statistics
  const byStep = new Map([[20, po.NETWR]]), t001 = local(ctx, ko.BUKRS);
  for (const s of db.select('T683S', { KVEWE: 'A', KAPPL: 'M', KALSM: ko.KALSM }, { order: 'STUNR, ZAEHK' })) for (const c of list.filter(c => c.kschl === s.KSCHL)) {
    const t = db.one('T685A', { KAPPL: 'M', KSCHL: s.KSCHL }) || {}, pct = t.KRECH === 'A', base = r2(sum([...byStep].filter(([n]) => n >= Number(s.STUNB) && n <= (Number(s.STUN2) || Number(s.STUNB))), x => x[1])), waers = pct ? '' : c.waers || t001.WAERS, rate = pct || waers === ko.WAERS ? 1 : r5(rateOn(ctx, waers, t001.WAERS, ko.BEDAT) / (ko.WKURS || 1));
    const v = r2(pct ? base * c.kbetr / 1000 : t.KRECH === 'C' ? po.MENGE * c.kbetr / (c.kpein || 1) * rate : c.kbetr * rate); if (!s.KSTAT) byStep.set(Number(s.STUNR), r2((byStep.get(Number(s.STUNR)) || 0) + v));
    rows.push({ KNUMV: ko.KNUMV, KPOSN: pad(po.EBELP, 6), STUNR: s.STUNR, ZAEHK: s.ZAEHK, KAPPL: 'M', KSCHL: s.KSCHL, KDATU: ko.BEDAT, KRECH: t.KRECH, KAWRT: pct ? base : t.KRECH === 'C' ? r2(po.MENGE) : 0, KBETR: c.kbetr, WAERS: waers, KKURS: rate, KPEIN: t.KRECH === 'C' ? c.kpein || 1 : 0, KMEIN: t.KRECH === 'C' ? po.MEINS : '', KNTYP: t.KNTYP, KSTAT: s.KSTAT, KHERK: c.knumh ? 'A' : 'C', KNUMH: c.knumh, KOPOS: c.kopos || 0, KVSL2: s.KVSL2, LIFNR: c.lifnr, KWERT: v, KOAID: t.KOAID, KWERT_K: v });
  }
  return rows;
}
const r5 = x => Math.round(x * 1e5) / 1e5, costs = rows => r2(sum(rows.filter(r => !r.KSTAT), r => r.KWERT));
const OBJECT = { F: 'BUS2012', K: 'BUS2014', L: 'BUS2013' }; // business object of a purchasing document
const ME21N = (ctx, p) => createDocument(ctx, p);
// Creates a purchasing document: F order, K contract, L scheduling agreement, A request for quotation. The other kinds only differ in what they leave out.
export function createDocument(ctx, p, bstyp = 'F') {
  const { db } = ctx, bsart = p.bsart || { F: 'NB', K: 'MK', L: 'LP', A: 'AN' }[bstyp], bedat = p.bedat || ctx.date; if (!p.items?.length) ctx.error('06', '010', 'Document contains no items');
  // An item may come from a requisition; what is not given is taken from there.
  const items = p.items.map(it => {
    if (!it.banfn) return it; const b = db.one('EBAN', { BANFN: it.banfn, BNFPO: pad(it.bnfpo || 10, 5) }); if (!b || b.LOEKZ) ctx.error('06', '275', `Purchase requisition ${it.banfn}, item ${it.bnfpo}, does not exist`);
    if (b.FRGRL) ctx.error('06', '055', `Purchase requisition ${it.banfn}, item ${it.bnfpo || 10}, not released for ordering`); const k = b.KNTTP ? db.one('EBKN', { BANFN: b.BANFN, BNFPO: b.BNFPO }) : null;
    const from = { matnr: b.MATNR, txz01: b.TXZ01, matkl: b.MATKL, menge: r3(b.MENGE - b.BSMNG), meins: b.MEINS, werks: b.WERKS, lgort: b.LGORT, eindt: b.LFDAT, pstyp: b.PSTYP, knttp: b.KNTTP, kostl: k?.KOSTL, hkont: k?.SAKTO, afnam: b.AFNAM, ...(b.BEDNR && { bednr: b.BEDNR }), ...(k?.AUFNR && { aufnr: k.AUFNR }), ...(k?.ANLN1 && { anln1: k.ANLN1, anln2: k.ANLN2 }), ...(k?.VBELN && { vbeln: k.VBELN, posnr: k.VBELP }), ...(k?.NPLNR ? { nplnr: k.NPLNR, aufpl: k.AUFPL, aplzl: k.APLZL } : +k?.PS_PSP_PNR && { projk: k.PS_PSP_PNR }), ...(b.KONNR && { konnr: b.KONNR, ktpnr: b.KTPNR }), ...(b.BWTAR && { bwtar: b.BWTAR }) };
    return { ...from, ...Object.fromEntries(Object.entries(it).filter(([, v]) => v !== undefined)), eban: b };
  });
  const bukrs = p.bukrs || db.one('T001K', { BWKEY: items[0].werks })?.BUKRS, t001 = local(ctx, bukrs), ekorg = p.ekorg || db.one('T001W', { WERKS: items[0].werks })?.EKORG;
  const type = db.one('T161', { BSTYP: bstyp, BSART: bsart }); if (!type) ctx.error('ME', '013', `Document type ${bsart} not allowed with doc. category ${bstyp} (Please check input)`);
  // A stock transport order names the plant that sends the goods, not a vendor.
  const sto = !!p.reswk && !p.lifnr; if (bsart === 'UB' && !p.reswk) ctx.error('06', '098', 'Please enter supplying plant'); if (p.reswk && !db.count('T001W', { WERKS: p.reswk })) ctx.error('M7', '892', `Plant ${p.reswk} does not exist`);
  const a = sto ? {} : db.one('LFA1', { LIFNR: p.lifnr }), l = sto ? {} : a && db.one('LFM1', { LIFNR: p.lifnr, EKORG: ekorg }); if (!a) ctx.error('F2', '079', `Vendor ${p.lifnr} does not exist`);
  if (!l) ctx.error('06', '321', `Vendor ${p.lifnr} not yet created by purchasing organization ${ekorg}`); if (a.SPERM || l.SPERM) ctx.error('ME', '022', `Vendor ${p.lifnr} blocked`); if (a.LOEVM || l.LOEVM) ctx.error('F2', '128', `Vendor ${p.lifnr} is marked for deletion`);
  const waers = p.waers || l.WAERS || t001.WAERS, wkurs = p.wkurs || rateOn(ctx, waers, t001.WAERS, bedat), zterm = p.zterm ?? l.ZTERM ?? '', t = zterm && db.select('T052', { ZTERM: zterm }, { order: 'ZTAGG', limit: 1 })[0]; if (zterm && !t) ctx.error('F5', '502', 'Payment terms are missing');
  const ebeln = ctx.number('EINKBELEG', type.NUMKI), step = type.PINCR && Number(type.PINCR) || 10, plan = bsart === 'FO' || bstyp === 'K' || bstyp === 'L';
  const ko = { EBELN: ebeln, BUKRS: bukrs, BSTYP: bstyp, BSART: bsart, BSAKZ: type.BSAKZ, STATU: bstyp === 'F' ? '9' : '', AEDAT: ctx.date, ERNAM: ctx.user, PINCR: step, LPONR: items.length * step, LIFNR: p.lifnr, SPRAS: a.SPRAS || 'E', ZTERM: zterm, ZBD1T: Number(t?.ZTAG1 || 0), ZBD1P: t?.ZPRZ1 || 0, ZBD2T: Number(t?.ZTAG2 || 0), ZBD2P: t?.ZPRZ2 || 0, ZBD3T: Number(t?.ZTAG3 || 0),
    EKORG: ekorg, EKGRP: p.ekgrp || l.EKGRP, WAERS: waers, WKURS: wkurs, KUFIX: p.wkurs && waers !== t001.WAERS ? 'X' : '', BEDAT: bedat, KDATB: plan ? p.kdatb || bedat : '', KDATE: plan ? p.kdate || addDays(`${Number(fiscal(bedat).gjahr) + 1}0401`, -1) : '', VERKF: l.VERKF, TELF1: l.TELF1, INCO1: l.INCO1, INCO2: l.INCO2, KNUMV: next(ctx, 'KONV', 'KONV', 'KNUMV'), KALSM: 'RM0000', STAFO: type.STAFO, UPINC: type.UPINC || 1, LANDS: t001.LAND1, ...(bstyp === 'F' && !sto && references(ctx, ebeln, bedat)), ...(p.ihrez && { IHREZ: p.ihrez }), ...(p.unsez && { UNSEZ: p.unsez }), RESWK: p.reswk, KTWRT: p.ktwrt || 0, SUBMI: p.submi, ANGDT: p.angdt };
  const rows = items.map((it, i) => orderItem(ctx, ko, l, it, pad((i + 1) * step, 5))), s = bstyp === 'A' ? null : findStrategy(ctx, cekko(ko, rows)); Object.assign(ko, initialRelease(ctx, s));
  const agreed = [...new Set(rows.map(r => r.KONNR || ''))]; if (agreed.length === 1) ko.KONNR = agreed[0];
  db.insert('EKKO', ko); if (!sto) message(ctx, ko);
  ctx.changeDoc('EINKBELEG', ebeln, [{ tab: 'EKKO', key: db.mandt + ebeln, field: 'KEY', ind: 'I' }, ...rows.map(r => ({ tab: 'EKPO', key: db.mandt + ebeln + r.EBELP, field: 'KEY', ind: 'I' }))]);
  if (s && ko.FRGRL) announce(ctx, OBJECT[bstyp], ebeln, s, ''); return { ebeln, frgke: ko.FRGKE, frgsx: ko.FRGSX };
}
function orderItem(ctx, ko, lfm1, it, ebelp) {
  const from = it.konnr ? contract(ctx, ko, it) : null; if (from) it = { ...from.terms, ...Object.fromEntries(Object.entries(it).filter(([, v]) => v !== undefined)) };
  if (it.vbeln && !it.knttp) it = { ...it, knttp: 'M' }; const { db } = ctx, pstyp = category(it.pstyp || (ko.RESWK && !ko.LIFNR ? 'U' : '')), werks = it.werks, bk = db.one('T001K', { BWKEY: werks }); if (!bk) ctx.error('M7', '892', `Plant ${werks} does not exist`); if (bk.BUKRS !== ko.BUKRS) ctx.error('M7', '849', `Plant ${werks} does not belong to company code ${ko.BUKRS}`);
  const m = it.matnr ? material(ctx, it.matnr, werks) : null, mc = m && db.select('MARC', { MATNR: it.matnr, WERKS: werks }, { fields: ['LVORM', 'LGFSB', 'WEBAZ', 'PLIFZ', 'INSMK', 'SSQSS', 'STEUC', 'USEQU', 'BWTTY', 'PRCTR'] })[0], t163 = db.one('T163', { PSTYP: pstyp }); if (!t163) ctx.error('ME', '719', `Item category ${it.pstyp} does not exist (Please correct)`);
  if (!m && !it.txz01) ctx.error('ME', '673', 'Please enter either material or short text'); if (m?.LVORM || mc?.LVORM) ctx.error('V1', '406', `Material ${it.matnr} is marked for deletion`);
  if (!it.knttp && (!m || pstyp === '1' || pstyp === '9')) ctx.error('06', '406', 'Enter account assignment category');
  const kind = ko.BSTYP, agreement = kind === 'K' || kind === 'L', moved = pstyp === '7';
  const service = pstyp === '9', limit = pstyp === '1', menge = r3(it.menge ?? (service || limit ? 1 : 0)); if (!(menge > 0)) ctx.error('M7', '040', 'Enter a quantity');
  const info = m && !service && !limit && !moved && kind !== 'A' ? infoRecord(ctx, { lifnr: ko.LIFNR, matnr: it.matnr, ekorg: ko.EKORG, werks, esokz: { 2: '2', 3: '3' }[pstyp] || '0', date: ko.BEDAT }) : null, e = info?.e;
  // Units: the order unit from the item, the info record or the material. UMREZ/UMREN turn it into the base unit.
  const meins = it.meins || info?.a.MEINS || m?.BSTME || m?.MEINS || (service || limit ? 'LE' : 'ST'); let umrez = 1, umren = 1;
  if (m && meins !== m.MEINS) { const c = info?.a.MEINS === meins ? info.a : db.one('MARM', { MATNR: it.matnr, MEINH: meins }); if (!c) ctx.error('SE', '553', `No conversion from ${meins} ${m.MEINS} possible`); umrez = c.UMREZ || 1; umren = c.UMREN || 1; }
  // Price unit: bought by the piece and paid by the kilo. BPUMZ/BPUMN turns the order unit into the price unit.
  let bprme = it.bprme || (it.netpr === undefined && info?.netpr && e.BPRME) || meins, bpumz = 1, bpumn = 1;
  if (bprme !== meins) {
    if (it.bpumz) [bpumz, bpumn] = [it.bpumz, it.bpumn || 1]; else if (info?.e.BPRME === bprme && info.a.MEINS === meins) [bpumz, bpumn] = [e.BPUMZ || 1, e.BPUMN || 1];
    else { const u = bprme === m?.MEINS ? { UMREZ: 1, UMREN: 1 } : db.one('MARM', { MATNR: it.matnr, MEINH: bprme }); if (!u) ctx.error('SE', '553', `No conversion from ${meins} ${bprme} possible`); [bpumz, bpumn] = shorten(umrez * u.UMREN, umren * u.UMREZ); }
  }
  let own = null; if (it.netpr === undefined && info?.netpr && !(pstyp === '2')) own = info.waers && info.waers !== ko.WAERS ? { ...info, netpr: r2(info.netpr * rateOn(ctx, info.waers, local(ctx, ko.BUKRS).WAERS, ko.BEDAT) / ko.WKURS) } : info;
  const netpr = pstyp === '2' || moved || (kind === 'A' && it.netpr === undefined) ? 0 : it.netpr ?? own?.netpr ?? it.limit, peinh = it.netpr === undefined ? own?.peinh || 1 : it.peinh || 1; if (netpr === undefined || (pstyp !== '2' && !moved && kind !== 'A' && !(netpr > 0) && it.repos !== false)) ctx.error('06', '215', 'Please enter net price');
  const or = (v, d) => v === undefined ? d : flag(v), k = it.knttp ? db.one('T163K', { KNTTP: it.knttp }) : null; if (it.knttp && !k) ctx.error('V1', '129', `Account assignment category ${it.knttp} has not been defined`);
  const po = { EBELN: ko.EBELN, EBELP: ebelp, ...special(ctx, it, pstyp), AEDAT: ctx.date, TXZ01: it.txz01 || m.text, MATNR: it.matnr, EMATN: it.matnr, BUKRS: ko.BUKRS, WERKS: werks, LGORT: it.lgort || (m && !it.knttp ? mc?.LGFSB : ''), MATKL: it.matkl || m?.MATKL, INFNR: info?.a.INFNR, IDNLF: info?.a.IDNLF, MENGE: kind === 'K' ? 0 : kind === 'L' ? r3(sum(it.schedule || [], x => x.menge)) : menge, KTMNG: agreement ? menge : 0, MEINS: meins, BPRME: bprme, BPUMZ: bpumz, BPUMN: bpumn, UMREZ: umrez, UMREN: umren, NETPR: netpr, PEINH: peinh, MWSKZ: it.mwskz ?? (e?.MWSKZ || ''),
    WEBAZ: mc?.WEBAZ || 0, SPINF: m && !it.knttp && !moved && kind === 'F' ? 'B' : '', PRSDR: 'X', SCHPR: '', UEBTO: it.uebto ?? e?.UEBTO ?? 0, UEBTK: e?.UEBTK || '', UNTTO: it.untto ?? e?.UNTTO ?? 0, PSTYP: pstyp, KNTTP: it.knttp, KZVBR: k?.KZVBR || '', WEPOS: or(it.wepos, limit ? '' : 'X'), WEUNB: limit ? '' : t163.WEUNB || k?.WEUNB || '', REPOS: or(it.repos, pstyp === '2' || moved ? '' : 'X'), WEBRE: or(it.webre, flag(e ? e.WEBRE : lfm1.WEBRE)), RETPO: flag(it.retpo), INSMK: it.insmk ?? (m && !it.knttp ? mc.INSMK : ''), SSQSS: m && !it.knttp ? mc.SSQSS : '', KONNR: it.konnr, KTPNR: it.konnr ? pad(it.ktpnr || 10, 5) : '', BSTAE: it.bstae ?? (kind === 'F' && !moved ? e?.BSTAE || lfm1.BSTAE : ''), KZABS: kind === 'F' && !moved ? e?.KZABS || lfm1.KZABS : '', ANFNR: it.anfnr, ANFPS: it.anfnr ? pad(it.anfps || 10, 5) : '', ETFZ1: it.etfz1 || 0, ETFZ2: it.etfz2 || 0, BEDNR: it.bednr,
    LMEIN: m?.MEINS || meins, PLIFZ: e?.APLFZ || mc?.PLIFZ || 0, BSTYP: kind, BANFN: it.banfn, BNFPO: it.banfn ? pad(it.bnfpo || 10, 5) : '', MTART: m?.MTART, NTGEW: m?.NTGEW || 0, BRGEW: m?.BRGEW || 0, GEWEI: m?.GEWEI, PRDAT: ko.BEDAT, INCO1: ko.INCO1, INCO2: ko.INCO2, AFNAM: it.afnam, BONUS: '', J_1BNBM: it.hsn || mc?.STEUC || '', KO_PRCTR: mc?.PRCTR, EAN11: m?.EAN11, VOLUM: m?.VOLUM || 0, VOLEH: m?.VOLEH, MFRPN: m?.MFRPN, MFRNR: m?.MFRNR, MAHN1: info?.a.MAHN1 || 0, MAHN2: info?.a.MAHN2 || 0, MAHN3: info?.a.MAHN3 || 0, ...(mc?.BWTTY && !it.knttp && { BWTTY: mc.BWTTY, BWTAR: it.bwtar }) };
  if (po.BWTTY && it.bwtar && !db.count('MBEW', { MATNR: po.MATNR, BWKEY: werks, BWTAR: it.bwtar })) ctx.error('ME', '127', `Valuation data for material ${po.MATNR}, valuation type ${it.bwtar}, not maintained`);
  const quota = mc?.USEQU && !it.knttp && !moved && (kind === 'F' || kind === 'L') ? quotaOf(ctx, po.MATNR, werks, it.eindt || ko.BEDAT)?.items.find(i => i.LIFNR === ko.LIFNR) : null; if (quota) allocate(ctx, quota, r3(po.MENGE * umrez / umren));
  if (po.WEBRE && !po.WEPOS) po.WEBRE = '';
  po.NETWR = po.BRTWR = po.EFFWR = orderValue(po, menge); const extra = agreement || kind === 'A' || moved ? [] : supplements(ctx, ko, po, info, it.costs); if (extra.length) po.EFFWR = r2(po.NETWR + costs(extra)); if (kind === 'K') po.ZWERT = po.NETWR;
  if (service || limit) po.PACKNO = servicePackage(ctx, { ebeln: ko.EBELN, ebelp, waers: ko.WAERS, value: po.NETWR, menge, price: netpr, meins, text: po.TXZ01, matkl: po.MATKL, limit: it.limit, wkurs: ko.WKURS }).packno;
  db.insert('EKPO', po);
  const eindt = it.eindt || addDays(ko.BEDAT, po.PLIFZ || 7), key = { EBELN: ko.EBELN, EBELP: ebelp };
  if (kind !== 'K' && !(kind === 'L' && !it.schedule)) (it.schedule || [{ eindt, menge }]).forEach((x, i) => db.insert('EKET', { ...key, ETENR: i + 1, EINDT: x.eindt, SLFDT: x.eindt, LPEIN: '1', MENGE: x.menge, ESTKZ: it.eban?.ESTKZ || '', BANFN: po.BANFN, BNFPO: po.BNFPO, BEDAT: ko.BEDAT, ...(quota && { QUNUM: quota.QUNUM, QUPOS: quota.QUPOS }), RSNUM: pstyp === '3' && it.components?.length ? requirements(ctx, po, it.components, eindt) : '' }));
  if (it.knttp) {
    const kokrs = controllingArea(ctx, ko.BUKRS), cc = it.kostl ? costCentre(ctx, ko.BUKRS, it.kostl, ko.BEDAT) : null; if (it.knttp === 'K' && !cc) ctx.error('ME', '083', 'Enter Cost Center'); if (it.knttp === 'F' && !db.count('AUFK', { AUFNR: it.aufnr || '' })) ctx.error('KO', '104', `Order ${it.aufnr || ''} does not exist`);
    db.insert('EKKN', { ...key, ZEKKN: 1, AEDAT: ctx.date, MENGE: menge, NETWR: po.NETWR, ABLAD: keen(ctx, 'ablad', 0.3, ko.EBELN) ? luck(ctx, 'ablad/to/' + ko.EBELN).pick(['Gate 1', 'Gate 2', 'Tool room', 'Main stores', 'Office block', 'Maintenance shed']) : '', SAKTO: it.knttp === 'A' ? assetAccount(ctx, ko.BUKRS, it) : costAccount(ctx, ko.BUKRS, it, po.MATKL, k.KOMOK || 'VBR'), KOSTL: it.kostl, AUFNR: it.aufnr, ANLN1: it.anln1, ANLN2: it.anln1 ? it.anln2 || '0000' : '', KOKRS: kokrs, PRCTR: cc?.PRCTR, MWSKZ: po.MWSKZ, ...purpose(ctx, it) });
  }
  if (!agreement && !moved && kind !== 'A') condition(ctx, ko, po, own); for (const r of extra) db.insert('KONV', r);
  if (moved) db.insert('EKUB', { MATNR: po.MATNR, RESWK: ko.RESWK, EBELN: ko.EBELN, EBELP: ebelp });
  if (from) db.insert('EKAB', { KONNR: po.KONNR, KTPNR: po.KTPNR, ...key, BEDAT: ko.BEDAT, MENGE: menge, MEINS: meins, NETWR: po.NETWR, WAERS: ko.WAERS, WKURS: ko.WKURS, BUKRS: ko.BUKRS, WERKS: werks, EKORG: ko.EKORG, AEDAT: ctx.date, BSTYP: 'F' });
  if (e && po.SPINF) db.update('EINE', { INFNR: e.INFNR, EKORG: e.EKORG, ESOKZ: e.ESOKZ, WERKS: e.WERKS }, { EBELN: ko.EBELN, EBELP: ebelp, DATLB: ko.BEDAT });
  if (it.eban) { const b = db.one('EBAN', { BANFN: it.eban.BANFN, BNFPO: it.eban.BNFPO }), n = r3(b.BSMNG + menge); allocate(ctx, b, r3(waiting({ ...b, BSMNG: n }) - waiting(b))); db.update('EBAN', { BANFN: b.BANFN, BNFPO: b.BNFPO }, { BSMNG: n, STATU: 'B', EBELN: ko.EBELN, EBELP: ebelp, BEDAT: ko.BEDAT, EBAKZ: n >= b.MENGE ? 'X' : '' }); }
  return po;
}
// A pair of conversion factors in its smallest form, as SAP keeps it (at most 5 digits each).
function shorten(a, b) { let x = a, y = b; while (y) [x, y] = [y, x % y]; return [a / x, b / x]; }
// The contract an order item refers to. Price and units come from there. Past its end or above its target quantity SAP only warns.
function contract(ctx, ko, it) {
  const { db } = ctx, key = { EBELN: it.konnr, EBELP: pad(it.ktpnr || 10, 5) }, h = db.one('EKKO', { EBELN: it.konnr }), k = h && db.one('EKPO', key); if (!k || h.BSTYP !== 'K') ctx.error('06', '044', `Contract ${it.konnr} and item ${it.ktpnr || 10} do not exist`);
  if (h.FRGRL) ctx.error('ME', '390', `Purchasing document ${it.konnr} not yet released`); if (k.LOEKZ) ctx.error('ME', '620', `Contract item ${it.konnr} ${key.EBELP} has been deleted (release order not possible)`); if (h.LIFNR !== ko.LIFNR) ctx.error('06', '047', `Contract vendor ${h.LIFNR} differs from vendor ${ko.LIFNR}`);
  if (ko.BEDAT < h.KDATB || ko.BEDAT > h.KDATE) warning(ctx, 'ME', '876', `The contract is valid from ${h.KDATB} until ${h.KDATE}`);
  const more = r3(sum(db.select('EKAB', { KONNR: k.EBELN, KTPNR: k.EBELP, LOEKZ: '' }), r => r.MENGE) + (it.menge || 0) - k.KTMNG); if (k.KTMNG && more > 0) warning(ctx, '06', '078', `Target quantity exceeded by ${more} ${k.MEINS}`);
  return { terms: { matnr: k.MATNR, txz01: k.TXZ01, matkl: k.MATKL, meins: k.MEINS, netpr: k.NETPR, peinh: k.PEINH, bprme: k.BPRME, bpumz: k.BPUMZ, bpumn: k.BPUMN, mwskz: k.MWSKZ } };
}
// Components that a subcontractor needs for an item: { matnr, menge = total for the item in base units }. Each is a dependent requirement in RESB. Returns the number of the reservation.
function requirements(ctx, po, parts, eindt) {
  const rsnum = next(ctx, 'RESB', 'RESB', 'RSNUM');
  parts.forEach((k, i) => {
    const m = material(ctx, k.matnr, po.WERKS); if (!(k.menge > 0)) ctx.error('M7', '040', 'Enter a quantity');
    ctx.db.insert('RESB', { RSNUM: rsnum, RSPOS: pad(i + 1, 4), BDART: 'BB', XWAOK: 'X', MATNR: k.matnr, WERKS: po.WERKS, LGORT: k.lgort, BDTER: eindt, BDMNG: r3(k.menge), MEINS: m.MEINS, ERFMG: r3(k.menge), ERFME: m.MEINS, UMREZ: 1, UMREN: 1, SHKZG: 'H', BWART: '543', BAUGR: po.MATNR, POSTP: 'L', POSNR: pad((i + 1) * 10, 4), EBELN: po.EBELN, EBELP: po.EBELP, EBELE: '0001', MATKL: m.MATKL });
  });
  return rsnum;
}
// Services are kept in two levels: an outline line that points to the package with the service lines.
// The limit of an item is in ESUH, with the value expected and the value used so far.
function servicePackage(ctx, x) {
  const { db } = ctx, packno = next(ctx, 'SERVICE', 'ESLH', 'PACKNO'), sub = x.limit ? '' : pad(BigInt(packno) + 1n, 10), head = { EBELN: x.ebeln, EBELP: x.ebelp, BSTYP: x.bstyp || 'F', WAERS: x.waers, SUM_NETWR: x.value, WKURS: x.wkurs };
  db.insert('ESLH', { PACKNO: packno, HPACKNO: packno, ...head }); db.insert('ESLL', { PACKNO: packno, INTROW: 1, RANG: 1, PACKAGE: 'X', SUB_PACKNO: sub, WITH_LIM: x.limit ? 'X' : '' });
  if (x.limit) db.insert('ESUH', { PACKNO: packno, SUMLIMIT: x.limit, COMMITMENT: x.value, WAERS: x.waers });
  if (sub) { if (db.one('NRIV', { OBJECT: 'SERVICE', SUBOBJECT: '', NRRANGENR: '01', TOYEAR: '0000' })) ctx.number('SERVICE', '01'); db.insert('ESLH', { PACKNO: sub, HPACKNO: packno, FPACKNO: packno, ...head }); db.insert('ESLL', { PACKNO: sub, INTROW: 2, EXTROW: 10, RANG: 1, KTEXT1: x.text, MENGE: x.menge, MEINS: x.meins, PEINH: 1, BRTWR: x.price, TBTWR: x.price, NETWR: x.value, MATKL: x.matkl, PLN_PACKNO: x.plan?.packno, PLN_INTROW: x.plan ? 2 : 0 }); }
  return { packno, sub };
}

function ME22N(ctx, p) {
  const { db } = ctx, { ko } = purchaseOrder(ctx, p.ebeln, undefined, { released: false }), log = (t, w, s) => ctx.updateLogged('EINKBELEG', ko.EBELN, t, w, s), all = () => db.select('EKPO', { EBELN: ko.EBELN }, { order: 'EBELP' });
  const t = ko.FRGKE ? db.one('T16FB', { FRGKE: ko.FRGKE }) : null; if (t?.KZFAE === '1') ctx.error('06', '683', `Purchasing document has release indicator ${ko.FRGKE} (changes not possible)`);
  const before = cekko(ko, all()).GNETW; let printed = false;
  for (const it of p.items || []) {
    const key = { EBELN: ko.EBELN, EBELP: pad(it.ebelp, 5) }, po = db.one('EKPO', key); if (!po) ctx.error('ME', '706', `Item ${it.ebelp} of purchasing document ${ko.EBELN} does not exist`);
    if (po.LOEKZ && it.loekz === undefined) ctx.error('ME', '713', `Item ${it.ebelp} for purchasing document ${ko.EBELN} has deletion indicator ${po.LOEKZ}`);
    const set = {}; for (const [f, n] of [['elikz', 'ELIKZ'], ['erekz', 'EREKZ']]) if (it[f] !== undefined) set[n] = flag(it[f]);
    const pos = it.menge !== undefined || it.loekz ? position(history(ctx, po.EBELN, po.EBELP)) : null;
    if (it.loekz !== undefined) { if (it.loekz && (pos.q || pos.v)) ctx.error('06', '115', 'Quantity delivered differs from qty. invoiced (Function not possible)'); set.LOEKZ = it.loekz ? 'L' : ''; if (po.KONNR) db.update('EKAB', { KONNR: po.KONNR, KTPNR: po.KTPNR, ...key }, { LOEKZ: set.LOEKZ }); }
    if (it.netpr !== undefined || it.menge !== undefined) {
      if (it.menge !== undefined && !(it.menge > 0)) ctx.error('M7', '040', 'Enter a quantity'); if (it.menge !== undefined && it.menge < Math.abs(pos.grq)) ctx.error('06', '293', `Quantity ${it.menge} less than delivery quantity ${Math.abs(pos.grq)}`);
      const n = { ...po, NETPR: it.netpr ?? po.NETPR, PEINH: it.peinh ?? po.PEINH, MENGE: it.menge ?? po.MENGE }, v = orderValue(n, n.MENGE); Object.assign(set, { NETPR: n.NETPR, PEINH: n.PEINH, MENGE: n.MENGE, NETWR: v, BRTWR: v, EFFWR: v }); printed = true;
      const c = db.select('KONV', { KNUMV: ko.KNUMV, KPOSN: pad(po.EBELP, 6), KNTYP: 'H' })[0]; if (c) db.update('KONV', { KNUMV: c.KNUMV, KPOSN: c.KPOSN, STUNR: c.STUNR, ZAEHK: c.ZAEHK }, { KAWRT: r2(priceQty(n, n.MENGE)), KAWRT_K: r2(priceQty(n, n.MENGE)), KBETR: n.NETPR, KPEIN: n.PEINH, KWERT: v, KWERT_K: v, ...(it.netpr !== undefined && { KMPRS: 'X', KHERK: 'C' }) });
      let add = 0; for (const x of db.select('KONV', { KNUMV: ko.KNUMV, KPOSN: pad(po.EBELP, 6) })) if (x.KNTYP !== 'H') { const f = x.KRECH === 'A' ? v / (po.NETWR || 1) : x.KRECH === 'C' ? n.MENGE / po.MENGE : 1, w = r2(x.KWERT * f); if (!x.KSTAT) add += w; if (f !== 1) db.update('KONV', { KNUMV: x.KNUMV, KPOSN: x.KPOSN, STUNR: x.STUNR, ZAEHK: x.ZAEHK }, { KWERT: w, KWERT_K: w, KAWRT: r2(x.KAWRT * f) }); }
      if (add) set.EFFWR = r2(v + add); if (po.KONNR) db.update('EKAB', { KONNR: po.KONNR, KTPNR: po.KTPNR, ...key }, { MENGE: n.MENGE, NETWR: v, AEDAT: ctx.date });
      if (po.KNTTP) db.update('EKKN', { ...key, ZEKKN: 1 }, { MENGE: n.MENGE, NETWR: v });
      if (n.MENGE !== po.MENGE) for (const b of db.select('RESB', key)) { const need = r3(b.BDMNG * n.MENGE / po.MENGE); db.update('RESB', { RSNUM: b.RSNUM, RSPOS: b.RSPOS, RSART: b.RSART }, { BDMNG: need, ERFMG: need, KZEAR: b.ENMNG >= need ? 'X' : '' }); }
      if (it.menge !== undefined && it.menge !== po.MENGE && po.BANFN) requisition(ctx, po, r3(it.menge - po.MENGE));
    }
    for (const [f, n] of [['mwskz', 'MWSKZ'], ['uebto', 'UEBTO'], ['untto', 'UNTTO'], ['lgort', 'LGORT']]) if (it[f] !== undefined) set[n] = it[f];
    // The supplier confirms a date: order acknowledgement AB, shipping notification LA
    if (it.confirm) { const k = it.confirm, last = db.select('EKES', key, { order: 'ETENS DESC', limit: 1 })[0]; db.insert('EKES', { ...key, ETENS: Number(last?.ETENS || 0) + 1, EBTYP: k.ebtyp || 'AB', EINDT: k.eindt, LPEIN: '1', ERDAT: ctx.date, EZEIT: ctx.time, MENGE: k.menge ?? po.MENGE, ESTKZ: '1', KZDIS: 'X', XBLNR: k.xblnr, EMATN: po.EMATN }); if ((k.ebtyp || 'AB') === 'AB' && k.xblnr && !po.LABNR && (po.KZABS || keen(ctx, 'labnr', 0.3, po.EBELN))) set.LABNR = k.xblnr; }
    if (it.menge !== undefined || it.eindt) { log('EKET', { ...key, ETENR: 1 }, { ...(it.menge !== undefined && { MENGE: it.menge }), ...(it.eindt && { EINDT: it.eindt }) }); printed = true; }
    if (set.LOEKZ !== undefined || set.MENGE !== undefined) { const was = po.LOEKZ ? 0 : po.MENGE, now = (set.LOEKZ ?? po.LOEKZ) ? 0 : set.MENGE ?? po.MENGE, e = was !== now && db.select('EKET', key, { order: 'ETENR', limit: 1 })[0]; if (e?.QUNUM) allocate(ctx, e, r3((now - was) * po.UMREZ / po.UMREN)); }
    if (Object.keys(set).length) { log('EKPO', key, set); db.update('EKPO', key, { AEDAT: ctx.date }); }
    if (it.loekz && !po.LOEKZ && po.BANFN) requisition(ctx, po, -po.MENGE); if (it.loekz !== undefined) printed = true;
  }
  if (p.header) {
    const h = p.header, set = {}; for (const f of ['zterm', 'ekgrp', 'inco1', 'inco2', 'ihrez', 'unsez', 'wkurs']) if (h[f] !== undefined) set[f.toUpperCase()] = h[f];
    if (h.zterm !== undefined) { const x = db.select('T052', { ZTERM: h.zterm }, { order: 'ZTAGG', limit: 1 })[0]; if (!x) ctx.error('F5', '502', 'Payment terms are missing'); Object.assign(set, { ZBD1T: Number(x.ZTAG1), ZBD1P: x.ZPRZ1, ZBD2T: Number(x.ZTAG2), ZBD2P: x.ZPRZ2, ZBD3T: Number(x.ZTAG3) }); }
    log('EKKO', { EBELN: ko.EBELN }, set); printed = true;
  }
  // Release again? T16FB-KZFAE of the current indicator decides: 2 never, 3 and 5 on a new strategy, 4 and 6 also when the value goes up by more than TLFAE percent.
  const now = db.one('EKKO', { EBELN: ko.EBELN }), after = cekko(now, all()), kind = t?.KZFAE || '3';
  if (kind !== '2') {
    const s = findStrategy(ctx, after), changed = (s?.FRGGR || '') !== now.FRGGR || (s?.FRGSX || '') !== now.FRGSX, higher = ['4', '6'].includes(kind) && after.GNETW > before * (1 + (t?.TLFAE || 0) / 100);
    if (changed || (s && higher) || (s && now.PROCSTAT === '08')) {
      const set = initialRelease(ctx, s); log('EKKO', { EBELN: ko.EBELN }, set); if (now.FRGRL) ctx.raise(OBJECT[ko.BSTYP], ko.EBELN, 'SIGNIFICANTLYCHANGED', { free: !set.FRGRL }); if (set.FRGRL) announce(ctx, OBJECT[ko.BSTYP], ko.EBELN, s, '');
    }
  }
  const end = db.one('EKKO', { EBELN: ko.EBELN }); if (printed) message(ctx, end, true);
  return { ebeln: ko.EBELN, frgke: end.FRGKE, frgsx: end.FRGSX };
}
function requisition(ctx, po, dq) {
  const key = { BANFN: po.BANFN, BNFPO: po.BNFPO }, b = ctx.db.one('EBAN', key); if (!b) return; const n = r3(Math.max(0, b.BSMNG + dq)); allocate(ctx, b, r3(waiting({ ...b, BSMNG: n }) - waiting(b)));
  ctx.db.update('EBAN', key, { BSMNG: n, STATU: n ? 'B' : 'N', EBAKZ: n >= b.MENGE ? 'X' : '', ...(n ? {} : { EBELN: '', EBELP: '', BEDAT: '' }) });
}

// The release state after one more code, as a list of 8 positions.
function nextRelease(ctx, s, frgzu, frgco) {
  const i = codesOf(s).indexOf(frgco), zu = frgzu.padEnd(8).split(''); if (i < 0) ctx.error('ME', '100', `Release with code ${frgco} not possible (Please choose another code)`);
  if (zu[i] === 'X') ctx.error('ME', '106', `Release effected with release code ${frgco}`);
  const v = ctx.db.one('T16FV', { FRGGR: s.FRGGR, FRGSX: s.FRGSX, FRGCO: frgco }), missing = codesOf(s).filter((c, k) => c && k !== i && v?.['FRGA' + (k + 1)] === '+' && zu[k] !== 'X');
  if (missing.length) ctx.error('ME', '102', 'Release prerequisite not fulfilled');
  zu[i] = 'X'; return zu;
}
export function ME29N(ctx, p) {
  const { db } = ctx, { ko } = purchaseOrder(ctx, p.ebeln, undefined, { released: false, any: true }), s = ko.FRGSX && db.one('T16FS', { FRGGR: ko.FRGGR, FRGSX: ko.FRGSX });
  if (!s) ctx.error('ME', '298', `Purchasing document ${ko.EBELN} not subject to release strategy`);
  if (!db.one('T16FC', { FRGGR: ko.FRGGR, FRGCO: p.frgco })) ctx.error('ME', '100', `Release with code ${p.frgco} not possible (Please choose another code)`);
  if (ko.PROCSTAT === '08') ctx.error('ME', '102', 'Release prerequisite not fulfilled'); // refused, it has to be changed first
  const zu = nextRelease(ctx, s, ko.FRGZU, p.frgco), object = OBJECT[ko.BSTYP];
  // reject: all releases so far are gone, the buyer has to change or delete the document
  if (p.reject) { ctx.updateLogged('EINKBELEG', ko.EBELN, 'EKKO', { EBELN: ko.EBELN }, { FRGZU: '', ...indicator(ctx, s, ''), PROCSTAT: '08' }); ctx.raise(object, ko.EBELN, 'REJECTED', { code: p.frgco, text: p.text }); return { ebeln: ko.EBELN, frgke: indicator(ctx, s, '').FRGKE, frgzu: '', released: false, refused: true }; }
  const set = { FRGZU: zu.join('').trimEnd(), ...indicator(ctx, s, zu) }; set.PROCSTAT = set.FRGRL ? '03' : '05'; ctx.updateLogged('EINKBELEG', ko.EBELN, 'EKKO', { EBELN: ko.EBELN }, set);
  db.update('EKKO', { EBELN: ko.EBELN }, { RLWRT: r2(sum(db.select('EKPO', { EBELN: ko.EBELN, LOEKZ: '' }, { fields: ['NETWR'] }), i => i.NETWR)) }); if (!set.FRGRL) message(ctx, { ...ko, ...set });
  ctx.raise(object, ko.EBELN, 'RELEASED', { code: p.frgco, free: !set.FRGRL }); if (set.FRGRL) announce(ctx, object, ko.EBELN, s, zu.join(''), ko.FRGZU);
  return { ebeln: ko.EBELN, frgke: set.FRGKE, frgzu: set.FRGZU, released: !set.FRGRL };
}

// ---------- Service entry ----------
function ML81N(ctx, p) {
  const { db } = ctx, budat = p.budat || ctx.date, { ko, po } = purchaseOrder(ctx, p.ebeln, p.ebelp), value = r2(p.value); if (po.PSTYP !== '9') ctx.error('SE', '501', 'Purchase order item is not a service item');
  if (!(value > 0)) ctx.error('F5', '696', 'Enter an amount'); const pos = position(history(ctx, po.EBELN, po.EBELP));
  const outline = db.one('ESLL', { PACKNO: po.PACKNO, INTROW: 1 }), max = r2(Math.max(po.NETWR, db.one('ESUH', { PACKNO: po.PACKNO })?.SUMLIMIT || 0) * (1 + po.UEBTO / 100)), over = r2(pos.grw + value - max); if (over > 0) ctx.error('SE', '371', 'Value of service item exceeds allowed value limit');
  const lblni = ctx.number('LEISTUNG', '01'), ass = assignment(ctx, po), menge = r3(value / (po.NETPR / (po.PEINH || 1)));
  const pack = servicePackage(ctx, { ebeln: po.EBELN, ebelp: po.EBELP, bstyp: 'Q', waers: ko.WAERS, value, menge, price: r2(value / (menge || 1)), meins: po.MEINS, text: (p.text || po.TXZ01).slice(0, 40), matkl: po.MATKL, wkurs: ko.WKURS, plan: outline?.SUB_PACKNO && Number(outline.SUB_PACKNO) ? { packno: outline.SUB_PACKNO } : null });
  const full = r2(pos.grw + value) >= po.NETWR; // the entered value is the received part of the order quantity
  const { mblnr, mjahr } = goodsMovement(ctx, { bwart: '101', budat, bldat: p.bldat || budat, xblnr: p.xblnr || lblni, bktxt: p.text?.slice(0, 25), items: [{ ebeln: po.EBELN, ebelp: po.EBELP, menge: full && pos.grq < po.MENGE ? r3(po.MENGE - pos.grq) : Math.max(menge, 0.001), value, lblni, text: p.text?.slice(0, 50) }] });
  db.insert('ESSR', { LBLNI: lblni, LBLNE: p.xblnr, ERNAM: ctx.user, ERDAT: ctx.date, SBNAMAG: ctx.user, LBLDT: p.bldat || budat, LZVON: p.lzvon || budat, LZBIS: p.lzbis || budat, LWERT: value, UWERT: 0, WAERS: ko.WAERS, PACKNO: pack.packno, TXZ01: (p.text || po.TXZ01).slice(0, 40), EBELN: po.EBELN, EBELP: po.EBELP, KZABN: 'X', FINAL: flag(p.final), BLDAT: p.bldat || budat, BUDAT: budat, XBLNR: p.xblnr, BKTXT: p.text?.slice(0, 25), KNTTP: po.KNTTP, KZVBR: po.KZVBR, NETWR: value });
  const kursf = ko.KUFIX ? ko.WKURS : rateOn(ctx, ko.WAERS, local(ctx, ko.BUKRS).WAERS, budat);
  db.insert('EKBE', { EBELN: po.EBELN, EBELP: po.EBELP, ZEKKN: 0, VGABE: '9', GJAHR: '0000', BELNR: lblni, BUZEI: '0000', BEWTP: 'D', BUDAT: budat, DMBTR: r2(value * kursf), WRBTR: value, WAERS: ko.WAERS, HSWAE: local(ctx, ko.BUKRS).WAERS, SHKZG: 'S', XBLNR: p.xblnr, LFGJA: mjahr, LFBNR: lblni, LFPOS: '0001', CPUDT: ctx.date, CPUTM: ctx.time, BLDAT: p.bldat || budat, WERKS: po.WERKS, ERNAM: ctx.user, PACKNO: pack.packno, WKURS: kursf });
  if (p.final && !po.ELIKZ) db.update('EKPO', { EBELN: po.EBELN, EBELP: po.EBELP }, { ELIKZ: 'X' });
  return { lblni, mblnr, mjahr, sakto: ass.SAKTO };
}

// ---------- Master data ----------
// ME12 { infnr or lifnr + matnr, ekorg, werks?, esokz?, netpr?, peinh?, datab?, other EINE or EINA fields in small letters }. A new price starts a new validity period.
function ME12(ctx, p) {
  const { db } = ctx, a = db.one('EINA', p.infnr ? { INFNR: p.infnr } : { LIFNR: p.lifnr, MATNR: p.matnr }), ekorg = p.ekorg || '1000', key = a && { INFNR: a.INFNR, EKORG: ekorg, ESOKZ: p.esokz || '0', WERKS: p.werks || '' }, e = a && db.one('EINE', key);
  if (!e) ctx.error('06', '310', `Purchasing info record ${p.lifnr} ${p.matnr} ${ekorg} ${p.werks || ''} does not exist`); const log = (t, w, s) => ctx.updateLogged('INFOSATZ', a.INFNR, t, w, s), from = p.datab || ctx.date, eina = {}, eine = {};
  for (const [f, v] of Object.entries(p)) { const F = f.toUpperCase(); if (['INFNR', 'LIFNR', 'MATNR', 'EKORG', 'WERKS', 'ESOKZ', 'DATAB'].includes(F)) continue; if (db.table('EINE').byName[F]) eine[F] = v; else if (db.table('EINA').byName[F]) eina[F] = v; else ctx.error('00', '349', `Field ${F} does not exist in the screen SAPMM06I 0102`); }
  if (p.netpr !== undefined) {
    if (!(p.netpr > 0)) ctx.error('06', '215', 'Please enter net price'); eine.EFFPR = p.netpr; eine.PRDAT = '99991231';
    const t = p.werks ? 'A017' : 'A018', w = { KAPPL: 'M', KSCHL: 'PB00', LIFNR: a.LIFNR, MATNR: a.MATNR, EKORG: ekorg, ...(p.werks && { WERKS: p.werks }), ESOKZ: key.ESOKZ }, old = db.select(t, { ...w, DATBI: { op: '>=', v: from } }, { order: 'DATBI' }), c = old[0], k = c && db.one('KONP', { KNUMH: c.KNUMH });
    const knumh = next(ctx, 'KONH', 'KONH', 'KNUMH'), datbi = c?.DATBI || '99991231', vakey = a.LIFNR.padEnd(10) + a.MATNR.padEnd(18) + ekorg + (p.werks || '') + key.ESOKZ;
    if (c) { if (c.DATAB < from) { db.delete(t, { ...w, DATBI: c.DATBI }); db.insert(t, { ...c, DATBI: addDays(from, -1) }); db.update('KONH', { KNUMH: c.KNUMH }, { DATBI: addDays(from, -1) }); ctx.changeDoc('COND_A', c.KNUMH, [{ tab: 'KONHAE', key: db.mandt + c.KNUMH, field: 'DATBI', old: c.DATBI, new: addDays(from, -1), ind: 'U' }]); } else db.delete(t, { ...w, DATBI: c.DATBI }); }
    db.insert(t, { ...w, DATBI: datbi, DATAB: from, KNUMH: knumh }); db.insert('KONH', { KNUMH: knumh, ERNAM: ctx.user, ERDAT: ctx.date, KVEWE: 'A', KOTABNR: t.slice(1), KAPPL: 'M', KSCHL: 'PB00', VAKEY: vakey, DATAB: from, DATBI: datbi });
    db.insert('KONP', { ...(k || { KOPOS: 1, KAPPL: 'M', KSCHL: 'PB00', KRECH: 'C', KONWA: e.WAERS, KMEIN: e.BPRME, KUMZA: 1, KUMNE: 1, MEINS: a.LMEIN }), KNUMH: knumh, KBETR: p.netpr, KPEIN: p.peinh || k?.KPEIN || e.PEINH || 1 });
    ctx.changeDoc('COND_A', knumh, [{ tab: 'KONPAE', key: db.mandt + knumh + '01', field: 'KEY', ind: 'I' }]); // prices have a class of their own
    if (c) for (const x of db.select('KONP', { KNUMH: c.KNUMH, KOPOS: { op: '>', v: 1 } })) db.insert('KONP', { ...x, KNUMH: knumh }); // freight and customs go with the price
  }
  if (Object.keys(eine).length) log('EINE', key, eine); if (Object.keys(eina).length) log('EINA', { INFNR: a.INFNR }, eina); return { infnr: a.INFNR };
}
/* Another base unit: MM02 { matnr, meins, umrez, umren }, umren old units are umrez new ones. Only while there is no stock and nothing on order or reserved. The old unit stays as an alternative unit.
   Documents keep the unit they were posted in. The price is still the one of the old unit: change it with MR21. */
function baseUnit(ctx, p) {
  const { db } = ctx, w = { MATNR: p.matnr }, m = db.one('MARA', w), { meins, umrez = 1, umren = 1 } = p, held = (t, ...f) => db.select(t, w, { fields: f }).some(r => f.some(x => r[x])), no = why => ctx.error('M3', '189', 'The base unit of measure cannot be changed; choose "Display errors"'); if (meins === m.MEINS) return; if (!db.count('T006', { MSEHI: meins })) ctx.error('M3', '334', `Unit of measure ${meins} does not exist`);
  if (held('MARD', 'LABST', 'INSME', 'SPEME', 'RETME', 'UMLME') || held('MARC', 'TRAME', 'UMLMC') || held('MKOL', 'SLABS', 'SINSM', 'SSPEM') || held('MSLB', 'LBLAB', 'LBINS') || held('MSKA', 'KALAB', 'KAINS', 'KASPE') || held('MSPR', 'PRLAB', 'PRINS', 'PRSPE')) no('there is stock');
  if (db.select('EKPO', { ...w, LOEKZ: '', ELIKZ: '', BSTYP: ['F', 'L'] }, { limit: 1, fields: ['EBELN'] }).length) no('there are open purchase orders'); if (db.select('EBAN', { ...w, LOEKZ: '', EBAKZ: '' }, { limit: 1, fields: ['BANFN'] }).length) no('there are open purchase requisitions'); if (db.select('RESB', { ...w, XLOEK: '', KZEAR: '' }, { limit: 1, fields: ['RSNUM'] }).length) no('there are open reservations');
  const f = umren / umrez, weight = x => r3(x * f); for (const u of db.select('MARM', w)) { db.delete('MARM', { ...w, MEINH: u.MEINH }); if (u.MEINH === meins) continue; const [z, n] = shorten(u.UMREZ * umrez, u.UMREN * umren); db.insert('MARM', { ...u, UMREZ: z, UMREN: n }); }
  db.insert('MARM', { ...w, MEINH: meins, UMREZ: 1, UMREN: 1, BRGEW: weight(m.BRGEW), GEWEI: m.GEWEI }); ctx.updateLogged('MATERIAL', p.matnr, 'MARA', w, { MEINS: meins, BRGEW: weight(m.BRGEW), NTGEW: weight(m.NTGEW) });
}
// units: [{ meinh, umrez, umren }] changes how many base units another unit has (MARM), or adds one.
// MM02 { matnr, werks?, maktx?, units?, any MARC, MBEW or MARA field in small letters }. With a plant, plant fields go first; without one only MARA is changed.
function MM02(ctx, p) {
  const { db } = ctx; material(ctx, p.matnr, p.werks); if (p.meins && !p.werks) { baseUnit(ctx, p); const { meins, umrez, umren, ...rest } = p; p = rest; }
  if (p.units) { const { units, ...rest } = p; p = rest; for (const u of units) { const w = { MATNR: p.matnr, MEINH: u.meinh }, set = { UMREZ: u.umrez, UMREN: u.umren || 1 }; if (!db.count('T006', { MSEHI: u.meinh })) ctx.error('00', '058', `Entry ${u.meinh} does not exist in T006 (check entry)`); if (db.count('MARM', w)) ctx.updateLogged('MATERIAL', p.matnr, 'MARM', w, set); else { db.insert('MARM', { ...w, ...set }); ctx.changeDoc('MATERIAL', p.matnr, [{ tab: 'MARM', key: db.mandt + p.matnr.padEnd(18) + u.meinh, field: 'KEY', ind: 'I' }]); } } }
  const log = (t, w, s) => ctx.updateLogged('MATERIAL', p.matnr, t, w, s), sets = { MARC: {}, MBEW: {}, MARA: {} };
  for (const [f, v] of Object.entries(p)) {
    const F = f.toUpperCase(); if (['MATNR', 'WERKS', 'MAKTX'].includes(F)) continue; if (['LBKUM', 'SALK3', 'SALKV', 'VERPR', 'STPRS', 'MEINS'].includes(F)) ctx.error('00', '347', `Field ${F} is not an input field`);
    const t = (p.werks ? ['MARC', 'MBEW', 'MARA'] : ['MARA']).find(x => db.table(x).byName[F]); if (!t) ctx.error('00', '349', `Field ${F} does not exist in the screen SAPLMGMM 4000`); sets[t][F] = v;
  }
  if (p.maktx !== undefined) { const w = { MATNR: p.matnr, SPRAS: 'E' }; log('MAKT', w, { MAKTX: p.maktx }); db.update('MAKT', w, { MAKTG: p.maktx.toUpperCase() }); }
  if (Object.keys(sets.MARC).length) log('MARC', { MATNR: p.matnr, WERKS: p.werks }, sets.MARC);
  if (Object.keys(sets.MBEW).length) { const w = { MATNR: p.matnr, BWKEY: p.werks, BWTAR: '' }; if (sets.MBEW.BKLAS && db.one('MBEW', w)?.LBKUM) ctx.error('M3', '368', `The valuation class cannot be changed, choose 'Display error'`); log('MBEW', w, sets.MBEW); }
  if (Object.keys(sets.MARA).length) log('MARA', { MATNR: p.matnr }, sets.MARA); return { matnr: p.matnr };
}

export default { ME51N, ME52N, ME54N, ME21N, ME22N, ME29N, ML81N, ME12, MM02, MEQ1 };
