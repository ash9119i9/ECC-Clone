// Settings of the approvals outside buying: sensitive fields of vendors, release of parked documents, leave requests, and the workflows with their tasks and steps.
import { addDays, pad } from '../../../core/util.js';
import { lines, put } from '../../kit.js';

/* number | short name | text | object type | method | B background, C confirm at the end | Tasks with 9 are the company's own.
   WS10000051 to 55 and WS12300111 with TS12300097 are SAP's. The tasks behind WS10000051 are own copies, because no public page gives SAP's numbers. */
const TASKS = lines(`WS90000021|Z_VEND_NEW|New vendor to accounts
WS10000051|WF_FI_PP|Release of parked document, framework
WS10000052|fi_rel_1|Amount release, one level
WS10000053|fi_rel_2|Amount release, two levels
WS10000054|fi_rel_3|Amount release, three levels
WS90000054|Z_FI_REL_4|Amount release, four levels
WS00400004|CompleteDocu|Complete parked document
WS12300111|PT_TIMREQ|General workflow for documents
TS90000051|Z_VEND_PUR|Check new vendor: purchasing|LFA1|DISPLAY|C
TS90000052|Z_VEND_TAX|Check new vendor: tax data|LFA1|DISPLAY|C
TS90000053|Z_VEND_ACC|Check new vendor: accounts|LFA1|DISPLAY|C
TS90000054|Z_VEND_COR|Correct data of new vendor|LFA1|EDIT|C
TS90000041|Z_FI_REL|Release parked document|FIPP|DISPLAY|C
TS90000042|Z_FI_CHG|Change refused parked document|FIPP|CHANGE|
TS00407848|fi_vorerf|Complete parked document|FIPP|CHANGE|
TS12300097|PT_ARQ_APPR|Process approval of document|PTREQ||`);
export const text = task => TASKS.find(t => t[0] === task)?.[2];
// Workflow: [task, who, days until the reminder, days until the escalation]
const STEPS = {
  WS90000021: [['TS90000051', '', 2, 6], ['TS90000052', '', 2, 6], ['TS90000053', '', 2, 6], ['TS90000054', '', 4, 9]], WS10000051: [['TS90000041', '', 2, 5], ['TS90000042', '', 4, 0]], WS00400004: [['TS00407848', '', 0, 0]], WS12300111: [['TS12300097', 'AC00000168', 3, 7]],
};
// Who may work on a task: the roles behind it (relation 007 of a task, as PFTC writes it)
const POSSIBLE = { TS90000051: ['Z_MM_SOURCING', 'Z_MM_BUYER'], TS90000052: ['Z_FI_AP_SPECIAL'], TS90000053: ['Z_FI_VENDOR_CONFIRM'] };
export const PATHS = { AP: 'Vendor invoices', GL: 'Journal entries' }, EXTERNAL = 'FR', TOP = '999999999999999';
// Fields whose change must be confirmed by a second person. BSEG-like fields of a parked document whose change takes the release back.
const SENSITIVE = ['LFA1-LNRZA', 'LFB1-LNRZB', 'LFBK-BANKL', 'LFBK-BANKN', 'LFBK-BANKS', 'LFBK-KOINH'], RESET = { K: ['BSEG-LIFNR', 'BSEG-WRBTR', 'BSEG-ZLSCH', 'BSEG-ZTERM'], S: ['BSEG-HKONT', 'BSEG-KOSTL', 'BSEG-WRBTR'] };

