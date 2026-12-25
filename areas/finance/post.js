// Finance transactions beyond bills and payments: cross-company, customer invoices, down payments, clearing, parked, recurring and accrual documents, valuation, cheques, tax challans.
import { addDays, pad, r2, sum } from '../../core/util.js';
import { clear, clearingDoc, exchangeRate, hooks, MONTHS, openItem, parkedHeader, PARTNER, post, resetClearing, settleNoted, signed, specialDoc } from '../../modules/fi-post.js';
import { account, cheque, chequeMethod, companyCode, FB08, FB50, houseBank, invoice, itemOf, need, taxLines, taxSide, taxSum, terms } from '../../modules/fi.js';
const noDoc = (ctx, p) => ctx.error('F5A', '397', `Document ${p.belnr} ${p.bukrs} does not exist in fiscal year ${p.gjahr}`), plusMinus = r => r.SHKZG === 'S' ? 1 : -1, head = (ctx, p) => ctx.db.one('BKPF', { BUKRS: p.bukrs, BELNR: p.belnr, GJAHR: p.gjahr }) || noDoc(ctx, p);

// ---------- Cross-company ----------
// FB01: one entry whose lines may belong to several company codes. Each company gets its own document that balances through the accounts in T001U. The first company pays or bills for the others.
// { bukrs, budat, items: [{ bukrs?, hkont or lifnr or kunnr, shkzg, wrbtr, kostl, zuonr, sgtxt }] } -> { bvorg, documents }
export function FB01(ctx, p) {
  need(ctx, p, 'bukrs', 'budat', 'items');
  const { db } = ctx, lead = companyCode(ctx, p.bukrs), waers = p.waers || lead.WAERS, by = Map.groupBy(p.items, i => i.bukrs || p.bukrs), documents = [], line = i => i.lifnr ? { koart: 'K', bschl: i.shkzg === 'H' ? '31' : '21' } : i.kunnr ? { koart: 'D', bschl: i.shkzg === 'S' ? '01' : '11' } : { koart: 'S', bschl: i.shkzg === 'S' ? '40' : '50' };
  const others = [...by.keys()].filter(b => b !== p.bukrs), sets = new Map([[p.bukrs, (by.get(p.bukrs) || []).map(i => ({ ...i, ...line(i) }))]]);
  const between = (a, b, v) => { const u = db.one('T001U', { VBUKR: a, ABUKR: b, KOMOK: '' }) || ctx.error('F5', '123', `Define posting key for company code clearing ${a}, ${b}`), s = v > 0; return { koart: 'S', shkzg: s ? 'S' : 'H', bschl: s ? u.BSCHS || '40' : u.BSCHH || '50', hkont: s ? u.KONTS : u.KONTH, wrbtr: Math.abs(v), XAUTO: 'X', zuonr: (p.xblnr || '').slice(0, 16) || undefined, sgtxt: p.text, VBUND: companyCode(ctx, b).RCOMP }; };
  for (const b of others) {
    const its = by.get(b).map(i => ({ ...i, ...line(i) })), bal = r2(sum(its, i => i.shkzg === 'S' ? i.wrbtr : -i.wrbtr)); sets.set(b, its);
    if (bal) { its.push(between(b, p.bukrs, -bal)); sets.get(p.bukrs).push(between(p.bukrs, b, bal)); }
  }
  let bvorg = p.bvorg || others.length > 0;
  for (const [bukrs, its] of sets) {
    const d = post(ctx, { bukrs, blart: p.blart || 'SA', bldat: p.bldat || p.budat, budat: p.budat, waers, xblnr: p.xblnr, bktxt: p.text, bvorg: bvorg || undefined, lines: its.map(({ bukrs: _, vbund, ...i }) => ({ ...i, sgtxt: i.sgtxt || p.text, ...(vbund && { VBUND: vbund }) })) });
    if (bvorg === true) bvorg = d.belnr + d.bukrs + d.gjahr.slice(2); documents.push(d);
  }
  return { bvorg: bvorg || '', documents };
}
// FBU8: reverses all documents of a cross-company posting together.
function FBU8(ctx, p) {
  need(ctx, p, 'bvorg', 'stgrd'); const list = ctx.db.select('BKPF', { BVORG: p.bvorg }, { fields: ['BUKRS', 'BELNR', 'GJAHR'] }); if (!list.length) ctx.error('F5', '497', `Intercompany transaction ${p.bvorg} does not exist`);
  const lead = p.bvorg.slice(10, 14); list.sort((a, b) => (b.BUKRS === lead) - (a.BUKRS === lead)); let bvorg = true;
  return { documents: list.map(k => { const d = FB08(ctx, { bukrs: k.BUKRS, belnr: k.BELNR, gjahr: k.GJAHR, stgrd: p.stgrd, budat: p.budat, bvorg }); if (bvorg === true) bvorg = d.belnr + d.bukrs + d.gjahr.slice(2); return d; }), bvorg };
}

