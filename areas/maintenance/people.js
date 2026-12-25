// Human resources: organisation, employees and their infotypes, time data. All persons are invented.
import { addDays, pad, daysBetween, r2, weekday } from '../../core/util.js';
import { lines } from '../kit.js';
import { ESI_LIMIT, MOLGA, PLVAR, WAGE, isScaled, levels, levelOf, scalePay } from './settings.js';
import { ctxNumber } from './plant.js';
import { contract, personal } from '../../modules/habits.js';

export const END = '99991231', NO_POSITION = '99999999', GO = '20140401';
const MEN = 'Aakash Aditya Akhil Amar Amit Anand Aniket Ankush Arun Ashok Atul Baban Balaji Bharat Chandan Damodar Datta Deepak Devendra Dhananjay Eknath Ganesh Gopal Govind Hanumant Imran Irfan Ishwar Jagdish Javed Kailash Kiran Kishor Laxman Mangesh Manoj Mohan Mukund Nagesh Nitin Pandurang Prashant Rajendra Ramesh Ravindra Sagar Salim Sambhaji Sandeep Santosh Satish Shankar Sharad Shivaji Sudhir Sunil Tanaji Umesh Vijay Vilas Vishal Yusuf'.split(' ');
const WOMEN = 'Aishwarya Alka Aparna Archana Asha Bharati Chhaya Farida Geeta Hema Jyoti Kanchan Komal Lalita Madhuri Mangala Mrunal Nalini Nasreen Neha Nisha Pooja Pratibha Priya Radhika Ranjana Reshma Sangita Sarika Savita Shabana Shital Shubhangi Sneha Sonali Supriya Sushma Swati Ujwala Vaishali'.split(' ');
const LAST = ('Adsul Ambekar Awate Babar Bagul Bansode Barve Bhalerao Bhandari Bhor Bhosale Borade Chavan Chaugule Dalvi Deshmukh Deshpande Devkar Dhamdhere Dhumal Doke Fernandes Gaikwad Gavali Ghorpade Gite Gund Ingale Jadhavrao Jamdade Joglekar Joshi Kadam Kakade Kamble Kapse Kate Khandekar Khan Kharat Khatri Kolhe Kumbhar Landge Lokhande Londhe Lonkar ' +
  'Mahadik Mali Memon Menon Mhaske More Mulla Mohite Nalawade Nikam Nimbalkar Pandit Pansare Parab Pardeshi Patil Pawar Pingale Pol Potdar Pujari Rajguru Raut Reddy Sakpal Salunkhe Salvi Sarode Satav Sawant Shaikh Shelar Shetye Shewale Shitole Surve Tapkir Tawde Thombare Thorat Todkar Vanjari Varghese Waghmare Walke Yadav Zende').split(' ');
// Department: key | parent | company | personnel area | subarea | name | cost centre | heads | manager | jobs with subgroup and weight
const DEPTS = `
  MD||1000|1000|0002|Managing director office|109100|4|Managing Director:D1|Executive Secretary:S2:1,Company Secretary:M1:1
  OPS|MD|1000|1000|0001|Operations|109100|8|Plant Head:D1|Production Planner:S2:3,Planning Assistant:S1:3
  MSH|OPS|1000|1000|0001|Machine shop|101100|112|Manager Machining:M1|CNC Operator:W1:9,Machinist:W1:6,Machine Helper:W2:5,Shift Supervisor:S2:1
  ASY|OPS|1000|1000|0001|Assembly|101200|140|Manager Assembly:M1|Fitter:W1:10,Assembler:W1:8,Assembly Helper:W2:6,Trainee Fitter:TR:2,Line Supervisor:S2:1
  PNT|OPS|1000|1000|0001|Paint and test|101300|58|Manager Paint and Test:M1|Painter:W1:5,Test Technician:W1:5,Paint Helper:W2:3,Test Engineer:S2:1
  MNT|OPS|1000|1000|0001|Plant maintenance|101400|44|Maintenance Manager:M1|Maintenance Technician:W1:7,Electrician:W1:4,Maintenance Helper:W2:3,Maintenance Engineer:S2:2
  QLT|OPS|1000|1000|0001|Quality|101500|28|Quality Manager:M1|Inspector:W1:5,Quality Engineer:S2:3,Lab Assistant:S1:2
  STO|OPS|1000|1000|0001|Factory stores|101600|32|Stores Manager:M1|Stores Assistant:S1:4,Material Handler:W2:5,Forklift Driver:W1:2
  DEP|OPS|1000|1020|0001|Spares depot|102100|22|Depot Manager:M1|Stores Assistant:S1:4,Packer:W2:4,Forklift Driver:W1:1
  PUR|MD|1000|1000|0002|Purchasing|109100|14|Purchase Manager:M1|Purchase Officer:S2:3,Purchase Assistant:S1:2
  FIN|MD|1000|1000|0002|Finance and accounts|109200|24|Finance Director:D1|Accountant:S2:3,Accounts Assistant:S1:4,Internal Auditor:S2:1,Finance Manager:M1:1
  HRD|MD|1000|1000|0002|Human resources|109100|12|Personnel Manager:M1|Personnel Officer:S2:2,Personnel Assistant:S1:2
  ITD|MD|1000|1000|0002|Information systems|109300|10|IT Manager:M1|SAP Administrator:S2:2,IT Support:S1:2
  SAL|MD|1000|1000|0002|Sales and service|109100|34|Sales Head:D1|Sales Engineer:S2:5,Sales Coordinator:S1:3,Regional Manager:M1:1,Service Technician:W1:3
  ENG|OPS|1000|1000|0002|Design and engineering|109100|24|Engineering Manager:M1|Design Engineer:S2:4,Draughtsman:S1:2
  ADM|MD|1000|1000|0002|Administration|109100|26|Administration Manager:M1|Office Assistant:S1:3,Driver:W1:3,Peon:W2:3
  EXW|MD|2000|2000|0001|Export warehouse|201100|22|Warehouse Manager:M1|Stores Assistant:S1:3,Packer:W2:5,Forklift Driver:W1:1
  EXO|MD|2000|2000|0002|Export office|209100|15|Export Manager:M1|Export Executive:S2:3,Documentation Assistant:S1:3`;
// With the controlling area there are more cost centres. Departments that have one of their own,
const OWN = { MD: 109700, OPS: 101900, PUR: 103100, HRD: 109400, SAL: 103200, ENG: 103300 };
// and units that take some positions of others: key | parent | like | name | cost centre | from department:subgroup:how many:job. The first one leads a new unit.
const UNITS = `
  OPS|||||ENG:S2:4:Production Planner,ENG:S1:2:Planning Assistant
  TLR|OPS|MNT|Tool room|101700|QLT:S2:1:Tool Room Engineer,QLT:W1:4:Tool and Gauge Maker,MNT:W1:4:Tool Maker,STO:S1:1:Tool Crib Assistant,STO:W1:1:Tool Setter,STO:W2:4:Tool Crib Helper
  UTL|OPS|MNT|Power and utilities|101800|MNT:S2:1:Utilities Engineer,MNT:W1:4:Utility Operator,MNT:W2:2:Boiler Helper,STO:W1:1:Compressor Operator
  CAN|ADM|ADM|Canteen and welfare|109500|ADM:S1:1:Canteen Supervisor,ADM:W1:1:Cook,ADM:W2:5:Canteen Helper
  SEC|ADM|ADM|Security and gardens|109600|ADM:S1:1:Security Supervisor,ADM:W1:3:Security Guard,ADM:W2:2:Gardener
  ADM|||||HRD:S1:2:Office Assistant
  EXS|EXO|EXO|Export sales|203200|EXO:S2:4:Export Sales Executive,EXO:S1:5:Sales Coordinator`;
