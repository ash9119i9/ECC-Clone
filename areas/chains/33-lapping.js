/* Lapping. The money of one customer never reaches the books. When the next customer pays, that money closes the gap, and now the next customer has one, and so on. The gap wanders from customer to customer for weeks, until the same user makes it go away with a credit note or a write-off.
   Every single posting looks like a normal receipt. Only the name in the text of the bank line, the two customers, the dates and the user together show it. */
import { addDays, bad, by, chain, clock, dmy, doc, firmName, nothingBad, on, pad, r2, settled, stays, there } from './c-kit.js';
import { customer } from '../edges/trade.js';

const NR = '33', KIND = 'PAYMENT_LAPPING', B = '1000';
const TRADES = ['Agencies', 'Engineering Stores', 'Pump House', 'Hardware Mart', 'Borewell Services', 'Water Systems', 'Irrigation', 'Machinery Mart', 'Traders', 'Mill Stores'];
const JOBS = ['Yearly service visit', 'Pump overhaul on site', 'Motor rewinding', 'Alignment and balancing', 'Seal replacement'];

export function master(sys, c) {
  // The bank line gives only the first 20 letters of the payer, so no other customer may begin like that
  const short = n => n.toUpperCase().replace(/[^A-Z0-9 ]/g, '').slice(0, 20).trim(), others = new Set(sys.db.select('KNA1', {}, { fields: ['NAME1'] }).map(k => short(k.NAME1)));
  const r = sys.rng.fork('chains/33/master'), title = () => { let n; do n = firmName(sys, r, r.pick(TRADES)); while (others.has(short(n))); return n; }, one = (x = {}) => customer(sys, c, r, { name: title(), limit: 2500000, zterm: r.pick(['C030', 'C030', 'C060']), ...x }), X = sys.chains.lapping = {};
  // Small and large customers in every company: a gap needs a larger payment to be closed
  X.pool = Array.from({ length: r.int(12, 14) }, () => one()).map((x, i, l) => ({ ...x, size: Math.round(28 + (i + r.next()) * 162 / l.length) * 1000 }));
  // One owner with three firms. The first one pays for all, and the master records say so.
  const head = one(); X.family = [head, one(), one()].map(x => ({ ...x, size: r.int(30, 120) * 1000 }));
  for (const x of X.family) { sys.db.update('KNA1', { KUNNR: x.kunnr }, { KONZS: 'G' + head.kunnr.slice(-5) }); if (x !== X.family[0]) sys.db.update('KNA1', { KUNNR: x.kunnr }, { KNRZA: head.kunnr }); }
}

