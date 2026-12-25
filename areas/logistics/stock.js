// Stock counts with documents (IKPF, ISEG), price changes and revaluation.
import { pad, r2, r3 } from '../../core/util.js';
import { account, checkPeriod, goodsMovement, KINDS, line, valuate } from '../../modules/mm-inventory.js';
import { post } from '../../modules/fi-post.js';

const KIND = { 1: '', 2: 'X', 4: 'S' }, POST = { '': ['701', '702'], X: ['703', '704'], S: ['707', '708'] }; // ISEG-BSTAR: 1 warehouse, 2 quality inspection, 4 blocked
const docOf = (ctx, p) => ctx.db.one('IKPF', { IBLNR: p.iblnr, GJAHR: p.gjahr }) || ctx.error('M7', '810', `Document ${p.iblnr} does not exist`);
const itemsOf = (ctx, h) => ctx.db.select('ISEG', { IBLNR: h.IBLNR, GJAHR: h.GJAHR }, { order: 'ZEILI' });
const keyOf = i => ({ IBLNR: i.IBLNR, GJAHR: i.GJAHR, ZEILI: i.ZEILI });
function book(ctx, i) { const k = KINDS[KIND[i.BSTAR]], w = { MATNR: i.MATNR, WERKS: i.WERKS, LGORT: i.LGORT }; return (i.CHARG ? ctx.db.one('MCHB', { ...w, CHARG: i.CHARG })?.[k[2]] : ctx.db.one('MARD', w)?.[k[0]]) || 0; }
// Counting status: blank nothing counted, A partly, L all. The same letters for the posting of differences.
function status(ctx, h, more = {}) {
  const l = itemsOf(ctx, h).filter(i => !i.XLOEK && !i.XNZAE), s = f => l.every(f) ? 'L' : l.some(f) ? 'A' : ''; ctx.db.update('IKPF', { IBLNR: h.IBLNR, GJAHR: h.GJAHR }, { ZSTAT: s(i => i.XZAEL), DSTAT: s(i => i.XDIFF), ...more });
}
// Is a count of this material open there? MI01 refuses a second one until the first is posted
export const inCount = (db, m) => db.select('ISEG', { MATNR: m.matnr, WERKS: m.werks, LGORT: m.lgort, XDIFF: '', XLOEK: '', XNZAE: '' }, { fields: ['MENGE', 'BUCHM', 'XZAEL'] }).some(x => !x.XZAEL || r3(x.MENGE - x.BUCHM));
// MI01 { werks, lgort, gidat (planned day), sperr (movements blocked while counting), text, items: [{ matnr, charg?, bstar? }] }
function MI01(ctx, p) {
  const { db } = ctx, bukrs = db.one('T001K', { BWKEY: p.werks })?.BUKRS, date = p.gidat || ctx.date; if (!db.one('T001L', { WERKS: p.werks, LGORT: p.lgort || '' })) ctx.error('M7', '039', 'Enter a storage location'); if (!p.items?.length) ctx.error('VL', '323', 'Select at least one item');
  if (db.one('T320', { WERKS: p.werks, LGORT: p.lgort })) ctx.error('QM', '254', `Storage location ${p.lgort} is managed by warehouse management (LE-WM)`);
  const gjahr = date.slice(0, 4), iblnr = ctx.number('MATBELEG', '01', { year: gjahr });
  db.insert('IKPF', { IBLNR: iblnr, GJAHR: gjahr, VGART: 'WV', WERKS: p.werks, LGORT: p.lgort, BLDAT: ctx.date, GIDAT: date, MONAT: ctx.fiscal(bukrs, date).monat, USNAM: ctx.user, SPERR: p.sperr ? 'X' : '', IBLTXT: p.text, INVNU: p.invnu });
  p.items.forEach((it, i) => {
    const bstar = String(it.bstar || 1), w = { MATNR: it.matnr, WERKS: p.werks, LGORT: p.lgort, CHARG: it.charg || '' }; if (!db.count('MARD', { MATNR: it.matnr, WERKS: p.werks, LGORT: p.lgort })) ctx.error('M7', '503', `No storage location data for ${it.matnr} in ${p.werks} ${p.lgort}`);
    if (db.select('ISEG', { ...w, BSTAR: bstar, XDIFF: '', XLOEK: '', XNZAE: '' }, { fields: ['MENGE', 'BUCHM', 'XZAEL'] }).some(x => !x.XZAEL || r3(x.MENGE - x.BUCHM))) ctx.error('M7', '700', `Physical inventory for ${it.matnr} ${p.werks} ${p.lgort} ${it.charg || ''} is already active`);
    db.insert('ISEG', { IBLNR: iblnr, GJAHR: gjahr, ZEILI: i + 1, ...w, BSTAR: bstar, MEINS: db.one('MARA', { MATNR: it.matnr }).MEINS, ABCIN: db.one('MARC', { MATNR: it.matnr, WERKS: p.werks })?.ABCIN });
  });
  return { iblnr, gjahr, items: p.items.length };
}
// MI02 { iblnr, gjahr, delete: [zeili] }: items that are not to be counted after all
function MI02(ctx, p) { const h = docOf(ctx, p); for (const z of p.delete || []) ctx.db.update('ISEG', { IBLNR: h.IBLNR, GJAHR: h.GJAHR, ZEILI: pad(z, 3), XZAEL: '' }, { XLOEK: 'X', USNAM: ctx.user, AEDAT: ctx.date }); status(ctx, h); return { iblnr: h.IBLNR }; }
// MI04 { iblnr, gjahr, zldat, items: [{ zeili, menge }] }: the count, with the book quantity of that moment. A quantity of 0 needs the zero count flag.
const MI04 = (ctx, p) => count(ctx, p, false), MI05 = (ctx, p) => count(ctx, p, true);
function count(ctx, p, again) {
  const h = docOf(ctx, p), zldat = p.zldat || ctx.date; for (const it of p.items) {
    const i = ctx.db.one('ISEG', { IBLNR: h.IBLNR, GJAHR: h.GJAHR, ZEILI: pad(it.zeili, 3) }); if (!i || i.XLOEK) ctx.error('M7', '691', `${it.zeili} is not contained in the physical inventory document`);
    if (i.XDIFF) ctx.error('M7', '692', `Difference for ${it.zeili} already posted`); if (!!i.XZAEL !== again) ctx.error('M7', again ? '690' : '704', again ? `Item ${it.zeili} is not counted yet (no change possible)` : `Item ${it.zeili} counted (no changes possible)`);
    ctx.db.update('ISEG', keyOf(i), { MENGE: r3(it.menge), ERFMG: r3(it.menge), ERFME: i.MEINS, XNULL: it.menge ? '' : 'X', XZAEL: 'X', ...(!again && { BUCHM: book(ctx, i) }), USNAZ: ctx.user, ZLDAT: zldat, ...(again && { USNAM: ctx.user, AEDAT: ctx.date }) });
  }
  status(ctx, h, { ZLDAT: zldat }); return { iblnr: h.IBLNR, gjahr: h.GJAHR };
}
// MI11 { iblnr, gjahr, items: [zeili], gidat }: a second count, in a new document
function MI11(ctx, p) {
  const h = docOf(ctx, p), old = itemsOf(ctx, h).filter(i => p.items.includes(i.ZEILI) && !i.XDIFF && i.XZAEL); if (!old.length) ctx.error('M7', '739', `Document ${h.IBLNR} does not contain any items for recount`);
  for (const i of old) ctx.db.update('ISEG', keyOf(i), { XNZAE: 'X' }); const n = MI01(ctx, { werks: h.WERKS, lgort: h.LGORT, gidat: p.gidat, invnu: h.INVNU, text: h.IBLTXT, items: old.map(i => ({ matnr: i.MATNR, charg: i.CHARG, bstar: i.BSTAR })) });
  for (const i of old) ctx.db.update('ISEG', keyOf(i), { NBLNR: n.iblnr }); status(ctx, h); return n;
}
// MI07 { iblnr, gjahr, budat, grund? }: posts the differences between count and book, 701/702 (703/704 inspection stock, 707/708 blocked stock)
function MI07(ctx, p) {
  const h = docOf(ctx, p), budat = p.budat || ctx.date, waers = ctx.db.one('T001', { BUKRS: ctx.db.one('T001K', { BWKEY: h.WERKS }).BUKRS }).WAERS, todo = itemsOf(ctx, h).filter(i => i.XZAEL && !i.XDIFF && !i.XNZAE && !i.XLOEK); if (!todo.length) ctx.error('M7', '721', 'Posting of diffs. not possible (first perform count for document)');
  const off = todo.filter(i => r3(i.MENGE - i.BUCHM)), set = { XDIFF: 'X', USNAD: ctx.user, BUDAT: budat, WAERS: waers }; let doc = null;
  if (off.length) doc = goodsMovement(ctx, { bwart: '701', blart: 'WI', vgart: 'WV', budat, bldat: h.ZLDAT, xblnr: h.INVNU, items: off.map(i => { const d = r3(i.MENGE - i.BUCHM); return { bwart: POST[KIND[i.BSTAR]][d > 0 ? 0 : 1], matnr: i.MATNR, werks: i.WERKS, lgort: i.LGORT, charg: i.CHARG, menge: Math.abs(d), grund: p.grund }; }) });
  for (const i of todo) { const n = off.indexOf(i), m = n >= 0 && ctx.db.one('MSEG', { MBLNR: doc.mblnr, MJAHR: doc.mjahr, ZEILE: doc.lines[n][0] }); ctx.db.update('ISEG', keyOf(i), { ...set, ...(m && { MBLNR: m.MBLNR, MJAHR: m.MJAHR, ZEILE: m.ZEILE, DMBTR: m.DMBTR, GRUND: p.grund || 0 }) }); }
  status(ctx, h, { BUDAT: budat, LSTAT: '' }); return { iblnr: h.IBLNR, differences: off.length, ...(doc && { mblnr: doc.mblnr, mjahr: doc.mjahr }) };
}

