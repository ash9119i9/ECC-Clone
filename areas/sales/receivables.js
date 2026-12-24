// Customer payments, clearing, dunning, write-offs, and the upkeep of customers and credit limits.
import { addDays, daysBetween, r2, sum } from '../../core/util.js';
import { changeDocument, clear, clearingDoc, exchangeRate, openItem, post, updated } from '../../modules/fi-post.js';
import { account, companyCode, dueDate, houseBank, invoice, itemOf } from '../../modules/fi.js';
import { credit, get, tx } from './document.js';
import { customerRows } from './master.js';

const plus = i => i.SHKZG === 'S' ? 1 : -1; // a debit on a customer is what they owe us
const creditAccount = (db, kunnr) => get(db, 'KNKK', { KUNNR: kunnr, KKBER: '1000' }, 'KNKLI')?.KNKLI || kunnr;
function chosen(ctx, p) {
  if (!p.bukrs || !p.kunnr || !p.budat || !p.items) ctx.error('00', '055', 'Fill in all required entry fields');
  const list = p.items.map(i => {
    const r = openItem(ctx.db, 'BSID', { bukrs: p.bukrs, belnr: i.belnr, gjahr: i.gjahr, buzei: i.buzei || '001' }); if (!r || r.KUNNR !== p.kunnr) ctx.error('F5', '059', 'No items with the requested properties found');
    if (r.BUDAT > p.budat) ctx.error('F5', '362', `Posting date must not be smaller than ${r.BUDAT}`); return { ...r, disc: r2(i.disc || 0), partial: r2(i.partial || 0), residual: r2(i.residual || 0), rstgr: i.rstgr || '' };
  });
  if (new Set(list.map(i => i.WAERS)).size > 1) ctx.error('00', '398', 'Clear items of different currencies separately'); return list;
}
/* F-28: { bukrs, kunnr, budat, bldat, xblnr, text, waers, amount (money received), items: [{ belnr, gjahr, buzei, disc: cash discount, partial: part paid while the invoice stays open,
   residual: rest that stays open as a new item, rstgr }] }. What is more than the items goes on account. A few rupees less are written off. */
