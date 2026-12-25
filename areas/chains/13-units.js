// Topic 13: how many pieces are in a carton is wrong, in the material master or in the info record. Ordered in cartons, received in pieces that are not there or not in the books, valued at a price that is far off, and every later issue charges the wrong amount.
import { addDays, bagOf, day, daysBetween, line, plantOf, r2, r3, reader, spread, tables, works, ASSEMBLY, LINE, PAINT, PLANT, SHOP } from './factory-kit.js';

/* text, unit, price of one unit, pack [unit, contents], wrong contents, cartons in one order.
   where: marm (material master) or info. by: carton (price for the carton) or piece (ordered in cartons, paid by the piece, so the bill doesn't fit the order). use: 'centre' or the product that needs it */
const GOODS = [
  { txt: 'Blind rivet 4.8 x 12 aluminium', meins: 'EA', price: 1.9, per: ['KAR', 1000], wrong: 100, k: 14, where: 'marm', by: 'carton' },
  { txt: 'Sealing washer 10 mm copper', meins: 'EA', price: 7.4, per: ['KAR', 500], wrong: 50, k: 8, where: 'marm', by: 'piece' },
  { txt: 'Wire marker sleeve yellow', meins: 'EA', price: 3.2, per: ['KAR', 200], wrong: 2000, k: 24, where: 'marm', by: 'carton' },
  { txt: 'Heat shrink tube 9 mm black', meins: 'M', price: 21, per: ['ROL', 100], wrong: 10, k: 9, where: 'marm', by: 'carton' },
  { txt: 'Cable lug 16 mm tinned', meins: 'EA', price: 11.5, per: ['KAR', 100], wrong: 1000, k: 15, where: 'marm', by: 'piece' },
  { txt: 'Cable gland washer M25', meins: 'EA', price: 5.6, per: ['KAR', 400], wrong: 40, k: 11, where: 'marm', by: 'carton' },
  { txt: 'Spiral wrap 12 mm clear', meins: 'M', price: 17, per: ['ROL', 50], wrong: 500, k: 12, where: 'marm', by: 'carton' },
  { txt: 'Spring washer M10 A2', meins: 'EA', price: 2.6, per: ['KAR', 1000], wrong: 100, k: 10, where: 'info', by: 'carton' },
  { txt: 'Thread seal tape 12 mm', meins: 'EA', price: 24, per: ['KAR', 250], wrong: 25, k: 4, where: 'info', by: 'carton' },
  { txt: 'Terminal block 4 mm grey', meins: 'EA', price: 18.5, per: ['KAR', 100], wrong: 1000, k: 9, where: 'info', by: 'carton' },
  { txt: 'Braided sleeve 12 mm', meins: 'M', price: 34, per: ['ROL', 50], wrong: 5, k: 14, where: 'info', by: 'carton' },
  { txt: 'Dowel pin 6 x 24 hardened', meins: 'EA', price: 4.8, per: ['KAR', 400], wrong: 4, k: 9, where: 'info', by: 'carton' },
  { txt: 'Fuse link 10 x 38 mm 16 A', meins: 'EA', price: 27, per: ['KAR', 100], wrong: 10, k: 6, where: 'info', by: 'carton' },
  { txt: 'Woven tape 25 mm glass', meins: 'M', price: 9.5, per: ['ROL', 100], wrong: 1000, k: 16, where: 'info', by: 'carton' },
];
// The pack really changed, or the slip was seen in time
const FINE = [
  { txt: 'Cable tie 200 mm natural', meins: 'EA', price: 1.6, per: ['KAR', 1000], wrong: 200, k: 30, where: 'marm', by: 'carton', way: 'pack' },
  { txt: 'Hexagon nut M8 brass', meins: 'EA', price: 6.8, per: ['KAR', 500], wrong: 100, k: 24, where: 'info', by: 'carton', way: 'pack' },
  { txt: 'Edge protection profile 9 mm', meins: 'M', price: 28, per: ['ROL', 25], wrong: 100, k: 5, where: 'info', by: 'carton', way: 'pack' },
  { txt: 'Split pin 3 x 40 zinc', meins: 'EA', price: 1.4, per: ['KAR', 1000], wrong: 10, k: 10, where: 'marm', by: 'carton', way: 'caught' },
  { txt: 'Nylon washer 8 mm white', meins: 'EA', price: 2.2, per: ['KAR', 500], wrong: 5000, k: 12, where: 'info', by: 'carton', way: 'caught' },
];
const PRODUCTS = [['Terminal box TB-4 wired', 3], ['Float chamber FC-2', 4], ['Panel frame PF-6', 9], ['Junction set JS-3', 2]];
const slug = u => u === 'ROL' ? 'roll' : 'carton';

