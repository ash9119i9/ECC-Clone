/* Counting bins in warehouse 101: LI01N makes the count document (LINK, LINV), LI11N enters what was found, LI20 corrects the bins, LI21 corrects the stock.
   Between LI20 and LI21 a difference waits in bin DIFF of area 999, so all quants together always equal the stock. */
import { pad, r3 } from '../../core/util.js';
import { goodsMovement } from '../../modules/mm-inventory.js';
import { quant } from './warehouse.js';
const DIFF = { LGTYP: '999', LGPLA: 'DIFF' };
const head = (ctx, p) => ctx.db.one('LINK', { LGNUM: p.lgnum, IVNUM: p.ivnum }) || ctx.error('L4', '021', `Inventory document ${p.ivnum} does not exist`);

// LI01N { lgnum, lgtyp, bins, counter }
function LI01N(ctx, p) {
  const { db } = ctx, quants = p.bins.flatMap(b => db.select('LQUA', { LGNUM: p.lgnum, LGTYP: p.lgtyp, LGPLA: b }, { order: 'LQNUM' })); if (!quants.length) ctx.error('L4', '002', 'Nothing to count in these bins');
  const key = { LGNUM: p.lgnum, IVNUM: ctx.number('LVS_IVNUM', '01', { sub: p.lgnum }) }, KZINV = db.one('T331', { LGNUM: p.lgnum, LGTYP: p.lgtyp })?.KZINV;
  db.insert('LINK', { ...key, ISTAT: 'N', NVERS: '00', LGTYP: p.lgtyp, PDATU: ctx.date, IVAKT: 'X', UNAME: p.counter });
  quants.forEach((q, i) => { const pos = pad(i + 1, 4); db.insert('LINV', { ...key, IVPOS: pos, LQNUM: q.LQNUM, NANUM: '00', ISTAT: 'N', NVERS: '00', ISEIT: pad(Math.floor(i / 20) + 1, 4), LGTYP: q.LGTYP, LGPLA: q.LGPLA, MATNR: q.MATNR, WERKS: q.WERKS, LGORT: q.LGORT, CHARG: q.CHARG, MEINS: q.MEINS, ALTME: q.MEINS, UMREZ: 1, UMREN: 1, BESTQ: q.BESTQ, WDATU: q.WDATU, VFDAT: q.VFDAT, KZINV });
    db.update('LAGP', { LGNUM: p.lgnum, LGTYP: q.LGTYP, LGPLA: q.LGPLA }, { IVNUM: key.IVNUM, IVPOS: pos }); });
  return { ivnum: key.IVNUM, items: quants.length };
}
// LI11N { lgnum, ivnum, counts: found => quantity }. A quant that moved in the meantime is not counted.
function LI11N(ctx, p) {
  const { db } = ctx, h = head(ctx, p), key = { LGNUM: p.lgnum, IVNUM: p.ivnum }; if (h.ISTAT !== 'N') ctx.error('L4', '051', `Inventory document ${p.ivnum} is already counted`); let n = 0;
  for (const x of db.select('LINV', key, { order: 'IVPOS' })) {
    const w = { ...key, IVPOS: x.IVPOS, LQNUM: x.LQNUM, NANUM: x.NANUM }, q = db.one('LQUA', { LGNUM: p.lgnum, LQNUM: x.LQNUM }), menge = q && !q.EINME && !q.AUSME ? p.counts[x.IVPOS] ?? q.GESME : null;
    if (menge === null) { db.update('LINV', w, { ISTAT: 'S' }); continue; } db.update('LINV', w, { ISTAT: 'Z', MENGE: menge, MENGA: menge, GESME: q.GESME, IDATU: ctx.date, UNAME: ctx.user }); n++;
  }
  db.update('LINK', key, { ISTAT: 'Z' }); return { counted: n };
}
// LI20 { lgnum, ivnum }
function LI20(ctx, p) {
  const { db } = ctx, h = head(ctx, p), key = { LGNUM: p.lgnum, IVNUM: p.ivnum }; if (h.ISTAT !== 'Z') ctx.error('L4', '064', `Inventory document ${p.ivnum} is not counted yet`); let n = 0;
  for (const x of db.select('LINV', { ...key, ISTAT: 'Z' }, { order: 'IVPOS' })) {
    const d = r3(x.MENGE - x.GESME), k = { LGNUM: p.lgnum, MATNR: x.MATNR, WERKS: x.WERKS, LGORT: x.LGORT, CHARG: x.CHARG, BESTQ: x.BESTQ, MEINS: x.MEINS, VFDAT: x.VFDAT, WDATU: x.WDATU };
    if (d) { quant(ctx, { ...k, LGTYP: x.LGTYP, LGPLA: x.LGPLA }, d); quant(ctx, { ...k, ...DIFF }, -d); n++; }
    db.update('LINV', { ...key, IVPOS: x.IVPOS, LQNUM: x.LQNUM, NANUM: x.NANUM }, { ISTAT: 'L' }); db.update('LAGP', { LGNUM: p.lgnum, LGTYP: x.LGTYP, LGPLA: x.LGPLA }, { IDATU: x.IDATU }); if (db.count('LQUA', { LGNUM: p.lgnum, LQNUM: x.LQNUM })) db.update('LQUA', { LGNUM: p.lgnum, LQNUM: x.LQNUM }, { IDATU: x.IDATU, IVNUM: p.ivnum, IVPOS: x.IVPOS });
  }
  db.update('LINK', key, { ISTAT: 'L', IVAKT: '' }); return { differences: n };
}
// LI21 { lgnum }: what waits in the difference area is posted as found (701) or missing (702)
function LI21(ctx, p) {
  const docs = []; for (const less of [true, false]) {
    const items = ctx.db.select('LQUA', { LGNUM: p.lgnum, ...DIFF, BESTQ: '', GESME: { op: less ? '>' : '<', v: 0 } }, { order: 'LQNUM' }).map(q => ({ matnr: q.MATNR, werks: q.WERKS, lgort: q.LGORT, charg: q.CHARG || undefined, menge: Math.abs(q.GESME) })); if (!items.length) continue;
    docs.push(goodsMovement(ctx, { bwart: less ? '702' : '701', bktxt: 'Bin count ' + p.lgnum, lvs: true, items }).mblnr);
  }
  return { docs };
}
export default { LI01N, LI11N, LI20, LI21 };
