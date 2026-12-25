// Do the books of this area agree, do SAP's rules hold, and which problems are hidden in it.
import * as germany from './germany.js';
import { r2, sum, pad, addDays } from '../../core/util.js';
import { charged, budgetOf } from './cost.js';
import { members } from './settings.js';
import { reconcile as profitCentres } from './pca.js';
import * as profitability from './copa-audit.js';
import { reconcile as commitments } from './commitments.js';
const WKG = Array.from({ length: 16 }, (_, i) => 'WKG' + pad(i + 1, 3)), near = (a, b) => Math.abs((a || 0) - (b || 0)) < 0.005;

export function reconcile(db) {
  const bad = [], add = (check, key, expected, actual) => bad.push({ check, key, expected: typeof expected === 'number' ? r2(expected) : expected, actual: typeof actual === 'number' ? r2(actual) : actual }), q = (s, ...a) => db.query(s, ...a), id = r => [r.BUKRS, r.ANLN1, r.ANLN2, r.GJAHR, r.AFABE].join('/');
  const same = (check, want, got) => { for (const k of new Set([...want.keys(), ...got.keys()])) if (!near(want.get(k), got.get(k))) add(check, k, want.get(k) || 0, got.get(k) || 0); }, map = rows => new Map(rows.map(r => [id(r), r.v]));
  const K = '"BUKRS","ANLN1","ANLN2","GJAHR"', C = db.select('ANLC', {}, { order: 'BUKRS, ANLN1, ANLN2, AFABE, GJAHR' }), of = f => new Map(C.map(r => [id(r), f(r)]));
  // Yearly values of the assets against their line items
  same('ANLC_VS_ANEP', map(q(`SELECT ${K},"AFABE",SUM("ANBTR") v FROM "ANEP" GROUP BY 1,2,3,4,5`)), of(r => r.ANSWL)); same('ANLC_VS_ANEA', map(q(`SELECT ${K},"AFABE",SUM("NAFAV"+"NAFAL") v FROM "ANEA" GROUP BY 1,2,3,4,5`)), of(r => r.NAFAV + r.NAFAL));
  same('ANLC_VS_ANLP', map(q(`SELECT ${K},"AFABER" "AFABE",SUM("NAFAZ") v FROM "ANLP" GROUP BY 1,2,3,4,5`)), of(r => r.NAFAG));
  C.forEach((r, i) => { const n = C[i + 1]; if (n && id({ ...n, GJAHR: r.GJAHR }) === id(r) && !(near(n.KANSW, r.KANSW + r.ANSWL) && near(n.KNAFA, r.KNAFA + r.NAFAP + r.NAFAV + r.NAFAL))) add('ANLC_CARRYFORWARD', id(n), r.KANSW + r.ANSWL, n.KANSW); });
  // Assets against the general ledger, per company code and account. Posted depreciation counts, not planned.
  const acc = new Map(q(`SELECT a."BUKRS"||a."ANLN1"||a."ANLN2" k, t."KTANSW" cost, b."KTNAFB" depr FROM "ANLA" a JOIN "T001" c ON c."MANDT"=a."MANDT" AND c."BUKRS"=a."BUKRS" JOIN "T095" t ON t."MANDT"=a."MANDT" AND t."KTOPL"=c."KTOPL" AND t."KTOGR"=a."KTOGR" AND t."AFABE"='01' LEFT JOIN "T095B" b ON b."MANDT"=a."MANDT" AND b."KTOPL"=c."KTOPL" AND b."KTOGR"=a."KTOGR" AND b."AFABE"='01'`).map(r => [r.k, r])), books = new Map(), put = (k, v) => books.set(k, r2((books.get(k) || 0) + v)); let before = '';
  for (const r of C) { if (r.AFABE !== '01') continue; const k = r.BUKRS + r.ANLN1 + r.ANLN2, a = acc.get(k), first = k !== before; before = k; put(`${r.BUKRS}/${a.cost}`, (first ? r.KANSW : 0) + r.ANSWL); const d = (first ? r.KNAFA : 0) + r.NAFAG + r.NAFAV + r.NAFAL; if (d || a.depr) put(`${r.BUKRS}/${a.depr}`, d); }
  same('ASSETS_VS_GL', books, new Map(q(`SELECT g."BUKRS"||'/'||g."RACCT" k, SUM((CASE WHEN g."RYEAR"=(SELECT MIN("RYEAR") FROM "GLT0" x WHERE x."BUKRS"=g."BUKRS") THEN g."HSLVT" ELSE 0 END)+${WKG.map((_, i) => `g."HSL${pad(i + 1, 2)}"`).join('+')}) v FROM "GLT0" g JOIN "SKB1" s ON s."MANDT"=g."RCLNT" AND s."BUKRS"=g."BUKRS" AND s."SAKNR"=g."RACCT" WHERE s."MITKZ"='A' GROUP BY 1`).map(r => [r.k, r.v])));
  // Totals of controlling against the line items, per object, year, cost element and period. The months before December 2024 have no line items any more: period 8 of the Indian year, period 11 of the German one.
  const tot = new Map(), item = new Map(); for (const t of ['COSP', 'COSS']) for (const r of db.select(t, { WRTTP: '04', VERSN: '000' }, { fields: ['OBJNR', 'GJAHR', 'KSTAR', ...WKG] })) WKG.forEach((f, i) => { if (r[f] && r.GJAHR + pad(i + 1, 3) > (r.OBJNR.startsWith('KS3000') ? '2024011' : '2024008')) { const k = `${r.OBJNR}/${r.GJAHR}/${r.KSTAR}/${pad(i + 1, 3)}`; tot.set(k, r2((tot.get(k) || 0) + r[f])); } });
  for (const r of q(`SELECT "OBJNR"||'/'||"GJAHR"||'/'||"KSTAR"||'/'||"PERIO" k, SUM("WKGBTR") v FROM "COEP" WHERE "WRTTP"='04' AND "VERSN"='000' AND "GJAHR"||"PERIO">CASE WHEN "OBJNR" LIKE 'KS3000%' THEN '2024011' ELSE '2024008' END GROUP BY 1`)) item.set(r.k, r.v); same('CO_TOTALS_VS_ITEMS', item, tot);
  // Costs that came from accounting, on orders. Those on cost centres are checked in modules/reports.js. Production settles with its own controlling document (KOAO).
  // The item of a co-product (OP, order number, item) counts with its order, because the line in accounting names only the order.
  // Up to November 2024 only what still has its finance document: the others are archived.
  const co = new Map(q(`SELECT "BUKRS"||'/'||"GJAHR"||'/'||"KSTAR"||'/OR'||substr("OBJNR",3,12) k, SUM("WOGBTR") v FROM "COEP" e WHERE ("VRGNG"='COIN' OR "VRGNG"='KOAO' AND "KSTAR"='0000895000') AND "WRTTP"='04' AND ("OBJNR" LIKE 'OR%' OR "OBJNR" LIKE 'OP%') AND ("GJAHR"||"PERIO">'2024008' OR EXISTS (SELECT 1 FROM "COBK" c WHERE c."MANDT"=e."MANDT" AND c."KOKRS"=e."KOKRS" AND c."BELNR"=e."BELNR" AND c."AWTYP"||c."REFBN"||c."AWORG" IN (SELECT "AWTYP"||"AWKEY" FROM "BKPF" WHERE "BUDAT"<='20241130'))) GROUP BY 1`).map(r => [r.k, r.v]));
  same('ORDER_COSTS_VS_FI', new Map(q(`SELECT b."BUKRS"||'/'||b."GJAHR"||'/'||b."HKONT"||'/'||a."OBJNR" k, SUM(CASE b."SHKZG" WHEN 'S' THEN b."DMBTR" ELSE -b."DMBTR" END) v FROM "BSEG" b JOIN "BKPF" h ON h."MANDT"=b."MANDT" AND h."BUKRS"=b."BUKRS" AND h."BELNR"=b."BELNR" AND h."GJAHR"=b."GJAHR" JOIN "AUFK" a ON a."MANDT"=b."MANDT" AND a."AUFNR"=b."AUFNR" WHERE b."AUFNR"<>'' AND h."BSTAT" NOT IN ('D','S') AND EXISTS (SELECT 1 FROM "CSKB" k WHERE k."MANDT"=b."MANDT" AND k."KSTAR"=b."HKONT") GROUP BY 1`).map(r => [r.k, r.v])), co);
  for (const r of q(`SELECT e."BELNR" b, SUM(e."WKGBTR") v FROM "COEP" e WHERE e."VRGNG" IN ('RKIU','RKIV','RKU1','RKU3') AND e."PAROB" NOT LIKE 'EO%' GROUP BY 1 HAVING ABS(SUM(e."WKGBTR"))>0.005`)) add('ALLOCATION_NOT_ZERO', r.b, 0, r.v); commitments(db, bad); return profitability.reconcile(db, profitCentres(db, bad));
}

