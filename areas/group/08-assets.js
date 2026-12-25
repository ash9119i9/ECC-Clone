// Fixed assets of the new plants: land and buildings, the machines (each one behind its equipment), vehicles, furniture, computers, and projects that are being built.
// The old ones are taken over together with those of the normal plants (areas/controlling/opening.js asks for G.oldAssets), so the numbers rise with the day, the ledger agrees and the monthly depreciation, the year change and the year end cover them by themselves.
// In the two years the asset accountant buys, scraps, sells, moves and counts them here. G.assets: [{ anln1, anln2, k class, txt50, value, aktiv, ivdat, at: { kostl, werks, stort, raumn }, equnr, dead }]
import { addDays, daysBetween, pad, sum } from '../../core/util.js';
import { homeTax } from '../../modules/fi-gst.js';
import { ACC } from '../../setup/company.js';
import { CLASS, invent } from '../controlling/data.js';
import { creator } from '../sales/late.js';
import { acc } from '../kit.js';
import { workday } from './places.js';
import { staff } from './who.js';
const TAKEOVER = '20240331', END = '99991231', later = (a, b) => a > b ? a : b, split = s => s.split(' ');
/* What a plant has besides its machines: class | names (T becomes a type, # a number) | low | high | makers | pieces at weight 1 in a factory, distribution centre, service plant | cost centres (fields of p.kostl) */
const THINGS = `2000|Jig and fixture set T;Pallet racking bay #;Test instrument set T;Welding set T;Tool trolley set #|45000|900000|Karkhana Tools;Bhaarvahak;Mapan Instruments|5 6 4|tools store quality repair
3000|Office workstations set of #;Conference table;Steel cupboards set of #;Executive chairs set of #;Reception furniture;Canteen tables and benches|22000|380000|Asanika;Lohkar|7 6 5|office office planning sales quality dispatch
3100|Delivery van T;Passenger car T;Utility vehicle T|480000|2300000|Gatiman;Suvega|3 4 5|dispatch office sales field
3200|Laptop T;Laptop T;Desktop computer T;Desktop computer T;Colour printer T;Network switch 24 port T;Server T;UPS 10 kVA T;Barcode printer T|38000|420000|Sanganak;Penta;Nexora|15 14 11|office office planning sales store quality dispatch maint
3300|Air conditioner 2 T;Photocopier T;Projector T;Biometric attendance system T;CCTV recorder T;Water purifier T|26000|310000|Himsagar;Nexora|5 5 4|office office sales planning store
6000|CAD licence T;Nesting software T;Design analysis software T|120000|1400000|Meghsutra;Formline|1 0 0|planning office`.split('\n').map(l => { const [k, names, lo, hi, makers, n, at] = l.split('|'); return { k: +k, names: names.split(';'), lo: +lo, hi: +hi, makers: makers.split(';'), kostl: [''], n: split(n).map(Number), at: split(at) }; });
// text | value at weight 1 in million: low, high | cost centre
const BUILDINGS = { factory: ['Factory building|22|34|make0', 'Assembly and paint hall|11|18|make1', 'Stores and dispatch shed|5|9|store', 'Office building|4|8|office', 'Compound wall and roads|1.8|4|office', 'Substation building|0.9|2.2|utility'], dc: ['Warehouse building|14|26|store', 'Loading dock and yard|2|5|dispatch'], service: ['Workshop building|9|16|repair', 'Office and training room|2|4|office'] };
const STANDS = { make0: 'BAY-1', make1: 'BAY-2', make2: 'BAY-3', tools: 'TOOLROOM', utility: 'UTILITY', quality: 'LAB', store: 'STORES' }, KIND = { factory: 0, dc: 1, service: 2 }, WORKS = ['Solar roof', 'Effluent plant', 'Paint line extension', 'Stores mezzanine', 'Fire hydrant ring', 'Parking shed', 'Rain water tank', 'Compressor house', 'Dust collector'];
const costOf = (p, f) => /^make/.test(f) ? p.kostl.make[+f[4]] || p.kostl.make[0] || p.kostl.store : p.kostl[f] || p.kostl.office, fieldOf = (p, kostl) => { const i = p.kostl.make.indexOf(kostl); return i >= 0 ? 'make' + i : Object.keys(p.kostl).find(f => p.kostl[f] === kostl) || 'office'; };

