// Maintenance in the new plants: functional locations, machines, maintenance plans and counters, and two years of breakdowns, inspections and planned services with parts and hours.
import { addDays, pad, weekday } from '../../core/util.js';
import { CODES, LABOUR, TYPES, codeOf, monthEnd } from '../maintenance/settings.js';
import { call, ctxNumber, handlers as pm, nextKey, setStatus } from '../maintenance/plant.js';
import { put } from '../kit.js';
import { workday } from './places.js';
import { staff } from './who.js';
const END = '99991231', GO = '20140701', later = (a, b) => a > b ? a : b;
/* Areas of a plant: [key, text, field of kostl, plant section, lines, stations of a line, share of the machines, types]. */
const AREAS = {
  factory: [['MS', 'Machine shop', 'make0', 'MEC', 4, 3, 34, 'LATHE LATHE MILL MILL DRILL GRIND PUMP MOTOR PANEL'], ['AS', 'Assembly', 'make1', 'ASY', 3, 3, 24, 'HYDR CONV MOTOR PANEL CRANE BENCH'], ['PT', 'Paint and test', 'make2', 'PNT', 2, 2, 14, 'BOOTH BENCH PUMP MOTOR HVAC CONV'], ['UT', 'Utilities', 'utility', 'UTL', 1, 3, 12, 'COMPR GENSET PUMP MOTOR PANEL HVAC'], ['QL', 'Quality laboratory', 'quality', 'QLT', 1, 2, 5, 'GAUGE BENCH HVAC'], ['ST', 'Stores', 'store', 'STO', 1, 3, 8, 'FORKLIFT CRANE CONV FORKLIFT']],
  dc: [['WH', 'Warehouse', 'store', 'STO', 2, 3, 60, 'FORKLIFT FORKLIFT CONV PANEL HVAC'], ['LD', 'Loading bay', 'dispatch', 'STO', 1, 3, 30, 'CONV FORKLIFT'], ['UT', 'Power and air', 'store', 'UTL', 1, 1, 10, 'GENSET COMPR PANEL']],
  service: [['RP', 'Repair shop', 'repair', 'MEC', 2, 3, 65, 'LATHE HYDR BENCH CRANE PUMP MOTOR DRILL GRIND'], ['ST', 'Spare parts store', 'store', 'STO', 1, 2, 18, 'FORKLIFT CONV'], ['UT', 'Power and air', 'repair', 'UTL', 1, 1, 17, 'GENSET COMPR HVAC PANEL']],
};
const COUNT = { factory: 88, dc: 20, service: 30 }, TEAMS = { factory: [['MNT-MECH', 'Mechanical team'], ['MNT-ELEC', 'Electrical team']], dc: [['MNT-SITE', 'Site maintenance']], service: [['MNT-SITE', 'Site maintenance']] }, NAME = { 30: 'Monthly', 60: 'Two-monthly', 90: 'Quarterly', 180: 'Half-yearly', 365: 'Yearly' };
// A text of up to 40 characters: the kind of machine is shortened before its number
const short = (before, eq, after = '') => { const tag = eq.text.slice(eq.text.lastIndexOf(' ')), name = eq.text.slice(0, -tag.length), room = Math.max(0, 40 - before.length - tag.length - after.length); return (before + (name.length <= room ? name : name.slice(0, room).replace(/ \S*$/, ''))).trimEnd().slice(0, 40 - tag.length - after.length) + tag + after; };
const words = (kat, group) => CODES[kat][group].split('|'), horizon = (date, days) => addDays(date, -Math.min(5, Math.floor(days * 0.1)));

