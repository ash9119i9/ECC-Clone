// The new general ledger of the companies that have it (c.ledger = 'new'): settings, profit centres and segments, what was taken over from the classic ledger, and the work each month and year.
import { addDays, fiscal, pad, r2, sum } from '../../core/util.js';
import { ACC } from '../../setup/company.js';
import { MONTHS, PARTNER } from '../../modules/fi-post.js';
import { addTotals, carryForward, clearingAccount, ledgers, partsOf, plan, postLedger, relink, segmentOf, view, central } from '../../modules/fi-ledger.js';
import { acc, glAccount, lines, put, range, t030 } from '../kit.js';
import { A, DE, KOKRS_DE } from './setup.js';

const E = { SPRAS: 'E' }, WHO = 'BATCHUSER', VT = ['VT', ...MONTHS];
export const G = { zero: acc(194900), cofi: acc(499900), wip: acc(793000), rightOfUse: acc(24500), rightDepreciation: acc(24510), leaseDebt: acc(165500), leaseCost: acc(211900), leaseInterest: acc(240200), taxAsset: acc(24600), taxDepreciation: acc(211950) };
// profit centre|controlling area|company|segment|manager|text
const CENTRES = c => lines(`PC1000|1000|1000|CENTRAL|Finance director|Central functions
PC1100|1000|1000|PRODUCT|Plant head|${c.product[0].toUpperCase() + c.product.slice(1)}s, factory
PC1200|1000|1000|SERVICE|Head of service|Spares and service
PC1999|1000|1000|CENTRAL|Controlling|Dummy profit centre
PC2000|1000|2000|PRODUCT|Export manager|Exports
PC3000|3000|3000|CENTRAL|Managing director|Germany, administration
PC3100|3000|3000|SERVICE|Workshop manager|Germany, workshop
PC3200|3000|3000|SERVICE|Service manager|Germany, field service`);
const SEGMENTS = c => [['PRODUCT', `${c.product[0].toUpperCase() + c.product.slice(1)}s`], ['SERVICE', 'Spares and service'], ['CENTRAL', 'Central functions']];
// Item categories and business transactions of document splitting are delivered by SAP.
export const CATEGORIES = lines(`01000|Balance sheet account
01001|Zero balance posting (free balancing units)
01100|Company code clearing
01300|Cash discount clearing
02000|Customer
02100|Customer: special G/L transaction
03000|Vendor
03100|Vendor: special G/L transaction
04000|Cash account
05100|Taxes on sales/purchases
05200|Withholding tax
06000|Material
07000|Fixed assets
20000|Expense
30000|Revenue
40100|Cash discount (expense/revenue/loss)
40200|Exchange rate difference`);
const ACCOUNTS = lines(`1000|32999|07000
70000|112999|01000
113000|113999|04000
140000|141999|02000
154000|154999|05100
155000|159999|01000
160000|161999|03000
165000|170999|01000
171000|171999|02000
175000|175009|05200
175010|175999|05100
176000|193999|01000
194000|194899|01100
194900|194900|01001
194901|199999|01000
200000|229999|20000
230000|230999|40200
231000|275999|20000
276000|276999|40100
277000|299999|20000
300000|399999|06000
400000|699999|20000
790000|793999|06000
800000|889999|30000
890000|899999|20000
900000|900999|01000`);
const TYPES = { AA: '0100', AF: '0100', CF: '0100', AB: '1010', DR: '0200', DG: '0200', DA: '1010', DZ: '1000', KR: '0300', KG: '0300', KN: '0300', KA: '1010', KZ: '1000', KP: '1010', ZP: '1000', ZV: '1000', RE: '0300', RN: '0300', RV: '0200', WE: '0600', WL: '0600', WA: '0600', WI: '0600', WN: '0600', SA: '0100', SB: '0100', PR: '0100', PY: '0100', UE: '0100', AN: '0300', ZA: '1000' };
const GAP = 'DG'; // Credit memos to customers were forgotten when the document types were classified. They run as unspecified posting, which has no splitting rule.