// Where it stands: place in the plant for what is in the works, a room for what is in the offices
function place(sys, r, p, f, kostl = costOf(p, f)) {
  const all = (sys.group.stands ??= Map.groupBy(sys.db.select('T499S', {}, { order: 'WERKS, STAND' }), x => x.WERKS)).get(p.werks)?.map(x => x.STAND) || [], stort = all.includes(STANDS[f]) ? STANDS[f] : all.length === 1 && /store|dispatch/.test(f) ? all[0] : '';
  return { kostl, werks: p.werks, stort, raumn: !stort && /office|planning|sales|quality/.test(f) ? `${r.pick(['A', 'B', 'G'])}${r.int(1, 24)}` : '' };
}
// One thing from the list, with its place, and its driver or user
function thing(sys, r, p, t, date) {
  const x = invent(r, t.k, '1000', t), at = place(sys, r, p, r.pick(t.at)); if (t.k === 3100) at.kfzkz = `${p.branch.slice(0, 2)} ${pad(r.int(1, 40), 2)} ${r.pick(['AB', 'C', 'BD', 'FK', 'GR', 'TA'])} ${r.int(1001, 9899)}`;
  if (/^Laptop/.test(x.txt50) && r.chance(0.7)) { const l = (sys.group.employees || []).filter(m => m.werks === p.werks && /^S/.test(m.persk) && m.hire <= later(date, '20241130') && !m.left); if (l.length) at.pernr = r.pick(l).pernr; }
  return { bukrs: '1000', ...x, kostl: at.kostl, at, aktiv: date };
}
const label = (G, p) => `${p.werks}/${pad((G.label ??= new Map()).set(p.werks, (G.label.get(p.werks) || 1000) + 1).get(p.werks), 4)}`;

