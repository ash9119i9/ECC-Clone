// The overheads of the new plants: electricity, telephone, rent, guards and the other bills that come every month, the key figures of the cost centres, the plan, and the month end that spreads all this:
// distribution of the electricity by meter (KSV5) and assessment of the service cost centres (KSU5), one cycle for each plant. The normal plants have theirs in areas/controlling.
import { ACC } from '../../setup/company.js';
import { addDays, fiscal, pad, r2, sum, weekday } from '../../core/util.js';
import { creator } from '../sales/late.js';
import { acc, put } from '../kit.js';
import { PLACES } from './places.js';
import { gstin, upper, short, created, counter, block } from './write.js';

const POWER = acc(471000), DIESEL = acc(472000), OWN = { service: acc(631000), rest: acc(635000) };
// Boards that sell electricity, one for each state: invented names
const BOARDS = { 13: 'Sahyadri Urja Vitaran Ltd', '06': 'Saurashtra Vij Company Ltd', 22: 'Kongu Electricity Board', 10: 'Uttara Kannada Vidyut Nigam', 12: 'Malwa Bijli Vitaran Company', '07': 'Aravali Bijli Vitran Nigam', 19: 'Doaba Power Corporation', 34: 'Chhota Nagpur Bidyut Nigam', 25: 'Hooghly Bidyut Parshad', '01': 'Eastern Coast Power Ltd', 20: 'Aravalli Vidyut Nigam Ltd' };
const SUMMER = [0.92, 0.95, 1.04, 1.12, 1.15, 1.06, 0.98, 0.96, 0.96, 0.97, 0.94, 0.95]; // electricity by month of the year
// Key figures of a cost centre at weight 1, by the two digits at the end of its number: [floor space, kWh a month, people if payroll has none]
const FIGURES = { 10: [4100, 92000, 62], 20: [3700, 21000, 74], 30: [1700, 38000, 31], 40: [520, 5200, 15], 50: [380, 7900, 11], 55: [130, 1200, 8], 60: [2900, 4300, 13], 65: [900, 2100, 9], 70: [560, 11500, 9], 80: [240, 0, 5], 90: [330, 7400, 12], 95: [150, 1500, 8], 25: [1500, 17000, 22], 27: [140, 900, 14] };
const end = k => +k.slice(-2), all = p => [...new Set([...p.kostl.make, ...Object.values(p.kostl).flat()])].sort();
export const cycles = p => ({ power: p.kind === 'factory' ? 'D' + p.werks : '', rest: 'A' + p.werks });

