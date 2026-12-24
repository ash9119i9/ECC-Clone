// What the system writes about itself: programs and their use, transports and the transport system, jobs, spool, instances and profiles, backups, users and roles, addresses.
// Everything follows from tables that are there already, or is this company's own system set up once (profile, logon groups, backup plan).
import { pad, addDays } from '../../core/util.js';
import { inserter, derived } from './fill.js';

const HOST = 'sapprd01', SERVERS = [`${HOST}_PRD_00`, `${HOST}_PRD_01`], stamp = (d, t) => d + t;
// Profile of the instances. Names of the parameters: help.sap.com, Profile Parameters. Values: this system's.
const PROFILES = {
  DEFAULT: ['D', '', { SAPSYSTEMNAME: 'PRD', SAPDBHOST: HOST, 'rdisp/mshost': HOST, 'rdisp/msserv': 'sapmsPRD', 'enque/process_location': 'REMOTESA', 'enque/serverhost': HOST, 'enque/serverinst': '02', 'login/system_client': '800', 'login/no_automatic_user_sapstar': '1', 'login/min_password_lng': '8', 'login/min_password_digits': '1', 'login/min_password_letters': '1', 'login/password_expiration_time': '90', 'login/fails_to_user_lock': '5', 'login/failed_user_auto_unlock': '0', 'auth/rfc_authority_check': '1', 'rec/client': '800', 'rdisp/gui_auto_logout': '3600', 'zcsa/installed_languages': 'DE', 'zcsa/system_language': 'E', 'transport/systemtype': 'SAP', DIR_TRANS: '/usr/sap/trans' }],
  PRD_DVEBMGS00_sapprd01: ['I', '00', { SAPSYSTEM: '00', INSTANCE_NAME: 'DVEBMGS00', SAPLOCALHOST: HOST, 'rdisp/wp_no_dia': '20', 'rdisp/wp_no_btc': '8', 'rdisp/wp_no_vb': '4', 'rdisp/wp_no_vb2': '1', 'rdisp/wp_no_spo': '2', 'rdisp/max_wprun_time': '600', 'rdisp/btctime': '60', 'PHYS_MEMSIZE': '65536', 'em/initial_size_MB': '32768', 'ztta/roll_extension': '4000000000', 'abap/buffersize': '2500000', 'abap/heap_area_dia': '2000000000', 'abap/heap_area_nondia': '0', 'zcsa/table_buffer_area': '200000000', 'rtbb/buffer_length': '60000', 'icm/server_port_0': 'PROT=HTTP,PORT=8000', 'gw/max_conn': '2000' }],
  PRD_D01_sapprd01: ['I', '01', { SAPSYSTEM: '01', INSTANCE_NAME: 'D01', SAPLOCALHOST: HOST, 'rdisp/wp_no_dia': '25', 'rdisp/wp_no_btc': '4', 'rdisp/wp_no_vb': '2', 'rdisp/max_wprun_time': '600', 'rdisp/btctime': '60', 'PHYS_MEMSIZE': '49152', 'em/initial_size_MB': '24576', 'ztta/roll_extension': '4000000000', 'abap/buffersize': '2500000', 'abap/heap_area_dia': '2000000000', 'abap/heap_area_nondia': '0', 'zcsa/table_buffer_area': '200000000', 'icm/server_port_0': 'PROT=HTTP,PORT=8001', 'gw/max_conn': '2000' }] };
// Changed while the system runs, without a restart (help.sap.com says so for each)
const DYNAMIC = new Set(['rdisp/max_wprun_time', 'rdisp/gui_auto_logout', 'login/min_password_lng', 'login/min_password_digits', 'login/min_password_letters', 'login/password_expiration_time', 'login/fails_to_user_lock', 'login/failed_user_auto_unlock']);

