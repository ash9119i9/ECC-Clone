// Settings of finance that every system has and that no transaction of ours has to read: posting keys, reversal reasons, tolerances, balance sheet structure, rules for bank statements, cheque lots, business places, cash journal.
import { ACC } from '../../setup/company.js';
import { pad } from '../../core/util.js';
import { acc, glAccount, lines, put, range } from '../kit.js';
import { A, DE, TAX } from './setup.js';
import { homeState } from '../../modules/fi-gst.js';
// Business place and name of the state, by SAP's region code
const STATES = { 13: ['MH01', 'Maharashtra'], 11: ['KL01', 'Kerala'], 36: ['TS01', 'Telangana'], '06': ['GJ01', 'Gujarat'], 22: ['TN01', 'Tamil Nadu'], 24: ['UP01', 'Uttar Pradesh'] };

const E = { SPRAS: 'E' }, INDIA = ['1000', '2000'];
// key|account type|side|reversed with|turnover, payment or special G/L|text
const KEYS = lines(`01|D|S|12|U|Invoice
02|D|S|11|U|Reverse credit memo
04|D|S|14||Other receivables
05|D|S|15|Z|Outgoing payment
06|D|S|16|Z|Payment difference
07|D|S|17||Other clearing
08|D|S|18||Payment clearing
09|D|S|19|S|Special G/L debit
11|D|H|02|U|Credit memo
12|D|H|01|U|Reverse invoice
14|D|H|04||Other payables
15|D|H|05|Z|Incoming payment
16|D|H|06|Z|Payment difference
17|D|H|07||Other clearing
18|D|H|08||Payment clearing
19|D|H|09|S|Special G/L credit
21|K|S|32|U|Credit memo
22|K|S|31|U|Reverse invoice
24|K|S|34||Other receivables
25|K|S|35|Z|Outgoing payment
26|K|S|36|Z|Payment difference
27|K|S|37||Clearing
28|K|S|38||Payment clearing
29|K|S|39|S|Special G/L debit
31|K|H|22|U|Invoice
32|K|H|21|U|Reverse credit memo
34|K|H|24||Other payables
35|K|H|25|Z|Incoming payment
36|K|H|26|Z|Payment difference
37|K|H|27||Other clearing
38|K|H|28||Payment clearing
39|K|H|29|S|Special G/L credit
40|S|S|50||Debit entry
50|S|H|40||Credit entry
70|A|S|75||Debit asset
75|A|H|70||Credit asset
80|S|S|90||Stock initial entry
81|S|S|91||Costs
83|S|S|93||Price difference
84|S|S|94||Consumption
85|S|S|95||Change in stock
86|S|S|96||GR/IR debit
89|M|S|99||Stock inwards movement
90|S|H|80||Stock initial entry
91|S|H|81||Costs
93|S|H|83||Price difference
94|S|H|84||Consumption
95|S|H|85||Change in stock
96|S|H|86||GR/IR credit
99|M|H|89||Stock outwards movement`);
// Balance sheet and profit and loss: number of the item|level|text|account ranges
const STATEMENT = lines(`10|1|Assets|
11|2|Fixed assets|1000-32999
12|2|Stock|300000-319999 399999-399999 790000-793999
13|2|Receivables|140000-141999 171000-171999
14|2|Taxes and advances|154000-155999 159000-159999 170000-170999
15|2|Cash and bank|113000-113999
20|1|Equity and liabilities|
21|2|Equity|70000-70999 900000-900999
22|2|Loans|165000-165999
23|2|Payables|160000-161999
24|2|Goods received, not invoiced|191000-192999
25|2|Taxes, wages and provisions|175000-177999 193000-193999
26|2|Clearing accounts|194000-199999
30|1|Profit and loss|
31|2|Sales|800000-808999 870000-870999 888000-888999 880000-880999
32|2|Change in stock and own work|811000-811999 890000-895999
33|2|Material|281000-281999 231000-231999 283000-283099 400000-405999
34|2|Personnel|420000-449999
35|2|Depreciation|211000-211999
36|2|Other cost|209100-209100 417000-417999 451000-479999
37|2|Other income and gains|200000-200999 230000-230999 250000-250999 271000-271999 276000-276999 283100-283100 820000-825999
38|2|Interest|240000-240999 274000-274999
39|2|Income tax|290000-290999`);
export const JOURNAL = { 1000: '0001', 2000: '0001' }, cashLines = () => ({ '0001': [A.travel, 'Travel advance and local travel'], '0002': [acc(472000), 'Fuel for company cars'], '0003': [ACC.office, 'Office and canteen small purchases'], '0004': [ACC.freight, 'Loading and local transport'] });

