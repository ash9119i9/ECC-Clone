# Logistics, maintenance and human resources: is this a real ECC 6.0?

Independent review of `systems/ravi/ecc.db`, build of 23 Dec 2026 16:16. I read the rows, not the code, and did not open `truth/answers/`. Planted problems from the KINDS pages are left out.

## Answer

**The single documents pass. The quantities, dates and a few central tables do not.**
Order, receipt, freight, invoice, transfer, inspection, transfer order, notification, repair order and payroll posting are linked, signed and dated as in SAP.
The numbers give it away. The company buys spare parts without looking at its stock, imports from Italy arrive overnight, and the finance department uses up bearings by the crate.

- **How sure:** "Data" means the database contradicts itself and no outside source is needed. "Own" means my own knowledge of ECC, not confirmed on the web. Numbers in brackets are sources at the end.
- **Owner:** logistics, maintenance (includes human resources) or base. If a finding also touches production, it says so.
- **Already in `review-sales-production.md`:** empty stock history tables (MARDH, MBEWH, MCHBH) and empty JCDS. I found both too and don't count them here.

## Must fix

| # | Finding | Evidence | What a real ECC has | How sure | Owner |
| --- | --- | --- | --- | --- | --- |
| 1 | **Spare parts are bought without any link to stock or use.** Their stock grew from 8.6 to 326 million INR in two years, 38 times as much | `SUM(DMBTR)` of MSEG 561 for ERSA: 8.6 million. `SUM(SALK3)` of MBEW for ERSA today: 326.1 million (1020: 204.7, 1010: 100.9). Raw material stays flat at 30. Air cylinder 20000159 in 1010: 1,102 in stock, 14 used and 488 received in the last 12 months. Hex nut M10 20000033 in 1020: 1.85 million pieces, 1,008 used. The same air cylinder was ordered in Italy on six orders between 6 and 12 Dec 2024, most of them for one piece | These parts are planned by reorder point (MARC-DISMM VB), so nothing is ordered while stock covers it. Spares of a plant this size stay roughly level. Any report on slow stock, cover or excess is swamped here | Data | logistics |
| 2 | **Delivery times have nothing to do with the planned ones.** | First 101 against EKKO-BEDAT, median days by EKPO-PLIFZ: 5 → 17, 10 → 12, 21 → 15, 30 → 18, 45 → 14, 60 → 18, 75 → 19. Correlation 0.17 on 11,243 items. Half of the import items planned at 75 days come 56 or more days early. Order 4700000597 went to Italy on 9 Dec 2024, goods receipt 10 Dec | The actual time spreads around PLIFZ and the promised date (EKET-EINDT), a little late more often than early. Sea freight from Europe takes 4 to 8 weeks. Vendor reliability can't be measured here | Data | logistics |
| 3 | **Every cost centre uses up the same parts, in impossible amounts** | `SUM(DMBTR)` of MSEG 201 by KOSTL: Administration 44.2 million, Finance and accounts 39.3, Information systems 27.7, but Plant maintenance 26.2. Finance took cutting tools for 8.8 million and castings for 3.7. On 7 May 2026 Administration took 893,832 hex nuts M12 in one line (7.0 million). 161 of 5,293 issues are above 10,000 units | Offices take almost nothing from the spares store. Maintenance and production take nearly all of it, in small amounts | Data | logistics |
| 4 | **Notification data is in the view, not in the table behind it.** Other views are empty | `QMIH` 0 rows, `VIQMEL` 3,806 rows. `CAUFV`, `COVP`, `COAS`, `VIAUFKST`: 0 rows, although AUFK has 11,571 and COEP 203,401 | VIQMEL is a database view on QMIH, QMEL and ILOA [1], so it can't have rows when QMIH is empty. Equipment, breakdown flag and downtime are stored in QMIH. CAUFV is a view too [2]. A tool that reads orders through CAUFV finds no orders | High: [1], [2]; the other views own | maintenance (QMIH), base (views) |
| 5 | **Installed equipment has the wrong status code** | JEST for `IE%`: I0116 on all 380. TJ02T says I0116 = INST. I0100 doesn't exist in TJ02 | INST is **I0100**, AVLB is I0099 [3]. SAP delivers these codes, no company can change them. A tool that looks for installed equipment finds none | High for I0100 [3]; I couldn't confirm what I0116 means | maintenance |
| 6 | **Maintenance plans have no cycle** | `MMPT` 0 rows for 147 plans. The cycle appears only in the plan text and, after the first call, in MHIS-ZYKZT | MMPT holds the cycle of each plan (ZYKL1, ZEIEH, PAK_TEXT) [4]. PLAN_WITHOUT_CALLS needs it, above all for plans that were never called | High: [4] | maintenance |
| 7 | **The path from the ledger back to the employee is cut** | `PPDIX` 0 rows, with 205,857 rows in PPOIX and 2,122 in PPDIT | PPDIX links the document line (DOCNUM, DOCLIN) with the line of the run (LINUM, which is PPOIX-TSLIN) [5]. Without it nobody can say which employees are in a payroll posting | High: [5], [6] | maintenance |
| 8 | **Pay rises were last changed years before they start** | `PA0008`: 4,261 of 7,498 rows start more than 180 days after AEDTM. Employee 10002 has yearly rises up to 1 July 2023, all with AEDTM 20 March 2014 by BATCHUSER | AEDTM is the day of the last change. A rise of 2023 is entered around July 2023, and closing it a year later moves the date to 2024. An audit of who changed salaries gives nonsense | Data | maintenance |
| 9 | **Breakdowns last a week, even the urgent ones** | VIQMEL with MSAUS X: 433 of 1,452 last more than 7 days, 81 up to 8 hours. A CNC lathe with priority 1 stands still for 164 hours on average, a crane 195. The work on a PM01 order averages 4.8 hours | Most breakdowns end the same or the next day, and priority 1 is clearly faster than priority 3. A few long ones wait for parts. Mean time to repair is the first figure anyone takes from PM | Data; the usual pattern is own | maintenance |

