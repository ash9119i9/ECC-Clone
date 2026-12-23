# Sales, shipping, billing, production, costing: is this a real ECC 6.0?

Independent review of `systems/ravi/ecc.db`, build of 23 Dec 2026 16:16. I read the rows, not the code, and did not open `truth/answers/`. Planted problems from the KINDS pages are left out.

## Answer

**One document at a time, it passes. Added up, it does not.**
Order, delivery, goods issue, invoice, conditions and postings are linked, signed and dated as in SAP.
But totals expose it. The company loses a quarter of its sales every year, machines run far more hours than a day has, and the pumps have no technical logic.

- "Own knowledge" means I did not confirm the point on the web.
- `dn(x)` in a query is the day number of a SAP date, `dt(d,t)` the hour number of a date and time. Both are helper functions I added to the connection.
- "Balance" is debit minus credit of BSEG-DMBTR. FY25 is April 2025 to March 2026. "M" is million INR.

## Must fix

| # | Finding | Evidence in this database | What a real ECC has | How sure | Owner |
| --- | --- | --- | --- | --- | --- |
| 1 | The company cannot exist: it loses money every year, because office and factory cost centres swallow spare parts | Profit and loss accounts, company 1000: loss of 89 M (Dec 2024 to Mar 2025), **205 M (FY25)**, 183 M (Apr to Nov 2026), on FY25 sales of about 760 M. Company 2000 loses 28 M on 106 M. `SELECT SUM(DMBTR) FROM MSEG WHERE BWART='201' AND SAKTO='0000403000' AND BUKRS='1000'`: **311 M**, against 17 M for spares on orders. Finance and accounts took 28.8 M, information systems 21.9 M. Example: 1,434 pieces "Carbide insert 12.5 mm K10" for 5.1 M to cost centre 109200 on 20260202. Spares stock is 326 M, raw material stock 30.5 M | Spares and tools at a few percent of sales, mostly on maintenance orders, and nearly nothing for finance or IT. FY25 spares cost (205 M) is as large as the FY25 loss, so this one point decides the result. The gap is filled by a bank loan of 826 M | High, arithmetic and own knowledge | base |
| 2 | Machines work more hours than exist | Machine time of one operation is longer than the time from first goods issue to goods receipt in **1,605 of 6,055** PP01 orders, more than four times as long in 663. Order 1001315: 668 motor units, 302 h winding, 87 h testing; parts issued 07:07, all confirmed 07:47, received 08:24. `SELECT BUDAT,SUM(ISM01+ISM02)/60 FROM AFRU WHERE ARBID='10000013' AND STOKZ='' GROUP BY 1`: TEST-01 is above its own capacity (KAKO: 30 h a day) on 248 of 532 days; WIND-01 (15 h) on 141 of 230 | Large orders run for days or weeks, with confirmations per shift and partial receipts. The planted typing errors explain a few orders, not a quarter | High, arithmetic | production |
| 3 | The factory is almost idle | `SELECT SUBSTR(ERSDA,1,6),SUM(ISM03)/60 FROM AFRU ... GROUP BY 1` (production orders): 2,800 to 8,700 labour hours a month. Active staff (PA0000, PA0001): machine shop 115, assembly 145, paint and test 58. That is **about 11 % of some 55,000 paid hours**. The three cost centres cost 212 M in FY25 and pass about 71 M on to orders | 60 to 85 % of attendance is confirmed on orders, and cost centres are close to balanced after activity prices and overhead. More volume, longer standard times or fewer people are needed. Fix together with 2: more hours, spread over more days | High | production, with base for staff |
| 4 | Pumps have no technical logic | 60 FERT in plant 1010, average standard price and net weight by power: 1.5 kW 37,109 INR, 199 kg; 5.5 kW 35,985 INR, 162 kg; **11 kW 24,361 INR, 80 kg**. Correlation of power with price -0.20, with weight -0.37. "Pump RM-430 1.5 kW" weighs 367 kg, "Pump RM-450 11 kW" 42.6 kg | Price and weight rise with power and size inside a range. Any engineer sees this on the first page of MM60 | High | base (materials), production |
| 5 | Bills of material are random lists | `MAST`, `STPO`, `MAKT` for the 60 pumps: 38 contain **cutting tools as parts** (reamer, end mill, carbide insert, grinding wheel). Pump 70000141: 7 reamers and 16 carbide inserts in each pump, 30,000 INR of tools in a 17,677 INR pump, hidden by the bulk flag. 16 pumps have no motor unit, 10 have two or more, 1 has a casing, 3 have an impeller. In 20 the assemblies weigh more than the pump. Pump RX-110 gets "Motor unit RH-110" and "Fastener kit RS-390" | Casing, impeller, shaft, seal, bearings, motor, each once and of the same family. Tools are not components; they belong to cost centres or production resources (PLFH) | High | production |
| 6 | Outbound freight of 323 M never reaches the books, and its amounts are dice | `SELECT SUM(FREIGHT),MIN(FREIGHT),MAX(FREIGHT) FROM ZSD_LR_DETAILS`: 323 M in two years, 20 % of sales, from 1,500 to 40,000. Average 20,605 below 50 kg and 20,566 above 500 kg. "own vehicle" costs the same. The four carriers have 3,825 to 3,954 trips each. Proof of delivery is spread evenly over 2 to 20 days. Account 474000 Freight has a balance of 25,000 INR, although 14,179 orders are CPT | Freight depends on weight and distance, is 2 to 4 % of sales, and is booked as selling cost with carrier invoices | High for books and distribution, own knowledge for the percentage | sales; base for the Z table |
| 7 | House rent and special allowances are posted as "Social insurance, employer" | Account 431000: 238 M in 25 payrolls, against 164 M salaries and 106 M direct labour. PPOIX, both companies: wage types 1010, 1020, 1030 (HRA, conveyance, special) add up to 252 M, the same as account 431000 in both. Real employer contributions are separate: 441000 and 442000, 25 M | Allowances go to salaries and wages. Employer PF and ESI together are far below half of basic pay | High | base (payroll) |
| 8 | Codes are used whose settings do not exist | These tables have 0 rows: **T176** (VBKD and VBAK-BSARK EMAI, MUEN, TELE on 11,535 orders), **TVAU** (AUGRU 101 to 104 on 517 documents), **TVKT, TVKM** (KTGRD, KTGRM behind every revenue account), **TPAR** (AG, RE, RG, WE on 177,122 rows), **T681, T682, T682I** (pricing found by access sequences), **T691F** (credit blocks on 2,264 orders), **T430** (control key PP01 on 498 operations), **T418** (item category L), **TCK01**, **T005S** (regions of customers) | All are check tables or control tables. SAP refuses the code if the row is missing, and T691F is where the automatic credit check is switched on | High; own knowledge for T691F | sales (T176, TVAU, TVKT, TVKM, TPAR, T68x, T691F), production (T430, T418, TCK01), base (T005S) |
| 9 | Sales requirements are missing | `VBBE` 0 rows, while 764 order items are open (`VBUP-LFSTA` A or B) and schedule line category CP passes on requirements (`TVEP-BEDSD` X). `VBBS` is empty too. MDTB does show them as 460 lines VC | Each open schedule line has a VBBE row; ATP, MD04 and every backlog report read it [1] | High | sales |
| 10 | Order status has no history | `JCDS` 0 rows. JEST holds 107,334 rows for orders, 36,371 with CHGNR above 001, so statuses did change. T003O-CHGKZ is X for all order types, but JSTO-CHGKZ is blank on all 11,571 orders | CHGKZ X means "status change documents" [2]. Then JSTO carries the X and JCDS a row with user, date and time for each change. Process mining of orders starts from JCDS | High | production; base for maintenance and internal orders |

