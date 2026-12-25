// The accounting document. Every value that reaches the books, from any module, goes through here.
// Only this file writes BKPF, BSEG, BSET, BSIK, BSAK, BSID, BSAD, BSIS, BSAS, GLT0, LFC1, LFC3, KNC1, KNC3, WITH_ITEM, and COBK, COEP and COSP for costs that come from accounting.
import { r2, sum, pad, addDays, daysBetween, fiscal as byVariant } from '../core/util.js';

// Vendors and customers work the same way, in different tables.
export const PARTNER = {
  K: { field: 'LIFNR', given: 'lifnr', company: 'LFB1', general: 'LFA1', open: 'BSIK', cleared: 'BSAK', totals: 'LFC1', special: 'LFC3', name: 'Vendor' },
  D: { field: 'KUNNR', given: 'kunnr', company: 'KNB1', general: 'KNA1', open: 'BSID', cleared: 'BSAD', totals: 'KNC1', special: 'KNC3', name: 'Customer' },
};
const CLEARED = { BSIK: 'BSAK', BSID: 'BSAD', BSIS: 'BSAS' }, partnerOf = table => Object.values(PARTNER).find(x => x.open === table);
// Special G/L indicator -> transaction class (BSEG-UMSKS). A down payment, W bill of exchange, else blank.
const specialClass = u => ({ A: 'A', F: 'A', I: 'A', M: 'A', W: 'W' })[u] || '';
const fiscal = (db, bukrs, date) => byVariant(date, get(db, 'T001', { BUKRS: bukrs }, 'PERIV')?.PERIV || 'V3');

// The new general ledger (modules/fi-ledger.js) and profit centre accounting (areas/controlling/pca.js) hang in here: before the lines are written they give them their profit centre, after that they write their own documents.
// cleared and reopened are called when open items are cleared and when a clearing is taken back.
export const hooks = { before: [], after: [], cleared: [], reopened: [], vendor: [], parked: [], parkedEnd: [], unpark: [] }; // the last four for areas/approvals: a vendor was made or changed, a document was parked or changed, was posted or thrown away, is about to be posted
// The plant a document is about: of its first line with a plant, else of a cost centre that belongs to one
export const plantOf = (db, kokrs, lines) => { const w = lines.find(l => l.werks)?.werks; if (w) return w; const k = lines.find(l => l.kostl)?.kostl; return k && db.select('CSKS', { KOKRS: kokrs, KOSTL: k }, { fields: ['WERKS'], limit: 1 })[0]?.WERKS || ''; };
export const signed = l => l.shkzg === 'S' ? l.dmbtr : -l.dmbtr;
// Key of the classic ledger. The totals of an account are split by business area (RBUSA), so without it a query gives one row per area.
const YEAR = { RLDNR: '00', RRCTY: '0', RVERS: '001', RPMAX: '016' }, other = s => s === 'S' ? 'H' : 'S';
// The side of the totals that a line changes. A negative posting (XNEGP) takes its amount off the other side instead of adding to its own.
export const totalSide = l => l.XNEGP === 'X' ? other(l.SHKZG) : l.SHKZG;
// SAP keeps every amount with two decimals and moves the point for currencies that have more or fewer (TCURX): 12,345 yen stand as 123.45, 12.345 dinar as 123.45 as well. factor: stored amount for one unit of money.
export const factor = (db, waers) => { const x = db.select('TCURX', { CURRKEY: waers }, { fields: ['CURRDEC'], limit: 1 })[0]; return x ? 10 ** (x.CURRDEC - 2) : 1; };
const rate5 = v => Math.round(v * 1e5) / 1e5;
// Inside the modules a rate always turns a stored amount into a stored amount. BKPF-KURSF shows the rate for one unit of money, and these two go from one to the other.
export const shownRate = (db, waers, local, kursf) => kursf ? rate5(kursf * factor(db, waers) / factor(db, local)) : kursf;
export const storedRate = (db, h) => +h.KURSF ? rate5(h.KURSF / factor(db, h.WAERS) * factor(db, h.HWAER)) : 0;
export const MONTHS = Array.from({ length: 16 }, (_, i) => pad(i + 1, 2));
// SAP stores the transaction that really ran. Most F- codes are only a menu entry that calls another one with a filled first screen.
const CALLED = { 'F-02': 'FB01', 'F-41': 'FB01', 'F-22': 'FB01', 'F-27': 'FB01', 'F-43': 'FB01', 'F-90': 'FB01', 'F-91': 'FB01', 'F-92': 'FB01', 'F-28': 'FBZ1', 'F-53': 'FBZ2', 'F-07': 'FBZ2', 'F-31': 'FBZ2', 'F-26': 'FBZ3', 'F-58': 'FBZ4', 'F-47': 'FBA6', 'F-48': 'FBA7', 'F-54': 'FBA8', 'F-37': 'FBA1', 'F-29': 'FBA2', 'F-39': 'FBA3', 'F-04': 'FB05', 'F-30': 'FB05', 'F-51': 'FB05', 'F-03': 'FB1S', 'F-32': 'FB1D', 'F-44': 'FB1K' };
export const calledCode = t => CALLED[t] || t;
// Posting keys that count as turnover with a customer or vendor (TBSL-XUMSW): invoices, credit memos and their reversals. In UMxxU, more business is plus.
const TURNOVER = new Set(['01', '02', '11', '12', '21', '22', '31', '32']);
const payment = (db, bschl) => (db.payKeys ||= new Set(db.select('TBSL', { XZAHL: 'X' }).map(t => t.BSCHL))).has(bschl); // keys of payments, read once for each system
// What a posting key means: [account type, debit or credit], like TBSL.
const keyInfo = b => /^[02]\d$/.test(b) ? [b[0] === '0' ? 'D' : 'K', 'S'] : /^[13]\d$/.test(b) ? [b[0] === '1' ? 'D' : 'K', 'H'] : b === '40' || /^8[0-6]$/.test(b) ? ['S', 'S'] : b === '50' || /^9[0-6]$/.test(b) ? ['S', 'H']
  : b === '70' ? ['A', 'S'] : b === '75' ? ['A', 'H'] : b === '89' ? ['M', 'S'] : b === '99' ? ['M', 'H'] : null;

// What a line stands for (BSEG-BUZID): material, GR/IR, price difference, delivery cost, cash discount. Credits of an order from a goods receipt are L in controlling.
const LINE_KIND = { BSX: 'M', WRX: 'W', PRD: 'P', FR1: 'F', FR2: 'F', FR3: 'F', SKE: 'Z', SKT: 'Z' }, sideOf = (l, doc) => doc.blart === 'WE' && l.ktosl === 'GBB' && (l.objnr || '').startsWith('OR') ? 'L' : l.shkzg;

/* post(ctx, doc) -> { bukrs, belnr, gjahr }
   doc:   { bukrs, blart, bldat, budat, waers = local currency, kursf (default TCURR rate type M), xblnr, bktxt, awtyp='BKPF', awkey, stblg, stjah, stgrd, glvor='RFBU', lines, taxes, opening }
          opening: an old document from before the two years. No tax is withheld, unless withhold: true.
          monat: a special period 13 to 16, only with a posting date in the last normal period. bvorg: number shared by the documents of a cross-company posting (true: made from this document's own number).
          parked: { belnr } posts a parked document under the number it already has. tcode, stodt (planned reversal date), dbblg (recurring entry it comes from), grpid (batch input session): header fields.
          stblg/stjah name the document that this one reverses. post() also marks that document as reversed.
   line:  { bschl, shkzg:'S' debit | 'H' credit, koart:'S' G/L | 'K' vendor | 'D' customer | 'A' asset | 'M' material (from the posting key if left out; give it for K and D), hkont, lifnr, kunnr, anln1, anln2,
            umskz (special G/L, with posting key 09, 19, 29 or 39; the account comes from T074), wrbtr (document currency, positive), dmbtr (local, optional),
            mwskz, matnr, werks, menge, meins, ebeln, ebelp, kostl, prctr, aufnr, projk (WBS element, PRPS-PSPNR), paobjnr (profitability segment), zuonr, sgtxt, zterm, zfbdt, zbd1t, zbd2t, zbd3t, zbd1p, zbd2p, zlspr, zlsch,
            ktosl, rebzg, rebzj, rebzz, bwkey }  A network (order of type 20) needs its activity too: aufnr, aufpl, aplzl. It is stored as BSEG-NPLNR.  Any other BSEG field may be given in capitals. bsec: { NAME1, ORT01, ... } name and address of a one-time customer or vendor.
   taxes: [{ mwskz, hkont, shkzg, hwbas, hwste, ktosl, kschl, kbetr }] -> BSET. hwbas and hwste in local currency. */
