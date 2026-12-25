// Small helpers for the topics 21 to 29. Not a topic (index.js takes files that begin with two digits).
import { addDays, daysBetween, pad, r2, weekday } from '../../core/util.js';
import { gstDue } from '../edges/fin-kit.js';
import { vendor } from '../edges/supply.js';
import { clock, plus, work } from '../edges/own.js';

export { addDays, clock, daysBetween, pad, plus, r2, weekday, work };
export const bag = (sys, nr) => sys.chains['b' + nr] ??= { bad: [] };
// Runs a step that has to work. A refusal is remembered, and verify() of the topic shows it.
export function must(h, nr, e, tcode, user, p) { const x = h.run(e, tcode, user, p); if (!x.ok) bag(h.sys, nr).bad.push(`${tcode} ${e.date} ${user}: ${x.message}`); return x.ok ? x.result : null; }
export const nothingBad = nr => (sys, c, assert) => assert.deepEqual(bag(sys, nr).bad.slice(0, 8), [], `steps of topic ${nr} that were refused`);
// The first of these people who may use a transaction
export const able = (h, tcode, ...list) => { const l = list.flat(); return l.find(u => u && h.sys.allowed(u, tcode)) ?? l[0]; };
// Plans a step on a working day inside the two years
export const at = (h, d, t, fn) => { d = work(h, d); if (d >= h.c.start && d <= h.last) h.q.push(d, t, fn); };
export const soon = (h, e, from, to, r, fn) => h.q.push(e.date, plus(e.time, r.int(from, to)), fn);
// A Tuesday or Wednesday in the middle of a month, so nothing touches a month end
export const midweek = (h, d) => { for (let i = 0; i < 60; i++, d = addDays(d, 1)) if (+d.slice(6) >= 8 && +d.slice(6) <= 21 && [2, 3].includes(weekday(d)) && !h.off(d) && !h.off(addDays(d, 1)) && !h.off(addDays(d, 2))) return d; return d; };
// Days for n cases: the first one early (also a short build has it), the others spread until `rest` days before the end
export function spread(h, r, n, first, rest = 110) { const all = daysBetween(h.c.start, h.c.end) - rest - first - 40; return Array.from({ length: n }, (_, i) => addDays(h.c.start, i ? first + 40 + Math.round((i - 1 + .1 + r.next() * .8) * all / (n - 1)) : first)); }

// How many cases of a kind this company has, and what the look-alikes are: two to four, of different sorts as far as there are sorts. Each from its own random stream, so another number doesn't move the rest
export const many = (sys, what, lo, hi) => sys.rng.fork('chains/many/' + what).int(lo, hi);
export function sorts(sys, what, pool, lo = 2, hi = 4) { const r = sys.rng.fork('chains/sorts/' + what), l = r.shuffle(pool); return Array.from({ length: r.int(lo, hi) }, (_, i) => l[i % l.length]); }

/* A chain: the cause first, then [day, step] in time order, each step once. At most 40: what comes last falls out */
export const chain = (cause, list) => [...new Set([cause, ...list.filter(x => x[1]).sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0).map(x => x[1])])].slice(0, 40);
export const sums = l => r2(l.reduce((a, b) => a + b, 0));
// The accounting document of a document of another area (AWTYP MKPF, RMRP, VBRK ...)
export const books = (db, awtyp, awkey) => db.select('BKPF', { AWTYP: awtyp, AWKEY: awkey }, { fields: ['BUKRS', 'BELNR', 'GJAHR', 'BUDAT', 'STBLG'], limit: 1 })[0];
export const fi = b => b && `BKPF:${b.BUKRS}/${b.BELNR}/${b.GJAHR}`;
// When and with which document an item was cleared (T: BSAK, BSAD). Gives [day, step] of the clearing document, or null
export function cleared(db, T, bukrs, nr, b) { const x = db.select(T, { BUKRS: bukrs, [T === 'BSAK' ? 'LIFNR' : 'KUNNR']: nr, BELNR: b.BELNR, GJAHR: b.GJAHR }, { limit: 1 })[0]; return x && x.AUGBL !== b.BELNR && db.count('BKPF', { BUKRS: bukrs, BELNR: x.AUGBL, GJAHR: x.AUGGJ }) ? { day: x.AUGDT, step: `BKPF:${bukrs}/${x.AUGBL}/${x.AUGGJ}`, row: x } : null; }
// Bills to customers with these materials: material -> [{ day, vbeln }], in time order. One pass over VBRP
export function soldBills(db, matnrs) { const out = new Map(matnrs.map(m => [m, []])); if (!matnrs.length) return out; for (const x of db.query(`SELECT p.MATNR m,k.VBELN v,k.FKDAT d,p.WAVWR w,p.NETWR n FROM VBRP p JOIN VBRK k ON k.MANDT=p.MANDT AND k.VBELN=p.VBELN WHERE p.MANDT='800' AND p.MATNR IN (${matnrs.map(() => '?').join(',')}) AND k.FKSTO='' AND k.VBTYP='M' ORDER BY k.FKDAT,k.VBELN`, ...matnrs)) out.get(x.m).push({ day: x.d, vbeln: x.v, cost: x.w, net: x.n }); return out; }

