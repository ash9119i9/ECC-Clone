// Everyday postings in finance: general entries, payments with a cheque, money back to a customer, several receipts at once, parked documents and cheque numbers.
import { r2, sum } from '../../core/util.js';
import fi, { cheque, houseBank } from '../../modules/fi.js';
import finance, { clearing, FB01 } from '../finance/post.js';
import { handlers as money } from '../sales/receivables.js';
import { credit, get, tx } from '../sales/document.js';
import { keyOf, need } from './kit.js';
import { hooks } from '../../modules/fi-post.js';

// F-02: a general entry { bukrs, budat, bldat, xblnr, text, items: [{ hkont or lifnr or kunnr, shkzg, wrbtr, kostl, zuonr, sgtxt }] } -> { bukrs, belnr, gjahr }
const F02 = (ctx, p) => { const [d] = FB01(ctx, { blart: 'SA', ...p }).documents; return { bukrs: d.bukrs, belnr: d.belnr, gjahr: d.gjahr }; };
const kkber = kunnr => ({ KUNNR: kunnr, KKBER: '1000' }), owes = i => i.SHKZG === 'S' ? 1 : -1;
// Items of customers leave the credit account, or come onto it, when they are cleared against something else.
const settle = tx((ctx, p) => {
  for (const i of p.items || []) if (i.table === 'BSID') { const r = ctx.db.select('BSID', { BUKRS: p.bukrs, BELNR: i.belnr, GJAHR: i.gjahr, BUZEI: i.buzei || '001' }, { limit: 1 })[0]; if (r && ['1000', '2000'].includes(p.bukrs)) credit(ctx, get(ctx.db, 'KNKK', kkber(r.KUNNR), 'KNKLI')?.KNKLI, r.UMSKZ ? 'ssobl' : 'skfor', -owes(r) * r.DMBTR); }
  return clearing(ctx, p);
});
// F-31: { bukrs, kunnr, budat, items: [{ belnr, gjahr, buzei }], text, xblnr } pays credit memos or overpaid money back to a customer.
function F31(ctx, p) {
  need(ctx, p, 'bukrs', 'kunnr', 'budat', 'items'); const { db } = ctx, rows = p.items.map(i => db.select('BSID', { BUKRS: p.bukrs, BELNR: i.belnr, GJAHR: i.gjahr, BUZEI: i.buzei || '001' }, { limit: 1 })[0]);
  if (rows.some(r => !r || r.KUNNR !== p.kunnr)) ctx.error('F5', '189', `No changes saved - line item ${p.items[rows.findIndex(r => !r || r.KUNNR !== p.kunnr)].buzei || '001'} was cleared in the meantime`);
  const w = r2(-sum(rows, r => owes(r) * r.WRBTR)), bank = houseBank(ctx, p.bukrs, undefined, p.zlsch || 'T'); if (!(w > 0)) ctx.error('F5', '263', 'The difference is too large for clearing');
  return { ...settle(ctx, { ...p, auglv: 'AUSGZAHL', blart: 'DZ', items: p.items.map(i => ({ ...i, table: 'BSID' })), lines: [{ hkont: p.hkont || bank.out, shkzg: 'H', wrbtr: w, zuonr: p.xblnr, HBKID: bank.HBKID, HKTID: bank.HKTID, VALUT: p.budat }] }), amount: w };
}
// F-26: { bukrs, budat, payments: [{ kunnr, amount, xblnr, items }] } several receipts entered one after another on one screen. Each gets its own document.
const F26 = (ctx, p) => { need(ctx, p, 'bukrs', 'budat', 'payments'); return { documents: p.payments.map(x => money['F-28'](ctx, { bukrs: p.bukrs, budat: p.budat, bldat: p.bldat, ...x })) }; };
// F-58: as F-53, and the cheque is printed at once.
const F58 = (ctx, p) => { const k = [ctx.db.one('LFA1', { LIFNR: p.lifnr })?.CONFS, ctx.db.one('LFB1', { LIFNR: p.lifnr, BUKRS: p.bukrs })?.CONFS]; if (k.includes('2')) ctx.error('FZ', '535', 'Change to master data refused'); if (k.includes('1')) ctx.error('FZ', '533', 'Unconfirmed change to master record'); const d = fi['F-53'](ctx, { ...p, zlsch: p.zlsch || 'C' }); return { ...d, chect: finance.FBZ5(ctx, d).chect }; };

