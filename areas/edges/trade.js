// Own customers, own materials and the steps from an order to the payment, for the hard cases of rows 02, 07 and 08.
import { addDays, fiscal, pad, r2 } from '../../core/util.js';
import { ACC } from '../../setup/company.js';
import { customerRows } from '../sales/master.js';
import { creator, gstCheck } from '../sales/late.js';
import { numbered } from '../production/master.js';
import { closeNow } from '../production/periods.js';
import { put } from '../kit.js';
import { clock, plus, work } from './own.js';

const NAMES = 'Aarohi Barkha Bhavana Chandrakala Devgiri Eknath Gomati Hirkani Indrajit Jyotirmay Kanchan Lokmanya Madhukar Nandanvan Omkareshwar Padmavati Raigad Sarthak Tuljai Urmila Vainganga Yamai Zunzar Alaknanda Bhimashankar Chintamani Dnyanada Girijatmaj Harishchandra Kusumagraj Manjiri Nirmiti Panchamrut Ratnakar Shivneri Tapovan Vighnahar Wainganga'.split(' ');
// town, region, GST state, postal code start, dialling code, sales office
export const TOWNS = [['Pune', '13', '27', '4110', '020', 'WEST'], ['Nashik', '13', '27', '4220', '0253', 'WEST'], ['Kolhapur', '13', '27', '4160', '0231', 'WEST'], ['Ahmedabad', '06', '24', '3800', '079', 'WEST'], ['Surat', '06', '24', '3950', '0261', 'WEST'], ['Bengaluru', '10', '29', '5600', '080', 'SOUT'], ['Hubli', '10', '29', '5800', '0836', 'SOUT'], ['Hyderabad', '36', '36', '5000', '040', 'SOUT'], ['Jaipur', '20', '08', '3020', '0141', 'NORT']];
export const next = (db, object, n = 1, nr = '01') => { const w = { OBJECT: object, SUBOBJECT: '', NRRANGENR: nr, TOYEAR: '0000' }, x = db.one('NRIV', w), v = Math.max(Number(x.NRLEVEL), Number(x.FROMNUMBER) - 1) + n; db.update('NRIV', w, { NRLEVEL: pad(v, 20) }); return pad(v, 10); };
const LETTERS = 'ABCDEFGHJKLMNPRSTUVWXYZ', ln = (r, n) => Array.from({ length: n }, () => r.pick([...LETTERS])).join('');
const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'; // the last character is never the right check digit, so no number belongs to a real firm
export const gstin = (r, state, name, pan) => { const s = `${state}${pan || `${ln(r, 3)}${/Pvt|Ltd/.test(name) ? 'C' : 'F'}${name[0].toUpperCase()}${pad(r.int(1, 9999), 4)}${ln(r, 1)}`}1Z`; return s + DIGITS[(DIGITS.indexOf(gstCheck(s)) + r.int(1, 35)) % 36]; };
const MORE = 'Abhinav Bhagwati Chaturbhuj Dhanraj Eklavya Ganpati Hariom Jaihind Kailas Lakshya Mahavir Navrang Onkar Parivar Rajyog Shivshakti Trishul Uday Vijayalaxmi Yogiraj Ashtavinayak Balkrishna Chamunda Durgesh Gayatri Hanuman Jagruti Kuldeep Mayur Narmada Pawan Ramdev Sanjivani Tirupati Vrindavan'.split(' '); // when all others are taken
export const freeName = (sys, r, trade) => { const taken = sys.edges.traders ??= new Set(); for (const n of [...r.shuffle(NAMES), ...MORE]) if (!taken.has(n)) { taken.add(n); return `${n} ${trade}`; } throw new Error('no name left for ' + trade); };

