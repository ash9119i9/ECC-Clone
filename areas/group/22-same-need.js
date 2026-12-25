/* Topic 22: the same need in two plants, and nobody looks at the other one. The definitions are in KINDS.md.
   PLANT_PAYS_MORE: a buyer types too high a price for one plant into the info record of a supplier who delivers to another plant as well. Every order takes it over.
   BOUGHT_WHILE_EXCESS: a reorder point typed ten times too high fills one plant for years, and another plant goes on buying the same part.
   BLOCKED_SUPPLIER_NEW_NUMBER: a supplier is blocked because of bad goods. Another plant has it created again and buys on.
   SAME_PART_TWO_NUMBERS: a plant has a part created that the company knows already, and buys it while the old number lies in another plant. */
import { addDays, also, answers, bag, booked, cd, changes, chain, days, doc, firm, flow, lay, many, mat, nothingBad, offer, pad, pairs, part, plantList, r2, steady, steps, stocked, sum } from './k-kit.js';

const NR = '22', MORE = 'PLANT_PAYS_MORE', EXCESS = 'BOUGHT_WHILE_EXCESS', AGAIN = 'BLOCKED_SUPPLIER_NEW_NUMBER', TWICE = 'SAME_PART_TWO_NUMBERS';
const PARTS = [['Gear coupling half GC-', 4200, 'Couplings', '84836090'], ['Cartridge filter element CF-', 1850, 'Filters', '84219900'], ['Proximity switch M18 PNP ', 960, 'Automation', '85365090'], ['Servo belt HTD 8M-', 1320, 'Belts & Drives', '40103590'], ['Oil seal kit press P', 2750, 'Seals', '40169330'], ['Solenoid coil 24 V DC type ', 780, 'Electricals', '85059000'], ['Linear guide block LG-', 6400, 'Linear Motion', '84821090'], ['Contactor 3 pole 65 A type ', 3150, 'Switchgear', '85364900'], ['Pressure transmitter 0-250 bar ', 8900, 'Instruments', '90262000'], ['Vacuum pad 60 mm type ', 540, 'Pneumatics', '39269099'], ['Spindle bearing set SB-', 14800, 'Bearings', '84821011'], ['Hydraulic hose assembly HA-', 1180, 'Hose & Fittings', '40092100'], ['Brake lining set BL-', 2100, 'Friction Parts', '68138100'], ['Encoder 1024 pulses type ', 7600, 'Automation', '90318000']];

