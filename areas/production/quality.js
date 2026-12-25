// Quality inspection of our own production: lots (QALS) at release (type 03) and at goods receipt (04), results, usage decision with stock posting, notifications for defects.
import { r3 } from '../../core/util.js';
import { goodsMovement } from '../../modules/mm-inventory.js';
import { status } from '../co.js';
import { overheadsOf } from './settings.js';

// The material documents of a lot (QAMB). typ 1: the receipt that opened it, 3: postings of the usage decision.
function link(ctx, lot, typ, mblnr, mjahr) { const { db } = ctx; let n = db.count('QAMB', { PRUEFLOS: lot }); for (const z of typ === '1' ? [1] : db.select('MSEG', { MBLNR: mblnr, MJAHR: mjahr, XAUTO: '' }, { fields: ['ZEILE'], order: 'ZEILE' }).map(x => x.ZEILE)) db.insert('QAMB', { PRUEFLOS: lot, ZAEHLER: ++n, TYP: typ, MBLNR: mblnr, MJAHR: mjahr, ZEILE: z, CPUDT: ctx.date, CPUTM: ctx.time }); }
// Opens a lot when the material wants this inspection type. Returns its number or ''.
export function openLot(ctx, { art, aufnr, matnr, werks, menge, plnnr, plnal = '01', aufpl, mblnr, mjahr, budat, lgort, insmk = '' }) {
  const { db } = ctx; if (!db.count('QMAT', { ART: art, MATNR: matnr, WERKS: werks, AKTIV: 'X' })) return '';
  const lot = ctx.number('QLOSE', art, { len: 12 }), text = db.one('MAKT', { MATNR: matnr, SPRAS: 'E' })?.MAKTX;
  db.insert('QALS', { PRUEFLOS: lot, WERK: werks, ART: art, HERKUNFT: art, OBJNR: 'QL' + lot, OBTYP: 'QL1', INSMK: insmk, ENSTEHDAT: ctx.date, ENTSTEZEIT: ctx.time, ERSTELLER: ctx.user, ERSTELDAT: ctx.date, ERSTELZEIT: ctx.time, PASTRTERM: ctx.date, PAENDTERM: ctx.date, PLNTY: plnnr ? 'N' : '', PLNNR: plnnr, PLNAL: plnal, PPLVERW: '1', SELMATNR: matnr, SELWERK: werks, SELPPLVERW: '1', GUELTIGAB: ctx.date, AUFNR: aufnr, AUFPL: aufpl || 0, MATNR: matnr, WERKVORG: werks, LAGORTVORG: lgort, LAGORTCHRG: lgort, ...(mblnr && { MBLNR: mblnr, MJAHR: mjahr, ZEILE: 1, BUDAT: budat, BWART: '101' }), KTEXTMAT: text, LOSMENGE: menge, MENGENEINH: 'EA', GESSTICHPR: Math.min(menge, Math.max(1, Math.ceil(menge / 5))), EINHPROBE: 'EA', LMENGEZUB: insmk ? menge : 0, KZVBR: '', BUKRS: '1000', KOKRS: '1000' });
  status(ctx, 'QL' + lot, ['I0002']); if (mblnr) link(ctx, lot, '1', mblnr, mjahr); return lot;
}
const lotOf = (ctx, p) => ctx.db.select('QALS', { PRUEFLOS: p.prueflos }, { fields: ['PRUEFLOS', 'PLNNR', 'GESSTICHPR', 'LMENGEZUB', 'INSMK', 'MATNR', 'WERK', 'LAGORTVORG', 'LOSMENGE', 'AUFNR'] })[0] || ctx.error('QE', '162', `Inspection lot ${p.prueflos} does not exist`);
// Records the results of all characteristics of the plan. fail: how many of them are out of tolerance. spread() gives a number from 0 to 1.
function QE01(ctx, { prueflos, fail = 0, spread = () => 0.5, pruefer = ctx.user }) {
  const { db } = ctx, q = lotOf(ctx, { prueflos }); if (db.count('QAMV', { PRUEFLOS: prueflos })) ctx.error('QE', '181', `Characteristic results cannot be recorded for inspection lot ${prueflos}`);
  const marks = db.select('PLMK', { PLNTY: 'N', PLNNR: q.PLNNR, LOEKZ: '' }, { order: 'MERKNR' }); let left = fail;
  for (const m of marks) {
    const key = { PRUEFLOS: prueflos, VORGLFNR: 1, MERKNR: m.MERKNR }, bad = left > 0 && (left--, true), measured = m.SOLLWERT !== 0, half = (m.TOLERANZOB - m.TOLERANZUN) / 2, mean = measured ? r3(m.SOLLWERT + half * (bad ? 1.1 + spread() * 0.8 : (spread() - 0.5) * 1.5)) : 0, who = { ERSTELLER: ctx.user, ERSTELLDAT: ctx.date };
    db.insert('QAMV', { ...key, ...who, SATZSTATUS: '5', KURZTEXT: m.KURZTEXT, MASSEINHSW: m.MASSEINHSW, STELLEN: m.STELLEN, SOLLWERT: m.SOLLWERT, TOLERANZOB: m.TOLERANZOB, TOLERANZUN: m.TOLERANZUN, KATALGART1: m.KATALGART1, SOLLSTPUMF: Math.round(q.GESSTICHPR), PRUEFUMF: q.GESSTICHPR, MENGENEINH: 'EA' });
    db.insert('QAMR', { ...key, ...who, SATZSTATUS: '5', DBEWERTG: bad ? 'F' : 'A', MBEWERTG: bad ? 'R' : 'A', PRUEFER: pruefer.slice(0, 12), PRUEFDATUV: ctx.date, PRUEFDATUB: ctx.date, PRUEFZEITV: ctx.time, PRUEFZEITB: ctx.time, ISTSTPUMF: Math.round(q.GESSTICHPR), ANZFEHLEH: bad ? 1 : 0, ANZFEHLER: bad ? 1 : 0, MITTELWERT: mean, MAXWERT: measured ? r3(mean + half * 0.1) : 0, MINWERT: measured ? r3(mean - half * 0.1) : 0, MITTELWNI: measured ? '' : 'X', KZBEWERTG: 'X' });
  }
  return { marks: marks.length };
}
/* Usage decision. code A accept, AK with restriction, R reject. scrap and block: pieces that don't become free stock.
   Posts out of inspection stock: 321 to free, 553 scrap to the cost centre of the laboratory, 350 to blocked stock. */
