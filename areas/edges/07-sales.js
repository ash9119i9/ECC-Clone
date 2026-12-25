// Row 07, sales: free goods, prices over the customer hierarchy, pallets that stay with customers. Edge cases: orders changed after the goods had left, invoices cancelled after the customer had paid, pallets nobody asks back.
import { addDays, daysBetween, pad, r2, r3 } from '../../core/util.js';
import { tables as dictionary } from '../../core/dictionary.js';
import { post } from '../../modules/fi-post.js';
import { account, checkPeriod, controllingArea, costCentre, line, valuate } from '../../modules/mm-inventory.js';
import { put } from '../kit.js';
import { creator } from '../sales/late.js';
import { clock, plus } from './own.js';
import { closing, customer, freeName, material, next, openingStock, price, sale, TOWNS } from './trade.js';

const E = { SPRAS: 'E' }, FREE = { KVEWE: 'N', KAPPL: 'V' }, NODE = '0012';

export function customizing(sys) {
  const { db } = sys, it = (t, ...rows) => put(sys, t, ...rows);
  // ---- Free goods: condition type NA00, found by customer and material (condition table 010), procedure NA0000
  it('T685', { ...FREE, KSCHL: 'NA00', KOZGF: 'NA00' }); it('T685T', { ...E, ...FREE, KSCHL: 'NA00', VTEXT: 'Free goods' }); it('T681A', { KAPPL: 'V' }); it('T681', { KVEWE: 'N', KOTABNR: '010', KAPPL: 'V', KOTAB: 'KOTN010', SETYP: 'V', KSDAT: 'X', GESTA: '4', SAPRL: '46C' }); it('T681T', { ...E, KVEWE: 'N', KOTABNR: '010', SETYP: 'V', VTEXT: 'Customer/material' });
  it('T682', { ...FREE, KOZGF: 'NA00' }); it('T682T', { ...E, ...FREE, KOZGF: 'NA00', VTXTM: 'Free goods' }); it('T682I', { ...FREE, KOZGF: 'NA00', KOLNR: 10, KOTABNR: '010', KZEXL: 'X' }); [['KOMKG', 'VKORG'], ['KOMKG', 'VTWEG'], ['KOMKG', 'KUNNR'], ['KOMPG', 'MATNR']].forEach(([s, f], i) => it('T682Z', { ...FREE, KOZGF: 'NA00', KOLNR: 10, ZAEHK: i + 1, ZIFNA: f, QUSTR: s, QUFNA: f, FSTST: f === 'MATNR' ? '' : 'B' }));
  it('T681Z', { ...FREE, KOPTB: 'KOMKG', POSTB: 'KOMPG' }); it('T683', { ...FREE, KALSM: 'NA0000' }); it('T683U', { ...E, ...FREE, KALSM: 'NA0000', VTEXT: 'Free goods' }); it('T683S', { ...FREE, KALSM: 'NA0000', STUNR: 10, ZAEHK: 1, KSCHL: 'NA00' });
  // The new kinds of discount go to the same value field of profitability analysis as the customer discount
  for (const x of db.select('T258I', { KAPPLKE: 'V', KSCHL: 'K007' })) for (const KSCHL of ['HI01', 'HI02', 'R100']) { const { MANDT, ...row } = x; it('T258I', { ...row, KSCHL }); }

  // ---- Customer hierarchy, type A: nodes are customers of an account group of their own, the partner functions 1A to 1D carry them into the order
  it('T077D', { KTOKD: NODE, NUMKR: '01' }); it('T077X', { ...E, KTOKD: NODE, TXT30: 'Hierarchy node' }); it('TKUPA', { KTOKD: NODE, PARGR: 'AG', KALKS: '1' }); it('THIT', { HITYP: 'A', PARVW: '1A' }); it('THITT', { ...E, HITYP: 'A', VTEXT: 'Standard hierarchy' });
  ['1A', '1B', '1C', '1D'].forEach((PARVW, i, l) => { it('TPAR', { PARVW, UPARV: l[i - 1] || '', NRART: 'KU', HITYP: 'A' }); it('TPART', { ...E, PARVW, VTEXT: `Hierarchy level ${i + 1}` }); it('TPAER', { PARGR: 'TA', PARVW, SORTF: 20 + i }); });

  // ---- Returnable packaging: stock of our own that stands at the customer (special stock V)
  const { MANDT, ...pack } = db.one('T134', { MTART: 'VERP' }); it('T134', { ...pack, MTART: 'LEIH' }); it('T134T', { ...E, MTART: 'LEIH', MTBEZ: 'Returnable packaging' });
  for (const [b, sh, x, t] of [['621', 'H', '', 'TR ret. pack. unrestr'], ['622', 'S', 'X', 'TR ret. pack. reversal'], ['623', 'H', '', 'GI ret. pack. customer'], ['624', 'S', 'X', 'RE ret. pack. customer']]) { it('T156', { BWART: b, SHKZG: sh, XSTBW: x, KZGRU: '.', BUSTR: b }); it('T156T', { ...E, BWART: b, SOBKZ: 'V', BTEXT: t.slice(0, 20) }); }
}