// Plant sections. The factories have those of the first one, the smaller places need fewer
function customizing(sys) { for (const p of sys.group.plants) if (p.kind !== 'factory') for (const [BEBER, FING] of [['STO', 'Stores'], ['UTL', 'Utilities'], ...(p.kind === 'service' ? [['MEC', 'Repair shop']] : [])]) put(sys, 'T357', { WERKS: p.werks, BEBER, FING }); }
function master(sys, c) {
  const { db } = sys, G = sys.group, r = sys.rng.fork('group/14/machines'), number = ctxNumber(sys), eve = addDays(c.start, -1), since = new Map(G.staff.map(s => [s.user, s.from])); let objid = +db.query('SELECT MAX("OBJID") m FROM "CRHD"')[0].m;
  const at = (p, d, tcode) => ({ sys, db, tcode, user: p.users.maintenance.find(u => since.get(u) <= d) || 'BATCHUSER', date: d, time: '1' + r.int(0, 6) + pad(r.int(0, 59), 2) + pad(r.int(0, 59), 2), number, error: (a, b, t) => { throw new Error(a + b + ' ' + t); } }), jobs = [], plans = []; G.equipment = []; G.points = []; G.due = new Map(); // planned dates that wait, by the day on which they are called
  for (const p of G.plants) {
    const first = workday(later(addDays(p.since, r.int(5, 60)), GO)), teams = p.teams = {}, sites = [], w = p.werks, k = f => /^make/.test(f) ? p.kostl.make[+f[4]] : p.kostl[f] || p.kostl.make[0];
    for (const [arbpl, text] of TEAMS[p.kind]) { const x = { OBJTY: 'A', OBJID: teams[arbpl] = pad(++objid, 8) }; put(sys, 'CRHD', { ...x, BEGDA: first, ENDDA: END, ARBPL: arbpl, WERKS: w, VERWE: '0005', PLANV: '009', VGWTS: 'SAP0', STEUS: 'PM01', XKOST: 'X', AEDAT_GRND: first, AENAM_GRND: at(p, first).user }); put(sys, 'CRTX', { ...x, SPRAS: 'E', KTEXT: text, KTEXT_UP: text.toUpperCase() }); put(sys, 'CRCO', { ...x, LASET: '000001', ENDDA: END, LANUM: '0001', BEGDA: first, KOKRS: '1000', KOSTL: p.kostl.maint, LSTAR: LABOUR.lstar, FORML: 'SAP008', LEINH: 'STD' }); }
    const loc = (tplnr, parent, text, beber, kostl) => pm.IL01(at(p, first, 'IL01'), { tplnr, parent, text, werks: w, beber, kostl }); loc(w, undefined, p.name, undefined, p.kostl.office);
    for (const [a, text, f, beber, lines, stations] of AREAS[p.kind]) { loc(`${w}-${a}`, w, text, beber, k(f)); const n = Math.max(1, Math.round(lines * Math.sqrt(p.weight))); for (let i = 1; i <= n; i++) { loc(`${w}-${a}-L${i}`, `${w}-${a}`, `${text}, line ${i}`, beber, k(f)); for (let j = 1; j <= stations; j++) { const s = `${w}-${a}-L${i}-S${pad(j, 2)}`; loc(s, `${w}-${a}-L${i}`, `${text}, line ${i}, station ${j}`, beber, k(f)); sites.push({ tplnr: s, a }); } } } p.sites = sites;
    const n = Math.round(COUNT[p.kind] * p.weight * (p.kind === 'factory' ? 1 : 1.4) * (0.92 + r.next() * 0.16)), count = {};
    for (let i = 0; i < n; i++) {
      const [a, , , , , , , mix] = r.weighted(AREAS[p.kind].map(x => [x, x[6]])), site = r.pick(sites.filter(s => s.a === a)), eqart = r.pick(mix.split(' ')), [text, group, makers, value] = TYPES[eqart], herst = r.weighted(makers.split('/').map((m, j) => [m, 6 / (j + 1) ** 1.5])), bought = r.chance(0.6) ? addDays(p.since, r.int(-60, 200)) : addDays(p.since, r.int(0, Math.max(200, (+eve.slice(0, 4) - +p.since.slice(0, 4)) * 365 - 60))), ansdt = later(bought > eve ? eve : bought, '20050401'), made = workday(later(ansdt, first)), tag = `${a}-${pad(count[a] = (count[a] || 0) + 1, 3)}`, shared = r.chance(0.006), team = p.kind !== 'factory' ? 'MNT-SITE' : group === 'ELECTRIC' ? 'MNT-ELEC' : 'MNT-MECH';
      jobs.push({ made: made > eve ? eve : made, go(d) {
        const e = pm.IE01(at(p, d, 'IE01'), { eqart, text: `${text} ${tag}`, tplnr: site.tplnr, kostl: shared ? '' : undefined, abckz: r.weighted([['1', 2], ['2', 4], ['3', 5]]), ansdt, answt: Math.round(value * (0.7 + r.next() * 0.6) / 100) * 100, herst, serge: herst.slice(0, 2).toUpperCase() + ansdt.slice(2, 4) + '-' + r.int(10000, 99999), typbz: eqart.slice(0, 3) + '-' + r.pick([100, 160, 200, 250, 320, 400]), invnr: `${w}/${pad(i + 1, 4)}`, gewrk: teams[team], tidnr: tag }), x = { equnr: e.equnr, werks: w, p, eqart, group, value, text: `${text} ${tag}`, made: d, weight: (value > 1e6 ? 3 : 1) * (0.3 + r.next() ** 3 * 4) }; G.equipment.push(x);
        if (/COMPR|GENSET|FORKLIFT/.test(eqart)) G.points.push({ eq: x, hours: r.int(900, 24000), daily: { COMPR: 14, GENSET: 1.4, FORKLIFT: 5 }[eqart] * (0.6 + r.next() * 0.6) });
        if (r.chance(0.62)) plans.push({ eq: x, days: r.weighted([[30, 12], [60, 12], [90, 40], [180, 24], [365, 12]]), auart: r.chance(0.3) ? 'PM03' : 'PM02', made: workday(addDays(d, r.int(5, 120))) }); } });
    }
  }
  jobs.sort((a, b) => a.made < b.made ? -1 : a.made > b.made ? 1 : 0).forEach(j => j.go(j.made)); // numbers rise with the day
  // Plans, with their last calls. Older ones are in the archive
  for (const x of plans.sort((a, b) => a.made < b.made ? -1 : a.made > b.made ? 1 : 0)) {
    const { eq, days, auart } = x, made = x.made > eve ? eve : x.made, ctx = at(eq.p, made, 'IP41'), t = pm.IP41(ctx, { equnr: eq.equnr, text: short(`${NAME[days]} ${auart === 'PM03' ? 'inspection' : 'service'} `, eq), days, auart, sort: NAME[days].toUpperCase(), stadt: made }); let n = 0, d = addDays(made, r.int(3, days)); const all = []; while (d <= eve) { all.push(d); d = addDays(d, days); }
    all.forEach((y, i) => { if (i >= all.length - 4) call(ctx, t.warpl, i + 1, y, days, { ABRUD: horizon(y, days) < made ? made : horizon(y, days), ABRNA: 'BATCHUSER', TSABR: 'X', LRMDT: addDays(y, r.int(1, 6)) > eve ? eve : addDays(y, r.int(1, 6)), TSENQ: 'X' }); }); n = all.length + 1; call(ctx, t.warpl, n, d, days); db.update('MPLA', { WARPL: t.warpl }, { ABNUM: n }); wait(G, { warpl: t.warpl, eq, days, auart }, d);
  }
  const atinn = db.select('CABN', { ATNAM: 'RUNNING_HOURS' }, { fields: ['ATINN'], limit: 1 })[0]?.ATINN; for (const x of atinn ? G.points : []) { x.point = nextKey(db, 'IMPTT', 'POINT', 12); db.insert('IMPTT', { POINT: x.point, MPOBJ: 'IE' + x.eq.equnr, PSORT: 'HOURS', PTTXT: 'Running hours', MLANG: 'E', MPTYP: 'M', ERDAT: x.eq.made, ERNAM: at(x.eq.p, x.eq.made).user, ATINN: atinn, EXPON: 0, DECIM: 0, MRNGU: 'STD', INDCT: 'X', CJUMP: 99999 * 3600, CJUMPI: 'X' }); }
}
const wait = (G, plan, date) => { plan.next = date; const d = horizon(date, plan.days), l = G.due.get(d); l ? l.push(plan) : G.due.set(d, [plan]); };