// The cycles: electricity by meter, then what is left on utilities by floor space, on maintenance by fixed shares (all months of the year together)
function customizing(sys, c) {
  const { db } = sys, r = sys.rng.fork('group/21/cycles');
  for (const p of sys.group.plants) {
    const by = creator(c, r, p.since, 'costacc'), k = p.kostl, id = cycles(p), START = '20240401', made = { TAB: 'CCSS', SDATE: START, EDATE: '99991231', CRDATE: '20240328', PUSER: by, MODDATE: '20240328', MODUSER: by, ITERFLAG: '', IPKNZ: 'I', NEGTEST: 1 };
    const segment = (cycle, nr, name, from, to, kstar, own, stagr, shares) => {
      const key = { TAB: 'CCSS', CYCLE: cycle, SDATE: START, SEQNR: nr }, set = (kind, field, l) => l.forEach(([a, b = a], i) => put(sys, 'T811K', { ...key, SETKIND: kind, POS: i + 1, FIELD: field, VALMIN: a, VALMAX: b === a ? '' : b }));
      put(sys, 'T811S', { ...key, NAME: name, SEQPOS: nr, SRULE: '1', RRULE: stagr ? '1' : '3', NEGTEST: 1, SPERCENT: 100, ASACC: own }); set('1', 'KSTAR', [kstar]); set('2', 'KOSTL', [[from]]); set('3', 'KOSTL', to.map(x => [x])); if (stagr) set('4', 'STAGR', [[stagr]]);
      to.forEach((x, i) => put(sys, 'T811F', { ...key, SRFLAG: 'R', FPOS: i + 1, ELEMENT1: x, VALUE: (stagr ? 100 : shares[i]).toFixed(2) }));
    };
    const ANY = [acc(1), acc(999999)];
    if (id.power) { put(sys, 'T811C', { ...made, CYCLE: id.power, KUMUFLAG: '', ALART: 'V' }); segment(id.power, 1, 'POWER', k.utility, all(p).filter(x => x !== k.utility), [POWER, DIESEL], '', 'POWER'); }
    put(sys, 'T811C', { ...made, CYCLE: id.rest, KUMUFLAG: 'X', ALART: 'U' }); let n = 0;
    if (id.power) segment(id.rest, ++n, 'UTILITIES', k.utility, [...k.make, k.tools, k.quality, k.store].sort(), ANY, OWN.service, 'SPACE');
    if (p.kind === 'factory') segment(id.rest, ++n, 'MAINT', k.maint, [...k.make, k.store], ANY, OWN.rest, '', [44, 27, 19, 10]); else if (p.kind === 'service') segment(id.rest, ++n, 'BUILDING', k.maint, [...k.make, k.field, k.store], ANY, OWN.rest, '', [62, 14, 24]); else segment(id.rest, ++n, 'BUILDING', k.maint, [k.store, k.dispatch], ANY, OWN.rest, '', [70, 30]);
  }
}
// One supplier of electricity for each state
function master(sys, c) {
  const { db } = sys, G = sys.group, r = sys.rng.fork('group/21/boards'), adr = counter(sys, 'ADRNR'), docs = [], first = 600000; let nr = first; G.boards = new Map();
  for (const regio of [...new Set(G.plants.map(p => p.regio))].sort()) {
    const p = G.plants.filter(x => x.regio === regio).sort((a, b) => a.since < b.since ? -1 : 1)[0], at = PLACES[p.town], name = BOARDS[regio], on = p.since, by = creator(c, r, on, 'master'), lifnr = pad(++nr, 10), a = adr.next(), k = short(name), street = `Vidyut Bhavan, ${r.pick(['Station Road', 'Civil Lines', 'Main Road', 'Ring Road'])}`, tel = `${at.std} ${r.int(2200000, 2799999)}`, E = { ERDAT: on, ERNAM: by }, tax = gstin(r, p.gst, name), bank = r.pick(db.select('BNKA', { BANKS: 'IN' }, { order: 'BANKL', fields: ['BANKL'] })).BANKL;
    db.insert('LFA1', { LIFNR: lifnr, ANRED: 'Company', KTOKK: 'ZSRV', LAND1: 'IN', NAME1: name, ORT01: p.town, PSTLZ: at.pin, REGIO: regio, STRAS: street, TELF1: tel, SORTL: k, MCOD1: upper(name, 25), MCOD3: upper(p.town, 25), SPRAS: 'E', ADRNR: a, ...E, STCD3: tax, STKZU: 'X' });
    db.insert('ADRC', { ADDRNUMBER: a, DATE_FROM: '00010101', DATE_TO: '99991231', TITLE: '0003', NAME1: name, CITY1: p.town, POST_CODE1: at.pin, STREET: street, COUNTRY: 'IN', REGION: regio, LANGU: 'E', SORT1: k, TEL_NUMBER: tel, ADDR_GROUP: 'BP', MC_NAME1: upper(name, 25), MC_CITY1: upper(p.town, 25), MC_STREET: upper(street, 25), DEFLT_COMM: 'LET', TIME_ZONE: 'INDIA', LANGU_CREA: 'E' });
    db.insert('LFB1', { LIFNR: lifnr, BUKRS: '1000', ...E, AKONT: ACC.vendor, ZTERM: 'Z015', ZWELS: 'T', ZUAWA: '012', REPRF: 'X' }); db.insert('LFBK', { LIFNR: lifnr, BANKS: 'IN', BANKL: bank, BANKN: String(r.int(10, 98)) + pad(r.int(0, 999999999), 9), KOINH: name, BKONT: '11' });
    docs.push({ date: on, user: by, cls: 'KRED', id: lifnr, tcode: 'XK01', tab: 'LFA1', key: lifnr }); G.boards.set(regio, { lifnr, name });
  }
  adr.save(); block(sys, 'KREDITOR', '51', '0000600000', '0000609999', nr); created(sys, r, docs);
}

