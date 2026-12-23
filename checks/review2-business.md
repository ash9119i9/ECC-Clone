# Second business review: would a customer's SAP team believe this company?

Independent review of `systems/ravi/ecc.db`, file of 23 Dec 2026 19:07. I read the rows, opened the database read-only and did not open `truth/answers/`. After I had a finding I searched the source folders for the likely file; I did not review the code.

## Answer

**Nearly. A finance or logistics team would now accept the period from about April 2025 on as a real, busy company.** Result, bank, loans, stock, margins and machine load fit together.
**Two things still give it away:** on 1 December 2024 not one purchase or sales order is open, and 109 workers go on confirming production after they have left.
Of the 61 old "Must fix" and "Should fix" findings, **54 are closed, 6 partly, 1 is open**. New: 2 Must fix, 7 Should fix.

"M" is million INR. FY2025 is April 2025 to March 2026. FY2026 is April to November 2026. "Own" means an SAP or business fact from my memory, not looked up.

## The company in numbers

From GLT0. This is what makes it believable now.

| | 1000 FY2025 | 1000 FY2026, 8 months | 2000 FY2025 | 2000 FY2026, 8 months | 3000 2025, EUR | 3000 2026, 11 months, EUR |
| --- | --- | --- | --- | --- | --- | --- |
| Result after tax (tax for FY2026 comes in March) | +43.5 M | +71.1 M | +1.4 M | +11.1 M | +0.35 million | +0.50 million |
| Bank at the end | 47.3 M | 49.7 M | 17.7 M | 20.8 M | 0.94 million | 1.30 million |
| Term loan and cash credit | 275.1 M | 231.9 M | 11.3 M | 10.1 M | - | - |

- **Bank:** the last statement of company 1000 (FEBKO-ESBTR 49,660,683.06) equals account 113100 to the paisa.
- **Receivables:** about 70 days of sales. 108.9 M of 275.9 M is overdue, 7.3 M by more than 90 days.
- **Payables:** about 25 days. Agreed terms are 32 days on average (weighted by amount), and the payment run pays on the due date.
- **Between the companies:** 1000 shows 56.0 M due from 2000, and 2000 shows 39.8 M due to 1000. The difference is seven invoices of the last ten days that 2000 hasn't entered yet. That is how it looks in real life.
- **Pumps:** 1010 made 37,287 and shipped 37,029 in two years. Machines run at 4 to 56 % of capacity on average, never above 75 % in a month.

## Old findings

### Finance (`review-finance.md`)

