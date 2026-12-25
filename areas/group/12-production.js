// Two years on the shop floors of the new factories: planning once a week, planned orders into production orders, release, issue of parts, confirmations, receipts, inspection, scrap, month end.
// The transactions are those of the normal factory (areas/production). In all new plants: stock counts, moves between the stores of a plant, damaged goods.
import { addDays, daysBetween, weekday, pad, r2, r3, sum } from '../../core/util.js';
import { balance } from '../co.js';
import { forecast } from '../production/planning.js';
import { missing } from '../production/orders.js';
import { floor, elapsed, DAY } from '../production/shop.js';
import { staff, WHOLE } from './who.js';

// Which cost centres of a new plant carry the overheads of its orders
function customizing(sys) {
  const { db } = sys; db.overheads = new Map(); for (const p of sys.group.plants) { const k = p.kostl; if (!k?.store) continue; const l = [[k.maint || k.repair, 41], [k.quality, 26], [k.planning || k.office, 19], [k.tools || k.utility, 14]].filter(x => x[0]); db.overheads.set(p.werks, { material: k.store, support: l.length ? l : [[k.office, 100]], quality: k.quality || k.store }); }
}

const minute = t => +t.slice(0, 2) * 60 + +t.slice(2, 4), hm = (m, s = 0) => pad(Math.floor(Math.max(0, Math.min(1439, m)) / 60), 2) + pad(Math.floor(Math.max(0, Math.min(1439, m))) % 60, 2) + pad(s, 2);
const WHY = ['0010', '0010', '0020', '0020', '0030', '0030', '0040', '0050'], DEFECTS = ['M01', 'M02', 'M03', 'M04', 'M05', 'M06'];

