// Master data of controlling and assets, and the plan of activity prices.
import { pad, r2 } from '../../core/util.js';
import { activityObject } from '../co.js';
import { forget } from '../production/structure.js';
import { add, caps, END, need } from './kit.js';
const KOKRS = '1000', p3 = i => pad(i, 3);

// KS01: { kostl, text, name, head, bukrs, kosar, khinr, prctr, werks, from } a new cost centre. It belongs to a group of the standard hierarchy.
function KS01(ctx, p) {
  need(ctx, p, 'kostl', 'text', 'head', 'kosar', 'khinr', 'bukrs'); const { db } = ctx, kostl = pad(p.kostl, 10), from = p.from || ctx.date, key = { KOKRS, KOSTL: kostl, DATBI: END }, id = KOKRS + kostl, no = (t, v) => ctx.error('00', '058', `Entry ${v} does not exist in ${t} (check entry)`), prctr = p.prctr || 'PC' + p.bukrs;
  if (db.count('CSKS', { KOKRS, KOSTL: kostl })) ctx.error('KS', '182', `Cost center ${kostl} already exists on the database`); if (!db.count('TKA02', { BUKRS: p.bukrs, KOKRS })) no('TKA02', p.bukrs); if (!db.count('SETHEADER', { SETCLASS: '0101', SUBCLASS: KOKRS, SETNAME: p.khinr })) no('SETHEADER', p.khinr);
  const c = db.select('CEPC', { PRCTR: prctr, KOKRS }, { limit: 1 })[0] || ctx.error('KM', '705', `Profit center ${prctr} does not exist`); if (c.LOCK_IND) ctx.error('KM', '136', `Profit center ${KOKRS}/${prctr} is locked for the date ${from}`);
  add(ctx, 'KOSTL', id, 'CSKS', { ...key, DATAB: from, ERSDA: ctx.date, USNAM: ctx.user, BUKRS: p.bukrs, KOSAR: p.kosar, VERAK: p.head.slice(0, 20).trim(), WAERS: 'INR', KHINR: p.khinr, PRCTR: prctr, WERKS: p.werks, FUNC_AREA: p.func || db.select('CSKS', { KOKRS, KOSAR: p.kosar, FUNC_AREA: { op: '>', v: '' } }, { limit: 1 })[0]?.FUNC_AREA, OBJNR: 'KS' + id, SPRAS: 'E', LAND1: 'IN' });
  add(ctx, 'KOSTL', id, 'CSKT', { SPRAS: 'E', ...key, KTEXT: p.text.slice(0, 20).trim(), LTEXT: (p.name || p.text).slice(0, 40), MCTXT: caps(p.text, 20) }); const n = { SETCLASS: '0101', SUBCLASS: KOKRS, SETNAME: p.khinr }, line = db.count('SETLEAF', n) + 1; db.insert('SETLEAF', { ...n, LINEID: line, VALSIGN: 'I', VALOPTION: 'EQ', VALFROM: kostl, VALTO: kostl, SEQNR: line }); return { kostl };
}
// KE51: { prctr, text, name, head, group, segment, from } a new profit centre.
function KE51(ctx, p) {
  need(ctx, p, 'prctr', 'text', 'head'); const { db } = ctx, khinr = p.group || 'PCSTD', from = p.from || ctx.date, id = p.prctr + KOKRS; if (db.count('CEPC', { PRCTR: p.prctr, KOKRS })) ctx.error('KM', '180', `Profit center already exists in controlling area ${KOKRS}`); if (!db.count('SETHEADER', { SETCLASS: '0106', SETNAME: khinr })) ctx.error('00', '058', `Entry ${khinr} does not exist in SETHEADER (check entry)`);
  add(ctx, 'PRCTR', id, 'CEPC', { PRCTR: p.prctr, DATBI: END, KOKRS, DATAB: from, ERSDA: ctx.date, USNAM: ctx.user, VERAK: p.head.slice(0, 20).trim(), WAERS: 'INR', KHINR: khinr, LAND1: 'IN', SPRAS: 'E', SEGMENT: p.segment }); add(ctx, 'PRCTR', id, 'CEPCT', { SPRAS: 'E', PRCTR: p.prctr, DATBI: END, KOKRS, KTEXT: p.text.slice(0, 20).trim(), LTEXT: (p.name || p.text).slice(0, 40), MCTXT: caps(p.text, 20) });
  const n = { SETCLASS: '0106', SUBCLASS: KOKRS, SETNAME: khinr }, line = db.count('SETLEAF', n) + 1; db.insert('SETLEAF', { ...n, LINEID: line, VALSIGN: 'I', VALOPTION: 'EQ', VALFROM: p.prctr, VALTO: p.prctr, SEQNR: line }); return { prctr: p.prctr };
}
// KA01 opens a cost element for an expense account that has none (category 01, 11, 12, 22 ...). KA06 creates a secondary one, which has no account: 21 settlement, 31 results, 41 overhead, 42 assessment, 43 activities.
const element = secondary => (ctx, p) => {
  need(ctx, p, 'kstar', 'katyp', 'text'); const { db } = ctx, kstar = pad(p.kstar, 10), { KTOPL } = db.one('TKA01', { KOKRS }), key = { KOKRS, KSTAR: kstar, DATBI: END }, id = KOKRS + kstar, account = db.one('SKA1', { KTOPL, SAKNR: kstar });
  if (db.count('CSKB', { KOKRS, KSTAR: kstar })) ctx.error('KS', '185', `Cost element ${kstar} already exists on the database`); if (secondary !== ['21', '31', '41', '42', '43', '50', '51', '52', '61', '66'].includes(p.katyp)) ctx.error('KS', secondary ? '045' : '046', `Use only ${secondary ? 'secondary' : 'primary'} cost element types for cost element ${kstar}`);
  if (!secondary && (!account || account.XBILK)) ctx.error('00', '058', `Entry ${KTOPL} ${kstar} does not exist in SKA1 (check entry)`); if (secondary && account) ctx.error('KS', '185', `Cost element ${kstar} already exists on the database`);
  if (!db.count('CSKA', { KTOPL, KSTAR: kstar })) { db.insert('CSKA', { KTOPL, KSTAR: kstar, ERSDA: ctx.date, USNAM: ctx.user }); db.insert('CSKU', { SPRAS: 'E', KTOPL, KSTAR: kstar, KTEXT: p.text.slice(0, 20).trim(), LTEXT: p.text.slice(0, 40), MCTXT: caps(p.text, 20) }); }
  add(ctx, 'KSTAR', id, 'CSKB', { ...key, DATAB: p.from || ctx.date, KATYP: p.katyp, ERSDA: ctx.date, USNAM: ctx.user, MGEFL: p.unit ? 'X' : '', MSEHI: p.unit }); return { kstar };
};
/* KP26: { gjahr, versn, plans: [{ kostl, lstar, months: [12 prices], fixed: share of it that is fixed cost, capacity }] } the planned price of an activity (COST) for each month, and how it is planned (COKL). One controlling document. */
function KP26(ctx, p) {
  need(ctx, p, 'gjahr', 'versn', 'plans'); const { db } = ctx; const v = db.one('TKA09', { KOKRS, VERSN: p.versn }) || ctx.error('KP', '232', 'Version does not exist'); if (!v.PLANNING) ctx.error('KP', '202', `Version ${p.versn} is not allowed for planning`);
  for (const x of p.plans) {
    const kostl = pad(x.kostl, 10), c = db.select('CSKS', { KOKRS, KOSTL: kostl, DATBI: { op: '>=', v: p.gjahr + '0101' } }, { limit: 1 })[0] || ctx.error('KS', '213', `Cost center ${KOKRS}/${kostl} does not exist completely from ${p.gjahr}0101 to ${p.gjahr}1231`), a = db.select('CSLA', { KOKRS, LSTAR: x.lstar }, { limit: 1 })[0] || ctx.error('KS', '212', `Activity type ${KOKRS}/${x.lstar} does not exist`), k = { LEDNR: '00', OBJNR: activityObject(c.KOSTL, x.lstar), GJAHR: p.gjahr, WRTTP: '01', VERSN: p.versn };
    const row = Object.fromEntries(x.months.flatMap((v, i) => [['TKG' + p3(i + 1), r2(v)], ['TKF' + p3(i + 1), r2(v * (x.fixed ?? 0.35))], ['TKE' + p3(i + 1), 1]])), old = db.select('COST', k, { limit: 1 })[0]; if (old) db.update('COST', k, row); else { db.insert('COST', { ...k, TARKZ: a.TARKZ || '001', PERBL: '016', VRGNG: 'RKP2', ...row }); }
    const m = { LEDNR: '00', OBJNR: k.OBJNR, GJAHR: p.gjahr, VERSN: p.versn }; if (!db.count('COKL', m)) db.insert('COKL', { ...m, TARKZ: a.TARKZ || '001', VKSTA: a.VKSTA, AEQUI: 1, FCLST: '1', FCKAP: '1', FCTKG: '1', FCTKF: '1', FCTKV: '1', TARKZ_I: a.TARKZ_I || '', LATYP: a.LATYP || '' });
  }
  const belnr = ctx.number('RK_BELEG', '01', { sub: KOKRS }); db.insert('COBK', { KOKRS, BELNR: belnr, GJAHR: p.gjahr, VERSN: p.versn, VRGNG: 'RKP2', ORGVG: 'RKP2', PERAB: '001', PERBI: '012', BLDAT: ctx.date, BUDAT: ctx.date, CPUDT: ctx.date, CPUTM: ctx.time, USNAM: ctx.user, SUMBZ: p.plans.length, KURST: 'M', KWAER: 'INR', REFBT: 'K', REFBN: belnr, AWTYP: 'COBK' }); forget(db); return { belnr };
}
// AS05 { bukrs, anln1, anln2, block } blocks an asset for acquisitions, or frees it. AS06 { ..., flag } sets the deletion flag, only when there is no value left on it.
const objectId = id => id.BUKRS + id.ANLN1 + id.ANLN2, assetOf = (ctx, p) => { need(ctx, p, 'bukrs', 'anln1'); const id = { BUKRS: p.bukrs, ANLN1: pad(p.anln1, 12), ANLN2: pad(p.anln2 || 0, 4) }; return { id, a: ctx.db.one('ANLA', id) || ctx.error('AA', '001', `Asset ${id.ANLN1} ${id.ANLN2} not in company code ${p.bukrs}`) }; };
const stamp = ctx => ({ AENAM: ctx.user, AEDAT: ctx.date });
function AS05(ctx, p) { const { id } = assetOf(ctx, p); ctx.updateLogged('ANLA', objectId(id), 'ANLA', id, { XSPEB: p.block === false ? '' : 'X' }); ctx.db.update('ANLA', id, stamp(ctx)); return p; }
function AS06(ctx, p) {
  const { id, a } = assetOf(ctx, p), flag = p.flag === false ? '' : 'X'; if (a.XLOEV && flag) ctx.error('AA', '181', `Main asset number ${id.ANLN1} ${id.ANLN2} marked for deletion`);
  if (flag && a.AKTIV !== '00000000' && a.DEAKT === '00000000') ctx.error('AA', '293', 'Deleting is not possible (see long text)'); ctx.updateLogged('ANLA', objectId(id), 'ANLA', id, { XLOEV: flag }); ctx.db.update('ANLA', id, stamp(ctx)); return p;
}
export default { KS01, KE51, KA01: element(false), KA06: element(true), KP26, AS05, AS06 };