| # | Finding | Status | Evidence today |
| --- | --- | --- | --- |
| 1 | Company bankrupt, loan fills the hole | Closed | +43.5 M in FY2025. Term loan 201 to 210 M with instalments every quarter, cash credit moves between 0 and 144 M |
| 2 | Offices consume spare parts | Closed | 403000 by cost centre: only seven technical ones, no office |
| 3 | Books start on 30 November 2024 | Closed | 1,917 documents entered from January to November 2024, all periods filled. The join is still visible, see N1 and N5 |
| 4 | Transaction codes that BKPF doesn't store | Closed | No `F-` code left. FBZ1 9,134, FBZ2 468, FB05 138 |
| 5 | Allowances booked as social insurance | Closed | 433000 and 434000 for allowances, 176500 for provident fund |
| 6 | Purchases and sales per vendor and customer zero | Closed | FY2025, 1000: filled for 187 of 197 vendors and 218 of 219 customers. KNB4 258 rows |
| 7 | Fields missing on tax and stock lines | Closed | MWART and TXGRP on all tax lines of 2025, BUSTW and VPRSV on all 122,644 BSX lines, PAYR-RZAWE on all 674 |
| 8 | GST without business place | Partly | J_1BBRANCH 2 rows, BSET-BUPLA on all Indian rows, SECCO on 731 vendor lines of FY2025. BSEG still has no HSN_SAC, GST_PART or PLC_SUP |
| 9 | Profit centre accounting empty | Closed | GLPCA 380,121 rows, GLPCT equals GLT0 for 2025, PRCTR on all cost of sales lines |
| 10 | Half of the shop cost never reaches a product | Closed | FY2025: 203.1 M cost, 179.5 M passed on as activities. Gap about 10 % |
| 11 | Clearing accounts never cleared | Closed | BSAS: freight 2,075, insurance 671, customs 3,082, consignment 664. Open: 28, 7, 18, 12 |
| 12 | 2000 never catches up with 1000 | Closed | 26 invoices open, the oldest of 7 September 2026. 31.2 M is overdue |
| 13 | Take-over account with the wrong sign | Closed | 399999 has a zero balance |
| 14 | "GST payment" pays nothing | Closed | 07/2026 pays 4.03 M from the bank. Entries without money are called "GST set-off" |
| 15 | Revenue is a cost element without object | Closed | 8000xx is no cost element any more |
| 16 | No address for one-time customers | Closed | BSEC 329 rows |
| 17 | Cash management on, but no trace | Closed | T001-XFDIS and XFDMM are now blank |
| 18 | No income tax, no German assets | Partly | Tax is there: 25 % in 1000, 33 % in 3000. ANLA still has nothing for 3000 |
| 19 | Batch input without session name | Closed | GRPID on all 190 FBD5 and 168 FBB1 documents |
| 20 | VAT returns never run | Closed | BSET-STMDT on 48,598 of 50,467 rows |
| 21 | Settlement lost its order | Partly | AUFNR on all 5,556 CO88 lines of FY2025. The 23 work in process documents still carry KKAO |

### Logistics and human resources (`review-logistics-hr.md`)

| # | Finding | Status | Evidence today |
| --- | --- | --- | --- |
| 1 | Spare parts bought without link to use | Closed | Spare parts stock 11.8 M, opening 8.9 M, yearly use 59 M |
| 2 | Delivery times ignore the plan | Closed | PLIFZ 5, 21, 45, 75: 13, 23, 42, 65 days on average, 0 to 4 days late. Correlation 0.74 |
| 3 | Every cost centre uses the same parts | Closed | No office. Largest issue 21,217 pieces, was 893,832. The depot is left, see N6 |
| 4 | QMIH and other views empty | Closed | QMIH 3,839, CAUFV 16,323, COVP 382,536, COAS 16,402, VIAUFKST 5,271 |
| 5 | Wrong status for installed equipment | Closed | I0100 on 375, I0116 on none |
| 6 | Maintenance plans without cycle | Closed | All 150 plans have an MMPT row |
| 7 | Path from ledger to employee cut | Closed | PPDIX 3,979, one for each PPDIT line |
| 8 | Pay rises changed years before they start | Closed | 0 of 7,381 more than 60 days early |
| 9 | Breakdowns last a week | Closed | Priority 1, 2, 3: 21, 39, 70 hours. 52 of 1,468 last more than 7 days |
| 10 | Codes without settings | Closed | T430, T353I, T508A, T157D, T302: no code without its row. T550A 5, T551A 4, T569V 2 rows |
| 11 | Inspection lots without status | Closed | JEST for all 3,571 lots, QAMB 4,144 |
| 12 | Event type in MSEG contradicts the header | Closed | 0 lines |
| 13 | Payroll never corrects the past | Closed | 101 results of a past month, PPOPX 1,342 |
| 14 | Pay scale not used | Closed | T510 rises every July. 383 of 399 active workers earn exactly the table amount |
| 15 | No Indian statutory and family data | Closed | PA0185 938, PA0587 965, PA0588 716, PA0021 2,215 |
| 16 | Absences follow a formula | Closed | Changed on the first day: 33 %, was 100 %. Longest 182 days, no quota overdrawn |
| 17 | Technicians confirm while absent | Closed | 2 of 5,781. Other people still do, see N2 and N3 |
| 18 | Warehouse works once a day | Closed | Transfer orders from 8 to 18 h, 92 % confirmed the same day. LINV 291 rows |
| 19 | Framework orders without limit | Closed | ESUH row for all 25 |
| 20 | Directory of payroll results empty | Closed | HRPY_RGDIR 16,013 |

