# How close is this database to a real ECC 6.0?

## Round 4: closing the largest gaps (24 December 2026)

"Measured" means counted in the two-year build of Ravi Pumps from 24 December 2026. All four test companies pass the two-year check on the same code.

| Gap | Now |
| --- | --- |
| No projects | 16 projects with 175 WBS elements, networks, budgets, milestones and settlement |
| No made-to-order production | 1,621 configurations, 4,943 stock movements of sales order stock, 15 of project stock |
| No serial numbers, no packing | 10,879 equipment records, 17,561 serial number entries of deliveries, 12,127 handling units |
| No profitability analysis | CE11000 has 46,160 lines. The builder compared it with the ledger month by month: no difference |
| Classic ledger only | `nova` and `zed` use the new general ledger with document splitting. `ravi` and `check-b` keep the classic one |
| HSN_SAC, GST_PART and PLC_SUP missing on BSEG | Filled on 128,758, 168,409 and 162,882 lines |
| STXL empty | 14,044 rows, one for each header. Packed with deflate, not with SAP's own method |
| Only own objects in the repository | 62,321 entries in TADIR, 10,170 function modules |
| No workflow, attachments or archived papers | 4,782 work items, 4,419 office documents, 24,209 archive links |
| Wrong coded values (`facts.md`) | The 32 wrong points were worked on. Counted again for BEKNZ, SCOPE, MANUR, SATZA, PLKNZ, DISVF, VBUK and planned goods issues on Sundays (now 0 of 34,888) |
| Message numbers | About 430 of 630 texts fit SAP's. The other 195 are in `messages.md` |
| Jumps in equipment and material numbers | Fixed, except for one equipment record |

Still open:

- **Missing fields:** about 350 standard fields of the 40 main tables are not in our definitions (`facts.md`).
- **Not found in public sources:** 15 points in `facts.md`.
- **Empty or missing:** RBKP-SGTXT is never filled. The generated tables of profitability analysis are not in TADIR. Factory calendars are in the code, not in TFACS.
- **Not built:** free goods, pallets left with customers, hierarchy pricing, history of handling units.
- **Little tested:** project stock has no test of its own, and no inspection lot for order or project stock occurs in Ravi Pumps.
- **Production delays:** 39 % of the PP01 orders end after their basic end date in the builder's run. We have no real company to compare this with.
- **From memory:** derivation tables of profitability analysis, lengths of the GST fields, workflow task names, project number ranges and coding mask, requirement classes, costing variant PPC4, planned order type KD, stock determination codes, packing item types, customs codes, names of several number ranges, authorization objects of the new roles.
- **No outside review since.** The builders tested their own work, and the two-year checks test the rules we knew to write down.

## Where it stood after three rounds of review

Purchasing was reviewed first (below), then finance, logistics and people, sales and production, and the technical side (`review-*.md`). Two second reviews looked at the finished company (`review2-business.md`, `review2-technical.md`). This is what became of the findings of the second reviews. "Measured" means counted in the two-year build of Ravi Pumps from the evening of 23 December 2026.