// Lines get their business area (GSBER) and functional area (FKBER) in modules/fi-areas.js. A line with XNEGP is a negative posting.
export function post(ctx, doc) {
  const { db } = ctx, { bukrs } = doc;
  const t001 = get(db, 'T001', { BUKRS: bukrs }, 'WAERS', 'KTOPL', 'LAND1'); if (!t001) ctx.error('F5', '165', `Company code ${bukrs} is not defined`);
  const t003 = get(db, 'T003', { BLART: doc.blart }, 'NUMKR'); if (!t003) ctx.error('F5', '814', `Document type ${doc.blart} not defined`);
  const local = t001.WAERS, waers = doc.waers || local, foreign = waers !== local, kursf = foreign ? doc.kursf || exchangeRate(ctx, waers, local, doc.budat) : 1;
  const { gjahr, monat: normal } = fiscal(db, bukrs, doc.budat), monat = doc.monat || normal, kokrs = db.one('TKA02', { BUKRS: bukrs })?.KOKRS || '';
  if (doc.monat && doc.monat !== normal && !(normal === '12' && +doc.monat > 12 && +doc.monat <= 16)) ctx.error('F5', '567', `Period ${doc.monat} is not allowed`);
  const lines = doc.lines.filter(l => l.wrbtr || l.dmbtr).map(l => ({ ...l, auto: l.dmbtr === undefined, wrbtr: r2(l.wrbtr ?? (foreign ? 0 : l.dmbtr)), dmbtr: r2(l.dmbtr ?? l.wrbtr * kursf) }));
  for (const l of lines) {
    if (!l.bschl && !PARTNER[l.koart]) l.bschl = l.shkzg === 'S' ? '40' : '50';
    const [koart, shkzg] = keyInfo(l.bschl) || ctx.error('F5', '034', `Posting key ${l.bschl} is not defined`);
    if (shkzg !== l.shkzg || (PARTNER[l.koart] || PARTNER[koart]) && l.koart !== koart) ctx.error('F5', '628', `Posting key ${l.bschl} is not defined for account type ${l.koart || 'S'} ${l.shkzg}`);
    l.koart = koart;
    if (l.wrbtr < 0 || l.dmbtr < 0) ctx.error('RW', '606', `Incorrect +/- sign in value field for segment ${l.hkont || l.lifnr}`);
    if (!foreign && l.wrbtr !== l.dmbtr) ctx.error('F5', '704', 'Inconsistent amounts');
    if (!!l.umskz !== /^[0-3]9$/.test(l.bschl)) ctx.error('F5', '761', `Posting key ${l.bschl} does not permit specification of a special G/L indicator`);
  }
  withhold(ctx, doc, lines, kursf, t001);
  if (!periodOpen(db, bukrs, '+', gjahr, monat)) ctx.error('F5', '201', `Posting period ${monat} ${gjahr} is not open`);
  for (const k of new Set(lines.map(l => l.koart))) if (!periodOpen(db, bukrs, k, gjahr, monat)) ctx.error('F5', '286', `Period ${monat}/${gjahr} is not open for account type ${k} and G/L ${lines.find(l => l.koart === k).hkont || ''}`);
  if (lines.length < 2) ctx.error('F5', '078', 'Posting without line items is not possible');
  if (lines.length > 999) ctx.error('F5', '727', 'Maximum number of items in FI reached');
  const open = r2(sum(lines, l => l.shkzg === 'S' ? l.wrbtr : -l.wrbtr)); if (open) ctx.error('F5', '702', 'Balance in transaction currency');
  // Translating line by line can leave a few paise. They go to the largest line whose local amount was calculated here.
  let diff = r2(sum(lines, signed)); const big = lines.filter(l => l.auto).sort((a, b) => b.dmbtr - a.dmbtr)[0];
  if (diff && foreign && big && Math.abs(diff) <= 0.01 * lines.length) { big.dmbtr = r2(big.dmbtr + (big.shkzg === 'S' ? -diff : diff)); diff = 0; }
  if (diff) ctx.error('F5', '703', 'Balance in local currency');
  for (const l of lines) {
    const P = PARTNER[l.koart]; if (P) {
      const nr = l[P.given], b = get(db, P.company, { [P.field]: nr, BUKRS: bukrs }, 'SPERR', 'AKONT'), general = get(db, P.general, { [P.field]: nr }, 'SPERR', 'VBUND'); if (!b) ctx.error('F5', l.koart === 'K' ? '104' : '102', `${P.name} ${nr} is not defined in company code ${bukrs}`);
      if (b.SPERR || general?.SPERR) ctx.error('F5', '351', `Account ${nr} ${bukrs} is blocked for posting`);
      l.hkont = l.umskz ? get(db, 'T074', { KTOPL: t001.KTOPL, KOART: l.koart, UMSKZ: l.umskz, HKONT: b.AKONT }, 'SKONT')?.SKONT || ctx.error('F5', '626', `Special G/L indicator ${l.umskz} is not defined`) : b.AKONT;
      if (general?.VBUND) l.VBUND ??= general.VBUND; // trading partner
    }
    const s = l.skb1 = get(db, 'SKB1', { BUKRS: bukrs, SAKNR: l.hkont }, 'XSPEB', 'MITKZ', 'WAERS', 'XSALH', 'XKRES', 'XOPVW'); if (!s) ctx.error('F5', '506', `G/L account ${l.hkont} is not defined in company code ${bukrs}`);
    l.ska1 = get(db, 'SKA1', { KTOPL: t001.KTOPL, SAKNR: l.hkont }, 'GVTYP', 'XBILK', 'XSPEB'); if (!l.ska1) ctx.error('F5', '507', `G/L account ${l.hkont} is not defined in chart of accounts ${t001.KTOPL}`);
    if (s.XSPEB || l.ska1.XSPEB) ctx.error('F5', '351', `Account ${l.hkont} ${bukrs} is blocked for posting`);
    if (P ? s.MITKZ !== l.koart : 'DKA'.includes(s.MITKZ || '-') && s.MITKZ !== l.koart) ctx.error('F5', P ? '355' : '354', `Account ${l.hkont} in company code ${bukrs} ${P ? 'is not a reconciliation account' : 'cannot be directly posted to'}`);
    if (s.WAERS && s.WAERS !== local && s.WAERS !== waers) ctx.error('F5', '353', `Postings to account ${l.hkont} (company code ${bukrs}) are only possible in currency ${s.WAERS}`);
    if (kokrs && l.ska1.GVTYP) checkCostObject(ctx, l, kokrs, bukrs, doc.budat);
  }
  for (const f of hooks.before) f(ctx, { bukrs, kokrs, gjahr }, lines, doc);
  // Tax lines and their base lines share a group number per tax code. In India, tax and partner lines carry the business place, and the section code where tax is withheld.
  const codes = [...new Set((doc.taxes || []).map(t => t.mwskz))], group = m => { const n = codes.indexOf(m); return n < 0 ? '' : pad(n + 1, 3); }, kalsm = codes.length && get(db, 'T005', { LAND1: t001.LAND1 }, 'KALSM')?.KALSM, kinds = Object.fromEntries(codes.map(m => [m, get(db, 'T007A', { KALSM: kalsm, MWSKZ: m }, 'MWART')?.MWART || '']));
  // The company's own place of business is the one with its address. A plant in another state has its own (T001W-J_1BBRANCH). Withheld tax is reported by the company's place for all.
  const home = t001.LAND1 === 'IN' && db.select('J_1BBRANCH', { BUKRS: bukrs }, { fields: ['BRANCH'], order: 'ADRNR', limit: 1 })[0]?.BRANCH || '', site = home && plantOf(db, kokrs, lines), place = site && get(db, 'T001W', { WERKS: site }, 'J_1BBRANCH')?.J_1BBRANCH || home;
  let parker; if (doc.parked) { const k = { BUKRS: bukrs, BELNR: doc.parked.belnr, GJAHR: gjahr, BSTAT: 'V' }; parker = db.one('BKPF', k); if (!parker) ctx.error('FP', '076', `Parked document ${bukrs} ${doc.parked.belnr} ${gjahr} does not exist`); db.delete('BKPF', k); }
  const belnr = parker?.BELNR || ctx.number('RF_BELEG', t003.NUMKR, { sub: bukrs, year: gjahr }), id = { BUKRS: bukrs, BELNR: belnr, GJAHR: gjahr }, xblnr = (doc.xblnr || '').slice(0, 16), glvor = doc.glvor || 'RFBU';
  header(ctx, id, { ...doc, waers, xblnr, glvor, monat, hwaer: local, kursf: foreign ? kursf : 0, bvorg: doc.bvorg === true ? belnr + bukrs + gjahr.slice(2) : doc.bvorg, ppnam: parker?.USNAM });
  lines.forEach((l, i) => {
    const P = PARTNER[l.koart], k = !!P, tax = doc.taxes?.find(t => t.hkont === l.hkont && (!l.ktosl || t.ktosl === l.ktosl) && t.mwskz === l.mwskz);
    const own = l.skb1.XSALH ? { PSWSL: local, PSWBT: l.dmbtr } : { PSWSL: waers, PSWBT: l.wrbtr }; // XSALH: totals only in local currency
    const row = { ...id, BUZEI: pad(i + 1, 3), BSCHL: l.bschl, KOART: l.koart, SHKZG: l.shkzg, HKONT: l.hkont, SAKNR: k ? '' : l.hkont, LIFNR: l.lifnr, KUNNR: l.kunnr, ANLN1: l.anln1, ANLN2: l.anln1 ? l.anln2 || '0000' : '', UMSKZ: l.umskz, UMSKS: l.umskz ? specialClass(l.umskz) : '', DMBTR: l.dmbtr, WRBTR: l.wrbtr, ...own, MWSKZ: l.mwskz, KTOSL: l.ktosl || tax?.ktosl, VORGN: glvor,
      BUZID: tax ? 'T' : LINE_KIND[l.ktosl] || (l.koart === 'S' ? 'S' : l.koart === 'A' ? 'A' : l.koart === 'K' ? 'K' : ''), HWBAS: tax ? r2(tax.hwbas) : 0, FWBAS: tax ? r2(tax.hwbas / kursf) : 0, MWART: tax ? kinds[l.mwskz] : '', TXGRP: k ? '' : group(l.mwskz), ...(place && (k || group(l.mwskz) || l.ktosl === 'WIT') && { BUPLA: place, SECCO: l.wt || l.ktosl === 'WIT' ? home : '' }), ...(l.bsec && { XCPDD: 'X' }), SGTXT: (l.sgtxt || '').slice(0, 50), ZUONR: l.zuonr ?? (l.ebeln ? l.ebeln + (l.ebelp || '') : k ? xblnr : doc.budat),
      EBELN: l.ebeln, EBELP: l.ebelp, KOSTL: l.kostl, PRCTR: l.prctr, ...(l.network ? { NPLNR: l.aufnr, AUFPL: l.aufpl, APLZL: l.aplzl } : { AUFNR: l.aufnr }), PROJK: l.projk, PAOBJNR: l.paobjnr, KOKRS: l.kostl || l.prctr || l.aufnr || +l.projk || +l.paobjnr ? kokrs : '', MATNR: l.matnr, WERKS: l.werks, BWKEY: l.bwkey ?? (l.matnr ? l.werks : ''), MENGE: l.menge || 0, MEINS: l.menge ? l.meins : '',
      GVTYP: l.ska1.GVTYP, XBILK: l.ska1.XBILK, XKRES: l.skb1.XKRES, XOPVW: k ? '' : l.skb1.XOPVW, AUGDT: '', AUGBL: '',
      ...(k && { XUMSW: !l.umskz && TURNOVER.has(l.bschl) ? 'X' : '', ZFBDT: l.zfbdt || doc.bldat, ZTERM: l.zterm, ZBD1T: l.zbd1t || 0, ZBD2T: l.zbd2t || 0, ZBD3T: l.zbd3t || 0, ZBD1P: l.zbd1p || 0, ZBD2P: l.zbd2p || 0, SKFBT: l.zterm ? l.gross ?? l.wrbtr : 0, ...(l.wt && { QSSKZ: 'XX', QSSHB: sum(l.wt, w => Math.abs(w.WT_QSSHB)), QBSHB: sum(l.wt, w => Math.abs(w.WT_QBSHB)) }), ZLSPR: l.zlspr, ZLSCH: l.zlsch, REBZG: l.rebzg, REBZJ: l.rebzj, REBZZ: l.rebzz }) };
    if (k && payment(db, l.bschl)) row.XZAHL = 'X';
    for (const f in l) if (/^[A-Z]/.test(f)) row[f] = l[f];
    db.insert('BSEG', row);
    const idx = k ? P.open : l.skb1.XKRES || l.skb1.XOPVW ? 'BSIS' : null;
    if (idx) db.insert(idx, only(db, idx, { ...row, SAKNR: l.hkont, BLDAT: doc.bldat, BUDAT: doc.budat, CPUDT: ctx.date, WAERS: waers, XBLNR: xblnr, BLART: doc.blart, MONAT: monat }));
    if (l.bsec) db.insert('BSEC', { ...id, BUZEI: row.BUZEI, XCPDK: 'X', ...l.bsec });
    for (const w of l.wt || []) db.insert('WITH_ITEM', { ...w, ...id, BUZEI: row.BUZEI });
    totals(ctx, bukrs, row, gjahr, monat, local);
  });
  (doc.taxes || []).forEach((t, i) => db.insert('BSET', { ...id, BUZEI: pad(i + 1, 3), MWSKZ: t.mwskz, TXGRP: group(t.mwskz), BUPLA: place, HKONT: t.hkont, SHKZG: t.shkzg, HWBAS: r2(t.hwbas), FWBAS: r2(t.hwbas / kursf), HWSTE: r2(t.hwste), FWSTE: r2(t.hwste / kursf), TXDAT: doc.txdat, KTOSL: t.ktosl, KSCHL: t.kschl, KBETR: t.kbetr || 0 }));
  let reversed; if (doc.stblg) {
    const old = { BUKRS: bukrs, BELNR: doc.stblg, GJAHR: doc.stjah || gjahr }, o = db.one('BKPF', old);
    if (o && !o.STBLG) db.update('BKPF', old, { STBLG: belnr, STJAH: gjahr, STGRD: doc.stgrd, XREVERSAL: '1' });
    reversed = o;
  }
  const written = { ...doc, monat, waers, local, kokrs, awkey: doc.awkey || belnr + bukrs + gjahr }; controlling(ctx, id, written, lines, reversed); for (const f of hooks.after) f(ctx, id, written, lines, reversed);
  return { bukrs, belnr, gjahr };
}