### Sales and production (`review-sales-production.md`)

| # | Finding | Status | Evidence today |
| --- | --- | --- | --- |
| 1 | Company loses money every year | Closed | See finance 1 |
| 2 | Machines work more hours than exist | Closed | 162 of 34,352 confirmations are longer than clock time times machines. Highest monthly load 75 % (LATHE-01) |
| 3 | Factory almost idle | Closed | About 34,000 hours a month for 313 workers, roughly 60 % of paid time |
| 4 | Pumps without technical logic | Closed | RM: 1.5 kW 75 kg 28,886 INR, 11 kW 274 kg 86,251 INR, 22 kW 357 kg 114,272 INR |
| 5 | Random bills of material | Closed | 60 of 60 pumps have one motor, one hydraulic and one bearing unit per bill, no tools |
| 6 | Outbound freight not in the books, amounts like dice | Partly | Freight 98.3 M in the Z table and on 474050, 1,850 to 11,900 INR by carrier, rises with weight. Proof of delivery is still spread evenly: 648 to 744 trips on each day from 2 to 20 |
| 7 | House rent as social insurance | Closed | See finance 5 |
| 8 | Codes without settings | Partly | T176, TVAU, TPAR, T418, T681, T682, T691F, TVKT, TVKM, TCK01 filled. **T005S 0 rows**, 13 regions used in KNA1 |
| 9 | Sales requirements missing | Closed | VBBE 823 rows for 867 open items |
| 10 | Order status without history | Closed | JCDS 341,072 rows, CHGKZ X on all 16,402 orders |
| 11 | Stock history empty | Closed | MARDH 17,847, MBEWH 17,829, MCHBH 673 |
| 12 | No forecast, no capacity load | Closed | PBIM 60, PBED 1,620, KBED 1,373, PP in MDTB |
| 13 | Production always early | Partly | Early 6,623, on the day 698, late 3,456 of 10,777. Average is right (+0.1 days), but 4 days early is still the most common value |
| 14 | Confirmations without times | Closed | Times and personnel number on all 34,744 |
| 15 | Trading goods as service revenue | Closed | 800100 "Sales revenue trading goods" |
| 16 | Everybody at the same minute | Closed | 10,371 invoices by the night job, the rest between 9 and 17 h |
| 17 | Requested dates like dice | Closed | Peaks at 3, 5, 7, 14, 28 and 42 days |
| 18 | Deliveries one day early | Closed | 9,367 on the day, 2,280 early, 3,904 late |
| 19 | No texts on sales documents | **Open** | STXH: only EKKO (615) and FORM (8). STXL 0 rows |
| 20 | Activity totals missing | Closed | COSL 69 rows, plan and actual |

## New findings

### Must fix

| # | Finding | Evidence | What a real system has | Likely place |
| --- | --- | --- | --- | --- |
| N1 | **Nothing is in progress on 1 December 2024: no open purchase order, contract or sales order. December looks like the first month of a new company** | `SELECT MIN(AEDAT) FROM EKKO`: 20241202, for all document types. `SELECT MIN(ERDAT) FROM VBAK`: 20241202. Only production has a start (140 orders from November). From November to December 2024 in company 1000: sales of own products **119.8 to 45.1 M**, receivables 296.5 to 188.2 M, payables 177 to 44 M, raw material used 66.9 to 14.7 M. Raw material received in December 6.1 M, then 29, 37 and 67 M. Result -14.1 M | Contracts and open orders can't be archived (own). With delivery times of 5 to 75 days and customers who order 1 to 8 weeks ahead, several hundred orders of each kind are open on any day, and many contracts are years old. Every trend over the two years (days of receivables, supplier share, sales growth) starts with this hole | `areas/sales/opening.js`, `simulation/opening.js`. `areas/production/begun.js` already does it for production |
| N2 | **Production doesn't know who works there. People who left go on working, new ones never start** | AFRU joined with PA0000 (STAT2 = 0): **3,369 of 34,744 production confirmations by 109 persons after they left, 76,822 hours**. Example: 10288 left on 23 April 2025 and has 163 confirmations up to 28 November 2026, while payroll stopped. Of 50 people hired since January 2025 in the machine shop, assembly, and paint and test, **none** has a single confirmation | A handful of late entries. Time and payroll teams compare these two tables every month. It also buries every real ghost worker. Maintenance does it right: 0 confirmations by leavers | `areas/production/history.js`, line 26: the staff list seems to be read once, before the joiners and leavers of the two years exist |

