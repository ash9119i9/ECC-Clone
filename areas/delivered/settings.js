// Settings that are never empty where the module is in use. Three sources: known.json (delivered content that is public), what follows from our own settings (rules read off the entries they belong to),
// and what the postings themselves show (posting strings, sort keys).
import { readFileSync } from 'node:fs';
import { CATEGORIES } from '../finance/ledger.js';
import { inserter, derived } from './fill.js';
export const KNOWN = JSON.parse(readFileSync(new URL('known.json', import.meta.url))).tables;

export function known(sys) {
  const { db } = sys, ins = inserter(db); let n = 0;
  for (const [t, { fields, rows }] of Object.entries(KNOWN)) { const f = fields.split(' '); for (const r of rows) { const v = r.split('|'); n += ins(t, Object.fromEntries(f.map((k, i) => [k, v[i]])), true); } }
  return n;
}

// Account modification of the offsetting entry (GBB) by movement type, as transaction OMJJ shows it. modules/mm-inventory.js posts by the same list.
export const KOMOK = Object.fromEntries('VBR 201 202 221 222 261 262 281 282|VNG 551 552 553 554 555 556|BSA 561 562 563 564 565 566|ZOB 501 502|ZOF 531 532|INV 701 702 703 704 707 708|VAX 601 602 643 644 645 646 653 654 655 656 657 658'.split('|').flatMap(l => { const [k, ...b] = l.split(' '); return b.map(x => [x, k]); }));
// Posting lines of a value string: goods receipt for an order, the same into consumption, and every movement against an offsetting account
const STRINGS = { WE01: 'BSX WRX PRD', WE06: 'KBS WRX', WA01: 'BSX GBB PRD' }, BSEG = { BSX: 'DMBTR', GBB: 'DMBTR', WRX: 'DMBTR', PRD: 'DMBTR', KBS: 'DMBTR' };

