// Plant maintenance: technical objects, notifications, orders, maintenance plans.
import { addDays, r2, r3, pad, sum, weekday } from '../../core/util.js';
import { coPost, status, isStatus, balance, orderObject, activityObject } from '../co.js';
import { goodsMovement } from '../../modules/mm-inventory.js';
import { LABOUR, TYPES } from './settings.js';

const END = '99991231', only = (db, t, row) => Object.fromEntries(Object.entries(row).filter(([k]) => db.table(t).byName[k]));
// The next free value of an internal key without a number range object that we know for sure.
export const nextKey = (db, table, field, len, from = 1) => { const f = pad(from, len), r = db.select(table, { [field]: { op: '>=', v: f } }, { order: `"${field}" DESC`, limit: 1, fields: [field] })[0]; return r ? pad(BigInt(r[field]) + 1n, len) : f; };
const reservation = ctx => ctx.db.count('NRIV', { OBJECT: 'RESB', NRRANGENR: '01' }) ? ctx.number('RESB', '01') : nextKey(ctx.db, 'RESB', 'RSNUM', 10);
// The first status of an object also writes its header, with the right object type.
export function setStatus(ctx, objnr, obtyp, on, off) { if (on.includes('I0001') || obtyp === 'QMI') { if (!ctx.db.count('JSTO', { OBJNR: objnr })) ctx.db.insert('JSTO', { OBJNR: objnr, OBTYP: obtyp, CHGKZ: 'X' }); } status(ctx, objnr, on, off); }
// Only the needed fields of one row. These tables are wide and read often.
const get = (db, t, w, fields) => db.select(t, w, { fields: fields.split(' '), limit: 1 })[0];
const equipmentObject = equnr => 'IE' + equnr;
export const placeOf = (db, equnr, date) => db.select('EQUZ', { EQUNR: equnr, DATBI: { op: '>=', v: date } }, { order: 'DATBI', limit: 1 })[0];

// ---------- Technical objects ----------
const location = (ctx, row) => { const iloan = nextKey(ctx.db, 'ILOA', 'ILOAN', 12); ctx.db.insert('ILOA', { KOKRS: '1000', BUKRS: '1000', OWNER: '1', ...row, ILOAN: iloan }); return iloan; };
export function IL01(ctx, p) {
  const { db } = ctx; if (db.count('IFLOT', { TPLNR: p.tplnr })) ctx.error('IL', '101', `Functional location ${p.tplnr} already exists`); if (p.parent && !db.count('IFLOT', { TPLNR: p.parent })) ctx.error('IL', '100', `Functional location ${p.parent} does not exist`);
  const objnr = 'IF' + p.tplnr.slice(0, 20), iloan = location(ctx, { TPLNR: p.tplnr, SWERK: p.werks, BEBER: p.beber, KOSTL: p.kostl, ABCKZ: p.abckz });
  db.insert('IFLOT', { TPLNR: p.tplnr, MLANG: 'E', TPLKZ: 'RP', FLTYP: 'M', TPLMA: p.parent, ERDAT: ctx.date, ERNAM: ctx.user, DATAB: ctx.date, IEQUI: 'X', IWERK: p.werks, INGRP: '100', ILOAN: iloan, OBJNR: objnr }); db.insert('IFLOTX', { TPLNR: p.tplnr, SPRAS: 'E', PLTXT: p.text, PLTXU: p.text.toUpperCase() });
  setStatus(ctx, objnr, 'IFL', ['I0001']); return { tplnr: p.tplnr, iloan };
}
export function IE01(ctx, p) {
  const { db } = ctx, equnr = ctx.number('EQUIP_NR', '01', { len: 18 }), f = db.one('IFLOT', { TPLNR: p.tplnr }) || ctx.error('IL', '100', `Functional location ${p.tplnr} does not exist`), l = db.one('ILOA', { ILOAN: f.ILOAN });
  const iloan = location(ctx, { TPLNR: p.tplnr, SWERK: l.SWERK, BEBER: l.BEBER, KOSTL: p.kostl ?? l.KOSTL, ABCKZ: p.abckz, ANLNR: p.anln1, ANLUN: p.anln1 ? p.anln2 || '0000' : '', TPLNRI: 'H' });
  db.insert('EQUI', { EQUNR: equnr, ERDAT: ctx.date, ERNAM: ctx.user, EQASP: 'E', EQTYP: 'M', EQART: p.eqart, INVNR: p.invnr, ANSDT: p.ansdt, ANSWT: p.answt, WAERS: 'INR', HERST: p.herst, HERLD: 'IN', SERGE: p.serge, TYPBZ: p.typbz, BAUJJ: p.ansdt?.slice(0, 4), INBDT: p.inbdt || p.ansdt, OBJNR: equipmentObject(equnr), MATNR: p.matnr, SERNR: p.matnr ? p.sernr || equnr : '', S_EQUI: 'X', S_SERIAL: p.matnr ? 'X' : '' });
  db.insert('EQKT', { EQUNR: equnr, SPRAS: 'E', EQKTX: p.text, EQKTU: p.text.toUpperCase() });
  db.insert('EQUZ', { EQUNR: equnr, DATBI: END, EQLFN: '001', EQUZN: '001', ERDAT: ctx.date, ERNAM: ctx.user, ESTAI: 'I', DATAB: p.inbdt || p.ansdt || ctx.date, IWERK: l.SWERK, INGRP: '100', PM_OBJTY: 'A', GEWRK: p.gewrk, ILOAN: iloan, TIDNR: p.tidnr });
  setStatus(ctx, equipmentObject(equnr), 'IEQ', ['I0001', 'I0100']); return { equnr, iloan };
}
// Moves equipment to another place, changes its cost centre or takes it out of use. A new time segment keeps the old place.
export function IE02(ctx, p) {
  const { db } = ctx, e = get(db, 'EQUI', { EQUNR: p.equnr }, 'EQUNR OBJNR') || ctx.error('IE', '063', `Equipment ${p.equnr} does not exist`), z = placeOf(db, p.equnr, ctx.date);
  if (p.inactive) { setStatus(ctx, e.OBJNR, 'IEQ', ['I0320']); ctx.updateLogged('EQUI', p.equnr, 'EQUI', { EQUNR: p.equnr }, { AEDAT: ctx.date, AENAM: ctx.user }); return { equnr: p.equnr }; }
  const old = db.one('ILOA', { ILOAN: z.ILOAN }), f = p.tplnr && (db.one('IFLOT', { TPLNR: p.tplnr }) || ctx.error('IL', '100', `Functional location ${p.tplnr} does not exist`)), l = f ? db.one('ILOA', { ILOAN: f.ILOAN }) : old;
  const iloan = location(ctx, { ...old, TPLNR: p.tplnr || old.TPLNR, SWERK: l.SWERK, BEBER: l.BEBER, KOSTL: p.kostl ?? l.KOSTL });
  db.delete('EQUZ', { EQUNR: p.equnr, DATBI: z.DATBI, EQLFN: z.EQLFN }); db.insert('EQUZ', { ...z, DATBI: addDays(ctx.date, -1), AEDAT: ctx.date, AENAM: ctx.user }); db.insert('EQUZ', { ...z, DATAB: ctx.date, ILOAN: iloan, IWERK: l.SWERK, EQUZN: pad(+z.EQUZN + 1, 3), ERDAT: ctx.date, ERNAM: ctx.user });
  ctx.changeDoc('EQUI', p.equnr, [{ tab: 'EQUZ', key: db.mandt + p.equnr + END, field: 'ILOAN', old: z.ILOAN, new: iloan, ind: 'U' }]); return { equnr: p.equnr, iloan };
}

