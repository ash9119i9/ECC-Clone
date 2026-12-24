// Vendors, customers and materials taken over from the old system in 2014, with the habits of that system. And fields that people use for something else.
import { addDays, pad, r2 } from '../../core/util.js';
import { build } from '../../landscape/abap/catalogue.js';
import { put, range } from '../kit.js';

const FIRM = 'SHRI GANESH|OM SAI|NEW BHARAT|JAI HIND|MAHALAXMI|SARASWATI|ANAND|POPULAR|BOMBAY|DECCAN|WESTERN|UNIQUE|PERFECT|MODERN|GLOBE|NATIONAL|ROYAL|SWASTIK|BALAJI|AMBIKA|VIJAY|PRAKASH|ASHOKA|SUPREME|HINDUSTAN|KRISHNA|DURGA|PIONEER|STANDARD|UNIVERSAL'.split('|');
const TRADE = 'ENGG WORKS|TRADERS|STEEL CENTRE|FOUNDRY|TRANSPORT CO|ELECTRICALS|HARDWARE STORES|INDUSTRIES|TOOLS & DIES|PACKAGING|BEARING HOUSE|CARRIERS|PAINTS|RUBBER PRODUCTS|FABRICATORS|SALES CORPN|AGENCIES|MACHINE TOOLS'.split('|');
const TOWN = [['POONA', '27'], ['BOMBAY', '27'], ['BARODA', '24'], ['NASIK', '27'], ['BELGAUM', '29'], ['MADRAS', '33'], ['KOLHAPUR', '27'], ['PUNE', '27'], ['THANE (W)', '27'], ['SANGLI', '27'], ['BANGALORE', '29'], ['AHMEDABAD.', '24']];
const DUMMY = { LFA1: ['TEST VENDOR', 'DUMMY VENDOR FOR FREIGHT', 'XXXX', 'AAAA', 'ABC', 'VENDOR 1', 'CASH PURCHASE - DO NOT PAY', 'test ramesh'], KNA1: ['TEST CUSTOMER', 'DUMMY DEALER', 'XYZ', 'CASH SALE OLD', 'dealer 2'], MARA: ['TEST MATERIAL', 'DUMMY FOR FREIGHT', 'xxx', 'ZZZ', 'test 123', 'DUMMY ITEM CAPEX'] };
const GOODS = 'CI CASTING |MS PLATE |MS ROUND DIA |BOLT HEX M|NUT M|WASHER |PACKING RING |BEARING 6|V BELT A-|PAINT RAL |WELDING ROD |CARTON |PUMP SET |MOTOR HP |COPPER WIRE SWG |GREASE |CUTTING OIL |O RING |SHAFT EN8 '.split('|');
const chars = 'ABCDEFGHIJKLMNPRSTUVWXYZ';

