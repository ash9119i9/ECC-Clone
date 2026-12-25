// Topic 14: a supplier's batch fails its inspection, is accepted all the same and goes into several production orders. The finished machines come back from several customers, everybody gets a credit memo, and the supplier never hears of it.
import { ACC } from '../../setup/company.js';
import { addDays, bagOf, day, daysBetween, line, pad, plantOf, r2, reader, spread, tables, works, PLANT, QUALITY } from './factory-kit.js';

/* product [text, kg], the part [text, price, pieces in one product, hsn], its characteristics, what was measured { k, low, high }, the code of the usage decision.
   asked: the supplier got a complaint, but nobody saw to the credit. memo: how many customers keep the machine and only get the credit */
const BAD = [
  { txt: ['Seal pump SP-50', 46], part: ['Mechanical seal ring 38 mm', 640, 2, '4016'], chars: ['SHOREA', 'DIAMETER'], out: { k: 'SHOREA', low: 51, high: 56 }, code: 'A' },
  { txt: ['Booster set BS-3', 71], part: ['Shaft blank EN8 32 mm', 1180, 1, '7228'], chars: ['HARDNESS', 'DIAMETER', 'TENSILE'], out: { k: 'HARDNESS', low: 41, high: 46 }, code: 'A' },
  { txt: ['Dosing pump DK-12', 18], part: ['Diaphragm EPDM 90 mm', 465, 2, '4016'], chars: ['SHOREA', 'DIAMETER'], out: { k: 'SHOREA', low: 77, high: 82 }, code: 'A2', memo: 1 },
  { txt: ['Slurry pump SL-80', 128], part: ['Impeller casting CI 140', 2350, 1, '7325'], chars: ['HARDNESS', 'DIAMETER'], out: { k: 'DIAMETER', low: .22, high: .41 }, code: 'A', asked: true },
  { txt: ['Jet pump JP-1', 22], part: ['Coupling spider NBR 75', 210, 1, '4016'], chars: ['SHOREA', 'DIAMETER'], out: { k: 'SHOREA', low: 54, high: 57 }, code: 'A2' },
  { txt: ['Fire pump FP-65', 164], part: ['Wear ring blank 110 mm', 880, 2, '7326'], chars: ['HARDNESS', 'DIAMETER'], out: { k: 'HARDNESS', low: 83, high: 88 }, code: 'A', memo: 1 },
  { txt: ['Drainage pump DR-40', 35], part: ['Shaft sleeve blank 40 mm', 560, 2, '7228'], chars: ['HARDNESS', 'DIAMETER'], out: { k: 'DIAMETER', low: .19, high: .33 }, code: 'A' },
];
// way: charged = the supplier paid for it, fine = accepted with a concession and nobody complained, transport = they came back because of the lorry, own = the batch was good, the fault was made here
const FINE = [
  { txt: ['Transfer pump TP-40', 39], part: ['Bearing cap casting 62 mm', 720, 2, '7325'], chars: ['HARDNESS', 'DIAMETER'], out: { k: 'HARDNESS', low: 43, high: 48 }, code: 'A', way: 'charged' },
  { txt: ['Circulator CR-25', 14], part: ['Gasket sheet cut 140 mm', 185, 2, '4016'], chars: ['SHOREA', 'DIAMETER'], out: { k: 'SHOREA', low: 58.5, high: 61 }, code: 'A2', way: 'fine' },
  { txt: ['Sump pump SM-30', 27], part: ['Float arm forging', 390, 1, '7326'], chars: ['HARDNESS', 'DIAMETER'], out: { k: 'DIAMETER', low: .15, high: .21 }, code: 'A2', way: 'transport' },
  { txt: ['Gear pump GP-15', 33], part: ['Gear blank EN24 60 mm', 1320, 2, '7228'], chars: ['HARDNESS', 'DIAMETER', 'TENSILE'], code: 'A', way: 'own' },
];

