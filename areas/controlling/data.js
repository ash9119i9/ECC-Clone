// What this company looks like: cost centres, suppliers of overhead and assets, asset names. Invented, no real firms.
import { lines, acc } from '../kit.js';

// cost centre|company|plant|category|group of the standard hierarchy|heads|text. The first block exists already and only gets its place in the hierarchy.
export const CENTRES = lines(`101100|1000|1010|F|RP1000F|112|Machine shop
101200|1000|1010|F|RP1000F|138|Assembly
101300|1000|1010|F|RP1000F|58|Paint and test
101400|1000|1010|H|RP1000H|34|Plant maintenance
101500|1000|1010|H|RP1000H|22|Quality laboratory
101600|1000|1010|L|RP1000L|24|Factory stores
102100|1000|1020|L|RP1000L|14|Spares depot
109100|1000||W|RP1000W|18|Administration
109200|1000||W|RP1000W|20|Finance and accounts
109300|1000||W|RP1000W|11|Information systems
201100|2000|2010|L|RP2000L|14|Export warehouse
209100|2000||W|RP2000W|9|Export office
101700|1000|1010|H|RP1000H|17|Tool room
101800|1000|1010|H|RP1000H|8|Power and utilities
101900|1000|1010|H|RP1000H|14|Production planning
103100|1000||W|RP1000W|12|Purchasing
103200|1000||V|RP1000V|31|Sales and marketing
103300|1000|1010|E|RP1000W|16|Design and development
109400|1000||W|RP1000W|8|Human resources
109500|1000|1010|S|RP1000H|7|Canteen and welfare
109600|1000|1010|H|RP1000H|6|Security and gardens
109700|1000||W|RP1000W|5|Directors office
203200|2000||V|RP2000W|7|Export sales`).map(([k, bukrs, werks, kosar, khinr, heads, text]) => ({ kostl: acc(k), bukrs, werks, kosar, khinr, heads: +heads, text, prctr: 'PC' + bukrs }));
// Set up and never used, and closed long ago. How many of each depends on the seed.
export const IDLE = lines(`103900|1000||W|RP1000W|Project office
109800|1000||W|RP1000W|Training centre
104100|1000|1010|H|RP1000H|Effluent treatment
103500|1000||V|RP1000V|Dealer development
203300|2000||V|RP2000W|Gulf liaison office
101850|1000|1010|H|RP1000H|Solar plant
104200|1000|1010|H|RP1000H|Rain water plant
109900|1000||W|RP1000W|Vehicle pool
203400|2000||V|RP2000W|East Africa liaison`);
export const CLOSED = lines(`101950|1000|1010|F|RP1000F|Foundry|20190331
101960|1000|1010|F|RP1000F|Old paint shop|20210930
102900|1000||L|RP1000L|Bhosari godown|20180331
103400|1000||V|RP1000V|Delhi sales office|20200630
201900|2000||L|RP2000L|Old export godown|20220331`);
export const LATE = { kostl: acc(101970), bukrs: '1000', werks: '1010', kosar: 'H', khinr: 'RP1000H', heads: 9, text: 'Pattern shop', prctr: 'PC1000' }; // closed near the end of the two years

// group|parent|text
export const HIERARCHY = lines(`RPSTD||Standard hierarchy
RP1000|RPSTD|Domestic company
RP1000F|RP1000|Production
RP1000H|RP1000|Plant services
RP1000L|RP1000|Stores and logistics
RP1000V|RP1000|Sales
RP1000W|RP1000|Administration
RP2000|RPSTD|Export company
RP2000L|RP2000|Export logistics
RP2000W|RP2000|Export administration`);

