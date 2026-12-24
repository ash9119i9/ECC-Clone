// Sales documents: quotations, orders, contracts, returns, credit and debit memo requests, and the release of blocked credit.
import { addDays, pad, r2, r3, sum } from '../../core/util.js';
import { conditions, evaluate, isTax, itemConditions, nodesAbove, perUnit, rate, taxes, writeConditions } from './pricing.js';
import { complete, readConfig, saveConfig } from '../production/configure.js';
import { onOrder, profile } from '../production/serials.js';
import { replacement } from './contacts.js';
import { customerItem, orderedBy } from '../../modules/habits.js';
import { changed, credit, creditLine, flow, following, get, inStock, message, need, open, pos, promised, requirements, tx, worst } from './document.js';

// Areas add functions (ctx, { row, config, save }) => { cost per piece, set: fields for VBAP } for items made to order. The factory costs them.
export const estimators = [];
const FORWARD = 'CI', byNumber = list => list.sort((a, b) => a < b ? -1 : 1);
export const head = (ctx, vbeln) => get(ctx.db, 'VBAK', { VBELN: vbeln }) || ctx.error('V1', '302', `SD document ${vbeln} is not in the database or has been archived`);

// Everything about the customer that an order takes over
export function partner(ctx, kunnr, vkorg, vtweg) {
  const { db } = ctx, a = get(db, 'KNA1', { KUNNR: kunnr }, 'LAND1', 'REGIO', 'SPRAS', 'AUFSD', 'LIFSD', 'FAKSD', 'LOEVM', 'SPERR', 'XCPDK', 'ADRNR', 'LZONE', 'NAME1') || ctx.error('F2', '077', `Customer ${kunnr} does not exist`);
  const v = get(db, 'KNVV', { KUNNR: kunnr, VKORG: vkorg, VTWEG: vtweg, SPART: '00' }) || ctx.error('VP', '197', `Sold-to party ${kunnr} not maintained for sales area ${vkorg} ${vtweg} 00`), k = get(db, 'KNKK', { KUNNR: kunnr, KKBER: '1000' }, 'KNKLI')?.KNKLI || kunnr;
  return { a, v, knkli: k };
}
// Shipping point, route and days on the road
export function road(ctx, werks, vsbed, land, zone) {
  const { db } = ctx, vstel = db.one('TVSWZ', { WERKS: werks })?.VSTEL || ctx.error('VL', '113', 'Enter a shipping point'), s = db.one('TVST', { VSTEL: vstel }), route = db.one('TROLZ', { ALAND: s.ALAND, AZONE: s.AZONE, VSBED: vsbed, TRAGR: '0001', LLAND: land, LZONE: zone })?.ROUTE || '';
  return { vstel, route, days: Math.ceil(db.one('TVRO', { ROUTE: route })?.TRAZT || 0) };
}
function material(ctx, matnr, vkorg, vtweg) {
  const { db } = ctx, m = get(db, 'MARA', { MATNR: matnr }, 'MEINS', 'MATKL', 'SPART', 'BRGEW', 'NTGEW', 'GEWEI', 'LVORM', 'MTPOS_MARA', 'KZKFG', 'EAN11', 'VOLUM', 'VOLEH', 'MAGRV', 'XCHPF') || ctx.error('M3', '305', `The material ${matnr} does not exist or is not activated`), v = get(db, 'MVKE', { MATNR: matnr, VKORG: vkorg, VTWEG: vtweg }, 'VRKME', 'MTPOS', 'DWERK', 'PRODH', 'KONDM', 'KTGRM', 'VMSTA', 'SKTOF', 'LVORM', 'MVGR1');
  if (!v) ctx.error('V1', '382', `Material ${matnr} is not defined for sales org.${vkorg}, distr.chan.${vtweg}, language E`); if (m.LVORM || v.LVORM) ctx.error('06', '850', `Material ${matnr} is flagged for deletion`); if (v.VMSTA) ctx.error('VL', '028', `Material ${matnr} has status: ${v.VMSTA}`);
  return { ...m, ...v, text: get(db, 'MAKT', { MATNR: matnr, SPRAS: 'E' }, 'MAKTX').MAKTX, tax: get(db, 'MLAN', { MATNR: matnr, ALAND: 'IN' }, 'TAXM1')?.TAXM1 || '1' };
}
// What is free today: unrestricted stock minus what is promised for the days until new goods can be there (MARC-WZEIT). What is wanted later is made in time. The rest is promised after the replenishment lead time (MARC-WZEIT).
function promise(ctx, p, edatu, days, umv) {
  if (p.SOBKZ === 'E') { const wz = get(ctx.db, 'MARC', { MATNR: p.MATNR, WERKS: p.WERKS }, 'WZEIT').WZEIT, have = sum(ctx.db.select('MSKA', { MATNR: p.MATNR, WERKS: p.WERKS, SOBKZ: 'E', VBELN: p.VBELN, POSNR: p.POSNR }, { fields: ['KALAB'] }), s => s.KALAB), ready = addDays(p.recheck ? ctx.date : p.ERDAT, +wz), early = open(addDays(have >= p.KWMENG || ready <= ctx.date ? addDays(ctx.date, 1) : ready, days)); return [{ on: edatu < early ? early : edatu, want: p.KWMENG, ok: p.KWMENG }]; } // made for this order only: it takes the whole replenishment lead time
  const { db } = ctx, x = promised(ctx, p.MATNR, p.WERKS), mc = get(db, 'MARC', { MATNR: p.MATNR, WERKS: p.WERKS }, 'WZEIT', 'MTVFP') || ctx.error('M3', '351', `Material ${p.MATNR} not maintained in plant ${p.WERKS}`);
  const far = db.query(`SELECT COALESCE(SUM("VMENG"),0) n FROM "VBBE" WHERE "MANDT"=? AND "MATNR"=? AND "WERKS"=? AND "VBTYP"<>'J' AND "MBDAT">?`, db.mandt, p.MATNR, p.WERKS, addDays(ctx.date, Number(mc.WZEIT || 14)))[0].n;
  const free = Math.max(0, r3(sum(inStock(db, p.MATNR, p.WERKS), s => s.LABST) - x.o + far - x.d)), want = p.KWMENG, now = Math.min(want, Math.floor(free / umv)), early = open(addDays(ctx.date, days + 1)), first = edatu < early ? early : edatu, later = open(addDays(ctx.date, Number(mc.WZEIT || 14) + days));
  return want - now ? [...(now ? [{ on: first, want, ok: now }] : [{ on: first, want, ok: 0 }]), { on: later > first ? later : first, want: 0, ok: r3(want - now) }] : [{ on: first, want, ok: now }];
}
// Free goods: the record of the condition type NA00 for the customer and the material, and how much goes with this quantity. KNRDD 2: the goods come on top, as an item of their own.
const giftRecords = new WeakMap();
function gift(db, { vkorg, vtweg, kunnr, matnr, meins, date, base }) {
  if (!giftRecords.has(db)) giftRecords.set(db, new Map(Object.entries(Object.groupBy(db.query('SELECT h."VAKEY" k, h."DATAB" a, h."DATBI" b, n.* FROM "KONH" h JOIN "KONDN" n ON n."MANDT"=h."MANDT" AND n."KNUMH"=h."KNUMH" WHERE h."MANDT"=? AND h."KVEWE"=\'N\' AND h."KAPPL"=\'V\'', db.mandt), x => x.k))));
  const n = giftRecords.get(db).get(vkorg + vtweg + kunnr + matnr)?.find(x => x.a <= date && x.b >= date); if (!n || n.KNRDD !== '2' || n.KNRME !== meins) return null;
  const s = db.select('KONDNS', { KNUMH: n.KNUMH }, { order: 'KNRPOS' }).filter(x => x.KNRMM <= base).at(-1) || n; return base < s.KNRMM || base < s.KNRNM ? null : { matnr: s.KNRMAT || matnr, menge: Math.floor(base / s.KNRNM) * s.KNRZM, vrkme: s.KNREZ };
}
function schedule(ctx, p, lines, ettyp, days, lifsp = '') {
  const e = ctx.db.one('TVEP', { ETTYP: ettyp });
  lines.forEach((l, i) => { const load = open(addDays(l.on, -days), -1); ctx.db.insert('VBEP', { VBELN: p.VBELN, POSNR: p.POSNR, ETENR: i + 1, ETTYP: ettyp, LFREL: e.LFREL, EDATU: l.on, WMENG: l.want, BMENG: l.ok, CMENG: l.ok, VRKME: p.VRKME, LMENG: r3(l.ok * p.UMVKZ / p.UMVKN), MEINS: p.MEINS, BDART: e.BDART, PLART: e.PLART, BDDAT: ctx.date, MBDAT: load, LDDAT: load, WADAT: load, TDDAT: load, LIFSP: lifsp, UMVKZ: p.UMVKZ, UMVKN: p.UMVKN, BWART: p.SHKZG && p.SOBKZ === 'E' ? '653' : e.BWART, PRGRS: '1', ROMS1: 0 }); });
}

