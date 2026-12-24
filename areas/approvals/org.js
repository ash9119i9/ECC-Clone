// Who may decide, who stands in, who is the superior. Everything is read from tables: PA0105 (user of an employee), HRP1001 (position, department, chief), HRUS_D2 (substitutes), T16FC and T16FW (release codes).
export const rows = (db, s, ...a) => db.query(s, ...a);
const END = '99991231', OPEN = "('READY','SELECTED','STARTED')";
// ---------- employees and the organisation ----------
export const pernrOf = (db, user, date) => rows(db, `SELECT PERNR p FROM PA0105 WHERE MANDT=? AND SUBTY='0001' AND USRID=? AND BEGDA<=? AND ENDDA>=? ORDER BY BEGDA DESC LIMIT 1`, db.mandt, user, date, date)[0]?.p;
export const userOf = (db, pernr, date) => rows(db, `SELECT USRID u FROM PA0105 WHERE MANDT=? AND PERNR=? AND SUBTY='0001' AND BEGDA<=? AND ENDDA>=? ORDER BY BEGDA DESC LIMIT 1`, db.mandt, pernr, date, date)[0]?.u;
// The other side of a relation, for example link(db, 'P', pernr, 'B', '008', date): the positions of a person
const link = (db, otype, id, sign, relat, date) => rows(db, 'SELECT SCLAS t, SOBID i FROM HRP1001 WHERE MANDT=? AND OTYPE=? AND OBJID=? AND RSIGN=? AND RELAT=? AND BEGDA<=? AND ENDDA>=? ORDER BY SOBID', db.mandt, otype, id, sign, relat, date, date).map(x => x.i.trim());
export const holders = (db, position, date) => link(db, 'S', position, 'A', '008', date).map(p => userOf(db, p, date)).filter(Boolean);
export const chiefs = (db, orgeh, date) => link(db, 'O', orgeh, 'B', '012', date);
/* The superior of a user (SAP's rule 00000168): the chief of the department, or of the next one above when the user is the chief himself or the chief has no SAP user.
   Returns { user, orgeh, position } or null. */
