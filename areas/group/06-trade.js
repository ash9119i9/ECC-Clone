// Where the new plants buy and to whom they sell: info records with prices and source lists, about 2,500 customers with credit limits and habits of paying, sales prices, agreed prices and discounts.
import { addDays, daysBetween, pad, r2, sum } from '../../core/util.js';
import { creator } from '../sales/late.js';
import { customerRows } from '../sales/master.js';
import { put } from '../kit.js';
import { TARGET } from './plan.js';
import { TOWNS, address, ENDINGS } from './words.js';
import { gstin, upper, created, counter, block, split } from './write.js';

const NOW = '99991231', E = { SPRAS: 'E' }, SALES = 29e6, DAYS = { '0001': 0, Z015: 15, Z030: 30, Z045: 45, Z060: 60, Z210: 45 }, FACTOR = { factory: 1, dc: 1.35, service: 1.05 };
const nice = p => p > 5000 ? Math.round(p / 50) * 50 : p > 500 ? Math.round(p / 5) * 5 : Math.max(0.5, Math.round(p * 2) / 2);
const FIRST = 'Amit Sunil Rakesh Meera Asha Vijay Kiran Leela Mohan Nisha Prakash Suresh Anil Geeta Harish Naveen Pooja Ramesh Sanjay Usha Deepak Kavita Manoj Rekha Senthil Balwinder Subrata Jignesh'.split(' '), LAST = 'Desai Joshi Patil Shah Rao Menon Gupta Bhosale More Iyer Singh Reddy Pillai Banerjee Sharma Verma Kaur Das Nair Kulkarni Hegde Chauhan Mishra Bose Patel Naidu'.split(' ');

function customizing(sys) { put(sys, 'T171', { BZIRK: 'EAST' }); put(sys, 'T171T', { ...E, BZIRK: 'EAST', BZTXT: 'East' }); }