function history(h) {
  const { sys, c, q, U, off, rng, plan, mostly, last, run } = h, { db } = sys, G = h.group, who = staff(h), by = U.by || {}, eye = { db };
  const works = G.plants.filter(p => p.kind === 'factory' && G.materials.some(m => m.type === 'FERT' && m.werks.includes(p.werks))), list = works.map(p => p.werks), level = new Map(G.materials.map(m => [m.matnr, m.level ?? 0])), store = (p, e) => who(p, 'warehouse', e, 'MIGO');
  counts(h, who); if (!works.length) return;

  // ---------- what the factories plan to sell ----------
  let nr = +(db.query(`SELECT MAX(CAST("PNUM1" AS INTEGER)) n FROM "PROP"`)[0].n || 0); const eve = addDays(c.start, -1);
  const first = () => { for (const p of works) { for (const m of G.materials) { if (m.type !== 'FERT' || !m.werks.includes(p.werks) || db.count('MAPR', { WERKS: p.werks, MATNR: m.matnr })) continue; const n = r3(Math.round((G.salesPlan?.get(`${m.matnr}|${p.werks}`) || 0) * rng.int(88, 112) / 10) / 10), key = pad(++nr, 10); if (!n) continue;
    db.insert('MAPR', { WERKS: p.werks, MATNR: m.matnr, PNUM1: key, PERKZ: 'M' }); db.insert('PROP', { PNUM1: key, HSNUM: '01', VERSP: '01', PNUM2: key, PRMOD: 'G', KZINI: 'X', MODAW: '', SIGGR: 4, PERAN: 2, ANZPR: 4, FIMON: 0, GWERT: n, GWER1: n, PRDAT: eve }); db.update('MARC', { MATNR: m.matnr, WERKS: p.werks }, { PERKZ: 'M' }); }
    forecast({ db, user: U.batch, date: c.start }, { werks: p.werks, date: c.start, since: c.start }); } }; if (sys.inLuw) first(); else sys.batch(first);

  // What was not in stock was not ordered either, so sales alone would let the plan sink. The planner keeps it near the plan of the sales department.
  const aims = new Map(), aim = p => { if (!aims.has(p)) aims.set(p, Object.fromEntries([...G.salesPlan || []].filter(([k]) => k.endsWith('|' + p.werks) && level.has(k.split('|')[0])).map(([k, n]) => [k.split('|')[0], r3(Math.round(n * 9) / 10)]))); return aims.get(p); };

  // ---------- the floor: machines and people ----------
  const days = []; for (let d = c.start; d <= addDays(last, 400); d = addDays(d, 1)) if (weekday(d) && !(d <= last && off(d))) days.push(d); const ground = floor(days), now = e => ground.minute(e.date, e.time);
  const shop = (e, wait, fn) => { let d = addDays(e.date, wait), t; while (off(d)) d = addDays(d, 1); if (d === e.date) { const m = minute(e.time) + rng.int(4, 90); if (m > 1320) { do d = addDays(d, 1); while (off(d)); t = hm(rng.int(365, 600), rng.int(0, 59)); } else t = hm(m, rng.int(0, 59)); } else t = hm(rng.int(365, 1200), rng.int(0, 59)); if (d <= last) q.push(d, t, fn); };
  const book = (m, fn) => { const [d, t] = ground.date(m, true); if (d && d <= last) q.push(d, hm(minute(t) + rng.int(1, 9), rng.int(0, 59)), fn); };
  // Who works in a cost centre: read again each month. Nobody confirms on a day of absence.
  const make = works.flatMap(p => p.kostl.make), hr = sys.master.hr; let month = '', team = new Map(), today = '', free = new Map();
  function crew(kostl, from, to, date) {
    if (month !== date.slice(0, 6)) { month = date.slice(0, 6); team = Map.groupBy(db.query(`SELECT DISTINCT a."PERNR" p,a."KOSTL" k,MAX(a."BEGDA",s."BEGDA") f,MIN(a."ENDDA",s."ENDDA") t FROM "PA0001" a JOIN "PA0000" s ON s."MANDT"=a."MANDT" AND s."PERNR"=a."PERNR" AND s."STAT2"='3' AND s."BEGDA"<=a."ENDDA" AND s."ENDDA">=a."BEGDA" WHERE a."MANDT"='800' AND a."KOSTL" IN (${make.map(k => `'${k}'`)}) ORDER BY 1,3`), x => x.k); }
    if (today !== date) { today = date; free.clear(); } const key = kostl + from + to; if (!free.has(key)) { const left = new Map([...hr?.staff || [], ...sys.group.employees || []].filter(p => p.left).map(p => [p.pernr, p.left])); free.set(key, (team.get(kostl) || []).filter(x => x.f <= from && x.t >= to && !(left.get(x.p) <= to) && !hr?.isAway?.(x.p, from) && !hr?.isAway?.(x.p, to)).map(x => x.p)); } const l = free.get(key); return l.length ? rng.pick(l) : 0;
  }
  const time = (o, w, x, date) => ({ from: w.from, at: w.at, to: w.to, until: w.until, crew: w.crew, pernr: crew(w.kostl, w.from, x.to || w.to, date), ...x });
  // Pieces lost: about two in a hundred over a whole order, more in some weeks of a work centre
  const weak = new Map(); const bad = (id, d) => { const k = id + d.slice(0, 6); if (!weak.has(k)) weak.set(k, rng.chance(0.05) ? 5 : 1); return weak.get(k); };
  function work(o, i, n, ready) {
    const op = o.route[i], pace = o.pace * rng.int(94, 106) / 100, t = ground.take(op, n, pace, ready), [from, at] = ground.date(t.from), [to, until] = ground.date(t.to, true), rate = (o.level === 0 ? 0.004 : 0.02) / o.route.length * bad(op.ARBID, from), most = Math.max(1, Math.ceil(n * 0.08));
    return { start: t.from, end: t.to, op, pace, n, lost: n >= 3 && rng.chance(n * rate / ((1 + most) / 2)) ? rng.int(1, most) : 0, from, at, to, until, crew: t.k, kostl: op.centre.kostl };
  }

  // ---------- orders ----------
  const S = new Map(works.map(p => [p.werks, { waiting: [], promised: new Map(), accept: [], completed: [], done: [] }]));
  const born = (o, p, start) => { const k = { ...o, p, start, tries: 0, level: level.get(o.matnr) ?? 1, pace: rng.int(88, 111) / 100 }; k.step = k.route.length > 1 && (sum(k.route, r => elapsed(r, k.menge)) > DAY * 3 || rng.chance(0.12)); S.get(p.werks).waiting.push(k); return k; };
  // The planner turns what is due in the next days into orders
  function convert(e, p) {
    const l = db.query(`SELECT "PLNUM" p,"PSTTR" s FROM "PLAF" WHERE "MANDT"='800' AND "PLWRK"=? AND "PSTTR"<=? ORDER BY "DISPO" DESC,1`, p.werks, addDays(e.date, 5)); if (!l.length) return; const user = who(p, 'planner', e, 'CO41'), start = x => x.s < e.date ? e.date : x.s, hand = l.length > 6 && rng.chance(0.3) ? l.splice(rng.int(0, l.length - 1), 1)[0] : null;
    for (let i = 0; i < l.length; i += 25) { const some = l.slice(i, i + 25), r = run(e, 'CO41', user, { list: some.map(x => ({ plnum: x.p })) }); if (r.ok) r.result.forEach((o, j) => born(o, p, start(some[j]))); }
    if (hand) plan(e, 0, f => { if (!db.count('PLAF', { PLNUM: hand.p })) return; const r = run(f, 'CO40', user, { plnum: hand.p }); if (r.ok) born(r.result, p, start(hand) < f.date ? f.date : start(hand)); });
  }
  // What starts today and has its parts is released. After some days of waiting the scheduler starts with the pieces that the parts are enough for.
  const parts = o => db.select('RESB', { RSNUM: o.rsnum, SCHGT: '', XLOEK: '' }, { fields: ['MATNR', 'BDMNG', 'SHKZG'] }).filter(b => b.SHKZG !== 'S');
  function releases(e, p) {
    const s = S.get(p.werks), due = s.waiting.filter(o => o.start <= e.date).sort((a, b) => a.start < b.start ? -1 : a.start > b.start ? 1 : b.level - a.level); if (!due.length) return; const have = new Map(db.query(`SELECT "MATNR" m,SUM("LABST") n FROM "MARD" WHERE "MANDT"='800' AND "WERKS"=? AND "LABST">0 GROUP BY 1`, p.werks).map(x => [x.m, x.n])), free = m => (have.get(m) || 0) - (s.promised.get(m) || 0), go = [], drop = [];
    for (const o of due) {
      o.parts ||= parts(o); let short = o.parts.filter(b => free(b.MATNR) < b.BDMNG); o.tries++;
      if (short.length && o.tries >= 3 && o.menge >= 4) { const n = Math.floor(o.menge * Math.min(...short.map(b => Math.max(0, free(b.MATNR)) / b.BDMNG)) * 0.99); if (n >= Math.max(2, o.menge * 0.35) && run(e, 'CO02', who(p, 'scheduler', e, 'CO02'), { aufnr: o.aufnr, menge: n }).ok) { o.menge = n; o.parts = parts(o); short = o.parts.filter(b => free(b.MATNR) < b.BDMNG); } }
      if (short.length) { if (o.tries > 35) drop.push(o); continue; } go.push(o); for (const b of o.parts) s.promised.set(b.MATNR, (s.promised.get(b.MATNR) || 0) + b.BDMNG);
    }
    const out = l => { for (const o of l) s.waiting.splice(s.waiting.indexOf(o), 1); }; if (drop.length && run(e, 'COHV', who(p, 'planner', e, 'COHV'), { orders: drop.map(o => o.aufnr), action: 'delete' }).ok) out(drop); if (!go.length) return;
    if (run(e, 'CO05N', who(p, 'scheduler', e, 'CO05N'), { orders: go.map(o => o.aufnr), print: true }).ok) { out(go); for (const o of go) shop(e, 0, f => issue(f, o)); } else go.forEach(kept);
  }
  const kept = o => { const { promised } = S.get(o.p.werks); for (const b of o.parts || []) promised.set(b.MATNR, Math.max(0, r3((promised.get(b.MATNR) || 0) - b.BDMNG))); };
  function issue(e, o) { kept(o); const r = run(e, 'MB26', store(o.p, e), { aufnr: o.aufnr, budat: e.date, force: true }), go = f => shop(f, rng.pick([0, 0, 1]), g => begin(g, o)); if (r.ok && r.result.short.length) fetch(e, o, 1, go); else if (r.ok) go(e); }
  const fetch = (e, o, n, go) => shop(e, rng.int(1, 3), f => { const l = missing(eye, o.rsnum), open = db.count('RESB', { RSNUM: o.rsnum, KZEAR: '', XLOEK: '', SCHGT: '', SHKZG: 'H' }); if (!open) return go(f); if (l.length < open) { const r = run(f, 'MB26', store(o.p, f), { aufnr: o.aufnr, budat: f.date, force: true }); if (r.ok && !r.result.short.length) return go(f); } if (n > 20) go(f); else fetch(f, o, n + 1, go); });

  // ---------- the work ----------
  const lead = (p, e) => who(p, 'operator', e, 'CO15');
  function begin(e, o) {
    if (o.step) return step(e, o, 0, o.menge, 0); const all = [];
    const next = (i, n, m) => { const w = work(o, i, n, m); all.push(w); n -= w.lost; if (i < o.route.length - 1) return book(w.end, () => next(i + 1, n, w.end)); book(w.end, f => {
      const lost = sum(all, x => x.lost), r = run(f, 'CO15', lead(o.p, f), { aufnr: o.aufnr, grund: rng.pick(WHY), final: true, share: r3(sum(all, x => x.pace) / all.length), budat: f.date, times: all.map(x => time(o, x, { good: x.n - x.lost, bad: x.lost }, f.date)) }); if (r.ok) shop(f, 0, g => receipt(g, o, n, true, lost)); }); };
    if (o.route.length) next(0, o.menge, now(e)); else receipt(e, o, o.menge, true, 0);
  }
  // Operation by operation. What the last one finishes in several days goes to the store in two parts.
  function step(e, o, i, n, lost) {
    const w = work(o, i, n, now(e)), end = i === o.route.length - 1, p = { aufnr: o.aufnr, vornr: w.op.VORNR, grund: rng.pick(WHY), share: w.pace }, half = end && n - w.lost >= 6 && w.end - w.start > 1.3 * DAY ? Math.floor((n - w.lost) * rng.int(35, 60) / 100) : 0, mid = Math.floor((w.start + w.end) / 2);
    if (half) book(mid, f => { if (run(f, 'CO11N', lead(o.p, f), { ...p, lmnga: half, budat: f.date, times: [time(o, w, { good: half, bad: 0, to: f.date, until: f.time.slice(0, 4) + '00' }, f.date)] }).ok) shop(f, 0, g => receipt(g, o, half, false, 0)); });
    book(w.end, f => { const good = n - w.lost - half, x = time(o, w, { good, bad: w.lost }, f.date); if (rng.chance(0.006)) { const v = run(f, 'CO11N', lead(o.p, f), { ...p, final: true, budat: f.date, times: [{ ...x, good: Math.max(1, Math.round(good * 1.5)) }] }), m = v.ok && v.result.made[0]; if (!v.ok) return; return shop(f, 0, g => { if (!run(g, 'CO13', who(o.p, 'scheduler', g, 'CO13'), { rueck: m.rueck, rmzhl: m.rmzhl, budat: g.date }).ok) return; shop(g, 0, i => report(i, x, good)); }); } report(f, x, good); });
    const report = (f, x, good) => { if (!run(f, 'CO11N', lead(o.p, f), { ...p, final: true, budat: f.date, times: [x] }).ok) return; if (end) shop(f, 0, g => receipt(g, o, good, true, lost + w.lost)); else shop(f, rng.chance(0.12) ? 1 : 0, g => step(g, o, i + 1, n - w.lost, lost + w.lost)); };
  }
  function receipt(e, o, n, final, lost) {
    const { p } = o, s = S.get(p.werks), user = store(p, e), x = { aufnr: o.aufnr, menge: n, final }, r = run(e, 'MIGO_GO', user, { ...x, budat: e.date }); if (!r.ok) return; if (r.result.lot) shop(e, rng.pick([0, 1, 1]), f => inspect(f, o, r.result.lot, n));
    else if (rng.chance(0.005)) shop(e, 0, f => { if (run(f, 'MIGO_GO', user, { ...x, cancel: true, smbln: r.result.mblnr, sjahr: r.result.mjahr, budat: f.date }).ok) shop(f, 0, g => run(g, 'MIGO_GO', user, { ...x, budat: g.date })); });
    if (!final) return; s.completed.push({ aufnr: o.aufnr, on: e.date }); const l = db.select('QALS', { AUFNR: o.aufnr, ART: '03' }, { fields: ['PRUEFLOS'] })[0]; if (!l) return;
    shop(e, 0, f => { const qa = who(p, 'qa', f, 'QE01'); if (run(f, 'QE01', qa, { prueflos: l.PRUEFLOS, fail: lost && rng.chance(0.5) ? 1 : 0, spread: () => rng.next() }).ok) s.accept.push(l.PRUEFLOS); if (lost >= 3 && rng.chance(0.4)) run(f, 'QF11', qa, { prueflos: l.PRUEFLOS, code: rng.pick(DEFECTS), menge: lost }); });
  }
  // Finished pieces that are inspected before they are free. What is not good is blocked, later used after all or scrapped.
  function inspect(e, o, lot, n) {
    const { p } = o, poor = rng.chance(0.045), user = who(p, 'qa', e, 'QE01'); if (!run(e, 'QE01', user, { prueflos: lot, fail: poor ? 1 : 0, spread: () => rng.next() }).ok) return; if (!poor) return void S.get(p.werks).accept.push(lot);
    shop(e, 0, f => { const bad = Math.min(n, rng.int(1, Math.max(1, Math.ceil(n * 0.15)))), scrap = rng.chance(0.25) ? bad : 0, block = bad - scrap; if (!run(f, 'QA14', user, { prueflos: lot, code: bad === n ? 'R' : 'AK', scrap, block }).ok) return; const m = run(f, 'QF11', user, { prueflos: lot, code: rng.pick(DEFECTS), menge: bad }); if (m.ok) plan(f, rng.int(4, 40), g => rng.chance(0.85) && run(g, 'QM02', who(p, 'qa', g, 'QM02'), m.result));
      if (block) shop(f, rng.int(2, 12), g => { const l = db.select('MARD', { MATNR: o.matnr, WERKS: p.werks, SPEME: { op: '>=', v: block } }, { fields: ['LGORT'], limit: 1 })[0]; if (l) run(g, 'MIGO', store(p, g), { bwart: rng.chance(0.6) ? '343' : '555', budat: g.date, bldat: g.date, items: [{ matnr: o.matnr, werks: p.werks, lgort: l.LGORT, menge: block, kostl: p.kostl.quality || p.kostl.store, grund: '0001' }] }); }); });
  }

  // ---------- the week, the month and the year ----------
  const night = (d, t, code, x) => q.push(d, t + pad(rng.int(0, 59), 2), e => run(e, code, U.batch, x)), clerk = by.costing?.[0] || U.controller;
  const complete = (e, p) => { const s = S.get(p.werks), l = s.completed.filter(x => x.on <= addDays(e.date, -2)); if (!l.length) return; s.completed = s.completed.filter(x => x.on > addDays(e.date, -2)); if (run(e, 'COHV', who(p, 'planner', e, 'COHV'), { orders: l.map(x => x.aufnr), action: 'teco' }).ok) s.done.push(...l.map(x => ({ aufnr: x.aufnr, on: e.date }))); };
  const close = e => { for (const p of works) { const s = S.get(p.werks), l = s.done.filter(x => x.on < addDays(e.date, -45) && !balance(db, 'OR' + x.aufnr)), gone = new Set(l); if (!l.length) continue; s.done = s.done.filter(x => !gone.has(x)); run(e, 'COHV', clerk, { orders: l.map(x => x.aufnr), action: 'close' }); } };
  for (let d = c.start; d <= last; d = addDays(d, 1)) {
    const wd = weekday(d), dd = d.slice(6);
    works.forEach((p, i) => {
      if (!off(d)) { q.push(d, hm(368 + i, rng.int(0, 59)), e => releases(e, p)); if (wd === 1 + i % 2 || wd === 4 + i % 2) q.push(d, hm(rng.int(425, 560), rng.int(0, 59)), e => convert(e, p)); q.push(d, hm(rng.int(960, 1010), rng.int(0, 59)), e => { const l = S.get(p.werks).accept.splice(0); if (l.length) run(e, 'QA16', who(p, 'qa', e, 'QA16'), { lots: l }); }); }
      if (d === c.start) q.push(d, hm(500 + i), e => run(e, 'MD61', who(p, 'planner', e, 'MD61'), { werks: p.werks, date: d })); if (d === c.start || wd === 0) night(d, hm(1360 + i * 5).slice(0, 4), 'MDBT', { werks: p.werks, date: addDays(d, 1), lists: d > addDays(last, -7) && wd === 0, weeks: 26 });
      if (dd === '01' && d > c.start && d.slice(4, 6) !== '04') night(d, hm(300 + i * 2).slice(0, 4), 'MP38', { werks: p.werks, date: d, since: c.start, transfers: true, least: aim(p) }); if (dd === '02' && d > addDays(c.start, 2)) plan(d, 0, e => run(e, 'MD61', who(p, 'planner', e, 'MD61'), { werks: p.werks, date: e.date }));
      // New standard prices each April, a night before the plants that are supplied from here
      const year = `${d.slice(0, 4)}0401`; if (d.slice(4) === '0324') night(d, hm(1140 + i * 4).slice(0, 4), 'CK40N', { werks: p.werks, date: year }); if (d.slice(4) === '0327') plan(d, 0, e => run(e, 'CK24', clerk, { werks: p.werks, date: year, action: 'mark' })); if (d.slice(4) === '0401') { night(d, hm(8 + i).slice(0, 4), 'CK24', { werks: p.werks, date: d, action: 'release' }); night(d, hm(300 + i * 2).slice(0, 4), 'MP38', { werks: p.werks, date: d, since: c.start, transfers: true, least: aim(p) }); }
    });
    if (wd === 6 && !off(d)) works.forEach((p, i) => q.push(d, hm(780 + i * 3, rng.int(0, 59)), e => complete(e, p))); if (dd === '05') plan(d, 0, close);
    if (dd === '01' && d > c.start) { const budat = addDays(d, -1); ['CO43', 'KKAO', 'KKS1', 'CO88'].forEach((t, i) => night(d, hm(225 + i * 15).slice(0, 4), t, { budat, werks: list })); }
  }
}