// Basic pay of staff per month, November 2024. Workers are paid by the pay scale (T510).
export const PAY = { S1: [13000, 20500], S2: [21500, 36500], M1: [44000, 76000], D1: [125000, 205000] };
// The yearly rise of staff in percent: most get about the same, a few nothing, a few a lot with a promotion.
export const merit = r => { const u = r.next(); return r.weighted([[0, 5], [2 + 2.5 * u, 18], [6 + 2 * u, 48], [8.5 + 3 * u, 22], [13 + 7 * u, 7]]); };
export const noSunday = d => weekday(d) ? d : addDays(d, 1);
// Which department a SAP user belongs to, by the function in the address of the user.
const SEAT = [[/purchase|buyer/i, 'PUR'], [/plant head/i, 'OPS'], [/finance director|account|controller|audit|treasur|asset|tax|cost|collection|credit/i, 'FIN'], [/shop engineer|production|work ?shop|shift|foreman/i, 'MSH'], [/planner$|planning|mrp/i, 'OPS'], [/maintenance/i, 'MNT'], [/quality|inspect/i, 'QLT'], [/hr |personnel|payroll/i, 'HRD'], [/basis|sap|develop|abap|system/i, 'ITD'], [/sales|customer|dispatch|billing|shipping/i, 'SAL'], [/engineer|routing|bom/i, 'ENG'], [/store|warehouse|goods|logistic|freight|customs/i, 'STO']];

export const deptOf = (u, werks) => +u.adr === 2 ? (/store|warehouse/i.test(u.job) ? 'EXW' : 'EXO') : werks === '1020' ? 'DEP' : SEAT.find(([re]) => re.test(u.job))?.[1] || 'ADM';

export const fullName = p => `${p.first} ${p.last}`;
const admin = ctx => ({ AEDTM: ctx.date, UNAME: ctx.user });
const add = (ctx, t, pernr, begda, row, endda = END) => ctx.db.insert(t, { PERNR: pernr, BEGDA: begda, ENDDA: endda, SEQNR: '000', ...admin(ctx), ...row });
// Ends the record that is valid today and forever, the day before the new one starts.
// A change that reaches back before the last payroll: the next run calculates the past months again (PA0003-RRDAT).
const retro = (ctx, pernr, day) => { const a = ctx.db.select('PA0003', { PERNR: pernr }, { fields: ['ABRDT', 'RRDAT'] })[0]; if (a && day <= a.ABRDT && (a.RRDAT === '00000000' || day < a.RRDAT)) ctx.db.update('PA0003', { PERNR: pernr }, { RRDAT: day, ...admin(ctx) }); };
const cut = (ctx, t, w, day) => ctx.db.update(t, { ...w, ENDDA: END }, { ENDDA: day, ...admin(ctx) });

// ---------- Organisation ----------
export function relate(ctx, a, rel, b, begda, endda = END, prozt = 0) { // both directions, as SAP stores them
  const one = ([ot, id], sign, [st, sid]) => ctx.db.insert('HRP1001', { OTYPE: ot, OBJID: id, PLVAR, RSIGN: sign, RELAT: rel, ISTAT: '1', BEGDA: begda, ENDDA: endda, VARYF: st.padEnd(2) + String(sid).slice(0, 8), SEQNR: '000', INFTY: '1001', OTJID: ot.padEnd(2) + id, SUBTY: sign + rel, ...admin(ctx), SCLAS: st, SOBID: sid, PROZT: prozt });
  one(a, 'A', b); if (b[0] !== 'K') one(b, 'B', a);
}
export const object = (ctx, otype, id, short, text, begda, endda = END) => ctx.db.insert('HRP1000', { PLVAR, OTYPE: otype, OBJID: id, ISTAT: '1', BEGDA: begda, ENDDA: endda, LANGU: 'E', SEQNR: '000', OTJID: otype.padEnd(2) + id, INFTY: '1000', ...admin(ctx), SHORT: short.slice(0, 12), STEXT: text.slice(0, 40), MC_SHORT: short.slice(0, 12).toUpperCase(), MC_STEXT: text.slice(0, 40).toUpperCase(), MC_SEARK: `${short.slice(0, 11)} ${text.slice(0, 40)}`.toUpperCase().trimEnd() });
export function position(ctx, { orgeh, stell, title, kostl, head, begda, endda = END }) {
  const id = ctx.number('RP_PLAN', 'IN', { sub: '$$$$', len: 8 }); object(ctx, 'S', id, title.replace(/[^A-Z]/g, '') || title.slice(0, 8), title, begda, endda); ctx.db.insert('T528T', { SPRSL: 'E', OTYPE: 'S', PLANS: id, ENDDA: endda, BEGDA: begda, PLSTX: title.slice(0, 25) });
  relate(ctx, ['S', id], '003', ['O', orgeh], begda, endda); relate(ctx, ['C', stell], '007', ['S', id], begda, endda); if (head) relate(ctx, ['S', id], '012', ['O', orgeh], begda, endda); return id;
}
const hold = (ctx, plans, pernr, begda, endda = END) => relate(ctx, ['S', plans], '008', ['P', pernr], begda < GO ? GO : begda, endda, 100);
export function vacate(ctx, plans, pernr, day) { for (const [t, id, sobid] of [['S', plans, pernr], ['P', pernr, plans]]) ctx.db.update('HRP1001', { OTYPE: t, OBJID: id, RELAT: '008', SOBID: sobid, ENDDA: END }, { ENDDA: day, ...admin(ctx) }); }