const header = (ctx, id, d) => ctx.db.insert('BKPF', { ...id, BLART: d.blart, BLDAT: d.bldat, BUDAT: d.budat, MONAT: d.monat, CPUDT: ctx.date, CPUTM: d.cputm || ctx.time, WWERT: d.budat, REINDAT: d.reindat, XMWST: d.xmwst, XRUEB: d.budat.slice(0, 6) < ctx.date.slice(0, 6) && !d.opening ? 'X' : '' /* posted into an earlier month */, USNAM: ctx.user, TCODE: calledCode(d.tcode || ctx.tcode), GRPID: d.grpid, BVORG: d.bvorg, DBBLG: d.dbblg, STODT: d.stodt, XSTOV: d.stodt ? 'X' : '', PPNAM: d.ppnam, XBLNR: d.xblnr, BKTXT: (d.bktxt || '').slice(0, 25),
  WAERS: d.waers, KURSF: shownRate(ctx.db, d.waers, d.hwaer, d.kursf), HWAER: d.hwaer, GLVOR: d.glvor, AWTYP: d.awtyp || 'BKPF', AWKEY: d.awkey || id.BELNR + id.BUKRS + id.GJAHR, STBLG: d.stblg, STJAH: d.stjah, STGRD: d.stgrd, XREVERSAL: d.stblg ? '2' : '', BSTAT: d.bstat });

// A clearing document (status A): only a header with a number. SAP makes one when open items cancel out and nothing has to be posted.
export function clearingDoc(ctx, { bukrs, budat, blart = 'AB', bktxt, cputm }) {
  const { gjahr, monat } = fiscal(ctx.db, bukrs, budat), t001 = ctx.db.one('T001', { BUKRS: bukrs }), t003 = ctx.db.one('T003', { BLART: blart });
  if (!t001) ctx.error('F5', '165', `Company code ${bukrs} is not defined`); if (!t003) ctx.error('F5', '814', `Document type ${blart} not defined`);
  if (!periodOpen(ctx.db, bukrs, '+', gjahr, monat)) ctx.error('F5', '201', `Posting period ${monat} ${gjahr} is not open`);
  const belnr = ctx.number('RF_BELEG', t003.NUMKR, { sub: bukrs, year: gjahr });
  header(ctx, { BUKRS: bukrs, BELNR: belnr, GJAHR: gjahr }, { blart, bldat: budat, budat, monat, bktxt, waers: t001.WAERS, hwaer: t001.WAERS, kursf: 0, glvor: 'RFBU', bstat: 'A', cputm });
  return { bukrs, belnr, gjahr };
}

