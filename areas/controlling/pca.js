// Profit centre accounting: ledger 8A next to the general ledger. Every accounting document leaves a line in GLPCA for each revenue, cost, stock, receivable and payable line, and adds to the totals in GLPCT.
// modules/fi-post.js calls the two functions in `hooks`. Allocations inside controlling stay within one company and therefore within one profit centre, so they are not repeated here.
import { r2, pad } from '../../core/util.js';
import { hooks, MONTHS } from '../../modules/fi-post.js';
import { range, put, acc } from '../kit.js';
export const LEDGER = { RLDNR: '8A', RRCTY: '0', RVERS: '000', RPMAX: '016' };
const WIP = acc(793000), q = n => `"${n}"`, orderKind = { '01': '03', 10: '04', 30: '15' }; // where a line comes from (domain HOART): 02 cost centre, 03 internal order, 04 production order, 05 billing document, 15 maintenance order, 35 other accounts

// Kept with the table buffer, so a rollback empties it as well.
const memory = db => { let m = db.buffer.get('8A'); if (!m) db.buffer.set('8A', m = new Map()); return m; }, once = (db, k, f) => { const m = memory(db); if (!m.has(k)) m.set(k, f()); return m.get(k); };
const area = (db, kokrs) => once(db, 'area' + kokrs, () => db.one('TKA01', { KOKRS: kokrs }) || {}), active = (db, kokrs, year) => kokrs && once(db, 'on' + kokrs + year, () => db.count('TKA00', { KOKRS: kokrs, GJAHR: year, PCRCH: '1' }) > 0);
// Without anything better a line goes to the profit centre of the company, and last of all to the dummy profit centre.
export const defaultCentre = (db, kokrs, bukrs) => once(db, 'pc' + kokrs + bukrs, () => db.select('CEPC', { KOKRS: kokrs, PRCTR: 'PC' + bukrs }, { limit: 1 })[0]?.PRCTR || area(db, kokrs).DPRCT || '');
const wanted = l => l.ska1.GVTYP || 'MDK'.includes(l.koart) || l.hkont === WIP;

