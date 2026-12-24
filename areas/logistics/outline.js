// Contracts, scheduling agreements, requests for quotation, source lists and automatic orders.
import { pad, r2, r3, sum } from '../../core/util.js';
import { createDocument, ME29N } from '../../modules/mm-purchasing.js';
import { purchaseOrder } from '../../modules/mm-inventory.js';

const of = (ctx, ebeln, kind) => { const { ko } = purchaseOrder(ctx, ebeln, undefined, { released: false, any: true }); if (ko.BSTYP !== kind) ctx.error('ME', '701', `Purchasing document ${ebeln} does not exist`); return ko; };
const itemOf = (ctx, ebeln, ebelp) => ctx.db.one('EKPO', { EBELN: ebeln, EBELP: pad(ebelp || 10, 5) }) || ctx.error('ME', '706', `Item ${ebelp} of purchasing document ${ebeln} does not exist`);

// ME31K: like ME21N, with bsart MK (quantity contract) or WK (value contract, ktwrt), kdatb, kdate. menge of an item is the target quantity.
const ME31K = (ctx, p) => { if (!(p.kdate > (p.kdatb || ctx.date))) ctx.error('06', '374', 'Please enter a validity period'); return createDocument(ctx, { bsart: 'MK', ...p }, 'K'); };
// ME32K { ebeln, kdate?, items: [{ ebelp, ktmng?, netpr?, loekz? }] }
function ME32K(ctx, p) {
  const ko = of(ctx, p.ebeln, 'K'); if (p.kdate) ctx.updateLogged('EINKBELEG', ko.EBELN, 'EKKO', { EBELN: ko.EBELN }, { KDATE: p.kdate });
  for (const it of p.items || []) { const po = itemOf(ctx, ko.EBELN, it.ebelp), n = { KTMNG: it.ktmng ?? po.KTMNG, NETPR: it.netpr ?? po.NETPR }, v = r2(n.KTMNG * (po.BPUMZ || 1) / (po.BPUMN || 1) * n.NETPR / (po.PEINH || 1)); ctx.updateLogged('EINKBELEG', ko.EBELN, 'EKPO', { EBELN: po.EBELN, EBELP: po.EBELP }, { ...n, NETWR: v, BRTWR: v, EFFWR: v, ZWERT: v, ...(it.loekz !== undefined && { LOEKZ: it.loekz ? 'L' : '' }) }); }
  return { ebeln: ko.EBELN };
}
// ME31L: scheduling agreement. The delivery schedule comes later, with ME38.
const ME31L = (ctx, p) => { if (!(p.kdate > (p.kdatb || ctx.date))) ctx.error('06', '374', 'Please enter a validity period'); return createDocument(ctx, { bsart: 'LP', ...p }, 'L'); };
// ME38 { ebeln, ebelp, schedule: [{ eindt, menge }] } adds delivery dates. The order quantity of the item is what has been scheduled so far.
function ME38(ctx, p) {
  const { db } = ctx, ko = of(ctx, p.ebeln, 'L'), po = itemOf(ctx, p.ebeln, p.ebelp), key = { EBELN: po.EBELN, EBELP: po.EBELP }; if (ko.FRGRL) ctx.error('ME', '390', `Purchasing document ${ko.EBELN} not yet released`);
  let n = Number(db.select('EKET', key, { order: 'ETENR DESC', limit: 1 })[0]?.ETENR || 0), total = po.MENGE;
  for (const s of p.schedule) { if (s.eindt > ko.KDATE) ctx.error('06', '189', 'Schedule line date outside scheduling agreement validity period'); if (!(s.menge > 0)) ctx.error('M7', '040', 'Enter a quantity'); db.insert('EKET', { ...key, ETENR: ++n, EINDT: s.eindt, SLFDT: s.eindt, LPEIN: '1', MENGE: s.menge, BEDAT: ctx.date }); total = r3(total + s.menge); }
  ctx.updateLogged('EINKBELEG', po.EBELN, 'EKPO', key, { MENGE: total }); return { ...key, menge: total };
}
// ME84 { ebeln, ebelp }: a release tells the supplier the open delivery dates. ABART 1 forecast delivery schedule, 2 just in time.
function ME84(ctx, p) {
  const { db } = ctx, ko = of(ctx, p.ebeln, 'L'), po = itemOf(ctx, p.ebeln, p.ebelp), key = { EBELN: po.EBELN, EBELP: po.EBELP, ABART: p.abart || '1' }; if (ko.BSART !== 'LPA') ctx.error('ME', '831', `No release requiring outputting exists for scheduling agreement ${ko.EBELN}`);
  const all = db.select('EKET', { EBELN: po.EBELN, EBELP: po.EBELP }, { order: 'ETENR' }), open = all.filter(l => l.WEMNG < l.MENGE), abruf = Number(db.select('EKEK', key, { order: 'ABRUF DESC', limit: 1 })[0]?.ABRUF || 0) + 1; if (!open.length) ctx.error('06', '389', 'No further delivery planned for agreement item');
  const got = r3(sum(all, l => l.WEMNG)), last = db.select('EKBE', { EBELN: po.EBELN, EBELP: po.EBELP, VGABE: '1', SHKZG: 'S' }, { order: 'BUDAT DESC', limit: 1 })[0];
  db.insert('EKEK', { ...key, ABRUF: abruf, ABRDT: ctx.date, ABEFZ: got, ABSFZ: r3(sum(all, l => l.MENGE)), LFDKD: last?.BLDAT, LFNKD: last?.XBLNR, LWEDT: last?.BUDAT, LWEMG: last?.MENGE || 0, ERDAT: ctx.date, ERUHR: ctx.time });
  for (const l of open) db.insert('EKEH', { ...key, ABRUF: abruf, ETENR: l.ETENR, EINDT: l.EINDT, LPEIN: '1', MENGE: l.MENGE, WEMNG: l.WEMNG }); return { ...key, abruf };
}