// Special documents: only entered, not posted. No totals change.
// S noted item (down payment request): one line, a debit without a credit, kept as an open item of the vendor or customer until the money is paid.
// D recurring entry: a template with all its lines, from number range X1. It is in no index table.
export function specialDoc(ctx, bstat, doc) {
  const { db } = ctx, { bukrs } = doc, t001 = db.one('T001', { BUKRS: bukrs }) || ctx.error('F5', '165', `Company code ${bukrs} is not defined`), t003 = db.one('T003', { BLART: doc.blart }) || ctx.error('F5', '814', `Document type ${doc.blart} not defined`), { gjahr, monat } = fiscal(db, bukrs, doc.budat);
  if (bstat === 'S' && !periodOpen(db, bukrs, '+', gjahr, monat)) ctx.error('F5', '201', `Posting period ${monat} ${gjahr} is not open`);
  const waers = doc.waers || t001.WAERS, kursf = waers === t001.WAERS ? 1 : exchangeRate(ctx, waers, t001.WAERS, doc.budat), belnr = ctx.number('RF_BELEG', bstat === 'D' ? 'X1' : t003.NUMKR, { sub: bukrs, year: gjahr }), id = { BUKRS: bukrs, BELNR: belnr, GJAHR: gjahr };
  header(ctx, id, { ...doc, waers, hwaer: t001.WAERS, kursf: kursf === 1 ? 0 : kursf, monat, bstat, glvor: 'RFBU' });
  doc.lines.forEach((l, i) => {
    const P = PARTNER[l.koart], nr = P && l[P.given], b = P && (get(db, P.company, { [P.field]: nr, BUKRS: bukrs }, 'AKONT') || ctx.error('F5', l.koart === 'K' ? '104' : '102', `${P.name} ${nr} is not defined in company code ${bukrs}`));
    const hkont = !P ? l.hkont : l.umskz ? get(db, 'T074', { KTOPL: t001.KTOPL, KOART: l.koart, UMSKZ: l.umskz, HKONT: b.AKONT }, 'SKONT')?.SKONT || ctx.error('F5', '626', `Special G/L indicator ${l.umskz} is not defined`) : b.AKONT, gl = get(db, 'SKA1', { KTOPL: t001.KTOPL, SAKNR: hkont }, 'GVTYP', 'XBILK') || ctx.error('F5', '507', `G/L account ${hkont} is not defined in chart of accounts ${t001.KTOPL}`);
    const row = { ...id, BUZEI: pad(i + 1, 3), BSCHL: l.bschl, KOART: l.koart, SHKZG: l.shkzg, HKONT: hkont, SAKNR: P ? '' : hkont, LIFNR: l.lifnr, KUNNR: l.kunnr, UMSKZ: l.umskz, UMSKS: l.umskz ? specialClass(l.umskz) : '', ZUMSK: l.zumsk, WRBTR: r2(l.wrbtr), DMBTR: r2(l.wrbtr * kursf), MWSKZ: l.mwskz, BUZID: l.tax ? 'T' : '', KTOSL: l.ktosl, KOSTL: l.kostl, KOKRS: l.kostl ? db.one('TKA02', { BUKRS: bukrs })?.KOKRS : '',
      SGTXT: (l.sgtxt || '').slice(0, 50), ZUONR: l.zuonr ?? (P ? (doc.xblnr || '').slice(0, 16) : doc.budat), ZFBDT: P ? l.zfbdt || doc.bldat : '', ZTERM: l.zterm, ZBD1T: l.zbd1t || 0, ZLSPR: l.zlspr, EBELN: l.ebeln, EBELP: l.ebelp, VORGN: 'RFBU', GVTYP: gl.GVTYP, XBILK: gl.XBILK };
    db.insert('BSEG', row); if (bstat === 'S') db.insert(P.open, only(db, P.open, { ...row, BSTAT: 'S', BLDAT: doc.bldat, BUDAT: doc.budat, CPUDT: ctx.date, WAERS: waers, XBLNR: (doc.xblnr || '').slice(0, 16), BLART: doc.blart, MONAT: monat }));
  });
  return { bukrs, belnr, gjahr };
}
// A noted item is settled by the payment that it asked for.
export function settleNoted(ctx, table, item, { augbl, augdt }) {
  const { db } = ctx, r = openItem(db, table, item); if (!r || r.BSTAT !== 'S') ctx.error('F5', '189', `No changes saved - line item ${item.belnr} was cleared in the meantime`);
  const set = { AUGBL: augbl, AUGDT: augdt, AUGGJ: fiscal(db, item.bukrs, augdt).gjahr }; db.delete(table, rowKey(db, table, r)); db.insert(CLEARED[table], { ...r, ...set }); db.update('BSEG', { BUKRS: r.BUKRS, BELNR: r.BELNR, GJAHR: r.GJAHR, BUZEI: r.BUZEI }, { ...set, AUGCP: ctx.date }); updated(ctx, r, augbl); return r;
}
// Parks a document: a header with status V and a number. The lines go to VBKPF and VBSEG*, not to BSEG. Written by the caller.
export function parkedHeader(ctx, doc) {
  const t001 = ctx.db.one('T001', { BUKRS: doc.bukrs }) || ctx.error('F5', '165', `Company code ${doc.bukrs} is not defined`), t003 = ctx.db.one('T003', { BLART: doc.blart }) || ctx.error('F5', '814', `Document type ${doc.blart} not defined`), { gjahr, monat } = fiscal(ctx.db, doc.bukrs, doc.budat), waers = doc.waers || t001.WAERS;
  const belnr = ctx.number('RF_BELEG', t003.NUMKR, { sub: doc.bukrs, year: gjahr }), kursf = waers === t001.WAERS ? 0 : exchangeRate(ctx, waers, t001.WAERS, doc.budat);
  header(ctx, { BUKRS: doc.bukrs, BELNR: belnr, GJAHR: gjahr }, { ...doc, waers, hwaer: t001.WAERS, kursf, monat, bstat: 'V', glvor: doc.awtyp === 'RMRP' ? 'RMRP' : 'RFBU' }); return { bukrs: doc.bukrs, belnr, gjahr, monat, waers, hwaer: t001.WAERS, kursf };
}
// FBRA: takes back a clearing. All items that this document cleared are open again. A clearing document without lines gets status B.
export function resetClearing(ctx, { bukrs, augbl, gjahr }) {
  const { db } = ctx, h = db.one('BKPF', { BUKRS: bukrs, BELNR: augbl, GJAHR: gjahr }) || ctx.error('F5A', '397', `Document ${augbl} ${bukrs} does not exist in fiscal year ${gjahr}`), items = [];
  for (const [open, cleared] of Object.entries(CLEARED)) { // the accounts of the clearing document narrow the search
    const P = partnerOf(open), f = P?.field || 'HKONT', own = [...new Set(db.select('BSEG', { BUKRS: bukrs, BELNR: augbl, GJAHR: gjahr }, { fields: ['KOART', f] }).filter(l => P ? PARTNER[l.KOART] === P : !PARTNER[l.KOART]).map(l => l[f]))]; if (!own.length && !h.BSTAT) continue;
    for (const r of db.select(cleared, { BUKRS: bukrs, ...(own.length && { [f]: own }), AUGDT: h.BUDAT, AUGBL: augbl, AUGGJ: gjahr })) {
      const back = { AUGBL: '', AUGDT: '', AUGGJ: '' }; db.delete(cleared, rowKey(db, cleared, r)); db.insert(open, only(db, open, { ...r, ...back, XRAGL: 'X' })); items.push(r);
      db.update('BSEG', { BUKRS: r.BUKRS, BELNR: r.BELNR, GJAHR: r.GJAHR, BUZEI: r.BUZEI }, { ...back, AUGCP: '', XRAGL: 'X' }); updated(ctx, r, augbl); if (r.QSSKZ && P) db.update('WITH_ITEM', { BUKRS: r.BUKRS, BELNR: r.BELNR, GJAHR: r.GJAHR, BUZEI: r.BUZEI }, { AUGBL: '', AUGDT: '' });
    }
  }
  if (!items.length) ctx.error('FS', '598', `Document ${augbl} is not a clearing document`); if (h.BSTAT === 'A') db.update('BKPF', { BUKRS: bukrs, BELNR: augbl, GJAHR: gjahr }, { BSTAT: 'B' });
  for (const f of hooks.reopened) f(ctx, { bukrs, augbl, gjahr, budat: h.BUDAT });
  return { items: items.length };
}