export function settings(sys, c, { who, day }) {
  const { db } = sys, ins = (t, ...rows) => put(sys, t, ...rows), old = '20140401';
  // Cash management and forecast is not used, so documents carry no planning level.
  db.update('T001', {}, { XFDIS: '', XFDMM: '' });
  for (const [k, koart, s, back, kind, text] of KEYS) { ins('TBSL', { BSCHL: k, SHKZG: s, KOART: koart, STBSL: back, XUMSW: kind === 'U' ? 'X' : '', XZAHL: kind === 'Z' ? 'X' : '', XSONU: kind === 'S' ? 'X' : '' }); ins('TBSLT', { ...E, BSCHL: k, UMSKZ: '', LTEXT: text.slice(0, 20) }); }
  for (const [k, u, t] of [['29', 'A', 'Down payment made'], ['39', 'A', 'Reverse down payment'], ['39', 'F', 'Down pmt request'], ['19', 'A', 'Down payment received'], ['09', 'A', 'Reverse down payment']]) ins('TBSLT', { ...E, BSCHL: k, UMSKZ: u, LTEXT: t.slice(0, 20) });
  for (const [k, t, other] of [['01', 'Reversal in current period'], ['02', 'Reversal in closed period', 'X'], ['05', 'Accrual or deferral', 'X']]) { ins('T041C', { STGRD: k, XABWD: other || '' }); ins('T041CT', { ...E, STGRD: k, TXT40: t }); }
  for (const b of [...INDIA, DE]) { const eur = b === DE; ins('T043T', { RFPRO: '', BUKRS: b, MAXBT: eur ? 1e6 : 1e9, MAXEB: eur ? 250000 : 1e8, MAXSK: 5, BETRS: eur ? 5 : 100, BETRH: eur ? 5 : 100, PROZS: 1, PROZH: 1, SKNTS: eur ? 2 : 50, SKNTH: eur ? 2 : 50 }); ins('T043S', { BUKRS: b, TOGRU: '', BETRS: eur ? 1 : 10, BETRH: eur ? 1 : 10, PROZS: 1, PROZH: 1 }); }

  // One business place per Indian company: all its plants are in one state. The GST number is added once the group companies exist as partners.
  for (const b of INDIA) ins('J_1BBRANCH', { BUKRS: b, BRANCH: STATES[homeState(db, b)][0], NAME: `${db.one('T001', { BUKRS: b }).ORT01}, ${STATES[homeState(db, b)][1]}`, ADRNR: db.one('T001', { BUKRS: b }).ADRNR });

  // Income tax
  const gl = (nr, text, x) => glAccount(sys, { saknr: nr, text, on: day, by: who, ...x }), india = nr => { db.delete('SKB1', { BUKRS: DE, SAKNR: nr }); };
  gl(TAX.expense, 'Income tax', { fstag: 'G004' }); gl(TAX.trade, 'Trade tax', { bukrs: DE }); gl(TAX.provision, 'Provision for income tax', { type: 'B' }); gl(TAX.advance, 'Advance income tax', { type: 'B' }); india(TAX.advance);

  // Financial statement version for the balance sheet report
  ins('T011', { VERSN: 'RPBS', DSPRA: 'E', KTOPL: 'RPCA', AKTVA: '10', PSSVA: '20', ERGGV: '30', XERGS: '' }); ins('T011T', { ...E, VERSN: 'RPBS', VSTXT: 'Balance sheet and profit and loss, group' });
  const id = new Map(STATEMENT.map(([k], i) => [k, pad(i + 1, 6)])), kids = k => STATEMENT.filter(x => +x[1] === 2 && x[0][0] === k[0]), top = STATEMENT.filter(x => x[1] === '1');
  STATEMENT.forEach(([k, level, , ranges]) => {
    const list = level === '1' ? top : kids(k), next = list[list.findIndex(x => x[0] === k) + 1];
    ins('FAGL_011PC', { VERSN: 'RPBS', ID: id.get(k), TYPE: 'POST', ERGSL: k, PARENT: level === '1' ? '' : id.get(k[0] + '0'), CHILD: level === '1' ? id.get(kids(k)[0][0]) : '', NEXTN: next ? id.get(next[0]) : '', STUFE: level, AEDAT: old, USNAM: who });
    ins('FAGL_011TC', { VERSN: 'RPBS', ...E, ERGSL: k, DATUM: old, UZEIT: '100000' });
    for (const x of ranges ? ranges.split(' ') : []) { const [from, to] = x.split('-'); ins('FAGL_011ZC', { VERSN: 'RPBS', ERGSL: k, KTOPL: 'RPCA', VONKT: acc(from), BISKT: acc(to), XSOLL: 'X', XHABN: 'X' }); }
  });

  // Rules that turn a bank statement line into a posting: which posting key and account symbol for each business transaction
  ins('T033E', { ANWND: '0001', BLART: 'SA', BEIG1: 'X' });
  for (const [vg, s1, k1, s2, k2] of [['TROU', '40', 'OUT', '50', 'BANK'], ['CHOU', '40', 'CHEQUES', '50', 'BANK'], ['UNKN', '40', 'BANK', '50', 'UNKNOWN'], ['CUST', '40', 'BANK', '50', 'UNKNOWN'], ['RETN', '40', 'BANK', '50', 'UNKNOWN'], ['DEBI', '40', 'UNKNOWN', '50', 'BANK'], ['CHRG', '40', 'CHARGES', '50', 'BANK'], ['INTR', '40', 'BANK', '50', 'INTEREST']]) ins('T033F', { ANWND: '0001', EIGR1: vg, EIGR2: '1', BSCH1: s1, KTOS1: k1, BSCH2: s2, KTOS2: k2 });
  for (const [k, a] of [['BANK', ACC.bank], ['OUT', ACC.bankOut], ['CHEQUES', A.cheques], ['UNKNOWN', A.unknown], ['CHARGES', A.charges], ['INTEREST', A.interest]]) ins('T033G', { ANWND: '0001', KTOPL: 'RPCA', KTOSY: k, KOMO1: '+', KOMO2: '+', KONTO: a });

  // Printed cheques lie in lots. The first lot is used up, the second one is in use.
  for (const k of db.select('T012K', {}, { order: 'BUKRS' })) { const n = +k.BUKRS * 100, x = { ZBUKR: k.BUKRS, HBKID: k.HBKID, HKTID: k.HKTID, XCHCH: 'X' }; ins('PCEC', { ...x, STAPL: 1, CHECF: pad(n - 1999, 6), CHECT: pad(n, 6), FSTAP: 2, CHECL: pad(n, 6), STAPI: 'First lot', PURDT: '20220615' }, { ...x, STAPL: 2, CHECF: pad(n + 1, 6), CHECT: pad(n + 3000, 6), STAPI: 'Lot in use', PURDT: '20240611' }); }

  // Petty cash in India, one cash journal per company
  for (const [b, nr] of Object.entries(JOURNAL)) {
    ins('TCJ_C_JOURNALS', { COMP_CODE: b, CAJO_NUMBER: nr, GL_ACCOUNT: A.cash, CURRENCY: 'INR', DOC_TYPE_SK: 'SA', DOC_TYPE_SO: 'SA', DOC_TYPE_KZ: 'KZ', DOC_TYPE_DZ: 'DZ' }); ins('TCJ_CJ_NAMES', { LANGU: 'E', COMP_CODE: b, CAJO_NUMBER: nr, CAJO_NAME: 'Petty cash ' + db.one('T001', { BUKRS: b }).ORT01 });
    for (const [t, [hkont]] of Object.entries(cashLines())) ins('TCJ_TRANSACTIONS', { COMP_CODE: b, TRANSACT_NUMBER: t, TRANSACT_TYPE: 'E', GL_ACCOUNT: hkont, TAX_CODE: 'V0' }); ins('TCJ_TRANSACTIONS', { COMP_CODE: b, TRANSACT_NUMBER: '0010', TRANSACT_TYPE: 'C', GL_ACCOUNT: ACC.bank });
    range(sys, 'CAJO_DOC2', '01', '0000000001', '0999999999', { sub: b, level: sys.rng.fork('finance/cash' + b).int(3000, 5200) });
  }
}

