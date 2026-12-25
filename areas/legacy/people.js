// People who left, consultants, shared and technical users, old roles and too much access.
import { addDays, pad, weekday } from '../../core/util.js';
import { build } from '../../landscape/abap/catalogue.js';
import { team } from '../../landscape/custom.js';
import { put } from '../kit.js';

const T = s => s.split(' ');
// Roles from earlier years. from: copied from this role, with everything in it. add: more transactions. auth: more objects.
const OLD = [
  { n: 'Z_MM_BUYER_OLD', from: 'Z_MM_BUYER', t: 'Purchase orders, before release strategy', add: 'ME29N' }, { n: 'Z_MM_BUYER_COPY', from: 'Z_MM_BUYER', t: 'Purchase orders and info records' }, { n: 'Z_MM_BUYER_1020', from: 'Z_MM_BUYER', t: 'Purchase orders depot' },
  { n: 'Z_MM_STORES_ALL', from: 'Z_MM_WAREHOUSE', t: 'Stores, all movements', add: 'MB1A MB1C MI07' }, { n: 'Z_MM_WAREHOUSE_1090', from: 'Z_MM_WAREHOUSE', t: 'Stores old spares store' }, { n: 'Z_FI_AP_OLD', from: 'Z_FI_AP_INVOICE', t: 'Accounts payable until 2017', add: 'FB02 F-02' }, { n: 'Z_FI_AP_PAYMENT_TEST', from: 'Z_FI_AP_PAYMENT', t: 'test' },
  { n: 'Y_FI_CLOSING', from: 'Z_FI_GL_CLOSING', t: 'Month end auditors 2016' }, { n: 'Z_MD_VENDOR_BKP', from: 'Z_MD_VENDOR', t: 'Vendor master' }, { n: 'Z_PP_PLANNER_NEW', from: 'Z_PP_PLANNER', t: 'Planner new' }, { n: 'Z_CA_AUDIT_2018', from: 'Z_CA_AUDIT_DISPLAY', t: 'Audit firm 2018', add: 'SE16N' },
];
const AUTH = { S_DEVELOP: { DEVCLASS: '*', OBJTYPE: '*', OBJNAME: '*', P_GROUP: '*', ACTVT: '*' }, S_TABU_DIS: { DICBERCLS: '*', ACTVT: '02 03' }, S_TABU_CLI: { CLIIDMAINT: 'X' }, S_PROGRAM: { P_GROUP: '*', P_ACTION: 'SUBMIT VARIANT' }, S_RFC: { RFC_TYPE: 'FUGR', RFC_NAME: '*', ACTVT: '16' }, S_USER_GRP: { CLASS: '*', ACTVT: '01 02 03 05' } };

