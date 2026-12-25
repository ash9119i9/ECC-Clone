// What the administrators see: change pointers, application log, transport system, change document and archiving objects, and the settings behind the permission checks.
import { addDays, pad, weekday } from '../../core/util.js';
import { pack } from '../../connector/clusters.js';
import { put, lines } from '../kit.js';

const E = { SPRAS: 'E' }, L1 = { LANGU: 'E' };
const ACTIVITIES = lines(`01|Create or generate
02|Change
03|Display
04|Print, edit messages
05|Lock
06|Delete
07|Activate, generate
08|Display change documents
09|Display prices
10|Post
16|Execute
21|Transport
22|Enter, Include, Assign
23|Maintain
24|Archive
43|Release
50|Move
60|Import
61|Export
70|Administer
75|Remove
76|Enter
77|Pre-enter
78|Assign
85|Reverse
A3|Change status
F4|Look up`);
const CLASSES = lines(`AAAB|Cross-application Authorization Objects
AM|Asset Accounting
BC_A|Basis: Administration
BC_C|Basis - Development Environment
BC_Z|Basis - Central Functions
CO|Controlling
CV|Document Management
FI|Financial Accounting
HR|Human Resources
LO|Logistics - General
MM_B|Materials Management: Inventory Management
MM_E|Materials Management: Purchasing
MM_G|Materials Management: Master Data
MM_R|Materials Management: Invoice Verification
MM_W|Materials Management: Warehouse Management
PM|Plant Maintenance
PP|Production Planning
QA|Quality Management
SD|Sales and Distribution`);
const classOf = o => (/^S_DEVELOP|^S_TRANSPRT|^S_PROGRAM/.test(o) ? 'BC_C' : /^M_(MSEG|ISEG|MRES)/.test(o) ? 'MM_B' : /^M_MATE/.test(o) ? 'MM_G' : /^M_RECH/.test(o) ? 'MM_R' : /^M_/.test(o) ? 'MM_E' : /^L_/.test(o) ? 'MM_W' : /^I_/.test(o) ? 'PM' : /^C_/.test(o) ? 'PP' : /^Q_/.test(o) ? 'QA' : /^P/.test(o) ? 'HR' : '');
const OBJTEXT = Object.fromEntries(lines(`S_TCODE|Transaction Code Check at Transaction Start
S_RFC|Authorization Check for RFC Access
S_TABU_DIS|Table Maintenance (using standard tools such as SM30)
S_DEVELOP|ABAP Workbench
S_TRANSPRT|Transport Organizer
S_PROGRAM|ABAP: Program Flow Checks
S_BTCH_JOB|Background Processing: Operations on Background Jobs
S_BTCH_ADM|Background Processing: Background Administrator
S_BTCH_NAM|Background Processing: Background User Name
S_USER_GRP|User Master Maintenance: User Groups
S_USER_AGR|Authorizations: Role Check
S_USER_PRO|User Master Maintenance: Authorization Profile
S_ADMI_FCD|System Authorizations
S_SPO_ACT|Spool: Actions
S_SPO_DEV|Spool: Device authorizations
S_ARCHIVE|Archiving
S_GUI|Authorization for GUI activities
S_IDOCCTRL|WFEDI: General Access to IDoc Functions
S_RFC_ADM|Administration for RFC Destination
S_RZL_ADM|CCMS: System Administration
B_ALE_RECV|ALE/EDI: Receiving IDocs via RFC
F_BKPF_BUK|Accounting Document: Authorization for Company Codes
F_BKPF_KOA|Accounting Document: Authorization for Account Types
F_BKPF_BLA|Accounting Document: Authorization for Document Types
F_LFA1_BUK|Vendor: Authorization for Company Codes
F_LFA1_APP|Vendor: Application Authorization
F_LFA1_GRP|Vendor: Account Group Authorization
F_KNA1_BUK|Customer: Authorization for Company Codes
F_KNA1_APP|Customer: Application Authorization
F_REGU_BUK|Automatic Payment: Activity Authorization for Company Codes
F_REGU_KOA|Automatic Payment: Activity Authorization for Account Types
F_SKA1_BUK|G/L Account: Authorization for Company Codes
F_KNKA_KKB|Credit Management: Authorization for Credit Control Area
M_BEST_BSA|Document Type in Purchase Order
M_BEST_EKG|Purchasing Group in Purchase Order
M_BEST_EKO|Purchasing Organization in Purchase Order
M_BEST_WRK|Plant in Purchase Order
M_BANF_BSA|Document Type in Purchase Requisition
M_BANF_EKG|Purchasing Group in Purchase Requisition
M_BANF_WRK|Plant in Purchase Requisition
M_EINK_FRG|Release Code and Group (Purchasing)
M_MATE_WRK|Material Master: Plants
M_MATE_STA|Material Master: Maintenance Statuses
M_MATE_BUK|Material Master: Company Codes
M_MSEG_BWA|Goods Movements: Movement Type
M_MSEG_BWE|Goods Receipt for Purchase Order: Movement Type
M_MSEG_WWA|Goods Movements: Plant
M_MSEG_WWE|Goods Receipt for Purchase Order: Plant
M_RECH_WRK|Invoices: Plant
M_RECH_BUK|Invoices: Company Code
M_RECH_SPG|Invoices: Blocking Reasons
V_VBAK_AAT|Sales Document: Authorization for Sales Document Types
V_VBAK_VKO|Sales Document: Authorization for Sales Areas
V_VBRK_FKA|Billing: Authorization for Billing Types
V_VBRK_VKO|Billing: Authorization for Sales Organizations
V_LIKP_VST|Delivery: Authorization for Shipping Points
K_CSKS|CO-CCA: Cost Center Master
K_ORDER|CO-OPA: General Authorization Object for Internal Orders
P_ORGIN|HR: Master Data
PLOG|Personnel Planning`));
const ORG = lines(`BUKRS|Company code
WERKS|Plant
EKORG|Purchasing organization
EKGRP|Purchasing group
VKORG|Sales organization
VTWEG|Distribution channel
SPART|Division
VSTEL|Shipping point
KOKRS|Controlling area
KKBER|Credit control area
GSBER|Business area
IWERK|Maintenance planning plant
SWERK|Maintenance plant
LGNUM|Warehouse number
LGORT|Storage location
PERSA|Personnel area
PLVAR|Plan version
ERKRS|Operating concern
TPLST|Transportation planning point`);
const CDTEXT = { MATERIAL: 'Material', KRED: 'Vendor', DEBI: 'Customer', EINKBELEG: 'Purchasing document', BANF: 'Purchase requisition', BELEG: 'Accounting document', INCOMINGINVOICE: 'Incoming invoice', VERKBELEG: 'Sales document', LIEFERUNG: 'Delivery', FAKTBELEG: 'Billing document', INFOSATZ: 'Purchasing info record', STUE: 'Bill of material', PLAN: 'Routing', ANLA: 'Asset', EQUI: 'Equipment', ORDER: 'Order', KOSTL: 'Cost centre', KLIM: 'Customer credit limit', PFCG: 'Role', ADRESSE: 'Address', COND_A: 'Condition record' };
const ARCHIVES = lines(`MM_EKKO|MM|RM06EW47|RM06ED70|Purchasing documents
MM_MATBEL|MM|RM07MARCS|RM07MADES|Material documents
MM_REBEL|MM|RM08RARC|RM08RADE|Invoice documents, logistics invoice verification
SD_VBAK|SD|S3VBAKWRS|S3VBAKDLS|Sales documents
SD_VBRK|SD|S3VBRKWRS|S3VBRKDLS|Billing documents
RV_LIKP|SD|S3LIKPWRS|S3LIKPDLS|Deliveries
WORKITEM|BC|WORKITEM_WRI|WORKITEM_DEL|Work items from workflow
FI_DOCUMNT|FI|||Financial accounting documents
EC_PCA_ITM|CO|||Profit centre documents: line items`);
// Fields whose change makes a change pointer: message, change document object, table, fields. KEY stands for a new record.
const POINTER_FIELDS = lines(`MATMAS|MATERIAL|MARA|KEY MATKL MEINS BRGEW NTGEW GEWEI LVORM MTART NORMT
MATMAS|MATERIAL|MAKT|KEY MAKTX
MATMAS|MATERIAL|MARC|KEY EKGRP DISMM DISPO PLIFZ MINBE MABST EISBE LVORM MMSTA
DEBMAS|DEBI|KNA1|KEY NAME1 STRAS ORT01 PSTLZ REGIO TELF1 STCD3 LOEVM AUFSD
DEBMAS|DEBI|KNB1|KEY AKONT ZTERM LOEVM
CREMAS|KRED|LFA1|KEY NAME1 STRAS ORT01 PSTLZ TELF1 STCD3 SPERR LOEVM
CREMAS|KRED|LFB1|KEY AKONT ZTERM ZWELS ZAHLS LOEVM
BOMMAT|STUE|STKO|KEY BMENG STLST
BOMMAT|STUE|STPO|KEY MENGE IDNRK
INFREC|INFOSATZ|EINA|KEY UMREZ LOEKZ
INFREC|INFOSATZ|EINE|KEY NETPR APLFZ LOEKZ
COSMAS|KOSTL|CSKS|KEY VERAK DATBI GSBER PRCTR
COSMAS|KOSTL|CSKT|KEY KTEXT LTEXT
COND_A|COND_A|KONPAE|KEY KBETR
COND_A|COND_A|KONHAE|DATBI
CREMAS|KRED|LFM1|KEY ZTERM WAERS SPERM`);
const chars = (s, n) => String(s).slice(0, n), time = (r, h) => `${pad(h, 2)}${pad(r.int(0, 59), 2)}${pad(r.int(0, 59), 2)}`;

