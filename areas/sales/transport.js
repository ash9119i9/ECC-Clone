// Transport: lorries with several deliveries (VT01N, VT02N) and what the carrier gets for them (VI01). The costs go to a yearly order for the carrier as a service entry.
import { r2, r3, sum } from '../../core/util.js';
import purchasing from '../../modules/mm-purchasing.js';
import { get, pos } from './document.js';
import { load as loaded } from './packing.js';

/* VT01N: { tplst, vstel, route, vsart, lifnr (carrier), vehicle, note (consignment note), deliveries: [vbeln], begda, begti, days }. Without a carrier the customer or we ourselves drive, and nobody sends a bill. */
export function VT01N(ctx, p) {
  const { db } = ctx, { TPLST, BUKRS } = db.one('TTDS', { TPLST: p.tplst }) || ctx.error('VW', '004', `Transportation planning point ${p.tplst} does not exist`); if (!p.deliveries?.length) ctx.error('M7', '900', 'Enter at least one delivery or purchasing document');
  if (p.lifnr && !db.count('LFB1', { LIFNR: p.lifnr, BUKRS })) ctx.error('F2', '164', `Vendor ${p.lifnr} has not been created for company code ${BUKRS}`);
  const tknum = ctx.number('RV_VTTK', '01'), by = { ERNAM: ctx.user, ERDAT: ctx.date, ERZET: ctx.time }, heads = p.deliveries.map(v => { const h = get(db, 'LIKP', { VBELN: v }, 'VBELN', 'VSTEL', 'ROUTE', 'KUNNR', 'INCO1', 'WADAT_IST', 'BTGEW') || ctx.error('VL', '559', `Delivery ${v} does not exist in the database or in the archive`); if (db.count('VTTP', { VBELN: v })) ctx.error('VL', '164', 'Delivery already contained in a shipment'); return h; });
  const from = db.one('TVST', { VSTEL: heads[0].VSTEL }), km = r => Number(db.one('TVRO', { ROUTE: r })?.DISTZ) || 0, stops = []; for (const h of heads.sort((a, b) => km(a.ROUTE) - km(b.ROUTE) || (a.KUNNR < b.KUNNR ? -1 : 1))) if (stops.at(-1)?.KUNNR !== h.KUNNR) stops.push(h);
  const far = heads.at(-1), route = p.route || far.ROUTE, dist = km(route), t = db.one('TVRO', { ROUTE: route }), start = p.begda || ctx.date, at = p.begti || ctx.time;
  db.insert('VTTK', { TKNUM: tknum, VBTYP: '8', SHTYP: heads.length > 1 ? '0002' : '0001', TPLST, ...by, STERM: '1', ABFER: '1', ABWST: '1', BFART: '1', VSART: p.vsart || t?.VSART || '01', LAUFK: '1', VSBED: '01', ROUTE: route, SIGNI: p.vehicle || '', EXTI1: p.note || '', TPBEZ: t ? db.one('TVROT', { SPRAS: 'E', ROUTE: route })?.BEZEI.slice(0, 20) : '', STDIS: 'X', DTDIS: ctx.date, UZDIS: ctx.time, STREG: 'X', DAREG: start, UAREG: at, STLBG: 'X', DALBG: start, UALBG: at, STLAD: 'X', DALEN: start, UALEN: at, STABF: 'X', DTABF: start, UZABF: at, STTBG: 'X', DPTBG: start, DATBG: start, UATBG: at, DPTEN: p.endda || start, STTRG: '6',
    TDLNR: p.lifnr || '', DTMEG: 'KG', DISTZ: dist, MEDST: 'KM', FBSTA: p.lifnr ? 'A' : '', FBGST: p.lifnr ? 'A' : '', ARSTA: p.lifnr ? 'A' : '', ARGST: p.lifnr ? 'A' : '' });
  heads.forEach((h, i) => {
    db.insert('VTTP', { TKNUM: tknum, TPNUM: i + 1, VBELN: h.VBELN, TPRFO: i + 1, ...by }); db.insert('VTFA', { TKNUM: tknum, VBELV: h.VBELN, POSNV: pos(0), VBTYP_V: 'J', VBELN: tknum, POSNN: pos(i + 1), VBTYP_N: '8', ERDAT: ctx.date, ERZET: ctx.time }); db.update('VBUK', { VBELN: h.VBELN }, { TRSTA: 'C' }); loaded(ctx, h.VBELN, tknum);
    if (p.lifnr) db.insert('VBPA', { VBELN: h.VBELN, POSNR: pos(0), PARVW: 'SP', LIFNR: p.lifnr, ADRNR: db.one('LFA1', { LIFNR: p.lifnr }).ADRNR, LAND1: 'IN', ADRDA: 'D' });
  });
  heads.forEach((h, i) => { for (let s = 0; s <= stops.findIndex(x => x.KUNNR === h.KUNNR); s++) db.insert('VTSP', { TKNUM: tknum, TSNUM: s + 1, TPNUM: i + 1 }); }); // a delivery rides along up to its own stop
  let last = null; stops.forEach((h, i) => { const d = Math.max(0, km(h.ROUTE) - (last ? km(last.ROUTE) : 0)) || (last ? 25 : 40), w = get(db, 'KNA1', { KUNNR: h.KUNNR }, 'ADRNR', 'LAND1', 'PSTLZ', 'ORT01'); db.insert('VTTS', { TKNUM: tknum, TSNUM: i + 1, TSTYP: '1', TSRFO: i + 1, ...by, ROUTE: h.ROUTE, VSART: p.vsart || '01', INCO1: h.INCO1, LAUFK: '1', ...(last ? { KUNNA: last.KUNNR } : { VSTEL: h.VSTEL, ADRNA: from.ADRNR }), KUNNZ: h.KUNNR, ADRNZ: w.ADRNR, TDLNR: p.lifnr || '', DISTZ: d, MEDST: 'KM', FBSTA: p.lifnr ? 'A' : '', DPTBG: start, DATBG: start, UATBG: at, EDLAND1: w.LAND1, EDPSTLZ: w.PSTLZ, EDORT01: w.ORT01 }); last = h; });
  return { tknum, kg: r3(sum(heads, h => h.BTGEW)), km: dist, stops: stops.length };
}
// VT02N: { tknum, endda, endti } the lorry has arrived everywhere
export function VT02N(ctx, p) {
  const { db } = ctx, k = get(db, 'VTTK', { TKNUM: p.tknum }, 'STTRG') || ctx.error('VW', '010', `Shipment ${p.tknum} does not exist`); if (k.STTRG === '7') ctx.error('VW', '238', `Shipment ${p.tknum}: Status 'Shipment end' already set`); const end = { DATEN: p.endda || ctx.date, UATEN: p.endti || ctx.time };
  db.update('VTTK', { TKNUM: p.tknum }, { STTEN: 'X', STTRG: '7', ...end, AENAM: ctx.user, AEDAT: ctx.date, AEZET: ctx.time }); db.update('VTTS', { TKNUM: p.tknum }, end); return { tknum: p.tknum };
}

