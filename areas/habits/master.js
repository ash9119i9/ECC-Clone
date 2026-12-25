// What people have written into the master data over the years, before the two years begin. Some clerks fill a field, others don't; records from the start in 2014 are poorer than later ones.
// Nothing that is already filled is changed. How often a field is filled is our own choice, not measured.
import { addDays, pad, r2 } from '../../core/util.js';
import { has } from '../kit.js';
import { clerks, PAYABLES } from './settings.js';

const w = s => s.trim().split(/\s+/), FIRST = w('Ashok Vinay Sunita Rajesh Manoj Pooja Sanjay Smita Nitin Prakash Alka Dilip Farida Harish Seema Umesh'), LAST = w('Kulkarni Shah Patil Mehta Joshi Desai More Shaikh Naik Rao Gupta Bhosale Pawar Iyer'), GERMAN = w('Albers Behn Claasen Dierks Evers Harms Lührs Petersen Stehr Wulf');
const WOMEN = new Set(w('Asha Charulata Jayashree Lalita Leela Meera Nayana Nisha Rutuja Ujwala')), up = (s, n) => s.toUpperCase().slice(0, n).trim();
const PARTS = { Pune: w('Bhosari Chakan Hadapsar Chinchwad Talegaon Kothrud Bibwewadi'), Mumbai: w('Andheri Thane Bhandup Vikhroli Kurla Masjid-Bunder'), Kolhapur: w('Gokul-Shirgaon Shiroli Udyamnagar'), Nashik: w('Satpur Ambad Sinnar'), Ahmedabad: w('Naroda Vatva Odhav'), Chennai: w('Ambattur Guindy Parrys'), Bengaluru: w('Peenya Bommasandra'), Hyderabad: w('Balanagar Jeedimetla'), Coimbatore: w('Peelamedu Ganapathy'), Rajkot: w('Aji-GIDC Metoda') };
export const contact = (r, land) => ['DE', 'AT', 'CH'].includes(land) ? `${r.pick(['Fr.', 'Hr.'])} ${r.pick(GERMAN)}` : `${r.pick(FIRST)[0]} ${r.pick(LAST)}`;
export const phone = (r, tel) => { const area = String(tel || '').match(/^\d{2,5}(?=[ -])/)?.[0]; return area ? `${area} ${r.int(1000000, 7999999)}` : ''; };
export const mailbox = (r, name) => `${r.pick(['accounts', 'sales', 'info', 'billing'])}@${name.toLowerCase().normalize('NFD').replace(/[^a-z0-9 ]/g, '').trim().split(/\s+/).slice(0, 2).join('-')}.example`;
const OIL = /\b(oil|grease|coolant|lubricant)\b(?!.*(seal|gun|filter|cup|pump|nipple))/i;
// The external group (UNSPSC number) that fits a material
export const external = m => m.MTART === 'DIEN' || /maintenance|bracket|housing|shaft|spider|grease nipple|puller/i.test(m.MAKTX) ? '' : /bearing|pillow block/i.test(m.MAKTX) ? '31171500' : /valve/i.test(m.MAKTX) ? '40141600' : /^pump|pump set/i.test(m.MAKTX) || m.MATKL === '07001' ? '40151500' : /motor/i.test(m.MAKTX) && !/pump/i.test(m.MAKTX) ? '26101100' : /bolt|screw|nut\b|washer/i.test(m.MAKTX) ? '31161500' : OIL.test(m.MAKTX) ? '15121500' : /flange|elbow|tee\b|nipple|coupling/i.test(m.MAKTX) ? '40142300' : '';
// The maker's own part number: for bearings it is the number in the text, otherwise one that looks like a catalogue number
export const partNumber = (r, m) => { const b = /bearing|block/i.test(m.MAKTX) && m.MAKTX.match(/\b[A-Z]{0,3}\d{4,5}\b/); return b ? b[0] + (/2RS/.test(m.MAKTX) ? '-2RS' : /\bZZ\b/.test(m.MAKTX) ? '-2Z' : /\bC3\b/.test(m.MAKTX) ? ' C3' : r.pick(['', '-2RS', '-2Z', ' C3'])) : `${r.pick(['LC', 'GV', 'AX', 'TR', 'NK', 'SP'])}${r.int(1, 9)}${r.pick(['D', 'K', 'M', '-'])}${r.int(10, 9999)}`; };