// Before the history.
export function operationSettings(sys, c) {
  const { db } = sys, r = sys.rng.fork('legacy/operation-settings'), U = sys.users, basis = U.basisTeam?.[0] ?? 'BATCHUSER';
  // What the parent roles got since goes to the derived roles too.
  for (const { AGR_NAME: n, PARENT_AGR: p } of db.query("SELECT AGR_NAME, PARENT_AGR FROM AGR_DEFINE WHERE PARENT_AGR<>'' ORDER BY 1")) {
    const have = new Set(db.select('AGR_1251', { AGR_NAME: n }).map(x => [x.OBJECT, x.FIELD, x.LOW].join('|'))), first = db.query('SELECT MIN(AUTH) a, MAX(COUNTER) k FROM AGR_1251 WHERE AGR_NAME=?', n)[0]; let k = +first.k;
    for (const x of db.select('AGR_1251', { AGR_NAME: p }, { order: 'COUNTER' })) if (!have.has([x.OBJECT, x.FIELD, x.LOW].join('|'))) { db.insert('AGR_1251', { ...x, AGR_NAME: n, COUNTER: ++k, NODE: k, AUTH: first.a.slice(0, 10) + x.AUTH.slice(-2) }); if (x.OBJECT === 'S_TCODE') put(sys, 'AGR_TCODES', { AGR_NAME: n, TYPE: 'TR', TCODE: x.LOW, DIRECT: 'X' }); }
  }
  for (const [ACTVT, LTEXT] of ACTIVITIES) { put(sys, 'TACT', { ACTVT }); put(sys, 'TACTT', { ...E, ACTVT, LTEXT: chars(LTEXT, 30) }); }
  for (const [OCLSS, CTEXT] of CLASSES) { put(sys, 'TOBC', { OCLSS }); put(sys, 'TOBCT', { ...L1, OCLSS, CTEXT }); }
  for (const [FIELD, VTEXT] of ORG) { put(sys, 'USORG', { FIELD, VARBL: '$' + FIELD }); put(sys, 'USVAR', { VARBL: '$' + FIELD, LNG: 4 }); put(sys, 'USVART', { ...L1, VARBL: '$' + FIELD, VTEXT }); }
  for (const [BRGRU, BEZEI] of [['&NC&', 'w/o auth. group'], ['SC', 'RS: Customizing'], ['SS', 'RS: SAP control'], ['SA', 'RS: Application'], ['FC31', 'FI: Posting periods'], ...r.shuffle([['ZFI', 'Own finance tables'], ['ZMM', 'Own purchase tables'], ['ZHR', 'Own HR tables'], ['ZSD', 'Own sales tables']]).slice(0, r.int(2, 4))]) { const k = { BROBJ: 'S_TABU_DIS', BRGRU }; put(sys, 'TBRG', k); put(sys, 'TBRGT', { ...E, ...k, BEZEI }); }
  for (const [BCODE, x] of [['PASS*', ''], ['INIT*', ''], ['WELCOME*', ''], ['*12345*', ''], [`${c.name.split(' ')[0].toUpperCase()}*`, ''], ['SAP*', 'X']]) put(sys, 'USR40', { BCODE, CASESENSITIVE: x });
  for (const [ID, PATH] of [['ASSIGN_ROLE_AUTH', 'CHANGE'], ['AUTO_USERCOMPARE', 'YES'], ['US_ASGM_TRANSPORT', 'NO'], ['USER_REL_IMPORT', 'NO'], ['ADD_S_RFCACL', 'NO'], ['GEN_PSW_MAX_LENGTH', '10']]) put(sys, 'PRGN_CUST', { ID, PATH });
  for (const [ID, PATH] of [['CONDENSE_MENU', 'YES'], ['DELETE_DOUBLE_TCODES', 'YES']]) put(sys, 'SSM_CUST', { ID, PATH });
  // Transport system: three systems in a row
  const S = [['DEV', 'Development'], ['QAS', 'Quality assurance'], ['PRD', 'Production']], DOMNAM = 'DOMAIN_DEV', D = { MODDAT: '20140303', MODTIM: '093000' };
  put(sys, 'TMSCDOM', { DOMNAM, CICFG: 'O', DOMCTL: 'DEV', DOMBCK: 'QAS', DOMTXT: `Transport domain ${c.name}`, ...D }); put(sys, 'TCEVERS', { VERSION: 1, ACTIVE: 'A', AUTHOR: basis, CHANGED: '20140303094500', ACTIVATION: '20140303095000', CONTROLER: 'DEV' });
  for (const [SYSNAM, t] of S) { put(sys, 'TMSCSYS', { DOMNAM, SYSNAM, LIMBO: '', TMSCFG: 'A', TPCFG: 'A', METHOD: 'RFC', NFSGRP: 'GROUP_DEV', COMSYS: SYSNAM, SYSTXT: `${t} ${c.name}`, TMSREL: '750', SAPREL: '750', ...D, MODUSR: basis, SYSTYP: 'R' }); put(sys, 'TCESYST', { VERSION: 1, SYSNAME: SYSNAM, TRANSLAYER: SYSNAM === 'DEV' ? 'ZDEV' : '' }); }
  for (const TRANSLAYER of ['SAP', 'ZDEV']) { put(sys, 'TCETRAL', { VERSION: 1, TRANSLAYER }); put(sys, 'TCERELE', { VERSION: 1, TRANSLAYER, INTSYS: 'DEV', CONSYS: 'QAS' }); } put(sys, 'TCEDELI', { VERSION: 1, FROMSYSTEM: 'QAS', FROMCLIENT: '', TOSYSTEM: 'PRD' });
  for (const [OBJECT, APPLIC, REORGA_PRG, DELETE_PRG, t] of ARCHIVES) put(sys, 'ARCH_OBJ', { OBJECT, APPLIC, REORGA_PRG, DELETE_PRG, REORGA_TXT: `Archive: ${t}`, DELETE_TXT: `Delete: ${t}`, ARCH_CLIEN: 'X' });
  // Application log
  for (const [OBJECT, t, subs] of [['ZIF', 'Own interfaces', [['EINV', 'Electronic invoices sent again']]], ['MASS', 'Mass maintenance', [['BUS1001', 'Materials'], ['BUS2012', 'Purchase orders'], ['LFA1', 'Vendors']]], ['PM_MASS_TECH_OBJECTS', 'Mass change of technical objects', []]]) { put(sys, 'BALOBJ', { OBJECT }); put(sys, 'BALOBJT', { ...E, OBJECT, OBJTXT: t }); for (const [SUBOBJECT, SUBOBJTXT] of subs) { put(sys, 'BALSUB', { OBJECT, SUBOBJECT }); put(sys, 'BALSUBT', { ...E, OBJECT, SUBOBJECT, SUBOBJTXT }); } }
  // Change pointers. The go-live project switched on every message it could think of, one or two of the list were left out.
  const on = new Set(['MATMAS', 'DEBMAS', ...sys.rng.fork('legacy/pointers').shuffle(['CREMAS', 'BOMMAT', 'INFREC', 'COSMAS', 'COND_A']).slice(0, 4)]);
  put(sys, 'TBDA1', { ACTIVE: 'X' }); for (const [MESTYP, OBTAB] of [['MATMAS', 'MARA'], ['DEBMAS', 'KNA1'], ['CREMAS', 'LFA1'], ['BOMMAT', 'STKO'], ['INFREC', 'EINA'], ['COSMAS', 'CSKS'], ['COND_A', 'KONH']]) { put(sys, 'TBDA2', { MESTYP, ACTIVE: on.has(MESTYP) ? 'X' : '', BDCP2_ACT: 'X' }); put(sys, 'TBDME', { MESTYP, IDOCFBNAME: `MASTERIDOC_CREATE_SMD_${MESTYP}`, OBTAB, BDCP2_SUP: 'X', CREUSER: 'SAP' }); }
  for (const [MESTYP, CDOBJCL, TABNAME, f] of POINTER_FIELDS) for (const FLDNAME of f.split(' ')) put(sys, 'TBD62', { CDOBJCL, MESTYP, TABNAME, FLDNAME });
}