export function repository(sys) {
  const { db } = sys, ins = inserter(db), fill = (t, sql, map) => derived(sys, t, sql, map), src = sys.sources || new Map(), get = n => src.get(n) || '';
  // The directory of programs is a view of the table with the sources
  if (!db.count('REPOSRC')) { const f = db.table('TRDIR').fields.map(x => x.name).filter(n => n !== 'NAME' && db.table('REPOSRC').byName[n]); db.prep(`INSERT INTO REPOSRC (PROGNAME,R3STATE,${f}) SELECT NAME,'A',${f} FROM TRDIR`).run(); }
  fill('TRDIRE', 'SELECT NAME n FROM TRDIR WHERE CNAM<>\'SAP\' ORDER BY 1', x => { const m = /^\s*(?:REPORT|PROGRAM|FUNCTION-POOL)\s+\S+[^.]*?MESSAGE-ID\s+(\w+)/im.exec(get(x.n)); return m && { REPORT: x.n, INCLUDE: x.n, MSGID: m[1].toUpperCase() }; });
  fill('WBCROSSI', "SELECT DISTINCT INCLUDE,MASTER FROM D010INC WHERE INCLUDE GLOB '[LYZ]*' ORDER BY 1,2", x => ({ OTYPE: 'IC', NAME: x.INCLUDE, INCLUDE: x.MASTER, MASTER: x.MASTER, STATE: 'A' }));
  fill('VARIS', 'SELECT REPORT,VARIANT FROM VARID ORDER BY 1,2', x => ({ ...x, DYNNR: '1000' }));
  fill('TSTCC', 'SELECT TCODE FROM TSTC ORDER BY 1', x => ({ ...x, S_WIN32: 'X' }));
  // Interface of our own function modules, read from the comment block the Function Builder keeps at the top of the source
  fill('FUPARAREF', "SELECT FUNCNAME f FROM TFDIR WHERE FUNCNAME GLOB '[YZ]*' ORDER BY 1", x => {
    const out = [], n = {}; let kind = '';
    for (const l of get(x.f).split('\n')) {
      if (!l.startsWith('*"')) { if (out.length || /^\s*FUNCTION/i.test(l) === false && l.trim()) break; continue; }
      const h = /^\*"\s+(IMPORTING|EXPORTING|CHANGING|TABLES|EXCEPTIONS)\s*$/.exec(l); if (h) { kind = { IMPORTING: 'I', EXPORTING: 'E', CHANGING: 'C', TABLES: 'T', EXCEPTIONS: 'X' }[h[1]]; continue; }
      const p = kind && /^\*"\s+(?:(REFERENCE|VALUE)\((\w+)\)|(\w+))(?:\s+(TYPE|LIKE|STRUCTURE)\s+(?:REF\s+TO\s+)?(\S+))?(.*)$/.exec(l); if (!p) continue;
      out.push({ FUNCNAME: x.f, R3STATE: 'A', PARAMETER: p[2] || p[3], PARAMTYPE: kind, STRUCTURE: p[5], REFERENCE: p[1] === 'REFERENCE' ? 'X' : '', TYPE: p[4] === 'TYPE' ? 'X' : '', DEFAULTVAL: (/DEFAULT\s+(\S+)/.exec(p[6] || '')?.[1] || '').slice(0, 21), OPTIONAL: /OPTIONAL|DEFAULT/.test(p[6] || '') ? 'X' : '', PPOSITION: n[kind] = (n[kind] || 0) + 1 });
    }
    return out;
  });
  // Components of our own classes: section, static or not, redefined, as the definition part says
  const EXPOSE = { PUBLIC: '2', PROTECTED: '1', PRIVATE: '0' };
  fill('SEOCOMPODF', 'SELECT o.CLSNAME c,o.CMPNAME m,o.CMPTYPE t,k.AUTHOR a,k.CREATEDON d FROM SEOCOMPO o LEFT JOIN SEOCLASSDF k ON k.CLSNAME=o.CLSNAME ORDER BY 1,2', x => {
    let part = 'PUBLIC', at = null, i = 0; for (const l of get(x.c).split('\n')) { if (/^\s*ENDCLASS/i.test(l)) break; const s = /^\s*(PUBLIC|PROTECTED|PRIVATE)\s+SECTION/i.exec(l); if (s) { part = s[1].toUpperCase(); continue; } if (/^\s*(CLASS-)?(METHODS|DATA|CONSTANTS|EVENTS)\b/i.test(l)) i++; if (new RegExp(`\\b${x.m}\\b`, 'i').test(l) && !at) at = { EXPOSURE: EXPOSE[part], MTDDECLTYP: x.t === '1' ? (/^\s*CLASS-/i.test(l) ? '1' : '0') : '', REDEFIN: /REDEFINITION/i.test(l) ? 'X' : '', EDITORDER: i }; }
    return { CLSNAME: x.c, CMPNAME: x.m, VERSION: '1', STATE: '1', AUTHOR: x.a, CREATEDON: x.d, ...at };
  });
  fill('ENHINCINX', 'SELECT ENHNAME,VERSION,MAIN_NAME FROM ENHOBJ ORDER BY 1', x => ({ ENHNAME: x.ENHNAME, VERSION: x.VERSION, IS_ENH: 'X', PROGRAMNAME: x.MAIN_NAME, ID: 1, ENHINCLUDE: x.ENHNAME.padEnd(30, '=') + 'E' }));
  if (!db.count('TBDBA')) for (const [m, o, b, i, f] of [['MBGMCR', 'BUS2017', 'CREATEFROMDATA', 'MBGMCR03', 'MBGMCR'], ['ACC_DOCUMENT', 'BUS6035', 'POST', 'ACC_DOCUMENT03', 'ACC_DOCUMENT']]) if (db.count('EDIMSG', { MESTYP: m })) { ins('TBDBA', { MESTYPE: m, OBJECTTYPE: o, METHOD: b, IDOCTYPE: i, FNAME_INB: 'IDOC_INPUT_' + f }); ins('TBDBE', { MESTYPE: m, OBJECTTYPE: o, METHOD: b, IDOCTYPE: i, FNAME_INB: 'IDOC_INPUT_' + f }, true); }
  fill('SWFDEVTYP', 'SELECT * FROM SWETYPECOU ORDER BY OBJTYPE,EVENT,RECTYPE', x => ({ OBJCATEG: 'BO', OBJTYPE: x.OBJTYPE, EVENT: x.EVENT, RECTYPE: x.RECTYPE, RECMODE: '', RECFB: x.RECFB, TYPELINK: x.ENABLED }));
  fill('FILETEXT', 'SELECT FILEINTERN FROM FILENAME ORDER BY 1', x => ({ LANGUAGE: 'E', FILEINTERN: x.FILEINTERN, FILENAME: x.FILEINTERN.replace(/^[YZ]_/, '').split('_').map((w, i) => (i ? w.toLowerCase() : w[0] + w.slice(1).toLowerCase())).join(' ') }));
}

