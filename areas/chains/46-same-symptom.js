// 46 The same symptom with three causes. Order items of one supplier stay open on GR/IR, all with a quantity that doesn't agree. For some the price is the reason, for some the quantity, for some a bill on the wrong order.
import { addDays, alike, answers, bag, days, end, fiOf, doc, item, kit, mkpf, nothingBad, offer, orderBooks, papers, r2, r3, rbkp, some, supplier } from './f-kit.js';

const KIND = 'GRIR_OPEN_CAUSE';

function master(sys, c) {
  const r = sys.rng.fork('chains/46/master'), S = bag(sys)[46] = {};
  // One or two suppliers with all three causes, 4 to 8 open items together. A bill on the wrong order leaves two items open. The settled ones are with them or with a supplier of their own.
  const total = r.int(4, 8), parts = total === 8 && r.chance(.5) ? [4, 4] : [total], plans = parts.map(n => { const l = ['price', 'assignment', r.pick(['quantity', 'over'])]; for (let left = n - 4; left > 0;) { const how = r.pick(['price', 'quantity', 'over', 'assignment']); if (how === 'assignment' && left < 2) continue; l.push(how); left -= how === 'assignment' ? 2 : 1; } return r.shuffle(l); }), rest = [];
  for (const how of some(r, ['later', 'fine'], r.int(2, 4))) (r.chance(.5) ? r.pick(plans) : rest).push(how); if (rest.length) plans.push(rest);
  S.list = plans.map((PLAN, n) => { const trade = ['Industrial Corporation', 'Trading Company', 'Components'][n]; const v = supplier(sys, c, r, { trade, zterm: ['Z030', 'Z045', 'Z030'][n] }); return { v, plan: PLAN, m: PLAN.map((how, i) => { const m = item(sys, c, r, 2.2, { only: 'EA', werks: (n + i) % 5 === 4 ? '1020' : '1010' }); offer(sys, c, r, v, m, m.price); return m; }) }; });
}
function history(h) {
  const { sys, rng: r } = h, S = bag(sys)[46], K = kit(h, r);
  S.list.forEach(({ v, plan, m: ms }) => { const when = days(h, r, plan.length, { rest: 130 });
    plan.forEach((how, i) => { const m = ms[i], ten = r.int(4, 24) * 10, note = (o, fact) => alike(sys, KIND, `${o.ebeln}/00010`, fact), buy = (d, menge, more, then) => K.at(d, e => K.order(e, v, [{ m, menge, ...more }], (f, o) => K.soon(f, 4, 10, g => { const x = K.receive(g, o, { menge: how === 'over' ? undefined : menge }); if (x) { K.soon(g, 15, 30, y => K.spend(y, m, .4)); then(g, o, x); } })));
      // The order has an old, higher price (typed in by hand). The bill has the agreed one. The clerk lowers the quantity until the amount fits the order.
      if (how === 'price') buy(when[i], ten, { netpr: r2(m.price * 1.25) }, (g, o) => K.soon(g, 2, 6, x => K.miro(x, o, [{ menge: r3(ten * .8), wrbtr: r2(ten * m.price), text: `${ten} pieces at ${m.price}` }], { free: true })));
      if (how === 'quantity' || how === 'over') { const off = Math.max(1, Math.round(ten * (.05 + r.next() * .15))) * (how === 'over' ? 1 : -1); buy(when[i], ten, {}, (g, o) => K.soon(g, 2, 6, x => K.miro(x, o, [{ menge: ten + off }]))); }
      // Two orders for the same thing. The second delivery of one is billed on the other.
      if (how === 'assignment') { const part = Math.max(5, Math.round(ten * (.2 + r.next() * .3))); let other = null; buy(when[i], ten, {}, (g, o) => { other = o; K.soon(g, 2, 6, x => K.miro(x, o, [{}])); });
        K.at(addDays(when[i], 13), e => K.order(e, v, [{ m, menge: ten + part }], (f, o) => K.soon(f, 4, 8, g => { const a = K.receive(g, o, { menge: ten }); if (!a) return; K.soon(g, 2, 4, x => K.miro(x, o, [{ menge: ten, g: a }])); K.soon(g, 6, 12, x => { if (K.receive(x, o, { menge: part })) K.soon(x, 2, 6, y => K.miro(y, o, [{ o: other || o, menge: part }])); }); }))); }
      if (how === 'later') { const part = Math.max(2, Math.round(ten * .3)); buy(when[i], ten, {}, (g, o) => K.soon(g, 2, 6, x => { K.miro(x, o, [{ menge: ten - part }]); K.soon(x, 20, 50, y => K.miro(y, o, [{ menge: part }]) && note(o, 'Received and billed did not agree for some weeks, then the bill for the rest came')); })); }
      if (how === 'fine') { buy(when[i], ten, {}, (g, o) => K.soon(g, 2, 6, x => { const b = K.miro(x, o, [{ menge: ten + 5 }]); if (b) K.soon(x, 8, 20, y => K.miro(y, o, [{ menge: 5 }], { credit: true }) && note(o, 'Billed too much at first, but the credit memo is on the same order')); })); } }); });
}
function derive(sys, c) {
  const { db } = sys, A = answers(sys, KIND, ''), old = addDays(end(sys, c), -60), all = [...orderBooks(db).values()].filter(x => x.open && x.gr > 0 && x.ir > 0 && x.last <= old && x.m && x.LOEKZ === ''), DO = { price: 'correct the price of the order and the quantity of the bill', quantity: 'ask the supplier for the missing bill or credit memo', assignment: 'move the bill to the right order' };
  for (const l of Map.groupBy(all, x => x.v).values()) { if (l.length < 3) continue;
    for (const x of l) { const y = l.find(y => y.m === x.m && y.w === x.w && y.open === -x.open && y.e + y.p !== x.e + x.p), a = db.select('EINA', { MATNR: x.m, LIFNR: x.v }, { limit: 1 })[0], i = a && (db.select('EINE', { INFNR: a.INFNR, WERKS: x.w })[0] || db.select('EINE', { INFNR: a.INFNR, WERKS: '' })[0]), agreed = i ? i.NETPR / (i.PEINH || 1) : 0; Object.assign(x, { other: y, info: a?.INFNR, agreed }); x.cause = y ? 'assignment' : agreed && a.MEINS === x.MEINS && Math.abs(agreed / x.price - 1) > .03 && Math.abs(x.irw - x.gr * agreed) <= x.irw * .005 ? 'price' : 'quantity'; }
    if (new Set(l.map(x => x.cause)).size < 3) continue;
    for (const x of l) { const p = papers(db, x.e, x.p), fi = p.bills.map(b => fiOf(db, b.BELNR, b.GJAHR)).filter(Boolean), y = x.other, q = y && papers(db, y.e, y.p);
      A.yes(`${x.e}/${x.p}`, { expected: x.cause, amount: Math.abs(x.open) * (x.grv / x.gr), chain: [`EKPO:${x.e}/${x.p}`, x.cause === 'price' && `EINA:${x.info}`, y && `EKPO:${y.e}/${y.p}`, ...p.receipts.map(mkpf), ...p.bills.map(rbkp), ...(q ? [...q.receipts.map(mkpf), ...q.bills.map(rbkp)] : []), ...fi.map(b => `BKPF:${doc(b)}`)], objects: [`${x.e}/${x.p}`, x.v],
        fact: `Open on GR/IR: received ${x.gr}, billed ${x.ir}. Cause ${x.cause}: ${x.cause === 'price' ? `the bill had the agreed price ${r2(x.agreed)} for all ${x.gr}, the order has ${r2(x.price)}, and the quantity was lowered until the amount fitted` : y ? `the difference is the same as on order ${y.e} with the other sign, one bill was booked on the wrong order` : `${Math.abs(x.open)} ${x.open > 0 ? 'came without a bill' : 'were billed and never came'}, the price is right`}`, note: DO[x.cause] }); } } A.rest();
}
export default { needs: ['logistics', 'edges'], kinds: [KIND], master, history, derive, verify: nothingBad };