// ---------- Notifications ----------
// The view VIQMEL shows QMEL, QMIH (equipment and breakdown) and ILOA (place) together. Each field goes to its own table.
const both = (db, qmnum, set) => { for (const t of ['QMEL', 'QMIH']) { const x = only(db, t, set); if (Object.keys(x).length) db.update(t, { QMNUM: qmnum }, x); } };
const notification = qmart => (ctx, p) => {
  const { db } = ctx, type = db.one('TQ80', { QMART: p.qmart || qmart }) || ctx.error('IM', '421', 'Notification type is not defined'), qmnum = ctx.number('QMEL_NR', '01', { len: 12 }), objnr = 'QM' + qmnum;
  const e = get(db, 'EQUI', { EQUNR: p.equnr }, 'EQUNR OBJNR') || ctx.error('IE', '063', `Equipment ${p.equnr} does not exist`), z = placeOf(db, p.equnr, ctx.date), l = db.one('ILOA', { ILOAN: z.ILOAN }), pr = db.one('T356', { ARTPR: type.ARTPR, PRIOK: p.priok || '3' }), from = p.ausvn || ctx.date;
  if (isStatus(db, e.OBJNR, 'I0320')) ctx.error('BS', '013', `System status INAC is active (IEQ ${p.equnr})`);
  const row = { QMNUM: qmnum, QMART: type.QMART, QMTXT: p.qmtxt, ARTPR: type.ARTPR, PRIOK: p.priok || '3', ERNAM: ctx.user, ERDAT: ctx.date, ERZEIT: ctx.time, MZEIT: ctx.time, QMDAT: ctx.date, QMNAM: ctx.user, STRMN: ctx.date, LTRMN: addDays(ctx.date, Number(pr.TAGEN)), OBJNR: objnr, FEKNZ: p.fecod ? 'X' : '', MAKNZ: p.task ? 'X' : '', HERKZ: type.HERKZ, MAWERK: l.SWERK, KZMLA: 'E', MATNR: '' };
  db.insert('QMEL', row);
  db.insert('QMIH', { QMNUM: qmnum, IWERK: z.IWERK, ILOAN: z.ILOAN, EQUNR: p.equnr, INGRP: z.INGRP, MSAUS: p.breakdown ? 'X' : '', AUSVN: from, AUZTV: p.auztv || ctx.time, MAUEH: 'STD', SCREENTY: '' });
  const who = { ERNAM: ctx.user, ERDAT: ctx.date, ERZEIT: ctx.time };
  if (p.fecod) { db.insert('QMFE', { QMNUM: qmnum, FENUM: '0001', ...who, FETXT: p.fetxt, FEKAT: 'C', FEGRP: p.group, FECOD: p.fecod, OTKAT: 'B', OTGRP: p.group, OTEIL: p.oteil, POSNR: '0001', ANZFEHLER: 1, KZMLA: 'E' }); if (p.urcod) db.insert('QMUR', { QMNUM: qmnum, FENUM: '0001', URNUM: '0001', ...who, URKAT: '5', URGRP: 'GENERAL', URCOD: p.urcod, QURNUM: '0001', KZMLA: 'E' }); }
  if (p.task) db.insert('QMSM', { QMNUM: qmnum, MANUM: '0001', MNKAT: '2', MNGRP: 'GENERAL', MNCOD: p.task, ...who, PSTER: ctx.date, PETER: row.LTRMN, QSMNUM: '0001', KZMLA: 'E' });
  setStatus(ctx, objnr, 'QMI', [p.aufnr ? 'I0070' : 'I0068', ...(p.aufnr ? ['I0071'] : [])]); if (p.aufnr) both(db, qmnum, { AUFNR: p.aufnr });
  return { qmnum };
};
// IW22 { qmnum, ausbs?, auztb? }: completes a notification: end of the breakdown (now, if nothing is given), cause, status.
const hoursBetween = (d1, t1, d2, t2) => { const ms = (d, t) => Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6), +t.slice(0, 2), +t.slice(2, 4)); return (ms(d2, t2) - ms(d1, t1)) / 36e5; };
export function IW22(ctx, p) {
  const { db } = ctx, v = get(db, 'VIQMEL', { QMNUM: p.qmnum }, 'OBJNR MSAUS AUSVN AUZTV MAKNZ') || ctx.error('IM', '502', `Notification ${p.qmnum} does not exist`); if (isStatus(db, v.OBJNR, 'I0072')) ctx.error('IM', '408', `Notification ${p.qmnum} is already completed`);
  const end = p.ausbs || ctx.date, at = p.ausbs ? p.auztb : ctx.time, h = v.MSAUS ? hoursBetween(v.AUSVN, v.AUZTV, end, at) : 0; if (h < 0) ctx.error('IM', '472', 'Malfunction end is before malfunction start');
  both(db, p.qmnum, { QMDAB: ctx.date, QMZAB: ctx.time, BEZDT: ctx.date, BEZUR: ctx.time, AENAM: ctx.user, AEDAT: ctx.date, ...(v.MSAUS && { AUSBS: end, AUZTB: at, AUSZT: Math.round(h * 3600) }) }); // the length of the breakdown is kept in seconds
  if (v.MAKNZ) db.update('QMSM', { QMNUM: p.qmnum }, { ERLNAM: ctx.user, ERLDAT: ctx.date, ERLZEIT: ctx.time }); setStatus(ctx, v.OBJNR, 'QMI', ['I0072'], ['I0068', 'I0070']); return { qmnum: p.qmnum };
}

// ---------- Orders ----------
/* IW31 { auart, equnr, ktext, priok, gstrp, gltrp, qmnum?, ops: [{ text, hours, persons, steus }], parts: [{ matnr, menge }], plan?: { warpl, abnum, wapos }, release? } -> { aufnr }
   Operations with control key PM03 are done by a supplier. The rule sends the costs to the cost centre of the equipment, or to maintenance itself when it has none. */
