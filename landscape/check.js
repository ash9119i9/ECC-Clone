// Self-check of the landscape: node landscape/check.js. It has four parts that run at the same time; node landscape/check.js 2 runs one. The ABAP part runs only when landscape/abap has its npm packages.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { tables, custom } from '../core/dictionary.js';
import { company } from '../setup/company.js';
import { landscape, postHistory, sources } from './landscape.js';
import { build } from './abap/catalogue.js';
import { fixture } from './abap/fixture.js';
import { references } from './abap/parse.js';
const dir = mkdtempSync(tmpdir() + '/landscape-'), said = [], isTable = n => n in tables, start = performance.now(); let n = 0;
// Times are processor time, so other work on the machine does not matter.
const cpu = () => { const u = process.cpuUsage(); return (u.user + u.system) / 1000; };
const make = (seed, receipts = 40, onDisk = false) => { const file = onDisk ? `${dir}/${++n}.db` : ':memory:', sys = fixture(file, { receipts }); sys.seed = seed; const c = company(seed);
  for (const k of sys.db.query('SELECT EBELN, LIFNR, BEDAT, ERNAM FROM EKKO')) sys.db.insert('NAST', { KAPPL: 'EF', OBJKY: k.EBELN, KSCHL: 'NEU', SPRAS: 'E', PARNR: k.LIFNR, PARVW: 'LF', ERDAT: k.BEDAT, ERUHR: '110000', NACHA: '1', VSTAT: '1', DATVR: k.BEDAT, UHRVR: '110500', USNAM: k.ERNAM || 'BUYER1', LDEST: 'LP01' });
  landscape(sys, c); const t = cpu(), out = postHistory(sys, c); return { sys, c, file, out, ms: cpu() - t }; };
