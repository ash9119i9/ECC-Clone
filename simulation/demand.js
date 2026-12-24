// What each store uses in a year, and who uses it. Buying looks at stock and use, so nothing piles up without end.
import { sum } from '../core/util.js';
import { has } from '../areas/index.js';
export const WHOLE = new Set(['EA', 'PC', 'NOS', 'ST', 'ROL', 'SET']);

// Which departments of the factory take parts of a material group, and how often each does
const TAKERS = { '02001': { 101400: 58, 101100: 26, 101200: 9, 101800: 7 }, '02002': { 101400: 52, 101300: 18, 101800: 20, 101100: 10 }, '02003': { 101400: 62, 101100: 20, 101200: 18 }, '02004': { 101100: 62, 101700: 38 }, '02005': { 101200: 58, 101400: 24, 101100: 10, 101300: 8 }, '02006': { 101100: 50, 101400: 34, 101800: 16 },
  '01': { 101200: 45, 101100: 30, 101400: 25 }, '03': { 101200: 60, 101600: 40 }, '08': { 101200: 40, 101400: 60 } };
const OTHER = { 2010: { 201100: 100 } };
// The spares depot packs, drives fork-lifts and keeps its shelves in order. So it needs screws, straps, oil, lamps and hoses, but no tools and no metal: that is there for the factory, which gets it by transfer, and for the maintenance people.
const DEPOT = { '02005': 6, '02006': 3, '02002': 0.8, '02003': 0.6 };
export const atDepot = matkl => !!DEPOT[matkl];
// How the money of a store is spread over the groups: a machine shop eats tools, oil and bearings.
const GROUPS = { '02001': 20, '02002': 14, '02003': 14, '02004': 26, '02005': 13, '02006': 13 };
const NAMES = ['PATIL', 'KULKARNI', 'SHINDE', 'JADHAV', 'PAWAR', 'KAMBLE', 'D SOUZA', 'MORE', 'GAIKWAD', 'SHAIKH', 'BHOSALE', 'YADAV', 'NAIR', 'CHAVAN', 'MANE', 'SALUNKE', 'DESAI', 'THOMAS', 'WAGH', 'KADAM'];
const step = n => n < 25 ? 1 : n < 120 ? 5 : n < 600 ? 10 : n < 3000 ? 50 : 100;
export const round = (n, meins) => { const s = step(n); return n < 25 && !WHOLE.has(meins) ? Math.max(1, Math.round(n)) : Math.max(1, Math.round(n / s) * s); };

/* rows: { matnr, werks, lgort, type, matkl, meins, price, year (use in a year without repair orders), all (everything), safe, min, max, lead, src, coming, via (row of the plant that supplies it), onward (row of the plant that gets it) }
   hold: share of the reorder point at which the daily buying steps in, for materials that have a contract or another way of buying (areas set it)
   coming: what is ordered and not here yet, as { left: () => quantity, until: date after which nobody counts on it } */
