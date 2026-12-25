// Small helpers for the topics 41 to 46: several problems on one document. Not a topic (index.js takes files that begin with two digits).
import { addDays, daysBetween, pad, r2, r3 } from '../../core/util.js';
import { homeTax } from '../../modules/fi-gst.js';
import { buying, material, offer, vendor } from '../edges/supply.js';
import { clock, work } from '../edges/own.js';

export { addDays, clock, daysBetween, homeTax, offer, pad, r2, r3, work };
export const bag = sys => sys.chains.f ??= { bad: [], alike: [] };
export const end = (sys, c) => sys.now || c.end;
export const doc = b => `${b.BUKRS}/${b.BELNR}/${b.GJAHR}`;
export const mostly = (r, list) => r.weighted(list.map((u, i) => [u, 1 / (i + 1.4)]));
const NAMES = 'Abhinav Adarsh Alankar Amogh Anmol Arihant Ashwamedh Avishkar Balaji Bhimashankar Chintamani Darshan Devgiri Dwarka Ganesh Gaurav Gomati Harihareshwar Hindustan Indradhanu Jaibharat Jyotiba Kailas Kanchan Karnala Khandoba Konark Lohgad Madhuban Makarand Manas Megha Mohini Morya Narmada Navkar Nirmal Omkar Padma Panhala Parijat Pratapgad Purandar Raigad Rajmata Ratnadeep Sagar Samrat Sanjeevani Saras Satyam Shivneri Shivsagar Shree Siddhi Sinhagad Sudarshan Supreme Swastik Tirupati Torna Trimurti Triveni Tulja Unnati Vaibhav Vardhaman Vijaydurg Vishal Yamuna Aaradhya Ambika Annapurna Aryabhatta Bhavya Chaitra Chanakya Dakshin Dhanraj Dipti Ekta Garuda Girnar Godavari Gurudev Himalaya Jagruti Jayant Kalpataru Kesari Kohinoor Konkan Laxmi Lotus Mayur Meru Nakoda Nandan Neelkanth Paras Pinnacle Prakash Pushpak Rajhans Rasik Rudra Sangam Sarvodaya Shakti Shubham Sona Suraj Surya Tapti Ujjwal Utkarsh Vaishnavi Vasant Vindhya Zenith Achala Ajanta Akhand Amrapali Arjun Aruna Ashoka Bhagwati Bharani Chandan Chaturbhuj Devika Dhanlaxmi Ellora Gajanan Hansa Hariom Ishan Janata Jayshree Kamal Kanishka Kapila Karan Kundan Lalit Madhura Mahavir Malati Mangesh Nataraj Nirman Pallavi Pawan Prashant Rohan Rukmini Sahara Samata Sandesh Sharada Shilpa Somnath Tanvi Trishul Uday Vandana Varun Vikas Vinayak'.split(' ');
/* An own supplier from before the start (areas/edges/supply.js), with names of our own, so the pool of the others stays as it is.
   x: like there, and also: other company codes in which the supplier exists */
