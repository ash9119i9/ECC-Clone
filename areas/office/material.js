/* MM01: a material is made step by step. Every department adds its own view: K basic data, E purchasing, D MRP, L storage, B accounting, V sales, G costing, A work scheduling, Q quality.
   { matnr? (then views are added to it), mtart, maktx, meins, matkl, mara: { brgew, ... }, views: 'KE', werks, lgort, marc: {}, mard: {}, mbew: { verpr or stprs, bklas, peinh }, sales: { vkorg, vtweg, ... } } -> { matnr } */
import { pad } from '../../core/util.js';
import { add, need, upper } from './kit.js';
const PLANT = 'EDLAGQB', VIEWS = { E: 'Purchasing', D: 'MRP', L: 'Storage', B: 'Accounting', V: 'Sales', G: 'Costing', A: 'Work Scheduling', Q: 'Quality Management' };

function MM01(ctx, p) {
  const { db } = ctx, fresh = !p.matnr || !db.count('MARA', { MATNR: p.matnr }), m = fresh ? null : db.one('MARA', { MATNR: p.matnr }), views = [...new Set((p.views || (fresh ? 'K' : '')) + (fresh ? 'K' : ''))].filter(Boolean);
  const mtart = p.mtart || m?.MTART; need(ctx, { mtart }, 'mtart'); const type = db.one('T134', { MTART: mtart }) || ctx.error('M3', '104', `The material type ${mtart} does not exist`); if (m && p.mtart && p.mtart !== m.MTART) ctx.error('M3', '310', `Material type ${m.MTART} copied from master record`);
  if (!fresh && !views.length) ctx.error('M3', '220', 'Master record already exists');
  for (const v of views) if (v !== 'K' && !(VIEWS[v] && type.PSTAT.includes(v))) ctx.error('M3', '147', `No view ${VIEWS[v] || v} for industry sector ref. M and mat. type ref. ${mtart}`);
  let matnr = p.matnr && pad(p.matnr, 18); const plant = views.filter(v => PLANT.includes(v)), who = { ERSDA: ctx.date, ERNAM: ctx.user };
  if (plant.length) { need(ctx, p, 'werks'); if (!db.count('T001W', { WERKS: p.werks })) ctx.error('M3', '102', `Plant ${p.werks} does not exist`); }
  if (fresh) {
    need(ctx, p, 'maktx', 'meins', 'matkl'); if (!db.count('T006', { MSEHI: p.meins })) ctx.error('M3', '334', `Unit of measure ${p.meins} does not exist`); if (!db.count('T023', { MATKL: p.matkl })) ctx.error('00', '058', `Entry ${p.matkl}   does not exist in T023 (check entry)`);
    matnr ||= ctx.number('MATERIALNR', type.NUMKI, { len: 18 }); const a = upper(p.mara);
    add(ctx, 'MATERIAL', matnr, 'MARA', { MATNR: matnr, ...who, VPSTA: 'K', PSTAT: 'K', MTART: mtart, MBRSH: 'M', MATKL: p.matkl, MEINS: p.meins, GEWEI: a.BRGEW ? 'KG' : '', ...a });
    db.insert('MAKT', { MATNR: matnr, SPRAS: 'E', MAKTX: p.maktx.slice(0, 40), MAKTG: p.maktx.toUpperCase().slice(0, 40) }); db.insert('MARM', { MATNR: matnr, MEINH: p.meins, UMREZ: 1, UMREN: 1, BRGEW: a.BRGEW || 0, GEWEI: a.BRGEW ? 'KG' : '' });
  }
  const has = db.one('MARA', { MATNR: matnr }), log = (t, w, s) => ctx.updateLogged('MATERIAL', matnr, t, w, s), more = (old, v) => old + v.filter(x => !old.includes(x)).join('');
  if (plant.length) {
    const k = { MATNR: matnr, WERKS: p.werks }, c = db.one('MARC', k), mb = db.one('MBEW', { MATNR: matnr, BWKEY: p.werks, BWTAR: '' }), again = plant.filter(v => v === 'B' ? mb : v === 'L' ? p.lgort && db.count('MARD', { ...k, LGORT: p.lgort }) : c?.PSTAT.includes(v)); if (again.length === plant.length) ctx.error('M3', '307', 'Material already maintained for this transaction/event');
    const { gjahr, monat } = ctx.fiscal(db.one('T001K', { BWKEY: p.werks })?.BUKRS || '1000', ctx.date), now = { LFGJA: gjahr, LFMON: monat }, x = upper(p.marc);
    if (x.EKGRP && !db.count('T024', { EKGRP: x.EKGRP })) ctx.error('00', '058', `Entry ${x.EKGRP}   does not exist in T024 (check entry)`); if (x.DISMM && !db.count('T438A', { DISMM: x.DISMM })) ctx.error('M3', '110', `The MRP type ${x.DISMM} does not exist`);
    if (!c) add(ctx, 'MATERIAL', matnr, 'MARC', { ...k, PSTAT: plant.join(''), PERKZ: 'M', FHORI: '000', ...now, ...x }); else { log('MARC', k, x); db.update('MARC', k, { PSTAT: more(c.PSTAT, plant) }); }
    if (plant.includes('L') && p.lgort) { if (!db.count('T001L', { WERKS: p.werks, LGORT: p.lgort })) ctx.error('M3', '103', `Storage location ${p.lgort} does not exist in plant ${p.werks}`); if (!db.count('MARD', { ...k, LGORT: p.lgort })) add(ctx, 'MATERIAL', matnr, 'MARD', { ...k, LGORT: p.lgort, PSTAT: 'L', ERSDA: ctx.date, ...now, ...upper(p.mard) }); }
    if (plant.includes('B') && !mb) {
      const v = upper(p.mbew), ctrl = v.VPRSV || type.VPRSV || 'V', cls = db.one('T025', { BKLAS: v.BKLAS || '' }) || ctx.error('M3', '129', `The valuation class ${v.BKLAS || ''} does not exist`);
      if (cls.KKREF !== type.KKREF) ctx.error('M3', '180', `Valuation class ${v.BKLAS} not allowed for material type ${mtart}`); if (ctrl === 'V' && !(v.VERPR > 0)) ctx.error('M3', '131', 'With price control V, enter a moving average price'); if (ctrl === 'S' && !(v.STPRS > 0)) ctx.error('M3', '132', 'With price control S, enter a standard price');
      add(ctx, 'MATERIAL', matnr, 'MBEW', { MATNR: matnr, BWKEY: p.werks, BWTAR: '', VPRSV: ctrl, PEINH: 1, ...now, PSTAT: 'B', ...v });
    }
  }
  if (views.includes('V')) {
    need(ctx, p, 'sales'); const s = upper(p.sales), w = { MATNR: matnr, VKORG: s.VKORG || '', VTWEG: s.VTWEG || '' }; if (!db.count('TVTA', { VKORG: w.VKORG, VTWEG: w.VTWEG })) ctx.error('VK', '173', `Sales area ${w.VKORG} ${w.VTWEG} does not exist`); if (db.count('MVKE', w)) ctx.error('M3', '307', 'Material already maintained for this transaction/event');
    add(ctx, 'MATERIAL', matnr, 'MVKE', { ...w, MTPOS: 'NORM', SKTOF: 'X', KTGRM: '01', DWERK: p.werks || '', ...s }); if (!db.count('MLAN', { MATNR: matnr, ALAND: 'IN' })) db.insert('MLAN', { MATNR: matnr, ALAND: 'IN', TAXM1: '1', TAXM2: '1', TAXM3: '1' }); if (!has.MTPOS_MARA) db.update('MARA', { MATNR: matnr }, { MTPOS_MARA: 'NORM' });
  }
  const all = more(has.VPSTA, views); db.update('MARA', { MATNR: matnr }, { VPSTA: all, PSTAT: all, ...(!fresh && { LAEDA: ctx.date, AENAM: ctx.user }) }); return { matnr };
}
export default { MM01 };
