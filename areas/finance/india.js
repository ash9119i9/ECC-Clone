// Indian tax beyond the tax codes: GST master data, what is left of excise duty from before July 2017, and TDS certificates.
import { addDays, fiscal, pad, r2, sum } from '../../core/util.js';
import { GST_START, ON_BILL, homeState, homeTax } from '../../modules/fi-gst.js';
import { MONTHS } from '../../modules/fi-post.js';
import { lines, put, range } from '../kit.js';

const E = { SPRAS: 'E' }, INDIA = ['1000', '2000'];
// Region of the address (T005S) -> first two digits of a GST number
export const STATE = { 13: '27', 22: '33', '06': '24', 10: '29', 24: '09', 25: '19', 20: '08', 30: '07', 11: '32', 12: '23', '07': '06', 19: '03', 36: '36', '01': '37' };
const TEXTS = Object.fromEntries(lines(`2710|Petroleum oils and oils obtained from bituminous minerals
2716|Electrical energy
3920|Plates, sheets, film, foil and strip, of plastics
4016|Other articles of vulcanised rubber
4415|Packing cases, boxes, crates and pallets, of wood
4819|Cartons, boxes, cases of paper or paperboard
4820|Registers, account books, letter pads and similar articles
7208|Flat-rolled products of iron, hot-rolled
7214|Other bars and rods of iron or non-alloy steel
7307|Tube or pipe fittings of iron or steel
7318|Screws, bolts, nuts, washers and similar articles
7325|Other cast articles of iron or steel
7407|Copper bars, rods and profiles
7408|Copper wire
7601|Unwrought aluminium
7606|Aluminium plates, sheets and strip
8207|Interchangeable tools for hand tools or machine tools
8402|Steam or other vapour generating boilers
8411|Turbines
8413|Pumps for liquids
8414|Air or vacuum pumps, compressors and fans
8479|Machines having individual functions
8481|Taps, cocks, valves and similar appliances
8482|Ball or roller bearings
8483|Transmission shafts, gears and gearing
8501|Electric motors and generators
8536|Electrical apparatus for switching or protecting circuits
8544|Insulated wire and cable
9965|Goods transport services
9964|Passenger transport services
9971|Financial and related services
9972|Real estate services
9973|Leasing or rental services
9982|Legal and accounting services
9983|Other professional, technical and business services
9984|Telecommunications and information supply services
9985|Support services
9987|Maintenance, repair and installation services
9988|Manufacturing services on goods owned by others`));
// Last character of a real GST number. Ours are always wrong, so that none belongs to a real firm.
const A36 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ', checkDigit = s => A36[(36 - [...s.slice(0, 14)].reduce((t, c, i) => { const p = A36.indexOf(c) * (i % 2 ? 2 : 1); return t + Math.floor(p / 36) + p % 36; }, 0) % 36) % 36];
// The tax code of a bill for our plants in Maharashtra
export const taxOf = homeTax;
const chapter = c => TEXTS[c.slice(0, 4)] || `Goods of heading ${c.slice(0, 4)}`;
const excise = (r, pan, unit = 1) => { const range = r.int(1, 5), div = r.int(1, 9); return { J_1IEXCD: `${pan}XM${pad(unit, 3)}`, J_1IEXRN: `${pan}EM${pad(unit, 3)}`, J_1IEXRG: `Range ${['I', 'II', 'III', 'IV', 'V'][range - 1]}`, J_1IEXDI: `Division ${div}` }; };