// MR21 { werks, date, items: [{ matnr, price, bwtar? }] }, with split valuation for one valuation type: a new standard price or moving average price. Stock is revalued at once.
function MR21(ctx, p) {
  const { db } = ctx, budat = p.date || ctx.date, bukrs = db.one('T001K', { BWKEY: p.werks })?.BUKRS || ctx.error('M7', '892', `Plant ${p.werks} does not exist`), t = db.one('T001', { BUKRS: bukrs }), period = ctx.fiscal(bukrs, budat), lines = []; checkPeriod(ctx, bukrs, budat);
  for (const it of p.items) {
    const all = { MATNR: it.matnr, BWKEY: p.werks, BWTAR: '' }, key = { ...all, BWTAR: it.bwtar || '' }, m = db.one('MBEW', key), price = r2(it.price); if (!m) ctx.error('M7', '090', `Accounting data not yet maintained for material ${it.matnr} ${p.werks}`); if (!(price > 0)) ctx.error('SE', '316', 'Enter a price');
    const S = m.VPRSV === 'S', v = r2(r2(m.LBKUM * price / (m.PEINH || 1)) - m.SALK3), bk = { bwkey: p.werks, bklas: m.BKLAS };
    valuate(ctx, { matnr: it.matnr, bwkey: p.werks, period, charg: it.bwtar }); // moves month-end values first
    ctx.updateLogged('MATERIAL', it.matnr, 'MBEW', key, S ? { STPRS: price, LAEPR: budat, STPRV: m.STPRS } : { VERPR: price, LAEPR: budat });
    if (v) { db.update('MBEW', key, { SALK3: r2(m.SALK3 + v), ...(!S && { SALKV: r2(m.SALK3 + v) }) }); if (it.bwtar) { const s = db.one('MBEW', all), n = r2(s.SALK3 + v); db.update('MBEW', all, { SALK3: n, SALKV: n, ...(s.LBKUM && { VERPR: r2(n / s.LBKUM * (s.PEINH || 1)) }) }); }
      const x = { ...(it.bwtar && { BWTAR: it.bwtar }), matnr: it.matnr, werks: p.werks, menge: m.LBKUM, meins: db.one('MARA', { MATNR: it.matnr }).MEINS, bwkey: p.werks, prctr: db.one('MARC', { MATNR: it.matnr, WERKS: p.werks })?.PRCTR };
      lines.push({ ...line('BSX', account(ctx, t.KTOPL, 'BSX', bk), v, v), ...x, BUSTW: 'PR01', VPRSV: m.VPRSV }, { bschl: v > 0 ? '93' : '83', shkzg: v > 0 ? 'H' : 'S', koart: 'S', ktosl: 'UMB', hkont: account(ctx, t.KTOPL, 'UMB', { ...bk, shkzg: v > 0 ? 'H' : 'S' }), dmbtr: Math.abs(v), wrbtr: Math.abs(v), ...x }); }
  }
  return booked(ctx, p, bukrs, budat, period, lines, 'Price change');
}
// MR22 { werks, date, items: [{ matnr, amount }] }: value without quantity. With a standard price the amount is a price difference.
function MR22(ctx, p) {
  const { db } = ctx, budat = p.date || ctx.date, bukrs = db.one('T001K', { BWKEY: p.werks })?.BUKRS || ctx.error('M7', '892', `Plant ${p.werks} does not exist`), t = db.one('T001', { BUKRS: bukrs }), period = ctx.fiscal(bukrs, budat), lines = []; checkPeriod(ctx, bukrs, budat);
  for (const it of p.items) {
    const v = r2(it.amount); if (!v) ctx.error('F5', '696', 'Enter an amount'); const val = valuate(ctx, { matnr: it.matnr, bwkey: p.werks, dv: v, period, charg: it.bwtar }), rest = r2(v - val.bsx), bk = { bwkey: p.werks, bklas: val.m.BKLAS }, x = { ...(it.bwtar && { BWTAR: it.bwtar }), matnr: it.matnr, werks: p.werks, bwkey: p.werks, prctr: val.prctr };
    if (val.bsx) lines.push({ ...line('BSX', account(ctx, t.KTOPL, 'BSX', bk), val.bsx, val.bsx), ...x, BUSTW: 'PR01', VPRSV: val.m.VPRSV }); if (rest) lines.push({ ...line('PRD', account(ctx, t.KTOPL, 'PRD', bk), rest, rest), ...x });
    lines.push({ bschl: v > 0 ? '93' : '83', shkzg: v > 0 ? 'H' : 'S', koart: 'S', ktosl: 'UMB', hkont: account(ctx, t.KTOPL, 'UMB', { ...bk, shkzg: v > 0 ? 'H' : 'S' }), dmbtr: Math.abs(v), wrbtr: Math.abs(v), ...x });
  }
  return booked(ctx, p, bukrs, budat, period, lines, p.text || 'Material debit/credit');
}
function booked(ctx, p, bukrs, budat, { gjahr }, lines, bktxt) { const nr = ctx.number('PRCHG', '01'); if (!lines.length) return { number: nr }; const d = post(ctx, { bukrs, blart: 'PR', bldat: budat, budat, bktxt, awtyp: 'PRCHG', awkey: nr + gjahr, glvor: 'RMPR', lines }); return { number: nr, belnr: d.belnr, gjahr: d.gjahr }; }
export default { MI01, MI02, MI04, MI05, MI07, MI11, MR21, MR22 };