// ---------- Employees ----------
const assignment = (p, x = {}) => ({ BUKRS: p.bukrs, WERKS: p.persa, PERSG: p.persg, PERSK: p.persk, VDSK1: p.persa, GSBER: '', ANSVH: contract(p.persk), BTRTL: p.btrtl, JUPER: p.bukrs, ABKRS: p.abkrs || (p.bukrs === '2000' ? 'RX' : 'RP'), KOSTL: p.kostl, ORGEH: p.orgeh, PLANS: p.plans || NO_POSITION, STELL: p.stell, SACHA: '001', SACHP: '001', SACHZ: '001', SNAME: `${p.last} ${p.first}`.toUpperCase().slice(0, 30), ENAME: fullName(p), OTYPE: 'S', KOKRS: '1000', ...x });
export const wages = (persk, basic) => { const hra = Math.round(basic * 0.4 / 10) * 10, conv = persk[0] === 'D' || persk[0] === 'M' ? 3200 : 1600, special = Math.round(basic * { W: 0.22, T: 0.1, S: 0.42, M: 0.62, D: 0.75 }[persk[0]] / 10) * 10; return [['1000', basic], ['1010', hra], ['1020', conv], ['1030', special]]; };
function basicPay(ctx, p, basic, begda, endda, level = levelOf(p.persk, basic, begda)) {
  const w = wages(p.persk, basic), total = w.reduce((s, x) => s + x[1], 0), row = {}; w.forEach(([l, b], i) => { row['LGA0' + (i + 1)] = l; row['BET0' + (i + 1)] = b; });
  add(ctx, 'PA0008', p.pernr, begda, { SUBTY: '0', TRFAR: '01', TRFGB: '01', TRFGR: p.persk, TRFST: pad(level, 2), IND01: isScaled(p.persk) && basic === scalePay(p.persk, level, begda) ? 'I' : '', WAERS: 'INR', ANCUR: 'INR', BSGRD: Math.round((p.hours || 48) / 48 * 100), DIVGV: r2((p.hours || 48) * 13 / 3), ANSAL: total * 12, ...row }, endda);
}
// State insurance covers a monthly pay up to ESI_LIMIT, as in the payroll: basic pay with allowances and recurring payments.
const insured = (ctx, pernr, basic, persk, day) => wages(persk, basic).reduce((s, x) => s + x[1], 0) + ctx.db.select('PA0014', { PERNR: pernr, BEGDA: { op: '<=', v: day }, ENDDA: { op: '>=', v: day } }, { fields: ['LGART', 'BETRG'] }).reduce((s, x) => s + (WAGE[x.LGART].kind === '+' && WAGE[x.LGART].more !== 'x' ? x.BETRG : 0), 0) <= ESI_LIMIT;
const bank = (ctx, p, b, begda, endda) => add(ctx, 'PA0009', p.pernr, begda, { SUBTY: '0', BNKSA: '0', ZLSCH: 'T', EMFTX: fullName(p).slice(0, 40), BKPLZ: p.pstlz, BKORT: p.city.slice(0, 25), BANKS: 'IN', BANKL: b.bankl, BANKN: b.bankn, WAERS: 'INR' }, endda);
/* Hiring: every infotype a new employee gets. p: { first, last, sex, birth, hire, dept data, persg, persk, plans, stell, basic, bank, address, married, user?, recurring: [[lgart, amount]], hours: a week, 48 if not given }
   raises: [{ day, basic, level, entered }] and moves: [{ until, ...old assignment }] are only given at setup, for the years before. when(day): who entered something on that day.
   The last change of a record is the day on which the next one closed it. */
