// Does profitability analysis agree with the books, and what is hidden in it.
import { r2, sum, pad } from '../../core/util.js';
import { ERKRS, KE, REVENUE, DEDUCTIONS, VALUES, DIVIDE } from './copa-data.js';
import { missing } from './copa-history.js';
const q = n => `"${n}"`, SLOTS = ['001', '002', '003', '004'], WKG = Array.from({ length: 16 }, (_, i) => 'WKG' + pad(i + 1, 3)), NEW = '2024008'; // up to November 2024 there are only totals
export const here = db => db.count('TKA01', { ERKRS }) > 0;
const accounts = `(SELECT "KSTAR" FROM "CSKB" WHERE "KOKRS"='1000' AND "KATYP" IN ('11','12'))`, sales = [...REVENUE.map(f => [f, 1]), ...DEDUCTIONS.map(f => [f, -1])];

/* Revenue in the ledger against revenue in profitability analysis (what KE5T does), by company and month: { key, ledger, copa, orders, unmapped, missing, rest }.
   ledger: revenue less deductions, cost elements 11 and 12. copa: record types F and B. orders: revenue that a project or order received, which comes later by settlement. unmapped: condition types without a value field. missing: invoices without a line item. rest: must be rounding. */
export function agreement(db) {
  const rows = new Map(), at = k => { if (!rows.has(k)) rows.set(k, { key: k, ledger: 0, copa: 0, orders: 0, unmapped: 0, missing: 0, lines: 0 }); return rows.get(k); }, add = (k, f, v) => { const r = at(k); r[f] = r2(r[f] + v); };
  for (const g of db.query(`SELECT "BUKRS" b,"RYEAR" y,${Array.from({ length: 16 }, (_, i) => `SUM("HSL${pad(i + 1, 2)}") m${i + 1}`).join(',')} FROM "GLT0" WHERE "RYEAR">='2023' AND "BUKRS" IN (SELECT "BUKRS" FROM "TKA02" WHERE "KOKRS"='1000') AND "RACCT" IN ${accounts} GROUP BY 1,2`)) for (let m = 1; m <= 16; m++) if (g['m' + m]) add(`${g.b}/${g.y}/${pad(m, 3)}`, 'ledger', -g['m' + m]);
  for (const t of db.query(`SELECT s."BUKRS" b,t."PERBL" p,${SLOTS.map(n => sales.map(([f, x]) => `${x > 0 ? '+' : '-'}SUM(t.${q(f + n)})`).join('') + ' s' + +n).join(',')} FROM ${q(KE(3))} t JOIN ${q(KE(4))} s ON s."MANDT"=t."MANDT" AND s."AKTBO"='X' AND s."PAOBJNR"=t."PAOBJNR" WHERE t."VRGAR" IN ('F','B') AND t."PLIKZ"='0' GROUP BY 1,2`)) for (let n = 1; n <= 4; n++) if (t['s' + n]) add(`${t.b}/${t.p.slice(0, 4)}/${pad((+t.p.slice(4) - 1) * 4 + n, 3)}`, 'copa', t['s' + n]);
  const signed = `SUM(CASE b."SHKZG" WHEN 'H' THEN b."DMBTR" ELSE -b."DMBTR" END)`, month = `b."BUKRS"||'/'||b."GJAHR"||'/0'||h."MONAT"`, doc = `JOIN "BKPF" h ON h."MANDT"=b."MANDT" AND h."BUKRS"=b."BUKRS" AND h."BELNR"=b."BELNR" AND h."GJAHR"=b."GJAHR"`;
  for (const l of db.query(`SELECT ${month} k,${signed} v FROM "BSEG" b ${doc} WHERE b."HKONT" IN ${accounts} AND (b."AUFNR"<>'' OR b."NPLNR"<>'' OR b."KOSTL"<>'' OR b."PROJK"<>'00000000') AND b."PAOBJNR"='0000000000' AND h."BSTAT" NOT IN ('D','S') GROUP BY 1`)) add(l.k, 'orders', l.v);
  for (const l of db.query(`SELECT ${month} k,COUNT(*) n FROM "BSEG" b ${doc} WHERE b."HKONT" IN ${accounts} AND b."PAOBJNR"<>'0000000000' GROUP BY 1`)) at(l.k).lines = l.n;
  for (const m of missing(db)) for (const l of db.query(`SELECT ${month} k,${signed} v FROM "BKPF" h JOIN "BSEG" b ON b."MANDT"=h."MANDT" AND b."BUKRS"=h."BUKRS" AND b."BELNR"=h."BELNR" AND b."GJAHR"=h."GJAHR" WHERE h."AWTYP"='VBRK' AND h."AWKEY"=? AND b."HKONT" IN ${accounts} AND b."PAOBJNR"<>'0000000000' GROUP BY 1`, m.vbeln)) add(l.k, 'missing', l.v);
  for (const u of unmapped(db)) add(u.k, 'unmapped', u.v);
  return [...rows.values()].map(r => ({ ...r, rest: r2(r.ledger - r.copa - r.orders - r.unmapped - r.missing) })).sort((a, b) => a.key < b.key ? -1 : 1);
}
// Conditions of transferred invoices that post revenue or deductions but have no value field, by month and type.
export const unmapped = db => db.query(`SELECT c.k, v."KSCHL" t, SUM(ROUND(v."KWERT"*h."KURRF",2)*CASE WHEN h."VBTYP" IN ('O','6','N') THEN -1 ELSE 1 END) v, COUNT(*) n FROM (SELECT DISTINCT "RBELN" r,"RPOSN" p,"BUKRS"||'/'||"GJAHR"||'/'||"PERDE" k FROM ${q(KE(1))} WHERE "VRGAR"='F') c CROSS JOIN "VBRK" h ON h."MANDT"='${db.mandt}' AND h."VBELN"=c.r CROSS JOIN "KONV" v ON v."MANDT"=h."MANDT" AND v."KNUMV"=h."KNUMV" AND v."KPOSN"=c.p
  WHERE v."KSTAT"='' AND v."KVSL1"<>'' AND v."KOAID"<>'D' AND v."KINAK"='' AND NOT EXISTS (SELECT 1 FROM "T258I" m WHERE m."MANDT"=v."MANDT" AND m."ERKRS"='${ERKRS}' AND m."KAPPLKE"='V' AND m."KSCHL"=v."KSCHL") GROUP BY 1,2`);