## Should fix

| # | Finding | Evidence | What a real ECC has | How sure | Owner |
| --- | --- | --- | --- | --- | --- |
| 10 | Codes are used whose settings do not exist | 0 rows in: **T430** (AFVC-STEUS PM01, PM03, PP01 on 27,468 operations), **T353I** (AFIH-ILART on 5,265 orders), **T508A, T550A, T551A** (PA0007-SCHKZ GENL and SHFT), **T569V** (control record of payroll areas RP and RX), **T157D** (MSEG-GRUND on 285 lines), **T302** (storage section 001) | SAP refuses a code that isn't in its table. Payroll can't run without its control record | High (own) | maintenance; logistics (T157D, T302); T430 also production |
| 11 | Inspection lots have no status | `JEST` like `QL%`: 0 rows for 3,022 lots. QALS-OBJNR is blank on all 235 purchase lots and points to nothing on the other 2,787. QAMB has rows for the purchase lots only | OBJNR is QL + lot number, and JEST holds the status, such as usage decision made [7]. QAMB links every stock-relevant lot to its material document (own) | High: [7] | logistics (origin 01), production (03, 04) |
| 12 | The copy of the event type in MSEG contradicts the header | MKPF joined with MSEG where VGART_MKPF differs from VGART: 37,557 lines. 601: WL in the header, WA in the line. Production receipt 101: WF and WA. 351: WA and WE. 701 and 702: WV and WA | The `_MKPF` fields are copies of the header and always equal it | Data | logistics; also sales, production |
| 13 | Payroll never corrects a past month | PPOIX-ACTSIGN is A on all 205,857 rows, PPOPX is empty. Yet 49 periods of unpaid leave start after that month's payroll was posted | Late absences and changes trigger retroactive accounting: old results become P, new ones A, and the difference is paid next month. It happens every month | High (own) | maintenance |
| 14 | The pay scale table is not used | T510: W1 level 01 is 11,500 since 1 April 2014, never raised. PA0008 for W1 level 01: 9,000 to 17,150, with 336 different amounts for 463 people. TRFST is 01 on all 7,498 rows. 6,521 rises lie between 5 and 11 percent, spread almost evenly | Workers under a wage agreement in one grade and level earn the same basic pay. T510 gets new rows with each agreement, and people move up the levels | Data; the wage practice own | maintenance |
| 15 | No Indian statutory data and no family data | Payroll deducts provident fund (/3F1), ESI (/3E1), professional tax (/3P1) and income tax (/460). PA0021 and PA0022 have 0 rows. Infotypes 0185, 0587 and 0588 aren't even in the dictionary | 0185 holds the PAN, 0587 the provident fund, 0588 ESI and professional tax [8]. Family members are needed for ESI and gratuity nomination | High: [8] | maintenance, base (dictionary) |
| 16 | Absences follow a formula | From 1 Dec 2024 on, all 12,026 rows of PA2001 have AEDTM = BEGDA. The longest of 13,898 absences lasts 6 days. T554S has no maternity leave, though 155 of 977 employees are women. 406 quotas in PA2006 are overdrawn, one by 11 days | Annual leave is entered before it starts, sick leave after. Some people are away for weeks or months: illness, accident, maternity. An overdrawn quota is refused unless the setting allows it | Data; the usual pattern is own | maintenance |
| 17 | Technicians confirm work on days when they are absent | AFRU for AUTYP 30 joined with PA2001 on PERNR and ISDD: 312 of 5,912 confirmations, 5 percent. Example: 10512 on 23 Sep 2025, sick and 1.5 hours on order 4022277 | A handful of typing errors. 5 percent is what chance gives, so the two were made independently. It also hides GHOST_OVERTIME among noise of the same kind | Data | maintenance |
| 18 | The warehouse works once a day | LTAK: 5,658 of 5,681 transfer orders are created between 17:00 and 18:00, and 5,288 are confirmed one day later. Goods issued at 08:44 on 10 March 2026 were picked on the 11th at 17:30. The two clerks have 2,841 and 2,840 orders. No confirmation in 7,652 has a difference. `LINV` and `LINK` are empty | Transfer orders run all day and are confirmed within hours. Now and then a bin holds less than expected. Bins are counted, which leaves LINV rows | Data; the usual pattern is own | logistics |
| 19 | Framework orders have no limit | `ESUH` 0 rows. 20 orders of type FO, item category 1 (limit), have a PACKNO | The limit and expected value of such an item are in ESUH (SUMLIMIT, COMMITMENT), found through EKPO-PACKNO [9]. Without them nobody can check whether a limit was exceeded | High: [9] | logistics |
| 20 | The directory of payroll results is empty | `HRPY_RGDIR` 0 rows, PCL2 has 15,972 results | One row per result with for-period, in-period and status [10]. Evaluation tools read it, because the cluster can't be read with SQL | Medium: that each run fills it is own | maintenance |

