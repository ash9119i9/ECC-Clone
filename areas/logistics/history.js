// What logistics does in two years, on top of plain buying. It draws from a random stream of its own.
import { addDays, daysBetween, pad, r2, r3, sum, weekday } from '../../core/util.js';
import { homeTax } from '../../modules/fi-gst.js';
import { warehouseView } from './master.js';
import { WH, WH_LGORT, WH_PLANT } from './customizing.js';
const WHOLE = new Set(['EA', 'PC', 'NOS', 'ST', 'ROL', 'SET', 'KAR', 'DR']);

// The stock taken over at the start gets its bins.
export function opening(sys, c) {
  const { db } = sys, eve = addDays(c.start, -1), who = { user: sys.users.by.stores[0], date: eve, time: '040000' }, must = r => { if (!r.ok) throw new Error('Opening of the warehouse: ' + r.message); return r.result; }; let i = 0;
  for (const x of db.select('MARD', { WERKS: WH_PLANT, LGORT: WH_LGORT }, { order: 'MATNR', fields: ['MATNR'] })) if (!db.count('MLGN', { MATNR: x.MATNR, LGNUM: WH })) warehouseView(db, { matnr: x.MATNR, meins: db.one('MARA', { MATNR: x.MATNR }).MEINS, price: db.one('MBEW', { MATNR: x.MATNR, BWKEY: WH_PLANT, BWTAR: '' })?.VERPR || 0 }, ++i);
  const open = db.select('LTBK', { LGNUM: WH, STATU: '' }, { order: 'TBNUM', fields: ['TBNUM'] }).map(x => x.TBNUM); if (open.length) must(sys.run('LT12', who, { lgnum: WH, tanum: must(sys.run('LT04', who, { lgnum: WH, tbnum: open })).tanum }));
}

