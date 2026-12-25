/* Topic 25: customers and products between two plants. The definitions are in KINDS.md.
   CREDIT_LIMIT_SPLIT: a customer near his credit limit gets a second number at another plant with a limit of its own, and owes more than anybody wanted to lend.
   RETURN_CREDITED_TWICE: goods came back and were credited, and the sales office of another plant gives a second credit memo for the same invoice.
   RESULT_OF_OTHER_PLANT: the profit centre of another plant is typed into the material master, and all sales count for that plant. */
import { creator } from '../sales/late.js';
import { customerRows } from '../sales/master.js';
import { addDays, also, answers, bag, cd, changes, chain, days, daysBetween, doc, firm, lay, many, nothingBad, offer, pad, pairs, part, plantList, r2, steps, sum } from './k-kit.js';
import { TOWNS, address } from './words.js';
import { counter, created, gstin } from './write.js';

const NR = '25', SPLIT = 'CREDIT_LIMIT_SPLIT', TWO = 'RETURN_CREDITED_TWICE', RESULT = 'RESULT_OF_OTHER_PLANT', OWN = 690000;
const GOODS = [['Tarpaulin cover for machines ', 3900, 'Tarpaulins'], ['Tool trolley 4 drawers type ', 9800, 'Workshop Equipment'], ['Shrink film roll SF-', 2150, 'Packaging'], ['Work bench 1500 mm type ', 14500, 'Workshop Equipment'], ['Safety shoe carton 10 pairs S-', 7600, 'Safety Products'], ['LED high bay lamp 150 W ', 4300, 'Lighting'], ['Hand pallet truck HP-', 18900, 'Material Handling'], ['Industrial vacuum cleaner V-', 22500, 'Cleaning Systems'], ['Storage rack bay type ', 11800, 'Storage Systems'], ['Extension reel 25 m type ', 2650, 'Electricals'], ['Grease gun set GG-', 1950, 'Lubrication'], ['Plastic crate 60 l, set of 10 C-', 3400, 'Plastics'], ['Air blow gun kit K-', 1650, 'Pneumatics'], ['Magnetic base stand M-', 2450, 'Precision Tools']], TRADES = ['Agencies', 'Traders', 'Enterprises', 'Sales Corporation', 'Marketing', 'Distributors', 'Mill Stores', 'Tools Centre', 'Suppliers', 'Industrials'];