// What a cost centre has of a key figure
const figure = (p, k, stagr, heads) => { const f = FIGURES[end(k)], h = heads?.get(k) || Math.max(1, Math.round(f[2] * p.weight)), kosar = end(k) <= 30; return Math.round({ HEADS: h, SPACE: f[0] * (0.5 + 0.5 * p.weight), PHONES: Math.max(1, h * (kosar ? 0.05 : 0.45)), PCS: Math.max(1, h * (kosar ? 0.06 : end(k) >= 90 ? 0.95 : 0.4)), POWER: f[1] * p.weight }[stagr]); };
const RATE = 8.4, powerOf = p => sum(all(p), k => figure(p, k, 'POWER')) * RATE; // rupees for a kWh, all charges included
const place = p => p.kind === 'factory' ? p.kostl.utility : p.kostl.store;
/* The plan of a fiscal year: the monthly bills at their usual value, electricity by season. factor: how much dearer than now */
function costs(G, r, factor) {
  const by = new Map(), add = (k, a, v) => by.set(k + a, (by.get(k + a) || 0) + v); for (const s of G.services || []) add(s.kostl, s.hkont, s.typical * (s.monthly ? 1 : 0.25)); for (const p of G.plants) add(place(p), POWER, powerOf(p));
  return [...by].sort().map(([x, v]) => { const base = v * factor * (0.94 + r.next() * 0.12); return { kostl: x.slice(0, 10), kstar: x.slice(10), months: Array.from({ length: 12 }, (_, i) => Math.round(base * (x.endsWith(POWER) ? SUMMER[(i + 3) % 12] : 1) / 100) * 100) }; });
}
const figures = G => G.plants.flatMap(p => all(p).flatMap(k => ['HEADS', 'SPACE', 'PHONES', 'PCS', 'POWER'].map(s => ({ kostl: k, stagr: s, months: Array(12).fill(figure(p, k, s)) })))).filter(x => x.months[0]);