export function history(h) {
  const { sys, c, q, last, U, m, run, off, workday, clock, plan, posted, mostly, vendors, mats, release, stock, later, before, rng: r } = h, { db } = sys, L = m.logistics, by = U.by, N = L.notes = { freightTwice: [], freightTwo: [], undecided: new Set(), forgotten: new Set(), lost: new Set(), counter: null };
  if (process.env.ECC_LOGISTICS_HISTORY === 'off') return;
  const at = (d, fn) => { if (d <= last && !off(d)) q.push(d, clock(), fn); }, dates = []; for (let d = c.start; d <= last; d = addDays(d, 1)) if (!off(d)) dates.push(d);
  const all = []; for (let d = before.month; d < c.start; d = addDays(d, 1)) if (!off(d)) all.push(d); all.push(...dates); // with the month before, for what came in then
  const often = (perYear, fn, rnd = r) => { for (const d of dates) { let n = perYear / 300; while (n > 0 && rnd.chance(Math.min(1, n))) { at(d, fn); n -= 1; } } }; // about this many times a year
  const draw = (n, lo, hi) => { const s = new Set(); while (s.size < n) s.add(r.int(lo, hi)); return s; };
  const known = new Set(sys.truth.filter(t => t.sub === 'master').flatMap(t => t.key.split('+'))), store = werks => mostly(U.warehouse[werks]), centres = m.costCentres.filter(k => (k.bukrs || '1000') === '1000'), kostl = () => r.pick(centres).kostl;
  const buyer = lifnr => U.buyers[parseInt(lifnr, 10) % U.buyers.length], ref = e => r.pick(['INV', 'GST/', 'B-', 'TI', '']) + e.date.slice(2, 4) + pad(r.int(1, 99999), 5), lgortOf = matnr => mats.get(matnr).lgort || '0001', ready = (s, d) => [s, vendors.get(s.lifnr), mats.get(s.matnr)].every(x => !x || !x.from || x.from <= d);
  const free = (matnr, werks, lgort) => db.one('MARD', { MATNR: matnr, WERKS: werks, LGORT: lgort })?.LABST || 0, whole = (n, unit) => WHOLE.has(unit) ? Math.max(1, Math.round(n)) : r3(Math.max(0.1, Math.round(n * 10) / 10));
  // With production, raw material of the factory is bought for its bills of material only
  const parts = m.production?.used, idle = s => parts && s.werks === '1010' && ['ROH', 'VERP'].includes(mats.get(s.matnr).type) && !parts.has(s.matnr);
  const good = m.sources.filter(s => s.esokz === '0' && !idle(s) && vendors.get(s.lifnr).group === 'ZDOM' && !vendors.get(s.lifnr).avoid && !known.has(s.lifnr) && !known.has(s.matnr) && s.werks !== '2010' && !(s.from >= c.start) && !(mats.get(s.matnr).from >= c.start) && !(vendors.get(s.lifnr).from >= c.start));

  // How much of a material is wanted now. Materials that the planning run takes care of are wanted when it asks for them. What was ordered without its requisition counts too, and nobody wants a part that no bill of material uses.
  const need = (matnr, werks, early) => {
    const x = stock.get(matnr, werks); if (x) return stock.short(x, early); if (idle({ matnr, werks })) return 0;
    const asked = db.query(`SELECT SUM("MENGE"-"BSMNG") n FROM "EBAN" WHERE "MANDT"=? AND "MATNR"=? AND "WERKS"=? AND "ESTKZ"='B' AND "EBAKZ"='' AND "LOEKZ"='' AND "LFDAT"<=?`, db.mandt, matnr, werks, addDays(sys.now, 45))[0].n || 0; if (!asked) return 0;
    return Math.max(0, r3(asked - (db.query(`SELECT SUM("MENGE"*"UMREZ"/"UMREN") n FROM "EKPO" WHERE "MANDT"=? AND "MATNR"=? AND "WERKS"=? AND "BSTYP"='F' AND "BANFN"='' AND "LOEKZ"='' AND "ELIKZ"='' AND "AEDAT">=?`, db.mandt, matnr, werks, addDays(sys.now, -45))[0].n || 0)));
  };
  const hold = (matnr, werks, share) => { const x = stock.get(matnr, werks); if (x) x.hold = Math.min(x.hold ?? 1, share); };
  // The slip of the stores: who takes it, and who signs for it
  const slip = (matnr, werks, lgort) => { const kostl = stock.centre(r, mats.get(matnr)?.matkl, werks); return { kostl, ...(lgort === '0003' && { WEMPF: stock.person(r, kostl) }) }; };

  // ---------- One order: approval, confirmation, receipt, bill, use ----------
  function buy(e, p, o = {}) {
    const user = o.user || buyer(p.lifnr), x = run(e, 'ME21N', user, { bedat: e.date, ...p }); if (!x.ok) return null; return follow(e, x.result.ebeln, user, o);
  }
  function follow(e, ebeln, user, o = {}) {
    const items = db.select('EKPO', { EBELN: ebeln }, { order: 'EBELP' }).map(i => ({ ebelp: i.EBELP, q: i.MENGE, i, got: 0 })), plifz = Math.max(...items.map(x => x.i.PLIFZ), 3), po = { ebeln, bukrs: '1000', items, lifnr: db.one('EKKO', { EBELN: ebeln }).LIFNR, user, o }; if (o.early) o.early(po); for (const it of items) if (it.i.MATNR && !it.i.KNTTP) stock.expect(it.i.MATNR, it.i.WERKS, () => toBase(it.i, r3(it.q - it.got)), addDays(e.date, plifz * 1.5 + 25));
    release(e, po, f => {
      const wait = Math.max(1, Math.round(plifz * (r.chance(0.15) ? 0.4 + r.next() * 0.4 : 0.85 + r.next() * r.next() * 0.9)) - daysBetween(e.date, f.date)); if (r.chance(0.3)) plan(f, r.int(1, 3), g => run(g, 'ME22N', user, { ebeln, items: items.map(i => ({ ebelp: i.ebelp, confirm: { eindt: addDays(f.date, wait), menge: i.q, xblnr: 'OA' + pad(r.int(1, 99999), 5) } })) }));
      plan(f, wait, g => receive(g, po, r.chance(0.07) ? 0.5 : 1));
    }); return po;
  }
  function receive(e, po, share = 1) {
    const list = po.items.map(it => ({ it, n: share < 1 ? Math.min(r3(it.q - it.got), whole(it.q * share, it.i.MEINS)) : r3(it.q - it.got) })).filter(x => x.n > 0); if (!list.length) return; if (db.one('EKKO', { EBELN: po.ebeln }).FRGKE === 'B') return plan(e, 2, f => receive(f, po, share));
    const life = matnr => db.one('MARA', { MATNR: matnr })?.MHDHB, x = run(e, 'MIGO', store(list[0].it.i.WERKS), { bwart: '101', budat: posted(e, db.one('EKKO', { EBELN: po.ebeln }).BEDAT), bldat: e.date, xblnr: 'DN' + pad(r.int(1, 9999999), 7), items: list.map(({ it, n }) => ({ ebeln: po.ebeln, ebelp: it.ebelp, menge: n, lgort: it.i.LGORT, ...(life(it.i.MATNR) ? { hsdat: addDays(e.date, -r.int(5, 70)), licha: 'L' + pad(r.int(1, 99999), 5) } : { licha: db.one('MARA', { MATNR: it.i.MATNR })?.XCHPF ? 'H' + pad(r.int(1, 99999), 5) : undefined }) })) }); if (!x.ok) return;
    for (const { it, n } of list) it.got = r3(it.got + n); if (list.some(({ it }) => it.got < it.q)) plan(e, r.int(5, 20), f => receive(f, po)); if (!po.o.noBill) plan(e, r.int(2, 28), f => bill(f, po, list, x.result));
  }
  const toBase = (i, n) => r3(n * i.UMREZ / i.UMREN);
  function bill(e, po, list, gr) {
    const x = run(e, 'MIRO', mostly(U.ap), { bukrs: '1000', lifnr: po.lifnr, bldat: addDays(e.date, -r.int(0, 2)), budat: e.date, xblnr: ref(e), ...(r.chance(0.04) && { beznk: r.int(3, 30) * 100 }), items: list.map(({ it, n }, j) => ({ ebeln: po.ebeln, ebelp: it.ebelp, menge: n, wrbtr: Math.max(0.01, r2(n * it.i.BPUMZ / it.i.BPUMN * (po.o.right || it.i.NETPR) / it.i.PEINH * (r.chance(0.05) ? 1.03 : 1))), mwskz: it.i.MWSKZ, ...(it.i.WEBRE && { lfbnr: gr.mblnr, lfgja: gr.mjahr, lfpos: gr.lines[j][0] }) })) });
    if (x.ok && x.result.blocked?.length) plan(e, r.int(3, 25), f => db.count('RBKP_BLOCKED', { BELNR: x.result.belnr, GJAHR: x.result.gjahr }) && run(f, 'MRBR', mostly(U.ap), { belnr: x.result.belnr, gjahr: x.result.gjahr })); return x;
  }

  // ---------- Other units ----------
  const unitBuy = (e, u, o, n) => buy(e, { lifnr: u.lifnr, items: [{ matnr: u.matnr, werks: u.werks, lgort: lgortOf(u.matnr), menge: r3(Math.max(u.step, Math.round((n / (u.umrez / (u.umren || 1)) || u.lot * (0.3 + r.next() * 0.5)) / u.step) * u.step)), eindt: addDays(e.date, u.plifz) }] }, o);
  for (const u of L.units) hold(u.matnr, u.werks, 0.6);
  if (L.units.length) often(300, e => { const u = r.shuffle(L.units).find(u => !idle(u) && need(u.matnr, u.werks) > 0.6 * u.umrez / (u.umren || 1)); if (u) unitBuy(e, u, {}, need(u.matnr, u.werks)); });
  for (const u of L.wrong) for (let i = r.int(1, 3); i > 0; i--) { const d = r.pick(dates); if (d < addDays(last, -40) && !idle(u)) at(d, e => unitBuy(e, u, { right: u.umrez === 1000 && u.bprme === 'KG' ? u.right : u.right === u.price ? undefined : u.right })); }
  for (const u of L.odd) for (let i = r.int(2, 4); i > 0; i--) { const d = r.pick(dates); if (!idle(u)) at(d, e => unitBuy(e, u)); }

  // ---------- Contracts ----------
  // Every spring they are renewed, mostly. Some buyers go on with the old one, some do not look at the quantity that is left.
  const wanted = s => { const x = stock.get(s.matnr, s.werks); return !x || (x.src.length && !x.via && x.all * x.price > 60000); };
  // The first ones are one to three years old when our two years begin, for things that were in use by then.
  const inUse = s => [s.from, vendors.get(s.lifnr).from, mats.get(s.matnr).from].map(x => x || '').sort().at(-1), known3 = addDays(c.start, -420), eve = addDays(c.start, -1), need1 = s => m.production?.need?.get(s.matnr) || 0;
  const taken = new Set(), subjects = [], dear = s => mats.get(s.matnr).price > 1500; let heavy = false; /* castings are bought every week, one contract for them is enough */ for (const s of r.shuffle(good.filter(s => mats.get(s.matnr).price > 15 && inUse(s) < known3))) { if (subjects.length >= 17) break; if (taken.has(s.lifnr) || !wanted(s) || dear(s) && heavy) continue; taken.add(s.lifnr); heavy ||= dear(s); const list = good.filter(x => x.lifnr === s.lifnr && x.werks === s.werks && wanted(x) && inUse(x) < known3 && (x === s || !dear(x))).slice(0, r.int(1, 3)); for (const x of list) hold(x.matnr, x.werks, 0.75); subjects.push({ s, list, wk: subjects.length % 6 === 5, every: r.int(16, 34) }); }
  // Those that somebody watches badly are for things that are surely needed again soon.
  const careless = r.int(4, 5), stale = r.int(7, 9), sure = x => { const y = stock.get(x.s.matnr, x.s.werks); return y ? (y.all * y.price) : 0; }; { const l = subjects.filter(x => !x.wk).sort((a, b) => sure(b) - sure(a)).slice(0, careless + stale); subjects.sort((a, b) => l.includes(b) - l.includes(a)); }
  const END = '20250331', YEARS = [['', END], ['20250401', '20260331'], ['20260401', '20270331']];
  const approve = (e, ebeln, tcode, then) => { const k = db.one('EKKO', { EBELN: ebeln }); if (k.FRGKE !== 'B') return then(e); release(e, { ebeln, bukrs: k.BUKRS }, then); };
  const earlier = []; subjects.forEach((x, n) => {
    x.careless = n < careless; x.stale = n >= careless && n < careless + stale; x.lot = x.list.map(s => stock.get(s.matnr, s.werks) ? stock.get(s.matnr, s.werks).all * x.every / 365 : need1(s) ? need1(s) * x.every / 30 : whole(Math.min(mats.get(s.matnr).lot, 90000 / mats.get(s.matnr).price), mats.get(s.matnr).meins)); let now = null;
    // Release orders of the years before: the orders are archived, the contract still counts them
    const first = [...x.list.map(inUse), addDays(c.start, -r.int(380, 1090))].sort().at(-1), begin = addDays(first.slice(0, 6) + '28', 6).slice(0, 6) + '01', old = x.list.map((s, i) => { const l = []; for (let d = addDays(begin, r.int(5, x.every)); d < addDays(before.month, -r.int(3, 20)); d = addDays(d, Math.round(x.every * (0.7 + r.next() * 0.6)))) l.push({ d: workday(d), menge: whole(x.lot[i] * (0.8 + r.next() * 0.4), mats.get(s.matnr).meins) }); return l; });
    YEARS.forEach(([from, to], y) => {
      if (from > last || (x.stale && y === (n % 2 ? 1 : 2)) || (y && !x.stale && r.chance(0.12))) return; const uses = daysBetween(from || before.month, to > last ? '20270331' : to) / x.every;
      const items = x.list.map((s, i) => ({ matnr: s.matnr, werks: s.werks, lgort: lgortOf(s.matnr), menge: whole((y ? 0 : sum(old[i], o => o.menge)) + x.lot[i] * (x.careless ? y ? uses * 0.35 : 0.4 : uses * 1.35), mats.get(s.matnr).meins), netpr: Math.max(0.01, r2(s.netpr * (0.92 + y * 0.03))), peinh: s.peinh || 1, mwskz: s.mwskz })), day = y ? addDays(from, -r.int(0, 9)) : addDays(begin, -r.int(0, 9));
      if (!y) items.forEach((it, i) => old[i].forEach(o => earlier.push({ ...o, x, i, it })));
      q.push(workday(day) > last ? last : workday(day), clock(), e => { const k = run(e, 'ME31K', r.pick(by.sourcing), { bsart: x.wk ? 'WK' : 'MK', lifnr: x.s.lifnr, bukrs: '1000', kdatb: y ? from : begin, kdate: to, ...(x.wk && { ktwrt: Math.round(sum(items, i => i.menge * i.netpr / i.peinh) / 1000) * 1000 || 1000 }), items }); if (!k.ok) return; if (!y) x.ebeln = k.result.ebeln;
        approve(e, k.result.ebeln, 'ME35K', f => { now = { ebeln: k.result.ebeln, from: y ? from : begin, to, items }; if (r.chance(0.6)) run(f, 'ME01', by.sourcing[0], { matnr: items[0].matnr, werks: items[0].werks, rows: [{ lifnr: x.s.lifnr, vdatu: f.date, bdatu: to, flifn: !db.count('EORD', { MATNR: items[0].matnr, WERKS: items[0].werks, FLIFN: 'X' }), ebeln: k.result.ebeln, ebelp: 10, autet: '1' }] }); }); });
    });
    // The orders that were open at the start came from the contract too
    for (const l of before.lines) { const i = x.list.findIndex(s => s.matnr === l.s.matnr && s.werks === l.s.werks); if (i >= 0 && !l.knttp && l.s.esokz === '0') { l.s = x.list[i]; l.contract = () => now && now.ebeln === x.ebeln ? { konnr: x.ebeln, ktpnr: (i + 1) * 10, mwskz: undefined } : null; } }
    for (let d = addDays(c.start, r.int(14, 30)); d <= last; d = addDays(d, r.int(4, 11))) q.push(workday(d) > last ? last : workday(d), clock(), e => {
      if (!now) return; const k = now, late = e.date > k.to; if (late && !x.stale || e.date < k.from || (late && daysBetween(k.to, e.date) > 150)) return; const asks = k.items.map(it => need(it.matnr, it.werks, 1.15)), i = Math.max(0, asks.findIndex(n => n > 0)); if (!(asks[i] > 0)) { if (!late || x.after || daysBetween(k.to, e.date) < 30) return; asks[i] = x.lot[i]; } const it = k.items[i], meins = mats.get(it.matnr).meins; let n = whole(Math.min(asks[i], x.lot[i] * 4), meins);
      const key = { KONNR: k.ebeln, KTPNR: pad((i + 1) * 10, 5), LOEKZ: '' }, left = r3(db.one('EKPO', { EBELN: k.ebeln, EBELP: key.KTPNR }).KTMNG - sum(db.select('EKAB', key), a => a.MENGE));
      if (n > left && !x.careless) { if (r.chance(0.6)) { run(e, 'ME32K', r.pick(by.sourcing), { ebeln: k.ebeln, items: [{ ebelp: key.KTPNR, ktmng: r3(it.menge + n * 6) }] }); it.menge = r3(it.menge + n * 6); if (db.one('EKKO', { EBELN: k.ebeln }).FRGKE === 'B') return approve(e, k.ebeln, 'ME35K', () => {}); } else n = WHOLE.has(meins) ? Math.floor(left) : left; } if (n <= 0) return;
      buy(e, { lifnr: x.s.lifnr, items: [{ konnr: k.ebeln, ktpnr: (i + 1) * 10, werks: it.werks, lgort: it.lgort, menge: n, eindt: addDays(e.date, 10) }] }); if (late) x.after = true;
    });
  });

  const OLD = addDays(c.start, -80), archived = (list, number) => { const work = () => { for (const { d, menge, x, i, it } of list) { if (!x.ebeln) continue; const k = db.one('EKPO', { EBELN: x.ebeln, EBELP: pad((i + 1) * 10, 5) }); db.insert('EKAB', { KONNR: x.ebeln, KTPNR: k.EBELP, EBELN: pad(number(d), 10), EBELP: '00010', BEDAT: d, MENGE: menge, MEINS: k.MEINS, NETWR: r2(menge * k.NETPR / k.PEINH), WAERS: 'INR', WKURS: 1, BUKRS: '1000', WERKS: it.werks, EKORG: '1000', AEDAT: d, BSTYP: 'F' }); } }; if (sys.inLuw) work(); else sys.batch(work); };
  const NR = { OBJECT: 'EINKBELEG', NRRANGENR: '45' }, used = new Set(); earlier.sort((a, b) => a.d < b.d ? 1 : a.d > b.d ? -1 : 0); // about 13 orders a day were written in those years
  q.push(OLD, '010000', () => { const level = +db.one('NRIV', NR).NRLEVEL; archived(earlier.filter(o => o.d < OLD), d => { let nr = level - Math.round(daysBetween(d, OLD) * 13) - r.int(0, 8); while (used.has(nr)) nr--; used.add(nr); return nr; }); });
  for (const o of earlier.filter(o => o.d >= OLD)) q.push(o.d, clock(), () => archived([o], () => { const nr = +db.one('NRIV', NR).NRLEVEL + 1; db.update('NRIV', NR, { NRLEVEL: pad(nr, 20) }); return nr; }));

  // ---------- Scheduling agreements: next month's deliveries every month ----------
  for (const s of r.shuffle(good.filter(s => !taken.has(s.lifnr) && s.werks === '1010' && ['01001', '01003', '03001', '01002'].includes(mats.get(s.matnr).matkl))).slice(0, r.int(4, 6))) {
    const x = mats.get(s.matnr), week = whole(Math.min(x.lot * 0.4, 26000 / x.price), x.meins), lpa = r.chance(0.6); taken.add(s.lifnr);
    plan(before.month, r.int(3, 18), e => { const a = run(e, 'ME31L', r.pick(by.sourcing), { bsart: lpa ? 'LPA' : 'LP', lifnr: s.lifnr, bukrs: '1000', kdatb: e.date, kdate: '20271231', items: [{ matnr: s.matnr, werks: '1010', lgort: lgortOf(s.matnr), menge: week * 140, netpr: Math.max(0.01, r2(s.netpr * 0.95)), peinh: s.peinh || 1, mwskz: s.mwskz, etfz1: 14, etfz2: 30 }] }); if (!a.ok) return; const ebeln = a.result.ebeln;
      approve(e, ebeln, 'ME35L', f => { const i = db.one('EKPO', { EBELN: ebeln }), po = { ebeln, lifnr: s.lifnr, o: {} };
        // As much as was used in the last weeks. In the first months nobody knows yet, later nothing is called when nothing was used.
        const weekly = g => { const row = stock.get(s.matnr, '1010'); if (row) return row.year / 52; if (g.date < addDays(c.start, 60)) return week; return (db.query(`SELECT SUM(CASE WHEN "SHKZG"='H' THEN "MENGE" ELSE -"MENGE" END) n FROM "MSEG" WHERE "MANDT"=? AND "MATNR"=? AND "WERKS"='1010' AND "BWART" IN (${parts ? '' : "'201',"}'261','262') AND "BUDAT_MKPF">=?`, db.mandt, s.matnr, addDays(g.date, -60))[0].n || 0) / 60 * 7 * 0.8; };
        const month = g => { const lines = []; if (weekly(g) <= 0) return plan(addDays(g.date, 30), 0, month); const next = addDays(g.date.slice(0, 6) + '28', 6).slice(0, 6); for (const d of ['04', '11', '18', '25']) if (r.chance(0.93)) lines.push({ eindt: next + d, menge: whole(weekly(g) * (0.7 + r.next() * 0.6), x.meins) });
          const who = by.sourcing[0]; if (lines.length && run(g, 'ME38', who, { ebeln, ebelp: 10, schedule: lines }).ok) { if (lpa) run({ ...g, time: pad(Math.min(235500, +g.time + 400), 6) }, 'ME84', who, { ebeln, ebelp: 10 }); for (const l of lines) plan(l.eindt, r.weighted([[0, 6], [1, 3], [3, 1], [6, 1]]), t => { const y = { it: { ebelp: '00010', q: l.menge, got: 0, i }, n: l.menge }, gr = run(t, 'MIGO', store('1010'), { bwart: '101', budat: t.date, bldat: t.date, xblnr: 'DN' + pad(r.int(1, 9999999), 7), items: [{ ebeln, ebelp: 10, menge: l.menge, lgort: i.LGORT }] }); if (!gr.ok) return; plan(t, r.int(3, 20), u => bill(u, po, [y], gr.result)); }); }
          plan(next + '20', 0, month); }; month(f); }); });
  }

  // ---------- Requests for quotation: three suppliers, the cheapest gets the order ----------
  let collective = 100; often(26, e => {
    const s = r.shuffle(good).find(s => need(s.matnr, s.werks, 1.6) * mats.get(s.matnr).price > 15000); if (!s) return; const x = mats.get(s.matnr), rivals = r.shuffle([...new Set(good.filter(y => mats.get(y.matnr).matkl === x.matkl && y.lifnr !== s.lifnr).map(y => y.lifnr))]).slice(0, r.int(1, 3)), submi = 'Q' + e.date.slice(2, 4) + pad(++collective, 4), n = whole(Math.min(need(s.matnr, s.werks, 1.6), 400000 / x.price), x.meins), who = r.pick(by.sourcing), angdt = addDays(e.date, 14), rfq = [];
    if (!rivals.length) return; for (const [i, lifnr] of [s.lifnr, ...rivals].entries()) { const a = run({ ...e, time: pad(Math.min(235500, +e.time + i * 7), 6) }, 'ME41', who, { lifnr, submi, angdt, items: [{ matnr: s.matnr, werks: s.werks, lgort: lgortOf(s.matnr), menge: n, eindt: addDays(e.date, 45) }] }); if (a.ok) { rfq.push({ ebeln: a.result.ebeln, lifnr }); if (r.chance(0.88)) plan(e, r.int(3, 13), f => run(f, 'ME47', who, { ebeln: a.result.ebeln, ihran: f.date, items: [{ ebelp: 10, netpr: Math.max(0.01, r2(x.price * (0.9 + r.next() * 0.22))) }] })); } }
    plan(e, r.int(15, 22), f => { const list = db.count('EKPO', { EBELN: rfq.map(y => y.ebeln), NETPR: { op: '>', v: 0 } }); if (!list) return; const best = run(f, 'ME49', who, { submi }).result?.ranking[0]; if (!best || r.chance(0.12)) return; const price = db.one('EKPO', { EBELN: best.ebeln }); for (const y of rfq) if (y.ebeln !== best.ebeln) run(f, 'ME47', who, { ebeln: y.ebeln, items: [{ ebelp: 10, abskz: true }] });
      buy(f, { lifnr: best.lifnr, items: [{ matnr: s.matnr, werks: s.werks, lgort: lgortOf(s.matnr), menge: n, netpr: price.NETPR, mwskz: db.one('LFA1', { LIFNR: best.lifnr }).REGIO === db.one('T001W', { WERKS: s.werks }).REGIO ? 'G1' : 'I1', anfnr: best.ebeln, anfps: 10, eindt: addDays(f.date, 14) }] }, { user: who }); });
  });

  // ---------- Requisitions that become orders by themselves on Friday night ----------
  for (const s of L.auto) hold(s.matnr, s.werks, 0.6);
  if (L.auto.length) often(150, e => { const s = r.shuffle(L.auto).find(s => ready(s, e.date) && need(s.matnr, s.werks) > 0); if (!s) return; const x = mats.get(s.matnr), n = need(s.matnr, s.werks); stock.expect(s.matnr, s.werks, () => n, addDays(e.date, 9)); const b = run(e, 'ME51N', r.pick(U.planners.length ? U.planners : U.requesters), { items: [{ matnr: s.matnr, werks: s.werks, lgort: lgortOf(s.matnr), menge: whole(n, x.meins), lfdat: addDays(e.date, 16), ekgrp: x.ekgrp, estkz: 'R' }] }); if (b.ok) plan(e, r.int(0, 3), f => run(f, 'ME57', r.pick(by.sourcing), { banfn: b.result.banfn, flief: s.lifnr })); });
  for (const d of dates) if (new Date(Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6))).getUTCDay() === 5) q.push(d, '2030' + pad(r.int(0, 59), 2), e => { const x = run(e, 'ME59N', U.batch, { ekorg: '1000' }); for (const o of x.result?.orders || []) follow(e, o.ebeln, buyer(o.lifnr)); });
  // For an internal order the head of the department has to agree, above a limit
  const orders = () => db.select('AUFK', { BUKRS: '1000', AUTYP: '01', LOEKZ: '' }, { order: 'AUFNR' }).filter(a => { const st = db.select('JEST', { OBJNR: a.OBJNR, INACT: '' }, { fields: ['STAT'] }).map(x => x.STAT); return st.includes('I0002') && !st.some(x => ['I0045', 'I0046', 'I0043'].includes(x)); });
  often(9, e => { const list = orders(); if (!list.length) return; const s = r.pick(good.filter(s => s.werks === '1010' && mats.get(s.matnr).type === 'ERSA')), x = mats.get(s.matnr), a = r.pick(list), b = run(e, 'ME51N', r.pick(U.requesters), { items: [{ matnr: s.matnr, werks: '1010', knttp: 'F', aufnr: a.AUFNR, menge: whole(r.int(20, 140) * 1000 / x.price, x.meins), ekgrp: x.ekgrp }] }); if (!b.ok) return;
    const go = f => buy(f, { lifnr: s.lifnr, items: [{ banfn: b.result.banfn, bnfpo: 10 }] }); h.approved(e, b.result.banfn, f => plan(f, 1, go), { may: true }); });

  // ---------- Limit orders, free goods, returns ----------
  const small = [...new Set(good.filter(s => ['02004', '02005', '02002'].includes(mats.get(s.matnr).matkl)).map(s => s.lifnr))]; if (small.length) often(10, e => { const lifnr = r.pick(small), limit = r.int(3, 15) * 5000, x = run(e, 'ME21N', buyer(lifnr), { bsart: 'FO', lifnr, bedat: e.date, kdatb: e.date, kdate: addDays(e.date, 180), items: [{ txz01: r.pick(['Small tools, blanket order', 'Hardware, blanket order', 'Electrical consumables']), pstyp: 'B', knttp: 'K', kostl: kostl(), hkont: '0000476000', matkl: '09003', werks: '1010', limit, mwskz: homeTax(db, lifnr, '1010') }] }); if (!x.ok) return; let left = limit;
    release(e, { ebeln: x.result.ebeln, bukrs: '1000' }, f => { for (let i = 1, n = r.int(2, 5); i <= n; i++) plan(f, i * r.int(18, 32), g => { const w = r2(Math.min(left, limit / n * (0.5 + r.next() * 0.45))); if (w < 100) return; left -= w; run(g, 'MIRO', mostly(U.ap), { bukrs: '1000', lifnr, bldat: g.date, budat: g.date, xblnr: ref(g), items: [{ ebeln: x.result.ebeln, ebelp: 10, menge: 1, wrbtr: w, mwskz: homeTax(db, lifnr, '1010') }] }); }); }); });
  often(13, e => { const s = r.pick(good), x = mats.get(s.matnr); buy(e, { lifnr: s.lifnr, items: [{ matnr: s.matnr, werks: s.werks, lgort: lgortOf(s.matnr), menge: whole(Math.min(x.lot * 0.05, 3000 / x.price), x.meins), repos: false, netpr: 0, eindt: addDays(e.date, 7) }] }, { noBill: true }); });
  often(14, e => { const s = r.pick(good), x = mats.get(s.matnr), lgort = lgortOf(s.matnr), have = free(s.matnr, s.werks, lgort); if (have < 5) return; const n = whole(have * 0.08, x.meins), k = run(e, 'ME21N', buyer(s.lifnr), { lifnr: s.lifnr, bedat: e.date, items: [{ matnr: s.matnr, werks: s.werks, lgort, menge: n, retpo: true, eindt: e.date }] }); if (!k.ok) return;
    release(e, { ebeln: k.result.ebeln, bukrs: '1000' }, f => plan(f, r.int(1, 5), g => { if (free(s.matnr, s.werks, lgort) < n) return; const t = run(g, 'MIGO', store(s.werks), { bwart: '161', budat: g.date, bldat: g.date, items: [{ ebeln: k.result.ebeln, ebelp: 10, menge: n, lgort }] }); if (t.ok) plan(g, r.int(5, 25), w => { const i = db.one('EKPO', { EBELN: k.result.ebeln }); run(w, 'MIRO', mostly(U.ap), { credit: true, bukrs: '1000', lifnr: s.lifnr, bldat: w.date, budat: w.date, xblnr: 'CN' + pad(r.int(1, 99999), 5), items: [{ ebeln: i.EBELN, ebelp: 10, menge: n, wrbtr: i.NETWR, mwskz: i.MWSKZ, ...(i.WEBRE && { lfbnr: t.result.mblnr, lfgja: t.result.mjahr, lfpos: 1 }) }] }); }); })); });

  // ---------- Between the plants ----------
  const spares = m.materials.filter(x => x.type === 'ERSA' && x.werks.includes('1010') && x.werks.includes('1020') && !known.has(x.matnr) && !(x.from >= c.start)), lost = new Set(); { const early = dates.filter(d => d > addDays(c.start, 20) && d < addDays(c.end, -100)); for (let i = r.int(2, 4); i > 0 && early.length; i--) lost.add(r.pick(early)); }
  const supplied = stock.rows.filter(x => x.via && !known.has(x.matnr) && !(x.from >= c.start));
  function toDepot(e, gone) {
    const depot = L.depot.filter(x => free(x, '1010', '0002') >= 3 && free(x, '1020', '0002') < 15), list = [], fert = depot.length && r.chance(0.45); if (fert) list.push({ matnr: r.pick(depot), lgort: '0002' });
    else for (const x of r.shuffle(supplied).slice(0, 40)) { if (list.length >= 6) break; const n = stock.short(x, gone ? 9 : 1.1), have = free(x.matnr, '1010', '0003'); if (n > 0 && have > 1) list.push({ matnr: x.matnr, lgort: '0003', want: Math.min(n, have * 0.6) }); } if (!list.length) return;
    for (const x of list) x.menge = whole(x.want ?? Math.min(free(x.matnr, '1010', '0002') * 0.35, 6), mats.get(x.matnr)?.meins || 'EA'); let open = true; for (const x of list) stock.expect(x.matnr, '1020', () => open ? x.menge : 0, addDays(e.date, 12)); const k = run(e, 'ME21N', by.stock[0], { bsart: 'UB', reswk: '1010', ekgrp: '002', bedat: e.date, items: list.map(({ want, ...x }) => ({ ...x, werks: '1020', eindt: addDays(e.date, 3) })) }); if (!k.ok) return; const ebeln = k.result.ebeln;
    plan(e, r.int(0, 2), f => { if (list.some(x => free(x.matnr, '1010', x.lgort) < x.menge)) return; const s = run(f, 'MIGO', store('1010'), { bwart: '351', budat: f.date, bldat: f.date, items: list.map((x, i) => ({ ebeln, ebelp: (i + 1) * 10, menge: x.menge, lgort: x.lgort })) }); if (!s.ok) return; if (gone) return N.lost.add(ebeln);
      plan(f, r.int(1, 4), g => { open = !run(g, 'MIGO', store('1020'), { bwart: '101', budat: g.date, bldat: g.date, items: list.map((x, i) => ({ ebeln, ebelp: (i + 1) * 10, menge: x.menge, lgort: x.lgort })) }).ok; }); });
  }
  // What the depot keeps for the factory goes there when the factory runs low
  const onward = stock.rows.filter(x => x.onward && !known.has(x.matnr) && !(x.from >= c.start));
  function toFactory(e) {
    const list = []; for (const x of r.shuffle(onward)) { if (list.length >= 5) break; const n = stock.short(x.onward, 1.35), have = free(x.matnr, '1020', '0003'); if (n > 0 && have > 1) list.push({ matnr: x.matnr, menge: whole(Math.min(n, have * 0.8), x.meins) }); } if (!list.length) return;
    let open = true; for (const x of list) stock.expect(x.matnr, '1010', () => open ? x.menge : 0, addDays(e.date, 12)); const k = run(e, 'ME21N', by.stock[0], { bsart: 'UB', reswk: '1020', ekgrp: '002', bedat: e.date, items: list.map(x => ({ ...x, werks: '1010', lgort: '0003', eindt: addDays(e.date, 3) })) }); if (!k.ok) return; const ebeln = k.result.ebeln, items = () => list.map((x, i) => ({ ebeln, ebelp: (i + 1) * 10, menge: x.menge, lgort: '0003' }));
    plan(e, r.int(0, 2), f => { if (list.some(x => free(x.matnr, '1020', '0003') < x.menge) || !run(f, 'MIGO', store('1020'), { bwart: '351', budat: f.date, bldat: f.date, items: items() }).ok) return; plan(f, r.int(1, 4), g => { open = !run(g, 'MIGO', store('1010'), { bwart: '101', budat: g.date, bldat: g.date, items: items() }).ok; }); });
  }
  often(110, toFactory);
  often(200, e => toDepot(e)); for (const d of lost) at(d, e => toDepot(e, true));
  // Help from the other plant: it has plenty, we run low
  const some = (from, to) => r.shuffle(spares).find(x => { const a = stock.get(x.matnr, from), b = stock.get(x.matnr, to); return a && b && free(x.matnr, from, '0003') > Math.max(4, a.min * 0.7) && b.max && stock.short(b, 1.8) > 0; });
  often(18, e => { const [a, b] = r.chance(0.5) ? ['1010', '1020'] : ['1020', '1010'], x = some(a, b); if (x) run(e, 'MIGO', store(a), { bwart: '301', budat: e.date, bldat: e.date, items: [{ matnr: x.matnr, werks: a, lgort: '0003', umwrk: b, umlgo: '0003', menge: whole(Math.min(free(x.matnr, a, '0003') * 0.3, stock.short(stock.get(x.matnr, b), 1.8)), x.meins) }] }); });
  often(14, e => { const x = some('1010', '1020'); if (!x) return; const n = whole(Math.min(free(x.matnr, '1010', '0003') * 0.3, stock.short(stock.get(x.matnr, '1020'), 1.8)), x.meins); if (run(e, 'MIGO', store('1010'), { bwart: '303', budat: e.date, bldat: e.date, items: [{ matnr: x.matnr, werks: '1010', lgort: '0003', umwrk: '1020', menge: n }] }).ok) plan(e, r.int(1, 5), f => run(f, 'MIGO', store('1020'), { bwart: '305', budat: f.date, bldat: f.date, items: [{ matnr: x.matnr, werks: '1020', lgort: '0003', menge: n }] })); });
  often(6, e => { const x = r.pick(good.filter(s => mats.get(s.matnr).meins === 'EA' && s.werks === '1010' && !L.batches.includes(s.matnr) && !L.inspected.includes(s.matnr))), a = x && mats.get(x.matnr), b = a && r.shuffle(m.materials.filter(y => y.matkl === a.matkl && y.matnr !== a.matnr && y.meins === a.meins && y.werks.includes('1010') && !L.batches.includes(y.matnr) && !(y.from >= c.start)))[0]; if (!b) return; const have = free(a.matnr, '1010', lgortOf(a.matnr)); if (have > 4) run(e, 'MIGO', store('1010'), { bwart: '309', budat: e.date, bldat: e.date, bktxt: 'Relabelled', items: [{ matnr: a.matnr, werks: '1010', lgort: lgortOf(a.matnr), ummat: b.matnr, umlgo: lgortOf(b.matnr), menge: whole(have * 0.1, a.meins) }] }); });
  // At the depot goods are taken from the shelf before somebody books them there: the storage location goes below zero for some days
  // Leaking drums and rusty bars are blocked, and nobody decides what happens with them until they are out of date. Some are scrapped in time.
  { const early = dates.filter(d => d < addDays(last, -120)), someDays = r.shuffle(early).slice(0, r.int(13, 15)).sort(); let kept = 0; for (const d of someDays) at(d, e => {
    const b = r.shuffle(db.query(`SELECT b.MATNR m,b.WERKS w,b.LGORT l,b.CHARG g,b.CLABS n FROM MCHB b JOIN MCH1 h ON h.MANDT=b.MANDT AND h.MATNR=b.MATNR AND h.CHARG=b.CHARG WHERE b.CLABS>=2 AND h.VFDAT>? AND h.VFDAT<? AND b.WERKS<>'2010' AND NOT (b.WERKS='1010' AND b.LGORT='0003') ORDER BY 1,2,3,4`, e.date, addDays(last, -10)))[0]; if (!b) return;
    const s = { matnr: b.m, werks: b.w, lgort: b.l, charg: b.g, menge: Math.max(1, Math.floor(b.n * r.int(10, 30) / 100)) }; if (!run(e, 'MIGO', store(b.w), { bwart: '344', budat: e.date, bldat: e.date, bktxt: 'Drum damaged', items: [s] }).ok) return;
    if (kept++ % 3 === 2) plan(e, r.int(10, 40), f => run(f, 'MIGO', store(b.w), { bwart: '555', budat: f.date, bldat: f.date, items: [{ ...s, grund: '0001', kostl: '0000101200' }] })); }); }
  if (L.negative.length) often(4, e => { const matnr = r.pick(L.negative), have = free(matnr, '1020', '0003'); if (have < 4) return; const n = Math.max(1, Math.floor(have * 0.4)); if (!run(e, 'MIGO', store('1020'), { bwart: '311', budat: e.date, bldat: e.date, items: [{ matnr, werks: '1020', lgort: '0003', umlgo: '0002', menge: n }] }).ok) return; const left = free(matnr, '1020', '0003'); if (left < 0) return;
    plan(e, r.int(1, 4), f => { const now = free(matnr, '1020', '0003'), over = Math.min(free(matnr, '1020', '0002'), Math.ceil(n / 2)); if (over > 0 && now >= 0 && run(f, 'MIGO', store('1020'), { bwart: '201', budat: f.date, bldat: f.date, items: [{ matnr, werks: '1020', lgort: '0003', menge: now + over, ...slip(matnr, '1020', '0003') }] }).ok) plan(f, r.int(2, 6), g => run(g, 'MIGO', store('1020'), { bwart: '311', budat: g.date, bldat: g.date, items: [{ matnr, werks: '1020', lgort: '0002', umlgo: '0003', menge: over }] })); }); });

  // ---------- Inspection ----------
  // A few lots are forgotten, but only of parts with plenty of stock. Otherwise somebody would ask for them.
  const slow = draw(r.int(8, 10), 5, 420); let lots = 0;
  for (const d of all) q.push(d, '1' + r.int(4, 7) + pad(r.int(0, 59), 2) + '00', e => {
    for (const l of db.select('QALS', { ART: '01', STAT35: '', LMENGEZUB: { op: '>', v: 0 }, ERSTELDAT: { op: '<', v: e.date } }, { order: 'PRUEFLOS' })) {
      if (N.undecided.has(l.PRUEFLOS) || sys.group?.plants.some(p => p.werks === l.WERK)) continue; /* the new plants have their own inspectors */ if (slow.delete(++lots) && e.date < addDays(c.end, -190)) { if (sum(db.select('MARD', { MATNR: l.MATNR, WERKS: l.WERK }), x => x.LABST) > 2 * l.LMENGEZUB) { N.undecided.add(l.PRUEFLOS); continue; } let k = lots + 1; while (slow.has(k)) k++; slow.add(k); } if (r.chance(e.date > addDays(c.end, -12) ? 0.8 : 0.3)) { lots--; continue; }
      const who = r.pick(by.quality), bad = r.chance(0.06), chars = db.select('QAMV', { PRUEFLOS: l.PRUEFLOS, SATZSTATUS: '0' }, { order: 'MERKNR' }), lot = { prueflos: l.PRUEFLOS }; if (free(l.MATNR, l.WERK, l.LAGORTVORG) === undefined) continue;
      if (chars.length && !run(e, 'QE51N', who, { ...lot, results: chars.map((k, i) => { const span = k.TOLERANZOB - k.TOLERANZUN, mid = (k.TOLERANZOB + k.TOLERANZUN) / 2 + (r.next() - 0.5) * span * 0.4, w = span * (0.05 + r.next() * 0.2); return { merknr: k.MERKNR, mean: r3(mid), min: r3(mid - w), max: bad && !i ? r3(k.TOLERANZOB + span * 0.15) : r3(mid + w) }; }) }).ok) continue;
      const at1 = { MATNR: l.MATNR, WERKS: l.WERK, LGORT: l.LAGORTVORG, CHARG: l.CHARG }, have = Math.min(l.LMENGEZUB, l.SOBKZ === 'E' ? db.one('MSKA', { ...at1, SOBKZ: 'E', VBELN: l.KDAUF, POSNR: l.KDPOS })?.KAINS || 0 : l.SOBKZ === 'Q' ? db.one('MSPR', { ...at1, SOBKZ: 'Q', PSPNR: l.PS_PSP_PNR })?.PRINS || 0 : l.CHARG ? db.one('MCHB', { MATNR: l.MATNR, WERKS: l.WERK, LGORT: l.LAGORTVORG, CHARG: l.CHARG })?.CINSM || 0 : db.one('MARD', { MATNR: l.MATNR, WERKS: l.WERK, LGORT: l.LAGORTVORG })?.INSME || 0); if (have <= 0) continue; const t = { ...e, time: pad(Math.min(235500, +e.time + 500), 6) };
      if (!bad) run(t, 'QA11', who, { ...lot, code: r.chance(0.08) ? 'A2' : 'A', post: { free: have } }); else if (run(t, 'QA11', who, { ...lot, code: 'R', post: { blocked: have } }).ok && !l.SOBKZ) plan(e, r.int(4, 20), f => { const s = { matnr: l.MATNR, werks: l.WERK, lgort: l.LAGORTVORG, charg: l.CHARG, menge: Math.min(have, db.one('MARD', { MATNR: l.MATNR, WERKS: l.WERK, LGORT: l.LAGORTVORG })?.SPEME || 0) }; if (s.menge > 0) run(f, 'MIGO', store(l.WERK), r.chance(0.6) ? { bwart: '343', budat: f.date, bldat: f.date, items: [s] } : { bwart: '555', budat: f.date, bldat: f.date, items: [{ ...s, kostl: '0000101500', grund: '0002' }] }); });
    }
  });

  // ---------- Stock counts: every month a part of each store, before the year ends nearly everything ----------
  const people = r.shuffle(by.counter), light = N.counter = people[0], shaky = N.shaky = people[1], tally = N.tally = {}; N.counters = by.counter.filter(u => u !== light); // the others count what really lies there in the cases of areas/chains
  for (let d = c.start; d <= last; d = addDays(d.slice(0, 6) + '28', 6).slice(0, 6) + '01') for (const [werks, lgort] of [['1010', '0001'], ['1020', '0003'], ['1010', '0002']]) {
    const big = d.slice(4, 6) === '03'; if (lgort === '0002' && !big && d.slice(4, 6) !== '09') continue; for (let k = big ? r.int(2, 3) : 1; k > 0; k--) plan(d, r.int(5, 24), e => {
      const all = db.select('MARD', { WERKS: werks, LGORT: lgort, LABST: { op: '>', v: 0 } }, { order: 'MATNR', fields: ['MATNR'] }).filter(x => !db.select('ISEG', { MATNR: x.MATNR, WERKS: werks, LGORT: lgort, XDIFF: '', XLOEK: '', XNZAE: '' }, { limit: 1 }).length), pick = r.shuffle(all).slice(0, big ? 24 : 12); if (!pick.length) return;
      const items = pick.sort((a, b) => a.MATNR < b.MATNR ? -1 : 1).map(x => ({ matnr: x.MATNR, charg: db.one('MARA', { MATNR: x.MATNR }).XCHPF || db.select('MARC', { MATNR: x.MATNR, WERKS: werks }, { fields: ['BWTTY'] })[0].BWTTY ? db.select('MCHB', { MATNR: x.MATNR, WERKS: werks, LGORT: lgort, CLABS: { op: '>', v: 0 } }, { order: 'CHARG', limit: 1 })[0]?.CHARG : undefined })), doc = run(e, 'MI01', by.stock[0], { werks, lgort, gidat: e.date, invnu: 'PI' + d.slice(2, 6) + werks.slice(1), text: (big ? 'Year-end count ' : 'Cycle count ') + d.slice(4, 6) + '/' + d.slice(0, 4), items }); if (!doc.ok) return;
      const k = { iblnr: doc.result.iblnr, gjahr: doc.result.gjahr }, planned = r.pick(people); let who = planned; const enter = (f, key, sure) => { who = h.present(planned, f.date, 'MI04'); /* whoever really counts that day */ const rows = db.select('ISEG', { IBLNR: key.iblnr, GJAHR: key.gjahr }, { order: 'ZEILI' }); return run(f, 'MI04', who, { ...key, zldat: f.date, items: rows.map(i => { const have = i.CHARG ? db.one('MCHB', { MATNR: i.MATNR, WERKS: werks, LGORT: lgort, CHARG: i.CHARG })?.CLABS || 0 : free(i.MATNR, werks, lgort), t = tally[who] ||= { n: 0, less: 0, more: 0 }; t.n++; if (sure) return { zeili: i.ZEILI, menge: have };
        const off = r.chance(who === light ? 0.34 : who === shaky ? 0.27 : 0.07); if (!off || have < 2) return { zeili: i.ZEILI, menge: have }; const less = who === light ? true : r.chance(0.5), n = whole(have * (who === light ? 0.02 + r.next() * 0.05 : 0.005 + r.next() * 0.03), i.MEINS); t[less ? 'less' : 'more']++; return { zeili: i.ZEILI, menge: r3(Math.max(0, have + (less ? -n : n))) }; }) }); };
      plan(e, r.int(0, 1), f => { if (!enter(f, k).ok) return; const open = () => db.select('ISEG', { IBLNR: k.iblnr, GJAHR: k.gjahr, XNZAE: '', XDIFF: '' }, { order: 'ZEILI' }), far = open().filter(i => Math.abs(i.MENGE - i.BUCHM) > i.BUCHM * 0.02 && who !== light && r.chance(0.5)).map(i => i.ZEILI);
        if (far.length) { const g = { ...f, time: pad(Math.min(235500, +f.time + 1000), 6) }, n = run(g, 'MI11', by.stock[0], { ...k, items: far, gidat: f.date }); if (n.ok) plan(g, r.int(0, 1), w => { const j = { iblnr: n.result.iblnr, gjahr: n.result.gjahr }; if (enter(w, j, r.chance(0.6)).ok) plan(w, 1, z => post(z, j)); }); }
        plan(f, r.int(0, 2), g => open().length && post(g, k)); });
      const post = (f, j) => { const gone = db.select('ISEG', { IBLNR: j.iblnr, GJAHR: j.gjahr, XDIFF: '', XNZAE: '' }).some(i => i.MENGE < i.BUCHM && (i.CHARG ? db.one('MCHB', { MATNR: i.MATNR, WERKS: werks, LGORT: lgort, CHARG: i.CHARG })?.CLABS || 0 : free(i.MATNR, werks, lgort)) < r3(i.BUCHM - i.MENGE)); if (!gone) run(f, 'MI07', by.stock[0], { ...j, budat: f.date }); };
    });
  }

  // ---------- Warehouse 101 ----------
  // Some ten times a day a storekeeper turns what came in or is wanted into transfer orders. They are carried out and confirmed within the next hours.
  const forget = new Set(); for (let i = r.int(9, 11); i > 0; i--) forget.add(r.pick(dates.slice(20, Math.max(21, dates.length - 100)))); const clerk = () => r.weighted(by.stores.map((u, i) => [u, 1 / (i + 1.5)]));
  for (const d of all) for (let k = d < c.start ? 2 : r.int(7, 11); k > 0; k--) q.push(d, pad(r.weighted([[8, 5], [9, 12], [10, 14], [11, 13], [12, 7], [13, 4], [14, 13], [15, 13], [16, 11], [17, 7], [18, 3]]), 2) + pad(r.int(0, 59), 2) + pad(r.int(0, 59), 2), e => {
    const tb = db.select('LTBK', { LGNUM: WH, STATU: ['', 'T'], BDATU: { op: '>=', v: addDays(e.date, -90) } }, { order: '+TBNUM', fields: ['TBNUM', 'VLTYP'] }).filter(() => !r.chance(0.12)); if (!tb.length) return;
    const x = run(e, 'LT04', clerk(), { lgnum: WH, tbnum: [...tb.filter(x => x.VLTYP), ...tb.filter(x => !x.VLTYP)].map(x => x.TBNUM) }), to = x.result?.tanum || []; if (forget.has(d) && to.length) { forget.delete(d); N.forgotten.add(to.pop()); }
    for (let i = 0; i < to.length;) { const part = to.slice(i, i += r.int(1, 4)); if (e.time > '180000' || r.chance(0.04)) plan(e, 1, f => confirm(f, part), '08' + pad(r.int(0, 59), 2) + '00'); else q.push(d, later(e.time), f => confirm(f, part)); }
  });
  // Now and then fewer pieces are found than expected
  function confirm(e, tanum) {
    const found = {}; for (const t of tanum) if (r.chance(0.012)) { const x = r.pick(db.select('LTAP', { LGNUM: WH, TANUM: t }, { order: 'TAPOS' })); if (x.VSOLM >= 5 && !x.BESTQ && !x.CHARG) found[t + '/' + Number(x.TAPOS)] = r3(x.VSOLM - Math.min(r.int(1, 3), Math.floor(x.VSOLM / 4))); }
    run(e, 'LT12', clerk(), { lgnum: WH, tanum, found });
  }
  // Each month a part of the bins is counted, so that every bin has its turn in a year. Differences go to the bins first and to the stock in the evening.
  const allBins = db.select('LAGP', { LGNUM: WH, LGTYP: { op: '<', v: '900' } }, { order: 'LGTYP, REIHF', fields: ['LGTYP', 'LGPLA'] }); let turn = 0;
  for (let d = c.start; d <= last; d = addDays(d.slice(0, 6) + '28', 6).slice(0, 6) + '01') for (const type of ['001', '002']) plan(d, r.int(6, 22), e => {
    const own = allBins.filter(b => b.LGTYP === type), size = Math.ceil(own.length / 12), at = (turn++ >> 1) % 12 * size, bins = own.slice(at, at + size).map(b => b.LGPLA); if (!db.count('LQUA', { LGNUM: WH, LGTYP: type, LGPLA: bins })) return;
    const who = r.pick(by.counter), x = run(e, 'LI01N', by.stock[0], { lgnum: WH, lgtyp: type, bins, counter: who }); if (!x.ok) return; const { ivnum } = x.result;
    plan(e, 0, f => { const counts = {}; for (const l of db.select('LINV', { LGNUM: WH, IVNUM: ivnum }, { order: 'IVPOS' })) { const g = db.one('LQUA', { LGNUM: WH, LQNUM: l.LQNUM })?.GESME; if (g >= 4 && !l.BESTQ && r.chance(0.04)) counts[l.IVPOS] = r3(g + r.pick([-2, -1, -1, 1])); }
      if (run(f, 'LI11N', who, { lgnum: WH, ivnum, counts }).ok) plan(f, r.int(0, 1), g => run(g, 'LI20', by.stock[0], { lgnum: WH, ivnum })); });
  });
  for (const d of dates) if (weekday(d) === 5) q.push(d, '185' + pad(r.int(0, 959), 3), e => db.count('LQUA', { LGNUM: WH, LGTYP: '999' }) && run(e, 'LI21', by.stock[0], { lgnum: WH }));
  often(10, e => { const s = db.select('LQUA', { LGNUM: WH, LGTYP: '001', AUSME: 0, EINME: 0, VERME: { op: '>', v: 0 } }, { order: 'LQNUM' }); if (!s.length) return; const x = r.pick(s), to = db.select('LAGP', { LGNUM: WH, LGTYP: '001', KZLER: 'X' }, { order: 'REIHF DESC', limit: 1 })[0]; if (!to) return; const t = run(e, 'LT01', r.pick(by.stores), { lgnum: WH, matnr: x.MATNR, werks: x.WERKS, lgort: x.LGORT, menge: x.VERME, charg: x.CHARG, bestq: x.BESTQ, from: { LGTYP: '001', LGPLA: x.LGPLA }, to: { LGTYP: '001', LGPLA: to.LGPLA } }); if (t.ok) plan(e, 0, f => run(f, 'LT12', clerk(), { lgnum: WH, tanum: t.result.tanum })); });

  // ---------- Prices ----------
  often(4, e => { const x = r.pick(m.materials.filter(x => x.vprsv === 'V' && x.type !== 'FERT' && x.werks.includes('1010') && !known.has(x.matnr))), v = db.one('MBEW', { MATNR: x.matnr, BWKEY: '1010', BWTAR: '' }); if (v?.LBKUM) run(e, 'MR21', by.stock[0], { werks: '1010', date: e.date, items: [{ matnr: x.matnr, price: r2(v.VERPR * (0.9 + r.next() * 0.2)) }] }); });
  often(3, e => { const s = r.pick(good), v = db.one('MBEW', { MATNR: s.matnr, BWKEY: s.werks, BWTAR: '' }); if (v?.SALK3 > 3000) run(e, 'MR22', by.stock[0], { werks: s.werks, date: e.date, text: 'Revaluation', items: [{ matnr: s.matnr, amount: r2(v.SALK3 * (r.chance(0.6) ? -1 : 1) * r.int(1, 5) / 100) }] }); });

  // ---------- Bills for freight, insurance and duty ----------
  // Every evening somebody looks at what came in with delivery costs. Customs wants its money at once, the forwarders send bills later.
  const never = draw(r.int(6, 8), 3, 600), twice = draw(r.int(7, 10), 8, 850); let imports = 0, trips = 0, since = before.month + '000000';
  for (const d of dates) q.push(d, '1845' + pad(r.int(0, 59), 2), e => {
    const by1 = new Map(), after = since; since = e.date + e.time; for (const z of db.select('EKBZ', { VGABE: '1', CPUDT: { op: '>=', v: after.slice(0, 8) }, SHKZG: 'S' }, { order: 'BELNR, EBELN, EBELP, STUNR' })) { if (z.CPUDT + z.CPUTM <= after) continue; const k = z.BELNR + z.GJAHR + z.LIFNR; if (!by1.has(k)) by1.set(k, []); by1.get(k).push(z); }
    for (const list of by1.values()) { const customs = list[0].LIFNR === L.customs, insured = list[0].LIFNR === L.insurer; if (customs && never.has(++imports)) continue; plan(e, customs ? r.int(0, 3) : r.int(4, 32), f => costs(f, list, customs, insured)); }
  });
  function costs(e, list, customs, insured) {
    const items = list.map(z => { const all = db.select('EKBZ', { EBELN: z.EBELN, EBELP: z.EBELP, STUNR: z.STUNR, ZAEHK: z.ZAEHK }), left = r3(sum(all, a => ((a.VGABE === '1') === (a.SHKZG === 'S') ? 1 : -1) * a.MENGE)), n = Math.min(z.MENGE, left); return n > 0 ? { ebeln: z.EBELN, ebelp: z.EBELP, kschl: z.KSCHL, menge: n, wrbtr: Math.max(0.01, r2(z.DMBTR * n / z.MENGE * (customs || r.chance(0.6) ? 1 : 0.93 + r.next() * 0.16))), mwskz: customs ? 'V0' : homeTax(db, z.LIFNR, '1010') } : null; }).filter(Boolean); if (!items.length || db.one('EKKO', { EBELN: items[0].ebeln }).FRGKE === 'B') return;
    const duty = customs && r2(sum(list, z => z.DMBTR)), xblnr = customs ? 'BE' + pad(r.int(1000000, 9999999), 7) : (insured ? 'POL' : 'LR') + pad(r.int(1, 999999), 6), p = { bukrs: db.one('EKKO', { EBELN: items[0].ebeln }).BUKRS, lifnr: list[0].LIFNR, bldat: e.date, budat: e.date, xblnr, bktxt: customs ? 'Bill of entry' : insured ? 'Transit insurance' : 'Freight', items, ...(customs && { importTax: [{ mwskz: 'I1', base: Math.round(duty * 11) }] }) }, x = run(e, 'MIRO', mostly(U.ap), p); if (!x.ok || customs || insured) return;
    if (twice.has(++trips)) plan(e, r.int(6, 40), f => { const y = run(f, 'MIRO', mostly(U.ap), { ...p, budat: f.date, xblnr: r.pick([xblnr + 'A', xblnr.slice(2), 'LR-' + xblnr.slice(2)]), items }); if (y.ok) N.freightTwice.push([x.result, y.result, xblnr]); });
  }
}