function master(sys, c) {
  const r = sys.rng.fork('chains/14/master'), K = plantOf(sys, c, r), X = bagOf(sys, 14), steel = K.vendor('Castings and Forgings'), body = K.vendor('Pump Bodies'); line(sys); X.K = K;
  X.stories = [...r.shuffle(BAD).slice(0, r.int(3, 7)).map(s => ({ ...s, way: 'bad' })), ...FINE.map(s => ({ ...s }))]; X.buyers = Array.from({ length: 9 }, () => K.customer());
  X.stories.forEach((s, i) => { // every suspect part has a supplier of its own, so what he is owed and credited is easy to follow
    const [txt, kg] = s.txt, [what, price, n, hsn] = s.part, m = s.m = K.inspect(K.buy(K.vendor(hsn === '4016' ? 'Rubber' : 'Metals'), { txt: what, price, meins: 'EA', kg: r2(kg * .05), hsn, matkl: hsn === '4016' ? '01005' : '01003' }), s.chars);
    s.p = K.product({ txt, kg, lot: 5, early: 0, serial: true, reach: .2, parts: [[K.buy(i % 2 ? steel : body, { txt: `Body for ${txt}`, price: Math.round(kg * r.int(48, 66)), meins: 'EA', kg: r2(kg * .6), hsn: '7325' }), 1], [m, n]], ops: [['ASSY-01', 'Assemble', 15, 5, 70], ['TEST-01', 'Test run', 10, 25, 25]], gain: 1.5 });
  });
}
const opening = sys => bagOf(sys, 14).K?.opening('Stock pump parts');

