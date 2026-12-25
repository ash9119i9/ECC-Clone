// Every new plant has to live: buy, make, sell, repair, pay, count and close like the normal one. One query a rule, one number a plant. Used by check.js.
import { addDays, daysBetween } from '../../core/util.js';

const CENTRE = `(SELECT "KOSTL" FROM "CSKS" WHERE "KOKRS"='1000')`, ALL = ['factory', 'dc', 'service'], MAKES = ['factory'];
/* [area, what it must have, SQL with w = plant and n = count, least number a month at weight 1 (at most cut to a third for small plants), which plants, from how many days on]
   The least numbers are far below the plan. They find a plant that sleeps, not one that is a bit slow. */
const RULES = [
  ['purchasing', 'orders to suppliers', `SELECT p."WERKS" w,COUNT(*) n FROM "EKPO" p JOIN "EKKO" k ON k."MANDT"=p."MANDT" AND k."EBELN"=p."EBELN" WHERE k."BSTYP"='F' AND k."BSART"<>'UB' GROUP BY 1`, 12, ALL, 20],
  ['purchasing', 'goods receipts from suppliers', `SELECT "WERKS" w,COUNT(*) n FROM "MSEG" WHERE "BWART"='101' AND "EBELN"<>'' GROUP BY 1`, 9, ALL, 30],
  ['purchasing', 'invoices of suppliers', `SELECT "WERKS" w,COUNT(*) n FROM "RSEG" GROUP BY 1`, 6, ALL, 45],
  ['approvals', 'released orders', `SELECT p."WERKS" w,COUNT(DISTINCT k."EBELN") n FROM "EKKO" k JOIN "EKPO" p ON p."MANDT"=k."MANDT" AND p."EBELN"=k."EBELN" WHERE k."FRGSX"<>'' AND k."FRGKE"='R' GROUP BY 1`, 0.3, MAKES, 100],
  ['production', 'production orders', `SELECT "WERKS" w,COUNT(*) n FROM "AUFK" WHERE "AUTYP"='10' GROUP BY 1`, 20, MAKES, 20],
  ['production', 'confirmed operations', `SELECT "WERKS" w,COUNT(*) n FROM "AFRU" WHERE "AUFNR" IN (SELECT "AUFNR" FROM "AUFK" WHERE "AUTYP"='10') GROUP BY 1`, 40, MAKES, 30],
  ['production', 'parts taken for orders', `SELECT "WERKS" w,COUNT(*) n FROM "MSEG" WHERE "BWART"='261' GROUP BY 1`, 60, MAKES, 30],
  ['production', 'products received from orders', `SELECT "WERKS" w,COUNT(*) n FROM "MSEG" WHERE "BWART"='101' AND "EBELN"='' AND "AUFNR"<>'' GROUP BY 1`, 12, MAKES, 45],
  ['production', 'inspection lots', `SELECT "WERK" w,COUNT(*) n FROM "QALS" GROUP BY 1`, 4, MAKES, 45],
  ['sales', 'sales orders', `SELECT "WERKS" w,COUNT(*) n FROM "VBAP" GROUP BY 1`, 15, ALL, 20],
  ['sales', 'deliveries', `SELECT "WERKS" w,COUNT(*) n FROM "LIPS" GROUP BY 1`, 12, ALL, 30],
  ['sales', 'billed lines', `SELECT i."WERKS" w,COUNT(*) n FROM "VBRP" i JOIN "VBRK" k ON k."MANDT"=i."MANDT" AND k."VBELN"=i."VBELN" WHERE k."VBTYP"='M' GROUP BY 1`, 12, ALL, 30],
  ['logistics', 'goods from another plant', `SELECT "WERKS" w,COUNT(*) n FROM "MSEG" WHERE "EBELN" IN (SELECT "EBELN" FROM "EKKO" WHERE "BSART"='UB') AND "SHKZG"='S' GROUP BY 1`, 3, ['dc'], 45],
  ['logistics', 'counted materials', `SELECT "WERKS" w,COUNT(*) n FROM "ISEG" WHERE "XBLNI"='X' OR "XDIFF"='X' OR "XZAEL"='X' GROUP BY 1`, 1, ALL, 100],
  ['maintenance', 'machines', `SELECT "SWERK" w,COUNT(*) n FROM "ILOA" GROUP BY 1`, 0, ALL, 1, 10],
  ['maintenance', 'repair orders', `SELECT "WERKS" w,COUNT(*) n FROM "AUFK" WHERE "AUTYP"='30' GROUP BY 1`, 2, ALL, 45],
  ['people', 'cost centres with wages', `SELECT substr(c."PRCTR",3) w,COUNT(DISTINCT e."OBJNR") n FROM "COEP" e JOIN "COBK" h ON h."MANDT"=e."MANDT" AND h."KOKRS"=e."KOKRS" AND h."BELNR"=e."BELNR" JOIN "CSKS" c ON c."MANDT"=e."MANDT" AND c."KOKRS"=e."KOKRS" AND e."OBJNR" LIKE 'KS1000%' AND c."KOSTL"=substr(e."OBJNR",7) WHERE h."REFBK"='1000' AND e."KSTAR" BETWEEN '0000410000' AND '0000449999' AND e."WRTTP"='04' GROUP BY 1`, 0, ALL, 40, 3],
  ['controlling', 'costs on cost centres', `SELECT substr(c."PRCTR",3) w,COUNT(*) n FROM "COEP" e JOIN "CSKS" c ON c."MANDT"=e."MANDT" AND c."KOKRS"=e."KOKRS" AND e."OBJNR" LIKE 'KS1000%' AND c."KOSTL"=substr(e."OBJNR",7) WHERE e."WRTTP"='04' GROUP BY 1`, 60, ALL, 30],
  ['controlling', 'months with an allocation', `SELECT substr("BLTXT",8,4) w,COUNT(DISTINCT "GJAHR"||"PERAB") n FROM "COBK" WHERE "BLTXT" LIKE 'Cycle A1%' AND length("BLTXT")=11 GROUP BY 1`, 0, ALL, 75, 1],
  ['finance', 'lines of the ledger', `SELECT w,SUM(n) n FROM (SELECT substr("PRCTR",3) w,COUNT(*) n FROM "FAGLFLEXA" WHERE "PRCTR" LIKE 'PC1%' GROUP BY 1 UNION ALL SELECT substr("RPRCTR",3),COUNT(*) FROM "GLPCA" WHERE "RPRCTR" LIKE 'PC1%' GROUP BY 1) GROUP BY 1`, 600, ALL, 30],
  ['finance', 'lines of income', `SELECT substr("PRCTR",3) w,COUNT(*) n FROM "BSEG" WHERE "PRCTR" LIKE 'PC1%' AND "HKONT" LIKE '00003%' GROUP BY 1`, 8, ALL, 30],
  ['finance', 'closed stock periods', `SELECT "BWKEY" w,COUNT(DISTINCT "LFGJA"||"LFMON") n FROM "MBEWH" GROUP BY 1`, 0, ALL, 45, 1],
];
/* Returns what is wrong as texts and prints a table with a line per plant */
export function alive(sys, c, { print = true } = {}) {
  const { db } = sys, G = sys.group, end = sys.now || c.end, days = daysBetween(c.start, end), bad = [], shown = [];
  for (const [area, what, sql, least, kinds, from, flat] of RULES) {
    if (days < from) continue; const n = new Map(db.query(sql).map(x => [x.w, x.n])), of = G.plants.filter(p => kinds.includes(p.kind)); shown.push([what, n]);
    for (const p of of) { const want = flat ?? Math.max(1, Math.floor(least * Math.max(1 / 3, Math.min(1, p.weight)) * days / 30)), got = n.get(p.werks) || 0; if (got < want) bad.push(`${area}: plant ${p.werks} (${p.kind}) has ${got} ${what} in ${days} days, at least ${want} expected`); }
  }
  // Alive to the end: nobody stops after some months, except in the days of a long holiday
  for (const [what, sql] of [['goods movement', `SELECT "WERKS" w,MAX("BUDAT_MKPF") d FROM "MSEG" GROUP BY 1`], ['sales order', `SELECT i."WERKS" w,MAX(k."ERDAT") d FROM "VBAP" i JOIN "VBAK" k ON k."MANDT"=i."MANDT" AND k."VBELN"=i."VBELN" GROUP BY 1`], ['purchase order', `SELECT i."WERKS" w,MAX(k."BEDAT") d FROM "EKPO" i JOIN "EKKO" k ON k."MANDT"=i."MANDT" AND k."EBELN"=i."EBELN" WHERE k."BSTYP"='F' GROUP BY 1`]]) {
    if (days < 30) break; const last = new Map(db.query(sql).map(x => [x.w, x.d])); for (const p of G.plants) if ((last.get(p.werks) || '') < addDays(end, -18)) bad.push(`plant ${p.werks}: the last ${what} is of ${last.get(p.werks) || 'never'}`);
  }
  // Its people work with the system: users of every plant logged on, and with more than a few transactions
  const used = new Map(); for (const k of sys.usage?.keys() || []) { const [kind, t, u] = k.split('|'); if (kind !== 'T') continue; if (!used.has(u)) used.set(u, new Set()); used.get(u).add(t); }
  if (days >= 45 && used.size) for (const p of G.plants) { const l = [...new Set(Object.values(p.users || {}).flat().filter(u => typeof u === 'string'))], t = new Set(l.flatMap(u => [...used.get(u) || []])); if (l.length && (l.filter(u => used.has(u)).length < l.length / 3 || t.size < 6)) bad.push(`plant ${p.werks}: ${l.filter(u => used.has(u)).length} of ${l.length} users work, with ${t.size} transactions`); }
  if (print) for (const [what, n] of shown) console.log(`  ${what.padEnd(32)} ${G.plants.map(p => String(n.get(p.werks) || 0).padStart(6)).join('')}`);
  return bad;
}
