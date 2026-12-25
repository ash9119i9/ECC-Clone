/* Topic 23: what goes wrong between two plants. The definitions are in KINDS.md.
   TRANSFER_WRONG_PLANT: the receiving plant was typed wrong in a transfer order. The goods lie where nobody needs them, the right plant buys them outside.
   PRICE_OFF_IN_ONE_PLANT: MR21 set a price that is far away from the price of the same material in all other plants, and everything taken out since is valued with it.
   MOVED_WITHOUT_BOOKING: a lorry took goods to another plant and nobody booked it. The count finds them missing here and too many there.
   TRANSFER_TAX_MISSING: goods went to a plant in another state without tax being posted. */
import { ACC } from '../../setup/company.js';
import { TRANSIT } from './13-selling.js';
import { addDays, answers, bag, booked, cd, changes, chain, days, doc, firm, flow, lay, many, mat, nothingBad, offer, pad, pairs, part, plantList, r2, steady, steps, sum } from './k-kit.js';

const NR = '23', WRONG = 'TRANSFER_WRONG_PLANT', PRICE = 'PRICE_OFF_IN_ONE_PLANT', GONE = 'MOVED_WITHOUT_BOOKING', TAX = 'TRANSFER_TAX_MISSING', RATE = 0.18, ISSUES = `'201','261','601','221','251','551'`;
const PARTS = [['Control panel assembly CP-', 11800, 'Switchgear', '85371000'], ['Rotary actuator RA-', 6900, 'Pneumatics', '84123100'], ['Chain sprocket set CS-', 2300, 'Transmission', '84839000'], ['Lubrication pump unit LP-', 9400, 'Lubrication', '84138190'], ['Safety light curtain LC-', 15600, 'Automation', '85365090'], ['Relay module 8 channel RM-', 1450, 'Electricals', '85364900'], ['Ball valve 2 inch SS type ', 3300, 'Valves', '84818030'], ['Torque limiter TL-', 5200, 'Couplings', '84836090'], ['Heat exchanger plate pack HP-', 13200, 'Heat Transfer', '84195010'], ['Conveyor roller 89 mm type ', 870, 'Conveyors', '84313990'], ['Flow meter 25 mm FM-', 7700, 'Instruments', '90261010'], ['Cooling fan 400 mm type ', 4100, 'Fans', '84145930']];

function master(sys, c) {
  const G = sys.group, X = bag(sys, NR), r = sys.rng.fork('group/23/master'), goods = r.shuffle(PARTS); let g = 0; const far = (a, b) => a.regio !== b.regio, near = (a, b) => a.regio === b.regio, D = (n, first, rest) => days(c, r, n, first, rest);
  const next = (ps, stock) => { const [t, price, trade, hsn] = goods[g++ % goods.length], p = Math.round(price * r.int(88, 114) / 100), m = part(sys, c, r, ps, { txt: t + r.int(12, 98), price: p, hsn, kg: r2(price / 1200), prices: Object.fromEntries(ps.map(x => [x.werks, r2(p * r.int(97, 103) / 100)])) }), lot = Math.max(5, Math.round(70000 / p)); for (const [w, k] of Object.entries(stock(lot))) lay(sys, G.plants.find(x => x.werks === w), m, lot * k); return { m, trade, lot }; };
  // 1. From a to b, but d was typed. b had sent for it because its shelf was nearly empty
  const n = many(sys, WRONG, 3, 5), at = D(n, r.int(12, 16), 120); X.wrong = [...pairs(G, r, n), ...pairs(G, r, 2)].map(([a, b], i) => { const d = r.pick(G.plants.filter(p => p !== a && p !== b)), x = next([a, b, d], () => ({ [a.werks]: 9, [b.werks]: 1.1 })), v = firm(sys, c, r, b, { trade: x.trade }); offer(sys, c, r, v, x.m, { [b.werks]: r2(x.m.price * r.int(106, 119) / 100) }); return { ...x, a, b, d, v, way: i < n ? 'typed' : ['sent on', 'new there'][i - n], day: at[i] || addDays(c.start, r.int(40, 400)) }; });
  // 2. The same material in three plants
  const k = many(sys, PRICE, 3, 5), on = D(k, r.int(9, 13), 130); X.price = [...pairs(G, r, k), ...pairs(G, r, 2)].map(([a, b], i) => { const d = r.pick(G.plants.filter(p => p !== a && p !== b)), x = next([a, b, d], () => ({ [a.werks]: 7, [b.werks]: 4, [d.werks]: 4 })); return { ...x, a, b, d, way: i < k ? r.pick(['point', 'point', 'per hundred', 'other part']) : ['put right', 'damaged goods'][i - k], day: on[i] || addDays(c.start, r.int(40, 420)) }; });
  // 3. The lorry without a paper
  const q = many(sys, GONE, 3, 6), when = D(q, r.int(10, 15), 100); X.gone = [...pairs(G, r, q), ...pairs(G, r, 2)].map(([a, b], i) => ({ ...next([a, b], () => ({ [a.werks]: 5, [b.werks]: 2 })), a, b, way: i < q ? 'lorry' : ['counted again', 'months apart'][i - q], day: when[i] || addDays(c.start, r.int(40, 330)) }));
  // 4. A transfer posting from plant to plant (301) instead of an order and a tax invoice
  const z = many(sys, TAX, 3, 6), then = D(z, r.int(7, 12), 90); X.tax = [...pairs(G, r, z, far).map(p => [...p, 'no tax']), ...pairs(G, r, 1, near).map(p => [...p, 'same state']), ...pairs(G, r, 2, far).map((p, i) => [...p, ['taxed later', 'taken back'][i]])].map(([a, b, way], i) => ({ ...next([a, b], () => ({ [a.werks]: 6, [b.werks]: 0.6 })), a, b, way, day: then[i] || addDays(c.start, r.int(40, 450)) }));
}

