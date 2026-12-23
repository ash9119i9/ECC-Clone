// Settings, partners and people of deeper finance: company code 3000 in Germany, clearing between companies, down payments, bank statements, valuation.
import { customizing as india } from './india.js';
import { access, customizing as ledger } from './ledger.js';
import { ACC } from '../../setup/company.js';
import { addDays, daysBetween, pad, r2 } from '../../core/util.js';
import { acc, glAccount, lines, put, range, t030 } from '../kit.js';
import { settings } from './settings.js';
import { rules } from './rules.js';
import { settings as cash } from './cash.js';

// setup/users.js imports the areas itself. Waiting for it here would stop both, so it is fetched on the side and ready long before the build starts.
let staff; import('../../setup/users.js').then(m => { staff = m; });
const creator = (...a) => staff.creator(...a);

export const DE = '3000', KOKRS_DE = '3000';
export const A = { // accounts of this area
  cash: acc(113300), cheques: acc(113101), unknown: acc(113109), downPaid: acc(159000), downAsked: acc(159010), downReceived: acc(170000), ic12: acc(194000), ic1: acc(194100), ic2: acc(194200), ic3: acc(194300),
  valReceivable: acc(140900), valPayable: acc(160900), gainOpen: acc(230010), lossOpen: acc(230020), grirAdjust: acc(191101), notInvoiced: acc(191910), notDelivered: acc(154900),
  vst19: acc(154100), vst7: acc(154101), ust19: acc(175100), vat: acc(175900), wageTax: acc(176100), social: acc(176200), netPay: acc(176000), provisions: acc(193000),
  socialCost: acc(431000), serviceRevenue: acc(801000), recharge: acc(870000), groupCost: acc(478500), interest: acc(274000), otherIncome: acc(271000), charges: acc(479000), salary: acc(430000), legal: acc(478000), travel: acc(474100), dividend: acc(176700), dividendTax: acc(176800), groupIncome: acc(271500), power: acc(471000), adverts: acc(477000), insurance: acc(478200), leasing: acc(470100), depreciation: acc(211000) };
export const TAX = { expense: acc(290000), trade: acc(290100), provision: acc(177000), advance: acc(155000) }; // income tax
export const GOLIVE = '20230701'; // company 3000 came into the system in 2023 and went live on 1 January 2024
export const COST_DE = lines(`301100|F|Service centre
301200|F|Field service
302100|V|Sales
309100|W|Administration`).map(([k, kosar, text]) => ({ kostl: k.padStart(10, '0'), bukrs: DE, kosar, prctr: 'PC3000', text }));
// Bank of company 3000. German bank codes begin with 1 to 8, so one with 9 cannot belong to a real bank.
export const BANK_DE = { id: 'ELBU1', acct: 'GIRO', bankl: '95050110', name: 'Elbufer Privatbank' };
export const VGTYP = { IN: 'RPIN940', DE: 'RPDE940' };
// What the banks send and what it means here: sender's code|sign|internal transaction|algorithm for the text|meaning
const BANK_CODES = { IN: lines(`NTRF|-|TROU|019|Transfer carried out
NCHK|-|CHOU|013|Cheque cashed
NMSC|+|UNKN|001|Money received
NRTI|+|RETN|000|Transfer came back
NCHG|-|CHRG|000|Bank charges
NINT|+|INTR|000|Interest
NMAN|+|MANU|000|Entered by hand before, credit
NMAN|-|MANU|000|Entered by hand before, debit`), DE: lines(`116|-|TROU|019|Transfer carried out
101|-|CHOU|013|Cheque cashed
166|+|CUST|021|Money received from a customer
168|+|UNKN|001|Money received
159|+|RETN|000|Transfer came back
105|-|DEBI|001|Direct debit
808|-|CHRG|000|Bank charges
814|+|INTR|000|Interest
835|+|MANU|000|Entered by hand before, credit
835|-|MANU|000|Entered by hand before, debit`) };

