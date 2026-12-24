// SAP Business Workflow: tasks, templates, rules, objects and their switches. The work items themselves are written live by areas/approvals.
import { put, lines } from '../kit.js';

const PO = 'WS90000012', PRICE = 'WS90000027';
// type, number | short name | text | object type | method | B background, C confirm at the end
const TASKS = lines(`WS00000038|wf_req_rel|Release of purchase requisition
WS20000075|wf_po_rel|Release of purchase order
WS20000077|wf_req_overa|Overall release of requisition
WS20000078|wf_sa_rel|Release of scheduling agreement
WS20000079|wf_co_rel|Release of contract
WS20000080|wf_rfq_rel|Release of RFQ
WS20000397|wf_iv_price|Handling invoices blocked due to price
WS00400004|CompleteDocu|Complete parked document
WS90000012|Z_PO_REL|Release of purchase order, own steps
WS90000015|Z_REQ_REL|Release of requisition, all items
WS90000021|Z_VEND_NEW|New vendor to accounts
WS90000027|Z_IV_PRICE|Blocked invoice, price check by buyer
TS00007986|mm_req_rel|Release of purchase requisition|BUS2009|SINGLERELEASE|C
TS00008018|mm_req_relef|Release of requisition effected|BUS2009|INFORELEASEEFFECTED|C
TS20000166|mm_po_rel|Release of purchase order|BUS2012|SINGLERELEASE|C
TS20000168|mm_po_relef|Release of purchase order effected|BUS2012|INFORELEASEEFFECTED|C
TS20000704|mm_iv_proc|Process blocked invoice|BUS2081|EDIT|C
TS00407848|fi_vorerf|Complete parked document|FIPP|CHANGE|
TS65400035|mm_po_rej|Purchase order was refused|BUS2012|INFORELEASEREJECTED|C
TS90000031|Z_IV_CHECK|Check price of blocked invoice|BUS2081|DISPLAY|C
TS90000032|Z_IV_MAIL|Mail to buyer about blocked invoice|SELFITEM|SENDTASKDESCRIPTION|B
TS90000034|Z_REQ_ALL|Release of requisition, all items|BUS2105|SINGLERELEASE|C
TS90000035|Z_REQ_REJ|Requisition was refused|BUS2105|CHANGE|C`);
const RULES = lines(`AC20000027|mm_po_rel|Responsible for release code, order|ME_REL_GET_RESPONSIBLE
AC00000148|mm_req_rel|Responsible for release code, request|ME_REL_GET_RESPONSIBLE`);
const OBJECTS = lines(`BUS2009|Purchase req. item|Purchase requisition item
BUS2105|Purchase requisition|Purchase requisition
BUS2010|RFQ|Request for quotation
BUS2012|Purchase order|Purchase order
BUS2013|Scheduling agreement|Purchasing scheduling agreement
BUS2014|Contract|Purchasing contract
BUS2081|Incoming invoice|Incoming invoice, logistics
BKPF|Accounting document|Accounting document
FIPP|Parked document|Parked accounting document
LFA1|Vendor|Vendor
BUS1001006|Standard material|Standard material
BUS2038|Notification|Maintenance notification
EQUI|Equipment|Piece of equipment
DRAW|Document|Document info record
SELFITEM|Work item itself|Methods for the work item itself`);
// SAP's templates and their events. on: switched on here
const LINKS = lines(`BUS2012|RELEASESTEPCREATED|WS20000075|
BUS2013|RELEASESTEPCREATED|WS20000078|X
BUS2014|RELEASESTEPCREATED|WS20000079|X
BUS2010|RELEASESTEPCREATED|WS20000080|
BUS2009|RELEASESTEPCREATED|WS00000038|X
BUS2105|RELEASESTEPCREATED|WS20000077|
BUS2081|BLOCKEDPRICE|WS20000397|
FIPP|CREATED|WS00400004|X`);
// 32 hex digits, as the server makes them
export const guid = r => Array.from({ length: 4 }, () => r.int(0, 4294967295).toString(16).padStart(8, '0')).join('').toUpperCase();

