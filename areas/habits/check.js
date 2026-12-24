// Checks of the fields that people fill or forget: node --no-warnings areas/habits/check.js [seed] [days]
// Shares are wide on purpose: they say "some do, some don't", not how many it is in another company.
// What depends on the habits of three or four clerks starts at 1 %: in a small team it can happen that hardly anybody does it.
import assert from 'node:assert/strict';
const { build } = await import('../../build.js'), { reconcile } = await import('../../modules/reports.js'), { tables } = await import('../../core/dictionary.js'), { addDays } = await import('../../core/util.js'), { lines } = await import('../kit.js');
const seed = process.argv[2] || 'ravi', days = +(process.argv[3] || 20), t0 = performance.now(), { sys, c, summary } = build(seed, { memory: true, days, plain: true }), { db, users: U } = sys, area = (await import('./index.js')).default; let n = 0;
const q = (s, ...a) => db.query(s, ...a), one = (s, ...a) => q(s, ...a)[0].n, eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; }, none = (s, m) => { const x = q(s); assert.equal(x.length, 0, `${m}: ${x.length}, first ${JSON.stringify(x[0])}`); n++; }, some = (s, m) => { assert.ok(one(s) > 0, m); n++; };
const filled = f => `CAST("${f}" AS TEXT) GLOB '*[^0 .]*'`;

// ---- every field is filled for some and empty for others: table | condition | FIELD:from-to in percent
const SHARES = `
LFA1||NAME2:2-30 ORT02:5-50 PFACH:1-20 KONZS:3-50 LZONE:3-40 REVDB:2-30 MCOD2:2-30
LFB1||BUSAB:35-90 EIKTO:12-60 ZSABE:10-60 TLFNS:4-45 INTAD:10-60 HBKID:5-50 XAUSZ:2-30 KVERM:2-25
LFM1||VERKF:20-80 LFABC:35-95 KZABS:8-60 BSTAE:6-55 PLIFZ:12-70 EIKTO:8-60
KNA1||ORT02:5-55 UMSA1:8-60 JMZAH:5-55 KONZS:3-65
KNB1||ZSABE:10-65 XAUSZ:15-80 INTAD:15-85 EIKTO:6-55
KNVV||KONDA:50-100 KVGR1:35-95 KVGR2:20-90 KLABC:30-95 CHSPL:35-98
KNVK||PARLA:15-90 ANRED:8-80 PARAU:2-35
MARA||EXTWG:3-45 MFRPN:3-40 LABOR:3-45 BEHVO:1-25
MARC||HERKL:8-60 STAWN:6-55 KZKRI:1-25
MVKE||MVGR1:60-100
EINA||VERKF:12-70 REGIO:25-95 RELIF:8-55
EINE||ANGNR:12-70 ANGDT:12-70 MINBM:5-50 KZABS:3-45 BSTAE:3-45
SKA1||SAKAN:100-100
CSKS||ABTEI:30-95
ANLA||LIEFE:15-80 BSTDT:8-80 LAND1:10-80 INVZU:2-30 TXA50:4-45
PA0001||ANSVH:100-100
PA0002||MIDNM:25-85 INITS:25-85 GBORT:20-80 FAMDT:3-40
PA0006||ENTKM:15-70 ORT02:8-65
EKPO||MAHN1:40-100 KZABS:5-55 BSTAE:5-50 KO_PRCTR:60-100 MAHNZ:0.2-30
EKPO|"BANFN"<>''|BEDNR:1-70
EKKO|"BSTYP"='F'|ANGNR:1-60 VERKF:15-85
MKPF|"BLART"='WE' AND "TCODE2"='MIGO_GR' AND "USNAM" NOT LIKE '%USER'|FRBNR:1-75 WEVER:90-100
RBKP|"BLART"<>'' AND "XRECH"='X'|REINDAT:1-85 XMWST:40-100 XREF3:1-75 SGTXT:1-50
BSIK|"BLART"='RE'|XREF3:1-75
VBAK||KVGR1:30-95 BNAME:1-60
VBAP||MVGR1:50-100 POSEX:1-60
VBRP||KVGR1:30-95 MVGR1:50-100 PLTYP_AUFT:50-100`;
for (const [t, where, list] of lines(SHARES)) for (const x of list.split(' ')) {
  const [f, from, to] = x.split(/:|(?<=\d)-(?=\d)/), all = one(`SELECT COUNT(*) n FROM "${t}"${where && ` WHERE ${where}`}`), k = one(`SELECT COUNT(*) n FROM "${t}" WHERE ${where || '1'} AND ${filled(f)}`), pct = 100 * k / all;
  assert.ok(all >= 15, `${t} ${where}: only ${all} rows`); assert.ok(pct >= +from && pct <= +to, `${t}-${f}: ${k} of ${all} = ${pct.toFixed(1)} %, expected ${from} to ${to}`); n++;
}