const part = process.argv[2], parts = ['1', '2', '3', '4'];
if (!part) {
  const codes = await Promise.all(parts.map(p => new Promise(done => spawn(process.execPath, ['--no-warnings', new URL(import.meta.url).pathname, p], { stdio: 'inherit' }).on('close', done))));
  rmSync(dir, { recursive: true, force: true }); if (codes.some(c => c !== 0)) process.exit(1);
  console.log(`Landscape check passed in ${((performance.now() - start) / 1000).toFixed(1)} s`); process.exit();
}
try {
  // 1. The catalogue agrees with the source text, for many companies.
  if (part === '1') {
  const FAIL = { KONV: x => x.tables.has('KONV'), ORDER: () => true, NATIVE: () => true, MATNR: () => true }, all = ['ravi', ...Array.from({ length: 14 }, (_, i) => 'company-' + i)], sets = new Set();
  for (const seed of all) {
    const cat = build(seed), names = new Set(cat.objects.map(o => o.name)); assert.equal(names.size, cat.objects.length, `${seed}: a name is used twice`); assert.ok(cat.objects.length >= 380 && cat.objects.length <= 495, `${seed}: ${cat.objects.length} objects`); sets.add([...sources(seed).values()].join('\n'));
    for (const o of cat.objects) {
      const x = references(o.text, isTable), at = `${seed} ${o.name}`; assert.ok(o.name.length <= 30, at); assert.ok(!o.tcode || o.tcode.length <= 20, at); assert.ok(o.on <= o.chg && o.on >= '20140301' && o.chg < '20261130', `${at}: created ${o.on}, changed ${o.chg}`);
      for (const b of o.breaks) assert.ok(FAIL[b.code]?.(x) ?? b.objects.some(y => x.tables.has(y) || x.tcodes.has(y) || x.programs.has(y) || o.text.toUpperCase().includes(y)), `${at}: nothing in the source shows ${b.code}`);
      if (!o.breaks.some(b => b.code === 'KONV')) assert.ok(!x.tables.has('KONV'), `${at} reads KONV, which is not in its reasons`);
      if (o.decoy && !o.breaks.length) for (const t of o.decoy) assert.ok(x.tables.has(t) && !x.writes.has(t), `${at}: ${t} is not only read`);
      for (const f of x.functions) if (/^[ZY]_/.test(f) && f !== o.edge?.missing && f !== o.edge?.remote) assert.ok(names.has(f), `${at} calls ${f}, which does not exist`);
      for (const i of x.includes) if (/^M?[ZY]/.test(i)) assert.ok(names.has(i), `${at} includes ${i}, which does not exist`);
    }
  }
  assert.ok(sets.size === all.length, 'companies must have different code'); said.push(`${all.length} companies, 0 mismatches between answers and source`);
  }

  const a = part === '2' || part === '4' ? make('ravi', 40, true) : null, { sys } = a ?? {}, { db } = sys ?? {};
  if (part === '2') {
  // 2. The index, the settings and the answers fit together.
  const T = sys.truth, of = k => T.filter(t => t.kind === k), one = (q, ...p) => db.query(q, ...p)[0];
  for (const p of sys.programs) if (p.by === 'lead') sys.use(p.kind, p.name, 'X', '20260315', 1, p.tcode);
  // Which own object is named where, straight from the source of the used ones.
  const src = new Map(sys.sources);
  const used = new Set([...sys.usage.keys()].map(k => k.split('|')[1]));
  for (const t of of('PROG_UNUSED')) assert.ok(!used.has(t.key) && !db.count('TBTCP', { PROGNAME: t.key }) && (!db.count('TNAPR', { PGNAM: t.key }) || t.fact.includes('output type')) && !db.count('ZCA_PARAM', { VALUE: t.key }) && !db.count('TVARVC', { LOW: t.key }), `${t.key} is used`);
  for (const k of ['PROG_DYNAMIC', 'PROG_YEAR_END']) for (const t of of(k)) assert.ok(used.has(t.key), `${t.key} is not used`);
  for (const t of of('PROG_DYNAMIC')) assert.equal(db.query(`SELECT 1 FROM CROSS WHERE NAME=? AND TYPE IN ('F','R')`, t.key).length, 0, `${t.key} has a static caller`);
  for (const t of of('RFC_DEAD')) { assert.equal(db.count('RFCDES', { RFCDEST: t.key }), 1); assert.equal(one('SELECT COUNT(*) n FROM EDP13 WHERE RCVPOR=?', t.key).n + db.count('TBTCP', { XPGRFCDEST: t.key }), 0); for (const s of sys.sources.values()) assert.ok(!s.includes(t.key)); }
  assert.deepEqual(of('IDOC_OPEN_ERROR').map(t => t.key).sort(), db.query("SELECT DOCNUM d FROM EDIDC WHERE STATUS='51' ORDER BY 1").map(x => x.d));
  assert.equal(new Set(T.map(t => t.kind + t.key)).size, T.length, 'an answer is there twice'); for (const o of build('ravi').objects) if (o.t === 'P') assert.ok(db.one('TRDIR', { NAME: o.name }) && db.one('TADIR', { PGMID: 'R3TR', OBJECT: 'PROG', OBJ_NAME: o.name }), o.name);
  assert.equal(one("SELECT COUNT(*) n FROM E071 e LEFT JOIN E070 h ON h.TRKORR=e.TRKORR WHERE h.TRKORR IS NULL").n, 0); assert.equal(db.query("SELECT DISTINCT TABNAME FROM DD03L").length, Object.keys(tables).length + Object.keys(custom.structures).length);
  for (const [t, d] of Object.entries(tables)) if (db.count(t)) for (const f of d.fields) if (!f.num && f.len && f.len < 5000 && !['CURR', 'QUAN', 'DEC', 'FLTP', 'INT4', 'INT2', 'INT1'].includes(f.type)) assert.equal(db.query(`SELECT COUNT(*) n FROM "${t}" WHERE length("${f.name}")>${f.len}`)[0].n, 0, `${t}-${f.name} is too long`);

  // 3. One message per warehouse receipt, with its number, and every message has a full history.
  const gr = db.query("SELECT DISTINCT k.MBLNR m, k.MJAHR j, k.XBLNR x FROM MKPF k JOIN MSEG s ON s.MBLNR=k.MBLNR AND s.MJAHR=k.MJAHR WHERE k.USNAM='WMSUSER' AND s.BWART='101'"), nr = gr.map(g => sys.linkIdoc.docnum(g.m, g.j)); assert.ok(gr.length && nr.every(Boolean) && new Set(nr).size === gr.length);
  gr.forEach((g, i) => assert.ok(one("SELECT group_concat(SDATA) s FROM EDID4 WHERE DOCNUM=?", nr[i]).s.includes(g.x), `delivery ${g.x} is not in message ${nr[i]}`));
  assert.equal(one("SELECT COUNT(*) n FROM EDIDC c WHERE STATUS<>(SELECT STATUS FROM EDIDS s WHERE s.DOCNUM=c.DOCNUM ORDER BY COUNTR DESC LIMIT 1)").n, 0); assert.equal(+one("SELECT NRLEVEL l FROM NRIV WHERE OBJECT='EDIDOC'").l, +one('SELECT MAX(DOCNUM) d FROM EDIDC').d);
  assert.equal(one("SELECT COUNT(*) n FROM TBTCS s LEFT JOIN TBTCO o ON o.JOBNAME=s.JOBNAME AND o.JOBCOUNT=s.JOBCOUNT AND o.STATUS='S' WHERE o.JOBNAME IS NULL").n, 0);

  if (sys.wmsMessage === 'MBGMCR') assert.equal(one("SELECT COUNT(DISTINCT DOCNUM) n FROM EDID4 WHERE SEGNAM='E1MBGMCR' AND SEGNUM='000001' AND HLEVEL='01'").n, one("SELECT COUNT(*) n FROM EDIDC WHERE MESTYP='MBGMCR'").n);
  assert.equal(one("SELECT COUNT(*) n FROM EDID4 e WHERE PSGNUM<>'000000' AND NOT EXISTS (SELECT 1 FROM EDID4 p WHERE p.DOCNUM=e.DOCNUM AND p.SEGNUM=e.PSGNUM)").n, 0, 'a segment without its parent');
  assert.equal(one("SELECT COUNT(*) n FROM EDIDC c WHERE CAST(c.MAXSEGNUM AS INTEGER)<>(SELECT COUNT(*) FROM EDID4 e WHERE e.DOCNUM=c.DOCNUM) AND c.MESTYP<>'ORDERS'").n, 0);
  assert.ok(one("SELECT COUNT(DISTINCT STRTTIME) n FROM TBTCO WHERE JOBNAME='ALE_INBOUND'").n > 8, 'jobs start at the same second');
  assert.ok(db.count('DD08L') > 1000 && db.count('DD07L') > 200 && db.count('DD07L') === db.count('DD07T')); assert.equal(db.query("SELECT DDTEXT t FROM DD07T WHERE DOMNAME='SHKZG' AND DOMVALUE_L='H'")[0]?.t, 'Credit');
  // Every code this part writes is one of the fixed values of its domain.
  for (const t of ['SMODILOG', 'TADIR', 'TRDIR', 'E070', 'E071', 'RFCDES', 'EDIDC', 'EDIDS', 'EDP13', 'EDP21', 'EDPP1', 'TBTCO', 'TBTCP', 'TVARVC', 'CVERS', 'TFDIR', 'DD02L', 'E070C', 'VRSD', 'PAT03', 'TVDIR', 'STXFADM', 'MODSAP', 'ENHHEADER', 'DD30L', 'SEOCLASS']) for (const f of tables[t].fields) { const v = db.query('SELECT DOMVALUE_L a, DOMVALUE_H b FROM DD07L WHERE DOMNAME=?', f.domain); if (v.length) for (const x of db.query(`SELECT DISTINCT "${f.name}" v FROM "${t}"`)) assert.ok(x.v === '' || v.some(y => y.b ? x.v >= y.a && x.v <= y.b : x.v === y.a), `${t}-${f.name} has ${x.v}, which is not a value of ${f.domain}`); }

  // 4. Same seed, same system. Another seed, another system. No hint in texts.
  const print = s => { const h = createHash('sha1'); for (const t of Object.keys(tables)) h.update(JSON.stringify(s.db.query(`SELECT * FROM "${t}"`))); return h.update(JSON.stringify([s.truth, [...s.sources]])).digest('hex'); }, b = make('ravi'), other = make('company-7'); a.sys.truth.length = T.length;
  assert.equal(print(b.sys), print(a.sys), 'two builds of one seed differ'); assert.notEqual(print(other.sys), print(a.sys));
  const hint = /planted|decoy|ground.?truth|simulat|answer key|breaks in|S\/4|HANA/i; for (const s of [...sys.sources.values(), ...other.sys.sources.values()]) assert.ok(!hint.test(s), `a source gives a hint: ${hint.exec(s)?.[0]}`);
  for (const t of ['TRDIRT', 'E07T', 'TDEVC', 'TVARVC', 'TFTIT', 'RFCDES', 'TSTCT', 'DD02T']) for (const x of db.query(`SELECT * FROM "${t}"`)) if (!/^\/|^[A-Z0-9]{2,}$/.test(x.TABNAME ?? '')) assert.ok(!hint.test(JSON.stringify(x)), `${t}: ${JSON.stringify(x)}`);
  b.sys.close(); other.sys.close(); said.push('Index, settings, messages and answers fit together, the same seed gives the same system');

  }
  // 5. Fast enough for a large company.
  if (part === '3') {
  const big = make('ravi', 16000); assert.ok(big.out.receipts > 9000 && big.ms < 5000, `${big.out.receipts} receipts took ${big.ms} ms`); said.push(`${big.out.receipts} receipts and ${big.out.idocs} messages in ${(big.ms / 1000).toFixed(1)} s`); assert.ok(big.sys.db.query("SELECT MAX(CAST(DOCNUM AS INTEGER))-MIN(CAST(DOCNUM AS INTEGER))+1-COUNT(*) n FROM EDIDC")[0].n > 0, 'IDoc numbers without a gap'); big.sys.close();
  }

  // 6. The ABAP programs really run.
  if (part === '4') if (existsSync(new URL('./abap/node_modules/@abaplint/runtime', import.meta.url))) {
    const { runReport } = await import('./abap/run.js'), P = { ZMM_SPEND_PLANT: { s_budat: { from: '20260101', to: '20261130' } }, ZMM_GRN_REGISTER: { s_budat: { from: '20260101', to: '20261130' } }, ZMM_STOCK_AGEING: { p_werks: '1010' }, ZFI_TDS_CERT: { p_gjahr: '2026' }, ZFI_GRIR_PROVISION: { p_stich: '20261130' }, ZFI_GL_BALANCE: { p_ryear: '2026' }, ZFI_VENDOR_TURNOVER: { p_gjahr: '2026', p_limit: 1000 }, ZFI_INPUT_GST: { s_budat: { from: '20260101', to: '20261130' } }, ZTEST_IDOC_SEG: { p_docnum: '1' }, ZFI_ASSIGNMENT_CHANGE: { p_hkont: '0000191100', p_gjahr: '2026', p_new: 'X', s_belnr: '5000000001' }, ZFI_COST_ITEMS: { s_budat: { from: '20260101', to: '20261130' } }, ZFI_BANK_FILE: { p_laufd: db.query('SELECT MAX(LAUFD) d FROM REGUH')[0].d } };
    const files = { ravi: a.file }, x = make('company-7', 40, true); files['company-7'] = x.file; x.sys.close(); let ran = 0, lines = 0;
    // Selections that must be filled: dates get a range, others everything.
    const params = o => { const p = {}; if (!o.more) return p; for (const m of o.text.matchAll(/(s_\w+) FOR \S+ OBLIGATORY/gi)) p[m[1].toLowerCase()] = /dat|dt$|fkda|edat|key|bdt/i.test(m[1]) ? { from: '20260101', to: '20261130' } : '*'; for (const m of o.text.matchAll(/(p_\w+) LIKE \S+ OBLIGATORY/gi)) p[m[1].toLowerCase()] = '2026'; return p; };
    for (const [seed, file] of Object.entries(files)) for (const o of build(seed).objects) if (o.t === 'P' && o.runs && (!o.more || seed !== 'ravi')) { const out = await runReport(file, o.name, P[o.id] ?? P[o.copy?.of] ?? params(o), { seed, write: o.more }); ran++; lines += out.length; if (o.id === 'ZFI_BANK_FILE') assert.ok(Object.values(out.files)[0]?.includes('NEFT'), 'the bank file is empty'); }
    // Against plain SQL
    const sum = await runReport(a.file, 'ZRP_IDOC_SUMMARY'); for (const r of db.query('SELECT MESTYP m, DIRECT d, STATUS s, COUNT(*) n FROM EDIDC GROUP BY 1,2,3')) assert.ok(sum.some(l => new RegExp(`^${r.m}\\s+${r.d} ${r.s}\\s+${r.n}\\b`).test(l)), `${JSON.stringify(r)} is not in the list`);
    const checks = (await runReport(a.file, 'ZFI_PERIOD_CHECKS')).join('\n'); for (const o of build('ravi').objects) if (o.list) assert.ok(checks.includes(o.name), `${o.name} was not started through TVARVC`);
    said.push(`${ran} program runs on two companies, ${lines} list lines`);
  } else said.push('ABAP programs not run: npm install in landscape/abap first');
  a?.sys.close(); console.log(said.join('\n'));
} finally { rmSync(dir, { recursive: true, force: true }); }
