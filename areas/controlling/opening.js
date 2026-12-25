// What the company owned and planned before the two years begin: about 400 assets taken over on 31 March 2024, the postings since then, old internal orders.
import * as germany from './germany.js';
import { r2, sum, pad, addDays, fiscal } from '../../core/util.js';
import { ACC } from '../../setup/company.js';
import { acc } from '../kit.js';
import { CLASS, CENTRES, FIGURES, LATE, LOCATIONS, OVERHEAD, YEARLY, ORDER_WORDS, figure, invent } from './data.js';
import { hierarchy, maker } from './settings.js';
import { activityControl } from './commitments.js';
import { activityObject } from '../co.js';
import { schedule, monthNo } from './assets.js';
const must = r => { if (!r.ok) throw new Error('Opening of assets and controlling: ' + r.message); return r.result; };
const TAKEOVER = '20240331', BASE = new Set(['0000101100', '0000101200', '0000101300', '0000101400', '0000101500', '0000101600', '0000102100', '0000109100', '0000109200', '0000109300', '0000201100', '0000209100']);

export const plantOf = kostl => [...CENTRES, LATE].find(k => k.kostl === kostl)?.werks || '';
// Where an asset stands. An office asset of the head office has no plant.
export const place = (r, kostl, werks = plantOf(kostl)) => ({ kostl, werks, stort: LOCATIONS[werks] ? r.pick(Object.keys(LOCATIONS[werks])) : '', raumn: !werks || r.chance(0.5) ? `${r.pick('ABCD')}${r.int(1, 40)}` : '' });
// Depreciation of an asset up to the end of a fiscal year, with the same rules as in the system.
function upTo(k, area, aktiv, cost, year) {
  const [life, key, rate] = CLASS[k].terms[area], f = fiscal(aktiv), t = { L: k === 5000 && area !== '15' ? 1 : life * 12, rate, f: key === 'RPS5' ? 0.95 : 1, s: k === 4000 ? Infinity : monthNo(f.gjahr, f.monat) }; let a = 0;
  for (let y = +f.gjahr; y <= year; y++) a = r2(a + schedule(t, y, { cost: y === +f.gjahr ? 0 : cost, acc: a }, y === +f.gjahr ? [{ p: +f.monat, amt: cost }] : [])[12]); return a;
}

