// Two years of selling in the new plants: orders, credit release, dispatch, invoices, returns and credit memos, goods sent from the factories to the distribution centres and service plants, repairs with spare parts.
// What an invoice sets off afterwards (money, disputes, reminders) is in 15-money.js. Invoices of the evening job are made by the billing run of the sales area, which bills the whole sales organisation 1000.
import { addDays, daysBetween, pad, r2, r3, sum, weekday } from '../../core/util.js';
import { glAccount, put } from '../kit.js';
import { ACC } from '../../setup/company.js';
import { gstCheck } from '../sales/late.js';
import { SD } from '../sales/customizing.js';
import { billable } from '../sales/billing.js';
import { machines } from './machines.js';

export const TRANSIT = '0000175090'; // tax on goods that travel between two states of the same company: the sender owes it, the receiver gets it back
const PER = 4.0, VALUE = 29e6; // orders per working day and sales per month of a plant with weight 1
const SEASON = [1.0, 1.06, 1.24, 1.0, 1.1, 0.96, 0.84, 0.82, 0.94, 1.02, 1.02, 1.0], GROWTH = 0.055;
const COVER = { dc: 38, service: 45 }; // days of sales that lie in a distribution centre or a service plant
const ITEMS = [[2, 6], [3, 10], [4, 14], [5, 16], [6, 15], [7, 12], [8, 9], [10, 8], [12, 6], [15, 4]], AVG = sum(ITEMS, x => x[0] * x[1]) / sum(ITEMS, x => x[1]);
const of = (g, p) => g.goods.filter(x => [x.werks].flat().includes(p.werks)), buyers = (g, p) => g.customers.filter(x => [x.werks].flat().includes(p.werks)), RATE = { 1: 18, 2: 12 };

// ---------- Settings that shipping needs: only what is not there yet
function customizing(sys, c) {
  const { db } = sys, E = { SPRAS: 'E' }, plants = sys.group.plants; glAccount(sys, { saknr: 175090, text: 'GST on stock transfers in transit', type: 'B', open: true, bukrs: '1000' });
  const AT = { '01': [16.5, 80.6, 'Andhra Pradesh'], '06': [22.3, 71.6, 'Gujarat'], '07': [28.6, 77, 'Haryana'], 10: [13.6, 76.8, 'Karnataka'], 11: [10, 76.4, 'Kerala'], 12: [23, 76.6, 'Madhya Pradesh'], 13: [18.7, 74, 'Maharashtra'], 18: [20.5, 85.2, 'Orissa'], 19: [30.9, 75.8, 'Punjab'], 20: [26.9, 75.8, 'Rajasthan'], 22: [11.4, 78.2, 'Tamil Nadu'], 24: [26.6, 80.6, 'Uttar Pradesh'], 25: [22.6, 88.3, 'West Bengal'], 30: [28.6, 77.2, 'Delhi'], 33: [21.3, 82, 'Chhattisgarh'], 34: [23.4, 85.6, 'Jharkhand'], 36: [17.4, 78.5, 'Telangana'] }, states = Object.keys(AT).sort(), f = Math.PI / 180;
  const road = (a, b) => { const [y1, x1] = AT[a], [y2, x2] = AT[b]; return a === b ? 190 : Math.round(1.27 * 6371 * Math.acos(Math.min(1, Math.sin(y1 * f) * Math.sin(y2 * f) + Math.cos(y1 * f) * Math.cos(y2 * f) * Math.cos((x1 - x2) * f))) / 10) * 10; };
  for (const s of states) put(sys, 'TZONE', { LAND1: 'IN', ZONE1: 'IN' + s });
  for (const p of plants) {
    const w = db.one('T001W', { WERKS: p.werks }) || {}, vstel = p.vstel ||= p.werks, zone = 'IN' + p.regio;
    put(sys, 'TVST', { VSTEL: vstel, FABKL: 'IN', ADRNR: w.ADRNR, ALAND: 'IN', AZONE: zone, KSCHL: 'LL00', SPRAS: 'E', ANZAL: 1, NACHA: '1', LAZBS: 'C', RIZBS: 'C' }); put(sys, 'TVSTT', { ...E, VSTEL: vstel, VTEXT: `Shipping ${p.town}` }); put(sys, 'TVSWZ', { WERKS: p.werks, VSTEL: vstel });
    for (const v of ['10', '20', '40']) put(sys, 'TVKWZ', { VKORG: '1000', VTWEG: v, WERKS: p.werks });
    for (const s of states) { const km = road(p.regio, s), route = zone + s; put(sys, 'TVRO', { ROUTE: route, TRAZT: Math.max(1, Math.ceil(km / 380)), TDVZT: 1, SPFBK: 'IN', DISTZ: km, MEDST: 'KM', VSART: '01' }); put(sys, 'TVROT', { ...E, ROUTE: route, BEZEI: `${AT[p.regio][2]} - ${AT[s][2]}` }); for (const v of ['01', '02', '03']) put(sys, 'TROLZ', { ALAND: 'IN', AZONE: zone, VSBED: v, TRAGR: '0001', LLAND: 'IN', LZONE: 'IN' + s, ROUTE: route }); }
  }
}

