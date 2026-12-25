// One buyer and one supplier. Every few months the buyer asks for quotations, but the other firms that are asked belong together with the winner, and their prices are always a little higher. The price goes up in small steps, while another supplier of the same material has been cheaper all the time.
import { addDays, by, chain, clock, daysIn, dmy, links, nothingBad, oldFirm, on, pad, r2, settled, stays, tenure } from './c-kit.js';
import { material, offer } from '../edges/supply.js';

const NR = '32', KIND = 'STEERED_QUOTATIONS';
// text, group, unit, price, pieces in one order, kg, HSN, type, storage place
const GOODS = [['Mounting plate 8 mm, laser cut', '01001', 'EA', 118, 900, 1.9, '73269099'], ['Rubber coupling insert 95', '01005', 'EA', 46, 2100, .2, '40169390'], ['Shaft guard sheet, painted', '01001', 'EA', 164, 640, 1.2, '73269099'], ['Wooden pallet 1100 x 1100', '01005', 'EA', 540, 210, 18, '44152000'], ['Corrugated box, five ply, 60 cm', '01005', 'EA', 38, 2600, .7, '48191010'], ['Foam insert for control box', '01005', 'EA', 22, 4200, .1, '39211310'], ['Name plate holder, aluminium', '01001', 'EA', 27, 3800, .1, '76169990'], ['Terminal box cover M80', '01001', 'EA', 71, 1500, .4, '73259930'], ['Cable gland kit PG21', '01005', 'EA', 58, 1700, .1, '39269099']];
const TRADES = ['Industries', 'Enterprises', 'Fabrication Works', 'Products', 'Trading Co', 'Sales Corporation'];

export function master(sys, c) {
  const r = sys.rng.fork('chains/32/master'), X = sys.chains.quotes = [], goods = r.shuffle(GOODS), trade = () => r.pick(TRADES), long = sys.rng.fork('chains/32/n').int(4, 6);
  const make = (kind, i) => {
    const [txt, matkl, meins, base, lot, kg, hsn] = goods[i], price = r2(base * r.int(90, 112) / 100), m = material(sys, c, r, { txt, matkl, meins, price, kg, hsn }), win = oldFirm(sys, c, r, { trade: trade() }), near = (v, how) => how === 'tel' ? { tel: v.tel } : { street: v.street, city: v.city, plz: v.plz, regio: v.regio }, how = r.shuffle(['tel', 'place']);
    // The second rival hangs on the first one, not always on the winner itself
    const free = kind === 'open', a = oldFirm(sys, c, r, { trade: trade(), ...(!free && near(win, how[0])) }), b = kind === 'contract' ? null : oldFirm(sys, c, r, { trade: trade(), ...(!free && near(r.chance(0.5) ? win : a, how[1])) }), other = kind === 'contract' ? null : oldFirm(sys, c, r, { trade: trade() });
    offer(sys, c, r, win, m, price); if (other) offer(sys, c, r, other, m, r2(price * (kind === 'open' ? 1.31 + r.next() * .1 : .95 + r.next() * .06))); X.push({ kind, m, price, lot, win, rivals: [a, b].filter(Boolean), other });
  };
  for (let i = 0; i < long; i++) make('steered', i); make('open', long); make('sister', long + 1); make('contract', long + 2);
}