function workflows(sys) {
  const { db } = sys, by = sys.users?.basis ?? 'SAP', put1 = (t, r) => put(sys, t, r);
  for (const [n, SHORT, STEXT, o, m, how = ''] of TASKS) {
    const OTYPE = n.slice(0, 2), OBJID = n.slice(2), own = n[2] === '9', k = { OTYPE, OBJID, AEDTM: own ? '20180618' : '20040214', UNAME: own ? by : 'SAP' };
    put1('HRS1000', { ...k, LANGU: 'E', SHORT, STEXT, MC_SHORT: SHORT.toUpperCase(), MC_STEXT: STEXT.toUpperCase() });
    if (OTYPE === 'WS') { const v = db.query('SELECT MAX(VERSION) v FROM SWDSHEADER WHERE WFD_ID=?', n)[0].v ?? '0001', w = { CREATED_BY: k.UNAME, CREATED_ON: own ? '20180611' : '19990415', CHANGED_BY: k.UNAME, CHANGED_ON: k.AEDTM }; put1('HRS1205', { ...k, WFD_ID: n, VERSION: v, ACTIVE: 'X', ACTIV_DATE: k.AEDTM }); put1('SWDSHEADER', { WFD_ID: n, VERSION: v, EXETYP: 'S', STATUS: 'A', ACTIV: 'X', LANGUAGE: own ? 'E' : 'D', ...w }); }
    else { put1('HRS1201', { ...k, ...(m ? { SWOTP: o, SWMTD: m, METHTYPE: 'BO' } : { CLSNAM: 'CL_PT_REQ_WF_ATTRIBS', METHTYPE: 'CL' }), BACKGROUND: how === 'B' ? 'X' : '', CONFIRMTSK: how === 'C' ? 'X' : '', SYNCHRON: 'X' }); put1('HRS1206', { ...k, LANGU: 'E', WITEXT: `${STEXT} &_WI_OBJECT_ID&` }); }
  }
  for (const [w, steps] of Object.entries(STEPS)) for (const { VERSION } of db.select('SWDSHEADER', { WFD_ID: w }, { order: 'VERSION' })) steps.forEach(([TASK, ACT_ROLE, a, b], i) => {
    put1('SWDSSTEPS', { WFD_ID: w, VERSION, EXETYP: 'S', NODEID: 10 * i + 4, TASK, ACT_ROLE, ...(a && { DES_END_B: 'WIS', DES_END_U: 'TAG', DES_END_O: a }), ...(b && { LATE_END_B: 'WIS', LATE_END_U: 'TAG', LATE_END_O: b }) }); put1('SWDSTEXT', { WFD_ID: w, VERSION, EXETYP: 'S', LANGUAGE: 'E', NODEID: 10 * i + 4, TEXTTYP: 'ND', TEXTNUMBER: 1, WFD_TEXT: text(TASK) }); });
  for (const [NAME, NTEXT, STEXT] of [['FIPP', 'Parked document', 'Parked accounting document'], ['LFA1', 'Vendor', 'Vendor']]) { put1('TOJTB', { NAME, ACTIVE: 'X', ACTIVELANG: 'E', PROGNAME: 'R' + NAME, CREA_USER: 'SAP', CREA_DATE: '19980224', CHAN_USER: 'SAP', CHAN_DATE: '20040214' }); put1('TOJTT', { NAME, LANGUAGE: 'E', NTEXT: STEXT, STEXT: NTEXT.slice(0, 20) }); }
  for (const [OBJTYPE, EVENT, RECTYPE] of [['FIPP', 'CREATED', 'WS10000051'], ['FIPP', 'CREATED', 'WS00400004'], ['LFA1', 'CREATED', 'WS90000021']]) put1('SWETYPECOU', { OBJTYPE, EVENT, RECTYPE, RECFB: 'SWW_WI_CREATE_VIA_EVENT_IBF', GLOBAL: OBJTYPE === 'FIPP' ? 'X' : '', ENABLED: 'X' });
}
/* Release of parked documents. Each company has its own variant: from which amount, how many levels up to which amount, who releases on each level. The limits differ by company and seed.
   Company 3000 posts in EUR and has two levels only. */