export function IW31(ctx, p) {
  const { db } = ctx, type = db.one('T003O', { AUART: p.auart }); if (type?.AUTYP !== '30') ctx.error('KO', '023', `Order type ${p.auart} has invalid order category`);
  const e = get(db, 'EQUI', { EQUNR: p.equnr }, 'EQUNR OBJNR') || ctx.error('IE', '063', `Equipment ${p.equnr} does not exist`), z = placeOf(db, p.equnr, ctx.date), l = db.one('ILOA', { ILOAN: z.ILOAN }); if (isStatus(db, e.OBJNR, 'I0320')) ctx.error('BS', '013', `System status INAC is active (IEQ ${p.equnr})`);
  const aufnr = ctx.number('AUFTRAG', type.NUMKR, { len: 12 }), objnr = orderObject(aufnr), werks = l.SWERK, own = LABOUR.kostl[werks], cc = l.KOSTL || own, prctr = db.select('CSKS', { KOKRS: '1000', KOSTL: cc, DATBI: { op: '>=', v: ctx.date } }, { fields: ['PRCTR'], limit: 1 })[0]?.PRCTR || '';
  const start = p.gstrp || ctx.date, end = p.gltrp || start, aufpl = ctx.number('AUFPL', '01'), rsnum = p.parts?.length ? reservation(ctx) : '', stamp = { ERNAM: ctx.user, ERDAT: ctx.date };
  db.insert('AUFK', { AUFNR: aufnr, AUART: p.auart, AUTYP: '30', ...stamp, ERFZEIT: ctx.time, KTEXT: p.ktext, BUKRS: l.BUKRS, WERKS: werks, KOKRS: '1000', WAERS: 'INR', KOSTV: own, STDAT: ctx.date, ASTNR: '00', PHAS0: 'X', OBJNR: objnr, PRCTR: prctr, SCOPE: 'OC', VAPLZ: db.select('CRHD', { OBJTY: 'A', OBJID: z.GEWRK }, { fields: ['ARBPL'], limit: 1 })[0]?.ARBPL, WAWRK: werks });
  db.insert('AFKO', { AUFNR: aufnr, GSTRP: start, GLTRP: end, GSTRS: start, GLTRS: end, AUFPL: aufpl, RSNUM: rsnum, GAMNG: 1, GMEIN: 'EA', AUFLD: ctx.date });
  const kind = db.one('T350', { AUART: p.auart }); db.insert('AFIH', { AUFNR: aufnr, ARTPR: 'PM', PRIOK: p.priok || '3', EQUNR: p.equnr, ILOAN: z.ILOAN, IWERK: z.IWERK, INGPR: z.INGRP, PM_OBJTY: 'A', GEWRK: z.GEWRK, ILART: kind?.ILART, QMNUM: p.qmnum, PLKNZ: p.plan ? '1' : kind?.PLKNZ || '', ADDAT: p.plan ? ctx.date : '', ...(p.plan && { WARPL: p.plan.warpl, ABNUM: p.plan.abnum, WAPOS: p.plan.wapos }) });
  p.ops.forEach((o, i) => {
    if (!db.count('T430', { PLNAW: 'I', STEUS: o.steus || 'PM01' })) ctx.error('CO', '755', `Control key ${o.steus} is not defined (check entry)`);
    const aplzl = pad(i + 1, 8), work = r2(o.hours * (o.persons || 1)), k = { AUFPL: aufpl, APLZL: aplzl }, outside = o.steus === 'PM03', obj = 'OV' + aufpl + aplzl;
    db.insert('AFVC', { ...k, PLNFL: '000000', PLNTY: 'A', VORNR: pad((i + 1) * 10, 4), STEUS: o.steus || 'PM01', ARBID: outside ? '' : z.GEWRK, WERKS: werks, LTXA1: o.text, ANZMA: o.persons || 1, LARNT: outside ? '' : LABOUR.lstar, RUECK: ctx.number('RUECK', '01'), OBJNR: obj, ...(outside && { SAKTO: o.sakto, PREIS: o.preis, PEINH: 1, WAERS: 'INR', EKGRP: '002', EKORG: '1000', MATKL: o.matkl }) });
    db.insert('AFVV', { ...k, MEINH: 'EA', MGVRG: 1, DAUNO: o.hours, DAUNE: 'STD', ARBEI: work, ARBEH: 'STD', FSAVD: start, FSEDD: end, SSAVD: start, SSEDD: end, UMREN: 1, UMREZ: 1 }); setStatus(ctx, obj, 'OVG', ['I0001']);
  });
  (p.parts || []).forEach((k, i) => need(ctx, { aufnr, objnr, aufpl, rsnum, pos: i + 1, werks, date: start }, k));
  db.insert('COBRA', { OBJNR: objnr, ...stamp, KTEXT: p.ktext, APROF: type.APROF }); db.insert('COBRB', { OBJNR: objnr, BUREG: '000', LFDNR: '001', PERBZ: 'GES', URZUO: '', PROZS: 100, AVORG: 'KOAO', KONTY: 'KS', KOKRS: '1000', BUKRS: l.BUKRS, KOSTL: cc, REC_OBJNR1: 'KS1000' + cc });
  setStatus(ctx, objnr, 'ORI', ['I0001', 'I0028']);
  if (p.qmnum) { both(db, p.qmnum, { AUFNR: aufnr }); setStatus(ctx, 'QM' + p.qmnum, 'QMI', ['I0070', 'I0071'], ['I0068']); }
  if (p.release) release(ctx, { AUFNR: aufnr, OBJNR: objnr }); return { aufnr };
}
function need(ctx, o, k) {
  const m = ctx.db.select('MARA', { MATNR: k.matnr }, { fields: ['MEINS', 'MATKL'] })[0] || ctx.error('M3', '305', `The material ${k.matnr} does not exist or is not activated`), price = ctx.db.select('MBEW', { MATNR: k.matnr, BWKEY: o.werks, BWTAR: '' }, { fields: ['VERPR', 'PEINH'] })[0];
  ctx.db.insert('RESB', { RSNUM: o.rsnum, RSPOS: pad(o.pos, 4), BDART: 'AR', XWAOK: 'X', MATNR: k.matnr, WERKS: o.werks, LGORT: '0003', BDTER: o.date, BDMNG: k.menge, MEINS: m.MEINS, ERFMG: k.menge, ERFME: m.MEINS, UMREZ: 1, UMREN: 1, SHKZG: 'H', BWART: '261', AUFNR: o.aufnr, POSTP: 'L', POSNR: pad(o.pos * 10, 4), AUFPL: o.aufpl, APLZL: '00000001', VORNR: '0010', OBJNR: 'OK' + pad(o.rsnum, 10) + pad(o.pos, 4), MATKL: m.MATKL, GPREIS: price?.VERPR || 0, PEINH: price?.PEINH || 1, WAERS: 'INR', KZVBR: 'V' });
}
const orderOf = (ctx, aufnr) => { const o = get(ctx.db, 'AUFK', { AUFNR: aufnr }, 'AUFNR AUTYP OBJNR WERKS BUKRS'); if (o?.AUTYP !== '30') ctx.error('CO', '017', `Order ${aufnr} not found (check entry)`); if (isStatus(ctx.db, o.OBJNR, 'I0046')) ctx.error('RU', '494', `Order ${aufnr} is closed`); return o; };
function release(ctx, o) {
  const { db } = ctx; setStatus(ctx, o.OBJNR, 'ORI', ['I0002'], ['I0001']); db.update('AUFK', { AUFNR: o.AUFNR }, { IDAT1: ctx.date, PHAS0: '', PHAS1: 'X', ASTNR: '20', AENAM: ctx.user, AEDAT: ctx.date }); db.update('AFKO', { AUFNR: o.AUFNR }, { FTRMI: ctx.date });
  const { AUFPL } = get(db, 'AFKO', { AUFNR: o.AUFNR }, 'AUFPL'); for (const v of db.select('AFVC', { AUFPL }, { fields: ['OBJNR'] })) status(ctx, v.OBJNR, ['I0002'], ['I0001']);
}
// IW32 { aufnr, do: 'release' | 'teco' | 'delete' | 'add' | 'order' }. add: more parts. order: the purchase order of an outside operation.
export function IW32(ctx, p) {
  const { db } = ctx, o = orderOf(ctx, p.aufnr), on = s => isStatus(db, o.OBJNR, s), k = get(db, 'AFKO', { AUFNR: p.aufnr }, 'AUFPL RSNUM'), stamp = { AENAM: ctx.user, AEDAT: ctx.date };
  if (p.do === 'release') { if (!on('I0001')) ctx.error('BS', '007', `"Release" is not allowed (ORD ${p.aufnr})`); release(ctx, o); }
  else if (p.do === 'teco') {
    if (!on('I0002')) ctx.error('BS', '007', `"Technically complete" is not allowed (ORD ${p.aufnr})`);
    setStatus(ctx, o.OBJNR, 'ORI', ['I0045'], ['I0002']); db.update('AUFK', { AUFNR: p.aufnr }, { IDAT2: ctx.date, PHAS1: '', PHAS2: 'X', ASTNR: '45', ...stamp }); db.update('AFKO', { AUFNR: p.aufnr }, { GLTRI: ctx.date, GETRI: ctx.date });
    if (k.RSNUM !== '0000000000') db.update('RESB', { RSNUM: k.RSNUM, KZEAR: '' }, { XLOEK: 'X' }); // what was not taken is no longer needed
    const h = get(db, 'AFIH', { AUFNR: p.aufnr }, 'WARPL ABNUM'); if (h.WARPL) db.update('MHIS', { WARPL: h.WARPL, ABNUM: h.ABNUM }, { LRMDT: ctx.date, TSENQ: 'X' });
  } else if (p.do === 'delete') { if (balance(db, o.OBJNR)) ctx.error('KO', '467', 'Balance for the order is not zero'); setStatus(ctx, o.OBJNR, 'ORI', ['I0076']); db.update('AUFK', { AUFNR: p.aufnr }, { LOEKZ: 'X', ...stamp }); }
  else if (p.do === 'add') { const rsnum = k.RSNUM === '0000000000' ? reservation(ctx) : k.RSNUM, n = db.count('RESB', { RSNUM: rsnum }); if (rsnum !== k.RSNUM) db.update('AFKO', { AUFNR: p.aufnr }, { RSNUM: rsnum }); p.parts.forEach((x, i) => need(ctx, { aufnr: p.aufnr, objnr: o.OBJNR, aufpl: k.AUFPL, rsnum, pos: n + i + 1, werks: o.WERKS, date: ctx.date }, x)); }
  else if (p.do === 'order') db.update('AFVC', { AUFPL: k.AUFPL, STEUS: 'PM03' }, { EBELN: p.ebeln, EBELP: '00010', LIFNR: p.lifnr });
  return { aufnr: p.aufnr };
}
// Business completion of many orders: only when nothing is left on them.
export function IW38(ctx, { orders }) {
  let closed = 0; for (const aufnr of orders) { const o = orderOf(ctx, aufnr); if (!isStatus(ctx.db, o.OBJNR, 'I0045') || balance(ctx.db, o.OBJNR)) continue; setStatus(ctx, o.OBJNR, 'ORI', ['I0046'], ['I0045']); ctx.db.update('AUFK', { AUFNR: aufnr }, { IDAT3: ctx.date, PHAS2: '', PHAS3: 'X', ASTNR: '90', AENAM: ctx.user, AEDAT: ctx.date }); closed++; }
  return { closed };
}
/* IW41 { aufnr, vornr?, hours, pernr, isdd?, budat?, final?, text?, cats? }: actual hours of an operation. cats: number of the time sheet document they come from. The maintenance cost centre is relieved at the planned price of the activity type and the order is charged. */
export function IW41(ctx, p) {
  const { db } = ctx, o = orderOf(ctx, p.aufnr), k = db.select('AFKO', { AUFNR: p.aufnr }, { fields: ['AUFPL', 'GSTRI'] })[0], budat = p.budat || ctx.date; if (!isStatus(db, o.OBJNR, 'I0002') && !isStatus(db, o.OBJNR, 'I0045')) ctx.error('RU', '125', `Order ${p.aufnr} is not released`);
  if (!(p.hours > 0)) ctx.error('00', '055', 'Fill in all required entry fields'); const v = get(db, 'AFVC', { AUFPL: k.AUFPL, VORNR: p.vornr || '0010' }, 'AUFPL APLZL VORNR RUECK RMZHL LTXA1 ARBID OBJNR') || ctx.error('RU', '283', `Operation ${p.vornr} in order ${p.aufnr} does not exist`), own = LABOUR.kostl[o.WERKS], { gjahr, monat } = ctx.fiscal(o.BUKRS, budat);
  const w = { AUFPL: v.AUFPL, APLZL: v.APLZL }, obj = activityObject(own, LABOUR.lstar), price = db.select('COST', { OBJNR: obj, GJAHR: gjahr, WRTTP: '01', VERSN: '000' }, { fields: ['TKG0' + monat], limit: 1 })[0]?.['TKG0' + monat]; if (!price) ctx.error('KI', '708', `No activity price found for ${own}/${LABOUR.lstar}.`);
  const rmzhl = pad(+v.RMZHL + 1, 8), day = p.isdd || budat, co = coPost(ctx, { bukrs: o.BUKRS, budat, vrgng: 'RKL', text: p.text || v.LTXA1, awtyp: 'AFRU', awkey: v.RUECK + rmzhl, lines: [{ from: obj, to: o.OBJNR, kstar: LABOUR.kstar, value: r2(p.hours * price), qty: p.hours, unit: 'STD' }] });
  db.insert('AFRU', { RUECK: v.RUECK, RMZHL: rmzhl, ERSDA: ctx.date, ERNAM: ctx.user, ERZET: ctx.time, BUDAT: budat, ARBID: v.ARBID, WERKS: o.WERKS, LTXA1: p.text, ISMNW: p.hours, ISMNE: 'STD', ISMNU: 'STD', LEARR: LABOUR.lstar, MEINH: 'EA', GMEIN: 'EA', PERNR: p.pernr, ISDD: day, IEDD: day, AUERU: p.final ? 'X' : '', AUFPL: v.AUFPL, APLZL: v.APLZL, AUFNR: p.aufnr, VORNR: v.VORNR, SKOKRS: '1000', SKOSTL: own, BELNR_IST: co.belnr, SATZA: p.final ? 'I40' : 'I20', MANUR: '1', ...(p.cats && { CATSBELNR: p.cats }) });
  db.update('AFVC', w, { RMZHL: rmzhl }); const a = db.select('AFVV', w, { fields: ['ISMNW', 'ISDD'] })[0]; db.update('AFVV', w, { ISMNW: r3(a.ISMNW + p.hours), IEDD: day, ...(a.ISDD === '00000000' && { ISDD: day }) }); if (k.GSTRI === '00000000') db.update('AFKO', { AUFNR: p.aufnr }, { GSTRI: day });
  status(ctx, v.OBJNR, [p.final ? 'I0009' : 'I0010'], p.final ? ['I0010'] : []);
  const open = db.query(`SELECT COUNT(*) n FROM "AFVC" v WHERE v."MANDT"=? AND v."AUFPL"=? AND v."STEUS"<>'PM03' AND NOT EXISTS (SELECT 1 FROM "JEST" j WHERE j."MANDT"=v."MANDT" AND j."OBJNR"=v."OBJNR" AND j."STAT"='I0009' AND j."INACT"='')`, db.mandt, v.AUFPL)[0].n; setStatus(ctx, o.OBJNR, 'ORI', [open ? 'I0010' : 'I0009'], [open ? 'I0009' : 'I0010']);
  return { rueck: v.RUECK, rmzhl, belnr: co.belnr };
}
/* MIGO_GI { aufnr, budat, items: [{ matnr, menge, rspos? }] }: takes parts for an order out of the maintenance store and books them on the reservation. */
export function MIGO_GI(ctx, p) {
  const { db } = ctx, o = orderOf(ctx, p.aufnr); if (isStatus(db, o.OBJNR, 'I0001')) ctx.error('BS', '007', `"Goods issue" is not allowed (ORD ${p.aufnr})`);
  const rsnum = db.select('AFKO', { AUFNR: p.aufnr }, { fields: ['RSNUM'] })[0].RSNUM, before = p.items.map(i => i.rspos ? db.one('RESB', { RSNUM: rsnum, RSPOS: i.rspos }) : null), price = i => db.select('MBEW', { MATNR: i.matnr, BWKEY: o.WERKS, BWTAR: '' }, { fields: ['VERPR', 'PEINH'] })[0];
  const r = goodsMovement(ctx, { bwart: '261', budat: p.budat, bldat: ctx.date, xblnr: p.xblnr, items: p.items.map((i, n) => ({ matnr: i.matnr, werks: o.WERKS, lgort: '0003', menge: i.menge, aufnr: p.aufnr, ...(before[n] && { RSNUM: rsnum, RSPOS: i.rspos }) })) });
  before.forEach((b, n) => { if (!b) return; const q = r3(b.ENMNG + p.items[n].menge); db.update('RESB', { RSNUM: rsnum, RSPOS: b.RSPOS, RSART: b.RSART }, { ENMNG: q, ENWRT: r2(b.ENWRT + p.items[n].menge * (price(p.items[n])?.VERPR || 0)), KZEAR: q >= b.BDMNG ? 'X' : '' }); }); return r;
}