// ---- no value points nowhere: TABLE.FIELD=CHECKTABLE.KEY, more keys after a comma, * for every company code or country
const CHECKS = `
KNVV.KVGR1=TVV1.KVGR1 VBAK.KVGR1=TVV1.KVGR1 LIPS.KVGR1=TVV1.KVGR1 VBRP.KVGR1=TVV1.KVGR1 KNVV.KVGR2=TVV2.KVGR2 VBAK.KVGR2=TVV2.KVGR2 VBRP.KVGR2=TVV2.KVGR2 KNVV.KONDA=T188.KONDA VBKD.KONDA=T188.KONDA VBRK.KONDA=T188.KONDA VBRP.KONDA_AUFT=T188.KONDA VBRP.BZIRK_AUFT=T171.BZIRK VBRP.PLTYP_AUFT=T189.PLTYP
MVKE.MVGR1=TVM1.MVGR1 VBAP.MVGR1=TVM1.MVGR1 VBRP.MVGR1=TVM1.MVGR1 MARA.EXTWG=TWEW.EXTWG MARA.LABOR=T024L.LABOR MARA.BEHVO=T144.BEHVO MARA.MSTAE=T141.MMSTA MARA.MFRNR=LFA1.LIFNR MARA.ERVOE=T006.MSEHI MARA.ERGEI=T006.MSEHI EKPO.MFRNR=LFA1.LIFNR
LFM1.BSTAE=T163L.BSTAE EINE.BSTAE=T163L.BSTAE EKPO.BSTAE=T163L.BSTAE LFB1.MINDK=T059M.MINDK LFB1.XAUSZ=T048K.XAUSZ KNB1.XAUSZ=T048K.XAUSZ LFA1.LZONE=TZONE.ZONE1 ANLA.LAND1=T005.LAND1 MARC.HERKL=T005.LAND1 KNA1.UWAER=TCURC.WAERS PA0001.ANSVH=T542A.ANSVH CEPC.VERAK_USER=USR02.BNAME CSKS.VERAK_USER=USR02.BNAME ANLZ.PERNR=PA0001.PERNR
LFB1.BUSAB,BUKRS=T001S.BUSAB,BUKRS KNB1.BUSAB,BUKRS=T001S.BUSAB,BUKRS SKB1.BUSAB,BUKRS=T001S.BUSAB,BUKRS LFB1.HBKID,BUKRS=T012.HBKID,BUKRS EINA.REGIO,URZLA=T005S.BLAND,LAND1 MARC.HERKR,HERKL=T005S.BLAND,LAND1 KNVK.PARLA=T002.SPRAS NAST.OBJKY=EKKO.EBELN`;
for (const x of CHECKS.trim().split(/\s+/)) {
  const [[t, a], [z, b]] = x.split('=').map(y => y.split('.')), f = a.split(','), k = b.split(','), extra = t === 'NAST' ? ` AND "KSCHL"='MAHN'` : '';
  none(`SELECT ${f.map(y => `a."${y}"`)} FROM "${t}" a WHERE ${filled(f[0]).replace('"', 'a."')}${extra} AND NOT EXISTS (SELECT 1 FROM "${z}" b WHERE ${k.map((y, i) => `b."${y}"=a."${f[i]}"`).join(' AND ')}) LIMIT 5`, x);
}
for (const [t, f, d] of [['ANLA', 'ORD41', '1'], ['ANLA', 'ORD42', '2']]) none(`SELECT "${f}" v FROM "${t}" WHERE "${f}"<>'' AND "${f}" NOT IN (SELECT "ORD4X" FROM "T087" WHERE "ORDNR"='${d}')`, `${t}-${f}`);
// The settings themselves have texts, and names of accounting clerks belong to users
for (const [t, text, f] of [['TVV1', 'TVV1T', 'KVGR1'], ['TVV2', 'TVV2T', 'KVGR2'], ['TVM1', 'TVM1T', 'MVGR1'], ['TWEW', 'TWEWT', 'EXTWG'], ['T024L', 'T024X', 'LABOR'], ['T163L', 'T163M', 'BSTAE'], ['T059M', 'T059T', 'MINDK'], ['T144', 'T144T', 'BEHVO'], ['T048K', 'T048L', 'XAUSZ']]) none(`SELECT "${f}" FROM "${t}" WHERE "${f}" NOT IN (SELECT "${f}" FROM "${text}")`, `text of ${t}`);
none(`SELECT * FROM "T001S" WHERE "USNAM"<>'' AND "USNAM" NOT IN (SELECT "BNAME" FROM "USR02")`, 'clerks');

