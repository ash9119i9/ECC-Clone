// The fixed assets of company 3000 in Hamburg: a small office and a service workshop. Calendar year (K4), euro, own chart of depreciation, own controlling area.
import { addDays, fiscal, pad, r2, weekday } from '../../core/util.js';
import { ACC } from '../../setup/company.js';
import { acc, lines, put } from '../kit.js';
import { ASSET_ACCOUNTS, CLASS, CLASSES } from './data.js';
import { monthNo, schedule } from './assets.js';

export const DE = '3000', CHART_DE = 'RPDE'; const PERIV = 'K4', E = { SPRAS: 'E' };
export const here = db => db.count('T001', { BUKRS: DE }) > 0; // only when the finance area is part of the build
// class: life in years for the books and the tax balance sheet (the usual German tables), and for cost accounting
const LIFE = { 2000: [10, 8], 3000: [13, 10], 3100: [6, 5], 3200: [3, 4], 3300: [10, 6], 5000: [0, 0], 6000: [3, 5] };
// class|text|maker|serial number|cost centre|in use since (from, to)|low|high in EUR|pieces
const OLD = lines(`2000|Pump test bench PT-40|Prüfwerk Nord|X|301100|2019|2021|21000|33000|1
2000|Vibration analyser VA-3|Messtechnik Altona|X|301200|2020|2022|6200|9400|1
2000|Laser alignment set LX-2|Messtechnik Altona|X|301200|2021|2023|7100|9800|1
2000|Mobile gantry crane 1 t|Hebezeug Wandsbek||301100|2017|2020|3900|5800|1
2000|High pressure cleaner HD-12|Prüfwerk Nord|X|301100|2020|2022|1900|2900|1
3000|Office desks and cabinets, 6 places|Kontor Möbelbau||309100|2018|2020|7200|10400|1
3000|Office desks, sales room|Kontor Möbelbau||302100|2020|2022|2600|4100|1
3000|Meeting room table and chairs|Kontor Möbelbau||309100|2018|2021|3100|4700|1
3000|Shelving for spare parts|Lagertechnik Süderelbe||301100|2017|2020|4800|7600|1
3000|Workbenches, 4 pieces|Lagertechnik Süderelbe||301100|2018|2021|3300|5200|1
3000|Fitted kitchen|Kontor Möbelbau||309100|2018|2020|4100|6200|1
3100|Estate car, sales|Hansa Mobil|X|302100|2019|2019|27500|33500|1
3100|Passenger car, management|Hansa Mobil|X|309100|2021|2022|38500|47500|1
3200|Laptop 14 inch|Nordrechner|X|309100|2021|2022|1150|1650|1
3200|Laptop 14 inch|Nordrechner|X|302100|2021|2023|1150|1650|1
3200|Laptop 14 inch|Nordrechner|X|302100|2022|2023|1150|1650|1
3200|Rugged notebook for field service|Nordrechner|X|301200|2022|2023|1900|2600|1
3200|Rugged notebook for field service|Nordrechner|X|301200|2022|2023|1900|2600|1
3200|File server|Nordrechner|X|309100|2021|2022|4200|6900|1
3200|Colour printer A3|Nordrechner|X|309100|2020|2022|1300|2400|1
3300|Telephone system|Fernsprech Elbe|X|309100|2018|2020|3400|5600|1
3300|Projector|Fernsprech Elbe|X|309100|2019|2021|950|1500|1
5000|Monitors 24 inch|Nordrechner||309100|2023|2023|180|320|6
5000|Office chairs|Kontor Möbelbau||309100|2023|2023|210|390|5
6000|Service planning software, licence|Hafenlogik||301200|2022|2023|7800|12500|1
6000|Drawing viewer licences|Hafenlogik||301100|2021|2022|1400|2300|1`).map(asset);
// In the first eleven months of the system, and in the two years: the same, with the day in front
const FIRST = lines(`20240318|3200|Laptop 14 inch|Nordrechner|X|309100|||1200|1700|1
20240912|2000|Thermal camera TK-5|Messtechnik Altona|X|301200|||3800|5400|1`).map(([d, ...x]) => ({ ...asset(x), day: d }));
const NEW = lines(`20250120|3200|Laptop 14 inch|Nordrechner|X|302100|||1250|1750|1
20250311|5000|Monitors 27 inch|Nordrechner||302100|||220|380|4
20250506|3100|Estate car, sales|Hansa Mobil|X|302100|||31500|38500|1
20250917|2000|Ultrasonic thickness gauge UD-2|Messtechnik Altona|X|301200|||2400|3900|1
20251119|3200|Rugged notebook for field service|Nordrechner|X|301200|||2000|2700|1
20260218|3000|Height-adjustable desks, 3 places|Kontor Möbelbau||309100|||2700|3900|1
20260422|6000|Remote support software, licence|Hafenlogik||301200|||3600|5900|1
20260616|5000|Tool cases|Lagertechnik Süderelbe||301200|||260|540|5
20260915|3200|Laptop 14 inch|Nordrechner|X|309100|||1300|1800|1`).map(([d, ...x]) => ({ ...asset(x), day: d }));
function asset([k, txt50, herst, ser, kostl, y1, y2, lo, hi, menge]) { return { k: +k, anlkl: CLASS[k].anlkl, txt50, herst, ser, kostl: acc(kostl), y1: +y1, y2: +y2, lo: +lo, hi: +hi, menge: +menge }; }
// Price and number of one asset. Low value assets of one kind stand on one number with their quantity.
const make = (r, x) => { const price = Math.round((x.lo + r.next() * (x.hi - x.lo)) * 100 / 5) * 5 / 100; return { ...x, value: r2(price * x.menge), sernr: x.ser ? `${r.pick(['SN', 'H', ''])}${r.int(100000, 9999999)}` : '' }; };
// The tables give a high pressure cleaner 8 years and a crane that does not run on rails 14
const lifeOf = x => /pressure cleaner/.test(x.txt50) ? 8 : /gantry crane/.test(x.txt50) ? 14 : LIFE[x.k][0];
const master1 = x => ({ bukrs: DE, ...(lifeOf(x) !== LIFE[x.k][0] && { terms: { '01': { ndjar: lifeOf(x) }, 15: { ndjar: lifeOf(x) } } }), anlkl: x.anlkl, txt50: x.txt50, herst: x.herst, sernr: x.sernr, kostl: x.kostl, menge: x.k === 5000 ? x.menge : 0 });

