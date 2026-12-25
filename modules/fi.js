// Finance transactions: vendor invoices, G/L postings, reversal, payment, clearing, vendor master, year end.
import { r2, sum, pad, addDays } from '../core/util.js';
import { bill, taxed } from './habits.js';
import { post, clear, clearingDoc, changeDocument, PARTNER, carryForwardGl, carryForwardVendors, exchangeRate, hooks, openItem, storedRate } from './fi-post.js';

// Indexes the handlers rely on. Everything else goes through primary keys.
export const indexes = [['BSIK', 'MANDT', 'BUKRS', 'LIFNR', 'XBLNR'], ['BSAK', 'MANDT', 'BUKRS', 'LIFNR', 'XBLNR'], ['KONH', 'MANDT', 'VAKEY'], ['COBK', 'MANDT', 'REFBN']];

export const companyCode = (ctx, bukrs) => ctx.db.one('T001', { BUKRS: bukrs }) || ctx.error('F5', '165', `Company code ${bukrs} is not defined`);
export const need = (ctx, p, ...names) => { for (const n of names) if (p[n] === undefined || p[n] === '' || (Array.isArray(p[n]) && !p[n].length)) ctx.error('00', '055', 'Fill in all required entry fields'); };
const docKey = p => ({ BUKRS: p.bukrs, BELNR: p.belnr, GJAHR: p.gjahr });
const noDoc = (ctx, p) => ctx.error('F5A', '397', `Document ${p.belnr} ${p.bukrs} does not exist in fiscal year ${p.gjahr}`);
export const itemOf = (table, r) => ({ table, bukrs: r.BUKRS, belnr: r.BELNR, gjahr: r.GJAHR, buzei: r.BUZEI });
const objects = i => ({ kostl: i.kostl, aufnr: i.aufnr, aufpl: i.aufpl, aplzl: i.aplzl, projk: i.projk, paobjnr: i.paobjnr, ...(i.prctr && { prctr: i.prctr }), ...(i.gsber && { GSBER: i.gsber }), ...(i.fkber && { FKBER_LONG: i.fkber, FKBER: i.fkber.length > 4 ? '' : i.fkber }) }); // what an entered line is assigned to
const plus = r => r.SHKZG === 'H' ? 1 : -1; // a credit on a vendor is what we owe

// Account from T030 for keys without a modification (WRX, SKE, KDF), or from T030K for tax.
export function account(ctx, bukrs, ktosl, shkzg = 'S', mwskz) {
  const { KTOPL } = companyCode(ctx, bukrs), r = mwskz ? ctx.db.one('T030K', { KTOPL, KTOSL: ktosl, MWSKZ: mwskz }) : ctx.db.one('T030', { KTOPL, KTOSL: ktosl, KOMOK: '', BKLAS: '' });
  return (r && ((shkzg === 'H' && r.KONTH) || r.KONTS)) || ctx.error('F5', '597', `Rules for act determination for transaction ${ktosl} in ch/acts ${KTOPL} do not exist`);
}
// Bank account and its accounts for payments under way, for one house bank: T042I per payment method.
// Without a method it is the account for transfers, not the one for cheques. Without any entry, it is the open item account that carries the same house bank in SKB1.
export function houseBank(ctx, bukrs, hbkid, zlsch) {
  const k = ctx.db.select('T012K', { BUKRS: bukrs, ...(hbkid && { HBKID: hbkid }) }, { order: 'HBKID, HKTID', limit: 1 })[0]; if (!k) ctx.error('FZ', '017', `${hbkid || ''} is not a house bank for company code ${bukrs}; correct`);
  const sub = ctx.db.select('T042I', { ZBUKR: bukrs, HBKID: k.HBKID, HKTID: k.HKTID }), own = !sub.length && ctx.db.select('SKB1', { BUKRS: bukrs, HBKID: k.HBKID, HKTID: k.HKTID, XOPVW: 'X' }, { fields: ['SAKNR'] }).find(x => x.SAKNR !== k.HKONT)?.SAKNR, out = own || (sub.find(x => x.ZLSCH === zlsch) || (sub.length > 1 && sub.find(x => !ctx.db.one('T042Z', { LAND1: companyCode(ctx, bukrs).LAND1, ZLSCH: x.ZLSCH })?.XSCHK)) || sub[0])?.UKONT || ctx.error('F5', '459', `No G/L accounts are defined for bank ${k.HBKID} and payment method ${zlsch}`);
  return { ...k, bank: k.HKONT, out, all: own ? [own] : [...new Set(sub.map(x => x.UKONT))], t012: ctx.db.one('T012', { BUKRS: bukrs, HBKID: k.HBKID }) || {} };
}
// Terms of payment from T052, as fields for a vendor line.
export function terms(ctx, zterm, { bldat, budat }) {
  if (!zterm) return { zfbdt: bldat };
  const day = +(bldat.slice(6)), t = ctx.db.select('T052', { ZTERM: zterm }, { order: 'ZTAGG' }).find(x => !+x.ZTAGG || day <= +x.ZTAGG) || ctx.error('F5', '502', 'Payment terms are missing');
  let zfbdt = t.ZDART === 'D' ? budat : t.ZDART === 'C' ? ctx.date : bldat;
  if (+t.ZMONA || +t.ZFAEL) { const m = +zfbdt.slice(0, 4) * 12 + +zfbdt.slice(4, 6) - 1 + +t.ZMONA, first = `${Math.floor(m / 12)}${pad(m % 12 + 1, 2)}01`, last = +addDays(`${Math.floor((m + 1) / 12)}${pad((m + 1) % 12 + 1, 2)}01`, -1).slice(6); zfbdt = first.slice(0, 6) + pad(Math.min(+t.ZFAEL || +zfbdt.slice(6), last), 2); }
  return { zterm, zfbdt, zbd1t: +t.ZTAG1, zbd1p: t.ZPRZ1, zbd2t: +t.ZTAG2, zbd2p: t.ZPRZ2, zbd3t: +t.ZTAG3, zlspr: t.ZSCHF, zlsch: t.ZLSCH };
}
// Tax on a net amount: rates from KONH/KONP. A rate in KONP is stored times ten (90.00 is 9 percent), as SAP keeps percentages.
// A negative rate is tax that we owe the state ourselves (reverse charge). The amount stays positive and the line gets `owed`: it stands on the vendor's side and the vendor doesn't get it.
export function taxLines(ctx, bukrs, mwskz, base, date) {
  const { db } = ctx, land1 = companyCode(ctx, bukrs).LAND1, kalsm = db.one('T005', { LAND1: land1 })?.KALSM;
  if (!kalsm || !db.one('T007A', { KALSM: kalsm, MWSKZ: mwskz })) ctx.error('FF', '704', `Tax code ${mwskz} in procedure ${kalsm} is invalid`);
  const heads = db.select('KONH', { VAKEY: kalsm + land1 + mwskz, KVEWE: 'A', KOTABNR: '003', DATAB: { op: '<=', v: date }, DATBI: { op: '>=', v: date } }, { order: 'KSCHL' });
  return heads.flatMap(h => {
    const p = db.one('KONP', { KNUMH: h.KNUMH, LOEVM_KO: '' }); if (!p) return [];
    const ktosl = db.one('T683S', { KVEWE: 'A', KAPPL: 'TX', KALSM: kalsm, KSCHL: h.KSCHL })?.KVSL1, hwste = r2(base * Math.abs(p.KBETR) / 1000);
    return p.KBETR ? [{ mwskz, hkont: account(ctx, bukrs, ktosl, 'S', mwskz), ktosl, kschl: h.KSCHL, kbetr: p.KBETR, hwbas: r2(base), hwste, ...(p.KBETR < 0 && { owed: true }) }] : [];
  });
}
// What tax lines add to the amount of the bill, and the side a tax line stands on when the items stand on side s
export const taxSum = taxes => r2(sum(taxes, t => t.owed ? -t.hwste : t.hwste)), taxSide = (t, s) => t.owed ? s === 'S' ? 'H' : 'S' : s;

