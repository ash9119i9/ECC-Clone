// Invoices, credit and debit memos, their cancellation, and the transfer to accounting.
import { pad, r2, r3, sum } from '../../core/util.js';
import { clear, openItem, post, storedRate } from '../../modules/fi-post.js';
import { terms } from '../../modules/fi.js';
import { exportData } from './trade.js';
import { evaluate, itemConditions, rate, writeConditions } from './pricing.js';
import { credit, flow, following, get, message, pos, tx, worst } from './document.js';

const CREDIT = 'OS6', awkey = v => ({ AWTYP: 'VBRK', AWKEY: v });
export const accountingDoc = (db, vbeln) => get(db, 'BKPF', awkey(vbeln), 'BUKRS', 'BELNR', 'GJAHR');
// The accounting document takes the number of the invoice: document type RV has an external number range.
const numbered = (ctx, vbeln) => { const c = Object.create(ctx); c.number = (o, nr, x) => o === 'RF_BELEG' && nr === '00' ? vbeln : ctx.number(o, nr, x); return c; };

const range = (bukrs, t) => bukrs === '2000' ? 'Z7' : t.NUMKI; // company 2000 numbers its invoices apart, set by the user exit in RV60AFZZ
const ITEM = 'VBELN POSNR UEPOS MATNR WERKS KWMENG ZMENG UMVKZ UMVKN KTGRM VRKME MEINS NTGEW BRGEW GEWEI ARKTX MATKL PSTYV PRODH VSTEL SPART TAXM1 TAXM2 TAXM3 SKTOF KONDM SHKZG PRCTR CMPRE CUOBJ MATWA VOLUM VOLEH EAN11 MVGR1'.split(' ');
/* One invoice. items: [{ o: order item, k: order header, q: base units, l: delivery item, plan: billing plan line }] */
function invoice(ctx, { items, fkart, fkdat, block }) {
  const { db } = ctx, t = db.one('TVFK', { FKART: fkart }) || ctx.error('VF', '312', `Billing type ${fkart} is not defined`), { k } = items[0], b = get(db, 'VBKD', { VBELN: k.VBELN, POSNR: pos(0) }), a = get(db, 'KNA1', { KUNNR: k.KUNNR }, 'LAND1', 'REGIO', 'VBUND', 'ADRNR', 'STCEG', 'FAKSD'), local = 'INR', kurrf = rate(ctx, k.WAERK, local, fkdat), bukrs = k.BUKRS_VF || k.VKORG;
  if (a.FAKSD) ctx.error('VF', '064', `Document ${k.KUNNR} is blocked for billing`);
  const vbeln = ctx.number('RV_BELEG', range(bukrs, t)), knumv = ctx.number('KONV', '01'), { gjahr, monat } = ctx.fiscal(bukrs, fkdat), id = { VBELN: vbeln }, rows = [], ref = items[0].l ? 'L' : items[0].plan ? 'D' : 'A', plant = db.one('T001W', { WERKS: items[0].o.WERKS }), we = get(db, 'VBPA', { VBELN: k.VBELN, POSNR: pos(0), PARVW: 'WE' });
  items.forEach(({ o, k: ko, q, l, plan }, i) => {
    const whole = r3((o.KWMENG || o.ZMENG) * o.UMVKZ / o.UMVKN), posnr = l ? l.POSNR : o.POSNR, conds = itemConditions(db, ko.KNUMV, o.POSNR); if (plan) { const c = conds.find(c => c.KSCHL === 'PR00'); c.KBETR = plan.FAKWR; } if (!conds.length) ctx.error('VF', '073', `Pricing error in item ${o.POSNR}`);
    const x = evaluate(conds, q, { share: q / whole, cost: l && l.WAVWR, kurrf, date: fkdat }), keys = {}; for (const c of x.rows) if (c.KVSL1 && !c.KVSL1.startsWith('JO')) c.SAKN1 = keys[c.KVSL1] = db.one('C001', { KAPPL: 'V', KSCHL: 'KOFI', KTOPL: 'RPCA', VKORG: k.VKORG, KTGRD: b.KTGRD, KTGRM: o.KTGRM, KVSL1: c.KVSL1 })?.SAKN1 || ''; writeConditions(db, knumv, posnr, x.rows, { KSTEU: 'D' });
    const fkimg = l ? l.LFIMG : r3(q * o.UMVKN / o.UMVKZ), part = v => r3(v / whole * q);
    const row = { ...id, POSNR: posnr, UEPOS: (l || o).UEPOS, FKIMG: fkimg, VRKME: o.VRKME, UMVKZ: o.UMVKZ, UMVKN: o.UMVKN, MEINS: o.MEINS, SMENG: 0, FKLMG: q, LMENG: q, NTGEW: part(o.NTGEW), BRGEW: part(o.BRGEW), GEWEI: o.GEWEI, VOLUM: part(o.VOLUM), VOLEH: o.VOLEH, EAN11: o.EAN11, MVGR1: o.MVGR1, KVGR1: ko.KVGR1, KVGR2: ko.KVGR2, KONDA_AUFT: b.KONDA, BZIRK_AUFT: b.BZIRK, PLTYP_AUFT: b.PLTYP, PRSDT: b.PRSDT, FBUDA: fkdat, KURSK: b.KURSK, NETWR: x.netwr, VBELV: ko.VBELN, POSNV: o.POSNR, VGBEL: l ? l.VBELN : ko.VBELN, VGPOS: l ? l.POSNR : o.POSNR, VGTYP: l ? 'J' : ko.VBTYP, AUBEL: ko.VBELN, AUPOS: o.POSNR, AUREF: '', MATNR: o.MATNR, ARKTX: o.ARKTX, PMATN: o.MATNR, MATKL: o.MATKL, PSTYV: o.PSTYV, PRODH: o.PRODH, VSTEL: o.VSTEL, SPART: o.SPART, WERKS: o.WERKS, ALAND: 'IN', WKREG: plant.REGIO, TAXM1: o.TAXM1, TAXM2: o.TAXM2, TAXM3: o.TAXM3, PRSFD: 'X', SKTOF: o.SKTOF, SKFBP: x.skfbp, KONDM: o.KONDM, KTGRM: o.KTGRM, VKGRP: ko.VKGRP, VKBUR: ko.VKBUR, SPARA: '00', SHKZG: o.SHKZG, ERNAM: ctx.user, ERDAT: ctx.date, ERZET: ctx.time, LGORT: l?.LGORT, WAVWR: x.wavwr, KZWI1: x.kzwi1, KZWI2: x.kzwi2,
      STCUR: kurrf, PRCTR: o.PRCTR, MATWA: o.MATWA || o.MATNR, CUOBJ: o.CUOBJ, BONBA: x.kzwi2, KOKRS: '1000', CMPRE: o.CMPRE, AUTYP: ko.VBTYP, KDGRP_AUFT: b.KDGRP, VKORG_AUFT: ko.VKORG, VTWEG_AUFT: ko.VTWEG, LLAND_AUFT: we.LAND1, AUGRU_AUFT: ko.AUGRU, MWSBP: x.mwsbp, BRTWR: x.brtwr, MWSKZ: x.mwskz, ...(plan && { FPLNR: plan.FPLNR, FPLTR: plan.FPLTR, FAREG: '1', PEROP_BEG: '', PEROP_END: '' }) };
    db.insert('VBRP', row); rows.push({ row, x, keys, o, ko, l, plan, q });
    const f = { q, meins: o.MEINS, vrkme: o.VRKME, value: x.netwr, waers: k.WAERK, matnr: o.MATNR, n: vbeln, pn: posnr, to: t.VBTYP, fktyp: ref, sign: t.VBTYP === 'U' ? '' : '+' }; if (l) flow(ctx, { v: l.VBELN, pv: l.POSNR, from: 'J', ...f }); flow(ctx, { v: ko.VBELN, pv: o.POSNR, from: ko.VBTYP, stufe: l ? 1 : 0, ...(plan && { fplnr: plan.FPLNR, fpltr: plan.FPLTR }), ...f });
    if (t.VBTYP === 'U') return;
    db.insert('VRPMA', { MATNR: o.MATNR, VKORG: k.VKORG, FKDAT: fkdat, VTWEG: k.VTWEG, FKART: fkart, KUNNR: we.KUNNR, KUNAG: k.KUNNR, VBTYP: t.VBTYP, ERNAM: ctx.user, VBELN: vbeln, POSNR: posnr, FKTYP: ref }); if (ko.KNKLI) credit(ctx, ko.KNKLI, 'sauft', -r2(o.CMPRE * fkimg * b.KURSK)); });
  if (t.VBTYP !== 'U') billed(ctx, rows, 'C');
  const net = r2(sum(rows, r => r.row.NETWR)), tax = r2(sum(rows, r => r.row.MWSBP));
  const h = { ...id, FKART: fkart, FKTYP: ref, VBTYP: t.VBTYP, WAERK: k.WAERK, VKORG: k.VKORG, VTWEG: k.VTWEG, KALSM: 'ZGSTIN', KNUMV: knumv, VSBED: k.VSBED, FKDAT: fkdat, GJAHR: gjahr, POPER: pad(monat, 3), KDGRP: b.KDGRP, KONDA: b.KONDA, STCEG: a.STCEG, BZIRK: b.BZIRK, PLTYP: b.PLTYP, INCO1: b.INCO1, INCO2: b.INCO2, RFBSK: t.VBTYP === 'U' ? 'D' : '', KURRF: kurrf, ZTERM: CREDIT.includes(t.VBTYP) ? '' : b.ZTERM, KTGRD: b.KTGRD, LAND1: we.LAND1, REGIO: a.REGIO, BUKRS: bukrs, TAXK1: k.TAXK1, NETWR: net, ERNAM: ctx.user, ERZET: ctx.time, ERDAT: ctx.date, KUNRG: k.KUNNR, KUNAG: k.KUNNR, STWAE: local, SPART: '00', KKBER: k.KKBER, KNKLI: k.KNKLI, CMWAE: k.KNKLI ? local : '', CMKUF: k.KNKLI ? kurrf : 0, BSTNK_VF: k.BSTNK, VBUND: a.VBUND, KAPPL: 'V', LANDTX: 'IN', XBLNR: vbeln, ZUONR: k.VBELN, MWSBK: tax, FKSTO: '', KURRF_DAT: fkdat, MSCHL: '' };
  if (ref === 'L' && t.VBTYP === 'M' && we.LAND1 !== 'IN') h.EXNUM = exportData(ctx, { waers: k.WAERK, items: rows.map(({ row }) => ({ posnr: row.POSNR, matnr: row.MATNR, werks: row.WERKS, value: row.NETWR, pstyv: row.PSTYV })) });
  db.insert('VBRK', h); db.insert('VBUK', { ...id, VBTYP: t.VBTYP, BUCHK: t.VBTYP === 'U' ? '' : 'A', RELIK: '', GBSTK: '', UVALL: 'C', UVFAK: 'C', UVPRS: 'C', SAPRL: '700' }); for (const f of ['AG', 'RE', 'RG', 'WE']) { const x = f === 'WE' ? we : a, kunnr = f === 'WE' ? we.KUNNR : k.KUNNR; db.insert('VBPA', { ...id, POSNR: pos(0), PARVW: f, KUNNR: kunnr, ADRNR: we.XCPDK ? we.ADRNR : x.ADRNR, LAND1: x.LAND1, XCPDK: we.XCPDK, ADRDA: we.XCPDK ? 'E' : 'D' }); }
  db.insert('VRKPA', { KUNDE: k.KUNNR, PARVW: 'RG', VKORG: k.VKORG, FKDAT: fkdat, VTWEG: k.VTWEG, FKART: fkart, KUNNR: we.KUNNR, KUNAG: k.KUNNR, VBTYP: t.VBTYP, ERNAM: ctx.user, VBELN: vbeln, FKTYP: ref }); message(ctx, 'V3', vbeln, t.KSCHL, k.KUNNR, 'RE');
  const status = t.VBTYP === 'U' ? 'D' : block ? stop(ctx, vbeln, 'A') : transfer(ctx, h, rows.map(r => ({ i: r.row, conds: r.x.rows }))); return { vbeln, gross: r2(net + tax), net, status, kunnr: k.KUNNR, fkdat, waerk: k.WAERK, bukrs, zterm: b.ZTERM };
}
// Marks the source items as invoiced (C) or, after a cancellation, as not invoiced (A), and brings the document status in line
function billed(ctx, rows, s) {
  const { db } = ctx, docs = new Map(); for (const { o, ko, l, plan } of rows) {
    let now = s; if (plan) { db.update('FPLT', { FPLNR: plan.FPLNR, FPLTR: plan.FPLTR }, { FKSAF: s }); now = worst(db.select('FPLT', { FPLNR: plan.FPLNR }, { fields: ['FKSAF'] }).map(x => x.FKSAF)); }
    const v = l ? l.VBELN : ko.VBELN; if (!docs.has(v)) docs.set(v, { l, all: db.select('VBUP', { VBELN: v }, { fields: ['POSNR', l ? 'FKSTA' : 'FKSAA', 'LFSTA', 'GBSTA'] }) }); const u = docs.get(v).all.find(x => x.POSNR === (l ? l.POSNR : o.POSNR)); u.now = now; u[l ? 'FKSTA' : 'FKSAA'] = now; u.GBSTA = l ? (now === 'C' ? 'C' : 'B') : u.LFSTA && u.LFSTA !== 'C' ? 'B' : now;
  }
  for (const [v, { l, all }] of docs) {
    const f = l ? 'FKSTA' : 'FKSAA', mine = all.filter(u => u.now); if (mine.length === all.length && mine.every(u => u.now === mine[0].now && u.GBSTA === mine[0].GBSTA)) db.update('VBUP', { VBELN: v }, { [f]: mine[0].now, GBSTA: mine[0].GBSTA }); else for (const u of mine) db.update('VBUP', { VBELN: v, POSNR: u.POSNR }, { [f]: u.now, GBSTA: u.GBSTA });
    db.update('VBUK', { VBELN: v }, { [l ? 'FKSTK' : 'FKSAK']: worst(all.map(u => u[f])), GBSTK: worst(all.map(u => u.GBSTA)) });
  }
}
function stop(ctx, vbeln, s) { ctx.db.update('VBRK', { VBELN: vbeln }, { RFBSK: s }); ctx.db.update('VBUK', { VBELN: vbeln }, { BUCHK: 'A' }); return s; }