export function customizing(sys, c, day) {
  const { db } = sys; if (c.ledger !== 'new') return; const ins = (t, ...rows) => put(sys, t, ...rows), since = c.ledgerSince, r = sys.rng.fork('finance/ledger'), started = since > '20150101', by = 'BATCHUSER'; db.beforeLedger = true; // the documents from before the two years are taken over at the end, see takeOver
  const gl = (nr, text, x = {}) => glAccount(sys, { saknr: nr, text, by, on: since < '20230101' ? '20140402' : addDays(since, -40), ...x });
  gl(G.zero, 'Clearing between profit centres', { type: 'B', auto: true });
  gl(G.rightOfUse, 'Right-of-use assets, closing ledger', { type: 'B' }); gl(G.rightDepreciation, 'Depreciation of right-of-use assets', { type: 'B' }); gl(G.leaseDebt, 'Lease liability, closing ledger', { type: 'B' }); gl(G.leaseCost, 'Depreciation right-of-use, closing ledger'); gl(G.leaseInterest, 'Interest on leases, closing ledger');
  if (!started) { gl(G.taxAsset, 'Tax value of assets, difference', { type: 'B' }); gl(G.taxDepreciation, 'Tax depreciation, difference'); }

  if (c.cofi) { gl(G.cofi, 'Reconciliation of controlling', { auto: true }); t030(sys, 'CO1', { bwmod: '', s: G.cofi }); ins('T003', { BLART: 'CF', NUMKR: '53', STBLA: 'CF', KOARS: 'S', XKOAS: 'X' }); ins('T003T', { ...E, BLART: 'CF', LTEXT: 'CO-FI integration' }); }

  // Segments, profit centres and the dummy profit centre
  for (const [s, text] of SEGMENTS(c)) { ins('FAGL_SEGM', { SEGMENT: s }); ins('FAGL_SEGMT', { LANGU: 'E', SEGMENT: s, NAME: text }); }
  for (const [p, kokrs, bukrs, seg, who, text] of CENTRES(c)) {
    const de = kokrs === KOKRS_DE, row = { VERAK: who.slice(0, 20), SEGMENT: seg, BUKRS: '' }; if (db.count('CEPC', { PRCTR: p, KOKRS: kokrs })) { db.update('CEPC', { PRCTR: p, KOKRS: kokrs }, row); db.update('CEPCT', { PRCTR: p, KOKRS: kokrs }, { KTEXT: text.slice(0, 20).trim(), LTEXT: text, MCTXT: text.toUpperCase().slice(0, 20).trim() }); continue; }
    ins('CEPC', { PRCTR: p, DATBI: '99991231', KOKRS: kokrs, DATAB: de ? '20240101' : '20140401', ERSDA: de ? day : started ? addDays(since, -90) : '20140321', USNAM: by, WAERS: de ? 'EUR' : 'INR', KHINR: de ? 'DEPCSTD' : 'PCSTD', LAND1: de ? 'DE' : 'IN', SPRAS: de ? 'D' : 'E', ...row }); ins('CEPCT', { ...E, PRCTR: p, DATBI: '99991231', KOKRS: kokrs, KTEXT: text.slice(0, 20).trim(), LTEXT: text, MCTXT: text.toUpperCase().slice(0, 20).trim() });
  }
  db.update('TKA01', { KOKRS: '1000' }, { DPRCT: 'PC1999' });
  // Default profit centres of accounts: service revenue in Germany (OKB9), work in process (3KEH)
  ins('TKA3A', { BUKRS: DE, KSTAR: A.serviceRevenue, KOKRS: KOKRS_DE, PRCTR: 'PC3200' }); ins('T8A30', { KOKRS: '1000', KONTO_VON: G.wip, KONTO_BIS: G.wip, KTOPL: 'RPCA', PRCTR: 'PC1100' });

  // Ledgers. 0L leads. L1 is for the closing of the group: April to March and leases by Ind AS 116. L2 keeps tax values of the export company.
  const list = [['0L', 'Leading ledger', ['1000', '2000', DE]], ['L1', 'Group closing, Ind AS', [DE]], ...(started ? [] : [['L2', 'Income tax values', ['2000']]])];
  for (const [l, text, cos] of list) {
    ins('T881', { RLDNR: l, CLASS: 'A', TYP: '0', TRCUR: 'X', LCCUR: 'X', TAB: 'FAGLFLEXT', SHKZ: 'X', GLSIP: 'X', VORTRAG: 'X', CURT1: '10', FIX: '', POST: 'X', APPL: 'FI', SUBAPPL: 'GLF', GLFLEX: '1', XLEADING: l === '0L' ? 'X' : '', SPLITMETHD: '0000000012' }); ins('T881T', { LANGU: 'E', RLDNR: l, NAME: text });
    for (const b of cos) { const t = db.one('T001', { BUKRS: b }); ins('T882G', { RBUKRS: b, RLDNR: l, CURT1: '10', CURR1: t.WAERS, PERIV: l === 'L1' ? 'V3' : t.PERIV, KTOPL: t.KTOPL, OPVAR: t.OPVAR }); }
    for (const s of ['FIN_PCA', 'FIN_SEGM', 'FIN_CONS']) ins('FAGL_LEDGER_SCEN', { RLDNR: l, SCENARIO: s, USNAM: by, UDAT: since < '20230101' ? '20140402' : addDays(since, -75), UTIME: '101500' });
    ins('FAGL_TLDGRP', { LDGRP: l, APPL: 'FI', SUBAPPL: 'GLF' }); ins('FAGL_TLDGRP_MAP', { LDGRP: l, RLDNR: l, REPRESENT: 'X' });
    for (const [f, p] of [['PRCTR', 'PPRCTR'], ['SEGMENT', 'PSEGMENT']]) ins('T8G40', { RLDNR: l, FIELD: f, BALANCE: 'X', OIM_BALANCE: '', PRTFIELD: p });
  }
  ins('FAGL_ACTIVEC', { ACTIVE: 'X', WRITE_GLT0: 'X', READ_GLT0: '', SPLITMETHD: '0000000012', SPLITDATE_CHECK: started ? addDays(since, -60) : since, SPLITDATE_ACTIVE: since, SPLIT_INHERIDITY: 'X', SPLIT_DEFAULT: 'X', SPLIT_DEF_CONST: 'CENTR', SEGMENT_PRCTR_MD: 'X' });
  for (const [f, p] of [['PRCTR', 'PPRCTR'], ['SEGMENT', 'PSEGMENT']]) ins('FAGL_SPLIT_FIELD', { FIELD: f, FTYPE_SPLIT: 'X', PRTFIELD: p, B_BALANCE: 'X', OIM_BALANCE: '', B_MANDATORY: 'X', B_DISCOUNT: 'X', B_FOREX_R: 'X', B_FOREX_V: 'X', B_TAX: 'X' });
  for (const [k, text] of CATEGORIES) { ins('T8G02', { LINETYPE: k }); ins('T8G02T', { LANGU: 'E', LINETYPE: k, TEXT: text }); }
  for (const p of ['0000', '0100', '0200', '0300', '0400', '0500', '0600', '1000', '1010', '1020']) ins('T8G03', { PROCESS: p });
  for (const t of db.select('T003', {}, { order: 'BLART' })) ins('T8G12', { BLART: t.BLART, PROCESS: t.BLART === GAP ? '0000' : TYPES[t.BLART] || '0000', VARIANT: '0001' });
  for (const [a, b, k] of ACCOUNTS) ins('T8G17', { CHARTOFACC: 'RPCA', ACCOUNTFRO: acc(a), ACCOUNTTO: acc(b), LINETYPE: k });
  ins('T8G30A', { LINETYPE: '01001', ACCDETKEY: '000', X_WITH_ACC: 'X', POKEY_D: '40', POKEY_C: '50' }); ins('T8G30B', { CHARTOFACC: 'RPCA', LINETYPE: '01001', ACCDETKEY: '000', ACCOUNT: G.zero });
  // Entries for one ledger have their own document type and number range. L1 has another fiscal year than company 3000, so its general ledger view needs numbers of its own.
  ins('T003', { BLART: 'SL', NUMKR: '52', STBLA: 'SL', KOARS: 'S', XKOAS: 'X' }); ins('T003T', { ...E, BLART: 'SL', LTEXT: 'One ledger posting' }); ins('T8G12', { BLART: 'SL', PROCESS: '0000', VARIANT: '0001' });
  const years = ['2022', '2023', '2024', '2025', '2026', '2027']; for (const b of ['1000', '2000', DE]) { range(sys, 'RF_BELEG', '52', '5200000000', '5299999999', { sub: b, years }); if (c.cofi) range(sys, 'RF_BELEG', '53', '5300000000', '5399999999', { sub: b, years }); } range(sys, 'FAGL_DOCNR', '01', '0100000000', '0199999999', { sub: DE + 'L1', years }); range(sys, 'FAGL_PL', '01', '0000000001', '0099999999', {});
}

