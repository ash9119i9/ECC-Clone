// Customizing: everything a consultant would find in the IMG. Written straight into the tables.
import { ACC } from './company.js';
import { addDays, fiscal, pad } from '../core/util.js';
import { creator, luw } from './users.js';

const lines = s => s.trim().split('\n').map(l => l.trim().split('|').map(x => x.trim()));
// AUSP-ATCOD: 1 =, 2 >= <, 3 >= <=, 4 > <, 5 > <=, 6 <, 7 <=, 8 >, 9 >= (SAP data element ATCOD).
const GT_LE = 5, GT = 8;

// code|English|language|ISO|postal code length|currency
const COUNTRIES = lines(`IN|India|E|IND|6|INR
DE|Germany|D|DEU|5|EUR
US|USA|E|USA|10|USD
IT|Italy|I|ITA|5|EUR
CN|China|1|CHN|6|CNY
GB|United Kingdom|E|GBR|9|GBP
JP|Japan|J|JPN|8|JPY
AE|Utd.Arab Emir.|E|ARE|0|AED
SG|Singapore|E|SGP|6|SGD
NL|Netherlands|N|NLD|7|EUR`);

// internal|commercial|dimension|numerator|denominator|ISO|decimals|text. SAP's internal code for "piece" is ST, English users see PC.
const UNITS = lines(`EA|EA|AAAADL|1|1|EA|0|Each
ST|PC|AAAADL|1|1|PCE|0|Piece
KG|KG|MASS|1|1|KGM|3|Kilogram
G|G|MASS|1|1000|GRM|3|Gram
TO|TO|MASS|1000|1|TNE|3|Tonne
MG|MG|MASS|1|1000000|MGM|3|Milligram
M|M|LENGTH|1|1|MTR|3|Meter
CM|CM|LENGTH|1|100|CMT|3|Centimeter
MM|MM|LENGTH|1|1000|MMT|3|Millimeter
KM|KM|LENGTH|1000|1|KMT|3|Kilometer
L|L|VOLUME|1|1000|LTR|3|Liter
ML|ML|VOLUME|1|1000000|MLT|3|Milliliter
M3|M3|VOLUME|1|1|MTQ|3|Cubic meter
M2|M2|SURFAC|1|1|MTK|3|Square meter
KAR|CAR|AAAADL|1|1|CT|0|Carton
ROL|ROL|AAAADL|1|1|RO|0|Roll
SET|SET|AAAADL|1|1|SET|0|Set
PAA|PAA|AAAADL|1|1|PR|0|Pair
LE|AU|AAAADL|1|1|C62|0|Activity unit
STD|H|TIME|3600|1|HUR|1|Hours
TAG|DAY|TIME|86400|1|DAY|1|Days
KWH|KWH|ENERGY|3600000|1|KWH|0|Kilowatt hours`);

// type|number range|reversal type|account types|text
const DOC_TYPES = lines(`AA|01||AMS|Asset posting
AB|01||ADKMS|Accounting document
AF|04||AS|Dep. postings
AN|01||AKMS|Net asset posting
DA|16||DS|Customer document
DG|16||DS|Customer credit memo
DR|18|DA|DS|Customer invoice
DZ|14|DA|DS|Customer payment
KA|17||KMS|Vendor document
KG|17|KA|AKMS|Vendor credit memo
KN|17||AKMS|Net vendors
KP|48||KMS|Account maintenance
KR|19|KA|AKMS|Vendor invoice
KZ|17|KA|KS|Vendor payment
ML|47||MS|ML settlement
PR|48||MS|Price change
RA|01||DS|Sub.cred.memo stlmt
RE|51||AKMS|Invoice - gross
RN|51||AKMS|Invoice - net
RV|00||DS|Billing doc.transfer
SA|01|AB|AS|G/L account document
SB|01||S|G/L account posting
SK|01||DKS|Cash document
SU|01||S|Adjustment document
UE|01||ADKMS|Data transfer
WA|49||AMS|Goods issue
WE|50||AMS|Goods receipt
WI|49||AMS|Inventory document
WL|49||AMS|Goods issue/delivery
WN|50||AMS|Net goods receipt
ZP|20||KS|Payment posting
ZR|17||S|Bank reconciliation
ZS|17||KS|Payment by check
ZV|01||DKS|Payment clearing`);

// code|day limit|baseline B document date, D posting date, C entry date|fixed day|days 1|percent 1|days 2|percent 2|net days|text
const TERMS = lines(`0001|0|B|0|0|0|0|0|0|Payable immediately Due net
0002|0|B|0|14|2|30|0|0|within 14 days 2 % cash discount, 30 days net
0003|0|B|0|14|3|20|2|30|within 14 days 3 %, within 20 days 2 %, 30 days net
0004|15|B|31|0|0|0|0|0|Documents posted up to the 15th: due end of month
0004|31|B|15|0|0|0|0|0|Documents posted after the 15th: due 15th next month
0005|0|C|0|0|0|0|0|0|Payable immediately due net, baseline is entry date
0006|0|C|31|14|3|30|0|0|End of month 4: 14 days 3 %, 30 days net
0007|0|B|0|30|0|0|0|0|within 30 days due net
0008|0|B|0|14|2|30|1.5|45|within 14 days 2 %, 30 days 1.5 %, 45 days net
Z015|0|B|0|15|0|0|0|0|within 15 days due net
Z030|0|B|0|30|0|0|0|0|within 30 days due net from invoice date
Z045|0|B|0|45|0|0|0|0|within 45 days due net (MSME limit)
Z060|0|B|0|60|0|0|0|0|within 60 days due net
Z210|0|B|0|10|2|45|0|0|within 10 days 2 % cash discount, 45 days net`);

export const MATKL = lines(`ROH|01001|Steel and alloy bar
ROH|01002|Sheet and plate
ROH|01003|Castings and forgings
ROH|01004|Copper and winding wire
ROH|01005|Rubber and seals
ERSA|02001|Bearings
ERSA|02002|Electrical spares
ERSA|02003|Hydraulic and pneumatic
ERSA|02004|Cutting tools
ERSA|02005|Fasteners
ERSA|02006|Oils and lubricants
VERP|03001|Cartons and boxes
VERP|03002|Pallets and wood
VERP|03003|Films and labels
FERT|07001|Finished products
DIEN|09001|Maintenance services
DIEN|09002|Transport and logistics
DIEN|09003|Other services`);

// cost centre|company|plant|category|profit centre|text
export const COST_CENTRES = lines(`101100|1000|1010|F|PC1000|Machine shop
101200|1000|1010|F|PC1000|Assembly
101300|1000|1010|F|PC1000|Paint and test
101400|1000|1010|H|PC1000|Plant maintenance
101500|1000|1010|H|PC1000|Quality laboratory
101600|1000|1010|L|PC1000|Factory stores
102100|1000|1020|L|PC1000|Spares depot
109100|1000||W|PC1000|Administration
109200|1000||W|PC1000|Finance and accounts
109300|1000||W|PC1000|Information systems
201100|2000|2010|L|PC2000|Export warehouse
209100|2000||W|PC2000|Export office`).map(([k, bukrs, werks, kosar, prctr, text]) => ({ kostl: k.padStart(10, '0'), bukrs, werks, kosar, prctr, text }));