// Right shape, wrong check character, so that it cannot belong to a real firm. Only used when the companies are not customers of each other.
const invented = (r, state) => { const L = () => A36[r.int(10, 35)], x = `${state}${L()}${L()}${L()}F${L()}${pad(r.int(1, 9999), 4)}${L()}1Z`; return x + A36[(A36.indexOf(checkDigit(x)) + r.int(1, 35)) % 36]; };
export function customizing(sys) {
  const { db } = sys, ins = (t, ...rows) => put(sys, t, ...rows), by = 'BATCHUSER', old = '20140402';
  // Tax on goods until June 2017. The settings stay: nobody deletes them, and old documents need them.
  ins('J_1IREGSET', { J_1IREGID: '001', J_1IEXCCD: '', J_1IEXCRG: 'Range II', J_1IEXCDI: 'Division 3', J_1IEXCCO: db.one('T001', { BUKRS: '1000' }).ORT01, J_1ICES: 'X', J_1IEXCITM: 10, J_1IRGDESC: 'Factory', J_1IPARTL: 'X' }, { J_1IREGID: '002', J_1IEXCRG: 'Range IV', J_1IEXCDI: 'Division 3', J_1IEXCCO: db.one('T001', { BUKRS: '1000' }).ORT01, J_1IEXCITM: 10, J_1IRGDESC: 'Depot' });
  ins('J_1IWRKCUS', { J_1IWERKS: '1010', J_1IREGID: '001', J_1IGRXREF: '1' }, { J_1IWERKS: '1020', J_1IDEPOT: 'X', J_1IREGID: '002', J_1IGRXREF: '1' });
  ins('J_1IEXGRPS', { J_1IEXCGRP: '10', J_1IWERKS: '1010', J_1IGRPDES: 'Factory', J_1IREGID: '001', J_1IMIGO_CAPTURE: 'X', J_1IMIGO_POST: 'X' }, { J_1IEXCGRP: '20', J_1IWERKS: '1020', J_1IGRPDES: 'Spares depot', J_1IREGID: '002', J_1IDEPOT: 'X', J_1IRG23DOPT: 'X' });
  for (const b of INDIA) ins('J_1IINDCUS', { J_1IBUKRS: b, J_1IFIDOC: 'SA', J_1IEYSMON: '04', J_1IEXCSEL: 30, J_1IPERSEL: 30, J_1ITDSTYP: 'SA', J_1IIMMCRE: 'X', AENAM: by, AEDAT: old });
  for (const [k, n] of [['JMOP', 'EDBED'], ['JMIP', 'EDBED'], ['JEXP', 'BED']]) if (db.count('T685', { KVEWE: 'A', KAPPL: 'TX', KSCHL: k })) ins('J_1IEXCDEFN', { KALSM: 'TAXINN', KSCHL: k, COND_NAME: n });
  for (const [a, b] of [['LF', 'F2'], ['LF', 'F8']]) ins('J_1IEXCREF', { J_1ILFART: a, J_1IFKART: b }); ins('J_1IEXSRDET', { VKORG: '1000', VTWEG: '10', SPART: '00', VSTEL: '1010', J_1IWERKS: '1010', J_1IEXCGRP: '10', J_1ISERGRP: '10' }, { VKORG: '1000', VTWEG: '10', SPART: '02', VSTEL: '1020', J_1IWERKS: '1020', J_1IEXCGRP: '20', J_1ISERGRP: '20' });
  // Certificates for withheld income tax (Form 16A): per business place and section
  ins('J_1IEWT_CERTNO', { J_1INOGROUP: '001', NUMKI: '01' }); range(sys, 'J_1ICERTNO', '01', '0000000001', '0099999999', { level: sys.rng.fork('finance/certificates').int(900, 2600) });
  for (const b of INDIA) { ins('J_1IEWT_CUST', { BUKRS: b, SAKNR: '0000175000', BLART: 'SA', J_1ITDSTYP: 'SA', BSCHL: '40' }); for (const q of ['194C', '194J', '194I']) ins('J_1IEWT_CERT', { BUKRS: b, BUPLA: db.select('J_1BBRANCH', { BUKRS: b }, { order: 'ADRNR', limit: 1 })[0]?.BRANCH, QSCOD: q, TDFORM: 'J_1IEWTCERT', J_1INOGROUP: '001' }); }
}