// ---------- the stores of all new plants ----------
/* Each month a part of one store is counted, before the year ends more. Mostly the count agrees. Once in a while things are moved to another store of the plant, or thrown away. */
function counts(h, who) {
  const { sys, c, rng, plan, last, run } = h, { db } = sys, hand = (p, e, t) => who(p, 'warehouse', e, t), stock = (p, lgort, more = '') => db.query(`SELECT d."MATNR" m,d."LABST" n,a."MEINS" u,a."MTART" t FROM "MARD" d JOIN "MARA" a ON a."MANDT"=d."MANDT" AND a."MATNR"=d."MATNR" WHERE d."MANDT"='800' AND d."WERKS"=? AND d."LGORT"=? AND d."LABST">0 AND a."XCHPF"='' ${more} ORDER BY 1`, p.werks, lgort);
  for (const p of h.group.plants) {
    const stores = [...new Set([p.lgort.raw, p.lgort.fin, p.lgort.spare].filter(Boolean))]; let turn = p.nr;
    for (let d = c.start; d <= last; d = addDays(d.slice(0, 6) + '28', 6).slice(0, 6) + '01') {
      const big = d.slice(4, 6) === '03', all = [...(big ? stores : [stores[turn++ % stores.length]])];
      for (const lgort of all) plan(d, rng.int(5, 24), e => {
        const items = rng.shuffle(stock(p, lgort)).slice(0, Math.round((big ? 30 : 14) * Math.max(0.6, p.weight))).filter(x => !db.select('ISEG', { MATNR: x.m, WERKS: p.werks, LGORT: lgort, XDIFF: '', XLOEK: '', XNZAE: '' }, { limit: 1 }).length).map(x => ({ matnr: x.m })).sort((a, b) => a.matnr < b.matnr ? -1 : 1); if (!items.length) return;
        const doc = run(e, 'MI01', hand(p, e, 'MI01'), { werks: p.werks, lgort, gidat: e.date, invnu: 'PI' + d.slice(2, 6) + p.werks.slice(1), text: (big ? 'Year-end count ' : 'Cycle count ') + d.slice(4, 6) + '/' + d.slice(0, 4), items }); if (!doc.ok) return; const k = { iblnr: doc.result.iblnr, gjahr: doc.result.gjahr }, now = m => db.one('MARD', { MATNR: m, WERKS: p.werks, LGORT: lgort })?.LABST || 0;
        plan(e, rng.int(0, 1), f => { const rows = db.select('ISEG', { IBLNR: k.iblnr, GJAHR: k.gjahr }, { order: 'ZEILI', fields: ['ZEILI', 'MATNR', 'MEINS'] }).map(i => { const have = now(i.MATNR); if (have < 2 || !rng.chance(0.08)) return { zeili: i.ZEILI, menge: have }; const x = have * (0.005 + rng.next() * 0.03), n = WHOLE.has(i.MEINS) ? Math.max(1, Math.round(x)) : r3(Math.max(0.1, Math.round(x * 10) / 10)); return { zeili: i.ZEILI, menge: r3(Math.max(0, have + (rng.chance(0.58) ? -n : n))) }; });
          if (run(f, 'MI04', hand(p, f, 'MI04'), { ...k, zldat: f.date, items: rows }).ok) plan(f, rng.int(0, 2), g => { if (!db.select('ISEG', { IBLNR: k.iblnr, GJAHR: k.gjahr }).some(i => i.MENGE < i.BUCHM && now(i.MATNR) < r3(i.BUCHM - i.MENGE))) run(g, 'MI07', hand(p, g, 'MI07'), { ...k, budat: g.date }); }); });
      });
      // Boxes and strapping are kept at the packing bench as well, oil and tools near the machines
      for (let i = rng.int(1, 3); i > 0; i--) plan(d, rng.int(1, 27), e => { const [from, to, t] = rng.chance(0.6) ? [p.lgort.raw, p.lgort.fin, 'VERP'] : [p.lgort.spare, p.lgort.raw, 'ERSA'], l = from && to && from !== to ? rng.shuffle(stock(p, from, `AND a."MTART"='${t}'`).filter(x => x.n >= 10)).slice(0, rng.int(1, 4)).filter(x => !sys.group.own?.has(x.m)) : []; // the parts of the problems (k-kit.js) stay where their case needs them
        if (l.length) run(e, 'MIGO', hand(p, e, 'MIGO'), { bwart: '311', budat: e.date, bldat: e.date, items: l.map(x => ({ matnr: x.m, werks: p.werks, lgort: from, umlgo: to, menge: WHOLE.has(x.u) ? Math.max(1, Math.floor(x.n * 0.2)) : r3(Math.floor(x.n * 2) / 10) })) }); });
      if (rng.chance(Math.min(1, 0.8 * p.weight))) plan(d, rng.int(1, 27), e => { const lgort = rng.pick(stores), l = rng.shuffle(stock(p, lgort).filter(x => x.n >= 5)).slice(0, rng.int(1, 3)); if (l.length) run(e, 'MIGO', hand(p, e, 'MIGO'), { bwart: '551', budat: e.date, bldat: e.date, bktxt: rng.pick(['Damaged in store', 'Rusted', 'Broken in handling', 'Out of date', 'Wet by rain']), items: l.map(x => ({ matnr: x.m, werks: p.werks, lgort, menge: WHOLE.has(x.u) ? Math.max(1, Math.floor(x.n * rng.int(1, 3) / 100)) : r3(Math.max(0.1, Math.floor(x.n * 2) / 100)), kostl: p.kostl.store, grund: '0001' })) }); });
    }
  }
}
export default { customizing, history };