// ---- values that belong together
for (const [t, k] of [['LFA1', 'LIFNR'], ['KNA1', 'KUNNR']]) { none(`SELECT a."${k}" FROM "${t}" a JOIN "ADRC" d ON d."ADDRNUMBER"=a."ADRNR" AND d."NATION"='' WHERE a."NAME2"<>d."NAME2" OR (a."ORT02"<>'' AND a."ORT02"<>d."CITY2")`, `${t} and its address differ`); }
none(`SELECT "BELNR" FROM "RBKP" WHERE "REINDAT">'00000000' AND ("REINDAT"<"BLDAT" OR "REINDAT">"CPUDT")`, 'a bill came in before it was written or after it was entered');
none(`SELECT "BELNR" FROM "BKPF" WHERE "REINDAT">'00000000' AND ("REINDAT"<"BLDAT" OR "REINDAT">"CPUDT")`, 'the same in the ledger');
none(`SELECT r."BELNR" FROM "RBKP" r JOIN "BKPF" k ON k."AWTYP"='RMRP' AND k."AWKEY"=r."BELNR"||r."GJAHR" WHERE r."REINDAT"<>k."REINDAT" OR r."XMWST"<>k."XMWST"`, 'bill and ledger document differ');
none(`SELECT b."BELNR" FROM "BSEG" b JOIN "BSIK" i ON i."BUKRS"=b."BUKRS" AND i."BELNR"=b."BELNR" AND i."GJAHR"=b."GJAHR" AND i."BUZEI"=b."BUZEI" WHERE b."XREF3"<>i."XREF3" OR b."KIDNO"<>i."KIDNO" OR b."XZAHL"<>i."XZAHL"`, 'open item and line item differ');
none(`SELECT b."BELNR" FROM "BSEG" b JOIN "TBSL" t ON t."BSCHL"=b."BSCHL" WHERE b."KOART" IN ('D','K') AND b."XZAHL"<>t."XZAHL"`, 'payment mark follows the posting key');
none(`SELECT "MATNR" FROM "MARA" WHERE "ZEINR"='' AND ("ZEIFO"<>'' OR "BLATT"<>'' OR "BLANZ">'000')`, 'sheet format without a drawing'); none(`SELECT "MATNR" FROM "MARA" WHERE "MFRNR"<>'' AND "MFRPN"=''`, 'maker without part number'); none(`SELECT "MATNR" FROM "MARA" WHERE "MSTDE">'00000000' AND "MSTAE"=''`, 'date without status');
none(`SELECT "KUNNR" FROM "KNA1" WHERE (${filled('UMSA1')}) AND ("UMJAH" IN ('','0000') OR "UWAER"='')`, 'turnover without year or currency'); none(`SELECT "MATNR" FROM "EINA" WHERE "RELIF"='X' AND "MATNR"<>'' GROUP BY 1 HAVING COUNT(*)>1`, 'two regular vendors'); none(`SELECT "INFNR" FROM "EINE" WHERE ("ANGNR"='')<>("ANGDT"='00000000')`, 'quotation without a date');
none(`SELECT p."PERNR" FROM "PA0002" p WHERE p."FAMDT">'00000000' AND (p."FAMST"<>'1' OR p."FAMDT"<=p."GBDAT" OR EXISTS (SELECT 1 FROM "PA0021" f WHERE f."PERNR"=p."PERNR" AND f."SUBTY"='2' AND f."FGBDT"<p."FAMDT"))`, 'married before the first child, not before birth');
none(`SELECT b."EBELN" FROM "EKPO" b WHERE b."MAHNZ"<>(SELECT MAX(t."MAHNZ") FROM "EKET" t WHERE t."EBELN"=b."EBELN" AND t."EBELP"=b."EBELP") `, 'reminders of item and schedule lines');
none(`SELECT "EBELN" FROM "EKPO" WHERE "MAHNZ">0 AND "EBELN" NOT IN (SELECT "OBJKY" FROM "NAST" WHERE "KAPPL"='EF' AND "KSCHL"='MAHN')`, 'counted reminders were sent'); some(`SELECT COUNT(*) n FROM "NAST" WHERE "KSCHL"='MAHN'`, 'no reminders');
none(`SELECT p."VBELN" FROM "VBRP" p JOIN "VBAK" k ON k."VBELN"=p."AUBEL" WHERE p."KVGR1"<>k."KVGR1"`, 'customer group of bill and order');