function release(sys, c) {
  const { db } = sys, r = sys.rng.fork('approvals/release'), unit = r.pick([50000, 60000, 75000]), LIMITS = { 1000: [unit, 5 * unit, r.pick([15, 20]) * unit, r.pick([40, 50]) * unit], 2000: [r.pick([40000, 50000]), 4 * unit, r.pick([12, 16]) * unit], 3000: [r.pick([4000, 5000]), r.pick([20000, 25000])] };
  for (const [KOART, l] of Object.entries(RESET)) for (const FNWFN of l) put(sys, 'VBWF04', { KOART, FNWFN, XUNVL: 'X' }); for (const [FRWEG, t] of Object.entries(PATHS)) { put(sys, 'VBWF03', { FRWEG }); put(sys, 'VBWF10', { SPRAS: 'E', FRWEG, FRWGT: t }); }
  for (const [FRGRP, t] of [['0001', 'Services and rent'], ['0002', 'Group companies']]) { put(sys, 'VBWF08', { FRGRP }); put(sys, 'VBWF07', { SPRAS: 'E', FRGRP, FRGRT: t }); } sys.release = {};
  for (const [bukrs, up] of Object.entries(LIMITS)) {
    const t = db.one('T001', { BUKRS: bukrs }); if (!t) continue; const WFVAR = '00' + bukrs.slice(0, 2); db.update('T001', { BUKRS: bukrs }, { WFVAR }); sys.release[bukrs] = up;
    put(sys, 'VBWF01', { WFVAR, XWFBU: 'X', HWBWF: up[0], WAERS: t.WAERS, SUBNR: 'WS10000055' }); put(sys, 'VBWF02', { SPRAS: 'E', WFVAR, WFTXT: `Release company ${bukrs}` });
    for (const [BLART, FRWEG] of [['SA', 'GL'], ['KR', 'AP'], ['KG', 'AP']]) for (const FRGRP of FRWEG === 'AP' ? ['', '0001'] : ['']) put(sys, 'VBWF05', { WFVAR, BLART, FRGRP, FRWEG });
    // One line per amount: up to the second limit one level, and so on. The last one is filled up with nines, as SAP asks for it.
    for (const FRWEG of Object.keys(PATHS)) up.forEach((x, i) => { const HWBIS = i < up.length - 1 ? pad(up[i + 1], 15) : TOP, n = i + 1; put(sys, 'VBWF06', { WFVAR, FRWEG, HWBIS, SUBNR: n < 4 ? `WS1000005${n + 1}` : 'WS90000054', SUBN1_LVL: n }); for (let s = 1; s <= n; s++) put(sys, 'VBWF09', { WFVAR, FRWEG, STUFE: s, HWBIS }); });
  }
}
/* Who releases. The object of a line of VBWF09 is linked to a position (HRP1001, relation 007), so the next holder of the position releases without a change of the settings. */
export function releasers(sys) {
  const { db } = sys, U = sys.users, hr = sys.master.hr; if (!hr) return; const seat = u => hr.staff.find(p => p.user === u && !p.left)?.plans, md = hr.staff.find(p => p.dept === 'MD' && p.user && !p.left)?.plans, day = '20180618', by = U.basis ?? 'SAP';
  const PEOPLE = { 1000: [seat(U.controller), seat(U.financeDirector), seat(U.plantHead?.['1000']), md], 2000: [seat(U.controller), seat(U.financeDirector), md], 3000: [seat(U.by.de_head?.[0]) ?? seat(U.controller), seat(U.financeDirector)] };
  let n = 0; for (const OTYPE of [EXTERNAL, 'AG', 'TS']) put(sys, 'T778O', { OTYPE }); for (const x of db.select('VBWF09', {}, { order: 'WFVAR,FRWEG,STUFE,HWBIS' })) { const s = PEOPLE[x.WFVAR.slice(2).padEnd(4, '0')]?.[+x.STUFE - 1]; if (!s) continue; put(sys, 'HRP1001', { OTYPE: 'S', OBJID: s, PLVAR: '01', RSIGN: 'B', RELAT: '007', ISTAT: '1', BEGDA: day, ENDDA: '99991231', VARYF: EXTERNAL.padEnd(2) + x.FRWEG.padEnd(4) + x.STUFE + x.WFVAR.slice(2), SEQNR: pad(n++ % 1000, 3), INFTY: '1001', OTJID: 'S ' + s, SUBTY: 'B007', AEDTM: day, UNAME: by, SCLAS: EXTERNAL, SOBID: objectOf(x) }); }
  for (const [task, roles] of Object.entries(POSSIBLE)) roles.forEach((a, i) => db.count('AGR_DEFINE', { AGR_NAME: a }) && put(sys, 'HRP1001', { OTYPE: 'TS', OBJID: task.slice(2), PLVAR: '01', RSIGN: 'B', RELAT: '007', ISTAT: '1', BEGDA: day, ENDDA: '99991231', VARYF: 'AG' + pad(i + 1, 8), SEQNR: '000', INFTY: '1001', OTJID: 'TS' + task.slice(2), SUBTY: 'B007', AEDTM: day, UNAME: by, SCLAS: 'AG', SOBID: a }));
}
export const objectOf = x => x.WFVAR.padEnd(4) + x.FRWEG.padEnd(4) + x.STUFE + x.HWBIS;