// ---------- Lorry firms of the new plants, and the work of the repair shop as something that can be sold
const HAULIERS = [['Aravali Roadlines Pvt Ltd', 'west'], ['Godavari Freight Carriers', 'south'], ['Hooghly Transport Agency', 'east'], ['Sutlej Goods Movers', 'north'], ['Narmada Cargo Lines Pvt Ltd', 'west'], ['Palar Logistics', 'south']];
const LABOUR = [['Repair work in the shop, hour', 780], ['Repair work at the customer, hour', 1150], ['Inspection and test report', 3400]];
function master(sys, c) {
  sys.group.raised = machines(sys);
  const { db } = sys, r = sys.rng.fork('group/selling/master'), G = sys.group, day = '20240318', by = sys.users.masterData?.[0] || sys.users.batch, A = 'ABCDEFGHJKLMNPRST', next = o => { const w = { OBJECT: o, SUBOBJECT: '', NRRANGENR: '01', TOYEAR: '0000' }, n = db.one('NRIV', w), v = Math.max(+n.NRLEVEL, +n.FROMNUMBER - 1) + 1; db.update('NRIV', w, { NRLEVEL: pad(v, 20) }); return pad(v, 10); };
  const banks = db.select('BNKA', { BANKS: 'IN' }, { order: 'BANKL', fields: ['BANKL'] }), ports = r.shuffle(G.plants);
  G.hauliers = HAULIERS.slice(0, Math.max(2, Math.ceil(G.plants.length / 2.7))).map(([name], i) => {
    const p = ports[i % ports.length], lifnr = next('KREDITOR'), a = next('ADRNR'), up = name.toUpperCase(), short = up.replace(/[^A-Z]/g, '').slice(0, 10), L = () => r.pick([...A]), s = `${p.gst}${L()}${L()}${L()}${/Ltd/.test(name) ? 'C' : 'F'}${name[0]}${pad(r.int(1, 9999), 4)}${L()}1Z`, street = `${r.pick(['Transport Nagar', 'Truck Terminal', 'Bypass Road'])} ${r.int(1, 90)}`;
    db.insert('LFA1', { LIFNR: lifnr, ANRED: 'Company', KTOKK: 'ZSRV', LAND1: 'IN', NAME1: name, ORT01: p.town, REGIO: p.regio, STRAS: street, SORTL: short, MCOD1: up.slice(0, 25).trim(), MCOD3: p.town.toUpperCase(), SPRAS: 'E', ADRNR: a, ERDAT: day, ERNAM: by, STCD3: s + gstCheck(s), STKZU: 'X' });
    db.insert('ADRC', { ADDRNUMBER: a, DATE_FROM: '00010101', DATE_TO: '99991231', TITLE: '0003', NAME1: name, CITY1: p.town, STREET: street, COUNTRY: 'IN', REGION: p.regio, LANGU: 'E', SORT1: short, ADDR_GROUP: 'BP', MC_NAME1: up.slice(0, 25).trim(), MC_CITY1: p.town.toUpperCase(), DEFLT_COMM: 'LET', TIME_ZONE: 'INDIA', LANGU_CREA: 'E' });
    db.insert('LFB1', { LIFNR: lifnr, BUKRS: '1000', ERDAT: day, ERNAM: by, AKONT: ACC.vendor, ZTERM: i % 2 ? 'Z030' : 'Z045', ZWELS: 'T', ZUAWA: '012', REPRF: 'X' }); db.insert('LFM1', { LIFNR: lifnr, EKORG: '1000', ERDAT: day, ERNAM: by, WAERS: 'INR', ZTERM: i % 2 ? 'Z030' : 'Z045', EKGRP: '004', WEBRE: 'X' }); db.insert('LFBK', { LIFNR: lifnr, BANKS: 'IN', BANKL: r.pick(banks).BANKL, BANKN: String(r.int(10, 98)) + pad(r.int(0, 999999999), 9), KOINH: name, BKONT: '11' });
    return { lifnr, name, regio: p.regio };
  });
  const shops = G.plants.filter(p => p.kind === 'service'); if (!shops.length) return;
  const nk = { OBJECT: 'MATERIALNR', NRRANGENR: '05' }; let nr = Math.max(90000000, +db.one('NRIV', nk).NRLEVEL + 1);
  G.labour = LABOUR.map(([txt, price]) => {
    const matnr = pad(nr++, 18), E = { ERSDA: day, ERNAM: by }; db.insert('MARA', { MATNR: matnr, ...E, VPSTA: 'KVE', PSTAT: 'KVE', MTART: 'DIEN', MBRSH: 'M', MATKL: '08002', MEINS: 'LE', MTPOS_MARA: 'LEIS', SPART: '02', PRDHA: '00003' }); db.insert('MAKT', { MATNR: matnr, SPRAS: 'E', MAKTX: txt, MAKTG: txt.toUpperCase() }); db.insert('MARM', { MATNR: matnr, MEINH: 'LE', UMREZ: 1, UMREN: 1 }); put(sys, 'MLAN', { MATNR: matnr, ALAND: 'IN', TAXM1: '1', TAXM2: '1', TAXM3: '1' });
    for (const p of shops) db.insert('MARC', { MATNR: matnr, WERKS: p.werks, PSTAT: 'KVE', STEUC: '99871900', PRCTR: p.prctr, DISMM: 'ND', MTVFP: 'KP' }); for (const v of ['10', '20', '40']) put(sys, 'MVKE', { MATNR: matnr, VKORG: '1000', VTWEG: v, SKTOF: 'X', MTPOS: 'LEIS', DWERK: shops[0].werks, PRODH: '00003', KONDM: '02', KTGRM: '02' });
    let v = price; for (const [a, b] of [['20240401', '20250331'], ['20250401', '20260331'], ['20260401', '99991231']]) { const k = next('KONH'); db.insert('KONH', { KNUMH: k, ERNAM: by, ERDAT: addDays(a, -9), KVEWE: 'A', KOTABNR: '304', KAPPL: 'V', KSCHL: 'PR00', VAKEY: '100010' + matnr, DATAB: a, DATBI: b }); db.insert('KONP', { KNUMH: k, KOPOS: 1, KAPPL: 'V', KSCHL: 'PR00', STFKZ: 'A', KRECH: 'C', KBETR: v, KONWA: 'INR', KPEIN: 1, KMEIN: 'LE', KUMZA: 1, KUMNE: 1, MEINS: 'LE' }); db.insert('A304', { KAPPL: 'V', KSCHL: 'PR00', VKORG: '1000', VTWEG: '10', MATNR: matnr, KFRST: '', DATBI: b, DATAB: a, KNUMH: k }); v = Math.round(v * 1.05 / 10) * 10; }
    return { matnr, txt, price };
  });
  db.update('NRIV', nk, { NRLEVEL: pad(nr - 1, 20) });
}

// ---------- How much of everything will be sold in a month: production and buying work from this. goods[].weight counts pieces.
// Each line of an order is worth about v. Dear goods are sold one by one, so v is set to give the sales that the plant should have.
const each = VALUE / (PER * 25.5 * AVG), mean = (l, v) => sum(l, g => g.weight * g.price) / sum(l, g => g.weight / Math.max(1, v / g.price));
function pace(l) { const per = each; let a = 1, b = per * 20; for (let i = 0; i < 40; i++) { const v = Math.sqrt(a * b); if (mean(l, v) > per) b = v; else a = v; } return a; }
const picked = (g, v) => g.weight / Math.max(1, v / g.price);
// A plant whose products are all dear (boilers) sells few of them: a shorter order, and some more orders
const share = (l, v) => Math.min(1, each / mean(l, v)), often = k => 1 + 0.5 * (1 - k);
export function plan(G) {
  const own = new Map(), all = new Map(), add = (m, k, n) => m.set(k, (m.get(k) || 0) + n);
  for (const p of G.plants) { const l = of(G, p); if (!l.length) continue; const v = pace(l), w = sum(l, g => picked(g, v)), picks = PER * p.weight * 25.5 * AVG * share(l, v);
    for (const g of l) { const n = picks * picked(g, v) / w * Math.max(1, v / g.price); add(own, g.matnr + '|' + p.werks, n); add(all, g.matnr + '|' + p.werks, n); if (g.from && g.from !== p.werks) add(all, g.matnr + '|' + g.from, n); } }
  return { own, all };
}
function opening(sys) { const x = plan(sys.group); sys.group.salesPlan = x.all; sys.group.ownPlan = x.own; }

