/* Topic 23: the link to the warehouse system has trouble, and the money follows weeks later.
   LINK_DOWN_PAID_LATE: messages of some days fail, the receipts are entered by hand much later, the suppliers' bills wait blocked, discount is lost or the supplier charges interest.
   MESSAGE_ALSO_BY_HAND: the storeman enters the receipt by hand, and later the failed message is processed as well. MESSAGE_WRONG_MONTH: a message from the end of a month is processed in the next one, the bill is booked before. */
import { inCount } from '../logistics/stock.js';
import { put } from '../kit.js';
import { acc, lastDay } from '../edges/fin-kit.js';
import { buying, material, offer } from '../edges/supply.js';
import { addDays, at, bag, books, chain, cleared, clock, daysBetween, many, must, nothingBad, pad, purchase, r2, soon, sorts, spread, sums, supplier, weekday, work } from './b-kit.js';

const NR = '23', LATE = 'LINK_DOWN_PAID_LATE', TWICE = 'MESSAGE_ALSO_BY_HAND', MONTH = 'MESSAGE_WRONG_MONTH', LINK = ['WMMBXY', 'MBGMCR'], SHOP = '0000101600';
const FIRMS = [['Paper Tubes', '0002'], ['Adhesives', '0003'], ['Strapping Systems', 'Z210'], ['Gasket House', '0006'], ['Welding Supplies', 'Z015'], ['Machined Parts', 'Z045'], ['Castings', 'Z030']];
const GOODS = [['Core tube 76 mm x 1 m', 58, 'EA'], ['Hot melt adhesive sticks', 214, 'KG'], ['PET strapping 16 mm', 186, 'KG'], ['Gasket sheet 3 mm graphite', 640, 'EA'], ['Welding wire 1.2 mm', 132, 'KG'], ['Impeller nut M24', 88, 'EA'], ['Shaft sleeve casting', 410, 'EA'], ['Corner protector 50 mm', 21, 'EA']];

function master(sys, c) {
  const X = bag(sys, NR), r = sys.rng.fork('chains/23/master'); X.notes = []; (sys.messagePlans ??= []).push(() => X.notes.map(n => ({ kind: 'W23', key: n.key, d: n.d, t: n.t })));
  X.firms = FIRMS.map(([trade, zterm]) => supplier(sys, c, r, { trade, zterm, webre: '', ekgrp: '001' }));
  X.goods = GOODS.map(([txt, price, meins], i) => { const m = material(sys, c, r, { txt, meins, price: r2(price * r.int(93, 108) / 100), kg: meins === 'KG' ? 1 : .4, hsn: ['4822', '3506', '3920', '8484', '8311', '7318', '7325', '3923'][i], matkl: i < 3 || i === 7 ? '03001' : '01005' }); m.v = X.firms[i === 7 ? 5 : i]; offer(sys, c, r, m.v, m, m.price, { days: 12 }); return m; });
  // The first one of each kind comes early, the others and the look-alikes in any order
  const mix = (what, n, pool, first) => [first(), ...r.shuffle([...Array.from({ length: n - 1 }, first), ...sorts(sys, what, pool)])], deal = (what, hi, pool, first, from, rest) => { const l = mix(what, many(sys, what, 3, hi), pool, first); return spread({ c }, r, l.length, from, rest).map((day, i) => ({ day, how: l[i] })); };
  X.spells = deal('23/late', 7, ['soon', 'bills later', 'long terms'], () => 'late', r.int(36, 42), 90).map(x => ({ ...x, len: r.int(2, 4), cause: r.pick(['units', 'lock']) }));
  X.double = deal('23/twice', 8, ['seen', 'closed', 'two notes'], () => r.pick(['counted', 'counted', 'open']), r.int(44, 52), 120).map(x => ({ ...x, m: X.goods[r.pick([1, 3, 4, 5, 6])] }));
  X.ends = mix('23/month', many(sys, '23/month', 3, 8), ['right', 'both', 'again'], () => 'wrong');
}

