// Stock at the end of past periods: MARDH (storage location), MBEWH (value), MCHBH (batch), MARCH (on the way between plants), MSKAH and EBEWH (stock of sales orders), MSPRH and QBEWH (stock of projects).
// SAP writes a row with the first movement in a later period, for the period just before it. A period without a row has the stock of the next row, or of the current table if there is none.
// The current tables keep the state of the period before (VM.. fields), so all rows of a period can be written when it can no longer be posted to.
import fi from '../../modules/fi.js';
import { pad, fiscal } from '../../core/util.js';

const before = p => p.monat === '01' ? { gjahr: String(p.gjahr - 1), monat: '12' } : { gjahr: p.gjahr, monat: pad(p.monat - 1, 2) }, keyOf = p => ({ LFGJA: p.gjahr, LFMON: p.monat });
const LOCATION = { LABST: 'VMLAB', UMLME: 'VMUML', INSME: 'VMINS', EINME: 'VMEIN', SPEME: 'VMSPE', RETME: 'VMRET' }, BATCH = { CLABS: 'CVMLA', CUMLM: 'CVMUM', CINSM: 'CVMIN', CEINM: 'CVMEI', CSPEM: 'CVMSP', CRETM: 'CVMRE' };
const VALUE = { LBKUM: 'VMKUM', SALK3: 'VMSAL', VPRSV: 'VMVPR', VERPR: 'VMVER', STPRS: 'VMSTP', PEINH: 'VMPEI', BKLAS: 'VMBKL', SALKV: 'VMSAV' };
const copy = (r, keys, map) => ({ ...Object.fromEntries(keys.map(k => [k, r[k]])), ...Object.fromEntries(Object.entries(map).map(([to, from]) => [to, r[from]])) });
const TABLES = [['MARD', 'MARDH', ['MATNR', 'WERKS', 'LGORT'], LOCATION], ['MCHB', 'MCHBH', ['MATNR', 'WERKS', 'LGORT', 'CHARG'], BATCH], ['MBEW', 'MBEWH', ['MATNR', 'BWKEY', 'BWTAR'], VALUE],
  ['MSKA', 'MSKAH', ['MATNR', 'WERKS', 'LGORT', 'CHARG', 'SOBKZ', 'VBELN', 'POSNR'], { KALAB: 'KAVLA', KAINS: 'KAVIN', KASPE: 'KAVSP' }], ['EBEW', 'EBEWH', ['MATNR', 'BWKEY', 'BWTAR', 'SOBKZ', 'VBELN', 'POSNR'], VALUE], ['MSPR', 'MSPRH', ['MATNR', 'WERKS', 'LGORT', 'CHARG', 'SOBKZ', 'PSPNR'], { PRLAB: 'PRVLA', PRINS: 'PRVIN', PRSPE: 'PRVSP' }], ['QBEW', 'QBEWH', ['MATNR', 'BWKEY', 'BWTAR', 'SOBKZ', 'PSPNR'], VALUE]], per = r => r.LFGJA + r.LFMON, shelf = new WeakMap();
/* What moved in this period: its state at the end of the period before goes into the history. For some days people can still post into the period that has just ended.
   What had not moved in it until then is kept in memory (quiet), and gets its row if such a late posting came. */
export function closeStock(db, werks, period) {
  const now = period.gjahr + period.monat, b = before(period), old = keyOf(b), early = keyOf(before(b)), mine = shelf.get(db) || new Map(); shelf.set(db, mine); const quiet = mine.get(werks) || [], next = []; mine.set(werks, next);
  for (const { t, r } of quiet) { const [name, h, keys, map] = TABLES[t], x = db.one(name, Object.fromEntries(keys.map(k => [k, r[k]]))); if (per(x) === per({ LFGJA: b.gjahr, LFMON: b.monat }) || (per(x) === now && Object.entries(map).some(([a, vm]) => x[vm] !== r[a]))) put(db, h, { ...copy(r, keys, Object.fromEntries(Object.keys(map).map(k => [k, k]))), ...early }); }
  TABLES.forEach(([name, h, keys, map], t) => { for (const r of db.select(name, { [map === VALUE ? 'BWKEY' : 'WERKS']: werks })) {
    if (per(r) !== now) { if (per(r) < now && per(r) !== '000000') next.push({ t, r }); continue; } const f = r.ERSDA && fiscal(r.ERSDA); if (f ? f.gjahr + f.monat !== now : r.VMVPR) put(db, h, { ...copy(r, keys, map), ...old }); } });
}
const put = (db, t, row) => { const k = Object.fromEntries(db.table(t).keys.filter(k => k !== 'MANDT').map(k => [k, row[k]])); if (!db.count(t, k)) db.insert(t, row); };
// Goods on the way between plants, at the moment the new period opens
function onTheWay(db, werks, period) {
  for (const r of db.query(`SELECT "MATNR" m,"UMLMC" u,"TRAME" t FROM "MARC" c WHERE "MANDT"='800' AND "WERKS"=? AND ("TRAME">0 OR "UMLMC">0 OR EXISTS (SELECT 1 FROM "MARCH" h WHERE h."MANDT"=c."MANDT" AND h."MATNR"=c."MATNR" AND h."WERKS"=c."WERKS"))`, werks)) put(db, 'MARCH', { MATNR: r.m, WERKS: werks, UMLMC: r.u, TRAME: r.t, ...keyOf(period) });
}
const plants = (db, bukrs) => db.select('T001K', { BUKRS: bukrs }).map(x => x.BWKEY);
// The period shift. After it the period before last is closed for good.
export function MMPV(ctx, p) {
  const { db } = ctx, last = db.one('MARV', { BUKRS: p.bukrs }), r = fi.MMPV(ctx, p); if (!last || r?.moved === false) return r;
  for (const w of plants(db, p.bukrs)) { closeStock(db, w, { gjahr: last.LFGJA, monat: last.LFMON }); onTheWay(db, w, { gjahr: last.LFGJA, monat: last.LFMON }); } return r;
}
// At the end of the data also for what moved in the running period
export const closeNow = db => { for (const m of db.select('MARV', {})) for (const w of plants(db, m.BUKRS)) closeStock(db, w, { gjahr: m.LFGJA, monat: m.LFMON }); };
// Stock at the end of a period as a report reads it. Returns [{ matnr, menge, wert }] of one plant.
export function stockAt(db, werks, gjahr, monat) {
  return db.query(`SELECT b."MATNR" matnr,COALESCE(h."LBKUM",b."LBKUM") menge,COALESCE(h."SALK3",b."SALK3") wert FROM "MBEW" b LEFT JOIN "MBEWH" h ON h."MANDT"=b."MANDT" AND h."MATNR"=b."MATNR" AND h."BWKEY"=b."BWKEY" AND h."BWTAR"=b."BWTAR" AND h."LFGJA"||h."LFMON"=(SELECT MIN(x."LFGJA"||x."LFMON") FROM "MBEWH" x WHERE x."MANDT"=b."MANDT" AND x."MATNR"=b."MATNR" AND x."BWKEY"=b."BWKEY" AND x."BWTAR"=b."BWTAR" AND x."LFGJA"||x."LFMON">=?) WHERE b."BWKEY"=? AND b."BWTAR"='' ORDER BY 1`, gjahr + monat, werks);
}