// key|name|town|region|state code|pin|companies|withholding tax|vendor group|terms
export const VENDORS = lines(`power|Paschim Urja Vitaran Ltd|Pune|13|27|411001|1000,2000||ZSRV|Z015
mobile|Sanvaad Mobile Services Ltd|Mumbai|13|27|400013|1000,2000||ZSRV|Z015
travel|Yatrika Business Travel Pvt Ltd|Pune|13|27|411004|1000,2000||ZSRV|Z015
adv|Rangrekha Advertising LLP|Mumbai|13|27|400021|1000,2000|C1|ZSRV|Z030
fair|Pradarshani Exhibitions Pvt Ltd|Delhi|30|07|110001|1000,2000|C1|ZSRV|Z030
audit|Bapat Lele & Associates LLP|Pune|13|27|411030|1000,2000|J1|ZSRV|Z030
legal|Nyayasetu Advocates LLP|Mumbai|13|27|400001|1000|J1|ZSRV|Z015
insure|Suraksha Kavach General Insurance|Mumbai|13|27|400020|1000,2000||ZSRV|0001
fuel|Indradhanu Petroleum Agency|Pune|13|27|411018|1000||ZDOM|Z015
paper|Lekhan Office Supplies|Pune|13|27|411002|1000,2000||ZDOM|Z030
cloud|Meghsutra Software Services Pvt Ltd|Bengaluru|10|29|560066|1000,2000|J1|ZSRV|Z030
train|Kaushalya Training Institute|Pune|13|27|411038|1000|J1|ZSRV|Z030
canteen|Annapurna Food Services|Pune|13|27|411019|1000|C1|ZSRV|Z015
machine|Yantradeep Machine Tools Ltd|Bengaluru|10|29|560058|1000||ZDOM|Z045
plant|Shaktipunj Industrial Equipment Ltd|Rajkot|06|24|360002|1000,2000||ZDOM|Z045
auto|Gatiman Motors Pvt Ltd|Pune|13|27|411005|1000,2000||ZDOM|Z015
computer|Sanganak Systems Pvt Ltd|Pune|13|27|411016|1000,2000||ZDOM|Z030
furniture|Asanika Furniture Works|Pune|13|27|411042|1000,2000||ZDOM|Z030
civil|Vastushilp Constructions Pvt Ltd|Pune|13|27|411007|1000,2000|C1|ZSRV|Z030`).map(([key, name, ort, regio, gst, pin, bukrs, wt, group, zterm]) => ({ key, name, ort, regio, gst, pin, bukrs: bukrs.split(','), wt, group, zterm }));

// Asset classes: class|account key|number range|life in years (book)|key (book)|life (cost accounting)|key|percent (income tax)|key|text
export const CLASSES = lines(`1000|10000|01|0|0000|0|0000|0|0000|Land
1100|11000|01|30|RPS5|30|LINA|10|IT10|Buildings
2000|20000|02|15|RPS5|12|LINA|15|IT15|Plant and machinery
3000|30000|03|10|RPS5|10|LINA|10|IT10|Furniture and fittings
3100|31000|03|8|RPS5|6|LINA|15|IT15|Vehicles
3200|32000|03|3|RPS5|4|LINA|40|IT40|Computers and IT equipment
3300|33000|03|5|RPS5|6|LINA|15|IT15|Office equipment
4000|40000|04|0|0000|0|0000|0|0000|Assets under construction
5000|50000|05|0|GWG|0|GWG|15|IT15|Low value assets
6000|60000|06|5|LINA|5|LINA|40|IT40|Software and licences`).map(([k, ktogr, numkr, life, key, life20, key20, rate, key15, text]) => ({ anlkl: k.padStart(8, '0'), ktogr: ktogr.padStart(8, '0'), numkr, text, terms: { '01': [+life, key, 0], 15: [0, key15, +rate], 20: [+life20, key20, 0] } }));
export const CLASS = Object.fromEntries(CLASSES.map(k => [+k.anlkl, k]));
// account key|cost|accumulated depreciation|depreciation
export const ASSET_ACCOUNTS = lines(`10000|1000||
11000|2000|2010|211100
20000|11000|11010|211000
30000|21000|21010|211200
31000|12000|12010|211300
32000|22000|22010|211400
33000|23000|23010|211500
40000|32000||
50000|24000|24010|211600
60000|31000|31010|211700`);

