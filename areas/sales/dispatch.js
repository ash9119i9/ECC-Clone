// Goods on their way: which deliveries leave when and on which lorry, invoices that travel with the goods, and what the carriers are paid.
import { addDays, daysBetween, pad, r2, weekday } from '../../core/util.js';
import { homeTax } from '../../modules/fi-gst.js';
import { SD } from './customizing.js';
import { due } from './delivery.js';
import { billable } from './billing.js';
import { HU } from './packing.js';

// Days on which a lorry leaves for a direction, 1 is Monday. The own region is served daily.
const TOURS = { west: [1, 2, 3, 4, 5, 6], south: [2, 4, 6], north: [1, 3, 5], courier: [1, 2, 3, 4, 5, 6] }, PORTS = { AE: 2, SG: 2, DE: 4, NL: 4, GB: 4, IT: 4, US: 5, JP: 5 };
const LOAD = 9000, PARCEL = 160; // kilograms on one lorry, and what still goes by courier
// What a carrier gets: rupees per 100 kg, a part for every kilometre, per stop, percent for diesel, and the least per lorry
const RATES = { west: [170, 0.85, 750, 11, 5500], south: [210, 0.77, 950, 12, 12500], north: [220, 0.75, 1050, 12, 14000], courier: [1100, 1.6, 60, 9, 900], haul: [240, 0, 2800, 8, 6500], sea: [800, 0.075, 0, 0, 4000] };