export function history(h) {
  const { sys, U, c, last } = h, { db } = sys, r = h.rng, X = sys.chains.lapping, ar = U.by?.ar || []; if (!X || !ar.length) return; let inv = r.int(200, 700);
  const hands = r.shuffle(stays(h, ar, 'F-28', 'F-27', 'F-30', 'F-32')); if (!hands.length) return bad(sys, `${NR}: nobody in receivables stays`); settled(h, ...hands, U.accountant);
  const cashier = d => r.pick([ar.filter(u => there(h, u, d)), ar].find(l => l.length)); // whoever is at work
  const days = Math.round((Date.UTC(+last.slice(0, 4), +last.slice(4, 6) - 1, +last.slice(6)) - Date.UTC(+c.start.slice(0, 4), +c.start.slice(4, 6) - 1, +c.start.slice(6))) / 864e5), utr = () => r.pick(['N', 'P', 'R']) + pad(r.int(1, 999), 3) + pad(r.int(1, 99999999), 8), payer = x => 'NEFT ' + x.name.slice(0, 20).trim(), open = i => db.one('BSID', { BUKRS: B, BELNR: i.belnr, GJAHR: i.gjahr, BUZEI: '001' }), ref = i => ({ belnr: i.belnr, gjahr: i.gjahr, buzei: '001' });
  const n = r.int(4, 5), cases = Array.from({ length: n }, (_, i) => ({ who: hands[i % hands.length], from: addDays(c.start, 60 + Math.round(i * (days - 190) / n) + r.int(0, 20)), moves: r.int(3, 6), end: r.pick(['credit', 'credit', 'off']), hole: null, steps: 0 }));
  const now = d => cases.find(k => !k.done && k.from <= d);

  // What a customer has paid is booked: one receipt for the money of x, on the account of the customer in i
  const receipt = (e, who, i, amount, x, u, got, partial, then) => by(h, NR, e, who, 'F-28', f => ({ bukrs: B, kunnr: i.x.kunnr, budat: f.date, bldat: got, amount, xblnr: u, text: payer(x), items: [{ ...ref(i), ...(partial && { partial: amount }) }] }), then);
  function arrives(e, i) {
    const o = open(i), k = now(e.date), u = utr(), got = e.date; if (!o) return;
    if (!k) return receipt(e, cashier(e.date), i, o.WRBTR, i.x, u, got);
    // The first one: nothing is booked at all
    if (!k.hole) { if (o.WRBTR < 25000 || o.WRBTR > 130000) return receipt(e, k.who, i, o.WRBTR, i.x, u, got); k.hole = { i, amount: o.WRBTR }; k.first = e.date; return; }
    if (k.busy || k.hole.i.x === i.x || o.WRBTR < k.hole.amount * 1.08) return receipt(e, k.who, i, o.WRBTR, i.x, u, got);
    k.busy = true; const { hole } = k, rest = r2(o.WRBTR - hole.amount);
    on(h, addDays(e.date, r.int(2, 7)), clock(r, 10, 17), f => { const p = db.query("SELECT COALESCE(SUM(WRBTR),0) s FROM BSID WHERE BUKRS=? AND KUNNR=? AND REBZG=? AND REBZJ=? AND SHKZG='H'", B, hole.i.x.kunnr, hole.i.belnr, hole.i.gjahr)[0].s;
      const next = g => receipt(g, k.who, i, rest, i.x, u, got, true, () => { k.hole = { i, amount: hole.amount }; if (++k.steps < k.moves) k.busy = false; else on(h, addDays(g.date, r.int(6, 16)), clock(r, 11, 17), z => finish(z, k)); });
      // The gap of the last customer is closed: its invoice, the part that is booked already, and this money
      by(h, NR, f, k.who, 'F-28', g => ({ bukrs: B, kunnr: hole.i.x.kunnr, budat: g.date, bldat: got, amount: hole.amount, xblnr: u, text: payer(i.x), items: [ref(hole.i), ...(p ? parts(hole.i) : [])] }), next); });
  }
  const parts = i => db.query("SELECT BELNR, GJAHR, BUZEI FROM BSID WHERE BUKRS=? AND KUNNR=? AND REBZG=? AND REBZJ=? AND SHKZG='H' ORDER BY BELNR", B, i.x.kunnr, i.belnr, i.gjahr).map(y => ({ belnr: y.BELNR, gjahr: y.GJAHR, buzei: y.BUZEI }));
  function finish(e, k) {
    k.done = true; const { i, amount } = k.hole, all = () => [ref(i), ...parts(i)], base = { bukrs: B, kunnr: i.x.kunnr };
    if (k.end === 'off') return by(h, NR, e, k.who, 'F-30', f => ({ ...base, budat: f.date, hkont: '0000209100', text: r.pick(['Small balance cleared', 'Old difference', 'Not recoverable']), items: all() }));
    by(h, NR, e, k.who, 'F-27', f => ({ ...base, bldat: f.date, budat: f.date, xblnr: 'CR ' + r.int(100, 999), sgtxt: r.pick(['Rate difference', 'Service not complete', 'Discount agreed']), items: [{ hkont: '0000804000', wrbtr: amount, mwskz: 'A0' }] }), (f, m) => by(h, NR, f, k.who, 'F-32', g => ({ ...base, budat: g.date, items: [...all(), { belnr: m.belnr, gjahr: m.gjahr, buzei: '001' }] })));
  }
  const bill = (e, x, then) => { const y = h.run(e, 'F-22', r.pick(ar), { bukrs: B, kunnr: x.kunnr, bldat: e.date, budat: e.date, xblnr: `SV${e.date.slice(2, 4)}${pad(++inv, 5)}`, sgtxt: r.pick(JOBS), items: [{ hkont: '0000804000', wrbtr: Math.round(x.size * r.int(80, 125) / 1000) * 10, mwskz: 'A1' }] }); if (!y.ok) return bad(sys, `${NR} F-22 ${e.date}: ${y.message}`); then({ belnr: y.result.belnr, gjahr: y.result.gjahr, x }); };
  const pays = x => (x.zterm === 'C060' ? 58 : 29) + r.int(-3, 14);
  for (const x of X.pool) for (let d = addDays(c.start, r.int(3, 40)); d <= last; d = addDays(d, r.int(34, 56))) on(h, d, clock(r, 9, 16), e => bill(e, x, i => on(h, addDays(e.date, pays(x)), clock(r, 10, 16), f => arrives(f, i))));
  // The family: the head pays the bills of its sister firms
  for (const x of X.family) for (let d = addDays(c.start, r.int(3, 40)); d <= last; d = addDays(d, r.int(75, 110))) on(h, d, clock(r, 9, 16), e => bill(e, x, i => on(h, addDays(e.date, pays(x)), clock(r, 10, 16), f => { const o = open(i); if (o) receipt(f, cashier(f.date), i, o.WRBTR, X.family[0], utr(), f.date); })));
  // Booked on the wrong customer, seen after a few days, taken back and booked again
  for (let j = 0; j < 3; j++) {
    const [a, b] = r.shuffle([...X.pool]), who = r.pick(hands), from = addDays(c.start, r.int(40, days - 60)); on(h, from, clock(r, 9, 12), e => bill(e, b, i => bill(e, a, k => on(h, addDays(e.date, r.int(20, 28)), clock(r, 10, 13), f => {
      const o = open(i), z = open(k), u = utr(); if (!o || !z) return; const amount = o.WRBTR, wrong = z.WRBTR > amount + 1 ? [{ ...ref(k), partial: amount }] : [];
      by(h, NR, f, who, 'F-28', { bukrs: B, kunnr: a.kunnr, budat: f.date, bldat: f.date, amount, xblnr: u, text: payer(b), items: wrong }, (g, x) => on(h, addDays(g.date, r.int(1, 4)), clock(r, 10, 15), q => by(h, NR, q, U.accountant, 'FB08', m => ({ bukrs: B, belnr: x.belnr, gjahr: x.gjahr, stgrd: '01', budat: m.date }), m => receipt(m, who, i, amount, b, u, f.date))));
      on(h, addDays(f.date, r.int(9, 20)), clock(r, 10, 16), g => { const y = open(k); if (y) receipt(g, who, k, y.WRBTR, a, utr(), g.date); });
    }))));
  }
}

