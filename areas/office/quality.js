// Quality: a complaint to a supplier, and results of an inspection corrected.
import { r3 } from '../../core/util.js';
import { status } from '../co.js';
import { need } from './kit.js';

/* QM01: { qmart: 'Q2', matnr, werks, lifnr, ebeln, ebelp, mblnr, mjahr, mblpo, menge, qmtxt, priok, fegrp, fecod, task } a complaint. Defect codes are catalogue 9, tasks catalogue 2. QM02 completes it. */
function QM01(ctx, p) {
  need(ctx, p, 'qmart', 'matnr', 'werks', 'qmtxt'); const { db } = ctx, type = db.one('TQ80', { QMART: p.qmart }); if (type?.QMTYP !== '02') ctx.error('IM', '421', `Notification type ${p.qmart} not defined`); const m = db.select('MARA', { MATNR: p.matnr }, { fields: ['MEINS', 'MATKL'] })[0] || ctx.error('M3', '305', `The material ${p.matnr} does not exist or is not activated`);
  if (type.HERKZ === 'Q2' && !p.lifnr) ctx.error('00', '055', 'Fill in all required entry fields'); if (p.lifnr && !db.count('LFA1', { LIFNR: p.lifnr })) ctx.error('F2', '163', `Vendor ${p.lifnr} has not been created`);
  const s = p.mblnr && (db.one('MSEG', { MBLNR: p.mblnr, MJAHR: p.mjahr, ZEILE: p.mblpo || '0001' }) || ctx.error('M7', '001', 'Check table MSEG: entry does not exist')); if (s && p.ebeln && s.EBELN !== p.ebeln) ctx.error('QM', '195', 'Material document is not valid for the purchasing document you entered');
  const code = p.fecod && (db.one('QPCT', { KATALOGART: type.FEKAT, CODEGRUPPE: p.fegrp, CODE: p.fecod, SPRACHE: 'E' }) || ctx.error('00', '058', `Entry ${type.FEKAT} ${p.fegrp} ${p.fecod} does not exist in QPCD (check entry)`)), qmnum = ctx.number('QMEL_NR', '02', { len: 12 }), who = { ERNAM: ctx.user, ERDAT: ctx.date, ERZEIT: ctx.time }, po = p.ebeln && db.one('EKKO', { EBELN: p.ebeln });
  db.insert('QMEL', { QMNUM: qmnum, QMART: p.qmart, QMTXT: p.qmtxt.slice(0, 40), PRIOK: p.priok || '3', ...who, MZEIT: ctx.time, QMDAT: ctx.date, QMNAM: ctx.user, STRMN: ctx.date, HERKZ: type.HERKZ, WAERS: 'INR', MATNR: p.matnr, MATKL: m.MATKL, MAWERK: p.werks, OBJNR: 'QM' + qmnum, FEKNZ: code ? 'X' : '', MAKNZ: p.task ? 'X' : '', LIFNUM: p.lifnr, EKORG: po?.EKORG, BKGRP: po?.EKGRP, EBELN: p.ebeln, EBELP: p.ebelp, MBLNR: p.mblnr, MJAHR: p.mjahr, MBLPO: p.mblnr ? p.mblpo || '0001' : '', CHARG: s?.CHARG, LGORTVORG: s?.LGORT, BZMNG: s?.MENGE || 0, RKMNG: p.menge, MGFRD: p.menge, MGEIN: m.MEINS, RKDAT: ctx.date });
  if (code) db.insert('QMFE', { QMNUM: qmnum, FENUM: 1, ...who, FETXT: code.KURZTEXT.slice(0, 40), FEKAT: type.FEKAT, FEGRP: p.fegrp, FECOD: p.fecod, POSNR: 1, ANZFEHLER: 1, FMGFRD: p.menge, FMGEIN: m.MEINS, MATNR: p.matnr, WERKS: p.werks, KZMLA: 'E' });
  if (p.task) db.insert('QMSM', { QMNUM: qmnum, MANUM: 1, ...who, MNKAT: '2', MNGRP: 'GENERAL', MNCOD: p.task, PSTER: ctx.date, QSMNUM: 1, KZMLA: 'E' });
  status(ctx, 'QM' + qmnum, ['I0068']); return { qmnum };
}
/* QE02: { prueflos, merknr, value, ok, text } corrects one characteristic while there is no usage decision. ok: false rejects it. */
function QE02(ctx, p) {
  need(ctx, p, 'prueflos', 'merknr'); const { db } = ctx; if (!db.count('QALS', { PRUEFLOS: p.prueflos })) ctx.error('QE', '104', 'Inspection lot does not exist'); if (db.count('QAVE', { PRUEFLOS: p.prueflos })) ctx.error('QV', '116', `Usage decision for lot ${p.prueflos} is saved`);
  const [r] = db.select('QAMR', { PRUEFLOS: p.prueflos, MERKNR: p.merknr }), key = r && { PRUEFLOS: r.PRUEFLOS, VORGLFNR: r.VORGLFNR, MERKNR: r.MERKNR }; if (!r) ctx.error('QE', '264', `You have not recorded characteristic results for operation ${p.vornr || '0010'}`);
  const v = db.one('QAMV', key), good = p.ok ?? (p.value === undefined || v.TOLERANZOB === v.TOLERANZUN || p.value >= v.TOLERANZUN && p.value <= v.TOLERANZOB), shift = p.value === undefined ? 0 : p.value - r.MITTELWERT, now = { AENDERER: ctx.user, AENDERDAT: ctx.date };
  db.update('QAMR', key, { ...now, ZEITAEND: ctx.time, ...(p.value !== undefined && { MITTELWERT: p.value, MAXWERT: r3(r.MAXWERT + shift), MINWERT: r3(r.MINWERT + shift) }), DBEWERTG: good ? 'A' : 'F', MBEWERTG: good ? 'A' : 'R', ANZFEHLEH: good ? 0 : 1, ANZFEHLER: good ? 0 : 1, ...(p.text && { PRUEFBEMKT: p.text.slice(0, 40) }) }); db.update('QAMV', key, now); return { ...key, accepted: good };
}
export default { QM01, QE02 };