function customer(sys, c, r, p, x = {}) {
  const { db } = sys, G = sys.group, t = TOWNS.find(t => t.regio === p.regio) || TOWNS[0], a = address(r, t, pad), name = G.namer(r, t.zone, r.pick(TRADES), ''), on = addDays(c.start, -r.int(200, 1400)), by = creator(c, r, on, 'master'), kunnr = pad(OWN + (G.ownCustomers = (G.ownCustomers || 0) + 1), 10), adr = counter(sys, 'ADRNR'), adrnr = adr.next(); adr.save();
  const y = { land: 'IN', ort: t.ort, regio: t.regio, gst: t.gst, office: t.office, pin: a.pin, tel: a.tel, street: a.street, waers: 'INR', ktokd: 'ZDLR', kdgrp: '01', bukrs: '1000', vkorg: '1000', vtweg: '10', zterm: 'Z030', limit: 4000000, risk: '001', plant: p.werks, inco1: 'CPT', inco2: t.ort, busab: '01', name, tax: gstin(r, t.gst, name), kunnr, no: r.int(100, 4000), sign: r.pick(['PO/', 'P', 'ORD-']), ...x };
  for (const [tab, row] of customerRows(y, { by, on, adrnr })) db.insert(tab, row); created(sys, r, [{ date: on, user: by, cls: 'DEBI', id: kunnr, tcode: 'XD01', tab: 'KNA1', key: kunnr }]); return y;
}
function master(sys, c) {
  const G = sys.group, X = bag(sys, NR), r = sys.rng.fork('group/25/master'), goods = r.shuffle(GOODS); let g = 0;
  // Goods with a supplier of their own. first: pieces that lie in each plant at the start, about what is sold in two or three months. The rest is bought as it is needed (fill)
  const early = d => daysBetween(c.start, d) < 50, ware = (ps, first) => { const [t, price, trade] = goods[g++ % goods.length], cost = Math.round(price * r.int(90, 110) / 100), m = part(sys, c, r, ps, { mtart: 'HAWA', txt: t + r.int(12, 98), price: cost, sale: Math.round(cost * r.int(142, 168) / 1000) * 10, hsn: '84139190', kg: r2(cost / 400) }); ps.forEach((p, i) => lay(sys, p, m, first(m)[i])); m.first = first(m).map(n => Math.max(2, Math.round(n))); m.v = firm(sys, c, r, ps[0], { trade }); offer(sys, c, r, m.v, m, Object.fromEntries(ps.map(p => [p.werks, cost]))); return m; }, D = (n, first, rest) => days(c, r, n, first, rest);
  const n = many(sys, SPLIT, 3, 5), on = D(n, r.int(24, 28), 150); X.split = [...pairs(G, r, n), ...pairs(G, r, 2)].map(([a, b], i) => { const limit = r.int(6, 14) * 50000, day = on[i] || addDays(c.start, r.int(60, 380)), soon = early(day); return { a, b, m: ware([a, b], m => [limit * (soon ? 1.6 : 0.7) / 1.18 / m.sale, soon ? limit / 1.18 / m.sale : 3]), way: i < n ? 'own limit' : ['one account', 'stays below'][i - n], x: customer(sys, c, r, a, { limit }), day }; });
  const k = many(sys, TWO, 3, 6), at = D(k, r.int(5, 8), 100); X.two = [...pairs(G, r, k), ...pairs(G, r, 2)].map(([a, b], i) => ({ a, b, m: ware([a], () => [26]), way: i < k ? 'twice' : ['first cancelled', 'price as well'][i - k], x: customer(sys, c, r, a), day: at[i] || addDays(c.start, r.int(40, 520)) }));
  const q = many(sys, RESULT, 3, 5), from = D(q, r.int(9, 14), 130); X.result = [...pairs(G, r, q), ...pairs(G, r, 2)].map(([a, b], i) => { const day = from[i] || addDays(c.start, r.int(40, 420)), n = early(day) ? 48 : 20; return { a, b, m: ware(i === q + 1 ? [a, b] : [a], () => i === q + 1 ? [20, n - 14] : [n]), way: i < q ? 'typed' : ['next day', 'delivered there'][i - q], xs: [customer(sys, c, r, a), customer(sys, c, r, a)], day, stop: r.int(70, 200) }; });
}

