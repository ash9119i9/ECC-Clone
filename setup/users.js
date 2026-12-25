// Users, addresses of persons, roles, authorizations and the transaction list.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { Rng, addDays, pad } from '../core/util.js';
import { TCODES as BASE_TCODES } from './tcodes.js';
import { staffing, keepSeats, administration } from './staff.js';
import { Ctx } from '../core/system.js';
import { AREAS, ORDER, has, merged } from '../areas/index.js';

export const luw = (sys, fn) => sys.inLuw ? fn() : sys.batch(fn);
// Filled by users(). The same object is sys.users.
export const USERS = {};

const FIRST = ('Aarti Abhijit Ajay Amruta Anil Anjali Arvind Ashwini Bhavesh Chaitanya Deepa Dinesh Gauri Girish Harish Hemant Indira Jayant Kalpana Kavita Kedar Lata Madhav Mahesh Manisha ' +
  'Meenal Milind Nandini Naresh Neeta Nikhil Omkar Pallavi Prakash Pravin Rahul Rekha Rohini Sachin Sandhya Sanjay Shilpa Shrikant Smita Subhash Sunita Suresh Tushar Uday Vandana Varsha Vikas Vinod Yogesh').split(' ');
const LAST = ('Agashe Bapat Bendre Bhagwat Bhide Chaudhari Chitale Dandekar Dange Deodhar Dixit Gadgil Ghate Gokhale Gore Hegde Inamdar Iyengar Jadhav Jagtap Kale Kamat Karve Kelkar Khare Kulkarni Lele Limaye ' +
  'Mahajan Mane Marathe Modak Nadkarni Naik Nair Oak Padhye Paranjpe Pathak Patwardhan Pendse Phadke Pillai Ranade Rane Sabnis Sane Sathe Shetty Shinde Soman Tambe Thakur Upadhye Vaidya Wagle').split(' ');
// [job, count, company, plant]. The order gives nothing away, because names are drawn at random.
const JOBS = [['buyer', 4, '1000', '1010'], ['planthead', 1, '1000', '1010'], ['planthead', 1, '2000', '2010'], ['findir', 1, '1000', ''], ['requester', 6, '1000', '1010'], ['requester', 2, '1000', '1020'], ['requester', 2, '2000', '2010'],
  ['warehouse', 4, '1000', '1010'], ['warehouse', 2, '1000', '1020'], ['warehouse', 2, '2000', '2010'], ['ap', 4, '1000', ''], ['controller', 1, '1000', ''], ['accountant', 1, '1000', ''], ['master', 2, '1000', ''],
  ['planner', 2, '1000', '1010'], ['basis', 2, '1000', ''], ['auditor', 1, '1000', '']];
const BASE_CLASS = { buyer: 'PURCHASING', planthead: 'MANAGEMENT', findir: 'MANAGEMENT', requester: 'PLANT', warehouse: 'STORES', ap: 'FINANCE', controller: 'FINANCE', accountant: 'FINANCE', master: 'MASTERDATA', planner: 'PLANT', basis: 'SUPER', auditor: 'AUDIT' };
const BASE_FUNCTION = { buyer: 'Purchase officer', planthead: 'Plant head', findir: 'Finance director', requester: 'Shop engineer', warehouse: 'Stores assistant', ap: 'Accounts payable', controller: 'Controller', accountant: 'General ledger accountant', master: 'Master data', planner: 'Production planner', basis: 'SAP Basis', auditor: 'Internal audit' };

