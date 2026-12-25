// Completes the answer key after the history ran. Each kind has one definition, in KINDS.md, and is worked out from the simulator's own notes or by rule.
import { r2, pad } from '../core/util.js';
export function derive(sys, c, seen) {
  const { db } = sys, T = sys.truth, end = sys.now || c.end, add = (kind, sub, key, more = {}) => T.push({ kind, sub, key, ...more });
  for (const pos of seen.split) add('PO_SPLIT', 'transactions', [...pos].sort().join('+'), { note: 'Same supplier and material on one day. Each order is under the approval limit, together they are above it.' });
  for (const [bukrs, a, b, ref] of seen.dupInvoice) { // the accounting document of the first bill
    const first = db.query(`SELECT "BELNR" b,"GJAHR" g FROM "BKPF" WHERE "MANDT"='800' AND "AWTYP"='RMRP' AND "AWKEY"=?`, a.belnr + a.gjahr)[0]; if (!first) continue;
    if (db.one('RBKP', { BELNR: a.belnr, GJAHR: a.gjahr })?.STBLG) continue; // the first one was cancelled, so nothing was paid twice
    add('INVOICE_DUPLICATE', 'transactions', [first.b + '/' + first.g, b.belnr + '/' + b.gjahr].map(x => bukrs + '/' + x).sort().join('+'), { note: `Supplier reference ${ref}` });
  }
  for (const [a, b, note] of seen.dupReceipt) add('IDOC_DUPLICATE', 'interfaces', [`${a.mblnr}/${a.mjahr}`, `${b.mblnr}/${b.mjahr}`].sort().join('+'), { note: `Delivery ${note} was booked twice` });
  for (const k of new Set(seen.afterInvoice)) add('PO_AFTER_INVOICE', 'transactions', k);
  for (const k of seen.priceAfterGr) add('PRICE_AFTER_GR', 'transactions', k);
  const cut = (d => { const x = new Date(Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6) - 180)); return x.getUTCFullYear() + pad(x.getUTCMonth() + 1, 2) + pad(x.getUTCDate(), 2); })(end);
  const items = db.query(`SELECT p."EBELN" e, p."EBELP" i, p."MENGE" m, p."ELIKZ" done, p."LOEKZ" del, p."PSTYP" t,
      SUM(CASE WHEN h."VGABE"='1' THEN CASE h."SHKZG" WHEN 'S' THEN h."MENGE" ELSE -h."MENGE" END ELSE 0 END) got,
      SUM(CASE WHEN h."VGABE"='1' THEN CASE h."SHKZG" WHEN 'S' THEN h."DMBTR" ELSE -h."DMBTR" END ELSE 0 END) gotv,
      SUM(CASE WHEN h."VGABE" IN ('2','3') THEN 1 ELSE 0 END) inv, MAX(CASE WHEN h."VGABE"='1' THEN h."BUDAT" ELSE '' END) last
    FROM "EKPO" p JOIN "EKBE" h ON h."EBELN"=p."EBELN" AND h."EBELP"=p."EBELP" GROUP BY p."EBELN",p."EBELP"`);
  for (const x of items) {
    if (x.t !== '9' && x.got > 0 && x.got < x.m - 0.0005 && !x.done && !x.del) add('PO_OPEN_PARTIAL', 'transactions', `${x.e}/${x.i}`, { expected: { open: Math.round((x.m - x.got) * 1000) / 1000 } });
    if (x.gotv > 0 && !x.inv && x.last <= cut) add('GRIR_OLD', 'transactions', `${x.e}/${x.i}`, { expected: { value: r2(x.gotv) } });
  }
}
// Old damage that every long-lived ECC has: a total that no longer agrees with its lines. Conversion checks stop on this.
export function damage(sys) {
  const { db } = sys, r = sys.rng.fork('damage'), n = r.int(3, 5), done = new Set();
  const g = r.shuffle(db.select('GLT0', { BUKRS: '1000', DRCRK: 'S' }, { order: '"RYEAR","RACCT"' }).filter(x => !db.one('SKB1', { BUKRS: x.BUKRS, SAKNR: x.RACCT })?.MITKZ)); // not an account that also has a second ledger
  for (const x of g) { if (done.size >= n) break; const f = ['01', '02', '03', '05', '06', '10', '11', '12'].map(m => m).find(m => (x.RYEAR > '2024' || x.RYEAR === '2024' && +m > 8) && x['HSL' + m] > 20000) /* not in the archived months, where no lines are left to compare */; if (!f || done.has(x.RACCT)) continue; const d = r2(r.int(120, 9800) + r.int(1, 99) / 100); done.add(x.RACCT);
    db.update('GLT0', Object.fromEntries(db.table('GLT0').keys.map(k => [k, x[k]])), { ['HSL' + f]: r2(x['HSL' + f] + d), ['TSL' + f]: r2(x['TSL' + f] + d) });
    sys.truth.push({ kind: 'LEDGER_MISMATCH', sub: 'transactions', key: `1000/${x.RYEAR}/${f}/${x.RACCT}`, expected: { difference: d }, note: 'Total table GLT0 is higher than the document lines.' }); }
  const s = r.pick(db.select('MBEW', { SALK3: { op: '>', v: 50000 }, BWTAR: '', BWTTY: '' }, { order: '"MATNR","BWKEY"' })); if (s) { const d = r2(r.int(50, 4000) + 0.37); db.update('MBEW', { MATNR: s.MATNR, BWKEY: s.BWKEY, BWTAR: s.BWTAR }, { SALK3: r2(s.SALK3 + d) }); sys.truth.push({ kind: 'LEDGER_MISMATCH', sub: 'transactions', key: `${s.BWKEY}/${s.MATNR}`, expected: { difference: d }, note: 'Stock value in MBEW is higher than what was posted.' }); }
}