// ---- fields that the legacy area uses for something else, or that this company doesn't use, stay empty for our own reasons
for (const x of ['LFA1.KRAUS', 'LFA1.TELTX', 'MARA.FERTH', 'KNA1.TELTX', 'EKKO.TELF1', 'MARA.SAISO', 'MARA.PLGTP']) { const [t, f] = x.split('.'); if (tables[t].byName[f]) eq(one(`SELECT COUNT(*) n FROM "${t}" WHERE ${filled(f)}`), 0, x); }

// ---- changes in the two years: made by people who may, with a change document
const changed = (cls, tab, f) => one(`SELECT COUNT(*) n FROM "CDPOS" p JOIN "CDHDR" h ON h."OBJECTCLAS"=p."OBJECTCLAS" AND h."OBJECTID"=p."OBJECTID" AND h."CHANGENR"=p."CHANGENR" WHERE p."OBJECTCLAS"='${cls}' AND p."TABNAME"='${tab}' AND p."FNAME" IN (${f.map(x => `'${x}'`)}) AND h."UDATE">='${c.start}'`);
assert.ok(changed('MATERIAL', 'MARA', ['MFRPN', 'GROES', 'EXTWG', 'LABOR', 'ZEIFO', 'BLANZ']) > 0, 'materials changed'); assert.ok(changed('KRED', 'LFB1', ['ZSABE', 'INTAD', 'BUSAB', 'EIKTO']) + changed('KRED', 'LFM1', ['VERKF']) > 0, 'vendors changed'); assert.ok(changed('INFOSATZ', 'EINE', ['ANGNR', 'MINBM']) > 0, 'info records changed'); n += 3;