// The people of one company. The same seed gives the same people, so master() and customizing() can name them as creators.
const cache = new Map();
export function roster(c) {
  const id = c.seed + '/' + (c.scale || ''); if (cache.has(id)) return cache.get(id);
  const r = new Rng(c.seed).fork('roster'), first = r.shuffle(FIRST), last = r.shuffle(LAST), ids = new Set(), people = []; let made = 0;
  const person = (job, bukrs, werks, x = {}) => {
    const f = first[made % first.length], l = last[made++ % last.length];
    let id = (f[0] + l).toUpperCase().slice(0, 12); if (ids.has(id)) id = (f.slice(0, 2) + l).toUpperCase().slice(0, 12); for (let n = 2, base = id.slice(0, 11); ids.has(id); n++) id = base + n; ids.add(id);
    return { id, first: f, last: l, job, bukrs, werks, created: '20140310', ...x };
  }, add = (...a) => { people.push(person(...a)); return people.at(-1); };
  const recent = d => d >= '20230601' && d.slice(4) < '1101' ? '2024' + d.slice(4) : d; // people also came in the year before the period
  const day = (a, b) => addDays(`${r.int(a, b)}0101`, r.int(0, 360));
  for (const [job, n, bukrs, werks] of [...JOBS, ...AREAS.flatMap(a => typeof a.jobs === 'function' ? a.jobs(c) : a.jobs || [])]) for (let i = 0; i < n; i++) add(job, bukrs, werks, { created: i === 0 && (r.chance(0.7) || ['master', 'basis', 'buyer'].includes(job)) || ['findir', 'controller'].includes(job) ? addDays('20140310', r.int(0, 25)) : recent(day(2015, 2023)) });
  // People who left or moved. Their users are still there.
  const gone = [['master', '1000', '', 20140312], ['basis', '1000', '', 20140303], ...r.shuffle([['buyer', '1000', '1010'], ['ap', '1000', ''], ['requester', '1000', '1010'], ['warehouse', '1000', '1020'], ['requester', '2000', '2010']]).slice(0, r.int(1, 4))];
  for (const [job, bukrs, werks, created] of gone) {
    const from = String(created || day(2015, 2019)); add(job, bukrs, werks, { created: from, lastLogon: addDays(from, r.int(1100, created ? 3300 : 1800)), locked: r.chance(0.35) });
  }
  // Those who come, go and change jobs during the two years
  people.plan = staffing(c, people, (like, created) => person(like.job, like.bukrs, like.werks, { created }));
  cache.set(id, people); return people;
}
// Who would have created master data or settings on that day.
export function creator(c, r, date, job) {
  const all = roster(c).filter(p => p.job === job), now = all.filter(p => p.created <= date && (!p.lastLogon || date <= p.lastLogon));
  return r.pick(now.length ? now : [all.toSorted((a, b) => a.created < b.created ? -1 : 1)[0]]).id;
}

/* run: transactions the jobs need. show: display transactions people really use, the simulation should record some use of each.
   idle: transactions that may be planted in the role and are never run by anybody. auth: other authorizations. */