export function hire(ctx, p, { raises = [], moves = [], when = () => ctx } = {}) {
  const pernr = p.pernr = ctx.number('RP_PREL', '01', { len: 8 }), from = p.hire < GO ? GO : p.hire; if (p.seat) p.plans = position(ctx, { ...p.seat, begda: from }); // a position of their own
  add(ctx, 'PA0000', pernr, p.hire, { MASSN: '01', MASSG: p.replaces ? '02' : '01', STAT1: '1', STAT2: '3', STAT3: '1' }, moves.length ? addDays(moves[0].until, 0) : END);
  let start = p.hire; for (const [i, m] of moves.entries()) { add(ctx, 'PA0001', pernr, start, assignment({ ...p, ...m }), m.until); hold(ctx, m.plans, pernr, start, m.until); start = addDays(m.until, 1); add(ctx, 'PA0000', pernr, start, { MASSN: '02', MASSG: '01', STAT1: '1', STAT2: '3', STAT3: '1' }, moves[i + 1]?.until || END); }
  add(ctx, 'PA0001', pernr, start, assignment(p)); if (p.plans && p.plans !== NO_POSITION) hold(ctx, p.plans, pernr, start);
  const more = personal(ctx, p, { towns: ['Satara', 'Sangli', 'Solapur', 'Nashik', 'Ahmednagar', 'Kolhapur', 'Baramati', 'Latur', 'Mumbai', 'Nagpur'], men: MEN, districts: ['Haveli', 'Mulshi', 'Khed', 'Maval'], ...p.around });
  add(ctx, 'PA0002', pernr, p.birth, { ...more.PA0002, NACHN: p.last, VORNA: p.first, ANRED: p.sex === 'M' ? '1' : '2', GESCH: p.sex === 'M' ? '1' : '2', GBDAT: p.birth, GBLND: 'IN', NATIO: 'IN', SPRSL: 'E', FAMST: p.married ? '1' : '0', ANZKD: p.kids || 0, KNZNM: '00', GBJHR: p.birth.slice(0, 4), GBMON: p.birth.slice(4, 6), GBTAG: p.birth.slice(6), NCHMC: p.last.toUpperCase().slice(0, 25), VNAMC: p.first.toUpperCase() });
  ctx.db.insert('PA0003', { PERNR: pernr, ENDDA: END, BEGDA: '18000101', SEQNR: '000', ...admin(ctx), PRDAT: '99991231', RRDAT: '', VIEKN: MOLGA, ABRDT: p.accounted || '' });
  add(ctx, 'PA0006', pernr, p.hire, { ...more.PA0006, SUBTY: '1', ANSSA: '1', STRAS: p.street, ORT01: p.city, PSTLZ: p.pstlz, LAND1: 'IN', STATE: p.state || '13', TELNR: p.phone });
  add(ctx, 'PA0007', pernr, from, { SCHKZ: p.persk[0] === 'W' || p.persk === 'TR' ? 'SHFT' : 'GENL', ZTERF: p.persk[0] === 'W' ? '1' : '9', ...(h => ({ EMPCT: Math.round(h / 48 * 100), MOSTD: r2(h * 13 / 3), WOSTD: h, ARBST: r2(h / 6), WKWDY: 6, JRSTD: h * 52 }))(p.hours || 48) });
  const steps = raises.length ? raises : [{ day: from, basic: p.basic, level: p.level }]; steps.forEach((x, i) => { const next = steps[i + 1], by = (next || (i ? x : 0)).entered; basicPay(by ? when(by) : ctx, p, x.basic, x.day, next ? addDays(next.day, -1) : END, x.level); });
  bank(ctx, p, p.bank, from); for (const [l, a] of p.recurring || []) add(ctx, 'PA0014', pernr, from, { SUBTY: l, LGART: l, BETRG: a, WAERS: 'INR' });
  for (const [i, f] of (p.family || []).entries()) { const since = f.birth > from ? f.birth : from; add(since > from ? when(since) : ctx, 'PA0021', pernr, since, { SUBTY: f.type, FAMSA: f.type, OBJPS: f.type === '2' ? pad(p.family.slice(0, i + 1).filter(x => x.type === '2').length, 2) : '', FANAM: f.last, FAVOR: f.first, FASEX: f.sex === 'M' ? '1' : '2', FGBDT: f.birth, FGBLD: 'IN', FANAT: 'IN' }); }
  if (p.school) add(ctx, 'PA0022', pernr, p.school.from, { SUBTY: p.school.type, SLART: p.school.type, INSTI: p.school.name, SLAND: 'IN', ANZKL: p.school.years, ANZEH: '013' }, p.school.to);
  // Tax number, provident fund, and state insurance as long as the monthly pay is within its limit. Some numbers were never entered.
  if (p.ids.pan) add(ctx, 'PA0185', pernr, from, { SUBTY: '02', ICTYP: '02', ICNUM: p.ids.pan }); add(ctx, 'PA0587', pernr, from, { EEPFN: p.ids.pf, EEPNN: p.ids.pf });
  if (insured(ctx, pernr, steps[0].basic, p.persk, from)) { const i = steps.findIndex(x => !insured(ctx, pernr, x.basic, p.persk, x.day)), by = steps[i]?.entered; add(by ? when(by) : ctx, 'PA0588', pernr, from, { SUBTY: '0001', SCHTY: '0001', ESINO: p.ids.esi, TICNO: p.ids.esi ? '' : p.ids.tic }, i < 0 ? END : addDays(steps[i].day, -1)); }
  add(ctx, 'PA0041', pernr, from, { SUBTY: '', DAR01: '01', DAT01: p.hire }); add(ctx, 'PA0016', pernr, from, { SUBTY: '01', CTTYP: p.persk === 'TR' ? '02' : '01', PRBZT: 6, PRBEH: '012', ...(p.persk === 'TR' && { CTEDT: addDays(from, 364) }) });
  if (p.user) add(ctx, 'PA0105', pernr, p.userFrom || from, { SUBTY: '0001', USRTY: '0001', USRID: p.user }); if (p.email) add(ctx, 'PA0105', pernr, from, { SUBTY: '0010', USRTY: '0010', USRID_LONG: p.email });
  return pernr;
}
const current = (ctx, t, pernr) => ctx.db.one(t, { PERNR: pernr, ENDDA: END }) || ctx.error('PG', '009', `No data stored for Infotype ${t.slice(2)} in the selected period`);
// Leaving. date is the first day without employment. It may lie in the past, when the papers come late.
export function leave(ctx, p) {
  const a = current(ctx, 'PA0000', p.pernr), o = current(ctx, 'PA0001', p.pernr); if (a.STAT2 === '0') ctx.error('PG', '474', `The employee left on ${a.BEGDA}`); if (p.date <= a.BEGDA) ctx.error('PG', '220', `Start date before initial entry date (${a.BEGDA})`); const last = addDays(p.date, -1);
  cut(ctx, 'PA0000', { PERNR: p.pernr }, last); add(ctx, 'PA0000', p.pernr, p.date, { MASSN: '10', MASSG: p.reason || '01', STAT1: a.STAT1, STAT2: '0', STAT3: '0' });
  const { MANDT, PERNR, BEGDA, ENDDA, AEDTM, UNAME, ...rest } = o; if (o.BEGDA < p.date) { cut(ctx, 'PA0001', { PERNR: p.pernr }, last); add(ctx, 'PA0001', p.pernr, p.date, { ...rest, PLANS: NO_POSITION }); }
  if (o.PLANS !== NO_POSITION) vacate(ctx, o.PLANS, p.pernr, last); ctx.db.update('PA0014', { PERNR: p.pernr, ENDDA: END }, { ENDDA: last, ...admin(ctx) }); return { pernr: p.pernr };
}
export function reenter(ctx, p) {
  const o = current(ctx, 'PA0001', p.pernr), before = addDays(p.date, -1); if (current(ctx, 'PA0000', p.pernr).STAT2 !== '0') ctx.error('PG', '002', 'Person already hired');
  cut(ctx, 'PA0000', { PERNR: p.pernr }, before); add(ctx, 'PA0000', p.pernr, p.date, { MASSN: '12', MASSG: '01', STAT1: '1', STAT2: '3', STAT3: '1' }); const { MANDT, PERNR, BEGDA, ENDDA, AEDTM, UNAME, ...rest } = o; cut(ctx, 'PA0001', { PERNR: p.pernr }, before); add(ctx, 'PA0001', p.pernr, p.date, { ...rest, PLANS: p.plans }); hold(ctx, p.plans, p.pernr, p.date); return { pernr: p.pernr };
}
// Organisational change. Without a position the person stays on SAP's default position 99999999.
export function move(ctx, p) { // seat: a new position is made for the person
  if (p.seat) p.plans = position(ctx, { ...p.seat, begda: p.date });
  const o = current(ctx, 'PA0001', p.pernr), before = addDays(p.date, -1), { MANDT, PERNR, BEGDA, ENDDA, AEDTM, UNAME, ...rest } = o; if (o.BEGDA >= p.date) ctx.error('PG', '220', `Start date before initial entry date (${o.BEGDA})`);
  cut(ctx, 'PA0000', { PERNR: p.pernr }, before); add(ctx, 'PA0000', p.pernr, p.date, { MASSN: '02', MASSG: '01', STAT1: '1', STAT2: '3', STAT3: '1' }); if (o.PLANS !== NO_POSITION) vacate(ctx, o.PLANS, p.pernr, before);
  cut(ctx, 'PA0001', { PERNR: p.pernr }, before); add(ctx, 'PA0001', p.pernr, p.date, { ...rest, PLANS: p.plans || NO_POSITION, ...(p.orgeh && { ORGEH: p.orgeh }), ...(p.kostl && { KOSTL: p.kostl }), ...(p.stell && { STELL: p.stell }), ...(p.btrtl && { BTRTL: p.btrtl, WERKS: p.persa, VDSK1: p.persa }) }); if (p.plans) hold(ctx, p.plans, p.pernr, p.date); return { pernr: p.pernr, plans: p.plans };
}
const PA40 = (ctx, p) => { const f = { '01': x => ({ pernr: hire(ctx, x.person) }), '02': x => move(ctx, x), 10: x => leave(ctx, x), 12: x => reenter(ctx, x) }[p.massn] || ctx.error('PG', '311', `Action type ${p.massn} not available`); return f(p); };
// What the company or the employee pays for a loan. way: 0100 paid out by the bank, 0250 taken from the pay, 0300 the rest of an older loan
function loanPayment(ctx, p) {
  const l = ctx.db.select('PA0045', { PERNR: p.pernr, EXTDL: p.number }, { limit: 1 })[0] || ctx.error('PG', '301', `No entry in table PA0045 for ${p.number}`);
  add(ctx, 'PA0078', p.pernr, p.begda, { SUBTY: p.way, ZAHLA: p.way, DLART: l.DLART, OBJID: l.OBJPS, BETRG: r2(p.amount), BTRCU: 'INR', ZAHLD: p.begda }, p.begda);
}
// PA30 { pernr, infty, ... }: 0006 address, 0008 basic pay, 0009 bank, 0014 recurring and 0015 single payment, 0031 other personnel numbers of the same person, 0045 loan, 0078 loan payment, 0105 communication
function PA30(ctx, p) {
  const before = p.begda && addDays(p.begda, -1), db = ctx.db, o = current(ctx, 'PA0001', p.pernr), who = { pernr: p.pernr, persk: o.PERSK };
  if (p.infty === '0008') { const old = current(ctx, 'PA0008', p.pernr); if (old.BEGDA >= p.begda) ctx.error('RP', '154', 'Date is before the start date of the data record'); cut(ctx, 'PA0008', { PERNR: p.pernr }, before); const basic = p.basic ?? db.query(`SELECT "BETRG" b FROM "T510" WHERE "MANDT"=? AND "MOLGA"=? AND "TRFGR"=? AND "TRFST"=? AND "BEGDA"<=? AND "ENDDA">=?`, db.mandt, MOLGA, o.PERSK, pad(p.level, 2), p.begda, p.begda)[0]?.b; if (!basic) ctx.error('PG', '301', `No entry in table T510 for ${o.PERSK} ${p.level}`); basicPay(ctx, who, basic, p.begda, END, p.level); if (!insured(ctx, p.pernr, basic, o.PERSK, p.begda)) cut(ctx, 'PA0588', { PERNR: p.pernr, SUBTY: '0001' }, before); retro(ctx, p.pernr, p.begda); if (p.action && current(ctx, 'PA0000', p.pernr).BEGDA < p.begda) { cut(ctx, 'PA0000', { PERNR: p.pernr }, before); add(ctx, 'PA0000', p.pernr, p.begda, { MASSN: '03', MASSG: '01', STAT1: '1', STAT2: '3', STAT3: '1' }); } }
  else if (p.infty === '0009') { const { MANDT, PERNR, BEGDA, ENDDA, AEDTM, UNAME, ...x } = current(ctx, 'PA0009', p.pernr); cut(ctx, 'PA0009', { PERNR: p.pernr }, before); add(ctx, 'PA0009', p.pernr, p.begda, { ...x, BANKL: p.bankl, BANKN: p.bankn }); }
  else if (p.infty === '0006') { const { MANDT, PERNR, BEGDA, ENDDA, AEDTM, UNAME, ...x } = current(ctx, 'PA0006', p.pernr); cut(ctx, 'PA0006', { PERNR: p.pernr }, before); add(ctx, 'PA0006', p.pernr, p.begda, { ...x, STRAS: p.street, ORT02: '', ENTKM: 0 }); }
  else if (p.infty === '0014') { if (db.count('PA0014', { PERNR: p.pernr, SUBTY: p.lgart, ENDDA: END })) cut(ctx, 'PA0014', { PERNR: p.pernr, SUBTY: p.lgart }, before); add(ctx, 'PA0014', p.pernr, p.begda, { SUBTY: p.lgart, LGART: p.lgart, BETRG: p.amount, WAERS: 'INR' }); }
  else if (p.infty === '0015') add(ctx, 'PA0015', p.pernr, p.begda, { SUBTY: p.lgart, LGART: p.lgart, BETRG: r2(p.amount), WAERS: 'INR', ANZHL: p.number || 0, ZEINH: p.number ? '010' : '' }, p.begda);
  else if (p.infty === '0031') add(ctx, 'PA0031', p.pernr, p.begda, { SUBTY: '', RFP01: p.other });
  // A loan is paid back in equal instalments from the month of tilbg on. Without instalments: the loan ends here, on the day before begda.
  else if (p.infty === '0045') { if (!p.amount) ctx.db.update('PA0045', { PERNR: p.pernr, EXTDL: p.number, ENDDA: END }, { ENDDA: before, ...admin(ctx) }); else add(ctx, 'PA0045', p.pernr, p.begda, { SUBTY: p.type, DLART: p.type, EXTDL: p.number, OBJPS: db.select('PA0045', { PERNR: p.pernr, EXTDL: p.number }, { fields: ['OBJPS'], limit: 1 })[0]?.OBJPS || pad(db.count('PA0045', { PERNR: p.pernr, SUBTY: p.type }) + 1, 2), DATBW: p.approved || p.begda, DARBT: p.amount, DBTCU: 'INR', DKOND: p.terms || '', TILBG: p.start, TILBT: p.instalment, TILCU: 'INR', DLEND: p.end }); if (p.paid) loanPayment(ctx, { ...p, begda: p.paid, way: p.way || '0100' }); }
  else if (p.infty === '0078') loanPayment(ctx, p); // in SAP a tab of infotype 45, kept in PA0078
  else if (p.infty === '0105' && p.end) cut(ctx, 'PA0105', { PERNR: p.pernr, SUBTY: '0001' }, before);
  else if (p.infty === '0105') { if (db.count('PA0105', { PERNR: p.pernr, SUBTY: '0001', ENDDA: END })) cut(ctx, 'PA0105', { PERNR: p.pernr, SUBTY: '0001' }, before); add(ctx, 'PA0105', p.pernr, p.begda, { SUBTY: '0001', USRTY: '0001', USRID: p.user }); } // the SAP user of an employee
  else ctx.error('PG', '329', `Infotype ${p.infty} not supported`); return { pernr: p.pernr };
}

