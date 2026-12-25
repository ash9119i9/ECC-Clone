// What people add and correct in the master data during the two years, one record at a time, through the change transactions. So each change has its document (CDHDR, CDPOS).
// How often each happens is our own choice, not measured.
import { addDays, daysBetween, pad, weekday } from '../../core/util.js';
import { contact, details, external, mailbox, open, partNumber, phone, place } from './master.js';
import { PAYABLES } from './settings.js';
import { luck } from '../../modules/habits.js';

const PLACES = ['kfzkz', 'pernr'], HEADS = ['bstdt', 'liefe', 'txa50', 'ord41'], small = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k.toLowerCase(), v]));
export function history(h) {
  const { sys, c, q, last, U, m, rng: r, run, off } = h, { db } = sys, by = U.by || {}, at = (d, fn) => { if (d <= last && !off(d)) q.push(d, clock(), fn); }, clock = () => pad(r.weighted([[9, 3], [10, 4], [11, 4], [12, 2], [14, 3], [15, 4], [16, 3], [17, 1]]), 2) + pad(r.int(0, 59), 2) + pad(r.int(0, 59), 2); // the shared clock would move everybody else's random numbers
  // Records that are part of a hidden problem are left alone, so the answers stay right
  const fixed = new Set(sys.truth.filter(t => /^(DUP_|VENDOR_|CUSTOMER_|MATERIAL_)/.test(t.kind)).flatMap(t => t.key.split('+'))), free = m.vendors.filter(v => !v.avoid && !v.oneTime && !fixed.has(v.lifnr)), mats = m.materials.filter(x => !fixed.has(x.matnr)), customers = (sys.master.sales?.customers || []).filter(x => !fixed.has(x.kunnr));
  // Somebody who works that day
  const here = (list, e, i) => { const l = list.filter(u => !sys.master.hr?.gone?.(u, e.date)), from = l.length ? l : list; return i === undefined ? r.pick(from) : l.includes(list[i % list.length]) || !l.length ? list[i % list.length] : l[i % l.length]; }, master = e => here(U.masterData, e), text = matnr => db.one('MAKT', { MATNR: matnr, SPRAS: 'E' })?.MAKTX || '';
  const jobs = [
    [0.5, e => { // a design office takes over a part, a maker's part number is looked up, a group is added for a report
      const { matnr } = r.pick(mats), x = db.one('MARA', { MATNR: matnr }); if (!x || x.LVORM || x.ERSDA > e.date) return; const y = { ...x, MAKTX: text(matnr) }, own = ['FERT', 'HALB'].includes(x.MTART), group = !x.EXTWG && external(y), p = {};
      if (own && !x.LABOR) p.labor = /motor/i.test(y.MAKTX) ? '002' : '001'; else if (group && r.chance(0.5)) p.extwg = group; else if (x.MTART === 'ERSA' && !x.MFRPN && /^0[128]/.test(x.MATKL) && external(y) !== '31161500') p.mfrpn = partNumber(r, y); else if (+x.LAENG && !x.GROES) p.groes = `${+x.LAENG} x ${+x.BREIT} x ${+x.HOEHE} ${x.MEABM}`; else return;
      run(e, 'MM02', master(e), { matnr, ...p }); }],
    [0.35, e => { // another contact, an address for remittance advice, another clerk
      const v = r.pick(free); if (v.from > e.date) return; const a = db.one('LFA1', { LIFNR: v.lifnr }), bukrs = v.bukrs[0], clerks = PAYABLES[bukrs], p = { lifnr: v.lifnr, bukrs, ekorg: c.ekorg }, what = r.weighted([['person', 30], ['mail', 25], ['seller', 20], ['clerk', 10], ['account', 15]]); if (!a) return;
      if (what === 'person') p.lfb1 = { zsabe: contact(r, a.LAND1).slice(0, 15), ...(phone(r, a.TELF1) && { tlfns: phone(r, a.TELF1) }) }; else if (what === 'mail') p.lfb1 = { intad: mailbox(r, a.NAME1) }; else if (what === 'clerk' && clerks) p.lfb1 = { busab: r.pick(clerks) }; else if (what === 'account') p.lfb1 = { eikto: 'C' + r.int(1001, 98999) }; else if (db.count('LFM1', { LIFNR: v.lifnr, EKORG: c.ekorg })) p.lfm1 = { verkf: contact(r, a.LAND1) }; else return;
      run(e, 'FK02', master(e), p); }],
    [0.3, e => { // the same for customers, and their group for the sales reports
      if (!customers.length) return; const { kunnr } = r.pick(customers), a = db.one('KNA1', { KUNNR: kunnr }), k = db.select('KNB1', { KUNNR: kunnr }, { order: 'BUKRS', limit: 1 })[0], s = db.select('KNVV', { KUNNR: kunnr }, { order: 'VKORG, VTWEG, SPART', limit: 1 })[0]; if (!a || a.XCPDK || a.ERDAT > e.date || !k) return;
      if (s && r.chance(0.35)) return run(e, 'VD02', master(e), { kunnr, area: { VKORG: s.VKORG, VTWEG: s.VTWEG, SPART: s.SPART }, set: { KNVV: r.pick([{ KVGR1: r.pick(['001', '002', '003']) }, { KLABC: r.pick(['A', 'B', 'C']) }]) } });
      run(e, 'XD02', master(e), { kunnr, bukrs: k.BUKRS, set: { KNB1: r.pick([{ ZSABE: contact(r, a.LAND1).slice(0, 15) }, { INTAD: mailbox(r, a.NAME1) }, { XAUSZ: r.pick(['1', '2']) }]) } }); }],
    [0.35, e => { // the last quotation is noted in the info record
      const s = r.pick(m.sources); if (fixed.has(s.lifnr) || fixed.has(s.matnr) || s.from > e.date) return; const x = db.one('EINE', { INFNR: s.infnr, EKORG: c.ekorg, ESOKZ: s.esokz, WERKS: s.werks || '' }); if (!x) return;
      const p = r.chance(0.75) ? { angnr: `${r.pick(['Q-', 'QTN ', 'OF/'])}${r.int(101, 9899)}`, angdt: addDays(e.date, -r.int(1, 20)) } : +x.NORBM > 4 ? { minbm: Math.max(1, Math.floor(x.NORBM / r.int(3, 6))) } : null; if (p) run(e, 'ME12', here(U.buyers, e, parseInt(s.lifnr, 10)), { infnr: s.infnr, lifnr: s.lifnr, matnr: s.matnr, ekorg: c.ekorg, werks: s.werks, esokz: s.esokz, ...p }); }],
  ];
  for (let d = c.start; d <= last; d = addDays(d, 1)) {
    if (off(d)) continue; for (const [p, fn] of jobs) if (r.chance(p)) at(d, fn);
    // Mondays: the purchasing groups that care send reminders for late deliveries
    if (weekday(d) === 1) c.ekgrp.forEach((g, i) => { if (r.chance([0.8, 0.3, 0.6, 0.1][i] ?? 0.2)) at(d, e => run(e, 'ME91F', here(U.buyers, e, i), { ekgrp: g })); });
    // Once a month the asset accountant completes the records of what was bought
    if (d.slice(6) === '12' && sys.handlers.AS02 && by.assetacc?.length) { let on = d; while (off(on)) on = addDays(on, 1); at(on, complete); }
  }
  const done = new Set();
  function complete(e) {
    const people = db.count('PA0001') ? db.query(`SELECT DISTINCT p."PERNR" n,p."BUKRS" b FROM "PA0001" p WHERE p."MANDT"=? AND p."ENDDA"='99991231' AND p."PERSK" LIKE 'S%' ORDER BY 1`, db.mandt).filter(p => db.select('PA0000', { PERNR: p.n, ENDDA: '99991231' })[0]?.STAT2 === '3') : [];
    for (const a of db.select('ANLA', { ERDAT: { op: '>=', v: c.start }, DEAKT: ['', '00000000'], XLOEV: '' }, { order: 'BUKRS, ANLN1, ANLN2' })) {
      const id = a.BUKRS + a.ANLN1 + a.ANLN2; if (done.has(id) || a.ERDAT >= e.date) continue; done.add(id); const mine = luck({ sys }, 'asset/' + id); const x = { ...a, TXT50: db.one('ANLT', { SPRAS: 'E', BUKRS: a.BUKRS, ANLN1: a.ANLN1, ANLN2: a.ANLN2 })?.TXT50 || '' };
      const set = Object.fromEntries(Object.entries(small({ ...details(x, mine, 0.6), ...open(db, { BUKRS: a.BUKRS, ANLN1: a.ANLN1, ANLN2: a.ANLN2 }, place(x, mine, people)) })).filter(([k]) => HEADS.includes(k) || PLACES.includes(k))); if (Object.keys(set).length) run(e, 'AS02', here(by.assetacc, e, 0), { bukrs: a.BUKRS, anln1: a.ANLN1, anln2: a.ANLN2, set });
    }
  }
}

