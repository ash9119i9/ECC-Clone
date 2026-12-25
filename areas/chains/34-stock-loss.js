/* Stock that disappears a little at a time. One storekeeper writes small issues, scrapped or for a cost centre and without a name of who took the goods. Later the same person opens the count, enters it and posts the difference, so nobody else ever looks at the shelf.
   Sometimes the missing quantity is first moved to a cheap material with nearly the same name (309). */
import { inCount } from '../logistics/stock.js';
import { addDays, bad, by, chain, clock, daysIn, dmy, nothingBad, on, pad, plus, r2, settled, stays, tenure } from './c-kit.js';
import { give } from '../edges/own.js';
import { buying, material, offer, vendor } from '../edges/supply.js';
import { openingStock } from '../edges/trade.js';

const NR = '34', KIND = 'STOCK_DRAINED', ROLE = 'Z_MM_STOCK_DEPUTY', NORMAL = ['0000101100', '0000101200', '0000101300', '0000101400'], QUIET = ['0000101700', '0000101800', '0000101500'], NOBODY = ['STORES', 'SELF', 'STORE', '.']; // receivers that name nobody
// text, the cheap one beside it, group, unit, price, stock, kg, HSN
const GOODS = [['Copper winding wire 1.2 mm', 'Copper winding wire 1.2 mm, scrap grade', '01002', 'KG', 880, 420, 1, '7408'], ['Stainless rod 316L 25 mm', 'Stainless rod 202 25 mm', '01002', 'KG', 415, 900, 1, '7222'], ['Carbide insert CNMG 120408', 'Carbide insert CNMG 120408, reground', '01005', 'EA', 360, 700, .02, '8209'], ['Ball bearing 6312 C3', 'Ball bearing 6312, old stock', '01005', 'EA', 1240, 260, 1.7, '8482'], ['Bronze bush 60 x 75 x 60', 'Cast iron bush 60 x 75 x 60', '01003', 'EA', 690, 310, .7, '7419'], ['Brazing rod silver 45 %', 'Brazing rod silver 5 %', '01005', 'EA', 520, 380, .05, '7106'], ['Proximity switch M18', 'Proximity switch M18, repaired', '01005', 'EA', 1150, 190, .1, '8536'], ['Diamond wheel 150 mm', 'Diamond wheel 150 mm, used', '01005', 'EA', 2650, 90, .6, '6804']];

const roles = { [ROLE]: { text: 'Stock counts, deputy', jobs: [], run: 'MI01 MI04 MI07 MIGO', show: 'MI03 MMBE', idle: '', auth: { M_ISEG_WIB: { ACTVT: '01 02 03', WERKS: '1010 1020' }, M_ISEG_WZL: { ACTVT: '01 02', WERKS: '1010 1020' }, M_ISEG_WDB: { ACTVT: '01', WERKS: '1010 1020' }, M_MSEG_BWA: { ACTVT: '01 03', BWART: '309 310 551 552 701 702' }, M_MSEG_WWA: { ACTVT: '01 03', WERKS: '1010 1020' } } } };

function master(sys, c) {
  const r = sys.rng.fork('chains/34/master'), goods = r.shuffle(GOODS), n = r.int(4, 5), ways = r.shuffle(['swap', '', 'swap', '', '']), X = sys.chains.stock = [], v = [vendor(sys, c, r, { trade: 'Metals' }), vendor(sys, c, r, { trade: 'Tool Mart' })];
  goods.forEach(([txt, twin, matkl, meins, base, stock, kg, hsn], i) => {
    const kind = i < n ? 'drained' : ['named', 'worn', 'back'][i - n]; if (!kind) return; const price = r2(base * r.int(90, 115) / 100), werks = i % 3 === 2 ? '1020' : '1010', at = { matkl, meins, kg, hsn, werks, lgort: '0001' }, m = material(sys, c, r, { txt, price, ...at }); m.stock = Math.round(stock * r.int(80, 130) / 100); m.v = v[i % 2]; offer(sys, c, r, m.v, m, price);
    if (kind === 'back' || (kind === 'drained' && ways[i])) { m.twin = material(sys, c, r, { txt: twin, price: r2(price * r.int(12, 30) / 100), ...at }); m.twin.stock = Math.round(m.stock * r.int(8, 25) / 100); } X.push(Object.assign(m, { kind }));
  });
}
const opening = (sys, c) => openingStock(sys, c, sys.chains.stock.flatMap(m => [m, m.twin].filter(Boolean)).map(m => ({ matnr: m.matnr, werks: m.werks, lgort: m.lgort, menge: m.stock })), 'Stock tools and metals');

