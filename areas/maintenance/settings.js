// Settings of plant maintenance, human resources and payroll.
import { glAccount, t030, range, put, lines, acc } from '../kit.js';
import { activityObject } from '../co.js';

export const MOLGA = '40', PLVAR = '01', PLANT = '1010';
export const LABOUR = { lstar: 'MNTLAB', kstar: acc(615000), kostl: { 1010: '0000101400', 1020: '0000102100' }, rate: { 2023: 330, 2024: 350, 2025: 375, 2026: 405 } };
export const ESI_LIMIT = 21000; // state insurance is for a monthly pay up to this
export const PAYABLE = { net: acc(176000), pf: acc(176500), esi: acc(176600), pt: acc(176300), tds: acc(176400), other: acc(177100) }; // other: union, insurance, society, welfare fund
export const EXTERNAL = acc(417000);

/* Wage types: number|text|short|postings|kind|more. A posting is a symbolic account with its sign (T52EL, T52EK): + debit, - credit.
   Kind: + the employee gets it, - it is taken off, e paid by the employer on top, r the difference of past months, blank only information.
   More: s paid once, taxed on top of the year and outside state insurance; x a refund without tax and state insurance; v taken off only as far as the pay reaches. */
const wageTypes = list => Object.fromEntries(lines(list).map(([lgart, text, short, post = '', kind = '', more = '']) => [lgart, { lgart, text, short, kind, more, post: post.split(' ').filter(Boolean).map(x => [x.slice(0, 4), x[4]]) }]));
const BASIC = wageTypes(`
  1000|Basic Pay|Basic|1000+|+
  1010|House Rent Allowance|HRA|1010+|+
  1020|Conveyance Allowance|Conv|1015+|+
  1030|Special Allowance|Special|1015+|+
  1100|Skill Allowance|Skill|1015+|+
  2000|Overtime|OT|1020+|+
  3000|Festival Bonus|Bonus|1030+|+|s
  3010|Leave Encashment|Lv Enc|1030+|+|s
  4000|Canteen Recovery|Canteen|1040-|-
  /101|Total gross amount|TotGross||
  /3F1|Ee PF contribution|Ee PF|2100-|-
  /3F3|Er PF contribution|Er PF|2110+ 2100-|e
  /3F4|Er Pension contribution|Er Pen|2110+ 2100-|e
  /3E1|Ee ESI contribution|Ee ESI|2200-|-
  /3E2|Er ESI contribution|Er ESI|2210+ 2200-|e
  /3P1|Professional Tax|Prof Tax|2300-|-
  /460|Income Tax|Inc Tax|2400-|-
  /551|Retroactive difference|RetroDif||
  /552|Diff.from previous period|DiffPrev||r
  /559|Bank transfer|Transfer|3000-|`);
/* What a grown payroll has besides. These are set up by areas/edges/10-people.js. Without it the payroll knows only the ones above. */
export const MORE_WAGES = wageTypes(`
  1040|Dearness Allowance|DA|1000+|+
  1050|Personal Pay|Pers Pay|1015+|+
  1110|Washing Allowance|Washing|1015+|+|x
  1120|Uniform Allowance|Uniform|1015+|+|x
  1130|Children Education Allow.|Educatn|1015+|+|x
  1140|Telephone Reimbursement|Phone|1015+|+|x
  1150|Fuel Reimbursement|Fuel|1015+|+|x
  1160|Books and Periodicals|Books|1015+|+|x
  1170|City Compensatory Allow.|CCA|1015+|+
  1180|Acting Allowance|Acting|1015+|+
  1190|Site Allowance|Site|1015+|+
  1200|Night Shift Allowance|Night|1015+|+
  1210|Second Shift Allowance|2nd Shft|1015+|+
  1220|Attendance Bonus|Attend|1030+|+
  1230|Paint Booth Allowance|Paint|1015+|+
  1240|Production Incentive|Incent|1030+|+
  1250|Stand-by Allowance|Stand-by|1015+|+
  1260|First Aider Allowance|First Aid|1015+|+|x
  1270|Fire Squad Allowance|Fire Sq|1015+|+|x
  1280|Heat Allowance|Heat|1015+|+
  2010|Overtime Single Rate|OT 1.0|1020+|+
  2020|Holiday Work|Hol Work|1020+|+
  2030|Comp-off Paid Out|Comp-off|1020+|+
  3020|Leave Travel Allowance|LTA|1030+|+|s
  3030|Performance Pay|Perf Pay|1030+|+|s
  3040|Long Service Award|Service|1030+|+|s
  3050|Gratuity|Gratuity|1035+|+|x
  3060|Notice Pay|Notice|1035+|+|s
  3070|Marriage Gift|Marriage|1015+|+|x
  3080|Suggestion Award|Suggest|1030+|+|s
  3090|Medical Reimbursement|Medical|1015+|+|x
  3100|Relocation Refund|Relocat|1015+|+|x
  3110|Referral Bonus|Referral|1030+|+|s
  3120|Joining Bonus|Joining|1030+|+|s
  3130|Retention Bonus|Retent|1030+|+|s
  3140|Ex Gratia|Ex Grat|1035+|+|s
  3150|Arrears of Pay, Manual|Arrears|1015+|+|s
  4010|Bus Fare Recovery|Bus|1040-|-|v
  4020|Co-op Society|Society|2500-|-|v
  4030|Union Subscription|Union|2500-|-|v
  4040|LIC Premium|LIC|2500-|-|v
  4050|Group Medical Premium|Grp Med|2500-|-|v
  4060|Company Flat Rent|Flat|1040-|-|v
  4070|Loan Balance Recovery|Loan Bal|1200-|-|v
  4080|Festival Advance Recovery|Fest Adv|1200-|-|v
  4090|Salary Advance Recovery|Sal Adv|1200-|-|v
  4100|Relief Fund|Relief|2500-|-|v
  4110|Notice Pay Recovery|Notice R|1035-|-|v
  4120|Tool Loss Recovery|Tools|1040-|-|v
  4130|Private Phone Calls|Calls|1040-|-|v
  4140|Court Order|Court|2500-|-|v
  4150|Overpaid Salary Recovery|Overpaid|1015-|-|v
  4160|Late Fine|Fine|1040-|-|v
  4170|Sports Club|Club|2500-|-|v
  /001|Valuation basis 1|ValBase1||
  /002|Valuation basis 2|ValBase2||
  /102|PF Basis|PF Basis||
  /110|Payments and deductions|PaymDed||
  /3F2|Ee VPF contribution|Ee VPF|2100-|-|v
  /3F5|Er EDLI contribution|Er EDLI|2110+ 2100-|e
  /3F6|PF administration charges|PF Adm|2110+ 2100-|e
  /3L1|Ee LWF contribution|Ee LWF|2600-|-|v
  /3L2|Er LWF contribution|Er LWF|2610+ 2600-|e
  /3P2|Professional Tax basis|PT Basis||
  /550|Statutory net pay|StatNet||
  /560|Amount paid|AmtPaid||
  /561|Claim|Claim||
  /LRP|Loan repayment|Loan Rep|1200-|-|v
  /LBD|Loan balance|Loan Bal||`);
