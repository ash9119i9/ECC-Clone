// Where the books of logistics must agree with each other, and the rules that hold after the history.
import { addDays, r3 } from '../../core/util.js';
const SG = t => `CASE ${t}.SHKZG WHEN 'S' THEN 1 ELSE -1 END`;

export function reconcile(db) {
  const out = [], q = (s, ...a) => db.query(s, ...a), near = 0.005, add = (check, key, expected, actual) => out.push({ check, key, expected, actual });
  const both = (check, a, b, limit = 0.0005) => { const x = new Map(a.map(r => [r.k, r.v])), y = new Map(b.map(r => [r.k, r.v])); for (const k of new Set([...x.keys(), ...y.keys()])) { const p = r3(x.get(k) || 0), n = r3(y.get(k) || 0); if (Math.abs(p - n) > limit) add(check, k, p, n); } };
  // Clearing accounts for freight, insurance and duty against the history of the orders
  both('DELIVERY_COSTS', q(`SELECT p.BUKRS||'/'||t.KONTS k, ROUND(SUM(CASE WHEN z.VGABE='1' THEN -(${SG('z')}) ELSE 0 END*z.AREWR+CASE WHEN z.VGABE='2' THEN ${SG('z')} ELSE 0 END*z.AREWR),2) v FROM EKBZ z JOIN EKPO p ON p.MANDT=z.MANDT AND p.EBELN=z.EBELN AND p.EBELP=z.EBELP JOIN EKKO o ON o.MANDT=z.MANDT AND o.EBELN=z.EBELN JOIN KONV c ON c.MANDT=o.MANDT AND c.KNUMV=o.KNUMV AND c.KPOSN=printf('%06d',z.EBELP) AND c.STUNR=z.STUNR AND c.ZAEHK=z.ZAEHK JOIN T030 t ON t.KTOPL='RPCA' AND t.KTOSL=c.KVSL2 GROUP BY 1`),
    q(`SELECT b.BUKRS||'/'||b.HKONT k, ROUND(SUM(${SG('b')}*b.DMBTR),2) v FROM (SELECT BUKRS,HKONT,SHKZG,DMBTR FROM BSIS UNION ALL SELECT BUKRS,HKONT,SHKZG,DMBTR FROM BSAS) b WHERE b.HKONT IN (SELECT KONTS FROM T030 WHERE KTOSL IN ('FR1','FR2','FR3')) GROUP BY 1`), near);
  // Batches against the storage location
  const batch = q(`SELECT b.MATNR||'/'||b.WERKS||'/'||b.LGORT k, SUM(b.CLABS) a, SUM(b.CINSM) i, SUM(b.CSPEM) s FROM MCHB b GROUP BY 1`), shelf = q(`SELECT d.MATNR||'/'||d.WERKS||'/'||d.LGORT k, d.LABST a, d.INSME i, d.SPEME s FROM MARD d JOIN MARA m ON m.MANDT=d.MANDT AND m.MATNR=d.MATNR WHERE m.XCHPF='X' OR EXISTS (SELECT 1 FROM MARC c WHERE c.MANDT=d.MANDT AND c.MATNR=d.MATNR AND c.WERKS=d.WERKS AND c.BWTTY<>'')`); // with split valuation the valuation type is the batch
  for (const f of 'ais') both('BATCHES_' + { a: 'FREE', i: 'INSPECTION', s: 'BLOCKED' }[f], shelf.map(x => ({ k: x.k, v: x[f] })), batch.map(x => ({ k: x.k, v: x[f] })));
  // Bins against the storage location, by kind of stock
  const bins = q(`SELECT l.LGNUM||'/'||l.MATNR||'/'||l.BESTQ k, SUM(l.GESME) v FROM LQUA l GROUP BY 1`), of = q(`SELECT t.LGNUM||'/'||d.MATNR k, d.LABST a, d.INSME i, d.SPEME s FROM MARD d JOIN T320 t ON t.WERKS=d.WERKS AND t.LGORT=d.LGORT`);
  both('BINS', of.flatMap(x => [{ k: x.k + '/', v: x.a }, { k: x.k + '/Q', v: x.i }, { k: x.k + '/S', v: x.s }]), bins);
  // On the way between plants
  both('TRANSIT', q(`SELECT MATNR||'/'||WERKS k, SUM(TRAME) v FROM MARC WHERE TRAME<>0 GROUP BY 1`), q(`SELECT p.MATNR||'/'||p.WERKS k, SUM(CASE WHEN h.VGABE IN ('1','6') THEN -(${SG('h')})*h.MENGE*p.UMREZ*1.0/p.UMREN ELSE 0 END) v FROM EKBE h JOIN EKPO p ON p.MANDT=h.MANDT AND p.EBELN=h.EBELN AND p.EBELP=h.EBELP JOIN EKKO k ON k.MANDT=p.MANDT AND k.EBELN=p.EBELN WHERE k.BSART='UB' GROUP BY 1`));
  // Contracts: every call-off has its entry and the other way round. Orders of the years before are archived, only their entry is left.
  both('CONTRACT_RELEASES', q(`SELECT KONNR||'/'||KTPNR||'/'||EBELN||'/'||EBELP k, MENGE v FROM EKPO WHERE KONNR<>'' AND LOEKZ=''`), q(`SELECT KONNR||'/'||KTPNR||'/'||EBELN||'/'||EBELP k, MENGE v FROM EKAB WHERE LOEKZ='' AND NOT (BEDAT<'20241201' AND EBELN NOT IN (SELECT EBELN FROM EKKO))`));
  // Kinds of stock against the material documents
  const back = `(s.BWART IN ('651','652') OR (s.BWART IN ('453','457','459') AND s.SHKZG='H') OR (s.BWART IN ('454','458','460') AND s.SHKZG='S'))`, kind = (list, no = 'NOT ') => `SUM(CASE WHEN ${no}${back} ${list ? `AND s.INSMK IN (${list})` : ''} THEN ${SG('s')}*s.MENGE ELSE 0 END)`;
  const have = q(`SELECT MATNR||'/'||WERKS||'/'||LGORT k, LABST a, INSME i, SPEME s, RETME r FROM MARD`), moved = q(`SELECT s.MATNR||'/'||s.WERKS||'/'||s.LGORT k, ${kind(`'','F'`)} a, ${kind(`'X','2'`)} i, ${kind(`'S','3'`)} s, ${kind('', '')} r FROM MSEG s WHERE s.SOBKZ='' AND s.LGORT<>'' GROUP BY 1`);
  for (const f of 'aisr') both('STOCK_' + { a: 'FREE', i: 'INSPECTION', s: 'BLOCKED', r: 'RETURNS' }[f], have.map(x => ({ k: x.k, v: x[f] })), moved.map(x => ({ k: x.k, v: x[f] })));
  // Open inspection lots can't hold more than the inspection stock
  for (const x of q(`SELECT l.MATNR||'/'||l.WERK||'/'||l.LAGORTVORG k, SUM(l.LMENGEZUB) n, COALESCE((SELECT d.INSME FROM MARD d WHERE d.MANDT=l.MANDANT AND d.MATNR=l.MATNR AND d.WERKS=l.WERK AND d.LGORT=l.LAGORTVORG),0) h FROM QALS l WHERE l.HERKUNFT='01' AND l.SOBKZ NOT IN ('E','Q') AND l.STAT35='' GROUP BY 1`)) if (r3(x.n - x.h) > 0) add('INSPECTION_LOTS', x.k, x.h, x.n);
  for (const [sob, table, f, own, mine] of [['E', 'MSKA', 'KAINS', 'd.VBELN=l.KDAUF AND d.POSNR=l.KDPOS', 'l.KDAUF||l.KDPOS'], ['Q', 'MSPR', 'PRINS', 'd.PSPNR=l.PS_PSP_PNR', 'l.PS_PSP_PNR']]) // the same for stock that belongs to a sales order or project
    for (const x of q(`SELECT l.MATNR||'/'||l.WERK||'/'||l.LAGORTVORG||'/'||l.CHARG||'/'||${mine} k, SUM(l.LMENGEZUB) n, COALESCE((SELECT d.${f} FROM ${table} d WHERE d.MANDT=l.MANDANT AND d.MATNR=l.MATNR AND d.WERKS=l.WERK AND d.LGORT=l.LAGORTVORG AND d.CHARG=l.CHARG AND d.SOBKZ='${sob}' AND ${own}),0) h FROM QALS l WHERE l.HERKUNFT='01' AND l.SOBKZ='${sob}' AND l.STAT35='' GROUP BY 1`)) if (r3(x.n - x.h) > 0) add('INSPECTION_LOTS', x.k, x.h, x.n);
  return out;
}