## Should fix

| # | Finding | Evidence | What a real ECC has | How sure | Owner |
| --- | --- | --- | --- | --- | --- |
| 11 | Stock history tables are empty | `MARDH`, `MBEWH`, `MCHBH`: 0 rows after 24 periods and 103,231 material document lines | The first movement in a new period writes the old period to the history table [3]. Reports on stock at month end read them | High | base |
| 12 | Planning without forecast and without capacity load | `PBIM`, `PBED`: 0 rows; MDTB has no element PP. Yet 60 materials have strategy group MARC-STRGR 40. `KBED`: 0 rows, although 15 work centres are scheduled and 124 production orders are not finished | Strategy 40 is planning with final assembly: it needs planned independent requirements. Released orders carry capacity requirements in KBED | High for PBIM; medium for KBED | production |
| 13 | Production always ends early | GLTRI minus GLTRP: 4,839 of 6,102 orders finish **before** the basic finish date, most often 7 to 4 days. 4,193 orders start and finish on one day, at an average of 65 pieces | More orders late than early, and early ones by a day or two. Follows from 2 | High | production |
| 14 | Confirmations have no execution times | `SELECT COUNT(*),SUM(ISDZ>'000000'),SUM(IEDZ>'000000') FROM AFRU` for production orders: 22,378, 0, 0. PERNR is empty on all | ISDZ and IEDZ are the confirmed start and finish times [4]; CO11N fills them by itself. A shop with a time sheet also has personnel numbers on some | High for times; medium for PERNR | production |
| 15 | Sales of trading goods stand in "Service revenue" | BSEG with VBRP and MARA: 9,736 lines of HAWA, **384 M**, on account 801000 "Service revenue" (C001, KTGRM 01). They cost 209 M on account 893025 "trading goods" | An account "Sales revenue trading goods". An auditor would report this split | High | base (account text), sales (C001) |
| 16 | Several people do the same step at the same minute each day | 17,177 of 17,687 deliveries are created from 10:10:01 to 10:46:59 with VL10A, by seven named people. All 17,607 invoices F2 were made at 17:25 or later by two clerks. The job SD_BILLING_DUE of BATCHUSER ran 625 times at 19:00 and created none: `SELECT COUNT(*) FROM VBRK WHERE ERNAM='BATCHUSER'` is 0 | Either a job creates them under the job user, or people do it spread over the day. A daily billing job leaves invoices | High | sales |
| 17 | Customers ask for dates like dice | VDATU minus ERDAT, orders TA. Channel 10: all 6,061 orders lie in 1 to 10 days, 551 to 651 on each day, none later. Channel 20: 100 to 175 orders on **every** day from 6 to 40, then 10 to 22 a day | Peaks at usual lead times (1, 2, 4, 6 weeks), on Mondays and month ends, and a long tail | High | sales |
| 18 | Two of three deliveries leave exactly one day before their own planned date | `SELECT dn(WADAT_IST)-dn(WADAT),COUNT(*) FROM LIKP WHERE LFART='LF' GROUP BY 1`: -1 on 11,437 of 17,411, never -2 or earlier, 0 on 3,073 | Mostly 0, some early by different numbers of days, some late. The delivery takes the planned date from the order, which is why early and late must vary | High | sales |
| 19 | Sales documents have no text at all | STXH has 672 rows for EKKO and 8 for FORM; none for VBBK, VBBP or material texts. STXL (the text itself) is empty even for these | Delivery instructions, inspection notes, packing remarks. In most companies the real agreement stands in these texts | High | sales; base for STXL |
| 20 | Activity totals are missing | `COSL`: 0 rows, although 19,788 activity postings (VRGNG RKL, FY25) credit cost centre and activity in COSS | Plan and actual quantities per activity type in COSL; KSBT and the price calculation read it | Medium, own knowledge | production, base |

