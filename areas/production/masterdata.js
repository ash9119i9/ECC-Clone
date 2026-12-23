// Small changes of master data by the engineers: blocking of parts (MM17), quantities in BOMs (CS02), times in routings (CA02).
import { forget } from './structure.js';
// Mass change of the plant status of materials. Needs a status from T141.
function MM17(ctx, { matnrs, werks = '1010', mmsta }) {
  const { db } = ctx; if (mmsta && !db.count('T141', { MMSTA: mmsta })) ctx.error('ME', '052', `Material status ${mmsta} is not defined`);
  for (const matnr of matnrs) { if (!db.count('MARC', { MATNR: matnr, WERKS: werks })) ctx.error('M3', '351', `Material ${matnr} not maintained in plant ${werks}`); ctx.updateLogged('MATERIAL', matnr, 'MARC', { MATNR: matnr, WERKS: werks }, { MMSTA: mmsta, MMSTD: ctx.date }); db.update('MARA', { MATNR: matnr }, { LAEDA: ctx.date, AENAM: ctx.user }); } return { changed: matnrs.length };
}
function CS02(ctx, { matnr, werks = '1010', stlal = '01', idnrk, menge, ausch }) {
  const { db } = ctx, m = db.one('MAST', { MATNR: matnr, WERKS: werks, STLAN: '1', STLAL: stlal }); if (!m) ctx.error('29', '257', `No BOM exists for material ${matnr} in plant ${werks}`); const p = db.select('STPO', { STLTY: 'M', STLNR: m.STLNR, IDNRK: idnrk })[0]; if (!p) ctx.error('29', '003', `${idnrk} is not a component of BOM ${m.STLNR}`);
  const key = { STLTY: 'M', STLNR: m.STLNR, STLKN: p.STLKN, STPOZ: p.STPOZ }; ctx.updateLogged('STUE', 'M' + m.STLNR, 'STPO', key, { ...(menge && { MENGE: menge }), ...(ausch !== undefined && { AUSCH: ausch }) }); db.update('STPO', key, { AEDAT: ctx.date, AENAM: ctx.user }); db.update('STKO', { STLTY: 'M', STLNR: m.STLNR, STLAL: stlal }, { AEDAT: ctx.date, AENAM: ctx.user }); forget(db); return { stlnr: m.STLNR };
}
function CA02(ctx, { plnnr, vornr, setup, mach, labour }) {
  const { db } = ctx, o = db.select('PLPO', { PLNTY: 'N', PLNNR: plnnr, VORNR: vornr })[0]; if (!o) ctx.error('QM', '027', `Operation ${vornr} does not exist in routing group ${plnnr}`);
  const key = { PLNTY: 'N', PLNNR: plnnr, PLNKN: o.PLNKN, ZAEHL: o.ZAEHL }; ctx.updateLogged('PLAN', 'N' + plnnr, 'PLPO', key, { ...(setup !== undefined && { VGW01: setup }), ...(mach !== undefined && { VGW02: mach }), ...(labour !== undefined && { VGW03: labour }) }); db.update('PLPO', key, { AEDAT: ctx.date, AENAM: ctx.user }); forget(db); return { plnnr };
}
export default { MM17, CS02, CA02 };