function history(h) {
  const { sys, c, last, U } = h, { db } = sys, r = h.rng, X = bag(sys, NR), S = steps(h, NR, r), G = h.group, sold = (e, bwart, a, b, m, n, more) => S.must(e, 'MIGO', S.store(a, e), { bwart, budat: e.date, bldat: e.date, items: [{ matnr: m.matnr, werks: a.werks, lgort: a.lgort[m.where], umwrk: b.werks, umlgo: b.lgort[m.where], menge: n, ...more }] });
  // Tax on a transfer between two states: the sender owes it, the receiver gets it back, as in 13-selling.js
  const tax = (e, a, b, value, ref, paper) => { const v = r2(value * RATE), post = (f, p, l) => S.must(f, 'FB50', U.accountant, { bukrs: '1000', budat: f.date, bldat: f.date, xblnr: paper, text: `IGST transfer ${a.werks}-${b.werks}`, items: l.map(([hkont, shkzg]) => ({ hkont, shkzg, wrbtr: v, zuonr: ref, prctr: p.prctr })) }); if (v > 0 && post(e, a, [[TRANSIT, 'S'], ['0000175012', 'H']])) S.after(e, r.int(1, 3), f => post(f, b, [[ACC.igst, 'S'], [TRANSIT, 'H']])); };
  const value = x => r2(sum(db.select('MSEG', { MBLNR: x.mblnr, MJAHR: x.mjahr, SHKZG: 'H' }, { fields: ['DMBTR'] }), y => y.DMBTR));
  // A transfer with order: 351 here, 101 there, tax when it crosses a border
  function transfer(e, a, b, m, n, then) {
    const x = S.must(e, 'ME21N', S.who(b, 'buyer', e, 'ME21N'), { bsart: 'UB', bukrs: '1000', ekorg: c.ekorg, reswk: a.werks, ekgrp: '002', bedat: e.date, items: [{ matnr: m.matnr, werks: b.werks, lgort: b.lgort[m.where], menge: n, eindt: addDays(e.date, 6) }] }); if (!x) return; const { ebeln } = x, paper = `${a.werks}/${e.date.slice(2, 4)}/${pad(r.int(700000, 799999), 6)}`;
    S.after(e, r.int(1, 2), f => { const y = S.must(f, 'MIGO', S.store(a, f), { bwart: '351', budat: f.date, bldat: f.date, xblnr: paper, items: [{ ebeln, ebelp: '00010', menge: n, lgort: a.lgort[m.where] }] }); if (!y) return; if (a.regio !== b.regio) S.soon(f, g => tax(g, a, b, value(y), ebeln, paper), 40, 90);
      S.after(f, r.int(2, 5), g => { if (S.must(g, 'MIGO', S.store(b, g), { bwart: '101', budat: g.date, bldat: g.date, xblnr: paper, items: [{ ebeln, ebelp: '00010', menge: n, lgort: b.lgort[m.where] }] })) then?.(g, ebeln); }); });
  }
  for (const x of X.wrong) {
    const { a, b, d, m, v, lot } = x, n = lot * 2; S.uses(addDays(c.start, 3), last, b, m, lot * 0.6); S.uses(addDays(c.start, 5), last, a, m, lot * 0.15); S.at(addDays(c.start, r.int(1, 2)), e => transfer(e, a, b, m, Math.max(2, Math.round(lot * 1.4))));
    S.at(x.day, e => transfer(e, a, d, m, n, f => { if (x.way === 'sent on') S.after(f, r.int(3, 9), g => transfer(g, d, b, m, n)); if (x.way === 'new there') S.uses(addDays(f.date, 9), last, d, m, lot * 0.5); }));
    if (x.way === 'typed') for (let d1 = addDays(x.day, r.int(13, 20)); d1 < addDays(last, -10); d1 = addDays(d1, r.int(50, 80))) S.buy(d1, b, v, [{ m, n: Math.max(2, Math.round(lot * r.int(80, 130) / 100)) }], null, { days: 4 });
  }
  for (const x of X.price) {
    const { a, b, d, m, lot } = x; for (const p of [a, b, d]) S.uses(addDays(c.start, r.int(3, 7)), last, p, m, lot * 0.12); const set = (e, price) => S.must(e, 'MR21', U.by.stock, { werks: a.werks, date: e.date, items: [{ matnr: m.matnr, price: r2(price) }] }), now = () => db.one('MBEW', { MATNR: m.matnr, BWKEY: a.werks, BWTAR: '' }).VERPR;
    S.at(x.day, e => { const old = now(), wrong = { point: old * 10, 'per hundred': old / 100, 'other part': old * r.int(32, 60) / 10, 'put right': old * 10, 'damaged goods': old * 0.3 }[x.way]; if (!set(e, wrong)) return; if (x.way === 'put right') S.soon(e, f => set(f, old), 30, 100); if (x.way === 'damaged goods') for (const p of [b, d]) S.soon(e, f => S.must(f, 'MR21', U.by.stock, { werks: p.werks, date: f.date, items: [{ matnr: m.matnr, price: r2(wrong * r.int(97, 103) / 100) }] }), 15, 60); for (let k = 0; k < 5; k++) if (x.way !== 'put right') S.after(e, r.int(2 + k * 7, 8 + k * 7), f => S.use(f, a, m, Math.max(1, lot * r.int(15, 30) / 100))); });
  }
  for (const x of X.gone) {
    const { a, b, m, lot } = x, n = Math.max(2, Math.round(lot * 1.2)); S.uses(addDays(c.start, 4), last, a, m, lot * 0.1); S.uses(addDays(c.start, 6), last, b, m, lot * 0.1);
    S.at(x.day, e => S.count(e, a, m, -n, f => { if (x.way === 'counted again') return S.after(f, r.int(2, 6), g => S.count(g, a, m, n)); }));
    S.at(addDays(x.day, x.way === 'months apart' ? r.int(100, 150) : r.int(3, 24)), e => S.count(e, b, m, n));
  }
  for (const x of X.tax) {
    const { a, b, m, lot } = x, n = Math.max(2, Math.round(lot * r.int(15, 35) / 10)); S.uses(addDays(c.start, 5), last, a, m, lot * 0.05);
    S.at(x.day, e => { const y = sold(e, '301', a, b, m, n); if (!y) return; const ref = y.mblnr; if (x.way === 'taxed later') S.after(e, r.int(8, 16), f => tax(f, a, b, value(y), ref, `${a.werks}/${f.date.slice(2, 4)}/${pad(r.int(700000, 799999), 6)}`)); if (x.way === 'taken back') return S.after(e, 1, f => sold(f, '302', a, b, m, n, { smbln: y.mblnr, sjahr: y.mjahr })); S.uses(addDays(e.date, 5), last, b, m, lot * 0.8); });
  }
}