function F28(ctx, p) {
  const { db } = ctx, items = chosen(ctx, p), { WAERS: local } = companyCode(ctx, p.bukrs), waers = items[0]?.WAERS || p.waers || local, rate = waers === local ? 1 : exchangeRate(ctx, waers, local, p.budat), knb1 = get(db, 'KNB1', { KUNNR: p.kunnr, BUKRS: p.bukrs }, 'AKONT') || ctx.error('F5', '102', `Customer ${p.kunnr} is not defined in company code ${p.bukrs}`);
  if (!(p.amount > 0)) ctx.error('F5', '696', 'Enter an amount'); const full = items.filter(i => !i.partial), gross = r2(sum(full, i => plus(i) * i.WRBTR)), dmbtr = r2(sum(full, i => plus(i) * i.DMBTR)), base = i => i.DMBTR / i.WRBTR;
  if (full.length && (gross <= 0 || dmbtr <= 0)) ctx.error('F5', '263', 'The difference is too large for clearing');
  const disc = r2(sum(full, i => i.disc)), rest = r2(sum(full, i => i.residual)), parts = r2(sum(items, i => i.partial)); let over = r2(p.amount - (gross - disc - rest + parts)), short = 0;
  if (over < 0) { if (-over > Math.max(20, gross * 0.0005)) ctx.error('F5', '263', 'The difference is too large for clearing'); short = -over; over = 0; }
  const cash = r2(p.amount * rate), bank = houseBank(ctx, p.bukrs), lines = [{ bschl: '40', shkzg: 'S', koart: 'S', hkont: bank.bank, wrbtr: p.amount, dmbtr: cash, zuonr: p.xblnr, sgtxt: p.text, HBKID: bank.HBKID, HKTID: bank.HKTID, VALUT: p.budat }], D = { shkzg: 'H', koart: 'D', kunnr: p.kunnr, zfbdt: p.budat };
  const g = (ktosl, s) => { try { return account(ctx, p.bukrs, ktosl, s); } catch { return ctx.error('F5', '597', `Rules for act determination for transaction ${ktosl} in ch/acts ${companyCode(ctx, p.bukrs).KTOPL} do not exist`); } }, sknto = r2(sum(full, i => i.disc * base(i))), restL = r2(sum(full, i => i.residual * base(i))), shortL = r2(short * rate);
  if (disc) lines.push({ bschl: '40', shkzg: 'S', koart: 'S', hkont: g('SKT', 'S'), ktosl: 'SKT', wrbtr: disc, dmbtr: sknto, XAUTO: 'X' }); if (short) lines.push({ bschl: '40', shkzg: 'S', koart: 'S', hkont: g('ZDI', 'S'), ktosl: 'ZDI', wrbtr: short, dmbtr: shortL, XAUTO: 'X' });
  let at = 0; if (full.length) { lines.push({ ...D, bschl: '15', wrbtr: gross, dmbtr, sgtxt: p.text, zuonr: p.xblnr, WSKTO: disc, SKNTO: sknto }); at = lines.length; } let done = dmbtr;
  for (const i of full.filter(i => i.residual)) lines.push({ bschl: '06', shkzg: 'S', koart: 'D', kunnr: p.kunnr, wrbtr: i.residual, dmbtr: r2(i.residual * base(i)), zuonr: i.ZUONR, zfbdt: i.ZFBDT, zterm: i.ZTERM, zbd1t: i.ZBD1T, zbd2t: i.ZBD2T, zbd3t: i.ZBD3T, rebzg: i.BELNR, rebzj: i.GJAHR, rebzz: i.BUZEI, RSTGR: i.rstgr, FILKD: i.FILKD, sgtxt: i.rstgr && get(db, 'T053S', { SPRAS: 'E', BUKRS: p.bukrs, RSTGR: i.rstgr })?.TXT20 });
  for (const i of items.filter(i => i.partial)) { const v = r2(i.partial * base(i)); done = r2(done + v); lines.push({ ...D, bschl: '15', wrbtr: i.partial, dmbtr: v, zuonr: i.ZUONR, rebzg: i.BELNR, rebzj: i.GJAHR, rebzz: i.BUZEI, sgtxt: p.text, RSTGR: i.rstgr }); } if (over) lines.push({ ...D, bschl: '15', wrbtr: over, dmbtr: r2(over * rate), zuonr: p.xblnr, sgtxt: p.text || 'Payment on account' });
  const S = l => l.shkzg === 'S' ? l.dmbtr : -l.dmbtr, kdf = -r2(sum(lines, S)); if (kdf) lines.push({ bschl: kdf > 0 ? '40' : '50', shkzg: kdf > 0 ? 'S' : 'H', koart: 'S', hkont: g('KDF', kdf > 0 ? 'S' : 'H'), ktosl: 'KDF', wrbtr: waers === local ? Math.abs(kdf) : 0, dmbtr: Math.abs(kdf), XAUTO: 'X' });
  const doc = post(ctx, { bukrs: p.bukrs, blart: 'DZ', bldat: p.bldat || p.budat, budat: p.budat, waers, kursf: rate, xblnr: p.xblnr, bktxt: p.text, lines });
  if (full.length) clear(ctx, [...full.map(i => itemOf('BSID', i)), { table: 'BSID', ...doc, buzei: String(at).padStart(3, '0') }], { augbl: doc.belnr, augdt: p.budat });
  credit(ctx, creditAccount(db, p.kunnr), 'skfor', r2(restL - done - r2(over * rate))); return { ...doc, discount: disc, residual: rest, onAccount: over, short };
}
/* F-32: { bukrs, kunnr, budat, items, residual } sets invoices against credit memos and payments on account. */
function F32(ctx, p) {
  const items = chosen(ctx, p); if (items.length < 2) ctx.error('F5', '260', 'There are no items active'); const dmbtr = r2(sum(items, i => plus(i) * i.DMBTR)), wrbtr = r2(sum(items, i => plus(i) * i.WRBTR)), list = items.map(i => itemOf('BSID', i));
  if (!dmbtr && !wrbtr) { const d = clearingDoc(ctx, { bukrs: p.bukrs, budat: p.budat }); clear(ctx, list, { augbl: d.belnr, augdt: p.budat }); return d; }
  if (!p.residual || dmbtr * wrbtr <= 0) ctx.error('F5', '263', 'The difference is too large for clearing');
  const owes = dmbtr > 0, main = items.filter(i => i.SHKZG === (owes ? 'S' : 'H')).sort((a, b) => b.DMBTR - a.DMBTR)[0], v = { koart: 'D', kunnr: p.kunnr, wrbtr: Math.abs(wrbtr), dmbtr: Math.abs(dmbtr) };
  const d = post(ctx, { bukrs: p.bukrs, blart: 'AB', bldat: p.budat, budat: p.budat, waers: main.WAERS, kursf: Math.round(dmbtr / wrbtr * 1e5) / 1e5, lines: [{ ...v, bschl: owes ? '17' : '07', shkzg: owes ? 'H' : 'S', zfbdt: p.budat }, { ...v, bschl: owes ? '07' : '17', shkzg: owes ? 'S' : 'H', zuonr: main.ZUONR, zterm: main.ZTERM, zfbdt: main.ZFBDT, zbd1t: main.ZBD1T, zbd2t: main.ZBD2T, zbd3t: main.ZBD3T, rebzg: main.BELNR, rebzj: main.GJAHR, rebzz: main.BUZEI, FILKD: main.FILKD }] });
  clear(ctx, [...list, { table: 'BSID', ...d, buzei: '001' }], { augbl: d.belnr, augdt: p.budat }); return { ...d, residual: r2(Math.abs(wrbtr)) };
}
/* F-30: writes off what will not be paid any more: { bukrs, kunnr, budat, hkont, kostl, text, items } */
function F30(ctx, p) {
  const items = chosen(ctx, p), dmbtr = r2(sum(items, i => plus(i) * i.DMBTR)), wrbtr = r2(sum(items, i => plus(i) * i.WRBTR)); if (!(dmbtr > 0 && wrbtr > 0)) ctx.error('F5', '170', 'No open items were found');
  const v = { wrbtr, dmbtr, sgtxt: p.text }, d = post(ctx, { bukrs: p.bukrs, blart: 'DA', bldat: p.budat, budat: p.budat, waers: items[0].WAERS, kursf: Math.round(dmbtr / wrbtr * 1e5) / 1e5, bktxt: p.text, lines: [{ bschl: '40', shkzg: 'S', koart: 'S', hkont: p.hkont, kostl: p.kostl, zuonr: p.kunnr, ...v }, { bschl: '17', shkzg: 'H', koart: 'D', kunnr: p.kunnr, zfbdt: p.budat, ...v }] });
  clear(ctx, [...items.map(i => itemOf('BSID', i)), { table: 'BSID', ...d, buzei: '002' }], { augbl: d.belnr, augdt: p.budat }); credit(ctx, creditAccount(ctx.db, p.kunnr), 'skfor', -dmbtr); return { ...d, amount: dmbtr };
}