// Everything that was bought before December 2024
function list(sys, c) {
  const { db } = sys, G = sys.group, r = sys.rng.fork('group/08/old'), all = G.assets = [], add = x => { all.push(x); return x; }, share = G.plants.length / 16, few = n => Math.max(1, Math.round(n * share));
  const day = (p, k) => { const end = r.chance(0.12) ? '20241115' : '20240228', span = Math.max(30, daysBetween(p.since, end)), d = addDays(p.since, r.chance(k === 3200 ? 0.25 : 0.5) ? r.int(-30, Math.min(160, span)) : r.int(0, span)); return d > TAKEOVER ? workday(d) : d; };
  const machine = new Map(db.query(`SELECT e."EQUNR" k,e."ANSDT" d,e."ANSWT" v,e."HERST" h,e."SERGE" s,e."TYPBZ" t,e."INVNR" i,l."KOSTL" c FROM "EQUI" e JOIN "EQUZ" z ON z."MANDT"=e."MANDT" AND z."EQUNR"=e."EQUNR" AND z."DATBI"='99991231' JOIN "ILOA" l ON l."MANDT"=z."MANDT" AND l."ILOAN"=z."ILOAN" WHERE e."MANDT"=?`, db.mandt).map(x => [x.k, x]));
  for (const p of G.plants) {
    const w = p.weight, fixed = (k, txt50, value, f, aktiv) => { const at = { ...place(sys, r, p, f), raumn: '' }; return add({ bukrs: '1000', k, anlkl: CLASS[k].anlkl, txt50, typbz: '', herst: '', sernr: '', value: Math.round(value / 10000) * 10000, kostl: at.kostl, at, aktiv, invnr: '' }); };
    if (p.kind === 'factory' ? r.chance(0.7) : r.chance(0.3)) fixed(1000, `Land ${p.town}`, r.int(60, 260) * 1e5 * w, 'office', addDays(p.since, -r.int(300, 700)));
    for (const [text, lo, hi, f] of BUILDINGS[p.kind].map(b => b.split('|'))) if (p.kind === 'factory' || r.chance(0.6)) fixed(1100, `${text} ${p.town}`, (+lo + (hi - lo) * r.next()) * 1e6 * w, f, addDays(p.since, -r.int(5, 60)));
    for (const eq of G.equipment.filter(x => x.werks === p.werks)) {
      if (r.chance(0.05)) continue; const m = machine.get(eq.equnr), kostl = m.c || p.kostl.maint, at = place(sys, r, p, fieldOf(p, kostl), kostl), x = add({ bukrs: '1000', k: 2000, anlkl: CLASS[2000].anlkl, txt50: eq.text, typbz: m.t, herst: m.h, sernr: m.s, value: m.v, kostl, at, aktiv: m.d, invnr: m.i, equnr: eq.equnr, eq: eq.equnr });
      if (r.chance(0.04)) delete x.equnr; // the machine is there, but nobody entered the asset in its record
      if (x.value > 1e6 && r.chance(0.08)) { const d = addDays(x.aktiv, r.int(300, 1500)); if (d < '20240301') add({ ...x, main: x, aktiv: d, txt50: r.pick(['Control upgrade', 'Tool changer', 'Coolant unit', 'Safety enclosure', 'Drive replacement']), value: Math.round(x.value * (0.04 + r.next() * 0.1) / 100) * 100, sernr: '', typbz: '', invnr: '', equnr: undefined }); x.parts = true; }
    }
    for (const t of THINGS) for (let n = Math.round(t.n[KIND[p.kind]] * w * (0.85 + r.next() * 0.3)); n > 0; n--) { const x = add(thing(sys, r, p, t, day(p, t.k))); x.invnr = t.k === 6000 ? '' : label(G, p); }
  }
  // Counted in the first months of a year. What is new was not counted yet
  for (const a of all) { const y = ['2022', '2023', '2024'].filter(y => `${y}0101` > a.aktiv); a.ivdat = a.main || [1000, 1100, 4000, 6000].includes(a.k) || a.aktiv > '20230701' ? '' : `${r.pick(y)}0${r.int(1, 2)}${pad(r.int(3, 26), 2)}`; }
  // The usual slips, as in the normal plants: not seen for years, entered twice, in a wrong class, moved without telling the accountant, projects that stand still
  const free = f => r.shuffle(all.filter(a => !a.odd && !a.main && !a.parts && a.aktiv < '20240301' && f(a)));
  for (const a of free(a => [3200, 3300].includes(a.k) && a.aktiv < `${2020 - CLASS[a.k].terms['01'][0] + 3}0401`).slice(0, few(5))) { a.odd = 'lost'; const y = later(`${+a.aktiv.slice(0, 4) + 1}`, r.pick(['2019', '2020', '2021'])); a.ivdat = `${y > '2021' ? '2021' : y}0${r.int(1, 2)}${pad(r.int(3, 26), 2)}`; }
  for (const a of free(a => a.eq && a.aktiv > '20170401' && a.value < 9e5).slice(0, few(3))) { a.odd = 'twin'; add({ ...a, equnr: undefined, eq: undefined, late: r.int(12, 50), invnr: label(G, G.plants.find(p => p.werks === a.at.werks)) }); }
  for (const a of free(a => /^(Laptop|Desktop)/.test(a.txt50) && a.aktiv > '20190401').slice(0, few(2))) Object.assign(a, { odd: 'class', wrong: 3200, k: 3000, anlkl: CLASS[3000].anlkl });
  if (G.plants.length > 1) for (const a of free(a => !a.eq && [2000, 3200, 3300].includes(a.k) && !a.at.pernr).slice(0, few(3))) { const q = r.pick(G.plants.filter(p => p.werks !== a.at.werks)); a.odd = 'place'; a.at = { ...place(sys, r, q, 'store'), kostl: a.kostl }; }
  const works = r.shuffle(WORKS); for (let i = 0, n = few(3), m = few(2); i < n + m; i++) { const p = r.pick(G.plants.filter(p => p.kind === 'factory')), at = place(sys, r, p, 'maint'); add({ bukrs: '1000', k: 4000, anlkl: CLASS[4000].anlkl, txt50: `${works[i]} ${p.town}`, typbz: '', herst: '', sernr: '', value: r.int(20, 260) * 10000, kostl: at.kostl, at, aktiv: later(p.since, i < n ? `${r.int(2021, 2022)}${pad(r.int(5, 12), 2)}${pad(r.int(3, 26), 2)}` : `20240${r.int(1, 2)}${pad(r.int(3, 26), 2)}`), invnr: '', odd: i < n ? 'still' : 'building' }); }
  for (const a of all) { a.on = addDays(a.aktiv, a.late || r.int(0, 12)); if (a.on > TAKEOVER && a.aktiv <= TAKEOVER) a.on = TAKEOVER; a.by = creator(c, r, a.on, a.on < '20180401' ? 'ap' : a.on < '20210401' ? 'accountant' : 'assetacc'); }
  return all;
}
function master(sys, c) { sys.group.oldAssets = () => list(sys, c); }