| Finding | Status |
| --- | --- |
| Business N1, nothing in progress on 1 December 2024 | Fixed. Measured: 279 orders and 506 sales documents from before that day |
| N2, people work after they left | Fixed. Measured: 0 of 52,779 confirmations |
| N3, people post while on leave | Fixed except for 264 of 153,446 documents. Most are in the German company, where nobody can stand in |
| N4, invoice clerk who left | Fixed. A few users of people who left go on for some weeks. That is planted (`LEAVER_WITH_USER`) |
| N5, totals before December 2024 | Fixed. They follow the ratios of the year from April 2025 (`simulation/ratios.json`) |
| N6, depot uses up machine parts | Fixed |
| N7, pumps in the depot | Fixed. Measured: 453 delivery lines from there, all prices equal to the factory |
| N8, maintenance confirms 16 % of its time | Fixed. 55 % in a build of 260 days |
| N9, German VAT | Fixed |
| N10, work before the material is there | Accepted. Material of those parts is posted with the confirmation |
| N11, Germany hoards money | Fixed. It pays a dividend each June |
| N12, stock below zero | Six or seven lines left, from papers entered late |
| N13, packages | Fixed. Measured: 0 |
| N14, RESB-OBJNR | One form for both kinds of order |
| Old: German assets, settlement, proof of delivery, regions, early finishes | Fixed. Measured: 37 German assets, 52 regions |
| Old: texts on sales documents | Partly. STXH has 9,477 headers for them. STXL was empty. Filled in round 4 |
| Old: HSN_SAC, GST_PART, PLC_SUP on BSEG | Fixed in round 4 |
| Technical 1, 2, 15 to 17 | Fixed in the connector. Net pay in REGUH and PAYR is hidden |
| Technical 3 to 10, 12 to 14, 18 to 20, 22 | Fixed, and tested in every build (`agreed()` in `areas/legacy/exits.js`) |
| Technical 11, customer numbers | Fixed. Measured: highest number equals the number range |
| Technical 21, jumps in equipment and material numbers | Fixed in round 4 |
| Technical 23, payroll lines in the F110 list | Fixed. The screen leaves them out |

Nobody has reviewed the state after these fixes from outside. A third review would find new points, as the first two did.

From our own knowledge, not confirmed: the prefix `OK` in RESB-OBJNR, that work in process is posted at settlement, application `ME` for the store slips, that delivery notes print at creation, German useful lives, and the name RPDE of the German chart of depreciation.

Independent review of `systems/ravi/ecc.db`, build of 23 Dec 2026 13:32. I read the rows, not just the code. Only closeness to ECC 6.0 is judged.

## The first review: purchasing, build of 23 Dec 2026 13:32

The review below describes the build of 13:32. Everything on the must-fix list is done, and each point was tested again on a later build the same day.

| Findings | Status |
| --- | --- |
| 1 to 12 (must fix) | Fixed. `checks/system.js` tests 1, 3 and 4 on every build, the bank balance from 2 and most movement types from 12 |
| 13, 14, 16 to 22, 25, 26 | Fixed. 10 orders have both approvals. From 13, comparing the large tables with a second source was not done |
| 15 classic ledger only | Accepted. Read the company as one that was upgraded from an older release and kept the classic ledger |
| 23 freight and duty on imports, 24 price unit differs from order unit | Fixed later, with logistics |
| 27 to 30 | Accepted. The payment run does write its proposal rows now |

From our own knowledge, confirmed by nobody: withholding tax signs and the exemption code, the order history category of write-offs (MR11), the status values in RKWA, EKPO-SPINF `B`, posting keys for consignment, some message numbers, and the points under "Not verified". Check these first on a real system.

## Answer

A tool built on this database would mostly run on a real ECC: names, keys, signs, posting keys and document links are largely right.
It would still be **misled in about a dozen places**. Three matter most:

1. The material document year follows the fiscal year. In SAP it is the calendar year.
2. The system has no past: no opening balances, no opening stock, no old open items, no master data changes.
3. Nothing is ever posted late, and some cancellations are timed before the document they cancel.

All of these can be fixed in the existing files. Sources are listed at the end. "Own knowledge" means I could not confirm the point on the web.

## Findings, worst first

### Must fix