// ---------- Down payments ----------
const poOf = (ctx, p) => { if (!p.ebeln) return; const k = ctx.db.one('EKKO', { EBELN: p.ebeln }); if (!k) ctx.error('ME', '701', `Purchasing document ${p.ebeln} does not exist`); if (k.LIFNR !== p.lifnr) ctx.error('F5', '371', 'Purchasing document belongs to another supplier'); };
// F-47: asks for a down payment. Only a noted item, nothing is posted.
function F47(ctx, p) {
  need(ctx, p, 'bukrs', 'lifnr', 'budat', 'wrbtr'); poOf(ctx, p);
  return specialDoc(ctx, 'S', { bukrs: p.bukrs, blart: 'KA', bldat: p.bldat || p.budat, budat: p.budat, waers: p.waers, xblnr: p.xblnr, bktxt: p.text, lines: [{ koart: 'K', bschl: '39', shkzg: 'H', lifnr: p.lifnr, umskz: 'F', zumsk: p.zumsk || 'A', wrbtr: p.wrbtr, zfbdt: p.zfbdt || p.budat, sgtxt: p.text, ebeln: p.ebeln, ebelp: p.ebelp }] });
}
// F-48: pays a down payment, with or without a request. It stands on the account for down payments (special G/L A), apart from the vendor's normal balance.
function F48(ctx, p) {
  need(ctx, p, 'bukrs', 'lifnr', 'budat'); const { db } = ctx, req = p.request && (openItem(db, 'BSIK', { bukrs: p.bukrs, buzei: '001', ...p.request }) || ctx.error('F5', '189', `No changes saved - line item ${p.request.belnr} was cleared in the meantime`));
  if (req && (req.LIFNR !== p.lifnr || req.BSTAT !== 'S')) ctx.error('F5', '059', 'No items with the requested properties found'); if (!req) { need(ctx, p, 'wrbtr'); poOf(ctx, p); }
  const b = db.one('LFB1', { LIFNR: p.lifnr, BUKRS: p.bukrs }) || ctx.error('F5', '104', `Vendor ${p.lifnr} is not defined in company code ${p.bukrs}`), zlsch = p.zlsch || b.ZWELS?.[0] || '', bank = houseBank(ctx, p.bukrs, b.HBKID, zlsch), wrbtr = r2(p.wrbtr || req.WRBTR), line = req && db.one('BSEG', { BUKRS: p.bukrs, BELNR: req.BELNR, GJAHR: req.GJAHR, BUZEI: req.BUZEI }), sgtxt = p.text || req?.SGTXT;
  const d = post(ctx, { bukrs: p.bukrs, blart: 'KZ', bldat: p.budat, budat: p.budat, waers: p.waers || req?.WAERS, xblnr: p.xblnr || req?.XBLNR, bktxt: p.text, lines: [
    { bschl: '29', shkzg: 'S', koart: 'K', lifnr: p.lifnr, umskz: line?.ZUMSK || 'A', wrbtr, zfbdt: p.zfbdt || req?.ZFBDT || p.budat, ebeln: p.ebeln || line?.EBELN, ebelp: p.ebelp || line?.EBELP, zuonr: p.ebeln || line?.EBELN || undefined, sgtxt },
    { bschl: '50', shkzg: 'H', hkont: bank.out, wrbtr, zuonr: p.budat, HBKID: bank.HBKID, HKTID: bank.HKTID, VALUT: p.budat, sgtxt }] });
  if (req) settleNoted(ctx, 'BSIK', { bukrs: p.bukrs, belnr: req.BELNR, gjahr: req.GJAHR, buzei: req.BUZEI }, { augbl: d.belnr, augdt: p.budat });
  const chect = db.one('T042Z', { LAND1: companyCode(ctx, p.bukrs).LAND1, ZLSCH: zlsch })?.XSCHK ? cheque(ctx, { bukrs: p.bukrs, hbkid: bank.HBKID, hktid: bank.HKTID, belnr: d.belnr, gjahr: d.gjahr, lifnr: p.lifnr, waers: p.waers || req?.WAERS || companyCode(ctx, p.bukrs).WAERS, amount: wrbtr, budat: p.budat, hkont: bank.out }) : undefined;
  return { ...d, amount: wrbtr, ...(chect && { chect }) };
}
// F-54 and F-39: moves a down payment to the normal account, where it reduces the invoice. The next payment run pays the rest.
function settleDown(ctx, p, koart) {
  const P = PARTNER[koart], nr = p[P.given]; need(ctx, p, 'bukrs', P.given, 'budat', 'items', 'invoice');
  const items = p.items.map(i => { const r = openItem(ctx.db, P.open, { bukrs: p.bukrs, buzei: '001', ...i }); if (!r || r[P.field] !== nr || r.UMSKZ !== 'A') ctx.error('F5', '005', 'No down payments exist'); return r; });
  const inv = openItem(ctx.db, P.open, { bukrs: p.bukrs, buzei: '001', ...p.invoice }), side = koart === 'K' ? 'H' : 'S', back = side === 'H' ? 'S' : 'H'; if (!inv || inv[P.field] !== nr || inv.UMSKZ || inv.SHKZG !== side) ctx.error('F5', '170', 'No open items were found');
  if (items.some(i => i.WAERS !== inv.WAERS)) ctx.error('00', '398', 'Clear items of different currencies separately');
  const wrbtr = r2(sum(items, i => i.WRBTR)), dmbtr = r2(sum(items, i => i.DMBTR)); if (wrbtr > inv.WRBTR) ctx.error('F5', '263', 'The difference is too large for clearing');
  const d = post(ctx, { bukrs: p.bukrs, blart: koart === 'K' ? 'KA' : 'DA', bldat: p.budat, budat: p.budat, waers: inv.WAERS, kursf: Math.round(dmbtr / wrbtr * 1e5) / 1e5, xblnr: inv.XBLNR, bktxt: p.text, lines: [
    { bschl: koart === 'K' ? '39' : '09', shkzg: side, koart, [P.given]: nr, umskz: 'A', wrbtr, dmbtr, zuonr: items[0].ZUONR, sgtxt: p.text },
    { bschl: koart === 'K' ? '26' : '16', shkzg: back, koart, [P.given]: nr, wrbtr, dmbtr, zuonr: inv.ZUONR, zterm: inv.ZTERM, zfbdt: inv.ZFBDT, zbd1t: inv.ZBD1T, zbd2t: inv.ZBD2T, zbd3t: inv.ZBD3T, zbd1p: 0, rebzg: inv.BELNR, rebzj: inv.GJAHR, rebzz: inv.BUZEI, sgtxt: p.text }] });
  clear(ctx, [...items.map(i => itemOf(P.open, i)), { table: P.open, ...d, buzei: '001' }], { augbl: d.belnr, augdt: p.budat }); return { ...d, amount: wrbtr };
}
// F-29: a customer pays in advance.
function F29(ctx, p) {
  need(ctx, p, 'bukrs', 'kunnr', 'budat', 'wrbtr'); const hkont = p.hkont || houseBank(ctx, p.bukrs).bank;
  const own = { bschl: '19', shkzg: 'H', koart: 'D', kunnr: p.kunnr, umskz: 'A', wrbtr: p.wrbtr, zfbdt: p.budat, zuonr: p.zuonr, sgtxt: p.text };
  const d = post(ctx, { bukrs: p.bukrs, blart: 'DZ', bldat: p.bldat || p.budat, budat: p.budat, waers: p.waers, xblnr: p.xblnr, bktxt: p.text, lines: [{ bschl: '40', shkzg: 'S', hkont, wrbtr: p.wrbtr, VALUT: p.budat, sgtxt: p.text }, own] });
  return d;
}

