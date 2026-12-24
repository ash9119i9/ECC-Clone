// Fields that SAP offers and doesn't ask for. Every real company fills some of them, unevenly. What a posting sets by itself is in modules/habits.js; here is what people write into the master data.
import { addDays } from '../../core/util.js';
import { put } from '../kit.js';
import { customizing } from './settings.js';
import { assets, master } from './master.js';
import { handlers, history } from './history.js';

// What waits for the legacy area, which adds the own fields and the drawings.
// Drawings: the material gets its document from the legacy area. Page format, sheets and the CAD mark are typed in by the design office.
// Small suppliers: the size a vendor has declared (own field LFA1-ZZMSME, filled by the legacy area) is also in the field that SAP has for it, LFB1-MINDK (T059M), for some with the date of the certificate.
const CODE = { IN: '91', DE: '49', US: '1' }; // country codes of telephone numbers
function after(sys, c) {
  const { db } = sys;
  for (const x of db.select('MARA', {}, { order: 'MATNR', fields: ['MATNR', 'ZEINR', 'BRGEW', 'ERSDA'] })) { if (!x.ZEINR) continue; const r = sys.rng.fork('habits/drawing/' + x.MATNR), set = { ...(r.chance(0.6) && { ZEIFO: x.BRGEW > 50 ? 'A1' : x.BRGEW > 5 ? 'A3' : 'A4' }), ...(r.chance(0.4) && { BLATT: '001', BLANZ: r.weighted([['001', 7], ['002', 2], ['003', 1], ['005', 1]]) }), ...(x.ERSDA > '20170101' && r.chance(0.6) && { CADKZ: 'X' }) }; if (Object.keys(set).length) db.update('MARA', { MATNR: x.MATNR }, set); }
  // The fax numbers of the address have a record of their own (ADR3), written by the edges area for the addresses it fills
  for (const [t, k] of [['LFA1', 'LIFNR'], ['KNA1', 'KUNNR']]) for (const x of db.query(`SELECT a."ADRNR" n,a."TELFX" f,a."LAND1" l FROM "${t}" a WHERE a."MANDT"=? AND a."TELFX"<>'' AND a."ADRNR"<>'' ORDER BY a."${k}"`, db.mandt)) if (db.count('ADR2', { ADDRNUMBER: x.n })) put(sys, 'ADR3', { ADDRNUMBER: x.n, DATE_FROM: '00010101', CONSNUMBER: '001', COUNTRY: x.l, FLGDEFAULT: 'X', HOME_FLAG: 'X', FAX_NUMBER: x.f, ...(CODE[x.l] && (n => ({ FAXNR_LONG: '+' + n, FAXNR_CALL: n }))(CODE[x.l] + x.f.replace(/\D/g, '').replace(/^0+/, ''))) });
  // Volume and EAN of a material come from the edges area after the history. Orders, deliveries and bills copy them from the master when they are made, so the documents get them here (modules and areas/sales do the same for materials that have them earlier).
  for (const [t, n] of [['EKPO', '1'], ['VBAP', '"KWMENG"*"UMVKZ"/MAX("UMVKN",1)'], ['LIPS', '"LGMNG"'], ['VBRP', '"FKLMG"']]) if (db.count(t)) db.sql.exec(`UPDATE "${t}" SET "EAN11"=m."EAN11","VOLUM"=ROUND(m."VOLUM"*${n.replace(/"([A-Z]+)"/g, `"${t}"."$1"`)},3),"VOLEH"=m."VOLEH" FROM "MARA" m WHERE m."MANDT"="${t}"."MANDT" AND m."MATNR"="${t}"."MATNR" AND "${t}"."MATNR"<>'' AND (m."EAN11"<>'' OR m."VOLUM">0)`);
  if (db.count('LIPS')) db.sql.exec(`UPDATE "LIKP" SET "VOLUM"=s.v,"VOLEH"='M3' FROM (SELECT "MANDT" d,"VBELN" n,ROUND(SUM("VOLUM"),3) v FROM "LIPS" WHERE "VOLEH"='M3' GROUP BY 1,2) s WHERE s.d="LIKP"."MANDT" AND s.n="LIKP"."VBELN" AND s.v>0`);
  if (!db.table('LFA1').byName.ZZMSME) return; const SIZE = { M: '1', S: '2', N: '4' };
  for (const x of db.select('LFA1', { ZZMSME: Object.keys(SIZE) }, { order: 'LIFNR', fields: ['LIFNR', 'ZZMSME', 'ERDAT'] })) { const r = sys.rng.fork('habits/msme/' + x.LIFNR); if (!r.chance(0.7)) continue; db.update('LFB1', { LIFNR: x.LIFNR }, { MINDK: SIZE[x.ZZMSME], ...(x.ZZMSME !== 'N' && r.chance(0.6) && { CERDT: (d => d < x.ERDAT ? x.ERDAT : d)(addDays('20240331', -r.int(0, 1000))) }) }); }
}
const T = (text, pgm, dynpro) => ({ text, pgm, dynpro, obj: '', fields: [] });
export default {
  customizing, master, opening: assets, history, after, handlers,
  moreTcodes: { Z_MM_BUYER: 'ME91F' }, tcodes: { ME91F: T('Purchase Orders: Urging/Reminders', 'RM06ENMA', '1000') },
  tables: 'TVV1 TVV1T TVV2 TVV2T TVM1 TVM1T TWEW TWEWT T024L T024X T163L T163M T059M T059T T144 T144T T048K T048L T542A T542T T087 T087T T188 T001S'.split(' '),
};