| # | Finding | Evidence in this database | What real ECC has | Fix |
| --- | --- | --- | --- | --- |
| 1 | Material document year is the fiscal year | `SELECT COUNT(*) FROM MKPF WHERE MJAHR<>substr(BUDAT,1,4)` gives 2,419 of 9,859. Example: 5000003598, BUDAT 20250120, MJAHR 2024 | Calendar year of the posting date, also for the number range [1]. RBKP-GJAHR and BKPF-GJAHR stay fiscal. A tool that joins MJAHR to GJAHR works here and fails in every April-March company | `modules/mm-inventory.js` line 155: `budat.slice(0,4)`, not `doc.period.gjahr`. Keep MSEG-GJAHR fiscal. It must flow into MSEG, LFBJA, SJAHR, EKBE-GJAHR and LFGJA (VGABE 1), RSEG-LFGJA, BKPF-AWKEY and NRIV MATBELEG. Correct `CONTRACT.md` |
| 2 | The system starts from nothing | GLT0 2024: all HSLVT are 0. BSIK: 206 items, oldest 20261008. Bank account 113100 (company 1000) only ever falls, to -667.7 million. MSEG has only movements 101, 102 and 201. Materials and vendors date from 2014 | Opening balances, opening stock, money coming in, and vendor items and debit balances that are months or years old | `simulation/history.js`: before day one, post stock (561) and G/L and vendor balances with older dates; add monthly receipts to the bank. Leave some vendor items unpaid for good |
| 3 | Posting date always equals entry date | `SUM(CPUDT<>BUDAT)` on BKPF is 0 of 27,066 | Back-dated postings are normal, mostly in the first days of a new month. A tool that mixes up BUDAT and CPUDT is never caught here | `simulation/history.js`: post some receipts, invoices and FB50 with BUDAT 1 to 5 days before CPUDT, within the open periods |
| 4 | Cancellations happen before the original | MR8M: 14 of 129. Movement 102: 6 of 55. Example: invoice 5105602655 entered 10:37:39, its cancellation 5105602656 at 08:02:31 the same day | Impossible. It breaks any process mining | `simulation/history.js`, `plan()`: when the day is the same, the time must be later than the event that planned it |
| 5 | Automatic blocks are written to RBKP-ZLSPR | 55 invoices have RBKP-ZLSPR = R, and CDPOS has 877 changes of RBKP-ZLSPR by MRBR | RBKP-ZLSPR holds only what the user typed. An automatic block is in RBKP_BLOCKED (MRM_ZLSPR = A), RSEG-SPGR* and BSEG-ZLSPR = R. MRBR does not change RBKP-ZLSPR [2]. A tool that looks for blocks in RBKP would find none in a real system | `modules/mm-invoice.js` line 78: fill it only for a manual block. Line 191: test RBKP_BLOCKED. Line 207: remove the RBKP change |
| 6 | MR8M clears the vendor items by itself | All 129 credit memos are cleared; 125 have AUGBL = their own number | The invoice and the credit memo both stay open until F-44 or a payment run [3]. BKPF-STBLG stays empty: that part is right here | `modules/mm-invoice.js`, end of `MR8M`: remove `clear()`. Clear most of them later with an F-44 step and leave some open |
| 7 | MR8M documents have no origin | RBKP-IVTYP is empty on all 129 | Domain IVTYP: 5 = Cancellation [4]. That MR8M sets it is own knowledge | `modules/mm-invoice.js` line 176: `IVTYP: '5'` |
| 8 | Values that do not exist or mean something else | EKPO-STATU = B on 1,345 items. EKET-ESTKZ = B on 1,345 lines, while all 1,349 requisitions have EBAN-ESTKZ = R | EKPO-STATU (domain ASTAT) allows blank, A, F, V, W [4]. ESTKZ B means created by MRP, R means manual [4] | `modules/mm-purchasing.js` line 120: leave STATU blank. Line 128: copy ESTKZ from EBAN |
| 9 | Every stock item is in storage location 0002 | EKPO-LGORT: 7,088 times 0002, 241 blank, never 0001 or 0003. MARD: 0001 and 0003 hold no stock. MARC-LGFSB says 0001 | Raw material, spares and finished goods in their own locations | A bug. `simulation/history.js` line 33: `a \|\| b ? c : d` reads as `(a \|\| b) ? c : d`. Write `x.lgort \|\| (x.type === 'FERT' ? '0002' : ...)` |
| 10 | No master data was ever changed | CDHDR has only `I` for KRED (184) and MATERIAL (400), and no INFOSATZ, although the oldest records are from 2014 | Thousands of changes, above all vendor bank details (LFBK), payment terms, blocks and prices. Audit and access checks depend on them | `simulation/history.js`: call FK02, FK05, MM02 and ME12. All four are already built but never called |
| 11 | Controlling is empty | COBK and COEP have 0 rows. 6,953 BSEG lines have KOSTL and KOKRS 1000 | Each cost posting writes a CO document in the same step (COBK-AWTYP and AWKEY point to the source) | `modules/fi-post.js`: write COBK and COEP for lines with a cost element and KOSTL, using number range RK_BELEG |
| 12 | Whole transactions are missing from the history | No row from FB08, F-53, MR11, 122, 161, 551, 311, 701, 411K or 543. BKPF-STBLG is empty in all 27,066 documents. Every payment comes from F110 | Reversals, manual payments, returns, scrap, transfers, counts and GR/IR write-offs occur every month. A tool that forgets to leave out reversed documents looks correct here | `simulation/history.js`: call them at low rates. The handlers FB08, F-53 and MR11 and these movement types are already built, so only the calls are missing |