/* ME91F { ekgrp }: reminders for purchase orders. An item is late when its delivery date is EKPO-MAHN1 days ago (MAHN2 for the second reminder, MAHN3 for the third) and something is still open.
   Each order gets one message of type MAHN, each schedule line counts its reminders (EKET-MAHNZ), the item shows the highest (EKPO-MAHNZ). Lines later than 60 days are left to the buyers. */
function ME91F(ctx, p) {
  const { db } = ctx, sent = new Map(), day = ctx.date;
  for (const x of db.query(`SELECT k."EBELN" e,k."LIFNR" v,k."SPRAS" s,p."EBELP" i,p."MAHNZ" n,p."MAHN1" d1,p."MAHN2" d2,p."MAHN3" d3,t."ETENR" l,t."EINDT" d,t."MAHNZ" z FROM "EKET" t JOIN "EKPO" p ON p."MANDT"=t."MANDT" AND p."EBELN"=t."EBELN" AND p."EBELP"=t."EBELP" JOIN "EKKO" k ON k."MANDT"=t."MANDT" AND k."EBELN"=t."EBELN"
    WHERE t."MANDT"=? AND t."EINDT">=? AND t."EINDT"<? AND t."WEMNG"<t."MENGE" AND p."LOEKZ"='' AND p."ELIKZ"='' AND p."WEPOS"='X' AND p."MAHN1">0 AND k."BSTYP"='F' AND k."EKGRP"=? AND k."FRGRL"='' AND k."LIFNR"<>'' ORDER BY 1,4,9`, db.mandt, addDays(day, -60), day, p.ekgrp)) {
    const late = daysBetween(x.d, day), due = [x.d1, x.d2, x.d3].filter(n => +n > 0 && late >= +n).length; if (due <= +x.z) continue; const n = +x.z + 1; // one step at a time
    db.update('EKET', { EBELN: x.e, EBELP: x.i, ETENR: x.l }, { MAHNZ: n }); if (n > +x.n) db.update('EKPO', { EBELN: x.e, EBELP: x.i }, { MAHNZ: n }); if (!sent.has(x.e)) sent.set(x.e, x);
  }
  for (const [e, x] of sent) db.insert('NAST', { KAPPL: 'EF', OBJKY: e, KSCHL: 'MAHN', SPRAS: x.s, PARNR: x.v, PARVW: 'LF', ERDAT: day, ERUHR: ctx.time, NACHA: '1', ANZAL: 1, VSZTP: '4', USNAM: ctx.user, LDEST: 'LP01', DIMME: 'X', NAUTO: 'X', OBJTYPE: 'BUS2012', VSTAT: '1', DATVR: day, UHRVR: ctx.time });
  return { orders: sent.size };
}
export const handlers = { ME91F };