function master(sys, c) {
  const r = sys.rng.fork('chains/13/master'), K = plantOf(sys, c, r), X = bagOf(sys, 13), v = [K.vendor('Fixings'), K.vendor('Electricals'), K.vendor('Small Parts')], body = K.vendor('Housings'); line(sys);
  const pick = w => r.shuffle(GOODS.filter(g => g.where === w)).slice(0, r.int(3, 7)); X.stories = [...pick('marm'), ...pick('info')].map(g => ({ ...g, way: 'slip' })).concat(FINE.map(g => ({ ...g })));
  const first = [X.stories[0], X.stories.find(s => s.where === 'info'), X.stories.find(s => s.where === 'marm' && s.way === 'caught')], maker = r.shuffle(X.stories.filter(s => s.way === 'slip' && !first.includes(s) && s.meins === 'EA')).slice(0, 3);
  X.stories.forEach((s, i) => {
    const [unit, n] = s.per, need = s.k * n, m = s.m = K.buy(null, { txt: s.txt, meins: s.meins, price: s.price, units: [[unit, n]], kg: .01, open: 0 }), one = v[i % 3]; s.v = m.seller = one; m.pack = n; m.open = Math.min(need * .25, 20000 / s.price); s.first = first.includes(s);
    m.infnr = K.offer(one, m, s.where === 'info' ? r2(m.price * n) : m.price, s.where === 'info' ? { meins: unit, umrez: n } : undefined);
    if (maker.includes(s)) { const [txt, kg] = PRODUCTS[maker.indexOf(s)], lot = 12, q = Math.max(1, Math.round(need * .11 / lot)); s.p = K.product({ txt, kg, lot, early: 0, parts: [[K.buy(body, { txt: 'Housing for ' + txt.split(' ').slice(0, 3).join(' '), price: r.int(420, 980), meins: 'EA', kg }), 1], [m, q]], ops: [['ASSY-01', 'Assemble', 10, 1, 12], ['PACK-01', 'Pack', 5, .5, 3]], gain: 1.45 }); }
  }); X.buyers = [K.customer(), K.customer()]; X.K = K;
}
const opening = sys => bagOf(sys, 13).K?.opening('Stock small parts');