// class|names, | for several|low|high in INR|makers|cost centres. T and C in a name become a type number.
const M = lines(`1100|Factory shed bay #;Canteen building;Stores building extension;Compound wall and roads;Office block floor #;Substation building|1800000|42000000||101100,101200,101300,101600,109100
2000|CNC lathe T;Vertical machining centre T;Radial drilling machine T;Cylindrical grinder T;Horizontal boring machine T;Hydraulic press #0 T;Gear hobbing machine T;Balancing machine T;Welding set T;Band saw T|350000|8600000|Yantradeep;Toyonaka;Bridgeworth;Karkhana Tools|101100,101100,101200,101700
2000|Horizontal machining centre T;CNC turning centre T;Vertical turret lathe T;5-axis machining centre T|10000000|60000000|Yantradeep;Toyonaka;Bridgeworth|101100
2000|Powder coating line #;Cylinder and valve test rig T;Robotic welding cell T|4800000|32000000|Shaktipunj;Vayudoot;Karkhana Tools|101300,101200
2000|EOT crane # T;Assembly line conveyor section #;Hydro test rig T;Paint booth T;Shot blasting machine T;Performance test bed #|400000|6200000|Shaktipunj;Demagor;Vayudoot|101200,101300
2000|Air compressor T;Diesel generator #50 kVA;Transformer #00 kVA;Cooling tower T;Power factor panel T|220000|3800000|Shaktipunj;Vayudoot;Bijlee Controls|101800
2000|Coordinate measuring machine T;Hardness tester T;Spectrometer T;Universal testing machine T|180000|5200000|Mapan Instruments;Karl Zeitz|101500
2000|Forklift truck T;Pallet stacker T;Slotted angle racking bay #|90000|1500000|Gatiman;Bhaarvahak|101600,102100
3000|Office workstations set of #;Conference table;Steel cupboards set of #;Executive chairs set of #;Reception furniture;Canteen tables and benches|22000|380000|Asanika;Lohkar|109100,109200,103200,103300,109500,103100,109400
3100|Delivery van T;Passenger car T;Utility vehicle T;Tractor with trailer T|480000|2300000|Gatiman;Suvega|109700,103200,101600,109100
3200|Laptop T;Desktop computer T;Colour printer T;Network switch 24 port T;Server T;UPS 10 kVA T;Barcode printer T|38000|420000|Sanganak;Penta;Nexora|109300,109200,103300,103200,101900,103100,109100
3300|Air conditioner 2 T;Photocopier T;Projector T;Biometric attendance system T;CCTV recorder T;Water purifier T|26000|310000|Himsagar;Nexora|109100,109200,103200,109600,109400
5000|Pocket calculator set;Office stool;Telephone set;Toolbox;Wall clock set;First aid box;Extension ladder|900|4900||109100,101700,109400,101600
6000|CAD licence T;Design analysis software T;ERP user licences batch #;Nesting software T;Antivirus licences batch #|120000|2600000|Meghsutra;Formline|109300,103300`);
export const CATALOG = M.map(([k, names, lo, hi, makers, kostl]) => ({ k: +k, names: names.split(';'), lo: +lo, hi: +hi, makers: makers ? makers.split(';') : [], kostl: kostl.split(',').map(acc) }));
// Locations belong to a plant. Assets of the head office have none, only a room.
export const LOCATIONS = { 1010: { 'BAY-1': 'Machine shop', 'BAY-2': 'Assembly', 'BAY-3': 'Paint and test', TOOLROOM: 'Tool room', UTILITY: 'Power house', LAB: 'Quality laboratory', STORES: 'Factory stores' }, 1020: { DEPOT: 'Spares depot' }, 2010: { 'EXPORT-WH': 'Export warehouse' } };

// One asset. Small values are more frequent than large ones.
export function invent(r, k, bukrs = '1000', of) {
  const g = of || r.pick(CATALOG.filter(x => x.k === k)), name = r.pick(g.names), type = `${r.pick(['A', 'B', 'E', 'K', 'M', 'S', 'V', 'X'])}${r.pick(['', 'L', 'T', 'M'])}-${r.int(11, 99) * 10}`;
  const txt50 = name.replace('#', r.int(2, 9)).replace(/ T$/, ' ' + type).slice(0, 50), v = g.lo + (g.hi - g.lo) * r.next() ** 2.6, step = v > 1e6 ? 5000 : v > 5e4 ? 500 : 10;
  return { anlkl: CLASS[k].anlkl, k, txt50, typbz: / T$/.test(name) ? type : '', herst: g.makers.length ? r.pick(g.makers) : '', sernr: / T$/.test(name) && k >= 2000 ? `${r.pick(['SN', 'M', 'F', ''])}${r.int(100000, 9999999)}` : '', value: Math.max(500, Math.round(v / step) * step), kostl: bukrs === '2000' ? acc(k === 2000 ? 201100 : r.pick([209100, 209100, 203200])) : r.pick(g.kostl) };
}