export function history(h) {
  const { sys, c, U, last } = h, { db } = sys, r = h.rng, needed = ['ME41', 'ME47', 'ME49', 'ME21N'], buyers = stays(h, r.shuffle([...(U.by?.sourcing || []), ...U.buyers]), ...needed),
    seats = r.shuffle(tenure(h, 'sourcing', U.by?.sourcing || [], ...needed).filter(x => daysIn(x.from, x.to) >= 260)); /* also who takes the job over or leaves later */ if (!buyers.length || !sys.chains.quotes) return; let submi = 700; settled(h, ...seats.map(x => x.u), ...sys.chains.quotes.map((x, i) => buyers[i % buyers.length]));
  const store = () => r.pick(U.warehouse['1010']);
  // Receipt, bill and use of an order. The payment run does the rest.
  function goes(e, x, ebeln, menge) {
    h.release(e, { ebeln, bukrs: '1000' }, f => on(h, addDays(f.date, r.int(8, 24)), clock(r), g => {
      const w = h.run(g, 'MIGO', store(), { bwart: '101', budat: g.date, bldat: g.date, xblnr: 'DC' + pad(r.int(1, 99999), 5), items: [{ ebeln, ebelp: 10, matnr: x.m.matnr, werks: '1010', lgort: x.m.lgort, menge }] }); if (!w.ok) return;
      on(h, addDays(g.date, r.int(3, 10)), clock(r), k => { const i = db.one('EKPO', { EBELN: ebeln, EBELP: '00010' }), v = db.one('EKKO', { EBELN: ebeln }).LIFNR, f = [x.win, ...x.rivals, x.other].find(y => y?.lifnr === v); const z = h.run(k, 'MIRO', h.mostly(U.ap), { bukrs: '1000', lifnr: v, bldat: addDays(k.date, -r.int(0, 2)), budat: k.date, xblnr: `${f.short.slice(0, 3)}/${f.no += r.int(1, 30)}`, items: [{ ebeln, ebelp: 10, menge, wrbtr: r2(menge * i.NETPR), mwskz: i.MWSKZ, lfbnr: w.result.mblnr, lfgja: w.result.mjahr, lfpos: '0001' }] }); if (z.ok && z.result.blocked?.length) on(h, addDays(k.date, 3), clock(r), n => db.count('RBKP_BLOCKED', { BELNR: z.result.belnr, GJAHR: z.result.gjahr }) && h.run(n, 'MRBR', h.mostly(U.ap), { belnr: z.result.belnr, gjahr: z.result.gjahr })); });
      for (const part of [.3, .3, .25]) on(h, addDays(g.date, r.int(6, 60)), clock(r), k => { const n = Math.round(menge * part); if (db.one('MARD', { MATNR: x.m.matnr, WERKS: '1010', LGORT: x.m.lgort })?.LABST >= n) h.run(k, 'MIGO', store(), { bwart: '201', budat: k.date, bldat: k.date, items: [{ matnr: x.m.matnr, werks: '1010', lgort: x.m.lgort, menge: n, kostl: r.pick(['0000101200', '0000101300']) }] }); });
    }));
  }
  // One round: three requests, the prices, the comparison, the order
  function round(d, x, who, price, winner, others, factors) {
    const coll = `R${d.slice(2, 4)}${pad(++submi, 4)}`, menge = Math.round(x.lot * r.int(80, 125) / 1000) * 10 || x.lot, all = r.shuffle([winner, ...others]), rfq = new Map();
    all.forEach((v, i) => on(h, d, `1${r.int(0, 5)}${pad(r.int(0, 59), 2)}${pad(r.int(0, 59), 2)}`, e => by(h, NR, e, who, 'ME41', f => ({ lifnr: v.lifnr, submi: coll, angdt: addDays(f.date, 10), items: [{ matnr: x.m.matnr, werks: '1010', lgort: x.m.lgort, menge, eindt: addDays(f.date, 35), mwskz: 'V0' }] }), (f, a) => { rfq.set(v.lifnr, a.ebeln);
      on(h, addDays(f.date, r.int(3, 8)), clock(r, 9, 16), g => by(h, NR, g, who, 'ME47', { ebeln: a.ebeln, ihran: g.date, items: [{ ebelp: 10, netpr: r2(price * factors(v, i)) }] })); })));
    const decide = (e, tries = 25) => { if (rfq.size < all.length || db.count('EKPO', { EBELN: [...rfq.values()], NETPR: { op: '>', v: 0 } }) < all.length) { if (tries) on(h, addDays(e.date, 1), e.time, f => decide(f, tries - 1)); return; }
      by(h, NR, e, who, 'ME49', { submi: coll }, (f, z) => { const best = z.ranking[0], p = db.one('EKPO', { EBELN: best.ebeln, EBELP: '00010' }); for (const q of z.ranking.slice(1)) by(h, NR, f, who, 'ME47', { ebeln: q.ebeln, items: [{ ebelp: 10, abskz: true }] });
        by(h, NR, f, who, 'ME21N', { lifnr: best.lifnr, items: [{ matnr: x.m.matnr, werks: '1010', lgort: x.m.lgort, menge, netpr: p.NETPR, mwskz: 'V0', anfnr: best.ebeln, anfps: 10, eindt: addDays(f.date, 20) }] }, (g, o) => goes(g, x, o.ebeln, menge)); }); };
    on(h, addDays(d, r.int(11, 16)), clock(r, 11, 16), decide);
  }
  sys.chains.quotes.forEach((x, i) => {
    const seat = seats[i % seats.length] || { u: buyers[0], from: c.start, to: last }, who = x.kind === 'contract' ? buyers[i % buyers.length] : seat.u, room = daysIn(seat.from, seat.to) - 85, n = Math.min(r.int(3, 5), 1 + Math.floor(room / 64)), gap = Math.min(r.int(64, 130), Math.floor(room / (n - 1))), from = addDays(seat.from, r.int(0, Math.min(Math.max(0, room - (n - 1) * gap), 290)) + (seat.from === c.start ? 12 : 0)); let price = r2(x.price * (1.01 + r.next() * .02));
    if (x.kind === 'contract') return contract(x, who, addDays(c.start, r.int(20, 60)));
    for (let k = 0; k < n; k++) { const d = addDays(from, k * gap + r.int(-9, 9)); if (addDays(d, 60) > last) break; const p = price, rank = r.shuffle([1.012 + r.next() * .02, 1.03 + r.next() * .03]);
      if (x.kind === 'sister') round(d, x, who, p, x.other, x.rivals, v => v === x.other ? .97 : 1.05 + rank[+(v === x.rivals[0])] - 1); else round(d, x, who, p, x.win, x.rivals, v => v === x.win ? 1 : rank[+(v === x.rivals[0])]);
      price = r2(price * (1.035 + r.next() * .035)); }
  });
  // The only maker of a part, with a contract. The price goes up once a year, in the contract, and the orders follow it.
  function contract(x, who, d) {
    on(h, d, clock(r, 10, 15), e => by(h, NR, e, who, 'ME31K', f => ({ lifnr: x.win.lifnr, bukrs: '1000', kdatb: f.date, kdate: '20271231', items: [{ matnr: x.m.matnr, werks: '1010', lgort: x.m.lgort, menge: x.lot * 9, netpr: x.price, mwskz: 'V0' }] }), (f, k) => h.release(f, { ebeln: k.ebeln, bukrs: '1000' }, g => {
      for (const [days, up] of [[230, 1.05], [470, 1.1]]) on(h, addDays(g.date, days), clock(r, 10, 15), y => by(h, NR, y, who, 'ME32K', { ebeln: k.ebeln, items: [{ ebelp: 10, netpr: r2(x.price * up) }] }));
      for (let i = 0; i < 5; i++) on(h, addDays(g.date, 12 + i * r.int(95, 115)), clock(r, 9, 16), y => { const menge = Math.round(x.lot * r.int(8, 12) / 10), p = db.one('EKPO', { EBELN: k.ebeln, EBELP: '00010' }).NETPR; if (db.one('EKKO', { EBELN: k.ebeln }).FRGRL) return; by(h, NR, y, who, 'ME21N', { lifnr: x.win.lifnr, items: [{ matnr: x.m.matnr, werks: '1010', lgort: x.m.lgort, menge, netpr: p, konnr: k.ebeln, ktpnr: 10, mwskz: 'V0', eindt: addDays(y.date, 18) }] }, (z, o) => goes(z, x, o.ebeln, menge)); });
    }, { quick: true })));
  }
}