export function supplier(sys, c, r, x = {}) {
  const { db } = sys, F = bag(sys), used = F.names ??= new Set(), E = sys.edges, keep = E.suppliers, late = addDays(c.start, -3); let name = x.name;
  if (!name) for (const n of [...r.shuffle(NAMES), ...NAMES.map(n => 'New ' + n)]) if (!used.has(n) && `${n} ${x.trade}`.length <= 35 && !db.count('LFA1', { NAME1: `${n} ${x.trade}` })) { used.add(n); name = `${n} ${x.trade}`; break; }
  E.suppliers = new Set(); if (E.lastSupplier > late) E.lastSupplier = late; const v = vendor(sys, c, r, { webre: '', ...x, name }); E.suppliers = keep;
  const b = db.one('LFB1', { LIFNR: v.lifnr, BUKRS: '1000' }); for (const BUKRS of x.also || []) db.insert('LFB1', { ...b, BUKRS }); return v;
}
// The things we buy here: text, group, unit, price, HSN code
const GOODS = [['Hose clamp', '02005', 'EA', 34, '7326', [16, 25, 32, 40, 50, 60, 70]], ['Blind rivet 4 x', '02005', 'EA', 3.2, '7616', [8, 10, 12, 16, 20]], ['Dowel pin 8 x', '02005', 'EA', 11, '7318', [20, 24, 30, 36, 40]], ['Spring washer M', '02005', 'EA', 2.4, '7318', [6, 8, 10, 12, 16, 20]], ['Cable gland PG', '02002', 'EA', 46, '8547', [7, 9, 11, 13, 16, 21, 29]], ['Terminal lug sq mm', '02002', 'EA', 9.5, '8535', [6, 10, 16, 25, 35, 50]],
  ['Rubber sheet mm', '01005', 'KG', 190, '4008', [3, 4, 5, 6, 8]], ['Nitrile cord mm', '01005', 'M', 28, '4016', [4, 5, 6, 8, 10]], ['Packing gland rope mm', '01005', 'KG', 640, '6815', [6, 8, 10, 12, 14]], ['Nylon bush bore', '01005', 'EA', 58, '3926', [18, 22, 28, 34, 42]], ['Coupling spider size', '01005', 'EA', 145, '4016', [70, 90, 110, 130, 150]], ['Emery cloth grit', '02004', 'EA', 17, '6805', [80, 120, 180, 220, 320]], ['Name plate blank no', '01002', 'EA', 22, '7616', [11, 14, 17, 21, 26]], ['Foam strip mm', '01005', 'M', 14, '3921', [10, 15, 20, 25]], ['PVC sleeve mm', '02002', 'M', 12, '3917', [4, 6, 8, 12, 16]], ['Shim stock 0.1 x', '01002', 'EA', 88, '7226', [25, 50, 75, 100]], ['Thread insert M', '02005', 'EA', 26, '7318', [5, 6, 8, 10]], ['Felt ring bore', '01005', 'EA', 19, '5602', [30, 40, 55, 70, 85]],
  ['Grub screw M', '02005', 'EA', 6, '7318', [4, 5, 6, 8, 10, 12]], ['Split pin 3 x', '02005', 'EA', 4, '7318', [20, 25, 32, 40, 50]], ['Fibre washer', '01005', 'EA', 5, '4823', [8, 10, 13, 17, 21, 27]], ['Grease nipple M', '02003', 'EA', 24, '8487', [6, 8, 10, 12]], ['Ferrule sq mm', '02002', 'EA', 3, '8536', [1, 2, 4, 6, 10, 16]], ['Rubber foot', '01005', 'EA', 31, '4016', [20, 25, 30, 40, 50, 60]], ['Brass plug R', '02003', 'EA', 72, '7412', [10, 15, 20, 25, 32]], ['Terminal block way', '02002', 'EA', 65, '8536', [3, 4, 6, 8, 12]]];
/* An own bought material. scale: how many times dearer than the list, x: more for areas/edges/supply.js (werks, lgort, units) */
export function item(sys, c, r, scale = 1, x = {}) {
  const used = bag(sys).goods ??= new Set(), all = GOODS.flatMap((g, i) => g[5].map(n => `${i}/${n}`)).filter(k => !used.has(k) && (!x.only || GOODS[+k.split('/')[0]][2] === x.only)), late = x.werks === '2010';
  let k = r.pick(all.length ? all : ['0/90']), mark = ''; if (!all.length) for (let i = 1; used.has(k + mark); i++) mark = ` type ${i}`; used.add(k + mark); const [g, n] = k.split('/'), [txt, matkl, meins, price, hsn] = GOODS[+g]; const { only, ...more } = x;
  return material(sys, c, r, { txt: `${txt} ${n}${mark}`, matkl, meins, hsn, price: r2(price * scale * (.8 + r.next() * .5)), kg: .1, ...(late && { marc: { PRCTR: 'PC2000' } }), ...more });
}
/* How many cases of a kind this company has and in which ways, drawn from the seed: 3 to 8 of the first list, 2 to 4 look-alikes of the second one */
export const some = (r, ways, n) => Array.from({ length: n }, () => r.pick(ways));
export const plan = (r, ways, fine, [a, b] = [3, 8]) => [...some(r, ways, r.int(a, b)), ...some(r, fine, r.int(2, 4))];
// n days for the cases, spread over the time there is, in mixed order. rest: how many days a case needs at the most
export function days(h, r, n, { first = 10, rest = 120 } = {}) {
  const from = addDays(h.c.start, first), room = daysBetween(from, h.last), all = Math.max(Math.min(room - 40, n * 4), room - rest); return r.shuffle(Array.from({ length: n }, (_, i) => work(h, addDays(from, Math.max(0, Math.round((i + .1 + r.next() * .8) * all / n))))));
}
// A look-alike of the kind, remembered while it happens. key: the text, or a function that gives it at the end
export const alike = (sys, kind, key, fact) => bag(sys).alike.push({ kind, key, fact });

