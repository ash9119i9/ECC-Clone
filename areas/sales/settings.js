// Settings behind the settings: the check tables and texts that every sales document points to, access sequences, credit checks, transport.
import { lines, put, range } from '../kit.js';

const E = { SPRAS: 'E' };
// key|text pairs into a table and its text table
const pairs = (sys, t, tt, key, field, list) => { for (const [k, text, more] of list) { put(sys, t, { [key]: k, ...more }); if (tt) put(sys, tt, { ...E, [key]: k, [field]: text }); } };
export const CREDIT_RULES = { '001': 0, '002': 0, '003': 60, 100: 0 }; // risk category -> days after which an overdue item stops new orders, 0 = not checked

export function settings(sys, c, { AREAS, KALSM }) {
  const { db } = sys, it = (t, ...rows) => put(sys, t, ...rows), text = (...a) => pairs(sys, ...a);
  // ---- Codes that stand in the documents
  text('T176', 'T176T', 'BSARK', 'VTEXT', [['TELE', 'Telephone'], ['MUEN', 'Orally'], ['SCHR', 'Written'], ['EMAI', 'E-mail'], ['PORT', 'Dealer portal'], ['EDI', 'EDI'], ['VERT', 'Sales visit']]);
  text('TVAU', 'TVAUT', 'AUGRU', 'BEZEI', [['001', 'Sales call'], ['004', 'Customer recommendation'], ['007', 'Fast delivery'], ['101', 'Poor quality'], ['102', 'Price difference'], ['103', 'Disputed invoice'], ['104', 'Damaged in transit'], ['105', 'Goodwill']]);
  text('TVKT', 'TVKTT', 'KTGRD', 'VTEXT', [['01', 'Domestic revenues'], ['02', 'Foreign revenues'], ['03', 'Affil comp revenues']]);
  text('TVKM', 'TVKMT', 'KTGRM', 'VTEXT', [['01', 'Trading goods'], ['02', 'Services'], ['03', 'Finished goods']]);
  text('T171', 'T171T', 'BZIRK', 'BZTXT', [['WEST', 'West'], ['SOUTH', 'South'], ['NORTH', 'North and east'], ['EXPORT', 'Export']]);
  text('T178', 'T178T', 'KONDM', 'VTEXT', [['01', 'Own products'], ['02', 'Spare parts'], ['03', 'Service']]); text('T189', 'T189T', 'PLTYP', 'PTEXT', [['01', 'Wholesale'], ['02', 'Retail']]);
  for (const k of ['01', '02', '03', '04', '05', '06']) it('TKUKL', { KUKLA: k });
  for (const [o, w] of AREAS) for (const s of ['00', '01', '02']) { // which office and which order type may be used in which sales area
    for (const b of o === '2000' ? ['EXPO'] : ['WEST', 'SOUT', 'NORT']) it('TVKBZ', { VKORG: o, VTWEG: w, SPART: s, VKBUR: b });
    for (const a of o === '2000' ? ['TA', 'AG', 'AF', 'RE', 'G2', 'L2', 'KL'] : ['TA', 'SO', 'KL', 'RE', 'G2', 'L2', 'AF', 'AG', 'KM', 'WV', 'KB', 'KE', 'LP']) it('TVAKZ', { VKORG: o, VTWEG: w, SPART: s, AUART: a, KOPGR: a === 'TA' ? 'TA' : '' });
  }
  for (const [b, g] of [['WEST', '100'], ['WEST', '200'], ['WEST', '300'], ['SOUT', '100'], ['SOUT', '200'], ['SOUT', '300'], ['NORT', '100'], ['NORT', '200'], ['NORT', '300'], ['EXPO', '400']]) it('TVBVK', { VKBUR: b, VKGRP: g });

  // ---- Partners: which functions there are, and which a document must have
  text('TPAR', 'TPART', 'PARVW', 'VTEXT', [['AG', 'Sold-to party', { NRART: 'KU', FEHGR: '07', HITYP: 'A' }], ['WE', 'Ship-to party', { NRART: 'KU', FEHGR: '08' }], ['RE', 'Bill-to party', { NRART: 'KU', FEHGR: '07' }], ['RG', 'Payer', { NRART: 'KU', FEHGR: '07' }], ['AP', 'Contact persons', { NRART: 'AP' }], ['SP', 'Forwarding agent', { NRART: 'LI', FEHGR: '12' }], ['ZM', 'Employee responsible', { NRART: 'PE' }]]);
  for (const [g, list] of [['AG', 'AG WE RE RG AP SP'], ['TA', 'AG WE RE RG AP SP ZM'], ['KA', 'AG WE RE RG'], ['LF', 'AG WE SP'], ['FK', 'AG RE RG WE'], ['FP', 'WE'], ['N', 'WE']]) list.split(' ').forEach((p, i) => it('TPAER', { PARGR: g, PARVW: p, PAPFL: ['AG', 'WE', 'RE', 'RG'].includes(p) && !['FP', 'N'].includes(g) ? 'X' : '', PAREI: p === 'AG' ? 'X' : '', SORTF: i + 1 }));

  // ---- How a price is found: condition tables, access sequences and where each key field comes from
  const V = { KVEWE: 'A', KAPPL: 'V' }, TX = { KVEWE: 'A', KAPPL: 'TX' }, TAB = { 304: ['VKORG VTWEG', 'MATNR'], 305: ['VKORG VTWEG KUNNR', 'MATNR'], '004': ['VKORG VTWEG', 'MATNR'], '005': ['VKORG VTWEG KUNNR', 'MATNR'], '007': ['VKORG VTWEG SPART KUNNR', ''], '064': ['VKORG VTWEG SPART HIENR', ''], '065': ['VKORG VTWEG SPART HIENR', 'MATNR'], '002': ['ALAND TAXK1', 'TAXM1'], 901: ['VKORG VTWEG', 'MATNR'] };
  for (const t of Object.keys(TAB)) it('T681', { KVEWE: 'A', KOTABNR: t, KAPPL: 'V', KOTAB: 'A' + t, SETYP: 'V', KSDAT: t === '002' ? 'X' : 'X', GESTA: '4', SAPRL: '46C' }); it('T681', { KVEWE: 'A', KOTABNR: '003', KAPPL: 'TX', KOTAB: 'A003', GESTA: '4', SAPRL: '46C' }, { KVEWE: 'C', KOTABNR: '001', KAPPL: 'V', KOTAB: 'C001', GESTA: '4', SAPRL: '46C' });
  for (const [z, tabs] of [['PR00', ['305', '304']], ['K004', ['004']], ['K005', ['005']], ['K007', ['007']], ['HI01', ['064']], ['HI02', ['065']], ['JTAX', ['002']], ['VA00', ['901']]]) {
    it('T682', { ...V, KOZGF: z }); tabs.forEach((t, i) => { const nr = { ...V, KOZGF: z, KOLNR: (i + 1) * 10 }, [top, item] = TAB[t]; it('T682I', { ...nr, KOTABNR: t, KZEXL: z === 'PR00' ? 'X' : '' }); [...top.split(' ').map(f => ['KOMK', f]), ...(item ? [['KOMP', item === 'MATNR' ? 'PMATN' : item, item]] : [])].forEach(([s, q, f = q], n) => it('T682Z', { ...nr, ZAEHK: n + 1, ZIFNA: f, QUSTR: s, QUFNA: q, FSTST: t === '305' && f === 'MATNR' ? '' : 'B' })); if (t === '901') it('T682Z', { ...nr, ZAEHK: 4, ZIFNA: 'VARCOND', QUSTR: 'KOMP', QUFNA: 'VARCOND', FSTST: 'B' }); });
  }
  it('T682', { ...TX, KOZGF: 'JTAX' }); it('T682I', { ...TX, KOZGF: 'JTAX', KOLNR: 10, KOTABNR: '003' }); ['ALAND', 'MWSKZ'].forEach((f, n) => it('T682Z', { ...TX, KOZGF: 'JTAX', KOLNR: 10, ZAEHK: n + 1, ZIFNA: f, QUSTR: 'KOMK', QUFNA: f }));
  it('T682', { KVEWE: 'C', KAPPL: 'V', KOZGF: 'KOFI' }); it('T682I', { KVEWE: 'C', KAPPL: 'V', KOZGF: 'KOFI', KOLNR: 10, KOTABNR: '001', KZEXL: 'X' }); [['KOMKCV', 'KTOPL'], ['KOMKCV', 'VKORG'], ['KOMKCV', 'KTGRD'], ['KOMPCV', 'KTGRM'], ['KOMPCV', 'KVSL1']].forEach(([s, f], n) => it('T682Z', { KVEWE: 'C', KAPPL: 'V', KOZGF: 'KOFI', KOLNR: 10, ZAEHK: n + 1, ZIFNA: f, QUSTR: s, QUFNA: f }));
  it('T683U', { ...E, ...V, KALSM, VTEXT: 'Domestic and export with GST' }, { ...E, KVEWE: 'C', KAPPL: 'V', KALSM: 'KOFI00', VTEXT: 'Account determination' });
  for (const [s, z, t] of [[11, 1, 'Price'], [12, 1, 'Surcharges for variants'], [20, 0, 'Gross value'], [300, 0, 'Net value of the goods'], [815, 1, 'Freight'], [899, 0, 'Net value'], [920, 0, 'Total'], [950, 0, 'Profit margin']]) it('T683T', { ...E, ...V, KALSM, STUNR: s, ZAEHK: z, VTEXT: t });
  for (const [app, list, t] of [['V1', ['BA00', 'AN00', 'KO00'], 'Order output'], ['V2', ['LD00'], 'Header output'], ['V3', ['RD00', 'RD05'], 'Billing output']]) { const w = { KVEWE: 'B', KAPPL: app, KALSM: 'V10000' }; it('T683', w); it('T683U', { ...E, ...w, VTEXT: t }); list.forEach((k, i) => { it('T683S', { ...w, STUNR: (i + 1) * 10, ZAEHK: 1, KSCHL: k }); it('T685B', { KAPPL: app, KSCHL: k, VSZTP: '4', NACHA: '1', PARVW: { V1: 'AG', V2: 'WE', V3: 'RE' }[app] }); }); }
  ['JOCG', 'JOSG', 'JOIG'].forEach((t, i) => { it('TSTL', { TALND: 'IN', LFDNR: i + 1, TATYP: t }); for (const k of ['0', '1']) it('TSKD', { TATYP: t, TAXKD: k }); for (const k of ['0', '1', '2']) it('TSKM', { TATYP: t, TAXKM: k }); });
  // The tax records are found through these tables
  for (const h of db.select('KONH', { KVEWE: 'A', KOTABNR: ['2', '002'], KAPPL: 'V' })) it('A002', { KAPPL: 'V', KSCHL: h.KSCHL, ALAND: 'IN', TAXK1: '1', TAXM1: h.VAKEY.slice(3, 4), DATBI: h.DATBI, DATAB: h.DATAB, KNUMH: h.KNUMH });
  for (const h of db.select('KONH', { KVEWE: 'A', KOTABNR: ['3', '003'], KAPPL: 'TX' })) if (/^TAXINNIN..$/.test(h.VAKEY)) it('A003', { KAPPL: 'TX', KSCHL: h.KSCHL, ALAND: 'IN', MWSKZ: h.VAKEY.slice(8), KNUMH: h.KNUMH });

  // ---- What must be filled in a document, and what a missing entry stops
  for (const [g, o, t] of [['07', 'E', 'Sold-to party'], ['08', 'E', 'Ship-to party'], ['11', 'A', 'Sales order'], ['12', 'E', 'Forwarding agent'], ['14', 'A', 'Credit memo'], ['20', 'B', 'Standard item'], ['28', 'B', 'Credit memo item'], ['30', 'C', 'Schedule line'], ['31', 'G', 'Delivery header'], ['35', 'H', 'Delivery item']]) { it('TVUV', { FEHGR: g, FEHOB: o }); it('TVUVT', { ...E, FEHGR: g, BEZEI: t }); it('TVUVG', { FEHOB: o }); }
  for (const [g, t, f, s, n] of [['11', 'VBKD', 'BSTKD', '10', 10], ['11', 'VBKD', 'ZTERM', '30', 20], ['11', 'VBKD', 'INCO1', '20', 30], ['14', 'VBAK', 'AUGRU', '30', 10], ['20', 'VBAP', 'NETPR', '30', 10], ['20', 'VBAP', 'MATNR', '20', 20], ['20', 'VBAP', 'WERKS', '20', 30], ['28', 'VBAP', 'NETPR', '30', 10], ['30', 'VBEP', 'WMENG', '20', 10], ['31', 'LIKP', 'ROUTE', '20', 10], ['35', 'LIPS', 'LGORT', '20', 10]]) it('TVUVF', { FEHGR: g, TBNAM: t, FDNAM: f, STATG: s, MSGKZ: 'X', SORTF: n });
  for (const [s, ...f] of [['00'], ['10', 'UVALL'], ['20', 'UVALL', 'UVVLK'], ['30', 'UVALL', 'UVFAK', 'UVPRS']]) it('TVUVS', { STATG: s, UVGEK: f.length ? 'X' : '', ...Object.fromEntries(f.map(x => [x, 'X'])) });
  for (const [k, l] of [['TAN', 'CP'], ['TANN', 'CP'], ['TAC', 'CP'], ['TAK', 'CP'], ['AGC', 'BN'], ['KLN', 'CP'], ['KEN', 'CP'], ['LPN', 'CP'], ['KBN', 'CP'], ['REN', 'DN'], ['AFN', 'BN'], ['AGN', 'BN'], ['KMN', 'BN'], ['TAD', 'CD'], ['TAX', 'CD'], ['TAS', 'CS']]) { it('TVEPZ', { PSTYV: k, ETTYP: l, ERNAM: 'SAP' }); if (l === 'CP') it('TVEPZ', { PSTYV: k, DISMM: 'ND', ETTYP: 'CN', ERNAM: 'SAP' }); }
  for (const s of ['01', '02', '03', '04', '12']) for (const l of ['LF', 'LO']) it('TVLSP', { LIFSP: s, LFART: l }); for (const s of ['01', '02', '03', '15']) for (const f of ['F1', 'F2']) it('TVFSP', { FAKSP: s, FKART: f }); it('TVFSP', { FAKSP: '08', FKART: 'G2' }, { FAKSP: '08', FKART: 'RE' }, { FAKSP: '09', FKART: 'L2' });

  // ---- Credit: groups of documents, and per risk category which checks run. 003 also looks at the oldest open item.
  for (const k of ['01', '02', '03']) it('T691D', { CRMGR_CM: k }); for (const b of ['1000', '2000']) it('T001CM', { BUKRS: b, KKBER: '1000' });
  it('T691C', { ...E, GRUPP: '0001', KKBER: '1000', GTEXT: 'Customers in India' }, { ...E, GRUPP: '0002', KKBER: '1000', GTEXT: 'Customers abroad' });
  for (const [k, days] of Object.entries(CREDIT_RULES)) it('T691F', { KKBER: '1000', CTLPC: k, CRMGR: '01', CRCRE: 'X', CMPAA: 'X', STVAW: 'X', STVLW: 'X', STREA: 'C', STSET: 'X', ...(days && { CMPAG: 'X', OITOL: days, OIREA: 'A', OISET: 'X' }) });
  it('T040T', { ...E, MANSP: 'A', TEXT1: 'Disputed' }, { ...E, MANSP: 'B', TEXT1: 'Promised to pay' });
  // Payments: differences up to 20 rupees or half a per mille are written off
  for (const b of ['1000', '2000']) { it('T043G', { BUKRS: b, BETRS: 20, BETRH: 20, PROZS: 0.1, PROZH: 0.1, TOLER: 3 }); }

  // ---- Transport: ways to send goods, transport offices, texts of documents
  text('T173', 'T173T', 'VSART', 'BEZEI', [['01', 'Truck', { VKTRA: '01' }], ['02', 'Courier', { VKTRA: '01' }], ['03', 'Train', { VKTRA: '02' }], ['04', 'Sea', { VKTRA: '03' }], ['05', 'Air', { VKTRA: '04' }]]);
  for (const [k, b, t] of [['1000', '1000', 'Transport domestic'], ['2000', '2000', 'Transport export']]) { const co = db.one('T001', { BUKRS: b }); it('TTDS', { TPLST: k, FABKL: 'IN', ADRNR: co.ADRNR, BUKRS: b, STAGEW: 'KG', STADIS: 'KM', STACUR: 'INR' }); it('TTDST', { ...E, TPLST: k, BEZEI: t }); }
  // Shipment costs: freight by weight, so much per stop, and a surcharge for diesel
  it('T683', { KVEWE: 'A', KAPPL: 'F', KALSM: 'ZFRT01' }); it('T683U', { ...E, KVEWE: 'A', KAPPL: 'F', KALSM: 'ZFRT01', VTEXT: 'Freight outward' });
  for (const [k, n, z, rech, from, t] of [['ZFRG', 10, 1, 'D', 0, 'Freight by weight'], ['ZFRS', 10, 2, 'D', 0, 'Sea freight'], ['ZFRL', 20, 1, 'B', 0, 'Loading per stop'], ['ZFRD', 30, 1, 'A', 10, 'Diesel surcharge']]) { it('T685', { KVEWE: 'A', KAPPL: 'F', KSCHL: k }); it('T685T', { ...E, KVEWE: 'A', KAPPL: 'F', KSCHL: k, VTEXT: t }); it('T685A', { KAPPL: 'F', KSCHL: k, KRECH: rech, KOAID: 'B', KNTYP: 'F', KPOSI: 'X' }); it('T683S', { KVEWE: 'A', KAPPL: 'F', KALSM: 'ZFRT01', STUNR: n, ZAEHK: z, KSCHL: k, STUNB: from, STUN2: from ? 20 : 0 }); }
  for (const p of c.plants) for (const v of ['01', '02', '03']) it('TVSTZ', { VSBED: v, LADGR: '0001', WERKS: p.werks, VSTEL: p.werks, ERNAM: 'BATCHUSER' });
  for (const [o, i, t] of lines(`VBBK|0001|Form header
VBBK|0002|Header note 1
VBBK|0012|Shipping instructions
VBBP|0001|Material sales text
VBBP|0002|Item note
MVKE|0001|Sales text
MATERIAL|GRUN|Basic data text
MATERIAL|BEST|Purchase order text
MATERIAL|PRUE|Inspection text
KNVV|0001|Sales note for customer`)) { it('TTXID', { TDOBJECT: o, TDID: i, TDSHOWNAME: 'X' }); it('TTXIT', { TDSPRAS: 'E', TDOBJECT: o, TDID: i, TDTEXT: t }); }
  // The states of India and Germany
  for (const [land, list] of [['IN', 'Andhra Pradesh|Arunachal Pradesh|Assam|Bihar|Goa|Gujarat|Haryana|Himachal Pradesh|Jammu & Kashmir|Karnataka|Kerala|Madhya Pradesh|Maharashtra|Manipur|Meghalaya|Mizoram|Nagaland|Odisha|Punjab|Rajasthan|Sikkim|Tamil Nadu|Tripura|Uttar Pradesh|West Bengal|Andaman & Nicobar|Chandigarh|Dadra & Nagar Haveli|Daman & Diu|Delhi|Lakshadweep|Puducherry|Chhattisgarh|Jharkhand|Uttarakhand|Telangana'], ['DE', 'Schleswig-Holstein|Hamburg|Lower Saxony|Bremen|Nrth Rhine Westfalia|Hesse|Rhineland Palatinate|Baden-Wuerttemberg|Bavaria|Saarland|Berlin|Brandenburg|Mecklenburg-Vorpomm.|Saxony|Saxony-Anhalt|Thuringia']]) list.split('|').forEach((t, i) => { const k = { LAND1: land, BLAND: String(i + 1).padStart(2, '0') }; it('T005S', k); it('T005U', { ...E, ...k, BEZEI: t }); });
  // Shipments: modes of transport, kinds of shipments, and the parts of the freight with the partner who is paid
  text('TVTR', 'TVTRT', 'VKTRA', 'BEZEI', [['01', 'Road', { VKTRT: '01' }], ['02', 'Rail', { VKTRT: '02' }], ['03', 'Sea', { VKTRT: '03' }], ['04', 'Air', { VKTRT: '04' }]]);
  text('TVTK', 'TVTKT', 'SHTYP', 'BEZEI', [['0001', 'Individual shipment'], ['0002', 'Collective shipment']].map(([k, t]) => [k, t, { VBTYP: '8', NUMKI: '01', ABFER: '1', ABWST: '1', BFART: '1', VSART: '01', LAUFK: '1', DTMEG: 'KG', DTMEV: 'M3', FKART: '0001' }]));
  for (const k of ['Z001', 'Z002', 'Z003']) { it('TVFT', { FKPTY: k, PARVW: 'SP', KNTTP: 'K', ABREL: 'X' }); it('TVFTK', { FKART: '0001', KOSTY: 'A', FKPTY: k }); }
  for (const p of c.plants) for (const [l, t] of [['01', 'Dock 1'], ['02', 'Dock 2']].slice(0, p.werks === '1010' ? 2 : 1)) { it('TVLA', { VSTEL: p.werks, LSTEL: l }); it('TVLAT', { ...E, VSTEL: p.werks, LSTEL: l, VTEXT: t }); }

  // ---- Texts and links of the settings above
  text('TKUKL', 'TKUKT', 'KUKLA', 'VTEXT', [['01', 'Dealers'], ['02', 'OEM'], ['03', 'Government'], ['04', 'Service centres'], ['05', 'Export'], ['06', 'Affiliated']]);
  for (const [k, t] of [['001', 'Low risk'], ['002', 'Medium risk'], ['003', 'High risk'], ['100', 'No category yet']]) it('T691T', { ...E, KKBER: '1000', CTLPC: k, RTEXT: t });
  for (const [k, t] of [['01', 'Sales orders'], ['02', 'Deliveries'], ['03', 'Goods issues']]) it('T691E', { ...E, CRMGR_CM: k, GRBEZ_CM: t }); for (const [k, days] of Object.entries(CREDIT_RULES)) it('T691G', { ...E, KKBER: '1000', CTLPC: k, CRMGR: '01', PRBEZ: days ? 'Limit and oldest open item' : 'Credit limit' });
  for (const [k, e] of [['AG', 'SP'], ['WE', 'SH'], ['RE', 'BP'], ['RG', 'PY'], ['AP', 'CP'], ['SP', 'CR']]) it('TPAUM', { ...E, PARVW: k, PABEZ: e }); // partner functions carry other letters on an English screen
  it('TPAER', { PARGR: 'WE', PARVW: 'WE', PAPFL: 'X', PAREI: 'X', SORTF: 1 }); for (const k of ['0001', '0002', '0003', '0004', 'CPD', 'ZDLR', 'ZOEM', 'ZEXP', 'ZAFF']) it('TKUPA', { KTOKD: k, PARGR: k === '0002' ? 'WE' : 'AG', KALKS: k === 'ZEXP' ? '2' : '1' });
  for (const { a } of db.query(`SELECT "KAPPL" a FROM "T681" UNION SELECT "KAPPL" FROM "T682" UNION SELECT "KAPPL" FROM "T683"`)) if (a) it('T681A', { KAPPL: a });
  for (const [k, a, z, t] of [['A', 'V', 'PR00', 'Price'], ['A', 'V', 'K004', 'Material discount'], ['A', 'V', 'K005', 'Customer/material'], ['A', 'V', 'K007', 'Customer discount'], ['A', 'V', 'HI01', 'Hierarchy'], ['A', 'V', 'HI02', 'Hierarchy/material'], ['A', 'V', 'JTAX', 'GST'], ['A', 'V', 'VA00', 'Variants'], ['A', 'TX', 'JTAX', 'GST'], ['C', 'V', 'KOFI', 'Account determination']]) it('T682T', { ...E, KVEWE: k, KAPPL: a, KOZGF: z, VTXTM: t });
  for (const [n, s, t] of [['304', 'V', 'Material'], ['305', 'V', 'Customer/material'], ['004', 'V', 'Material'], ['005', 'V', 'Customer/material'], ['007', 'V', 'Division/customer'], ['064', 'V', 'Customer hierarchy'], ['065', 'V', 'Hierarchy/material'], ['002', 'V', 'Domestic taxes'], ['901', 'V', 'Material/variant'], ['003', '', 'Tax classification']]) it('T681T', { ...E, KVEWE: 'A', KOTABNR: n, SETYP: s, VTEXT: t }); it('T681T', { ...E, KVEWE: 'C', KOTABNR: '001', VTEXT: 'Groups/account key' });
  for (const [k, a, head, item] of [['A', 'V', 'KOMK', 'KOMP'], ['A', 'TX', 'KOMK', 'KOMP'], ['A', 'F', 'KOMK', 'KOMP'], ['B', 'V1', 'KOMKBV1', 'KOMPBV1'], ['B', 'V2', 'KOMKBV2', 'KOMPBV2'], ['B', 'V3', 'KOMKBV3', 'KOMPBV3'], ['C', 'V', 'KOMKCV', 'KOMPCV']]) it('T681Z', { KVEWE: k, KAPPL: a, KOPTB: head, POSTB: item });
  for (const { k, a, f } of db.query(`SELECT DISTINCT "KVEWE" k, "KAPPL" a, "ZIFNA" f FROM "T682Z" WHERE "KAPPL" IN ('V','TX')`)) it('T681F', { KVEWE: k, KAPPL: a, KFDNA: f });
  // The information structures of sales and of credit management, updated once a month
  for (const [n, g] of [['S001', '000001'], ['S002', '000001'], ['S003', '000001'], ['S004', '000001'], ['S005', '000001'], ['S066', '000012'], ['S067', '000012']]) { it('TMC4', { MCINF: n, STABL: n, MCAPP: '01', PERIV: 'V3' }); it('TMC2', { MCINF: n, STAFO: g }); }
  range(sys, 'RV_VTTK', '01', '0000001000', '0000999999', { level: 4000 + sys.rng.fork('area/sales/settings').int(1, 900) }); range(sys, 'RV_VFKP', '01', '0000001000', '0000999999', { level: 3900 + sys.rng.fork('area/sales/settings').int(1, 900) });
}