// Once all areas have their materials and partners, before the first posting
export function opening(sys, c) {
  const { db } = sys, r = sys.rng.fork('finance/india'), by = 'BATCHUSER', switched = '20170628', rows = (t, l) => l.forEach(x => put(sys, t, x));
  for (const b of INDIA) { const n = db.select('KNA1', { VBUND: 'C' + b }, { limit: 1 })[0]?.STCD3 || invented(sys.rng.fork('finance/own number' + b), STATE[homeState(db, b)]); if (n) db.update('J_1BBRANCH', { BUKRS: b }, { GSTIN: n, STCD1: n }); }
  // GST numbers of vendors in another state than their address, and sold materials without HSN code: see KINDS.md
  const home = homeState(db, '1000'), vs = sys.master.vendors.filter(v => v.waers === 'INR' && !v.avoid && !v.oneTime && v.taxCode !== 'V0' && db.count('LFA1', { LIFNR: v.lifnr, REGIO: home, STCD3: { op: 'LIKE', v: STATE[home] + '%' } }) && !sys.truth.some(t => /VENDOR/.test(t.kind) && t.key.includes(v.lifnr)));
  for (const v of r.shuffle(vs).slice(0, r.int(8, 11))) { const { STCD3: n } = db.one('LFA1', { LIFNR: v.lifnr }), s = r.pick(['24', '29', '08', '33', '36', '27', '09'].filter(z => z !== STATE[home])), x = s + n.slice(2); db.update('LFA1', { LIFNR: v.lifnr }, { STCD3: checkDigit(x) === x[14] ? x.slice(0, 14) + (x[14] === 'A' ? 'B' : 'A') : x }); }
  for (const m of r.shuffle(db.query(`SELECT c."MATNR" m FROM "MARC" c JOIN "MARA" a ON a."MANDT"=c."MANDT" AND a."MATNR"=c."MATNR" WHERE a."MTART" IN ('FERT','HAWA') AND c."STEUC"<>'' GROUP BY 1 ORDER BY 1`)).slice(0, r.int(9, 12))) db.update('MARC', { MATNR: m.m }, { STEUC: '' });
  const codes = new Set(db.query(`SELECT DISTINCT "STEUC" s FROM "MARC" WHERE "STEUC"<>'' ORDER BY 1`).map(x => x.s).concat(ON_BILL.map(x => x[2]), '84798999')); for (const s of [...codes].sort()) { put(sys, 'T604F', { LAND1: 'IN', STEUC: s }); put(sys, 'T604N', { ...E, LAND1: 'IN', STEUC: s, TEXT1: chapter(s).slice(0, 60) }); }
  db.query(`UPDATE "EKPO" SET "J_1BNBM"=COALESCE((SELECT c."STEUC" FROM "MARC" c WHERE c."MANDT"="EKPO"."MANDT" AND c."MATNR"="EKPO"."MATNR" AND c."WERKS"="EKPO"."WERKS"),'') WHERE "MATNR"<>'' AND "J_1BNBM"=''`);

  // Excise master data of partners. Since July 2017 only the PAN and the GST class are kept up.
  const pan = n => n.slice(2, 12), tin = (s, x) => `${s || '27'}${pad(r.int(1, 999999999), 9)}${x}`;
  rows('J_1IMOVEND', db.query(`SELECT "LIFNR" k,"STCD3" n,"ERDAT" d,"KTOKK" g,"REGIO" z FROM "LFA1" WHERE "LAND1"='IN' ORDER BY 1`).filter(v => v.n || v.d < GST_START).map(v => { const p = pan(v.n || ''), before = v.d < GST_START && p, maker = before && r.chance(0.72); return { LIFNR: v.k, ...(maker ? { ...excise(r, p), J_1IEXCO: r.pick(['Pune', 'Mumbai', 'Vadodara', 'Chennai', 'Rajkot']), J_1IEXCIVE: '1', J_1IVTYP: r.weighted([['M', 7], ['FD', 2], ['SD', 1]]), J_1IVENCRE: 'X' } : {}), ...(before && { J_1ICSTNO: tin(v.n.slice(0, 2), 'C'), J_1ILSTNO: tin(v.n.slice(0, 2), 'V'), ...(!maker && { J_1ISERN: `${p}SD001` }) }), J_1IPANNO: p, VEN_CLASS: v.n ? '' : '0', USNAM: by, AEDAT: before ? switched : v.d }; }));
  rows('J_1IMOCUST', db.query(`SELECT "KUNNR" k,"STCD3" n,"ERDAT" d FROM "KNA1" WHERE "LAND1"='IN' AND "STCD3"<>'' ORDER BY 1`).map(v => { const p = pan(v.n), before = v.d < GST_START; return { KUNNR: v.k, ...(before && { ...(r.chance(0.5) && { ...excise(r, p), J_1IEXCICU: '1' }), J_1ICSTNO: tin(v.n.slice(0, 2), 'C'), J_1ILSTNO: tin(v.n.slice(0, 2), 'V') }), J_1IPANNO: p, USNAM: by, AEDAT: before ? switched : v.d }; }));
  const own = db.select('J_1BBRANCH', { BUKRS: '1000' }, { order: 'ADRNR', limit: 1 })[0]?.GSTIN; if (own) { const e = excise(r, pan(own)); for (const [w, u] of [['1010', 1], ['1020', 2]]) put(sys, 'J_1IMOCOMP', { BUKRS: '1000', WERKS: w, J_1IEYSMON: '04', ...e, J_1IEXCD: `${pan(own)}XM${pad(u, 3)}`, J_1IEXRN: `${pan(own)}EM${pad(u, 3)}`, J_1IEXCO: db.one('T001', { BUKRS: '1000' }).ORT01, J_1ICSTNO: tin(own.slice(0, 2), 'C'), J_1ILSTNO: tin(own.slice(0, 2), 'V'), J_1IPANNO: pan(own), USNAM: by, AEDAT: '20140405' }); for (const [id, u] of [['001', 1], ['002', 2]]) db.update('J_1IREGSET', { J_1IREGID: id }, { J_1IEXCCD: `${pan(own)}XM${pad(u, 3)}`, J_1IEXCRN: `${pan(own)}EM${pad(u, 3)}` }); }

  // Chapter IDs and assessable values of materials that existed then
  const mats = db.query(`SELECT c."MATNR" m,c."WERKS" w,c."STEUC" s,a."MTART" t,a."ERSDA" d,a."MEINS" u,(SELECT "MAKTX" FROM "MAKT" x WHERE x."MATNR"=a."MATNR" AND x."SPRAS"='E') x,(SELECT "STPRS"+"VERPR" FROM "MBEW" b WHERE b."MATNR"=c."MATNR" AND b."BWKEY"=c."WERKS") p FROM "MARC" c JOIN "MARA" a ON a."MANDT"=c."MANDT" AND a."MATNR"=c."MATNR" WHERE c."WERKS" IN ('1010','1020') AND a."ERSDA"<? AND a."MTART" IN ('ROH','HALB','FERT','HAWA','ERSA','VERP') ORDER BY 1,2`, GST_START), id = s => (s || '84839000').padEnd(8, '0').replace(/^(\d{4})(\d{4})$/, '$1.$2');
  for (const m of mats) put(sys, 'J_1IMTCHID', { MATNR: m.m, WERKS: m.w, J_1ICHID: id(m.s), J_1ISUBIND: 'ROH HALB'.includes(m.t) ? 'X' : '', J_1ICAPIND: { FERT: 'F', ERSA: 'C' }[m.t] || '', J_1IGRXREF: '1', J_1IDECFLAG: 'X', J_1IDECDATE: m.d, AEDAT: m.d, USNAM: by });
  for (const s of new Set(mats.map(m => m.s || '84839000'))) put(sys, 'J_1ICHIDTX', { J_1ICHID: id(s), LANGU: 'E', J_1ICHT1: chapter(s).slice(0, 70) });
  for (const m of mats) if (m.t === 'FERT' && m.w === '1010') for (const [d, f] of [['20140401', 1.22], ['20150401', 1.27], ['20160401', 1.31]]) { const v = r2(Math.round(m.p * f * 0.72 / 10) * 10); if (v > 0) put(sys, 'J_1IASSVAL', { J_1IWERKS: '1010', J_1IMATNR: m.m, J_1IFRDATE: d, J_1IWAERS: 'INR', J_1IVALNDP: r2(v * 1.15), J_1IVALASS: v, USNAM: by, AEDAT: d }); }

  // The excise documents were archived with the material documents. What was left open on 30 June 2017 could not be: bills whose duty was never taken as credit, and one with a wrong status.
  const raw = mats.filter(m => m.t === 'ROH' && m.p > 0), sup = db.query(`SELECT v."LIFNR" l,v."J_1IEXCD" c FROM "J_1IMOVEND" v JOIN "LFA1" a ON a."LIFNR"=v."LIFNR" WHERE v."J_1IEXCD"<>'' AND a."ERDAT"<'20170101' ORDER BY 1`); if (!raw.length || !sup.length) return;
  let doc = r.int(610, 720), part = r.int(2400, 3900);
  for (let i = 0, n = r.int(14, 22); i < n; i++) {
    const day = addDays('20170402', r.int(0, 86)), s = r.pick(sup), m = r.pick(raw), q = r.int(4, 60) * 10, base = r2(q * m.p * 0.9), bed = r2(base * 0.125), done = i % 7 === 6, no = String(r.int(100, 9999)), k = { TRNTYP: 'GRPO', DOCYR: '2017', DOCNO: pad(doc += r.int(1, 4), 10) }, stamp = { USNAM: by, CPUDT: day, CPUTM: pad(r.int(9, 17), 2) + pad(r.int(0, 59), 2) + '20' }, gr = '50000' + pad(r.int(100, 99999), 5);
    put(sys, 'J_1IEXCHDR', { ...k, BUKRS: '1000', WERKS: '1010', EXGRP: '10', EXNUM: no, EXDAT: day, EXYEAR: '2017', LIFNR: s.l, EXCUR: 'INR', EXBED: bed, EXCCD: s.c, RDOC: gr, RYEAR: '2017', RIND: 'N', STATUS: done ? 'P' : 'C', BUDAT: day, ...stamp });
    put(sys, 'J_1IEXCDTL', { ...k, ZEILE: '0001', WERKS: '1010', EXNUM: no, EXDAT: day, EXYEAR: '2017', EXGRP: '10', LIFNR: s.l, LGORT: '0001', MATNR: m.m, MAKTX: m.x, CHAPID: id(m.s), MENGE: q, MENGA: q, MEINS: m.u, EXCUR: 'INR', EXBAS: base, EXBED: bed, BEDRATE: 12.5, RDOC1: gr, RYEAR1: '2017', RITEM1: '000001', RIND1: 'N', PART1YR: '2017', PART1SER: ++part, STATUS: done ? 'P' : 'C', ...stamp });
    put(sys, 'J_1IGRXREF', { MBLNR: gr, MJAHR: '2017', ZEILE: '0001', EXNUM: no, EXYEAR: '2017', LIFNR: s.l, EXC_ZEILE: '0001', EXDAT: day, GR_QTY: q, ALW_QTY: q, MEINS: m.u, EXBED: bed, EXCUR: 'INR', STATUS: done ? 'P' : 'C' });
    put(sys, 'J_1IPART1', { EXGRP: '10', REGTYP: 'A', SYEAR: '2017', SERIALNO: part, MBLNR: gr, MJAHR: '2017', ZEILE: '0001', BWART: '101', RISIND: 'R', TRNTYP: 'GRPO', DOCNO: k.DOCNO, DOCYR: '2017', MATNR: m.m, MAKTX: m.x, MENGE: q, MEINS: m.u, DECLRD: 'X', ...stamp });
    if (done) put(sys, 'J_1IPART2', { EXGRP: '10', REGTYP: 'A', SYEAR: '2017', SERIALNO: part - 900, TRNTYP: 'GRPO', DOCNO: k.DOCNO, DOCYR: '2017', REFDOC: gr, REFYEAR: '2017', BUDAT: day, BUKRS: '1000', EXCUR: 'INR', EXBED: bed, SHKZG: 'S', ...stamp });
  }
  for (const m of raw) { const got = r.int(200, 9000); put(sys, 'J_1IRGSUM', { MATNR: m.m, EXGRP: '10', REGTYP: 'RG23A', CUMRCP: got, CUMISS: got - r.int(0, 40) }); }
}

