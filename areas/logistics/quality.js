// Inspection of purchased goods: a lot for every receipt of an inspected material, results, usage decision with the stock postings.
import { pad, r3 } from '../../core/util.js';
import { followers, goodsMovement } from '../../modules/mm-inventory.js';
import { status } from '../co.js';

const lotOf = (ctx, p) => ctx.db.one('QALS', { PRUEFLOS: p.prueflos }) || ctx.error('QE', '162', `Inspection lot ${p.prueflos} does not exist`);
const link = (ctx, lot, typ, mblnr, mjahr, zeile) => ctx.db.insert('QAMB', { PRUEFLOS: lot, ZAEHLER: ctx.db.count('QAMB', { PRUEFLOS: lot }) + 1, TYP: typ, MBLNR: mblnr, MJAHR: mjahr, ZEILE: zeile, CPUDT: ctx.date, CPUTM: ctx.time });
const planOf = (ctx, s) => ctx.db.one('MAPL', { MATNR: s.MATNR, WERKS: s.WERKS, PLNTY: 'Q', LOEKZ: '' });

// Runs after every material document. Receipts of inspected materials open a lot; what goes back out of inspection stock leaves the lot.
followers.push((ctx, doc) => {
  const { db } = ctx; for (const s of doc.segs) {
    if (s.INSMK !== 'X' || s.KZBEW !== 'B' || s.XAUTO || !['101', '102', '122'].includes(s.BWART)) continue; const m = db.select('MARC', { MATNR: s.MATNR, WERKS: s.WERKS }, { fields: ['QMATV'] })[0]; if (m?.QMATV !== 'X') continue;
    if (s.BWART === '101') open(ctx, doc, s);
    else { // the lot of the receipt this one refers to
      const from = s.SMBLN ? { MBLNR: s.SMBLN, MJAHR: s.SJAHR, ZEILE: s.SMBLP } : { MBLNR: s.LFBNR, MJAHR: s.LFBJA, ZEILE: s.LFPOS }, a = db.one('QAMB', { ...from, TYP: '1' }), q = a && db.one('QALS', { PRUEFLOS: a.PRUEFLOS }); if (!q) continue;
      const left = r3(q.LMENGEZUB - s.MENGE); db.update('QALS', { PRUEFLOS: q.PRUEFLOS }, { LMENGEZUB: left, LMENGE07: r3(q.LMENGE07 + s.MENGE), ...(left <= 0 && { STAT34: 'X' }) }); link(ctx, q.PRUEFLOS, '7', s.MBLNR, s.MJAHR, s.ZEILE);
    }
  }
});
function open(ctx, doc, s) {
  const { db } = ctx, art = db.one('QMAT', { ART: '01', MATNR: s.MATNR, WERKS: s.WERKS }), lot = ctx.number('QLOSE', '01', { len: 12 }), map = planOf(ctx, s), plan = map && { PLNTY: 'Q', PLNNR: map.PLNNR }, chars = plan ? db.select('PLMK', { ...plan, LOEKZ: '' }, { order: 'MERKNR' }) : [], text = db.one('MAKT', { MATNR: s.MATNR, SPRAS: 'E' })?.MAKTX, sample = Math.min(s.MENGE, 5);
  const ends = ctx.date; db.insert('QALS', { PRUEFLOS: lot, WERK: s.WERKS, ART: '01', HERKUNFT: '01', OBJNR: 'QL' + lot, OBTYP: 'QL1', INSMK: 'X', STAT02: 'X', ENSTEHDAT: ctx.date, ENTSTEZEIT: ctx.time, ERSTELLER: ctx.user, ERSTELDAT: ctx.date, ERSTELZEIT: ctx.time, PASTRTERM: ctx.date, PASTRZEIT: ctx.time, PAENDTERM: ends, PAENDZEIT: '235959', ...(map && { PLNTY: 'Q', PLNNR: map.PLNNR, PLNAL: map.PLNAL, PPLVERW: '5' }), SELMATNR: s.MATNR, SELWERK: s.WERKS, SELLIFNR: s.LIFNR, GUELTIGAB: ctx.date,
    LIFNR: s.LIFNR, MATNR: s.MATNR, XCHPF: s.CHARG ? 'X' : '', CHARG: s.CHARG, ...(['E', 'Q'].includes(s.SOBKZ) && { SOBKZ: s.SOBKZ, KDAUF: s.MAT_KDAUF, KDPOS: s.MAT_KDPOS, PS_PSP_PNR: s.MAT_PSPNR }), LAGORTCHRG: s.LGORT, VFDAT: s.VFDAT, EKORG: db.one('EKKO', { EBELN: s.EBELN })?.EKORG, EBELN: s.EBELN, EBELP: s.EBELP, ETENR: 1, BLART: 'WE', MJAHR: s.MJAHR, MBLNR: s.MBLNR, ZEILE: s.ZEILE, BUDAT: doc.budat, BWART: '101', WERKVORG: s.WERKS, LAGORTVORG: s.LGORT, SPRACHE: 'E', KTEXTLOS: 'Goods receipt ' + s.EBELN, KTEXTMAT: text, OFFENNLZMK: chars.length, LOSMENGE: s.MENGE, MENGENEINH: s.MEINS, GESSTICHPR: sample, EINHPROBE: s.MEINS, LMENGEZUB: s.MENGE, LMENGEIST: s.MENGE });
  status(ctx, 'QL' + lot, ['I0002']); link(ctx, lot, '1', s.MBLNR, s.MJAHR, s.ZEILE);
  for (const k of chars) db.insert('QAMV', { PRUEFLOS: lot, VORGLFNR: 1, MERKNR: k.MERKNR, ERSTELLER: ctx.user, ERSTELLDAT: ctx.date, SATZSTATUS: '0', QPMK_REF: '', QPMK_WERKS: '1010', VERWMERKM: k.VERWMERKM, MKVERSION: k.MKVERSION, KURZTEXT: k.KURZTEXT, STELLEN: k.STELLEN, MASSEINHSW: k.MASSEINHSW, TOLERANZOB: k.TOLERANZOB, TOLOBNI: 'X', TOLERANZUN: k.TOLERANZUN, TOLUNNI: 'X', PRUEFUMF: sample, MENGENEINH: s.MEINS, SOLLSTPUMF: Math.ceil(sample) });
}
// QE51N { prueflos, results: [{ merknr, mean, min, max }] }. A value outside the limits rejects the characteristic.
function QE51N(ctx, p) {
  const { db } = ctx, q = lotOf(ctx, p); if (q.STAT35) ctx.error('QM', '160', `Usage decision for lot ${p.prueflos} has already been made`); let bad = 0;
  for (const r of p.results) {
    const key = { PRUEFLOS: q.PRUEFLOS, VORGLFNR: 1, MERKNR: r.merknr }, v = db.one('QAMV', key); if (!v) ctx.error('QE', '019', `Characteristic ${r.merknr} does not exist in lot ${p.prueflos}`); const ok = r.min >= v.TOLERANZUN && r.max <= v.TOLERANZOB; if (!ok) bad++;
    db.insert('QAMR', { ...key, SATZSTATUS: '5', ERSTELLER: ctx.user, ERSTELLDAT: ctx.date, MBEWERTG: ok ? 'A' : 'R', PRUEFER: ctx.user, PRUEFDATUV: ctx.date, PRUEFDATUB: ctx.date, PRUEFZEITV: ctx.time, PRUEFZEITB: ctx.time, ISTSTPUMF: v.SOLLSTPUMF, ANZWERTG: v.SOLLSTPUMF, ANZFEHLEH: ok ? 0 : 1, MITTELWERT: r.mean, MITTELWNI: 'X', MINWERT: r.min, MINWERTNI: 'X', MAXWERT: r.max, MAXWERTNI: 'X', ZEITERSTL: ctx.time }); db.update('QAMV', key, { SATZSTATUS: '5' });
  }
  db.update('QALS', { PRUEFLOS: q.PRUEFLOS }, { OFFENNLZMK: Math.max(0, q.OFFENNLZMK - p.results.length) }); return { prueflos: q.PRUEFLOS, rejected: bad };
}
/* QA11 { prueflos, code (T: QPAC selected set 01), post: { free, blocked, back, scrap } in base units, kostl }: usage decision and stock postings:
   321 to unrestricted, 350 to blocked, 122 back to the supplier, 553 scrap. What is not given stays in inspection stock. */