function history(h) {
  const { sys, c, last, U } = h, { db } = sys, r = h.rng, X = bag(sys, NR), S = steps(h, NR, r), by = U.by, one = (t, w) => db.select(t, w, { limit: 1 })[0];
  const pay = (e, x, v, n) => S.after(e, n, f => { const i = one('BSID', { BUKRS: '1000', KUNNR: x.kunnr, BELNR: v.vbeln, SHKZG: 'S' }); if (i) S.must(f, 'F-28', by.ar, { bukrs: '1000', kunnr: i.KUNNR, budat: f.date, bldat: f.date, amount: i.WRBTR, waers: 'INR', xblnr: r.pick(['UTR', 'NEFT', 'RTGS']) + pad(r.int(1, 9999999), 7), items: [{ belnr: i.BELNR, gjahr: i.GJAHR, buzei: i.BUZEI }] }); });
  // What will be sold where and when. fill() buys it some weeks before, for two or three months at a time
  const plan = new Map(), want = (p, m, d, n) => { const k = m.matnr + p.werks; if (!plan.has(k)) plan.set(k, { p, m, l: [] }); plan.get(k).l.push([d, n]); };
  const fill = () => { for (const { p, m, l } of plan.values()) { l.sort((a, b) => a[0] < b[0] ? -1 : 1); let have = m.first[m.plants.indexOf(p)]; l.forEach(([d, n], i) => { if (d > last) return; if (have - n < 2) { const more = sum(l.slice(i).filter(x => x[0] < addDays(d, r.int(55, 90))), x => x[1]) + 4 - have; S.buy(addDays(d, -r.int(32, 38)), p, m.v, [{ m, n: more }]); have += more; } have -= n; }); } };
  // Order, delivery and invoice. seller: the plant whose people sell, p: the plant that delivers. then(e, { vbeln, gross })
  function sell(d, p, x, m, n, then, { seller = p, late, known } = {}) {
    if (!known) want(p, m, d, n);
    S.at(d, e => { const o = S.must(e, 'VA01', S.who(seller, 'sales', e, 'VA01'), { auart: 'TA', vkorg: '1000', vtweg: x.vtweg, kunnr: x.kunnr, bstnk: `${x.sign}${x.no += r.int(1, 9)}`, bstdk: e.date, bsark: 'EMAI', vdatu: S.work(addDays(e.date, 3)), items: [{ matnr: m.matnr, werks: p.werks, menge: n }] }); if (!o) return;
      const go = f => { const l = S.must(f, 'VL01N', S.who(p, 'shipping', f, 'VL01N'), { vbeln: o.vbeln, date: addDays(f.date, 60) }); if (!l) return; S.after(f, r.int(1, 2), g => { if (!S.must(g, 'VL02N', S.who(p, 'shipping', g, 'VL02N'), { vbeln: l.vbeln, pick: true, post: true })) return; S.soon(g, k => { if (one('VBUK', { VBELN: l.vbeln })?.FKSTK === 'C') return; const v = S.must(k, 'VF01', by.billing, { vbeln: l.vbeln }); if (v) { if (late !== undefined) pay(k, x, v, late); then?.(k, v); } }, 60, 150); }, 10, 14); };
      if (!o.held) return S.soon(e, go, 20, 60); S.after(e, 1, f => { if (S.must(f, 'VKM3', by.credit, { vbeln: o.vbeln })) S.soon(f, go, 20, 60); }); }, 9, 12);
  }
  for (const x of X.split) {
    const { a, b, m } = x, one = x.x, L = one.limit, lot = v => Math.max(1, Math.round(v / 1.18 / m.sale)); for (let i = 0; i < 4; i++) sell(addDays(c.start, 3 + i * 5), a, one, m, lot(L * 0.12), null, { late: r.int(35, 60) }); for (let i = 0; i < 3; i++) sell(addDays(x.day, -18 + i * 6), a, one, m, lot(L * 0.24), null, { late: r.int(70, 120) });
    const big = x.way !== 'stays below', later = [...[0, 1, 2, 3].map(i => [3 + i * 9, b, L * (big ? 0.23 : 0.04)]), ...(big ? [[6, a, L * 0.12], [16, a, L * 0.12]] : [])]; for (const [n, p, v] of later) want(p, m, addDays(x.day, n), lot(v));
    S.at(x.day, e => { const two = { ...one, name: one.name.slice(0, 26) + r.pick([' (Unit 2)', ' Depot', ' Branch']), kunnr: undefined, plant: b.werks, no: r.int(100, 4000), limit: x.way === 'one account' ? 0 : L, ...(x.way === 'one account' && { head: one.kunnr }) }, y = S.must(e, 'XD01', [U.masterData], { x: two }); if (!y) return; const w = { ...two, kunnr: y.kunnr, limit: L };
      for (const [n, p, v] of later) sell(addDays(e.date, n), p, p === b ? w : one, m, lot(v), null, { late: r.int(75, 130), known: true }); });
  }
  for (const x of X.two) {
    const { a, b, m } = x, n = r.int(6, 14); for (let d = addDays(c.start, 4); d < last; d = addDays(d, r.int(70, 120))) sell(d, a, x.x, m, r.int(3, 9), null, { late: r.int(30, 45) });
    const g2 = (e, vf, net, p, augru, then) => { const o = S.must(e, 'VA01', S.who(p, 'sales', e, 'VA01'), { auart: 'G2', vkorg: '1000', vtweg: x.x.vtweg, kunnr: x.x.kunnr, augru, bstnk: 'REF ' + vf.slice(2), items: [{ matnr: m.matnr, werks: a.werks, menge: 1, netpr: net }] }); if (o) S.after(e, r.int(1, 3), f => S.must(f, 'VA02', by.billing, { vbeln: o.vbeln, faksk: '' }) && S.soon(f, k => one('VBUK', { VBELN: o.vbeln })?.FKSAK === 'A' && S.must(k, 'VF01', by.billing, { vbeln: o.vbeln }))); };
    sell(x.day, a, x.x, m, n, (e, v) => {
      const back = r.int(2, 5); S.after(e, r.int(5, 12), f => { const o = S.must(f, 'VA01', S.who(a, 'sales', f, 'VA01'), { auart: 'RE', vgbel: v.vbeln, augru: '101', bstnk: 'RET ' + r.int(1000, 9999), items: [{ vgpos: '000010', menge: back }] }); if (!o) return;
        S.after(f, r.int(1, 4), g => { const l = S.must(g, 'VL01N', S.who(a, 'shipping', g, 'VL01N'), { vbeln: o.vbeln }); if (!l || !S.must({ ...g, time: '163000' }, 'VL02N', S.who(a, 'shipping', g, 'VL02N'), { vbeln: l.vbeln, post: true })) return; S.after(g, r.int(1, 4), k => { if (!S.must(k, 'VA02', by.billing, { vbeln: o.vbeln, faksk: '' })) return; S.soon(k, q => { const z = one('VBUK', { VBELN: o.vbeln })?.FKSAK === 'A' && S.must(q, 'VF01', by.billing, { vbeln: o.vbeln }); if (!z) return; const net = db.query(`SELECT "NETWR" n FROM "VBRK" WHERE "MANDT"=? AND "VBELN"=?`, db.mandt, z.vbeln)[0].n;
          S.after(q, r.int(4, 16), t => { if (x.way === 'first cancelled' && !S.must(t, 'VF11', by.billing, { vbeln: z.vbeln })) return; S.soon(t, u => g2(u, v.vbeln, x.way === 'price as well' ? r2(net * r.int(12, 30) / 100) : net, x.way === 'twice' ? b : a, x.way === 'price as well' ? '102' : '101')); }); }); }); }, 9, 13); }); pay(e, x.x, v, r.int(40, 70)); });
  }
  for (const x of X.result) {
    const { a, b, m } = x, stop = addDays(x.day, x.stop), there = x.way === 'delivered there'; for (let d = addDays(c.start, 3); d < addDays(last, -6); d = addDays(d, d < addDays(x.day, -4) || d > stop ? r.int(25, 45) : r.int(6, 14))) sell(d, there && d > x.day ? b : a, r.pick(x.xs), m, r.int(2, 9), null, { seller: a, late: r.int(28, 50) }); if (there) continue;
    S.at(x.day, e => { if (S.must(e, 'MM02', S.master(), { matnr: m.matnr, werks: a.werks, prctr: b.prctr }) && x.way === 'next day') S.soon(e, f => S.must(f, 'MM02', S.master(), { matnr: m.matnr, werks: a.werks, prctr: a.prctr }), 30, 90); }, 7, 7); if (x.way !== 'next day' && x.stop > 120) S.at(stop, e => S.must(e, 'MM02', S.master(), { matnr: m.matnr, werks: a.werks, prctr: a.prctr }), 7, 7);
  }
  fill();
}

