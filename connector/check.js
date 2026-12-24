// Tests of the connector on its own small database. Usage: node connector/check.js [NAME]. With the name of a finished system the BAPIs are also compared with its tables.
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { request } from 'node:http';
import { Db } from '../core/db.js';
import { tables } from '../core/dictionary.js';
import { Rng, pad } from '../core/util.js';
import { createRfc } from './rfc-server.js';
import { EccClient, LocalTransport, HttpTransport, toOptions } from './client.js';
import { ALLOWED_TABLES } from './auth.js';
import { parseWhere } from './where.js';
import { formatPacked, formatFloat, packedCandidates } from './format.js';
import { extract } from './extract.js';
import { serve } from './server.js';
import { pack } from './clusters.js';
import { extraction, against } from './extraction.check.js';

const dir = mkdtempSync(join(tmpdir(), 'connector-')), path = join(dir, 'ecc.sqlite'), r = new Rng('connector-check');
let good = 0; const bad = [];
const ok = (name, cond, info = '') => { if (cond) good++; else { bad.push(name); console.log(`FAILED ${name} ${info}`); } };
const same = (name, a, b) => { const x = JSON.stringify(a), y = JSON.stringify(b); ok(name, x === y, `\n  got      ${x?.slice(0, 300)}\n  expected ${y?.slice(0, 300)}`); };
const throws = async (name, key, f) => { try { await f(); ok(name, false, 'nothing was refused'); } catch (e) { ok(name, e.key === key || (key instanceof RegExp && key.test(e.message)), `${e.key} ${e.message}`); } };

