// Commitments of controlling: what cost centres, orders and projects have ordered or asked for and not received yet. Lines in COOI, totals of cost centres and orders in COSP (value type 21 requisition, 22 purchase order).
// Projects keep their own totals in COSP (areas/projects/totals.js) with the same rules, here they only get their lines.
import { pad, r2 } from '../../core/util.js';
const REST = [['WTG', 'WTGBTR'], ['WOG', 'WOGBTR'], ['WKG', 'WKGBTR']];
// The object of an account assignment (EKKN, EBKN). An asset has none in controlling.
const objectOf = (k, kokrs) => k.NPLNR && +k.AUFPL ? 'NV' + k.AUFPL + k.APLZL : +k.PS_PSP_PNR ? 'PR' + k.PS_PSP_PNR : k.AUFNR ? 'OR' + k.AUFNR : k.KOSTL ? 'KS' + kokrs + k.KOSTL : '';

/* Builds all commitments again from the open purchasing documents, as SAP's programs RKANBU01 (requisitions) and RKANBU02 (orders) do. Returns the number of lines. */
export function rebuild(ctx) {
  const { db } = ctx, area = new Map(db.select('TKA02', {}).map(x => [x.BUKRS, x.KOKRS])), active = (kokrs, year) => db.count('TKA00', { KOKRS: kokrs, GJAHR: year, OAUFT: 'X' }), sums = new Map(); let n = 0;
  for (const o of db.query(`SELECT DISTINCT "OBJNR" o FROM "COOI"`)) db.delete('COOI', { OBJNR: o.o }); for (const o of db.query(`SELECT DISTINCT "OBJNR" o FROM "COSP" WHERE "WRTTP" IN ('21','22') AND ("OBJNR" LIKE 'KS%' OR "OBJNR" LIKE 'OR%')`)) db.delete('COSP', { OBJNR: o.o, WRTTP: ['21', '22'] });
  const add = (k, bukrs, x) => {
    const kokrs = area.get(bukrs), objnr = kokrs && objectOf(k, kokrs), { gjahr, monat } = ctx.fiscal(bukrs, x.date); if (!objnr || !k.SAKTO || x.value <= 0.5 || !active(kokrs, gjahr)) return; const waers = db.one('T001', { BUKRS: bukrs }).WAERS, all = v => ({ WHGBTR: v, WKGBTR: v, WOGBTR: v, WLGBTR: v });
    db.insert('COOI', { REFBN: x.nr, RFPOS: x.pos, RFKNT: x.knt, LIFNR: x.lifnr || '', LEDNR: '00', OBJNR: objnr, REFBT: x.refbt, WRTTP: x.wrttp, VRGNG: x.vrgng, GJAHR: gjahr, PERIO: pad(monat, 3), VERSN: '000', SAKTO: k.SAKTO, BEKNZ: 'S', TWAER: x.waers, UNAME: x.user, BLDAT: x.bldat, BUDAT: x.date, BUKRS: bukrs, KOKRS: kokrs, MATNR: x.matnr, MATKL: x.matkl, SGTXT: x.text, GESMNG: x.menge, MEINH: x.meins, MEGBTR: x.rest, MBGBTR: x.rest, MEINB: x.meins, WKURS: x.rate, ORGWTH: x.plan, ORGWTK: x.plan, ORGWTO: x.plan, ORGWTL: x.plan, ORGWTT: r2(x.plan / x.rate), ...all(x.value), WTGBTR: r2(x.value / x.rate) }); n++;
    if (/^(KS|OR)/.test(objnr)) { const t = [objnr, gjahr, x.wrttp, k.SAKTO, x.vrgng, waers].join('|'), a = sums.get(t) || {}; a[pad(monat, 3)] = r2((a[pad(monat, 3)] || 0) + x.value); sums.set(t, a); }
  };
  const orders = db.query(`SELECT k."EBELN" e, k."EBELP" p, k."ZEKKN" z FROM "EKKN" k JOIN "EKPO" p ON p."MANDT"=k."MANDT" AND p."EBELN"=k."EBELN" AND p."EBELP"=k."EBELP" WHERE k."LOEKZ"='' AND p."LOEKZ"='' AND p."ELIKZ"='' AND p."EREKZ"='' ORDER BY 1,2,3`);
  for (const w of orders) {
    const k = db.one('EKKN', { EBELN: w.e, EBELP: w.p, ZEKKN: w.z }), o = db.one('EKPO', { EBELN: w.e, EBELP: w.p }), h = db.one('EKKO', { EBELN: w.e }), rate = h.WKURS || 1, share = o.MENGE && k.MENGE ? Math.min(1, k.MENGE / o.MENGE) : 1, services = o.PSTYP === '9'; if (h.BSTYP !== 'F') continue; let q = 0, v = 0;
    for (const x of db.select('EKBE', { EBELN: w.e, EBELP: w.p, VGABE: o.WEPOS ? '1' : '2' }, { fields: ['SHKZG', 'MENGE', 'DMBTR'] })) { const s = x.SHKZG === 'S' ? 1 : -1; q += s * x.MENGE; v += s * x.DMBTR; }
    const plan = r2(o.NETWR * rate * share), rest = Math.max(0, o.MENGE - q), value = services || !o.MENGE ? r2(plan - v * share) : r2(plan * rest / o.MENGE), date = db.select('EKET', { EBELN: w.e, EBELP: w.p }, { order: 'ETENR', limit: 1 })[0]?.EINDT || h.BEDAT;
    add(k, h.BUKRS, { refbt: '020', wrttp: '22', vrgng: 'RMBE', nr: w.e, pos: w.p, knt: w.z, lifnr: h.LIFNR, waers: h.WAERS, rate, user: h.ERNAM, bldat: h.BEDAT, date, matnr: o.MATNR, matkl: o.MATKL, text: o.TXZ01, menge: o.MENGE, meins: o.MEINS, rest: services ? o.MENGE : rest, plan, value });
  }
  for (const k of db.select('EBKN', {}, { order: 'BANFN, BNFPO, ZEBKN' })) {
    const b = db.one('EBAN', { BANFN: k.BANFN, BNFPO: k.BNFPO }); if (k.LOEKZ || !b || b.LOEKZ || b.EBAKZ) continue; const bukrs = db.one('T001K', { BWKEY: b.WERKS })?.BUKRS, rest = b.MENGE - b.BSMNG, price = b.PREIS / (b.PEINH || 1); if (!bukrs) continue;
    add(k, bukrs, { refbt: '010', wrttp: '21', vrgng: 'RMBA', nr: k.BANFN, pos: k.BNFPO, knt: k.ZEBKN, lifnr: b.LIFNR, waers: b.WAERS || 'INR', rate: 1, user: b.ERNAM, bldat: b.BADAT, date: b.LFDAT, matnr: b.MATNR, matkl: b.MATKL, text: b.TXZ01, menge: b.MENGE, meins: b.MEINS, rest, plan: r2(b.MENGE * price), value: r2(rest * price) });
  }
  for (const [t, a] of sums) { const [OBJNR, GJAHR, WRTTP, KSTAR, VRGNG, TWAER] = t.split('|'); db.insert('COSP', { LEDNR: '00', OBJNR, GJAHR, WRTTP, VERSN: '000', KSTAR, VRGNG, BEKNZ: 'S', TWAER, PERBL: '016', ...Object.fromEntries(Object.entries(a).flatMap(([p, v]) => REST.map(([f]) => [f + p, v]))) }); }
  return n;
}
// Lines against totals of cost centres and orders, by object, year, element and period.
export function reconcile(db, bad) {
  const m = new Map(), put = (k, i, v) => { const x = m.get(k) || [0, 0]; x[i] = r2(x[i] + v); m.set(k, x); }; for (const x of db.query(`SELECT "OBJNR"||'/'||"GJAHR"||'/'||"WRTTP"||'/'||"SAKTO"||'/'||"PERIO" k, SUM("WKGBTR") v FROM "COOI" WHERE "OBJNR" LIKE 'KS%' OR "OBJNR" LIKE 'OR%' GROUP BY 1`)) put(x.k, 0, x.v);
  for (const x of db.query(`SELECT * FROM "COSP" WHERE "WRTTP" IN ('21','22') AND ("OBJNR" LIKE 'KS%' OR "OBJNR" LIKE 'OR%')`)) for (let i = 1; i <= 16; i++) if (x['WKG' + pad(i, 3)]) put(`${x.OBJNR}/${x.GJAHR}/${x.WRTTP}/${x.KSTAR}/${pad(i, 3)}`, 1, x['WKG' + pad(i, 3)]);
  for (const [key, [a, b]] of m) if (Math.abs(a - b) > 0.02) bad.push({ check: 'COMMITMENT_LINES_VS_TOTALS', key, expected: a, actual: b });
}
// COKL: how each activity type of a cost centre is planned (KP26). One row for every price in COST.
export function activityControl(db) {
  const kind = new Map(db.select('CSLA', {}).map(x => [x.KOKRS + x.LSTAR, x])); let n = 0; for (const x of db.query(`SELECT DISTINCT "OBJNR" o,"GJAHR" y,"VERSN" v,"TARKZ" t FROM "COST" WHERE "WRTTP"='01' ORDER BY 1,2,3`)) { const k = { LEDNR: '00', OBJNR: x.o, GJAHR: x.y, VERSN: x.v }, a = kind.get(x.o.slice(2, 6) + x.o.slice(16)); if (!a || db.count('COKL', k)) continue; db.insert('COKL', { ...k, TARKZ: x.t, VKSTA: a.VKSTA, AEQUI: 1, FCLST: '1', FCKAP: '1', FCTKG: '1', FCTKF: '1', FCTKV: '1', TARKZ_I: a.TARKZ_I || '', LATYP: a.LATYP || '' }); n++; } return n;
}