// Which profit centre a material belongs to: trading goods and services, and what lies in the spares depot, are service business.
const ofMaterial = (werks, mtart) => werks === '2010' ? 'PC2000' : ['HAWA', 'DIEN'].includes(mtart) || werks === '1020' && mtart !== 'FERT' ? 'PC1200' : 'PC1100';
const ofCostCentre = k => k.KOKRS === KOKRS_DE ? { '0000301100': 'PC3100', '0000301200': 'PC3200' }[k.KOSTL] || 'PC3000' : k.BUKRS === '2000' ? 'PC2000' : k.WERKS === '1020' ? 'PC1200' : k.WERKS === '1010' && 'FH'.includes(k.KOSAR) ? 'PC1100' : 'PC1000';
// Profit centres that belong to other companies, or that somebody made for one unit: their cost centres keep them.
const OWN = /^PC(?!(1000|1100|1200|1999|2000|3000|3100|3200)$)/;
// Runs twice: once the first materials are there, and again before the first posting, when every area has added its own.
export function assignCentres(sys, c, last) {
  const { db } = sys; if (c.ledger !== 'new') return; for (const k of db.select('CSKS', {}, { fields: ['KOKRS', 'KOSTL', 'DATBI', 'BUKRS', 'WERKS', 'KOSAR', 'PRCTR'] })) if (!OWN.test(k.PRCTR)) db.update('CSKS', { KOKRS: k.KOKRS, KOSTL: k.KOSTL, DATBI: k.DATBI }, { PRCTR: ofCostCentre(k) });
  for (const m of db.query(`SELECT c."MATNR" m,c."WERKS" w,a."MTART" t FROM "MARC" c JOIN "MARA" a ON a."MANDT"=c."MANDT" AND a."MATNR"=c."MATNR" ORDER BY 1,2`)) if (!sys.group?.plants?.some(p => p.werks === m.w)) /* the plants of the large company are profit centres of their own */ db.update('MARC', { MATNR: m.m, WERKS: m.w }, { PRCTR: ofMaterial(m.w, m.t) });
  if (last) hidden(sys, c);
}
// A few materials and one cost centre group were created without a profit centre. Their postings end on the dummy profit centre PC1999.
function hidden(sys, c) {
  const { db } = sys, r = sys.rng.fork('finance/ledger hidden'), used = db.query(`SELECT c."MATNR" m,c."WERKS" w FROM "MARC" c JOIN "MARA" a ON a."MANDT"=c."MANDT" AND a."MATNR"=c."MATNR" WHERE c."WERKS" IN ('1010','1020') AND a."MTART" IN ('ERSA','HAWA','VERP') AND c."LVORM"='' ORDER BY 1,2`);
  for (const m of r.shuffle(used).slice(0, r.int(9, 14))) db.update('MARC', { MATNR: m.m, WERKS: m.w }, { PRCTR: '' });
}