export function master(sys, c) {
  const { db } = sys, X = sys.edges.sales = {}, r = sys.rng.fork('edges/07/master'), dealer = (trade, more) => customer(sys, c, r, { name: freeName(sys, r, trade), ...more });
  // What is sold: two consumables that come with free goods, two other parts, and what they travel on
  X.goods = [['Penetrating oil spray 400 ml', 118, 182, .5, '27101990'], ['Hand cleaner paste 500 g', 64, 104, .6, '34013090'], ['Hose clamp set 8-12 mm', 86, 142, .4, '73269099'], ['Pipe thread tape 12 mm, box of 50', 310, 495, 1.1, '39191000']].map(([txt, cost, sale, kg, hsn]) => material(sys, c, r, { txt, price: r2(cost * r.int(92, 108) / 100), sale: r2(sale * r.int(95, 106) / 100), kg, hsn }));
  X.pallets = [['Wooden pallet 1200 x 1000 mm', 940, 24, '44152000'], ['Steel stillage box, returnable', 6200, 85, '73090090']].map(([txt, cost, kg, hsn]) => material(sys, c, r, { mtart: 'LEIH', txt, price: cost + r.int(-40, 60), kg, hsn }));

  // ---- Free goods: for so many pieces some more, free of charge, as an item of their own. More with a larger order.
  X.gifts = [0, 1, 2].map(i => dealer(r.pick(['Hardware Stores', 'Auto Agencies', 'Tools and Fasteners']), { zterm: r.pick(['Z030', 'Z045']) }));
  X.gifts.forEach((x, i) => {
    const m = X.goods[i === 1 ? 1 : 0], other = i === 2 ? X.goods[1].matnr : '', [a, b] = [r.pick([20, 25]), 100], vakey = '100010' + x.kunnr + m.matnr, on = '20241118', by = creator(c, r, on, 'master'); x.gift = m;
    for (const [DATAB, DATBI, n1, n2] of [[c.start, '20260331', 1, 6], ['20260401', '99991231', 1, 5]]) { // from April 2026 a little less is given away
      const KNUMH = next(db, 'KONH'), item = { KNRME: 'EA', KNREZ: 'EA', KNRMAT: other, KNRRR: '2', KNRDD: '2' }; db.insert('KONH', { KNUMH, ERNAM: by, ERDAT: DATAB > c.start ? '20260324' : on, KVEWE: 'N', KOTABNR: '010', KAPPL: 'V', KSCHL: 'NA00', VAKEY: vakey, DATAB, DATBI });
      db.insert('KONDN', { KNUMH, KNRMM: a, KNRNM: a, KNRZM: n1, ...item, KVEWE: 'N', KOTABNR: '010', KAPPL: 'V', KSCHL: 'NA00', VAKEY: vakey }); [[a, a, n1], [b, b, n2]].forEach(([KNRMM, KNRNM, KNRZM], k) => db.insert('KONDNS', { KNUMH, KNRPOS: k + 1, KNRMM, KNRNM, KNRZM, ...item }));
      if (dictionary.KOTN010) db.insert('KOTN010', { KAPPL: 'V', KSCHL: 'NA00', VKORG: '1000', VTWEG: '10', KUNNR: x.kunnr, MATNR: m.matnr, DATBI, DATAB, KNUMH });
    }
  });

  // ---- A buying group: the group, two regions, and shops that order themselves. The discount is agreed with the group, one region has a better one, and one material has its own.
  const word = freeName(sys, r, '').trim(), group = { ktokd: NODE, bukrs: '', kdgrp: '01', limit: undefined }, top = dealer('', { ...group, name: `${word} Buying Group` }), towns = r.shuffle(TOWNS); X.top = top;
  X.regions = ['West', 'South'].map((t, i) => dealer('', { ...group, name: `${word} Buying Group, ${t}`, town: towns.find(x => x[5] === (i ? 'SOUT' : 'WEST')) }));
  X.shops = towns.filter(t => t[5] !== 'NORT').slice(0, r.int(5, 7)).map(t => { const x = dealer('', { name: `${word} ${r.pick(['Hardware', 'Mill Stores', 'Tool Centre'])} ${t[0]}`.slice(0, 35), town: t }); x.node = X.regions[t[5] === 'SOUT' ? 1 : 0]; return x; });
  const up = (k, n, HZUOR) => db.insert('KNVH', { HITYP: 'A', KUNNR: k.kunnr, VKORG: '1000', VTWEG: '10', SPART: '00', DATAB: '20241125', DATBI: '99991231', ...(n && { HKUNNR: n.kunnr, HVKORG: '1000', HVTWEG: '10', HSPART: '00' }), HZUOR }); up(top, null, '01'); for (const x of X.regions) up(x, top, '02'); for (const x of X.shops) up(x, x.node, '00');
  const at = (kschl, tab, node, m, rows) => price(sys, c, r, { kschl, tab, key: { VKORG: '1000', VTWEG: '10', SPART: '00', HIENR: node.kunnr, ...(m && { MATNR: m.matnr }) }, vakey: '10001000' + node.kunnr + (m?.matnr || ''), rows: rows.map(([a, b, p]) => [a, b, -10 * p]), on: rows.length > 1 ? undefined : '20241126' }), NOW = '99991231';
  at('HI01', 64, top, null, [[c.start, '20260331', 3], ['20260401', NOW, 3.5]]); at('HI01', 64, X.regions[1], null, [['20250701', NOW, 4.5]]); at('HI02', 65, top, X.goods[3], [[c.start, NOW, 2]]);

  X.others = Array.from({ length: 14 }, () => dealer(r.pick(['Pump Spares', 'Agro Centre', 'Engineering Stores', 'Pipe House', 'Mill Suppliers', 'Irrigation Works', 'Boring Contractors']), { zterm: r.pick(['Z015', 'Z030']) }));
}