// ---------- Suppliers' prices ----------
function sources(sys, c, docs) {
  const { db } = sys, G = sys.group, r = sys.rng.fork('group/06/sources'), start = c.start, want = [], byGoods = new Map(), P1 = { KAPPL: 'M', KSCHL: 'PB00' };
  for (const v of G.vendors) if (!v.avoid && v.group !== 'ZSRV') for (const g of v.goods) (byGoods.get(g) || byGoods.set(g, []).get(g)).push(v);
  const rate = Object.fromEntries(['USD', 'EUR'].map(w => [w, db.select('TCURR', { KURST: 'M', FCURR: w, TCURR: 'INR', GDATU: { op: '>=', v: String(99999999 - Number(start)) } }, { order: 'GDATU', limit: 1 })[0]?.UKURS || 85])), count = new Map(), seen = new Set(), offer = (v, m, w, i) => { const k = v.lifnr + m.matnr + w; if (seen.has(k)) return; seen.add(k); if (!v.werks.includes(w)) v.werks.push(w); count.set(v, (count.get(v) || 0) + 1); want.push({ v, m, w, i }); };
  const bought = G.materials.filter(m => m.level === undefined && !m.idle);
  for (const m of bought) for (const w of m.werks) {
    const l = byGoods.get(m.matkl) || [], near = l.filter(v => v.werks.includes(w)), from = near.length ? near : l; if (!from.length) continue; const many = r.weighted([[1, 68], [2, 25], [3, 7]]), known = v => !v.dupOf && v.from < addDays(start, -40), good = from.some(known) ? from.filter(known) : l.some(known) ? l.filter(known) : from; let first = r.pick(good);
    if (m.need[w] * m.price > 3e5) first = [first, r.pick(good), r.pick(good)].sort((a, b) => (count.get(b) || 0) - (count.get(a) || 0))[0]; // the large ones sell the dear parts
    offer(first, m, w, 0); for (let i = 1; i < many; i++) offer(r.pick(r.chance(0.8) ? from : l), m, w, i);
  }
  // Nobody who is in use is left without anything to sell; the second number of a firm sells some of what the first one sells
  for (const v of G.vendors) if (!v.avoid && v.group !== 'ZSRV') { if ((count.get(v) || 0) > 1) continue; const l = bought.filter(m => v.goods.includes(m.matkl)), at = l.filter(m => m.werks.includes(v.werks[0])); for (let i = 0; i < 2 && l.length; i++) { const m = r.pick(at.length ? at : l); offer(v, m, at.length ? v.werks[0] : m.werks[0], 2); } }
  const mine = Map.groupBy(want, x => x.v.lifnr); for (const v of G.vendors) if (v.dupOf && !v.avoid) for (const x of (mine.get(v.dupOf) || []).slice(0, 3)) offer(v, x.m, x.w, 1);
  const base = new Map(); for (const x of want) {
    const { v, m } = x, k = v.lifnr + m.matnr, foreign = v.group === 'ZIMP'; if (!base.has(k)) base.set(k, r.int(945, 1075) / 1000 * (foreign ? 0.93 : 1)); const lo = v.from > m.from ? v.from : m.from, hi = lo > addDays(start, -60) ? addDays(lo, 12) : addDays(start, -20);
    x.on = lo >= hi ? hi : addDays(lo, r.int(1, Math.max(1, Math.min(800, daysBetween(lo, hi))))); const inr = m.price * base.get(k) * (1 + x.i * 0.012); x.peinh = inr < 20 ? 100 : 1; x.netpr = Math.max(0.01, r2(inr * x.peinh / (rate[v.waers] || 1))); x.plifz = foreign ? r.pick([35, 45, 60, 75]) : Math.max(3, m.days + r.pick([-2, 0, 0, 0, 3]));
  }
  want.sort((a, b) => a.on !== b.on ? a.on < b.on ? -1 : 1 : a.v.lifnr + a.m.matnr + a.w < b.v.lifnr + b.m.matnr + b.w ? -1 : 1);
  const infos = new Map(), info = counter(sys, 'INFOSATZ'), kn = counter(sys, 'KONH'), n = { '01': '001', '02': '002', '03': '003', '08': '002' };
  for (const x of want) {
    const { v, m, w } = x, k = v.lifnr + m.matnr, by = creator(c, r, x.on, 'buyer'), foreign = v.group === 'ZIMP', D = { ERDAT: x.on, ERNAM: by };
    if (!infos.has(k)) { const nr = info.next(); infos.set(k, nr); db.insert('EINA', { INFNR: nr, MATNR: m.matnr, MATKL: m.matkl, LIFNR: v.lifnr, ...D, SORTL: v.kurz, MEINS: m.meins, UMREZ: 1, UMREN: 1, LMEIN: m.meins, IDNLF: r.chance(0.3) ? `${v.kurz.slice(0, 3)}-${r.int(1000, 99999)}` : '', TELF1: v.tel, URZLA: v.land1, MAHN1: 5, MAHN2: 10, MAHN3: 15 }); docs.push({ date: x.on, user: by, cls: 'INFOSATZ', id: nr, tcode: 'ME11', tab: 'EINA', key: nr }); }
    x.infnr = infos.get(k); x.mwskz = G.taxCode(v, w); if (x.mwskz === 'G1' && m.matkl === '03001') x.mwskz = 'G2';
    db.insert('EINE', { INFNR: x.infnr, EKORG: '1000', ESOKZ: '0', WERKS: w, ...D, EKGRP: foreign ? '004' : n[m.matkl.slice(0, 2)], WAERS: v.waers, NORBM: m.lot, APLFZ: x.plifz, UEBTO: c.rules.overDelivery, NETPR: x.netpr, PEINH: x.peinh, BPRME: m.meins, BPUMZ: 1, BPUMN: 1, EFFPR: x.netpr, PRDAT: NOW, WEBRE: v.webre, MWSKZ: x.mwskz, MTXNO: 'X' });
    const nr = kn.next(); db.insert('A017', { ...P1, LIFNR: v.lifnr, MATNR: m.matnr, EKORG: '1000', WERKS: w, ESOKZ: '0', DATBI: NOW, DATAB: x.on, KNUMH: nr }); db.insert('KONH', { KNUMH: nr, ERNAM: by, ERDAT: x.on, KVEWE: 'A', KOTABNR: 17, ...P1, VAKEY: v.lifnr + m.matnr + '1000' + w + '0', DATAB: x.on, DATBI: NOW });
    db.insert('KONP', { KNUMH: nr, KOPOS: 1, ...P1, STFKZ: 'A', KRECH: 'C', KBETR: x.netpr, KONWA: v.waers, KPEIN: x.peinh, KMEIN: m.meins, KUMZA: 1, KUMNE: 1, MEINS: m.meins });
  }
  info.save(); kn.save();
  for (const l of Map.groupBy(want, x => x.m.matnr + x.w).values()) { l.sort((a, b) => a.i - b.i); const all = sum(l, x => 1 / (1 + 2.5 * x.i)), listed = r.chance(0.3); l.forEach((x, i) => { x.weight = Math.round(1 / (1 + 2.5 * x.i) / all * 1000) / 1000; if (listed) db.insert('EORD', { MATNR: x.m.matnr, WERKS: x.w, ZEORD: i + 1, ERDAT: x.on, ERNAM: creator(c, r, x.on, 'buyer'), VDATU: x.on, BDATU: NOW, LIFNR: x.v.lifnr, FLIFN: i === 0 && l.length > 1 && r.chance(0.5) ? 'X' : '', AUTET: i === 0 ? '1' : '', EKORG: '1000' }); }); }
  G.sources.push(...want.map(x => ({ matnr: x.m.matnr, werks: x.w, lifnr: x.v.lifnr, netpr: x.netpr, peinh: x.peinh, waers: x.v.waers, plifz: x.plifz, infnr: x.infnr, mwskz: x.mwskz, esokz: '0', uebto: c.rules.overDelivery, webre: x.v.webre, from: x.on, weight: x.weight })));
}

