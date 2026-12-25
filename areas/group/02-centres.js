// Work centres of the new plants with capacity, shifts and cost centre, and the planned price of each hour: SETUP, MACH and LABOUR for making, MNTLAB for the fitters. Written like areas/production/master.js does it.
import { pad, addDays } from '../../core/util.js';
import { creator } from '../sales/late.js';
import { ACTIVITIES, YEARS } from '../production/settings.js';
import { LABOUR } from '../maintenance/settings.js';
import { put } from '../kit.js';
const KOKRS = '1000';
// [name, text, cost centre by its place in the list, machines at weight 1, least weight]
const FACTORY = [['SAW01', 'Band saws', 0, 3, 0], ['CUT01', 'Laser and plasma cutting', 0, 3, 0], ['CNC01', 'CNC turning cell 1', 0, 10, 0], ['CNC02', 'CNC turning cell 2', 0, 8, 0.8], ['VMC01', 'Machining centres 1', 0, 9, 0], ['VMC02', 'Machining centres 2', 0, 7, 1], ['DRL01', 'Radial drilling', 0, 6, 0], ['GRD01', 'Grinding and deburring', 0, 8, 0], ['WLD01', 'Welding booths', 1, 6, 0.8], ['ASM01', 'Pre-assembly', 1, 20, 0], ['ASM02', 'Main assembly line A', 1, 16, 0], ['ASM03', 'Main assembly line B', 1, 12, 1.2], ['TST01', 'Test benches', 2, 12, 0], ['PNT01', 'Paint shop', 2, 8, 0], ['PCK01', 'Packing', 2, 6, 0]];
const SERVICE = [['STR01', 'Stripping and cleaning', 0, 4, 0], ['REP01', 'Repair benches', 0, 10, 0], ['MCH01', 'Repair machining', 0, 3, 0], ['BAL01', 'Balancing', 0, 1, 0], ['TST01', 'Test bench', 0, 2, 0]];
const RATE = { factory: [{ SETUP: 255, MACH: 205, LABOUR: 270 }, { SETUP: 270, MACH: 60, LABOUR: 265 }, { SETUP: 300, MACH: 170, LABOUR: 300 }], service: [{ SETUP: 280, MACH: 190, LABOUR: 340 }], dc: [] };
// Wages differ from region to region
const WAGE = { 13: 1.03, '06': 0.99, 22: 1, 10: 0.97, 12: 0.92, '07': 1.05, 19: 0.98, 34: 0.94, 25: 0.93, '01': 0.95, 20: 0.93 };

