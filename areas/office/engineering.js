/* BOMs, routings, work centres and production versions made by hand: CS01, CA01, CR01, CR02, C223. The rows are the ones that areas/production/master.js writes for the time before. */
import { pad } from '../../core/util.js';
import { forget } from '../production/structure.js';
import { add, END, highest, need, plus1 } from './kit.js';
const KOKRS = '1000', M = 'WHERE "STLTY"=\'M\'';
const plantData = (ctx, matnr, werks) => ctx.db.one('MARC', { MATNR: matnr || '', WERKS: werks }) || ctx.error('29', '102', `Material ${matnr} not maintained in plant ${werks}`);

/* CS01 { matnr, werks, stlan 1, stlal (another alternative), datuv, bmeng, status 01, text, lot: [from, to], items: [{ matnr, menge, posnr?, ausch?, postp? }] } -> { stlnr, stlal } */
function CS01(ctx, p) {
  need(ctx, p, 'matnr', 'items'); const { db } = ctx, werks = p.werks || '1010', stlan = p.stlan || '1', from = p.datuv || ctx.date, who = { DATUV: from, ANDAT: ctx.date, ANNAM: ctx.user }; plantData(ctx, p.matnr, werks); if (!((p.bmeng ?? 1) > 0)) ctx.error('29', '170', 'Enter base quantity');
  const mine = db.select('MAST', { MATNR: p.matnr, WERKS: werks, STLAN: stlan }, { order: 'STLAL' }), al = pad(p.stlal || 1, 2); if (mine.some(m => m.STLAL === al)) ctx.error('29', '205', `BOM already exists for ${p.matnr}/${werks}/${stlan}`);
  for (const i of p.items) { if (i.matnr === p.matnr) ctx.error('29', '165', `Cannot create - material ${p.matnr} recursive`); plantData(ctx, i.matnr, werks); if (!(i.menge > 0) && !(i.menge < 0)) ctx.error('29', '172', 'Enter a quantity'); if (inside(db, i.matnr, werks, p.matnr)) ctx.error('29', '110', 'BOM is recursive'); }
  const nr = mine[0]?.STLNR || plus1(highest(db, 'STKO', 'STLNR', M), 8), k = { STLTY: 'M', STLNR: nr }, text = (p.text || db.one('MAKT', { MATNR: p.matnr, SPRAS: 'E' })?.MAKTX || '').slice(0, 40), stkoz = Number(highest(db, 'STKO', 'STKOZ', `WHERE "STLTY"='M' AND "STLNR"='${nr}'`)) + 1; let node = Number(highest(db, 'STPO', 'STLKN', `WHERE "STLTY"='M' AND "STLNR"='${nr}'`));
  if (!mine.length) db.insert('STZU', { ...k, STLAN: stlan, WRKAN: werks, STLDT: ctx.date, ZTEXT: text }); else db.update('STZU', k, { ALTST: 'X' });
  db.insert('MAST', { MATNR: p.matnr, WERKS: werks, STLAN: stlan, STLNR: nr, STLAL: al, LOSVN: p.lot?.[0] || 0, LOSBS: p.lot?.[1] || 0, ANDAT: ctx.date, ANNAM: ctx.user });
  add(ctx, 'STUE', 'M' + nr, 'STKO', { ...k, STLAL: al, STKOZ: stkoz, ...who, BMEIN: db.one('MARA', { MATNR: p.matnr }).MEINS, BMENG: p.bmeng || 1, STKTX: text, STLST: p.status || '01', WRKAN: werks });
  p.items.forEach((i, n) => {
    const m = db.one('MARA', { MATNR: i.matnr }), row = { ...k, STLKN: ++node, STPOZ: node, ...who, IDNRK: i.matnr, POSTP: i.postp || 'L', POSNR: pad(i.posnr || (n + 1) * 10, 4), MEINS: m.MEINS, MENGE: i.menge, AUSCH: i.ausch || 0, SCHGT: i.bulk ? 'X' : '', SANFE: 'X', SANKA: i.bulk ? '' : 'X', STKKZ: m.MTART === 'HALB' ? 'X' : '' };
    add(ctx, 'STUE', 'M' + nr, 'STPO', row); db.insert('STAS', { ...k, STLAL: al, STLKN: node, STASZ: node, ...who });
  });
  forget(db); return { stlnr: nr, stlal: al };
}
// Is `look` somewhere below this material? Then a BOM with it would never end.
function inside(db, matnr, werks, look, seen = new Set()) {
  if (seen.has(matnr)) return false; seen.add(matnr); return db.select('MAST', { MATNR: matnr, WERKS: werks }).some(m => db.select('STPO', { STLTY: 'M', STLNR: m.STLNR }, { fields: ['IDNRK'] }).some(x => x.IDNRK === look || inside(db, x.IDNRK, werks, look, seen)));
}
const centreOf = (ctx, arbpl, werks) => ctx.db.one('CRHD', { OBJTY: 'A', ARBPL: arbpl || '', WERKS: werks }) || ctx.error('CR', '117', `Work center ${arbpl} in plant ${werks} does not exist`);
/* CA01 { matnr, werks, plnnr? (then a new group counter), datuv, status 4, text, ops: [{ arbpl, text, setup, mach, labour (minutes), steus, vornr? }] } -> { plnnr, plnal } */
function CA01(ctx, p) {
  need(ctx, p, 'matnr', 'ops'); const { db } = ctx, werks = p.werks || '1010', from = p.datuv || ctx.date, who = { DATUV: from, ANDAT: ctx.date, ANNAM: ctx.user }, meins = (plantData(ctx, p.matnr, werks), db.one('MARA', { MATNR: p.matnr }).MEINS), mtart = db.one('MARA', { MATNR: p.matnr }).MTART;
  if (p.plnnr && !db.count('PLKO', { PLNTY: 'N', PLNNR: p.plnnr })) ctx.error('CP', '185', `Task list N ${p.plnnr} does not exist`); const nr = p.plnnr || plus1(highest(db, 'PLKO', 'PLNNR', 'WHERE "PLNTY"=\'N\''), 8), n = Number(highest(db, 'PLKO', 'PLNAL', `WHERE "PLNTY"='N' AND "PLNNR"='${nr}'`)) + 1, al = pad(n, 2), T = { PLNTY: 'N', PLNNR: nr }, vornr = new Set(); if (p.plnal && +p.plnal < n) ctx.error('CP', '202', 'Group counter already exists for the routing');
  const centres = p.ops.map(o => centreOf(ctx, o.arbpl, werks)); add(ctx, 'PLAN', 'N' + nr, 'PLKO', { ...T, PLNAL: al, ZAEHL: n, ...who, VERWE: '1', WERKS: werks, STATU: p.status || '4', PLNME: meins, LOSVN: 0, LOSBS: 99999999, VAGRP: mtart === 'FERT' ? '001' : '002', KTEXT: (p.text || db.one('MAKT', { MATNR: p.matnr, SPRAS: 'E' })?.MAKTX || '').slice(0, 40) });
  db.insert('MAPL', { MATNR: p.matnr, WERKS: werks, ...T, PLNAL: al, ZKRIZ: n, ZAEHL: n, ...who });
  p.ops.forEach((o, i) => {
    const kn = (n - 1) * 100 + i + 1, no = pad(o.vornr || (i + 1) * 10, 4), many = db.one('KAKO', { KAPID: centres[i].KAPID })?.AZNOR || 1; if (vornr.has(no)) ctx.error('CP', '407', 'Operation number has already been assigned'); vornr.add(no);
    db.insert('PLAS', { ...T, PLNAL: al, PLNFL: '000000', PLNKN: kn, ZAEHL: kn, ...who });
    add(ctx, 'PLAN', 'N' + nr, 'PLPO', { ...T, PLNKN: kn, ZAEHL: kn, ...who, VORNR: no, STEUS: o.steus || centres[i].STEUS || 'PP01', ARBID: centres[i].OBJID, OBJTY: 'A', WERKS: werks, LTXA1: o.text, MEINH: meins, UMREN: 1, UMREZ: 1, BMSCH: 1, LAR01: 'SETUP', VGE01: 'MIN', VGW01: o.setup || 0, LAR02: 'MACH', VGE02: 'MIN', VGW02: o.mach || 0, LAR03: 'LABOUR', VGE03: 'MIN', VGW03: o.labour || 0, LOANZ: 1, ANZZL: 1, SPMUS: 'X', SPLIM: Math.ceil(many / 3), CKSELKZ: 'X' });
  });
  forget(db); return { plnnr: nr, plnal: al };
}
/* CR01 { arbpl, werks, text, kostl, count, planr, shifts 2 } -> { objid }: work centre with cost centre and capacity, open Monday to Saturday in shifts of eight hours */
function CR01(ctx, p) {
  need(ctx, p, 'arbpl', 'text', 'kostl'); const { db } = ctx, werks = p.werks || '1010', on = ctx.date, by = ctx.user; if (db.count('CRHD', { OBJTY: 'A', ARBPL: p.arbpl, WERKS: werks })) ctx.error('CR', '195', `Resource ${p.arbpl} plant ${werks} already exists`); costCentre(ctx, p.kostl);
  const id = plus1(highest(db, 'CRHD', 'OBJID', 'WHERE "OBJTY"=\'A\''), 8), kap = plus1(highest(db, 'KAKO', 'KAPID'), 8), count = p.count || 1, person = p.planr || '001', shifts = p.shifts || 2, grad = p.ngrad || 85;
  db.insert('CRHD', { OBJTY: 'A', OBJID: id, BEGDA: on, ENDDA: END, AEDAT_GRND: on, AENAM_GRND: by, ARBPL: p.arbpl, WERKS: werks, VERWE: '0001', PLANV: '009', STAND: p.arbpl.slice(0, 4), VERAN: person, VGWTS: 'SAP1', STEUS: 'PP01', PAR01: 'SAP_01', PAR02: 'SAP_02', PAR03: 'SAP_03', VGE01: 'MIN', VGE02: 'MIN', VGE03: 'MIN', KAPID: kap, XKOST: 'X', XTERM: 'X', FORT1: 'SAP001', FORT2: 'SAP002' });
  db.insert('CRTX', { OBJTY: 'A', OBJID: id, SPRAS: 'E', KTEXT: p.text, KTEXT_UP: p.text.toUpperCase(), AEDAT_TEXT: on, AENAM_TEXT: by });
  ['SETUP', 'MACH', 'LABOUR'].forEach((l, i) => db.insert('CRCO', { OBJTY: 'A', OBJID: id, LASET: 'SAP1', ENDDA: END, LANUM: i + 1, BEGDA: on, AEDAT_KOST: on, AENAM_KOST: by, KOKRS, KOSTL: p.kostl, LSTAR: l, FORML: 'SAP00' + (i + 5), LEINH: 'STD' }));
  db.insert('CRCA', { OBJTY: 'A', OBJID: id, CANUM: 1, BEGDA: on, ENDDA: END, KAPID: kap, FORK1: 'SAP001', FORK2: 'SAP002', AEDAT_KAPA: on, AENAM_KAPA: by });
  db.insert('KAKO', { KAPID: kap, NAME: p.arbpl, WERKS: werks, KAPAR: '001', MEINS: 'STD', BEGZT: 21600, ENDZT: 21600 + shifts * 28800, PAUSE: shifts * 1800, NGRAD: grad, AZNOR: count, AZMAX: count, PLANR: person, KAPAVO: 'X', KAPLPL: 'X', VERSA: 1, UEBERLAST: 10 }); db.insert('KAKT', { KAPID: kap, SPRAS: 'E', KTEXT: p.text });
  db.insert('KAZY', { KAPID: kap, VERSN: '01', DATUB: END, ANZHL: count, ANZSH: shifts, ANZTG: 7, NGRAD: grad, FABTG: '1' });
  for (let d = 1; d <= 6; d++) for (let n = 1; n <= shifts; n++) { const einzt = Math.round((28800 - 1800) * grad / 100); db.insert('KAPA', { KAPID: kap, VERSN: '01', DATUB: END, TAGNR: d, SCHNR: n, ANZHL: count, BEGZT: 21600 + (n - 1) * 28800, ENDZT: 21600 + n * 28800, PAUSE: 1800, EINZT: einzt, KAPAZ: einzt * count, NGRAD: grad, FABTG: '1', WOTAG: d }); }
  forget(db); return { objid: id, kapid: kap };
}
const costCentre = (ctx, kostl) => ctx.db.select('CSKS', { KOKRS, KOSTL: kostl, DATBI: { op: '>=', v: ctx.date }, DATAB: { op: '<=', v: ctx.date } })[0] || ctx.error('KS', '114', `Cost center ${KOKRS} ${kostl} does not exist at ${ctx.date} .`);
/* CR02 { arbpl, werks, text, count (machines), kostl (from today on), person, xsprr: 'X' locks it } */
function CR02(ctx, p) {
  const { db } = ctx, werks = p.werks || '1010', c = centreOf(ctx, p.arbpl, werks), k = { OBJTY: 'A', OBJID: c.OBJID }, log = (t, w, s) => db.update(t, w, s); // change documents of work centres have to be switched on (OP40), here they are not
  if (p.text) log('CRTX', { ...k, SPRAS: 'E' }, { KTEXT: p.text, KTEXT_UP: p.text.toUpperCase() }); if (p.person) log('CRHD', k, { VERAN: p.person }); if (p.xsprr !== undefined) log('CRHD', k, { XSPRR: p.xsprr });
  if (p.kostl) { costCentre(ctx, p.kostl); for (const r of db.select('CRCO', { ...k, ENDDA: END })) log('CRCO', { ...k, LASET: r.LASET, ENDDA: END, LANUM: r.LANUM }, { KOSTL: p.kostl }); }
  if (p.count) { log('KAKO', { KAPID: c.KAPID }, { AZNOR: p.count, AZMAX: p.count }); db.update('KAZY', { KAPID: c.KAPID }, { ANZHL: p.count }); for (const r of db.select('KAPA', { KAPID: c.KAPID })) db.update('KAPA', Object.fromEntries(db.table('KAPA').keys.filter(f => f !== 'MANDT').map(f => [f, r[f]])), { ANZHL: p.count, KAPAZ: r.EINZT * p.count }); }
  db.update('CRHD', k, { AEDAT_GRND: ctx.date, AENAM_GRND: ctx.user }); forget(db); return { objid: c.OBJID };
}
/* C223 { matnr, werks, verid, text, stlal, plnnr, plnal, lot: [from, to], adatu, bdatu, lgort }: production version. Without a BOM or a routing it can't be used. */
function C223(ctx, p) {
  need(ctx, p, 'matnr', 'verid', 'plnnr'); const { db } = ctx, werks = p.werks || '1010', stlal = pad(p.stlal || 1, 2), al = pad(p.plnal || 1, 2), k = { MATNR: p.matnr, WERKS: werks, VERID: p.verid }; const c = plantData(ctx, p.matnr, werks); if (db.count('MKAL', k)) ctx.error('M3', '220', 'Master record already exists');
  if (!db.count('MAST', { MATNR: p.matnr, WERKS: werks, STLAL: stlal })) ctx.error('29', '257', 'No BOM exists for material/plant'); if (!db.count('MAPL', { MATNR: p.matnr, WERKS: werks, PLNTY: 'N', PLNNR: p.plnnr, PLNAL: al })) ctx.error('CP', '185', `Task list N ${p.plnnr} does not exist`);
  add(ctx, 'MATERIAL', p.matnr, 'MKAL', { ...k, BDATU: p.bdatu || END, ADATU: p.adatu || ctx.date, STLAL: stlal, STLAN: '1', PLNTY: 'N', PLNNR: p.plnnr, ALNAL: al, BESKZ: 'E', BSTMI: p.lot?.[0] || 0, BSTMA: p.lot?.[1] || 99999999, TEXT1: p.text || 'Standard version', PRFG_F: '1', PRFG_R: '1', PRFG_S: '1', PRDAT: ctx.date, ALORT: p.lgort || c.LGPRO });
  if (!c.VERKZ && db.table('MARC').byName.VERKZ) db.update('MARC', { MATNR: p.matnr, WERKS: werks }, { VERKZ: 'X' }); forget(db); return { verid: p.verid };
}
export default { CS01, CA01, CR01, CR02, C223 };