// ---------- TDS certificates ----------
/* J1INQEFILE { bukrs, gjahr, quarter: 'Q1'...'Q4', ackn }: the return of a quarter was filed, the office gave an acknowledgement number. */
function filed(ctx, p) { const { db } = ctx, k = { BUKRS: p.bukrs, GJAHR: p.gjahr, SECCO: db.select('J_1BBRANCH', { BUKRS: p.bukrs }, { order: 'ADRNR', limit: 1 })[0].BRANCH, FORM_TYPE: '26Q', PERIOD: p.quarter }; if (db.count('J_1IEWT_ACKN', k)) ctx.error('8I', '029', 'Insert failed ! Entry already exist in table J_1IEWT_ACKN'); db.insert('J_1IEWT_ACKN', { ...k, ACKN_NUMBER: p.ackn }); return k; }
/* J1INCERT { bukrs, gjahr, from, to }: one certificate per vendor and section for tax withheld between two dates and paid to the state (it has a challan). Its number goes into the withholding tax items. */
function certificates(ctx, p) {
  const { db } = ctx, place = db.select('J_1BBRANCH', { BUKRS: p.bukrs }, { order: 'ADRNR', limit: 1 })[0].BRANCH, land = db.one('T001', { BUKRS: p.bukrs }).LAND1, kind = new Map(db.select('T059Z', { LAND1: land }).map(z => [z.WITHT + z.WT_WITHCD, z.QSCOD])), sets = new Map();
  for (const w of db.query(`SELECT w.* FROM "WITH_ITEM" w JOIN "BKPF" k ON k."MANDT"=w."MANDT" AND k."BUKRS"=w."BUKRS" AND k."BELNR"=w."BELNR" AND k."GJAHR"=w."GJAHR" WHERE w."BUKRS"=? AND k."BUDAT" BETWEEN ? AND ? AND w."J_1IINTCHLN"<>'' AND w."CTNUMBER"='' ORDER BY w."WT_ACCO",w."GJAHR",w."BELNR",w."BUZEI",w."WITHT"`, p.bukrs, p.from, p.to)) { const k = w.WT_ACCO + '|' + kind.get(w.WITHT + w.WT_WITHCD); sets.has(k) ? sets.get(k).push(w) : sets.set(k, [w]); }
  let n = 0; for (const [k, list] of sets) {
    const qscod = k.split('|')[1], tax = r2(-sum(list, w => w.WT_QBSHH)), nr = ctx.number('J_1ICERTNO', '01'); if (tax <= 0) continue; n++;
    db.insert('J_1IEWT_CERTIF', { BUKRS: p.bukrs, GJAHR: p.gjahr, BUPLA: place, QSCOD: qscod, CTNUMBER: nr, J_1ICERTDT: ctx.date, WT_QBSHH: tax, USNAM: ctx.user, CPUDT: ctx.date, CPUTM: ctx.time });
    for (const w of list) db.update('WITH_ITEM', { BUKRS: w.BUKRS, BELNR: w.BELNR, GJAHR: w.GJAHR, BUZEI: w.BUZEI, WITHT: w.WITHT }, { CTNUMBER: nr, J_1ICERTDT: ctx.date });
  }
  return { certificates: n };
}
export const handlers = { J1INQEFILE: filed, J1INCERT: certificates };
export function history(h) {
  const { sys, c, q, run, U, last } = h, r = sys.rng.fork('finance/india history'), work = d => h.workday(d);
  // The returns are due at the end of the next month, the one for January to March on 31 May. Certificates follow within 15 days.
  for (let y = 2024; y <= 2026; y++) for (const [quarter, from, to, due] of [['Q1', `${y}0401`, `${y}0630`, `${y}0731`], ['Q2', `${y}0701`, `${y}0930`, `${y}1031`], ['Q3', `${y}1001`, `${y}1231`, `${y + 1}0131`], ['Q4', `${y + 1}0101`, `${y + 1}0331`, `${y + 1}0531`]]) for (const [i, bukrs] of INDIA.entries()) {
    const day = work(addDays(due, -r.int(1, 5))), next = work(addDays(due, r.int(6, 13))), ackn = pad(r.int(1, 999999), 6) + pad(r.int(1, 999999999), 9); if (to < c.start) continue;
    if (day <= last) q.push(day, `15${pad(12 + i * 9, 2)}40`, e => run(e, 'J1INQEFILE', U.accountant, { bukrs, gjahr: String(y), quarter, ackn })); if (next <= last) q.push(next, `16${pad(12 + i * 9, 2)}10`, e => run(e, 'J1INCERT', U.accountant, { bukrs, gjahr: String(y), from, to }));
  }
}

