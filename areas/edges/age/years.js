// The years before those of simulation/past.js, back to April 2014 when the system started. Only monthly totals: the documents of those years are in the archive (ADMI_RUN).
// The first year that past.js wrote is the pattern. Older years are smaller, follow the business of their time and end exactly at the opening balances of the pattern year.
// Amounts are whole paise here, so that every month balances exactly.
import { ACC } from '../../../setup/company.js';
import { MONTHS } from '../../../modules/fi-post.js';
import { acc } from '../../kit.js';

export const START = 2014; // fiscal year of the go-live, 1 April 2014
const PARTNERS = [['LFC1', 'LIFNR', 'LFB1'], ['KNC1', 'KUNNR', 'KNB1']], CAPITAL = [ACC.equity, acc(1000)];
// GST began on 1 July 2017. Before, excise duty, VAT and service tax had their own accounts.
const OLD_TAX = { [ACC.cgst]: acc(154020), [ACC.sgst]: acc(154021), [ACC.igst]: acc(154022), [acc(175010)]: acc(175020), [acc(175011)]: acc(175021), [acc(175012)]: acc(175022) }, GST = [2017, 4];
// Sales of a year against the year before
const GROWTH = { 2015: 1.09, 2016: 1.07, 2017: 1.06, 2018: 1.12, 2019: 0.98, 2020: 0.93, 2021: 1.21, 2022: 1.1 }, LOCKDOWN = { 1: 0.3, 2: 0.6, 3: 0.85 };
// Costs that went on during the lockdown: wages, rent, depreciation, interest
const steady = a => /^0000(0|176|177|155|165|2[149]|4[23]|470|473)/.test(a);
const P = v => Math.round(v * 100), M = v => v / 100, sum = l => l.reduce((a, b) => a + b, 0);