export function master(sys, c) {
  const { db } = sys, root = sys.rng.fork('habits/master'), eve = addDays(c.start, -1), year = +c.start.slice(0, 4), q = (s, ...a) => db.query(s, db.mandt, ...a), counted = new Map();
  // Goes through a table. fn gets the row, its own random numbers and may(field, share): will this clerk, at that time, have filled the field? It returns what to write; empty values and filled fields are left alone.
  function fill(table, fn, where = {}) {
    const { keys } = db.table(table), id = keys.filter(k => k !== 'MANDT' && k !== 'CLIENT');
    for (const x of db.select(table, where, { order: id.join(', ') })) {
      const key = Object.fromEntries(id.map(k => [k, x[k]])), r = root.fork(table + '/' + id.map(k => x[k]).join('/')), made = x.ERSDA || x.ERDAT || '', age = !made ? 1 : made < '20140701' ? 0.55 : made < '20190101' ? 0.9 : 1.2;
      const may = (what, share) => r.chance(Math.min(0.97, share * age * (0.35 + 1.3 * root.fork(`${what}/${x.ERNAM || x.USNAM || ''}`).next()))), got = fn(x, r, may) || {}, set = Object.fromEntries(Object.entries(got).filter(([f, v]) => v !== '' && v !== undefined && v !== null && v !== false && v !== 0 && (!x[f] || /^0+$/.test(x[f]))));
      if (Object.keys(set).length) { db.update(table, key, set); counted.set(table, (counted.get(table) || 0) + 1); }
    }
  }
  const adrc = (x, set) => { const s = Object.fromEntries(Object.entries(set).filter(([, v]) => v)); if (x.ADRNR && Object.keys(s).length) db.update('ADRC', { ADDRNUMBER: x.ADRNR }, s); };
  // Names, addresses and what a head office knows, for vendors and customers alike. Records that are part of a hidden problem keep their looks.
  const fixed = new Set(sys.truth.filter(t => /^(DUP_|VENDOR_|CUSTOMER_)/.test(t.kind)).flatMap(t => [...t.key.split('+'), ...(t.objects || [])])), groups = t => { const m = new Map(); for (const x of q(`SELECT "NAME1" n FROM "${t}" WHERE "MANDT"=?`)) { const k = x.n.split(' ')[0]; m.set(k, (m.get(k) || 0) + 1); } return m; };
  // A firm that is vendor and customer has one address for both
  const both = new Set(q('SELECT a."ADRNR" n FROM "LFA1" a JOIN "KNA1" b ON b."MANDT"=a."MANDT" AND b."ADRNR"=a."ADRNR" WHERE a."MANDT"=? AND a."ADRNR"<>\'\'').map(x => x.n));
  const general = (t, key) => { const same = groups(t); fill(t, (x, r, may) => {
    if (x.XCPDK) return; const own = !fixed.has(x[key]) && !both.has(x.ADRNR), india = x.LAND1 === 'IN', parts = PARTS[x.ORT01], family = up(x.NAME1.split(' ')[0].replace(/[^A-Za-z]/g, ''), 8), s = {}, box = String(r.int(1001, 9890));
    if (own && may('NAME2', 0.12)) s.NAME2 = india ? r.pick(['Unit 2', 'Works', 'Regd. Office', 'Sales Depot', `${x.ORT01} Branch`, 'Spares Division']) : x.LAND1 === 'DE' ? r.pick(['Zentraleinkauf', 'Niederlassung Nord', 'Werk 2', 'Buchhaltung']) : r.pick(['Export Department', 'Accounts Payable', 'Head Office']);
    if (s.NAME2) s.MCOD2 = up(s.NAME2, 25); if (own && parts && may('ORT02', 0.45)) s.ORT02 = r.pick(parts).replace('-', ' '); if (own && may('PFACH', india ? 0.04 : 0.35)) { s.PFACH = box; if (x.PSTLZ) s.PSTL2 = x.PSTLZ; }
    if (own && !x.TELFX && may('TELFX', (x.ERDAT || '') < '20180101' ? 0.4 : 0.08)) s.TELFX = phone(r, x.TELF1); if (own && same.get(x.NAME1.split(' ')[0]) > 1 && may('KONZS', 0.4)) s.KONZS = family;
    adrc(x, { NAME2: s.NAME2, CITY2: s.ORT02, PO_BOX: s.PFACH, POST_CODE2: s.PSTL2, FAX_NUMBER: s.TELFX, ...(india && may('STR_SUPPL1', 0.12) && { STR_SUPPL1: r.pick(['Near Octroi Naka', 'Opp. MSEB office', 'Behind petrol pump', 'Near ST stand', 'Opp. weighbridge']) }), ...(may('SORT2', 0.15) && { SORT2: up(x.ORT01, 20) }) }); return s;
  }); };
  general('LFA1', 'LIFNR'); general('KNA1', 'KUNNR'); clerks(sys);

  // Vendors
  const zones = new Set(db.select('TZONE', { LAND1: 'IN' }, { fields: ['ZONE1'] }).map(z => z.ZONE1)), land = new Map(q('SELECT "LIFNR" k,"LAND1" l,"NAME1" n,"TELF1" t,"TELFX" f,"REGIO" r,"KTOKK" g FROM "LFA1" WHERE "MANDT"=?').map(x => [x.k, x])), lines = new Map(q('SELECT "LIFNR" k,COUNT(*) n FROM "EINA" WHERE "MANDT"=? GROUP BY 1').map(x => [x.k, x.n])), bank = { 1000: 'SHKN1', 2000: 'DKVB1', 3000: 'ELBU1', 4000: 'GODV1', 5000: 'KRSV1' };
  const seller = k => contact(root.fork('seller/' + k), land.get(k)?.l), ours = k => { const r = root.fork('ours/' + k); return r.pick([() => 'C' + r.int(1001, 98999), () => String(r.int(200100, 899999)), () => 'RAVI' + pad(r.int(1, 99), 2), () => 'D-' + r.int(100, 999)])(); };
  fill('LFA1', (x, r, may) => ({ LZONE: x.LAND1 === 'IN' && zones.has('IN' + x.REGIO) && may('LZONE', 0.3) && 'IN' + x.REGIO, REVDB: ['ZDOM', 'ZIMP', 'ZDEU'].includes(x.KTOKK) && lines.get(x.LIFNR) > 1 && may('REVDB', 0.4) && addDays(eve, -r.int(20, 700)) }));
  fill('LFB1', (x, r, may) => {
    const v = land.get(x.LIFNR), old = v?.g === 'ZOLD', clerk = PAYABLES[x.BUKRS], share = old ? 0.3 : 1; if (!v) return; const letter = up(v.n, 1).charCodeAt(0) - 65, name = may('ZSABE', 0.4 * share);
    return { BUSAB: clerk && may('BUSAB', 0.85 * share) && clerk[Math.min(clerk.length - 1, Math.max(0, Math.floor(letter * clerk.length / 26)))], EIKTO: may('EIKTO', 0.4 * share) && ours(x.LIFNR), ZSABE: name && seller(x.LIFNR).slice(0, 15), TLFNS: name && r.chance(0.6) && phone(r, v.t), TLFXS: !old && may('TLFXS', 0.1) && phone(r, v.t), INTAD: !old && !fixed.has(x.LIFNR) && may('INTAD', 0.35) && mailbox(r, v.n),
      HBKID: !old && has(sys, 'T012', { BUKRS: x.BUKRS, HBKID: bank[x.BUKRS] || '' }) && may('HBKID', x.BUKRS === '3000' ? 0.8 : 0.35) && bank[x.BUKRS], XAUSZ: !old && may('XAUSZ', 0.12) && r.pick(['1', '2', '2', '2']), KVERM: may('KVERM', 0.08) && r.pick(['Bills by courier only', 'Discount if paid in 10 days', 'Sends statement every quarter', 'Call before payment', 'Old account 40211']) };
  });
  fill('LFM1', (x, r, may) => {
    const v = land.get(x.LIFNR), n = lines.get(x.LIFNR) || 0, abroad = v && v.l !== 'IN' && x.EKORG !== '3000', confirms = may('KZABS', abroad ? 0.7 : 0.3), air = root.fork('air/' + x.LIFNR).chance(0.35); if (!v) return;
    return { VERKF: may('VERKF', 0.5) && seller(x.LIFNR), EIKTO: may('EIKTO', 0.25) && ours(x.LIFNR), MINBW: may('MINBW', 0.1) && r.pick([2500, 5000, 10000, 25000]) / (x.WAERS === 'INR' ? 1 : 50), LFABC: may('LFABC', 0.65) && (n > 12 ? 'A' : n > 3 ? 'B' : 'C'), KZABS: confirms && 'X', BSTAE: confirms && r.chance(0.8) && '0001', PLIFZ: may('PLIFZ', 0.3) && (abroad ? r.int(6, 12) * 7 : r.pick([3, 5, 7, 10, 14])), ...(abroad && has(sys, 'T615', { LAND1: 'IN', ZOLLA: air ? 'INBOM4' : 'INNSA1' }) && may('EXPVZ', 0.7) && { EXPVZ: air ? '4' : '1', ZOLLA: air ? 'INBOM4' : 'INNSA1' }) };
  });

  // Customers. The biggest are A.
  const size = new Map((sys.master.sales?.customers || []).map(x => [x.kunnr, x])), rank = new Map([...size.values()].filter(x => x.share).sort((a, b) => b.share - a.share).map((x, i, l) => [x.kunnr, i / l.length])), who = new Map(q('SELECT "KUNNR" k,"LAND1" l,"NAME1" n,"TELF1" t,"KTOKD" g FROM "KNA1" WHERE "MANDT"=?').map(x => [x.k, x]));
  const code = k => { const r = root.fork('vendorcode/' + k); return r.pick([() => String(r.int(100200, 799999)), () => 'V' + r.int(1000, 9999), () => 'RP' + r.int(10, 99)])(); };
  fill('KNA1', (x, r, may) => {
    if (x.XCPDK || x.KTOKD === '0012') return; const oem = x.KTOKD === 'ZOEM', big = 1 - (rank.get(x.KUNNR) ?? 0.8), y = Math.min(year - 1, Math.max(2014, +(x.ERDAT || '2014').slice(0, 4))), s = {}, known = may('UMSA1', oem ? 0.5 : 0.25);
    if (known) Object.assign(s, { UMSA1: String(Math.round((big + 0.1) * r.int(20, 400)) * 100000), UMJAH: String(r.int(y - 1, y)), ...(!x.UWAER && { UWAER: x.LAND1 === 'IN' ? 'INR' : 'EUR' }) }); if (known ? r.chance(0.6) : may('JMZAH', 0.06)) Object.assign(s, { JMZAH: pad(Math.max(2, Math.round((big + 0.05) * r.int(8, oem ? 900 : 90))), 6), JMJAH: String(y) });
    if ((oem || x.KTOKD === 'ZDEU') && may('BBBNR', 0.2)) Object.assign(s, { BBBNR: (x.LAND1 === 'DE' ? '40' : '89') + r.int(10000, 99999), BBSNR: pad(r.int(1, 99999), 5), BUBKZ: String(r.int(1, 9)) }); return s;
  });
  fill('KNB1', (x, r, may) => {
    const v = who.get(x.KUNNR), oem = v?.g === 'ZOEM', name = may('ZSABE', 0.35), insured = v?.g === 'ZEXP' && may('VRSNR', 0.6); if (!v || v.g === 'CPD') return;
    return { EIKTO: may('EIKTO', oem ? 0.75 : 0.1) && code(x.KUNNR), ZSABE: name && contact(r, v.l).slice(0, 15), TLFNS: name && r.chance(0.6) && phone(r, v.t), TLFXS: may('TLFXS', 0.08) && phone(r, v.t), INTAD: may('INTAD', 0.35) && mailbox(r, v.n), XAUSZ: may('XAUSZ', 0.45) && (r.chance(0.12) ? '1' : '2'), KVERM: may('KVERM', 0.07) && r.pick(['Pays only on statement', 'Bills in triplicate', 'Cheque collected on Fridays', 'PDC customer']),
      ...(insured && { VRSNR: 'ECGC' + r.int(10000, 99999), VLIBB: r.pick([25, 40, 50, 75, 100]) * 100000, VRSPR: 90, VERDT: addDays(`${year + r.int(0, 1)}0401`, -1) }) };
  });
  fill('KNVV', (x, r, may) => {
    const v = who.get(x.KUNNR), k = rank.get(x.KUNNR), india = x.VKORG === '1000'; if (!v || v.g === 'CPD' || v.g === '0012') return;
    return { KONDA: may('KONDA', 0.7) && (v.g === 'ZOEM' ? '02' : '01'), KVGR1: may('KVGR1', 0.75) && (k < 0.12 ? '001' : k < 0.5 ? '002' : '003'), KVGR2: india && may('KVGR2', 0.45) && (v.g === 'ZOEM' ? '002' : r.weighted([['001', 4], ['003', 4], ['004', 2]])), KLABC: may('KLABC', 0.6) && (k < 0.12 ? 'A' : k < 0.4 ? 'B' : 'C'), EIKTO: may('EIKTO', v.g === 'ZOEM' ? 0.7 : 0.08) && code(x.KUNNR), CHSPL: may('CHSPL', 0.6) && 'X' };
  });
  fill('KNVK', (x, r, may) => { const sex = WOMEN.has(x.NAMEV); return { ANRED: may('ANRED', 0.6) && (x.NAMEV === 'Kiran' ? '' : sex ? 'Ms.' : 'Mr.'), PARGE: may('PARGE', 0.35) && x.NAMEV !== 'Kiran' && (sex ? '2' : '1'), PARLA: may('PARLA', 0.6) && 'E', PARAU: may('PARAU', 0.12) && r.pick(['Speaks Marathi and Hindi', 'Reach before lunch', 'Handles repeat orders', 'On leave in May', 'Ask for extension 21']), ...(may('MOAB1', 0.06) && Object.fromEntries(w('MO DI MI DO FR').flatMap(d => [[d + 'AB1', '100000'], [d + 'BI1', '130000']]))) }; });

  // Materials
  const text = new Map(q(`SELECT "MATNR" k,"MAKTX" t FROM "MAKT" WHERE "MANDT"=? AND "SPRAS"='E'`).map(x => [x.k, x.t])), source = new Map(); for (const x of db.select('EINA', {}, { order: 'INFNR', fields: ['INFNR', 'MATNR', 'LIFNR'] })) if (!source.has(x.MATNR)) source.set(x.MATNR, x);
  const TRADED = ['ERSA', 'ROH', 'HAWA', 'HIBE'], OWN = ['FERT', 'HALB', 'KMAT'];
  fill('MARA', (x, r, may) => {
    const m = { ...x, MAKTX: text.get(x.MATNR) || '' }, own = OWN.includes(x.MTART), v = source.get(x.MATNR)?.LIFNR, oil = OIL.test(m.MAKTX), part = TRADED.includes(x.MTART) && !oil && /^0[128]/.test(x.MATKL) && x.MATKL !== '01001' && x.MATKL !== '01002' && external(m) !== '31161500' && may('MFRPN', x.MTART === 'ERSA' ? 0.45 : 0.12);
    return { LABOR: own && may('LABOR', 0.65) && (/motor/i.test(m.MAKTX) ? '002' : '001'), EXTWG: may('EXTWG', 0.45) && external(m),
      ...(part && { MFRPN: partNumber(r, m), MFRNR: v && r.chance(0.35) && v }), ...(oil && may('ILOOS', 0.5) && { ILOOS: 'X', KZUMW: 'X' }), BEHVO: oil ? may('BEHVO', 0.6) && '03' : x.MTART === 'HALB' && may('BEHVO', 0.3) && r.pick(['01', '02', '02']),
      GROES: x.LAENG && may('GROES', 0.4) && `${+x.LAENG} x ${+x.BREIT} x ${+x.HOEHE} ${x.MEABM}`, ...(x.LVORM && may('MSTAE', 0.5) && { MSTAE: '02', MSTDE: (d => d < x.ERSDA ? x.ERSDA : d)(addDays(eve, -r.int(60, 1500))) }), ...(x.VHART && may('ERGEW', 0.7) && { ERGEW: r.pick([20, 25, 40, 50]), ERGEI: 'KG', ...(+x.VOLUM && { ERVOL: x.VOLUM, ERVOE: x.VOLEH }) }) };
  });
  const type = new Map(q('SELECT "MATNR" k,"MTART" t,"MATKL" g FROM "MARA" WHERE "MANDT"=?').map(x => [x.k, x])), tariff = new Set(db.select('T604', { LAND1: 'IN' }, { fields: ['STAWN'] }).map(x => x.STAWN));
  fill('MARC', (x, r, may) => {
    const { t } = type.get(x.MATNR) || {}, own = OWN.includes(t), v = land.get(source.get(x.MATNR)?.LIFNR), from = own ? 'IN' : v?.l, origin = from && may('HERKL', own ? 0.85 : 0.3), region = db.one('T001W', { WERKS: x.WERKS })?.REGIO;
    return { HERKL: origin && from, HERKR: origin && from === 'IN' && r.chance(0.6) && (own ? region : v.r), STAWN: tariff.has(x.STEUC) && may('STAWN', own || t === 'HAWA' ? 0.6 : 0.12) && x.STEUC, KZKRI: t === 'ERSA' && may('KZKRI', x.MAABC === 'A' ? 0.4 : 0.05) && 'X', CCFIX: x.ABCIN && may('CCFIX', x.ABCIN === 'A' ? 0.4 : 0.06) && 'X', LGRAD: +x.EISBE && may('LGRAD', 0.2) && ({ A: 97, B: 95, C: 90 }[x.MAABC] || 0) };
  }, );
  fill('MBEW', (x, r, may) => { const t = type.get(x.MATNR)?.t, cost = +x.VERPR || +x.STPRS; return { ...(!x.BWTAR && ['ROH', 'VERP'].includes(t) && cost && may('ZPLP1', 0.4) && { ZPLP1: r2(cost * (1 + r.int(0, 6) / 100)), ZPLD1: `${year}0401` }) }; });
  fill('MVKE', (x, r, may) => { const t = type.get(x.MATNR)?.t; return { MVGR1: may('MVGR1', 0.8) && (t === 'KMAT' ? '002' : ['ERSA', 'HAWA'].includes(t) ? '003' : t === 'FERT' ? '001' : '') }; });

  // Info records: who sells it, from where, the last quotation
  const usual = new Set(), terms = new Map(db.select('LFM1', {}, { fields: ['LIFNR', 'EKORG', 'INCO1', 'INCO2', 'KZABS', 'BSTAE', 'VERKF'] }).map(x => [x.LIFNR + x.EKORG, x])), of = new Map();
  fill('EINA', (x, r, may) => { const v = land.get(x.LIFNR), one = !usual.has(x.MATNR) && x.MATNR && may('RELIF', 0.25); if (one) usual.add(x.MATNR); of.set(x.INFNR, x.LIFNR); return v && { VERKF: may('VERKF', 0.35) && seller(x.LIFNR), REGIO: v.l === 'IN' && x.URZLA === 'IN' && may('REGIO', 0.6) && v.r, RELIF: one && 'X' }; });
  fill('EINE', (x, r, may) => {
    const t = terms.get(of.get(x.INFNR) + x.EKORG), offer = may('ANGNR', 0.35); if (!t) return; return { ...(offer && { ANGNR: `${r.pick(['Q-', 'QTN ', 'OF/'])}${r.int(101, 9899)}`, ANGDT: addDays(x.ERDAT || eve, -r.int(2, 30)) }), ...(t.INCO1 && may('INCO1', 0.2) && { INCO1: t.INCO1, INCO2: t.INCO2 }), KZABS: t.KZABS && may('KZABS', 0.6) && 'X', BSTAE: t.BSTAE && may('BSTAE', 0.5) && t.BSTAE, MINBM: +x.NORBM > 4 && may('MINBM', 0.25) && Math.max(1, Math.floor(x.NORBM / 5)) };
  });

  // Accounts, cost centres and our own addresses. SAP writes the short account number (SAKAN) itself.
  fill('SKA1', x => ({ SAKAN: x.SAKNR.replace(/^0+/, '') })); fill('SKB1', (x, r, may) => ({ BUSAB: x.BUKRS === '1000' && (x.XOPVW || /^00001/.test(x.SAKNR)) && may('BUSAB', 0.4) && r.pick(PAYABLES[1000]) }));
  const users = new Map(q('SELECT u."BNAME" b,p."NAME_TEXT" n FROM "USR21" u JOIN "ADRP" p ON p."CLIENT"=u."MANDT" AND p."PERSNUMBER"=u."PERSNUMBER" WHERE u."MANDT"=?').map(x => [x.n.slice(0, 20), x.b])), DEPT = { F: 'PRODUCTION', H: 'AUXILIARY', V: 'SALES', W: 'ADMIN', E: 'DEVELOPMENT', L: 'MANAGEMENT', M: 'MATERIALS' };
  const heads = (x, r, may) => ({ ABTEI: may('ABTEI', 0.7) && (DEPT[x.KOSAR] || 'ACCOUNTS'), VERAK_USER: users.get(x.VERAK) }); fill('CEPC', heads);
  fill('CSKS', (x, r, may) => ({ ...heads(x, r, may), TELF1: x.BUKRS !== '3000' && may('TELF1', 0.4) && `020 5550${r.int(100, 999)}`, ...(x.WERKS && may('ORT01', 0.5) && { NAME1: db.one('T001W', { WERKS: x.WERKS })?.NAME1, ORT01: db.one('T001W', { WERKS: x.WERKS })?.ORT01, REGIO: '13' }) }));
  // Streets of our own plants and companies: numbers and names are made up like those of the vendors
  const HOME = { '0000000001': ['Gat No 412, Industrial Estate', '411019', '020 5550100'], '0000000002': ['Unit 7, Harbour Road', '400001', '022 5550200'], '0000000011': ['Gat No 412, Industrial Estate', '411019', '020 5550110'], '0000000012': ['Plot 88, Service Road', '411026', '020 5550120'], '0000000013': ['Shed 14, Dock Road', '400010', '022 5550210'], '0000000014': ['Werftweg 3', '20457', '040 5550300'], '0000000015': ['Plot 21, Station Road', '416003', '0231 5550400'], '0000000016': ['Shop 5, Main Road', '422001', '0253 5550500'] };
  for (const [n, [STREET, POST_CODE1, TEL_NUMBER]] of Object.entries(HOME)) { const a = db.one('ADRC', { ADDRNUMBER: n }); if (a && !a.STREET) db.update('ADRC', { ADDRNUMBER: n }, { STREET, MC_STREET: up(STREET, 25), ...(!a.POST_CODE1 && { POST_CODE1 }), ...(!a.TEL_NUMBER && { TEL_NUMBER }) }); }
  fill('T001W', x => { const a = HOME[x.ADRNR]; return a && { STRAS: a[0].slice(0, 30), PSTLZ: a[1] }; });
  fill('T024', (x, r) => x.EKTEL && { TEL_NUMBER: '020 5550100', TEL_EXTENS: x.EKTEL, TELFX: '020 5550199', SMTP_ADDR: r.chance(0.7) && `purchase${+x.EKGRP}@${c.name.toLowerCase().replace(/[^a-z]+/g, '-')}.example` });
  fill('EQUI', (x, r, may) => x.EQTYP === 'M' && may('BRGEW', 0.4) && { BRGEW: r.int(8, 640) * 10, GEWEI: 'KG' });
}