// Once all partners exist: IBAN of German accounts, and the GST number of the Indian companies, which their partner records already have.
export function afterMaster(sys, iban) {
  const { db } = sys, day = '20240101', ins = r => put(sys, 'TIBAN', r);
  for (const [t, key] of [['LFBK', 'LIFNR'], ['KNBK', 'KUNNR']]) for (const b of db.select(t, { BANKS: 'DE' }, { order: `${key}, BANKL, BANKN` })) { const x = iban(b.BANKS, b.BANKL, b.BANKN); if (x) ins({ BANKS: b.BANKS, BANKL: b.BANKL, BANKN: b.BANKN, BKONT: b.BKONT || '', IBAN: x, VALID_FROM: day, ERNAM: 'BATCHUSER', ERDAT: day, TABNAME: t, TABKEY: (db.mandt + b[key] + b.BANKS + b.BANKL).slice(0, 24) }); }
  for (const k of db.select('T012K', { BUKRS: DE })) { const h = db.one('T012', { BUKRS: DE, HBKID: k.HBKID }), x = iban(h.BANKS, h.BANKL, k.BANKN); if (x) ins({ BANKS: h.BANKS, BANKL: h.BANKL, BANKN: k.BANKN, BKONT: k.BKONT || '', IBAN: x, VALID_FROM: day, ERNAM: 'BATCHUSER', ERDAT: day, TABNAME: 'T012K', TABKEY: db.mandt + DE + k.HBKID + k.HKTID }); }
  for (const b of INDIA) { const n = db.one('KNA1', { KUNNR: 'C' + b })?.STCD3; if (n) db.update('J_1BBRANCH', { BUKRS: b }, { STCD1: n }); }
}