export function derive(sys) {
  const { db } = sys, T = sys.truth, L = links(db), kin = new Map(), linked = (a, b) => { if (!kin.has(a)) { const s = new Set([a]); for (const x of s) if (s.size < 40) for (const y of L.near(x)) s.add(y.lifnr); kin.set(a, s); } return kin.get(a).has(b); }, name = l => db.one('LFA1', { LIFNR: l }).NAME1;
  const quotes = db.query(`SELECT k.EBELN e, k.SUBMI s, k.LIFNR v, k.ERNAM u, p.MATNR m, p.NETPR p, k.BEDAT d FROM EKKO k JOIN EKPO p ON p.MANDT=k.MANDT AND p.EBELN=k.EBELN WHERE k.BSTYP='A' AND k.SUBMI<>'' AND p.MATNR<>'' ORDER BY k.BEDAT, k.EBELN`), byQuote = new Map(quotes.map(q => [q.e, q])), rounds = Map.groupBy(quotes, q => q.s);
  const orders = db.query(`SELECT p.EBELN e, p.ANFNR q, p.NETPR p, p.PEINH h, p.MENGE m, k.BEDAT d, k.ERNAM u FROM EKPO p JOIN EKKO k ON k.MANDT=p.MANDT AND k.EBELN=p.EBELN WHERE p.ANFNR<>'' AND k.BSTYP='F' AND p.LOEKZ='' ORDER BY k.BEDAT, p.EBELN`).filter(o => byQuote.has(o.q));
  for (const [key, l] of Map.groupBy(orders, o => { const q = byQuote.get(o.q); return `${q.v}/${q.u}/${q.m}`; })) {
    if (l.length < 3) continue; const [v, u, m] = key.split('/'), sets = l.map(o => rounds.get(byQuote.get(o.q).s)), rivals = [...new Set(sets.flat().map(q => q.v))].filter(x => x !== v), rising = l.every((o, i) => !i || o.p / o.h > l[i - 1].p / l[i - 1].h), together = rivals.length > 0 && rivals.every(x => linked(v, x)) && sets.every(s => s.length > 1);
    const others = db.query(`SELECT a.INFNR i, a.LIFNR v, e.NETPR/CASE e.PEINH WHEN 0 THEN 1 ELSE e.PEINH END p FROM EINA a JOIN EINE e ON e.MANDT=a.MANDT AND e.INFNR=a.INFNR WHERE a.MATNR=? AND a.LOEKZ='' AND e.LOEKZ='' ORDER BY 3`, m).filter(x => !linked(v, x.v)), best = others[0], end = l.at(-1).p / l.at(-1).h, amount = best ? r2(l.reduce((s, o) => s + Math.max(0, o.p / o.h - best.p) * o.m, 0)) : 0;
    if (!rising || !together || !best || best.p > end * .95) { T.push({ kind: KIND + '_DECOY', sub: 'transactions', key: `${v}/${u}`, objects: [v, u, m], fact: `${name(v)} won ${l.length} rounds of quotations for ${m}${rising ? ' at rising prices' : ''}, but ${!together ? 'the firms that were asked have nothing to do with each other' : 'nobody else was cheaper'}`, expected: 'no finding' }); continue; }
    if (T.some(t => t.kind === KIND && t.key === `${v}/${u}`)) continue;
    const bills = db.query(`SELECT DISTINCT b.BELNR b, b.GJAHR g FROM EKBE b WHERE b.MANDT='800' AND b.EBELN IN (${l.map(() => '?').join()}) AND b.VGABE='2' ORDER BY b.GJAHR, b.BELNR`, ...l.map(o => o.e));
    T.push({ kind: KIND, sub: 'transactions', key: `${v}/${u}`, objects: [v, u, m, ...rivals], amount, chain: chain([`LFA1:${v}`, ...rivals.map(x => `LFA1:${x}`), `EINA:${best.i}`, ...l.flatMap((o, i) => [...sets[i].map(q => `EKKO:${q.e}`), `EKKO:${o.e}`]), ...bills.map(b => `RBKP:${b.b}/${b.g}`)]),
      fact: `${u} asked for quotations ${l.length} times from ${dmy(l[0].d)} to ${dmy(l.at(-1).d)}, and ${name(v)} won each time. The rivals (${rivals.map(name).join(', ')}) share telephone or address with it. The price went from ${l[0].p} to ${l.at(-1).p}, while ${name(best.v)} offers ${r2(best.p)}`, expected: 'investigate the buyer and the supplier' });
  }
  // Sister firms that were asked and lost, and a price that rises by contract
  for (const [s, l] of rounds) { const o = orders.find(x => byQuote.get(x.q).s === s); if (!o) continue; const w = byQuote.get(o.q), lost = l.filter(q => q.v !== w.v), pair = lost.find((a, i) => lost.slice(i + 1).some(b => linked(a.v, b.v))); if (!pair || linked(w.v, pair.v)) continue; const key = `${pair.v}/${pair.u}`; if (!T.some(t => t.kind.startsWith(KIND) && t.key === key)) T.push({ kind: KIND + '_DECOY', sub: 'transactions', key, objects: [pair.v, w.v], fact: `Two sister firms were asked, but ${name(w.v)}, which has nothing to do with them, was cheaper and got the order`, expected: 'no finding' }); }
  for (const x of db.query(`SELECT p.KONNR k, k.LIFNR v, k.ERNAM u, COUNT(DISTINCT p.NETPR) n FROM EKPO p JOIN EKKO k ON k.MANDT=p.MANDT AND k.EBELN=p.EBELN WHERE p.KONNR<>'' AND k.BSTYP='F' GROUP BY 1,2,3 HAVING COUNT(DISTINCT p.NETPR)>1 ORDER BY 1 LIMIT 3`)) if (!T.some(t => t.kind.startsWith(KIND) && t.key === `${x.v}/${x.u}`)) T.push({ kind: KIND + '_DECOY', sub: 'transactions', key: `${x.v}/${x.u}`, objects: [x.v, x.k], fact: `The price rose, but by contract ${x.k}, and nobody else makes the part`, expected: 'no finding' });
}
export default { needs: ['logistics', 'edges'], kinds: [KIND], master, history, derive, verify: nothingBad(NR), tables: ['EKKO', 'EKPO', 'EINA', 'EINE'] };
