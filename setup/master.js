// Master data: vendors with their banks, materials with their valuation, info records with prices and source lists.
// Everything is first planned in memory, then sorted by creation date and numbered, as a system that grew over ten years would be.
import { ACC } from './company.js';
import { addDays, daysBetween, fiscal, pad, r2, sum } from '../core/util.js';
import { creator, luw } from './users.js';
import { COST_CENTRES, REGION } from './customizing.js';
import { HSN, productRange } from '../areas/production/range.js';

const list = s => s.trim().split(/\s+/), lines = s => s.trim().split('\n').map(l => l.trim().split('|'));

// ---------- Words for invented companies ----------
const WORDS = list(`Aravind Ashwamedh Avanti Bhagirath Bhavani Chaitra Chandrakala Darshana Devgad Dhanvi Dhruvtara Ekveera Gandhar Girija Gomati Harihar Hemavati Indrayani Jagruti Janaki Jyotsna Kadamba Kalindi
Kamalakar Kanchan Kaustubh Keshav Kirtan Kohinar Kshitij Lakshya Lokesh Madhura Mandar Mangalam Manjiri Mayur Meghdoot Mohini Mrugank Nakshatra Nandadeep Narmad Navrang Nilgund Nirmal Omkara Padmaja Pallavan Panchavati
Parijat Pinak Prabhat Prerana Purnima Rajhans Ramdoot Revati Rohini Rukmini Sadhana Sagarika Samarth Sandesh Sanjeevan Saptarshi Sarvodaya Shardul Shivneri Shubhada Siddhesh Sindhura Sukhada Sumangal Suvarna Swarali Tapovan
Tejomaya Tribhuvan Trimurti Tulsi Udayan Ujjwala Urmila Vaibhavi Vajra Vanraj Varad Vasundhara Vedant Vighnesh Vijayant Vindhya Vishwajeet Yashodhan Yugandhar`);
// trade|material groups|share|name words
const TRADES = lines(`bar|01001,01002|13|Steel,Alloys,Steel Traders,Metals
sheet|01002,01001|8|Sheet Metals,Plates,Steel Centre
cast|01003|12|Castings,Forgings,Foundry,Engineering Works
wire|01004|7|Wires,Conductors,Copper Products
rubber|01005,02003|8|Rubber,Polymers,Seals
bearing|02001|8|Bearings,Bearing House,Transmission
electric|02002|11|Electricals,Controls,Switchgear
hydraulic|02003|8|Hydraulics,Pneumatics,Fluid Systems
tools|02004|9|Tools,Tooling,Carbide Tools
fastener|02005|9|Fasteners,Bolts,Hardware
oil|02006|5|Lubricants,Petrochem,Oils
box|03001,03003|10|Packaging,Cartons,Packwell
pallet|03002|6|Timber,Pallets,Wood Products
film|03003,03001|6|Films,Labels,Printpack`).map(([k, g, share, names]) => ({ k, groups: g.split(','), share: +share, names: names.split(',') }));
const SUFFIX = [['Pvt Ltd', 34], ['Industries', 14], ['Enterprises', 14], ['& Co', 10], ['LLP', 7], ['Traders', 6], ['Corporation', 5], ['', 10]];
// town|SAP region|GST state code|postal code start|dialling code
const TOWNS = lines(`Pune|13|27|4110|020
Mumbai|13|27|4000|022
Nashik|13|27|4220|0253
Aurangabad|13|27|4310|0240
Kolhapur|13|27|4160|0231
Rajkot|06|24|3600|0281
Ahmedabad|06|24|3800|079
Vadodara|06|24|3900|0265
Coimbatore|22|33|6410|0422
Chennai|22|33|6000|044
Bengaluru|10|29|5600|080
Belgaum|10|29|5900|0831
Kochi|11|32|6820|0484
Kanpur|24|09|2080|0512
Noida|24|09|2013|0120
Hyderabad|36|36|5000|040
Delhi|30|07|1100|011
Faridabad|07|06|1210|0129
Ludhiana|19|03|1410|0161
Jaipur|20|08|3020|0141
Kolkata|25|19|7000|033
Indore|12|23|4520|0731`).map(([ort, regio, gst, pin, std]) => ({ ort, regio, gst, pin, std }));
// State industrial estates have their own names: MIDC in Maharashtra, GIDC in Gujarat, SIDCO in Tamil Nadu.
const ESTATE = { 13: ['MIDC Phase I', 'MIDC Phase II', 'MIDC Phase III'], '06': ['GIDC Phase I', 'GIDC Estate'], 22: ['SIDCO Estate', 'SIDCO Phase II'] };
const BANKS = lines(`NVDB|Navodit Bank
SRYJ|Suryajyoti Bank
MLCB|Malhar Cooperative Bank
PRGN|Pragatik Bank
VKSB|Vikasini Bank
ANCH|Anchal Grameen Bank
TRNG|Tarang Commercial Bank
UDGM|Udgam Merchant Bank`);
// name|country|town|postal code|currency|material groups|bank key
const FOREIGN = lines(`Halvorsen Dichtungen GmbH|DE|Wuppertal|42103|EUR|01005|DE33050000
Nordkamp Lager GmbH|DE|Schweinfurt|97421|EUR|02001|DE79350000
Brennfeld Hydraulik GmbH|DE|Lohr|97816|EUR|02003|DE79050000
Reisacher Werkzeuge KG|DE|Reutlingen|72764|EUR|02004|DE64050000
Castellan Precisione SpA|IT|Brescia|25121|EUR|01003|IT0350011200
Officine Varesella Srl|IT|Varese|21100|EUR|02003|IT0503410800
Brightwater Seals Inc|US|Akron OH|44308|USD|01005|041200000
Tollgate Bearing Supply Inc|US|Canton OH|44702|USD|02001|041500000
Pinecrest Carbide Corp|US|Greensburg PA|15601|USD|02004|043300000
Ningbo Yulang Machinery Co Ltd|CN|Ningbo|315000|USD|01003|CN103332000
Wuxi Hengtaro Wire Co Ltd|CN|Wuxi|214000|USD|01004|CN103302000
Jiangyin Lanfeng Alloy Co Ltd|CN|Jiangyin|214400|USD|01001|CN103302100
Harrowgate Controls Ltd|GB|Leeds|LS1 4AP|EUR|02002|GB400500
Orchard Vale Trading Pte Ltd|SG|Singapore|049315|USD|02002|SG7339`);
// name words|text|account|tax type|monthly or not|with purchase order|low|high|companies|cost centres
const SERVICES = lines(`Electrical Contractors|Electrical maintenance contract|repairs|C1|monthly|po|18000|65000|1000|101400
Engineering Services|Repair of machine tools|repairs|C1||po|12000|240000|1000|101400,101100
Hydraulic Services|Press overhaul and repair|repairs|C1||po|25000|180000|1000|101400
Air Systems|Compressor maintenance contract|repairs|C1|monthly|po|15000|40000|1000|101400
Calibration Lab|Calibration of gauges|services|J1||po|8000|45000|1000|101500
Testing Laboratory|Material test charges|services|J1||po|5000|30000|1000|101500
Facility Services|Housekeeping|services|C1|monthly|po|60000|160000|1000,2000|109100,209100
Security Services|Security guards|services|C1|monthly|po|90000|210000|1000,2000|109100,201100
Manpower Services|Contract labour, stores|services|C1|monthly|po|70000|260000|1000,2000|101600,201100
Civil Contractors|Civil repair work|repairs|C1||po|30000|400000|1000|101400
Painters|Painting of sheds|repairs|C1||po|20000|150000|1000|101300
Roadways|Freight inward and outward|freight|C1||fi|4000|60000|1000,2000|101600,102100,201100
Transport|Local transport|freight|C1||fi|2500|25000|1000,2000|101600,102100,201100
Logistics|Container freight and handling|freight|C1||fi|20000|190000|2000|201100
Courier|Courier charges|freight|C1|monthly|fi|1500|9000|1000,2000|109100,209100
Telecom|Telephone and internet|telecom||monthly|fi|6000|38000|1000,2000|109300,209100
Estates|Rent of godown|rent|R1|monthly|fi|45000|180000|1000,2000|102100,201100
Caterers|Canteen services|services|C1|monthly|fi|40000|130000|1000|109100
Infotech|Computer maintenance|office|J1|monthly|po|15000|70000|1000|109300
Stationers|Printing and stationery|office|||fi|1500|18000|1000,2000|109100,209100
Consultants|Professional fees|services|J1||fi|20000|150000|1000,2000|109200,209100
Travels|Vehicle hire|services|C1|monthly|fi|12000|60000|1000,2000|109100,209100`)
  .map(([name, txt, acc, wt, freq, by, lo, hi, bukrs, kostl]) => ({ name, txt, acc, wt, freq, po: by === 'po', lo: +lo, hi: +hi, bukrs: bukrs.split(','), kostl: kostl.split(',').map(k => k.padStart(10, '0')) }));