export const WAGE = { ...BASIC, ...MORE_WAGES };
// The German company has its pay calculated by its tax adviser, only the monthly journal reaches finance. Its wage types (country grouping 01) are set up all the same.
export const GERMAN_WAGES = wageTypes(`
  M003|Stundenlohn|StdLohn
  M020|Monatsgehalt|Gehalt
  M030|Tarifgehalt|Tarif
  M050|AT-Gehalt|AT-Geh
  M100|Leistungszulage|Leistung
  M110|Übertarifliche Zulage|ÜT-Zul
  M120|Funktionszulage|Funktion
  M130|Schichtzulage|Schicht
  M150|Rufbereitschaft|Rufber
  M200|Mehrarbeit Grundvergütung|MA Grund
  M210|Mehrarbeitszuschlag 25%|MA 25%
  M220|Mehrarbeitszuschlag 50%|MA 50%
  M230|Nachtzuschlag 25%|Nacht 25
  M240|Sonntagszuschlag 50%|Sonn 50
  M250|Feiertagszuschlag 125%|Feier125
  M300|Weihnachtsgeld|Weihn
  M310|Urlaubsgeld|Url.geld
  M320|Prämie|Prämie
  M330|Jubiläumszuwendung|Jubiläum
  M340|Abfindung|Abfind
  M350|Urlaubsabgeltung|Url.Abg
  M400|VWL Arbeitgeberanteil|VWL AG
  M410|VWL Überweisung|VWL Üb
  M420|Direktversicherung|Direktv
  M430|Fahrgeld|Fahrgeld
  M440|Geldwerter Vorteil PKW|GWV PKW
  M450|Jobrad|Jobrad
  M500|Vorschuss|Vorsch
  M510|Darlehenstilgung|Darlehen
  M520|Pfändung|Pfändung
  M530|Kantine|Kantine
  /101|Gesamtbrutto|GesBrut
  /110|Gesamtbe-/abzüge|Be/Abz
  /401|Lohnsteuer lfd.|LSt lfd
  /403|Solidaritätszuschlag lfd.|SolZ lfd
  /405|Kirchensteuer lfd.|KSt lfd
  /350|KV-Beitrag AN|KV AN
  /360|RV-Beitrag AN|RV AN
  /370|AV-Beitrag AN|AV AN
  /380|PV-Beitrag AN|PV AN
  /550|Gesetzliches Netto|GesNetto
  /559|Überweisung|Überw`);
export const MORE_SYMBOLIC = `
  1035|Gratuity and leaving pay|C|435000
  2610|Welfare fund, employer|C|442000
  1200|Loans to employees|F|148000
  2500|Deductions for others|F|177100
  2600|Labour welfare fund payable|F|177100`;
// Symbolic accounts: number|text|kind (C cost with a cost centre, F balance sheet)|account
const SYMBOLIC = `
  1000|Basic pay|C|420000/430000
  1010|House rent allowance|C|433000
  1015|Other allowances|C|434000
  1020|Overtime|C|421000
  1030|Bonus and leave encashment|C|432000
  1040|Canteen recovery|C|440000
  2110|Provident fund, employer|C|441000
  2210|State insurance, employer|C|442000
  2100|Provident fund payable|F|176500
  2200|State insurance payable|F|176600
  2300|Professional tax payable|F|176300
  2400|Income tax payable|F|176400
  3000|Net pay|F|176000`;

