// Smaller parts of selling: sales activities (VBKA) and materials that are replaced in the order entry (KOTD001, KONDD).
import { pad } from '../../core/util.js';
import { put, range } from '../kit.js';

export function settings(sys) {
  range(sys, 'RV_VBKA', '01', '0100000000', '0199999999', { level: 100000000 + sys.rng.fork('area/sales/contacts').int(200, 3000) });
  put(sys, 'T685', { KVEWE: 'D', KAPPL: 'V', KSCHL: 'A001', KOZGF: 'A001' }); put(sys, 'T685T', { SPRAS: 'E', KVEWE: 'D', KAPPL: 'V', KSCHL: 'A001', VTEXT: 'Substitution' });
}
/* VC01 { kunnr, vkorg, vtweg, date, from, to, text, result, next }: a visit or a call. KTAAR 0001 sales call, 0002 telephone call. */
export function VC01(ctx, p) {
  const { db } = ctx, v = db.one('KNVV', { KUNNR: p.kunnr, VKORG: p.vkorg, VTWEG: p.vtweg, SPART: '00' }) || ctx.error('F2', '156', `Customer ${p.kunnr} has not been created for sales area ${p.vkorg} ${p.vtweg} ${p.spart || '00'}`), vbeln = ctx.number('RV_VBKA', '01'), date = p.date || ctx.date;
  db.insert('VBKA', { VBELN: vbeln, ERDAT: ctx.date, ERZET: ctx.time, ERNAM: ctx.user, KTAAR: p.phone ? '0002' : '0001', VBTYP: '1', TRVOG: '9', VKORG: p.vkorg, VTWEG: p.vtweg, SPART: '00', VKBUR: v.VKBUR, VKGRP: v.VKGRP, KTABG: date, KTAEN: date, KTABT: p.from, KTAET: p.to, KTAER: p.result, KTAFK: p.next ? '0001' : '', KTADA: p.next, KTAST: p.next && p.next > ctx.date ? '1' : '3', KTEXT: p.text, KTEXT_MC: p.text.toUpperCase(), KTEXT_MC_LANGU: 'E', KUNNR: p.kunnr, PARVW: 'AG', GBSTK: p.next ? 'A' : 'C', VGBEL: p.vgbel, DIRECTION: p.phone === 'in' ? '1' : '' }); return { vbeln };
}
const known = new WeakMap();
// The material that is sold now instead of the one the customer asks for
export function replacement(db, matnr, date) {
  if (!known.has(db)) { const m = new Map(); for (const k of db.select('KOTD001', { KAPPL: 'V', KSCHL: 'A001' })) { if (!m.has(k.MATWA)) m.set(k.MATWA, []); m.get(k.MATWA).push({ ...k, to: db.one('KONDD', { KNUMH: k.KNUMH }).SMATN }); } known.set(db, m); }
  return known.get(db).get(matnr)?.find(k => k.DATAB <= date && k.DATBI >= date)?.to || matnr;
}
// Some spare parts have a successor from a certain day on
export function successors(sys, spares, days) {
  const { db } = sys, r = sys.rng.fork('area/sales/successors'), left = r.shuffle(spares.filter(g => !g.kar)); let i = 0;
  for (const from of days) { const a = left.shift(), b = a && left.filter(x => x.meins === a.meins && x.tax === a.tax).sort((x, y) => Math.abs(Math.log(x.cost / a.cost)) - Math.abs(Math.log(y.cost / a.cost)))[0]; if (!b) return; left.splice(left.indexOf(b), 1); const nr = pad(9900000000 + ++i, 10);
    db.insert('KOTD001', { KAPPL: 'V', KSCHL: 'A001', MATWA: a.matnr, DATAB: from, DATBI: '99991231', KNUMH: nr }); db.insert('KONDD', { KNUMH: nr, SMATN: b.matnr, MEINS: b.meins, SUGRD: '0001' }); }
}
