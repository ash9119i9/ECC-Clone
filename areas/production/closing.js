// Month end of production orders: overheads (CO43), work in process (KKAO), variances (KKS1), settlement of work in process, stock and price difference (CO88).
import { r2, pad, sum } from '../../core/util.js';
import { post } from '../../modules/fi-post.js';
import { account, line } from '../../modules/mm-inventory.js';
import { coPost, status, isStatus } from '../co.js';
import { KSTAR, KOKRS, STATUS as S, OVERHEAD, ACTIVITIES, overheadsOf } from './settings.js';
import { activityPrice, centre } from './structure.js';
import { TYPE } from './coproducts.js';

// Each month end is run for some plants: the normal factory, or with `werks` a list of others.
const NORMAL = ['1010'], within = werks => `IN (${werks.map(w => `'${w}'`)})`;
// Orders that may still have costs: released and not closed.
export const openOrders = (db, where = '', werks = NORMAL) => db.query(`SELECT "AUFNR" a,"OBJNR" o,"IDAT2" teco,"AUART" t,"WERKS" w FROM "AUFK" WHERE "AUTYP"='10' AND "IDAT3"='00000000' AND "WERKS" ${within(werks)} AND "LOEKZ"='' AND "IDAT1"<>'00000000' ${where} ORDER BY 1`);
// The same for all open orders in one read, and the orders that are fully delivered.
const open = werks => `(SELECT "OBJNR" FROM "AUFK" WHERE "AUTYP"='10' AND "IDAT3"='00000000' AND "WERKS" ${within(werks)} UNION ALL SELECT "OBJNP" FROM "AFPO" WHERE "OBJNP"<>'')`;
// Orders with co-products are worked out for each of their items: h is the order, o the item, share its part of the costs. The order itself (shares) has no variances and no settlement to a material, its costs wait for CO8A or CO8B.
const withItems = (db, list) => { const by = Map.groupBy(db.query(`SELECT p."AUFNR" a,p."OBJNP" o,p."POSNR" n,b."AQZIF" z,(SELECT SUM("AQZIF") FROM "COBRB" s WHERE s."MANDT"=b."MANDT" AND s."OBJNR"=b."OBJNR") t FROM "AUFK" u JOIN "AFPO" p ON p."MANDT"=u."MANDT" AND p."AUFNR"=u."AUFNR" JOIN "COBRB" b ON b."MANDT"=u."MANDT" AND b."OBJNR"=u."OBJNR" AND b."REC_OBJNR1"=p."OBJNP" WHERE u."AUTYP"='10' AND u."IDAT3"='00000000' AND u."AUART"=? AND p."OBJNP"<>'' ORDER BY 1,3`, TYPE), x => x.a); return by.size ? list.flatMap(x => by.has(x.a) ? [{ ...x, shares: true }, ...by.get(x.a).map(i => ({ ...x, h: x.o, o: i.o, posnr: i.n, share: i.z / i.t }))] : [x]) : list; };
const allCosts = (db, werks) => { const out = new Map(); for (const x of db.query(`SELECT "OBJNR" o,"KSTAR" k,SUM("WKGBTR") v FROM "COEP" WHERE "OBJNR" IN ${open(werks)} AND "WRTTP"='04' GROUP BY 1,2`)) { if (!out.has(x.o)) out.set(x.o, new Map()); out.get(x.o).set(x.k, r2(x.v)); } return out; };
const balances = (db, werks) => new Map(db.query(`SELECT "OBJNR" o,SUM("WKGBTR") v FROM "COEP" WHERE "OBJNR" IN ${open(werks)} AND "WRTTP"='04' GROUP BY 1`).map(x => [x.o, r2(x.v)]));
const having = (db, stat, werks) => new Set(db.query(`SELECT "OBJNR" o FROM "JEST" WHERE "MANDT"='800' AND "OBJNR" IN ${open(werks)} AND "STAT"=? AND "INACT"=''`, stat).map(x => x.o));
const at = (m, ...k) => sum(k, x => m.get(KSTAR[x]) || 0);
const chunks = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));

