// Checks of the books of this area, and what the intelligence layer has to find in it (KINDS.md)
import { addDays, daysBetween, r3, sum } from '../../core/util.js';
import { moreTcodes, roles } from './people.js';
const STUCK = 14, PERIODS = { A004: 'KSCHL VKORG VTWEG MATNR', A005: 'KSCHL VKORG VTWEG KUNNR MATNR', A007: 'KSCHL VKORG VTWEG SPART KUNNR', A017: 'KSCHL LIFNR MATNR EKORG WERKS ESOKZ', A304: 'KSCHL VKORG VTWEG MATNR KFRST', A305: 'KSCHL VKORG VTWEG KUNNR MATNR KFRST' };

export function reconcile(db) {
  const out = [], q = (s, ...a) => db.query(s, ...a), wrong = (check, sql) => { for (const x of q(sql)) out.push({ check, ...x }); };
  // A parked bill: one parked document in accounting with its lines, nothing in the ledger and nothing billed on the order. A posted or deleted one has nothing parked left.
  if (db.count('RBKP')) {
    wrong('PARKED_BILL_WITHOUT_DOCUMENT', `SELECT r."BELNR"||r."GJAHR" key,1 expected,COUNT(v."BELNR") actual FROM "RBKP" r LEFT JOIN "BKPF" b ON b."MANDT"=r."MANDT" AND b."AWTYP"='RMRP' AND b."AWKEY"=r."BELNR"||r."GJAHR" AND b."BSTAT"='V' LEFT JOIN "VBKPF" v ON v."MANDT"=b."MANDT" AND v."AUSBK"=b."BUKRS" AND v."BELNR"=b."BELNR" AND v."GJAHR"=b."GJAHR" WHERE r."RBSTAT"='A' GROUP BY 1 HAVING COUNT(v."BELNR")<>1`);
    wrong('PARKED_BILL_ON_ORDER', `SELECT e."EBELN"||'/'||e."EBELP"||'/'||e."BELNR" key,'A' expected,COALESCE(r."RBSTAT",'none') actual FROM "EKBE" e LEFT JOIN "RBKP" r ON r."MANDT"=e."MANDT" AND r."BELNR"=e."BELNR" AND r."GJAHR"=e."GJAHR" WHERE e."VGABE"='P' AND COALESCE(r."RBSTAT",'')<>'A'`);
    wrong('PARKED_BILL_ALSO_POSTED', `SELECT r."BELNR"||r."GJAHR" key,0 expected,COUNT(*) actual FROM "RBKP" r JOIN "EKBE" e ON e."MANDT"=r."MANDT" AND e."BELNR"=r."BELNR" AND e."GJAHR"=r."GJAHR" AND e."VGABE" IN ('2','3') WHERE r."RBSTAT" IN ('A','2') GROUP BY 1`);
  }
  // What an open failed movement asks for is still open in the order, and the confirmation points to it
  wrong('FAILED_MOVEMENT_WITHOUT_CONFIRMATION', `SELECT w."WEBLNR"||'/'||w."WEBLPOS" key,1 expected,0 actual FROM "AFFW" w WHERE NOT EXISTS (SELECT 1 FROM "AFRU" a WHERE a."MANDT"=w."MANDT" AND a."WEBLNR"=w."WEBLNR" AND a."STOKZ"='')`);
  // Issues with a reservation made by hand
  wrong('RESERVATION_BY_HAND', `SELECT b."RSNUM"||'/'||b."RSPOS" key,ROUND(COALESCE((SELECT SUM(CASE s."SHKZG" WHEN 'H' THEN s."MENGE" ELSE -s."MENGE" END) FROM "MSEG" s WHERE s."MANDT"=b."MANDT" AND s."RSNUM"=b."RSNUM" AND s."RSPOS"=b."RSPOS"),0),3) expected,b."ENMNG" actual FROM "RESB" b JOIN "RKPF" k ON k."MANDT"=b."MANDT" AND k."RSNUM"=b."RSNUM" WHERE b."BDART"='MR' AND ABS(b."ENMNG"-COALESCE((SELECT SUM(CASE s."SHKZG" WHEN 'H' THEN s."MENGE" ELSE -s."MENGE" END) FROM "MSEG" s WHERE s."MANDT"=b."MANDT" AND s."RSNUM"=b."RSNUM" AND s."RSPOS"=b."RSPOS"),0))>0.0005`);
  // One price at a time: the periods of a condition don't overlap, and each has its record
  for (const [t, keys] of Object.entries(PERIODS)) { if (!db.count(t)) continue; let was = null; const k = keys.split(' ').filter(f => db.table(t).byName[f]).map(f => `"${f}"`); for (const x of q(`SELECT ${k.join("||'/'||")} key,"DATAB" a,"DATBI" b,"KNUMH" n,EXISTS (SELECT 1 FROM "KONP" p WHERE p."MANDT"=x."MANDT" AND p."KNUMH"=x."KNUMH") has FROM "${t}" x ORDER BY 1,2`)) { if (!x.has) out.push({ check: 'PRICE_WITHOUT_RECORD', key: t + '/' + x.n, expected: 1, actual: 0 }); if (was?.key === x.key && x.a <= was.b) out.push({ check: 'PRICE_PERIODS_OVERLAP', key: t + '/' + x.key, expected: '>' + was.b, actual: x.a }); was = x; } }
  return out;
}