// Fixture: every field gets a value, including negative and full-length numbers.
const fill = (t, row, wild = true) => {
  for (const f of t.fields) if (!(f.name in row) && f.type !== 'CLNT') {
    if (!f.num) { const n = r.int(0, Math.min(f.len, 40)); row[f.name] = f.type === 'DATS' ? r.pick(['20260115', '20251231', '']) : f.type === 'TIMS' ? '101530' : f.type === 'NUMC' ? String(r.int(0, 9)) : r.chance(0.5) ? '' : ("A b'ü%_/" + 'xyZ'.repeat(14)).slice(0, n).trim(); }
    else if (f.type === 'FLTP') row[f.name] = r.int(-5000, 5000) / 8;
    else { const top = f.type.startsWith('INT') ? 200 : 10 ** Math.min(f.len, 12) - 1; const raw = wild && r.chance(0.1) ? top - r.int(0, 5) : r.int(0, Math.min(top, 99999)); row[f.name] = Number(((r.chance(0.3) && !f.type.startsWith('INT') ? -raw : raw) / 10 ** f.dec).toFixed(f.dec)); }
  }
  return row;
};
const db = new Db(path, { create: true }); db.sql.exec('BEGIN');
db.insert('T000', { MANDT: '000', MTEXT: 'SAP AG' }); db.insert('T000', { MANDT: '800', MTEXT: 'Test', LOGSYS: 'TSTCLNT800' });
db.insert('T001', { BUKRS: '1000', BUTXT: 'Test company' }); db.insert('CVERS', { COMPONENT: 'SAP_BASIS', RELEASE: '740' });
for (let i = 0; i < 300; i++) db.insert('EKPO', fill(tables.EKPO, { EBELN: String(4500000000 + (i >> 2)), EBELP: String(10 * (i % 4 + 1)), BUKRS: '1000', UEBTO: r.pick([0, 5, 10, 99.9, -10]) }));
db.insert('EKPO', { MANDT: '100', EBELN: '4500000000', EBELP: '00010', TXZ01: 'other client' });
db.insert('EKKO', { EBELN: '4500000000', BUKRS: '1000', LIFNR: '0000100001', BSART: 'NB', AEDAT: '20260110' });
for (let i = 0; i < 1500; i++) db.insert('BSEG', fill(tables.BSEG, { BUKRS: r.pick(['1000', '2000']), BELNR: pad(5100000000 + (i >> 1), 10), GJAHR: r.pick(['2025', '2026']), BUZEI: pad(i % 2 + 1, 3) }, false));
for (let i = 0; i < 400; i++) db.insert('STXH', { TDOBJECT: 'EKKO', TDNAME: 'x'.repeat(i % 2 ? 66 : 30) + pad(i, 4), TDID: 'F01', TDSPRAS: 'E', TDTITLE: String(i) });
db.insert('CDHDR', { OBJECTCLAS: 'KRED', OBJECTID: '0000100001', CHANGENR: '0000000001', UDATE: '20261130' });
const P = { LFA1: { STCD1: 'TAXAAAA1111', STCD3: '27AAAPL1234C1Z5', TELF1: '020-5550101', TELFX: '020-5550102' }, LFBK: { BANKN: '918273645546372', KOINH: 'Sunita Deshpande' }, ADRP: { NAME_FIRST: 'Pradeep', NAME_LAST: 'Kulkarni', NAME_TEXT: 'Pradeep Kulkarni' }, KNA1: { NAME1: 'Meena Joshi', STCD1: 'TAXBBBB2222', TELF1: '022-5550103' }, LFB1: { INTAD: 'accounts@vendor.example', ZSABE: 'Lata Shinde' } };
for (const l of ['0000100001', '0000100002']) { db.insert('LFA1', { LIFNR: l, NAME1: 'Shree Castings', ...P.LFA1 }); db.insert('LFBK', { LIFNR: l, BANKS: 'IN', BANKL: 'HDFC0001', ...P.LFBK }); db.insert('LFB1', { LIFNR: l, BUKRS: '1000', ...P.LFB1 }); }
db.insert('LFA1', { LIFNR: '0000100003', NAME1: 'Ganesh Pawar', MCOD1: 'GANESH PAWAR', STKZN: 'X', TELF1: '020-5550199' });
db.insert('LFBK', { LIFNR: '0000100003', BANKS: 'IN', BANKL: 'HDFC0001', BANKN: '111122223333' });
db.insert('ADRP', { PERSNUMBER: '0000000001', ...P.ADRP }); db.insert('KNA1', { KUNNR: '0000200001', ...P.KNA1 });
const cd = { OBJECTCLAS: 'KRED', OBJECTID: '0000100001', CHANGENR: '0000000001', CHNGIND: 'U' };
db.insert('CDPOS', { ...cd, TABNAME: 'LFBK', TABKEY: '800' + '0000100001' + 'IN ' + 'HDFC0001'.padEnd(15) + P.LFBK.BANKN, FNAME: 'KOINH', VALUE_OLD: 'Ganesh Pawar', VALUE_NEW: P.LFBK.KOINH });
db.insert('CDPOS', { ...cd, TABNAME: 'LFA1', TABKEY: '8000000100001', FNAME: 'STCD3', VALUE_OLD: P.LFA1.STCD3, VALUE_NEW: '' });
db.insert('USR02', { BNAME: 'BATCHUSER', USTYP: 'B', PWDSALTEDHASH: '{x-issha, 1024}SECRETHASH' });
db.insert('TSTC', { TCODE: 'ME21N', PGMNA: 'RM_MEPO_GUI' }); db.insert('TFDIR', { FUNCNAME: 'Z_TEST_FM', PNAME: 'SAPLZTEST' }); db.insert('TRDIR', { NAME: 'ZTEST', SUBC: '1', CNAM: 'DEV1' }); db.insert('TRDIRT', { NAME: 'ZTEST', SPRSL: 'E', TEXT: 'Test report' });
for (const PERNR of ['00000000', '00001001']) { db.insert('REGUH', { LAUFD: '20260131', LAUFI: 'TEST', ZBUKR: '1000', PERNR, VBLNR: PERNR, RBETR: -100 }); db.insert('PAYR', { ZBUKR: '1000', HBKID: 'HDFC', HKTID: 'MAIN', CHECT: PERNR, PERNR }); }
for (const [GNAME, GARG, GUNAME] of [['EKKO', '8004500000001', 'BUYER1'], ['MARA', '800M1', 'MASTER1']]) db.insert('SEQG3', { GNAME, GARG, GMODE: 'E', GCLIENT: '800', GUNAME, GTDATE: '20261130', GTTIME: '101500' });
db.insert('EDID4', { DOCNUM: '1', COUNTER: '0', SEGNUM: '1', SDATA: 'x'.repeat(900) });
db.sql.exec('COMMIT');
const usage = new Map([['T|ME21N|BUYER1|202611|', 7], ['T|ME21N|BUYER2|202611|', 3], ['R|ZTEST|BATCHUSER|202610|', 2], ['R|ZTEST|BATCHUSER|202603|ME21N', 9], ['F|Z_TEST_FM|WMSUSER|202611|', 4]]);
const source = "REPORT ztest.\nINCLUDE ztest_top.\nWRITE 'Hello'. \" " + 'long '.repeat(20);
const open = o => createRfc(path, { sources: new Map([['ZTEST', source]]), usage, ...o });
const rfc = open(), client = new EccClient(new LocalTransport(rfc)), all = async it => { const a = []; for await (const x of it) a.push(x); return a; };
const read = (t, where, fields = ['EBELN', 'EBELP'], more = {}) => rfc.call('RFC_READ_TABLE', { QUERY_TABLE: t, OPTIONS: [].concat(where).filter(Boolean).map(TEXT => ({ TEXT })), FIELDS: fields.map(FIELDNAME => ({ FIELDNAME })), ...more }).TABLES;