// ---------- Customers ----------
const TAIL = { dealer: ['Machinery House', 'Machinery Centre', 'Sales Corporation', 'Agencies', 'Traders', 'Machinery Stores', 'Irrigation', 'Trading Co', 'Engineering Stores', 'Pump House', 'Distributors', 'Marketing', 'Mill Stores', 'Hardware Mart', 'Power Tools', 'Sales and Service', 'Electricals', 'Agro Agencies'], oem: ['Process Systems', 'Engineering', 'Projects', 'Equipments', 'Agro Industries', 'Water Technologies', 'Chemicals', 'Sugar Works', 'Textiles', 'Paper Mills', 'Foods', 'Cement', 'Pharma', 'Fabricators', 'Dairy Products', 'Infra', 'Ceramics', 'Power Systems', 'Spinning Mills', 'Rice Mills', 'Alloys', 'Fertilisers', 'Breweries', 'Automation'], service: ['Repairs', 'Rewinding Works', 'Service Centre', 'Technical Services', 'Maintenance', 'Motor Works', 'Field Services', 'Engineers', 'Plant Services', 'Workshop'], gov: ['Zilla Parishad Water Works', 'Municipal Water Supply', 'Irrigation Division', 'Railway Workshop', 'Rural Water Mission', 'Public Works Stores', 'Power Station Stores', 'Port Engineering Stores', 'Ordnance Stores', 'Agricultural University', 'Dairy Federation', 'Technical Institute', 'Forest Department Stores', 'Government Hospital', 'Lift Irrigation Scheme', 'Sewage Board', 'Transport Depot', 'Sugar Cooperative', 'Milk Union', 'Electricity Board Stores', 'Airport Stores', 'Medical College'] };
const HOW = { dealer: ['ZDLR', '01', '10', [['Z030', 5], ['Z045', 4], ['Z060', 2], ['Z210', 2], ['Z015', 1]]], oem: ['ZOEM', '02', '20', [['Z045', 5], ['Z060', 4], ['Z030', 1]]], gov: ['ZOEM', '03', '20', [['Z060', 1]]], service: ['ZDLR', '04', '40', [['Z015', 4], ['Z030', 5], ['0001', 1]]] }, MIX = { factory: [['dealer', 52], ['oem', 32], ['gov', 7], ['service', 9]], dc: [['dealer', 74], ['oem', 12], ['gov', 4], ['service', 10]], service: [['service', 46], ['oem', 26], ['gov', 12], ['dealer', 16]] };
function customers(sys, c, docs) {
  const { db } = sys, G = sys.group, r = sys.rng.fork('group/06/customers'), all = [], truth = t => sys.truth?.push({ sub: 'master', ...t }), at = new Map(TOWNS.map(t => [t.ort, t])), before = addDays(c.start, -40), offices = new Set(db.select('TVBUR', {}).map(x => x.VKBUR)), adr = counter(sys, 'ADRNR'), partner = counter(sys, 'PARTNER_NR'), n = split(TARGET.customers, G.plants, FACTOR);
  const office = t => ({ '06': 'GUJ', 12: 'CENT', 33: 'CENT', 25: 'EAST', 34: 'EAST', 18: 'EAST' })[t.regio], place = t => { const o = office(t); return { land: 'IN', ort: t.ort, regio: t.regio, gst: t.gst, zone: t.zone, ...address(r, t, pad), office: offices.has(o) ? o : t.office, inco2: t.ort }; };
  for (const p of G.plants) {
    const home = at.get(p.town) || TOWNS.find(t => t.regio === p.regio), near = TOWNS.filter(t => t.regio === p.regio), zone = TOWNS.filter(t => t.zone === home.zone), town = () => r.weighted([[home, 22], [r.pick(near), 26], [r.pick(zone), 28], [r.pick(TOWNS), 24]]), first = p.since > '20240101' ? '20240101' : p.since;
    for (let i = n.get(p.werks); i > 0; i--) {
      const kind = r.weighted(MIX[p.kind]), [ktokd, kdgrp, vtweg, terms] = HOW[kind], t = town(); let name; if (kind === 'gov') { let k = 0; do name = `${r.pick(TOWNS).ort} ${r.pick(TAIL.gov)}${k++ > 30 ? ' ' + r.pick(['No 2', 'North', 'South', 'II']) : ''}`; while (G.names.has(name) || name.length > 35); G.names.add(name); } else name = G.namer(r, t.zone, r.pick(TAIL[kind]), r.weighted(kind === 'oem' ? [['Pvt Ltd', 55], ['Ltd', 18], ['LLP', 7], ['', 20]] : ENDINGS));
      const where = kind === 'gov' ? TOWNS.find(x => name.startsWith(x.ort + ' ')) : t, days = Math.max(1, daysBetween(first, before));
      all.push({ kind, name, ...place(where), waers: 'INR', bukrs: '1000', vkorg: '1000', ktokd, kdgrp, vtweg, zterm: r.weighted(terms), tax: gstin(r, where.gst, name), from: r.chance(0.3) ? addDays(first, r.int(0, Math.min(150, days))) : addDays(first, Math.floor(r.next() ** 1.15 * days)), busab: r.pick(['01', '01', '02', '03']), inco1: 'CPT', plant: p.werks, size: r.int(4, 100) ** 1.6 / 100 * (kind === 'oem' ? 2.2 : kind === 'gov' ? 1.5 : kind === 'service' ? 0.8 : 1), whole: kind === 'oem' && r.chance(0.15), prio: kind === 'oem' ? '01' : '02' });
    }
  }
  const many = all.length, fresh = r.shuffle(all.filter(x => x.kind !== 'gov' && x.from < '20220601')), twins = [], alike = [], later = x => addDays(x.from, r.int(120, Math.max(130, Math.min(1500, daysBetween(x.from, before)))));
  // A second address for the goods
  for (const h of r.shuffle(all.filter(x => x.kind === 'oem')).slice(0, Math.round(many * 0.03))) { const t = r.pick(TOWNS), s = { name: `${h.name.replace(/ (Pvt )?Ltd$/, '')} ${r.pick(['Works', 'Site', 'Store', 'Plant 2', 'Unit II'])}`.slice(0, 35), kind: 'shipto', ktokd: '0002', ...place(t), waers: 'INR', from: later(h), tax: gstin(r, t.gst, h.name) }; h.places = [s]; all.push(s); }
  // Entered twice, and firms that only look alike
  for (let i = Math.max(2, Math.round(many * 0.012)); i > 0; i--) {
    const v = fresh.pop(), how = i % 3, o = r.pick(G.plants), d = { ...v, places: undefined, from: later(v), size: v.size * 0.35, dup: v, plant: r.chance(0.6) ? o.werks : v.plant };
    if (how === 0) d.name = G.namer(r, v.zone, r.pick(TAIL[v.kind]), ''); else if (how === 1) { d.name = `New ${v.name}`.slice(0, 35); d.tax = ''; } else { d.name = v.name.replace('Centre', 'Center').replace('Corporation', 'Corpn').replace('Agencies', 'Agency').replace('Services', 'Service').replace('Traders', 'Trading').replace('Pvt Ltd', 'P Ltd').replace('Works', 'Work'); if (d.name === v.name) d.name = `${v.name.slice(0, 27)} (India)`; }
    G.names.add(d.name); all.push(d); twins.push([v, d, ['same tax number under another trade name', 'same address and telephone, tax number left out', 'same tax number and address, name written differently'][how]]);
  }
  for (let i = Math.max(1, Math.round(many * 0.006)); i > 0; i--) { const v = fresh.pop(), t = r.pick(TOWNS.filter(t => t.regio !== v.regio)), d = { ...v, places: undefined, ...place(t), from: later(v), size: v.size * 0.5, tax: gstin(r, t.gst, v.name) }; all.push(d); alike.push([v, d]); }
  const paired = new Set([...twins, ...alike].flat()), rest = r.shuffle(all.filter(x => ['dealer', 'service'].includes(x.kind) && !paired.has(x) && !x.places)); let k = 0; const take = share => rest.slice(k, k += Math.max(1, Math.round(many * share)));
  for (const x of take(0.008)) x.tax = ''; for (const x of take(0.045)) { x.idle = true; x.size = 0; } for (const x of take(0.008)) { x.idle = x.gone = true; x.size = 0; x.aufsd = '01'; } for (const x of take(0.012)) x.from = addDays(c.start, r.int(15, daysBetween(c.start, c.end) - 240)); const wrong = new Set(take(0.004));

  const P = new Map(G.plants.map(p => [p.werks, p])), total = Object.fromEntries(G.plants.map(p => [p.werks, sum(all.filter(x => x.plant === p.werks), x => x.size || 0)]));
  for (const x of all) if (x.plant) {
    x.share = x.size ? x.size / total[x.plant] : 0; x.pay = { late: r.weighted([[0, 15], [5, 20], [12, 22], [22, 20], [40, 14], [70, 6]]) + (x.kind === 'gov' ? 35 : 0), spread: r.pick([2, 4, 8, 12]), short: r.chance(0.18), round: x.kind === 'dealer' && r.chance(0.12), disc: x.zterm === 'Z210' && r.chance(0.6) };
    const need = x.share * SALES * P.get(x.plant).weight * 1.18 * (DAYS[x.zterm] + x.pay.late * 0.8 + 50) / 30; x.limit = x.idle ? r.pick([100000, 200000, 500000]) : Math.max(100000, Math.ceil(need * r.pick([1.4, 1.9, 2.4, 3.2]) / 50000) * 50000); if (wrong.has(x)) x.limit *= 100; x.risk = x.pay.late >= 35 ? '003' : x.pay.late >= 10 ? '002' : '001';
    if (r.chance(0.55)) x.contact = { nr: partner.next(), first: r.pick(FIRST), last: r.pick(LAST) }; if (r.chance(0.3)) x.bank = { bankl: r.pick(['SHKN0000101', 'DKVB0000214']), bankn: pad(r.int(1, 999999999), 11) };
  }
  all.sort((a, b) => a.from !== b.from ? a.from < b.from ? -1 : 1 : a.name < b.name ? -1 : 1).forEach((x, i) => { x.kunnr = pad(600000 + i, 10); });
  for (const x of all) { x.shipTo = x.places?.map(s => s.kunnr); const by = creator(c, r, x.from, 'master'); for (const [t, row] of customerRows(x, { by, on: x.from, adrnr: adr.next() })) { if (t === 'KNVV') row.BZIRK = { GUJ: 'WEST', CENT: 'NORTH', EAST: 'EAST' }[x.office] || row.BZIRK; db.insert(t, row); } docs.push({ date: x.from, user: by, cls: 'DEBI', id: x.kunnr, tcode: 'XD01', tab: 'KNA1', key: x.kunnr }); }
  adr.save(); partner.save(); block(sys, 'DEBITOR', '50', '0000600000', '0000699999', +all.at(-1).kunnr);
  for (const [v, d, how] of twins) { const l = [v.kunnr, d.kunnr].toSorted(); truth({ kind: 'CUSTOMER_DUP', key: l.join('+'), objects: l, fact: `${v.name} and ${d.name}: ${how}`, expected: 'one customer', note: 'KNA1' }); }
  for (const [v, d] of alike) { const l = [v.kunnr, d.kunnr].toSorted(); truth({ kind: 'CUSTOMER_DUP_DECOY', key: l.join('+'), objects: l, fact: `${v.name} and ${d.name} have similar names but different tax numbers, towns and telephones`, expected: 'two customers', note: 'KNA1' }); }
  for (const x of all) if (!x.tax) truth({ kind: 'CUSTOMER_NO_TAXID', key: x.kunnr, objects: [x.kunnr], fact: `${x.name} is in India and has no GSTIN`, expected: 'get the tax number', note: 'KNA1-STCD3' });
  G.customers.push(...all.filter(x => x.plant).map(x => ({ kunnr: x.kunnr, name: x.name, vkorg: '1000', vtweg: x.vtweg, spart: '00', zterm: x.zterm, regio: x.regio, werks: x.plant, share: x.share, limit: x.limit, pay: x.pay, kind: x.kind, kdgrp: x.kdgrp, office: x.office, from: x.from, tax: x.tax, whole: x.whole, waers: 'INR', ...(x.idle && { idle: true }), ...(x.shipTo && { shipTo: x.shipTo }) })));
}

