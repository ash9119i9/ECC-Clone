// Links to other systems, queues that stand still, background jobs of all areas, print lists and dumps.
import { addDays, pad, weekday } from '../../core/util.js';
import { build } from '../../landscape/abap/catalogue.js';
import { networkOf } from '../../landscape/landscape.js';
import { put } from '../kit.js';

const TIME = r => `${pad(r.int(7, 19), 2)}${pad(r.int(0, 59), 2)}${pad(r.int(0, 59), 2)}`, hex = (r, n) => Array.from({ length: n }, () => r.int(0, 15).toString(16)).join('').toUpperCase();
/* Before the history, after the programs are known. Destinations and jobs. */
export function landscape(sys, c) {
  const { db } = sys, r = sys.rng.fork('legacy/links'), cat = build(sys.seed), L = sys.legacy, U = sys.users, end = c.end, host = n => `${n}.${networkOf(c)}`, opt = h => `H=${h},S=00,M=800,U=RFCUSER,Z=,L=EN,`; sys.moreIdocs = () => ownMessages(sys, c);
  // Live connections: each is named by a port, a job step or a queue.
  L.live = [['DEALER_PORTAL', 'T', `H=${host('portal01')},N=portalrfc,G=sapgw00,g=sapgw00,`, 'dealer portal'], ['EINV_PORTAL', 'G', `H=${host('einvoice-gsp')},I=443,`, 'e-invoice service'], ['PAYROLL_FTP', 'T', `H=${host('payroll01')},N=sapftp,G=sapgw00,g=sapgw00,`, 'payroll firm'], ['BIW_PRD', '3', opt(host('biw01')), 'reporting system'], ['EDI_CONV', 'T', `H=${host('edi01')},N=edirfc,G=sapgw00,g=sapgw00,`, 'EDI converter']]; for (const [RFCDEST, RFCTYPE, RFCOPTIONS] of L.live) put(sys, 'RFCDES', { RFCDEST, RFCTYPE, RFCOPTIONS });
  for (const [PORT, dir, DESCRI] of [['EDI_FILE', 'edi', 'Orders to vendors'], ['EDI_CUST', 'edi_cust', 'Customers, EDI converter'], ['EINV', 'einv', 'E-invoices']]) { put(sys, 'EDIPORT', { PORT, PORTTYP: '3', DESCRI }); put(sys, 'EDIPOD', { PORT, OUTPUTDIR: `/usr/sap/interface/${dir}/out/`, INPUTDIR: `/usr/sap/interface/${dir}/in/`, OUTPUTFUNC: 'EDI_PATH_CREATE_CLIENT_DOCNUM', VERSIO: '3', LOGDES: { EDI_CUST: 'EDI_CONV', EINV: 'EINV_PORTAL' }[PORT] ?? '' }); }
  for (const [p, t] of [['BIWCLNT800', 'BIW_PRD'], ['OLDWMS', 'WMS_OLD']]) put(sys, 'EDPP1', { PARNUM: p, PARTYP: 'LS', USRTYP: 'US', USRKEY: U.basis, USRLNG: 'E', MATLVL: t === 'BIW_PRD' ? '' : 'I' });
  // Dead ones
  const known = db.query('SELECT RFCDEST d FROM RFCDES').map(x => x.d); L.dead = r.shuffle([['DEALER_TEST', 'G', `H=${host('dealers-test')},I=8443,`, 'test server of the dealer portal'], ['EINV_SANDBOX', 'G', `H=${host('einv-sandbox')},I=443,`, 'trial of the e-invoice service'], ['PLC_TEST', 'T', 'H=10.20.9.31,N=plcgate,G=sapgw00,', 'trial with the machine controllers in 2019'], ['HR_VENDOR_OLD', '3', opt('10.20.4.90'), 'payroll firm until 2018'], ['CRM_DEMO', '3', opt(host('crmdemo')), 'demo of a sales tool'], ['SCANNER_GW', 'T', `H=${host('scangw')},N=scan,G=sapgw00,`, 'first scanner project'], ['ITS_OLD', 'H', `H=${host('its')},I=8000,`, 'old web server']]).filter(x => !known.includes(x[0])).slice(0, r.int(3, 5)); for (const [RFCDEST, RFCTYPE, RFCOPTIONS] of L.dead) put(sys, 'RFCDES', { RFCDEST, RFCTYPE, RFCOPTIONS });
  // Jobs with SAP's own programs
  const job = (name, program, freq, time, x = {}) => { if (!sys.jobs.some(j => j.name === name)) sys.jobs.push({ name, program, freq, time, user: U.batch, variant: 'STANDARD', ...x }); };
  `EDI_SEND RSEOUT00 daily 104500
OUTPUT_ORDERS RSNAST00 daily 111500
MD_CHANGE_POINTS RBDMIDOC daily 034000
LIS_UPDATE RMCENEUA weekly 010000
FI_BALANCE_CHECK SAPF190 monthly 041000
FI_INTEREST RFINTITAR monthly 050000
CO_PLAN_COPY RKPLNC02 monthly 022000
PM_DEADLINES RISTRA20H daily 011000
HR_ORG_SYNC RHINTE30 weekly 023000
SAP_COLLECTOR RSCOLL00 daily 000500
SAP_REORG_BDC RSBDCREO weekly 021500
SAP_REORG_DUMPS RSSNAPDL weekly 022500
SAP_SPOOL_CHECK RSPO0043 daily 025000
BDC_RUN RSBDCSUB daily 123000
WORKFLOW_ERRORS RSWWERRE daily 003000
TRFC_RETRY RSARFCEX daily 143000
IDOC_ARCHIVE RSEXARCA monthly 030000
STATISTICS_OPT SAPLSDB2 weekly 000100`.split('\n').forEach(l => job(...l.split(' ')));
  // Jobs that stop every time, because the user they run as left or their input is gone. The first runs of the two years were good.
  const own = r.shuffle(sys.jobs.filter(j => j.custom && cat.objects.some(o => o.more && o.name === j.program))), gone = L.left.filter(x => x.to >= addDays(c.start, 60) && x.to <= addDays(end, -60)); L.failing = [];
  const made = j => cat.objects.find(o => o.name === j.program).on, fits = (j, list) => list.filter(x => x.to > addDays(made(j), 30) && L.team.find(t => t.id === x.id).from <= made(j));
  own.slice(0, r.int(2, 3)).forEach((j, i) => { const g = i === 0 && fits(j, gone)[0]; j.failFrom = g ? addDays(g.to, 5) : addDays(end, -r.int(75, 260)); if (g) { j.user = g.id; j.owner = g.id; } L.failing.push({ name: j.name, program: j.program, from: j.failFrom, why: g ? `it runs as ${g.id}, who left` : 'every run stops at once' }); });
  // Scheduled by somebody who left, but it runs as the background user.
  L.orphans = own.slice(3).filter(j => fits(j, L.left).length).slice(0, r.int(2, 5)).map(j => { const o = r.pick(fits(j, L.left)); j.owner = o.id; return [j.name, o.id, o.to]; });
  job('ZOLD_STOCK_MAIL', 'RM07MLBS', 'weekly', '060000', { to: addDays(c.start, r.int(60, 300)), variant: 'MAIL' });
}