export function verify(sys, c, assert) {
  if (process.env.ECC_OFFICE_HISTORY === 'off' || process.env.ECC_EDGES) return; const { db } = sys, first = c.start, days = daysBetween(c.start, sys.now || c.end); if (days < 50) return;
  // A new material was made by several people, a new supplier by one or two
  const made = db.query(`SELECT "OBJECTID" m,COUNT(DISTINCT "USERNAME") n,COUNT(DISTINCT "UDATE") d FROM "CDHDR" WHERE "MANDANT"='800' AND "OBJECTCLAS"='MATERIAL' AND "TCODE"='MM01' AND "UDATE">=? AND "OBJECTID" IN (SELECT "MATNR" FROM "MARA" WHERE "ERSDA">=? AND "ERSDA"<=? AND "PSTAT" LIKE '%B%' AND "PSTAT" LIKE 'K%') GROUP BY 1 HAVING COUNT(*)>=4`, first, first, addDays(first, days - 15)); if (made.length) assert.ok(sum(made, x => x.n) / made.length >= 2.5, 'several people make one material');
}

export function derive(sys, c) {
  const { db } = sys, T = sys.truth, end = sys.now && sys.now < c.end ? sys.now : c.end;
  for (const x of db.query(`SELECT w."WEBLNR" n,w."WEBLPOS" p,w."AUFNR" o,w."MATNR" m,w."ERFMG" q,w."ERFME" u,w."ERSDA" d FROM "AFFW" w WHERE w."MANDT"='800' ORDER BY 1,2`)) { const old = x.d <= addDays(end, -STUCK);
    if (old) T.push({ kind: 'GOODS_MOVEMENT_STUCK', sub: 'transactions', key: `${x.n}/${x.p}`, objects: [x.o, x.m], fact: `Order ${x.o} was confirmed on ${x.d}, but ${r3(x.q)} ${x.u} of ${x.m} were never issued`, expected: { quantity: x.q, do: 'post or delete it in COGI' }, note: 'AFFW' }); }
  // Transactions in the roles that nobody used. setup/users.js knows only its own.
  const ran = new Set([...sys.usage.keys()].map(k => k.split('|')).filter(k => k[0] === 'T').map(k => k[2] + '|' + k[1])), members = Map.groupBy(db.select('AGR_USERS', {}, { fields: ['AGR_NAME', 'UNAME'] }), x => x.AGR_NAME), used = (role, t) => (members.get(role) || []).some(m => ran.has(m.UNAME + '|' + t)), known = new Set();
  const mine = [...Object.entries(moreTcodes).flatMap(([n, l]) => l.split(' ').map(t => [n, t])), ...Object.entries(roles).flatMap(([n, x]) => `${x.run} ${x.show} ${x.idle}`.split(' ').map(t => [n, t]))];
  for (let i = T.length - 1; i >= 0; i--) if (T[i].kind === 'ROLE_UNUSED_TCODE') { const [role, t] = T[i].key.split('/'); if (used(role, t)) T.splice(i, 1); else known.add(T[i].key); }
  for (const [role, t] of mine) { const key = `${role}/${t}`; if (known.has(key) || !db.count('AGR_1251', { AGR_NAME: role, OBJECT: 'S_TCODE', LOW: t }) || used(role, t)) continue; known.add(key); T.push({ kind: 'ROLE_UNUSED_TCODE', sub: 'access', key, objects: [role, t], fact: `Role ${role} contains ${t}, which nobody with this role ran in the two years`, expected: 'remove', note: 'AGR_1251 S_TCODE' }); }
}
