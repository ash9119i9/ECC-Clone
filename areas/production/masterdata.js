// Small changes of master data by the engineers: blocking of parts (MM17), quantities in BOMs (CS02), times in routings (CA02).
import { pad, r3 } from '../../core/util.js';
import { forget } from './structure.js';
// Mass change of the plant status of materials. Needs a status from T141.
function MM17(ctx, { matnrs, werks = '1010', mmsta }) {
  const { db } = ctx; if (mmsta && !db.count('T141', { MMSTA: mmsta })) ctx.error('MM', '209', `The plant-specific material status ${mmsta} does not exist`);
  for (const matnr of matnrs) { if (!db.count('MARC', { MATNR: matnr, WERKS: werks })) ctx.error('M3', '351', `Material ${matnr} not maintained in plant ${werks}`); ctx.updateLogged('MATERIAL', matnr, 'MARC', { MATNR: matnr, WERKS: werks }, { MMSTA: mmsta, MMSTD: ctx.date }); db.update('MARA', { MATNR: matnr }, { LAEDA: ctx.date, AENAM: ctx.user }); } return { changed: matnrs.length };
}
// CC01 { aennr?, text, reason, datuv }: a change number (AENR). What is changed under it is valid from that day.
function CC01(ctx, p) {
  const { db } = ctx, aennr = p.aennr || pad(BigInt(db.query('SELECT MAX("AENNR") n FROM "AENR"')[0].n || 500000000000) + 1n, 12); if (db.count('AENR', { AENNR: aennr })) ctx.error('CC', '004', `Change number ${aennr} already exists`);
  db.insert('AENR', { AENNR: aennr, AENST: '01', DATUV: p.datuv || ctx.date, ANDAT: ctx.date, ANNAM: ctx.user, AETXT: p.text, AEGRU: p.reason, AEFUN: '' }); return { aennr };
}
/* CS02 { matnr, idnrk, menge?, ausch? } corrects an item. With to and aennr the item is replaced by another material from the date of the change number on: the old item gets a deletion entry in STAS, the new one starts that day.
   Orders that exist already keep their own list of parts (RESB).
   bmeng without idnrk changes the base quantity in the header, for which all items count. drop with aennr takes the item out from the date of the change number on, without another one in its place, add with aennr puts a new one in. */
