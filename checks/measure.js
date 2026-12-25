// Measures the simulated purchasing the same way the real log was measured, so the two can be compared.
import { readFileSync } from 'node:fs';
import { addDays } from '../core/util.js';
const M = JSON.parse(readFileSync(new URL('../simulation/calibration.json', import.meta.url))).measured;
// The real log has only normal purchase orders. So these stay out: contracts and quotations, orders between our own plants and companies,
// orders for a repair, an asset or a sales order, call-offs, returns, free goods and what the planning run or the automatic ordering wrote.
const NORMAL = `k."BSTYP"='F' AND k."BSART" IN ('NB','ZIMP') AND k."RESWK"='' AND NOT EXISTS (SELECT 1 FROM "LFA1" a WHERE a."MANDT"=k."MANDT" AND a."LIFNR"=k."LIFNR" AND a."VBUND"<>'') AND p."KNTTP" IN ('','K') AND p."KONNR"='' AND p."RETPO"='' AND NOT (p."PSTYP" NOT IN ('2','9') AND p."NETPR"=0) AND NOT EXISTS (SELECT 1 FROM "EBAN" r WHERE r."MANDT"=p."MANDT" AND r."BANFN"=p."BANFN" AND r."BNFPO"=p."BNFPO" AND r."ESTKZ" IN ('B','F'))`;
const day = f => `julianday(substr(${f},1,4)||'-'||substr(${f},5,2)||'-'||substr(${f},7,2))`, DAYS = `(${day('g')}-${day('d')})`;
const within = n => M.daysOrderToReceipt.find(([, d]) => d >= n)[0]; // share of the real lines that came within n days
export function measure(db, end) {
  const cut = addDays(end, -120); // younger lines are still on their way. Orders from before the two years are left out: only the slow ones of them are in the system.
  const L = `WITH l AS (SELECT p."EBELN" e, p."EBELP" i, p."LOEKZ" del, p."BANFN" pr, p."PSTYP" t, k."BEDAT" d FROM "EKPO" p JOIN "EKKO" k ON k."MANDT"=p."MANDT" AND k."EBELN"=p."EBELN" WHERE k."BEDAT">='20241201' AND k."BEDAT"<='${cut}' AND ${NORMAL}),
    s AS (SELECT * FROM l WHERE t IN ('0','3')),
    h AS (SELECT "EBELN" e,"EBELP" i, MIN(CASE WHEN "VGABE"='1' THEN "CPUDT"||"CPUTM" END) g, MIN(CASE WHEN "VGABE"='2' THEN "CPUDT"||"CPUTM" END) v, SUM("VGABE"='1' AND "SHKZG"='S') n FROM "EKBE" GROUP BY 1,2),
    x AS (SELECT s.*, h.g, h.v, h.n FROM s LEFT JOIN h ON h.e=s.e AND h.i=s.i),
    b AS (SELECT DISTINCT r."EBELN" e, r."EBELP" i FROM "RSEG" r CROSS JOIN "BKPF" f ON f."MANDT"=r."MANDT" AND f."AWTYP"='RMRP' AND f."AWKEY"=r."BELNR"||r."GJAHR" JOIN "CDPOS" c ON c."MANDANT"=f."MANDT" AND c."OBJECTCLAS"='BELEG' AND c."FNAME"='ZLSPR' AND c."OBJECTID"='800'||f."BUKRS"||f."BELNR"||f."GJAHR")
  `, v = s => Object.values(db.query(L + s)[0])[0];
  const chg = f => v(`SELECT AVG(l.e||l.i IN (SELECT c."OBJECTID"||substr(c."TABKEY",14,5) FROM "CDPOS" c WHERE c."OBJECTCLAS"='EINKBELEG' AND c."TABNAME"='EKPO' AND c."FNAME"='${f}')) FROM l`);
  return [
    ['No goods receipt', v('SELECT AVG(g IS NULL) FROM x'), M.noReceipt, 0.03], ['No invoice', v('SELECT AVG(v IS NULL) FROM x'), M.noInvoice, 0.05],
    ['Invoice before receipt', v('SELECT AVG(v<g) FROM x WHERE v IS NOT NULL AND g IS NOT NULL'), M.invoiceBeforeReceipt, 0.03],
    // How long suppliers need, from the order date to the first receipt. Each order follows its planned delivery time, all together look like the measured ones.
    ['Received within 10 days', v(`SELECT AVG(${DAYS}<=10) FROM x WHERE g IS NOT NULL`), within(10), 0.08], ['Received within 34 days', v(`SELECT AVG(${DAYS}<=34) FROM x WHERE g IS NOT NULL`), within(34.1), 0.05],
    ['More than one receipt', v('SELECT AVG(COALESCE(n,0)>1) FROM x'), M.moreThanOneReceipt, 0.03],
    ['Blocked, later released', v('SELECT AVG((x.e,x.i) IN (SELECT e,i FROM b)) FROM x WHERE v IS NOT NULL AND g IS NOT NULL'), M.blockReleased, 0.08],
    ['Order from a requisition', v(`SELECT AVG(pr<>'') FROM l`), M.requisitionShare, 0.05], ['Quantity changed', chg('MENGE'), M.quantityChanged, 0.025], ['Price changed', chg('NETPR'), M.priceChanged, 0.02],
    ['Line deleted', v(`SELECT AVG(del='L') FROM l`), M.itemDeleted, 0.015], ['Consignment', v(`SELECT AVG(t='2') FROM l`), M.consignment, 0.03], ['Service', v(`SELECT AVG(t='9') FROM l`), M.service, 0.03],
  ].map(([name, got, want, tol]) => ({ name, got, want, tol, ok: Math.abs(got - want) <= tol }));
}