// ---------- Tax numbers ----------
const A36 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ', LETTERS = A36.slice(10);
// The check character a real GSTIN of these 14 characters would have.
export function gstCheck(s) { let t = 0; [...s].forEach((c, i) => { const p = A36.indexOf(c) * (i % 2 ? 2 : 1); t += Math.floor(p / 36) + p % 36; }); return A36[(36 - t % 36) % 36]; }
// Right shape, wrong check character. So none of these numbers can belong to a real firm.
function gstin(r, state, name) {
  const L = () => LETTERS[r.int(0, 25)], s = `${state}${L()}${L()}${L()}${/Pvt|Ltd/.test(name) ? 'C' : 'F'}${name[0].toUpperCase()}${pad(r.int(1, 9999), 4)}${L()}1Z`;
  return s + A36[(A36.indexOf(gstCheck(s)) + r.int(1, 35)) % 36];
}

// ---------- Materials ----------
const PART = { pump: ['Volute casing', 'Impeller', 'Back plate', 'Shaft blank', 'Bearing bracket'], valve: ['Valve body', 'Bonnet', 'Gate disc', 'Stem blank', 'Yoke'], motor: ['Stator frame', 'End shield', 'Rotor shaft', 'Fan hub', 'Terminal box'], gear: ['Gear blank', 'Gear case', 'Pinion shaft', 'Bearing cap', 'Cover plate'], compressor: ['Cylinder block', 'Crankcase', 'Piston blank', 'Valve plate', 'Flywheel'], fan: ['Fan hub', 'Blade casting', 'Motor bracket', 'Down rod end', 'Canopy'], boiler: ['Header casting', 'Burner body', 'Manhole cover', 'Grate bar', 'Flange blank'] };
const GRADE = { steel: ['EN8', 'EN19', 'SS304', 'SS316'], brass: ['IS319', 'CZ108', 'EN8', 'SS304'], copper: ['ETP', 'EN8', 'M400', 'SS304'], 'alloy steel': ['EN24', '20MnCr5', 'EN353', '42CrMo4'], 'cast iron': ['EN8', 'EN19', 'FG260', 'SG400'], aluminium: ['6061', '6082', 'EN8', 'SS304'], 'boiler plate': ['SA516', 'IS2002', 'EN8', 'SS304'] };
// Each group makes [description, unit, price in INR, weight in KG, HSN code, usual order quantity].
const MAKE = {
  '01001': (r, c) => { const g = r.pick(GRADE[c.metal]), d = r.pick([16, 20, 25, 32, 40, 50, 63, 75, 90, 110, 125]); return [`${g} ${r.pick(['round bar', 'hex bar', 'bright bar', 'flat bar'])} ${d} mm`, 'KG', r.int(6800, 34000) / 100, 1, '7214', r.pick([500, 1000, 2000, 3000])]; },
  '01002': (r, c) => [`${r.pick(['CR sheet', 'HR plate', 'SS sheet', 'GI sheet', 'MS plate'])} ${r.pick(['1.2', '1.6', '2.0', '3.0', '5.0', '8.0', '10', '12', '16'])} mm x ${r.pick([1250, 1500, 2000])}`, 'KG', r.int(6200, 29000) / 100, 1, '7208', r.pick([1000, 2000, 4000])],
  '01003': (r, c) => { const w = r.int(8, 640) / 10; return [`${r.pick(PART[c.product])} ${r.pick(['casting', 'rough', 'machined', 'forged'])} ${r.pick(['A', 'B', 'C', 'D', 'E', 'F'])}${r.int(10, 99)}`, 'EA', r2(w * r.int(95, 190)), w, '7325', r.pick([25, 50, 100, 150])]; },
  '01004': r => [`${r.pick(['Enamelled wire', 'Winding wire', 'Copper strip', 'Copper rod'])} ${r.pick(['0.40', '0.56', '0.71', '0.90', '1.12', '1.40', '2.0', '6.0', '8.0'])} mm`, 'KG', r.int(78000, 104000) / 100, 1, '8544', r.pick([100, 200, 300, 500])],
  '01005': r => [`${r.pick(['O-ring', 'Oil seal', 'Gasket', 'Mechanical seal', 'Rubber bush'])} ${r.int(12, 220)} x ${r.pick([3, 4, 5, 6, 8])} ${r.pick(['NBR', 'FKM', 'EPDM', 'PTFE'])}`, 'EA', r.int(600, 48000) / 100, r.int(5, 400) / 1000, '4016', r.pick([100, 200, 500, 1000])],
  '02001': r => { // the size code times 5 is the bore in mm. Weight and price grow with it
    const [k, series, seals, perKg, heavy] = r.pick([['Ball bearing', ['60', '62', '63'], ['ZZ', '2RS', 'C3', ''], 750, 0.45], ['Spherical roller bearing', ['222', '223'], ['C3', 'K', 'E', 'EK'], 1300, 0.75], ['Taper bearing', ['302', '303', '322'], ['', 'J2', 'A', 'P6'], 700, 0.62], ['Pillow block', ['UCP2', 'UCF2', 'UCFL2'], ['', ' SS', ' TB', ' VT'], 330, 2.4]]), s = r.pick(series), n = Math.max(s.startsWith('22') ? 8 : 4, r.int(4, 28)), size = s.startsWith('UC') ? 4 + n % 15 : n, seal = r.pick(seals), f = r.int(18000, 980000) / 980000, kg = Math.max(0.05, Math.round(heavy * (size / 10) ** 2.7 * (0.8 + r.int(1, 90) / 250) * 100) / 100);
    return [`${k} ${s}${pad(size, 2)}${s.startsWith('UC') || !seal ? seal : ' ' + seal}`, 'EA', r2((110 + kg * perKg) * (0.75 + f * 0.6)), kg, '8482', r.pick([4, 6, 10, 20])]; },
  '02002': r => { // [name, lowest and highest price, size and rating]
    const [k, lo, hi, what] = r.pick([['Contactor', 450, 9500, (i, v) => `${[9, 12, 18, 25, 32, 40, 65, 95][i]}A ${['230V', '415V', '24V DC'][v]} coil`], ['MCB', 180, 2600, (i, v) => `${[6, 10, 16, 20, 25, 32, 40, 63][i]}A ${v + 1} pole C curve`], ['Overload relay', 400, 3800, (i, v) => `${['1.6-2.5', '2.5-4', '4-6.3', '6.3-10', '9-14', '13-18', '17-25', '23-32'][i]}A ${['size 0', 'size 1', 'size 2'][v]}`], ['Proximity switch', 480, 3200, (i, v) => `${['M8', 'M12', 'M18', 'M30'][i % 4]} ${['PNP', 'NPN', 'NAMUR'][v]} ${i > 3 ? 'NC' : 'NO'}`], ['Limit switch', 350, 2900, (i, v) => `${['roller', 'plunger', 'lever', 'rod'][i % 4]} IP${[54, 65, 67][v]}${i > 3 ? ' 2 contacts' : ''}`], ['Push button', 90, 650, (i, v) => `22 mm ${['red', 'green', 'black', 'yellow', 'blue', 'white', 'mushroom', 'key'][i]} ${['1 NO', '1 NC', '1 NO + 1 NC'][v]}`], ['Control cable', 2600, 14500, (i, v) => `${[2, 3, 4, 5, 7, 12, 18, 24][i]} core ${['0.75', '1.0', '1.5'][v]} sqmm 100 m`], ['SMPS', 900, 7800, (i, v) => `${[1, 2.5, 5, 10, 15, 20, 30, 40][i]}A ${[12, 24, 48][v]}V DC`]]);
    return [`${k} ${what(r.pick([0, 1, 2, 3, 4, 5, 6, 7]), r.pick([0, 1, 2]))}`, 'EA', r2(lo + (hi - lo) * (r.int(12000, 1450000) / 1450000) ** 1.5), r.int(1, 45) / 10, '8536', r.pick([2, 5, 10, 25])]; },
  '02003': r => {
    const [k, lo, hi, what] = r.pick([['Hydraulic hose', 420, 3900, (s, b) => `${s} in ${Math.round(b * 0.8 / 5) * 5 + 80} bar`], ['Air cylinder', 1500, 13500, (s, b) => `${{ '1/4': 32, '3/8': 40, '1/2': 50, '3/4': 63, 1: 100 }[s]} x ${Math.round(b / 25) * 25} mm 10 bar`], ['Solenoid valve', 1100, 9800, (s, b) => `${s} in ${b % 2 ? '24V DC' : '230V'} ${6 + b % 5} bar`], ['Pressure gauge', 380, 2600, (s, b) => `${s === '1/4' ? 63 : 100} mm 0-${[6, 10, 16, 25, 60, 100, 160, 250, 400][b % 9]} bar`], ['FRL unit', 1400, 8600, (s, b) => `${s} in ${8 + b % 9} bar`], ['Seal kit', 350, 4200, (s, b) => `for ${s === '1/4' || s === '3/8' ? 'air' : 'hydraulic'} cylinder ${[32, 40, 50, 63, 80, 100, 125, 160][b % 8]} mm`]]);
    return [`${k} ${what(r.pick(['1/4', '3/8', '1/2', '3/4', '1']), r.int(50, 400))}`, 'EA', r2(lo + (hi - lo) * (r.int(35000, 2400000) / 2400000) ** 1.4), r.int(2, 120) / 10, '8481', r.pick([2, 4, 6, 10])]; },
  '02004': r => {
    const [k, lo, hi, what] = r.pick([['Carbide insert', 170, 720, (i, g) => `${['CNMG 120408', 'CNMG 120404', 'TNMG 160408', 'WNMG 080408', 'DNMG 150608', 'CCMT 09T304', 'SNMG 120408', 'VBMT 160404'][i]} ${['P20', 'P30', 'K10', 'M25', 'K20'][g]}`], ['HSS drill', 60, 950, (i, g) => `${[3, 5, 6.8, 8.5, 10.2, 12, 14, 17.5][i]} mm ${['short', 'long', 'cobalt', 'TiN', 'taper shank'][g]}`], ['End mill', 420, 4200, (i, g) => `${[4, 6, 8, 10, 12, 16, 20, 25][i]} mm ${['2 flute', '3 flute', '4 flute', 'ball nose', 'roughing'][g]}`], ['Tap', 160, 1700, (i, g) => `${['M4', 'M5', 'M6', 'M8', 'M10', 'M12', 'M16', 'M20'][i]} ${['HSS', 'spiral point', 'spiral flute', 'bottoming', 'TiN'][g]}`], ['Reamer', 450, 3100, (i, g) => `${[6, 8, 10, 12, 16, 20, 25, 32][i]} mm H7 ${['HSS', 'carbide', 'taper shank', 'shell', 'adjustable'][g]}`], ['Grinding wheel', 380, 3600, (i, g) => `${[150, 200, 250, 300, 350, 400, 450, 500][i]} mm ${['A46', 'A60', 'WA60', 'WA80', 'GC60'][g]}`]]);
    return [`${k} ${what(r.pick([0, 1, 2, 3, 4, 5, 6, 7]), r.pick([0, 1, 2, 3, 4]))}`, 'EA', r2(lo + (hi - lo) * (r.int(9000, 420000) / 420000) ** 1.3), r.int(1, 60) / 100, '8207', r.pick([10, 20, 50, 100])]; },
  '02005': r => { const d = r.pick([6, 8, 10, 12, 16, 20, 24]), k = r.pick(['Hex bolt', 'Allen screw', 'Stud', 'Dowel pin', 'Hex nut', 'Spring washer']), l = /nut|washer/.test(k) ? 0 : r.pick([20, 25, 30, 40, 50, 65, 80, 100, 120]), w = Math.max(0.002, d * d * ((l || d) + d) * 6.2e-6); return [`${k} M${d}${l ? ' x ' + l : ''} ${r.pick(['8.8', '10.9', '12.9', 'SS304'])}${l ? '' : r.pick(['', ' zinc', ' black'])}`, 'EA', r2(Math.max(0.9, w * r.int(260, 520))), w, '7318', r.pick([200, 500, 1000, 2000])]; },
  '02006': r => [`${r.pick(['Hydraulic oil', 'Gear oil', 'Cutting oil', 'Spindle oil', 'Compressor oil'])} VG ${r.pick([10, 22, 32, 46, 68, 100, 150, 220, 320])}${r.pick(['', ' AW', ' EP'])}`, 'L', r.int(11000, 46000) / 100, 0.88, '2710', r.pick([210, 420, 630])],
  '03001': (r, c) => [`${r.pick(['Corrugated box', 'Printed carton', 'Duplex box'])} ${r.int(20, 90)} x ${r.int(20, 60)} x ${r.int(15, 50)} cm ${r.pick(['3 ply', '5 ply', '7 ply'])}`, 'EA', r.int(1200, 19000) / 100, r.int(20, 180) / 100, '4819', r.pick([200, 500, 1000])],
  '03002': r => [`${r.pick(['Pine pallet', 'Wooden crate', 'Plywood box', 'Skid'])} ${r.pick([800, 1000, 1200])} x ${r.pick([600, 800, 1000])} mm ${r.pick(['2-way', '4-way', 'heavy'])}`, 'EA', r.int(38000, 290000) / 100, r.int(80, 420) / 10, '4415', r.pick([25, 50, 100])],
  '03003': r => [`${r.pick(['Stretch film', 'BOPP tape', 'VCI film', 'Barcode label', 'Bubble wrap'])} ${r.pick([48, 72, 100, 300, 500, 1000])} mm ${r.pick(['23 mic', '40 mic', '50 mic', '80 mic'])}`, 'ROL', r.int(4500, 86000) / 100, r.int(2, 90) / 10, '3920', r.pick([20, 50, 100])],
  '07001': (r, c) => { const p = r.pick(productRange(c.product)); return [p.txt, 'EA', p.price, p.weight, HSN[c.product], 10]; }, // the range is in areas/production/range.js
};
const TYPES = {
  ROH: { n: 130, bklas: '3000', groups: [['01001', 34], ['01002', 26], ['01003', 40], ['01004', 14], ['01005', 26]], from: 10000000, nr: '01', lgort: '0001', ekgrp: '001', vprsv: 'V' },
  ERSA: { n: 200, bklas: '3040', groups: [['02001', 34], ['02002', 46], ['02003', 34], ['02004', 34], ['02005', 38], ['02006', 14]], from: 20000000, nr: '02', lgort: '0003', ekgrp: '002', vprsv: 'V' },
  VERP: { n: 50, bklas: '3050', groups: [['03001', 24], ['03002', 14], ['03003', 12]], from: 30000000, nr: '03', lgort: '0001', ekgrp: '003', vprsv: 'V' },
  FERT: { n: 20, bklas: '7920', groups: [['07001', 1]], from: 70000000, nr: '04', lgort: '0002', ekgrp: '', vprsv: 'S' },
};