export function verify(sys, c, assert) {
  const { db } = sys, n = (s, ...a) => db.query(s, ...a)[0].n, end = sys.now || c.end;
  assert.equal(n(`SELECT COUNT(*) n FROM MARD d JOIN MARC m ON m.MANDT=d.MANDT AND m.MATNR=d.MATNR AND m.WERKS=d.WERKS WHERE d.LABST<0 AND m.XMCNG=''`), 0, 'stock below zero only where the plant allows it');
  assert.equal(n(`SELECT COUNT(*) n FROM MCHB WHERE CLABS<0 OR CINSM<0 OR CSPEM<0`), 0, 'no batch below zero');
  assert.equal(n(`SELECT COUNT(*) n FROM MSEG s JOIN MARA m ON m.MANDT=s.MANDT AND m.MATNR=s.MATNR WHERE m.XCHPF='X' AND s.CHARG='' AND s.LGORT<>''`), 0, 'batch materials move with a batch');
  assert.equal(n(`SELECT COUNT(*) n FROM MSEG s JOIN MARA m ON m.MANDT=s.MANDT AND m.MATNR=s.MATNR WHERE m.XCHPF='' AND s.CHARG<>'' AND s.CHARG<>s.BWTAR`), 0, 'and only those');
  assert.equal(n(`SELECT COUNT(*) n FROM EKPO p JOIN EKKO k ON k.MANDT=p.MANDT AND k.EBELN=p.EBELN LEFT JOIN EKPO z ON z.MANDT=p.MANDT AND z.EBELN=p.KONNR AND z.EBELP=p.KTPNR WHERE p.KONNR<>'' AND (z.EBELN IS NULL OR z.MATNR<>p.MATNR)`), 0, 'a call-off names a contract for the same material');
  assert.equal(n(`SELECT COUNT(*) n FROM EKBE h JOIN EKKO k ON k.MANDT=h.MANDT AND k.EBELN=h.EBELN WHERE k.BSTYP IN ('A','K')`), 0, 'no goods or bills on requests and contracts');
  assert.equal(n(`SELECT COUNT(*) n FROM EKBZ z LEFT JOIN EKPO p ON p.MANDT=z.MANDT AND p.EBELN=z.EBELN AND p.EBELP=z.EBELP WHERE p.EBELN IS NULL OR z.LIFNR=''`), 0, 'delivery costs have an order and somebody to pay');
  assert.equal(n(`SELECT COUNT(*) n FROM EKKO WHERE BSART='UB' AND (RESWK='' OR LIFNR<>'')`), 0, 'a transport order names the sending plant and no vendor');
  assert.equal(n(`SELECT COUNT(*) n FROM ISEG i JOIN IKPF k ON k.MANDT=i.MANDT AND k.IBLNR=i.IBLNR AND k.GJAHR=i.GJAHR WHERE i.XDIFF='X' AND i.MENGE<>i.BUCHM AND NOT EXISTS (SELECT 1 FROM MSEG s WHERE s.MANDT=i.MANDT AND s.MBLNR=i.MBLNR AND s.MJAHR=i.MJAHR AND s.BWART IN ('701','702','703','704','707','708'))`), 0, 'a posted difference has its material document');
  assert.equal(n(`SELECT COUNT(*) n FROM LTAK k WHERE k.KQUIT='X' AND EXISTS (SELECT 1 FROM LTAP p WHERE p.MANDT=k.MANDT AND p.LGNUM=k.LGNUM AND p.TANUM=k.TANUM AND p.PQUIT='')`), 0, 'a confirmed transfer order has confirmed items');
  assert.equal(n(`SELECT COUNT(*) n FROM QALS q WHERE q.STAT35='X' AND NOT EXISTS (SELECT 1 FROM QAVE v WHERE v.MANDANT=q.MANDANT AND v.PRUEFLOS=q.PRUEFLOS)`), 0, 'a closed lot has a decision');
  assert.equal(n(`SELECT COUNT(*) n FROM EBAN WHERE FRGRL='X' AND EBELN<>''`), 0, 'no order from a requisition nobody released');
  const kinds = new Set(sys.truth.map(t => t.kind)), L = sys.master.logistics; if (!L?.notes || end < addDays(c.start, 700) || process.env.ECC_LOGISTICS_HISTORY === 'off') return; // The slips need time to happen
  for (const k of ['CONTRACT_EXCEEDED', 'CONTRACT_EXPIRED', 'MAVERICK_PO', 'FREIGHT_DUPLICATE', 'CUSTOMS_NOT_INVOICED', 'UNIT_WRONG', 'BATCH_EXPIRED', 'QI_OLD', 'TO_OPEN_OLD', 'TRANSIT_LOST', 'COUNT_USER', 'STOCK_DEAD']) assert.ok(kinds.has(k), `nothing to find for ${k}`);
  // Five times as many people count in the large company. One or two more can reach the limit of KINDS.md by chance (10 losses and 1 gain), and by the definition they are answers too
  const badly = sys.truth.filter(t => t.kind === 'COUNT_USER').length; assert.ok(badly >= 1 && badly <= (sys.group ? 3 : 1), `one person counts badly, not ${badly}`);
}