/* Creates any sales document. p: { auart, vkorg, vtweg, kunnr, kunwe, bstnk, bstdk, audat (day the order came in), vdatu, lifsk, faksk, augru, vgbel (quotation, contract, order or invoice), guebg, gueen, once: { name, city },
   texts: [{ id, posnr (index of the item, or nothing for the header), lines }], items: [{ matnr, menge, vrkme, werks, netpr, free, vgpos, freight, rebate, text,
   config: { characteristic: value } for a configurable material, serials: [equipment numbers] the item is about, vdatu: a date of its own }], plan: { months } } */
export function create(ctx, p) {
  const { db } = ctx, t = db.one('TVAK', { AUART: p.auart }) || ctx.error('V1', '312', `Sales document type ${p.auart} is not defined`), kind = t.VBTYP, back = kind === 'H' || kind === 'K';
  const src = p.vgbel && (get(db, 'VBAK', { VBELN: p.vgbel }) || get(db, 'VBRK', { VBELN: p.vgbel }) || ctx.error('V1', '302', `SD document ${p.vgbel} is not in the database or has been archived`)), fromBill = src && src.FKART !== undefined;
  if (src && !fromBill && !db.one('TVCPA', { AUARN: p.auart, AUARV: src.AUART, PSTYV: '' }) || fromBill && !db.one('TVCPA', { AUARN: p.auart, FKARV: src.FKART, PSTYV: '' })) ctx.error('V1', '471', `Copying in sales document type ${p.auart} from ${p.vgbel} has not been defined`);
  const vkorg = p.vkorg || src?.VKORG, vtweg = p.vtweg || src?.VTWEG, kunnr = p.kunnr || src?.KUNNR || src?.KUNAG, ta = db.one('TVTA', { VKORG: vkorg || '', VTWEG: vtweg || '', SPART: '00' }) || ctx.error('VL', '316', `Sales area ${vkorg} ${vtweg} 00 is not defined`); if (!kunnr) ctx.error('VP', '112', 'Please enter sold-to party or ship-to party'); if (!p.items?.length) ctx.error('06', '010', 'Document contains no items');
  const { a, v, knkli } = partner(ctx, kunnr, vkorg, vtweg); if ((a.AUFSD || v.AUFSD) && FORWARD.includes(kind)) ctx.error('VP', '192', `Customer ${kunnr} has order block (${a.AUFSD || v.AUFSD})`); if (a.LOEVM || v.LOEVM) ctx.error('F2', '131', `Customer ${kunnr} is marked for deletion`);
  const kunwe = p.kunwe || (src && !fromBill && get(db, 'VBPA', { VBELN: src.VBELN, POSNR: pos(0), PARVW: 'WE' }, 'KUNNR')?.KUNNR) || (fromBill && !p.kunnr && db.select('VBPA', { VBELN: src.VBELN, PARVW: 'WE' }, { fields: ['KUNNR'], order: 'POSNR', limit: 1 })[0]?.KUNNR) || kunnr, w = kunwe === kunnr ? a : get(db, 'KNA1', { KUNNR: kunwe }, 'LAND1', 'REGIO', 'LZONE', 'ADRNR', 'XCPDK') || ctx.error('F2', '077', `Customer ${kunwe} does not exist`);
  if (kunwe !== kunnr && !db.count('KNVP', { KUNNR: kunnr, VKORG: vkorg, VTWEG: vtweg, SPART: '00', PARVW: 'WE', KUNN2: kunwe })) ctx.error('VP', '212', `Ship-to party ${kunwe} is not assigned to sold-to party ${kunnr}`);
  const waerk = p.waerk || src?.WAERK || v.WAERS, kurrf = rate(ctx, waerk, 'INR', ctx.date), vbeln = ctx.number('RV_BELEG', t.NUMKI), knumv = ctx.number('KONV', '01'), t052 = db.select('T052', { ZTERM: v.ZTERM }, { order: 'ZTAGG', limit: 1 })[0], abroad = w.LAND1 !== 'IN', vdatu = p.vdatu || ctx.date, audat = p.audat || ctx.date;
  const d = { vkorg, ref: ta.VTWKO, kunnr, waerk, date: p.prsdt || ctx.date, kurrf, abroad, skonto: t052?.ZPRZ1 || 0, nodes: nodesAbove(db, kunnr, vkorg, vtweg, p.prsdt || ctx.date) }, items = [], missing = [], checked = !!t.KLIMP;
  const wanted = [...p.items]; for (let i = 0; i < wanted.length; i++) { const it = wanted[i]; // goods that come free of charge are added at the end of the list
    let old = null; if (src) { const w = { VBELN: src.VBELN, POSNR: it.vgpos || pos((i + 1) * 10) }; old = get(db, fromBill ? 'VBRP' : 'VBAP', w) || ctx.error('V1', '331', `Item ${it.vgpos} does not exist`); }
    const asked = it.matnr || old.MATNR, matnr = !back && it.matnr ? replacement(db, asked, ctx.date) : asked, m = material(ctx, matnr, vkorg, vtweg), posnr = pos((i + 1) * Number(t.INCPO)), pstyv = db.one('T184', { AUART: p.auart, MTPOS: m.MTPOS || 'NORM', VWPOS: it.free || it.main ? 'FREE' : '' })?.PSTYV || ctx.error('V1', '320', `No item category available (Table T184 ${p.auart} ${m.MTPOS} )`), type = db.one('TVAP', { PSTYV: pstyv }), ettyp = !type.ETERL ? '' : m.MTPOS === 'LEIS' ? 'CD' : FORWARD.includes(kind) ? 'CP' : kind === 'H' ? 'DN' : 'BN', cat = { ...type, LFREL: type.LFREL || (ettyp && db.one('TVEP', { ETTYP: ettyp }).LFREL) }; // the schedule line category decides whether goods leave
    const vrkme = it.vrkme || old?.VRKME || m.VRKME || m.MEINS; let z = 1, n = 1; if (vrkme !== m.MEINS) { const u = get(db, 'MARM', { MATNR: matnr, MEINH: vrkme }, 'UMREZ', 'UMREN') || ctx.error('V1', '742', `Conversion factors from material ${matnr} for unit of measure ${vrkme} are missing`); z = u.UMREZ; n = u.UMREN; }
    const menge = r3(it.menge ?? old?.KWMENG ?? old?.FKIMG); if (!(menge > 0)) ctx.error('CO', '036', 'Enter order quantity'); const werks = it.werks || old?.WERKS || v.VWERK || m.DWERK, plant = db.one('T001W', { WERKS: werks }) || ctx.error('VL', '326', `Plant ${werks} is not defined`); if (!db.count('TVKWZ', { VKORG: vkorg, VTWEG: vtweg, WERKS: werks })) ctx.error('V1', '762', `Maintain plant ${werks} for the sales area`);
    const base = r3(menge * z / n), way = cat.LFREL ? road(ctx, werks, v.VSBED, w.LAND1, w.LZONE) : { vstel: '', route: '', days: 0 }, mc = get(db, 'MARC', { MATNR: matnr, WERKS: werks }, 'PRCTR', 'STRGR'), mb = m.MTPOS !== 'LEIS' && get(db, 'MBEW', { MATNR: matnr, BWKEY: werks, BWTAR: '' }, 'VPRSV', 'VERPR', 'STPRS', 'PEINH'), standard = cat.EVRWR && mb ? (mb.VPRSV === 'S' ? mb.STPRS : mb.VERPR) / (mb.PEINH || 1) : undefined; let cost = standard;
    // Copied items keep the conditions of the first document (KNPRS), unless the price is typed in. Credit memos and debit memos for a price difference bring their own amount.
    const copy = old && it.netpr === undefined && itemConditions(db, src.KNUMV, old.POSNR);
    let config = null, made = null; if (m.KZKFG && (it.config || old || !['K', 'L'].includes(kind))) { config = it.config || !old ? complete(db, matnr, it.config || {}) : { values: readConfig(db, (fromBill ? get(db, 'VBAP', { VBELN: old.AUBEL, POSNR: old.AUPOS }, 'CUOBJ') : old).CUOBJ), errors: [] }; if (config.errors.length) ctx.error('00', '398', config.errors[0]); config = config.values; }
    if (config && !back) { for (const f of estimators) made ||= f(ctx, { row: { MATNR: matnr, WERKS: werks, KWMENG: menge }, config }); if (made) cost = made.cost; }
    const area = { ...d, sameState: plant.REGIO === w.REGIO }, taxed = !back && copy?.length && !abroad && copy.some(c => c.KSCHL === (area.sameState ? 'JOIG' : 'JOCG')) ? taxes(ctx, area, m.tax) : null; // goods that now go to another state are taxed anew
    const conds = copy?.length ? copy.filter(c => c.KSCHL !== 'KF00' && (cost !== undefined || c.KSCHL !== 'VPRS') && !(taxed && isTax(c.KSCHL))).concat(taxed || []) : conditions(ctx, area, { matnr, taxm1: m.tax, meins: m.MEINS, netpr: it.netpr === undefined ? undefined : r2(it.netpr * n / z), free: cat.PRSFD !== 'X' && !it.main, gift: !!it.main, freight: it.freight, rebate: it.rebate, cost, variant: [config?.VC_COND ?? []].flat() });
    if (!conds) missing.push([posnr, 'VBAP', 'NETPR']); const x = evaluate(conds || [], base, { kurrf, date: d.date }); writeConditions(db, knumv, posnr, x.rows);
    const row = { VBELN: vbeln, POSNR: posnr, UEPOS: it.main || '', MATNR: matnr, MATWA: asked, PMATN: matnr, SUGRD: matnr === asked ? '' : '0001', MATKL: m.MATKL, ARKTX: (it.text || m.text).slice(0, 40), PSTYV: pstyv, LFREL: cat.LFREL, FKREL: cat.FKREL, PRODH: m.PRODH, MEINS: m.MEINS, VRKME: vrkme, UMVKZ: z, UMVKN: n, SPART: m.SPART, NETWR: x.netwr, WAERK: waerk, KWMENG: menge, LSMENG: cat.LFREL ? menge : 0, NETPR: perUnit(x.netwr, menge), KPEIN: 1, KMEIN: vrkme, KNTTP: '', SERAIL: profile(db, matnr, werks) || '',
      KDMAT: it.kdmat || old?.KDMAT || get(db, 'KNMT', { VKORG: vkorg, VTWEG: vtweg, KUNNR: kunnr, MATNR: matnr }, 'KDMAT')?.KDMAT, UEBTO: v.UEBTO, UNTTO: v.UNTTO, ANTLF: v.ANTLF, KZTLF: v.KZTLF, BRGEW: r3(m.BRGEW * base), NTGEW: r3(m.NTGEW * base), GEWEI: m.GEWEI, VOLUM: r3(m.VOLUM * base), VOLEH: m.VOLEH, EAN11: m.EAN11, MVGR1: m.MVGR1, MAGRV: m.MAGRV, XCHPF: m.XCHPF, AWAHR: v.AWAHR, POSEX: kind === 'C' && !it.main && p.bstnk ? customerItem(ctx, { kunnr, vbeln, bsark: p.bsark, i }) : '', WERKS: werks, VSTEL: way.vstel, ROUTE: way.route, ERDAT: ctx.date, ERNAM: ctx.user, ERZET: ctx.time, TAXM1: m.tax, TAXM2: m.tax, TAXM3: m.tax, SHKZG: cat.SHKZG, SKTOF: m.SKTOF, KONDM: m.KONDM, KTGRM: m.KTGRM, MTVFP: '02',
      WAVWR: x.wavwr, KZWI1: x.kzwi1, KZWI2: x.kzwi2, MWSBP: x.mwsbp, STCUR: kurrf, CMPRE: perUnit(r2(x.netwr + x.mwsbp), menge), CMTFG: checked ? 'X' : '', PRCTR: mc?.PRCTR || '', BEDAE: !cat.LFREL || back || kind === 'B' ? '' : mc?.STRGR === '40' ? 'KSV' : '041', LPRIO: v.LPRIO, ATPKZ: '', STADAT: ctx.date, FAKSP: '', ERLRE: cat.ERLRE,
      ...(old && { VGBEL: src.VBELN, VGPOS: old.POSNR, VGTYP: fromBill ? 'M' : src.VBTYP, VOREF: '', VBELV: fromBill ? old.AUBEL : src.VBELN, POSNV: fromBill ? old.AUPOS : old.POSNR }), ...(kind === 'G' && { ZMENG: menge, ZIEME: vrkme, KWMENG: 0, ZWERT: x.netwr }) };
    if (config?.VC_WEIGHT) Object.assign(row, { NTGEW: r3(config.VC_WEIGHT * base), BRGEW: r3(config.VC_WEIGHT * 1.12 * base) }); // the variant says what it weighs
    if (config && kind === 'H') { const o = fromBill ? get(db, 'VBAP', { VBELN: old.AUBEL, POSNR: old.AUPOS }) : old; Object.assign(row, { CUOBJ: o.CUOBJ, KNTTP: 'M', SOBKZ: 'E', KZBWS: 'M', KALNR: o.KALNR, KALVAR: o.KALVAR, KLVAR: o.KLVAR }); } // the machine that comes back is the one that was ordered
    else if (config) {
      const own = FORWARD.includes(kind) && db.one('T459K', { BEDAR: db.one('T459A', { BEDAE: 'KEK' }).BEDAR }); row.CUOBJ = saveConfig(ctx, { matnr, values: config, owner: vbeln + posnr });
      if (own) { Object.assign(row, { BEDAE: 'KEK', KNTTP: own.KNTTP, SOBKZ: 'E', KZBWS: own.KZBWS, KZVBR: own.KZVBR, OBJNR: 'VB' + vbeln + posnr }); for (const f of estimators) Object.assign(row, f(ctx, { row, config, save: true })?.set); }
    }
    items.push({ vdatu: it.vdatu, row, cat, ettyp, way, menge, base, umv: z / n, old, free: it.free, serials: it.serials });
    if (p.auart === 'TA' && !src && !it.main && !it.free && !config) { const g = gift(db, { vkorg, vtweg: ta.VTWKO, kunnr, matnr, meins: m.MEINS, date: d.date, base }); if (g) wanted.push({ matnr: g.matnr, menge: g.menge, vrkme: g.vrkme, werks, vdatu: it.vdatu, main: posnr }); }
  }
  const net = r2(sum(items, i => i.row.NETWR)), gross = r2(sum(items, i => i.row.NETWR + i.row.MWSBP)), whole = v.AUTLF === 'X' && p.auart !== 'KL', plan = kind === 'G' && p.plan;
  // Credit check as set in T691F: open items plus open orders plus this one against the limit, and for some risk categories the oldest item overdue
  let cm = {}, held = false; const line = checked && creditLine(ctx, knkli), amount = r2(gross * kurrf);
  if (line) { const over = r2(line.used + amount) > line.KLIMK, rule = db.one('T691F', { KKBER: '1000', CTLPC: line.CTLPC, CRMGR: t.CMGRA }) || {}, by = addDays(ctx.date, -rule.OITOL), late = !!rule.CMPAG && db.select('BSID', { BUKRS: ta.VKORG, KUNNR: knkli, UMSKS: '', SHKZG: 'S', ZFBDT: { op: '<', v: by } }, { fields: ['ZFBDT', 'ZBD1T', 'ZBD2T', 'ZBD3T'] }).some(i => addDays(i.ZFBDT, i.ZBD3T || i.ZBD2T || i.ZBD1T || 0) < by); held = over || late || line.CRBLB === 'X'; cm = { CMGST: held ? 'B' : 'A', CMPSA: over ? 'B' : 'A', CMPSG: rule.CMPAG ? (late ? 'B' : 'A') : '' }; }
  const lifsk = p.lifsk || (FORWARD.includes(kind) && a.LIFSD) || t.LIFSK || '', faksk = p.faksk ?? t.FAKSK;
  const by = p.once ? {} : orderedBy(ctx, { vbeln, kunnr, kunwe, bstdk: p.bstdk });
  db.insert('VBAK', { VBELN: vbeln, ERDAT: ctx.date, ERZET: ctx.time, ERNAM: ctx.user, AUDAT: audat, VBTYP: kind, TRVOG: t.TRVOG, AUART: p.auart, KVGR1: v.KVGR1, KVGR2: v.KVGR2, AUGRU: p.augru, LIFSK: lifsk, FAKSK: faksk, NETWR: net, WAERK: waerk, VKORG: vkorg, VTWEG: vtweg, SPART: '00', VKGRP: v.VKGRP, VKBUR: v.VKBUR, KNUMV: knumv, VDATU: vdatu, VPRGR: '1', AUTLF: v.AUTLF, KALSM: 'ZGSTIN', VSBED: v.VSBED, FKARA: t.FKARA, AWAHR: 100, BSTNK: (p.bstnk || '').slice(0, 20), BSTDK: p.bstdk || '', BSARK: p.bsark || '', ...by.head, KUNNR: kunnr, STAFO: '', STWAE: 'INR', KOKRS: '1000', BUKRS_VF: ta.VKORG, KTEXT: (p.text || '').slice(0, 40), SUBMI: p.submi,
    KKBER: checked ? '1000' : '', KNKLI: checked ? knkli : '', CTLPC: line?.CTLPC, GRUPP: line?.GRUPP, SBGRP: line?.SBGRP, CMWAE: checked ? 'INR' : '', AMTBL: held ? amount : 0, ...(kind === 'B' && { ANGDT: ctx.date, BNDDT: p.bnddt || addDays(ctx.date, 30) }), ...(kind === 'G' && { GUEBG: p.guebg || ctx.date, GUEEN: p.gueen || addDays(ctx.date, 364) }), VGBEL: src?.VBELN, VGTYP: src ? fromBill ? 'M' : src.VBTYP : '', LANDTX: 'IN', TAXK1: abroad ? '0' : '1' });
  db.insert('VBKD', { VBELN: vbeln, POSNR: pos(0), KONDA: v.KONDA, ...by.terms, KDGRP: v.KDGRP, BZIRK: v.BZIRK, PLTYP: v.PLTYP, INCO1: v.INCO1, INCO2: v.INCO2, KZAZU: v.KZAZU, KURRF: kurrf, KURSK: kurrf, ZTERM: v.ZTERM, KTGRD: v.KTGRD, PRSDT: d.date, FKDAT: ctx.date, FBUDA: ctx.date, GJAHR: '', STCUR: kurrf, BSTKD: (p.bstnk || '').slice(0, 35), BSTDK: p.bstdk || '', BSARK: p.bsark || '', KURSK_DAT: ctx.date });
  let adr = ''; if (p.once) { adr = ctx.number('ADRNR', '01'); ctx.newAddress(adr, 'SD01'); db.insert('ADRC', { ADDRNUMBER: adr, DATE_FROM: '00010101', DATE_TO: '99991231', NAME1: p.once.name, CITY1: p.once.city, COUNTRY: w.LAND1, REGION: w.REGIO, LANGU: 'E', ADDR_GROUP: 'SD01', MC_NAME1: p.once.name.toUpperCase().slice(0, 25), MC_CITY1: p.once.city.toUpperCase().slice(0, 25), LANGU_CREA: 'E' }); } else if (a.XCPDK) ctx.error('VP', '009', `Document address for one-time customer ${kunnr} not yet created`);
  for (const [f, k, x] of [['AG', kunnr, a], ['RE', kunnr, a], ['RG', kunnr, a], ['WE', kunwe, w]]) db.insert('VBPA', { VBELN: vbeln, POSNR: pos(0), PARVW: f, KUNNR: k, ADRNR: adr || x.ADRNR, ADRDA: adr ? 'E' : 'D', LAND1: x.LAND1, LZONE: x.LZONE, XCPDK: adr ? 'X' : '' });
  d.nodes.toReversed().forEach((n, i) => { const x = get(db, 'KNA1', { KUNNR: n }, 'ADRNR', 'LAND1'); db.insert('VBPA', { VBELN: vbeln, POSNR: pos(0), PARVW: '1' + 'ABCD'[i], KUNNR: n, ADRNR: x.ADRNR, ADRDA: 'D', LAND1: x.LAND1, HITYP: 'A', HZUOR: pad(i + 1, 2) }); }); // the customer hierarchy as it is today, from the top
  if (!p.bstnk && kind === 'C') missing.unshift([pos(0), 'VBKD', 'BSTKD']); for (const [n, tab, f] of missing) db.insert('VBUV', { VBELN: vbeln, POSNR: n, ETENR: 0, TBNAM: tab, FDNAM: f, FEHGR: n === pos(0) ? '11' : '20', STATG: n === pos(0) ? '10' : '30' });
  for (const i of items) {
    const { row, cat, way } = i, noPrice = missing.some(m => m[0] === row.POSNR);
    if (cat.LFREL && FORWARD.includes(kind)) {
      let lines = promise(ctx, row, i.vdatu || vdatu, way.days, i.umv); if (whole || row.KZTLF === 'C') lines = lines.length > 1 ? [{ ...lines[0], ok: 0 }, { ...lines[1], ok: row.KWMENG }] : lines;
      if (held) lines = [{ on: lines.at(-1).on, want: row.KWMENG, ok: 0 }]; // nothing is promised while the credit is blocked
      row.KBMENG = r3(sum(lines, l => l.ok)); row.KLMENG = r3(row.KBMENG * i.umv); need(ctx, row.MATNR, row.WERKS, 'o', row.KLMENG); schedule(ctx, row, lines, i.ettyp, way.days);
    } else if (cat.ETERL) { row.KBMENG = row.KWMENG; schedule(ctx, row, [{ on: vdatu, want: row.KWMENG, ok: cat.LFREL ? row.KWMENG : 0 }], i.ettyp, 0); }
    if (i.serials?.length) { onOrder(ctx, { VBELN: vbeln, KUNNR: kunnr, VBTYP: kind, AUART: p.auart, VKORG: vkorg, VTWEG: vtweg, SPART: row.SPART }, row.POSNR, i.serials); row.ANZSN = i.serials.length; }
    db.insert('VBAP', row); const bill = ['B', 'C', 'I'].includes(cat.FKREL) ? 'A' : '';
    db.insert('VBUP', { VBELN: vbeln, POSNR: row.POSNR, LFSTA: cat.LFREL ? 'A' : '', LFGSA: cat.LFREL ? 'A' : '', FKSAA: bill, ABSTA: cat.LFREL || bill ? 'A' : '', GBSTA: 'A', RFSTA: 'ABG'.includes(kind) ? 'A' : '', RFGSA: 'ABG'.includes(kind) ? 'A' : '', BESTA: cat.LFREL ? (row.KBMENG >= row.KWMENG ? 'C' : row.KBMENG ? 'B' : 'A') : '', UVALL: noPrice ? 'A' : 'C', UVVLK: 'C', UVFAK: noPrice ? 'A' : 'C', UVPRS: noPrice ? 'A' : 'C' });
    if (i.old) { const f = fromBill ? 'M' : src.VBTYP; flow(ctx, { v: src.VBELN, pv: i.old.POSNR, n: vbeln, pn: row.POSNR, from: f, to: kind, q: i.base, meins: row.MEINS, vrkme: row.VRKME, value: row.NETWR, waers: waerk, matnr: row.MATNR, sign: back ? '-' : '+' }); if ('ABG'.includes(f)) referred(ctx, src, i.old); }
    if (p.ident !== false) db.insert('VAPMA', { MATNR: row.MATNR, VKORG: vkorg, TRVOG: t.TRVOG, AUDAT: audat, VTWEG: vtweg, SPART: '00', AUART: p.auart, KUNNR: kunnr, VKBUR: v.VKBUR, VKGRP: v.VKGRP, BSTNK: (p.bstnk || '').slice(0, 20), ERNAM: ctx.user, VBELN: vbeln, POSNR: row.POSNR, WERKS: row.WERKS });
  }
  for (const [f, k] of [['AG', kunnr], ...(kunwe !== kunnr ? [['WE', kunwe]] : [])]) db.insert('VAKPA', { KUNDE: k, PARVW: f, VKORG: vkorg, TRVOG: t.TRVOG, AUDAT: audat, VKBUR: v.VKBUR, VKGRP: v.VKGRP, VTWEG: vtweg, SPART: '00', AUART: p.auart, BSTNK: (p.bstnk || '').slice(0, 20), KUNNR: kunnr, ERNAM: ctx.user, VBELN: vbeln });
  const rel = items.some(i => i.cat.LFREL), bills = items.some(i => ['B', 'C', 'I'].includes(i.cat.FKREL)), full = missing.length === 0;
  db.insert('VBUK', { VBELN: vbeln, VBTYP: kind, LFSTK: rel ? 'A' : '', LFGSK: rel ? 'A' : '', FKSAK: bills ? 'A' : '', ABSTK: rel || bills ? 'A' : '', GBSTK: 'A', RFSTK: 'ABG'.includes(kind) ? 'A' : '', RFGSK: 'ABG'.includes(kind) ? 'A' : '', BESTK: rel ? worst(items.filter(i => i.cat.LFREL).map(i => i.row.KBMENG >= i.row.KWMENG ? 'C' : i.row.KBMENG ? 'B' : 'A')) : '', UVALL: missing.some(m => m[0] === pos(0)) ? 'A' : 'C', UVVLK: 'C', UVFAK: 'C', UVPRS: missing.some(m => m[2] === 'NETPR') ? 'A' : 'C', UVALS: missing.some(m => m[0] !== pos(0)) ? 'A' : 'C', UVGEK: full ? 'C' : 'A', SAPRL: '700', LSSTK: lifsk ? 'C' : '', FSSTK: faksk ? 'C' : '', ...cm });
  if (checked) credit(ctx, knkli, 'sauft', amount); if (rel && FORWARD.includes(kind)) requirements(ctx, { VBELN: vbeln, VBTYP: kind, AUART: p.auart, KUNNR: kunnr });
  for (const t of p.texts || []) if (t.posnr === undefined) writeText(ctx, 'VBBK', vbeln, t.id, t.lines); else writeText(ctx, 'VBBP', vbeln + items[t.posnr].row.POSNR, t.id, t.lines);
  if (plan) billingPlan(ctx, { vbeln, posnr: items[0].row.POSNR, ...plan, value: net, waerk, zterm: v.ZTERM, from: p.guebg || ctx.date, to: p.gueen || addDays(ctx.date, 364) });
  if (full && !held && (FORWARD.includes(kind) || kind === 'B' || kind === 'G')) message(ctx, 'V1', vbeln, t.KSCHL, kunnr, 'AG');
  return { vbeln, held, missing: missing.length, netwr: net, gross: amount, confirmed: items.map(i => i.row.KBMENG || 0), items: items.map(i => ({ posnr: i.row.POSNR, matnr: i.row.MATNR, menge: i.menge, werks: i.row.WERKS })) };
}