// Invoice or credit memo of a vendor (FB60, FB65) or a customer (FB70, FB75). Item amounts are net, tax is added on top. opening: true takes over an old open item at go-live.
// parked, tcode, dbblg, stodt, bvorg and monat are passed on to post(). txdat: the day whose tax rate counts, if it isn't the posting date. wmwst: the tax typed in by hand, as it stands on the bill; SAP only warns when it isn't what the rate gives.
const KEYS = { K: { inv: ['31', 'H', 'KR'], cr: ['21', 'S', 'KG'] }, D: { inv: ['01', 'S', 'DR'], cr: ['11', 'H', 'DG'] } };
export function invoice(ctx, p, koart = 'K', credit = false) {
  const { db } = ctx, P = PARTNER[koart], nr = p[P.given], [bschl, side, blart] = KEYS[koart][credit ? 'cr' : 'inv'], other = side === 'S' ? 'H' : 'S', key = other === 'S' ? '40' : '50';
  need(ctx, p, 'bukrs', P.given, 'bldat', 'budat', 'items');
  const t001 = companyCode(ctx, p.bukrs), b = db.one(P.company, { [P.field]: nr, BUKRS: p.bukrs }) || ctx.error('F5', koart === 'K' ? '104' : '102', `${P.name} ${nr} is not defined in company code ${p.bukrs}`);
  const waers = p.waers || t001.WAERS, kursf = waers === t001.WAERS ? 1 : p.kursf || exchangeRate(ctx, waers, t001.WAERS, p.budat);
  if (!p.opening) for (const i of p.items) notAutomaticOnly(ctx, p.bukrs, i.hkont);
  const lines = p.items.map(i => ({ bschl: key, shkzg: other, koart: 'S', hkont: i.hkont, ...objects(i), wrbtr: i.wrbtr, mwskz: i.mwskz, sgtxt: i.sgtxt || p.bktxt, zuonr: i.zuonr, ...(i.vbund && { VBUND: i.vbund }), ...(i.hsn && { HSN_SAC: i.hsn }) }));
  const base = new Map(); for (const i of p.items) if (i.mwskz) base.set(i.mwskz, r2((base.get(i.mwskz) || 0) + i.wrbtr));
  const tax = [...base].flatMap(([k, v]) => taxLines(ctx, p.bukrs, k, v, p.txdat || p.budat));
  if (p.wmwst !== undefined && tax.length) { const all = sum(tax, t => t.hwste); let left = r2(p.wmwst); tax.forEach((t, i) => { t.hwste = i === tax.length - 1 ? left : r2(p.wmwst * t.hwste / all); left = r2(left - t.hwste); }); }
  for (const t of tax) { const s = taxSide(t, other); lines.push({ bschl: s === 'S' ? '40' : '50', shkzg: s, koart: 'S', hkont: t.hkont, ktosl: t.ktosl, wrbtr: t.hwste, mwskz: t.mwskz, XAUTO: 'X' }); }
  const wrbtr = r2(sum(lines, l => l.shkzg === other ? l.wrbtr : -l.wrbtr)), xblnr = (p.xblnr || '').slice(0, 16), codes = [...base.keys()];
  if (p.gross !== undefined && r2(p.gross) !== wrbtr) ctx.error('F5', '702', 'Balance in transaction currency');
  // Double entry check (LFB1-REPRF): company, vendor, currency, reference, date and amount (before withholding tax) all the same. Reversed documents don't count. Customers have no such check.
  if (koart === 'K' && b.REPRF && xblnr) for (const t of ['BSIK', 'BSAK']) for (const d of db.select(t, { BUKRS: p.bukrs, LIFNR: nr, XBLNR: xblnr, WAERS: waers, BLDAT: p.bldat, SHKZG: side }, { fields: ['BUKRS', 'BELNR', 'GJAHR', 'WRBTR', 'QBSHB'] }))
    if (r2(d.WRBTR + d.QBSHB) === wrbtr && !db.one('BKPF', docKey({ bukrs: d.BUKRS, belnr: d.BELNR, gjahr: d.GJAHR })).STBLG) ctx.error('F5', '117', `Check whether document has already been entered under number ${d.BUKRS} ${d.BELNR} ${d.GJAHR}`);
  const due = credit && !p.zterm ? { zfbdt: p.bldat } : terms(ctx, p.zterm ?? b.ZTERM, p), own = !p.opening && !p.tcode, { REINDAT, SGTXT, ...note } = koart === 'K' && own ? bill(ctx, { bukrs: p.bukrs, lifnr: nr, bldat: p.bldat, xblnr, land: t001.LAND1 }) : {};
  const doc = post(ctx, { reindat: REINDAT, xmwst: own && tax.length && p.wmwst === undefined ? taxed(ctx, nr + xblnr) : '', bukrs: p.bukrs, blart: p.blart || blart, bldat: p.bldat, budat: p.budat, waers, kursf, xblnr, bktxt: p.bktxt, opening: p.opening, withhold: p.withhold, parked: p.parked, tcode: p.tcode, dbblg: p.dbblg, grpid: p.grpid, stodt: p.stodt, monat: p.monat, txdat: p.txdat, ...(p.awkey && { awtyp: p.awtyp, awkey: p.awkey, glvor: p.glvor }),
    lines: [{ bschl, shkzg: side, koart, [P.given]: nr, wrbtr, mwskz: codes.length > 1 ? '**' : codes[0], ...due, ...(p.zfbdt && { zfbdt: p.zfbdt }), zlspr: p.zlspr ?? due.zlspr, sgtxt: p.sgtxt || p.bktxt, zuonr: p.zuonr, rebzg: p.rebzg, rebzj: p.rebzj, rebzz: p.rebzz, ...note }, ...lines],
    taxes: tax.map(t => ({ ...t, shkzg: taxSide(t, other), hwbas: r2(t.hwbas * kursf), hwste: r2(t.hwste * kursf) })) });
  return { ...doc, gross: wrbtr };
}
const vendorInvoice = (ctx, p, credit) => invoice(ctx, p, 'K', credit);
function notAutomaticOnly(ctx, bukrs, hkont) { if (ctx.db.select('SKB1', { BUKRS: bukrs, SAKNR: hkont }, { fields: ['XINTB'] })[0]?.XINTB) ctx.error('F5', '562', `Account ${hkont} can only be posted to internally in company code ${bukrs}`); }

export function FB50(ctx, p) {
  need(ctx, p, 'bukrs', 'budat', 'items');
  if (!p.opening) for (const i of p.items) notAutomaticOnly(ctx, p.bukrs, i.hkont);
  return post(ctx, { bukrs: p.bukrs, blart: p.blart || 'SA', bldat: p.bldat || p.budat, budat: p.budat, waers: p.waers, kursf: p.kursf, xblnr: p.xblnr, bktxt: p.text, parked: p.parked, tcode: p.tcode, dbblg: p.dbblg, grpid: p.grpid, stodt: p.stodt, stgrd: p.stgrd, monat: p.monat,
    lines: p.items.map(i => ({ bschl: i.shkzg === 'S' ? '40' : '50', shkzg: i.shkzg, koart: 'S', hkont: i.hkont, wrbtr: i.wrbtr, dmbtr: i.dmbtr, ...objects(i), zuonr: i.zuonr, sgtxt: i.sgtxt || p.text, ...(i.vbund && { VBUND: i.vbund }), ...(i.valut && { VALUT: i.valut }) })) });
}

