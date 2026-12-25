// Own suppliers, own bought materials and the steps from an order to the payment, for the hard cases of rows 06 and 09.
import { readFileSync } from 'node:fs';
import { addDays, fiscal, pad, r2, r3 } from '../../core/util.js';
import { creator } from '../sales/late.js';
import { numbered } from '../production/master.js';
import { clock, work } from './own.js';
import { TOWNS, gstin, next } from './trade.js';

const { measured, invented } = JSON.parse(readFileSync(new URL('../../simulation/calibration.json', import.meta.url)));
const NAMES = 'Anandvan Bahar Chakradhar Devrai Falguni Gulmohar Himgauri Jaltarang Kusumakar Lavanya Mayurpankh Nisarg Palash Ritambhara Sonchafa Tarangan Umbartha Varhad Yugandhara Zenduchi Ajinkya Bakul Chaitraban Dhyas Kadambari Mandakini Nilambari Pushkaraj Sahyagiri Triveni'.split(' ');
const MORE = 'Akshaypatra Bhaktiyog Chhatrapati Dhanvantari Gangotri Hastakala Jagdamba Krantiveer Lokmitra Mahalaxmi Navjeevan Onkar Pragati Rashtravir Shramik Tejasvini Udyogini Vikrant Yuvashakti Anandghan Brahmagiri Chandragiri Dnyaneshwari Gokuldham Harihar Jivhala Karmaveer Lokhandwala Mitramandal Nakshatra'.split(' '); // when all others are taken
/* A supplier that was there before the history starts: LFA1, ADRC, LFB1, LFM1, LFBK. x: { trade, group, town: a row of TOWNS, land, waers, ort, zterm, webre, ekgrp }. Gives { lifnr, name, mwskz, waers } */
export function vendor(sys, c, r, x) {
  const { db } = sys, taken = sys.edges.suppliers ??= new Set(), word = [...r.shuffle(NAMES), ...MORE].find(n => !taken.has(n)), foreign = !!x.land && x.land !== 'IN', [ort, regio, gst, post, std] = foreign ? [x.ort, '', '', x.pin, '00'] : x.town || r.pick(TOWNS), name = x.name || `${word} ${x.trade}`; taken.add(word);
  const on = sys.edges.lastSupplier = addDays(sys.edges.lastSupplier || addDays(c.start, -52), r.int(0, 2)), by = creator(c, r, on, 'master'), lifnr = next(db, 'KREDITOR'), adrnr = next(db, 'ADRNR'), up = (s, n) => s.toUpperCase().slice(0, n).trim(), short = up(name, 40).replace(/[^A-Z0-9]/g, '').slice(0, 10), pin = foreign ? x.pin : post + pad(r.int(1, 48), 2), tel = `${std} ${r.int(2000000, 7999999)}`, zterm = x.zterm || 'Z030', waers = x.waers || 'INR';
  const street = foreign ? x.street : `${r.pick(['Plot', 'Gala', 'Shed'])} ${r.int(1, 240)}, ${r.pick(['MIDC Phase I', 'Industrial Estate', 'Market Yard Road', 'Udyog Nagar', 'Station Road'])}`, bank = r.pick(db.select('BNKA', { BANKS: x.land || 'IN' }, { order: 'BANKL', fields: ['BANKL'] })).BANKL, home = db.one('T001W', { WERKS: '1010' }).REGIO;
  db.insert('LFA1', { LIFNR: lifnr, ANRED: 'Company', KTOKK: foreign ? 'ZIMP' : 'ZDOM', LAND1: x.land || 'IN', NAME1: name, ORT01: ort, PSTLZ: pin, REGIO: regio, STRAS: street, TELF1: tel, SORTL: short, MCOD1: up(name, 25), MCOD3: up(ort, 25), SPRAS: 'E', ADRNR: adrnr, ERDAT: on, ERNAM: by, STCD3: foreign ? '' : gstin(r, gst, name), STKZU: foreign ? '' : 'X' });
  db.insert('ADRC', { ADDRNUMBER: adrnr, DATE_FROM: '00010101', DATE_TO: '99991231', TITLE: '0003', NAME1: name, CITY1: ort, POST_CODE1: pin, STREET: street, COUNTRY: x.land || 'IN', REGION: regio, LANGU: 'E', SORT1: short, TEL_NUMBER: tel, ADDR_GROUP: 'BP', MC_NAME1: up(name, 25), MC_CITY1: up(ort, 25), MC_STREET: up(street, 25), DEFLT_COMM: 'LET', TIME_ZONE: foreign ? '' : 'INDIA', LANGU_CREA: 'E' });
  db.insert('LFB1', { LIFNR: lifnr, BUKRS: '1000', ERDAT: on, ERNAM: by, AKONT: foreign ? '0000161000' : '0000160000', ZTERM: zterm, ZWELS: foreign ? 'I' : 'T', ZUAWA: '012', FDGRV: foreign ? 'A2' : 'A1', REPRF: 'X' });
  db.insert('LFM1', { LIFNR: lifnr, EKORG: '1000', ERDAT: on, ERNAM: by, WAERS: waers, ZTERM: zterm, WEBRE: x.webre ?? 'X', EKGRP: x.ekgrp || (foreign ? '004' : '001'), INCO1: foreign ? 'CIF' : 'FOR', INCO2: foreign ? 'Nhava Sheva' : c.town }); db.insert('LFBK', { LIFNR: lifnr, BANKS: x.land || 'IN', BANKL: bank, BANKN: String(r.int(10, 98)) + pad(r.int(0, 999999999), 9), KOINH: name, BKONT: foreign ? '' : '11' });
  return { lifnr, name, short, waers, land: x.land || 'IN', webre: x.webre ?? 'X', mwskz: foreign ? 'V0' : regio === home ? 'G1' : 'I1', no: r.int(100, 9000) };
}
/* A bought material in one plant. x: { txt, mtart ROH or HIBE, matkl, meins, price, kg, hsn, werks, lgort, marc (more fields), types: { type: price } for split valuation, units: [[unit, umrez]] } */
export function material(sys, c, r, x) {
  const { db } = sys, mtart = x.mtart || 'ROH', [base, nr] = mtart === 'HIBE' ? [20000000, '02'] : [10001000, '01'], { matnr, erdat } = numbered(db, base, nr, x.from || addDays('20190107', r.int(0, 1500))), by = creator(c, r, erdat, 'master'), per = fiscal(addDays(c.start, -1)), now = { LFGJA: per.gjahr, LFMON: per.monat }, werks = x.werks || '1010', lgort = x.lgort || '0001', meins = x.meins || 'EA', kg = x.kg || 1, gross = r3(kg * 1.04);
  db.insert('MARA', { MATNR: matnr, ERSDA: erdat, ERNAM: by, VPSTA: 'KEDLB', PSTAT: 'KEDLB', MTART: mtart, MBRSH: 'M', MATKL: x.matkl || '01005', MEINS: meins, BRGEW: gross, NTGEW: kg, GEWEI: 'KG' }); db.insert('MAKT', { MATNR: matnr, SPRAS: 'E', MAKTX: x.txt, MAKTG: x.txt.toUpperCase() }); db.insert('MARM', { MATNR: matnr, MEINH: meins, UMREZ: 1, UMREN: 1, BRGEW: gross, GEWEI: 'KG' }); for (const [u, n] of x.units || []) db.insert('MARM', { MATNR: matnr, MEINH: u, UMREZ: n, UMREN: 1 });
  db.insert('MARC', { MATNR: matnr, WERKS: werks, PSTAT: 'KEDLB', EKGRP: mtart === 'HIBE' ? '002' : '001', DISMM: 'ND', PLIFZ: 10, WEBAZ: 1, BESKZ: 'F', STEUC: x.hsn || '4016', PRCTR: 'PC1000', MTVFP: '02', LGPRO: lgort, LGFSB: lgort, MAABC: 'C', PERKZ: 'M', FHORI: '000', ...now, ...(x.types && { BWTTY: 'H', XCHAR: 'X' }), ...x.marc });
  db.insert('MARD', { MATNR: matnr, WERKS: werks, LGORT: lgort, PSTAT: 'L', ERSDA: erdat, ...now, LGPBE: `${r.pick(['L', 'M', 'N'])}-${pad(r.int(1, 24), 2)}-${r.int(1, 6)}` }); const value = { MATNR: matnr, BWKEY: werks, VPRSV: 'V', PEINH: 1, BKLAS: mtart === 'HIBE' ? '3030' : '3000', ...now, PSTAT: 'B', ...(x.types && { BWTTY: 'H' }) }; db.insert('MBEW', { ...value, BWTAR: '', VERPR: x.price });
  for (const [t, p] of Object.entries(x.types || {})) { db.insert('MBEW', { ...value, BWTAR: t, VERPR: p }); db.insert('MCH1', { MATNR: matnr, CHARG: t, ERSDA: erdat, ERNAM: by }); db.insert('MCHA', { MATNR: matnr, WERKS: werks, CHARG: t, ERSDA: erdat, ERNAM: by, BWTAR: t }); }
  return { matnr, erdat, werks, lgort, meins, ...x };
}
// What a supplier charges for a material: info record and price condition. price for one order unit, which is umrez base units
export function offer(sys, c, r, v, m, price, { meins = m.meins, umrez = 1, days = 10 } = {}) {
  const { db } = sys, on = addDays(c.start, -r.int(8, 20)), by = creator(c, r, on, 'buyer'), infnr = next(db, 'INFOSATZ'), knumh = next(db, 'KONH'), netpr = r2(price), key = v.lifnr + m.matnr;
  db.insert('EINA', { INFNR: infnr, MATNR: m.matnr, MATKL: m.matkl || '01005', LIFNR: v.lifnr, ERDAT: on, ERNAM: by, SORTL: v.short, MEINS: meins, UMREZ: umrez, UMREN: 1, LMEIN: m.meins, URZLA: v.land, MAHN1: 5, MAHN2: 10, MAHN3: 15 });
  db.insert('EINE', { INFNR: infnr, EKORG: '1000', ESOKZ: '0', WERKS: m.werks, ERDAT: on, ERNAM: by, EKGRP: v.land === 'IN' ? '001' : '004', WAERS: v.waers, NORBM: 1, APLFZ: days, UEBTO: c.rules.overDelivery, NETPR: netpr, PEINH: 1, BPRME: meins, BPUMZ: 1, BPUMN: 1, EFFPR: netpr, PRDAT: '99991231', WEBRE: v.webre, MWSKZ: v.mwskz, MTXNO: 'X' });
  db.insert('A017', { KAPPL: 'M', KSCHL: 'PB00', LIFNR: v.lifnr, MATNR: m.matnr, EKORG: '1000', WERKS: m.werks, ESOKZ: '0', DATBI: '99991231', DATAB: on, KNUMH: knumh }); db.insert('KONH', { KNUMH: knumh, ERNAM: by, ERDAT: on, KVEWE: 'A', KOTABNR: 17, KAPPL: 'M', KSCHL: 'PB00', VAKEY: key + '1000' + m.werks + '0', DATAB: on, DATBI: '99991231' });
  db.insert('KONP', { KNUMH: knumh, KOPOS: 1, KAPPL: 'M', KSCHL: 'PB00', STFKZ: 'A', KRECH: 'C', KBETR: netpr, KONWA: v.waers, KPEIN: 1, KMEIN: meins, KUMZA: 1, KUMNE: 1, MEINS: m.meins }); return infnr;
}