export function olderYears(sys, first = START) {
  const { db } = sys, r = sys.rng.fork('edges/15/years'), out = [];
  for (const { BUKRS } of db.query('SELECT BUKRS, MIN(RYEAR) y FROM GLT0 GROUP BY 1 ORDER BY 1').filter(x => +x.y > START && db.one('T001', { BUKRS: x.BUKRS }).PERIV === 'V3' && db.query('SELECT MIN(ERDAT) d FROM SKB1 WHERE BUKRS=?', x.BUKRS)[0].d < '20140401')) out.push(company(db, r.fork(BUKRS), BUKRS, first));
  return out;
}
function company(db, r, BUKRS, first) {
  const base = +db.query('SELECT MIN(RYEAR) y FROM GLT0 WHERE BUKRS=?', BUKRS)[0].y, last = base - 1, INR = db.one('T001', { BUKRS }).WAERS, pattern = db.select('GLT0', { BUKRS, RYEAR: String(base) }, { order: 'RACCT, RTCUR, DRCRK' }), years = Array.from({ length: base - first }, (_, i) => first + i);
  const size = { [base]: 1 }; for (let y = last; y >= first; y--) size[y] = size[y + 1] / (GROWTH[y + 1] * (0.98 + r.next() * 0.04));
  const flow = (y, m, a) => size[y] * (y === 2020 && !steady(a) ? LOCKDOWN[m] ?? 1.08 : 1), before = (y, m) => y < GST[0] || (y === GST[0] && m < GST[1]);
  const pl = new Set(db.query("SELECT SAKNR a FROM SKA1 WHERE KTOPL='RPCA' AND GVTYP<>''").map(x => x.a)), side = v => v < 0 ? 'H' : 'S';
  // cells: year|account|currency|side -> { m: [local, currency] }; open: balance at the start of a year
  const cells = new Map(), post = (y, m, a, w, s, h, t = h) => { if (!h && !t) return; const k = `${y}|${a}|${w}|${s}`, c = cells.get(k) || cells.set(k, {}).get(k), x = c[m] ||= [0, 0]; x[0] += h; x[1] += t; };
  const open = new Map(), start = (y, a, w, h, t = h) => { if (h || t) open.set(`${y}|${a}|${w}`, [h, t]); };

  // Customers and vendors first: their accounts are the sum of them
  const totals = new Map(), recon = new Set(), rows = [];
  for (const [table, id, home] of PARTNERS) {
    const list = db.query(`SELECT t.*, m.AKONT a, m.ERDAT made FROM ${table} t JOIN ${home} m ON m.MANDT=t.MANDT AND m.BUKRS=t.BUKRS AND m.${id}=t.${id} WHERE t.BUKRS=? AND t.GJAHR=? ORDER BY t.${id}`, BUKRS, String(base));
    for (const a of new Set(list.map(x => x.a))) {
      recon.add(a); const own = list.filter(x => x.a === a).map(x => { const from = x.made > `${first}0401` && x.made < `${base}0401` ? [+x.made.slice(0, 4) - (x.made.slice(4, 6) < '04' ? 1 : 0), (+x.made.slice(4, 6) + 8) % 12 + 1] : [START - 1, 1]; return { x, there: (y, m) => y > from[0] || (y === from[0] && m >= from[1]), end: P(x.UMSAV), all: sum(MONTHS.map(m => x[`UM${m}S`] + x[`UM${m}H`])) }; }), all = sum(own.map(o => o.all)) || 1;
      for (let y = last; y >= first; y--) {
        // Those who were there had a bit more of the business
        const more = Math.min(1.7, all / (sum(own.filter(o => o.there(y, 1)).map(o => o.all)) || 1));
        for (const o of own) {
          const at = o.there(y, 0) ? Math.round(P(o.x.UMSAV) * size[y] * more) : 0, months = MONTHS.slice(0, 12).filter(m => o.there(y, +m)); if (!months.length) { o.end = 0; continue; }
          const row = { [id]: o.x[id], BUKRS, GJAHR: String(y), ERDAT: `${y}0401`, USNAM: o.x.USNAM }, add = (f, v) => { row[f] = (row[f] || 0) + v; }; let rest = o.end - at;
          for (const m of months) for (const s of ['S', 'H', 'U']) { const v = Math.round(P(o.x[`UM${m}${s}`]) * flow(y, +m, a) * more); add(`UM${m}${s}`, v); if (s !== 'U') rest -= s === 'S' ? v : -v; }
          months.forEach((m, i) => { const v = i === months.length - 1 ? rest : Math.round(rest / (months.length - i)); rest -= v; add(`UM${m}${side(v)}`, Math.abs(v)); });
          if (y === first && first === START) add(`UM${months[0]}${side(at)}`, Math.abs(at)); else row.UMSAV = at; // the balance taken over from the old system
          o.end = at; rows.push([table, row]); for (const m of months) for (const [s, g] of [['S', 1], ['H', -1]]) if (row[`UM${m}${s}`]) { const k = `${y}|${a}|${+m}|${s}`; totals.set(k, (totals.get(k) || 0) + g * row[`UM${m}${s}`]); } totals.set(`${y}|${a}`, (totals.get(`${y}|${a}`) || 0) + at);
        }
      }
    }
  }
  const cut = (v, shares) => { let left = v; return shares.map((s, i) => { const x = i === shares.length - 1 ? left : Math.round(v * s); left -= x; return x; }); }, rate = (h, t) => h ? t / h : 1;
  for (const a of recon) { // split by currency as in the pattern year
    const mine = pattern.filter(g => g.RACCT === a), cur = [...new Set(mine.map(g => g.RTCUR))], openings = cur.map(w => [sum(mine.filter(g => g.RTCUR === w).map(g => P(g.HSLVT))), sum(mine.filter(g => g.RTCUR === w).map(g => P(g.TSLVT)))]), whole = sum(openings.map(x => x[0])), part = openings.map(x => whole ? x[0] / whole : 1 / cur.length); if (!cur.length) continue; let next = openings;
    for (let y = last; y >= first; y--) {
      const now = cut(totals.get(`${y}|${a}`) || 0, part).map((h, i) => [h, Math.round(h * rate(...openings[i]))]), moved = cur.map(() => [0, 0]);
      for (let m = 1; m <= 12; m++) for (const s of ['S', 'H']) { const v = totals.get(`${y}|${a}|${m}|${s}`); if (!v) continue; const f = 'SL' + MONTHS[m - 1], g = cur.map(w => mine.find(z => z.RTCUR === w && z.DRCRK === s)), h = g.map(z => Math.abs(z?.['H' + f] || 0)), all = sum(h), taken = y === first && first === START && m === 1; cut(v, all && !taken ? h.map(z => z / all) : part).forEach((x, i) => { const t = Math.round(x * (taken || !h[i] ? rate(...openings[i]) : rate(g[i]['H' + f], g[i]['T' + f]))); post(y, m, a, cur[i], s, x, t); moved[i][0] += x; moved[i][1] += t; }); }
      const taken = y === first && first === START; cur.forEach((w, i) => { if (!taken) start(y, a, w, ...now[i]); const h = next[i][0] - moved[i][0] - (taken ? 0 : now[i][0]), t = next[i][1] - moved[i][1] - (taken ? 0 : now[i][1]); post(y, 12, a, w, side(h || t), h, t); }); next = now;
    }
  }

  // All other accounts. A balance keeps its share of the business, what the months leave over is settled in March.
  const plain = new Map(); for (const g of pattern) if (!recon.has(g.RACCT) && ![ACC.bank, ACC.retained].includes(g.RACCT)) { const k = `${g.RACCT}|${g.RTCUR}`; plain.set(k, [...(plain.get(k) || []), g]); }
  for (const [k, list] of plain) {
    const [a, w] = k.split('|'), result = pl.has(a), fixed = CAPITAL.includes(a) || list.every(g => MONTHS.every(m => !g['HSL' + m])), at22 = ['HSLVT', 'TSLVT'].map(f => sum(list.map(g => P(g[f])))), made = db.one('SKB1', { BUKRS, SAKNR: a })?.ERDAT || '', from = !OLD_TAX[a] && made > '20150331' && made < `${base}0401` ? +made.slice(0, 4) + 1 : START, name = (y, m) => OLD_TAX[a] && before(y, m) ? OLD_TAX[a] : a; let next = at22;
    for (let y = last; y >= Math.max(first, from); y--) {
      const was = result || (y === from && from > START) ? [0, 0] : at22.map(v => Math.round(v * (fixed ? 1 : size[y]))), moved = [0, 0], taken = y === first && first === START, put = (m, s, h, t) => { post(y, m, name(y, m), w, s, h, t); moved[0] += h; moved[1] += t; if (OLD_TAX[a] && before(y, m)) old = [old[0] + h, old[1] + t]; }; let old = [...was];
      if (taken) post(y, 1, name(y, 1), w, side(was[0] || was[1]), ...was); else start(y, name(y, 1), w, ...was);
      for (let m = 1; m <= 12; m++) {
        if (y === GST[0] && m === GST[1] && OLD_TAX[a]) { post(y, m, OLD_TAX[a], w, side(-old[0]), -old[0], -old[1]); post(y, m, a, w, side(old[0]), ...old); } // what was left moved to the new tax
        for (const g of list) { const f = 'SL' + MONTHS[m - 1]; if (!fixed && (g['H' + f] || g['T' + f])) put(m, g.DRCRK, ...['H', 'T'].map(x => Math.round(P(g[x + f]) * flow(y, m, a)))); }
      }
      if (!result) { const [h, t] = [0, 1].map(i => next[i] - was[i] - moved[i]); put(12, side(h || t), h, t); next = was; }
    }
  }
  // Profit goes to the owners in September, except what the company needs to grow. The bank account takes the rest of every month.
  const net = new Map(), profit = new Map(); for (const [k, c] of cells) { const [y, a] = k.split('|'); for (const [m, [h]] of Object.entries(c)) { net.set(`${y}|${m}`, (net.get(`${y}|${m}`) || 0) + h); if (pl.has(a)) profit.set(+y, (profit.get(+y) || 0) + h); } }
  const vt = (a, f = 'HSLVT') => sum(pattern.filter(g => g.RACCT === a).map(g => P(g[f]))), kept0 = vt(ACC.retained); let kept = kept0;
  const bank = pattern.filter(g => g.RACCT === ACC.bank), book = (y, m, a, h) => { post(y, m, a, INR, side(h), h); net.set(`${y}|${m}`, (net.get(`${y}|${m}`) || 0) + h); };
  for (let y = last; y >= first; y--) {
    const paid = Math.max(0, kept - Math.round(kept0 * size[y]) - (profit.get(y) || 0)); kept = kept - (profit.get(y) || 0) - paid; if (paid) book(y, 6, ACC.retained, paid);
    if (y === first && first === START) book(y, 1, ACC.retained, kept); else start(y, ACC.retained, INR, kept);
    for (let m = 1; m <= 12; m++) {
      let left = -(net.get(`${y}|${m}`) || 0);
      // both sides of the bank account move as in the pattern year
      const f = 'HSL' + MONTHS[m - 1]; for (const g of bank) { const v = Math.round(P(g[f]) * flow(y, m, ACC.bank)); post(y, m, ACC.bank, INR, g.DRCRK, v); left -= v; } post(y, m, ACC.bank, INR, side(left), left);
    }
  }
  // Balance of the bank account at the start of each year
  for (const y of years) if (!(y === first && first === START)) start(y, ACC.bank, INR, -sum([...open].filter(([k]) => k.startsWith(y + '|')).map(([, v]) => v[0])));

  // Into the tables
  const KEY = { RLDNR: '00', RRCTY: '0', RVERS: '001', RBUSA: '', RPMAX: '016', BUKRS }; for (const [k, v] of open) { const [y, a, w] = k.split('|'), key = `${y}|${a}|${w}|${side(v[0] || v[1])}`; (cells.get(key) || cells.set(key, {}).get(key)).VT = v; }
  const rowOf = c => Object.fromEntries(Object.entries(c).flatMap(([m, [h, t]]) => { const n = m === 'VT' ? m : MONTHS[m - 1]; return [['HSL' + n, M(h)], ['TSL' + n, M(t)]]; }));
  for (const [k, c] of [...cells].sort((a, b) => a[0] < b[0] ? -1 : 1)) { const [y, a, w, s] = k.split('|'); if (Object.values(c).some(v => v[0] || v[1])) db.insert('GLT0', { ...KEY, RYEAR: y, RACCT: a, RTCUR: w, DRCRK: s, ...rowOf(c) }); }
  for (const [table, row] of rows) db.insert(table, Object.fromEntries(Object.entries(row).map(([f, v]) => [f, typeof v === 'number' ? M(v) : v])));
  // The same costs per cost centre
  const centres = db.query('SELECT c.* FROM COSP c WHERE c.GJAHR=? AND c.WRTTP=\'04\' AND c.OBJNR IN (SELECT \'KS\'||KOKRS||KOSTL FROM CSKS WHERE BUKRS=?) ORDER BY c.OBJNR, c.KSTAR', String(base), BUKRS);
  for (const x of centres) for (const y of years) { if (!cells.has(`${y}|${x.KSTAR}|${INR}|S`) && !cells.has(`${y}|${x.KSTAR}|${INR}|H`)) continue; const n = { ...x, GJAHR: String(y) }; for (const m of MONTHS) for (const t of ['WTG', 'WOG', 'WKG']) n[`${t}0${m}`] = M(Math.round(P(x[`${t}0${m}`]) * flow(y, +m, x.KSTAR))); db.insert('COSP', n); }
  newLedger(db, BUKRS, base, years);
  return { BUKRS, first, base, years: years.length };
}

