/* Invoices that are typed in now and posted later: MIR7 parks, MIR4 posts or deletes the parked invoice, MIR6 posts several.
   A parked invoice has its numbers already: RBKP with status A and its items in RSEG, an accounting document with status V and its lines in VBKPF, VBSEGK and VBSEGS. The order history shows it with category P. */
import { r2, sum } from '../../core/util.js';
import { hooks, parkedHeader } from '../../modules/fi-post.js';
import { taxLines, taxSum, terms } from '../../modules/fi.js';
import { parkedBill } from '../../modules/habits.js';
import invoices from '../../modules/mm-invoice.js';
import { account, priceQty, purchaseOrder } from '../../modules/mm-inventory.js';
import { need } from './kit.js';
const pad = (n, len) => String(n).padStart(len, '0');

/* MIR7 { lifnr, bldat, budat, xblnr, gross?, zterm, bktxt, items: [{ ebeln, ebelp, menge, wrbtr, mwskz, lfbnr, lfgja, lfpos }] } as MIRO -> { belnr, gjahr, accounting }. Nothing is checked against the receipt yet, and stock and order values don't move. */
function MIR7(ctx, p) {
  need(ctx, p, 'items', 'bldat'); const { db } = ctx, budat = p.budat || ctx.date, rows = p.items.map(i => ({ i, ...purchaseOrder(ctx, i.ebeln, i.ebelp) })), first = rows[0].ko, bukrs = first.BUKRS, lifnr = p.lifnr || first.LIFNR, { gjahr } = ctx.fiscal(bukrs, budat), b = db.one('LFB1', { LIFNR: lifnr, BUKRS: bukrs }) || ctx.error('F5', '104', `Vendor ${lifnr} is not defined in company code ${bukrs}`);
  for (const { ko } of rows) { if (ko.LIFNR !== lifnr && ko.LIFRE !== lifnr) ctx.error('M8', '286', `Different invoicing party ${ko.LIFRE || ko.LIFNR} planned in purchase order ${ko.EBELN}`); if (ko.WAERS !== first.WAERS) ctx.error('M8', '095', `Currency entered differs from currency ${ko.WAERS} in PO ${ko.EBELN}`); }
  const net = new Map(); for (const { i, po } of rows) { if (!(i.wrbtr > 0)) ctx.error('F5', '696', 'Enter an amount'); const m = i.mwskz || po.MWSKZ; net.set(m, r2((net.get(m) || 0) + i.wrbtr)); }
  const taxes = [...net].flatMap(([m, v]) => taxLines(ctx, bukrs, m, v, p.bldat).map(t => ({ ...t, mwskz: m }))), tax = taxSum(taxes), gross = r2(p.gross ?? sum([...net.values()]) + tax), codes = [...net.keys()], id = { BELNR: ctx.number('RE_BELEG', '01', { year: gjahr }), GJAHR: gjahr }, xblnr = (p.xblnr || '').slice(0, 16), note = parkedBill(ctx, { bukrs, lifnr, bldat: p.bldat, xblnr, land: db.one('T001', { BUKRS: bukrs }).LAND1 }), { REINDAT, ...onLine } = note, t = terms(ctx, p.zterm ?? (first.ZTERM || b.ZTERM), { bldat: p.bldat, budat });
  const h = parkedHeader(ctx, { reindat: REINDAT, bukrs, blart: 'RE', bldat: p.bldat, budat, waers: first.WAERS, xblnr, bktxt: p.bktxt, awtyp: 'RMRP', awkey: id.BELNR + id.GJAHR }), rate = +h.kursf || 1, key = { AUSBK: bukrs, BELNR: h.belnr, GJAHR: h.gjahr };
  db.insert('RBKP', { ...id, BLART: 'RE', BLDAT: p.bldat, BUDAT: budat, USNAM: ctx.user, TCODE: ctx.tcode, CPUDT: ctx.date, CPUTM: ctx.time, VGART: 'RD', XBLNR: xblnr, BUKRS: bukrs, LIFNR: lifnr, WAERS: first.WAERS, KURSF: rate, RMWWR: gross, WMWST1: tax, MWSKZ1: codes[0], MWSKZ2: codes[1], ZTERM: t.zterm, ZBD1T: t.zbd1t || 0, ZBD1P: t.zbd1p || 0, ZBD2T: t.zbd2t || 0, XRECH: 'X', BKTXT: p.bktxt, XRBTX: codes.length > 1 ? 'X' : '', RBSTAT: 'A', ZFBDT: t.zfbdt, ...note });
  db.insert('VBKPF', { AUSBK: bukrs, BUKRS: bukrs, BELNR: h.belnr, GJAHR: h.gjahr, BSTAT: 'V', BLART: 'RE', BLDAT: p.bldat, BUDAT: budat, MONAT: h.monat, WWERT: budat, CPUDT: ctx.date, CPUTM: ctx.time, USNAM: ctx.user, TCODE: ctx.tcode, XBLNR: xblnr, BKTXT: (p.bktxt || '').slice(0, 25), WAERS: h.waers, HWAER: h.hwaer, KURSF: h.kursf, XMWST: tax ? 'X' : '', AWTYP: 'RMRP', AWKEY: id.BELNR + id.GJAHR });
  db.insert('VBSEGK', { ...key, BZKEY: '001', BUKRS: bukrs, BUZEI: '001', BSCHL: '31', SHKZG: 'H', HKONT: b.AKONT, LIFNR: lifnr, WRBTR: gross, DMBTR: r2(gross * rate), WMWST: tax, MWSTS: r2(tax * rate), MWSKZ: codes.length > 1 ? '**' : codes[0], ZTERM: t.zterm, ZFBDT: t.zfbdt, ZBD1T: t.zbd1t || 0, ZBD1P: t.zbd1p || 0, ZBD2T: t.zbd2t || 0, ...onLine });
  const ktopl = db.one('T001', { BUKRS: bukrs }).KTOPL; rows.forEach(({ i, ko, po }, n) => {
    const line = pad(n + 1, 6), mwskz = i.mwskz || po.MWSKZ, q = i.menge ?? po.MENGE, ref = i.lfbnr ? { LFBNR: i.lfbnr, LFGJA: i.lfgja, LFPOS: pad(i.lfpos || 1, 4) } : {}, kn = po.KNTTP && db.one('EKKN', { EBELN: po.EBELN, EBELP: po.EBELP });
    db.insert('RSEG', { ...id, BUZEI: line, EBELN: po.EBELN, EBELP: po.EBELP, ZEKKN: kn?.ZEKKN || 0, MATNR: po.MATNR, BWKEY: po.WERKS, BUKRS: bukrs, WERKS: po.WERKS, WRBTR: r2(i.wrbtr), SHKZG: 'S', MWSKZ: mwskz, MENGE: q, BSTME: po.MEINS, BPMNG: priceQty(po, q), BPRME: po.BPRME, MEINS: po.LMEIN || po.MEINS, PSTYP: po.PSTYP, KNTTP: po.KNTTP, XBLNR: xblnr, ...ref, MATBF: po.MATNR, HSN_SAC: po.J_1BNBM });
    db.insert('EKBE', { EBELN: po.EBELN, EBELP: po.EBELP, ZEKKN: kn?.ZEKKN || 0, VGABE: 'P', ...id, BUZEI: line.slice(2), BEWTP: 'T', BUDAT: budat, MENGE: q, BPMNG: priceQty(po, q), DMBTR: r2(i.wrbtr * rate), WRBTR: r2(i.wrbtr), WAERS: ko.WAERS, HSWAE: h.hwaer, SHKZG: 'S', XBLNR: xblnr, ...ref, CPUDT: ctx.date, CPUTM: ctx.time, BLDAT: p.bldat, MATNR: po.MATNR, EMATN: po.EMATN, WERKS: po.WERKS, ERNAM: ctx.user, MWSKZ: mwskz });
    const z = pad(n + 2, 3); db.insert('VBSEGS', { ...key, BZKEY: z, BUKRS: bukrs, BUZEI: z, BSCHL: '40', SHKZG: 'S', SAKNR: kn?.SAKTO || account(ctx, ktopl, 'WRX', { bwkey: po.WERKS }), WRBTR: r2(i.wrbtr), DMBTR: r2(i.wrbtr * rate), MWSKZ: mwskz, KOSTL: kn?.KOSTL, KOKRS: kn?.KOSTL ? '1000' : '', ZUONR: po.EBELN + po.EBELP });
  });
  for (const f of hooks.parked) f(ctx, key); return { belnr: id.BELNR, gjahr, accounting: h.belnr, gross };
}
// A parked invoice and its accounting document
function parked(ctx, p) {
  const { db } = ctx, id = { BELNR: p.belnr || '', GJAHR: p.gjahr || '' }, h = db.one('RBKP', id) || ctx.error('M8', '184', `Invoice document ${p.belnr} ${p.gjahr} does not exist`); if (h.RBSTAT === '2') ctx.error('M8', '257', `Parked document ${p.belnr} was deleted`); if (h.RBSTAT !== 'A') ctx.error('M8', '256', `Parked document ${p.belnr} was posted ${h.BUDAT}`);
  const f = db.select('BKPF', { AWTYP: 'RMRP', AWKEY: id.BELNR + id.GJAHR, BSTAT: 'V' })[0]; return { id, h, f, items: db.select('RSEG', id, { order: 'BUZEI' }) };
}
const drop = (ctx, { id, f, items }, how) => { const { db } = ctx; for (const r of items) db.delete('EKBE', { EBELN: r.EBELN, EBELP: r.EBELP, ZEKKN: r.ZEKKN, VGABE: 'P', GJAHR: id.GJAHR, BELNR: id.BELNR, BUZEI: r.BUZEI.slice(2) }); for (const t of ['VBKPF', 'VBSEGK', 'VBSEGS']) db.delete(t, { AUSBK: f.BUKRS, BELNR: f.BELNR, GJAHR: f.GJAHR }); for (const x of hooks.parkedEnd) x(ctx, { AUSBK: f.BUKRS, BELNR: f.BELNR, GJAHR: f.GJAHR }, how); };
const statusLog = (ctx, id, now) => ctx.changeDoc('INCOMINGINVOICE', id.BELNR + id.GJAHR, [{ tab: 'RBKP', key: ctx.db.mandt + id.BELNR + id.GJAHR, field: 'RBSTAT', old: 'A', new: now, ind: 'U' }]);
/* MIR4 { belnr, gjahr, action: 'post' or 'delete', budat?, items?: other quantities or amounts, by line }. Posting makes the same checks as MIRO, so the invoice can be blocked now. Deleting keeps the header with status 2, and the accounting document with status Z. */
function MIR4(ctx, p) {
  const { db } = ctx, d = parked(ctx, p), { id, h, f, items } = d;
  if (p.action === 'delete') { drop(ctx, d, 'DELETED'); db.update('RBKP', id, { RBSTAT: '2' }); db.update('BKPF', { BUKRS: f.BUKRS, BELNR: f.BELNR, GJAHR: f.GJAHR }, { BSTAT: 'Z' }); statusLog(ctx, id, '2'); return { belnr: p.belnr, gjahr: p.gjahr, deleted: true }; }
  const budat = p.budat || (ctx.fiscal(h.BUKRS, ctx.date).gjahr === id.GJAHR ? ctx.date : h.BUDAT); if (ctx.fiscal(h.BUKRS, budat).gjahr !== id.GJAHR) ctx.error('FP', '003', 'Document date and posting date are in different fiscal years');
  drop(ctx, d, 'POSTED'); db.delete('RBKP', id); db.delete('RSEG', id);
  const r = invoices.MIRO(ctx, { bukrs: h.BUKRS, lifnr: h.LIFNR, bldat: h.BLDAT, budat, xblnr: h.XBLNR, zterm: h.ZTERM, bktxt: h.BKTXT, noted: Object.fromEntries(['REINDAT', 'SGTXT', 'XREF3', 'KIDNO'].filter(f => h[f] && h[f] !== '00000000').map(f => [f, h[f]])), parked: { invoice: id.BELNR, belnr: f.BELNR }, items: items.map((x, n) => ({ ebeln: x.EBELN, ebelp: x.EBELP, menge: x.MENGE, wrbtr: x.WRBTR, mwskz: x.MWSKZ, ...(+x.LFBNR && { lfbnr: x.LFBNR, lfgja: x.LFGJA, lfpos: x.LFPOS }), ...p.items?.[n] })) });
  db.update('RBKP', id, { USNAM: h.USNAM }); statusLog(ctx, id, '5'); return r;
}
const MIR6 = (ctx, p) => { need(ctx, p, 'documents'); return p.documents.map(x => MIR4(ctx, { ...x, action: 'post' })); };
export default { MIR7, MIR4, MIR6 };
