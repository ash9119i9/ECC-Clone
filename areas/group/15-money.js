// The money of the new plants: customers pay their invoices (by advice at the desk or on the bank statement), pay less, too late or not at all, and what finance does every month because of these plants.
// Payment runs for suppliers (F110), reminders (F150), the statement itself (FF_5) and the monthly tax payment are jobs of the whole company code 1000. They take the new plants along.
import { ACC } from '../../setup/company.js';
import { addDays, daysBetween, pad, r2, sum, weekday } from '../../core/util.js';
import { glAccount, put } from '../kit.js';
import { onCleared } from '../finance/bank.js';
import { get as one } from '../sales/document.js';
import { TRANSIT } from './13-selling.js';

const TERMS = { '0001': 0, Z015: 15, Z030: 30, Z045: 45, Z060: 60, Z210: 45 }, BONUS = '0000880150', OWED = '0000193150', BAD = '0000209100';
// What the bank clears by itself lowers the credit exposure at once, as a payment typed in at the desk does
onCleared.push((ctx, { bukrs, kunnr, dmbtr }) => { if (ctx.sys.scale !== 'large' || bukrs !== '1000') return; const { db } = ctx, a = one(db, 'KNKK', { KUNNR: kunnr, KKBER: '1000' }, 'KNKLI')?.KNKLI || kunnr, k = one(db, 'KNKK', { KUNNR: a, KKBER: '1000' }, 'SKFOR'); if (k) db.update('KNKK', { KUNNR: a, KKBER: '1000' }, { SKFOR: r2(k.SKFOR - dmbtr) }); });

function customizing(sys) {
  glAccount(sys, { saknr: 880150, text: 'Dealer incentives', fstag: 'G001', bukrs: '1000' }); glAccount(sys, { saknr: 193150, text: 'Provision for dealer incentives', type: 'B', bukrs: '1000' });
  put(sys, 'T028G', { VGTYP: 'RPIN940', VGEXT: 'NCOL', VOZPM: '+', VGINT: 'CUST', INTAG: '021' }); put(sys, 'T028D', { VGINT: 'CUST' });
}

