// Tables that the dictionary learned late (last part of dictionary/fourth-tables.json): check tables, their texts and indexes that every ECC has.
// Delivered entries are in known.json. Here is what follows from our own data: each check table holds the values that are in use.
import { tables } from '../../core/dictionary.js';
import { isView } from '../../core/views.js';
import { inserter, derived } from './fill.js';

// Every field that points to this check table, and every value in them
export const pointing = t => Object.values(tables).filter(x => !isView(x.name) && x.category !== 'INTTAB' && x.name !== t).flatMap(x => x.fields.filter(f => f.check === t).map(f => [x.name, f.name]));
export const union = (t, except = []) => pointing(t).filter(([a]) => !except.includes(a)).map(([a, f]) => `SELECT DISTINCT "${f}" v FROM "${a}" WHERE TRIM("${f}",'0')<>''`).join(' UNION ');
const APPLICATIONS = Object.fromEntries("*|Cross-appl.;C|Production;F|Accounting;G|General ledger;I|Plant maint.;K|Cost accounting;M|Materials mgmt;P|Personnel;Q|Quality mgmt;S|Basis;V|Sales".split(';').map(x => x.split('|')));

// Runs twice: with the other steps, and once more at the end for settings that other areas write last (areas/edges/settings/standard.js).
export function added(sys) {
  const { db } = sys, ins = inserter(db), E = { SPRAS: 'E' }, fill = (t, sql, map) => derived(sys, t, sql, map), used = (t, f) => { for (const x of db.query(`SELECT v FROM (${union(t)}) ORDER BY 1`)) ins(t, { [f]: x.v }, true); };
  const copy = (t, fields, sql) => { if (!db.count(t)) { db.prep(`INSERT OR IGNORE INTO "${t}" (MANDT,${fields}) ${sql}`).run(); db.buffer.delete(t); } };

  // Accounts. The number range of an account group is the range its accounts lie in, in steps of ten thousand.
  fill('T077S', 'SELECT KTOPL,KTOKS,MIN(SAKNR) a,MAX(SAKNR) b FROM SKA1 WHERE KTOKS<>\'\' GROUP BY 1,2 ORDER BY 1,2', x => ({ KTOPL: x.KTOPL, KTOKS: x.KTOKS, VONNR: String(Math.max(1, Math.floor(+x.a / 1e4) * 1e4)).padStart(10, '0'), BISNR: String(Math.floor(+x.b / 1e4) * 1e4 + 9999).padStart(10, '0') }));
  fill('T004V', "SELECT DISTINCT FSTVA FROM T001 WHERE FSTVA<>'' ORDER BY 1"); fill('T004F', "SELECT DISTINCT t.FSTVA BUKRS,s.FSTAG FROM SKB1 s JOIN T001 t ON t.MANDT=s.MANDT AND t.BUKRS=s.BUKRS WHERE s.FSTAG<>'' AND t.FSTVA<>'' ORDER BY 1,2");
  fill('T074U', 'SELECT DISTINCT KOART,UMSKZ FROM T074 ORDER BY 1,2', x => ({ ...x, UMSKS: x.UMSKZ, MERKP: x.UMSKZ === 'F' ? 'X' : '' })); // a payment request is only noted, a down payment is posted
  used('T691I', 'SIZEC');
  copy('BSIM', 'MATNR,BWKEY,BWTAR,BELNR,GJAHR,BUZEI,BUZID,SHKZG,DMBTR,MENGE,MEINS,BUDAT,BLDAT,BLART', "SELECT s.MANDT,s.MATNR,s.BWKEY,s.BWTAR,s.BELNR,s.GJAHR,s.BUZEI,s.BUZID,s.SHKZG,s.DMBTR,s.MENGE,s.MEINS,k.BUDAT,k.BLDAT,k.BLART FROM BSEG s JOIN BKPF k ON k.MANDT=s.MANDT AND k.BUKRS=s.BUKRS AND k.BELNR=s.BELNR AND k.GJAHR=s.GJAHR WHERE s.KOART='M' AND s.MATNR<>''");
  // Vendor invoices with a reference, where the master record asks for the check for double invoices
  copy('BSIP', 'BUKRS,LIFNR,WAERS,BLDAT,XBLNR,WRBTR,BELNR,GJAHR,BUZEI,SHKZG', ['BSIK', 'BSAK'].map(t => `SELECT v.MANDT,v.BUKRS,v.LIFNR,v.WAERS,v.BLDAT,v.XBLNR,v.WRBTR,v.BELNR,v.GJAHR,v.BUZEI,v.SHKZG FROM ${t} v JOIN LFB1 l ON l.MANDT=v.MANDT AND l.LIFNR=v.LIFNR AND l.BUKRS=v.BUKRS WHERE l.REPRF='X' AND v.BSCHL IN ('21','31') AND v.UMSKZ='' AND v.XBLNR<>''`).join(' UNION ALL '));

  // Controlling. Projects opened with old costs carry a partner that is no object (areas/projects/opening.js).
  copy('ONR00', 'OBJNR', `SELECT '${db.mandt}',v FROM (${union('ONR00')}) WHERE v NOT LIKE 'OLD%'`);
  if (db.count('TJ01')) for (const x of db.query(union('TJ01', ['TJ01T']))) ins('TJ01', { VRGNG: x.v }, true); // those whose text isn't known have none
  fill('TKVS', 'SELECT VERSN VERSI,MAX(PLANNING) PLNDF,MAX(ACTUAL) ISTDF FROM TKA09 GROUP BY 1 ORDER BY 1');
  fill('TKT09', 'SELECT a.KOKRS,a.VERSN,t.VTEXT TXT FROM TKA09 a JOIN TKVST t ON t.MANDT=a.MANDT AND t.VERSI=a.VERSN ORDER BY 1,2', x => ({ LANGU: 'E', ...x }));
  fill('TKA07', 'SELECT DISTINCT a.KOKRS,c.VERSN,c.GJAHR FROM COSP c JOIN TKA09 a ON a.MANDT=c.MANDT AND a.VERSN=c.VERSN ORDER BY 1,2,3', x => ({ ...x, KURST: 'M' }));
  used('TKKAA', 'ABGSL');

  // Logistics
  fill('TVKOV', 'SELECT DISTINCT VKORG,VTWEG FROM TVTA ORDER BY 1,2', x => ({ ...x, VTWKO: x.VTWEG, VTWAU: x.VTWEG, VTWKU: x.VTWEG })); fill('TVKOS', 'SELECT DISTINCT VKORG,SPART FROM TVTA ORDER BY 1,2', x => ({ ...x, SPAKU: x.SPART, SPAKO: x.SPART, SPAAU: x.SPART }));
  fill('TVPG', [['KNA1', 'SELECT PARGR g FROM TKUPA'], ['B', 'SELECT PARGR FROM TVAK'], ['C', 'SELECT PARGR FROM TVAP'], ['D', 'SELECT PARGR FROM TVLK'], ['E', 'SELECT PARGK FROM TVFK'], ['F', 'SELECT PARGP FROM TVFK']].map(([o, s]) => `SELECT g PARGR,MIN(o) PAOBJ FROM (SELECT g,'${o === 'KNA1' ? 'A' : o}' o FROM (${s.replace(/PARG[RKP](?: g)?/, m => m.slice(0, 5) + ' g')})) WHERE g<>'' GROUP BY 1`).join(' UNION '));
  used('TPRIO', 'LPRIO'); used('TMCB', 'STAFO'); used('T433', 'MLSTN');
  fill('T024A', "SELECT DISTINCT p.WERKS,p.VAGRP FEVOR,f.TXT FROM PLKO p LEFT JOIN T024F f ON f.MANDT=p.MANDT AND f.WERKS=p.WERKS AND f.FEVOR=p.VAGRP WHERE p.VAGRP<>'' ORDER BY 1,2"); // task lists carry the same groups as the schedulers of their shops
  fill('T006I', "SELECT DISTINCT ISOCODE FROM T006 WHERE ISOCODE<>'' ORDER BY 1"); fill('J_1ICHPTER', 'SELECT DISTINCT J_1ICHID FROM J_1ICHIDTX ORDER BY 1');
  fill('CRID', 'SELECT DISTINCT OBJTY,OBJID FROM CRHD ORDER BY 1,2');

  // Plant maintenance
  fill('T024I', "SELECT DISTINCT IWERK,INGRP FROM EQUZ WHERE INGRP<>'' UNION SELECT DISTINCT IWERK,INGPR FROM AFIH WHERE INGPR<>'' UNION SELECT DISTINCT IWERK,INGRP FROM IFLOT WHERE INGRP<>'' ORDER BY 1,2", x => ({ ...x, INNAM: 'Maint. planning' }));
  fill('T350I', "SELECT DISTINCT AUART,ILART FROM T350 WHERE ILART<>'' UNION SELECT DISTINCT a.AUART,h.ILART FROM AFIH h JOIN AUFK a ON a.MANDT=h.MANDT AND a.AUFNR=h.AUFNR WHERE h.ILART<>'' ORDER BY 1,2");

  // People
  fill('PLOGI', 'SELECT DISTINCT PLVAR,OTYPE,OBJID FROM HRP1000 ORDER BY 1,2,3'); fill('T528B', 'SELECT OTYPE,PLANS,ENDDA,BEGDA FROM T528T ORDER BY 1,2,3');
  fill('T526', "SELECT DISTINCT WERKS,s SACHX FROM (SELECT WERKS,SACHA s FROM PA0001 UNION SELECT WERKS,SACHP FROM PA0001 UNION SELECT WERKS,SACHZ FROM PA0001) WHERE s<>'' ORDER BY 1,2", x => ({ ...x, SACHN: 'Personnel admin.' }));
  fill('T556A', "SELECT DISTINCT KTART,BEGDA FROM T554S WHERE KTART NOT IN ('','00') ORDER BY 1", x => ({ MOPGK: '1', MOZKO: '01', KTART: x.KTART, ENDDA: '99991231', BEGDA: x.BEGDA, ZEINH: '010' }));

  // Interfaces
  used('EDMSG', 'MSGTYP'); fill('EDISEGMENT', "SELECT DISTINCT SEGTYP FROM IDOCSYN WHERE SEGTYP<>'' ORDER BY 1", x => ({ ...x, ...(!/^[YZ]/.test(x.SEGTYP) && { PRESP: 'SAP', PWORK: 'SAP' }) })); fill('TAPLP', 'SELECT DISTINCT APPL FROM TAPLT ORDER BY 1', x => ({ ...x, KTEXT: APPLICATIONS[x.APPL] }));
}