export function superior(db, user, date) {
  const p = pernrOf(db, user, date), mine = p ? link(db, 'P', p, 'B', '008', date) : []; let o = mine.flatMap(s => link(db, 'S', s, 'A', '003', date))[0];
  for (let n = 0; o && n < 8; n++, o = link(db, 'O', o, 'A', '002', date)[0]) for (const s of chiefs(db, o, date)) if (!mine.includes(s)) for (const u of holders(db, s, date)) if (u !== user) return { user: u, orgeh: o, position: s };
  return null;
}
// The person who answers for a cost centre: CSKS-VERAK_USER, otherwise the chief of the department on that cost centre (relation 011).
export function costCentreHead(db, kostl, date, kokrs = '1000') {
  const u = rows(db, 'SELECT VERAK_USER u FROM CSKS WHERE MANDT=? AND KOKRS=? AND KOSTL=? AND DATBI>=? AND DATAB<=? LIMIT 1', db.mandt, kokrs, kostl, date, date)[0]?.u; if (u) return u;
  for (const o of rows(db, "SELECT DISTINCT OBJID o FROM HRP1001 WHERE MANDT=? AND OTYPE='O' AND SCLAS='K' AND SOBID LIKE ? AND BEGDA<=? AND ENDDA>=? ORDER BY 1", db.mandt, kostl + '%', date, date)) for (const s of chiefs(db, o.o, date)) { const h = holders(db, s, date)[0]; if (h) return h; } return null;
}
// Users behind an object that a table names as responsible: US user, S position, O department (its chief), P employee, AG role
export const usersOf = (db, otype, id, date) => ({ US: () => [id.trim()], S: () => holders(db, id, date), O: () => chiefs(db, id, date).flatMap(s => holders(db, s, date)), P: () => [userOf(db, id, date)].filter(Boolean), AG: () => rows(db, 'SELECT UNAME u FROM AGR_USERS WHERE MANDT=? AND AGR_NAME=? AND FROM_DAT<=? AND TO_DAT>=? ORDER BY 1', db.mandt, id, date, date).map(x => x.u) })[otype]?.() ?? [];
// ---------- rules that find the agents ----------
export const RULES = {
  // Release codes. T16FC-FRGWF: 1 the agent stands in T16FW by code and plant (an empty plant is for all others), 9 the company's own exit finds him: here the one who answers for the cost centre.
  AC20000027: (db, x, date) => releaseAgents(db, x, date), AC00000148: (db, x, date) => releaseAgents(db, x, date),
  AC00000168: (db, x, date) => [superior(db, x.user, date)?.user].filter(Boolean),
};
export const rule = (id, fn) => { RULES[id] = fn; };
function releaseAgents(db, { frggr, frgco, werks = '', kostl = [] }, date) {
  const how = db.one('T16FC', { FRGGR: frggr, FRGCO: frgco })?.FRGWF; if (how === '9') return [...new Set([kostl].flat().map(k => costCentreHead(db, k, date)).filter(Boolean))].slice(0, 1);
  const w = db.one('T16FW', { FRGGR: frggr, FRGCO: frgco, WERKS: werks }) ?? db.one('T16FW', { FRGGR: frggr, FRGCO: frgco, WERKS: '' }); return how === '1' && w ? usersOf(db, w.OTYPE, w.OBJID, date) : [];
}
// ---------- substitutes and presence ----------
// Who stands in for a user on that day. active: only those who take over without being asked (HRUS_D2-ACTIVE).
export const substitutesOf = (db, user, date, active = true) => rows(db, `SELECT REP_NAME r FROM HRUS_D2 WHERE MANDT=? AND US_NAME=? AND BEGDA<=? AND ENDDA>=?${active ? " AND ACTIVE='X'" : ''} ORDER BY BEGDA DESC, REP_NAME`, db.mandt, user, date, date).map(x => x.r);
export const standsFor = (db, rep, date) => rows(db, "SELECT US_NAME u FROM HRUS_D2 WHERE MANDT=? AND REP_NAME=? AND BEGDA<=? AND ENDDA>=? AND ACTIVE='X' ORDER BY 1", db.mandt, rep, date, date).map(x => x.u);
// The agents of a work item, and those who see it as their substitutes today
export function who(db, item, date) {
  const agents = rows(db, 'SELECT ORG_OBJ o FROM SWWORGTASK WHERE CLIENT=? AND WI_ID=? ORDER BY FORWARD DESC, ORG_OBJ', db.mandt, item).map(x => x.o.slice(2)), d = date || rows(db, 'SELECT MAX(WI_CD) d FROM SWWWIHEAD WHERE CLIENT=? AND WI_ID=?', db.mandt, item)[0].d;
  return { agents, substitutes: [...new Set(agents.flatMap(a => substitutesOf(db, a, d)))].filter(u => !agents.includes(u)) };
}
// The inbox of a user: own work items, and those of colleagues for whom the user stands in today (as: that colleague).
export function inboxOf(db, user, date) {
  const get = (u, as) => rows(db, `SELECT i.WI_ID, i.WI_TEXT, i.WI_STAT, i.WI_CD, i.WI_CT, i.WI_RH_TASK, i.WI_DH_STAT, i.TOP_WI_ID FROM SWWUSERWI u JOIN SWWWIHEAD i ON i.CLIENT=u.MANDT AND i.WI_ID=u.WI_ID WHERE u.MANDT=? AND u.USER_ID=? AND i.WI_STAT IN ${OPEN} ORDER BY i.WI_ID`, db.mandt, u).map(x => ({ ...x, as })), out = get(user, ''), seen = new Set(out.map(x => x.WI_ID));
  for (const u of date ? standsFor(db, user, date) : []) for (const x of get(u, u)) if (!seen.has(x.WI_ID)) { seen.add(x.WI_ID); out.push(x); } return out;
}
// Is somebody at work and able to log on that day? Without the human resources area only the user record counts.
export function canAct(h, user, date) {
  const { sys } = h, { db } = sys; if (sys.dormant?.has(user)) return false; const u = db.select('USR02', { BNAME: user }, { fields: ['UFLAG', 'GLTGB', 'GLTGV'] })[0]; if (!u || date < u.GLTGV) return false; const left = sys.master?.hr?.gone; if (left) return !left(user, date) && !(u.GLTGB > '1' && u.GLTGB < date); // who left before the two years is not in the list of people
  const p = u.GLTGB < date || u.UFLAG ? null : pernrOf(db, user, date) ?? ''; return p === '' || p !== null && !rows(db, 'SELECT 1 FROM PA2001 WHERE MANDT=? AND PERNR=? AND BEGDA<=? AND ENDDA>=? LIMIT 1', db.mandt, p, date, date).length;
}