// A system that started with the new general ledger has the same totals there, per profit centre. Each account keeps the shares of the pattern year, and the clearing account makes every profit centre balance.
function newLedger(db, bukrs, base, years) {
  const lead = db.one('T881', { XLEADING: 'X' })?.RLDNR, zero = db.one('T8G30B', { LINETYPE: '01001' })?.ACCOUNT, pattern = lead ? db.select('FAGLFLEXT', { RBUKRS: bukrs, RYEAR: String(base), RLDNR: lead, RRCTY: '0' }, { order: 'RACCT, PRCTR, DRCRK' }) : [];
  if (!pattern.length || db.one('FAGL_ACTIVEC')?.SPLITDATE_ACTIVE > `${START}0401`) return;
  const S = ['VT', ...MONTHS], of = new Map(); for (const x of pattern) if (x.RACCT !== zero) { const k = `${x.RACCT}|${x.RTCUR}`; of.set(k, [...(of.get(k) || []), x]); }
  const weight = new Map(); for (const x of pattern) weight.set(x.PRCTR, (weight.get(x.PRCTR) || 0) + 1); const main = [...weight].sort((a, b) => b[1] - a[1])[0][0], home = pattern.find(x => x.PRCTR === main && x.ACTIV) || pattern.find(x => x.PRCTR === main), clear = new Map(pattern.filter(x => x.RACCT === zero).map(x => [x.PRCTR + x.DRCRK, x]));
  const blank = x => { const n = { ...x }; for (const f of Object.keys(n)) if (/^[THKOM]SL(VT|\d\d)$/.test(f)) n[f] = 0; return n; };
  for (const y of years) {
    const made = new Map(), rest = new Map(); let nr = 5e6; // object numbers above those of real postings
    const add = (from, x, m, h, t) => { if (!h && !t) return; const k = [x.RACCT, x.RTCUR, from.PRCTR, from.SEGMENT, x.DRCRK].join('|'); let n = made.get(k); if (!n) { n = { ...blank(from), RYEAR: String(y), RACCT: x.RACCT, RTCUR: x.RTCUR, DRCRK: x.DRCRK, OBJNR01: ++nr }; made.set(k, n); } n['HSL' + m] = M(P(n['HSL' + m]) + h); n['TSL' + m] = M(P(n['TSL' + m]) + t); };
    for (const g of db.select('GLT0', { BUKRS: bukrs, RYEAR: String(y) }, { order: 'RACCT, RTCUR, DRCRK' })) for (const m of S) {
      const H = P(g['HSL' + m]), T = P(g['TSL' + m]); if (!H && !T) continue; const like = of.get(`${g.RACCT}|${g.RTCUR}`) || [], pcs = [...new Map(like.map(x => [x.PRCTR, x])).values()], v = pcs.map(p => Math.abs(sum(like.filter(x => x.PRCTR === p.PRCTR && (m === 'VT' || x.DRCRK === g.DRCRK)).map(x => x['HSL' + m])))), all = sum(v), use = all ? pcs : [home], w = all ? v.map(x => x / all) : [1]; let h = H, t = T;
      use.forEach((p, i) => { const end = i === use.length - 1, a = end ? h : Math.round(H * w[i]), b = end ? t : Math.round(T * w[i]); h -= a; t -= b; add(p, g, m, a, b); const k = `${p.PRCTR}|${m}`; rest.set(k, (rest.get(k) || 0) + a); if (!rest.has(p.PRCTR)) rest.set(p.PRCTR, p); });
    }
    for (const [k, v] of rest) if (typeof v === 'number' && v) { const [pc, m] = k.split('|'), s = v > 0 ? 'H' : 'S', from = clear.get(pc + s) || rest.get(pc); add({ ...from, PRCTR: pc }, { RACCT: zero, RTCUR: home.RTCUR, DRCRK: s }, m, -v, -v); }
    for (const n of made.values()) db.insert('FAGLFLEXT', n);
  }
}
