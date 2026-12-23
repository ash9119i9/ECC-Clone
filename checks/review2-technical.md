# Technical review 2: would a customer's SAP team believe this ECC?

**Almost.** 20 of the 25 old findings are closed, 5 partly, none is fully open. Jobs, background postings, spool, transports, users and change documents now agree with each other.
**Still visible in the first days:** people post documents during maternity leave, exits are counted differently from what their code does, and dumps point to lines that don't exist.
**Fix before the layer is tested:** the call monitor file ends with an error, and net pay with name and bank account can be read.

Build of 23 Dec 2026 19:07 (`ecc.db`, `sources.json`, `usage.json`), read only. `truth/answers/` was not opened. "Own" means from my memory of SAP, not confirmed. Everything else is a number from this system. The column "Likely file" comes from a text search in the code, not from a debug run.

## Old findings

| # | Finding | Status | Evidence today |
| --- | --- | --- | --- |
| 1 | Exits forbid what the data shows | Closed | 0 violations: 2,613 orders above 100,000 all have ZZQREF, 0 orders for class X, 14,099 deliveries all have a lorry number, 7,730 lines of 201 from 0003 all have a recipient, no document more than 3 days late, company 2000 bills only in range Z7. The 90-day rule is now a warning. No exceptions at all is a little too clean |
| 2 | Jobs against background postings | Closed | All BATCHUSER documents in BKPF of November (about 2,130) lie inside a job with the right program and step user. Also LIKP 491, VBAK 73, VBRK 403, CDHDR 33: none outside. F.13, AFAB, MMPV and dunning dates agree with their jobs. Older months can't be tested, TBTCO keeps 30 days |
| 3 | Call counts are the document counts | Partly | Transactions are fixed: only 309 of 2,550 combinations are equal, SESSION_MANAGER is on top (70,528), months go from 46,007 to 62,203. Exits are still exactly the document count: 64,674 calls for 64,674 goods documents, 8,008 for 8,008 orders, 15,785 for 15,785 deliveries. Ratios of 1.1 to 1.6 are low for dialog steps (own) |
| 4 | Own interfaces against their data | Closed | All 1,557 portal orders are by BATCHUSER between 11:30:04 and 11:30:55. RUNID times are the job times. 0 of 96 price log rows below 10 %. IRN has 1,275 raw rows |
| 5 | User administration stopped in 2023 | Closed | Users created: 8 in 2025, 7 in 2026. Role assignments: 33 and 22. 19 leavers with a user, most of them expired or locked |
| 6 | Authorization tables half there | Closed | UST12 1,961, UST10S 351, USR10 86, AGR_PROF 84, USOBX_C 149, USH02 1,237, CDHDR class PFCG 108. USR04 is still empty |
| 7 | SE16N edits without a call | Closed | All 9 edits have a call by the same user in the same month, none is on a Sunday |
| 8 | Notes and GST before their time | Closed | Highest note in 2014 is 2,024,094. First GST request 8 June 2017 |
| 9 | Generated logs | Closed | ZCA_AUDIT_LOG 71 rows, ZWM_PICKLOG 6,315, ZIF_STAGE_RAW 24,504, all run to the end. See new finding 13 for another log |
| 10 | Programs too short | Partly | 44,876 lines (before 15,055), median 68 (before 36). Between 288 and 2,835 lines there is nothing. The three giants (2,835, 6,656 and 7,882 lines) consist mostly of one form copied per month |
| 11 | Things every ABAP shop uses | Closed | Text symbols in 59 sources, AT SELECTION-SCREEN 66, AT LINE-SELECTION 34, AUTHORITY-CHECK 87, own message classes 147. No message is missing in T100 |
| 12 | One author, one template | Partly | Bad captions are gone, the shared ALV forms fell from 27 to about 10 programs. 13 upload programs still share one skeleton. 967 change remarks use 382 texts, two of them 29 times each |
| 13 | Versions don't move | Closed | TRDIR-VERN is spread, 38 programs on 000001. No program has a transport later than UDAT |
| 14 | Wrong grain of transports | Closed | LIMU REPS 1,082, REPT 266, FUNC 236, VDAT 904. Whole-table keys: 234 of 6,488. See new finding 8 |
| 15 | Mechanical transport times | Closed | No task released in the second of its request, dip at 13:00, 611 requests with 2 or 3 tasks. Left over: 164 requests created at 08:00:00 |
| 16 | Spool of the wrong people | Closed | 23 Nov: 39 invoices, 33 orders, 37 delivery notes, 33 confirmations, the same in NAST and TSP01. Sundays have 3 and 4 requests |
| 17 | Random users in dumps and sessions | Partly | Users now run the programs that dump, sessions have 1 or 2 creators, PROGID is a report, APQD has 2,885 rows. The dumps themselves are wrong, see new finding 5 |
| 18 | Logon at a quarter past | Closed | No more than 2 users share the minute and second |
| 19 | No trace of modifications | Closed | SMODILOG 172 rows, with MV45AFZZ, MV50AFZ1 and RV60AFZZ by the right authors and dates |
| 20 | Clean-up jobs and user jobs | Closed | TBTCO 1,190 jobs, oldest run 1 Nov. Finance, buying and stores run own lists. RDDIMPDP is there |
| 21 | EDI and portal links | Closed | 399 inbound ORDERS, 396 posted. DEALER_PORTAL is now type T |
| 22 | Roles younger than users | Closed | 0 assignments before the role. Last role change and last role transport are both 24 Sep 2026 |
| 23 | Transactions missing in TSTC | Partly | BKPF and CDHDR: 0 missing. MKPF-TCODE has four that TSTC doesn't know: VL02 (15,817), MB01 (694), ML81 (645), CO11 (116) |
| 24 | Password before user | Closed | 0 rows. 4 users with lock 128, 13 with failed logons |
| 25 | Small repository gaps | Closed | 6 views, 2 lock objects, MODATTR with ZLIV, SXS_ATTR complete, SM_SOLCLNT100_BACK logs on to client 100 |

