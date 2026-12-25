// The employees of the new plants: organisation, hiring with pay history, leave quotas. The plants got their payroll in this system one after the other in 2023, so the personnel numbers of a plant lie together and older records were entered on the day of the take-over.
import { addDays, daysBetween, pad } from '../../core/util.js';
import { ctxNumber } from '../maintenance/plant.js';
import { PLVAR, WAGE, isScaled, levels, scalePay } from '../maintenance/settings.js';
import { END, GO, PAY, PA61, PT_QTA00, hire, merit, noSunday, object, position, relate } from '../maintenance/people.js';
import { put } from '../kit.js';
import { near } from './places.js';
// Payroll areas of the new plants, one for each part of the country. One area for all would need more than the 999 lines that an accounting document can have
export const ZONES = { RW: ['Plants west', ['13', '06', '12']], RS: ['Plants south', ['22', '10', '01']], RN: ['Plants north', ['07', '19', '20']], RE: ['Plants east', ['34', '25']] };
export const zone = regio => Object.keys(ZONES).find(k => ZONES[k][1].includes(regio)), areas = G => Object.keys(ZONES).filter(k => G.plants.some(p => zone(p.regio) === k));
const w = s => s.split(',').map(x => { const [title, persk, n] = x.split(':'); return [[title, persk], +n]; });
/* Departments: key, name, field of kostl (make0 is the first of make), subarea, people at weight 1, title and subgroup of the head, the others with their shares, jobs of the SAP users who sit there. */
const DEPTS = {
  factory: [
    ['ADM', 'Plant office', 'office', '0002', 8, 'Plant Head:D1', 'Accounts Assistant:S1:3,Personnel Officer:S2:1,Office Assistant:S1:2,Driver:W1:1,Security Guard:W2:2', 'planthead buyer'],
    ['MSH', 'Machine shop', 'make0', '0001', 34, 'Manager Machining:M1', 'CNC Operator:W1:9,Machinist:W1:6,Machine Helper:W2:5,Trainee Fitter:TR:1', 'operator requester'],
    ['ASY', 'Assembly', 'make1', '0001', 40, 'Manager Assembly:M1', 'Fitter:W1:10,Assembler:W1:8,Assembly Helper:W2:6,Trainee Fitter:TR:2', 'operator requester'],
    ['PNT', 'Paint and test', 'make2', '0001', 15, 'Supervisor Paint and Test:S2', 'Painter:W1:5,Test Technician:W1:5,Paint Helper:W2:3', 'operator requester'],
    ['MNT', 'Plant maintenance', 'maint', '0001', 10, 'Maintenance Manager:M1', 'Maintenance Technician:W1:7,Electrician:W1:4,Maintenance Helper:W2:3', 'maintenance'],
    ['QLT', 'Quality', 'quality', '0001', 6, 'Quality Manager:M1', 'Inspector:W1:5,Lab Assistant:S1:2', 'qa'],
    ['PPC', 'Production planning', 'planning', '0002', 3, 'Planning Manager:M1', 'Planning Assistant:S1:3', 'planner scheduler'],
    ['STO', 'Stores', 'store', '0001', 8, 'Stores Manager:M1', 'Material Handler:W2:5,Forklift Driver:W1:2', 'warehouse'],
    ['DSP', 'Dispatch', 'dispatch', '0001', 4, 'Dispatch Supervisor:S2', 'Packer:W2:4,Forklift Driver:W1:1', 'shipping'],
    ['TLR', 'Tool room', 'tools', '0001', 4, 'Tool Room Engineer:S2', 'Tool Maker:W1:4,Tool Crib Assistant:S1:1', ''],
    ['UTL', 'Power and utilities', 'utility', '0001', 3, 'Utilities Engineer:S2', 'Utility Operator:W1:3,Boiler Helper:W2:1', ''],
    ['SAL', 'Sales office', 'sales', '0002', 2, 'Branch Manager:M1', 'Sales Coordinator:S1:2', 'sales']],
  dc: [
    ['ADM', 'Depot office', 'office', '0002', 4, 'Depot Manager:M1', 'Accounts Assistant:S1:2,Office Assistant:S1:1,Security Guard:W2:2', 'planthead buyer planner'],
    ['STO', 'Warehouse', 'store', '0001', 16, 'Warehouse Supervisor:S2', 'Picker:W2:7,Forklift Driver:W1:3,Stores Assistant:S1:2', 'warehouse qa requester'],
    ['DSP', 'Loading and dispatch', 'dispatch', '0001', 8, 'Dispatch Supervisor:S2', 'Loader:W2:5,Forklift Driver:W1:1', 'shipping'],
    ['MNT', 'Building and forklifts', 'maint', '0001', 2, 'Technician Forklifts:W1', 'Electrician:W1:1', 'maintenance'],
    ['SAL', 'Regional sales', 'sales', '0002', 5, 'Regional Sales Manager:M1', 'Sales Coordinator:S1:2,Area Sales Officer:S2:2', 'sales']],
  service: [
    ['ADM', 'Service office', 'office', '0002', 4, 'Service Centre Head:M1', 'Accounts Assistant:S1:2,Office Assistant:S1:1,Driver:W1:1', 'planthead buyer'],
    ['REP', 'Repair shop', 'repair', '0001', 16, 'Workshop Manager:M1', 'Service Fitter:W1:7,Winder:W1:3,Machinist:W1:2,Workshop Helper:W2:3', 'operator planner scheduler qa requester'],
    ['FLD', 'Field service', 'field', '0001', 8, 'Field Service Manager:M1', 'Field Service Engineer:S2:2,Service Technician:W1:5', ''],
    ['STO', 'Spare parts store', 'store', '0001', 4, 'Stores Supervisor:S2', 'Stores Assistant:S1:2,Material Handler:W2:1', 'warehouse shipping'],
    ['MNT', 'Building maintenance', 'maint', '0001', 2, 'Technician Building:W1', 'Electrician:W1:1', 'maintenance'],
    ['SAL', 'Service sales', 'sales', '0002', 3, 'Service Sales Manager:M1', 'Service Coordinator:S1:2', 'sales']],
};
const years = (d, n) => String(+d.slice(0, 4) + n) + (d.slice(4) === '0229' ? '0228' : d.slice(4));
const SCHOOL = { W1: ['20', 'Industrial Training Institute', 2, 18], TR: ['20', 'Industrial Training Institute', 2, 18], S1: ['30', 'Polytechnic', 3, 19], S2: ['40', 'University', 4, 22], M1: ['40', 'University', 4, 22], D1: ['50', 'Institute of management', 2, 24] };
/* Invents everything about a person of a plant that a personnel file has. o: { hire, dept, title, persk, first, last, woman, user } */
export function inventor(sys, c, r, name) {
  const banks = sys.db.select('BNKA', { BANKS: 'IN' }, { order: 'BANKL', fields: ['BANKL'] }).map(b => b.BANKL).filter(b => /\d/.test(b)), used = new Set(sys.db.query('SELECT DISTINCT "BANKN" n FROM "PA0009"').map(x => x.n)), given = new Set(), slug = c.name.toLowerCase().replace(/[^a-z]/g, ''), mails = new Set(), member = {}, office = {}, eve = addDays(c.start, -1);
  const once = f => { let v; do v = f(); while (given.has(v)); given.add(v); return v; }, L = () => r.pick('ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')), account = () => { let n; do n = String(r.int(1, 9)) + pad(r.int(0, 99999999), 8) + pad(r.int(0, 99999), r.pick([2, 4, 5]) > 2 ? 5 : 4); while (used.has(n)); used.add(n); return { bankl: r.pick(banks), bankn: n }; };
  const person = (p, o) => {
    const at = near(p.regio), x = o.first ? { first: o.first, last: o.last, woman: o.woman } : name(p), sex = x.woman ? 'F' : 'M', age = r.int(o.persk === 'TR' ? 18 : 20, /^[MD]/.test(o.persk) ? 36 : 32), birth = addDays(`${Math.max(1968, +o.hire.slice(0, 4) - age)}0101`, r.int(0, 364)), married = r.chance(0.7), today = o.hire > eve ? o.hire : eve, family = [], member_ = (type, s, b) => family.push({ type, first: r.pick(s === 'M' ? at.men : at.women), last: x.last, sex: s, birth: b });
    if (married) { member_('1', sex === 'M' ? 'F' : 'M', addDays(birth, r.int(-1500, 1500))); for (let i = r.weighted([[0, 2], [1, 4], [2, 5], [3, 1]]), d = addDays(years(birth, r.int(23, 30)), r.int(0, 360)); i > 0 && d <= today; i--) { member_('2', r.chance(0.5) ? 'M' : 'F', d); d = addDays(d, r.int(500, 1700)); } }
    for (const [t, s, k] of [['11', 'M', 0.35], ['12', 'F', 0.5]]) if (r.chance(k)) member_(t, s, addDays(years(birth, -r.int(21, 32)), r.int(0, 300)));
    const [st, sn, n, end] = SCHOOL[o.persk] || ['10', 'Secondary school', 10, 16], y = +birth.slice(0, 4) + end, code = office[p.werks] ??= `${at.pf}/${r.int(20000, 89999)}/`, no = member[p.werks] = (member[p.werks] || 100) + r.int(1, 3), staffed = !/^[WT]/.test(o.persk);
    let mail = `${x.first}.${x.last}`.toLowerCase(); for (let i = 2; staffed && mails.has(mail); i++) mail = `${x.first}.${x.last}${i}`.toLowerCase(); if (staffed) mails.add(mail);
    return { sex, first: x.first, last: x.last, birth, married, family, kids: family.filter(f => f.type === '2').length, street: `${r.pick(['House No', 'Door No', 'Flat', 'Plot', 'H.No.'])} ${r.int(1, 240)}, ${r.pick(['Gandhi', 'Nehru', 'Shastri', 'Tilak', 'Ambedkar', 'Subhash', 'Patel', 'Lake', 'Station', 'Temple', 'Market'])} ${r.pick(['Nagar', 'Road', 'Colony', 'Street', 'Layout'])}`, city: r.chance(0.86) ? p.town : r.pick(at.towns), pstlz: String(+p.pin + r.int(-9, 14)), state: p.regio, around: { towns: at.towns, men: at.men }, phone: '55500' + pad(r.int(0, 99999), 5), bank: account(), school: { type: st, name: sn, years: n, from: `${y - n}0601`, to: `${y}0430` },
      ids: { pan: r.chance(/^(W2|TR)/.test(o.persk) ? 0.05 : 0.02) ? '' : once(() => L() + L() + L() + 'P' + x.last[0].toUpperCase() + pad(r.int(1, 9999), 4) + L()), pf: r.chance(0.02) ? '' : code + no, esi: r.chance(0.04) ? '' : once(() => at.esi + pad(r.int(1, 99999999), 8)), tic: once(() => 'T' + pad(r.int(1, 9999999), 7)) },
      bukrs: '1000', persa: p.werks, abkrs: zone(p.regio), persg: o.persk === 'TR' ? '3' : '1', email: staffed ? `${mail}@${slug}.example` : undefined, ...o };
  };
  return { person, account };
}
// Pay from the first day to the last: workers follow the wage agreement, staff get a rise of their own each July
function history(r, persk, from, last, top) {
  const out = [], entered = d => addDays(d, r.int(-14, 9)); let { basic, level } = top;
  for (let y = +last.slice(0, 4); y >= 2015; y--) { const day = y + '0701'; if (day > last) continue; if (day <= addDays(from, 90)) break; if (isScaled(persk)) { out.unshift({ day, basic: scalePay(persk, level, day), level, entered: entered(day) }); if (level > 1 && r.chance(0.27)) level--; } else { const pct = merit(r); if (!pct) continue; out.unshift({ day, basic, entered: entered(day) }); basic = Math.round(basic / (1 + pct / 100) / 10) * 10; } }
  out.unshift({ day: from, basic: isScaled(persk) ? scalePay(persk, level, from) : basic, level: isScaled(persk) ? level : undefined }); return out;
}
// What comes every month besides the basic pay. Workers get only refunds here, because wages count for the limit of state insurance
export function extras(r, k) { const l = [], add = (chance, lgart, v) => { if (r.chance(chance) && WAGE[lgart]) l.push([lgart, v()]); }; if (/^W/.test(k)) { add(0.5, '1110', () => 150); add(0.25, '1120', () => 200); add(0.4, '4030', () => 60); } if (/^[WT]/.test(k)) add(0.5, '4000', () => 400); add(0.15, '4010', () => 50 * r.int(6, 14)); add(0.2, '4040', () => r.int(210, 1400)); if (/^(S2|M|D)/.test(k)) { add(0.5, '1140', () => 100 * r.int(5, 15)); add(0.6, '4050', () => 540); } if (/^[MD]/.test(k)) add(0.8, '1150', () => 500 * r.int(6, 14)); return l; }
export const salary = (r, persk) => { const [lo, hi] = PAY[persk]; return Math.round((lo + (hi - lo) * r.next()) / 10) * 10; };