// How much of a quotation or contract item has been ordered
function referred(ctx, src, old) {
  const { db } = ctx, done = r3(sum(following(db, src.VBELN, old.POSNR, src.VBTYP === 'A' ? 'B' : 'C'), f => f.RFMNG)), target = r3((old.ZMENG || old.KWMENG) * old.UMVKZ / old.UMVKN), s = done >= target ? 'C' : 'B'; if (src.VBTYP === 'G' && done > r3(target * 1.0001)) ctx.error('V1', '695', `Target value from contract ${src.VBELN}, item ${old.POSNR} has been exceeded`);
  const end = src.VBTYP !== 'G' && s === 'B' ? 'C' : s; db.update('VBUP', { VBELN: src.VBELN, POSNR: old.POSNR }, { RFSTA: s, RFGSA: s, GBSTA: end });
  const all = db.select('VBUP', { VBELN: src.VBELN }, { fields: ['RFSTA', 'GBSTA'] }); db.update('VBUK', { VBELN: src.VBELN }, { RFSTK: worst(all.map(x => x.RFSTA)), RFGSK: worst(all.map(x => x.RFSTA)), GBSTK: worst(all.map(x => x.GBSTA)) });
}
// Periodic billing plan: one line per month or quarter, the last value takes the rounding
function billingPlan(ctx, { vbeln, posnr, months = 3, value, waerk, zterm, from, to }) {
  const nr = ctx.number('FPLA', '01'), dates = []; for (let y = +from.slice(0, 4), m = +from.slice(4, 6) + months - 1; ; m += months) { const yy = y + Math.floor(m / 12), mm = m % 12 + 1, last = addDays(`${yy}${pad(mm, 2)}01`, -1); if (last > addDays(to, 5) || dates.length > 24) break; dates.push(last); }
  if (!dates.length) dates.push(to); const each = r2(value / dates.length);
  ctx.db.insert('FPLA', { FPLNR: nr, FPTYP: '0', FPART: '02', BEDAT: from, ENDAT: to, VBELN: vbeln, PERIO: '02', AUTTE: 'X', BASISWRT: value });
  dates.forEach((d, i) => ctx.db.insert('FPLT', { FPLNR: nr, FPLTR: i + 1, FPTTP: '20', TETXT: '', FKDAT: d, FPFIX: '0', FAREG: '6', FPROZ: r2(100 / dates.length), WAERS: waerk, KURFP: 1, FAKWR: i === dates.length - 1 ? r2(value - each * i) : each, FAKSP: '', FKARV: 'F2', FKSAF: 'A', ZTERM: zterm, AFDAT: d, NFDAT: d }));
  ctx.db.update('VBKD', { VBELN: vbeln, POSNR: pos(0) }, { FPLNR: nr }); ctx.db.insert('VEDA', { VBELN: vbeln, VPOSN: pos(0), VLAUFZ: 12, VLAUEZ: '3', VINSDAT: from, VBEGDAT: from, VENDDAT: to, VUNTDAT: from, VKUESCH: '' });
}