### Should fix

| # | Finding | Evidence | What real ECC has | Fix |
| --- | --- | --- | --- | --- |
| 13 | Important fields are missing from the table definitions | EKKO has no PROCSTAT or RLWRT; EBAN has no BANPR. The source site does not open some `.INCLUDE` rows (EKKO rows 3 and 74, EKPO 4 and 197) | EKKO-PROCSTAT: 02 active, 03 in release, 05 released, 08 rejected. RLWRT: value at release [5]. BANPR: own knowledge | Add them to `dictionary/supplement.json`, fill them in `mm-purchasing.js`, and log PROCSTAT in CDPOS. Compare all large tables with a second source |
| 14 | Tax deducted at source is set up but never deducted | LFBW: 44 records with WT_SUBJCT = X; 232 invoices for those vendors; no BSEG line with KTOSL = WIT. WITH_ITEM is not in the dictionary | A WITH_ITEM row per vendor item, a WIT line, and a smaller payment | Add WITH_ITEM; post it in `fi-post.js` for MIRO, FB60 and F110 |
| 15 | Classic general ledger only | GLT0 is filled. FAGLFLEXT, FAGLFLEXA and FAGL_ACTIVEC are not in the dictionary. The company starts in 2014 | A new ECC 6.0 installation of 2014 normally runs the new general ledger, with totals in FAGLFLEXT (own knowledge) | Add the FAGLFLEX tables, or state that the system was upgraded from an old release and move its start date back |
| 16 | The second release step never happens | Strategy S2: 0 orders. Largest order 4.45 million; S2 starts at 5 million. FRGZU is only ever blank or X | FRGZU = XX after two releases, and orders waiting after the first | `simulation/history.js`: a few orders above the limit |
| 17 | Subcontracting without components | Item category 3: receipts have one MSEG line, 101 | A second line, 543 with stock type O, for the parts used, and EKBE history for it | The code exists (`components()` in `modules/mm-inventory.js`) but gets no parts. `simulation/history.js`: send parts out with 541 and pass `components` on the receipt. RESB is not in the dictionary |
| 18 | Consignment is never used or paid | 351 receipts with SOBKZ K, no withdrawal, no settlement. EKPO-SOBKZ is blank on all 364 items | Withdrawals create a liability that MRKO settles. EKPO-SOBKZ = K is own knowledge | `mm-purchasing.js`, `mm-inventory.js`, `history.js` |
| 19 | No profit centre on stock lines | BSEG lines with KTOSL BSX: 0 of 12,785 have PRCTR, though MARC-PRCTR is filled | Taken from the material master (own knowledge) | `modules/mm-inventory.js` |
| 20 | Goods movement transaction code | MKPF-TCODE2 = MIGO for people and for WMSUSER | MIGO_GR, MIGO_GI and similar for people [6]. For the BAPI the code comes from T158G, such as MB01 for receipts [7]; which field gets it is not verified | `modules/mm-inventory.js` line 165 and the MSEG copy. The same on BKPF-TCODE (not verified) |
| 21 | IDocs from the warehouse have no top segment | EDID4: no E1MBGMCR; the first segment already has HLEVEL 02 | E1MBGMCR exists as the header segment [4]. The E1BP2017 segments hang below it | `landscape/landscape.js` lines 267 to 278 |
| 22 | Change documents without currency or unit | CUKY_NEW and UNIT_NEW are empty on all 8,470 changed fields, also for NETPR and MENGE | Filled for amounts and quantities (own knowledge) | `core/system.js`, `flushChanges` |
| 23 | Imports without duty or freight | 497 ZIMP orders; EKBZ is empty; KONV has only PB00 or PBXX, one row per item | Freight and customs conditions, with their own history in EKBZ | `mm-purchasing.js`, `mm-inventory.js` |
| 24 | Order unit always equals price unit | `MEINS<>BPRME`: 0 of 7,329, though MARM has 525 rows | Bought in pieces and priced per kg, or received in boxes. Unit errors are the classic trap | `setup/master.js`, `history.js` |
| 25 | BSEG-BUZID only has T | Blank on all stock, GR/IR and vendor lines | M for material, W for GR/IR and so on (own knowledge; the web gave no value list) | `modules/fi-post.js` |
| 26 | The numbers look made by a machine | See the next section | | `simulation/history.js` |

