// The sixteen plants themselves: address, valuation, storage locations, shipping, planning, maintenance and purchasing settings, GST place of business, sales offices, profit and cost centres.
// A setting that every plant needs is copied from the nearest normal plant: 1010 for a factory, 1020 for a distribution centre or a service plant. Names, addresses and what differs is written here.
import { pad, addDays } from '../../core/util.js';
import { tableLog } from '../../modules/fi.js';
import { creator, gstCheck } from '../sales/late.js';
import { acc, put } from '../kit.js';
import { PLACES, next } from './places.js';

const E = { SPRAS: 'E' }, OPEN = '99991231';
const like = p => p.kind === 'factory' ? '1010' : '1020';
/* Cost centres: [end of the number, field in sys.group, text, category, group, functional area]. The number is plant and two digits. */
const CENTRES = {
  factory: [['10', 'make', 'Machine shop', 'F', 'F', '0100'], ['20', 'make', 'Assembly', 'F', 'F', '0100'], ['30', 'make', 'Paint and test', 'F', 'F', '0100'], ['40', 'maint', 'Plant maintenance', 'H', 'H', '0100'], ['50', 'quality', 'Quality control', 'H', 'H', '0100'], ['55', 'planning', 'Production planning', 'H', 'H', '0100'], ['60', 'store', 'Stores', 'L', 'L', '0100'], ['65', 'dispatch', 'Dispatch', 'L', 'L', '0100'], ['70', 'tools', 'Tool room', 'H', 'H', '0100'], ['80', 'utility', 'Power and utilities', 'H', 'H', '0100'], ['90', 'office', 'Plant office', 'W', 'W', '0300'], ['95', 'sales', 'Sales office', 'V', 'V', '0200']],
  dc: [['60', 'store', 'Warehouse', 'L', 'L', '0100'], ['65', 'dispatch', 'Loading and dispatch', 'L', 'L', '0100'], ['40', 'maint', 'Building and forklifts', 'H', 'H', '0100'], ['90', 'office', 'Depot office', 'W', 'W', '0300'], ['95', 'sales', 'Regional sales', 'V', 'V', '0200']],
  service: [['25', 'repair', 'Repair shop', 'F', 'F', '0100'], ['27', 'field', 'Field service', 'F', 'F', '0100'], ['60', 'store', 'Spare parts store', 'L', 'L', '0100'], ['40', 'maint', 'Building maintenance', 'H', 'H', '0100'], ['90', 'office', 'Service office', 'W', 'W', '0300'], ['95', 'sales', 'Service sales', 'V', 'V', '0200']],
};
export const GROUPS = { F: 'Production', H: 'Plant services', L: 'Stores and logistics', V: 'Sales', W: 'Administration' };
const HEAD = { F: 'Works manager', H: 'Works manager', L: 'Stores manager', V: 'Branch manager', W: 'Plant head' };
// Tables with one or more rows for each plant: [table, column with the plant, rows only like this]
const COPIED = [['T001K', 'BWKEY'], ['T024W', 'WERKS'], ['T024F', 'WERKS'], ['T024I', 'IWERK'], ['T159C', 'WERKS'], ['T159L', 'WERKS'], ['T163P', 'WERKS'], ['T399D', 'WERKS'], ['T399I', 'IWERK'], ['T399X', 'WERKS'], ['T399Q', 'WERKS'], ['T436A', 'WERKS'], ['T438M', 'WERKS'], ['T438R', 'WERKS'], ['T499S', 'WERKS'], ['TC24', 'WERKS'], ['TCO41', 'WERKS'], ['TCO43', 'WERKS'], ['TCO43T', 'WERKS'], ['TCORU', 'WERKS'], ['T149', 'BWKEY'], ['T149A', 'BWKEY'], ['T149B', 'BWKEY'], ['T130W', 'WERKS'], ['T357', 'WERKS'], ['T460A', 'WERKS'], ['T460T', 'WERKS'], ['TRUG', 'WERKS'], ['TRUGT', 'WERKS'], ['TVLA', 'VSTEL'], ['TVLAT', 'VSTEL'], ['TVSTZ', 'WERKS'], ['J_1IWRKCUS', 'J_1IWERKS'], ['QPAC', 'WERKS'], ['QPAM', 'WERKS'], ['T024D', 'WERKS']];
const NONE = new Set(['T001K', 'T024W', 'T159L', 'T163P', 'T130W', 'TVSTZ']); // these are needed by every plant, so 1010 is taken where 1020 has none
function copy(sys, p, tables = COPIED) {
  const { db } = sys; for (const [t, f] of tables) {
    let def; try { def = db.table(t); } catch { continue; } if (!def.fields.some(x => x.name === f)) continue;
    let src = like(p), rows = db.select(t, { [f]: src }); if (!rows.length && (NONE.has(t) || p.kind !== 'factory' && ['T024I', 'T399I', 'T399X', 'T357', 'TVLA', 'T436A', 'T159C'].includes(t))) rows = db.select(t, { [f]: src = '1010' });
    for (const x of rows) { const { MANDT, CLIENT, ...y } = x; for (const k of ['WERKS', 'BWKEY', 'VSTEL', 'IWERK', 'J_1IWERKS', 'PRCTR']) if (k in y) y[k] = k === 'PRCTR' ? y[k] && p.prctr : y[k] === src ? p.werks : y[k]; if (t === 'T001K') y.XBKNG = ''; if (t === 'T024D') y.DSTEL = String(4201 + p.nr * 20 + rows.indexOf(x)); if (t === 'T399X' && /^PP/.test(y.AUART) && p.kind !== 'factory') continue; put(sys, t, y); }
  }
}
const short = (s, n) => s.length <= n ? s : s.slice(0, n + 1).replace(/[ ,]+[^ ,]*$/, '').slice(0, n);
const STREET = ['Plot', 'Plot', 'Shed', 'Gat No', 'Survey No', 'Unit'];