export function opening(sys, c) { const X = sys.edges.sales; openingStock(sys, c, [...X.goods.map((m, i) => ({ matnr: m.matnr, menge: [5200, 5200, 2600, 1300][i] })), ...X.pallets.map((m, i) => ({ matnr: m.matnr, menge: i ? 60 : 420 }))], 'Stock consumables'); }

/* ---- Returnable packaging. MB1B: 621 from our store to the stock at the customer, 622 the way back. MB1A: 623 the customer keeps or loses it, so it leaves our stock value, 624 takes that back.
   p: { bwart, kunnr, budat, bldat, xblnr, bktxt, kostl (623, 624), items: [{ matnr, werks, lgort, menge }] } */
const AT_CUSTOMER = { 621: [-1, 1], 622: [1, -1], 623: [0, -1], 624: [0, 1] };
const packaging = allowed => (ctx, p) => {
  const { db } = ctx, bwart = String(p.bwart).slice(0, 3), [home, there] = allowed.includes(bwart) ? AT_CUSTOMER[bwart] : ctx.error('M7', '873', `Movement type ${bwart} is not allowed`), budat = p.budat || ctx.date, bldat = p.bldat || budat;
  if (!p.items?.length) ctx.error('VL', '323', 'Select at least one item'); if (!db.count('KNA1', { KUNNR: p.kunnr || '' })) ctx.error('F2', '153', `Customer ${p.kunnr || ''} has not been created`);
  const werks = p.items[0].werks, k = db.one('T001K', { BWKEY: werks }) || ctx.error('M7', '892', `Plant ${werks} does not exist`), t = db.one('T001', { BUKRS: k.BUKRS }), kokrs = controllingArea(ctx, k.BUKRS), period = ctx.fiscal(k.BUKRS, budat), mjahr = budat.slice(0, 4); checkPeriod(ctx, k.BUKRS, budat); if (!home && !p.kostl) ctx.error('M7', '018', 'Enter Cost Center'); if (!home) costCentre(ctx, k.BUKRS, p.kostl, budat);
  const mblnr = ctx.number('MATBELEG', '02', { year: mjahr }), head = { VGART: 'WA', BUDAT: budat, CPUDT: ctx.date, CPUTM: ctx.time, USNAM: ctx.user, XBLNR: p.xblnr || '', TCODE2: ctx.tcode }, segs = [], fi = [], per = period.gjahr + period.monat;
  const seg = s => { const n = pad(segs.length + 1, 4), row = { MBLNR: mblnr, MJAHR: mjahr, ZEILE: n, LINE_ID: pad(n, 6), BWART: bwart, WERKS: werks, KUNNR: p.kunnr, BUKRS: k.BUKRS, GJAHR: period.gjahr, WAERS: t.WAERS, ...Object.fromEntries(Object.entries(head).map(([f, v]) => [f + '_MKPF', v])), ...s }; segs.push(row); return row; };
  // Quantity of one stock row, with the value of the month before when a new month begins
  const book = (table, key, f, old, all, dq, text, first) => { const x = db.one(table, key), n = r3((x?.[f] || 0) + dq); if (n < 0) ctx.error('M7', '021', `Deficit of ${text} ${-n} : ${key.MATNR} ${werks}`); if (!x) return db.insert(table, { ...key, ...first, [f]: n, LFGJA: period.gjahr, LFMON: period.monat, ERSDA: ctx.date }); const cur = x.LFGJA + x.LFMON; db.update(table, key, { [f]: n, ...(per > cur ? { LFGJA: period.gjahr, LFMON: period.monat, ...Object.fromEntries(all.map(([a, b]) => [b, x[a]])) } : per < cur ? { [old]: r3(x[old] + dq) } : {}) }); };
  for (const i of p.items) {
    const m = db.select('MARA', { MATNR: i.matnr || '' }, { fields: ['MEINS'] })[0] || ctx.error('M3', '305', `The material ${i.matnr || ''} does not exist or is not activated`), q = r3(i.menge); if (!(q > 0)) ctx.error('M7', '040', 'Enter a quantity'); if (i.werks !== werks) ctx.error('M7', '018', 'Enter one plant for all items');
    const base = { MATNR: i.matnr, MATBF: i.matnr, MENGE: q, MEINS: m.MEINS, ERFMG: q, ERFME: m.MEINS };
    book('MSKU', { MATNR: i.matnr, WERKS: werks, CHARG: '', SOBKZ: 'V', KUNNR: p.kunnr }, 'KULAB', 'KUVLA', [['KULAB', 'KUVLA'], ['KUINS', 'KUVIN'], ['KUEIN', 'KUVEI']], there * q, 'returnable packaging at the customer');
    if (home) {
      book('MARD', { MATNR: i.matnr, WERKS: werks, LGORT: i.lgort || ctx.error('M7', '039', 'Enter a storage location') }, 'LABST', 'VMLAB', [['LABST', 'VMLAB'], ['UMLME', 'VMUML'], ['INSME', 'VMINS'], ['EINME', 'VMEIN'], ['SPEME', 'VMSPE'], ['RETME', 'VMRET']], home * q, 'SL Unrestricted-use');
      const own = { ...base, LGORT: i.lgort }, his = { ...base, SOBKZ: 'V' }, [a, b] = home < 0 ? [own, his] : [his, own]; seg({ ...a, SHKZG: 'H', UMMAT: i.matnr, UMWRK: werks, UMLGO: b.LGORT || '', UMSOK: b.SOBKZ || '', MENGU: 'X' }); seg({ ...b, SHKZG: 'S', XAUTO: 'X', PARENT_ID: pad(segs.length, 6), LINE_DEPTH: '01', MENGU: 'X' });
    } else {
      const v = valuate(ctx, { matnr: i.matnr, bwkey: werks, dq: there * q, period }), key = { bwkey: werks, bklas: v.m.BKLAS }, s = seg({ ...base, SOBKZ: 'V', SHKZG: there < 0 ? 'H' : 'S', DMBTR: Math.abs(v.bsx), KOSTL: p.kostl, KOKRS: kokrs, PRCTR: v.prctr, LBKUM: v.m.LBKUM, SALK3: v.m.SALK3, VPRSV: v.m.VPRSV, WERTU: 'X', MENGU: 'X' }), more = { matnr: i.matnr, werks, menge: q, meins: m.MEINS, zuonr: budat, seg: s }, cost = account(ctx, t.KTOPL, 'GBB', { ...key, komok: 'VBR', shkzg: there < 0 ? 'S' : 'H' }); s.SAKTO = cost;
      fi.push({ ...line('BSX', account(ctx, t.KTOPL, 'BSX', key), v.bsx, v.bsx), ...more, prctr: v.prctr, BUSTW: 'WA01', VPRSV: v.m.VPRSV, ERFMG: q, ERFME: m.MEINS }, { ...line('GBB', cost, -v.bsx, -v.bsx), ...more, kostl: p.kostl });
    }
  }
  db.insert('MKPF', { MBLNR: mblnr, MJAHR: mjahr, VGART: 'WA', BLART: 'WA', BLDAT: bldat, BUDAT: budat, CPUDT: ctx.date, CPUTM: ctx.time, USNAM: ctx.user, TCODE: ctx.tcode.slice(0, 4), TCODE2: ctx.tcode, XBLNR: p.xblnr, BKTXT: p.bktxt });
  const lines = fi.filter(l => l.dmbtr); if (lines.length) { const d = post(ctx, { bukrs: k.BUKRS, blart: 'WA', bldat, budat, waers: t.WAERS, kursf: 1, xblnr: p.xblnr, bktxt: p.bktxt, awtyp: 'MKPF', awkey: mblnr + mjahr, glvor: 'RMWA', lines: lines.map(({ seg, ...l }) => l) }); lines.forEach((l, i) => { if (!l.seg.BELNR) Object.assign(l.seg, { BELNR: d.belnr, BUZEI: pad(i + 1, 3), GJAHR: d.gjahr }); }); }
  for (const s of segs) db.insert('MSEG', s); return { mblnr, mjahr };
};
export const handlers = { MB1B: packaging(['621', '622']), MB1A: packaging(['623', '624']) };