/* F150: one dunning run { laufd, laufi, bukrs: [company codes] }. The level grows with the days overdue, one step per run at most. */
function F150(ctx, p) {
  const { db } = ctx, day = p.laufd, quiet = Object.create(ctx); quiet.updateLogged = (cls, id, tab, where, set) => db.update(tab, where, set); /* a dunning run writes no change documents */ if (db.count('MAHNV', { LAUFD: day, LAUFI: p.laufi })) ctx.error('FM', '015', `Dunning run ${day} ${p.laufi} exists already`);
  db.insert('MAHNV', { LAUFD: day, LAUFI: p.laufi, XMSEL: 'X', XMUPD: 'X', XMPRI: 'X' }); let notices = 0, count = 0;
  for (const bukrs of p.bukrs) {
    const by = new Map(); for (const i of db.query(`SELECT * FROM "BSID" WHERE "MANDT"=? AND "BUKRS"=? AND "UMSKS"='' AND "BUDAT"<=? AND "ZFBDT"<=? ORDER BY "KUNNR", "BUDAT", "BELNR", "BUZEI"`, db.mandt, bukrs, day, day)) { if (!by.has(i.KUNNR)) by.set(i.KUNNR, []); by.get(i.KUNNR).push(i); }
    for (const [kunnr, list] of by) {
      const m = get(db, 'KNB5', { KUNNR: kunnr, BUKRS: bukrs, MABER: '' }); if (!m?.MAHNA || m.MANSP) continue; const a = db.one('T047A', { MAHNA: m.MAHNA }), steps = db.select('T047B', { MAHNA: m.MAHNA }, { order: 'MAHNS' }), local = 'INR'; if (m.MADAT && daysBetween(m.MADAT, day) < Number(a.RHYTH)) continue;
      const late = list.map(i => ({ i, net: dueDate(i, 'D').net })).map(x => ({ ...x, days: daysBetween(x.net, day) })).filter(x => x.i.SHKZG === 'S' && !x.i.MANSP && x.days > Number(a.KULEP)).map(x => ({ ...x, to: Math.min(+x.i.MANST + 1, Number(steps.filter(s => Number(s.VERTG) <= x.days).at(-1)?.MAHNS || 0)) })).filter(x => x.to); if (!late.length) continue;
      const level = Math.max(...late.map(x => x.to)), all = r2(sum(list, i => plus(i) * i.DMBTR)), due = r2(sum(late, x => x.i.DMBTR)); if (all <= 0 || due < Number(db.one('T047H', { MAHNA: m.MAHNA, WAERS: local, MAHNS: level })?.MINBT || 0) || Math.max(...late.map(x => x.days)) < Number(a.MIVRZ) || !late.some(x => x.to > +x.i.MANST || x.to === 4)) continue;
      const w = get(db, 'KNA1', { KUNNR: kunnr }, 'PSTLZ', 'ORT01', 'STRAS', 'LAND1'), waers = new Set(late.map(x => x.i.WAERS)).size === 1 ? late[0].i.WAERS : local, inDoc = f => waers === local ? r2(sum(f, i => plus(i) * i.DMBTR)) : r2(sum(f.filter(i => i.WAERS === waers), i => plus(i) * i.WRBTR)), key = { LAUFD: day, LAUFI: p.laufi, KOART: 'D', BUKRS: bukrs, KUNNR: kunnr, LIFNR: '', CPDKY: '', SKNRZE: '', SMABER: '', SMAHSK: '0' };
      db.insert('MHNK', { ...key, BUSAB: m.BUSAB, AUSDT: day, GRDAT: day, MAHNA: m.MAHNA, MAHNS: level, WAERS: waers, SALDO: inDoc(list), SALHW: all, FAEBT: inDoc(late.map(x => x.i)), FAEHW: due, XMFLG: 'X', MAHSK: '0', PSTLZ: w.PSTLZ, ORT01: w.ORT01, STRAS: w.STRAS, LAND1: w.LAND1, APPLK: 'FI', PRNDT: day, PRNDT_BEFORE: m.MADAT }); notices++;
      for (const { i, net, days, to } of late) {
        db.insert('MHND', { ...key, BBUKRS: bukrs, BELNR: i.BELNR, GJAHR: i.GJAHR, BUZEI: i.BUZEI, XBLNR: i.XBLNR, ZUONR: i.ZUONR, BUDAT: i.BUDAT, BLDAT: i.BLDAT, CPUDT: i.CPUDT, ZFBDT: i.ZFBDT, FAEDT: net, BLART: i.BLART, BSCHL: i.BSCHL, MADAT: i.MADAT, MAHNS: i.MANST, MAHNN: to, XFAEL: 'X', VERZN: days, SHKZG: i.SHKZG, WAERS: i.WAERS, DMSHB: i.DMBTR, WRSHB: i.WRBTR, FILKD: i.FILKD, REBZG: i.REBZG, REBZJ: i.REBZJ, REBZZ: i.REBZZ, BKOART: 'D' }); count++;
        changeDocument(quiet, { bukrs, belnr: i.BELNR, gjahr: i.GJAHR, buzei: i.BUZEI }, { MADAT: day, MANST: String(to) }); updated(ctx, i);
      }
      db.update('KNB5', { KUNNR: kunnr, BUKRS: bukrs, MABER: '' }, { MADAT: day, MAHNS: level });
    }
  }
  return { notices, items: count };
}
/* F.28: builds the credit data again from the open items and the open orders, as after a program error. */
export function creditTotals(db) {
  const all = new Map(), at = k => { if (!all.has(k)) all.set(k, { SKFOR: 0, SSOBL: 0, SAUFT: 0 }); return all.get(k); }, own = Object.fromEntries(db.query(`SELECT "KUNNR" k, "KNKLI" h FROM "KNKK" WHERE "MANDT"=? AND "KKBER"='1000'`, db.mandt).map(x => [x.k, x.h || x.k]));
  for (const x of db.query(`SELECT "KUNNR" k, "UMSKS" u, SUM(CASE WHEN "SHKZG"='S' THEN "DMBTR" ELSE -"DMBTR" END) v FROM "BSID" WHERE "MANDT"=? AND "BUKRS" IN ('1000','2000') GROUP BY 1,2`, db.mandt)) if (own[x.k]) { const t = at(own[x.k]); t[x.u ? 'SSOBL' : 'SKFOR'] = r2(t[x.u ? 'SSOBL' : 'SKFOR'] + x.v); }
  for (const x of openOrders(db)) at(x.k).SAUFT = r2(at(x.k).SAUFT + r2(x.v)); return all;
}
// The value of the orders that have not been invoiced yet, with tax, for every credit account
export const openOrders = db => db.query(`SELECT k."KNKLI" k, SUM((p."KWMENG"-CASE WHEN p."FKREL"='A' THEN COALESCE((SELECT SUM(CASE WHEN f."PLMIN"='-' THEN -f."RFMNG" ELSE f."RFMNG" END) FROM "VBFA" f WHERE f."MANDT"=p."MANDT" AND f."VBELV"=p."VBELN" AND f."POSNV"=p."POSNR" AND f."VBTYP_N" IN ('M','N')),0)*p."UMVKN"/p."UMVKZ" ELSE CASE WHEN u."FKSAA"='C' THEN p."KWMENG" ELSE 0 END END)*p."CMPRE"*b."KURRF") v
  FROM "VBUP" u JOIN "VBAP" p ON p."MANDT"=u."MANDT" AND p."VBELN"=u."VBELN" AND p."POSNR"=u."POSNR" JOIN "VBAK" k ON k."MANDT"=u."MANDT" AND k."VBELN"=u."VBELN" JOIN "VBKD" b ON b."MANDT"=k."MANDT" AND b."VBELN"=k."VBELN" AND b."POSNR"='000000' WHERE u."MANDT"=? AND k."KNKLI"<>'' AND p."ABGRU"='' GROUP BY 1`, db.mandt);