function master(sys, c) {
  const G = sys.group, X = bag(sys, NR), r = sys.rng.fork('group/22/master'), goods = r.shuffle(PARTS); let g = 0; const next = (ps, more) => { const [t, price, trade, hsn] = goods[g++ % goods.length]; return { trade, m: part(sys, c, r, ps, { txt: t + r.int(12, 98), price: Math.round(price * r.int(88, 114) / 100), hsn, kg: r2(price / 1500), ...more }) }; };
  const seller = (p, trade, more) => firm(sys, c, r, p, { trade, ...more }), D = (n, first, rest) => days(c, r, n, first, rest), some = (m, k = 6) => Math.max(4, Math.round(k * 9000 / m.price));
  // 1. One supplier, two or three plants, one price until somebody types another one
  const n = many(sys, MORE, 4, 6), at = D(n, r.int(8, 11), 170); X.more = [...pairs(G, r, n), ...pairs(G, r, 2)].map(([a, b], i) => { const { m, trade } = next([a, b]), v = seller(a, trade), way = i < n ? r.pick(['other part', 'other part', 'digits', 'pack']) : ['freight', 'next day'][i - n], price = m.price; return { a, b, m, v, way, price, infnr: offer(sys, c, r, v, m, { [a.werks]: price, [b.werks]: price }), day: at[i] || addDays(c.start, r.int(40, 380)), lot: some(m), end: r.chance(0.5) }; });
  // 2. Two plants use the same part
  const k = many(sys, EXCESS, 3, 5), on = D(k, r.int(7, 9), 200); X.excess = [...pairs(G, r, k), ...pairs(G, r, 2)].map(([a, b], i) => { const { m, trade } = next([a, b]), v = seller(a, trade), lot = some(m, 4), min = Math.max(5, Math.round(lot * 0.8)); sys.db.update('MARC', { MATNR: m.matnr }, { DISMM: 'VB', MINBE: min, DISLS: 'FX', BSTFE: lot }); for (const p of [a, b]) lay(sys, p, m, min + 3); offer(sys, c, r, v, m, { [a.werks]: m.price, [b.werks]: m.price }); return { a, b, m, v, lot, min, way: i < k ? 'typed' : ['put right', 'really needed'][i - k], day: on[i] || addDays(c.start, r.int(30, 330)) }; });
  // 3. A supplier who delivers poor goods to one plant
  const q = many(sys, AGAIN, 3, 4), when = D(q, r.int(8, 10), 170); X.again = [...pairs(G, r, q), ...pairs(G, r, 2)].map(([a, b], i) => { const { m, trade } = next([a, b]), v = seller(a, trade); offer(sys, c, r, v, m, { [a.werks]: m.price }); return { a, b, m, v, trade, lot: some(m), way: i < q ? 'same firm' : ['another firm', 'block lifted'][i - q], day: when[i] || addDays(c.start, r.int(30, 400)) }; });
  // 4. A part of a maker, with his number
  const z = many(sys, TWICE, 4, 6), then = D(z, r.int(6, 8), 150); X.twice = [...pairs(G, r, z), ...pairs(G, r, 2)].map(([a, b], i) => { const no = `${r.pick(['FX', 'KR', 'NT', 'VB', 'DS'])}${r.int(100, 999)}-${r.int(10, 99)}`, maker = r.pick(G.vendors.filter(v => v.group === 'ZDOM' && !v.avoid)).lifnr, { m, trade } = next([a], { mara: { MFRPN: no, MFRNR: maker } }), v = seller(b, trade); lay(sys, a, m, some(m, 22)); return { a, b, m, v, no, maker, lot: some(m, 5), way: i < z ? 'not searched' : ['other maker', 'old one goes'][i - z], day: then[i] || addDays(c.start, r.int(30, 420)) }; });
}