/* Fixed assets, when the old values are taken over (before the first day). BSTDT ordered on, LIEFE name of the supplier, INVZU note for the inventory, ORD41 and ORD42 evaluation groups (T087). */
export function assets(sys, c) {
  const { db } = sys, root = sys.rng.fork('habits/assets'), people = db.query(`SELECT DISTINCT p."PERNR" n,p."BUKRS" b FROM "PA0001" p JOIN "PA0000" s ON s."MANDT"=p."MANDT" AND s."PERNR"=p."PERNR" WHERE p."MANDT"=? AND p."ENDDA"='99991231' AND s."ENDDA"='99991231' AND s."STAT2"='3' AND p."PERSK" LIKE 'S%' ORDER BY 1`, db.mandt);
  for (const a of db.select('ANLA', {}, { order: 'BUKRS, ANLN1, ANLN2' })) { const r = root.fork(a.BUKRS + a.ANLN1 + a.ANLN2), id = { BUKRS: a.BUKRS, ANLN1: a.ANLN1, ANLN2: a.ANLN2 }, set = details(a, r, 0.55); if (Object.keys(set).length) db.update('ANLA', id, set); if (set.TXA50) db.update('ANLT', { SPRAS: 'E', ...id }, { TXA50: set.TXA50 }); const z = open(db, id, place(a, r, people)); if (Object.keys(z).length) db.update('ANLZ', { ...id, BDATU: '99991231' }, z); }
}
// A number plate or a person that is there already stays
export const open = (db, id, z) => { const now = Object.keys(z).length && db.one('ANLZ', { ...id, BDATU: '99991231' }); return now ? Object.fromEntries(Object.entries(z).filter(([f]) => !+now[f] && (f === 'PERNR' || !now[f]))) : z; };
const kept = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v));
export const details = (a, r, share) => kept({ BSTDT: !+a.BSTDT && +a.ZUGDT && a.ZUGDT > '20090101' && r.chance(share) && addDays(a.ZUGDT, -r.int(10, 120)), LIEFE: !a.LIEFE && a.HERST && r.chance(share) && a.HERST, LAND1: !a.LAND1 && a.HERST && r.chance(share * 0.8) && (a.BUKRS === '3000' ? 'DE' : 'IN'), INVZU: r.chance(0.12) && r.pick(['First floor', 'Tag missing', 'On loan', 'Shed 2', 'Shared']), TXA50: !a.TXA50 && a.TYPBZ && r.chance(0.3) && `Model ${a.TYPBZ}`,
  ORD41: !a.ORD41 && a.BUKRS !== '3000' && ['00001100', '00002000', '00003300'].includes(a.ANLKL) && r.chance(0.45) && r.pick(['NORD', 'SUED']), ORD42: /crane|hoist|lift|fork/i.test(a.TXT50) && r.chance(0.8) && 'KRAN' });
export const place = (a, r, people) => { const mine = people.filter(p => p.b === a.BUKRS); return kept({ KFZKZ: a.ANLKL === '00003100' && r.chance(0.9) && (a.BUKRS === '3000' ? `HH-RP ${r.int(100, 999)}` : `MH ${r.pick([12, 14])} ${r.pick(['AB', 'CD', 'FK', 'GR'])} ${r.int(1001, 9899)}`), PERNR: /laptop/i.test(a.TXT50) && mine.length && r.chance(0.6) && r.pick(mine).n }); };