function history(h) {
  const { sys, rng: r, U } = h, { db } = sys, X = bagOf(sys, 13), W = works(h, r), { at, ok, by } = W, late = r.shuffle(X.stories.filter(s => !s.first)), when = spread(h, r, late.length + 1, 0, 170).slice(1), master = () => r.pick(by.master?.length ? by.master : U.masterData), buyer = v => U.buyers[+v.lifnr % U.buyers.length], ap = v => U.ap[+v.lifnr % U.ap.length];
  X.stories.filter(s => s.first).forEach((s, i) => { s.day = day(h, 8 + i * 4); }); late.forEach((s, i) => { s.day = when[i]; });
  for (const s of X.stories) {
    const { m, v, day: T, way } = s, [unit, N] = s.per, fair = m.price, whole = s.meins === 'EA'; let pack = N; // pack: what is really in the carton
    const set = (e, n, more = {}) => s.where === 'marm' ? ok(e, 'MM02', master(), { matnr: m.matnr, units: [{ meinh: unit, umrez: n }] }) : ok(e, 'ME12', buyer(v), { lifnr: v.lifnr, matnr: m.matnr, werks: PLANT, umrez: n, ...more });
    // One purchase in cartons. The supplier delivers and bills what is really in them
    const buy = (d, k, then) => at(d, e => {
      const count = pack, price = s.by === 'piece' ? { bprme: s.meins, netpr: r2(fair) } : { netpr: r2(fair * count) }; W.order(e, v, [{ m, menge: k, meins: unit, ...price }], (f, o) => at(addDays(f.date, r.int(4, 7)), g => {
        const got = W.receive(g, o); if (!got) return; m.shelf = r3(m.shelf + k * count); then?.(g, o); at(addDays(g.date, r.int(2, 6)), b => { const x = ok(b, 'MIRO', ap(v), { bukrs: '1000', lifnr: v.lifnr, bldat: g.date, budat: b.date, xblnr: `${v.short.slice(0, 3)}/${v.no += r.int(1, 7)}`, items: [{ ebeln: o.ebeln, ebelp: '00010', menge: k, wrbtr: r2(k * count * r2(fair)), mwskz: v.mwskz, lfbnr: got.mblnr, lfgja: got.mjahr, lfpos: '0001' }] }); if (x?.blocked?.length) at(addDays(b.date, r.int(3, 9)), y => ok(y, 'MRBR', ap(v), { belnr: x.belnr, gjahr: x.gjahr })); });
      }), 5); }, 9, 13);
    // What is taken every week. When the books or the shelf have too little, the line store is counted
    let counting = 0, off = false; const kostl = [SHOP, ASSEMBLY, PAINT][+m.matnr % 3], shelf = () => m.shelf, check = d => { if (counting) return; counting = 1; W.count(d, [m], shelf, e => { counting = 0; if (off && !s.right) { s.right = true; at(addDays(e.date, r.int(2, 9)), f => { set(f, N); off = false; if (r.chance(.7)) at(f.date, g => ok(g, 'MR21', by.stock[0], { werks: PLANT, date: g.date, items: [{ matnr: m.matnr, price: r2(fair) }] }), 16, 17); }); } }); };
    const book = () => db.one('MARD', { MATNR: m.matnr, WERKS: PLANT, LGORT: LINE }).LABST, week = s.k * N / 13, take = d => at(d, e => { const n = whole ? Math.max(1, Math.round(week * r.int(70, 125) / 100)) : r3(Math.round(week * r.int(70, 125) / 10) / 10); if (m.shelf < n || book() < n) { if (Math.abs(m.shelf - book()) > n) check(addDays(e.date, 1)); return; } if (W.use(e, m, n, kostl)) m.shelf = r3(m.shelf - n); }, 8, 16);
    const from = s.first ? addDays(T, -5) : addDays(T, -48); for (let d = from, i = 0; i < (s.first ? 19 : 27); i++, d = addDays(d, r.int(6, 8))) if (!s.p || i % 2) take(d);
    if (!s.first) buy(addDays(T, -40), Math.max(1, Math.round(s.k * .5)));
    if (way === 'slip') { at(T, e => { if (set(e, s.wrong)) off = true; }, 9, 16); buy(addDays(T, r.int(2, 6)), s.k, e => { if (s.first || r.chance(.4)) at(addDays(e.date, r.int(28, 40)), f => off && check(f.date)); }); buy(addDays(T, r.int(105, 120)), Math.max(1, Math.round(s.k * .6))); at(addDays(T, 140), f => off && check(f.date)); /* somebody counts it at the latest then */ }
    if (way === 'caught') { at(T, e => set(e, s.wrong) && at(addDays(e.date, 1), f => set(f, N), 9, 11), 14, 17); buy(addDays(T, r.int(4, 8)), s.k); }
    if (way === 'pack') { at(T, e => { pack = s.wrong; set(e, s.wrong, { netpr: r2(fair * s.wrong) }); }, 9, 16); buy(addDays(T, r.int(2, 6)), Math.max(1, Math.round(s.k * N / s.wrong))); buy(addDays(T, r.int(70, 90)), Math.max(1, Math.round(s.k * N / s.wrong * .6))); at(addDays(T, r.int(45, 60)), e => check(e.date)); }
    if (s.p) for (let i = -1; i < 6; i++) W.lot(addDays(T, 4 + i * r.int(17, 21)), s.p, s.p.lot, { then: (e, o) => { let left = o.n; while (left > 0) { const n = Math.min(left, r.int(3, 6)); left -= n; at(addDays(e.date, r.int(1, 20)), f => W.sell(f, r.pick(X.buyers), s.p, n)); } } });
  }
}