function history(h) {
  const { rng: r, U, sys } = h, { db } = sys, X = bagOf(sys, 14), W = works(h, r), { at, ok, S, by } = W, bad = X.stories.filter(s => s.way === 'bad'), fine = X.stories.filter(s => s.way !== 'bad'), when = spread(h, r, bad.length, 7, 190), others = spread(h, r, fine.length + 1, 0, 190).slice(1); bad.forEach((s, i) => { s.day = when[i]; }); fine.forEach((s, i) => { s.day = others[i]; });
  const ap = v => U.ap[+v.lifnr % U.ap.length], quality = () => r.pick(by.quality);
  X.stories.forEach((s, i) => {
    const { p, m, day: T, way } = s, n = [4, 5, 6][i % 3], per = p.parts[1].n, lots = i % 2 ? 4 : 3, first = way === 'bad' && T === when[0], crowd = r.shuffle(X.buyers).slice(0, r.int(4, 6)); let turn = 0, told = 0, asked = false; const back = new Set();
    const sold = (e, o) => { const suspect = !!s.charg && db.count('MSEG', { AUFNR: o.aufnr, MATNR: m.matnr, CHARG: s.charg }) > 0; let left = o.n; while (left > 0) { const k = Math.min(left, r.int(1, 3)), x = crowd[turn++ % crowd.length]; left -= k; at(addDays(e.date, suspect ? r.int(0, 3) : r.int(1, 16)), f => { const again = suspect && way !== 'fine' && (!back.has(x) || r.chance(.4)); if (again) back.add(x); W.sell(f, x, p, k, { unpaid: again }, (g, a) => again && trouble(g, a, k)); }); } };
    // The customer complains, sends it back or keeps the scrap, gets the credit and pays the rest of the bill
    const trouble = (e, o, k) => at(addDays(e.date, r.int(9, first ? 16 : 40)), f => {
      const memo = (s.memo || 0) > told++, some = way === 'transport' ? 1 : Math.max(1, k - (r.chance(.3) ? 1 : 0)), z = ok(f, 'VA01', S.rep(o.x), { auart: memo ? 'G2' : 'RE', vgbel: o.vf, augru: way === 'transport' ? '104' : '101', bstnk: `${r.pick(['RET', 'COMPL', 'CLAIM'])} ${r.int(100, 999)}`, items: [{ vgpos: '000010', menge: some }] }); if (!z) return;
      const credit = d => W.credit(d, o, z.vbeln);
      if (memo) return credit(addDays(f.date, r.int(3, 8)));
      at(addDays(f.date, r.int(3, 8)), g => { const v = ok(g, 'VL01N', S.clerk(o.x), { vbeln: z.vbeln }); if (!v || !ok({ ...g, time: '170500' }, 'VL02N', S.clerk(o.x), { vbeln: v.vbeln, post: true })) return; credit(addDays(g.date, r.int(3, 9)));
        at(addDays(g.date, r.int(1, 4)), y => { if (!ok(y, 'MIGO', U.warehouse[PLANT][0], { bwart: '453', budat: y.date, bldat: y.date, items: [{ matnr: p.matnr, werks: PLANT, lgort: '0002', menge: some }] })) return; if (way === 'transport' || r.chance(.25)) { p.stock += some; return; } at(addDays(y.date, r.int(2, 9)), w => ok(w, 'MIGO', U.warehouse[PLANT][0], { bwart: '551', budat: w.date, bldat: w.date, items: [{ matnr: p.matnr, werks: PLANT, lgort: '0002', menge: some, kostl: QUALITY, grund: '0001' }] })); });
        if ((way === 'own' && !asked) || (way === 'bad' && r.chance(.4))) { asked ||= way === 'own'; at(addDays(g.date, r.int(1, 5)), y => { const q = ok(y, 'QM01', quality(), { qmart: 'Q3', matnr: p.matnr, werks: PLANT, menge: some, qmtxt: way === 'own' ? 'Seal seat machined too deep' : `Leaks at the customer, ${p.txt.split(' ').at(-1)}`, priok: '2', fegrp: 'MECH', fecod: way === 'own' ? 'M01' : 'M03', task: '0050' }); if (q) at(addDays(y.date, r.int(6, 30)), w => ok(w, 'QM02', quality(), q)); }); } });
      if ((way === 'charged' || s.asked) && !asked) { asked = true; at(addDays(f.date, r.int(2, 7)), g => claim(g)); }
    });
    // The complaint to the supplier, and his credit
    const claim = e => { const g = s.receipt, l = g && db.one('MSEG', { MBLNR: g.mblnr, MJAHR: g.mjahr, ZEILE: '0001' }); if (!l) return; const q = ok(e, 'QM01', quality(), { qmart: 'Q2', matnr: m.matnr, werks: PLANT, lifnr: m.v.lifnr, ebeln: l.EBELN, ebelp: l.EBELP, mblnr: g.mblnr, mjahr: g.mjahr, mblpo: '0001', menge: l.MENGE, qmtxt: 'Not to drawing, pumps came back', priok: '1', fegrp: 'MECH', fecod: 'M01', task: '0050' }); if (!q) return; s.qmnum = q.qmnum; at(addDays(e.date, r.int(30, 60)), f => ok(f, 'QM02', quality(), q));
      if (way === 'charged') at(addDays(e.date, r.int(35, 58)), f => { const cost = r2(p.list * .7 * r.int(5, 8)); ok(f, 'F-41', ap(m.v), { bukrs: '1000', lifnr: m.v.lifnr, bldat: f.date, budat: f.date, xblnr: `CN/${m.v.no += r.int(1, 5)}`, items: [{ hkont: ACC.scrap, kostl: QUALITY, wrbtr: cost, mwskz: m.v.mwskz, sgtxt: `Batch ${s.charg}, notification ${+q.qmnum}` }], sgtxt: `Batch ${s.charg}, notification ${+q.qmnum}` }); }); };
    if (!first) for (const d of [-74, -46]) W.lot(addDays(T, d + r.int(-3, 3)), p, n, { then: sold });
    // What is still needed for these lots comes in one batch
    at(T, e => W.fetch(e, m, lots * n * per, r.int(3, 5), null, { ...(s.out || { k: '' }), code: s.code, then: (f, g) => { s.receipt = g; s.charg = g.charg; } }), 9, 12); let d = addDays(T, 6); for (let k = 0; k < lots; k++, d = addDays(d, first ? r.int(4, 6) : r.int(6, 13))) W.lot(d, p, n, { then: sold });
    for (const d of [70, 104, 150]) W.lot(addDays(T, d + r.int(-4, 9)), p, n, { then: sold });
  });
}