## Nice to have

| # | Finding | Evidence | What a real ECC has | How sure | Owner |
| --- | --- | --- | --- | --- | --- |
| 21 | Names of parts that nobody can buy | MAKT: "Air cylinder 1/2 in 236 bar", "FRL unit 3/8 in 196 bar", "Taper bearing 6304 ZZ", "Ball bearing 22310 2RS". Old spares sit in random groups, such as BEARING in Pallets and wood and BOLT in Finished products | Pneumatic parts run at about 10 bar. 6304 is a deep groove ball bearing, 22310 a spherical roller bearing. Any maintenance engineer sees it at once | High (own) | base, legacy (groups) |
| 22 | Equipment has one maker per kind, and old records ignore weekends | EQUI: `COUNT(DISTINCT HERST)` is 1 for all 17 values of EQART, such as 48 motors from one maker since 2005. 47 of 380 records were created on a Saturday or Sunday. 110 of 977 people were hired on a Sunday | Several makers per kind, bought over 20 years. Master data is mostly created on working days | Data | maintenance |
| 23 | Payroll clerks work like a clock | BKPF with AWTYP HRPAY: 24 of 25 runs per company are entered at exactly 10:30:00 or 11:30:00. NSABNIS and PKALE take turns month by month without exception from December 2024 | Times differ, and one person does most runs | Data | maintenance |
| 24 | Private phone numbers have random area codes | PA0006: 1,021 of 1,080 addresses are in Pune, with codes such as 047, 071, 023, 044 and 068 | Pune is 020, and since about 2010 nearly everybody gives a mobile number | High (own) | maintenance |
| 25 | A storage location goes below zero | Running sum of MSEG for 20000151 in 1020/0003: -1,484 litres after issue 4900000607 of 12 Jan 2026. Six such lines in all | SAP refuses it ("Deficit of SL unrestricted-use") unless negative stock is allowed | Data | logistics |