// SARA: old documents of one archiving object go into files. The run and its files stay in ADMI_RUN and ADMI_FILES, the comment says which documents: "1000 2000 to 30.11.2024".
export function SARA(ctx, p) {
  need(ctx, p, 'object', 'comments', 'files'); const { db } = ctx, DOCUMENT = pad(+(db.query(`SELECT MAX("DOCUMENT") n FROM "ADMI_RUN"`)[0].n || 0) + 1, 6), row = { DOCUMENT, CREAT_DATE: ctx.date, CREAT_TIME: ctx.time };
  db.insert('ADMI_RUN', { ...row, OBJECT: p.object, USER_NAME: ctx.user, COMMENTS: p.comments, CLIENT: db.mandt, ORIGINAL_CLIENT: db.mandt, SYSID: p.sysid || '', VARIANTWRI: p.variant || '' });
  p.files.forEach(([count, bytes], i) => db.insert('ADMI_FILES', { ...row, ARCHIV_KEY: `${DOCUMENT}-${pad(i + 1, 3)}${p.object}`.slice(0, 20), OBJ_COUNT: count, FILE_SIZE: bytes, FILENAME: `${p.object}_${ctx.date}_${DOCUMENT}_${i}.ARCHIVE`, COMMENTS: p.comments })); return { document: DOCUMENT, files: p.files.length };
}

// Reversal: the same document with debit and credit swapped. Open items on both sides clear each other.
const REVERSE = { 40: '50', 21: '32', 22: '31', 24: '34', 25: '35', 26: '36', 27: '37', 28: '38', 29: '39', '01': '12', '02': '11', '04': '14', '05': '15', '06': '16', '07': '17', '08': '18', '09': '19', 70: '75', 80: '90', 81: '91', 83: '93', 84: '94', 85: '95', 86: '96', 89: '99' };
for (const [a, b] of Object.entries(REVERSE)) REVERSE[b] = a;
export function FB08(ctx, p) {
  need(ctx, p, 'bukrs', 'belnr', 'gjahr', 'stgrd');
  const { db } = ctx, h = db.one('BKPF', docKey(p)) || noDoc(ctx, p), lines = db.select('BSEG', docKey(p), { order: 'BUZEI' }), budat = p.budat || h.BUDAT;
  if (h.STBLG) ctx.error('F5', '361', 'Document was already reversed');
  if (h.AWTYP !== 'BKPF') ctx.error('F5', '673', 'Not possible to reverse the document in financial accounting');
  if (h.BVORG && !p.bvorg) ctx.error('F5', '634', `Reverse entire transaction ${h.BVORG}`);
  if (h.BSTAT || !lines.length) ctx.error('F5', '360', 'Special documents are not reversible');
  if (lines.some(l => l.KOART === 'A') && !p.asset) ctx.error('F5', '673', 'Not possible to reverse the document in financial accounting');
  if (lines.some(l => l.AUGBL)) ctx.error('F5', '308', 'Document includes already cleared items - reversal not possible');
  if (budat < h.BUDAT) ctx.error('F5', '601', 'Reversal date is before posting date');
  // Some reasons (T041C-XNEGP) post negative, if the company code allows it (T001-XNEGP): the totals go down on the side where they went up.
  const negative = db.one('T041C', { STGRD: p.stgrd })?.XNEGP === 'X' && companyCode(ctx, p.bukrs).XNEGP === 'X';
  const swap = s => s === 'S' ? 'H' : 'S', blart = db.one('T003', { BLART: h.BLART })?.STBLA || h.BLART;
  const rev = post(ctx, { bukrs: p.bukrs, blart, bldat: h.BLDAT, budat, waers: h.WAERS, kursf: storedRate(db, h) || 1, xblnr: h.XBLNR, bktxt: h.BKTXT, stblg: p.belnr, stjah: p.gjahr, stgrd: p.stgrd, bvorg: p.bvorg,
    lines: lines.map(l => ({ bschl: REVERSE[l.BSCHL] || ctx.error('F5', '522', `Reverse posting key specification is missing for posting key ${l.BSCHL}`), shkzg: swap(l.SHKZG), koart: l.KOART, hkont: l.HKONT, lifnr: l.LIFNR, kunnr: l.KUNNR, ...(l.ANLN1 && { anln1: l.ANLN1, anln2: l.ANLN2, ANBWA: l.ANBWA }), ...(l.UMSKZ && { umskz: l.UMSKZ }), wrbtr: l.WRBTR, dmbtr: l.DMBTR, mwskz: l.MWSKZ, ktosl: l.KTOSL,
      kostl: l.KOSTL, prctr: l.PRCTR, aufnr: l.NPLNR || l.AUFNR, aufpl: l.AUFPL, aplzl: l.APLZL, projk: l.PROJK, paobjnr: l.PAOBJNR, zuonr: l.ZUONR, sgtxt: l.SGTXT, zfbdt: l.ZFBDT, zterm: l.ZTERM, zbd1t: l.ZBD1T, zbd2t: l.ZBD2T, zbd3t: l.ZBD3T, zbd1p: l.ZBD1P, zbd2p: l.ZBD2P, XAUTO: l.XAUTO, VBUND: l.VBUND, GSBER: l.GSBER, FKBER_LONG: l.FKBER_LONG, FKBER: l.FKBER, ...((negative !== (l.XNEGP === 'X')) && { XNEGP: 'X' }) })),
    taxes: db.select('BSET', docKey(p)).map(t => ({ mwskz: t.MWSKZ, hkont: t.HKONT, shkzg: swap(t.SHKZG), hwbas: t.HWBAS, hwste: t.HWSTE, ktosl: t.KTOSL, kschl: t.KSCHL, kbetr: t.KBETR })) });
  for (const l of lines) if (PARTNER[l.KOART] || l.XOPVW) { const table = PARTNER[l.KOART]?.open || 'BSIS'; clear(ctx, [itemOf(table, l), { table, ...rev, buzei: l.BUZEI }], { augbl: rev.belnr, augdt: budat }); }
  return rev;
}

// When a vendor item (koart K) or customer item (D) has to be paid. A credit memo without an invoice reference is due at once, its terms don't count.
export function dueDate(i, koart = 'K') {
  if (i.SHKZG === (koart === 'K' ? 'S' : 'H') && !i.REBZG) return { net: i.ZFBDT, steps: [[i.ZFBDT, 0]] };
  const net = addDays(i.ZFBDT, i.ZBD3T || i.ZBD2T || i.ZBD1T);
  return { net, steps: [...(i.ZBD1P ? [[addDays(i.ZFBDT, i.ZBD1T), i.ZBD1P]] : []), ...(i.ZBD2P ? [[addDays(i.ZFBDT, i.ZBD2T), i.ZBD2P]] : []), [net, 0]] };
}
// Discount in percent if the item must be paid in this run, or null if it can wait for the next run. grace: tolerance days.
function payNow(i, budat, next, grace) {
  for (const [day, pct] of dueDate(i).steps) if (!pct || addDays(day, grace) >= budat) return day < next ? pct : null;
}