export function demand(sys, c, V, sources) {
  const { db } = sys, m = sys.master, r = sys.rng.fork('demand'), rows = [], byKey = new Map(), planned = x => has('production') && ['ROH', 'VERP'].includes(x.type);
  const gauss = () => Math.sqrt(-2 * Math.log(1 - r.next())) * Math.cos(2 * Math.PI * r.next()), offers = Map.groupBy(sources.filter(s => s.esokz === '0'), s => s.matnr + s.werks), group = (x, werks) => werks === '1020' ? DEPOT[x.matkl] || 0 : GROUPS[x.matkl] || 1;
  for (const { werks } of c.plants) for (const type of ['ERSA', 'VERP', 'ROH', 'HAWA']) {
    const total = V.yearlyUse[type]?.[werks] || 0, list = m.materials.filter(x => x.type === type && x.werks.includes(werks) && !(werks === '1010' && planned(x))).map(x => ({ x, w: r.chance(0.12) | !group(x, werks) ? 0 : Math.min(9, Math.exp(1.05 * gauss())) }));
    const all = new Map(); for (const { x, w } of list) all.set(x.matkl, (all.get(x.matkl) || 0) + w); const groups = sum([...all].filter(([, w]) => w), ([k]) => group({ matkl: k }, werks));
    // Repair orders take parts too: many pieces of the cheap ones, few of the dear ones
    const fix = type === 'ERSA' && has('maintenance') ? V.repairUse[werks] || 0 : 0, roots = fix && sum(list, ({ x }) => Math.sqrt(x.price));
    for (const { x, w } of list) {
      const own = w && total * group(x, werks) / groups * w / all.get(x.matkl), src = offers.get(x.matnr + werks) || [], year = own / x.price, repair = fix && fix / roots / Math.sqrt(x.price);
      const row = { matnr: x.matnr, werks, lgort: x.lgort || '0001', type, matkl: x.matkl, meins: x.meins, price: x.price, year, all: year + repair, repair, lead: src[0]?.plifz || 10, src, coming: [], from: x.from }; rows.push(row); byKey.set(x.matnr + werks, row);
    }
  }
  // The factory stores supply the depot with a part of the spares. The factory buys them for both. What the depot keeps but doesn't use itself goes on to the factory (onward).
  if (has('logistics')) for (const x of rows) { const f = x.werks === '1020' && x.type === 'ERSA' && byKey.get(x.matnr + '1010'); if (f && f.src.length && r.chance(V.depotFromFactory)) { x.via = f; x.lead = 4; f.all += x.all; } else if (f && !x.year && x.src.length && f.year) { x.onward = f; x.all += f.year * V.depotForFactory; } }
  for (const x of rows) {
    const daily = x.all / 365, value = x.all * x.price, cover = value > 6e5 ? 30 : value > 2e5 ? 45 : value > 5e4 ? 80 : value > 1e4 ? 130 : 220;
    if (daily) { x.safe = round(daily * V.safetyDays, x.meins); x.min = Math.max(x.safe, round(daily * (x.lead + V.safetyDays), x.meins)); x.max = Math.max(x.min + 1, round(x.min + daily * cover, x.meins)); } else x.safe = x.min = x.max = 0; if (x.repair > 4) { x.min += 2; x.max += 2; } // an order takes about two pieces at once
    x.often = x.year && Math.min(V.issuesPerYear * (0.4 + r.next() * 1.4) * (value > 2e5 ? 1.8 : value > 3e4 ? 1 : 0.6), WHOLE.has(x.meins) ? x.year : 1e9);
    db.update('MARC', { MATNR: x.matnr, WERKS: x.werks }, { MINBE: x.min, EISBE: x.safe, MABST: x.max, BSTFE: 0, BSTRF: 0, DISMM: 'VB', DISLS: 'HB', PLIFZ: x.lead, ...(x.via && { SOBSL: '40' }) });
  }
  const known = new Set(db.select('CSKS', {}, { fields: ['KOSTL'] }).map(k => k.KOSTL)), lists = new Map();
  const takers = (matkl, werks) => { const k = matkl + werks; if (!lists.has(k)) lists.set(k, Object.entries(OTHER[werks] || (werks === '1020' ? DEPOT[matkl] ? { 102100: 92, 101400: 8 } : { 101400: 1 } : null) || TAKERS[matkl] || TAKERS[matkl?.slice(0, 2)] || { 101400: 1 }).map(([n, w]) => [n.padStart(10, '0'), w]).filter(([n]) => known.has(n))); return lists.get(k); };
  return {
    rows, get: (matnr, werks) => byKey.get(matnr + werks),
    // The cost centre that would take this material, and the person who signs for it
    centre: (rng, matkl, werks) => rng.weighted(takers(matkl, werks)), person: (rng, kostl) => NAMES[(parseInt(kostl, 10) / 100 * 7 + rng.int(0, 3)) % NAMES.length | 0],
    // Stock that is here or on its way, for every row
    look(date) {
      const have = new Map(db.query(`SELECT "MATNR" m,"WERKS" w,SUM("LABST"+"INSME") n FROM "MARD" WHERE "MANDT"=? GROUP BY 1,2`, db.mandt).map(x => [x.m + x.w, x.n]));
      for (const x of rows) { x.have = have.get(x.matnr + x.werks) || 0; if (x.coming.length) x.coming = x.coming.filter(y => y.until >= date && y.left() > 0); x.sure = x.have + sum(x.coming, y => y.left()); }
      return rows;
    },
    // A material that is new in the stores. From now on it is looked at like the others.
    add(x) { rows.push(x); byKey.set(x.matnr + x.werks, x); return x; },
    // What is missing up to the maximum stock, once the reorder point is reached. early: 1.5 asks when half as much again is left.
    short(x, early = 1) {
      if (!x?.max) return 0; const have = db.query(`SELECT SUM("LABST"+"INSME") n FROM "MARD" WHERE "MANDT"=? AND "MATNR"=? AND "WERKS"=?`, db.mandt, x.matnr, x.werks)[0].n || 0, sure = have + sum(x.coming, y => Math.max(0, y.left())); return sure > x.min * early ? 0 : round(x.max - sure, x.meins);
    },
    expect(matnr, werks, left, until) { byKey.get(matnr + werks)?.coming.push({ left, until }); },
  };
}