function history(h) {
  const { sys, U, c, last } = h, { db } = sys, r = h.rng, B = buying(h, r), names = (sys.master.hr?.staff || []).filter(p => !p.left).map(p => p.last.toUpperCase().slice(0, 12)), whole = m => m.meins === 'EA', q = (m, x) => whole(m) ? Math.max(1, Math.round(x)) : Math.max(.5, Math.round(x * 2) / 2), stock = m => db.one('MARD', { MATNR: m.matnr, WERKS: m.werks, LGORT: m.lgort })?.LABST || 0, busy = new Set();
  const loc = m => ({ matnr: m.matnr, werks: m.werks, lgort: m.lgort }), span = 726;
  for (const m of sys.chains.stock || []) {
    // Somebody who stays. In a small store everybody may change in the two years, then whoever is there longest, and the story fits into that time
    const free = r.shuffle(stays(h, U.warehouse[m.werks], 'MIGO')), one = free.find(u => !busy.has(u)) ?? free[0], seat = one ? { u: one, from: c.start, to: last } : tenure(h, 'warehouse', U.warehouse[m.werks], 'MIGO').sort((a, b) => daysIn(b.from, b.to) - daysIn(a.from, a.to))[0], who = seat?.u; if (!who) { bad(sys, `${NR}: nobody in the store of ${m.werks} stays`); continue; } busy.add(who); settled(h, who);
    const issue = (e, user, menge, x, then) => stock(m) > menge && by(h, NR, e, user, 'MIGO', f => ({ bwart: x.bwart || '201', budat: f.date, bldat: f.date, ...(x.text && { bktxt: x.text }), items: [{ ...loc(m), menge, ...(x.kostl && { kostl: x.kostl }), ...(x.name && { WEMPF: x.name }), ...(x.grund && { grund: x.grund }) }] }), then);
    // The ordinary life: issues with a name, and new goods when the shelf gets empty
    for (let d = addDays(c.start, r.int(2, 14)); d <= last; d = addDays(d, r.int(13, 27))) on(h, d, clock(r), e => { const n = q(m, m.stock * r.int(3, 9) / 100); issue(e, r.pick(U.warehouse[m.werks].filter(u => sys.allowed(u, 'MIGO'))), n, { kostl: r.pick(NORMAL), name: r.pick(names) }); if (stock(m) < m.stock * .45 && !m.comes) { m.comes = true; B.whole(e, m.v, [{ m, menge: q(m, m.stock * .7) }], null, () => { m.comes = false; }, 25); } });
    const wait = r.int(20, 260), room = daysIn(seat.from, seat.to), months = Math.min(r.int(5, 9), Math.max(3, Math.floor((room - 50) / 30))), begin = one ? wait : daysIn(c.start, seat.from) + Math.max(5, Math.min(wait, room - months * 30 - 20)); if (m.kind !== 'worn') on(h, addDays(c.start, begin - r.int(5, 15)), '101500', e => give(sys, e, who, ROLE));
    // The count. off: part of the stock that is missing
    const count = (d, user, list, off, tries = 12) => on(h, d, `1${r.int(0, 2)}${pad(r.int(5, 50), 2)}00`, e => tries && list.some(x => inCount(sys.db, { ...m, matnr: x.matnr })) ? count(addDays(e.date, 3), user, list, off, tries - 1) : by(h, NR, e, user[0], 'MI01', f => ({ werks: m.werks, lgort: m.lgort, gidat: f.date, text: r.pick(['Cycle count', 'Shelf check', 'Count tools']), items: list.map(x => ({ matnr: x.matnr })) }), (f, k) => h.q.push(f.date, plus(f.time, r.int(1500, 5400)), g => by(h, NR, g, user[1], 'MI04', { iblnr: k.iblnr, gjahr: k.gjahr, items: list.map((x, i) => ({ zeili: i + 1, menge: whole(x) ? Math.max(0, stock(x) - Math.round(off(x))) : Math.max(0, r2(stock(x) - off(x))) })) }, (g, z) => h.q.push(g.date, plus(g.time, r.int(600, 3600)), j => by(h, NR, j, user[2], 'MI07', w => ({ iblnr: k.iblnr, gjahr: k.gjahr, budat: w.date })))))));
    const from = addDays(c.start, begin), end = addDays(from, months * 30), three = [who, who, who];
    const others = () => { const a = U.by?.stock?.[0], z = r.pick(U.by?.counter || []); if (a && z) settled(h, a, z); return a && z ? [a, z, a] : null; };
    if (m.kind === 'drained') {
      const n = r.int(5, 9), scrap = r.chance(.5), kostl = r.pick(QUIET); let part = 0;
      for (let i = 0; i < n; i++) on(h, addDays(from, Math.round((i + r.next() * .8) * months * 30 / n)), clock(r, i % 3 ? 15 : 9, 18), e => issue(e, who, q(m, m.stock * r.int(12, 34) / 1000), scrap || r.chance(.2) ? { bwart: '551', grund: '0001', text: r.pick(['', 'Damaged', 'Rusted', '']) } : { kostl, name: r.pick(NOBODY) }));
      if (m.twin) on(h, addDays(end, -r.int(2, 6)), clock(r, 15, 18), e => { part = q(m, m.stock * r.int(3, 6) / 100); by(h, NR, e, who, 'MIGO', f => ({ bwart: '309', budat: f.date, bldat: f.date, bktxt: r.pick(['Wrong label', 'Mixed up', 'Label corrected']), items: [{ ...loc(m), menge: part, ummat: m.twin.matnr }] })); });
      count(end, three, [m, m.twin].filter(Boolean), x => x === m ? q(m, m.stock * r.int(8, 25) / 1000) : part); if (r.chance(.4)) count(addDays(end, r.int(130, 200)), three, [m], () => q(m, m.stock * .01));
    } else if (m.kind === 'named') { // the deputy counts alone too, but every issue says who took the goods
      for (let i = 0; i < 6; i++) on(h, addDays(from, i * 28 + r.int(0, 9)), clock(r, 9, 17), e => issue(e, who, q(m, m.stock * r.int(12, 30) / 1000), { kostl: r.pick(QUIET), name: r.pick(names) })); count(end, three, [m], () => whole(m) ? 1 : .5);
    } else if (m.kind === 'worn') { // worn tools are scrapped every month, by the same hand. Two others count, and nothing is missing
      for (let i = 0; i < 7; i++) on(h, addDays(from, i * 28 + r.int(0, 9)), clock(r, 9, 17), e => issue(e, who, q(m, m.stock * r.int(12, 30) / 1000), { bwart: '551', grund: '0001', text: 'Worn' })); const o = others(); if (o) count(end, o, [m], () => 0);
    } else { // moved to the other material by mistake, and back after the count of others had shown it
      on(h, from, clock(r, 10, 15), e => { const menge = q(m, m.stock * .06); by(h, NR, e, who, 'MIGO', f => ({ bwart: '309', budat: f.date, bldat: f.date, bktxt: 'Label corrected', items: [{ ...loc(m), menge, ummat: m.twin.matnr }] }), (f, x) => on(h, addDays(f.date, r.int(1, 6)), clock(r, 10, 15), g => by(h, NR, g, who, 'MIGO', w => ({ bwart: '310', budat: w.date, bldat: w.date, bktxt: 'Was right before', items: [{ smbln: x.mblnr, sjahr: x.mjahr, smblp: '0001' }] })))); });
      const o = others(); if (o) count(end, o, [m, m.twin], () => 0);
    }
  }
}