/* VA02: { vbeln, vdatu, lifsk, faksk, bstnk, augru, confirm (the warning that the document is completed was accepted), items: [{ posnr, menge, vdatu, abgru, netpr }] } */
export function change(ctx, p) {
  const { db } = ctx, k = head(ctx, p.vbeln), u = get(db, 'VBUK', { VBELN: p.vbeln }), log = (t, w, set) => changed(ctx, 'VERKBELEG', p.vbeln, t, { VBELN: p.vbeln, ...w }, set), checked = !!k.KNKLI; if (u.GBSTK === 'C' && !p.items?.some(i => i.abgru === '') && !p.confirm) ctx.error('V1', '800', 'Document is complete');
  const kurrf = get(db, 'VBKD', { VBELN: p.vbeln, POSNR: pos(0) }, 'KURRF').KURRF, top = {}; for (const [a, f] of [['lifsk', 'LIFSK'], ['faksk', 'FAKSK'], ['bstnk', 'BSTNK'], ['vdatu', 'VDATU'], ['augru', 'AUGRU']]) if (p[a] !== undefined) top[f] = p[a];
  if (p.bstnk !== undefined) { log('VBKD', { POSNR: pos(0) }, { BSTKD: p.bstnk }); if (db.delete('VBUV', { VBELN: p.vbeln, TBNAM: 'VBKD', FDNAM: 'BSTKD' })) { const left = db.count('VBUV', { VBELN: p.vbeln }); db.update('VBUK', { VBELN: p.vbeln }, { UVALL: 'C', UVGEK: left ? 'A' : 'C' }); } }
  let delta = 0; const more = []; // free goods follow the item they belong to
  if (p.items) for (const it of p.items) if (it.menge !== undefined || it.abgru) for (const f of db.select('VBAP', { VBELN: p.vbeln, UEPOS: it.posnr, PSTYV: 'TANN', ABGRU: '' })) {
    if (p.items.some(x => x.posnr === f.POSNR)) continue; if (it.abgru) { more.push({ posnr: f.POSNR, abgru: it.abgru }); continue; }
    const o = get(db, 'VBAP', { VBELN: p.vbeln, POSNR: it.posnr }), g = gift(db, { vkorg: k.VKORG, vtweg: db.one('TVTA', { VKORG: k.VKORG, VTWEG: k.VTWEG, SPART: '00' }).VTWKO, kunnr: k.KUNNR, matnr: o.MATNR, meins: o.MEINS, date: k.ERDAT, base: r3(it.menge * o.UMVKZ / o.UMVKN) }), gone = r3(sum(following(db, p.vbeln, f.POSNR, 'J'), x => x.RFMNG)); if (g && g.menge >= gone && g.menge !== f.KWMENG) more.push({ posnr: f.POSNR, menge: g.menge });
  }
  for (const it of p.items ? [...p.items, ...more] : p.vdatu ? db.select('VBUP', { VBELN: p.vbeln, LFSTA: 'A' }, { fields: ['POSNR'] }).map(x => ({ posnr: x.POSNR, vdatu: p.vdatu })) : []) {
    const w = { VBELN: p.vbeln, POSNR: it.posnr }, row = get(db, 'VBAP', w) || ctx.error('V1', '331', `Item ${it.posnr} does not exist`), s = get(db, 'VBUP', w), umv = row.UMVKZ / row.UMVKN, sent = r3(sum(following(db, p.vbeln, it.posnr, 'J'), f => f.RFMNG) / umv), billed = s.FKSAA === 'C', invoiced = row.FKREL === 'A' ? r3((sum(following(db, p.vbeln, it.posnr, 'M'), f => f.RFMNG) - sum(following(db, p.vbeln, it.posnr, 'N'), f => f.RFMNG)) / umv) : billed ? row.KWMENG : 0; if (row.ABGRU && it.abgru !== '') continue;
    const open = r3(row.KBMENG - sent), was = r2(r3(row.KWMENG - sent) * row.CMPRE * kurrf), before = r2(r3(row.KWMENG - invoiced) * row.CMPRE * kurrf); // the value still to be delivered, and still to be invoiced
    if (it.abgru) {
      if (billed) ctx.error('V1', '518', `For item ${it.posnr}, the following has already been invoiced: ${invoiced} ${row.VRKME}`); log('VBAP', { POSNR: it.posnr }, { ABGRU: it.abgru }); const done = { ABSTA: 'C', GBSTA: 'C', ...(s.LFSTA && { LFSTA: 'C', LFGSA: 'C' }), ...(s.FKSAA && { FKSAA: 'C' }) }; db.update('VBUP', w, done);
      if (s.LFSTA && 'CI'.includes(k.VBTYP) && open > 0) need(ctx, row.MATNR, row.WERKS, 'o', -r3(open * umv)); if (checked && s.LFSTA) delta -= was; continue;
    }
    if (it.menge !== undefined && it.menge < sent) ctx.error('06', '074', `Quantity smaller than quantity delivered ${sent}`);
    const menge = it.menge ?? row.KWMENG, set = {};
    if (it.netpr !== undefined || menge !== row.KWMENG) {
      let conds = itemConditions(db, k.KNUMV, it.posnr); if (it.netpr !== undefined) { conds = conds.filter(c => !/^(K00|HI0|PR00|PN00|VA00)/.test(c.KSCHL)); conds.unshift({ KSCHL: 'PR00', KBETR: r2(it.netpr / umv), WAERS: k.WAERK, KKURS: 1, KPEIN: 1, KMEIN: row.MEINS, KNUMH: '', KHERK: 'C', MWSK1: '', KMPRS: 'X' }); if (!conds.some(c => isTax(c.KSCHL))) ctx.error('V1', '801', 'Pricing error: mandatory condition for tax is missing'); }
      const x = evaluate(conds, r3(menge * umv), { kurrf, date: ctx.date }); db.delete('KONV', { KNUMV: k.KNUMV, KPOSN: it.posnr }); writeConditions(db, k.KNUMV, it.posnr, x.rows);
      Object.assign(set, { NETWR: x.netwr, NETPR: perUnit(x.netwr, menge), KZWI1: x.kzwi1, KZWI2: x.kzwi2, MWSBP: x.mwsbp, WAVWR: x.wavwr, CMPRE: perUnit(r2(x.netwr + x.mwsbp), menge) }); if (menge !== row.KWMENG) Object.assign(set, { KWMENG: menge, LSMENG: row.LFREL ? menge : 0 });
      if (it.netpr !== undefined && db.delete('VBUV', { ...w, FDNAM: 'NETPR' })) { db.update('VBUP', w, { UVALL: 'C', UVFAK: 'C', UVPRS: 'C' }); if (!db.count('VBUV', { VBELN: p.vbeln, FDNAM: 'NETPR' })) db.update('VBUK', { VBELN: p.vbeln }, { UVALS: 'C', UVPRS: 'C', UVGEK: db.count('VBUV', { VBELN: p.vbeln }) ? 'A' : 'C' }); }
    }
    if (row.LFREL && (menge !== row.KWMENG || it.vdatu || p.recheck) && 'CI'.includes(k.VBTYP) && !(u.CMGST === 'B' && !p.recheck)) {
      need(ctx, row.MATNR, row.WERKS, 'o', -r3(open * umv)); const days = Math.ceil(db.one('TVRO', { ROUTE: row.ROUTE })?.TRAZT || 0), old = db.select('VBEP', w, { order: 'ETENR' }), want = r3(menge - sent), lines = want > 0 ? promise(ctx, { ...row, KWMENG: want, recheck: p.recheck }, it.vdatu || old[0].EDATU, days, umv) : []; let whole = lines; if (row.KZTLF === 'C' && lines.length > 1) whole = [{ ...lines[0], ok: 0 }, { ...lines[1], ok: want }];
      if (sent) whole = [{ on: old[0].EDATU, want: menge, ok: sent }, ...whole.map(l => ({ ...l, want: 0 }))]; else if (whole[0]) whole[0].want = menge; db.delete('VBEP', w); schedule(ctx, row, whole, old[0].ETTYP, days); if (it.vdatu && it.vdatu !== old[0].EDATU) ctx.changeDoc('VERKBELEG', p.vbeln, [{ tab: 'VBEP', key: db.mandt + p.vbeln + it.posnr + '0001', field: 'EDATU', old: old[0].EDATU, new: whole[0].on, ind: 'U' }]);
      set.KBMENG = r3(sum(whole, l => l.ok)); set.KLMENG = r3(set.KBMENG * umv); need(ctx, row.MATNR, row.WERKS, 'o', r3((set.KBMENG - sent) * umv)); db.update('VBUP', w, { BESTA: set.KBMENG >= menge ? 'C' : set.KBMENG ? 'B' : 'A', ...(sent && { LFSTA: sent >= menge ? 'C' : 'B', LFGSA: sent >= menge ? 'C' : 'B', GBSTA: sent >= menge ? 'C' : 'B' }) });
    }
    if (Object.keys(set).length) { const { KWMENG, NETPR, NETWR, ABGRU, ...quiet } = set; const loud = Object.fromEntries(Object.entries({ KWMENG, NETPR, NETWR }).filter(([, v]) => v !== undefined)); if (Object.keys(loud).length) log('VBAP', { POSNR: it.posnr }, loud); db.update('VBAP', w, { ...quiet, AEDAT: ctx.date }); }
    if (checked) delta = r2(delta + r2(r3(menge - invoiced) * (set.CMPRE ?? row.CMPRE) * kurrf) - before);
  }
  if (p.items) top.NETWR = r2(sum(db.select('VBAP', { VBELN: p.vbeln, ABGRU: '' }, { fields: ['NETWR'] }), x => x.NETWR));
  if (Object.keys(top).length) { log('VBAK', {}, top); db.update('VBAK', { VBELN: p.vbeln }, { AEDAT: ctx.date }); if ('LIFSK' in top || 'FAKSK' in top) db.update('VBUK', { VBELN: p.vbeln }, { ...('LIFSK' in top && { LSSTK: top.LIFSK ? 'C' : '' }), ...('FAKSK' in top && { FSSTK: top.FAKSK ? 'C' : '' }) }); }
  if (checked && delta) { credit(ctx, k.KNKLI, 'sauft', delta); if (delta > 0 && 'AD'.includes(u.CMGST) && u.CMGST) { const l = creditLine(ctx, k.KNKLI); if (l && l.used > l.KLIMK && u.CMGST !== 'D') hold(ctx, k, 'B'); } }
  orderStatus(ctx, p.vbeln); if (p.items || p.vdatu) requirements(ctx, k); return { vbeln: p.vbeln };
}
function hold(ctx, k, s) { changed(ctx, 'VERKBELEG', k.VBELN, 'VBUK', { VBELN: k.VBELN }, { CMGST: s }); }
// The header status follows from the items.
export function orderStatus(ctx, vbeln) {
  const { db } = ctx, all = db.select('VBUP', { VBELN: vbeln }, { fields: ['LFSTA', 'FKSAA', 'ABSTA', 'GBSTA', 'BESTA'] }), of = f => worst(all.map(x => x[f])); db.update('VBUK', { VBELN: vbeln }, { LFSTK: of('LFSTA'), LFGSK: of('LFSTA'), FKSAK: of('FKSAA'), ABSTK: of('ABSTA'), GBSTK: of('GBSTA'), BESTK: of('BESTA'), AEDAT: ctx.date });
}

