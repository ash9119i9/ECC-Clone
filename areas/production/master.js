// Master data of the factory: parts we make ourselves, bills of material, routings, work centres, production versions, and standard prices from a real cost estimate.
import { r2, r3, pad, addDays, daysBetween, fiscal, sum } from '../../core/util.js';
import { Ctx } from '../../core/system.js';
import { PLANT, COST_CENTRE, KOKRS, ACTIVITIES } from './settings.js';
import { estimate, saveEstimate, setPrice, takeOver, transferred, receivers } from './costing.js';
import { productRange, SERIES } from './range.js';
import { variants } from './variants.js';
import { complete } from './configure.js';

const KEY = n => pad(n, 8), OPEN = 99999999;
// What each machine is made of: the castings (housing, moving part, cover, shaft, support) and the three units they go into.
const NAMES = {
  pump: { parts: ['Volute casing', 'Impeller', 'Back plate', 'Shaft blank', 'Bearing bracket'], units: ['Hydraulic unit', 'Bearing unit', 'Motor unit'], guard: 'Coupling guard', unit: 'PF' },
  valve: { parts: ['Valve body', 'Gate disc', 'Bonnet', 'Stem blank', 'Yoke'], units: ['Body unit', 'Stem unit', 'Actuator unit'], guard: 'Actuator cover', unit: 'VF' },
  motor: { parts: ['Stator frame', 'Fan hub', 'End shield', 'Rotor shaft', 'Terminal box'], units: ['Frame unit', 'Rotor bearing unit', 'Stator unit'], guard: 'Fan guard', unit: 'MF' },
  gear: { parts: ['Gear case', 'Gear blank', 'Cover plate', 'Pinion shaft', 'Bearing cap'], units: ['Gear train', 'Input shaft unit', 'Drive motor unit'], guard: 'Coupling guard', unit: 'GF' },
  compressor: { parts: ['Cylinder block', 'Piston blank', 'Valve plate', 'Crankcase', 'Flywheel'], units: ['Cylinder unit', 'Crank unit', 'Motor unit'], guard: 'Belt guard', unit: 'CF' },
  fan: { parts: ['Canopy', 'Blade casting', 'Down rod end', 'Fan hub', 'Motor bracket'], units: ['Impeller unit', 'Hub unit', 'Motor unit'], guard: 'Inlet guard', unit: 'FF' },
  boiler: { parts: ['Header casting', 'Burner body', 'Manhole cover', 'Flange blank', 'Grate bar'], units: ['Header unit', 'Grate unit', 'Burner motor unit'], guard: 'Burner cover', unit: 'BF' },
};
// Who could have created something on a day: people of that job who were already there. (setup/users.js cannot be imported here, it imports the areas.)
const since = new Map();
function creator(sys, r, date, job) { const by = sys.users.by[job], from = id => { if (!since.has(id)) since.set(id, sys.db.one('USR02', { BNAME: id }).ERDAT); return since.get(id); }, now = by.filter(id => from(id) <= date); return r.pick(now.length ? now : [by.toSorted((a, b) => from(a) < from(b) ? -1 : 1)[0]]); }
/* Number and creation date of a material, for the day it is wanted. Numbers rise with the dates: each number after base stands for one week, a week that is taken gives the next free one. */
export function numbered(db, base, nr, wish) {
  const first = '20140106', days = Math.max(0, daysBetween(first, wish)); let n = Math.floor(days / 7); while (db.count('MARA', { MATNR: pad(base + n, 18) })) n++;
  const k = { OBJECT: 'MATERIALNR', NRRANGENR: nr }; if (Number(db.one('NRIV', k).NRLEVEL) < base + n) db.update('NRIV', k, { NRLEVEL: pad(base + n, 20) }); return { matnr: pad(base + n, 18), erdat: addDays(first, n * 7 + days % 5) };
}
/* The history before December 2024 is only what master data shows. Everything is made bottom up:
   blanks (level 3) from bars and sheets, machined parts (level 2) from castings and blanks, assemblies (level 1), then finished products. */