function history(h) {
  const { sys, U, c, last } = h, { db } = sys, r = h.rng, X = bag(sys, NR), B = buying(h, r), P = purchase(h, NR, r), keeper = () => r.pick(U.warehouse['1010']), size = m => Math.max(20, Math.round(r.int(45, 190) * 1000 / m.price / 10) * 10);
  // One message of the warehouse system: what it says, and what became of it: steps [status, { d, t, user, prog, typ, id, no, txt, p1 }]
  const note = (e, o, menge, text, more = {}) => { const i = o.items[0], n = { key: pad(X.notes.length + 1, 4), d: e.date, t: e.time, ref: 'DN' + pad(r.int(1, 9999999), 7), budat: e.date, o: o.ebeln, p: i.ebelp, m: i.m, lifnr: o.v.lifnr, menge, sent: menge, steps: [['50'], ['64'], ['62'], ['51', text]], ...more }; X.notes.push(n); return n; };
  const error = (cause, m, menge) => cause === 'units' ? { typ: 'E', id: 'M7', no: '022', txt: `PO Ordered quantity exceeded by ${menge * 9} ${m.meins} : ${m.matnr.replace(/^0+/, '')} ${m.werks} ${m.lgort}` } : { typ: 'E', id: 'M3', no: '897', txt: `The plant data of the material ${m.matnr.replace(/^0+/, '')} is locked by the user ${U.masterData[0]}` };
  const tried = (n, d) => { const g = { d, t: `0410${pad(r.int(0, 59), 2)}`, user: U.batch }; n.steps.push(['64', { ...g, prog: 'RBDMANI2' }], ['62', g], ['51', { ...n.steps[3][1], ...g }]); }, closed = (n, e, user) => n.steps.push(['68', { d: e.date, t: e.time, user }]);
  // Processed again, by the nightly job or by hand from the list of messages: the receipt is booked by the background user
  const process = (e, n, o, menge, budat = e.date) => { const g = P.receive(e, o, { user: U.batch, menge, budat, bldat: n.budat, xblnr: n.ref }); if (g) n.steps.push(['64', { d: e.date, t: e.time, user: U.basis, prog: 'RBDMANI2' }], ['62', { d: e.date, t: e.time }], ['53', { d: e.date, t: e.time, typ: 'S', id: 'M7', no: '060', txt: `Document ${g.mblnr} posted`, p1: g.mblnr }]); return g; };
  const plan = (d, m, menge, then, before = r.int(13, 21)) => at(h, addDays(d, -before), clock(r, 10, 15), e => P.order(e, m.v, [{ m, menge }], { days: before }, then));

  // The ordinary life of these goods: a delivery now and then through the link, and use in the plant
  X.goods.forEach(m => { for (let d = addDays(c.start, r.int(12, 40)); d < addDays(last, -30); d = addDays(d, r.int(48, 95))) { const q = size(m); plan(d, m, q, (f, o) => at(h, d, clock(r, 8, 17), e => { const g = P.receive(e, o, { user: U.wms, xblnr: 'DN' + pad(r.int(1, 9999999), 7) }); if (g) at(h, addDays(e.date, r.int(1, 6)), clock(r), k => P.bill(k, o)); })); }
    for (let d = addDays(c.start, r.int(25, 60)); d < last; d = addDays(d, r.int(16, 30))) at(h, d, clock(r, 8, 11), e => { const s = B.stock(m); if (s > 20) B.use(e, m, s * r.int(25, 55) / 100, SHOP); }); });

  // --- 1. Some days on which messages of the link fail
  for (const s of X.spells) {
    s.day = work(h, s.day); const days = [s.day]; while (days.length < s.len) days.push(work(h, addDays(days.at(-1), 1))); const fixed = s.how === 'soon', long = s.how === 'long terms'; /* long terms: suppliers with 30 and 45 days and no discount, so ten days don't matter */
    r.shuffle(long ? X.goods.slice(5, 7) : X.goods.slice(0, 5)).slice(0, r.int(3, 5)).forEach((m, i) => { const d = days[i % days.length], q = size(m); plan(d, m, q, (f, o) => at(h, d, clock(r, 8, 17), e => {
      const n = note(e, o, q, error(s.cause, m, q), s.cause === 'units' ? { sent: q * 10 } : {}); s.notes = [...(s.notes || []), n]; const back = work(h, addDays(e.date, fixed ? 1 : long ? r.int(7, 12) : r.int(17, 27)));
      at(h, s.how === 'bills later' ? addDays(back, r.int(1, 4)) : addDays(e.date, r.int(fixed ? 2 : 1, 4)), clock(r), k => { n.bill = P.bill(k, o, null); }); if (!fixed) for (let t = addDays(e.date, 1), z = r.int(1, 3); z > 0 && t < back; t = addDays(t, 1), z--) if (weekday(t)) tried(n, t);
      at(h, back, fixed ? '071500' : clock(r, 10, 16), k => { if (fixed) return process(k, n, o, q); const user = keeper(); if (P.receive(k, o, { user, xblnr: n.ref, text: r.pick(['', '', 'found in bay 4', 'late entry']) })) { soon(h, k, 200, 1500, r, z => closed(n, z, user)); interest(k, o, n); } });
    })); });
  }
  // The supplier without discount terms wants interest when the money comes much too late
  function interest(e, o, n) { if (o.v.lifnr !== X.firms[4].lifnr) return; const look = (d, tries) => at(h, d, clock(r, 11, 15), f => { const b = n.bill && db.select('BSAK', { BUKRS: '1000', LIFNR: o.v.lifnr, BELNR: n.bill.accounting }, { limit: 1 })[0]; if (!b) return tries && look(addDays(f.date, 4), tries - 1); const late = daysBetween(addDays(b.ZFBDT, b.ZBD1T), b.AUGDT); if (late > 6) must(h, NR, f, 'FB60', P.clerk(o.v), { bukrs: '1000', lifnr: o.v.lifnr, bldat: addDays(f.date, -r.int(1, 4)), budat: f.date, xblnr: `INT/${o.v.no += 3}`, bktxt: 'Interest on late payment', items: [{ hkont: acc(240100), wrbtr: r2(b.WRBTR * .18 * late / 365), sgtxt: `Interest ${late} days, bill ${b.XBLNR}`, zuonr: b.XBLNR }] }); }); look(addDays(e.date, 9), 8); }

  // --- 2. Entered by hand, and then the message was processed too
  for (const w of X.double) {
    const { m } = w, q = size(m), d = w.day = work(h, +w.day.slice(6) > 20 ? addDays(w.day, 12) : w.day); /* not across a month end */ plan(d, m, w.how === 'closed' ? q : 2 * q, (f, o) => at(h, d, clock(r, 8, 14), e => {
      const n = note(e, o, q, error('lock', m, q)); w.note = n; const user = keeper(); at(h, addDays(e.date, r.int(0, 1)), '15' + clock(r).slice(2), k => { const g = P.receive(k, o, { user, menge: q, xblnr: w.how === 'two notes' ? 'DN' + pad(+n.ref.slice(2) % 9999999 + 1, 7) : n.ref }); if (!g) return;
        at(h, addDays(k.date, r.int(1, 5)), clock(r), z => { P.bill(z, o, g, { menge: q }); });
        if (w.how === 'closed') return at(h, addDays(k.date, 1), clock(r, 8, 11), z => { closed(n, z, user); w.done = true; }); // the storeman ends the message, so nobody processes it again
        at(h, addDays(k.date, r.int(1, 4)), '0410' + pad(r.int(0, 59), 2), z => { const two = process(z, n, o, q); if (!two) return; w.two = two;
          if (w.how === 'two notes') { w.done = true; return at(h, addDays(z.date, r.int(1, 5)), clock(r), y => { P.bill(y, o, two, { menge: q }); }); }
          if (w.how === 'seen') return at(h, addDays(z.date, 1), clock(r, 8, 11), y => { w.done = !!must(h, NR, y, 'MBST', user, { mblnr: two.mblnr, mjahr: two.mjahr, budat: y.date }); });
          // The next count finds less on the shelf than in the books. The order was full, so what stayed open on the clearing account is written off
          if (w.how === 'counted') count(addDays(z.date, r.int(20, 45)), m, q, 6, x => at(h, addDays(x.date, r.int(15, 40)), clock(r, 14, 17), y => must(h, NR, y, 'MR11', U.controller, { ebeln: o.ebeln, ebelp: o.items[0].ebelp, bktxt: 'GR/IR maintenance' }))); }); }); }));
  }
  function count(d, m, less, tries, then) { at(h, d, clock(r, 9, 11), e => { const have = B.stock(m); if (have < less || inCount(h.sys.db, m)) return tries && count(addDays(e.date, 9), m, less, tries - 1, then); if (!sys.handlers.MI01) return; const x = must(h, NR, e, 'MI01', U.by.stock[0], { werks: m.werks, lgort: m.lgort, gidat: e.date, text: 'Spot check', items: [{ matnr: m.matnr }] }); if (!x) return; const k = { iblnr: x.iblnr, gjahr: x.gjahr };
    soon(h, e, 1500, 5000, r, f => { const now = B.stock(m); if (must(h, NR, f, 'MI04', U.by.counter[0], { ...k, items: [{ zeili: 1, menge: Math.max(0, now - less) }] })) soon(h, f, 1500, 6000, r, g => { if (must(h, NR, g, 'MI07', U.by.stock[0], k)) then(g); }); }); }); }

  // --- 3. The last days of a month
  const ends = []; for (let d = lastDay(addDays(c.start, 35)); d < addDays(last, -40); d = lastDay(addDays(d, 1))) ends.push(d); const pick = [ends[Math.min(r.int(0, 1), ends.length - 1)], ...r.shuffle(ends.slice(2))].filter(Boolean);
  X.month = X.ends.slice(0, pick.length).map((how, i) => ({ end: pick[i], how, m: r.pick(X.goods.slice(5)) }));
  for (const w of X.month) {
    const { m } = w, q = size(m), next1 = ['right', 'again'].includes(w.how); let d = w.end; for (let k = w.how === 'right' ? 0 : r.int(0, 2); h.off(d) || k-- > 0;) d = addDays(d, -1); const next = work(h, addDays(w.end, next1 ? 1 : r.int(1, 5)));
    plan(d, m, q, (f, o) => at(h, d, w.how === 'right' ? '17' + clock(r).slice(2) : clock(r, 8, 11), e => {
      const z = note(e, o, q, error('lock', m, q)); w.note = z; if (w.how === 'wrong' || w.how === 'again') soon(h, e, 9000, 20000, r, k => { w.bill = P.bill(k, o, null); }); else at(h, addDays(next, 2), clock(r), k => P.bill(k, o, null));
      at(h, next, `0${r.int(7, 8)}${pad(r.int(5, 55), 2)}00`, k => { const g = process(k, z, o, q, w.how === 'right' ? w.end : k.date); w.done = !!g; if (w.how !== 'again' || !g) return;
        // Seen at once: taken back and entered by hand with the day on which the goods came
        const user = keeper(); w.done = false; at(h, k.date, clock(r, 10, 12), y => { if (must(h, NR, y, 'MBST', user, { mblnr: g.mblnr, mjahr: g.mjahr, budat: y.date })) soon(h, y, 300, 1200, r, x => { w.done = !!P.receive(x, o, { user, budat: w.end, bldat: z.budat, xblnr: z.ref }); }); }); }); }));
  }
}