// Conditions of the freight procedure: step, category, calculation
const STEP = { ZFRG: [10, 'F', 'D'], ZFRL: [20, 'F', 'B'], ZFRD: [30, 'F', 'A'], ZFRS: [10, 'F', 'D'] };
/* VI01: { tknum, budat, ebeln, ebelp, kostl, rates: [{ fkpty, text, kg (rupees per 100 kg), stop (rupees per delivery), diesel (percent), min }] }. One cost item per rate, shared out over the deliveries by weight, and posted to the carrier's order at once. */
export function VI01(ctx, p) {
  const { db } = ctx, k = get(db, 'VTTK', { TKNUM: p.tknum }) || ctx.error('VW', '010', `Shipment ${p.tknum} does not exist`); if (!k.FBSTA) ctx.error('VY', '120', `Shipment ${p.tknum} is not relevant for shipment costs calculation`); if (k.FBSTA === 'C') ctx.error('VY', '122', `Shipment costs already calculated for shipment ${p.tknum}`);
  const { BUKRS } = db.one('TTDS', { TPLST: k.TPLST }), fknum = ctx.number('RV_VFKP', '01'), budat = p.budat || ctx.date, by = { ERNAM: ctx.user, ERDAT: ctx.date, ERZET: ctx.time }, { MWSKZ: mwskz } = db.one('EKPO', { EBELN: p.ebeln, EBELP: p.ebelp }) || ctx.error('M8', '010', `Purchase order ${p.ebeln} does not exist`), load = db.select('VTTP', { TKNUM: p.tknum }, { order: 'TPNUM' }).map(x => ({ v: x.VBELN, kg: r2(get(db, 'LIKP', { VBELN: x.VBELN }, 'BTGEW').BTGEW) })), done = [];
  const to = db.select('EKKN', { EBELN: p.ebeln, EBELP: p.ebelp }, { limit: 1 })[0]; db.insert('VFKK', { FKNUM: fknum, VBTYP: 'a', FKART: '0001', STERM: '', PRSDT: budat, BUDAT: budat, EXTI1: k.EXTI1, STBER: 'C', STFRE: 'C', STABR: 'C', ...by });
  p.rates.forEach((r, n) => {
    const fkpos = pos(n + 1), knumv = ctx.number('KONV', '01'), full = sum(load, l => l.kg * r.kg / 100 + (r.stop || 0)) * (1 + (r.diesel || 0) / 100), up = r.min && full < r.min ? r.min / full : 1; let net = 0; // small loads cost the minimum
    load.forEach((l, i) => {
      const rows = []; let base = 0; const add = (KSCHL, KBETR, KWERT, more) => { const [STUNR, KNTYP, KRECH] = STEP[KSCHL]; rows.push({ STUNR, ZAEHK: 1, KAPPL: 'F', KSCHL, KDATU: budat, KRECH, KBETR, WAERS: KRECH === 'A' ? '' : 'INR', KKURS: 1, KNTYP, KHERK: 'C', KOAID: 'B', KWERT, KSTEU: 'A', LIFNR: k.TDLNR, ...more }); base = r2(base + KWERT); };
      const rate = r2(r.kg * up); add(r.sea ? 'ZFRS' : 'ZFRG', rate, Math.max(0.01, r2(l.kg * rate / 100)), { KAWRT: l.kg, KPEIN: 100, KMEIN: 'KG', KUMZA: 1, KUMNE: 1 }); if (r.stop) add('ZFRL', r2(r.stop * up), r2(r.stop * up), { KAWRT: r2(r.stop * up) }); if (r.diesel) add('ZFRD', 10 * r.diesel, r2(base * r.diesel / 100), { KAWRT: base });
      for (const x of rows) db.insert('KONV', { KNUMV: knumv, KPOSN: pos(i + 1), ...x }); db.insert('VFSI', { KNUMV: knumv, KPOSN: pos(i + 1), VBTYP: 'J', VBELN: l.v, NETWR: base, KZWI1: rows[0].KWERT, MWSKZ: mwskz }); net = r2(net + base);
      db.insert('VFKN', { FKNUM: fknum, FKPOS: fkpos, LFNKN: i + 1, NETWR: base, RETYP: 'J', REBEL: l.v, SAKTO: to.SAKTO, KOSTL: to.KOSTL, KOKRS: to.KOKRS, PRCTR: to.PRCTR, WERKS: p.werks }); // who bears it: the cost centre of the carrier's order
    });
    const e = purchasing.ML81N(ctx, { ebeln: p.ebeln, ebelp: p.ebelp, value: net, budat, bldat: k.DATBG || budat, text: `Freight ${p.tknum} ${r.text}`.slice(0, 40), xblnr: k.EXTI1.slice(0, 16) || p.tknum, lzvon: k.DATBG || budat, lzbis: k.DATEN || k.DATBG || budat });
    db.update('ESSR', { LBLNI: e.lblni }, { FKNUM: fknum, FKPOS: fkpos });
    db.insert('VFKP', { FKNUM: fknum, FKPOS: fkpos, FKPTY: r.fkpty, BUKRS, NETWR: net, WAERS: 'INR', MWSKZ: mwskz, PRSDT: budat, BUDAT: budat, EXTI1: k.EXTI1, TPLST: k.TPLST, VSART: k.VSART, KALSM: 'ZFRT01', KNUMV: knumv, WERKS: p.werks, EKORG: '1000', EKGRP: '004', EBELN: p.ebeln, EBELP: p.ebelp, LBLNI: e.lblni, PARVW: 'SP', TDLNR: k.TDLNR, RECHS: k.TDLNR, KOSTY: 'A', REFTY: '8', REBEL: p.tknum, POSTX: r.text, KNTTP: 'K', STBER: 'C', DTBER: ctx.date, UZBER: ctx.time, STFRE: 'C', DTFRE: ctx.date, UZFRE: ctx.time, STABR: 'C', DTABR: ctx.date, UZABR: ctx.time, ...by, KZWI1: net });
    db.insert('VTFA', { TKNUM: p.tknum, VBELV: p.tknum, POSNV: pos(0), VBTYP_V: '8', VBELN: fknum, POSNN: fkpos, VBTYP_N: 'a', ERDAT: ctx.date, ERZET: ctx.time }); done.push({ lblni: e.lblni, mblnr: e.mblnr, mjahr: e.mjahr, net, fkpos });
  });
  db.update('VTTK', { TKNUM: p.tknum }, { FBSTA: 'C', FBGST: 'C', ARSTA: 'C', ARGST: 'C' }); db.update('VTTS', { TKNUM: p.tknum }, { FBSTA: 'C' }); return { fknum, items: done, net: r2(sum(done, x => x.net)) };
}
export const handlers = { VT01N, VT02N, VI01 };