function history(h) {
  const { sys, c, last } = h, { db } = sys, r = h.rng, X = bag(sys, NR), S = steps(h, NR, r), run = (from, to, lo, hi, fn) => { for (let d = from; d < to && d < addDays(last, -10); d = addDays(d, r.int(lo, hi))) fn(d); };
  for (const x of X.more) {
    const { a, b, m, v } = x, typed = r2({ 'other part': x.price * r.int(128, 190) / 100, digits: Math.round(x.price * r.int(135, 180) / 100), pack: x.price * 2, freight: x.price * 1.24, 'next day': x.price * 3 }[x.way]), stop = addDays(x.day, r.int(170, 300));
    for (const p of [a, b]) { run(addDays(c.start, r.int(1, p === b ? 3 : 9)), x.day, 45, 75, d => S.buy(d, p, v, [{ m, n: x.lot }])); run(addDays(x.day, r.int(3, 8)), stop, 26, 48, d => S.buy(d, p, v, [{ m, n: Math.max(2, Math.round(x.lot * r.int(70, 140) / 100)) }])); S.uses(addDays(c.start, 20), last, p, m, x.lot * 0.7); }
    S.at(x.day, e => { const y = S.must(e, 'ME12', S.who(b, 'buyer', e, 'ME12'), { lifnr: v.lifnr, matnr: m.matnr, werks: b.werks, netpr: typed, ...(x.way === 'freight' && { inco1: 'DDP', inco2: b.town }) }); if (y && x.way === 'next day') S.after(e, 1, f => S.must(f, 'ME12', S.who(b, 'buyer', f, 'ME12'), { lifnr: v.lifnr, matnr: m.matnr, werks: b.werks, netpr: x.price }), 9, 9); });
    if (x.end && x.way !== 'freight' && x.way !== 'next day') S.at(stop, e => S.must(e, 'ME12', S.who(a, 'buyer', e, 'ME12'), { lifnr: v.lifnr, matnr: m.matnr, werks: b.werks, netpr: x.price }));
  }
  for (const x of X.excess) {
    const { a, b, m, v, lot, min } = x, wrong = min * 10; S.uses(addDays(c.start, 4), last, a, m, lot * (x.way === 'really needed' ? 0.4 : 0.2)); if (x.way === 'really needed') S.uses(addDays(x.day, 20), last, a, m, lot * 6); S.uses(addDays(c.start, 6), last, b, m, lot * 0.8);
    S.at(x.day, e => { const set = (f, minbe) => S.must(f, 'MM02', S.master(), { matnr: m.matnr, werks: a.werks, minbe }); if (!set(e, wrong)) return; if (x.way === 'put right') return S.soon(e, f => set(f, min), 60, 150);
      S.buy(addDays(e.date, r.int(1, 3)), a, v, [{ m, n: wrong + lot }]); });
    run(addDays(x.day, r.int(22, 28)), last, 35, 60, d => S.buy(d, b, v, [{ m, n: Math.round(lot * r.int(80, 130) / 100) }]));
  }
  for (const x of X.again) {
    const { a, b, m, v } = x; run(addDays(c.start, r.int(1, 3)), x.day, 60, 90, d => S.buy(d, a, v, [{ m, n: x.lot }], (e, o) => S.after(e, 1, f => S.stock(a, m) >= 2 && h.run(f, 'MIGO', S.store(a, f), { bwart: '551', budat: f.date, bldat: f.date, bktxt: 'Cracked, supplier told', items: [{ matnr: m.matnr, werks: a.werks, lgort: a.lgort[m.where], menge: Math.max(1, Math.round(x.lot * 0.2)), kostl: a.kostl.store, grund: '0002' }] }))));
    S.at(x.day, e => {
      const who = S.master(), t = S.may('XK05', [who, h.U.masterData, h.U.ap]); if (!S.must(e, 'XK05', t, { lifnr: v.lifnr, sperm: 'X', sperq: '01' })) return; if (x.way === 'block lifted') return S.after(e, 24, f => { if (S.must(f, 'XK05', t, { lifnr: v.lifnr, sperm: '', sperq: '' })) S.buy(addDays(f.date, 4), a, v, [{ m, n: x.lot }]); });
      S.after(e, r.int(9, 26), f => {
        const other = x.way === 'another firm', name = other ? `${v.name.replace(/ (Pvt Ltd|Industries|& Co)$/, '')} (${b.town})`.slice(0, 35) : v.name.replace(/ (Pvt Ltd|Industries|& Co)$/, '') + r.pick([' Private Limited', ' P. Ltd.', ' Sales']), tax = other ? v.tax.slice(0, 7) + (v.tax[7] === 'K' ? 'M' : 'K') + v.tax.slice(8, 14) + (v.tax[14] === 'Z' ? 'X' : 'Z') : v.tax;
        const y = S.must(f, 'FK01', S.master(), { ktokk: 'ZDOM', lfa1: { ANRED: 'Company', NAME1: name.slice(0, 35), STRAS: other ? `Unit ${r.int(2, 90)}, Industrial Estate` : v.street, ORT01: v.town.ort, PSTLZ: v.pin, REGIO: v.regio, LAND1: 'IN', TELF1: other ? `${v.town.std} 1${pad(r.int(0, 999999), 6)}` : v.tel, STKZU: 'X', STCD3: tax }, lfb1: [{ BUKRS: '1000', AKONT: '0000160000', ZTERM: v.zterm, ZWELS: 'T', ZUAWA: '012', REPRF: 'X' }], lfm1: [{ EKORG: '1000', WAERS: 'INR', ZTERM: v.zterm, EKGRP: '002', WEBRE: 'X', INCO1: 'FOR', INCO2: b.town }], lfbk: [{ BANKS: 'IN', BANKL: v.bank.bankl, BANKN: other ? '4' + v.bank.bankn.slice(1).split('').reverse().join('') : v.bank.bankn, BKONT: '11', KOINH: name }] }); if (!y) return;
        (sys.other ? sys.other.slow ??= new Set() : new Set()).add(y.lifnr); const w = { ...v, lifnr: y.lifnr, name }, go = g => run(addDays(g.date, r.int(2, 5)), last, 45, 80, d => S.buy(d, b, w, [{ m, n: Math.round(x.lot * r.int(80, 150) / 100), netpr: r2(m.price * r.int(98, 106) / 100) }])); sys.other?.vendorReady ? sys.other.vendorReady(f, y.lifnr, go) : go(f); S.uses(addDays(f.date, 25), last, b, m, x.lot * 0.6);
      });
    });
  }
  for (const x of X.twice) {
    const { a, b, m, v } = x; S.uses(addDays(c.start, r.int(3, 9)), last, a, m, x.lot * 0.08);
    S.at(x.day, e => {
      const other = x.way === 'other maker', maker = other ? sys.group.vendors.find(y => y.group === 'ZDOM' && !y.avoid && y.lifnr !== x.maker).lifnr : x.maker, words = m.txt.split(' '), txt = [...words.slice(-1), ...words.slice(0, -1)].join(' ').slice(0, 40), y = S.must(e, 'MM01', S.may('MM01', h.U.masterData), { mtart: 'ERSA', maktx: txt, meins: m.meins, matkl: m.matkl, mara: { mfrpn: x.no, mfrnr: maker, brgew: 1, ntgew: 1 }, views: 'KEDLB', werks: b.werks, lgort: b.lgort.spare, marc: { ekgrp: '002', dismm: 'ND', plifz: 8, steuc: '84139190', prctr: b.prctr }, mbew: { verpr: m.price, bklas: '3040' } }); if (!y) return;
      const w = { ...m, matnr: y.matnr }; if (x.way === 'old one goes') S.soon(e, f => S.must(f, 'MM02', S.master(), { matnr: m.matnr, lvorm: 'X' })); run(addDays(e.date, r.int(1, 4)), last, 50, 85, d => S.buy(d, b, v, [{ m: w, n: Math.round(x.lot * r.int(70, 130) / 100), netpr: r2(m.price * r.int(97, 109) / 100) }])); S.uses(addDays(e.date, 25), last, b, w, x.lot * 0.5);
    });
  }
}

