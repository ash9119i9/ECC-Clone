# Finance and controlling: would a customer's ECC look like this?

Independent review of `systems/ravi/ecc.db`, build of 23 Dec 2026 16:16. I read the rows, not the code, and not `truth/answers/`. Planted kinds are left out. "Own knowledge" means that I found no page to confirm it.

## Answer

The documents are good. I followed about 100 from end to end, and posting keys, signs, tax lines, clearing, reference keys and number ranges are right. GLT0, LFC1 and KNC1 agree with the line items (one planted difference).
The balance sheet is not believable: the main company loses more than a quarter of its sales every year and lives on short-term loans, and nobody reacts.
Some fields and tables that SAP always fills are empty, and BKPF-TCODE holds codes that a real BKPF doesn't show.

## The statements

From GLT0, in millions. INR for 1000 and 2000, EUR for 3000. FY2024 of 1000 and 2000 can't be judged (finding 3).

| Profit and loss | 1000 FY2025 | 1000 FY2026, 8 months | 2000 FY2025 | 2000 FY2026, 8 months | 3000 2025 | 3000 2026, 11 months |
| --- | --- | --- | --- | --- | --- | --- |
| Sales less discounts | 728.2 | 473.1 | 106.1 | 76.5 | 3.0 | 3.0 |
| Cost of goods sold | 502.0 | 321.6 | 67.1 | 45.2 | - | - |
| Wages, salaries, social cost | 264.6 | 190.8 | 17.1 | 12.1 | 1.3 | 1.2 |
| Depreciation | 21.2 | 15.8 | 1.3 | 1.0 | 0 | 0 |
| Interest | 29.3 | 42.1 | 0.3 | 0.3 | 0 | 0 |
| Income tax | none | none | none | none | none | none |
| **Result** | **-205.1** | **-183.3** | **-28.1** | **-20.1** | **+0.44** | **+0.83** |

| Balance sheet at the end | 1000 FY2025 | 1000 Nov 2026 | 2000 FY2025 | 2000 Nov 2026 | 3000 2025 | 3000 Nov 2026 |
| --- | --- | --- | --- | --- | --- | --- |
| Fixed assets, net | 232.6 | 249.3 | 5.8 | 5.8 | 0 | 0 |
| Stock and work in process | 336.7 | 412.0 | 22.5 | 26.6 | - | - |
| Receivables | 194.2 | 195.0 | 23.8 | 22.6 | 0.41 | 0.47 |
| Main bank account | 83.2 | 60.2 | 28.2 | 25.8 | 1.14 | 1.70 |
| Payables | 93.8 | 62.4 | 53.6 | 70.9 | 0.08 | 0.05 |
| Bank loans | 553.1 | 826.0 | 4.4 | 4.8 | - | - |
| Equity with the result | 170.7 | **-12.7** | 18.6 | **-1.5** | 1.2 | 2.1 |

Plausible for 640 employees: sales, pay per head, receivables (about two months), depreciation, and an interest rate near 9 %. Not plausible: the result, loans, spare parts, equity and the missing income tax.

- **Only grow:** term loan 165000, spares 303000, receivables from company 2000 (141000), input IGST 154012.
- **Never clear:** 191200, 192100, 192150, 192200, 199990 and 399999 (findings 11 and 13).
- **Never posted:** 113200, 113205, 113300 petty cash, 154020 to 154022, 283000, 893010. A few unused accounts are normal, but an Indian factory without petty cash is not.

## Must fix