### Should fix

| # | Finding | Evidence | What a real system has | Likely place |
| --- | --- | --- | --- | --- |
| N3 | Office and stores people post while they are on leave | BKPF by users with an absence of a full day or more on the entry date: **5,919 of 98,451**. MKPF 4,454 of 64,120, VBAK 1,014 of 14,174. AKULKARNI posts 323 documents during leave from 8 to 20 January 2026. SDANGE posts 203 during maternity leave from 4 December 2025 to 3 June 2026. Production has 169 | Near zero. A colleague takes over. Several percent is what chance gives. Old finding 17 was repaired for technicians only | `simulation/history.js`, `simulation/everyday.js`: choice of the user |
| N4 | The busiest invoice clerk left 18 months ago | KPENDSE (10787) left on 21 May 2025. After that: **4,967 accounting documents**, 4,112 of them MIRO, up to the last day. First of all invoice clerks in 2026: 2,639 of 6,175 | The kind LEAVER_WITH_USER is planted, and SBHAGWAT with 22 documents is a good case. A person who does the main job for 18 months after leaving is noticed in the first week | Who is planned as leaver: `simulation/usage.js`, `areas/maintenance/people-history.js` |
| N5 | The totals before December 2024 follow other rules than the rows after it | 405000 (semi-finished used) is 0.74 of raw material before, **2.1** after (FY2025: 1,326 to 626 M). Trading goods sold below cost from September to November 2024 (revenue 9.1, 6.3, 4.8 M, cost 12.6, 15.6, 14.5 M), then with a margin near 40 %. Work in process is 50,385,518.75 from March to November 2024 without a movement. Cost centre 101800 (power): **3.2 M in 2023, 32.4 M in 2025**. No bonus (432000) in FY2023 or the first 8 months of FY2024, 8 M a year after. Finished goods 40 to 65 M in one month | Ratios move slowly. A comparison with last year is the first report anyone opens | `simulation/past.js` |
| N6 | The spares depot uses up machine tools and castings | MSEG with KOSTL 102100: 2,825 issues and receipts, 22.7 M in two years. Cutting tools 5.6 M (13,214 pieces), bearings 4.1 M, castings, copper winding, sheet metal. The depot has 22 people and no machines. Machine shop: 22.4 M | A depot sells or transfers parts and uses packing material, fork-lift parts and little else | `simulation/demand.js`, receiver by cost centre |
| N7 | Pumps in the depot never sell and have an old price | Plant 1020: 154 pumps moved there from December 2024 to February 2026, 3 scrapped, **no delivery** (LIPS 0 rows). 151 are left. MBEW-STPRS there: 19,000, in 1010 31,986 for the same pump 70000002. All eight have LAEPR 20240401, 25 to 45 % below 1010. Each transfer posts a loss (8.1 M out, 5.3 M in) | Goods go to a depot because customers buy them there. The yearly price change covers all plants | `areas/production/costing.js` (price), transfers and `areas/sales/history.js` (plant of the order) |
| N8 | Maintenance people confirm 16 % of their time | AFRU without unit MIN, 2025: 10,712 hours by 33 people, 325 hours each. Cost centre 101400 costs 44.4 M and passes on 3.8 M through orders | 50 to 70 % on orders (own). The rest is spread by allocation here, so machines look cheap to maintain | `areas/maintenance/plant-history.js`: more preventive work, longer jobs |
| N9 | German VAT of November 2024 was never paid | Posted in November 2024: 32,952 EUR output tax. "VAT return 11/2024" debits 175900 with 4,010.59, so the office pays back. Account 175100 then stays at **-37,701 EUR** and 154100 at +16,553 EUR at every month end for two years | The two accounts are zero after each return. A tax auditor finds 21,000 EUR at once | `areas/finance/past-de.js`, `areas/finance/duties.js` |

