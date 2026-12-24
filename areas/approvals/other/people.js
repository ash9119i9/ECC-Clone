// The heads of departments approve, so each of them gets a SAP user, if there is none yet: user, address, role and the link to the employee (infotype 0105).
import { addDays, pad } from '../../../core/util.js';
import { put } from '../../kit.js';

export const roles = {
  Z_CA_MANAGER: { text: 'Heads of departments: approvals', jobs: [], run: 'SBWP', show: '', idle: '', auth: { PLOG: { PLVAR: '01', OTYPE: 'O S P', INFOTYP: '*', SUBTYP: '*', ISTAT: '*', PPFCODE: 'DISP' } } },
  Z_FI_VENDOR_CONFIRM: { text: 'Confirm changes of vendor bank details', jobs: ['controller', 'accountant'], run: 'FK08 FK09', show: 'FK03', idle: '', auth: { F_LFA1_APP: { ACTVT: '03 C8', APPKZ: 'F' }, F_LFA1_BUK: { ACTVT: '03 C8', BUKRS: '*' }, F_LFA1_GRP: { ACTVT: '03 C8', KTOKK: '*' } } },
  Z_HR_LEAVE_ADMIN: { text: 'Leave requests: test and administration', jobs: ['hradmin'], run: 'PTARQ', show: '', idle: '', auth: { P_PERNR: { AUTHC: 'R W', INFTY: '2001 2006', SUBTY: '*', PSIGN: 'I' } } },
};
const at = (n, len) => pad(n, len), T = (text, pgm, dynpro, obj = '', ...fields) => ({ text, pgm, dynpro, obj, fields: fields.map(f => f.split('=')) });
export const tcodes = {
  FK08: T('Confirm Vendor Individually (Actng)', 'SAPMF02K', '111', 'F_LFA1_APP', 'ACTVT=C8', 'APPKZ=F'), FK09: T('Confirm Vendor List (Accounting)', 'RFKCON00', '1000', 'F_LFA1_APP', 'ACTVT=C8', 'APPKZ=F'),
  FV50: T('Park G/L Account Items', 'SAPMF05A', '1001', 'F_BKPF_BUK', 'ACTVT=77', 'BUKRS='), PTARQ: T('Test Environment for Leave Request', 'RPTARQTEST', '1000'),
};
export const moreTcodes = { Z_FI_GL_PERIODIC: 'FV50', Z_DE_FI_AP: 'SBWP', Z_DE_FI_GL: 'SBWP' }; // Hamburg has no common role for everybody

// Runs after the employees were hired and before anybody asks who is at work: hr.gone looks at each person once.
export function chiefs(sys, c) {
  const { db } = sys, hr = sys.master.hr, r = sys.rng.fork('approvals/chiefs'); if (!hr) return; const seats = new Set(db.query("SELECT OBJID o FROM HRP1001 WHERE OTYPE='S' AND RSIGN='A' AND RELAT='012' AND ENDDA='99991231'").map(x => x.o)), made = [];
  const basis = sys.users.basisTeam?.[0] ?? 'SAP*', role = db.one('AGR_DEFINE', { AGR_NAME: 'Z_CA_MANAGER' }), profile = a => db.query("SELECT substr(MIN(AUTH),1,10) p FROM AGR_1251 WHERE AGR_NAME=? AND AUTH<>''", a)[0]?.p; let n = +db.query('SELECT MAX(PERSNUMBER) m FROM ADRP')[0].m;
  for (const p of hr.staff.filter(x => !x.left && seats.has(x.plans))) {
    if (p.user) { grant(p.user, addDays(role.CREATE_DAT, 1)); continue; }
    let id; const base = (p.first[0] + p.last).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 11); for (let i = 0; ; i++) { id = base + (i ? i + 1 : ''); if (!db.count('USR02', { BNAME: id })) break; }
    const from = [addDays(p.hire, r.int(3, 40)), addDays('20140401', r.int(0, 300)), addDays(role.CREATE_DAT, 1)].sort().at(-1), on = from < c.start ? from : addDays(c.start, -r.int(5, 60)), PERSNUMBER = at(++n, 10), CLASS = 'MANAGEMENT';
    db.insert('USR02', { BNAME: id, GLTGV: on, GLTGB: '99991231', USTYP: 'A', CLASS, ANAME: basis, ERDAT: on, TRDAT: addDays(c.start, -1), LTIME: `09${at(r.int(0, 59), 2)}${at(r.int(0, 59), 2)}`, CODVN: 'H', PWDCHGDATE: addDays(c.start, -r.int(2, 80)), PWDSTATE: 0 });
    db.insert('USR21', { BNAME: id, PERSNUMBER, ADDRNUMBER: '0000000001' }); db.insert('ADRP', { PERSNUMBER, DATE_FROM: '00010101', DATE_TO: '99991231', NAME_FIRST: p.first, NAME_LAST: p.last, NAME_TEXT: `${p.first} ${p.last}`, PROFESSION: p.title.slice(0, 40), LANGU: 'E', NAMCOUNTRY: 'IN', MC_NAMEFIR: p.first.toUpperCase().slice(0, 25), MC_NAMELAS: p.last.toUpperCase().slice(0, 25), PERSORIGIN: 'SU01' });
    put(sys, 'USGRP', { USERGROUP: CLASS }); put(sys, 'USGRP_USER', { BNAME: id, USERGROUP: CLASS, FROM_DAT: '00000000', TO_DAT: '99991231' }); put(sys, 'USH02', { BNAME: id, MODDA: on, MODTI: '101500', MODBE: basis, TCODE: 'SU01', GLTGV: on, GLTGB: '99991231', USTYP: 'A', CLASS, CODVN: 'H' });
    db.insert('PA0105', { PERNR: p.pernr, SUBTY: '0001', BEGDA: on, ENDDA: '99991231', SEQNR: '000', AEDTM: on, UNAME: basis, USRTY: '0001', USRID: id }); p.user = id; p.userFrom = on; made.push(id); grant(id, on); grant(id, on, 'Z_CA_BASIC');
  }
  if (db.count('NRIV', { OBJECT: 'ADRP', NRRANGENR: '01' })) db.update('NRIV', { OBJECT: 'ADRP', NRRANGENR: '01' }, { NRLEVEL: at(n, 20) }); sys.chiefs = made;
  function grant(id, from, AGR_NAME = 'Z_CA_MANAGER') { if (db.count('AGR_USERS', { AGR_NAME, UNAME: id })) return; db.insert('AGR_USERS', { AGR_NAME, UNAME: id, FROM_DAT: from, TO_DAT: '99991231', CHANGE_DAT: from, CHANGE_TIM: '102000' }); const PROFILE = profile(AGR_NAME); if (PROFILE) put(sys, 'UST04', { BNAME: id, PROFILE }); sys.agrCache.delete(id); }
}