// ---------- Post with clearing: F-51, F-04, F-03 and the work on bank statements ----------
// items: open items of any account { table, belnr, gjahr, buzei }. lines: what is posted besides { hkont, shkzg, wrbtr, kostl, sgtxt }. Together they must be zero.
export function clearing(ctx, p) {
  need(ctx, p, 'bukrs', 'budat', 'items'); const { db } = ctx, { WAERS: local } = companyCode(ctx, p.bukrs), t = db.select('T041A', { AUGLV: p.auglv || 'UMBUCHNG' })[0];
  const rows = p.items.map(i => ({ table: i.table, r: openItem(db, i.table, { bukrs: p.bukrs, belnr: i.belnr, gjahr: i.gjahr, buzei: i.buzei || '001' }) || ctx.error('F5', '189', `No changes saved - line item ${i.belnr} was cleared in the meantime`) }));
  for (const { r } of rows) { if (r.BSTAT === 'S') ctx.error('F5', '170', 'No open items were found'); if (r.BUDAT > p.budat) ctx.error('F5', '362', `Posting date must not be smaller than ${r.BUDAT}`); }
  for (const x of rows) if (x.table === 'BSIS' && x.r.WAERS !== local && db.one('SKB1', { BUKRS: p.bukrs, SAKNR: x.r.HKONT })?.XSALH) x.r = { ...x.r, WAERS: local, WRBTR: x.r.DMBTR }; // the account is kept in local currency only
  const waers = rows[0].r.WAERS; if (rows.some(x => x.r.WAERS !== waers)) ctx.error('00', '398', 'Clear items of different currencies separately');
  const groups = Map.groupBy(rows, x => [x.table, x.r.LIFNR || x.r.KUNNR || x.r.HKONT, x.r.UMSKZ || ''].join('|')), lines = [], list = rows.map(x => itemOf(x.table, x.r));
  if (!p.lines?.length && [...groups.values()].every(g => !r2(sum(g, x => plusMinus(x.r) * x.r.DMBTR)) && !r2(sum(g, x => plusMinus(x.r) * x.r.WRBTR)))) { const d = clearingDoc(ctx, { bukrs: p.bukrs, budat: p.budat }); clear(ctx, list, { augbl: d.belnr, augdt: p.budat }); return d; }
  for (const g of groups.values()) {
    const { table, r } = g[0], w = r2(sum(g, x => plusMinus(x.r) * x.r.WRBTR)), l = r2(sum(g, x => plusMinus(x.r) * x.r.DMBTR)); if (!w && !l) continue; if (w * l < 0) ctx.error('F5', '263', 'The difference is too large for clearing');
    const s = (w || l) < 0, k = KEY[table], bschl = k ? t[k[(r.UMSKZ ? 2 : 0) + (s ? 0 : 1)]] : s ? '40' : '50';
    lines.push({ bschl, shkzg: s ? 'S' : 'H', koart: k ? (table === 'BSIK' ? 'K' : 'D') : 'S', ...(k ? { lifnr: r.LIFNR || undefined, kunnr: r.KUNNR || undefined, umskz: r.UMSKZ || undefined } : { hkont: r.HKONT }), wrbtr: Math.abs(w), dmbtr: Math.abs(l), zuonr: r.ZUONR, sgtxt: p.text, own: table, ...(!k && p.valut && { VALUT: p.valut }) });
  }
  const rate = waers === local ? 1 : p.kursf || exchangeRate(ctx, waers, local, p.budat); for (const x of p.lines || []) { const { vbund, valut, ...i } = x; lines.push({ koart: 'S', bschl: i.shkzg === 'S' ? '40' : '50', sgtxt: p.text, ...i, dmbtr: i.dmbtr ?? r2(i.wrbtr * rate), ...(vbund && { VBUND: vbund }), ...(valut && { VALUT: valut }) }); }
  const open = r2(sum(lines, l => l.shkzg === 'S' ? l.wrbtr : -l.wrbtr)); if (open) ctx.error('F5', '263', 'The difference is too large for clearing');
  const kdf = r2(sum(lines, signed)); if (kdf) lines.push({ koart: 'S', bschl: kdf > 0 ? '50' : '40', shkzg: kdf > 0 ? 'H' : 'S', hkont: account(ctx, p.bukrs, 'KDF', kdf > 0 ? 'H' : 'S'), ktosl: 'KDF', wrbtr: 0, dmbtr: Math.abs(kdf), XAUTO: 'X', sgtxt: p.text });
  const d = post(ctx, { bukrs: p.bukrs, blart: p.blart || 'AB', bldat: p.bldat || p.budat, budat: p.budat, waers, kursf: rate, xblnr: p.xblnr, bktxt: p.text, lines: lines.map(({ own, ...l }) => l) });
  clear(ctx, [...list, ...lines.flatMap((l, i) => l.own ? [{ table: l.own, ...d, buzei: pad(i + 1, 3) }] : [])], { augbl: d.belnr, augdt: p.budat }); return d;
}
const KEY = { BSIK: ['BSKSO', 'BSKHA', 'BSKSS', 'BSKHS'], BSID: ['BSDSO', 'BSDHA', 'BSDSS', 'BSDHS'] }; // T041A: normal debit and credit, special G/L debit and credit