// Posts one payment to one vendor and clears the items. items: BSIK rows with .pct, the discount in percent.
function pay(ctx, { bukrs, lifnr, budat, blart, hkont, items, zlsch, hbkid, hktid, bktxt, sgtxt }) {
  const { WAERS: local } = companyCode(ctx, bukrs), waers = items[0].WAERS, disc = i => r2((i.SKFBT || i.WRBTR) * (i.pct || 0) / 100);
  const gross = r2(sum(items, i => plus(i) * i.WRBTR)), dmbtr = r2(sum(items, i => plus(i) * i.DMBTR)), skonto = r2(sum(items, i => plus(i) * disc(i))), sknto = r2(sum(items, i => plus(i) * r2(disc(i) * i.DMBTR / i.WRBTR)));
  if (gross <= 0 || dmbtr <= 0) ctx.error('F5', '170', 'No open items were found');
  // Foreign currency: today's rate for the bank, the invoices' rate for the vendor, the rest is a realised exchange difference (T030 KDF).
  const rate = waers === local ? 1 : exchangeRate(ctx, waers, local, budat, true), net = r2(gross - skonto), cash = waers === local ? net : rate ? r2(net * rate) : r2(dmbtr - sknto), kdf = r2(dmbtr - sknto - cash);
  const side = v => v > 0 ? { bschl: '50', shkzg: 'H' } : { bschl: '40', shkzg: 'S' }, lines = [
    { bschl: '25', shkzg: 'S', koart: 'K', lifnr, wrbtr: gross, dmbtr, zfbdt: budat, zlsch, sgtxt, HBKID: hbkid, WSKTO: skonto, SKNTO: sknto },
    { bschl: '50', shkzg: 'H', koart: 'S', hkont, wrbtr: net, dmbtr: cash, zuonr: budat, sgtxt, HBKID: hbkid, HKTID: hktid, VALUT: budat }];
  if (skonto) lines.push({ ...side(skonto), koart: 'S', hkont: account(ctx, bukrs, 'SKE', skonto > 0 ? 'H' : 'S'), ktosl: 'SKE', wrbtr: Math.abs(skonto), dmbtr: Math.abs(sknto), XAUTO: 'X' });
  if (kdf) lines.push({ ...side(kdf), koart: 'S', hkont: account(ctx, bukrs, 'KDF', kdf > 0 ? 'H' : 'S'), ktosl: 'KDF', wrbtr: 0, dmbtr: Math.abs(kdf), XAUTO: 'X' });
  const doc = post(ctx, { bukrs, blart, bldat: budat, budat, waers, kursf: rate || Math.round(dmbtr / gross * 1e5) / 1e5, bktxt, lines });
  clear(ctx, [...items.map(i => itemOf('BSIK', i)), { table: 'BSIK', ...doc, buzei: '001' }], { augbl: doc.belnr, augdt: budat });
  return { ...doc, lifnr, gross, net, cash, skonto, sknto, disc };
}