// ---------- Maintenance plans ----------
// The cycle is in MMPT. Like all times here it is kept in seconds, with the unit in which it was entered.
const DAY = 86400, unit = days => days % 365 === 0 ? 'JHR' : days % 30 === 0 ? 'MON' : 'TAG', cycleOf = (db, warpl) => Math.round(db.one('MMPT', { WARPL: warpl }).ZYKL1 / DAY);
export function call(ctx, warpl, abnum, date, days, more = {}) { ctx.db.insert('MHIS', { WARPL: warpl, ABNUM: abnum, ZAEHL: '01', NPLDA: date, HORDA: addDays(date, -Math.min(5, Math.floor(days * 0.1))), STADT: date, ZYKZT: days * DAY, ...more }); }
export function IP41(ctx, p) {
  const { db } = ctx, warpl = ctx.number('MPLA_NR', '01', { len: 12 }), wapos = pad(+warpl, 16), z = placeOf(db, p.equnr, ctx.date) || ctx.error('IE', '063', `Equipment ${p.equnr} does not exist`), stamp = { ERSDT: ctx.date, ERNAM: ctx.user };
  db.insert('MPLA', { WARPL: warpl, ...stamp, WPTXT: p.text, ABRHO: Math.min(999, p.days * 2), ANZPS: 1, ABNUM: 0, LANGU: 'E', VSPOS: 100, VSNEG: 100, TOPOS: 10, TONEG: 10, SFAKT: 1, HORIZ: 90, OBJNR: 'MP' + warpl, MPTYP: 'PM', HUNIT: 'TAG', STADT: p.stadt || ctx.date, FABKL: 'IN', PLAN_SORT: p.sort });
  db.insert('MPOS', { WAPOS: wapos, WARPL: warpl, WPPOS: '0001', PSTXT: p.text, EQUNR: p.equnr, ...stamp, WPGRP: '100', OBJTY: 'A', GEWRK: z.GEWRK, IWERK: z.IWERK, LANGU: 'E', ILOAN: z.ILOAN, AUART: p.auart || 'PM02', ILART: p.auart === 'PM03' ? '003' : '002', MITYP: 'PM', PRIOK: '4' });
  db.insert('MMPT', { WARPL: warpl, NUMMER: '01', ZYKL1: p.days * DAY, ZEIEH: unit(p.days), PAK_TEXT: { 30: 'Monthly', 60: 'Every two months', 90: 'Quarterly', 180: 'Half-yearly', 365: 'Yearly', 730: 'Every two years' }[p.days] || `Every ${p.days} days`, LANGU: 'E' });
  setStatus(ctx, 'MP' + warpl, 'MPL', ['I0001']); return { warpl, wapos };
}
// Schedules a plan: the next planned date waits in MHIS until IP30 calls it. skip: the date that waits is skipped (who and when stands in FIXDU and FIXDA) and the one after it is planned.
export function IP10(ctx, p) { const m = ctx.db.one('MPLA', { WARPL: p.warpl }) || ctx.error('IP', '320', `Maintenance plan ${p.warpl} does not exist`), n = m.ABNUM + 1; if (p.skip) { const h = ctx.db.select('MHIS', { WARPL: p.warpl, ABRUD: '', FIXDA: '' }, { order: 'ABNUM', limit: 1 })[0] || ctx.error('IP', '320', `Maintenance plan ${p.warpl} does not exist`); ctx.db.update('MHIS', { WARPL: h.WARPL, ABNUM: h.ABNUM, ZAEHL: h.ZAEHL }, { FIXDU: ctx.user, FIXDA: ctx.date }); p = { ...p, date: addDays(h.NPLDA, cycleOf(ctx.db, p.warpl)) }; } call(ctx, p.warpl, n, p.date, cycleOf(ctx.db, p.warpl)); ctx.db.update('MPLA', { WARPL: p.warpl }, { ABNUM: n, AEDAT: ctx.date, AENAM: ctx.user }); return { warpl: p.warpl, abnum: n }; }
// IP02 { warpl, locked }: locks a plan against calls (MPLA-LVORM and the status) or opens it again.
export function IP02(ctx, p) { const m = ctx.db.one('MPLA', { WARPL: p.warpl }) || ctx.error('IP', '320', `Maintenance plan ${p.warpl} does not exist`); ctx.db.update('MPLA', { WARPL: p.warpl }, { LVORM: p.locked ? 'X' : '', AEDAT: ctx.date, AENAM: ctx.user }); setStatus(ctx, m.OBJNR, 'MPL', p.locked ? ['I0320'] : [], p.locked ? [] : ['I0320']); return { warpl: p.warpl }; }
// Nightly job: every planned date that is reached becomes an order, and the next date is planned.
// What a planned job needs, by its cycle: hours and people. A yearly service takes the machine apart.
const JOB = { PM02: [[30, 2.5, 2], [60, 4, 2], [90, 6, 2], [180, 9, 3], [365, 14, 4], [730, 20, 4]], PM03: [[30, 1.5, 1], [60, 2, 1], [90, 3, 2], [180, 4, 2], [365, 6, 2], [730, 8, 2]] };
const jobOf = (auart, days) => (JOB[auart] || JOB.PM02).find(x => days <= x[0]) || JOB.PM02.at(-1);
export function IP30(ctx, p) {
  const { db } = ctx, made = [];
  for (const h of db.select('MHIS', { ABRUD: '', HORDA: { op: '<=', v: ctx.date }, ...(p.warpl && { WARPL: p.warpl }) }, { order: 'WARPL, ABNUM' })) { if (+h.FIXDA) continue;
    const m = db.one('MPLA', { WARPL: h.WARPL }), i = db.one('MPOS', { WARPL: h.WARPL }), eq = get(db, 'EQUI', { EQUNR: i.EQUNR }, 'OBJNR'); if (m.LVORM || isStatus(db, m.OBJNR, 'I0320') || isStatus(db, eq.OBJNR, 'I0320')) continue;
    const days = cycleOf(db, h.WARPL), [, hours, persons] = jobOf(i.AUART, days), parts = p.parts?.(i.EQUNR, i.AUART, days) || [];
    const { aufnr } = IW31(ctx, { auart: i.AUART, equnr: i.EQUNR, ktext: i.PSTXT, priok: i.PRIOK, gstrp: h.NPLDA < ctx.date ? ctx.date : h.NPLDA, ops: [{ text: i.PSTXT, hours, persons }], parts, plan: { warpl: h.WARPL, abnum: h.ABNUM, wapos: i.WAPOS }, release: true });
    db.update('MHIS', { WARPL: h.WARPL, ABNUM: h.ABNUM, ZAEHL: h.ZAEHL }, { ABRUD: ctx.date, ABRNA: ctx.user, TSABR: 'X' }); db.insert('MHIO', { WARPL: h.WARPL, ABNUM: h.ABNUM, WPPOS: i.WAPOS, AUFNR: aufnr, ADDAT: ctx.date, GSTRP: h.NPLDA });
    call(ctx, h.WARPL, h.ABNUM + 1, addDays(h.NPLDA, days), days); db.update('MPLA', { WARPL: h.WARPL }, { ABNUM: h.ABNUM + 1 }); made.push({ aufnr, equnr: i.EQUNR, auart: i.AUART, werks: i.IWERK, ops: [{ hours, persons }] });
  }
  return { orders: made };
}
// IK11 { point, value }: a new counter reading. The difference to the last one is the use since then. Hours are kept in seconds.
export function IK11(ctx, p) {
  const { db } = ctx, m = db.one('IMPTT', { POINT: p.point }) || ctx.error('IR', '001', `Measuring point ${p.point} does not exist`), last = db.select('IMRG', { POINT: p.point }, { order: 'IDATE DESC, ITIME DESC', limit: 1 })[0], v = p.value * 3600; if (last && v < last.READG) ctx.error('IR', '032', `Counter reading smaller than in previous document ${last.MDOCM}`);
  const mdocm = nextKey(db, 'IMRG', 'MDOCM', 20); db.insert('IMRG', { MDOCM: mdocm, POINT: p.point, IDATE: ctx.date, ITIME: ctx.time, CNTRG: 'X', READR: ctx.user, ERDAT: ctx.date, ERUHR: ctx.time, ERNAM: ctx.user, READG: v, READGI: 'X', RECDV: v, RECDVI: 'X', RECDU: m.MRNGU, CNTRR: v, CNTRRI: 'X', CDIFF: last ? v - last.READG : 0, CDIFFI: last ? 'X' : '', PREST: '' }); return { mdocm };
}
export const handlers = { IK11, IL01, IE01, IE02, IW24: notification('M2'), IW25: notification('M3'), IW26: notification('M1'), IW22, IW31, IW32, IW38, IW41, MIGO_GI, IP41, IP02, IP10, IP30 };