export function customizing(sys) {
  const { db } = sys, G = sys.group, copy = (t, w, x) => { for (const { MANDT, ...y } of db.select(t, w)) put(sys, t, { ...y, ...x }); };
  for (const ABKRS of areas(G)) for (const t of ['T549A', 'T569V']) copy(t, { ABKRS: 'RP' }, { ABKRS });
  for (const p of G.plants) { copy('T500P', { PERSA: '1020' }, { PERSA: p.werks, NAME1: p.name, ORT01: p.town, REGIO: p.regio, STRAS: '', PSTLZ: '' }); copy('T001P', { WERKS: '1020' }, { WERKS: p.werks }); copy('T526', { WERKS: '1020' }, { WERKS: p.werks }); }
}
export function employees(sys, c, name) {
  const { db } = sys, G = sys.group, r = sys.rng.fork('group/03/employees'), hr = sys.master.hr, eve = addDays(c.start, -1); if (!hr) return;
  const officers = db.select('USR02', { CLASS: 'HR' }, { order: 'ERDAT, BNAME' }), who = d => officers.findLast(u => u.ERDAT <= d && sys.users.by.hradmin?.includes(u.BNAME))?.BNAME || 'BATCHUSER', number = ctxNumber(sys), at = d => ({ sys, db, tcode: 'PA40', user: who(d), date: d, time: '120000', number, error: (a, b, t) => { throw new Error(a + b + ' ' + t); } });
  const inv = G.inventor = inventor(sys, c, r.fork('files'), name), list = [], top = hr.depts.OPS?.orgeh || hr.depts.MD?.orgeh; G.employees = [];
  for (const p of G.plants) {
    const day = p.payroll = noSunday(addDays('20230301', p.nr * 14)), z = at(day), from = p.since < GO ? GO : p.since, unit = (short, text, up, kostl, btrtl) => { const id = number('RP_PLAN', 'IN', { sub: '$$$$', len: 8 }); object(z, 'O', id, short, text, from); put(sys, 'T527X', { SPRSL: 'E', ORGEH: id, ENDDA: END, BEGDA: from, ORGTX: text.slice(0, 25) }); put(sys, 'HRP1008', { PLVAR, OTYPE: 'O', OBJID: id, ISTAT: '1', BEGDA: from, ENDDA: END, SEQNR: '000', INFTY: '1008', OTJID: 'O ' + id, AEDTM: day, UNAME: z.user, BUKRS: '1000', PERSA: p.werks, BTRTL: btrtl, KOKRS: '1000' }); relate(z, ['O', id], '002', ['O', up], from); relate(z, ['O', id], '011', ['K', kostl + '1000'], from); return id; };
    p.depts = {}; let head; for (const [key, text, field, btrtl, heads, boss, others, jobs] of DEPTS[p.kind]) {
      const kostl = /^make/.test(field) ? p.kostl.make[+field[4]] : p.kostl[field], orgeh = unit(`${key} ${p.werks}`, `${text} ${p.town}`, head || top, kostl, btrtl); head ??= orgeh; p.depts[key] = { key, kostl, orgeh, btrtl, others: w(others) }; const [bt, bk] = boss.split(':'), n = Math.max(1, Math.round(heads * (p.kind === 'factory' ? 1 : 1.4) * p.weight * (0.9 + r.next() * 0.2))), users = G.staff.filter(s => s.werks === p.werks && jobs.split(' ').includes(s.job));
      const own = users.filter((s, i) => !(jobs.startsWith('operator') && p.kind === 'factory') || ['MSH', 'ASY', 'PNT'][i % 3] === key), chief = own.find(s => s.job === 'planthead');
      list.push({ p, key, title: bt, persk: bk, head: true, user: chief }); for (const s of own) if (s !== chief) list.push({ p, key, title: s.title.replace(/\b[a-z]/g, x => x.toUpperCase()), persk: /assistant/i.test(s.title) ? 'S1' : 'S2', user: s });
      for (let i = 1; i < n; i++) { const [title, persk] = r.weighted(p.depts[key].others); list.push({ p, key, title, persk }); }
    }
  }
  for (const x of list) { // the day of hiring: most people came when the plant opened, later ones one by one
    const { p } = x, first = p.since < GO ? GO : p.since; x.day = noSunday(x.user ? addDays(x.user.from, -r.int(3, 60)) : x.head ? addDays(first, -r.int(0, 60)) : x.persk === 'TR' ? addDays(c.start, -r.int(20, 340)) : r.chance(0.5) ? addDays(first, r.int(0, 150)) : addDays(first, r.int(0, daysBetween(first, addDays(c.start, -30))))); if (x.day < GO) x.day = GO; x.made = x.day > p.payroll ? x.day : p.payroll;
  }
  for (const x of list.sort((a, b) => a.made < b.made ? -1 : a.made > b.made ? 1 : a.p.nr - b.p.nr || (a.day < b.day ? -1 : 1))) {
    const { p, persk } = x, d = p.depts[x.key], scaled = isScaled(persk), level = scaled ? Math.min(levels(persk), 1 + Math.floor(daysBetween(x.day, eve) / 365 * (0.15 + r.next() * 0.35) + r.next())) : undefined, basic = scaled ? scalePay(persk, level, eve) : salary(r, persk), ctx = at(x.made);
    const e = inv.person(p, { hire: x.day, dept: x.key, title: x.title, persk, btrtl: d.btrtl, kostl: d.kostl, orgeh: d.orgeh, stell: hr.job(x.title), basic, level, accounted: eve, seat: { orgeh: d.orgeh, stell: hr.job(x.title), title: x.title, head: x.head }, ...(x.user && { first: x.user.first, last: x.user.last, woman: x.user.woman, user: x.user.user, userFrom: x.user.from < GO ? GO : x.user.from }) });
    e.recurring = extras(r, persk); const entry = y => { const z = y > x.made ? y > eve ? eve : y : x.made; return at(noSunday(z) > eve ? eve : noSunday(z)); };
    hire(ctx, e, { raises: history(r, persk, x.day, eve, e), when: entry }); e.werks = p.werks; G.employees.push(e); if (x.user) x.user.pernr = e.pernr; if (x.head) db.update('CSKS', { KOKRS: '1000', KOSTL: d.kostl }, { VERAK: `${e.first} ${e.last}`.slice(0, 20) }); // the head of the department answers for the cost centre
  }
  // Leave of the running calendar year
  PT_QTA00(at('20240102'), { year: '2024' }); G.mark = hr.mark; // the calendar of absences is one for the whole company
  for (const e of G.employees) { const used = {}; for (let i = r.int(1, 4), d = e.hire > '20240101' ? e.hire : '20240103'; i > 0; i--) { d = noSunday(addDays(d, r.int(12, 95))); const n = r.weighted([[1, 5], [2, 4], [3, 2], [5, 1]]), end = addDays(d, n - 1), awart = r.weighted([['0100', 5], ['0110', 3], ['0200', 3]]), day = awart === '0200' ? addDays(end, r.int(1, 3)) : addDays(d, -r.int(1, awart === '0100' ? 20 : 2)); if (day > eve || end > eve) break; if ((used[awart] = (used[awart] || 0) + n) > (awart === '0100' ? 15 : 7) || e.hire > '20240101') continue; PA61(at(day), { list: [{ pernr: e.pernr, awart, begda: d, endda: end, days: n }] }); G.mark(e.pernr, d, end); d = end; } }
  // Who asks whether the person behind a user is at work gets an answer for these people too
  const byUser = new Map(G.employees.filter(e => e.user).map(e => [e.user, e])), before = hr.gone; hr.gone = (user, d) => { const e = byUser.get(user); return e ? e.hire > d || !!(e.left && d >= e.left) || hr.isAway(e.pernr, d) : before(user, d); };
}