// Before the document is written: the profit centre of each revenue, cost and stock line. Cost centre and order have already given theirs; a material brings its own.
function assign(ctx, { bukrs, kokrs, gjahr }, lines) {
  const { db } = ctx; if (!active(db, kokrs, gjahr)) return;
  for (const l of lines) if (!l.prctr && (l.ska1.GVTYP || l.koart === 'M' || l.hkont === WIP)) l.prctr = (l.matnr && (lines.find(x => x.prctr && x.matnr === l.matnr && x.werks === l.werks)?.prctr || (l.werks && db.select('MARC', { MATNR: l.matnr, WERKS: l.werks }, { fields: ['PRCTR'] })[0]?.PRCTR))) || defaultCentre(db, kokrs, bukrs);
}
// The attributes of a totals row are kept once, under an object number: company, profit centre and origin in GLPCO, account, transaction and partner in GLPCC.
const object = (ctx, table, row) => once(ctx.db, table + Object.values(row).join('|'), () => { const { db } = ctx, old = db.select(table, row, { fields: ['OBJNR'], limit: 1 })[0]; if (old) return old.OBJNR; const OBJNR = ctx.number('COPCA_OBJ', '01', { len: 18 }); db.insert(table, { OBJNR, ...row, ...(table === 'GLPCO' && { DATIV: '19000101', DATIB: '99991231' }) }); return OBJNR; });
const KEYS = ['RCLNT', 'RLDNR', 'RRCTY', 'RVERS', 'RYEAR', 'ROBJNR', 'COBJNR', 'SOBJNR', 'RTCUR', 'RUNIT', 'DRCRK', 'RPMAX'];
function add(ctx, t, slot, tsl, hsl) {
  const { db } = ctx, key = { RCLNT: db.mandt, ...LEDGER, RYEAR: t.year, ROBJNR: object(ctx, 'GLPCO', { BUKRS: t.bukrs, PRCTR: t.prctr, HOART: t.hoart }), COBJNR: object(ctx, 'GLPCC', { RACCT: t.racct, ACTIV: t.activ, KOKRS: t.kokrs, RASSC: t.rassc }), SOBJNR: '', RTCUR: t.rtcur, RUNIT: '', DRCRK: t.drcrk }, v = [tsl, hsl, hsl];
  const row = { ...key, RBUKRS: t.bukrs, RPRCTR: t.prctr, RHOART: t.hoart, KOKRS: t.kokrs, RACCT: t.racct, RASSC: t.rassc, ACTIV: t.activ, OCLNT: db.mandt, LOGSYS: area(db, t.kokrs).LOGSYSTEM || '' }, f = ['TSL', 'HSL', 'KSL'].map(x => x + slot), names = [...Object.keys(row), ...f];
  db.prep(`INSERT INTO "GLPCT" (${names.map(q)}) VALUES (${names.map(() => '?')}) ON CONFLICT (${KEYS.map(q)}) DO UPDATE SET ${f.map(x => `${q(x)}=ROUND(${q(x)}+excluded.${q(x)},2)`)}`).run(...Object.values(row), ...v.map(r2));
}
// There are hundreds of thousands of these lines, so they use one fixed statement with values that already have SAP's form.
const ITEM = 'RCLNT GL_SIRID RLDNR RRCTY RVERS RYEAR RTCUR RUNIT DRCRK POPER DOCCT DOCNR DOCLN RBUKRS RPRCTR RHOART KOKRS RACCT RASSC ACTIV OCLNT TSL HSL KSL MSL CPUDT CPUTM USNAM SGTXT AUTOM BLDAT BUDAT WSDAT REFDOCNR REFRYEAR REFDOCLN REFDOCCT REFACTIV AWTYP AWORG WERKS KOSTL AUFNR MATNR BWKEY KUNNR LIFNR EBELN EBELP KDAUF KDPOS VBUND LOGSYS BLART STFLG AWREF_REV AWORG_REV'.split(' ');
const insertItem = `INSERT INTO "GLPCA" (${ITEM.map(q)}) VALUES (${ITEM.map(() => '?')})`;
// After the document is written: one line item each, and the totals once per account.
function follow(ctx, id, d, lines, reversed) {
  const { db } = ctx, { kokrs } = d, year = id.GJAHR; if (!active(db, kokrs, year)) return; const mine = lines.map((l, i) => [l, i]).filter(([l]) => wanted(l)); if (!mine.length) return;
  const item = db.prep(insertItem), DOCNR = ctx.number('GL_LOCAL', '01'), a = area(db, kokrs), ref = { REFDOCNR: d.awkey.slice(0, 10), AWTYP: d.awtyp || 'BKPF', AWORG: d.awkey.slice(10, 20) }, activ = d.glvor || 'RFBU', totals = new Map(), old = reversed && { REFDOCNR: reversed.AWKEY.slice(0, 10), AWTYP: reversed.AWTYP, AWORG: reversed.AWKEY.slice(10, 20) };
  mine.forEach(([l, i], n) => {
    const sg = l.shkzg === 'S' ? 1 : -1, foreign = !l.skb1.XSALH, prctr = l.prctr || defaultCentre(db, kokrs, id.BUKRS), hoart = l.autyp ? orderKind[l.autyp] || '03' : l.kostl ? '02' : l.ska1.GVTYP && ref.AWTYP === 'VBRK' ? '05' : '35', rtcur = foreign ? d.waers : d.local, tsl = sg * (foreign ? l.wrbtr : l.dmbtr), hsl = sg * l.dmbtr, rassc = l.VBUND || '';
    item.run(db.mandt, DOCNR + pad(n + 1, 8), '8A', '0', '000', year, rtcur, l.menge && l.meins || '', l.shkzg, '0' + d.monat, 'A', DOCNR, pad(n + 1, 3), id.BUKRS, prctr, hoart, kokrs, l.hkont, rassc, activ, db.mandt, r2(tsl), r2(hsl), r2(hsl), l.menge ? sg * l.menge : 0, ctx.date, ctx.time, ctx.user, (l.sgtxt || '').slice(0, 50), l.XAUTO || '', d.bldat, d.budat, d.budat, ref.REFDOCNR, year, pad(i + 1, 3), 'A', activ, ref.AWTYP, ref.AWORG,
      l.werks || '', l.kostl || '', l.aufnr || '', l.matnr || '', l.matnr && l.werks || '', l.kunnr || '', l.lifnr || '', l.ebeln || '', pad(l.ebelp || 0, 5), l.VBEL2 || '', pad(l.POSN2 || 0, 6), rassc, a.LOGSYSTEM || '', d.blart, old ? 'X' : '', old?.REFDOCNR || '', old?.AWORG || '');
    const t = { year, bukrs: id.BUKRS, prctr, hoart, racct: l.hkont, activ, kokrs, rassc, rtcur, drcrk: l.shkzg }, k = [prctr, hoart, l.hkont, rassc, l.shkzg].join('|'), x = totals.get(k); if (x) { x.tsl += tsl; x.hsl += hsl; } else totals.set(k, { t, tsl, hsl, pl: l.ska1.GVTYP });
  });
  const now = +ctx.fiscal(id.BUKRS, ctx.date).gjahr; for (const { t, tsl, hsl, pl } of totals.values()) { add(ctx, t, d.monat, tsl, hsl); if (!pl) for (let y = +year + 1; y <= now; y++) add(ctx, { ...t, year: String(y), activ: '', hoart: '35' }, 'VT', tsl, hsl); } // late postings also correct the balance carried forward
  if (old) db.update('GLPCA', old, { STOKZ: 'X' });
}
hooks.before.push(assign); hooks.after.push(follow);

