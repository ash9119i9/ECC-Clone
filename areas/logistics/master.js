// Master data of logistics: forwarders and customs, delivery costs in the prices, sources with other units, batches, inspection plans, warehouse data.
import { ACC } from '../../setup/company.js';
import { addDays, fiscal, pad, r2, r3 } from '../../core/util.js';
import { put } from '../kit.js';
import { CHARACTERISTICS, WH, WH_LGORT, WH_PLANT } from './customizing.js';
// These files load the areas themselves, so they can only be fetched afterwards. They are there long before master() runs.
let creator, luw, REGION, gstCheck; import('../../setup/users.js').then(m => ({ creator, luw } = m)); import('../../setup/customizing.js').then(m => ({ REGION } = m)); import('../../setup/master.js').then(m => ({ gstCheck } = m));
const gcd = (a, b) => b ? gcd(b, a % b) : a, ratio = x => { const n = Math.round(x * 100), g = gcd(n, 100); return [n / g, 100 / g]; };

export function master(sys, c) { luw(sys, () => build(sys, c)); }
function build(sys, c) {
  const { db } = sys, r = sys.rng.fork('logistics master'), m = sys.master, on = addDays(c.start, -43), before = m.materials.filter(x => !x.from || x.from < addDays(c.start, -90));
  const next = (object, len = 10) => { const w = { OBJECT: object, SUBOBJECT: '', NRRANGENR: '01', TOYEAR: '0000' }, n = BigInt(db.one('NRIV', w).NRLEVEL) + 1n; db.update('NRIV', w, { NRLEVEL: n.toString().padStart(20, '0') }); return pad(n, len); };
  // Records that already are one of the known problems stay as they are
  const known = new Set(sys.truth.filter(t => t.sub === 'master').flatMap(t => t.key.split('+'))), vendors = new Map(m.vendors.map(v => [v.lifnr, v])), mats = new Map(m.materials.map(x => [x.matnr, x]));
  const L = sys.master.logistics = { units: [], batches: [], inspected: [], depot: [], negative: [] };

  // ---------- Forwarders, customs, insurance ----------
  const by = creator(c, r, on, 'master'), homeRegio = REGION[c.town];
  const vendor = (key, name, ort, pin, street, zterm) => {
    const lifnr = next('KREDITOR'), a = next('ADRNR'), kurz = name.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10), L1 = () => 'ABCDEFGHKLMNPRST'[r.int(0, 15)], s = `27${L1()}${L1()}${L1()}C${name[0].toUpperCase()}${pad(r.int(1, 9999), 4)}${L1()}1Z`, A36 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ', tax = s + A36[(A36.indexOf(gstCheck(s)) + r.int(1, 35)) % 36];
    db.insert('LFA1', { LIFNR: lifnr, ANRED: 'Company', KTOKK: 'ZSRV', LAND1: 'IN', NAME1: name, ORT01: ort, PSTLZ: pin, REGIO: REGION[ort] || homeRegio, STRAS: street, SORTL: kurz, MCOD1: name.toUpperCase().slice(0, 25).trim(), MCOD3: ort.toUpperCase(), SPRAS: 'E', ADRNR: a, ERDAT: on, ERNAM: by, STCD3: tax, STKZU: 'X' });
    db.insert('ADRC', { ADDRNUMBER: a, DATE_FROM: '00010101', DATE_TO: '99991231', TITLE: '0003', NAME1: name, CITY1: ort, POST_CODE1: pin, STREET: street, COUNTRY: 'IN', REGION: REGION[ort] || homeRegio, LANGU: 'E', SORT1: kurz, ADDR_GROUP: 'BP', MC_NAME1: name.toUpperCase().slice(0, 25).trim(), MC_CITY1: ort.toUpperCase(), DEFLT_COMM: 'LET', TIME_ZONE: 'INDIA', LANGU_CREA: 'E' });
    for (const bukrs of key === 'carrier' ? ['1000', '2000'] : ['1000']) db.insert('LFB1', { LIFNR: lifnr, BUKRS: bukrs, ERDAT: on, ERNAM: by, AKONT: ACC.vendor, ZTERM: zterm, ZWELS: 'T', ZUAWA: '012', REPRF: key === 'customs' ? 'X' : '' });
    db.insert('LFM1', { LIFNR: lifnr, EKORG: '1000', ERDAT: on, ERNAM: by, WAERS: 'INR', ZTERM: zterm, EKGRP: '004' });
    const bank = r.pick(db.select('BNKA', { BANKS: 'IN' }, { order: 'BANKL', fields: ['BANKL'] })); db.insert('LFBK', { LIFNR: lifnr, BANKS: 'IN', BANKL: bank.BANKL, BANKN: String(r.int(10, 98)) + pad(r.int(0, 999999999), 9), KOINH: name, BKONT: '11' });
    L[key] = lifnr;
  };
  vendor('forwarder', 'Samudrika Freight Forwarders P Ltd', 'Mumbai', '400' + r.int(10, 99) + '1', 'Dock Road 14, Ballard Estate', 'Z015'); vendor('carrier', 'Mahamarg Road Carriers', c.town, db.one('LFA1', { REGIO: homeRegio, LAND1: 'IN' })?.PSTLZ || '411001', 'Transport Nagar 7', 'Z030');
  vendor('customs', 'Customs House Nhava Sheva', 'Mumbai', '400707', 'Jawahar Customs House', '0001'); vendor('insurer', 'Dhruvtara General Insurance Ltd', 'Mumbai', '400001', 'Fort Chambers 3', 'Z015');

  // ---------- Freight, insurance and duty behind the price ----------
  const priced = s => db.one('A017', { KAPPL: 'M', KSCHL: 'PB00', LIFNR: s.lifnr, MATNR: s.matnr, EKORG: '1000', WERKS: s.werks, ESOKZ: s.esokz || '0', DATBI: '99991231' })?.KNUMH;
  const extra = (s, list) => { const knumh = priced(s); list.forEach(([k, kbetr, lifnr, abs], i) => db.insert('KONP', { KNUMH: knumh, KOPOS: i + 2, KAPPL: 'M', KSCHL: k, STFKZ: 'A', KRECH: abs || 'A', KBETR: kbetr, KONWA: abs ? 'INR' : '%', KPEIN: abs === 'C' ? 1 : 0, KMEIN: abs === 'C' ? s.meins || mats.get(s.matnr).meins : '', LIFNR: lifnr })); };
  for (const v of m.vendors.filter(v => v.group === 'ZIMP')) {
    const inco = db.one('LFM1', { LIFNR: v.lifnr, EKORG: '1000' })?.INCO1, duty = r.pick([75, 75, 100]); // FOB: we pay freight and insurance. CFR: insurance only. CIF: both are in the price.
    for (const s of m.sources.filter(s => s.lifnr === v.lifnr && s.esokz === '0')) extra(s, [...(inco === 'FOB' ? [['FRA1', r.int(30, 80), L.forwarder]] : []), ...(inco === 'CIF' ? [] : [['ZINS', r.pick([3, 4, 5]), L.insurer]]), ['JCDB', duty, L.customs], ['ZSWS', 100, L.customs]]);
  }
  const home = m.sources.filter(s => s.esokz === '0' && vendors.get(s.lifnr).group === 'ZDOM' && !vendors.get(s.lifnr).avoid);
  for (const s of home) if (r.chance(0.085)) extra(s, [mats.get(s.matnr).meins === 'KG' && r.chance(0.6) ? ['FRC1', r.int(80, 260) / 100, L.carrier, 'C'] : ['FRA1', r.int(12, 40), L.carrier]]);

  // ---------- Bought in tonnes, cartons or by weight, stocked in kilos or pieces ----------
  const marm = matnr => Object.fromEntries(db.select('MARM', { MATNR: matnr }).map(x => [x.MEINH, x])), buyer = creator(c, r, on, 'buyer'), taken = new Set(db.select('EINA', {}, { fields: ['LIFNR', 'MATNR'] }).map(x => x.LIFNR + x.MATNR)), sellers = x => m.sources.filter(s => s.esokz === '0' && s.werks === x.werks[0] && !known.has(s.lifnr) && vendors.get(s.lifnr).group === 'ZDOM' && !vendors.get(s.lifnr).avoid && vendors.get(s.lifnr).from < c.start && mats.get(s.matnr).matkl === x.matkl).map(s => s.lifnr);
  const info = x => { // one info record with its price. price is in INR for one price unit bprme
    const infnr = next('INFOSATZ'), knumh = next('KONH'), v = vendors.get(x.lifnr), mm = mats.get(x.matnr), werks = x.werks, meins = x.meins, same = m.sources.find(s => s.lifnr === x.lifnr && s.werks === werks), mwskz = same?.mwskz || v.taxCode || 'G1', plifz = r.pick([5, 7, 10, 14, 21]);
    db.insert('EINA', { INFNR: infnr, MATNR: x.matnr, MATKL: mm.matkl, LIFNR: x.lifnr, ERDAT: x.on || on, ERNAM: buyer, MEINS: meins, UMREZ: x.umrez, UMREN: x.umren || 1, LMEIN: mm.meins, URZLA: 'IN', MAHN1: 5, MAHN2: 10, MAHN3: 15 });
    db.insert('EINE', { INFNR: infnr, EKORG: '1000', ESOKZ: '0', WERKS: werks, ERDAT: x.on || on, ERNAM: buyer, EKGRP: mm.ekgrp, WAERS: 'INR', NORBM: x.lot, APLFZ: plifz, UEBTO: c.rules.overDelivery, NETPR: x.price, PEINH: 1, BPRME: x.bprme, BPUMZ: x.bpumz || 1, BPUMN: x.bpumn || 1, EFFPR: x.price, PRDAT: '99991231', WEBRE: v.webre, MWSKZ: mwskz, MTXNO: 'X' });
    db.insert('A017', { KAPPL: 'M', KSCHL: 'PB00', LIFNR: x.lifnr, MATNR: x.matnr, EKORG: '1000', WERKS: werks, ESOKZ: '0', DATBI: '99991231', DATAB: x.on || on, KNUMH: knumh }); db.insert('KONH', { KNUMH: knumh, ERNAM: buyer, ERDAT: x.on || on, KVEWE: 'A', KOTABNR: 17, KAPPL: 'M', KSCHL: 'PB00', VAKEY: x.lifnr + x.matnr + '1000' + werks + '0', DATAB: x.on || on, DATBI: '99991231' });
    db.insert('KONP', { KNUMH: knumh, KOPOS: 1, KAPPL: 'M', KSCHL: 'PB00', STFKZ: 'A', KRECH: 'C', KBETR: x.price, KONWA: 'INR', KPEIN: 1, KMEIN: x.bprme, KUMZA: 1, KUMNE: 1, MEINS: mm.meins }); taken.add(x.lifnr + x.matnr);
    const s = { ...x, infnr, mwskz, plifz, webre: v.webre, esokz: '0' }; L.units.push(s); return s;
  };
  const wanted = Math.round(m.sources.length * (0.12 + r.next() * 0.025)), list = r.shuffle(before.filter(x => ['01001', '01002', '01003', '01005', '02005', '02006', '03001'].includes(x.matkl) && x.werks[0] !== '2010' && !known.has(x.matnr))); let n = 0;
  for (const x of [...list, ...list, ...list]) {
    if (n >= wanted) break; const lifnr = r.pick([...new Set(sellers(x))].filter(v => !taken.has(v + x.matnr)).concat('')); if (!lifnr) continue; const u = marm(x.matnr), base = { lifnr, matnr: x.matnr, werks: x.werks[0] }, off = r.int(94, 109) / 100;
    if (x.meins === 'KG') { const per = r.chance(0.6); if (!u.TO) db.insert('MARM', { MATNR: x.matnr, MEINH: 'TO', UMREZ: 1000, UMREN: 1 }); info({ ...base, meins: 'TO', umrez: 1000, bprme: per ? 'KG' : 'TO', bpumz: per ? 1000 : 1, price: r2(x.price * off * (per ? 1 : 1000)), lot: r.pick([0.5, 1, 1.5, 2, 3]), step: 0.25 }); }
    else if (x.matkl === '01003') { // castings: ordered by the piece, paid by weight
      const kg = db.one('MARA', { MATNR: x.matnr }).NTGEW; if (!(kg > 1)) continue; const [z, k] = ratio(kg); if (z > 99999) continue; if (!u.KG) db.insert('MARM', { MATNR: x.matnr, MEINH: 'KG', UMREZ: k, UMREN: z }); info({ ...base, meins: 'EA', umrez: 1, bprme: 'KG', bpumz: z, bpumn: k, price: r2(x.price * off / kg), lot: x.lot, step: 1 }); }
    else if (x.meins === 'L') { if (!u.DR) db.insert('MARM', { MATNR: x.matnr, MEINH: 'DR', UMREZ: 210, UMREN: 1 }); const per = r.chance(0.5); info({ ...base, meins: 'DR', umrez: 210, bprme: per ? 'L' : 'DR', bpumz: per ? 210 : 1, price: r2(x.price * off * (per ? 1 : 210)), lot: r.int(1, 3), step: 1 }); }
    else { const k = u.KAR?.UMREZ || r.pick([25, 50, 100]); if (!u.KAR) db.insert('MARM', { MATNR: x.matnr, MEINH: 'KAR', UMREZ: k, UMREN: 1 }); const per = r.chance(0.5) && x.price >= 5; info({ ...base, meins: 'KAR', umrez: k, bprme: per ? 'EA' : 'KAR', bpumz: per ? k : 1, price: r2(x.price * off * (per ? 1 : k)), lot: Math.max(1, Math.round(x.lot / k)), step: 1 }); }
    n++;
  }
  if (!db.count('T006', { MSEHI: 'DR' })) { db.insert('T006', { MSEHI: 'DR', DIMID: 'AAAADL', ZAEHL: 1, NENNR: 1, ISOCODE: 'DR', KZEX3: 'X', KZEX6: 'X' }); db.insert('T006A', { SPRAS: 'E', MSEHI: 'DR', MSEH3: 'DR', MSEH6: 'DR', MSEHT: 'Drum', MSEHL: 'Drum' }); }
  // A few records with a slip: the price of a kilo typed in for a tonne (or the other way round), or the wrong number of pieces in a carton
  const bad = r.int(2, 4); L.wrong = []; for (const x of r.shuffle(list)) {
    if (L.wrong.length >= bad) break; const lifnr = r.pick([...new Set(sellers(x))].filter(v => !taken.has(v + x.matnr)).concat('')), u = marm(x.matnr); if (!lifnr) continue; const base = { lifnr, matnr: x.matnr, werks: x.werks[0], step: 1, bad: true };
    if (x.meins === 'KG' && u.TO) L.wrong.push(r.chance(0.6) ? info({ ...base, meins: 'TO', umrez: 1000, bprme: 'TO', price: x.price, lot: 1, right: r2(x.price * 1000) }) : info({ ...base, meins: 'TO', umrez: 1000, bprme: 'KG', bpumz: 1, price: x.price, lot: 1, right: r2(x.price * 1000) }));
    else if (x.meins === 'EA' && u.KAR?.UMREZ >= 50) L.wrong.push(info({ ...base, meins: 'KAR', umrez: u.KAR.UMREZ / 10, bprme: 'KAR', price: r2(x.price * u.KAR.UMREZ), lot: Math.max(1, Math.round(x.lot / u.KAR.UMREZ)), right: r2(x.price * u.KAR.UMREZ) }));
  }
  L.units = L.units.filter(u => !u.bad);
  // Another carton size at another supplier is no mistake: the price of a piece stays the same
  L.odd = []; for (const x of r.shuffle(list)) { if (L.odd.length >= 2) break; const u = marm(x.matnr), lifnr = r.pick([...new Set(sellers(x))].filter(v => !taken.has(v + x.matnr)).concat('')); if (!lifnr || !u.KAR || x.meins !== 'EA') continue; const k = u.KAR.UMREZ === 100 ? 50 : u.KAR.UMREZ * 2; L.odd.push(info({ lifnr, matnr: x.matnr, werks: x.werks[0], meins: 'KAR', umrez: k, bprme: 'KAR', price: r2(x.price * k * 0.99), lot: Math.max(1, Math.round(x.lot / k)), step: 1 })); }

  // ---------- Automatic orders are allowed for some suppliers and materials ----------
  L.auto = r.shuffle(home.filter(s => s.werks !== '2010' && !known.has(s.lifnr) && !known.has(s.matnr) && !(s.from >= c.start) && !(mats.get(s.matnr).from >= c.start) && !(vendors.get(s.lifnr).from >= c.start))).slice(0, 34);
  for (const s of L.auto) { db.update('LFM1', { LIFNR: s.lifnr, EKORG: '1000' }, { KZAUT: 'X' }); db.update('MARC', { MATNR: s.matnr, WERKS: s.werks }, { KAUTB: 'X' }); }

  // ---------- Batches ----------
  // Bought on consignment stays without: those withdrawals name no batch
  const consigned = new Set(m.sources.filter(s => s.esokz === '2').map(s => s.matnr)), choose = (groups, k, ok = () => true) => r.shuffle(before.filter(x => groups.includes(x.matkl) && !known.has(x.matnr) && !L.wrong.some(w => w.matnr === x.matnr) && !consigned.has(x.matnr) && ok(x))).slice(0, k);
  for (const [groups, k, days] of [[['01001', '01002'], r.int(5, 7), [0]], [['01005'], r.int(5, 6), [360, 540, 720]], [['02006'], r.int(3, 4), [540, 720, 1080]]]) for (const x of choose(groups, k)) {
    const life = r.pick(days); db.update('MARA', { MATNR: x.matnr }, { XCHPF: 'X', MHDHB: life, MHDRZ: life ? 60 : 0 }); for (const w of x.werks) db.update('MARC', { MATNR: x.matnr, WERKS: w }, { XCHPF: 'X' }); L.batches.push(x.matnr); }

  // ---------- Inspection of purchased goods ----------
  const plans = { '01001': ['HARDNESS', 'DIAMETER', 'TENSILE'], '01003': ['HARDNESS', 'DIAMETER'], '01005': ['SHOREA', 'DIAMETER'] };
  [...choose(['01001'], 3, x => x.werks.includes('1010')), ...choose(['01003'], 6, x => x.werks.includes('1010')), ...choose(['01005'], 3, x => x.werks.includes('1010'))].forEach((x, i) => {
    const nr = pad(100 + i, 8), key = { PLNTY: 'Q', PLNNR: nr }, d = addDays('20150601', r.int(0, 2500)), q = creator(c, r, d, 'quality'); L.inspected.push(x.matnr); db.update('MARC', { MATNR: x.matnr, WERKS: '1010' }, { QMATV: 'X', SSQSS: '' });
    db.insert('QMAT', { ART: '01', MATNR: x.matnr, WERKS: '1010', PPL: 'X', MER: 'X', INSMK: 'X', APA: 'X', AKTIV: 'X', MPDAU: r.pick([1, 2, 3]) });
    db.insert('PLKO', { ...key, PLNAL: '01', ZAEHL: 1, DATUV: d, ANDAT: d, ANNAM: q, VERWE: '5', WERKS: '1010', STATU: '4', PLNME: x.meins, LOSBS: 99999999, KTEXT: 'Incoming ' + x.txt.slice(0, 31) }); db.insert('MAPL', { MATNR: x.matnr, WERKS: '1010', ...key, PLNAL: '01', ZKRIZ: 1, ZAEHL: 1, DATUV: d, ANDAT: d, ANNAM: q });
    db.insert('PLPO', { ...key, PLNKN: 1, ZAEHL: 1, DATUV: d, ANDAT: d, ANNAM: q, VORNR: '0010', STEUS: 'QM01', WERKS: '1010', LTXA1: 'Check on arrival', MEINH: x.meins, UMREN: 1, UMREZ: 1, BMSCH: 1 });
    plans[x.matkl].forEach((k, j) => { const [, text, unit, lo, hi] = CHARACTERISTICS.find(z => z[0] === k); db.insert('PLMK', { ...key, PLNKN: 1, KZEINSTELL: '', MERKNR: (j + 1) * 10, ZAEHL: 1, GUELTIGAB: d, ERSTELLER: q, ERSTELLDAT: d, QPMK_REF: '', QPMK_ZAEHL: '1010', VERWMERKM: k, MKVERSION: '000001', KURZTEXT: text, STELLEN: 2, MASSEINHSW: unit, TOLERANZOB: hi, TOLOBNI: 'X', TOLERANZUN: lo, TOLUNNI: 'X' }); });
  });

  // ---------- Finished goods and materials at the depot ----------
  const per = fiscal(addDays(c.start, -1));
  for (const x of r.shuffle(before.filter(x => x.type === 'FERT')).slice(0, r.int(7, 9))) {
    const from = db.one('MARC', { MATNR: x.matnr, WERKS: '1010' }), val = db.one('MBEW', { MATNR: x.matnr, BWKEY: '1010', BWTAR: '' }); if (!from || !val) continue;
    if (!db.count('MARC', { MATNR: x.matnr, WERKS: '1020' })) { const { MANDT, ...copy } = from; db.insert('MARC', { ...copy, WERKS: '1020', BESKZ: 'F', SOBSL: '40', DZEIT: 0, PLIFZ: 3, LGFSB: '0002', LGPRO: '' }); }
    put(sys, 'MARD', { MATNR: x.matnr, WERKS: '1020', LGORT: '0002', PSTAT: 'L', ERSDA: on, LFGJA: per.gjahr, LFMON: per.monat }); if (!db.count('MBEW', { MATNR: x.matnr, BWKEY: '1020' })) { const { MANDT, ...copy } = val; db.insert('MBEW', { ...copy, BWKEY: '1020', LBKUM: 0, SALK3: 0, SALKV: 0 }); }
    L.depot.push(x.matnr);
  }
  for (const x of r.shuffle(before.filter(x => x.type === 'ERSA' && x.werks.includes('1020') && !L.batches.includes(x.matnr))).slice(0, 2)) { db.update('MARC', { MATNR: x.matnr, WERKS: '1020' }, { XMCNG: 'X' }); L.negative.push(x.matnr); }
  for (const [i, x] of ['A', 'B', 'C'].entries()) for (const w of ['1010', '1020']) db.update('MARC', { WERKS: w, MAABC: x }, { ABCIN: 'ABC'[i] });

  // ---------- Warehouse views of the maintenance stores ----------
  let shelf = 0; for (const x of m.materials) if (db.count('MARD', { MATNR: x.matnr, WERKS: WH_PLANT, LGORT: WH_LGORT })) warehouseView(db, x, ++shelf);
}
// Small parts lie on fixed shelves in type 002, the others get any free rack in 001.
export function warehouseView(db, x, i) {
  const small = x.price < 250; if (db.count('MLGN', { MATNR: x.matnr, LGNUM: WH })) return; db.insert('MLGN', { MATNR: x.matnr, LGNUM: WH, LTKZE: small ? '002' : '001', LTKZA: small ? '002' : '001', LVSME: x.meins });
  if (small) db.insert('MLGT', { MATNR: x.matnr, LGNUM: WH, LGTYP: '002', LGPLA: 'S-' + pad((i - 1) % 60 + 1, 3) });
}