// Numbers 1000 to 9999 were the vendor numbers of the old system.
export function oldVendors(sys, c) {
  const { db } = sys, r = sys.rng.fork('legacy/vendors'), L = sys.legacy ??= { truth: [] }, base = sys.master.vendors, taken = new Set(base.map(v => v.name.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 14))), n = r.int(150, 290); let nr = 1000 + r.int(0, 30), adr = 5000;
  put(sys, 'T077K', { ...db.one('T077K', { KTOKK: 'ZDOM' }), KTOKK: 'ZOLD', NUMKR: '02' }); range(sys, 'KREDITOR', '02', '0000001000', '0000009999', { ext: 'X' });
  const known = new Set((sys.truth ?? []).filter(t => /VENDOR/.test(t.kind)).flatMap(t => t.key.split('+'))), firms = r.shuffle(base.filter(v => !v.oneTime && v.land === 'IN' && !known.has(v.lifnr))).slice(0, r.int(8, 18)), dummies = r.shuffle([...DUMMY.LFA1]).slice(0, r.int(4, 7)), list = [];
  for (let i = 0; i < n; i++) {
    const LIFNR = pad(nr += r.weighted([[1, 6], [2, 3], [r.int(5, 40), 1]]), 10), [ORT01, reg] = r.pick(TOWN); let NAME1, kind = 'old', same;
    if (i < firms.length) { same = firms[i]; kind = 'same'; NAME1 = `${same.name.toUpperCase().slice(0, 23).trim()} USE ${+same.lifnr}`; } else if (i < firms.length + dummies.length) { kind = 'dummy'; NAME1 = dummies[i - firms.length]; }
    else { let k; do { NAME1 = `${r.pick(FIRM)} ${r.pick(TRADE)}${r.chance(.25) ? ' ' + r.pick(['PVT LTD', 'P LTD', '& CO', '(REGD)']) : ''}`; k = NAME1.replace(/[^A-Z]/g, '').slice(0, 14); } while (taken.has(k + ORT01) || taken.has(k)); taken.add(k + ORT01); if (r.chance(.09)) NAME1 = r.pick([`** DO NOT USE ** ${NAME1}`, `(BLOCKED) ${NAME1}`, `${NAME1} - OLD`, `*${NAME1}`]); }
    const gst = kind === 'old' && r.chance(.5) ? `${reg}${Array.from({ length: 5 }, () => r.pick([...chars])).join('')}${pad(r.int(1, 9999), 4)}${r.pick([...chars])}1Z${r.int(1, 9)}` : '', d = addDays('20140303', r.int(0, 6)), stop = kind === 'dummy' ? r.chance(.2) : r.chance(.6), REGIO = base[0] ? r.pick(base).town?.regio ?? '13' : '13';
    list.push({ LIFNR, NAME1: NAME1.slice(0, 35), ORT01, REGIO, gst, d, stop, kind, same, old: r.pick(['S', 'V', 'K']) + pad(r.int(1, 9999), 4), adr: pad(++adr, 10), del: stop && r.chance(.5) });
  }
  // The few with old open items must be there from the first day.
  L.oldVendors = list; L.oldOpen = r.shuffle(list.filter(v => v.kind === 'old' && !v.stop)).slice(0, r.int(5, 12)); for (const v of L.oldOpen) vendorRows(sys, v);
}
function vendorRows(sys, v) {
  const { db } = sys, up = v.NAME1.toUpperCase(); db.insert('LFA1', { LIFNR: v.LIFNR, KTOKK: 'ZOLD', LAND1: 'IN', NAME1: v.NAME1, ORT01: v.ORT01, REGIO: v.REGIO, SORTL: v.old, SPRAS: 'E', ADRNR: v.adr, MCOD1: up.slice(0, 25), MCOD3: v.ORT01, STCD3: v.gst, ERDAT: v.d, ERNAM: sys.users.batch, SPERR: v.stop ? 'X' : '', LOEVM: v.del ? 'X' : '', ZZOLDNR: v.old });
  db.insert('LFB1', { LIFNR: v.LIFNR, BUKRS: '1000', AKONT: '0000160000', ZTERM: 'Z030', FDGRV: 'A1', ERDAT: v.d, ERNAM: sys.users.batch, ALTKN: v.old, SPERR: v.stop ? 'X' : '' }); put(sys, 'ADRC', { ADDRNUMBER: v.adr, DATE_FROM: '00010101', DATE_TO: '99991231', NAME1: v.NAME1, CITY1: v.ORT01, COUNTRY: 'IN', REGION: v.REGIO, LANGU: 'E', SORT1: v.old });
}
export function oldOpenItems(sys, c) {
  const { db } = sys, L = sys.legacy, r = sys.rng.fork('legacy/openitems'), eve = addDays(c.start, -1), retained = db.one('T030', { KTOPL: c.ktopl, KTOSL: 'BIL' }).KONTS;
  for (const v of L.oldOpen) { const budat = addDays('20240401', r.int(0, 90)), x = sys.run('FB60', { user: sys.users.batch, date: eve, time: '041000' }, { bukrs: '1000', lifnr: v.LIFNR, bldat: addDays(budat, -r.int(300, 3000)), budat, xblnr: 'OLD' + r.int(100, 99999), bktxt: 'Old balance 2014', opening: true, zlspr: 'A', items: [{ hkont: retained, wrbtr: r2(r.int(4, 900) * 100 + r.int(0, 99) / 100) }] }); if (!x.ok) throw new Error('old vendor item: ' + x.message); }
}
export function restOfMaster(sys, c) {
  const { db } = sys, L = sys.legacy, r = sys.rng.fork('legacy/rest'), open = new Set(L.oldOpen); L.truth = []; for (const v of L.oldVendors) if (!open.has(v)) vendorRows(sys, v);
  // Customers with letters in the number
  const dummies = r.shuffle([...DUMMY.KNA1]).slice(0, r.int(2, 4)); L.oldCustomers = []; let nr = 100;
  for (let i = r.int(70, 150); i > 0; i--) {
    const KUNNR = 'D' + pad(nr += r.int(1, 9), 4), dummy = i <= dummies.length, [ORT01] = r.pick(TOWN), NAME1 = dummy ? dummies[i - 1] : `${r.chance(.1) ? '** CLOSED ** ' : ''}${r.pick(FIRM)} ${r.pick(['PUMP HOUSE', 'MACHINERY STORES', 'AGRO SERVICE', 'TRADING CO', 'ELECTRIC STORES', 'KRISHI SEVA KENDRA', 'PIPES & PUMPS'])}`.slice(0, 35), d = addDays('20140303', r.int(0, 6));
    db.insert('KNA1', { KUNNR, KTOKD: '0001', LAND1: 'IN', NAME1, ORT01, REGIO: '13', SORTL: KUNNR, SPRAS: 'E', MCOD1: NAME1.toUpperCase().slice(0, 25), MCOD3: ORT01, ERDAT: d, ERNAM: sys.users.batch, AUFSD: r.chance(.5) ? '01' : '', LOEVM: r.chance(.2) ? 'X' : '' }); L.oldCustomers.push({ KUNNR, NAME1, ORT01, dummy });
  }
  // Materials with the numbers of the old system. Its codes had several styles.
  const groups = db.query('SELECT MATKL m FROM T023 ORDER BY 1').map(x => x.m), real = sys.master.materials, dm = r.shuffle([...DUMMY.MARA]).slice(0, r.int(3, 6)), style = [() => `M-${r.int(1000, 9999)}`, () => `${pad(r.int(10, 48), 2)}-${pad(r.int(1, 999), 3)}-${pad(r.int(1, 99), 3)}`, () => `RM/${r.pick(['CI', 'MS', 'SS', 'GM'])}/${pad(r.int(1, 9999), 4)}`, () => `OLD${r.int(10000, 99999)}`, () => String(r.int(100000, 999999)).padStart(18, '0')]; L.oldMaterials = [];
  for (let i = r.int(320, 640); i > 0; i--) {
    const MATNR = r.pick(style)(); if (db.count('MARA', { MATNR })) continue; const dummy = i <= dm.length, to = !dummy && r.chance(.12) ? r.pick(real) : null, text = dummy ? dm[i - 1] : to ? `USE ${+to.matnr} ${to.txt ?? ''}` : `${r.chance(.08) ? r.pick(['** DO NOT USE ** ', 'BLOCKED ', '#']) : ''}${r.pick(GOODS)}${r.int(2, 480)}${r.pick(['', '', ' MM', ' - NEW', ' (IMP)'])}`, weight = r.chance(.3) ? r2(r.int(1, 900) / 10) : 0;
    const MEINS = r.weighted([['EA', 10], ['KG', 3], ['M', 1], ['SET', 1], [db.count('T006', { MSEHI: 'ZNO' }) ? 'ZNO' : 'EA', 1]]), GEWEI = weight ? r.weighted([['KG', 8], ['', 1], ['EA', 1]]) : '', d = addDays('20140303', r.int(0, 8));
    db.insert('MARA', { MATNR, ERSDA: d, ERNAM: sys.users.batch, VPSTA: 'K', PSTAT: 'K', MTART: r.weighted([['ROH', 5], ['ERSA', 5], ['VERP', 1], ['HIBE', 1]]), MBRSH: 'M', MATKL: r.chance(.25) ? '' : r.chance(.3) && groups.includes('009') ? '009' : r.pick(groups), MEINS, BRGEW: weight, NTGEW: weight, GEWEI, LVORM: r.chance(.35) ? 'X' : '', BISMT: r.chance(.7) ? MATNR.replace(/^0+/, '') : '' }); db.insert('MAKT', { MATNR, SPRAS: 'E', MAKTX: text.slice(0, 40).trim(), MAKTG: text.toUpperCase().slice(0, 40).trim() });
    L.oldMaterials.push({ MATNR, text, dummy, weight, GEWEI, to });
  }
}