function customizing(sys, c) {
  const { db } = sys, r = sys.rng.fork('group/01/plants'), G = sys.group, by = d => creator(c, r, d, 'basis');
  const kinds = { factory: ['works', 'factory', 'plant', 'works'], dc: ['distribution centre', 'warehouse', 'depot'], service: ['service centre', 'repair centre'] };
  const firstLate = (a, b) => addDays(`${r.int(a, b)}0401`, r.int(0, 330)), home = db.select('T001W', { WERKS: '1010' })[0];
  // Where the plants are, seen from the sales routes: the same length of road as for the states the normal plants deliver from
  const AT = Object.fromEntries(Object.values(PLACES).map(x => [x.state, [x.lat, x.lon]]));
  for (const p of G.plants) {
    const at = PLACES[p.town], since = p.since = firstLate(...(p.kind === 'factory' ? [2015, 2020] : [2016, 2022])), who = by(since), adr = next(db, 'ADRNR'), street = `${r.pick(STREET)} ${r.int(3, 480)}${r.chance(0.3) ? '/' + r.pick(['A', 'B', '1', '2']) : ''}, ${r.pick(at.estates)}`, pin = String(+at.pin + r.int(0, 2));
    const name = p.name = `${p.town} ${kinds[p.kind].find((k, i) => i >= p.nr % 2 && (p.town + ' ' + k).length <= 30) || kinds[p.kind].at(-1)}`.slice(0, 30); p.phone = `${at.std} ${r.int(2200000, 6799999)}`.replace(/(\d{3})(\d{4})$/, '$1$2'); p.pin = pin; p.street = street; p.branch = at.branch; p.state = at.state; p.prctr = 'PC' + p.werks; p.vstel = p.werks; p.lgort = { raw: '0001', fin: '0002', spare: '0003' };
    put(sys, 'T001W', { ...home, WERKS: p.werks, NAME1: name, NAME2: '', ORT01: p.town, STRAS: short(street, 30), PSTLZ: pin, BWKEY: p.werks, REGIO: p.regio, ADRNR: adr, VKORG: '1000', VTWEG: '', SPART: '', KUNNR: '', IWERK: p.werks, J_1BBRANCH: at.branch, VSTEL: '' });
    put(sys, 'ADRC', { ADDRNUMBER: adr, DATE_FROM: '00010101', DATE_TO: OPEN, NAME1: name, CITY1: p.town, POST_CODE1: pin, STREET: street, TEL_NUMBER: p.phone, COUNTRY: 'IN', REGION: p.regio, LANGU: 'E', SORT1: p.werks, ADDR_GROUP: 'CA01', MC_NAME1: name.toUpperCase().slice(0, 25), MC_CITY1: p.town.toUpperCase(), MC_STREET: street.toUpperCase().slice(0, 25).trim(), TIME_ZONE: 'INDIA' });
    p.adrnr = adr;
    for (const [l, t] of { factory: [['0001', 'Raw material'], ['0002', 'Finished goods'], ['0003', 'Maintenance'], ['0004', 'Shop floor'], ['0009', 'Rejected goods']], dc: [['0001', 'Receiving area'], ['0002', 'Finished goods'], ['0003', 'Maintenance'], ['0008', 'Customer returns']], service: [['0001', 'Repair parts'], ['0002', 'Exchange units'], ['0003', 'Maintenance'], ['0006', 'Field engineers']] }[p.kind]) put(sys, 'T001L', { WERKS: p.werks, LGORT: l, LGOBE: t });
    // Profit centre and cost centres
    put(sys, 'CEPC', { PRCTR: p.prctr, DATBI: OPEN, KOKRS: '1000', DATAB: '20140401', ERSDA: since, USNAM: who, ABTEI: { factory: 'PRODUCTION', dc: 'SALES', service: 'SERVICE' }[p.kind], VERAK: 'Plant head', WAERS: 'INR', KHINR: 'PCSTD', SEGMENT: { factory: 'PRODUCT', dc: 'PRODUCT', service: 'SERVICE' }[p.kind], LAND1: 'IN', NAME1: name, ORT01: p.town, REGIO: p.regio, SPRAS: 'E' });
    put(sys, 'CEPCT', { ...E, PRCTR: p.prctr, DATBI: OPEN, KOKRS: '1000', KTEXT: name.slice(0, 20).trim(), LTEXT: name, MCTXT: name.toUpperCase().slice(0, 20).trim() });
    p.kostl = { make: [] };
    for (const [n, field, text, kosar, g, area] of CENTRES[p.kind]) {
      const kostl = acc(p.werks + n), t = `${text} ${p.town}`, from = r.chance(0.8) ? since : addDays(since, r.int(20, 500));
      put(sys, 'CSKS', { KOKRS: '1000', KOSTL: kostl, DATBI: OPEN, DATAB: '20140401', ERSDA: from, USNAM: by(from), BUKRS: '1000', KOSAR: kosar, VERAK: HEAD[g], WAERS: 'INR', LAND1: 'IN', NAME1: name, ORT01: p.town, REGIO: p.regio, SPRAS: 'E', KHINR: `RP${p.werks}${g}`, OBJNR: 'KS1000' + kostl, PRCTR: p.prctr, WERKS: p.werks, FUNC_AREA: area });
      put(sys, 'CSKT', { ...E, KOKRS: '1000', KOSTL: kostl, DATBI: OPEN, KTEXT: t.length > 20 ? text.slice(0, 20) : t, LTEXT: t.slice(0, 40), MCTXT: (t.length > 20 ? text : t).toUpperCase().slice(0, 20) });
      if (field === 'make') p.kostl.make.push(kostl); else p.kostl[field] = kostl;
    }
    if (p.kind !== 'factory') p.kostl.make = p.kostl.repair ? [p.kostl.repair] : []; p.kostl.repair ??= p.kostl.maint; p.kostl.quality ??= p.kostl.store; p.kostl.planning ??= p.kostl.office; p.kostl.utility ??= p.kostl.maint; p.kostl.tools ??= p.kostl.maint;
    // Shipping
    put(sys, 'TVST', { VSTEL: p.werks, FABKL: 'IN', ADRNR: adr, ALAND: 'IN', AZONE: 'IN' + p.regio, KSCHL: 'LL00', SPRAS: 'E', ANZAL: 1, NACHA: '1', LAZBS: 'C', RIZBS: 'C' }); put(sys, 'TVSTT', { ...E, VSTEL: p.werks, VTEXT: ('Shipping ' + name).slice(0, 30).trim() }); put(sys, 'TVSWZ', { WERKS: p.werks, VSTEL: p.werks });
    for (const w of ['10', '20', '40']) put(sys, 'TVKWZ', { VKORG: '1000', VTWEG: w, WERKS: p.werks });
  }
  settings(sys, c, r, AT, by);
  for (const p of G.plants) copy(sys, p);
}
// The place of business of company 1000 in each state, sales offices of the regions, routes from the new states, stock transport orders between the plants
function settings(sys, c, r, AT, by) {
  const { db } = sys, G = sys.group, one = db.select('J_1BBRANCH', { BUKRS: '1000' })[0], states = [...new Set(G.plants.map(p => p.branch))].sort();
  if (one) for (const b of states) { const p = G.plants.find(x => x.branch === b); if (b !== one.BRANCH) put(sys, 'J_1BBRANCH', { ...one, BRANCH: b, NAME: `${p.town}, ${p.state}`.slice(0, 30), ADRNR: p.adrnr }); }
  // Sales offices of the regions that are new, each with the desks of the others
  for (const [k, t, reg] of [['EAST', 'Sales office East', ['25', '34']], ['CENT', 'Sales office Central', ['12']], ['GUJ', 'Sales office Gujarat', ['06']]]) { const at = G.plants.find(p => reg.includes(p.regio)); if (!at) continue; put(sys, 'TVBUR', { VKBUR: k, ADRNR: at.adrnr, ERNAM: by(at.since) }); put(sys, 'TVKBT', { ...E, VKBUR: k, BEZEI: t }); for (const w of ['10', '20', '40']) for (const s of ['00', '01', '02']) put(sys, 'TVKBZ', { VKORG: '1000', VTWEG: w, SPART: s, VKBUR: k }); for (const g of ['100', '200', '300']) put(sys, 'TVBVK', { VKBUR: k, VKGRP: g }); }
  const office = { 13: 'WEST', '06': 'GUJ', 12: 'CENT', 25: 'EAST', 34: 'EAST', 10: 'SOUT', 22: 'SOUT', '01': 'SOUT' }; for (const p of G.plants) p.vkbur = office[p.regio] || 'NORT';
  // Routes: from every state with a plant to every state
  const M = { '01': ['Andhra Pradesh', 16.5, 80.6], '02': ['Arunachal Pradesh', 27.1, 93.6], '03': ['Assam', 26.1, 91.7], '04': ['Bihar', 25.6, 85.1], '06': ['Gujarat', 22.3, 71.6], '07': ['Haryana', 28.6, 77], '08': ['Himachal Pradesh', 31.1, 77.2], 10: ['Karnataka', 13.6, 76.8], 11: ['Kerala', 10, 76.4], 12: ['Madhya Pradesh', 23, 76.6], 13: ['Maharashtra', 18.7, 74], 18: ['Orissa', 20.3, 85.8], 19: ['Punjab', 30.9, 75.8], 20: ['Rajasthan', 26.9, 75.8], 22: ['Tamil Nadu', 11.4, 78.2], 24: ['Uttar Pradesh', 26.6, 80.6], 25: ['West Bengal', 22.6, 88.3], 30: ['Delhi', 28.6, 77.2], 33: ['Chhattisgarh', 21.3, 81.6], 34: ['Jharkhand', 23.3, 85.3], 35: ['Uttarakhand', 30.3, 78], 36: ['Telangana', 17.4, 78.5] };
  const road = (a, b) => { const [, y1, x1] = M[a], [, y2, x2] = M[b], f = Math.PI / 180; return a === b ? 190 : Math.round(1.27 * 6371 * Math.acos(Math.min(1, Math.sin(y1 * f) * Math.sin(y2 * f) + Math.cos(y1 * f) * Math.cos(y2 * f) * Math.cos((x1 - x2) * f))) / 10) * 10; };
  const from = [...new Set([...G.plants.map(p => p.regio), ...db.query(`SELECT DISTINCT substr("AZONE",3) z FROM "TROLZ" WHERE "ALAND"='IN'`).map(x => x.z).filter(z => M[z])])].sort(); for (const s of Object.keys(M).sort()) put(sys, 'TZONE', { LAND1: 'IN', ZONE1: 'IN' + s });
  const tz = db.select('TZONT', { LAND1: 'IN' }, { limit: 1 })[0]; if (tz) for (const s of Object.keys(M).sort()) put(sys, 'TZONT', { ...tz, ZONE1: 'IN' + s, VTEXT: M[s][0] });
  for (const h of from) for (const s of Object.keys(M).sort()) { const km = road(h, s), k = `IN${h}${s}`; put(sys, 'TVRO', { ROUTE: k, TRAZT: Math.max(1, Math.ceil(km / 380)), TDVZT: 1, SPFBK: 'IN', DISTZ: km, MEDST: 'KM', VSART: '01' }); put(sys, 'TVROT', { ...E, ROUTE: k, BEZEI: `${M[h][0]} - ${M[s][0]}`.slice(0, 40) }); for (const v of ['01', '02', '03']) put(sys, 'TROLZ', { ALAND: 'IN', AZONE: 'IN' + h, VSBED: v, TRAGR: '0001', LLAND: 'IN', LZONE: 'IN' + s, ROUTE: k }); }
  G.road = road;
  // Transfers between the plants with an order (UB), delivered by the shipping point of the plant that gives
  const all = [...G.plants.map(p => p.werks), '1010', '1020'], ub = { BSTYP: 'F', BSART: 'UB' };
  for (const a of all) { put(sys, 'T161V', { ...ub, RESWK: a, LFART: 'UL', PRREG: 'A' }); for (const b of all) if (a !== b && (G.plants.some(p => p.werks === a) || G.plants.some(p => p.werks === b))) put(sys, 'T161W', { ...ub, RESWK: a, WERKS: b }); }
}
// What areas write only with their master data is copied here
function master(sys, c) { for (const p of sys.group.plants) copy(sys, p); }
// The GSTIN of the company is there with the customers. It is state code, PAN of the company, number of the registration in the state, Z and a check digit
function registrations(sys) {
  const { db } = sys, G = sys.group, all = db.select('J_1BBRANCH', { BUKRS: '1000' }), own = all.find(b => b.ADRNR === db.one('T001', { BUKRS: '1000' }).ADRNR), mine = own?.GSTIN || ''; if (!mine) return;
  for (const b of all) { const p = G.plants.find(x => x.branch === b.BRANCH), no = b === own || !p ? mine : (s => s + gstCheck(s))(p.gst + mine.slice(2, 12) + '1Z'); if (b !== own) db.update('J_1BBRANCH', { BUKRS: '1000', BRANCH: b.BRANCH }, { GSTIN: no, STCD1: no.slice(0, 16) }); for (const x of G.plants) if (x.branch === b.BRANCH) x.gstin = no; }
}
// Names for the groups of the standard hierarchy: one node for each plant, the kinds of cost centres below it
function opening(sys) {
  registrations(sys);
  const { db } = sys, H = { SETCLASS: '0101', SUBCLASS: '1000' }, head = db.select('SETHEADER', { ...H, SETNAME: 'RP1000F' })[0], text = db.select('SETHEADERT', { ...H, SETNAME: 'RP1000F' })[0], node = db.select('SETNODE', { ...H, SETNAME: 'RP1000' })[0]; if (!head || !node) return;
  for (const p of sys.group.plants) {
    const top = `RP${p.werks}`, subs = [...new Set(CENTRES[p.kind].map(k => k[4]))].sort(); put(sys, 'SETHEADER', { ...head, SETNAME: top }); if (text) put(sys, 'SETHEADERT', { ...text, SETNAME: top, DESCRIPT: p.name }); subs.forEach((g, i) => { const n = top + g; if (text) db.update('SETHEADERT', { ...H, SETNAME: n }, { DESCRIPT: `${GROUPS[g]} ${p.town}`.slice(0, 40) }); db.delete('SETNODE', { ...H, SETNAME: 'RPSTD', SUBSETNAME: n }); put(sys, 'SETNODE', { ...node, SETNAME: top, LINEID: pad(i + 1, 10), SUBSETNAME: n, SEQNR: i + 1 }); });
    const n = Math.max(0, ...db.select('SETNODE', { ...H, SETNAME: 'RP1000' }).map(x => +x.LINEID)) + 1; put(sys, 'SETNODE', { ...node, SETNAME: 'RP1000', LINEID: pad(n, 10), SUBSETNAME: top, SEQNR: n });
  }
  const left = db.select('SETNODE', { ...H, SETNAME: 'RPSTD' }, { order: 'LINEID' }); db.delete('SETNODE', { ...H, SETNAME: 'RPSTD' }); left.forEach(({ MANDT, ...x }, i) => db.insert('SETNODE', { ...x, LINEID: pad(i + 1, 10), SEQNR: i + 1 }));
}
// Business areas begin with the fiscal year 2025, for all plants on the same morning (areas/edges/03-structure.js): factories in 1100, depots and service in 1200
const AREA_START = '20250401', area = p => p.kind === 'factory' ? '1100' : '1200';
function history(h) {
  const { sys, group: G, U, last } = h, { db } = sys; if (AREA_START < h.c.start || AREA_START > last) return; const can = (l, t) => (l || []).find(u => sys.allowed(u, t)) || U.batch;
  const by = (e, t, u, fn) => { const x = sys.staff.ctx(t, sys.staff.who(u, t, e.date), e.date, e.time); fn(x); x.flushChanges(); sys.use('T', t, x.user, e.date); };
  h.q.push(AREA_START, '002500', e => {
    by(e, 'SM30', can(U.basisTeam, 'SM30'), x => { const rows = G.plants.map(p => ({ WERKS: p.werks, SPART: '', GSBER: area(p) })); put(sys, 'T134G', ...rows); tableLog(x, 'T134G', rows, 'I'); });
    by(e, 'KS02', can(U.by.costacc, 'KS02'), x => { for (const p of G.plants) for (const k of db.select('CSKS', { KOKRS: '1000', WERKS: p.werks, DATBI: { op: '>=', v: e.date } }, { order: 'KOSTL' })) if (!k.GSBER) x.updateLogged('KOSTL', '1000' + k.KOSTL, 'CSKS', { KOKRS: '1000', KOSTL: k.KOSTL, DATBI: k.DATBI }, { GSBER: /9[05]$/.test(k.KOSTL) ? '1900' : area(p) }); });
  });
}
function verify(sys, c, assert) {
  const { db } = sys, bad = (sql, ...a) => assert.deepEqual(db.query(sql, ...a), []), list = sys.group.plants.map(p => `'${p.werks}'`).join(',');
  for (const p of sys.group.plants) { for (const k of [...p.kostl.make, ...Object.values(p.kostl).flat()]) assert.equal(db.count('CSKS', { KOSTL: k }), 1); for (const t of [['T001K', 'BWKEY'], ['T001L', 'WERKS'], ['T024W', 'WERKS'], ['TVSWZ', 'WERKS'], ['TVKWZ', 'WERKS']]) assert.ok(db.count(t[0], { [t[1]]: p.werks }), `${t[0]} has nothing for ${p.werks}`); }
  bad(`SELECT w.WERKS FROM T001W w LEFT JOIN J_1BBRANCH b ON b.MANDT=w.MANDT AND b.BUKRS='1000' AND b.BRANCH=w.J_1BBRANCH WHERE w.WERKS IN (${list}) AND b.BRANCH IS NULL`);
  bad(`SELECT KHINR FROM CSKS k WHERE WERKS IN (${list}) AND NOT EXISTS (SELECT 1 FROM SETNODE n WHERE n.MANDT=k.MANDT AND n.SETCLASS='0101' AND n.SUBSETNAME=k.KHINR)`);
}
export default { customizing, master, opening, history, verify };