// By definition, from the finished tables
function derive(sys, c) {
  const { db } = sys, end = sys.now || c.end, M = db.mandt, bills = (o, f) => f.filter(x => x.v === '2').map(x => booked(db, 'RMRP', x.doc, x.year)).filter(Boolean).map(b => [b.BUDAT, doc(b)]), plants = new Map(plantList(db).map(p => [p.WERKS, p]));
  const got = f => f.filter(x => x.v === '1');
  // 1. The price of one plant was raised by hand and lies above that of another plant for the same supplier, material and terms
  const A = answers(sys, MORE), raised = new Map(); for (const x of changes(db, 'INFOSATZ', 'EINE', 'NETPR')) { const k = x.TABKEY.slice(3); (raised.get(k) || raised.set(k, []).get(k)).push(x); }
  for (const l of raised.values()) {
    const x = l.find(x => +x.new >= +x.old * 1.15); if (!x) continue; const infnr = x.OBJECTID, werks = x.TABKEY.slice(-4), rows = db.select('EINE', { INFNR: infnr, EKORG: '1000', ESOKZ: '0' }), mine = rows.find(e => e.WERKS === werks), info = db.one('EINA', { INFNR: infnr }), key = `${infnr}/1000/0/${werks}`, back = l.find(y => y !== x && (y.UDATE > x.UDATE || y.UDATE === x.UDATE && y.CHANGENR > x.CHANGENR) && +y.new < +x.new); if (!mine) continue;
    const other = rows.find(e => e.WERKS !== werks && e.WERKS && e.WAERS === mine.WAERS && !e.LOEKZ && !raised.has(`${infnr}10000${e.WERKS}`) && +x.new / (mine.PEINH || 1) >= e.NETPR / (e.PEINH || 1) * 1.15); if (!other) continue;
    if (other.INCO1 !== mine.INCO1) { A.no(key, `Plant ${werks} pays more than ${other.WERKS} because its price holds free to the door (${mine.INCO1} instead of ${other.INCO1})`); continue; }
    const orders = db.query(`SELECT p."EBELN" e,p."EBELP" i,p."NETPR" n,p."PEINH" u,k."BEDAT" d FROM "EKPO" p JOIN "EKKO" k ON k."MANDT"=p."MANDT" AND k."EBELN"=p."EBELN" WHERE p."MANDT"=? AND p."MATNR"=? AND p."WERKS"=? AND k."LIFNR"=? AND k."BEDAT">=? AND p."LOEKZ"='' ORDER BY 1,2`, M, info.MATNR, werks, info.LIFNR, x.UDATE).filter(o => (!back || o.d <= back.UDATE) && o.n / (o.u || 1) >= other.NETPR / (other.PEINH || 1) * 1.15), steps = []; let amount = 0;
    for (const o of orders) { const f = flow(db, o.e, o.i), n = sum(got(f), y => y.n); if (n <= 0) continue; amount += n * (o.n / (o.u || 1) - other.NETPR / (other.PEINH || 1)); steps.push([o.d, `EKKO:${o.e}`], ...steady(db, got(f)), ...bills(o, f)); }
    if (amount > 0) A.yes(key, { amount, chain: chain(`EINE:${key}`, [[x.UDATE, cd(x)], ...steps]), fact: `Supplier ${info.LIFNR} delivers ${info.MATNR} to ${other.WERKS} for ${other.NETPR} and to ${werks} for ${+x.new}. The price of ${werks} was typed on ${x.UDATE}` }); else A.no(key, `The price of plant ${werks} was put right before anything was ordered`);
  }
  // 2. The reorder point went up to five times or more, an order followed, and stock for more than a year lies there. Another plant went on buying
  const B = answers(sys, EXCESS), use = (m, w, from, to) => db.query(`SELECT COALESCE(SUM(CASE "SHKZG" WHEN 'H' THEN "MENGE" ELSE -"MENGE" END),0) n FROM "MSEG" WHERE "MANDT"=? AND "MATNR"=? AND "WERKS"=? AND "BWART" IN ('201','202','261','262','601','602') AND "BUDAT_MKPF" BETWEEN ? AND ?`, M, m, w, from, to)[0].n;
  for (const x of changes(db, 'MATERIAL', 'MARC', 'MINBE')) {
    if (!(+x.old > 0) || +x.new < +x.old * 5) continue; const matnr = x.OBJECTID, werks = x.TABKEY.slice(21, 25), key = `${matnr}/${werks}`; const list = db.query(`SELECT p."EBELN" e,p."EBELP" i,p."WERKS" w,k."BEDAT" d FROM "EKPO" p JOIN "EKKO" k ON k."MANDT"=p."MANDT" AND k."EBELN"=p."EBELN" WHERE p."MANDT"=? AND p."MATNR"=? AND k."BEDAT">=? AND p."LOEKZ"='' ORDER BY k."BEDAT",1,2`, M, matnr, x.UDATE);
    const own = list.filter(o => o.w === werks).map(o => ({ ...o, f: got(flow(db, o.e, o.i)) })).find(o => sum(o.f, y => y.n) > 0), now = db.one('MARC', { MATNR: matnr, WERKS: werks }).MINBE; if (!own) { if (now < +x.new) B.no(key, `The reorder point was ${+x.new} for ${now === +x.old ? 'some hours' : 'some time'} and nothing was ordered because of it`); continue; }
    const day = own.f[0].day, n = sum(own.f, y => y.n), left = db.query(`SELECT SUM("LABST") n FROM "MARD" WHERE "MANDT"=? AND "MATNR"=? AND "WERKS"=?`, M, matnr, werks)[0].n || 0, span = Math.max(1, (Date.UTC(+end.slice(0, 4), +end.slice(4, 6) - 1, +end.slice(6)) - Date.UTC(+day.slice(0, 4), +day.slice(4, 6) - 1, +day.slice(6))) / 864e5), year = use(matnr, werks, day, end) / span * 365; if (left <= year) { B.no(key, `The reorder point went up from ${+x.old} to ${+x.new} because the plant uses that much: ${Math.round(year)} a year`); continue; }
    const others = list.filter(o => o.w !== werks && o.d > day).map(o => ({ ...o, f: got(flow(db, o.e, o.i)) })).filter(o => sum(o.f, y => y.n) > 0); if (!others.length) continue; const price = own.f[0].w / own.f[0].n, spare = Math.max(0, left - year), bought = sum(others, o => sum(o.f, y => y.n));
    B.yes(key, { amount: Math.min(spare, bought) * price, chain: chain(`MARC:${key}`, [[x.UDATE, cd(x)], [own.d, `EKKO:${own.e}`], ...steady(db, own.f), ...others.flatMap(o => [[o.d, `EKKO:${o.e}`], ...steady(db, o.f)])]), fact: `The reorder point of ${matnr} in ${werks} was changed from ${+x.old} to ${+x.new}. ${n} pieces came, ${left} are left, a year needs ${Math.round(year)}. Plant ${[...new Set(others.map(o => o.w))].join(', ')} bought ${bought} more` });
  }
  // 3. A supplier number created after the same firm (tax number) was blocked for purchasing, and used
  const Q = answers(sys, AGAIN), blocked = changes(db, 'KRED', 'LFA1', 'SPERM').filter(x => x.new === 'X');
  for (const x of blocked) {
    const v = db.one('LFA1', { LIFNR: x.OBJECTID }); if (!v) continue; if (v.SPERM !== 'X') { if (!db.count('LFA1', { STCD3: v.STCD3, LIFNR: { op: '<>', v: v.LIFNR } })) Q.no(v.LIFNR, 'The block was lifted, and the same number is used again'); continue; }
    for (const w of db.select('LFA1', { ERDAT: { op: '>=', v: x.UDATE } }, { order: 'LIFNR' })) {
      const near = w.LIFNR !== v.LIFNR && w.STCD3 && w.STCD3 === v.STCD3; if (!near) { if (w.LIFNR !== v.LIFNR && w.ORT01 === v.ORT01 && w.NAME1.split(' ').slice(0, 2).join(' ') === v.NAME1.split(' ').slice(0, 2).join(' ')) Q.no(w.LIFNR, `${w.NAME1} has a similar name as the blocked supplier ${v.LIFNR}, but another tax number, address and bank account`); continue; }
      const orders = db.select('EKKO', { LIFNR: w.LIFNR }, { order: 'EBELN' }).map(o => ({ o, f: flow(db, o.EBELN) })), amount = sum(orders, o => sum(got(o.f), y => y.w)); if (!(amount > 0)) continue; const how = db.query(`SELECT * FROM "CDHDR" WHERE "MANDANT"=? AND "OBJECTCLAS"='KRED' AND "OBJECTID"=? ORDER BY "CHANGENR" LIMIT 1`, M, w.LIFNR)[0];
      Q.yes(w.LIFNR, { amount, chain: chain(`LFA1:${w.LIFNR}`, [['0', `LFA1:${v.LIFNR}`], [x.UDATE, cd(x)], how && [w.ERDAT, cd(how)], ...orders.flatMap(({ o, f }) => [[o.BEDAT, `EKKO:${o.EBELN}`], ...steady(db, got(f)), ...bills(o, f)])].filter(Boolean)), fact: `${v.NAME1} (${v.LIFNR}) was blocked for purchasing on ${x.UDATE}. ${w.NAME1} (${w.LIFNR}) is the same firm by its tax number, created on ${w.ERDAT}` });
      also(sys, 'DUP_VENDOR', 'master', [v.LIFNR, w.LIFNR], { fact: `${v.NAME1} and ${w.NAME1} are one firm: same tax number and bank account`, expected: 'merge', note: 'Same tax number' });
    }
  }
  // 4. Two numbers for one part of one maker, the second created in the two years and bought
  const T = answers(sys, TWICE), parts = Map.groupBy(db.query(`SELECT "MATNR" m,"MFRPN" n,"MFRNR" v,"ERSDA" d,"LVORM" l FROM "MARA" WHERE "MANDT"=? AND "MFRPN"<>'' ORDER BY "ERSDA","MATNR"`, M), x => x.n.replace(/[^A-Z0-9]/gi, '').toUpperCase());
  for (const l of parts.values()) for (const y of l.filter(y => y.d >= c.start)) {
    const x = l.find(x => x !== y && x.d <= y.d && x.m < y.m && x.v && x.v === y.v) || l.find(x => x !== y && x.d <= y.d && x.v && y.v); if (!x) continue; if (x.v !== y.v) { T.no(y.m, `The number ${y.n} belongs to two makers, ${x.v} and ${y.v}`); continue; } if (x.l) { T.no(y.m, `${y.m} takes the place of ${x.m}, which is marked for deletion`); continue; }
    const orders = db.query(`SELECT p."EBELN" e,p."EBELP" i,p."WERKS" w,k."BEDAT" d FROM "EKPO" p JOIN "EKKO" k ON k."MANDT"=p."MANDT" AND k."EBELN"=p."EBELN" WHERE p."MANDT"=? AND p."MATNR"=? ORDER BY 1,2`, M, y.m).map(o => ({ ...o, f: got(flow(db, o.e, o.i)) })).filter(o => sum(o.f, z => z.n) > 0), stock = db.query(`SELECT "WERKS" w,SUM("LABST") n FROM "MARD" WHERE "MANDT"=? AND "MATNR"=? GROUP BY 1 HAVING SUM("LABST")>0`, M, x.m), all = sum(orders, o => sum(o.f, z => z.w)); if (!orders.length || !stock.length) continue;
    const how = db.query(`SELECT * FROM "CDHDR" WHERE "MANDANT"=? AND "OBJECTCLAS"='MATERIAL' AND "OBJECTID"=? ORDER BY "CHANGENR" LIMIT 1`, M, y.m)[0], n = sum(orders, o => sum(o.f, z => z.n));
    T.yes(y.m, { amount: all * Math.min(1, sum(stock, s => s.n) / n), chain: chain(`MARA:${y.m}`, [['0', `MARA:${x.m}`], ...stock.map(s => ['1', `MARC:${x.m}/${s.w}`]), how && [y.d, cd(how)], ...orders.flatMap(o => [[o.d, `EKKO:${o.e}`], ...steady(db, o.f)])].filter(Boolean)), fact: `${y.m} is the same part as ${x.m} (maker ${y.v}, number ${y.n}), created on ${y.d}. ${sum(stock, s => s.n)} pieces of the old number lie in ${stock.map(s => s.w).join(', ')}` });
  }
}
export default { kinds: [MORE, EXCESS, AGAIN, TWICE], master, opening: stocked, history, derive, verify: nothingBad(NR) };