| # | Finding | Evidence | What a real ECC has | How sure | Owner |
| --- | --- | --- | --- | --- | --- |
| 1 | Company 1000 is bankrupt, and a loan fills the hole | GLT0 account 165000: 74.5 million at the end of FY2024, 553.1 a year later, 826.0 in Nov 2026. BKPF text "Short-term loan drawn": always 25 or 50 million, always at 08:45:00; 22 drawn (850 million), 3 paid back (75 million). Result -205.1 on net sales of 728.2; equity below zero in 1000 and 2000 | A profit or a small loss, a credit line that moves up and down, stock that follows sales. An analysis of margin, cash or working capital only finds the simulator here. Correct the causes (findings 2 and 10), not the loan | Certain, plain arithmetic | finance, with base and controlling |
| 2 | Offices consume spare parts worth a quarter of sales | `SELECT KOSTL, SUM(DMBTR) FROM BSEG WHERE HKONT='0000403000' AND KOSTL<>'' AND GJAHR='2025' AND SHKZG='S' GROUP BY 1`: Finance and accounts 19.8 million, Administration 18.0, Information systems 9.6. All cost centres of 1000: 195.8 million in FY2025. Spares receipts were 323 million that year, so stock rose from 66 to 221 and then to 308 million | Offices draw almost nothing from stores. Spares go to maintenance orders (here only 9 million) or are sold. Stores consumption is a few per cent of sales | Certain | base |
| 3 | The books start on 30 November 2024 | GLT0 FY2024, company 1000: sales 800000, salaries 430000 and material 400000 are 0 in periods 1 to 7, while depreciation 211000 has 7.4 million. Two FB50 documents post 264 million straight to retained earnings 900000 ("Opening balance production", "Opening balance customers"). `SELECT CPUTM,TCODE,COUNT(*) FROM BKPF WHERE CPUDT='20241130' GROUP BY 1,2`: F-22 631 documents at 05:00:00, FB60 74 at 03:00:00, all BATCHUSER with posting dates back to March 2024 and offset 399999 | The master data says live since April 2014. Then the open items have their own entry dates and users, their offset is sales or cost, and GLT0 has every period of the year. Old documents can be archived, but the totals stay. Company 3000 at least has "Totals 01-11/2024"; do the same for 1000 and 2000 | Certain | finance |
| 4 | Transaction codes that BKPF doesn't store | `SELECT TCODE, COUNT(*) FROM BKPF WHERE TCODE LIKE 'F-%' GROUP BY 1`: 11,675 documents, such as F-28 9,685, F-22 631, F-07 242, F-53 204, F-90 165. No row has FB05, FBZ1, FBZ2, FBA6, FBA7, FB1K or FB1D | These are parameter transactions, and SAP stores the called one: F-28 is FBZ1, F-53 and F-07 FBZ2, F-48 FBA7, F-47 FBA6, F-54 FBA8, F-29 FBA2, F-39 FBA3, F-04 and F-30 FB05, F-44 FB1K, F-32 FB1D, F-22, F-27, F-90 and F-92 FB01. A tool that compares BKPF-TCODE with roles or usage passes here and fails at a customer. Roles, TSTC and the call monitor keep the F- codes | Calls: certain [1]. Value in BKPF: SAP Community answers say FBZ1 and FB01 [2], seen only in search results, and own knowledge | finance |
| 5 | Allowances are booked as social insurance, provident fund as wage tax | T030 HRC: 1010 goes to 431000 "Social insurance, employer". PPOIX: 1010 is house rent, conveyance, special and skill allowance. 431000 has 113.0 million in FY2025, more than salaries (79.1). HRF 2100 and 2110 (provident fund) go to 176100 "Wage tax payable", while the income tax sits in 176400 | Own accounts for house rent and other allowances, and "Provident fund payable". As it stands, an auditor sees social cost of 87 % of wages and salaries | Certain | maintenance (payroll) |
| 6 | Purchases and sales per vendor and customer are always zero | LFC1-UM01U to UM16U: 0 in all 814 rows. KNC1: 0 in all 925. KNB4 is empty, although KNB1-XZVER is X for 285 customers | Every invoice adds to UMxxU, the "Sales/Purchases" column of FK10N and FD10N, and each payment of a customer with XZVER updates KNB4. Spend reports by vendor read LFC1 | Field: [3]. That it is always filled: own knowledge | finance |
| 7 | Tax and stock lines lack fields that SAP always fills | BSEG tax lines: MWART and TXGRP blank on all. The 97,177 BSX lines: BUSTW, VPRSV and ERFMG blank on all. BSET-TXGRP and PAYR-RZAWE blank on all rows | MWART V or A and TXGRP 001, 002 and so on for each tax line; posting string (WE01, WA01), price control and entry quantity on each stock line; payment method C on each cheque. Matching tax to its base lines uses TXGRP | Fields: [4]. Always filled: own knowledge, high | base |
| 8 | GST without a business place | J_1BBRANCH has 0 rows. BSEG-BUPLA, BSEG-SECCO and BSET-BUPLA are blank on every row. BSEG has no HSN_SAC, GST_PART or PLC_SUP, the fields that SAP's GST notes add | An Indian company keeps its GST number per state in J_1BBRANCH and has BUPLA on each tax and vendor line and SECCO where tax is deducted. All GST returns select by business place. One per company is enough here, since all plants are in region 13 | Table and fields: [4][5]. Use: own knowledge, high | finance |
| 9 | Profit centre accounting is switched on but empty | TKA00-PCRCH is X for all years, CEPC has 3 profit centres, TKA01 has the standard hierarchy. GLPCA, GLPCT and GLPCP: 0 rows. On 893015 (cost of goods sold) only 152 of 20,286 lines have BSEG-PRCTR | With the classic ledger this is where profit centre figures live. GLPCA has a row for nearly every posting and is often one of the largest tables. PRCTR is on the cost of sales lines too. If you don't want it, take PCRCH out | PCRCH: [6]. Rest: own knowledge, high | controlling |