// ---------- Parked, recurring and accrual documents ----------
// FV60 and FBV1: saves a document without posting it. It gets its number now, the totals stay as they are.
function park(ctx, p) {
  need(ctx, p, 'bukrs', 'budat', 'items'); const { db } = ctx, vendor = !!p.lifnr, bldat = p.bldat || p.budat, blart = p.blart || (vendor ? 'KR' : 'SA'), b = vendor && (db.one('LFB1', { LIFNR: p.lifnr, BUKRS: p.bukrs }) || ctx.error('F5', '104', `Vendor ${p.lifnr} is not defined in company code ${p.bukrs}`));
  const h = parkedHeader(ctx, { bukrs: p.bukrs, blart, bldat, budat: p.budat, waers: p.waers, xblnr: p.xblnr, bktxt: p.text || p.bktxt }), key = { AUSBK: p.bukrs, BELNR: h.belnr, GJAHR: h.gjahr }, rate = +h.kursf || 1, kokrs = db.one('TKA02', { BUKRS: p.bukrs })?.KOKRS;
  const base = new Map(); for (const i of p.items) if (i.mwskz) base.set(i.mwskz, r2((base.get(i.mwskz) || 0) + i.wrbtr)); const tax = vendor ? taxSum([...base].flatMap(([k, v]) => taxLines(ctx, p.bukrs, k, v, p.budat))) : 0;
  db.insert('VBKPF', { AUSBK: p.bukrs, BUKRS: p.bukrs, BELNR: h.belnr, GJAHR: h.gjahr, BSTAT: 'V', BLART: blart, BLDAT: bldat, BUDAT: p.budat, MONAT: h.monat, WWERT: p.budat, CPUDT: ctx.date, CPUTM: ctx.time, USNAM: ctx.user, TCODE: ctx.tcode, XBLNR: (p.xblnr || '').slice(0, 16), BKTXT: (p.text || p.bktxt || '').slice(0, 25), WAERS: h.waers, HWAER: h.hwaer, KURSF: h.kursf, XMWST: tax ? 'X' : '', AWTYP: 'BKPF', AWKEY: h.belnr + p.bukrs + h.gjahr });
  if (vendor) { const gross = r2(sum(p.items, i => i.wrbtr) + tax), t = terms(ctx, p.zterm ?? b.ZTERM, { bldat, budat: p.budat }); db.insert('VBSEGK', { ...key, BZKEY: '001', BUKRS: p.bukrs, BUZEI: '001', BSCHL: '31', SHKZG: 'H', HKONT: b.AKONT, LIFNR: p.lifnr, WRBTR: gross, DMBTR: r2(gross * rate), WMWST: tax, MWSTS: r2(tax * rate), MWSKZ: base.size === 1 ? [...base.keys()][0] : '', ZTERM: t.zterm, ZFBDT: t.zfbdt, ZBD1T: t.zbd1t || 0, ZBD1P: t.zbd1p || 0, ZBD2T: t.zbd2t || 0, SGTXT: (p.text || p.bktxt || '').slice(0, 50) }); }
  p.items.forEach((i, n) => { const s = vendor ? 'S' : i.shkzg, z = pad(n + 1 + vendor, 3); db.insert('VBSEGS', { ...key, BZKEY: z, BUKRS: p.bukrs, BUZEI: z, BSCHL: s === 'S' ? '40' : '50', SHKZG: s, SAKNR: i.hkont, WRBTR: r2(i.wrbtr), DMBTR: r2(i.wrbtr * rate), MWSKZ: i.mwskz, KOSTL: i.kostl, KOKRS: i.kostl ? kokrs : '', ZUONR: i.zuonr, SGTXT: (i.sgtxt || p.text || p.bktxt || '').slice(0, 50) }); });
  for (const f of hooks.parked) f(ctx, key); return { bukrs: h.bukrs, belnr: h.belnr, gjahr: h.gjahr };
}
// FBV0: posts a parked document under the number it has. The parked copy goes away.
function FBV0(ctx, p) {
  need(ctx, p, 'bukrs', 'belnr', 'gjahr'); const { db } = ctx, key = { AUSBK: p.bukrs, BELNR: p.belnr, GJAHR: p.gjahr }, h = db.one('VBKPF', { ...key, BUKRS: p.bukrs }) || ctx.error('FP', '076', `Parked document ${p.belnr} ${p.bukrs} ${p.gjahr} does not exist`), [k] = db.select('VBSEGK', key), s = db.select('VBSEGS', key, { order: 'BZKEY' }), budat = p.budat || h.BUDAT;
  for (const f of hooks.unpark) f(ctx, h); if (ctx.fiscal(p.bukrs, budat).gjahr !== p.gjahr) ctx.error('FP', '003', 'Document date and posting date are in different fiscal years');
  const common = { bukrs: p.bukrs, blart: h.BLART, bldat: h.BLDAT, budat, waers: h.WAERS, xblnr: h.XBLNR, parked: { belnr: p.belnr }, items: s.map(i => ({ hkont: i.SAKNR, shkzg: i.SHKZG, wrbtr: i.WRBTR, mwskz: i.MWSKZ || undefined, kostl: i.KOSTL || undefined, zuonr: i.ZUONR || undefined, sgtxt: i.SGTXT })) };
  const d = k ? invoice(ctx, { ...common, lifnr: k.LIFNR, zterm: k.ZTERM, bktxt: h.BKTXT, sgtxt: k.SGTXT }) : FB50(ctx, { ...common, text: h.BKTXT }); for (const t of ['VBKPF', 'VBSEGK', 'VBSEGS']) db.delete(t, key); for (const f of hooks.parkedEnd) f(ctx, key, 'POSTED'); return d;
}
// FBD1: a template that F.14 posts again and again. every: months between two postings, day: day of the month.
function FBD1(ctx, p) {
  need(ctx, p, 'bukrs', 'first', 'last', 'items'); const vendor = !!p.lifnr, base = new Map(); for (const i of p.items) if (i.mwskz) base.set(i.mwskz, r2((base.get(i.mwskz) || 0) + i.wrbtr)); if (p.first > p.last) ctx.error('F5', '315', 'Last run is before the first run; correct');
  const tax = vendor ? [...base].flatMap(([k, v]) => taxLines(ctx, p.bukrs, k, v, p.first)) : [], lines = [...p.items.map(i => ({ koart: 'S', shkzg: vendor ? 'S' : i.shkzg, ...i })), ...tax.map(t => ({ koart: 'S', shkzg: taxSide(t, 'S'), hkont: t.hkont, ktosl: t.ktosl, wrbtr: t.hwste, mwskz: t.mwskz, tax: true }))].map(l => ({ ...l, bschl: l.shkzg === 'S' ? '40' : '50', sgtxt: l.sgtxt || p.text }));
  if (vendor) lines.unshift({ koart: 'K', bschl: '31', shkzg: 'H', lifnr: p.lifnr, wrbtr: r2(sum(lines, l => l.shkzg === 'S' ? l.wrbtr : -l.wrbtr)), zterm: p.zterm ?? ctx.db.one('LFB1', { LIFNR: p.lifnr, BUKRS: p.bukrs })?.ZTERM, sgtxt: p.text, mwskz: base.size === 1 ? [...base.keys()][0] : '' });
  else { const o = r2(sum(lines, l => l.shkzg === 'S' ? l.wrbtr : -l.wrbtr)); if (o) ctx.error('F5', '702', 'Balance in transaction currency'); }
  const d = specialDoc(ctx, 'D', { bukrs: p.bukrs, blart: vendor ? 'KR' : 'SA', bldat: p.budat || ctx.date, budat: p.budat || ctx.date, waers: p.waers, xblnr: p.xblnr, bktxt: p.text, lines });
  ctx.db.insert('BKDF', { BUKRS: d.bukrs, BELNR: d.belnr, GJAHR: d.gjahr, DBMON: pad(p.every || 1, 2), DBTAG: pad(p.day || +p.first.slice(6), 2), DBBDT: p.first, DBATR: p.first, DBEDT: p.last, DBZHL: 0 }); return d;
}
const nextRun = (date, months, day) => { const m = +date.slice(0, 4) * 12 + +date.slice(4, 6) - 1 + months, ym = `${Math.floor(m / 12)}${pad(m % 12 + 1, 2)}`, end = +addDays(`${Math.floor((m + 1) / 12)}${pad((m + 1) % 12 + 1, 2)}01`, -1).slice(6); return ym + pad(Math.min(day, end), 2); };
// F.14 finds the templates that are due. Each one is posted by FBD5, as from SAP's batch input session. One that fails stays due.
function F14(ctx, p) {
  need(ctx, p, 'bukrs', 'to'); const posted = [], failed = [];
  for (const bukrs of [p.bukrs].flat()) for (const k of ctx.db.select('BKDF', { BUKRS: bukrs, XDELT: '', DBATR: { op: '<=', v: p.to } }, { order: 'GJAHR, BELNR' })) {
    if (k.DBATR > k.DBEDT || (p.from && k.DBATR < p.from)) continue; const r = ctx.sys.run('FBD5', ctx, { bukrs, belnr: k.BELNR, gjahr: k.GJAHR });
    if (r.ok) posted.push(r.result); else failed.push({ bukrs, belnr: k.BELNR, message: r.message });
  }
  return { posted, failed };
}
function FBD5(ctx, p) {
  const { db } = ctx, id = { BUKRS: p.bukrs, BELNR: p.belnr, GJAHR: p.gjahr }, k = db.one('BKDF', id) || noDoc(ctx, p), h = head(ctx, p), all = db.select('BSEG', id, { order: 'BUZEI' }), v = all.find(l => l.KOART === 'K'), date = k.DBATR; if (k.XDELT || date > k.DBEDT) ctx.error('F5', '317', 'Next run is after the last run; correct');
  const common = { bukrs: p.bukrs, blart: h.BLART, bldat: date, budat: date, waers: h.WAERS, xblnr: h.XBLNR, dbblg: p.belnr, grpid: 'SAPF120', items: all.filter(l => l !== v && l.BUZID !== 'T').map(l => ({ hkont: l.HKONT, shkzg: l.SHKZG, wrbtr: l.WRBTR, kostl: l.KOSTL || undefined, mwskz: l.MWSKZ || undefined, sgtxt: l.SGTXT })) };
  const d = v ? invoice(ctx, { ...common, lifnr: v.LIFNR, zterm: v.ZTERM, bktxt: h.BKTXT, sgtxt: v.SGTXT }) : FB50(ctx, { ...common, text: h.BKTXT });
  db.update('BKDF', id, { DBATR: nextRun(date, +k.DBMON, +k.DBTAG), DBZHL: +k.DBZHL + 1 }); return d;
}
// F.80 reverses many documents, F.81 those entered with a reversal date. One that cannot be reversed does not stop the others.
const many = (ctx, list) => { const reversed = [], failed = []; for (const p of list) { const r = ctx.sys.run('FB08', ctx, p); if (r.ok) reversed.push(r.result); else failed.push({ ...p, message: r.message }); } return { reversed, failed }; };
const F80 = (ctx, p) => (need(ctx, p, 'bukrs', 'documents', 'stgrd'), many(ctx, p.documents.map(d => ({ ...d, bukrs: p.bukrs, stgrd: p.stgrd, budat: p.budat }))));
const FBS1 = (ctx, p) => { need(ctx, p, 'stodt'); if (p.stodt <= p.budat) ctx.error('F5', '601', 'Reversal date is before posting date'); return FB50(ctx, { stgrd: '05', ...p }); };
const F81 = (ctx, p) => (need(ctx, p, 'bukrs', 'to'), many(ctx, ctx.db.select('BKPF', { BUKRS: p.bukrs, STODT: { op: '>', v: '00000000' }, STBLG: '' }, { order: 'GJAHR, BELNR', fields: ['BUKRS', 'BELNR', 'GJAHR', 'STODT', 'STGRD', 'BSTAT'] }).filter(h => h.STODT && h.STODT <= p.to && !h.BSTAT).map(h => ({ bukrs: h.BUKRS, belnr: h.BELNR, gjahr: h.GJAHR, budat: h.STODT, stgrd: h.STGRD || '05' }))));