export function customizing(sys, c) {
  const { db } = sys, r = sys.rng.fork('finance/customizing'), E = { SPRAS: 'E' }, by = d => creator(c, r, d, 'basis'), who = by(GOLIVE), day = GOLIVE, ins = (t, ...rows) => put(sys, t, ...rows), name = `${c.name} GmbH`;

  // --- Company code 3000. Fiscal year K4 does not fit controlling area 1000 (V3), so it has its own, as SAP demands.
  db.update('T005', { LAND1: 'DE' }, { KALSM: 'TAXD' });
  ins('T014', { KKBER: DE, WAERS: 'EUR', STAFO: '000012', PERIV: 'K4' });
  ins('T001', { BUKRS: DE, BUTXT: name.slice(0, 25), ORT01: 'Hamburg', LAND1: 'DE', WAERS: 'EUR', SPRAS: 'D', KTOPL: 'RPCA', PERIV: 'K4', OPVAR: DE, KKBER: DE, FSTVA: DE, FSTVARE: '0001', KOKFI: '2', XFDMM: 'X', XFDIS: 'X', WAABW: 10, MWSKV: 'V0', MWSKA: 'A0', XMWSN: 'X', XBBBF: 'X', STCEG: vatId(r), ADRNR: '0000000014', RCOMP: 'C' + DE });
  ins('ADRC', { ADDRNUMBER: '0000000014', DATE_FROM: '00010101', DATE_TO: '99991231', NAME1: name, CITY1: 'Hamburg', POST_CODE1: '20457', STREET: 'Speicherweg 14', COUNTRY: 'DE', LANGU: 'D', SORT1: name.toUpperCase().slice(0, 20), ADDR_GROUP: 'CA01', MC_NAME1: name.toUpperCase().slice(0, 25), MC_CITY1: 'HAMBURG', TIME_ZONE: 'CET' });
  if (+db.one('NRIV', { OBJECT: 'ADRNR', NRRANGENR: '01' })?.NRLEVEL < 14) db.update('NRIV', { OBJECT: 'ADRNR', NRRANGENR: '01' }, { NRLEVEL: 14 });
  for (const k of ['+', 'S', 'K', 'M', 'A', 'D']) ins('T001B', { RRCTY: '0', BUKRS: DE, MKOAR: k, BKONT: k === '+' ? '' : 'ZZZZZZZZZZ', FRYE1: 2023, FRPE1: 12, TOYE1: 2024, TOPE1: 12 });
  ins('TKA01', { KOKRS: KOKRS_DE, BEZEI: name.slice(0, 25), WAERS: 'EUR', KTOPL: 'RPCA', LMONA: 'K4', KOKFI: '2', KHINR: 'DESTD', CTYP: '20', DPRCT: 'PC3000', PHINR: 'DEPCSTD', PCACUR: 'EUR', PCACURTP: '20', LOGSYSTEM: 'PRDCLNT800' }); ins('TKA02', { BUKRS: DE, GSBER: '', KOKRS: KOKRS_DE });
  ins('CEPC', { PRCTR: 'PC3000', DATBI: '99991231', KOKRS: KOKRS_DE, DATAB: '20240101', ERSDA: day, USNAM: who, VERAK: 'Managing director', WAERS: 'EUR', KHINR: 'DEPCSTD', LAND1: 'DE', SPRAS: 'D' }); ins('CEPCT', { ...E, PRCTR: 'PC3000', DATBI: '99991231', KOKRS: KOKRS_DE, KTEXT: 'Germany', LTEXT: name, MCTXT: 'GERMANY' });
  for (const k of COST_DE) { ins('CSKS', { KOKRS: KOKRS_DE, KOSTL: k.kostl, DATBI: '99991231', DATAB: '20240101', ERSDA: day, USNAM: who, BUKRS: DE, KOSAR: k.kosar, VERAK: 'Department head', WAERS: 'EUR', KHINR: 'DE3000', PRCTR: k.prctr, OBJNR: 'KS' + KOKRS_DE + k.kostl, SPRAS: 'D', LAND1: 'DE' }); ins('CSKT', { ...E, KOKRS: KOKRS_DE, KOSTL: k.kostl, DATBI: '99991231', KTEXT: k.text, LTEXT: k.text, MCTXT: k.text.toUpperCase() }); }
  for (const rc of ['1000', '2000', DE]) ins('T880', { RCOMP: 'C' + rc });

  // --- G/L accounts. 3000 takes over the accounts of the group, without stock and Indian tax.
  const taken = new Set(['cgst', 'sgst', 'igst', 'tds', 'grir', 'freightClearing', 'rawStock', 'spareStock', 'packStock', 'finishedStock', 'rawUse', 'spareUse', 'packUse', 'priceDiff', 'scrap', 'invDiff'].map(k => ACC[k]).concat(['0000113200', '0000113205', '0000154020', '0000154021', '0000154022', '0000175010', '0000175011', '0000175012', '0000191200', '0000231500', '0000893010', '0000895000', '0000194000']));
  for (const s of db.select('SKB1', { BUKRS: '2000' }, { order: 'SAKNR' })) if (!taken.has(s.SAKNR)) ins('SKB1', { ...s, BUKRS: DE, WAERS: 'EUR', ERDAT: day, ERNAM: who, HBKID: s.HBKID && BANK_DE.id, HKTID: s.HKTID && BANK_DE.acct });
  const gl = (nr, text, x = {}) => glAccount(sys, { saknr: nr, text, on: day, by: who, ...x }), B = { type: 'B' }, open = { ...B, open: true };
  gl(A.cheques, 'Cheques issued', { ...open, fstag: 'G005', ktoks: 'FIN.' }); gl(A.unknown, 'Bank clearing, unidentified items', { ...open, fstag: 'G005', ktoks: 'FIN.' });
  gl(A.downReceived, 'Down payments received', { ...B, fstag: 'G067', mitkz: 'D', ktoks: 'ABST' }); gl(A.downAsked, 'Down payment requests', { ...B, fstag: 'G067', mitkz: 'K', ktoks: 'ABST' });
  gl(A.ic1, 'Clearing with company 1000', open); gl(A.ic2, 'Clearing with company 2000', open); gl(A.ic3, 'Clearing with company 3000', open);
  gl(A.valReceivable, 'Valuation of receivables', B); gl(A.valPayable, 'Valuation of payables', B); gl(A.lossOpen, 'Exchange loss not realised');
  gl(A.grirAdjust, 'GR/IR adjustment', B); gl(A.notInvoiced, 'Goods received, not invoiced', B); gl(A.notDelivered, 'Invoiced, goods not received', B);
  const de = { bukrs: DE }; for (const [n, t, m] of [[A.vst19, 'Input VAT 19 %', '<'], [A.vst7, 'Input VAT 7 %', '<'], [A.ust19, 'Output VAT 19 %', '>']]) gl(n, t, { ...B, ...de, mwskz: m });
  gl(A.vat, 'VAT payable', { ...open, ...de }); gl(A.wageTax, 'Wage tax payable', { ...open, ...de }); gl(A.social, 'Social insurance payable', { ...open, ...de });
  gl(A.socialCost, 'Social insurance, employer', { ...de, cost: '01' }); gl(A.serviceRevenue, 'Service revenue', { ...de, fstag: 'G029' }); gl(A.recharge, 'Recharges to group companies', { fstag: 'G029' }); gl(A.groupCost, 'Charges from group companies', { cost: '01' });
  gl(A.dividend, 'Dividend payable', open); gl(A.dividendTax, 'Tax withheld on dividends', open); gl(A.groupIncome, 'Income from group companies');
  gl(acc(472000), 'Fuel and water', { cost: '01', mwskz: '-' }); gl(A.interest, 'Interest income'); gl(A.otherIncome, 'Other income'); gl(A.insurance, 'Insurance', { cost: '01' }); gl(A.leasing, 'Leasing', { cost: '01' });
  // Every cost element of controlling area 1000 that 3000 can post to also exists in its own area.
  for (const k of db.select('CSKB', { KOKRS: '1000' }, { order: 'KSTAR' })) if (db.count('SKB1', { BUKRS: DE, SAKNR: k.KSTAR })) ins('CSKB', { ...k, KOKRS: KOKRS_DE, DATAB: '20240101', ERSDA: day, USNAM: who });

  // Bank charges have a default cost centre: administration. Company 2000 shares the controlling area, so its charges are assigned by hand.
  db.update('CSKB', { KOKRS: KOKRS_DE, KSTAR: A.charges }, { KOSTL: '0000309100' }); const admin = db.select('CSKS', { KOKRS: '1000', BUKRS: '1000', KOSAR: 'W' }, { order: 'KOSTL', limit: 1 })[0] || db.select('CSKS', { KOKRS: '1000', BUKRS: '1000' }, { order: 'KOSTL DESC', limit: 1 })[0]; if (admin) db.update('CSKB', { KOKRS: '1000', KSTAR: A.charges }, { KOSTL: admin.KOSTL });

  // --- Special G/L indicators and clearing between companies
  for (const k of [ACC.vendor, ACC.vendorImport]) ins('T074', { KTOPL: 'RPCA', KOART: 'K', UMSKZ: 'A', HKONT: k, SKONT: A.downPaid }, { KTOPL: 'RPCA', KOART: 'K', UMSKZ: 'F', HKONT: k, SKONT: A.downAsked });
  for (const k of [ACC.customer, acc(171000)]) ins('T074', { KTOPL: 'RPCA', KOART: 'D', UMSKZ: 'A', HKONT: k, SKONT: A.downReceived });
  for (const [k, u, s, l] of [['K', 'A', 'DownPmt', 'Down payment, current assets'], ['K', 'F', 'PmtReq', 'Down payment request'], ['D', 'A', 'DownPmt', 'Down payment']]) ins('T074T', { ...E, KOART: k, SHBKZ: u, KTEXT: s, LTEXT: l });
  const own = { 1000: A.ic1, 2000: A.ic2, [DE]: A.ic3 };
  for (const [a, b] of [['1000', DE], ['2000', DE], [DE, '1000'], [DE, '2000']]) ins('T001U', { VBUKR: a, ABUKR: b, KOMOK: '', KONTS: own[b], KONTH: own[b], BSCHS: '40', BSCHH: '50' });

  // --- Payment: bank, methods, cheques with their own account
  const b = BANK_DE, bankn = String(r.int(1, 9)) + pad(r.int(0, 999999999), 9);
  ins('BNKA', { BANKS: 'DE', BANKL: b.bankl, ERDAT: day, ERNAM: who, BANKA: b.name, ORT01: 'Hamburg', BNKLZ: b.bankl, SWIFT: 'ELBUDEX1XXX' }); ins('T012', { BUKRS: DE, HBKID: b.id, BANKS: 'DE', BANKL: b.bankl, NAME1: 'Hamburg', SPRAS: 'D' });
  ins('T012K', { BUKRS: DE, HBKID: b.id, HKTID: b.acct, BANKN: bankn, WAERS: 'EUR', HKONT: ACC.bank });
  ins('T042', { BUKRS: DE, ZBUKR: DE, ABSBU: DE, ULSK1: 'A', TOLTG: 2 }); ins('T042B', { ZBUKR: DE, MINDS: 5, MINDH: 5, AFORN: 'F110_DE_AVIS' });
  ins('T042Z', { LAND1: 'DE', ZLSCH: 'U', TEXT1: 'Bank transfer', XBKKT: 'X', BLART: 'ZP', BLARV: 'ZV', PROGN: 'RFFOEDI1', TXTSL: '02', XIBAN: 'X' }, { LAND1: 'DE', ZLSCH: 'S', TEXT1: 'Cheque', XSCHK: 'X', XSTRA: 'X', BLART: 'ZP', BLARV: 'ZV', PROGN: 'RFFOD__S', TXTSL: '01' }, { LAND1: 'DE', ZLSCH: 'L', TEXT1: 'Foreign bank transfer', XBKKT: 'X', BLART: 'ZP', BLARV: 'ZV', PROGN: 'RFFOD__L', TXTSL: '02' });
  ins('T042E', { ZBUKR: DE, ZLSCH: 'U', BISBT: 9999999999, WAERS: 'EUR', XOPTB: 'X' }, { ZBUKR: DE, ZLSCH: 'S', BISBT: 5000, WAERS: 'EUR', ZFORN: 'F110_PRENUM_CHCK' }, { ZBUKR: DE, ZLSCH: 'L', BISBT: 9999999999, WAERS: 'EUR', XAUSL: 'X', XFWAE: 'X', XAUSB: 'X' });
  for (const z of 'USL') ins('T042I', { ZBUKR: DE, HBKID: b.id, ZLSCH: z, WAERS: 'EUR', HKTID: b.acct, UKONT: z === 'S' ? A.cheques : ACC.bankOut });
  for (const bukrs of ['1000', '2000']) db.update('T042I', { ZBUKR: bukrs, ZLSCH: 'C' }, { UKONT: A.cheques });
  for (const k of db.select('T012K', {}, { order: 'BUKRS' })) {
    ins('T012T', { ...E, BUKRS: k.BUKRS, HBKID: k.HBKID, HKTID: k.HKTID, TEXT1: k.WAERS === 'EUR' ? 'Giro account EUR' : 'Current account INR' });
    const bank = db.one('T012', { BUKRS: k.BUKRS, HBKID: k.HBKID }), type = VGTYP[bank.BANKS]; ins('T028B', { BANKL: bank.BANKL, KTONR: k.BANKN, VGTYP: type, BNKKO: k.HKONT, BUKRS: k.BUKRS });
  }
  for (const [land, rows] of Object.entries(BANK_CODES)) for (const [ext, sign, int, alg] of rows) { ins('T028G', { VGTYP: VGTYP[land], VGEXT: ext, VOZPM: sign, VGINT: int, INTAG: alg }); ins('T028D', { VGINT: int }); }

  // --- German taxes: procedure TAXD. A percentage is stored ten times as large.
  ins('T683', { KVEWE: 'A', KAPPL: 'TX', KALSM: 'TAXD' }); [[100, 'BASB', 0, ''], [110, 'MWAS', 100, 'MWS'], [120, 'MWVS', 100, 'VST']].forEach(([s, k, f, key]) => ins('T683S', { KVEWE: 'A', KAPPL: 'TX', KALSM: 'TAXD', STUNR: s, ZAEHK: 0, KSCHL: k, STUNB: f, KVSL1: key }));
  for (const [k, t] of [['MWAS', 'Output tax'], ['MWVS', 'Input tax']]) { ins('T685', { KVEWE: 'A', KAPPL: 'TX', KSCHL: k, KOZGF: 'MWST' }); ins('T685T', { ...E, KVEWE: 'A', KAPPL: 'TX', KSCHL: k, VTEXT: t }); ins('T685A', { KAPPL: 'TX', KSCHL: k, KRECH: 'A', KOAID: 'D' }); }
  ins('T687', { KAPPL: 'TX', KVSL1: 'MWS' }, { KAPPL: 'TX', KVSL1: 'VST' });
  let kn = +db.one('NRIV', { OBJECT: 'KONH', NRRANGENR: '01' }).NRLEVEL;
  for (const [m, art, text, kschl, ktosl, pct, hkont] of [['V0', 'V', 'Input tax 0 %'], ['V1', 'V', 'Input tax 19 % domestic', 'MWVS', 'VST', 19, A.vst19], ['V2', 'V', 'Input tax 7 % domestic', 'MWVS', 'VST', 7, A.vst7], ['A0', 'A', 'Output tax 0 %'], ['A1', 'A', 'Output tax 19 % domestic', 'MWAS', 'MWS', 19, A.ust19]]) {
    ins('T007A', { KALSM: 'TAXD', MWSKZ: m, MWART: art }); ins('T007S', { ...E, KALSM: 'TAXD', MWSKZ: m, TEXT1: text }); if (!pct) continue;
    const n = pad(++kn, 10); ins('KONH', { KNUMH: n, ERNAM: who, ERDAT: day, KVEWE: 'A', KOTABNR: 3, KAPPL: 'TX', KSCHL: kschl, VAKEY: `TAXDDE${m}`, DATAB: '20230101', DATBI: '99991231' }); ins('KONP', { KNUMH: n, KOPOS: 1, KAPPL: 'TX', KSCHL: kschl, STFKZ: 'A', KRECH: 'A', KBETR: pct * 10, KONWA: '%', MWSK1: m });
    ins('T030K', { KTOPL: 'RPCA', KTOSL: ktosl, MWSKZ: m, KONTS: hkont, KONTH: hkont });
  }
  db.update('NRIV', { OBJECT: 'KONH', NRRANGENR: '01' }, { NRLEVEL: kn });

  // --- Exchange rates: types, ratios, the euro and dollar seen from the other side, monthly averages for consolidation (1002) and closing rates (1001)
  for (const [k, x] of [['M', {}], ['B', {}], ['G', {}], ['1001', {}], ['1002', {}]]) ins('TCURV', { KURST: k, ...x });
  const gd = d => String(99999999 - +d), m = new Map(), ratio = { INR: 100, JPY: 100 }; for (const x of db.select('TCURR', { KURST: 'M', TCURR: 'INR' })) m.set(x.FCURR + x.GDATU, x.UKURS);
  for (const [f, t] of [['INR', 'EUR'], ['USD', 'EUR'], ['EUR', 'USD'], ['INR', 'USD'], ['GBP', 'EUR'], ['USD', 'INR'], ['EUR', 'INR'], ['GBP', 'INR']]) for (const k of ['M', '1001', '1002']) ins('TCURF', { KURST: k, FCURR: f, TCURR: t, GDATU: gd('19990101'), FFACT: ratio[f] || 1, TFACT: 1 });
  const months = [...new Set([...m.keys()].map(k => k.slice(3)))].sort().reverse(), rate = (cur, g) => cur === 'INR' ? 1 : m.get(cur + g);
  months.forEach((g, i) => {
    const next = months[i + 1] || g;
    for (const [f, t] of [['INR', 'EUR'], ['USD', 'EUR'], ['EUR', 'USD'], ['INR', 'USD'], ['GBP', 'EUR']]) { const v = rate(f, g) / rate(t, g) * (ratio[f] || 1); ins('TCURR', { KURST: 'M', FCURR: f, TCURR: t, GDATU: g, UKURS: Number(v.toFixed(5)), FFACT: ratio[f] || 1, TFACT: 1 }); }
    for (const [f, t] of [['USD', 'INR'], ['EUR', 'INR'], ['INR', 'EUR'], ['INR', 'USD'], ['USD', 'EUR'], ['EUR', 'USD']]) { const a = rate(f, g) / rate(t, g) * (ratio[f] || 1), z = rate(f, next) / rate(t, next) * (ratio[f] || 1), x = { FCURR: f, TCURR: t, GDATU: g, FFACT: ratio[f] || 1, TFACT: 1 }; ins('TCURR', { ...x, KURST: '1002', UKURS: Number(((a + z) / 2).toFixed(5)) }, { ...x, KURST: '1001', UKURS: Number(z.toFixed(5)) }); }
  });
  // Valuation of open items (OB59, OBA1) and GR/IR regrouping (OBYP). Which column of T030 SAP uses for BNG and GNB is not verified: here S is the adjustment account, H the target.
  ins('T044A', { BWMET: 'KTO', XPOSD: 'X', XBEW1: '1', XSALK: 'X', KURSS: 'M', KURSH: 'M', BLART: 'SA', XPOST: 'X' });
  for (const [k, corr] of [[ACC.vendor, A.valPayable], [ACC.vendorImport, A.valPayable], [ACC.customer, A.valReceivable], [acc(171000), A.valReceivable], [A.downPaid, A.valPayable], [A.downReceived, A.valReceivable]]) ins('T030H', { KTOPL: 'RPCA', HKONT: k, LKORR: corr, LSREA: ACC.exchange, LHREA: ACC.exchange, LSBEW: A.lossOpen, LHBEW: A.gainOpen });
  t030(sys, 'GNB', { bwmod: '', s: A.grirAdjust, h: A.notInvoiced }); t030(sys, 'BNG', { bwmod: '', s: A.grirAdjust, h: A.notDelivered });

  rules(sys, g => ({ ...g, GBOPCREATE: who }), day); // validation and substitution

  // --- Partner groups and number ranges
  ins('T077K', { KTOKK: 'ZDEU', NUMKR: '02' }); ins('T077D', { KTOKD: 'ZDEU', NUMKR: '05' }); ins('T077X', { ...E, KTOKD: 'ZDEU', TXT30: 'Customers Germany' }); range(sys, 'KREDITOR', '02', '0000300000', '0000399999'); range(sys, 'DEBITOR', '05', '0000400000', '0000499999');
  range(sys, 'RK_BELEG', '01', '0000000001', '0099999999', { sub: KOKRS_DE, level: r.int(3000, 5000) }); range(sys, 'FEBKO', '01', '00000001', '99999999', { level: r.int(2100, 2900) }); range(sys, 'J_1IINTNUM', '01', '0000000001', '9999999999', { level: r.int(700, 1900) });
  const years = [2023, 2024, 2025, 2026, 2027].map(String), used = { '01': 650, 17: 160, 18: 640, 19: 520, 20: 380, 14: 610, 16: 15 };
  for (const [n, ext] of [['00', 'X'], ['01'], ['04'], ['14'], ['16'], ['17'], ['18'], ['19'], ['20'], ['47'], ['48'], ['49'], ['50'], ['51']]) for (const y of years) { const from = n === '00' ? '009' : n; range(sys, 'RF_BELEG', n, from.padEnd(10, '0'), from.padEnd(10, '9'), { sub: DE, years: [y], ext, level: y === '2024' && used[n] ? +n * 1e8 + Math.round(used[n] * (0.9 + r.next() * 0.2)) : 0 }); }
  for (const bukrs of ['1000', '2000', DE]) range(sys, 'RF_BELEG', 'X1', '9100000000', '9199999999', { sub: bukrs, years });
  settings(sys, c, { who, day }); ledger(sys, c, day); access(c, ROLES, tcodes, STAFF); india(sys); cash(sys);
}