/* The steps of buying and paying, on top of areas/edges/supply.js. */
export function kit(h, r) {
  const { sys, U } = h, { db } = sys, B = buying(h, r), F = bag(sys), at = B.at;
  // A step that has to work. A refusal is remembered and shown by verify()
  const must = (e, t, u, p) => { const x = h.run(e, t, u, p); if (!x.ok) F.bad.push(`${t} ${e.date} ${u}: ${x.message}`); return x.ok ? x.result : null; }, ap = () => mostly(r, U.ap), tax = (v, bukrs) => v.land !== 'IN' ? 'V0' : homeTax(db, v.lifnr, bukrs);
  const K = { ...B, must, ap, tax, soon: (e, a, b, fn) => at(addDays(e.date, r.int(a, b)), fn), number: v => v.no += r.int(1, 7), ref: v => `${v.short.slice(0, 3)}/${K.number(v)}`,
    // One MIRO document. lines: { i: item of the order (0 = first), o: another order, menge, price or wrbtr, g: receipt }. Gives { belnr, gjahr, accounting, blocked, bukrs }
    miro(e, o, lines, { xblnr = K.ref(o.v), bldat = e.date, credit, text, bukrs = '1000', user = ap(), free = true, zterm, then } = {}) {
      const x = must(e, 'MIRO', user, { bukrs, lifnr: o.v.lifnr, bldat, budat: e.date, xblnr, bktxt: text, ...(zterm && { zterm }), ...(credit && { credit: true }), items: lines.map(l => { const p = l.o || o, it = p.items[l.i || 0], k = db.one('EKPO', { EBELN: p.ebeln, EBELP: it.ebelp }), menge = l.menge ?? it.menge, g = l.g || p.got.at(-1); return { ebeln: p.ebeln, ebelp: it.ebelp, menge, wrbtr: r2(l.wrbtr ?? menge * (l.price ?? k.NETPR / k.PEINH)), mwskz: tax(o.v, bukrs), text: l.text, ...(k.WEBRE && { lfbnr: g.mblnr, lfgja: g.mjahr, lfpos: pad((l.i || 0) + 1, 4) }) }; }) });
      if (!x) return null; Object.assign(x, { bukrs, xblnr, bldat, date: e.date }); if (x.blocked?.length && free) K.soon(e, 2, 7, f => { if (db.count('RBKP_BLOCKED', { BELNR: x.belnr, GJAHR: x.gjahr })) h.run(f, 'MRBR', ap(), { belnr: x.belnr, gjahr: x.gjahr }); then?.(f, x); }); return x;
    },
    // A bill (or a credit memo) without an order. net: the net amount
    fb60(e, v, { bukrs = '1000', xblnr = K.ref(v), bldat = e.date, net, hkont, kostl, text, user = ap(), waers, mwskz = tax(v, bukrs), zterm, credit } = {}) { const x = must(e, credit ? 'F-41' : 'FB60', user, { bukrs, lifnr: v.lifnr, bldat, budat: e.date, xblnr, bktxt: text.slice(0, 25), sgtxt: text, ...(waers && { waers }), ...(zterm && { zterm }), items: [{ hkont, kostl, wrbtr: r2(net), mwskz, sgtxt: text }] }); if (!x) return null;
      h.seen.dupInvoice.push([bukrs, { belnr: '-', gjahr: '' }, x, xblnr]); // nobody reverses it by chance (simulation/everyday.js skips this list). There is no first bill, so truth/derive.js makes no answer of it
      return { ...x, bukrs, xblnr, bldat, net, date: e.date }; },
    back: (e, x, more) => must(e, 'FB08', U.controller, { bukrs: x.bukrs, belnr: x.belnr, gjahr: x.gjahr, budat: e.date, stgrd: '01', ...more }),
    cancel: (e, x, user = ap()) => must(e, 'MR8M', user, { belnr: x.belnr, gjahr: x.gjahr, budat: e.date }),
    back2: (e, o, menge, g) => B.back(e, o, menge, g),
    // Waits until a bill is paid (any company)
    settled(e, v, x, then, tries = 45) { at(addDays(e.date, 3), f => { const z = db.select('BSAK', { BUKRS: x.bukrs, LIFNR: v.lifnr, BELNR: x.accounting || x.belnr, GJAHR: x.gjahr }, { limit: 1 })[0]; if (z) then(f, z); else if (tries) K.settled(f, v, x, then, tries - 1); }); },
    // Some of the goods go out to the shop floor, so the store looks used
    spend(e, m, share = .5, kostl = m.werks === '1020' ? '0000102100' : r.pick(['0000101100', '0000101200', '0000101300', '0000101400'])) { const n = K.stock(m) * share; if (n >= 1) B.use(e, m, n, m.werks === '2010' ? '0000201100' : kostl); },
  }; return K;
}