// ---------- Settings
export function customizing(sys, { by, day }) {
  const { db } = sys; if (!here(db)) return;
  put(sys, 'T096', { AFAPL: CHART_DE, BPLAKT: 'X', AFAPLO: '0DE' });
  for (const [a, short, text, gl] of [['01', 'Book', 'Book depreciation, commercial law', '1'], ['15', 'Tax', 'Tax balance sheet', '0'], ['20', 'Cost acctg', 'Cost accounting depreciation', '0']]) {
    const main = a === '01'; put(sys, 'T093', { AFAPL: CHART_DE, AFABER: a, XSTORE: 'X', BUHBKT: gl, AFABEO: 'X', VZANSW: '+', VZREST: '0', VZNAFA: '-', VZSAFA: '0', VZAAFA: '-', VZINVZ: '0', VZAWMA: '0', VZINDW: '0', VZINDA: '0', VZZINS: '0', VIEW0: 1, VIEW1: main ? 1 : 0 });
    put(sys, 'T093A', { AFAPL: CHART_DE, AFABE: a, WRTAFB: main ? '00' : '01', PARAFB: '00', XWRTID: main ? '' : 'X', CURTP: '10' }); put(sys, 'T093T', { ...E, AFAPL: CHART_DE, AFABER: a, AFBKTX: short, AFBTXT: text });
    put(sys, 'T093B', { BUKRS: DE, AFABE: a, WAERS: 'EUR', RUNDEN: 0, GWGWRT: 800, GWGBST: 800, ABGJA: 2023, AFRHY: 1, PERIV });
  }
  put(sys, 'T093C', { BUKRS: DE, BUKRSN: DE, PERIV, MONMIT: 15, DATUM: '20231231', AFAPL: CHART_DE, XANUEB: 0, LGJAHR: 2023, AFBLRT: 'AF', APERBLRT: 'AA', MWSKZVA: 'V0', MWSKZAA: 'A0' }); put(sys, 'T093D', { BUKRS: DE, AFABER: '01', AFBRHY: 1, AFBKST: 'X', AFBAUF: 'X', AFBLPE: 12, AFBLGJ: 2023, AFBANZ: 1, STATUS: 0 });
  for (const [k, text] of [['LINA', 'Straight-line over life to book value zero'], ['GWG', 'Low value assets, 100 % at once']]) { put(sys, 'T090NA', { AFAPL: CHART_DE, AFASL: k, XAKTIV: 'X', ANHWSL: '' }); put(sys, 'T090NAT', { ...E, AFAPL: CHART_DE, AFASL: k, AFATXT: text }); }
  for (const [k, [life, cost]] of Object.entries(LIFE)) for (const a of ['01', '15', '20']) put(sys, 'ANKB', { ANLKL: CLASS[k].anlkl, AFAPL: CHART_DE, AFABE: a, BDATU: '99991231', ADATU: '19000101', ERNAM: by, ERDAT: day, AFASL: life ? 'LINA' : 'GWG', NDJAR: a === '20' ? cost : life, NDPER: life ? 0 : 1, NAPRZ: 0, XGWGK: life ? 0 : 1 });
  // Number ranges like those of company 2000, and depreciation as a cost in this controlling area
  for (const n of db.select('NRIV', { OBJECT: ['ANLAGENNUM', 'RF_BELEG'], SUBOBJECT: '2000' }, { order: 'OBJECT, NRRANGENR, TOYEAR' })) if (!db.count('NRIV', { OBJECT: n.OBJECT, SUBOBJECT: DE, NRRANGENR: n.NRRANGENR })) db.insert('NRIV', { ...n, SUBOBJECT: DE, NRLEVEL: pad(0, 20) });
  const kokrs = db.one('TKA02', { BUKRS: DE }).KOKRS; for (const [, , , expense] of ASSET_ACCOUNTS) if (expense) { const k = db.one('CSKB', { KOKRS: '1000', KSTAR: acc(expense) }); if (k && !db.count('CSKB', { KOKRS: kokrs, KSTAR: k.KSTAR })) db.insert('CSKB', { ...k, KOKRS: kokrs, DATAB: '20240101', ERSDA: day, USNAM: by }); }
}

