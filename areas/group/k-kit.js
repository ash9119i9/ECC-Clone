// Small helpers for the topics 22 to 25, the problems that only a company with many plants can have. Not a topic (index.js takes files that begin with two digits).
// Each story has its own supplier, material or customer, so nothing of the daily work is used up. Every step is a transaction by a person of the plant.
import { addDays, daysBetween, fiscal, pad, r2, r3, sum, weekday } from '../../core/util.js';
import { ACC } from '../../setup/company.js';
import { homeTax } from '../../modules/fi-gst.js';
import { chain, spread } from '../chains/b-kit.js';
import { put } from '../kit.js';
import { creator } from '../sales/late.js';
import { clock, plus } from '../edges/own.js';
import { also } from '../chains/f-kit.js';
import { staff, receiver } from './who.js';
import { TOWNS, address, BANKS } from './words.js';
import { counter, created, gstin, short, upper } from './write.js';

export { addDays, also, chain, clock, daysBetween, pad, plus, r2, r3, sum };
export const bag = (sys, nr) => (sys.group.tales ??= {})[nr] ??= { bad: [] };
export const nothingBad = nr => (sys, c, assert) => assert.deepEqual(bag(sys, nr).bad.slice(0, 6), [], `steps of topic ${nr} that were refused`);
export const many = (sys, what, lo, hi) => sys.rng.fork('group/many/' + what).int(lo, hi);
export const days = (c, r, n, first, rest) => spread({ c }, r, n, first, rest);
// Two plants that fit, another two each time as far as there are enough
export function pairs(G, r, n, fits = () => true) {
  const all = r.shuffle(G.plants.flatMap(a => G.plants.filter(b => b !== a && fits(a, b)).map(b => [a, b]))), used = new Map(), out = [], often = p => used.get(p) || 0;
  for (let i = 0; i < n && all.length; i++) { const x = all.map(p => [often(p[0]) + often(p[1]), p]).sort((a, b) => a[0] - b[0])[0][1]; if (all.length > n) all.splice(all.indexOf(x), 1); for (const p of x) used.set(p, often(p) + 1); out.push(x); } return out;
}