function replace(ctx, m, p, { to, menge, aennr, werks }) {
  const { db } = ctx, c = db.one('AENR', { AENNR: aennr || '' }); if (!c) ctx.error('CC', '005', `Change number ${aennr || ''} does not exist`); const x = db.one('MARA', { MATNR: to }); if (!x || !db.count('MARC', { MATNR: to, WERKS: werks })) ctx.error('M3', '351', `Material ${to} not maintained in plant ${werks}`);
  const bom = { STLTY: 'M', STLNR: m.STLNR }, most = (t, f) => +(db.query(`SELECT MAX("${f}") n FROM "${t}" WHERE "MANDT"=? AND "STLTY"='M' AND "STLNR"=?`, db.mandt, m.STLNR)[0].n || 0), who = { DATUV: c.DATUV, AENNR: aennr, ANDAT: ctx.date, ANNAM: ctx.user }, node = most('STPO', 'STLKN') + 1, z = Math.max(node, most('STAS', 'STASZ') + 1), { MANDT, ...old } = p;
  db.insert('STAS', { ...bom, STLAL: m.STLAL, STLKN: p.STLKN, STASZ: z, LKENZ: 'X', ...who }); db.insert('STPO', { ...old, STLKN: node, STPOZ: node, ...who, AEDAT: '', AENAM: '', VGKNT: p.STLKN, VGPZL: p.STPOZ, IDNRK: to, MEINS: x.MEINS, MENGE: menge || p.MENGE }); db.insert('STAS', { ...bom, STLAL: m.STLAL, STLKN: node, STASZ: z + 1, ...who });
  if (!db.count('AEOI', { AENNR: aennr, AETYP: '01', OBJKT: 'M' + m.STLNR })) db.insert('AEOI', { AENNR: aennr, AETYP: '01', OBJKT: 'M' + m.STLNR, ANDAT: ctx.date, ANNAM: ctx.user });
  const key = (t, ...k) => db.mandt + 'M' + m.STLNR + k.join(''); ctx.changeDoc('STUE', 'M' + m.STLNR, [{ tab: 'STAS', key: key('STAS', m.STLAL, pad(p.STLKN, 8), pad(z, 8)), field: 'KEY', ind: 'I' }, { tab: 'STPO', key: key('STPO', pad(node, 8), pad(node, 8)), field: 'KEY', ind: 'I' }, { tab: 'STAS', key: key('STAS', m.STLAL, pad(node, 8), pad(z + 1, 8)), field: 'KEY', ind: 'I' }]);
  db.update('STKO', { ...bom, STLAL: m.STLAL }, { AEDAT: ctx.date, AENAM: ctx.user }); forget(db); return { stlnr: m.STLNR, node, menge: r3(menge || p.MENGE) };
}
function takeOut(ctx, m, p, aennr) {
  const { db } = ctx, c = db.one('AENR', { AENNR: aennr || '' }); if (!c) ctx.error('CC', '005', `Change number ${aennr || ''} does not exist`); const bom = { STLTY: 'M', STLNR: m.STLNR }, z = +(db.query(`SELECT MAX("STASZ") n FROM "STAS" WHERE "MANDT"=? AND "STLTY"='M' AND "STLNR"=?`, db.mandt, m.STLNR)[0].n || 0) + 1, who = { DATUV: c.DATUV, AENNR: aennr, ANDAT: ctx.date, ANNAM: ctx.user };
  db.insert('STAS', { ...bom, STLAL: m.STLAL, STLKN: p.STLKN, STASZ: z, LKENZ: 'X', ...who }); if (!db.count('AEOI', { AENNR: aennr, AETYP: '01', OBJKT: 'M' + m.STLNR })) db.insert('AEOI', { AENNR: aennr, AETYP: '01', OBJKT: 'M' + m.STLNR, ANDAT: ctx.date, ANNAM: ctx.user });
  ctx.changeDoc('STUE', 'M' + m.STLNR, [{ tab: 'STAS', key: db.mandt + 'M' + m.STLNR + m.STLAL + pad(p.STLKN, 8) + pad(z, 8), field: 'KEY', ind: 'I' }]); db.update('STKO', { ...bom, STLAL: m.STLAL }, { AEDAT: ctx.date, AENAM: ctx.user }); forget(db); return { stlnr: m.STLNR, node: p.STLKN };
}
function putIn(ctx, m, { add, menge, aennr, werks }) {
  const { db } = ctx, c = db.one('AENR', { AENNR: aennr || '' }); if (!c) ctx.error('CC', '005', `Change number ${aennr || ''} does not exist`); const x = db.one('MARA', { MATNR: add }); if (!x || !db.count('MARC', { MATNR: add, WERKS: werks })) ctx.error('M3', '351', `Material ${add} not maintained in plant ${werks}`); if (!(menge > 0)) ctx.error('00', '055', 'Fill in all required entry fields');
  const bom = { STLTY: 'M', STLNR: m.STLNR }, most = (t, f) => +(db.query(`SELECT MAX("${f}") n FROM "${t}" WHERE "MANDT"=? AND "STLTY"='M' AND "STLNR"=?`, db.mandt, m.STLNR)[0].n || 0), who = { DATUV: c.DATUV, AENNR: aennr, ANDAT: ctx.date, ANNAM: ctx.user }, node = most('STPO', 'STLKN') + 1, z = most('STAS', 'STASZ') + 1;
  db.insert('STPO', { ...bom, STLKN: node, STPOZ: node, ...who, IDNRK: add, POSTP: 'L', POSNR: pad((most('STPO', 'POSNR') / 10 | 0) * 10 + 10, 4), MEINS: x.MEINS, MENGE: menge, SANFE: 'X', SANKA: 'X' }); db.insert('STAS', { ...bom, STLAL: m.STLAL, STLKN: node, STASZ: z, ...who }); if (!db.count('AEOI', { AENNR: aennr, AETYP: '01', OBJKT: 'M' + m.STLNR })) db.insert('AEOI', { AENNR: aennr, AETYP: '01', OBJKT: 'M' + m.STLNR, ANDAT: ctx.date, ANNAM: ctx.user });
  ctx.changeDoc('STUE', 'M' + m.STLNR, [{ tab: 'STPO', key: db.mandt + 'M' + m.STLNR + pad(node, 8) + pad(node, 8), field: 'KEY', ind: 'I' }, { tab: 'STAS', key: db.mandt + 'M' + m.STLNR + m.STLAL + pad(node, 8) + pad(z, 8), field: 'KEY', ind: 'I' }]); db.update('STKO', { ...bom, STLAL: m.STLAL }, { AEDAT: ctx.date, AENAM: ctx.user }); forget(db); return { stlnr: m.STLNR, node };
}
function CS02(ctx, { matnr, werks = '1010', stlal = '01', idnrk, menge, ausch, to, aennr, bmeng, drop, add }) {
  const { db } = ctx, m = db.one('MAST', { MATNR: matnr, WERKS: werks, STLAN: '1', STLAL: stlal }); if (!m) ctx.error('29', '257', 'No BOM exists for material/plant');
  if (bmeng && !idnrk) { for (const k of db.select('STKO', { STLTY: 'M', STLNR: m.STLNR, STLAL: stlal })) { const key = { STLTY: 'M', STLNR: m.STLNR, STLAL: stlal, STKOZ: k.STKOZ }; ctx.updateLogged('STUE', 'M' + m.STLNR, 'STKO', key, { BMENG: bmeng }); db.update('STKO', key, { AEDAT: ctx.date, AENAM: ctx.user }); } forget(db); return { stlnr: m.STLNR }; }
  if (add) return putIn(ctx, m, { add, menge, aennr, werks });
  const p = db.select('STPO', { STLTY: 'M', STLNR: m.STLNR, IDNRK: idnrk })[0]; if (!p) ctx.error('CX', '061', `Material '${idnrk}' is not a component of the BOM`);
  if (to) return replace(ctx, m, p, { to, menge, aennr, werks }); if (drop) return takeOut(ctx, m, p, aennr);
  const key = { STLTY: 'M', STLNR: m.STLNR, STLKN: p.STLKN, STPOZ: p.STPOZ }; ctx.updateLogged('STUE', 'M' + m.STLNR, 'STPO', key, { ...(menge && { MENGE: menge }), ...(ausch !== undefined && { AUSCH: ausch }) }); db.update('STPO', key, { AEDAT: ctx.date, AENAM: ctx.user }); db.update('STKO', { STLTY: 'M', STLNR: m.STLNR, STLAL: stlal }, { AEDAT: ctx.date, AENAM: ctx.user }); forget(db); return { stlnr: m.STLNR };
}
function CA02(ctx, { plnnr, vornr, setup, mach, labour }) {
  const { db } = ctx, o = db.select('PLPO', { PLNTY: 'N', PLNNR: plnnr, VORNR: vornr })[0]; if (!o) ctx.error('QM', '027', `Operation ${vornr} does not exist for order in routing ${plnnr}`);
  const key = { PLNTY: 'N', PLNNR: plnnr, PLNKN: o.PLNKN, ZAEHL: o.ZAEHL }; ctx.updateLogged('PLAN', 'N' + plnnr, 'PLPO', key, { ...(setup !== undefined && { VGW01: setup }), ...(mach !== undefined && { VGW02: mach }), ...(labour !== undefined && { VGW03: labour }) }); db.update('PLPO', key, { AEDAT: ctx.date, AENAM: ctx.user }); forget(db); return { plnnr };
}
export default { MM17, CC01, CS02, CA02 };
