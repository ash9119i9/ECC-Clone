// Settings of cash management, planning groups of customers and vendors, and the memo records of the treasurer.
import { addDays, pad, sum, weekday } from '../../core/util.js';
import { put, range } from '../kit.js';
import { ACC } from '../../setup/company.js';
import { A, DE } from './setup.js';
const GROUPS = [['A1', 'F1', 'Vendors, domestic', 'Domestic'], ['A2', 'F1', 'Vendors, foreign', 'Foreign'], ['A3', 'F1', 'Vendors, group companies', 'Group'], ['A7', 'PL', 'Wages and salaries', 'Wages'], ['A8', 'PL', 'Tax', 'Tax'], ['E1', 'F1', 'Customers, domestic', 'Domestic'], ['E2', 'F1', 'Customers, foreign', 'Foreign'], ['E3', 'F1', 'Customers, group companies', 'Group']];
export function settings(sys) {
  for (const [EBENE, ORIGN] of [['F0', 'BNK'], ['B1', 'BNK'], ['B2', 'BNK'], ['B5', 'BNK'], ['F1', 'PSK'], ['FF', 'PSK'], ['PL', 'DIS']]) put(sys, 'T036', { EBENE, ORIGN });
  for (const [GRUPP, EBENE, TEXTL, TEXTK] of GROUPS) { put(sys, 'T035', { GRUPP, EBENE }); put(sys, 'T035T', { SPRAS: 'E', GRUPP, TEXTL: TEXTL.slice(0, 30), TEXTK: TEXTK.slice(0, 10) }); } range(sys, 'FD_IDENR', '01', 1, '9999999999');
  const level = (k, FDLEV) => sys.db.update('SKB1', { SAKNR: k }, { FDLEV }); level(A.cheques, 'B1'); level(ACC.bankOut, 'B2'); level(A.unknown, 'B5');
}
// Runs before the first posting. The group follows the country and whether the partner belongs to the group.
export function groups(sys) {
  const { db } = sys; for (const [g, co, k, letter] of [['LFA1', 'LFB1', 'LIFNR', 'A'], ['KNA1', 'KNB1', 'KUNNR', 'E']]) for (const x of db.query(`SELECT b."${k}" n,b."BUKRS" b,a."LAND1" l,a."VBUND" v,t."LAND1" h FROM "${co}" b JOIN "${g}" a ON a."MANDT"=b."MANDT" AND a."${k}"=b."${k}" JOIN "T001" t ON t."MANDT"=b."MANDT" AND t."BUKRS"=b."BUKRS"`)) db.update(co, { [k]: x.n, BUKRS: x.b }, { FDGRV: letter + (x.v ? 3 : x.l === x.h ? 1 : 2) });
}
// Around the 20th the treasurer plans the wages at the end of the month and the tax of the next, by what was paid last time.
export function history(h) {
  const { sys, c, q, last, U, run } = h, { db } = sys, r = sys.rng.fork('finance/cash');
  for (let d = c.start; d <= last; d = addDays(d, 1)) if (d.slice(6) === '20') {
    const day = h.workday(d); if (day > last) continue; q.push(day, pad(r.int(10, 16), 2) + pad(r.int(0, 59), 2) + '20', e => { for (const b of ['1000', '2000', DE]) {
      const paid = like => -sum(db.query(`SELECT SUM(CASE WHEN b."SHKZG"='S' THEN b."DMBTR" ELSE -b."DMBTR" END) v FROM "BKPF" k CROSS JOIN "BSEG" b ON b."MANDT"=k."MANDT" AND b."BUKRS"=k."BUKRS" AND b."BELNR"=k."BELNR" AND b."GJAHR"=k."GJAHR" WHERE k."MANDT"='800' AND k."BUKRS"=? AND b."FDLEV"<>'' AND b."KOART"='S' AND k."BUDAT">? AND k."BKTXT" ${like}`, b, addDays(e.date, -32)), x => x.v || 0);
      const month = e.date.slice(0, 6), next = addDays(month + '28', 10).slice(0, 6), wages = paid(`LIKE 'Net %'`), who = b === DE ? U.by.de_head[0] : U.accountant, plan = (grupp, datum, v, text) => v > 0 && run(e, 'FF63', who, { bukrs: b, hkont: ACC.bank, grupp, datum, wrbtr: -Math.round(v / 1000) * 1000, text });
      plan('A7', addDays(next + '01', -1), wages || (b === DE ? 38000 : b === '1000' ? 9500000 : 1400000), 'Wages ' + month.slice(4) + '/' + month.slice(0, 4)); plan('A8', next + (b === DE ? '10' : '20'), paid(b === DE ? `LIKE 'VAT%'` : `LIKE 'GST%'`) || (b === DE ? 21000 : b === '1000' ? 5200000 : 800000), 'Tax ' + month.slice(4) + '/' + month.slice(0, 4));
    } });
  }
}
