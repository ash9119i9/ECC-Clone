// Master data of the project business: people responsible, customers of whole stations, the station as an item to sell, prices of engineering hours, the standard WBS, and which projects there will be.
import { addDays, pad, r2 } from '../../core/util.js';
import { put } from '../kit.js';
import { customerRows } from '../sales/master.js';
import { creator, gstCheck } from '../sales/late.js';
import { ACTIVITY, BUKRS, CUSTOMER, KOKRS, PLANT, PS, RATE, RESPONSIBLE, periodFields } from './settings.js';

// What the company delivers, by its product: the whole station, the building, the main machines
const STATION = { pump: ['Pumping station', 'Pump house', 'Pumps'], boiler: ['Boiler plant', 'Boiler house', 'Boilers'], gear: ['Drive station', 'Drive house', 'Gear units'], fan: ['Ventilation plant', 'Fan house', 'Fans'] };
/* The standard structure: key, level, text, flags (A costs may be posted, P planned, B billing), share of the plan costs. Large projects have the fourth level. */
export const STANDARD = (t, big) => [['', 1, t[0], 'PB', 0], ['01', 2, 'Engineering and design', 'AP', 0.09], ['02', 2, 'Equipment', 'P', 0], ['02-01', 3, `${t[2]} and motors`, 'AP', 0.21], ['02-02', 3, 'Panels, cables and instruments', 'AP', 0.13], ['02-03', 3, 'Pipes, valves and supports', 'AP', 0.12],
  ['03', 2, `Civil works, ${t[1].toLowerCase()}`, 'P', 0], ...(big ? [['03-01', 3, t[1], 'P', 0], ['03-01-01', 4, 'Excavation and foundation', 'AP', 0.09], ['03-01-02', 4, 'Structure and roof', 'AP', 0.13]] : [['03-01', 3, t[1], 'AP', 0.22]]), ['03-02', 3, 'Roads, fence and drains', 'AP', 0.05],
  ['04', 2, 'Erection and commissioning', 'P', 0], ['04-01', 3, 'Erection at site', 'AP', 0.11], ['04-02', 3, 'Testing and trial run', 'AP', 0.04], ['05', 2, 'Project management, site office, travel', 'AP', 0.03]];
/* The projects, in the order they begin: first day, days to complete, trouble. Some began before the history does. */
const PLAN = [['20231106', 300, 'open'], ['20240212', 400, 'plain'], ['20240603', 420, 'plain'], ['20250106', 230, 'closed'], ['20250303', 290, 'loss'], ['20250505', 200, 'closed'], ['20250707', 260, 'late'], ['20250901', 270, 'stopped'], ['20251201', 230, 'unbilled'], ['20260202', 210, 'plain'], ['20260406', 240, 'orphan'], ['20260608', 260, 'plain'], ['20260817', 240, 'plain']];
const PLACES = ['Bhama', 'Indrayani', 'Khadakwasla East', 'Wadgaon', 'Shirur', 'Kasar Sai', 'Old Town', 'Lake View', 'Sector 21', 'Industrial Area Phase 3', 'Ghod', 'Tilari', 'Uplands', 'Station Road', 'North Canal', 'Barrage 4', 'Ring Main'];
const names = db => new Map(db.query('SELECT u."BNAME" b, p."NAME_FIRST" f, p."NAME_LAST" l FROM "USR21" u JOIN "ADRP" p ON p."CLIENT"=u."MANDT" AND p."PERSNUMBER"=u."PERSNUMBER"').map(x => [x.b, `${x.f} ${x.l}`.trim()]));