// ---------- Master data: there before the two years
/* A supplier near plant p. x: { trade: words for the name, name, group, zterm, webre, order: false = no purchasing data, like: a supplier with the same tax number } */
export function firm(sys, c, r, p, x) {
  const { db } = sys, G = sys.group, t = TOWNS.find(t => t.regio === (x.regio || p.regio)) || TOWNS[0], group = x.group || 'ZDOM', w = { OBJECT: 'KREDITOR', SUBOBJECT: '', NRRANGENR: '51', TOYEAR: '0000' }, n = Number(db.one('NRIV', w).NRLEVEL) + 1, adr = counter(sys, 'ADRNR'), a = adr.next(), lifnr = pad(n, 10); db.update('NRIV', w, { NRLEVEL: pad(n, 20) }); adr.save();
  const name = x.name || G.namer(r, t.zone, x.trade, r.pick(['Pvt Ltd', '', 'Industries', '& Co'])), on = addDays(c.start, -r.int(60, 1200)), by = creator(c, r, on, 'master'), E = { ERDAT: on, ERNAM: by }, k = short(name), { street, pin, tel } = address(r, t, pad), tax = x.tax || gstin(r, t.gst, name), zterm = x.zterm || r.pick(['Z030', 'Z030', 'Z045']), webre = x.webre ?? 'X', bank = r.pick(db.select('BNKA', { BANKS: 'IN' }, { order: 'BANKL', fields: ['BANKL'] })).BANKL, bankn = String(r.int(10, 98)) + pad(r.int(0, 999999999), 9);
  db.insert('LFA1', { LIFNR: lifnr, ANRED: 'Company', KTOKK: group, LAND1: 'IN', NAME1: name, ORT01: t.ort, PSTLZ: pin, REGIO: t.regio, STRAS: street, TELF1: tel, SORTL: k, MCOD1: upper(name, 25), MCOD3: upper(t.ort, 25), SPRAS: 'E', ADRNR: a, ...E, STCD3: tax, STKZU: 'X' });
  db.insert('ADRC', { ADDRNUMBER: a, DATE_FROM: '00010101', DATE_TO: '99991231', TITLE: '0003', NAME1: name, CITY1: t.ort, POST_CODE1: pin, STREET: street, COUNTRY: 'IN', REGION: t.regio, LANGU: 'E', SORT1: k, TEL_NUMBER: tel, ADDR_GROUP: 'BP', MC_NAME1: upper(name, 25), MC_CITY1: upper(t.ort, 25), MC_STREET: upper(street, 25), DEFLT_COMM: 'LET', TIME_ZONE: 'INDIA', LANGU_CREA: 'E' });
  db.insert('LFB1', { LIFNR: lifnr, BUKRS: '1000', ...E, AKONT: ACC.vendor, ZTERM: zterm, ZWELS: 'T', ZUAWA: '012', REPRF: 'X' }); if (x.order !== false) db.insert('LFM1', { LIFNR: lifnr, EKORG: '1000', ...E, WAERS: 'INR', ZTERM: zterm, WEBRE: webre, EKGRP: '002', INCO1: 'FOR', INCO2: p.town });
  db.insert('LFBK', { LIFNR: lifnr, BANKS: 'IN', BANKL: bank, BANKN: bankn, KOINH: name, BKONT: '11' }); created(sys, r, [{ date: on, user: by, cls: 'KRED', id: lifnr, tcode: 'XK01', tab: 'LFA1', key: lifnr }]);
  return { lifnr, name, town: t, regio: t.regio, tax, webre, zterm, short: k, no: r.int(100, 9000), street, pin, tel, bank: { bankl: bank, bankn } };
}
const KIND = { ROH: ['3000', '11', 11900000, 'raw', '01005'], ERSA: ['3040', '12', 21900000, 'spare', '02005'], HAWA: ['3100', '14', 71900000, 'fin', '08001'] };
/* A bought material in several plants. x: { txt, price, mtart, matkl, meins, kg, hsn, sale, mara, prices: { werks: price } }. lay() gives a plant some of it, stocked() posts that as opening stock */
export function part(sys, c, r, plants, x) {
  const { db } = sys, G = sys.group, mtart = x.mtart || 'ERSA', [bklas, , first, where, matkl] = KIND[mtart], n = (G.ownNr ??= {}), nr = n[mtart] = (n[mtart] || first) + 1, matnr = pad(nr, 18), on = addDays(c.start, -r.int(200, 1500)), by = creator(c, r, on, 'master'), per = fiscal(addDays(c.start, -1)), now = { LFGJA: per.gjahr, LFMON: per.monat }, meins = x.meins || 'EA', kg = x.kg || 1, sold = !!x.sale, pstat = sold ? 'KVEDLB' : 'KEDLB', E = { SPRAS: 'E' }, texts = G.ownTexts ??= new Set(); let txt = x.txt.slice(0, 40); for (let i = 2; texts.has(txt) || db.count('MAKT', { MAKTX: txt }); i++) txt = `${x.txt.slice(0, 36)} ${i}`; texts.add(txt);
  (G.own ??= new Set()).add(matnr); db.insert('MARA', { MATNR: matnr, ERSDA: on, ERNAM: by, VPSTA: pstat, PSTAT: pstat, MTART: mtart, MBRSH: 'M', MATKL: x.matkl || matkl, MEINS: meins, BRGEW: r3(kg * 1.05), NTGEW: kg, GEWEI: 'KG', ...(sold && { MTPOS_MARA: 'NORM', SPART: '01', TRAGR: '0001', PRDHA: '0000200001' }), ...x.mara });
  db.insert('MAKT', { MATNR: matnr, ...E, MAKTX: txt, MAKTG: txt.toUpperCase() }); db.insert('MARM', { MATNR: matnr, MEINH: meins, UMREZ: 1, UMREN: 1, BRGEW: r3(kg * 1.05), GEWEI: 'KG' }); put(sys, 'MLAN', { MATNR: matnr, ALAND: 'IN', TAXM1: '1', TAXM2: '1', TAXM3: '1', ...(!sold && { TAXIM: '1' }) });
  for (const p of plants) {
    const w = p.werks, lgort = p.lgort[where]; db.insert('MARC', { MATNR: matnr, WERKS: w, PSTAT: pstat, EKGRP: '002', DISMM: 'ND', PLIFZ: 8, WEBAZ: 1, BESKZ: 'F', STEUC: x.hsn || '84139190', PRCTR: p.prctr, MTVFP: '02', LADGR: sold ? '0001' : '', LGPRO: lgort, LGFSB: lgort, MAABC: 'C', PERKZ: 'M', FHORI: '000', ...now, ...x.marc });
    db.insert('MARD', { MATNR: matnr, WERKS: w, LGORT: lgort, PSTAT: 'L', ERSDA: on, ...now, LGPBE: `${r.pick(['G', 'H', 'K'])}-${pad(r.int(1, 24), 2)}-${r.int(1, 6)}` }); db.insert('MBEW', { MATNR: matnr, BWKEY: w, BWTAR: '', VPRSV: 'V', VERPR: x.prices?.[w] || x.price, PEINH: 1, BKLAS: bklas, ...now, PSTAT: 'B' });
  }
  if (sold) {
    for (const v of ['10', '20', '40']) put(sys, 'MVKE', { MATNR: matnr, VKORG: '1000', VTWEG: v, SKTOF: 'X', MTPOS: 'NORM', DWERK: plants[0].werks, PRODH: '0000200001', KONDM: '02', KTGRM: '01' });
    const kn = counter(sys, 'KONH'); for (const [a, b, v] of [['20240401', '20250331', x.sale], ['20250401', '20260331', r2(x.sale * 1.04)], ['20260401', '99991231', r2(x.sale * 1.09)]]) { const KNUMH = kn.next(), day = addDays(a, -9); db.insert('KONH', { KNUMH, ERNAM: by, ERDAT: day, KVEWE: 'A', KOTABNR: '304', KAPPL: 'V', KSCHL: 'PR00', VAKEY: '100010' + matnr, DATAB: a, DATBI: b }); db.insert('KONP', { KNUMH, KOPOS: 1, KAPPL: 'V', KSCHL: 'PR00', STFKZ: 'A', KRECH: 'C', KBETR: v, KONWA: 'INR', KPEIN: 1, KMEIN: meins }); db.insert('A304', { KAPPL: 'V', KSCHL: 'PR00', VKORG: '1000', VTWEG: '10', MATNR: matnr, KFRST: '', DATBI: b, DATAB: a, KNUMH }); } kn.save();
  }
  created(sys, r, [{ date: on, user: by, cls: 'MATERIAL', id: matnr, tcode: 'MM01', tab: 'MARA', key: matnr }]); const m = { matnr, txt, meins, price: x.price, sale: x.sale, where, plants, matkl: x.matkl || matkl }; return m;
}
export const lay = (sys, p, m, n) => (sys.group.ownStock ??= []).push({ matnr: m.matnr, werks: p.werks, lgort: p.lgort[m.where], menge: Math.max(2, Math.round(n)) });
// What a supplier charges the plants: one info record, one price for each plant. prices: { werks: price }
export function offer(sys, c, r, v, m, prices, { days = 8, more } = {}) {
  const { db } = sys, on = addDays(c.start, -r.int(12, 170)), by = creator(c, r, on, 'buyer'), no = counter(sys, 'INFOSATZ'), kn = counter(sys, 'KONH'), infnr = no.next(); no.save();
  db.insert('EINA', { INFNR: infnr, MATNR: m.matnr, MATKL: m.matkl, LIFNR: v.lifnr, ERDAT: on, ERNAM: by, SORTL: v.short, MEINS: m.meins, UMREZ: 1, UMREN: 1, LMEIN: m.meins, URZLA: 'IN', MAHN1: 5, MAHN2: 10, MAHN3: 15 });
  for (const [w, price] of Object.entries(prices)) { const knumh = kn.next(), netpr = r2(price), S = { KAPPL: 'M', KSCHL: 'PB00', DATAB: on, DATBI: '99991231', KNUMH: knumh };
    db.insert('EINE', { INFNR: infnr, EKORG: '1000', ESOKZ: '0', WERKS: w, ERDAT: on, ERNAM: by, EKGRP: '002', WAERS: 'INR', NORBM: 1, APLFZ: days, UEBTO: c.rules.overDelivery, NETPR: netpr, PEINH: 1, BPRME: m.meins, BPUMZ: 1, BPUMN: 1, EFFPR: netpr, PRDAT: '99991231', WEBRE: v.webre, MWSKZ: homeTax(db, v.lifnr, w), INCO1: 'FOR', MTXNO: 'X', ...more });
    db.insert('A017', { ...S, LIFNR: v.lifnr, MATNR: m.matnr, EKORG: '1000', WERKS: w, ESOKZ: '0' }); db.insert('KONH', { ...S, ERNAM: by, ERDAT: on, KVEWE: 'A', KOTABNR: 17, VAKEY: v.lifnr + m.matnr + '1000' + w + '0' }); db.insert('KONP', { KNUMH: knumh, KOPOS: 1, KAPPL: 'M', KSCHL: 'PB00', STFKZ: 'A', KRECH: 'C', KBETR: netpr, KONWA: 'INR', KPEIN: 1, KMEIN: m.meins, KUMZA: 1, KUMNE: 1, MEINS: m.meins }); }
  kn.save(); return infnr;
}
// The stock of these materials on the evening before the two years, against the opening account. Topic 22 calls it once for all
export function stocked(sys, c) {
  const l = sys.group.ownStock || [], eve = addDays(c.start, -1), who = { user: sys.users.batch, date: eve, time: '053500' }, must = x => { if (!x.ok) throw new Error('opening stock of the stories: ' + x.message); return x.result; };
  for (const [w, items] of Map.groupBy(l, x => x.werks)) { const text = 'Stock takeover ' + w, d = must(sys.run('MIGO', who, { bwart: '561', budat: eve, bldat: eve, bktxt: text, items })), v = r2(sum(sys.db.select('MSEG', { MBLNR: d.mblnr, MJAHR: d.mjahr }, { fields: ['DMBTR'] }), x => x.DMBTR)); must(sys.run('FB50', who, { bukrs: '1000', budat: eve, bldat: eve, opening: true, text, items: [{ hkont: ACC.openingStock, shkzg: 'S', wrbtr: v }, { hkont: ACC.retained, shkzg: 'H', wrbtr: v }] })); }
  sys.group.ownStock = [];
}