// VKM3: releases orders that the credit check stopped. The stock is checked again at that moment.
export function release(ctx, p) {
  const { db } = ctx, u = get(db, 'VBUK', { VBELN: p.vbeln }) || ctx.error('V1', '302', `SD document ${p.vbeln} is not in the database or has been archived`); if (u.CMGST !== 'B') ctx.error('00', '398', `Document ${p.vbeln} is not blocked by the credit check`);
  const k = head(ctx, p.vbeln); hold(ctx, k, 'D'); db.update('VBAK', { VBELN: p.vbeln }, { CMFRE: ctx.date, CMNGV: addDays(ctx.date, 14) });
  if (u.GBSTK !== 'C') change(ctx, { vbeln: p.vbeln, recheck: true, items: db.select('VBUP', { VBELN: p.vbeln, LFSTA: ['A', 'B'] }, { fields: ['POSNR'] }).map(x => ({ posnr: x.POSNR })) });
  if (!db.count('VBUV', { VBELN: p.vbeln }) && !db.count('NAST', { KAPPL: 'V1', OBJKY: p.vbeln })) message(ctx, 'V1', p.vbeln, 'BA00', k.KUNNR, 'AG'); return { vbeln: p.vbeln };
}
const only = (types, fn) => tx((ctx, p) => { const t = ctx.db.one('TVAK', { AUART: p.auart }); if (!t || !types.includes(t.VBTYP)) ctx.error('V1', '355', `Process sales document type ${p.auart} with transaction ${ctx.tcode}`); return fn(ctx, p); });
export const handlers = { VA01: only('CIHKL', create), VA21: only('B', create), VA41: only('G', create), VA02: tx(change), VA42: tx(change), VKM3: tx(release) };
export { byNumber };
/* Long texts. The header says who wrote it and how many lines it has (STXH). The lines themselves are packed in STXL in a form that only SAP reads, so they are not here. */
function writeText(ctx, object, name, id, lines) { ctx.db.insert('STXH', { TDOBJECT: object, TDNAME: name, TDID: id, TDSPRAS: 'E', TDFRELES: '700', TDFUSER: ctx.user, TDFDATE: ctx.date, TDFTIME: ctx.time, TDLRELES: '700', TDLUSER: ctx.user, TDLDATE: ctx.date, TDLTIME: ctx.time, TDVERSION: '00001', TDFORM: 'SYSTEM', TDOSPRAS: 'E', TDTXTLINES: pad(lines, 5) }); }
// A delivery takes over the shipping instructions and notes of the first order
export function textsOf(ctx, vbeln, from) { for (const t of ctx.db.select('STXH', { TDOBJECT: 'VBBK', TDNAME: from })) writeText(ctx, 'VBBK', vbeln, t.TDID, +t.TDTXTLINES); }