/* 2KES { gjahr, bukrs (all if left out) }: carries receivables, payables and stock into the new year. Can be repeated. Revenue and costs start at zero. */
function carryForward(ctx, p) {
  const { db } = ctx, gjahr = String(p.gjahr || ctx.error('00', '055', 'Fill in all required entry fields: gjahr')), bal = db.query(`SELECT t."RBUKRS" bukrs,t."RPRCTR" prctr,t."KOKRS" kokrs,t."RACCT" racct,t."RASSC" rassc,t."RTCUR" rtcur,ROUND(SUM(${['VT', ...MONTHS].map(m => `t."TSL${m}"`).join('+')}),2) tsl,ROUND(SUM(${['VT', ...MONTHS].map(m => `t."HSL${m}"`).join('+')}),2) hsl FROM "GLPCT" t JOIN "T001" c ON c."MANDT"=t."RCLNT" AND c."BUKRS"=t."RBUKRS" JOIN "SKA1" a ON a."MANDT"=t."RCLNT" AND a."KTOPL"=c."KTOPL" AND a."SAKNR"=t."RACCT" WHERE t."RLDNR"='8A' AND t."RRCTY"='0' AND t."RYEAR"=? AND a."GVTYP"='' AND t."RBUKRS" LIKE ? GROUP BY 1,2,3,4,5,6 ORDER BY 1,2,3,4,5,6`, String(gjahr - 1), p.bukrs || '%');
  db.update('GLPCT', { ...LEDGER, RYEAR: gjahr, ...(p.bukrs && { RBUKRS: p.bukrs }) }, { TSLVT: 0, HSLVT: 0, KSLVT: 0 }); for (const b of bal) if (b.tsl || b.hsl) add(ctx, { ...b, year: gjahr, hoart: '35', activ: '', drcrk: b.hsl < 0 || !b.hsl && b.tsl < 0 ? 'H' : 'S' }, 'VT', b.tsl, b.hsl); return { accounts: bal.length };
}
export const handlers = { '2KES': carryForward };