### Nice to have

| # | Finding | Evidence |
| --- | --- | --- |
| N10 | Work starts before the material is there | First ISDD before the day of the first issue (261) on 969 of 10,798 orders. Mostly one day |
| N11 | Germany hoards money | 1.30 million EUR (about 130 M INR) in the bank and no dividend, while 1000 pays interest on 22 to 134 M cash credit |
| N12 | Stock below zero | 12 lines. Seven are batches in November 2024 that were used before the opening stock was entered |
| N13 | Too many packages | LIKP-ANZPK is higher than the quantity on 9,871 of 15,577 deliveries: one pump of 348 kg in 9 packages (80209262) |
| N14 | RESB-OBJNR | `OK...` for production orders, `OR...` for repair orders. I expect one form for both (own) |

## Five chains, row by row

| Chain | Documents | Result |
| --- | --- | --- |
| Order to cash | Order 208872 (10 March 2026, portal), delivery 80209262, goods issue 4900004290/2026, invoice 90276002, reminder level 2, payment 1400000965 on 19 June | Right. 136,112 net, cost 100,885, CGST and SGST 12,250.08 each, 160,612.16 paid 35 days late. Weight, route and partner agree. Only the 9 packages are odd |
| Purchase to pay | Requisition 10021237, order 4500027176, receipt 5000001880, invoice 5105600209 (12 % too dear, blocked), cancelled as 5105600217, new invoice 5105600268, payment run 10 June, 2000000818 | Right. GR/IR cleared by F.13, invoice and cancellation by FB1K, paid on the due date. The goods are 130 bearings for the cost centre of the depot, see N6 |
| Make a pump | Order 1001980, 9 pumps RX-760: created 11 April 2025, released and issued on the 15th, four operations with crew sizes, received on the 23rd, lot 40000000282, settled on 30 April | Right. Material 845,871, activities 52,773, overhead 23,137, received at 907,968, variance 13,812, balance zero. Status history complete |
| Repair order | Message 10033627 (Saturday, priority 1, 46 h downtime), order 4022345, two parts for 13,741, 1 hour at 375, settled to 101500 with 14,115.50, closed in January | Right. Reservation, issue, confirmation, settlement rule and status fit |
| Payroll to bank | RP202608: 610 people, PPOIX, PPDIT, PPDIX, posting 1200000004, transfer run RP008P, 100006312 on 31 August | Right. 20,382,237 in all four places. The run shows 20,604,233, and the 221,996 difference is the corrected past month in PPOPX |

## Checked and right

- **Order of events:** no invoice before its goods issue, no receipt before its order, no goods movement or confirmation before the release, no payment before the invoice.
- **Stock and ledger:** raw material, spares and finished goods in MBEW equal their accounts.
- **Customers:** KNKK-SKFOR (391.0 M) equals the open items of 1000 and 2000.
- **Tax:** the GST payments of June and July 2026 follow from output less input tax. 2000 gets its refund every quarter.
- **Germany:** its own controlling area in EUR, no Indian holidays, nobody at work on 1 January, 1 May, 3 October or at Christmas.
- **Loans:** interest near 9 % on the term loan and 10 % on the cash credit.

## Not checked

Change documents, IDocs, authorizations, the payroll cluster PCL2, warehouse bins one by one and asset details. Findings about SAP behaviour in this report come from my own knowledge unless an earlier review gives a source.
