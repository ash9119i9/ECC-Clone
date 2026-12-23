# SAP facts checked against public sources

**Status on 24 December 2026:** this list describes the build of 23 December. The wrong points were worked on since then. `REALISM.md` says what was counted again and what stays open.

Checked on 23 Dec 2026. Data: `systems/ravi/ecc.db`, build of 21:37, read only. Code: as it stood when this file was written. Five builders were working in it, so line numbers can move; search for the quoted code if a line does not fit. Nothing but this file was changed.

**Result: 32 wrong, 15 right, 15 not found.** Message numbers count as one point here; they have their own table.

- **Field list of the 40 main tables:** no wrong type and no wrong length. 353 standard fields are missing.
- **Values:** I compared 739 coded fields with SAP's fixed values (344 domains).
- **"Not found"** means that no public page settles it. These points are neither confirmed nor refuted. Only a real system can tell.
- **Weak sources:** pages of answers.sap.com and some SAP notes are closed, so I read them only as search results. This is said in the row.

## Corrections, worst first

| Topic | Our simulation | Source | Verdict | Fix |
| --- | --- | --- | --- | --- |
| Message numbers in refusals | 412 different numbers in 655 calls. By text comparison only 91 have the SAP text, 21 are close, 283 belong to another message, 17 are not in the source. Example: `ME 029` "Vendor blocked"; `M7 060` "Enter a quantity greater than zero" | [Class ME](https://www.sapdatasheet.org/abap/msag/me.html): 022 is "Vendor & blocked". [Class M7](https://www.sapdatasheet.org/abap/msag/m7.html): 060 is "Document & posted" | **wrong** | See the table "Message numbers" below |
| Planned dates on Sundays | VBEP-WADAT and MBDAT: 7,189 of 34,776 lines on a Sunday, almost twice a Monday. LIKP-WADAT: 2,750 of 15,609. Material, loading, transport and goods issue date are always the same day | [SAP Help](https://help.sap.com/erp2005_ehp_07/helpdata/en/9d/bdba53422bb54ce10000000a174cb4/content.htm): scheduling goes back from the delivery date and takes factory calendars into account (read from a search result) | **wrong** | `areas/sales/orders.js:34`: after subtracting the transit days, go back to the last working day of the plant calendar. The same for EDATU, which falls on a Sunday 1,123 times |
| Controlling debit/credit indicator (COEP, COSP, COSS-BEKNZ) | Only S and H. 13,434 settlement credits and 12,450 credits from production receipts stand under H | [domain BEKNZ](https://www.sapdatasheet.org/abap/doma/beknz.html): A = sender credit from settlement, L = credit from delivery to inventory. [element BEKNZ](https://www.sapdatasheet.org/abap/dtel/beknz.html) says the same. SAP Help limits A and L to [orders](https://help.sap.com/saphelp_470/helpdata/EN/b6/b78c38f99fac39e10000009b38f8cf/content.htm) | **wrong** | `areas/co.js:19`: `beknz` = 'A' when `vrgng` is KOAO and the credit is on an order. `modules/fi-post.js:205` and `modules/fi-post.js:207`: 'L' for the order line of a 101 with KZBEW F. `areas/production/closing.js:33` needs a look too. Reports that select H must also take A and L |
| Capacity requirements, order type (KBKO, KBED-TYPKZ) | 1 = planned order, 2 = order | [domain TYPKZ](https://www.sapdatasheet.org/abap/doma/typkz.html): **1 = work orders, 2 = planned orders** | **wrong** | `areas/production/shop.js:28` and `areas/production/shop.js:29`: `a.plnum ? '2' : '1'`. Correct the comment in `areas/production/shop.js:27` |
| MR11, offset account | Always price differences (PRD) for stock material | [SAP Help](https://help.sap.com/saphelp_46C/helpdata/EN/47/6100f249f011d1894c0000e829fbbd/content.htm): with moving average price the offset goes to the **stock account**, and only the part without stock to price differences. With standard price it goes to price differences | **wrong** | `modules/mm-invoice.js:293`: if MBEW-VPRSV is V, post BSX for the covered share and change MBEW-SALK3 and VERPR, the rest to PRD. The code for later invoices in the same file already does this split |
| Confirmation: how it was made (AFRU-MANUR) | 'X' on 29,118 rows, blank on the automatic ones | [domain MANUR](https://www.sapdatasheet.org/abap/doma/manur.html): 1 = entered by hand, 2 = automatic from a milestone, 3 and 4 other automatic ways | **wrong** | `areas/production/orders.js:131`: `auto ? '2' : '1'`. Maintenance: '1' in `areas/maintenance/plant.js:126` |
| Confirmation: record type (AFRU-SATZA) | I10 on all 16,517 maintenance confirmations | [domain CO_SATZA](https://www.sapdatasheet.org/abap/doma/co_satza.html): I20 = partial, I40 = final. I10 does not exist. L20 and L40 in production are right | **wrong** | `areas/maintenance/plant.js:126`: 'I40' for the final confirmation, else 'I20' |
| Object class of orders (AUFK, T003O-SCOPE) | 'PP' on 11,635 orders; blank on 7,504 maintenance orders | [domain SCOPE_CV](https://www.sapdatasheet.org/abap/doma/scope_cv.html): OC overhead, IV investment, PR production, PA profit analysis | **wrong** | `areas/production/orders.js:28` and `areas/production/settings.js:66`: 'PR'. `areas/maintenance/plant.js:77`: 'OC' (the value is my choice, the empty field is the fact) |
| Block status of orders (VBUK-LSSTK, FSSTK) | 'X' on 42 and 26 orders | [domain STATV](https://www.sapdatasheet.org/abap/doma/statv.html): blank, A, B or C. [element FSSTK](https://www.sapdatasheet.org/abap/dtel/fsstk.html): calculated from item, header and user status | **wrong** | `areas/sales/orders.js:89` and `areas/sales/orders.js:142`: 'C' for a block on the header. X cannot exist; that C is the right one is my reading |
| Goods movement through MIGO with GM code 05 | The table gives MIGO_GO for 501, 561 and others without a reference | [SAP KBA 2554328](https://userapps.support.sap.com/sap/support/knowledge/en/2554328): 501 and 561 entered in MIGO appear with **MIGO_GI** and document type WA | **wrong** | `modules/mm-inventory.js:239`: `'05': ['MIGO_GI', 'MB1C']`. Change the expected value in `modules/mm.check.js:211` |
| Kind of accounting line (BSEG-BUZID) | M, W and T only; 61 % of the lines are blank, among them all price differences, assets, freight and consignment lines | [element BUZID](https://www.sapdatasheet.org/abap/dtel/buzid.html): M material, W GR/IR, T tax, **P price difference, S G/L account, A asset, K vendor, F delivery cost, Z cash discount clearing**. SAP adds that the field is not always filled | **wrong** | `modules/fi-post.js:93`: add `PRD: 'P'`, `FR1`, `FR2`, `FR3`: 'F', `GBB` and `KBS`: 'S', and by account type A and K for lines that come from MM. In documents made in FI leave it blank except for tax |
| MRP type and list (MDKP, T438A-DISVF) | 'P' for type PD, 353 rows | [domain DISVF](https://www.sapdatasheet.org/abap/doma/disvf.html): **D** = material requirements planning. P does not exist | **wrong** | `areas/production/planning.js:72`: 'D'. The PD row of `areas/production/settings.js:75` too |
| MRP exception 03 | The comment and the use say: new, finish date in the past | [SAP Community](https://archive.sap.com/discussions/thread/3623002): 02 new and opening date, **03 new and start date**, **04 new and finish date** in the past; 05, 06, 07 the same for existing orders; 10 bring forward, 15 postpone, 20 cancel, 25 excess stock, 52 no BOM, 96 below safety stock | **wrong** | `areas/production/planning.js:70`: '04' if the finish date has passed, '03' if only the start has. Correct the comment in `areas/production/planning.js:64`. The other codes are right |
| Maintenance order planning (AFIH-PLKNZ) | '3' on 4,898 orders | [domain AUF_PLKNZ](https://www.sapdatasheet.org/abap/doma/auf_plknz.html): blank unplanned, 1 planned, 2 immediate. [element AUF_PLKNZ](https://www.sapdatasheet.org/abap/dtel/auf_plknz.html): it comes from the settings of the order type | **wrong** | `areas/maintenance/plant.js:79`: `p.plan ? '1' : db.one('T350', …).PLKNZ`; and set T350 for PM02 to 2 or blank in `areas/maintenance/settings.js:96` |
| Origin of the notification (QMEL, TQ80-HERKZ) | M1, M2, M3 on 3,854 rows | [domain HERKZ](https://www.sapdatasheet.org/abap/doma/herkz.html): 01 general, 02 malfunction report, 03 activity report. Q3 is right | **wrong** | `areas/maintenance/settings.js:99`: `'0' + q[1]`. The notification copies it |
| Backflush in the material master (MARC-RGEKZ) | 'X' on 24 materials | [domain RGEKM](https://www.sapdatasheet.org/abap/doma/rgekm.html): 1 = always, 2 = work centre decides. X is only right in RESB | **wrong** | `areas/production/master.js:134`: '1'. The test in orders.js only asks whether it is filled |
| Special procurement class (KEKO, T460A-SOBES) | 'U' for stock transfer | [domain SOBES](https://www.sapdatasheet.org/abap/doma/sobes.html): **7** = stock transfer. U does not exist | **wrong** | `areas/production/costing.js:34` and `areas/logistics/customizing.js:69`: '7' |
| Leg determination (VTTK-STERM) | 'X' on 3,561 shipments | [domain STERM](https://www.sapdatasheet.org/abap/doma/sterm.html): blank, 0, 1, 2, 3, 4 | **wrong** | `areas/sales/transport.js:13`: '1' (by departure point and itinerary) |
| Active parts of the controlling area (TKA00) | KOSTS, AUFTR, PCRCH = 'X' | [domain RKAC2](https://www.sapdatasheet.org/abap/doma/rkac2.html): 1 = active. [domain PCRCH](https://www.sapdatasheet.org/abap/doma/pcrch.html): 1 = both types of profit centre accounting | **wrong** | `areas/controlling/settings.js:115` and `areas/controlling/pca.js:56`: '1'. The readers in `areas/controlling/pca.js:11` and `areas/controlling/pca.js:75` as well |
| Cycle type (T811C-ALART) | A = assessment, D = distribution | [domain ALART](https://www.sapdatasheet.org/abap/doma/alart.html): **U** = assessment, **V** = distribution | **wrong** | The `kind` values used in `areas/controlling/settings.js:138` and compared in `areas/controlling/cost.js:138` |
| Where a location field comes from (ILOA-TPLNRI) | 'X' on 414 rows | [domain INHER](https://www.sapdatasheet.org/abap/doma/inher.html): R reference, H superior object, D maintained directly | **wrong** | `areas/maintenance/plant.js:28`: 'D' at the place where the plant section was entered, 'H' on equipment installed there |
| Inspection results (QAMV-QPMK_REF) | 'X' on 1,259 rows | [domain QKZ_REF_EE](https://www.sapdatasheet.org/abap/doma/qkz_ref_ee.html): blank = reference to the master characteristic, 1 to 9 for other cases | **wrong** | `areas/logistics/quality.js:26`: '' ; check `areas/logistics/master.js:90` the same way |
| Billing category in the settings (TVFK-FKTYP) | A for ten ordinary billing types, I for IV and IVS | [domain FKTYP_2](https://www.sapdatasheet.org/abap/doma/fktyp_2.html): only P (down payment), U (billing request), W (POS). Ordinary types are blank. A and L belong to VBRK-FKTYP, and there they are right | **wrong** | The value `ft` in `areas/sales/customizing.js:121`: '' |
| Valuation method and areas | BSBW-METHD 'KTO' (2,404 rows), T044A-XBEW1 'X' | [domain UMBWM](https://www.sapdatasheet.org/abap/doma/umbwm.html): 1 = foreign currency valuation. [domain HWTYP](https://www.sapdatasheet.org/abap/doma/hwtyp.html): 1 = first local currency | **wrong** | `areas/finance/post.js:150`: '1'. `areas/finance/setup.js:126`: '1' |
| Small settings with values that do not exist | T881-TYP M; GB90-BOOLTYPE 1 and 2; T003O-OBLIGO X; PROP-MODAW D; TCK01-UPDTM S, UPDTO X, DTKEY X | [domain LEDGER_TYP](https://www.sapdatasheet.org/abap/doma/ledger_typ.html) 0, 1, 2; [domain BOOLTYPE](https://www.sapdatasheet.org/abap/doma/booltype.html) E, F, C, A, G; [domain OBLACT](https://www.sapdatasheet.org/abap/doma/oblact.html) 1; [domain MODAW](https://www.sapdatasheet.org/abap/doma/modaw.html) T, S, A or blank; [domain CK_UPDTM](https://www.sapdatasheet.org/abap/doma/ck_updtm.html) 1 = standard price | **wrong** | `areas/controlling/pca.js:57` '0'; `areas/finance/setup.js:133` 'E' for the condition, 'F' for the check; `areas/maintenance/settings.js:96` '1'; `areas/sales/master.js:203` ''; `areas/production/settings.js:99` '1', UPDTO and DTKEY '1' |
| Useful lives in Germany | Machines 10, furniture 13, cars 6, computers 3, communication **8**; the pressure cleaner and the 1 t gantry crane run under machines with 10 | [Official AfA table](https://www.ihk-muenchen.de/ihk/documents/Recht-Steuern/Steuerrecht/Einkommensteuer/AfA-Tabelle-AV.pdf): furniture 13, cars 6, computers and printers 3, material testing 10 are right. **Telephone system 10, pressure cleaner 8, crane not on rails 14**. Software is not in this table | **wrong** | `areas/controlling/germany.js:11`: class 3300 to `[10, 6]`; for the cleaner and the crane give `ndjar` 8 and 14 in the asset list (AS91 and AS01 take it) |
| Old MIRO documents of company 2000 and 1000 | 341 documents with TCODE MIRO, AWTYP RMRP and GLVOR **RFBU**, whose invoice does not exist in RBKP. The other 12,452 have RMRP | Contradiction inside our data. SAP writes one GLVOR per calling application: [element GLVOR](https://www.sapdatasheet.org/abap/dtel/glvor.html) | **wrong** | `areas/finance/history.js:47` and `simulation/opening.js:32`: pass `glvor: 'RMRP'`. Say in the README that the invoices themselves are archived |
| Always empty: planning group and planning level | LFB1 and KNB1-FDGRV, BSEG-FDLEV, FDGRP, FDTAG and FDWBT are blank on all rows | [element FDGRV](https://www.sapdatasheet.org/abap/dtel/fdgrv.html), [SAP KBA 2865532](https://userapps.support.sap.com/sap/support/knowledge/en/2865532): without a planning group in the master the level stays empty. So our state is consistent, but no company with cash planning has it, and the G/L accounts here do carry FDLEV | **wrong** | `setup/master.js:236` and `areas/sales/master.js:105`: a group such as A1 (domestic), A2 (foreign), E1, E2. `modules/fi-post.js:93`: FDGRP from the master, FDLEV F1, FDTAG = due date, FDWBT = amount on vendor and customer lines |
| Always empty: requirements type (VBAP-BEDAE) | Blank on all 29,959 order items, although VBBE holds the requirements | [element BEDAE](https://www.sapdatasheet.org/abap/dtel/bedae.html). SAP Help: the type is determined through [strategy group or item category](https://help.sap.com/saphelp_46c/helpdata/en/80/f42c7dd435d1118b3f0060b03ca329/content.htm) | **wrong** | `areas/sales/orders.js:82`: KSV for materials with strategy 40, 041 for the others (values from my own knowledge) |
| Always empty: floats of production orders (AFKO) | FHORI is 000, but FREIZ, VORGZ and SICHZ are 0 on all 11,635 orders, while T436A says 5, 1 and 1 days for key 000 | [element FHORI](https://www.sapdatasheet.org/abap/dtel/fhori.html): the floats of an order come from this key | **wrong** | `areas/production/orders.js:29`: copy FREIZ, VORGZ and SICHZ from T436A, and let the scheduled start (GSTRS) lie VORGZ days after the basic start |
| Always empty: warehouse number on stock documents | Storage location 0003 in 1010 is managed by warehouse 101 (T320). All 13,120 MSEG lines there have LGNUM blank and TBNUM 0, though the transfer requirements exist | [element TBNUM](https://www.sapdatasheet.org/abap/dtel/tbnum.html). [SAP KBA 2723199](https://userapps.support.sap.com/sap/support/knowledge/en/2723199) treats a blank MSEG-LGNUM as an error | **wrong** | MSEG insert `modules/mm-inventory.js:298`: LGNUM from T320. After the transfer requirement is written (`areas/logistics/warehouse.js:26`) update TBNUM, TBPOS and LGTYP |
| Always empty: credit group on deliveries | LIKP has KKBER, KNKLI and CTLPC on 15,410 rows, but GRUPP, SBGRP and CMWAE are blank. VBAK has all six | [element SBGRP_CM](https://www.sapdatasheet.org/abap/dtel/sbgrp_cm.html): copied into the document | **wrong** | `areas/sales/delivery.js:28`: add `GRUPP: k.GRUPP, SBGRP: k.SBGRP, CMWAE: k.CMWAE` |

## Not found

These could not be confirmed. The first rows are fields that are always empty here and, by my own knowledge, filled in a real system.

| Topic | Our simulation | Source | Verdict | Fix |
| --- | --- | --- | --- | --- |
| Always empty: purchase order quantity on GR/IR lines | BSEG-BPMNG, BPRME and PEINH are empty and ZEKKN is 00 on all 33,269 WRX lines; MSEG and RSEG have them | [element BPMNG](https://www.sapdatasheet.org/abap/dtel/bpmng.html): the receipt is recorded in both units. That BSEG gets it on each GR/IR line is my own knowledge | not found | `modules/fi-post.js:93` and the WRX lines of `modules/mm-inventory.js` and `modules/mm-invoice.js`: pass bpmng, bprme and zekkn |
| Always empty: type of the follow-on item (BSEG-REBZT) | Blank on all 630 lines that name an invoice in REBZG | [element REBZT](https://www.sapdatasheet.org/abap/dtel/rebzt.html) "follow-on document type". The page has no value list; Z for part payment is my own knowledge | not found | `modules/fi-post.js:96`: fill REBZT when REBZG is filled |
| Always empty: time stamp and object class in controlling | COBK and COEP-TIMESTMP are 0, COEP-SCOPE is blank on all 442,607 lines | [element SCOPE](https://www.sapdatasheet.org/abap/dtel/scope.html) only names the field. That it is always filled is my own knowledge | not found | `areas/co.js:20` and `modules/fi-post.js:205`: SCOPE from AUFK, OC for cost centres |
| Update currency on noted items (BSEG-PSWSL) | Blank on 145 lines (FBA6, FBD1) | [element PSWSL](https://www.sapdatasheet.org/abap/dtel/pswsl.html): document or local currency. Whether requests and templates have it: no source | not found | `modules/fi-post.js:91` does it for real postings only |
| EKPO-SOBKZ for consignment | K on 203 items | Only the item category is documented, not this field | not found | Keep |
| RESB-OBJNR | Prefix OK + reservation + item | No list of prefixes (table TBO00) is public | not found | Keep. Check TBO00 on a real system |
| BKPF-TCODE for MIGO | MIGO for purchase orders, MIGO_GO for orders, MIGO_GI for most issues | No source gives the value | not found | Compare with ten real documents |
| VGABE for MR11 | 2 | [Domain VGABE](https://www.sapdatasheet.org/abap/doma/vgabe.html) has no own value for it | not found | Keep |
| Signs in WITH_ITEM | Base and tax negative on invoices | A forum page says the minus exists, but without an example: [thread](https://archive.sap.com/discussions/thread/1810880) | not found | Keep |
| Posting keys for consignment (KON) | 85 and 95 | SAP says the keys are in T030B, not which | not found | Keep. Check OBYC |
| Status numbers PDLV, SETC, MANC, GMPS, MACM | I0011, I0028, I0321, I0340 and so on. PRT I0007 is confirmed by SAP help for BUS2005 | TJ02T is not public | not found | Keep. Read TJ02T on a real system |
| T030 columns for BNG and GNB | S adjustment, H target | Keys confirmed, columns not: [article](https://www.cnblogs.com/wenjun2016/articles/6513432.html) | not found | Keep |
| MSEG-BELNR | Filled on 131,704 of 139,337 lines | No source either way | not found | Two lines on a real system settle it |
| Names of F110 jobs | Jobs are named F110-date-ID, for example F110-20261104-W1000, one job per run. The -X of the earlier build is gone | No source found for the naming | not found | Keep |
| Delivery note printed at creation | LD00 with time 4 | A normal setting in forum posts, not a rule | not found | Keep |

## Right

| Topic | Our simulation | Source | Verdict | Fix |
| --- | --- | --- | --- | --- |
| Order history of MR11 (EKBE-BEWTP) | K | [SAP Community](https://answers.sap.com/questions/6056467/table-ekbe-clarification.html): K = account maintenance (search result, page is closed) | right |  |
| Status in RKWA | 00 open, 01 settled | [SAP Community](https://archive.sap.com/discussions/thread/1071550): MRKO turns 00 into 01 | right | Remove "not checked" from `modules/mm-inventory.js:289` |
| EKKO-PROCSTAT | 02, 03, 05 | [domain MEPROCSTATE](https://www.sapdatasheet.org/abap/doma/meprocstate.html): 02 active, 03 in release, 04 partly released, 05 released, 08 rejected | right | Optional: 04 between the first and the second approval |
| EBAN-BANPR | 02, 05 | [domain BANPR](https://www.sapdatasheet.org/abap/doma/banpr.html) | right |  |
| EKPO-SPINF | B | [domain SPINF](https://www.sapdatasheet.org/abap/doma/spinf.html): B = update info record with plant | right |  |
| RBKP-IVTYP after MR8M | 5 | [domain IVTYP](https://www.sapdatasheet.org/abap/doma/ivtyp.html): 5 = cancellation | right |  |
| EKKO-STATU | 9 | [SAP Community](https://community.sap.com/t5/enterprise-resource-planning-q-a/which-case-status-is-9-or-blank-or-b-etc-for-the-po-in-po-header-table-ekko/qaq-p/11067360). The domain page does not list 9 | right |  |
| Withholding tax, exemption | The rate lowers the tax, not the base | [element WT_EXRT](https://www.sapdatasheet.org/abap/dtel/wt_exrt.html): says exactly this | right |  |
| Work in process | Calculated by KKAO, posted with CO88 | [SAP Community](https://community.sap.com/t5/enterprise-resource-planning-q-a/production-order-settlement-to-post-wip/qaq-p/8258717): posted at settlement | right |  |
| Store slips (NAST) | KAPPL ME, OBJKY = document + year + item | [Print notes](https://coldinfire.vercel.app/2020/MM_IM_Print) show the same key | right |  |
| Transaction code of interface postings | T158G: 01 to MB01, 03 to MB1A, 04 to MB1B, 05 to MB1C | [SAP Community](https://community.sap.com/t5/application-development-and-automation-discussions/bapi-goodsmvt-create/td-p/4157884), and the text of [SAP KBA 3333223](https://userapps.support.sap.com/sap/support/knowledge/en/3333223) | right |  |
| COEP-LEDNR | 00 | [element LEDNR](https://www.sapdatasheet.org/abap/dtel/lednr.html): not in use, always 00 | right |  |
| German chart of depreciation | RPDE as own copy of a model chart 0DE | [SAP Help](https://help.sap.com/saphelp_46c/helpdata/en/4f/71da36448011d189f00000e81ddfac/content.htm): the model chart is 1DE, and a company works with its own copy. A course text also names 0DE. "01DE" was not found | right | Optional: `AFAPLO: '1DE'` in `areas/controlling/germany.js:59` |
| Consignment item category | PSTYP 2, receipt into stock K | [SAP Learning](https://learning.sap.com/courses/detailing-subcontracting-and-supplier-consignment/carrying-out-supplier-consignment-solution-process) | right |  |
| Currency and unit in CDPOS | Filled for amounts and quantities | Fields exist for this: [element CDCUKY](https://www.sapdatasheet.org/abap/dtel/cdcuky.html), [element CDUNIT](https://www.sapdatasheet.org/abap/dtel/cdunit.html) | right |  |

## Message numbers

Texts are from sapdatasheet.org, one page per class: `https://www.sapdatasheet.org/abap/msag/CLASS.html`. The comparison was by script; I chose the new numbers by eye from the texts. Take over SAP's text too. Messages that are not listed here and look odd have no close match: keep the text, but do not trust the number.

| Now | Our text | What SAP says under this number | Use | Where |
| --- | --- | --- | --- | --- |
| ME 029 | Vendor … blocked | Purchasing organization not assigned to any company code (Please check | **ME 022** Vendor & blocked | `modules/mm-purchasing.js:137` |
| ME 027 | Vendor … not created for purchasing organization … | Transaction code & not defined | **06 321** Vendor & not yet created by purchasing organization & | `modules/mm-purchasing.js:137` |
| 06 321 | Info record does not exist for this purchasing organization | Vendor & not yet created by purchasing organization & | **06 310** Purchasing info record & & & & does not exist | `modules/mm-purchasing.js:301`, `areas/logistics/outline.js:45` |
| 06 023 | Purchasing document … does not contain item … | & & changed | **ME 706** Item &1 of purchasing document &2 does not exist | `modules/mm-inventory.js:61`, `modules/mm-purchasing.js:223`, `areas/logistics/outline.js:7` |
| ME 065 | Purchase requisition … item … does not exist or is deleted | With item cat. &, inventory mgmt. of material must be value-based | **06 275** Purchase requisition &, item &, does not exist | `modules/mm-purchasing.js:80`, `modules/mm-purchasing.js:127`, `areas/logistics/outline.js:51` |
| ME 066 | Purchase requisition … not yet released | Combination item category &/account assignment category & not defined | **06 055** Purchase requisition &, item &, not released for ordering | `modules/mm-purchasing.js:128`, `areas/logistics/outline.js:51` |
| ME 101 | Requisition … is not subject to a release strategy | Please position cursor on a release code | **ME 493** Purchase requisition & not subject to a release strategy | `modules/mm-purchasing.js:81`, `modules/mm-purchasing.js:274` |
| ME 061 | Enter a quantity | Inventory management not allowed for material if item category is & | **M7 040** Enter a quantity | `modules/mm-purchasing.js:38`, `modules/mm-purchasing.js:155`, `modules/mm-purchasing.js:203` +2 |
| ME 064 | Enter material or short text | Item category & can only be used without account assignment | **ME 673** Please enter either material or short text | `modules/mm-purchasing.js:38`, `modules/mm-purchasing.js:152` |
| ME 063 | Plant … does not exist | Acct. assgt. category & not defined (please check your input) | **M7 892** Plant & does not exist | `modules/mm-purchasing.js:38`, `modules/mm-purchasing.js:135`, `modules/mm-purchasing.js:150` |
| ME 067 | Plant … does not belong to company code … | GR indicators of item cat. & and account assignment cat. & incompatibl | **M7 849** Plant & does not belong to company code & | `modules/mm-purchasing.js:150` |
| ME 032 | Enter the supplying plant | Account assignment to & not supported with this G/L account | **06 098** Please enter supplying plant | `modules/mm-purchasing.js:135` |
| ME 028 | Purchasing document … cannot be changed (release indicator …) | Field selection & not defined | **06 683** Purchasing document has release indicator & (changes not possible) | `modules/mm-purchasing.js:220` |
| 06 042 | Contract … is valid from … to … | Target value of contract & exceeded by & & | **ME 876** The contract is valid from & until & | `modules/mm-purchasing.js:195`, `areas/logistics/outline.js:23` |
| M7 001 | Plant … does not exist | Check table &: entry & & & does not exist | **M7 892** Plant & does not exist | `modules/mm-inventory.js:256`, `areas/logistics/stock.js:57`, `areas/logistics/stock.js:70` |
| M7 011 | Movement type … is not defined | In case of st. transp. order, no movement for blocked stock possible | **M7 220** Movement type does not exist | `modules/mm-inventory.js:268` |
| M7 207 | Movement type … is not allowed for item … | For batch & of material & &, no class could be determined | **M7 873** Movement type & is not allowed | `modules/mm-inventory.js:324`, `modules/mm-inventory.js:511`, `modules/mm-inventory.js:544` |
| M7 066 | Purchase order … item … is not intended for goods receipt | Trans./ev. type of doc. & not processable w. function & | **M7 036** No goods receipt possible for purchase order & & | `modules/mm-inventory.js:321` |
| M7 703 | Physical inventory is already active for material … | Deletion indicator for & & may not now be cancelled | **M7 700** Physical inventory for & & & & is already active | `areas/logistics/stock.js:23` |
| M8 010 | Purchase order … belongs to company code … | Purchase order & does not exist | **M8 023** Purchase order & not created in company code & | `modules/mm-invoice.js:52` |
| M8 091 | Purchase order … item … has no delivery costs … | Quantity more than & % below order price quantity | **M8 014** No delivery costs exist for purchase order & & | `modules/mm-invoice.js:101` |
| M8 321 | Document … … does not exist | Document contains same order item more than once | **M8 451** Document does not exist | `modules/mm-invoice.js:11` |
| M8 349 | Invoice … … is not blocked | Terms of payments in purchase order & differ from current terms | **M8 382** Invoice &1 &2 is not blocked for payment | `modules/mm-invoice.js:227` |
| M8 354 | Document … has already been reversed with … | Document already created before Release 1.3 | **F5 361** Document was already reversed | `modules/mm-invoice.js:181` |
| M8 462 | Check if invoice already entered under accounting doc. no. … … | Check if invoice already entered as logistics inv. doc. number & & | **M8 108** Check if invoice already entered under accounting doc. no. & & | `modules/mm-invoice.js:174` |
| F5 334 | Special G/L indicator … is not defined for account type … and account … | Because of changes, the data is selected again | **F5 626** Special G/L indicator & is not defined | `modules/fi-post.js:71`, `modules/fi-post.js:137` |
| F5 154 | No open items were found on account … | Select another number, & is already assigned | **F5 170** No open items were found | `areas/maintenance/payroll.js:121` |
| F5 064 | Enter an amount | Ex.rate diff.accts are incomplete for acct & currency & (translation) | **F5 696** Enter an amount | `areas/sales/receivables.js:22` |
| FP 029 | Parked document … does not exist in fiscal year … | Document specified has invoice reference itself; select another docume | **FP 076** Parked document & & & does not exist | `modules/fi-post.js:85`, `areas/finance/post.js:107` |
| F2 042 | Customer … already exists | Account &1 is currently blocked by user &2 | **F2 151** Customer & already exists | `areas/sales/receivables.js:90` |
| F2 043 | Customer … has not been created | Enter a number between & and & | **F2 153** Customer & has not been created | `areas/sales/receivables.js:95` |
| FM 001 | Dunning run … … already exists | Dunn.sel.terminated: No parameter values for dunn.notice & ID & exist | **FM 015** Dunning run & & exists already | `areas/sales/receivables.js:55` |
| FS 563 | Document … is not a payment document | Check number does not belong to this payment run | **FS 565** Document & & & is not a payment document | `areas/finance/post.js:170` |
| V1 311 | Sales document type … is not defined | &1 &2 has been saved | **V1 312** Sales document type & is not defined | `areas/sales/orders.js:40`, `areas/sales/orders.js:159` |
| V1 204 | Enter sold-to party or ship-to party | Condition & cannot be processed manually | **VP 112** Please enter sold-to party or ship-to party | `areas/sales/orders.js:43`, `areas/sales/orders.js:53` |
| VP 205 | Sold-to party … not maintained for sales area … … 00 | No master record exists for vendor & | **VP 197** Sold-to party & not maintained for sales area & & & | `areas/sales/orders.js:12` |
| VP 200 | Ship-to party … is not assigned to sold-to party … | No customer master record exists for customer & | **VP 212** Ship-to party &1 is not assigned to sold-to party &2 | `areas/sales/orders.js:46` |
| VP 204 | Customer … does not exist | Ship-to party &1 can not be used (log) | **F2 077** Customer & & does not exist | `areas/sales/orders.js:11`, `areas/sales/orders.js:45` |
| V1 337 | Sales area … … 00 is not defined | Schedule line for date &1 &2 &3 &4 already exists | **VL 316** Sales area & & & is not defined | `areas/sales/orders.js:43` |
| V1 232 | Plant … is not defined | Freight is redetermined | **VL 326** Plant & is not defined | `areas/sales/orders.js:53` |
| V1 216 | Material … has status … | No condition record was found for condition & | **VL 028** Material & has status: & | `areas/sales/orders.js:22` |
| V1 323 | Material … is flagged for deletion | Select one or more items | **06 850** Material & flagged for deletion | `areas/sales/orders.js:22` |
| V1 541 | The quantity cannot be smaller than the delivered quantity … | Credit check incorrect: Payer does not exist in document | **06 088** Quantity & smaller than quantity delivered & | `areas/sales/orders.js:125` |
| VL 248 | No items relevant for delivery | No schedule lines due for delivery up to the selected date | **VL 455** No delivery-relevant items in order &1, order type &2 | `areas/sales/delivery.js:47`, `areas/sales/delivery.js:48` |
| VL 461 | Order … does not exist | Order cannot be delivered (see long text) | **VL 303** Sales order & does not exist | `areas/sales/delivery.js:46` |
| VL 620 | Picked quantity is larger than the quantity to be delivered | There are still open shipment order items | **VL 019** Picked quantity is larger than the quantity to be delivered | `areas/sales/delivery.js:73` |
| VL 609 | Goods issue for delivery … has already been posted | Delivery has not yet been put away / picked (completely) | **VL 602** Goods issue has already been posted for delivery | `areas/sales/delivery.js:61`, `areas/sales/delivery.js:78` |
| VL 605 | Delivery … is already invoiced | The batches are not defined for delivery item & | **VL 186** Delivery is already fully invoiced | `areas/sales/delivery.js:90` |
| VF 014 | Document … does not exist | The document is blocked for billing | **VF 033** Document & does not exist | `areas/sales/billing.js:86`, `areas/sales/billing.js:99`, `areas/sales/billing.js:104` |
| VF 013 | Billing type … is not defined | Requirement & has not been fulfilled | **VF 312** Billing type & is not defined | `areas/sales/billing.js:17` |
| VF 020 | Goods issue for delivery … has not been posted | Billing type & cannot be edited with billing type & | **VF 066** Goods issue has not been posted for the delivery | `areas/sales/billing.js:81` |
| VF 030 | Order … is blocked for billing | Incorrect document number when adding | **VF 064** Document & is blocked for billing | `areas/sales/billing.js:83`, `areas/sales/billing.js:86` |
| VF 042 | Billing document … has already been passed on to accounting | No error log created | **VF 059** The document has already been passed on to accounting | `areas/sales/billing.js:99` |
| VF 045 | Billing document … has already been cancelled | The item has been fully invoiced already | **VF 128** Billing document is already cancelled | `areas/sales/billing.js:104` |
| VW 104 | Shipment … does not exist | Enter a date between & and & | **VW 010** Shipment & does not exist | `areas/sales/transport.js:25`, `areas/sales/transport.js:33` |
| VW 100 | Transportation planning point … is not defined | You can only have one ID for a point | **VW 004** Transportation planning point & does not exist | `areas/sales/transport.js:8` |
| RU 005 | Order … is not released | Sequence &1 is not defined in order &2, check entry | **RU 125** Order & is not released | `areas/maintenance/plant.js:122`, `areas/projects/structure.js:107` |
| RU 013 | Order … is not released | No confirmations can be made, order is not fully (or partially) releas | **RU 125** Order & is not released | `areas/production/orders.js:126`, `areas/projects/structure.js:106` |
| RU 010 | Operation … does not exist in order … | No parameters defined for plant &1 order type &2 | **RU 283** Operation &1 in order &2 does not exist | `areas/maintenance/plant.js:123` |
| RU 021 | Operation … does not exist in order … | Confirmation no. &1 does not correspond to order &2, check entry | **RU 283** Operation &1 in order &2 does not exist | `areas/production/orders.js:127`, `areas/production/orders.js:143` |
| RU 025 | Confirmation … … does not exist | Operation &1 of sequence &2 externally processed, confirm via goods rc | **RU 176** Confirmation does not exist or has been cancelled | `areas/production/orders.js:147` |
| RU 026 | Confirmation … … is already cancelled | Operation &1 of sequence &2 cannot be confirmed | **RU 062** Confirmation & counter & is already cancelled | `areas/production/orders.js:147` |
| CO 060 | Enter an order quantity | & Start date is in the past | **CO 036** Enter order quantity | `areas/production/orders.js:23` |
| CO 150 | Material … is not produced in-house | * Print-related messages | **CO 046** Material & cannot be produced in-house | `areas/production/orders.js:23` |
| CO 213 | No BOM found for material … in plant … | Routing not found (function & cannot be carried out) | **CO 524** No BOM exists for material & plant & | `areas/production/orders.js:24` |
| CO 265 | Order … is already released | First operation is already reached | **CO 086** Order is already released | `areas/production/orders.js:75` |
| 61 101 | Planned order … does not exist | Please choose a material | **61 003** Planned order & does not exist | `areas/production/orders.js:56` |
| AA 476 | Company code … is not defined in Asset Accounting | Posting with transaction type & is not possible (see long text for cau | **AA 821** Company code & not defined in Asset Accounting | `areas/controlling/assets.js:9`, `areas/controlling/assets.js:71` |
| AA 320 | Asset … is marked for deletion | You cannot post complete retirement with this trans.type | **AA 907** Asset & & marked for deletion | `areas/controlling/assets.js:60` |
| AA 331 | Transaction type … is not defined | You cannot post retirement on new acquisition | **AA 710** Transaction type & is not defined | `areas/controlling/assets.js:153` |
| AW 601 | No line items to settle | No reference deprec. area for value transfer for asset &1 &2 area &3 | **AW 002** Asset has no line items to settle | `areas/controlling/assets.js:199` |
| KS 047 | Cost center … does not exist | Enter a cost element category | **KS 210** Cost center &2 does not exist | `areas/controlling/cost.js:20` |
| KS 133 | Cost element … does not exist | Deletion is not possible (dependent records exist in table &) | **KS 211** Cost element &2 does not exist | `areas/controlling/cost.js:15` |
| KP 053 | Version … is not allowed for planning | not in the source | **KP 202** Version & is not allowed for planning | `areas/controlling/cost.js:30` |
| KD 012 | Enter a receiver | No fiscal year variant defined for CO area & | **KD 058** Enter a receiver | `areas/controlling/cost.js:70` |
| KO 122 | Order type … is not defined for internal orders | Profit center & does not exist | **KO 120** Order type & is not valid for internal orders | `areas/controlling/cost.js:59`, `areas/controlling/cost.js:75` |
| KO 167 | Balance of order … is not zero: … | Error while updating the order & (& &) | **KO 467** Balance for the order is not zero | `areas/controlling/cost.js:79` |
| IE 020 | Equipment … does not exist | Equipment status does not allow change of assignment to superior equip | **IE 063** Equipment & does not exist | `areas/maintenance/plant.js:36`, `areas/maintenance/plant.js:49`, `areas/maintenance/plant.js:74` +1 |
| IL 020 | Functional location … does not exist | not in the source | **IL 100** Functional location & does not exist | `areas/maintenance/plant.js:21`, `areas/maintenance/plant.js:27`, `areas/maintenance/plant.js:38` |
| IL 042 | Functional location … already exists | not in the source | **IL 101** Functional location & already exists | `areas/maintenance/plant.js:21` |
| IM 001 | Notification type is not defined | ****** Messages for PM Objects (func.locs/equip/assembly) ****** | **IM 421** Notification type & not defined | `areas/maintenance/plant.js:48` |
| IM 170 | Notification … does not exist | Notification partner and task agent determined | **IM 502** Notification & does not exist | `areas/maintenance/plant.js:63` |
| IM 262 | Notification … is already completed | Operation not allowed | **IM 408** Notification & completed | `areas/maintenance/plant.js:63` |
| IP 012 | Maintenance plan … does not exist | not in the source | **IP 320** Maintenance plan & does not exist | `areas/maintenance/plant.js:152` |
| IR 012 | Measuring point … does not exist | MeasPoint & is not a reference MeasPoint | **IR 001** Measuring point & does not exist | `areas/maintenance/plant.js:170` |
| QM 101 | Notification … does not exist | Enter completion date | **QM 110** Notification &1 does not exist | `areas/production/quality.js:46` |
| L3 001 | Storage bin … does not exist | Movement type & is not allowed (check your entry) | **L3 500** Storage bin & & & does not exist | `areas/logistics/warehouse.js:79` |
| L3 103 | Transfer requirement … does not exist or is completed | Print code & not allowed (Check entry) | **L3 509** Transfer requirement item & & & does not exist | `areas/logistics/warehouse.js:43` |
| L3 104 | Transfer order … does not exist | Storage bin & is not a fixed bin for material & | **L3 580** Transfer order does not exist | `areas/logistics/warehouse.js:66` |
| L3 105 | Transfer order … is already confirmed | Enter a difference for the second posting change transfer order item | **L3 571** Transfer order is already confirmed | `areas/logistics/warehouse.js:66` |
| SE 029 | Item … of purchase order … is not a service item | Maintain services or limits | **SE 501** Purchase order item is not a service item | `modules/mm-purchasing.js:283` |

Right already: nearly all of class F5 and F2 in `modules/fi-post.js`, KI 100, 161, 170, 235, M3 351, M7 018 ("Enter &"), 021, 022, 053, ME 083 ("Enter & &"), M8 147, 504 (as a warning), VL 559, V1 302, 320, 382, 801. In stored data the numbers appear only in EDIDS, and there M7 060 "Document posted" is right.

## Fields missing in the 40 main tables

Our `dictionary/*.json` against leanx.eu (second source: `https://leanx.eu/en/sap/table/TABLE.html`). Fields of industry solutions (oil, catch weight, media, mill, fashion, public sector) are counted in the second column but not named. Bold: fields a reader of an ordinary company would look for. Extra fields come from a newer or older release, or in case of GST from SAP notes; they are no error. leanx.eu mixes releases and support packages, so a few of its fields may be newer than our system.

| Table | Missing | Of these standard | Names | Only in ours | Wrong type or length |
| --- | --- | --- | --- | --- | --- |
| BKPF | 48 | 35 | **XREVERSAL, LDGRP, XREF1_HD, XREF2_HD, KURST, VATDATE**; REINDAT, RLDNR, PROPMANO, XBLNR_ALT, DOCCAT, XSPLIT, CASH_ALLOC, FOLLOW_ON, XREORG, SUBSET, KURSX, KUR2X, KUR3X, XMCA, INTFORM, INTDATE, FM_UMART, CCINS, CCNUM, SSBLK, BATCH, SNAME, SAMPLED, EXCLUDE_FLAG, BLIND, OFFSET_STATUS, OFFSET_REFER_DAT, PENRC, KNUMV, RECHN |  | 0 |
| BSEG | 41 | 2 | **RE_BUKRS, RE_ACCOUNT**;  | PENDAYS, FMFGUS_KEY, HSN_SAC, GST_PART, PLC_SUP | 0 |
| BSET | 0 | 0 |  | TXMOD | 0 |
| EKKO | 78 | 46 | **MEMORY, REVNO, DESCRIPTION, RETTP, RETPC, DPTYP, DPPCT, DPAMT, DPDAT**; SCMPROC, REASON_CODE, MEMORYTYPE, MSR_ID, HIERARCHY_EXISTS, THRESHOLD_EXISTS, LEGAL_CONTRACT, RELEASE_DATE, VSART, HANDOVERLOC, FORCE_ID, FORCE_CNT, RELOC_ID, RELOC_SEQ_ID, SOURCE_LOGSYS, VZSKZ, POHF_TYPE, EQ_EINDT, EQ_WERKS, FIXPO, EKGRP_ALLOW, WERKS_ALLOW, CONTRACT_ALLOW, PSTYP_ALLOW, FIXPO_ALLOW, KEY_ID_ALLOW, AUREL_ALLOW, DELPER_ALLOW, EINDT_ALLOW, LTSNR_ALLOW, KEY_ID, SPR_RSN_PROFILE, BUDG_TYPE, CHECK_TYPE, CON_OTB_REQ, CON_PREBOOK_LEV, CON_DISTR_LEV |  | 0 |
| EKPO | 164 | 70 | **VSART, BERID, FKBER, RESLO, WEORA, RETPC, DPTYP, DPPCT, DPAMT, DPDAT, EXLIN, EXSNR**; HANDOVERLOC, LEBRE, XCONDITIONS, APOMS, CCOMP, GRANT_NBR, STATUS, KBLNR, KBLPOS, SRV_BAS_COM, PRIO_URG, PRIO_REQ, EMPST, DIFF_INVOICE, TRMRISK_RELEVANT, SPE_ABGRU, SPE_CRM_SO, SPE_CRM_SO_ITEM, SPE_CRM_REF_SO, SPE_CRM_REF_ITEM, SPE_CRM_FKREL, SPE_CHNG_SYS, SPE_INSMK_SRC, SPE_CQ_CTRLTYPE, SPE_CQ_NOCQ, REASON_CODE, CQU_SAR, SPE_EWM_DTC, EHTYP, FLS_RSTO, EXT_RFX_NUMBER, EXT_RFX_ITEM, EXT_RFX_SYSTEM, SRM_CONTRACT_ID, SRM_CONTRACT_ITM, BLK_REASON_ID, BLK_REASON_TXT, ITCONS, FIXMG, WABWE, TC_AUT_DET, MANUAL_TC_REASON, FISCAL_INCENTIVE, TAX_SUBJECT_ST, FISCAL_INCENTIVE_ID, BUDGET_PD, EXCPE, IUID_RELEVANT, MRPIND, REFSITE, SERRU, SERNP, REF_ITEM, SOURCE_ID, SOURCE_KEY, PUT_BACK, POL_ID, CONS_ORDER |  | 0 |
| EKBE | 13 | 1 | **FRBNR**;  |  | 0 |
| EKKN | 18 | 18 | **LSTAR, PRZNR, GRANT_NBR**; BUDGET_PD, FM_SPLIT_BATCH, FM_SPLIT_BEGRU, AA_FINAL_IND, AA_FINAL_REASON, AA_FINAL_QTY, AA_FINAL_QTY_F, MENGE_F, EGRUP, VNAME, TCOBJNR, DATEOFSERVICE, NOTAXCORR, DIFFOPTRATE, HASDIFFOPTRATE |  | 0 |
| MKPF | 2 | 1 | **LFSNR**;  |  | 0 |
| MSEG | 102 | 0 |  |  | 0 |
| RBKP | 67 | 67 | **BUPLA, GSBER, SGTXT, NAME1, ORT01, LAND1, PSTLZ, BANKN, STCD1, STCEG, ERNAME, REINDAT, INV_TRAN**; XINVE, EGMLD, XEGDR, VATDATE, HKONT, NAME2, NAME3, NAME4, STRAS, PFACH, PSTL2, PSKTO, BANKL, BANKS, STCD2, STKZU, STKZA, REGIO, BKONT, DTAWS, DTAMS, SPRAS, XCPDK, EMPFG, FITYP, STCDT, STKZN, STCD3, STCD4, BKREF, J_1KFREPRE, J_1KFTBUS, J_1KFTIND, ANRED, UZAWE, FDLEV, FDTAG, ZBFIX, FRGKZ, ERFNAM, FILKD, LOTKZ, PREPAY_STATUS, PREPAY_AWKEY, ASSIGN_STATUS, ASSIGN_NEXT_DATE, ASSIGN_END_DATE, COPY_BY_BELNR, COPY_BY_YEAR, COPY_TO_BELNR, COPY_TO_YEAR, COPY_USER, KURSX, WWERT, XREF3 | GST_PART, PLC_SUP | 0 |
| RSEG | 0 | 0 |  | HSN_SAC | 0 |
| VBAK | 118 | 7 | TAS, BETC, MOD_ALLOW, CANCEL_ALLOW, PAY_METHOD, BPN, REP_FREQ | STAGE | 0 |
| VBAP | 113 | 12 | CPD_UPDAT, BUDGET_PD, CMETH, TAS, BETC, MOD_ALLOW, CANCEL_ALLOW, PAY_METHOD, BPN, REP_FREQ, ARSNUM, ARSPOS | ANZSN | 0 |
| VBEP | 0 | 0 |  |  | 0 |
| VBUK | 3 | 0 |  |  | 0 |
| VBUP | 11 | 0 |  |  | 0 |
| VBFA | 0 | 0 |  |  | 0 |
| LIKP | 31 | 1 | **PODKZ**;  | VGANZ | 0 |
| LIPS | 93 | 1 | CMETH | ANZSN | 0 |
| VBRK | 27 | 0 |  |  | 0 |
| VBRP | 111 | 3 | BUDGET_PD, CMETH, YYCALLID |  | 0 |
| KONV | 22 | 0 |  |  | 0 |
| MARA | 16 | 8 | ADSPC_SPC, COBJID, COTYPE, ZFDB_NDC, ZSMX_CMATN, ZSMX_FMLKZ, ZSMX_KNSKZ, ZSMX_VRTKZ | STFAK | 0 |
| MARC | 11 | 2 | **FDICH, COEFF**;  |  | 0 |
| MARD | 0 | 0 |  |  | 0 |
| MBEW | 15 | 2 | **CON_FIN_***; CON_FIN_VALLEVEL, CON_FIN_VALPROC |  | 0 |
| LFA1 | 46 | 34 | **STCD5, QSSYSDAT**; PODKZB, FISKU, STENR, CARRIER_CONF, MIN_COMP, TERM_LI, CRC_NUM, RG, EXP, UF, RGDATE, RIC, RNE, RNEDATE, CNAE, LEGALNAT, CRTN, ICMSTAXPAY, INDTYP, TDT, COMSIZE, DECREGPC, ALC, PMT_OFFICE, ENTY_CD, RES_CNTRY, RES_REGION, CCODE, TRANSPORT_CHAIN, STAGING_TIME, SCHEDULING_TYPE, SUBMI_RELEVANT |  | 0 |
| LFB1 | 10 | 9 | INTERCOCD, CHECK_FLAG, OVRD_RCPMT, MIN_PAY, PAY_FRQ_CD, RECOUP_PC, ALLOT_MTH_CD, ESCH_CD, ESCHEAT_DT |  | 0 |
| KNA1 | 13 | 5 | FEE_SCHEDULE, DUNS, DUNS4, RES_CNTRY, CCODE |  | 0 |
| KNB1 | 1 | 1 | INTERCOCD |  | 0 |
| KNVV | 20 | 0 |  |  | 0 |
| AUFK | 26 | 13 | **VAPLZ, WAWRK (main work centre), FUNC_AREA, ANFAUFNR**; CSTG_VRNT, COSTESTNR, VERAA_USER, DUMMY_CI_AUFK, CPD_UPDAT, FERC_IND, CLAIM_CONTROL, UPDATE_NEEDED, UPDATE_CONTROL |  | 0 |
| AFKO | 14 | 12 | **SPLSTAT, COSTUPD, MAX_GAMNG**; MES_ROUTINGID, ADPSP, CFB_MAXLZ, CFB_LZEIH, CFB_ADTDAYS, CFB_DATOFM, CFB_BBDPI, BMEINS, BMENGE |  | 0 |
| AFPO | 5 | 1 | KUNNR2 | ANZSN | 0 |
| RESB | 5 | 2 | WTY_IND, R_PART_INDICATOR | SC_ITM_NO | 0 |
| COEP | 4 | 0 |  |  | 0 |
| COBK | 0 | 0 |  |  | 0 |
| ANLA | 0 | 0 |  |  | 0 |
| ANEP | 0 | 0 |  |  | 0 |
| JEST | 0 | 0 |  |  | 0 |

To add them, put them into `dictionary/supplement.json` with type and length from leanx.eu. The first to fill: BKPF-XREVERSAL on both documents of a reversal, BKPF-LDGRP (blank in the classic ledger), RBKP-BUPLA and SGTXT, AUFK-VAPLZ and WAWRK on maintenance orders.

## Sampled documents

I looked at purchase order, receipt, issue, invoice, vendor and customer payment, sales order, delivery, billing document, production order with components, confirmation, settlement and asset, and measured each field over all rows.

- **Always filled in reality, always empty here:** the rows "Always empty" above.
- **Empty here, and normal:** business area, segment and functional area (not used), split valuation (BWTAR), foreign trade fields, VBAK and VBAP-OBJNR (only with a status profile, [SAP Community](https://archive.sap.com/discussions/thread/859138)), RBKP-REPART (blank = checked online, [element REPART](https://www.sapdatasheet.org/abap/dtel/repart.html)), VBRK-BELNR, second local currency, classification.
- **Too uniform, not wrong:** no material has volume, EAN or drawing number (MARA-VOLUM, EAN11, ZEINR). No vendor or customer has an industry, fax or change of the central data (BRSCH, TELFX). No component has a storage bin or supply area. In twelve years some of these would be filled.
- **Not judged:** DD08L-FRKART (KEY, REF) and DD25L-AGGTYPE C are not on the domain pages, but I think they exist. T163-MATNO and KNTZU '.' may be how the page shows a blank.