// Reasons in the exception list (REGUP-POKEN).
const POKEN = { blocked: ['003', 'Item is blocked for payment'], vendor: ['006', 'Account blocked for payment'], unconfirmed: ['033', 'Unconfirmed change to master record'], refused: ['035', 'Change to master data refused'], method: ['007', 'No valid payment method found'], debit: ['061', 'Account has a debit balance'], small: ['', 'Payment amount falls short of the minimum amount'] };
// The IBAN of a German account follows from bank key and account number.
export function iban(banks, bankl, bankn) {
  if (banks !== 'DE' || !/^\d{8}$/.test(bankl || '') || !/^\d{1,10}$/.test(bankn || '')) return '';
  const b = bankl + bankn.padStart(10, '0'); return 'DE' + pad(98n - BigInt(b + '131400') % 97n, 2) + b;
}
// The payment method for cheques of a country (T042Z). It is part of the key of a cheque.
export const chequeMethod = (db, bukrs) => { const m = db.select('T042Z', { LAND1: db.one('T001', { BUKRS: bukrs })?.LAND1, XSCHK: 'X' }, { fields: ['ZLSCH'], order: 'ZLSCH', limit: 1 })[0]; return m?.ZLSCH || ''; };
// The next cheque for a payment: an entry in the cheque register. The number comes from the lot in PCEC, or is the highest one plus one.
export function cheque(ctx, { bukrs, hbkid, hktid, belnr, gjahr, lifnr, waers, amount, budat, laufd, laufi, hkont, manual, chect }) {
  const { db } = ctx, key = { ZBUKR: bukrs, HBKID: hbkid, HKTID: hktid, RZAWE: chequeMethod(db, bukrs) }, a = db.one('LFA1', { LIFNR: lifnr }) || {}, last = db.select('PAYR', key, { order: 'CHECT DESC', limit: 1, fields: ['CHECT'] })[0]?.CHECT || pad(+bukrs * 100, 6), id = { ZBUKR: bukrs, HBKID: hbkid, HKTID: hktid }, lot = db.select('PCEC', id, { order: 'STAPL' }).find(x => chect ? x.CHECF <= chect && chect <= x.CHECT : (x.CHECL || '') < x.CHECT), nr = chect || pad(lot ? (+lot.CHECL || +lot.CHECF - 1) + 1 : +last + 1, 6);
  if (db.one('PAYR', { ...key, CHECT: nr })) ctx.error('FS', '542', `Inconsistency: Check number ${nr} has already been allocated`); if (lot && nr > (lot.CHECL || '')) db.update('PCEC', { ...id, STAPL: lot.STAPL }, { CHECL: nr });
  db.insert('PAYR', { ...key, CHECT: nr, LAUFD: laufd, LAUFI: laufi, LIFNR: lifnr, UBHKT: hkont, VBLNR: belnr, GJAHR: gjahr, ZALDT: budat, WAERS: waers, RWBTR: -amount, PRIDT: manual ? '' : ctx.date, PRITI: manual ? '' : ctx.time, PRIUS: ctx.user, XMANU: manual ? 'X' : '', ZNME1: a.NAME1, ZORT1: a.ORT01, ZPSTL: a.PSTLZ, ZSTRA: a.STRAS, ZLAND: a.LAND1, ZREGI: a.REGIO });
  return nr;
}
// hold: [{ lifnr, belnr }] items that somebody blocked in the proposal before the run went out.
export function F110(ctx, p) {
  need(ctx, p, 'laufi', 'budat', 'nedat', 'bukrs');
  const { db } = ctx, laufd = p.laufd || ctx.date, run = { LAUFD: laufd, LAUFI: p.laufi, XVORL: '' }, payments = [], exceptions = [];
  if (db.select('REGUH', run, { limit: 1 }).length) ctx.error('FZ', '333', `Payment run ${laufd} ${p.laufi} has already been carried out`);
  if (p.nedat <= p.budat) ctx.error('F5', '318', 'Next run is in the past');
  for (const bukrs of [p.bukrs].flat()) {
    const t001 = companyCode(ctx, bukrs), t042 = db.one('T042', { BUKRS: bukrs }), zbukr = t042?.ZBUKR || bukrs, payer = t042 && db.one('T042B', { ZBUKR: zbukr });
    if (!payer || zbukr !== bukrs) ctx.error('F5', '120', `Company code ${bukrs} is not set up for the payment transaction`);
    const groups = new Map(), banks = new Map(), bankOf = (id, z) => banks.get(id + z) || banks.set(id + z, houseBank(ctx, bukrs, id, z)).get(id + z);
    for (const light of db.select('BSIK', { BUKRS: bukrs, ...(p.lifnr && { LIFNR: p.lifnr }), BUDAT: { op: '<=', v: p.budat }, UMSKZ: '' }, { order: 'LIFNR, GJAHR, BELNR, BUZEI', fields: ['LIFNR', 'GJAHR', 'BELNR', 'BUZEI', 'SHKZG', 'REBZG', 'ZFBDT', 'ZBD1T', 'ZBD2T', 'ZBD3T', 'ZBD1P', 'ZBD2P'] })) {
      const pct = payNow(light, p.budat, p.nedat, +t042.TOLTG || 0); if (pct === null) continue;
      const i = openItem(db, 'BSIK', { bukrs, belnr: light.BELNR, gjahr: light.GJAHR, buzei: light.BUZEI }); i.pct = pct; if (!groups.has(i.LIFNR)) groups.set(i.LIFNR, []); groups.get(i.LIFNR).push(i);
    }
    for (const [lifnr, due] of groups) {
      const a = db.one('LFA1', { LIFNR: lifnr }), b = db.one('LFB1', { LIFNR: lifnr, BUKRS: bukrs }), left = [], skip = (items, why) => items.forEach(i => { left.push([i, POKEN[why]]); exceptions.push({ bukrs, lifnr, belnr: i.BELNR, gjahr: i.GJAHR, buzei: i.BUZEI, reason: POKEN[why][1] }); });
      const base = (vblnr, x) => ({ ...run, ZBUKR: zbukr, LIFNR: lifnr, KUNNR: '', EMPFG: '', VBLNR: vblnr, ...x });
      // Every row is written twice: for the proposal (XVORL X, with a temporary payment number) and for the real run.
      const save = (table, row) => { for (const XVORL of ['X', '']) db.insert(table, { ...row, XVORL, VBLNR: XVORL && row.VBLNR ? 'F110' + pad(payments.length + 1, 6) : row.VBLNR }); };
      const regup = (vblnr, i, x) => { const row = base(vblnr, { BUKRS: bukrs, BELNR: i.BELNR, GJAHR: i.GJAHR, BUZEI: i.BUZEI, KOART: 'K', ZWELS: b.ZWELS, ZBDXP: i.pct }); for (const f in i) if (db.table('REGUP').byName[f] && row[f] === undefined) row[f] = i[f]; save('REGUP', { ...row, ...x }); };
      if (b.ZAHLS || b.SPERR || a.SPERR || a.SPERZ) skip(due, 'vendor');
      else if (a.CONFS || b.CONFS) skip(due, [a.CONFS, b.CONFS].includes('2') ? 'refused' : 'unconfirmed'); // dual control: FK08
      else {
        const held = new Set((p.hold || []).map(x => x.belnr)); for (const i of due) if (held.has(i.BELNR)) i.ZLSPR ||= 'A';
        skip(due.filter(i => i.ZLSPR), 'blocked');
        const free = Map.groupBy(due.filter(i => !i.ZLSPR), i => i.WAERS + '|' + (i.ZLSCH || b.ZWELS[0] || ''));
        for (const [k, items] of free) {
          const [waers, first] = k.split('|'), total = r2(sum(items, i => plus(i) * i.DMBTR)), after = r2(sum(items, i => plus(i) * (i.WRBTR - r2((i.SKFBT || i.WRBTR) * (i.pct || 0) / 100)))); // credit memos can leave less than the discount
          if (total <= 0 || after <= 0) { skip(items, 'debit'); continue; }
          const partner = db.one('LFBK', { LIFNR: lifnr }), z = [...new Set(items.some(i => i.ZLSCH) ? [first] : b.ZWELS)].find(m => method(db, t001, zbukr, m, { waers, total, land1: a.LAND1, partner }));
          if (!z) { skip(items, 'method'); continue; } if (total < payer.MINDH) { skip(items, 'small'); continue; }
          const bank = bankOf(b.HBKID, z), t042z = db.one('T042Z', { LAND1: t001.LAND1, ZLSCH: z }), text = `${laufd}-${p.laufi}`;
          const d = pay(ctx, { bukrs, lifnr, budat: p.budat, blart: t042z.BLART || 'ZP', hkont: bank.out, items, zlsch: z, hbkid: bank.HBKID, hktid: bank.HKTID, bktxt: text });
          // Outgoing payments carry a minus sign in REGUH.
          save('REGUH', base(d.belnr, { WAERS: waers, SRTGB: '', ABSBU: bukrs, NAME1: a.NAME1, ORT01: a.ORT01, PSTLZ: a.PSTLZ, STRAS: a.STRAS, LAND1: a.LAND1, ZNME1: a.NAME1, ZORT1: a.ORT01, ZPSTL: a.PSTLZ, ZSTRA: a.STRAS, ZLAND: a.LAND1, ZREGI: a.REGIO, ZSPRA: a.SPRAS,
            ZBNKS: partner?.BANKS, ZBNKL: partner?.BANKL, ZBNKN: partner?.BANKN, ZBKON: partner?.BKONT, BVTYP: partner?.BVTYP, KOINH: partner?.KOINH, ZALDT: p.budat, VALUT: p.budat, RZAWE: z, HBKID: bank.HBKID, HKTID: bank.HKTID, UBNKS: bank.t012.BANKS, UBNKL: bank.t012.BANKL, UBKNT: bank.BANKN, UBKON: bank.BKONT, UBHKT: bank.out, ZIBAN: iban(partner?.BANKS, partner?.BANKL, partner?.BANKN), UIBAN: iban(bank.t012.BANKS, bank.t012.BANKL, bank.BANKN),
            RBETR: -d.cash, RWBTR: -d.net, RSKON: -d.sknto, RWSKT: -d.skonto, RPOST: items.length, AUSFD: ctx.date, SAKNR: b.AKONT, HKONT: b.AKONT }));
          for (const i of items) regup(d.belnr, i, { WSKTO: d.disc(i), SKNTO: r2(d.disc(i) * i.DMBTR / i.WRBTR), ZLSCH: z, HBKID: bank.HBKID });
          const chect = t042z.XSCHK ? cheque(ctx, { bukrs: zbukr, hbkid: bank.HBKID, hktid: bank.HKTID, belnr: d.belnr, gjahr: d.gjahr, lifnr, waers, amount: d.net, budat: p.budat, laufd, laufi: p.laufi, hkont: bank.out }) : undefined;
          payments.push({ bukrs, belnr: d.belnr, gjahr: d.gjahr, lifnr, waers, amount: d.net, discount: d.skonto, items: items.length, ...(chect && { chect }) });
        }
      }
      if (left.length) {
        save('REGUH', base('', { WAERS: left[0][0].WAERS, ABSBU: bukrs, NAME1: a.NAME1, ORT01: a.ORT01, LAND1: a.LAND1, ZNME1: a.NAME1, ZLAND: a.LAND1, RPOST: left.length, XAEND: left.some(([i]) => p.hold?.some(x => x.belnr === i.BELNR)) ? 'X' : '' }));
        for (const [i, [poken]] of left) regup('', i, { POKEN: poken });
      }
    }
  }
  return { laufd, laufi: p.laufi, payments, exceptions };
}
// Is a payment method (T042Z country, T042E company) usable for this payment?
function method(db, t001, zbukr, m, { waers, total, land1, partner }) {
  const z = db.one('T042Z', { LAND1: t001.LAND1, ZLSCH: m }), e = db.one('T042E', { ZBUKR: zbukr, ZLSCH: m });
  return z && e && !z.XEINZ && (waers === t001.WAERS || e.XFWAE) && (land1 === t001.LAND1 || e.XAUSL) && (!z.XBKKT || partner) && total >= e.VONBT && (!+e.BISBT || total <= e.BISBT);
}

