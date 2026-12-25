// Customers, what they buy and at which price.
import { ACC } from '../../setup/company.js';
import { addDays, fiscal, pad, r2, sum } from '../../core/util.js';
import { lines, put } from '../kit.js';
import { creator, gstCheck, has, REGION } from './late.js';
import { INTER, MONTH, SD } from './customizing.js';
import { carriers } from './carriers.js';
import { variantKey } from './pricing.js';
import { assign } from '../production/serials.js';
import { numbered } from '../production/master.js';
import { materials } from './packing.js';
import { successors } from './contacts.js';
import { tables } from '../../core/dictionary.js';

const list = s => s.trim().split(/\s+/), up = (s, n) => (s || '').toUpperCase().slice(0, n).trim();
const WORDS = list(`Abhinav Aditi Agastya Akshar Amardeep Ambika Anupam Apsara Arunodaya Ashirwad Atharva Balaram Bhagyashri Bhaskar Chamunda Chinmay Dattaguru Deepali Devashish Dinkar Durgesh Gajraj Ganadhish Gayatri Gokul Gurukrupa Hansraj Harsiddhi
Ishwari Jagdamba Jaikisan Jalaram Jayhind Kailas Kalpataru Kamdhenu Kesari Khandoba Koyna Krishnai Laxmikant Mahavir Malhari Manasi Marutinandan Mauli Meenakshi Morya Mukund Nageshwar Narmada Navjeevan Neelkanth Nishigandh Omshree Pandurang Parvati
Pawanputra Pratap Pushkar Raghuvir Rajlaxmi Rameshwar Renuka Rishabh Sahyog Sainath Samruddhi Sanskar Saraswati Satyam Shantadurga Sharada Shreyas Shrinath Somnath Sudarshan Suryodaya Swastik Tirumala Trinetra Triveni Uttam Vardhaman Vasudha Vijaylaxmi Vinayak Vishwakarma Yamuna Yashraj`);
// town|region|GST state|postal code start|dialling code|sales office
const TOWNS = lines(`Pune|13|27|4110|020|WEST
Mumbai|13|27|4000|022|WEST
Nashik|13|27|4220|0253|WEST
Nagpur|13|27|4400|0712|WEST
Solapur|13|27|4130|0217|WEST
Sangli|13|27|4164|0233|WEST
Rajkot|06|24|3600|0281|WEST
Ahmedabad|06|24|3800|079|WEST
Surat|06|24|3950|0261|WEST
Coimbatore|22|33|6410|0422|SOUT
Chennai|22|33|6000|044|SOUT
Madurai|22|33|6250|0452|SOUT
Bengaluru|10|29|5600|080|SOUT
Hubli|10|29|5800|0836|SOUT
Kochi|11|32|6820|0484|SOUT
Hyderabad|36|36|5000|040|SOUT
Kanpur|24|09|2080|0512|NORT
Lucknow|24|09|2260|0522|NORT
Delhi|30|07|1100|011|NORT
Faridabad|07|06|1210|0129|NORT
Ludhiana|19|03|1410|0161|NORT
Jaipur|20|08|3020|0141|NORT
Kolkata|25|19|7000|033|NORT
Indore|12|23|4520|0731|WEST
Bhopal|12|23|4620|0755|WEST`).map(([ort, regio, gst, pin, std, office]) => ({ ort, regio, gst, pin, std, office }));
const ABROAD = lines(`AE|Dubai||Al Noor Trading,Gulf Crescent Equipment,Dune Line Machinery|USD
AE|Sharjah||Falaj Industrial Supplies,Creekside Engineering|USD
SG|Singapore|049315|Merlion Reach Trading,Straits Harbour Equipment|USD
DE|Hamburg|20457|Elbtor Industriebedarf GmbH,Kranich Technik GmbH|EUR
DE|Leipzig|04103|Pleissetal Anlagen GmbH,Auwald Maschinen GmbH|EUR
IT|Verona|37135|Adigetto Impianti Srl,Scaligera Forniture Srl|EUR
NL|Rotterdam|3011|Maasoever Techniek BV,Delfshaven Industrie BV|EUR
GB|Hull|HU1 2AA|Humber Quay Supplies Ltd,Wolds Engineering Ltd|EUR
US|Houston TX|77002|Bayou Bend Equipment Inc,Lone Prairie Supply Inc,Gulf Bluff Industrial Inc|USD
US|Tampa FL|33602|Palmetto Shore Pumps Inc,Suncoast Fluid Works Inc|USD
JP|Osaka|5300001|Naniwa Kikai Trading,Yodogawa Setsubi|USD`).flatMap(([land, ort, pin, names, waers]) => names.split(',').map(name => ({ land, ort, pin, name, waers })));
const PRODUCT = { pump: 'Pump', valve: 'Valve', motor: 'Motor', gear: 'Gear', compressor: 'Compressor', fan: 'Fan', boiler: 'Boiler' };
// Spare parts that are bought and sold as they are: text|price|unit|groups of ten in a carton
const SPARES = lines(`Mechanical seal 25 mm|640|EA
Mechanical seal 32 mm|820|EA
Mechanical seal 45 mm|1240|EA
Ball bearing 6205 ZZ|185|EA
Ball bearing 6308 ZZ|420|EA
Ball bearing 6312 C3|960|EA
Oil seal 35x52x7|48|EA|20
Oil seal 50x72x8|66|EA|20
Gland packing 8 mm|210|M
Gland packing 12 mm|340|M
Coupling spider L-095|130|EA|10
Coupling spider L-110|190|EA|10
Flexible coupling size 2|780|EA
Flexible coupling size 4|1650|EA
Gasket set small|95|SET|10
Gasket set medium|160|SET|10
Gasket set large|290|SET
O-ring kit 30 pieces|115|SET|10
Shaft sleeve 35 mm|540|EA
Shaft sleeve 50 mm|860|EA
Key set steel|75|SET|10
Grease cartridge 400 g|230|EA|12
Synthetic oil 5 L|1450|EA
Terminal block 6 way|140|EA|10
Capacitor 25 MFD|165|EA|10
Capacitor 50 MFD|245|EA|10
Cooling fan 160 mm|310|EA
Cooling fan 200 mm|455|EA
Pressure gauge 0-10 bar|390|EA
Pressure gauge 0-25 bar|470|EA
Temperature sensor PT100|720|EA
Control cable 4 core|68|M
Starter 5 HP|2150|EA
Starter 10 HP|3480|EA
Overload relay 9-14 A|890|EA
Contactor 25 A|1120|EA
Foundation bolt set M16|260|SET
Foundation bolt set M20|385|SET
Flange kit 80 mm|980|SET
Flange kit 100 mm|1280|SET
Non-return valve 50 mm|1720|EA
Strainer 80 mm|2240|EA
Repair kit minor|1350|SET
Repair kit major|3900|SET`).map(([txt, price, meins, kar]) => ({ txt, price: +price, meins, kar: +kar || 0 }));