// ---------- The steps
export function steps(h, nr, r) {
  const { sys, U, c, last } = h, { db } = sys, G = h.group, person = staff(h), X = bag(sys, nr), W = p => p.werks;
  const work = d => { while (h.off(d) || weekday(d) === 6) d = addDays(d, 1); return d; }, may = (t, list) => { const l = [list].flat(2).filter(Boolean); return l.find(u => sys.allowed(u, t)) ?? l[0]; };
  const S = {
    work, may, X,
    // On a working day inside the two years. a, b: from and to which hour
    at(d, fn, a = 9, b = 16) { d = work(d < c.start ? c.start : d); if (d <= last) h.q.push(d, clock(r, a, b), fn); },
    after(e, n, fn, a, b) { S.at(addDays(e.date, n), fn, a, b); },
    soon(e, fn, min = 30, max = 120) { h.q.push(e.date, plus(e.time, r.int(min * 60, max * 60)), fn); },
    // Runs a step that has to work. A refusal is remembered, and verify() of the topic shows it
    must(e, tcode, user, p) { const x = h.run(e, tcode, may(tcode, user), p); if (!x.ok) X.bad.push(`${tcode} ${e.date} ${may(tcode, user)}: ${x.message}`); return x.ok ? x.result : null; },
    who: (p, job, e, tcode, key) => person(p, job, e, tcode, key), store: (p, e, t = 'MIGO') => person(p, 'warehouse', e, t), stock: (p, m) => db.one('MARD', { MATNR: m.matnr, WERKS: W(p), LGORT: p.lgort[m.where] })?.LABST || 0,
    // items: [{ m, n, netpr }]. then(e, order) when it is released
    order(e, p, v, items, then, { days = 8, ...head } = {}) {
      const x = S.must(e, 'ME21N', person(p, 'buyer', e, 'ME21N', v.lifnr), { bsart: 'NB', bukrs: '1000', ekorg: '1000', ekgrp: '002', lifnr: v.lifnr, bedat: e.date, ...head, items: items.map(i => ({ matnr: i.m.matnr, werks: W(p), lgort: p.lgort[i.m.where], menge: i.n, eindt: addDays(e.date, days), ...(i.netpr && { netpr: i.netpr }), mwskz: homeTax(db, v.lifnr, W(p)) })) });
      if (x) { const o = { ebeln: x.ebeln, p, v, items: items.map((i, k) => ({ ...i, ebelp: pad((k + 1) * 10, 5) })), got: [] }; h.release(e, { ebeln: x.ebeln, bukrs: '1000' }, f => then?.(f, o), { quick: true }); } },
    receive(e, o) { const x = S.must(e, 'MIGO', S.store(o.p, e), { bwart: '101', budat: e.date, bldat: e.date, xblnr: 'DN' + pad(r.int(1, 9999999), 7), items: o.items.map(i => ({ ebeln: o.ebeln, ebelp: i.ebelp, matnr: i.m.matnr, werks: W(o.p), lgort: o.p.lgort[i.m.where], menge: i.n })) }); if (x) o.got.push({ ...x, date: e.date }); return x; },
    bill(e, o, more = {}) { const g = o.got[0], v = o.v, x = S.must(e, 'MIRO', h.mostly(U.ap), { bukrs: '1000', lifnr: v.lifnr, bldat: [addDays(e.date, -r.int(0, 3)), g.date].sort()[1], budat: e.date, xblnr: `${v.short.slice(0, 3)}/${v.no += r.int(1, 7)}`, ...more, items: o.items.map((i, n) => { const p = db.one('EKPO', { EBELN: o.ebeln, EBELP: i.ebelp }); return { ebeln: o.ebeln, ebelp: i.ebelp, menge: i.n, wrbtr: Math.max(0.01, r2(i.n * p.NETPR / p.PEINH)), mwskz: p.MWSKZ, ...(p.WEBRE && { lfbnr: g.mblnr, lfgja: g.mjahr, lfpos: pad(n + 1, 4) }) }; }) }); if (x?.blocked?.length) S.after(e, r.int(2, 6), f => db.count('RBKP_BLOCKED', { BELNR: x.belnr, GJAHR: x.gjahr }) && h.run(f, 'MRBR', h.mostly(U.ap), { belnr: x.belnr, gjahr: x.gjahr })); return x; },
    // From the order to the bill without anything special
    buy(d, p, v, items, then, more) { S.at(d, e => S.order(e, p, v, typeof items === 'function' ? items(e) : items, (f, o) => S.after(f, r.int(4, 11), g => { if (S.receive(g, o)) { S.after(g, r.int(2, 9), k => S.bill(k, o)); then?.(g, o); } }), more)); },
    use(e, p, m, n, kostl) { n = Math.min(Math.round(n), S.stock(p, m)); return n > 0 && S.must(e, 'MIGO', S.store(p, e), { bwart: '201', budat: e.date, bldat: e.date, items: [{ matnr: m.matnr, werks: W(p), lgort: p.lgort[m.where], menge: n, kostl: kostl || [p.kostl.repair, p.kostl.store].filter(Boolean)[0], ...receiver(sys, p, e.date, m.matnr) }] }); },
    // Regular use of n a month between two days
    uses(from, to, p, m, n) { for (let d = from; d < to && d <= last; d = addDays(d, r.int(8, 19))) { const k = n * r.int(30, 65) / 100, one = k < 1 && r.chance(k); if (k >= 1 || one) S.at(d, e => S.use(e, p, m, Math.max(1, k))); } },
    // The count of one material: books say one thing, the shelf another. off: difference in pieces
    count(e, p, m, off, then) { if (!['MI01', 'MI04', 'MI07'].every(t => sys.allowed(S.store(p, e, t), t))) return S.after(e, 1, f => S.count(f, p, m, off, then)); // only some may count, they are back in some days
      const lgort = p.lgort[m.where], x = S.must(e, 'MI01', S.store(p, e, 'MI01'), { werks: W(p), lgort, gidat: e.date, invnu: `PI${e.date.slice(2, 6)}${W(p).slice(1)}`, text: `Count ${e.date.slice(4, 6)}/${e.date.slice(0, 4)}`, items: [{ matnr: m.matnr }] }); if (!x) return; const k = { iblnr: x.iblnr, gjahr: x.gjahr };
      S.soon(e, f => { if (S.must(f, 'MI04', S.store(p, f, 'MI04'), { ...k, zldat: f.date, items: [{ zeili: '001', menge: S.stock(p, m) + off }] })) S.soon(f, g => { const y = S.must(g, 'MI07', S.store(p, g, 'MI07'), { ...k, budat: g.date }); if (y) then?.(g, { ...k, ...y }); }); }, 20, 60); },
    clerk: () => h.mostly(U.ap), master: () => h.mostly(U.masterData), finance: () => U.accountant,
  }; return S;
}