// ---------- Taking over what is in the classic ledger ----------
// Runs once, when all history before the two years is in place. Documents that are still in the system get their general ledger view, open items their split information. Balances and months without line items come from GLT0:
// costs by the cost centres in COSP, other accounts by a fixed share, and the clearing account makes every profit centre balance, as the switch-over program does it.
export function takeOver(sys, c) {
  const { db } = sys; if (c.ledger !== 'new') return; const eve = addDays(c.start, -1), error = (a, b, t) => { throw new Error(`Taking over the ledger: ${a}${b} ${t}`); }, own = [];
  const number = (OBJECT, NRRANGENR, { sub = '', year = '0000' } = {}) => { const k = { OBJECT, SUBOBJECT: sub, NRRANGENR, TOYEAR: year }, n = db.one('NRIV', k), v = Math.max(+n.NRLEVEL, +n.FROMNUMBER - 1) + 1; db.update('NRIV', k, { NRLEVEL: pad(v, 20) }); return pad(v, 10); }, ctx = { db, date: eve, time: '213000', user: sys.users.batch, tcode: 'FAGL_MIG_FICHAN', error, number };
  db.buffer.delete('FAGL'); db.beforeLedger = false;
  const gl = (b, a) => db.one('SKB1', { BUKRS: b, SAKNR: a }), kind = (b, a) => db.one('SKA1', { KTOPL: db.one('T001', { BUKRS: b }).KTOPL, SAKNR: a });
  // Documents, in the order of their dates, so that a payment finds the invoice it pays
  const clears = new Map(); for (const { open, cleared } of [...Object.values(PARTNER), { cleared: 'BSAS' }]) for (const x of db.query(`SELECT "BUKRS" b,"AUGBL" n,"AUGGJ" y,"BELNR","GJAHR","BUZEI","HKONT","SHKZG","DMBTR","WRBTR","AUGDT"${cleared === 'BSAK' ? ',"LIFNR"' : cleared === 'BSAD' ? ',"KUNNR"' : ''} FROM "${cleared}" WHERE "XARCH"=''`)) { const k = x.b + x.n + x.y; clears.has(k) ? clears.get(k).push(x) : clears.set(k, [x]); }
  for (const k of db.select('BKPF', { BSTAT: ['', 'A', 'B'] }, { order: 'BUDAT, BUKRS, CPUTM, BELNR' })) {
    const id = { BUKRS: k.BUKRS, BELNR: k.BELNR, GJAHR: k.GJAHR }, kokrs = db.one('TKA02', { BUKRS: k.BUKRS }).KOKRS, usual = central(db, k.BUKRS), rows = db.select('BSEG', id, { order: 'BUZEI' });
    for (const b of rows) if (!PARTNER[b.KOART]) {
      const p = b.PRCTR || (b.KOSTL && db.select('CSKS', { KOKRS: kokrs, KOSTL: b.KOSTL }, { limit: 1 })[0]?.PRCTR) || (b.MATNR && b.WERKS && db.select('MARC', { MATNR: b.MATNR, WERKS: b.WERKS }, { fields: ['PRCTR'] })[0]?.PRCTR) || (b.GVTYP && usual) || '';
      if (p && (p !== b.PRCTR || !b.SEGMENT)) { b.PRCTR = p; db.update('BSEG', { ...id, BUZEI: b.BUZEI }, { PRCTR: p, SEGMENT: segmentOf(db, k.BUKRS, p) }); }
    }
    const tax = new Set(rows.filter(b => b.BUZID === 'T').map(b => b.BUZEI)), s = b => b.SHKZG === 'S' ? 1 : -1, before = k.BUDAT < c.ledgerSince;
    if (rows.length) view(ctx, { bukrs: k.BUKRS, belnr: k.BELNR, gjahr: k.GJAHR, monat: k.MONAT, budat: k.BUDAT, blart: k.BLART, waers: k.WAERS, activ: k.GLVOR, awtyp: k.AWTYP, awref: k.AWKEY.slice(0, 10), aworg: k.AWKEY.slice(10), kokrs, infoOnly: before },
      rows.map(b => { const g = gl(k.BUKRS, b.HKONT); return { buzei: b.BUZEI, koart: b.KOART, shkzg: b.SHKZG, h: s(b) * b.DMBTR, t: s(b) * b.WRBTR, hkont: b.HKONT, prctr: b.PRCTR, umskz: b.UMSKZ, mwskz: b.MWSKZ, ktosl: b.KTOSL, bschl: b.BSCHL, vbund: b.VBUND, rebzg: b.REBZG, rebzj: b.REBZJ, rebzz: +b.REBZZ, gvtyp: b.GVTYP, gsber: b.GSBER, fkber: b.FKBER_LONG, negative: b.XNEGP, localOnly: !!g.XSALH, open: b.XOPVW === 'X', tax: tax.has(b.BUZEI) }; }));
    const list = clears.get(k.BUKRS + k.BELNR + k.GJAHR); if (list && !before && list.every(x => x.AUGDT === k.BUDAT)) for (const g of Map.groupBy(list, x => x.LIFNR || x.KUNNR || x.HKONT).values()) if (!r2(sum(g, x => x.SHKZG === 'S' ? x.DMBTR : -x.DMBTR))) relink(ctx, g, { bukrs: k.BUKRS, augbl: k.BELNR, auggj: k.GJAHR, augdt: k.BUDAT });
  }
  // Totals. diff = classic ledger less what the documents gave
  const share = shares(db), zero = clearingAccount(db, 'RPCA');
  for (const { BUKRS: bukrs, PERIV, WAERS } of db.select('T001', {}, { order: 'BUKRS' })) for (const l of ledgers(db, bukrs)) {
    const kokrs = db.one('TKA02', { BUKRS: bukrs }).KOKRS, first = Math.max(+fiscal(c.ledgerSince, PERIV).gjahr, +db.query(`SELECT MIN("RYEAR") y FROM "GLT0" WHERE "BUKRS"=?`, bukrs)[0].y), same = l.periv === PERIV;
    // The period of the classic ledger in the fiscal year of this ledger. December 2024 in the calendar year is period 9 of 2024 from April to March.
    const at = (y, m) => { if (same || m === 'VT') return [y, m]; const f = fiscal(`${y}${m}15`, l.periv); return [f.gjahr, f.monat]; };
    const base = (y, m) => new Map(db.query(`SELECT "RACCT"||'|'||"RTCUR"||'|'||"DRCRK" k,SUM("TSL${m}") t,SUM("HSL${m}") h FROM "FAGLFLEXT" WHERE "RYEAR"=? AND "RLDNR"=? AND "RBUKRS"=? AND "RACCT"<>? AND "RRCTY"='0' GROUP BY 1`, y, l.rldnr, bukrs, zero).map(x => [x.k, x]));
    const years = db.query(`SELECT DISTINCT "RYEAR" y FROM "GLT0" WHERE "BUKRS"=? AND "RYEAR">=? ORDER BY 1`, bukrs, String(first)).map(x => x.y), filled = new Set(), carry = y => { if (!filled.has(y) && filled.size) carryForward(ctx, { bukrs, gjahr: y, rldnr: l.rldnr }); filled.add(y); };
    for (const y of years) for (const m of VT) {
      if (m === 'VT' && +y > first) { if (same) carryForward(ctx, { bukrs, gjahr: y, rldnr: l.rldnr }); continue; } const [gjahr, monat] = at(y, +m > 12 && !same ? '12' : m), had = base(gjahr, monat), all = db.query(`SELECT "RACCT" a,"RTCUR" w,"DRCRK" d,ROUND(SUM("TSL${m}"),2) t,ROUND(SUM("HSL${m}"),2) h FROM "GLT0" WHERE "RLDNR"='00' AND "BUKRS"=? AND "RYEAR"=? GROUP BY 1,2,3 ORDER BY 1,2,3`, bukrs, y); if (!same && +m > 12) continue; if (!same) carry(gjahr);
      const left = new Map(), put = (a, w, d, p, t, h, rassc = '') => { if (r2(t) || r2(h)) addTotals(db, { RYEAR: gjahr, RTCUR: w, ACTIV: m === 'VT' ? '' : 'RFBU', AWTYP: m === 'VT' ? '' : 'BKPF', RLDNR: l.rldnr, RRCTY: '0', RVERS: '001', RACCT: a, RBUKRS: bukrs, PRCTR: p, SEGMENT: segmentOf(db, bukrs, p), KOKRS: kokrs, RASSC: rassc, DRCRK: d }, monat, r2(t), r2(h)); };
      for (const g of all) { const o = had.get(`${g.a}|${g.w}|${g.d}`), t = r2(g.t - (o?.t || 0)), h = r2(g.h - (o?.h || 0)); if (!t && !h) continue; const w = share(bukrs, y, m, g.a), tot = sum(w, x => x[1]); let ts = 0, hs = 0; w.forEach(([p, v], i) => { const end = i === w.length - 1, a = end ? r2(t - ts) : r2(t * v / tot), b = end ? r2(h - hs) : r2(h * v / tot); ts = r2(ts + a); hs = r2(hs + b); put(g.a, g.w, g.d, p, a, b); left.set(p, r2((left.get(p) || 0) + b)); }); }
      for (const [p, h] of left) if (h) put(zero, WAERS, h > 0 ? 'H' : 'S', p, -h, -h);
    }
    if (!same) { const now = fiscal(eve, l.periv).gjahr; if (!filled.has(now)) carry(now); }
  }
  db.buffer.delete('FAGL');
}
// How the past of an account is spread over the profit centres: [[profit centre, weight], ...]
function shares(db) {
  const cost = new Map(), pc = new Map(), centre = objnr => { if (!pc.has(objnr)) { const k = objnr.startsWith('KS') ? db.select('CSKS', { KOKRS: objnr.slice(2, 6), KOSTL: objnr.slice(6, 16) }, { limit: 1 })[0] : objnr.startsWith('OR') ? db.select('AUFK', { AUFNR: objnr.slice(2) }, { fields: ['PRCTR'] })[0] : null; pc.set(objnr, k?.PRCTR || ''); } return pc.get(objnr); };
  for (const x of db.query(`SELECT "OBJNR" o,"GJAHR" y,"KSTAR" k,${MONTHS.map(m => `SUM("WKG0${m}") m${m}`).join(',')} FROM "COSP" WHERE "WRTTP"='04' AND "VRGNG"='COIN' GROUP BY 1,2,3 ORDER BY 1,2,3`)) { const p = centre(x.o); if (p && !OWN.test(p)) for (const m of MONTHS) if (x['m' + m] > 0) { const k = [x.o.startsWith('KS3') ? DE : p === 'PC2000' ? '2000' : '1000', x.y, m, x.k].join('|'), w = cost.get(k) || cost.set(k, new Map()).get(k); w.set(p, (w.get(p) || 0) + x['m' + m]); } }
  const mix = { 1000: [['PC1000', 6], ['PC1100', 78], ['PC1200', 16]], [DE]: [['PC3000', 12], ['PC3100', 30], ['PC3200', 58]] }, one = p => [[p, 1]];
  return (bukrs, y, m, a) => {
    if (bukrs === '2000' || !mix[bukrs]) return one('PC' + bukrs); const w = cost.get([bukrs, y, m, a].join('|')); if (w) return [...w]; const n = +a;
    if (bukrs === DE) return n === +A.serviceRevenue ? one('PC3200') : n >= 400000 && n < 480000 ? one('PC3000') : [ACC.bank, ACC.equity, ACC.retained].includes(a) ? one('PC3000') : mix[DE];
    if (a === ACC.spareStock) return [['PC1100', 35], ['PC1200', 65]]; if (n >= 300000 && n < 320000 || n >= 790000 && n < 794000 || n >= 893000 && n < 896000) return one('PC1100'); if (n === 800100 || n === 800300) return one('PC1200'); if (n >= 800000 && n < 890000) return [['PC1100', 88], ['PC1200', 12]];
    if (n < 113000 || n >= 113000 && n < 114000 || n >= 165000 && n < 171000 || n >= 176000 && n < 179000 || n === 900000) return one('PC1000'); return mix[1000];
  };
}

