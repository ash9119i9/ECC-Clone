// Everything besides the normal order-to-payment flow: master data changes, reversals, returns, scrap, transfers, stock counts, manual payments.
// How often each happens is our own choice, not measured.
import { addDays, r2, r3, pad } from '../core/util.js';
import { WHOLE, round } from './demand.js';

export function everyday(h) {
  const { sys, c, q, rng, run, posted, mostly, clock, off, last, U, m, vendors, plantCo, seen, order, big, stock, plan } = h, { db } = sys, r = rng.fork('everyday');
  // Records that are part of a planted problem are left alone, so the answer key stays right.
  const fixed = new Set(sys.truth.filter(t => /^(DUP_VENDOR|VENDOR_|MATERIAL_)/.test(t.kind)).flatMap(t => t.key.split('+')));
  const free = m.vendors.filter(v => !v.avoid && !v.oneTime && !fixed.has(v.lifnr)), mats = m.materials.filter(x => !fixed.has(x.matnr));
  const at = (d, fn) => { if (d <= last && !off(d)) q.push(d, clock(), fn); }, part = (n, share, meins) => WHOLE.has(meins) ? Math.max(1, Math.floor(n * share)) : r3(Math.max(0.1, Math.floor(n * share * 10) / 10));

  const jobs = [
    [0.4, e => { // supplier master
      const v = r.pick(free), user = r.pick(U.masterData), what = r.weighted([['phone', 40], ['street', 18], ['terms', 24], ['bank', 18]]), p = { lifnr: v.lifnr, bukrs: v.bukrs[0], ekorg: c.ekorg }; if (v.from > e.date) return;
      if (what === 'phone') p.lfa1 = { telf1: '0' + r.int(20, 80) + '-5550' + pad(r.int(0, 9999), 4) };
      else if (what === 'street') p.lfa1 = { stras: 'Plot ' + r.int(1, 420) + ', ' + r.pick(['MIDC', 'Industrial Estate', 'Phase II', 'Gat No 12', 'Service Road']) };
      else if (what === 'terms') { if (v.waers !== 'INR') return; const zterm = r.pick(['Z015', 'Z030', 'Z045', 'Z060']); p.lfb1 = { zterm }; if (db.one('LFM1', { LIFNR: v.lifnr, EKORG: c.ekorg })) p.lfm1 = { zterm }; }
      else { const b = db.one('LFBK', { LIFNR: v.lifnr }); if (!b) return; p.bank = { old: { banks: b.BANKS, bankl: b.BANKL, bankn: b.BANKN }, new: { bankn: b.BANKN.replace(/\d/g, (x, i) => i < 4 ? x : String(r.int(0, 9))) } }; }
      run(e, 'FK02', user, p); }],
    [0.03, e => { // payment stopped during a dispute, released later
      const v = r.pick(free), user = r.pick(U.masterData); if (run(e, 'FK05', user, { lifnr: v.lifnr, bukrs: v.bukrs[0], zahls: 'B' }).ok) { let d = addDays(e.date, r.int(8, 30)); while (off(d)) d = addDays(d, 1); at(d, f => run(f, 'FK05', user, { lifnr: v.lifnr, bukrs: v.bukrs[0], zahls: '' })); } }],
    [0.7, e => { // the stores controller corrects reorder points and delivery times a little
      const x = r.pick(mats), werks = r.pick(x.werks), row = stock.get(x.matnr, werks), plifz = db.one('MARC', { MATNR: x.matnr, WERKS: werks })?.PLIFZ, by = n => round(n * r.int(80, 125) / 100, x.meins); if (!plifz) return;
      const set = row?.max && r.chance(0.7) ? r.pick([{ minbe: Math.min(row.max - 1, Math.max(row.safe, by(row.min))) }, { mabst: Math.max(row.min + 1, by(row.max)) }]) : { plifz: plifz + (r.pick([-1, 1]) * Math.max(1, Math.round(plifz * r.int(5, 20) / 100))) }; if (Object.values(set)[0] <= 0) return;
      if (run(e, 'MM02', r.pick(U.masterData), { matnr: x.matnr, werks, ...set }).ok && row) { row.min = set.minbe ?? row.min; row.max = set.mabst ?? row.max; } }],
    [0.6, e => { // new price in the info record
      const s = r.pick(m.sources); if (fixed.has(s.lifnr) || s.from > e.date) return; const netpr = r2(s.netpr * (1 + r.int(-4, 8) / 100)); if (run(e, 'ME12', U.buyers[parseInt(s.lifnr, 10) % U.buyers.length], { infnr: s.infnr, lifnr: s.lifnr, matnr: s.matnr, ekorg: c.ekorg, werks: s.werks, esokz: s.esokz, netpr }).ok) s.netpr = netpr; }],
    [0.09, e => { // a bill without order was wrong
      const skip = new Set(seen.dupInvoice.map(x => x[0] + x[2].belnr + x[2].gjahr)), b = db.select('BSIK', { BUKRS: c.companies.map(x => x.bukrs), BLART: 'KR', BUDAT: { op: '>=', v: addDays(e.date, -20) } }, { order: 'BUKRS, BELNR', fields: ['BUKRS', 'BELNR', 'GJAHR'] }).filter(x => !skip.has(x.BUKRS + x.BELNR + x.GJAHR)); if (b.length) { const x = r.pick(b); run(e, 'FB08', U.controller, { bukrs: x.BUKRS, belnr: x.BELNR, gjahr: x.GJAHR, budat: e.date, stgrd: '01' }); } }],
    [0.35, e => { // a supplier calls and is paid by hand
      const b = db.select('BSIK', { BUKRS: c.companies.map(x => x.bukrs), UMSKZ: '', BSTAT: '', SHKZG: 'H', ZLSPR: '', WAERS: 'INR', BUDAT: { op: '<=', v: addDays(e.date, -12) } }, { order: 'BUDAT, BUKRS, BELNR', limit: 60, fields: ['BUKRS', 'LIFNR', 'BELNR', 'GJAHR', 'BUZEI'] }); if (b.length) { const x = r.pick(b); run(e, 'F-53', mostly(U.ap), { bukrs: x.BUKRS, lifnr: x.LIFNR, budat: e.date, items: [{ belnr: x.BELNR, gjahr: x.GJAHR, buzei: x.BUZEI }] }); } }],
    [0.3, e => goods(e, '551', 0.03, { grund: '0001' })], [0.45, e => goods(e, '311', 0.4)],
    [0.01, e => { const g = big(e); if (g) order(e, g); }],
  ];
  // Without the materials with split valuation: every movement of those names a valuation type
  function stockOf(werks) { const split = new Set(db.query(`SELECT "MATNR" m FROM "MBEW" WHERE "MANDT"=? AND "BWKEY"=? AND "BWTTY"<>'' AND "BWTAR"=''`, db.mandt, werks).map(x => x.m)); return db.select('MARD', { WERKS: werks, LABST: { op: '>', v: 4 } }, { order: 'MATNR, LGORT', fields: ['MATNR', 'LGORT', 'LABST'] }).filter(x => !split.has(x.MATNR)); }
  function goods(e, bwart, share, more = {}) {
    const werks = r.pick(c.plants).werks, list = stockOf(werks); if (!list.length) return; const x = r.pick(list), { MEINS: meins, MATKL } = db.one('MARA', { MATNR: x.MATNR }), move = (f, lgort, umlgo, menge) => run(f, 'MIGO', mostly(U.warehouse[werks]), { bwart, budat: posted(f), bldat: f.date, items: [{ matnr: x.MATNR, werks, lgort, menge, umlgo, ...(bwart === '551' && { kostl: stock.centre(r, MATKL, werks) }), ...more }] });
    if (bwart === '551') return move(e, x.LGORT, undefined, part(x.LABST, share, meins));
    // Put aside in the other store for lack of space, and brought back some days later
    const other = x.LGORT === '0002' ? '0001' : '0002', menge = part(x.LABST, share, meins); if (move(e, x.LGORT, other, menge).ok) plan(e, r.int(3, 20), f => { const have = db.one('MARD', { MATNR: x.MATNR, WERKS: werks, LGORT: other })?.LABST || 0; if (have > 0) move(f, other, x.LGORT, Math.min(have, menge)); });
  }
  for (let d = c.start; d <= last; d = addDays(d, 1)) {
    if (off(d)) continue; for (const [p, fn] of jobs) if (r.chance(p)) at(d, fn);
    const md = d.slice(4), wd = d.slice(6);
    // Half-yearly stock count: small differences up and down
    if ((md >= '0320' && md <= '0328') || (md >= '0920' && md <= '0928')) for (const p of c.plants) if (r.chance(0.8)) at(d, e => { const x = r.pick(stockOf(p.werks)); if (!x) return; const meins = db.one('MARA', { MATNR: x.MATNR }).MEINS; run(e, 'MIGO', mostly(U.warehouse[p.werks]), { bwart: r.pick(['701', '702', '702']), budat: e.date, bldat: e.date, bktxt: 'Count ' + md, items: [{ matnr: x.MATNR, werks: p.werks, lgort: x.LGORT, menge: part(x.LABST, 0.01 + r.next() * 0.02, meins) }] }); });
    // Before year end some old receipts without a bill are written off
    if (md >= '0322' && md <= '0329' && wd % 2 === 0) at(d, e => { for (const x of db.query(`SELECT "EBELN" e,"EBELP" i FROM "EKBE" GROUP BY 1,2 HAVING SUM("VGABE" IN ('2','3'))=0 AND SUM(CASE WHEN "VGABE"='1' THEN "DMBTR" ELSE 0 END)>0 AND MAX("BUDAT")<? ORDER BY 1,2`, addDays(e.date, -75))) if (r.chance(0.18)) run(e, 'MR11', U.controller, { ebeln: x.e, ebelp: x.i, budat: e.date }); });
  }
}