// After the take-over: the equipment gets the number of its asset, and the wrong class goes to the list of known cases
function opening(sys) {
  const { db } = sys, G = sys.group, notes = sys.master.controlling?.notes; for (const a of G.assets || []) { if (a.equnr) link(db, a); if (a.wrong) notes.wrong.push({ bukrs: '1000', anln1: a.anln1, anln2: a.anln2, wrong: a.wrong }); }
}
function link(db, a) { const z = db.one('EQUZ', { EQUNR: a.equnr, DATBI: END }); db.update('ILOA', { ILOAN: z.ILOAN }, { ANLNR: a.anln1, ANLUN: a.anln2 }); db.update('EQUI', { EQUNR: a.equnr }, { INVNR: a.invnr, ANSDT: a.aktiv, BAUJJ: a.aktiv.slice(0, 4) }); }

function history(h) {
  const { sys, c, q, last, U, run, off, clock, plan, posted, rng, group: G } = h, { db } = sys, man = U.by?.assetacc?.[0], vendors = sys.master.controlling?.vendors; if (!G.assets?.length || !man || !vendors) return;
  const r = rng.fork('work'), who = staff({ ...h, rng: r }), P = new Map(G.plants.map(p => [p.werks, p])), W = sum(G.plants, p => p.weight), some = () => r.weighted(G.plants.map(p => [p, p.weight])), months = []; for (let d = c.start.slice(0, 6) + '01'; d <= last; d = addDays(d.slice(0, 6) + '28', 5).slice(0, 6) + '01') months.push(d);
  const often = (n, fn) => { for (const d of months) for (let i = Math.floor(n * W) + (r.chance(n * W % 1) ? 1 : 0); i > 0; i--) plan(d < c.start ? c.start : d, r.int(1, 26), fn); }, id = a => ({ bukrs: '1000', anln1: a.anln1, anln2: a.anln2 }), nameOf = a => a.anln1.replace(/^0+/, '');
  const value = a => { const v = db.select('ANLC', { BUKRS: '1000', ANLN1: a.anln1, ANLN2: a.anln2, AFABE: '01' }, { order: 'GJAHR' }).at(-1); return v ? { cost: v.KANSW + v.ANSWL, book: Math.max(0, v.KANSW + v.ANSWL + v.KNAFA + v.NAFAP) } : { cost: 0, book: 0 }; };
  const record = (e, x) => { const a = run(e, 'AS01', man, { ...x, ...x.at, kostl: x.at.kostl }); if (!a.ok) return null; const y = { ...x, ...a.result, ivdat: '' }; G.assets.push(y); return y; };
  const SELLER = { 1100: ['civil'], 2000: ['machine', 'plant'], 3000: ['furniture'], 3100: ['auto'], 3200: ['computer'], 3300: ['computer'], 4000: ['civil', 'plant'], 6000: ['cloud'] };
  // The bill of the supplier. The plant that gets the asset has its own GST number, so the tax follows its state
  const pay = (e, a, wrbtr = a.value) => { const v = vendors[r.pick(SELLER[a.k])], budat = posted(e), x = run(e, 'F-90', man, { bukrs: '1000', lifnr: v.lifnr, werks: a.at.werks, bldat: addDays(budat, -r.int(0, 8)), budat, xblnr: (r.fork(v.lifnr).pick(['INV/', 'GST', 'TX-', 'A']) + e.date.slice(2, 4) + '-' + pad(r.int(1, 99999), 5)).slice(0, 16), mwskz: homeTax(db, v.lifnr, a.at.werks), text: a.txt50.slice(0, 25), items: [{ anln1: a.anln1, anln2: a.anln2, wrbtr }] }); if (x.ok && a.k !== 4000) a.aktiv = budat; return x.ok; };

  // ---------- Bought for the offices, stores and workshops
  often(0.32, e => { const p = some(), t = r.weighted(THINGS.filter(t => t.n[KIND[p.kind]]).map(t => [t, { 2000: 3, 3000: 4, 3100: 1.5, 3200: 8, 3300: 3, 6000: 0.6 }[t.k]])), a = record(e, { ...thing(sys, r, p, t, e.date), invnr: t.k === 6000 ? '' : label(G, p) }); if (a) plan(e, r.int(0, 7), f => pay(f, a)); });

  // ---------- Scrapped or sold
  const leave = (e, a, sold) => {
    const budat = posted(e), { book } = value(a); if (!sold) { const x = run(e, 'ABAVN', man, { ...id(a), budat, text: `${r.pick(['Scrapped', 'Beyond repair', 'Worn out', 'Damaged'])} ${nameOf(a)}` }); return a.dead = x.ok; }
    const revenue = Math.max(500, Math.round(Math.max(book * (0.5 + r.next() * 0.7), a.value * 0.03) / 100) * 100); a.dead = run(e, 'ABAON', man, { ...id(a), budat, revenue, text: `Sold ${nameOf(a)}` }).ok;
    if (a.dead) plan(e, r.int(0, 12), f => run(f, 'FB50', U.accountant, { bukrs: '1000', budat: f.date, text: `Sale of asset ${nameOf(a)}`, items: [{ hkont: acc(825000), shkzg: 'H', wrbtr: revenue }, { hkont: ACC.bank, shkzg: 'S', wrbtr: revenue }] })); return a.dead;
  }, whole = a => !a.dead && !a.odd && !a.main && !a.parts && a.anln2 === '0000';
  often(0.11, e => { const p = some(), l = G.assets.filter(a => whole(a) && !a.eq && a.at.werks === p.werks && [2000, 3000, 3100, 3200, 3300].includes(a.k) && a.aktiv < addDays(e.date, -900)); if (l.length) leave(e, r.weighted(l.map(a => [a, daysBetween(a.aktiv, e.date) > CLASS[a.k].terms['01'][0] * 365 ? 9 : 0.4])), r.chance(0.35)); });
  // Machines too. The maintenance of the plant should take the equipment out of use, which is often forgotten. Most of them are replaced
  const machines = new Map(G.equipment.map(x => [x.equnr, x]));
  often(0.034, e => {
    const p = some(), l = G.assets.filter(a => whole(a) && a.equnr && a.at.werks === p.werks && a.aktiv < addDays(e.date, -1100)); if (!l.length) return; const a = r.weighted(l.map(a => [a, daysBetween(a.aktiv, e.date) ** 2 / Math.sqrt(a.value)])), eq = machines.get(a.equnr); if (!leave(e, a, r.chance(0.3))) return; eq.gone = true;
    if (r.chance(0.55)) plan(e, r.int(1, 25), f => { if (run(f, 'IE02', who(p, 'maintenance', f, 'IE02'), { equnr: eq.equnr, inactive: true }).ok) eq.off = true; }); if (r.chance(0.65)) plan(e, r.int(2, 30), f => replace(f, p, a, eq));
  });
  function replace(e, p, was, eq) {
    const [, name, area] = /^(.*) (\w+)-\d+$/.exec(eq.text) || []; if (!name) return; const nr = Math.max(...G.equipment.filter(x => x.werks === p.werks).map(x => +(x.text.match(new RegExp(` ${area}-(\\d+)$`))?.[1] || 0))) + 1, tag = `${area}-${pad(nr, 3)}`, text = `${name} ${tag}`, herst = was.herst, serge = herst.slice(0, 2).toUpperCase() + e.date.slice(2, 4) + '-' + r.int(10000, 99999);
    const x = { equnr: '', werks: p.werks, p, eqart: eq.eqart, group: eq.group, value: eq.value, text, made: e.date, weight: eq.weight }; G.equipment.push(x); const a = record(e, { bukrs: '1000', k: 2000, anlkl: CLASS[2000].anlkl, txt50: text, typbz: was.typbz, herst, sernr: serge, value: Math.round(was.value * r.int(108, 135) / 10000) * 100, kostl: was.at.kostl, at: { ...was.at }, aktiv: e.date, invnr: label(G, p) }); if (!a) return;
    plan(e, r.int(1, 8), f => { if (!pay(f, a)) return; plan(f, r.int(1, 14), g => { const old = db.one('EQUZ', { EQUNR: eq.equnr, DATBI: END }), l = db.one('ILOA', { ILOAN: old.ILOAN }), y = run(g, 'IE01', who(p, 'maintenance', g, 'IE01'), { eqart: eq.eqart, text, tplnr: l.TPLNR, kostl: l.KOSTL, abckz: l.ABCKZ, ansdt: a.aktiv, answt: a.value, herst, serge, typbz: a.typbz, invnr: a.invnr, gewrk: old.GEWRK, tidnr: tag, anln1: a.anln1 }); if (y.ok) { x.equnr = a.equnr = a.eq = y.result.equnr; machines.set(x.equnr, x); } }); });
  }

  // ---------- Moved to another plant or another department. Now and then only the place is changed and the old cost centre goes on paying
  let moves = 0; often(0.09, e => {
    const p = some(), l = G.assets.filter(a => whole(a) && !a.eq && a.at.werks === p.werks && [2000, 3000, 3100, 3200, 3300].includes(a.k) && a.aktiv < addDays(e.date, -60)); if (!l.length) return; const a = r.pick(l), others = G.plants.filter(x => x !== p), away = others.length && r.chance(0.6), t = THINGS.find(t => t.k === a.k), to = place(sys, r, away ? r.pick(others) : p, r.pick(t.at)); if (to.kostl === a.at.kostl) return;
    const { kostl, ...rest } = to, forgot = away && ++moves % 6 === 3, set = { ...rest, ...(!forgot && { kostl }), ...(away && a.at.pernr && { pernr: '00000000' }) }; if (run(e, 'AS02', man, { ...id(a), from: e.date.slice(0, 6) + '01', set }).ok) { a.at = { ...a.at, ...set }; if (forgot) a.odd = 'place'; }
  });
  // The yearly count: each plant looks for those that were not seen for the longest time
  for (const d of months) if (d.slice(4, 6) === '01') for (const p of G.plants) plan(d, r.int(4, 52), e => { const l = G.assets.filter(a => !a.dead && !['lost', 'place', 'twin'].includes(a.odd) && !a.main && a.at.werks === p.werks && ![1000, 1100, 4000, 6000].includes(a.k) && (a.ivdat || a.aktiv) < addDays(e.date, -300)).sort((a, b) => (a.ivdat || a.aktiv) < (b.ivdat || b.aktiv) ? -1 : (a.ivdat || a.aktiv) > (b.ivdat || b.aktiv) ? 1 : 0); for (const a of l.slice(0, Math.ceil(9 * p.weight))) if (run(e, 'AS02', man, { ...id(a), set: { ivdat: e.date } }).ok) a.ivdat = e.date; });

  // ---------- Projects: bills collect on an asset under construction until the thing is ready
  const go = (a, from, first) => { let day = first; for (let i = r.int(2, 4); i > 0; i--) { plan(from, day, f => pay(f, a, r.int(8, 140) * 5000)); day += r.int(12, 40); } plan(from, day + r.int(5, 30), e => finish(e, a)); };
  function finish(e, a) { const k = /mezzanine|shed|house|tank/i.test(a.txt50) ? 1100 : 2000, z = record(e, { bukrs: '1000', k, anlkl: CLASS[k].anlkl, txt50: a.txt50, typbz: '', herst: '', sernr: '', value: 0, kostl: a.at.kostl, at: { ...a.at }, aktiv: e.date, invnr: k === 1100 ? '' : label(G, P.get(a.at.werks)) }); if (!z || !run(e, 'AIAB', man, { ...id(a), rules: [{ konty: 'AN', anln1: z.anln1, anln2: z.anln2, prozs: 100 }] }).ok) return; z.odd = 'settled'; plan(e, r.int(0, 2), f => { if (run(f, 'AIBU', man, { ...id(a), budat: f.date, text: a.txt50 }).ok) { a.dead = true; z.aktiv = f.date; z.odd = ''; z.value = value(z).cost; } }); }
  for (const a of G.assets.filter(a => a.odd === 'building')) go(a, c.start, r.int(5, 50));
  often(0.03, e => { const p = r.pick(G.plants), at = place(sys, r, p, 'maint'), a = record(e, { bukrs: '1000', k: 4000, anlkl: CLASS[4000].anlkl, txt50: `${r.pick(WORKS)} ${p.town} ${e.date.slice(0, 4)}`, typbz: '', herst: '', sernr: '', value: 0, kostl: at.kostl, at, aktiv: e.date, invnr: '', odd: 'building' }); if (a) go(a, e, r.int(3, 20)); });
}