function QA11(ctx, p) {
  const { db } = ctx, q = lotOf(ctx, p), code = db.one('QPAC', { WERKS: q.WERK, KATALOGART: '3', AUSWAHLMGE: '01', CODEGRUPPE: '01', CODE: p.code || 'A' }); if (!code) ctx.error('QV', '004', `Usage decision code ${p.code} does not exist`); if (!q.STAT35 && q.OFFENNLZMK && !p.force) ctx.error('QV', '017', `Lot ${q.PRUEFLOS}: ${q.OFFENNLZMK} characteristics are still open`);
  if (!q.STAT35) status(ctx, q.OBJNR, ['I0218']); // usage decision made
  if (!q.STAT35) db.insert('QAVE', { PRUEFLOS: q.PRUEFLOS, KZART: 'L', ZAEHLER: '000001', VKATART: '3', VWERKS: q.WERK, VAUSWAHLMG: '01', VCODEGRP: '01', VCODE: code.CODE, VERSIONAM: code.VERSIONAM, VERSIONCD: code.VERSIONCD, VBEWERTUNG: code.BEWERTUNG, DBEWERTUNG: code.BEWERTUNG, QKENNZAHL: code.QKENNZAHL, VNAME: ctx.user, VDATUM: ctx.date, VEZEITERF: ctx.time });
  const same = { matnr: q.MATNR, werks: q.WERK, lgort: q.LAGORTVORG, charg: q.CHARG, ...(q.SOBKZ === 'E' ? { sobkz: 'E', vbeln: q.KDAUF, posnr: q.KDPOS } : q.SOBKZ === 'Q' && { sobkz: 'Q', projk: q.PS_PSP_PNR }) }, set = { STAT35: 'X' }; let left = q.LMENGEZUB;
  for (const [k, field, bwart, typ, more] of [['free', 'LMENGE01', '321', '3', {}], ['blocked', 'LMENGE04', '350', '3', {}], ['scrap', 'LMENGE02', '553', '3', { kostl: p.kostl }], ['back', 'LMENGE07', '122', '', {}]]) {
    const n = r3(p.post?.[k] || 0); if (!n) continue; if (n > left) ctx.error('QV', '111', `Lot ${q.PRUEFLOS}: only ${left} ${q.MENGENEINH} left to post`); left = r3(left - n);
    if (k === 'back') { const po = db.one('EKPO', { EBELN: q.EBELN, EBELP: q.EBELP }); goodsMovement(ctx, { bwart, xblnr: p.xblnr, items: [{ ebeln: q.EBELN, ebelp: q.EBELP, menge: n, meins: po.LMEIN, lgort: q.LAGORTVORG, charg: q.CHARG, insmk: 'X', lfbnr: q.MBLNR, lfgja: q.MJAHR, lfpos: q.ZEILE, grund: '0002' }] }); continue; } // the follower above takes it off the lot
    const d = goodsMovement(ctx, { bwart, items: [{ ...same, menge: n, ...more }] }); link(ctx, q.PRUEFLOS, typ, d.mblnr, d.mjahr, d.lines[0][0]); const now = db.one('QALS', { PRUEFLOS: q.PRUEFLOS }); db.update('QALS', { PRUEFLOS: q.PRUEFLOS }, { [field]: r3(now[field] + n), LMENGEZUB: r3(now.LMENGEZUB - n) });
  }
  if (left <= 0) set.STAT34 = 'X'; db.update('QALS', { PRUEFLOS: q.PRUEFLOS }, { ...set, AENDERER: ctx.user, AENDERDAT: ctx.date, AENDERZEIT: ctx.time }); return { prueflos: q.PRUEFLOS, left };
}
export default { QE51N, QA11 };
