// Does it all fit together? Each statistic, history and index is counted again here in another way than postings.js and dictionary.js built it.
import { readFileSync } from 'node:fs';
import { raw, tables } from '../../core/dictionary.js';
import { isView } from '../../core/views.js';
import { addDays, weekday, r2, r3 } from '../../core/util.js';
import { pages } from './dictionary.js';
import { before, SPECIAL, stockHistory } from './postings.js';
import { holidays } from '../edges/settings/calendar.js';
import { pointing, union } from './added.js';
const S = JSON.parse(readFileSync(new URL('sorting.json', import.meta.url))), LARGE = new Set(['ONR00']);

export function verify(sys, c, assert) {
  const { db } = sys, q = (s, ...a) => db.query(s, ...a), n = (s, ...a) => Object.values(q(s, ...a)[0])[0], none = (s, text) => { const x = q(s + ' LIMIT 3'); assert.deepEqual(x.map(r => ({ ...r })), [], text); }, near = (a, b, text, d = 0.02) => assert.ok(Math.abs((a || 0) - (b || 0)) <= d, `${text}: ${a} and ${b}`), any = t => n(`SELECT COUNT(*) FROM "${t}"`);
  if (!any('REPOSRC')) return; // a build without the last steps
  const run = []; const part = (name, f) => { const t = performance.now(); f(); run.push([name, Math.round(performance.now() - t)]); };

  part('dictionary', () => {
    none("SELECT DISTINCT k.TABNAME,k.CHECKTABLE FROM DD08L k LEFT JOIN DD02L t ON t.TABNAME=k.CHECKTABLE WHERE t.TABNAME IS NULL", 'every check table is a table');
    none("SELECT TABNAME,FIELDNAME FROM DD08L EXCEPT SELECT TABNAME,FIELDNAME FROM DD03L", 'every foreign key sits on a field'); none("SELECT TABNAME,FIELDNAME FROM DD05S EXCEPT SELECT TABNAME,FIELDNAME FROM DD08L", 'fields only for foreign keys');
    none("SELECT FORTABLE,FORKEY FROM DD05S WHERE FORKEY<>'*' EXCEPT SELECT TABNAME,FIELDNAME FROM DD03L", 'the fields of a foreign key exist');
    const of = new Map(q('SELECT TABNAME||char(124)||FIELDNAME k,COUNT(*) n,MAX(PRIMPOS) m FROM DD05S GROUP BY 1').map(x => [x.k, x])); let keys = 0; for (const x of q('SELECT TABNAME||char(124)||FIELDNAME k,TABNAME t,CHECKTABLE c FROM DD08L')) { const y = of.get(x.k), want = raw[x.c]?.fields.filter(f => f.key).length; if (y) { keys++; assert.equal(y.n, want, `${x.k}: one line for each key field of ${x.c}`); assert.equal(+y.m, want); } } assert.ok(keys > 5000, 'foreign keys with their fields');
    assert.equal(any('DD07L'), n("SELECT COUNT(*) FROM DD07T WHERE DDLANGUAGE='E'"), 'every fixed value has a text'); none("SELECT DOMNAME FROM DD01L WHERE VALEXI='X' EXCEPT SELECT DOMNAME FROM DD07L", 'fixed values where the domain says so');
    none("SELECT DISTINCT DEVCLASS FROM TADIR WHERE DEVCLASS <>'' EXCEPT SELECT DEVCLASS FROM TDEVC", 'every package exists'); none("SELECT ENTITYTAB FROM DD01L WHERE ENTITYTAB<>'' EXCEPT SELECT TABNAME FROM DD02L", 'value tables exist'); none("SELECT DOMNAME FROM DD04L WHERE DOMNAME<>'' EXCEPT SELECT DOMNAME FROM DD01L", 'domains of the data elements exist');
    const real = Object.values(tables).filter(t => !isView(t.name) && t.category !== 'INTTAB'); assert.equal(any('DD09L'), real.length, 'technical settings for every table'); none("SELECT TABNAME FROM DD09L WHERE PUFFERUNG<>'' AND BUFALLOW='N'", 'buffered only where it is allowed');
    none("SELECT SQLTAB,FIELDNAME FROM DD17S EXCEPT SELECT TABNAME,FIELDNAME FROM DD03L", 'index fields exist'); none("SELECT SQLTAB,INDEXNAME FROM DD12L EXCEPT SELECT SQLTAB,INDEXNAME FROM DD17S", 'no index without fields');
    none("SELECT DISTINCT SQLTAB FROM DD02L WHERE TABCLASS IN ('POOL','CLUSTER') AND SQLTAB<>'' AND LENGTH(SQLTAB)<=10 EXCEPT SELECT SQLTAB FROM DD06L", 'pools and clusters'); assert.ok(any('DDFTX') > 40000, 'labels'); assert.ok(any('DD03M') > 40000, 'view DD03M');
  });
  part('values', () => { const D = pages().domains, bad = []; for (const [t, on] of [...FILLED].map(t => [t, tables[t]])) for (const f of on?.fields || []) { const d = D[f.domain]; if (!d || !d[6].length || isView(t)) continue; const ok = v => v === '' || /^0*$/.test(String(v)) || d[6].some(([lo, hi]) => (hi ? String(v) >= lo && String(v) <= hi : String(v) === lo || (lo !== '' && +v === +lo))); for (const x of q(`SELECT DISTINCT "${f.name}" v FROM "${t}" LIMIT 300`)) if (!ok(x.v)) bad.push(`${t}-${f.name} ${x.v}`); } assert.deepEqual(bad, [], 'values the domain knows'); });

  part('calendar', () => {
    // The sets of closed days in the code, wherever they stand, against the factory calendars
    const read = f => readFileSync(new URL('../../' + f, import.meta.url), 'utf8'), set = (f, name) => new Set([...new RegExp(`\\b${name} = new Set\\((.*?)\\)[,;]`).exec(read(f))[1].matchAll(/'(\d{4,8})'/g)].map(x => x[1])), at = new Map(q('SELECT * FROM TFACS').map(x => [x.IDENT + x.JAHR, x])), open = (id, d) => at.get(id + d.slice(0, 4))['MON' + d.slice(4, 6)][+d.slice(6) - 1] === '1';
    const india = [['simulation/history.js', 'HOLIDAYS'], ['setup/staff.js', 'CLOSED'], ['areas/sales/document.js', 'CLOSED']].map(x => set(...x)), fixed = set('areas/controlling/germany.js', 'FIXED'), moving = set('areas/controlling/germany.js', 'CLOSED'); let days = 0;
    for (let d = '20241201'; d <= '20261130'; d = addDays(d, 1)) { days++; for (const s of india) assert.equal(open('IN', d), weekday(d) !== 0 && !s.has(d.slice(4)), `India ${d}`); assert.equal(open('I5', d), weekday(d) % 6 !== 0 && !india[0].has(d.slice(4)), `Head office ${d}`); assert.equal(open('DE', d), weekday(d) % 6 !== 0 && !fixed.has(d.slice(4)) && !moving.has(d), `Germany ${d}`); } assert.equal(days, 730);
    for (const x of q('SELECT IDENT i,JAHR y FROM THOCS')) assert.deepEqual(q('SELECT DATUM d FROM THOC WHERE IDENT=? AND DATUM LIKE ? ORDER BY 1', x.i, x.y + '%').map(r => r.d), holidays(x.i, +x.y).map(h => h.date).sort(), `holidays ${x.i} ${x.y}`);
  });

  part('settings', () => {
    none("SELECT m.BWART FROM MSEG m LEFT JOIN T156Q t ON t.MANDT=m.MANDT AND t.BWART=m.BWART AND t.SOBKZ=m.SOBKZ AND t.KZBEW=m.KZBEW AND t.KZVBR=m.KZVBR WHERE t.BWART IS NULL AND (m.BUSTM<>'' OR m.BUSTW<>'') AND m.BWART IN (SELECT BWART FROM T156)", 'every movement posted has its settings');
    none('SELECT DISTINCT BUSTW FROM T156X EXCEPT SELECT BUSTW FROM T156W', 'value strings have lines'); none("SELECT DISTINCT KOMOK FROM T156X EXCEPT SELECT KOMOK FROM T030 WHERE KTOSL='GBB'", 'account modifications have accounts'); none('SELECT DISTINCT KTOPL,KTOSL FROM T030 EXCEPT SELECT KTOPL,KTOSL FROM T030R', 'rules for every key');
    none("SELECT DISTINCT TXT30 FROM T077Z WHERE TXT30=''", 'texts'); none('SELECT DISTINCT PSTYV FROM VBAP EXCEPT SELECT PSTYV FROM TVPT', 'item categories'); none("SELECT DISTINCT ZUAWA FROM SKB1 WHERE ZUAWA<>'' EXCEPT SELECT ZUAWA FROM TZUN", 'sort keys of the accounts are explained'); none('SELECT MASSN,MASSG FROM T530 EXCEPT SELECT MASSN,MASSG FROM T530T', 'reasons');
  });
  part('system', () => {
    assert.equal(any('REPOSRC'), any('TRDIR')); assert.equal(any('PROGDIR'), any('TRDIR')); none("SELECT TRKORR FROM E070 WHERE TRKORR LIKE 'PRDK%' AND TRKORR>(SELECT MAX(TRKORR) FROM E070L)", 'the last number of transports'); none('SELECT PFNAME FROM TPFET EXCEPT SELECT PFNAME FROM TPFHT', 'profiles');
    none('SELECT u.BNAME,u.OBJCT,u.AUTH FROM USRBF2 u WHERE NOT EXISTS (SELECT 1 FROM UST04 p JOIN UST10S s ON s.MANDT=p.MANDT AND s.PROFN=p.PROFILE WHERE p.MANDT=u.MANDT AND p.BNAME=u.BNAME AND s.OBJCT=u.OBJCT AND s.AUTH=u.AUTH)', 'the user buffer holds only what the profiles give'); none('SELECT u.BNAME FROM USR04 u WHERE u.NRPRO<>(SELECT COUNT(*) FROM UST04 p WHERE p.MANDT=u.MANDT AND p.BNAME=u.BNAME)', 'number of profiles');
    assert.equal(any('TST01'), any('TSP01')); none('SELECT DNAME FROM TST01 EXCEPT SELECT RQO1NAME FROM TSP01', 'spool data'); none('SELECT ADDRNUMBER FROM ADRV EXCEPT SELECT ADDRNUMBER FROM ADRC', 'addresses in use'); none("SELECT OBJCT,AUTH FROM USR12 EXCEPT SELECT OBJCT,AUTH FROM UST12", 'authorizations'); none('SELECT DISTINCT SERVER FROM TSLE4 EXCEPT SELECT APPLSERVER FROM RZLLITAB', 'servers');
    none('SELECT RCVPRN,MESTYP FROM EDP12 EXCEPT SELECT RCVPRN,MESTYP FROM EDP13', 'partners of message control'); none('SELECT BEG FROM SDBAH WHERE ENDE<=BEG', 'backups end after they begin');
  });

  part('stock', () => {
    for (const s of SPECIAL) { const [h, , keys, f, cur, vm] = s, { now, rows } = stockHistory(db, s); assert.equal(any(h), rows.length, h); const last = new Map(); for (const x of q(`SELECT * FROM ${h} ORDER BY LFGJA,LFMON`)) last.set(keys.map(k => x[k]).join('|'), x);
      for (const x of q(`SELECT * FROM ${cur} WHERE SOBKZ='${s[1]}'`)) { const k = keys.map(y => x[y]).join('|'), at = now.get(k); if (!at) continue; near(x[f], r3(at.n), `${cur} ${k} against its movements`, 0.002); const y = last.get(k); if (y && y.LFGJA + y.LFMON === before(x.LFGJA + x.LFMON)) near(y[f], x[vm], `${h} ${k} against the period before in ${cur}`, 0.002); } }
    near(n('SELECT SUM(SLLAB) FROM MSSL'), n("SELECT SUM(LBLAB) FROM MSLB WHERE SOBKZ='O'"), 'MSSL'); near(n('SELECT SUM(SQLAB) FROM MSSQ'), n('SELECT SUM(PRLAB) FROM MSPR'), 'MSSQ');
  });
  part('statistics', () => {
    assert.equal(n('SELECT SUM(ABEST) FROM S011') || 0, n("SELECT COUNT(*) FROM EKKO WHERE BSTYP='F' AND LOEKZ='' AND LIFNR<>''"), 'orders in S011'); assert.equal(n('SELECT SUM(ABSTP) FROM S011') || 0, n("SELECT COUNT(*) FROM EKPO p JOIN EKKO k ON k.MANDT=p.MANDT AND k.EBELN=p.EBELN WHERE k.BSTYP='F' AND k.LOEKZ='' AND k.LIFNR<>'' AND p.LOEKZ=''"), 'items in S011');
    near(n('SELECT SUM(NETWR) FROM S011'), n("SELECT SUM(p.NETWR*k.WKURS) FROM EKPO p JOIN EKKO k ON k.MANDT=p.MANDT AND k.EBELN=p.EBELN WHERE k.BSTYP='F' AND k.LOEKZ='' AND k.LIFNR<>'' AND p.LOEKZ=''"), 'order value in S011', 0.01 * any('S011') + 0.02); near(n('SELECT SUM(REWRT) FROM S011'), n("SELECT SUM(CASE h.SHKZG WHEN 'S' THEN h.DMBTR ELSE -h.DMBTR END) FROM EKBE h JOIN EKKO k ON k.MANDT=h.MANDT AND k.EBELN=h.EBELN WHERE h.VGABE='2' AND k.LIFNR<>''"), 'invoice value in S011', 0.01 * any('S011') + 0.02);
    near(n('SELECT SUM(PSMNG) FROM S021'), n("SELECT SUM(p.PSMNG) FROM AFPO p JOIN AUFK a ON a.MANDT=p.MANDT AND a.AUFNR=p.AUFNR JOIN AFKO k ON k.MANDT=p.MANDT AND k.AUFNR=p.AUFNR WHERE a.AUTYP='10' AND p.MATNR<>'' AND p.DWERK<>'' AND k.GLTRP>'00000000'"), 'order quantities in S021');
    const s26 = new Map(q('SELECT AUFNR a,SUM(ENWRT) w FROM S026 GROUP BY 1').map(x => [x.a, x.w])); for (const x of q("SELECT r.AUFNR a,SUM(CASE r.SHKZG WHEN 'S' THEN -r.ENWRT ELSE r.ENWRT END) w FROM RESB r WHERE r.XLOEK='' AND r.MATNR<>'' AND r.AUFNR<>'' GROUP BY 1")) if (s26.has(x.a)) near(s26.get(x.a), x.w, `withdrawals of order ${x.a} in S026`, 1);
    if (any('S039')) { assert.equal(any('S039'), any('S031')); near(n('SELECT SUM(WAGBB) FROM S039'), n('SELECT SUM(WAGBB) FROM S031'), 'S039', 1); }
    assert.equal(any('AFVU'), any('AFVC'));
  });
  part('check tables', () => {
    // Tables the dictionary learned late: whatever our data uses stands in its check table, and names have their entry
    for (const t of S.added.filter(x => x.filled).flatMap(x => x.tables.split(' '))) {
      const key = tables[t].fields.filter(f => f.key && f.name !== 'MANDT' && f.name !== 'CLIENT'); if (key.length !== 1 || LARGE.has(t)) continue; const have = new Set(q(`SELECT "${key[0].name}" v FROM "${t}"`).map(x => x.v)), from = pointing(t); if (!from.length || !have.size) continue;
      const lack = q(`SELECT v FROM (${union(t)}) ORDER BY 1`).filter(x => !have.has(x.v)); assert.deepEqual(lack.map(x => x.v), [], `${t}: values in use that are not in the table (${from.map(x => x.join('-')).join(', ')})`);
    }
    for (const [t, k, x] of [['TTZZT', 'TZONE', 'TTZZ'], ['TJ03T', 'OBTYP', 'TJ03'], ['TSACT', 'COMM_TYPE', 'TSAC'], ['T411T', 'VERWE', 'T411'], ['TC30T', 'VERWE', 'TC30'], ['TC20T', 'PARID', 'TC20'], ['TC21T', 'VGWTS', 'TC21'], ['T415T', 'STLST', 'T415S'], ['T582S', 'INFTY', 'T582A'], ['T778T', 'INFTY', 'T777T'], ['T500T', 'MOLGA', 'T500L'], ['TQ15T', 'KATALOGART', 'TQ15'], ['TSABT', 'ABTNR', 'TSAB']]) none(`SELECT ${k} FROM ${x} EXCEPT SELECT ${k} FROM ${t}`, `${x} has its texts in ${t}`);
    none("SELECT VRGNG FROM TJ01T EXCEPT SELECT VRGNG FROM TJ01", 'texts of business transactions'); none("SELECT DISTINCT OBJNR FROM JSTO EXCEPT SELECT OBJNR FROM ONR00", 'every object with a status has its number'); none("SELECT DISTINCT OTYPE,OBJID FROM HRP1000 EXCEPT SELECT OTYPE,OBJID FROM PLOGI", 'index of the organization'); none("SELECT DISTINCT OBJTY,OBJID FROM CRHD EXCEPT SELECT OBJTY,OBJID FROM CRID", 'work centers');
    assert.equal(any('BSIM'), n("SELECT COUNT(*) FROM BSEG WHERE KOART='M' AND MATNR<>''"), 'every material line has its index'); near(n("SELECT SUM(CASE SHKZG WHEN 'S' THEN DMBTR ELSE -DMBTR END) FROM BSIM"), n("SELECT SUM(CASE SHKZG WHEN 'S' THEN DMBTR ELSE -DMBTR END) FROM BSEG WHERE KOART='M' AND MATNR<>''"), 'value of the material lines', 1);
    none("SELECT i.BUKRS,i.BELNR FROM BSIP i LEFT JOIN BKPF k ON k.MANDT=i.MANDT AND k.BUKRS=i.BUKRS AND k.BELNR=i.BELNR AND k.GJAHR=i.GJAHR AND k.XBLNR=i.XBLNR WHERE k.BELNR IS NULL", 'references of vendor invoices'); none("SELECT DISTINCT BUKRS,FSTAG FROM SKB1 WHERE FSTAG<>'' EXCEPT SELECT t.BUKRS,f.FSTAG FROM T004F f JOIN T001 t ON t.MANDT=f.MANDT AND t.FSTVA=f.BUKRS", 'field status groups');
    none("SELECT s.KTOPL,s.SAKNR FROM SKA1 s LEFT JOIN T077S g ON g.MANDT=s.MANDT AND g.KTOPL=s.KTOPL AND g.KTOKS=s.KTOKS AND s.SAKNR BETWEEN g.VONNR AND g.BISNR WHERE s.KTOKS<>'' AND g.KTOKS IS NULL", 'accounts lie in the range of their group'); none("SELECT TPLNR FROM IFLOT WHERE TPLKZ='RP' AND LENGTH(TPLNR) NOT IN (4,7,10,14)", 'functional locations follow their structure');
    none("SELECT a.QMNUM FROM QMMA a LEFT JOIN QMSM s ON s.MANDT=a.MANDT AND s.QMNUM=a.QMNUM AND s.MANUM=a.MANUM AND s.ERLNAM=a.ERNAM AND s.ERLDAT=a.ERDAT WHERE s.QMNUM IS NULL", 'an activity belongs to a completed task'); none("SELECT DISTINCT MNGRP,MNCOD FROM QMMA EXCEPT SELECT CODEGRUPPE,CODE FROM QPCD WHERE KATALOGART='A'", 'codes of the activities');
  });
  part('documents', () => {
    none("SELECT e.EBELN,e.EBELP FROM EIPA e LEFT JOIN EKPO p ON p.MANDT=e.MANDT AND p.EBELN=e.EBELN AND p.EBELP=e.EBELP AND p.INFNR=e.INFNR AND p.NETPR=e.PREIS WHERE p.EBELN IS NULL", 'price history'); for (const x of q("SELECT e.EBELN,e.LPREI*1.0/e.LPEIN*p.MENGE*p.UMREZ/p.UMREN a,p.NETWR*k.WKURS b,p.MENGE*p.UMREZ/p.UMREN m,e.LPEIN d FROM EIPA e CROSS JOIN EKPO p ON p.MANDT=e.MANDT AND p.EBELN=e.EBELN AND p.EBELP=e.EBELP CROSS JOIN EKKO k ON k.MANDT=p.MANDT AND k.EBELN=p.EBELN WHERE p.LOEKZ='' LIMIT 4000")) near(x.a, x.b, `price per base unit times quantity, order ${x.EBELN}`, 0.006 * x.m / x.d + 0.02 + Math.abs(x.b) * 1e-4);
    const serv = new Map(q('SELECT PACKNO p,SUM(NETWR) w FROM ESKN GROUP BY 1').map(x => [x.p, x.w])); for (const x of q("SELECT PACKNO p,NETWR w FROM EKPO WHERE PSTYP='9' AND PACKNO<>'0000000000'")) if (serv.has(x.p)) near(serv.get(x.p), x.w, `service value by account, package ${x.p}`, 0.05); none('SELECT HPACKNO FROM ESKL GROUP BY 1 EXCEPT SELECT PACKNO FROM ESKN', 'service lines');
    none("SELECT v.VBELN FROM VKDFS v JOIN VBUK u ON u.MANDT=v.MANDT AND u.VBELN=v.VBELN WHERE NOT (v.FKTYP='L' AND u.FKSTK IN ('A','B') OR v.FKTYP='A' AND u.FKSAK IN ('A','B'))", 'due for billing'); none("SELECT v.VBELN FROM VEPVG v WHERE NOT EXISTS (SELECT 1 FROM VBUP u WHERE u.MANDT=v.MANDT AND u.VBELN=v.VBELN AND u.LFSTA IN ('A','B'))", 'due for delivery');
    none('SELECT a.KUNNR FROM KNKA a WHERE a.KLIMG<(SELECT SUM(k.KLIMK) FROM KNKK k WHERE k.MANDT=a.MANDT AND k.KUNNR=a.KUNNR)', 'total credit limit'); none('SELECT t.BUKRS,t.BLNRF FROM TABA t LEFT JOIN BKPF k ON k.MANDT=t.MANDT AND k.BUKRS=t.BUKRS AND k.BELNR=t.BLNRF AND k.GJAHR=t.AFBLGJ WHERE k.BELNR IS NULL', 'documents of the depreciation runs');
    near(n('SELECT SUM(FWSTE) FROM VBSET'), n('SELECT SUM(ABS(WMWST)) FROM VBSEGK'), 'parked tax'); none("SELECT s.ABKRS FROM T569V v JOIN T569U s ON s.MANDT=v.MANDT AND s.ABKRS=v.ABKRS GROUP BY s.ABKRS HAVING MAX(s.PABRJ||s.PABRP)<>MAX(v.PABRJ||v.PABRP)", 'last payroll run');
    none("SELECT m.MATNR FROM MSTA m LEFT JOIN MARA a ON a.MANDT=m.MANDT AND a.MATNR=m.MATNR WHERE a.MATNR IS NULL", 'material status');
  });
  return run;
}
// Tables this area fills by itself
export const FILLED = new Set([...S.filled, ...S.added.filter(x => x.filled)].flatMap(x => x.tables.split(' ')));