// What a cost centre still has after the last assessment, for the year of that run.
export function leftover(db) {
  const run = db.query(`SELECT "GJAHR" y, MAX("PERAB") p FROM "COBK" WHERE "VRGNG"='RKIU' AND "BLTXT" LIKE 'Cycle PA%' GROUP BY 1 ORDER BY 1 DESC LIMIT 1`)[0]; if (!run) return [];
  const f = WKG.slice(run.y === '2024' ? 8 : 0, +run.p), all = new Map(); for (const t of ['COSP', 'COSS']) for (const r of db.query(`SELECT substr("OBJNR",7,10) k,${f.map(x => `SUM(${q(x)})`).join('+')} v FROM ${q(t)} WHERE "WRTTP"='04' AND "GJAHR"=? AND ("OBJNR" LIKE 'KS1000%' OR "OBJNR" LIKE 'KL1000%') GROUP BY 1`, run.y)) all.set(r.k, r2((all.get(r.k) || 0) + r.v)); return [...all].map(([kostl, value]) => ({ kostl, value, year: run.y, period: run.p })).sort((a, b) => a.kostl < b.kostl ? -1 : 1);
}

export function reconcile(db, bad) {
  if (!here(db)) return bad; const add = (check, key, expected, actual) => bad.push({ check, key, expected, actual }), near = (a, b, t = 0.005) => Math.abs((a || 0) - (b || 0)) <= t;
  // Each invoice line can be a paisa off: finance and profitability analysis translate foreign currency on their own.
  for (const r of agreement(db)) if (Math.abs(r.rest) > (r.key.slice(5).replace('/', '') <= NEW ? 0.05 : 0.01 * r.lines + 0.02)) add('COPA_REVENUE_VS_GL', r.key, r2(r.ledger - r.orders - r.unmapped - r.missing), r.copa);
  // Totals against line items, actual and plan
  const f = VALUES.map(v => v.name), items = new Map(), totals = new Map(), put = (m, k, v) => { if (v) m.set(k, r2((m.get(k) || 0) + v)); }, all = n => f.map(x => `SUM(${q(x + n)})`);
  for (const r of db.query(`SELECT "PAOBJNR"||'/'||"VRGAR"||'/'||"PERIO" k,${f.map((x, i) => `SUM(${q(x)}) v${i}`).join(',')} FROM ${q(KE(1))} WHERE "PERIO">? GROUP BY 1`, NEW)) f.forEach((x, i) => put(items, r.k + '/' + x, r['v' + i]));
  for (const r of db.query(`SELECT "PAOBJNR" p,"VRGAR" t,"PERBL" b,${SLOTS.flatMap(s => all(s).map((x, i) => `${x} v${+s}_${i}`)).join(',')} FROM ${q(KE(3))} WHERE "PLIKZ"='0' GROUP BY 1,2,3`)) for (const s of SLOTS) { const per = r.b.slice(0, 4) + pad((+r.b.slice(4) - 1) * 4 + +s, 3); if (per > NEW) f.forEach((x, i) => put(totals, `${r.p}/${r.t}/${per}/${x}`, r[`v${+s}_${i}`])); }
  for (const k of new Set([...items.keys(), ...totals.keys()])) if (!near(items.get(k), totals.get(k), 0.02)) add('COPA_TOTALS_VS_ITEMS', k, items.get(k) || 0, totals.get(k) || 0);
  const planned = (t, more) => db.query(`SELECT "VERSI"||'/'||"PERBL" k,${SLOTS.map(s => `SUM("ERLOS${s}")`).join('+')} v FROM ${q(t)} WHERE ${more} GROUP BY 1`), plan = new Map(planned(KE(2), '1=1').map(r => [r.k, r.v])); for (const r of planned(KE(3), `"PLIKZ"='1'`)) if (!near(plan.get(r.k), r.v, 0.02)) add('COPA_PLAN_VS_ITEMS', r.k, r2(plan.get(r.k) || 0), r2(r.v));
  // Cost of sales against the invoices, settlement and assessment against controlling. Costs count plus, revenue minus.
  for (const r of db.query(`SELECT c."RBELN" b, c."RPOSN" p, c."VRPRS" v, ROUND(i."WAVWR"*CASE WHEN h."VBTYP" IN ('O','6','N') THEN -1 ELSE 1 END,2) w FROM ${q(KE(1))} c JOIN "VBRP" i ON i."MANDT"=c."MANDT" AND i."VBELN"=c."RBELN" AND i."POSNR"=c."RPOSN" JOIN "VBRK" h ON h."MANDT"=i."MANDT" AND h."VBELN"=i."VBELN" WHERE c."VRGAR"='F' AND h."WAERK"='INR' AND ABS(c."VRPRS"-w)>0.02`)) add('COPA_COST_OF_SALES', r.b + '/' + r.p, r.w, r.v);
  const total = VALUES.filter(v => v.kind !== 'Q' && !['VRPRS'].includes(v.name)).map(v => `${v.kind === 'R' ? '-' : '+'}SUM(${q(v.name)})`).join('');
  for (const [type, vrgng] of [['D', 'RKIU'], ['C', 'KOAO']]) {
    const pa = new Map(db.query(`SELECT "BUKRS"||'/'||"PERIO" k,${total} v FROM ${q(KE(1))} WHERE "VRGAR"='${type}' AND "COPA_AWTYP"<>'' ${type === 'C' ? `AND "RKAUFNR" NOT IN (SELECT "AUFNR" FROM "AUFK" WHERE "AUTYP"='10')` : ''} GROUP BY 1`).map(r => [r.k, r2(r.v)])), co = new Map(db.query(`SELECT "BUKRS"||'/'||"GJAHR"||"PERIO" k,-SUM("WKGBTR") v FROM "COEP" WHERE "VRGNG"='${vrgng}' AND "PAROB" LIKE 'EO%' GROUP BY 1`).map(r => [r.k, r2(r.v)])); for (const k of new Set([...pa.keys(), ...co.keys()])) if (!near(pa.get(k), co.get(k), 0.05)) add('COPA_VS_CO_' + vrgng, k, co.get(k) || 0, pa.get(k) || 0);
  }
  // Variances of production orders: what the variance calculation found is what profitability analysis received
  for (const r of db.query(`SELECT a.k, a.v x, b.v y FROM (SELECT 'OR'||"RKAUFNR"||"PERIO" k,${total} v FROM ${q(KE(1))} WHERE "VRGAR"='C' AND "RKAUFNR" IN (SELECT "AUFNR" FROM "AUFK" WHERE "AUTYP"='10') GROUP BY 1) a LEFT JOIN (SELECT CASE WHEN "OBJNR" LIKE 'OP%' THEN 'OR'||substr("OBJNR",3,12) ELSE "OBJNR" END||"GJAHR"||"PERIO" k,-SUM("WKGBTR") v FROM "COEP" WHERE "VRGNG"='KOAO' GROUP BY 1) b ON b.k=a.k WHERE ABS(a.v-COALESCE(b.v,0))>0.05`)) add('COPA_VARIANCE_VS_SETTLEMENT', r.k, r2(r.y || 0), r2(r.x));
  for (const r of db.query(`SELECT "PAOBJNR" p FROM ${q(KE(4))} WHERE "AKTBO"='X' GROUP BY 1 HAVING COUNT(*)>1 UNION SELECT c."PAOBJNR" FROM ${q(KE(1))} c WHERE NOT EXISTS (SELECT 1 FROM ${q(KE(4))} s WHERE s."MANDT"=c."MANDT" AND s."AKTBO"='X' AND s."PAOBJNR"=c."PAOBJNR") UNION SELECT a."PAOBJNR" FROM ${q(KE(4, '_ACCT'))} a WHERE NOT EXISTS (SELECT 1 FROM ${q(KE(4))} s WHERE s."MANDT"=a."MANDT" AND s."AKTBO"='X' AND s."PAOBJNR"=a."CE4KEY")`)) add('COPA_SEGMENT', r.p, 1, 0);
  return bad;
}