/* A customer that was there before the history starts. Gives the plain description with number and address number. The newest numbers of the range, so the day of creation is in the last weeks before the start. */
export function customer(sys, c, r, x) {
  const { db } = sys, [ort, regio, gst, post, std, office] = x.town || r.pick(TOWNS), on = x.from || (sys.edges.lastCustomer = addDays(sys.edges.lastCustomer || addDays(c.start, -44), r.int(0, 1))), y = {
    land: 'IN', ort, regio, gst, office, pin: post + pad(r.int(1, 48), 2), tel: `${std} ${r.int(2000000, 7999999)}`, street: `${r.pick(['Shop', 'Plot', 'Gala'])} ${r.int(1, 240)}, ${r.pick(['Laxmi Road', 'Market Yard', 'Station Road', 'Industrial Estate', 'Ring Road', 'Cloth Market'])}`,
    waers: 'INR', ktokd: 'ZDLR', kdgrp: '01', bukrs: '1000', vkorg: '1000', vtweg: '10', zterm: 'Z030', limit: 3000000, risk: '001', plant: '1010', inco1: 'CPT', inco2: ort, busab: '01', ...x };
  y.tax ??= gstin(r, gst, y.name, y.pan); y.kunnr = next(db, 'DEBITOR'); y.adrnr = next(db, 'ADRNR'); y.from = on; for (const [t, row] of customerRows(y, { by: creator(c, r, on, 'master'), on, adrnr: y.adrnr })) db.insert(t, row); return y;
}
/* A material sold as it is (HAWA), a packaging (VERP, LEIH) or a bought part (ROH), in plant 1010. x: { txt, price (cost), sale (list price), meins, mtart, klasse, kg, hsn } */
export function material(sys, c, r, x) {
  const { db } = sys, mtart = x.mtart || 'HAWA', [base, nr] = { HAWA: [70001000, '04'], VERP: [30000000, '03'], LEIH: [30000000, '03'], ROH: [10001000, '01'] }[mtart], { matnr, erdat } = numbered(db, base, nr, x.from || addDays('20210104', r.int(0, 900))), by = creator(c, r, erdat, 'master'), per = fiscal(addDays(c.start, -1)), meins = x.meins || 'EA', kg = x.kg || 1, pstat = x.sale ? 'KVEDLB' : 'KEDLB', T = { matnr, erdat, ...x };
  db.insert('MARA', { MATNR: matnr, ERSDA: erdat, ERNAM: by, VPSTA: pstat, PSTAT: pstat, MTART: mtart, MBRSH: 'M', MATKL: x.matkl || { HAWA: '08001', VERP: '03001', LEIH: '03001', ROH: '01001' }[mtart], MEINS: meins, BRGEW: r2(kg * 1.05), NTGEW: kg, GEWEI: 'KG', MTPOS_MARA: 'NORM', SPART: x.sale ? '01' : '', TRAGR: '0001', PRDHA: x.sale ? '0000200001' : '' });
  db.insert('MAKT', { MATNR: matnr, SPRAS: 'E', MAKTX: x.txt, MAKTG: x.txt.toUpperCase() }); db.insert('MARM', { MATNR: matnr, MEINH: meins, UMREZ: 1, UMREN: 1, BRGEW: r2(kg * 1.05), GEWEI: 'KG' }); put(sys, 'MLAN', { MATNR: matnr, ALAND: 'IN', TAXM1: '1', TAXM2: '1', TAXM3: '1', ...(x.sale ? {} : { TAXIM: '1' }) });
  db.insert('MARC', { MATNR: matnr, WERKS: '1010', PSTAT: pstat, EKGRP: '002', DISMM: 'ND', PLIFZ: 10, WEBAZ: 1, WZEIT: 12, BESKZ: 'F', STEUC: x.hsn || '84139190', PRCTR: 'PC1000', MTVFP: '02', LADGR: '0001', LGFSB: '0002', PERKZ: 'M', FHORI: '000', LFGJA: per.gjahr, LFMON: per.monat });
  db.insert('MARD', { MATNR: matnr, WERKS: '1010', LGORT: '0002', PSTAT: 'L', ERSDA: erdat, LFGJA: per.gjahr, LFMON: per.monat, LGPBE: `T-${pad(r.int(1, 12), 2)}-${r.int(1, 6)}` }); db.insert('MBEW', { MATNR: matnr, BWKEY: '1010', BWTAR: '', VPRSV: 'V', VERPR: x.price, PEINH: 1, BKLAS: { HAWA: '3100', VERP: '3050', LEIH: '3050', ROH: '3000' }[mtart], LFGJA: per.gjahr, LFMON: per.monat, PSTAT: 'B' });
  if (x.sale) { for (const w of ['10', '20', '40']) put(sys, 'MVKE', { MATNR: matnr, VKORG: '1000', VTWEG: w, SKTOF: 'X', MTPOS: 'NORM', DWERK: '1010', PRODH: '0000200001', KONDM: '02', KTGRM: '01' }); price(sys, c, r, { kschl: 'PR00', tab: 304, key: { VKORG: '1000', VTWEG: '10', MATNR: matnr, KFRST: '' }, vakey: '100010' + matnr, rows: [['20240401', '20250331', x.sale], ['20250401', '20260331', r2(x.sale * 1.04)], ['20260401', '99991231', r2(x.sale * 1.09)]], unit: meins }); }
  return T;
}
// Condition records, as VK11 writes them. Percentages are kept times ten, discounts negative.
export function price(sys, c, r, { kschl, tab, key, vakey, rows, unit, waers = 'INR', on }) {
  const { db } = sys; for (const [a, b, v] of rows) { const KNUMH = next(db, 'KONH'), day = on || (a > c.start ? addDays(a, -9) : a); db.insert('KONH', { KNUMH, ERNAM: creator(c, r, day, 'master'), ERDAT: day, KVEWE: 'A', KOTABNR: tab, KAPPL: 'V', KSCHL: kschl, VAKEY: vakey, DATAB: a, DATBI: b }); db.insert('KONP', { KNUMH, KOPOS: 1, KAPPL: 'V', KSCHL: kschl, STFKZ: 'A', KRECH: unit ? 'C' : 'A', KBETR: v, KONWA: unit ? waers : '%', ...(unit && { KPEIN: 1, KMEIN: unit }) }); db.insert('A' + pad(tab, 3), { KAPPL: 'V', KSCHL: kschl, ...key, DATBI: b, DATAB: a, KNUMH }); }
}
// Stock on the evening before the history, against the opening account, which goes on to retained earnings.
export function openingStock(sys, c, items, text) {
  const eve = addDays(c.start, -1), who = { user: sys.users.batch, date: eve, time: '053000' }, must = x => { if (!x.ok) throw new Error(`${text}: ${x.message}`); return x.result; }; if (!items.length) return;
  const d = must(sys.run('MIGO', who, { bwart: '561', budat: eve, bldat: eve, bktxt: text, items: items.map(i => ({ werks: '1010', lgort: '0002', ...i })) })), v = r2(sys.db.select('MSEG', { MBLNR: d.mblnr, MJAHR: d.mjahr }, { fields: ['DMBTR'] }).reduce((s, x) => s + x.DMBTR, 0));
  must(sys.run('FB50', who, { bukrs: '1000', budat: eve, bldat: eve, opening: true, text, items: [{ hkont: ACC.openingStock, shkzg: 'S', wrbtr: v }, { hkont: ACC.retained, shkzg: 'H', wrbtr: v }] }));
}