function history(h) {
  const { sys, c, q, last, rng, run, off, clock, plan, posted, mostly, group: G, U } = h, { db } = sys, co = U.by?.costacc || [U.controller], ap = () => mostly(U.ap), next = d => addDays(d.slice(0, 6) + '28', 6).slice(0, 6) + '01', months = []; for (let d = c.start.slice(0, 6) + '01'; d <= last; d = next(d)) months.push(d);
  const nth = (d, n) => { for (;; d = addDays(d, 1)) if (!off(d) && weekday(d) !== 6 && !--n) return d; }, at = (d, t, fn) => { if (d >= c.start && d <= last) q.push(d, t, fn); }, open = G.closing ??= { skip: new Map() }, idle = (p, d) => open.skip.get(p.werks)?.some(([a, b]) => d >= a && d < b);
  const bill = (e, x, hkont, kostl, net, text, mwskz) => { const budat = posted(e), v = G.byVendor?.get(x.lifnr), k = rng.fork(x.lifnr).pick(['INV/', 'GST', 'B/', 'TX-', '']); return run(e, 'FB60', ap(), { bukrs: '1000', lifnr: x.lifnr, bldat: addDays(budat, -rng.int(1, 8)), budat, xblnr: (k + e.date.slice(2, 4) + '-' + pad(rng.int(1, 99999), 5)).slice(0, 16), bktxt: text.slice(0, 25), items: [{ hkont, kostl, wrbtr: Math.round(net), mwskz: mwskz ?? v?.taxCode ?? 'V0', sgtxt: text.slice(0, 50) }] }); };

  // ---------- Bills. The orders of the buyers for services (11-buying.js) come on top
  for (const d of months) {
    const text = (t, e) => `${t} ${e.date.slice(4, 6)}/${e.date.slice(0, 4)}`, day = d < c.start ? c.start : d;
    for (const s of G.services || []) if (s.monthly ? !rng.chance(0.02) : !s.po && rng.chance(0.3)) plan(day, rng.int(1, 25), e => { if (s.from <= e.date) bill(e, s, s.hkont, s.kostl, s.monthly ? s.typical * rng.int(94, 107) / 100 : rng.int(s.low, s.high), text(s.txt, e), s.mwskz); });
    for (const p of G.plants) { const board = G.boards?.get(p.regio); if (!board) continue; plan(d < c.start ? c.start : d, rng.int(3, 9), e => { const m = addDays(e.date.slice(0, 6) + '01', -1); bill(e, board, POWER, place(p), powerOf(p) * SUMMER[+m.slice(4, 6) - 1] * rng.int(95, 106) / 100, `Electricity ${p.town} ${m.slice(4, 6)}/${m.slice(0, 4)}`.slice(0, 50), 'V0'); }); }
  }
  // ---------- Key figures: fixed ones in April, people once a quarter, meters every month
  const heads = date => new Map(db.query(`SELECT "KOSTL" k, COUNT(DISTINCT "PERNR") n FROM "PA0001" WHERE "BEGDA"<=? AND "ENDDA">=? GROUP BY 1`, date, date).map(x => [x.k, x.n]));
  const enter = (e, budat, keys) => { const n = heads(budat), lines = G.plants.flatMap(p => all(p).flatMap(k => keys.map(s => ({ kostl: k, stagr: s, menge: Math.round(figure(p, k, s, n) * (s === 'POWER' ? SUMMER[+budat.slice(4, 6) - 1] * (0.94 + 0.12 * rng.next()) : 1)) })))).filter(l => l.menge); for (let i = 0; i < lines.length; i += 300) run(e, 'KB31N', co[0], { bukrs: '1000', budat, lines: lines.slice(i, i + 300) }); };
  for (const d of months) { const first = d === months[0]; if (first || d.slice(4, 6) === '04') at(nth(first ? c.start : d, 1), clock(), e => enter(e, e.date, ['HEADS', 'SPACE', 'PHONES', 'PCS'])); else if (['07', '10', '01'].includes(d.slice(4, 6))) at(nth(d, 3), clock(), e => enter(e, e.date, ['HEADS'])); if (!first) at(nth(d, 3), clock(), e => enter(e, addDays(d, -1), ['POWER'])); }
  // ---------- Plan: for the year that runs in the first week, then each March for the next one
  const planned = (e, gjahr, factor) => { run(e, 'KP06', co[0], { gjahr, plans: costs(G, rng, factor) }); run(e, 'KP46', co[0], { gjahr, plans: figures(G) }); };
  at(nth(c.start, 2), clock(), e => planned(e, fiscal(e.date).gjahr, 1)); for (const d of months) if (d.slice(4, 6) === '03') plan(d < c.start ? c.start : d, rng.int(12, 20), e => planned(e, d.slice(0, 4), 1.05));
  // ---------- Month end, one or two days after the normal plants
  for (const d of months.slice(1)) {
    const f = fiscal(addDays(d, -1)), x = { gjahr: f.gjahr, period: f.monat }, by = co[co.length > 1 ? 1 : 0];
    at(nth(d, 6), '19' + pad(rng.int(0, 59), 2) + '00', e => { for (const p of G.plants) if (cycles(p).power && !idle(p, d)) run(e, 'KSV5', by, { cycle: cycles(p).power, ...x }); }); at(nth(d, 7), '19' + pad(rng.int(0, 59), 2) + '30', e => { for (const p of G.plants) if (!idle(p, d)) run(e, 'KSU5', by, { cycle: cycles(p).rest, ...x }); });
  }
}
function verify(sys, c, assert) {
  const { db } = sys, G = sys.group, ran = (v, like) => db.query(`SELECT COUNT(DISTINCT "GJAHR"||"PERAB") n FROM "COBK" WHERE "VRGNG"=? AND "BLTXT" LIKE ?`, v, like)[0].n, skipped = p => G.closing?.skip.get(p.werks)?.length || 0; if (c.end < addDays(c.start, 45)) return;
  // Months in which an electricity cycle found nothing to spread: the only bill was cancelled again
  const none = k => { const M = db.mandt, from = db.query(`SELECT "VALMIN" k FROM "T811K" WHERE "MANDT"=? AND "TAB"='CCSS' AND "CYCLE"=? AND "SETKIND"='2' AND "FIELD"='KOSTL'`, M, k).map(x => `'KS1000${x.k.trim()}'`).join(), cost = new Map(db.query(`SELECT "GJAHR"||"PERIO" m,SUM("WKGBTR") v FROM "COEP" WHERE "MANDT"=? AND "OBJNR" IN (${from}) AND "KSTAR"=? AND "WRTTP"='04' AND "VRGNG"='COIN' GROUP BY 1`, M, POWER).map(x => [x.m, x.v])); return db.query(`SELECT DISTINCT "GJAHR"||"PERAB" m FROM "COBK" c WHERE "MANDT"=? AND "VRGNG"='RKIV' AND "BLTXT" LIKE 'Cycle D1___' AND NOT EXISTS (SELECT 1 FROM "COBK" o WHERE o."MANDT"=c."MANDT" AND o."KOKRS"=c."KOKRS" AND o."VRGNG"='RKIV' AND o."GJAHR"=c."GJAHR" AND o."PERAB"=c."PERAB" AND o."BLTXT"=?)`, M, `Cycle ${k}`).filter(x => !(cost.get(x.m) > 1)).length; };
  // In every month in which the others ran, but for those that topic 24 leaves out. Without costs on the senders (a large credit) an assessment posts nothing, so half of the months are enough there
  for (const p of G.plants) { const { power, rest } = cycles(p); for (const [v, k] of [['RKIV', power], ['RKIU', rest]]) if (k) { const all = ran(v, `Cycle ${k[0]}1___`), own = ran(v, `Cycle ${k}`); assert.ok(own >= (k === rest ? Math.floor(all / 2) : all - none(k)) - skipped(p), `cycle ${k} ran in ${own} of ${all} months, ${skipped(p)} left out on purpose`); } }
  const no = sys.failed.filter(f => ['KSV5', 'KSU5', 'KB31N', 'KP06', 'KP46'].includes(f.tcode) && JSON.stringify(f).match(/[AD]1[1-4]\d0/)); assert.ok(no.length <= G.plants.length, `cycles refused: ${JSON.stringify(no.slice(0, 4))}`);
}
export default { customizing, master, history, verify };