export function verify(sys, c, assert) {
  const { db } = sys, n = (s, ...a) => db.query(s, ...a)[0].n, full = (sys.now || c.end) >= '20261101'; if (!here(db)) return;
  assert.ok(n(`SELECT COUNT(*) n FROM "CSKB" WHERE "KOKRS"='1000' AND "KATYP" IN ('11','12')`) > 4, 'revenue accounts are cost elements');
  assert.equal(n(`SELECT COUNT(*) n FROM "BSEG" b JOIN "BKPF" h ON h."MANDT"=b."MANDT" AND h."BUKRS"=b."BUKRS" AND h."BELNR"=b."BELNR" AND h."GJAHR"=b."GJAHR" WHERE b."HKONT" IN ${accounts} AND b."BUKRS"<>'3000' AND b."PAOBJNR"='0000000000' AND b."AUFNR"='' AND b."NPLNR"='' AND b."KOSTL"='' AND b."PROJK"='00000000' AND h."CPUDT">=? AND h."BSTAT" NOT IN ('D','S')`, c.start), 0, 'every revenue line has an object');
  assert.equal(n(`SELECT COUNT(*) n FROM "BSEG" b WHERE b."PAOBJNR"<>'0000000000' AND b."MANDT"||b."PAOBJNR" NOT IN (SELECT "MANDT"||"PAOBJNR" FROM ${q(KE(4, '_ACCT'))})`), 0, 'every segment in finance exists');
  const mine = ['KE21N', 'KE4S', 'KEU5', 'KE11', 'KE28', 'KEND', 'KEDE'], no = sys.failed.filter(f => mine.includes(f.tcode)); assert.equal(no.length, 0, JSON.stringify(no.slice(0, 5))); if (!full || !db.count('VBRK', {})) return;
  const ran = new Set([...sys.usage.keys()].map(k => k.split('|')[1])); for (const t of mine) assert.ok(ran.has(t), `${t} was never used`);
  for (const k of ['PA_COND_UNMAPPED', 'PA_DOC_MISSING', 'PA_RULE_GAP', 'PA_CC_NOT_ASSESSED']) assert.ok(sys.truth.some(t => t.kind === k), `no ${k}`);
}