// Revenue account determination and the accounting document. Without an account the invoice waits (RFBSK B), as VFX3 shows it.
function transfer(ctx, h, known) {
  const { db } = ctx, minus = CREDIT.includes(h.VBTYP), items = known || db.select('VBRP', { VBELN: h.VBELN }, { order: 'POSNR' }).map(i => ({ i, conds: db.select('KONV', { KNUMV: h.KNUMV, KPOSN: i.POSNR }, { order: 'STUNR, ZAEHK' }) })), kurrf = h.KURRF, own = minus ? 'S' : 'H', lines = [], taxes = new Map();
  for (const { i, conds } of items) for (const c of conds) {
    if (c.KSTAT || !c.KVSL1 || (!c.KWERT && c.KOAID !== 'D')) continue;
    if (c.KOAID === 'D') { const ktosl = c.KVSL1, k = ktosl + c.MWSK1, x = taxes.get(k) || { mwskz: c.MWSK1, ktosl, kschl: c.KSCHL, kbetr: c.KBETR, base: 0, tax: 0 }; x.base = r2(x.base + c.KAWRT); x.tax = r2(x.tax + c.KWERT); taxes.set(k, x); continue; }
    const hkont = db.one('C001', { KAPPL: 'V', KSCHL: 'KOFI', KTOPL: 'RPCA', VKORG: h.VKORG, KTGRD: h.KTGRD, KTGRM: i.KTGRM, KVSL1: c.KVSL1 })?.SAKN1; if (!hkont) return stop(ctx, h.VBELN, 'B'); if (!known && c.SAKN1 !== hkont) db.update('KONV', { KNUMV: c.KNUMV, KPOSN: c.KPOSN, STUNR: c.STUNR, ZAEHK: c.ZAEHK }, { SAKN1: hkont });
    const s = c.KWERT < 0 ? (own === 'H' ? 'S' : 'H') : own; lines.push({ bschl: s === 'S' ? '40' : '50', shkzg: s, koart: 'S', hkont, wrbtr: Math.abs(c.KWERT), mwskz: i.MWSKZ, ktosl: c.KVSL1, zuonr: h.ZUONR, prctr: i.PRCTR, VBEL2: i.AUBEL, POSN2: i.AUPOS, VBELN: h.VBELN, XAUTO: 'X', VBUND: h.VBUND });
  }
  const tax = [...taxes.values()].map(x => ({ ...x, hkont: x.tax ? db.one('T030K', { KTOPL: 'RPCA', KTOSL: x.ktosl, MWSKZ: x.mwskz })?.KONTS : '' })); if (tax.some(x => x.tax && !x.hkont)) return stop(ctx, h.VBELN, 'B');
  for (const x of tax) if (x.tax) lines.push({ bschl: own === 'S' ? '40' : '50', shkzg: own, koart: 'S', hkont: x.hkont, wrbtr: x.tax, mwskz: x.mwskz, ktosl: x.ktosl, VBELN: h.VBELN, XAUTO: 'X' });
  const total = r2(sum(lines, l => l.shkzg === 'H' ? l.wrbtr : -l.wrbtr)); if (!total) { db.update('VBRK', { VBELN: h.VBELN }, { RFBSK: 'D' }); db.update('VBUK', { VBELN: h.VBELN }, { BUCHK: '' }); return 'D'; } // nothing to post
  const guest = get(db, 'VBPA', { VBELN: h.VBELN, POSNR: pos(0), PARVW: 'AG' }, 'XCPDK', 'ADRNR'), who = guest?.XCPDK && db.one('ADRC', { ADDRNUMBER: guest.ADRNR }), bsec = who && { NAME1: who.NAME1, ORT01: who.CITY1, LAND1: who.COUNTRY, REGIO: who.REGION, SPRAS: 'E', ADRNR: '' }; // the name and address of a one-time customer go with the document
  const knb1 = get(db, 'KNB1', { KUNNR: h.KUNRG, BUKRS: h.BUKRS }, 'KNRZE') || {}, kunnr = knb1.KNRZE || h.KUNRG, due = minus ? { zfbdt: h.FKDAT } : terms(ctx, h.ZTERM, { bldat: h.FKDAT, budat: h.FKDAT }), codes = [...new Set(tax.map(x => x.mwskz))];
  try {
    const doc = post(numbered(ctx, h.VBELN), { bukrs: h.BUKRS, blart: 'RV', bldat: h.FKDAT, budat: h.FKDAT, waers: h.WAERK, kursf: kurrf, xblnr: h.XBLNR, awtyp: 'VBRK', awkey: h.VBELN, glvor: 'SD00',
      lines: [{ bschl: minus ? '11' : '01', shkzg: minus ? 'H' : 'S', koart: 'D', kunnr, wrbtr: Math.abs(total), mwskz: codes.length > 1 ? '**' : codes[0], ...due, zuonr: h.ZUONR, FILKD: kunnr !== h.KUNRG ? h.KUNRG : '', VBELN: h.VBELN, KKBER: h.KKBER, ...(bsec && { bsec }) }, ...lines], taxes: tax.map(x => ({ mwskz: x.mwskz, hkont: x.hkont, shkzg: own, hwbas: r2(x.base * kurrf), hwste: r2(x.tax * kurrf), ktosl: x.ktosl, kschl: x.kschl, kbetr: x.kbetr })) });
    const booked = h.WAERK === 'INR' ? Math.abs(total) : get(db, 'BSEG', { ...idOf(doc), BUZEI: '001' }, 'DMBTR').DMBTR; if (h.KNKLI || db.count('KNKK', { KUNNR: kunnr })) credit(ctx, h.KNKLI || kunnr, 'skfor', minus ? -booked : booked);
  } catch (e) { if (!e.sap) throw e; return stop(ctx, h.VBELN, ''); } // error in the accounting interface: the invoice stays on the list of VFX3
  db.update('VBRK', { VBELN: h.VBELN }, { RFBSK: 'C' }); db.update('VBUK', { VBELN: h.VBELN }, { BUCHK: 'C' }); return 'C';
}
const idOf = d => ({ BUKRS: d.bukrs, BELNR: d.belnr, GJAHR: d.gjahr });