function history(h) {
  const { sys, c, q, last, U, m, run, off, clock, plan, posted, group: G } = h, { db } = sys, hr = m.hr; if (!G.equipment || !G.employees) return; const r = h.rng.fork('upkeep'), who = staff({ ...h, rng: r }), tech = (p, e, t) => who(p, 'maintenance', e, t), minutes = t => +t.slice(0, 2) * 60 + +t.slice(2, 4);
  const crews = new Map(G.plants.map(p => [p.werks, []])); let known = 0; const crew = w => { for (; known < G.employees.length; known++) { const p = G.employees[known]; if (p.dept === 'MNT' && /^W/.test(p.persk)) crews.get(p.werks).push(p); } return crews.get(w); };
  // Who does the work: somebody who is there and still has the hours that day
  const load = new Map(), has = (p, d) => load.get(d + p.pernr) || 0, there = (w, d) => crew(w).filter(p => p.hire <= d && !(p.left && p.left <= d) && !hr.isAway(p.pernr, d)), free = (w, d, hours) => there(w, d).filter(p => has(p, d) + hours <= 8), book = (p, d, hours) => load.set(d + p.pernr, has(p, d) + hours);
  // Parts from the store of the plant that fit the price of the machine
  const kinds = new Map(), spares = eq => eq.spares ??= (() => { const { werks: w } = eq; if (!kinds.has(w)) kinds.set(w, G.materials.filter(x => x.type === 'ERSA' && x.werks.includes(w))); const all = kinds.get(w), fit = all.filter(x => x.price < eq.value / 5); return r.shuffle(fit.length ? fit : all).slice(0, r.int(5, 9)); })(), stock = (w, x) => db.one('MARD', { MATNR: x.matnr, WERKS: w, LGORT: '0003' })?.LABST || 0, partsOf = (eq, max) => r.shuffle(spares(eq)).slice(0, r.int(1, max)).map(x => ({ matnr: x.matnr, menge: x.price > 2500 ? 1 : r.int(1, 4) })), done = new Map(G.plants.map(p => [p.werks, []]));

  // ---------- One order from release to completion
  function work(e, o) { const wants = o.parts ? db.query(`SELECT "RSPOS" p,"MATNR" m,"BDMNG" n FROM "RESB" WHERE "MANDT"=? AND "RSNUM"=(SELECT "RSNUM" FROM "AFKO" WHERE "MANDT"=? AND "AUFNR"=?) ORDER BY 1`, db.mandt, db.mandt, o.aufnr).map(x => ({ rspos: x.p, matnr: x.m, menge: x.n })) : []; plan(e, o.stop ? 0 : r.int(0, 3), f => supply(f, o, wants, 0)); }
  function supply(e, o, wants, tries) { // waits for parts that are not in stock, then goes on without them
    const p = o.eq.p, have = wants.filter(x => stock(p.werks, x) >= x.menge), missing = wants.filter(x => !have.includes(x)); if (have.length) run(e, 'MIGO_GI', who(p, 'warehouse', e, 'MIGO_GI'), { aufnr: o.aufnr, budat: e.date, items: have });
    if (missing.length && tries < 2 && r.chance(o.stop ? 0.2 : 0.6)) return plan(e, r.int(2, 9), f => supply(f, o, missing, tries + 1)); labour(e, o, Math.max(0.5, Math.round(o.hours * (0.7 + r.next() * 0.7) * 2) / 2), 0);
  }
  function labour(e, o, rest, tries) {
    const p = o.eq.p, day = tries || o.last ? e.date : posted(e, o.from), hours = Math.min(8, rest), l = r.shuffle(free(p.werks, day, hours)); if (l.length < Math.min(o.persons, there(p.werks, day).length || 1) && tries < 12) return plan(e, 1, f => labour(f, o, rest, tries + 1)); if (!l.length) return;
    const men = l.slice(0, o.persons), user = tech(p, e, 'IW41'); men.forEach((x, i) => { book(x, day, hours); run(e, 'IW41', user, { aufnr: o.aufnr, vornr: '0010', hours, pernr: x.pernr, budat: day, isdd: day, final: rest <= hours && i === men.length - 1, text: o.auart === 'PM01' ? r.pick(['Repaired and tested', 'Part changed', 'Adjusted', 'Repaired']) : r.pick(['Done as planned', 'Done']) }); }); o.last = day; o.took = (o.took || 0) + hours;
    if (rest > hours) plan(e, 1, f => labour(f, o, rest - hours, 0)); else finish(e, o);
  }
  function finish(e, o) {
    const p = o.eq.p; if (o.qmnum) plan(e, o.stop && r.chance(0.7) ? 0 : r.int(0, 3), f => run(f, 'IW22', tech(p, f, 'IW22'), { qmnum: o.qmnum, ...(o.stop && again(f, o)) })); if (r.chance(0.008)) return; // nobody completes it
    plan(e, r.weighted([[r.int(0, 4), 80], [r.int(5, 20), 16], [r.int(30, 70), 4]]), f => { if (run(f, 'IW32', tech(p, f, 'IW32'), { aufnr: o.aufnr, do: 'teco' }).ok) done.get(p.werks).push({ aufnr: o.aufnr, date: f.date }); });
  }
  // When the machine ran again
  function again(e, o) { const now = e.date === o.last ? minutes(e.time) : 1439, same = o.last <= o.stop.d, from = same ? minutes(o.stop.t) : 0, end = Math.max(from + 5, Math.min(same ? from + r.int(20, 240) + Math.round(o.took * 45) : r.int(500, 1150), now, 1439)); return { ausbs: same ? o.stop.d : o.last, auztb: pad(Math.floor(Math.min(1439, end) / 60), 2) + pad(Math.min(1439, end) % 60, 2) + '00' }; }

  // ---------- Where orders come from
  // gone: the machine was scrapped or sold (08-assets.js)
  function breakdown(e, eq, damage = r.int(0, 5)) {
    if (eq.gone) return;
    const p = eq.p, part = r.chance(0.7) ? damage : r.int(0, 5), qmtxt = short(`${words('C', eq.group)[damage]}, `, eq), stop = r.chance(0.45), priok = r.weighted(stop ? [['1', 5], ['2', 6]] : [['2', 2], ['3', 6], ['4', 2]]), hour = Math.max(6, +e.time.slice(0, 2) - r.int(0, 2)), t = hour < +e.time.slice(0, 2) ? pad(hour, 2) + e.time.slice(2) : pad(+e.time.slice(0, 2), 2) + '0000';
    const n = run(e, 'IW24', tech(p, e, 'IW24'), { equnr: eq.equnr, group: eq.group, fecod: codeOf(damage), oteil: codeOf(part), urcod: codeOf(r.int(0, 6)), qmtxt, priok, ausvn: e.date, auztv: t, breakdown: stop, task: codeOf(r.int(0, 3)), fetxt: r.pick(['Seen at start of shift', 'Reported by operator', 'Stopped during work', '', '']) }); if (!n.ok) return;
    plan(e, stop ? 0 : { 2: r.int(0, 1), 3: r.int(1, 5), 4: r.int(3, 14) }[priok], f => order(f, eq, { auart: 'PM01', qmnum: n.result.qmnum, text: qmtxt, op: `${r.pick(['Repair', 'Replace', 'Check and repair'])} ${words('B', eq.group)[part].toLowerCase()}`, priok, stop: stop && { d: e.date, t } }));
  }
  function order(e, eq, { auart, qmnum, text, op, priok, stop, hours = r.weighted([[r.int(1, 3), 5], [r.int(3, 8), 4], [r.int(8, 18), 1]]), persons = hours > 2 ? r.weighted([[1, 3], [2, 5], [3, 1]]) : 1, parts = r.chance(0.6) ? partsOf(eq, 3) : [] }) {
    if (eq.off || eq.gone && auart !== 'PM01') return; // what was reported before is still closed
    const p = eq.p, now = stop || priok < '3' || r.chance(0.7), n = run(e, 'IW31', tech(p, e, 'IW31'), { auart, equnr: eq.equnr, ktext: text, priok, gstrp: e.date, gltrp: addDays(e.date, r.int(1, 9)), qmnum, ops: [{ text: op, hours, persons }], parts, release: now }); if (!n.ok) return; const o = { aufnr: n.result.aufnr, eq, auart, qmnum, hours, persons, parts: parts.length, stop, from: e.date };
    if (now) work(e, o); else plan(e, r.weighted([[r.int(1, 6), 8], [r.int(10, 35), 2]]), f => { if (r.chance(0.02)) return run(f, 'IW32', tech(p, f, 'IW32'), { aufnr: o.aufnr, do: 'delete' }); if (run(f, 'IW32', tech(p, f, 'IW32'), { aufnr: o.aufnr, do: 'release' }).ok) { o.from = f.date; work(f, o); } });
  }
  const request = (e, eq) => { if (eq.gone) return; const part = r.pick(words('B', eq.group)).toLowerCase(), text = short(`${r.pick(['Modify', 'Improve access to', 'Renew', 'Check'])} ${part}, `, eq), n = run(e, 'IW26', tech(eq.p, e, 'IW26'), { equnr: eq.equnr, qmtxt: text, priok: r.pick(['3', '4']) }); if (n.ok && r.chance(0.85)) plan(e, r.int(3, 30), f => order(f, eq, { auart: 'PM01', qmnum: n.result.qmnum, text, op: `Renew ${part}`, priok: '4' })); };
  const inspect = (e, eq) => order(e, eq, { auart: 'PM03', text: short('Safety inspection ', eq), op: 'Inspect and record', priok: '4', hours: 2, persons: 1, parts: [] });
  // The nightly job calls the plans of these plants before it calls the others
  const called = e => { G.called = e.date; for (const [d, l] of G.due) if (d <= e.date) { G.due.delete(d); for (const x of l) { const y = run(e, 'IP30', U.batch, { warpl: x.warpl, parts: () => x.auart === 'PM02' && x.days >= 60 && r.chance(0.45) ? partsOf(x.eq, 2) : [] }); if (!y.ok) continue; for (const o of y.result.orders) work(e, { aufnr: o.aufnr, eq: x.eq, auart: x.auart, ...o.ops[0], parts: 1, from: e.date }); wait(G, x, addDays(x.next, x.days)); } } };

  // ---------- The calendar
  const at = new Map(G.plants.map(p => { const l = G.equipment.filter(x => x.werks === p.werks); return [p, { l, w: l.map(x => [x, x.weight]) }]; })), closed = new Set();
  for (let d = c.start; d <= last; d = addDays(d, 1)) {
    q.push(d, '012500', called); if (off(d)) continue; const wd = weekday(d), k = wd === 6 ? 0.5 : 1;
    for (const [p, { l, w }] of at) { if (!l.length) continue; const n = k * p.weight * (p.kind === 'factory' ? 0.55 : 0.3), often = x => r.chance(Math.min(1, x)); if (often(n)) q.push(d, clock(), e => breakdown(e, r.weighted(w))); if (often(n * 0.15)) q.push(d, clock(), e => request(e, r.pick(l))); if (often(n * 0.25)) q.push(d, clock(), e => inspect(e, r.pick(l))); }
    if (d.slice(6) >= '11' && !closed.has(d.slice(0, 6))) { closed.add(d.slice(0, 6)); for (const p of G.plants) q.push(d, '18' + pad(r.int(0, 59), 2) + pad(r.int(0, 59), 2), e => { const l = done.get(p.werks), old = l.filter(o => o.date < addDays(d, -30)); if (old.length && run(e, 'IW38', tech(p, e, 'IW38'), { orders: old.map(o => o.aufnr) }).ok) done.set(p.werks, l.filter(o => !old.includes(o) || !db.count('JEST', { OBJNR: 'OR' + o.aufnr, STAT: 'I0046', INACT: '' }))); }); }
  }
  for (const x of G.points) if (x.point) { let v = x.hours; for (let d = c.start; d <= last; d = addDays(monthEnd(d), 1)) plan(d, r.int(0, 4), e => { if (!x.eq.gone && run(e, 'IK11', tech(x.eq.p, e, 'IK11'), { point: x.point, value: Math.round(v) }).ok) v += Math.max(1, x.daily) * 30 * (0.8 + r.next() * 0.4); }, clock()); }
  // Two or three machines that fail again and again in the same way
  const pool = r.shuffle(G.equipment.filter(x => x.weight < 1.5 && x.p.kind === 'factory')); for (let i = r.int(2, 3); i > 0 && pool.length; i--) { const eq = pool.pop(), damage = r.int(0, 5); for (let d = addDays(c.start, r.int(5, 50)); d <= last; d = addDays(d, r.int(15, 38))) plan(d, 0, e => breakdown(e, eq, damage)); }
}
function verify(sys, c, assert) {
  const { db } = sys, G = sys.group; if (!G.equipment) return; const list = G.plants.map(p => `'${p.werks}'`).join(',');
  for (const p of G.plants) { assert.ok(db.count('IFLOT', { IWERK: p.werks }) > 6, `functional locations of ${p.werks}`); assert.ok(db.count('EQUZ', { IWERK: p.werks }) > 5, `machines of ${p.werks}`); assert.ok(db.count('MPOS', { IWERK: p.werks }) > 2, `plans of ${p.werks}`); }
  // IP30 leaves out a machine that was scrapped or sold in the meantime: its date stays open, as in SAP
  assert.deepEqual(db.query(`SELECT h."WARPL" FROM "MHIS" h JOIN "MPOS" i ON i."MANDT"=h."MANDT" AND i."WARPL"=h."WARPL" WHERE i."IWERK" IN (${list}) AND h."ABRUD"='00000000' AND h."HORDA"<=? AND NOT EXISTS (SELECT 1 FROM "EQUI" e JOIN "JEST" s ON s."MANDT"=e."MANDT" AND s."OBJNR"=e."OBJNR" AND s."STAT"='I0320' AND s."INACT"='' WHERE e."MANDT"=i."MANDT" AND e."EQUNR"=i."EQUNR") LIMIT 3`, G.called), [], 'every planned date that is reached is called, unless the machine is out of use');
  assert.deepEqual(db.query(`SELECT a."RUECK" FROM "AFRU" a JOIN "AUFK" o ON o."MANDT"=a."MANDT" AND o."AUFNR"=a."AUFNR" AND o."AUTYP"='30' JOIN "PA2001" l ON l."MANDT"=a."MANDT" AND l."PERNR"=a."PERNR" AND l."BEGDA"<=a."ISDD" AND l."ENDDA">=a."ISDD" WHERE o."WERKS" IN (${list}) LIMIT 3`), [], 'nobody repairs machines while on leave');
  assert.deepEqual(db.query(`SELECT DISTINCT l."SWERK", l."BEBER" FROM "ILOA" l WHERE l."SWERK" IN (${list}) AND l."BEBER"<>'' AND NOT EXISTS (SELECT 1 FROM "T357" t WHERE t."MANDT"=l."MANDT" AND t."WERKS"=l."SWERK" AND t."BEBER"=l."BEBER")`), [], 'the plant sections are in T357');
}
export default { customizing, master, history, verify };