export function transports(sys, c) {
  const { db } = sys, ins = inserter(db), one = (s, ...a) => db.prep(s).get(...a), fill = (t, sql, map) => derived(sys, t, sql, map), D = one('SELECT * FROM TMSCDOM'), S = db.query('SELECT * FROM TMSCSYS ORDER BY SYSNAM'), T = one('SELECT * FROM TCEVERS'); if (!D) return;
  const at = { MODDAT: D.MODDAT, MODTIM: D.MODTIM }, dom = { DOMNAM: D.DOMNAM }, me = S.find(s => s.SYSNAM === 'PRD') || S[0], group = me.NFSGRP, text = n => S.find(s => s.SYSNAM === n)?.SYSTXT, put = (t, rows) => { if (!db.count(t)) for (const r of rows) ins(t, r, true); };
  put('TMSCDOMT', [{ ...dom, SPRAS: 'E', DOMTXT: D.DOMTXT }]); put('TMSCNFS', [{ ...dom, NFSGRP: group, TMSCFG: 'O', TPCFG: 'A', NFSTXT: 'Transport group of ' + D.DOMCTL, ...at }]); put('TMSCNFST', [{ ...dom, NFSGRP: group, SPRAS: 'E', NFSTXT: 'Transport group of ' + D.DOMCTL }]);
  put('TMSCSYST', S.map(s => ({ ...dom, SYSNAM: s.SYSNAM, SPRAS: 'E', LIMBO: s.LIMBO, SYSTXT: s.SYSTXT })));
  // Destinations the transport management system makes itself: TMSADM@ for reading, TMSSUP@ for work with a logon screen
  const to = n => ({ RFCTYPE: '3', RFCHOST: n === 'PRD' ? HOST : `${n.toLowerCase()}01`, RFCSERV: '00', RFCLANG: 'E', ...dom, ...at });
  put('TMSCDES', S.flatMap(s => [{ RFCDES: `TMSADM@${s.SYSNAM}.${D.DOMNAM}`, RFCUSER: 'TMSADM', ...to(s.SYSNAM) }, { RFCDES: `TMSSUP@${s.SYSNAM}.${D.DOMNAM}`, ...to(s.SYSNAM) }]));
  put('TMSMCONF', [{ ...dom, DOMTXT: D.DOMTXT, SYSNAM: me.SYSNAM, SYSTXT: me.SYSTXT, ADMUSR: 'TMSADM', STATUS: 'A', ...at, MODUSR: me.MODUSR, DOMCTL: D.DOMCTL, CTLTXT: text(D.DOMCTL), DOMBCK: D.DOMBCK, BCKTXT: text(D.DOMBCK), NFSGRP: group, NFSTXT: 'Transport group of ' + D.DOMCTL, NBUFFORM: 'X' }]);
  put('TMSPVERS', [{ ...dom, VERSION: '0001', STATUS: 'A', PRONAM: `TP_${D.DOMNAM}.PFL`, ...at, MODUSR: me.MODUSR }]);
  put('TMSPCONF', [['', 'TRANSDIR', '/usr/sap/trans'], ...S.flatMap(s => [[s.SYSNAM, 'CTC', 'FALSE'], [s.SYSNAM, 'DBHOST', to(s.SYSNAM).RFCHOST], [s.SYSNAM, 'DBNAME', s.SYSNAM], [s.SYSNAM, 'DBTYPE', 'ora'], [s.SYSNAM, 'NBUFFORM', 'TRUE'], [s.SYSNAM, 'TP_VERSION', '380']])].map(([SYSNAME, NAME, VALUE]) => ({ ...dom, VERSION: '0001', SYSNAME, NAME, VALUE, TMSPAR: 'X' })));
  if (T) put('TCEVERST', [{ VERSION: T.VERSION, SPRAS: 'E', VSTEXT: 'Three systems: development, quality assurance, production' }]);
  // Add-ons and patches of the kernel. Kernel releases go with SAP_BASIS: 742 with 740, 753 with 750.
  fill('AVERS', "SELECT c.COMPONENT,c.RELEASE,k.CREATED_ON d FROM CVERS c JOIN TDEVC k ON k.DLVUNIT=c.COMPONENT WHERE c.COMP_TYPE='A' GROUP BY 1 ORDER BY 1", x => ({ ADDONID: x.COMPONENT, ADDONRL: x.RELEASE, R3RELEASE: one("SELECT RELEASE r FROM CVERS WHERE COMPONENT='SAP_BASIS'").r, STARTDATE: x.d, STARTTIME: '180000', ENDDATE: x.d, ENDTIME: '194500', UPDSTATUS: '+' }));
  const basis = db.query("SELECT STARTDATE d,NEWRELEASE r FROM UVERS WHERE COMPONENT='SAP_BASIS' ORDER BY 1"), up = basis.find(x => x.r === '750')?.d || '20180825', kernel = [['20140120', '742', 10], ['20151017', '742', 300], ['20170318', '742', 500], [up, '753', 200], ['20200222', '753', 500], ['20211016', '753', 810], ['20240217', '753', 1200], ['20260214', '753', 1400]].filter(x => x[0] <= c.end);
  put('PATCHHIST', kernel.flatMap(([d, r, p]) => ['disp+work', 'gwrd', 'icman', 'tp', 'R3trans'].map(e => ({ EXECUTABLE: e, SAPRELEASE: r, HOSTNAME: HOST, PLATFORM: 'Linux', DBVENDOR: 'ORA', TIMESTAMP: d + '213000', PATCHNO: p, DBSLPATCHN: p }))));
  // Production is closed for changes, component by component (transaction SE06)
  put('DLV_SYSTC', db.query('SELECT COMPONENT DLVUNIT FROM CVERS UNION SELECT \'HOME\' UNION SELECT \'LOCAL\' ORDER BY 1').map(x => ({ ...x, CHANGEABLE: '' })));
  // The production client was filled once, before the start
  const t0 = one("SELECT * FROM T000 WHERE MANDT=?", db.mandt); if (t0) put('CCCFLOW', [{ TSTAMP: addDays(t0.CHANGEDATE, -14) + '201500', MANDT: db.mandt, SOURCEMAND: '000', UNAME: 'SAP*', SYHOST: HOST, PROFIL: 'SAP_CUST', SAPRL: '740', SYSNAME: 'PRD', LASTTIME: '232100', LAST_DATE: addDays(t0.CHANGEDATE, -14), NOPROCS: 6 }]);
}

