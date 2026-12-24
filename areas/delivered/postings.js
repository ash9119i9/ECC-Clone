// Tables that the postings of a real system write beside their documents, and that nobody misses until a report reads them: statistics, stock of past periods, indexes of open work, price history, keys of the master data.
// Each is built from its finished documents, so it agrees with them line by line. check.js counts again.
import { fiscal, pad, r2, r3 } from '../../core/util.js';
import { inserter, derived } from './fill.js';

const NO_TIME = { SSOUR: '', VRSIO: '000', SPTAG: '00000000', SPWOC: '000000', SPBUP: '000000' };
export const before = p => (p.slice(4) === '01' ? `${p.slice(0, 4) - 1}12` : p.slice(0, 4) + pad(p.slice(4) - 1, 2));
const periods = db => { const v = new Map(db.query('SELECT BUKRS b,PERIV p FROM T001').map(x => [x.b, x.p])); return (bukrs, d) => { const f = fiscal(d, v.get(bukrs)); return f.gjahr + f.monat; }; };

// Special stock at the end of past periods. SAP writes the row with the first movement in a later period, for the period just before it (areas/production/periods.js does it for the other stocks).
export const SPECIAL = [['MKOLH', 'K', ['MATNR', 'WERKS', 'LGORT', 'CHARG', 'SOBKZ', 'LIFNR'], 'SLABS', 'MKOL', 'SVMLA'], ['MSLBH', 'O', ['MATNR', 'WERKS', 'CHARG', 'SOBKZ', 'LIFNR'], 'LBLAB', 'MSLB', 'LBVLA'], ['MSKUH', 'V', ['MATNR', 'WERKS', 'CHARG', 'SOBKZ', 'KUNNR'], 'KULAB', 'MSKU', 'KUVLA']];
export function stockHistory(db, [, sobkz, keys]) {
  const at = periods(db), run = new Map(), rows = [];
  for (const x of db.query(`SELECT ${keys.map(k => 's.' + k)},s.BUKRS b,s.SHKZG sh,s.MENGE n,k.BUDAT d FROM MSEG s JOIN MKPF k ON k.MANDT=s.MANDT AND k.MBLNR=s.MBLNR AND k.MJAHR=s.MJAHR WHERE s.SOBKZ='${sobkz}' AND s.MATNR<>'' AND s.INSMK='' ORDER BY k.BUDAT,s.MBLNR,s.ZEILE`)) {
    const key = keys.map(k => x[k]).join('|'), p = at(x.b, x.d); let s = run.get(key); if (!s) run.set(key, s = { row: Object.fromEntries(keys.map(k => [k, x[k]])), p, n: 0 });
    if (p > s.p) { rows.push({ ...s.row, LFGJA: before(p).slice(0, 4), LFMON: before(p).slice(4), stock: r3(s.n) }); s.p = p; } s.n += x.sh === 'S' ? x.n : -x.n;
  }
  return { rows, now: run };
}

export function stock(sys) {
  const { db } = sys, ins = inserter(db);
  for (const s of SPECIAL) if (!db.count(s[0])) for (const { stock: n, ...row } of stockHistory(db, s).rows) ins(s[0], { ...row, [s[3]]: n }, true);
  derived(sys, 'MSSL', "SELECT MATNR,WERKS,SOBKZ,LIFNR,MAX(LFGJA||LFMON) p,SUM(LBLAB) SLLAB,SUM(LBINS) SLINS,SUM(LBEIN) SLEIN,MIN(ERSDA) ERSDA FROM MSLB WHERE SOBKZ='O' GROUP BY 1,2,3,4 ORDER BY 1,2,3,4", ({ p, ...x }) => ({ ...x, LFGJA: p.slice(0, 4), LFMON: p.slice(4) }));
  derived(sys, 'MSSQ', 'SELECT MATNR,WERKS,SOBKZ,PSPNR,MAX(LFGJA||LFMON) p,SUM(PRLAB) SQLAB,SUM(PRINS) SQINS,SUM(PRSPE) SQSPE,SUM(PREIN) SQEIN,MIN(ERSDA) ERSDA FROM MSPR GROUP BY 1,2,3,4 ORDER BY 1,2,3,4', ({ p, ...x }) => ({ ...x, LFGJA: p.slice(0, 4), LFMON: p.slice(4) }));
}