// ---------- During the two years ----------
export function history(h) {
  const { sys, c, q, run, U, last } = h, { db } = sys; if (c.ledger !== 'new') return; const r = sys.rng.fork('finance/ledger history'), at = (d, t, fn) => { if (d >= c.start && d <= last) q.push(d, t, fn); }, HEAD = U.by.de_head[0], months = []; for (let d = c.start; d <= last; d = addDays(d.slice(0, 6) + '28', 5).slice(0, 6) + '01') months.push(d);
  const lease = { value: r.int(16, 30) * 12000, rate: 0.045 }, monthly = r2(lease.value / 48); let debt = lease.value;
  for (const [i, d] of months.entries()) {
    const m = d.slice(4, 6), end = addDays(addDays(d.slice(0, 6) + '28', 5).slice(0, 6) + '01', -1);
    // Balances into the new year: 0L in the year of the company code, L1 in April
    if (m === '04') at(d, '001800', e => { for (const b of ['1000', '2000']) run(e, 'FAGLGVTR', U.controller, { bukrs: b, gjahr: d.slice(0, 4) }); run(e, 'FAGLGVTR', HEAD, { bukrs: DE, gjahr: d.slice(0, 4), rldnr: 'L1' }); });
    if (m === '01') at(d, '001900', e => run(e, 'FAGLGVTR', HEAD, { bukrs: DE, gjahr: d.slice(0, 4), rldnr: '0L' }));
    // Leases count as assets only in the closing ledger L1: a right of use and a debt, instead of the monthly rent
    if (!i) at(d.slice(0, 6) + '03', '110500', e => run(e, 'FB50L', HEAD, { bukrs: DE, ldgrp: 'L1', budat: e.date, text: 'Leased vans, first entry', items: [{ hkont: G.rightOfUse, shkzg: 'S', wrbtr: lease.value }, { hkont: G.leaseDebt, shkzg: 'H', wrbtr: lease.value }] }));
    at(end, '204000', e => { const interest = r2(debt * lease.rate / 12), pay = r2(monthly * 1.09); debt = r2(debt - pay + interest); const k = '0000301200';
      run(e, 'FB50L', HEAD, { bukrs: DE, ldgrp: 'L1', budat: end, text: `Leases ${m}/${d.slice(0, 4)}`, items: [{ hkont: G.leaseCost, shkzg: 'S', wrbtr: monthly, kostl: k }, { hkont: G.rightDepreciation, shkzg: 'H', wrbtr: monthly, kostl: k }, { hkont: G.leaseInterest, shkzg: 'S', wrbtr: interest, kostl: k }, { hkont: G.leaseDebt, shkzg: 'S', wrbtr: r2(pay - interest) }, { hkont: A.leasing, shkzg: 'H', wrbtr: pay, kostl: k }] }); });
    if (db.count('T882G', { RLDNR: 'L2' }) && ['03', '06', '09', '12'].includes(m)) at(end, '204500', e => { const w = r.int(40, 160) * 1000; run(e, 'FB50L', U.controller, { bukrs: '2000', ldgrp: 'L2', budat: end, text: 'Tax depreciation, difference', items: [{ hkont: G.taxDepreciation, shkzg: 'S', wrbtr: w }, { hkont: G.taxAsset, shkzg: 'H', wrbtr: w }] }); });
    // The plan of the new year: last year's revenue and costs per profit centre with a rate on top
    if (m === '04' || !i) at(h.workday(addDays(d, 9)), '153000', e => { const y = e.date.slice(4, 6) < '04' ? String(e.date.slice(0, 4) - 1) : e.date.slice(0, 4); for (const b of ['1000', '2000']) run(e, 'GP12N', U.controller, { bukrs: b, gjahr: y, items: planned(db, b, String(y - 1), 1.05 + r.next() * 0.06) }); });
  }
}
const planned = (db, bukrs, year, rate) => db.query(`SELECT t."RACCT" a,t."PRCTR" p,${MONTHS.slice(0, 12).map(m => `SUM(t."HSL${m}") m${m}`).join(',')} FROM "FAGLFLEXT" t JOIN "SKA1" s ON s."MANDT"=t."RCLNT" AND s."KTOPL"='RPCA' AND s."SAKNR"=t."RACCT" WHERE t."RYEAR"=? AND t."RLDNR"='0L' AND t."RRCTY"='0' AND t."RBUKRS"=? AND s."GVTYP"<>'' GROUP BY 1,2 ORDER BY 1,2`, year, bukrs)
  .map(x => { const v = MONTHS.slice(0, 12).map(m => x['m' + m]), all = sum(v, n => n); return { racct: x.a, prctr: x.p, all, months: v.map(() => Math.round(all * rate / 12 / 100) * 100) }; }).filter(x => Math.abs(x.all) > 50000 && x.prctr !== 'PC1999').map(({ all, ...x }) => x);