export function settings(sys) {
  const { db } = sys; range(sys, 'GL_LOCAL', '01', 1, '0999999999'); range(sys, 'COPCA_OBJ', '01', 1, '000099999999');
  for (const a of db.select('TKA01', {})) { db.update('TKA01', { KOKRS: a.KOKRS }, { PCLDG: '8A' }); for (let y = 2023; y <= 2027; y++) if (!db.count('TKA00', { KOKRS: a.KOKRS, GJAHR: y })) put(sys, 'TKA00', { KOKRS: a.KOKRS, GJAHR: y, KOSTS: '1', AUFTR: '1', PCRCH: '1' }); }
  put(sys, 'T881', { RLDNR: '8A', CLASS: 'A', TYP: '0', TRCUR: 'X', LCCUR: 'X', RCCUR: 'X', TAB: 'GLPCT', SHKZ: 'X', GLSIP: 'X', VORTRAG: 'X', CURT1: '10', CURT2: '20', FIX: 'X', POST: 'X' });
}
// Which accounts are followed: all of profit and loss, stock, work in process, receivables and payables.
export const followed = `(SELECT DISTINCT k."BUKRS" b, k."SAKNR" s, a."GVTYP" g FROM "SKB1" k JOIN "T001" c ON c."MANDT"=k."MANDT" AND c."BUKRS"=k."BUKRS" JOIN "SKA1" a ON a."MANDT"=k."MANDT" AND a."KTOPL"=c."KTOPL" AND a."SAKNR"=k."SAKNR" WHERE a."GVTYP"<>'' OR k."MITKZ" IN ('D','K') OR k."SAKNR"='${WIP}' OR k."SAKNR" IN (SELECT "KONTS" FROM "T030" WHERE "KTOSL"='BSX'))`;
// The ledger takes over the general ledger balances from before the two years, which have no line items any more.
export function takeOver(sys, c) {
  const { db } = sys, ctx = { db, number: (o, n, x = {}) => { const k = { OBJECT: o, SUBOBJECT: '', NRRANGENR: n, TOYEAR: '0000' }, v = Number(db.one('NRIV', k).NRLEVEL) + 1; db.update('NRIV', k, { NRLEVEL: pad(v, 20) }); return pad(v, x.len || 10); } }, S = ['VT', ...MONTHS];
  const key = r => [r.b, r.y, r.a, r.w, r.d].join('|'), cols = S.flatMap(m => [`SUM("TSL${m}") t${m}`, `SUM("HSL${m}") h${m}`]).join(','), had = new Map(db.query(`SELECT "RBUKRS" b,"RYEAR" y,"RACCT" a,"RTCUR" w,"DRCRK" d,${cols} FROM "GLPCT" GROUP BY 1,2,3,4,5`).map(r => [key(r), r]));
  db.query(`DELETE FROM "GLPCA" WHERE NOT EXISTS (SELECT 1 FROM "BKPF" k WHERE k."MANDT"="RCLNT" AND k."BUKRS"="RBUKRS" AND k."GJAHR"="RYEAR" AND k."AWTYP"="GLPCA"."AWTYP" AND k."AWKEY"="REFDOCNR"||"AWORG")`); // their documents are archived
  // Open items from before the start came without a posting run: their cost and revenue lines get the centre of the cost centre, or of the company.
  for (const { b, k } of db.query(`SELECT DISTINCT s."BUKRS" b, z."KOKRS" k FROM "BSEG" s JOIN "TKA02" z ON z."BUKRS"=s."BUKRS" WHERE s."GVTYP"<>'' AND s."PRCTR"=''`)) db.query(`UPDATE "BSEG" SET "PRCTR"=COALESCE((SELECT c."PRCTR" FROM "CSKS" c WHERE c."MANDT"="BSEG"."MANDT" AND c."KOKRS"=? AND c."KOSTL"="BSEG"."KOSTL" AND c."PRCTR"<>'' LIMIT 1),?) WHERE "BUKRS"=? AND "GVTYP"<>'' AND "PRCTR"=''`, k, defaultCentre(db, k, b), b);
  for (const r of db.query(`SELECT "BUKRS" b,"RYEAR" y,"RACCT" a,"RTCUR" w,"DRCRK" d,f.g g,${cols} FROM "GLT0" t JOIN ${followed} f ON f.b=t."BUKRS" AND f.s=t."RACCT" GROUP BY 1,2,3,4,5 ORDER BY 1,2,3,4,5`)) {
    const kokrs = db.one('TKA02', { BUKRS: r.b })?.KOKRS; if (!active(db, kokrs, r.y)) continue; const o = had.get(key(r)) || {}; had.delete(key(r));
    for (const m of S) { if (m === 'VT' && r.g) continue; const t = r2(r['t' + m] - (o['t' + m] || 0)), h = r2(r['h' + m] - (o['h' + m] || 0)); if (t || h) add(ctx, { year: r.y, bukrs: r.b, prctr: defaultCentre(db, kokrs, r.b), hoart: '35', racct: r.a, activ: '', kokrs, rassc: '', rtcur: r.w, drcrk: r.d }, m, t, h); }
  }
}
// Totals of profit centre accounting against the general ledger.
export function reconcile(db, bad) {
  const S = ['VT', ...MONTHS], per = S.map(m => `ROUND(SUM("HSL${m}"),2) "${m}"`).join(','), gl = new Map(db.query(`SELECT t."BUKRS"||'/'||t."RYEAR"||'/'||t."RACCT" k,f.g g,${per} FROM "GLT0" t JOIN ${followed} f ON f.b=t."BUKRS" AND f.s=t."RACCT" WHERE EXISTS (SELECT 1 FROM "TKA02" z JOIN "TKA00" y ON y."MANDT"=z."MANDT" AND y."KOKRS"=z."KOKRS" AND y."PCRCH"='1' WHERE z."BUKRS"=t."BUKRS" AND y."GJAHR"=t."RYEAR") GROUP BY 1`).map(r => [r.k, r])), pc = new Map(db.query(`SELECT "RBUKRS"||'/'||"RYEAR"||'/'||"RACCT" k,${per} FROM "GLPCT" WHERE "RLDNR"='8A' GROUP BY 1`).map(r => [r.k, r]));
  for (const k of new Set([...gl.keys(), ...pc.keys()])) for (const m of S) { const a = gl.get(k), b = pc.get(k); if (m === 'VT' && a?.g) continue; if (Math.abs((a?.[m] || 0) - (b?.[m] || 0)) > 0.005) bad.push({ check: 'PCA_VS_GL', key: k + '/' + m, expected: a?.[m] || 0, actual: b?.[m] || 0 }); }
  return bad;
}
