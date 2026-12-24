// Check tables behind the fields that people maintain in this area. A table is written in full here, because areas/edges/settings/standard.js only fills tables that are still empty.
import { lines, put } from '../kit.js';

// Table with its text table | key fields | text field | rows: key(s) = text
const TABLES = `TVV1|TVV1T|KVGR1|BEZEI|001=Key account;002=Regional account;003=Small customer
TVV2|TVV2T|KVGR2|BEZEI|001=Water supply;002=Process industry;003=Irrigation;004=Building services
TVM1|TVM1T|MVGR1|BEZEI|001=Standard range;002=Special range;003=Spare parts
TWEW|TWEWT|EXTWG|EWBEZ|40141600=Valves;40142300=Pipe fittings;31171500=Bearings;26101100=Electric motors;40151500=Pumps;31161500=Screws;15121500=Lubricants
T024L|T024X|LABOR|LBTXT|001=Design office pumps;002=Design office motors;003=Test laboratory
T163L|T163M|BSTAE|BSBEZ|0001=Confirmations;0004=Inbound delivery
T059M|T059T|MINDK|MTEXT|1=Micro enterprise;2=Small enterprise;3=Medium enterprise;4=Not registered as MSME
T144|T144T|BEHVO|BVTXT|01=Metal box;02=Wire mesh box;03=Drum;04=Closed container
T048K|T048L|XAUSZ|TEXT1|1=Weekly account statement;2=Monthly account statement
T542A|T542T|MOLGA,ANSVH|ATX|40,01=Permanent;40,02=Fixed term;40,03=Apprentice;01,01=Permanent;01,02=Fixed term
T087|T087T|ORDNR,ORD4X|ORDTX|1,NORD=Factory building north;1,SUED=Factory building south;2,KRAN=Lifting equipment, inspected`;
export const NAMES = Object.fromEntries(lines(TABLES).map(([t, , keys, , rows]) => [t, rows.split(';').map(x => x.split('=')[0])]));
export function customizing(sys) {
  for (const [t, text, keys, field, rows] of lines(TABLES)) for (const x of rows.split(';')) {
    const [k, name] = x.split('='), key = Object.fromEntries(keys.split(',').map((f, i) => [f, k.split(',')[i]])); put(sys, t, key); put(sys, text, { SPRAS: 'E', ...key, [field]: name });
  }
  for (const KONDA of ['01', '02']) put(sys, 'T188', { KONDA });
}

// Accounting clerks (T001S). Receivables use 01 to 03 (areas/sales/master.js), payables 11 to 13. The names come from the user master, so this runs after the users.
export const PAYABLES = { 1000: ['11', '12', '13'], 2000: ['11'], 3000: ['21'], 4000: ['11'], 5000: ['11'] };
export function clerks(sys) {
  const { db } = sys, U = sys.users, name = u => { const a = db.one('USR21', { BNAME: u }), p = a && db.one('ADRP', { PERSNUMBER: a.PERSNUMBER }); return p?.NAME_TEXT.slice(0, 30); }, ar = Object.entries(U.by).filter(([j]) => /^ar|receiv|credit/i.test(j)).flatMap(([, l]) => l), foreign = U.by.de_ap || U.by.de_head || [];
  const add = (bukrs, busab, list, i) => { const u = list[i % (list.length || 1)]; put(sys, 'T001S', { BUKRS: bukrs, BUSAB: busab, SNAME: u && name(u) || `Accounting clerk ${busab}`, USNAM: u }); };
  for (const [bukrs, list] of Object.entries(PAYABLES)) if (db.count('T001', { BUKRS: bukrs })) list.forEach((b, i) => add(bukrs, b, bukrs === '3000' ? foreign : U.ap, i + (bukrs === '1000' ? 0 : 3)));
  for (const t of ['KNB1', 'LFB1']) for (const x of db.query(`SELECT DISTINCT "BUKRS" b,"BUSAB" n FROM "${t}" WHERE "MANDT"=? AND "BUSAB"<>'' ORDER BY 1,2`, db.mandt)) add(x.b, x.n, x.b === '3000' ? foreign : ar, +x.n - 1);
}
