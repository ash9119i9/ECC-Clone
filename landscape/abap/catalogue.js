// The catalogue of custom programs. One company gets a part of it, with its own names, authors and limits.
// Only landscape.js and run.js read this file. What is listed under breaks, dynamic and so on is the answer key.
import { readFileSync } from 'node:fs';
import { Rng } from '../../core/util.js';
import { more, groupOf } from './more.js';
import { edges } from './edges.js';

const src = n => readFileSync(new URL(`./src/${n.toLowerCase()}.abap`, import.meta.url), 'utf8');
export const functionGroups = n => groupOf(n) ?? (n.startsWith('Z_FI') ? 'ZFI_PAY' : n.startsWith('Z_MM') ? 'ZMM_TOOLS' : 'ZRP_MAIL');

// Why a program stops working in S/4HANA. conf says how sure we are of the claim.
const B = {
  KONV: { objects: ['KONV'], conf: 'high', why: 'Reads price conditions from KONV. S/4HANA writes them to PRCD_ELEMENTS, so new orders have no rows in KONV and the values come out empty' },
  MATDOC: { objects: ['MKPF', 'MSEG'], conf: 'high', why: 'Changes MKPF and MSEG directly. S/4HANA keeps goods movements in MATDOC, the old tables are only read through views, so the change has no effect' },
  STOCK: { objects: ['MARD'], conf: 'high', why: 'Changes the stock quantity MARD-LABST directly. S/4HANA calculates stock from MATDOC, so the change has no effect' },
  INDEX: { objects: ['BSIS'], conf: 'high', why: 'Deletes and inserts BSIS rows directly. In S/4HANA BSIS is a read-only view on the universal journal. The change to BSEG would also not reach ACDOCA' },
  MATNR: { objects: ['MARD', 'MARA'], conf: 'high', why: 'The file line holds MATNR as a dictionary field. It grows from 18 to 40 characters in S/4HANA, so every later field in the file moves' },
  STATUS: { objects: ['VBUK', 'VBUP'], conf: 'high', why: 'Reads the document status from VBUK and VBUP. S/4HANA keeps it in VBAK, VBAP, LIKP and LIPS and no longer fills the old tables' },
  ORDER: { objects: ['BSEG'], conf: 'high', why: 'Uses BINARY SEARCH on BSEG rows that were never sorted. As a cluster table BSEG came back in key order, as a transparent table in HANA the order is not defined' },
  NATIVE: { objects: ['BKPF', 'BSIK'], conf: 'high', why: 'Native SQL in Oracle syntax (NVL, ROWNUM, outer join with (+), index hint). HANA does not accept all of it' },
  GLMASTER: { objects: ['SKA1', 'SKB1', 'SKAT', 'CSKA'], conf: 'medium', why: 'Inserts G/L accounts and cost elements directly. In S/4HANA both are one master record with an account type, which this program does not fill' },
  MB01: { objects: ['MB01'], conf: 'high', why: 'Batch input to MB01. The MB transactions are replaced by MIGO and give an error in S/4HANA' },
  MR01: { objects: ['MR01'], conf: 'high', why: 'Batch input to MR01, the old invoice verification. It does not exist in S/4HANA, MIRO replaces it' },
  XK01: { objects: ['XK01'], conf: 'high', why: 'Batch input to XK01. S/4HANA sends vendor maintenance to the business partner transaction BP, so the recorded screens do not appear' },
  ME21: { objects: ['ME21'], conf: 'medium', why: 'Batch input to ME21, which SAP lists as a classic transaction replaced by ME21N' },
};
const reads = (...t) => t; // compatibility views: reading still works

/* id     canonical name and file name            alt    other names for the same thing, picked by seed
   t      P program, I include, F function module, C class     title, by, on (created), chg (last change), tcode
   use    { n: runs per month, who, months, job, by }  no use = never run        p  chance that a company has it (default 1)
   runs   true: the ABAP really runs with run.js  breaks, decoy, year, dyn, auto  answer key
   vary   [[text, [choices]]]                     copy   { of, edits, note }: a near copy made from another program */