// Tax number of the right shape with a wrong check digit (ISO 7064, mod 11,10), so it cannot belong to a real firm.
function vatId(r) { const d = String(r.int(1, 9)) + pad(r.int(0, 9999999), 7); let p = 10; for (const x of d) { const s = (+x + p) % 10 || 10; p = 2 * s % 11; } return 'DE' + d + ((11 - p) % 10 + r.int(1, 9)) % 10; }

// ---------- Vendors and customers of 3000 ----------
// words|purpose|account|cost centre|tax|monthly or not|low|high|count
const VENDORS = lines(`Immobilien GmbH|Rent Speicherweg 14|rent|309100|V1|recurring|7800|9400|1
Leasing GmbH|Vehicle leasing|leasing|301200|V1|recurring|2900|4200|1
Energie GmbH|Electricity and heating|power|309100|V1|monthly|700|1700|1
Telekom Service GmbH|Telephone and data lines|telecom|309100|V1|monthly|380|900|1
Gebäudereinigung KG|Office cleaning|services|309100|V1|monthly|850|1300|1
Personalservice GmbH|Temporary staff|services|301100|V1|monthly|3200|9800|3
Industrieservice GmbH|Subcontracted service calls|services|301200|V1||900|7200|7
Werkzeughandel GmbH|Tools and measuring devices|repairs|301200|V1||120|2600|4
Ersatzteile KG|Parts for service calls|repairs|301100|V1||240|5400|4
Spedition GmbH|Freight|freight|301100|V1||180|1900|3
Paketdienst GmbH|Parcels|freight|301100|V1|monthly|160|620|1
Reisebüro GmbH|Train and flight tickets|travel|302100|V1||150|1900|1
Hotelbetriebe GmbH|Hotel nights|travel|301200|V2||95|880|3
Steuerberatung PartG|Bookkeeping review and tax advice|legal|309100|V1|monthly|900|2400|1
Rechtsanwälte|Legal advice|legal|309100|V1||400|4800|1
Systemhaus GmbH|IT support|office|309100|V1|monthly|650|2300|1
Bürobedarf KG|Office supplies|office|309100|V1||35|640|2
Messebau GmbH|Trade fair stand|adverts|302100|V1||1800|14000|1
Druckerei KG|Brochures|adverts|302100|V1||220|2700|1
Versicherungs AG|Liability and property insurance|insurance|309100|V0||1200|5200|1`).map(([w, text, a, kostl, tax, freq, lo, hi, n]) => ({ w, text, hkont: A[a] || ACC[a], kostl: kostl.padStart(10, '0'), tax, freq, lo: +lo, hi: +hi, n: +n }));
const ABROAD = lines(`Larkmoor Software Inc|US|Portland OR|97204|USD|Service planning software|office|309100|900|2600
Tidewell Analytics LLC|US|Raleigh NC|27601|USD|Vibration analysis reports|services|301200|700|3900
Fenbridge Instruments Ltd|GB|Leeds|LS2 7HY|GBP|Calibration of test benches|services|301100|400|2800`);
const FIRST = 'Ahlers Brandhof Carstens Deichgraf Eggers Falkenried Grootmoor Heidkamp Isestein Jürgens Kattwyk Lohbrügg Moorfleet Neuenfeld Oortkaten Petersen Quickborn Rissener Sievers Tatenberg Uhlenhof Vierland Wandsbeker Ziegler Altendeich Billwerder Curslack Dradenau Elbdeich Finkenwerd Gudendorf Harvest Ihnken Jenfeld Klostertor Langenhorn'.split(' ');
const TOWNS = lines(`Hamburg|20457|040
Hamburg|21107|040
Bremen|28195|0421
Kiel|24103|0431
Lübeck|23552|0451
Hannover|30159|0511
Rostock|18055|0381
Berlin|10999|030
Oldenburg|26122|0441
Bielefeld|33602|0521`);
const CUSTOMERS = 'Stadtwerke;Wasserverband;Papierfabrik GmbH;Chemie GmbH;Molkerei eG;Brauerei KG;Lebensmittel GmbH;Zuckerwerke AG;Schiffswerft GmbH;Hafenbetriebe GmbH;Kunststofftechnik GmbH;Anlagenbau GmbH;Textilwerke GmbH;Klinikum GmbH;Zementwerke GmbH'.split(';');
const DE_BANKS = [['90020011', 'Hanseatische Handelsbank'], ['92060022', 'Kreditverein Nordmark'], ['94030033', 'Sparverbund Küste'], ['97010044', 'Landkasse Weser']];