export function operation(sys, c) {
  const { db } = sys, ins = inserter(db), one = (s, ...a) => db.prep(s).get(...a), fill = (t, sql, map) => derived(sys, t, sql, map), put = (t, rows) => { if (!db.count(t)) for (const r of rows) ins(t, r, true); }, r = sys.rng.fork('delivered/operation');
  const basis = one("SELECT MODUSR u,MODDAT d FROM TMSCSYS WHERE SYSNAM='PRD'") || { u: 'DDIC', d: '20140303' }, end = c.end;
  // Instances, logon groups, profiles as transaction RZ10 imported them
  put('TSLE4', SERVERS.map(SERVER => ({ SERVER, OPSYS: 'Linux' })));
  put('RZLLICLASS', [{ CLASSNUM: 1, CLASSNAME: 'PUBLIC', FAVTYPE: 'B' }, { CLASSNUM: 2, CLASSNAME: 'parallel_generators', GROUPTYPE: 'S' }]);
  put('RZLLITAB', [...SERVERS.map(APPLSERVER => ({ CLASSNAME: 'PUBLIC', APPLSERVER })), { CLASSNAME: 'parallel_generators', APPLSERVER: SERVERS[1], GROUPTYPE: 'S', WP_QUOTA: 50 }]);
  const seen = new Set(); if (!db.count('TPFHT')) for (const [PFNAME, [TYPE, SYSNR, P]] of Object.entries(PROFILES)) {
    const file = `/usr/sap/PRD/SYS/profile/${PFNAME === 'DEFAULT' ? 'DEFAULT.PFL' : PFNAME}`; ins('TPFHT', { PFNAME, VERSNR: '000001', TXT: { D: 'Default profile of the system', I: 'Instance profile ' + (P.INSTANCE_NAME || '') }[TYPE], TYPE, STATE: 'A', MDATE: basis.d, MTIME: '101500', MUSR: basis.u, GDATE: basis.d, GTIME: '102000', GUSR: basis.u, PFFILE: file, OPSYS: 'Linux', SYSNR, SYSNAME: 'PRD', SERVERNAME: { '00': SERVERS[0], '01': SERVERS[1] }[SYSNR] });
    Object.entries(P).forEach(([PARNAME, PVALUE], i) => { ins('TPFET', { PFNAME, VERSNR: '000001', PARNAME, PARNR: i + 1, PVALUE }); if (seen.has(PARNAME)) return; seen.add(PARNAME); ins('TPFYPROPTY', { OBJ_NAME: PARNAME.toUpperCase().slice(0, 40), PARANAME: PARNAME, GRP: (PARNAME.includes('/') ? PARNAME.split('/')[0] : '').slice(0, 10), DYNAMIC: DYNAMIC.has(PARNAME) ? 'X' : '' }, true); });
  }
  put('TPFID', Object.entries(PROFILES).filter(x => x[1][1]).map(([PFINST, [, SYSNR, P]], i) => ({ INSTNAME: P.INSTANCE_NAME, HOST, TYPE: 'R3', BANAME: '', SYSNAME: 'PRD', SYSNR, APSERVER: SERVERS[i], PFINST: `/usr/sap/PRD/SYS/profile/${PFINST}`, HOMEDIR: `/usr/sap/PRD/${P.INSTANCE_NAME}/work`, WPNODIA: P['rdisp/wp_no_dia'], WPNOVB: P['rdisp/wp_no_vb'], WPNOBTC: P['rdisp/wp_no_btc'], WPNOSPO: P['rdisp/wp_no_spo'], WPNOV2: P['rdisp/wp_no_vb2'], OPSYS: 'Linux' })));
  // Jobs that wait for an event
  fill('BTCEVTJOB', "SELECT EVENTID,EVENTPARM,JOBNAME,JOBCOUNT,EVENTCOUNT FROM TBTCO WHERE EVENTID<>'' AND STATUS='S' ORDER BY 1,3,4", (x) => ({ ...x, EVENTCOUNT: x.EVENTCOUNT || x.JOBCOUNT, ACTIVATED: 'X' }));
  // Spool: each request has its data in the store for temporary files, each output device its trays
  db.prep("UPDATE TSP01 SET RQO1NAME='SPOOL'||printf('%010d',RQIDENT),RQO1PART=1 WHERE RQO1NAME=''").run();
  fill('TST01', 'SELECT s.RQIDENT i,s.RQCLIENT m,s.RQO1NAME n,s.RQOWNER o,s.RQCRETIME c,s.RQDELTIME d,MAX(p.PJSIZE) z,MAX(p.PJENDPAGE) e FROM TSP01 s LEFT JOIN TSP02 p ON p.PJIDENT=s.RQIDENT GROUP BY s.RQIDENT ORDER BY 1', x => ({ DCLIENT: x.m, DNAME: x.n, DPART: 1, DTYPE: 'LIST', DLANG: 'E', DSTATE: 'C', DCRETIME: x.c, DMODTIME: x.c, DDELTIME: x.d, DCREATER: x.o, DSTOTYP: 'F', DLOCAT: 'G', DSIZE: x.z || 0, DROWS: (x.e || 1) * 60, DNOPARTS: 1, DCHARCOD: '4103' }));
  fill('TSP03T', "SELECT PADEST FROM TSP03 WHERE PAMETHOD='L' ORDER BY 1", x => ({ ...x, TRAY1: 'DINA4', TRAY2: 'DINA4' }));
  fill('TSP03C', 'SELECT PADEST,PALPDPORT,PAARCHIVER FROM TSP03 ORDER BY 1', x => ({ ...x, PAMSSERVER: SERVERS[0], PACONNTIME: 30, PAREADTIME: 60, PATRAYS: 2, PALANGU: 'E' }));
  // Archiving: what each session wrote
  fill('ADMI_STATS', 'SELECT DOCUMENT d,SUM(FILE_SIZE) b,SUM(OBJ_COUNT) n,COUNT(*) f FROM ADMI_FILES GROUP BY 1 ORDER BY 1', x => ({ DOCUMENT: x.d, FILE_HEAD: x.f * 4096, FILE_DATA: x.b - x.f * 4096, DB_SPACE_W: Math.round(x.b * 1.4), DB_SPACE_D: Math.round(x.b * 1.4), RUN_TIME_W: '001500', RUN_TIME_D: '002500', OBJ_CNT_W: x.n, OBJ_CNT_D: x.n, DEL_JOBCNT: x.f }));
  // Destinations with a queue scheduler (transaction SMQS): every one that had a transactional call
  fill('QSENDDEST', "SELECT ARFCDEST DEST,MAX(ARFCDATUM) DATUM,MAX(ARFCUZEIT) UZEIT FROM ARFCSSTATE GROUP BY 1 ORDER BY 1", x => ({ ...x, TYPE: 'R', MAXCONN: 10, MAXTIME: 60, HOSTID: SERVERS[0] }));
  const what = { WMS: 'Warehouse system', BANK: 'Bank files', BIW: 'Reporting system', EDI: 'EDI converter', TIME: 'Time recording', DEALER: 'Dealer portal', SAPOSS: 'SAP support network', SM_: 'Solution manager', FAX: 'Fax server', SCANNER: 'Hand scanners', EINV: 'E-invoice service', PAYROLL: 'Payroll files', WORKFLOW: 'Workflow runtime', VMI: 'Stock portal', NONE: 'This instance' };
  fill('RFCDOC', "SELECT RFCDEST FROM RFCDES ORDER BY 1", x => { const k = Object.keys(what).find(k => x.RFCDEST.startsWith(k)); return k && { RFCLANG: 'E', RFCDEST: x.RFCDEST, RFCDOC1: what[k] }; });
  // Log of the database tools (transaction DB12, DB14): a full online backup every night, the redo logs every six hours, checks daily, statistics on Sundays, old logs cleaned up on Saturdays. The last hundred days.
  if (!db.count('SDBAH')) { const code = (d, t) => { const s = Math.floor((Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8), +t.slice(0, 2), +t.slice(2, 4), +t.slice(4)) - Date.UTC(1995, 0, 1)) / 1000), a = 'abcdefghijklmnopqrstuvwxyz'; let x = s, o = ''; for (let i = 0; i < 6; i++) { o = a[x % 26] + o; x = Math.floor(x / 26); } return o; };
    const log = (d, h, m, FUNCT, mins, tool) => { const t = pad(h, 2) + pad(m, 2) + pad(r.int(2, 55), 2), e = h * 60 + m + mins, over = e >= 1440; ins('SDBAH', { BEG: stamp(d, t), FUNCT, SYSID: 'PRD', OBJ: `${tool}${code(d, t)}.${FUNCT}`.slice(0, 16), RC: '0000', ENDE: stamp(over ? addDays(d, 1) : d, pad(Math.floor((e % 1440) / 60), 2) + pad(e % 60, 2) + t.slice(4)), ACTID: `${tool}${code(d, t)}`, LINE: { anf: 'brbackup -u / -c force -t online -m all', sve: 'brarchive -u / -c force -s', chk: 'brconnect -u / -c -f check', sta: 'brconnect -u / -c -f stats -t all', cln: 'brconnect -u / -c -f cleanup' }[FUNCT] }); };
    for (let i = 99; i >= 0; i--) { const d = addDays(end, -i), w = new Date(Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8))).getUTCDay(); for (const h of [0, 6, 12, 18]) log(d, h, 10, 'sve', r.int(4, 14), 'a'); log(d, 1, 0, 'anf', r.int(150, 215), 'b'); log(d, 5, 30, 'chk', r.int(1, 3), 'c'); if (w === 0) log(d, 9, 0, 'sta', r.int(70, 130), 'c'); if (w === 6) log(d, 8, 0, 'cln', 1, 'c'); } }
}

