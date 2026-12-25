// Two years of asset accounting and controlling: the month end, the bills, the projects, the plans, and the usual mistakes.
import * as germany from './germany.js';
import { addDays, r2, pad, fiscal, sum, weekday } from '../../core/util.js';
import { ACC } from '../../setup/company.js';
import { acc } from '../kit.js';
import { CATALOG, CENTRES, CLASS, CYCLES, FIGURES, LATE, OVERHEAD, YEARLY, ORDER_WORDS, figure, invent } from './data.js';
import { costPlan, figurePlan, place, plantOf } from './opening.js';
import { charged } from './cost.js';
import { takeOver } from './pca.js';
import { history as profitability } from './copa-history.js';
import { activityControl, rebuild } from './commitments.js';
import { Ctx } from '../../core/system.js';
import { balance } from '../../modules/fi-post.js';

const SUMMER = [0.92, 0.95, 1.04, 1.12, 1.15, 1.06, 0.98, 0.96, 0.96, 0.97, 0.94, 0.95]; // electricity by month of the year
export function history(h) {
  const { sys, c, q, last, U, run, off, workday, clock, plan, posted, mostly, rng } = h, { db } = sys, own = sys.master.controlling, { notes, vendors } = own, man = U.by.assetacc[0], co = i => U.by.costacc[i % U.by.costacc.length], BUKRS = c.companies.map(x => x.bukrs);
  takeOver(sys, c); activityControl(db); profitability(h); q.push(last, '235200', e => rebuild(new Ctx(sys, 'SA38', U.batch, e.date, '235200'))); germany.history(h); const fork = n => rng.fork(n), at = (d, time, fn) => { if (d >= c.start && d <= last) q.push(d, time, fn); }, months = []; for (let d = c.start.slice(0, 6) + '01'; d <= last; d = next(d)) months.push(d);
  function next(d) { return +d.slice(4, 6) === 12 ? `${+d.slice(0, 4) + 1}0101` : `${d.slice(0, 4)}${pad(+d.slice(4, 6) + 1, 2)}01`; }
  const nth = (d, n) => { for (;; d = addDays(d, 1)) if (!off(d) && weekday(d) !== 6 && !--n) return d; }, share = b => b === '1000' ? 1 : 0.2;
  const ref = (r, e, v) => (r.fork(v.lifnr).pick(['INV/', 'GST', 'TX-', 'A', '']) + e.date.slice(2, 4) + '-' + pad(r.int(1, 99999), 5)).slice(0, 16), tax = (v, bukrs, code = 'G1') => code === 'V0' ? 'V0' : v.tax[bukrs] === 'I1' ? 'I1' : code;
  // Cost centres that take costs on a day.
  const usable = (bukrs, date) => { const good = new Set(db.select('CSKS', { KOKRS: '1000', BUKRS: bukrs, DATBI: { op: '>=', v: date }, BKZKP: '' }, { fields: ['KOSTL'] }).map(k => k.KOSTL)); return [...CENTRES, LATE].filter(k => k.bukrs === bukrs && good.has(k.kostl)).map(k => k.kostl); };
  const ap = () => mostly(U.ap), bill = (e, r, { bukrs, v, items, text, back = true }) => { const budat = back ? posted(e) : e.date; return run(e, 'FB60', ap(), { bukrs, lifnr: v.lifnr, bldat: addDays(budat, -r.int(1, 9)), budat, xblnr: ref(r, e, v), bktxt: text.slice(0, 25), items: items.map(i => ({ sgtxt: text.slice(0, 50), ...i })) }); };
  const planted = new Set([...notes.gone, ...notes.wrong, ...notes.twins.flat(), ...(notes.pairs || []).flat(), notes.cabinet, ...notes.project].map(a => a.bukrs + a.anln1 + a.anln2));
  // Assets in use, with their value and place. Those with a hidden problem stay as they are.
  const others = new Set(sys.group?.plants.map(p => p.werks)); // the new plants look after their own assets (areas/group/08-assets.js)
  const active = (e, more = '') => db.query(`SELECT a."BUKRS" bukrs, a."ANLN1" anln1, a."ANLN2" anln2, a."ANLKL" anlkl, a."TXT50" txt50, a."ZUGDT" zugdt, a."IVDAT" ivdat, a."INKEN" inken, z."KOSTL" kostl, z."WERKS" werks, z."ADATU" adatu, v."KANSW"+v."ANSWL" cost, v."KNAFA"+v."NAFAP" acc FROM "ANLA" a JOIN "ANLZ" z ON z."MANDT"=a."MANDT" AND z."BUKRS"=a."BUKRS" AND z."ANLN1"=a."ANLN1" AND z."ANLN2"=a."ANLN2" AND z."BDATU"='99991231'
    JOIN "ANLC" v ON v."MANDT"=a."MANDT" AND v."BUKRS"=a."BUKRS" AND v."ANLN1"=a."ANLN1" AND v."ANLN2"=a."ANLN2" AND v."AFABE"='01' AND v."GJAHR"=? WHERE a."DEAKT"='00000000' AND a."ANLKL"<>'00004000' AND a."BUKRS" IN (${BUKRS.map(b => `'${b}'`).join(',')}) ${more} ORDER BY a."BUKRS",a."ANLN1",a."ANLN2"`, fiscal(e.date).gjahr).filter(a => a.cost > 0 && !planted.has(a.bukrs + a.anln1 + a.anln2) && !others.has(a.werks));
  const nameOf = a => a.anln1.replace(/^0+/, '') + (a.anln2 === '0000' ? '' : '-' + a.anln2), monthEnd = d => addDays(next(d.slice(0, 6) + '01'), -1);

  // ---------- Month end. One month a department's cost centre is locked over the last night, so its assets are left out of the depreciation run.
  const rl = fork('lock'), candidates = months.filter((d, i) => i > 0 && i < months.length - 1 && !['03', '04'].includes(d.slice(4, 6)) && next(d) < last), locks = rl.shuffle(candidates).slice(0, months.length > 12 ? 2 : 1).map(d => ({ d, kostl: rl.pick([acc(101700), acc(103300), acc(103200), acc(101900)]) })), locked = new Set(locks.map(x => x.d));
  for (const { d, kostl } of locks) { const end = monthEnd(d), on = r => workday(r); at(addDays(end, -1), '174500', e => run(e, 'KS02', co(0), { kostl, set: { lock: true } })); at(on(addDays(end, 4)), '100500', e => run(e, 'KS02', co(0), { kostl, set: { lock: false } })); }
  const rm = fork('month');
  for (const d of months) {
    const end = monthEnd(d), prev = addDays(d, -1), f = fiscal(prev), first = d === months[0];
    for (const [i, b] of BUKRS.entries()) {
      at(end, `23${20 + i * 5}${pad(rm.int(0, 59), 2)}`, e => { const g = fiscal(e.date), x = run(e, 'AFAB', U.batch, { bukrs: b, gjahr: g.gjahr, peraf: g.monat }); if (x.ok) for (const m of x.result.errors) notes.missing.push({ bukrs: b, ...m, gjahr: g.gjahr, period: pad(g.monat, 3) }); });
      if (first) continue;
      // Purchases that were entered late still belong to March, so the year end needs another run.
      if (d.slice(4, 6) === '04' || (!locked.has(prev.slice(0, 6) + '01') && rm.chance(0.3))) at(nth(d, d.slice(4, 6) === '04' ? 8 : 3), `21${10 + i}00`, e => run(e, 'AFAB', U.batch, { bukrs: b, gjahr: f.gjahr, peraf: f.monat, repeat: true }));
      if (d.slice(4, 6) === '04') { at(d, `0010${pad(i * 7, 2)}`, e => run(e, 'AJRW', U.batch, { bukrs: b, gjahr: fiscal(e.date).gjahr })); at(nth(d, rm.int(14, 17)), `11${20 + i}15`, e => run(e, 'AJAB', man, { bukrs: b, gjahr: f.gjahr })); }
      at(nth(d, 5), `20${10 + i * 5}00`, e => run(e, 'KO8G', U.batch, { bukrs: b, budat: prev }));
    }
    // Company codes with the calendar year change in January, the others in April. May and June repeat it for what came late.
    for (const b of db.select('T001', {}, { order: 'BUKRS' })) if (fiscal(d, b.PERIV).monat <= '03' && db.count('TKA02', { BUKRS: b.BUKRS })) at(d, '003000', e => run(e, '2KES', U.batch, { gjahr: fiscal(e.date, b.PERIV).gjahr, bukrs: b.BUKRS }));
    if (first) continue;
    at(nth(d, 6), clock(), e => { for (const y of CYCLES.filter(y => y.kind === 'V').map(y => y.cycle)) run(e, 'KSV5', co(1), { cycle: y, gjahr: f.gjahr, period: f.monat }); });
    at(nth(d, 7), clock(), e => { for (const y of CYCLES.filter(y => y.kind === 'U').map(y => y.cycle)) run(e, 'KSU5', co(1), { cycle: y, gjahr: f.gjahr, period: f.monat }); });
  }
  // The electricity bill comes later, so the month gets an estimate that is taken back on the first.
  const ra = fork('accrual');
  for (const d of months) { const end = monthEnd(d); if (next(d) > last) continue; at(end, '185000', e => { const v = Math.round(ra.int(185, 215) * SUMMER[+e.date.slice(4, 6) - 1]) * 10000, x = run(e, 'FB50', U.controller, { bukrs: '1000', budat: e.date, text: 'Accrual electricity', items: [{ hkont: acc(471000), shkzg: 'S', wrbtr: v, kostl: acc(101800) }, { hkont: acc(193000), shkzg: 'H', wrbtr: v }] }); if (x.ok) at(next(d), '093000', g => run(g, 'FB08', U.controller, { bukrs: '1000', belnr: x.result.belnr, gjahr: x.result.gjahr, budat: g.date, stgrd: '01' })); }); }

  // ---------- Bills of every month
  const rb = fork('bills'), recent = [];
  for (const d of months) for (const o of OVERHEAD) for (const b of BUKRS) for (let n = Math.floor(o.n[b]) + (rb.chance(o.n[b] % 1) ? 1 : 0); n > 0; n--) if (o.v !== 'power' || d !== months[0]) plan(d < c.start ? c.start : d, o.v === 'power' ? rb.int(4, 9) : rb.int(1, 26), e => {
    const v = vendors[o.v], open = usable(b, e.date.slice(0, 6) + '01'), ks = (o.kostl || open).filter(k => open.includes(k)); if (!ks.length) return; const total = Math.round((o.lo + (o.hi - o.lo) * rb.next() ** 1.4) * (o.v === 'power' ? SUMMER[+addDays(e.date.slice(0, 6) + '01', -1).slice(4, 6) - 1] : 1)), parts = rb.shuffle(ks).slice(0, Math.min(ks.length, o.parts > 1 ? rb.int(1, o.parts) : 1)).sort(); let left = total;
    const items = parts.map((kostl, i) => { const w = i === parts.length - 1 ? left : Math.round(total / parts.length * (0.7 + rb.next() * 0.6)); left -= w; return { hkont: o.hkont, kostl, wrbtr: w, mwskz: tax(v, b, o.mwskz) }; }).filter(x => x.wrbtr > 0), x = bill(e, rb, { bukrs: b, v, items, text: `${o.text} ${e.date.slice(4, 6)}/${e.date.slice(0, 4)}` });
    if (x.ok && b === '1000' && !['471000', '472000'].includes(o.hkont.slice(4))) { recent.push({ ...x.result, date: e.date }); if (recent.length > 60) recent.shift(); }
  });
  for (const d of months) for (const b of BUKRS) at(nth(d, 2), clock(), e => run(e, 'FB50', U.accountant, { bukrs: b, budat: e.date, text: 'Bank charges', items: [{ hkont: acc(479000), shkzg: 'S', wrbtr: r2(rb.int(42000, 158000) * share(b) + 0.5), kostl: acc(b === '1000' ? 109200 : 209100) }, { hkont: ACC.bank, shkzg: 'H', wrbtr: 0 }].map((x, i, l) => ({ ...x, wrbtr: l[0].wrbtr })) }));
  for (const d of months) for (const y of YEARLY) if (y.months.includes(d.slice(4, 6))) plan(d, rb.int(4, 22), e => bill(e, rb, { bukrs: y.bukrs, v: vendors[y.v], text: y.text, items: y.kostl.map(kostl => ({ hkont: y.hkont, kostl, wrbtr: Math.round(rb.int(y.lo, y.hi) / 500) * 500, mwskz: tax(vendors[y.v], y.bukrs, y.mwskz) })) }));

  // ---------- Key figures: people, space, telephones and computers are entered once a year and when they change, the electricity meters are read every month
  const rf = fork('figures'), heads = date => new Map(db.query(`SELECT "KOSTL" k, COUNT(DISTINCT "PERNR") n FROM "PA0001" WHERE "BEGDA"<=? AND "ENDDA">=? GROUP BY 1`, date, date).map(x => [x.k, x.n]));
  const enter = (e, bukrs, budat, keys) => { const n = heads(budat), open = usable(bukrs, budat), lines = CENTRES.filter(k => k.bukrs === bukrs && open.includes(k.kostl)).flatMap(k => keys.map(s => ({ kostl: k.kostl, stagr: s, menge: s === 'POWER' ? Math.round(figure(s, k) * SUMMER[+budat.slice(4, 6) - 1] * (0.94 + 0.12 * rf.next())) : figure(s, k, n.get(k.kostl) || k.heads) }))).filter(l => l.menge); if (lines.length) run(e, 'KB31N', co(0), { bukrs, budat, lines }); };
  const FIXED = FIGURES.filter(f => f.grtyp === '1').map(f => f.stagr); for (const d of months) for (const b of BUKRS) {
    if (d === months[0] || d.slice(4, 6) === '04') at(nth(d < c.start ? c.start : d, 1), clock(), e => enter(e, b, e.date, FIXED)); else if (['07', '10', '01'].includes(d.slice(4, 6))) at(nth(d, 3), clock(), e => enter(e, b, e.date, ['HEADS']));
    if (d !== months[0] && b === '1000') at(nth(d, 3), clock(), e => enter(e, b, addDays(d, -1), ['POWER']));
  }
  // Departments get a new head now and then
  const rh = fork('heads'); for (const d of rh.shuffle(months.slice(1)).slice(0, Math.ceil(months.length / 5))) plan(d, rh.int(1, 20), e => { const list = db.select('CSKS', { KOKRS: '1000', DATBI: '99991231' }, { order: 'KOSTL' }), k = rh.pick(list), n = rh.pick(list.filter(x => x.VERAK !== k.VERAK).map(x => x.VERAK)); if (n) run(e, 'KS02', co(0), { kostl: k.KOSTL, set: { head: n } }); });

  // ---------- Corrections between cost centres
  const rc = fork('repost');
  for (const d of months) for (let i = rc.int(3, 6); i > 0; i--) plan(d < c.start ? c.start : d, rc.int(9, 27), e => {
    if (!recent.length) return; const x = rc.pick(recent), k = db.one('COBK', { KOKRS: '1000', AWTYP: 'BKPF', REFBN: x.belnr, AWORG: x.bukrs + x.gjahr }); if (!k || k.STOKZ) return; const l = db.select('COEP', { KOKRS: '1000', BELNR: k.BELNR }, { order: 'BUZEI' })[0], from = l.OBJNR.slice(6), open = usable('1000', e.date), to = rc.pick(open.filter(y => y !== from)); if (!l.OBJNR.startsWith('KS') || !open.includes(from) || recent.indexOf(x) < 0) return; recent.splice(recent.indexOf(x), 1);
    if (rc.chance(0.55)) run(e, 'KB61', co(1), { bukrs: '1000', budat: e.date, belnr: k.BELNR, buzei: l.BUZEI, to: { kostl: to } }); else run(e, 'KB11N', co(0), { bukrs: '1000', budat: e.date, text: 'Correction ' + x.belnr, lines: [{ from: { kostl: from }, to: { kostl: to }, kstar: l.KSTAR, value: r2(Math.round(l.WKGBTR * rc.pick([0.25, 0.5, 0.5, 1]))) }] });
  });

  // ---------- Plans: in March for the next year, in September a revised version
  const rp = fork('plan'), behind = d => fiscal(d).gjahr;
  for (const d of months) { if (d.slice(4, 6) === '03') plan(d, rp.int(12, 20), e => { run(e, 'KP06', co(0), { gjahr: d.slice(0, 4), plans: costPlan(db, rp, d.slice(0, 4), 1.06, behind(d)) }); run(e, 'KP46', co(0), { gjahr: d.slice(0, 4), plans: figurePlan() }); }); if (d.slice(4, 6) === '09') plan(d, rp.int(8, 18), e => run(e, 'KP06', co(0), { gjahr: d.slice(0, 4), versn: '001', plans: costPlan(db, rp, d.slice(0, 4), 1 + rp.int(-3, 9) / 100, behind(d)) })); }

  // ---------- Loans. The term loan pays most of what the machines cost and goes back in quarterly instalments. The cash credit covers the days between paying and being paid: it is drawn when the account runs low and goes back as soon as money comes in.
  const size = b => share(b) * (b === '1000' && sys.group ? 1 + 0.25 * sum(sys.group.plants, p => p.weight) : 1); // the new plants need more money between paying and being paid
  const TERM = acc(165000), CREDIT = acc(165100), rs = fork('loan'), spent = { 1000: 0, 2000: 0 }, due = { 1000: 0, 2000: 0 }, owed = (b, hkont) => Math.max(0, r2(-balance(db, b, hkont, sys.now))), round = (v, to = 1e5) => Math.max(0, Math.round(v / to) * to);
  const entry = (e, b, text, hkont, debit, wrbtr) => wrbtr > 0 && run(e, 'FB50', U.accountant, { bukrs: b, budat: e.date, text, items: [{ hkont, shkzg: debit ? 'S' : 'H', wrbtr }, { hkont: ACC.bank, shkzg: debit ? 'H' : 'S', wrbtr }] });
  for (let d = c.start; d <= last; d = addDays(d, 1)) for (const b of BUKRS) {
    at(d, '234500', () => { due[b] += owed(b, CREDIT) * 0.0965 / 365; });
    const cash = e => balance(db, b, ACC.bank, e.date) + Math.min(0, balance(db, b, ACC.bankOut, e.date) + balance(db, b, acc(113101), e.date)), draw = (e, have) => entry(e, b, 'Cash credit drawn', CREDIT, false, round((5.5e7 + 2.5e7 * rs.next()) * size(b) - have));
    if (!off(d)) at(d, '184500', e => { const have = cash(e); if (have < 0) draw(e, have); }); // large payments of the afternoon, before the bank takes them
    if (!off(d)) at(d, clock(), e => {
      const s = size(b), have = cash(e), used = owed(b, CREDIT);
      if (have < 3.5e7 * s) draw(e, have);
      else if (used && have > (7 + 2 * rs.next()) * 1e7 * s) entry(e, b, 'Cash credit repaid', CREDIT, true, Math.min(used, round(have - (4.5e7 + 1.5e7 * rs.next()) * s)));
    });
  }
  for (const d of months) for (const b of BUKRS) {
    let end = monthEnd(d); while (off(end)) end = addDays(end, -1);
    at(end, '181500', e => { const v = r2(due[b]); due[b] = 0; if (v > 0) entry(e, b, `Interest cash credit ${d.slice(4, 6)}/${d.slice(0, 4)}`, acc(240100), true, v); });
    at(nth(d, 4), clock(), e => { const v = r2(owed(b, TERM) * 0.0915 / 12); if (v > 0) entry(e, b, 'Interest term loan', acc(240000), true, v); });
    if (['01', '04', '07', '10'].includes(d.slice(4, 6))) at(nth(d, 5), clock(), e => { const back = round(owed(b, TERM) * 0.05); if (back) entry(e, b, 'Term loan instalment', TERM, true, back); });
    if (['02', '05', '08', '11'].includes(d.slice(4, 6))) at(nth(d, 10), clock(), e => {
      const draw = round(spent[b] * 0.72), idle = !owed(b, CREDIT) && balance(db, b, ACC.bank, e.date) > 1.1e8 * size(b); spent[b] = 0; if (draw && !idle) entry(e, b, 'Term loan drawn', TERM, false, draw);
      if (idle) entry(e, b, 'Term loan paid back early', TERM, true, Math.min(owed(b, TERM), round(2.5e7 * size(b))));
    });
  }

  // ---------- Purchases
  const rk = fork('buy'), SELLER = { 1100: 'civil', 2000: 'machine', 3000: 'furniture', 3100: 'auto', 3200: 'computer', 3300: 'computer', 5000: 'furniture', 6000: 'cloud' }, seller = (k, b) => vendors[k === 2000 && (b === '2000' || rk.chance(0.45)) ? 'plant' : SELLER[k]];
  const record = (e, bukrs, x, more = {}) => { const open = usable(bukrs, e.date), kostl = open.includes(x.kostl) ? x.kostl : rk.pick(open), a = run(e, more.anln1 ? 'AS11' : 'AS01', man, { bukrs, ...x, ...place(rk, kostl), invnr: more.anln1 || x.k >= 5000 ? '' : `INV-${pad(rk.int(10000, 99999), 5)}`, ...more }); return a.ok ? { bukrs, ...x, ...a.result } : null; };
  let subs = 0; // sub-numbers made so far
  const pay = (e, bukrs, v, list, text, more = {}) => { const budat = posted(e), x = run(e, 'F-90', man, { bukrs, lifnr: v.lifnr, bldat: addDays(budat, -rk.int(0, 8)), budat, xblnr: ref(rk, e, v), mwskz: tax(v, bukrs), text: text.slice(0, 25), items: list.map(a => ({ anln1: a.anln1, anln2: a.anln2, wrbtr: a.price ?? a.value, menge: a.menge })), ...more }); if (x.ok) spent[bukrs] += x.result.gross; return x; };
  const buy = e => {
    const bukrs = rk.chance(0.87) ? '1000' : '2000', k = rk.weighted([[2000, 10], [3000, 8], [3100, 3], [3200, 15], [3300, 7], [5000, 4], [6000, bukrs === '1000' ? 3 : 0], [1100, bukrs === '1000' ? 0.6 : 0]]), v = seller(k, bukrs), big = invent(rk, k, bukrs), x = big.value > 9e6 && rk.chance(0.8) ? invent(rk, k, bukrs) : big, n = k === 3200 && /^(Laptop|Desktop)/.test(x.txt50) && rk.chance(0.5) ? rk.int(2, 5) : 1, list = [];
    if (k === 2000 && (rk.chance(0.12) || !subs && e.date > addDays(c.start, 200))) { const old = active(e, `AND a."ANLKL"='00002000' AND a."ANLN2"='0000' AND a."BUKRS"='${bukrs}'`).filter(a => a.cost > 1e6 && a.acc + a.cost > 0.3 * a.cost && usable(bukrs, e.date).includes(a.kostl)); if (old.length) { const o = rk.pick(old), s = record(e, bukrs, { ...x, kostl: o.kostl, txt50: rk.pick(['Control upgrade', 'Tool changer', 'Coolant unit', 'Safety enclosure', 'Drive replacement']), typbz: '', sernr: '', value: Math.round(o.cost * (0.05 + rk.next() * 0.08) / 100) * 100 }, { anln1: o.anln1 }); if (s) { subs++; plan(e, rk.int(0, 6), f => pay(f, bukrs, v, [s], s.txt50)); } return; } }
    const low = k === 5000 ? rk.int(3, 15) : 0; for (let i = 0; i < n; i++) { const a = record(e, bukrs, { ...x, value: low ? x.value * low : x.value, sernr: i && x.sernr ? x.sernr.replace(/\d+/, s => String(+s + i)) : x.sernr }, low ? { menge: low } : {}); if (a) list.push({ ...a, menge: low || 0 }); } if (!list.length) return;
    plan(e, rk.int(0, 7), f => {
      const wrong = rk.chance(0.05), got = pay(f, bukrs, v, wrong ? list.map(a => ({ ...a, price: r2(a.value * (low ? 0.9 : 1.1)) })) : list, x.txt50, wrong ? { zterm: 'Z030' } : {}); if (!got.ok || !wrong) return;
      plan(f, rk.int(0, 3), g => { const b = run(g, 'AB08', man, { ...got.result, budat: g.date, stgrd: '01' }); if (b.ok) { spent[bukrs] -= got.result.gross; run({ ...g, time: later(g.time) }, 'F-90', man, { bukrs, lifnr: v.lifnr, bldat: g.date, budat: g.date, xblnr: ref(rk, g, v), mwskz: tax(v, bukrs), text: x.txt50.slice(0, 25), items: list.map(a => ({ anln1: a.anln1, anln2: a.anln2, wrbtr: a.value, menge: a.menge })) }); spent[bukrs] += got.result.gross; } });
    });
  }, later = t => pad(Math.min(235900, +t + 400), 6);
  for (const d of months) for (let i = rk.int(3, d.slice(4, 6) === '03' ? 8 : 6); i > 0; i--) plan(d < c.start ? c.start : d, rk.int(0, 27), buy);
  // Bought without an invoice at hand: the clearing account takes it, the bank payment follows.
  for (const d of months) if (rk.chance(0.3)) plan(d < c.start ? c.start : d, rk.int(2, 25), e => { const a = record(e, '1000', invent(rk, rk.pick([3000, 3300]))); if (a && run(e, 'ABZON', man, { bukrs: '1000', ...a, wrbtr: a.value, budat: e.date, text: a.txt50 }).ok) plan(e, rk.int(1, 9), f => entry(f, '1000', 'Payment of ' + a.txt50.slice(0, 14), acc(199990), true, a.value)); });
  // Entered in the wrong class. Mostly somebody notices and moves it, sometimes nobody does.
  const rw = fork('wrong'), slips = rw.shuffle(months.slice(1)).slice(0, Math.ceil(months.length * 0.42)); slips.forEach((d, i) => plan(d, rw.int(1, 25), e => {
    const x = invent(rw, 3200, '1000', { ...CATALOG.find(g => g.k === 3200), names: ['Laptop T', 'Desktop computer T', 'Colour printer T'] }), to = rw.pick([3000, 3300, 3000]), a = record(e, '1000', { ...x, anlkl: CLASS[to].anlkl }); if (!a) return; planted.add('1000' + a.anln1 + a.anln2);
    plan(e, rw.int(0, 5), f => { if (!pay(f, '1000', vendors.computer, [a], a.txt50).ok) return; if (i % 4 === 3) return notes.wrong.push({ ...a, wrong: 3200 }); plan(f, rw.int(12, 140), g => { const z = record(g, '1000', { ...x, kostl: a.kostl }); if (z) run(g, 'ABUMN', man, { bukrs: '1000', anln1: a.anln1, anln2: a.anln2, to: z, budat: g.date, text: 'Wrong class, to ' + nameOf(z) }); }); });
  }));

  // ---------- Projects: money collects on an asset under construction until the thing is ready
  const rj = fork('project'), WORK = [['Paint line extension', 2000], ['Pump test bed', 2000], ['Stores mezzanine', 1100], ['Overhead crane bay', 2000], ['Office floor renovation', 1100], ['Solar roof', 2000], ['Compressed air ring', 2000], ['Canteen extension', 1100], ['Server room', 3200], ['Material hoist', 2000]];
  const finish = (e, bukrs, a, k) => { const x = invent(rj, k, bukrs), value = db.one('ANLC', { BUKRS: bukrs, ANLN1: a.anln1, ANLN2: a.anln2, GJAHR: fiscal(e.date).gjahr, AFABE: '01' }), part = rj.chance(0.4), z = record(e, bukrs, { ...x, txt50: a.txt50, typbz: '', sernr: '', herst: '', kostl: a.kostl }); if (!z || !value) return; const second = part && record(e, bukrs, { ...invent(rj, 3000), txt50: a.txt50 + ', fittings', kostl: a.kostl }), rules = second ? [{ konty: 'AN', ...z, prozs: 80 }, { konty: 'AN', ...second, prozs: 20 }] : rj.chance(0.35) ? [{ konty: 'AN', ...z, prozs: 94 }, { konty: 'KS', kostl: a.kostl, prozs: 6 }] : [{ konty: 'AN', ...z, prozs: 100 }];
    if (run(e, 'AIAB', man, { bukrs, anln1: a.anln1, anln2: a.anln2, rules }).ok) plan(e, rj.int(0, 2), f => run(f, 'AIBU', man, { bukrs, anln1: a.anln1, anln2: a.anln2, budat: f.date, text: a.txt50 })); };
  const build = (d, n, unfinished) => plan(d < c.start ? c.start : d, rj.int(1, 20), e => { const [name, k] = WORK[n % WORK.length], a = record(e, '1000', { k: 4000, anlkl: CLASS[4000].anlkl, txt50: `${name} ${e.date.slice(0, 4)}`, typbz: '', herst: '', sernr: '', value: 0, kostl: rj.pick([acc(101200), acc(101400), acc(101800)]) }); if (!a) return; let day = 0; const times = rj.int(3, 6); for (let i = 0; i < times; i++) { day += rj.int(8, 45); const v = vendors[rj.pick(k === 3200 ? ['computer'] : ['civil', 'civil', 'plant', 'machine'])]; plan(e, day, f => pay(f, '1000', v, [{ ...a, price: rj.int(9, 160) * 5000 }], a.txt50)); } plan(e, day + rj.int(6, 40), f => finish(f, '1000', a, k)); });
  let project = rj.int(0, 9); for (const d of months) if (rj.chance(0.42)) build(d, project++);
  build(months.at(-5) || months[0], project++, true); // still under way on the last day
  // Some of the old ones go on and end well. The others are forgotten.
  for (const a of notes.project.filter(x => !x.stuck)) { plan(c.start, rj.int(8, 60), e => pay(e, '1000', vendors.civil, [{ ...a, price: rj.int(20, 120) * 5000 }], a.txt50)); plan(c.start, rj.int(80, 200), e => finish(e, '1000', a, rj.pick([1100, 2000]))); }

  // ---------- Assets that leave, move and are counted
  const home = b => db.query(`SELECT w."REGIO" r FROM "T001W" w JOIN "T001K" k ON k."MANDT"=w."MANDT" AND k."BWKEY"=w."BWKEY" WHERE k."BUKRS"=? ORDER BY w."WERKS" LIMIT 1`, b)[0]?.r; // GST inside the state is split, across the border it is IGST
  const rd = fork('dispose'), LEAVES = { '00003200': 9, '00003300': 4, '00003000': 3, '00002000': 2.4, '00003100': 5, '00005000': 1 };
  for (const d of months) for (let i = rd.int(1, 3); i > 0; i--) plan(d < c.start ? c.start : d, rd.int(2, 26), e => {
    const list = active(e).filter(a => LEAVES[a.anlkl] && a.zugdt < addDays(e.date, -500) && a.anln2 === '0000' && usable(a.bukrs, e.date).includes(a.kostl)), a = list.length && rd.weighted(list.map(x => [x, LEAVES[x.anlkl] * (x.cost + x.acc < 0.12 * x.cost ? 9 : 0.5)])); if (!a) return; const book = Math.max(0, a.cost + a.acc), old = book < 0.12 * a.cost;
    if (db.count('ANLH', { BUKRS: a.bukrs, ANLN1: a.anln1, LUNTN: { op: '<>', v: '0000' } })) return; const id = { bukrs: a.bukrs, anln1: a.anln1, anln2: a.anln2 }, budat = posted(e), text = rd.pick(['Scrapped', 'Beyond repair', 'Sold', 'Replaced']) + ' ' + nameOf(a);
    if (rd.chance(old ? 0.62 : 0.25)) return run(e, 'ABAVN', man, { ...id, budat, text: text.replace('Sold', 'Scrapped') });
    const revenue = Math.max(500, Math.round(book * (0.6 + rd.next() * 0.9) / 100) * 100), buyer = db.query(`SELECT b."KUNNR" k,c."REGIO" r FROM "KNB1" b JOIN "KNA1" c ON c."MANDT"=b."MANDT" AND c."KUNNR"=b."KUNNR" WHERE b."BUKRS"=? AND b."SPERR"='' AND c."LAND1"='IN' ORDER BY 1 LIMIT 25`, a.bukrs);
    if (U.by.assetacc && sys.allowed(man, 'F-92') && buyer.length && rd.chance(0.4)) { const k = rd.pick(buyer), code = k.r === home(a.bukrs) ? 'A1' : 'A3'; return run(e, 'F-92', man, { ...id, kunnr: k.k, mwskz: db.count('T007A', { KALSM: 'TAXINN', MWSKZ: code }) ? code : undefined, budat, revenue, text: 'Sold ' + nameOf(a) }); }
    if (run(e, 'ABAON', man, { ...id, budat, revenue, text: 'Sold ' + nameOf(a) }).ok) plan(e, rd.int(0, 12), f => entry(f, a.bukrs, 'Sale of asset ' + nameOf(a), acc(825000), false, revenue));
  });
  // Old machines of the factory leave too: worn out, or sold to a dealer. Maintenance keeps its own record of them and is not always told.
  const old = fork('old machines'); if (sys.master.maintenance) for (const d of old.shuffle(months.slice(1, -1)).slice(0, Math.round(old.int(13, 16) * Math.min(1, months.length / 24)))) plan(d, old.int(2, 24), e => {
    const linked = new Set(db.query(`SELECT DISTINCT "ANLNR" a FROM "ILOA" WHERE "MANDT"=? AND "BUKRS"='1000' AND "ANLNR"<>''`, db.mandt).map(x => x.a)), list = active(e).filter(a => a.bukrs === '1000' && a.anln2 === '0000' && linked.has(a.anln1) && a.zugdt < addDays(e.date, -1500) && usable(a.bukrs, e.date).includes(a.kostl)).sort((a, b) => (a.cost + a.acc) / a.cost - (b.cost + b.acc) / b.cost); if (!list.length) return;
    const a = old.pick(list.slice(0, 12)), id = { bukrs: '1000', anln1: a.anln1, anln2: a.anln2 }, budat = posted(e), why = old.pick(['Worn out', 'Scrapped', 'Sold to dealer', 'Replaced by new one', 'Damaged']) + ' ' + nameOf(a), revenue = Math.round(a.cost * old.int(3, 14) / 1e5) * 1000;
    if (!why.startsWith('Sold') || revenue < 1000) return run(e, 'ABAVN', man, { ...id, budat, text: why.replace('Sold to dealer', 'Scrapped') }); if (run(e, 'ABAON', man, { ...id, budat, revenue, text: why }).ok) plan(e, old.int(0, 12), f => entry(f, '1000', 'Sale of asset ' + nameOf(a), acc(825000), false, revenue));
  });
  const rv = fork('move');
  for (const d of months) for (let i = rv.int(0, 3); i > 0; i--) plan(d < c.start ? c.start : d, rv.int(2, 26), e => { const list = active(e).filter(a => ['00003000', '00003200', '00003300', '00002000'].includes(a.anlkl) && a.adatu < addDays(e.date, -60)); if (!list.length) return; const a = rv.pick(list), open = usable(a.bukrs, e.date).filter(k => k !== a.kostl && k !== LATE.kostl && (a.anlkl !== '00002000' || plantOf(k) === a.werks)); if (!open.includes(a.kostl) && !usable(a.bukrs, e.date).includes(a.kostl) || !open.length) return; run(e, 'AS02', man, { bukrs: a.bukrs, anln1: a.anln1, anln2: a.anln2, from: e.date.slice(0, 6) + '01', set: place(rv, rv.pick(open)) }); });
  // The yearly count in January and February takes those that were not counted for the longest time. What cannot be found keeps its old date.
  const rn = fork('count');
  for (const d of months) if (['01', '02'].includes(d.slice(4, 6))) for (let i = 0; i < 9; i++) plan(d, rn.int(2, 26), e => { const list = active(e, `AND a."INKEN"='X' AND a."IVDAT"<'${addDays(e.date, -300)}'`).filter(a => a.anln2 === '0000' && ['00002000', '00003000', '00003100', '00003200', '00003300'].includes(a.anlkl)).sort((a, b) => a.ivdat < b.ivdat ? -1 : a.ivdat > b.ivdat ? 1 : 0); for (const a of list.slice(0, 8)) run(e, 'AS02', man, { bukrs: a.bukrs, anln1: a.anln1, anln2: a.anln2, set: { ivdat: e.date } }); });
  // The pattern shop closes. Its assets move, only what has no value left is overlooked.
  const shut = '20260731'; if (shut < last) {
    plan('20260706', 0, e => { let kept = 0; for (const a of active(e).filter(a => a.kostl === LATE.kostl)) if (a.cost + a.acc < 0.06 * a.cost && kept < 2) kept++; else run(e, 'AS02', man, { bukrs: a.bukrs, anln1: a.anln1, anln2: a.anln2, from: '20260701', set: place(rv, acc(101700)) }); for (const a of [...notes.gone, ...notes.wrong, ...notes.twins.flat(), ...(notes.pairs || []).flat()]) { const z = db.one('ANLZ', { BUKRS: a.bukrs, ANLN1: a.anln1, ANLN2: a.anln2, BDATU: '99991231' }), v = db.one('ANLC', { BUKRS: a.bukrs, ANLN1: a.anln1, ANLN2: a.anln2, GJAHR: '2026', AFABE: '01' }); if (z?.KOSTL === LATE.kostl && v?.NAFAP) run(e, 'AS02', man, { bukrs: a.bukrs, anln1: a.anln1, anln2: a.anln2, from: '20260701', set: place(rv, acc(101700)) }); } });
    at('20260805', '113000', e => run(e, 'KS02', co(0), { kostl: LATE.kostl, set: { to: shut } }));
  }

  // ---------- Internal orders
  const ro = fork('orders'), COSTS = { ZMKT: [['adv', 477000, 9], ['paper', 476000, 2], ['travel', 474100, 1]], ZFAI: [['fair', 477000, 5], ['travel', 474100, 3], ['adv', 477000, 2]], ZREP: [['civil', 451000, 7], ['plant', 451000, 2]], ZINV: [['plant', 451000, 4], ['civil', 451000, 4], ['machine', 451000, 2]] };
  let budgets = 0; const open = e => {
    const bukrs = ro.chance(0.9) ? '1000' : '2000', type = bukrs === '2000' ? ro.pick(['ZMKT', 'ZFAI']) : ro.weighted([['ZMKT', 10], ['ZFAI', 6], ['ZREP', 13], ['ZINV', 5]]), user = co(ro.int(0, 1)), kostv = bukrs === '2000' ? acc(203200) : type === 'ZREP' ? ro.pick([acc(101400), acc(109100), acc(101600)]) : type === 'ZINV' ? acc(101400) : acc(103200), name = ro.pick(ORDER_WORDS[type]), value = Math.round((type === 'ZINV' ? 450000 : 95000) * (bukrs === '2000' ? 0.4 : 1) * (1 + 7 * ro.next() ** 2) / 5000) * 5000, setup = ro.chance(0.94);
    const rp = fork('campaign' + e.date + name), campaign = type === 'ZMKT' && rp.chance(0.6) && (bukrs === '1000' ? rp.pick([['10', '01'], ['10', '01'], ['20', '02'], ['20', '03']]) : ['30', '05']); // paid by one group of customers
    const made = run(e, 'KO01', user, { auart: type, bukrs, text: `${name} ${e.date.slice(4, 6)}/${e.date.slice(0, 4)}`, kostv, by: 'Dept ' + kostv.slice(4), rules: type !== 'ZINV' && setup ? [{ konty: 'KS', kostl: kostv, prozs: 100 }] : undefined }); if (!made.ok) return; if (campaign && setup) run(e, 'KO02', user, { aufnr: made.result.aufnr, rules: [{ konty: 'PSG', pa: { VKORG: bukrs, VTWEG: campaign[0], KDGRP: campaign[1] }, prozs: 100 }] }); const { aufnr } = made.result, budget = type === 'ZINV' || ro.chance(0.75);
    if (budget) run({ ...e, time: later(e.time) }, 'KO22', user, { aufnr, gjahr: fiscal(e.date).gjahr, value }); plan(e, ro.int(0, 2), f => run(f, 'KO02', user, { aufnr, release: true }));
    const nr = budget ? ++budgets : 0, forced = nr === 2 || nr === 5, above = nr > 5 && nr % 10 === 2 /* some always go over their budget, whatever the dice say */, dice = forced ? 1.22 : ro.weighted([[0.55 + ro.next() * 0.35, 6], [0.92 + ro.next() * 0.07, 2], [1.06 + ro.next() * 0.35, 1.6]]), factor = above ? Math.max(dice, 1.24) : dice, n = ro.int(2, 6), goal = value * factor; let day = 3, rest = goal;
    for (let i = 0; i < n; i++) { const v = i === n - 1 ? rest : rest * (0.25 + ro.next() * 0.35); rest -= v; day += ro.int(3, 26); const [key, hkont] = ro.weighted(COSTS[type].map(([a, b, w]) => [[a, b], w])); plan(e, day, f => bill(f, ro, { bukrs, v: vendors[vendors[key].bukrs.includes(bukrs) ? key : 'adv'], text: name, back: false, items: [{ hkont: acc(hkont), aufnr, wrbtr: Math.max(500, Math.round(v)), mwskz: tax(vendors[key], bukrs) }] })); }
    if (budget && dice > 1.05 && (forced ? nr === 5 : ro.chance(0.5) && !above)) plan(e, Math.round(day * 0.7), f => run(f, 'KO24', user, { aufnr, gjahr: fiscal(f.date).gjahr, value: Math.ceil(value * (factor - 0.98) / 5000) * 5000 }));
    ending(e, day + ro.int(8, 35), { aufnr, type, bukrs, kostv, user, name });
  };
  // Finished orders are settled and closed. An investment order hands its costs to a new asset.
  const ending = (e, wait, o) => plan(e, wait, f => {
    if (o.type === 'ZINV') { if (!charged(db, 'OR' + o.aufnr)) return; const z = record(f, o.bukrs, { ...invent(ro, 2000), txt50: o.name, typbz: '', sernr: '', herst: '', kostl: acc(101200) }); if (!z || !run(f, 'KO02', o.user, { aufnr: o.aufnr, rules: [{ konty: 'AN', anln1: z.anln1, anln2: z.anln2, prozs: 100 }] }).ok) return; plan(f, 1, g => run(g, 'KO88', o.user, { aufnr: o.aufnr, budat: g.date })); }
    plan(f, 2, g => run(g, 'KO02', o.user, { aufnr: o.aufnr, teco: true })); if (ro.chance(0.8)) plan(f, ro.int(36, 80), g => { const obj = 'OR' + o.aufnr; if (!db.count('COBRB', { OBJNR: obj })) return; if (db.query('SELECT ROUND(SUM("WKGBTR"),2) v FROM "COEP" WHERE "OBJNR"=?', obj)[0].v) run(g, 'KO88', o.user, { aufnr: o.aufnr, budat: g.date }); run(g, 'KO02', o.user, { aufnr: o.aufnr, close: true }); });
  });
  for (const o of notes.orders || []) ending({ date: c.start }, ro.int(10, 90), { ...o, bukrs: '1000', user: co(0), name: '' });
  for (const d of months) for (let i = ro.int(2, 4); i > 0; i--) plan(d < c.start ? c.start : d, ro.int(1, 25), open);
}