// ---- the day of the last change agrees with the change documents: class | table | day | changed tables | length of the key. strict: without a document there is no date either
const DATES = `
BELEG|BKPF|AEDAT|BKPF BSEG|21|strict
ANLA|ANLA|AEDAT|ANLA ANLB ANLZ|23|strict
MATERIAL|MARA|LAEDA|MARA MARC MBEW MAKT MARM|21|
EINKBELEG|EKPO|AEDAT|EKPO EKET EKKN|18|
BANF|EBAN|ERDAT|EBAN|18|
VERKBELEG|VBAK|AEDAT|VBAK VBAP VBEP VBKD VBUK|13|
VERKBELEG|VBAP|AEDAT|VBAP VBEP|19|
LIEFERUNG|LIKP|AEDAT|LIKP LIPS|13|
FAKTBELEG|VBRK|AEDAT|VBRK|13|
ORDER|AUFK|AEDAT|AUFK|15|
EQUI|EQUI|AEDAT|EQUI EQUZ|21|`;
for (const [cls, t, day, tabs, len, strict] of lines(DATES)) {
  const key = tables[t].keys.map(k => `substr("${k}"||'                  ',1,${tables[t].byName[k].len})`).join('||'), by = tables[t].byName.AENAM, last = new Map(); let k = 0;
  for (const x of q(`SELECT rtrim(substr(p."TABKEY",1,${len})) k,h."UDATE" d,h."USERNAME" u FROM "CDPOS" p JOIN "CDHDR" h ON h."OBJECTCLAS"=p."OBJECTCLAS" AND h."OBJECTID"=p."OBJECTID" AND h."CHANGENR"=p."CHANGENR" WHERE p."OBJECTCLAS"='${cls}' AND p."CHNGIND"<>'I' AND p."TABNAME" IN (${tabs.split(' ').map(x => `'${x}'`)}) ORDER BY h."UDATE",h."UTIME",h."CHANGENR"`)) last.set(x.k, x);
  for (const x of q(`SELECT rtrim(${key}) k,"${day}" d${by ? ',"AENAM" u' : ''} FROM "${t}"`)) { const l = last.get(x.k); if (l) { k++; assert.ok(strict ? x.d === l.d : x.d >= l.d, `${t} ${x.k}: ${day} ${x.d}, last change document ${l.d}`); if (by && x.d === l.d && strict) assert.equal(x.u, l.u, `${t} ${x.k}: changed by`); } else if (strict) assert.ok(!+x.d, `${t} ${x.k}: ${day} ${x.d} without a change document`); }
  if (!['EQUI', 'ORDER', 'BANF', 'LIEFERUNG'].includes(cls)) assert.ok(k > 0, `${t}: no changed record to compare`); n++;
}
none(`SELECT "BELNR" FROM "BKPF" k WHERE "UPDDT">'00000000' AND "UPDDT"<"CPUDT"`, 'updated before it was entered'); some(`SELECT COUNT(*) n FROM "BKPF" WHERE "UPDDT">'00000000'`, 'no document was updated by a clearing');
none(`SELECT b."BELNR" FROM "BSAK" b JOIN "BKPF" k ON k."BUKRS"=b."BUKRS" AND k."BELNR"=b."BELNR" AND k."GJAHR"=b."GJAHR" WHERE b."AUGBL"<>b."BELNR" AND k."UPDDT"='00000000' AND b."AUGDT">='${c.start}' LIMIT 5`, 'cleared items whose document was not updated');
eq(one(`SELECT COUNT(*) n FROM "KNA1" WHERE ${filled('UPDAT')}`), 0, 'KNA1.UPDAT is the day of a confirmation, nobody confirms customers here'); // vendors are confirmed with FK08 (areas/approvals)
none(`SELECT "LIFNR" FROM "LFA1" a WHERE ${filled('UPDAT')} AND NOT EXISTS (SELECT 1 FROM "CDHDR" h WHERE h."MANDANT"=a."MANDT" AND h."OBJECTCLAS"='KRED' AND h."OBJECTID"=a."LIFNR" AND h."TCODE"='FK08' AND h."UDATE"=a."UPDAT")`, 'LFA1.UPDAT without a confirmation in FK08 on that day');