function history(h) {
  const { sys, c, q, last, rng, run, off, workday, clock, plan, posted, mostly } = h, { db } = sys, U = h.U, by = U.by, G = h.group, from = c.start, known = G.byCustomer || new Map(G.customers.map(x => [x.kunnr, x])), C = { bukrs: '1000' };
  const rows = x => db.select('BSID', { BUKRS: '1000', KUNNR: x.kunnr, UMSKS: '' }, { order: 'BUDAT, BELNR, BUZEI' }), ref = i => ({ belnr: i.BELNR, gjahr: i.GJAHR, buzei: i.BUZEI }), ar = () => mostly(by.ar), utr = x => rng.pick(['UTR', 'NEFT', 'RTGS', 'CHQ']) + pad(rng.int(1, 9999999), 7), waiting = new Map(), talk = new Set();
  for (const x of known.values()) { x.wire = rng.chance(0.42); x.dow = 1 + rng.int(0, 4); x.odd = rng.int(0, 1); x.shy = x.pay?.short === true || (typeof x.pay?.short === 'number' && rng.chance(x.pay.short)); x.round = x.pay?.round ?? rng.chance(0.08); }
  const stops = new Set(rng.shuffle([...known.values()].filter(x => x.share > 0)).slice(0, Math.max(1, Math.round(known.size / 260))).map(x => x.kunnr));

  // ---------- When an invoice is paid. Customers pay on a day of the week, small ones every second week, and everything that is due together.
  function owed(e, i, x) {
    if (rng.chance(0.006)) return; const p = x.pay || { late: 10, spread: 5 }, net = addDays(i.fkdat, TERMS[i.zterm] ?? 30); let d = p.disc && i.zterm === 'Z210' ? addDays(i.fkdat, rng.int(4, 10)) : addDays(net, Math.round((p.late || 0) + (rng.next() - 0.4) * 2 * (p.spread || 3))); if (d <= e.date) d = addDays(e.date, 1);
    while (weekday(d) !== x.dow || Math.floor(daysBetween(from, d) / 7) % 2 !== x.odd && x.lot < 1.6 && !p.disc) d = addDays(d, 1); d = workday(d); if (d > last) return; const k = x.kunnr + d; if (!waiting.has(k)) { waiting.set(k, []); q.push(d, clock(), f => { const l = waiting.get(k); waiting.delete(k); pay(f, x, l); }); } waiting.get(k).push(i.vbeln);
  }
  function pay(e, x, list) {
    if (x.stopped) return; const all = rows(x).filter(i => i.BUDAT <= e.date && !talk.has(i.BELNR)), due = all.filter(i => i.SHKZG === 'S' && list.includes(i.BELNR)); if (!due.length) return; const gross = r2(sum(due, i => i.WRBTR)), own = new Set(due.map(i => i.BELNR)), minus = []; let less = 0;
    for (const i of all) if (i.SHKZG === 'H' && (own.has(i.REBZG) || (!i.REBZG && !x.forgets && rng.chance(0.75))) && less + i.WRBTR < gross * 0.8) { less = r2(less + i.WRBTR); minus.push(i); }
    const take = [...due, ...minus], items = take.map(ref), y = rng.next(), main = due[0]; let amount = r2(gross - less), rest = 0; if (x.pay?.disc) due.forEach((i, n) => { if (i.ZBD1P && e.date <= addDays(i.ZFBDT, i.ZBD1T + 3)) { items[n].disc = r2(i.WRBTR * i.ZBD1P / 100); amount = r2(amount - items[n].disc); } }); const again = (days, b) => plan(e, days, f => pay(f, x, [b]));
    if (x.shy && y < 0.14 && !items[0].disc && main.WRBTR > 5000 && !minus.some(m => m.REBZG === main.BELNR)) { rest = r2(main.WRBTR * rng.int(10, 90) / 1000); items[0].residual = rest; items[0].rstgr = rng.pick(['001', '002', '002', '004', '005']); amount = r2(amount - rest); }
    else if (x.round && y < 0.5 && amount > 30000 && take.length === 1 && !items[0].disc) { const step = amount > 200000 ? 50000 : 10000, v = Math.floor(amount / step) * step; if (v < amount && v > 0) { items[0].partial = v; amount = v; again(rng.int(8, 30), main.BELNR); } }
    else if (y > 0.985 && amount > 40000 && take.length === 1 && !items[0].disc) { items[0].partial = r2(Math.round(amount / 2000) * 1000); amount = items[0].partial; again(rng.int(10, 40), main.BELNR); }
    else if (y > 0.955 && amount > 20000 && !x.wire) amount = r2(amount - rng.int(1, 15));
    else if (y > 0.948) { const r = run(e, 'F-28', ar(), { ...C, kunnr: x.kunnr, budat: posted(e, take.map(i => i.BUDAT).sort().at(-1)), xblnr: utr(), waers: 'INR', items: [], amount: gross, text: 'Payment without advice' }); if (r.ok && rng.chance(0.96)) plan(e, rng.int(3, 20), f => assign(f, x)); else if (r.ok) talk.add(r.result.belnr); return; }
    if (amount <= 0) return; if (x.wire && !rest && !items.some(i => i.partial || i.disc) && take.length < 24 && take.every(i => i.XBLNR && /\d{5}/.test(i.XBLNR))) return wire(e, x, take, amount);
    const r = run(e, 'F-28', ar(), { ...C, kunnr: x.kunnr, budat: posted(e, take.map(i => i.BUDAT).sort().at(-1)), bldat: addDays(e.date, -rng.int(0, 2)), xblnr: utr(), waers: 'INR', items, amount }); if (r.ok && rest) dispute(e, x, r.result, rest, main);
  }
  // The money simply arrives at the bank. The statement clears the invoices named in the text. Now and then the text is of no use, or the amount doesn't fit: then somebody finishes the line.
  function wire(e, x, take, amount) {
    const bad = rng.chance(0.05), text = bad ? [rng.pick(['NEFT', 'RTGS', 'IMPS']) + ' ' + x.name.toUpperCase().slice(0, 40)] : [], names = bad ? [] : take.map(i => i.XBLNR.replace(/^0+(?=\d{5})/, m => m)); for (let i = 0; i < names.length; i += 5) text.push(names.slice(i, i + 5).join(' ')); if (!bad) text.push(x.name.slice(0, 60));
    for (const i of take) talk.add(i.BELNR); const ev = { date: e.date, int: 'CUST', amount, partner: x.name.slice(0, 55), text }; ((sys.bank ||= {})['1000'] ||= { events: [] }).events.push(ev);
    const look = (f, n) => {
      if (!ev.found) return n < 6 && plan(f, 3, g => look(g, n + 1)); for (const i of take) talk.delete(i.BELNR); const l = db.one('FEBEP', { KUKEY: ev.found.kukey, ESNUM: ev.found.esnum }); if (!l || l.EPERL) return; const now = rows(x), items = take.map(i => now.find(z => z.BELNR === i.BELNR && z.GJAHR === i.GJAHR && z.BUZEI === i.BUZEI)).filter(Boolean);
      const fits = items.length && r2(sum(items, i => i.SHKZG === 'S' ? i.WRBTR : -i.WRBTR)) === amount, r = run(f, 'FEBAN', U.accountant, { kukey: ev.found.kukey, esnum: ev.found.esnum, budat: f.date, blart: 'DZ', auglv: 'EINGZAHL', kunnr: x.kunnr, text: 'Incoming payment', items: fits ? items.map(i => ({ table: 'BSID', ...ref(i) })) : [], lines: fits ? [] : [{ koart: 'D', bschl: '15', kunnr: x.kunnr, shkzg: 'H', wrbtr: amount, zfbdt: f.date }] }); if (r.ok && !fits) plan(f, rng.int(2, 12), g => assign(g, x));
    }; plan(e, 8, f => look(f, 0));
  }
  function assign(e, x) { // money without a note is set against the oldest invoices
    const l = rows(x).filter(i => !talk.has(i.BELNR) && i.BUDAT <= e.date), minus = l.filter(i => i.SHKZG === 'H'), have = sum(minus, i => i.WRBTR); if (!minus.length) return; const plus = []; let v = 0; for (const i of l.filter(i => i.SHKZG === 'S')) { if (v >= have) break; plus.push(i); v += i.WRBTR; } if (plus.length) run(e, 'F-32', ar(), { ...C, kunnr: x.kunnr, budat: e.date, residual: true, items: [...minus, ...plus].map(ref) });
  }
  function dispute(e, x, doc, v, main) { // the rest of a payment that was too small: credited, paid later, written off, or left lying
    talk.add(doc.belnr); const y = rng.next(), item = () => db.select('BSID', { BUKRS: '1000', KUNNR: x.kunnr, BELNR: doc.belnr, SHKZG: 'S' })[0];
    if (y < 0.45 && main.VBELN) plan(e, rng.int(6, 40), f => { if (item() && G.memo(f, main.VBELN, x, 'G2', '103', r2(v / 1.18))) plan(f, rng.int(12, 25), g => { const a = item(), m = db.select('BSID', { BUKRS: '1000', KUNNR: x.kunnr, SHKZG: 'H', BLART: 'RV', BUDAT: { op: '>=', v: f.date } }).find(i => Math.abs(i.WRBTR - v) < Math.max(3, v * 0.1)); if (a && m) run(g, 'F-32', ar(), { ...C, kunnr: x.kunnr, budat: g.date, residual: true, items: [ref(a), ref(m)] }); }); });
    else if (y < 0.8) plan(e, rng.int(10, 70), f => { const a = item(); if (a && !x.stopped) run(f, 'F-28', ar(), { ...C, kunnr: x.kunnr, budat: f.date, waers: a.WAERS, amount: a.WRBTR, xblnr: utr(), items: [ref(a)] }); });
    else if (y < 0.94) plan(e, rng.int(120, 260), f => { const a = item(); if (a) run(f, 'F-30', by.ar[0], { ...C, kunnr: x.kunnr, budat: f.date, hkont: BAD, text: 'Difference written off', items: [ref(a)] }); });
  }
  (G.after ||= []).push((e, i) => { const x = known.get(i.kunnr); if (x) owed(e, i, x); });
  for (const x of known.values()) for (const i of db.select('BSID', { BUKRS: '1000', KUNNR: x.kunnr, SHKZG: 'S', BUDAT: { op: '<', v: from } }, { order: 'BUDAT, BELNR' })) if (daysBetween(i.BUDAT, from) < 170) owed({ date: from, time: '080000' }, { vbeln: i.BELNR, fkdat: +i.ZFBDT ? i.ZFBDT : i.BUDAT, zterm: i.ZTERM }, x);
  for (const x of rng.shuffle([...known.values()]).slice(0, Math.round(known.size / 90))) x.forgets = true;

  // ---------- A few customers stop paying: no more orders, no credit, and at last part of it is lost
  for (const k of stops) { const span = daysBetween(from, last); if (!rng.chance(Math.min(1, span / 730))) continue; q.push(workday(addDays(from, rng.int(20, Math.max(21, span - 5)))), clock(), e => { const x = known.get(k); x.stopped = true; run(e, 'XD05', U.masterData[0], { kunnr: k, aufsd: '01' }); run(e, 'FD32', mostly(by.credit), { kunnr: k, blocked: true, limit: 0 }); if (rng.chance(0.65)) plan(e, rng.int(150, 260), f => { const l = rows(x).slice(0, 15); if (sum(l, i => i.SHKZG === 'S' ? i.DMBTR : -i.DMBTR) > 0) run(f, 'F-30', by.ar[0], { ...C, kunnr: k, budat: f.date, hkont: BAD, text: 'Bad debt', items: l.map(ref) }); }); }); }

  // ---------- Every month
  const sold = new Map(), ends = []; for (let d = from; d <= last; d = addDays(d, 1)) if (addDays(d, 1).slice(6) === '01') ends.push(d);
  for (const end of ends) {
    // Incentive for the dealers: what a plant sold this month, half a percent and more, is set aside
    q.push(end, '1820' + pad(rng.int(0, 59), 2), e => { const items = []; for (const s of G.shops || []) { const v = s.value - (sold.get(s.w) || 0); sold.set(s.w, s.value); const set = r2(Math.round(v * (s.rate ||= rng.int(5, 11) / 1000) / 10) * 10); if (set > 0) items.push({ hkont: BONUS, shkzg: 'S', wrbtr: set, prctr: s.p.prctr, zuonr: s.w, sgtxt: `Incentive ${s.p.town} ${end.slice(4, 6)}/${end.slice(0, 4)}` }); } if (items.length) run(e, 'FB50', U.accountant, { ...C, budat: end, text: 'Dealer incentives ' + end.slice(4, 6), items: [...items, { hkont: OWED, shkzg: 'H', wrbtr: r2(sum(items, i => i.wrbtr)) }] }); });
    // Tax on transfers whose receipt is booked is cleared by purchase order
    const d = workday(addDays(end, 3)); if (d <= last) q.push(d, '2130' + pad(rng.int(0, 59), 2), e => run(e, 'F.13', U.batch, { ...C, budat: e.date, hkont: TRANSIT }));
    // Every third month the best dealers get their incentive as a credit memo on their account
    if (+end.slice(4, 6) % 3 === 0) { const d2 = workday(addDays(end, 12)); if (d2 <= last) q.push(d2, clock(), e => { for (const s of G.shops || []) { const l = s.buyers.map(([x]) => x).filter(x => !x.stopped && x.vtweg === '10').sort((a, b) => b.share - a.share).slice(0, 3 + Math.round(4 * s.p.weight)); if (!l.length || !s.rate) continue; const part = sum(l, x => x.share); s.paid ||= 0; const left = r2((s.value - s.paid) * s.rate * 0.62); s.paid = s.value; for (const x of l) { const v = Math.round(left * x.share / part / 10) * 10; if (v > 500) run(e, 'F-27', ar(), { ...C, kunnr: x.kunnr, bldat: e.date, budat: e.date, xblnr: `INC/${e.date.slice(2, 4)}/${pad(rng.int(1, 99999), 5)}`, waers: 'INR', bktxt: 'Dealer incentive', items: [{ hkont: OWED, wrbtr: v, prctr: s.p.prctr }] }); } } }); }
    // The credit controller looks at the limits of customers that have grown
    const d3 = workday(addDays(end, 8)); if (d3 <= last) q.push(d3, clock(), e => { for (const x of rng.shuffle([...known.values()].filter(x => x.lot > 0.5 && !x.stopped)).slice(0, Math.ceil(known.size / 160))) { const l = one(db, 'KNKK', { KUNNR: x.kunnr, KKBER: '1000' }, 'KLIMK', 'SKFOR', 'SAUFT'); if (!l) continue; const use = (l.SKFOR + l.SAUFT) / (l.KLIMK || 1), limit = Math.round(l.KLIMK * (use > 0.75 ? 1.25 : use < 0.1 ? 0.85 : 1) / 10000) * 10000; if (limit !== l.KLIMK && limit > 0) run(e, 'FD32', mostly(by.credit), { kunnr: x.kunnr, limit, review: addDays(e.date, 365) }); } });
  }
}

function verify(sys, c, assert) {
  const { db } = sys, M = db.mandt, n = (s, ...a) => db.query(s, ...a)[0].n, w = `SELECT "KUNNR" FROM "KNA1" WHERE "KUNNR" IN (${sys.group.customers.map(x => `'${x.kunnr}'`).join()})`; if (daysBetween(c.start, sys.now || c.end) < 50) return;
  assert.ok(n(`SELECT COUNT(*) n FROM "BSAD" WHERE "MANDT"=? AND "BUKRS"='1000' AND "BLART"='RV' AND "KUNNR" IN (${w})`, M) > 0, 'customers of the new plants pay');
  assert.ok(n(`SELECT COUNT(*) n FROM "FEBEP" WHERE "MANDT"=? AND "VGINT"='CUST' AND "AVKON" IN (${w})`, M) > 0, 'customers of the new plants are on the bank statement');
}
export default { customizing, history, verify };