function checkCostObject(ctx, l, kokrs, bukrs, date) {
  const { db } = ctx, valid = { DATBI: { op: '>=', v: date }, DATAB: { op: '<=', v: date } };
  // Lines from purchasing and stock without a cost centre are let through: SAP takes a default cost centre for them (OKB9).
  l.costElement = (l.kostl || l.aufnr || +l.projk || (!l.ebeln && !l.matnr)) && get(db, 'CSKB', { KOKRS: kokrs, KSTAR: l.hkont, ...valid }, 'KSTAR', 'KATYP');
  // Revenue without a cost object goes to profitability analysis, which is not a posting here.
  if (l.costElement && !l.kostl && !l.aufnr && !+l.projk) { if (+l.paobjnr || ['11', '12'].includes(l.costElement.KATYP)) l.costElement = null; else ctx.error('KI', '235', `Account ${l.hkont} requires an assignment to a CO object`); }
  // An order takes the cost. A cost centre next to it is only information.
  if (l.aufnr) { const o = get(db, 'AUFK', { AUFNR: l.aufnr }, 'OBJNR', 'BUKRS', 'PRCTR', 'LOEKZ', 'IDAT3', 'AUTYP', 'GSBER', 'FUNC_AREA'); if (!o) ctx.error('KO', '104', `Order ${l.aufnr} does not exist`); if (o.LOEKZ || o.IDAT3 && o.IDAT3 !== '00000000') ctx.error('RU', '494', `Order ${l.aufnr} is closed`); if (o.BUKRS && o.BUKRS !== bukrs) ctx.error('KI', '100', `The CO account assignment object belongs to company code ${o.BUKRS}, not ${bukrs}`); l.objnr = l.aufps && get(db, 'AFPO', { AUFNR: l.aufnr, POSNR: l.aufps }, 'OBJNP')?.OBJNP || o.OBJNR; /* a co-product has its own item of the order */ l.autyp = o.AUTYP; l.area = o.GSBER; l.func = o.FUNC_AREA; if (o.AUTYP !== '20' || !+l.projk) l.prctr ||= o.PRCTR;
    if (o.AUTYP === '20') { l.network = true; if (+l.aplzl) l.objnr = 'NV' + pad(l.aufpl ||= db.one('AFKO', { AUFNR: l.aufnr })?.AUFPL || 0, 10) + pad(l.aplzl, 8); } } // costs of a network lie on its activities
  // A WBS element must exist, take postings (account assignment element, for revenue a billing element) and be released. A network next to it goes first.
  if (+l.projk) {
    const w = get(db, 'PRPS', { PSPNR: l.projk }, 'POSID', 'OBJNR', 'PBUKR', 'PRCTR', 'BELKZ', 'FAKKZ', 'LOEVM'), sales = ['11', '12'].includes(l.costElement?.KATYP); if (!w) ctx.error('CJ', '021', `WBS element ${l.projk} does not exist`);
    if (w.PBUKR && w.PBUKR !== bukrs) ctx.error('KI', '100', `The CO account assignment object belongs to company code ${w.PBUKR}, not ${bukrs}`);
    if (l.costElement && !(sales ? w.FAKKZ : w.BELKZ)) ctx.error('CJ', sales ? '052' : '051', sales ? `WBS element ${w.POSID} is not a billing element` : `WBS element ${w.POSID} is not an account assignment element`);
    const on = db.select('JEST', { OBJNR: w.OBJNR, INACT: '', STAT: ['I0001', 'I0043', 'I0046', 'I0076'] }, { fields: ['STAT'], limit: 1 })[0]; if (on || w.LOEVM) ctx.error('BS', '013', `System status ${{ I0001: 'CRTD', I0043: 'LKD', I0046: 'CLSD' }[on?.STAT] || 'DLFL'} is active (WBS ${w.POSID})`);
    l.objnr ||= w.OBJNR; l.prctr ||= w.PRCTR;
  }
  if (!l.kostl) return;
  const c = get(db, 'CSKS', { KOKRS: kokrs, KOSTL: l.kostl, ...valid }, 'BKZKP', 'BUKRS', 'PRCTR', 'GSBER', 'FUNC_AREA'); if (!c) ctx.error('KI', '161', `Cost center ${kokrs}/${l.kostl} does not exist on ${date}.`);
  if (c.BKZKP) ctx.error('KI', '170', `Cost center ${kokrs}/${l.kostl} locked for primary postings at this time`);
  if (c.BUKRS && c.BUKRS !== bukrs) ctx.error('KI', '100', `The CO account assignment object belongs to company code ${c.BUKRS}, not ${bukrs}`);
  l.prctr ||= c.PRCTR; l.area ||= c.GSBER; l.func ||= c.FUNC_AREA;
}

// Controlling gets its own document in the same step: one line per cost element line with a cost centre. Actual costs, value type 04.
function controlling(ctx, id, doc, lines, reversed) {
  const { db } = ctx, cost = lines.map((l, i) => [l, pad(i + 1, 3)]).filter(([l]) => l.costElement); if (!cost.length) return;
  const gjahr = id.GJAHR, period = pad(doc.monat, 3), awtyp = doc.awtyp || 'BKPF', waers = get(db, 'TKA01', { KOKRS: doc.kokrs }, 'WAERS')?.WAERS || doc.local;
  const key = { KOKRS: doc.kokrs, BELNR: ctx.number('RK_BELEG', '01', { sub: doc.kokrs }) }, old = reversed && { AWTYP: reversed.AWTYP, REFBN: reversed.AWKEY.slice(0, 10), AWORG: reversed.AWKEY.slice(10) };
  db.insert('COBK', { ...key, GJAHR: gjahr, VERSN: '000', VRGNG: 'COIN', PERAB: period, PERBI: period, BLDAT: doc.bldat, BUDAT: doc.budat, CPUDT: ctx.date, CPUTM: ctx.time, USNAM: ctx.user, BLTXT: doc.bktxt, REFBT: 'R', REFBN: doc.awkey.slice(0, 10), REFBK: id.BUKRS, REFGJ: id.GJAHR, BLART: doc.blart, ORGVG: 'COIN',
    SUMBZ: cost.length, WSDAT: doc.budat, KURST: 'M', KWAER: waers, AWTYP: awtyp, AWORG: doc.awkey.slice(10), ...(old && { STFLG: 'X', AWREF_REV: old.REFBN, AWORG_REV: old.AWORG }) });
  if (old) db.update('COBK', { KOKRS: doc.kokrs, ...old }, { STOKZ: 'X' });
  cost.forEach(([l, item], i) => {
    const sg = l.shkzg === 'S' ? 1 : -1, contra = lines.find(x => PARTNER[x.koart]) || lines.find(x => x.shkzg !== l.shkzg);
    db.insert('COEP', { ...key, BUZEI: i + 1, PERIO: period, GJAHR: gjahr, WTGBTR: sg * l.wrbtr, WOGBTR: sg * l.dmbtr, WKGBTR: sg * l.dmbtr, LEDNR: '00', OBJNR: l.objnr || 'KS' + doc.kokrs + l.kostl, WRTTP: '04', VERSN: '000', KSTAR: l.hkont, VRGNG: 'COIN', BEKNZ: sideOf(l, doc), TWAER: doc.waers, OWAER: doc.local,
      SGTXT: (l.sgtxt || '').slice(0, 50), REFBZ: item, REFBZ_FI: item, GKOAR: contra.koart, GKONT: contra.koart === 'D' ? contra.kunnr : contra.lifnr || contra.hkont, WERKS: l.werks, MATNR: l.matnr, EBELN: l.ebeln, EBELP: l.ebelp, PAOBJNR: l.paobjnr, BUKRS: id.BUKRS, GSBER: l.GSBER, FKBER: l.FKBER_LONG });
    costTotals(ctx, 'COSP', { OBJNR: l.objnr || 'KS' + doc.kokrs + l.kostl, GJAHR: gjahr, WRTTP: '04', KSTAR: l.hkont, VRGNG: 'COIN', BEKNZ: sideOf(l, doc), TWAER: doc.waers }, period, { WTG: sg * l.wrbtr, WOG: sg * l.dmbtr, WKG: sg * l.dmbtr });
  });
}