// ---------- After the two years ----------
// Accounting lines that came without a posting run get partner, place of supply and HSN code here. Everything else has them from its entry.
export function complete(db, start) {
  // Bills from before the two years came without a posting run and their billing documents are archived. The code is that of what the customer buys or the vendor supplies today.
  const once = sql => { const st = db.prep(sql), known = new Map(); return (...k) => { const key = k.join('|'); if (!known.has(key)) known.set(key, st.get(db.mandt, ...k)?.s || ''); return known.get(key); }; };
  let first; const bought = (kunrg, bukrs) => { // the first thing each customer bought, in one read
    if (!first) { first = new Map(); for (const x of db.query(`SELECT h."KUNRG" k,h."BUKRS" b,c."STEUC" s FROM "VBRK" h CROSS JOIN "VBRP" p ON p."MANDT"=h."MANDT" AND p."VBELN"=h."VBELN" CROSS JOIN "MARC" c ON c."MANDT"=p."MANDT" AND c."MATNR"=p."MATNR" AND c."WERKS"=p."WERKS" WHERE h."MANDT"=? AND c."STEUC"<>'' ORDER BY h."VBELN",p."POSNR"`, db.mandt)) { const key = x.k + '|' + x.b; if (!first.has(key)) first.set(key, x.s); } }
    return first.get(kunrg + '|' + bukrs) || '';
  }, most = once(`SELECT c."STEUC" s FROM "VBRK" h JOIN "VBRP" p ON p."MANDT"=h."MANDT" AND p."VBELN"=h."VBELN" JOIN "MARC" c ON c."MANDT"=p."MANDT" AND c."MATNR"=p."MATNR" AND c."WERKS"=p."WERKS" WHERE h."MANDT"=? AND h."BUKRS"=? AND c."STEUC"<>'' GROUP BY 1 ORDER BY COUNT(*) DESC,1 LIMIT 1`);
  const supplied = once(`SELECT c."STEUC" s FROM "EINA" i JOIN "MARC" c ON c."MANDT"=i."MANDT" AND c."MATNR"=i."MATNR" WHERE i."MANDT"=? AND i."LIFNR"=? AND c."STEUC"<>'' ORDER BY i."INFNR" LIMIT 1`);
  const part = db.prep(`UPDATE "BSEG" SET "GST_PART"=?,"PLC_SUP"=? WHERE "MANDT"=? AND "BUKRS"=? AND "BELNR"=? AND "GJAHR"=? AND "MWSKZ"<>'' AND "GST_PART"=''`), good = db.prep(`UPDATE "BSEG" SET "HSN_SAC"=? WHERE "MANDT"=? AND "BUKRS"=? AND "BELNR"=? AND "GJAHR"=? AND "MWSKZ"<>'' AND "HSN_SAC"='' AND "KOART"='S'`);
  for (const x of db.query(`SELECT b."BUKRS",b."BELNR",b."GJAHR",b."KOART" t,b."LIFNR" l,b."KUNNR" c,k."AWTYP" w,(SELECT CASE WHEN r."LAND1"='IN' THEN r."REGIO" ELSE '' END FROM "KNA1" r WHERE r."MANDT"=b."MANDT" AND r."KUNNR"=b."KUNNR") z FROM "BKPF" k CROSS JOIN "BSEG" b ON b."MANDT"=k."MANDT" AND b."BUKRS"=k."BUKRS" AND b."BELNR"=k."BELNR" AND b."GJAHR"=k."GJAHR" WHERE k."BUKRS" IN ('1000','2000') AND k."BUDAT">=? AND k."BUDAT"<? AND k."BSTAT"='' AND b."KOART" IN ('D','K') AND b."MWSKZ"<>''`, GST_START, start)) {
    const doc = [db.mandt, x.BUKRS, x.BELNR, x.GJAHR], s = x.w === 'VBRK' ? bought(x.c, x.BUKRS) || most(x.BUKRS) : x.w === 'RMRP' ? supplied(x.l) : '';
    part.run(x.l || x.c, x.t === 'K' ? homeState(db, x.BUKRS) : x.z, ...doc); if (s) good.run(s, ...doc);
  }
}
const q9 = `EXISTS (SELECT 1 FROM "BSEG" t WHERE t."MANDT"=b."MANDT" AND t."BUKRS"=b."BUKRS" AND t."BELNR"=b."BELNR" AND t."GJAHR"=b."GJAHR" AND t."BUZID"='T' AND t."KTOSL"`;
// Purchases where the tax does not fit the states: [document, vendor, state of the number, state of the address, both or IGST]
export const taxedPurchases = db => db.query(`SELECT b."BUKRS",b."BELNR",b."GJAHR",b."LIFNR" l,a."STCD3" n,a."REGIO" z,b."PLC_SUP" p,b."DMBTR" v,${q9}='JII') i,${q9} IN ('JIC','JIS')) c FROM "BSEG" b JOIN "LFA1" a ON a."MANDT"=b."MANDT" AND a."LIFNR"=b."LIFNR" JOIN "BKPF" k ON k."MANDT"=b."MANDT" AND k."BUKRS"=b."BUKRS" AND k."BELNR"=b."BELNR" AND k."GJAHR"=b."GJAHR" WHERE b."KOART"='K' AND b."UMSKZ"='' AND b."PLC_SUP"<>'' AND a."LAND1"='IN' AND a."STCD3"<>'' AND k."STBLG"='' AND k."BUDAT">='${GST_START}' ORDER BY 1,3,2`).filter(x => x.i || x.c);
export function derive(sys, c, { add, decoys }) {
  const { db } = sys; complete(db, c.start); const doc = x => `${x.BUKRS}/${x.BELNR}/${x.GJAHR}`, all = taxedPurchases(db), state = x => x.n.slice(0, 2), home = x => STATE[x.p];
  // Address and number name different states
  const odd = Map.groupBy(all.filter(x => STATE[x.z] && state(x) !== STATE[x.z]), x => x.l); for (const [l, list] of odd) add('GSTIN_OTHER_STATE', l, { objects: list.map(doc), fact: `The address is in state ${STATE[list[0].z]}, the GST number in state ${state(list[0])}`, expected: { documents: list.length } });
  decoys('GSTIN_OTHER_STATE', [...new Set(all.filter(x => STATE[x.z] === state(x) && x.z !== x.p).map(x => x.l))], 5, 'Another state than ours, but the number fits the address');
  // Wrong kind of tax: judged by the number, the address only where both agree
  const wrong = all.filter(x => STATE[x.z] === state(x) && (x.c && state(x) !== home(x) || x.i && !x.c && state(x) === home(x)) && !customs(db, x)); for (const x of wrong) add('GST_WRONG_TAX', doc(x), { fact: `Vendor in state ${state(x)}, supply in state ${home(x)}, but ${x.c ? 'CGST and SGST' : 'IGST'}` });
  decoys('GST_WRONG_TAX', all.filter(x => STATE[x.z] === state(x) && x.i && !x.c && (state(x) === home(x)) && customs(db, x)).map(doc), 6, 'IGST on an import, paid to the customs agent of the same state');
  // Materials that were sold without HSN code
  const sold = db.query(`SELECT p."MATNR" m,COUNT(*) n,MAX(c."STEUC") s FROM "VBRP" p JOIN "MARC" c ON c."MANDT"=p."MANDT" AND c."MATNR"=p."MATNR" AND c."WERKS"=p."WERKS" GROUP BY 1 HAVING MAX(c."STEUC")='' ORDER BY 1`), names = new Set(sold.map(x => x.m)); for (const x of sold) add('HSN_MISSING', x.m, { expected: { items: x.n } });
  decoys('HSN_MISSING', db.query(`SELECT DISTINCT "MATNR" m FROM "MARC" WHERE "STEUC"='' ORDER BY 1`).map(x => x.m).filter(m => !names.has(m)), 6, 'No code either, but never sold');
}
// Bills for import duty: the tax is IGST whatever the state of the agent
const customs = (db, x) => db.query(`SELECT 1 y FROM "BKPF" k WHERE k."MANDT"=? AND k."BUKRS"=? AND k."BELNR"=? AND k."GJAHR"=? AND (k."BKTXT" LIKE '%entry%' OR k."BKTXT" LIKE '%ustoms%') LIMIT 1`, db.mandt, x.BUKRS, x.BELNR, x.GJAHR).length > 0;
