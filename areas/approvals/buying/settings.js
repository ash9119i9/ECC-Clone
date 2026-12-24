/* Who has to approve purchases: release strategies with one to five codes, found by classification, and the workflow that brings them to the right person.
   Group 01 purchasing documents, 02 requisitions by item, 03 requisitions as a whole. S1 and S2 are the old ones of the plant head and the finance director and keep their limits. */
import { pad } from '../../../core/util.js';
import { lines, put } from '../../kit.js';
import { workflowSettings } from '../../legacy/workflow.js';
import { chiefs, costCentreHead, holders } from '../org.js';

const E = { SPRAS: 'E' }, ON = '20190401', WHO = 'BATCHUSER';
export const CODES = lines(`01|CC|Cost centre resp.
01|PM|Purchase manager
01|MD|Managing director
02|PH|Plant head
02|FD|Finance director
03|DH|Department head
03|PH|Plant head
03|FD|Finance director
03|MD|Managing director`);
export const limits = c => { const [a, b] = [c.rules.releaseLimit, c.rules.releaseLimit2]; return { cc: Math.round(a * 0.4), a, b, d: b * 3, ea: Math.round(a * 0.6), pr: [50000, 250000, 1000000] }; };
// The hole in the settings: a value range, a document type or a plant that somebody forgot. A different one in each system.
export const gapOf = sys => sys.rng.fork('approvals/gap').pick(['value', 'type', 'plant']);
const NEW = 'ZSV'; // came later than the class, and nobody added it there
// strategy: codes | from (above) | up to | the characteristics
export function strategies(sys, c) {
  const L = limits(c), gap = gapOf(sys), other = [...new Set(sys.db.select('T161', { BSTYP: ['F', 'K', 'L'] }, { order: 'BSART' }).map(t => t.BSART))].filter(b => b !== 'ZIMP' && b !== NEW), free = sys.db.select('T163K', {}, { order: 'KNTTP' }).map(k => k.KNTTP).filter(k => k && k !== 'K');
  const plants = c.plants.filter(p => p.bukrs === '2000').map(p => p.werks), home = c.plants.filter(p => p.bukrs === '1000').map(p => p.werks), S = { BUKRS: ['1000'], BSART: other, KNTTP: ['', ...free] }, C = { BUKRS: ['1000'], BSART: other, KNTTP: ['K'] }, big = { ...C, ...(gap === 'plant' && { WERKS: ['', ...home.filter(w => w !== '1020')] }) }, I = { BUKRS: ['1000'], BSART: ['ZIMP'] }, X = { BUKRS: ['2000'], WERKS: ['', ...plants] };
  return { '01': [['C1', 'CC', L.cc, L.a, C], ['C2', 'CC PH', L.a, L.b, big], ['C3', 'CC PH FD', L.b, L.d, big], ['C4', 'CC PM PH FD MD', gap === 'value' ? L.d * 1.2 : L.d, 0, big], ['E1', 'PM PH', L.ea, L.b, X], ['E2', 'PM PH FD', L.b, L.d, X], ['E3', 'PM PH FD MD', L.d, 0, X],
    ['I1', 'PM PH', L.a, L.b, I], ['I2', 'PM PH FD', L.b, L.d, I], ['I3', 'PM PH FD MD', L.d, 0, I], ['S1', 'PH', L.a, L.b, S], ['S2', 'PH FD', L.b, L.d, S], ['S3', 'PM PH FD MD', L.d, 0, S]],
    '02': [['R1', 'DH', L.pr[0], L.pr[1], { BSART: ['NB'], KNTTP: ['A', 'F', 'P', 'Q'] }], ['R2', 'DH PH', L.pr[1], L.pr[2], { BSART: ['NB'], KNTTP: ['A', 'F', 'P', 'Q'] }], ['R3', 'DH PH FD', L.pr[2], 0, { BSART: ['NB'], KNTTP: ['A', 'F', 'P', 'Q'] }]],
    '03': [['G1', 'DH PH', 0, L.pr[2], { BSART: ['ZCAP'] }], ['G2', 'DH PH FD', L.pr[2], 0, { BSART: ['ZCAP'] }]] };
}
export function customizing(sys, c) {
  const { db } = sys, all = strategies(sys, c), top = (t, f) => Number(db.query(`SELECT MAX(${f}) m FROM ${t}`)[0].m || 0), GROUP = { '02': 'RP_PR_RELEASE', '03': 'RP_PR_TOTAL' }; if (!db.count('T16FG', { FRGGR: '02' })) { delete all['02']; delete all['03']; }
  for (const [g, co, t] of CODES) if (all[g]) { put(sys, 'T16FC', { FRGGR: g, FRGCO: co }); put(sys, 'T16FD', { ...E, FRGGR: g, FRGCO: co, FRGCT: t }); }
  if (all['03']) { put(sys, 'T16FG', { FRGGR: '03', FRGOT: '1', FRGKL: 'RP_PR_TOTAL' }); put(sys, 'T16FH', { ...E, FRGGR: '03', FRGGT: 'Requisitions, total' }); put(sys, 'KLAH', { CLINT: pad(top('KLAH', 'CLINT') + 1, 10), KLART: '032', CLASS: 'RP_PR_TOTAL', STATU: '1', ANAME: WHO, ADATU: ON, VONDT: ON, BISDT: '99991231' }); const nb = db.one('T161', { BSTYP: 'B', BSART: 'NB' }); put(sys, 'T161', { ...nb, BSART: 'ZCAP', GSFRG: 'X' }); put(sys, 'T161T', { ...E, BSTYP: 'B', BSART: 'ZCAP', BATXT: 'Capital requisition' }); }
  if (gapOf(sys) === 'type') { put(sys, 'T161', { ...db.one('T161', { BSTYP: 'F', BSART: 'NB' }), BSART: NEW }); put(sys, 'T161T', { ...E, BSTYP: 'F', BSART: NEW, BATXT: 'Service order' }); }
  const chars = new Map(); let atinn = top('CABN', 'ATINN');
  const char = (g, f) => { const k = g + f; if (chars.has(k)) return chars.get(k); const ATTAB = g === '01' ? 'CEKKO' : 'CEBAN', value = /^G/.test(f), have = db.select('CABN', { ATTAB, ATFEL: f }, { order: 'ATINN', limit: 1 })[0]; if (!have) db.insert('CABN', { ATINN: pad(++atinn, 10), ATNAM: `RP_${g === '01' ? 'PO' : 'PR'}_${f}`, ATFOR: value ? 'CURR' : 'CHAR', ANZST: value ? 15 : 4, ATEIN: '', ATTAB, ATFEL: f, ATMST: '1', ANAME: WHO, ADATU: ON }); const id = have?.ATINN ?? pad(atinn, 10); chars.set(k, id); return id; };
  for (const [g, list] of Object.entries(all)) {
    const gt = db.one('T16FG', { FRGGR: g }), clint = db.one('KLAH', { KLART: '032', CLASS: gt.FRGKL }).CLINT; for (const t of ['T16FS', 'T16FT', 'T16FV', 'T16FK']) db.delete(t, { FRGGR: g });
    for (const [s, codes, from, to, x] of list) {
      const l = codes.split(' '), OBJEK = g + s, k = { FRGGR: g, FRGSX: s }, text = db.select('T16FD', { FRGGR: g }), a = { OBJEK, MAFID: 'O', KLART: '032', ADZHL: 0, DATUB: '99991231' }; put(sys, 'T16FS', { ...k, ...Object.fromEntries(l.map((co, i) => ['FRGC' + (i + 1), co])) });
      put(sys, 'T16FT', { ...E, ...k, FRGXT: (l.length === 1 ? text.find(t => t.FRGCO === l[0]).FRGCT : l.join(', ')).slice(0, 20) }); l.forEach((co, i) => put(sys, 'T16FV', { ...k, FRGCO: co, ...Object.fromEntries(l.slice(0, i + 1).map((_, j) => ['FRGA' + (j + 1), j === i ? 'X' : '+'])) }));
      for (let n = 0; n <= l.length; n++) put(sys, 'T16FK', { ...k, ...Object.fromEntries(l.slice(0, n).map((_, j) => ['FRGA' + (j + 1), 'X'])), FRGKX: n < l.length ? (g === '01' ? 'B' : 'X') : g === '01' ? 'R' : '2' });
      put(sys, 'KSSK', { ...a, CLINT: clint, ZAEHL: 10, STATU: '1' }); db.delete('AUSP', { OBJEK, KLART: '032' }); db.insert('AUSP', { ...a, ATINN: char(g, g === '01' ? 'GNETW' : 'GSWRT'), ATZHL: 1, ATFLV: from, ATFLB: to, ATCOD: to ? '5' : '8' }); // above from, up to and with to
      for (const [f, values] of Object.entries(x)) values.forEach((v, i) => db.insert('AUSP', { ...a, ATINN: char(g, f), ATZHL: i + 1, ATWRT: v, ATCOD: '1' }));
    }
    for (const id of new Set([...chars].filter(([k]) => k.startsWith(g)).map(x => x[1]))) if (db.table('KSML')) put(sys, 'KSML', { CLINT: clint, POSNR: pad(1 + db.count('KSML', { CLINT: clint }), 3), ADZHL: 0, KLART: '032', IMERK: id });
  }
  // A released order may rise by five percent. More, or another strategy, and it has to be approved again.
  db.update('T16FB', { FRGKE: 'R' }, { TLFAE: 5 });
}
// Whom the codes mean. Heads of departments are users by now (other/people.js gave them one).
export function master(sys) {
  const { db } = sys, U = sys.users, day = '20241001', A = sys.approvals ??= {}, head = short => { const o = db.query("SELECT OBJID o FROM HRP1000 WHERE MANDT=? AND OTYPE='O' AND STEXT=? LIMIT 1", db.mandt, short)[0]?.o; return o && chiefs(db, o, day).flatMap(s => holders(db, s, day))[0]; }, P = A.people = { PH: U.plantHead[1000], FD: U.financeDirector, MD: head('Managing director office'), PM: head('Purchasing'), EM: head('Export office'), DH: U.by?.depthead?.[0] ?? U.plantHead[1000] };
  P.MD ??= P.FD; P.PM ??= P.PH; P.EM ??= U.plantHead[2000]; A.codes = true; A.centres = {};
  for (const x of db.select('T16FC', {}, { order: 'FRGGR,FRGCO' })) { const key = { FRGGR: x.FRGGR, FRGCO: x.FRGCO }; if (!db.query('SELECT 1 FROM T16FV WHERE MANDT=? AND FRGGR=? AND FRGCO=? LIMIT 1', db.mandt, x.FRGGR, x.FRGCO).length) continue; db.update('T16FC', key, { FRGWF: x.FRGCO === 'CC' ? '9' : '1' }); if (x.FRGCO === 'CC') continue; put(sys, 'T16FW', { ...key, WERKS: '', OTYPE: 'US', OBJID: P[x.FRGCO] });
    if (x.FRGCO === 'PH') for (const w of db.query("SELECT w.WERKS w FROM T001W w JOIN T001K k ON k.MANDT=w.MANDT AND k.BWKEY=w.BWKEY WHERE k.BUKRS='2000' ORDER BY 1")) put(sys, 'T16FW', { ...key, WERKS: w.w, OTYPE: 'US', OBJID: U.plantHead[2000] }); }
  // The person responsible stands in the cost centre
  const nameOf = u => { const p = db.one('USR21', { BNAME: u })?.PERSNUMBER; return p && db.select('ADRP', { PERSNUMBER: p }, { limit: 1 })[0]?.NAME_TEXT; };
  for (const k of db.select('CSKS', { DATBI: '99991231' }, { order: 'KOKRS,KOSTL', fields: ['KOKRS', 'KOSTL', 'VERAK_USER', 'VERAK', 'BUKRS'] })) { const u = k.VERAK_USER || costCentreHead(db, k.KOSTL, day, k.KOKRS) || (k.BUKRS === '2000' ? P.EM : P.PH); if (!k.VERAK_USER) db.update('CSKS', { KOKRS: k.KOKRS, KOSTL: k.KOSTL, DATBI: '99991231' }, { VERAK_USER: u, VERAK: (nameOf(u) || k.VERAK).slice(0, 20) }); A.centres[k.KOSTL] = u; }
  const give = (u, role) => { if (!db.count('AGR_USERS', { AGR_NAME: role, UNAME: u })) db.insert('AGR_USERS', { AGR_NAME: role, UNAME: u, FROM_DAT: '20190401', TO_DAT: '99991231', CHANGE_DAT: '20190329', CHANGE_TIM: '153000' }); for (const t of db.select('AGR_1251', { AGR_NAME: role, OBJECT: 'S_TCODE' }).map(x => x.LOW)) if (sys.displayTcodes?.[t] && t !== 'ME29N' && !sys.displayTcodes[t].includes(u)) sys.displayTcodes[t].push(u); };
  for (const u of new Set(Object.values(A.centres))) give(u, 'Z_MM_PO_RELEASE_CC'); give(P.PM, 'Z_MM_PO_RELEASE_PM'); give(P.MD, 'Z_MM_PO_RELEASE_MD'); for (const u of [P.PH, U.plantHead[2000], P.FD, P.PM, P.EM]) give(u, 'Z_MM_RELEASE_SUBST'); if (db.count('T16FS', { FRGGR: '02' })) for (const u of [P.PH, P.FD, P.MD, U.plantHead[2000]]) give(u, 'Z_MM_PR_RELEASE_2'); sys.agrCache.clear();
}
export const roles = {
  Z_MM_PO_RELEASE_CC: { text: 'Release of purchase orders, cost centre', jobs: [], run: 'ME29N ME23N', show: '', idle: '', auth: { M_EINK_FRG: { FRGCO: 'CC', FRGGR: '01' }, M_BEST_EKO: { ACTVT: '02 03', EKORG: '1000' } } },
  Z_MM_PO_RELEASE_PM: { text: 'Release of purchase orders, purchase manager', jobs: [], run: 'ME29N ME23N', show: 'ME2N', idle: '', auth: { M_EINK_FRG: { FRGCO: 'PM', FRGGR: '01' }, M_BEST_EKO: { ACTVT: '02 03', EKORG: '1000' } } },
  Z_MM_PO_RELEASE_MD: { text: 'Release of purchase orders, managing director', jobs: [], run: 'ME29N ME23N', show: 'ME2N', idle: '', auth: { M_EINK_FRG: { FRGCO: 'CC PM PH FD MD', FRGGR: '01' }, M_BEST_EKO: { ACTVT: '02 03', EKORG: '1000' } } },
  Z_MM_RELEASE_SUBST: { text: 'Release of purchase orders for a colleague', jobs: [], run: 'ME29N ME23N', show: '', idle: '', auth: { M_EINK_FRG: { FRGCO: '*', FRGGR: '01' }, M_BEST_EKO: { ACTVT: '02 03', EKORG: '1000' } } },
  Z_MM_PR_RELEASE_2: { text: 'Release of requisitions, plant head and directors', jobs: [], run: 'ME54N', show: 'ME53N', idle: '', auth: { M_EINK_FRG: { FRGCO: 'DH PH FD MD', FRGGR: '02 03' }, M_BANF_BSA: { ACTVT: '02 03', BSART: 'NB ZCAP' } } },
};
// Somebody who left still stands for the plants of the second company
export function landscape(sys) { const old = sys.legacy?.oldHead; if (old) for (const w of sys.db.select('T16FW', { FRGGR: '01', FRGCO: 'PH' }).filter(x => x.WERKS)) sys.db.update('T16FW', { FRGGR: '01', FRGCO: 'PH', WERKS: w.WERKS }, { OBJID: old }); }
// The definitions. In a full build the landscape wrote them before the first document, in a quick one they come with the first event.
export function definitions(sys) {
  if (sys.approvals.defined) return; sys.approvals.defined = true; const { db } = sys; for (const w of ['WS90000012', 'WS90000027']) if (!db.count('SWDSHEADER', { WFD_ID: w })) put(sys, 'SWDSHEADER', { WFD_ID: w, VERSION: '0001', EXETYP: 'S', STATUS: 'A', ACTIV: 'X', LANGUAGE: 'E', CREATED_BY: 'SAP', CREATED_ON: '20150310' });
  if (!db.count('HRS1000', { OTYPE: 'TS', OBJID: '20000166' })) workflowSettings(sys);
  for (const [OBJTYPE, EVENT, RECTYPE] of [['BUS2012', 'RELEASESTEPCREATED', 'WS90000012'], ['BUS2081', 'BLOCKEDPRICE', 'WS90000027'], ['BUS2105', 'RELEASESTEPCREATED', 'WS90000015']]) { put(sys, 'SWETYPECOU', { OBJTYPE, EVENT, RECTYPE, RECFB: 'SWW_WI_CREATE_VIA_EVENT_IBF', ENABLED: 'X' }); db.update('SWETYPECOU', { OBJTYPE, EVENT, RECTYPE }, { ENABLED: 'X' }); }
}
