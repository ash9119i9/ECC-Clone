// Checks of the leftovers: node --no-warnings areas/legacy/check.js [seed]
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
process.env.ECC_AREAS = 'legacy';
const { build } = await import('../../build.js'), { text } = await import('./make-dictionary.js'), { custom } = await import('../../core/dictionary.js'), { default: area } = await import('./index.js'), { addDays } = await import('../../core/util.js');
const { createRfc } = await import('../../connector/rfc-server.js');
const seed = process.argv[2] || 'ravi', { sys, c } = build(seed, { memory: true, days: 40 }), { db } = sys, L = sys.legacy, T = sys.truth, q = (s, ...a) => db.query(s, ...a), of = k => T.filter(t => t.kind === k).map(t => t.key).sort(), list = x => JSON.stringify([...x]);
assert.equal(readFileSync(new URL('../../dictionary/custom.json', import.meta.url), 'utf8'), text(), 'run make-dictionary.js again');

// ---- the system fits together
assert.deepEqual(area.reconcile(db), []); area.verify(sys, c, assert);
const own = Object.keys(custom.tables), rows = own.filter(t => db.count(t)); assert.ok(own.length >= 60 && rows.length >= 45, `${rows.length} of ${own.length} own tables have rows`); assert.ok(rows.length < own.length, 'some are empty');
for (const t of own) assert.equal(db.count('DD02L', { TABNAME: t }), 1, `${t} in DD02L`);
for (const t of area.tables) assert.doesNotThrow(() => db.count(t), t);
const programs = q("SELECT COUNT(*) n FROM TADIR WHERE PGMID='R3TR' AND (OBJ_NAME LIKE 'Z%' OR OBJ_NAME LIKE 'Y%') AND OBJECT IN ('PROG','FUGR','CLAS')")[0].n; assert.ok(programs > 200, `${programs} programs`);
assert.ok(db.count('E070') > 2000); for (const [t, f] of [['EKKO', 'ZZ%'], ['LFA1', 'ZZ%']]) assert.ok(db.table(t).fields.some(x => x.name.startsWith('ZZ')), `${t} has fields of the company`);

// ---- the answers can be found in the data, and only those
const kinds = readFileSync(new URL('./KINDS.md', import.meta.url), 'utf8') + readFileSync(new URL('../../truth/KINDS.md', import.meta.url), 'utf8');
for (const t of T) assert.ok(kinds.includes(`| ${t.kind.replace('_DECOY', '')} |`), `${t.kind} is not defined`); assert.equal(new Set(T.map(t => t.kind + t.key)).size, T.length, 'no answer twice');
for (const [k] of [...kinds.split('## ')[0].matchAll(/^\| ([A-Z_]+) \|/gm)].map(m => [m[1]])) if (!['ADDON_BLOCKER', 'LEDGER_MISMATCH', 'PO_SPLIT', 'PRICE_AFTER_GR', 'PO_AFTER_INVOICE', 'INVOICE_DUPLICATE', 'IDOC_DUPLICATE', 'GRIR_OLD', 'PROG_YEAR_END', /* need more than 40 days: */ 'WORKFLOW_ERROR', 'WORKFLOW_NO_END', 'WORKITEM_LEAVER', 'WORKFLOW_RULE_OLD', 'TEXT_PARTIAL', 'DRAWING_NOT_RELEASED', 'CHANGE_POINTERS_UNREAD'].includes(k)) assert.ok(of(k).length, `no answer of kind ${k}`);
// The history here has only 40 days, so everybody's last logon looks old: who worked in them and has no later logon still works here.
const goneNow = new Set(L.left.map(x => x.id ?? x)); // those who left later in the two years
const busy = new Set([...sys.usage.keys()].map(k => k.split('|')[2])), away = q("SELECT BNAME b, TRDAT d, UFLAG<>0 OR GLTGB<? off FROM USR02 WHERE USTYP='A' AND (UFLAG<>0 OR GLTGB<? OR TRDAT<?)", c.end, c.end, addDays(c.end, -180)).filter(x => x.off || !busy.has(x.b) || goneNow.has(x.b) || x.d > addDays(c.start, 42)).map(x => x.b);
assert.deepEqual(q("SELECT DISTINCT JOBNAME j FROM TBTCS WHERE SDLUNAME IN (SELECT value FROM json_each(?))", list(away)).map(x => x.j).sort(), of('JOB_OF_LEAVER'));
assert.deepEqual(q("SELECT TRKORR t FROM E070 WHERE STRKORR='' AND TRSTATUS IN ('D','L') AND AS4USER IN (SELECT value FROM json_each(?))", list(away)).map(x => x.t).sort(), of('TRANSPORT_OPEN'));
assert.deepEqual(q("SELECT JOBNAME j FROM TBTCO WHERE STATUS IN ('A','F') GROUP BY 1 HAVING SUM(STATUS='A' AND SDLSTRTDT>=?)>0 AND SUM(STATUS='F' AND SDLSTRTDT>=?)=0", addDays(c.end, -30), addDays(c.end, -30)).map(x => x.j).sort(), of('JOB_FAILING'));
const old = addDays(c.end, -30); assert.deepEqual(q("SELECT 'APQI/'||GROUPID k FROM APQI WHERE QSTATE='E' GROUP BY 1 HAVING MIN(CREDATE)<=? UNION SELECT 'ARFCSSTATE/'||ARFCDEST FROM ARFCSSTATE GROUP BY 1 HAVING MIN(ARFCDATUM)<=? UNION SELECT 'TRFCQOUT/'||QNAME FROM TRFCQOUT GROUP BY 1 HAVING MIN(QRFCDATUM)<=? UNION SELECT 'ZIF_ERRLOG/'||IFID FROM ZIF_ERRLOG WHERE CLEARED='' GROUP BY 1 HAVING MIN(ERDAT)<=?", old, old, old, old).map(x => x.k).sort(), of('INTERFACE_STUCK'));
assert.deepEqual(q('SELECT ID i FROM SE16N_CD_KEY').map(x => String(x.i)).sort(), of('TABLE_EDITED'));
for (const k of of('MASTER_UNUSED').filter(k => k.startsWith('MARA/'))) assert.equal(db.count('MSEG', { MATNR: k.slice(5) }) + db.count('EKPO', { MATNR: k.slice(5) }), 0, k);
for (const k of of('ROLE_NO_USER')) assert.equal(q('SELECT COUNT(*) n FROM AGR_USERS a JOIN USR02 u ON u.BNAME=a.UNAME WHERE a.AGR_NAME=? AND u.UFLAG=0 AND u.GLTGB>=?', k, c.end)[0].n, 0, k);