/* Messages with customers: invoices go out to the customers with EDI, their orders come in, a few of them are refused.
   They are planned before the numbers are given, see messages() in landscape.js. */
function ownMessages(sys, c) {
  const { db } = sys, r = sys.rng.fork('legacy/messages'), L = sys.legacy, q = (s, ...a) => db.query(s, ...a), day = n => { let d = addDays(c.end, -r.int(0, n)); if (d < c.start) d = c.end; return weekday(d) === 0 ? addDays(d, -1) : d; };
  const inv = q("SELECT v.VBELN, v.ERDAT, v.ERZET, v.KUNAG, v.NETWR, v.WAERK FROM VBRK v WHERE v.VBTYP='M' AND v.ERDAT>=? ORDER BY v.VBELN", c.start), by = Map.groupBy(inv, x => x.KUNAG), edi = L.ediCustomers = L.ediCustomers?.length ? L.ediCustomers : [...by].sort((a, b) => b[1].length - a[1].length || (a[0] < b[0] ? -1 : 1)).slice(1, 1 + r.int(2, 4)).map(x => x[0]);
  const M = L.messages = { invoices: inv.filter(x => edi.includes(x.KUNAG)), orders: q("SELECT VBELN, ERDAT, ERZET, KUNNR, BSTNK FROM VBAK WHERE BSARK='EDI' ORDER BY VBELN"), refused: edi.length ? Array.from({ length: r.int(3, 9) }, (_, i) => ({ VBELN: 'R' + i, KUNNR: r.pick(edi), ERDAT: day(120), ERZET: TIME(r), BSTNK: `PO${r.int(10000, 99999)}`, text: r.pick(['Sold-to party not found for GLN 890123', 'Material of customer 77-1203 is not assigned', 'Requested delivery date is in the past', 'Unit of measure PCS is not defined']) })) : [] };
  return Object.entries(M).flatMap(([kind, l]) => l.map(x => ({ kind, key: x.VBELN, d: x.ERDAT, t: x.ERZET })));
}