function history(h) {
  const { sys, c, q, last, rng, run, off, workday, clock, plan, posted, mostly, later } = h, { db } = sys, U = h.U, by = U.by, G = h.group, M = db.mandt, from = c.start;
  const get = (t, w, ...f) => db.select(t, w, { limit: 1, ...(f.length && { fields: f }) })[0], at = m => pad(Math.floor(m / 60), 2) + pad(m % 60, 2) + pad(rng.int(0, 59), 2), minutes = t => +t.slice(0, 2) * 60 + +t.slice(2, 4), dec = u => ['M', 'KG', 'L', 'M2'].includes(u);
  G.after ||= []; const done = (e, i) => { for (const f of G.after) f(e, i); }, known = G.byCustomer = new Map(G.customers.map(x => [x.kunnr, x])), byWerks = new Map(G.plants.map(p => [p.werks, p])), staff = (p, job, else_) => p.users?.[job]?.length ? p.users[job] : by[else_ || job] || { buyer: U.buyers, warehouse: U.warehouse?.[p.werks] }[job] || [U.batch];
  const stockOf = (matnr, werks, lgort) => { const s = get('MARD', { MATNR: matnr, WERKS: werks, LGORT: lgort }, 'LABST'); return s ? s.LABST : 0; };
  const taxOf = new Map(), tax = m => { if (!taxOf.has(m)) taxOf.set(m, get('MLAN', { MATNR: m, ALAND: 'IN' }, 'TAXM1')?.TAXM1 || '1'); return taxOf.get(m); };
  // The shop window of each plant: what it sells, and how much of it is free
  const shops = G.plants.map(p => { const goods = of(G, p).map(g => ({ ...g, free: 0, lgort: g.lgort || p.lgort.fin })), speed = pace(goods), thin = goods.length ? share(goods, speed) : 1, l = buyers(G, p).filter(x => x.share > 0), total = sum(l, x => x.share ** 0.6); return { p, w: p.werks, goods, speed, thin, window: goods.map(g => [g, picked(g, speed)]), buyers: l.map(x => [x, x.share ** 0.6 / total]), sales: staff(p, 'sales', 'salesrep'), crew: staff(p, 'shipping'), value: 0 }; }).filter(s => s.goods.length && s.buyers.length);
  for (const s of shops) for (const [x, w] of s.buyers) if (!x.po) { const sh = x.share / sum(s.buyers, ([y]) => y.share); x.lot = Math.min(4, Math.max(0.35, sh / w)); x.po = rng.int(100, 9000); x.sign = rng.pick(['PO/', 'P', 'ORD-', '', 'WO', 'MAT/', 'PO-']); x.way = rng.chance(0.22) ? 'PORT' : ''; x.home = s; }
  // The largest makers of machines send their orders as messages; the interface settings of 'legacy' are made for the customers on this list
  const edi = [...new Set(shops.flatMap(s => s.buyers.map(b => b[0])))].filter(x => x.kind === 'oem' && !x.idle).sort((a, b) => b.share - a.share || (a.kunnr < b.kunnr ? -1 : 1)).slice(0, 5); for (const x of edi) x.way = 'EDI';
  if (sys.legacy) q.push(c.start, '000100', () => { sys.legacy.ediCustomers = [...sys.legacy.ediCustomers ?? [], ...edi.map(x => x.kunnr)]; });
  const wanted = (matnr, werks) => db.query(`SELECT COALESCE(SUM("OMENG"),0) n FROM "VBBE" WHERE "MANDT"=? AND "MATNR"=? AND "WERKS"=?`, M, matnr, werks)[0].n;
  const look = s => { for (const g of s.goods) g.free = stockOf(g.matnr, s.w, g.lgort) - wanted(g.matnr, s.w); };

  // ---------- Orders
  const nice = (n, g) => { n = Math.max(1, Math.round(n)); return n > 400 ? Math.round(n / 50) * 50 : n > 80 ? Math.round(n / 10) * 10 : n > 22 ? Math.round(n / 5) * 5 : n; };
  function basket(s, x, value, n) {
    if (s.thin < 1) { const m = n * s.thin / often(s.thin); n = Math.max(1, Math.floor(m) + (rng.chance(m % 1) ? 1 : 0)); }
    const got = new Set(), out = [], each = s.speed * value; for (let i = 0, t = 0; i < n && t < n * 4; t++) {
      const g = rng.weighted(s.window); if (got.has(g)) continue; got.add(g); let m = nice(each * (0.4 + rng.next() * 1.2) / g.price, g);
      if (g.free < m) { if (g.free >= 1 && rng.chance(0.75)) m = Math.max(1, Math.floor(g.free * (g.free > 4 ? 0.6 : 1))); else if (!rng.chance(0.09)) continue; } // what is not there is seldom promised
      g.free -= m; i++; out.push({ matnr: g.matnr, werks: s.w, menge: m, ...(rng.chance(0.012) && { netpr: r2(g.price * rng.int(88, 98) / 100) }) });
    } return out;
  }
  const ponr = x => `${x.sign}${x.po += rng.int(1, 9)}`, open = v => get('VBUK', { VBELN: v }, 'GBSTK')?.GBSTK !== 'C', fresh = (v, n) => { const u = get('VBUP', { VBELN: v, POSNR: n }, 'LFSTA', 'GBSTA'); return u?.LFSTA === 'A' && u.GBSTA !== 'C'; };
  function order(e, s, x, more = {}) {
    if (x.stopped || (x.from && x.from > e.date)) return; const size = x.lot * (1 + GROWTH * daysBetween(from, e.date) / 365) * rng.quantile([[0.05, 0.25], [0.25, 0.55], [0.5, 0.85], [0.75, 1.3], [0.92, 2], [1, 3.4]]), items = more.items || basket(s, x, size, Math.min(rng.weighted(ITEMS), Math.max(2, s.goods.length >> 1))); if (!items.length) return;
    let n = rng.weighted([[rng.int(2, 4), 40], [7, 22], [14, 17], [rng.int(5, 20), 14], [28, 7]]); let d = addDays(e.date, n); while (off(d)) d = addDays(d, 1);
    const auto = !more.user && x.way, noNumber = !auto && !more.bstnk && rng.chance(0.013), user = more.user || (auto ? U.batch : mostly(s.sales)), r = run(e, 'VA01', user, { auart: 'TA', vkorg: x.vkorg || '1000', vtweg: x.vtweg, kunnr: x.kunnr, ...(x.shipTo?.length && rng.chance(0.55) && { kunwe: rng.pick(x.shipTo) }), bstnk: noNumber ? '' : more.bstnk || ponr(x), bstdk: addDays(e.date, -rng.int(0, 3)), bsark: auto || rng.weighted([['TELE', 3], ['EMAI', 6], ['MUEN', 1], ['', 2]]), vdatu: more.wait !== undefined ? addDays(e.date, more.wait) : d, items, ...more.head }); if (!r.ok) return;
    const o = { v: r.result.vbeln, x, s, items: r.result.items, user: auto ? s.sales[0] : user }; if (noNumber && rng.chance(0.85)) plan(e, rng.int(0, 5), f => open(o.v) && run(f, 'VA02', user, { vbeln: o.v, bstnk: ponr(x) }));
    if (r.result.held) blocked(e, o); else if (!more.items) edits(e, o); return o;
  }
  const waits = new Map();
  function blocked(e, o) { // the credit controller releases most orders, some are turned down
    const n = (waits.get(o.x.kunnr) || 0) + 1, held = () => get('VBUK', { VBELN: o.v }, 'CMGST').CMGST === 'B' && open(o.v), y = rng.next(); waits.set(o.x.kunnr, n);
    if (y < 0.9) plan(e, rng.int(0, 4), f => { if (!held()) return; const user = mostly(by.credit); if (n % 5 === 0) { const l = get('KNKK', { KUNNR: o.x.kunnr, KKBER: '1000' }, 'KLIMK', 'SKFOR', 'SAUFT', 'SSOBL'), limit = l && Math.round(Math.min(l.KLIMK * 1.3, (l.SKFOR + l.SSOBL + l.SAUFT) * 1.25) / 50000) * 50000; if (limit > l?.KLIMK) run(f, 'FD32', user, { kunnr: o.x.kunnr, limit, review: addDays(f.date, 365) }); } run(f, 'VKM3', user, { vbeln: o.v }); });
    else if (y < 0.99) plan(e, rng.int(6, 30), f => held() && run(f, 'VA02', o.user, { vbeln: o.v, items: o.items.map(i => ({ posnr: i.posnr, abgru: '50' })) }));
  }
  function edits(e, o) {
    const i = o.items[0], y = rng.next(); if (y < 0.03) plan(e, rng.int(0, 3), f => fresh(o.v, i.posnr) && run(f, 'VA02', o.user, { vbeln: o.v, items: [{ posnr: i.posnr, menge: Math.max(1, Math.round(i.menge * rng.pick([0.5, 0.7, 1.2, 1.5]))) }] }));
    else if (y < 0.05) plan(e, rng.int(1, 5), f => fresh(o.v, i.posnr) && run(f, 'VA02', o.user, { vbeln: o.v, items: [{ posnr: i.posnr, vdatu: addDays(f.date, rng.int(7, 40)) }] }));
    else if (y < 0.068) plan(e, rng.int(1, 8), f => { const l = (rng.chance(0.6) ? [i] : o.items).filter(k => fresh(o.v, k.posnr)); if (l.length) run(f, 'VA02', o.user, { vbeln: o.v, items: l.map(k => ({ posnr: k.posnr, abgru: rng.pick(['02', '03', '04', '10']) })) }); });
  }
  // A repair: hours of the shop on the same order as the parts that were used. The invoice waits until the machine is ready.
  function repair(e, s, x) {
    const l = rng.weighted([[G.labour[0], 6], [G.labour[1], 3], [G.labour[2], 1]]), parts = basket(s, x, x.lot * 0.8, rng.weighted([[1, 3], [2, 4], [3, 3], [5, 1]])), days = rng.int(3, 12), user = mostly(s.sales);
    const o = order(e, s, x, { items: [...parts, { matnr: l.matnr, werks: s.w, menge: l === G.labour[2] ? 1 : rng.int(2, 26) }], wait: days, bstnk: `RP ${s.w.slice(2)}/${pad(s.jobs = (s.jobs || rng.int(200, 900)) + rng.int(1, 3), 5)}`, user, head: { faksk: '01' } }); if (!o) return;
    const ready = (f, n) => { const u = get('VBUK', { VBELN: o.v }, 'GBSTK', 'LFSTK', 'CMGST'); if (u.GBSTK === 'C') return; if ((u.LFSTK === 'A' || u.LFSTK === 'B' || u.CMGST === 'B') && n < 5) return plan(f, 4, g => ready(g, n + 1)); if (u.CMGST === 'B') return;
      if (run(f, 'VA02', mostly(s.sales), { vbeln: o.v, faksk: '' }).ok) q.push(f.date, `20${pad(rng.int(5, 50), 2)}50`, g => { if (get('VBUK', { VBELN: o.v }, 'FKSAK')?.FKSAK === 'A') { const r = run(g, 'VF01', mostly(by.billing), { vbeln: o.v }); if (r.ok) told(g, r.result); } for (const v of new Set(db.select('LIPS', { VGBEL: o.v }, { fields: ['VBELN'] }).map(z => z.VBELN))) bill(g, v); for (const v of new Set(db.select('VBFA', { VBELV: o.v, VBTYP_N: 'M' }, { fields: ['VBELN'] }).map(z => z.VBELN))) read(g, v); }); };
    plan(e, days + rng.int(0, 2), f => ready(f, 0));
  }
  // Large customers ask for a price first. Not every quotation becomes an order.
  function quotation(e, s) {
    const l = s.buyers.filter(([x]) => ['oem', 'gov'].includes(x.kind) && !x.stopped && !(x.from && x.from > e.date)); if (!l.length) return; const x = rng.weighted(l), user = mostly(s.sales), items = basket(s, x, x.lot * rng.int(8, 26) / 10, Math.min(rng.int(2, 9), Math.max(2, s.goods.length >> 1))); if (!items.length) return;
    for (const i of items) s.goods.find(g => g.matnr === i.matnr).free += i.menge; const r = run(e, 'VA21', user, { auart: 'AG', vkorg: x.vkorg || '1000', vtweg: x.vtweg, kunnr: x.kunnr, bnddt: addDays(e.date, 45), items }); if (!r.ok || !rng.chance(0.45)) return;
    plan(e, rng.int(3, 30), f => order(f, s, x, { user, items: r.result.items.map(i => ({ vgpos: i.posnr })), head: { vgbel: r.result.vbeln } }));
  }
  for (let d = addDays(from, -11); d <= last; d = addDays(d, 1)) {
    if (off(d)) continue; const dd = +d.slice(6), pace = SEASON[+d.slice(4, 6) - 1] * (weekday(d) === 6 ? 0.45 : 1.09) * (dd >= 26 ? 1.3 : dd <= 4 ? 0.82 : 1);
    for (const s of shops) {
      const n = PER * s.p.weight * often(s.thin) * pace * (0.8 + rng.next() * 0.4), k = Math.floor(n) + (rng.chance(n % 1) ? 1 : 0); q.push(d, '0701' + pad(rng.int(0, 59), 2), () => look(s));
      for (let i = 0; i < k; i++) q.push(d, clock(), e => { const x = rng.weighted(s.buyers); if (s.p.kind === 'service' && G.labour && rng.chance(0.45)) repair(e, s, x); else order(e, s, x); });
      if (d >= from && rng.chance(0.17 * s.p.weight)) q.push(d, clock(), e => quotation(e, s));
      if (d >= from && rng.chance(0.035 * s.p.weight)) q.push(d, clock(), e => { const x = rng.weighted(s.buyers), g = s.goods.filter(g => g.free >= 2).sort((a, b) => a.price - b.price)[rng.int(0, 5)]; if (g) order(e, s, x, { items: [{ matnr: g.matnr, werks: s.w, menge: 1 }], wait: 2, bstnk: 'WARRANTY ' + rng.int(100, 9999), head: { auart: 'KL' }, user: mostly(s.sales) }); });
    }
  }

  // ---------- Dispatch: the job of the early morning makes the deliveries, one lorry a day and direction takes them away
  const gone = new Map(), gate = (e, d, fn) => { while (off(d)) d = addDays(d, 1); if (d > last) return; q.push(d, at(rng.int(Math.max(570, d === e.date ? minutes(e.time) + 25 : 570), 1040)), fn); };
  const enough = v => !db.select('LIPS', { VBELN: v }, { fields: ['MATNR', 'WERKS', 'LGORT', 'LGMNG'] }).some(i => stockOf(i.MATNR, i.WERKS, i.LGORT) < i.LGMNG);
  for (const s of shops) {
    s.plates = Array.from({ length: 11 }, () => `${({ 13: 'MH', '06': 'GJ', 22: 'TN', 10: 'KA', 12: 'MP', '07': 'HR', 19: 'PB', 34: 'JH', 25: 'WB', '01': 'AP', 20: 'RJ' })[s.p.regio] || 'MH'}${pad(rng.int(1, 48), 2)}${rng.pick(['A', 'B', 'C', 'G', 'T'])}${rng.pick(['A', 'E', 'K', 'P', 'V', 'Z'])}${pad(rng.int(101, 9989), 4)}`);
    s.haul = (G.hauliers || []).find(v => v.regio === s.p.regio) || (G.hauliers || [])[s.p.nr % (G.hauliers?.length || 1)]; s.lr = rng.int(12000, 88000);
    for (let d = from; d <= last; d = addDays(d, 1)) if (!off(d)) q.push(d, `05${pad(12 + (s.p.nr * 2) % 40, 2)}${pad(rng.int(0, 59), 2)}`, e => { const r = run(e, 'VL10A', U.batch, { vstel: s.p.vstel, date: addDays(d, weekday(d) === 6 ? 2 : 1) }); if (r.ok) for (const x of r.result.deliveries) { let day = rng.chance(0.82) ? d : addDays(d, rng.weighted([[1, 6], [2, 3], [4, 1]])); gate(e, day, f => ship(f, s, x.vbeln)); } });
  }
  function ship(e, s, v, tries = 0) {
    const l = get('LIKP', { VBELN: v }, 'KUNAG', 'WADAT_IST', 'ERDAT', 'ROUTE'); if (!l || +l.WADAT_IST) return; if (!enough(v)) { if (tries < 4) return gate(e, addDays(e.date, 1 + tries), f => ship(f, s, v, tries + 1)); return run(e, 'VL02N', mostly(s.crew), { vbeln: v, delete: true }); }
    const user = mostly(s.crew), first = rng.chance(0.012) && get('LIPS', { VBELN: v, POSNR: '000010' }, 'LFIMG'), traid = s.plates[(+e.date.slice(6) + (minutes(e.time) > 800 ? 5 : 0)) % s.plates.length], note = `${s.w.slice(1)}/${s.lr += rng.int(1, 3)}`;
    if (!run(e, 'VL02N', user, { vbeln: v, pick: true, post: true, budat: posted(e, l.ERDAT), traid, bolnr: note, ...(first?.LFIMG > 3 && { items: [{ posnr: '000010', menge: first.LFIMG - 1 }] }) }).ok) return;
    const k = s.w + e.date; if (!gone.has(k)) { gone.set(k, { s, day: e.date, load: [], traid, note }); q.push(e.date, at(1062 + rng.int(0, 40)), f => leave(f, k)); q.push(e.date, `20${pad(rng.int(5, 50), 2)}30`, f => evening(f, k)); } gone.get(k).load.push(v);
    if (rng.chance(0.38)) q.push(e.date, at(Math.min(1050, minutes(e.time) + rng.int(4, 50))), f => bill(f, v)); // this invoice travels with the goods
  }
  const bill = (f, v) => { const u = get('VBUK', { VBELN: v }, 'FKSTK', 'WBSTK'); if (u?.FKSTK !== 'A' || u.WBSTK !== 'C' || !billable(db, v)) return; const r = run(f, 'VF01', mostly(by.billing), { vbeln: v }); if (r.ok) told(f, r.result); };
  const seen = new Set(), told = (e, i) => { const x = known.get(i.kunnr); if (x && i.status === 'C' && !seen.has(i.vbeln)) { seen.add(i.vbeln); if (x.home) x.home.value += i.net; follow(e, i, x); done(e, i); } };
  const read = (e, n) => { const b = get('VBRK', { VBELN: n }, 'KUNRG', 'NETWR', 'MWSBK', 'FKDAT', 'ZTERM', 'RFBSK', 'BUKRS'); told(e, { vbeln: n, gross: r2(b.NETWR + b.MWSBK), net: b.NETWR, status: b.RFBSK, kunnr: b.KUNRG, fkdat: b.FKDAT, bukrs: b.BUKRS, zterm: b.ZTERM }); };
  // At night: the invoices that the billing run has made for today's goods, and what it left out
  function evening(e, k) {
    const { load } = gone.get(k); gone.delete(k); for (const v of load) { const n = db.select('VBFA', { VBELV: v, VBTYP_N: 'M' }, { fields: ['VBELN'], limit: 1 })[0]?.VBELN; if (!n) { bill(e, v); continue; }
      read(e, n); }
  }

  // ---------- Lorries: papers in the evening, arrival, and what the haulier gets against a framework order for half a year
  const frames = new Map(), unpaid = new Map(), RATES = { kg: 190, km: 0.8, stop: 850, diesel: 11, min: 5200 };
  function frame(e, s) {
    const k = s.haul.lifnr, old = frames.get(k); if (old === null || (old && old.until > e.date && old.spent < old.value * 0.86)) return old; frames.set(k, null);
    const value = Math.round(Math.max(9e6, old ? old.spent / Math.max(20, daysBetween(old.from, e.date)) * 182 * 1.4 : 0) / 1e5) * 1e5, o = { from: e.date, until: addDays(e.date, 181), value, spent: 0 }, r = run(e, 'ME21N', staff(s.p, 'buyer')[0], { bsart: 'FO', bukrs: '1000', ekorg: c.ekorg, ekgrp: c.ekgrp[1], lifnr: k, bedat: e.date, kdatb: e.date, kdate: o.until, items: [{ txz01: 'Freight outward', matkl: 'S001', menge: 1, meins: 'LE', netpr: value, werks: s.w, eindt: o.until, mwskz: s.haul.regio === s.p.regio ? 'G1' : 'I1', pstyp: '9', knttp: 'K', kostl: s.p.kostl.sales || s.p.kostl.store, hkont: SD.freightOut }] }); if (!r.ok) { frames.delete(k); return null; }
    o.ebeln = r.result.ebeln; o.werks = s.w; h.release(e, { ebeln: o.ebeln, bukrs: '1000' }, () => frames.set(k, o)); return null;
  }
  function leave(e, k) {
    const x = gone.get(k), { s } = x, load = x.load.filter(v => get('VBUK', { VBELN: v }, 'WBSTK')?.WBSTK === 'C').slice(0, 30); if (!load.length || !s.haul) return; const routes = [...new Set(db.select('LIKP', { VBELN: load }, { fields: ['ROUTE'] }).map(l => l.ROUTE))].map(r => get('TVRO', { ROUTE: r })).filter(Boolean).sort((a, b) => b.DISTZ - a.DISTZ), way = routes[0]; if (!way) return;
    const r = run(e, 'VT01N', mostly(s.crew), { tplst: '1000', route: way.ROUTE, vsart: way.VSART || '01', lifnr: s.haul.lifnr, vehicle: x.traid, note: x.note, deliveries: load, endda: addDays(e.date, Math.ceil(way.TRAZT)) }); if (!r.ok) return; const { tknum, km } = r.result;
    plan(e, Math.ceil(way.TRAZT) + rng.weighted([[0, 6], [1, 3], [3, 1]]), f => run(f, 'VT02N', mostly(s.crew), { tknum })); if (rng.chance(0.998)) plan(e, rng.weighted([[1, 4], [2, 4], [4, 2], [7, 1]]), f => freight(f, s, tknum, km ?? way.DISTZ, x.day));
  }
  function freight(e, s, tknum, km, day, tries = 0) {
    const o = frame(e, s); if (!o) return tries < 12 && plan(e, 3, f => freight(f, s, tknum, km, day, tries + 1));
    const r = run(e, 'VI01', mostly(by.transport), { tknum, budat: posted(e, day), ebeln: o.ebeln, ebelp: '00010', werks: o.werks, rates: [{ kg: r2((RATES.kg + RATES.km * km) * (0.96 + rng.next() * 0.1)), stop: RATES.stop, diesel: RATES.diesel, min: RATES.min, fkpty: 'Z001', text: 'Road freight' }] }); if (!r.ok) { if (/exceeds/.test(r.message)) o.spent = o.value; return tries < 12 && /locked|exceeds/.test(r.message) && plan(e, 3, f => freight(f, s, tknum, km, day, tries + 1)); }
    o.spent += r.result.net; if (!unpaid.has(o.ebeln)) unpaid.set(o.ebeln, { lifnr: s.haul.lifnr, list: [] }); unpaid.get(o.ebeln).list.push(...r.result.items);
  }
  let bills = 300; for (let d = from; d <= last; d = addDays(d, 1)) if (['07', '22'].includes(d.slice(6))) for (const v of G.hauliers || []) plan(d, rng.int(0, 4), e => { for (const [ebeln, x] of unpaid) if (x.lifnr === v.lifnr && x.list.length) { const mwskz = get('EKPO', { EBELN: ebeln, EBELP: '00010' }, 'MWSKZ').MWSKZ, l = x.list.splice(0); for (let i = 0; i < l.length; i += 60) run(e, 'MIRO', mostly(U.ap), { bukrs: '1000', lifnr: v.lifnr, bldat: addDays(e.date, -rng.int(1, 4)), budat: e.date, xblnr: `${v.name.slice(0, 2).toUpperCase()}/${e.date.slice(2, 4)}/${pad(bills += rng.int(3, 17), 5)}`, bktxt: 'Freight outward', items: l.slice(i, i + 60).map(y => ({ ebeln, ebelp: '00010', wrbtr: y.net, mwskz, lfbnr: y.lblni, lfgja: y.mjahr, lfpos: '0001' })) }); } });

  // ---------- After the invoice: wrong invoices, goods that come back, prices that were wrong
  const dead = v => { const b = get('VBRK', { VBELN: v }, 'FKSTO'); return !b || !!b.FKSTO; };
  function follow(e, i, x) {
    const y = rng.next(); if (y < 0.0035) plan(e, rng.int(0, 4), f => { if (!dead(i.vbeln) && db.count('BSID', { BUKRS: '1000', KUNNR: x.kunnr, BELNR: i.vbeln }) && !db.count('BSID', { BUKRS: '1000', KUNNR: x.kunnr, REBZG: i.vbeln })) { const d = get('VBRP', { VBELN: i.vbeln }, 'VGBEL', 'VGTYP'); if (run(f, 'VF11', mostly(by.billing), { vbeln: i.vbeln }).ok && d.VGTYP === 'J') plan(f, 1, g => { const n = db.select('VBFA', { VBELV: d.VGBEL, VBTYP_N: 'M' }, { fields: ['VBELN'] }).map(z => z.VBELN).find(z => !dead(z)); if (!n) bill(g, d.VGBEL); else read(g, n); }); } });
    else if (y < 0.0205) plan(e, rng.int(5, 28), f => takeBack(f, i, x)); else if (y < 0.0285) plan(e, rng.int(4, 30), f => memo(f, i.vbeln, x, 'G2', '102')); else if (y < 0.031) plan(e, rng.int(4, 20), f => memo(f, i.vbeln, x, 'L2', '102'));
  }
  const lift = (e, v, days) => plan(e, days, f => { if (run(f, 'VA02', mostly(by.billing), { vbeln: v, faksk: '' }).ok) q.push(f.date, `20${pad(rng.int(5, 50), 2)}40`, g => get('VBUK', { VBELN: v }, 'FKSAK')?.FKSAK === 'A' && run(g, 'VF01', mostly(by.billing), { vbeln: v })); });
  function takeBack(e, i, x) {
    if (x.stopped || dead(i.vbeln)) return; const s = x.home, l = db.select('VBRP', { VBELN: i.vbeln }, { order: 'POSNR' }).filter(l => l.VGTYP === 'J'); if (!l.length) return; const some = rng.chance(0.7) ? [rng.pick(l)] : l.slice(0, rng.int(2, 4)), take = some.map(it => ({ it, n: Math.max(1, Math.round(it.FKIMG * rng.pick([0.1, 0.3, 1]))) })), r = run(e, 'VA01', mostly(s.sales), { auart: 'RE', vgbel: i.vbeln, augru: rng.pick(['101', '104']), bstnk: 'RET ' + rng.int(1000, 9999), items: take.map(({ it, n }) => ({ vgpos: it.POSNR, menge: n })) }); if (!r.ok) return; const v = r.result.vbeln;
    plan(e, rng.int(2, 10), f => { const d = run(f, 'VL01N', mostly(s.crew), { vbeln: v }); if (!d.ok || !run({ ...f, time: later(f.time) }, 'VL02N', mostly(s.crew), { vbeln: d.result.vbeln, post: true }).ok) return; if (!rng.chance(0.012)) lift(f, v, rng.int(1, 9));
      const lgort = get('LIPS', { VBELN: d.result.vbeln }, 'LGORT').LGORT; if (rng.chance(0.88)) plan(f, rng.int(1, 6), g => run(g, 'MIGO', s.crew[0], { bwart: '453', budat: g.date, bldat: g.date, items: take.map(({ it, n }) => ({ matnr: it.MATNR, werks: s.w, lgort, menge: r3(n * it.UMVKZ / it.UMVKN) })) })); });
  }
  function memo(e, vbeln, x, auart, augru, amount) {
    if (dead(vbeln)) return; const l = db.select('VBRP', { VBELN: vbeln }, { order: 'NETWR DESC', limit: 1 })[0], net = amount || r2(Math.max(50, l.NETWR * rng.int(2, 9) / 100)), r = run(e, 'VA01', mostly(x.home.sales), { auart, vkorg: x.vkorg || '1000', vtweg: x.vtweg, kunnr: x.kunnr, augru, bstnk: 'REF ' + vbeln.slice(2), items: [{ matnr: l.MATNR, werks: l.WERKS, menge: 1, vrkme: l.MEINS, netpr: net }] }); if (r.ok && rng.chance(0.985)) lift(e, r.result.vbeln, rng.int(1, 8)); return r.ok && r.result.vbeln;
  }
  G.memo = memo; G.shops = shops;
  // Once a month the sales people go through what should have left long ago
  for (let d = addDays(from, 95); d <= last; d = addDays(d, 1)) if (d.slice(6) === '09') q.push(workday(d), at(rng.int(600, 700)), e => {
    for (const k of db.query(`SELECT k."VBELN" v, k."KUNNR" n FROM "VBUK" u CROSS JOIN "VBAK" k ON k."MANDT"=u."MANDT" AND k."VBELN"=u."VBELN" WHERE u."MANDT"=? AND u."VBTYP"='C' AND u."LFSTK" IN ('A','B') AND u."CMGST"<>'B' AND k."LIFSK"='' AND k."VDATU"<? ORDER BY 1`, M, addDays(e.date, -55))) {
      const x = known.get(k.n); if (!x?.home || rng.chance(0.25)) continue; const items = db.select('VBUP', { VBELN: k.v }, { order: 'POSNR', fields: ['POSNR', 'GBSTA', 'LFSTA'] }).filter(i => i.GBSTA !== 'C' && 'AB'.includes(i.LFSTA || '-')).map(i => ({ posnr: i.POSNR, abgru: rng.pick(['04', '10', '10']) })); if (items.length) q.push(e.date, later(e.time), f => run(f, 'VA02', mostly(x.home.sales), { vbeln: k.v, items }));
    }
  });

  // ---------- From the factories to the distribution centres and service plants, once a week from each factory that makes something for them
  const coming = new Map(), more = (k, n) => coming.set(k, r3((coming.get(k) || 0) + n)); let papers = rng.int(300, 900);
  for (const s of shops.filter(s => s.p.kind !== 'factory')) {
    const lanes = new Map(); for (const g of s.goods) for (const w of byWerks.has(g.from) && g.from !== s.w ? [g.from] : []) lanes.set(w, [...(lanes.get(w) || []), g]);
    [...lanes].forEach(([w, goods], n) => { for (let d = workday(addDays(from, 1 + (s.p.nr * 2 + n) % 6)); d <= last; d = addDays(d, 7)) q.push(workday(d), clock(), e => transfer(e, byWerks.get(w), s, goods)); });
  }
  function transfer(e, a, s, goods) {
    const list = []; for (const g of goods) {
      const day = (G.ownPlan.get(g.matnr + '|' + s.w) || 0) / 30, have = stockOf(g.matnr, s.w, g.lgort) + (coming.get(g.matnr + s.w) || 0) - wanted(g.matnr, s.w), want = day * COVER[s.p.kind] - have; if (want < Math.max(1, day * 5)) continue;
      const free = stockOf(g.matnr, a.werks, a.lgort.fin) - wanted(g.matnr, a.werks), n = Math.floor(Math.min(want, free * 0.6)); if (n >= 1) list.push({ g, n: n > 30 ? Math.floor(n / 5) * 5 : n });
    } if (!list.length) return; list.sort((x, y) => y.n * y.g.price - x.n * x.g.price).splice(28);
    const r = run(e, 'ME21N', staff(s.p, 'buyer')[0], { bsart: 'UB', bukrs: '1000', ekorg: c.ekorg, reswk: a.werks, ekgrp: c.ekgrp[1], bedat: e.date, items: list.map(({ g, n }) => ({ matnr: g.matnr, werks: s.w, lgort: g.lgort, menge: n, eindt: addDays(e.date, 5) })) }); if (!r.ok) return; const ebeln = r.result.ebeln; for (const { g, n } of list) more(g.matnr + s.w, n);
    plan(e, rng.int(0, 2), f => {
      const ok = list.map((x, i) => ({ ...x, ebelp: pad((i + 1) * 10, 5) })).filter(x => stockOf(x.g.matnr, a.werks, a.lgort.fin) >= x.n); for (const x of list) if (!ok.some(y => y.g === x.g)) more(x.g.matnr + s.w, -x.n); if (!ok.length) return; const xblnr = `${a.werks}/${f.date.slice(2, 4)}/${pad(papers += rng.int(1, 3), 6)}`;
      const out = run(f, 'MIGO', mostly(staff(a, 'warehouse')), { bwart: '351', budat: f.date, bldat: f.date, xblnr, bktxt: `Transfer to ${s.p.town}`.slice(0, 25), items: ok.map(x => ({ ebeln, ebelp: x.ebelp, menge: x.n, lgort: a.lgort.fin })) }); if (!out.ok) { for (const x of ok) more(x.g.matnr + s.w, -x.n); return; }
      // Between two states the transfer is a supply: tax invoice with IGST on the value that was moved. Inside a state both plants have the same GSTIN.
      let igst = 0; if (a.regio !== s.p.regio) { const at = new Map(ok.map(x => [x.g.matnr, RATE[tax(x.g.matnr)] || 18])); igst = r2(sum(db.select('MSEG', { MBLNR: out.result.mblnr, MJAHR: out.result.mjahr, BWART: '351' }, { fields: ['MATNR', 'DMBTR', 'SHKZG'] }).filter(m => m.SHKZG === 'H'), m => m.DMBTR * at.get(m.MATNR) / 100)); if (igst > 0 && !run({ ...f, time: later(f.time) }, 'FB50', U.accountant, { bukrs: '1000', budat: f.date, bldat: f.date, xblnr, text: `IGST transfer ${a.werks}-${s.w}`, items: [{ hkont: TRANSIT, shkzg: 'S', wrbtr: igst, zuonr: ebeln, prctr: a.prctr }, { hkont: '0000175012', shkzg: 'H', wrbtr: igst, zuonr: ebeln, prctr: a.prctr }] }).ok) igst = 0; }
      plan(f, a.regio === s.p.regio ? rng.int(1, 2) : rng.int(2, 6), g => {
        if (!run(g, 'MIGO', mostly(staff(s.p, 'warehouse')), { bwart: '101', budat: g.date, bldat: g.date, xblnr, items: ok.map(x => ({ ebeln, ebelp: x.ebelp, menge: x.n, lgort: x.g.lgort })) }).ok) return; for (const x of ok) more(x.g.matnr + s.w, -x.n);
        if (igst) plan(g, rng.int(0, 3), k => run(k, 'FB50', U.accountant, { bukrs: '1000', budat: k.date, bldat: f.date, xblnr, text: `IGST receipt ${a.werks}-${s.w}`, items: [{ hkont: ACC.igst, shkzg: 'S', wrbtr: igst, zuonr: ebeln, prctr: s.p.prctr }, { hkont: TRANSIT, shkzg: 'H', wrbtr: igst, zuonr: ebeln, prctr: s.p.prctr }] }));
      });
    });
  }
}

