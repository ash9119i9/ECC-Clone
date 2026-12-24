/* Vendors with all their parts: XK01 centrally, MK01 for purchasing alone, FK01 adds the accounting data to a vendor that purchasing made. Change documents go to class KRED.
   { ktokk, lifnr? (an existing one is extended), lfa1: { name1, land1, ort01, pstlz, regio, stras, telf1, stcd3, ... }, lfb1: [{ bukrs, akont, zterm, ... }], lfm1: [{ ekorg, waers, zterm, ... }], lfbk: [{ banks, bankl, bankn, ... }] } */
import fi from '../../modules/fi.js';
import { add, caps, need, upper } from './kit.js';

const rows = x => [x || []].flat();
function vendorOf(ctx, lifnr) { return ctx.db.one('LFA1', { LIFNR: lifnr || '' }) || ctx.error('F2', '163', `Vendor ${lifnr} has not been created`); }
// The parts of the master record that a transaction shows. What it doesn't show can't be given.
const create = parts => (ctx, p) => {
  const { db } = ctx; for (const t of ['lfb1', 'lfm1', 'lfbk']) if (p[t] && !parts.includes(t)) ctx.error('00', '349', `Field ${t.toUpperCase()} does not exist in the screen SAPMF02K 0100`);
  for (const r of rows(p.lfb1)) if (!r.akont) ctx.error('00', '055', 'Fill in all required entry fields'); for (const r of rows(p.lfm1)) if (!r.waers) ctx.error('00', '055', 'Fill in all required entry fields');
  for (const r of rows(p.lfm1)) if (!db.count('T024E', { EKORG: r.ekorg || '' })) ctx.error('ME', '756', `Purchasing organization ${r.ekorg} does not exist`);
  if (p.lifnr && db.count('LFA1', { LIFNR: p.lifnr })) { // extend: the general data are there
    const mine = parts.filter(t => rows(p[t]).length); if (!mine.length) ctx.error('F2', '161', `Vendor ${p.lifnr} already exists`);
    for (const r of rows(p.lfb1)) { if (db.count('LFB1', { LIFNR: p.lifnr, BUKRS: r.bukrs })) ctx.error('F2', '162', `Vendor ${p.lifnr} already exists for company code ${r.bukrs}`); fi.FK02(ctx, { lifnr: p.lifnr, bukrs: r.bukrs, lfb1: r }); }
    for (const r of rows(p.lfm1)) { if (db.count('LFM1', { LIFNR: p.lifnr, EKORG: r.ekorg })) ctx.error('F2', '166', `Vendor ${p.lifnr} already exists for purchasing organization ${r.ekorg}`); fi.FK02(ctx, { lifnr: p.lifnr, ekorg: r.ekorg, lfm1: r }); }
    for (const r of rows(p.lfbk)) fi.FK02(ctx, { lifnr: p.lifnr, bank: { new: r } }); return { lifnr: p.lifnr };
  }
  const a = upper(p.lfa1); need(ctx, { ...p, name1: a.NAME1, land1: a.LAND1, ort01: a.ORT01 }, 'ktokk', 'name1', 'ort01', 'land1');
  const adrnr = ctx.number('ADRNR', '01'), sort = a.SORTL || a.NAME1.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10), made = fi.FK01(ctx, { ...p, lfa1: { anred: 'Company', ...p.lfa1, adrnr, sortl: sort } });
  db.insert('ADRC', { ADDRNUMBER: adrnr, DATE_FROM: '00010101', DATE_TO: '99991231', TITLE: '0003', NAME1: a.NAME1, CITY1: a.ORT01, POST_CODE1: a.PSTLZ, STREET: a.STRAS, COUNTRY: a.LAND1, REGION: a.REGIO, LANGU: 'E', SORT1: sort, TEL_NUMBER: a.TELF1, ADDR_GROUP: 'BP', MC_NAME1: caps(a.NAME1, 25), MC_CITY1: caps(a.ORT01, 25), MC_STREET: caps(a.STRAS, 25), DEFLT_COMM: 'LET', TIME_ZONE: a.LAND1 === 'IN' ? 'INDIA' : '', LANGU_CREA: 'E' });
  return made;
};
/* XK02 all parts, MK02 without accounting. { lifnr, lfa1, bukrs, lfb1, ekorg, lfm1, bank, wyt3: [{ parvw, lifn2 }] } as FK02. */
const change = parts => (ctx, p) => {
  const { db } = ctx; vendorOf(ctx, p.lifnr); for (const t of ['lfb1', 'bank']) if (p[t] && !parts.includes(t)) ctx.error('00', '349', `Field ${t.toUpperCase()} does not exist in the screen SAPMF02K 0100`);
  const { wyt3, ...rest } = p, r = fi.FK02(ctx, rest);
  for (const w of rows(wyt3)) { // another vendor sends the invoice or gets the order
    vendorOf(ctx, w.lifn2); const n = db.select('WYT3', { LIFNR: p.lifnr, EKORG: p.ekorg, PARVW: w.parvw }).length; add(ctx, 'KRED', p.lifnr, 'WYT3', { LIFNR: p.lifnr, EKORG: p.ekorg, PARVW: w.parvw, PARZA: n, ERNAM: ctx.user, ERDAT: ctx.date, LIFN2: w.lifn2 }); }
  return r;
};
/* XK05 { lifnr, sperr: all company codes, bukrs + sperr: one, sperm: all purchasing organisations, ekorg + sperm: one, sperq: reason of the quality department }. 'X' blocks, '' takes the block away. */
function XK05(ctx, p) {
  vendorOf(ctx, p.lifnr); if (p.sperr === undefined && p.sperm === undefined && p.sperq === undefined) need(ctx, p, 'sperr'); const set = {};
  if (p.sperr !== undefined && !p.bukrs) set.sperr = p.sperr; if (p.sperm !== undefined && !p.ekorg) set.sperm = p.sperm; if (p.sperq !== undefined) set.sperq = p.sperq;
  return fi.FK02(ctx, { lifnr: p.lifnr, ...(Object.keys(set).length && { lfa1: set }), ...(p.bukrs && p.sperr !== undefined && { bukrs: p.bukrs, lfb1: { sperr: p.sperr } }), ...(p.ekorg && p.sperm !== undefined && { ekorg: p.ekorg, lfm1: { sperm: p.sperm } }) });
}
/* XK06 { lifnr, loevm: 'X' or '', nodel: 'X' or '' }: marks a vendor for deletion in all company codes and purchasing organisations. The record stays until it is archived. */
function XK06(ctx, p) {
  const { db } = ctx, a = vendorOf(ctx, p.lifnr), loevm = p.loevm ?? 'X', log = (t, w, s) => ctx.updateLogged('KRED', p.lifnr, t, w, s); if (a.LOEVM === loevm && p.nodel === undefined) return { lifnr: p.lifnr };
  log('LFA1', { LIFNR: p.lifnr }, { LOEVM: loevm, ...(p.nodel !== undefined && { NODEL: p.nodel }) }); for (const b of db.select('LFB1', { LIFNR: p.lifnr }, { fields: ['BUKRS'] })) log('LFB1', { LIFNR: p.lifnr, BUKRS: b.BUKRS }, { LOEVM: loevm }); for (const m of db.select('LFM1', { LIFNR: p.lifnr }, { fields: ['EKORG'] })) log('LFM1', { LIFNR: p.lifnr, EKORG: m.EKORG }, { LOEVM: loevm });
  return { lifnr: p.lifnr };
}
// FK01 for a new vendor stays as it is in modules/fi.js. A vendor that purchasing made gets the accounting data here.
const extend = create(['lfb1', 'lfbk']), FK01 = (ctx, p) => p.lifnr && ctx.db.count('LFA1', { LIFNR: p.lifnr }) ? extend(ctx, p) : fi.FK01(ctx, p);
export default { XK01: create(['lfb1', 'lfm1', 'lfbk']), MK01: create(['lfm1']), FK01, XK02: change(['lfb1', 'bank']), MK02: change([]), XK05, XK06 };