// ---------- Master data ----------
// Records are made on working days.
const monday = d => addDays(d, { 0: 1, 6: 2 }[weekday(d)] || 0);
export function master(sys, c) {
  const { db } = sys, r = sys.rng.fork('maintenance master'), engineers = db.select('USR02', { CLASS: 'PLANT' }, { order: 'BNAME' }).filter(u => sys.users.by.pmmaster?.includes(u.BNAME)), who = d => engineers.find(u => u.ERDAT <= d)?.BNAME || 'BATCHUSER', at = d => ({ sys, db, tcode: 'IE01', user: who(d), date: d, time: '110000', number: ctxNumber(sys), error: (a, b, t) => { throw new Error(a + b + t); } }), GO = '20140324';
  // Work centres of the maintenance teams
  const teams = {}; let objid = +(db.query(`SELECT MAX("OBJID") m FROM "CRHD"`)[0].m || 10000000);
  for (const [werks, arbpl, text] of [['1010', 'MNT-MECH', 'Mechanical team'], ['1010', 'MNT-ELEC', 'Electrical team'], ['1010', 'MNT-UTIL', 'Utilities team'], ['1020', 'MNT-DEP', 'Depot maintenance']]) {
    const id = pad(++objid, 8), k = { OBJTY: 'A', OBJID: id }, kostl = LABOUR.kostl[werks]; teams[arbpl] = id; db.insert('CRHD', { ...k, BEGDA: '20140401', ENDDA: END, ARBPL: arbpl, WERKS: werks, VERWE: '0005', PLANV: '009', VGWTS: 'SAP0', STEUS: 'PM01', XKOST: 'X', LVORM: '' }); db.insert('CRTX', { ...k, SPRAS: 'E', KTEXT: text, KTEXT_UP: text.toUpperCase() }); db.insert('CRCO', { ...k, LASET: '000001', ENDDA: END, LANUM: '0001', BEGDA: '20140401', KOKRS: '1000', KOSTL: kostl, LSTAR: LABOUR.lstar, FORML: 'SAP008', LEINH: 'STD' });
  }
  // Functional locations: plant, area, line, station
  const areas = [['1010', 'MS', 'Machine shop', 'MEC', '0000101100', 4, 3], ['1010', 'AS', 'Assembly', 'ASY', '0000101200', 3, 3], ['1010', 'PT', 'Paint and test', 'PNT', '0000101300', 2, 3], ['1010', 'UT', 'Utilities', 'UTL', '0000101400', 2, 2], ['1010', 'QL', 'Quality laboratory', 'QLT', '0000101500', 1, 2], ['1010', 'ST', 'Factory stores', 'STO', '0000101600', 1, 3], ['1020', 'DP', 'Depot', 'DEP', '0000102100', 2, 2]], places = [];
  for (const [w, t, k] of [['1010', c.town + ' factory', '0000109100'], ['1020', 'Spares depot', '0000102100']]) IL01(at(GO), { tplnr: w, text: t, werks: w, kostl: k });
  for (const [w, a, t, b, k, lines, stations] of areas) { IL01(at(GO), { tplnr: `${w}-${a}`, parent: w, text: t, werks: w, beber: b, kostl: k }); for (let i = 1; i <= lines; i++) { const line = `${w}-${a}-L${i}`; IL01(at(GO), { tplnr: line, parent: `${w}-${a}`, text: `${t}, line ${i}`, werks: w, beber: b, kostl: k }); for (let j = 1; j <= stations; j++) { const s = `${line}-S${pad(j, 2)}`; IL01(at(GO), { tplnr: s, parent: line, text: `${t}, line ${i}, station ${j}`, werks: w, beber: b, kostl: k }); places.push({ tplnr: s, werks: w, a, kostl: k }); } } }
  // Equipment
  const mix = { MS: 'LATHE LATHE MILL MILL DRILL GRIND PUMP MOTOR PANEL', AS: 'HYDR CONV MOTOR PANEL CRANE BENCH', PT: 'BOOTH BENCH PUMP MOTOR HVAC CONV', UT: 'COMPR GENSET PUMP MOTOR PANEL HVAC', QL: 'GAUGE BENCH HVAC', ST: 'FORKLIFT CRANE CONV', DP: 'FORKLIFT CONV HVAC PANEL' }, share = { MS: 34, AS: 24, PT: 14, UT: 13, QL: 5, ST: 6, DP: 9 };
  const spares = db.query(`SELECT m."MATNR" matnr, c."WERKS" werks, b."VERPR" price, m."MEINS" meins FROM "MARA" m JOIN "MARC" c ON c."MATNR"=m."MATNR" JOIN "MBEW" b ON b."MATNR"=m."MATNR" AND b."BWKEY"=c."WERKS" WHERE m."MTART"='ERSA' AND m."LVORM"='' ORDER BY 1,2`);
  const list = [], n = r.int(338, 362), noCentre = new Set(), many = r.int(4, 8); while (noCentre.size < many) noCentre.add(r.int(5, n - 1));
  const quiet = new Set(); while (quiet.size < 5) { const x = r.int(5, n - 1); if (!noCentre.has(x)) quiet.add(x); } // out of use for long; two of them have no cost centre, which is right
  let q = 0; const drawn = []; for (let i = 0; i < n; i++) {
    const a = r.weighted(Object.entries(share)), p = r.pick(places.filter(x => x.a === a)), eqart = r.pick(mix[a].split(' ')), [text, group, makers, value] = TYPES[eqart], herst = r.weighted(makers.split('/').map((m, i) => [m, 6 / (i + 1) ** 1.5])), day = r.chance(0.55) ? addDays('20050101', r.int(0, 3360)) : addDays('20140501', r.int(0, 3800)), made = day < GO ? GO : monday(day), off = quiet.has(i), own = spares.filter(s => s.werks === p.werks && s.price < value / 4), fit = r.shuffle(own.length ? own : spares.filter(s => s.werks === p.werks)).slice(0, r.int(5, 8)), rotable = ['MOTOR', 'PUMP'].includes(eqart) && r.chance(0.5) && fit[0];
    drawn.push({ made, go: () => { const e = IE01(at(made), { eqart, text: `${text} ${a}-${pad(i + 1, 3)}`, tplnr: p.tplnr, kostl: noCentre.has(i) || off && q++ < 2 ? '' : undefined, abckz: r.weighted([['1', 2], ['2', 4], ['3', 5]]), ansdt: day, answt: Math.round(value * (0.7 + r.next() * 0.6) / 100) * 100, herst, serge: herst.slice(0, 2).toUpperCase() + day.slice(2, 4) + '-' + r.int(10000, 99999), typbz: eqart.slice(0, 3) + '-' + r.pick([100, 160, 200, 250, 320, 400]), invnr: `INV-${pad(i + 1, 5)}`, gewrk: p.werks === '1020' ? teams['MNT-DEP'] : a === 'UT' ? teams['MNT-UTIL'] : group === 'ELECTRIC' ? teams['MNT-ELEC'] : teams['MNT-MECH'], tidnr: `${a}-${pad(i + 1, 3)}`, matnr: rotable?.matnr });
    list.push({ equnr: e.equnr, made, eqart, werks: p.werks, group, text, off, weight: (value > 1e6 ? 3 : 1) * (0.3 + r.next() ** 3 * 4), spares: fit }); if (off) setStatus(at(made), equipmentObject(e.equnr), 'IEQ', ['I0320'], []); } });
  }
  drawn.sort((x, y) => x.made < y.made ? -1 : x.made > y.made ? 1 : 0).forEach(x => x.go()); // numbers are given in the order of creation
  // Maintenance plans with their last calls. A few have stopped: nobody planned the next date. Two plans were deleted on purpose, some have a cycle of two years.
  const plans = [], working = r.shuffle(list.filter(e => !e.off)), count = r.int(262, 284), stopped = r.int(4, 8);
  for (let i = 0; i < count; i++) {
    const e = working[i], days = i < stopped ? r.pick([30, 60, 90]) : i < stopped + 3 ? 730 : r.weighted([[30, 20], [60, 15], [90, 35], [180, 20], [365, 10]]), made = monday(addDays('20140601', r.int(0, 2900))), name = { 30: 'Monthly', 60: 'Two-monthly', 90: 'Quarterly', 180: 'Half-yearly', 365: 'Yearly', 730: 'Two-yearly' }[days], auart = r.chance(0.3) ? 'PM03' : 'PM02', x = at(made), t = IP41(x, { equnr: e.equnr, text: `${name} ${auart === 'PM03' ? 'inspection' : 'service'} ${e.text}`.slice(0, 40), days, auart, sort: name.toUpperCase(), stadt: made });
    const deleted = i >= stopped + 3 && i < stopped + 5, end = i < stopped || deleted ? addDays(c.start, -r.int(5, 500)) : addDays(c.start, i < stopped + 6 && days === 730 ? -r.int(200, 600) : -r.int(0, days - 1)), calls = Math.min(4, 1 + Math.floor(Math.max(0, (+end.slice(0, 4) - +made.slice(0, 4)) * 365 / days))), no = Math.max(calls, Math.floor((+end.slice(0, 4) - +made.slice(0, 4)) * 365 / days)); // older calls are archived
    for (let k = calls - 1; k >= 0; k--) { const d = addDays(end, -k * days); call(x, t.warpl, no - k, d, days, { ABRUD: d, ABRNA: 'BATCHUSER', TSABR: 'X', LRMDT: addDays(d, 4), TSENQ: 'X' }); }
    let last = no; if (deleted) { db.update('MPLA', { WARPL: t.warpl }, { LVORM: 'X' }); setStatus(x, 'MP' + t.warpl, 'MPL', ['I0320']); } else if (i >= stopped) call(x, t.warpl, ++last, addDays(end, days), days);
    db.update('MPLA', { WARPL: t.warpl }, { ABNUM: last }); plans.push({ ...t, equnr: e.equnr, days });
  }
  // Counters of the machines whose running hours matter
  const atinn = nextKey(db, 'CABN', 'ATINN', 10), points = []; db.insert('CABN', { ATINN: atinn, ADZHL: '0000', ATNAM: 'RUNNING_HOURS', ATFOR: 'NUM', ANZST: 8, ANZDZ: 1, MSEHI: 'STD', ATERF: '', ANAME: who(GO), ADATU: GO });
  for (const e of list) if (!e.off && /COMPR|GENSET|FORKLIFT/.test(e.eqart)) { const point = nextKey(db, 'IMPTT', 'POINT', 12); db.insert('IMPTT', { POINT: point, MPOBJ: equipmentObject(e.equnr), PSORT: 'HOURS', PTTXT: 'Running hours', MLANG: 'E', MPTYP: 'M', ERDAT: e.made, ERNAM: who(e.made), ATINN: atinn, EXPON: 0, DECIM: 0, MRNGU: 'STD', INDCT: 'X', CJUMP: 99999 * 3600, CJUMPI: 'X' }); points.push({ point, equnr: e.equnr, hours: r.int(900, 28000), daily: { COMPR: 16, GENSET: 1.2, FORKLIFT: 5 }[e.eqart] * (0.6 + r.next() * 0.6) }); }
  return { equipment: list, plans, places, teams, points };
}
// Machines and their fixed assets, when asset accounting is there: the equipment gets the number, inventory number and age of the asset. Not every asset has an equipment, and the other way round.
const LOOKS = { COMPR: /compressor/i, CONV: /conveyor/i, LATHE: /lathe/i, HVAC: /air condition/i, GAUGE: /measuring|tester|spectrometer|testing machine/i, GRIND: /grinder/i, GENSET: /generator/i, CRANE: /crane/i, FORKLIFT: /forklift|stacker/i, MILL: /machining cent|hobbing|boring/i, BOOTH: /paint booth|shot blast/i, BENCH: /test bed|test rig/i, DRILL: /drilling/i, PANEL: /panel|transformer/i };
export function linkAssets(sys, c) {
  const { db } = sys, r = sys.rng.fork('maintenance assets'), free = r.shuffle(sys.master.maintenance.equipment.filter(e => !e.off)), others = new Set((sys.group?.assets || []).map(a => a.anln1)); let n = 0;
  for (const a of db.select('ANLA', { BUKRS: '1000', ANLN2: '0000', DEAKT: '' }, { order: 'ANLN1', fields: ['ANLN1', 'TXT50', 'AKTIV', 'INVNR'] })) {
    if (others.has(a.ANLN1)) continue; const type = Object.keys(LOOKS).find(k => LOOKS[k].test(a.TXT50)), i = type ? free.findIndex(e => e.eqart === type) : -1; if (i < 0 || r.chance(0.08)) continue; const [e] = free.splice(i, 1), z = placeOf(db, e.equnr, c.start);
    db.update('ILOA', { ILOAN: z.ILOAN }, { ANLNR: a.ANLN1, ANLUN: '0000' }); db.update('EQUI', { EQUNR: e.equnr }, { ...(a.INVNR && { INVNR: a.INVNR }), ANSDT: a.AKTIV, BAUJJ: a.AKTIV.slice(0, 4) }); n++;
  } return n;
}
// Numbers outside a transaction, for master data that is written during setup.
export const ctxNumber = sys => (object, nr, { sub = '', year = '0000', len = 10 } = {}) => { const k = { OBJECT: object, SUBOBJECT: sub, NRRANGENR: nr, TOYEAR: year }, r = sys.db.one('NRIV', k), n = BigInt(r.NRLEVEL || 0) < BigInt(r.FROMNUMBER) ? BigInt(r.FROMNUMBER) : BigInt(r.NRLEVEL) + 1n; sys.db.update('NRIV', k, { NRLEVEL: pad(n, 20) }); return pad(n, len); };
export { sum };