// The hidden problems. Definitions are in KINDS.md.
export function derive(sys, add) {
  const { db } = sys; if (!here(db)) return; const { copa } = sys.master.controlling, r = sys.rng.fork('controlling/copa/answers');
  const types = Map.groupBy(unmapped(db), x => x.t); for (const [t, l] of types) add('PA_COND_UNMAPPED', 'settings', t, { expected: { items: sum(l, x => x.n), amount: r2(sum(l, x => x.v)) } });
  const kept = new Set(db.select('T258I', { ERKRS, KAPPLKE: 'V' }).map(x => x.KSCHL)); for (const x of db.query(`SELECT DISTINCT "KSCHL" k FROM "T683S" WHERE "KAPPL"='V' AND "KSCHL" NOT IN ('','KOFI') ORDER BY 1`)) if (!kept.has(x.k) && !types.has(x.k)) add('PA_COND_UNMAPPED_DECOY', 'settings', x.k, { note: 'A tax or a condition that posts no revenue needs no value field' });
  for (const m of missing(db)) add('PA_DOC_MISSING', 'transactions', m.vbeln, { expected: { invoiceDate: m.fkdat } }); for (const v of r.shuffle(copa.late || []).slice(0, 5)) add('PA_DOC_MISSING_DECOY', 'transactions', v, { note: 'Transferred a week later, so nothing is missing' });
  for (const x of r.shuffle(db.query(`SELECT "VBELN" v FROM "VBRK" WHERE "RFBSK"='B' ORDER BY 1`)).slice(0, 3)) add('PA_DOC_MISSING_DECOY', 'transactions', x.v, { note: 'Not in finance either' });
  for (const x of db.query(`SELECT s."LAND1"||'/'||s."REGIO" k, COUNT(DISTINCT s."KNDNR") n, SUM(c."ERLOS") v FROM ${q(KE(1))} c JOIN ${q(KE(4))} s ON s."MANDT"=c."MANDT" AND s."AKTBO"='X' AND s."PAOBJNR"=c."PAOBJNR" WHERE c."VRGAR"='F' AND s."KNDNR"<>'' AND s."WWREG"='' GROUP BY 1 HAVING v<>0`)) add('PA_RULE_GAP', 'settings', x.k, { expected: { customers: x.n, revenue: r2(x.v) } }); for (const s of copa.spare || []) add('PA_RULE_GAP_DECOY', 'settings', s.replace('|', '/'), { note: 'Not in the rule either, but there is no customer in this state' });
  const senders = new Set(db.select('T811K', { TAB: DIVIDE, SETKIND: '2' }).map(x => x.VALMIN)), lists = leftover(db), at = new Map(lists.map(x => [x.kostl, x])); for (const x of lists) if (Math.abs(x.value) > 1000) { if (!senders.has(x.kostl)) add('PA_CC_NOT_ASSESSED', 'settings', x.kostl, { expected: { balance: x.value, year: x.year, period: x.period } }); }
  for (const x of db.select('CSKS', { KOKRS: '1000' }, { order: 'KOSTL, DATBI' })) if (!senders.has(x.KOSTL) && !(Math.abs(at.get(x.KOSTL)?.value) > 1000)) add('PA_CC_NOT_ASSESSED_DECOY', 'settings', x.KOSTL, { note: 'In no cycle of profitability analysis, but nothing is left on it' });
}