// ---------- The answers
export const doc = x => `BKPF:${x.BUKRS || '1000'}/${x.BELNR}/${x.GJAHR}`, mat = x => `MKPF:${x.MBLNR}/${x.MJAHR}`, cd = x => `CDHDR:${x.OBJECTCLAS}/${x.OBJECTID}/${x.CHANGENR}`;
/* yes(key, { chain, amount, fact }) and no(key, why): one answer or one look-alike */
export function answers(sys, kind, sub = 'transactions') {
  const had = new Set(), push = (k, key, x) => { if (had.has(k + key)) return; had.add(k + key); sys.truth.push({ kind: k, sub, key, ...x }); };
  return { yes: (key, x) => push(kind, key, { ...x, amount: r2(x.amount) }), no: (key, fact) => push(kind + '_DECOY', key, { fact, expected: 'no finding' }) };
}
export const plantList = db => db.select('T001W', {}, { order: 'WERKS' });
// The accounting document of a goods movement or an invoice
export const booked = (db, awtyp, nr, year) => db.select('BKPF', { AWTYP: awtyp, AWKEY: nr + year }, { limit: 1, fields: ['BUKRS', 'BELNR', 'GJAHR', 'BUDAT', 'STBLG'] })[0];
// Changes of one field by transactions: [{ OBJECTCLAS, OBJECTID, CHANGENR, UDATE, UTIME, USERNAME, TCODE, TABKEY, old, new }] in time order
export const changes = (db, cls, tab, field) => db.query(`SELECT h."OBJECTCLAS",h."OBJECTID",h."CHANGENR",h."UDATE",h."UTIME",h."USERNAME",h."TCODE",p."TABKEY",p."VALUE_OLD" old,p."VALUE_NEW" new FROM "CDPOS" p JOIN "CDHDR" h ON h."MANDANT"=p."MANDANT" AND h."OBJECTCLAS"=p."OBJECTCLAS" AND h."OBJECTID"=p."OBJECTID" AND h."CHANGENR"=p."CHANGENR" WHERE p."OBJECTCLAS"=? AND p."TABNAME"=? AND p."FNAME"=? AND p."CHNGIND"='U' ORDER BY h."UDATE",h."UTIME",h."CHANGENR"`, cls, tab, field).map(x => ({ ...x, old: x.old.trim(), new: x.new.trim() }));
// Receipts and bills of order items: [{ e, i, v: VGABE, doc, year, day, n: quantity with sign, w: value with sign }]
export const flow = (db, ebeln, ebelp) => db.select('EKBE', { EBELN: ebeln, ...(ebelp && { EBELP: ebelp }) }, { order: 'BUDAT, CPUTM, BELNR' }).map(x => ({ v: x.VGABE, doc: x.BELNR, year: x.GJAHR, day: x.BUDAT, n: x.SHKZG === 'S' ? x.MENGE : -x.MENGE, w: x.SHKZG === 'S' ? x.DMBTR : -x.DMBTR, bwart: x.BWART }));
export const steady = (db, f) => f.map(x => [x.day, x.v === '1' ? `MKPF:${x.doc}/${x.year}` : `RBKP:${x.doc}/${x.year}`]);