// A car dealer who sells the new car and takes the old one, and the right to keep assets for the head of accounting.
export function master(sys) {
  const { db } = sys; if (!here(db)) return; const F = sys.master.finance, r = sys.rng.fork('controlling/germany/master'), [head] = sys.users.by.de_head, name = 'Autohaus Oortkaten GmbH', from = '20240212', key = name.toUpperCase().slice(0, 10);
  const next = (OBJECT, NRRANGENR) => { const k = { OBJECT, NRRANGENR }, n = pad(+db.one('NRIV', k).NRLEVEL + 1, 10); db.update('NRIV', k, { NRLEVEL: pad(n, 20) }); return n; };
  const adr = next('ADRNR', '01'), at = { NAME1: name, SORTL: key, MCOD1: name.toUpperCase(), ADRNR: adr, ERDAT: from, ERNAM: head, STRAS: `Gewerbering ${r.int(2, 180)}`, STCEG: vatId(r) }, bank = { BANKN: String(r.int(1, 9)) + pad(r.int(0, 99999999), 8), KOINH: name };
  const v = F.vendors.find(x => /Systemhaus/.test(x.name)), k = F.customers.find(x => x.land === 'DE' && x.from < from), old = db.one('LFA1', { LIFNR: v.id }), place = { ORT01: old.ORT01, PSTLZ: old.PSTLZ, MCOD3: old.MCOD3, TELF1: old.TELF1.split(' ')[0] + ` ${r.int(200000, 989999)}` };
  const lifnr = next('KREDITOR', '02'), kunnr = next('DEBITOR', '05'), copy = (t, w, x) => { for (const row of db.select(t, w)) db.insert(t, { ...row, ...x }); };
  copy('LFA1', { LIFNR: v.id }, { ...at, ...place, LIFNR: lifnr }); copy('LFB1', { LIFNR: v.id, BUKRS: DE }, { LIFNR: lifnr, ERDAT: from, ERNAM: head, ZTERM: 'Z015', ZWELS: 'U' }); copy('LFBK', { LIFNR: v.id }, { ...bank, LIFNR: lifnr });
  copy('KNA1', { KUNNR: k.id }, { ...at, ...place, KUNNR: kunnr }); copy('KNB1', { KUNNR: k.id, BUKRS: DE }, { KUNNR: kunnr, ERDAT: from, ERNAM: head, ZTERM: 'Z015' }); copy('KNBK', { KUNNR: k.id }, { ...bank, KUNNR: kunnr });
  copy('ADRC', { ADDRNUMBER: old.ADRNR }, { ADDRNUMBER: adr, NAME1: name, STREET: at.STRAS, SORT1: key, TEL_NUMBER: place.TELF1, MC_NAME1: name.toUpperCase(), MC_STREET: at.STRAS.toUpperCase() });
  for (const [cls, id, tcode, tab, t] of [['KRED', lifnr, 'FK01', 'LFA1', '1412'], ['DEBI', kunnr, 'FD01', 'KNA1', '1431']]) { const nr = next('AENDBELEG', '01'); db.insert('CDHDR', { OBJECTCLAS: cls, OBJECTID: id, CHANGENR: nr, USERNAME: head, UDATE: from, UTIME: t + r.int(10, 59), TCODE: tcode, CHANGE_IND: 'I', LANGU: 'D' }); db.insert('CDPOS', { OBJECTCLAS: cls, OBJECTID: id, CHANGENR: nr, TABNAME: tab, TABKEY: db.mandt + id, FNAME: 'KEY', CHNGIND: 'I' }); }
  const role = 'Z_DE_FI_ASSET', x = db.select('AGR_1251', { AGR_NAME: role, OBJECT: 'S_TCODE' }, { limit: 1 })[0]; if (x) { const on = db.select('AGR_USERS', { UNAME: head }, { limit: 1 })[0]; db.insert('AGR_USERS', { ...on, AGR_NAME: role }); put(sys, 'UST04', { BNAME: head, PROFILE: x.AUTH.slice(0, 10) }); sys.agrCache.clear(); }
  const seller = w => F.vendors.find(v => w.test(v.name) && v.land === 'DE'); sys.master.germany = { head, dealer: { lifnr, kunnr, name }, sellers: { 3100: { id: lifnr }, 2000: seller(/Werkzeughandel/), 5000: seller(/Bürobedarf/), 3000: seller(/Bürobedarf/) }, other: v };
}
// Tax number of the right shape with a wrong check digit (ISO 7064, mod 11,10), so it cannot belong to a real firm.
function vatId(r) { const d = String(r.int(1, 9)) + pad(r.int(0, 9999999), 7); let p = 10; for (const x of d) { const s = (+x + p) % 10 || 10; p = 2 * s % 11; } return 'DE' + d + ((11 - p) % 10 + r.int(1, 9)) % 10; }