const H = { SPRSL: 'E' }, END = '99991231', GO = '20140401';
export function symbolicRows(sys, list) {
  for (const [sym, text, kind, account] of lines(list)) {
    put(sys, 'T52EK', { SYMKO: sym, KOART: kind, U_MOMAG: kind === 'C' ? 'X' : '' }); put(sys, 'T52EKT', { ...H, SYMKO: sym, TEXT: text }); const [a1, a2 = a1] = account.split('/');
    if (kind === 'F') t030(sys, 'HRF', { bwmod: sym, s: a1 }); else [a1, a2].forEach((x, i) => t030(sys, 'HRC', { bwmod: sym, komok: String(i + 1), s: x }));
  }
}
export function wageRows(sys, list, molga = MOLGA) { for (const w of Object.values(list)) { put(sys, 'T512W', { MOLGA: molga, LGART: w.lgart, ENDDA: END, BEGDA: GO }); put(sys, 'T512T', { ...H, MOLGA: molga, LGART: w.lgart, LGTXT: w.text.slice(0, 25), KZTXT: w.short.slice(0, 8) }); w.post.forEach(([sym, sign], i) => put(sys, 'T52EL', { MOLGA: molga, LGART: w.lgart, SEQNO: '0' + (i + 1), ENDDA: END, SIGN: sign, SYMKO: sym })); } }
export const COST_SYMBOLS = new Set(lines(SYMBOLIC + '\n' + MORE_SYMBOLIC).filter(x => x[2] === 'C').map(x => x[0]));

/* Pay scale. Workers of one grade and level earn the same. An agreement runs for three years and fixes a step for each July.
   Staff have their own salary, the scale is only the lower end of their level. Amounts of July 2024. */
const SCALE = { W2: [7100, 7600, 8100, 8600, 9100], W1: [9500, 10500, 11600, 12700, 13900], TR: [6400, 7100], S1: [13000, 15400, 17800], S2: [21500, 26400, 31400], M1: [44000, 54500, 65000], D1: [125000, 152000, 178000] };
const STEP = { 2015: 7.5, 2016: 8, 2017: 6.5, 2018: 9, 2019: 7, 2020: 4, 2021: 8.5, 2022: 7, 2023: 8, 2024: 9, 2025: 7.5, 2026: 7 }, ten = x => Math.round(x / 10) * 10;
const scale = Object.fromEntries(Object.entries(SCALE).map(([g, base]) => { const y = { 2024: base }; for (let k = 2023; k >= 2014; k--) y[k] = y[k + 1].map(b => ten(b / (1 + STEP[k + 1] / 100))); for (const k of [2025, 2026]) y[k] = y[k - 1].map(b => ten(b * (1 + STEP[k] / 100))); return [g, y]; }));
export const levels = persk => SCALE[persk].length;
export const isScaled = persk => /^[WT]/.test(persk);
// Basic pay of a grade and level on a day
export const scalePay = (persk, level, day) => scale[persk][Math.min(2026, Math.max(2014, +day.slice(0, 4) - (day.slice(4) < '0701' ? 1 : 0)))][level - 1];
export const levelOf = (persk, basic, day) => { let l = 1; while (l < levels(persk) && scalePay(persk, l + 1, day) <= basic) l++; return l; };

export const TYPES = { // equipment types: text, catalog group, makers (the usual one first), asset value
  LATHE: ['CNC lathe', 'MECHANIC', 'Vantage Machine Tools/Prithvi Tools/Kalyani Machine Works', 4200000], MILL: ['Milling machine', 'MECHANIC', 'Vantage Machine Tools/Kalyani Machine Works/Nordholm Werkzeug', 3600000], DRILL: ['Radial drill', 'MECHANIC', 'Prithvi Tools/Vantage Machine Tools', 650000], GRIND: ['Surface grinder', 'MECHANIC', 'Prithvi Tools/Nordholm Werkzeug', 1400000],
  CRANE: ['EOT crane', 'LIFTING', 'Garuda Hoists/Meru Cranes', 1800000], FORKLIFT: ['Forklift', 'LIFTING', 'Garuda Hoists/Vahan Lift Trucks/Meru Cranes', 950000], COMPR: ['Air compressor', 'FLUID', 'Pavan Air Systems/Himgiri Compressors', 1100000], PUMP: ['Coolant pump', 'FLUID', 'Nirmal Fluidics/Jaldhara Flow/Himgiri Compressors', 45000], HYDR: ['Hydraulic press', 'FLUID', 'Nirmal Fluidics/Prithvi Tools', 2300000],
  MOTOR: ['Drive motor', 'ELECTRIC', 'Tejas Electricals/Urja Motors/Bijli Drives/Nordholm Werkzeug', 85000], PANEL: ['Control panel', 'ELECTRIC', 'Tejas Electricals/Urja Motors/Suraksha Switchgear', 240000], CONV: ['Conveyor', 'MECHANIC', 'Garuda Hoists/Meru Cranes/Gatiman Conveyors', 520000], BOOTH: ['Paint booth', 'FLUID', 'Rangoli Coating/Varna Finishing', 2600000], BENCH: ['Test bench', 'ELECTRIC', 'Tejas Electricals/Suksham Metrology', 1500000],
  GAUGE: ['Measuring machine', 'ELECTRIC', 'Suksham Metrology/Nordholm Werkzeug', 1900000], HVAC: ['Air handling unit', 'FLUID', 'Pavan Air Systems/Sheetal Air', 380000], GENSET: ['Diesel generator', 'ELECTRIC', 'Tejas Electricals/Urja Motors', 2100000],
};
// Codes per group: object parts (B), damage (C), causes (5), tasks (2), activities (A)
export const CODES = {
  B: { MECHANIC: 'Spindle|Bearing|Gearbox|Belt|Tool turret|Guideway', LIFTING: 'Hoist brake|Wire rope|Travel motor|Fork|Limit switch|Battery', FLUID: 'Seal|Valve|Hose|Filter|Impeller|Pressure gauge', ELECTRIC: 'Winding|Contactor|Sensor|Drive unit|Cable|Cooling fan' },
  C: { MECHANIC: 'Vibration|Noise|Overheating|Broken|Worn out|Out of alignment', LIFTING: 'Does not lift|Brake slips|Rope damaged|Stops while travelling|Oil leak|Noise', FLUID: 'Leakage|Low pressure|Blocked|Overheating|Does not start|Noise', ELECTRIC: 'Trips|No display|Short circuit|Overheating|Wrong reading|Does not start' },
  5: { GENERAL: 'Normal wear|Lack of lubrication|Wrong operation|Faulty part|Dirt|Loose connection|Overload' },
  2: { GENERAL: 'Inspect|Repair|Replace|Order spare part|Inform supplier' }, A: { GENERAL: 'Repaired|Replaced|Adjusted|Cleaned|Lubricated|Tested' },
};
export const codeOf = i => String((i + 1) * 10).padStart(4, '0');
export const ACTIONS = { '01': 'Hiring', '02': 'Organizational reassignment', '03': 'Change in pay', 10: 'Leaving', 12: 'Reentry into company' };