// Totals of controlling: COSP for costs from outside, COSS for costs that move inside. One row per object, cost element and year, one column per period.
// add: { WTG, WOG, WKG } in transaction, object and controlling area currency, optionally { MEG } a quantity.
export function costTotals(ctx, table, key, period, add) {
  bump(ctx.db, table, { LEDNR: '00', VERSN: '000', PERBL: '016', HRKFT: '', ...(table === 'COSS' && { USPOB: '' }) /* the whole key, else a busy cost centre is read again and again */, ...key }, Object.fromEntries(Object.entries(add).map(([f, v]) => [f + pad(period, 3), v])));
}

// Withholding tax (TDS) on a vendor invoice or credit memo: the vendor item shrinks and a line to the TDS account is added.
// Which tax a vendor has is in LFBW, how it works in T059P, the rate in T059Z, the account in T030 key WIT.
// A reversal brings its WIT line along. Then the rows of the original document are copied with the opposite sign.
function withhold(ctx, doc, lines, kursf, t001) {
  const { db } = ctx, vendors = lines.filter(l => ['31', '21', '22', '32'].includes(l.bschl)); if ((doc.opening && !doc.withhold) || !vendors.length) return;
  const total = sum(vendors, l => l.wrbtr), gst = sum(doc.taxes || [], t => t.shkzg === vendors[0].shkzg ? -t.hwste : t.hwste) / kursf, given = lines.some(l => l.ktosl === 'WIT');
  for (const l of vendors) {
    if (doc.stblg || given) {
      const belnr = doc.stblg || l.rebzg, rows = belnr ? db.select('WITH_ITEM', { BUKRS: doc.bukrs, BELNR: belnr, GJAHR: doc.stblg ? doc.stjah : l.rebzj, WT_ACCO: l.lifnr }) : [];
      if (rows.length) { l.wt = rows.map(r => ({ ...r, AUGBL: '', AUGDT: '', ...Object.fromEntries(['WT_QSSHH', 'WT_QSSHB', 'WT_QSSHHC', 'WT_QSSHBC', 'WT_QBSHH', 'WT_QBSHB'].map(f => [f, -r[f]])) })); l.gross = r2(l.wrbtr + sum(rows, r => Math.abs(r.WT_QBSHB))); }
      continue;
    }
    const net = r2(l.wrbtr * (1 - gst / total)), before = l.wrbtr, sg = l.shkzg === 'S' ? 1 : -1;
    for (const v of db.select('LFBW', { LIFNR: l.lifnr, BUKRS: doc.bukrs, WT_SUBJCT: 'X' }, { order: 'WITHT' })) {
      const type = db.one('T059P', { LAND1: t001.LAND1, WITHT: v.WITHT }), rate = type && db.one('T059Z', { LAND1: type.LAND1, WITHT: v.WITHT, WT_WITHCD: v.WT_WITHCD });
      if (!rate || type.WT_POSTM !== '1' || !type.WT_DOPOST) ctx.error('F5', '035', `Withholding tax code ${v.WITHT} ${v.WT_WITHCD} is not defined for country ${type?.LAND1 || ''}; correct`); // only posting with the invoice is built
      const exempt = v.WT_EXRT && v.WT_EXDF <= doc.budat && doc.budat <= v.WT_EXDT ? v.WT_EXRT : 0, base = type.WT_BASE === '2' ? before : net, tax = r2(base * (rate.QPROZ || 100) * rate.QSATZ * (100 - exempt) / 1e6); if (!tax) continue;
      const local = r2(tax * kursf), acc = db.one('T030', { KTOPL: t001.KTOPL, KTOSL: 'WIT', KOMOK: '', BKLAS: '' }) || ctx.error('F5', '597', `Rules for act determination for transaction WIT in ch/acts ${t001.KTOPL} do not exist`), hkont = (sg < 0 && acc.KONTH) || acc.KONTS;
      const b = { h: sg * r2(base * kursf), b: sg * base }, t = { h: sg * local, b: sg * tax };
      (l.wt ||= []).push({ WITHT: v.WITHT, WT_WITHCD: v.WT_WITHCD, WT_QSSHH: b.h, WT_QSSHB: b.b, WT_QSSHHC: b.h, WT_QSSHBC: b.b, WT_QBSHH: t.h, WT_QBSHB: t.b, KOART: 'K', WT_ACCO: l.lifnr, HKONT: hkont, QSREC: v.QSREC, QSATZ: rate.QSATZ, WT_QSZRT: exempt, WT_WTEXMN: exempt ? v.WT_EXNR : '' });
      l.gross = before; l.wrbtr = r2(l.wrbtr - tax); l.dmbtr = r2(l.dmbtr - local);
      lines.push({ bschl: sg < 0 ? '50' : '40', shkzg: l.shkzg, koart: 'S', hkont, ktosl: 'WIT', wrbtr: tax, dmbtr: local, sgtxt: l.sgtxt, XAUTO: 'X' });
    }
  }
}

const only = (db, t, row) => { const f = db.table(t).byName, o = {}; for (const k in row) if (f[k]) o[k] = row[k]; return o; };
// Reads only the named fields of one row. The tables are wide, so this matters for speed.
const get = (db, t, w, ...fields) => db.select(t, w, { fields, limit: 1 })[0];
// Adds amounts to a totals row, or creates it.
function bump(db, table, key, add, extra) {
  const r = get(db, table, key, ...Object.keys(add)); if (!r) return db.insert(table, { ...key, ...extra, ...add });
  db.update(table, key, Object.fromEntries(Object.entries(add).map(([k, v]) => [k, r2(r[k] + v)])));
}
function totals(ctx, bukrs, b, gjahr, monat, local) {
  const { db } = ctx, sg = b.SHKZG === 'S' ? 1 : -1, P = PARTNER[b.KOART], year = P && { [P.field]: b[P.field], BUKRS: bukrs, GJAHR: gjahr };
  const side = totalSide(b), up = side === b.SHKZG ? 1 : -1, area = b.GSBER || '';
  bump(db, 'GLT0', { ...YEAR, BUKRS: bukrs, RYEAR: gjahr, RACCT: b.HKONT, RBUSA: area, RTCUR: b.PSWSL, DRCRK: side }, { ['TSL' + monat]: sg * b.PSWBT, ['HSL' + monat]: sg * b.DMBTR });
  if (P && b.UMSKZ) bump(db, P.special, { ...year, SHBKZ: b.UMSKZ }, { [side === 'S' ? 'SOLLL' : 'HABNL']: up * b.DMBTR });
  else if (P) bump(db, P.totals, year, { [`UM${monat}${side}`]: up * b.DMBTR, ...(b.XUMSW && { [`UM${monat}U`]: b.KOART === 'D' ? sg * b.DMBTR : -sg * b.DMBTR }) }, { ERDAT: ctx.date, USNAM: ctx.user });
  // A late posting into an old year also corrects opening balances that were already carried forward, as SAP does.
  for (let y = +gjahr + 1; y <= +fiscal(db, bukrs, ctx.date).gjahr; y++) {
    const next = String(y);
    if (db.select('GLT0', { ...YEAR, BUKRS: bukrs, RYEAR: next, HSLVT: { op: '<>', v: 0 } }, { limit: 1, fields: ['RACCT'] }).length) {
      const profit = b.GVTYP; opening(db, bukrs, next, area, profit ? retainedAccount(ctx, bukrs, b.GVTYP) : b.HKONT, profit ? local : b.PSWSL, sg * (profit ? b.DMBTR : b.PSWBT), sg * b.DMBTR);
    }
    if (!P) continue;
    if (b.UMSKZ) { if (db.select(P.special, { BUKRS: bukrs, GJAHR: next, SALDV: { op: '<>', v: 0 } }, { limit: 1, fields: [P.field] }).length) bump(db, P.special, { ...year, GJAHR: next, SHBKZ: b.UMSKZ }, { SALDV: sg * b.DMBTR }); }
    else if (db.select(P.totals, { BUKRS: bukrs, GJAHR: next, UMSAV: { op: '<>', v: 0 } }, { limit: 1, fields: [P.field] }).length) bump(db, P.totals, { ...year, GJAHR: next }, { UMSAV: sg * b.DMBTR }, { ERDAT: ctx.date, USNAM: ctx.user });
  }
}
// The opening balance of an account sits in one row, debit or credit, by its sign.
function opening(db, bukrs, ryear, rbusa, racct, rtcur, tsl, hsl) {
  const key = { ...YEAR, BUKRS: bukrs, RYEAR: ryear, RACCT: racct, RBUSA: rbusa, RTCUR: rtcur }, rows = db.select('GLT0', key);
  const t = r2(tsl + sum(rows, r => r.TSLVT)), h = r2(hsl + sum(rows, r => r.HSLVT)), side = h < 0 || (!h && t < 0) ? 'H' : 'S';
  for (const r of rows) if (r.DRCRK !== side && (r.TSLVT || r.HSLVT)) db.update('GLT0', { ...key, DRCRK: r.DRCRK }, { TSLVT: 0, HSLVT: 0 });
  if (rows.some(r => r.DRCRK === side)) db.update('GLT0', { ...key, DRCRK: side }, { TSLVT: t, HSLVT: h }); else if (t || h) db.insert('GLT0', { ...key, DRCRK: side, TSLVT: t, HSLVT: h });
}
// T030 transaction BIL: one retained earnings account per P&L statement account type (OB53).
export function retainedAccount(ctx, bukrs, gvtyp) {
  const { KTOPL } = ctx.db.one('T001', { BUKRS: bukrs }), rows = ctx.db.select('T030', { KTOPL, KTOSL: 'BIL' }), r = rows.find(x => x.KOMOK === gvtyp || x.BKLAS === gvtyp || x.BWMOD === gvtyp) || (rows.length === 1 && rows[0]);
  return (r && r.KONTS) || ctx.error('F5', '597', `Rules for act determination for transaction BIL in ch/acts ${KTOPL} do not exist`);
}