// ---------- Before the two years: taken over on 31 December 2023, depreciated every month since
// Returns the monthly runs as [date, run], so that the caller can put them between its own.
export function opening(sys, must) {
  const { db } = sys; if (!here(db)) return []; const r = sys.rng.fork('controlling/germany/opening'), { head } = sys.master.germany, run = (t, date, p, user = sys.users.batch, time = '183000') => must(sys.run(t, { user, date, time }, p)), out = [], entered = '20231127';
  OLD.forEach((o, i) => {
    let day = addDays(`${r.int(o.y1, o.y2)}0101`, r.int(10, 340)); while (weekday(day) % 6 === 0) day = addDays(day, 1); const x = make(r, o), f = fiscal(day, PERIV);
    const upTo = area => { const L = (area === '20' ? LIFE[x.k][1] : lifeOf(x)) * 12 || 1, t = { L, rate: 0, f: 1, s: monthNo(f.gjahr, f.monat) }; let a = 0; for (let y = +f.gjahr; y <= 2023; y++) a = r2(a + schedule(t, y, { cost: y === +f.gjahr ? 0 : x.value, acc: a }, y === +f.gjahr ? [{ p: +f.monat, amt: x.value }] : [])[12]); return a; };
    run('AS91', '20231231', { ...master1(x), invnr: x.k < 5000 ? `HH-${pad(i + 1, 3)}` : '', aktiv: day, year: '2023', cost: x.value, ivdat: x.k < 5000 ? '20231114' : '', on: addDays(entered, i % 4), by: head, acc: { '01': upTo('01'), 15: upTo('15'), 20: upTo('20') } }, sys.users.batch, '181500');
  });
  run('OASV', '20231231', { bukrs: DE, budat: '20231231', offset: [{ hkont: ACC.retained, share: 1 }] }); run('AJRW', '20240101', { bukrs: DE, gjahr: '2024' }, sys.users.batch, '001000');
  for (const o of FIRST) out.push([o.day, () => {
    const x = make(r, o), a = run('AS01', o.day, { ...master1(x), invnr: 'HH-' + pad(OLD.length + FIRST.indexOf(o) + 1, 3) }, head, '104000'); run('ABZON', o.day, { ...a, bukrs: DE, wrbtr: x.value, budat: o.day, text: x.txt50 }, head, '104500');
    run('FB50', o.day, { bukrs: DE, budat: o.day, text: 'Payment of ' + x.txt50.slice(0, 14), items: [{ hkont: acc(199990), shkzg: 'S', wrbtr: x.value }, { hkont: ACC.bank, shkzg: 'H', wrbtr: x.value }] }, head, '111500');
  }]);
  for (let m = 1; m <= 11; m++) { const d = addDays(`2024${pad(m + 1, 2)}01`, -1); out.push([d, () => run('AFAB', d, { bukrs: DE, gjahr: '2024', peraf: m }, sys.users.batch, '233500')]); }
  return out;
}