export function settings(sys, c) {
  const { db } = sys, E = { SPRAS: 'E' }, H = { SPRSL: 'E' }, P = (t, ...r) => put(sys, t, ...r), END = '99991231', GO = '20140401';
  // ---- accounts and postings
  for (const [saknr, text] of lines('421000|Overtime\n432000|Bonus and leave encashment\n433000|House rent allowance\n434000|Other allowances\n441000|Provident fund employer share\n442000|State insurance employer share')) glAccount(sys, { saknr, text, cost: '01' });
  for (const [saknr, text] of lines('176300|Professional tax payable\n176400|TDS on salaries payable\n176500|Provident fund payable\n176600|State insurance payable')) glAccount(sys, { saknr, text, type: 'B', open: true });
  glAccount(sys, { saknr: 615000, text: 'Maintenance labour', cost: '43' });
  // Account determination of payroll (OBYG): symbolic account in BWMOD, employee grouping in KOMOK. 1 workers, 2 staff.
  symbolicRows(sys, SYMBOLIC);
  P('T003', { BLART: 'PY', NUMKR: '12', STBLA: 'AB', KOARS: 'KS', XKOAK: 'X', XKOAS: 'X' }); P('T003T', { ...E, BLART: 'PY', LTEXT: 'Payroll posting' });
  for (const co of c.companies) range(sys, 'RF_BELEG', '12', 1200000000, 1299999999, { sub: co.bukrs, years: ['2023', '2024', '2025', '2026', '2027'] });
  range(sys, 'AUFTRAG', '02', '000004000000', '000004999999', { level: 4000000 + sys.rng.fork('mnt numbers').int(18000, 29000) });
  for (const [o, a, b] of [['AUFPL', '1000000000', '1999999999'], ['RUECK', '0000000001', '0999999999']]) range(sys, o, '01', a, b); // the same ranges as production, which comes first when it is there
  range(sys, 'QMEL_NR', '01', '000010000000', '000019999999', { level: 10030000 + sys.rng.fork('qm numbers').int(1000, 9000) }); range(sys, 'EQUIP_NR', '01', '000000000010000000', '000000000019999999'); range(sys, 'MPLA_NR', '01', '000000000001', '000000999999'); range(sys, 'RP_PREL', '01', '00010000', '00099999'); range(sys, 'RP_PLAN', 'IN', '50000000', '59999999', { sub: '$$$$' });

  // ---- plant maintenance
  for (const [a, t, q] of [['PM01', 'Breakdown repair', 'M2'], ['PM02', 'Preventive maintenance', ''], ['PM03', 'Inspection', 'M3']]) {
    P('T003O', { AUART: a, AUTYP: '30', NUMKR: '02', APROF: '40', OBLIGO: '1', AUFKL: 'X', SCOPE: 'OC' }); P('T003P', { ...E, AUART: a, TXT: t }); P('T350', { AUART: a, ILART: { PM01: '001', PM02: '002', PM03: '003' }[a], PLKNZ: { PM02: '2', PM03: '1' }[a] || '', ARTPR: 'PM', QMART: q, BELAST: 'X' });
    for (const w of [1010, 1020]) P('T399X', { WERKS: String(w), AUART: a, PLNTY: 'A', AUTYP: '30', KLVARP: 'PPP1', KLVARI: 'PPP2' });
  }
  for (const [q, t, x] of [['M1', 'PM01', 'Maintenance request'], ['M2', 'PM01', 'Malfunction report'], ['M3', 'PM03', 'Activity report']]) { P('TQ80_T', { ...E, QMART: q, QMARTX: x }); P('TQ80', { QMART: q, QMTYP: '01', AUART: t, ARTPR: 'PM', FEKAT: 'C', URKAT: '5', MAKAT: '2', MFKAT: 'A', OTKAT: 'B', SAKAT: 'D', PARVW_VERA: 'VW', HERKZ: '0' + q[1] }); }
  for (const [p, bg, en] of [['1', 0, 1], ['2', 1, 3], ['3', 3, 10], ['4', 7, 30]]) P('T356', { ARTPR: 'PM', PRIOK: p, TAGBN: bg, EHTBG: 'TAG', TAGEN: en, EHTEN: 'TAG' });
  for (const [w, b, f] of [['1010', 'MEC', 'Machine shop'], ['1010', 'ASY', 'Assembly'], ['1010', 'PNT', 'Paint and test'], ['1010', 'UTL', 'Utilities'], ['1010', 'QLT', 'Quality'], ['1010', 'STO', 'Stores'], ['1020', 'DEP', 'Depot']]) P('T357', { WERKS: w, BEBER: b, FING: f });
  for (const t of Object.keys(TYPES)) P('T370K', { EQART: t });
  for (const [i, t] of [['001', 'Repair'], ['002', 'Preventive service'], ['003', 'Inspection']]) { P('T353I', { ILART: i }); P('T353I_T', { ...E, ILART: i, ILATX: t }); }
  // Control keys of maintenance: own work is planned, confirmed and costed; external work is ordered through purchasing.
  for (const [k, x] of [['PM01', { RUEK: '2', KAPA: 'X' }], ['PM03', { RUEK: '3', LIEF: '+' }]]) P('T430', { PLNAW: 'I', STEUS: k, TERM: 'X', KALKZ: 'X', RUDR: 'X', ...x });
  P('T370T', { EQTYP: 'M', REFTP: 'M', NUMKI: '01', ZEIIN: 'X', AEBKZ: 'X' }); P('T370F', { FLTYP: 'M', CHDOC: 'X' }); P('T370F_T', { ...E, FLTYP: 'M', TYPTX: 'Technical system' });
  for (const [kat, groups] of Object.entries(CODES)) for (const [g, list] of Object.entries(groups)) { P('QPGR', { KATALOGART: kat, CODEGRUPPE: g, ERSTELLER: 'BATCHUSER', E_DATUM: GO, STATUS: '2' }); list.split('|').forEach((t, i) => { P('QPCD', { KATALOGART: kat, CODEGRUPPE: g, CODE: codeOf(i), ERSTELLER: 'BATCHUSER', E_DATUM: GO }); P('QPCT', { KATALOGART: kat, CODEGRUPPE: g, CODE: codeOf(i), SPRACHE: 'E', KURZTEXT: t }); }); }
  for (const [s, t4, t] of lines(`I0001|CRTD|Created\nI0002|REL|Released\nI0009|CNF|Confirmed\nI0010|PCNF|Partially confirmed\nI0028|SETC|Settlement rule created\nI0045|TECO|Technically completed\nI0046|CLSD|Closed\nI0068|OSNO|Outstanding notification\nI0070|NOPR|Notification in process\nI0071|ORAS|Order assigned\nI0072|NOCO|Notification completed\nI0076|DLFL|Deletion flag\nI0099|AVLB|Available\nI0100|INST|Installed\nI0320|INAC|Object deactivated`)) { P('TJ02', { ISTAT: s }); P('TJ02T', { ISTAT: s, ...E, TXT04: t4, TXT30: t }); }
  // The hour of a maintenance worker: activity type and its planned price
  P('CSLA', { KOKRS: '1000', LSTAR: LABOUR.lstar, DATBI: END, DATAB: GO, LEINH: 'STD', AUSEH: 'STD', LATYP: '1', VKSTA: LABOUR.kstar, ERSDA: GO, USNAM: 'BATCHUSER', AUSFK: 1 }); P('CSLT', { ...E, KOKRS: '1000', LSTAR: LABOUR.lstar, DATBI: END, KTEXT: 'Maintenance labour', LTEXT: 'Maintenance labour hours', MCTXT: 'MAINTENANCE LABOUR' });
  for (const k of Object.values(LABOUR.kostl)) for (const [y, rate] of Object.entries(LABOUR.rate)) P('COST', { LEDNR: '00', OBJNR: activityObject(k, LABOUR.lstar), GJAHR: y, WRTTP: '01', VERSN: '000', TARKZ: '001', PERBL: '016', VRGNG: 'RKP2', ...Object.fromEntries(Array.from({ length: 16 }, (_, i) => String(i + 1).padStart(3, '0')).flatMap(m => [['TKG' + m, rate], ['TKF' + m, Math.round(rate * 0.35)], ['TKE' + m, 1]])) });

  // ---- human resources
  for (const [p, bukrs, name, ort, abkrs] of [['1000', '1000', c.name, c.town, 'RP'], ['1020', '1000', 'Spares depot', c.town, 'RP'], ['2000', '2000', c.name + ' Exports', 'Mumbai', 'RX']]) {
    P('T500P', { PERSA: p, MOLGA, BUKRS: bukrs, NAME1: name.slice(0, 30), ORT01: ort.slice(0, 25), LAND1: 'IN', REGIO: '13' });
    for (const [b, t] of [['0001', 'Factory'], ['0002', 'Office']]) P('T001P', { WERKS: p, BTRTL: b, BTEXT: t, MOLGA, MOABW: MOLGA, TRFAR: '01', TRFGB: '01', JUPER: bukrs, MOPTB: '01', MOZKO: '01', MOSTA: '01', MOBDE: '01', MOFID: 'IN', MOSID: '01' });
    P('T549A', { ABKRS: abkrs, PERMO: '01', CALCR: 'X', DATMO: '01' }); P('T569V', { ABKRS: abkrs, VWSAZ: '01', PABRJ: '2024', PABRP: '07', STATE: '3', UABRJ: '2023', UABRP: '01' }); // October 2024 is finished
  }
  for (const [g, t] of [['1', 'Active'], ['2', 'Retiree'], ['3', 'Fixed term'], ['9', 'External']]) { P('T501', { PERSG: g }); P('T501T', { ...H, PERSG: g, PTEXT: t }); }
  for (const [k, t, g] of [['W1', 'Skilled worker', '13'], ['W2', 'Helper', '13'], ['TR', 'Trainee', '3'], ['S1', 'Staff', '13'], ['S2', 'Senior staff', '1'], ['M1', 'Manager', '1'], ['D1', 'Director', '1']]) { P('T503K', { PERSK: k }); P('T503T', { ...H, PERSK: k, PTEXT: t }); for (const x of g) P('T503', { PERSG: x, PERSK: k, MOLGA, TRFKZ: k[0] === 'W' ? '1' : '3', ABTYP: '1', ZEITY: k[0] === 'W' ? '1' : '2', KONTY: k[0] === 'W' ? '1' : '2', AKSTA: 1, ANSTA: 1, AUSTA: 1 }); }
  for (const [g, by] of Object.entries(scale)) for (let y = 2014; y <= 2026; y++) by[y].forEach((b, i) => P('T510', { MOLGA, TRFAR: '01', TRFGB: '01', TRFKZ: g[0] === 'W' ? '1' : '3', TRFGR: g, TRFST: String(i + 1).padStart(2, '0'), LGART: '1000', BEGDA: y === 2014 ? GO : y + '0701', ENDDA: y === 2026 ? END : (y + 1) + '0630', BETRG: b }));
  // Work schedules: office days, and three shifts that change every week
  for (const [k, t, von, bis, h] of [['GEN', 'General shift', '090000', '173000', 8], ['SH1', 'First shift', '060000', '143000', 8], ['SH2', 'Second shift', '143000', '230000', 8], ['SH3', 'Night shift', '230000', '070000', 7.5], ['OFF', 'Day off', '', '', 0]]) { P('T550A', { MOTPR: '01', TPROG: k, SEQNO: '01', ENDDA: END, BEGDA: GO, TPKLA: k === 'OFF' ? '0' : '1', SOLLZ: h, NOBEG: von, NOEND: bis, SOBEG: von, SOEND: bis }); P('T550S', { ...E, MOTPR: '01', TPROG: k, TTEXT: t }); }
  const week = d => Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map(i => ['TPRG' + i, i === 7 ? 'OFF' : d])); P('T551A', { MOTPR: '01', ZMODN: 'GENL', WONUM: '001', ...week('GEN') }); ['SH1', 'SH2', 'SH3'].forEach((d, i) => P('T551A', { MOTPR: '01', ZMODN: 'SHFT', WONUM: String(i + 1).padStart(3, '0'), ...week(d) }));
  for (const z of ['1', '2']) for (const k of ['GENL', 'SHFT']) { P('T508A', { ZEITY: z, MOFID: 'IN', MOSID: '01', SCHKZ: k, ENDDA: END, BEGDA: GO, ZMODN: k, BZPKT: '20140331', MOTPR: '01', TGSTD: 8, WOSTD: 48, M1STD: 208, WKWDY: 6, JRSTD: 2496 }); }
  wageRows(sys, BASIC);
  for (const [m, t] of [['01', 'Monthly']]) for (let y = 2023; y <= 2027; y++) for (let p = 1; p <= 12; p++) { const cal = p <= 9 ? y : y + 1, mm = String((p + 2) % 12 + 1).padStart(2, '0'); P('T549Q', { PERMO: m, PABRJ: y, PABRP: p, VABRJ: p === 1 ? y - 1 : y, VABRP: p === 1 ? 12 : p - 1, BEGDA: `${cal}${mm}01`, ENDDA: monthEnd(`${cal}${mm}01`) }); }
  for (const [f, t] of [['0', 'Single'], ['1', 'Marr.'], ['2', 'Wid.'], ['3', 'Div.']]) P('T502T', { ...H, FAMST: f, FTEXT: t });
  // Subtypes of the infotypes: time constraint 1 always one, 2 at most one, 3 several
  for (const [i, s, z, t] of [['0006', '1', '1', 'Permanent residence'], ['0008', '0', '1', 'Basic contract'], ['0009', '0', '1', 'Main bank'], ['0021', '1', '2', 'Spouse'], ['0021', '2', '3', 'Child'], ['0021', '11', '2', 'Father'], ['0021', '12', '2', 'Mother'], ['0105', '0001', '2', 'System user name (SY-UNAME)'], ['0105', '0010', '2', 'E-mail'], ['0185', '02', '2', 'PAN number'], ['0588', '0001', '2', "Employees' State Insurance"]]) { P('T591A', { INFTY: i, SUBTY: s, ZEITB: z, OBJRQ: z === '3' ? 'X' : '' }); P('T591S', { ...H, INFTY: i, SUBTY: s, STEXT: t }); }
  for (const [a, t, q] of [['0100', 'Earned leave', '10'], ['0110', 'Casual leave', '20'], ['0200', 'Sick leave', '30'], ['0210', 'Long illness (ESI)', ''], ['0220', 'Accident at work', ''], ['0230', 'Maternity leave', ''], ['0300', 'Unpaid leave', '']]) { P('T554S', { MOABW: MOLGA, SUBTY: a, ENDDA: END, BEGDA: GO, KTART: q, ABKLA: ['0210', '0300'].includes(a) ? '02' : '01', ENDCK: q ? 'X' : '' }); P('T554T', { ...H, MOABW: MOLGA, AWART: a, ATEXT: t }); }
  P('T554S', { MOABW: MOLGA, SUBTY: '0801', ENDDA: END, BEGDA: GO }); P('T554T', { ...H, MOABW: MOLGA, AWART: '0801', ATEXT: 'Overtime' });
  for (const [m, t] of Object.entries(ACTIONS)) { P('T529A', { MASSN: m, STAT2: m === '10' ? '0' : '3', P0000: 'X', FUNCH: { '01': '1', 12: '7' }[m] || '0' }); P('T529T', { ...H, MASSN: m, MNTXT: t }); }
  for (const [m, gs] of [['01', '01 02 03'], ['02', '01 02'], ['03', '01'], ['10', '01 02 03 04'], ['12', '01']]) for (const g of gs.split(' ')) P('T530', { MASSN: m, MASSG: g });
}
export const monthEnd = d => { const y = +d.slice(0, 4), m = +d.slice(4, 6); return d.slice(0, 6) + String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0'); };

// ---- people, roles and transactions
export const jobs = [['pmplanner', 2, '1000', '1010'], ['pmsuper', 2, '1000', '1010'], ['pmtech', 4, '1000', '1010'], ['pmtech', 1, '1000', '1020'], ['pmmaster', 1, '1000', '1010'], ['hradmin', 2, '1000', ''], ['payroll', 2, '1000', '']];
export const jobTitles = { pmplanner: 'Maintenance planner', pmsuper: 'Maintenance supervisor', pmtech: 'Maintenance technician', pmmaster: 'Maintenance engineer', hradmin: 'HR administration', payroll: 'Payroll officer' };
export const jobClasses = { pmplanner: 'PLANT', pmsuper: 'PLANT', pmtech: 'PLANT', pmmaster: 'PLANT', hradmin: 'HR', payroll: 'HR' };
const W = '$WERKS', order = { AUFART: 'PM01 PM02 PM03' }, hr = (l, i) => ({ AUTHC: l, INFTY: i, SUBTY: '*', PERSA: '*', PERSG: '*', PERSK: '*', VDSK1: '*' });
export const roles = {
  Z_PM_PLANNER: { text: 'Maintenance planning', jobs: ['pmplanner'], run: 'IW31 IW32 IW22 IW38 IP10 ME51N', show: 'IW33 IW23 IW39 IW29 IP24 MB25 MMBE', idle: 'IW37 IP19 IW13 IW49 IP16', auth: { I_AUART: order, I_SWERK: { SWERK: W, TCD: '*' }, I_IWERK: { IWERK: W, TCD: '*' }, M_BANF_BSA: { ACTVT: '01 02 03', BSART: 'NB' } } },
  Z_PM_SUPERVISOR: { text: 'Maintenance supervision and completion', jobs: ['pmsuper'], run: 'IW31 IW32 IW22 IW24 IW25 IW26', show: 'IW33 IW23 IW39 IW29 IE03', idle: 'IW45 IW65 MCI7 IW28', auth: { I_AUART: order, I_SWERK: { SWERK: W, TCD: '*' }, I_QMEL: { QMART: 'M1 M2 M3', TCD: '*' } } },
  Z_PM_TECHNICIAN: { text: 'Notifications and time confirmation', jobs: ['pmtech'], run: 'IW24 IW25 IW26 IW41 IW31 IW32 IK11', show: 'IW33 IW23 IE03 IL03', idle: 'IW42 IW44 IK13', auth: { I_AUART: order, I_SWERK: { SWERK: W, TCD: '*' }, I_QMEL: { QMART: 'M1 M2 M3', TCD: '*' } } },
  Z_PM_MASTERDATA: { text: 'Technical objects and maintenance plans', jobs: ['pmmaster'], run: 'IE01 IE02 IL01 IP41 IP02 IP10', show: 'IE03 IL03 IH08 IH06 IP24 IP03', idle: 'IE05 IE10 IL02 IB01 IA05', auth: { I_IWERK: { IWERK: W, TCD: '*' }, I_BEGRP: { BEGRP: '*', TCD: '*' } } },
  Z_HR_ADMIN: { text: 'Personnel administration and time', jobs: ['hradmin'], run: 'PA40 PA30 PA61 CAT2 PP01', show: 'PA20 PPOSE PP01_DISP PT_BAL00', idle: 'PA10 PA70 PP02 PPOME PT50', auth: { P_ORGIN: hr('R W', '*'), PLOG: { PLVAR: '01', OTYPE: '*', INFOTYP: '*', SUBTYP: '*', ISTAT: '*', PPFCODE: '*' }, P_TCODE: { TCD: 'PA* PP*' } } },
  Z_HR_PAYROLL: { text: 'Payroll run and posting', jobs: ['payroll'], run: 'PA30 PA03 PC00_M40_CALC PC00_M99_CIPE PC00_M99_CDTA F-07', show: 'PA20 PC00_M99_CWTR PCP0 PC_PAYRESULT', idle: 'PC00_M99_CLSTR PU03 PU00 PE01', auth: { P_ORGIN: hr('R W', '0003 0008 0009 0014 0015'), P_PCLX: { RELID: 'CU IN', AUTHC: 'R U' }, P_PYEVRUN: { P_EVTYP: 'PP', P_EVSIMU: 'X', ACTVT: '01 03 10' }, F_BKPF_BUK: { ACTVT: '01 03', BUKRS: '1000 2000' } } },
};
// Goods issue for an order with its reservation has its own code. It is the goods issue form of MIGO.
export const moreTcodes = { Z_MM_WAREHOUSE: 'MIGO_GI' };
export const tcodes = Object.fromEntries(lines(`
  MIGO_GI|Goods Issue|SAPLMIGO|1
  IW13|Material Where-Used List|RIAFRU20|1000
  IW22|Change PM Notification|SAPLIQS0|100
  IW23|Display PM Notification|SAPLIQS0|100
  IW24|Create PM Malfunction Report|SAPLIQS0|100
  IW25|Create PM Activity Report|SAPLIQS0|100
  IW26|Create Maintenance Request|SAPLIQS0|100
  IW28|Change Notifications|RIQMEL20|1000
  IW29|Display Notifications|RIQMEL20|1000
  IW31|Create Order|SAPLCOIH|100
  IW32|Change Order|SAPLCOIH|101
  IW33|Display PM Order|SAPLCOIH|101
  IW37|Change Operations|RI_ORDER_OPERATION_LIST|1000
  IW38|Change PM Orders|RIAUFK20|1000
  IW39|Display PM Orders|RIAUFK20|1000
  IW41|Enter PM Order Confirmation|SAPLCORU|3100
  IW42|Overall Completion Confirmation|SAPLCMFU|100
  IW44|PM Order Collective Confirmation|SAPLCORU|3100
  IW45|Cancel PM Order Confirmation|SAPLCORU|3100
  IW49|Display Operations|RI_ORDER_OPERATION_LIST|1000
  IW65|Display Activities|RIQMEL40|1000
  IE01|Create Equipment|SAPMIEQ0|100
  IE02|Change Equipment|SAPMIEQ0|100
  IE03|Display Equipment|SAPMIEQ0|100
  IE05|Change Equipment|RIEQUI20|1000
  IE10|Multiple Equipment Entry|RIEQUI10|1000
  IL01|Create Functional Location|SAPMILO0|1100
  IL02|Change Functional Location|SAPMILO0|1110
  IL03|Display Functional Location|SAPMILO0|1110
  IH06|Display Functional Location|RIIFLO20|1000
  IH08|Display Equipment|RIEQUI20|1000
  IB01|Create Equipment BOM|SAPLCSDI|100
  IA05|Create General Task List|SAPLCPDI|3010
  IK11|Create Measurement Document|SAPLIMR0|1110
  IK13|Display Measurement Document|SAPLIMR0|1120
  PA03|Maintain Personnel Control Record|SAPMP52X|1000
  IP02|Change Maintenance Plan|SAPLIWP3|100
  IP03|Display Maintenance Plan|SAPLIWP3|100
  IP10|Schedule Maintenance Plan|SAPLIWP3|103
  IP16|Display Maintenance Plan|RIMPLA00|1000
  IP19|Graphical Scheduling Overview|RIMHIS00|1000
  IP24|Scheduling Overview List|RISTRA20|1000
  IP30|Maintenance Plan Date Monitoring|RISTRA20|1000
  IP41|Add Single Plan|SAPLIWP3|100
  MCI7|PMIS: Breakdown Analysis|RMCI0700|1000
  PA10|Personnel File|SAPMP50A|1000
  PA20|Display HR Master Data|SAPMP50A|1000
  PA30|Maintain HR Master Data|SAPMP50A|1000
  PA40|Personnel Actions|SAPMP50A|2000
  PA61|Maintain Time Data|SAPMP51A|1000
  PA70|Fast Entry|SAPMP50A|1500
  PP01|Maintain Plan Data (menu-guided)|SAPMH5A0|1000
  PP02|Maintain Plan Data (Open)|SAPMH5A0|1200
  PP01_DISP|Display Plan Data|SAPMH5A0|1000
  PPOME|Change Organization and Staffing|RHOMATN0|1000
  PPOSE|Display Organization and Staffing|RHOMATN0|1000
  PT50|Quota Overview|SAPMPT50|1000
  PT_BAL00|Cumulated Time Evaluation Results|RPTBAL00|1000
  PT_QTA00|Generate Absence Quotas|RPTQTA00|1000
  CAT2|Time Sheet: Maintain Times|SAPLCATS|1000
  PC00_M40_CALC|India Payroll Driver|HINCALC0|1000
  PC00_M99_CIPE|Create Posting Run|RPCIPE00|1000
  PC00_M99_CDTA|Pre. Program DME|RPCDTCD0|1000
  PC00_M99_CWTR|Wage Type Reporter|H99CWTR0|1000
  PC00_M99_CLSTR|Display Cluster|H99LT00|1000
  PC_PAYRESULT|Display Payroll Results|H99_DISPLAY_PAYRESULT|1000
  PCP0|Edit Posting Run|SAPMPCP0|100
  PU00|Delete Personnel Data|SAPMPU00|1000
  PU03|Change Payroll Status|SAPMP50A|1000
  PE01|HR: Maintain Payroll Schemas|SAPMP52C|1000
  F-07|Post Outgoing Payments|SAPMF05A|103`).map(([t, text, pgm, dynpro]) => [t, { text, pgm, dynpro }]));