try {
  // The parser
  const T = tables.EKPO, W = (...l) => parseWhere(l, T);
  same('operators', W("EBELN EQ '1' AND ( MENGE GT 5 OR NOT LOEKZ <> ' ' )"), { sql: '"EBELN" = ? AND ("MENGE" > ? OR NOT "LOEKZ" <> ?)', args: ['1', 5, ''] });
  same('IN, BETWEEN, LIKE', W("EBELN IN ('1','2')", "AND EBELP NOT BETWEEN '00010' AND '00020'", "AND TXZ01 NOT LIKE 'a#%%' ESCAPE '#'"), { sql: '"EBELN" IN (?,?) AND "EBELP" NOT BETWEEN ? AND ? AND "TXZ01" NOT LIKE ? ESCAPE ?', args: ['1', '2', '00010', '00020', 'a#%%', '#'] });
  same('quotes and signs', W("TXZ01 = 'it''s'", "AND NETPR <= '12.50-'").args, ["it's", -12.5]);
  for (const x of ["EBELN = '1' OR 1 = 1", "EBELN = '1'; DROP TABLE EKPO", "EBELN = '1' --", "EBELN = '1' UNION SELECT * FROM USR02", "EBELN = ( SELECT EBELN FROM EKKO )", "EBELN = \"EBELP\"", "\"EBELN\" = '1'", "EBELN='1'", "EBELN = 'open", "EBELN LIKE", "( EBELN = '1'", "EBELN = '1' )", "EBELN IS NULL", "NOSUCH = '1'", "constructor = '1'", "EBELN constructor '1'", "MENGE = 'abc'", "MENGE LIKE '1%'", "EBELN = '1' AND", 'EBELN = LIFNR', "/* */ EBELN = '1'", '('.repeat(5000)])
    await throws(`refused: ${x.slice(0, 40)}`, x.length > 72 ? 'RFC_CONVERSION_FAILURE' : 'OPTION_NOT_VALID', () => read('EKPO', x));
  await throws('deep nesting', 'OPTION_NOT_VALID', () => read('EKPO', Array(200).fill('( (')));
  same('a value is never SQL', read('EKPO', "TXZ01 = 'x'' OR ''1''=''1'").DATA, []);
  same('LIKE sees capital letters', [read('EKKO', "BSART LIKE 'N%'", ['EBELN']).DATA.length, read('EKKO', "BSART LIKE 'n%'", ['EBELN']).DATA.length], [1, 0]);
  await throws('72 characters per line', 'RFC_CONVERSION_FAILURE', () => read('EKPO', `EBELN = '1'${' '.repeat(70)}`));
  await throws('a text over two lines', 'OPTION_NOT_VALID', () => read('EKPO', ["EBELN = '45000", "00000'"]));

  // Fixed-width rows
  same('packed numbers', [formatPacked(1234.5, 13, 2), formatPacked(-1234.5, 13, 2), formatPacked(5, 3, 1), formatPacked(10, 3, 1), formatPacked(-5, 3, 1), formatPacked(0, 13, 3), formatPacked(12, 2, 0)], ['     1234.50 ', '     1234.50-', '5.0', '*.0', '*0-', '       0.000 ', '12']);
  same('float', [formatFloat(500000, 16), formatFloat(-0.125, 16)], [' 5.000000000E+05', '-1.250000000E-01']);
  ok('cut numbers', packedCandidates('*.0', 3, 1).includes(10) && !packedCandidates('*.0', 3, 1).includes(5));
  const d = read('EKPO', "EBELN = '4500000000'", ['EBELP', 'NETPR', 'EBELN'], { DELIMITER: '|', ROWCOUNT: 1 });
  same('field offsets', d.FIELDS.map(f => [f.FIELDNAME, f.OFFSET, f.LENGTH, f.TYPE]), [['EBELP', '000000', '000005', 'N'], ['NETPR', '000006', '000011', 'P'], ['EBELN', '000018', '000010', 'C']]);
  ok('row with delimiter', /^\d{5}\|.{11}\|4500000000$/.test(d.DATA[0].WA), d.DATA[0].WA);
  await throws('512 characters', 'DATA_BUFFER_EXCEEDED', () => read('EKPO', null, []));
  ok('NO_DATA gives all fields', read('EKPO', null, [], { NO_DATA: 'X' }).FIELDS.length === T.fields.length);
  same('only the own client', read('EKPO', "EBELN = '4500000000' AND EBELP = '00010'").DATA.length, 1);
  same('T000 shows all clients', read('T000', null, ['MANDT']).DATA.length, 2);
  await throws('unknown field', 'FIELD_NOT_VALID', () => read('EKPO', null, ['NOSUCH']));
  await throws('unknown table', 'TABLE_NOT_AVAILABLE', () => read('ACDOCA', null, []));
  await throws('table outside the role', 'NOT_AUTHORIZED', () => open({ tables: ['EKPO'] }).call('RFC_READ_TABLE', { QUERY_TABLE: 'LFA1' }));
  same('the role lists only known tables', ALLOWED_TABLES.filter(t => !tables[t]), []);

  // Passwords and writing
  for (const [n, w, f] of [['read', null, ['PWDSALTEDHASH']], ['all fields', null, []], ['guess by WHERE', "PWDSALTEDHASH LIKE '{x%'", ['BNAME']]]) await throws(`password hash: ${n}`, 'NOT_AUTHORIZED', () => read('USR02', w, f));
  await throws('password hash: client', /password/, () => all(client.readTable('USR02', { fields: ['PWDSALTEDHASH'] })));
  ok('users without hashes', !JSON.stringify(await all(client.readTable('USR02'))).includes('SECRET'));
  for (const f of ['BAPI_PO_CREATE1', 'BAPI_PO_CHANGE', 'BAPI_TRANSACTION_COMMIT', 'RFC_ABAP_INSTALL_AND_RUN', 'BAPI_ACC_DOCUMENT_POST', 'IDOC_INBOUND_ASYNCHRONOUS']) await throws(`refused: ${f}`, 'RFC_NO_AUTHORITY', () => rfc.call(f, {}));
  for (const f of ['NO_SUCH_MODULE', 'constructor', '__proto__']) await throws(`unknown: ${f}`, 'FU_NOT_FOUND', () => rfc.call(f, {}));
  await throws('unknown parameter', 'RFC_INVALID_PARAMETER', () => rfc.call('RFC_READ_TABLE', { QUERY_TABLE: 'EKPO', ORDER_BY: 'X' }));
  await throws('the database is open for reading only', /readonly/, () => { const x = new Db(path, { readOnly: true }); try { x.insert('T001', { BUKRS: '9999' }); } finally { x.close(); } });

  // The client against plain SQL, with rows arriving in two different orders and tiny pages
  const plain = (t, fs) => db.select(t, {}, { order: tables[t].keys.map(k => `"${k}"`).join(','), fields: fs });
  const sort = (t, a) => { const k = tables[t].keys; return a.sort((x, y) => { for (const f of k) if (x[f] !== y[f]) return x[f] < y[f] ? -1 : 1; return 0; }); };
  const round = (t, a) => a.map(o => { for (const f of tables[t].fields) if (f.type === 'FLTP' && f.name in o) o[f.name] = Number(Number(o[f.name]).toPrecision(10)); return o; });
  for (const rowOrder of [undefined, 'reversed']) for (const pageSize of [7, 5000]) {
    const c = new EccClient(new LocalTransport(open({ rowOrder })), { pageSize }), n = `${rowOrder ?? 'normal'} order, page ${pageSize}`;
    same(`EKPO, all ${T.fields.length} fields, ${n}`, round('EKPO', sort('EKPO', await all(c.readTable('EKPO')))), round('EKPO', plain('EKPO')));
    if (pageSize > 7) same(`BSEG, all fields, ${n}`, round('BSEG', sort('BSEG', await all(c.readTable('BSEG')))), round('BSEG', plain('BSEG')));
    const s = await all(c.readTable('STXH', { fields: ['TDNAME', 'TDTITLE'] })); same(`long keys, ${n}`, [s.length, new Set(s.map(x => x.TDTITLE)).size], [400, 400]);
  }
  const small = new EccClient(new LocalTransport(rfc), { pageSize: 20 });
  same('negative amounts', (await all(small.readTable('BSEG', { fields: ['DMBTR'], where: "DMBTR < 0" }))).length, db.count('BSEG', { DMBTR: { op: '<', v: 0 } }));
  same('tolerance of 10 percent and more is not cut', (await all(client.readTable('EKPO', { fields: ['UEBTO'] }))).map(x => x.UEBTO).sort(), plain('EKPO', ['UEBTO']).map(x => x.UEBTO).sort());
  same('maxRows', (await all(small.readTable('BSEG', { maxRows: 45 }))).length, 45);
  same('where as an object', (await all(small.readTable('EKPO', { fields: ['EBELP'], where: { EBELN: ['4500000001', '4500000002'], EBELP: { op: '>=', v: '00030' } } }))).length, 4);
  same('ISO dates', (await all(new EccClient(new LocalTransport(rfc), { dates: 'iso' }).readTable('EKKO', { fields: ['AEDAT', 'KDATB'] })))[0], { AEDAT: '2026-01-10', KDATB: null });
  const long = Array.from({ length: 40 }, (_, i) => `EBELN = '${4500000000 + i}'`).join(' OR '); ok('OPTIONS lines', toOptions(long).every(l => l.TEXT.length <= 72) && toOptions(long).map(l => l.TEXT).join(' ') === long);
  same('EDID4 data is reported as unreadable', (await client.unreadable('EDID4')).map(u => u.field), ['SDATA']);
  same('count', await client.count('EKPO'), 300); await throws('count of an unknown table', /no row count/, () => client.count('NOSUCH'));

  // Programs, documents, usage
  const p = await client.readProgram('ZTEST'); same('source', [p.lines.join('\n'), p.title, p.createdBy, p.includes], [source, 'Test report', 'DEV1', ['ZTEST_TOP']]);
  same('72 character source', rfc.call('RPY_PROGRAM_READ', { PROGRAM_NAME: 'ZTEST' }).TABLES.SOURCE[2].LINE.length, 72);
  { // Functions, classes, texts, and what is SAP's own
    const w = new Db(path), put = (t, ...l) => l.forEach(r => w.insert(t, r)), k = 'ZCL_T'.padEnd(30, '='), fm = `FUNCTION z_demo.\n*"---\n*"*"Local Interface:\n*"  IMPORTING\n*"     VALUE(I_WERKS) TYPE  WERKS_D DEFAULT '1010'\n*"     REFERENCE(I_DAY) LIKE  SY-DATUM OPTIONAL\n*"  EXPORTING\n*"     VALUE(E_N) TYPE  I\n*"  TABLES\n*"      T_OUT STRUCTURE  MARD OPTIONAL\n*"  EXCEPTIONS\n*"      NOT_FOUND\n*"---\n  e_n = 1.\nENDFUNCTION.`;
    put('TFDIR', { FUNCNAME: 'Z_DEMO', PNAME: 'SAPLZDEMO', INCLUDE: '01', FMODE: 'R' }, { FUNCNAME: 'SAP_DEMO', PNAME: 'SAPLSDEMO', INCLUDE: '01' }); put('TFTIT', { SPRAS: 'E', FUNCNAME: 'Z_DEMO', STEXT: 'Demo' }); put('TRDIR', { NAME: 'LZDEMOU01', SUBC: 'I' }, { NAME: 'LSDEMOU01', SUBC: 'I', CNAM: 'SAP' }, ...['CU', 'CO', 'CI', 'CM001', 'CM00A'].map(x => ({ NAME: k + x, SUBC: 'I' })));
    put('TMDIR', { CLASSNAME: 'ZCL_T', METHODINDX: 1, METHODNAME: 'RUN' }, { CLASSNAME: 'ZCL_T', METHODINDX: 10, METHODNAME: 'STOP' }); put('DD02L', { TABNAME: 'ZZOTHER', AS4LOCAL: 'A', TABCLASS: 'TRANSP' }); pack([['*', 'Rates are firm.'], ['', 'No advance.'], ['*', 'Kripya jaldi bhejo.']]).forEach((CLUSTD, SRTF2) => put('STXL', { RELID: 'TX', TDOBJECT: 'EKKO', TDNAME: '4500000001', TDID: 'F01', TDSPRAS: 'E', SRTF2, CLUSTR: CLUSTD.length / 2, CLUSTD })); w.close();
    const c2 = new EccClient(new LocalTransport(open({ sources: new Map([['LZDEMOU01', fm], ...['CU', 'CO', 'CI', 'CM001', 'CM00A'].map(x => [k + x, `* ${x}`])]) }))), f = await c2.readFunction('Z_DEMO');
    same('function interface', [f.title, f.group, f.remote, f.importing, f.exporting, f.tables, f.exceptions, f.lines.at(-2)], ['Demo', 'ZDEMO', true, [{ name: 'I_WERKS', type: 'WERKS_D', optional: true, default: "'1010'" }, { name: 'I_DAY', type: 'SY-DATUM', optional: true, default: '' }], [{ name: 'E_N', type: 'I', optional: false, default: '' }], [{ name: 'T_OUT', type: 'MARD', optional: true, default: '' }], ['NOT_FOUND'], '  e_n = 1.']);
    same('class by method', (await c2.readClass('ZCL_T')).methods.map(m => [m.method, m.include.slice(30), m.lines[0]]), [['RUN', 'CM001', '* CM001'], ['STOP', 'CM00A', '* CM00A']]);
    same('texts', await c2.readTexts([{ object: 'EKKO', name: '4500000001', id: 'F01' }, { object: 'EKKO', name: '4500000002', id: 'F01' }]), ['Rates are firm. No advance.\nKripya jaldi bhejo.', null]); same('text not found gives a message', open().call('RFC_READ_TEXT', { TEXT_LINES: [{ TDOBJECT: 'EKKO', TDNAME: 'X', TDID: 'F01', TDSPRAS: 'E' }] }).TABLES.MESSAGES.length, 1);
    await throws('packed text in a table read', 'DATA_BUFFER_EXCEEDED', () => open().call('RFC_READ_TABLE', { QUERY_TABLE: 'STXL', FIELDS: [{ FIELDNAME: 'CLUSTD' }] })); await throws('source of a function of SAP', 'NOT_AUTHORIZED', () => c2.readFunction('SAP_DEMO')); await throws('source of a program of SAP', 'NOT_AUTHORIZED', () => c2.readProgram('LSDEMOU01')); await throws('unknown function', 'FUNCTION_NOT_FOUND', () => c2.readFunction('Z_NONE'));
    await throws('table without our field list', 'NOT_AUTHORIZED', () => open().call('RFC_READ_TABLE', { QUERY_TABLE: 'ZZOTHER' })); same('a cut key is found again', packedCandidates('*0', 2, 1).filter(v => v === 0).length, 1);
  }
  await throws('unknown program', 'NOT_FOUND', () => client.readProgram('ZNONE'));
  const po = rfc.call('BAPI_PO_GETDETAIL', { PURCHASEORDER: '4500000000' }); same('BAPI_PO_GETDETAIL', [po.EXPORTING.PO_HEADER.VENDOR, po.EXPORTING.PO_HEADER.VEND_NAME, po.TABLES.PO_ITEMS.length], ['0000100001', 'Shree Castings', 4]);
  same('companies', rfc.call('BAPI_COMPANYCODE_GETLIST').TABLES.COMPANYCODE_LIST, [{ COMP_CODE: '1000', COMP_NAME: 'Test company' }]);
  same('release', (await client.systemInfo()).RFCSAPRL, '740');
  ok('interface', rfc.call('RFC_GET_FUNCTION_INTERFACE', { FUNCNAME: 'RFC_READ_TABLE' }).TABLES.PARAMS.some(x => x.PARAMETER === 'OPTIONS' && x.PARAMCLASS === 'T'));
  const u = await client.usage(); same('workload keeps three months', u.workloadPeriod, ['202610', '202611']); same('call monitor period', u.callMonitorPeriod, ['202603', '202611']);
  same('call monitor adds up users', u.callMonitor.find(x => x.root === 'ME21N' && x.month === '202611'), { month: '202611', objectType: 'PROG', object: 'RM_MEPO_GUI', procedure: '', rootType: 'TRAN', root: 'ME21N', count: 10, lastUsed: '20261130' });
  ok('call monitor has no users', !JSON.stringify(u.callMonitor).includes('BUYER')); ok('batch user is background', u.workload.find(x => x.name === 'ZTEST').background);
  await throws('older workload is gone', 'NO_DATA_FOUND', () => rfc.call('SWNC_COLLECTOR_GET_AGGREGATES', { COMPONENT: 'TOTAL', PERIODTYPE: 'M', PERIODSTRT: '20260301' }));

  // Salaries stand in the payment tables
  for (const t of ['REGUH', 'PAYR']) { same(`${t} without salaries`, read(t, '', ['PERNR']).DATA.map(d => d.WA), ['00000000']); same(`${t} asked for salaries`, read(t, "PERNR <> '00000000'", ['PERNR']).DATA, []); }
  await throws('loans to workers', 'NOT_AUTHORIZED', () => read('ZHR_LOAN', '', []));

  // Locks: only through the function module, not as a table
  const enq = p => rfc.call('ENQUEUE_READ', p); same('all locks', [enq({ GUNAME: '' }).EXPORTING.NUMBER, enq({ GUNAME: '' }).TABLES.ENQ.map(x => x.GNAME)], [2, ['EKKO', 'MARA']]); same('locks of one record', enq({ GUNAME: '', GNAME: 'EKKO', GARG: '80045*' }).TABLES.ENQ.map(x => x.GUNAME), ['BUYER1']); same('without a user name one sees the own locks', enq({}).EXPORTING.NUMBER, 0); await throws('the lock structure is not a table', 'NOT_AUTHORIZED', () => read('SEQG3', '', []));

  // Extract and mask
  const time = '2026-12-23T10:00:00Z', key = 'a test key, not a real one', out = join(dir, 'facts'), list = ['LFA1', 'LFBK', 'LFB1', 'ADRP', 'KNA1', 'CDPOS', 'EKPO'];
  const man = await extract(client, out, { tables: list, time, mask: { key } }), file = t => readFileSync(join(out, `${t}.ndjson`), 'utf8'), rows = t => file(t).trim().split('\n').map(l => JSON.parse(l));
  ok('manifest', man.every(m => m.rows === m.expected && m.rows === rows(m.table).length && m.time === time && m.sha256 === createHash('sha256').update(readFileSync(join(out, m.file))).digest('hex')));
  const text = list.map(file).join(''), leaks = [...Object.values(P).flatMap(Object.values), 'Ganesh Pawar', 'GANESH PAWAR', '111122223333', '020-5550199'].filter(v => text.includes(v)); same('no personal value in the output', leaks, []);
  const [a, b, c] = rows('LFBK'); ok('equal stays equal, different stays different', a.BANKN === b.BANKN && a.BANKN !== c.BANKN && rows('LFA1')[0].STCD3 === rows('LFA1')[1].STCD3);
  const cp = rows('CDPOS'); ok('change documents use the same pseudonyms', cp.find(x => x.TABNAME === 'LFBK').TABKEY.endsWith(a.BANKN) && cp.find(x => x.FNAME === 'STCD3').VALUE_OLD === rows('LFA1')[0].STCD3 && cp.find(x => x.FNAME === 'KOINH').VALUE_NEW === a.KOINH);
  ok('company names are kept', rows('LFA1')[0].NAME1 === 'Shree Castings');
  same('without masking the copy is exact', (await extract(client, join(dir, 'raw'), { tables: ['LFBK'], time, mask: false }))[0].masked, []); same('exact rows', JSON.parse(readFileSync(join(dir, 'raw', 'LFBK.ndjson'), 'utf8').split('\n')[0]).BANKN, P.LFBK.BANKN);
  same('extract with a filter', (await extract(client, join(dir, 'part'), { tables: [{ name: 'EKPO', where: "EBELN = '4500000001'" }], time, mask: { key } }))[0].rows, 4);
  await throws('masking needs a key', /key/, () => extract(client, out, { tables: ['LFA1'], time }));
  const liar = new EccClient({ call: async (n, i) => { const x = rfc.call(n, i); if (n === 'EM_GET_NUMBER_OF_ENTRIES') x.TABLES.IT_TABLES[0].TABROWS++; return x; } });
  await throws('a wrong count stops the extract', /counts 301/, () => extract(liar, join(dir, 'liar'), { tables: ['EKPO'], time, mask: { key } })); ok('and leaves no file', !existsSync(join(dir, 'liar', 'EKPO.ndjson')) && !existsSync(join(dir, 'liar', 'EKPO.ndjson.partial')));
  ok('the manifest names what is missing', (await extract(client, join(dir, 'idoc'), { tables: ['EDID4', 'USR02'], time, mask: { key } })).map(m => m.omitted[0].field).join() === 'SDATA,PWDSALTEDHASH');

  // BAPIs, DataSources, IDocs
  await extraction({ ok, same, throws, dir, fill });
  if (process.argv[2]) { const at = new URL(`../systems/${process.argv[2]}/ecc.db`, import.meta.url).pathname, real = new Db(at, { readOnly: true }), x = createRfc(at); await against(real, x, { ok, same }, 40, ` in ${process.argv[2]}`); x.close(); real.close(); }

  // HTTP
  const server = await serve(rfc, 0), port = server.address().port, web = new EccClient(new HttpTransport(`http://127.0.0.1:${port}`));
  const raw = (headers, body, method = 'POST', url = '/rfc') => new Promise((yes, no) => { const q = request({ host: '127.0.0.1', port, method, path: url, headers }, s => { let t = ''; s.on('data', x => t += x).on('end', () => yes([s.statusCode, t])); }); q.on('error', no); q.end(body); });
  try {
    ok('listens on this computer only', server.address().address === '127.0.0.1');
    same('HTTP gives the same rows', await all(web.readTable('EKPO')), await all(client.readTable('EKPO'))); same('HTTP gives the same usage', await web.usage(), u);
    await throws('HTTP passes the exception on', 'NOT_AUTHORIZED', () => web.call('RFC_READ_TABLE', { QUERY_TABLE: 'USR02' }));
    const J = { 'content-type': 'application/json' };
    same('HTTP limits', [(await raw(J, 'x'.repeat(1.5e6)).catch(() => [413]))[0], (await raw(J, 'nonsense'))[0], (await raw({}, '{}'))[0], (await raw({ ...J, host: 'evil.example' }, '{}'))[0], (await raw({ ...J, origin: 'http://evil.example' }, '{}'))[0], (await raw({}, '', 'GET', '/'))[0]], [413, 400, 415, 403, 403, 404]);
  } finally { server.closeAllConnections(); server.close(); }
} finally { db.close(); rmSync(dir, { recursive: true, force: true }); }
console.log(`${good} checks passed, ${bad.length} failed`); process.exitCode = bad.length ? 1 : 0;