/* The way of one purchase. Every step is an event of its own, by the person whose work it is. An order is { ebeln, v, items: [{ m, menge, ebelp, ... }], got: [receipts] }. */
export function buying(h, r) {
  const { sys, U, q, last } = h, { db } = sys, at = (d, fn, a = 9, b = 17) => { d = work(h, d); if (d <= last) q.push(d, clock(r, a, b), fn); }, ok = (e, t, u, p) => { const x = h.run(e, t, u, p); return x.ok ? x.result : null; }, me = (l, x) => l[(+x.lifnr || 0) % l.length], store = w => r.pick(U.warehouse[w]);
  const free = (e, o, then) => { const k = db.one('EKKO', { EBELN: o.ebeln }); if (k.FRGKE !== 'B') return then?.(e, o); h.release(e, { ebeln: o.ebeln, bukrs: k.BUKRS }, f => then?.(f, o), { quick: true }); };
  const S = {
    at, ok, store, stock: m => db.one('MARD', { MATNR: m.matnr, WERKS: m.werks, LGORT: m.lgort })?.LABST || 0,
    // items: { m, menge, netpr?, bwtar?, banfn? }. days until the goods are wanted
    order(e, v, items, then, days = 9) { const x = ok(e, 'ME21N', me(U.buyers, v), { lifnr: v.lifnr, items: items.map(({ m, ...i }) => ({ matnr: m.matnr, werks: m.werks, eindt: addDays(e.date, days), ...i })) }); if (x) free(e, { ebeln: x.ebeln, v, date: e.date, got: [], items: items.map((i, n) => ({ ...i, ebelp: pad((n + 1) * 10, 5) })) }, then); },
    // Goods receipt of everything, or of one item with a quantity. budat: posting date
    receive(e, o, { menge, budat = e.date, text = '' } = {}) { const g = ok(e, 'MIGO', store(o.items[0].m.werks), { bwart: '101', budat, bldat: budat, xblnr: 'DC' + pad(r.int(1, 999999), 6), bktxt: text, items: o.items.map(i => ({ ebeln: o.ebeln, ebelp: i.ebelp, matnr: i.m.matnr, werks: i.m.werks, lgort: i.m.lgort, menge: menge ?? i.menge })) }); if (g) o.got.push({ ...g, budat, menge }); return g; },
    // The bill for one receipt. Gives { belnr, gjahr, accounting }. A block for being early or late is lifted some days later
    bill(e, o, g = o.got[0], more = {}) {
      const x = ok(e, 'MIRO', me(U.ap, o.v), { bukrs: '1000', lifnr: o.v.lifnr, bldat: addDays(e.date, -r.int(0, 2)) < g.budat ? g.budat : e.date, budat: e.date, xblnr: `${o.v.short.slice(0, 3)}/${o.v.no += r.int(1, 7)}`, items: o.items.map((i, n) => { const p = db.one('EKPO', { EBELN: o.ebeln, EBELP: i.ebelp }), m = more.menge ?? g.menge ?? i.menge; return { ebeln: o.ebeln, ebelp: i.ebelp, menge: m, wrbtr: Math.max(.01, r2(m * p.NETPR * (more.factor ?? 1) / p.PEINH)), mwskz: o.v.mwskz, ...(p.WEBRE && { lfbnr: g.mblnr, lfgja: g.mjahr, lfpos: pad(n + 1, 4) }) }; }), ...(more.credit && { credit: true }) });
      if (x?.blocked?.length) at(addDays(e.date, r.int(2, 6)), f => db.count('RBKP_BLOCKED', { BELNR: x.belnr, GJAHR: x.gjahr }) && h.run(f, 'MRBR', me(U.ap, o.v), { belnr: x.belnr, gjahr: x.gjahr })); return x;
    },
    // Waits until the weekly payment run has paid the bill
    paid(e, o, inv, then, tries = 40) { at(addDays(e.date, 3), f => { const x = db.select('BSAK', { BUKRS: '1000', LIFNR: o.v.lifnr, BELNR: inv.accounting }, { limit: 1 })[0]; if (x) then(f, x); else if (tries) S.paid(f, o, inv, then, tries - 1); }); },
    // From the order to the bill without anything special. Like the ordinary orders: the goods need as long as in the real log (most is the longest the case can wait), and some bills have another price than the order
    whole(e, v, items, days, then, most = 45) {
      days ??= Math.max(2, Math.min(most, Math.round(r.quantile(measured.daysOrderToReceipt)))); const promised = days > 14 ? addDays(e.date, days - r.int(0, 4)) : null;
      S.order(e, v, promised ? items.map(i => ({ ...i, eindt: promised })) : items, (f, o) => at(addDays(e.date, days), g => { if (S.receive(g, o)) { at(addDays(g.date, r.int(2, 6)), x => S.bill(x, o, undefined, { factor: r.chance(invented.invoicePriceDiffers * 2) ? 1 + r.pick([-.02, .01, .02, .03, .04, .06, .08, .12, .15]) : 1 })); then?.(g, o); } })); },
    // Goods taken from the store for a cost centre
    use(e, m, menge, kostl, more = {}) { menge = ['EA', 'ROL'].includes(m.meins) ? Math.round(menge) : r3(Math.round(menge * 10) / 10); return menge > 0 ? ok(e, 'MIGO', store(m.werks), { bwart: '201', budat: more.budat || e.date, bldat: more.budat || e.date, items: [{ matnr: m.matnr, werks: m.werks, lgort: m.lgort, menge, kostl, ...(m.lgort === '0003' && { WEMPF: h.stock.person(r, kostl) }), ...(more.charg && { charg: more.charg }) }] }) : null; },
    // Goes back to the supplier, 122 with reference to the receipt
    back(e, o, menge, g = o.got[0]) { const i = o.items[0]; return ok(e, 'MIGO', store(i.m.werks), { bwart: '122', budat: e.date, bldat: e.date, items: [{ ebeln: o.ebeln, ebelp: i.ebelp, matnr: i.m.matnr, werks: i.m.werks, lgort: i.m.lgort, menge, lfbnr: g.mblnr, lfgja: g.mjahr, lfpos: '0001', grund: '0002' }] }); },
  }; return S;
}