/* The rates to rupees of type M: what the table has, and what it should have. A row more than 5 % away from both its neighbours, which agree with each other, is a typing error.
   ref(from, day): the last good rate per unit of the foreign money, as amounts are stored. row(from, day): the valid-from day of the row that counted */
export function rates(db, to = 'INR') {
  const all = new Map(); for (const x of db.query(`SELECT FCURR f,GDATU g,UKURS u,FFACT a,TFACT b FROM TCURR WHERE KURST='M' AND TCURR=? ORDER BY FCURR,GDATU DESC`, to)) all.set(x.f, [...(all.get(x.f) || []), { day: String(99999999 - +x.g), v: x.u * (x.b || 1) / (x.a || 1), ukurs: x.u }]);
  const off = (a, b) => Math.abs(a / b - 1) > .05; for (const l of all.values()) l.forEach((x, i) => { const a = l[i - 1], b = l[i + 1]; x.wrong = !!(a && b && off(x.v, a.v) && off(x.v, b.v) && !off(a.v, b.v)); });
  const last = (l, d, good) => { let y; for (const x of l || []) { if (x.day > d) break; if (!good || !x.wrong) y = x; } return y; };
  return { all, ref: (f, d) => last(all.get(f), d, true), row: (f, d) => last(all.get(f), d) };
}

// Several transactions have no handler for a field we need. This runs the change under the transaction's name, by the person whose work it is, with change documents
export function direct(h, e, tcode, user, fn) { const { sys } = h, x = sys.staff.ctx(tcode, sys.staff.who(user, tcode, e.date), e.date, e.time); fn(x); x.flushChanges(); sys.use('T', tcode, x.user, e.date); }
/* Buying with more choice than supply.js: header fields of the order, and bills that take what the order says (tax code) or what the clerk types.
   order(e, v, items, more, then(f, o)): more = { days, user, header fields }. bill(e, o, g, more): more = { user, factor, menge, mwskz, bldat, xblnr, refuse } */