// Tasks, templates, rules and their switches. Who releases what stands in T16FW: release code and plant.
export function workflowSettings(sys, c) {
  const { db } = sys, r = sys.rng.fork('legacy/workflow-settings'), L = sys.legacy ?? {}, U = sys.users, on = '20140318', by = U.basisTeam?.[0] ?? 'SAP';
  for (const [n, SHORT, STEXT, o, m, how = ''] of TASKS) {
    const OTYPE = n.slice(0, 2), OBJID = n.slice(2), k = { OTYPE, OBJID, AEDTM: n[2] === '9' ? '20150310' : '20040214', UNAME: n[2] === '9' ? by : 'SAP' };
    put(sys, 'HRS1000', { ...k, LANGU: 'E', SHORT, STEXT, MC_SHORT: SHORT.toUpperCase(), MC_STEXT: STEXT.toUpperCase() });
    if (OTYPE === 'WS') { const v = db.query('SELECT MAX(VERSION) v FROM SWDSHEADER WHERE WFD_ID=?', n)[0].v ?? '0001'; put(sys, 'HRS1205', { ...k, WFD_ID: n, VERSION: v, ACTIVE: 'X', ACTIV_DATE: k.AEDTM }); put(sys, 'SWDSHEADER', { WFD_ID: n, VERSION: v, EXETYP: 'S', STATUS: 'A', ACTIV: 'X', LANGUAGE: 'D', CREATED_BY: 'SAP', CREATED_ON: '19990415', CHANGED_BY: 'SAP', CHANGED_ON: '20040214' }); }
    else { put(sys, 'HRS1201', { ...k, SWOTP: o, SWMTD: m, METHTYPE: 'BO', BACKGROUND: how === 'B' ? 'X' : '', CONFIRMTSK: how === 'C' ? 'X' : '', SYNCHRON: 'X', TSKRELSTAT: '' }); put(sys, 'HRS1206', { ...k, LANGU: 'E', WITEXT: `${STEXT} &_WI_OBJECT_ID&` }); }
  }
  for (const [n, SHORT, STEXT, FNAME] of RULES) { const k = { OTYPE: 'AC', OBJID: n.slice(2), AEDTM: '20040214', UNAME: 'SAP' }; put(sys, 'HRS1000', { ...k, LANGU: 'E', SHORT, STEXT, MC_SHORT: SHORT.toUpperCase(), MC_STEXT: STEXT.toUpperCase() }); put(sys, 'HRS1203', { ...k, FNAME }); }
  for (const [NAME, NTEXT, STEXT] of OBJECTS) { put(sys, 'TOJTB', { NAME, ACTIVE: 'X', ACTIVELANG: 'E', PROGNAME: 'R' + NAME, CREA_USER: 'SAP', CREA_DATE: '19980224', CHAN_USER: 'SAP', CHAN_DATE: '20040214' }); put(sys, 'TOJTT', { NAME, LANGUAGE: 'E', NTEXT: STEXT, STEXT: NTEXT.slice(0, 20) }); }
  for (const [OBJTYPE, EVENT, RECTYPE, ENABLED] of LINKS) put(sys, 'SWETYPECOU', { OBJTYPE, EVENT, RECTYPE, RECFB: 'SWW_WI_CREATE_VIA_EVENT_IBF', GLOBAL: OBJTYPE === 'FIPP' ? 'X' : '', ENABLED });
  // Steps of the two own workflows and the rule each uses
  for (const [w, steps] of [[PO, [['TS20000166', 'AC20000027'], ['TS20000168', ''], ['TS65400035', '']]], [PRICE, [['TS90000032', ''], ['TS90000031', ''], ['TS20000704', '']]]]) for (const { VERSION } of db.select('SWDSHEADER', { WFD_ID: w }, { order: 'VERSION' })) steps.forEach(([TASK, ACT_ROLE], i) => { const k = { WFD_ID: w, VERSION, EXETYP: 'S', NODEID: 10 * i + 4 }; put(sys, 'SWDSSTEPS', { ...k, TASK, ACT_ROLE, BATCH_TASK: TASK.endsWith('32') ? 'X' : '', ...(i === 0 && w === PO && { DES_END_B: 'WIS', DES_END_U: 'TAG', DES_END_O: 3, LATE_END_B: 'WIS', LATE_END_U: 'TAG', LATE_END_O: 7 }) }); put(sys, 'SWDSTEXT', { WFD_ID: w, VERSION, EXETYP: 'S', LANGUAGE: 'E', NODEID: 10 * i + 4, TEXTTYP: 'ND', TEXTNUMBER: 1, WFD_TEXT: TASKS.find(t => t[0] === TASK)[2] }); });
  // The release codes start a workflow. Role by release code and plant; an empty plant means all others.
  const heads = Object.entries(U.plantHead ?? {}), first = heads[0]?.[1] ?? U.planthead, codes = sys.approvals?.codes ? [] : db.select('T16FC', {}, { order: 'FRGGR,FRGCO' }); L.agents = [];
  const agent = (FRGGR, FRGCO, WERKS, OBJID) => { put(sys, 'T16FW', { FRGGR, FRGCO, WERKS, OTYPE: 'US', OBJID }); L.agents.push([FRGCO, WERKS, OBJID]); };
  for (const x of codes) {
    db.update('T16FC', { FRGGR: x.FRGGR, FRGCO: x.FRGCO }, { FRGWF: '1' }); const who = { PH: first, FD: U.financeDirector }[x.FRGCO] ?? U.by?.depthead?.[0]; if (who) agent(x.FRGGR, x.FRGCO, '', who);
    if (x.FRGCO === 'PH') for (const [b, u] of heads.slice(1)) for (const { WERKS } of db.query('SELECT w.WERKS FROM T001W w JOIN T001K k ON k.MANDT=w.MANDT AND k.BWKEY=w.BWKEY WHERE k.BUKRS=? ORDER BY 1', b)) agent(x.FRGGR, 'PH', WERKS, L.oldHead ?? u);
  }
  // The two plant heads stand in for each other.
  const two = [...new Set(heads.map(x => x[1]))]; for (const [a, b] of [[two[0], two[1]], [two[1], two[0]]]) if (a && b) put(sys, 'HRUS_D2', { US_NAME: a, REP_NAME: b, BEGDA: '20190401', ENDDA: '99991231', ACTIVE: 'X' });
  put(sys, 'RFCDES', { RFCDEST: 'WORKFLOW_LOCAL_800', RFCTYPE: 'L', RFCOPTIONS: 'M=800,U=WF-BATCH,L=EN,' });
}