// Overheads by the costing sheet, on what has been posted so far, less what was charged before.
function CO43(ctx, { budat, werks = NORMAL }) {
  const { db } = ctx, lines = [], all = allCosts(db, werks); for (const o of openOrders(db, '', werks)) { const m = all.get(o.o); if (!m) continue; const by = overheadsOf(db, o.w), mat = r2(r2(at(m, 'rawUse', 'packUse') * OVERHEAD.material / 100) - at(m, 'materialOverhead')), act = r2(r2(at(m, ...ACTIVITIES) * OVERHEAD.production / 100) - at(m, 'productionOverhead'));
    if (mat) lines.push({ from: 'KS1000' + by.material, to: o.o, kstar: KSTAR.materialOverhead, value: mat, text: 'Material overhead' }); let rest = act; for (const [k, share] of by.support.toReversed()) { const v = k === by.support[0][0] ? rest : r2(act * share / 100); rest = r2(rest - v); if (v) lines.push({ from: 'KS1000' + k, to: o.o, kstar: KSTAR.productionOverhead, value: v, text: 'Production overhead' }); } }
  { const f = ctx.fiscal('1000', budat); activityTotals(db, f.gjahr, f.monat); }
  for (const part of chunks(lines, 450)) coPost(ctx, { bukrs: '1000', budat, vrgng: 'KZPI', text: 'Actual overhead', lines: part }); return { lines: lines.length };
}
/* Quantities per activity type (COSL) of one period: what the cost centres gave to orders (value type 04), added up from the line items. */
export function activityTotals(db, gjahr, monat) {
  const f = 'LST' + pad(monat, 3); for (const x of db.query(`SELECT "OBJNR" o,"VRGNG" v,MAX("MEINH") u,-SUM("MEGBTR") q FROM "COEP" WHERE "OBJNR">='KL' AND "OBJNR"<'KM' AND "WRTTP"='04' AND "GJAHR"=? AND "PERIO"=? GROUP BY 1,2`, String(gjahr), pad(monat, 3))) {
    const k = { LEDNR: '00', OBJNR: x.o, GJAHR: gjahr, WRTTP: '04', VERSN: '000', VRGNG: x.v, PERBL: '016' }; if (db.count('COSL', k)) db.update('COSL', k, { [f]: Math.round(x.q * 1000) / 1000 }); else db.insert('COSL', { ...k, MEINH: x.u, [f]: Math.round(x.q * 1000) / 1000 }); }
}
// Totals for variances and work in process (COSB), one row per category and year.
function cosb(ctx, objnr, gjahr, period, wrttp, abkat, value, kstar) {
  const { db } = ctx, key = { LEDNR: '00', OBJNR: objnr, GJAHR: gjahr, WRTTP: wrttp, VERSN: '000', ABKAT: abkat, KSTAR: kstar, VRGNG: wrttp === '32' ? 'KABG' : 'KSOA', BEKNZ: value < 0 ? 'H' : 'S', TWAER: 'INR', PERBL: '016' }, f = ['WTG', 'WOG', 'WKG'].map(x => x + period), r = db.select('COSB', key, { fields: [f[1]] })[0];
  if (r) db.update('COSB', key, Object.fromEntries(f.map(x => [x, r2(r[f[1]] + value)]))); else db.insert('COSB', { ...key, ...Object.fromEntries(f.map(x => [x, value])) });
}
const wipSql = `SELECT "OBJNR" o,SUM(${Array.from({ length: 16 }, (_, i) => `"WOG${pad(i + 1, 3)}"`).join('+')}) v FROM "COSB" WHERE "WRTTP"='32' AND ("OBJNR" LIKE 'OR%' OR "OBJNR" LIKE 'OP%')`;
export const wipByOrder = db => new Map(db.query(wipSql + ' GROUP BY 1').map(x => [x.o, r2(x.v)]));
// Work in process as the ledger has it.
export const ledgerWip = db => r2(db.query(`SELECT COALESCE(SUM(CASE WHEN "RYEAR"=(SELECT MIN("RYEAR") FROM "GLT0" WHERE "BUKRS"='1000' AND "RACCT"=?1) THEN "HSLVT" ELSE 0 END+${Array.from({ length: 16 }, (_, i) => `"HSL${pad(i + 1, 2)}"`).join('+')}),0) v FROM "GLT0" WHERE "BUKRS"='1000' AND "RACCT"=?1`, KSTAR.wip)[0].v);
// Work in process: the balance of an order that is released and neither delivered nor technically completed. KKAO only calculates it.
function KKAO(ctx, { budat, werks = NORMAL }) {
  const { db } = ctx, { gjahr, monat } = ctx.fiscal('1000', budat), p = pad(monat, 3), mine = o => werks.includes(db.select('AUFK', { AUFNR: o.slice(2, 14) }, { fields: ['WERKS'] })[0]?.WERKS), before = new Map([...wipByOrder(db)].filter(([o, v]) => v && mine(o))), open = new Map(withItems(db, openOrders(db, '', werks)).map(o => [o.o, o])), sums = balances(db, werks), out = having(db, S.DLV, werks); let total = 0, n = 0;
  for (const o of new Set([...open.keys(), ...before.keys()])) { const x = open.get(o), wip = x && x.teco === '00000000' && !out.has(x.h || o) ? Math.max(0, sums.get(o) || 0) : 0, d = r2(wip - (before.get(o) || 0)); if (!d) continue; cosb(ctx, o, gjahr, p, '32', '51', d, KSTAR.wipElement); total = r2(total + d); n++; }
  return { orders: n, total };
}
/* The settlement brings the change since the last month into the ledger: work in process against change in work in process.
   SAP writes one document for each order. Here one document covers the run, with two lines for each profit centre. */