export function operation(sys, c) {
  const { db } = sys, r = sys.rng.fork('legacy/operation'), L = sys.legacy, q = (s, ...a) => db.query(s, ...a), x = s => db.sql.exec(s), M = "'800'", end = [q('SELECT MAX(CPUDT) d FROM BKPF')[0].d ?? c.end, c.end].sort()[0];
  // --- Permission checks. Classes and texts of the objects, the activities each object knows, the values SAP delivers, the profile generator's heads.
  for (const o of db.select('TOBJ', {}, { order: 'OBJCT' })) {
    const k = classOf(o.OBJCT); if (k && k !== o.OCLSS) db.update('TOBJ', { OBJCT: o.OBJCT }, { OCLSS: k }); put(sys, 'TOBJT', { ...L1, OBJECT: o.OBJCT, TTEXT: OBJTEXT[o.OBJCT] ?? `${CLASSES.find(y => y[0] === (k || o.OCLSS))?.[1] ?? 'Check'}: ${[o.FIEL1, o.FIEL2, o.FIEL3].filter(f => f && f !== 'ACTVT').join(', ')}`.replace(/: $/, '').slice(0, 60) });
    if (![1, 2, 3, 4, 5].some(i => o['FIEL' + i] === 'ACTVT')) continue; for (const a of new Set(['01', '02', '03', ...q("SELECT DISTINCT LOW l FROM AGR_1251 WHERE OBJECT=? AND FIELD='ACTVT'", o.OBJCT).map(y => y.l)])) if (/^\w\w$/.test(a)) put(sys, 'TACTZ', { BROBJ: o.OBJCT, ACTVT: a });
  }
  for (const t of ['USOBT', 'USOBX', 'USOBX_C', 'AGR_1250', 'TCDOB', 'TCDOBT']) db.buffer.delete(t);
  x(`INSERT OR IGNORE INTO USOBT (NAME,TYPE,OBJECT,FIELD,LOW,HIGH,MODIFIER,MODDATE) SELECT NAME,TYPE,OBJECT,FIELD,LOW,HIGH,'SAP','20130412' FROM USOBT_C WHERE NAME NOT GLOB '[ZY]*';
    INSERT OR IGNORE INTO USOBX (NAME,TYPE,OBJECT,MODIFIER,MODDATE,OKFLAG) SELECT DISTINCT NAME,TYPE,OBJECT,'SAP','20130412','Y' FROM USOBT;
    INSERT OR IGNORE INTO AGR_1250 (MANDT,AGR_NAME,COUNTER,OBJECT,AUTH,MODIFIED,NODE,ATEXT) SELECT ${M},AGR_NAME,row_number() OVER (PARTITION BY AGR_NAME ORDER BY MIN(COUNTER)),OBJECT,AUTH,MAX(MODIFIED),MIN(NODE),'' FROM AGR_1251 WHERE DELETED='' GROUP BY AGR_NAME, OBJECT, AUTH;
    INSERT OR IGNORE INTO TCDOB (OBJECT,TABNAME) SELECT DISTINCT OBJECTCLAS,TABNAME FROM CDPOS WHERE TABNAME<>'';`);
  for (const { o } of q('SELECT DISTINCT OBJECT o FROM TCDOB ORDER BY 1')) put(sys, 'TCDOBT', { ...E, OBJECT: o, OBTEXT: CDTEXT[o] ?? o });
  // Somebody switched a check off instead of giving the right (SU24, "do not check"). SAP's own table still says check.
  const risky = q("SELECT NAME n, OBJECT o FROM USOBX WHERE OBJECT IN ('M_BEST_WRK','M_BEST_EKO','M_MSEG_WWA','M_MSEG_WWE','M_RECH_WRK','F_BKPF_BUK','M_RECH_BUK','V_VBAK_VKO','F_LFA1_BUK') ORDER BY 1,2"), day = d => { while (!weekday(d)) d = addDays(d, 1); return d; };
  L.off = r.shuffle(risky).slice(0, r.int(6, 8)).map(y => ({ ...y, d: day(addDays('20170601', r.int(0, 2200))), u: r.pick(sys.users.basisTeam ?? ['BATCHUSER']) })); for (const y of L.off) db.update('USOBX_C', { NAME: y.n, TYPE: 'TR', OBJECT: y.o }, { OKFLAG: 'N', MODIFIER: y.u, MODDATE: y.d, MODTIME: time(r, r.int(10, 19)), MODIFIED: 'X' });
  for (const [NAME, OBJECT] of r.shuffle([['ME23N', 'M_BEST_BSA'], ['MB51', 'M_MSEG_BWA'], ['MMBE', 'M_MATE_STA'], ['FB03', 'F_BKPF_BLA'], ['VA03', 'V_VBAK_AAT'], ['MIR4', 'M_RECH_SPG']]).slice(0, 4)) if (db.count('TSTC', { TCODE: NAME }) && !db.count('USOBX_C', { NAME, TYPE: 'TR', OBJECT })) for (const t of ['USOBX', 'USOBX_C']) put(sys, t, { NAME, TYPE: 'TR', OBJECT, MODIFIER: 'SAP', MODDATE: '20130412', OKFLAG: 'N' });

  // --- Change pointers. The nightly job sends materials to the warehouse system and marks them. Nobody reads those for customers.
  const run = q("SELECT DISTINCT STRTDATE d, STRTTIME t FROM TBTCO WHERE JOBNAME='MD_CHANGE_POINTS' AND STATUS='F' ORDER BY 1 DESC LIMIT 1")[0], sent = run ? run.d + run.t : end + '000000';
  let id = r.int(1200000, 5600000); const point = db.prep('INSERT INTO BDCP2 (MANDT,MESTYPE,CPIDENT,PROCESS,TABNAME,TABKEY,FLDNAME,CRETIME,ACTTIME,USRNAME,CDOBJCL,CDOBJID,CDCHGNO,CDCHGID) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
  // Processed pointers are deleted after 60 days (BD22), the others never.
  const kept = addDays(end, -60);
  for (const y of q("SELECT t.MESTYP m, h.UDATE d, h.UTIME t, h.USERNAME u, p.OBJECTCLAS c, p.OBJECTID o, p.CHANGENR n, p.TABNAME tab, p.TABKEY k, p.FNAME f, p.CHNGIND i FROM CDPOS p JOIN CDHDR h ON h.MANDANT=p.MANDANT AND h.OBJECTCLAS=p.OBJECTCLAS AND h.OBJECTID=p.OBJECTID AND h.CHANGENR=p.CHANGENR JOIN TBD62 t ON t.CDOBJCL=p.OBJECTCLAS AND t.TABNAME=p.TABNAME AND t.FLDNAME=p.FNAME JOIN TBDA2 a ON a.MESTYP=t.MESTYP AND a.ACTIVE='X' ORDER BY h.UDATE, h.UTIME, p.CHANGENR, p.TABNAME, p.FNAME")) {
    id++; const done = y.m === 'MATMAS' && y.d + y.t < sent; if (done && y.d < kept) continue; const t = y.d + y.t; point.run('800', y.m, pad(id, 10), done ? 'X' : '', y.tab, y.k, y.f, t, t, y.u, y.c, y.o, y.n, y.i);
  }

  // --- Application log: every message has type, class, number and values
  let nr = r.int(20000, 90000); const log = (OBJECT, SUBOBJECT, d, t, user, prog, msgs, x = {}) => {
    const LOG_HANDLE = Array.from({ length: 22 }, () => 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'[r.int(0, 61)]).join(''), n = k => msgs.filter(m => m[0] === k).length, parts = pack(msgs);
    db.insert('BALHDR', { LOGNUMBER: pad(nr += r.int(1, 4), 20), OBJECT, SUBOBJECT, EXTNUMBER: '', ALDATE: d, ALTIME: t, ALUSER: user, ALPROG: prog, ALMODE: 'B', ALDATE_DEL: addDays(d, 90), LOG_HANDLE, MSG_CNT_AL: msgs.length, MSG_CNT_E: n('E'), MSG_CNT_W: n('W'), MSG_CNT_S: n('S'), LAST_MSGNR: msgs.length, CLIENT_CRE: '800', DB_VERSION: '0001', TIM_STMP: +(d + t), ...x });
    // A block has pieces of 512 characters.
    const hex = parts.join(''); for (let i = 0, s = 0; i < hex.length; i += 1024, s++) db.insert('BALDAT', { RELID: 'AL', LOG_HANDLE, BLOCK: 0, SRTF2: s, CLUSTR: Math.min(512, (hex.length - i) / 2), CLUSTD: hex.slice(i, i + 1024) });
  };
  const since = addDays(end, -90), class_ = q("SELECT NAME n FROM TRDIR WHERE NAME LIKE 'Z%APPL_LOG%CP'")[0]?.n;
  if (class_) for (const j of q("SELECT STRTDATE d, STRTTIME t FROM TBTCO WHERE JOBNAME='ZSD_EINV_RETRY' AND STATUS='F' AND STRTDATE>=? ORDER BY 1,2", since)) { const n = r.weighted([[0, 3], [1, 4], [2, 3], [5, 1]]); if (n) log('ZIF', 'EINV', j.d, j.t, sys.users.batch, class_, Array.from({ length: n }, () => ['W', '00', '001', 'Sent again'])); }
  const mats = q("SELECT MATNR m FROM MARA ORDER BY 1").map(y => y.m.replace(/^0+/, '')), who = sys.users.by?.masterdata?.[0] ?? sys.users.masterData ?? sys.users.basisTeam?.[0];
  for (let i = r.int(4, 11); i > 0 && mats.length; i--) { const d = day(addDays(end, -r.int(1, 88))); if (d > end) continue; const list = r.shuffle(mats).slice(0, r.int(5, 60)); log('MASS', 'BUS1001', d, time(r, r.int(10, 17)), Array.isArray(who) ? who[0] : who, 'SAPLMASS', list.map(m => r.chance(.06) ? ['E', 'M3', '020', m, sys.users.batch] : ['S', 'M3', '801', m]), { ALMODE: 'D', ALTCODE: 'MM17' }); }

  // --- Transport log of the last 400 days: test system on the same day, production the day after
  const step = db.prep('INSERT OR IGNORE INTO TPALOG (TRTIME,TRKORR,TARSYSTEM,TRCLI,TRSTEP,TRUSER,RETCODE,HOST,ADMIN) VALUES (?,?,?,?,?,?,?,?,?)'), admin = sys.users.basisTeam ?? ['BATCHUSER'], from = addDays(c.end, -400), after = new Map(q("SELECT STRTDATE d, MIN(STRTTIME) t FROM TBTCO WHERE JOBNAME='RDDIMPDP' AND STATUS='F' GROUP BY 1").map(y => [y.d, y.t]));
  for (const k of q("SELECT TRKORR k, AS4USER u, AS4DATE d, AS4TIME t, KORRDEV w FROM E070 WHERE STRKORR='' AND TRSTATUS='R' AND TRFUNCTION<>'T' AND AS4DATE BETWEEN ? AND ? ORDER BY AS4DATE, AS4TIME, TRKORR", from, c.end)) {
    let s = +k.t.slice(0, 2) * 3600 + +k.t.slice(2, 4) * 60 + +k.t.slice(4); const go = (d, sysname, kind, rc, by) => { s += r.int(2, 25); const y = Math.min(86399, s); step.run(`${d}${pad(Math.floor(y / 3600), 2)}${pad(Math.floor(y / 60) % 60, 2)}${pad(y % 60, 2)}`, k.k, sysname, '800', kind, k.u, rc, 'prdap1', by); };
    go(k.d, 'DEV', 'E', '0000', k.u); const bad = r.chance(.03), code = () => r.weighted([['0000', 12], ['0004', 5]]);
    s = Math.min(81000, s + r.int(600, 7000)); for (const y of k.w === 'CUST' ? 'LHI' : 'LHAIVXG') go(k.d, 'QAS', y, y === 'A' || y === 'G' ? bad ? '0008' : code() : '0000', admin[0]);
    const next = addDays(k.d, 1), t = after.get(next) ?? '193000'; if (next > c.end) continue; s = +t.slice(0, 2) * 3600 + +t.slice(2, 4) * 60 + r.int(5, 900); for (const y of k.w === 'CUST' ? 'LHI' : 'LHAIVXG') go(next, 'PRD', y, y === 'A' || y === 'G' ? code() : '0000', admin[0]);
  }
  // Registered changes that went through the upgrade carry its mark.
  db.sql.prepare("UPDATE SMODILOG SET UPGRADE='X' WHERE MOD_DATE<? AND OPERATION='MOD'").run(sys.upgraded ?? '00000000');
}