const DEFS = [
  { id: 'ZRP_LIST_F01', t: 'I', title: 'Common list routines', by: 'RAMESHK', on: '20140304', chg: '20151114', runs: true },
  { id: 'ZMM_OPEN_RECEIPTS', alt: ['OPEN_PO_ITEMS', 'PENDING_GRN'], title: 'Open receipts', by: 'SKULKARNI', on: '20140314', chg: '20180205', tcode: 'ZMM_OPENREC', use: { n: 9, who: 'buyers', job: 'OPEN_REC' }, runs: true, breaks: ['KONV'] },
  { id: 'ZMM_OPEN_RECEIPTS_NEW', title: 'Open receipts for stores', by: 'EXTMANOJ', on: '20180206', chg: '20190611', tcode: 'ZMM_OPENREC2', use: { n: 60, who: 'warehouse' }, runs: true, breaks: ['KONV'], p: .8,
    copy: { of: 'ZMM_OPEN_RECEIPTS', note: 'without vendor blocks', edits: [["      AND k~loekz = space\n", "      AND k~loekz = space\n      AND k~frgke <> 'B'\n"], ["USING 'Open receipts'", "USING 'Open receipts for stores'"]] } },
  { id: 'ZMM_OPEN_RECEIPTS_OLD', title: 'Open receipts', by: 'SKULKARNI', on: '20140314', chg: '20140622', runs: true, p: .7,
    copy: { of: 'ZMM_OPEN_RECEIPTS', note: '', edits: [[/  SELECT knumv kposn[\s\S]*?kinak = space\.\n\n/, ''], [/    l_kposn = wa_item-ebelp\.\n    LOOP AT it_cond[\s\S]*?ENDLOOP\.\n/, '    SELECT SINGLE netwr FROM ekpo INTO l_kwert WHERE ebeln = wa_item-ebeln AND ebelp = wa_item-ebelp.\n'], [/TYPES: BEGIN OF ty_cond[\s\S]*?END OF ty_cond\.\n/, ''], [',\n      it_cond TYPE STANDARD TABLE OF ty_cond,\n      wa_cond TYPE ty_cond.', '.'], ['      l_kposn TYPE konv-kposn,\n', ''], ['  SORT it_cond BY knumv kposn.\n', ''], [/\*& 22\.08\.20.*\n\*& 05\.02\.2018.*\n/, '*& 22.06.2014  SKULKARNI   deleted items excluded\n']] } },
  { id: 'ZMM_OPEN_RECEIPTS_COPY', title: 'Open receipts', by: 'NJOSHI', on: '20170919', chg: '20170919', runs: true, breaks: ['KONV'], p: .6, copy: { of: 'ZMM_OPEN_RECEIPTS', note: 'test for GST', edits: [["AND p~wepos = 'X'", "AND p~wepos = 'X' AND p~mwskz <> 'V0'"]] } },
  { id: 'ZMM_PO_FREIGHT', alt: ['PO_CONDITIONS'], title: 'Conditions per purchase order', by: 'SKULKARNI', on: '20150709', chg: '20150802', tcode: 'ZMM_POCOND', use: { n: 5, who: 'buyers' }, runs: true, breaks: ['KONV'] },
  { id: 'ZMM_SPEND_PLANT', alt: ['MIS_SPEND', 'PURCHASE_MIS'], title: 'MIS: purchase spend by plant', by: 'RAMESHK', on: '20150402', chg: '20150510', tcode: 'ZMM_MIS1', use: { n: 3, who: 'controller', job: 'MIS_SPEND' }, runs: true },
  { id: 'ZMM_SPEND_PLANT_BKP', title: 'MIS: purchase spend by plant', by: 'RAMESHK', on: '20150510', chg: '20150510', runs: true, p: .7, copy: { of: 'ZMM_SPEND_PLANT', note: 'backup before change', edits: [["  SKIP.\n  WRITE: /1 'Total spend INR', 50 g_all.\n", '']] } },
  { id: 'ZMM_PPV', alt: ['PRICE_VARIANCE'], title: 'Purchase price variance', by: 'RAMESHK', on: '20140618', chg: '20160111', tcode: 'ZMM_PPV', use: { n: 2, who: 'controller' }, runs: true, decoy: reads('MBEW'), vary: [["VALUE '10.0'", ["VALUE '10.0'", "VALUE '5.0'", "VALUE '15.0'"]]] },
  { id: 'ZMM_STOCK_VALUE', alt: ['STOCK_VALUATION'], title: 'Stock valuation by plant', by: 'VDESHMUKH', on: '20140303', chg: '20150827', tcode: 'ZMM_STKVAL', use: { n: 4, who: 'controller' }, runs: true, decoy: reads('MBEW', 'MARD') },
  { id: 'ZMM_STOCK_AGEING', alt: ['SLOW_MOVING'], title: 'Slow moving stock', by: 'VDESHMUKH', on: '20151121', chg: '20151121', tcode: 'ZMM_SLOWMOV', use: { n: 2, who: 'warehouse' }, runs: true, p: .85, decoy: reads('MSEG', 'MKPF', 'MBEW'), vary: [['DEFAULT 180', ['DEFAULT 180', 'DEFAULT 90', 'DEFAULT 365']]] },
  { id: 'ZMM_STOCK_AGEING_COPY', title: 'Slow moving stock', by: 'EXTMANOJ', on: '20160308', chg: '20160308', runs: true, p: .5, needs: 'ZMM_STOCK_AGEING', decoy: reads('MSEG', 'MKPF', 'MBEW'), copy: { of: 'ZMM_STOCK_AGEING', note: '', edits: [["shkzg = 'H'", "bwart IN ('201','261','551')"]] } },
  { id: 'ZMM_PR_PENDING', alt: ['OPEN_INDENTS'], title: 'Requisitions without order', by: 'NJOSHI', on: '20150917', chg: '20150917', tcode: 'ZMM_PRPEND', use: { n: 22, who: 'buyers' }, runs: true },
  { id: 'ZMM_VENDOR_PERF', alt: ['VENDOR_RATING'], title: 'On-time delivery by vendor', by: 'NJOSHI', on: '20160206', chg: '20170301', tcode: 'ZMM_VPERF', use: { n: 2, who: 'buyers' }, runs: true, p: .85, vary: [['p_grace TYPE i DEFAULT 3', ['p_grace TYPE i DEFAULT 3', 'p_grace TYPE i DEFAULT 5', 'p_grace TYPE i DEFAULT 7']]] },
  { id: 'ZMM_PO_RELEASE_PEND', title: 'Orders waiting for release', by: 'NJOSHI', on: '20151023', chg: '20151023', tcode: 'ZMM_RELPEND', use: { n: 12, who: 'buyers' }, runs: true, p: .8 },
  { id: 'ZMM_GRN_REGISTER', alt: ['GRN_LIST'], title: 'Goods receipt register', by: 'VDESHMUKH', on: '20140512', chg: '20170703', tcode: 'ZMM_GRNREG', use: { n: 14, who: 'warehouse' }, runs: true, decoy: reads('MSEG', 'MKPF') },
  { id: 'ZMM_PRICE_HISTORY', title: 'Last prices paid', by: 'SKULKARNI', on: '20150830', chg: '20150914', tcode: 'ZMM_LASTPRICE', use: { n: 8, who: 'buyers' }, runs: true, p: .85 },
  { id: 'ZMM_MATERIAL_LIST', title: 'Material list for stores', by: 'EXTMANOJ', on: '20140922', chg: '20140922', runs: true, p: .7 },
  { id: 'ZMM_STOCK_FILE', alt: ['WMS_STOCK_OUT'], title: 'Stock file to the warehouse system', by: 'EXTMANOJ', on: '20190620', chg: '20190812', use: { job: 'STOCK_TO_WMS' }, runs: true, breaks: ['MATNR'] },
  { id: 'ZMM_WMS_RETRY', title: 'Post failed warehouse IDocs again', by: 'EXTMANOJ', on: '20190705', chg: '20190718', use: { job: 'WMS_RETRY' } },
  { id: 'ZMM_PO_PRINT', title: 'Purchase order form', by: 'SKULKARNI', on: '20140312', chg: '20170705', use: { by: 'output' }, breaks: ['KONV'], dyn: 'Named in the output settings TNAPR (output type NEU). SAP starts it with PERFORM (RONAM) IN PROGRAM (PGNAM)' },
  { id: 'ZMM_PO_PRINT_TEST', title: 'Purchase order form', by: 'NJOSHI', on: '20170628', chg: '20170704', breaks: ['KONV'], p: .6, copy: { of: 'ZMM_PO_PRINT', note: 'GST layout', edits: [["element = 'ITEM_LINE'", "element = 'ITEM_LINE_GST'"]] } },
  { id: 'ZMM_MIGO_UPLOAD', alt: ['GRN_UPLOAD'], title: 'Goods receipts from Excel', by: 'VDESHMUKH', on: '20140608', chg: '20140614', breaks: ['MB01'], p: .8 },
  { id: 'ZMM_VENDOR_MIG_2014', title: 'Vendor load from old books', by: 'EXTMANOJ', on: '20140312', chg: '20140329', breaks: ['XK01'] },
  { id: 'ZMM_PO_UPLOAD', title: 'Purchase orders from planning sheet', by: 'SKULKARNI', on: '20140412', chg: '20140428', breaks: ['ME21'], p: .7 },
  { id: 'ZMM_STOCK_ADJUST', title: 'Correct storage location stock', by: 'VDESHMUKH', on: '20140804', chg: '20140804', breaks: ['STOCK'], p: .8 },
  { id: 'ZMM_GRN_TEXT_CHANGE', alt: ['GRN_REF_CHANGE'], title: 'Change delivery note number', by: 'VDESHMUKH', on: '20150213', chg: '20150213', tcode: 'ZMM_GRNREF', use: { n: 1, who: 'warehouse' }, breaks: ['MATDOC'], p: .8 },
  { id: 'ZMM_TRANSFER_STATUS', alt: ['DEPOT_TRANSFERS'], title: 'Open depot transfers', by: 'SKULKARNI', on: '20150411', chg: '20150502', tcode: 'ZMM_TRFSTAT', use: { n: 2, who: 'warehouse' }, runs: true, breaks: ['STATUS'], p: .8 },
  { id: 'ZFI_VENDOR_AGEING', title: 'Vendor ageing', by: 'RAMESHK', on: '20141019', chg: '20170707', tcode: 'ZFI_VAGE', use: { n: 10, who: 'ap' }, runs: true, decoy: reads('BSIK', 'BSAK'), vary: [['VALUE 30, c_b2 TYPE i VALUE 60, c_b3 TYPE i VALUE 90', ['VALUE 30, c_b2 TYPE i VALUE 60, c_b3 TYPE i VALUE 90', 'VALUE 30, c_b2 TYPE i VALUE 45, c_b3 TYPE i VALUE 90']]] },
  { id: 'ZFI_VENDOR_AGEING_NEW', title: 'Vendor ageing for management', by: 'NJOSHI', on: '20190402', chg: '20190402', tcode: 'ZFI_VAGE2', use: { n: 2, who: 'controller' }, runs: true, p: .7, decoy: reads('BSIK', 'BSAK'),
    copy: { of: 'ZFI_VENDOR_AGEING', note: 'other buckets for the board', edits: [[/VALUE 30, c_b2 TYPE i VALUE \d+, c_b3 TYPE i VALUE 90/, 'VALUE 45, c_b2 TYPE i VALUE 90, c_b3 TYPE i VALUE 180'], ["60 '1-30', 78 '31-60', 96 '61-90', 113 'Over 90'", "60 '1-45', 78 '46-90', 96 '91-180', 112 'Over 180'"]] } },
  { id: 'ZFI_VENDOR_AGEING_OLD', title: 'Vendor ageing', by: 'RAMESHK', on: '20141019', chg: '20141019', runs: true, p: .6, decoy: reads('BSIK'), copy: { of: 'ZFI_VENDOR_AGEING', note: '', edits: [[/  SELECT bukrs lifnr gjahr belnr buzei shkzg dmbtr zfbdt zbd1t FROM bsak[\s\S]*?augdt > p_key\.\n/, ''], [/\*& 07\.07\.2017.*\n/, '']] } },
  { id: 'ZFI_GRIR_REPORT', alt: ['GRIR_OPEN'], title: 'Goods received, not invoiced', by: 'RAMESHK', on: '20140328', chg: '20140401', tcode: 'ZFI_GRIR', use: { n: 6, who: 'ap' }, runs: true, decoy: reads('BSIS') },
  { id: 'ZFI_GRIR_REPORT_NEW', title: 'Goods received, not invoiced', by: 'EXTMANOJ', on: '20180301', chg: '20180301', runs: true, p: .6, decoy: reads('BSIS'), copy: { of: 'ZFI_GRIR_REPORT', note: 'small balances hidden', edits: [["DEFAULT '1.00'", "DEFAULT '100.00'"]] } },
  { id: 'ZFI_TDS_CERT', alt: ['TDS_16A', 'TDS_CERTIFICATE'], title: 'TDS per vendor for certificates', by: 'RAMESHK', on: '20140411', chg: '20160420', tcode: 'ZFI_TDS', use: { n: 5, who: 'ap', months: [4] }, runs: true, year: true, decoy: reads('BSIS', 'BSAS') },
  { id: 'ZFI_GRIR_PROVISION', alt: ['GRN_PROVISION'], title: 'Provision for goods not invoiced', by: 'VDESHMUKH', on: '20150329', chg: '20160330', use: { n: 3, who: 'controller', months: [3, 4] }, runs: true, year: true, vary: [['p_age TYPE i DEFAULT 15', ['p_age TYPE i DEFAULT 15', 'p_age TYPE i DEFAULT 10', 'p_age TYPE i DEFAULT 30']]] },
  { id: 'ZFI_VENDOR_TURNOVER', title: 'Purchases per vendor for tax audit', by: 'VDESHMUKH', on: '20150406', chg: '20210712', use: { n: 2, who: 'controller', months: [4] }, runs: true, year: true, p: .8, decoy: reads('LFC1') },
  { id: 'ZFI_PAYMENT_ADVICE', title: 'Payment advice', by: 'RAMESHK', on: '20140318', chg: '20161214', tcode: 'ZFI_ADVICE', use: { n: 8, who: 'ap' }, runs: true },
  { id: 'ZFI_GL_BALANCE', alt: ['TRIAL_BALANCE'], title: 'Trial balance for head office', by: 'VDESHMUKH', on: '20140415', chg: '20140511', tcode: 'ZFI_TB', use: { n: 2, who: 'controller' }, runs: true, decoy: reads('GLT0') },
  { id: 'ZFI_INPUT_GST', alt: ['GST_REGISTER'], title: 'Input GST register', by: 'NJOSHI', on: '20170728', chg: '20180918', tcode: 'ZFI_GSTIN', use: { n: 3, who: 'ap' }, runs: true },
  { id: 'ZFI_DUP_BILL_CHECK', title: 'Bill number booked twice', by: 'NJOSHI', on: '20180821', chg: '20180821', runs: true, p: .7, tcode: 'ZFI_DUPBILL' },
  { id: 'ZFI_COST_ITEMS', alt: ['LINE_ITEMS'], title: 'Line items per cost centre', by: 'EXTMANOJ', on: '20140816', chg: '20140816', tcode: 'ZFI_COSTL', use: { n: 2, who: 'controller' }, runs: true, breaks: ['ORDER'] },
  { id: 'ZFI_PRICE_CHANGES', title: 'Order price changes for audit', by: 'NJOSHI', on: '20170125', chg: '20170125', tcode: 'ZFI_POPRICE', use: { n: 1, who: 'controller' }, runs: true, p: .8 },
  { id: 'ZFI_PERIOD_CHECKS', title: 'Closing checks', by: 'EXTMANOJ', on: '20180303', chg: '20180303', tcode: 'ZFI_CLOSECHK', use: { n: 1, who: 'controller' }, runs: true },
  { id: 'ZFI_NEG_GRIR_CHECK', title: 'Invoiced more than received', by: 'EXTMANOJ', on: '20180303', chg: '20180303', use: { n: 1, who: 'controller', via: 'ZFI_PERIOD_CHECKS' }, runs: true, list: true },
  { id: 'ZFI_TAX_VS_GL_CHECK', title: 'Tax register against GL', by: 'EXTMANOJ', on: '20180305', chg: '20180305', use: { n: 1, who: 'controller', via: 'ZFI_PERIOD_CHECKS' }, runs: true, list: true, p: .75, decoy: reads('GLT0') },
  { id: 'ZFI_MSME_OVERDUE', alt: ['SMALL_VENDOR_DUES'], title: 'Overdue to small vendors', by: 'NJOSHI', on: '20190312', chg: '20240208', use: { n: 1, who: 'controller', via: 'ZFI_PERIOD_CHECKS' }, runs: true, list: .5, orYear: { n: 2, who: 'controller', months: [4] }, decoy: reads('BSIK') },
  { id: 'ZFI_BANK_FILE', alt: ['PAYMENT_FILE'], title: 'Payment file for the bank', by: 'NJOSHI', on: '20170211', chg: '20170530', tcode: 'ZFI_BANKFILE', use: { by: 'payment' }, runs: true },
  { id: 'ZFI_ASSIGNMENT_CHANGE', title: 'Mass change of assignment', by: 'RAMESHK', on: '20150514', chg: '20150606', tcode: 'ZFI_ZUONR', use: { n: 1, who: 'controller' }, breaks: ['INDEX'] },
  { id: 'ZFI_GL_MASTER_LOAD', title: 'G/L accounts for second company', by: 'VDESHMUKH', on: '20141109', chg: '20141109', breaks: ['GLMASTER'], p: .7 },
  { id: 'ZFI_DAYBOOK', title: 'Day book', by: 'EXTMANOJ', on: '20150122', chg: '20150122', tcode: 'ZFI_DAYBOOK', use: { n: 5, who: 'ap' }, breaks: ['NATIVE'], p: .85 },
  { id: 'ZFI_BILL_UPLOAD', title: 'Freight bills from sheet', by: 'RAMESHK', on: '20140616', chg: '20140616', breaks: ['MR01'], p: .75 },
  { id: 'ZRP_IDOC_SUMMARY', title: 'IDoc count by status', by: 'EXTMANOJ', on: '20160407', chg: '20160407', tcode: 'ZRP_IDOC', use: { n: 6, who: 'basis' }, runs: true, p: .85 },
  { id: 'ZRP_USER_LASTLOGON', title: 'Users not logged on', by: 'EXTMANOJ', on: '20170810', chg: '20170810', use: { job: 'USER_AUDIT' }, runs: true, p: .8 },
  { id: 'ZRP_JOB_MONITOR', title: 'Cancelled jobs', by: 'EXTMANOJ', on: '20160118', chg: '20160118', use: { job: 'JOB_MONITOR' }, runs: true, p: .8 },
  { id: 'ZTEST_RAVI', own: true, title: 'test', by: 'EXTMANOJ', on: '20140905', chg: '20140905', runs: true },
  { id: 'ZTEST_ALV_DEMO', title: 'alv demo', by: 'NJOSHI', on: '20150902', chg: '20150902', runs: true, p: .7 },
  { id: 'ZTEST_IDOC_SEG', title: 'idoc segments', by: 'EXTMANOJ', on: '20190627', chg: '20190627', runs: true, p: .7 },
  { id: 'Z_FI_PAYFILE_NEFT', t: 'F', title: 'Payment line, NEFT and RTGS', by: 'NJOSHI', on: '20170211', chg: '20170530', use: { by: 'payment', via: 'ZFI_BANK_FILE' }, runs: true, fmt: true },
  { id: 'Z_FI_PAYFILE_FIXED', t: 'F', title: 'Payment line, fixed length', by: 'NJOSHI', on: '20170214', chg: '20170214', use: { by: 'payment', via: 'ZFI_BANK_FILE' }, runs: true, fmt: .5 },
  { id: 'Z_MM_GET_LAST_PRICE', t: 'F', title: 'Last order price', by: 'SKULKARNI', on: '20141114', chg: '20141121', use: { by: 'badi', via: 'ZCL_IM_ME_PROCESS_PO' }, runs: true, breaks: ['KONV'] },
  { id: 'Z_MM_WMS_STOCK_READ', t: 'F', remote: true, title: 'Stock for the warehouse system', by: 'EXTMANOJ', on: '20190610', chg: '20190610', use: { by: 'wms' }, runs: true, decoy: reads('MARD'), dyn: 'Called from outside by the warehouse system through RFC. No program in this system calls it' },
  { id: 'Z_RP_SEND_MAIL', t: 'F', title: 'Send mail', by: 'EXTMANOJ', on: '20160120', chg: '20160120', p: .7 },
  { id: 'ZXM08U16', t: 'I', keep: true, title: 'User exit EXIT_SAPLMRMP_010', by: 'RAMESHK', on: '20140619', chg: '20150211', use: { by: 'exit' }, auto: 'User exit EXIT_SAPLMRMP_010 includes it. SAP runs it for every invoice in MIRO', vary: [['VALUE 180', ['VALUE 180', 'VALUE 90', 'VALUE 365']]] },
  { id: 'ZCL_IM_ME_PROCESS_PO', t: 'C', keep: true, title: 'Purchase order checks', by: 'SKULKARNI', on: '20141121', chg: '20141121', use: { by: 'badi' }, auto: 'Implements the BAdI ME_PROCESS_PO_CUST. SAP runs it for every order in ME21N and ME22N', vary: [['l_pct > 25', ['l_pct > 25', 'l_pct > 10', 'l_pct > 15', 'l_pct > 50']]] },
];