// The messages get their numbers after the history, in the order of time. Then they are written, in the format that this company uses
function after(sys, c) {
  const { db } = sys, X = bag(sys, NR), type = sys.wmsMessage ?? 'WMMBXY', wms = sys.users?.wms ?? 'WMSUSER', T = { 50: 'IDoc added', 64: 'IDoc ready to be transferred to application', 62: 'IDoc passed to application', 53: 'Document posted', 51: 'Application document not posted', 68: 'Error - no further processing' }, p = (v, w) => String(v ?? '').padEnd(w), f3 = (v, w) => v.toFixed(3).padStart(w);
  for (const n of X.notes) {
    const DOCNUM = sys.idocNumbers.get(`W23|${n.key}`); if (!DOCNUM) continue; n.docnum = DOCNUM; const steps = n.steps.filter(([, y]) => !y?.d || y.d <= c.end), end = steps.at(-1), m = n.m;
    const segs = type === 'WMMBXY' ? [['E1MBXYH', 0, '01', p(n.budat, 8) + p(n.budat, 8) + p(n.ref, 16) + p('', 57) + 'MB01'], ['E1MBXYI', 1, '02', p(m.matnr, 18) + p(m.werks, 4) + p(m.lgort, 4) + p('', 10) + '101' + p('', 3) + p(n.lifnr, 10) + p('', 10) + f3(n.sent, 15) + p(m.meins, 3) + n.o + n.p]]
      : [['E1MBGMCR', 0, '01', ''], ['E1BP2017_GM_HEAD_01', 1, '02', p(n.budat, 8) + p(n.budat, 8) + n.ref], ['E1BP2017_GM_CODE', 1, '02', '01'], ['E1BP2017_GM_ITEM_CREATE', 1, '02', p(m.matnr, 18) + p(m.werks, 4) + p(m.lgort, 4) + p('', 10) + '101' + p('', 2) + p(n.lifnr, 10) + p('', 10) + f3(n.sent, 14) + p(m.meins, 3) + n.o + n.p]];
    put(sys, 'EDIDC', { DOCNUM, DOCREL: '750', STATUS: end[0], DIRECT: '2', RCVPOR: 'SAPPRD', RCVPRT: 'LS', RCVPRN: 'PRDCLNT800', SNDPOR: 'WMS_PRD', SNDPRT: 'LS', SNDPRN: 'WMSPRD', CREDAT: n.d, CRETIM: n.t, MESTYP: type, IDOCTP: type === 'WMMBXY' ? 'WMMBID02' : 'MBGMCR03', UPDDAT: end[1]?.d ?? n.d, UPDTIM: end[1]?.t ?? n.t, MAXSEGNUM: segs.length });
    steps.forEach(([STATUS, y = {}], i) => put(sys, 'EDIDS', { DOCNUM, LOGDAT: y.d ?? n.d, LOGTIM: y.t ?? n.t, COUNTR: i + 1, CREDAT: y.d ?? n.d, CRETIM: y.t ?? n.t, STATUS, UNAME: y.user ?? wms, REPID: y.prog ?? (STATUS === '50' ? 'SAPLEDI1' : 'SAPLSED1'), STATXT: (y.txt ?? T[STATUS]).slice(0, 70), STATYP: y.typ, STAMID: y.id, STAMNO: y.no, STAPA1: y.p1 }));
    segs.forEach(([SEGNAM, PSGNUM, HLEVEL, SDATA], i) => put(sys, 'EDID4', { DOCNUM, COUNTER: '000', SEGNUM: i + 1, SEGNAM, PSGNUM, HLEVEL, DTINT2: 1000, SDATA }));
  }
}