export function master(sys, c) {
  const { db } = sys, r = sys.rng.fork('finance/master'), out = { vendors: [], customers: [], costCentres: COST_DE }, created = [], names = r.shuffle(FIRST), used = new Set(), up = (s, n) => s.toUpperCase().slice(0, n).trim(); let adr = 61000, i = 0;
  people(sys, c);
  for (const [k, n] of DE_BANKS) put(sys, 'BNKA', { BANKS: 'DE', BANKL: k, ERDAT: GOLIVE, ERNAM: 'BATCHUSER', BANKA: n, ORT01: 'Hamburg', BNKLZ: k }); put(sys, 'BNKA', { BANKS: 'US', BANKL: '991000451', ERDAT: GOLIVE, ERNAM: 'BATCHUSER', BANKA: 'Harbor Community Bank', ORT01: 'Portland OR' }, { BANKS: 'GB', BANKL: '990451', ERDAT: GOLIVE, ERNAM: 'BATCHUSER', BANKA: 'Aire Mercantile Bank', ORT01: 'Leeds' });
  const firm = w => { for (;;) { const n = `${names[i++ % names.length]} ${w}`.slice(0, 35).trim(); if (!used.has(n)) { used.add(n); return n; } } };
  const date = () => r.chance(0.7) ? addDays('20231004', r.int(0, 80)) : addDays('20240103', r.int(0, 300)), account = (land = 'DE') => land === 'DE' ? { BANKS: 'DE', BANKL: r.pick(DE_BANKS)[0], BANKN: String(r.int(1, 9)) + pad(r.int(0, 99999999), 8) } : { BANKS: land, BANKL: land === 'US' ? '991000451' : '990451', BANKN: String(r.int(10, 98)) + pad(r.int(0, 999999), 6) };
  const partner = (x, D) => { // D: customer
    const [T, f] = D ? ['KNA1', 'KUNNR'] : ['LFA1', 'LIFNR'], a = pad(++adr, 10), street = x.land === 'DE' ? `${r.pick(['Industriestraße', 'Hafenstraße', 'Am Deich', 'Gewerbering', 'Werftweg', 'Lindenallee'])} ${r.int(1, 190)}` : r.pick(['Harbour Road 12', 'Mill Lane 4']), by = sys.users.by.de_head[0], kurz = up(x.name.replace(/[^A-Za-zÄÖÜäöü0-9]/g, ''), 10);
    db.insert(T, { [f]: x.id, [D ? 'KTOKD' : 'KTOKK']: 'ZDEU', ANRED: 'Firma', LAND1: x.land, NAME1: x.name, ORT01: x.ort, PSTLZ: x.plz, STRAS: street, TELF1: x.tel, SORTL: kurz, MCOD1: up(x.name, 25), MCOD3: up(x.ort, 25), SPRAS: x.land === 'DE' ? 'D' : 'E', ADRNR: a, ERDAT: x.from, ERNAM: by, STCEG: x.vat, STKZU: x.land === 'DE' ? 'X' : '' });
    db.insert('ADRC', { ADDRNUMBER: a, DATE_FROM: '00010101', DATE_TO: '99991231', NAME1: x.name, CITY1: x.ort, POST_CODE1: x.plz, STREET: street, COUNTRY: x.land, LANGU: 'D', SORT1: kurz, TEL_NUMBER: x.tel, ADDR_GROUP: 'BP', MC_NAME1: up(x.name, 25), MC_CITY1: up(x.ort, 25), MC_STREET: up(street, 25), TIME_ZONE: 'CET' });
    if (D) db.insert('KNB1', { KUNNR: x.id, BUKRS: DE, ERDAT: x.from, ERNAM: by, AKONT: x.land === 'DE' ? ACC.customer : acc(171000), ZTERM: x.zterm, ZUAWA: '012', ZWELS: '' }); else db.insert('LFB1', { LIFNR: x.id, BUKRS: DE, ERDAT: x.from, ERNAM: by, AKONT: x.land === 'DE' ? ACC.vendor : ACC.vendorImport, ZTERM: x.zterm, ZWELS: x.land === 'DE' ? (x.cheque ? 'SU' : 'U') : 'L', ZUAWA: '012', REPRF: 'X' });
    db.insert(D ? 'KNBK' : 'LFBK', { [f]: x.id, ...account(x.land), KOINH: x.name }); created.push({ date: x.from, user: by, cls: D ? 'DEBI' : 'KRED', id: x.id, tcode: D ? 'FD01' : 'FK01', tab: T });
  };
  const place = () => { const [ort, plz, dial] = r.pick(TOWNS); return { land: 'DE', ort, plz, tel: `${dial} ${r.int(20, 98)}${pad(r.int(0, 9999), r.int(4, 5))}${r.chance(0.35) ? '-0' : ''}`, vat: vatId(r) }; };
  for (const v of VENDORS) for (let n = 0; n < v.n; n++) { const x = { ...v, name: firm(v.w), ...place(), waers: 'EUR', zterm: r.weighted([['0002', 4], ['Z030', 5], ['Z015', 2], ['0001', 1]]), from: v.freq ? addDays('20231004', r.int(0, 60)) : date(), base: r2(r.int(v.lo, v.hi)) }; if (/Bürobedarf/.test(v.w) && !n) x.cheque = true; out.vendors.push(x); }
  for (const [name, land, ort, plz, waers, text, a, kostl, lo, hi] of ABROAD) out.vendors.push({ name, land, ort, plz, tel: `00 ${r.int(31, 48)} ${r.int(20, 89)} ${r.int(100000, 9999999)}`, vat: '', waers, text, hkont: A[a] || ACC[a], kostl: kostl.padStart(10, '0'), tax: 'V0', freq: '', lo: +lo, hi: +hi, base: +lo, zterm: 'Z030', from: date() });
  i = r.int(0, 9);
  for (let n = 0; n < 60; n++) { const abroad = n % 20 === 7 ? r.pick([['AT', 'Linz', '4020'], ['CH', 'Basel', '4051'], ['NL', 'Groningen', '9711']]) : null, w = r.pick(CUSTOMERS), p = place(); out.customers.push({ ...p, ...(abroad && { land: abroad[0], ort: abroad[1], plz: abroad[2], vat: '' }), name: w === 'Stadtwerke' || w === 'Wasserverband' ? firm(w).replace(/^(\S+) (\S+)$/, '$2 $1') : firm(w), zterm: r.weighted([['0002', 3], ['Z030', 6], ['Z015', 1], ['Z045', 1]]), from: n < 6 ? addDays(c.start, r.int(30, Math.max(31, daysBetween(c.start, c.end) - 90))) : date(), contract: n >= 6 && r.chance(0.35) ? r.int(4, 38) * 50 : 0, size: r.quantile([[0, 300], [0.5, 1750], [0.9, 7600], [1, 25000]]), slow: r.quantile([[0, -3], [0.5, 2], [0.85, 12], [1, 45]]), tax: abroad ? 'A0' : 'A1' }); }
  for (const [list, nr] of [[out.vendors, 300000], [out.customers, 400000]]) list.sort((a, b) => a.from === b.from ? (a.name < b.name ? -1 : 1) : a.from < b.from ? -1 : 1).forEach((x, n) => { x.id = pad(nr + n, 10); partner(x, list === out.customers); });
  db.update('NRIV', { OBJECT: 'KREDITOR', NRRANGENR: '02' }, { NRLEVEL: 300000 + out.vendors.length - 1 }); db.update('NRIV', { OBJECT: 'DEBITOR', NRRANGENR: '05' }, { NRLEVEL: 400000 + out.customers.length - 1 });
  if (+db.one('NRIV', { OBJECT: 'ADRNR', NRRANGENR: '01' }).NRLEVEL < adr) db.update('NRIV', { OBJECT: 'ADRNR', NRRANGENR: '01' }, { NRLEVEL: adr });
  // Change documents for what was created, numbered in step with their dates
  const top = +db.one('NRIV', { OBJECT: 'AENDBELEG', NRRANGENR: '01' }).NRLEVEL, taken = new Set(db.query('SELECT "CHANGENR" n FROM "CDHDR"').map(x => +x.n)), span = daysBetween('20140301', c.start);
  created.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : 1).forEach((x, n) => { let k = x.date < c.start ? Math.floor((top - 2000) * daysBetween('20140301', x.date) / span) : top - 1000 + n; while (taken.has(k)) k++; taken.add(k); const nr = pad(k, 10), t = pad(r.int(8, 16), 2) + pad(r.int(0, 59), 2) + pad(r.int(0, 59), 2);
    db.insert('CDHDR', { OBJECTCLAS: x.cls, OBJECTID: x.id, CHANGENR: nr, USERNAME: x.user, UDATE: x.date, UTIME: t, TCODE: x.tcode, CHANGE_IND: 'I', LANGU: 'D' }); db.insert('CDPOS', { OBJECTCLAS: x.cls, OBJECTID: x.id, CHANGENR: nr, TABNAME: x.tab, TABKEY: db.mandt + x.id, FNAME: 'KEY', CHNGIND: 'I' }); });
  // Some suppliers in India are still paid by cheque
  const fixed = new Set(sys.truth.flatMap(t => /VENDOR/.test(t.kind) ? t.key.split('+') : [])), list = sys.master.vendors.filter(v => v.waers === 'INR' && !v.avoid && !v.oneTime && !fixed.has(v.lifnr) && v.from < c.start);
  for (const v of r.shuffle(list).slice(0, 14)) for (const bukrs of v.bukrs) if (bukrs !== DE) db.update('LFB1', { LIFNR: v.lifnr, BUKRS: bukrs }, { ZWELS: 'CT' });
  sys.master.finance = out;
}