// Open vendor items named by document and line.
function chosen(ctx, p) {
  need(ctx, p, 'bukrs', 'lifnr', 'budat', 'items');
  return p.items.map(i => {
    const r = openItem(ctx.db, 'BSIK', { bukrs: p.bukrs, belnr: i.belnr, gjahr: i.gjahr, buzei: i.buzei || '001' });
    if (!r || r.LIFNR !== p.lifnr) ctx.error('F5', '059', 'No items with the requested properties found');
    if (r.BUDAT > p.budat) ctx.error('F5', '362', `Posting date must not be smaller than ${r.BUDAT}`);
    return r;
  });
}
function F53(ctx, p) {
  const items = chosen(ctx, p), b = ctx.db.one('LFB1', { LIFNR: p.lifnr, BUKRS: p.bukrs });
  if (new Set(items.map(i => i.WAERS)).size > 1) ctx.error('00', '398', 'Pay items of different currencies separately');
  for (const i of items) {
    if (i.BSTAT === 'S') ctx.error('F5', '059', 'No items with the requested properties found');
    if (i.ZLSPR && ctx.db.one('T008', { ZAHLS: i.ZLSPR })?.XOZSP) ctx.error('FZ', '503', 'Item is blocked for payment');
    i.pct = dueDate(i).steps.find(([d, pct]) => !pct || d >= p.budat)[1];
  }
  const bank = p.hkont ? null : houseBank(ctx, p.bukrs, b.HBKID, p.zlsch), d = pay(ctx, { bukrs: p.bukrs, lifnr: p.lifnr, budat: p.budat, blart: 'KZ', hkont: p.hkont || bank.out, items, hbkid: bank?.HBKID, hktid: bank?.HKTID, zlsch: p.zlsch, bktxt: p.text, sgtxt: p.text });
  return { bukrs: d.bukrs, belnr: d.belnr, gjahr: d.gjahr, amount: d.net, discount: d.skonto };
}

// Clears vendor items against each other, usually a credit memo against an invoice. If they don't cancel out, residual: true posts the rest as a new item.
function F44(ctx, p) {
  const items = chosen(ctx, p); if (items.length < 2) ctx.error('F5', '260', 'There are no items active');
  if (new Set(items.map(i => i.WAERS)).size > 1) ctx.error('00', '398', 'Clear items of different currencies separately');
  const dmbtr = r2(sum(items, i => plus(i) * i.DMBTR)), wrbtr = r2(sum(items, i => plus(i) * i.WRBTR)), list = items.map(i => itemOf('BSIK', i));
  if (!dmbtr && !wrbtr) { const d = clearingDoc(ctx, { bukrs: p.bukrs, budat: p.budat }); clear(ctx, list, { augbl: d.belnr, augdt: p.budat }); return d; }
  if (!p.residual || dmbtr * wrbtr <= 0) ctx.error('F5', '263', 'The difference is too large for clearing');
  const owe = dmbtr > 0, main = items.filter(i => i.SHKZG === (owe ? 'H' : 'S')).sort((a, b) => b.DMBTR - a.DMBTR)[0], amount = { wrbtr: Math.abs(wrbtr), dmbtr: Math.abs(dmbtr) };
  const d = post(ctx, { bukrs: p.bukrs, blart: 'AB', bldat: p.budat, budat: p.budat, waers: main.WAERS, kursf: Math.round(dmbtr / wrbtr * 1e5) / 1e5, lines: [
    { bschl: owe ? '27' : '37', shkzg: owe ? 'S' : 'H', koart: 'K', lifnr: p.lifnr, ...amount },
    { bschl: owe ? '37' : '27', shkzg: owe ? 'H' : 'S', koart: 'K', lifnr: p.lifnr, ...amount, zuonr: main.ZUONR, zterm: main.ZTERM, zfbdt: main.ZFBDT, zbd1t: main.ZBD1T, zbd2t: main.ZBD2T, zbd3t: main.ZBD3T, zbd1p: main.ZBD1P, zbd2p: main.ZBD2P, zlspr: main.ZLSPR, zlsch: main.ZLSCH, rebzg: main.BELNR, rebzj: main.GJAHR, rebzz: main.BUZEI }] });
  clear(ctx, [...list, { table: 'BSIK', ...d, buzei: '001' }], { augbl: d.belnr, augdt: p.budat });
  return { ...d, residual: amount.wrbtr };
}

// Automatic clearing: open items of an account with the same assignment and currency that add up to zero. Each group gets its own clearing document without lines, as in SAP.
// hkont: one account or several. If left out: GR/IR, consignment and the clearing accounts for freight, customs and insurance, as set up for these companies. koart K or D clears vendors or customers instead, per account.
export function F13(ctx, p) {
  need(ctx, p, 'bukrs', 'budat');
  const { WAERS: local } = companyCode(ctx, p.bukrs), P = PARTNER[p.koart], table = P?.open || 'BSIS', where = { BUKRS: p.bukrs, BUDAT: { op: '<=', v: p.budat } }, f = P ? P.field : 'HKONT'; let documents = 0, cleared = 0;
  const every = () => [account(ctx, p.bukrs, 'WRX'), ...new Set(ctx.db.select('T030', { KTOPL: companyCode(ctx, p.bukrs).KTOPL, KTOSL: ['KON', 'FR1', 'FR2', 'FR3', 'FR4'] }, { order: 'KONTS' }).map(x => x.KONTS))].filter(h => ctx.db.one('SKB1', { BUKRS: p.bukrs, SAKNR: h })?.XOPVW);
  // The run takes its time: about three documents per second.
  const start = +ctx.time.slice(0, 2) * 3600 + +ctx.time.slice(2, 4) * 60 + +ctx.time.slice(4), clock = n => { const s = Math.min(86399, start + Math.floor(n / 3)); return pad(Math.floor(s / 3600), 2) + pad(Math.floor(s / 60) % 60, 2) + pad(s % 60, 2); };
  for (const hkont of P ? [''] : p.hkont ? [p.hkont].flat() : every()) {
    const skb1 = P ? {} : ctx.db.one('SKB1', { BUKRS: p.bukrs, SAKNR: hkont }) || {}, own = skb1.XSALH === 'X'; // own: the account is kept and cleared in local currency only
    if (!P && !skb1.XOPVW) ctx.error('F5', '338', `Account ${hkont} is invalid since no open item management`);
    const open = ctx.db.select(table, { ...where, ...(P ? { UMSKZ: '' } : { HKONT: hkont }) }, { fields: ['BUKRS', 'BELNR', 'GJAHR', 'BUZEI', 'ZUONR', 'WAERS', 'SHKZG', 'DMBTR', 'WRBTR', f, ...(P ? ['ZLSPR'] : [])], order: 'ZUONR' });
    for (const items of Map.groupBy(open.filter(i => !i.ZLSPR), i => i[f] + '|' + i.ZUONR + '|' + (own ? '' : i.WAERS)).values()) {
      if (!items[0].ZUONR || items.length < 2 || r2(sum(items, i => plus(i) * i.DMBTR)) || (!own && items[0].WAERS !== local && r2(sum(items, i => plus(i) * i.WRBTR)))) continue;
      const d = clearingDoc(ctx, { bukrs: p.bukrs, budat: p.budat, cputm: clock(documents) }); clear(ctx, items.map(i => itemOf(table, i)), { augbl: d.belnr, augdt: p.budat }); documents++; cleared += items.length;
    }
  }
  return { documents, cleared };
}