const BASE_ROLES = {
  Z_MM_REQUESTER: { text: 'Purchase requisitions and service entry', jobs: ['requester'], run: 'ME51N ML81N', show: 'ME53N ME23N MMBE', idle: 'ME5A MB21 MB25 ME2K',
    auth: { M_BANF_BSA: { ACTVT: '01 02 03', BSART: 'NB' }, M_BANF_WRK: { ACTVT: '01 02 03', WERKS: '$WERKS' }, M_BANF_EKG: { ACTVT: '01 02 03', EKGRP: '*' }, M_BEST_EKO: { ACTVT: '03', EKORG: '1000' }, M_BEST_BSA: { ACTVT: '03', BSART: '*' }, M_MATE_WRK: { ACTVT: '03', WERKS: '$WERKS' } } },
  Z_MM_BUYER: { text: 'Purchase orders and info records', jobs: ['buyer'], run: 'ME21N ME22N ME12 ME23N', show: 'ME2L ME2N ME2M ME13 ME53N ME11 MK03', idle: 'ME31K ME32K ME41 ME47 ME49 ME57 ME59N ME01 ME0M ME61 ME1L MEKE ME80FN MEMASSPO',
    auth: { M_BEST_BSA: { ACTVT: '01 02 03', BSART: 'NB FO ZIMP' }, M_BEST_EKO: { ACTVT: '01 02 03', EKORG: '1000' }, M_BEST_EKG: { ACTVT: '01 02 03', EKGRP: '001 002 003 004' }, M_BEST_WRK: { ACTVT: '01 02 03', WERKS: '*' }, M_EINF_EKO: { ACTVT: '01 02 03', EKORG: '1000' }, M_BANF_WRK: { ACTVT: '03', WERKS: '*' } } },
  Z_MM_PO_RELEASE_PH: { text: 'Release of purchase orders, plant head', jobs: ['planthead'], run: 'ME29N ME23N', show: 'ME2N', idle: 'ME28 ME54N ME55 ME2K',
    auth: { M_EINK_FRG: { FRGCO: 'PH', FRGGR: '01' }, M_BEST_EKO: { ACTVT: '02 03', EKORG: '1000' }, M_BEST_BSA: { ACTVT: '02 03', BSART: '*' }, M_BEST_WRK: { ACTVT: '02 03', WERKS: '*' } } },
  Z_MM_PO_RELEASE_FD: { text: 'Release of purchase orders, finance director', jobs: ['findir'], run: 'ME29N ME23N', show: 'ME2N FBL1N', idle: 'ME28 ME55 S_ALR_87012082 FK10N',
    auth: { M_EINK_FRG: { FRGCO: 'FD', FRGGR: '01' }, M_BEST_EKO: { ACTVT: '02 03', EKORG: '1000' }, M_BEST_BSA: { ACTVT: '02 03', BSART: '*' }, F_BKPF_BUK: { ACTVT: '03', BUKRS: '1000 2000' } } },
  Z_MM_WAREHOUSE: { text: 'Goods movements and stock overview', jobs: ['warehouse'], run: 'MIGO ML81N', show: 'MB51 MB52 MMBE', idle: 'MI01 MI04 MI07 MI20 MB1A MB1B MB1C MB90 MBST MBRL MB24',
    auth: { M_MSEG_BWA: { ACTVT: '01 03', BWART: '101 102 122 161 201 202 261 262 311 411 541 551 561 701 702' }, M_MSEG_WWA: { ACTVT: '01 03', WERKS: '$WERKS' }, M_MSEG_BWE: { ACTVT: '01', BWART: '101 102 122 161' }, M_MSEG_WWE: { ACTVT: '01', WERKS: '$WERKS' }, M_MATE_WRK: { ACTVT: '03', WERKS: '$WERKS' }, M_BEST_EKO: { ACTVT: '03', EKORG: '1000' } } },
  Z_FI_AP_INVOICE: { text: 'Vendor invoices', jobs: ['ap'], run: 'MIRO MR8M MRBR MRKO FB60 FBL1N', show: 'MIR4 FB03 FK03 ME23N', idle: 'MIR7 MIRA MR90 MIR5 MIR6 FB65 FV60 F-43 FB02 FK10N',
    auth: { M_RECH_BUK: { ACTVT: '01 02 03', BUKRS: '1000 2000' }, M_RECH_WRK: { ACTVT: '01 03 77', WERKS: '*' }, M_RECH_EKG: { ACTVT: '02 03', EKGRP: '*' }, M_RECH_SPG: { ACTVT: '02', ZAHLS: 'R' }, F_BKPF_BUK: { ACTVT: '01 02 03', BUKRS: '1000 2000' }, F_BKPF_KOA: { ACTVT: '01 02 03', KOART: 'K S' }, F_LFA1_BUK: { ACTVT: '03', BUKRS: '1000 2000' } } },
  Z_FI_AP_PAYMENT: { text: 'Outgoing payments', jobs: ['ap'], run: 'F110 F-53 F-44 FBL1N', show: 'FB03', idle: 'F-58 F-48 FBZ5 FCH5 FBRA S_ALR_87012078 S_ALR_87012103',
    auth: { F_REGU_BUK: { BUKRS: '1000 2000', FBTCH: '02 03 11 12 13 14 15 21 23 25' }, F_REGU_KOA: { KOART: 'K', FBTCH: '02 03 11 12 13 14 15 21 23 25' }, F_BKPF_BUK: { ACTVT: '01 03', BUKRS: '1000 2000' }, F_BKPF_KOA: { ACTVT: '01 03', KOART: 'K S' } } },
  Z_FI_GL_CLOSING: { text: 'General ledger and period end', jobs: ['controller', 'accountant'], run: 'FB50 FB08 OB52 MR11 F.13 MMPV F.16 F.07', show: 'FBL3N FB03 FS10N MB5S KSB1 S_ALR_87012277', idle: 'F-02 F-03 FBD1 F.05 F.14 F.80 FS00 AB01 KB11N KB61 KSU5 MMRV S_ALR_87012357',
    auth: { F_BKPF_BUK: { ACTVT: '01 02 03', BUKRS: '1000 2000' }, F_BKPF_KOA: { ACTVT: '01 02 03', KOART: 'S' }, F_BKPF_BLA: { ACTVT: '01 03', BRGRU: '*' }, S_TABU_DIS: { ACTVT: '02 03', DICBERCLS: 'FC31' }, M_MATE_PER: { AKTPR: '01', BUKRS: '1000 2000' }, K_CSKS: { ACTVT: '03', KOKRS: '1000', KOSTL: '*' } } },
  Z_MD_VENDOR: { text: 'Vendor master', jobs: ['master'], run: 'FK01 FK02 FK05', show: 'FK03 XK03', idle: 'FK06 FK08 FK09 XK05 XK06 XK99 FI01',
    auth: { F_LFA1_APP: { ACTVT: '01 02 03 05 08', APPKZ: 'F M' }, F_LFA1_BUK: { ACTVT: '01 02 03 05', BUKRS: '1000 2000' }, F_LFA1_GRP: { ACTVT: '01 02 03', KTOKK: 'ZDOM ZIMP ZSRV ZONE' }, M_LFM1_EKO: { ACTVT: '01 02 03', EKORG: '1000' }, F_BNKA_MAN: { ACTVT: '01 02 03' } } },
  Z_MD_MATERIAL: { text: 'Material master', jobs: ['master'], run: 'MM02', show: 'MM01 MM03 MM04', idle: 'MM06 MM17 MM50 MMAM',
    auth: { M_MATE_STA: { ACTVT: '01 02 03 08', STATM: '*' }, M_MATE_WRK: { ACTVT: '01 02 03', WERKS: '*' }, M_MATE_MAR: { ACTVT: '01 02 03', BEGRU: '*' }, M_MATE_BUK: { ACTVT: '01 02 03', BUKRS: '1000 2000' } } },
  Z_PP_PLANNER: { text: 'Material planning', jobs: ['planner'], run: 'ME51N', show: 'MD04 ME53N MMBE', idle: 'MD01 MD02 MD06 MD07 MD11 ME5A',
    auth: { M_BANF_BSA: { ACTVT: '01 02 03', BSART: 'NB' }, M_BANF_WRK: { ACTVT: '01 02 03', WERKS: '$WERKS' }, M_MTDI_ORG: { MDAKT: 'B D E', WERKS: '$WERKS', DISPO: '*' }, M_MATE_WRK: { ACTVT: '03', WERKS: '$WERKS' } } },
  Z_CA_BASIC: { text: 'Basic rights for every user', jobs: ['*'], run: 'SESSION_MANAGER SU53 SU3 SP02 SBWP', show: '', idle: '', auth: { S_USER_PRO: { ACTVT: '03', PROFILE: 'T-R8*' }, S_GUI: { ACTVT: '61' } } },
  Z_BC_BASIS: { text: 'System administration', jobs: ['basis'], run: '', show: 'SU01 PFCG SM37 SM59 STMS ST22 SM21 WE02 SM12 SM13 SP01 SPRO SM04 SM35 SM58', idle: 'SE38 SM30 SCC4 RZ10 SPAM SM19 SM20 WE19 BD87 ST03N',
    auth: { S_USER_GRP: { ACTVT: '01 02 03 05', CLASS: '*' }, S_USER_AGR: { ACTVT: '01 02 03 22', ACT_GROUP: 'Z*' }, S_ADMI_FCD: { S_ADMI_FCD: '*' }, S_BTCH_ADM: { BTCADMIN: 'Y' }, S_TRANSPRT: { ACTVT: '*', TTYPE: '*' }, S_RFC_ADM: { ACTVT: '01 02 03', RFCTYPE: '*', RFCDEST: '*', ICF_VALUE: '*' }, S_TABU_DIS: { ACTVT: '03', DICBERCLS: '*' } } },
  Z_CA_AUDIT_DISPLAY: { text: 'Display access for internal audit', jobs: ['auditor'], run: 'ME23N FBL1N', show: 'FB03 FBL3N SE16', idle: 'SUIM SE16N FK04 ME04 SU01D MB5B',
    auth: { F_BKPF_BUK: { ACTVT: '03', BUKRS: '1000 2000' }, F_BKPF_KOA: { ACTVT: '03', KOART: '*' }, M_BEST_EKO: { ACTVT: '03', EKORG: '1000' }, S_TABU_DIS: { ACTVT: '03', DICBERCLS: '*' } } },
  Z_IF_WMS: { text: 'Interface user of the warehouse system', jobs: ['wms'], run: 'MIGO', show: '', idle: '',
    auth: { S_RFC: { ACTVT: '16', RFC_TYPE: 'FUGR', RFC_NAME: 'MB_BUS2017 EDIN SYST ARFC ERFC' }, B_ALE_RECV: { EDIMES: 'WMMBXY MBGMCR' }, M_MSEG_BWA: { ACTVT: '01', BWART: '101 201 261 311 701 702' }, M_MSEG_WWA: { ACTVT: '01', WERKS: '$WERKS' }, M_MSEG_BWE: { ACTVT: '01', BWART: '101' }, M_MSEG_WWE: { ACTVT: '01', WERKS: '*' } } },
  Z_BC_BATCH: { text: 'Background processing', jobs: ['batch'], run: '*', show: '', idle: '',
    auth: { S_BTCH_JOB: { JOBACTION: 'RELE', JOBGROUP: '*' }, S_BTCH_NAM: { BTCUNAME: 'BATCHUSER' }, S_PROGRAM: { P_ACTION: 'SUBMIT VARIANT', P_GROUP: '*' }, S_SPO_DEV: { SPODEVICE: '*' }, F_REGU_BUK: { BUKRS: '1000 2000', FBTCH: '02 11 21 25' } } },
};
// Fields of the authorization objects, for TOBJ. Those not listed take the fields used above.
const OBJ_CLASS = { S: 'BC_A', M: 'MM_E', F: 'FI', K: 'CO', B: 'BC_Z', V: 'SD', A: 'AM' };
const OBJ_FIELDS = { S_TCODE: ['TCD'], S_TABU_DIS: ['DICBERCLS', 'ACTVT'], M_EINK_FRG: ['FRGGR', 'FRGCO'], S_DEVELOP: ['DEVCLASS', 'OBJTYPE', 'OBJNAME', 'P_GROUP', 'ACTVT'], S_TRANSPRT: ['TTYPE', 'ACTVT'], S_RFC: ['RFC_TYPE', 'RFC_NAME', 'ACTVT'], S_BTCH_JOB: ['JOBGROUP', 'JOBACTION'], S_PROGRAM: ['P_GROUP', 'P_ACTION'], F_REGU_KOA: ['KOART', 'FBTCH'], F_REGU_BUK: ['BUKRS', 'FBTCH'], M_MTDI_ORG: ['MDAKT', 'WERKS', 'DISPO'], S_RFC_ADM: ['ACTVT', 'RFCTYPE', 'RFCDEST', 'ICF_VALUE'] };
const words = s => s ? s.split(' ') : [];
// Transactions every system has, where no role names them
const MORE = `SPRO|Customizing - Edit Project|SAPLS_IMG_TOOL_5|100
SM35|Batch Input Monitoring|SAPMSBDC_CC|1000
SM58|Asynchronous RFC Error Log|RSARFCRD|1000
SM04|User List|RSM04000_ALV|1000
SMQ1|qRFC Monitor (Outbound Queue)|RSTRFCM1|1000
SE37|ABAP Function Modules|RSFUNCTIONBUILDER|1000
SE24|ABAP Class Builder|SEO_STARTUP|1000
FBB1|Post Foreign Currency Valn|SAPMF05A|100
FBD5|Realize Recurring Entry|SAPMF05A|125
FD01|Create Customer (Accounting)|SAPMF02D|105
SESSION_MANAGER|Session Manager Menu Tree Display|SAPLSMTR_NAVIGATION|100
SP01|Output Controller|RSPOSP01NR|2000
SP02|Display Spool Requests|RSPOSP01NR|101
SBWP|SAP Business Workplace|SAPMSSO0|1000`.split('\n').map(l => l.split('|'));
export const VENDOR_TCODES = ['FK01', 'FK02', 'XK01', 'XK02', 'MK01', 'MK02'], PAY_TCODES = ['F110', 'F-53', 'F-58', 'F-48'], PO_TCODES = ['ME21N', 'ME22N', 'ME59N'], RELEASE_TCODES = ['ME29N', 'ME28'];

