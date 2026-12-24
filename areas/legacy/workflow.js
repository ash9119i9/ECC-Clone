// SAP Business Workflow: who had to release what, taken from the documents after the history ran. Definitions, work items, inboxes, events, stuck items, archive.
import { addDays, pad, weekday } from '../../core/util.js';
import { put, lines } from '../kit.js';

const PO = 'WS90000012', PRICE = 'WS90000027', REQ = 'WS00000038';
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
TS90000032|Z_IV_MAIL|Mail to buyer about blocked invoice|SELFITEM|SENDTASKDESCRIPTION|B`);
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
const hm = t => `${pad(Math.floor(t / 3600), 2)}${pad(Math.floor(t / 60) % 60, 2)}${pad(t % 60, 2)}`, sec = s => +s.slice(0, 2) * 3600 + +s.slice(2, 4) * 60 + +s.slice(4);
const at = (d, t, n) => { let s = sec(t) + n; while (s >= 86400) { s -= 86400; d = addDays(d, 1); } while (s < 0) { s += 86400; d = addDays(d, -1); } return [d, hm(s)]; };
const work = d => { while (!weekday(d) || weekday(d) === 6) d = addDays(d, 1); return d; }, later = (d, n) => { for (; n > 0; n--) d = work(addDays(d, 1)); return d; };

// Tasks, templates, rules and their switches. Who releases what stands in T16FW: release code and plant.
export function workflowSettings(sys, c) {
  const { db } = sys, r = sys.rng.fork('legacy/workflow-settings'), L = sys.legacy, U = sys.users, on = '20140318', by = U.basisTeam?.[0] ?? 'SAP';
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
  for (const [w, steps] of [[PO, [['TS20000166', 'AC20000027'], ['TS20000168', ''], ['TS65400035', '']]], [PRICE, [['TS90000032', ''], ['TS90000031', ''], ['TS20000704', '']]]]) for (const { VERSION } of db.select('SWDSHEADER', { WFD_ID: w }, { order: 'VERSION' })) steps.forEach(([TASK, ACT_ROLE], i) => { const k = { WFD_ID: w, VERSION, EXETYP: 'S', NODEID: 10 * i + 4 }; put(sys, 'SWDSSTEPS', { ...k, TASK, ACT_ROLE, BATCH_TASK: TASK.endsWith('32') ? 'X' : '', ...(i === 0 && w === PO && { LATE_END_B: 'WIS', LATE_END_U: 'TAG', LATE_END_O: 3 }) }); put(sys, 'SWDSTEXT', { WFD_ID: w, VERSION, EXETYP: 'S', LANGUAGE: 'E', NODEID: 10 * i + 4, TEXTTYP: 'ND', TEXTNUMBER: 1, WFD_TEXT: TASKS.find(t => t[0] === TASK)[2] }); });
  // The release codes start a workflow. Role by release code and plant; an empty plant means all others.
  const heads = Object.entries(U.plantHead ?? {}), first = heads[0]?.[1] ?? U.planthead, codes = db.select('T16FC', {}, { order: 'FRGGR,FRGCO' }); L.agents = [];
  const agent = (FRGGR, FRGCO, WERKS, OBJID) => { put(sys, 'T16FW', { FRGGR, FRGCO, WERKS, OTYPE: 'US', OBJID }); L.agents.push([FRGCO, WERKS, OBJID]); };
  for (const x of codes) {
    db.update('T16FC', { FRGGR: x.FRGGR, FRGCO: x.FRGCO }, { FRGWF: '1' }); const who = { PH: first, FD: U.financeDirector }[x.FRGCO] ?? U.by?.depthead?.[0]; if (who) agent(x.FRGGR, x.FRGCO, '', who);
    if (x.FRGCO === 'PH') for (const [b, u] of heads.slice(1)) for (const { WERKS } of db.query('SELECT w.WERKS FROM T001W w JOIN T001K k ON k.MANDT=w.MANDT AND k.BWKEY=w.BWKEY WHERE k.BUKRS=? ORDER BY 1', b)) agent(x.FRGGR, 'PH', WERKS, L.oldHead ?? u);
  }
  // The two plant heads stand in for each other.
  const two = [...new Set(heads.map(x => x[1]))]; for (const [a, b] of [[two[0], two[1]], [two[1], two[0]]]) if (a && b) put(sys, 'HRUS_D2', { US_NAME: a, REP_NAME: b, BEGDA: '20190401', ENDDA: '99991231', ACTIVE: 'X' });
  put(sys, 'RFCDES', { RFCDEST: 'WORKFLOW_LOCAL_800', RFCTYPE: 'L', RFCOPTIONS: 'M=800,U=WF-BATCH,L=EN,' });
}

export function workflow(sys, c) {
  const { db } = sys, r = sys.rng.fork('legacy/workflow'), L = sys.legacy, q = (s, ...a) => db.query(s, ...a), all = [], end = [q('SELECT MAX(AEDAT) d FROM EKKO')[0].d ?? c.end, c.end].sort()[0], cut = addDays(end, -r.int(400, 540)), left = new Map(q("SELECT BNAME b, CASE WHEN GLTGB<'99991231' AND GLTGB>'00000000' THEN GLTGB ELSE TRDAT END d FROM USR02 WHERE UFLAG<>0 OR (GLTGB<? AND GLTGB>'00000000')", end).map(x => [x.b, x.d]));
  const here = (u, d) => u && d <= (left.get(u) ?? '99999999'), lazy = new Map(), habit = u => { if (!lazy.has(u)) lazy.set(u, u === sys.users.batch ? 0 : r.weighted([[.98, 5], [.9, 3], [.55, 1]])); return lazy.get(u); };
  const ver = new Map(q("SELECT WFD_ID w, MAX(VERSION) v FROM SWDSHEADER WHERE ACTIV='X' GROUP BY 1").map(x => [x.w, x.v]));
  const hour = () => `${pad(r.weighted([[8, 2], [9, 5], [10, 5], [11, 4], [12, 2], [14, 4], [15, 4], [16, 3], [17, 2]]), 2)}${pad(r.int(0, 59), 2)}${pad(r.int(0, 59), 2)}`;
  // One workflow. steps are put in by the caller. closed: day and time of the last step.
  const flow = (wf, objtype, key, name, d, t, who, extra = []) => { const f = { type: 'F', task: wf, objtype, key, text: `${TASKS.find(x => x[0] === wf)[2]} ${name}`, d, t, who, stat: 'STARTED', log: [['SWW_WI_CREATE_VIA_EVENT_INTERN', d, t, 'WF-BATCH']], steps: [], cont: extra }; all.push(f); return f; };
  const step = (f, task, d, t, users, x = {}) => { const s = { type: x.background ? 'B' : 'W', task, top: f, objtype: f.objtype, key: f.key, text: x.text ?? `${TASKS.find(y => y[0] === task)[2]} ${f.name}`, d, t, users, stat: 'READY', log: [['SWW_WI_CREATE', d, t, 'WF-BATCH']], ...x }; f.steps.push(s); return s; };
  const done = (s, d, t, agent, how) => { s.stat = 'COMPLETED'; s.ad = d; s.at = t; s.agent = how === 'event' ? '' : agent; if (how === 'event') s.log.push(['SWW_WI_COMP_EVENT_RECEIVE_IBF', d, t, agent]); else { const [a, b] = at(d, t, -r.int(20, 400)), [a2, b2] = a < s.d || a === s.d && b <= s.t ? at(s.d, s.t, 1) : [a, b]; if (r.chance(.3)) s.log.push(['SWW_WI_SELECT', a2, b2, agent]); s.log.push(['SWW_WI_EXECUTE_NEW', a2, b2, agent]); } };
  const close = (f, d, t) => { f.stat = 'COMPLETED'; f.ad = d; f.at = t; f.log.push(['SWW_WI_STATUS_CHANGE_NEW', d, t, 'WF-BATCH']); };
  // The one who made the document hears of the release and has to confirm it. Not everybody does.
  const inform = (f, task, d, t, u) => { const [d1, t1] = at(d, t, 3), s = step(f, task, d1, t1, [u]), day = work(addDays(d1, r.weighted([[0, 5], [1, 4], [2, 2], [5, 1], [12, 1]]))), time = day === d1 ? at(d1, t1, r.int(300, 7000)) : [day, hour()]; if (r.chance(habit(u)) && here(u, time[0]) && time[0] <= end && (time[0] < end || time[1] < '180000')) { done(s, ...time, u); close(f, ...time); } };

  // --- Release of orders, contracts, scheduling agreements: one workflow for each release code
  const agents = L.agents ?? [], agentOf = (code, werks) => (agents.find(a => a[0] === code && a[1] === werks) ?? agents.find(a => a[0] === code && !a[1]))?.[2], rep = new Set(db.select('HRUS_D2', {}).map(x => x.US_NAME + '|' + x.REP_NAME));
  const TYPE = { F: ['BUS2012', PO, 'purchase order'], K: ['BUS2014', 'WS20000079', 'contract'], L: ['BUS2013', 'WS20000078', 'scheduling agreement'] };
  const docs = q("SELECT k.EBELN e, k.BSTYP b, k.ERNAM u, k.FRGSX s, k.FRGKE f, k.AEDAT d, (SELECT WERKS FROM EKPO p WHERE p.MANDT=k.MANDT AND p.EBELN=k.EBELN ORDER BY EBELP LIMIT 1) w, (SELECT MIN(UDATE||UTIME||USERNAME) FROM CDHDR h WHERE h.MANDANT=k.MANDT AND h.OBJECTCLAS='EINKBELEG' AND h.OBJECTID=k.EBELN AND h.CHANGE_IND='I') i FROM EKKO k WHERE k.FRGSX<>'' OR k.EBELN IN (SELECT OBJECTID FROM CDHDR WHERE OBJECTCLAS='EINKBELEG' AND TCODE='ME29N') ORDER BY 1");
  const moves = Map.groupBy(q("SELECT h.OBJECTID e, h.UDATE d, h.UTIME t, h.USERNAME u, h.TCODE c, h.CHANGENR n, p.FNAME f, p.VALUE_OLD o, p.VALUE_NEW v FROM CDHDR h JOIN CDPOS p ON p.MANDANT=h.MANDANT AND p.OBJECTCLAS=h.OBJECTCLAS AND p.OBJECTID=h.OBJECTID AND p.CHANGENR=h.CHANGENR WHERE h.OBJECTCLAS='EINKBELEG' AND p.TABNAME='EKKO' AND p.FNAME IN ('FRGKE','FRGZU') ORDER BY h.OBJECTID, h.UDATE, h.UTIME, h.CHANGENR"), x => x.e);
  const events = []; // for the event log: object type, key, event, day, time, user, receiver
  for (const k of docs) {
    const [objtype, wf, word] = TYPE[k.b] ?? []; if (!wf) continue; const list = [...Map.groupBy(moves.get(k.e) ?? [], x => x.n).values()], born = k.i ? [k.i.slice(0, 8), k.i.slice(8, 14), k.i.slice(14)] : [k.d, '110000', k.u];
    let open = null; const begin = (code, d, t, u) => { const [d1, t1] = at(d, t, 2), f = flow(wf, objtype, k.e, '', d1, t1, k.u, [['RELEASECODE', code], ['_WF_INITIATOR', 'US' + k.u]]); f.name = k.e; f.text = `Release of ${word} ${k.e}`; const a = agentOf(code, k.w); open = step(f, 'TS20000166', ...at(d1, t1, 1), [a], { code, text: `Release ${word} ${k.e}`, late: later(d1, 3), event: 'RELEASED' }); events.push([objtype, k.e, 'RELEASESTEPCREATED', d, t, u, wf]); };
    const release = (x, code) => { if (!open) return; const a = open.users[0], may = here(a, x.d) && (a === x.u || rep.has(a + '|' + x.u)), f = open.top, [d, t] = at(x.d, x.t, 1), viaInbox = may && x.c === 'ME29N' && r.chance(.8); done(open, d, t, x.u, viaInbox ? 'inbox' : 'event'); events.push([objtype, k.e, 'RELEASED', x.d, x.t, x.u, 'WORKITEM']); inform(f, 'TS20000168', d, t, k.u); open = null; };
    const f0 = list[0]?.find(x => x.f === 'FRGKE'); if (f0 ? f0.o === 'B' : list.length || k.f === 'B') begin('PH', ...born);
    for (const g of list) {
      const zu = g.find(x => x.f === 'FRGZU'), ke = g.find(x => x.f === 'FRGKE'), x = g[0];
      if (zu && zu.v.trim().length > zu.o.trim().length) { release(x); if (!ke && k.s === 'S2') begin('FD', x.d, x.t, x.u); }
      else if (open && (ke || zu)) { open.stat = 'CANCELLED'; [open.ad, open.at] = at(x.d, x.t, 1); open.log.push(['SWW_WI_COMP_EVENT_RECEIVE_IBF', open.ad, open.at, x.u]); open.top.stat = 'CANCELLED'; open.top.ad = open.ad; open.top.at = open.at; open = null; events.push([objtype, k.e, 'SIGNIFICANTLYCHANGED', x.d, x.t, x.u, 'WORKITEM']); }
      if (ke?.v === 'B') begin('PH', x.d, x.t, x.u);
    }
  }
  // --- Requisitions that need a release, by item
  for (const x of q("SELECT b.BANFN n, b.BNFPO p, b.WERKS w, b.ERNAM u, b.BADAT d, b.FRGZU z, (SELECT MIN(h.UDATE||h.UTIME||h.USERNAME) FROM CDHDR h WHERE h.MANDANT=b.MANDT AND h.OBJECTCLAS='BANF' AND h.OBJECTID=b.BANFN AND h.TCODE IN ('ME54N','ME54','ME55')) e FROM EBAN b WHERE b.FRGST<>'' ORDER BY 1,2")) {
    const f = flow(REQ, 'BUS2009', x.n + x.p, '', x.d, hour(), x.u, [['RELEASECODE', 'DH'], ['_WF_INITIATOR', 'US' + x.u]]), a = agentOf('DH', x.w); f.name = `${x.n} ${x.p}`; f.text = `Release of requisition ${f.name}`; if (x.e && x.e.slice(0, 14) <= f.d + f.t) f.t = f.log[0][2] = at(x.e.slice(0, 8), x.e.slice(8, 14), -4000)[1];
    const s = step(f, 'TS00007986', ...at(f.d, f.t, 1), [a], { text: `Release requisition ${f.name}`, late: later(f.d, 3), event: 'RELEASED' }); events.push(['BUS2009', f.key, 'RELEASESTEPCREATED', f.d, f.t, x.u, REQ]);
    if (x.z.trim() && x.e) { const [d, t] = at(x.e.slice(0, 8), x.e.slice(8, 14), 1); done(s, d, t, x.e.slice(14), a === x.e.slice(14) && r.chance(.85) ? 'inbox' : 'event'); inform(f, 'TS00008018', d, t, x.u); }
  }
  // --- Bills blocked for their price. The buyer checks, then accounts payable releases. No event ends these items when somebody or the nightly job releases the bill elsewhere.
  const free = new Map(q("SELECT h.OBJECTID o, MIN(h.UDATE||h.UTIME||h.USERNAME) e FROM CDHDR h WHERE h.OBJECTCLAS IN ('BELEG','INCOMINGINVOICE') AND h.TCODE='MRBR' GROUP BY 1").map(x => [x.o, x.e])), since = addDays(c.start, r.int(0, 60)), batch = new Set([sys.users.batch]);
  const blocked = q("SELECT i.BELNR n, i.GJAHR j, i.BUKRS b, i.CPUDT d, i.CPUTM t, i.USNAM u, MIN(s.EBELN) e, (SELECT b.BELNR FROM BKPF b WHERE b.MANDT=i.MANDT AND b.AWTYP='RMRP' AND b.AWKEY=i.BELNR||i.GJAHR AND b.BUKRS=i.BUKRS) f, MAX(s.SPGRP) x FROM RBKP i JOIN RSEG s ON s.MANDT=i.MANDT AND s.BELNR=i.BELNR AND s.GJAHR=i.GJAHR WHERE i.CPUDT>=? AND (s.SPGRP='X' OR i.BELNR||i.GJAHR IN (SELECT OBJECTID FROM CDPOS WHERE FNAME='SPGRP' AND TABNAME='RSEG')) GROUP BY i.BELNR, i.GJAHR ORDER BY 1,2", since), buyers = new Map(q('SELECT EBELN e, ERNAM u FROM EKKO').map(x => [x.e, x.u]));
  const lost = r.int(2, 5), errors = []; L.free = free;
  for (const x of blocked) {
    x.buyer = buyers.get(x.e);
    const f = flow(PRICE, 'BUS2081', x.n + x.j, '', ...at(x.d, x.t, 2), x.u, [['_WF_INITIATOR', 'US' + x.u]]); f.name = `${x.n} ${x.j}`; f.text = `Blocked invoice ${f.name}, order ${x.e}`; events.push(['BUS2081', f.key, 'BLOCKEDPRICE', x.d, x.t, x.u, PRICE]);
    const m = step(f, 'TS90000032', ...at(f.d, f.t, 1), [], { background: true, text: `Mail about blocked invoice ${f.name}` }), e = [free.get(x.n + x.j), free.get(`${x.b}${x.f}${x.j}`), free.get(`800${x.b}${x.f}${x.j}`)].find(Boolean);
    if (errors.length < lost && r.chance(.02)) { m.stat = f.stat = 'ERROR'; m.error = [' Recipient has no address in office system', x.buyer]; m.log.push(['SWW_WI_EXECUTE_NEW', ...at(f.d, f.t, 2), 'WF-BATCH']); errors.push(f); continue; }
    done(m, ...at(f.d, f.t, 3), 'WF-BATCH'); m.agent = 'WF-BATCH'; m.log.splice(1); m.log.push(['SWW_WI_EXECUTE_NEW', m.ad, m.at, 'WF-BATCH']);
    const s = step(f, 'TS90000031', ...at(f.d, f.t, 4), [x.buyer], { text: `Check price: invoice ${f.name}, order ${x.e}` }), stop = e ? e.slice(0, 14) : end + '180000', day = work(addDays(x.d, r.int(0, 9))), t = day === x.d ? at(x.d, x.t, r.int(900, 9000)) : [day, hour()];
    if (!(t[0] + t[1] < stop && r.chance(Math.max(.5, habit(x.buyer))) && here(x.buyer, t[0]))) continue; done(s, ...t, x.buyer);
    const p = step(f, 'TS20000704', ...at(...t, 2), [x.u], { text: `Process blocked invoice ${f.name}` }), who = e?.slice(14); if (!e || batch.has(who) || !here(who, e.slice(0, 8))) continue; if (who !== x.u) p.log.push(['SWW_WI_FORWARD', ...at(...t, 2), x.u, who]), p.users = [who]; const z = at(e.slice(0, 8), e.slice(8, 14), 2); done(p, ...z, who); close(f, ...z);
  }
  // --- Parked bills
  const ap = sys.users.by?.ap ?? [], old = q("SELECT v.BUKRS b, v.BELNR n, v.GJAHR j, v.CPUDT d, v.CPUTM t, v.USNAM u FROM VBKPF v JOIN BKPF k ON k.MANDT=v.MANDT AND k.BUKRS=v.BUKRS AND k.BELNR=v.BELNR AND k.GJAHR=v.GJAHR WHERE k.BSTAT='V' ORDER BY 4,5");
  for (const x of old) { const f = flow('WS00400004', 'FIPP', x.b + x.n + x.j, '', ...at(x.d, x.t, 2), x.u, [['_WF_INITIATOR', 'US' + x.u]]); f.name = `${x.b} ${x.n} ${x.j}`; f.text = `Complete parked document ${f.name}`; step(f, 'TS00407848', ...at(f.d, f.t, 1), [...new Set([x.u, ...ap.slice(0, 2)])], { text: f.text }); events.push(['FIPP', f.key, 'CREATED', x.d, x.t, x.u, 'WS00400004']); }
  // One that fell over some days ago and will be started again
  if (all.length > 40) { const near = all.filter(f => f.task === PRICE && f.d >= addDays(end, -4) && f.stat !== 'ERROR').at(-1); if (near) { near.steps.splice(1); const m = near.steps[0]; near.stat = 'STARTED'; m.stat = 'READY'; delete m.ad; near.ad = undefined; m.retry = 1; m.log = m.log.slice(0, 1); L.retry = near; } }

  // --- Numbers in the order of time. What was finished long ago went into the archive.
  const items = all.flatMap(f => [f, ...f.steps]).sort((a, b) => a.d + a.t < b.d + b.t ? -1 : a.d + a.t > b.d + b.t ? 1 : 0); let id = r.int(1800000, 4600000); for (const x of items) x.id = pad(id += r.int(1, 9), 12);
  const gone = f => f.stat === 'COMPLETED' && f.ad < cut || f.stat === 'CANCELLED' && f.ad < cut, kept = all.filter(f => !gone(f)), archived = all.length - kept.length;
  const stamp = (d, t) => +(d + t) || 0, users = new Set(q('SELECT BNAME b FROM USR02').map(x => x.b)), HEAD = 'WI_ID WI_TYPE WI_LANG WI_TEXT WI_STAT WI_CD WI_CT WI_AED WI_AAGENT WI_CRUSER WI_CHCKWI WI_CBFB WI_RH_TASK WI_PRIO WI_CONFIRM WI_COMP_EV RETRY_CNT TOP_WI_ID PARENT_WI WFD_ID WFD_VERSION WFD_EXETYP TOP_TASK CREA_TMP WI_CREATOR WI_FORW_BY WI_DH_STAT NOTE_COUNT'.split(' ');
  for (const f of kept) for (const x of [f, ...f.steps]) {
    const top = x === f, row = { WI_ID: x.id, WI_TYPE: x.type, WI_LANG: 'E', WI_TEXT: x.text, WI_STAT: x.stat, WI_CD: x.d, WI_CT: x.t, WI_AED: x.ad, WI_AAGENT: x.agent, WI_CRUSER: 'WF-BATCH', WI_CHCKWI: top ? '' : f.id, WI_CBFB: top ? '' : 'SWP_CALLBACK_WI', WI_RH_TASK: x.task, WI_PRIO: 5, WI_CONFIRM: '', WI_COMP_EV: x.event ? 'X' : '', RETRY_CNT: x.retry, TOP_WI_ID: f.id, PARENT_WI: top ? '' : f.id, WFD_ID: top ? f.task : '', WFD_VERSION: top ? ver.get(f.task) : '', WFD_EXETYP: top ? 'S' : '', TOP_TASK: f.task, CREA_TMP: stamp(x.d, x.t), WI_CREATOR: top ? 'US' + f.who : 'WI' + f.id, WI_FORW_BY: x.log.find(l => l[0] === 'SWW_WI_FORWARD')?.[3], WI_DH_STAT: x.late && x.stat !== 'COMPLETED' && x.late < end ? '8998' : '' };
    if (x.ad && x.d + x.t > x.ad + x.at) throw new Error(`work item ${x.text} ends before it begins`);
    db.insert('SWWWIHEAD', row); x.log.forEach(([METHOD, METH_EDATE, METH_ETIME, METH_USER, to], n) => db.insert('SWWLOGHIST', { WI_ID: x.id, METHOD, METH_EDATE, METH_ETIME, LOG_COUNT: n + 1, METH_USER, TIMESTAMP: stamp(METH_EDATE, METH_ETIME), ...(to && { PARA_NAM_1: 'NEW_AGENT', PARA_VAL_1: 'US' + to }) }));
    db.insert('SWW_CONTOB', { WI_ID: x.id, ELEMENT: top ? { BUS2081: 'INCOMINGINVOICE', FIPP: 'PARKEDDOCUMENT', BUS2009: 'REQUISITIONITEM' }[f.objtype] ?? 'PURCHASINGDOCUMENT' : '_WI_OBJECT_ID', TAB_INDEX: 0, TYPE: 'O', OBJTYPE: f.objtype, OBJKEY: f.key }); db.insert('SWW_WI2OBJ', { GUID: guid(r), WI_ID: x.id, TOP_WI_ID: f.id, WI_RH_TASK: x.task, CREA_TMP: stamp(x.d, x.t), CATID: 'BO', INSTID: f.key, TYPEID: f.objtype, WI_RELTYPE: '01' });
    if (top) { for (const [ELEMENT, VALUE] of f.cont) db.insert('SWW_CONT', { WI_ID: x.id, ELEMENT, TAB_INDEX: 0, ELEMLENGTH: VALUE.length, TYPE: 'C', VALUE }); db.insert('SWP_HEADER', { WF_ID: x.id, WFD_ID: f.task, WFD_VERS: ver.get(f.task), WFD_EXETYP: 'S', WFD_NAME: TASKS.find(t => t[0] === f.task)[2].slice(0, 40), PRIORITY: 5, WF_INITIAT: 'US' + f.who, NODE_COUNT: f.steps.length }); f.steps.forEach((s, n) => db.insert('SWPSTEPLOG', { WF_ID: x.id, NODE_ID: 10 * n + 4, NODE_P_IND: 0, LOG_DATE: s.d, LOG_TIME: s.t, LOG_COUNT: n + 1, WI_ID: s.id, TASK_ID: s.task, WI_AGENT: s.agent, WI_AED: s.ad, WI_AET: s.at, RETURNCODE: s.stat === 'COMPLETED' ? '0' : '' })); continue; }
    if (x.type === 'W') for (const u of x.users.filter(Boolean)) { db.insert('SWWORGTASK', { WI_ID: x.id, ORG_OBJ: 'US' + u, TASK_OBJ: x.task }); if (['READY', 'SELECTED', 'STARTED'].includes(x.stat)) db.insert('SWWUSERWI', { USER_ID: u, WI_ID: x.id, TASK_OBJ: '' }); }
    if (x.late) db.insert('SWWWIDEADL', { WI_ID: x.id, WI_LED: x.late, WI_LET: x.t, WI_LEACT: 'SWW_WI_DEADLINE_CALLBACK' }); if (x.error) db.insert('SWWWIRET', { WI_ID: x.id, CODE: 5, ERRORTYPE: 1, WORKAREA: 'SO', MESSAGE: '013', NAME: 'SENDTASKDESCRIPTION', VARIABLE1: x.error[1], WI_AED: x.d, WI_AET: x.t });
  }
  // Open items that wait for an event, and the event trace, which basis switches on only for some days
  let n = r.int(40000, 90000); for (const f of kept) for (const s of f.steps) if (s.event && s.stat === 'READY') for (const EVENT of [s.event, 'REJECTED']) db.insert('SWEINSTCOU', { RECINSTNUM: ++n, OBJTYPE: f.objtype, EVENT, RECTYPE: 'WORKITEM', OBJKEY: f.key, RECID: s.id, RECINDEX: 0 });
  const trace = addDays(end, -r.int(3, 9)); let ev = r.int(600000, 2500000); const run = new Map(all.map(f => [f.key + f.d, f])); for (const [OBJTYPE, OBJKEY, EVENT, EV_DATE, EV_TIME, EV_USER, RECTYPE] of events.sort((a, b) => a[3] + a[4] < b[3] + b[4] ? -1 : a[3] + a[4] > b[3] + b[4] ? 1 : 0)) { ev += r.int(1, 30); if (EV_DATE >= trace) db.insert('SWELOG', { EVENT_ID: ev, RECTYPE, RECID: run.get(OBJKEY + EV_DATE)?.id ?? '', RECFB: RECTYPE === 'WORKITEM' ? 'SWW_WI_COMP_EVENT_RECEIVE_IBF' : 'SWW_WI_CREATE_VIA_EVENT_IBF', RFCDEST: '', OBJTYPE, OBJKEY, EVENT, EV_PROGRAM: OBJTYPE === 'BUS2081' ? 'SAPLMR1M' : 'SAPLMEPO', EV_DATE, EV_TIME, EV_USER }); }
  put(sys, 'NRIV', { OBJECT: 'SWW_WIID', NRRANGENR: '01', TOYEAR: '0000', FROMNUMBER: '000000000001', TONUMBER: '999999999999', NRLEVEL: pad(id + 20 - id % 20, 20) }); put(sys, 'TNRO', { OBJECT: 'SWW_WIID', DOMLEN: 'SWW_WIID', PERCENTAGE: 5, BUFFER: 'X', NOIVBUFFER: 20 });
  if (archived) { let doc = +(q('SELECT MAX(DOCUMENT) d FROM ADMI_RUN')[0].d ?? 0); for (let d = addDays(c.start, 200), k = 0; k < 2; k++, d = addDays(d, 365)) { const day = d > end ? addDays(end, -20) : d, DOCUMENT = pad(++doc, 6); if (k && day <= addDays(c.start, 200)) break; put(sys, 'ADMI_RUN', { DOCUMENT, OBJECT: 'WORKITEM', CREAT_DATE: day, CREAT_TIME: '220415', USER_NAME: sys.users.batch, COMMENTS: k ? `completed until ${cut}` : 'completed until go-live year plus ten', CLIENT: '800', SYSID: 'PRD', STATUS: '0', DELETE_FLG: '', ORIGINAL_CLIENT: '800' }); put(sys, 'ADMI_FILES', { DOCUMENT, ARCHIV_KEY: `${DOCUMENT}-001WORKITEM`, CREAT_DATE: day, CREAT_TIME: '220415', OBJ_COUNT: k ? archived : r.int(4000, 9000), FILE_SIZE: (k ? archived : 6000) * 5200, FILENAME: `WORKITEM_${day}_${DOCUMENT}_0.ARCHIVE` }); } }
  for (let d = c.start; d <= end; d = addDays(d, 1)) if (d.endsWith('01')) for (const [p, k] of [['RSWWDHEX', 480], ['RSWWCLEAR', 30], ['RSWWERRE', 700]]) if (db.count('TBTCP', { PROGNAME: p }) || p !== 'RSWWERRE') sys.use('R', p, 'WF-BATCH', d, k);
  L.flows = { kept, archived, errors, cut };
}