/* A factor changed three times or more, goods were received with it, and the issues since then were valued at more than 1.8 times or less than 0.55 times the price before the receipt */
function derive(sys) {
  const R = reader(sys), { db, q } = R, all = [...R.changes('MATERIAL', 'MARM', 'UMREZ').map(c => ({ ...c, kind: 'MARM_FACTOR_WRONG', matnr: c.id, unit: c.key.slice(21).trim() })), ...R.changes('INFOSATZ', 'EINA', 'UMREZ').map(c => { const a = db.one('EINA', { INFNR: c.id }); return { ...c, kind: 'INFO_FACTOR_WRONG', matnr: a.MATNR, unit: a.MEINS, infnr: a.INFNR }; })], seen = new Set();
  for (const c of all) {
    const f = c.now / c.old, key = c.infnr || `${c.matnr}/${c.unit}`, info = !!c.infnr, tab = info ? 'INFOSATZ' : 'MATERIAL'; if (!(f <= 1 / 3 || f >= 3) || seen.has(key)) continue; const back = all.find(x => x.kind === c.kind && x.id === c.id && x.key === c.key && x.nr > c.nr && Math.abs(x.now / c.old - 1) < .1), till = back?.day || '99991231'; seen.add(key);
    const orders = q(`SELECT p."EBELN" b,p."EBELP" i,k."BEDAT" d,p."INFNR" n FROM "EKPO" p JOIN "EKKO" k ON k."MANDT"=p."MANDT" AND k."EBELN"=p."EBELN" WHERE p."MANDT"='800' AND p."MATNR"=? AND p."MEINS"=? AND p."UMREZ"/p."UMREN"=? AND p."LOEKZ"='' AND k."BEDAT">=? AND k."BEDAT"<=? ORDER BY 3,1`, c.matnr, c.unit, c.now, c.day, till).filter(o => !info || o.n === c.infnr);
    if (!orders.length) { if (back) R.decoy(c.kind, 'master', key, `Typed on ${c.day} and put right on ${till}, before anything was ordered`); continue; }
    const moves = q(`SELECT "MBLNR" m,"MJAHR" y,"BUDAT_MKPF" d,"BWART" w,"MENGE" n,"DMBTR" v,"EBELN" b,"LBKUM" had,"SALK3" worth,"AUFNR" a FROM "MSEG" WHERE "MANDT"='800' AND "MATNR"=? AND "WERKS"='1010' ORDER BY "CPUDT_MKPF","CPUTM_MKPF","MBLNR"`, c.matnr), got = moves.findIndex(x => x.w === '101' && orders.some(o => o.b === x.b)), g = moves[got]; if (!g || !(g.had > 0)) continue;
    const fair = g.worth / g.had, taken = moves.slice(got + 1).filter(x => x.w === '201' || x.w === '261'), wrong = taken.filter(x => { const z = x.v / x.n / fair; return f < 1 ? z > 1.8 : z < .55; }), name = c.matnr.replace(/^0+/, '');
    if (!wrong.length) { if (taken.length > 1) R.decoy(c.kind, 'master', key, `The ${slug(c.unit)} of ${name} holds ${c.now} instead of ${c.old} since ${c.day}: its price changed with it, and one piece costs what it did before`); continue; }
    const last = wrong.at(-1).d, steps = [[g.d, `EKKO:${g.b}`], [g.d, `MKPF:${g.m}/${g.y}`], [g.d, R.books('MKPF', g.m + g.y)?.step]]; for (const x of q(`SELECT DISTINCT k."BELNR" b,k."GJAHR" y,k."BUDAT" d FROM "RSEG" s JOIN "RBKP" k ON k."MANDT"=s."MANDT" AND k."BELNR"=s."BELNR" AND k."GJAHR"=s."GJAHR" WHERE s."MANDT"='800' AND s."LFBNR"=? AND s."EBELN"=?`, g.m, g.b)) steps.push([x.d, `RBKP:${x.b}/${x.y}`], [x.d, R.books('RMRP', x.b + x.y)?.step]);
    for (const x of wrong.slice(0, 9)) steps.push([x.d, `MKPF:${x.m}/${x.y}`], x.a && [x.d, `AFKO:${x.a}`]); for (const x of R.counts(c.matnr).filter(x => x.day >= g.d && x.day <= (back ? till : '99991231') && x.counted !== x.book)) steps.push([x.day, x.step], [x.bd, x.mat], [x.bd, x.fi]); if (back) steps.push([back.day, `CDHDR:${tab}/${c.id}/${back.nr}`]);
    for (const x of R.changes('MATERIAL', 'MBEW', 'VERPR').filter(x => x.id === c.matnr && x.day >= g.d).slice(0, 1)) steps.push([x.day, `CDHDR:MATERIAL/${x.id}/${x.nr}`]); const made = new Set(wrong.map(x => x.a).filter(Boolean)); for (const a of made) for (const x of R.settled(a).slice(0, 1)) steps.push([x.day, x.step]);
    const amount = wrong.reduce((a, x) => a + Math.abs(x.v - x.n * fair), 0); R.push(c.kind, 'master', key, [`CDHDR:${tab}/${c.id}/${c.nr}`, info ? `EINA:${c.infnr}` : `MARM:${c.matnr}/${c.unit}`, ...steps.filter(x => x && x[1]).sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0).map(x => x[1])], amount, `The ${slug(c.unit)} of ${name} held ${c.old} and was set to ${c.now} on ${c.day}. After the receipt of ${g.d} one unit was issued at about ${r2(wrong[0].v / wrong[0].n)} instead of ${r2(fair)}, until ${last}`, 'EKPO-UMREZ, MSEG-SALK3, MSEG-LBKUM');
  }
}

export default {
  needs: ['production', 'logistics', 'office'], kinds: ['MARM_FACTOR_WRONG', 'INFO_FACTOR_WRONG'], master, opening, history, derive, tables,
  verify(sys, c, assert) {
    const X = bagOf(sys, 13); if (daysBetween(c.start, sys.now) < 700 || !sys.truth.length) return; const found = new Set(sys.truth.filter(t => /^(MARM|INFO)_FACTOR_WRONG$/.test(t.kind)).map(t => t.key));
    assert.deepEqual(X.stories.filter(s => (s.way === 'slip') !== found.has(s.where === 'info' ? s.m.infnr : `${s.m.matnr}/${s.per[0]}`)).map(s => `${s.txt} ${s.way} ${s.day}`), [], 'every wrong factor is found by its definition, and no right one');
    // What an info record says must be right in the end: a wrong one that stays is an answer of another kind
    for (const s of X.stories) if (s.where === 'info') assert.equal(sys.db.one('EINA', { INFNR: s.m.infnr }).UMREZ, s.way === 'pack' ? s.wrong : s.per[1], s.txt);
  },
};