/* Costs planned for a year, per cost centre and month: overhead from what the bills usually are, depreciation from the assets, wages by the people on it when there is a payroll. */
export function costPlan(db, r, gjahr, factor = 1, past) {
  const plans = [], list = [...CENTRES, ...(+gjahr <= 2025 ? [LATE] : [])], put = (kostl, kstar, month, shape = () => 1) => { const base = month * factor * (0.94 + r.next() * 0.12); if (month > 0) plans.push({ kostl, kstar, months: Array.from({ length: 12 }, (_, i) => Math.round(base * shape(i) / 100) * 100) }); }, summer = i => [1.12, 1.18, 1.1, 1, 1, 0.98, 0.95, 0.9, 0.9, 0.92, 0.95, 1][i];
  const cost = new Map(), add = (kostl, kstar, v) => cost.set(kostl + kstar, (cost.get(kostl + kstar) || 0) + v);
  if (!past) for (const o of OVERHEAD) for (const b of ['1000', '2000']) { const ks = o.kostl ? list.filter(k => k.bukrs === b && o.kostl.includes(k.kostl)) : list.filter(k => k.bukrs === b); for (const k of ks) add(k.kostl, o.hkont, o.n[b] * (o.lo + o.hi) / 2 / ks.length * 1.05); }
  if (!past) for (const y of YEARLY) for (const k of y.kostl) add(k, y.hkont, (y.lo + y.hi) / 2 * y.months.length / 12);
  if (!past) for (const b of ['1000', '2000']) { const ks = list.filter(k => k.bukrs === b && BASE.has(k.kostl)); for (const k of ks) for (const [kstar, v] of [[ACC.rent, 300000], [ACC.telecom, 39000], [ACC.office, 23000], [ACC.repairs, 50000]]) add(k.kostl, kstar, v / ks.length); }
  for (const x of db.query(`SELECT z."KOSTL" k, b."KTNAFG" a, SUM(v."NAFAP") v FROM "ANLC" v JOIN "ANLA" m ON m."MANDT"=v."MANDT" AND m."BUKRS"=v."BUKRS" AND m."ANLN1"=v."ANLN1" AND m."ANLN2"=v."ANLN2" JOIN "ANLZ" z ON z."MANDT"=v."MANDT" AND z."BUKRS"=v."BUKRS" AND z."ANLN1"=v."ANLN1" AND z."ANLN2"=v."ANLN2" AND z."BDATU"='99991231'
    JOIN "T095B" b ON b."MANDT"=v."MANDT" AND b."KTOPL"='RPCA' AND b."KTOGR"=m."KTOGR" AND b."AFABE"='01' WHERE v."AFABE"='01' AND v."BUKRS" IN ('1000','2000') AND v."GJAHR"=(SELECT MAX("GJAHR") FROM "ANLC" WHERE "BUKRS" IN ('1000','2000')) AND z."KOSTL"<>'' GROUP BY 1,2 HAVING SUM(v."NAFAP")<0 ORDER BY 1,2`)) if (list.some(k => k.kostl === x.k)) add(x.k, x.a, -x.v / 12);
  // Everything else as in the year so far: past = its fiscal year. The months that have costs are counted, the last one may be half full.
  if (past) { const M = Array.from({ length: 12 }, (_, i) => `"WKG${pad(i + 1, 3)}"`), COSTS = `FROM "COSP" WHERE "OBJNR" LIKE 'KS1000%' AND "GJAHR"=? AND "WRTTP"='04' AND "KSTAR" BETWEEN '0000400000' AND '0000479999'`, all = Object.values(db.query(`SELECT ${M.map(m => `SUM(${m})`)} ${COSTS}`, past)[0]).map(Number), n = Math.max(1, all.filter(v => v > Math.max(...all) / 4).length); for (const x of db.query(`SELECT substr("OBJNR",7) k, "KSTAR" a, SUM(${M.join('+')}) v ${COSTS} GROUP BY 1,2 ORDER BY 1,2`, past)) if (list.some(k => k.kostl === x.k)) add(x.k, x.a, x.v / n); }
  else for (const x of db.query(`SELECT "KOSTL" k, COUNT(DISTINCT "PERNR") n FROM "PA0001" WHERE "ENDDA">=? GROUP BY 1 ORDER BY 1`, gjahr + '0401')) { const k = list.find(y => y.kostl === x.k); if (k) { add(x.k, k.kosar === 'F' ? '0000420000' : '0000430000', x.n * (k.kosar === 'F' ? 9800 : 15200)); add(x.k, '0000431000', x.n * 11000); add(x.k, '0000441000', x.n * 1100); } }
  for (const [key, v] of [...cost].sort()) put(key.slice(0, 10), key.slice(10), v, key.endsWith('471000') ? summer : undefined);
  // Repairs in the shops grow with the machine hours: two thirds are planned on that activity type
  const machine = new Set(db.select('COKL', { GJAHR: gjahr, VERSN: '000' }, { fields: ['OBJNR'] }).map(x => x.OBJNR)); return plans.flatMap(p => { if (p.kstar !== ACC.repairs || !machine.has(activityObject(p.kostl, 'MACH'))) return [p]; const part = p.months.map(v => Math.round(v * 0.65 / 100) * 100); return [{ ...p, months: p.months.map((v, i) => v - part[i]) }, { ...p, lstar: 'MACH', months: part }]; });
}