// name in ACC or number|P profit and loss, B balance sheet|field status group|flags|tax category|text
// Flags: K vendor reconciliation, D customer, O open items, L line items, A posted automatically only, C cost element, T tax account, B bank
const ACCOUNTS = lines(`equity|B|G001|||Equity capital
bank|B|G005|LB||Main bank account
bankOut|B|G005|LOB||Bank outgoing payments
customer|B|G067|D||Receivables domestic
cgst|B|G001|LT|<|Input CGST
sgst|B|G001|LT|<|Input SGST
igst|B|G001|LT|<|Input IGST
vendor|B|G067|K||Payables domestic
vendorImport|B|G067|K||Payables foreign
tds|B|G001|LO||TDS payable
grir|B|G045|LOA||GR/IR clearing
freightClearing|B|G045|LO||Freight clearing
exchange|P|G001|L||Exchange differences
invDiff|P|G001|L||Inventory differences
cashDiscount|P|G001|L||Cash discount received
priceDiff|P|G030|L||Price differences
smallDiff|P|G001|L||Small differences
rawStock|B|G006|L||Stock raw material
spareStock|B|G006|L||Stock spare parts
packStock|B|G006|L||Stock packaging
finishedStock|B|G006|L||Stock finished goods
openingStock|B|G006|L||Opening stock take-over
rawUse|P|G030|LC||Raw material consumed
spareUse|P|G030|LC||Spares consumed
packUse|P|G030|LC||Packaging consumed
services|P|G004|LC|-|External services
repairs|P|G004|LC|-|Repairs and maintenance
rent|P|G004|LC|-|Rent
telecom|P|G004|LC|-|Telephone and internet
freight|P|G004|LC|-|Freight
office|P|G004|LC|-|Office expenses
revenue|P|G029|L|+|Sales revenue
scrap|P|G001|L||Scrap
retained|B|G001|||Profit carried forward
1000|B|G007|L||Land
2000|B|G007|L||Buildings
11000|B|G007|L||Plant and machinery
21000|B|G007|L||Furniture and fittings
113200|B|G005|LB||Second bank account
113205|B|G005|LOB||Second bank outgoing
113300|B|G005|L||Petty cash
154020|B|G001|LT|<|Input excise (old)
154021|B|G001|LT|<|Input VAT (old)
154022|B|G001|LT|<|Input service tax old
159000|B|G067|KN||Advances to vendors
171000|B|G067|D||Receivables foreign
175010|B|G001|LT|>|Output CGST
175011|B|G001|LT|>|Output SGST
175012|B|G001|LT|>|Output IGST
176000|B|G001|LO||Salaries payable
191200|B|G045|LO||Consignment payables
193000|B|G001|LO||Provisions
200000|P|G001|L||Loss on asset sale
211000|P|G001|L||Depreciation
230010|P|G001|L||Exch. gain not real.
231500|P|G001|L||Revaluation of stock
420000|P|G004|LC||Direct labour
430000|P|G004|LC||Salaries
440000|P|G004|LC||Staff welfare
471000|P|G004|LC|-|Electricity
474100|P|G004|LC|-|Travel
477000|P|G004|LC|-|Advertising
478000|P|G004|LC|-|Legal and audit fees
479000|P|G004|LC||Bank charges
893010|P|G001|L||Subcontracting change
895000|P|G001|L||Production output`).map(([k, type, fstag, flags, mwskz, text]) => ({ saknr: ACC[k] || k.padStart(10, '0'), name: ACC[k] ? k : '', type, fstag, has: f => flags.includes(f), mwskz, text }));

const NUM = (from, to) => ({ FROMNUMBER: from, TONUMBER: to });