export function people(sys, c) {
  const { db } = sys, r = sys.rng.fork('legacy/people'), cat = build(sys.seed), U = sys.users, L = sys.legacy ??= { truth: [] }, admin = d => U.basisTeam.find(b => db.one('USR02', { BNAME: b }).ERDAT <= d) ?? 'SAP*', end = c.end;
  let adr = +db.one('NRIV', { OBJECT: 'ADRP', NRRANGENR: '01' })?.NRLEVEL || db.count('USR21');
  while (db.count('ADRP', { PERSNUMBER: pad(adr + 1, 10) })) adr++;
  const groups = ['DEVELOP', 'EXTERN', 'STORES', 'TECHNICAL', 'FIREFIGHT', 'PURCHASING', 'FINANCE', 'PLANT', 'SUPER']; for (const g of groups) { put(sys, 'USGRP', { USERGROUP: g }); put(sys, 'USGRPT', { SPRSL: 'E', USERGROUP: g, TEXT: g[0] + g.slice(1).toLowerCase() }); }
  const user = (id, { name = ['', id], cls = 'EXTERN', from, to, type = 'A', lock: closed = 0, last, title = '', roles = [], all = false, ref, until }) => {
    const nr = pad(++adr, 10), start = from ?? '20140310', trdat = last ?? to ?? addDays(end, -r.int(0, 6)), lock = closed && r.chance(.3) ? 128 : closed; db.insert('USR02', { BNAME: id, GLTGV: start, GLTGB: until ?? '99991231', USTYP: type, CLASS: cls, UFLAG: lock, ANAME: admin(start), ERDAT: start, TRDAT: trdat, LTIME: `${pad(r.int(8, 20), 2)}${pad(r.int(0, 59), 2)}${pad(r.int(0, 59), 2)}`, LOCNT: lock === 128 ? 5 : 0, CODVN: r.chance(.4) ? 'B' : 'H', PWDCHGDATE: type === 'A' ? [addDays(trdat, -r.int(5, 85)), start].sort()[1] : start });
    db.insert('USR21', { BNAME: id, PERSNUMBER: nr, ADDRNUMBER: '0000000001' }); db.insert('ADRP', { PERSNUMBER: nr, DATE_FROM: '00010101', DATE_TO: '99991231', NAME_FIRST: name[0], NAME_LAST: name[1], NAME_TEXT: name.join(' ').trim().slice(0, 80), PROFESSION: title, LANGU: 'E', NAMCOUNTRY: 'IN', MC_NAMEFIR: name[0].toUpperCase().slice(0, 25), MC_NAMELAS: name[1].toUpperCase().slice(0, 25), PERSORIGIN: 'SU01' });
    for (const a of roles) give(id, a, start); if (all) db.insert('UST04', { BNAME: id, PROFILE: 'SAP_ALL' }); if (ref) db.insert('USREFUS', { BNAME: id, REFUSER: ref }); put(sys, 'USGRP_USER', { BNAME: id, USERGROUP: cls, FROM_DAT: '00000000', TO_DAT: '99991231' });
    if (type === 'A' && created.Z_CA_BASIC) give(id, 'Z_CA_BASIC', start); if (start < end) put(sys, 'USH02', { BNAME: id, MODDA: start, MODTI: '101500', MODBE: admin(start), TCODE: 'SU01', USTYP: type, CLASS: cls, UFLAG: 0 }); if (lock) put(sys, 'USH02', { BNAME: id, MODDA: lock === 128 ? trdat : [addDays(trdat, r.int(1, 90)), end].sort()[0], MODTI: `17${pad(r.int(0, 59), 2)}${pad(r.int(0, 59), 2)}`, MODBE: lock === 128 ? id : admin(trdat), TCODE: lock === 128 ? '' : 'SU01', USTYP: type, CLASS: cls, UFLAG: lock });
  };
  let pr = 590001; const profile = {}, created = Object.fromEntries(db.query('SELECT AGR_NAME a, CREATE_DAT d FROM AGR_DEFINE').map(x => [x.a, x.d]));
  const give = (u, a, day) => { const from = [day, created[a] ?? day].sort()[1]; db.insert('AGR_USERS', { AGR_NAME: a, UNAME: u, FROM_DAT: from, TO_DAT: '99991231', CHANGE_DAT: from, CHANGE_TIM: '121000' }); if (profile[a]) put(sys, 'UST04', { BNAME: u, PROFILE: profile[a] }); };
  const role = (n, text, { tcodes = [], auth = {}, date, copy }) => {
    created[n] = date; const by = admin(date), pro = profile[n] = `T-R8${pad(pr += 7, 6)}`; let k = 0, a = 0; db.insert('AGR_DEFINE', { AGR_NAME: n, CREATE_USR: by, CREATE_DAT: date, CREATE_TIM: '143000', CHANGE_USR: by, CHANGE_DAT: addDays(date, r.int(0, 600)), CHANGE_TIM: '113000' }); db.insert('AGR_TEXTS', { AGR_NAME: n, SPRAS: 'E', LINE: 0, TEXT: text });
    const row = (OBJECT, AUTH, FIELD, LOW, MODIFIED = 'M') => db.insert('AGR_1251', { AGR_NAME: n, COUNTER: ++k, OBJECT, AUTH, FIELD, LOW, MODIFIED, NODE: k }), seen = new Set(), tcode = t => { if (seen.has(t)) return; seen.add(t); row('S_TCODE', pro + '00', 'TCD', t, 'S'); db.insert('AGR_TCODES', { AGR_NAME: n, TYPE: 'TR', TCODE: t, DIRECT: 'X' }); };
    for (const x of copy ?? []) if (x.OBJECT === 'S_TCODE') tcode(x.LOW); tcodes.forEach(tcode); for (const x of copy ?? []) if (x.OBJECT !== 'S_TCODE') row(x.OBJECT, pro + x.AUTH.slice(-2), x.FIELD, x.LOW);
    for (const [o, f] of Object.entries(auth)) { a++; put(sys, 'TOBJ', { OBJCT: o, OCLSS: 'BC_A', BNAME: 'SAP', ...Object.fromEntries(Object.keys(f).map((x, i) => ['FIEL' + (i + 1), x])) }); for (const [x, v] of Object.entries(f)) for (const w of T(v)) row(o, pro + pad(20 + a, 2), x, w); }
  };
  const known = new Set(db.query('SELECT TCODE t FROM TSTC').map(x => x.t)), some = s => T(s).filter(t => known.has(t));

  // Roles
  role('Z_BC_DEVELOPER', 'Developer', { tcodes: some('SE38 SE80 SE11 SE16 SM30 SE09 SM37'), auth: { S_DEVELOP: AUTH.S_DEVELOP, S_TABU_DIS: AUTH.S_TABU_DIS, S_PROGRAM: AUTH.S_PROGRAM, S_TRANSPRT: { TTYPE: '*', ACTVT: '01 02 03' } }, date: '20140305' });
  role('Z_PROJ_ALL_2014', 'Project team go-live', { tcodes: some('ME21N MIGO MIRO FB50 SE38 SM30 SE16N'), auth: { S_TABU_DIS: AUTH.S_TABU_DIS, S_DEVELOP: { ...AUTH.S_DEVELOP, OBJTYPE: 'DEBUG', ACTVT: '02 03' } }, date: '20140301' });
  role('Z_STORES_COMMON', 'Shared user of the stores counter', { tcodes: some('MMBE MB51 MB52'), auth: { M_MATE_WRK: { ACTVT: '03', WERKS: '*' } }, date: '20150211' });
  role('Z_IF_PORTAL', 'Portals and gate machines, RFC', { auth: { S_RFC: AUTH.S_RFC }, date: '20160613' });
  role('Z_CA_TABLE_DISPLAY', 'Table display', { tcodes: some('SE16'), auth: { S_TABU_DIS: { DICBERCLS: '*', ACTVT: '03' } }, date: '20160808' });
  role('Z_CA_TABLE_CHANGE', 'Table maintenance key users', { tcodes: some('SM30'), auth: { S_TABU_DIS: AUTH.S_TABU_DIS }, date: '20170911' });
  role('Z_CA_SPOOL_ALL', 'Print lists of others', { auth: { S_SPO_ACT: { SPOACTION: 'BASE DISP PRNT', SPOAUTH: '*' } }, date: '20180214' });
  role('Z_CA_REPORTS_SUBMIT', 'Start all reports', { auth: { S_PROGRAM: AUTH.S_PROGRAM }, date: '20160401' });
  // Rights with a star that somebody asked for once, and the same objects given narrowly.
  const wide = r.shuffle([['Z_SD_PORTAL_SUPPORT', 'Help desk of the dealer portal', { S_RFC: AUTH.S_RFC }, ''], ['Z_PP_PROGRAM_TEST', 'Test own planning programs', { S_DEVELOP: { ...AUTH.S_DEVELOP, OBJTYPE: 'DEBUG', ACTVT: '02 03' } }, ''], ['Z_FI_TABLES_CLOSING', 'Tables for the month end', { S_TABU_DIS: AUTH.S_TABU_DIS }, 'SM30'], ['Z_HR_REPORTS_ALL', 'Reports of the payroll office', { S_PROGRAM: AUTH.S_PROGRAM }, ''], ['Z_MM_EXCEL_UPLOAD', 'Upload from Excel by RFC', { S_RFC: AUTH.S_RFC, S_PROGRAM: AUTH.S_PROGRAM }, ''], ['Z_CO_TABLE_PLAN', 'Planning tables', { S_TABU_DIS: AUTH.S_TABU_DIS, S_TABU_CLI: AUTH.S_TABU_CLI }, 'SM30']]).slice(0, r.int(4, 6));
  const narrow = [['Z_FI_PERIODS', 'Open and close periods', { S_TABU_DIS: { DICBERCLS: 'FC31', ACTVT: '02 03' } }], ['Z_MM_REPORTS_OWN', 'Own purchase reports', { S_PROGRAM: { P_GROUP: 'ZMM', P_ACTION: 'SUBMIT VARIANT' } }], ['Z_CA_DEBUG_DISPLAY', 'Debugging, display only', { S_DEVELOP: { ...AUTH.S_DEVELOP, OBJTYPE: 'DEBUG', ACTVT: '03' } }]]; L.narrow = narrow.map(x => x[0]);
  for (const [n, t, auth, tc] of [...wide, ...narrow]) role(n, t, { tcodes: some(tc || 'SU53'), auth, date: addDays('20160104', r.int(0, 2200)) });
  const made = r.shuffle(OLD).slice(0, r.int(7, 10)).filter(x => db.count('AGR_DEFINE', { AGR_NAME: x.from })); for (const x of made) role(x.n, x.t, { copy: db.select('AGR_1251', { AGR_NAME: x.from }, { order: 'COUNTER' }), tcodes: some(x.add ?? 'ME23N'), date: addDays('20140901', r.int(0, 2400)) });
  for (const [n, t] of r.shuffle([['ZTEST_ROLE', 'test'], ['Z_DUMMY', ''], ['ZROLE1', 'do not use'], ['Z:HR:DISPLAY', 'HR display, not finished'], ['Z_SOLMAN_TMP', 'Solution manager trial'], ['ZZ_DELETE_ME', '']]).slice(0, r.int(2, 4))) role(n, t || n, { date: addDays('20140601', r.int(0, 3000)) });
  // Composite roles. The users got the single roles before, so nothing changes for them.
  const compose = [['Z_C_STORES_CLERK', 'Stores clerk, all single roles', ['Z_MM_WAREHOUSE'], 'warehouse'], ['Z_C_PURCHASE_OFFICER', 'Purchase officer, all single roles', ['Z_MM_BUYER'], 'buyer'], ['Z_C_ACCOUNTS_PAYABLE', 'Accounts payable, all single roles', ['Z_FI_AP_INVOICE', 'Z_FI_AP_PAYMENT'], 'ap'], ['Z_C_PLANNER', 'Planner, all single roles', ['Z_PP_PLANNER'], 'planner']].slice(0, r.int(2, 4));
  for (const [n, t, kids, job] of compose) { const d = addDays('20190401', r.int(0, 900)), by = admin(d); created[n] = d; db.insert('AGR_DEFINE', { AGR_NAME: n, CREATE_USR: by, CREATE_DAT: d, CREATE_TIM: '100000', CHANGE_USR: by, CHANGE_DAT: d, CHANGE_TIM: '100500' }); db.insert('AGR_TEXTS', { AGR_NAME: n, SPRAS: 'E', LINE: 0, TEXT: t }); db.insert('AGR_FLAGS', { AGR_NAME: n, FLAG_TYPE: 'COLL_AGR', FLAG_VALUE: 'X', CREATE_USR: by, CREATE_DAT: d }); for (const k of kids) db.insert('AGR_AGRS', { AGR_NAME: n, CHILD_AGR: k }); (U.by[job] ?? []).slice(0, 3).forEach(u => give(u, n, [d, db.one('USR02', { BNAME: u }).ERDAT].sort()[1])); }

  // Derived roles, one for each plant. The project stopped after a few people. The rights come from the parent, only the plant is their own.
  L.derived = []; const plants = c.plants.map(x => x.werks), dd = addDays('20220301', r.int(0, 500)); for (const [parent, users] of [['Z_MM_WAREHOUSE', w => U.warehouse?.[w] ?? []], ['Z_PP_PLANNER', () => U.by.planner ?? []], ['Z_MM_BUYER', () => U.buyers ?? []], ['Z_FI_AP_INVOICE', () => U.ap ?? []]]) if (db.count('AGR_DEFINE', { AGR_NAME: parent })) for (const w of plants) {
    const n = `${parent}_${w}`; if (created[n]) continue; const rows = db.select('AGR_1251', { AGR_NAME: parent }, { order: 'COUNTER' }); role(n, `${db.one('AGR_TEXTS', { AGR_NAME: parent, SPRAS: 'E', LINE: 0 })?.TEXT ?? parent} ${w}`.slice(0, 80), { copy: rows, date: dd });
    db.update('AGR_DEFINE', { AGR_NAME: n }, { PARENT_AGR: parent }); if (rows.some(x => x.LOW === '$WERKS')) db.insert('AGR_1252', { AGR_NAME: n, COUNTER: 1, VARBL: '$WERKS', LOW: w }); for (const u of users(w).slice(0, 2)) give(u, n, [dd, db.one('USR02', { BNAME: u }).ERDAT].sort()[1]); L.derived.push(n);
  }
  // In half of them somebody added a right by hand. The next "generate derived roles" from the parent takes it away.
  r.shuffle([...L.derived]).slice(0, r.int(6, 8)).forEach((n, i) => { const k = +db.query('SELECT MAX(COUNTER) k FROM AGR_1251 WHERE AGR_NAME=?', n)[0].k + 1, have = new Set(db.select('AGR_1251', { AGR_NAME: n, OBJECT: 'S_TCODE' }).map(x => x.LOW)), t = r.shuffle(some('MI07 MB1C MB1A ME22N MM02 MB5B MB52 MMBE CO03 CS03 MD04 ME2N FK03')).find(x => !have.has(x)); // a transaction, or deleting in one object
    const o = i % 3 === 2 && r.pick(db.select('AGR_1251', { AGR_NAME: n, FIELD: 'ACTVT' }, { order: 'COUNTER' }).filter((x, _, all) => !all.some(y => y.OBJECT === x.OBJECT && ['06', '*'].includes(y.LOW)))); if (o) db.insert('AGR_1251', { ...o, COUNTER: k, LOW: '06', MODIFIED: 'U', NODE: k }); else if (t) db.insert('AGR_1251', { AGR_NAME: n, COUNTER: k, OBJECT: 'S_TCODE', AUTH: profile[n] + '01', FIELD: 'TCD', LOW: t, MODIFIED: 'U', NODE: k }); });

  // Developers, among them two who are still here
  const nice = id => { const x = id.replace(/^(EXT|CONS_)/, ''); return id.startsWith('EXT') || id.startsWith('CONS') ? ['', `${x[0]}${x.slice(1).toLowerCase()} (external)`] : [x[0] + '.', x[1] + x.slice(2).toLowerCase()]; };
  L.team = team(cat, end); L.left = [];
  L.team.forEach((t, i) => { const how = t.to ? r.pick(['lock', 'expired', 'open', 'open']) : ''; user(t.id, { name: nice(t.id), cls: t.contractor ? 'EXTERN' : 'DEVELOP', from: t.from, to: t.to ?? undefined, lock: how === 'lock' ? 64 : 0, until: how === 'expired' ? t.to : undefined, title: i === 5 ? 'Consultant' : 'Developer', roles: ['Z_BC_DEVELOPER'] }); if (t.to) L.left.push({ id: t.id, to: t.to, how }); });
  // Consultants of the go-live. Nobody removed all of them.
  const cons = r.shuffle(['CONS_FI', 'CONS_MM', 'CONS_SD', 'CONS_PP', 'CONS_BASIS', 'XBANERJEE', 'XWAGNER', 'TRAINER1']).slice(0, r.int(4, 6)); L.consultants = cons;
  cons.forEach((id, i) => { const to = addDays('20140601', r.int(0, 500)); user(id, { name: ['', id.startsWith('X') ? id[1] + id.slice(2).toLowerCase() + ' (project)' : 'Project ' + id.slice(5)], from: '20140302', to, lock: r.chance(.5) ? 64 : 0, until: r.chance(.3) ? addDays(to, 60) : undefined, roles: ['Z_PROJ_ALL_2014'], all: i < 2 }); });
  // One consultant works from outside and has everything.
  L.sapAll = r.pick(['CONS_SUPPORT', 'EXTSUPPORT', 'AMS_SUPPORT']); user(L.sapAll, { name: ['', 'Application support (external)'], from: addDays('20190401', r.int(0, 700)), roles: ['Z_BC_DEVELOPER'], all: true });
  // More help from outside, each called for one job and never taken back.
  L.helpers = r.shuffle([['AMS_ABAP', 'Program support (external)'], ['EXTBASIS', 'Basis support (external)'], ['BACKUPADM', 'Backup administrator'], ['DATACENTRE', 'Data centre operator'], ['EXTGST', 'Tax change project (external)']]).slice(0, r.int(2, 4)).map(([id, t]) => { user(id, { name: ['', t], from: addDays('20170301', r.int(0, 1900)), last: addDays(end, -r.int(1, 60)), roles: ['Z_BC_DEVELOPER'], all: true, title: 'Support' }); return id; });
  L.fire = Array.from({ length: r.int(2, 4) }, (_, i) => `FIREFIGHT${i + 1}`); L.fire.forEach(id => user(id, { name: ['', 'Emergency user ' + id.at(-1)], cls: 'FIREFIGHT', from: '20180605', all: true, type: 'S', last: addDays(end, -((weekday(end) + 7) % 7) - 7 * r.int(0, 3)), title: 'Emergency' }));
  // Shared users
  L.generic = r.shuffle([['STORES1', 'Stores counter 1'], ['STORES2', 'Stores counter 2'], ['SHOPFLOOR', 'Shop floor terminal'], ['QCLAB', 'QC laboratory'], ['GATE1', 'Main gate'], ['TOOLROOM', 'Tool room'], ['PAINTSHOP', 'Paint shop terminal'], ['DISPATCH2', 'Dispatch desk, second shift'], ['WEIGHBRIDGE', 'Weighbridge'], ['RECEPTION', 'Front office']]).slice(0, r.int(6, 8)); const place = new Map(L.generic); L.generic = L.generic.map(x => x[0]); L.generic.forEach(id => user(id, { name: ['', place.get(id)], cls: 'STORES', from: addDays('20150220', r.int(0, 900)), roles: ['Z_STORES_COMMON'], ref: 'REF_STORES' }));
  user('REF_STORES', { name: ['', 'Reference stores'], cls: 'STORES', from: '20150215', type: 'L', roles: ['Z_STORES_COMMON'], last: '00000000' });
  for (const [id, y] of r.shuffle([['TEST01', '2014'], ['TRAINING1', '2014'], ['TRAINING2', '2014'], ['AUDIT2018', '2018'], ['TEMP_FI', '2021'], ['PPUSER', '2016']]).slice(0, r.int(2, 4))) user(id, { name: ['', id[0] + id.slice(1).toLowerCase()], cls: 'EXTERN', from: y + '0610', to: addDays(y + '0610', r.int(10, 200)), lock: r.chance(.4) ? 64 : 0, roles: r.shuffle(made.map(x => x.n).filter(n => created[n] <= y + '0610')).slice(0, r.int(0, 1)) });
  // Users of other systems. They are named like shared users, but no person logs on with them.
  L.tech = [['DPORTAL', 'Dealer portal', '20210612'], ['VPORTAL', 'Vendor portal', '20190620'], ['GATEPC', 'Gate machine interface', '20160613'], ['BIEXTR', 'Extraction for reporting', '20170520']]; for (const [id, t, d] of L.tech) { user(id, { name: ['', t], cls: 'TECHNICAL', from: d, type: r.chance(.5) ? 'C' : 'B', roles: ['Z_IF_PORTAL'] }); U[id] = [id]; }
  // Rights somebody asked for once.
  const staff = Object.values(U.by).flat().filter(u => ![U.basis, ...U.basisTeam].includes(u)), erdat = u => db.one('USR02', { BNAME: u }).ERDAT, later = (u, d) => [d, erdat(u)].sort()[1];
  L.keyUsers = r.shuffle(staff).slice(0, r.int(2, 4)); L.keyUsers.forEach(u => give(u, 'Z_CA_TABLE_CHANGE', later(u, '20171002'))); r.shuffle(staff).slice(0, r.int(5, 9)).forEach(u => give(u, 'Z_CA_SPOOL_ALL', later(u, '20180301'))); r.shuffle(staff).slice(0, r.int(3, 6)).forEach(u => give(u, 'Z_CA_TABLE_DISPLAY', later(u, '20170301'))); r.shuffle(staff).slice(0, r.int(3, 6)).forEach(u => give(u, 'Z_CA_REPORTS_SUBMIT', later(u, '20160501')));
  for (const [n] of [...wide, ...narrow]) r.shuffle(staff).slice(0, r.int(1, 3)).forEach(u => give(u, n, later(u, created[n])));
  // The background user of the workflow system, and a plant head of former years. The second one still stands where nobody looked.
  user('WF-BATCH', { name: ['', 'Workflow system'], cls: 'TECHNICAL', from: '20140318', type: 'B', all: true });
  const heads = Object.values(U.plantHead ?? {}), taken = b => db.count('USR02', { BNAME: b }) > 0, [id, first, name] = r.shuffle([['VKHANDEKAR', 'Vijay', 'Khandekar'], ['SPATKI', 'Sudhir', 'Patki'], ['MDEOSKAR', 'Mohan', 'Deoskar'], ['RGHATGE', 'Ranjit', 'Ghatge']]).find(x => !taken(x[0]));
  if (new Set(heads).size > 1) { L.oldHead = id; const to = addDays('20210601', r.int(0, 900)); user(id, { name: [first, name], cls: 'MANAGEMENT', from: '20140402', to, lock: r.chance(.7) ? 64 : 0, until: to, title: 'Plant head' }); }
  if (db.count('NRIV', { OBJECT: 'ADRP', NRRANGENR: '01' })) db.update('NRIV', { OBJECT: 'ADRP', NRRANGENR: '01' }, { NRLEVEL: pad(adr, 20) });
  sys.agrCache.clear();
}

