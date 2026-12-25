// SAP's own control reports, read only. The intelligence layer's completeness checks are compared with these.
// Signs: debit is plus, credit is minus. What we owe a vendor is therefore negative.
import { check as cofi } from './fi-cofi.js';
import { check as cash } from './fi-cash.js';
import { AREAS } from '../areas/index.js';
import { r2, pad, sum, fiscal, daysBetween } from '../core/util.js';
import { archived, MONTHS, PARTNER, totalSide } from './fi-post.js';
import { dueDate } from './fi.js';

const SG = `CASE WHEN SHKZG='S' THEN 1 ELSE -1 END`, HSL = MONTHS.map(m => 'HSL' + m), near = (a, b) => Math.abs(a - b) < 0.005;
const periv = (db, bukrs) => db.one('T001', { BUKRS: bukrs })?.PERIV || 'V3';
const chart = (db, bukrs) => db.one('T001', { BUKRS: bukrs }).KTOPL;
const pnl = (db, ktopl) => new Set(db.query(`SELECT SAKNR FROM SKA1 WHERE KTOPL=? AND GVTYP<>''`, ktopl).map(r => r.SAKNR));
const retained = (db, ktopl) => db.one('T030', { KTOPL: ktopl, KTOSL: 'BIL' })?.KONTS;
const accounts = (db, ktopl, ktosl) => [...new Set(db.select('T030', { KTOPL: ktopl, KTOSL: ktosl }).flatMap(r => [r.KONTS, r.KONTH]).filter(Boolean))];
const balances = map => [...map].sort((a, b) => a[0] < b[0] ? -1 : 1).map(([hkont, x]) => ({ hkont, opening: r2(x[0]), debit: r2(x[1]), credit: r2(x[2]), balance: r2(x[0] + x[1] - x[2]) })).filter(r => r.opening || r.debit || r.credit);

// Like S_ALR_87012277 or RFSSLD00: opening balance, debits and credits from period 1 up to monat, closing balance.
export function trialBalance(db, { bukrs, gjahr, monat = '16' }) {
  const map = new Map(), upTo = HSL.slice(0, +monat);
  for (const r of db.select('GLT0', { RLDNR: '00', BUKRS: bukrs, RYEAR: gjahr }, { fields: ['RACCT', 'DRCRK', 'HSLVT', ...upTo] })) { const x = map.get(r.RACCT) || [0, 0, 0], v = sum(upTo, f => r[f]); x[0] += r.HSLVT; if (r.DRCRK === 'S') x[1] += v; else x[2] -= v; map.set(r.RACCT, x); }
  return balances(map);
}
// The same from the line items, for years without archived documents before them. Opening balances are worked out from all earlier years, with profit and loss moved to retained earnings.
export function trialBalanceFromLines(db, { bukrs, gjahr, monat = '16' }) {
  const ktopl = chart(db, bukrs), pl = pnl(db, ktopl), re = retained(db, ktopl), map = new Map(), at = k => map.get(k) || map.set(k, [0, 0, 0]).get(k);
  for (const r of db.query(`SELECT b.HKONT, b.GJAHR, b.SHKZG, b.XNEGP, SUM(b.DMBTR) v FROM BSEG b JOIN BKPF k ON k.MANDT=b.MANDT AND k.BUKRS=b.BUKRS AND k.BELNR=b.BELNR AND k.GJAHR=b.GJAHR WHERE k.BSTAT NOT IN ('D','S') AND b.MANDT=? AND b.BUKRS=? AND (b.GJAHR<? OR (b.GJAHR=? AND k.MONAT<=?)) GROUP BY 1,2,3,4`, db.mandt, bukrs, gjahr, gjahr, String(monat).padStart(2, '0')))
    if (r.GJAHR === gjahr) at(r.HKONT)[totalSide(r) === 'S' ? 1 : 2] += r.XNEGP ? -r.v : r.v; else at(pl.has(r.HKONT) ? re : r.HKONT)[0] += r.SHKZG === 'S' ? r.v : -r.v;
  return balances(map);
}