// ---------- Time ----------
export const UNPAID = '02'; // valuation rule (T554S-ABKLA) of absences without pay
// PA61 { list: [{ pernr, awart, begda, endda, days }] }: absences, taken off the quota of the year. More than the quota is refused.
export function PA61(ctx, { list }) {
  const { db } = ctx, out = []; for (const a of list) {
    if (db.query(`SELECT 1 FROM "PA2001" WHERE "MANDT"=? AND "PERNR"=? AND "BEGDA"<=? AND "ENDDA">=? LIMIT 1`, db.mandt, a.pernr, a.endda, a.begda).length) continue; // SAP refuses a second absence on the same day
    const type = db.one('T554S', { MOABW: MOLGA, SUBTY: a.awart }) || ctx.error('HRTIM00REC', '075', `Absence type ${a.awart} for grouping ${MOLGA} not found on ${a.begda}`), k = type.KTART.trim();
    add(ctx, 'PA2001', a.pernr, a.begda, { SUBTY: a.awart, AWART: a.awart, ABWTG: a.days, ABRTG: a.days, KALTG: daysBetween(a.begda, a.endda) + 1, STDAZ: a.days * 8, ABRST: a.days * 8, ALLDF: 'X' }, a.endda);
    if (k && k !== '00') { const w = { PERNR: a.pernr, SUBTY: k, BEGDA: { op: '<=', v: a.begda }, ENDDA: { op: '>=', v: a.begda } }, q = db.select('PA2006', w, { fields: ['ANZHL', 'KVERB'], limit: 1 })[0]; if (type.ENDCK && !(q && q.ANZHL - q.KVERB >= a.days)) ctx.error('HRTIM00REC', '014', `Not enough quota ${k} for attendance/absence ${a.awart} on ${a.begda} for personnel no. ${a.pernr}`); if (q) db.update('PA2006', w, { KVERB: r2(q.KVERB + a.days) }); }
    if (type.ABKLA === UNPAID) retro(ctx, a.pernr, a.begda); out.push(a);
  } return { booked: out.length };
}
export function PT_QTA00(ctx, { year, pernr }) { // leave quotas of a calendar year
  let n = 0; const { db } = ctx; let nr = +(db.query(`SELECT MAX("QUONR") m FROM "PA2006"`)[0].m || 0);
  for (const e of db.query(`SELECT "PERNR" p, "BEGDA" b FROM "PA0000" WHERE "MANDT"=? AND "ENDDA"='99991231' AND "STAT2"='3'${pernr ? ' AND "PERNR"=?' : ''} ORDER BY 1`, db.mandt, ...(pernr ? [pernr] : []))) { if (db.count('PA2006', { PERNR: e.p, BEGDA: year + '0101' })) continue; const share = pernr && e.b > year + '0101' ? (13 - +e.b.slice(4, 6)) / 12 : 1; for (const [k, d] of [['10', 15], ['20', 7], ['30', 7]]) { add(ctx, 'PA2006', e.p, year + '0101', { SUBTY: k, KTART: k, ANZHL: Math.round(d * share), KVERB: 0, QUONR: ++nr, DESTA: year + '0101', DEEND: year + '1231' }, year + '1231'); n++; } }
  return { quotas: n };
}
// CAT2 { list: [{ pernr, day, hours, aufnr? }] }: overtime on the time sheet, approved by the supervisor.
export function CAT2(ctx, { list, approver }) {
  const { db } = ctx; let n = +(db.query(`SELECT MAX("COUNTER") m FROM "CATSDB"`)[0].m || 0);
  for (const t of list) { const o = db.select('PA0001', { PERNR: t.pernr, BEGDA: { op: '<=', v: t.day }, ENDDA: { op: '>=', v: t.day } }, { fields: ['KOSTL', 'WERKS', 'BUKRS'], limit: 1 })[0]; db.insert('CATSDB', { COUNTER: pad(++n, 12), PERNR: t.pernr, WORKDATE: t.day, SKOSTL: o.KOSTL, AWART: '0801', LGART: '2000', KOKRS: '1000', BUKRS: o.BUKRS, WERKS: '', MEINH: 'STD', UNIT: 'STD', CATSHOURS: t.hours, ERSDA: ctx.date, ERSTM: ctx.time, ERNAM: ctx.user, LAEDA: ctx.date, LAETM: ctx.time, AENAM: ctx.user, APNAM: approver, APDAT: ctx.date, STATUS: '30' }); }
  return { entries: list.length };
}
export const handlers = { PA40, PA30, PA61, PT_QTA00, CAT2 };