// Stock at the end of the last month. Production sees to it. Where production does not work (the short build for tests), nobody else does.
export const closing = h => { if (h.sys.edges.closing) return; h.sys.edges.closing = true; h.q.push(h.last, '235959', () => { const { sys } = h, { db } = sys; if (!db.count('MBEWH') || (!h.thin || h.last < addDays(h.c.start, 31)) && db.count('AFRU', { ERSDA: { op: '>=', v: h.c.start } })) return; const end = () => closeNow(db); if (sys.inLuw) end(); else sys.batch(end); }); };

/* The way of one sale. Every step is an event of its own, by the person whose work it is. sale(h, r) gives the steps:
   order(date, x, items, more, then(e, o)), ship(e, o, days, then), bill(e, o, then), pay(e, o, days, then). An order is { vbeln, x, items }, after ship() with vl, after bill() with vf. */
export function sale(h, r) {
  const { sys, U, run, q, last } = h, { db } = sys, by = U.by, me = (l, x) => l[(+x.kunnr || 0) % l.length], at = (d, t, fn) => { d = work(h, d); if (d >= h.c.start && d <= last) q.push(d, t, fn); }, ok = x => x.ok ? x.result : null;
  const S = {
    at, rep: x => me(by.salesrep, x), clerk: x => me(by.shipping.slice(0, 3), x), cashier: x => me(by.ar, x), biller: x => me(by.billing, x),
    order(date, x, items, more, then) { at(date, clock(r, 9, 11), e => { const p = ok(run(e, 'VA01', S.rep(x), { auart: 'TA', vkorg: x.vkorg, vtweg: x.vtweg, kunnr: x.kunnr, bstnk: `${x.po ||= r.pick(['PO/', 'AT-', '', 'ORD '])}${x.no = (x.no || r.int(100, 4000)) + r.int(1, 9)}`, bstdk: e.date, bsark: r.pick(['EMAI', 'TELE', 'SCHR']), vdatu: work(h, addDays(e.date, 7)), items, ...more })); if (p) then?.(e, { ...p, x }); }); },
    // Delivery at once, goods issue some days later. The collective run finds nothing left to deliver.
    ship(e, o, days, then, more) { const v = ok(run(e, 'VL01N', S.clerk(o.x), { vbeln: o.vbeln, date: addDays(e.date, 60) })); if (!v) return; o.vl = v.vbeln; at(addDays(e.date, days), clock(r, 10, 12), f => { const g = ok(run(f, 'VL02N', S.clerk(o.x), { vbeln: o.vl, pick: true, post: true })); if (g) { Object.assign(o, g, { vbeln: o.vbeln, gi: f.date }); then?.(f, o); } }); },
    bill(e, o, then) { q.push(e.date, plus(e.time, r.int(5400, 9000)), f => { const v = ok(run(f, 'VF01', S.biller(o.x), { vbeln: o.vl })); if (v) { o.vf = v.vbeln; o.gross = v.gross; then?.(f, o); } }); },
    open: (kunnr, vf) => db.select('BSID', { BUKRS: '1000', KUNNR: kunnr, BELNR: vf, SHKZG: 'S' }, { limit: 1 })[0],
    pay(e, o, days, then) { at(addDays(e.date, days), clock(r, 11, 16), f => { const i = S.open(o.x.kunnr, o.vf); if (!i) return; const p = ok(run(f, 'F-28', S.cashier(o.x), { bukrs: '1000', kunnr: o.x.kunnr, budat: f.date, bldat: f.date, amount: i.WRBTR, xblnr: o.vf, items: [{ belnr: i.BELNR, gjahr: i.GJAHR, buzei: i.BUZEI }] })); if (p) { o.paid = p; then?.(f, o); } }); },
    // From order to money without anything special
    whole(date, x, items, more = {}, late = r.int(24, 41)) { S.order(date, x, items, more, (e, o) => S.ship(e, o, r.int(2, 6), (f, o) => S.bill(f, o, (g, o) => S.pay(g, o, late)))); },
  }; return S;
}
