// Real-time integration of controlling with the new general ledger. A cost posting inside controlling (activity, overhead, settlement, assessment) that crosses profit centres leaves a document in FI,
// so that the result per profit centre is the same in both. Switched on by the reconciliation account in T030 (transaction CO1). Without the account nothing happens.
// It works through `hooks` in areas/co.js, right when the cost document is written.
import { r2 } from '../core/util.js';
import { hooks as moves } from '../areas/co.js';
import { periodOpen, post } from './fi-post.js';
import { active, central } from './fi-ledger.js';

const account = (db, bukrs) => db.select('T030', { KTOPL: db.one('T001', { BUKRS: bukrs }).KTOPL, KTOSL: 'CO1' }, { limit: 1 })[0]?.KONTS;
// The profit centre of a cost object, read from its master record. Empty for a profitability segment: it takes over what the sender had.
export function centreOf(db, bukrs, objnr) {
  const k = objnr.slice(0, 2), id = objnr.slice(2), one = (t, w) => db.select(t, w, { fields: ['PRCTR'], limit: 1 })[0]?.PRCTR;
  if (k === 'EO') return ''; const pc = k === 'KS' || k === 'KL' ? db.select('CSKS', { KOKRS: id.slice(0, 4), KOSTL: id.slice(4, 14) }, { fields: ['PRCTR'], order: 'DATBI DESC', limit: 1 })[0]?.PRCTR
    : k === 'OR' ? one('AUFK', { AUFNR: id }) : k === 'PR' ? one('PRPS', { PSPNR: id }) : k === 'PD' ? one('PROJ', { PSPNR: id }) : k === 'NV' ? one('AUFK', { AUFNR: db.select('AFKO', { AUFPL: id.slice(0, 10) }, { fields: ['AUFNR'], limit: 1 })[0]?.AUFNR || '-' }) : '';
  return pc || central(db, bukrs);
}
// What moves between profit centres: Map of 'from|to' → amount
export function crossing(db, bukrs, lines) {
  const pc = new Map(), of = o => { if (!pc.has(o)) pc.set(o, centreOf(db, bukrs, o)); return pc.get(o); }, m = new Map();
  for (const l of lines) { const v = r2(l.value); if (!v || !l.from || !l.to) continue; const [a, b] = v > 0 ? [of(l.from), of(l.to)] : [of(l.to), of(l.from)]; if (a && b && a !== b) m.set(a + '|' + b, r2((m.get(a + '|' + b) || 0) + Math.abs(v))); }
  return m;
}
moves.after.push((ctx, { bukrs, budat, vrgng, lines, kokrs, belnr, gjahr, monat }) => {
  const { db } = ctx; if (!active(db)) return; const hkont = account(db, bukrs); if (!hkont) return; const m = crossing(db, bukrs, lines); if (!m.size) return;
  if (!periodOpen(db, bukrs, '+', gjahr, monat)) return; // stays on the list of what was not transferred, see reconcile
  post(ctx, { bukrs, blart: 'CF', bldat: budat, budat, monat, bktxt: 'CO ' + belnr, awtyp: 'COFIT', awkey: belnr + kokrs, glvor: 'COFI', lines: [...m].flatMap(([k, v]) => { const [a, b] = k.split('|'); return [{ hkont, shkzg: 'S', wrbtr: v, prctr: b, PPRCT: a, sgtxt: vrgng, XAUTO: 'X' }, { hkont, shkzg: 'H', wrbtr: v, prctr: a, PPRCT: b, sgtxt: vrgng, XAUTO: 'X' }]; }) });
});

// For reconcile: every cost document that crosses profit centres has its FI document with the same amount.
export function check(db, add) {
  if (!active(db) || !db.count('T030', { KTOSL: 'CO1' })) return; const want = new Map(), cos = new Map(db.select('TKA02', {}).map(r => [r.BUKRS, r.KOKRS]));
  for (const [bukrs, kokrs] of cos) { const list = new Map(); if (!account(db, bukrs)) continue;
    for (const r of db.query(`SELECT e."BELNR" n,e."OBJNR" o,e."PAROB" p,e."WKGBTR" v,e."VRGNG" g FROM "COEP" e JOIN "COBK" h ON h."MANDT"=e."MANDT" AND h."KOKRS"=e."KOKRS" AND h."BELNR"=e."BELNR" WHERE e."KOKRS"=? AND e."WRTTP"='04' AND e."PAROB"<>'' AND e."OBJNR"<>'' AND e."VRGNG" NOT IN ('COIN','RKP1') AND e."BUKRS"=? AND e."WKGBTR">0`, kokrs, bukrs)) list.set(r.n, [...(list.get(r.n) || []), { from: r.p, to: r.o, value: r.v }]);
    for (const [n, l] of list) { const v = r2([...crossing(db, bukrs, l).values()].reduce((a, b) => a + b, 0)); if (v) want.set(bukrs + '/' + n, v); } }
  const have = new Map(db.query(`SELECT k."BUKRS"||'/'||SUBSTR(k."AWKEY",1,10) k,ROUND(SUM(s."DMBTR"),2) v FROM "BKPF" k JOIN "BSEG" s ON s."MANDT"=k."MANDT" AND s."BUKRS"=k."BUKRS" AND s."BELNR"=k."BELNR" AND s."GJAHR"=k."GJAHR" AND s."SHKZG"='S' WHERE k."AWTYP"='COFIT' GROUP BY 1`).map(r => [r.k, r.v]));
  for (const k of new Set([...want.keys(), ...have.keys()])) if (Math.abs((want.get(k) || 0) - (have.get(k) || 0)) > 0.02) add('CO_FI_INTEGRATION', k, want.get(k) || 0, have.get(k) || 0);
}