export function derive(sys) {
  const { db } = sys, T = sys.truth, key = s => s.toUpperCase().replace(/[^A-Z0-9 ]/g, ''), names = new Map(), of = new Map(db.select('KNA1', { LAND1: 'IN' }, { fields: ['KUNNR', 'NAME1', 'KONZS'], order: 'KUNNR' }).map(k => [k.KUNNR, k])); for (const k of of.values()) { const w = key(k.NAME1).slice(0, 20).trim(); if (w.length > 8) names.set(w, names.has(w) ? '' : k.KUNNR); }
  // A receipt whose text names one customer, on the account of another
  const found = new Map(), named = text => { if (!found.has(text)) { const t = key(text); found.set(text, [...names].find(([w, k]) => k && t.includes(w))?.[1] || ''); } return found.get(text); };
  const rows = db.query("SELECT k.BUKRS, k.BELNR, k.GJAHR, k.BUDAT, k.BLDAT, k.CPUDT, k.CPUTM, k.USNAM, k.XBLNR, k.BKTXT, k.STBLG, k.STJAH, (SELECT b.KUNNR FROM BSEG b WHERE b.MANDT=k.MANDT AND b.BUKRS=k.BUKRS AND b.BELNR=k.BELNR AND b.GJAHR=k.GJAHR AND b.KOART='D' ORDER BY b.BUZEI LIMIT 1) KUNNR FROM BKPF k WHERE k.BLART='DZ' AND k.BKTXT<>'' ORDER BY k.CPUDT, k.CPUTM, k.BELNR").map(x => ({ ...x, payer: named(x.BKTXT) })).filter(x => x.payer && x.KUNNR && x.payer !== x.KUNNR);
  const kin = (a, b) => (of.get(a).KONZS && of.get(a).KONZS === of.get(b).KONZS) || db.count('KNA1', { KUNNR: b, KNRZA: a }) > 0, near = new Map(), used = new Set(), ago = (d, n) => addDays(d, n), title = k => of.get(k).NAME1;
  for (const x of rows) {
    if (kin(x.payer, x.KUNNR)) { near.set(x.payer, x); continue; }
    if (x.STBLG) { T.push({ kind: KIND + '_DECOY', sub: 'transactions', key: `${x.BUKRS}/${x.BELNR}/${x.GJAHR}`, objects: [x.KUNNR, x.payer], fact: `Money of ${title(x.payer)} was booked on ${title(x.KUNNR)}, but it was taken back with ${x.STBLG} and booked again on the right customer`, expected: 'no finding' }); continue; }
    if (used.has(x)) continue; const l = [x]; for (const y of rows) if (!used.has(y) && !y.STBLG && y !== l.at(-1) && y.USNAM === x.USNAM && y.KUNNR === l.at(-1).payer && y.CPUDT >= l.at(-1).CPUDT && y.CPUDT <= ago(l.at(-1).CPUDT, 75)) l.push(y); if (l.length < 3) continue;
    // How it ends: a credit note or a write-off by the same user on the account of the last one
    const z = l.at(-1), end = db.query("SELECT k.BUKRS, k.BELNR, k.GJAHR, k.BUDAT, k.TCODE, k.BLART, b.DMBTR, b.AUGBL, b.AUGGJ FROM BSEG b JOIN BKPF k ON k.MANDT=b.MANDT AND k.BUKRS=b.BUKRS AND k.BELNR=b.BELNR AND k.GJAHR=b.GJAHR WHERE b.MANDT='800' AND b.KUNNR=? AND b.KOART='D' AND b.SHKZG='H' AND k.USNAM=? AND k.CPUDT>=? AND k.CPUDT<=? AND k.AWTYP='BKPF' AND k.BLART IN ('DG','DA') AND k.STBLG='' ORDER BY k.CPUDT, k.BELNR LIMIT 1", z.payer, x.USNAM, z.CPUDT, ago(z.CPUDT, 60))[0]; if (!end) continue; l.forEach(y => used.add(y));
    const twin = y => db.query("SELECT BUKRS, BELNR, GJAHR FROM BKPF WHERE MANDT='800' AND BUKRS=? AND BLART='DZ' AND XBLNR=? AND BELNR<>? ORDER BY BELNR", y.BUKRS, y.XBLNR, y.BELNR), gap = db.query("SELECT BUKRS, BELNR, GJAHR FROM BSAD WHERE MANDT='800' AND BUKRS=? AND KUNNR=? AND AUGBL=? AND AUGGJ=? AND SHKZG='S' ORDER BY BELNR LIMIT 1", x.BUKRS, x.KUNNR, x.BELNR, x.GJAHR)[0];
    T.push({ kind: KIND, sub: 'transactions', key: `${x.BUKRS}/${x.BELNR}/${x.GJAHR}`, objects: [x.USNAM, ...new Set(l.flatMap(y => [y.KUNNR, y.payer]))], amount: end.DMBTR, chain: chain([gap && doc(gap), ...l.flatMap(y => [doc(y), ...twin(y).map(doc)]), doc(end), end.AUGBL && end.AUGBL !== end.BELNR && doc({ BUKRS: end.BUKRS, BELNR: end.AUGBL, GJAHR: end.AUGGJ })]),
      fact: `The invoice of ${title(x.KUNNR)} was closed on ${dmy(x.BUDAT)} with money of ${title(x.payer)}, and so on through ${l.length} customers until ${dmy(z.BUDAT)}, each time by ${x.USNAM}. On ${dmy(end.BUDAT)} the same user closed the last gap of ${end.DMBTR} with a ${end.BLART === 'DA' ? 'write-off' : 'credit note'}`, expected: `ask ${title(x.KUNNR)} for proof of its own payment, and investigate the user` });
  }
  for (const [head, x] of near) T.push({ kind: KIND + '_DECOY', sub: 'transactions', key: `${x.BUKRS}/${x.BELNR}/${x.GJAHR}`, objects: [head, x.KUNNR], fact: `${title(head)} paid the invoice of ${title(x.KUNNR)}. The two belong together (KNA1-KONZS, KNA1-KNRZA), and nothing stays open`, expected: 'no finding' });
}
export default { needs: ['sales', 'edges'], kinds: [KIND], master, history, derive, verify: nothingBad(NR), tables: ['KNA1', 'BSID', 'BSAD'] };