export function history(h) {
  closing(h); const { sys, c, last, rng: r, run, U } = h, X = sys.edges.sales, S = sale(h, r), span = daysBetween(c.start, last), [oil, paste, clip, tape] = X.goods, day = (a, b) => addDays(c.start, r.int(Math.round(span * a), Math.round(span * b)));
  // ---- Normal business of these customers
  for (const x of X.gifts) for (let d = addDays(c.start, r.int(8, 40)); d < addDays(last, -8); d = addDays(d, r.int(55, 95))) S.whole(d, x, [{ matnr: x.gift.matnr, menge: r.pick([12, 20, 25, 50, 60, 100, 120, 200]) }, ...(r.chance(.4) ? [{ matnr: clip.matnr, menge: r.int(5, 30) }] : [])]); // small orders get nothing free
  for (const x of X.shops) for (let d = addDays(c.start, r.int(8, 60)); d < addDays(last, -8); d = addDays(d, r.int(70, 130))) S.whole(d, x, r.shuffle(X.goods).slice(0, r.int(1, 3)).map(m => ({ matnr: m.matnr, menge: r.int(6, 40) })));

  // ---- Pallets go out with the goods and come back weeks later. Some customers send only a part back, some never do, and now and then one is charged to the freight costs.
  const [wood, steel] = X.pallets, kostl = sys.master.costCentres.find(k => k.bukrs !== '2000' && /store|despatch|dispatch|logist/i.test(k.text || k.name || Object.values(k).join(' ')))?.kostl, slow = X.others.slice(0, r.int(7, 9)), good = X.others.slice(-4);
  const move = (e, x, tcode, bwart, m, n, xblnr) => run(e, tcode, S.clerk(x), { bwart, kunnr: x.kunnr, budat: e.date, bldat: e.date, xblnr, ...(tcode === 'MB1A' && { kostl }), bktxt: tcode === 'MB1A' ? r.pick(['Broken at customer', 'Lost at customer']) : '', items: [{ matnr: m.matnr, werks: '1010', lgort: '0002', menge: n }] });
  const withPallets = (date, x, back) => S.order(date, x, [{ matnr: r.pick([oil, paste, clip]).matnr, menge: r.int(20, 80) }], {}, (e, o) => S.ship(e, o, r.int(2, 6), (f, o) => {
    const m = r.chance(.8) ? wood : steel, n = m === wood ? r.int(3, 9) : r.int(1, 2); S.bill(f, o, (g, o) => S.pay(g, o, r.int(20, 40))); h.q.push(f.date, plus(f.time, r.int(600, 3000)), g => { if (!move(g, x, 'MB1B', '621', m, n, o.vl).ok) return; back?.(g, m, n, o.vl); });
  }));
  for (const x of slow) { const first = day(.05, .66); withPallets(first, x, r.chance(.5) ? (e, m, n, vl) => n > 2 && S.at(addDays(e.date, r.int(20, 45)), clock(r, 13, 16), f => move(f, x, 'MB1B', '622', m, r.int(1, n - 1), vl)) : null); if (r.chance(.5)) withPallets(addDays(first, r.int(20, 60)), x); }
  for (const x of good) for (let i = 0; i < 3; i++) withPallets(day(.05 + i * .25, .25 + i * .25), x, (e, m, n, vl) => { const lost = n > 3 && r.chance(.35) ? 1 : 0; S.at(addDays(e.date, r.int(18, 60)), clock(r, 13, 16), f => { if (move(f, x, 'MB1B', '622', m, n - lost, vl).ok && lost) S.at(addDays(f.date, r.int(5, 30)), clock(r, 13, 16), g => move(g, x, 'MB1A', '623', m, lost, vl)); }); });
  withPallets(addDays(last, -r.int(45, 80)), good[0]); // these are only on their way back

  // ---- Orders that are changed when the goods have left already
  const item = (n = 1) => r.shuffle([clip, tape, paste]).slice(0, n).map(m => ({ matnr: m.matnr, menge: r.int(10, 60) })), who = i => X.others[(i + 3) % X.others.length], one = (e, o, set, more) => run(e, 'VA02', S.rep(o.x), { vbeln: o.vbeln, confirm: true, ...(set && { items: [{ posnr: '000010', ...set }] }), ...more }), cost = o => r2(sys.db.select('VBAP', { VBELN: o.vbeln, POSNR: '000010' }, { fields: ['NETPR'] })[0].NETPR), soon = (e, a, b, fn) => h.q.push(e.date, plus(e.time, r.int(a, b)), fn);
  for (let i = r.int(2, 3); i > 0; i--) S.order(day(.05, .9), who(i), item(r.int(1, 2)), {}, (e, o) => S.ship(e, o, r.int(2, 5), (f, o) => soon(f, 900, 4000, g => { one(g, o, { netpr: r2(cost(o) * r.int(88, 97) / 100) }); S.bill(g, o, (k, o) => S.pay(k, o, r.int(20, 45))); }))); // a better price, agreed when the lorry was on the road
  for (let i = r.int(1, 2); i > 0; i--) S.order(day(.05, .85), who(i + 3), item(), {}, (e, o) => S.ship(e, o, r.int(2, 5), (f, o) => { S.bill(f, o, (k, o) => S.pay(k, o, r.int(20, 45))); S.at(addDays(f.date, r.int(1, 6)), clock(r, 10, 14), g => { const was = o.items[0].menge; if (one(g, o, { menge: was + r.int(5, 20) }).ok) S.ship(g, o, r.int(2, 5), (k, o) => S.bill(k, o, (n, o) => S.pay(n, o, r.int(20, 45)))); }); })); // more is wanted, and the finished order is opened again
  for (let i = r.int(2, 3); i > 0; i--) S.order(day(.05, .9), who(i + 1), item(), {}, (e, o) => S.ship(e, o, 6, (f, o) => S.bill(f, o, (k, o) => { S.pay(k, o, r.int(20, 45)); if (i > 1) S.at(addDays(k.date, r.int(1, 9)), clock(r, 10, 14), g => one(g, o, null, { bstnk: `PO ${r.int(1000, 9999)} rev` })); })) || (i === 1 && soon(e, 900, 5000, f => one(f, o, { netpr: r2(cost(o) * .95) })))); // in time, or only the customer's order number

  // ---- Invoices that are cancelled when the customer has paid already
  const cancel = (e, o, d, then) => S.at(addDays(e.date, d), clock(r, 11, 12), f => { const y = sys.db.select('BSAD', { BUKRS: '1000', KUNNR: o.x.kunnr, BELNR: o.vf }, { limit: 1 })[0]; if (y && !run(f, 'FBRA', S.cashier(o.x), { bukrs: '1000', augbl: y.AUGBL, gjahr: y.AUGGJ }).ok) return; soon(f, 600, 1800, g => { const old = o.vf, s = run(g, 'VF11', S.biller(o.x), { vbeln: old }); if (!s.ok) return; soon(g, 600, 1200, k => { one(k, o, ...(r.chance(.25) ? [{ netpr: r2(cost(o) * r.int(90, 96) / 100) }] : [null, { bstnk: `PO ${r.int(1000, 9999)}` }])); S.bill(k, o, (n, o) => then?.(n, o, old)); }); }); });
  const paidFirst = (i, a, b, then) => S.order(day(a, b), who(i + 2), item(), {}, (e, o) => S.ship(e, o, r.int(2, 5), (f, o) => S.bill(f, o, (g, o) => S.pay(g, o, r.int(12, 30), (k, o) => cancel(k, o, r.int(4, 25), then)))));
  for (let i = r.int(7, 9); i > 0; i--) paidFirst(i, .05, .85); // the money stays on the account and nobody puts it against the new invoice
  for (let i = r.int(2, 3); i > 0; i--) paidFirst(i + 2, .05, .75, (e, o, old) => S.at(addDays(e.date, r.int(1, 5)), clock(r, 13, 16), f => { // put against the new invoice, the rest is paid back or stays as a credit with a reference to it
    const inv = S.open(o.x.kunnr, o.vf), pay = sys.db.select('BSID', { BUKRS: '1000', KUNNR: o.x.kunnr, BLART: 'DZ', SHKZG: 'H', ZUONR: old }, { limit: 1 })[0]; if (inv && pay) run(f, 'F-32', S.cashier(o.x), { bukrs: '1000', kunnr: o.x.kunnr, budat: f.date, items: [inv, pay].map(x => ({ belnr: x.BELNR, gjahr: x.GJAHR, buzei: x.BUZEI })), residual: true });
  }));
  for (let i = r.int(1, 2); i > 0; i--) S.order(day(.05, .85), who(i), item(), {}, (e, o) => S.ship(e, o, r.int(2, 5), (f, o) => S.bill(f, o, (g, o) => cancel(g, o, r.int(2, 8), (k, o) => S.pay(k, o, r.int(20, 40)))))); // cancelled before any money came
}