const LIVE = `FROM "ANLA" a JOIN "ANLZ" z ON z."MANDT"=a."MANDT" AND z."BUKRS"=a."BUKRS" AND z."ANLN1"=a."ANLN1" AND z."ANLN2"=a."ANLN2" AND z."BDATU"='99991231' JOIN "ANLC" v ON v."MANDT"=a."MANDT" AND v."BUKRS"=a."BUKRS" AND v."ANLN1"=a."ANLN1" AND v."ANLN2"=a."ANLN2" AND v."AFABE"='01' JOIN "T093C" y ON y."MANDT"=a."MANDT" AND y."BUKRS"=a."BUKRS" AND v."GJAHR"=y."LGJAHR" WHERE a."DEAKT"='00000000' AND v."KANSW"+v."ANSWL">0`;
const live = db => db.query(`SELECT a.*, z."KOSTL" kostl, z."WERKS" werks, v."KANSW"+v."ANSWL" cost, v."KNAFA"+v."NAFAP"+v."NAFAV"+v."NAFAL" acc, v."NAFAP" plan, v."KNAFA" old ${LIVE} ORDER BY a."BUKRS",a."ANLN1",a."ANLN2"`), key = a => `${a.BUKRS}/${a.ANLN1}/${a.ANLN2}`, key2 = a => `${a.bukrs}/${a.anln1}/${a.anln2}`;