## What is right and checked

- **Orders:** price per kilo with order in pieces (4500022952), import with insurance and duty (4700000600), scheduling agreement with releases (5500000000), stock transfer (4500022772), contract, RFQ and framework order. Signs, percentages times ten in KONV, BPUMZ and BPUMN, EKBZ and RSEG for freight, calendar year in MJAHR and fiscal year in GJAHR are right.
- **Stock:** apart from blocked returns, MARD agrees with the sum of MSEG. No issue is dated before its maintenance order, and no order item received goods before it was placed.
- **Warehouse:** interim types 902, 910, 911, 921, 998 and 999, transfer requirements and negative quants on interim bins are right.
- **Human resources:** no overlapping rows in PA0001 or PA2001. PA0002 starts on the birth date, leavers go to position 99999999, relations in HRP1001 exist in both directions. Payroll signs and REGUH are right. Pay by grade, ages, size of departments and leavers per year are believable.
- **Holidays:** nobody posts with MIGO on 26 January, 15 August or 2 October.

**Not checked:** the content of the PCL2 cluster, change documents of purchasing, service entry sheets line by line, and production orders.

## Sources

1. sapdatasheet.org: [VIQMEL](https://www.sapdatasheet.org/abap/view/viqmel.html), [QMIH](https://www.sapdatasheet.org/abap/tabl/qmih.html)
2. sapdatasheet.org: [CAUFV](https://www.sapdatasheet.org/abap/tabl/caufv.html)
3. SAP Community: [equipment current status](https://community.sap.com/t5/application-development-discussions/equipment-current-status/td-p/12678888) (read as a search result, not opened)
4. sapdatasheet.org: [MMPT](https://www.sapdatasheet.org/abap/tabl/mmpt.html)
5. sapdatasheet.org: [PPDIX](https://www.sapdatasheet.org/abap/tabl/ppdix.html)
6. nocin.eu: [payroll posting tables](https://nocin.eu/hr-buchungsbelege-anzeigen-analysieren/) (read as a search result, not opened)
7. SAP Community: [status of inspection lots](https://community.sap.com/t5/enterprise-resource-planning-q-a/where-system-status-of-inspection-lot-is-saved/qaq-p/7640594) (read as a search result, not opened)
8. SAP Community: [infotypes for India](https://community.sap.com/t5/enterprise-resource-planning-q-a/country-specific-infotypes-india/qaq-p/6206084) (read as a search result, not opened)
9. sapdatasheet.org: [ESUH](https://www.sapdatasheet.org/abap/tabl/esuh.html)
10. sapdatasheet.org: [HRPY_RGDIR](https://www.sapdatasheet.org/abap/tabl/hrpy_rgdir.html)