export function dispatch(h, { billed, arrive, forget, hold, collects, labels }) {
  const { sys, c, q, last, rng, run, off, plan, posted, mostly, later } = h, { db } = sys, U = h.U, by = U.by, S = h.m.sales, get = (t, w, ...f) => db.select(t, w, { limit: 1, fields: f })[0], r = rng.fork('area/sales/lorries'), boxes = rng.fork('area/sales/boxes');
  const crew = w => w === '1020' ? by.shipping.slice(3, 5) : w === '2010' ? by.shipping.slice(5) : by.shipping.slice(0, 3), minutes = t => +t.slice(0, 2) * 60 + +t.slice(2, 4), at = m => pad(Math.floor(m / 60), 2) + pad(m % 60, 2) + pad(r.int(0, 59), 2), ways = new Map(db.select('TVRO', {}).map(x => [x.ROUTE, x]));
  const direction = (w, l) => l.ROUTE.startsWith('EX') ? 'EX' + l.ROUTE.slice(4) : w === '1020' && l.BTGEW < PARCEL ? 'courier' : ({ SOUT: 'south', NORT: 'north' })[l.VKBUR] || 'west', goes = (dir, d) => dir.startsWith('EX') ? !off(d) : TOURS[dir].includes(weekday(d)) && !off(d);

  // ---------- Orders become deliveries: a job in the early morning, somebody at the desk for what came in later. Exports are collected for the ship of the week.
  const collect = (e, user, p) => { const x = run(e, 'VL10A', user, p); if (x.ok) for (const d of x.result.deliveries) fresh(e, d.vbeln, p.vstel); };
  function fresh(e, vbeln, w) { // now and then a delivery is forgotten
    const key = [...forget].find(f => f <= e.date), l = get('LIKP', { VBELN: vbeln }, 'KUNAG', 'WADAT', 'ROUTE', 'BTGEW', 'VKBUR'); if (key && l.KUNAG !== 'C2000') { forget.delete(key); if (rng.chance(0.5)) run(e, 'VL02N', mostly(crew(w)), { vbeln, pick: true, pack: true }); return; }
    // The goods leave on the planned day if a lorry goes there. A few leave early, others wait for the next tour or for somebody to find the time.
    const dir = direction(w, l); let d = l.WADAT; if (rng.chance(0.05)) d = e.date; else if (rng.chance(0.09)) d = addDays(d, rng.weighted([[1, 6], [2, 3], [4, 1], [6, 1]])); if (d < e.date) d = e.date; if (d === e.date && minutes(e.time) > 1000) d = addDays(d, 1); if (d < c.start) d = c.start;
    if (!goes(dir, d) && rng.chance(0.35)) { let b = addDays(d, -1); const first = e.date < c.start ? c.start : e.date; while (b >= first && !goes(dir, b)) b = addDays(b, -1); if (b >= first) d = b; } while (!goes(dir, d)) d = addDays(d, 1);
    if (d > e.date && rng.chance(e.date < c.start ? 0.6 : 0.3) && minutes(e.time) < 1000) q.push(e.date, at(rng.int(Math.max(600, minutes(e.time) + 20), 1040)), f => { if (enough(vbeln)) run(f, 'VL02N', mostly(crew(w)), { vbeln, pick: true, ...(packed(l, vbeln, w) && { pack: true }) }); else return; again(f, vbeln, w); });
    gate(e, d, f => ship(f, vbeln, w));
  }
  // A box breaks or is too small: what is inside goes into a new one, before the lorry comes
  const again = (e, vbeln, w) => { if (!boxes.chance(0.045)) return; const l = db.select('VEKP', { VPOBJKEY: vbeln, STATUS: HU.packed }, { fields: ['VENUM'], order: 'VENUM' }), t = minutes(e.time) + boxes.int(6, 45); if (l.length && t < 1100) q.push(e.date, at(t), f => { const { VENUM: venum } = boxes.pick(l); if (get('VEKP', { VENUM: venum }, 'STATUS')?.STATUS === HU.packed) run(f, 'HU02', crew(w)[0], { venum }); }); };
  const gate = (e, d, fn) => { if (d > last) return; const from = d === e.date ? Math.min(1035, minutes(e.time) + 25) : 580; q.push(d, at(rng.int(Math.max(570, from), 1045)), fn); }; // the gate closes at half past five
  const enough = vbeln => !db.select('LIPS', { VBELN: vbeln }, { fields: ['MATNR', 'WERKS', 'LGMNG', 'SOBKZ', 'VGBEL', 'VGPOS'] }).some(i => i.SOBKZ === 'E' ? !db.count('MSKA', { MATNR: i.MATNR, WERKS: i.WERKS, SOBKZ: 'E', VBELN: i.VGBEL, POSNR: i.VGPOS, KALAB: { op: '>=', v: i.LGMNG } }) : !db.count('MARD', { MATNR: i.MATNR, WERKS: i.WERKS, LABST: { op: '>=', v: i.LGMNG } }));
  const packed = (l, vbeln, w) => w === '2010' || labels.has(l.KUNAG) || db.count('LIPS', { VBELN: vbeln, SOBKZ: 'E' }) > 0; // exports, customers who want labels, machines made to order
  let eve = addDays(c.start, -1); while (off(eve)) eve = addDays(eve, -1); // on the last evening before the start the first deliveries stand ready
  for (let d = eve; d <= last; d = addDays(d, 1)) {
    if (off(d)) continue; const day = weekday(d);
    ['1010', '1020'].forEach((vstel, i) => q.push(d, `053${i}0${rng.int(2, 9)}`, e => collect(e, U.batch, { vstel, date: addDays(d, day === 6 ? 2 : 1) }))); if (d < c.start) continue; if (day !== 6 || rng.chance(0.5)) q.push(d, at(rng.int(640, 930)), e => collect(e, mostly(crew('1010')), { vstel: '1010', date: d }));
    const ports = Object.keys(PORTS).filter(p => PORTS[p] === day).map(p => 'EXNS' + p); if (ports.length) q.push(d, at(rng.int(570, 690)), e => collect(e, mostly(crew('2010')), { vstel: '2010', date: addDays(d, 5), routes: ports }));
  }
  // An order that cannot wait gets its delivery at once
  const rush = (e, vbeln) => q.push(e.date, later(e.time), f => { const o = get('VBUK', { VBELN: vbeln }, 'LFSTK', 'CMGST', 'LSSTK'), w = get('VBAP', { VBELN: vbeln }, 'VSTEL')?.VSTEL; if (o?.LFSTK !== 'A' || o.CMGST === 'B' || o.LSSTK || !w || !due(db, w, addDays(f.date, 2), vbeln).length || !db.count('MARD', { MATNR: get('VBAP', { VBELN: vbeln }, 'MATNR').MATNR, WERKS: w, LABST: { op: '>', v: 2 } })) return; const x = run(f, 'VL01N', mostly(crew(w)), { vbeln, date: addDays(f.date, 2) }); if (x.ok) fresh(f, x.result.vbeln, w); });

  // ---------- Loading and goods issue
  const lorries = new Map(), notes = {}, fleet = {};
  const plate = role => { const l = fleet[role] ||= Array.from({ length: role === 'west' ? 9 : 14 }, () => `${r.pick(role === 'south' ? ['TN', 'KA', 'MH'] : role === 'north' ? ['HR', 'RJ', 'UP', 'MH'] : ['MH'])}${pad(r.int(1, 48), 2)}${r.pick(['A', 'B', 'C', 'G', 'T'])}${r.pick(['A', 'E', 'K', 'P', 'V', 'Z'])}${pad(r.int(101, 9989), 4)}`); return r.pick(l); };
  function lorry(e, w, dir, kg) {
    const k = [w, dir].join('|'), old = lorries.get(k); if (old && old.day === e.date && !old.gone && old.kg + kg <= LOAD && old.load.length < 24) return old;
    const role = dir.startsWith('EX') ? 'sea' : dir, x = { w, dir, role, day: e.date, kg: 0, load: [], lifnr: S.carriers[role], vehicle: plate(role === 'sea' ? 'west' : role) }; lorries.set(k, x); q.push(e.date, at(Math.min(1430, Math.max(1056 + rng.int(0, 45), minutes(e.time) + 15))), f => leave(f, x)); return x;
  }
  function ship(e, vbeln, w, tries = 0) {
    const l = get('LIKP', { VBELN: vbeln }, 'KUNAG', 'WADAT_IST', 'BTGEW', 'ROUTE', 'INCO1', 'VKBUR', 'ERDAT'); if (!l || (l.WADAT_IST && l.WADAT_IST !== '00000000')) return; const user = mostly(crew(w)), dir = direction(w, l);
    if (!enough(vbeln)) { if (tries < 5) { let d = addDays(e.date, 1 + (tries > 1)); while (!goes(dir, d)) d = addDays(d, 1); return gate(e, d, f => ship(f, vbeln, w, tries + 1)); } return run(e, 'VL02N', user, { vbeln, delete: true }); }
    const own = collects(l), x = own ? null : lorry(e, w, dir, l.BTGEW), role = x?.role, note = own ? '' : `${{ west: 'MG', south: 'DP', north: 'UV', courier: 'SP', sea: 'SS' }[role]}${notes[role] = (notes[role] || r.int(21000, 58000)) + r.int(1, 4)}`, first = get('LIPS', { VBELN: vbeln, POSNR: '000010' }, 'LFIMG'), picked = get('VBUK', { VBELN: vbeln }, 'KOSTK').KOSTK === 'C';
    const y = run(e, 'VL02N', user, { vbeln, ...(!picked && { pick: true, ...(packed(l, vbeln, w) && { pack: true }) }), post: true, budat: posted(e, l.ERDAT), traid: x?.vehicle || plate('west'), bolnr: note, ...(l.KUNAG !== 'C2000' && slip(e, vbeln, w)), ...(!picked && first?.LFIMG > 2 && rng.chance(0.012) && { items: [{ posnr: '000010', menge: first.LFIMG - 1 }] }) }); if (!y.ok) return;
    if (x) { x.load.push(vbeln); x.kg += l.BTGEW; x.note ||= note; } left(e, vbeln, l, w);
  }
  // A few times the scanner reads the number of the machine that stands next to the one on the fork-lift
  const slips = new Set(Array.from({ length: 15 }, () => addDays(c.start, r.int(25, 700)))), slip = (e, vbeln, w) => { const k = [...slips].find(d => d <= e.date), i = k && get('LIPS', { VBELN: vbeln, SERAIL: 'RP01', SOBKZ: '' }, 'MATNR', 'LGMNG', 'WERKS', 'LGORT'); if (!i || !db.count('MARD', { MATNR: i.MATNR, WERKS: i.WERKS, LGORT: i.LGORT, LABST: { op: '>=', v: i.LGMNG + 2 } })) return {}; slips.delete(k); return { misread: true }; };
  function left(e, vbeln, l, w) {
    if ([...hold].some(d => d <= e.date) && l.KUNAG !== 'C2000' && db.count('LIPS', { VBELN: vbeln, FKREL: 'A' })) { hold.delete([...hold].sort()[0]); run({ ...e, time: later(e.time) }, 'VL02N', mostly(crew(w)), { vbeln, faksk: '01' }); return; }
    if (l.KUNAG === 'C2000') plan(e, rng.int(2, 5), f => arrive(f, vbeln));
    else if (rng.chance(0.004)) return q.push(e.date, at(Math.min(1430, minutes(e.time) + 12)), f => { if (!run(f, 'VL09', crew(w)[0], { vbeln, budat: f.date }).ok) return; plan(f, rng.int(0, 2), g => { if (enough(vbeln)) run(g, 'VL02N', crew(w)[0], { vbeln, post: true }); }); });
    // The invoice travels with the goods when the driver waits for it. The others are made by the job in the evening.
    if (w !== '2010' && rng.chance(0.42)) q.push(e.date, at(Math.min(1130, minutes(e.time) + rng.int(4, 55))), f => { const u = get('VBUK', { VBELN: vbeln }, 'FKSTK', 'WBSTK'); if (u?.FKSTK !== 'A' || u.WBSTK !== 'C' || !billable(db, vbeln)) return; const x = run(f, 'VF01', mostly(by.billing), { vbeln }); if (x.ok) billed(f, x.result); });
  }

  // ---------- Shipment papers, arrival, freight
  const unpaid = new Map(), orders = new Map(), asked = new Set(), forgotten = new Set(Array.from({ length: 10 }, () => r.int(20, 3000)).filter((x, i) => !i || rng.chance(0.8))); let trips = 0;
  function leave(e, x) {
    x.gone = true; const load = x.load.filter(v => get('VBUK', { VBELN: v }, 'WBSTK')?.WBSTK === 'C'); if (!load.length) return; const tplst = x.w === '2010' ? '2000' : '1000', routes = [...new Set(db.select('LIKP', { VBELN: load }, { fields: ['ROUTE'] }).map(l => l.ROUTE))].sort((a, b) => ways.get(b).DISTZ - ways.get(a).DISTZ), way = ways.get(routes[0]), days = way.TRAZT;
    const y = run(e, 'VT01N', mostly(crew(x.w)), { tplst, route: way.ROUTE, vsart: x.role === 'courier' ? '02' : way.VSART, lifnr: x.lifnr, vehicle: x.vehicle, note: x.note, deliveries: load, endda: addDays(e.date, Math.ceil(days)) }); if (!y.ok) return; const { tknum } = y.result;
    let d = addDays(e.date, Math.max(1, Math.ceil(days) + rng.weighted([[-1, 1], [0, 6], [1, 3], [3, 1]]))); while (off(d)) d = addDays(d, 1); if (d <= last) q.push(d, at(rng.int(590, 1040)), f => run(f, 'VT02N', mostly(crew(x.w)), { tknum }));
    if (!forgotten.has(++trips)) { let d = addDays(e.date, x.role === 'sea' ? rng.int(4, 12) : rng.weighted([[1, 4], [2, 4], [4, 2], [7, 1]])); while (off(d)) d = addDays(d, 1); if (d <= last) q.push(d, at(rng.int(615, 1010)), f => cost(f, x, tknum, y.result.km, load)); }
  }
  // Every carrier has an order for half a year. A new one is made when the time or the money runs out.
  function order(e, role, bukrs) {
    const k = role + bukrs, old = orders.get(k), spent = old ? old.spent / Math.max(20, daysBetween(old.from, e.date)) * 182 : 0; if (asked.has(k) || (old && old.until >= e.date && old.spent < old.value * 0.88)) return old && old.spent < old.value * 0.97 ? old : null; asked.add(k);
    const want = bukrs === '1000' ? '0000103200' : '0000203200', kostl = db.count('CSKS', { KOSTL: want }) ? want : db.select('CSKS', { BUKRS: bukrs }, { order: 'KOSTL', limit: 1 })[0].KOSTL, guess = { west: 4.5e6, south: 7e6, north: 8e6, courier: 2.5e6, sea: 4e6 }[role], value = Math.round(Math.max(guess, spent * 1.35) / 1e5) * 1e5, o = { from: e.date, until: addDays(e.date, 181), value, spent: 0 }, x = run(e, 'ME21N', U.buyers[1] || U.buyers[0], { bsart: 'FO', bukrs, ekorg: c.ekorg, ekgrp: c.ekgrp[1], lifnr: S.carriers[role], bedat: e.date, kdatb: e.date, kdate: o.until, items: [{ txz01: role === 'sea' ? 'Sea freight and haulage to the port' : 'Freight outward', matkl: 'S001', menge: 1, meins: 'LE', netpr: value, werks: bukrs === '1000' ? '1010' : '2010', eindt: o.until, mwskz: homeTax(db, S.carriers[role], bukrs === '1000' ? '1010' : '2010'), pstyp: '9', knttp: 'K', kostl, hkont: SD.freightOut }] });
    if (!x.ok) return null; o.ebeln = x.result.ebeln; h.release(e, { ebeln: o.ebeln, bukrs }, () => { orders.set(k, o); asked.delete(k); }); return old && old.spent < old.value * 0.97 ? old : null;
  }
  function cost(e, x, tknum, km, load, tries = 0) {
    const bukrs = x.w === '2010' ? '2000' : '1000', o = order(e, x.role, bukrs); if (!o) return tries < 12 && plan(e, 3, f => cost(f, x, tknum, km, load, tries + 1));
    const rate = (k, way, more) => { const [kg, perKm, stop, diesel, min] = RATES[k]; return { kg: r2((kg + perKm * way) * (0.96 + r.next() * 0.1)), stop, diesel, min, ...more }; }, paid = db.count('LIKP', { VBELN: load, INCO1: ['CIF', 'CFR'] }) === load.length;
    const rates = x.role === 'sea' ? [rate('haul', 0, { fkpty: 'Z002', text: 'Haulage to the port' }), ...(paid ? [rate('sea', km, { fkpty: 'Z003', text: 'Sea freight', sea: true })] : [])] : [rate(x.role, km, { fkpty: 'Z001', text: x.role === 'courier' ? 'Parcels' : 'Road freight' })];
    const y = run(e, 'VI01', mostly(by.transport), { tknum, budat: posted(e, x.day), ebeln: o.ebeln, ebelp: '00010', werks: bukrs === '1000' ? '1010' : '2010', rates }); if (!y.ok) return tries < 12 && /locked/.test(y.message) && plan(e, 3, f => cost(f, x, tknum, km, load, tries + 1)); o.spent += y.result.net; const k = x.role + bukrs; if (!unpaid.has(k)) unpaid.set(k, []); for (const i of y.result.items) unpaid.get(k).push({ ...i, ebeln: o.ebeln, mwskz: get('EKPO', { EBELN: o.ebeln, EBELP: '00010' }, 'MWSKZ').MWSKZ });
  }
  q.push(h.workday(addDays(c.start, 1)), '100500', e => { for (const role of ['west', 'south', 'north', 'courier']) order(e, role, '1000'); order(e, 'sea', '2000'); });
  // The carriers send a bill twice a month for everything that has been accepted
  let bill = 0; for (let d = c.start; d <= last; d = addDays(d, 1)) if (['04', '19'].includes(d.slice(6))) for (const k of ['west1000', 'south1000', 'north1000', 'courier1000', 'sea2000']) plan(d, rng.int(0, 5), e => {
    const list = unpaid.get(k) || [], bukrs = k.slice(-4), role = k.slice(0, -4); if (!list.length) return; unpaid.set(k, []); const bldat = addDays(e.date, -rng.int(1, 4)), byOrder = Map.groupBy(list, i => i.ebeln);
    for (const l of byOrder.values()) for (let i = 0; i < l.length; i += 40) run(e, 'MIRO', mostly(U.ap), { bukrs, lifnr: S.carriers[role], bldat, budat: e.date, xblnr: `${role.slice(0, 1).toUpperCase()}F/${e.date.slice(2, 4)}/${pad(++bill * 7 + 210, 5)}`, bktxt: 'Freight outward', items: l.slice(i, i + 40).map(x => ({ ebeln: x.ebeln, ebelp: '00010', wrbtr: x.net, mwskz: x.mwskz, lfbnr: x.lblni, lfgja: x.mjahr, lfpos: '0001' })) });
  });
  return { rush };
}