function postWip(ctx, { budat, text, werks }) {
  const { gjahr, monat } = ctx.fiscal('1000', budat), { db } = ctx, of = new Map(db.query(`SELECT "OBJNR" o,"PRCTR" p FROM "AUFK" WHERE "AUTYP"='10' UNION ALL SELECT p."OBJNP",u."PRCTR" FROM "AFPO" p JOIN "AUFK" u ON u."MANDT"=p."MANDT" AND u."AUFNR"=p."AUFNR" WHERE p."OBJNP"<>''`).map(x => [x.o, x.p])), diff = new Map(), add = (p, v) => diff.set(p, r2((diff.get(p) || 0) + v));
  const centres = new Set(db.query(`SELECT DISTINCT "PRCTR" p FROM "AUFK" WHERE "AUTYP"='10' AND "WERKS" ${werks === NORMAL ? 'NOT ' : ''}${within(werks)}`).map(x => x.p)), mine = p => centres.has(p) === (werks !== NORMAL); // the profit centres of these plants: the others have their own run
  for (const [o, v] of wipByOrder(db)) if (mine(of.get(o) || '')) add(of.get(o) || '', v); const main = [...diff].sort((a, b) => b[1] - a[1])[0]?.[0] || ''; let old = ledgerWip(db); // the balance from before the ledger documents belongs to the largest profit centre
  for (const x of db.query(`SELECT "PRCTR" p,SUM(CASE "SHKZG" WHEN 'S' THEN "DMBTR" ELSE -"DMBTR" END) v FROM "BSIS" WHERE "BUKRS"='1000' AND "HKONT"=? GROUP BY 1`, KSTAR.wip)) { if (mine(x.p)) add(x.p, -x.v); old = r2(old - x.v); } if (old && werks === NORMAL) add(main, -old);
  const lines = [...diff].filter(x => x[1]).flatMap(([prctr, d]) => [[KSTAR.wip, d], [KSTAR.wipChange, -d]].map(([hkont, v]) => ({ hkont, shkzg: v > 0 ? 'S' : 'H', wrbtr: Math.abs(v), prctr }))); if (!lines.length) return null;
  return post(ctx, { bukrs: '1000', blart: 'SA', bldat: budat, budat, bktxt: text || 'WIP ' + monat + '/' + gjahr, awtyp: 'AUAK', awkey: ctx.number('CO_BELNR', '01'), lines });
}
/* Variances of delivered or completed orders against the standard cost of what was delivered: input price (01), input quantity (04), lot size (22), scrap (41) and the rest (31).
   The total is always the balance of the order, so it is what the settlement moves to price differences. */
function KKS1(ctx, { budat, werks = NORMAL }) {
  const { db } = ctx, { gjahr, monat } = ctx.fiscal('1000', budat), p = pad(monat, 3), sums = balances(db, werks), out = having(db, S.DLV, werks), ready = new Set(); let n = 0;
  for (const o of withItems(db, openOrders(db, '', werks))) {
    const total = sums.get(o.o); if (!total || o.shares || (o.teco === '00000000' && !out.has(o.h || o.o))) continue; if (isStatus(db, o.h || o.o, S.VCAL) && !ready.has(o.h)) { cosb(ctx, o.o, gjahr, p, '31', '31', total, KSTAR.output); n++; continue; } /* something came after the settlement */ const h = db.select('AFKO', { AUFNR: o.a }, { fields: ['RSNUM', 'AUFPL', 'GAMNG', 'IASMG'] })[0], w = db.select('AFPO', { AUFNR: o.a }, { fields: ['WEMNG'] })[0].WEMNG, f = w / h.GAMNG, parts = []; let price = 0, qty = 0, lot = 0;
    for (const b of db.select('RESB', { RSNUM: h.RSNUM, SCHGT: '', KZKUP: '' }, { fields: ['BDMNG', 'ENMNG', 'ENWRT', 'GPREIS', 'SHKZG'] })) { const s = b.SHKZG === 'S' ? -1 : 1; price += s * (b.ENWRT - b.ENMNG * b.GPREIS); qty += s * (b.ENMNG - b.BDMNG * f) * b.GPREIS; } // S: by-products
    const ops = db.query(`SELECT v."VGW01" a,v."VGW02" b,v."VGW03" c,v."ISM01" x,v."ISM02" y,v."ISM03" z,o."ARBID" w FROM "AFVV" v JOIN "AFVC" o ON o."MANDT"=v."MANDT" AND o."AUFPL"=v."AUFPL" AND o."APLZL"=v."APLZL" WHERE v."MANDT"='800' AND v."AUFPL"=?`, h.AUFPL), load = 1 + OVERHEAD.production / 100;
    for (const v of ops) { const k = centre(db, v.w).kostl, rate = l => activityPrice(db, k, l, gjahr, monat) / 60 * load; qty += (v.y - v.b * w) * rate('MACH') + (v.z - v.c * w) * rate('LABOUR'); lot += (v.x - v.a * w / 20) * rate('SETUP'); }
    const scrap = h.IASMG && w ? r2(qty * h.IASMG / (h.IASMG + w)) : 0; for (const [k, v] of [['01', price], ['04', qty - scrap], ['22', lot], ['41', scrap]].map(([k, v]) => [k, v * (o.share ?? 1)])) if (Math.abs(r2(v)) >= 0.01) parts.push([k, r2(v)]); const rest = r2(total - sum(parts, x => x[1])); if (rest) parts.push(['31', rest]);
    for (const [k, v] of parts) cosb(ctx, o.o, gjahr, p, '31', k, v, KSTAR.output); status(ctx, o.h || o.o, [S.VCAL]); if (o.h) ready.add(o.h); n++;
  }
  return { orders: n };
}
/* Settles delivered and completed orders: the balance goes to price differences of production (PRD, modification PRF) against output (GBB-AUF).
   The order is relieved in controlling with transaction KOAO, so afterwards it stands at zero. One accounting document per order. */