// ---- What waits for an invoice. CROSS JOIN and the plus sign make SQLite start with the few open documents, not with all of them.
export const deliveriesToBill = (db, date, vkorg) => db.query(`SELECT h."VBELN" vbeln, h."WADAT_IST" gi FROM "VBUK" u CROSS JOIN "LIKP" h ON h."MANDT"=u."MANDT" AND h."VBELN"=u."VBELN" WHERE u."MANDT"=? AND u."FKSTK" IN ('A','B') AND u."WBSTK"='C' AND h."FAKSK"='' AND h."VKORG"=? AND h."WADAT_IST"<=? ORDER BY +h."VBELN"`, db.mandt, vkorg, date)
  .filter(x => !db.query(`SELECT 1 x FROM "LIPS" l JOIN "VBAK" k ON k."MANDT"=l."MANDT" AND k."VBELN"=l."VGBEL" JOIN "VBUK" u ON u."MANDT"=k."MANDT" AND u."VBELN"=k."VBELN" WHERE l."MANDT"=? AND l."VBELN"=? AND (k."FAKSK"<>'' OR u."UVPRS"='A') LIMIT 1`, db.mandt, x.vbeln).length).map(x => x.vbeln);
export const ordersToBill = (db, vkorg) => db.query(`SELECT k."VBELN" vbeln FROM "VBUK" u CROSS JOIN "VBAK" k ON k."MANDT"=u."MANDT" AND k."VBELN"=u."VBELN" WHERE u."MANDT"=? AND u."FKSAK"='A' AND k."FAKSK"='' AND k."VKORG"=? AND k."VBTYP" IN ('C','H','K','L') ORDER BY +k."VBELN"`, db.mandt, vkorg).map(x => x.vbeln);
export const planToBill = (db, date) => db.query(`SELECT h."VBELN" vbeln, t."FPLTR" fpltr, t."FPLNR" fplnr FROM "FPLT" t CROSS JOIN "FPLA" h ON h."MANDT"=t."MANDT" AND h."FPLNR"=t."FPLNR" JOIN "VBAK" k ON k."MANDT"=h."MANDT" AND k."VBELN"=h."VBELN" WHERE t."MANDT"=? AND t."FKSAF"='A' AND t."FKDAT"<=? AND t."FAKSP"='' AND k."FAKSK"='' ORDER BY 1, 2`, db.mandt, date);

