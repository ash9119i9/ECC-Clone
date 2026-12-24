// Settings of sales, shipping, billing, credit and dunning.
import { pad } from '../../core/util.js';
import { acc, glAccount, lines, put, range, t030 } from '../kit.js';
import { creator, REGION } from './late.js';
import { settings } from './settings.js';

// Accounts that this area adds. 800000, 140000, 171000 and the output tax accounts were there before.
// Orders on a normal working day, and the sales of a month aimed at, in rupees without tax
export const PERDAY = 25, MONTH = { 1000: 104e6, 2000: 22.5e6 };
export const INTER = 1.25; // company 2000 pays the standard cost and a quarter
export const SD = Object.fromEntries(Object.entries({
  domestic: 140000, foreign: 171000, affiliated: 141000, advances: 170000, revenue: 800000, spares: 800100, export: 800200, group: 800300, service: 804000, freight: 808000, deductions: 888000, cogs: 893015, cogsTrade: 893025, tradeStock: 310000,
  discount: 880000, shortPaid: 283100, badDebt: 209100, cgst: 175010, sgst: 175011, igst: 175012, exchange: 230000, freightOut: 474050,
}).map(([k, v]) => [k, acc(v)]));
export const KALSM = 'ZGSTIN', AREAS = [['1000', '10'], ['1000', '20'], ['1000', '40'], ['2000', '30']];