export function buying(sys) {
  const { db } = sys, ins = inserter(db), fill = (t, sql, map) => derived(sys, t, sql, map), cur = new Map(db.query('SELECT o.EKORG e,MAX(c.WAERS) w FROM T024E o LEFT JOIN T001 c ON c.MANDT=o.MANDT AND c.BUKRS=o.BUKRS GROUP BY 1').map(x => [x.e, x.w])), home = db.query('SELECT WAERS w FROM T001 ORDER BY BUKRS LIMIT 1')[0]?.w;
  // Purchasing by group and vendor: values and how many documents, items, schedule lines and deliveries (info structure S011)
  if (!db.count('S011')) {
    const S = new Map(), add = (x, f) => { const k = [x.m, x.EKORG, x.EKGRP, x.LIFNR].join('|'); let y = S.get(k); if (!y) S.set(k, y = { SPMON: x.m, EKORG: x.EKORG, EKGRP: x.EKGRP, LIFNR: x.LIFNR, HWAER: cur.get(x.EKORG) || home }); for (const [n, v] of Object.entries(f)) y[n] = (y[n] || 0) + v; }, K = 'k.EKORG,k.EKGRP,k.LIFNR';
    for (const x of db.query(`SELECT substr(k.BEDAT,1,6) m,${K},k.BSTYP t,COUNT(*) n FROM EKKO k WHERE k.LOEKZ='' AND k.LIFNR<>'' GROUP BY 1,2,3,4,5`)) add(x, { [{ F: 'ABEST', A: 'AANFR', K: 'AKONT', L: 'ALFPL' }[x.t]]: x.n });
    for (const x of db.query(`SELECT substr(k.BEDAT,1,6) m,${K},k.BSTYP t,COUNT(*) n,SUM(p.NETWR*k.WKURS) w,SUM(p.NETPR>0) o FROM EKPO p JOIN EKKO k ON k.MANDT=p.MANDT AND k.EBELN=p.EBELN WHERE p.LOEKZ='' AND k.LOEKZ='' AND k.LIFNR<>'' GROUP BY 1,2,3,4,5`)) add(x, x.t === 'F' ? { ABSTP: x.n, NETWR: x.w } : x.t === 'A' ? { AANFP: x.n, AANGP: x.o } : { [x.t === 'K' ? 'AKONP' : 'ALFPP']: x.n });
    for (const x of db.query(`SELECT substr(k.BEDAT,1,6) m,${K},k.BSTYP t,COUNT(*) n FROM EKET e JOIN EKPO p ON p.MANDT=e.MANDT AND p.EBELN=e.EBELN AND p.EBELP=e.EBELP JOIN EKKO k ON k.MANDT=p.MANDT AND k.EBELN=p.EBELN WHERE k.BSTYP IN ('F','L') AND p.LOEKZ='' AND k.LOEKZ='' AND k.LIFNR<>'' GROUP BY 1,2,3,4,5`)) add(x, { [x.t === 'F' ? 'ABSTE' : 'ALFPE']: x.n });
    for (const x of db.query(`SELECT substr(h.BUDAT,1,6) m,${K},COUNT(DISTINCT CASE WHEN h.VGABE='1' AND h.SHKZG='S' THEN h.GJAHR||h.BELNR||h.EBELP END) n,SUM(CASE WHEN h.VGABE='2' THEN CASE h.SHKZG WHEN 'S' THEN h.DMBTR ELSE -h.DMBTR END ELSE 0 END) w FROM EKBE h JOIN EKKO k ON k.MANDT=h.MANDT AND k.EBELN=h.EBELN WHERE h.VGABE IN ('1','2') AND k.LIFNR<>'' GROUP BY 1,2,3,4`)) add(x, { ALIEF: x.n, REWRT: x.w });
    for (const y of [...S.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(x => x[1])) ins('S011', { ...NO_TIME, ...y, NETWR: r2(y.NETWR || 0), REWRT: r2(y.REWRT || 0) });
  }
  // Price of each order item with an info record (transaction ME1P)
  fill('EIPA', "SELECT p.INFNR,p.EBELN,p.EBELP,p.PSTYP,p.WERKS,k.EKORG,k.BEDAT,p.NETPR PREIS,p.PEINH,p.BPRME,k.WAERS BWAER,k.WKURS wk,p.BPUMZ*1.0/p.BPUMN bp,p.UMREN*1.0/p.UMREZ um,p.LMEIN,c.WAERS LWAER,p.MENGE FROM EKPO p JOIN EKKO k ON k.MANDT=p.MANDT AND k.EBELN=p.EBELN JOIN T001 c ON c.MANDT=k.MANDT AND c.BUKRS=k.BUKRS WHERE p.INFNR<>'' AND k.BSTYP='F' AND p.BPUMN>0 AND p.UMREZ>0 AND p.PEINH>0 AND k.WKURS>0 ORDER BY 1,2,3", ({ PSTYP, wk, bp, um, ...x }) => {
    const one = (x.PREIS / x.PEINH) * wk * bp * um, LPEIN = [1, 10, 100, 1000].find(n => one * n >= 10) || 1000; return { ...x, ESOKZ: { 2: '2', 3: '3' }[PSTYP] || '0', LPREI: r2(one * LPEIN), LPEIN }; });
  // Services: account assignment of the package and of each service line, for the order and for the entry sheet
  if (!db.count('ESKN')) {
    const acc = new Map(); for (const x of db.query("SELECT n.*,p.PACKNO pack FROM EKKN n JOIN EKPO p ON p.MANDT=n.MANDT AND p.EBELN=n.EBELN AND p.EBELP=n.EBELP WHERE p.PSTYP='9' AND p.PACKNO<>'0000000000' ORDER BY n.EBELN,n.EBELP,n.ZEKKN")) { const k = x.EBELN + x.EBELP; if (!acc.has(k)) acc.set(k, []); acc.get(k).push(x); }
    const same = ['AEDAT', 'SAKTO', 'GSBER', 'KOSTL', 'VBELN', 'VBELP', 'ANLN1', 'ANLN2', 'AUFNR', 'KOKRS', 'KSTRG', 'PAOBJNR', 'PRCTR', 'PS_PSP_PNR', 'NPLNR', 'AUFPL', 'APLZL', 'MWSKZ'], lines = new Map(); for (const l of db.query("SELECT PACKNO,INTROW,SUB_PACKNO,DEL,MENGE,NETWR FROM ESLL ORDER BY 1,2")) { if (!lines.has(l.PACKNO)) lines.set(l.PACKNO, []); lines.get(l.PACKNO).push(l); }
    const packs = [...db.query("SELECT PACKNO p,EBELN||EBELP k,AEDAT d FROM EKPO WHERE PSTYP='9' AND PACKNO<>'0000000000' ORDER BY 1"), ...db.query("SELECT PACKNO p,EBELN||EBELP k,ERDAT d FROM ESSR WHERE PACKNO<>'0000000000' ORDER BY 1")];
    for (const { p, k, d } of packs) { const a = acc.get(k); if (!a) continue; const inner = (lines.get(p) || []).flatMap(l => (l.SUB_PACKNO !== '0000000000' ? (lines.get(l.SUB_PACKNO) || []) : [l])).filter(l => !l.DEL), share = a.length === 1 ? [100] : (s => a.map(x => r2((x.NETWR / s) * 100)))(a.reduce((s, x) => s + x.NETWR, 0) || 1), total = r2(inner.reduce((s, l) => s + l.NETWR, 0));
      a.forEach((x, i) => ins('ESKN', { PACKNO: p, ZEKKN: i + 1, BEKKN: x.ZEKKN, WPROZ: share[i], NETWR: r2((total * share[i]) / 100), ...Object.fromEntries(same.map(f => [f, x[f]])), AEDAT: d }, true));
      for (const l of inner) a.forEach((x, i) => ins('ESKL', { PACKNO: l.PACKNO, INTROW: l.INTROW, NUMKN: i + 1, AEDAT: d, MENGE: r3((l.MENGE * share[i]) / 100), WPROZ: share[i], NETWR: r2((l.NETWR * share[i]) / 100), ZEKKN: i + 1, HPACKNO: p }, true)); }
  }
}

export function selling(sys) {
  const { db } = sys, fill = (t, sql, map) => derived(sys, t, sql, map);
  // Deliveries due: open quantity of confirmed schedule lines (list of transaction VL10)
  fill('VEPVG', `SELECT p.VSTEL,e.LDDAT LEDAT,p.LPRIO,p.ROUTE,e.WADAT,COALESCE((SELECT w.KUNNR FROM VBPA w WHERE w.MANDT=k.MANDT AND w.VBELN=k.VBELN AND w.PARVW='WE' AND w.POSNR='000000'),k.KUNNR) KUNWE,k.VBELN,e.LIFSP,k.KUNNR,k.VKORG,k.VTWEG,k.SPART,k.VKBUR,k.VKGRP,k.AUTLF,SUM(p.BRGEW/NULLIF(p.KWMENG,0)*e.BMENG) BRGEW,MAX(p.GEWEI) GEWEI,k.AUART
    FROM VBUP u JOIN VBAK k ON k.MANDT=u.MANDT AND k.VBELN=u.VBELN JOIN VBAP p ON p.MANDT=u.MANDT AND p.VBELN=u.VBELN AND p.POSNR=u.POSNR JOIN VBEP e ON e.MANDT=p.MANDT AND e.VBELN=p.VBELN AND e.POSNR=p.POSNR WHERE u.LFSTA IN ('A','B') AND e.BMENG>0 AND e.LFREL='X' AND p.ABGRU='' AND p.VSTEL<>'' GROUP BY 1,2,3,4,5,6,7,8 ORDER BY 1,2,7`, x => ({ ...x, BRGEW: r3(x.BRGEW || 0), GEWEI: x.BRGEW ? x.GEWEI : '' }));
  // Billing due: deliveries and orders whose status says so (list of transaction VF04)
  if (!db.count('VKDFS')) { const ins = inserter(db), T = "JOIN KNA1 c ON c.MANDT=k.MANDT AND c.KUNNR=k.";
    for (const x of db.query(`SELECT 'L' FKTYP,k.VKORG,k.FKDAT,k.KUNAG KUNNR,k.FKARV FKART,c.LAND1 LLAND,k.VBELN,k.VBTYP,c.ADRNR,k.FAKSK,k.VSTEL,k.NETWR,k.WAERK FROM VBUK u JOIN LIKP k ON k.MANDT=u.MANDT AND k.VBELN=u.VBELN ${T}KUNAG WHERE u.FKSTK IN ('A','B') AND k.FKARV<>'' ORDER BY k.VBELN`)) ins('VKDFS', x, true);
    for (const x of db.query(`SELECT 'A' FKTYP,k.VKORG,COALESCE(NULLIF(d.FKDAT,'00000000'),k.ERDAT) FKDAT,k.KUNNR,t.FKARA FKART,c.LAND1 LLAND,k.VBELN,k.VBTYP,c.ADRNR,k.FAKSK,k.VTWEG,k.SPART,k.NETWR,k.WAERK FROM VBUK u JOIN VBAK k ON k.MANDT=u.MANDT AND k.VBELN=u.VBELN JOIN TVAK t ON t.MANDT=k.MANDT AND t.AUART=k.AUART LEFT JOIN VBKD d ON d.MANDT=k.MANDT AND d.VBELN=k.VBELN AND d.POSNR='000000' ${T}KUNNR WHERE u.FKSAK IN ('A','B') AND t.FKARA<>'' ORDER BY k.VBELN`)) ins('VKDFS', x, true); }
  // Credit limit of the customer over all credit control areas: here the sum of the areas, so it never binds before they do
  fill('KNKA', 'SELECT k.KUNNR,SUM(k.KLIMK) KLIMG,MAX(k.KLIMK) KLIME,MAX(t.WAERS) WAERS,COUNT(DISTINCT t.WAERS) n FROM KNKK k JOIN T014 t ON t.MANDT=k.MANDT AND t.KKBER=k.KKBER GROUP BY 1 ORDER BY 1', ({ n, ...x }) => n === 1 && x);
  fill('KNMTK', 'SELECT DISTINCT VKORG,VTWEG,KUNNR FROM KNMT ORDER BY 1,2,3');
}

export function making(sys) {
  const { db } = sys, fill = (t, sql, map) => derived(sys, t, sql, map);
  // Orders with their dates and quantities, and what they used of each part (info structures S021, S026), in the month of the basic finish date
  fill('S021', `SELECT substr(k.GLTRP,1,6) SPMON,p.DWERK WERKS,p.MATNR,p.AUFNR,p.POSNR,p.MEINS LMEIN,a.ERDAT,k.FTRMP,k.FTRMS,k.FTRMI,k.GSTRP,k.GSTRS,k.GSTRI,k.GLTRP,k.GLTRS,k.GLTRI,p.PGMNG,p.PSMNG,p.WEMNG,p.PAMNG,p.PSAMG,p.IAMNG FROM AFPO p JOIN AFKO k ON k.MANDT=p.MANDT AND k.AUFNR=p.AUFNR JOIN AUFK a ON a.MANDT=p.MANDT AND a.AUFNR=p.AUFNR WHERE a.AUTYP='10' AND p.MATNR<>'' AND p.DWERK<>'' AND k.GLTRP>'00000000' ORDER BY p.AUFNR,p.POSNR`, x => ({ ...NO_TIME, ...x }));
  fill('S026', `SELECT substr(k.GLTRP,1,6) SPMON,r.WERKS,p.MATNR,r.MATNR MCOMP,r.AUFNR,MAX(r.MEINS) BASME,MAX(r.WAERS) WAERS,SUM(CASE r.SHKZG WHEN 'S' THEN -r.BDMNG ELSE r.BDMNG END) BDMNG,SUM(CASE r.SHKZG WHEN 'S' THEN -r.ENMNG ELSE r.ENMNG END) ENMNG,SUM(CASE r.SHKZG WHEN 'S' THEN -r.ENWRT ELSE r.ENWRT END) ENWRT FROM RESB r JOIN AFPO p ON p.MANDT=r.MANDT AND p.AUFNR=r.AUFNR AND p.POSNR='0001' JOIN AFKO k ON k.MANDT=r.MANDT AND k.AUFNR=r.AUFNR JOIN AUFK a ON a.MANDT=r.MANDT AND a.AUFNR=r.AUFNR WHERE a.AUTYP='10' AND r.XLOEK='' AND r.MATNR<>'' AND k.GLTRP>'00000000' GROUP BY 1,2,3,4,5 ORDER BY 5,4`, x => ({ ...NO_TIME, ...x, BDMNG: r3(x.BDMNG), ENMNG: r3(x.ENMNG), ENWRT: r2(x.ENWRT) }));
  // Every operation of an order has a record for user fields, empty as long as nobody uses them. Every task list has its standard sequence.
  if (!db.count('AFVU')) db.prep('INSERT INTO AFVU (MANDT,AUFPL,APLZL) SELECT MANDT,AUFPL,APLZL FROM AFVC').run();
  fill('PLFL', "SELECT PLNTY,PLNNR,PLNAL,DATUV,AENNR,LOEKZ,ANDAT,ANNAM,AEDAT,AENAM,LOSVN,LOSBS FROM PLKO ORDER BY 1,2,3,ZAEHL", x => ({ ...x, PLNFL: '000000', ZAEHL: 1, FLGAT: '0' }));
  fill('QPMT', 'SELECT m.ZAEHLER,m.MKMNR,m.VERSION,m.GUELTIGAB,COALESCE((SELECT MIN(p.KURZTEXT) FROM PLMK p WHERE p.MANDT=m.MANDT AND p.VERWMERKM=m.MKMNR AND p.KURZTEXT<>\'\'),m.SORTFELD) t FROM QPMK m ORDER BY 1,2,3', ({ t, ...x }) => ({ ...x, SPRACHE: 'E', KURZTEXT: t.split(' ').map((w, i) => (w.length < 2 ? w : i ? w.toLowerCase() : w[0] + w.slice(1).toLowerCase())).join(' ') }));
  // Which view of a material was entered at which level
  if (!db.count('MSTA')) {
    const ins = inserter(db), n = new Map(), put = (m, STATM, x) => { const k = m.MATNR + STATM, z = (n.get(k) || 0) + 1; n.set(k, z); ins('MSTA', { MATNR: m.MATNR, STATM, ZHLER: pad(z, 5), ERSDA: m.ERSDA, ERNAM: m.ERNAM, LAEDA: m.LAEDA, AENAM: m.AENAM, ...x }); }, M = new Map(db.query('SELECT MATNR,ERSDA,ERNAM,LAEDA,AENAM,PSTAT FROM MARA ORDER BY 1').map(x => [x.MATNR, x])), of = (sql, f) => { for (const x of db.query(sql)) { const m = M.get(x.MATNR); if (m) f(m, x); } };
    for (const m of M.values()) if (m.PSTAT.includes('K')) put(m, 'K');
    of('SELECT MATNR,WERKS,PSTAT FROM MARC ORDER BY 1,2', (m, x) => { for (const s of 'ED') if (x.PSTAT.includes(s)) put(m, s, { WERKS: x.WERKS }); }); of('SELECT MATNR,WERKS,LGORT FROM MARD ORDER BY 1,2,3', (m, x) => put(m, 'L', { WERKS: x.WERKS, LGORT: x.LGORT })); of('SELECT MATNR,VKORG,VTWEG FROM MVKE ORDER BY 1,2,3', (m, x) => put(m, 'V', { VKORG: x.VKORG, VTWEG: x.VTWEG })); of("SELECT MATNR,BWKEY FROM MBEW WHERE BWTAR='' ORDER BY 1,2", (m, x) => put(m, 'B', { BWKEY: x.BWKEY })); of('SELECT MATNR,LGNUM FROM MLGN ORDER BY 1,2', (m, x) => put(m, 'S', { LGNUM: x.LGNUM })); }
}

export function books(sys) {
  const { db } = sys, fill = (t, sql, map) => derived(sys, t, sql, map);
  fill('VBSET', "SELECT AUSBK,BELNR,GJAHR,CASE SHKZG WHEN 'H' THEN 'S' ELSE 'H' END SHKZG,MWSKZ,SUM(WMWST) FWSTE,SUM(MWSTS) HWSTE FROM VBSEGK WHERE WMWST<>0 GROUP BY 1,2,3,4,5 ORDER BY 1,3,2,5", (n => x => { const k = x.AUSBK + x.BELNR + x.GJAHR; n.set(k, (n.get(k) || 0) + 1); return { ...x, BZKEY: n.get(k) }; })(new Map()));
  // Documents of each depreciation run, from the reference AFB01 + year + period + number the run gives them
  fill('TABA', "SELECT BUKRS,XBLNR x,MIN(BELNR) BLNRF,MAX(BELNR) BLNRT,MAX(CPUDT) EDATE,MAX(CPUTM) ETIME FROM BKPF WHERE AWTYP='AMDP' AND XBLNR LIKE 'AFB01%' GROUP BY 1,2 ORDER BY 1,2", ({ x, ...r }) => ({ ...r, AFBLGJ: x.slice(5, 9), AFBLPE: x.slice(9, 12), AFBANZ: +x.slice(12), XBUKZ: 'X' }));
  fill('CEPC_BUKRS', 'SELECT DISTINCT p.KOKRS,p.PRCTR,c.BUKRS FROM CEPC p JOIN TKA02 c ON c.MANDT=p.MANDT AND c.KOKRS=p.KOKRS ORDER BY 1,2,3');
  // Unit of the quantities a cost element carries on an object
  fill('COKA', "SELECT OBJNR,GJAHR,KSTAR,HRKFT,MAX(MEINB) MEINH FROM COEP WHERE MEINB<>'' AND MBGBTR<>0 GROUP BY 1,2,3,4 ORDER BY 1,2,3,4", x => ({ ...x, MGEFL: 'X' }));
  // Payroll control record: released on the morning of the run, left after it. The current state in T569V is the last of these.
  fill('T569U', "SELECT ABKRS,INPER,RUNDT d,MIN(RUNTM) a,MAX(RUNTM) z FROM HRPY_RGDIR WHERE INPER<>'' GROUP BY 1,2,3 ORDER BY 1,3", x => { const m = (t, n) => { const s = +t.slice(0, 2) * 60 + +t.slice(2, 4) + n; return pad(Math.floor(s / 60), 2) + pad(s % 60, 2) + t.slice(4); }, k = { ABKRS: x.ABKRS, VWSAZ: '01', AEDAT: x.d, PABRJ: x.INPER.slice(0, 4), PABRP: x.INPER.slice(4) }; return [{ ...k, UZEIT: m(x.a, -25), STATE: '1' }, { ...k, UZEIT: m(x.z, 95), STATE: '3' }]; });
}

// Inventory controlling (S039): the movements of S031 with the keys of the material. The logistics area writes S031 when the answer key is made, so this comes after it.
export function inventory(sys) {
  return derived(sys, 'S039', `SELECT s.SPMON,s.WERKS,s.MATNR,s.LGORT,c.DISPO,c.DISMM,a.MTART,a.MATKL,a.SPART,s.PERIV,s.BASME,s.HWAER,s.MZUBB,s.WZUBB,s.AZUBB,s.MZUKB,s.AZUKB,s.MAGBB,s.WAGBB,s.AAGBB,s.MAGKB,s.AAGKB,s.AZUBB+s.AAGBB AMBWG FROM S031 s JOIN MARC c ON c.MANDT=s.MANDT AND c.MATNR=s.MATNR AND c.WERKS=s.WERKS JOIN MARA a ON a.MANDT=s.MANDT AND a.MATNR=s.MATNR ORDER BY s.SPMON,s.WERKS,s.MATNR,s.LGORT`, x => ({ ...NO_TIME, ...x }));
}
