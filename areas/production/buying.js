// Buying what planning asked for: requisitions of the MRP run (EBAN with ESTKZ B) become purchase orders per supplier, then receipt and invoice.
import { addDays, r2, r3, pad, daysBetween } from '../../core/util.js';
import { homeTax } from '../../modules/fi-gst.js';

export function buying(h) {
  const { sys, c, U, run, plan, rng, mostly, vendors, mats, last } = h, { db } = sys, by = new Map(), whole = new Set(['EA', 'ST', 'PC', 'NOS', 'ROL', 'SET']);
  for (const s of h.m.sources) if (s.werks === '1010' && s.esokz === '0' && ['ROH', 'VERP'].includes(mats.get(s.matnr)?.type) && !vendors.get(s.lifnr)?.avoid) { if (!by.has(s.matnr)) by.set(s.matnr, []); by.get(s.matnr).push(s); }
  // The random buying of the base no longer orders what the planning run takes care of. Without this, raw material would pile up.
  const std = h.group('std'); for (let i = std.length - 1; i >= 0; i--) { const g = std[i][0]; for (let k = g.length - 1; k >= 0; k--) if (g[k].werks === '1010' && by.has(g[k].matnr)) g.splice(k, 1); if (!g.length) std.splice(i, 1); }
  const usable = (s, day) => [s.from, vendors.get(s.lifnr).from].every(x => !x || x <= day), buyer = lifnr => U.buyers[parseInt(lifnr, 10) % U.buyers.length], tried = new Map(), habit = new Map(); // days a supplier is usually early or late
  // Once a week the buyers turn what is due into orders. The first source is the usual one, sometimes another gets the order.
  function desk(e) {
    const open = db.query(`SELECT "BANFN" b,"BNFPO" p,"MATNR" m,"MENGE"-"BSMNG" n,"LFDAT" d,"LGORT" l,"KNTTP" k FROM "EBAN" WHERE "MANDT"='800' AND "WERKS"='1010' AND "EBAKZ"='' AND "LOEKZ"='' AND "ESTKZ"='B' AND "FRGDT"<=? ORDER BY 1`, addDays(e.date, 5)), groups = new Map();
    for (const x of open) { const all = (by.get(x.m) || []).filter(s => usable(s, e.date)), t = tried.get(x.b) || 0; if (!all.length) continue; const s = all[t ? t % all.length : all.length > 1 && rng.chance(0.12) ? 1 : 0]; if (!groups.has(s.lifnr)) groups.set(s.lifnr, []); groups.get(s.lifnr).push({ ...x, s }); }
    for (const [lifnr, list] of groups) for (let i = 0; i < list.length; i += 12) plan(e, 0, f => order(f, lifnr, list.slice(i, i + 12)));
  }
  function order(e, lifnr, list) {
    const v = vendors.get(lifnr), abroad = v.group === 'ZIMP', bedat = e.date, user = buyer(lifnr), r = run(e, 'ME21N', user, { bsart: abroad ? 'ZIMP' : 'NB', bukrs: '1000', ekorg: c.ekorg, ekgrp: c.ekgrp[parseInt(lifnr, 10) % c.ekgrp.length], lifnr, bedat, waers: v.waers || 'INR',
      items: list.map(x => ({ matnr: x.m, werks: '1010', lgort: x.l || '0001', menge: x.n, eindt: [x.d, addDays(bedat, Math.max(2, Math.round((x.s.plifz || 8) * 0.8)))].sort().at(-1), mwskz: x.s.mwskz || v.taxCode || (abroad ? 'V0' : homeTax(db, lifnr, '1010')), pstyp: '0', banfn: x.b, bnfpo: x.p })) });
    if (!r.ok) return list.forEach(x => tried.set(x.b, (tried.get(x.b) || 0) + 1)); // the next desk day tries another source
    if (!habit.has(lifnr)) habit.set(lifnr, rng.weighted([[-2, 20], [0, 45], [2, 20], [5, 15]])); const po = { ebeln: r.result.ebeln, bukrs: '1000', v }; h.release(e, po, f => {
      const waves = new Map(); for (const p of db.select('EKPO', { EBELN: po.ebeln, LOEKZ: '' }, { order: 'EBELP' })) { const due = db.select('EKET', { EBELN: po.ebeln, EBELP: p.EBELP }, { fields: ['EINDT'] })[0].EINDT, late = habit.get(lifnr) + rng.weighted([[-5, 5], [-3, 12], [-1, 18], [0, 25], [1, 15], [3, 12], [6, 8], [12, 4], [20, 1]]), day = [addDays(due, late), addDays(f.date, 1)].sort().at(-1); if (!waves.has(day)) waves.set(day, []); waves.get(day).push({ p, open: p.MENGE }); }
      for (const [day, its] of waves) if (day <= last) plan(day, 0, g => receive(g, po, its));
    });
  }
  function receive(e, po, its) {
    const lines = its.map(it => { let n = it.open; if (!it.second && rng.chance(0.1)) { n = n * rng.pick([0.4, 0.5, 0.7]); n = whole.has(it.p.MEINS) ? Math.max(1, Math.round(n)) : r3(Math.max(0.1, Math.round(n * 10) / 10)); it.second = true; } return { it, n: Math.min(n, it.open) }; }).filter(x => x.n > 0);
    const r = run(e, 'MIGO', mostly(U.warehouse['1010']), { bwart: '101', budat: e.date, bldat: addDays(e.date, -rng.int(0, 2)), xblnr: 'DN' + pad(rng.int(1, 9999999), 7), items: lines.map(({ it, n }) => ({ ebeln: po.ebeln, ebelp: it.p.EBELP, matnr: it.p.MATNR, werks: '1010', lgort: it.p.LGORT, menge: n })) }); if (!r.ok) return;
    lines.forEach((l, i) => { l.it.open = r3(l.it.open - l.n); l.ref = { lfbnr: r.result.mblnr, lfgja: r.result.mjahr, lfpos: [r.result.lines?.[i]].flat()[0] || pad(i + 1, 4) }; });
    const rest = lines.filter(l => l.it.open > 0).map(l => l.it); if (rest.length) plan(e, rng.int(4, 12), f => receive(f, po, rest)); plan(e, rng.int(2, 14), f => bill(f, po, lines, e.date));
  }
  function bill(e, po, lines, day) {
    const r = run(e, 'MIRO', mostly(U.ap), { bukrs: '1000', lifnr: po.v.lifnr, bldat: addDays(e.date, -rng.int(0, Math.min(4, daysBetween(day, e.date)))), budat: e.date, xblnr: (rng.pick(['INV', 'GST/', 'TI', '']) + e.date.slice(2, 4) + pad(rng.int(1, 99999), 5)).slice(0, 16), items: lines.map(({ it, n, ref }) => { const price = it.p.NETPR * (rng.chance(0.08) ? 1 + rng.pick([-0.01, 0.01, 0.02, 0.05]) : 1); return { ebeln: po.ebeln, ebelp: it.p.EBELP, menge: n, wrbtr: Math.max(0.01, r2(n * price / (it.p.PEINH || 1))), mwskz: it.p.MWSKZ, ...(it.p.WEBRE ? ref : {}) }; }) });
    if (r.ok && r.result.blocked?.length) plan(e, rng.int(3, 20), f => db.count('RBKP_BLOCKED', { BELNR: r.result.belnr, GJAHR: r.result.gjahr }) && run(f, 'MRBR', mostly(U.ap), { belnr: r.result.belnr, gjahr: r.result.gjahr }));
  }
  return { desk, sources: by };
}