## Nice to have

| # | Finding | Evidence | What a real ECC has | How sure | Owner |
| --- | --- | --- | --- | --- | --- |
| 21 | Too few rejects, and customers never complain formally | Scrap on confirmations 0.27 % (647 of 22,210). QMEL has no customer complaint (only F3, M1, M2, M3), although 246 returns came in | Scrap of 1 to 4 % with bad machines and bad weeks; complaints (type Q1 or F1) linked to returns | Medium | production |
| 22 | Nobody comes or goes | Of 269 buying customers only 3 with more than five orders placed none in the last six months. Orders per month 502 to 815, no growth in two years | Every year 5 to 15 % of dealers stop or start; a price rise or a lost account is visible | Medium | sales |
| 23 | One export route for the world | EX0001, 28 days, for AE, SG, JP, US, GB and DE. Goods to Dubai and Yokohama arrive after the same time | Routes per region or port, 5 to 45 days | High | sales |
| 24 | German customers have film telephone numbers | All 60 numbers of account group ZDEU read "555....", such as 0431 5554725. The Indian numbers do not | Numbers of different length and pattern. If this is meant to avoid real numbers, say so in the README | High | sales |
| 25 | The document date is always the day of entry | `SELECT COUNT(*) FROM VBAK WHERE AUDAT<>ERDAT`: 0 of 16,458 | Some orders entered for the day before, above all on the first of the month | Medium | sales |