function F28R(ctx) {
  const { db } = ctx, t = creditTotals(db); let changed = 0; for (const k of db.select('KNKK', { KKBER: '1000' }, { fields: ['KUNNR', 'SKFOR', 'SSOBL', 'SAUFT'] })) { const n = t.get(k.KUNNR) || { SKFOR: 0, SSOBL: 0, SAUFT: 0 }; if (['SKFOR', 'SSOBL', 'SAUFT'].some(f => r2(n[f]) !== r2(k[f]))) { db.update('KNKK', { KUNNR: k.KUNNR, KKBER: '1000' }, n); changed++; } } return { changed };
}

/* XD01: { x: plain description as in master.js } Without a number (kunnr) the next one of the account group is taken. Gives { kunnr }. */
function XD01(ctx, { x }) {
  if (!x.kunnr) x = { ...x, kunnr: ctx.number('DEBITOR', ctx.db.one('T077D', { KTOKD: x.ktokd }).NUMKR) };
  const { db } = ctx; if (db.count('KNA1', { KUNNR: x.kunnr })) ctx.error('F2', '151', `Customer ${x.kunnr} already exists`); if (!x.name || !x.ort) ctx.error('00', '055', 'Fill in all required entry fields');
  const adrnr = ctx.number('ADRNR', '01'); ctx.newAddress(adrnr); for (const [t, row] of customerRows(x, { by: ctx.user, on: ctx.date, adrnr })) db.insert(t, row); ctx.changeDoc('DEBI', x.kunnr, [{ tab: 'KNA1', key: db.mandt + x.kunnr, field: 'KEY', old: '', new: '', ind: 'I' }]); return { kunnr: x.kunnr };
}
// XD02, VD02: { kunnr, set: { KNA1: { TELF1: '...' }, KNB1: { ... } }, bukrs, area: { VKORG, VTWEG, SPART } }
const change = tables => (ctx, p) => {
  const { db } = ctx; if (!db.count('KNA1', { KUNNR: p.kunnr })) ctx.error('F2', '153', `Customer ${p.kunnr} has not been created`); ctx.adrc = p.adrc;
  for (const [t, set] of Object.entries(p.set)) { if (!tables.includes(t)) ctx.error('F2', '546', `Change in field ${t} is not allowed`); const w = { KUNNR: p.kunnr, ...(['KNB1', 'KNB5'].includes(t) && { BUKRS: p.bukrs }), ...(t === 'KNVV' && p.area) }; if (!db.count(t, w)) ctx.error('F2', t === 'KNVV' ? '156' : '154', t === 'KNVV' ? `Customer ${p.kunnr} has not been created for sales area ${Object.values(p.area || {}).join(' ')}` : `Customer ${p.kunnr} has not been created for company code ${p.bukrs}`); ctx.updateLogged('DEBI', p.kunnr, t, w, set); }
  return { kunnr: p.kunnr };
};
// XD05: { kunnr, aufsd, lifsd, faksd } blocks a customer or takes the block away
const XD05 = (ctx, p) => change(['KNA1'])(ctx, { kunnr: p.kunnr, set: { KNA1: Object.fromEntries(['aufsd', 'lifsd', 'faksd'].filter(f => p[f] !== undefined).map(f => [f.toUpperCase(), p[f]])) } });
// FD32: { kunnr, limit, risk, blocked, review }
function FD32(ctx, p) {
  if (!ctx.db.count('KNKK', { KUNNR: p.kunnr, KKBER: '1000' })) ctx.error('F4', '707', `Credit limit/customer ${p.kunnr} does not exist`); if (p.limit !== undefined && !(p.limit >= 0)) ctx.error('00', '055', 'Fill in all required entry fields');
  ctx.updateLogged('KLIM', p.kunnr + '1000', 'KNKK', { KUNNR: p.kunnr, KKBER: '1000' }, { ...(p.limit !== undefined && { KLIMK: r2(p.limit) }), ...(p.risk && { CTLPC: p.risk }), ...(p.blocked !== undefined && { CRBLB: p.blocked ? 'X' : '' }), ...(p.review && { NXTRV: p.review }) }); ctx.db.update('KNKK', { KUNNR: p.kunnr, KKBER: '1000' }, { AEDAT: ctx.date, AENAM: ctx.user }); return { kunnr: p.kunnr };
}
// F-22 and F-27: an invoice or credit memo typed in by hand, without a sales order
const byHand = back => (ctx, p) => { const d = invoice(ctx, p, 'D', back), l = get(ctx.db, 'BSEG', { BUKRS: d.bukrs, BELNR: d.belnr, GJAHR: d.gjahr, KOART: 'D' }, 'DMBTR'); credit(ctx, creditAccount(ctx.db, p.kunnr), 'skfor', back ? -l.DMBTR : l.DMBTR); return d; };
export const handlers = { 'F-22': tx(byHand(false)), 'F-27': tx(byHand(true)), 'F-28': tx(F28), 'F-32': tx(F32), 'F-30': tx(F30), F150, 'F.28': F28R, XD01, XD02: change(['KNA1', 'KNB1', 'KNB5']), VD02: change(['KNA1', 'KNVV']), XD05, FD32 };
export { addDays };