function derive(sys) {
  const { db } = sys, T = sys.truth, name = m => db.one('MAKT', { MATNR: m, SPRAS: 'E' }).MAKTX, SUM = (l, f = x => x.v) => r2(l.reduce((s, x) => s + f(x), 0));
  const moves = (m, w, u) => db.query("SELECT s.MBLNR n, s.MJAHR y, s.ZEILE z, s.BWART b, s.SHKZG s, s.MENGE q, s.DMBTR v, s.WEMPF r, s.UMMAT o, k.BUDAT d, k.USNAM u FROM MSEG s JOIN MKPF k ON k.MANDT=s.MANDT AND k.MBLNR=s.MBLNR AND k.MJAHR=s.MJAHR WHERE s.MANDT='800' AND s.MATNR=? AND s.WERKS=? AND k.USNAM=? AND s.BWART IN ('201','551','309','310') ORDER BY k.CPUDT, k.CPUTM, s.MBLNR, s.ZEILE", m, w, u);
  // Counted and posted by one person
  const seen = new Map(); for (const i of db.query("SELECT i.IBLNR, i.GJAHR, i.ZEILI, i.MATNR, i.WERKS, i.USNAZ, i.BUDAT, i.MENGE, i.BUCHM, i.DMBTR, i.MBLNR, i.MJAHR FROM ISEG i WHERE i.USNAZ<>'' AND i.USNAZ=i.USNAD AND i.XLOEK='' ORDER BY i.BUDAT, i.IBLNR, i.ZEILI")) { const k = `${i.MATNR}/${i.WERKS}/${i.USNAZ}`; if (!seen.has(k)) seen.set(k, []); seen.get(k).push(i); }
  for (const [key, l] of seen) {
    const [m, w, u] = key.split('/'), all = moves(m, w, u), out = all.filter(x => ['201', '551'].includes(x.b) && x.s === 'H'), quiet = out.filter(x => !x.r || NOBODY.includes(x.r)), off = l.filter(i => i.MENGE < i.BUCHM); if (out.length < 4) continue;
    if (quiet.length < 4 || !off.length || SUM(off, x => x.DMBTR) <= 0) { T.push({ kind: KIND + '_DECOY', sub: 'transactions', key, objects: [m, u], fact: `${u} takes ${name(m)} from the shelf and counts it too, but ${quiet.length < 4 ? 'the issues say who took the goods' : 'nothing was missing'}`, expected: 'no finding, though two people should count' }); continue; }
    const to = all.filter(x => x.b === '309' && x.s === 'H' && !all.some(y => y.b === '310' && y.d >= x.d && y.q === x.q)), more = [...new Set(to.map(x => x.o))].flatMap(o => (seen.get(`${o}/${w}/${u}`) || []).filter(i => i.MENGE < i.BUCHM)), lost = [...off, ...more].sort((a, b) => a.BUDAT < b.BUDAT ? -1 : 1), end = lost.at(-1).BUDAT, taken = quiet.filter(x => x.d <= end);
    if (taken.length < 4) { T.push({ kind: KIND + '_DECOY', sub: 'transactions', key, objects: [m, u], fact: `${u} takes ${name(m)} from the shelf and counts it too, but ${taken.length ? 'took it only ' + taken.length + ' times' : 'took nothing'} without a name before the last loss was counted on ${dmy(end)}`, expected: 'no finding, though two people should count' }); continue; }
    T.push({ kind: KIND, sub: 'transactions', key, objects: [m, w, u, ...new Set(to.map(x => x.o))], amount: r2(SUM(taken) + SUM(lost, x => x.DMBTR)), chain: chain([...[...taken, ...to].sort((a, b) => a.d + a.n < b.d + b.n ? -1 : 1).map(x => `MSEG:${x.n}/${x.y}/${x.z}`), ...lost.flatMap(i => [`ISEG:${i.IBLNR}/${i.GJAHR}/${i.ZEILI}`, i.MBLNR && `MKPF:${i.MBLNR}/${i.MJAHR}`])]),
      fact: `${u} took ${name(m)} from the shelf of ${w} ${taken.length} times from ${dmy(taken[0].d)} to ${dmy(taken.at(-1).d)}, scrapped or for nobody in particular (MSEG-WEMPF)${to.length ? `, moved ${SUM(to, x => x.q)} to ${name(to[0].o)}` : ''}, and then counted the stock and posted the loss alone on ${dmy(off[0].BUDAT)}`, expected: 'let somebody else count, and ask where the goods went' });
  }
  // Scrap by one hand and a count by others, or a mistake that was put right
  for (const x of db.query("SELECT s.MATNR m, s.WERKS w, k.USNAM u, COUNT(*) n FROM MSEG s JOIN MKPF k ON k.MANDT=s.MANDT AND k.MBLNR=s.MBLNR AND k.MJAHR=s.MJAHR WHERE s.BWART='551' AND s.LGORT='0001' GROUP BY 1,2,3 HAVING COUNT(*)>=5 ORDER BY 1,2,3")) { const key = `${x.m}/${x.w}/${x.u}`; if (seen.has(key)) continue; const i = db.select('ISEG', { MATNR: x.m, WERKS: x.w, XDIFF: 'X' }, { limit: 1 })[0]; if (i && i.MENGE === i.BUCHM) T.push({ kind: KIND + '_DECOY', sub: 'transactions', key, objects: [x.m, x.u], fact: `${x.u} scrapped ${name(x.m)} ${x.n} times, but ${i.USNAZ} counted it and nothing was missing`, expected: 'no finding' }); }
  for (const x of db.query("SELECT s.MATNR m, s.WERKS w, k.USNAM u, s.UMMAT o FROM MSEG s JOIN MKPF k ON k.MANDT=s.MANDT AND k.MBLNR=s.MBLNR AND k.MJAHR=s.MJAHR WHERE s.BWART='310' AND s.SHKZG='S' AND s.LGORT='0001' AND s.XAUTO='' ORDER BY s.MATNR LIMIT 3")) { const key = `${x.m}/${x.w}/${x.u}`; if (!T.some(t => t.kind.startsWith(KIND) && t.key === key)) T.push({ kind: KIND + '_DECOY', sub: 'transactions', key, objects: [x.m, x.u], fact: `${name(x.m)} was moved to another material and back some days later. The count of others found nothing missing`, expected: 'no finding' }); }
}
export default { needs: ['logistics', 'sales', 'controlling', 'edges'], kinds: [KIND], master, opening, history, derive, roles, verify: nothingBad(NR), tables: ['IKPF', 'ISEG', 'MSEG', 'MKPF'] };