// ---------- Closing work ----------
// F.05: values open items in foreign currency at the rate of the key date. The difference stands on adjustment accounts and is taken back the next day. BSBW keeps the value per item.
function F05(ctx, p) {
  need(ctx, p, 'bukrs', 'date'); const { db } = ctx, { WAERS: local, KTOPL } = companyCode(ctx, p.bukrs), back = p.back || addDays(p.date, 1), rows = [], documents = [];
  for (const P of Object.values(PARTNER)) for (const t of [P.open, P.cleared]) rows.push(...db.select(t, { BUKRS: p.bukrs, WAERS: { op: '<>', v: local }, BUDAT: { op: '<=', v: p.date }, ...(t === P.cleared && { AUGDT: { op: '>', v: p.date } }) }, { fields: [P.field, 'BELNR', 'GJAHR', 'BUZEI', 'BSTAT', 'WAERS', 'SHKZG', 'WRBTR', 'DMBTR', 'HKONT'] }).filter(r => r.BSTAT !== 'S'));
  for (const [waers, list] of Map.groupBy(rows, r => r.WAERS)) {
    const rate = exchangeRate(ctx, waers, local, p.date), acc = new Map();
    for (const r of list) { const d = r2(plusMinus(r) * (r2(r.WRBTR * rate) - r.DMBTR)); if (d) acc.set(r.HKONT + (d > 0 ? '+' : '-'), r2((acc.get(r.HKONT + (d > 0 ? '+' : '-')) || 0) + d)); const k = { BUKRS: p.bukrs, BELNR: r.BELNR, GJAHR: r.GJAHR, BUZEI: r.BUZEI, CURTP: '10', BWBER: '', METHD: '1' }, v = { DATUM: p.date, BWSHB: r2(plusMinus(r) * r2(r.WRBTR * rate)), KUNNR: r.LIFNR || r.KUNNR, KOART: r.LIFNR ? 'K' : 'D' }; if (!db.update('BSBW', k, v)) db.insert('BSBW', { ...k, ...v }); }
    const lines = [...acc].flatMap(([k, d]) => { const a = db.one('T030H', { KTOPL, HKONT: k.slice(0, 10), WAERS: '', CURTP: '' }) || ctx.error('FR', '005', `Account determination for transaction KDB is missing for account ${k.slice(0, 10)}`), v = { wrbtr: 0, dmbtr: Math.abs(d), sgtxt: `Valuation on ${p.date}` }; return d > 0 ? [{ ...v, shkzg: 'S', hkont: a.LKORR }, { ...v, shkzg: 'H', hkont: a.LHBEW }] : [{ ...v, shkzg: 'S', hkont: a.LSBEW }, { ...v, shkzg: 'H', hkont: a.LKORR }]; });
    if (!lines.length) continue;
    for (const [budat, turn, bktxt] of [[p.date, false, 'FC valuation'], [back, true, 'Reversal FC valuation']]) documents.push(post(ctx, { bukrs: p.bukrs, blart: 'SA', bldat: p.date, budat, waers, kursf: rate, tcode: 'FBB1', grpid: 'SAPF100', bktxt, lines: turn ? lines.map(l => ({ ...l, shkzg: l.shkzg === 'S' ? 'H' : 'S' })) : lines }));
  }
  return { items: rows.length, documents };
}
// F.19: shows goods received without invoice and invoices without goods as their own items in the balance sheet, for one day.
function F19(ctx, p) {
  need(ctx, p, 'bukrs', 'date'); const { db } = ctx, { KTOPL } = companyCode(ctx, p.bukrs), hkont = account(ctx, p.bukrs, 'WRX'), by = new Map(), sums = { GNB: 0, BNG: 0 };
  for (const r of db.select('BSIS', { BUKRS: p.bukrs, HKONT: hkont, BUDAT: { op: '<=', v: p.date } }, { fields: ['ZUONR', 'SHKZG', 'DMBTR'] })) by.set(r.ZUONR, (by.get(r.ZUONR) || 0) + plusMinus(r) * r.DMBTR);
  for (const v of by.values()) sums[v < 0 ? 'GNB' : 'BNG'] += v; const lines = [];
  for (const [k, v] of Object.entries(sums)) { const w = Math.abs(r2(v)); if (!w) continue; const a = db.one('T030', { KTOPL, KTOSL: k, KOMOK: '', BKLAS: '', BWMOD: '' }) || ctx.error('F5', '597', `Rules for act determination for transaction ${k} in ch/acts ${KTOPL} do not exist`); lines.push({ shkzg: k === 'GNB' ? 'S' : 'H', hkont: a.KONTS, wrbtr: w }, { shkzg: k === 'GNB' ? 'H' : 'S', hkont: a.KONTH, wrbtr: w }); }
  if (!lines.length) return { documents: [] };
  return { ...sums, documents: [[p.date, false], [p.back || addDays(p.date, 1), true]].map(([budat, turn]) => post(ctx, { bukrs: p.bukrs, blart: 'SA', bldat: p.date, budat, bktxt: turn ? 'Reversal GR/IR analysis' : 'GR/IR analysis', lines: lines.map(l => ({ ...l, sgtxt: `GR/IR on ${p.date}`, shkzg: turn ? (l.shkzg === 'S' ? 'H' : 'S') : l.shkzg })) })) };
}