export function settings(sys, c) {
  const { db } = sys, ins = inserter(db), one = (s, ...a) => db.prep(s).get(...a), fill = (t, sql, map) => derived(sys, t, sql, map), E = { SPRAS: 'E' };
  const put = (t, rows) => { if (!db.count(t)) for (const r of rows) ins(t, r, true); };

  // Inventory management. Quantity and value string by movement type and its indicators: every combination this company has posted, and its reversal.
  const used = db.query("SELECT BWART,SOBKZ,KZBEW,KZVBR,MAX(BUSTM) BUSTM,MAX(BUSTW) BUSTW,MAX(LGORT) LGORT FROM MSEG WHERE BUSTM<>'' OR BUSTW<>'' GROUP BY 1,2,3,4"), all = new Map(used.map(x => [[x.BWART, x.SOBKZ, x.KZBEW, x.KZVBR].join('|'), x])), types = new Map(db.query('SELECT BWART,BUSTR FROM T156').map(x => [x.BWART, x.BUSTR || x.BWART]));
  for (const x of used) { const back = x.BWART === '122' ? '123' : String(+x.BWART + (+x.BWART % 2 ? 1 : -1)), y = { ...x, BWART: back }, k = [back, x.SOBKZ, x.KZBEW, x.KZVBR].join('|'); if (types.has(back) && !all.has(k)) all.set(k, y); }
  const list = [...all.values()].filter(x => types.has(x.BWART)).sort((a, b) => (a.BWART + a.SOBKZ + a.KZBEW + a.KZVBR < b.BWART + b.SOBKZ + b.KZBEW + b.KZVBR ? -1 : 1));
  put('T156SY', list.map(x => ({ BUSTR: types.get(x.BWART), WERTU: x.BUSTW ? 'X' : '', MENGU: x.BUSTM ? 'X' : '', SOBKZ: x.SOBKZ, KZBEW: x.KZBEW, KZVBR: x.KZVBR, BUSTW: x.BUSTW, BUSTM: x.BUSTM, XLORT: x.BUSTM ? 'X' : '' })));
  put('T156Q', list.map(x => ({ BWART: x.BWART, SOBKZ: x.SOBKZ, KZBEW: x.KZBEW, KZVBR: x.KZVBR })));
  put('T156W', Object.entries(STRINGS).flatMap(([BUSTW, l]) => l.split(' ').map((VORSL, i) => ({ BUSTW, CNT02: i + 1, VORSL, FELDN: BSEG[VORSL] }))));
  // By-products and receipts without an order have their own modification in the standard; a company without an account for it takes the one of the order and of the opening stock, as modules/mm-inventory.js does
  const has = new Set(db.query("SELECT DISTINCT KOMOK k FROM T030 WHERE KTOSL='GBB'").map(x => x.k)), other = { ZOF: 'AUF', ZOB: 'BSA' }, mod = b => { const k = ['101', '102'].includes(b) ? 'AUF' : KOMOK[b]; return has.has(k) ? k : other[k] || k; };
  put('T156X', list.filter(x => x.BUSTW === 'WA01').map(x => ({ BWART: x.BWART, WERTU: 'X', MENGU: x.BUSTM ? 'X' : '', SOBKZ: x.SOBKZ, KZBEW: x.KZBEW, KZVBR: x.KZVBR, BUSTW: x.BUSTW, CNT02: 2, KOMOK: mod(x.BWART) })).filter(x => x.KOMOK));
  // Which keys the account determination asks for, read off the accounts entered
  fill('T030R', "SELECT KTOPL,KTOSL,CASE WHEN MAX(KOMOK)<>'' THEN 'X' ELSE '' END XKOMO,CASE WHEN MAX(BWMOD)<>'' THEN 'X' ELSE '' END XBWMO,CASE WHEN MAX(BKLAS)<>'' THEN 'X' ELSE '' END XBKLA,CASE WHEN SUM(KONTS<>KONTH)>0 THEN 'X' ELSE '' END XDIKO FROM T030 GROUP BY 1,2 ORDER BY 1,2");

  // Finance. Sort keys: how the assignment of a line is filled. 001 posting date and 014 purchase order are SAP's; 012 is what this company's customer and vendor lines show, the reference.
  put('TZUN', [['001', 'BKPF', 8, 'BUDAT'], ['002', 'BKPF', 10, 'BELNR', 'BKPF', 4, 'GJAHR'], ['003', 'BKPF', 8, 'BLDAT'], ['009', 'BKPF', 16, 'XBLNR'], ['012', 'BKPF', 16, 'XBLNR'], ['014', 'BSEG', 10, 'EBELN', 'BSEG', 5, 'EBELP']].map(([ZUAWA, NAME1, LENG1, FELD1, NAME2, LENG2, FELD2]) => ({ ZUAWA, NAME1, OFFS1: 0, LENG1, FELD1, NAME2, OFFS2: 0, LENG2, FELD2 })));
  const groups = { SAKO: 'General G/L accounts', 'FIN.': 'Liquid funds accounts', ABST: 'Reconciliation accounts', 'ERG.': 'Income statement accounts', 'MAT.': 'Materials management accounts', 'ANL.': 'Fixed assets accounts' };
  fill('T077Z', "SELECT DISTINCT KTOPL,KTOKS FROM SKA1 WHERE KTOKS<>'' ORDER BY 1,2", x => groups[x.KTOKS] && { ...E, ...x, TXT30: groups[x.KTOKS] });
  // Advance return for tax on sales in Germany: number fields of the official form (81 supplies at 19 %, 48 exempt supplies, 66 input tax)
  const de = new Set(db.query("SELECT DISTINCT MWSKZ m FROM T007A WHERE KALSM=(SELECT KALSM FROM T005 WHERE LAND1='DE')").map(x => x.m));
  if (one("SELECT 1 FROM T001 WHERE LAND1='DE' LIMIT 1")) { put('T007K', [['A1', 'MWS', 81], ['A0', 'MWS', 48]].filter(x => de.has(x[0])).map(([MWSKZ, KTOSL, BASGRUNO]) => ({ LAND1: 'DE', MWSKZ, KTOSL, BASGRUNO }))); put('T007L', [['V1', 'VST', 66], ['V2', 'VST', 66]].filter(x => de.has(x[0])).map(([MWSKZ, KTOSL, STEGRUNO]) => ({ LAND1: 'DE', MWSKZ, KTOSL, STEGRUNO }))); }
  put('T8G02', CATEGORIES.map(([LINETYPE]) => ({ LINETYPE }))); put('T8G02T', CATEGORIES.map(([LINETYPE, TEXT]) => ({ LANGU: 'E', LINETYPE, TEXT })));

  // Purchasing: texts of the printed order are those people write in the order, and the fields whose change is worth a new print
  fill('T166K', "SELECT DISTINCT k.BSTYP,k.BSART,x.TDID FROM STXH x JOIN EKKO k ON k.MANDT=x.MANDT AND k.EBELN=x.TDNAME WHERE x.TDOBJECT='EKKO' ORDER BY 1,2,3", x => ({ DRUVO: '1', ...x, TDOBJECT: 'EKKO', DRFLG: 1 }));
  fill('T166P', "SELECT DISTINCT k.BSTYP,k.BSART,p.PSTYP,x.TDID FROM STXH x JOIN EKPO p ON p.MANDT=x.MANDT AND p.EBELN=substr(x.TDNAME,1,10) AND p.EBELP=substr(x.TDNAME,11,5) JOIN EKKO k ON k.MANDT=p.MANDT AND k.EBELN=p.EBELN WHERE x.TDOBJECT='EKPO' ORDER BY 1,2,3,4", x => ({ DRUVO: '1', ...x, TDOBJECT: 'EKPO', DRFLG: 1, DRPRI: 1 }));
  put('T166C', 'EKKO ZTERM|EKKO INCO1|EKKO INCO2|EKPO MENGE|EKPO NETPR|EKPO PEINH|EKPO BPRME|EKPO MEINS|EKPO TXZ01|EKPO WERKS|EKPO LOEKZ|EKPO UEBTO|EKPO UNTTO|EKET EINDT|EKET MENGE'.split('|').map(x => x.split(' ')).map(([TNAME, FNAME]) => ({ TNAME, FNAME, XBEST: 'X', XKONT: TNAME === 'EKET' ? '' : 'X', XLFPL: 'X' })));
  put('T160V', [{ EVOPA: '01', EINFB: 'A', EINFA: 'A' }]);
  fill('T025K', "SELECT KKREF FROM T025 WHERE KKREF<>'' GROUP BY 1 ORDER BY 1");
  // Orders that go out by EDI through message control: which message starts which process (ME10 order, ME11 change)
  if (!db.count('EDP12')) for (const x of db.query("SELECT PARNR,KSCHL,AENDE FROM NAST WHERE KAPPL='EF' AND NACHA='6' GROUP BY 1,2,3 ORDER BY 1,2,3")) { const MESTYP = x.AENDE ? 'ORDCHG' : 'ORDERS'; if (db.count('EDP13', { RCVPRN: x.PARNR, RCVPRT: 'LI', MESTYP })) ins('EDP12', { RCVPRN: x.PARNR, RCVPRT: 'LI', RCVPFC: 'VN', KAPPL: 'EF', KSCHL: x.KSCHL, AENDE: x.AENDE, EVCODA: x.AENDE ? 'ME11' : 'ME10', MESTYP }, true); }
  // Sales
  fill('TVPT', "SELECT PSTYV FROM TVAP UNION SELECT PSTYV FROM TVLP UNION SELECT DISTINCT PSTYV FROM VBAP UNION SELECT DISTINCT PSTYV FROM LIPS ORDER BY 1", x => x.PSTYV && x);

  // Routines for requirements, formulas and data transfer (transaction VOFM): the numbers our own copying control and pricing procedures name. Groups are the fixed values of domain GRPZE. The texts are from memory, so only the plain ones have one.
  if (!db.count('TFRM')) {
    const use = new Map(), add = (g, v, kappl = '') => { if (+v && g) use.set(g + '|' + +v, { GRPZE: g, GRPNO: +v, KAPPL: kappl }); }, of = (t, map) => { for (const [f, g] of map) if (db.table(t).byName[f]) for (const x of db.query(`SELECT DISTINCT "${f}" v FROM ${t}`)) add(g, x.v); };
    of('TVCPA', [['GRBED', 'ABED'], ...['GRUAK', 'GRUAP', 'GRUEP', 'GRUKD', 'GRUPA'].map(f => [f, 'ADAT'])]); of('TVCPL', [['AUBED', 'LBED'], ['ETBED', 'LBED'], ...['AUZUS', 'GRUAK', 'GRUAP', 'GRUKD', 'GRUPA', 'GRUET'].map(f => [f, 'LDAT'])]); of('TVCPF', [['GRBED', 'FBED'], ['GRURK', 'FDAT'], ['GRURP', 'FDAT'], ['GRUKO', 'FDAT']]);
    for (const x of db.query('SELECT DISTINCT KVEWE e,KAPPL a,KOBED b,KOFRM m,KOFRA r FROM T683S ORDER BY 1,2')) { add({ A: 'PBED', B: 'PBEN', C: 'PBEK', D: 'PBEF', G: 'PBEL', N: 'PBNA' }[x.e], x.b, x.a); if (x.e === 'A') { add('PFRM', x.m, x.a); add('PFRA', x.r, x.a); } }
    const text = { 'PFRM|2': 'Net value', 'PFRM|4': 'Net value plus tax', 'PFRM|11': 'Profit margin' };
    for (const [k, x] of [...use].sort((a, b) => (a[0] < b[0] ? -1 : 1))) { ins('TFRM', { ...x, AKTIV: 'X', GNDAT: '20140303', GNZEI: '180000' }); if (text[k]) ins('TFRMT', { ...E, GRPZE: x.GRPZE, GRPNO: x.GRPNO, BEZEI: text[k] }); }
  }
  // Personnel: pay scale types and areas in use, their currency and period, reasons, runs of the control record. No amounts.
  const day = c.goLive || '20140401', span = { BEGDA: day, ENDDA: '99991231' }, inr = one('SELECT WAERS w FROM T001 ORDER BY BUKRS LIMIT 1').w;
  fill('T508T', "SELECT DISTINCT ZEITY FROM T508A ORDER BY 1", x => ({ ...E, ZTY: x.ZEITY, TXT: { 1: 'Hourly wage earners', 2: 'Salaried employees' }[x.ZEITY] || 'Employees' }));
  fill('T510A', 'SELECT DISTINCT MOLGA,TRFAR FROM T510 ORDER BY 1,2', x => ({ ...x, TARTX: 'Pay scale type ' + x.TRFAR })); fill('T510G', 'SELECT DISTINCT MOLGA,TRFGB FROM T510 ORDER BY 1,2', x => ({ ...x, TGBTX: 'Pay scale area ' + x.TRFGB }));
  fill('T510F', 'SELECT DISTINCT MOLGA,TRFAR,TRFGB,TRFKZ FROM T510 ORDER BY 1,2,3,4', x => ({ ...x, ...span, WAERS: inr })); fill('T510W', 'SELECT DISTINCT MOLGA,TRFAR,TRFGB,TRFKZ FROM T510 ORDER BY 1,2,3,4', x => ({ ...x, ...span, PERMO: '01' }));
  fill('T510I', "SELECT p.MOLGA,b.TRFAR,b.TRFGB,p.TRFKZ,w.WOSTD,COUNT(*) n FROM (SELECT DISTINCT MOLGA,TRFAR,TRFGB,TRFKZ FROM T510) p JOIN PA0008 b ON b.TRFAR=p.TRFAR AND b.TRFGB=p.TRFGB AND b.ENDDA='99991231' JOIN PA0007 w ON w.MANDT=b.MANDT AND w.PERNR=b.PERNR AND w.ENDDA='99991231' GROUP BY 1,2,3,4,5 ORDER BY 6 DESC", x => ({ MOLGA: x.MOLGA, TRFAR: x.TRFAR, TRFGB: x.TRFGB, TRFKZ: x.TRFKZ, ...span, TRWAZ: x.WOSTD }));
  fill('T510U', 'SELECT DISTINCT MOLGA,TRFAR,TRFGB,TRFKZ,TRFGR,TRFST FROM T510 ORDER BY 1,2,3,4,5,6', x => ({ ...x, ...span }));
  const why = { '0101': 'New position', '0102': 'Replacement', '0103': 'Trainee', '0201': 'Change of department', '0202': 'Promotion', '0301': 'Yearly review', '1001': 'Resignation', '1002': 'End of contract', '1003': 'Retirement', '1004': 'Mutual agreement', '1201': 'Reentry' };
  fill('T530T', 'SELECT MASSN,MASSG FROM T530 ORDER BY 1,2', x => ({ SPRSL: 'E', ...x, MGTXT: why[x.MASSN + x.MASSG] || 'Reason ' + x.MASSG }));

  // Status of the info structures of purchasing, stock and production (transaction OMO1 and so on)
  const lis = [['S011', '02'], ['S012', '02'], ['S021', '04'], ['S022', '04'], ['S026', '04'], ['S031', '03'], ['S032', '03'], ['S039', '03']], periv = one('SELECT PERIV p FROM T001 ORDER BY BUKRS LIMIT 1').p;
  for (const [MCINF, MCAPP] of lis) { ins('TMC4', { MCINF, STABL: MCINF, MCAPP, PERIV: periv }, true); ins('TMC2', { MCINF, STAFO: '000001' }, true); }
  db.buffer.clear();
}