export function purchase(h, nr, r) {
  const { U, sys } = h, { db } = sys, turn = (l, v) => l[(+v.lifnr || 0) % l.length], P = {
    buyer: v => turn(U.buyers, v), clerk: v => turn(U.ap, v), no: v => `${v.short.slice(0, 3)}/${v.no += r.int(1, 7)}`,
    order(e, v, items, { days = 9, user, ...head } = {}, then) { const x = must(h, nr, e, 'ME21N', user || P.buyer(v), { lifnr: v.lifnr, ...head, items: items.map(({ m, menge, ...i }) => ({ matnr: m.matnr, werks: m.werks, lgort: m.lgort, menge, eindt: addDays(e.date, days), ...i })) }); if (x) h.release(e, { ebeln: x.ebeln, bukrs: '1000' }, f => then?.(f, { ebeln: x.ebeln, v, date: f.date, got: [], items: items.map((i, n) => ({ ...i, ebelp: pad((n + 1) * 10, 5) })) }), { quick: true }); },
    receive(e, o, { menge, budat = e.date, bldat = budat, text = '', user, tcode = 'MIGO', xblnr = 'DC' + pad(r.int(1, 999999), 6) } = {}) { const g = must(h, nr, e, tcode, user || r.pick(U.warehouse[o.items[0].m.werks]), { bwart: '101', budat, bldat, xblnr, bktxt: text, items: o.items.map(i => ({ ebeln: o.ebeln, ebelp: i.ebelp, matnr: i.m.matnr, werks: i.m.werks, lgort: i.m.lgort, menge: menge ?? i.menge })) }); if (g) o.got.push({ ...g, budat, menge }); return g && o.got.at(-1); },
    bill(e, o, g = o.got[0], { user, factor = 1, menge, mwskz, bldat = e.date, budat = e.date, xblnr = P.no(o.v), ...head } = {}) { return must(h, nr, e, 'MIRO', user || P.clerk(o.v), { bukrs: '1000', lifnr: o.v.lifnr, bldat, budat, xblnr, ...head, items: o.items.map((i, n) => { const p = db.one('EKPO', { EBELN: o.ebeln, EBELP: i.ebelp }), m = menge ?? g?.menge ?? i.menge; return { ebeln: o.ebeln, ebelp: i.ebelp, menge: m, wrbtr: Math.max(.01, r2(m * p.NETPR * factor / p.PEINH)), ...(mwskz && { mwskz }), ...(p.WEBRE && g && { lfbnr: g.mblnr, lfgja: g.mjahr, lfpos: pad(n + 1, 4) }) }; }) }); },
  }; return P;
}
// Tax on sales, paid on the 20th for the month before, as areas/sales/history.js does it. In the short build for tests, where sales does nothing, somebody else has to
export function gstMonthly(h) {
  if (h.sys.chains.gst) return; h.sys.chains.gst = true; const { db } = h.sys; for (let d = addDays(h.c.start, 32); d <= h.last; d = addDays(d, 1)) if (d.slice(6) === '20') at(h, d, '180000', e => {
    const end = addDays(e.date.slice(0, 6) + '01', -1), text = 'GST payment ' + end.slice(4, 6) + '/' + end.slice(0, 4); if (db.query(`SELECT 1 x FROM BKPF WHERE MANDT=? AND BLART='SA' AND BUKRS='1000' AND BUDAT=? AND BKTXT LIKE 'GST %' LIMIT 1`, db.mandt, e.date).length) return;
    const items = gstDue(db, '1000', end); if (items.length) must(h, 'gst', e, 'FB50', h.U.accountant, { bukrs: '1000', budat: e.date, bldat: e.date, text, items }); });
}
// The tax payment that a month went into: month (YYYYMM) -> { day, step }
export const gstPaid = (db, bukrs = '1000') => new Map(db.query(`SELECT BELNR b,GJAHR g,BUDAT d,BKTXT t FROM BKPF WHERE MANDT=? AND BLART='SA' AND BUKRS=? AND BKTXT LIKE 'GST %/____' AND STBLG='' ORDER BY BUDAT DESC`, db.mandt, bukrs).map(x => [x.t.slice(-4) + x.t.slice(-7, -5), { day: x.d, step: `BKPF:${bukrs}/${x.b}/${x.g}` }]));