export const billable = (db, vbeln) => !get(db, 'LIKP', { VBELN: vbeln }, 'FAKSK').FAKSK && !db.select('LIPS', { VBELN: vbeln }, { fields: ['VGBEL'] }).some(l => get(db, 'VBAK', { VBELN: l.VGBEL }, 'FAKSK').FAKSK || get(db, 'VBUK', { VBELN: l.VGBEL }, 'UVPRS').UVPRS === 'A') && db.count('LIPS', { VBELN: vbeln, FKREL: 'A' }) > 0;
function fromDelivery(ctx, vbeln, fkart, more) {
  const { db } = ctx, u = get(db, 'VBUK', { VBELN: vbeln }), h = get(db, 'LIKP', { VBELN: vbeln }), pro = fkart === 'F8'; if (!pro && u.WBSTK !== 'C') ctx.error('VF', '066', 'Goods issue has not been posted for the delivery'); if (!pro && h.FAKSK) ctx.error('VF', '014', 'The document is blocked for billing'); if (!pro && !u.FKSTK) ctx.error('VF', '016', 'The document is not relevant for billing'); if (!pro && u.FKSTK === 'C') ctx.error('VF', '017', 'The document has already been fully invoiced');
  const heads = new Map(), todo = new Set(db.select('VBUP', { VBELN: vbeln, ...(!pro && { FKSTA: 'A' }) }, { fields: ['POSNR'] }).map(x => x.POSNR)), items = db.select('LIPS', { VBELN: vbeln, FKREL: 'A' }, { order: 'POSNR', fields: ['VBELN', 'POSNR', 'UEPOS', 'VGBEL', 'VGPOS', 'LFIMG', 'LGMNG', 'WAVWR', 'LGORT'] }).filter(l => l.LGMNG && todo.has(l.POSNR)).map(l => { if (!heads.has(l.VGBEL)) heads.set(l.VGBEL, get(db, 'VBAK', { VBELN: l.VGBEL })); return { l, o: get(db, 'VBAP', { VBELN: l.VGBEL, POSNR: l.VGPOS }, ...ITEM), k: heads.get(l.VGBEL), q: l.LGMNG }; });
  if (!items.length) ctx.error('VF', '017', 'The document has already been fully invoiced'); if (items.some(i => i.k.FAKSK && !pro)) ctx.error('VF', '064', `Document ${items.find(i => i.k.FAKSK).k.VBELN} is blocked for billing`); return invoice(ctx, { items, fkart: fkart || 'F2', fkdat: ctx.date, ...more });
}
function fromOrder(ctx, vbeln, fkart, more) {
  const { db } = ctx, k = get(db, 'VBAK', { VBELN: vbeln }) || ctx.error('VF', '033', `Document ${vbeln} does not exist`); if (k.FAKSK) ctx.error('VF', '064', `Document ${vbeln} is blocked for billing`); const type = fkart || db.one('TVAK', { AUART: k.AUART }).FKARA || ctx.error('VF', '016', 'The document is not relevant for billing');
  const items = db.select('VBAP', { VBELN: vbeln, ABGRU: '', FKREL: ['B', 'C'] }, { order: 'POSNR' }).filter(o => get(db, 'VBUP', { VBELN: vbeln, POSNR: o.POSNR }, 'FKSAA').FKSAA === 'A').map(o => ({ o, k, q: r3(o.KWMENG * o.UMVKZ / o.UMVKN) })); if (!items.length) ctx.error('VF', '017', 'The document has already been fully invoiced'); return invoice(ctx, { items, fkart: type, fkdat: ctx.date, ...more });
}
function fromPlan(ctx, x, more) { const { db } = ctx, k = get(db, 'VBAK', { VBELN: x.vbeln }), o = get(db, 'VBAP', { VBELN: x.vbeln }), plan = get(db, 'FPLT', { FPLNR: x.fplnr, FPLTR: x.fpltr }); return invoice(ctx, { items: [{ o, k, plan, q: 1 }], fkart: plan.FKARV, fkdat: ctx.date, ...more }); }