const AUTHORS = ['SKULKARNI', 'RAMESHK', 'VDESHMUKH', 'NJOSHI', 'EXTMANOJ'];
const OTHER = ['PSUBRAMANI', 'AGUPTA', 'RNAIR', 'KREDDY', 'SBANERJEE', 'MPATEL', 'TIYER', 'DCHOWDHURY', 'HSHAH', 'LMENON', 'BSINGH', 'GRAO'], CONTRACTOR = ['EXTARUN', 'EXTVIJAY', 'CONS_ABAP1', 'EXTSURESH'];
const memo = new Map();
/* The objects one company has: [{ ...definition, name, text, by, breaks:[{ code, objects, conf, why }] }]. */
export function build(seed = 'ravi') {
  if (memo.has(seed)) return memo.get(seed);
  const r = new Rng(seed).fork('code'), ravi = seed === 'ravi', prefix = ravi ? { MM: 'ZMM_', FI: 'ZFI_', RP: 'ZRP_' } : r.pick([{ MM: 'ZMM_', FI: 'ZFI_', RP: 'ZRP_' }, { MM: 'ZMMR_', FI: 'ZFIR_', RP: 'ZBCR_' }, { MM: 'ZM_', FI: 'ZF_', RP: 'ZG_' }, { MM: 'YMM_', FI: 'YFI_', RP: 'YBC_' }]);
  const people = ravi ? AUTHORS : [...r.shuffle(OTHER).slice(0, 4), r.pick(CONTRACTOR)], who = Object.fromEntries(AUTHORS.map((a, i) => [a, people[i]]));
  const take = DEFS.filter(d => { const x = r.next(); return ravi || x < (d.p ?? 1); }), has = id => take.some(d => d.id === id), chosen = take.filter(d => (!d.copy || has(d.copy.of)) && (!d.needs || has(d.needs)));
  const names = new Map(), stem = new Map();
  for (const d of chosen) { // copies follow the name of their original
    const m = /^Z(MM|FI|RP)_(.+)$/.exec(d.id); if (!m) { names.set(d.id, d.own && !ravi ? 'ZTEST_' + people[4].replace(/^(EXT|CONS_)/, '') : d.id); continue; }
    const base = d.copy ? d.copy.of.slice(4) : m[2]; if (!stem.has(base)) stem.set(base, ravi || !d.alt || r.chance(.4) ? base : r.pick(d.alt));
    names.set(d.id, prefix[m[1]] + stem.get(base) + (d.copy ? m[2].slice(base.length) : ''));
  }
  const ids = [...names.keys()].sort((a, b) => b.length - a.length), re = new RegExp(`(?<![A-Z0-9_])(${ids.join('|')}|${AUTHORS.join('|')}|Z(?:MM|FI|RP)_(?=PAYFILE_|PERIOD))(?![A-Z0-9_]${'' /* whole names only */})|(?<![A-Z0-9_])ZFI_PAYFILE_`, 'gi');
  const rename = t => t.replace(re, m => { const u = m.toUpperCase(), n = names.get(u) ?? who[u] ?? (u === 'ZFI_PAYFILE_' ? prefix.FI + 'PAYFILE_' : m); return m === m.toLowerCase() ? n.toLowerCase() : n; });
  const base = new Map(), body = d => {
    if (base.has(d.id)) return base.get(d.id);
    let t;
    if (d.copy) {
      const of = DEFS.find(x => x.id === d.copy.of); t = body(of); const y = s => `${s.slice(6)}.${s.slice(4, 6)}.${s.slice(0, 4)}`;
      for (const [a, b] of d.copy.edits) { const n = t.replace(a, b); if (n === t) throw new Error(`${d.id}: an edit does not match: ${a}`); t = n; }
      t = t.replace(new RegExp(of.id, 'g'), d.id).replace(new RegExp(of.id.toLowerCase(), 'g'), d.id.toLowerCase());
      if (d.copy.note) { const l = t.split('\n'), i = l.findIndex(x => /^REPORT/i.test(x)); l.splice(l[0].startsWith('REPORT') ? 1 : i, 0, `*& ${y(d.on)}  ${d.by}  copy of ${of.id}, ${d.copy.note}`); t = l.join('\n'); }
    } else { t = src(d.id); for (const [a, choices] of d.vary ?? []) { if (!t.includes(a)) throw new Error(`${d.id}: "${a}" is not in the source`); t = t.replace(a, ravi ? choices[0] : r.pick(choices)); } }
    base.set(d.id, t); return t;
  };
  const out = chosen.map(d => {
    const text = rename(body(d)), o = { t: 'P', ...d, name: names.get(d.id), text, by: who[d.by], breaks: (d.breaks ?? []).map(code => ({ code, ...B[code] })) };
    if (typeof d.list === 'number') { o.list = ravi || r.chance(d.list); if (!o.list && d.orYear) { o.use = d.orYear; o.year = true; } }
    if (typeof d.fmt === 'number') { o.fmt = ravi ? false : r.chance(d.fmt); if (!o.fmt) o.use = undefined; }
    if (o.use?.via) o.use = { ...o.use, via: names.get(o.use.via) };
    if (d.tcode) o.tcode = d.tcode.replace(/^Z(MM|FI|RP)_/, (_, a) => prefix[a]);
    if (o.use?.n && !ravi) o.use = { ...o.use, n: Math.max(1, Math.round(o.use.n * (.6 + r.next() * .9))) };
    return o;
  });
  // Some useful reports have fallen out of use in some companies.
  if (!ravi) for (const o of out) if (['ZMM_VENDOR_PERF', 'ZMM_PRICE_HISTORY', 'ZMM_PO_RELEASE_PEND', 'ZFI_PRICE_CHANGES', 'ZRP_IDOC_SUMMARY', 'ZMM_TRANSFER_STATUS'].includes(o.id) && r.chance(.25)) o.use = undefined;
  const extra = more({ seed, ravi, prefix, people, taken: out.map(o => o.name), nameOf: id => names.get(id) }), objects = [...out, ...extra.objects];
  const result = { ...extra, objects, prefix, people, seed, byId: Object.fromEntries(objects.map(o => [o.id, o])), nameOf: id => names.get(id), rename };
  for (const o of edges(result)) { objects.push(o); result.byId[o.id] = o; }
  memo.set(seed, result); return result;
}
export const sources = seed => new Map(build(seed).objects.map(o => [o.name, o.text]));