// One row per vendor, or per customer with koart 'D' (then with kunnr and knc1). Without special G/L items (down payments) and noted items: items (BSIK and BSAK on the key date), lfc1 (monthly totals up to the END of the key date's period, so only comparable on a period end) and lines (BSEG).
export function vendorBalances(db, { bukrs, date, koart = 'K' }) {
  const P = PARTNER[koart], id = P.given, tot = P.totals.toLowerCase(), f = P.field, { gjahr, monat } = fiscal(date, periv(db, bukrs)), map = new Map(), at = k => map.get(k) || map.set(k, { [id]: k, items: 0, [tot]: 0, lines: 0 }).get(k), a = [db.mandt, bukrs, date];
  for (const r of db.query(`SELECT ${f} p, SUM(${SG}*DMBTR) v FROM (SELECT ${f},SHKZG,DMBTR FROM ${P.open} WHERE MANDT=? AND BUKRS=? AND BUDAT<=? AND UMSKZ='' UNION ALL SELECT ${f},SHKZG,DMBTR FROM ${P.cleared} WHERE MANDT=? AND BUKRS=? AND BUDAT<=? AND UMSKZ='' AND AUGDT>?) GROUP BY 1`, ...a, ...a, date)) at(r.p).items = r2(r.v);
  const first = db.query(`SELECT MIN(GJAHR) y FROM ${P.totals} WHERE MANDT=? AND BUKRS=?`, db.mandt, bukrs)[0].y;
  for (const r of db.query(`SELECT * FROM ${P.totals} WHERE MANDT=? AND BUKRS=? AND GJAHR<=?`, db.mandt, bukrs, gjahr)) at(r[f])[tot] += (r.GJAHR === first ? r.UMSAV : 0) + sum(r.GJAHR < gjahr ? MONTHS : MONTHS.slice(0, +monat), m => r[`UM${m}S`] - r[`UM${m}H`]);
  for (const r of db.query(`SELECT b.${f} p, SUM(CASE WHEN b.SHKZG='S' THEN b.DMBTR ELSE -b.DMBTR END) v FROM BSEG b JOIN BKPF k ON k.MANDT=b.MANDT AND k.BUKRS=b.BUKRS AND k.BELNR=b.BELNR AND k.GJAHR=b.GJAHR WHERE b.MANDT=? AND b.BUKRS=? AND b.KOART='${koart}' AND b.UMSKZ='' AND k.BSTAT NOT IN ('D','S') AND k.BUDAT<=? GROUP BY 1`, ...a)) at(r.p).lines = r2(r.v);
  return [...map.values()].map(r => ({ ...r, [tot]: r2(r[tot]) })).sort((x, y) => x[id] < y[id] ? -1 : 1);
}
export const customerBalances = (db, p) => vendorBalances(db, { ...p, koart: 'D' });
// Vendor items open on the key date (FBL1N), with due date and days overdue.
export function openItems(db, { bukrs, date }) {
  const f = 'LIFNR,BELNR,GJAHR,BUZEI,BLART,BUDAT,BLDAT,XBLNR,ZUONR,WAERS,SHKZG,DMBTR,WRBTR,ZFBDT,ZTERM,ZBD1T,ZBD2T,ZBD3T,ZBD1P,ZBD2P,ZLSPR,REBZG,HKONT', a = [db.mandt, bukrs, date];
  return db.query(`SELECT ${f} FROM BSIK WHERE MANDT=? AND BUKRS=? AND BUDAT<=? AND BSTAT<>'S' UNION ALL SELECT ${f} FROM BSAK WHERE MANDT=? AND BUKRS=? AND BUDAT<=? AND AUGDT>? AND BSTAT<>'S' ORDER BY 1,3,2,4`, ...a, ...a, date)
    .map(r => { const due = dueDate(r).net; return { lifnr: r.LIFNR, belnr: r.BELNR, gjahr: r.GJAHR, buzei: r.BUZEI, blart: r.BLART, budat: r.BUDAT, xblnr: r.XBLNR, waers: r.WAERS, amount: r.SHKZG === 'S' ? r.DMBTR : -r.DMBTR, due, overdue: Math.max(0, daysBetween(due, date)), zlspr: r.ZLSPR }; });
}
export function agedPayables(db, { bukrs, date }) {
  const map = new Map(), names = ['notDue', 'd30', 'd60', 'd90', 'older'];
  for (const i of openItems(db, { bukrs, date })) { const r = map.get(i.lifnr) || { lifnr: i.lifnr, notDue: 0, d30: 0, d60: 0, d90: 0, older: 0, total: 0 }, n = names[i.overdue === 0 ? 0 : i.overdue <= 30 ? 1 : i.overdue <= 60 ? 2 : i.overdue <= 90 ? 3 : 4]; r[n] = r2(r[n] + i.amount); r.total = r2(r.total + i.amount); map.set(i.lifnr, r); }
  return [...map.values()];
}

// Like MB5S: per PO item what was received and what was invoiced (EKBE), and what is left on the GR/IR account (BSEG).
// received and invoiced are values in local currency. A goods receipt credits the account, an invoice debits it, so history = invoiced - received should equal account.
export function grirList(db, { bukrs }) {
  const acc = accounts(db, chart(db, bukrs), 'WRX'), marks = acc.map(() => '?').join(','), map = new Map(), at = r => { const k = r.EBELN + r.EBELP; return map.get(k) || map.set(k, { ebeln: r.EBELN, ebelp: r.EBELP, qtyReceived: 0, qtyInvoiced: 0, received: 0, invoiced: 0, history: 0, account: 0, open: 0 }).get(k); };
  if (!acc.length) return [];
  for (const r of db.query(`SELECT h.EBELN, h.EBELP, SUM(CASE WHEN h.VGABE='1' THEN s*h.MENGE ELSE 0 END) mr, SUM(CASE WHEN h.VGABE='2' THEN s*h.MENGE ELSE 0 END) mi, SUM(CASE WHEN h.VGABE='1' THEN s*v ELSE 0 END) r, SUM(CASE WHEN h.VGABE<>'1' THEN s*v ELSE 0 END) i
    FROM (SELECT *, ${SG} s, AREWR v FROM EKBE WHERE VGABE IN ('1','2','3')) h JOIN EKKO k ON k.MANDT=h.MANDT AND k.EBELN=h.EBELN WHERE k.BUKRS=? GROUP BY 1,2`, bukrs))
    Object.assign(at(r), { qtyReceived: r.mr, qtyInvoiced: r.mi, received: r2(r.r), invoiced: r2(r.i), history: r2(r.i - r.r) });
  for (const r of db.query(`SELECT EBELN, EBELP, SUM(${SG}*DMBTR) v, SUM(CASE WHEN AUGBL='' THEN ${SG}*DMBTR ELSE 0 END) o FROM BSEG WHERE BUKRS=? AND HKONT IN (${marks}) AND NOT (EBELN='' AND AUGBL<>'' AND AUGDT<=?) GROUP BY 1,2`, bukrs, ...acc, archived(db).get(bukrs) || '')) Object.assign(at(r), { account: r2(r.v), open: r2(r.o) });
  return [...map.values()].map(r => ({ ...r, diff: r2(r.account - r.history) })).sort((a, b) => a.ebeln + a.ebelp < b.ebeln + b.ebelp ? -1 : 1);
}

// Like MB5L: stock value in material valuation against the balance of the stock accounts (T030 BSX per valuation class).
export function stockValue(db) { // own stock, and stock made or bought for one sales order (EBEW) or project (QBEW)
  const out = [];
  for (const { BUKRS: bukrs, KTOPL: ktopl } of db.select('T001', {})) {
    const map = new Map(), t030 = db.select('T030', { KTOPL: ktopl, KTOSL: 'BSX' }), at = h => map.get(h) || map.set(h, { bukrs, hkont: h, bklas: [], mbew: 0, gl: 0 }).get(h);
    for (const k of db.select('T001K', { BUKRS: bukrs })) for (const t of t030) if (t.BWMOD === k.BWMOD) { const r = at(t.KONTS); if (!r.bklas.includes(t.BKLAS)) r.bklas.push(t.BKLAS); }
    if (!map.size) continue;
    for (const r of db.query(`SELECT k.BWMOD, m.BKLAS, SUM(m.SALK3) v FROM (${['MBEW', 'EBEW', 'QBEW'].map(t => `SELECT MANDT,BWKEY,BKLAS,SALK3 FROM ${t} WHERE BWTTY='' OR BWTAR<>''`).join(' UNION ALL ')}) m JOIN T001K k ON k.MANDT=m.MANDT AND k.BWKEY=m.BWKEY WHERE k.BUKRS=? GROUP BY 1,2`, bukrs)) { const t = t030.find(x => x.BWMOD === r.BWMOD && x.BKLAS === r.BKLAS); at(t ? t.KONTS : `no account for class ${r.BKLAS}`).mbew += r.v; }
    for (const r of db.query(`SELECT RACCT, SUM(${HSL.join('+')}+CASE WHEN RYEAR=(SELECT MIN(RYEAR) FROM GLT0 WHERE BUKRS=?) THEN HSLVT ELSE 0 END) v FROM GLT0 WHERE RLDNR='00' AND BUKRS=? GROUP BY 1`, bukrs, bukrs)) if (map.has(r.RACCT)) map.get(r.RACCT).gl = r.v;
    for (const r of map.values()) out.push({ ...r, mbew: r2(r.mbew), gl: r2(r.gl), diff: r2(r.gl - r.mbew) });
  }
  return out;
}