### Accept and document

| # | Finding | Why it is acceptable |
| --- | --- | --- |
| 27 | Only customer objects in the repository: TADIR 111, TSTC 213, DD02L 228, T100 1 row | A real system has millions of SAP objects. Say so, because a tool that reads TADIR without a filter will time out in reality |
| 28 | No customers, sales or production | Declared out of scope |
| 29 | India-specific tables and fields are missing (J_1I*, business place on vendor lines) | Large extra work. A real Indian company has them |
| 30 | F110 leaves no proposal rows (REGUH-XVORL is never X) and there are no bank statement tables (FEBKO, FEBEP) | Small effect on purchasing analysis |

## Does it look like a real system?

What would never occur in a real system:

- **No gaps in numbers.** 4,361 NB orders use exactly 4,361 numbers. The same holds for requisitions, material documents, invoices and IDocs. TNRO marks MATBELEG, AENDBELEG and EDIDOC as buffered, and buffered ranges lose numbers.
- **Times.** All 12,405 batch postings carry exactly 21:00:00, 22:00:00 or 23:00:00. No document at all is entered between 13:00 and 14:00.
- **The bank is perfect.** All 3,330 payments clear on the bank account exactly one day later.
- **Equal work.** Four invoice clerks post 1,188, 1,214, 1,187 and 1,187 invoices.
- **Holidays.** People post on 26 January, 15 August and 2 October (40 goods movements on 26 Jan 2026).
- **No month-end peak.** Goods movements per working day: 15.8 from the 26th on, 16.1 before.

What looks right: a few vendors get most orders (351 of 4,858 to the largest), Saturdays are slow, amounts are widely spread, Plant 2010 is small, number ranges start in the middle.

## Empty tables

19 tables have no rows.

- **These matter:** COBK, COEP (finding 11), EKBZ (finding 23), DD07L, DD07T and DD08L. Every real system fills the three dictionary tables; a tool that reads the meaning of a status code or a foreign key from them finds nothing here.
- **Accept, out of scope:** KNA1, KNB1, BSID, BSAD, VBAK, VBAP, VBFA, VBUK, VBUP, MHND.
- **Small:** A018 (info record prices without a plant), T100C, T149D.

## What is right and checked

I followed these chains row by row:

| Chain | Documents |
| --- | --- |
| Requisition, order, invoice before receipt, cancellation, new invoice, block, release, payment | 4500023060 |
| Import in USD, two receipts, exchange difference | 4700000591 |
| Consignment | 4500022732 |
| Service | 4500022723, entry sheet 1000001528 |
| Cost centre order | 4500022775 |
| Receipt cancelled and repeated, then credit memo | 4500023018 |
| Credit memo | 4500022767 |
| Quantity raised, release, partial receipt | 4500022821 |
| Subcontracting | 4500022735 |
| Blocked invoice | 5105601515 |
| The same delivery booked twice by the warehouse link | DN1876356: 5000000455 and 5000000456 |
| FB60 | 2000/1900000096/2024 |
| Payment in USD and bank clearing | 1000/2000000718/2024 |
| Year-end carryforward | GLT0 2024 to 2025: costs of 71.6 million moved to 900000 |