export function verify(sys, c, assert) {
  const { db } = sys, n = (s, ...a) => db.query(s, ...a)[0].n, end = sys.now || c.end, full = end >= '20261101', T = sys.truth;
  assert.equal(n(`SELECT COUNT(*) n FROM "ANLC" WHERE "KANSW"+"ANSWL"+"KNAFA"+"NAFAP"+"NAFAV"+"NAFAL"<-0.005`), 0, 'no asset is worth less than nothing');
  assert.equal(n(`SELECT COUNT(*) n FROM "ANLC" v JOIN "ANLA" a ON a."MANDT"=v."MANDT" AND a."BUKRS"=v."BUKRS" AND a."ANLN1"=v."ANLN1" AND a."ANLN2"=v."ANLN2" JOIN "T093C" y ON y."MANDT"=v."MANDT" AND y."BUKRS"=v."BUKRS" AND y."LGJAHR"=v."GJAHR" WHERE a."DEAKT"<>'00000000' AND ABS(v."KANSW"+v."ANSWL")+ABS(v."KNAFA"+v."NAFAP"+v."NAFAV"+v."NAFAL")>0.005`), 0, 'a retired asset has no value left');
  assert.equal(n(`SELECT COUNT(*) n FROM "ANLP" p JOIN "ANLA" a ON a."MANDT"=p."MANDT" AND a."BUKRS"=p."BUKRS" AND a."ANLN1"=p."ANLN1" AND a."ANLN2"=p."ANLN2" WHERE a."KTOGR" IN ('00010000','00040000')`), 0, 'land and assets under construction are not depreciated');
  assert.equal(n(`SELECT COUNT(*) n FROM "ANLC" v JOIN "T093B" b ON b."MANDT"=v."MANDT" AND b."BUKRS"=v."BUKRS" AND b."AFABE"='01' WHERE v."AFABE"='01' AND v."GJAHR">'2023' AND v."GJAHR"<=b."ABGJA" AND ABS(v."NAFAP"-v."NAFAG")>0.005`), 0, 'closed years are posted in full');
  assert.equal(n(`SELECT COUNT(*) n FROM "BSEG" s JOIN "SKB1" b ON b."MANDT"=s."MANDT" AND b."BUKRS"=s."BUKRS" AND b."SAKNR"=s."HKONT" WHERE b."MITKZ"='A' AND s."KOART"<>'A'`), 0, 'nobody posts to asset accounts by hand');
  for (const b of c.companies) for (let d = c.start; addDays(d, 31).slice(0, 6) <= end.slice(0, 6); d = addDays(d.slice(0, 6) + '28', 5).slice(0, 6) + '01') assert.ok(n(`SELECT COUNT(*) n FROM "BKPF" WHERE "BLART"='AF' AND "BUKRS"=? AND "BUDAT" LIKE ?`, b.bukrs, d.slice(0, 6) + '%'), `no depreciation in ${d.slice(0, 6)}`);
  assert.equal(n(`SELECT COUNT(*) n FROM "BKPF" k WHERE k."AWTYP"='AMDP' AND k."BUDAT" LIKE '____03__' AND k."CPUDT">substr(k."BUDAT",1,4)||'0430'`), 0, 'March is not posted after April');
  const all = new Set(members(db, '0101', 'RPSTD').flat()); for (const k of db.select('CSKS', { KOKRS: '1000' })) assert.ok(all.has(k.KOSTL), `cost centre ${k.KOSTL} is not in the standard hierarchy`);
  assert.equal(n(`SELECT COUNT(*) n FROM "COEP" e JOIN "COBK" k ON k."MANDT"=e."MANDT" AND k."KOKRS"=e."KOKRS" AND k."BELNR"=e."BELNR" JOIN "CSKS" s ON e."OBJNR" LIKE 'KS%' AND s."MANDT"=e."MANDT" AND s."KOKRS"=substr(e."OBJNR",3,4) AND s."KOSTL"=substr(e."OBJNR",7) WHERE k."BUDAT">s."DATBI"`), 0, 'nothing is posted on a closed cost centre');
  assert.equal(n(`SELECT COUNT(*) n FROM "AUFK" a JOIN "JEST" j ON j."MANDT"=a."MANDT" AND j."OBJNR"=a."OBJNR" AND j."STAT"='I0046' AND j."INACT"='' JOIN (SELECT "OBJNR" o, ROUND(SUM("WKGBTR"),2) v FROM "COEP" WHERE "WRTTP"='04' GROUP BY 1) x ON x.o=a."OBJNR" WHERE a."AUTYP"='01' AND x.v<>0`), 0, 'a closed order has no balance');
  assert.equal(n(`SELECT COUNT(*) n FROM "BSEG" WHERE "GVTYP"<>'' AND "PRCTR"=''`), 0, 'every profit and loss line has a profit centre');
  if (germany.here(db)) {
    const most = n(`SELECT COUNT(*) n FROM "ANLA" WHERE "BUKRS"='3000'`); assert.ok(most >= 15 && most <= 40, `${most} assets in company 3000`);
    for (let d = '20240101'; addDays(d, 31).slice(0, 6) <= end.slice(0, 6); d = addDays(d.slice(0, 6) + '28', 5).slice(0, 6) + '01') assert.equal(n(`SELECT COUNT(DISTINCT "PERAF") n FROM "ANLP" WHERE "BUKRS"='3000' AND "GJAHR"=? AND "PERAF"=?`, d.slice(0, 4), '0' + d.slice(4, 6)), 1, `no depreciation in company 3000 in ${d.slice(0, 6)}`);
  }
  profitability.verify(sys, c, assert);
  assert.equal(n(`SELECT COUNT(*) n FROM "CSKS" WHERE "VERAK"='Department head'`), 0, 'every cost centre names a person');
  const mine = 'AS01 AS02 AS11 F-90 ABZON ABAVN ABAON F-92 ABUMN AIAB AIBU AB08 AFAB AJRW AJAB KS02 KP06 KO01 KO02 KO22 KO24 KO88 KO8G KB11N KB61 KSV5 KSU5'.split(' '), no = sys.failed.filter(f => mine.includes(f.tcode)); assert.ok(no.length <= 20, `${no.length} refusals: ${JSON.stringify(no.slice(0, 5))}`);
  if (!full) return; const ran = new Set([...sys.usage.keys()].map(k => k.split('|')[1])); for (const t of mine) assert.ok(ran.has(t) || t === 'F-92', `${t} was never used`);
  const kinds = ['ASSET_GONE', 'ASSET_CC_CLOSED', 'ASSET_CC_PLANT', 'AUC_OLD', 'ASSET_DUPLICATE', 'DEPR_MISSING', 'ORDER_OPEN_OLD', 'ORDER_OVER_BUDGET', 'CC_UNUSED', 'ASSET_WRONG_CLASS'], none = k => !T.some(t => t.kind === k); assert.deepEqual(kinds.filter(none), [], 'every kind is there'); assert.ok(kinds.filter(k => none(k + '_DECOY')).length <= 3, 'most kinds have look-alikes');
}