// Overhead of every month: vendor|account|tax|text|bills a month (company 1000, company 2000)|low|high per bill|lines|cost centres ('*' all)
// The level fits net sales of about 1.35 billion: together with rent, repairs and services from purchasing, other costs are about 7 % of sales.
export const OVERHEAD = lines(`power|471000|V0|Electricity|1|0|1750000|2350000|1|101800
power|471000|V0|Electricity|0|1|62000|98000|1|201100
fuel|472000|V0|Diesel for generator|2|0|55000|190000|1|101800
mobile|473000|G1|Mobile phones|1|1|22000|76000|6|*
mobile|473000|G1|Telephone exchange and leased lines|1|0|58000|84000|1|109300
travel|474100|G2|Travel|11|3|4200|112000|2|103200,103100,103300,109700,109200,101400,101500,203200
paper|476000|G1|Stationery and printing|5|1|2500|39000|4|*
cloud|478100|G1|Software subscriptions|1|0|180000|390000|1|109300
cloud|478100|G1|Mail and office licences|0|1|14000|32000|1|209100
canteen|440000|V0|Canteen supplies|2|0|220000|340000|1|109500
train|440100|G1|Training|1|0.1|18000|140000|2|109400,103200,101500,101200
legal|478000|G1|Legal advice|0.7|0.1|35000|270000|1|109700,109200
adv|477000|G1|Newspaper advertisement|1.6|0.4|38000|240000|1|103200,109400,203200
insure|475000|G1|Vehicle insurance|1|0.1|12000|64000|1|109100,101600,109700`).map(([v, hkont, mwskz, text, n1, n2, lo, hi, parts, kostl]) => ({ v, hkont: acc(hkont), mwskz, text, n: { 1000: +n1, 2000: +n2 }, lo: +lo, hi: +hi, parts: +parts, kostl: kostl === '*' ? null : kostl.split(',').map(acc) }));
// Bills of certain months: vendor|account|tax|text|month|company|low|high|cost centres, one line for each
export const YEARLY = lines(`insure|475000|G1|Fire and machinery insurance|04|1000|420000|980000|101100,101200,101600,109100
insure|475000|G1|Fire and burglary insurance|04|2000|150000|240000|201100
insure|475000|G1|Marine and transit policy|10|1000|560000|840000|101600
audit|478000|G1|Statutory audit fee|05|1000|1350000|1450000|109200
audit|478000|G1|Limited review and tax audit|01,07,10|1000|300000|380000|109200
audit|478000|G1|Statutory audit fee|05|2000|260000|300000|209100
audit|478000|G1|Limited review and tax audit|01,07,10|2000|60000|85000|209100
cloud|478100|G1|ERP maintenance contract|01|1000|1500000|1700000|109300`).map(([v, hkont, mwskz, text, months, bukrs, lo, hi, kostl]) => ({ v, hkont: acc(hkont), mwskz, text, months: months.split(','), bukrs, lo: +lo, hi: +hi, kostl: kostl.split(',').map(acc) }));

// Statistical key figures: key|unit|1 fixed value, 2 total of the month|text
export const FIGURES = lines(`HEADS|EA|1|Employees
SPACE|M2|1|Floor space
PHONES|EA|1|Telephones
PCS|EA|1|Workplaces with a computer
POWER|KWH|2|Electricity by meter`).map(([stagr, unit, grtyp, text]) => ({ stagr, unit, grtyp, text }));
const SPACE = { 101100: 5200, 101200: 4600, 101300: 2100, 101400: 650, 101500: 480, 101600: 3800, 101700: 720, 101900: 160, 102100: 1900, 103100: 130, 103200: 310, 103300: 260, 109100: 420, 109200: 240, 109300: 150, 109400: 110, 109500: 540, 109700: 120 }, POWER = { 101100: 118000, 101200: 26000, 101300: 47000, 101400: 6200, 101500: 9800, 101600: 5400, 101700: 14500, 109100: 9100, 109500: 4300 };
// What a cost centre has of a key figure. heads: the people on it now.
export const figure = (stagr, k, heads = k.heads) => { const n = +k.kostl; return { HEADS: heads, SPACE: SPACE[n] || 0, PHONES: Math.max(1, Math.round(heads * (k.kosar === 'F' ? 0.05 : 0.45))), PCS: Math.max(1, Math.round(heads * (k.kosar === 'F' ? 0.06 : k.kosar === 'W' || k.kosar === 'V' ? 0.95 : 0.4))), POWER: POWER[n] || 0 }[stagr]; };