// Bank statement: the bank has carried out our payments. One document per payment moves it from payments under way to the bank account.
function FF5(ctx, p) {
  need(ctx, p, 'bukrs', 'budat');
  const banks = ctx.db.select('T012', { BUKRS: p.bukrs }), documents = [];
  for (const { out, bank } of (banks.length ? banks : [{}]).flatMap(b => { const h = houseBank(ctx, p.bukrs, b.HBKID); return h.all.map(out => ({ out, bank: h.bank })); })) for (const i of ctx.db.select('BSIS', { BUKRS: p.bukrs, HKONT: out, XOPVW: 'X', BUDAT: { op: '<=', v: p.budat } }, { order: 'GJAHR, BELNR, BUZEI' })) {
    const amount = { wrbtr: i.WRBTR, dmbtr: i.DMBTR }, credit = i.SHKZG === 'H';
    const d = post(ctx, { bukrs: p.bukrs, blart: 'SA', bldat: p.budat, budat: p.budat, waers: i.WAERS, kursf: Math.round(i.DMBTR / i.WRBTR * 1e5) / 1e5, xblnr: i.BELNR, bktxt: 'Bank statement', lines: [
      { bschl: credit ? '40' : '50', shkzg: credit ? 'S' : 'H', hkont: out, ...amount, zuonr: i.ZUONR, VALUT: p.budat }, { bschl: credit ? '50' : '40', shkzg: credit ? 'H' : 'S', hkont: bank, ...amount, VALUT: p.budat }] });
    clear(ctx, [itemOf('BSIS', i), { table: 'BSIS', ...d, buzei: '001' }], { augbl: d.belnr, augdt: p.budat }); documents.push(d.belnr);
  }
  return { documents };
}

// Change a document. Line fields need buzei, header fields don't.
export const FB02_LINE = { zlspr: 'ZLSPR', zlsch: 'ZLSCH', zfbdt: 'ZFBDT', zterm: 'ZTERM', zbd1t: 'ZBD1T', zbd2t: 'ZBD2T', zbd3t: 'ZBD3T', zbd1p: 'ZBD1P', zbd2p: 'ZBD2P', sgtxt: 'SGTXT', zuonr: 'ZUONR' }, FB02_HEAD = { xblnr: 'XBLNR', bktxt: 'BKTXT' };
function FB02(ctx, p) {
  need(ctx, p, 'bukrs', 'belnr', 'gjahr');
  const pick = map => Object.fromEntries(Object.entries(map).filter(([k]) => p[k] !== undefined).map(([k, f]) => [f, p[k]])), line = pick(FB02_LINE), head = pick(FB02_HEAD), key = { bukrs: p.bukrs, belnr: p.belnr, gjahr: p.gjahr };
  if (line.ZLSPR && !ctx.db.one('T008', { ZAHLS: line.ZLSPR })) ctx.error('FZ', '024', `Block key ${line.ZLSPR} is not defined; correct entry`);
  if (Object.keys(line).length) { need(ctx, p, 'buzei'); changeDocument(ctx, { ...key, buzei: p.buzei }, line); }
  if (Object.keys(head).length) changeDocument(ctx, key, head);
  if (!ctx.changes.length) ctx.error('F5', '303', 'No changes were made');
  return key;
}

// The log of changes to settings (DBTABLOG): who changed which row of a table, and when. SAP keeps the old content in LOGDATA, a packed field that is not in our tables.
export function tableLog(ctx, table, rows, optype = 'U') {
  const { db } = ctx, t = db.table(table), at = { LOGDATE: ctx.date, LOGTIME: ctx.time }; let n = db.count('DBTABLOG', at);
  for (const r of rows) db.insert('DBTABLOG', { ...at, LOGID: pad(++n, 18), TABNAME: table, LOGKEY: t.keys.map(k => String(k === 'MANDT' ? db.mandt : r[k]).padEnd(t.byName[k].len)).join('').trimEnd(), HOSTNAME: 'sapprd01', USERNAME: ctx.user, TCODE: ctx.tcode, PROGNAME: 'SAPL0F00', OPTYPE: optype, VERSNO: '1', LANGUAGE: 'E', DATALN: t.fields.reduce((s, f) => s + f.len, 0) });
}
// Opens posting periods, first interval (from, to) and optionally the second one for special periods (from2, to2), for every account type of the company's variant, or only for those in mkoar ('+' all accounts, S, K, D, A, M). SAP logs this in DBTABLOG, not in change documents.
function OB52(ctx, p) {
  need(ctx, p, 'bukrs', 'from', 'to');
  if (![p.from, p.to].every(x => /^\d{4}0(0[1-9]|1[0-6])$/.test(x)) || p.from > p.to) ctx.error('F5', '275', `For the ${companyCode(ctx, p.bukrs).PERIV} fiscal year variant, no period is defined for ${p.from} to ${p.to}`);
  const second = p.from2 && { FRYE2: p.from2.slice(0, 4), FRPE2: p.from2.slice(4), TOYE2: p.to2.slice(0, 4), TOPE2: p.to2.slice(4) };
  const at = { RRCTY: '0', BUKRS: companyCode(ctx, p.bukrs).OPVAR || p.bukrs, ...(p.mkoar && { MKOAR: [p.mkoar].flat() }) }, set = { FRYE1: p.from.slice(0, 4), FRPE1: p.from.slice(4), TOYE1: p.to.slice(0, 4), TOPE1: p.to.slice(4), ...second };
  const was = ctx.db.select('T001B', at, { order: 'MKOAR' }); if (!was.length) ctx.error('SV', '004', 'No entries found that match selection criteria');
  ctx.db.update('T001B', at, set); tableLog(ctx, 'T001B', was.filter(r => Object.keys(set).some(f => +r[f] !== +set[f])));
  return { rows: was.length };
}
// Moves the current materials management period (MARV) to the next one. Only one step at a time, as in SAP. For the period that is already current nothing happens.
function MMPV(ctx, p) {
  need(ctx, p, 'bukrs', 'gjahr', 'monat'); companyCode(ctx, p.bukrs);
  const monat = pad(p.monat, 2), gjahr = String(p.gjahr), old = ctx.db.one('MARV', { BUKRS: p.bukrs }), who = { AENAM: ctx.user, LAEDA: ctx.date, UZEIT: ctx.time }, index = (y, m) => y * 12 + +m;
  if (!(+monat >= 1 && +monat <= 12)) ctx.error('F5', '275', `For the V3 fiscal year variant, no period is defined for ${p.monat}`);
  const before = index(gjahr, monat) - 2, set = { LFGJA: gjahr, LFMON: monat, VMGJA: Math.floor(before / 12), VMMON: before % 12 + 1, VJGJA: gjahr - 1, VJMON: 12 };
  if (old && index(gjahr, monat) === index(old.LFGJA, old.LFMON)) return { bukrs: p.bukrs, gjahr, monat, moved: false };
  if (!old) ctx.db.insert('MARV', { BUKRS: p.bukrs, ...set, ...who });
  else if (index(gjahr, monat) !== index(old.LFGJA, old.LFMON) + 1) ctx.error('M7', '053', `Posting only possible in periods ${old.LFGJA}/${old.LFMON} and ${old.VMGJA}/${old.VMMON} in company code ${p.bukrs}`);
  else ctx.db.update('MARV', { BUKRS: p.bukrs }, { ...set, ...who });
  return { bukrs: p.bukrs, gjahr, monat, moved: true };
}