/* Steps after a sale that trade.js doesn't have: a customer who pays less, a credit or debit memo, a dunning run when sales isn't there to do it */
export function afterSale(h, nr, r, S) {
  const { U, sys } = h, { db } = sys, by = U.by, A = {
    money: () => r.pick(['UTR', 'NEFT', 'CHQ']) + pad(r.int(1, 9999999), 7),
    // The customer pays less(o) under the amount of the bill and says why (RSTGR)
    short(e, o, days, less, rstgr, then) { S.at(addDays(e.date, days), clock(r, 11, 16), f => { const i = S.open(o.x.kunnr, o.vf); if (!i) return; const v = Math.min(r2(less(o)), r2(i.WRBTR - 1)); if (must(h, nr, f, 'F-28', S.cashier(o.x), { bukrs: '1000', kunnr: o.x.kunnr, budat: f.date, bldat: f.date, amount: r2(i.WRBTR - Math.max(0, v)), xblnr: A.money(), items: [{ belnr: i.BELNR, gjahr: i.GJAHR, buzei: i.BUZEI, ...(v > 0 && { residual: v, rstgr }) }] })) then?.(f, o, v); }); },
    // G2 credit memo, L2 debit memo about an amount: request, release, billing document
    memo(e, x, auart, augru, item, bstnk, then) { const q = must(h, nr, e, 'VA01', S.rep(x), { auart, vkorg: x.vkorg, vtweg: x.vtweg, kunnr: x.kunnr, augru, bstnk, items: [{ menge: 1, ...item }] }); if (q) S.at(addDays(e.date, r.int(1, 6)), clock(r, 10, 14), f => { if (!must(h, nr, f, 'VA02', S.biller(x), { vbeln: q.vbeln, faksk: '' })) return; soon(h, f, 2400, 6000, r, g => { const v = must(h, nr, g, 'VF01', S.biller(x), { vbeln: q.vbeln }); if (v) then?.(g, v); }); }); },
    // Sets open items of a customer against each other: bills and credit memos given by their numbers
    offset(e, x, list) { const items = db.select('BSID', { BUKRS: '1000', KUNNR: x.kunnr, UMSKS: '' }).filter(i => list(i)); if (items.length > 1 && items.some(i => i.SHKZG === 'H') && items.some(i => i.SHKZG === 'S')) return must(h, nr, e, 'F-32', S.cashier(x), { bukrs: '1000', kunnr: x.kunnr, budat: e.date, residual: true, items: items.map(i => ({ belnr: i.BELNR, gjahr: i.GJAHR, buzei: i.BUZEI })) }); },
  }; if (sys.chains.dunning) return A; sys.chains.dunning = true;
  for (let d = addDays(h.c.start, 14 - weekday(h.c.start)), n = 1; d <= h.last; d = addDays(d, 14), n++) h.q.push(d, '050000', e => { if (!db.count('MAHNV', { LAUFD: e.date })) must(h, nr, e, 'F150', U.batch, { laufd: e.date, laufi: 'D' + pad(n, 3), bukrs: ['1000'] }); });
  return A;
}

// Names for our own firms. The lists of trade.js and supply.js are shared by many topics and would run out
const OWN = 'Amrapali Arundhati Ashwattha Bhairavi Bilvapatra Champak Dhruva Dipstambh Ekdant Gaurishankar Godakath Haripriya Himalini Indradhanushya Jaladhara Jambhul Kalpataru Kamalakar Karvir Kevda Kokila Krishnakath Lohgad Madhuvanti Mandar Manikarnika Maruti Meghmalhar Mogra Nagkeshar Neelkanth Palasgad Parijatak Pinak Pratapgad Rajgad Rangvihar Rudraksha Sagarika Samudra Satpuda Sharayu Shankhnaad Shirish Sinhagad Somnath Suryakiran Swarnalata Tamhini Tilottama Torna Trimurti Tungabhadra Udaygiri Vajragad Vanamala Varsharaj Vasota Vindhya Vishalgad Vrindagaan Yamuna Yashoda Zelam'.split(' ');
export function firmName(sys, r, trade) { const taken = sys.chains.firms ??= new Set(); let n; do n = `${r.pick(OWN)} ${trade}`; while (taken.has(n) || taken.has(n.split(' ')[0]) && taken.size < OWN.length * 1.6); taken.add(n); taken.add(n.split(' ')[0]); return n; }
// vendor() of supply.js with such a name. It takes a word from the shared list even then, so the word goes back
export function supplier(sys, c, r, x) { const before = new Set(sys.edges.suppliers), v = vendor(sys, c, r, { ...x, name: x.name || firmName(sys, r, x.trade) }); for (const w of sys.edges.suppliers) if (!before.has(w)) sys.edges.suppliers.delete(w); return v; }