// Is a role made by an area that this build leaves out (ECC_AREAS, ECC_EDGES)? With all areas in the build the answer is always no, so a wrong role name stops the build.
const leftOut = role => ORDER.filter(n => !has(n) || (n === 'edges' && process.env.ECC_EDGES)).some(n => { const dir = new URL(`../areas/${n}/`, import.meta.url); return existsSync(dir) && readdirSync(dir).some(f => f.endsWith('.js') && readFileSync(new URL(f, dir), 'utf8').includes(`${role}: {`)); });
export function users(sys, c) {
  const TCODES = { ...merged('tcodes'), ...BASE_TCODES }, ROLES = structuredClone({ ...BASE_ROLES, ...merged('roles') }), FUNCTION = { ...BASE_FUNCTION, ...merged('jobTitles') }, CLASS = { ...BASE_CLASS, ...merged('jobClasses') };
  // Areas may add transactions to existing roles, two of them also to the same one
  for (const a of AREAS) for (const [n, t] of Object.entries(a.moreTcodes || {})) if (ROLES[n]) ROLES[n].run += ' ' + t; else if (!leftOut(n)) throw new Error(`moreTcodes of ${a.name}: role ${n} is not defined`);
  const { db } = sys, r = sys.rng.fork('users'), people = roster(c), plan = people.plan, joiners = plan.map(p => p.joiner), end = c.end, truth = t => sys.truth?.push({ sub: 'access', ...t });
  luw(sys, () => {
    // Transactions and authorization objects. The landscape part may have written some already.
    for (const [t, x] of Object.entries(TCODES)) if (!db.count('TSTC', { TCODE: t })) { db.insert('TSTC', { TCODE: t, PGMNA: x.pgm, DYPNO: x.dynpro }); db.insert('TSTCT', { SPRSL: 'E', TCODE: t, TTEXT: x.text }); }
    for (const [TCODE, TTEXT, PGMNA, DYPNO] of MORE) if (!db.count('TSTC', { TCODE })) { db.insert('TSTC', { TCODE, PGMNA, DYPNO }); db.insert('TSTCT', { SPRSL: 'E', TCODE, TTEXT }); }
    const objs = new Map(Object.entries(OBJ_FIELDS)); const obj = (o, f) => objs.has(o) || objs.set(o, f);
    for (const x of Object.values(TCODES)) if (x.obj) obj(x.obj, x.fields.map(f => f[0]));
    for (const x of Object.values(ROLES)) for (const [o, f] of Object.entries(x.auth)) obj(o, Object.keys(f));
    for (const [o, f] of objs) if (!db.count('TOBJ', { OBJCT: o })) db.insert('TOBJ', { OBJCT: o, OCLSS: o === 'S_TCODE' || o === 'S_RFC' ? 'AAAB' : OBJ_CLASS[o[0]], BNAME: 'SAP', ...Object.fromEntries(f.map((n, i) => ['FIEL' + (i + 1), n])) });
    for (const [t, x] of Object.entries(TCODES)) if (x.obj) for (const [f, v] of x.fields) db.insert('USOBT_C', { NAME: t, TYPE: 'TR', OBJECT: x.obj, FIELD: f, LOW: v || { BUKRS: '$BUKRS', WERKS: '$WERKS', EKORG: '$EKORG', EKGRP: '$EKGRP' }[f] || '', MODIFIER: 'SAP', MODDATE: '20140303' });

    // Roles
    const basis = d => creator(c, r, d, 'basis'), idleUsed = new Set(), planted = [], roleT = {}, roleOn = {};
    const names = Object.keys(ROLES), withIdle = names.filter(n => ROLES[n].idle); let left = r.int(11, 19);
    const idle = Object.fromEntries(names.map(n => [n, []]));
    for (const n of r.shuffle(withIdle)) { const k = Math.min(left, r.int(0, 3)); idle[n] = r.shuffle(words(ROLES[n].idle)).slice(0, k); left -= k; }
    names.forEach((n, i) => {
      const x = ROLES[n], created = addDays('20140305', i < 9 || n === 'Z_CA_BASIC' ? r.int(0, 20) : r.int(30, 900)), changed = addDays(created, r.int(200, 2800)), tcodes = r.shuffle([...new Set([...words(x.run), ...words(x.show), ...idle[n]])]).toSorted();
      roleT[n] = tcodes; roleOn[n] = created; idle[n].forEach(t => { idleUsed.add(t); planted.push([n, t]); });
      const cu = basis(created), ch = basis(changed);
      db.insert('AGR_DEFINE', { AGR_NAME: n, CREATE_USR: cu, CREATE_DAT: created, CREATE_TIM: '113000', CHANGE_USR: ch, CHANGE_DAT: changed, CHANGE_TIM: '161500' });
      db.insert('AGR_TEXTS', { AGR_NAME: n, SPRAS: 'E', LINE: 0, TEXT: x.text });
      let k = 0, au = 0; const pro = 'T-R8' + pad(550001 + i * 7, 6);
      const row = (o, a, f, low) => db.insert('AGR_1251', { AGR_NAME: n, COUNTER: ++k, OBJECT: o, AUTH: a, FIELD: f, LOW: low, MODIFIED: o === 'S_TCODE' ? 'S' : 'M', NODE: k });
      const auth = () => `${pro}${pad(au++, 2)}`;
      const ta = auth(); for (const t of tcodes) { row('S_TCODE', ta, 'TCD', t); if (t !== '*') db.insert('AGR_TCODES', { AGR_NAME: n, TYPE: 'TR', TCODE: t, DIRECT: 'X' }); }
      for (const [o, f] of Object.entries(x.auth)) { const a = auth(); for (const [fn, v] of Object.entries(f)) for (const w of words(v)) row(o, a, fn, w === '$WERKS' ? '$WERKS' : w); }
      if (Object.values(x.auth).some(f => Object.values(f).includes('$WERKS'))) ['1010', '1020', '2010'].forEach((w, j) => db.insert('AGR_1252', { AGR_NAME: n, COUNTER: j + 1, VARBL: '$WERKS', LOW: w }));
      x.profile = pro;
    });

    // Users and what they may do
    const grants = new Map(), later = (a, b) => a > b ? a : b, grant = (u, role, from, to = '99991231') => { grants.get(u).set(role, [later(from, roleOn[role]), to]); }, forJob = (n, job) => ROLES[n].jobs.includes(job) || ROLES[n].jobs[0] === '*' && !['batch', 'wms'].includes(job);
    const tech = [{ id: 'BATCHUSER', job: 'batch', type: 'B', created: '20140310', first: '', last: 'Background processing' }, { id: 'WMSUSER', job: 'wms', type: 'C', created: '20190612', first: '', last: 'Warehouse system interface' }];
    for (const p of [...people, ...joiners, ...tech]) { grants.set(p.id, new Map()); for (const n of names) if (forJob(n, p.job)) grant(p.id, n, p.created); }
    // Those who change jobs get the new roles. Some keep the old ones, nobody takes them away.
    const events = new Map(plan.flatMap(p => [[p.leaver.id, p], [p.joiner.id, p], ...(p.mover ? [[p.mover.id, p]] : [])])), oldOnly = new Map();
    for (const p of plan) {
      if (p.how === 'closed') for (const [n, [from]] of grants.get(p.leaver.id)) grant(p.leaver.id, n, from, p.last);
      if (!p.mover) continue; const mine = grants.get(p.mover.id), before = [...mine.keys()], now = names.filter(n => forJob(n, p.leaver.job)), t = new Set(now.flatMap(n => roleT[n]));
      oldOnly.set(p, new Set(before.filter(n => !now.includes(n)).flatMap(n => roleT[n]).filter(x => !t.has(x))));
      for (const n of now) if (!mine.has(n)) grant(p.mover.id, n, p.date); if (!p.keeps) for (const n of before) if (!now.includes(n)) grant(p.mover.id, n, mine.get(n)[0], addDays(p.date, p.late));
    }
    // Conflicts: one person who can do both halves of something that needs two people.
    const active = job => r.shuffle(people.filter(p => p.job === job && !p.lastLogon && !events.has(p.id)));
    const kinds = r.shuffle([['ap', 'Z_MD_VENDOR'], ['master', 'Z_FI_AP_PAYMENT'], ['buyer', 'Z_MM_PO_RELEASE_PH'], ['planthead', 'Z_MM_BUYER'], ['controller', 'Z_MD_VENDOR+Z_FI_AP_PAYMENT']]).slice(0, r.int(2, 4));
    for (const [job, roles] of kinds) { const p = active(job)[0]; for (const n of roles.split('+')) grant(p.id, n, addDays('20180101', r.int(0, 2400))); }

    let adr = 500; const start = c.start, clock = () => `${pad(r.int(8, 18), 2)}${pad(r.int(0, 59), 2)}${pad(r.int(0, 59), 2)}`;
    for (const p of [...people, ...joiners, ...tech, { id: 'DDIC', job: 'sap', type: 'A', created: '20140303', first: '', last: 'DDIC' }, { id: 'SAP*', job: 'sap', type: 'A', created: '20140303', first: '', last: 'SAP*' }].toSorted((a, b) => a.created + a.id < b.created + b.id ? -1 : 1)) {
      const e = events.get(p.id), left = e?.leaver === p ? e : null, nr = pad(++adr, 10), trdat = left ? left.last : p.lastLogon || addDays(end, p.job === 'sap' ? -r.int(20, 200) : -r.int(0, 9)), by = p.job === 'sap' ? 'SAP*' : basis(p.created);
      db.insert('USR02', { BNAME: p.id, GLTGV: p.created, GLTGB: left?.how === 'closed' ? left.last : '99991231', USTYP: p.type || 'A', CLASS: CLASS[e?.mover === p ? e.leaver.job : p.job] || (p.job === 'sap' ? 'SUPER' : 'TECHNICAL'), UFLAG: p.locked || left?.how === 'locked' ? 64 : 0, ANAME: by === p.id ? 'SAP*' : by, ERDAT: p.created, TRDAT: trdat, LTIME: clock(),
        CODVN: 'H', PWDCHGDATE: later(p.created, addDays(trdat, -r.int(4, 85))), PWDSTATE: 0 });
      db.insert('USR21', { BNAME: p.id, PERSNUMBER: nr, ADDRNUMBER: p.bukrs === '2000' ? '0000000002' : '0000000001', KOSTL: '', IDADTYPE: 0 });
      db.insert('ADRP', { PERSNUMBER: nr, DATE_FROM: '00010101', DATE_TO: '99991231', NAME_FIRST: p.first, NAME_LAST: p.last, NAME_TEXT: `${p.first} ${p.last}`.trim(), PROFESSION: FUNCTION[e?.mover === p ? e.leaver.job : p.job] || '', LANGU: 'E', NAMCOUNTRY: 'IN', MC_NAMEFIR: p.first.toUpperCase(), MC_NAMELAS: p.last.toUpperCase().slice(0, 25), PERSORIGIN: 'SU01' });
      if (p.job === 'sap') { db.insert('UST04', { BNAME: p.id, PROFILE: 'SAP_ALL' }); continue; }
      for (const [n, [from, to]] of grants.get(p.id)) { db.insert('AGR_USERS', { AGR_NAME: n, UNAME: p.id, FROM_DAT: from, TO_DAT: to, CHANGE_DAT: to < end ? to : from, CHANGE_TIM: clock() }); if (to >= end) db.insert('UST04', { BNAME: p.id, PROFILE: ROLES[n].profile }); }
      if (trdat < start) truth({ kind: 'USER_INACTIVE', key: p.id, objects: [p.id], fact: `Last logon ${trdat}, before the two years of history. ${p.locked ? 'The user is locked but still has roles.' : 'The user is not locked and still has roles.'}`, expected: trdat, note: 'USR02-TRDAT' });
    }
    if (db.count('NRIV', { OBJECT: 'ADRP', NRRANGENR: '01' })) db.update('NRIV', { OBJECT: 'ADRP', NRRANGENR: '01' }, { NRLEVEL: adr });

    for (const [u, g] of grants) {
      const has = list => list.filter(t => [...g.keys()].some(n => roleT[n].includes(t) || roleT[n].includes('*')));
      const v = has(VENDOR_TCODES), pay = has(PAY_TCODES), po = has(PO_TCODES), rel = has(RELEASE_TCODES), all = u === 'BATCHUSER';
      const facts = [v.length && pay.length && `can create or change vendors (${v.join(', ')}) and pay them (${pay.join(', ')})`, po.length && rel.length && `can create or change purchase orders (${po.join(', ')}) and release them (${rel.join(', ')})`].filter(Boolean);
      if (facts.length) truth({ kind: 'SOD_CONFLICT', key: u, objects: [u, ...g.keys()], fact: all ? `Background user ${u} may start every transaction (S_TCODE = *)` : `${u} ${facts.join('; ')}`, expected: 'conflict', note: all ? 'Technical user, not one of the planted people. Reporting it is right, missing it is minor.' : '' });
    }
    for (const [n, t] of planted) truth({ kind: 'ROLE_UNUSED_TCODE', key: `${n}/${t}`, objects: [n, t], fact: `Role ${n} contains ${t}, which nobody with this role ran in the two years`, expected: 'remove', note: 'AGR_1251 S_TCODE' });

    const ids = (job, w) => people.filter(p => p.job === job && !p.lastLogon && (!w || p.werks === w)).map(p => p.id);
    for (const k of Object.keys(USERS)) delete USERS[k];
    Object.assign(USERS, {
      buyers: ids('buyer'), plantHead: { 1000: ids('planthead', '1010')[0], 2000: ids('planthead', '2010')[0] }, financeDirector: ids('findir')[0], requesters: ids('requester'), requestersByPlant: Object.fromEntries(['1010', '1020', '2010'].map(w => [w, ids('requester', w)])),
      warehouse: Object.fromEntries(['1010', '1020', '2010'].map(w => [w, ids('warehouse', w)])), ap: ids('ap'), controller: ids('controller')[0], accountant: ids('accountant')[0], masterData: ids('master'), planners: ids('planner'), auditor: ids('auditor')[0], basis: ids('basis')[0], basisTeam: ids('basis'), batch: 'BATCHUSER', wms: 'WMSUSER',
      by: Object.fromEntries([...new Set(people.map(p => p.job))].map(j => [j, ids(j)])), // users by job, also for the areas
    });
    // Its own copy, so a second system in the same process does not change it.
    sys.users = structuredClone(USERS); sys.dormant = new Set(people.filter(p => p.lastLogon).map(p => p.id)); /* their users are still there, nobody logs on with them */ sys.unusedTcodes = [...idleUsed].toSorted(); sys.agrCache.clear();
    sys.displayTcodes = {}; for (const n of names) for (const t of words(ROLES[n].show)) if (!idleUsed.has(t)) (sys.displayTcodes[t] ??= new Set()), people.filter(p => !p.lastLogon && grants.get(p.id).has(n)).forEach(p => sys.displayTcodes[t].add(p.id));
    for (const t in sys.displayTcodes) sys.displayTcodes[t] = [...sys.displayTcodes[t]];
    keepSeats(sys, plan, p => oldOnly.get(p), () => sys.displayTcodes);
    administration(sys, c, (...a) => new Ctx(sys, ...a), basis);
  });
}