// What these people did in the two years, by month.
export function peopleWork(sys, c) {
  const { db } = sys, r = sys.rng.fork('legacy/work'), L = sys.legacy, months = []; for (let d = c.start; d <= c.end; d = addDays(d, 1)) if (d.endsWith('01')) months.push(d);
  const can = (u, t) => sys.allowed(u, t) || L.fire.includes(u) || u === L.sapAll || L.helpers.includes(u), does = (u, list, p = .9, to = c.end) => { for (const m of months) if (m <= to) for (const [t, n] of list) if (db.count('TSTC', { TCODE: t }) && can(u, t) && r.chance(p)) sys.use('T', t, u, m, r.int(1, n)); };
  for (const t of L.team) does(t.id, [['SE38', 60], ['SE80', 80], ['SE11', 40], ['SE16', 50], ['SM30', 12], ['SE09', 20], ['SM37', 15]], .8, t.to ?? c.end); does(L.sapAll, [['SE38', 30], ['SE16', 40], ['SE16N', 9], ['ME23N', 20], ['FB03', 30], ['MB51', 10], ['SM37', 12], ['FB50', 2]], .85);
  for (const u of L.helpers) does(u, [['SM37', 12], ['SE16', 9], ['SM30', 3]], .4);
  for (const u of L.fire) { does(u, [['SE16', 8], ['SM30', 3], ['ME22N', 2], ['FB02', 2]], .3); sys.use('T', 'SE16', u, c.end, 1); } for (const u of L.generic) does(u, [['MMBE', 160], ['MB51', 40], ['MB52', 30]], .95); for (const u of L.keyUsers) does(u, [['SM30', 5]], .3);
  for (const [u] of L.tech) if (![...sys.usage.keys()].some(k => k.split('|')[2] === u)) for (const m of months) sys.use('F', 'RFC_SYSTEM_INFO', u, m, r.int(60, 90));
  // Direct changes in tables with SE16N, when a month had to be closed. The change log of SE16N keeps them.
  const tabs = r.shuffle(['EKPO', 'MARC', 'LFB1', 'T001B', 'TVARVC', 'BSEG', 'KNKK', 'USR02'].filter(t => db.count(t))).slice(0, r.int(3, 5)), used = new Set(); L.edits = [];
  tabs.forEach(t => { for (let i = r.int(1, 3); i > 0; i--) { const m = r.pick(months); let d = r.chance(.7) ? addDays(m, r.int(0, 4)) : addDays(m, r.int(5, 27)); while (!weekday(d)) d = addDays(d, 1); if (d > c.end) continue; const time = `${pad(r.int(10, 21), 2)}${pad(r.int(0, 59), 2)}${pad(r.int(0, 59), 2)}`, ID = `${d}${time}`, u = r.pick([...L.fire, L.sapAll]); if (used.has(ID)) continue; used.add(ID); if (db.count('TSTC', { TCODE: 'SE16N' })) sys.use('T', 'SE16N', u, d, r.int(1, 4)); const row = db.query(`SELECT * FROM "${t}" ORDER BY rowid LIMIT 1 OFFSET ?`, r.int(0, Math.max(0, Math.min(400, db.count(t) - 1))))[0], keys = db.table(t).keys;
    db.insert('SE16N_CD_KEY', { ID, TAB: t, UNAME: u, SDATE: d, STIME: time, CLNTDEP: 'X' }); const value = keys.map(k => String(row[k]).padEnd(db.table(t).byName[k].len)).join(''); [['M', value.trimEnd()], ['M', value.trimEnd() + ' X']].forEach(([CHANGE_TYPE, v], p) => db.insert('SE16N_CD_DATA', { ID, POS: p + 1, CHANGE_TYPE, TAB: t, LENGTH: Math.min(9999, v.length) })); L.edits.push([ID, t, u, d]); } });
}