// ---------- Cheques and returned payments ----------
// FBZ5 prints a cheque for a payment that is posted already, FCH5 enters one written by hand.
function chequeFor(ctx, p, manual) {
  need(ctx, p, 'bukrs', 'belnr', 'gjahr'); const { db } = ctx, h = head(ctx, p), lines = db.select('BSEG', { BUKRS: p.bukrs, BELNR: p.belnr, GJAHR: p.gjahr }), v = lines.find(l => l.KOART === 'K' && l.SHKZG === 'S'), b = lines.find(l => l.KOART === 'S' && l.SHKZG === 'H' && l.HBKID); if (!v || !b || h.STBLG) ctx.error('FS', '565', `Document ${p.belnr} is not a payment document`);
  if (db.select('PAYR', { ZBUKR: p.bukrs, HBKID: b.HBKID, HKTID: b.HKTID, VBLNR: p.belnr, GJAHR: p.gjahr }).some(x => !x.VOIDR || !+x.VOIDR)) ctx.error('FS', '551', `Document ${p.bukrs} ${p.belnr} ${p.gjahr} already exists in the check file`); if (manual) need(ctx, p, 'chect');
  return { chect: cheque(ctx, { bukrs: p.bukrs, hbkid: b.HBKID, hktid: b.HKTID, belnr: p.belnr, gjahr: p.gjahr, lifnr: v.LIFNR, waers: h.WAERS, amount: b.WRBTR, budat: h.BUDAT, hkont: b.HKONT, manual, chect: p.chect }) };
}
const chequeRow = (ctx, p) => { need(ctx, p, 'bukrs', 'chect'); const bank = p.hbkid ? { HBKID: p.hbkid, HKTID: p.hktid } : houseBank(ctx, p.bukrs), key = { ZBUKR: p.bukrs, HBKID: bank.HBKID, HKTID: bank.HKTID, RZAWE: chequeMethod(ctx.db, p.bukrs), CHECT: p.chect }, row = ctx.db.one('PAYR', key) || ctx.error('FS', '641', `Check the entered check number ${p.chect}`); return { key, row }; };
// FCH9 marks a cheque as void: lost, misprinted, stopped. FCH8 also takes the payment back, so the invoice is open again.
function FCH9(ctx, p) { const { key, row } = chequeRow(ctx, p); if (row.XBANC) ctx.error('FS', '584', 'Cashed checks cannot be processed'); if (+row.VOIDR) ctx.error('FS', '585', 'Voided checks cannot be processed'); ctx.db.update('PAYR', key, { VOIDR: p.voidr || '02', VOIDD: ctx.date, VOIDU: ctx.user }); return { chect: p.chect }; }
function FCH8(ctx, p) { const { row } = chequeRow(ctx, p); FCH9(ctx, p); return FBRA(ctx, { bukrs: p.bukrs, augbl: row.VBLNR, gjahr: row.GJAHR, stgrd: p.stgrd || '01', budat: p.budat || ctx.date }); }
// FBRA takes a clearing back. With a reason the clearing document is reversed as well.
function FBRA(ctx, p) { need(ctx, p, 'bukrs', 'augbl', 'gjahr'); const r = resetClearing(ctx, p); return p.stgrd ? { ...r, reversal: FB08(ctx, { bukrs: p.bukrs, belnr: p.augbl, gjahr: p.gjahr, stgrd: p.stgrd, budat: p.budat }) } : r; }
// The cheque went through at the bank: from cheques issued to the bank account, and marked as cashed.
export function cashed(ctx, { bukrs, chect, hbkid, hktid, date, budat, bank, xblnr }) {
  const { key, row } = chequeRow(ctx, { bukrs, chect, hbkid, hktid }); if (row.XBANC) ctx.error('FS', '584', 'Cashed checks cannot be processed'); if (+row.VOIDR) ctx.error('FS', '585', 'Voided checks cannot be processed');
  const b = ctx.db.select('BSEG', { BUKRS: bukrs, BELNR: row.VBLNR, GJAHR: row.GJAHR, HKONT: row.UBHKT }, { fields: ['BUZEI', 'WRBTR', 'AUGBL'] })[0]; if (!b || b.AUGBL) ctx.error('F5', '189', `No changes saved - line item ${chect} was cleared in the meantime`);
  const d = clearing(ctx, { bukrs, budat, blart: 'SA', xblnr, valut: date, text: `Check ${chect}`, items: [{ table: 'BSIS', belnr: row.VBLNR, gjahr: row.GJAHR, buzei: b.BUZEI }], lines: [{ hkont: bank, shkzg: 'H', wrbtr: b.WRBTR, valut: date }] }); ctx.db.update('PAYR', key, { XBANC: 'X', BANCD: date }); return { ...d, amount: b.WRBTR };
}
function FCHR(ctx, p) { need(ctx, p, 'bukrs', 'budat', 'cheques'); const h = houseBank(ctx, p.bukrs); return { documents: p.cheques.map(x => cashed(ctx, { bukrs: p.bukrs, chect: x.chect, date: x.date || p.budat, budat: p.budat, bank: h.bank, xblnr: p.xblnr })) }; }

