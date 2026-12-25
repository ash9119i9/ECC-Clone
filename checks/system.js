// Builds a whole system in memory and tests it: the books agree, SAP's rules held, the answer key is right, and nothing gives the answers away.
import strict from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { build } from '../build.js';
import { reconcile } from '../modules/reports.js';
import { measure } from './measure.js';
import { AREAS, ORDER } from '../areas/index.js';
import { TOPICS } from '../areas/chains/index.js';
import { exists } from '../areas/chains/steps.js';
// Every failure is collected, so one run shows them all.
const wrong = [], soft = f => (...a) => { try { f(...a); } catch (e) { wrong.push(e.message.split('\n').slice(0, 40).join('\n').slice(0, 1500)); } }, assert = Object.assign(soft(strict), Object.fromEntries(['ok', 'equal', 'notEqual', 'deepEqual', 'match', 'doesNotMatch', 'throws'].map(k => [k, soft(strict[k])])));
const seed = process.argv[2] || 'ravi', { sys, c, summary, finish } = build(seed, { memory: true }), { db } = sys, one = (s, ...a) => db.query(s, ...a)[0];
// 1. The books, before the planned damage
assert.deepEqual(reconcile(db), [], 'the books must agree');
for (const a of AREAS) a.verify?.(sys, c, assert);
// 2. SAP's rules hold in the result
assert.equal(one(`SELECT COUNT(*) n FROM "EKBE" h JOIN "EKKO" k ON k."EBELN"=h."EBELN" WHERE k."FRGKE"='B' AND h."VGABE"='1' AND NOT EXISTS (SELECT 1 FROM "CDPOS" p WHERE p."OBJECTCLAS"='EINKBELEG' AND p."OBJECTID"=k."EBELN" AND p."FNAME"='FRGKE')`).n, 0, 'no receipt on an order that was never released');
assert.equal(one(`SELECT COUNT(*) n FROM "MBEW" b WHERE b."LBKUM"<0 AND NOT EXISTS (SELECT 1 FROM "MARC" m JOIN "T001K" k ON k."BWKEY"=m."WERKS" WHERE m."MATNR"=b."MATNR" AND m."WERKS"=b."BWKEY" AND m."XMCNG"='X' AND k."XBKNG"='X')`).n, 0, 'no negative stock without permission');
// ROUND: SQLite adds 0.1 + 0.2 as every computer does
assert.equal(one(`SELECT COUNT(*) n FROM (SELECT 1 FROM "BSEG" WHERE "BUKRS"||"BELNR"||"GJAHR" NOT IN (SELECT "BUKRS"||"BELNR"||"GJAHR" FROM "BKPF" WHERE "BSTAT"='S') GROUP BY "BUKRS","BELNR","GJAHR" HAVING ABS(ROUND(SUM(CASE "SHKZG" WHEN 'S' THEN "DMBTR" ELSE -"DMBTR" END),2))>0)`).n, 0, 'every document balances');
// Points an SAP expert would notice at once (REALISM.md)
assert.equal(one(`SELECT COUNT(*) n FROM "MKPF" WHERE "MJAHR"<>substr("BUDAT",1,4)`).n, 0, 'material documents use the calendar year');
assert.equal(one(`SELECT COUNT(*) n FROM "MSEG" s JOIN "MKPF" a ON a."MBLNR"=s."MBLNR" AND a."MJAHR"=s."MJAHR" JOIN "MKPF" b ON b."MBLNR"=s."SMBLN" AND b."MJAHR"=s."SJAHR" WHERE a."CPUDT"||a."CPUTM"<b."CPUDT"||b."CPUTM"`).n, 0, 'nothing is cancelled before it exists');
assert.equal(one(`SELECT COUNT(*) n FROM "RBKP" a JOIN "RBKP" b ON b."BELNR"=a."STBLG" AND b."GJAHR"=a."STJAH" WHERE a."IVTYP"='5' AND a."CPUDT"||a."CPUTM"<b."CPUDT"||b."CPUTM"`).n, 0, 'no invoice is cancelled before it exists');
assert.ok(one(`SELECT AVG("CPUDT"<>"BUDAT") x FROM "BKPF"`).x > 0.01, 'some documents are entered later than their posting date');
for (const t of ['MKOL', 'MSLB']) assert.equal(one(`SELECT COUNT(*) n FROM "${t}" WHERE "${t === 'MKOL' ? 'SLABS' : 'LBLAB'}"<0`).n, 0, `no negative stock in ${t}`);
assert.equal(one(`SELECT COUNT(*) n FROM "MSLB" b WHERE ABS(b."LBLAB"-(SELECT COALESCE(SUM(CASE "SHKZG" WHEN 'S' THEN "MENGE" ELSE -"MENGE" END),0) FROM "MSEG" s WHERE s."SOBKZ"='O' AND s."MATNR"=b."MATNR" AND s."WERKS"=b."WERKS" AND s."LIFNR"=b."LIFNR" AND s."CHARG"=b."CHARG"))>0.0005`).n, 0, 'stock at subcontractors agrees with the material documents');
const kon = one(`SELECT COALESCE(ROUND(SUM(CASE "SHKZG" WHEN 'H' THEN "DMBTR" ELSE -"DMBTR" END),2),0) v FROM "BSEG" WHERE "HKONT" IN (SELECT "KONTS" FROM "T030" WHERE "KTOSL"='KON')`).v, waiting = one(`SELECT COALESCE(ROUND(SUM(CASE "SHKZG" WHEN 'H' THEN "WRBTR" ELSE -"WRBTR" END),2),0) v FROM "RKWA" WHERE "STATUS"='00'`).v; assert.equal(kon, waiting, 'what we owe for consignment agrees with the open withdrawals');
const used = db.query(`SELECT DISTINCT "BWART"||"SOBKZ" b FROM "MSEG"`).map(x => x.b); for (const b of ['101', '101K', '102', '122', '201', '201K', '311', '541', '543O', '551', '561', '701', '702']) assert.ok(used.includes(b), `movement ${b} never happens`);
// The bank account starts with the balance of 30 November 2024: its documents are archived, the ledger still knows it. The bank tolerates a small overdraft for a few days, but no more.
const bank = db.query(`SELECT "BUKRS" b, SUM("HSLVT"+${['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'].map(m => `"HSL${m}"`).join('+')}) v FROM "GLT0" g WHERE "RLDNR"='00' AND "RACCT"='0000113100' AND "RYEAR"=(SELECT MAX("RYEAR") FROM "GLT0" x WHERE x."BUKRS"=g."BUKRS" AND x."RACCT"=g."RACCT") GROUP BY 1`), moves = db.query(`SELECT s."BUKRS" b, k."BUDAT" d, SUM(CASE s."SHKZG" WHEN 'S' THEN s."DMBTR" ELSE -s."DMBTR" END) v FROM "BSEG" s JOIN "BKPF" k ON k."BUKRS"=s."BUKRS" AND k."BELNR"=s."BELNR" AND k."GJAHR"=s."GJAHR" WHERE s."HKONT"='0000113100' GROUP BY 1,2 ORDER BY 2`);
for (const { b, v } of bank) { const mine = moves.filter(x => x.b === b), low = []; let have = v - mine.reduce((a, x) => a + x.v, 0); for (const x of mine) { have += x.v; if (x.d >= c.start && have < 0) low.push([x.d, Math.round(have)]); } assert.ok(low.length <= 6 && low.every(x => x[1] > -2e6), `company code ${b} has no money left on ${low.length} days: ${JSON.stringify(low.slice(0, 8))}`); }
// 3. It behaves like the measured company
const items = db.count('EKPO'), like = measure(db, c.end); assert.ok(items > 5000, `only ${items} order lines`);
assert.deepEqual(like.filter(m => !m.ok), [], 'too far from the measured company');
const steps = Object.values(summary.refused).reduce((a, b) => a + b, 0); assert.ok(steps < summary.steps * 0.03, `${steps} of ${summary.steps} steps refused: ${JSON.stringify(summary.refused)}`);
// 4. The answer key matches the data
const T = sys.truth, of = k => T.filter(t => t.kind === k); for (const k of ['DUP_VENDOR', 'PO_SPLIT', 'INVOICE_DUPLICATE', 'IDOC_DUPLICATE', 'PO_OPEN_PARTIAL', 'GRIR_OLD', 'PRICE_AFTER_GR', 'PROG_BREAKS_S4', 'PROG_UNUSED', 'SOD_CONFLICT', 'RULE_VALUE', 'USER_INACTIVE']) assert.ok(of(k).length, `nothing planted for ${k}`);
assert.deepEqual([...Map.groupBy(T, t => t.kind + ' ' + t.key)].filter(x => x[1].length > 1), [], 'no answer twice');
const kinds = [new URL('../truth/KINDS.md', import.meta.url), ...ORDER.map(a => new URL(`../areas/${a}/KINDS.md`, import.meta.url))].filter(f => existsSync(f)).map(f => readFileSync(f, 'utf8')).join('\n'); for (const t of T) assert.ok(kinds.includes(`| ${t.kind.replace('_DECOY', '')} |`), `${t.kind} is not defined in KINDS.md`);
const rules = kinds.match(/Rule name: ([A-Z_, ]+)/)[1].split(', ').map(x => x.trim()); assert.deepEqual(of('RULE_VALUE').map(t => t.key).sort(), rules.sort(), 'KINDS.md must name the rules');
for (const t of of('PO_SPLIT')) { const l = one(`SELECT "ATFLV" v FROM "AUSP" WHERE "OBJEK"='01S1'`).v; for (const p of t.key.split('+')) assert.ok(one(`SELECT SUM("NETWR") v FROM "EKPO" WHERE "EBELN"=?`, p).v <= l, `${p} is above the limit`); }
for (const t of of('VENDOR_UNUSED')) assert.equal(db.count('EKKO', { LIFNR: t.key }) + db.count('BSIK', { LIFNR: t.key }) + db.count('BSAK', { LIFNR: t.key }), 0);
for (const t of of('USER_INACTIVE')) assert.ok(![...sys.usage.keys()].some(k => k.split('|')[2] === t.key), `${t.key} did work`);
for (const t of of('PROG_UNUSED')) assert.ok(![...sys.usage.keys()].some(k => k.split('|')[1] === t.key), `${t.key} was used`);
// Problems that cross areas: enough of each kind, look-alikes, and every step of a chain is in the database
for (const t of TOPICS) for (const k of t.kinds || []) { assert.ok(of(k).length >= 3, `${k}: only ${of(k).length} answers`); assert.ok(of(k + '_DECOY').length || t.noLookAlike?.includes(k), `${k} has no look-alike`); }
for (const t of T.filter(t => t.chain)) { assert.ok(t.chain.length >= 3 && t.chain.length <= 40, `${t.kind} ${t.key}: ${t.chain.length} steps`); const gone = t.chain.filter(s => !exists(db, s)); assert.deepEqual(gone, [], `${t.kind} ${t.key}: steps that do not exist`); }
// 5. Nothing gives the answers away
const words = /planted|decoy|duplicate vendor|ground.?truth|simulat|answer key/i;
for (const t of Object.values(db.sql.prepare(`SELECT name FROM sqlite_master WHERE type='table'`).all())) { if (/^(DD0|DDFTX$)/.test(t.name)) continue; /* SAP's own names of fields: T156W-XBSIM is "Value simulation" */ const text = db.table(t.name).fields.filter(f => !f.num && f.len >= 12).map(f => f.name); if (!text.length) continue; const hit = db.query(`SELECT * FROM "${t.name}" WHERE ${['planted', 'decoy', 'ground truth', 'simulat', 'answer key'].map(w => text.map(f => `"${f}" LIKE '%${w}%'`).join(' OR ')).join(' OR ')} LIMIT 1`)[0]; assert.ok(!hit, `${t.name} gives a hint: ${JSON.stringify(hit)}`); }
for (const [n, s] of sys.sources) assert.ok(!words.test(s), `${n} gives a hint`);
// 6. The planned damage is exactly what the control reports find
finish(); const bad = reconcile(db); assert.equal(bad.length > 0, true); assert.ok(bad.length <= of('LEDGER_MISMATCH').length * 5 /* line items twice, balance of the month, carry-forward, profit centres */ + of('QUANT_MISMATCH').length, `${bad.length} mismatches for ${of('LEDGER_MISMATCH').length} planted`);
if (process.env.KEEP) { db.sql.exec(`VACUUM INTO '${process.env.KEEP}'`); console.log('refused', JSON.stringify(summary.refused)); } // keeps the finished system for a closer look
console.log(`${c.name}: ${items} order lines, ${T.length} hidden items\n` + like.map(m => `  ${m.name}: ${(m.got * 100).toFixed(1)}%, real company ${(m.want * 100).toFixed(1)}%`).join('\n'));
if (wrong.length) { console.log(`\n${wrong.length} FAILED\n` + wrong.map(w => '- ' + w).join('\n')); process.exit(1); }