// ME41 { lifnr, submi (collective number), angdt (deadline), items }: one request for quotation for each supplier.
const ME41 = (ctx, p) => { if (!p.angdt) ctx.error('00', '055', 'Fill in all required entry fields'); return createDocument(ctx, { ...p, bsart: 'AN' }, 'A'); };
// ME47 { ebeln, ihran, items: [{ ebelp, netpr, peinh?, abskz? }] }: the supplier's prices, or the rejection.
function ME47(ctx, p) {
  const ko = of(ctx, p.ebeln, 'A'); if (p.angnr || p.ihran) ctx.updateLogged('EINKBELEG', ko.EBELN, 'EKKO', { EBELN: ko.EBELN }, { ...(p.angnr && { ANGNR: p.angnr }), ...(p.ihran && { IHRAN: p.ihran }) });
  for (const it of p.items) { const po = itemOf(ctx, ko.EBELN, it.ebelp), set = {}; if (it.netpr !== undefined) { if (!(it.netpr > 0)) ctx.error('06', '215', 'Please enter net price'); const v = r2(po.MENGE * it.netpr / (it.peinh || 1)); Object.assign(set, { NETPR: it.netpr, PEINH: it.peinh || 1, NETWR: v, BRTWR: v, EFFWR: v, STATU: 'A' }); } if (it.abskz) set.ABSKZ = 'X'; ctx.updateLogged('EINKBELEG', ko.EBELN, 'EKPO', { EBELN: po.EBELN, EBELP: po.EBELP }, set); }
  if (p.items.some(i => i.netpr !== undefined)) ctx.db.update('EKKO', { EBELN: ko.EBELN }, { STATU: 'A' }); return { ebeln: ko.EBELN };
}
// ME49 { submi }: the quotations of one collective number, cheapest first.
function ME49(ctx, p) {
  const { db } = ctx, list = db.select('EKKO', { SUBMI: p.submi, BSTYP: 'A' }).map(k => ({ ebeln: k.EBELN, lifnr: k.LIFNR, value: r2(sum(db.select('EKPO', { EBELN: k.EBELN }), i => i.NETWR)) })).filter(x => x.value > 0); if (!list.length) ctx.error('ME', '260', 'No suitable purchasing documents found');
  return { ranking: list.sort((a, b) => a.value - b.value || (a.ebeln < b.ebeln ? -1 : 1)) };
}