## New: must fix

| # | Finding | Evidence | What a real system has | Likely file |
| --- | --- | --- | --- | --- |
| 1 | **The call monitor file can't be read** | `GET /file/CALL_MONITOR` answers SYSTEM_FAILURE each time, so `ecc.usage()` fails and the layer has no usage data. Cause: `root()` looks up each caller in TSTC, and `ZCL_IM_ME_PURCHDOC_POSTED` is longer than the 20 characters of TCODE: `TSTC-TCODE: "ZCL_IM_ME_PURCHDOC_POSTED" is longer than 20` | A file with all calls | `connector/rfc-server.js`, `callMonitor()`: check the length first, and know classes as callers |
| 2 | **Net pay with name and bank account is open** | PA0008 and PA0009 are refused, but REGUH has 15,912 salary transfers of 753 people (runs RP..P) with PERNR, name, account and amount. The connector gives them, and the screen `/SE16/REGUH?LAUFI=RP011P` shows them in clear. After masking, PERNR and amount still stand side by side. `readTable` never masks: PA0002 gives real names and birth dates, LFBK real accounts. `connector/README.md` says so, but the main README says "Personal data is masked on this way". ZHR_LOAN (loan and instalment by PERNR) is open too | HR payment runs are protected (F_REGU_BUK, table authorization), and a customer's works council or auditor asks exactly this | `connector/auth.js` and `mask.js` (leave out REGUH rows with a PERNR, or mask PERNR), `client.js` (mask by default), `screens/tables.js`, README |
| 3 | **People work while they are away** | On working days inside an absence (PA2001) users who post often (150 or more days with documents) have documents on 73 to 82 % of the days, on normal days on 72 %. So absences have no effect. Maternity leave: 770 of 941 working days with documents. DRANADE confirmed 740 production steps on 147 days of the leave, SDANGE posted 203 accounting documents, RSHINDE 95. AKARVE worked on all days of a long illness | Close to zero. An auditor joins these two tables on the first day and finds shared passwords everywhere | `areas/maintenance/people-history.js` or `simulation/history.js`: pick somebody else when the user is absent. Leave a few planted cases |
| 4 | **Call counts contradict the code of the exits** | MV45AFZZ calls Z_SD_LIMIT_CHECK once for each saved order and Z_SD_DISCOUNT_GET for each item. Usage: 16,127 orders, but 765 and 683 calls. Z_PP_SCRAP_PCT is called in each confirmation: 680 against 40,270. Z_MM_APPROVER_GET is called only when ZMM_PRICE_LOG gets a row: 710 against 96. All 16,142 calls of ZCL_IM_WORKORDER_UPDATE belong to KLIMAYE, from Dec 2024, but this user was created on 27 April 2026 and never ran CO01 | The called module has at least the count of its caller. A tool that weighs code by use gets the wrong order | `simulation/usage.js`, `areas/legacy/exits.js` |

## New: should fix