// Every place where two parts of the system disagree. Empty on a clean system.
// Each entry: { check, key, expected, actual }.
export function reconcile(db) { return [...core(db), ...newLedger(db), ...position(db), ...AREAS.flatMap(a => a.reconcile?.(db) || [])]; }
const position = db => { const out = []; cash(db, (check, key, expected, actual) => out.push({ check, key, expected, actual })); return out; };
// The new general ledger, if it is active: totals (FAGLFLEXT) against line items (FAGLFLEXA), line items against the documents and the classic ledger, every profit centre balances, split information against open items, and the ledgers differ only by entries made for one ledger.
function newLedger(db) {
  const on = db.one('FAGL_ACTIVEC'); if (on?.ACTIVE !== 'X') return []; const out = [], add = (check, key, expected, actual) => out.push({ check, key, expected, actual }), q = (s, ...a) => db.query(s, ...a), cut = archived(db), sums = (f, t = 'HSL') => ['VT', ...MONTHS].map(m => `ROUND(SUM(${f}"${t}${m}"),2) ${t}${m}`).join(','), S = ['VT', ...MONTHS];
  const zero = db.one('T8G30B', { LINETYPE: '01001' })?.ACCOUNT, cos = new Map(db.select('T882G', {}).map(g => [g.RBUKRS + g.RLDNR, g])), lead = db.one('T881', { XLEADING: 'X' }).RLDNR, limit = new Map([...cos].map(([k, g]) => { const d = cut.get(g.RBUKRS); if (!d) return [k, '']; const f = fiscal(d, g.PERIV); return [k, f.gjahr + pad(f.monat, 2)]; })), old = (b, l, y, m) => y + m <= limit.get(b + l);
  const plus = (m, k, v) => m.set(k, (m.get(k) || 0) + v), items = new Map(), totals = new Map(), centre = new Map(), by = r => r.u || r.f ? [r.u, r.f] : []; // business and functional area
  for (const r of q(`SELECT "RBUKRS" b,"RLDNR" l,"RYEAR" y,"RACCT" a,"PRCTR" p,"SEGMENT" s,"DRCRK" d,"POPER" m,"RBUSA" u,"RFAREA" f,SUM("HSL") h FROM "FAGLFLEXA" GROUP BY 1,2,3,4,5,6,7,8,9,10`)) items.set([r.b, r.l, r.y, r.a, r.p, r.s, r.d, r.m.slice(1), ...by(r)].join('/'), r.h);
  for (const r of q(`SELECT "RBUKRS" b,"RLDNR" l,"RYEAR" y,"RACCT" a,"PRCTR" p,"SEGMENT" s,"DRCRK" d,"RBUSA" u,"RFAREA" f,${sums('')} FROM "FAGLFLEXT" WHERE "RRCTY"='0' GROUP BY 1,2,3,4,5,6,7,8,9`)) for (const m of S) { const v = r['HSL' + m]; if (!v) continue; if (m !== 'VT') totals.set([r.b, r.l, r.y, r.a, r.p, r.s, r.d, m, ...by(r)].join('/'), v); plus(centre, [r.b, r.l, r.y, r.p, r.s, m].join('/'), v); }
  for (const k of new Set([...items.keys(), ...totals.keys()])) { const [b, l, y, a, , , , m] = k.split('/'), x = r2(items.get(k) || 0), t = r2(totals.get(k) || 0); if (!near(x, t) && !old(b, l, y, m)) add('NEW_LEDGER_LINES_VS_TOTALS', k, x, t); }
  for (const [k, v] of centre) if (Math.abs(v) > 0.05) add('PROFIT_CENTRE_BALANCE', k, 0, r2(v));
  for (const r of q(`SELECT "RBUKRS" b,"RLDNR" l,"BELNR" n,"GJAHR" y,"PRCTR" p,SUM("HSL") h FROM "FAGLFLEXA" GROUP BY 1,2,3,4,5 HAVING ABS(SUM("HSL"))>0.005`)) add('SPLIT_BALANCE', `${r.b}/${r.n}/${r.y}/${r.l}/${r.p}`, 0, r2(r.h));
  // The leading ledger has the same amount per line as the document; only lines between profit centres have no line in the document.
  for (const r of q(`SELECT f.b,f.n,f.y,f.i,f.h,CASE WHEN s."SHKZG"='S' THEN s."DMBTR" ELSE -s."DMBTR" END d FROM (SELECT "RBUKRS" b,"BELNR" n,"GJAHR" y,"BUZEI" i,SUM("HSL") h,MAX("RACCT") a FROM "FAGLFLEXA" WHERE "RLDNR"=? AND "BUZEI"<>'000' GROUP BY 1,2,3,4) f LEFT JOIN "BSEG" s ON s."MANDT"=? AND s."BUKRS"=f.b AND s."BELNR"=f.n AND s."GJAHR"=f.y AND s."BUZEI"=f.i AND s."HKONT"=f.a WHERE s."BELNR" IS NULL OR ABS(f.h-d)>0.005`, lead, db.mandt)) add('NEW_LEDGER_VS_DOCUMENT', `${r.b}/${r.n}/${r.y}/${r.i}`, r.d ?? 'line', r2(r.h));
  for (const r of q(`SELECT s."BUKRS" b,s."BELNR" n,s."GJAHR" y,s."BUZEI" i FROM "BSEG" s JOIN "BKPF" k ON k."MANDT"=s."MANDT" AND k."BUKRS"=s."BUKRS" AND k."BELNR"=s."BELNR" AND k."GJAHR"=s."GJAHR" WHERE k."BSTAT"='' AND k."BUDAT">=? AND NOT EXISTS (SELECT 1 FROM "FAGLFLEXA" f WHERE f."RCLNT"=s."MANDT" AND f."RYEAR"=s."GJAHR" AND f."DOCNR"=s."BELNR" AND f."RLDNR"=? AND f."RBUKRS"=s."BUKRS" AND f."BUZEI"=s."BUZEI")`, on.SPLITDATE_ACTIVE, lead)) add('NEW_LEDGER_VS_DOCUMENT', `${r.b}/${r.n}/${r.y}/${r.i}`, 'general ledger view', 'none');
  if (on.WRITE_GLT0) { // both ledgers are kept
    const classic = new Map(q(`SELECT "BUKRS"||'/'||"RYEAR"||'/'||"RACCT" k,${sums('')} FROM "GLT0" WHERE "RLDNR"='00' GROUP BY 1`).map(r => [r.k, r])), now = new Map(q(`SELECT "RBUKRS"||'/'||"RYEAR"||'/'||"RACCT" k,${sums('')} FROM "FAGLFLEXT" WHERE "RLDNR"=? AND "RRCTY"='0' AND "RACCT"<>? GROUP BY 1`, lead, zero).map(r => [r.k, r])), first = new Map(q(`SELECT "RBUKRS" b,MIN("RYEAR") y FROM "FAGLFLEXT" WHERE "RLDNR"=? AND "RRCTY"='0' GROUP BY 1`, lead).map(r => [r.b, r.y]));
    for (const k of new Set([...classic.keys(), ...now.keys()])) { const [b, y] = k.split('/'); if (y < first.get(b)) continue; const bad = S.filter(m => !near(classic.get(k)?.['HSL' + m] || 0, now.get(k)?.['HSL' + m] || 0)); if (bad.length) add('NEW_LEDGER_VS_CLASSIC', `${k}/${bad[0]}`, classic.get(k)?.['HSL' + bad[0]] || 0, now.get(k)?.['HSL' + bad[0]] || 0); }
  }
  for (const [t, f] of [['BSIK', 'LIFNR'], ['BSID', 'KUNNR'], ['BSAK', 'LIFNR'], ['BSAD', 'KUNNR']]) for (const r of q(`SELECT i."BUKRS" b,i."BELNR" n,i."GJAHR" y,i."BUZEI" z,i."DMBTR" d,(SELECT ROUND(SUM(v."WRBTR"),2) FROM "FAGL_SPLINFO_VAL" v WHERE v."MANDT"=i."MANDT" AND v."BELNR"=i."BELNR" AND v."GJAHR"=i."GJAHR" AND v."BUKRS"=i."BUKRS" AND v."BUZEI"=i."BUZEI" AND v."CURTP"='10') v FROM "${t}" i WHERE i."BSTAT"='' AND i."${f}"<>'' AND (v IS NULL OR ABS(v-d)>0.005)`)) if (r.v !== null || r.d) add('SPLIT_INFORMATION', `${t} ${r.b}/${r.n}/${r.y}/${r.z}`, r.d, r.v ?? 'none');
  // Other ledgers: all differences come from entries for that ledger (BSEG_ADD). Compared over all periods, because the fiscal years differ.
  for (const { RBUKRS: b, RLDNR: l } of cos.values()) if (l !== lead) {
    const want = new Map(q(`SELECT a."HKONT" k,SUM(CASE WHEN a."SHKZG"='S' THEN a."DMBTR" ELSE -a."DMBTR" END) v FROM "BSEG_ADD" a JOIN "BKPF" h ON h."MANDT"=a."MANDT" AND h."BUKRS"=a."BUKRS" AND h."BELNR"=a."BELNR" AND h."GJAHR"=a."GJAHR" JOIN "FAGL_TLDGRP_MAP" m ON m."MANDT"=h."MANDT" AND m."LDGRP"=h."LDGRP" WHERE a."BUKRS"=? AND m."RLDNR"=? GROUP BY 1`, b, l).map(r => [r.k, r2(r.v)])), have = new Map(); for (const r of q(`SELECT "RACCT" k,"RLDNR" l,SUM("HSL") v FROM "FAGLFLEXA" WHERE "RBUKRS"=? AND "RLDNR" IN (?,?) GROUP BY 1,2`, b, l, lead)) plus(have, r.k, r.l === l ? r.v : -r.v);
    for (const k of new Set([...want.keys(), ...have.keys()])) if (!near(want.get(k) || 0, r2(have.get(k) || 0))) add('LEDGER_DIFFERENCE', `${b}/${l}/${k}`, want.get(k) || 0, r2(have.get(k) || 0));
    // The balance at the end: other ledger less leading ledger is the same as these entries.
    const end = r => q(`SELECT "RACCT" k,SUM(${S.map(m => `"HSL${m}"`).join('+')}) v FROM "FAGLFLEXT" WHERE "RBUKRS"=? AND "RLDNR"=? AND "RRCTY"='0' AND "RYEAR"=(SELECT MAX("RYEAR") FROM "FAGLFLEXT" WHERE "RBUKRS"=? AND "RLDNR"=? AND "RRCTY"='0') GROUP BY 1`, b, r, b, r), bs = new Set(db.select('SKA1', { XBILK: 'X' }, { fields: ['SAKNR'] }).map(x => x.SAKNR)), diff = new Map(); for (const r of end(l)) plus(diff, r.k, r.v); for (const r of end(lead)) plus(diff, r.k, -r.v);
    const keep = retained(db, 'RPCA'); for (const [k, v] of diff) if (bs.has(k) && k !== keep && !near(r2(v), want.get(k) || 0)) add('LEDGER_DIFFERENCE', `${b}/${l}/${k}/balance`, want.get(k) || 0, r2(v));
  }
  cofi(db, add);
  return out;
}
function core(db) {
  const out = [], add = (check, key, expected, actual) => out.push({ check, key, expected, actual }), q = (s, ...a) => db.query(s, ...a);
  const doc = r => `${r.BUKRS}/${r.BELNR}/${r.GJAHR}`, line = r => `${doc(r)}/${r.BUZEI}`, DOC = (a, b) => `${a}.MANDT=${b}.MANDT AND ${a}.BUKRS=${b}.BUKRS AND ${a}.BELNR=${b}.BELNR AND ${a}.GJAHR=${b}.GJAHR`, sg = t => `CASE WHEN ${t}.SHKZG='S' THEN 1 ELSE -1 END`;
  const cut = archived(db), gone = (b, d) => d <= (cut.get(b) || ''), last = new Map([...cut].map(([b, d]) => { const f = fiscal(d, periv(db, b)); return [b, f.gjahr + pad(f.monat, 2)]; })), old = (b, y, m) => y + m <= (last.get(b) || '');
  // Before the cut-off the lines may be less than the total, but never more and never on the other side
  const partly = (check, want, have, period) => { for (const k of new Set([...want.keys(), ...have.keys()])) { const a = r2(want.get(k) || 0), b = r2(have.get(k) || 0); if (!near(a, b) && !(period(k) && Math.abs(a) < Math.abs(b) && a * b >= 0)) add(check, k, a, b); } };
  const compare = (check, want, have) => { for (const k of new Set([...want.keys(), ...have.keys()])) { const a = r2(want.get(k) || 0), b = r2(have.get(k) || 0); if (!near(a, b)) add(check, k, a, b); } }, plus = (m, k, v) => m.set(k, (m.get(k) || 0) + v);

  // Documents: header and lines belong together, and each document balances. Noted items (S) have one line only. They and recurring entries (D) are not in the totals.
  const real = `NOT EXISTS (SELECT 1 FROM BKPF x WHERE x.BSTAT IN ('D','S') AND x.MANDT=b.MANDT AND x.BUKRS=b.BUKRS AND x.BELNR=b.BELNR AND x.GJAHR=b.GJAHR)`, noted = new Set(q(`SELECT BUKRS,BELNR,GJAHR FROM BKPF WHERE BSTAT='S'`).map(doc));
  for (const r of q(`SELECT b.BUKRS,b.BELNR,b.GJAHR, SUM(${sg('b')}*b.DMBTR) d, SUM(${sg('b')}*b.WRBTR) w FROM BSEG b GROUP BY b.MANDT,b.BUKRS,b.BELNR,b.GJAHR HAVING ABS(SUM(${sg('b')}*b.DMBTR))>0.005 OR ABS(SUM(${sg('b')}*b.WRBTR))>0.005`)) if (!noted.has(doc(r))) add('DOCUMENT_BALANCE', doc(r), 0, r2(r.d) || r2(r.w));
  for (const r of q(`SELECT k.BUKRS,k.BELNR,k.GJAHR FROM BKPF k WHERE k.BSTAT='' AND NOT EXISTS (SELECT 1 FROM BSEG b WHERE ${DOC('b', 'k')})`)) add('HEADER_WITHOUT_LINES', doc(r), 'lines', 'none');
  for (const r of q(`SELECT DISTINCT b.BUKRS,b.BELNR,b.GJAHR FROM BSEG b LEFT JOIN BKPF k ON ${DOC('k', 'b')} WHERE k.BELNR IS NULL`)) add('LINES_WITHOUT_HEADER', doc(r), 'header', 'none');

  // Line items against monthly totals: G/L accounts (GLT0), vendors (LFC1) and customers (KNC1), special G/L items per year (LFC3, KNC3).
  const gl = new Map(), glt0 = new Map(), glYear = new Map(), open = new Map(), areaYear = new Map(), areaOpen = new Map(), started = new Set(), acct = Object.fromEntries(Object.entries(PARTNER).map(([k, P]) => [k, { P, lines: new Map(), totals: new Map(), year: new Map(), open: new Map(), started: new Set(), special: new Map(), specialTotals: new Map(), specialYear: new Map(), specialOpen: new Map() }]));
  for (const r of q(`SELECT b.BUKRS,b.GJAHR,b.HKONT,b.PSWSL,b.SHKZG,b.KOART K,b.LIFNR,b.KUNNR,b.UMSKZ,k.MONAT,b.GSBER,b.XNEGP, SUM(b.DMBTR) d, SUM(b.PSWBT) t FROM BSEG b JOIN BKPF k ON ${DOC('k', 'b')} WHERE k.BSTAT NOT IN ('D','S') GROUP BY 1,2,3,4,5,6,7,8,9,10,11,12`)) {
    // A negative posting stands on the other side of the totals, with a minus
    const s = r.SHKZG === 'S' ? 1 : -1, side = totalSide(r), up = side === r.SHKZG ? 1 : -1, k = `${r.BUKRS}/${r.GJAHR}/${r.HKONT}/${r.PSWSL}${r.GSBER && ' ' + r.GSBER}/${side}/${r.MONAT}`; plus(gl, k, s * r.d); plus(gl, k + '/doc.currency', s * r.t);
    const A = acct[r.K]; if (A) { const id = `${r.BUKRS}/${r.GJAHR}/${r[A.P.field]}`; if (r.UMSKZ) plus(A.special, `${id}/${r.UMSKZ}/${side}`, up * r.d); else plus(A.lines, `${id}/${side}/${r.MONAT}`, up * r.d); }
  }
  for (const r of q(`SELECT * FROM GLT0 WHERE RLDNR='00'`)) {
    const y = `${r.BUKRS}/${r.RYEAR}/${r.RACCT}`; let total = 0; plus(open, y, r.HSLVT); plus(areaOpen, `${y}/${r.RBUSA}`, r.HSLVT); if (r.HSLVT) started.add(`${r.BUKRS}/${r.RYEAR}`);
    for (const m of MONTHS) if (r['HSL' + m] || r['TSL' + m]) { const k = `${y}/${r.RTCUR}${r.RBUSA && ' ' + r.RBUSA}/${r.DRCRK}/${m}`; plus(glt0, k, r['HSL' + m]); plus(glt0, k + '/doc.currency', r['TSL' + m]); total += r['HSL' + m]; }
    plus(glYear, y, total); plus(areaYear, `${y}/${r.RBUSA}`, total);
  }
  partly('LINES_VS_GLT0', gl, glt0, k => { const [b, y, , , , m] = k.split('/'); return old(b, y, m); });
  // Each month of the ledger balances, with or without line items. In the archived months this finds a wrong total.
  const month = new Map(); for (const [k, v] of glt0) { const [b, y, , , , m, c] = k.split('/'); if (!c) plus(month, `${b}/${y}/${m}`, v); } for (const [k, v] of month) if (Math.abs(v) > 0.05) add('LEDGER_BALANCE', k, 0, r2(v));
  for (const A of Object.values(acct)) {
    for (const r of q(`SELECT * FROM ${A.P.totals}`)) {
      const y = `${r.BUKRS}/${r.GJAHR}/${r[A.P.field]}`; let total = 0; plus(A.open, y, r.UMSAV); if (r.UMSAV) A.started.add(`${r.BUKRS}/${r.GJAHR}`);
      for (const m of MONTHS) { for (const s of 'SH') if (r[`UM${m}${s}`]) plus(A.totals, `${y}/${s}/${m}`, r[`UM${m}${s}`]); total += r[`UM${m}S`] - r[`UM${m}H`]; }
      plus(A.year, y, total);
    }
    for (const r of q(`SELECT * FROM ${A.P.special}`)) { const y = `${r.BUKRS}/${r.GJAHR}/${r[A.P.field]}/${r.SHBKZ}`; if (r.SOLLL) plus(A.specialTotals, y + '/S', r.SOLLL); if (r.HABNL) plus(A.specialTotals, y + '/H', r.HABNL); plus(A.specialOpen, y, r.SALDV); plus(A.specialYear, y, r.SOLLL - r.HABNL); }
    partly('LINES_VS_' + A.P.totals, A.lines, A.totals, k => { const [b, y, , , m] = k.split('/'); return old(b, y, m); }); partly('LINES_VS_' + A.P.special, A.special, A.specialTotals, k => { const [b, y] = k.split('/'); return old(b, y, '00'); });
  }

  // Opening balances against the closing balances of the year before.
  const carried = (check, openings, years, done, target) => {
    const all = [...years.keys()].map(k => { const [b, g, ...a] = k.split('/'); return [b, g, a.join('/')]; }), companies = new Set(all.map(k => k[0]));
    for (const c of companies) {
      const mine = all.filter(k => k[0] === c), ys = [...new Set(mine.map(k => k[1]))].sort();
      for (let y = +ys[0] + 1; y <= +ys.at(-1); y++) {
        const want = new Map(); for (const [b, g, a] of mine) if (+g === y - 1) plus(want, `${c}/${y}/${target(c, a)}`, (years.get(`${b}/${g}/${a}`) || 0) + (openings.get(`${b}/${g}/${a}`) || 0));
        if (!done.has(`${c}/${y}`)) { if ([...want.values()].some(v => !near(v, 0))) add(check, `${c}/${y}`, 'opening balances', 'none'); continue; }
        compare(check, want, new Map([...openings].filter(([k]) => k.startsWith(`${c}/${y}/`))));
      }
    }
  };
  const info = new Map(db.select('T001', {}).map(t => [t.BUKRS, { pl: pnl(db, t.KTOPL), re: retained(db, t.KTOPL) }]));
  carried('CARRYFORWARD_GL', open, glYear, started, (c, a) => info.get(c)?.pl.has(a) ? info.get(c).re : a);
  // The same for each business area. An account that is wrong as a whole was named already.
  if ([...areaYear.keys()].some(k => !k.endsWith('/'))) { const known = new Set(out.filter(x => x.check === 'CARRYFORWARD_GL').map(x => x.key)), n = out.length; carried('CARRYFORWARD_BUSINESS_AREA', areaOpen, areaYear, started, (c, k) => { const [a, area] = k.split('/'); return (info.get(c)?.pl.has(a) ? info.get(c).re : a) + '/' + area; }); for (const x of out.splice(n)) if (!known.has(x.key.split('/').slice(0, 3).join('/'))) out.push(x); }
  for (const A of Object.values(acct)) { const n = 'CARRYFORWARD_' + A.P.name.toUpperCase(), any = new Set([...A.started, ...started]); carried(n, A.open, A.year, any, (c, a) => a); carried(n + '_SPECIAL', A.specialOpen, A.specialYear, any, (c, a) => a); }

  // Index tables against the line items, both ways. Then ledger against sub-ledger.
  for (const [a, b, acct, koart] of [['BSIK', 'BSAK', 'LIFNR', `KOART='K'`], ['BSID', 'BSAD', 'KUNNR', `KOART='D'`], ['BSIS', 'BSAS', 'HKONT', `KOART NOT IN ('K','D') AND (XKRES<>'' OR XOPVW<>'')`]]) {
    for (const t of [a, b]) for (const r of q(`SELECT i.BUKRS,i.BELNR,i.GJAHR,i.BUZEI,i.${acct} a,i.SHKZG||i.DMBTR||'/'||i.WRBTR||' '||i.AUGBL||' '||i.ZUONR v, b.${acct} a2,b.SHKZG||b.DMBTR||'/'||b.WRBTR||' '||b.AUGBL||' '||b.ZUONR v2, b.BELNR found FROM ${t} i LEFT JOIN BSEG b ON ${DOC('b', 'i')} AND b.BUZEI=i.BUZEI
      WHERE ${acct === 'HKONT' ? `NOT (i.XARCH='X' AND b.BELNR IS NULL) AND ` : ''}(b.BELNR IS NULL OR b.${acct}<>i.${acct} OR b.SHKZG<>i.SHKZG OR b.DMBTR<>i.DMBTR OR b.WRBTR<>i.WRBTR OR b.AUGBL<>i.AUGBL OR b.AUGDT<>i.AUGDT OR b.ZUONR<>i.ZUONR OR (i.AUGBL='')<>${t === a ? 1 : 0})`)) add(`${t}_VS_LINES`, line(r), r.found ? `${r.a2} ${r.v2}` : 'none', `${r.a} ${r.v}`);
    for (const r of q(`SELECT BUKRS,BELNR,GJAHR,BUZEI FROM BSEG b WHERE ${koart} AND NOT EXISTS (SELECT 1 FROM BKPF x WHERE x.BSTAT='D' AND x.MANDT=b.MANDT AND x.BUKRS=b.BUKRS AND x.BELNR=b.BELNR AND x.GJAHR=b.GJAHR) EXCEPT SELECT BUKRS,BELNR,GJAHR,BUZEI FROM ${a} EXCEPT SELECT BUKRS,BELNR,GJAHR,BUZEI FROM ${b}`)) add(`LINES_NOT_IN_${a}_${b}`, line(r), 'index entry', 'none');
  }
  const sub = new Map(), ledger = new Map(); for (const r of q(`SELECT BUKRS||'/'||HKONT k, SUM(${SG}*DMBTR) v FROM (${Object.values(PARTNER).flatMap(P => [P.open, P.cleared]).map(t => `SELECT BUKRS,HKONT,SHKZG,DMBTR FROM ${t} WHERE BSTAT<>'S'`).join(' UNION ALL ')}) GROUP BY 1`)) sub.set(r.k, r.v);
  const recon = new Set(q(`SELECT BUKRS||'/'||SAKNR k FROM SKB1 WHERE MITKZ IN ('K','D')`).map(r => r.k)); for (const [k, v] of glYear) { const [c, , a] = k.split('/'); if (recon.has(`${c}/${a}`)) plus(ledger, `${c}/${a}`, v); }
  const begin = new Map(); for (const k of open.keys()) { const [c, y] = k.split('/'); if (!(begin.get(c) <= y)) begin.set(c, y); } for (const [k, v] of open) { const [c, y, a] = k.split('/'); if (begin.get(c) === y && recon.has(`${c}/${a}`)) plus(ledger, `${c}/${a}`, v); } // what was there before the first year
  compare('LEDGER_VS_SUBLEDGER', ledger, sub);

  // Clearing: each clearing document exists and its items cancel out.
  for (const r of q(`SELECT i.BUKRS,i.AUGBL BELNR,i.AUGGJ GJAHR, SUM(i.v) v, MAX(i.AUGDT) d, k.BELNR found FROM (SELECT MANDT,BUKRS,AUGBL,AUGGJ,AUGDT,${SG}*DMBTR v FROM BSAK WHERE BSTAT<>'S' UNION ALL SELECT MANDT,BUKRS,AUGBL,AUGGJ,AUGDT,${SG}*DMBTR FROM BSAD WHERE BSTAT<>'S' UNION ALL SELECT MANDT,BUKRS,AUGBL,AUGGJ,AUGDT,${SG}*DMBTR FROM BSAS) i LEFT JOIN BKPF k ON k.MANDT=i.MANDT AND k.BUKRS=i.BUKRS AND k.BELNR=i.AUGBL AND k.GJAHR=i.AUGGJ GROUP BY i.BUKRS,i.AUGBL,i.AUGGJ HAVING ABS(SUM(i.v))>0.005 OR k.BELNR IS NULL`)) if (r.found || !gone(r.BUKRS, r.d)) add(r.found ? 'CLEARING_BALANCE' : 'CLEARING_WITHOUT_DOCUMENT', doc(r), 0, r.found ? r2(r.v) : 'none');
  for (const r of q(`SELECT k.BUKRS,k.BELNR,k.GJAHR,k.STBLG,k.STJAH FROM BKPF k LEFT JOIN BKPF o ON o.MANDT=k.MANDT AND o.BUKRS=k.BUKRS AND o.BELNR=k.STBLG AND o.GJAHR=k.STJAH WHERE k.STBLG<>'' AND (o.BELNR IS NULL OR o.STBLG<>k.BELNR)`)) add('REVERSAL_LINK', doc(r), 'both documents point to each other', `${r.STBLG}/${r.STJAH}`);
  const tax = new Map(), taxLine = new Map(); for (const r of q(`SELECT BUKRS,BELNR,GJAHR,HKONT, SUM(${SG}*HWSTE) v FROM BSET GROUP BY 1,2,3,4`)) if (r.v) tax.set(`${doc(r)}/${r.HKONT}`, r.v);
  for (const r of q(`SELECT BUKRS,BELNR,GJAHR,HKONT, SUM(${SG}*DMBTR) v FROM BSEG b WHERE BUZID='T' AND ${real} GROUP BY 1,2,3,4`)) taxLine.set(`${doc(r)}/${r.HKONT}`, r.v); compare('TAX_LINES_VS_BSET', taxLine, tax);

  // Withholding tax rows against the WIT lines. Controlling (COEP) against the cost lines in finance, per source document, cost element and object (network activity, order, WBS element or cost centre).
  // The item of a co-product (OP) counts with its order, a line in finance names only the order.
  // Orders that are open keep their controlling lines when the finance documents are archived.
  const wit = new Map(), witLine = new Map(); for (const r of q(`SELECT BUKRS,BELNR,GJAHR,SUM(WT_QBSHH) v FROM WITH_ITEM GROUP BY 1,2,3`)) wit.set(doc(r), r.v);
  for (const r of q(`SELECT BUKRS,BELNR,GJAHR,SUM(${SG}*DMBTR) v FROM BSEG WHERE KTOSL='WIT' GROUP BY 1,2,3`)) witLine.set(doc(r), r.v); compare('WITHHOLDING_VS_LINES', witLine, wit);
  const cost = new Map(), co = new Map(); for (const r of q(`SELECT b.BUKRS||'/'||k.AWTYP||'/'||k.AWKEY||'/'||b.HKONT||'/'||CASE WHEN b.NPLNR<>'' THEN 'NV'||b.AUFPL||b.APLZL WHEN b.AUFNR<>'' THEN 'OR'||substr('000000000000'||b.AUFNR,-12) WHEN b.PROJK<>'00000000' THEN 'PR'||b.PROJK ELSE 'KS'||b.KOKRS||b.KOSTL END||'/'||b.GJAHR||'/0'||k.MONAT k, SUM(${sg('b')}*b.DMBTR) v FROM BSEG b JOIN BKPF k ON ${DOC('k', 'b')} WHERE k.BSTAT<>'D' AND (b.KOSTL<>'' OR b.AUFNR<>'' OR b.NPLNR<>'' OR b.PROJK<>'00000000') AND (b.KOKRS,b.HKONT) IN (SELECT KOKRS,KSTAR FROM CSKB) GROUP BY 1`)) cost.set(r.k, r.v);
  for (const r of q(`SELECT e.BUKRS||'/'||c.AWTYP||'/'||c.REFBN||c.AWORG||'/'||e.KSTAR||'/'||CASE WHEN e.OBJNR LIKE 'OP%' THEN 'OR'||substr(e.OBJNR,3,12) ELSE e.OBJNR END||'/'||e.GJAHR||'/'||e.PERIO k, SUM(e.WOGBTR) v, e.BUKRS b, c.AWTYP t, c.REFBN||c.AWORG w, MAX(c.BUDAT) d FROM COEP e LEFT JOIN COBK c ON c.MANDT=e.MANDT AND c.KOKRS=e.KOKRS AND c.BELNR=e.BELNR WHERE e.WRTTP='04' AND (e.VRGNG='COIN' OR e.VRGNG='KOAO' AND e.KSTAR='0000895000') GROUP BY 1`)) if (cost.has(r.k) || !gone(r.b, r.d) || q(`SELECT 1 FROM BKPF WHERE BUKRS='${r.b}' AND AWTYP='${r.t}' AND AWKEY='${r.w}' LIMIT 1`).length) co.set(r.k, r.v);
  compare('COST_LINES_VS_COEP', cost, co);

  // Logistics documents and their accounting documents.
  for (const r of q(`SELECT DISTINCT MBLNR,MJAHR,WERKS,(SELECT k.BUKRS FROM T001W w JOIN T001K k ON k.MANDT=w.MANDT AND k.BWKEY=w.BWKEY WHERE w.WERKS=z.WERKS) b,(SELECT BUDAT FROM MKPF h WHERE h.MBLNR=z.MBLNR AND h.MJAHR=z.MJAHR) d FROM (SELECT MBLNR,MJAHR,WERKS,SUM(${SG}*DMBTR) v FROM MSEG WHERE DMBTR<>0 AND SOBKZ<>'K' GROUP BY 1,2,3) z WHERE ABS(v)>0.005 AND MBLNR||MJAHR NOT IN (SELECT AWKEY FROM BKPF WHERE AWTYP='MKPF')`)) if (!gone(r.b, r.d)) add('MATERIAL_DOC_WITHOUT_ACCOUNTING', `${r.MBLNR}/${r.MJAHR}`, 'accounting document', 'none');
  for (const r of q(`SELECT BELNR,GJAHR FROM RBKP WHERE RBSTAT IN ('','5') AND RMWWR<>0 AND BELNR||GJAHR NOT IN (SELECT AWKEY FROM BKPF WHERE AWTYP='RMRP')`)) add('INVOICE_WITHOUT_ACCOUNTING', `${r.BELNR}/${r.GJAHR}`, 'accounting document', 'none');
  for (const [awtyp, t, nr, year] of [['MKPF', 'MKPF', 'MBLNR', 'MJAHR'], ['RMRP', 'RBKP', 'BELNR', 'GJAHR']]) for (const r of q(`SELECT k.BUKRS,k.BELNR,k.GJAHR,k.AWKEY,k.BUDAT d FROM BKPF k LEFT JOIN ${t} o ON o.MANDT=k.MANDT AND o.${nr}=substr(k.AWKEY,1,10) AND o.${year}=substr(k.AWKEY,11,4) WHERE k.AWTYP='${awtyp}' AND o.${nr} IS NULL`)) if (!gone(r.BUKRS, r.d)) add('ORIGIN_MISSING', doc(r), `${t} ${r.AWKEY}`, 'none');
  for (const r of q(`SELECT BUKRS,BELNR,GJAHR,AWKEY FROM BKPF WHERE AWTYP='BKPF' AND AWKEY<>BELNR||BUKRS||GJAHR`)) add('ORIGIN_MISSING', doc(r), `${r.BELNR}${r.BUKRS}${r.GJAHR}`, r.AWKEY);
  for (const [vgabe, t, nr, year] of [["'1'", 'MKPF', 'MBLNR', 'MJAHR'], ["'2','3'", 'RBKP', 'BELNR', 'GJAHR']]) for (const r of q(`SELECT DISTINCT h.EBELN,h.EBELP,h.BELNR,h.GJAHR FROM EKBE h LEFT JOIN ${t} o ON o.MANDT=h.MANDT AND o.${nr}=h.BELNR AND o.${year}=h.GJAHR WHERE h.VGABE IN (${vgabe}) AND o.${nr} IS NULL`)) add('PO_HISTORY_WITHOUT_DOCUMENT', `${r.EBELN}/${r.EBELP}`, `${t} ${r.BELNR}/${r.GJAHR}`, 'none');
  for (const r of q(`SELECT b.BUKRS,b.BELNR,b.GJAHR,b.BUZEI,b.EBELN,b.EBELP FROM BSEG b LEFT JOIN EKPO p ON p.MANDT=b.MANDT AND p.EBELN=b.EBELN AND p.EBELP=b.EBELP WHERE b.EBELN<>'' AND p.EBELN IS NULL`)) add('LINE_WITHOUT_PO_ITEM', line(r), `EKPO ${r.EBELN}/${r.EBELP}`, 'none');
  for (const r of q(`SELECT u.LAUFD,u.LAUFI,u.VBLNR,u.ZBUKR BUKRS FROM REGUH u LEFT JOIN BKPF k ON k.MANDT=u.MANDT AND k.BUKRS=u.ZBUKR AND k.BELNR=u.VBLNR AND k.BUDAT=u.ZALDT WHERE u.VBLNR<>'' AND u.XVORL='' AND k.BELNR IS NULL`)) add('PAYMENT_WITHOUT_DOCUMENT', `${r.LAUFD}/${r.LAUFI}/${r.VBLNR}`, 'payment document', 'none');

  // Stock and GR/IR accounts against logistics.
  for (const r of stockValue(db)) if (r.diff) add('STOCK_VS_LEDGER', `${r.bukrs}/${r.hkont}`, r.mbew, r.gl);
  for (const t of db.select('T001', {})) for (const r of grirList(db, { bukrs: t.BUKRS })) if (r.diff) add('GRIR_VS_PO_HISTORY', `${r.ebeln}/${r.ebelp}`, r.history, r.account);
  return out;
}
