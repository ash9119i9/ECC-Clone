/* Two years of everyday office work. New suppliers, parts and products are made by several people, one view after the other, and are then bought, used and sold in the usual way.
   Prices get new periods, bills are parked and posted later, documents are cancelled and typed in again, goods movements that failed are cleared.
   How often each happens is our own choice, not measured. Records that belong to a hidden problem are left alone. */
import { addDays, daysBetween, pad, r2, r3, sum, weekday } from '../../core/util.js';
import { homeTax } from '../../modules/fi-gst.js';
import { isStatus } from '../co.js';
import { TOWNS, gstin, sale } from '../edges/trade.js';
import { LINES, PARTS, PRODUCTS, WORDS } from './catalogue.js';

// Quantities as people order them. simulation/demand.js has the same rule, but can't be imported here because it waits for the areas.
const round = (n, meins) => { const s = n < 25 ? 1 : n < 120 ? 5 : n < 600 ? 10 : n < 3000 ? 50 : 100; return Math.max(1, Math.round(n / s) * s); };

export function history(h) {
  if (process.env.ECC_OFFICE_HISTORY === 'off') return;
  const { sys, c, q, last, U, m, off, workday, stock, vendors, mats } = h, { db } = sys, by = U.by || {}, fork = n => sys.rng.fork('office/' + n), ranges = db.count('NRIV', { OBJECT: 'RESB', NRRANGENR: '01' }), has = t => !!sys.handlers[t] && (ranges || !/^MB2/.test(t)), run = (e, t, u, p) => has(t) ? h.run(e, t, u, p) : { ok: false, message: 'not in this build' }, days = daysBetween(c.start, last) + 1;
  const clock = (r, a = 9, b = 17) => pad(r.int(a, b), 2) + pad(r.int(0, 59), 2) + pad(r.int(0, 59), 2);
  // n days later at a time of day. On the same day it comes after the step before.
  const at = (r, from, n, fn, a, b) => { const d0 = from.date || from; let d = addDays(d0, n); while (off(d) || weekday(d) === 6) d = addDays(d, 1); let t = clock(r, a, b); if (d === from.date && t <= from.time) t = pad(Math.min(23, +from.time.slice(0, 2) + 1), 2) + from.time.slice(2); if (d <= last) q.push(d, t, fn); };
  const ok = (e, t, u, p) => { const x = run(e, t, u, p); return x.ok ? x.result : null; }, usual = (list, k) => list[(+k || 0) % list.length];
  // People who may run a transaction, by role
  const teams = new Map(), who = (t, r) => { if (!teams.has(t)) teams.set(t, db.query('SELECT DISTINCT u."UNAME" u FROM "AGR_1251" a JOIN "AGR_USERS" u ON u."MANDT"=a."MANDT" AND u."AGR_NAME"=a."AGR_NAME" JOIN "USR02" x ON x."MANDT"=u."MANDT" AND x."BNAME"=u."UNAME" AND x."USTYP"=\'A\' AND x."UFLAG"=0 AND x."GLTGB">=? AND x."TRDAT">=? WHERE a."OBJECT"=\'S_TCODE\' AND a."LOW"=? ORDER BY 1', last, c.start, t).map(x => x.u)); const l = teams.get(t); return l.length ? r.pick(l) : ''; };
  const hidden = new Set(sys.truth.flatMap(t => t.key.split(/[+/]/))), clean = (...k) => !k.some(x => x && hidden.has(x)), left = (matnr, werks, lgort) => db.one('MARD', { MATNR: matnr, WERKS: werks, LGORT: lgort })?.LABST || 0;
  // Every working day each of these can happen
  // Prices and addresses that the setup wrote with a day inside the two years (the price round every April, vendors and customers who came later) get their change documents on that day
  { const r = fork('written'), day = `BETWEEN '${c.start}' AND '${last}'`, none = (cls, key) => `NOT EXISTS (SELECT 1 FROM "CDHDR" d WHERE d."MANDANT"='800' AND d."OBJECTCLAS"='${cls}' AND d."OBJECTID"=${key})`, lists = new Map(), add = (x, t, fn) => { const k = [x.d, x.u, t].join('|'); if (!lists.has(k)) lists.set(k, []); lists.get(k).push(fn); };
    for (const x of db.query(`SELECT h."KNUMH" k,h."ERDAT" d,h."ERNAM" u,h."KAPPL" a,h."VAKEY" v FROM "KONH" h WHERE h."MANDT"='800' AND h."KVEWE"='A' AND h."KAPPL" IN ('M','V') AND h."ERDAT" ${day} AND ${none('COND_A', 'h."KNUMH"')} ORDER BY 1`)) add(x, x.a === 'V' ? 'VK11' : 'ME11', z => { z.changeDoc('COND_A', x.k, [{ tab: 'KONPAE', key: '800' + x.k + '01', field: 'KEY', ind: 'I' }]); const i = x.a === 'M' && db.one('EINA', { LIFNR: x.v.slice(0, 10), MATNR: x.v.slice(10, 28) }); if (i && i.ERDAT === x.d) z.changeDoc('INFOSATZ', i.INFNR, [{ tab: 'EINA', key: '800' + i.INFNR, field: 'KEY', ind: 'I' }]); });
    for (const [t, id, tcode] of [['LFA1', 'LIFNR', 'XK01'], ['KNA1', 'KUNNR', 'XD01']]) for (const x of db.query(`SELECT a."ADRNR" n,a."ERDAT" d,a."ERNAM" u FROM "${t}" a WHERE a."MANDT"='800' AND a."ADRNR"<>'' AND a."ERDAT" ${day} AND ${none('ADRESSE', `'BP  '||a."ADRNR"`)} ORDER BY a."${id}"`)) add(x, tcode, z => z.newAddress(x.n));
    for (const [k, l] of lists) { const [d, u, t] = k.split('|'); q.push(d, clock(r), e => { const z = sys.staff.ctx(t, u, e.date, e.time); for (const f of l) f(z); z.flushChanges(); }); } }
  const daily = [], often = (name, chance, fn, a, b) => { const r = fork(name); daily.push([r, chance, fn, a, b]); }, spread = (name, perYear, fn, { from = 5, till = 5 } = {}) => { const r = fork(name), n = perYear * days / 365, k = Math.floor(n) + (r.chance(n % 1) ? 1 : 0); for (let i = 0; i < k; i++) { const d = r.int(from, Math.max(from, days - till)); at(r, addDays(c.start, d), 0, e => fn(e, r)); } };

  // ---------- A new supplier. Purchasing creates it, accounting adds its part, then come the info records and a first small order. After that the buyers choose it now and then.
  const taken = new Set(db.query('SELECT "NAME1" n FROM "LFA1"').map(x => x.n.split(' ')[0].toUpperCase())), words = fork('names').shuffle(WORDS).filter(w => !taken.has(w.toUpperCase()));
  const domestic = s => { const v = vendors.get(s.lifnr); return v && v.group === 'ZDOM' && !v.avoid && (v.waers || 'INR') === 'INR' && s.esokz === '0' && s.waers === 'INR' && clean(s.lifnr, s.matnr, s.infnr); };
  const infoRecord = (e, s, more = {}) => ok(e, 'ME11', usual(U.buyers, s.lifnr), { lifnr: s.lifnr, matnr: s.matnr, werks: s.werks, netpr: s.netpr, aplfz: s.plifz, ekgrp: more.ekgrp || '001', uebto: s.uebto, webre: s.webre, mwskz: homeTax(db, s.lifnr, s.werks), norbm: 1, ...more });
  function supplier(e, r) {
    const first = stock.rows.filter(x => x.werks === '1010' && x.max && x.src.length === 1 && !x.via && !x.hold && domestic(x.src[0]) && LINES[x.matkl]); if (!first.length || !words.length) return;
    const x0 = r.pick(first), more = first.filter(x => x !== x0 && x.matkl === x0.matkl && x.src[0].lifnr === x0.src[0].lifnr).slice(0, r.int(0, 3)), [ort, regio, gst, post, std] = r.pick(TOWNS), name = `${words.pop()} ${r.pick(LINES[x0.matkl])}`;
    const lfa1 = { name1: name, land1: 'IN', ort01: ort, pstlz: post + pad(r.int(1, 48), 2), regio, stras: `${r.pick(['Plot', 'Gala', 'Shed'])} ${r.int(1, 240)}, ${r.pick(['MIDC Phase II', 'Industrial Estate', 'GIDC Estate', 'Udyog Nagar', 'Station Road'])}`, telf1: `${std} ${r.int(2000000, 7999999)}`, stcd3: gstin(r, gst, name), stkzu: 'X' }, zterm = r.pick(['Z030', 'Z030', 'Z045', 'Z060']), webre = r.chance(0.7) ? 'X' : '';
    const lfb1 = [{ bukrs: '1000', akont: '0000160000', zterm, zwels: 'T', zuawa: '012', fdgrv: 'A1', reprf: 'X' }], lfm1 = [{ ekorg: c.ekorg, waers: 'INR', zterm, webre, ekgrp: '001', inco1: 'FOR', inco2: c.town }], lfbk = [{ banks: 'IN', bankl: r.pick(db.select('BNKA', { BANKS: 'IN' }, { order: 'BANKL', fields: ['BANKL'] })).BANKL, bankn: String(r.int(10, 98)) + pad(r.int(0, 999999999), 9), koinh: name.slice(0, 60), bkont: '11' }];
    const ready = (f, lifnr, go) => (sys.other?.vendorReady ?? ((g, l, fn) => fn(g)))(f, lifnr, g => go(g, lifnr)); // after the approvals of a new supplier (areas/approvals)
    const known = (f, lifnr) => {
      vendors.set(lifnr, { lifnr, name, group: 'ZDOM', bukrs: ['1000'], zterm, waers: 'INR', from: f.date, webre, reprf: 'X', land1: 'IN' });
      at(r, f, r.int(1, 6), g => { const src = [x0, ...more].map(x => ({ ...x.src[0], lifnr, netpr: r2(x.src[0].netpr * (0.95 + r.next() * 0.09)), peinh: x.src[0].peinh || 1, webre, mwskz: undefined, from: g.date, x })).filter(s => { const i = infoRecord(g, s, { peinh: s.peinh }); s.infnr = i?.infnr; return i; }); if (!src.length) return;
        at(r, g, r.int(1, 8), f => { h.order(f, { want: src.map(s => ({ s, menge: Math.max(1, round((s.x.max - s.x.min) * 0.3, s.x.meins)) })) }); for (const { x, ...s } of src) x.src.push(s); }); });
    };
    if (r.chance(0.3)) { const v = ok(e, 'XK01', usual(U.masterData, r.int(0, 9)), { ktokk: 'ZDOM', lfa1, lfb1, lfm1, lfbk }); if (v) ready(e, v.lifnr, known); return; }
    const v = ok(e, 'MK01', r.pick(by.sourcing || U.buyers), { ktokk: 'ZDOM', lfa1, lfm1 }); if (v) at(r, e, r.int(0, 4), f => ok(f, 'FK01', r.pick(U.masterData), { ktokk: 'ZDOM', lifnr: v.lifnr, lfb1, lfbk }) && ready(f, v.lifnr, known));
  }

  // ---------- A new spare part or a new material: basic data, purchasing, planning, accounting, on different days by different people
  const planner = () => U.planners?.[0] || by.planner?.[0], cost = () => by.costing?.[0] || by.costacc?.[0];
  function material(e, r, x, then) {
    const a = ok(e, 'MM01', r.pick(U.masterData), { mtart: x.mtart, maktx: x.txt, meins: x.meins, matkl: x.matkl, mara: { brgew: r3(x.kg * 1.04), ntgew: x.kg } }); if (!a) return; const { matnr } = a, spare = x.mtart === 'ERSA', own = x.beskz === 'E', lgort = spare ? '0003' : own ? '0002' : '0001', marc = { prctr: 'PC1000', mtvfp: '02' }, steps = [];
    if (!own) steps.push(['MM01', () => usual(U.buyers, matnr), { views: 'E', marc: { ...marc, ekgrp: spare ? '002' : '001', plifz: x.days, webaz: 1, steuc: x.hsn } }]);
    steps.push(['MM01', planner, { views: own ? 'DALQ' : 'DL', lgort, marc: { ...(own && { ...marc, steuc: x.hsn, strgr: '40' }), dispo: spare ? '003' : own ? '001' : '002', beskz: own ? 'E' : 'F', maabc: 'C', lgpro: lgort, lgfsb: lgort, ...(spare ? { dismm: 'VB', disls: 'HB', minbe: x.min, eisbe: x.safe, mabst: x.max } : { dismm: 'PD', disls: 'EX', ...(own && { dzeit: 3, fevor: '001' }) }) }, mard: { lgpbe: `${r.pick(['L', 'M', 'N'])}-${pad(r.int(1, 24), 2)}-${r.int(1, 6)}` } }]);
    steps.push(['MM01', cost, { views: own ? 'BG' : 'B', mbew: { bklas: spare ? '3040' : own ? '7920' : '3000', ...(own ? { vprsv: 'S', stprs: x.price } : { verpr: x.price }) } }]);
    if (own) steps.push(['MM01', () => r.pick(U.masterData), { views: 'V', sales: { vkorg: '1000', vtweg: '10', mtpos: 'NORM', kondm: '02', ktgrm: '01' } }]);
    const go = (f, i) => { if (i === steps.length) { mats.set(matnr, { matnr, type: x.mtart, txt: x.txt, matkl: x.matkl, meins: x.meins, price: x.price, werks: ['1010'], lgort, from: f.date }); return then(f, matnr); } const [t, u, p] = steps[i]; at(r, f, r.int(0, 3), g => ok(g, t, u(), { matnr, werks: '1010', ...p }) && go(g, i + 1)); }; go(e, 0);
  }
  // Somebody who sells this material group already
  const seller = (matkl, r) => { const l = stock.rows.filter(x => x.matkl === matkl && x.src.length && domestic(x.src[0])).map(x => x.src[0]), t = l.length ? l : m.sources.filter(s => s.werks === '1010' && mats.get(s.matnr)?.matkl === matkl && domestic(s)); return t.length ? r.pick(t) : null; };
  const parts = fork('part list').shuffle(PARTS);
  function part(e, r) {
    const p = parts.pop(), s = p && seller(p[1], r); if (!s) return; const [txt, matkl, meins, price, hsn, kg] = p, year = Math.max(6, r.int(15, 90) * 1000 / price), lead = s.plifz || 10, daily = year / 365, safe = round(daily * 7, meins), min = Math.max(safe, round(daily * (lead + 7), meins)), max = Math.max(min + 1, round(min + daily * 80, meins));
    material(e, r, { mtart: 'ERSA', txt, matkl, meins, price, hsn, kg, days: lead, safe, min, max }, (f, matnr) => at(r, f, r.int(0, 4), g => {
      const src = { ...s, matnr, werks: '1010', netpr: price, peinh: 1, waers: 'INR', plifz: lead, esokz: '0', mwskz: undefined, from: g.date }, i = infoRecord(g, src, { ekgrp: '002' }); if (!i) return;
      stock.add({ matnr, werks: '1010', lgort: '0003', type: 'ERSA', matkl, meins, price, year, all: year, repair: 0, lead, src: [{ ...src, infnr: i.infnr }], coming: [], from: g.date, safe, min, max, often: Math.min(year, 24) });
    }));
  }

  // ---------- A new product: a new casting, a parts list, a routing on a new machine, a trial lot, a price, and then small sales
  const customers = (m.sales?.customers || []).filter(x => ['dealer', 'service'].includes(x.kind) && x.vkorg === '1000' && x.vtweg === '10' && !x.stopped && !x.cpd && clean(x.kunnr));
  let machine = null; const products = fork('product list').shuffle(PRODUCTS);
  function product(e, r) {
    const p = products.pop(), s = p && seller('01003', r), like = db.query(`SELECT c."ARBPL" a FROM "CRHD" c WHERE c."MANDT"='800' AND c."OBJTY"='A' AND c."WERKS"='1010' AND EXISTS (SELECT 1 FROM "PLPO" o WHERE o."MANDT"=c."MANDT" AND o."ARBID"=c."OBJID" AND o."PLNTY"='N') ORDER BY 1`); if (!s || !like.length) return;
    const used = db.query(`SELECT i."IDNRK" m,a."MATKL" g,b."VERPR" p FROM "STPO" i JOIN "MARA" a ON a."MANDT"=i."MANDT" AND a."MATNR"=i."IDNRK" JOIN "MBEW" b ON b."MANDT"=i."MANDT" AND b."MATNR"=i."IDNRK" AND b."BWKEY"='1010' AND b."BWTAR"='' WHERE i."MANDT"='800' AND a."MTART"='ROH' AND a."MEINS"='EA' AND i."MENGE">0 AND b."VERPR" BETWEEN 40 AND 2500 GROUP BY 1 ORDER BY 1`).filter(x => clean(x.m)), extra = r.shuffle(used).slice(0, p.extra); if (extra.length < p.extra) return;
    const engineer = by.engineer?.[0], old = r.pick(like).a, std = r2(p.casting + sum(extra, x => x.p) + 390); if (!engineer) return;
    material(e, r, { mtart: 'ROH', txt: p.rough, matkl: '01003', meins: 'EA', price: p.casting, hsn: '7325', kg: p.kg, days: s.plifz || 20 }, (f, rough) => {
      const src = { ...s, matnr: rough, werks: '1010', netpr: p.casting, peinh: 1, waers: 'INR', esokz: '0', mwskz: undefined, from: f.date }, i = infoRecord(f, src); if (!i) return; src.infnr = i.infnr; h.order(f, { want: [{ s: src, menge: 30 }] });
      material({ ...f, time: '170000' }, r, { mtart: 'FERT', beskz: 'E', txt: p.txt, matkl: '07001', meins: 'EA', price: std, hsn: '84139190', kg: r3(p.kg * 0.9) }, (g, matnr) => {
        at(r, g, r.int(1, 5), a => {
          if (!ok(a, 'CS01', engineer, { matnr, werks: '1010', items: [{ matnr: rough, menge: 1 }, ...extra.map(x => ({ matnr: x.m, menge: 1 }))] })) return;
          if (!machine) { const cc = db.query(`SELECT k."KOSTL" k FROM "CRHD" c JOIN "CRCO" k ON k."MANDT"=c."MANDT" AND k."OBJTY"='A' AND k."OBJID"=c."OBJID" WHERE c."MANDT"='800' AND c."OBJTY"='A' AND c."WERKS"='1010' AND c."ARBPL"=? LIMIT 1`, old)[0].k; if (ok(a, 'CR01', engineer, { arbpl: 'KIT-01', werks: '1010', text: 'Assembly bench for kits', kostl: cc, count: 1 })) { machine = 'KIT-01'; at(r, a, r.int(120, 260), b => run(b, 'CR02', engineer, { arbpl: 'KIT-01', werks: '1010', count: 2, text: 'Assembly benches for kits' })); } }
          const plan = ok(a, 'CA01', engineer, { matnr, werks: '1010', ops: [{ arbpl: old, text: 'Machine the casting', setup: 20, mach: 12, labour: 6 }, { arbpl: machine || old, text: 'Assemble and pack', setup: 5, mach: 0, labour: 10 }] }); if (!plan) return; ok(a, 'C223', engineer, { matnr, werks: '1010', verid: '0001', text: 'Series', ...plan });
          at(r, a, r.int(0, 6), b => ok(b, 'VK11', by.salesmgr?.[0], { kschl: 'PR00', vkorg: '1000', vtweg: '10', matnr, kbetr: Math.round(std * 1.62 / 5) * 5 }));
          const lots = [r.int(6, 10), r.int(10, 14)]; at(r, a, r.int(22, 34), b => lot(b, r, matnr, lots, [rough, ...extra.map(x => x.m)]));
        });
      });
    });
  }
  const benches = new Map();
  function lot(e, r, matnr, lots, need, tries = 9) {
    const menge = lots[0]; if (!menge) return; const short = need.some(x => left(x, '1010', '0001') < menge); if (short) return tries && at(r, e, 7, f => lot(f, r, matnr, lots, need, tries - 1));
    const o = ok(e, 'CO01', planner(), { matnr, menge, gstrp: e.date }); if (!o) return; at(r, e, 0, f => ok(f, 'CO02', by.scheduler?.[0], { aufnr: o.aufnr, release: true, force: true }) && at(r, f, r.int(1, 4), g => ok(g, 'CO15', r.pick(by.operator), { aufnr: o.aufnr, lmnga: menge, final: true }) && at(r, g, 0, a => {
      if (!ok(a, 'MB31', U.warehouse['1010'][0], { aufnr: o.aufnr, menge, budat: a.date })) return; lots.shift(); if (!benches.has(matnr)) { benches.set(matnr, true); sell(a, r, matnr); } at(r, a, r.int(1, 4), b => isStatus(db, 'OR' + o.aufnr, 'I0045') || run(b, 'CO02', by.scheduler?.[0], { aufnr: o.aufnr, teco: true })); at(r, a, r.int(90, 160), b => lot(b, r, matnr, lots, need));
    })));
  }
  const S = customers.length && by.shipping ? sale(h, fork('sale')) : null;
  function sell(e, r, matnr) { if (!S) return; at(r, e, r.int(5, 20), f => { const n = Math.min(r.int(1, 3), left(matnr, '1010', '0002')); if (n > 0) S.whole(f.date, r.pick(customers), [{ matnr, menge: n }]); if (daysBetween(f.date, last) > 40) sell(f, r, matnr); }); }

  spread('supplier', 11, supplier, { from: 8, till: 30 }); spread('part', 17, part, { from: 6, till: 30 }); { const r = fork('product'); for (const d of [35, 190, 330, 470]) if (d + 60 < days) at(r, addDays(c.start, d + r.int(0, 40)), 0, e => product(e, r)); }

  // ---------- Prices
  const priced = m.sources.filter(domestic), byInfo = s => usual(U.buyers, s.lifnr), nextPeriods = [];
  often('price period', 0.16, (e, r) => { // the supplier announces a new price from the first of a month, sometimes only for a quarter
    const s = priced.length && r.pick(priced); if (!s || s.from > e.date) return; const p = { lifnr: s.lifnr, matnr: s.matnr, werks: s.werks }, now = db.select('A017', { KAPPL: 'M', KSCHL: 'PB00', LIFNR: s.lifnr, MATNR: s.matnr, WERKS: s.werks, DATAB: { op: '<=', v: e.date }, DATBI: { op: '>=', v: e.date } }, { limit: 1 })[0], k = now && db.one('KONP', { KNUMH: now.KNUMH, KOPOS: 1 }); if (!k?.KBETR || now.DATBI !== '99991231') return;
    const datab = addDays(e.date.slice(0, 6) + '28', 5).slice(0, 6) + '01', x = { ...p, datab, datbi: r.chance(0.25) ? addDays(addDays(datab, 88).slice(0, 6) + '28', 5).slice(0, 6) + '01' : '99991231', kbetr: Math.max(0.01, r2(k.KBETR * (1 + r.pick([-3, -2, 1, 2, 2, 3, 4, 5]) / 100))) }; if (x.datbi !== '99991231') x.datbi = addDays(x.datbi, -1);
    if (ok(e, 'MEK1', byInfo(s), x) && r.chance(0.12)) at(r, e, 1, f => run(f, 'MEK2', byInfo(s), { ...p, on: datab, kbetr: r2(x.kbetr * 0.99) }));
  });
  const goods = (m.sales?.goods || []).filter(g => g.kind !== 'service' && g.orgs?.includes('1000') && clean(g.matnr));
  if (goods.length && customers.length && by.salesmgr) {
    const mgr = by.salesmgr[0], area = { vkorg: '1000', vtweg: '10' };
    often('special price', 0.09, (e, r) => { // a discount for one dealer and one product, for some months. Mistakes are put right the next day.
      const x = r.pick(customers), g = r.pick(goods); if (x.from > e.date || db.count('A005', { KSCHL: 'K005', KUNNR: x.kunnr, MATNR: g.matnr })) return; const p = { kschl: 'K005', ...area, matnr: g.matnr, kunnr: x.kunnr }; if (ok(e, 'VK11', mgr, { ...p, datab: e.date, datbi: addDays(e.date, r.int(3, 9) * 30), kbetr: r.int(1, 4) }) && r.chance(0.2)) at(r, e, 1, f => run(f, 'VK12', mgr, { ...p, on: f.date, kbetr: r.int(1, 4) }));
    });
    // ---------- Inquiries, some with a quotation, some of these with an order
    const rep = x => usual(by.salesrep, x.kunnr), names = goods.filter(g => ['own', 'spare'].includes(g.kind));
    if (names.length) often('inquiry', 0.14, (e, r) => {
      const x = r.pick(customers); if (x.from > e.date) return; const list = r.shuffle(names).slice(0, r.int(1, 3)).map(g => ({ matnr: g.matnr, menge: r.int(1, g.kind === 'own' ? 2 : 6) })), a = ok(e, 'VA11', rep(x), { auart: 'AF', ...area, kunnr: x.kunnr, vdatu: addDays(e.date, r.int(10, 40)), items: list }); if (!a) return;
      if (r.chance(0.12)) at(r, e, 1, f => run(f, 'VA12', rep(x), { vbeln: a.vbeln, items: [{ posnr: '000010', menge: list[0].menge + 1 }] })); if (!r.chance(0.65)) return;
      at(r, e, r.int(1, 4), f => { const b = ok(f, 'VA21', rep(x), { auart: 'AG', vgbel: a.vbeln, bnddt: addDays(f.date, 30), items: list.map((_, i) => ({ vgpos: pad((i + 1) * 10, 6) })) }); if (!b) return; if (r.chance(0.2)) at(r, f, r.int(1, 5), g => run(g, 'VA22', rep(x), { vbeln: b.vbeln, bnddt: addDays(g.date, 45) })); if (S && r.chance(0.4)) at(r, f, r.int(6, 20), g => S.whole(g.date, x, list.map((_, i) => ({ vgpos: pad((i + 1) * 10, 6) })), { vgbel: b.vbeln })); });
    });
  }

  often('copy', 0.05, (e, r) => { const l = db.query(`SELECT k."EBELN" b,k."ERNAM" u FROM "EKKO" k WHERE k."MANDT"='800' AND k."BSTYP"='F' AND k."FRGKE"<>'B' AND k."AEDAT">=? AND k."AEDAT"<? AND EXISTS (SELECT 1 FROM "NAST" n WHERE n."MANDT"=k."MANDT" AND n."KAPPL"='EF' AND n."OBJKY"=k."EBELN" AND n."VSTAT"='1') ORDER BY 1`, addDays(e.date, -25), e.date).filter(x => U.buyers.includes(x.u)); if (l.length) { const x = r.pick(l); run(e, 'ME9F', x.u, { documents: [x.b], repeat: true }); } }); // the supplier has lost the order and wants a copy

  // ---------- The stores: reservations of the departments, slips typed in wrongly, texts put right
  const spare = stock.rows.filter(x => x.werks === '1010' && x.type === 'ERSA' && x.often && !(x.from >= c.start)), pieces = new Set(['EA', 'PC', 'NOS', 'ROL', 'SET']), keeper = r => r.pick(U.warehouse['1010']);
  if (spare.length) often('reservation', 0.55, (e, r) => {
    const x0 = r.pick(spare), kostl = stock.centre(r, x0.matkl, '1010'), list = [x0, ...r.shuffle(spare.filter(x => x !== x0 && x.matkl === x0.matkl)).slice(0, r.int(0, 2))], user = r.pick(U.requesters), items = list.map(x => ({ matnr: x.matnr, werks: '1010', lgort: x.lgort, menge: pieces.has(x.meins) ? r.int(1, 4) : r.int(1, 8) / 2 })), a = ok(e, 'MB21', user, { bwart: '201', kostl, rsdat: addDays(e.date, 2), wempf: stock.person(r, kostl).slice(0, 12), items }); if (!a) return;
    if (r.chance(0.1)) at(r, e, 0, f => run(f, 'MB22', user, { rsnum: a.rsnum, items: [{ rspos: 1, menge: items[0].menge + 1 }] }), 15, 17); const fetch = (f, tries) => {
      const open = db.select('RESB', { RSNUM: a.rsnum, XLOEK: '', KZEAR: '' }, { order: 'RSPOS' }), take = open.map(b => ({ rspos: +b.RSPOS, menge: r3(Math.min(b.BDMNG - b.ENMNG, left(b.MATNR, b.WERKS, b.LGORT))) })).filter(i => i.menge > 0); if (!open.length) return;
      if (take.length) { const g = ok(f, 'MB1A', keeper(r), { rsnum: a.rsnum, budat: f.date, bldat: f.date, items: take }); if (g && r.chance(0.07)) return at(r, f, r.int(0, 1), b => ok(b, 'MBST', keeper(r), { mblnr: g.mblnr, mjahr: g.mjahr, budat: b.date }) && at(r, b, 0, d => fetch(d, 2))); }
      if (db.count('RESB', { RSNUM: a.rsnum, XLOEK: '', KZEAR: '' })) { if (tries) at(r, f, 6, b => fetch(b, tries - 1)); else at(r, f, 10, b => run(b, 'MB22', user, { rsnum: a.rsnum, items: db.select('RESB', { RSNUM: a.rsnum, XLOEK: '', KZEAR: '' }).map(y => ({ rspos: +y.RSPOS, delete: true })) })); }
    }; at(r, e, r.int(1, 5), f => fetch(f, 3));
  });
  often('slip text', 0.1, (e, r) => { const l = db.query(`SELECT "MBLNR" b,"MJAHR" j,"USNAM" u FROM "MKPF" WHERE "MANDT"='800' AND "CPUDT"=? AND "BKTXT"='' AND "TCODE2" IN ('MIGO','MIGO_GR','MB1A') ORDER BY 1`, addDays(e.date, -1)).filter(x => U.warehouse['1010'].includes(x.u)); if (l.length) { const x = r.pick(l); run(e, 'MB02', x.u, { mblnr: x.b, mjahr: x.j, bktxt: r.pick(['Entered from slip', 'Challan with driver', 'Second lot', 'See gate register', 'Box damaged']) }); } });
  spread('sample', 3, (e, r) => { const x = spare.length && r.pick(spare.filter(x => pieces.has(x.meins))); if (x) run(e, 'MB1C', who('MB1C', r), { bwart: '501', budat: e.date, bldat: e.date, bktxt: 'Free sample', items: [{ matnr: x.matnr, werks: '1010', lgort: x.lgort, menge: r.int(1, 3) }] }); });

  // ---------- Goods movements that failed with a confirmation. The planner tries them again when the parts have come. Some orders are finished, and nobody looks any more.
  if (has('COGI') && by.scheduler) { const r = fork('cogi'), given = new Set(), lookAt = e => {
    for (const w of db.select('AFFW', {}, { order: 'WEBLNR, WEBLPOS' })) {
      const k = w.WEBLNR + w.WEBLPOS; if (given.has(k) || w.ERSDA >= e.date || !r.chance(0.6)) continue; const key = { weblnr: w.WEBLNR, weblpos: w.WEBLPOS }, have = left(w.MATNR, w.WERKS, w.LGORT), age = daysBetween(w.ERSDA, e.date), user = r.chance(0.5) ? by.scheduler[0] : planner(), closed = db.one('AUFK', { AUFNR: w.AUFNR })?.PHAS3;
      if (have >= w.ERFMG && !closed) run(e, 'COGI', user, { budat: e.date, items: [key] }); else if (age > 12 || closed) { if (r.chance(0.95)) given.add(k); else run(e, 'COGI', user, { action: 'delete', items: [key] }); }
    } }; daily.push([r, 1, lookAt, 9, 11]); }

  // ---------- Accounts: bills without an order, corrections, small payments
  if (has('F-43')) {
    const released = sys.other?.released ?? ((e, d, fn) => fn(e)); // a parked document waits for its release (areas/approvals)
    const firms = (m.services || []).filter(s => !s.po && s.bukrs === '1000' && !s.oneTime && clean(s.lifnr) && !vendors.get(s.lifnr)?.avoid && vendors.get(s.lifnr)?.group !== 'ZIMP'), desk = r => r.pick(U.ap), centre = () => m.costCentres.filter(k => (k.bukrs || '1000') === '1000' && k.kostl), one = (r, l) => r.pick(l).kostl, no = new Map(), ref = (r, s) => { const n = (no.get(s.lifnr) || r.int(100, 5000)) + r.int(1, 30); no.set(s.lifnr, n); return `${n}/${s.lifnr.slice(-2)}`; };
    const item = (s, v, text) => ({ hkont: s.hkont, kostl: s.kostl, wrbtr: v, mwskz: s.mwskz || homeTax(db, s.lifnr, '1010'), sgtxt: text }), WHAT = ['Extra work', 'Repair visit', 'Spare hours', 'Late charges', 'Small order by telephone', 'Material for repair'];
    const ready = e => firms.filter(s => !(vendors.get(s.lifnr).from > e.date)), key = d => ({ bukrs: d.bukrs || '1000', belnr: d.belnr, gjahr: d.gjahr }), open = d => db.count('BSIK', { BUKRS: d.bukrs || '1000', BELNR: d.belnr, GJAHR: d.gjahr });
    if (firms.length) {
      often('bill by hand', 0.2, (e, r) => {
        const l = ready(e); if (!l.length) return; const s = r.pick(l), text = r.pick(WHAT), v = r.int(12, 260) * 50 + r.pick([0, 0, 25, 10]), user = desk(r), p = { bukrs: '1000', lifnr: s.lifnr, bldat: addDays(e.date, -r.int(0, 5)), budat: e.date, xblnr: ref(r, s), text, items: [item(s, v, text)] }, y = r.next();
        if (y < 0.2) { // parked because a receipt is missing. Somebody else completes and posts it, or it is thrown away.
          const d = ok(e, 'FV60', user, p); if (d) at(r, e, r.int(1, 9), f => { const u = who('FBV2', r); if (r.chance(0.15)) return run(f, 'FBV2', u, { ...key(d), delete: true }); run(f, 'FBV2', u, { ...key(d), items: [{ buzei: '002', sgtxt: `${text}, slip received` }] }); at(r, f, r.int(0, 3), g => released(g, key(d), z => run(z, 'FBV0', U.accountant, key(d)))); }); return;
        }
        const d = ok(e, 'F-43', user, p); if (!d) return;
        if (y < 0.3) at(r, e, r.int(1, 3), f => { if (!open(d)) return; const z = ok(f, 'F-58', user, { bukrs: '1000', lifnr: s.lifnr, budat: f.date, items: [{ belnr: d.belnr, gjahr: d.gjahr, buzei: '001' }] }); if (z && r.chance(0.25)) at(r, f, 0, g => run(g, 'FCH4', who('FCH4', r), { bukrs: '1000', chect: z.chect, voidr: '02' })); }); // paid at once by cheque
        else if (y < 0.4) at(r, e, 1, f => { const b = ok(f, 'F-41', user, { ...p, bldat: f.date, budat: f.date, xblnr: 'CN ' + p.xblnr, text: 'Billed by mistake' }); if (b) at(r, f, r.int(1, 4), g => open(d) && run(g, 'FB05', U.accountant, { bukrs: '1000', budat: g.date, items: [d, b].map(x => ({ belnr: x.belnr, gjahr: x.gjahr, buzei: '001', table: 'BSIK' })) })); }); // the supplier takes the whole bill back
        else if (y < 0.65) at(r, e, r.int(1, 4), f => open(d) && run(f, 'FB09', user, { ...key(d), buzei: '001', sgtxt: r.pick(['Approved by plant', 'Checked with stores', 'Slip in file', 'Rate as agreed']) }));
      });
    }
    // Costs that stand on the wrong cost centre or account
    often('entry', 0.13, (e, r) => { const l = centre(); if (l.length < 2) return; const [a, b] = r.shuffle(l), v = r.int(4, 300) * 25, acct = r.pick(['0000417000', '0000451000', '0000473000'].filter(x => db.count('SKB1', { BUKRS: '1000', SAKNR: x }))); if (acct) run(e, 'F-02', U.accountant, { bukrs: '1000', budat: e.date, bldat: e.date, text: r.pick(['Cost centre put right', 'Shared by two departments', 'Reclassified after review']), items: [{ hkont: acct, shkzg: 'S', wrbtr: v, kostl: a.kostl }, { hkont: acct, shkzg: 'H', wrbtr: v, kostl: b.kostl }] }); });
    // Freight and interest charged to a customer by hand. The money comes later, two or three at once. Now and then we pay something back.
    if (customers.length && has('F-22')) {
      const debts = []; often('charge', 0.06, (e, r) => { const x = r.pick(customers); if (x.from > e.date) return; const v = r.int(10, 190) * 50, back = r.chance(0.2), d = ok(e, back ? 'F-27' : 'F-22', who(back ? 'F-27' : 'F-22', r), { bukrs: '1000', kunnr: x.kunnr, bldat: e.date, budat: e.date, xblnr: (back ? 'CR ' : 'DB ') + r.int(100, 999), items: [{ hkont: '0000800000', wrbtr: v, mwskz: 'A0', sgtxt: back ? 'Freight paid twice' : r.pick(['Freight charged', 'Interest for late payment', 'Packing charged']) }] }); if (!d) return; if (back) at(r, e, r.int(4, 15), f => db.count('BSID', { BUKRS: '1000', BELNR: d.belnr, GJAHR: d.gjahr }) && run(f, 'F-31', who('F-31', r), { bukrs: '1000', kunnr: x.kunnr, budat: f.date, text: 'Paid back', items: [{ belnr: d.belnr, gjahr: d.gjahr, buzei: '001' }] })); else debts.push({ ...d, kunnr: x.kunnr, v, due: addDays(e.date, r.int(15, 50)) }); });
      often('receipts', 0.15, (e, r) => { const l = debts.filter(d => d.due <= e.date); if (l.length < 2) return; const now = l.slice(0, 3), good = now.filter(d => db.count('BSID', { BUKRS: '1000', BELNR: d.belnr, GJAHR: d.gjahr })); for (const d of now) debts.splice(debts.indexOf(d), 1); if (good.length) run(e, 'F-26', who('F-26', r), { bukrs: '1000', budat: e.date, bldat: e.date, payments: good.map(d => ({ kunnr: d.kunnr, amount: d.v, xblnr: 'UTR' + r.int(100000, 999999), items: [{ belnr: d.belnr, gjahr: d.gjahr, buzei: '001' }] })) }); });
    }
  }
  /* Some bills are parked first: a paper is missing, or the person has no time to check. simulation/history.js asks here before it posts a bill. again(f, d): posts it later; with d.gone it is typed in anew. */
  { const r = fork('parked'); sys.office = { park(e, user, p, again) {
    if (!has('MIR7') || e.date < c.start || !r.chance(0.035)) return false; const d = ok(e, 'MIR7', user, p); if (!d) return false; const key = { belnr: d.belnr, gjahr: d.gjahr }; if (r.chance(0.02)) return true; // forgotten
    at(r, e, r.pick([1, 1, 2, 3, 4, 6, 9, 14]), f => { const other = r.pick(U.ap.filter(u => u !== user)) || user; if (r.chance(0.09)) { if (ok(f, 'MIR4', other, { ...key, action: 'delete' })) at(r, f, r.int(0, 5), g => again(g, null)); } else again(f, { ...key, user: other, many: r.chance(0.25) }); }); return true;
  } }; }

  // ---------- Maintenance: hours typed in for the wrong day or too many. Small reports are closed together at the end of the month.
  if (has('IW45') && by.pmsuper) {
    often('hours', 0.05, (e, r) => { const l = db.query(`SELECT a."RUECK" k,a."RMZHL" z,a."AUFNR" o,a."VORNR" v,a."PERNR" p,a."ISMNW" h,a."ISDD" d,a."BUDAT" b,a."LTXA1" t,a."AUERU" f,k."OBJNR" j FROM "AFRU" a JOIN "AUFK" k ON k."MANDT"=a."MANDT" AND k."AUFNR"=a."AUFNR" WHERE a."MANDT"='800' AND a."ERSDA">=? AND k."AUTYP"='30' AND a."STOKZ"='' AND a."ISMNW">=2 AND a."CATSBELNR" IN ('','000000000000') ORDER BY 1,2`, addDays(e.date, -3)).filter(x => isStatus(db, x.j, 'I0002')); if (!l.length) return; const x = r.pick(l), u = who('IW45', r); if (ok(e, 'IW45', u, { rueck: x.k, rmzhl: x.z, budat: e.date })) run(e, 'IW41', sys.allowed(u, 'IW41') ? u : r.pick(by.pmtech), { aufnr: x.o, vornr: x.v, hours: Math.max(0.5, x.h - r.pick([0.5, 1])), pernr: x.p, budat: e.date, isdd: x.d, final: x.f === 'X', text: x.t }); });
    const eq = (m.maintenance?.equipment || []).filter(x => !x.off && x.werks === '1010' && clean(x.equnr)), notes = []; if (eq.length) { often('report', 0.1, (e, r) => { const d = ok(e, 'IW21', by.pmsuper[0], { qmart: 'M3', equnr: r.pick(eq).equnr, qmtxt: r.pick(['Oil level filled up', 'Belt tightened', 'Guard fixed', 'Coolant changed', 'Lamp changed', 'Noise checked, nothing found']), priok: '4' }); if (d) notes.push(d.qmnum); });
      const r = fork('reports closed'); for (let d = addDays(c.start, 27); d <= last; d = addDays(addDays(d.slice(0, 6) + '28', 5).slice(0, 6) + '01', 27)) at(r, d, 0, e => notes.length && run(e, 'IW28', by.pmsuper[0], { notifications: notes.splice(0) })); }
  }

  // ---------- Bins, complaints, results
  if (has('LT10') && by.stores) {
    const st = by.stores[0], quants = r => { const l = db.select('LQUA', { LGNUM: '101', LGTYP: '001', EINME: 0, AUSME: 0, BESTQ: '', VERME: { op: '>', v: 0 } }, { order: 'LQNUM', limit: 400 }); return l.length ? r.pick(l) : null; }, empty = r => { const l = db.select('LAGP', { LGNUM: '101', LGTYP: '001', KZLER: 'X', SKZUE: '', SKZUA: '' }, { order: 'LGPLA' }); return l.length ? r.pick(l) : null; }, counted = b => db.count('LINV', { LGNUM: '101', LGTYP: '001', LGPLA: b, ISTAT: ['', 'N', 'Z'] });
    often('bin', 0.05, (e, r) => { const a = quants(r), b = empty(r); if (!a || !b || a.LGPLA === b.LGPLA || counted(a.LGPLA)) return; const x = ok(e, 'LT10', st, { lgnum: '101', from: { LGTYP: '001', LGPLA: a.LGPLA }, to: { LGTYP: '001', LGPLA: b.LGPLA } }); if (!x) return; if (r.chance(0.15)) for (const tanum of x.tanum) run(e, 'LT15', st, { lgnum: '101', tanum }); else at(r, e, 0, f => run(f, 'LT12', st, { lgnum: '101', tanum: x.tanum })); });
    spread('new bin', 3, (e, r) => { const n = `09-${pad(r.int(1, 60), 2)}-01`; if (!db.count('LAGP', { LGNUM: '101', LGTYP: '001', LGPLA: n })) run(e, 'LS01N', st, { lgnum: '101', lgtyp: '001', lgpla: n }); });
    spread('bin blocked', 5, (e, r) => { const b = empty(r); if (!b) return; const k = { lgnum: '101', lgtyp: '001', lgpla: b.LGPLA }; if (ok(e, 'LS02N', st, { ...k, placement: true, removal: true })) at(r, e, r.int(3, 20), f => run(f, 'LS02N', st, { ...k, placement: false, removal: false })); });
  }
  if (has('QM01') && by.quality) {
    often('complaint', 0.045, (e, r) => { const l = db.query(`SELECT s."MBLNR" b,s."MJAHR" j,s."ZEILE" z,s."MATNR" m,s."WERKS" w,s."LIFNR" v,s."EBELN" o,s."EBELP" p,s."MENGE" n,s."MEINS" u,a."MATKL" g FROM "MSEG" s JOIN "MARA" a ON a."MANDT"=s."MANDT" AND a."MATNR"=s."MATNR" WHERE s."MANDT"='800' AND s."BWART"='101' AND s."EBELN"<>'' AND s."LIFNR"<>'' AND s."WERKS"='1010' AND a."MTART"='ROH' AND s."BUDAT_MKPF">=? ORDER BY 1,2,3`, addDays(e.date, -9)); if (!l.length) return; const x = r.pick(l), fecod = x.g === '01003' ? r.pick(['M01', 'M02']) : 'M01', n = pieces.has(x.u) ? Math.max(1, Math.round(x.n * r.int(2, 20) / 100)) : r3(Math.max(0.1, Math.round(x.n * r.int(2, 20) / 10) / 10)), u = by.quality[0];
      const d = ok(e, 'QM01', u, { qmart: 'Q2', matnr: x.m, werks: x.w, lifnr: x.v, ebeln: x.o, ebelp: x.p, mblnr: x.b, mjahr: x.j, mblpo: x.z, menge: Math.min(n, x.n), qmtxt: fecod === 'M02' ? 'Holes in the casting' : r.pick(['Size not as in the drawing', 'Length out of limits', 'Too soft']), priok: '3', fegrp: 'MECH', fecod, task: '0050' }); if (d && r.chance(0.9)) at(r, e, r.int(5, 40), f => run(f, 'QM02', u, d)); });
    often('result', 0.05, (e, r) => { const l = db.query(`SELECT a."PRUEFLOS" p,a."MERKNR" m,a."MITTELWERT" v,b."TOLERANZOB" o,b."TOLERANZUN" u FROM "QAMR" a JOIN "QAMV" b ON b."MANDANT"=a."MANDANT" AND b."PRUEFLOS"=a."PRUEFLOS" AND b."VORGLFNR"=a."VORGLFNR" AND b."MERKNR"=a."MERKNR" WHERE a."MANDANT"='800' AND a."MBEWERTG"='A' AND b."TOLERANZOB">b."TOLERANZUN" AND a."ERSTELLDAT">=? AND a."PRUEFLOS" NOT IN (SELECT "PRUEFLOS" FROM "QAVE") ORDER BY 1,2`, addDays(e.date, -8)); if (l.length) { const x = r.pick(l), v = r3(Math.min(x.o, Math.max(x.u, x.v + (x.o - x.u) * 0.05))); run(e, 'QE02', who('QE02', r), { prueflos: x.p, merknr: x.m, value: v, text: 'Read again' }); } });
  }

  // ---------- Master data that is looked after: an address, a contact of the seller, blocks, a new cost centre, planned activity prices
  const firms = () => m.vendors.filter(v => v.group === 'ZDOM' && !v.avoid && !v.oneTime && clean(v.lifnr)), some = r => r.pick(firms());
  often('address', 0.05, (e, r) => { const v = some(r); if (v.from > e.date) return; const a = db.one('LFA1', { LIFNR: v.lifnr }); run(e, 'XK02', r.pick(U.masterData), { lifnr: v.lifnr, lfa1: r.chance(0.6) && /^\d+ \d+/.test(a.TELF1) ? { telf1: a.TELF1.split(' ')[0] + ' ' + r.int(2000000, 7999999) } : { stras: `${r.pick(['Plot', 'Gala', 'Shed'])} ${r.int(1, 240)}, ${r.pick(['MIDC Phase III', 'New Industrial Estate', 'Ring Road'])}` } }); });
  if (by.sourcing) often('seller', 0.04, (e, r) => { const v = some(r); if (!(v.from > e.date)) run(e, 'MK02', r.pick(by.sourcing), { lifnr: v.lifnr, ekorg: c.ekorg, lfm1: r.chance(0.7) ? { verkf: `${r.pick(['Mr', 'Ms'])} ${r.pick(['Joshi', 'Rao', 'Iyer', 'Gokhale', 'Mehta', 'Pillai', 'Sathe', 'Verma'])}`, telf1: `98${r.int(10000000, 99999999)}` } : { minbw: r.int(2, 20) * 500 } }); });
  spread('blocked', 2, (e, r) => { const v = some(r); if (v.from > e.date || !ok(e, 'XK05', r.pick(U.masterData), { lifnr: v.lifnr, bukrs: '1000', sperr: 'X' })) return; at(r, e, 1, f => run(f, 'XK05', r.pick(U.masterData), { lifnr: v.lifnr, bukrs: '1000', sperr: '' })); }, { till: 40 }); // while its new bank letter is checked
  if (has('KS01')) spread('cost centre', 0.6, (e, r) => { const boss = who('KS01', r), like = db.select('CSKS', { KOKRS: '1000', BUKRS: '1000', DATBI: '99991231', BKZKP: '' }, { order: 'KOSTL' }).find(x => x.KHINR && x.PRCTR && x.KOSTL === '0000101400') || null; if (!like || db.count('CSKS', { KOSTL: '0000101450' })) return; const k = { kostl: '0000101450', text: 'Tool room', name: 'Tool room and tool issue', head: like.VERAK, bukrs: '1000', kosar: like.KOSAR, khinr: like.KHINR, prctr: like.PRCTR, werks: '1010', from: e.date.slice(0, 6) + '01' }; if (ok(e, 'KS01', boss, k)) for (let d = 30; d < daysBetween(e.date, last); d += 30) at(r, e, d + r.int(0, 6), f => run(f, 'F-02', U.accountant, { bukrs: '1000', budat: f.date, bldat: f.date, text: 'Share of the tool room', items: [{ hkont: '0000451000', shkzg: 'S', wrbtr: 6000, kostl: k.kostl }, { hkont: '0000451000', shkzg: 'H', wrbtr: 6000, kostl: like.KOSTL }] })); }, { from: 60, till: 120 });
  if (has('KP26')) for (const y of ['2025', '2026']) { const d = y + '0318', r = fork('plan ' + y); if (d >= c.start) at(r, d, 0, e => { const l = db.query(`SELECT "OBJNR" o,"TKG012" p FROM "COST" WHERE "MANDT"='800' AND "VERSN"='000' AND "GJAHR"=? AND "OBJNR" LIKE 'KL1000%' AND "TKG012">0 ORDER BY 1`, String(y - 1)); if (l.length) run(e, 'KP26', who('KP26', r), { gjahr: y, versn: '001', plans: l.slice(0, 6).map(x => ({ kostl: x.o.slice(6, 16), lstar: x.o.slice(16).trim(), months: Array(12).fill(r2(x.p * (1 + r.int(2, 7) / 100))) })) }); }); }
  if (has('AS06') && by.assetacc) spread('asset by mistake', 1, (e, r) => { const others = new Set(sys.group?.plants.map(p => p.werks)), theirs = a => others.size && others.has(db.one('ANLZ', { BUKRS: '1000', ANLN1: a.ANLN1, ANLN2: a.ANLN2, BDATU: '99991231' })?.WERKS); /* the new plants look after their own */ const like = db.select('ANLA', { BUKRS: '1000', XLOEV: '', DEAKT: ['', '00000000'], ANLN1: { op: '>', v: '' } }, { order: 'ANLN1' }).filter(a => (['3000', '3100', '4000'].includes(a.ANLKL) || a.ANLN2 === '0000') && !theirs(a)); if (!like.length) return; const a = r.pick(like), z = db.select('ANLZ', { BUKRS: '1000', ANLN1: a.ANLN1, ANLN2: a.ANLN2 }, { limit: 1 })[0], u = by.assetacc[0], n = ok(e, 'AS01', u, { bukrs: '1000', anlkl: a.ANLKL, txt50: 'Entered twice', kostl: z?.KOSTL, werks: '1010' }); if (n) at(r, e, r.int(1, 9), f => ok(f, 'AS05', u, { bukrs: '1000', anln1: n.anln1, anln2: n.anln2 }) && run(f, 'AS06', u, { bukrs: '1000', anln1: n.anln1, anln2: n.anln2 })); });

  for (let d = c.start; d <= last; d = addDays(d, 1)) if (!off(d) && weekday(d) !== 6) for (const [r, chance, fn, a = 9, b = 17] of daily) if (r.chance(chance)) q.push(d, clock(r, a, b), e => fn(e, r));
}