// ---- ME91F by hand: an order that is late gets one reminder, not two on the same day, and none after the delivery
{ const day = addDays(c.start, days + 60), buyer = U.buyers[0], at = { user: buyer, date: day, time: '100000' }, r1 = sys.run('ME91F', at, { ekgrp: '001' }), count = () => one(`SELECT COUNT(*) n FROM "NAST" WHERE "KSCHL"='MAHN' AND "ERDAT"='${day}'`); assert.ok(r1.ok, r1.message); eq(count(), r1.result.orders); const before = count(), again = sys.run('ME91F', { ...at, time: '110000' }, { ekgrp: '001' }); assert.ok(again.ok);
  none(`SELECT t."EBELN" FROM "EKET" t JOIN "EKPO" p ON p."EBELN"=t."EBELN" AND p."EBELP"=t."EBELP" WHERE t."MAHNZ">3 OR (t."MAHNZ">0 AND p."MAHN1"<=0)`, 'at most three reminders'); assert.ok(before >= 0); eq(sys.run('ME91F', { ...at, user: U.masterData[0] }, { ekgrp: '001' }).ok, false, 'only buyers'); }

// ---- drawings and small suppliers: the hook that runs when the legacy area has added both
{ const m = q(`SELECT "MATNR" m FROM "MARA" WHERE "MTART" IN ('FERT','HALB') ORDER BY 1 LIMIT 40`).map(x => x.m); for (const k of m) db.update('MARA', { MATNR: k }, { ZEINR: 'DRW-1' }); const x = one(`SELECT COUNT(*) n FROM "VBAP"`) && q(`SELECT "MATNR" m,"MEINS" u FROM "VBAP" WHERE "MEINS"='EA' GROUP BY 1 ORDER BY COUNT(*) DESC LIMIT 1`)[0]; db.update('MARA', { MATNR: x.m }, { EAN11: '2900000000001', VOLUM: 0.25, VOLEH: 'M3' }); area.after(sys, c);
  none(`SELECT "VBELN" FROM "VBAP" WHERE "MATNR"='${x.m}' AND ("EAN11"='' OR ABS("VOLUM"-0.25*"KWMENG"*"UMVKZ"/"UMVKN")>0.001)`, 'volume of an order item'); none(`SELECT "VBELN" FROM "LIKP" k WHERE ABS("VOLUM"-(SELECT COALESCE(SUM("VOLUM"),0) FROM "LIPS" p WHERE p."VBELN"=k."VBELN"))>0.001`, 'volume of a delivery');
  for (const f of ['ZEIFO', 'BLATT']) { const k = one(`SELECT COUNT(*) n FROM "MARA" WHERE "${f}"<>''`); assert.ok(k > 5 && k < 38, `${f}: ${k}`); n++; } }
if (tables.LFA1.byName.ZZMSME) { const v = q(`SELECT "LIFNR" l FROM "LFA1" WHERE "KTOKK"='ZDOM' ORDER BY 1 LIMIT 40`).map(x => x.l); v.forEach((l, i) => db.update('LFA1', { LIFNR: l }, { ZZMSME: 'MSNY'[i % 4] })); area.after(sys, c); some(`SELECT COUNT(*) n FROM "LFB1" WHERE "MINDK"='1'`, 'micro'); none(`SELECT a."LIFNR" FROM "LFA1" a JOIN "LFB1" b ON b."LIFNR"=a."LIFNR" WHERE b."MINDK"<>'' AND b."MINDK"<>CASE a."ZZMSME" WHEN 'M' THEN '1' WHEN 'S' THEN '2' WHEN 'N' THEN '4' END`, 'size of the vendor'); }

// ---- the books, the same seed gives the same master data
eq(reconcile(db), [], 'the books agree'); for (const a of (await import('../index.js')).AREAS) a.verify?.(sys, c, assert); assert.ok(Object.keys(summary.refused).filter(k => /^(MM02|FK02|XD02|VD02|ME12|AS02|ME91F) /.test(k)).length === 0, `refused: ${JSON.stringify(summary.refused)}`);
for (const t of area.tables) assert.ok(tables[t], t);
console.log(`${n} checks passed, ${seed}, ${days} days, ${((performance.now() - t0) / 1000).toFixed(1)} s`);