// ---------- For the answer key ----------
// Refused steps of our own cases must not stay unseen
export const nothingBad = (sys, c, assert) => assert.deepEqual(bag(sys).bad.slice(0, 8), [], 'steps of the topics 41 to 46 that were refused');
/* Writes answers and look-alikes. yes(key, { chain, amount, fact, expected, objects }) for each case that meets the definition, then rest() adds the planned look-alikes that don't */
export function answers(sys, kind, expected, sub = 'transactions') {
  const T = sys.truth, keys = new Set(), seen = new Set();
  return {
    yes(key, x) { if (keys.has(key)) return; keys.add(key); const chain = [...new Set(x.chain.filter(Boolean))].slice(0, 40); T.push({ kind, sub, key, objects: x.objects ?? key.split('+'), chain, amount: r2(x.amount), fact: x.fact, expected: x.expected ?? expected, ...(x.note && { note: x.note }) }); },
    rest() { for (const a of bag(sys).alike) if (a.kind === kind) { const key = typeof a.key === 'function' ? a.key(sys.db) : a.key; if (!key || keys.has(key) || seen.has(key)) continue; seen.add(key); T.push({ kind: kind + '_DECOY', sub, key, objects: key.split('+'), fact: a.fact, expected: 'no finding' }); } }, keys,
  };
}
// An answer of a kind that is defined elsewhere and that our case also is. Not twice, whichever way the key is written
export function also(sys, kind, sub, parts, more) { const key = [...parts].sort().join('+'); if (!sys.truth.some(t => t.kind === kind && t.key === key)) sys.truth.push({ kind, sub, key, objects: [...parts].sort(), ...more }); }
export const fiOf = (db, belnr, gjahr) => db.select('BKPF', { AWTYP: 'RMRP', AWKEY: belnr + gjahr }, { fields: ['BUKRS', 'BELNR', 'GJAHR', 'BUDAT', 'STBLG'], limit: 1 })[0];
// The document that cleared a vendor item, as a step
export function payment(db, b) { const x = db.select('BSAK', { BUKRS: b.BUKRS, LIFNR: b.LIFNR, BELNR: b.BELNR, GJAHR: b.GJAHR }, { limit: 1 })[0]; if (!x) return null; const k = db.one('BKPF', { BUKRS: b.BUKRS, BELNR: x.AUGBL, GJAHR: x.AUGGJ }); return k && ['ZP', 'KZ'].includes(k.BLART) ? { step: `BKPF:${doc(k)}`, date: x.AUGDT, doc: k } : null; }
// Order history, one row for each order item: what came (gr), what was billed (ir, bills that count: n), in order units and in money
export const orderBooks = db => new Map(db.query(`SELECT p.EBELN e,p.EBELP p,p.MATNR m,p.WERKS w,p.MENGE q,p.NETPR,p.PEINH,p.NETWR net,p.MEINS,p.LOEKZ,k.LIFNR v,k.BEDAT d,k.BUKRS b,k.WAERS cur,
    SUM(CASE WHEN h.VGABE='1' THEN CASE h.SHKZG WHEN 'S' THEN h.MENGE ELSE -h.MENGE END ELSE 0 END) gr, SUM(CASE WHEN h.VGABE='1' THEN CASE h.SHKZG WHEN 'S' THEN h.DMBTR ELSE -h.DMBTR END ELSE 0 END) grv,
    SUM(CASE WHEN h.VGABE='2' THEN CASE h.SHKZG WHEN 'S' THEN h.MENGE ELSE -h.MENGE END ELSE 0 END) ir, SUM(CASE WHEN h.VGABE IN ('2','3') THEN CASE h.SHKZG WHEN 'S' THEN h.DMBTR ELSE -h.DMBTR END ELSE 0 END) irv, SUM(CASE WHEN h.VGABE='2' THEN CASE h.SHKZG WHEN 'S' THEN h.AREWR ELSE -h.AREWR END ELSE 0 END) cleared, SUM(CASE WHEN h.VGABE IN ('2','3') THEN CASE h.SHKZG WHEN 'S' THEN h.WRBTR ELSE -h.WRBTR END ELSE 0 END) irw,
    MAX(CASE WHEN h.VGABE='2' THEN h.BELNR||h.GJAHR ELSE '' END) bill,
    SUM(CASE WHEN h.VGABE IN ('2','3') THEN 1 ELSE 0 END) n, MAX(h.BUDAT) last
  FROM EKBE h JOIN EKPO p ON p.MANDT=h.MANDT AND p.EBELN=h.EBELN AND p.EBELP=h.EBELP JOIN EKKO k ON k.MANDT=p.MANDT AND k.EBELN=p.EBELN WHERE k.BSTYP='F' AND p.PSTYP='0' GROUP BY p.EBELN,p.EBELP`).map(x => [x.e + '/' + x.p, Object.assign(x, { gr: r3(x.gr), ir: r3(x.ir), grv: r2(x.grv), irv: r2(x.irv), price: x.q ? x.net / x.q : 0, open: r3(x.gr - x.ir) })]));