// Vendor master. Fields are given per table, names in capitals or small letters:
// FK01 { ktokk, lfa1:{ name1, land1, ... }, lfb1:[{ bukrs, akont, zterm, ... }], lfm1:[{ ekorg, waers, ... }], lfbk:[{ banks, bankl, bankn, ... }] }
// FK02 { lifnr, bukrs, ekorg, lfa1:{}, lfb1:{}, lfm1:{}, bank:{ old:{ banks, bankl, bankn }, new:{ banks, bankl, bankn, ... } } }. Bank without old adds, without new deletes. A table row that does not exist yet is created.
const upper = o => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k.toUpperCase(), v])), list = x => [x || []].flat().map(upper), low = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k.toLowerCase(), v]));
const match = a => ({ ...(a.NAME1 !== undefined && { MCOD1: a.NAME1.toUpperCase().slice(0, 25) }), ...(a.NAME2 !== undefined && { MCOD2: a.NAME2.toUpperCase().slice(0, 25) }), ...(a.ORT01 !== undefined && { MCOD3: a.ORT01.toUpperCase().slice(0, 25) }) });
function logRow(ctx, lifnr, table, row, ind) { const t = ctx.db.table(table); ctx.changeDoc('KRED', lifnr, [{ tab: table, key: t.keys.map(k => String(k === 'MANDT' ? ctx.db.mandt : row[k]).padEnd(t.byName[k].len)).join('').trimEnd(), field: 'KEY', old: '', new: '', ind }]); }
function create(ctx, lifnr, table, row) {
  const { db } = ctx, by = { ERDAT: ctx.date, ERNAM: ctx.user }; row = { ...(table === 'LFBK' ? {} : by), ...row, LIFNR: lifnr };
  if (table === 'LFB1') {
    companyCode(ctx, row.BUKRS); if (db.one('LFB1', { LIFNR: lifnr, BUKRS: row.BUKRS })) ctx.error('F2', '162', `Vendor ${lifnr} already exists for company code ${row.BUKRS}`);
    if (db.one('SKB1', { BUKRS: row.BUKRS, SAKNR: row.AKONT })?.MITKZ !== 'K') ctx.error('F2', '068', `Account ${row.AKONT} is an invalid reconciliation account in company code ${row.BUKRS}`);
  }
  if (table === 'LFM1' && db.one('LFM1', { LIFNR: lifnr, EKORG: row.EKORG })) ctx.error('F2', '166', `Vendor ${lifnr} already exists for purchasing organization ${row.EKORG}`);
  if (table === 'LFBK') { if (!row.BANKS) ctx.error('F2', '126', 'Enter bank country'); if (!row.BANKL) ctx.error('F2', '098', 'Complete bank key field'); if (!row.BANKN) ctx.error('F2', '099', 'Complete bank account number field'); if (db.one('LFBK', { LIFNR: lifnr, BANKS: row.BANKS, BANKL: row.BANKL, BANKN: row.BANKN })) ctx.error('F2', '049', 'Bank details have been duplicated'); }
  db.insert(table, row); logRow(ctx, lifnr, table, row, 'I'); if (table === 'LFA1' && row.ADRNR) ctx.newAddress(row.ADRNR);
}
function FK01(ctx, p) {
  const { db } = ctx, a = upper(p.lfa1), ktokk = p.ktokk || a.KTOKK, group = db.one('T077K', { KTOKK: ktokk || '' }); if (!group) ctx.error('F2', '002', `Account group ${ktokk} does not exist`);
  need(ctx, low(a), 'name1', 'land1');
  const lifnr = p.lifnr || ctx.number('KREDITOR', group.NUMKR || '01'); if (db.one('LFA1', { LIFNR: lifnr })) ctx.error('F2', '161', `Vendor ${lifnr} already exists`);
  create(ctx, lifnr, 'LFA1', { SPRAS: 'E', SORTL: a.NAME1.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10), ...match(a), ...a, KTOKK: ktokk });
  for (const r of list(p.lfb1)) create(ctx, lifnr, 'LFB1', r); for (const r of list(p.lfm1)) create(ctx, lifnr, 'LFM1', r); for (const r of list(p.lfbk)) create(ctx, lifnr, 'LFBK', r);
  for (const f of hooks.vendor) f(ctx, lifnr, true); return { lifnr };
}
function FK02(ctx, p) {
  need(ctx, p, 'lifnr'); const { db } = ctx, { lifnr } = p; if (!db.one('LFA1', { LIFNR: lifnr })) ctx.error('F2', '163', `Vendor ${lifnr} has not been created`);
  const a = upper(p.lfa1); ctx.adrc = p.adrc; /* what the address has beyond LFA1, such as a longer name */ if (p.lfa1) ctx.updateLogged('KRED', lifnr, 'LFA1', { LIFNR: lifnr }, { ...a, ...match(a) });
  for (const [t, f, v] of [['LFB1', 'BUKRS', p.bukrs], ['LFM1', 'EKORG', p.ekorg]]) {
    const row = p[t.toLowerCase()]; if (!row) continue; need(ctx, p, f.toLowerCase()); const set = upper(row), key = { LIFNR: lifnr, [f]: v };
    if (set.AKONT && db.one('SKB1', { BUKRS: v, SAKNR: set.AKONT })?.MITKZ !== 'K') ctx.error('F2', '068', `Account ${set.AKONT} is an invalid reconciliation account in company code ${v}`);
    if (db.one(t, key)) ctx.updateLogged('KRED', lifnr, t, key, set); else create(ctx, lifnr, t, { ...set, [f]: v });
  }
  if (p.bank) {
    const from = p.bank.old && upper(p.bank.old), to = p.bank.new && upper(p.bank.new), key = r => ({ LIFNR: lifnr, BANKS: r.BANKS, BANKL: r.BANKL, BANKN: r.BANKN }), row = from && (db.one('LFBK', key(from)) || ctx.error('F2', '009', 'Bank details do not exist'));
    if (row && to && ['BANKS', 'BANKL', 'BANKN'].every(k => (to[k] ?? row[k]) === row[k])) ctx.updateLogged('KRED', lifnr, 'LFBK', key(row), to);
    else { if (row) { db.delete('LFBK', key(row)); logRow(ctx, lifnr, 'LFBK', row, 'D'); } if (to) create(ctx, lifnr, 'LFBK', { ...row, ...to }); } // the account number is part of the key: delete and insert
  }
  for (const f of hooks.vendor) f(ctx, lifnr, false); return { lifnr, changed: ctx.changes.length > 0 };
}
// Block or unblock: posting block (sperr) for all companies or for one, payment block (zahls) for one company, purchasing block (sperm) for all or one purchasing organisation.
function FK05(ctx, p) {
  const set = {}; if (p.bukrs) { if (p.sperr !== undefined) set.SPERR = p.sperr; if (p.zahls !== undefined) set.ZAHLS = p.zahls; } else if (p.zahls !== undefined) need(ctx, p, 'bukrs');
  const lfa1 = { ...(!p.bukrs && p.sperr !== undefined && { SPERR: p.sperr }), ...(!p.ekorg && p.sperm !== undefined && { SPERM: p.sperm }) };
  return FK02(ctx, { lifnr: p.lifnr, bukrs: p.bukrs, ekorg: p.ekorg, ...(Object.keys(lfa1).length && { lfa1 }), ...(Object.keys(set).length && { lfb1: set }), ...(p.ekorg && p.sperm !== undefined && { lfm1: { SPERM: p.sperm } }) });
}

export default { SARA,
  FB60: (ctx, p) => vendorInvoice(ctx, p, false), FB65: (ctx, p) => vendorInvoice(ctx, p, true), FB50, FB08, FB02, F110, 'F-53': F53, 'F-44': F44, 'F.13': F13, FF_5: FF5, OB52, MMPV, FK01, FK02, FK05,
  // gjahr is the new year, as on SAP's screen ("carry forward to fiscal year").
  'F.16': (ctx, p) => (need(ctx, p, 'bukrs', 'gjahr'), carryForwardGl(ctx, p.bukrs, String(p.gjahr))), 'F.07': (ctx, p) => (need(ctx, p, 'bukrs', 'gjahr'), companyCode(ctx, p.bukrs), carryForwardVendors(ctx, p.bukrs, String(p.gjahr))),
};