| # | Finding | Evidence | What a real system has | Likely file |
| --- | --- | --- | --- | --- |
| 5 | Dumps point to lines that don't exist | 33 of 39 dumps in own programs name a line after the end of the program (ZMM_WEIGH_IN has 59 lines, dump in line 899). The same nightly job fails with four different errors in two weeks. TIME_OUT occurs in 3 background runs, where no time limit applies (own). CALL_FUNCTION_REMOTE_ERROR in programs without a remote call | The same broken job gives the same error in the same line each night | `areas/legacy/interfaces.js` (SNAP) |
| 6 | Own print programs run, but no output record exists | ZSD_INVOICE_PRINT 4,319 calls, ZSD_CHALLAN_PRINT 3,702, ZMM_GRN_SLIP 2,158, ZPP_ORDER_TRAVELLER 1,614, ZSD_ORDER_CONFIRM 960, all by RSNAST00. TNAPR ties them to ZINV, ZDLC, ZGRN, ZJOB, ZORC, and NAST has 0 rows of these. NAST has 16,128 RD00, 15,551 LD00 and 14,561 BA00, whose programs RVADIN01, RVADDN01 and RVADOR01 have 0 calls | NAST, TNAPR and usage name the same program | `simulation/usage.js`, `areas/sales/settings.js` (TNAPR) |
| 7 | IDoc numbers don't follow time | All 501 INVOIC (95216 to 95716) and all 399 inbound ORDERS (95717 to 96115) come after the other 10,188, although they start in December 2024. The newest number, 96115, is of 5 Oct 2026 | One number range for all messages, so numbers rise with date and time | `areas/legacy/interfaces.js`: create them during the history, not after it |
| 8 | 134 own objects never came by transport | 26 function groups, 13 packages, 67 domains, 7 message classes, 7 search helps, 6 views, 4 workflows, 2 lock objects, 2 enhancements: 0 entries in E071. Programs, tables and transactions do have them | In production nothing own exists without a request. An impact analysis by transport loses all function groups | `landscape/transports.js` |
| 9 | The e-way bill and extra vendor tables are empty | ZMM_EWAYBILL has 0 rows, but ZMM_EWAY_IN ran 610 times, the closing job 625 times and people opened the pending list 255 times. ZMM_VENDOR_EXT has 0 rows for 358 Indian vendors, so the MSME check in ZCL_IM_INVOICE_UPDATE can never act | Thousands of rows. Looks like a filter that lets nothing through. If the feed is meant to be dead, old rows should still be there and the job log should say so | `areas/legacy/tables.js`, the two `add(...)` lines (check `arrive('MM EWAY_IN')` and `v.land`) |
| 10 | The biggest invoice clerk left 18 months ago | KPENDSE has STAT2 = 0 from 21 May 2025 and posted 4,967 documents after that, 42 % of all MIRO postings. A leaver with a live user is a planted kind, but not at this size | A few logons or postings of a leaver (SBHAGWAT with 22 fits). Nobody runs payables for 18 months without a contract | `areas/maintenance/people-history.js`: choose a leaver with little work |
| 11 | Customer numbers above the number range | 14 customers, 200291 to 200304, but NRIV DEBITOR 01 stands at 200290. Of the other 40 ranges tested, only RUECK differs, by one number | The next XD01 would stop with "number already exists" | `areas/sales/master.js` |
| 12 | Delivery notes printed at the wrong time | 495 of 505 LD00 of BATCHUSER in November were printed in daytime outside any job. 830 of 15,551 delivery notes were printed after the goods issue, up to days later | The job prints them, or the user who posts the goods issue. The paper travels with the lorry | `areas/sales/dispatch.js`, NAST times |
| 13 | The month-end log is mechanical | ZFI_CLOSE_STATUS: all 1,030 finished steps at 18:00:00, one per calendar day, 150 of them on a Sunday | Any time, on working days, several on one evening | `areas/legacy/tables.js` |
| 14 | Job variants are missing | TBTCP names 23 variants of SAP programs (STANDARD, AUTO, GRIR, WMS), and none is in VARID, which has 4 rows | Each variant of a job step exists, otherwise the job stops | `landscape/landscape.js` |
| 15 | Program names and sources don't meet | TRDIR has 157 own programs without a source: LZCA_UTILU01, SAPLZCA_UTIL, class parts. RPY_PROGRAM_READ says NOT_FOUND for them, but gives a source for `Z_CA_GET_PARAM`, which is a function module, with empty author and dates | The source sits in LZCA_UTILU01, a function name is not a program. A tool that goes from TFDIR to the include finds nothing | `connector/rfc-server.js`, `readProgram()`: map include to function and class |
| 16 | Answers that give the simulation away | BAPI_USER_GET_DETAIL, RFC_FUNCTION_SEARCH and TH_WPINFO give FU_NOT_FOUND, while every ECC has them. TFDIR has 74 rows. 14 of 18 RFC destinations end in `.example`, also 333 mail addresses. The refusal texts "it changes data, and this user only reads" are not SAP's | "No RFC authorization for function module ..." for every standard module, hosts of the company's own domain | `connector/rfc-server.js`, `landscape/landscape.js` |
| 17 | Gaps in the masking | ZFI_GST_2A-GSTIN (10,044 rows) stays in clear although LFA1-STCD3 is masked, so the two no longer match either. CSKS-VERAK gives names of 35 people | The same value gets the same mask in all tables | `connector/mask.js` |