/* A characteristic of a batch was rejected and the lot accepted all the same. The batch went into two production orders or more, pieces of these orders (serial numbers) were delivered to three customers or more, who got credit memos for poor quality, and the supplier has given no credit that names the batch or its notification */
function derive(sys) {
  const R = reader(sys), { db, q } = R;
  // Where the pieces went that were made with a batch, by the serial numbers and the document flow
  const trace = (m, charg) => {
    const orders = q(`SELECT "AUFNR" a,MIN("BUDAT_MKPF") d,MIN("MBLNR") b,MIN("MJAHR") y FROM "MSEG" WHERE "MANDT"='800' AND "MATNR"=? AND "WERKS"='1010' AND "CHARG"=? AND "BWART"='261' AND "AUFNR"<>'' GROUP BY 1 ORDER BY 2,1`, m, charg), out = new Map();
    for (const o of orders) for (const x of q(`SELECT DISTINCT h."LIEF_NR" v,h."DATUM" d,h."KUNDE" k FROM "SER05" s JOIN "OBJK" a ON a."MANDT"=s."MANDT" AND a."OBKNR"=s."OBKNR" JOIN "OBJK" b ON b."MANDT"=a."MANDT" AND b."EQUNR"=a."EQUNR" JOIN "SER01" h ON h."MANDT"=b."MANDT" AND h."OBKNR"=b."OBKNR" WHERE s."MANDT"='800' AND s."PPAUFNR"=? AND h."VBTYP"='J' ORDER BY 2,1`, o.a)) out.set(x.v, x);
    const flow = (v, ...t) => q(`SELECT DISTINCT "VBELN" v FROM "VBFA" WHERE "MANDT"='800' AND "VBELV"=? AND "VBTYP_N" IN (${t.map(() => '?').join()}) ORDER BY 1`, v, ...t).map(x => x.v), credits = []; for (const l of out.values()) for (const vf of flow(l.v, 'M')) for (const o of flow(vf, 'H', 'K')) { const k = db.one('VBAK', { VBELN: o }); for (const c of flow(o, 'O')) { const b = db.one('VBRK', { VBELN: c }); if (b && !b.FKSTO) credits.push({ v: c, d: b.FKDAT, net: b.NETWR, o, od: k.ERDAT, why: k.AUGRU, k: k.KUNNR, vf, l }); } } return { orders, out: [...out.values()], credits };
  };
  const lots = q(`SELECT l."PRUEFLOS" p,l."MATNR" m,l."CHARG" g,l."LIFNR" v,l."EBELN" o,l."MBLNR" b,l."MJAHR" y,l."BUDAT" d,u."KZART" ka,u."ZAEHLER" z,u."VCODE" code,u."VDATUM" ud,u."VNAME" who,x."VORGLFNR" vo,x."MERKNR" mk,x."MITTELWERT" mean,x."MBEWERTG" w FROM "QALS" l JOIN "QAVE" u ON u."MANDANT"=l."MANDANT" AND u."PRUEFLOS"=l."PRUEFLOS" LEFT JOIN "QAMR" x ON x."MANDANT"=l."MANDANT" AND x."PRUEFLOS"=l."PRUEFLOS" AND x."MBEWERTG"='R' WHERE l."MANDANT"='800' AND l."CHARG"<>'' AND u."VBEWERTUNG"='A' ORDER BY l."PRUEFLOS",x."MERKNR"`), seen = new Set(), own = new Set((bagOf(sys, 14).stories || []).filter(s => s.way === 'own').map(s => s.m.matnr));
  for (const l of lots) {
    const key = `${l.m}/${l.g}`, failed = l.w === 'R'; if (seen.has(key) || !failed && !own.has(l.m)) continue; seen.add(key); const T = trace(l.m, l.g), poor = T.credits.filter(c => c.why === '101'), who = new Set(poor.map(c => c.k)), name = l.m.replace(/^0+/, '');
    if (!failed) { if (who.size >= 3) R.decoy(KIND, 'transactions', key, `Machines with batch ${l.g} of ${name} came back from ${who.size} customers, but the batch passed every test. The fault was made in the own workshop`); continue; }
    const v = db.one('QAMV', { PRUEFLOS: l.p, VORGLFNR: l.vo, MERKNR: l.mk }), said = `${v.KURZTEXT} ${l.mean} instead of ${v.TOLERANZUN} to ${v.TOLERANZOB}`; if (T.orders.length < 2) continue;
    if (who.size < 3) { R.decoy(KIND, 'transactions', key, `Batch ${l.g} of ${name} was accepted with ${said}. ${T.credits.some(c => c.why === '104') ? 'What came back was damaged in transit' : 'It was used and nobody complained'}`); continue; }
    const asked = db.select('QMEL', { MATNR: l.m, CHARG: l.g, QMART: 'Q2' })[0], names = [l.g, ...(asked ? [String(+asked.QMNUM)] : [])], paid = ['BSIK', 'BSAK'].flatMap(t => db.select(t, { LIFNR: l.v, SHKZG: 'S', BLART: 'KG', BUDAT: { op: '>=', v: l.d } })).find(b => names.some(n => b.SGTXT.includes(n)));
    if (paid) { R.decoy(KIND, 'transactions', key, `Batch ${l.g} of ${name} was accepted with ${said} and ${who.size} customers sent machines back, but the supplier has given a credit for it: ${paid.BELNR} of ${paid.BUDAT}`); continue; }
    const steps = []; for (const o of T.orders.slice(0, 5)) steps.push([o.d, `AFKO:${o.a}`]); const shown = poor.slice(0, 6); for (const c of shown) steps.push([c.l.d, `LIKP:${c.l.v}`], [c.od, `VBAK:${c.o}`], [c.d, `VBRK:${c.v}`], [c.d, R.books('VBRK', c.v)?.step]); if (asked) steps.push([asked.QMDAT, `QMEL:${asked.QMNUM}`]);
    R.push(KIND, 'transactions', key, [`QAMR:${l.p}/${l.vo}/${l.mk}`, `QAVE:${l.p}/${l.ka}/${l.z}`, `MCH1:${l.m}/${l.g}`, ...steps.filter(x => x[1]).sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0).map(x => x[1])], poor.reduce((a, c) => a + c.net, 0), `Batch ${l.g} of ${name} from vendor ${l.v}: ${said}, accepted by ${l.who} on ${l.ud}. It went into ${T.orders.length} production orders, and ${who.size} customers got ${poor.length} credit memos for the machines. ${asked ? 'The supplier was told, but never gave a credit' : 'The supplier was never told'}`, 'QAMR-MBEWERTG, QAVE-VCODE, MSEG-CHARG, SER01, VBFA');
  }
}
const KIND = 'BAD_BATCH_NOT_CHARGED';

export default {
  needs: ['production', 'logistics', 'sales', 'office'], kinds: [KIND], master, opening, history, derive, tables,
  verify(sys, c, assert) {
    const X = bagOf(sys, 14); if (daysBetween(c.start, sys.now) < 700 || !sys.truth.length) return; const found = new Set(sys.truth.filter(t => t.kind === KIND).map(t => t.key)), alike = new Set(sys.truth.filter(t => t.kind === KIND + '_DECOY').map(t => t.key));
    assert.deepEqual(X.stories.filter(s => !(s.way === 'bad' ? found : alike).has(`${s.m.matnr}/${s.charg}`)).map(s => `${s.txt[0]} ${s.way} ${s.day} ${s.charg}`), [], 'every bad batch is found by its definition, and every good one has its explanation'); assert.equal(found.size, X.stories.filter(s => s.way === 'bad').length, 'no other batch is found');
  },
};