// ---------- Sales prices ----------
function prices(sys, c) {
  const { db } = sys, G = sys.group, r = sys.rng.fork('group/06/prices'), kn = counter(sys, 'KONH'), cond = (kschl, tab, key, vakey, rows, unit) => { for (const [a, b, v] of rows) { const nr = kn.next(), on = addDays(a, -r.int(2, 20)), pct = !unit; db.insert('KONH', { KNUMH: nr, ERNAM: creator(c, r, on, 'master'), ERDAT: on, KVEWE: 'A', KOTABNR: tab, KAPPL: 'V', KSCHL: kschl, VAKEY: vakey, DATAB: a, DATBI: b }); db.insert('KONP', { KNUMH: nr, KOPOS: 1, KAPPL: 'V', KSCHL: kschl, STFKZ: 'A', KRECH: pct ? 'A' : 'C', KBETR: v, KONWA: pct ? '%' : 'INR', ...(unit && { KPEIN: 1, KMEIN: unit, KUMZA: 1, KUMNE: 1, MEINS: unit }) }); db.insert('A' + pad(tab, 3), { KAPPL: 'V', KSCHL: kschl, ...key, DATBI: b, DATAB: a, KNUMH: nr }); } };
  const YEARS = ['20240401', '20250401', '20260401'], years = v => { let p = v / 1.05; return YEARS.map((a, i) => { const x = [a, i < 2 ? addDays(YEARS[i + 1], -1) : NOW, nice(p)]; p *= 1 + r.int(30, 65) / 1000; return x; }); }, list = new Map();
  for (const m of G.materials) if ((m.type === 'FERT' || m.type === 'HAWA') && !m.idle) { const p = m.price * r.int(...(m.type === 'FERT' ? [138, 151] : [145, 205])) / 100; list.set(m.matnr, p); cond('PR00', 304, { VKORG: '1000', VTWEG: '10', MATNR: m.matnr, KFRST: '' }, '100010' + m.matnr, years(p), m.meins); }
  for (const g of G.goods) g.price = nice(list.get(g.matnr) || g.cost * 1.45); const at = Map.groupBy(G.goods, g => g.werks);
  for (const x of G.customers) {
    const key = { VKORG: '1000', VTWEG: '10', KUNNR: x.kunnr }, pct = { dealer: r.int(4, 11), oem: r.int(4, 8), gov: r.int(2, 6), service: r.int(4, 9) }[x.kind]; if (x.idle && r.chance(0.6)) continue; cond('K007', 7, { VKORG: '1000', VTWEG: '10', SPART: '00', KUNNR: x.kunnr }, `10001000${x.kunnr}`, r.chance(0.35) ? [['20240401', '20250331', -10 * pct], ['20250401', NOW, -10 * (pct + r.pick([-1, 1, 1.5]))]] : [['20240401', NOW, -10 * pct]]);
    const goods = at.get(x.werks) || []; if (!goods.length || x.idle) continue;
    if (x.kind === 'oem' && r.chance(0.4)) for (const g of new Set(Array.from({ length: r.int(2, 5) }, () => r.pick(goods)))) { cond('PR00', 305, { ...key, MATNR: g.matnr, KFRST: '' }, '100010' + x.kunnr + g.matnr, years(list.get(g.matnr) * r.int(90, 96) / 100), g.meins); if (r.chance(0.7)) put(sys, 'KNMT', { VKORG: '1000', VTWEG: x.vtweg, KUNNR: x.kunnr, MATNR: g.matnr, ERNAM: creator(c, r, '20240410', 'master'), ERDAT: '20240410', KDMAT: `${r.pick(['P', 'IT', 'STR-', 'M'])}${r.int(1000, 99999)}`, POSTX: upper(G.byMat.get(g.matnr).txt, 40) }); }
    if (x.kind === 'dealer' && r.chance(0.12)) for (const g of new Set([r.pick(goods), r.pick(goods)])) cond('K005', 5, { ...key, MATNR: g.matnr }, '100010' + x.kunnr + g.matnr, [['20240601', NOW, -10 * r.int(1, 3)]]);
  }
  for (const m of r.shuffle([...list.keys()]).slice(0, Math.ceil(list.size * 0.03))) { const a = r.pick(['20250201', '20250701', '20251001', '20260201', '20260601']); cond('K004', 4, { VKORG: '1000', VTWEG: '10', MATNR: m }, '100010' + m, [[a, addDays(a, 45), -10 * r.int(2, 6)]]); }
  kn.save();
}
function master(sys, c) { const docs = []; sources(sys, c, docs); customers(sys, c, docs); prices(sys, c); created(sys, sys.rng.fork('group/06/docs'), docs); }
function verify(sys, c, assert) {
  const { db } = sys, G = sys.group, none = (sql, m) => assert.deepEqual(db.query(sql).slice(0, 5), [], m), own = `"KUNNR" BETWEEN '0000600000' AND '0000699999'`;
  none(`SELECT e."INFNR" FROM "EINE" e LEFT JOIN "EINA" a ON a."MANDT"=e."MANDT" AND a."INFNR"=e."INFNR" WHERE a."INFNR" IS NULL`, 'price without info record');
  none(`SELECT "KUNNR" FROM "KNVV" WHERE ${own} AND "KUNNR" NOT IN (SELECT "KUNNR" FROM "KNB1" WHERE "BUKRS"='1000')`, 'customer without company code');
  for (const p of G.plants) { const s = sum(G.customers.filter(x => x.werks === p.werks), x => x.share); assert.ok(Math.abs(s - 1) < 1e-6, `shares of ${p.werks}: ${s}`); }
  for (const g of G.goods) assert.ok(g.price > g.cost, `${g.matnr} is sold below its cost`);
}
export default { customizing, master, verify };