import { settings as packing } from './packing.js';
import { settings as trade } from './trade.js';
import { settings as contacts } from './contacts.js';
export function customizing(sys, c) {
  const { db } = sys, E = { SPRAS: 'E' }, r = sys.rng.fork('area/sales/customizing'), by = d => creator(c, r, d, 'basis'), it = (t, ...rows) => put(sys, t, ...rows);

  // ---- Accounts
  for (const [k, t, o] of [
    ['affiliated', 'Receivables affiliated companies', { type: 'B', fstag: 'G067', mitkz: 'D' }], ['advances', 'Down payments from customers', { type: 'B', fstag: 'G067', mitkz: 'D' }], ['tradeStock', 'Stock trading goods', { type: 'B', fstag: 'G006', ktoks: 'MAT.', auto: true }],
    ['revenue', 'Sales revenue', { cost: '11', fstag: 'G029', mwskz: '+' }], ['spares', 'Sales revenue trading goods', { cost: '11', fstag: 'G029', mwskz: '+' }], ['export', 'Revenue export', { cost: '11', fstag: 'G029', mwskz: '+' }], ['group', 'Revenue affiliated companies', { cost: '11', fstag: 'G029', mwskz: '+' }],
    ['service', 'Revenue maintenance contracts', { cost: '11', fstag: 'G029', mwskz: '+' }], ['freight', 'Freight charged to customers', { cost: '11', fstag: 'G029', mwskz: '+' }], ['deductions', 'Discounts to customers', { cost: '12', fstag: 'G029', mwskz: '+' }],
    ['freightOut', 'Freight outward', { cost: '01', mwskz: '-' }], ['cogs', 'Cost of goods sold, own products', { fstag: 'G001', auto: true }], ['cogsTrade', 'Cost of goods sold, trading goods', { fstag: 'G001', auto: true }], ['discount', 'Cash discount granted', { fstag: 'G001' }], ['shortPaid', 'Payment differences customers', { fstag: 'G001' }], ['badDebt', 'Bad debts written off', { fstag: 'G001' }],
  ]) glAccount(sys, { saknr: SD[k], text: t, ...o });
  t030(sys, 'GBB', { komok: 'VAX', bklas: '7920', s: SD.cogs }); t030(sys, 'BSX', { bklas: '3100', s: SD.tradeStock });
  for (const [k, a] of [['VAX', SD.cogsTrade], ['VBR', '403000'], ['VBO', '403000'], ['BSA', '399999'], ['VNG', '890000'], ['INV', '231000'], ['AUF', '895000']]) t030(sys, 'GBB', { komok: k, bklas: '3100', s: a });
  for (const [k, a] of [['BSV', '893010'], ['KON', '191200'], ['AUM', '281000'], ['UMB', '231500']]) t030(sys, k, { bklas: '3100', s: a });
  t030(sys, 'SKT', { bwmod: '', s: SD.discount }); t030(sys, 'ZDI', { bwmod: '', s: SD.shortPaid });
  for (const a of [SD.domestic, SD.foreign]) it('T074', { KTOPL: 'RPCA', KOART: 'D', UMSKZ: 'A', HKONT: a, SKONT: SD.advances });
  it('T074T', { ...E, KOART: 'D', SHBKZ: 'A', KTEXT: 'Dwn pmt', LTEXT: 'Down payment' });

  // ---- Organisation
  for (const [o, t, ks] of [['1000', 'Domestic sales', '2'], ['2000', 'Export sales', '2']]) {
    const co = db.one('T001', { BUKRS: o }); it('TVKO', { VKORG: o, WAERS: 'INR', BUKRS: o, ADRNR: co.ADRNR, VKOAU: o, VKOKL: '', TXNAM_ADR: 'ADRS_SENDER', TXNAM_KOP: 'ADRS_HEADER', TXNAM_FUS: 'ADRS_FOOTER', TXNAM_GRU: 'ADRS_SIGNATURE' }); it('TVKOT', { ...E, VKORG: o, VTEXT: t });
  }
  for (const [k, t] of [['10', 'Dealers'], ['20', 'Direct sales'], ['30', 'Export'], ['40', 'Service and spares']]) { it('TVTW', { VTWEG: k }); it('TVTWT', { ...E, VTWEG: k, VTEXT: t }); }
  for (const [k, t] of [['00', 'Products'], ['01', 'Spare parts'], ['02', 'Service']]) { it('TSPA', { SPART: k }); it('TSPAT', { ...E, SPART: k, VTEXT: t }); for (const [o, w] of AREAS) it('TVTA', { VKORG: o, VTWEG: w, SPART: k, VTWKU: w, SPAKU: '00', VTWKO: o === '1000' ? '10' : '30', SPAKO: '00', VKOAU: o, VTWAU: w, SPAAU: '00', KKBER: '' }); }
  // Prices of company 1000 are kept once, under channel 10. 20 and 40 refer to it (TVTA-VTWKO).
  for (const [o, w, p] of [['1000', '10', '1010'], ['1000', '10', '1020'], ['1000', '20', '1010'], ['1000', '20', '1020'], ['1000', '40', '1020'], ['1000', '40', '1010'], ['2000', '30', '2010']]) it('TVKWZ', { VKORG: o, VTWEG: w, WERKS: p });
  for (const [k, t] of [['WEST', 'Sales office West'], ['SOUT', 'Sales office South'], ['NORT', 'Sales office North'], ['EXPO', 'Export desk']]) { it('TVBUR', { VKBUR: k, ADRNR: k === 'EXPO' ? pad(2, 10) : pad(1, 10), ERNAM: by('20140318') }); it('TVKBT', { ...E, VKBUR: k, BEZEI: t }); }
  for (const [k, t] of [['100', 'Dealer desk'], ['200', 'Key accounts'], ['300', 'Service desk'], ['400', 'Export team']]) { it('TVKGR', { VKGRP: k }); it('TVGRT', { ...E, VKGRP: k, BEZEI: t }); }
  for (const p of c.plants) { const w = db.one('T001W', { WERKS: p.werks }); it('TVST', { VSTEL: p.werks, FABKL: 'IN', ADRNR: w.ADRNR, ALAND: 'IN', AZONE: 'IN' + REGION[p.werks === '2010' ? 'Mumbai' : c.town], KSCHL: 'LL00', SPRAS: 'E', ANZAL: 1, NACHA: '1', LAZBS: 'C', RIZBS: 'C' }); it('TVSTT', { ...E, VSTEL: p.werks, VTEXT: 'Shipping ' + p.name1.slice(0, 20) }); it('TVSWZ', { WERKS: p.werks, VSTEL: p.werks }); }

  // ---- Shipping: conditions, routes, zones, terms of delivery
  for (const [k, t] of [['01', 'Standard'], ['02', 'Pick up'], ['03', 'Express']]) { it('TVSB', { VSBED: k }); it('TVSBT', { ...E, VSBED: k, VTEXT: t }); }
  // A route for each pair of states, the length by road from the middle of one to the middle of the other, and one for each port abroad with the days at sea.
  const AT = { '06': [22.3, 71.6, 'Gujarat'], '07': [28.6, 77, 'Haryana'], 10: [13.6, 76.8, 'Karnataka'], 11: [10, 76.4, 'Kerala'], 12: [23, 76.6, 'Madhya Pradesh'], 13: [18.7, 74, 'Maharashtra'], 19: [30.9, 75.8, 'Punjab'], 20: [26.9, 75.8, 'Rajasthan'], 22: [11.4, 78.2, 'Tamil Nadu'], 24: [26.6, 80.6, 'Uttar Pradesh'], 25: [22.6, 88.3, 'West Bengal'], 30: [28.6, 77.2, 'Delhi'], 36: [17.4, 78.5, 'Telangana'] }, states = Object.keys(AT).sort();
  const PORTS = [['AE', 7, 'Jebel Ali', 1900], ['SG', 10, 'Singapore', 4500], ['DE', 28, 'Hamburg', 12000], ['IT', 21, 'Genoa', 8300], ['NL', 26, 'Rotterdam', 11700], ['GB', 27, 'Felixstowe', 11600], ['US', 38, 'Houston', 17500], ['JP', 24, 'Osaka', 9800]], homes = new Set([REGION[c.town], '13']);
  const road = (a, b) => { const [y1, x1] = AT[a], [y2, x2] = AT[b], f = Math.PI / 180; return a === b ? 190 : Math.round(1.27 * 6371 * Math.acos(Math.min(1, Math.sin(y1 * f) * Math.sin(y2 * f) + Math.cos(y1 * f) * Math.cos(y2 * f) * Math.cos((x1 - x2) * f))) / 10) * 10; };
  const route = (k, days, km, t, more) => { it('TVRO', { ROUTE: k, TRAZT: days, TDVZT: 1, SPFBK: 'IN', DISTZ: km, MEDST: 'KM', VSART: '01', ...more }); it('TVROT', { ...E, ROUTE: k, BEZEI: t }); };
  for (const h of homes) for (const s of states) { const km = road(h, s); route(`IN${h}${s}`, Math.max(1, Math.ceil(km / 380)), km, `${AT[h][2]} - ${AT[s][2]}`); } for (const [l, days, port, km] of PORTS) route('EXNS' + l, days + 3, km, 'Nhava Sheva - ' + port, { EXPVZ: 'X', VSART: '04' });
  for (const s of states) it('TZONE', { LAND1: 'IN', ZONE1: 'IN' + s }); for (const [l] of PORTS) it('TZONE', { LAND1: l, ZONE1: l + '01' });
  for (const home of homes) { for (const s of states) for (const v of ['01', '02', '03']) it('TROLZ', { ALAND: 'IN', AZONE: 'IN' + home, VSBED: v, TRAGR: '0001', LLAND: 'IN', LZONE: 'IN' + s, ROUTE: `IN${home}${s}` }); for (const [l] of PORTS) for (const v of ['01', '03']) it('TROLZ', { ALAND: 'IN', AZONE: 'IN' + home, VSBED: v, TRAGR: '0001', LLAND: l, LZONE: l + '01', ROUTE: 'EXNS' + l }); }
  for (const [k, o, t] of [['EXW', 'X', 'Ex works'], ['FOB', 'X', 'Free on board'], ['CIF', 'X', 'Costs, insurance & freight'], ['CFR', 'X', 'Costs and freight'], ['FCA', 'X', 'Free carrier'], ['DAP', 'X', 'Delivered at place'], ['CPT', 'X', 'Carriage paid to']]) { it('TINC', { INCO1: k, ORTOB: o }); it('TINCT', { ...E, INCO1: k, BEZEI: t }); }

  // ---- Customer groups and price lists
  for (const [k, t] of [['01', 'Dealers'], ['02', 'OEM'], ['03', 'Government'], ['04', 'Service centres'], ['05', 'Export'], ['06', 'Affiliated']]) { it('T151', { KDGRP: k }); it('T151T', { ...E, KDGRP: k, KTEXT: t }); }
  // Customer account groups. Partner numbers of the standard groups have their own ranges, ours share one.
  for (const [k, t, cpd] of [['0001', 'Sold-to party', ''], ['0002', 'Ship-to party', ''], ['0003', 'Payer', ''], ['0004', 'Bill-to party', ''], ['CPD', 'One-time customer', 'X'], ['ZDLR', 'Dealers', ''], ['ZOEM', 'Direct customers', ''], ['ZEXP', 'Export customers', ''], ['ZAFF', 'Affiliated companies', '']]) { it('T077D', { KTOKD: k, NUMKR: k === 'ZAFF' ? 'XX' : '01', XCPDS: cpd }); it('T077X', { ...E, KTOKD: k, TXT30: t }); }
  range(sys, 'DEBITOR', 'XX', 'A', 'ZZZZZZZZZZ', { ext: 'X' }); range(sys, 'PARTNER_NR', '01', '0000000001', '0000999999'); range(sys, 'PROP', '01', '0000000001', '9999999999');

  // ---- Document types. The keys are the German ones, as stored: TA is what English users see as OR.
  // type|category|internal range|item step|delivery|invoice from delivery|invoice from order|billing block|credit check|transaction group|text
  for (const [k, cat, nr, inc, lf, fkl, fka, block, credit, group, t] of lines(`TA|C|01|10|LF|F2|F2||D|0|Standard Order
SO|C|01|10|LF|F2|F2||D|0|Rush Order
KL|I|01|10|LF||||D|0|Free of Charge Del.
RE|H|06|10|LR|RE|RE|08||0|Returns
G2|K|06|10|||G2|08||0|Credit Memo Request
L2|L|06|10|||L2|08||0|Debit Memo Request
AF|A|05|10||||||1|Inquiry
AG|B|05|10||||||2|Quotation
KM|G|04|10||||||4|Quantity Contract
WV|G|04|10|||F2|||4|Service and Maint.
KB|C|01|10|LF|||||0|Consignment Fill-up
KE|C|01|10|LF|F2|F2||D|0|Consignment Issue
LP|E|04|10|LF|F2|F2|||3|Scheduling Agreement`)) {
    it('TVAK', { AUART: k, KOPGR: { A: 'AF', B: 'AG', G: 'KA', E: 'LP' }[cat] || 'TA', LFARV: lf, FKARV: fkl, FKARA: fka, NUMKI: nr, NUMKE: '02', INCPO: inc, UEVOR: 'UER1', FAKSK: block, TRVOG: group, VBTYP: cat, KLIMP: credit, CMGRA: credit ? '01' : '', KALVG: 'A', KAPPL: 'V1', KSCHL: { B: 'AN00', G: 'KO00' }[cat] || 'BA00', KALSM: 'V10000', FEHGR: { K: '14', L: '14', H: '14' }[cat] || '11', TXTGR: '01', SPAPO: cat === 'C' ? 'X' : '', DIAFE: '', PARGR: cat === 'K' || cat === 'L' ? 'KA' : 'TA', DATVO: 'X', ERNAM: 'SAP' });
    it('TVAKT', { ...E, AUART: k, BEZEI: t });
  }
  // category|invoice relevant|delivery relevant|schedule lines|pricing|returns|cost|text
  for (const [k, fk, lf, et, pr, ret, cost, t] of lines(`TAN|A||X|X||X|Standard Item
TANN|A||X|B||X|Free of Charge Item
TAS|F||X|X||X|Third Party Item
TAD|A||X|X|||Service
TAX|A||X|X|||Non-stock Item
TAC|A||X|X||X|Variant Configuratn
TAK|A||X|X||X|Make-to-ord.prod.
REN|B||X|X|X|X|Standard Item
G2N|B|||X|X||Credit for Value
L2N|B|||X|||Debit for Value
KLN|||X|B||X|Free of charge item
AFN|||X|X|||Inquiry Item
AGN|||X|X||X|Standard Item
AGC|||X|X||X|Variant Configuratn
KMN||||X|||Quantity contr. item
WVN|I|||X|||Maint. contract item
KBN|||X|||X|Consignment Fill-up
KEN|A||X|X||X|Consignment Issue
LPN|A||X|X||X|Sched. Agreem. Item`)) { it('TVAP', { PSTYV: k, FKREL: fk, PRSFD: pr, POSAR: '', LFREL: lf, ETERL: et, SHKZG: ret, EVRWR: cost ? 'X' : '', KOWRR: '', FEHGR: ['G2N', 'L2N'].includes(k) ? '28' : '20', PARGR: 'N', TXTGR: '01', GWREL: 'X', ERNAM: 'SAP', FPART: k === 'WVN' ? '02' : '', ERLRE: ['AGN', 'AGC', 'AFN', 'KMN'].includes(k) ? 'A' : '' }); it('TVAPT', { ...E, PSTYV: k, VTEXT: t }); }
  // Item category from order type and material group for item categories
  for (const [a, m, p] of lines(`TA|NORM|TAN
SO|NORM|TAN
TA|LEIS|TAD
TA|0002|TAC
TA|0001|TAK
AG|0002|AGC
RE|0002|REN
G2|0002|G2N
L2|0002|L2N
RE|NORM|REN
G2|NORM|G2N
G2|LEIS|G2N
L2|NORM|L2N
KL|NORM|KLN
AF|NORM|AFN
AG|NORM|AGN
KM|NORM|KMN
WV|LEIS|WVN
KB|NORM|KBN
KE|NORM|KEN
LP|NORM|LPN`)) it('T184', { AUART: a, MTPOS: m, PSTYV: p, ERNAM: 'SAP' });
  for (const k of ['NORM', 'LEIS', '0001', '0002']) it('TPTM', { MTPOS: k });
  it('T184', { AUART: 'TA', MTPOS: 'NORM', VWPOS: 'FREE', PSTYV: 'TANN', ERNAM: 'SAP' });
  for (const [k, v, t] of [['041', '041', 'Order/delivery requirement'], ['KSV', '050', 'Sales order with consumption']]) { it('T459A', { BEDAE: k, BEDAR: v }); it('T459W', { ...E, BEDAE: k, BDTXT: t }); it('T459K', { BEDAR: v, ATPPR: 'X', BEDSD: 'X', ...(k === 'KSV' && { ZUVKZ: '1' }) }); }
  for (const [k, mv, lf, t] of [['CP', '601', 'X', 'MRP'], ['CN', '601', 'X', 'No mat.planning'], ['CS', '', '', 'Third party'], ['DN', '651', 'X', 'Returns'], ['BN', '', '', 'No inv. management'], ['CD', '', '', 'Without delivery']]) { it('TVEP', { ETTYP: k, BWART: mv, LFREL: lf, BDART: k === 'CP' ? 'TP' : '', BEDSD: ['CP', 'CN'].includes(k) ? 'X' : '', ATPPR: ['CP', 'CN'].includes(k) ? 'X' : '', AUBST: '', FEHGR: '30', ERNAM: 'SAP' }); it('TVEPT', { ...E, ETTYP: k, VTEXT: t }); }
  for (const [k, cat, nr, t] of [['LF', 'J', '08', 'Delivery'], ['LO', 'J', '08', 'Delivery w/o ref.'], ['NL', 'J', '08', 'Replenishment dlv.'], ['LR', 'T', '09', 'Returns Delivery']]) { it('TVLK', { LFART: k, KOPGR: 'LF', NUMKI: nr, NUMKE: '18', INCPO: 10, VBTYP: cat, AUFER: 'X', DAART: 'TA', ROUTF: 'A', KAPPL: 'V2', KALSM: 'V10000', KSCHL: 'LD00', CMGRL: cat === 'J' ? '01' : '', PARGR: 'LF', TXTGR: '02', FEHGR: '31', ERNAM: 'SAP' }); it('TVLKT', { ...E, LFART: k, VTEXT: t }); }
  for (const [k, mv, pick, t] of [['TAN', '', 'X', 'J'], ['TANN', '', 'X', 'J'], ['KLN', '', 'X', 'J'], ['REN', '', '', 'T'], ['KEN', '', 'X', 'J'], ['LPN', '', 'X', 'J'], ['TAC', '', 'X', 'J'], ['TAK', '', 'X', 'J']]) it('TVLP', { PSTYV: k, MATN0: 'X', MNG0P: 'A', KOMRL: pick, LGOZW: 'X', VBTYP: t, BWART: mv, FEHGR: '35', ERNAM: 'SAP' });
  // type|category|cancelled by|transfer|key|text
  for (const [k, cat, stn, ft, t] of [['F2', 'M', 'S1', 'A', 'Invoice'], ['F1', 'M', 'S1', 'A', 'Invoice'], ['F8', 'U', '', 'A', 'Pro Forma Inv f Dlv'], ['G2', 'O', 'S2', 'A', 'Credit Memo'], ['L2', 'P', 'S1', 'A', 'Debit Memo'], ['RE', 'O', 'S2', 'A', 'Credit for Returns'], ['S1', 'N', '', 'A', 'Cancel. Invoice (S1)'], ['S2', 'S', '', 'A', 'Cancel of Cred Memo'], ['IV', '5', 'IVS', 'I', 'Intercompany Billing'], ['IVS', '6', '', 'I', 'Cancel. IB']]) {
    it('TVFK', { FKART: k, NUMKI: '19', INCPO: 1, TRVOG: k === 'F8' ? '8' : '7', VBTYP: cat, FKARTS: stn, KAPPL: 'V3', KALSM: 'V10000', KSCHL: k === 'F8' ? 'RD05' : 'RD00', KALSMC: 'KOFI00', KVSLV: '', BLART: k === 'F8' ? '' : 'RV', ORDNR_FI_S: 'B', XBLNR_FI_S: 'E', XNEGP: '', RELEP: '', KALVG: 'A', PARGK: 'FK', PARGP: 'FP', TXTGR: '03', FKTYP: '', ERNAM: 'SAP' }); it('TVFKT', { ...E, FKART: k, VTEXT: t });
  }
  it('TVFKD', { NUMKI: '19', FKDAT: '20140401' });

  // ---- Copy control. Header rows have no item category.
  const nr = (GRBED, more) => ({ GRBED, ...more });
  for (const [to, from, ps, p2, vo] of [['TA', 'AG', 'AGN', 'TAN', 'X'], ['TA', 'KM', 'KMN', 'TAN', 'X'], ['TA', 'TA', 'TAN', 'TAN', ''], ['TA', 'AG', 'AGC', 'TAC', 'X'], ['TA', 'TA', 'TAC', 'TAC', ''], ['AG', 'AF', 'AFN', 'AGN', 'X'], ['RE', 'TA', 'TAN', 'REN', ''], ['RE', 'TA', 'TAC', 'REN', ''], ['G2', 'TA', 'TAN', 'G2N', ''], ['G2', 'TA', 'TAC', 'G2N', '']]) { it('TVCPA', { AUARN: to, AUARV: from, ...nr(1, { GRUAK: 51, HINEU: 'X' }) }); it('TVCPA', { AUARN: to, AUARV: from, PSTYV: ps, PSTYN: p2, ...nr(301, { GRUAP: 151, GRUKD: 2, GRUPA: 1, POSVO: 'X', VOREF: vo, UPFLU: 'X', PLMIN: '+', KNPRS: vo ? 'C' : 'B' }) }); if (from === 'TA' && to !== 'RE') continue; it('TVCPA', { AUARN: to, AUARV: from, PSTYV: ps, ETTYV: 'CP', ETTYN: 'CP', ...nr(501, { GRUEP: 201 }) }); }
  for (const [to, ft, ps] of [['RE', 'F2', 'REN'], ['G2', 'F2', 'G2N'], ['L2', 'F2', 'L2N']]) { it('TVCPA', { AUARN: to, FKARV: ft, ...nr(1, { GRUAK: 52, HINEU: 'X' }) }); for (const own of ['TAN', 'TAC', 'TAK']) it('TVCPA', { AUARN: to, FKARV: ft, PSTYV: own, PSTYN: ps, ...nr(303, { GRUAP: 152, GRUKD: 3, GRUPA: 2, POSVO: 'X', UPFLU: 'X', PLMIN: to === 'L2' ? '+' : '-', KNPRS: 'D' }) }); }
  for (const [lf, au, ps] of [['LF', 'TA', 'TAN TANN TAX TAC TAK'], ['LF', 'SO', 'TAN TANN'], ['LF', 'KL', 'KLN'], ['LR', 'RE', 'REN'], ['LF', 'KE', 'KEN'], ['LF', 'LP', 'LPN']]) { it('TVCPL', { LFARN: lf, AUARV: au, AUBED: 1, AUZUS: 51, GRUAK: 1, GRUKD: 1, GRUPA: 1 }); for (const p of ps.split(' ')) it('TVCPL', { LFARN: lf, AUARV: au, PSTYV: p, AUBED: 101, ETBED: 102, GRUAP: 101, POSVO: '', PLMIN: '+', UPFLU: 'X' }); }
  for (const [fk, lf, au, ps, price, sign] of [['F2', 'LF', '', 'TAN', 'G', '+'], ['F2', 'LF', '', 'TANN', 'G', '+'], ['F2', 'LF', '', 'TAX', 'G', '+'], ['F2', 'LF', '', 'TAC', 'G', '+'], ['F2', 'LF', '', 'TAK', 'G', '+'], ['F8', 'LF', '', 'TAN', 'G', ''], ['F2', '', 'WV', 'WVN', 'D', '+'], ['F2', '', 'TA', 'TAD', 'G', '+'], ['RE', '', 'RE', 'REN', 'D', '-'], ['G2', '', 'G2', 'G2N', 'D', '-'], ['L2', '', 'L2', 'L2N', 'D', '+']]) { it('TVCPF', { FKARN: fk, LFARV: lf, AUARV: au, GRBED: lf ? 3 : 1, GRURK: 1, GRUKO: 1, ORDNR_FI: 'B', XBLNR_FI: 'E' }); it('TVCPF', { FKARN: fk, LFARV: lf, AUARV: au, PSTYV: ps, GRBED: lf ? 4 : 2, GRURP: 1, KNPRS: price, PLMIN: sign, FKMGK: lf ? 'B' : 'A', POSVO: 'X', PFKUR: 'C' }); }

  // ---- Blocks, reasons, incompletion
  for (const [k, t, b] of [['01', 'Credit limit', 'X'], ['02', 'Political reasons', 'X'], ['03', 'Bottleneck material', ''], ['04', 'Export papers missng', ''], ['12', 'Waiting for customer', '']]) { it('TVLS', { LIFSP: k, SPELF: 'X', SPEBE: b, SPEKO: 'X', SPEWA: 'X', SPEAU: k === '02' ? 'X' : '' }); it('TVLST', { ...E, LIFSP: k, VTEXT: t }); }
  for (const [k, t] of [['01', 'Calculation missing'], ['02', 'Complete confirm.miss'], ['03', 'Prices incomplete'], ['08', 'Check credit memo'], ['09', 'Check debit memo'], ['15', 'Check terms of paym.']]) { it('TVFS', { FAKSP: k }); it('TVFST', { ...E, FAKSP: k, VTEXT: t.slice(0, 20) }); }
  // Things that were set up once and never used
  for (const [tab, key, fields, ttab, text, name] of r.shuffle([['T151', '07', { KDGRP: '07' }, 'T151T', { KTEXT: 'Online customers' }, 'customer group'], ['T151', '08', { KDGRP: '08' }, 'T151T', { KTEXT: 'Rental customers' }, 'customer group'], ['TVBUR', 'EAST', { VKBUR: 'EAST', ADRNR: pad(1, 10), ERNAM: by('20180611') }, 'TVKBT', { VKBUR: 'EAST', BEZEI: 'Sales office East' }, 'sales office'], ['TVLS', '20', { LIFSP: '20', SPELF: 'X' }, 'TVLST', { VTEXT: 'Exhibition goods' }, 'delivery block'], ['TVFS', '20', { FAKSP: '20' }, 'TVFST', { VTEXT: 'Bonus check' }, 'billing block'], ['TVAG', '60', { ABGRU: '60', FK_ERL: 'X', KOWRR: 'Y' }, 'TVAGT', { BEZEI: 'Web shop cancellation' }, 'reason for rejection']]).slice(0, r.int(2, 4))) { const kf = Object.keys(fields)[0]; it(tab, fields); it(ttab, { ...E, [kf]: key, ...text }); sys.truth?.push({ kind: 'SETTING_UNUSED', sub: 'settings', key: `${tab}/${key}`, objects: [tab, key], fact: `The ${name} ${key} was set up for this company but never used`, expected: 'do not migrate', note: tab }); }
  for (const [k, t] of [['01', 'Delivery date too late'], ['02', 'Poor quality'], ['03', 'Too expensive'], ['04', 'Competitor better'], ['05', 'Entered twice'], ['10', 'Unreasonable request'], ['50', 'Cancelled by the customer'], ['51', 'Remaining quantity not wanted']]) { it('TVAG', { ABGRU: k, FK_ERL: 'X', KOWRR: 'Y' }); it('TVAGT', { ...E, ABGRU: k, BEZEI: t }); }

  // ---- Prices: conditions, procedure, account keys
  // type|plus or minus|calculation|class|category|access|manual|text
  const COND = lines(`PR00||C|B||PR00||Price
PN00||C|B||||Net Price
VA00||C|B||VA00||Variant Price
K004|X|A|A||K004||Material
K005|X|A|A||K005||Customer/Material
K007|X|A|A||K007||Customer Discount
HI01|X|A|A||HI01||Hierarchy
HI02|X|A|A||HI02||Hierarchy/Material
R100|X|A|A||||100% discount
RB00|X|B|A||||Discount (Value)
KF00||B|B|F|||Freight
JOCG||A|D|D|JTAX||IN: Central GST
JOSG||A|D|D|JTAX||IN: State GST
JOIG||A|D|D|JTAX||IN: Integrated GST
SKTO||A|A|E|||Cash Discount
VPRS||C|B|G|||Internal price`);
  for (const [k, neg, rech, koaid, ty, kozgf, man, t] of COND) { it('T685', { KVEWE: 'A', KAPPL: 'V', KSCHL: k, KOZGF: kozgf, DATVO: '', DTVOB: '' }); it('T685T', { ...E, KVEWE: 'A', KAPPL: 'V', KSCHL: k, VTEXT: t }); it('T685A', { KAPPL: 'V', KSCHL: k, KRECH: rech, KOAID: koaid, KNTYP: ty, KNEGA: neg, KMANU: man, KPOSI: 'X', KKOPF: ['KF00', 'RB00'].includes(k) ? 'X' : '', KSTPR: 'A', KAEND_BTR: 'X' }); }
  for (const [k, t] of [['JOCG', 'IN: Central GST'], ['JOSG', 'IN: State GST'], ['JOIG', 'IN: Integrated GST']]) { it('T685', { KVEWE: 'A', KAPPL: 'TX', KSCHL: k, KOZGF: 'JTAX' }); it('T685T', { ...E, KVEWE: 'A', KAPPL: 'TX', KSCHL: k, VTEXT: t }); it('T685A', { KAPPL: 'TX', KSCHL: k, KRECH: 'A', KOAID: 'D' }); }
  it('T685Z', { KAPPL: 'V', KSCHL: 'K007', KRECH: 'A', KONWA: '%', MXWRT: -150, GKWRT: 0 }, { KAPPL: 'V', KSCHL: 'K005', KRECH: 'A', KONWA: '%', MXWRT: -150, GKWRT: 0 });
  it('T683', { KVEWE: 'A', KAPPL: 'V', KALSM });
  // step|counter|type|from|to|subtotal|statistical|formula|key
  for (const [s, z, k, f, f2, sub, st, form, key] of lines(`11|1|PR00||||||ERL
11|2|PN00||||||ERL
12|1|VA00||||||ERL
20|0||||1|||
101|1|K004|20|||||ERS
101|2|K005|20|||||ERS
101|3|K007|20|||||ERS
101|4|HI01|20|||||ERS
101|5|HI02|20|||||ERS
105|1|RB00||||||ERS
110|1|R100|20|||||ERS
300|0||||2|||
815|1|KF00||||||ERF
899|0||||||2|
900|1|JOCG|899|||||JOC
900|2|JOSG|899|||||JOS
900|3|JOIG|899|||||JOI
920|0||||A||4|
930|1|SKTO|920|||X|9|
940|1|VPRS|||B|X||
950|0|||||X|11|`)) it('T683S', { KVEWE: 'A', KAPPL: 'V', KALSM, STUNR: s, ZAEHK: z, KSCHL: k, STUNB: f || 0, STUN2: f2 || 0, KZWIW: sub, KSTAT: st, KOFRM: form || 0, KVSL1: key });
  db.delete('T683V', { VKORG: '1000', VTWEG: '10', SPART: '00', KALVG: 'A', KALKS: '1' });
  for (const [o, w] of AREAS) for (const s of ['00', '01', '02']) for (const k of ['1', '2']) it('T683V', { VKORG: o, VTWEG: w, SPART: s, KALVG: 'A', KALKS: k, KALSM, KARTV: 'PR00' });
  for (const k of ['ERL', 'ERS', 'ERF', 'MWS', 'JOC', 'JOS', 'JOI', 'ERB']) it('T687', { KAPPL: 'V', KVSL1: k }); for (const k of ['JOC', 'JOS', 'JOI']) it('T687', { KAPPL: 'TX', KVSL1: k });
  // Revenue accounts. Customer groups 01 domestic, 02 foreign, 03 affiliated. Material groups 01 trading goods, 02 services, 03 finished products.
  it('T685', { KVEWE: 'C', KAPPL: 'V', KSCHL: 'KOFI', KOZGF: 'KOFI' }); it('T683', { KVEWE: 'C', KAPPL: 'V', KALSM: 'KOFI00' }); it('T683S', { KVEWE: 'C', KAPPL: 'V', KALSM: 'KOFI00', STUNR: 10, ZAEHK: 1, KSCHL: 'KOFI', KOBED: 3 });
  for (const o of ['1000', '2000']) for (const d of ['01', '02', '03']) for (const m of ['01', '02', '03']) for (const [key, a] of [['ERL', d === '02' ? SD.export : d === '03' ? SD.group : m === '03' ? SD.revenue : m === '02' ? SD.service : SD.spares], ['ERS', SD.deductions], ['ERF', SD.freight]]) it('C001', { KAPPL: 'V', KSCHL: 'KOFI', KTOPL: 'RPCA', VKORG: o, KTGRD: d, KTGRM: m, KVSL1: key, SAKN1: a });

  // ---- Output tax. JOCG and JOSG inside a state, JOIG between states. Rates in KONP are ten times the percentage.
  const E1 = { KVEWE: 'A', KAPPL: 'TX', KALSM: 'TAXINN' }, konh = () => { const w = { OBJECT: 'KONH', NRRANGENR: '01' }, n = Number(db.one('NRIV', w).NRLEVEL) + 1; db.update('NRIV', w, { NRLEVEL: pad(n, 20) }); return pad(n, 10); };
  for (const [s, k, key] of [[150, 'JOCG', 'JOC'], [160, 'JOSG', 'JOS'], [170, 'JOIG', 'JOI']]) it('T683S', { ...E1, STUNR: s, ZAEHK: 0, KSCHL: k, STUNB: 100, KVSL1: key });
  for (const [k, t, parts] of [['A1', 'Output GST 18% (CGST 9% + SGST 9%)', [['JOCG', 90], ['JOSG', 90]]], ['A2', 'Output GST 12% (CGST 6% + SGST 6%)', [['JOCG', 60], ['JOSG', 60]]], ['A3', 'Output GST 18% (IGST 18%)', [['JOIG', 180]]], ['A4', 'Output GST 12% (IGST 12%)', [['JOIG', 120]]]]) {
    if (db.count('T007A', { KALSM: 'TAXINN', MWSKZ: k })) continue;
    it('T007A', { KALSM: 'TAXINN', MWSKZ: k, MWART: 'A' }); it('T007S', { ...E, KALSM: 'TAXINN', MWSKZ: k, TEXT1: t });
    for (const [ks, v] of parts) { const n = konh(); it('KONH', { KNUMH: n, ERNAM: by('20170628'), ERDAT: '20170628', KVEWE: 'A', KOTABNR: 3, KAPPL: 'TX', KSCHL: ks, VAKEY: 'TAXINNIN' + k, DATAB: '20170701', DATBI: '99991231' }); it('KONP', { KNUMH: n, KOPOS: 1, KAPPL: 'TX', KSCHL: ks, STFKZ: 'A', KRECH: 'A', KBETR: v, KONWA: '%', MWSK1: k }); }
  }
  for (const [key, a] of [['JOC', SD.cgst], ['JOS', SD.sgst], ['JOI', SD.igst]]) { it('T007B', { KTOSL: key, STGRP: '1', STBKZ: '2' }); for (const k of ['A1', 'A2', 'A3', 'A4']) it('T030K', { KTOPL: 'RPCA', KTOSL: key, MWSKZ: k, KONTS: a, KONTH: a }); }
  // Tax in the sales order: country and tax classes of customer and material give the record (KOTABNR 002). The rate depends on whether the goods leave the state.
  for (const [ks, cls, v, k] of [['JOCG', '1', 90, 'A1'], ['JOSG', '1', 90, 'A1'], ['JOIG', '1', 180, 'A3'], ['JOCG', '2', 60, 'A2'], ['JOSG', '2', 60, 'A2'], ['JOIG', '2', 120, 'A4']]) { const n = konh(); it('KONH', { KNUMH: n, ERNAM: by('20170628'), ERDAT: '20170628', KVEWE: 'A', KOTABNR: 2, KAPPL: 'V', KSCHL: ks, VAKEY: 'IN1' + cls, DATAB: '20170701', DATBI: '99991231' }); it('KONP', { KNUMH: n, KOPOS: 1, KAPPL: 'V', KSCHL: ks, STFKZ: 'A', KRECH: 'A', KBETR: v, KONWA: '%', MWSK1: k }); }

  // ---- Credit control and dunning
  db.update('T014', { KKBER: '1000' }, { CTLPC: '100', KLIMK: 100000, STAFO: '000012' });
  for (const k of ['001', '002', '003', '100']) it('T691A', { CTLPC: k, KKBER: '1000' }); for (const k of ['0001', '0002']) it('T691B', { GRUPP: k, KKBER: '1000' });
  it('T047A', { MAHNA: '0001', RHYTH: 14, MIVRZ: 5, KULEP: 2, UMSKD: 'A', MAHNR: '0001', MAHNS: 4 });
  for (const [s, d, z] of [[1, 7, 0], [2, 21, 7], [3, 35, 7], [4, 60, 7]]) { it('T047B', { MAHNA: '0001', MAHNS: s, VERTG: d, ZFRST: z, XZINS: '', XPOST: s === 4 ? 'X' : '' }); it('T047C', { MAHNA: '0001', WAERS: 'INR', MAHNS: s, MAHNB: 0, MAHNG: 0 }); it('T047H', { MAHNA: '0001', WAERS: 'INR', MAHNS: s, MINBT: 1000 }); }
  for (const co of c.companies) { it('T047', { BUKRS: co.bukrs, XMABE: '', SMHNK: '1', SMHND: '1', MBUKRS: co.bukrs, XSTMV: '' }); for (const s of [1, 2, 3, 4]) it('T047E', { MAHNR: '0001', RBUKM: co.bukrs, KOART: 'D', MAHNS: s, FORNR: 'F150_DUNN_01', LISTN: 'LIST1S' }); for (const [k, t] of [['001', 'Goods damaged'], ['002', 'Price dispute'], ['003', 'Discount taken late'], ['004', 'Quantity short'], ['005', 'Reason not given']]) { it('T053R', { BUKRS: co.bukrs, RSTGR: k, XAUSB: k === '005' ? 'X' : '' }); it('T053S', { ...E, BUKRS: co.bukrs, RSTGR: k, TXT20: t, TXT40: t }); } }
  for (const [k, x] of [['A', 'A'], ['B', 'B']]) it('T040S', { MANSP: k, CHAR1: x });

  // ---- Messages: order confirmation, delivery note, invoice
  for (const [app, k, form, t] of [['V1', 'BA00', 'RVORDER01', 'Order confirmation'], ['V1', 'AN00', 'RVORDER01', 'Quotation'], ['V1', 'KO00', 'RVORDER01', 'Contract'], ['V2', 'LD00', 'RVDELNOTE', 'Delivery note'], ['V3', 'RD00', 'RVINVOICE01', 'Invoice'], ['V3', 'RD05', 'RVINVOICE01', 'Pro forma invoice']]) { it('TNAPR', { KSCHL: k, NACHA: '1', KAPPL: app, PGNAM: { V1: 'RVADOR01', V2: 'RVADDN01', V3: 'RVADIN01' }[app], RONAM: 'ENTRY', FONAM: form }); it('T685', { KVEWE: 'B', KAPPL: app, KSCHL: k, KOZGF: k }); it('T685T', { ...E, KVEWE: 'B', KAPPL: app, KSCHL: k, VTEXT: t.slice(0, 20) }); }

  // ---- Movement types and number ranges. Ten years of work are behind the counters.
  for (const [b, sh, x, t] of [['651', 'S', '', 'GD ret.del. returns'], ['652', 'H', 'X', 'GD ret.del. retn rev.'], ['653', 'S', '', 'GD returns unrestr.'], ['654', 'H', 'X', 'GD returns unr.rev.'], ['657', 'S', '', 'GD returns blocked'], ['658', 'H', 'X', 'GD returns blkd rev.'], ['453', 'H', '', 'TP returns to own'], ['454', 'S', 'X', 'TP rets to own rev.'], ['459', 'H', '', 'TP returns to blckd'], ['460', 'S', 'X', 'TP rets.to blckd rev.']]) { it('T156', { BWART: b, SHKZG: sh, XSTBW: x, KZGRU: '.', BUSTR: b }); it('T156T', { ...E, BWART: b, BTEXT: t.slice(0, 20) }); }
  for (const [n, from, to, a, b] of [['01', 1, 4999999, 172000, 235000], ['04', 40000000, 49999999, 40000000 + 380, 40000000 + 900], ['05', 20000000, 29999999, 20000000 + 4200, 20000000 + 9500], ['06', 60000000, 69999999, 60000000 + 6100, 60000000 + 9900], ['08', 80000000, 83999999, 80000000 + 181000, 80000000 + 262000], ['09', 84000000, 84999999, 84000000 + 3100, 84000000 + 5200], ['19', 90000000, 94999999, 90000000 + 195000, 90000000 + 290000], ['Z7', 95000000, 95999999, 95000000 + 2100, 95000000 + 3900]]) range(sys, 'RV_BELEG', n, pad(from, 10), pad(to, 10), { level: r.int(a, b) });
  range(sys, 'KONV', '01', '0000000001', '9999999999', { level: r.int(700000, 900000) }); range(sys, 'FPLA', '01', '0000000001', '9999999999', { level: r.int(300, 900) });
  settings(sys, c, { AREAS, KALSM }); packing(sys); trade(sys); contacts(sys);
}