const upper = (s, n) => s.toUpperCase().slice(0, n).trim();
// Creation dates: many at the start of the system, then fewer each year.
const day = (r, end) => { const d = r.chance(0.35) ? addDays('20140315', r.int(0, 200)) : addDays('20141001', Math.floor(r.next() ** 1.15 * daysBetween('20141001', end))); return d; };

// ---------- Plan the vendors ----------
function planVendors(c, r) {
  const all = [], names = new Set(), prefixUse = new Map(), before = addDays(c.start, -45);
  const name = words => { for (;;) { const p = r.pick(WORDS); if ((prefixUse.get(p) || 0) >= 2) continue; const n = `${p} ${words}`; if (names.has(n) || (prefixUse.get(p) && all.some(v => v.name.startsWith(p) && v.trade === words))) continue; prefixUse.set(p, (prefixUse.get(p) || 0) + 1); names.add(n); return n; } };
  const home = TOWNS.find(t => t.ort === c.town) || TOWNS[0], town = () => r.chance(0.5) ? home : r.pick(TOWNS);
  const place = t => ({ town: t, street: `${r.pick(['Plot', 'Gala', 'Shed', 'Unit', 'Block'])} ${r.pick(['', 'A-', 'B-', 'C-'])}${r.int(1, 240)}${r.chance(0.8) ? ',' : ''} ${r.pick([...ESTATE[t.regio] || ['Industrial Area', 'Indl Area Phase II'], 'Udyog Nagar', 'Industrial Estate', 'Station Road', 'Market Yard Road', 'Ring Road', 'Link Road'])}`, pin: t.pin + r.int(10, 99), tel: `${t.std} 1${pad(r.int(0, 999999), 6)}` });
  const bank = t => { const [k] = r.pick(BANKS); return { banks: 'IN', bankl: `${k}0${pad(TOWNS.indexOf(t) + 1, 2)}${pad(r.int(1, 4) * 100 + 7, 4)}`, bankn: String(r.int(10, 98)) + pad(r.int(0, 999999999), 9) }; };
  const add = v => { if (v.name.length > 35) v.name = v.name.split(' ').slice(0, -1).join(' '); all.push(v); return v; };
  const domestic = (group, x) => { const p = place(x.t || town()); delete x.t; return add({ group, land: 'IN', waers: 'INR', ...p, tax: gstin(r, p.town.gst, x.name), bank: bank(p.town), erdat: day(r, before), ...x }); };
  const suffix = () => r.weighted(SUFFIX);

  for (const t of TRADES) for (let i = 0; i < t.share; i++) { const w = r.pick(t.names), s = suffix(); domestic('ZDOM', { name: `${name(w)} ${/Traders|Works|House/.test(w) && s === 'Traders' ? '' : s}`.trim(), trade: w, groups: t.groups, bukrs: t.groups[0][0] === '0' && t.groups[0][1] === '3' ? (r.chance(0.6) ? ['1000', '2000'] : ['1000']) : r.chance(0.12) ? ['1000', '2000'] : ['1000'] }); }
  for (let i = 0; i < 40; i++) { const s = SERVICES[i % SERVICES.length]; domestic('ZSRV', { name: `${name(s.name)} ${r.chance(0.35) ? r.pick(['Pvt Ltd', '& Co', 'LLP']) : ''}`.trim(), trade: s.name, service: s, bukrs: s.bukrs.length === 2 ? r.pick([['1000'], ['1000', '2000'], ['1000', '2000'], ['2000']]) : s.bukrs, t: r.chance(0.8) ? (s.bukrs[0] === '2000' ? TOWNS[1] : home) : town() }); }
  // Every service needs at least one vendor in each of its companies.
  for (const s of SERVICES) for (const b of s.bukrs) { const vs = all.filter(v => v.service === s); if (!vs.some(v => v.bukrs.includes(b))) vs[0].bukrs = [...new Set([...vs[0].bukrs, b])].toSorted(); }
  for (const [n, land, ort, pin, waers, g, bankl] of FOREIGN) add({ group: 'ZIMP', name: n, land, town: { ort, regio: '' }, street: `${r.pick(['Industriestrasse', 'Hafenweg', 'Ringstrasse']).replace(/.*/, x => land === 'DE' ? x : r.pick(['Harbour Road', 'Mill Lane', 'Foundry Street', 'Canal Road']))} ${r.int(2, 180)}`, pin, tel: `00 1${pad(r.int(0, 999999), 6)}`, waers, groups: g.split(','), tax: '', bank: { banks: land, bankl, bankn: String(r.int(100, 999)) + pad(r.int(0, 9999999), 7) }, bukrs: ['1000'], erdat: day(r, before) });
  add({ group: 'ZONE', name: 'One-time vendor domestic', land: 'IN', waers: 'INR', town: home, street: '', pin: '', tel: '', tax: '', bank: null, bukrs: ['1000', '2000'], erdat: '20140322', oneTime: true });
  add({ group: 'ZONE', name: 'One-time vendor travel', land: 'IN', waers: 'INR', town: home, street: '', pin: '', tel: '', tax: '', bank: null, bukrs: ['1000'], erdat: '20140322', oneTime: true });

  // --- Pairs. The second one of a pair was created later by somebody who did not search first.
  const free = r.shuffle(all.filter(v => v.group === 'ZDOM' && v.erdat < '20230101')), pairs = [], decoys = [];
  const later = v => { const end = r.chance(0.25) ? addDays(c.end, -150) : before, span = daysBetween(v.erdat, end); return addDays(v.erdat, r.int(Math.min(200, span), span)); };
  const restreet = v => r.chance(0.5) ? v.street : v.street.includes(',') ? v.street.replace(',', '') : v.street.replace(/(\d) /, '$1, ');
  const respell = n => {
    let x = n.replace(/ (Pvt Ltd|Industries|Enterprises|& Co|LLP|Traders|Corporation)$/, ''); const [w, ...rest] = x.split(' ');
    const ways = [w.replace(/([aeiou])([^aeiou])$/, '$1$2$2'), w.replace(/sh/, 's'), w.replace(/ee/, 'i'), w.replace(/i(?=[^aeiou])/, 'ee'), w.replace(/v/, 'w'), w.replace(/a$/, ''), w.replace(/([^aeioush])\1/, '$1'), w.replace(/([bdgkt])h/, '$1'), w.replace(/y/, 'i')].filter(x => x !== w);
    const first = ways.length ? r.pick(ways) : w + 'a'; const s = r.pick([' Private Limited', ' P. Ltd.', '', ' and Company', ' Industries']); return `${first} ${rest.join(' ')}${s}`.slice(0, 35).trim();
  };
  const twin = (v, how, x) => { const d = add({ ...structuredClone({ ...v, service: undefined }), service: v.service, erdat: later(v), dupOf: v, how, ...x }); names.add(d.name); pairs.push([v, d]); return d; };
  const longer = n => /Pvt Ltd$/.test(n) ? n.replace('Pvt Ltd', r.pick(['Private Limited', 'P Ltd'])) : / (& Co|LLP|Industries|Enterprises|Traders|Corporation)$/.test(n) ? n.replace(/ (& Co|LLP|Industries|Enterprises|Traders|Corporation)$/, r.pick(['', ' Pvt Ltd'])) : n + r.pick([' Pvt Ltd', ' & Co']);
  const HOW = {
    easy: v => twin(v, 'same tax number, same bank account, name written differently', { name: longer(v.name), street: restreet(v) }),
    tax: v => { const t = TRADES.find(x => x.names.includes(v.trade)); return twin(v, 'same tax number under another trade name', { name: `${name(r.pick(t.names))} ${suffix()}`.trim(), ...place(v.town), bank: bank(v.town) }); },
    bank: v => twin(v, 'same bank account, similar name, tax number missing', { name: respell(v.name), tax: '', street: r.chance(0.5) ? v.street : place(v.town).street }),
    address: v => twin(v, 'same address and telephone, similar name, no tax number and another bank account', { name: respell(v.name), tax: '', bank: bank(v.town) }),
  };
  const n = Math.max(6, r.int(4, 9)), kinds = ['tax', 'bank', 'easy', ...Array.from({ length: 6 }, () => r.pick(['tax', 'bank', 'easy', 'address', 'bank']))].slice(0, n);
  if (c.seed === 'ravi') {
    const v = domestic('ZDOM', { name: 'Mehta Steel', trade: 'Steel', groups: ['01001', '01002'], bukrs: ['1000'], t: home, erdat: '20150817' }); names.add(v.name);
    twin(v, 'same tax number and bank account, name written differently', { name: 'Mehta Steels Pvt Ltd', erdat: '20210623', street: restreet(v) }); kinds.splice(kinds.indexOf('easy'), 1);
  }
  for (const k of kinds) HOW[k](free.pop());
  // Look alike, but are two firms: other tax number, other bank account, other address.
  for (let i = Math.max(3, r.int(2, 3)); i > 0; i--) {
    const v = free.pop(), other = i % 2 ? r.pick(TOWNS.filter(t => t !== v.town)) : v.town, nm = i % 2 ? v.name : longer(v.name).replace(/ (Pvt Ltd|& Co)$/, ' Agencies').replace(/ (Private Limited|P Ltd)$/, ' Agencies');
    const d = add({ ...v, ...place(other), name: nm === v.name && !(i % 2) ? v.name + ' Agencies' : nm, tax: gstin(r, other.gst, nm), bank: bank(other), erdat: later(v) }); decoys.push([v, d]);
  }
  const paired = new Set([...pairs, ...decoys].flat());
  // Never used since long before the history, no tax number, created during the history.
  const rest = r.shuffle(all.filter(v => !paired.has(v) && !v.oneTime));
  const soleService = v => v.service && all.some(x => x === v) && v.service.bukrs.some(b => all.filter(x => x.service === v.service && x.bukrs.includes(b) && !x.avoid).length < 2);
  let k = r.int(6, 14); for (const v of rest) { if (!k) break; if (v.erdat > '20220101' || soleService(v) || v.group === 'ZIMP' && r.chance(0.7)) continue; v.avoid = true; k--; }
  k = r.int(3, 7); for (const v of rest) { if (!k) break; if (v.land !== 'IN' || v.avoid) continue; v.tax = ''; k--; }
  k = r.int(5, 8); for (const v of rest) { if (!k) break; if (v.avoid || v.service || !v.tax) continue; v.erdat = addDays(c.start, r.int(25, daysBetween(c.start, c.end) - 200)); k--; }

  // Payment terms: every own term is used by somebody.
  const own = ['Z030', 'Z045', 'Z060', 'Z015', 'Z210'], active = r.shuffle(all.filter(v => !v.avoid && v.group === 'ZDOM'));
  for (const v of all) v.zterm = v.dupOf && r.chance(0.7) ? v.dupOf.zterm : v.group === 'ZIMP' ? r.pick(['Z060', 'Z045', 'Z030']) : v.oneTime ? '0001' : v.service && ['rent', 'telecom'].includes(v.service.acc) ? r.pick(['0001', 'Z015']) : r.weighted([['Z030', 50], ['Z045', 24], ['Z060', 11], ['Z015', 6], ['Z210', 6]]);
  own.forEach((z, i) => active[i].zterm = z);
  for (const v of all) { v.webre = v.group === 'ZDOM' && r.chance(0.7) || v.group === 'ZIMP' ? 'X' : ''; v.reprf = v.oneTime || r.chance(0.13) ? '' : 'X'; }
  all.sort((a, b) => a.erdat === b.erdat ? (a.name < b.name ? -1 : 1) : a.erdat < b.erdat ? -1 : 1).forEach((v, i) => v.lifnr = pad(100000 + i, 10));
  return { all, pairs, decoys };
}