function CO88(ctx, { budat, orders, text, werks = NORMAL }) {
  const { db } = ctx, { gjahr, monat } = ctx.fiscal('1000', budat), out = new Set(), sums = balances(db, werks), full = having(db, S.DLV, werks); let total = 0;
  for (const o of withItems(db, openOrders(db, '', werks))) {
    const v = sums.get(o.o); if (!v || o.shares || (orders && !orders.includes(o.a)) || (o.teco === '00000000' && !full.has(o.h || o.o))) continue; const pos = db.select('AFPO', { AUFNR: o.a, POSNR: o.posnr || 1 }, { fields: ['MATNR', 'PWERK'] })[0], bk = { bwkey: pos.PWERK, bklas: db.select('MBEW', { MATNR: pos.MATNR, BWKEY: pos.PWERK, BWTAR: '' }, { fields: ['BKLAS'] })[0].BKLAS }, nr = ctx.number('CO_BELNR', '01');
    db.insert('AUAK', { BELNR: nr, KOKRS, BUDAT: budat, BZDAT: budat, BLDAT: budat, CPUDT: ctx.date, WSDAT: budat, KURST: 'M', GJAHR: gjahr, PERIO: pad(monat, 3), PERBZ: 'GES', OBJNR: o.o, CO_VAART: '', BUPERIO: pad(monat, 3), BUGJAHR: gjahr, VERSN: '000', WRTTP: '04', PERIO_T: pad(monat, 3) });
    const x = { matnr: pos.MATNR, werks: pos.PWERK, prctr: db.select('AUFK', { AUFNR: o.a }, { fields: ['PRCTR'] })[0].PRCTR, zuonr: o.a };
    const fi = post(ctx, { bukrs: '1000', blart: 'SA', bldat: budat, budat, bktxt: 'Settlement', xblnr: o.a, awtyp: 'AUAK', awkey: nr, lines: [{ ...line('PRD', account(ctx, 'RPCA', 'PRD', { ...bk, komok: 'PRF', shkzg: v > 0 ? 'S' : 'H' }), v, v), ...x }, { ...line('GBB', account(ctx, 'RPCA', 'GBB', { ...bk, komok: 'AUF', shkzg: v > 0 ? 'H' : 'S' }), -v, -v), ...x }] });
    // The order stands on the line for output. Controlling gets its own document (KOAO), so the line must not post there a second time.
    for (const t of ['BSEG', 'BSIS']) db.update(t, { BUKRS: '1000', GJAHR: fi.gjahr, BELNR: fi.belnr, BUZEI: '002', ...(t === 'BSIS' && { HKONT: KSTAR.output, AUGDT: '00000000', AUGBL: '', ZUONR: o.a }) }, { AUFNR: o.a });
    coPost(ctx, { bukrs: '1000', budat, vrgng: 'KOAO', text: 'Settlement ' + o.a, awtyp: 'AUAK', awkey: nr, lines: [{ from: o.o, kstar: KSTAR.output, value: v }] }); db.update('COBRB', { OBJNR: o.o }, { LETJA: gjahr, LETPE: pad(monat, 3), ERSJA: gjahr, ERSPE: pad(monat, 3) }); out.add(o.a); total = r2(total + v);
  }
  return { orders: [...out], total, wip: orders ? null : postWip(ctx, { budat, text, werks }) };
}
export default { CO43, KKAO, KKS1, CO88 };