function verify(sys, c, assert) {
  const { db } = sys, G = sys.group; if (!G.assets?.length) return; const inG = G.plants.map(p => `'${p.werks}'`).join(','), Z = `"ANLZ" z JOIN "ANLA" a ON a."MANDT"=z."MANDT" AND a."BUKRS"=z."BUKRS" AND a."ANLN1"=z."ANLN1" AND a."ANLN2"=z."ANLN2" WHERE z."BUKRS"='1000' AND z."BDATU"='99991231'`;
  const n = new Map(db.query(`SELECT z."WERKS" w,COUNT(*) n FROM ${Z} GROUP BY 1`).map(x => [x.w, x.n])); for (const p of G.plants) assert.ok(n.get(p.werks) >= 12, `plant ${p.werks} has ${n.get(p.werks)} assets`);
  assert.deepEqual(db.query(`SELECT e."EQUNR" FROM "ILOA" l JOIN "EQUZ" q ON q."MANDT"=l."MANDT" AND q."ILOAN"=l."ILOAN" AND q."DATBI"='99991231' JOIN "EQUI" e ON e."MANDT"=q."MANDT" AND e."EQUNR"=q."EQUNR" LEFT JOIN "ANLA" a ON a."MANDT"=l."MANDT" AND a."BUKRS"='1000' AND a."ANLN1"=l."ANLNR" AND a."ANLN2"=l."ANLUN" WHERE l."SWERK" IN (${inG}) AND l."ANLNR"<>'' AND (a."ANLN1" IS NULL OR a."SERNR"<>e."SERGE" OR a."INVNR"<>e."INVNR" OR a."AKTIV"<>e."ANSDT") LIMIT 3`), [], 'a machine and its asset have the same serial number, inventory number and day');
  // Only the slips above: place and cost centre in two plants, and one thing entered twice
  const known = new Set(G.assets.filter(a => a.odd === 'place').map(a => a.anln1)); assert.deepEqual(db.query(`SELECT z."ANLN1" a FROM ${Z} AND a."DEAKT"='00000000' AND (z."WERKS" IN (${inG}) OR substr(z."KOSTL",5,4) IN (${inG})) AND z."WERKS"<>(SELECT k."WERKS" FROM "CSKS" k WHERE k."MANDT"=z."MANDT" AND k."KOKRS"='1000' AND k."KOSTL"=z."KOSTL" LIMIT 1)`).filter(x => !known.has(x.a)), [], 'an asset stands in the plant of its cost centre');
  const twins = new Set(G.assets.filter(a => a.odd === 'twin').map(a => a.sernr)); assert.deepEqual(db.query(`SELECT a."SERNR" s FROM ${Z} AND z."WERKS" IN (${inG}) AND a."SERNR"<>'' AND a."DEAKT"='00000000' GROUP BY a."TYPBZ",a."SERNR" HAVING COUNT(*)>1`).filter(x => !twins.has(x.s)), [], 'no serial number twice');
}
export default { master, opening, history, verify };