// ME57 { banfn, bnfpo, flief, konnr?, ktpnr? }: assigns the source to a requisition.
function ME57(ctx, p) {
  const { db } = ctx, key = { BANFN: p.banfn, BNFPO: pad(p.bnfpo || 10, 5) }, b = db.one('EBAN', key); if (!b || b.LOEKZ || b.EBAKZ) ctx.error('06', '275', `Purchase requisition ${p.banfn}, item ${p.bnfpo || 10}, does not exist`); if (b.FRGRL) ctx.error('06', '055', `Purchase requisition ${p.banfn}, item ${p.bnfpo || 10}, not released for ordering`);
  const info = db.one('EINA', { LIFNR: p.flief, MATNR: b.MATNR, LOEKZ: '' }); if (!info && !p.konnr) ctx.error('06', '341', `Info record for vendor ${p.flief} and material ${b.MATNR} does not exist`);
  ctx.updateLogged('BANF', p.banfn, 'EBAN', key, { FLIEF: p.flief, EKORG: p.ekorg || '1000', INFNR: info?.INFNR || '', ...(p.konnr && { KONNR: p.konnr, KTPNR: pad(p.ktpnr || 10, 5) }) }); return key;
}
// ME59N { ekorg }: makes orders from released requisitions with a source, one for each supplier and plant. Supplier (LFM1-KZAUT) and material (MARC-KAUTB) must allow it.
function ME59N(ctx, p) {
  const { db } = ctx, groups = new Map(), orders = [];
  for (const b of db.select('EBAN', { EKORG: p.ekorg || '1000', FLIEF: { op: '>', v: '' }, FRGRL: '', LOEKZ: '', EBAKZ: '', STATU: 'N' }, { order: 'FLIEF, WERKS, BANFN, BNFPO' })) { if (db.one('LFM1', { LIFNR: b.FLIEF, EKORG: b.EKORG })?.KZAUT !== 'X' || !b.MATNR || db.one('MARC', { MATNR: b.MATNR, WERKS: b.WERKS })?.KAUTB !== 'X') continue; const k = b.FLIEF + b.WERKS; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(b); }
  for (const list of groups.values()) orders.push({ ...createDocument(ctx, { lifnr: list[0].FLIEF, items: list.slice(0, 20).map(b => ({ banfn: b.BANFN, bnfpo: b.BNFPO, eindt: b.LFDAT < ctx.date ? ctx.date : b.LFDAT })) }), lifnr: list[0].FLIEF });
  return { orders };
}
// ME01 { matnr, werks, rows: [{ lifnr, vdatu, bdatu, flifn?, ebeln?, ebelp?, autet? }] } adds rows to the source list. A row may name a contract or scheduling agreement.
function ME01(ctx, p) {
  const { db } = ctx, w = { MATNR: p.matnr, WERKS: p.werks }; let n = Number(db.select('EORD', w, { order: 'ZEORD DESC', limit: 1 })[0]?.ZEORD || 0); if (!db.count('MARC', w)) ctx.error('M3', '351', `Material ${p.matnr} not maintained in plant ${p.werks}`);
  for (const x of p.rows) { if (x.vdatu > x.bdatu) ctx.error('06', '172', 'Please enter validity period end date later than start date'); const k = x.ebeln && db.one('EKKO', { EBELN: x.ebeln }); db.insert('EORD', { ...w, ZEORD: ++n, ERDAT: ctx.date, ERNAM: ctx.user, VDATU: x.vdatu, BDATU: x.bdatu, LIFNR: x.lifnr, FLIFN: x.flifn ? 'X' : '', EBELN: x.ebeln, EBELP: x.ebeln ? pad(x.ebelp || 10, 5) : '', FEBEL: x.ebeln && x.flifn ? 'X' : '', EKORG: '1000', VRTYP: k?.BSTYP, AUTET: x.autet }); }
  return { rows: p.rows.length };
}
export default { ME31K, ME32K, ME35K: ME29N, ME31L, ME35L: ME29N, ME38, ME84, ME41, ME47, ME49, ME57, ME59N, ME01 };