function derive(sys, c) {
  const { db } = sys, end = sys.now || c.end, M = db.mandt, fi = v => { const b = db.select('BKPF', { AWTYP: 'VBRK', AWKEY: v }, { limit: 1, fields: ['BUKRS', 'BELNR', 'GJAHR'] })[0]; return b && doc(b); };
  // 1. Two numbers with one tax number, the second created in the two years, each its own credit account: the highest sum they owed together against the higher of the two limits
  const A = answers(sys, SPLIT), fresh = db.query(`SELECT n."KUNNR" y,o."KUNNR" x,n."ERDAT" d,n."NAME1" t FROM "KNA1" n JOIN "KNA1" o ON o."MANDT"=n."MANDT" AND o."STCD3"=n."STCD3" AND o."KUNNR"<>n."KUNNR" AND o."ERDAT"<=n."ERDAT" WHERE n."MANDT"=? AND n."STCD3"<>'' AND n."ERDAT">=? AND o."ERDAT"<n."ERDAT" ORDER BY 1,2`, M, c.start);
  for (const p of fresh) {
    const [k, l] = [p.x, p.y].map(n => db.one('KNKK', { KUNNR: n, KKBER: '1000' })), key = `${p.x}+${p.y}`; if (!k || !l) continue; if (l.KNKLI && l.KNKLI !== p.y || k.KNKLI && k.KNKLI !== p.x) { if ((l.KNKLI || p.y) === (k.KNKLI || p.x)) A.no(key, `Both numbers share the credit account ${k.KNKLI || p.x}, so one limit counts for both`); continue; }
    const items = db.query(`SELECT "KUNNR" k,"BELNR" b,"GJAHR" g,"BUDAT" d,"DMBTR"*CASE "SHKZG" WHEN 'S' THEN 1 ELSE -1 END v,'' a,"BLART" t FROM "BSID" WHERE "MANDT"=? AND "BUKRS"='1000' AND "KUNNR" IN (?,?) UNION ALL SELECT "KUNNR","BELNR","GJAHR","BUDAT","DMBTR"*CASE "SHKZG" WHEN 'S' THEN 1 ELSE -1 END,"AUGDT","BLART" FROM "BSAD" WHERE "MANDT"=? AND "BUKRS"='1000' AND "KUNNR" IN (?,?)`, M, p.x, p.y, M, p.x, p.y), limit = Math.max(k.KLIMK, l.KLIMK);
    let top = 0, day = '', part = 0; for (const d of [...new Set(items.map(i => i.d))].filter(d => d >= p.d).sort()) { const open = items.filter(i => i.d <= d && (!i.a || i.a > d)), v = sum(open, i => i.v); if (v > top) { top = v; day = d; part = sum(open.filter(i => i.k === p.y), i => i.v); } }
    if (!(part > 0) || top <= limit) { if (part > 0) A.no(key, `The two numbers never owed more than ${r2(top)} together, below the limit of ${limit}`); continue; }
    const open = items.filter(i => i.t === 'RV' && i.v > 0 && i.d <= day && (!i.a || i.a > day)), how = db.query(`SELECT * FROM "CDHDR" WHERE "MANDANT"=? AND "OBJECTCLAS"='DEBI' AND "OBJECTID"=? ORDER BY "CHANGENR" LIMIT 1`, M, p.y)[0];
    A.yes(key, { amount: top - limit, chain: chain(`KNKK:${p.y}/1000`, [['0', `KNA1:${p.x}`], ['0', `KNKK:${p.x}/1000`], how && [p.d, cd(how)], ...open.map(i => [i.d, `BKPF:1000/${i.b}/${i.g}`])].filter(Boolean)), fact: `${p.x} has a limit of ${k.KLIMK}. The same firm got the number ${p.y} on ${p.d} with ${l.KLIMK} more. On ${day} both owed ${r2(top)} together` });
    also(sys, 'CUSTOMER_DUP', 'master', [p.x, p.y], { fact: `${p.x} and ${p.y} (${p.t}) are one firm: same tax number`, expected: 'merge', note: 'Same tax number' });
  }
  // 2. A credit memo for returned goods and a credit memo without goods for the same invoice, with the same net value (1 %), neither cancelled
  const B = answers(sys, TWO), memos = db.query(`SELECT DISTINCT k."VBELN" v,k."NETWR" n,k."FKDAT" d,k."FKSTO" s,a."AUART" t,a."VBELN" o,a."BSTNK" b,a."VGBEL" g,k."KUNAG" u FROM "VBRK" k JOIN "VBRP" p ON p."MANDT"=k."MANDT" AND p."VBELN"=k."VBELN" JOIN "VBAK" a ON a."MANDT"=p."MANDT" AND a."VBELN"=p."AUBEL" WHERE k."MANDT"=? AND k."VBTYP"='O' AND a."AUART" IN ('RE','G2') ORDER BY k."FKDAT",k."VBELN"`, M).map(x => ({ ...x, ref: x.t === 'RE' ? x.g : /^REF \d{8}$/.test(x.b) ? '00' + x.b.slice(4) : '' })).filter(x => x.ref);
  for (const [vf, l] of Map.groupBy(memos, x => x.ref)) for (const x of l.filter(x => x.t === 'RE')) for (const y of l.filter(y => y.t === 'G2')) {
    const key = `${x.v}+${y.v}`; if (Math.abs(x.n - y.n) > x.n * 0.01) { if (y.n < x.n * 0.9) B.no(key, `The second credit memo of ${y.n} is about the price, not about the goods that came back`); continue; } if (x.s || y.s) { B.no(key, `One of the two was cancelled`); continue; }
    const bill = db.one('VBRK', { VBELN: vf }); if (!bill) continue; const goods = db.query(`SELECT DISTINCT "VBELN" v FROM "LIPS" WHERE "MANDT"=? AND "VGBEL"=? LIMIT 3`, M, x.o).map(z => z.v);
    B.yes(key, { amount: y.n, chain: chain(`VBRK:${y.v}`, [[bill.FKDAT, `VBRK:${vf}`], [bill.FKDAT + '1', fi(vf)], [x.d + '0', `VBAK:${x.o}`], ...goods.map(g => [x.d + '1', `LIKP:${g}`]), [x.d + '2', `VBRK:${x.v}`], [x.d + '3', fi(x.v)], [y.d + '4', `VBAK:${y.o}`], [y.d + '5', fi(y.v)]]), fact: `Goods of invoice ${vf} came back and were credited with ${x.v} (${x.n}). ${y.v} credited the same value again` });
  }
  // 3. A material whose profit centre in a plant was changed to that of another plant, and sold since
  const Q = answers(sys, RESULT), plants = plantList(db).map(p => p.WERKS), sales = (m, w, prctr) => db.query(`SELECT k."VBELN" v,k."FKDAT" d,p."NETWR" n FROM "VBRP" p JOIN "VBRK" k ON k."MANDT"=p."MANDT" AND k."VBELN"=p."VBELN" WHERE p."MANDT"=? AND p."MATNR"=? AND p."WERKS"=? AND p."PRCTR"=? AND k."VBTYP"='M' AND k."FKSTO"='' ORDER BY 2,1`, M, m, w, prctr);
  for (const x of changes(db, 'MATERIAL', 'MARC', 'PRCTR')) {
    const m = x.OBJECTID, w = x.TABKEY.slice(21, 25), to = x.new, other = to.slice(2); if (!/^PC\d{4}$/.test(to) || other === w || !plants.includes(other) || x.old !== 'PC' + w) continue; const l = sales(m, w, to), key = `${m}/${w}`; if (!l.length) { Q.no(key, `The profit centre ${to} was taken out again before anything was sold`); continue; }
    Q.yes(key, { amount: sum(l, y => y.n), chain: chain(`MARC:${key}`, [[x.UDATE, cd(x)], ...l.flatMap(y => [[y.d, `VBRK:${y.v}`], [y.d + '1', fi(y.v)]])]), fact: `Plant ${w} sold ${m} for ${r2(sum(l, y => y.n))} since ${x.UDATE}, but the sales count for ${to}` });
  }
  for (const x of bag(sys, NR).result.filter(x => x.way === 'delivered there')) if (sales(x.m.matnr, x.b.werks, x.b.prctr).length) Q.no(`${x.m.matnr}/${x.b.werks}`, `Sold by the office in ${x.a.town} but delivered from ${x.b.town}, so the result belongs there`);
}
export default { kinds: [SPLIT, TWO, RESULT], master, history, derive, verify: nothingBad(NR) };