// VF01: { vbeln: delivery or order, fkart, fkdat, block } one document at a time
function VF01(ctx, p) { const more = { ...(p.fkdat && { fkdat: p.fkdat }), block: p.block }; return ctx.db.count('LIKP', { VBELN: p.vbeln }) ? fromDelivery(ctx, p.vbeln, p.fkart, more) : fromOrder(ctx, p.vbeln, p.fkart, more); }
// VF04: { vkorg, fkdat, skip: [deliveries left out by the user] } the billing due list, one invoice per delivery, order or billing plan date
function VF04(ctx, p) {
  const date = p.fkdat || ctx.date, more = { fkdat: date }, skip = new Set(p.skip || []), out = []; for (const v of deliveriesToBill(ctx.db, date, p.vkorg)) if (!skip.has(v)) out.push(fromDelivery(ctx, v, 'F2', more)); for (const v of ordersToBill(ctx.db, p.vkorg)) if (!skip.has(v)) out.push(fromOrder(ctx, v, '', more)); if (p.vkorg === '1000') for (const x of planToBill(ctx.db, date)) out.push(fromPlan(ctx, x, more)); return { invoices: out };
}
/* VF02: { vbeln, ktgrd, release } changes the account assignment group and sends the invoice to accounting again */
function VF02(ctx, p) {
  const h = get(ctx.db, 'VBRK', { VBELN: p.vbeln }) || ctx.error('VF', '041', `Billing document ${p.vbeln} does not exist`); if (h.RFBSK === 'C') ctx.error('VF', '059', 'The document has already been passed on to accounting'); if (['E', 'D'].includes(h.RFBSK)) ctx.error('VF', '060', 'The document is not relevant for accounting');
  if (p.ktgrd) { ctx.updateLogged('FAKTBELEG', p.vbeln, 'VBRK', { VBELN: p.vbeln }, { KTGRD: p.ktgrd }); h.KTGRD = p.ktgrd; } return { vbeln: p.vbeln, status: p.release ? transfer(ctx, h) : h.RFBSK, kunnr: h.KUNRG, bukrs: h.BUKRS, fkdat: h.FKDAT, zterm: h.ZTERM };
}
/* VF11: cancels an invoice with a document of its own: { vbeln, fkdat } */
function VF11(ctx, p) {
  const { db } = ctx, h = get(db, 'VBRK', { VBELN: p.vbeln }) || ctx.error('VF', '041', `Billing document ${p.vbeln} does not exist`), t = db.one('TVFK', { FKART: h.FKART }), date = p.fkdat || ctx.date; if (h.FKSTO || h.SFAKN) ctx.error('VF', '128', 'Billing document is already cancelled'); if (!t.FKARTS) ctx.error('VF', '522', `You can only cancel billing type ${h.FKART} with a billing type`);
  const s = db.one('TVFK', { FKART: t.FKARTS }), items = db.select('VBRP', { VBELN: p.vbeln }, { order: 'POSNR' }), old = accountingDoc(db, p.vbeln); if (old && db.select('BSEG', { ...old, KOART: 'D' }, { fields: ['AUGBL'] })[0].AUGBL) ctx.error('VF', '193', `The billing document ${p.vbeln} is already cleared.`);
  const vbeln = ctx.number('RV_BELEG', range(h.BUKRS, s)), knumv = ctx.number('KONV', '01'), { gjahr, monat } = ctx.fiscal(h.BUKRS, date), by = { ERNAM: ctx.user, ERDAT: ctx.date, ERZET: ctx.time }, { MANDT, ...copy } = h;
  db.insert('VBRK', { ...copy, ...by, VBELN: vbeln, FKART: t.FKARTS, VBTYP: s.VBTYP, KNUMV: knumv, FKDAT: date, GJAHR: gjahr, POPER: pad(monat, 3), SFAKN: p.vbeln, XBLNR: vbeln, RFBSK: old ? 'C' : 'E' }); db.insert('VBUK', { VBELN: vbeln, VBTYP: s.VBTYP, BUCHK: old ? 'C' : '', UVALL: 'C', UVFAK: 'C', UVPRS: 'C', SAPRL: '700' });
  for (const { MANDT, KNUMV, ...k } of db.select('KONV', { KNUMV: h.KNUMV })) db.insert('KONV', { ...k, KNUMV: knumv }); for (const { MANDT, VBELN, ...x } of db.select('VBPA', { VBELN: p.vbeln })) db.insert('VBPA', { ...x, VBELN: vbeln });
  const back = []; for (const { MANDT, VBELN, ...i } of items) {
    db.insert('VBRP', { ...i, ...by, VBELN: vbeln }); const f = { n: vbeln, pn: i.POSNR, to: s.VBTYP, q: i.FKLMG, meins: i.MEINS, vrkme: i.VRKME, value: i.NETWR, waers: h.WAERK, matnr: i.MATNR, sign: '-', fktyp: h.FKTYP }, l = h.FKTYP === 'L' && get(db, 'LIPS', { VBELN: i.VGBEL, POSNR: i.VGPOS }), o = get(db, 'VBAP', { VBELN: i.AUBEL, POSNR: i.AUPOS }), ko = get(db, 'VBAK', { VBELN: i.AUBEL }), plan = h.FKTYP === 'D' && { FPLNR: i.FPLNR, FPLTR: i.FPLTR };
    flow(ctx, { v: p.vbeln, pv: i.POSNR, from: h.VBTYP, ...f }); flow(ctx, { v: i.VGBEL, pv: i.VGPOS, from: l ? 'J' : ko.VBTYP, stufe: 0, ...f }); if (l) flow(ctx, { v: i.AUBEL, pv: i.AUPOS, from: ko.VBTYP, stufe: 1, ...f }); back.push({ o, ko, l, plan }); if (ko.KNKLI) credit(ctx, ko.KNKLI, 'sauft', r2(o.CMPRE * i.FKIMG * i.KURSK));
    db.insert('VRPMA', { MATNR: i.MATNR, VKORG: h.VKORG, FKDAT: date, VTWEG: h.VTWEG, FKART: t.FKARTS, KUNNR: h.KUNAG, KUNAG: h.KUNAG, VBTYP: s.VBTYP, ERNAM: ctx.user, VBELN: vbeln, POSNR: i.POSNR, FKTYP: h.FKTYP });
  }
  billed(ctx, back, 'A'); db.insert('VRKPA', { KUNDE: h.KUNRG, PARVW: 'RG', VKORG: h.VKORG, FKDAT: date, VTWEG: h.VTWEG, FKART: t.FKARTS, KUNNR: h.KUNAG, KUNAG: h.KUNAG, VBTYP: s.VBTYP, ERNAM: ctx.user, VBELN: vbeln, FKTYP: h.FKTYP }); ctx.updateLogged('FAKTBELEG', p.vbeln, 'VBRK', { VBELN: p.vbeln }, { FKSTO: 'X', ...(!old && { RFBSK: 'E' }) });
  if (old) {
    const { MANDT: m1, BUKRS: m2, BELNR: m3, GJAHR: m4, BUZEI: m5, ...bsec } = db.select('BSEC', old)[0] || {}, lines = db.select('BSEG', old, { order: 'BUZEI' }), k = get(db, 'BKPF', old), swap = x => x === 'S' ? 'H' : 'S', KEY = { '01': '12', 11: '02', 40: '50', 50: '40' };
    const doc = post(numbered(ctx, vbeln), { bukrs: h.BUKRS, blart: 'RV', bldat: date, budat: date, waers: k.WAERS, kursf: storedRate(db, k) || 1, xblnr: vbeln, awtyp: 'VBRK', awkey: vbeln, glvor: 'SD00', stblg: old.BELNR, stjah: old.GJAHR, stgrd: '01', lines: lines.map(l => ({ bschl: KEY[l.BSCHL], shkzg: swap(l.SHKZG), koart: l.KOART, hkont: l.HKONT, kunnr: l.KUNNR, wrbtr: l.WRBTR, dmbtr: l.DMBTR, mwskz: l.MWSKZ, ktosl: l.KTOSL, zuonr: l.ZUONR, prctr: l.PRCTR, zfbdt: l.KOART === 'D' ? date : '', FILKD: l.FILKD, VBELN: vbeln, VBEL2: l.VBEL2, POSN2: l.POSN2, KKBER: l.KKBER, VBUND: l.VBUND, XAUTO: l.XAUTO, ...(m1 && l.KOART === 'D' && { bsec }) })),
      taxes: db.select('BSET', old).map(x => ({ mwskz: x.MWSKZ, hkont: x.HKONT, shkzg: swap(x.SHKZG), hwbas: x.HWBAS, hwste: x.HWSTE, ktosl: x.KTOSL, kschl: x.KSCHL, kbetr: x.KBETR })) });
    clear(ctx, [{ table: 'BSID', bukrs: old.BUKRS, belnr: old.BELNR, gjahr: old.GJAHR, buzei: '001' }, { table: 'BSID', ...doc, buzei: '001' }], { augbl: doc.belnr, augdt: date }); credit(ctx, h.KNKLI || lines[0].KUNNR, 'skfor', lines[0].SHKZG === 'S' ? -lines[0].DMBTR : lines[0].DMBTR);
  } else db.update('VBUK', { VBELN: p.vbeln }, { BUCHK: '' });
  return { vbeln };
}
export const handlers = { VF01: tx(VF01), VF02: tx(VF02), VF04: tx(VF04), VF11: tx(VF11) };
export { openItem };