/* Leave requests. Earned leave needs an approval, casual leave doesn't. The status passes are the ones the help pages name; the classes and events behind them are from memory. */
function leave(sys) {
  put(sys, 'TVARVC', { NAME: 'ZHR_LEAVE_LEVEL2_DAYS', TYPE: 'P', LOW: String(sys.rng.fork('approvals/leave').int(6, 9)) }); // from so many working days on, the chief of the chief decides as well
  const WEBMO = 'IN_STAFF', END = '99991231', BEGDA = '20190401', P = (t, r) => put(sys, t, r); P('HRWEB_RULE_GROUP', { WEBMO }); P('HRWEB_RULE_GRP_T', { LANGU: 'E', WEBMO, WEBMO_TEXT: 'India, salaried staff' });
  P('HRWEB_ABS_REQ', { WEBMO, ENDDA: END, BEGDA, ABS_REQ_POSS_TIL: END, SHOW_ABS_SINCE: '20190101', DEFAULTS_LIST: 'X' });
  for (const [SUBTY, SEQNR, APPROVAL_PROCESS, EXPLANATION] of [['0100', '001', 'X', 'Ask before the first day'], ['0110', '002', '', 'No approval, tell your chief']]) P('T554S_WEB', { WEBMO, MOABW: '40', SUBTY, ENDDA: END, BEGDA, WEB_GRP_ID: 'MA', SEQNR, APPROVAL_PROCESS, ...(APPROVAL_PROCESS && { WORKFLOW_TASKNEW: '12300111', WORKFLOW_TASKDEL: '12300111', WORKFLOW_TASKMOD: '12300111', WF_CHANGE_APPROV: 'X' }), ...(!APPROVAL_PROCESS && { WF_W_OUT_APPROVE: 'X' }), LATEST_NEW_AFT: 1, LATEST_NEW_A_U: '012', EXPLANATION });
  P('PTREQ_TYPE', { REQUEST_TYPE: 'ABSREQ', STATUS_TYPE: 'ABS', STATUS_CLS: 'CL_PT_REQ_STATUS', PROCESSOR_CLS: 'CL_PT_ARQ_REQ_PROCESSOR' }); P('PTREQ_ITEM_TYPES', { REQUEST_TYPE: 'ABSREQ', REQUEST_ITEMTYPE: 'ABS', ITEM_CLS: 'CL_PT_ARQ_ABSREQ' });
  for (const [e, t, from, to] of [['SEND', 'Send request', 'NEW', 'SENT'], ['APPROVE', 'Approve request', 'SENT', 'APPROVED'], ['REJECT', 'Reject request', 'SENT', 'REJECTED'], ['WITHDRAW', 'Withdraw request', 'SENT', 'WITHDRAWN'], ['POST', 'Post request', 'APPROVED', 'POSTED']]) { P('PTREQ_XFEREVENTS', { STATUS_TYPE: 'ABS', XFER_EVENT: e }); P('PTREQ_XFEREVNT_T', { XFER_EVENT: e, SPRAS: 'E', XFER_EVENT_TEXT: t }); P('PTREQ_STATUS_TRA', { STATUS_TYPE: 'ABS', IN_STATUS: from, XFER_EVENT: e, NEW_STATUS: to, UPD_VERSION: 'X' }); }
}
export function customizing(sys, c) { for (const FELDN of SENSITIVE) put(sys, 'T055F', { KOART: 'K', FELDN }); workflows(sys); release(sys, c); leave(sys); }
// Rows that need the people: called from master()
export function later(sys) { const db = sys.db, by = sys.users.basis; if (by) for (const t of ['HRS1000', 'HRS1201', 'HRS1206', 'HRS1205']) db.update(t, { UNAME: 'SAP', AEDTM: '20180618' }, { UNAME: by }); releasers(sys); }