// Roles and transactions that only a system with the new ledger has
const TCODES = lines(`FAGLGVTR|G/L: Balance Carryforward
FB50L|Enter G/L Acct Doc for Ledger Group|SAPMF05A|1001|F_BKPF_BUK ACTVT=01 BUKRS
GP12N|Change Plan Data (New G/L)
FAGLB03|Display Balances
FAGLL03|G/L Account Line Items (New)`), NEW = {
  Z_FI_NEW_GL: { text: 'New general ledger: ledger postings, plan, carry forward', jobs: ['controller'], run: 'FAGLGVTR FB50L GP12N', show: 'FAGLB03 FAGLL03', idle: '', auth: { F_BKPF_BUK: { ACTVT: '01 02 03', BUKRS: '1000 2000' }, F_FAGL_LDR: { ACTVT: '01 02 03', GLRLDNR: '*' } } },
  Z_DE_FI_NEW_GL: { text: 'Germany: new general ledger', jobs: ['de_head'], run: 'FAGLGVTR FB50L', show: 'FAGLB03 FAGLL03', idle: '', auth: { F_BKPF_BUK: { ACTVT: '01 02 03', BUKRS: '3000' }, F_FAGL_LDR: { ACTVT: '01 02 03', GLRLDNR: '*' } } } };