// Carries the balances of the year before into gjahr, each business area for itself. Balance sheet accounts keep their currency, profit and loss goes to retained earnings in local currency. Can be repeated.
export function carryForwardGl(ctx, bukrs, gjahr) {
  const { db } = ctx, t001 = db.one('T001', { BUKRS: bukrs }) || ctx.error('F5', '165', `Company code ${bukrs} is not defined`), prev = String(gjahr - 1), bal = new Map();
  for (const r of db.select('GLT0', { ...YEAR, BUKRS: bukrs, RYEAR: prev })) {
    const gv = db.one('SKA1', { KTOPL: t001.KTOPL, SAKNR: r.RACCT })?.GVTYP, k = r.RBUSA + '|' + (gv ? retainedAccount(ctx, bukrs, gv) + '|' + t001.WAERS : r.RACCT + '|' + r.RTCUR);
    const h = r.HSLVT + sum(MONTHS, m => r['HSL' + m]), t = gv ? h : r.TSLVT + sum(MONTHS, m => r['TSL' + m]), b = bal.get(k) || [0, 0]; bal.set(k, [b[0] + t, b[1] + h]);
  }
  db.update('GLT0', { ...YEAR, BUKRS: bukrs, RYEAR: gjahr }, { TSLVT: 0, HSLVT: 0 });
  for (const [k, [t, h]] of bal) opening(db, bukrs, gjahr, ...k.split('|'), r2(t), r2(h));
  return { from: prev, to: String(gjahr), accounts: bal.size };
}
// Vendors and customers, with their special G/L balances (F.07).
export function carryForwardVendors(ctx, bukrs, gjahr) {
  const { db } = ctx, prev = String(gjahr - 1), n = {};
  for (const P of Object.values(PARTNER)) {
    const rows = db.select(P.totals, { BUKRS: bukrs, GJAHR: prev }), sp = db.select(P.special, { BUKRS: bukrs, GJAHR: prev }), key = r => ({ [P.field]: r[P.field], BUKRS: bukrs, GJAHR: gjahr }); n[P.name.toLowerCase() + 's'] = rows.length;
    db.update(P.totals, { BUKRS: bukrs, GJAHR: gjahr }, { UMSAV: 0 }); db.update(P.special, { BUKRS: bukrs, GJAHR: gjahr }, { SALDV: 0 });
    for (const r of rows) { const b = r2(r.UMSAV + sum(MONTHS, m => r[`UM${m}S`] - r[`UM${m}H`])); if (b) bump(db, P.totals, key(r), { UMSAV: b }, { ERDAT: ctx.date, USNAM: ctx.user }); }
    for (const r of sp) { const b = r2(r.SALDV + r.SOLLL - r.HABNL); if (b) bump(db, P.special, { ...key(r), SHBKZ: r.SHBKZ }, { SALDV: b }); }
  }
  return { from: prev, to: String(gjahr), ...n };
}

// Rate for stored amounts from TCURR, type M, valid on the date. GDATU is stored inverted, so the smallest value from there on is the newest rate.
export function exchangeRate(ctx, from, to, date, optional) {
  const r = ctx.db.select('TCURR', { KURST: 'M', FCURR: from, TCURR: to, GDATU: { op: '>=', v: String(99999999 - Number(date)) } }, { order: 'GDATU', limit: 1 })[0];
  if (!r) return optional ? 0 : ctx.error('SG', '105', `Enter rate ${from} / ${to} rate type M for ${date} in the system settings`);
  return rate5(r.UKURS * (r.TFACT || 1) / (r.FFACT || 1) / factor(ctx.db, from) * factor(ctx.db, to));
}

// Balance of a G/L account at the end of the month of this date, from the totals (GLT0). Debit is plus. Older documents are archived, so line items alone do not give the balance.
export function balance(db, bukrs, hkont, date) {
  const { gjahr, monat } = fiscal(db, bukrs, date), months = +monat === 12 ? MONTHS : MONTHS.slice(0, +monat);
  return r2(sum(db.select('GLT0', { ...YEAR, BUKRS: bukrs, RYEAR: gjahr, RACCT: hkont }), g => g.HSLVT + sum(months, m => g['HSL' + m])));
}

// T001B: the period must lie in one of the open intervals for '+' (all accounts) and for the account type.
export function periodOpen(db, bukrs, koart, gjahr, monat) {
  const brg = get(db, 'T001', { BUKRS: bukrs }, 'OPVAR').OPVAR || bukrs, r = db.one('T001B', { RRCTY: '0', BUKRS: brg, MKOAR: koart }); if (!r) return koart !== '+';
  const x = gjahr + pad(monat, 3); return [1, 2, 3].some(i => r['FRYE' + i] !== '0000' && r['FRYE' + i] + r['FRPE' + i] <= x && x <= r['TOYE' + i] + r['TOPE' + i]);
}

// Reads one open item by its full key, taken from BSEG. No index on the document number is needed.
export function openItem(db, table, { bukrs, belnr, gjahr, buzei }) {
  const w = { BUKRS: bukrs, BELNR: belnr, GJAHR: gjahr, BUZEI: buzei }, b = db.select('BSEG', w, { fields: ['LIFNR', 'KUNNR', 'HKONT', 'ZUONR', 'AUGBL', 'UMSKS', 'UMSKZ'] })[0]; if (!b) return;
  const P = partnerOf(table); return db.one(table, { BUKRS: bukrs, ...(P ? { [P.field]: b[P.field], UMSKS: b.UMSKS, UMSKZ: b.UMSKZ } : { HKONT: b.HKONT }), AUGDT: '', AUGBL: '', ZUONR: b.ZUONR, GJAHR: gjahr, BELNR: belnr, BUZEI: buzei });
}
const rowKey = (db, t, r) => Object.fromEntries(db.table(t).keys.map(k => [k, r[k]]));