// ---------- The two years
const CLOSED = new Set(['20250418', '20250421', '20250529', '20250609', '20260403', '20260406', '20260514', '20260525']), FIXED = new Set(['0101', '0501', '1003', '1031', '1224', '1225', '1226', '1231']);
const deDay = d => { while (weekday(d) % 6 === 0 || FIXED.has(d.slice(4)) || CLOSED.has(d)) d = addDays(d, 1); return d; };
export function history(h) {
  const { sys, c, q, last, U, run } = h, { db } = sys; if (!here(db)) return; const r = h.rng.fork('germany'), { head, dealer, sellers, other } = sys.master.germany, time = () => pad(r.int(9, 16), 2) + pad(r.int(0, 59), 2) + pad(r.int(0, 59), 2), at = (d, t, fn) => { if (d >= c.start && d <= last) q.push(d, t, fn); };
  let tag = OLD.length + FIRST.length, plate = 0;
  for (let d = c.start.slice(0, 6) + '01'; d <= last;) {
    const next = addDays(d.slice(0, 6) + '28', 5).slice(0, 6) + '01', y = d.slice(0, 4), m = +d.slice(4, 6); at(addDays(next, -1), '233500', e => run(e, 'AFAB', U.batch, { bukrs: DE, gjahr: y, peraf: m }));
    if (m === 1) { at(d, '001500', e => run(e, 'AJRW', U.batch, { bukrs: DE, gjahr: y })); at(deDay(y + '0116'), '143000', e => run(e, 'AJAB', head, { bukrs: DE, gjahr: String(y - 1) })); }
    d = next;
  }
  const inUse = (k, text) => db.query(`SELECT a."ANLN1" anln1, a."ANLN2" anln2, a."TXT50" txt50, v."KANSW"+v."KNAFA"+v."NAFAG" book FROM "ANLA" a JOIN "ANLC" v ON v."MANDT"=a."MANDT" AND v."BUKRS"=a."BUKRS" AND v."ANLN1"=a."ANLN1" AND v."ANLN2"=a."ANLN2" AND v."AFABE"='01' WHERE a."BUKRS"=? AND a."ANLKL"=? AND a."TXT50" LIKE ? AND a."DEAKT"='00000000' AND v."GJAHR"=(SELECT "LGJAHR" FROM "T093C" WHERE "MANDT"=a."MANDT" AND "BUKRS"=a."BUKRS") ORDER BY a."ZUGDT", a."ANLN1" LIMIT 1`, DE, CLASS[k].anlkl, text)[0];
  for (const o of NEW) at(deDay(addDays(o.day, r.int(-6, 6))), time(), e => {
    const x = make(r, o), a = run(e, 'AS01', head, { ...master1(x), invnr: x.k < 5000 ? 'HH-' + pad(++tag, 3) : '' }); if (!a.ok) return; const v = sellers[x.k] || other;
    at(deDay(addDays(e.date, r.int(1, 5))), time(), f => run(f, 'F-90', head, { bukrs: DE, lifnr: v.id, bldat: addDays(f.date, -1), budat: f.date, xblnr: 'RG' + f.date.slice(2, 4) + pad(r.int(100, 99999), 5), mwskz: 'V1', text: x.txt50.slice(0, 25), items: [{ ...a.result, wrbtr: x.value, menge: x.k === 5000 ? x.menge : undefined }] }));
    if (x.k === 3100) at(deDay(addDays(e.date, r.int(8, 14))), time(), sale);
  });
  // The dealer takes the old car and pays by transfer. The clerk clears the invoice with the bank statement.
  function sale(e) {
    const a = inUse(3100, 'Estate car%'); if (!a) return; const no = `AV${e.date.slice(2, 4)}-${pad(r.int(1, 30), 3)}`, revenue = r2(Math.round(Math.max(2500, a.book) * (0.95 + r.next() * 0.5) / 50) * 50);
    const x = run(e, 'F-92', head, { bukrs: DE, anln1: a.anln1, anln2: a.anln2, kunnr: dealer.kunnr, budat: e.date, mwskz: 'A1', revenue, xblnr: no, text: 'Old estate car sold' }); if (!x.ok) return;
    at(deDay(addDays(e.date, r.int(6, 13))), '070000', f => {
      const ev = { date: f.date, int: 'CUST', amount: r2(revenue * 1.19), partner: dealer.name, text: [no, dealer.name] }; ((sys.bank ||= {})[DE] ||= { events: [] }).events.push(ev);
      const work = (d, n) => at(deDay(d), time(), g => { if (!ev.found) return n < 5 && work(addDays(g.date, 3), n + 1); const { kukey, esnum } = ev.found; if (db.one('FEBEP', { KUKEY: kukey, ESNUM: esnum }).EPERL) return; const i = db.select('BSID', { BUKRS: DE, KUNNR: dealer.kunnr, BELNR: x.result.belnr, GJAHR: x.result.gjahr })[0]; if (i) run(g, 'FEBAN', U.by.de_ar[0], { kukey, esnum, budat: g.date, blart: 'DZ', auglv: 'EINGZAHL', kunnr: dealer.kunnr, text: 'Incoming payment', items: [{ table: 'BSID', belnr: i.BELNR, gjahr: i.GJAHR, buzei: i.BUZEI }] }); }); work(addDays(f.date, 6), 0);
    });
  }
  for (const [day, k, text, why] of [['20250225', 3200, 'Laptop%', 'Display broken, scrapped'], ['20260310', 3300, 'Projector%', 'Out of order, scrapped']]) at(deDay(addDays(day, r.int(-5, 8))), time(), e => { const a = inUse(k, text); if (a) run(e, 'ABAVN', head, { bukrs: DE, anln1: a.anln1, anln2: a.anln2, budat: e.date, text: why }); });
  // Counted once a year before Christmas
  for (const y of ['2025']) at(deDay(y + '1209'), '101500', e => { for (const a of db.select('ANLA', { BUKRS: DE, INKEN: 'X', DEAKT: '' }, { order: 'ANLN1, ANLN2', fields: ['ANLN1', 'ANLN2', 'ANLKL', 'ZUGDT'] })) if (+a.ANLKL < 5000) run(e, 'AS02', head, { bukrs: DE, anln1: a.ANLN1, anln2: a.ANLN2, set: { ivdat: e.date } }); });
}