// Allocations. Cycle|company|D distribution, A assessment|text|valid from|X cumulative: what is left since the first period of the year, so a month with more credit than cost is made up for in the next. Segment: cycle|name|text|senders|receivers|cost elements that move (from-to)|assessment cost element|key figure, or fixed percentages
export const CYCLES = lines(`DPOWER|1000|D|Power to users
DPHONE|1000|D|Telephone to users
AUTILS|1000|A|Utilities, rest
ACANTN|1000|A|Canteen and personnel
AITSRV|1000|A|IT services
AMAINT|1000|A|Maintenance, rest|20241201|X
AEXPOF|2000|A|Export office`).map(([cycle, bukrs, kind, text, start = '20240401', sum = '']) => ({ cycle, bukrs, kind: { D: 'V', A: 'U' }[kind] /* T811C-ALART */, text, start, sum }));
const USERS = '101100,101200,101300,101400,101500,101600,101700,101900,103100,103200,103300,109100,109200';
export const SEGMENTS = lines(`DPOWER|POWER|Power by meter|101800|101100,101200,101300,101400,101500,101600,101700,109100,109500|471000-472000||POWER
DPHONE|PHONES|Telephone by extension|109300|101100,101200,101300,101400,101500,101600,101700,101900,102100,103100,103200,103300,109100,109200,109400,109500,109600,109700|473000||PHONES
AUTILS|REST|Air, water and crew by space|101800|101100,101200,101300,101700|1-999999|631000|SPACE
ACANTN|CANTEEN|Canteen by employees|109500|${USERS}|1-999999|632000|HEADS
ACANTN|PERSONNEL|Personnel by employees|109400|${USERS}|1-999999|632000|HEADS
AITSRV|IT|IT services by workplaces|109300|101400,101500,101600,101900,102100,103100,103200,103300,109100,109200,109400,109700|1-999999|633000|PCS
AMAINT|REST|Maintenance not booked on orders|101400|101100,101200,101300,101500,101600,101700|1-999999|635000|40,24,16,6,7,7
AEXPOF|OFFICE|Export office, fixed shares|209100|201100,203200|1-999999|634000|60,40`).map(([cycle, name, text, from, to, kstar, own, basis]) => ({ cycle, name, text, from: from.split(',').map(acc), to: to.split(',').map(acc), kstar: kstar.split('-').map(acc), own: own && acc(own), stagr: /^\d/.test(basis) ? '' : basis, percent: /^\d/.test(basis) ? basis.split(',').map(Number) : null }));

// Internal orders: order type|text|settlement
export const ORDER_TYPES = lines(`ZMKT|Marketing campaigns|OC
ZFAI|Trade fairs|OC
ZREP|Repairs and small projects|OC
ZINV|Investment orders|IV`);
export const ORDER_WORDS = { ZMKT: ['Monsoon campaign', 'Dealer meet', 'Product launch', 'Catalogue and brochures', 'Farm pumpset drive', 'Festival offer', 'Service camp', 'Website relaunch'], ZFAI: ['Industrial expo', 'Water technology fair', 'Machine tool exhibition', 'Export fair', 'Agri expo'], ZREP: ['Roof repair', 'Drainage repair', 'Relocation of offices', 'Crane rail alignment', 'Fire safety work', 'Road resurfacing'], ZINV: ['Test bed automation', 'Material handling system', 'Rainwater harvesting', 'Dust extraction system', 'Tool storage system'] };