export function access(c, roles, tcodes, staff) {
  for (const k in NEW) if (c.ledger === 'new') roles[k] = { ...NEW[k], jobs: NEW[k].jobs.filter(j => !j.startsWith('de_')) }; else delete roles[k]; for (const [t, ...x] of TCODES) if (c.ledger === 'new') tcodes[t] = x; else delete tcodes[t];
  staff[0][2] = staff[0][2].filter(x => x !== 'Z_DE_FI_NEW_GL').concat(c.ledger === 'new' ? 'Z_DE_FI_NEW_GL' : []);
}
export const handlers = { FAGLGVTR: carryForward, FB50L: postLedger, GP12N: plan };
// The answers: what lies on the dummy profit centre and why, and the document type that nobody classified for splitting
export function derive(sys, { add, decoys }) {
  const { db } = sys; if (!db.count('FAGL_ACTIVEC', { ACTIVE: 'X' })) return;
  const dummy = db.select('TKA01', {}).map(a => a.DPRCT).filter(p => p === 'PC1999')[0], used = db.query(`SELECT "MATNR" m,COUNT(*) n,GROUP_CONCAT(DISTINCT "WERKS") w FROM "BSEG" WHERE "PRCTR"=? AND "MATNR"<>'' GROUP BY 1 ORDER BY 1`, dummy), names = new Set(used.map(x => x.m));
  for (const x of used) add('DUMMY_PROFIT_CENTRE', x.m, { expected: { items: x.n }, fact: `Plant ${x.w} has no profit centre for it (MARC-PRCTR)` });
  decoys('DUMMY_PROFIT_CENTRE', db.query(`SELECT DISTINCT "MATNR" m FROM "MARC" WHERE "PRCTR"='' ORDER BY 1`).map(x => x.m).filter(m => !names.has(m)), 5, 'No profit centre either, but nothing was posted');
  for (const t of db.select('T8G12', { PROCESS: '0000' }, { order: 'BLART' })) { const docs = db.query(`SELECT DISTINCT k."BUKRS",k."BELNR",k."GJAHR" FROM "BKPF" k JOIN "BSEG" b ON b."MANDT"=k."MANDT" AND b."BUKRS"=k."BUKRS" AND b."BELNR"=k."BELNR" AND b."GJAHR"=k."GJAHR" WHERE k."BLART"=? AND k."BSTAT"='' AND b."KOART" IN ('D','K') ORDER BY 1,3,2`, t.BLART); if (docs.length > 2) add('SPLIT_TYPE_UNCLASSIFIED', t.BLART, { objects: docs.slice(0, 200).map(d => `${d.BUKRS}/${d.BELNR}/${d.GJAHR}`), expected: { documents: docs.length } }); else if (!docs.length) add('SPLIT_TYPE_UNCLASSIFIED_DECOY', t.BLART, { note: 'Never used with customers or vendors' }); }
}