export function users(sys) {
  const { db } = sys, ins = inserter(db), one = (s, ...a) => db.prep(s).get(...a), fill = (t, sql, map) => derived(sys, t, sql, map), r = sys.rng.fork('delivered/users');
  fill('USR04', 'SELECT u.BNAME,u.ERDAT,u.ANAME,COUNT(p.PROFILE) n FROM USR02 u LEFT JOIN UST04 p ON p.MANDT=u.MANDT AND p.BNAME=u.BNAME WHERE u.MANDT=\'800\' GROUP BY 1 ORDER BY 1', x => { const h = one("SELECT UDATE d,UTIME t,USERNAME u FROM CDHDR WHERE OBJECTCLAS='IDENTITY' AND OBJECTID=? ORDER BY UDATE DESC,UTIME DESC LIMIT 1", x.BNAME); return { BNAME: x.BNAME, MODDA: h?.d || x.ERDAT, MODTI: h?.t || '120000', MODBE: h?.u || x.ANAME, NRPRO: x.n }; });
  // Licence type (USMM). Who changes documents needs the full one; that is most of them. Never used or not dialog: no entry.
  const code = new Set(db.query('SELECT USERTYP u FROM TUTYP').map(x => x.u)); if (code.has('AX')) fill('USR06', "SELECT BNAME,ERDAT,ANAME FROM USR02 WHERE USTYP='A' AND TRDAT>'00000000' ORDER BY 1", x => { const v = r.next(); return { BNAME: x.BNAME, LIC_TYPE: v < 0.62 ? 'AX' : v < 0.86 ? 'AY' : 'BA', VONDAT: x.ERDAT, BISDAT: '99991231', ANAME: x.ANAME }; });
  // Authorizations once more in packed form, their texts, and the buffer of each user as it was filled at the last logon
  fill('USR12', 'SELECT a.OBJCT,a.AUTH,a.AKTPS,COUNT(*) n,MAX(p.MODDA) MODDA,MAX(p.MODTI) MODTI,MAX(p.MODBE) MODBE,MAX(p.TYP) TYP FROM UST12 a LEFT JOIN UST10S s ON s.MANDT=a.MANDT AND s.OBJCT=a.OBJCT AND s.AUTH=a.AUTH AND s.AKTPS=a.AKTPS LEFT JOIN USR10 p ON p.MANDT=s.MANDT AND p.PROFN=s.PROFN AND p.AKTPS=s.AKTPS GROUP BY 1,2,3 ORDER BY 1,2,3', x => ({ OBJCT: x.OBJCT, AUTH: x.AUTH, AKTPS: x.AKTPS, MODDA: x.MODDA, MODTI: x.MODTI, MODBE: x.MODBE, TYP: x.TYP, LNG: Math.min(x.n * 12, 32000) }));
  fill('USR13', "SELECT s.OBJCT,s.AUTH,s.AKTPS,MIN(t.PTEXT) t FROM UST10S s JOIN USR11 t ON t.MANDT=s.MANDT AND t.PROFN=s.PROFN AND t.AKTPS=s.AKTPS AND t.LANGU='E' GROUP BY 1,2,3 ORDER BY 1,2,3", x => ({ LANGU: 'E', OBJCT: x.OBJCT, AUTH: x.AUTH, AKTPS: x.AKTPS, ATEXT: x.t }));
  fill('USRBF2', "SELECT DISTINCT u.BNAME,s.OBJCT,s.AUTH FROM UST04 u JOIN USR02 l ON l.MANDT=u.MANDT AND l.BNAME=u.BNAME JOIN UST10S s ON s.MANDT=u.MANDT AND s.PROFN=u.PROFILE AND s.AKTPS='A' WHERE l.TRDAT>'00000000' ORDER BY 1,2,3");
  fill('AGR_LSD', 'SELECT AGR_NAME FROM AGR_DEFINE ORDER BY 1', x => ({ ...x, LANGU: 'E', SOURCESYS: 'DEV' }));
  const no = one("SELECT MAX(CAST(substr(PROFILE,5) AS INTEGER)) n FROM AGR_PROF WHERE PROFILE LIKE 'T-__%'")?.n; if (no && !db.count('AGR_NUM_2')) ins('AGR_NUM_2', { AGR_NUM: pad(no, 6).slice(-6) });
  // Changes of the check indicators in transaction SU24
  fill('USOBX_CD', "SELECT * FROM USOBX_C WHERE MODIFIER NOT IN ('SAP','') ORDER BY NAME,TYPE,OBJECT", x => ({ TABNAME: 'USOBX_C', NAME: x.NAME, TYPE: x.TYPE, OBJECT: x.OBJECT, MODDATE: x.MODDATE, MODTIME: x.MODTIME || '120000', OKFLAG_NEW: x.OKFLAG, MODIFIER: x.MODIFIER, TCODE: 'SU24', CHNGIND: 'U' }));
  // Where an address or a person is used, and the highest number of each kind of communication
  if (!db.count('ADRV')) { const n = new Map(); for (const [t, k, g] of [['T001', 'BUKRS', 'CA01'], ['T001W', 'WERKS', 'CA01'], ['KNA1', 'KUNNR', 'CA01'], ['LFA1', 'LIFNR', 'CA01'], ['TVKO', 'VKORG', 'CA01'], ['TVST', 'VSTEL', 'CA01'], ['EKKO', 'EBELN', 'ME01']]) { const f = db.table(t).byName; if (!f.ADRNR) continue; for (const x of db.query(`SELECT x.MANDT||x."${k}" key,x.ADRNR a FROM "${t}" x JOIN ADRC c ON c.CLIENT=x.MANDT AND c.ADDRNUMBER=x.ADRNR WHERE x.ADRNR<>'' ORDER BY 1`)) { const i = (n.get(x.a) || 0) + 1; n.set(x.a, i); ins('ADRV', { ADDRNUMBER: x.a, CONSNUMBER: i, APPL_TABLE: t, APPL_FIELD: 'ADRNR', APPL_KEY: x.key, ADDR_GROUP: g, OWNER: i === 1 ? 'X' : '' }, true); } } }
  fill('ADRVP', "SELECT MANDT||BNAME k,PERSNUMBER,ADDRNUMBER FROM USR21 WHERE PERSNUMBER<>'' ORDER BY 1", x => ({ PERSNUMBER: x.PERSNUMBER, CONSNUMBER: 1, APPL_TABLE: 'USR21', APPL_FIELD: 'PERSNUMBER', APPL_KEY: x.k, PERS_GROUP: 'BC01', ADDRNUMBER: x.ADDRNUMBER, OWNER: 'X' }));
  if (!db.count('ADRCOMC')) for (const [t, k] of [['ADR2', 'TEL'], ['ADR3', 'FAX'], ['ADR6', 'INT']]) for (const x of db.query(`SELECT ADDRNUMBER,PERSNUMBER,DATE_FROM,MAX(CONSNUMBER) h FROM ${t} GROUP BY 1,2,3 ORDER BY 1,2,3`)) ins('ADRCOMC', { ADDRNUMBER: x.ADDRNUMBER, PERSNUMBER: x.PERSNUMBER, COMM_TYPE: k, DATE_FROM: x.DATE_FROM, HIGH_VALUE: x.h }, true);
}

