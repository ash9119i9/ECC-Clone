// What the profile generator and the user maintenance leave in the tables: generated profiles, authorizations, role menus, defaults of the users.
import { tables } from '../core/dictionary.js';
import { addDays, pad } from '../core/util.js';

/* Before the history. A role was changed when a transport brought it, so the last change comes from the transports.
   Changes inside the two years are done on their day, with a change document. */
export function roleChanges(sys, c, r) {
  const { db } = sys, last = new Map(), minute = d => `${pad(r.int(10, 18), 2)}${pad(r.int(0, 59), 2)}${pad(r.int(0, 59), 2)}`;
  for (const x of db.query("SELECT e.OBJ_NAME a, h.AS4DATE d, h.AS4USER u FROM E071 e JOIN E070 h ON h.TRKORR=e.TRKORR WHERE e.OBJECT='ACGR' AND h.STRKORR='' ORDER BY h.AS4DATE, h.TRKORR")) last.set(x.a, x);
  for (const x of db.select('AGR_DEFINE', {}, { order: 'AGR_NAME' })) {
    const t = last.get(x.AGR_NAME); if (t && t.d > x.CREATE_DAT) { db.update('AGR_DEFINE', { AGR_NAME: x.AGR_NAME }, { CHANGE_USR: t.u, CHANGE_DAT: t.d, CHANGE_TIM: minute() }); if (t.d >= c.start && sys.staff) sys.staff.tasks.push({ date: t.d, time: '110000', run: () => change(sys, x.AGR_NAME, t.u, t.d, minute(), r) }); }
    else if (x.CHANGE_DAT >= c.start) db.update('AGR_DEFINE', { AGR_NAME: x.AGR_NAME }, { CHANGE_DAT: [addDays(c.start, -r.int(30, 900)), x.CREATE_DAT].sort()[1] });
  }
}
function change(sys, role, user, date, time, r) { const rows = sys.db.query("SELECT COUNTER k FROM AGR_1251 WHERE AGR_NAME=? AND OBJECT<>'S_TCODE' ORDER BY COUNTER", role), x = sys.staff.ctx('PFCG', user, date, time); x.changeDoc('PFCG', role, rows.length ? [r.pick(rows)].map(y => ({ tab: 'AGR_1251', key: '800' + role.padEnd(30) + y.k, ind: 'I' })) : [{ tab: 'AGR_TEXTS', key: '800' + role.padEnd(30) + 'E00000', field: 'TEXT', old: '', new: 'changed', ind: 'U' }]); x.flushChanges(); }