export function derive(sys, c) {
  const { db } = sys, q = (s, ...a) => db.query(s, ...a), M = db.mandt, r = sys.rng.fork('edges/07/key'), few = (l, n) => r.shuffle(l).slice(0, n), add = (kind, key, objects, fact, expected, note, sub = 'transactions') => sys.truth.push({ kind, sub, key, objects, fact, expected, note });
  // Quantity or price of an order item changed later than the first goods issue for it that still counts
  const left = q(`SELECT l."VGBEL" v, l."VGPOS" p, MIN(m."CPUDT"||m."CPUTM") t FROM "LIPS" l JOIN "LIKP" h ON h."MANDT"=l."MANDT" AND h."VBELN"=l."VBELN" AND h."VBTYP"='J' JOIN "VBUP" u ON u."MANDT"=l."MANDT" AND u."VBELN"=l."VBELN" AND u."POSNR"=l."POSNR" AND u."WBSTA"='C' JOIN "MSEG" s ON s."MANDT"=l."MANDT" AND s."MATNR"=l."MATNR" AND s."WERKS"=l."WERKS" AND s."VBELN_IM"=l."VBELN" AND s."VBELP_IM"=l."POSNR" AND s."BWART"='601' JOIN "MKPF" m ON m."MANDT"=s."MANDT" AND m."MBLNR"=s."MBLNR" AND m."MJAHR"=s."MJAHR" WHERE l."MANDT"=? AND l."VGBEL" IN (SELECT "OBJECTID" FROM "CDPOS" WHERE "MANDANT"=? AND "OBJECTCLAS"='VERKBELEG') GROUP BY 1,2`, M, M), gone = new Map(left.map(x => [x.v + '/' + x.p, x.t]));
  const seen = new Map(), changes = q(`SELECT p."OBJECTID" v, substr(p."TABKEY",14,6) i, p."TABNAME" t, p."FNAME" f, p."VALUE_OLD" a, p."VALUE_NEW" b, h."UDATE"||h."UTIME" w, h."USERNAME" u FROM "CDPOS" p JOIN "CDHDR" h ON h."MANDANT"=p."MANDANT" AND h."OBJECTCLAS"=p."OBJECTCLAS" AND h."OBJECTID"=p."OBJECTID" AND h."CHANGENR"=p."CHANGENR" WHERE p."MANDANT"=? AND p."OBJECTCLAS"='VERKBELEG' AND p."CHNGIND"='U' ORDER BY 7,1,2`, M);
  for (const x of changes) if (x.t === 'VBAP' && ['KWMENG', 'NETPR'].includes(x.f)) { const k = x.v + '/' + x.i, t = gone.get(k); if (!t) continue; if (!seen.has(k)) seen.set(k, { late: [], early: [] }); seen.get(k)[x.w > t ? 'late' : 'early'].push(x); }
  const early = []; for (const [k, s] of seen) if (s.late.length) add('ORDER_CHANGED_AFTER_GI', k, [k.slice(0, 10)], s.late.map(x => `${x.f === 'NETPR' ? 'price' : 'quantity'} ${x.a.trim()} to ${x.b.trim()} on ${x.w.slice(0, 8)} by ${x.u}`).join(', ') + `. The goods had left on ${gone.get(k).slice(0, 8)}`, 'ask who agreed to it', 'CDPOS VBAP, MKPF-CPUDT'); else early.push(k);
  for (const k of few(early, 4)) add('ORDER_CHANGED_AFTER_GI_DECOY', k, [k.slice(0, 10)], 'Changed before the goods left', 'nothing', 'CDPOS VBAP'); const at = new Map(left.map(x => [x.v, x.t]));
  for (const x of few([...new Map(changes.filter(x => x.t === 'VBAK' && x.f === 'BSTNK' && at.get(x.v) < x.w).map(x => [x.v, x])).values()], 4)) add('ORDER_CHANGED_AFTER_GI_DECOY', x.v + '/000010', [x.v], "Only the customer's order number was changed after the goods had left", 'nothing', 'CDPOS VBAK-BSTNK');
  // The payment of an invoice that was cancelled afterwards is still open on the account
  const stopped = new Map(q(`SELECT o."VBELN" v, s."VBELN" s, s."FKDAT" d, o."KUNRG" k, o."BUKRS" b FROM "VBRK" s JOIN "VBRK" o ON o."MANDT"=s."MANDT" AND o."VBELN"=s."SFAKN" WHERE s."MANDT"=? AND s."SFAKN"<>'' AND s."VBTYP"='N' ORDER BY 1`, M).map(x => [x.v, x])), money = t => q(`SELECT "BUKRS" b,"KUNNR" k,"BELNR" n,"GJAHR" j,"ZUONR" z,"REBZG" g,"BUDAT" d,"WRBTR" w FROM "${t}" WHERE "MANDT"=? AND "BLART"='DZ' AND "SHKZG"='H'`, M), hit = new Set();
  for (const p of money('BSID')) { const x = stopped.get(p.g) || stopped.get(p.z); if (x && p.k === x.k && p.d <= x.d && !hit.has(x.v)) { hit.add(x.v); add('BILL_CANCELLED_PAID', x.v, [x.v, x.s, `${p.b}/${p.n}/${p.j}`, x.k], `Paid on ${p.d}, cancelled on ${x.d} by ${x.s}. The payment of ${p.w} still stands open on the account`, 'put the payment against the new invoice or pay it back', 'VBRK-FKSTO, BSID'); } }
  const used = new Set(money('BSAD').map(p => p.z)); for (const x of few([...stopped.values()].filter(x => !hit.has(x.v) && used.has(x.v)), 3)) add('BILL_CANCELLED_PAID_DECOY', x.v, [x.v, x.s], 'Paid before it was cancelled, and the payment was put against the next invoice', 'nothing', 'BSAD'); for (const x of few([...stopped.values()].filter(x => !hit.has(x.v) && !used.has(x.v)), 3)) add('BILL_CANCELLED_PAID_DECOY', x.v, [x.v, x.s], 'Cancelled before any payment came', 'nothing', 'VBRK-FKSTO');
  // Returnable packaging that nobody has asked back for half a year
  const until = addDays(sys.now && sys.now > c.start ? sys.now : c.end, -180); for (const x of q(`SELECT k."MATNR" m, k."WERKS" w, k."KUNNR" k, k."KULAB" q, (SELECT MAX(s."BUDAT_MKPF") FROM "MSEG" s WHERE s."MANDT"=k."MANDT" AND s."MATNR"=k."MATNR" AND s."WERKS"=k."WERKS" AND s."SOBKZ"='V' AND s."KUNNR"=k."KUNNR") d FROM "MSKU" k WHERE k."MANDT"=? AND k."SOBKZ"='V' ORDER BY 1,3`, M)) { const key = `${x.m}/${x.w}/${x.k}`; if (x.q > 0 && x.d <= until) add('PACKAGING_NOT_RETURNED', key, [x.m, x.k], `${x.q} pieces at the customer, last movement on ${x.d}`, 'ask for them or charge them', 'MSKU-KULAB'); else add('PACKAGING_NOT_RETURNED_DECOY', key, [x.m, x.k], x.q > 0 ? `${x.q} pieces, but the last ones only left on ${x.d}` : 'All of them came back or were charged', 'nothing', 'MSKU-KULAB'); }
}