// ---------- Cash journal ----------
// FBCJ: money from the bank into the cash box (receipt: true), or an expense paid in cash. The transaction number is a line of TCJ_TRANSACTIONS and brings the account. The box can never be negative.
function FBCJ(ctx, p) {
  need(ctx, p, 'bukrs', 'cajo', 'budat', 'transaction', 'amount'); const { db } = ctx, j = db.one('TCJ_C_JOURNALS', { COMP_CODE: p.bukrs, CAJO_NUMBER: p.cajo }) || ctx.error('F5A', '011', `Cash journal ${p.cajo} does not exist in company code ${p.bukrs}`), t = db.one('TCJ_TRANSACTIONS', { COMP_CODE: p.bukrs, TRANSACT_NUMBER: p.transaction }) || ctx.error('F5A', '333', `Create business transaction ${p.transaction} in Customizing for cash journal`), inn = t.TRANSACT_TYPE === 'C', gjahr = ctx.fiscal(p.bukrs, p.budat).gjahr, wrbtr = r2(p.amount);
  const box = db.select('GLT0', { BUKRS: p.bukrs, RYEAR: gjahr, RACCT: j.GL_ACCOUNT }), rest = r2(sum(box, g => sum(['HSLVT', ...MONTHS.map(m => 'HSL' + m)], f => g[f])) + (inn ? wrbtr : -wrbtr)); if (rest < 0) ctx.error('F5A', '055', 'Payment amount is larger than cash on hand. Change amount');
  const nr = ctx.number('CAJO_DOC2', '01', { sub: p.bukrs }), key = { COMP_CODE: p.bukrs, CAJO_NUMBER: p.cajo, FISC_YEAR: gjahr, POSTING_NUMBER: nr }, sgtxt = (p.text || '').slice(0, 50), kokrs = p.kostl && db.one('TKA02', { BUKRS: p.bukrs })?.KOKRS;
  db.insert('TCJ_DOCUMENTS', { ...key, CURRENCY: j.CURRENCY, [inn ? 'H_RECEIPTS' : 'H_PAYMENTS']: wrbtr, H_NET_AMOUNT: wrbtr, BP_NAME: p.name || '', DOCUMENT_DATE: p.bldat || p.budat, DOCUMENT_NUMBER: p.xblnr || '', POSTING_DATE: p.budat, DOCUMENT_STATUS: 'P', ACCOUNTANT: ctx.user, D_POSTING_NUMB: nr, TEXT1: sgtxt });
  db.insert('TCJ_POSITIONS', { ...key, POSITION_NUMBER: '001', TRANSACT_NUMBER: p.transaction, TRANSACT_TYPE: t.TRANSACT_TYPE, POSTING_DATE: p.budat, CURRENCY: j.CURRENCY, [inn ? 'P_RECEIPTS' : 'P_PAYMENTS']: wrbtr, P_NET_AMOUNT: wrbtr, TAX_CODE: inn ? '' : t.TAX_CODE, GL_ACCOUNT: t.GL_ACCOUNT, POSITION_TEXT: sgtxt, KOKRS: kokrs || '', KOSTL: p.kostl || '' });
  return { ...post(ctx, { bukrs: p.bukrs, blart: j.DOC_TYPE_SK, bldat: p.bldat || p.budat, budat: p.budat, xblnr: p.xblnr || nr, bktxt: 'Cash journal ' + p.cajo, lines: [{ shkzg: inn ? 'S' : 'H', hkont: j.GL_ACCOUNT, wrbtr, sgtxt }, { shkzg: inn ? 'H' : 'S', hkont: t.GL_ACCOUNT, wrbtr, kostl: p.kostl, sgtxt }] }), voucher: nr, balance: rest };
}