// ---------- People in Hamburg ----------
const STAFF = [['de_head', 'Head of accounting', ['Z_DE_FI_AP', 'Z_DE_FI_AR', 'Z_DE_FI_GL', 'Z_DE_FI_MASTER']], ['de_ap', 'Accounts payable', ['Z_DE_FI_AP']], ['de_ar', 'Accounts receivable', ['Z_DE_FI_AR']]];
function people(sys, c) {
  const { db } = sys, r = sys.rng.fork('finance/people'), first = r.shuffle('Anke Birte Carsten Dörte Eike Frauke Gesa Hauke Imke Jens Kerstin Levke Malte Nele Ole Petra Sönke Tjark Wiebke'.split(' ')), last = r.shuffle('Behrens Clasen Dierks Feddersen Gosch Hansen Ingwersen Jessen Kröger Lorenzen Matthiessen Nissen Paulsen Reimers Sönnichsen Thomsen Voss Wulff'.split(' ')), plain = s => s.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').toUpperCase(); let nr = +db.one('NRIV', { OBJECT: 'ADRP', NRRANGENR: '01' }).NRLEVEL;
  for (const [i, [job, title, roles]] of STAFF.entries()) {
    let id = (first[i][0] + plain(last[i])).slice(0, 12); if (db.count('USR02', { BNAME: id })) id = (id.slice(0, 11) + '2'); const pers = pad(++nr, 10), from = addDays('20230904', i * 6), admin = creator(c, r, from, 'basis');
    db.insert('USR02', { BNAME: id, GLTGV: from, GLTGB: '99991231', USTYP: 'A', CLASS: 'FINANCE', ANAME: admin, ERDAT: from, TRDAT: addDays(c.end, -r.int(0, 5)), LTIME: '08' + pad(r.int(0, 59), 2) + '10', CODVN: 'H', PWDCHGDATE: addDays(c.end, -r.int(10, 80)) });
    db.insert('USR21', { BNAME: id, PERSNUMBER: pers, ADDRNUMBER: '0000000014', IDADTYPE: 0 }); db.insert('ADRP', { PERSNUMBER: pers, DATE_FROM: '00010101', DATE_TO: '99991231', NAME_FIRST: first[i], NAME_LAST: last[i], NAME_TEXT: `${first[i]} ${last[i]}`, PROFESSION: title, LANGU: 'D', NAMCOUNTRY: 'DE', MC_NAMEFIR: first[i].toUpperCase(), MC_NAMELAS: last[i].toUpperCase(), PERSORIGIN: 'SU01' });
    for (const n of roles) { db.insert('AGR_USERS', { AGR_NAME: n, UNAME: id, FROM_DAT: from, TO_DAT: '99991231', CHANGE_DAT: from, CHANGE_TIM: '120000' }); const pro = db.select('AGR_1251', { AGR_NAME: n, OBJECT: 'S_TCODE' }, { limit: 1 })[0].AUTH.slice(0, 10); put(sys, 'UST04', { BNAME: id, PROFILE: pro }); for (const t of ROLES[n].show.split(' ')) if (!sys.unusedTcodes.includes(t)) { sys.displayTcodes[t] ||= []; if (!sys.displayTcodes[t].includes(id)) sys.displayTcodes[t].push(id); } }
    (sys.users.by[job] ||= []).push(id);
  }
  db.update('NRIV', { OBJECT: 'ADRP', NRRANGENR: '01' }, { NRLEVEL: nr }); sys.agrCache.clear();
  const head = sys.users.by.de_head[0]; sys.truth.push({ kind: 'SOD_CONFLICT', sub: 'access', key: head, objects: [head, ...STAFF[0][2]], fact: `${head} can create or change vendors (FK01, FK02) and pay them (F110, F-53)`, expected: 'conflict', note: 'Small office in Hamburg, one person has all roles' });
}