// Clearing, payment and dunning change a document without a change function: BKPF-UPDDT, not AEDAT.
export const updated = (ctx, r, but) => { if (r.BELNR !== but) ctx.db.update('BKPF', { BUKRS: r.BUKRS, BELNR: r.BELNR, GJAHR: r.GJAHR }, { UPDDT: ctx.date }); };
// Clears open items against each other. items: [{ table:'BSIK'|'BSID'|'BSIS', bukrs, belnr, gjahr, buzei }]. Moves them to BSAK, BSAD or BSAS. They must add up to zero.
export function clear(ctx, items, { augbl, augdt }) {
  const { db } = ctx, rows = items.map(i => ({ t: i.table, r: openItem(db, i.table, i) || ctx.error('F5', '189', `No changes saved - line item ${i.belnr} was cleared in the meantime`) }));
  for (const { t, r } of rows) if (t === 'BSIS' && !r.XOPVW) ctx.error('F5', '338', `Account ${r.HKONT} is invalid since no open item management`);
  const bal = r2(sum(rows, x => x.r.SHKZG === 'S' ? x.r.DMBTR : -x.r.DMBTR)); if (bal) ctx.error('F5', '263', 'The difference is too large for clearing');
  const set = { AUGBL: augbl, AUGDT: augdt, AUGGJ: fiscal(db, items[0].bukrs, augdt).gjahr };
  // A payment of a one-time customer gets the name and address of the invoice.
  const at = r => ({ BUKRS: r.BUKRS, BELNR: r.BELNR, GJAHR: r.GJAHR, BUZEI: r.BUZEI }), guest = rows.find(x => x.r.XCPDD === 'X'), name = guest && db.one('BSEC', at(guest.r)), named = {}; if (name) for (const { t, r } of rows) if (t === guest.t && r.XCPDD !== 'X' && r.KUNNR === guest.r.KUNNR && r.LIFNR === guest.r.LIFNR) { db.insert('BSEC', { ...name, ...at(r) }); r.XCPDD = named[r.BELNR + r.BUZEI] = 'X'; }
  for (const { t, r } of rows) { db.delete(t, rowKey(db, t, r)); db.insert(CLEARED[t], { ...r, ...set }); db.update('BSEG', at(r), { ...set, AUGCP: ctx.date, ...(named[r.BELNR + r.BUZEI] && { XCPDD: 'X' }) }); updated(ctx, r, augbl); if (r.QSSKZ) db.update('WITH_ITEM', { BUKRS: r.BUKRS, BELNR: r.BELNR, GJAHR: r.GJAHR, BUZEI: r.BUZEI }, { AUGBL: augbl, AUGDT: augdt }); }
  for (const f of hooks.cleared) f(ctx, rows.map(x => x.r), { bukrs: items[0].bukrs, augbl, auggj: set.AUGGJ, augdt });
  if (rows.some(x => x.t === 'BSID' && x.r.BSCHL === '15')) for (const { t, r } of rows) if (t === 'BSID' && r.SHKZG === 'S' && !r.UMSKZ) paymentHistory(db, r, augdt);
}
// How a customer pays (KNB4, if KNB1-XZVER is set): for each of the last 16 months with payments the amount and the average days late, with and without cash discount. The newest month comes first.
function paymentHistory(db, r, date) {
  const key = { KUNNR: r.KUNNR, BUKRS: r.BUKRS }; if (get(db, 'KNB1', key, 'XZVER')?.XZVER !== 'X') return;
  const row = db.one('KNB4', key), jah = date.slice(0, 4), mon = date.slice(4, 6), early = r.ZBD1P && date <= addDays(r.ZFBDT, +r.ZBD1T), days = daysBetween(addDays(r.ZFBDT, +r.ZBD3T || +r.ZBD2T || +r.ZBD1T), date), [amount, late] = early ? ['AGS01', 'VZS01'] : ['AGN01', 'VZN01'];
  if (!row) return db.insert('KNB4', { ...key, AUFZD: date, JAH01: jah, MON01: mon, [amount]: r.DMBTR, [late]: Math.max(-999, Math.min(999, days)), ANZ01: 1 });
  const set = {}; if (row.JAH01 + row.MON01 < jah + mon) { for (let i = 15; i; i--) for (const f of ['JAH', 'MON', 'AGS', 'VZS', 'AGN', 'VZN', 'ANZ']) if (+row[f + pad(i, 2)] || +row[f + pad(i + 1, 2)]) set[f + pad(i + 1, 2)] = row[f + pad(i, 2)]; for (const f of ['AGS01', 'VZS01', 'AGN01', 'VZN01', 'ANZ01']) row[f] = set[f] = 0; Object.assign(set, { JAH01: jah, MON01: mon }); }
  const all = r2(row[amount] + r.DMBTR); db.update('KNB4', key, { ...set, [amount]: all, [late]: Math.max(-999, Math.min(999, Math.round((row[late] * row[amount] + days * r.DMBTR) / all))), ANZ01: +row.ANZ01 + 1 });
}

// Changes texts, reference, terms or block of a posted document, with change documents (class BELEG) and in the index tables. MM uses it to release blocked invoices.
// where: { bukrs, belnr, gjahr, buzei? }. Without buzei the header is changed. set: SAP field names.
const LINE_FIELDS = ['ZLSPR', 'ZLSCH', 'ZFBDT', 'ZTERM', 'ZBD1T', 'ZBD2T', 'ZBD3T', 'ZBD1P', 'ZBD2P', 'SGTXT', 'ZUONR', 'HBKID', 'XREF1', 'XREF2', 'XREF3', 'MANSP', 'MADAT', 'MANST', 'MABER'], TEXTS = ['SGTXT', 'ZUONR', 'XREF1', 'XREF2', 'XREF3'];
export function changeDocument(ctx, { bukrs, belnr, gjahr, buzei }, set) {
  const { db } = ctx, id = { BUKRS: bukrs, BELNR: belnr, GJAHR: gjahr }, object = db.mandt + bukrs + belnr + gjahr, lines = db.select('BSEG', buzei ? { ...id, BUZEI: buzei } : id);
  if (!lines.length) ctx.error('F5A', '397', `Document ${belnr} ${bukrs} does not exist in fiscal year ${gjahr}`);
  for (const f in set) if (!(buzei ? LINE_FIELDS : ['XBLNR', 'BKTXT']).includes(f)) ctx.error('F5A', '078', 'Field content cannot be changed');
  if (buzei && lines[0].AUGBL && Object.keys(set).some(f => !TEXTS.includes(f))) ctx.error('F5', '189', `No changes saved - line item ${buzei} was cleared in the meantime`);
  if (buzei && !PARTNER[lines[0].KOART] && Object.keys(set).some(f => !TEXTS.includes(f))) ctx.error('F5A', '078', 'Field content cannot be changed');
  const found = lines.map(b => [b, PARTNER[b.KOART] ? PARTNER[b.KOART][b.AUGBL ? 'cleared' : 'open'] : b.XKRES || b.XOPVW ? (b.AUGBL ? 'BSAS' : 'BSIS') : null]).filter(x => x[1]);
  for (const [b, t] of found) {
    const part = only(db, t, set); if (!Object.keys(part).length) continue;
    db.update(t, { BUKRS: bukrs, ...(PARTNER[b.KOART] ? { [PARTNER[b.KOART].field]: b[PARTNER[b.KOART].field], UMSKS: b.UMSKS, UMSKZ: b.UMSKZ } : { HKONT: b.HKONT }), AUGDT: b.AUGDT, AUGBL: b.AUGBL, ZUONR: b.ZUONR, GJAHR: gjahr, BELNR: belnr, BUZEI: b.BUZEI }, part);
  }
  if (buzei) ctx.updateLogged('BELEG', object, 'BSEG', { ...id, BUZEI: buzei }, set); else ctx.updateLogged('BELEG', object, 'BKPF', id, set); // the change document sets BKPF-AEDAT
}

// Old documents were archived: per company the last day that is no longer complete in the line items. It is in the comment of the archive runs for accounting documents.
// The monthly totals stay after archiving. So before that day line items can only be less than the totals, and from the next day on everything must agree.
export function archived(db) {
  const out = new Map(); for (const r of db.select('ADMI_RUN', { OBJECT: 'FI_DOCUMNT' })) { const m = r.COMMENTS.match(/^(.*) to (\d\d)\.(\d\d)\.(\d{4})/); if (m) for (const b of m[1].match(/\b\d{4}\b/g) || []) if (m[4] + m[3] + m[2] > (out.get(b) || '')) out.set(b, m[4] + m[3] + m[2]); } return out;
}
// What an account had on the evening of that day, and how much of it is no longer in line items.
export function archivedBalance(db, bukrs, hkont) {
  const day = archived(db).get(bukrs); if (!day) return 0; const f = fiscal(db, bukrs, day), months = ['HSLVT', ...MONTHS.slice(0, +f.monat).map(m => 'HSL' + m)], lines = db.query(`SELECT SUM(CASE WHEN b."SHKZG"='S' THEN b."DMBTR" ELSE -b."DMBTR" END) v FROM "BSEG" b JOIN "BKPF" k ON k."MANDT"=b."MANDT" AND k."BUKRS"=b."BUKRS" AND k."BELNR"=b."BELNR" AND k."GJAHR"=b."GJAHR" WHERE b."BUKRS"=? AND b."HKONT"=? AND k."BSTAT"='' AND k."GJAHR"||k."MONAT"<=?`, bukrs, hkont, f.gjahr + f.monat)[0].v || 0;
  return r2(sum(db.select('GLT0', { ...YEAR, BUKRS: bukrs, RYEAR: f.gjahr, RACCT: hkont }), g => sum(months, m => g[m])) - lines);
}