// ---------- Invented people ----------
export function inventor(sys, c) {
  const r = sys.rng.fork('people'), seen = new Set(), banks = sys.db.select('BNKA', { BANKS: 'IN' }, { order: 'BANKL', fields: ['BANKL'] }).map(b => b.BANKL).filter(b => /\d/.test(b)), used = new Set(), slug = c.name.toLowerCase().replace(/[^a-z]/g, '');
  const account = () => { let bankn; do bankn = String(r.int(1, 9)) + pad(r.int(0, 99999999), 8) + pad(r.int(0, 9999), r.pick([2, 4, 5]) > 2 ? 4 : 5); while (used.has(bankn)); used.add(bankn); return { bankl: r.pick(banks), bankn }; };
  const kin = sys.rng.fork('family'), years = (d, n) => String(+d.slice(0, 4) + n) + (d.slice(4) === '0229' ? '0228' : d.slice(4)), eve = addDays(c.start, -1);
  // Wife or husband, children and parents who live with them. Nobody is born after today.
  const family = p => {
    const today = p.hire > eve ? p.hire : eve, out = [], first = sex => kin.pick(sex === 'M' ? MEN : WOMEN); if (p.married) { const sex = p.sex === 'M' ? 'F' : 'M'; out.push({ type: '1', first: first(sex), last: p.last, sex, birth: addDays(p.birth, kin.int(-1500, 1500)) }); }
    if (p.married) for (let i = kin.weighted([[0, 2], [1, 4], [2, 5], [3, 1]]), d = years(p.birth, kin.int(23, 30)); i > 0; i--) { if (d > today) break; const sex = kin.chance(0.5) ? 'M' : 'F'; out.push({ type: '2', first: first(sex), last: p.last, sex, birth: d }); d = addDays(d, kin.int(500, 1700)); }
    for (const [type, sex, k] of [['11', 'M', 0.35], ['12', 'F', 0.5]]) if (kin.chance(k)) out.push({ type, first: first(sex), last: p.last, sex, birth: addDays(years(p.birth, -kin.int(21, 32)), kin.int(0, 300)) }); return out;
  };
  const school = p => { const [type, name, n, end] = { W1: ['20', 'Industrial Training Institute', 2, 18], W2: ['10', 'Secondary school', 10, 16], TR: ['20', 'Industrial Training Institute', 2, 18], S1: ['30', 'Polytechnic', 3, 19], S2: ['40', 'University', 4, 22], M1: ['40', 'University', 4, 22], D1: ['50', 'Institute of management', 2, 24] }[p.persk] || ['10', 'Secondary school', 10, 16], y = +p.birth.slice(0, 4) + end; return { type, name, years: n, from: `${y - n}0601`, to: `${y}0430` }; };
  // Numbers of the authorities, all invented: PAN, provident fund, state insurance. A few are missing, a new insured person has only the temporary certificate.
  const idr = sys.rng.fork('identity'), abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split(''), letter = () => idr.pick(abc), given = new Set(), once = f => { let v; do v = f(); while (given.has(v)); given.add(v); return v; }, office = { 1000: `MH/PU/${idr.int(20000, 89999)}/`, 2000: `MH/BA/${idr.int(20000, 89999)}/` }, member = { 1000: 100, 2000: 100 };
  const identity = p => { const pan = once(() => letter() + letter() + letter() + 'P' + p.last[0] + pad(idr.int(1, 9999), 4) + letter()), pf = office[p.bukrs] + (member[p.bukrs] += idr.int(1, 3)), esi = once(() => '33' + pad(idr.int(1, 99999999), 8)), tic = once(() => 'T' + pad(idr.int(1, 9999999), 7)); return { pan: idr.chance(/^(W2|TR)/.test(p.persk) ? 0.06 : 0.02) ? '' : pan, pf: idr.chance(0.02) ? '' : pf, esi: idr.chance(0.04) ? '' : esi, tic }; };
  const person = (o = {}) => {
    const sex = o.sex || (r.chance(o.persk?.[0] === 'W' ? 0.06 : 0.27) ? 'F' : 'M'); let first, last; do { first = r.pick(sex === 'M' ? MEN : WOMEN); last = r.pick(LAST); } while (seen.has(first + last)); seen.add(first + last);
    const age = r.int(o.persk === 'TR' ? 18 : 20, o.persk?.[0] === 'M' || o.persk?.[0] === 'D' ? 34 : 31), birth = addDays(`${Math.max(1969, +o.hire.slice(0, 4) - age)}0101`, r.int(0, 364)), married = r.chance(0.7), city = o.bukrs === '2000' ? 'Mumbai' : c.town;
    const p = { sex, first, last, birth, married, street: `Flat ${r.int(1, 48)}, ${r.pick(['Sai', 'Ganesh', 'Shanti', 'Green', 'Lotus', 'Sunrise', 'Krishna', 'Rose'])} ${r.pick(['Nagar', 'Park', 'Residency', 'Heights', 'Society', 'Colony'])}`, city, pstlz: String(o.bukrs === '2000' ? 400000 + r.int(1, 104) : 411000 + r.int(1, 62)), phone: r.chance(0.75) ? '55500' + pad(r.int(0, 99999), 5) : (city === 'Mumbai' ? '022' : c.town === 'Pune' ? '020' : '0' + r.int(24, 48) * 10) + '-5550' + pad(r.int(0, 9999), 4), bank: account(), ...o }; if (!p.family) { p.family = family(p); p.kids = p.family.filter(f => f.type === '2').length; } p.school ||= school(p); p.ids ||= identity(p);
    if (!/^[WT]/.test(p.persk)) p.email = `${p.first}.${p.last}@${slug}.example`.toLowerCase(); return p;
  };
  return { person, account, r };
}