// ---------- Indian withholding tax ----------
// J1INCHLN: the tax paid to the state is matched with the withheld amounts. They get an internal and the bank's (external) challan number.
function J1INCHLN(ctx, p) {
  need(ctx, p, 'bukrs', 'budat', 'payment'); const { db } = ctx, hkont = account(ctx, p.bukrs, 'WIT', 'H'), pay = openItem(db, 'BSIS', { bukrs: p.bukrs, buzei: '001', ...p.payment }), h = head(ctx, { bukrs: p.bukrs, ...p.payment }); if (!pay || pay.HKONT !== hkont) ctx.error('F5', '059', 'No items with the requested properties found');
  const items = db.select('BSIS', { BUKRS: p.bukrs, HKONT: hkont }, { order: 'GJAHR, BELNR, BUZEI' }).filter(i => { if (i.BELNR === pay.BELNR && i.GJAHR === pay.GJAHR) return true; const b = db.select('BKPF', { BUKRS: p.bukrs, BELNR: i.BELNR, GJAHR: i.GJAHR }, { fields: ['CPUDT', 'CPUTM'] })[0]; return b.CPUDT + b.CPUTM <= h.CPUDT + h.CPUTM; });
  const d = clearing(ctx, { bukrs: p.bukrs, budat: p.budat, items: items.map(i => ({ table: 'BSIS', belnr: i.BELNR, gjahr: i.GJAHR, buzei: i.BUZEI })) }), nr = ctx.number('J_1IINTNUM', '01');
  for (const i of items) { if (i.BELNR === pay.BELNR && i.GJAHR === pay.GJAHR) continue; const id = { BUKRS: p.bukrs, BELNR: i.BELNR, GJAHR: i.GJAHR }; if (!db.update('WITH_ITEM', { ...id, HKONT: hkont }, { J_1IINTCHLN: nr, J_1IINTCHDT: p.budat })) continue; if (!db.one('J_1IEWTCHLN', { ...id, J_1IINTCHLN: nr, J_1IINTCHDT: p.budat })) db.insert('J_1IEWTCHLN', { ...id, J_1IINTCHLN: nr, J_1IINTCHDT: p.budat, J_1IEXTCHLN: p.challan, J_1IEXTCHDT: p.challan ? h.BUDAT : '', BANKL: houseBank(ctx, p.bukrs).HBKID, AUGDT: p.budat, AUGCP: ctx.date, AUGBL: d.belnr }); }
  return { ...d, challan: nr, items: items.length - 1 };
}

export default { FB01, FBU8, FB70: (ctx, p) => invoice(ctx, p, 'D'), FB75: (ctx, p) => invoice(ctx, p, 'D', true), 'F-47': F47, 'F-48': F48, 'F-54': (ctx, p) => settleDown(ctx, p, 'K'), 'F-29': F29, 'F-39': (ctx, p) => settleDown(ctx, p, 'D'), 'F-51': clearing, 'F-04': clearing, 'F-03': (ctx, p) => clearing(ctx, { ...p, lines: undefined }),
  FV60: (ctx, p) => (need(ctx, p, 'lifnr', 'bldat'), park(ctx, p)), FV50: park, FBV1: park, FBV0, FBD1, 'F.14': F14, FBD5, 'F.80': F80, FBS1, 'F.81': F81, 'F.05': F05, 'F.19': F19, FBZ5: (ctx, p) => chequeFor(ctx, p, false), FCH5: (ctx, p) => chequeFor(ctx, p, true), FCH8, FCH9, FCHR, FBRA, FBCJ, J1INCHLN };