export function decide(ctx, { prueflos, code = 'A', scrap = 0, block = 0, budat = ctx.date }) {
  const { db } = ctx, q = lotOf(ctx, { prueflos }); if (db.count('QAVE', { PRUEFLOS: prueflos })) ctx.error('QM', '160', 'Usage decision for the inspection lot was already made'); const free = r3(q.LMENGEZUB - scrap - block), docs = {};
  if (q.INSMK === 'X') { if (free < 0) ctx.error('QV', '118', `The sum of the quantities that still must be posted is ${r3(q.LMENGEZUB)}`); const it = { matnr: q.MATNR, werks: q.WERK, lgort: q.LAGORTVORG }; const move = (bwart, menge, more) => menge > 0 && goodsMovement(ctx, { bwart, budat, bldat: budat, items: [{ ...it, menge, ...more }] }); docs.free = move('321', free, { umlgo: q.LAGORTVORG }); docs.scrap = move('553', scrap, { kostl: overheadsOf(db, q.WERK).quality, grund: '0001' }); docs.block = move('350', block, { umlgo: q.LAGORTVORG }); for (const d of Object.values(docs)) if (d) link(ctx, prueflos, '3', d.mblnr, d.mjahr); }
  status(ctx, 'QL' + prueflos, ['I0218']); // usage decision made
  db.insert('QAVE', { PRUEFLOS: prueflos, KZART: 'L', ZAEHLER: '', VKATART: '3', VWERKS: q.WERK, VAUSWAHLMG: 'UD', VCODEGRP: 'UD', VCODE: code, VBEWERTUNG: code === 'R' ? 'R' : 'A', VFOLGEAKTI: '', QKENNZAHL: code === 'R' ? 1 : code === 'AK' ? 80 : 100, VNAME: ctx.user, VDATUM: ctx.date, VEZEITERF: ctx.time });
  db.update('QALS', { PRUEFLOS: prueflos }, { STAT35: 'X', STAT34: q.INSMK ? 'X' : '', LMENGE01: q.INSMK ? free : 0, LMENGE02: scrap, LMENGE04: block, LMENGEZUB: 0, LMENGEIST: q.LOSMENGE, AENDERER: ctx.user, AENDERDAT: ctx.date, AENDERZEIT: ctx.time }); return docs;
}
const QA16 = (ctx, p) => (p.lots || [p.prueflos]).map(prueflos => decide(ctx, { prueflos, budat: p.budat })); // accepted lots in one go
const QA14 = (ctx, p) => decide(ctx, p);
// Defect: an internal notification (type F3) with one item and one task. QM02 completes it.
function QF11(ctx, { prueflos, code, menge = 1, text = '' }) {
  const { db } = ctx, q = lotOf(ctx, { prueflos }), qmnum = ctx.number('QMEL_NR', '02', { len: 12 }), t = db.one('QPCT', { KATALOGART: '9', CODEGRUPPE: 'MECH', CODE: code, SPRACHE: 'E' })?.KURZTEXT || '', who = { ERNAM: ctx.user, ERDAT: ctx.date }, unit = 'EA';
  db.insert('QMEL', { QMNUM: qmnum, QMART: 'F3', QMTXT: (text || t).slice(0, 40), PRIOK: '3', ...who, ERZEIT: ctx.time, MZEIT: ctx.time, QMDAT: ctx.date, QMNAM: ctx.user, STRMN: ctx.date, HERKZ: 'Q3', WAERS: 'INR', MATNR: q.MATNR, MAWERK: q.WERK, OBJNR: 'QM' + qmnum, PRUEFLOS: prueflos, FERTAUFNR: q.AUFNR, RKMNG: menge, MGEIN: unit, BZMNG: q.LOSMENGE, MGFRD: 0, MGEIG: menge });
  db.insert('QMFE', { QMNUM: qmnum, FENUM: 1, ...who, ERZEIT: ctx.time, FETXT: t.slice(0, 40), FEKAT: '9', FEGRP: 'MECH', FECOD: code, POSNR: 1, ANZFEHLER: Math.max(1, Math.round(menge)), FMGEIG: menge, FMGEIN: unit, MATNR: q.MATNR, WERKS: q.WERK });
  db.insert('QMSM', { QMNUM: qmnum, MANUM: 1, ...who, ERZEIT: ctx.time, MATXT: 'Check cause and inform the line', PSTER: ctx.date, QSMNUM: 1, FENUM: 1 });
  status(ctx, 'QM' + qmnum, ['I0360']); return { qmnum };
}
function QM02(ctx, { qmnum }) { const { db } = ctx, o = 'QM' + qmnum; if (!db.count('QMEL', { QMNUM: qmnum })) ctx.error('QM', '110', `Notification ${qmnum} does not exist`); db.update('QMEL', { QMNUM: qmnum }, { QMDAB: ctx.date, QMZAB: ctx.time, AENAM: ctx.user, AEDAT: ctx.date }); db.update('QMSM', { QMNUM: qmnum }, { ERLNAM: ctx.user, ERLDAT: ctx.date, ERLZEIT: ctx.time }); status(ctx, o, ['I0072'], ['I0360', 'I0068']); return { qmnum }; }
export default { QE01, QA16, QA14, QF11, QM02 };