/* After the history: messages with customers, queues, sessions, lists and dumps. */
export function after(sys, c) {
  const { db } = sys, r = sys.rng.fork('legacy/queues'), L = sys.legacy, U = sys.users, end = c.end, q = (s, ...a) => db.query(s, ...a), staff = Object.values(U.by).flat(), day = n => { let d = addDays(end, -r.int(0, n)); return weekday(d) === 0 ? addDays(d, -1) : d; }; L.stuck = [];
  for (const [m, t] of [['DESADV', 'DELVRY03'], ['ORDRSP', 'ORDERS05']]) put(sys, 'EDIMSG', { MESTYP: m, IDOCTYP: t, CIMTYP: '', RELEASED: '700' });
  // Customers with EDI: invoices go out, a few orders come in.
  const M = L.messages ?? (ownMessages(sys, c), L.messages), idoc = (kind, key, x, st, segs) => { const DOCNUM = sys.idocNumbers.get(`${kind}|${key}`), t = x.CRETIM; db.insert('EDIDC', { DOCNUM, DOCREL: '750', UPDDAT: x.CREDAT, UPDTIM: t, MAXSEGNUM: segs.length, ...x }); st.forEach(([STATUS, STATXT, y], i) => db.insert('EDIDS', { DOCNUM, LOGDAT: x.CREDAT, LOGTIM: t, COUNTR: i + 1, CREDAT: x.CREDAT, CRETIM: t, STATUS, UNAME: U.batch, REPID: 'SAPLEDI1', STATXT, ...y })); segs.forEach(([SEGNAM, SDATA], i) => db.insert('EDID4', { DOCNUM, COUNTER: '000', SEGNUM: i + 1, SEGNAM, PSGNUM: 0, HLEVEL: '01', DTINT2: 1000, SDATA })); return DOCNUM; };
  const edi = L.ediCustomers;
  const own = 'PRDCLNT800', out = { DIRECT: '1', SNDPOR: 'SAPPRD', SNDPRT: 'LS', SNDPRN: own, RCVPOR: 'EDI_CUST', RCVPRT: 'KU', OUTMOD: '2' }, p = (v, n) => String(v ?? '').padEnd(n);
  for (const k of edi) { put(sys, 'EDPP1', { PARNUM: k, PARTYP: 'KU', USRTYP: 'US', USRKEY: U.batch, USRLNG: 'E' }); put(sys, 'EDP13', { RCVPRN: k, RCVPRT: 'KU', RCVPFC: 'BP', MESTYP: 'INVOIC', OUTMOD: '2', RCVPOR: 'EDI_CUST', IDOCTYP: 'INVOIC02', PCKSIZ: 1, STD: 'X', STDMES: 'INVOIC', USRTYP: 'US', USRKEY: U.batch, USRLNG: 'E' }); put(sys, 'EDP13', { RCVPRN: k, RCVPRT: 'KU', RCVPFC: 'SH', MESTYP: 'DESADV', OUTMOD: '2', RCVPOR: 'EDI_CUST', IDOCTYP: 'DELVRY03', PCKSIZ: 1, STD: 'X', STDMES: 'DESADV', USRTYP: 'US', USRKEY: U.batch, USRLNG: 'E' }); put(sys, 'EDP21', { SNDPRN: k, SNDPRT: 'KU', SNDPFC: 'SP', MESTYP: 'ORDERS', EVCODE: 'ORDE', SYNCHK: 'X', USRTYP: 'US', USRKEY: U.batch, USRLNG: 'E' }); put(sys, 'EDPAR', { KUNNR: k, PARVW: 'AG', EXPNR: `GLN${pad(r.int(1, 99999), 9)}`, INPNR: k }); }
  for (const x of M.invoices) idoc('invoices', x.VBELN, { ...out, RCVPRN: x.KUNAG, RCVPFC: 'BP', MESTYP: 'INVOIC', IDOCTP: 'INVOIC02', STATUS: '03', CREDAT: x.ERDAT, CRETIM: x.ERZET }, [['01', 'IDoc generated'], ['30', 'IDoc ready for dispatch (ALE service)'], ['03', 'Data passed to port OK']], [['E1EDK01', `${p('', 6)}${p(x.WAERK, 12)}${p('', 21)}${p(x.VBELN, 35)}`], ['E1EDKA1', `RE ${p(x.KUNAG, 17)}`], ['E1EDS01', `010${x.NETWR.toFixed(2).padStart(18)}`]]);
  for (const x of M.orders) idoc('orders', x.VBELN, { DIRECT: '2', SNDPOR: 'EDI_CUST', SNDPRT: 'KU', SNDPRN: x.KUNNR, SNDPFC: 'SP', RCVPOR: 'SAPPRD', RCVPRT: 'LS', RCVPRN: own, MESTYP: 'ORDERS', IDOCTP: 'ORDERS05', STATUS: '53', CREDAT: x.ERDAT, CRETIM: x.ERZET }, [['50', 'IDoc added'], ['64', 'IDoc ready to be transferred to application'], ['62', 'IDoc passed to application'], ['53', `Standard order ${x.VBELN} saved`]], [['E1EDK01', `${p('', 39)}${p(x.BSTNK, 35)}`], ['E1EDKA1', `AG ${p(x.KUNNR, 17)}`]]);
  L.openIdocs = M.refused.map(x => [idoc('refused', x.VBELN, { DIRECT: '2', SNDPOR: 'EDI_CUST', SNDPRT: 'KU', SNDPRN: x.KUNNR, SNDPFC: 'SP', RCVPOR: 'SAPPRD', RCVPRT: 'LS', RCVPRN: own, MESTYP: 'ORDERS', IDOCTP: 'ORDERS05', STATUS: '51', CREDAT: x.ERDAT, CRETIM: x.ERZET }, [['50', 'IDoc added'], ['64', 'IDoc ready to be transferred to application'], ['62', 'IDoc passed to application'], ['51', x.text, { STATYP: 'E' }]], [['E1EDK01', `${p('', 39)}${p(x.BSTNK, 35)}`], ['E1EDKA1', `AG ${p(x.KUNNR, 17)}`]]), x.KUNNR, x.ERDAT, x.BSTNK, x.text]);

  // Calls to other systems that never got through (SM58), and queues that wait (SMQ1).
  const calls = [['DEALER_PORTAL', 'PORTAL_DOCUMENT_POST', 'SYSFAIL', 'Timeout during allocate / CPIC-CALL', 'ThSAPCMRCV'], ['BIW_PRD', 'RSAR_TRFC_DATA_RECEIVED', 'CPICERR', 'connection to partner host biw01 broken'], ['EDI_CONV', 'EDI_DATA_INCOMING', 'CPICERR', 'program edirfc not registered'], ['PAYROLL_FTP', 'Z_IF_FILE_SEND', 'SYSFAIL', 'No authorization for directory /out']], many = r.pick(calls), call = (dest, i, d, state, fm, msg, user) => ({ ARFCIPID: hex(r, 8), ARFCPID: hex(r, 4), ARFCTIME: hex(r, 8), ARFCTIDCNT: pad(i + 1, 4), ARFCDEST: dest, ARFCLUWCNT: '00000001', ARFCSTATE: state, ARFCFNAM: fm, ARFCRETURN: '', ARFCUZEIT: TIME(r), ARFCDATUM: d, ARFCUSER: user, ARFCRETRYS: state === 'CPICERR' ? 30 : 0, ARFCMSG: msg.slice(0, 50) });
  for (const x of calls) { const big = x === many, n = big ? r.int(80, 420) : r.int(1, 3), since = big ? r.int(35, 120) : 4; for (let i = 0; i < n; i++) db.insert('ARFCSSTATE', call(x[0], i, addDays(end, -(big ? i ? r.int(0, since) : since : r.int(0, 3))), x[2], x[1], x[3], r.pick([U.batch, r.pick(staff)]))); if (big) L.stuck.push([`ARFCSSTATE/${x[0]}`, [x[0], x[1]], `${n} calls of ${x[1]} to ${x[0]} have not got through, the oldest from about ${addDays(end, -since)}: ${x[3]}`]); else (L.waiting ??= []).push([`ARFCSSTATE/${x[0]}`, x[0], n]); }
  if (r.chance(.6)) { const n = r.int(20, 160), QNAME = 'MATMAS_WMS'; for (let i = 0; i < n; i++) db.insert('TRFCQOUT', { ARFCIPID: hex(r, 8), ARFCPID: hex(r, 4), ARFCTIME: hex(r, 8), ARFCTIDCNT: pad(i + 1, 4), QNAME, DEST: 'WMS_PRD', QCOUNT: i + 1, QSTATE: i ? 'READY' : 'SYSFAIL', QRFCUSER: U.batch, QRFCFNAM: 'IDOC_INBOUND_ASYNCHRONOUS', QRFCDATUM: addDays(end, -50 + Math.floor(i * 50 / n)), QRFCUZEIT: TIME(r), QLUWCNT: '00000001', ERRMESS: i ? '' : 'Material master is being changed by another user' }); L.stuck.push([`TRFCQOUT/${QNAME}`, [QNAME, 'WMS_PRD'], `The queue ${QNAME} stands still for about 50 days. Its first entry failed, ${n - 1} more wait behind it`]); }
  // Batch input sessions: group, state, how many, the report that makes them, the area of the one or two people who do
  const sessions = [['FREIGHT_BILL', 'E', 9, 'RFBIBL00', 'FI'], ['BANK_LINES', 'E', 3, 'RFEBBU00', 'FI'], ['VEND_TERMS', '', 2, 'RFBIKR00', 'FI'], ['PRICE_UPLOAD', 'E', 5, 'RV14BTCI', 'MM'], ['STOCK_COUNT', 'F', 12, 'RM07II34', 'MM'], ['PAYROLL_JV', 'E', 4, 'RFBIBL00', 'CO'], ['OPEN_ORDERS', 'F', 1, 'RVINVB00', 'SD']];
  r.shuffle(sessions).slice(0, r.int(4, 7)).forEach(([GROUPID, QSTATE, n, PROGID, a], i) => {
    let sum = 0, oldest = end; const people = r.shuffle([...U['at_' + a] ?? staff]).slice(0, r.int(1, 2)), age = Math.min(400, Math.max(30, Math.round((Date.UTC(end.slice(0, 4), +end.slice(4, 6) - 1, end.slice(6)) - Date.UTC(c.start.slice(0, 4), +c.start.slice(4, 6) - 1, c.start.slice(6))) / 864e5) - 5));
    for (let k = 0; k < n; k++) {
      const t = r.int(3, 160), e = QSTATE === 'E' ? r.int(1, Math.min(t, 30)) : 0, d = QSTATE === 'E' ? day(age) : day(20), u = r.pick(people), CREATOR = sys.staff?.who(u, '', d) ?? u, QID = `${d}${pad(i * 100 + k, 6)}${pad(r.int(0, 999999), 6)}`; if (d < oldest) oldest = d; sum += e;
      db.insert('APQI', { DESTSYS: 'PRD', DESTAPP: 'BDC', DATATYP: 'BDC', MANDANT: '800', GROUPID, PROGID, QATTRIB: '', QID, QSTATE, USERID: r.chance(.5) ? U.batch : CREATOR, CREATOR, CREDATE: d, CRETIME: TIME(r), TRANSCNT: t, TRANSCNTE: e, TRANSCNTF: QSTATE === '' ? 0 : t - e, QERASE: '' }); sys.use('R', PROGID, CREATOR, d);
      for (let x = 1; x <= t; x++) db.insert('APQD', { QID, TRANS: x, BLOCK: 1, SEGMT: 1, MSGCOUNT: r.int(2, 5), VARLEN: r.int(180, 1900) }); }
    if (QSTATE === 'E' && oldest <= addDays(end, -30)) L.stuck.push([`APQI/${GROUPID}`, [GROUPID], `${n} batch input sessions ${GROUPID} are in error with ${sum} transactions never posted, the oldest from ${oldest}`]); });
  // Only what has waited 30 days or more counts as stuck.
  for (const x of q("SELECT IFID i, COUNT(*) n, MIN(ERDAT) d FROM ZIF_ERRLOG WHERE CLEARED='' GROUP BY 1 HAVING d<=? ORDER BY 1", addDays(end, -30))) L.stuck.push([`ZIF_ERRLOG/${x.i}`, ['ZIF_ERRLOG', x.i], `${x.n} line${x.n > 1 ? 's' : ''} of file interface ${x.i} ${x.n > 1 ? 'were' : 'was'} refused since ${x.d} and nobody cleared ${x.n > 1 ? 'them' : 'it'}`]);

  // Print lists of the last days, older ones are deleted every week. Whoever made the output or ran the report owns the list.
  const FORM = { NEU: ['Purchase order', 'SMART'], MAHN: ['Reminder', 'SCRIPT'], RD00: ['Tax invoice', 'SCRIPT'], RD05: ['Invoice list', 'SCRIPT'], LD00: ['Delivery note', 'SCRIPT'], BA00: ['Order confirmation', 'SCRIPT'], ZGRN: ['Goods receipt slip', 'SCRIPT'], ZGPS: ['Gate pass', 'SCRIPT'], ZREJ: ['Rejection note', 'SCRIPT'], AN00: ['Quotation', 'SCRIPT'] }, since = addDays(end, -13), lists = [], month = [...sys.usage.keys()].reduce((m, k) => { const x = k.split('|')[3]; return x > m ? x : m; }, '');
  for (const x of q("SELECT KSCHL k, OBJKY o, USNAM u, DATVR d, UHRVR t FROM NAST WHERE VSTAT='1' AND NACHA='1' AND DATVR>=? ORDER BY DATVR, UHRVR, OBJKY", since)) { const [title, form] = FORM[x.k] ?? ['Output ' + x.k, 'SCRIPT']; lists.push([x.d, x.t, x.u, form, `${title} ${x.o.replace(/^0+/, '')}`]); }
  for (const x of q("SELECT o.JOBNAME j, p.PROGNAME g, p.AUTHCKNAM u, o.ENDDATE d, o.ENDTIME t FROM TBTCO o JOIN TBTCP p ON p.JOBNAME=o.JOBNAME AND p.JOBCOUNT=o.JOBCOUNT WHERE o.STATUS='F' AND o.ENDDATE>=? AND p.PROGNAME<>'' AND p.PROGNAME<>'RDDIMPDP' ORDER BY o.ENDDATE, o.ENDTIME, o.JOBNAME", since)) if (/^F110|^R[FM]|^Z/.test(x.g + x.j) && (x.u !== U.batch || r.chance(.5))) lists.push([x.d, x.t, x.u, r.pick(['LIST1S', 'LIST2S']), x.j.startsWith('F110') ? 'F110 payment list' : x.g]);
  const ran = [...sys.usage].map(([k, n]) => [...k.split('|'), n]).filter(x => x[3] === month); for (const [kind, name, u, , , n] of ran) if (kind === 'T' && ['MB52', 'FBL1N', 'FBL5N', 'FBL3N', 'ME2L', 'MB51', 'COOIS'].includes(name)) for (let i = Math.min(6, Math.floor(n / 9 + r.next())); i > 0; i--) lists.push([day(12), TIME(r), u, 'LIST1S', name]);
  let rq = r.int(41000, 98000); for (const [d, t, who, form, title] of lists.sort((a, b) => a[0] + a[1] < b[0] + b[1] ? -1 : 1)) { rq += r.int(1, 3); db.insert('TSP01', { RQIDENT: rq, RQCLIENT: '800', RQ0NAME: form.slice(0, 6), RQ1NAME: 'LP01', RQ2NAME: title.toUpperCase().replace(/ /g, '_').slice(0, 12), RQOWNER: who, RQFINAL: 'C', RQCRETIME: `${d}${t}00`, RQDELTIME: `${addDays(d, 8)}${t}00`, RQDEST: r.pick(['LP01', 'P010', 'P011', 'ZPDF']), RQCOPIES: 1, RQPRIO: 5, RQPAPER: 'DINA4', RQPJREQ: 1, RQPJDONE: r.chance(.95) ? 1 : 0, RQPJSERR: r.chance(.04) ? 1 : 0, RQTITLE: title }); }
  // Dumps, only in programs the user runs
  const cat = build(sys.seed), custom = new Set(cat.objects.filter(o => o.t === 'P').map(o => o.name)), OF = { MIGO: 'SAPLMIGO', MIGO_GO: 'SAPLMIGO', FBL1N: 'RFITEMAP', ME21N: 'SAPLMEGUI', ME22N: 'SAPLMEGUI', MB52: 'RM07MLBS', SP02: 'SAPLSPO1', VA01: 'SAPMV45A', CO11N: 'SAPLCORU_S', MIRO: 'SAPLMR1M' }, places = ran.filter(x => x[2] !== U.batch).map(([kind, name, u]) => kind === 'R' && custom.has(name) ? [[name, u], 3] : kind === 'T' && OF[name] ? [[OF[name], u], 1] : null).filter(Boolean);
  // Where a program stops: the line has a statement that can end with this error. SAP's programs have no source here, they get one fixed line each.
  // The error is raised by the program of the job, so the same job stops in the same line each night. A background job has no time limit.
  const CAN = [['TIME_OUT', 5, /^\s*(SELECT|LOOP AT)\b/i], ['DBIF_RSQL_INVALID_RSQL', 2, /^\s*SELECT\b.*\bIN\b/i], ['CONVT_NO_NUMBER', 3, /^\s*\w+-\w+\s*=\s*l_\w+\s*\.\s*$/i], ['TSV_TNEW_PAGE_ALLOC_FAILED', 2, /\bFROM (mseg|mkpf|mard|bseg|bkpf|ekpo|ekbe|vbap|vbrp|lips|afru|resb|cdhdr|cdpos|coep|bsis|konv|mara|marc)\b.*\bTABLE\b/i], ['CALL_FUNCTION_REMOTE_ERROR', 2, /\bDESTINATION\b/i], ['OBJECTS_OBJREF_NOT_ASSIGNED', 1, /->\w+\(/]], SAPS = [['TIME_OUT', 5], ['MESSAGE_TYPE_X', 3], ['DBIF_RSQL_INVALID_RSQL', 1], ['TSV_TNEW_PAGE_ALLOC_FAILED', 1]], f = (k, v) => k + pad(v.length, 3) + v, spot = new Map();
  const stop = (o, job) => { const k = o + '|' + (job ? 'job' : r.int(0, 2)); if (spot.has(k)) return spot.get(k); const src = sys.sources.get(o)?.split('\n'); let x = null;
    if (!src) { const e = r.weighted(SAPS.filter(e => !job || e[0] !== 'TIME_OUT')); x = [e, r.int(40, 2400)]; } else { const fit = CAN.map(([e, w, re]) => [e, w, src.flatMap((l, n) => l[0] !== '*' && re.test(l) ? [n + 1] : [])]).filter(e => e[2].length && !(job && e[0] === 'TIME_OUT') && !(e[0] === 'CONVT_NO_NUMBER' && !src.some(l => /^\s*SPLIT\b/i.test(l)))); if (fit.length) { const [e, l] = r.weighted(fit.map(([e, w, l]) => [[e, l], w])); x = [e, r.pick(l)]; } }
    spot.set(k, x); return x; }, dump = (row, o, at) => { if (at && !db.count('SNAP', row)) db.insert('SNAP', { ...row, FLIST: f('FC', at[0]) + f('AP', o) + f('AI', o) + f('AL', String(at[1])) }); };
  // A job whose user is gone does not start at all, so it leaves no dump.
  const noStart = new Set([...L.failing.filter(x => x.why.startsWith('it runs as')).map(x => x.name), ...sys.edges?.noDump ?? []]); // and jobs that stop for another reason than an error in the program
  for (const x of q("SELECT o.JOBNAME j, p.PROGNAME o, p.AUTHCKNAM u, o.ENDDATE d, o.ENDTIME t FROM TBTCO o JOIN TBTCP p ON p.JOBNAME=o.JOBNAME AND p.JOBCOUNT=o.JOBCOUNT WHERE o.STATUS='A' AND o.ENDDATE>=? ORDER BY 4,5,1", since)) if (!noStart.has(x.j)) dump({ DATUM: x.d, UZEIT: x.t, AHOST: 'sapprd01_PRD_00', UNAME: x.u, MODNO: r.int(31, 60), SEQNO: '000' }, x.o, stop(x.o, true));
  if (places.length) for (let i = r.int(18, 60); i > 0; i--) { const [o, u] = r.weighted(places); dump({ DATUM: day(13), UZEIT: TIME(r), AHOST: `sapprd01_PRD_0${r.int(0, 1)}`, UNAME: u, MODNO: r.int(0, 30), SEQNO: '000' }, o, stop(o)); }
}