// Adds the hidden problems of this area to the answer key. Definitions are in KINDS.md.
export function derive(sys, c) {
  const { db } = sys, { notes, vendors } = sys.master.controlling, end = sys.now || c.end, ago = days => addDays(end, -days), seen = new Set(), r = sys.rng.fork('controlling/answers');
  const add = (kind, sub, k, more = {}) => { if (seen.has(kind + k)) return; seen.add(kind + k); sys.truth.push({ kind, sub, key: k, ...more }); }, some = (list, n) => r.shuffle(list).slice(0, n);
  const assets = live(db), at = new Map(assets.map(a => [key(a), a])), centres = Map.groupBy(db.select('CSKS', { KOKRS: '1000' }, { order: 'KOSTL, DATBI' }), k => k.KOSTL), centre = k => centres.get(k)?.at(-1), spent = a => a.old < 0 && a.cost * 0.95 + a.acc < 0.01 && !a.plan;
  // Written off, and not seen in a count for five years. Those that were counted lately are still in use.
  const five = `${+end.slice(0, 4) - 5}${end.slice(4)}`, old = assets.filter(a => a.INKEN && a.IVDAT > '19000101' && spent(a)); for (const a of old) if (a.IVDAT < five) add('ASSET_GONE', 'master', key(a), { expected: { lastCount: a.IVDAT, cost: a.cost } }); for (const a of some(old.filter(a => a.IVDAT > ago(700)), 6)) add('ASSET_GONE_DECOY', 'master', key(a), { note: 'Fully depreciated but counted lately, so it is still there' });
  // Place and cost centre
  for (const a of assets) { const k = centre(a.kostl); if (!k) continue; if (k.DATBI < end) add('ASSET_CC_CLOSED', 'master', key(a), { expected: { costCentre: a.kostl, closed: k.DATBI } }); else if (a.werks && k.WERKS && a.werks !== k.WERKS) add('ASSET_CC_PLANT', 'master', key(a), { expected: { plant: a.werks, costCentrePlant: k.WERKS } }); }
  for (const a of some(assets.filter(a => a.werks && centre(a.kostl) && !centre(a.kostl).WERKS && centre(a.kostl).DATBI >= end), 4)) add('ASSET_CC_PLANT_DECOY', 'master', key(a), { note: 'The cost centre belongs to no plant, so there is no conflict' });
  const moved = db.select('ANLZ', { BDATU: { op: '<>', v: '99991231' } }).filter(z => (centre(z.KOSTL)?.DATBI || '9') < end && at.has(key(z)) && centre(at.get(key(z)).kostl)?.DATBI >= end); for (const z of some(moved, 4)) add('ASSET_CC_CLOSED_DECOY', 'master', key(z), { note: 'Only an earlier time interval names the closed cost centre' });
  // Projects
  const lastPosting = a => db.query('SELECT MAX("BUDAT") d FROM "ANEK" WHERE "BUKRS"=? AND "ANLN1"=? AND "ANLN2"=?', a.BUKRS, a.ANLN1, a.ANLN2)[0].d || a.ZUGDT; for (const a of assets.filter(a => a.XOPVW)) { const d = lastPosting(a), x = { expected: { value: r2(a.cost), lastPosting: d } }; if (d < ago(365)) add('AUC_OLD', 'transactions', key(a), x); else add('AUC_OLD_DECOY', 'transactions', key(a), { note: 'Still being built: money was posted within the last year' }); }
  // Entered twice, and pairs that really are two machines
  for (const g of Map.groupBy(assets.filter(a => a.SERNR), a => a.BUKRS + a.TYPBZ + a.SERNR).values()) for (let i = 1; i < g.length; i++) add('ASSET_DUPLICATE', 'master', [key(g[0]), key(g[i])].sort().join('+'), { expected: { serial: g[0].SERNR, cost: g[i].cost } });
  for (const [a, b] of notes.pairs || []) if (at.has(key2(a)) && at.has(key2(b))) add('ASSET_DUPLICATE_DECOY', 'master', [key2(a), key2(b)].sort().join('+'), { note: 'Same type, day and price, but another serial number' });
  for (const a of notes.wrong) if (at.has(key2(a))) add('ASSET_WRONG_CLASS', 'master', key2(a), { expected: { class: pad(a.wrong, 8) } }); if (at.has(key2(notes.cabinet))) add('ASSET_WRONG_CLASS_DECOY', 'master', key2(notes.cabinet), { note: 'A cabinet for servers is furniture' });
  // Depreciation that one run left out. What came into the books after the run was not left out.
  const posted = new Set(db.select('ANLP', { AFABER: '01' }, { fields: ['BUKRS', 'ANLN1', 'ANLN2', 'GJAHR', 'PERAF'] }).map(p => `${key(p)}/${p.GJAHR}/${p.PERAF}`)); for (const m of notes.missing) { const k = `${key2(m)}/${m.gjahr}/${m.period}`; if (!posted.has(k)) add('DEPR_MISSING', 'transactions', k, { note: m.text }); }
  const late = db.query(`SELECT e."BUKRS",e."ANLN1",e."ANLN2",e."GJAHR",e."MONAT" FROM "ANEK" e JOIN "ANLA" a ON a."MANDT"=e."MANDT" AND a."BUKRS"=e."BUKRS" AND a."ANLN1"=e."ANLN1" AND a."ANLN2"=e."ANLN2" WHERE a."XAKTIV"='X' AND a."DEAKT"='00000000' AND substr(e."CPUDT",1,6)>substr(e."BZDAT",1,6) AND e."BUDAT"=a."ZUGDT" AND a."KTOGR"<>'00050000' ORDER BY 1,2,3`).map(e => `${key(e)}/${e.GJAHR}/${pad(e.MONAT, 3)}`).filter(k => !posted.has(k) && !seen.has('DEPR_MISSING' + k)); for (const k of some(late, 6)) add('DEPR_MISSING_DECOY', 'transactions', k, { note: 'Entered after the run of that month' });
  // Orders
  for (const a of db.select('AUFK', { AUTYP: '01', BUKRS: c.companies.map(x => x.bukrs) }, { order: 'AUFNR' })) {
    const closed = db.count('JEST', { OBJNR: a.OBJNR, STAT: 'I0046', INACT: '' }) > 0, left = r2(db.query('SELECT COALESCE(SUM("WKGBTR"),0) v FROM "COEP" WHERE "OBJNR"=? AND "WRTTP"=\'04\'', a.OBJNR)[0].v), spentOn = charged(db, a.OBJNR), budget = budgetOf(db, a.OBJNR);
    if (!closed && a.ERDAT < ago(365)) add(left ? 'ORDER_OPEN_OLD' : 'ORDER_OPEN_OLD_DECOY', 'transactions', a.AUFNR, left ? { expected: { balance: left } } : { note: 'Not closed yet, but everything was settled' });
    if (budget && spentOn > budget) add('ORDER_OVER_BUDGET', 'transactions', a.AUFNR, { expected: { budget, costs: spentOn } }); else if (budget && db.count('BPGE', { OBJNR: a.OBJNR, VORGA: 'KBN0' }) && spentOn > db.one('BPGE', { OBJNR: a.OBJNR, VORGA: 'KBUD' }).WLGES) add('ORDER_OVER_BUDGET_DECOY', 'transactions', a.AUFNR, { note: 'Above the first budget, but a supplement covers it' });
  }
  // Cost centres
  const count = new Map(db.query(`SELECT substr("OBJNR",7) k, COUNT(*) n FROM "COEP" WHERE "OBJNR" LIKE 'KS1000%' GROUP BY 1`).map(x => [x.k, x.n])), valid = [...centres].filter(([, l]) => l.at(-1).DATBI >= end && l[0].DATAB < ago(365)).map(([k]) => k); for (const k of valid) if (!count.get(k)) add('CC_UNUSED', 'master', k); for (const k of valid.filter(k => count.get(k)).sort((a, b) => count.get(a) - count.get(b)).slice(0, 4)) add('CC_UNUSED_DECOY', 'master', k, { note: `Few postings, but not none: ${count.get(k)}` });
  for (const v of Object.values(vendors)) if (!db.count('BSIK', { LIFNR: v.lifnr }) && !db.count('BSAK', { LIFNR: v.lifnr }) && !db.count('EKKO', { LIFNR: v.lifnr })) add('VENDOR_UNUSED', 'master', v.lifnr);
  profitability.derive(sys, add);
}
