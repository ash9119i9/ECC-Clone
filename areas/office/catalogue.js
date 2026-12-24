// Names for what is new in the two years. All invented: words for new firms, their trades by material group, spare parts and small products.
export const WORDS = 'Aniruddha Bhargavi Chaitanya Durvankur Ekvira Gajraj Harihar Ishwari Jagruti Kalyani Laxmikant Mahalasa Narmada Omkar Prathamesh Rukmini Saptashrungi Trimurti Uttung Vasundhara Yashodeep Abhinav Bhagirathi Dattaguru Girnar Hemant Kasturi Malhar Netravati Parijat'.split(' ');
export const LINES = {
  '01001': ['Steel Traders', 'Alloys'], '01002': ['Sheet Metals', 'Steel Centre'], '01003': ['Foundry', 'Castings'], '01004': ['Wires', 'Conductors'], '01005': ['Rubber Works', 'Seals'],
  '02001': ['Bearing House', 'Bearing Agencies'], '02002': ['Electricals', 'Switchgear'], '02003': ['Hydraulics', 'Pneumatics'], '02004': ['Tools', 'Cutting Tools'], '02005': ['Fasteners', 'Bolt House'], '02006': ['Lubricants', 'Oil Company'], '03001': ['Packaging', 'Cartons'], '03002': ['Pallets', 'Timber Works'], '03003': ['Labels', 'Films'],
};
// text, material group, unit, price, tariff number, weight in kg
export const PARTS = [
  ['Needle bearing HK 2520', '02001', 'EA', 165, '8482', 0.04], ['Thrust bearing 51108', '02001', 'EA', 410, '8482', 0.12], ['Linear bearing LM20UU', '02001', 'EA', 285, '8482', 0.09], ['Flange bearing UCF 207', '02001', 'EA', 690, '8482', 1.5], ['Adapter sleeve H 2310', '02001', 'EA', 540, '8482', 0.5],
  ['Proximity switch M12 PNP', '02002', 'EA', 520, '8536', 0.05], ['Timer relay 24 V DC', '02002', 'EA', 890, '8536', 0.1], ['Push button green 22 mm', '02002', 'EA', 145, '8536', 0.04], ['Cable gland M25 brass', '02002', 'EA', 62, '8536', 0.06], ['Limit switch roller lever', '02002', 'EA', 760, '8536', 0.2], ['Contactor 25 A 230 V', '02002', 'EA', 1180, '8536', 0.4], ['Warning lamp red LED', '02002', 'EA', 330, '8536', 0.1],
  ['Hose coupling 1/2 inch brass', '02003', 'EA', 210, '8481', 0.15], ['Solenoid valve 5/2 1/4 inch', '02003', 'EA', 1650, '8481', 0.3], ['Pressure gauge 0-16 bar', '02003', 'EA', 480, '8481', 0.25], ['Air filter regulator 1/4 inch', '02003', 'EA', 1320, '8481', 0.45], ['Hydraulic hose 3/8 x 1 m', '02003', 'EA', 390, '8481', 0.6], ['Needle valve 1/4 inch SS', '02003', 'EA', 870, '8481', 0.2],
  ['Turning insert CNMG 120408', '02004', 'EA', 275, '8207', 0.01], ['Tap M10 x 1.5 HSS-E', '02004', 'EA', 640, '8207', 0.03], ['Drill 8.5 mm solid carbide', '02004', 'EA', 1450, '8207', 0.03], ['Milling insert APKT 1604', '02004', 'EA', 310, '8207', 0.01], ['Boring bar 16 mm', '02004', 'EA', 2350, '8207', 0.3], ['Center drill A4', '02004', 'EA', 190, '8207', 0.02],
  ['Socket screw M12 x 45 12.9', '02005', 'EA', 24, '7318', 0.06], ['Spring washer M16', '02005', 'EA', 4.5, '7318', 0.01], ['Lock nut M20 nylon', '02005', 'EA', 19, '7318', 0.07], ['Threaded rod M12 x 1 m', '02005', 'EA', 135, '7318', 0.75], ['Dowel pin 10 x 40', '02005', 'EA', 16, '7318', 0.03], ['Eye bolt M16', '02005', 'EA', 118, '7318', 0.3],
  ['Chain spray 500 ml', '02006', 'EA', 420, '2710', 0.5], ['Cutting oil neat grade 22', '02006', 'L', 215, '2710', 0.9], ['Grease lithium EP 2 cartridge', '02006', 'EA', 260, '2710', 0.4], ['Spindle oil VG 10', '02006', 'L', 190, '2710', 0.9], ['Rust preventive oil', '02006', 'L', 175, '2710', 0.9], ['Slideway oil VG 68', '02006', 'L', 205, '2710', 0.9],
];
export const PRODUCTS = [
  { txt: 'Coupling guard kit CG-2', rough: 'Coupling guard bracket rough CG-2', casting: 840, kg: 5.5, extra: 2 }, { txt: 'Suction strainer kit ST-80', rough: 'Strainer body rough ST-80', casting: 1260, kg: 8.2, extra: 3 },
  { txt: 'Drain valve kit DV-25', rough: 'Drain valve body rough DV-25', casting: 460, kg: 2.1, extra: 2 }, { txt: 'Foot mounting kit FM-4', rough: 'Mounting foot rough FM-4', casting: 980, kg: 7.4, extra: 3 },
];