// Workflow, archive, texts and drawings: the same answers by another way
const { unpack } = await import('../../connector/clusters.js'), say = (o, n, i) => unpack(q("SELECT CLUSTD c FROM STXL WHERE TDOBJECT=? AND TDNAME=? AND TDID=? ORDER BY SRTF2", o, n, i).map(x => x.c)).map(x => x[1]).join(' ');
assert.deepEqual(q("SELECT DISTINCT TYPEID_A||'/'||INSTID_A k FROM SRGBTBREL WHERE RELTYPE IN ('ATTA','NOTE') AND NOT EXISTS (SELECT 1 FROM SOOD WHERE OBJTP||OBJYR||OBJNO=substr(INSTID_B,18))").map(x => x.k).sort(), of('ATTACHMENT_ORPHAN'));
for (const k of of('TEXT_PRICE')) { const [e, p] = k.split('/'), t = say('EKPO', e + p, 'F01'), price = db.one('EKPO', { EBELN: e, EBELP: p }).NETPR; assert.match(t, /\d/, k); assert.ok(!t.replaceAll(',', '').includes(price.toFixed(2)), `${k}: ${t}`); }
for (const x of q("SELECT i.WI_ID w, i.WI_AED d, o.OBJKEY e FROM SWWWIHEAD i JOIN SWW_CONTOB o ON o.WI_ID=i.TOP_WI_ID WHERE i.WI_RH_TASK='TS20000166' AND i.WI_STAT='COMPLETED'")) assert.ok(db.count('CDHDR', { OBJECTCLAS: 'EINKBELEG', OBJECTID: x.e, UDATE: x.d }), `release ${x.w} has a change document`);
for (const x of q('SELECT * FROM STXL LIMIT 40')) assert.doesNotMatch(x.CLUSTD, /[^0-9A-F]/); assert.ok(q("SELECT COUNT(DISTINCT TADIR.OBJ_NAME) n FROM TADIR WHERE SRCSYSTEM='SAP'")[0].n > 30000);

// ---- nothing gives the answers away
const words = ['planted', 'decoy', 'duplicate vendor', 'ground truth', 'simulat', 'answer key'];
for (const { name } of db.sql.prepare("SELECT name FROM sqlite_master WHERE type='table'").all()) { if (name.startsWith('DD0')) continue; const f = db.table(name).fields.filter(f => !f.num && f.len >= 12).map(f => f.name); if (f.length) assert.deepEqual(q(`SELECT * FROM "${name}" WHERE ${words.flatMap(w => f.map(x => `"${x}" LIKE '%${w}%'`)).join(' OR ')} LIMIT 1`), [], name); }
for (const [n, s] of sys.sources) assert.doesNotMatch(s, /planted|decoy|duplicate vendor|ground.?truth|simulat|answer key|S\/4|HANA|breaks in/i, n);

// ---- the connector reads the own tables
const dir = mkdtempSync(join(tmpdir(), 'legacy-')); let read = 0;
try {
  const file = join(dir, 'ecc.sqlite'); db.sql.exec(`VACUUM INTO '${file}'`); const rfc = createRfc(file, { sources: sys.sources, usage: sys.usage });
  for (const t of rows) { const key = custom.tables[t].fields.filter(f => f.name !== 'MANDT').slice(0, 2).map(f => ({ FIELDNAME: f.name })), r = rfc.call('RFC_READ_TABLE', { QUERY_TABLE: t, DELIMITER: '|', FIELDS: key, ROWCOUNT: 5 }); assert.ok(r.TABLES.DATA.length > 0, t); read++; }
} finally { rmSync(dir, { recursive: true, force: true }); }

// ---- the same seed gives the same system
const print = s => { const h = createHash('sha256'); for (const t of [...area.tables, 'LFA1', 'KNA1', 'MARA', 'EKKO', 'TBTCO', 'EDIDC', 'E070', 'E071']) h.update(t + JSON.stringify(s.db.query(`SELECT * FROM "${t}"`))); return h.update(JSON.stringify(s.truth)).digest('hex'); };
assert.equal(print(build(seed, { memory: true, days: 40 }).sys), print(sys), 'two builds differ');
console.log(`${c.name}: ${T.length} answers and look-alikes, ${rows.length} of ${own.length} own tables filled, ${read} read through the connector, ${programs} programs`);