/* Fields with another meaning than SAP's. A field somebody else has filled is left alone. [table, field, what it holds, an SQL value, share in percent, only for these rows] */
const MISUSE = [
  ['LFA1', 'TELX1', 'the mobile number of the contact person. SAP means the telex number', "'9'||printf('%09d', (CAST(LIFNR AS INTEGER)*7919+13) % 1000000000)", 41, "KTOKK<>'ZOLD'"], ['LFA1', 'KRAUS', 'the rating of purchasing, A to D. SAP means the number at the credit agency', "substr('AABBBCD', 1+CAST(LIFNR AS INTEGER)%7, 1)", 62, "KTOKK<>'ZOLD'"], ['LFA1', 'TELTX', 'the name of the contact person. SAP means the teletex number', "substr('PATIL KULKARNISHINDE  DESAI   MR RAO  JOSHI   ', 1+8*(CAST(LIFNR AS INTEGER)%6), 8)", 35, "KTOKK<>'ZOLD'"],
  ['MARA', 'WRKST', 'the rack in the stores. SAP means the basic material', "'R'||printf('%02d', CAST(substr(MATNR,-4) AS INTEGER)%38+1)||'-'||substr('ABCDE',1+CAST(substr(MATNR,-3) AS INTEGER)%5,1)", 38, "MTART='ERSA'"], ['MARA', 'FERTH', 'the drawing revision, and since 2019 the HSN code. SAP means the production memo', "CASE WHEN ERSDA<'20190101' THEN 'REV '||(CAST(substr(MATNR,-2) AS INTEGER)%6) ELSE '8413'||printf('%04d',CAST(substr(MATNR,-3) AS INTEGER)%90*10) END", 55, "MTART IN ('ROH','FERT','HALB')"],
  ['MARA', 'BISMT', 'two kinds of old numbers: the number of the old system (01-234-005) and the drawing number (DRG/1234)', "CASE WHEN CAST(substr(MATNR,-3) AS INTEGER)%3=0 THEN 'DRG/'||substr(MATNR,-4) ELSE printf('%02d-%03d-%03d',CAST(substr(MATNR,-2) AS INTEGER)%40+10,CAST(substr(MATNR,-3) AS INTEGER),CAST(substr(MATNR,-3) AS INTEGER)%17) END", 72, "MATNR BETWEEN '000000000010000000' AND '000000000079999999'"],
  ['EKKO', 'TELF1', 'the cost centre head who asked for the order until 2025, and from 2026 the lorry type. SAP means the telephone of the vendor', "CASE WHEN BEDAT<'20260101' THEN substr('AGM-PRODGM-MAINTSTORES  PROJECTS',1+8*(CAST(EBELN AS INTEGER)%4),8) ELSE substr('TATA407 32FT    LCV     ',1+8*(CAST(EBELN AS INTEGER)%3),8) END", 27, "BSTYP='F'"],
  ['KNA1', 'TELTX', 'the route of the lorry. SAP means the teletex number', "'RT-'||(1+length(NAME1)%9)", 44, "KUNNR NOT LIKE 'D%'"], ['KNA1', 'TELX1', 'the WhatsApp number of the dealer. SAP means the telex number', "'9'||printf('%09d', (length(NAME1)*77003+rowid*7919) % 1000000000)", 52, "KUNNR NOT LIKE 'D%'"], ['EQUI', 'GROES', 'the name of the operator. SAP means size and dimension', "substr('S PATIL   R JADHAV  M SHAIKH  A MORE    ',1+10*(rowid%4),10)", 30, "1=1"],
];
export function misuse(sys) {
  const { db } = sys, r = sys.rng.fork('legacy/fields'), L = sys.legacy; L.fields = [];
  for (const [t, f, what, value, pct, where] of r.shuffle([...MISUSE])) { if (L.fields.length >= 7 || db.query(`SELECT 1 x FROM "${t}" WHERE "${f}"<>'' AND ${where} LIMIT 1`).length) continue; db.buffer.delete(t); const n = db.sql.prepare(`UPDATE "${t}" SET "${f}"=trim(${value}) WHERE ${where} AND (rowid*37+11)%100<${pct}`).run().changes; if (n > 3) L.fields.push([t, f, what, n]); }
  // The own fields. The exits asked for them, and how well depended on the year.
  const x = s => db.sql.exec(s), exists = t => db.count(t) > 0, y = '(rowid*53+7)%100';
  x(`UPDATE EKKO SET ZZDEPT=CASE rowid%5 WHEN 0 THEN 'MAINT' WHEN 1 THEN 'PROD' WHEN 2 THEN 'TOOLROOM' WHEN 3 THEN 'Prod.' ELSE 'STORES' END WHERE BSTYP='F' AND ${y}<34; UPDATE EKKO SET ZZQREF=CASE WHEN rowid%9=0 THEN 'verbal' WHEN rowid%7=0 THEN 'as per last PO' ELSE 'QTN/'||(rowid*31%9000+100) END WHERE BSTYP='F' AND BSART='NB' AND ${y} BETWEEN 20 AND 85; UPDATE EKKO SET ZZPROJ='P-'||substr(BEDAT,3,2)||'-'||printf('%02d',rowid%14+1) WHERE BSTYP='F' AND ${y}<4; UPDATE EKPO SET ZZCAPEX='X' WHERE KNTTP='A'`);
  x(`UPDATE EKPO SET ZZHSN=CASE rowid%4 WHEN 0 THEN '8483' WHEN 1 THEN '73259930' WHEN 2 THEN '8413' ELSE '7318' END WHERE ${y}<46; UPDATE LFA1 SET ZZGRADE=substr('ABBBCD',1+rowid%6,1) WHERE KTOKK<>'ZOLD' AND ${y}<57; UPDATE LFA1 SET ZZMSME=CASE rowid%5 WHEN 0 THEN 'M' WHEN 1 THEN 'Y' WHEN 2 THEN 'N' ELSE 'S' END WHERE KTOKK<>'ZOLD' AND ${y}<38; UPDATE LFA1 SET ZZUDYAM='UDYAM-MH-26-'||printf('%07d',rowid*7919%9999999) WHERE ZZMSME IN ('M','S','Y') AND ${y}<30`);
  x(`UPDATE MARA SET ZZABC=substr('ABCCC',1+rowid%5,1) WHERE LVORM='' AND ${y}<66; UPDATE MARA SET ZZHSN='8413'||printf('%04d',rowid%80*10) WHERE MTART IN ('FERT','ROH') AND ${y}<50; UPDATE MARA SET ZZOLDGRP=printf('%02d',rowid%30+1) WHERE ERSDA<'20140401' AND ${y}<80; UPDATE MARA SET ZZDRAWREV='R'||(rowid%5) WHERE MTART IN ('FERT','HALB') AND ${y}<70`);
  if (exists('VBAK')) x(`UPDATE VBAK SET ZZPORTAL='X' WHERE BSARK='PORT'; UPDATE VBAK SET ZZROADP='RP'||(rowid*911%999999) WHERE ${y}<3`); if (exists('LIKP')) x(`UPDATE LIKP SET ZZVEHNO=CASE WHEN TRAID<>'' THEN substr(replace(TRAID,' ',''),1,12) ELSE 'MH'||printf('%02d',rowid%46+1)||substr('ABCDEFGHJK',1+rowid%10,1)||substr('KLMNPQRSTU',1+rowid%7,1)||printf('%04d',rowid*733%9999+1) END WHERE ZZVEHNO='' AND (${y}<88 OR (VSTEL LIKE '10%' AND WADAT_IST>'0')); UPDATE LIKP SET ZZLRNO=CASE WHEN BOLNR<>'' THEN substr(BOLNR,1,12) ELSE 'LR'||(rowid*37%99999) END WHERE ZZLRNO='' AND ZZVEHNO<>'' AND (BOLNR<>'' OR ${y}<61)`);
  // What the exits demand was entered: a document without it could not be saved.
  const cat = build(sys.seed), of = (id, re) => re.exec(cat.byId[id].text)[1], names = "trim(substr('R PATIL     S KULKARNI  A SHAIKH    FITTER      ELECTRICIAN MAINT       V JADHAV    TOOLROOM    D PAWAR     ',1+12*(rowid%9),12))";
  x(`UPDATE EKKO SET ZZQREF=CASE rowid%11 WHEN 0 THEN 'verbal' WHEN 1 THEN 'mail' ELSE 'QTN/'||(rowid*31%9000+100) END WHERE ZZQREF='' AND BSTYP='F' AND BSART='NB' AND EKGRP<>'${of('ZXM06U43', /ekgrp = '(\d+)'/)}' AND EBELN IN (SELECT EBELN FROM EKPO WHERE LOEKZ='' GROUP BY EBELN HAVING SUM(NETWR)>${of('ZXM06U43', /l_sum > (\d+)/)});
    UPDATE MSEG SET WEMPF=${names} WHERE WEMPF='' AND BWART='201' AND (LGORT='0003' OR ${y}<22);
    UPDATE BSEG SET ZZSITE='${of('ZRGGBS00', /site = '(\w+)'/)}' WHERE HKONT='0000474000' AND ZZSITE='';
    UPDATE RBKP SET BKTXT='BE '||(rowid*7919%8999999+1000000) WHERE BUKRS<>'3000' AND WAERS<>'INR' AND BKTXT='' AND ${y}<84;
    UPDATE BKPF SET BKTXT=(SELECT r.BKTXT FROM RBKP r WHERE r.BELNR=substr(AWKEY,1,10) AND r.GJAHR=substr(AWKEY,11,4)) WHERE AWTYP='RMRP' AND BKTXT='' AND WAERS<>'INR' AND BUKRS<>'3000'`);
  if (exists('AUFK')) x(`UPDATE AUFK SET ZZSHOPFL=printf('S%02d',rowid%6+1) WHERE AUTYP='30' AND ZZSHOPFL='' AND USER4>${of('ZXWOCU07', /user4 > (\d+)/)}`);
  if (exists('AUFK')) x(`UPDATE AUFK SET ZZSHOPFL=printf('S%02d',rowid%6+1) WHERE AUTYP='30' AND ${y}<74`); if (exists('ANLU')) x(`UPDATE ANLU SET ZZTAGNO='TAG'||printf('%05d',rowid*17) WHERE ${y}<48`); x(`UPDATE BSEG SET ZZSITE=CASE rowid%4 WHEN 0 THEN 'HO' WHEN 1 THEN 'Pune' ELSE 'MAIN' END WHERE HKONT IN ('0000474000','0000473000') AND ${y}<70`);
  x("UPDATE KNA1 SET ZZDEALER='X' WHERE KUNNR NOT LIKE 'D%' AND LAND1='IN'"); for (const t of ['EKKO', 'EKPO', 'LFA1', 'MARA', 'KNA1', 'VBAK', 'LIKP', 'AUFK', 'ANLU', 'BSEG', 'MSEG', 'RBKP', 'BKPF']) db.buffer.delete(t);
}