export function master(sys, c) {
  const { db } = sys, r = sys.rng.fork('area/projects/master'), U = sys.users.by, t = STATION[c.product] || ['Plant', 'Building', 'Machines'], own = sys.master.projects = { titles: t, big: false }, who = d => creator(c, r, d, 'master');
  // ---- People responsible (TCJ04) and applicants (TCJ05)
  const full = names(db), people = [...U.projman, ...U.siteeng, ...(U.planthead || []).slice(0, 1)]; own.people = {}; people.forEach((u, i) => { own.people[u] = pad(RESPONSIBLE + i, 8); put(sys, 'TCJ04', { VERNR: pad(RESPONSIBLE + i, 8), VERNA: (full.get(u) || u).slice(0, 25).trim(), S_USRNAM: u }); });
  put(sys, 'TCJ04', { VERNR: pad(RESPONSIBLE + people.length, 8), VERNA: 'Project office', S_USRNAM: '' }); ['Sales and marketing', 'Factory management', 'Board of directors'].forEach((n, i) => put(sys, 'TCJ05', { ASTNR: pad(i + 1, 8), ASTNA: n }));

  if (!sys.master.sales) return; const kostl = own.kostl = has(db, '0000103300') ? '0000103300' : '0000101100';
  for (const [y, p] of Object.entries(RATE)) if (db.count('T001', { BUKRS })) put(sys, 'COST', { LEDNR: '00', OBJNR: 'KL' + KOKRS + kostl + ACTIVITY, GJAHR: y, WRTTP: '01', VERSN: '000', TARKZ: '001', PERBL: '016', VRGNG: 'RKP2', ...periodFields('TKG', p), ...periodFields('TOG', p), ...periodFields('TKE', 1), ...periodFields('TOE', 1) });
  // The work centre of the designers
  const id = pad(Math.max(10000000, Number(db.query('SELECT MAX("OBJID") n FROM "CRHD" WHERE "OBJTY"=\'A\'')[0].n || 0)) + 1, 8), on = '20160401', by = who(on); own.arbid = id;
  put(sys, 'CRHD', { OBJTY: 'A', OBJID: id, BEGDA: on, ENDDA: '99991231', AEDAT_GRND: on, AENAM_GRND: by, ARBPL: 'PS-ENG', WERKS: PLANT, VERWE: '0006', PLANV: '009', STAND: 'ENG', VGWTS: 'SAP0', STEUS: 'PS01', XTERM: 'X', XKOST: 'X' });
  put(sys, 'CRTX', { OBJTY: 'A', OBJID: id, SPRAS: 'E', KTEXT: 'Project engineers', KTEXT_UP: 'PROJECT ENGINEERS', AEDAT_TEXT: on, AENAM_TEXT: by }); put(sys, 'CRCO', { OBJTY: 'A', OBJID: id, LASET: 'SAP0', ENDDA: '99991231', LANUM: 1, BEGDA: on, AEDAT_KOST: on, AENAM_KOST: by, KOKRS, KOSTL: kostl, LSTAR: ACTIVITY, FORML: 'SAP008', LEINH: 'STD' });

  // ---- The station as one item of an order: a service, invoiced by milestones
  const nk = { OBJECT: 'MATERIALNR', NRRANGENR: '05' }, nr = Number(db.one('NRIV', nk).NRLEVEL) + 1, matnr = own.matnr = pad(nr, 18), day = '20180416', E = { MATNR: matnr }; db.update('NRIV', nk, { NRLEVEL: pad(nr, 20) }); const text = `${t[0]}, complete`;
  put(sys, 'MARA', { ...E, ERSDA: day, ERNAM: who(day), VPSTA: 'KVE', PSTAT: 'KVE', MTART: 'DIEN', MBRSH: 'M', MATKL: '08002', MEINS: 'LE', MTPOS_MARA: '0005', SPART: '02', PRDHA: '00003' }); put(sys, 'MAKT', { ...E, SPRAS: 'E', MAKTX: text, MAKTG: text.toUpperCase() }); put(sys, 'MARM', { ...E, MEINH: 'LE', UMREZ: 1, UMREN: 1 });
  put(sys, 'MARC', { ...E, WERKS: PLANT, PSTAT: 'KVE', STEUC: '99542100', PRCTR: 'PC1000', DISMM: 'ND', MTVFP: 'KP' }); put(sys, 'MVKE', { ...E, VKORG: '1000', VTWEG: '20', SKTOF: '', MTPOS: '0005', DWERK: PLANT, PRODH: '00003', KONDM: '02', KTGRM: '04' }); put(sys, 'MLAN', { ...E, ALAND: 'IN', TAXM1: '1', TAXM2: '1', TAXM3: '1' });

  // ---- Customers: public bodies and one or two contractors. They have no credit limit, as each contract is approved by the directors.
  const near = r.shuffle(sys.master.sales.customers.filter(x => x.land === 'IN' && x.vkorg === '1000' && x.tax && x.pin && !x.cpd && !x.head)), num = { OBJECT: 'DEBITOR', NRRANGENR: '01' }, adr = { OBJECT: 'ADRNR', NRRANGENR: '01' }, next = k => { const n = Number(db.one('NRIV', k).NRLEVEL) + 1; db.update('NRIV', k, { NRLEVEL: pad(n, 20) }); return pad(n, 10); };
  const L = () => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[r.int(0, 25)], D = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ', tax = s => { const x = `${s}${L()}${L()}${L()}G${L()}${pad(r.int(1, 9999), 4)}${L()}1Z`; return x + D[(D.indexOf(gstCheck(x)) + r.int(1, 35)) % 36]; }; // never a valid number
  const KIND = [x => `${x.ort} Municipal Corporation`, x => `${x.ort} Water Supply Board`, x => `${x.ort} Irrigation Circle`, x => `${x.ort} Industrial Estates Ltd`, x => `${x.ort} Smart City Works Ltd`, () => `${r.pick(['Navbharat', 'Sagarmala', 'Trident', 'Konark'])} Infra Projects Ltd`, x => `${x.ort} Cantonment Works`];
  own.customers = r.shuffle(KIND).slice(0, r.int(5, 7)).map((f, i) => { const p = near[i], from = addDays(`${2016 + i}0601`, r.int(0, 200)), x = { kunnr: next(num), name: f(p).slice(0, 35), ort: p.ort, pin: p.pin, regio: p.regio, land: 'IN', office: p.office, street: r.pick(['Civil Lines', 'Main Office Road', 'Collectorate Road', 'Administrative Building']), tel: p.tel, tax: tax(p.tax.slice(0, 2)), ktokd: 'ZOEM', kdgrp: '03', vtweg: '20', vkorg: '1000', bukrs: BUKRS, waers: 'INR', zterm: r.pick(['Z030', 'Z045', 'Z045']), plant: PLANT, inco1: 'CPT', inco2: p.ort, busab: '03', whole: true };
    for (const [tab, row] of customerRows(x, { by: who(from), on: from, adrnr: next(adr) })) if (tab !== 'KNKK') db.insert(tab, row); return { ...x, slow: r.int(5, 45) }; });

  firms(sys, c, r, next, tax, who, own);

  // ---- The standard project that the structures are copied from (CJ91), and the network that belongs to it in the heads of the engineers
  own.standard = '00000001'; const std = { ERNAM: who('20180502'), ERDAT: '20180502' }, spare = r.chance(0.5); put(sys, 'PROJS', { PSPNR: own.standard, PSPID: 'STD-STATION', POST1: `Standard ${t[0].toLowerCase()}`, OBJNR: '', ...std, KIMSK: 'XX-00000-00-00-00', VBUKR: BUKRS, VKOKR: KOKRS, PRCTR: 'PC1000', PWHIE: 'INR', WERKS: PLANT, KALID: 'IN', PROFL: CUSTOMER, BPROF: 'ZCUST', ZTEHT: 'TAG', TXTSP: 'E', POSTU: `STANDARD ${t[0].toUpperCase()}` });
  STANDARD(t, true).forEach(([k, l, x, f], i) => put(sys, 'PRPSS', { PSPNR: pad(i + 1, 8), POSID: 'STD-STATION' + (k && '-' + k), POST1: x.slice(0, 40), PSPHI: own.standard, POSKI: k || 'STD-STATION', ...std, PBUKR: BUKRS, PKOKR: KOKRS, PRCTR: 'PC1000', PRART: '01', STUFE: l, BELKZ: f.includes('A') ? 'X' : '', PLAKZ: f.includes('P') ? 'X' : '', FAKKZ: f.includes('B') ? 'X' : '', WERKS: PLANT, TXTSP: 'E', POSTU: x.toUpperCase().slice(0, 40) }));
  if (spare) put(sys, 'PROJS', { PSPNR: '00000002', PSPID: 'STD-SERVICE', POST1: 'Standard service contract', ...std, VBUKR: BUKRS, VKOKR: KOKRS, PROFL: CUSTOMER, TXTSP: 'E', POSTU: 'STANDARD SERVICE CONTRACT' });

  // ---- The projects of these three years. More of them in one company than in the other.
  const keep = r.int(11, PLAN.length), drop = r.shuffle([2, 9, 11, 12]).slice(0, PLAN.length - keep), sites = r.shuffle(PLACES); let no = r.int(3, 9), year = ''; // numbers go on within a year
  own.list = PLAN.filter((_, i) => !drop.includes(i)).map(([start, days, trouble], i) => {
    const from = addDays(start, r.int(0, 24)), value = Math.round((trouble === 'loss' ? r.int(19, 29) : r.weighted([[r.int(13, 19), 4], [r.int(19, 34), 5], [r.int(36, 52), 2]])) * 1e6 / 5e4) * 5e4, y = from.slice(2, 4); if (y !== year) { year = y; no = r.int(1, 4); } else no += r.int(1, 3);
    return { pspid: `CP-${y}${pad(no, 3)}`, k: own.customers[i % own.customers.length], site: sites[i], text: `${t[0]} ${sites[i]}`, start: from, days: days + r.int(-15, 20), value, margin: trouble === 'loss' ? 0.07 : r.int(120, 185) / 1000, retention: r.pick([0.05, 0.05, 0.075, 0.1]), advance: r.pick([0.1, 0.1, 0.15]), trouble, big: value > 2e7, head: U.projman[i % U.projman.length], site_: U.siteeng[i % U.siteeng.length], seed: i };
  });
}
// Contractors and suppliers of whole stations. Only the project people order from them, so they stay out of the list that ordinary orders use.
const FIRMS = [['civil', 'Constructions Pvt Ltd', 'C1'], ['civil', 'Builders & Co', 'C1'], ['panels', 'Switchgear Pvt Ltd', ''], ['pipes', 'Pipes and Valves', ''], ['pipes', 'Flow Controls Pvt Ltd', ''], ['machines', 'Drives and Controls Ltd', ''], ['erection', 'Erectors Pvt Ltd', 'C1'], ['erection', 'Site Services', 'C1'], ['testing', 'Testing House Pvt Ltd', 'J1']];
function firms(sys, c, r, next, tax, who, own) {
  const { db } = sys, like = sys.master.vendors.find(v => v.group === 'ZSRV' && db.count('LFBW', { LIFNR: v.lifnr, BUKRS }) && db.count('LFM1', { LIFNR: v.lifnr })), [a, b, m] = ['LFA1', 'LFB1', 'LFM1'].map(t => { const { MANDT, ...x } = db.select(t, { LIFNR: like.lifnr, ...(t === 'LFB1' && { BUKRS }) })[0]; return x; }), word = r.shuffle(['Shivneri', 'Kadamba', 'Rajgad', 'Vindhyachal', 'Torana', 'Sinhagad', 'Panchganga', 'Girnar', 'Aravalli', 'Purandar', 'Satpura', 'Koyna']), codes = new Set(db.query('SELECT DISTINCT "WITHT" w FROM "LFBW"').map(x => x.w)); own.vendors = {};
  const bank = db.select('LFBK', { LIFNR: like.lifnr })[0]; FIRMS.forEach(([kind, tail, wt], i) => {
    const lifnr = next({ OBJECT: 'KREDITOR', NRRANGENR: '01' }), adrnr = next({ OBJECT: 'ADRNR', NRRANGENR: '01' }), on = addDays('20160510', i * 170 + r.int(0, 90)), by = who(on), name = `${word[i]} ${tail}`, up = s => s.toUpperCase().slice(0, 25).trim(), E = { ERDAT: on, ERNAM: by }, street = `Plot ${r.int(2, 90)}, Industrial Estate`, tel = `020 1${pad(r.int(0, 999999), 6)}`, sort = name.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
    db.insert('LFA1', { ...a, ...E, LIFNR: lifnr, NAME1: name, STRAS: street, TELF1: tel, SORTL: sort, MCOD1: up(name), ADRNR: adrnr, STCD3: tax(a.STCD3?.slice(0, 2) || '27'), STCD1: '', STCD2: '', KONZS: '', KUNNR: '' }); db.insert('ADRC', { ADDRNUMBER: adrnr, DATE_FROM: '00010101', DATE_TO: '99991231', TITLE: '0003', NAME1: name, CITY1: a.ORT01, POST_CODE1: a.PSTLZ, STREET: street, COUNTRY: 'IN', REGION: a.REGIO, LANGU: 'E', SORT1: sort, TEL_NUMBER: tel, ADDR_GROUP: 'BP', MC_NAME1: up(name), MC_CITY1: up(a.ORT01), MC_STREET: up(street), DEFLT_COMM: 'LET', TIME_ZONE: 'INDIA', LANGU_CREA: 'E' });
    db.insert('LFB1', { ...b, ...E, LIFNR: lifnr, ZTERM: 'Z030', ZAHLS: '', QLAND: wt ? 'IN' : '' }); db.insert('LFM1', { ...m, ...E, LIFNR: lifnr, ZTERM: 'Z030', WEBRE: 'X', EKGRP: '004', INCO1: 'FOR', INCO2: a.ORT01 }); if (wt && codes.has(wt)) db.insert('LFBW', { LIFNR: lifnr, BUKRS, WITHT: wt, WT_SUBJCT: 'X', QSREC: 'CO', WT_WITHCD: wt === 'C1' ? 'C2' : wt }); if (bank) { const { MANDT, ...x } = bank; db.insert('LFBK', { ...x, LIFNR: lifnr, BANKN: String(r.int(10, 98)) + pad(r.int(0, 999999999), 9), KOINH: name }); } (own.vendors[kind] ||= []).push({ lifnr, name });
  });
}
const has = (db, kostl) => db.count('CSKS', { KOKRS, KOSTL: kostl }) > 0;
export { r2 };