export function master(sys, c) {
  const { db } = sys, m = sys.master; let r = sys.rng.fork('production master'); const eve = addDays(c.start, -1), truth = [], P = m.production = { truth, products: [], semi: [], phantoms: [], bulk: [], centres: [], old: [], seedChanges: [] };
  const at1010 = m.materials.filter(x => x.werks.includes(PLANT)), ready = x => !x.from || x.from < '20240901', since = new Map(m.vendors.filter(v => !v.avoid).map(v => [v.lifnr, v.from || ''])), sold = new Set(m.sources.filter(s => s.werks === PLANT && s.esokz === '0' && (s.from || '') < '20241201' && since.has(s.lifnr) && since.get(s.lifnr) < '20241201').map(s => s.matnr));
  const raw = Object.fromEntries(['01001', '01002', '01003', '01004', '01005'].map(k => [k, at1010.filter(x => x.type === 'ROH' && x.matkl === k && ready(x) && sold.has(x.matnr))])), pack = at1010.filter(x => x.type === 'VERP' && ready(x) && sold.has(x.matnr)), bolts = at1010.filter(x => x.type === 'ERSA' && x.matkl === '02005' && ready(x)); // screws; cutting tools are no parts
  P.late = at1010.filter(x => x.type === 'ROH' && !ready(x) && sold.has(x.matnr)); P.bulk = bolts.map(x => x.matnr);
  // Takes the parts of a list in turn, so that every raw material is used somewhere.
  const turn = list => { const a = r.shuffle(list); let i = 0; return () => a[i++ % a.length]; };
  const bar = turn(raw['01001']), sheet = turn(raw['01002']), wire = turn(raw['01004']), carton = turn(pack.filter(x => x.matkl === '03001')), crate = turn(pack.filter(x => x.matkl === '03002')), film = turn(pack.filter(x => x.matkl === '03003')), bolt = turn(bolts);
  const day = (a, b) => addDays(`${r.int(a, b)}0101`, r.int(0, 360)), person = (d, job = 'master') => creator(sys, r, d, job);
  const changes = []; // change documents of what was created, written together at the end

  // ---- work centres
  const wc = {}; let objid = 10000000;
  const centre = (arbpl, text, kostl, { dead, count = 1, person = '001' } = {}) => {
    const id = String(++objid), on = dead ? `2016${pad(r.int(1, 12), 2)}15` : '20140512', by = creator(sys, r, on, 'planner'), kap = String(objid + 5000000); wc[arbpl] = { id, kostl, arbpl, text, count }; P.centres.push({ arbpl, id, text, dead: !!dead });
    db.insert('CRHD', { OBJTY: 'A', OBJID: id, BEGDA: on, ENDDA: '99991231', AEDAT_GRND: on, AENAM_GRND: by, ARBPL: arbpl, WERKS: PLANT, VERWE: '0001', PLANV: '009', STAND: arbpl.slice(0, 4), VERAN: person, VGWTS: 'SAP1', STEUS: 'PP01', PAR01: 'SAP_01', PAR02: 'SAP_02', PAR03: 'SAP_03', VGE01: 'MIN', VGE02: 'MIN', VGE03: 'MIN', KAPID: kap, XKOST: 'X', XTERM: 'X', FORT1: 'SAP001', FORT2: 'SAP002', MATYP: '' });
    db.insert('CRTX', { OBJTY: 'A', OBJID: id, SPRAS: 'E', KTEXT: text, KTEXT_UP: text.toUpperCase(), AEDAT_TEXT: on, AENAM_TEXT: by });
    ACTIVITIES.forEach((l, i) => db.insert('CRCO', { OBJTY: 'A', OBJID: id, LASET: 'SAP1', ENDDA: '99991231', LANUM: i + 1, BEGDA: on, AEDAT_KOST: on, AENAM_KOST: by, KOKRS, KOSTL: kostl, LSTAR: l, FORML: 'SAP00' + (i + 5), ACTXY: '', LEINH: 'STD' }));
    db.insert('CRCA', { OBJTY: 'A', OBJID: id, CANUM: 1, BEGDA: on, ENDDA: '99991231', KAPID: kap, FORK1: 'SAP001', FORK2: 'SAP002', AEDAT_KAPA: on, AENAM_KAPA: by });
    db.insert('KAKO', { KAPID: kap, NAME: arbpl, WERKS: PLANT, KAPAR: '001', MEINS: 'STD', BEGZT: 21600, ENDZT: 79200, PAUSE: 3600, NGRAD: r.pick([80, 85, 85, 90]), AZNOR: count, AZMAX: count, PLANR: person, KAPAVO: 'X', KAPLPL: 'X', VERSA: 1, UEBERLAST: 10 }); // two shifts, 06:00 to 22:00
    db.insert('KAKT', { KAPID: kap, SPRAS: 'E', KTEXT: text }); const grad = db.one('KAKO', { KAPID: kap }).NGRAD; db.insert('KAZY', { KAPID: kap, VERSN: '01', DATUB: '99991231', ANZHL: count, ANZSH: 2, ANZTG: 7, NGRAD: grad, FABTG: '1' });
    for (let d = 1; d <= 6; d++) for (const [n, from, to] of [[1, 21600, 50400], [2, 50400, 79200]]) db.insert('KAPA', { KAPID: kap, VERSN: '01', DATUB: '99991231', TAGNR: d, SCHNR: n, ANZHL: count, BEGZT: from, ENDZT: to, PAUSE: 1800, EINZT: Math.round((to - from - 1800) * grad / 100), KAPAZ: Math.round((to - from - 1800) * grad / 100) * count, NGRAD: grad, FABTG: '1', WOTAG: d }); // Monday to Saturday
  };
  const { machine, assembly, paint, quality } = COST_CENTRE;
  // count: machines or places that work side by side
  centre('SAW-01', 'Band saws', machine, { count: 3 }); centre('LASER-01', 'Laser cutting', machine, { count: 5 }); centre('LATHE-01', 'CNC turning cell 1', machine, { count: 16 }); centre('LATHE-02', 'CNC turning cell 2', machine, { count: 15 }); centre('MILL-01', 'Machining centres 1', machine, { count: 12 }); centre('MILL-02', 'Machining centres 2', machine, { count: 10 }); centre('DRILL-01', 'Radial drilling', machine, { count: 11 }); centre('GRIND-01', 'Grinding and deburring', machine, { count: 14 });
  centre('WIND-01', 'Winding and impregnation', assembly, { count: 22 }); centre('ASSY-01', 'Pre-assembly', assembly, { count: 36 }); centre('ASSY-02', 'Main assembly line A', assembly, { count: 23 }); centre('ASSY-03', 'Main assembly line B', assembly, { count: 16 }); centre('TEST-01', 'Test benches', paint, { count: 21 }); centre('PAINT-01', 'Paint shop', paint, { count: 15 }); centre('PACK-01', 'Packing', paint, { count: 10 });
  for (const [a, t, k] of r.shuffle([['PLANER01', 'Planing machine', machine], ['SHOT-01', 'Shot blasting', machine], ['WELD-02', 'Welding booth 2', assembly], ['TEST-09', 'Old test bench', paint], ['LATHE-09', 'Conventional lathe', machine], ['KEYSLOT1', 'Key slotting machine', machine], ['WIND-09', 'Hand winding table', assembly], ['PAINT-09', 'Small spray booth', paint], ['BALANCE1', 'Balancing stand, old', assembly]]).slice(0, r.int(6, 8))) centre(a, t, k, { dead: true });

  // ---- a new material, written like setup/master.js does it
  function material({ type, txt, werks = [PLANT], dispo, lead, weight, wish = day(2014, 2023), sobsl = '', mrp = {} }) {
    const { matnr, erdat } = numbered(db, 70001000, '04', wish), fert = type === 'FERT', by = person(erdat), pstat = fert ? 'KVEDLB' : 'KEDLB', matkl = fert ? '07001' : '07002', per = fiscal(eve), net = r3(weight), gross = r3(net * 1.04), x = { matnr, type, txt, bklas: fert ? '7920' : '7900', werks, lgort: fert ? '0002' : '0001', meins: 'EA', price: 0, vprsv: 'S', matkl, lot: 1, ekgrp: '', from: erdat };
    db.insert('MARA', { MATNR: matnr, ERSDA: erdat, ERNAM: by, VPSTA: pstat, PSTAT: pstat, MTART: type, MBRSH: 'M', MATKL: matkl, MEINS: 'EA', BRGEW: gross, NTGEW: net, GEWEI: 'KG', MTPOS_MARA: fert ? 'NORM' : '', SPART: fert ? '00' : '' });
    db.insert('MAKT', { MATNR: matnr, SPRAS: 'E', MAKTX: txt, MAKTG: txt.toUpperCase() }); db.insert('MARM', { MATNR: matnr, MEINH: 'EA', UMREZ: 1, UMREN: 1, BRGEW: gross, GEWEI: 'KG' });
    for (const w of werks) {
      db.insert('MARC', { MATNR: matnr, WERKS: w, PSTAT: pstat, DISMM: 'PD', DISPO: dispo, DISLS: 'EX', BESKZ: 'E', SOBSL: sobsl, DZEIT: lead, STEUC: fert ? db.one('MARC', { MATNR: P.products[0].x.matnr, WERKS: PLANT }).STEUC : '', PRCTR: w === '2010' ? 'PC2000' : 'PC1000', MTVFP: '02', MAABC: r.pick(['A', 'B', 'B', 'C', 'C']), PERKZ: 'M', FHORI: '000', SBDKZ: '2', LFGJA: per.gjahr, LFMON: per.monat, ...mrp });
      db.insert('MARD', { MATNR: matnr, WERKS: w, LGORT: x.lgort, PSTAT: 'L', ERSDA: erdat, LFGJA: per.gjahr, LFMON: per.monat, LGPBE: r.chance(0.4) ? `${r.pick(['H', 'J', 'K'])}-${pad(r.int(1, 24), 2)}-${r.int(1, 6)}` : '' });
      db.insert('MBEW', { MATNR: matnr, BWKEY: w, BWTAR: '', VPRSV: 'S', PEINH: 1, BKLAS: x.bklas, LFGJA: per.gjahr, LFMON: per.monat, PSTAT: 'B', LAEPR: '20240401', EKALR: 'X', HKMAT: 'X' });
    }
    changes.push({ date: erdat, user: by, cls: 'MATERIAL', id: matnr, tcode: 'MM01', tab: 'MARA', key: matnr }); return x;
  }

  // A part that is bought for production. It gets a supplier who sells such things already, with info record and price.
  const near = m.sources.filter(s => s.werks === PLANT && s.esokz === '0' && since.has(s.lifnr) && since.get(s.lifnr) < '20240101' && m.vendors.find(v => v.lifnr === s.lifnr).group === 'ZDOM' && m.materials.find(x => x.matnr === s.matnr)?.matkl === '02001'), sellers = [...new Set(near.map(s => s.lifnr))].sort(), any = m.sources.find(s => s.werks === PLANT && s.esokz === '0' && since.get(s.lifnr) < '20240101').lifnr;
  const level = (OBJECT, NRRANGENR = '01') => { const k = { OBJECT, NRRANGENR }, n = pad(Number(db.one('NRIV', k).NRLEVEL) + 1, 10); db.update('NRIV', k, { NRLEVEL: pad(n, 20) }); return n; };
  function purchased({ txt, price, kg, on: wish, bin, matkl = '02001', sellers, days = 14, mrp = {}, lot = 100, steuc = '8482' }) {
    const { matnr, erdat: on } = numbered(db, 10001000, '01', wish), by = person(on), cost = typeof price === 'function' ? price() : price, per = fiscal(eve), x = { matnr, type: 'ROH', txt, bklas: '3000', werks: [PLANT], lgort: '0001', meins: 'EA', price: cost, vprsv: 'V', matkl, lot, ekgrp: '001', from: on };
    db.insert('MARA', { MATNR: matnr, ERSDA: on, ERNAM: by, VPSTA: 'KEDLB', PSTAT: 'KEDLB', MTART: 'ROH', MBRSH: 'M', MATKL: matkl, MEINS: 'EA', BRGEW: r3(kg * 1.04), NTGEW: kg, GEWEI: 'KG' }); db.insert('MAKT', { MATNR: matnr, SPRAS: 'E', MAKTX: txt, MAKTG: txt.toUpperCase() }); db.insert('MARM', { MATNR: matnr, MEINH: 'EA', UMREZ: 1, UMREN: 1, BRGEW: r3(kg * 1.04), GEWEI: 'KG' });
    db.insert('MARC', { MATNR: matnr, WERKS: PLANT, PSTAT: 'KEDLB', EKGRP: '001', DISMM: 'PD', DISPO: '002', DISLS: 'M2', PLIFZ: days, WEBAZ: 1, BESKZ: 'F', STEUC: steuc, PRCTR: 'PC1000', MTVFP: '02', LGPRO: '0001', LGFSB: '0001', MAABC: 'B', PERKZ: 'M', FHORI: '000', SBDKZ: '2', LFGJA: per.gjahr, LFMON: per.monat, ...mrp }); db.insert('MARD', { MATNR: matnr, WERKS: PLANT, LGORT: '0001', PSTAT: 'L', ERSDA: on, LFGJA: per.gjahr, LFMON: per.monat, LGPBE: bin });
    db.insert('MBEW', { MATNR: matnr, BWKEY: PLANT, BWTAR: '', VPRSV: 'V', VERPR: cost, PEINH: 1, BKLAS: '3000', LFGJA: per.gjahr, LFMON: per.monat, PSTAT: 'B' }); changes.push({ date: on, user: by, cls: 'MATERIAL', id: matnr, tcode: 'MM01', tab: 'MARA', key: matnr }); m.materials.push(x);
    for (const lifnr of new Set(sellers)) {
      const from = day(2017, 2022), ern = person(from, 'buyer'), like = m.sources.find(s => s.lifnr === lifnr && s.werks === PLANT && s.esokz === '0'), infnr = level('INFOSATZ'), knumh = level('KONH'), netpr = r2(cost * r.int(95, 106) / 100), k = { KVEWE: 'A', KAPPL: 'M', KSCHL: 'PB00' };
      db.insert('EINA', { INFNR: infnr, MATNR: matnr, MATKL: matkl, LIFNR: lifnr, ERDAT: from, ERNAM: ern, MEINS: 'EA', UMREZ: 1, UMREN: 1, LMEIN: 'EA', URZLA: 'IN', MAHN1: 5, MAHN2: 10, MAHN3: 15 }); db.insert('EINE', { INFNR: infnr, EKORG: '1000', ESOKZ: '0', WERKS: PLANT, ERDAT: from, ERNAM: ern, EKGRP: '001', WAERS: 'INR', NORBM: lot, APLFZ: days, UEBTO: c.rules.overDelivery, NETPR: netpr, PEINH: 1, BPRME: 'EA', BPUMZ: 1, BPUMN: 1, EFFPR: netpr, PRDAT: '99991231', WEBRE: like.webre, MWSKZ: like.mwskz, MTXNO: 'X' });
      db.insert('A017', { KAPPL: 'M', KSCHL: 'PB00', LIFNR: lifnr, MATNR: matnr, EKORG: '1000', WERKS: PLANT, ESOKZ: '0', DATBI: '99991231', DATAB: from, KNUMH: knumh }); db.insert('KONH', { KNUMH: knumh, ERNAM: ern, ERDAT: from, ...k, KOTABNR: 17, VAKEY: lifnr + matnr + '1000' + PLANT + '0', DATAB: from, DATBI: '99991231' }); db.insert('KONP', { KNUMH: knumh, KOPOS: 1, KAPPL: 'M', KSCHL: 'PB00', STFKZ: 'A', KRECH: 'C', KBETR: netpr, KONWA: 'INR', KPEIN: 1, KMEIN: 'EA', KUMZA: 1, KUMNE: 1, MEINS: 'EA' });
      m.sources.push({ lifnr, matnr, werks: PLANT, netpr, peinh: 1, waers: 'INR', plifz: days, esokz: '0', infnr, mwskz: like.mwskz, uebto: c.rules.overDelivery, webre: like.webre, from });
    } return x;
  }
  const bought = () => ['04', '05', '06', '08', '10', '12', '14', '16'].map((size, i) => purchased({ txt: `Ball bearing 63${size} C3 production`, on: day(2014, 2016), price: () => r2([145, 175, 240, 420, 690, 1180, 1750, 2480][i] * r.int(92, 110) / 100), kg: [0.14, 0.23, 0.35, 0.63, 1.08, 1.71, 2.52, 3.64][i], bin: `B-02-${i + 1}`, sellers: [sellers.length ? sellers[i % sellers.length] : any, ...(sellers.length > 1 && i % 3 === 0 ? [sellers[(i + 1) % sellers.length]] : [])] }));

  // ---- bill of material and routing of one material
  let stlnr = 0, plnnr = 50000000; const nodes = new Map(); // next item number of a BOM
  /* items: { x (material) or matnr, menge, base (quantity for this many pieces, 1), postp, ausch, bulk, op, sort } */
  function bom(x, items, { from = x.from, status = '01', alt = 1, stlnr: nr, text = '', lot = [0, 0], flash } = {}) {
    const by = person(from, 'planner'), fresh = !nr; nr ||= KEY(++stlnr); if (from < '20140401') from = '20140401';
    if (fresh) { db.insert('STZU', { STLTY: 'M', STLNR: nr, STLAN: '1', ALTST: '', WRKAN: PLANT, STLDT: from, ZTEXT: x.txt.slice(0, 40) }); nodes.set(nr, 0); }
    const al = pad(alt, 2); db.insert('MAST', { MATNR: x.matnr, WERKS: PLANT, STLAN: '1', STLNR: nr, STLAL: al, LOSVN: lot[0], LOSBS: lot[1], ANDAT: from, ANNAM: by }); if (alt === 2) db.update('STZU', { STLTY: 'M', STLNR: nr }, { ALTST: 'X' });
    db.insert('STKO', { STLTY: 'M', STLNR: nr, STLAL: al, STKOZ: alt, DATUV: from, ANDAT: from, ANNAM: by, BMEIN: 'EA', BMENG: 1, STKTX: text || x.txt.slice(0, 40), STLST: status, WRKAN: PLANT });
    items.forEach((it, i) => item(nr, al, it, (i + 1) * 10, from, by, it.more)); if (fresh) changes.push({ date: from, user: by, cls: 'STUE', id: 'M' + nr, tcode: 'CS01', tab: 'STKO', key: 'M' + nr + al + KEY(alt) });
    return nr;
  }
  function item(nr, al, it, pos, from, by, more = {}) {
    if (it.node) { db.insert('STAS', { STLTY: 'M', STLNR: nr, STLAL: al, STLKN: it.node, STASZ: 1, DATUV: from, ANDAT: from, ANNAM: by }); return it; } // an alternative may use the same item
    const n = nodes.get(nr) + 1; nodes.set(nr, n); it.node = n; const t = it.x.type;
    db.insert('STPO', { STLTY: 'M', STLNR: nr, STLKN: n, STPOZ: n, DATUV: from, ANDAT: from, ANNAM: by, IDNRK: it.x.matnr, POSTP: 'L', POSNR: pad(pos, 4), MEINS: it.x.meins, MENGE: it.menge, AUSCH: it.ausch || 0, SCHGT: it.bulk ? 'X' : '', SANFE: 'X', SANKA: it.bulk ? '' : 'X', STKKZ: t === 'HALB' ? 'X' : '', POTX1: it.text || '', LGORT: '', ...more });
    db.insert('STAS', { STLTY: 'M', STLNR: nr, STLAL: al, STLKN: n, STASZ: n, DATUV: from, ANDAT: from, ANNAM: by, AENNR: more.AENNR || '' }); return it;
  }
  // ops: [centre, text, set-up minutes, machine minutes per piece, labour minutes per piece, control key]
  function routing(x, ops, { alt = 1, plnnr: nr, bomNr, items = [], text, inspect } = {}) {
    const from = x.from < '20140501' ? '20140501' : x.from, by = person(from, 'planner'), fresh = !nr; nr ||= String(++plnnr); const al = pad(alt, 2), T = { PLNTY: 'N', PLNNR: nr }, who = { DATUV: from, ANDAT: from, ANNAM: by };
    db.insert('PLKO', { ...T, PLNAL: al, ZAEHL: alt, ...who, VERWE: '1', WERKS: PLANT, STATU: '4', PLNME: 'EA', LOSVN: 0, LOSBS: OPEN, VAGRP: x.type === 'FERT' ? '001' : '002', KTEXT: (text || x.txt).slice(0, 40) });
    db.insert('MAPL', { MATNR: x.matnr, WERKS: PLANT, ...T, PLNAL: al, ZKRIZ: alt, ZAEHL: alt, ...who });
    const nodesOf = ops.map(([w, t, setup, mach, lab, key = 'PP01', more], i) => {
      const kn = (alt - 1) * 100 + i + 1; db.insert('PLAS', { ...T, PLNAL: al, PLNFL: '000000', PLNKN: kn, ZAEHL: kn, ...who });
      db.insert('PLPO', { ...T, PLNKN: kn, ZAEHL: kn, ...who, VORNR: pad((i + 1) * 10, 4), STEUS: key, ARBID: wc[w].id, OBJTY: 'A', WERKS: PLANT, LTXA1: t, MEINH: 'EA', UMREN: 1, UMREZ: 1, BMSCH: 1, LAR01: 'SETUP', VGE01: 'MIN', VGW01: setup, LAR02: 'MACH', VGE02: 'MIN', VGW02: mach, LAR03: 'LABOUR', VGE03: 'MIN', VGW03: lab, LOANZ: 1, ANZZL: 1, SPMUS: 'X', SPLIM: w === 'ASSY-01' ? 2 : Math.ceil(wc[w].count / 3), CKSELKZ: 'X', ...more }); return kn;
    });
    items.filter(it => it.op !== undefined && it.node).forEach((it, i) => db.insert('PLMZ', { ...T, ZUONR: (alt - 1) * 100 + i + 1, ZAEHL: 1, ...who, PLNAL: al, PLNFL: '000000', PLNKN: nodesOf[Math.min(it.op, nodesOf.length - 1)], STLTY: 'M', STLNR: bomNr, STLAL: '01', STLKN: it.node, WERK_STL: PLANT, IMENG: it.menge, IMEIN: it.x.meins }));
    if (inspect) inspect.forEach(([t, unit, target, tol], i) => db.insert('PLMK', { ...T, PLNKN: nodesOf[inspect.op ?? nodesOf.length - 1], KZEINSTELL: '', MERKNR: (i + 1) * 10, ZAEHL: 1, GUELTIGAB: from, ERSTELLER: by, ERSTELLDAT: from, KURZTEXT: t, MASSEINHSW: unit, STELLEN: 2, ...(target !== undefined ? { SOLLWERT: target, TOLERANZOB: r3(target + tol), TOLERANZUN: r3(target - tol), KATALGART1: '' } : { KATALGART1: '1', KATAB1: 'X' }), PRUEFEINH: 1 }));
    if (fresh) changes.push({ date: from, user: by, cls: 'PLAN', id: 'N' + nr, tcode: 'CA01', tab: 'PLKO', key: 'N' + nr + al + KEY(alt) }); return nr;
  }
  const version = (x, verid, alt, plnnr, lot = [0, OPEN], text = 'Standard version', alnal = '01') => db.insert('MKAL', { MATNR: x.matnr, WERKS: PLANT, VERID: verid, BDATU: '99991231', ADATU: x.from < '20140501' ? '20140501' : x.from, STLAL: pad(alt, 2), STLAN: '1', PLNTY: 'N', PLNNR: plnnr, ALNAL: alnal, BESKZ: 'E', BSTMI: lot[0], BSTMA: lot[1], TEXT1: text, PRFG_F: '1', PRFG_R: '1', PRFG_S: '1', PRDAT: '20240401', ALORT: x.lgort });
  const kg = (x, value, lo, hi) => Math.max(lo, Math.min(hi, Math.round(value / x.price * 10) / 10));

  // ---- the parts, from the lowest level up. cost is only a rough guide here, the estimate comes later.
  // Every product takes one unit of each kind in its own size: hydraulics, bearings and motor in a pump, the same three in other machines.
  const range = productRange(c.product), byText = new Map(range.map(x => [x.txt, x])), N = NAMES[c.product], names = new Set(m.materials.map(x => x.txt)), F = [0, 1, 2, 3];
  P.products = at1010.filter(x => x.type === 'FERT').map(x => ({ x, old: true, m: byText.get(x.txt) }));
  const model = () => `${r.pick(['A', 'B', 'C', 'D'])}-${r.int(11, 98)}0`, unique = f => { let t = f().slice(0, 40), n = 1; while (names.has(t)) { const u = f().slice(0, 40); t = u === t || names.has(u) ? `${u.slice(0, 37)} ${++n}` : u; } names.add(t); return t; };
  const make = (level, x, items, ops, more = {}) => { const s = { x, level, items, cost: sum(items, i => i.bulk ? 0 : i.menge * i.x.price * (1 + (i.ausch || 0) / 100)) * 1.03 + sum(ops, o => o[3] * 11 + o[4] * 9), ...more }; s.x.price = s.cost; s.nr = bom(x, items); s.plnnr = ops.length ? routing(x, ops, { bomNr: s.nr, items, inspect: more.inspect }) : ''; if (s.plnnr) version(x, '0001', 1, s.plnnr); s.ops = ops; return s; };
  const mrp = (disls, days, round = 1, max = 0) => ({ DISLS: disls, BSTRF: round, BSTMA: max, SHFLG: '2', EISBE: 0, SHZET: days });
  const mass = new Map(), kgOf = x => { if (x.meins === 'KG') return 1; if (!mass.has(x.matnr)) mass.set(x.matnr, db.one('MARA', { MATNR: x.matnr }).NTGEW); return mass.get(x.matnr); }, weigh = items => Math.max(0.05, r3(sum(items.filter(i => i.x.type !== 'VERP'), i => i.menge * kgOf(i.x)) * 0.96)), at = (list, rank) => list[Math.min(list.length - 1, Math.floor(rank * list.length))], uniq = items => { const same = new Map(); for (const i of items) { const k = i.x.matnr; if (same.has(k)) same.get(k).menge = r3(same.get(k).menge + i.menge); else same.set(k, i); } return [...same.values()]; };
  // Times grow with the size: a rank from 0 (small) to 1 (large). ops: [centre, text, set-up, machine and labour minutes for a middle size]
  const timed = (rank, ops) => ops.map(([w, t, setup, mach, lab]) => { const f = (0.96 + 2.4 * rank) * r.int(92, 108) / 100; return [w, t, setup, r3(Math.round(mach * f * 10) / 10), r3(Math.round(lab * f * 10) / 10)]; }), lathe = () => r.pick(['LATHE-01', 'LATHE-01', 'LATHE-02']), mill = () => r.pick(['MILL-01', 'MILL-02']);
  const semi = (level, txt, rank, items, ops, set, more) => { const list = uniq(items); return make(level, material({ type: 'HALB', txt: unique(() => txt), weight: weigh(list), ...set }), list, timed(rank, ops), { rank, ...more }); };
  // Seals by kind and size
  const width = x => +(x.txt.match(/\d+/)?.[0] || 0), sealOf = kind => { const l = raw['01005'].filter(x => x.txt.startsWith(kind)); return (l.length ? l : raw['01005']).toSorted((a, b) => width(a) - width(b) || (a.matnr < b.matnr ? -1 : 1)); }, seals = Object.fromEntries(['O-ring', 'Oil seal', 'Gasket', 'Mechanical seal', 'Rubber bush'].map(k => [k, sealOf(k)]));
  const other = x => { const kind = /^(\D+?) \d/.exec(x.txt)?.[1], l = at1010.filter(y => y !== x && y.type === x.type && y.matkl === x.matkl && ready(y) && sold.has(y.matnr)), near = l.filter(y => kind && y.txt.startsWith(kind)); return r.pick(near.length ? near : l); };
  const bearings = raw['02001'] = bought();

  // Blanks: one bar or sheet, sawn or cut
  const cut = { dispo: '005', lead: 4, mrp: { ...mrp('W2', 8), FEVOR: '003', RGEKZ: '1', LGPRO: '0001', LGFSB: '0001' } }, blank = (txt, rank, s, n, bar) => semi(3, txt, rank, [{ x: s, menge: n, ausch: r.pick([2, 3, 4]) }], [[bar ? 'SAW-01' : 'LASER-01', bar ? 'Saw to length' : 'Cut contour', r.int(20, 35), 4.5, 4], ...(r.chance(0.5) ? [['GRIND-01', 'Deburr', 10, 1.5, 2]] : [])], cut), S = [0, 1, 2, 3, 4, 5, 6, 7], up = (lo, hi, k) => Math.round(lo * (hi / lo) ** (k / 7) * 10) / 10;
  const thick = x => +(x.txt.match(/ ([\d.]+) mm/)?.[1] || 0), size = l => l.toSorted((a, b) => thick(a) - thick(b) || (a.matnr < b.matnr ? -1 : 1)), some = (l, f) => { const s = l.filter(f); return s.length > 1 ? s : l; }, round = size(some(raw['01001'], x => thick(x) >= 20 && thick(x) <= 90)), thin = turn(some(raw['01002'], x => thick(x) <= 2)), strong = turn(some(raw['01002'], x => thick(x) >= 5)), light = turn(some(raw['01002'], x => thick(x) <= 3));
  const rods = S.map(k => at(round, (k + 0.5) / 8)), rotors = S.map(k => blank(`Rotor shaft blank ${N.unit}-${k + 1}`, k / 7, rods[k], up(1.6, 11, k), true)), stacks = S.map(k => blank(`Lamination pack ${80 + k * 20} mm`, k / 7, thin(), up(5, 34, k))), plates = F.map(k => blank(`Base plate ${N.unit}-${k + 1}`, k / 3, strong(), up(6, 34, k * 2))), guards = F.map(k => blank(`${N.guard} ${N.unit}-${k + 1}`, k / 3, light(), up(1, 4, k * 2)));
  const blanks = [...rotors, ...stacks, ...plates, ...guards];
  // Machined parts: one from each casting. The castings of a kind stand in order of their weight, so small machines get small ones.
  const turned = { dispo: '005', lead: 7, mrp: { ...mrp('W2', 8), FEVOR: '002', RGEKZ: '', LGPRO: '0001', LGFSB: '0001' } }, checks = ops => ({ inspect: Object.assign([[r.pick(['Bore diameter', 'Outer diameter', 'Shaft seat']), 'MM', r.int(18, 180), 0.05], ['Roughness', 'MM', 0.8, 0.3], ['Visual check', '']], { op: ops.length - 1 }) });
  const WORK = [() => [[lathe(), 'Turn', r.int(45, 75), 30, 28], [mill(), 'Mill faces and slots', r.int(35, 60), 33, 31], ['DRILL-01', 'Drill and tap', r.int(15, 25), 19, 19], ['GRIND-01', 'Deburr and inspect', 10, 7, 8]], () => [[lathe(), 'Turn', r.int(40, 60), 23, 22], [mill(), 'Mill vanes and slots', r.int(35, 60), 20, 19], ['GRIND-01', 'Balance and deburr', 10, 8, 9]], () => [[lathe(), 'Turn', r.int(30, 50), 17, 16], ['DRILL-01', 'Drill and tap', r.int(10, 20), 12, 12], ['GRIND-01', 'Deburr and inspect', 10, 5, 6]], () => [[lathe(), 'Turn', r.int(40, 60), 26, 25], [mill(), 'Mill keyway', r.int(25, 40), 10, 9], ['GRIND-01', 'Grind seats', 15, 10, 10]], () => [[lathe(), 'Turn', r.int(35, 55), 19, 18], [mill(), 'Mill faces and slots', r.int(30, 50), 19, 18], ['DRILL-01', 'Drill and tap', r.int(15, 25), 13, 13]]];
  const kinds = N.parts.map(part => raw['01003'].filter(x => x.txt.startsWith(part)).toSorted((a, b) => kgOf(a) - kgOf(b) || (a.matnr < b.matnr ? -1 : 1))), rest = raw['01003'].filter(x => !kinds.flat().includes(x)); kinds.forEach(l => { if (!l.length) l.push(...(rest.length ? rest : raw['01003'].slice(0, 4))); });
  const machinedOf = kinds.map((list, i) => { const part = N.parts[i].replace(/ blank$/, ''), code = part.split(' ').map(w => w[0].toUpperCase()).join('').padEnd(2, part[1].toUpperCase()); return list.map((x, k) => { const rank = list.length > 1 ? k / (list.length - 1) : 0.5, ops = WORK[i](); return semi(2, `${part} finished ${code}-${pad(k + 1, 2)}0`, rank, [{ x, menge: 1, ausch: r.pick([0, 1, 2]) }], ops, turned, checks(ops)); }); });
  const shafts = rotors.map((b, k) => { const ops = [[lathe(), 'Turn', r.int(35, 55), 17, 16], ['GRIND-01', 'Grind seats', 15, 7, 7]]; return semi(2, `Rotor shaft finished ${N.unit}-${k + 1}`, k / 7, [{ x: b.x, menge: 1 }], ops, turned, checks(ops)); }), machined = [...machinedOf.flat(), ...shafts];
  // Phantom kits: listed as one part, never made or stocked. Screws are taken from the shelf (bulk).
  const kit = (txt, items) => make(1, material({ type: 'HALB', txt: unique(() => txt), dispo: '004', lead: 0, weight: 0.6, sobsl: '50' }), uniq(items), []), fasteners = F.map(k => kit(`Fastener kit ${N.unit}-${k + 1}`, [{ x: at(seals['Rubber bush'], k / 4), menge: 4 }, ...[r.int(4, 12), r.int(4, 16), r.int(2, 8)].map(n => ({ x: bolt(), menge: n, bulk: 1 }))])), sealKits = F.map(k => kit(`Seal kit ${N.unit}-${k + 1}`, [{ x: at(seals['O-ring'], (k + 0.5) / 4), menge: 2 }, { x: at(seals.Gasket, (k + 0.5) / 4), menge: 1 }])); P.phantoms.push(...fasteners, ...sealKits);
  // Assemblies
  const built = max => ({ dispo: '004', lead: 5, mrp: { ...mrp('W2', 7, 1, max), FEVOR: '001', LGPRO: '0001', LGFSB: '0001' } });
  const wets = SERIES.flatMap((s, i) => F.map(f => { const rank = (f + 0.05 + i * 0.25) / 4, [a, b, d] = [0, 1, 2].map(k => at(machinedOf[k], rank).x); return { ...semi(1, `${N.units[0]} ${s}-${f * 2 + 1}/${f * 2 + 2}`, rank, [a, b, d].map(x => ({ x, menge: 1 })).concat([{ x: at(seals.Gasket, rank), menge: 1 }, { x: at(seals['O-ring'], rank), menge: 2 }, { x: bar(), menge: r3(Math.round((0.5 + 2 * rank) * 10) / 10), ausch: 2 }, { x: bolt(), menge: r.int(4, 12), bulk: 1 }]), [['ASSY-01', 'Fit and close', 20, 8, 62], ['TEST-01', 'Pressure test', 15, 15, 14]], built(60)), series: s, frame: f }; }));
  const runs = S.map(k => semi(1, `${N.units[1]} ${N.unit}-${k + 1}`, k / 7, [{ x: at(machinedOf[3], (k + 0.5) / 8).x, menge: 1 }, { x: at(machinedOf[4], (k + 0.5) / 8).x, menge: 1 }, { x: bearings[k], menge: 2 }, { x: at(seals['Oil seal'], (k + 0.5) / 8), menge: 2 }, { x: bar(), menge: r3(Math.round((0.3 + k / 7) * 10) / 10), ausch: 2 }], [['ASSY-01', 'Press bearings and align', 15, 9, 46]], built(60)));
  const heavy = N.units[2], power = k => range.find(x => x.step === k).size, motors = [...S.map(k => [k, `${heavy} ${power(k)}`]), ...S.slice(3).map(k => [k, `${heavy} ${power(k)} heavy duty`])].map(([k, txt], i) => { const w = wire(), coil = up(1.0, 9.5, k) * (i > 7 ? 1.1 : 1), two = raw['01004'].length > 12; return { ...semi(1, txt, k / 7, [{ x: stacks[k].x, menge: 1 }, { x: shafts[k].x, menge: 1 }, { x: w, menge: r3(Math.round(coil * (two ? 8.5 : 10)) / 10), ausch: 3 }, ...(two ? [{ x: wire(), menge: r3(Math.max(0.1, Math.round(coil * 1.5) / 10)), ausch: 3 }] : []), { x: light(), menge: up(2, 10, k), ausch: 3 }, { x: bearings[Math.max(0, k - 1)], menge: 2 }], [['WIND-01', 'Wind and impregnate', 30, 92, 104], ['ASSY-01', 'Assemble', 15, 8, 50], ['TEST-01', 'Electrical test', 10, 14, 12]], built(60)), step: k, heavy: i > 7 }; });
  const assemblies = [...wets, ...runs, ...motors]; P.semi = [...blanks, ...machined, ...assemblies];
  // Finished products: the ones that exist, and the rest of the range
  for (const x of range) if (!P.products.some(p => p.m === x)) P.products.push({ m: x, x: material({ type: 'FERT', txt: unique(() => x.txt), werks: [PLANT, '2010'], dispo: '001', lead: 6, weight: x.weight }) });
  for (const p of P.products) {
    const { step: k, series, build } = p.m, f = k >> 1, rank = (k + build / 2) / 7.5, big = k > 3, motor = motors.find(x => x.step === k && x.heavy === (series === 'RH' && k > 2));
    const items = uniq([{ x: wets.find(x => x.series === series && x.frame === f).x, menge: 1, op: 0 }, { x: runs[k].x, menge: 1, op: 0 }, { x: motor.x, menge: 1, op: 0 }, { x: at(seals['Mechanical seal'], rank), menge: 1, op: 0 }, { x: plates[f].x, menge: 1, op: 0 }, { x: guards[f].x, menge: 1, op: 0 }, { x: sealKits[f].x, menge: 1, op: 0 }, { x: fasteners[f].x, menge: 1, op: 0 }, { x: sheet(), menge: r3(Math.round((1 + 5 * rank + build) * 10) / 10), ausch: 3, op: 0 },
      ...Array.from({ length: r.pick([1, 2, 2, 3, 3, 4]) }, () => ({ x: bolt(), menge: r.int(2, 16), bulk: 1, op: 0 })), { x: big ? crate() : carton(), menge: 1, op: 9 }, ...(big && r.chance(0.6) ? [{ x: carton(), menge: 1, op: 9 }] : []), ...(r.chance(0.7) ? [{ x: film(), menge: r.pick([0.02, 0.05, 0.1]), op: 9 }] : [])]);
    const line = big ? 'ASSY-03' : 'ASSY-02', ops = timed(rank, [[line, 'Final assembly', 30, 15, 128 + build * 12], ['TEST-01', 'Performance test', 20, 46, 42], ['PAINT-01', 'Paint and dry', 20, 46, 48], ['PACK-01', 'Pack', 0, 4, 28]]);
    Object.assign(p, make(0, p.x, items, ops, { inspect: Object.assign([['Flow rate or output', '%', 100, 4], ['Vibration', 'MM', 2, 0.8], ['Paint thickness', 'MM', 0.12, 0.04], ['Name plate and documents', '']], { op: 1 }) }), { line, rank });
    // The weight is what the parts weigh. A wrong weight unit in the master stays as it is.
    const w = weigh(items), unit = db.one('MARA', { MATNR: p.x.matnr }); if (unit.GEWEI === 'KG') { db.update('MARA', { MATNR: p.x.matnr }, { NTGEW: w, BRGEW: r3(w * 1.06) }); db.update('MARM', { MATNR: p.x.matnr, MEINH: 'EA' }, { BRGEW: r3(w * 1.06) }); }
    const W = { MATNR: p.x.matnr, WERKS: PLANT }; db.update('MARC', W, { DISPO: '001', DISLS: 'W2', BSTMA: [40, 40, 30, 30, 24, 20, 14, 10][k], DZEIT: 6, FEVOR: '001', LGPRO: '0002', SBDKZ: '2', STRGR: '40', VRMOD: '1', VINT1: '030', EKGRP: '', ALTSL: '2', SSQSS: '' }); // 40: planning with final assembly
    db.update('MARC', { MATNR: p.x.matnr, WERKS: '2010' }, { BESKZ: 'F', DZEIT: 0, PLIFZ: 7, DISPO: '' }); // the export company buys from the factory
    if (r.chance(0.65)) db.insert('QMAT', { ART: '04', MATNR: p.x.matnr, WERKS: PLANT, PPL: 'X', INSMK: 'X', AVE: '', AKTIV: 'X', MPDAU: 1, APP: 'X' }), db.update('MARC', W, { SSQSS: '', QZGTP: '', INSMK: 'X' }), p.inspect = true;
  }
  for (const s of machined) if (r.chance(0.5)) { db.insert('QMAT', { ART: '03', MATNR: s.x.matnr, WERKS: PLANT, PPL: 'X', AKTIV: 'X', APP: 'X' }); s.inspect = true; }
  extras({ sys, c, r, P, bom, item, routing, version, material, turn, other, N, bolt, raw, machined, assemblies, blanks, unique, model, nodes, day, person, db, changes, eve });
  const usual = r; r = sys.rng.fork('configured products'); variants({ sys, c, r, P, N, bom, routing, version, material, purchased, sellers: sellers.length ? sellers : [any], parts: { wets, runs, motors, plates, guards, sealKits, fasteners }, seals, at, sheet, wire, film, crate, carton, changes }); r = usual;

  // ---- by-products: turnings and offcuts have a value. They are items with a negative quantity in most BOMs of blanks and machined parts.
  { const rb = sys.rng.fork('by-products'), waste = [['Steel turnings and offcuts', 31], ['Cast iron chips', 24]].map(([txt, price]) => byproduct({ sys, txt, price, by: person('20140610'), changes })); P.waste = waste.map(x => x.matnr);
    for (const s of [...blanks, ...machined]) { const it = s.items[0]; if (!it || it.bulk || !rb.chance(s.level === 3 ? 0.8 : 0.55)) continue; const kg = r3(Math.round(it.menge * kgOf(it.x) * rb.int(5, 12)) / 100), from = s.x.from < '20140401' ? '20140401' : s.x.from; if (kg >= 0.05) item(s.nr, '01', { x: waste[s.level === 3 || it.x.type === 'HALB' ? 0 : 1], menge: -kg, text: 'By-product' }, 990, from, person(from, 'planner')); } }

  // ---- raw material planning: lot size and safety stock by how much is used
  for (const x of [...Object.values(raw).flat(), ...pack]) { const dear = x.meins === 'EA' && x.price > 1500; db.update('MARC', { MATNR: x.matnr, WERKS: PLANT }, { DISMM: 'PD', DISPO: x.type === 'VERP' ? '003' : '002', DISLS: x.type === 'VERP' ? 'M2' : dear ? 'W2' : 'MB', MINBE: 0, BSTFE: 0, BSTRF: x.meins === 'KG' ? 10 : dear ? 1 : 5, BSTMI: x.meins === 'KG' ? 50 : dear ? 5 : 20 }); }

  // ---- low-level code and range of coverage: how deep in the BOMs, and how many days of need we keep as safety stock
  const depth = (list, code, rw) => { for (const s of list) { db.update('MARA', { MATNR: s.x.matnr }, { DISST: code }); if (rw) db.update('MARC', { MATNR: s.x.matnr, WERKS: PLANT }, { RWPRO: rw }); } };
  depth(P.products, '000', 'F10'); depth(P.configurable, '000'); depth(assemblies, '001', 'F10'); depth(P.phantoms, '001'); depth(machined, '002', 'F07'); depth(blanks, '003', 'F07'); depth(P.extra, '002');
  depth(Object.values(raw).flat().map(x => ({ x })), '004', 'F14'); depth(pack.map(x => ({ x })), '004', 'F21');

  // ---- change documents, numbered below the current level in order of time
  const nk = { OBJECT: 'AENDBELEG', NRRANGENR: '01' }; let nr = Number(db.one('NRIV', nk).NRLEVEL);
  for (const x of changes.toSorted((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0)) { const n = pad(++nr, 10); db.insert('CDHDR', { OBJECTCLAS: x.cls, OBJECTID: x.id, CHANGENR: n, USERNAME: x.user, UDATE: x.date, UTIME: pad(r.int(9, 17), 2) + pad(r.int(0, 59), 2) + pad(r.int(0, 59), 2), TCODE: x.tcode, CHANGE_IND: 'I', LANGU: 'E' }); db.insert('CDPOS', { OBJECTCLAS: x.cls, OBJECTID: x.id, CHANGENR: n, TABNAME: x.tab, TABKEY: db.mandt + x.key, FNAME: 'KEY', CHNGIND: 'I' }); }
  db.update('NRIV', nk, { NRLEVEL: pad(nr, 20) });

  // ---- standard prices of this fiscal year, from a cost estimate, lowest level first
  const ctx = new Ctx(sys, 'CK40N', creator(sys, r, '20240328', 'controller'), '20240328', '183000'); const all = [...blanks, ...machined, ...P.extra.filter(s => s.level > 0), ...P.phantoms, ...assemblies, ...P.products, ...P.extra.filter(s => !s.level)]; let kalnr = 100000000;
  for (const s of all) {
    const id = pad(++kalnr, 12), phantom = P.phantoms.includes(s); db.update('MBEW', { MATNR: s.x.matnr, BWKEY: PLANT }, { KALN1: id, KALNR: id }); let price;
    const e = estimate(ctx, { matnr: s.x.matnr, werks: PLANT, date: '20240401' }); if (e) { saveEstimate(ctx, e, { date: '20240401', status: 'FR' }); price = r2(e.total / e.lot); } else price = r2(s.x.price);
    if (s.wrong) { price = r2(price * s.wrong); db.update('MARC', { MATNR: s.x.matnr, WERKS: PLANT }, { NCOST: 'X' }); } // no longer costed: the price stays as it was typed in years ago
    s.x.price = price; s.std = price; for (const w of s.x.werks) setPrice(db, s.x.matnr, w, price, s.wrong ? '20190401' : '20240401'); if (phantom) db.update('MARC', { MATNR: s.x.matnr, WERKS: PLANT }, { DISMM: 'ND' });
  }
  // A configurable material has no estimate of its own. The price is that of a usual variant; the stock of an order item is valued with the estimate of that item.
  for (const k of P.configurable) { const e = estimate(ctx, { matnr: k.x.matnr, werks: PLANT, date: '20240401', lot: 1, config: complete(db, k.x.matnr, { VC_SIZE: k.sizes[3] }).values }); k.x.price = k.std = r2(e.total); setPrice(db, k.x.matnr, PLANT, k.std, '20240401'); }
  // The depot gets its products from the factory at the same price
  for (const w of receivers(db)) for (const matnr of transferred(db, w)) { const id = pad(++kalnr, 12), e = takeOver(ctx, { matnr, werks: w, date: '20240401' }); db.update('MBEW', { MATNR: matnr, BWKEY: w }, { KALN1: id, KALNR: id }); if (e) saveEstimate(ctx, e, { date: '20240401', status: 'FR' }); setPrice(db, matnr, w, db.one('MBEW', { MATNR: matnr, BWKEY: PLANT, BWTAR: '' }).STPRS, '20240401'); }
  // Every change number used in a BOM has its record
  for (const x of db.query(`SELECT "AENNR" n,MIN("DATUV") d,MIN("ANNAM") u,MIN("STLNR") b FROM "STAS" WHERE "AENNR"<>'' GROUP BY 1 ORDER BY 1`)) db.insert('AENR', { AENNR: x.n, AENST: '01', DATUV: x.d, ANDAT: x.d, ANNAM: x.u, AETXT: 'Exchange of a part', AEGRU: 'BOM ' + x.b.replace(/^0+/, '') });
  m.materials.push(...P.products.filter(p => !p.old).map(p => p.x), ...[...P.semi, ...P.extra].filter(s => s.x.type === 'HALB').map(s => s.x)); P.changes = P.changes || [];
}

// A material for waste with a value: kept in kilos at a moving average price, never planned and never bought.
export function byproduct({ sys, txt, price, by, changes, wish = '20140610' }) {
  const { db } = sys, { matnr, erdat: on } = numbered(db, 10001000, '01', wish), per = fiscal(addDays(sys.config?.start || '20241201', -1)), x = { matnr, type: 'ABF', txt, meins: 'KG', price };
  db.insert('MARA', { MATNR: matnr, ERSDA: on, ERNAM: by, VPSTA: 'KEDLB', PSTAT: 'KEDLB', MTART: 'ABF', MBRSH: 'M', MATKL: '01001', MEINS: 'KG', BRGEW: 1, NTGEW: 1, GEWEI: 'KG' }); db.insert('MAKT', { MATNR: matnr, SPRAS: 'E', MAKTX: txt, MAKTG: txt.toUpperCase() }); db.insert('MARM', { MATNR: matnr, MEINH: 'KG', UMREZ: 1, UMREN: 1, BRGEW: 1, GEWEI: 'KG' });
  db.insert('MARC', { MATNR: matnr, WERKS: PLANT, PSTAT: 'KEDLB', EKGRP: '001', DISMM: 'ND', BESKZ: 'F', PRCTR: 'PC1000', MTVFP: '02', LGPRO: '0001', LGFSB: '0001', MAABC: 'C', PERKZ: 'M', LFGJA: per.gjahr, LFMON: per.monat }); db.insert('MARD', { MATNR: matnr, WERKS: PLANT, LGORT: '0001', PSTAT: 'L', ERSDA: on, LFGJA: per.gjahr, LFMON: per.monat, LGPBE: 'YARD' });
  db.insert('MBEW', { MATNR: matnr, BWKEY: PLANT, BWTAR: '', VPRSV: 'V', VERPR: price, PEINH: 1, BKLAS: '3000', LFGJA: per.gjahr, LFMON: per.monat, PSTAT: 'B' }); changes?.push({ date: on, user: by, cls: 'MATERIAL', id: matnr, tcode: 'MM01', tab: 'MARA', key: matnr }); return x;
}
// Everything that is not the normal case: alternatives, changes over time, old BOMs, and the planted problems with their decoys.
function extras({ sys, c, r, P, bom, item, routing, version, material, other, N, bolt, raw, machined, assemblies, unique, model, day, person, db, eve }) {
  P.extra = []; const live = r.shuffle(P.products), key = nr => ({ STLTY: 'M', STLNR: nr });
  // A second BOM and routing for large lots: other sheet or seal, other line
  for (const p of live.slice(0, 9)) {
    const swap = p.items.findIndex(i => !i.bulk && i.x.type === 'ROH'), items = p.items.map((i, k) => k === swap ? { ...i, node: undefined, x: other(i.x) } : i); bom(p.x, items, { stlnr: p.nr, alt: 2, text: 'Large lots', lot: [10, 0], from: day(2018, 2022) });
    const line2 = p.line === 'ASSY-02' ? 'ASSY-03' : 'ASSY-02'; routing(p.x, p.ops.map((o, i) => i ? o : [line2, o[1], o[2] + 10, o[3], r3(o[4] * 0.93)]), { plnnr: p.plnnr, alt: 2, text: 'Line ' + (line2 === 'ASSY-02' ? 'A' : 'B') }); version(p.x, '0002', 2, p.plnnr, [10, 99999999], 'Large lots', '02'); db.update('MKAL', { MATNR: p.x.matnr, VERID: '0001' }, { BSTMA: 9.999 }); p.alt = true;
  }
  // Items that were replaced in the past: the old one has a delete flag from that day on, the new one is valid from it
  let ecn = 500000000000; const change = (s, date, i, to, menge) => {
    const by = person(date, 'planner'), nr = String(++ecn), old = s.items[i], al = '01', z = db.count('STAS', { ...key(s.nr), STLAL: al }) + 500 + i;
    db.insert('STAS', { ...key(s.nr), STLAL: al, STLKN: old.node, STASZ: z, DATUV: date, ANDAT: date, ANNAM: by, LKENZ: 'X', AENNR: nr }); const it = item(s.nr, al, { ...old, node: undefined, x: to, menge }, (i + 1) * 10, date, by, { AENNR: nr, VGKNT: old.node, VGPZL: old.node }); s.items = s.items.map((x, k) => k === i ? it : x); return { old: old.x, nr };
  };
  const roh = s => s.items.findIndex(i => !i.bulk && i.x.type === 'ROH' && i.x.matkl === '01005'), changed = live.filter(p => !p.alt && roh(p) >= 0);
  for (const p of changed.slice(0, 7)) change(p, day(2019, 2023), roh(p), other(p.items[roh(p)].x), p.items[roh(p)].menge);
  for (const p of changed.slice(7, 9)) { const i = roh(p), old = p.items[i].x.matnr, bomNode = p.items[i].node; db.update('STPO', { ...key(p.nr), STLKN: bomNode }, { AENAM: person('20230601', 'planner'), AEDAT: '20230601' }); void old; }
  // The next changes are already entered and become valid during the two years
  const later = [addDays(c.start, r.int(40, 200)), addDays(c.start, r.int(220, 420)), addDays(c.start, r.int(430, 600))]; for (const [i, p] of changed.slice(9, 12).entries()) { const k = roh(p), to = P.late[i] && P.late[i].matkl === '01005' ? P.late[i] : other(p.items[k].x); if (p.items[k].x === to) continue; const keep = p.items; change(p, later[i], k, to, p.items[k].menge); p.items = keep; }
  // Raw material that was created late goes into a BOM soon after
  for (const x of P.late) { const s = x.matkl === '01003' ? machined.find(s => s.items[0].x.matkl === '01003' && s.items[0].x.txt.slice(0, 6) === x.txt.slice(0, 6)) : assemblies.find(a => a.items.some(i => i.x.matkl === x.matkl)), from = addDays(x.from, 45); if (!s || from > c.end) continue; const k = s.items.findIndex(i => i.x.matkl === x.matkl); if (k < 0 || s.changed) continue; s.changed = true; const keep = s.items; change(s, from, k, x, x.meins === 'KG' ? s.items[k].menge : 1); s.items = keep; }

  // KIND BOM_COMPONENT_OBSOLETE, decoy: the obsolete part was already replaced in the BOM
  const oldPart = () => { const s = { x: material({ type: 'HALB', txt: unique(() => `${r.pick(N.parts).replace(/ blank$/, '')} old type ${model()}`), dispo: '005', lead: 5, weight: 5, wish: day(2014, 2016), mrp: { MMSTA: '02', MMSTD: day(2019, 2022), FEVOR: '002' } }), level: 2, items: [], ops: [] }; s.x.price = r.int(400, 3000); P.old.push(s); P.extra.push(s); return s; };
  const n = r.int(4, 5), some = [...changed.slice(12), ...changed.slice(0, 12).reverse()]; P.replaced = [];
  for (let i = 0; i < n; i++) { const p = some[i], s = oldPart(); if (!p) continue; const by = person('20150601', 'planner'), on = day(2015, 2017), off = day(2018, 2021), it = item(p.nr, '01', { x: s.x, menge: 1 }, 900 + i, on < p.x.from ? p.x.from : on, by); db.insert('STAS', { ...key(p.nr), STLAL: '01', STLKN: it.node, STASZ: 900 + i, DATUV: off, LKENZ: 'X', ANDAT: off, ANNAM: by, AENNR: String(++ecn) }); bom(s.x, [{ x: raw['01001'][i], menge: 3 }], {}); P.replaced.push(s.x.matnr); }
  // KIND MATERIAL_NO_VALID_BOM: we make it ourselves, but there is no BOM, or only an inactive one. Decoy: the same, but the material has a deletion flag.
  for (let i = r.int(9, 12), k = 0; k < i; k++) {
    const gone = k % 3 === 2, how = k % 2 ? 'none' : 'inactive', x = material({ type: 'HALB', txt: unique(() => `${r.pick(['Bracket', 'Support', 'Cover', 'Guide ring', 'Lever', 'Spacer', 'Hinge plate', 'Drain plug', 'Clamp'])} ${model()}`), dispo: '005', lead: 5, weight: r.int(5, 90) / 10, wish: day(2015, 2023), mrp: { FEVOR: '002', ...(gone && { LVORM: 'X' }) } }); x.price = r.int(300, 2500); if (gone) db.update('MARA', { MATNR: x.matnr }, { LVORM: 'X' });
    if (how === 'inactive') bom(x, [{ x: raw['01002'][k], menge: r.int(2, 9) }], { status: '02' }); P.extra.push({ x, level: 2, items: [], ops: [], noBom: true, gone });
  }
  // KIND ROUTING_NO_TIME: a released routing in use where no operation has machine or labour time. Decoy: only one operation without time.
  const semis = r.shuffle([...machined, ...assemblies]), zero = (s, ops) => { for (const o of ops) db.update('PLPO', { PLNTY: 'N', PLNNR: s.plnnr, PLNKN: o }, { VGW01: 0, VGW02: 0, VGW03: 0 }); };
  P.noTime = semis.splice(0, r.int(6, 8)); for (const s of P.noTime) zero(s, s.ops.map((_, i) => i + 1)); for (const s of semis.splice(0, 3)) zero(s, [s.ops.length]);
  // KIND STDPRICE_OFF: the price was typed in long ago and is far from what the part costs. Decoy: also typed in, but close.
  P.wrong = semis.splice(0, r.int(7, 9)); P.wrong.forEach((s, i) => { s.wrong = i % 2 ? r.int(155, 210) / 100 : r.int(45, 62) / 100; }); for (const s of semis.splice(0, 4)) s.wrong = r.pick([0.92, 0.94, 1.06, 1.09]);
  P.used = new Set([...P.products, ...P.semi].flatMap(s => s.items.map(i => i.x.matnr))); // what BOMs use: only this raw material needs to be bought for the plant
  void bolt; void sys; void eve;
}