// The price of an hour, planned for each year: a row with the total and the fixed part of every month
export function price(sys, kostl, lstar, year, tarif) {
  const row = { LEDNR: '00', OBJNR: `KL${KOKRS}${kostl}${lstar}`, GJAHR: year, WRTTP: '01', VERSN: '000', TARKZ: '001', PERBL: '016', VRGNG: 'RKP2' };
  for (let m = 1; m <= 12; m++) { const k = pad(m, 3); row['TKG' + k] = row['TOG' + k] = tarif; row['TKE' + k] = row['TOE' + k] = 1; } put(sys, 'COST', row);
}
function customizing(sys, c) {
  const { db } = sys, G = sys.group, r = sys.rng.fork('group/02/prices'), own = LABOUR.kostl;
  for (const [PLANR, TXT] of [['002', 'Planner assembly'], ['003', 'Planner paint + test']]) { put(sys, 'TC27', { PLANR }); put(sys, 'TC27T', { SPRAS: 'E', PLANR, TXT }); } // who plans the capacity
  for (const p of G.plants) {
    // The fitters' cost centre of a plant. Not in the list that others go through, so the normal plants are found as before
    Object.defineProperty(own, p.werks, { value: p.kostl.maint, enumerable: false, configurable: true, writable: true });
    const f = WAGE[p.regio] || 1, round = v => Math.round(v / 5) * 5; p.rates = {};
    p.kostl.make.forEach((k, i) => { const x = RATE[p.kind][i]; if (!x) return; p.rates[k] = {}; for (const l of ACTIVITIES) { const base = x[l] * f * (0.96 + r.next() * 0.08); for (const y of YEARS) { const v = round(base * (1 + 0.055 * (+y - 2024))); (p.rates[k][l] ??= {})[y] = v; price(sys, k, l, y, v); } } });
    if (p.kostl.field) for (const y of YEARS) price(sys, p.kostl.field, 'LABOUR', y, round(390 * f * (1 + 0.055 * (+y - 2024))));
    const fit = 330 * f * (0.96 + r.next() * 0.08); for (const y of YEARS) price(sys, p.kostl.maint, 'MNTLAB', y, round(fit * (1 + 0.055 * (+y - 2024))));
  }
}
function master(sys, c) {
  const { db } = sys, G = sys.group, r = sys.rng.fork('group/02/centres');
  let id = Math.max(10000000, +(db.query(`SELECT MAX("OBJID") m FROM "CRHD" WHERE "OBJTY"='A'`)[0].m || 0)) + 100; id = Math.ceil(id / 100) * 100;
  const kapMax = +(db.query('SELECT MAX("KAPID") m FROM "KAKO"')[0].m || 0); let kapid = Math.max(kapMax, 15000000) + 100;
  for (const p of G.plants) {
    p.centres = []; const list = p.kind === 'factory' ? FACTORY : p.kind === 'service' ? SERVICE : [];
    for (const [arbpl, text, at, n, least] of list) {
      if (p.weight < least) continue; const kostl = p.kostl.make[at], OBJID = pad(++id, 8), KAPID = pad(++kapid, 8), on = addDays(p.since, r.int(10, 160)), by = creator(c, r, on, 'planner'), count = Math.max(1, Math.round(n * Math.max(0.5, p.weight) * 0.45 * (0.9 + r.next() * 0.2))), grad = r.pick([75, 80, 80, 85, 85, 90]), person = '00' + (at + 1);
      put(sys, 'CRHD', { OBJTY: 'A', OBJID, BEGDA: on, ENDDA: '99991231', AEDAT_GRND: on, AENAM_GRND: by, ARBPL: arbpl, WERKS: p.werks, VERWE: '0001', PLANV: '009', STAND: arbpl.slice(0, 3), VERAN: person, VGWTS: 'SAP1', STEUS: 'PP01', PAR01: 'SAP_01', PAR02: 'SAP_02', PAR03: 'SAP_03', VGE01: 'MIN', VGE02: 'MIN', VGE03: 'MIN', KAPID, XKOST: 'X', XTERM: 'X', FORT1: 'SAP001', FORT2: 'SAP002' });
      put(sys, 'CRTX', { OBJTY: 'A', OBJID, SPRAS: 'E', KTEXT: text, KTEXT_UP: text.toUpperCase(), AEDAT_TEXT: on, AENAM_TEXT: by });
      ACTIVITIES.forEach((l, i) => put(sys, 'CRCO', { OBJTY: 'A', OBJID, LASET: 'SAP1', ENDDA: '99991231', LANUM: i + 1, BEGDA: on, AEDAT_KOST: on, AENAM_KOST: by, KOKRS, KOSTL: kostl, LSTAR: l, FORML: 'SAP00' + (i + 5), LEINH: 'STD' }));
      put(sys, 'CRCA', { OBJTY: 'A', OBJID, CANUM: 1, BEGDA: on, ENDDA: '99991231', KAPID, FORK1: 'SAP001', FORK2: 'SAP002', AEDAT_KAPA: on, AENAM_KAPA: by });
      const early = p.kind === 'service', shifts = early ? [[1, 32400, 64800]] : [[1, 21600, 50400], [2, 50400, 79200]];
      put(sys, 'KAKO', { KAPID, NAME: arbpl, WERKS: p.werks, KAPAR: '001', MEINS: 'STD', BEGZT: shifts[0][1], ENDZT: shifts.at(-1)[2], PAUSE: early ? 1800 : 3600, NGRAD: grad, AZNOR: count, AZMAX: count, PLANR: person, KAPAVO: 'X', KAPLPL: 'X', VERSA: 1, UEBERLAST: 10 }); put(sys, 'KAKT', { KAPID, SPRAS: 'E', KTEXT: text }); put(sys, 'KAZY', { KAPID, VERSN: '01', DATUB: '99991231', ANZHL: count, ANZSH: shifts.length, ANZTG: 7, NGRAD: grad, FABTG: '1' });
      for (let d = 1; d <= 6; d++) for (const [s, a, b] of shifts) { const t = Math.round((b - a - 1800) * grad / 100); put(sys, 'KAPA', { KAPID, VERSN: '01', DATUB: '99991231', TAGNR: d, SCHNR: s, ANZHL: count, BEGZT: a, ENDZT: b, PAUSE: 1800, EINZT: t, KAPAZ: t * count, NGRAD: grad, FABTG: '1', WOTAG: d }); }
      p.centres.push({ arbid: OBJID, arbpl, kostl, lstar: /^(SAW|CUT|CNC|VMC|DRL|MCH|BAL)/.test(arbpl) ? 'MACH' : 'LABOUR', lstars: ACTIVITIES, text, count });
    }

  }
}
function verify(sys, c, assert) { const { db } = sys; for (const p of sys.group.plants) for (const x of p.centres) { assert.equal(db.count('CRHD', { OBJID: x.arbid, WERKS: p.werks, OBJTY: 'A' }), 1); assert.ok(db.one('COST', { LEDNR: '00', OBJNR: `KL1000${x.kostl}${x.lstar}`, GJAHR: '2025', WRTTP: '01', VERSN: '000' }), `no price for ${x.kostl} ${x.lstar}`); } }
export default { customizing, master, verify };
