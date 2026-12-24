// Bins of the managed warehouse: moved from a list, a transfer order cancelled, bins created and blocked.
import { r3 } from '../../core/util.js';
import warehouse, { quant } from '../logistics/warehouse.js';
import { need } from './kit.js';

// LT10: { lgnum, from: { LGTYP, LGPLA }, to: { LGTYP, LGPLA } } everything that lies in a bin goes to another one. One transfer order for every quant.
function LT10(ctx, p) {
  need(ctx, p, 'lgnum', 'from', 'to'); const { db } = ctx, list = db.select('LQUA', { LGNUM: p.lgnum, ...p.from, VERME: { op: '>', v: 0 } }, { order: 'LQNUM' }); if (!list.length) ctx.error('L1', '120', `There is no quant in storage bin ${p.from.LGPLA}`);
  const bin = db.one('LAGP', { LGNUM: p.lgnum, ...p.to }); if (!bin) ctx.error('L3', '500', `Storage bin ${p.lgnum} ${p.to.LGTYP} ${p.to.LGPLA} does not exist`); if (bin.SKZUE) ctx.error('L3', '180', `Storage bin ${p.to.LGPLA} blocked for stock placements`); if (db.one('LAGP', { LGNUM: p.lgnum, ...p.from })?.SKZUA) ctx.error('L3', '179', `Storage bin ${p.from.LGPLA} blocked for stock removals`);
  return { tanum: list.map(q => warehouse.LT01(ctx, { lgnum: p.lgnum, matnr: q.MATNR, werks: q.WERKS, lgort: q.LGORT, menge: q.VERME, charg: q.CHARG, bestq: q.BESTQ, from: p.from, to: p.to }).tanum) };
}
// LT15: { lgnum, tanum } cancels a transfer order that nobody has confirmed. The goods are free again and the requirement is open again.
function LT15(ctx, p) {
  need(ctx, p, 'lgnum', 'tanum'); const { db } = ctx, key = { LGNUM: p.lgnum, TANUM: p.tanum }, h = db.one('LTAK', key), items = db.select('LTAP', { ...key, PQUIT: '' }, { order: 'TAPOS' }); if (!h || h.KQUIT || !items.length) ctx.error('L3', '354', `Transfer order ${p.tanum} already confirmed or cancelled, or cancellat. sent`);
  for (const t of items) {
    const at = (typ, pla) => db.one('LQUA', { LGNUM: p.lgnum, LGTYP: typ, LGPLA: pla, MATNR: t.MATNR, CHARG: t.CHARG, BESTQ: t.BESTQ }), a = at(t.VLTYP, t.VLPLA); if (a) { const left = Math.max(0, r3(a.AUSME - t.VSOLM)); db.update('LQUA', { LGNUM: p.lgnum, LQNUM: a.LQNUM }, { AUSME: left, VERME: r3(a.GESME - left) }); }
    const b = at(t.NLTYP, t.NLPLA); if (b) { db.update('LQUA', { LGNUM: p.lgnum, LQNUM: b.LQNUM }, { EINME: Math.max(0, r3(b.EINME - t.VSOLM)) }); if (!b.GESME) quant(ctx, { LGNUM: p.lgnum, LGTYP: t.NLTYP, LGPLA: t.NLPLA, MATNR: t.MATNR, CHARG: t.CHARG, BESTQ: t.BESTQ }, 0); }
    db.update('LTAP', { ...key, TAPOS: t.TAPOS }, { PQUIT: 'X', VORGA: 'ST', QDATU: ctx.date, QZEIT: ctx.time, QNAME: ctx.user });
    if (+h.TBNUM) { const w = { LGNUM: p.lgnum, TBNUM: h.TBNUM, TBPOS: t.TBPOS }, r = db.one('LTBP', w), left = r3(r.TAMEN - t.VSOLM); db.update('LTBP', w, { TAMEN: left, TAMEA: left, ELIKZ: '' }); }
  }
  if (+h.TBNUM) { const tb = { LGNUM: p.lgnum, TBNUM: h.TBNUM }; db.update('LTBK', tb, { STATU: db.select('LTBP', tb).some(b => b.TAMEN > 0) ? 'T' : '' }); }
  db.update('LTAK', key, { KQUIT: 'X', QDATU: ctx.date }); return { tanum: p.tanum, items: items.length };
}
// LS01N: { lgnum, lgtyp, lgpla, lgber, lptyp } a new bin. LS02N: { lgnum, lgtyp, lgpla, removal, placement, reason } blocks it for one direction or both, or frees it again.
function LS01N(ctx, p) {
  need(ctx, p, 'lgnum', 'lgtyp', 'lgpla'); const { db } = ctx; if (!db.count('T301', { LGNUM: p.lgnum, LGTYP: p.lgtyp })) ctx.error('L3', '006', `Control data for storage type ${p.lgtyp} is missing`); const like = db.select('LAGP', { LGNUM: p.lgnum, LGTYP: p.lgtyp }, { order: 'LGPLA', limit: 1 })[0], key = { LGNUM: p.lgnum, LGTYP: p.lgtyp, LGPLA: p.lgpla };
  if (db.count('LAGP', key)) ctx.error('L1', '500', 'Error while creating a storage bin record'); if (p.lgpla.includes('/')) ctx.error('L1', '157', 'The special character "/" must not be used in the storage bin name');
  db.insert('LAGP', { ...key, LGBER: p.lgber || like?.LGBER || '001', LPTYP: p.lptyp || like?.LPTYP || '', MAXQU: like?.MAXQU || 0, KZLER: 'X', UNAME: ctx.user, REIHF: p.lgpla.replace(/\D/g, '').slice(0, 10) }); return key;
}
function LS02N(ctx, p) {
  need(ctx, p, 'lgnum', 'lgtyp', 'lgpla'); const { db } = ctx, key = { LGNUM: p.lgnum, LGTYP: p.lgtyp, LGPLA: p.lgpla }, b = db.one('LAGP', key) || ctx.error('L3', '500', `Storage bin ${p.lgnum} ${p.lgtyp} ${p.lgpla} does not exist`); if (p.removal && b.SKZUA && p.placement && b.SKZUE) ctx.error('L1', '170', `Storage bin ${p.lgpla} is already blocked`);
  db.update('LAGP', key, { ...(p.removal !== undefined && { SKZUA: p.removal ? 'X' : '' }), ...(p.placement !== undefined && { SKZUE: p.placement ? 'X' : '' }), ...(p.reason !== undefined && { SPGRU: p.reason }), UNAME: ctx.user, LAEDT: ctx.date }); return key;
}
export default { LT10, LT15, LS01N, LS02N };