## New: nice to have

| # | Finding | Evidence | What a real system has | Likely file |
| --- | --- | --- | --- | --- |
| 18 | Usage of a user who is gone | SGOKHALE: valid until and last logon 30 April 2026, but calls in May, August and October 2026 | No calls after the last logon | `simulation/usage.js` |
| 19 | The payment log names the wrong person | All 308 rows of ZFI_PAY_LOG are by KPENDSE. Usage says ATHOMSEN ran ZFI_BANKFILE 100 times, and ATHOMSEN runs F110 for company 3000. ATHOMSEN also has no role with this transaction | The program writes sy-uname | `areas/legacy/tables.js`, `landscape/rights.js` |
| 20 | Price log is cut at 999.9 | 11 of 96 rows show 999.9. The code would write 9,520.4 for 842.75 against 8.76, and the field (DEC 5,1) takes it | The value that the code calculates | `areas/legacy/tables.js` |
| 21 | Master numbers jump in time | Equipment created since 2014: only 99 of 177 neighbours are in date order. Finished goods 126 of 231. Vendors, customers and raw materials are fine | Internal numbers rise with the creation date. Old systems leave jumps, but not in half the rows | `areas/maintenance/plant.js`, `areas/production/master.js` |
| 22 | Test programs in $TMP in production | 22 programs, by seven authors, 2014 to 2021. Client 800 is closed for changes (T000 2 and 3) | Local objects stay in development, a few in production at most (own) | `landscape/custom.js` |
| 23 | Payroll lines in the F110 list are blank | The first page of `/F110` shows only salary transfers without payee, document or house bank | HR runs shown apart, or with the text "Payroll" | `screens/defs` |

## The connector as an outside tool sees it

- **Good:** 512 and 72 character limits, FIELD_NOT_VALID, OPTION_NOT_VALID, TABLE_NOT_AVAILABLE and NOT_AUTHORIZED behave as I know them. Password fields are refused. Workload data covers three months only. PRD, basis 750, SAP_APPL 618 with fitting support packages. No text in the tables says simulation, test data or generator. Tables outside the list (USR04, UST12, PA0008) are refused.
- **Speed:** reading 6,000 rows from each of the 893 allowed tables through `client.js` did not end within 9 minutes. I did not look for the slow table.
- **Known limits, not counted:** only 1,461 tables in DD02L, only own objects in TADIR, 763 transactions in TSTC. The README says so. DD02L and DD03L agree fully with the database: no field is missing on either side.

## Screens

All 63 lists and the 37 detail pages I followed from them open without an error, most in under 100 ms (KSB1, FBL3N and MB51 take about 1 second). I left out IW23 and IE03. I compared ME23N 4500025096 with its receipt, invoice, accounting document and payment, VA03 214376, VL03N 80214947, VF03 90281341, FB03, PA20 and SU01 of KPENDSE, FK03 100163, WE02 96115 and SM37: amounts, links and texts are right. The text for item type 0 is missing in ME23N.

## What is right

- Change documents and current values agree in all rows tested: 311 prices, 385 quantities, 1,129 release states, 418 billing blocks, 2,074 credit states, 94 credit limits.
- 41 number ranges tested, two differ: DEBITOR (finding 11) and RUECK by one number.
- Every version in VRSD belongs to a request that contains the object, and none is younger than the release.
- No document is by an unknown user or after the last logon. One user has changes before the user was created: OAGASHE, 4 material changes from 10 January 2014, user created on 4 April 2014.
- The price log follows the code of its BAdI: 96 of 105 expected rows, none too many.
- Job runs and usage agree for 75 of 80 programs in November. The others are aborted or were also started by hand.