export function master(sys, c) {
  const { db } = sys, r = sys.rng.fork('master'), ins = (t, x) => db.insert(t, x), truth = t => sys.truth?.push({ sub: 'master', ...t });
  luw(sys, () => {
    const start = c.start, created = []; // created: change documents to write
    const level = (object, nr) => Number(db.one('NRIV', { OBJECT: object, SUBOBJECT: '', NRRANGENR: nr, TOYEAR: 0 })?.NRLEVEL || 0), setLevel = (object, nr, v) => db.update('NRIV', { OBJECT: object, NRRANGENR: nr }, { NRLEVEL: v });

    // ---------- Vendors ----------
    const { all, pairs, decoys } = planVendors(c, r.fork('vendors')); let adr = 20000;
    const homeRegio = { 1010: REGION[c.town], 1020: REGION[c.town], 2010: REGION.Mumbai };
    const taxCode = (v, werks) => v.land !== 'IN' || !v.tax ? 'V0' : v.town.regio === homeRegio[werks] ? 'G1' : 'I1';
    const banks = new Map();
    for (const v of all) {
      const by = creator(c, r, v.erdat, 'master'), foreign = v.land !== 'IN', a = pad(++adr, 10), eko = !(v.service && !v.service.po) || r.chance(0.4);
      v.kurz = v.name.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
      ins('LFA1', { LIFNR: v.lifnr, ANRED: v.oneTime ? '' : 'Company', KTOKK: v.group, LAND1: v.land, NAME1: v.name, ORT01: v.town.ort, PSTLZ: v.pin, REGIO: v.town.regio, STRAS: v.street, TELF1: v.tel, SORTL: v.kurz, MCOD1: upper(v.name, 25), MCOD3: upper(v.town.ort, 25), SPRAS: 'E', ADRNR: a, ERDAT: v.erdat, ERNAM: by, STCD3: v.tax, STKZU: foreign ? '' : 'X', XCPDK: v.oneTime ? 'X' : '', BRSCH: '' });
      ins('ADRC', { ADDRNUMBER: a, DATE_FROM: '00010101', DATE_TO: '99991231', TITLE: v.oneTime ? '' : '0003', NAME1: v.name, CITY1: v.town.ort, POST_CODE1: v.pin, STREET: v.street, COUNTRY: v.land, REGION: v.town.regio, LANGU: 'E', SORT1: v.kurz, TEL_NUMBER: v.tel, ADDR_GROUP: 'BP', MC_NAME1: upper(v.name, 25), MC_CITY1: upper(v.town.ort, 25), MC_STREET: upper(v.street, 25), DEFLT_COMM: 'LET', TIME_ZONE: foreign ? '' : 'INDIA', LANGU_CREA: 'E' });
      for (const bukrs of v.bukrs) {
        ins('LFB1', { LIFNR: v.lifnr, BUKRS: bukrs, ERDAT: v.erdat, ERNAM: by, AKONT: foreign ? ACC.vendorImport : ACC.vendor, ZTERM: v.zterm, ZWELS: v.oneTime ? 'C' : foreign ? 'I' : r.chance(0.15) ? 'TC' : 'T', ZUAWA: '012', FDGRV: '', HBKID: '', REPRF: v.reprf, XVERR: '', ZAHLS: '', QLAND: v.service?.wt ? 'IN' : '' });
        const w = v.service?.wt; if (w) ins('LFBW', { LIFNR: v.lifnr, BUKRS: bukrs, WITHT: w, WT_SUBJCT: 'X', QSREC: /Pvt|Ltd|LLP/.test(v.name) ? 'CO' : 'OT', WT_WITHCD: w === 'C1' ? (/Pvt|Ltd|LLP/.test(v.name) ? 'C2' : 'C1') : w });
      }
      if (eko) ins('LFM1', { LIFNR: v.lifnr, EKORG: '1000', ERDAT: v.erdat, ERNAM: by, WAERS: v.waers, ZTERM: v.zterm, WEBRE: v.webre, KALSK: '', EKGRP: v.service || foreign ? '004' : v.oneTime ? '' : { '01': '001', '02': '002', '03': '003' }[v.groups[0].slice(0, 2)], INCO1: foreign ? r.pick(['CIF', 'FOB', 'CFR']) : v.oneTime ? '' : r.pick(['FOR', 'EXW', 'FOR']), INCO2: foreign ? 'Nhava Sheva' : v.oneTime ? '' : r.chance(0.6) ? c.town : v.town.ort, LEBRE: v.service?.po ? 'X' : '', MEPRF: '', PLIFZ: 0 });
      if (v.bank) {
        const b = v.bank, k = b.banks + b.bankl; if (!banks.has(k)) banks.set(k, { b, v, erdat: v.erdat, by });
        ins('LFBK', { LIFNR: v.lifnr, BANKS: b.banks, BANKL: b.bankl, BANKN: b.bankn, KOINH: v.dupOf && v.dupOf.bank.bankn === b.bankn ? v.dupOf.name : v.name, BKONT: foreign ? '' : '11' });
      }
      created.push({ date: v.erdat, user: by, cls: 'KRED', id: v.lifnr, tcode: 'XK01', tab: 'LFA1', key: v.lifnr });
    }
    for (const { b, v, erdat, by } of banks.values()) if (!db.count('BNKA', { BANKS: b.banks, BANKL: b.bankl })) { const own = BANKS.find(([k]) => b.bankl.startsWith(k)); ins('BNKA', { BANKS: b.banks, BANKL: b.bankl, ERDAT: erdat, ERNAM: by, BANKA: own ? own[1] : `${v.town.ort} Handelsbank`.replace('Handelsbank', { DE: 'Volksbank', US: 'Community Bank', IT: 'Banca Popolare', CN: 'City Commercial Bank', GB: 'Mercantile Bank', SG: 'Merchant Bank' }[b.banks]), ORT01: v.town.ort, BNKLZ: b.bankl }); }
    setLevel('KREDITOR', '01', Number(all.at(-1).lifnr)); setLevel('ADRNR', '01', adr);

    for (const [a, b] of pairs) { const key = [a.lifnr, b.lifnr].toSorted(); truth({ kind: 'DUP_VENDOR', key: key.join('+'), objects: key, fact: `${a.name} and ${b.name} are one firm: ${b.how}`, expected: 'merge', note: b.how }); }
    for (const [a, b] of decoys) { const key = [a.lifnr, b.lifnr].toSorted(); truth({ kind: 'DUP_VENDOR_DECOY', key: key.join('+'), objects: key, fact: `${a.name} (${a.town.ort}) and ${b.name} (${b.town.ort}) are two firms: tax number, bank account and address all differ`, expected: 'not a duplicate' }); }
    for (const v of all) {
      if (v.land === 'IN' && !v.oneTime && !v.tax) truth({ kind: 'VENDOR_NO_TAXID', key: v.lifnr, objects: [v.lifnr], fact: `Domestic vendor ${v.name} has no GSTIN`, expected: 'obtain GSTIN', note: 'LFA1-STCD3' });
      if (v.avoid) truth({ kind: 'VENDOR_UNUSED', key: v.lifnr, objects: [v.lifnr], fact: `${v.name} was created on ${v.erdat} and has no document in the two years`, expected: 'do not migrate' });
    }

    // ---------- Materials ----------
    const rm = r.fork('materials'), mats = [], texts = new Set(), before = addDays(start, -40);
    for (const [type, t] of Object.entries(TYPES)) {
      const some = [];
      for (let i = 0; i < t.n; i++) {
        const matkl = i < t.groups.length ? t.groups[i][0] : rm.weighted(t.groups); let m; do m = MAKE[matkl](rm, c); while (texts.has(m[0]) || m[0].length > 40); texts.add(m[0]);
        const [txt, meins, price, weight, hsn, lot] = m;
        some.push({ type, matkl, txt, meins, price: r2(price), weight, hsn, lot, bklas: t.bklas, vprsv: t.vprsv, lgort: t.lgort, ekgrp: t.ekgrp, erdat: day(rm, before), gewei: 'KG', werks: type === 'ROH' ? (rm.chance(0.08) ? ['1010', '1020'] : ['1010']) : type === 'ERSA' ? (rm.chance(0.55) ? ['1010', '1020'] : rm.chance(0.6) ? ['1020'] : ['1010']).concat(rm.chance(0.06) ? ['2010'] : []) : type === 'VERP' ? (rm.chance(0.55) ? ['1010', '2010'] : rm.chance(0.5) ? ['1010'] : ['2010']) : ['1010', '2010'] });
      }
      const late = rm.int(1, 3); for (let i = 0; i < (type === 'FERT' ? 0 : late); i++) some[t.groups.length + i].erdat = addDays(start, rm.int(20, daysBetween(start, c.end) - 200));
      some.sort((a, b) => a.erdat === b.erdat ? (a.txt < b.txt ? -1 : 1) : a.erdat < b.erdat ? -1 : 1).forEach((m, i) => m.matnr = pad(t.from + i, 18));
      setLevel('MATERIALNR', t.nr, t.from + some.length - 1); mats.push(...some);
    }
    // Weight units that are missing or make no sense.
    const heavy = rm.shuffle(mats.filter(m => m.meins === 'EA' && m.weight < 40)); let bad = rm.int(4, 9);
    for (const m of heavy.slice(0, bad)) {
      const how = rm.weighted([['none', 4], ['dimension', 3], ['tonne', 2]]);
      if (how === 'none') m.gewei = ''; else if (how === 'dimension') m.gewei = rm.pick(['L', 'M', 'EA']); else { m.gewei = 'TO'; if (m.weight < 0.5) m.weight = rm.int(5, 90) / 10; }
      m.bad = how === 'none' ? 'has a weight but no weight unit' : how === 'dimension' ? `has the weight unit ${m.gewei}, which is not a unit of mass` : `would weigh ${m.weight} tonnes a piece`;
    }
    for (const m of mats) {
      const by = creator(c, rm, m.erdat, 'master'), t = TYPES[m.type], net = m.weight, gross = m.meins === 'KG' ? 1 : Math.round(net * 1.04 * 1000) / 1000, pstat = m.type === 'FERT' ? 'KVEDLB' : 'KEDLB';
      ins('MARA', { MATNR: m.matnr, ERSDA: m.erdat, ERNAM: by, VPSTA: pstat, PSTAT: pstat, MTART: m.type, MBRSH: 'M', MATKL: m.matkl, MEINS: m.meins, BRGEW: gross, NTGEW: Math.round(net * 1000) / 1000, GEWEI: m.gewei, MTPOS_MARA: m.type === 'FERT' ? 'NORM' : '', SPART: m.type === 'FERT' ? '00' : '' });
      ins('MAKT', { MATNR: m.matnr, SPRAS: 'E', MAKTX: m.txt, MAKTG: m.txt.toUpperCase() });
      ins('MARM', { MATNR: m.matnr, MEINH: m.meins, UMREZ: 1, UMREN: 1, BRGEW: gross, GEWEI: m.gewei });
      if (m.meins === 'KG' && m.lot >= 1000) ins('MARM', { MATNR: m.matnr, MEINH: 'TO', UMREZ: 1000, UMREN: 1 });
      if (m.meins === 'EA' && m.lot >= 200) ins('MARM', { MATNR: m.matnr, MEINH: 'KAR', UMREZ: rm.pick([25, 50, 100]), UMREN: 1 });
      const own = m.type === 'FERT';
      for (const w of m.werks) {
        const min = own ? 0 : Math.round(m.lot * rm.int(20, 70) / 100), pd = m.type === 'ROH' || own, per = m.erdat < start ? fiscal(addDays(start, -1)) : fiscal(m.erdat);
        ins('MARC', { MATNR: m.matnr, WERKS: w, PSTAT: pstat, EKGRP: m.ekgrp, DISMM: pd ? 'PD' : 'VB', DISPO: own ? '001' : pd ? '002' : '003', DISLS: own ? 'EX' : pd ? 'EX' : 'FX', MINBE: pd ? 0 : min, EISBE: pd ? min : 0, BSTFE: pd ? 0 : m.lot, PLIFZ: own ? 0 : rm.pick([5, 7, 10, 14, 21, 30]), WEBAZ: rm.pick([0, 1, 1, 2]), BESKZ: own ? 'E' : 'F', DZEIT: own ? rm.pick([3, 5, 8]) : 0, STEUC: m.hsn, PRCTR: w === '2010' ? 'PC2000' : 'PC1000', MTVFP: '02', LGPRO: own ? '' : m.lgort, LGFSB: own ? '' : m.lgort, MAABC: rm.weighted([['A', 2], ['B', 3], ['C', 5]]), PERKZ: 'M', FHORI: '000', SBDKZ: '2', LFGJA: per.gjahr, LFMON: per.monat });
        for (const l of m.type === 'VERP' && w === '1010' && rm.chance(0.3) ? [m.lgort, '0002'] : [m.lgort]) ins('MARD', { MATNR: m.matnr, WERKS: w, LGORT: l, PSTAT: 'L', ERSDA: m.erdat, LFGJA: per.gjahr, LFMON: per.monat, LGPBE: m.type === 'ERSA' || rm.chance(0.3) ? `${rm.pick(['A', 'B', 'C', 'D'])}-${pad(rm.int(1, 24), 2)}-${rm.int(1, 6)}` : '' });
        const price = own ? m.price : r2(m.price * rm.int(960, 1040) / 1000);
        ins('MBEW', { MATNR: m.matnr, BWKEY: w, BWTAR: '', VPRSV: m.vprsv, VERPR: price, STPRS: own ? price : 0, PEINH: 1, BKLAS: m.bklas, LFGJA: per.gjahr, LFMON: per.monat, PSTAT: 'B', LAEPR: own ? '20240401' : '', EKALR: own ? 'X' : '', HKMAT: own ? 'X' : '' });
      }
      created.push({ date: m.erdat, user: by, cls: 'MATERIAL', id: m.matnr, tcode: 'MM01', tab: 'MARA', key: m.matnr });
      if (m.bad) truth({ kind: 'MATERIAL_BAD_UNIT', key: m.matnr, objects: [m.matnr], fact: `${m.txt} ${m.bad}`, expected: 'correct the weight unit', note: 'MARA-GEWEI' });
    }

    // ---------- Info records and prices ----------
    const ri = r.fork('sources'), usable = all.filter(v => v.groups && !v.avoid), want = [], seen = new Set(), rate = {};
    for (const w of ['USD', 'EUR']) rate[w] = db.select('TCURR', { KURST: 'M', FCURR: w, TCURR: 'INR', GDATU: { op: '>=', v: String(99999999 - Number(start)) } }, { order: 'GDATU', limit: 1 })[0]?.UKURS || 85;
    const bukrsOf = w => w === '2010' ? '2000' : '1000', fits = (m, w) => usable.filter(v => v.groups.includes(m.matkl) && v.bukrs.includes(bukrsOf(w)));
    const offer = (v, m, w, esokz = '0') => { const k = [v.lifnr, m.matnr, w, esokz].join(); if (seen.has(k)) return; seen.add(k); want.push({ v, m, w, esokz }); };
    for (const m of mats) if (m.type !== 'FERT') for (const w of m.werks) { const vs = ri.shuffle(fits(m, w)); if (!vs.length) continue; for (const v of vs.slice(0, ri.weighted([[1, 74], [2, 21], [3, 5]]))) offer(v, m, w); }
    // Nobody who is in use is left without a material, and both vendors of a pair sell some of the same things.
    for (const v of usable) for (let i = 0; i < 2; i++) if (want.filter(x => x.v === v).length < 2) { const ms = mats.filter(m => v.groups.includes(m.matkl) && m.werks.some(w => v.bukrs.includes(bukrsOf(w)))), m = ri.pick(ms); offer(v, m, m.werks.find(w => v.bukrs.includes(bukrsOf(w)))); }
    for (const v of usable) if (v.dupOf) for (const x of want.filter(x => x.v === v.dupOf).slice(0, 2)) offer(v, x.m, x.w);
    // Consignment stock from a few vendors of small parts, subcontracting for castings.
    for (const [groups, esokz, n] of [[['02005', '02006', '02004'], '2', 14], [['01003'], '3', 10]]) for (const x of ri.shuffle(want.filter(x => x.esokz === '0' && groups.includes(x.m.matkl) && x.v.land === 'IN')).slice(0, n)) offer(x.v, x.m, x.w, esokz);
    const base = new Map(); for (const x of want) {
      const { v, m } = x, k = v.lifnr + m.matnr; if (!base.has(k)) base.set(k, ri.int(930, 1110) / 1000);
      const lo = v.erdat > m.erdat ? v.erdat : m.erdat, hi = lo > addDays(start, -60) ? addDays(lo, 12) : addDays(start, -20);
      x.erdat = lo >= hi ? hi : addDays(lo, ri.int(1, Math.max(1, Math.min(900, daysBetween(lo, hi))))); x.by = creator(c, ri, x.erdat, 'buyer');
      const inr = m.price * base.get(k) * (x.esokz === '3' ? 0.35 : 1); x.peinh = inr < 20 ? 100 : 1; x.netpr = r2(inr * x.peinh / (v.waers === 'INR' ? 1 : rate[v.waers])); x.plifz = v.land === 'IN' ? ri.pick([5, 7, 7, 10, 14, 21, 30]) : ri.pick([45, 60, 75]);
    }
    want.sort((a, b) => a.erdat !== b.erdat ? (a.erdat < b.erdat ? -1 : 1) : a.v.lifnr + a.m.matnr + a.w + a.esokz < b.v.lifnr + b.m.matnr + b.w + b.esokz ? -1 : 1);
    const infos = new Map(); let knumh = level('KONH', '01');
    for (const x of want) {
      const { v, m, w, esokz } = x, k = v.lifnr + m.matnr;
      if (!infos.has(k)) { infos.set(k, pad(5300000000 + infos.size, 10)); ins('EINA', { INFNR: infos.get(k), MATNR: m.matnr, MATKL: m.matkl, LIFNR: v.lifnr, ERDAT: x.erdat, ERNAM: x.by, SORTL: v.kurz, MEINS: m.meins, UMREZ: 1, UMREN: 1, LMEIN: m.meins, IDNLF: ri.chance(0.3) ? `${v.kurz.slice(0, 3)}-${ri.int(1000, 99999)}` : '', TELF1: v.tel, URZLA: v.land, MAHN1: 5, MAHN2: 10, MAHN3: 15 }); }
      x.infnr = infos.get(k); x.mwskz = esokz === '2' ? '' : taxCode(v, w); if (x.mwskz === 'G1' && m.matkl === '03001') x.mwskz = 'G2'; // cartons are taxed at 12 %
      ins('EINE', { INFNR: x.infnr, EKORG: '1000', ESOKZ: esokz, WERKS: w, ERDAT: x.erdat, ERNAM: x.by, EKGRP: v.land === 'IN' ? m.ekgrp : '004', WAERS: v.waers, NORBM: m.lot, MINBM: 0, APLFZ: x.plifz, UEBTO: c.rules.overDelivery, UNTTO: 0, NETPR: x.netpr, PEINH: x.peinh, BPRME: m.meins, BPUMZ: 1, BPUMN: 1, EFFPR: x.netpr, PRDAT: '99991231', WEBRE: esokz === '2' ? '' : v.webre, MWSKZ: x.mwskz, MTXNO: 'X' });
      const kn = pad(++knumh, 10); ins('A017', { KAPPL: 'M', KSCHL: 'PB00', LIFNR: v.lifnr, MATNR: m.matnr, EKORG: '1000', WERKS: w, ESOKZ: esokz, DATBI: '99991231', DATAB: x.erdat, KNUMH: kn });
      ins('KONH', { KNUMH: kn, ERNAM: x.by, ERDAT: x.erdat, KVEWE: 'A', KOTABNR: 17, KAPPL: 'M', KSCHL: 'PB00', VAKEY: v.lifnr + m.matnr + '1000' + w + esokz, DATAB: x.erdat, DATBI: '99991231' });
      ins('KONP', { KNUMH: kn, KOPOS: 1, KAPPL: 'M', KSCHL: 'PB00', STFKZ: 'A', KRECH: 'C', KBETR: x.netpr, KONWA: v.waers, KPEIN: x.peinh, KMEIN: m.meins, KUMZA: 1, KUMNE: 1, MEINS: m.meins, KZNEP: '' });
    }
    setLevel('INFOSATZ', '01', 5300000000 + infos.size - 1); setLevel('KONH', '01', knumh);
    // Source lists for part of the materials.
    const bySource = Map.groupBy(want.filter(x => x.esokz === '0'), x => x.m.matnr + x.w);
    for (const xs of bySource.values()) if (ri.chance(0.28)) xs.forEach((x, i) => { x.eord = true; ins('EORD', { MATNR: x.m.matnr, WERKS: x.w, ZEORD: i + 1, ERDAT: x.erdat, ERNAM: x.by, VDATU: x.erdat, BDATU: '99991231', LIFNR: x.v.lifnr, FLIFN: i === 0 && xs.length > 1 && ri.chance(0.5) ? 'X' : '', AUTET: i === 0 ? '1' : '', EKORG: '1000' }); });

    // ---------- Services ----------
    const rs = r.fork('services'), services = [];
    for (const v of all) if (!v.avoid && (v.service || v.oneTime)) for (const bukrs of v.bukrs) {
      const s = v.service || { txt: v.name.endsWith('travel') ? 'Travel expenses' : 'Small purchases', acc: 'office', lo: 500, hi: 6000, kostl: ['0000109100', '0000209100'], freq: '', po: false }, cc = COST_CENTRES.filter(k => k.bukrs === bukrs && s.kostl.includes(k.kostl)), k = cc.length ? rs.pick(cc) : COST_CENTRES.find(k => k.bukrs === bukrs), werks = bukrs === '2000' ? '2010' : k.werks || '1010';
      services.push({ lifnr: v.lifnr, bukrs, werks, txt: s.txt, meins: 'LE', kostl: k.kostl, hkont: ACC[s.acc], typical: Math.round(rs.int(s.lo, s.hi) / 100) * 100, low: s.lo, high: s.hi, monthly: s.freq === 'monthly', po: s.po, mwskz: v.oneTime ? 'V0' : taxCode(v, werks), matkl: s.acc === 'freight' ? '09002' : s.acc === 'repairs' ? '09001' : '09003', from: v.erdat, oneTime: !!v.oneTime });
    }

    // ---------- Change documents for what was created ----------
    // Creation dates run with the numbers. What was created during the history sits just below the current level, as with a buffered range.
    const top = level('AENDBELEG', '01'); if (top) {
      const old = created.filter(x => x.date < start).toSorted((a, b) => a.date === b.date ? (a.id < b.id ? -1 : 1) : a.date < b.date ? -1 : 1), fresh = created.filter(x => x.date >= start).toSorted((a, b) => a.date < b.date ? -1 : 1);
      const span = daysBetween('20140301', start), used = new Set(), mandt = db.mandt;
      const put = (x, n) => { while (used.has(n)) n++; used.add(n); const nr = pad(n, 10), t = `${pad(rs.int(9, 17), 2)}${pad(rs.int(0, 59), 2)}${pad(rs.int(0, 59), 2)}`;
        ins('CDHDR', { OBJECTCLAS: x.cls, OBJECTID: x.id, CHANGENR: nr, USERNAME: x.user, UDATE: x.date, UTIME: t, TCODE: x.tcode, CHANGE_IND: 'I', LANGU: 'E' }); ins('CDPOS', { OBJECTCLAS: x.cls, OBJECTID: x.id, CHANGENR: nr, TABNAME: x.tab, TABKEY: mandt + x.key, FNAME: 'KEY', CHNGIND: 'I' }); };
      let last = 0; for (const x of old) { const n = Math.max(last + 1, Math.floor((top - 2000) * Math.max(0, daysBetween('20140301', x.date)) / span)); put(x, n); last = n; }
      fresh.forEach((x, i) => put(x, top - fresh.length + i));
    }

    // ---------- What the simulation needs ----------
    sys.master = {
      vendors: all.map(v => ({ lifnr: v.lifnr, name: v.name, group: v.group, bukrs: v.bukrs, zterm: v.zterm, waers: v.waers, avoid: !!v.avoid, ...(v.dupOf && { dupOf: v.dupOf.lifnr }), from: v.erdat, webre: v.webre, reprf: v.reprf, land1: v.land, taxCode: taxCode(v, v.bukrs[0] === '2000' ? '2010' : '1010'), oneTime: !!v.oneTime })),
      materials: mats.map(m => ({ matnr: m.matnr, type: m.type, txt: m.txt, bklas: m.bklas, werks: m.werks, lgort: m.lgort, meins: m.meins, price: m.price, vprsv: m.vprsv, matkl: m.matkl, lot: m.lot, ekgrp: m.ekgrp, from: m.erdat })),
      sources: want.map(x => ({ lifnr: x.v.lifnr, matnr: x.m.matnr, werks: x.w, netpr: x.netpr, peinh: x.peinh, waers: x.v.waers, plifz: x.plifz, esokz: x.esokz, infnr: x.infnr, mwskz: x.mwskz, uebto: c.rules.overDelivery, webre: x.esokz === '2' ? '' : x.v.webre, from: x.erdat })),
      services, costCentres: COST_CENTRES.map(k => ({ ...k })),
    };
  });
  return sys.master;
}