const count = (db, s) => db.query(s)[0].n;
export default {
  customizing, master, opening, handlers, history, derive,
  verify(sys, c, assert) {
    const { db } = sys, q = s => db.query(s), whole = q('SELECT MAX(CPUDT) n FROM BKPF')[0].n > '20251231'; // a short build has not all of it
    assert.deepEqual(q(`SELECT p.VBELN,p.POSNR FROM VBAP p WHERE p.PSTYV='TANN' AND (p.NETWR<>0 OR p.WAVWR<=0 OR NOT EXISTS (SELECT 1 FROM VBAP o WHERE o.MANDT=p.MANDT AND o.VBELN=p.VBELN AND o.POSNR=p.UEPOS AND o.NETWR>0))`), [], 'free goods cost us something, cost the customer nothing and belong to a paid item');
    assert.deepEqual(q(`SELECT b.VBELN,b.POSNR FROM VBRP b WHERE b.PSTYV='TANN' AND (b.NETWR<>0 OR b.MWSBP<>0 OR b.WAVWR<=0)`), [], 'free goods are on the invoice with nothing to pay'); assert.ok(!whole || count(db, `SELECT COUNT(*) n FROM VBRP WHERE PSTYV='TANN'`) > 3, 'free goods reach the invoice');
    assert.deepEqual(q(`SELECT x.KUNNR FROM MSKU x WHERE x.SOBKZ='V' AND ABS(x.KULAB-(SELECT SUM(CASE s.SHKZG WHEN 'S' THEN s.MENGE ELSE -s.MENGE END) FROM MSEG s WHERE s.MATNR=x.MATNR AND s.WERKS=x.WERKS AND s.KUNNR=x.KUNNR AND s.SOBKZ='V'))>0.001`), [], 'the stock at the customers is what the movements say');
    assert.deepEqual(q(`SELECT b.MATNR FROM MBEW b JOIN MARA a ON a.MATNR=b.MATNR WHERE a.MTART='LEIH' AND ABS(b.LBKUM-(SELECT SUM(LABST) FROM MARD d WHERE d.MATNR=b.MATNR AND d.WERKS=b.BWKEY)-COALESCE((SELECT SUM(KULAB) FROM MSKU k WHERE k.MATNR=b.MATNR AND k.WERKS=b.BWKEY),0))>0.001`), [], 'valuated stock is our store and the customers together');
    assert.ok(!whole || count(db, `SELECT COUNT(DISTINCT KNUMH) n FROM KONV WHERE KSCHL='HI01'`) >= 2, 'the nearest node decides'); assert.equal(count(db, `SELECT COUNT(*) n FROM VBAK k WHERE EXISTS (SELECT 1 FROM KNVH h JOIN KNA1 n ON n.KUNNR=h.HKUNNR AND n.KTOKD='0012' WHERE h.KUNNR=k.KUNNR) AND k.AUART='TA' AND NOT EXISTS (SELECT 1 FROM VBPA p WHERE p.MANDT=k.MANDT AND p.VBELN=k.VBELN AND p.PARVW='1B')`), 0, 'orders of the shops carry their hierarchy');
  },
  needs: ['sales'],
  moreTcodes: { Z_SD_SHIPPING: 'MB1A MB1B', Z_FI_AR_RECEIPTS: 'FBRA' },
  tables: 'KONDN KONDNS KNVH THIT THITT A064 A065 MSKU TPAR TPART TPAER T681 T681T T682 T682I T682T T682Z T683 T683S T683U T685 T685T T134 T134T T258I'.split(' ').concat(dictionary.KOTN010 ? ['KOTN010'] : []),
  covers: {
    build: {
      'Free goods': db => count(db, "SELECT COUNT(*) n FROM VBAP p WHERE p.PSTYV='TANN' AND p.UEPOS>'000000'"),
      'Customer hierarchy pricing': db => count(db, "SELECT COUNT(*) n FROM KONV WHERE KSCHL IN ('HI01','HI02') AND KWERT<0"),
      'Pallets left with customers': db => count(db, "SELECT COUNT(*) n FROM MSKU WHERE SOBKZ='V' AND KULAB>0"),
    },
    edges: { 'Order changed after delivery': ['ORDER_CHANGED_AFTER_GI'], 'Bill cancelled after payment': ['BILL_CANCELLED_PAID'] },
  },
};