// The last number given to a transport, in each system of the landscape. Changes in production come late (repairs), so this waits for the end.
export function lastTransport(sys) {
  for (const [sid, db] of [['PRD', sys.db], ...Object.entries(sys.systems || {}).map(([n, x]) => [n.toUpperCase(), x.db])]) { const last = db.query('SELECT MAX(TRKORR) n FROM E070 WHERE TRKORR LIKE ?', sid + 'K%')[0]?.n; if (!last) continue; db.delete('E070L', {}); db.insert('E070L', { LASTNUM: 'TRKORR', TRKORR: last }); }
}

// Size of the tables as the last statistics run saw them (transaction DB02)
export function sizes(sys, c, rows, width) {
  const { db } = sys; if (db.count('DBSTATTORA')) return 0; const ins = inserter(db); let d = c.end; while (new Date(Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8))).getUTCDay()) d = addDays(d, -1);
  for (const [t, n] of [...rows].sort((a, b) => (a[0] < b[0] ? -1 : 1))) { if (!n || t.length > 30) continue; const w = Math.max(12, Math.round(width(t) * 0.45)), per = Math.max(1, Math.floor(7400 / w)), blocks = Math.ceil(n / per); ins('DBSTATTORA', { TNAME: t, ANDAT: d + '091500', VWTYP: 'O', AMETH: n > 1e5 ? 'E' : 'C', OPTIO: n > 1e5 ? 'P10' : '', NROWS: n, OCCBL: blocks, EMPBL: (8 - blocks % 8) % 8, AFREE: 790, AROWL: w }); }
}