## Should fix

| # | Finding | Evidence | What a real ECC has | How sure | Owner |
| --- | --- | --- | --- | --- | --- |
| 10 | Half of the shop cost never reaches a product | COSP and COSS FY2025: Machine shop, Assembly, and Paint and test have 209.4 million of primary cost and pass on 71.4 (RKL) plus 32.1 overhead. Assembly: 80.4 against 17.2, with 255 per machine hour and 355 per labour hour in COST | Prices are planned from cost divided by hours. A gap of 5 to 20 % is normal; more is noticed in the first month. Products are costed too low, which adds to finding 1. Repair finding 2 first, then the prices | Certain | controlling |
| 11 | Clearing accounts without a single cleared item | `SELECT COUNT(*) FROM BSAS WHERE HKONT IN ('0000192100','0000192150','0000192200','0000191200')` = 0. BSIS in 1000: customs 4,320, freight 2,714, transit insurance 1,664, consignment 967. All are open item accounts (XOPVW X), and on customs 1,028 of 1,035 purchase order items add up to zero | F.13 clears them each month by purchase order (TF123). Consignment is cleared by the MRKO invoice. Somebody would have asked | High, own knowledge | base |
| 12 | Company 2000 never catches up with 1000 | GLT0 141000: 26.8, then 53.2, then 73.6 million. 48 of the 109 invoices are open, the oldest since February 2025, while 2000 has 25.8 million in the bank | Group balances are settled every month or quarter and confirmed at year end | High | finance |
| 13 | The take-over account closes with the wrong sign | GLT0 399999, company 1000: +2,291,773.66 at the end of FY2023, exactly -2,291,773.66 from FY2024 on. Company 2000: +368,951.60, then -368,951.60 | Zero after the take-over. An exact mirror image shows that the closing entry was posted twice as high as needed | Certain | finance |
| 14 | "GST payment" pays nothing | 23 documents with that text, 1 with a line on the bank (3.22 million). Input IGST rises from 7.9 to 25.8 million, because purchases are larger than sales | A pump maker with a margin pays GST in cash nearly every month. This should correct itself with finding 1. Name the entry "GST set-off" when no money moves | High | finance |
| 15 | Revenue is a cost element without an object | CSKB: 800000, 801000, 800300 have KATYP 11. BSEG: 32,185 revenue lines without KOSTL, AUFNR and PAOBJNR, and COBK has no billing document | SAP stops with KI235 when a cost element gets no object. Either CO-PA is active (PAOBJNR filled, tables CE1 to CE4) or the revenue accounts are no cost elements | High, own knowledge | controlling |
| 16 | No address for one-time customers | KNA1-XCPDK X for 200008, which has 143 paid invoices. BSEC: 0 rows | Name, city and tax number of each one-time posting are in BSEC. SAP asks for them in every document | High, own knowledge | sales |
| 17 | Cash management is on, but leaves no trace | T001-XFDIS and XFDMM are X for all companies. BSEG-FDLEV, FDGRP, FDTAG and FDWBT, LFB1-FDGRV, KNB1-FDGRV and SKB1-FDGRV are blank everywhere. T035, T036, FDSB and FDES have 0 rows | With these switches, vendor and customer lines get a planning level and date. Fill them or take the two switches out | High, own knowledge | finance |
| 18 | No income tax, and a German company without assets | SKAT has no account for income tax. Company 3000 earns 0.44 and 0.83 million EUR and books no tax. ANLA has nothing for 3000, not even a laptop | Quarterly advance payments of corporation and trade tax in Germany, tax deducted at source and advance tax in India, a provision at year end. Some small assets in 3000 | High | finance |
| 19 | Batch input leaves no session name | BKPF-GRPID is blank in all 132,426 rows, although there are 168 documents from recurring entries (FBD5) and 172 from the valuation (FBB1) | F.14 and F.05 post through batch input sessions, and GRPID holds the name. It is the usual way to find the origin of such documents | Field: [7]. Rest: own knowledge, medium | finance |
| 20 | VAT returns are never run | BSET-STMDT and STMTI are blank in all 49,816 rows. In 3000 the monthly transfer to 175900 is made with F-04 and the text "VAT 01/2025" | The update run of RFUMSV00 marks each BSET row with date and time and posts the transfer | High for Germany, own knowledge | finance |
| 21 | Settlement in accounting has lost its order | HKONT 895000: 5,828 lines of CO88 in 1000 without AUFNR; the order is only in ZUONR and XBLNR. The goods receipt lines on the same account have it. WIP documents carry TCODE KKAO | AUFNR is filled on the settlement line. KKAO only calculates; the WIP document comes from the settlement, so CO88 | High, own knowledge | controlling |