const monday = d => addDays(d, { 0: 1, 6: 2 }[weekday(d)] || 0);
export function master(sys, c) {
  const { db } = sys, inv = inventor(sys, c), { r } = inv, officers = db.select('USR02', { CLASS: 'HR' }, { order: 'BNAME' }), who = d => officers.find(u => u.ERDAT <= d && sys.users.by.hradmin?.includes(u.BNAME))?.BNAME || 'BATCHUSER', number = ctxNumber(sys), eve = addDays(c.start, -1);
  const at = d => { const day = d < '20140320' ? '20140320' : d > eve ? eve : d; return { sys, db, tcode: 'PA40', user: who(day), date: day, time: '120000', number, error: (a, b, t) => { throw new Error(a + b + ' ' + t); } }; }, go = at(GO);
  // Departments, jobs
  const depts = {}, jobs = new Map(), newId = () => number('RP_PLAN', 'IN', { sub: '$$$$', len: 8 });
  const job = title => { if (!jobs.has(title)) { const id = newId(); jobs.set(title, id); object(go, 'C', id, title.replace(/[^A-Z]/g, ''), title, GO); db.insert('T513', { STELL: id, ENDDA: END, BEGDA: GO }); db.insert('T513S', { SPRSL: 'E', STELL: id, ENDDA: END, BEGDA: GO, STLTX: title.slice(0, 25) }); } return jobs.get(title); };
  const fine = !!sys.master.controlling?.centres, units = fine ? lines(UNITS) : [], split = units.filter(u => u[3]).map(([key, up, like, name, kostl]) => { const [, , bukrs, persa, btrtl] = lines(DEPTS).find(x => x[0] === like); return [key, up, bukrs, persa, btrtl, name, kostl, 0, '', '', true]; });
  for (const [key, up, bukrs, persa, btrtl, name, centre, heads, manager, list, part] of [...lines(DEPTS), ...split]) {
    const kostl = (fine && OWN[key]) || centre, orgeh = newId(), d = depts[key] = { part, key, bukrs, persa, btrtl, name, kostl: pad(kostl, 10), orgeh, heads: +heads, manager: manager.split(':'), jobs: list.split(',').map(x => x.split(':')) };
    object(go, 'O', orgeh, key, name, GO); db.insert('T527X', { SPRSL: 'E', ORGEH: orgeh, ENDDA: END, BEGDA: GO, ORGTX: name.slice(0, 25) }); db.insert('HRP1008', { PLVAR, OTYPE: 'O', OBJID: orgeh, ISTAT: '1', BEGDA: GO, ENDDA: END, SEQNR: '000', INFTY: '1008', OTJID: 'O ' + orgeh, ...admin(go), BUKRS: bukrs, PERSA: persa, BTRTL: btrtl, KOKRS: '1000' }); if (up) relate(go, ['O', orgeh], '002', ['O', depts[up].orgeh], GO); relate(go, ['O', orgeh], '011', ['K', d.kostl + '1000'], GO);
  }
  // SAP users become employees of the right department. Those whose user is no longer used have left, or moved to other work.
  const seats = Object.fromEntries(Object.keys(depts).map(k => [k, []])), idle = [], plantOf = new Map(Object.entries(sys.users.warehouse || {}).flatMap(([w, us]) => us.map(u => [u, w])).concat(Object.entries(sys.users.requestersByPlant || {}).flatMap(([w, us]) => us.map(u => [u, w]))));
  const cards = new Map(); // also of those who will join later
  for (const u of db.query(`SELECT u."BNAME" id, u."ERDAT" created, u."TRDAT" last, a."NAME_FIRST" f, a."NAME_LAST" l, a."PROFESSION" job, s."ADDRNUMBER" adr FROM "USR02" u JOIN "USR21" s ON s."BNAME"=u."BNAME" JOIN "ADRP" a ON a."PERSNUMBER"=s."PERSNUMBER" WHERE u."USTYP"='A' AND a."NAME_FIRST"<>'' ORDER BY u."ERDAT", u."BNAME"`)) { cards.set(u.id, u); if (u.created >= c.start) continue; const k = deptOf(u, plantOf.get(u.id)); (u.last < c.start ? idle : seats[k]).push({ ...u, dept: k }); }
  const staff = [], vacant = [], grow = r.fork('careers');
  // Pay in the past, from the first day to the last. Workers follow the scale and move up a level now and then, staff get a rise of their own each July. Each rise is entered around its date.
  const raises = (persk, from, last, top) => {
    const out = [], entered = d => addDays(d, grow.int(-14, 9)); let { basic, level } = top; for (let y = +last.slice(0, 4); y >= 2014; y--) {
      const day = y + '0701'; if (day > last) continue; if (day <= addDays(from, 90)) break; if (isScaled(persk)) { out.unshift({ day, basic: scalePay(persk, level, day), level, entered: entered(day) }); if (level > 1 && grow.chance(0.27)) level--; }
      else { const pct = merit(grow); if (!pct) continue; out.unshift({ day, basic, entered: entered(day) }); basic = Math.round(basic / (1 + pct / 100) / 10) * 10; }
    } out.unshift({ day: from, basic: isScaled(persk) ? scalePay(persk, level, from) : basic, level: isScaled(persk) ? level : undefined }); return out;
  };
  const employ = (dept, title, persk, plans, hireDay, { user, last, of = dept } = {}) => {
    const d = depts[dept], persg = persk === 'TR' ? '3' : '1', from = hireDay < GO ? GO : hireDay, end = last || eve, scaled = isScaled(persk), level = scaled ? Math.min(levels(persk), 1 + Math.floor(daysBetween(from, end) / 365 * (0.15 + grow.next() * 0.35) + grow.next())) : undefined, [lo, hi] = PAY[persk] || [], basic = scaled ? scalePay(persk, level, end) : Math.round((lo + (hi - lo) * grow.next()) / 10) * 10, fix = user && { first: user.f, last: user.l, sex: /(a|i)$/.test(user.f) && !/^(Shri|Hari)/.test(user.f) ? 'F' : 'M', user: user.id, userFrom: user.created < GO ? GO : user.created };
    const p = inv.person({ hire: hireDay, bukrs: d.bukrs, persa: d.persa, btrtl: d.btrtl, kostl: d.kostl, orgeh: d.orgeh, dept, title, persk, persg, stell: job(title), plans, basic, level, accounted: last ? '' : eve, ...fix }); if (user) p.email = `${user.f}.${user.l}@${p.email?.split('@')[1] || c.name.toLowerCase().replace(/[^a-z]/g, '') + '.example'}`.toLowerCase();
    p.recurring = [...(persk === 'W1' && grow.chance(0.25) ? [['1100', grow.int(5, 18) * 100]] : []), ...(/^[WT]/.test(persk) && grow.chance(0.6) ? [['4000', 450]] : [])];
    const steps = raises(persk, from, end, p), moves = []; if (!last && !user && hireDay < '20220101' && grow.chance(0.13)) { // came from another department; the old position no longer exists
      const od = depts[grow.pick(Object.keys(depts).filter(k => k !== of && !depts[k].part && depts[k].bukrs === d.bukrs && k !== 'MD'))], until = addDays('20140801', grow.int(0, 3500)); if (until > addDays(hireDay, 200) && until < '20240901') { const t = grow.pick(od.jobs)[0], sid = position(go, { orgeh: od.orgeh, stell: job(t), title: t, begda: GO, endda: until }); moves.push({ until, orgeh: od.orgeh, kostl: od.kostl, persa: od.persa, btrtl: od.btrtl, stell: job(t), plans: sid }); } }
    hire(at(hireDay), p, { raises: steps, moves, when: d => at(monday(d)) }); if (last) leave(at(addDays(last, r.int(-6, 4))), { pernr: p.pernr, date: addDays(last, 1), reason: r.weighted([['01', 6], ['02', 2], ['03', 1]]) }); else staff.push(p); return p;
  };
  // Every position has a chain of holders since the start of the system. Numbers are given in the order of hiring, as far as the first holders go.
  const plan = []; for (const [key, d] of Object.entries(depts)) for (let i = 0; i < d.heads; i++) { const [title, persk] = i ? r.weighted(d.jobs.map(([t, k, w]) => [[t, k], +w])) : d.manager; plan.push({ key, d, title, persk, head: !i, first: noSunday(r.chance(0.62) ? addDays('19980101', r.int(0, 5900)) : addDays('20140501', r.int(0, 3650))) }); }
  const seatFor = u => plan.find(x => !x.user && x.key === u.dept && (/director|plant head/i.test(u.job) ? x.head : !x.head && x.persk === 'S2')) || plan.find(x => !x.user && x.key === u.dept && !x.head && x.persk[0] === 'S') || plan.find(x => !x.user && !x.head && x.key === u.dept) || plan.find(x => !x.user && !x.head && x.persk[0] === 'S');
  for (const u of Object.values(seats).flat()) { const x = seatFor(u); x.user = u; x.first = noSunday(addDays(u.created, -r.int(20, 900))); }
  for (const u of idle) { const x = seatFor(u); x.user = u; x.first = noSunday(addDays(u.created, -r.int(20, 400))); x.moved = r.chance(0.35); x.gone = !x.moved; }
  // Positions that belong to a unit with its own cost centre. People and pay stay the same, those with a SAP user stay where they are.
  for (const [key, , , , , list] of units) list.split(',').forEach((t, i) => { const [from, persk, n, title] = t.split(':'); plan.filter(x => x.key === from && x.persk === persk && !x.head && !x.user && !x.of).slice(-n).forEach((x, j) => Object.assign(x, { key, d: depts[key], title, of: from, leads: !i && !j && depts[key].part })); });
  for (const x of plan.toSorted((a, b) => a.first < b.first ? -1 : a.first > b.first ? 1 : 0)) {
    const begda = x.first < GO ? GO : x.first, id = position(at(begda), { orgeh: x.d.orgeh, stell: job(x.title), title: x.title, head: x.head || x.leads, begda }); let from = x.first, user = x.user;
    for (;;) {
      const early = from < GO ? GO : from, out = user ? (x.gone ? addDays(user.last, r.int(0, 6)) : null) : r.chance(0.36) ? addDays(early, r.int(150, 2600)) : null, last = out && out < addDays(c.start, -20) ? out : null; if (last && last <= from) break;
      employ(x.key, x.title, x.persk, id, from, { user, last, of: x.of }); if (!last) break; user = null; x.gone = false; from = noSunday(addDays(last, r.int(12, 140))); if (from > addDays(c.start, -40)) { vacant.push({ plans: id, dept: x.key, title: x.title, persk: x.persk }); break; }
    }
  }
  for (let i = 0; i < 9; i++) { const x = r.pick(plan.filter(p => !p.head)); vacant.push({ plans: position(at('20240601'), { orgeh: x.d.orgeh, stell: job(x.title), title: x.title, begda: '20240601' }), dept: x.key, title: x.title, persk: x.persk }); }
  odd(sys, c, { r: r.fork('special'), staff, depts, at, inv, vacant });
  // Leave quotas and absences of the running calendar year
  PT_QTA00(at('20240102'), { year: '2024' });
  // Who was away on which day, for everybody who plans work: maintenance and others.
  const away = new Map(), isAway = (pernr, day) => away.get(pernr)?.has(day) || false, mark = (pernr, from, to) => { let l = away.get(pernr); if (!l) away.set(pernr, l = new Set()); for (let d = from; d <= to; d = addDays(d, 1)) l.add(d); };
  for (const p of staff) {
    const used = {}; for (let i = r.int(1, 5), d = p.hire > '20240101' ? p.hire : '20240103'; i > 0; i--) {
      d = noSunday(addDays(d, r.int(8, 80))); const days = r.weighted([[1, 5], [2, 4], [3, 2], [5, 1]]), end = addDays(d, days - 1), awart = r.weighted([['0100', 5], ['0110', 3], ['0200', 3]]), day = awart === '0200' ? addDays(end, r.int(1, 3)) : addDays(d, -r.int(1, awart === '0100' ? 20 : 2)); if (day > eve || end > eve) break;
      if ((used[awart] = (used[awart] || 0) + days) > (awart === '0100' ? 15 : 7)) continue; PA61(at(day < p.hire ? p.hire : day), { list: [{ pernr: p.pernr, awart, begda: d, endda: end, days }] }); mark(p.pernr, d, end); d = end;
    }
  }
  // Is the person behind a SAP user not at work on a day: has left, is not hired yet, or is away the whole day? keepers: users that go on for some weeks after the person has left.
  const joining = new Map((sys.staff?.plan || []).map(x => [x.joiner.id, x.joiner.created])), of = new Map(); let known = 0;
  const gone = (user, day) => { for (; known < staff.length; known++) if (staff[known].user) of.set(staff[known].user, staff[known]); const p = of.get(user); return p ? p.hire > day || !!(p.left && day >= p.left) || isAway(p.pernr, day) : joining.has(user) && day < joining.get(user); };
  return { staff, depts, vacant, inv, job, away, isAway, mark, cards, gone, keepers: new Set() };
}
// People who left and came back, shared bank accounts, employees that hang on no position.
function odd(sys, c, { r, staff, depts, at, inv, vacant }) {
  const { db } = sys, free = r.shuffle(staff.filter(p => !p.user && p.hire < '20220101' && /^[WS]/.test(p.persk))), take = () => free.pop();
  for (let i = r.int(4, 8); i > 0; i--) { const p = take(), o = db.one('PA0001', { PERNR: p.pernr, ENDDA: END }), from = o.BEGDA < GO ? GO : o.BEGDA, last = addDays(from, r.int(200, 500)), back = addDays(last, r.int(90, 400)); if (back > '20241001') continue; leave(at(last), { pernr: p.pernr, date: addDays(last, 1), reason: '01' }); reenter(at(back), { pernr: p.pernr, date: back, plans: p.plans }); }
  const share = (a, b) => db.update('PA0009', { PERNR: b.pernr, ENDDA: END }, { BANKL: a.bank.bankl, BANKN: a.bank.bankn }); for (let i = r.int(3, 5); i > 0; i--) { const a = take(), b = take(); b.bank = a.bank; share(a, b); b.shared = a.shared = true; }
  // The same person hired again under a new number, with the old bank account
  for (let i = r.int(1, 2); i > 0; i--) { const p = take(), last = addDays('20230301', r.int(0, 200)); if (db.one('PA0001', { PERNR: p.pernr, ENDDA: END }).BEGDA >= last) continue; leave(at(last), { pernr: p.pernr, date: addDays(last, 1), reason: '01' }); const { pernr, user, ...x } = p, again = { ...x, hire: addDays(last, r.int(60, 250)), recurring: [] }; hire(at(again.hire), again); staff.splice(staff.indexOf(p), 1, again); }
  for (let i = r.int(13, 15); i > 0; i--) { const p = take(), d = addDays('20240801', r.int(0, 100)); if (db.one('PA0001', { PERNR: p.pernr, ENDDA: END }).BEGDA >= d) continue; vacant.push({ plans: p.plans, dept: p.dept, title: p.title, persk: p.persk }); move(at(d), { pernr: p.pernr, date: d }); p.plans = ''; }
}