function derive(sys, c) {
  const { db } = sys, X = bag(sys, NR), docs = [], S = (kind, x) => sys.truth.push({ kind, sub: 'interfaces', ...x }), no = (kind, key, fact, note) => S(kind + '_DECOY', { key, fact, expected: 'no finding', note });
  // Messages of the link that failed at first and are finished now, with what they wanted to book and what was booked for the same delivery note
  for (const x of db.query(`SELECT i.DOCNUM n,i.CREDAT d,i.STATUS s,i.SNDPRN p,i.MESTYP t FROM EDIDC i WHERE i.MANDT=? AND i.DIRECT='2' AND i.MESTYP IN ('WMMBXY','MBGMCR') AND i.STATUS IN ('53','68') AND EXISTS (SELECT 1 FROM EDIDS s WHERE s.MANDT=i.MANDT AND s.DOCNUM=i.DOCNUM AND s.STATUS='51') ORDER BY i.CREDAT,i.CRETIM`, db.mandt)) {
    const seg = db.select('EDID4', { DOCNUM: x.n }, { order: 'SEGNUM' }), w = x.t === 'WMMBXY', head = seg.find(s => s.SEGNAM === (w ? 'E1MBXYH' : 'E1BP2017_GM_HEAD_01'))?.SDATA, item = seg.find(s => s.SEGNAM === (w ? 'E1MBXYI' : 'E1BP2017_GM_ITEM_CREATE'))?.SDATA; if (!head || !item) continue; const o = w ? 80 : 78, budat = w ? head.slice(8, 16) : head.slice(0, 8), ref = head.slice(16, 32).trim();
    const rows = db.select('EKBE', { EBELN: item.slice(o, o + 10), EBELP: item.slice(o + 10, o + 15) }), own = x.s === '53' ? db.select('EDIDS', { DOCNUM: x.n, STATUS: '53' })[0]?.STAPA1 : '', back = z => rows.some(y => y.BWART === '102' && y.LFBNR === z.BELNR && y.MENGE === z.MENGE) || db.query('SELECT 1 x FROM MSEG WHERE MANDT=? AND MATNR=? AND SMBLN=? AND SJAHR=? LIMIT 1', db.mandt, z.MATNR, z.BELNR, z.GJAHR).length > 0;
    docs.push({ ...x, ref, budat, own, rows, got: rows.filter(y => y.VGABE === '1' && y.BWART === '101' && y.XBLNR === ref && !back(y)), bills: rows.filter(y => y.VGABE === '2' && y.SHKZG === 'S' && y.BEWTP !== 'K') });
  }
  // 1. Spells of trouble: failed messages whose receipts came two days later or more, and bills that lost their discount or cost interest because of it
  const spells = [], hit = new Set(), firm = b => { const h = db.one('RBKP', { BELNR: b.BELNR, GJAHR: b.GJAHR }), f = h && !h.STBLG && books(db, 'RMRP', b.BELNR + b.GJAHR); return f && { h, f, item: db.select('BSAK', { BUKRS: f.BUKRS, LIFNR: h.LIFNR, BELNR: f.BELNR, GJAHR: f.GJAHR }, { limit: 1 })[0], paid: cleared(db, 'BSAK', f.BUKRS, h.LIFNR, f) }; };
  for (const x of docs) { const l = spells.at(-1); if (l && l[0].p === x.p && daysBetween(l.at(-1).d, x.d) <= 3) l.push(x); else spells.push([x]); }
  for (const l of spells) {
    const steps = [], loss = []; let blocked = 0; for (const x of l) for (const g of x.got) { if (daysBetween(x.d, g.CPUDT) < 2) continue; for (const b of x.bills) { if (b.CPUDT >= g.CPUDT) continue; const y = firm(b); if (!y?.item || !y.paid) continue; const { item, h } = y, net = addDays(item.ZFBDT, item.ZBD1T), could = item.ZBD1P ? r2((item.SKFBT || item.WRBTR) * item.ZBD1P / 100 - item.SKNTO) : 0;
      const note = db.select('BSIK', { BUKRS: y.f.BUKRS, LIFNR: h.LIFNR, BLART: 'KR' }).concat(db.select('BSAK', { BUKRS: y.f.BUKRS, LIFNR: h.LIFNR, BLART: 'KR' })).find(k => k.BUDAT > item.AUGDT && db.select('BSEG', { BUKRS: k.BUKRS, BELNR: k.BELNR, GJAHR: k.GJAHR }).some(z => z.ZUONR === h.XBLNR && z.KOART === 'S')), more = (item.AUGDT > net && could > 0 ? could : 0) + (note ? note.DMBTR : 0); if (!more) continue;
      blocked++; loss.push(more); steps.push([x.d, `EDIDC:${x.n}`], [b.BUDAT, `RBKP:${b.BELNR}/${b.GJAHR}`], [g.CPUDT, `MKPF:${g.BELNR}/${g.GJAHR}`], [y.paid.day, y.paid.step]); if (note) steps.push([note.BUDAT, `BKPF:${note.BUKRS}/${note.BELNR}/${note.GJAHR}`]); } }
    if (!loss.length) continue; const key = `${l[0].p}/${l[0].d}`, first = steps[0][1]; for (const x of l) hit.add(x.n); S(LATE, { key, amount: sums(loss), chain: chain(first, steps), fact: `${l.length} messages of the warehouse link failed from ${l[0].d} on, the receipts were booked weeks later`, note: `${blocked} bills waited for the receipt and were paid too late: discount lost or interest charged` });
  }
  const calm = { soon: 'processed again the next morning, before the bills came; every discount was taken', 'bills later': 'the bills came after the receipts, so none of them had to wait', 'long terms': 'the suppliers have 30 days and more and no discount; the receipts were there long before the bills were due' };
  for (const s of X.spells) if (calm[s.how] && s.notes?.length && !s.notes.some(n => hit.has(n.docnum))) no(LATE, `WMSPRD/${s.notes.map(n => n.d).sort()[0]}`, 'messages of the warehouse link that failed for some days', calm[s.how]);
  // 2. The same delivery by hand and by message
  const two = new Set(); for (const x of docs) { if (x.s !== '53') continue; const mine = x.got.find(g => g.BELNR === x.own), hand = x.got.find(g => g !== mine && g.CPUDT + g.CPUTM < (mine?.CPUDT + mine?.CPUTM)); if (!mine || !hand) continue; two.add(x.n);
    const bills = x.bills.flatMap(b => { const y = firm(b); return y ? [[b.BUDAT, `RBKP:${b.BELNR}/${b.GJAHR}`], ...(y.paid ? [[y.paid.day, y.paid.step]] : [])] : []; }), lost = db.query(`SELECT m.MBLNR b,m.MJAHR j,k.BUDAT d FROM MSEG m JOIN MKPF k ON k.MANDT=m.MANDT AND k.MBLNR=m.MBLNR AND k.MJAHR=m.MJAHR WHERE m.MANDT=? AND m.MATNR=? AND m.WERKS=? AND m.SOBKZ='' AND m.BWART='702' AND m.MENGE=? AND k.BUDAT>=? ORDER BY k.BUDAT LIMIT 1`, db.mandt, mine.MATNR, mine.WERKS, mine.MENGE, mine.BUDAT)[0], kp = x.rows.find(y => y.VGABE === '2' && y.BEWTP === 'K');
    S(TWICE, { key: x.n, amount: mine.DMBTR, chain: chain(`EDIDC:${x.n}`, [[hand.BUDAT, `MKPF:${hand.BELNR}/${hand.GJAHR}`], [mine.BUDAT, `MKPF:${mine.BELNR}/${mine.GJAHR}`], ...bills, ...(lost ? [[lost.d, `MKPF:${lost.b}/${lost.j}`]] : []), ...(kp ? [[kp.BUDAT, `RBKP:${kp.BELNR}/${kp.GJAHR}`]] : [])]), fact: `delivery ${x.ref} was booked by hand (${hand.BELNR}) and by the message (${mine.BELNR})`, note: lost ? 'a count wrote off the goods that never came twice' : 'stock and clearing account are too high' }); }
  const once = { seen: 'the storeman saw it and cancelled one the next day', closed: 'the message was ended by hand and never processed', 'two notes': 'two delivery notes: the supplier sent the order in two equal parts, and billed both' };
  for (const w of X.double) if (once[w.how] && w.done && w.note.docnum && !two.has(w.note.docnum)) no(TWICE, w.note.docnum, w.how === 'two notes' ? 'the same quantity booked twice for one order in some days' : 'a delivery booked by hand and by the message', once[w.how]);
  // 3. Goods of the old month in the new one, while the bill is in the old one
  const late = new Set(); for (const x of docs) { const g = x.s === '53' && x.got.find(g => g.BELNR === x.own); if (!g || g.BUDAT.slice(0, 6) <= x.budat.slice(0, 6)) continue; const b = x.bills.find(b => b.BUDAT.slice(0, 6) === x.budat.slice(0, 6)); if (!b) continue; late.add(x.n); const y = firm(b);
    S(MONTH, { key: x.n, amount: g.DMBTR, chain: chain(`EDIDC:${x.n}`, [[b.BUDAT, `RBKP:${b.BELNR}/${b.GJAHR}`], [b.BUDAT + 'x', y && `BKPF:${y.f.BUKRS}/${y.f.BELNR}/${y.f.GJAHR}`], [g.BUDAT, `MKPF:${g.BELNR}/${g.GJAHR}`], ...(y?.paid ? [[y.paid.day, y.paid.step]] : [])]), fact: `goods came on ${x.budat}, the receipt is booked on ${g.BUDAT}, the bill on ${b.BUDAT}`, note: 'at the end of the month the stock was too low and the clearing account showed a bill without goods' }); }
  const fine = { right: 'the receipt kept the posting date of the old month', both: 'the bill came in the new month as well, so receipt and bill are in the same one', again: 'taken back the same day and entered again with the posting date of the old month' };
  for (const w of X.month) if (fine[w.how] && w.done && w.note.docnum && !late.has(w.note.docnum)) no(MONTH, w.note.docnum, 'a message from the last days of a month, processed in the next month', fine[w.how]);
}
export default { kinds: [LATE, TWICE, MONTH], needs: ['finance', 'logistics', 'edges'], master, history, after, derive, verify: nothingBad(NR) };