const bk = (act, bukrs) => ({ F_BKPF_BUK: { ACTVT: act, BUKRS: bukrs } }), koa = k => ({ F_BKPF_KOA: { ACTVT: '01 02 03', KOART: k } }), ALL = '1000 2000 3000';
export const ROLES = {
  Z_FI_AP_SPECIAL: { text: 'Down payments, parking and cheques', jobs: ['ap'], run: 'F-47 F-48 F-54 FV60 FB02 F-51 FBZ5 FCH5 FCH8 FCH9 FBRA FBL1N', show: 'FBV3 FCHN', idle: '', auth: { ...bk('01 02 03 77', '1000 2000'), ...koa('K S'), F_PAYR_BUK: { ACTVT: '01 02 03', BUKRS: '1000 2000' } } },
  Z_FI_BANK: { text: 'Bank statements and cashed cheques', jobs: ['accountant'], run: 'FEBAN FCHR F-04 FBCJ J1INCHLN J1INCERT J1INQEFILE FF63', show: 'FF67 FCHN FBL3N', idle: '', auth: { ...bk('01 02 03', '1000 2000'), ...koa('S K D'), F_BNKA_BUK: { ACTVT: '02 03', BUKRS: '1000 2000' }, F_FEBB_BUK: { ACTVT: '01 02 03', BUKRS: '1000 2000' } } },
  Z_FI_GL_PERIODIC: { text: 'Accruals, recurring entries, valuation, parked documents', jobs: ['controller', 'accountant'], run: 'FBS1 FBD1 FBV0 FBV1 F-03 F.05 F.19 F.80 F.81', show: 'F.15 FBD3', idle: '', auth: { ...bk('01 02 03 77', '1000 2000'), ...koa('S K D') } },
  Z_FI_INTERCOMPANY: { text: 'Cross-company postings', jobs: ['controller', 'accountant'], run: 'FB01 FBU8 F-04', show: 'FBU3', idle: '', auth: { ...bk('01 02 03', ALL), ...koa('S') } },
  Z_DE_FI_AP: { text: 'Germany: vendors and payments', jobs: [], run: 'FB60 FB65 F110 F-47 F-48 F-54 F-53 FV60 FBRA FB02', show: 'FBL1N FB03 FK03 FK10N', idle: '', auth: { ...bk('01 02 03 77', DE), ...koa('K S'), F_REGU_BUK: { BUKRS: DE, FBTCH: '02 03 11 12 13 14 15 21 23 25' }, F_REGU_KOA: { KOART: 'K', FBTCH: '02 03 11 12 13 14 15 21 23 25' } } },
  Z_DE_FI_AR: { text: 'Germany: customer invoices and receipts', jobs: [], run: 'FB70 FB75 FB02 F-29 F-39 FEBAN F-51', show: 'FBL5N FB03 FD10N', idle: '', auth: { ...bk('01 02 03', DE), ...koa('D S'), F_KNA1_BUK: { ACTVT: '03', BUKRS: DE }, F_FEBB_BUK: { ACTVT: '01 02 03', BUKRS: DE } } },
  Z_DE_FI_GL: { text: 'Germany: general ledger and closing', jobs: [], run: 'FB50 FB08 FB01 FBU8 FBD1 FBS1 F.81 F.05 F-04 F-03 F.13 OB52 F.07 F.16 FBV0 FF63', show: 'FBL3N FB03 FS10N S_ALR_87012277', idle: '', auth: { ...bk('01 02 03 77', DE), ...koa('S K D'), S_TABU_DIS: { ACTVT: '02 03', DICBERCLS: 'FC31' } } },
  Z_DE_FI_MASTER: { text: 'Germany: vendor master', jobs: [], run: 'FK02', show: 'FK03', idle: '', auth: { F_LFA1_APP: { ACTVT: '01 02 03', APPKZ: 'F' }, F_LFA1_BUK: { ACTVT: '01 02 03', BUKRS: DE } } },
};
export const tcodes = Object.fromEntries(lines(`F-04|Post with Clearing|SAPMF05A|122
F-29|Post Customer Down Payment|SAPMF05A|111
F-39|Clear Customer Down Payment|SAPMF05A|122
F-47|Down Payment Request|SAPMF05A|112
F-51|Post with Clearing|SAPMF05A|122
F-54|Clear Vendor Down Payment|SAPMF05A|113
F.15|ABAP/4 Report: List Recurr.Entries
F.19|G/L: Goods/Invoice Received Clearing
F.81|Reverse Posting for Accr./Defer.Docs
FB01|Post Document|SAPMF05A|100|F_BKPF_BUK ACTVT=01 BUKRS
FB70|Enter Outgoing Invoices|SAPMF05A|1099
FB75|Enter Outgoing Credit Memos|SAPMF05A|1099
FBD3|Display Recurring Entry
FBL5N|Customer Line Items|RFITEMAR|1000|F_BKPF_KOA ACTVT=03 KOART=D
FBS1|Enter Accrual/Deferral Doc.|SAPMF05A|100
FB05|Post with Clearing|SAPMF05A|122
FB1D|Clear Customer|SAPMF05A|131
FB1K|Clear Vendor|SAPMF05A|131
FB1S|Clear G/L Account|SAPMF05A|131
FBA2|Post Customer Down Payment|SAPMF05A|111
FBA3|Clear Customer Down Payment|SAPMF05A|122
FBA6|Down Payment Request|SAPMF05A|112
FBA7|Post Vendor Down Payment|SAPMF05A|110
FBA8|Clear Vendor Down Payment|SAPMF05A|113
FBB1|Post Foreign Currency Valn|SAPMF05A|100
FBCJ|Cash Journal|SAPMFCJ0|100|F_BKPF_BUK ACTVT=01 BUKRS
SARA|Archive Administration|SAPMAADM|100|S_ARCHIVE ACTVT=01
FBD5|Realize Recurring Entry|SAPMF05A|100
FBZ1|Post Incoming Payments|SAPMF05A|103
FBZ2|Post Outgoing Payments|SAPMF05A|103
FD01|Create Customer (Accounting)|SAPMF02D|106
FS10N|G/L Account Balance|RFGLBALANCE|1000
FBU3|Display Intercompany Document
FBU8|Reverse Cross-Company Code Document
FBV0|Post Parked Document
FBV1|Park Document
FBV3|Display Parked Document
FCH8|Cancel Check Payment|SAPMFCHK|750
FCH9|Void Issued Check|SAPMFCHK|700
FCHN|Check Register|RFCHKN00|1000
FCHR|Online Cashed Checks
FD10N|Customer Balance Display|RFARBALANCE|1000
FEBAN|Bank Statement Postprocessing
FF67|Manual Bank Statement
FF_5|Import Electronic Bank Statement|RFEBKA00|1000
FF63|Create Memo Record
J1INCHLN|Create Remittance Challan
J1INCERT|Print Withholding Tax Certificates
J1INQEFILE|Quarterly E-Filing of TDS Returns`).map(([t, text, pgm = '', dynpro = '', auth = '']) => { const [obj = '', ...f] = auth.split(' '); return [t, { text, pgm, dynpro, obj, fields: f.map(x => x.split('=')) }]; }));