function verify(sys, c, assert) {
  const { db } = sys, M = db.mandt, w = sys.group.plants.map(p => `'${p.werks}'`).join(), n = (s, ...a) => db.query(s, ...a)[0].n; if (daysBetween(c.start, sys.now || c.end) < 25) return;
  for (const p of sys.group.plants) assert.ok(n(`SELECT COUNT(*) n FROM "LIPS" WHERE "MANDT"=? AND "WERKS"=?`, M, p.werks) > 0, `plant ${p.werks} delivers nothing`);
  assert.equal(n(`SELECT COUNT(*) n FROM "VBRP" i JOIN "VBRK" k ON k."MANDT"=i."MANDT" AND k."VBELN"=i."VBELN" JOIN "T001W" t ON t."MANDT"=i."MANDT" AND t."WERKS"=i."WERKS" JOIN "VBPA" a ON a."MANDT"=i."MANDT" AND a."VBELN"=i."VBELN" AND a."PARVW"='WE' JOIN "KNA1" r ON r."MANDT"=a."MANDT" AND r."KUNNR"=a."KUNNR" WHERE i."MANDT"=? AND i."WERKS" IN (${w}) AND k."VBTYP"='M' AND r."LAND1"='IN' AND (t."REGIO"=r."REGIO")<>(i."MWSKZ" IN ('A1','A2'))`, M), 0, 'CGST and SGST inside a state, IGST between states');
  // Tax on transfers: what still lies on the transit account belongs to goods on their way
  const open = db.query(`SELECT "ZUONR" z, SUM(CASE "SHKZG" WHEN 'S' THEN "DMBTR" ELSE -"DMBTR" END) v, MIN("BUDAT") d FROM "BSIS" WHERE "MANDT"=? AND "BUKRS"='1000' AND "HKONT"=? GROUP BY 1`, M, TRANSIT); assert.ok(open.every(x => x.v > -0.01 && (x.v < 0.01 || daysBetween(x.d, sys.now || c.end) < 25)), 'tax on transfers stays in transit');
}
export default { customizing, master, opening, history, verify };