## Nice to have

| # | Finding | Evidence | What a real ECC has | How sure | Owner |
| --- | --- | --- | --- | --- | --- |
| 22 | One person made all master data | CSKS-VERAK is "Department head" on all 35 cost centres. ANLA-ERNAM is MGORE on all 613 assets, back to 2014 | Names of real people, who change over twelve years | Certain | controlling |
| 23 | Impossible speed | F.13 on 28 April 2026: 495 clearing documents in the second 23:02:41. The run is always on the 28th, also on a Sunday | A few documents per second, so a run lasts some minutes. A job on the last working day, or weekly | High | finance |
| 24 | Assets are sold without GST | F-92: 9 documents, no line with a tax code | GST on the sale of used machines, with a tax code on the revenue line | High | finance |

## Checked and right

- **Totals:** GLT0 against BSEG, LFC1 against BSIK and KNC1 against BSID, for all accounts. Each document balances, apart from the one-sided requests for down payment, which is correct. ANLC agrees with the asset accounts.
- **Documents:** posting keys and special G/L A and F, tax amounts and bases, deducted tax with WITH_ITEM and QSSKZ XX, reversals, cross-company numbers (BVORG), recurring and parked documents, AWTYP and AWKEY.
- **Bank:** each opening balance equals the last closing balance, and the last statement of 1000 equals account 113100. Cheques, payment runs and salary transfers point to their documents.
- **Dates:** no item is cleared before it was posted, and AUGDT is always the date of the clearing document. Entry dates later than the posting date are common.
- **Assets:** depreciation per cost centre, scrapping, sale, transfer, settlement of assets under construction.
- **Behaviour:** customers pay late in a natural way, invoice sizes are widely spread, and the month and the hours have a believable shape.

## Sources

1. sapdatasheet.org, transaction pages, field "Parameter": <https://www.sapdatasheet.org/abap/tran/f-28.html>, and the same for f-53, f-48, f-47, f-54, f-44, f-32, f-04, f-22, f-07, f-29, f-39, f-90, f-92, f-30, f-27
2. SAP Community: <https://community.sap.com/t5/enterprise-resource-planning-q-a/how-to-differentiate-incoming-payment-posting-is-done-by-f-28-or-by-fbz1/qaq-p/496936> and <https://community.sap.com/t5/enterprise-resource-planning-q-a/f-02-validation/qaq-p/7234322>. The pages refuse automatic reading, so I only saw the search extracts
3. <https://www.sapdatasheet.org/abap/tabl/lfc1.html>
4. <https://www.sapdatasheet.org/abap/tabl/bseg.html>
5. <https://www.sapdatasheet.org/abap/tabl/j_1bbranch.html>
6. <https://www.sapdatasheet.org/abap/tabl/tka00.html>, PCRCH "Profit Center Accounting is active"
7. <https://www.sapdatasheet.org/abap/tabl/bkpf.html>, GRPID "Batch Input Session Name"