// What the fitter did about a malfunction (activities of the notification, catalog A): written by the person who completed the task, in the same minute. Not everybody fills it in.
export function activities(sys) {
  const { db } = sys; if (db.count('QMMA')) return; const ins = inserter(db), r = sys.rng.fork('delivered/activities'), codes = db.query("SELECT CODEGRUPPE g,CODE c FROM QPCD WHERE KATALOGART='A' ORDER BY 1,2"); if (!codes.length) return;
  // repaired, replaced, adjusted, cleaned, lubricated, tested
  const weight = [30, 26, 16, 12, 10, 6], pick = () => { let n = r.int(1, 100), i = 0; while (i < codes.length - 1 && (n -= weight[i] ?? 5) > 0) i++; return codes[i]; };
  for (const x of db.query("SELECT s.QMNUM q,s.MANUM m,s.FENUM f,s.ERLNAM u,s.ERLDAT d,s.ERLZEIT t FROM QMSM s JOIN QMEL q ON q.MANDT=s.MANDT AND q.QMNUM=s.QMNUM JOIN TQ80 y ON y.MANDT=q.MANDT AND y.QMART=q.QMART WHERE y.QMTYP='01' AND s.ERLNAM<>'' AND s.ERLDAT>'00000000' ORDER BY 1,2")) {
    if (!r.chance(0.6)) continue; const k = pick(); ins('QMMA', { QMNUM: x.q, MANUM: x.m, FENUM: x.f, MNKAT: 'A', MNGRP: k.g, MNCOD: k.c, ERNAM: x.u, ERDAT: x.d, ERZEIT: x.t, PSTER: x.d, PETER: x.d, KZMLA: 'E', QMANUM: x.m });
  }
}