function derive(sys, c) {
  const { db } = sys, end = sys.now || c.end, M = db.mandt, P = new Map(plantList(db).map(p => [p.WERKS, p])), own = l => l.filter(x => x.v === '1');
  const taken = (m, w, from) => db.query(`SELECT "MBLNR","MJAHR","BUDAT_MKPF" d,"MENGE" n,"DMBTR" v FROM "MSEG" WHERE "MANDT"=? AND "MATNR"=? AND "WERKS"=? AND "SHKZG"='H' AND "BWART" IN (${ISSUES}) AND "BUDAT_MKPF">=? ORDER BY "BUDAT_MKPF","MBLNR"`, M, m, w, from);
  // 1. A transfer to a plant that never used the material, neither before nor since, while the plant that uses it bought it outside within 90 days
  const A = answers(sys, WRONG), sent = db.query(`SELECT p."EBELN" e,p."EBELP" i,p."MATNR" m,p."WERKS" w,k."RESWK" f,k."BEDAT" d FROM "EKKO" k JOIN "EKPO" p ON p."MANDT"=k."MANDT" AND p."EBELN"=k."EBELN" WHERE k."MANDT"=? AND k."BSART"='UB' ORDER BY 1,2`, M), byMat = Map.groupBy(sent, x => x.m);
  for (const l of byMat.values()) for (const x of l) {
    if (x.d > addDays(end, -30)) continue; const f = own(flow(db, x.e, x.i)), came = f.filter(y => y.bwart === '101'), n = sum(came, y => y.n); if (!(n > 0)) continue; const used = db.query(`SELECT 1 x FROM "MSEG" WHERE "MANDT"=? AND "MATNR"=? AND "WERKS"=? AND "SHKZG"='H' AND "BWART" IN (${ISSUES}) AND "BWART"<>'551' LIMIT 1`, M, x.m, x.w).length; /* a piece that was scrapped was not used */ const others = l.filter(y => y.w !== x.w && y !== x);
    if (used) { if (others.length && !others.some(y => y.d < x.d && y.w === x.w) && taken(x.m, x.w, x.d).length > 2 && !db.query(`SELECT 1 x FROM "MSEG" WHERE "MANDT"=? AND "MATNR"=? AND "WERKS"=? AND "BUDAT_MKPF"<? LIMIT 1`, M, x.m, x.w, x.d).length && x.m.startsWith('0000000000219')) A.no(`${x.e}/${x.i}`, `Plant ${x.w} got ${x.m} for the first time and uses it since`); continue; }
    const on = l.find(y => y.f === x.w && y.d >= x.d); if (on) { A.no(`${x.e}/${x.i}`, `Plant ${x.w} sent the goods on to ${on.w} with order ${on.e}`); continue; }
    const buys = db.query(`SELECT p."EBELN" e,p."EBELP" i,p."WERKS" w,k."BEDAT" d FROM "EKPO" p JOIN "EKKO" k ON k."MANDT"=p."MANDT" AND k."EBELN"=p."EBELN" WHERE p."MANDT"=? AND p."MATNR"=? AND k."BSART"='NB' AND k."BEDAT" BETWEEN ? AND ? AND p."WERKS"<>? ORDER BY 4,1,2`, M, x.m, x.d, addDays(x.d, 90), x.w).filter(o => others.some(y => y.w === o.w && y.d < x.d)).map(o => ({ ...o, f: own(flow(db, o.e, o.i)) })).filter(o => o.f.length); if (!buys.length) continue;
    const amount = db.query(`SELECT SUM("DMBTR") v FROM "MSEG" WHERE "MANDT"=? AND "EBELN"=? AND "EBELP"=? AND "BWART"='351' AND "SHKZG"='H'`, M, x.e, x.i)[0].v || 0; A.yes(`${x.e}/${x.i}`, { amount, chain: chain(`EKPO:${x.e}/${x.i}`, [...steady(db, f).map(([d, s]) => [d, s]), ...f.map(y => booked(db, 'MKPF', y.doc, y.year)).filter(Boolean).map(b => [b.BUDAT, doc(b)]), ...buys.flatMap(o => [[o.d, `EKKO:${o.e}`], ...steady(db, o.f)])]), fact: `Transfer order ${x.e} sent ${n} pieces of ${x.m} from ${x.f} to ${x.w}, where nobody uses it. ${buys[0].w} needed it and bought it outside` });
  }
  // 2. MR21 with a price more than three times away from the price of all other plants, which agree with the old one. What was taken out until the next change counts
  const B = answers(sys, PRICE), set = changes(db, 'MATERIAL', 'MBEW', 'VERPR').filter(x => x.TCODE === 'MR21').map(x => ({ ...x, m: x.TABKEY.slice(3, 21), w: x.TABKEY.slice(21, 25) }));
  for (const x of set) {
    const f = +x.new / +x.old; if (!(f >= 3 || f <= 1 / 3)) continue; const rest = db.select('MBEW', { MATNR: x.m, BWTAR: '' }).filter(b => b.BWKEY !== x.w && b.LBKUM > 0).map(b => (b.VPRSV === 'S' ? b.STPRS : b.VERPR) / (b.PEINH || 1)); if (!rest.length) continue; const mid = sum(rest, y => y) / rest.length, key = `${x.m}/${x.w}/${x.UDATE}`, next = set.find(y => y.m === x.m && y.w === x.w && y.UDATE + y.UTIME + y.CHANGENR > x.UDATE + x.UTIME + x.CHANGENR);
    if (+x.new / mid < 2 && +x.new / mid > 0.5) { if (set.some(y => y.m === x.m && y.w !== x.w && y.UDATE === x.UDATE)) B.no(key, `The price fell in all plants on that day, so nothing is out of line`); continue; } if (+x.old / mid > 1.5 || +x.old / mid < 1 / 1.5) continue;
    const l = taken(x.m, x.w, x.UDATE).filter(y => (!next || y.d < next.UDATE) && Math.abs(y.v / y.n - +x.old) > Math.abs(+x.new - +x.old) * 0.2), amount = sum(l, y => Math.abs(y.v - y.n * +x.old)); if (!l.length) { if (next) B.no(key, `The price was put right on ${next.UDATE}, before anything was taken out`); continue; }
    const base = db.query(`SELECT "BUKRS","BELNR","GJAHR","BUDAT" FROM "BKPF" WHERE "MANDT"=? AND "TCODE"='MR21' AND "BUDAT"=? AND "USNAM"=? AND "CPUTM"=? LIMIT 1`, M, x.UDATE, x.USERNAME, x.UTIME)[0];
    B.yes(key, { amount, chain: chain(cd(x), [['0', `MBEW:${x.m}/${x.w}`], base && [base.BUDAT, doc(base)], ...l.flatMap(y => { const b = booked(db, 'MKPF', y.MBLNR, y.MJAHR); return [[y.d, mat(y)], b && [y.d, doc(b)]]; }).filter(Boolean)].filter(Boolean)), fact: `MR21 changed the price of ${x.m} in ${x.w} from ${+x.old} to ${+x.new} on ${x.UDATE}. The other plants have ${r2(mid)}` });
  }
  // 3. A loss here and the same quantity as a surplus there, counted within 45 days
  const Q = answers(sys, GONE), found = db.query(`SELECT "MBLNR","MJAHR","ZEILE" z,"MATNR" m,"WERKS" w,"BWART" b,"MENGE" n,"DMBTR" v,"BUDAT_MKPF" d FROM "MSEG" WHERE "MANDT"=? AND "BWART" IN ('701','702') AND "DMBTR">=10000 ORDER BY "BUDAT_MKPF","MBLNR","ZEILE"`, M), counted = new Map(db.query(`SELECT "MBLNR"||"MJAHR"||"ZEILE" k,"IBLNR" i,"GJAHR" g FROM "ISEG" WHERE "MANDT"=? AND "MBLNR"<>''`, M).map(x => [x.k, `IKPF:${x.i}/${x.g}`]));
  for (const l of Map.groupBy(found, x => x.m).values()) for (const x of l.filter(x => x.b === '702')) {
    const again = l.find(y => y.b === '701' && y.w === x.w && y.n === x.n && y.d >= x.d && y.d <= addDays(x.d, 30)), there = l.filter(y => y.b === '701' && y.w !== x.w && y.n === x.n && y.d >= addDays(x.d, -45)), y = there.find(y => y.d <= addDays(x.d, 45)); if (!there.length) continue; const key = z => `${z.MBLNR}/${z.MJAHR}`;
    if (again) { Q.no(key(x), `Counted again on ${again.d}: nothing was missing in ${x.w}`); continue; } if (!y) { Q.no(key(x), `The surplus in ${there[0].w} was found on ${there[0].d}, and ${x.w} had the goods for months after its count`); continue; }
    const steps = [x, y].flatMap(z => { const b = booked(db, 'MKPF', z.MBLNR, z.MJAHR), i = counted.get(z.MBLNR + z.MJAHR + z.z); return [i && [z.d + '1', i], [z.d + '2', mat(z)], b && [z.d + '3', doc(b)]]; }).filter(Boolean);
    Q.yes([x, y].map(key).sort().join('+'), { amount: x.v, chain: chain(mat(x), [...steps, ['99999999', `MARD:${x.m}/${y.w}`]]), fact: `${x.n} pieces of ${x.m} were missing in ${x.w} on ${x.d}, and ${y.w} found ${y.n} too many on ${y.d}. No transfer was booked` });
  }
  // 4. Goods to a plant in another state, and the tax account for transfers doesn't know them
  const T = answers(sys, TAX), known = new Map(db.query(`SELECT "ZUONR" z,MIN("BUDAT") d,SUM("DMBTR") v FROM "BSEG" b JOIN "BKPF" k USING ("MANDT","BUKRS","BELNR","GJAHR") WHERE "MANDT"=? AND "BUKRS"='1000' AND "HKONT"=? AND "SHKZG"='S' GROUP BY 1`, M, TRANSIT).map(x => [x.z.trim(), x]));
  for (const g of Map.groupBy(db.query(`SELECT "MBLNR","MJAHR","EBELN" e,"BWART" b,"MATNR" m,"WERKS" w,"UMWRK" u,"MENGE" n,"DMBTR" v,"BUDAT_MKPF" d,"ZEILE" z FROM "MSEG" WHERE "MANDT"=? AND "BWART" IN ('301','351') AND "SHKZG"='H' AND "UMWRK"<>"WERKS" ORDER BY "BUDAT_MKPF","MBLNR","ZEILE"`, M), x => x.MBLNR + x.MJAHR).values()) {
    const x = g[0], key = `${x.MBLNR}/${x.MJAHR}`, s = P.get(x.w), t = P.get(x.u), value = sum(g, y => y.v); if (!t || !(value > 0) || x.d > addDays(end, -20)) continue; const ref = x.b === '301' ? x.MBLNR : x.e, paid = known.get(ref);
    if (s.REGIO === t.REGIO) { if (x.b === '301' && x.m.startsWith('0000000000219')) T.no(key, `${x.w} and ${x.u} lie in one state and have one tax number: no tax`); continue; } if (paid) { if (paid.d > addDays(x.d, 5) && x.b === '301') T.no(key, `The tax was posted on ${paid.d} with reference to the document`); continue; }
    const back = db.query(`SELECT 1 x FROM "MSEG" WHERE "MANDT"=? AND "BWART"=? AND "MATNR"=? AND "WERKS"=? AND "MENGE"=? AND "BUDAT_MKPF" BETWEEN ? AND ? LIMIT 1`, M, x.b === '301' ? '302' : '352', x.m, x.w, x.n, x.d, addDays(x.d, 20)).length; if (back) { T.no(key, 'The transfer was taken back'); continue; }
    if (s.BUKRS && s.BUKRS !== t.BUKRS) continue; const b = booked(db, 'MKPF', x.MBLNR, x.MJAHR), later = g.slice(0, 5).flatMap(y => taken(y.m, x.u, x.d).slice(0, 12));
    T.yes(key, { amount: value * RATE, chain: chain(`MKPF:${key}`, [b && [x.d, doc(b)], x.e && [x.d, `EKKO:${x.e}`], ...g.map(y => [x.d, `MARC:${y.m}/${x.u}`]), ...later.map(y => [y.d, mat(y)])].filter(Boolean)), fact: `Goods worth ${r2(value)} went from ${x.w} (${s.REGIO}) to ${x.u} (${t.REGIO}) on ${x.d} without IGST` });
  }
}
export default { kinds: [WRONG, PRICE, GONE, TAX], master, history, derive, verify: nothingBad(NR) };