function gstin(r, state, name) { const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', D = '0123456789' + A, L = () => A[r.int(0, 25)], s = `${state}${L()}${L()}${L()}${/Pvt|Ltd/.test(name) ? 'C' : 'F'}${name[0].toUpperCase()}${pad(r.int(1, 9999), 4)}${L()}1Z`; return s + D[(D.indexOf(gstCheck(s)) + r.int(1, 35)) % 36]; }

// All rows of one customer. x is the plain description used by master() and by the transactions.
export function customerRows(x, { by, on, adrnr }) {
  const foreign = x.land !== 'IN', E = { ERDAT: on, ERNAM: by }, k = { KUNNR: x.kunnr }, rows = [];
  rows.push(['KNA1', { ...k, ...E, LAND1: x.land, NAME1: x.name, ORT01: x.ort, PSTLZ: x.pin, REGIO: x.regio, SORTL: x.sortl || up(x.name.replace(/[^A-Za-z0-9]/g, ''), 10), STRAS: x.street, TELF1: x.tel, ADRNR: adrnr, MCOD1: up(x.name, 25), MCOD3: up(x.ort, 25), ANRED: x.cpd ? '' : 'Company', KTOKD: x.ktokd, SPRAS: x.spras || 'E', STCD3: x.tax || '', STKZU: foreign ? '' : 'X', XCPDK: x.cpd ? 'X' : '', LZONE: foreign ? x.land + '01' : 'IN' + x.regio, KUKLA: x.kdgrp || '', VBUND: x.vbund || '', BRSCH: '', LIFNR: x.lifnr || '', AUFSD: x.aufsd || '', LIFSD: x.lifsd || '', GFORM: '', UWAER: x.waers }]);
  rows.push(['ADRC', { ADDRNUMBER: adrnr, DATE_FROM: '00010101', DATE_TO: '99991231', TITLE: x.cpd ? '' : '0003', NAME1: x.name, CITY1: x.ort, POST_CODE1: x.pin, STREET: x.street, COUNTRY: x.land, REGION: x.regio, LANGU: x.spras || 'E', SORT1: up(x.name.replace(/[^A-Za-z0-9]/g, ''), 10), TEL_NUMBER: x.tel, ADDR_GROUP: 'BP', MC_NAME1: up(x.name, 25), MC_CITY1: up(x.ort, 25), MC_STREET: up(x.street, 25), DEFLT_COMM: 'LET', TRANSPZONE: foreign ? x.land + '01' : 'IN' + x.regio, TIME_ZONE: foreign ? '' : 'INDIA', LANGU_CREA: 'E' }]);
  if (x.bukrs) {
    rows.push(['KNB1', { ...k, ...E, BUKRS: x.bukrs, AKONT: x.ktokd === 'ZAFF' ? SD.affiliated : foreign ? SD.foreign : SD.domestic, ZTERM: x.zterm, ZUAWA: '001', BUSAB: x.busab || '01', KNRZE: x.head || '', XZVER: 'X', FDGRV: 'E' + (x.vbund ? 3 : foreign ? 2 : 1), ZWELS: foreign ? '' : 'T' }]);
    if (x.ktokd !== 'ZAFF' && !x.cpd) rows.push(['KNB5', { ...k, BUKRS: x.bukrs, MAHNA: '0001', BUSAB: x.busab || '01' }]);
    if (!x.cpd) rows.push(['KNKK', { ...k, ...E, KKBER: '1000', KLIMK: x.limit || 0, CTLPC: x.risk || '100', KNKLI: x.head || x.kunnr, GRUPP: foreign ? '0002' : '0001', SBGRP: '001', UEDAT: '' }]);
  }
  if (x.vkorg) {
    const area = { ...k, VKORG: x.vkorg, VTWEG: x.vtweg, SPART: '00' };
    rows.push(['KNVV', { ...area, ...E, KALKS: foreign ? '2' : '1', KDGRP: x.kdgrp, BZIRK: { WEST: 'WEST', SOUT: 'SOUTH', NORT: 'NORTH' }[x.office] || 'EXPORT', PLTYP: '01', INCO1: x.inco1, INCO2: x.inco2, VSBED: '01', KZAZU: 'X', ANTLF: x.whole ? 1 : 9, KZTLF: x.whole ? 'C' : '', AUTLF: x.whole ? 'X' : '', WAERS: x.waers, KTGRD: x.ktgrd ?? (x.ktokd === 'ZAFF' ? '03' : foreign ? '02' : '01'), ZTERM: x.zterm, VWERK: x.plant || '', VKGRP: { 10: '100', 20: '200', 40: '300', 30: '400' }[x.vtweg], VKBUR: x.office || 'EXPO', KKBER: '1000', KURST: '', LPRIO: x.prio || '02', AWAHR: 100, AUFSD: '' }]);
    for (const f of ['AG', 'RE', 'RG', 'WE']) rows.push(['KNVP', { ...area, PARVW: f, PARZA: 0, KUNN2: x.kunnr }]); (x.shipTo || []).forEach((w, i) => rows.push(['KNVP', { ...area, PARVW: 'WE', PARZA: i + 1, KUNN2: w }]));
  }
  if (!foreign) for (const t of ['JOCG', 'JOSG', 'JOIG']) rows.push(['KNVI', { ...k, ALAND: 'IN', TATYP: t, TAXKD: '1' }]); else rows.push(['KNVI', { ...k, ALAND: 'IN', TATYP: 'JOIG', TAXKD: '0' }]);
  if (x.contact) rows.push(['KNVK', { PARNR: x.contact.nr, KUNNR: x.kunnr, NAMEV: x.contact.first, NAME1: x.contact.last, ABTNR: '0003', PAFKT: '01', TELF1: x.tel, ERDAT: on, ERNAM: by }]);
  if (x.bank) rows.push(['KNBK', { ...k, BANKS: 'IN', BANKL: x.bank.bankl, BANKN: x.bank.bankn, KOINH: x.name, BKONT: '11' }]);
  return rows;
}

/* Sales data and prices of the configurable products: a price for the smallest size, and a surcharge (VA00) for every key that the configuration can set. */
function configured({ sys, S, cond, nice }) {
  const { db } = sys, P = sys.master.production; if (!P?.configurable?.length) return; const r = sys.rng.fork('area/sales/configured'), NOW = '99991231', PERIODS = [['20240401', '20250331'], ['20250401', '20260331'], ['20260401', NOW]];
  const years = v => { let p = v / 1.05; return PERIODS.map(([a, b]) => { const x = [a, b, nice(p)]; p *= 1 + r.int(30, 60) / 1000; return x; }); };
  for (const k of P.configurable) {
    const matnr = k.x.matnr, list = k.sizes.map((_, i) => { const p = P.products.find(p => p.m?.series === k.series && p.m.step === i && !p.m.build) || P.products.find(p => p.m?.series === k.series && p.m.step === i); return p.x.price * 1.52; }), kit = l => l.map(x => x.price * r.int(150, 172) / 100), [ex, vsd, cart] = [kit(k.kits.ex), kit(k.kits.vsd), kit(k.kits.cart)], seal = r.int(38, 52) * 100;
    db.update('MARA', { MATNR: matnr }, { TRAGR: '0001', PRDHA: '0000100002' }); db.update('MARC', { MATNR: matnr }, { LADGR: '0001' }); put(sys, 'MLAN', { MATNR: matnr, ALAND: 'IN', TAXM1: '1', TAXM2: '1', TAXM3: '1' });
    for (const w of S.CH['1000']) put(sys, 'MVKE', { MATNR: matnr, VKORG: '1000', VTWEG: w, SKTOF: 'X', MTPOS: '0002', DWERK: '1010', PRODH: '0000100002', KONDM: '01', KTGRM: '03' });
    cond('PR00', 304, { VKORG: '1000', VTWEG: '10', MATNR: matnr, KFRST: '' }, '100010' + matnr, years(list[0]), { unit: 'EA' });
    const plus = { ...Object.fromEntries(list.slice(1).map((v, i) => [`SIZE_${i + 2}`, v - list[0]])), EX_SMALL: ex[0], EX_LARGE: ex[1], VSD_SMALL: vsd[0], VSD_LARGE: vsd[1], CARTRIDGE_SMALL: cart[0], CARTRIDGE_LARGE: cart[1], DUTY_HEAVY: r.int(68, 92) * 100, SEAL_DOUBLE: seal, SEAL_TANDEM: seal * 2.6, VOLT_690: 3800, COAT_EPOXY: r.int(24, 31) * 100, COAT_C5M: r.int(52, 66) * 100, CERT_31: 1500, CERT_32: r.int(80, 110) * 100, TEST_WITNESS: r.int(90, 140) * 100 };
    for (const [key, v] of Object.entries(plus)) cond('VA00', 901, { VKORG: '1000', VTWEG: '10', MATNR: matnr, VARCOND: key }, variantKey('1000', '10', matnr, key), years(v), { unit: 'EA' });
    k.price = Object.fromEntries([['', list[0]], ...Object.entries(plus)]);
  }
}

export function master(sys, c) {
  const { db } = sys, r = sys.rng.fork('area/sales/master'), truth = t => sys.truth?.push({ sub: 'master', ...t }), up1 = (o, n = 1) => { const w = { OBJECT: o, SUBOBJECT: '', NRRANGENR: '01', TOYEAR: '0000' }, v = Math.max(Number(db.one('NRIV', w).NRLEVEL), Number(db.one('NRIV', w).FROMNUMBER) - 1) + n; db.update('NRIV', w, { NRLEVEL: v }); return pad(v, 10); };
  const who = d => creator(c, r, d, 'master'), start = c.start, product = PRODUCT[c.product] || 'Machine', home = TOWNS.find(t => t.ort === c.town) || TOWNS.find(t => t.regio === REGION[c.town]);

  // ---------- Customers, first as plain objects
  const names = new Set(sys.master.vendors.map(v => v.name)), words = r.shuffle(WORDS), used = new Map(), all = [];
  const name = tail => { for (;;) { const w = r.pick(words), n = `${w} ${tail}`; if ((used.get(w) || 0) > 3 || names.has(n) || n.length > 34) continue; used.set(w, (used.get(w) || 0) + 1); names.add(n); return n; } };
  const town = () => r.chance(0.3) ? home : r.pick(TOWNS), day = (a, b) => { const d = addDays(`${r.int(a, b)}0101`, r.int(0, 364)); return d < '20140401' ? '20140401' : d; };
  const place = t => ({ land: 'IN', ort: t.ort, regio: t.regio, gst: t.gst, office: t.office, pin: t.pin + pad(r.int(1, 99), 2), tel: `${t.std} 1${pad(r.int(0, 999999), 6)}`, street: r.pick([`Shop ${r.int(1, 60)}, ${r.pick(['Market Yard', 'Station Road', 'Main Road', 'Timber Market'])}`, `Plot ${r.int(1, 400)}, ${r.pick(['Industrial Estate', 'Phase II', 'Ring Road', 'Transport Nagar'])}`, `Survey No ${r.int(1, 180)}, ${r.pick(['Bypass Road', 'Highway', 'Old Naka'])}`]) });
  const add = x => { all.push(x); return x; };
  const firm = (o, tail, extra = {}) => { const t = extra.town || town(), n = name(tail), x = { name: n, ...place(t), waers: 'INR', bukrs: '1000', vkorg: '1000', tax: gstin(r, t.gst, n), from: day(2014, 2024), busab: r.pick(['01', '01', '02', '03']), inco1: 'CPT', inco2: t.ort, plant: '1010', ...o, ...extra }; delete x.town; x.size = r.int(4, 100) ** 1.6 / 100 * (o.big || 1); return add(x); };
  const tail = (a, b) => `${r.pick(a)}${r.pick(b)}`;
  for (let i = r.int(104, 116); i > 0; i--) firm({ kind: 'dealer', ktokd: 'ZDLR', kdgrp: '01', vtweg: '10', zterm: r.weighted([['Z030', 5], ['Z045', 4], ['Z060', 2], ['Z210', 2], ['Z015', 1]]) }, tail([product + ' House', product + ' Centre', 'Sales Corporation', 'Agencies', 'Traders', 'Machinery Stores', 'Irrigation', 'Trading Co'], ['', '', ' Pvt Ltd']));
  for (let i = r.int(37, 43); i > 0; i--) firm({ kind: 'oem', ktokd: 'ZOEM', kdgrp: '02', vtweg: '20', big: 2.4, whole: r.chance(0.2), prio: '01', zterm: r.weighted([['Z045', 5], ['Z060', 4], ['Z030', 1]]) }, tail(['Process Systems', 'Engineering', 'Projects', 'Equipments', 'Agro Industries', 'Water Technologies', 'Chemicals', 'Sugar Works'], [' Pvt Ltd', ' Ltd', '']));
  for (const [n, i] of r.shuffle(['Zilla Parishad Water Works', 'Municipal Water Supply', 'Irrigation Division', 'Railway Workshop', 'Rural Water Mission', 'Public Works Stores', 'Power Station Stores', 'Port Engineering Stores', 'Ordnance Stores', 'Agricultural University', 'Dairy Federation', 'Technical Institute', 'Forest Department Stores', 'Government Hospital', 'Lift Irrigation Scheme']).slice(0, r.int(12, 15)).map((n, i) => [n, i])) { const t = r.pick(TOWNS); add({ name: `${t.ort} ${n}`.slice(0, 35), kind: 'gov', ktokd: 'ZOEM', kdgrp: '03', vtweg: '20', ...place(t), waers: 'INR', bukrs: '1000', vkorg: '1000', plant: '1010', tax: gstin(r, t.gst, n), from: day(2014, 2022), busab: '02', zterm: 'Z060', inco1: 'CPT', inco2: t.ort, size: r.int(20, 160) ** 1.4 / 60 + i % 2 }); }
  for (let i = r.int(42, 48); i > 0; i--) firm({ kind: 'service', ktokd: 'ZDLR', kdgrp: '04', vtweg: '40', big: 0.7, plant: '1020', zterm: r.weighted([['Z015', 4], ['Z030', 5], ['0001', 1]]) }, tail([product + ' Service', product + ' Repairs', 'Rewinding Works', 'Service Centre', 'Technical Services', 'Maintenance'], ['', '', ' & Co']));
  for (const a of [...ABROAD, ...ABROAD.slice(0, 12).map(x => ({ ...x, name: `${r.pick(['Northgate', 'Silverbank', 'Eastmoor', 'Harbourline', 'Redstone', 'Clearwater', 'Kestrel', 'Oakfield', 'Bluepeak', 'Ironbridge', 'Longreach', 'Stonecliff'])} ${x.name.split(' ').slice(-2).join(' ')}` }))].filter((x, i, l) => l.findIndex(y => y.name === x.name) === i)) add({ ...a, name: a.name.slice(0, 35), kind: 'export', ktokd: 'ZEXP', kdgrp: '05', vtweg: '30', vkorg: '2000', bukrs: '2000', plant: '2010', regio: '', tel: '', street: `${r.int(2, 190)} ${r.pick(['Harbour Road', 'Dock Street', 'Industrial Way', 'Mill Lane', 'Quay West'])}`, from: day(2015, 2024), zterm: r.weighted([['Z060', 5], ['Z030', 3], ['0001', 1]]), inco1: r.pick(['FOB', 'CIF', 'CFR']), inco2: 'Nhava Sheva', size: r.int(10, 100) ** 1.5 / 200, busab: '03' });
  for (const [o, w, b, p] of [['1000', '40', '1000', '1020'], ['2000', '30', '2000', '2010']]) add({ name: 'One-time customer', kind: 'once', ktokd: 'CPD', cpd: true, kdgrp: o === '1000' ? '04' : '05', vtweg: w, vkorg: o, bukrs: b, plant: p, land: 'IN', ort: home.ort, regio: home.regio, pin: '', tel: '', street: '', office: home.office, waers: 'INR', from: '20140401', zterm: '0001', inco1: 'EXW', inco2: home.ort, size: 6 });
  // Branches order and receive the goods, the head office pays (KNB1-KNRZE).
  const oems = all.filter(x => x.kind === 'oem'), groups = [];
  for (const h of r.shuffle(oems).slice(0, 4)) { const n = r.int(2, 3); for (let i = 0; i < n; i++) { const t = r.pick(TOWNS.filter(t => t.ort !== h.ort)); groups.push([h, add({ ...h, ...place(t), name: `${h.name.replace(/ (Pvt )?Ltd$/, '')}, ${t.ort}`.slice(0, 35), kind: 'branch', headOf: h, tax: gstin(r, t.gst, h.name), from: addDays(h.from, r.int(100, 1500)), size: h.size * 0.4, whole: false })]); } }
  // Delivery addresses with a number of their own
  for (const h of r.shuffle(oems.filter(x => !x.head)).slice(0, r.int(11, 15))) for (let i = r.int(1, 2); i > 0; i--) { const t = r.pick(TOWNS), s = add({ name: `${h.name.replace(/ (Pvt )?Ltd$/, '')} ${r.pick(['Works', 'Site', 'Store', 'Plant 2'])}`.slice(0, 35), kind: 'shipto', ktokd: '0002', ...place(t), waers: 'INR', from: addDays(h.from, r.int(30, 900)), tax: gstin(r, t.gst, h.name) }); (h.places ||= []).push(s); }
  // Affiliated companies have a number given by hand
  const [T1, T2] = ['1000', '2000'].map(b => db.one('T001', { BUKRS: b })), mum = TOWNS.find(t => t.ort === 'Mumbai');
  const inner = { kind: 'group', ktokd: 'ZAFF', kdgrp: '06', waers: 'INR', from: '20140401', zterm: 'Z030', inco1: 'CPT', size: 0, land: 'IN', pin: '', street: 'Corporate office' };
  const c2000 = add({ ...inner, kunnr: 'C2000', name: T2.BUTXT, ...place(mum), bukrs: '1000', vkorg: '1000', vtweg: '20', plant: '1010', inco2: 'Mumbai', vbund: 'C2000', limit: 200000000, tax: gstin(r, mum.gst, T2.BUTXT) }), c1000 = add({ ...inner, kunnr: 'C1000', name: T1.BUTXT, ...place(home), bukrs: '2000', vkorg: '2000', vtweg: '30', plant: '2010', inco2: home.ort, vbund: 'C1000', limit: 1000000, tax: gstin(r, home.gst, T1.BUTXT) });

  // Customers entered twice, and firms that only look alike
  const twins = [], alike = [], normal = r.shuffle(all.filter(x => ['dealer', 'service', 'oem'].includes(x.kind) && x.from < '20220101' && !x.places && !groups.some(g => g[0] === x)));
  for (let i = r.int(4, 7); i > 0; i--) { const v = normal.pop(), how = r.pick(['tax', 'phone', 'spelling']), d = add({ ...v, from: addDays(v.from, r.int(300, 1000)), size: v.size * 0.35, dup: v, kunnr: undefined });
    if (how === 'tax') d.name = name(v.name.split(' ').slice(1).join(' ')); else if (how === 'phone') { d.name = v.name.replace(/^(\w+)/, 'New $1').slice(0, 35); d.tax = ''; } else { d.name = v.name.replace('Centre', 'Center').replace('Corporation', 'Corpn').replace('Agencies', 'Agency').replace('Services', 'Service').replace('Traders', 'Trading'); if (d.name === v.name) d.name = v.name + '.'; }
    twins.push([v, d, { tax: 'same tax number under another trade name', phone: 'same address and telephone, tax number left out', spelling: 'same tax number and address, name written differently' }[how]]); }
  for (let i = r.int(3, 5); i > 0; i--) { const v = normal.pop(), t = r.pick(TOWNS.filter(t => t.regio !== v.regio)), d = add({ ...v, ...place(t), office: t.office, inco2: t.ort, from: day(2015, 2023), size: v.size * 0.5, tax: gstin(r, t.gst, v.name), kunnr: undefined }); d.name = v.name + (i % 2 || v.name.length > 27 ? '' : ' (India)'); alike.push([v, d]); }
  const noTax = r.shuffle(all.filter(x => x.kind === 'dealer' && !twins.flat().includes(x))).slice(0, r.int(3, 6)); for (const x of noTax) x.tax = '';
  for (const x of r.shuffle(all.filter(x => ['dealer', 'service', 'export'].includes(x.kind) && !twins.flat().includes(x) && !alike.flat().includes(x))).slice(0, r.int(9, 16))) { x.idle = true; x.size = 0; }
  for (const x of r.shuffle(all.filter(x => x.kind === 'dealer' && !x.idle && !twins.flat().includes(x))).slice(0, r.int(3, 5))) { x.idle = true; x.gone = true; x.size = 0; x.aufsd = '01'; }

  // How each one buys and pays. share: part of the sales of its company.
  const total = b => sum(all.filter(x => x.bukrs === b), x => x.size || 0), T = { 1000: total('1000'), 2000: total('2000') };
  for (const x of all) {
    x.share = x.bukrs && x.size ? x.size / T[x.bukrs] : 0; const days = { '0001': 0, Z015: 15, Z030: 30, Z045: 45, Z060: 60, Z210: 45 }[x.zterm] || 0;
    x.pay = { late: r.weighted([[0, 15], [5, 20], [12, 22], [22, 20], [40, 14], [70, 6]]) + (x.kind === 'gov' ? 35 : 0), spread: r.pick([2, 4, 8, 12]), short: r.chance(0.18), round: x.kind === 'dealer' && r.chance(0.12), disc: x.zterm === 'Z210' && r.chance(0.6) };
    if (!x.limit && x.bukrs && !x.cpd) { const need = x.share * MONTH[x.bukrs] * (days + x.pay.late * 0.8 + 50) / 30, l = need * r.pick([1.2, 1.7, 2.2, 3]); x.limit = x.idle ? r.pick([100000, 200000, 500000]) : Math.max(100000, Math.ceil(l / 50000) * 50000); x.risk = x.pay.late >= 35 ? '003' : x.pay.late >= 10 ? '002' : '001'; }
    if (x.bukrs && !x.cpd && x.kind !== 'group' && r.chance(0.55)) x.contact = { nr: up1('PARTNER_NR'), first: r.pick(['Amit', 'Sunil', 'Rakesh', 'Meera', 'Asha', 'Vijay', 'Kiran', 'Leela', 'Mohan', 'Nisha']), last: r.pick(['Desai', 'Joshi', 'Patil', 'Shah', 'Rao', 'Menon', 'Gupta', 'Bhosale', 'More', 'Iyer']) };
    if (x.land === 'IN' && x.bukrs && !x.cpd && r.chance(0.3)) x.bank = { bankl: r.pick(['SHKN0000101', 'DKVB0000214']), bankn: pad(r.int(1, 999999999), 11) };
  }
  // Numbers follow the day of creation
  const dated = all.filter(x => !x.kunnr).sort((a, b) => a.from < b.from ? -1 : a.from > b.from ? 1 : 0); let nr = Math.max(200000, Number(db.one('NRIV', { OBJECT: 'DEBITOR', NRRANGENR: '01' }).NRLEVEL) + 1); for (const x of dated) x.kunnr = pad(nr++, 10);
  db.update('NRIV', { OBJECT: 'DEBITOR', NRRANGENR: '01' }, { NRLEVEL: pad(nr - 1, 20) });
  const wrong = r.shuffle(all.filter(x => ['dealer', 'service'].includes(x.kind) && x.share > 0.001 && !twins.flat().includes(x))).slice(0, r.int(7, 10)); for (const x of wrong) x.limit *= 100;
  for (const x of all) { x.head = x.headOf?.kunnr; x.shipTo = x.places?.map(p => p.kunnr); const adrnr = up1('ADRNR'); for (const [t, row] of customerRows(x, { by: who(x.from), on: x.from, adrnr })) db.insert(t, row); x.adrnr = adrnr; if (x.head) put(sys, 'KNVH', { HITYP: 'A', KUNNR: x.kunnr, VKORG: x.vkorg, VTWEG: x.vtweg, SPART: '00', DATAB: x.from, DATBI: '99991231', HKUNNR: x.head, HVKORG: x.vkorg, HVTWEG: x.vtweg, HSPART: '00' }); }
  for (const [v, d, how] of twins) truth({ kind: 'CUSTOMER_DUP', key: `${v.kunnr}+${d.kunnr}`, objects: [v.kunnr, d.kunnr], fact: `${v.name} and ${d.name}: ${how}`, expected: 'one customer', note: 'KNA1' });
  for (const [v, d] of alike) truth({ kind: 'CUSTOMER_DUP_DECOY', key: `${v.kunnr}+${d.kunnr}`, objects: [v.kunnr, d.kunnr], fact: `${v.name} and ${d.name} have similar names but different tax numbers, towns and telephones`, expected: 'two customers', note: 'KNA1' });
  for (const x of all) if (x.land === 'IN' && !x.tax && !x.cpd) truth({ kind: 'CUSTOMER_NO_TAXID', key: x.kunnr, objects: [x.kunnr], fact: `${x.name} is in India and has no GSTIN`, expected: 'get the tax number', note: 'KNA1-STCD3' });
  for (const id of ['C1000', 'C2000']) put(sys, 'T880', { RCOMP: id }); db.update('T001W', { WERKS: '2010' }, { KUNNR: 'C2000' }); db.update('TVKO', { VKORG: '2000' }, { KUNNR: 'C2000' }); db.update('TVKO', { VKORG: '1000' }, { KUNNR: 'C1000' });
  // Company 2000 buys the products from company 1000, which is also a supplier in this system
  const IC = 'IC1000', adr = up1('ADRNR'); put(sys, 'LFA1', { LIFNR: IC, ANRED: 'Company', KTOKK: '0004', LAND1: 'IN', NAME1: T1.BUTXT, ORT01: home.ort, REGIO: home.regio, SORTL: up(T1.BUTXT.replace(/ /g, ''), 10), MCOD1: up(T1.BUTXT, 25), MCOD3: up(home.ort, 25), SPRAS: 'E', ADRNR: adr, ERDAT: '20140401', ERNAM: who('20140401'), STCD3: c1000.tax, STKZU: 'X', VBUND: 'C1000', KUNNR: 'C1000', TELF1: c1000.tel });
  put(sys, 'ADRC', { ADDRNUMBER: adr, DATE_FROM: '00010101', DATE_TO: '99991231', TITLE: '0003', NAME1: T1.BUTXT, CITY1: home.ort, COUNTRY: 'IN', REGION: home.regio, LANGU: 'E', ADDR_GROUP: 'BP', MC_NAME1: up(T1.BUTXT, 25), MC_CITY1: up(home.ort, 25), TIME_ZONE: 'INDIA', LANGU_CREA: 'E' });
  put(sys, 'LFB1', { LIFNR: IC, BUKRS: '2000', ERDAT: '20140401', ERNAM: who('20140401'), AKONT: ACC.vendor, ZTERM: 'Z030', ZWELS: 'T', ZUAWA: '012', REPRF: 'X' }); put(sys, 'LFM1', { LIFNR: IC, EKORG: '1000', ERDAT: '20140401', ERNAM: who('20140401'), WAERS: 'INR', ZTERM: 'Z030', WEBRE: '', EKGRP: '004', INCO1: 'CPT', INCO2: 'Mumbai' });

  // ---------- Materials: sales data of our own products, trading goods, one service
  put(sys, 'T023', { MATKL: '08001' }, { MATKL: '08002' }); put(sys, 'T023T', { SPRAS: 'E', MATKL: '08001', WGBEZ: 'Trading spares', WGBEZ60: 'Trading spares' }, { SPRAS: 'E', MATKL: '08002', WGBEZ: 'Maint. contracts', WGBEZ60: 'Maintenance contracts' });
  for (const [k, l, t] of [['00001', 1, product + 's'], ['0000100001', 2, 'Standard range'], ['0000100002', 2, 'Heavy range'], ['00002', 1, 'Spare parts'], ['0000200001', 2, 'Trading spares'], ['00003', 1, 'Service']]) { put(sys, 'T179', { PRODH: k, STUFE: l }); put(sys, 'T179T', { SPRAS: 'E', PRODH: k, VTEXT: t }); }
  const goods = [], CH = { 1000: ['10', '20', '40'], 2000: ['30'] };
  for (const m of sys.master.materials.filter(m => m.type === 'FERT')) goods.push({ matnr: m.matnr, txt: m.txt, meins: m.meins, kind: 'own', cost: m.price, orgs: m.werks.includes('2010') ? ['1000', '2000'] : ['1000'], werks: m.werks, tax: '1', ktgrm: '03', prodh: m.price > 45000 ? '0000100002' : '0000100001', spart: '00', from: m.from || '', weight: 1 / (1 + m.price / 25000) + r.next() * 0.4 });
  goods.sort((a, b) => a.matnr < b.matnr ? -1 : 1);
  const per = fiscal(addDays(start, -1));
  const vendors = sys.master.vendors.filter(v => !v.avoid && !v.oneTime && v.waers === 'INR' && v.group === 'ZDOM' && v.bukrs.includes('1000') && (!v.from || v.from < '20230101')).sort((a, b) => a.lifnr < b.lifnr ? -1 : 1), from = r.shuffle(vendors).slice(0, 6);
  for (const s of SPARES) {
    const { matnr, erdat: on } = numbered(db, 70001000, '04', day(2014, 2023)), by = who(on), price = r2(s.price * r.int(900, 1120) / 1000), kg = r2(Math.max(0.05, s.price / 900)), pstat = 'KVEDLB', werks = ['1010', '1020'];
    db.insert('MARA', { MATNR: matnr, ERSDA: on, ERNAM: by, VPSTA: pstat, PSTAT: pstat, MTART: 'HAWA', MBRSH: 'M', MATKL: '08001', MEINS: s.meins, BRGEW: r2(kg * 1.05), NTGEW: kg, GEWEI: 'KG', MTPOS_MARA: 'NORM', SPART: '01', TRAGR: '0001', PRDHA: '0000200001' }); db.insert('MAKT', { MATNR: matnr, SPRAS: 'E', MAKTX: s.txt, MAKTG: s.txt.toUpperCase() }); db.insert('MARM', { MATNR: matnr, MEINH: s.meins, UMREZ: 1, UMREN: 1, BRGEW: r2(kg * 1.05), GEWEI: 'KG' }); if (s.kar) db.insert('MARM', { MATNR: matnr, MEINH: 'KAR', UMREZ: s.kar, UMREN: 1 });
    for (const w of werks) { db.insert('MARC', { MATNR: matnr, WERKS: w, PSTAT: pstat, EKGRP: '002', DISMM: 'VB', DISPO: '003', DISLS: 'FX', MINBE: s.price > 1500 ? 10 : 40, BSTFE: s.price > 1500 ? 25 : 100, PLIFZ: 10, WEBAZ: 1, WZEIT: 12, BESKZ: 'F', STEUC: '84139190', PRCTR: 'PC1000', MTVFP: '02', LADGR: '0001', LGFSB: '0002', PERKZ: 'M', FHORI: '000', LFGJA: per.gjahr, LFMON: per.monat }); db.insert('MARD', { MATNR: matnr, WERKS: w, LGORT: '0002', PSTAT: 'L', ERSDA: on, LFGJA: per.gjahr, LFMON: per.monat, LGPBE: `S-${pad(r.int(1, 24), 2)}-${r.int(1, 6)}` }); db.insert('MBEW', { MATNR: matnr, BWKEY: w, BWTAR: '', VPRSV: 'V', VERPR: price, PEINH: 1, BKLAS: '3100', LFGJA: per.gjahr, LFMON: per.monat, PSTAT: 'B' }); }
    goods.push({ matnr, txt: s.txt, meins: s.meins, kar: s.kar, kind: 'spare', cost: price, orgs: ['1000'], werks, tax: s.price > 2000 ? '2' : '1', ktgrm: '01', prodh: '0000200001', spart: '01', from: on, weight: 1 / (1 + s.price / 900) + r.next() * 0.6, vendor: r.pick(from) });
  }
  const nk = { OBJECT: 'MATERIALNR', NRRANGENR: '05' }, dien = Math.max(90000000, Number(db.one('NRIV', nk).NRLEVEL) + 1), amc = { matnr: pad(dien, 18), txt: `Annual maintenance, ${product.toLowerCase()} set`, meins: 'LE', kind: 'service', cost: 0, orgs: ['1000'], werks: ['1010'], tax: '1', ktgrm: '02', prodh: '00003', spart: '02', from: '20150601', weight: 0 }; db.update('NRIV', nk, { NRLEVEL: pad(dien, 20) }); goods.push(amc);
  db.insert('MARA', { MATNR: amc.matnr, ERSDA: amc.from, ERNAM: who(amc.from), VPSTA: 'KVE', PSTAT: 'KVE', MTART: 'DIEN', MBRSH: 'M', MATKL: '08002', MEINS: 'LE', MTPOS_MARA: 'LEIS', SPART: '02', PRDHA: '00003' }); db.insert('MAKT', { MATNR: amc.matnr, SPRAS: 'E', MAKTX: amc.txt, MAKTG: amc.txt.toUpperCase() }); db.insert('MARM', { MATNR: amc.matnr, MEINH: 'LE', UMREZ: 1, UMREN: 1 }); db.insert('MARC', { MATNR: amc.matnr, WERKS: '1010', PSTAT: 'KVE', STEUC: '99871900', PRCTR: 'PC1000', DISMM: 'ND', MTVFP: 'KP' });
  // The export plant buys the products and values them at the moving average
  let plans = 0;
  for (const g of goods.filter(g => g.kind === 'own')) {
    db.update('MARA', { MATNR: g.matnr }, { TRAGR: '0001', PRDHA: g.prodh }); db.update('MARC', { MATNR: g.matnr }, { LADGR: '0001', WZEIT: 21 }); db.update('MARC', { MATNR: g.matnr, WERKS: '1010' }, { WZEIT: 10 }); // our own shop makes a pump in 6 days when the parts are there, the export plant waits longer
    if (g.werks.includes('2010')) { db.update('MARC', { MATNR: g.matnr, WERKS: '2010' }, { BESKZ: 'F', DZEIT: 0, PLIFZ: 10, LGFSB: '0002', LGPRO: '' }); db.update('MBEW', { MATNR: g.matnr, BWKEY: '2010' }, { VPRSV: 'V', VERPR: r2(g.cost * INTER), STPRS: 0, EKALR: '', HKMAT: '' }); }
    for (const w of g.werks) { const base = r.int(4, 40); if (w === '1010' && has('production')) continue; /* the plan of the factory is made there */ const p = pad(10000 + ++plans, 10); put(sys, 'MAPR', { WERKS: w, MATNR: g.matnr, PNUM1: p, PERKZ: 'M', DATUM: '20241130', UZEIT: '220000' }); put(sys, 'PROP', { PNUM1: p, HSNUM: '00', VERSP: '00', PNUM2: 1, PROPR: '', MODAW: '', ALPHA: 0.2, BETA1: 0.1, GAMMA: 0.3, DELTA: 0.3, SIGGR: 4, PERAN: 60, PERIN: 24, PERIO: 12, PEREX: 0, ANZPR: 12, GWERT: base }); }
  }
  for (const g of goods) {
    put(sys, 'MLAN', { MATNR: g.matnr, ALAND: 'IN', TAXM1: g.tax, TAXM2: g.tax, TAXM3: g.tax });
    for (const o of g.orgs) for (const w of CH[o]) if (g.kind !== 'service' || w === '20') put(sys, 'MVKE', { MATNR: g.matnr, VKORG: o, VTWEG: w, SKTOF: 'X', AUMNG: 0, LFMNG: 0, VRKME: g.kar ? 'KAR' : '', MTPOS: g.kind === 'service' ? 'LEIS' : 'NORM', DWERK: o === '2000' ? '2010' : g.kind === 'spare' ? '1020' : '1010', PRODH: g.prodh, KONDM: g.kind === 'own' ? '01' : '02', KTGRM: g.ktgrm });
  }

  // ---------- Prices. Percentages are kept ten times as large, discounts below zero.
  const NOW = '99991231', cond = (kschl, tab, key, vakey, rows, { konwa = 'INR', rech = 'C', unit } = {}) => { for (const [a, b, v] of rows) { const k = up1('KONH'), on = addDays(a, -r.int(2, 20)); db.insert('KONH', { KNUMH: k, ERNAM: who(on), ERDAT: on, KVEWE: 'A', KOTABNR: tab, KAPPL: 'V', KSCHL: kschl, VAKEY: vakey, DATAB: a, DATBI: b }); db.insert('KONP', { KNUMH: k, KOPOS: 1, KAPPL: 'V', KSCHL: kschl, STFKZ: 'A', KRECH: rech, KBETR: v, KONWA: rech === 'A' ? '%' : konwa, ...(rech === 'C' && { KPEIN: 1, KMEIN: unit, KUMZA: 1, KUMNE: 1, MEINS: unit }) }); if (tables['A' + pad(tab, 3)]) db.insert('A' + pad(tab, 3), { KAPPL: 'V', KSCHL: kschl, ...key, DATBI: b, DATAB: a, KNUMH: k }); } };
  const years = (v, f = x => x) => { const out = []; let p = v / 1.05; ['20240401', '20250401', '20260401'].forEach((a, i) => { out.push([a, i < 2 ? addDays(`${+a.slice(0, 4) + 1}0401`, -1) : NOW, f(p)]); p *= 1 + r.int(30, 65) / 1000; }); return out; }, nice = p => p > 5000 ? Math.round(p / 50) * 50 : p > 500 ? Math.round(p / 5) * 5 : Math.round(p * 2) / 2, usd = p => r2(p / 85);
  for (const g of goods) for (const o of g.orgs) { const w = CH[o][0], list = g.kind === 'service' ? 48000 : g.cost * (g.kind !== 'own' ? r.int(145, 209) : o === '2000' ? r.int(155, 167) : r.int(138, 151)) / 100; g[o] = list; cond('PR00', 304, { VKORG: o, VTWEG: w, MATNR: g.matnr, KFRST: '' }, o + w + g.matnr, years(list, o === '2000' ? usd : nice), { konwa: o === '2000' ? 'USD' : 'INR', unit: g.meins }); }
  const own = goods.filter(g => g.kind === 'own'), spare = goods.filter(g => g.kind === 'spare');
  for (const x of all) {
    if (x.kind === 'group' && x.vkorg === '1000') { for (const g of own) cond('PR00', 305, { VKORG: '1000', VTWEG: '10', KUNNR: x.kunnr, MATNR: g.matnr, KFRST: '' }, '100010' + x.kunnr.padEnd(10) + g.matnr, [['20240401', NOW, r2(g.cost * INTER)]], { unit: g.meins }); continue; }
    if (!x.vkorg || x.cpd || x.vkorg === '2000') continue;
    if (['oem', 'gov'].includes(x.kind)) x.likes = [...r.shuffle(own).slice(0, r.int(3, 6)), ...r.shuffle(spare).slice(0, r.int(2, 6))];
    if (x.kind === 'oem' && x.share > 0.004) for (const g of x.likes) { cond('PR00', 305, { VKORG: '1000', VTWEG: '10', KUNNR: x.kunnr, MATNR: g.matnr, KFRST: '' }, '100010' + x.kunnr + g.matnr, years(g['1000'] * r.int(89, 96) / 100, nice), { unit: g.meins }); if (r.chance(0.7)) put(sys, 'KNMT', { VKORG: '1000', VTWEG: x.vtweg, KUNNR: x.kunnr, MATNR: g.matnr, ERNAM: who('20230510'), ERDAT: '20230510', KDMAT: `${r.pick(['P', 'IT', 'STR-', 'M'])}${r.int(1000, 99999)}`, POSTX: up(g.txt, 40) }); }
    const pct = { dealer: r.int(4, 11), oem: r.int(4, 8), gov: r.int(2, 6), service: r.int(4, 9), branch: r.int(0, 3) }[x.kind] || 0; if (pct) cond('K007', 7, { VKORG: '1000', VTWEG: '10', SPART: '00', KUNNR: x.kunnr }, `10001000${x.kunnr}`, r.chance(0.35) ? [['20240401', '20250331', -10 * pct], ['20250401', NOW, -10 * (pct + r.pick([-1, 1, 1.5]))]] : [['20240401', NOW, -10 * pct]], { rech: 'A' });
    if (x.kind === 'dealer' && x.share > 0.005) for (const g of r.shuffle(own).slice(0, 2)) cond('K005', 5, { VKORG: '1000', VTWEG: '10', KUNNR: x.kunnr, MATNR: g.matnr }, '100010' + x.kunnr + g.matnr, [['20240601', NOW, -10 * r.int(1, 3)]], { rech: 'A' });
  }
  // Seasonal offers on some products
  for (const g of r.shuffle([...own, ...spare]).slice(0, 14)) { const a = r.pick(['20250201', '20250701', '20251001', '20260201', '20260601']); cond('K004', 4, { VKORG: '1000', VTWEG: '10', MATNR: g.matnr }, '100010' + g.matnr, [[a, addDays(a, 45), -10 * r.int(2, 6)]], { rech: 'A' }); }
  configured({ sys, S: { CH }, cond, nice }); assign(sys);
  materials(sys, [...goods, ...(sys.master.production?.configurable || []).map(k => ({ matnr: k.x.matnr, configurable: true, text: 'Configured machine' }))], who('20190617')); const later = sys.rng.fork('area/sales/later'); successors(sys, spare, Array.from({ length: later.int(3, 5) }, () => addDays(c.start, later.int(30, 560))));
  // The tariff numbers used in the materials
  const HS = { 2710: 'Lubricating and hydraulic oils', 3920: 'Plates and film of plastics', 4016: 'Articles of vulcanised rubber', 4415: 'Packing cases and pallets of wood', 4819: 'Cartons and boxes of paper or board', 7208: 'Flat-rolled products of iron or steel', 7214: 'Bars and rods of iron or steel', 7318: 'Screws, bolts, nuts and washers', 7325: 'Cast articles of iron or steel', 8207: 'Interchangeable tools', 8413: 'Pumps for liquids', 84139190: 'Parts of pumps', 8481: 'Taps, cocks and valves', 8482: 'Ball or roller bearings', 8536: 'Switches, relays, connectors', 8544: 'Insulated wire and cable', 99871900: 'Maintenance and repair services' };
  for (const { s } of db.query(`SELECT DISTINCT "STEUC" s FROM "MARC" WHERE "MANDT"=? AND "STEUC"<>'' ORDER BY 1`, db.mandt)) if (HS[s]) { put(sys, 'T604', { LAND1: 'IN', STAWN: s }); put(sys, 'T604T', { SPRAS: 'E', LAND1: 'IN', STAWN: s, TEXT1: HS[s] }); }
  sys.master.sales = { customers: all, goods, amc, spareVendors: from, vendor: IC, carriers: carriers(sys, c, up1) };
}