export function customizing(sys, c) {
  const { db } = sys, r = sys.rng.fork('customizing'), ins = (t, ...rows) => rows.forEach(x => db.insert(t, x)), E = { SPRAS: 'E' };
  const truth = t => sys.truth?.push({ sub: 'settings', ...t });
  const golive = '20140401', by = d => creator(c, r, d, 'basis'), companies = c.companies, consultant = by('20140310');
  luw(sys, () => {
    // --- Client, countries, languages, units, currencies
    ins('T000', { MANDT: '000', MTEXT: 'SAP AG', ORT01: 'Walldorf', MWAER: 'EUR', CCCATEGORY: 'S' }, { MANDT: '800', MTEXT: c.name.slice(0, 25), ORT01: c.town, MWAER: 'INR', CCCATEGORY: 'P', CCCORACTIV: '2', CCNOCLIIND: '3', CCCOPYLOCK: 'X', CHANGEUSER: consultant, CHANGEDATE: '20140331', LOGSYS: 'PRDCLNT800' },
      { MANDT: '066', MTEXT: 'EarlyWatch', ORT01: 'Walldorf', MWAER: 'EUR', CCCATEGORY: 'S' });
    for (const [s, iso] of [['E', 'EN'], ['D', 'DE'], ['F', 'FR'], ['I', 'IT'], ['N', 'NL'], ['1', 'ZH'], ['J', 'JA'], ['S', 'ES']]) ins('T002', { SPRAS: s, LASPEZ: s === '1' || s === 'J' ? 'D' : 'S', LAISO: iso });
    for (const [l, name, lang, iso3, plz, waers] of COUNTRIES) { ins('T005', { LAND1: l, KALSM: l === 'IN' ? 'TAXINN' : '', LANDA: l, WAERS: waers, LANDK: l, INTCA: l, INTCA3: iso3, LNPLZ: plz, SPRAS: lang, XREGS: ['IN', 'US', 'IT', 'CN', 'JP'].includes(l) ? 'X' : '', XEGLD: ['DE', 'IT', 'NL'].includes(l) ? 'X' : '' }); ins('T005T', { ...E, LAND1: l, LANDX: name, LANDX50: name }); }
    for (const [u, com, dim, z, n, iso, dec, text] of UNITS) { ins('T006', { MSEHI: u, DIMID: dim, ZAEHL: z, NENNR: n, DECAN: dec, ANDEC: 0, ISOCODE: iso, PRIMARY: 'X', KZEX3: 'X', KZEX6: 'X', KZKEH: u === 'EA' || u === 'ST' ? 'X' : '' }); ins('T006A', { ...E, MSEHI: u, MSEH3: com, MSEH6: com, MSEHT: text.slice(0, 10).trim(), MSEHL: text }); }
    for (const [w, name] of [['INR', 'Indian Rupee'], ['USD', 'United States Dollar'], ['EUR', 'European Euro'], ['GBP', 'British Pound'], ['JPY', 'Japanese Yen'], ['CNY', 'Chinese Renminbi'], ['AED', 'United Arab Emirates Dirham'], ['SGD', 'Singapore Dollar'], ['DEM', 'German Mark (EMU currency until 2001)']]) { ins('TCURC', { WAERS: w, ISOCD: w, XPRIMARY: 'X' }); ins('TCURT', { ...E, WAERS: w, LTEXT: name, KTEXT: name.slice(0, 15).trim() }); }
    // Exchange rates. GDATU is stored as 99999999 minus the date, so that the newest one sorts first.
    const gdatu = d => String(99999999 - Number(d)); let usd = 83.9, eur = 91.8;
    for (let y = 2024, m = 4; y * 100 + m <= Number(c.end.slice(0, 6)); m === 12 ? (y++, m = 1) : m++) {
      const d = `${y}${pad(m, 2)}01`; for (const [cur, v] of [['USD', usd], ['EUR', eur], ['GBP', usd * 1.29]]) ins('TCURR', { KURST: 'M', FCURR: cur, TCURR: 'INR', GDATU: gdatu(d), UKURS: Number(v.toFixed(4)), FFACT: 1, TFACT: 1 }, ...(cur === 'GBP' ? [] : [{ KURST: 'B', FCURR: cur, TCURR: 'INR', GDATU: gdatu(d), UKURS: Number((v * 1.005).toFixed(4)), FFACT: 1, TFACT: 1 }]));
      usd *= 1 + (r.next() - 0.38) * 0.012; eur *= 1 + (r.next() - 0.38) * 0.02;
    }

    // --- Company codes, plants, purchasing
    ins('T004', { KTOPL: 'RPCA', SAKLN: 6, DSPRA: 'E' }, { KTOPL: 'INT', SAKLN: 6, DSPRA: 'E' });
    ins('T014', { KKBER: '1000', WAERS: 'INR', STAFO: '000012', PERIV: 'V3' });
    companies.forEach((co, i) => {
      ins('T001', { BUKRS: co.bukrs, BUTXT: co.butxt.slice(0, 25), ORT01: co.ort01, LAND1: 'IN', WAERS: 'INR', SPRAS: 'E', KTOPL: 'RPCA', PERIV: 'V3', OPVAR: co.bukrs, KKBER: '1000', FSTVA: co.bukrs, FSTVARE: '0001', KOKFI: '2', XFDMM: 'X', XFDIS: 'X', WAABW: 10, MWSKV: 'V0', MWSKA: 'A0', WT_NEWWT: 'X', XBBBF: 'X', XMWSN: 'X', XNEGP: '', ADRNR: pad(i + 1, 10), RCOMP: 'C' + co.bukrs });
      ins('ADRC', { ADDRNUMBER: pad(i + 1, 10), DATE_FROM: '00010101', DATE_TO: '99991231', NAME1: co.butxt, CITY1: co.ort01, COUNTRY: 'IN', LANGU: 'E', SORT1: co.butxt.toUpperCase().slice(0, 20), ADDR_GROUP: 'CA01', MC_NAME1: co.butxt.toUpperCase().slice(0, 25), MC_CITY1: co.ort01.toUpperCase(), TIME_ZONE: 'INDIA' });
      ins('T001U', ...companies.filter(o => o !== co).map(o => ({ VBUKR: co.bukrs, ABUKR: o.bukrs, KOMOK: '', KONTS: '0000194000', KONTH: '0000194000', BSCHS: '40', BSCHH: '50' })));
      // Open from the first take-over postings to the end of the next year. OB52 narrows it later.
      for (const k of ['+', 'S', 'K', 'M', 'A', 'D']) ins('T001B', { RRCTY: '0', BUKRS: co.bukrs, MKOAR: k, BKONT: k === '+' ? '' : 'ZZZZZZZZZZ', FRYE1: 2024, FRPE1: 1, TOYE1: 2026, TOPE1: 12, FRYE2: 2025, FRPE2: 13, TOYE2: 2025, TOPE2: 16 });
      // Current period of materials management: the first month of the history, the month before is still open.
      const cur = fiscal(c.start), prev = fiscal(addDays(c.start, -1)); ins('MARV', { BUKRS: co.bukrs, LFGJA: cur.gjahr, LFMON: cur.monat, VMGJA: prev.gjahr, VMMON: prev.monat, VJGJA: Number(cur.gjahr) - 1, VJMON: 12, XRUEM: 'X', AENAM: 'BATCHUSER', LAEDA: c.start, UZEIT: '000500' });
      ins('TKA02', { BUKRS: co.bukrs, GSBER: '', KOKRS: '1000' });
    });
    ins('TKA01', { KOKRS: '1000', BEZEI: c.name.slice(0, 25), WAERS: 'INR', KTOPL: 'RPCA', LMONA: 'V3', KOKFI: '2', KHINR: 'RPSTD', CTYP: '20', DPRCT: 'PC1000', PHINR: 'PCSTD', PCACUR: 'INR', PCACURTP: '20', XWBUK: '', LOGSYSTEM: 'PRDCLNT800' });
    c.plants.forEach((p, i) => {
      const town = p.werks === '2010' ? 'Mumbai' : c.town, adr = pad(11 + i, 10);
      ins('T001W', { WERKS: p.werks, NAME1: p.name1, ORT01: town, BWKEY: p.werks, FABKL: 'IN', LAND1: 'IN', REGIO: REGION[town], SPRAS: 'E', EKORG: '1000', TAXIW: '1', ADRNR: adr, VKORG: p.bukrs, IWERK: p.werks === '1010' ? '1010' : '' });
      ins('ADRC', { ADDRNUMBER: adr, DATE_FROM: '00010101', DATE_TO: '99991231', NAME1: p.name1, CITY1: town, COUNTRY: 'IN', REGION: REGION[town], LANGU: 'E', SORT1: p.werks, ADDR_GROUP: 'CA01', MC_NAME1: p.name1.toUpperCase().slice(0, 25), MC_CITY1: town.toUpperCase(), TIME_ZONE: 'INDIA' });
      ins('T001K', { BWKEY: p.werks, BWMOD: '0001', BUKRS: p.bukrs, XBKNG: '', PRSFR: '' });
      ins('T024W', { WERKS: p.werks, EKORG: '1000' });
      for (const [l, t] of [['0001', 'Raw material'], ['0002', 'Finished goods'], ['0003', 'Maintenance']]) ins('T001L', { WERKS: p.werks, LGORT: l, LGOBE: t });
    });
    ins('T024E', { EKORG: '1000', EKOTX: 'Central purchasing', BUKRS: '', KALSE: '' });
    ins('T024', { EKGRP: '001', EKNAM: 'Raw material', EKTEL: '4101' }, { EKGRP: '002', EKNAM: 'Spares and tools', EKTEL: '4102' }, { EKGRP: '003', EKNAM: 'Packaging', EKTEL: '4103' }, { EKGRP: '004', EKNAM: 'Services, imports', EKTEL: '4104' });

    // --- Fiscal year variants
    ins('T009', { PERIV: 'V3', ANZBP: 12, ANZSP: 4 }, { PERIV: 'K4', XKALE: 'X', ANZBP: 12, ANZSP: 4 }, { PERIV: 'V6', ANZBP: 12, ANZSP: 4 }, { PERIV: 'V9', ANZBP: 12, ANZSP: 4 }, { PERIV: 'R1', XJABH: 'X', ANZBP: 3 });
    const LAST = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    for (const [v, first] of [['V3', 4], ['V6', 7], ['V9', 10]]) LAST.forEach((day, i) => { const m = i + 1; ins('T009B', { PERIV: v, BDATJ: 0, BUMON: m, BUTAG: day, POPER: (m - first + 12) % 12 + 1, RELJR: v === 'V9' ? (m >= first ? '+1' : '0') : m < first ? '-1' : '0' }); });

    // --- Document types, posting transactions, payment
    for (const [b, nk, st, ko, text] of DOC_TYPES) { ins('T003', { BLART: b, NUMKR: nk, STBLA: st, KOARS: ko, BRGRU: '', XNETB: 'KN AN RN WN'.includes(b) ? 'X' : '', XMREF: b === 'KR' ? 'X' : '', XKOAA: ko.includes('A') ? 'X' : '', XKOAD: ko.includes('D') ? 'X' : '', XKOAK: ko.includes('K') ? 'X' : '', XKOAM: ko.includes('M') ? 'X' : '', XKOAS: ko.includes('S') ? 'X' : '' }); ins('T003T', { ...E, BLART: b, LTEXT: text }); }
    const clr = { BSKSS: '29', BSKHS: '39', BSDSS: '09', BSDHS: '19', BSSSO: '40', BSSHA: '50', RPKSO: '26', RPKHA: '36', RPDSO: '06', RPDHA: '16' };
    ins('T041A', { AUGLV: 'AUSGZAHL', BSKSO: '25', BSKHA: '35', BSDSO: '05', BSDHA: '15', ...clr, BLARD: 'DZ', BLARK: 'KZ', BLARS: 'SA' }, { AUGLV: 'EINGZAHL', BSKSO: '25', BSKHA: '35', BSDSO: '05', BSDHA: '15', ...clr, BLARD: 'DZ', BLARK: 'KZ', BLARS: 'SA' },
      { AUGLV: 'GUTSCHRI', BSKSO: '27', BSKHA: '37', BSDSO: '07', BSDHA: '17', ...clr, BLARD: 'DA', BLARK: 'KA', BLARS: 'SA' }, { AUGLV: 'UMBUCHNG', BSKSO: '27', BSKHA: '37', BSDSO: '07', BSDHA: '17', ...clr, BLARD: 'AB', BLARK: 'AB', BLARS: 'AB' });
    for (const [z, day, dart, fael, t1, p1, t2, p2, t3, text] of TERMS) { ins('T052', { ZTERM: z, ZTAGG: day, ZDART: dart, ZFAEL: fael, ZMONA: z === '0004' && day === '31' ? 1 : 0, ZTAG1: t1, ZPRZ1: p1, ZTAG2: t2, ZPRZ2: p2, ZTAG3: t3, KOART: '' }); ins('T052U', { ...E, ZTERM: z, ZTAGG: day, TEXT1: text.slice(0, 50) }); }
    for (const [z, text, x] of [['', 'Free for payment'], ['*', 'Skip account'], ['A', 'Blocked for payment'], ['B', 'Blocked for payment'], ['N', 'Postprocess inc.pmnt'], ['P', 'Payment request'], ['R', 'Invoice verification'], ['V', 'Payment clearing']]) ins('T008', { ZAHLS: z, CHAR1: '', XOZSP: ['A', 'B', 'P', 'R'].includes(z) ? 'X' : '', XNCHG: ['R', 'P', 'V'].includes(z) ? 'X' : '' });
    companies.forEach((co, i) => {
      const b = HOUSE_BANKS[i]; ins('BNKA', { BANKS: 'IN', BANKL: b.bankl, ERDAT: '20140315', ERNAM: consultant, BANKA: b.name, ORT01: co.ort01, BRNCH: 'Corporate', BNKLZ: b.bankl });
      ins('T012', { BUKRS: co.bukrs, HBKID: b.id, BANKS: 'IN', BANKL: b.bankl, NAME1: 'Corporate branch', SPRAS: 'E' });
      ins('T012K', { BUKRS: co.bukrs, HBKID: b.id, HKTID: 'CUR01', BANKN: `50${pad(r.int(1, 99999999), 9)}`, WAERS: 'INR', HKONT: ACC.bank, FDGRP: '' });
      ins('T042', { BUKRS: co.bukrs, ZBUKR: co.bukrs, ABSBU: co.bukrs, ULSK1: 'A', TOLTG: 0, SKTUG: 0, XGBTR: '' });
      ins('T042B', { ZBUKR: co.bukrs, MINDS: 1, MINDH: 1, AFORN: 'F110_IN_AVIS' });
      ins('T042I', ...['T', 'C', 'I'].map(z => ({ ZBUKR: co.bukrs, HBKID: b.id, ZLSCH: z, WAERS: 'INR', HKTID: 'CUR01', UKONT: ACC.bankOut })));
      ins('T042E', { ZBUKR: co.bukrs, ZLSCH: 'T', VONBT: 0, BISBT: 99999999999, WAERS: 'INR', XAUSL: '', XFWAE: '', XOPTB: 'X' }, { ZBUKR: co.bukrs, ZLSCH: 'C', BISBT: 1000000, WAERS: 'INR', ZFORN: 'F110_PRENUM_CHCK' }, { ZBUKR: co.bukrs, ZLSCH: 'I', BISBT: 99999999999, WAERS: 'INR', XAUSL: 'X', XFWAE: 'X', XAUSB: 'X' });
    });
    ins('T042Z', { LAND1: 'IN', ZLSCH: 'T', TEXT1: 'Bank transfer NEFT/RTGS', XBKKT: 'X', BLART: 'ZP', BLARV: 'ZV', PROGN: 'RFFOM100', TXTSL: '02', WEART: '' }, { LAND1: 'IN', ZLSCH: 'C', TEXT1: 'Cheque', XSCHK: 'X', XSTRA: 'X', BLART: 'ZP', BLARV: 'ZV', PROGN: 'RFFOUS_C', TXTSL: '01' }, { LAND1: 'IN', ZLSCH: 'I', TEXT1: 'Foreign bank transfer', XBKKT: 'X', BLART: 'ZP', BLARV: 'ZV', PROGN: 'RFFOM100', TXTSL: '02' });

    // --- Taxes on purchases
    const TAX = { V0: ['Input GST 0%', []], G1: ['Input GST 18% (CGST 9% + SGST 9%)', [['JICG', 9], ['JISG', 9]]], G2: ['Input GST 12% (CGST 6% + SGST 6%)', [['JICG', 6], ['JISG', 6]]], I1: ['Input GST 18% (IGST 18%)', [['JIIG', 18]]], A0: ['Output tax 0%', []] };
    let knumh = 1000; for (const [k, [text, parts]] of Object.entries(TAX)) {
      ins('T007A', { KALSM: 'TAXINN', MWSKZ: k, MWART: k === 'A0' ? 'A' : 'V' }); ins('T007S', { ...E, KALSM: 'TAXINN', MWSKZ: k, TEXT1: text });
      // A percentage is stored ten times as large: 90.00 means 9 %.
      for (const [kschl, pct] of parts) { const n = pad(++knumh, 10); ins('KONH', { KNUMH: n, ERNAM: by('20170628'), ERDAT: '20170628', KVEWE: 'A', KOTABNR: 3, KAPPL: 'TX', KSCHL: kschl, VAKEY: `TAXINNIN${k}`, DATAB: '20170701', DATBI: '99991231' }); ins('KONP', { KNUMH: n, KOPOS: 1, KAPPL: 'TX', KSCHL: kschl, STFKZ: 'A', KRECH: 'A', KBETR: pct * 10, KONWA: '%', MWSK1: k, KZNEP: '' }); }
    }
    // Tax accounts per tax code (T030K), and what each transaction key means (T007B).
    for (const [ktosl, acc, codes] of [['JIC', ACC.cgst, ['G1', 'G2']], ['JIS', ACC.sgst, ['G1', 'G2']], ['JII', ACC.igst, ['I1']]]) { for (const k of codes) ins('T030K', { KTOPL: 'RPCA', KTOSL: ktosl, MWSKZ: k, KONTS: acc, KONTH: acc }); ins('T007B', { KTOSL: ktosl, STGRP: '2', STBKZ: '2' }); }
    ins('T007B', { KTOSL: 'VST', STGRP: '2', STBKZ: '2' }, { KTOSL: 'MWS', STGRP: '1', STBKZ: '2' }, { KTOSL: 'NVV', STGRP: '2', STAZF: 'X', STBKZ: '3' });
    ins('T059P', ...['C1', 'J1', 'R1'].map(w => ({ LAND1: 'IN', WITHT: w, WT_BASE: '1', WT_POSTM: '1', WT_DOPOST: 'X' })));
    ins('T059Z', ...[['C1', 'C1', '194C', 1], ['C1', 'C2', '194C', 2], ['J1', 'J1', '194J', 10], ['R1', 'R1', '194I', 10]].map(([t, w, q, p]) => ({ LAND1: 'IN', WITHT: t, WT_WITHCD: w, QSCOD: q, QPROZ: 100, QSATZ: p, WT_POSIN: '1' })));

    // --- Chart of accounts, cost elements, cost and profit centres
    const extra = [{ saknr: '0000194000', type: 'B', fstag: 'G001', has: f => 'LO'.includes(f), mwskz: '', text: 'Clearing between companies' }];
    for (const a of [...ACCOUNTS, ...extra]) {
      const pl = a.type === 'P', late = !a.name && r.chance(0.15), d = late ? addDays('20150101', r.int(0, 2500)) : ['cgst', 'sgst', 'igst'].includes(a.name) || /^00001750/.test(a.saknr) && a.saknr !== ACC.tds ? '20170615' : addDays('20140310', r.int(0, 15)), who = by(d);
      const ktoks = a.has('B') ? 'FIN.' : pl ? 'ERG.' : a.has('K') || a.has('D') ? 'ABST' : a.fstag === 'G006' ? 'MAT.' : a.fstag === 'G007' ? 'ANL.' : 'SAKO';
      ins('SKA1', { KTOPL: 'RPCA', SAKNR: a.saknr, XBILK: pl ? '' : 'X', GVTYP: pl ? 'X' : '', KTOKS: ktoks, ERDAT: d, ERNAM: who, MCOD1: a.text.toUpperCase().slice(0, 25) });
      ins('SKAT', { ...E, KTOPL: 'RPCA', SAKNR: a.saknr, TXT20: a.text.slice(0, 20).trim(), TXT50: a.text, MCOD1: a.text.toUpperCase().slice(0, 25) });
      companies.forEach((co, i) => ins('SKB1', { BUKRS: co.bukrs, SAKNR: a.saknr, ERDAT: d, ERNAM: who, FSTAG: a.fstag, WAERS: 'INR', MITKZ: a.has('K') ? 'K' : a.has('D') ? 'D' : '', MWSKZ: a.mwskz, XMWNO: a.mwskz === '-' ? 'X' : '', XOPVW: a.has('O') ? 'X' : '', XKRES: a.has('L') ? 'X' : '', XINTB: a.has('A') ? 'X' : '', XSALH: a.name === 'grir' ? 'X' : '',
        ZUAWA: a.name === 'grir' ? '014' : '001', FDLEV: a.has('B') ? (a.has('O') ? 'B1' : 'F0') : '', HBKID: a.name === 'bank' || a.name === 'bankOut' ? HOUSE_BANKS[i].id : '', HKTID: a.name === 'bank' || a.name === 'bankOut' ? 'CUR01' : '' }));
      if (a.has('C')) { ins('CSKA', { KTOPL: 'RPCA', KSTAR: a.saknr, ERSDA: d, USNAM: who }); ins('CSKB', { KOKRS: '1000', KSTAR: a.saknr, DATBI: '99991231', DATAB: '20140401', KATYP: '01', ERSDA: d, USNAM: who }); }
    }
    ins('T074', { KTOPL: 'RPCA', KOART: 'K', UMSKZ: 'A', HKONT: ACC.vendor, SKONT: '0000159000' });
    for (const [p, bukrs, text] of [['PC1000', '1000', c.name], ['PC2000', '2000', c.name + ' Exports']]) { ins('CEPC', { PRCTR: p, DATBI: '99991231', KOKRS: '1000', DATAB: '20140401', ERSDA: '20140320', USNAM: consultant, VERAK: 'Plant head', WAERS: 'INR', KHINR: 'PCSTD', LAND1: 'IN', SPRAS: 'E' }); ins('CEPCT', { ...E, PRCTR: p, DATBI: '99991231', KOKRS: '1000', KTEXT: text.slice(0, 20), LTEXT: text, MCTXT: text.toUpperCase().slice(0, 20) }); }
    for (const k of COST_CENTRES) {
      ins('CSKS', { KOKRS: '1000', KOSTL: k.kostl, DATBI: '99991231', DATAB: '20140401', ERSDA: '20140322', USNAM: consultant, BUKRS: k.bukrs, KOSAR: k.kosar, VERAK: 'Department head', WAERS: 'INR', KHINR: 'RP' + k.bukrs, PRCTR: k.prctr, WERKS: k.werks, OBJNR: 'KS1000' + k.kostl, SPRAS: 'E', LAND1: 'IN' });
      ins('CSKT', { ...E, KOKRS: '1000', KOSTL: k.kostl, DATBI: '99991231', KTEXT: k.text.slice(0, 20), LTEXT: k.text, MCTXT: k.text.toUpperCase().slice(0, 20) });
    }

    // --- Account determination
    const t030 = (ktosl, bwmod, komok, bklas, s, h = s) => ins('T030', { KTOPL: 'RPCA', KTOSL: ktosl, BWMOD: bwmod, KOMOK: komok, BKLAS: bklas, KONTS: s, KONTH: h });
    for (const [bk, stock, use] of [['3000', ACC.rawStock, ACC.rawUse], ['3040', ACC.spareStock, ACC.spareUse], ['3050', ACC.packStock, ACC.packUse], ['7920', ACC.finishedStock, ACC.rawUse]]) {
      t030('BSX', '0001', '', bk, stock);
      for (const [k, a] of [['VBR', use], ['VBO', use], ['BSA', ACC.openingStock], ['VNG', ACC.scrap], ['INV', ACC.invDiff], ['AUF', '0000895000'], ['VAX', use]]) t030('GBB', '0001', k, bk, a);
      t030('BSV', '0001', '', bk, '0000893010'); t030('KON', '0001', '', bk, '0000191200'); t030('AUM', '0001', '', bk, ACC.priceDiff); t030('UMB', '0001', '', bk, '0000231500');
    }
    t030('WRX', '0001', '', '', ACC.grir); t030('PRD', '0001', '', '', ACC.priceDiff); t030('DIF', '', '', '', ACC.smallDiff); t030('FRL', '0001', '', '', ACC.services); t030('FR1', '0001', '', '', ACC.freightClearing);
    t030('SKE', '', '', '', ACC.cashDiscount); t030('SKT', '', '', '', ACC.cashDiscount); t030('KDM', '', '', '', ACC.exchange); t030('KDF', '', '', '', ACC.exchange); t030('WIT', '', '', '', ACC.tds);
    t030('BIL', '', 'X', '', ACC.retained); // OB53: profit and loss accounts of type X are carried to this account

    // --- Material types, groups, valuation classes
    for (const [m, text, nk, vprsv, ref, pstat] of lines(`ROH|Raw material|01|V|0001|KEDBQVLSCAZXFWG
ERSA|Spare parts|02|V|0003|KEDBQVLSCAZXFWG
VERP|Packaging|03|V|0004|KEDBQVLSCAZXFWG
FERT|Finished product|04|S|0009|KEDBQVLSCAZXFWG
HALB|Semi-finished product|04|S|0008|KEDBQVLSCAZXFWG
HIBE|Operating supplies|02|V|0002|KEDBQLSCAZXG
HAWA|Trading goods|04|V|0005|KEBVLSAZXG
DIEN|Service|05|V|0006|KEVBG
NLAG|Non-stock material|05|||KELS
UNBW|Nonvaluated material|05|||KEDLSAX`)) { ins('T134', { MTART: m, MTREF: '', NUMKI: nk, NUMKE: '90', BSEXT: ['ROH', 'ERSA', 'VERP', 'HAWA', 'HIBE', 'NLAG', 'UNBW', 'DIEN'].includes(m) ? '2' : '0', BSINT: ['FERT', 'HALB'].includes(m) ? '2' : '0', PSTAT: pstat, KKREF: ref, VPRSV: vprsv, ENVOP: 'X' }); ins('T134T', { ...E, MTART: m, MTBEZ: text }); }
    for (const [k, ref, text] of lines(`3000|0001|Raw materials 1
3001|0001|Raw materials 2
3030|0002|Operating supplies
3040|0003|Spare parts
3050|0004|Packaging and empties
3100|0005|Trading goods
3200|0006|Services
7900|0008|Semifinished products
7920|0009|Finished products`)) { ins('T025', { BKLAS: k, KKREF: ref }); ins('T025T', { ...E, BKLAS: k, BKBEZ: text }); }
    for (const [, k, text] of MATKL) { ins('T023', { MATKL: k }); ins('T023T', { ...E, MATKL: k, WGBEZ: text.slice(0, 20).trim(), WGBEZ60: text }); }

    // --- Movement types
    for (const [b, sh, rev, text, sobkz = ''] of lines(`101|S||GR goods receipt
102|H|X|GR goods rcpt rvrsl
103|S||GR into blocked stck
104|H|X|GR blocked rev.
105|S||GR from blocked stck
106|H|X|GR from blocked rev.
122|H||RE return to vendor
123|S|X|RE rtrn vendor rev.
161|H||GR returns
162|S|X|GR rtrns reversal
201|H||GI for cost center
202|S|X|RE for cost center
221|H||GI for project
222|S|X|RE for project
261|H||GI for order
262|S|X|RE for order
301|H||TR plant to plant
302|S|X|TR plnt to plnt rev.
309|H||TF tfr ps.mat.to mat
310|S|X|TF tr.ps.mat-mat.rev
311|H||TF trfr within plant
312|S|X|TF trfr w.in plt rev
321|S||TF qual. to unrestr.
322|H|X|TF unrestr. to qual.
343|S||TF blocked to unre.
344|H|X|TF unrestr. to block
351|H||TF to stck in trans.
352|S|X|TF to stk.trans.rev.
411|H||TF SLoc to SLoc|K
412|S|X|TF SLoc to SLoc rev.|K
501|S||Receipt w/o PO
502|H|X|RE receipt w/o PO
541|H||GI whse to subc.stck
542|S|X|RE subcon. to whse
543|H||GI issue sls.ord.st.
544|S|X|GI receipt sls.or.st
551|H||GI scrapping
552|S|X|RE scrapping
555|H||GI scrapping blocked
561|S||Receipt per initial
562|H|X|RE stock entry
601|H||GD goods issue:delvy
602|S|X|RE goods deliv. rev.
641|H||TF to stck in trans.
642|S|X|TR to stck in trans.
701|S||GR phys.inv: whse
702|H||GI phys.inv: whse`)) {
      ins('T156', { BWART: b, SHKZG: sh, XSTBW: rev, KZVBU: ['201', '202', '221', '222', '261', '262'].includes(b) ? 'G' : '', KZDRU: ['101', '201', '261', '311'].includes(b) ? '1' : '', KZGRU: ['122', '161', '551'].includes(b) ? '+' : '.', BUSTR: b, XLAUT: b === '561' || b === '101' ? 'X' : '', RSTYP: { 201: 'K', 261: 'F', 221: 'P', 311: 'U', 541: 'U' }[b] || '' });
      ins('T156T', { ...E, BWART: b, SOBKZ: sobkz, KZBEW: ['101', '102', '122', '123', '161', '162'].includes(b) ? 'B' : '', BTEXT: text });
    }

    // --- Purchasing documents
    for (const [bt, ba, nki, nke, text] of lines(`F|NB|45|41|Standard PO
F|FO|46|41|Framework order
F|UB|45|41|Stock transport ord.
F|ZIMP|47|41|Import order
B|NB|01|02|Purchase requisition
B|FO|01|02|Framework requisn.
B|RV|01|02|Outl. agmt. requisn.
B|TB|01|02|Transport order
A|AN|60|61|Request for quot.
A|AB|60|61|Bid invitation
K|MK|46|44|Quantity contract
K|WK|46|44|Value contract
L|LP|55|56|Scheduling agreement
L|LPA|55|56|Scheduling agreement
L|LU|55|56|Stock trnsp.sch.agmt`)) { ins('T161', { BSTYP: bt, BSART: ba, NUMKI: nki, NUMKE: nke, PINCR: 10, UPINC: 1, STAFO: 'SAP', BREFN: bt === 'B' ? 'NBB' : bt === 'F' ? (ba === 'FO' ? 'FOF' : ba === 'UB' ? 'UBF' : 'NBF') : '', VARIANTE: '', GSFRG: '' }); ins('T161T', { ...E, BSTYP: bt, BSART: ba, BATXT: text }); }
    // item category|external|material|account assignment|GR|GR binding|GR non-valuated|IR|IR binding|text. + required, - not allowed, . optional, blank in the table
    for (const [k, t] of [['01', 'MB01'], ['02', 'MB31'], ['03', 'MB1A'], ['04', 'MB1B'], ['05', 'MB1C'], ['06', 'MB11'], ['07', 'MB04']]) ins('T158G', { GMCODE: k, TCODE: t }); // transaction written by interfaces
    for (const [p, ext, mat, kn, we, wev, weu, re, rev, text] of lines(`0||.|.|X|||X||Standard
1|B|-|+||X||X|X|Limit
2|K|+|-|X|X|X||X|Consignment
3|L|.|.|X|||X||Subcontracting
4|M|-|+|X|||X||Material unknown
5|S|.|+||||X||Third-party
6|T|-|-||||||Text
7|U|+|.|X|X|X||X|Stock transfer
8|W|-|-||||||Material group
9|D|-|+|X|X||X|X|Service`)) { ins('T163', { PSTYP: p, MATNO: mat === '.' ? '' : mat, KNTZU: kn === '.' ? '' : kn, WEPOS: we, WEPOV: wev, WEUNB: weu, REPOS: re, REPOV: rev, STAFO: 'SAP' }); ins('T163Y', { ...E, PSTYP: p, EPSTP: ext, PTEXT: text }); }
    for (const [k, vbr, komok, sob] of [['A', 'A', ''], ['C', 'V', 'VAX'], ['E', 'E', 'VAX', 'E'], ['F', 'V', 'VBR'], ['K', 'V', 'VBR'], ['M', 'E', 'VAX', 'E'], ['N', 'V', 'VBR'], ['P', 'V', 'VBR'], ['Q', 'P', 'VBR', 'Q'], ['U', 'U', 'VBR'], ['X', 'V', 'VBR']]) ins('T163K', { KNTTP: k, KZVBR: vbr, KNTAE: 'X', KOMOK: komok, SOBKZ: sob, WEPOS: 'X', REPOS: 'X' });

    // --- Release of purchase orders. The limits are characteristic values of the class, as in SAP.
    const [L1, L2] = [c.rules.releaseLimit, c.rules.releaseLimit2], clint = 218, atinn = 1042, who = by('20140318');
    ins('T16FG', { FRGGR: '01', FRGOT: '2', FRGKL: 'RP_PO_RELEASE' }); ins('T16FH', { ...E, FRGGR: '01', FRGGT: 'Purchase orders' });
    ins('T16FC', { FRGGR: '01', FRGCO: 'PH' }, { FRGGR: '01', FRGCO: 'FD' }); ins('T16FD', { ...E, FRGGR: '01', FRGCO: 'PH', FRGCT: 'Plant head' }, { ...E, FRGGR: '01', FRGCO: 'FD', FRGCT: 'Finance director' });
    ins('T16FS', { FRGGR: '01', FRGSX: 'S1', FRGC1: 'PH' }, { FRGGR: '01', FRGSX: 'S2', FRGC1: 'PH', FRGC2: 'FD' }); ins('T16FT', { ...E, FRGGR: '01', FRGSX: 'S1', FRGXT: 'Plant head' }, { ...E, FRGGR: '01', FRGSX: 'S2', FRGXT: 'Plant head, director' });
    // T16FV: X marks the position the code sets, + a code that must have released before.
    ins('T16FV', { FRGGR: '01', FRGSX: 'S1', FRGCO: 'PH', FRGA1: 'X' }, { FRGGR: '01', FRGSX: 'S2', FRGCO: 'PH', FRGA1: 'X' }, { FRGGR: '01', FRGSX: 'S2', FRGCO: 'FD', FRGA1: '+', FRGA2: 'X' });
    ins('T16FK', { FRGGR: '01', FRGSX: 'S1', FRGKX: 'B' }, { FRGGR: '01', FRGSX: 'S1', FRGA1: 'X', FRGKX: 'R' }, { FRGGR: '01', FRGSX: 'S2', FRGKX: 'B' }, { FRGGR: '01', FRGSX: 'S2', FRGA1: 'X', FRGKX: 'B' }, { FRGGR: '01', FRGSX: 'S2', FRGA1: 'X', FRGA2: 'X', FRGKX: 'R' });
    ins('T16FB', { FRGKE: 'B', KZFRE: '', KZFAE: '4' }, { FRGKE: 'R', KZFRE: 'X', KZFAE: '6', TLFAE: 0 }); ins('T16FE', { ...E, FRGKE: 'B', FRGET: 'Blocked, changeable' }, { ...E, FRGKE: 'R', FRGET: 'Released, changeable' });
    ins('KLAH', { CLINT: clint, KLART: '032', CLASS: 'RP_PO_RELEASE', STATU: '1', PRAUS: '', ANAME: who, ADATU: '20140318', VONDT: '20140318', BISDT: '99991231' });
    ins('CABN', { ATINN: atinn, ADZHL: 0, ATNAM: 'RP_PO_VALUE', ATFOR: 'CURR', ANZST: 15, ANZDZ: 2, ATKON: 'S', ATINT: 'X', ATTAB: 'CEKKO', ATFEL: 'GNETW', MSEHI: '', ATSCH: '___.___.___.___,__', ATMST: '1', ANAME: who, ADATU: '20140318' });
    for (const s of ['S1', 'S2']) ins('KSSK', { OBJEK: '01' + s, MAFID: 'O', KLART: '032', CLINT: clint, ADZHL: 0, ZAEHL: 10, STATU: '1', STDCL: '', DATUB: '99991231' });
    const ausp = (s, atcod, v, b) => ins('AUSP', { OBJEK: '01' + s, ATINN: atinn, ATZHL: 1, MAFID: 'O', KLART: '032', ADZHL: 0, ATFLV: v, ATFLB: b, ATCOD: atcod, DATUB: '99991231' });
    ausp('S1', GT_LE, L1, L2); ausp('S2', GT, L2, 0);

    // --- Invoice verification
    for (const [t, tr, vg] of [['MIRO', 'H', 'RD'], ['MIR4', 'A', 'RD'], ['MIR7', 'H', 'RD'], ['MIRA', 'H', 'RD'], ['MR8M', 'S', 'RD'], ['MRBR', 'V', 'RD'], ['MRRL', 'H', 'RD'], ['MR11', 'H', 'RD']]) ins('T169', { TCODE: t, TRTYP: tr, VGART: vg });
    ins('T169F', { TCODE: 'MIRO', BLART: 'RE', BLAUM: 'AB', BLREK: 'RE' }, { TCODE: 'MIR7', BLART: 'RE', BLREK: 'RE' }, { TCODE: 'MIRA', BLART: 'RE', BLREK: 'RE' }, { TCODE: 'MR8M', BLART: 'RE' }, { TCODE: 'MRRL', BLART: 'RN' }, { TCODE: 'MR11', BLART: 'KP' });
    const t = c.rules, no = { XW1NE: 'X', XW2NE: 'X', XP1NE: 'X', XP2NE: 'X' };
    const lower = (w, p) => ({ WERT1: w, ...(w ? { XW1JA: 'X' } : { XW1NE: 'X' }), PROZ1: p, ...(p ? { XP1JA: 'X' } : { XP1NE: 'X' }) }), upper = (w, p) => ({ WERT2: w, ...(w ? { XW2JA: 'X' } : { XW2NE: 'X' }), PROZ2: p, ...(p ? { XP2JA: 'X' } : { XP2NE: 'X' }) });
    // Without a row for DW, SAP blocks every invoice for goods not received yet.
    // WERT1 and PROZ1 are the lower limits, WERT2 and PROZ2 the upper ones. JA = check, NE = do not check.
    for (const { bukrs } of companies) {
      const tol = (k, x) => ins('T169G', { BUKRS: bukrs, TOLSL: k, WAERS: 'INR', ...x });
      tol('AN', no); tol('AP', no); tol('BD', { ...lower(t.smallDiff, 0), ...upper(t.smallDiff, 0) }); tol('BR', no); tol('BW', no); tol('DQ', { ...lower(0, 0), ...upper(t.qtyTolAbs, 0) }); tol('KW', no); tol('LA', no); tol('LD', no);
      tol('PP', { ...lower(0, 25), ...upper(t.priceTolAbs, t.priceTolPct) }); tol('PS', no); tol('ST', no); tol('VP', no);
      ins('T169P', { BUKRS: bukrs, XSPST: '', PRAVT: '', BNK: '2', KURST: 'M', XXBLNR: 'X', XBLDAT: '', XBUKRS: 'X' });
      ins('T169V', { BUKRS: bukrs, BSLKH: '31', BSLKS: '21', BSLSH: '50', BSLSS: '40', BSLMH: '96', BSLMS: '86', BSLAH: '75', BSLAS: '70', VSTKI: 'G1', VSTKA: 'V0', MWSKZ_BNK: 'V0' });
      ins('T169K', { BUKRS: bukrs, WEUEB: 'X', REUEB: 'X', ALTMO: 90, DPROZ: 0, LISTE: 'X' });
    }
    for (const [tc, tr, bs, ba] of [['ME21N', 'H', 'F', 'NB'], ['ME22N', 'V', 'F', ''], ['ME23N', 'A', 'F', ''], ['ME29N', 'V', 'F', ''], ['ME51N', 'H', 'B', 'NB'], ['ME52N', 'V', 'B', ''], ['ME53N', 'A', 'B', ''], ['ME54N', 'V', 'B', ''], ['ME31K', 'H', 'K', 'MK'], ['ME32K', 'V', 'K', ''], ['ME33K', 'A', 'K', ''], ['ME31L', 'H', 'L', 'LP'], ['ME41', 'H', 'A', 'AN'], ['ME11', 'H', 'I', ''], ['ME12', 'V', 'I', ''], ['ME13', 'A', 'I', '']]) ins('T160', { TCODE: tc, TRTYP: tr, BSTYP: bs, BSART: ba, VORGA: tr });

    // --- Conditions
    const cond = [['M', 'PB00', 'Gross price', 'C', 'A'], ['M', 'PBXX', 'Gross price', 'C', 'A'], ['M', 'RA01', 'Discount % on gross', 'A', 'A'], ['M', 'RB00', 'Discount (value)', 'B', 'A'], ['M', 'FRA1', 'Freight %', 'A', 'B'], ['M', 'FRB1', 'Freight (value)', 'B', 'B'], ['M', 'FRC1', 'Freight/quantity', 'C', 'B'], ['M', 'SKTO', 'Cash discount', 'A', 'E'], ['M', 'NAVS', 'Non-deductible tax', 'B', 'D'], ['M', 'WOTB', 'OPQ', 'B', ''],
      ['TX', 'BASB', 'Base amount', 'B', ''], ['TX', 'JICG', 'IN: Central GST', 'A', 'D'], ['TX', 'JISG', 'IN: State GST', 'A', 'D'], ['TX', 'JIIG', 'IN: Integrated GST', 'A', 'D']];
    for (const [ap, k, text, rech, koaid] of cond) { ins('T685', { KVEWE: 'A', KAPPL: ap, KSCHL: k, KOZGF: { PB00: 'PB00', JICG: 'JTAX', JISG: 'JTAX', JIIG: 'JTAX' }[k] || (koaid && k !== 'PBXX' && k !== 'NAVS' && k !== 'SKTO' ? k : '') }); ins('T685T', { ...E, KVEWE: 'A', KAPPL: ap, KSCHL: k, VTEXT: text }); ins('T685A', { KAPPL: ap, KSCHL: k, KRECH: rech, KOAID: koaid, KNEGA: k.startsWith('RA') || k === 'RB00' ? 'X' : '', KSTPR: '' }); }
    ins('T683', { KVEWE: 'A', KAPPL: 'M', KALSM: 'RM0000' }, { KVEWE: 'A', KAPPL: 'TX', KALSM: 'TAXINN' });
    [[1, 1, 'PB00', 0, ''], [1, 2, 'PBXX', 0, ''], [10, 1, 'RB00', 1, ''], [10, 2, 'RA01', 1, ''], [20, 0, '', 0, ''], [31, 1, 'FRA1', 20, 'FR1'], [31, 2, 'FRB1', 20, 'FR1'], [31, 3, 'FRC1', 20, 'FR1'], [35, 1, 'SKTO', 20, ''], [40, 0, '', 0, '']].forEach(([s, z, k, f, a]) => ins('T683S', { KVEWE: 'A', KAPPL: 'M', KALSM: 'RM0000', STUNR: s, ZAEHK: z, KSCHL: k, STUNB: f, KVSL2: a, KZWIW: s === 20 ? '7' : s === 1 ? '9' : '' }));
    [[100, 0, 'BASB', 0, ''], [120, 0, 'JICG', 100, 'JIC'], [130, 0, 'JISG', 100, 'JIS'], [140, 0, 'JIIG', 100, 'JII']].forEach(([s, z, k, f, a]) => ins('T683S', { KVEWE: 'A', KAPPL: 'TX', KALSM: 'TAXINN', STUNR: s, ZAEHK: z, KSCHL: k, STUNB: f, KVSL1: a }));
    ins('T683V', { VKORG: '1000', VTWEG: '10', SPART: '00', KALVG: 'A', KALKS: '1', KALSM: 'RVAA01', KARTV: 'PR00' }); // Sales is not part of this system copy, but the entry is there.
    for (const [ap, k] of [['M', 'FR1'], ['M', 'FR2'], ['M', 'ZO1'], ['TX', 'JIC'], ['TX', 'JIS'], ['TX', 'JII'], ['TX', 'VST'], ['TX', 'MWS'], ['TX', 'NVV']]) ins('T687', { KAPPL: ap, KVSL1: k });

    // --- Vendor account groups
    for (const [k, nr, cpd] of [['0001', '01', ''], ['0002', '01', ''], ['0003', '01', ''], ['0004', 'XX', ''], ['CPD', '01', 'X'], ['KRED', '01', ''], ['LIEF', '01', ''], ['ZDOM', '01', ''], ['ZIMP', '01', ''], ['ZSRV', '01', ''], ['ZONE', '01', 'X']]) ins('T077K', { KTOKK: k, NUMKR: nr, XCPDS: cpd });

    // --- Number ranges. The system was in use for ten years before the history starts, so the counters do not begin at zero.
    const obj = (o, year, sub, dom, table, field) => ins('TNRO', { OBJECT: o, YEARIND: year ? 'X' : '', NRSOBJFLD: sub, DOMLEN: dom, PERCENTAGE: 10, BUFFER: ['AENDBELEG', 'MATBELEG', 'EDIDOC'].includes(o) ? 'X' : '', NOIVBUFFER: ['AENDBELEG', 'MATBELEG', 'EDIDOC'].includes(o) ? 10 : 0, NRTAB: table || '', NRFLD: field || '' });
    obj('EINKBELEG', 0, '', 'EBELN'); obj('BANF', 0, '', 'BANFN'); obj('MATBELEG', 1, '', 'MBLNR'); obj('RE_BELEG', 1, '', 'BELNR'); obj('RF_BELEG', 1, 'BUKRS', 'BELNR'); obj('AENDBELEG', 0, '', 'CDCHANGENR'); obj('KREDITOR', 0, '', 'LIFNR', 'T077K', 'NUMKR'); obj('DEBITOR', 0, '', 'KUNNR'); obj('LEISTUNG', 0, '', 'LBLNI'); obj('SERVICE', 0, '', 'PACKNO'); obj('EDIDOC', 0, '', 'EDI_DOCNUM'); obj('RK_BELEG', 0, 'KOKRS', 'CO_BELNR'); obj('MATERIALNR', 0, '', 'MATNR'); obj('INFOSATZ', 0, '', 'INFNR'); obj('KONH', 0, '', 'KNUMH'); obj('ADRNR', 0, '', 'AD_ADDRNUM'); obj('ADRP', 0, '', 'AD_PERSNUM');
    const nriv = (o, nr, [from, to], lvl = 0, sub = '', year = 0, ext = '') => ins('NRIV', { OBJECT: o, SUBOBJECT: sub, NRRANGENR: nr, TOYEAR: year, ...NUM(from, to), NRLEVEL: lvl, EXTERNIND: ext });
    const block = (from, len = 10) => [from.padEnd(len, '0'), from.padEnd(len, '9')];
    const used = (from, a, b) => Number(from.padEnd(10, '0')) + r.int(a, b);
    nriv('EINKBELEG', '41', block('41'), 0, '', 0, 'X'); nriv('EINKBELEG', '44', block('44'), 0, '', 0, 'X'); nriv('EINKBELEG', '45', block('45'), used('45', 21000, 48000)); nriv('EINKBELEG', '46', block('46'), used('46', 120, 400)); nriv('EINKBELEG', '47', block('47'), used('47', 300, 900)); nriv('EINKBELEG', '55', block('55')); nriv('EINKBELEG', '56', block('56'), 0, '', 0, 'X'); nriv('EINKBELEG', '60', block('60')); nriv('EINKBELEG', '61', block('61'), 0, '', 0, 'X');
    nriv('BANF', '01', block('001'), 10000000 + r.int(14000, 30000)); nriv('BANF', '02', block('002'), 0, '', 0, 'X');
    // Years before the history: closed at the level they reached. The year in which it starts is partly used.
    const calm = { 2023: 1, 2024: 0.66, 2025: 0, 2026: 0, 2027: 0 }, lvl = (from, y, a, b) => calm[y] ? Number(from.padEnd(10, '0')) + Math.round(r.int(a, b) * calm[y]) : 0;
    for (let y = 2023; y <= 2027; y++) {
      nriv('MATBELEG', '02', block('49'), lvl('49', y, 7000, 9000), '', y); nriv('MATBELEG', '03', block('50'), lvl('50', y, 5000, 7000), '', y);
      nriv('RE_BELEG', '01', ['5105600000', '5199999999'], calm[y] ? 5105600000 + Math.round(r.int(2800, 3900) * calm[y]) : 0, '', y); nriv('RE_BELEG', '02', block('52'), 0, '', y, 'X');
      for (const co of companies) for (const [n, a] of [['00', 0], ['01', 900], ['04', 0], ['14', 0], ['16', 0], ['17', 220], ['18', 0], ['19', 700], ['20', 900], ['47', 0], ['48', 30], ['49', 2500], ['50', 2600], ['51', 2700]]) {
        const from = n === '00' ? '009' : n, small = co.bukrs === '2000' ? 0.2 : 1;
        nriv('RF_BELEG', n, block(from), a && calm[y] ? lvl(from, y, Math.round(a * small), Math.round(a * 1.3 * small)) : 0, co.bukrs, y, n === '00' ? 'X' : '');
      }
    }
    nriv('AENDBELEG', '01', ['0000000001', '9999999999'], r.int(140000, 260000)); nriv('KREDITOR', '01', ['0000100000', '0000199999'], 0); nriv('KREDITOR', 'XX', ['A', 'ZZZZZZZZZZ'], 0, '', 0, 'X'); nriv('DEBITOR', '01', ['0000200000', '0000299999'], 0);
    nriv('SERVICE', '01', ['0000000001', '9999999999'], r.int(4000, 9000)); nriv('LEISTUNG', '01', block('1'), used('1', 1500, 3500)); nriv('EDIDOC', '01', ['0000000000000001', '9999999999999999'], r.int(60000, 95000)); nriv('RK_BELEG', '01', ['0000000001', '0099999999'], r.int(30000, 60000), '1000');
    for (const [n, from] of [['01', '10'], ['02', '20'], ['03', '30'], ['04', '70'], ['05', '90']]) nriv('MATERIALNR', n, [(from + '000000').padStart(18, '0'), (from + '999999').padStart(18, '0')]); nriv('MATERIALNR', '90', ['A', 'ZZZZZZZZZZZZZZZZZZ'], 0, '', 0, 'X');
    nriv('INFOSATZ', '01', block('53')); nriv('INFOSATZ', '02', block('54'), 0, '', 0, 'X'); nriv('KONH', '01', ['0000000001', '9999999999'], knumh); nriv('ADRNR', '01', ['0000000001', '9999999999'], 13); nriv('ADRP', '01', ['0000000001', '9999999999']);

    // --- Settings made for this company that nobody uses. A different handful in every system.
    const plant = r.pick(['1010', '1020', '2010']), z = r.pick(['V', 'Q', 'X', 'M']), late = () => addDays('20150601', r.int(0, 2500));
    const unused = [
      ['T003', 'Z' + (z === 'V' ? 'M' : z), 'FI document type', k => { ins('T003', { BLART: k, NUMKR: '01', KOARS: 'KS', XKOAK: 'X', XKOAS: 'X' }); ins('T003T', { ...E, BLART: k, LTEXT: r.pick(['Customs duty', 'Freight provision', 'Rent provision']) }); }],
      ['T001L', `${plant}/${r.pick(['0004', '0007', '0010'])}`, 'storage location', k => { const [w, l] = k.split('/'); ins('T001L', { WERKS: w, LGORT: l, LGOBE: r.pick(['Quarantine', 'Yard', 'Tool crib', 'Returns']) }); }],
      ['T024', r.pick(['005', '006', '009']), 'purchasing group', k => ins('T024', { EKGRP: k, EKNAM: r.pick(['Capital goods', 'Project purchase', 'Electrical']), EKTEL: '4105' })],
      ['T052', r.pick(['Z075', 'Z090', 'Z120']), 'payment term', k => { ins('T052', { ZTERM: k, ZTAGG: 0, ZDART: 'B', ZTAG1: Number(k.slice(1)) }); ins('T052U', { ...E, ZTERM: k, ZTAGG: 0, TEXT1: `within ${Number(k.slice(1))} days due net` }); }],
      ['T16FC', `01/${r.pick(['CF', 'DR', 'GM'])}`, 'release code', k => { const co = k.slice(3); ins('T16FC', { FRGGR: '01', FRGCO: co }); ins('T16FD', { ...E, FRGGR: '01', FRGCO: co, FRGCT: { CF: 'CFO', DR: 'Director', GM: 'General manager' }[co] }); }],
      ['T161', `F/${r.pick(['ZCAP', 'ZSRV', 'ZREP'])}`, 'purchase order type', k => { const b = k.slice(2); ins('T161', { BSTYP: 'F', BSART: b, NUMKI: '45', NUMKE: '41', PINCR: 10, UPINC: 1, STAFO: 'SAP', BREFN: 'NBF' }); ins('T161T', { ...E, BSTYP: 'F', BSART: b, BATXT: { ZCAP: 'Capital goods PO', ZSRV: 'Service PO', ZREP: 'Repair PO' }[b] }); }],
      ['T156', r.pick(['901', '951', '991']), 'movement type', k => { ins('T156', { BWART: k, SHKZG: 'H', BUSTR: '201', KZVBU: 'G', KZGRU: '.', RSTYP: 'K' }); ins('T156T', { ...E, BWART: k, BTEXT: r.pick(['GI samples', 'GI marketing', 'GI for canteen']) }); }],
      ['T007A', `TAXINN/${r.pick(['G5', 'G8', 'I2'])}`, 'tax code', k => { const m = k.slice(7), n = pad(++knumh, 10), igst = m === 'I2'; ins('T007A', { KALSM: 'TAXINN', MWSKZ: m, MWART: 'V' }); ins('T007S', { ...E, KALSM: 'TAXINN', MWSKZ: m, TEXT1: igst ? 'Input GST 12% (IGST 12%)' : m === 'G5' ? 'Input GST 5% (CGST 2.5% + SGST 2.5%)' : 'Input GST 28% (CGST 14% + SGST 14%)' });
        const parts = igst ? [['JIIG', 120]] : [['JICG', m === 'G5' ? 25 : 140], ['JISG', m === 'G5' ? 25 : 140]]; parts.forEach(([s]) => { const [ks, acc] = { JICG: ['JIC', ACC.cgst], JISG: ['JIS', ACC.sgst], JIIG: ['JII', ACC.igst] }[s]; ins('T030K', { KTOPL: 'RPCA', KTOSL: ks, MWSKZ: m, KONTS: acc, KONTH: acc }); }); parts.forEach(([s, v], i) => { const nn = i ? pad(++knumh, 10) : n; ins('KONH', { KNUMH: nn, ERNAM: by('20170628'), ERDAT: '20170628', KVEWE: 'A', KOTABNR: 3, KAPPL: 'TX', KSCHL: s, VAKEY: `TAXINNIN${m}`, DATAB: '20170701', DATBI: '99991231' }); ins('KONP', { KNUMH: nn, KOPOS: 1, KAPPL: 'TX', KSCHL: s, STFKZ: 'A', KRECH: 'A', KBETR: v, KONWA: '%', MWSK1: m }); }); }],
      ['T077K', r.pick(['ZEMP', 'ZGOV', 'ZTRN']), 'vendor account group', k => ins('T077K', { KTOKK: k, NUMKR: '01' })],
    ];
    for (const [table, key, what, make] of r.shuffle(unused).slice(0, r.int(3, 7))) { make(key); truth({ kind: 'SETTING_UNUSED', key: `${table}/${key}`, objects: [table, ...key.split('/')], fact: `The ${what} ${key} was set up for this company but never used`, expected: 'do not migrate', note: table }); }
    db.update('NRIV', { OBJECT: 'KONH', NRRANGENR: '01' }, { NRLEVEL: knumh });

    // --- What the rules above mean, for the checks
    const rule = (key, expected, where, fact) => truth({ kind: 'RULE_VALUE', key, objects: [where], fact, expected, note: where });
    rule('RELEASE_LIMIT_PH', L1, 'AUSP 01S1 RP_PO_VALUE ATFLV', `In company code 1000, purchase orders with a net value above INR ${L1} need the plant head. Exactly the limit does not.`);
    rule('RELEASE_LIMIT_FD', L2, 'AUSP 01S2 RP_PO_VALUE ATFLV', `In company code 1000, purchase orders with a net value above INR ${L2} also need the finance director`);
    rule('PRICE_TOL_PCT', t.priceTolPct, 'T169G PP PROZ2', `An invoice is blocked if the price is more than ${t.priceTolPct} % above the order price`);
    rule('PRICE_TOL_ABS', t.priceTolAbs, 'T169G PP WERT2', `An invoice is blocked if the price difference is more than INR ${t.priceTolAbs}`);
    rule('QTY_TOL_ABS', t.qtyTolAbs, 'T169G DQ WERT2', `An invoice is blocked if the quantity not yet received is worth more than INR ${t.qtyTolAbs}`);
    rule('SMALL_DIFF', t.smallDiff, 'T169G BD WERT1/WERT2', `Differences up to INR ${t.smallDiff} are posted automatically`);
    rule('OVER_DELIVERY', t.overDelivery, 'EINE-UEBTO', `Info records allow ${t.overDelivery} % over-delivery by default`);
  });
}

// SAP's region codes for India (T005S), and the state code at the start of a GSTIN.
export const REGION = { Pune: '13', Mumbai: '13', Nashik: '13', Rajkot: '06', Coimbatore: '22', Kanpur: '24', Kochi: '11', Hyderabad: '36' };
export const HOUSE_BANKS = [{ id: 'SHKN1', bankl: 'SHKN0000101', name: 'Sahyog Kosh National Bank' }, { id: 'DKVB1', bankl: 'DKVB0000214', name: 'Dakshin Vyapar Bank' }];