There is no MR11 document to follow.

Correct in these rows:

- **Links:** AWTYP and AWKEY for MKPF, RMRP and BKPF (apart from finding 1). AWKEY for FI is BELNR + BUKRS + GJAHR.
- **Posting lines:** BSCHL 89/96, 99/86, 81/96, 86/31, 21/96, 25/50, 40 and SHKZG. KTOSL BSX, WRX, KBS, GBB, PRD, KDM, KDF, JIC, JIS, JII. ZUONR on GR/IR is order + item; on stock it is the date.
- **Order history:** VGABE 1, 2 and 9 with BEWTP E, Q and D. Invoice value and clearing value (AREWR) are kept apart. LFBNR points to the original receipt.
- **Status fields:** EKKO-STATU 9 is right for ME21N [8]. FRGKE B and R, FRGRL, ELIKZ, EREKZ, EBAN-STATU N and B, EBAKZ, KZBEW B, RBSTAT 5, RSEG-SPGRP and SPGRM.
- **Clearing documents:** F.13 documents have BSTAT A and no lines.
- **Change documents:** object classes EINKBELEG, BELEG, INCOMINGINVOICE, KRED and MATERIAL, and the padded TABKEY.
- **Payment run:** LAUFI, REGUH with negative amounts, REGUP and BKTXT.
- **IDocs:** 50-64-62-53, 50-64-62-51, 51 to 68, 01-30-03 and 01-30-02-30-03.
- **Jobs, transports and users:** TBTCO status F, A and S; E070 types K and W; CVERS 618 on 750; user types A, B, C and lock 64.

## Not verified

- MKPF-TCODE2 for BAPI postings, and BKPF-TCODE for MIGO.
- The value list of BSEG-BUZID, and EKPO-SOBKZ for consignment.
- EBAN-BANPR, the CDPOS currency fields, and the profit centre on stock lines.
- Source [2] is quoted from search results. The SAP page itself could not be opened.

## What no simulation can show

- Twelve years of mixed habits: fields used for something else, codes nobody can explain, half-finished projects.
- Real volume: BSEG with hundreds of millions of rows, timeouts, archived years, fields a user may not read.
- Support packages, notes and modifications that change how standard programs fill fields.
- Customer exits that write unexpected values into standard fields.
- Data from old migrations that breaks SAP's own rules.

A tool that passes here has shown that its logic works, not that it copes with a real system. Before relying on it, run it read-only on one real ECC and compare field by field.

## Sources

1. SAP Community, citing note 60921: [material document year](https://community.sap.com/t5/enterprise-resource-planning-q-a/material-document-year/qaq-p/3139842)
2. SAP support content, [Invoice Release](https://help.sap.com/docs/SUPPORT_CONTENT/spmm/3362167830.html)
3. SAP Community, [MR8M](https://community.sap.com/t5/enterprise-resource-planning-q-a/mr8m/qaq-p/4338034)
4. sapdatasheet.org: domains [ASTAT](https://www.sapdatasheet.org/abap/doma/astat.html), [ESTKZ](https://www.sapdatasheet.org/abap/doma/estkz.html), [IVTYP](https://www.sapdatasheet.org/abap/doma/ivtyp.html) and segment [E1MBGMCR](https://www.sapdatasheet.org/abap/tabl/e1mbgmcr.html)
5. [EKKO field list](https://beyondse16.com/2020/04/16/complete-field-list-of-sap-table-ekko-purchasing-document-header/)
6. SAP Community, [MKPF transaction code](https://community.sap.com/t5/enterprise-resource-planning-q-a/mkpf-t-code-issue/qaq-p/7864451)
7. SAP Community, [BAPI_GOODSMVT_CREATE](https://community.sap.com/t5/application-development-and-automation-discussions/bapi-goodsmvt-create/td-p/4157884)
8. SAP Community, [EKKO status 9](https://community.sap.com/t5/enterprise-resource-planning-q-a/which-case-status-is-9-or-blank-or-b-etc-for-the-po-in-po-header-table-ekko/qaq-p/11067360)
