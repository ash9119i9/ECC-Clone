// Self-check of the setup: node setup/check.js
import { createHash } from 'node:crypto';
import { Ecc } from '../core/system.js';
import { tables } from '../core/dictionary.js';
import { ACC, company } from './company.js';
import { customizing } from './customizing.js';
import { gstCheck, master } from './master.js';
import { PAY_TCODES, PO_TCODES, RELEASE_TCODES, VENDOR_TCODES, users } from './users.js';

let failed = 0; const ok = (seed, what, cond, more = '') => { if (!cond) { failed++; console.log(`FAIL ${seed}: ${what} ${more}`); } };
export function build(seed) { const sys = new Ecc(':memory:', { create: true, seed, truth: [] }), c = company(seed); customizing(sys, c); master(sys, c); users(sys, c); return { sys, c }; }
const dump = sys => createHash('sha1').update(JSON.stringify([Object.keys(tables).map(t => sys.db.query(`SELECT * FROM "${t}"`)), sys.truth, sys.master, sys.users])).digest('hex');

for (const seed of process.argv[2] ? process.argv.slice(2) : ['ravi', 'a', 'b', 'c', 'd', 'e', 'f']) {
  const t0 = performance.now(), { sys, c } = build(seed), ms = Math.round(performance.now() - t0), { db } = sys, q = (s, ...a) => db.query(s, ...a), none = (what, sql, ...a) => { const x = q(sql, ...a); ok(seed, what, !x.length, JSON.stringify(x.slice(0, 3))); };
  const second = build(seed); ok(seed, 'same seed, same database', dump(sys) === dump(second.sys)); second.sys.close();
  ok(seed, `setup took ${ms} ms`, ms < 3000);
  none('vendor reconciliation account', `SELECT LIFNR FROM LFB1 b WHERE NOT EXISTS (SELECT 1 FROM SKB1 s WHERE s.BUKRS=b.BUKRS AND s.SAKNR=b.AKONT AND s.MITKZ='K')`);
  for (const t of ['T030', 'T030K']) for (const f of ['KONTS', 'KONTH']) none(`${t} accounts`, `SELECT * FROM ${t} t WHERE (SELECT COUNT(*) FROM SKB1 s WHERE s.SAKNR=t.${f})<2`);
  none('valuation class', `SELECT MATNR FROM MBEW WHERE BKLAS NOT IN (SELECT BKLAS FROM T025)`); none('stock account', `SELECT MATNR FROM MBEW m WHERE NOT EXISTS (SELECT 1 FROM T030 t WHERE t.KTOSL='BSX' AND t.BKLAS=m.BKLAS)`);
  none('role users', `SELECT * FROM AGR_USERS WHERE UNAME NOT IN (SELECT BNAME FROM USR02)`); none('role names', `SELECT * FROM AGR_USERS WHERE AGR_NAME NOT IN (SELECT AGR_NAME FROM AGR_DEFINE)`);
  none('role transactions', `SELECT * FROM AGR_TCODES WHERE TCODE NOT IN (SELECT TCODE FROM TSTC)`); none('authorization objects', `SELECT DISTINCT OBJECT FROM AGR_1251 WHERE OBJECT NOT IN (SELECT OBJCT FROM TOBJ)`);
  none('payment terms', `SELECT LIFNR FROM LFB1 WHERE ZTERM NOT IN (SELECT ZTERM FROM T052)`); none('vendor banks', `SELECT * FROM LFBK k WHERE NOT EXISTS (SELECT 1 FROM BNKA b WHERE b.BANKS=k.BANKS AND b.BANKL=k.BANKL)`);
  none('account groups', `SELECT LIFNR FROM LFA1 WHERE KTOKK NOT IN (SELECT KTOKK FROM T077K)`); none('material groups', `SELECT MATNR FROM MARA WHERE MATKL NOT IN (SELECT MATKL FROM T023)`); none('units', `SELECT MATNR FROM MARA WHERE MEINS NOT IN (SELECT MSEHI FROM T006) OR (GEWEI<>'' AND GEWEI NOT IN (SELECT MSEHI FROM T006))`);
  none('storage locations', `SELECT * FROM MARD d WHERE NOT EXISTS (SELECT 1 FROM T001L l WHERE l.WERKS=d.WERKS AND l.LGORT=d.LGORT)`); none('info record vendor in company', `SELECT * FROM EINE e JOIN EINA a USING (INFNR) JOIN T001K k ON k.BWKEY=e.WERKS WHERE NOT EXISTS (SELECT 1 FROM LFB1 b WHERE b.LIFNR=a.LIFNR AND b.BUKRS=k.BUKRS)`);
  none('info record material in plant', `SELECT * FROM EINE e JOIN EINA a USING (INFNR) WHERE NOT EXISTS (SELECT 1 FROM MARC m WHERE m.MATNR=a.MATNR AND m.WERKS=e.WERKS)`); none('info record price', `SELECT * FROM EINE WHERE NETPR<=0`); none('tax codes', `SELECT * FROM EINE WHERE MWSKZ<>'' AND MWSKZ NOT IN (SELECT MWSKZ FROM T007A)`);
  none('info record without purchasing data', `SELECT * FROM EINA a WHERE NOT EXISTS (SELECT 1 FROM LFM1 m WHERE m.LIFNR=a.LIFNR)`);
  for (const [t, f] of [['LFA1', 'ERNAM'], ['MARA', 'ERNAM'], ['EINE', 'ERNAM'], ['SKA1', 'ERNAM'], ['CDHDR', 'USERNAME'], ['AGR_DEFINE', 'CREATE_USR']]) none(`${t} creators`, `SELECT DISTINCT ${f} FROM ${t} WHERE ${f} NOT IN (SELECT BNAME FROM USR02)`);
  none('creators existed', `SELECT LIFNR, ERNAM, a.ERDAT FROM LFA1 a JOIN USR02 u ON u.BNAME=a.ERNAM WHERE a.ERDAT>='20140401' AND (a.ERDAT<u.ERDAT OR a.ERDAT>u.TRDAT)`);
  none('cost element accounts', `SELECT * FROM CSKB WHERE KSTAR NOT IN (SELECT SAKNR FROM SKA1)`);
  for (const [k, v] of Object.entries(ACC)) ok(seed, `account ${k}`, db.count('SKB1', { SAKNR: v }) === 2);

  const need = [['EINKBELEG', '', '45'], ['EINKBELEG', '', '46'], ['EINKBELEG', '', '47'], ['BANF', '', '01'], ['AENDBELEG', '', '01'], ['KREDITOR', '', '01'], ['LEISTUNG', '', '01'], ['SERVICE', '', '01'], ['EDIDOC', '', '01'], ['RK_BELEG', '1000', '01']].map(x => [...x, '0000']);
  for (let y = 2023; y <= 2027; y++) { need.push(['MATBELEG', '', '02', `${y}`], ['MATBELEG', '', '03', `${y}`], ['RE_BELEG', '', '01', `${y}`]); for (const b of ['1000', '2000']) for (const n of ['01', '17', '19', '20', '50', '49', '51']) need.push(['RF_BELEG', b, n, `${y}`]); }
  for (const [OBJECT, SUBOBJECT, NRRANGENR, TOYEAR] of need) ok(seed, 'number range', db.count('NRIV', { OBJECT, SUBOBJECT, NRRANGENR, TOYEAR }) === 1, [OBJECT, SUBOBJECT, NRRANGENR, TOYEAR].join('/'));
  none('number level inside its range', `SELECT OBJECT, NRRANGENR, TOYEAR, NRLEVEL FROM NRIV WHERE EXTERNIND='' AND CAST(NRLEVEL AS INTEGER)>0 AND (CAST(NRLEVEL AS INTEGER)<CAST(FROMNUMBER AS INTEGER) OR CAST(NRLEVEL AS INTEGER)>CAST(TONUMBER AS INTEGER))`);
  none('document types have a range', `SELECT BLART FROM T003 WHERE NUMKR NOT IN (SELECT NRRANGENR FROM NRIV WHERE OBJECT='RF_BELEG')`);
  for (const b of 'SA KR KZ ZP KG RE WE WA WL AB KA'.split(' ')) ok(seed, `document type ${b}`, db.count('T003', { BLART: b }) === 1);
  for (const b of '101 102 122 161 201 202 261 262 561 551 311 411 541 701 702'.split(' ')) ok(seed, `movement type ${b}`, db.count('T156', { BWART: b }) === 1);

  const m = sys.master, u = sys.users, can = (list, tcodes) => [list].flat(2).forEach(x => tcodes.split(' ').forEach(t => ok(seed, `${x} may run ${t}`, x && sys.allowed(x, t))));
  can(u.buyers, 'ME21N ME22N ME12 ME23N'); can(u.requesters, 'ME51N ML81N'); can([Object.values(u.plantHead), u.financeDirector], 'ME29N'); can(Object.values(u.warehouse), 'MIGO ML81N'); can(u.ap, 'MIRO MR8M MRBR FB60 F-53 F110 FBL1N'); can(u.controller, 'FB50 FB08 OB52 MR11 F.13 MMPV'); can(u.wms, 'MIGO'); can(u.masterData, 'FK01 FK02 FK05 MM02'); can(u.batch, 'F110 MRBR');
  // Conflicts seen from the tables alone must be exactly those recorded.
  const conflicts = q('SELECT BNAME FROM USR02').map(x => x.BNAME).filter(x => { const a = l => l.some(t => sys.allowed(x, t)); return a(VENDOR_TCODES) && a(PAY_TCODES) || a(PO_TCODES) && a(RELEASE_TCODES); }), T = k => sys.truth.filter(t => t.kind === k);
  ok(seed, 'conflicts', conflicts.toSorted().join() === T('SOD_CONFLICT').map(t => t.key).toSorted().join(), conflicts.join());
  const planted = T('SOD_CONFLICT').length - 1; ok(seed, 'number of conflicts', planted >= 2 && planted <= 4, planted);
  // Same tax number or same bank account means a recorded pair, and the look-alikes share neither.
  const pair = (a, b) => [a, b].toSorted().join('+'), dup = new Set(T('DUP_VENDOR').map(t => t.key)), shared = [...q(`SELECT a.LIFNR x, b.LIFNR y FROM LFA1 a JOIN LFA1 b ON a.STCD3=b.STCD3 AND a.STCD3<>'' AND a.LIFNR<b.LIFNR`), ...q(`SELECT a.LIFNR x, b.LIFNR y FROM LFBK a JOIN LFBK b ON a.BANKN=b.BANKN AND a.BANKL=b.BANKL AND a.LIFNR<b.LIFNR`)].map(p => pair(p.x, p.y));
  for (const p of shared) ok(seed, 'shared tax number or bank account not recorded', dup.has(p), p); for (const t of T('DUP_VENDOR_DECOY')) ok(seed, 'decoy shares nothing', !shared.includes(t.key), t.key);
  ok(seed, 'number of pairs', dup.size >= 4 && dup.size <= 9, dup.size); const nums = [...dup].map(k => k.split('+').map(Number)); ok(seed, 'pairs are not numbered in a row', nums.every(([a, b]) => b - a > 1));
  for (const { STCD3: g } of q(`SELECT STCD3 FROM LFA1 WHERE STCD3<>''`)) ok(seed, 'GSTIN shape and wrong check digit', /^\d{2}[A-Z]{5}\d{4}[A-Z]1Z[0-9A-Z]$/.test(g) && gstCheck(g.slice(0, 14)) !== g[14], g);
  const avoid = new Set(m.vendors.filter(v => v.avoid).map(v => v.lifnr)), offered = new Set([...m.sources, ...m.services].map(x => x.lifnr));
  ok(seed, 'avoided vendors have no source', ![...avoid].some(x => offered.has(x))); for (const v of m.vendors) if (!v.avoid) ok(seed, 'used vendor has something to sell', offered.has(v.lifnr), v.name);
  for (const s of m.services) ok(seed, 'service vendor and company', db.count('LFB1', { LIFNR: s.lifnr, BUKRS: s.bukrs }) === 1 && db.one('CSKS', { KOSTL: s.kostl }).BUKRS === s.bukrs && (!s.po || db.count('LFM1', { LIFNR: s.lifnr }) === 1), s.txt);
  for (const z of ['Z015', 'Z030', 'Z045', 'Z060', 'Z210']) ok(seed, `term ${z} used`, m.vendors.some(v => !v.avoid && v.zterm === z));
  const allowedBad = new Set(T('MATERIAL_BAD_UNIT').map(t => t.key)); for (const x of q(`SELECT MATNR, GEWEI FROM MARA WHERE GEWEI<>'KG'`)) ok(seed, 'odd unit recorded', allowedBad.has(x.MATNR), x.MATNR);
  if (seed === 'ravi') { const id = n => q('SELECT LIFNR FROM LFA1 WHERE NAME1=?', n)[0]?.LIFNR; ok(seed, 'Mehta pair', dup.has(pair(id('Mehta Steel'), id('Mehta Steels Pvt Ltd')))); }
  const kinds = Object.entries(Object.groupBy(sys.truth, t => t.kind)).map(([k, v]) => `${k} ${v.length}`).join(', ');
  console.log(`${seed} ${c.name}: ${ms} ms, vendors ${m.vendors.length}, materials ${m.materials.length}, sources ${m.sources.length}, services ${m.services.length}, users ${db.count('USR02')}, roles ${db.count('AGR_DEFINE')}\n  ${kinds}`);
  sys.close();
}
console.log(failed ? `${failed} checks failed` : 'All setup checks passed'); process.exitCode = failed ? 1 : 0;
