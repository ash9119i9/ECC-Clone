// Foreign trade data of exports: EIKP and EIPO for a delivery or an invoice that leaves the country.
import { put, range } from '../kit.js';

const OFFICE = { sea: 'INNSA1', air: 'INBOM4' }, REGION = { IN: '27' };
export function settings(sys) {
  for (const z of Object.values(OFFICE)) put(sys, 'T615', { LAND1: 'IN', ZOLLA: z }); put(sys, 'T616', { LAND1: 'IN', EXPRF: '10000' }); for (const v of ['1', '4']) put(sys, 'T618', { LAND1: 'IN', EXPVZ: v }); range(sys, 'EXPIMP', '01', '0000000001', '0999999999', { level: 5000 });
}
/* items: [{ posnr, matnr, werks, value, pstyv }]. Gives the number for LIKP-EXNUM or VBRK-EXNUM. */
export function exportData(ctx, { waers, sea = true, items }) {
  const { db } = ctx, exnum = ctx.number('EXPIMP', '01'); db.insert('EIKP', { EXNUM: exnum, ALAND: 'IN', EXPVZ: sea ? '1' : '4', ZOLLA: sea ? OFFICE.sea : OFFICE.air, ZOLLB: sea ? OFFICE.sea : OFFICE.air, IEVER: sea ? '1' : '4', GRWCU: waers, CONTA: sea ? '1' : '0', STGBE: 'IN', STABE: 'IN', LADEL: sea ? 'Nhava Sheva' : 'Mumbai Air Cargo' });
  for (const i of items) { const s = db.select('MARC', { MATNR: i.matnr, WERKS: i.werks }, { fields: ['STEUC'], limit: 1 })[0]?.STEUC; db.insert('EIPO', { EXNUM: exnum, EXPOS: i.posnr, STAWN: s, STEUC: s, EXPRF: '10000', EXART: '11', HERKL: 'IN', HERKR: REGION.IN, VERLD: 'IN', GRWRT: i.value, PSTYV: i.pstyv }); } return exnum;
}