// FBV2: { bukrs, belnr, gjahr, xblnr, bktxt, bldat, budat, items: [{ buzei, hkont, kostl, sgtxt, wrbtr (general ledger documents only, on every line) }] } changes a parked document, { delete: true } throws it away. The number stays used.
function FBV2(ctx, p) {
  need(ctx, p, 'bukrs', 'belnr', 'gjahr'); const { db } = ctx, id = { BUKRS: p.bukrs, BELNR: p.belnr, GJAHR: p.gjahr }, key = { AUSBK: p.bukrs, BELNR: p.belnr, GJAHR: p.gjahr }, text = `${p.belnr} ${p.bukrs} ${p.gjahr}`, h = db.one('VBKPF', { ...key, BUKRS: p.bukrs }) || ctx.error('FP', '076', `Parked document ${text} does not exist`), object = db.mandt + p.bukrs + p.belnr + p.gjahr;
  if (h.AWTYP === 'RMRP') ctx.error('FP', '082', 'Doc.contains materials/purch.orders items (only to be processed in MM)');
  if (p.delete) { for (const t of ['VBKPF', 'VBSEGK', 'VBSEGS']) { for (const r of db.select(t, key)) ctx.changeDoc('BELEGV', object, [{ tab: t, key: keyOf(db, t, r), field: 'KEY', ind: 'D' }]); db.delete(t, key); } db.update('BKPF', id, { BSTAT: 'Z' }); for (const f of hooks.parkedEnd) f(ctx, key, 'DELETED'); return { ...p, deleted: true }; }
  const set = Object.fromEntries(['xblnr', 'bktxt', 'bldat', 'budat'].filter(f => p[f] !== undefined).map(f => [f.toUpperCase(), p[f]])); if (set.BUDAT) { const f = ctx.fiscal(p.bukrs, set.BUDAT); if (f.gjahr !== p.gjahr) ctx.error('FP', '041', 'Changing of document number or fiscal year not possible here'); set.MONAT = f.monat; }
  if (Object.keys(set).length) { ctx.updateLogged('BELEGV', object, 'VBKPF', { ...key, BUKRS: p.bukrs }, set); db.update('BKPF', id, set); }
  for (const i of p.items || []) { const k = { ...key, BZKEY: i.buzei }, at = db.one('VBSEGS', k); if (!at) ctx.error('FP', '080', `No input VBSEGS ${text} ${i.buzei}`); ctx.updateLogged('BELEGV', object, 'VBSEGS', k, { ...(i.hkont && { SAKNR: i.hkont }), ...(i.kostl && { KOSTL: i.kostl }), ...(i.sgtxt && { SGTXT: i.sgtxt }), ...(i.wrbtr && { WRBTR: i.wrbtr, DMBTR: r2(i.wrbtr * (+h.KURSF || 1)) }) }); }
  if (!ctx.changes.length) ctx.error('FP', '089', 'Document not parked since no changes carried out'); for (const f of hooks.parked) f(ctx, key, true); return { bukrs: p.bukrs, belnr: p.belnr, gjahr: p.gjahr };
}
const FB09 = (ctx, p) => (need(ctx, p, 'bukrs', 'belnr', 'gjahr', 'buzei'), fi.FB02(ctx, { ...p, xblnr: undefined, bktxt: undefined }));

// FCH4: { bukrs, chect, voidr } the paper that came out of the printer has another number than the register: the next number of the lot is given to the payment and the old one is void.
function FCH4(ctx, p) {
  need(ctx, p, 'bukrs', 'chect', 'voidr'); const { db } = ctx, old = db.select('PAYR', { ZBUKR: p.bukrs, CHECT: p.chect }, { limit: 1 })[0]; if (!old) ctx.error('FS', '562', 'Restart number is not in the check file or is not a From-number'); if (+old.VOIDR) ctx.error('FS', '585', 'Voided checks cannot be processed'); if (old.XBANC) ctx.error('FS', '584', 'Cashed checks cannot be processed');
  const id = { ZBUKR: old.ZBUKR, HBKID: old.HBKID, HKTID: old.HKTID }, lot = db.select('PCEC', id).find(x => x.CHECF <= p.chect && p.chect <= x.CHECT), chect = p.to || (lot && String((+lot.CHECL || +lot.CHECF - 1) + 1).padStart(p.chect.length, '0')); if (!db.select('PCEC', id).some(x => x.CHECF <= chect && chect <= x.CHECT)) ctx.error('FS', '560', 'New check number range is not in a lot');
  const n = cheque(ctx, { chect, bukrs: old.ZBUKR, hbkid: old.HBKID, hktid: old.HKTID, belnr: old.VBLNR, gjahr: old.GJAHR, lifnr: old.LIFNR, waers: old.WAERS, amount: -old.RWBTR, budat: old.ZALDT, hkont: old.UBHKT, laufd: old.LAUFD, laufi: old.LAUFI });
  db.update('PAYR', { ...id, RZAWE: old.RZAWE, CHECT: n }, { PRIDT: old.PRIDT, PRITI: old.PRITI, PRIUS: old.PRIUS }); db.update('PAYR', { ...id, RZAWE: old.RZAWE, CHECT: p.chect }, { VOIDR: p.voidr, VOIDD: ctx.date, VOIDU: ctx.user, CHECV: n, HBKIV: old.HBKID, HKTIV: old.HKTID }); return { chect: n };
}
export default { 'F-02': F02, 'F-43': (ctx, p) => fi.FB60(ctx, p), 'F-41': (ctx, p) => fi.FB65(ctx, p), 'F-31': F31, 'F-26': F26, 'F-58': F58, FB05: settle, FBV2, FB09, FCH4 };
