// Business area (GSBER) and functional area (FKBER) of a posting line, and the segment where the classic ledger is used. Nothing is entered by hand: SAP derives them from what the line is about.
// Business area: the order, the cost centre (CSKS-GSBER), the asset (ANLZ-GSBER), or plant and division of the material (T134G). Lines of partners, bank and tax have none until the closing work spreads them.
// Functional area, only on profit and loss: the order, the cost centre (CSKS-FUNC_AREA), else the account (SKA1-FUNC_AREA). Segment: from the profit centre (CEPC-SEGMENT).
import { hooks, PARTNER } from './fi-post.js';
import { segmentOf } from './fi-ledger.js';

const memory = db => { let m = db.buffer.get('AREAS'); if (!m) db.buffer.set('AREAS', m = new Map()); return m; }; // kept with the table buffer, so a rollback empties it
const division = (db, matnr) => { const m = memory(db), k = 'M' + matnr; if (!m.has(k)) m.set(k, db.select('MARA', { MATNR: matnr }, { fields: ['SPART'], limit: 1 })[0]?.SPART || ''); return m.get(k); };
const accountArea = (db, ktopl, hkont) => { const m = memory(db), k = 'A' + ktopl + hkont; if (!m.has(k)) m.set(k, db.select('SKA1', { KTOPL: ktopl, SAKNR: hkont }, { fields: ['FUNC_AREA'], limit: 1 })[0]?.FUNC_AREA || ''); return m.get(k); };
const ofPlant = (db, matnr, werks) => { const rows = werks ? db.select('T134G', { WERKS: werks }) : []; if (!rows.length) return ''; const d = matnr ? division(db, matnr) : ''; return (rows.find(x => x.SPART === d) || rows.find(x => !x.SPART))?.GSBER || ''; };
export function businessArea(db, bukrs, l) {
  if (l.area) return l.area; if (l.anln1) return db.select('ANLZ', { BUKRS: bukrs, ANLN1: l.anln1, ANLN2: l.anln2 || '0000' }, { fields: ['GSBER'], order: 'BDATU DESC', limit: 1 })[0]?.GSBER || '';
  if (l.kostl) return ''; // the cost centre has none
  if (l.matnr && l.werks) return ofPlant(db, l.matnr, l.werks);
  if (l.VBEL2 && db.count('T134G', {})) { const o = db.select('VBAP', { VBELN: l.VBEL2, POSNR: l.POSN2 || 0 }, { limit: 1, fields: ['MATNR', 'WERKS'] })[0]; return o ? ofPlant(db, o.MATNR, o.WERKS) : ''; }
  return '';
}
hooks.before.push((ctx, { bukrs }, lines) => {
  const { db } = ctx, { KTOPL } = db.one('T001', { BUKRS: bukrs });
  for (const l of lines) {
    if (PARTNER[l.koart]) continue; l.GSBER ??= businessArea(db, bukrs, l) || undefined; if (l.prctr) l.SEGMENT ??= segmentOf(db, bukrs, l.prctr) || undefined;
    if (l.ska1.GVTYP && l.FKBER_LONG === undefined) { const f = l.func || accountArea(db, KTOPL, l.hkont); if (f) { l.FKBER_LONG = f; if (f.length <= 4) l.FKBER = f; } }
  }
});