// After everything else, when all roles and users are there.
export function rights(sys, c) {
  const { db } = sys, x = s => db.sql.exec(s), r = sys.rng.fork('rights'), M = "'800'", ROLES = `(SELECT AGR_NAME a, substr(MIN(AUTH),1,10) p FROM AGR_1251 WHERE AUTH<>'' GROUP BY AGR_NAME)`, W = `(CASE WHEN w.LOW IS NULL THEN a.LOW ELSE w.LOW END)`;
  for (const t of ['AGR_PROF', 'USR10', 'USR11', 'UST10S', 'UST10C', 'UST12', 'USOBX_C', 'USR01', 'USR05', 'AGR_HIER', 'AGR_HIERT']) db.buffer.delete(t);
  x(`INSERT OR IGNORE INTO AGR_PROF (MANDT,AGR_NAME,LANGU,PROFILE,PTEXT) SELECT ${M},a,'E',p,'Profile for role '||a FROM ${ROLES};
    INSERT OR IGNORE INTO USR10 (MANDT,PROFN,AKTPS,MODDA,MODTI,MODBE,TYP) SELECT ${M},p,'A',CHANGE_DAT,CHANGE_TIM,CHANGE_USR,'G' FROM ${ROLES} JOIN AGR_DEFINE d ON d.AGR_NAME=a;
    INSERT OR IGNORE INTO USR11 (MANDT,LANGU,PROFN,AKTPS,PTEXT) SELECT ${M},'E',p,'A','Profile for role '||a FROM ${ROLES};
    INSERT OR IGNORE INTO UST10S (MANDT,PROFN,AKTPS,OBJCT,AUTH) SELECT DISTINCT ${M},substr(AUTH,1,10),'A',OBJECT,AUTH FROM AGR_1251 WHERE AUTH<>'' AND DELETED='';
    INSERT OR IGNORE INTO UST12 (MANDT,OBJCT,AUTH,AKTPS,FIELD,VON,BIS) SELECT DISTINCT ${M},a.OBJECT,a.AUTH,'A',a.FIELD,${W},a.HIGH FROM AGR_1251 a LEFT JOIN AGR_1252 w ON w.AGR_NAME=a.AGR_NAME AND w.VARBL=a.LOW WHERE a.AUTH<>'' AND a.DELETED='';
    INSERT OR IGNORE INTO USOBX_C (NAME,TYPE,OBJECT,MODIFIER,MODDATE,OKFLAG) SELECT DISTINCT NAME,TYPE,OBJECT,'SAP',MODDATE,'Y' FROM USOBT_C;
    INSERT OR IGNORE INTO AGR_HIER (MANDT,AGR_NAME,OBJECT_ID,PARENT_ID,FOLDER,SORT_ORDER,REPORTTYPE,REPORT,MENU_LEVEL) SELECT ${M},AGR_NAME,printf('%08d',1+row_number() OVER (PARTITION BY AGR_NAME ORDER BY TCODE)),'00000001','',printf('%05d',row_number() OVER (PARTITION BY AGR_NAME ORDER BY TCODE)),'TR',TCODE,'02' FROM AGR_TCODES WHERE TYPE='TR';
    INSERT OR IGNORE INTO AGR_HIER (MANDT,AGR_NAME,OBJECT_ID,PARENT_ID,FOLDER,SORT_ORDER,MENU_LEVEL) SELECT DISTINCT ${M},AGR_NAME,'00000001','00000000','X','00001','01' FROM AGR_TCODES;
    INSERT OR IGNORE INTO AGR_HIERT (MANDT,AGR_NAME,SPRAS,OBJECT_ID,TEXT) SELECT ${M},h.AGR_NAME,'E',h.OBJECT_ID,CASE h.FOLDER WHEN 'X' THEN 'Role menu' ELSE COALESCE((SELECT TTEXT FROM TSTCT t WHERE t.SPRSL='E' AND t.TCODE=h.REPORT),h.REPORT) END FROM AGR_HIER h`);
  const day = '20140120'; for (const [PROFN, text, TYP, list] of [['SAP_ALL', 'All SAP system authorizations', 'C', [...'ABCDEF'].map(i => '&_SAP_ALL_' + 'ABCDEF'.indexOf(i))], ['SAP_NEW', 'New authorization checks', 'C', ['S_NEW_740']]]) { db.insert('USR10', { PROFN, AKTPS: 'A', MODDA: day, MODBE: 'SAP', TYP }); db.insert('USR11', { LANGU: 'E', PROFN, AKTPS: 'A', PTEXT: text }); for (const SUBPROF of list) db.insert('UST10C', { PROFN, AKTPS: 'A', SUBPROF }); }
  // Defaults of the users
  for (const u of db.query("SELECT u.BNAME b, u.USTYP t, s.ADDRNUMBER a, u.CLASS k FROM USR02 u LEFT JOIN USR21 s ON s.BNAME=u.BNAME ORDER BY 1")) {
    db.insert('USR01', { BNAME: u.b, SPLD: r.pick(['LP01', 'LP01', 'P010', 'P011']), SPDB: r.chance(.7) ? 'G' : 'H', SPDA: 'D', DATFM: '1', DCPFM: 'X', LANGU: 'E' }); if (!'A'.includes(u.t)) continue;
    const two = u.a === '0000000002'; for (const [PARID, PARVA, p] of [['BUK', two ? '2000' : '1000', .5], ['WRK', two ? '2010' : '1010', .6], ['EKO', '1000', /PURCH|PLANT/.test(u.k) ? .8 : .1], ['CAC', '1000', /FIN|MAN/.test(u.k) ? .6 : .08], ['LAG', '0001', /STORE|WARE/.test(u.k) ? .6 : .05], ['VKO', two ? '2000' : '1000', /SALES/.test(u.k) ? .9 : .03], ['MOL', '40', u.k === 'HR' ? 1 : 0], ['NDR', 'X', .06]]) if (r.chance(p)) db.insert('USR05', { BNAME: u.b, PARID, PARVA });
  }
}