## What is right and checked

I followed these chains row by row:

| Chain | Documents |
| --- | --- |
| Order, delivery for two orders, goods issue, invoice, posting | 0000207036, 0080208474, 4900017424, 0090276623 |
| Return with reference to the invoice, goods receipt, credit memo | 0060009936, 0084004081, 4900012049, 0090274129 |
| Invoice cancelled with VF11 | 0090272986, 0090273078 |
| Production order with collective confirmation, receipt, inspection lot | 000001002019, lot 040000000748 |
| Rework order without material | 000001002116 |

Correct in these rows:

- **Document flow:** VBFA types C, J, R, M, N, h, H, T, O with PLMIN and STUFE; order type stored as TA, not OR; numbers with leading zeros.
- **Pricing:** KBETR times ten for percentages, KNTYP, KSTAT for VPRS, KHERK A or C, copied conditions in the invoice, CGST plus SGST inside the state and IGST outside.
- **Postings:** RV with 01, 50, 40; credit memo with 11; cancellation with 12; tax lines with BUZID T; 601 with 99 and 81 on BSX and GBB; 651 without value, then 453.
- **Production:** JEST statuses, AFVC-OBJNR, confirmation numbers, reservations with bulk parts, settlement rule, work in process, orders closed around the 5th of the next month, yearly cost estimates with previous and current price.
- **Business sizes that fit:** gross margin 30 to 42 % by channel, mostly 1 to 6 items an order, credit blocks on 15 % of orders, no sales, invoices or stock documents on 26 January, 15 August and 2 October, finished goods turn about every three weeks.

## Not verified

- COSL, KBED and T691F from my own knowledge only.
- MSEG-BELNR is filled here. I expect it to be empty in most systems and did not find a source.
- RESB-OBJNR holds the object number of the order (`OR...`). I expect `OK...` for a component. No source found, so it is not a finding.
- Payroll was read only as far as its postings touch the result.

## Sources

1. SAP Help, [transfer of requirements in sales documents](https://help.sap.com/SAPHelp_46c/helpdata/EN/93/744c86546011d1a7020000e829fd11/content.htm), and a consultant's page on [VBBE and VBBS](https://rodrigovieirasapsd.blogspot.com/2016/08/transfer-of-requirements.html), both read from search results
2. sapdatasheet.org, [T003O](https://www.sapdatasheet.org/abap/tabl/t003o.html): CHGKZ is "Indicator 'Status change documents'"
3. SAP blog, [stock and valuation history tables](https://blogs.sap.com/2013/06/06/material-stock-and-valuation-history-tables-how-to-read-them/), read from search results
4. sapdatasheet.org, [AFRU](https://www.sapdatasheet.org/abap/tabl/afru.html): ISDZ and IEDZ