// Planned key figures of a year: the same number in every month.
export const figurePlan = () => CENTRES.flatMap(k => FIGURES.map(f => ({ kostl: k.kostl, stagr: f.stagr, months: Array(12).fill(figure(f.stagr, k)) }))).filter(x => x.months[0]);
export function opening(sys, c) {
  const { db } = sys, own = sys.master.controlling, r = sys.rng.fork('controlling/opening'), U = sys.users, used = new Map(sys.usage), man = U.by.assetacc[0], co = U.by.costacc[0], notes = own.notes = { wrong: [], twins: [], gone: [], found: [], project: [], missing: [] };
  const run = (t, date, p, user = U.batch, time = '101500') => must(sys.run(t, { user, date, time }, p)); hierarchy(db, r.fork('heads'));

  const abroad = germany.opening(sys, must); // company 3000 keeps the calendar year

  // ---------- The assets up to March 2024
  const old = [], closed = Object.fromEntries(own.closed.map(k => [k.kostl, k])), add = (bukrs, x, aktiv, more = {}) => { const a = { bukrs, ...x, aktiv, ...more }; old.push(a); return a; };
  const day = (a, b) => addDays(`${r.int(a, b)}0401`, r.int(0, 355)), age = { 1100: [2006, 2019], 2000: [2009, 2023], 3000: [2010, 2023], 3100: [2013, 2023], 3200: [2016, 2023], 3300: [2013, 2023], 5000: [2015, 2023], 6000: [2016, 2023] };
  const land = (bukrs, txt50, value, aktiv) => add(bukrs, { k: 1000, anlkl: CLASS[1000].anlkl, txt50, typbz: '', herst: '', sernr: '', value, kostl: acc(109100) }, aktiv);
  land('1000', 'Factory land, industrial area', r.int(180, 420) * 100000, '20060518'); land('1000', 'Land for spares depot', r.int(40, 110) * 100000, '20110905');
  for (const [bukrs, counts] of [['1000', { 1100: 8, 2000: 104, 3000: 44, 3100: 14, 3200: 86, 3300: 30, 5000: 26, 6000: 11 }], ['2000', { 2000: 7, 3000: 9, 3100: 3, 3200: 15, 3300: 6, 5000: 4 }]]) for (const [k, n] of Object.entries(counts)) for (let i = 0; i < n; i++) {
    let x = invent(r, +k, bukrs); const aktiv = day(...age[k]), a = add(bukrs, x, aktiv > '20240310' ? '20240112' : aktiv);
    if (+k === 2000 && x.value > 1e6 && r.chance(0.16)) for (let j = r.int(1, 2); j > 0; j--) { const d = addDays(a.aktiv, r.int(300, 2200)); if (d < '20240301') old.push({ ...a, main: a, aktiv: d, txt50: r.pick(['Control upgrade', 'Tool changer', 'Coolant unit', 'Safety enclosure', 'Drive replacement']), value: Math.round(x.value * (0.04 + r.next() * 0.1) / 100) * 100, sernr: '', typbz: '' }); }
  }
  for (const a of r.shuffle(old.filter(a => a.bukrs === '1000' && [2000, 3000, 3200].includes(a.k) && !a.main && a.aktiv > '20160401')).slice(0, 8)) a.kostl = LATE.kostl; // the pattern shop
  // Bought together: a few pairs of the same kind on one bill. Each has its own serial number.
  for (let i = 0; i < r.int(6, 9); i++) { const x = r.pick(old.filter(a => [3200, 2000].includes(a.k) && a.sernr && !a.main && !a.pair)), s = String(+x.sernr.replace(/\D/g, '') + 1), b = { ...x, sernr: x.sernr.replace(/\d+/, s) }; x.pair = b.pair = true; old.push(b); notes.pairs = [...(notes.pairs || []), [x, b]]; }
  // The same thing entered a second time some weeks later
  for (let i = r.int(8, 11); i > 0; i--) { const x = r.pick(old.filter(a => [2000, 3200, 3300].includes(a.k) && a.sernr && !a.main && !a.pair && a.aktiv > '20170401')), b = { ...x, twin: true, late: r.int(12, 50) }; x.pair = b.pair = true; old.push(b); notes.twins.push([x, b]); }
  // Entered in a class where it does not belong
  for (let i = r.int(3, 5); i > 0; i--) { const to = r.pick([3000, 3000, 2000, 3300]), x = r.pick(old.filter(a => a.k === 3200 && /^(Laptop|Desktop|Server|Colour)/.test(a.txt50) && a.aktiv > '20190401' && !a.pair && !a.wrong)); Object.assign(x, { wrong: 3200, k: to, anlkl: CLASS[to].anlkl }); notes.wrong.push(x); }
  const cabinet = add('1000', { ...invent(r, 3000), txt50: 'Steel cabinet for server room', value: r.int(30, 60) * 1000, kostl: acc(109300) }, day(2019, 2022)); notes.cabinet = cabinet;
  // Money in projects that are not finished, or were finished without anyone telling the accountant
  for (const [n, y] of [[r.int(6, 8), [2020, 2022]], [r.int(2, 3), [2023, 2023]]]) for (let i = 0; i < n; i++) { const w = r.pick(['Solar roof phase', 'Effluent plant', 'New paint line', 'Pump test bed', 'Warehouse mezzanine', 'Fire hydrant ring', 'Compressor house', 'Parking shed', 'Rain water tank', 'Boundary wall', 'Dust collector', 'Cable trench']) + ' ' + r.int(1, 4), a = add('1000', { k: 4000, anlkl: CLASS[4000].anlkl, txt50: w, typbz: '', herst: '', sernr: '', value: r.int(12, 260) * 10000, kostl: r.pick([acc(101200), acc(101400), acc(101800)]) }, day(...y)); a.stuck = y[1] < 2023; notes.project.push(a); }
  // Nobody has seen these for years. They are fully written off, so nothing in the monthly run reminds anyone.
  const life = a => CLASS[a.k].terms['01'][0], spent = old.filter(a => [3000, 3200, 3300].includes(a.k) && !a.pair && !a.wrong && a.aktiv < `${2020 - life(a)}0401`), gone = r.shuffle(spent).slice(0, r.int(8, 14)); for (const a of gone) { a.gone = true; notes.gone.push(a); }
  for (const a of old) if (!a.gone && ![1000, 1100, 4000, 5000, 6000].includes(a.k)) a.ivdat = a.aktiv > '20230701' ? '' : `${r.pick(['2022', '2023', '2024'])}0${r.int(1, 2)}${pad(r.int(3, 26), 2)}`;
  for (const a of gone) a.ivdat = `${r.int(Math.max(2016, +a.aktiv.slice(0, 4) + 1), 2020)}0${r.int(1, 2)}${pad(r.int(3, 26), 2)}`;
  // Left on a cost centre that was closed, and standing in one plant but charged to another
  for (const a of r.shuffle(spent.filter(a => !a.gone && a.bukrs === '1000')).slice(0, r.int(3, 6))) { const k = r.pick(own.closed.filter(x => x.bukrs === a.bukrs)) || null; if (k) { a.kostl = k.kostl; a.werks = k.werks; if (a.aktiv > k.to) a.aktiv = addDays(k.to, -400); } }
  for (const a of r.shuffle(old.filter(a => a.k === 2000 && a.bukrs === '1000' && !a.main && !a.pair && !closed[a.kostl] && plantOf(a.kostl))).slice(0, r.int(9, 12))) a.werks = plantOf(a.kostl) === '1010' ? '1020' : '1010';

  for (const a of r.shuffle(old.filter(a => a.k === 3200 && a.bukrs === '1000' && !plantOf(a.kostl) && !closed[a.kostl])).slice(0, 5)) a.werks = '1010'; // head office computers that stand in the factory

  for (const a of old) { const f = a.aktiv < '20140401' ? '20140320' : addDays(a.aktiv, a.late || r.int(0, 12)); a.on = f; }
  const late = []; for (const a of sys.group?.oldAssets?.() || []) (a.aktiv > TAKEOVER ? late : old).push(a); // the new plants (areas/group/08-assets.js) bring theirs, with place, day and person
  old.sort((a, b) => a.on < b.on ? -1 : a.on > b.on ? 1 : (a.main ? 1 : 0) - (b.main ? 1 : 0));
  for (const a of old) {
    const w = a.werks ?? plantOf(a.kostl), at = a.at || place(r, a.kostl, w), sub = a.main && a.main.anln1, area = Object.fromEntries(['01', '15', '20'].map(x => [x, a.k === 1000 || a.k === 4000 ? 0 : upTo(a.k, x, a.aktiv, a.value, 2023)]));
    Object.assign(a, run('AS91', TAKEOVER, { ...at, bukrs: a.bukrs, anlkl: a.anlkl, txt50: a.txt50, typbz: a.typbz, herst: a.herst, sernr: a.sernr, invnr: a.invnr ?? (sub || [1000, 4000, 6000].includes(a.k) ? '' : `INV-${pad(old.indexOf(a) + 101, 5)}`), anln1: sub || undefined, menge: a.k === 5000 ? r.int(2, 12) : a.k === 2000 ? 1 : 0, aktiv: a.aktiv, year: '2023', cost: a.k === 5000 ? Math.round(a.value) : a.value, ivdat: a.ivdat, on: a.on, by: a.by || maker(c, r, a.on, a.on < '20180401' ? 'ap' : a.on < '20210401' ? 'accountant' : 'assetacc'), acc: area }));
  }
  for (const b of c.companies) { run('OASV', TAKEOVER, { bukrs: b.bukrs, budat: TAKEOVER, offset: [{ hkont: acc(165000), share: 0.35 }, { hkont: ACC.equity, share: 0.2 }, { hkont: ACC.retained, share: 0.45 }] }, U.batch, '183000'); run('AJRW', '20240401', { bukrs: b.bukrs, gjahr: '2024' }, U.batch, '001000'); }

  // ---------- April to November 2024: purchases and the monthly depreciation
  const steps = []; for (let i = 0; i < 38; i++) steps.push([addDays('20240402', r.int(0, 238)), 'buy']); for (const a of late) steps.push([a.aktiv, 'buy', a]); for (let m = 4; m <= 11; m++) steps.push([addDays(m === 12 ? '20250101' : `2024${pad(m + 1, 2)}01`, -1), 'run', m - 3]); for (const [d, fn] of abroad) if (d < TAKEOVER) fn(); else steps.push([d, 'abroad', fn]); steps.sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : 1);
  for (const [date, what, period] of steps) {
    if (what === 'abroad') { period(); continue; }
    if (what === 'run') { for (const b of c.companies) run('AFAB', date, { bukrs: b.bukrs, gjahr: '2024', peraf: period }, U.batch, '232000'); continue; }
    const mine = period, bukrs = mine ? mine.bukrs : r.chance(0.86) ? '1000' : '2000', x = mine || invent(r, r.weighted([[2000, 9], [3000, 8], [3100, 2], [3200, 15], [3300, 5], [5000, 4], [6000, bukrs === '1000' ? 2 : 0]]), bukrs), a = run('AS01', date, { bukrs, ...x, ...(mine ? mine.at : place(r, x.kostl)) }, man); if (mine) Object.assign(mine, a);
    run('ABZON', date, { bukrs, ...a, wrbtr: x.value, budat: date, text: x.txt50 }, man, '113000');
    const loan = Math.round(x.value * 0.7); run('FB50', date, { bukrs, budat: date, text: 'Payment of ' + x.txt50.slice(0, 20), items: [{ hkont: acc(199990), shkzg: 'S', wrbtr: x.value }, { hkont: acc(165000), shkzg: 'H', wrbtr: loan }, { hkont: ACC.bank, shkzg: 'H', wrbtr: r2(x.value - loan) }] }, U.accountant, '163000');
  }
  activityControl(db); own.planned = costPlan(db, r, '2024'); run('KP06', '20240401', { gjahr: '2024', plans: own.planned }, co); run('KP46', '20240401', { gjahr: '2024', plans: figurePlan() }, co);

  // ---------- Internal orders of earlier years. Some were never settled.
  const stale = r.int(8, 11), fresh = r.int(3, 5);
  for (const [created, now] of Array.from({ length: stale + fresh }, (_, i) => i >= stale ? [`2024${pad(r.int(5, 10), 2)}${pad(r.int(3, 25), 2)}`, true] : [`${r.int(2021, 2023)}${pad(r.int(4, 11), 2)}${pad(r.int(3, 25), 2)}`, false]).sort()) {
    const type = r.pick(['ZMKT', 'ZFAI', 'ZREP', 'ZREP']), kostv = type === 'ZREP' ? r.pick([acc(101400), acc(109100)]) : acc(103200), date = now ? addDays(created, 20) : TAKEOVER, value = r.int(30, 480) * 1000 + r.int(0, 999), name = r.pick(ORDER_WORDS[type]);
    const { aufnr } = run('KO01', created, { auart: type, bukrs: '1000', text: `${name} ${created.slice(0, 4)}`, kostv, release: true, rules: now ? [{ konty: 'KS', kostl: kostv, prozs: 100 }] : undefined }, co); notes.orders = [...(notes.orders || []), ...(now ? [{ aufnr, type, kostv, created }] : [])]; if (now) run('KO22', created, { aufnr, gjahr: '2024', value: Math.ceil(value * 1.3 / 10000) * 10000 }, co);
    run('FB50', date, { bukrs: '1000', budat: date, text: 'Costs ' + name.slice(0, 18), items: [{ hkont: type === 'ZREP' ? ACC.repairs : acc(477000), shkzg: 'S', wrbtr: value, aufnr }, { hkont: ACC.bank, shkzg: 'H', wrbtr: value }] }, U.accountant);
  }
  for (const b of c.companies) run('F.16', addDays(c.start, -1), { bukrs: b.bukrs, gjahr: '2024' }); // brings the take-over balances into the new year
  sys.usage = used; // what happened before the two years is not in the usage statistics
}
