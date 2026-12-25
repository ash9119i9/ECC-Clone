// The evening before the two years in the new plants: stock on every level, bills not yet paid by customers and to suppliers. What it is worth goes against retained earnings, as in the areas.
// The documents carry the text 'Opening balance' or look like invoices and bills of the last weeks, so that the archive run of simulation/past.js treats them like those of the normal plants.
import { ACC } from '../../setup/company.js';
import { addDays, pad, r2, sum, weekday } from '../../core/util.js';

const SALES = 29e6, NET = { '0001': 0, Z015: 15, Z030: 30, Z045: 45, Z060: 60, Z210: 45 }, WHOLE = new Set(['EA', 'ST', 'SET', 'ROL', 'KAR', 'PAA']), must = r => { if (!r.ok) throw new Error('Opening of the new plants: ' + r.message); return r.result; };
// Days of use that lie in the store: products, units, machined parts, blanks; then what is bought, by type
const LEVEL = [[20, 38], [14, 28], [16, 30], [14, 26]], TYPE = { ROH: [32, 52], VERP: [24, 45], HAWA: [32, 60], ERSA: [40, 120], FERT: [28, 48] };

function stock(sys, c, eve, who) {
  const { db } = sys, G = sys.group, r = sys.rng.fork('group/07/stock'), P = new Map(G.plants.map(p => [p.werks, p])), items = new Map(G.plants.map(p => [p.werks, []])), wait = new Map(); for (const s of G.sources.toSorted((a, b) => a.weight - b.weight)) wait.set(s.matnr + s.werks, s.plifz); // the usual supplier has the last word
  for (const x of G.materials) for (const w of x.werks) {
    if (x.from > eve || x.idle && !r.chance(0.12)) continue; const p = P.get(w), here = x.level !== undefined && x.home === w, n = x.need[w] || 0; if (here && !n) continue; const [lo, hi] = here ? LEVEL[x.level] : TYPE[x.type], days = n ? r.int(lo, hi) + (here ? 0 : Math.max(0, (wait.get(x.matnr + w) || 0) - 8)) : 0;
    let q = n ? n * days / 30 : x.idle ? r.int(1, 4) : r.chance(0.8) ? Math.min(x.lot * r.int(20, 130) / 100, (6000 + 70000 * r.next() ** 3) / Math.max(1, x.price)) : 0; if (!q) continue; q = WHOLE.has(x.meins) ? Math.max(1, Math.round(q)) : Math.max(0.5, Math.round(q * 10) / 10);
    items.get(w).push({ matnr: x.matnr, werks: w, lgort: x.type === 'FERT' || x.type === 'HAWA' ? p.lgort.fin : x.type === 'ERSA' ? p.lgort.spare : p.lgort.raw, menge: q });
  }
  for (const [w, l] of items) for (let i = 0; i < l.length; i += 40) must(sys.run('MIGO', who, { bwart: '561', budat: eve, bldat: eve, bktxt: 'Stock ' + w, items: l.slice(i, i + 40) }));
}
// Invoices of the last weeks that are not paid yet, by the terms and habits of each customer; some old disputes and forgotten credits
function receivables(sys, c, eve, who) {
  const G = sys.group, r = sys.rng.fork('group/07/customers'), weight = new Map(G.plants.map(p => [p.werks, p.weight])), nr = { n: 9200000 + r.int(1, 99999) }, l = [];
  const post = (t, x, date, wrbtr, more) => l.push({ t, date, x: { bukrs: '1000', kunnr: x.kunnr, bldat: date, budat: date, waers: 'INR', zterm: x.zterm, opening: true, items: [{ hkont: ACC.openingStock, wrbtr }], ...more } });
  for (const x of G.customers) {
    if (!x.share || x.from > '20240901') continue; const window = Math.min(200, Math.max(4, NET[x.zterm] + x.pay.late)), due = x.share * SALES * weight.get(x.werks) * 1.18 * window / 30, n = Math.min(4, Math.max(1, Math.round(window / 22)));
    if (due >= 4000 && !r.chance(0.12)) for (let i = 0; i < n; i++) post('F-22', x, addDays(eve, -Math.min(r.int(1, Math.max(2, window)), 243)), r2(due / n * r.int(60, 140) / 100));
    if (x.kind === 'dealer' && x.from < '20240401') { if (r.chance(0.03)) post('F-22', x, addDays('20240405', r.int(0, 80)), r2(r.int(3, 90) * 1000 + r.int(0, 99) / 7)); if (r.chance(0.02)) post('F-27', x, addDays('20240410', r.int(0, 180)), r2(r.int(1, 30) * 1000 + r.int(0, 999)), { zterm: '' }); }
  }
  l.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0); for (const { t, x } of l) must(sys.run(t, who, { ...x, xblnr: pad(++nr.n, 10) }));
}
// Bills of the last weeks, most of them for goods; a few old ones are in dispute or are money that the supplier owes us
function payables(sys, c, eve) {
  const { db } = sys, G = sys.group, r = sys.rng.fork('group/07/vendors'), U = sys.users, weight = new Map(G.plants.map(p => [p.werks, p])), bills = [], bought = new Map(), left = G.sources.filter(s => s.from < '20241101');
  for (const s of left) { const x = G.byMat.get(s.matnr), n = x.need[s.werks] || 0; bought.set(s.lifnr, (bought.get(s.lifnr) || 0) + Math.max(n * x.price * s.weight, 900) * 1.05); }
  const tax = new Map(left.map(s => [s.lifnr, s.mwskz])), add = (v, d, x) => { while (weekday(d) === 0) d = addDays(d, -1); if (d < '20240301') d = '20240301'; bills.push({ d, v, ...x }); };
  for (const v of G.vendors) {
    if (v.avoid || v.from > '20241001' || v.waers !== 'INR') continue; const term = (NET[v.zterm] ?? 30) + 6, month = bought.get(v.lifnr);
    if (month) { const due = month * term / 30, n = due < 9000 ? r.chance(0.4) ? 1 : 0 : due < 150000 ? 1 : due < 900000 ? 2 : 3; for (let i = 0; i < n; i++) add(v, addDays(eve, -r.int(1, term)), { stock: true, code: tax.get(v.lifnr), wrbtr: r2(Math.max(900, due / n * r.int(50, 150) / 100) + r.int(0, 99) / 100) }); }
    if (r.chance(0.025)) add(v, addDays(eve, -r.int(120, 260)), { old: true, debit: r.chance(0.35), code: v.taxCode, wrbtr: r2(2000 + 90000 * r.next() ** 3 + r.int(0, 99) / 100), account: ACC.repairs, kostl: weight.get(v.werks[0]).kostl.office });
  }
  for (const s of G.services) if (r.chance(s.monthly ? 0.85 : 0.25)) { const v = G.byVendor.get(s.lifnr); if (v.from < '20241001') add(v, addDays(eve, -r.int(1, 28)), { code: s.mwskz, wrbtr: r2(s.typical + r.int(0, 99) / 100), account: s.hkont, kostl: s.kostl }); }
  bills.sort((x, y) => x.d < y.d ? -1 : x.d > y.d ? 1 : 0);
  // Numbers of the invoices: below those that the bills of the normal plants have
  const level = y => +(db.one('NRIV', { OBJECT: 'RE_BELEG', NRRANGENR: '01', TOYEAR: y })?.NRLEVEL || 5105604000), late = bills.filter(x => x.d >= '20240401').length, mm = { 2024: level('2024') - 2200 - late * 4, 2023: level('2023') - 400 - (bills.length - late) * 4 };
  for (const { d, v, old, debit, stock, wrbtr, account, code, kostl } of bills) {
    const year = d < '20240401' ? '2023' : '2024', nr = pad(mm[year] += r.int(1, 4), 10), user = debit || !U.ap?.length ? U.batch : r.pick(U.ap); // not every clerk may enter a debit note
    must(sys.run(debit ? 'FB65' : 'FB60', { user, date: d, time: pad(r.int(9, 18), 2) + pad(r.int(0, 59), 2) + pad(r.int(0, 59), 2) }, { bukrs: '1000', lifnr: v.lifnr, bldat: addDays(d, -r.int(0, 6)), budat: d, xblnr: (debit ? 'DN' : r.pick(['INV', 'INV', 'TI', 'B/'])) + d.slice(2, 4) + pad(r.int(1, 99999), 5), opening: true, withhold: d >= eve.slice(0, 6) + '01', ...(old && !debit && r.chance(0.8) ? { zlspr: 'A' } : {}), ...(stock && { blart: 'RE', tcode: 'MIRO', awtyp: 'RMRP', awkey: nr + year, glvor: 'RMRP' }), items: [stock ? { hkont: ACC.grir, wrbtr, mwskz: code, zuonr: '45000' + pad(r.int(11000, 29900), 5) } : { hkont: account, kostl, wrbtr, mwskz: code }] }));
  }
}
function opening(sys, c) {
  const { db } = sys, eve = addDays(c.start, -1), who = { user: sys.users.batch, date: eve, time: '053000' }; if (!sys.group.materials.length) return;
  stock(sys, c, eve, who); receivables(sys, c, eve, who); payables(sys, c, eve);
  const left = r2(sum(db.select('GLT0', { BUKRS: '1000', RACCT: ACC.openingStock }), g => sum(Object.keys(g).filter(k => /^HSL(VT|\d)/.test(k)), k => g[k])));
  if (left) must(sys.run('FB50', who, { bukrs: '1000', budat: eve, bldat: eve, opening: true, text: 'Opening balance new plants', items: [{ hkont: ACC.openingStock, shkzg: left > 0 ? 'H' : 'S', wrbtr: Math.abs(left) }, { hkont: ACC.retained, shkzg: left > 0 ? 'S' : 'H', wrbtr: Math.abs(left) }] }));
}
export default { opening };