// The documents of one order item: receipts and bills that were not taken back
export function papers(db, e, p) {
  const all = db.select('EKBE', { EBELN: e, EBELP: p }, { order: 'BUDAT, CPUDT, CPUTM' }), gone = new Set(); for (const x of all) if (x.VGABE !== '1') { const k = db.one('RBKP', { BELNR: x.BELNR, GJAHR: x.GJAHR }); if (k?.STBLG) gone.add(x.BELNR + x.GJAHR); }
  return { receipts: all.filter(x => x.VGABE === '1'), bills: all.filter(x => x.VGABE !== '1' && !gone.has(x.BELNR + x.GJAHR)) };
}
export const mkpf = x => `MKPF:${x.BELNR}/${x.GJAHR}`, rbkp = x => `RBKP:${x.BELNR}/${x.GJAHR}`;
/* All supplier bills of the two years that still count, with what makes two of them the same: the firm (tax number, or else the supplier number), the digits of the reference, the date.
   Gives groups of two or more that agree in all three. A bill of 25.03. entered as "KL/4512" and as "4512" is in one group. */
export function sameBills(db) {
  const F = new Map(db.query("SELECT LIFNR v,STCD3 t FROM LFA1").map(x => [x.v, x.t || x.v])), num = s => (s.match(/\d+/g) || []).map(n => n.replace(/^0+/, '')).sort((a, b) => b.length - a.length)[0] || '', groups = new Map();
  for (const T of ['BSIK', 'BSAK']) for (const x of db.query(`SELECT BUKRS,LIFNR,BELNR,GJAHR,XBLNR,BLDAT,BUDAT,CPUDT,WAERS,WRBTR,DMBTR,QBSHB,BLART FROM "${T}" WHERE SHKZG='H' AND UMSKZ='' AND BLART IN ('RE','KR') AND XBLNR<>''`)) { const n = num(x.XBLNR); if (n.length < 2) continue; const k = `${F.get(x.LIFNR)}|${n}|${x.BLDAT}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(x); }
  const alive = x => { const k = db.one('BKPF', { BUKRS: x.BUKRS, BELNR: x.BELNR, GJAHR: x.GJAHR }); if (!k || k.STBLG) return false; if (k.AWTYP === 'RMRP') { const m = db.one('RBKP', { BELNR: k.AWKEY.slice(0, 10), GJAHR: k.AWKEY.slice(10, 14) }); if (!m || m.STBLG || m.IVTYP === '5') return false; x.rbkp = m; } x.time = k.CPUDT + k.CPUTM; x.user = k.USNAM; return true; };
  const out = []; for (const l of groups.values()) if (l.length > 1) { const l2 = l.filter(alive).sort((a, b) => a.time < b.time ? -1 : 1); if (l2.length > 1) out.push(l2); } return out;
}
