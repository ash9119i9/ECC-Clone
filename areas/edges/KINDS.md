# The hard cases: what is hidden here

Same form as `truth/KINDS.md`. What had to be covered is in `COVERAGE.md`. Some rows also hide more cases of kinds that other pages define: `DUP_VENDOR`, `CUSTOMER_DUP`, `SETTING_UNUSED` and `ROLE_UNUSED_TCODE`.

Two things to know when reading the tables:

- **Materials with split valuation** have several rows in MBEW: one with a blank BWTAR that is the sum, and one for each valuation type. Adding up all rows counts their stock twice.
- **Yen and dinar** stand in the tables with two decimals like every amount. TCURX says where the point really belongs.

## 01 Interfaces

| Kind | Subproject | Definition | Key |
| --- | --- | --- | --- |
| MESSAGE_SENT_TWICE | interfaces | A partner sent the same thing twice (inbound messages with the same SNDPRN, MESTYP and reference EDIDC-REFMES), and both were booked (status 53). So there are two documents for one event | DOCNUM of the second one |
| MESSAGE_OVERTAKEN | interfaces | Of two messages about the same record the older one got through after the newer one. Inbound master data: both booked, and the one with the lower EDIDC-SERIAL (same ARCKEY) has the later status 53. Outbound: the ORDERS message of a purchase order was passed on (first status 03) after its ORDCHG | DOCNUM of the older one |
| IDOC_HALF_DONE | interfaces | A message whose last status is 52: only a part of it was booked | DOCNUM |
| IDOC_STUCK | interfaces | Messages of one type and partner that wait at status 30 (outbound) or 64 (inbound), the oldest from before the last day | `MESTYP/PARTNER/STATUS` |
| QUEUE_STOPPED | interfaces | An inbound queue (TRFCQIN) that has a failed or stopped entry, so all later calls wait | QNAME |
| PARTNER_DOWN | interfaces | At one port (EDIDC-RCVPOR) three or more messages in a row failed at the first try (status 02), on two or more days | `RCVPOR/CREDAT` of the first one |

## 02 Printed forms

| Kind | Subproject | Definition | Key |
| --- | --- | --- | --- |
| FORM_OLD_IN_USE | settings | A setting names a form although a newer version of it is there and active, and something was printed with the setting since the newer one was made. Newer version: same name with `_V` and a number at the end. Active: STXFCONT has content (Smart Form), FPCONTEXT-STATE is A (Adobe form), or the definition is there (SAPscript, STXH FORM with TDID DEF). Settings: TNAPR (form SFORM, or else FONAM, last print NAST-DATVR) and T042E-ZFORN (last print PAYR-PRIDT). Made: TADIR-CREATED_ON | `TNAPR/KAPPL/KSCHL/NACHA` or `T042E/ZBUKR/ZLSCH` |
| OUTPUT_LANGUAGE_WRONG | settings | Papers of an output type (NAST of applications EF, V1, V2, V3, processed) came out in another language (NAST-SPRAS) than the partner had in the master data on that day (KNA1-SPRAS or LFA1-SPRAS, with the change documents) | `KAPPL/KSCHL/PARNR` |
| ORIGINAL_PRINTED_TWICE | transactions | The same document was printed two times or more with the same output type for the same partner (NAST with VSTAT 1, NACHA 1, applications EF, V1, V2, V3, without change messages and without reminders, type MAHN) and at least two of them are not marked as a repetition (NAST-REPET) | `KAPPL/KSCHL/OBJKY` |
| CHEQUE_PRINTED_TWICE | transactions | A payment document has two or more cheques in the cheque register (PAYR) that are not void (VOIDR 00) | `ZBUKR/VBLNR/GJAHR` |

## 03 Company structure

| Kind | Subproject | Definition | Key |
| --- | --- | --- | --- |
| BOUGHT_TERMS_DIFFERENT | master | Supplier that a company other than 1000 took over with its number from an old system (LFB1-ALTKN filled) and that company 1000 uses as well, where the terms of payment (LFB1-ZTERM) of the two mean a different last number of days (T052-ZTAG1 to ZTAG3). Two keys with the same number of days do not count | `LIFNR/BUKRS` of the company that took it over |
| TAKEN_OVER_ITEM_PAID | transactions | Open supplier invoice from a take-over of balances (BSIK, document type UE, credit), where a payment of exactly the same amount (debit) is open for the same supplier and company | `BUKRS/BELNR/GJAHR` of the invoice |
| SOLD_COMPANY_ITEM | transactions | Open item of a supplier or customer (BSIK, BSID) in a company that is closed: both posting periods of its variant for all accounts (T001B, MKOAR +) end before the current period | `BUKRS/BELNR/GJAHR` |
| SOLD_COMPANY_ACCESS | access | User, neither locked nor expired, with a role that is valid today and names a closed company (as in SOLD_COMPANY_ITEM) in F_BKPF_BUK with activity 01 or 02 | BNAME |
| SOLD_COMPANY_PARTNER | transactions | Invoice (DR, KR) of another company whose supplier or customer line carries a closed company as trading partner (BSEG-VBUND is its T001-RCOMP), posted after the last period that was open there | `BUKRS/BELNR/GJAHR` |
| PLANT_MOVED_PO | transactions | Purchase order line, neither deleted nor completed (EKPO-LOEKZ, ELIKZ) and not fully received, whose order belongs to another company (EKKO-BUKRS) than the plant does today (T001K-BUKRS) | `EBELN/EBELP` |
| PLANT_MOVED_COST_CENTRE | master | Cost centre that is valid today and names a plant (CSKS-WERKS) which belongs to another company (T001K-BUKRS) than the cost centre itself (CSKS-BUKRS) | `KOKRS/KOSTL` |
| LOCKED_PROFIT_CENTRE_USED | master | Cost centre that is valid today and not locked, assigned to a profit centre that is locked (CEPC-LOCK_IND) | `KOKRS/KOSTL` |
| CLOSED_COST_CENTRE_USED | transactions | Purchase order line, neither deleted nor completed (EKPO-LOEKZ, ELIKZ), assigned to a cost centre (EKKN-KOSTL) that is locked (CSKS-BKZKP) or has ended (last DATBI before today) | `EBELN/EBELP` |

## 04 Module settings

| Kind | Subproject | Definition | Key |
| --- | --- | --- | --- |
| SETTING_CONFLICT | settings | Two settings that should agree and don't. Four pairs count: (1) TVST-FABKL and the T001W-FABKL of the plant the shipping point belongs to (TVSWZ); (2) the days in the English text of an own term of payment (T052U-TEXT1, the number before the last "days") and the last day limit in T052 (ZTAG3, else ZTAG2, else ZTAG1); (3) a bank in the ranking of the payment program (T042A) that has no account for this payment method and currency (T042I); (4) T012K-WAERS and SKB1-WAERS of the ledger account of the same bank account | `TVST/VSTEL`, `T052/ZTERM`, `T042A/ZBUKR/ZLSCH/WAERS/RANGF` or `T012K/BUKRS/HBKID/HKTID` |
| RULE_CHANGED | settings | An own term of payment (T052) that was changed in the middle of a fiscal year (DBTABLOG), so the vendor invoices (BSEG, posting key 31) of one company and fiscal year follow two different conditions (ZBD1T, ZBD1P, ZBD2T), one before and one after the change | `T052/ZTERM` |

## 05 Finance

| Kind | Subproject | Definition | Key |
| --- | --- | --- | --- |
| AMOUNT_DECIMALS_WRONG | transactions | Supplier invoice (document type KR), not reversed, in a currency of table TCURX, whose amount (BSEG-WRBTR) is exactly 100 times (no decimals, JPY) or 10 times (three decimals, KWD) as large or as small as at least three other invoices of the same supplier on the same account, and rarer than those | `BUKRS/BELNR/GJAHR` |
| TAX_ROUNDED | transactions | Supplier invoice entered with FB60 in local currency, not reversed, whose tax (sum of BSET-HWSTE) is more than 0.02 and at most 1.00 away from base times rate (BSET-HWBAS, KBETR) | `BUKRS/BELNR/GJAHR` |
| RATE_OLD_USED | transactions | Invoice (KR, DR), not reversed, in a currency with daily rates to INR (more than 200 rows of type M in TCURR), posted on a Monday to Friday for which TCURR has no row, where BKPF-KURSF is the rate of the last day before. A rate typed in by hand does not count | `BUKRS/BELNR/GJAHR` |
| PERIOD_STILL_OPEN | settings | Account type in a posting period variant (T001B, variant used by a company in T001-OPVAR) whose first interval reaches the current period and begins more than two periods before it | `variant/MKOAR` |
| CLOSED_YEAR_POSTING | transactions | Accounting document (BKPF-AWTYP BKPF) in period 12 of a fiscal year that was entered (CPUDT, CPUTM) later than the last document in the periods 13 to 16 of the same company and year | `BUKRS/BELNR/GJAHR` |
| TAX_RATE_WRONG_DAY | transactions | Supplier invoice (KR), not reversed, with a tax code that has more than one validity period in KONH, where the rate in BSET-KBETR is not the one that was valid on the date of the bill (BKPF-BLDAT) | `BUKRS/BELNR/GJAHR` |

## 06 Stock and buying

| Kind | Subproject | Definition | Key |
| --- | --- | --- | --- |
| ISSUE_BEFORE_RECEIPT | transactions | Goods were taken before their receipt was booked. For a material that may go below zero (MARC-XMCNG), the unrestricted stock of a storage location, added up from MSEG by posting date, is below zero at the end of a day and is back at zero or above within 30 days | `MATNR/WERKS/LGORT/day` the stock went below zero |
| STOCK_NEGATIVE_OLD | transactions | The same stock stayed below zero for more than 30 days, or is still below zero at the end after more than 30 days | `MATNR/WERKS/LGORT/day` the stock went below zero |
| UNIT_CHANGED_LATER | master | The base unit of a material was changed (change document for MARA-MEINS) although goods movements in another unit (MSEG-MEINS) exist | MATNR |
| VENDOR_RETURN_NO_CREDIT | transactions | Goods went back to the vendor (movement 122) on or after the day the invoice of the order item was paid (BSAK-AUGDT), and today more is invoiced than received for the item (EKBE), so neither a credit memo nor new goods came | `EBELN/EBELP` |
| QUOTA_IGNORED | transactions | Order item for a material with quota usage (MARC-USEQU) whose delivery date (EKET-EINDT) lies in a valid quota arrangement (EQUK), but the vendor is not in it (EQUP). Deleted items don't count | `EBELN/EBELP` |
| QUOTA_ENDED | master | The last quota arrangement of a material with quota usage has ended (EQUK-BDATU), and later deliveries were ordered | `MATNR/WERKS` |
| VALTYPE_WRONG | transactions | Order item with valuation type DOMESTIC from a vendor abroad, or with IMPORTED from a vendor in India (EKPO-BWTAR, LFA1-LAND1). Deleted items don't count | `EBELN/EBELP` |

## 07 Sales

| Kind | Subproject | Definition | Key |
| --- | --- | --- | --- |
| ORDER_CHANGED_AFTER_GI | transactions | Quantity (VBAP-KWMENG) or price (VBAP-NETPR) of a sales order item was changed later than the first goods issue for this item that is still valid. The change document (CDHDR-UDATE, UTIME) is compared with the entry of the material document (MKPF-CPUDT, CPUTM). Other fields do not count | `VBELN/POSNR` of the order |
| BILL_CANCELLED_PAID | transactions | Invoice that was cancelled by a billing document (VBRK-SFAKN) although the customer had paid it before, where this payment is still an open item of the customer and names the cancelled invoice (BSID-ZUONR or REBZG) | VBELN of the cancelled invoice |
| PACKAGING_NOT_RETURNED | transactions | Returnable packaging at a customer (MSKU, special stock V) with a quantity above zero and no movement for 180 days or more | `MATNR/WERKS/KUNNR` |

## 08 Master data

| Kind | Subproject | Definition | Key |
| --- | --- | --- | --- |
| NAME_BROKEN | master | Name of a vendor or customer (NAME1 in LFA1 or KNA1, or ADRC-NAME1 of its address without NATION) whose letters were lost in an exchange of data: UTF-8 read as single bytes (`Ã¼`, `à¤`), or `#` and `?` where letters were. Correct umlauts and correct Devanagari do not count | `LFA1/LIFNR` or `KNA1/KUNNR` |
| NAME_CUT | master | NAME1 in LFA1 or KNA1 is only the beginning of ADRC-NAME1 of the same address (NATION empty), although the field with 35 places had room for more. A name that fills the 35 places does not count, and a broken name (NAME_BROKEN) counts only there | `LFA1/LIFNR` or `KNA1/KUNNR` |
| NUMBER_REUSED | master | The number was given to something else. Vendor or customer: name (NAME1) and tax number (STCD3, places 3 to 12) were changed in the same change document. Material: text (MAKTX) and material group (MATKL) were changed in the same change document, and the two texts have no word in common | `LFA1/LIFNR`, `KNA1/KUNNR` or `MARA/MATNR` |
| DELETED_IN_USE | master | Record with a deletion flag for all areas (LFA1-LOEVM, KNA1-LOEVM, MARA-LVORM) that is still in use. Vendor or customer: an open item, or an accounting document entered on a later day than the flag. Material: stock (MARD-LABST), or a goods movement entered on a later day than the flag | `LFA1/LIFNR`, `KNA1/KUNNR` or `MARA/MATNR` |

## 09 Production, projects, maintenance

| Kind | Subproject | Definition | Key |
| --- | --- | --- | --- |
| BOM_CHANGED_MID_ORDER | transactions | A part was taken out of the BOM (deletion entry STAS-LKENZ, date DATUV) after the release (AFKO-FTRMI) and not after the last receipt (AFKO-GETRI) of a production order that had taken exactly this BOM item (RESB-STLNR and STLKN, ENMNG above zero) | AUFNR |
| ORDER_CLOSED_EARLY | transactions | Production order technically completed since the start of the data (AUFK-IDAT2) although more good pieces were confirmed at its last operation (AFRU-LMNGA, not cancelled) than received (AFPO-WEMNG). Confirmations of the same day with the same quantities and times count once | AUFNR |
| WORK_BOOKED_TWICE | transactions | For the same operation of a maintenance order or network, the same person and the same day of work there is one confirmation from the time sheet (AFRU-CATSBELNR) and another one that was typed in | `AUFNR/PERNR/day` |
| ACTIVITY_CONFIRMED_TWICE | transactions | Two or more typed confirmations (AFRU without CATSBELNR, not cancelled) of the same operation of a maintenance order or network, with the same person, day of work (ISDD) and hours (ISMNW) | `RUECK/PERNR/day` |

## 10 People and pay

| Kind | Subproject | Definition | Key |
| --- | --- | --- | --- |
| REHIRED_LOAN_OPEN | transactions | An employee left (PA0000-STAT2 0) and works again under another personnel number (same name and date of birth in PA0002). A loan of the old number (PA0045) has a rest: DARBT less one instalment TILBT for each month from TILBG to the last month of work, less the loan payments of type 0250 (PA0078, taken from the last pay). The new number has no loan with the same EXTDL | `PERNR/EXTDL` of the old number |
| REHIRED_OLD_USER | access | An employee left and works again under another personnel number with a SAP user (PA0105 subtype 0001) of its own. The user of the old number is another one and can still log on today (USR02-UFLAG 0, GLTGB not over) | Old user |
| PAY_CORRECTION_NOT_POSTED | transactions | Results of past months or of a correction run (HRPY_RGDIR, FPPER differs from INPER), calculated more than 10 days before the end, without any line in a posting run (PPOIX) | `PERNR/INPER` |
| PAY_RISE_NOT_PAID | transactions | The latest basic pay (PA0008) reaches into months whose valid results (HRPY_RGDIR, SRTZA A) are older than the entry of the rise (AEDTM), the entry is more than 45 days old, and PA0003-RRDAT still asks to calculate back | PERNR |
| TWO_JOBS_OVER_HOURS | master | Two personnel numbers of one person (same name and date of birth, or PA0031) are active today and have together more than 48 hours a week (PA0007-WOSTD) | `PERNR+PERNR` |

## 11 Own programs

| Kind | Subproject | Definition | Key |
| --- | --- | --- | --- |
| PROG_HARDCODED | code | An own report that ran in the period and whose code tests (IF, ELSEIF, CHECK, CASE, WHERE) the user name (SY-UNAME) or a fiscal year (GJAHR, RYEAR, MJAHR, also as a selection field) against a value written in the program. The proposal of a selection field (DEFAULT) and comments don't count. User exits belong to EXIT_LOGIC | Program |
| PROG_YEAR_END_WRONG | code | An own report in use that shows a total for a fiscal year which differs from the tables, because it leaves out the special periods 13 to 16 although there are postings in them, or because it takes the calendar year for the fiscal year | Program |
| PROG_CALLS_MISSING | code | An own program whose code calls an own function module (without DESTINATION), report or class method that is not in the system (TFDIR, TRDIR, SEOCOMPO) | Program |
| VARIANT_OLD_DATE | code | A variant used by a periodic job (TBTCO-PERIODIC, TBTCP-VARIANT) in which a date range was typed in as fixed dates, and its end is more than a year before the last day of the system. Contents: function module RS_VARIANT_CONTENTS | `PROGRAM/VARIANT` |

## 12 Access

| Kind | Subproject | Definition | Key |
| --- | --- | --- | --- |
| EMERGENCY_OPEN | access | A user of the user group FIREFIGHT that can log on today (USR02-UFLAG 0, GLTGB not over). Such users should be open for a day on request | User |
| ROLE_KEPT_AFTER_MOVE | access | An employee got another job (PA0001-STELL) in the period, more than 30 days before its end. The user (PA0105) still has a role from before the move that is valid today, and nobody else with the new job has this role. Roles that more than half of all users have don't count | `UNAME/AGR_NAME` |
| LOGIN_SHARED | access | A dialog user (USR02-USTYP A) that is logged on at three or more different computers at the same time (USR41-TERMINAL) | User |
| USED_DURING_ABSENCE | access | Accounting or material documents were entered (CPUDT) under a user on two or more days of an absence of five calendar days or more (PA2001) of its owner (PA0105) | `UNAME/BEGDA` |
| OWN_ORDER_RELEASED | access | The user who made a purchase order (EKKO-ERNAM) also released it (change document of ME29N) | EBELN |
| OWN_PARKED_POSTED | access | The same user parked and posted a vendor's bill of 100,000 or more in local currency (BKPF-PPNAM is USNAM) | `BUKRS/BELNR/GJAHR` |
| OWN_BANK_CHANGE_PAID | access | A user changed the bank account of a vendor (LFBK) and paid this vendor by hand (F-53, BKPF-TCODE FBZ2) within 30 days | `LIFNR/BELNR` |

## 13 Technical faults

| Kind | Subproject | Definition | Key |
| --- | --- | --- | --- |
| UPDATE_CANCELLED | transactions | A cancelled update (VBHDR-VBRC not 0) whose failed module is a V1 module (VBMOD-VBMODE 1), and the same user entered no document with the same transaction in the next 30 minutes. So a posting that the user believes to exist is missing | VBHDR-VBKEY |
| LOCK_LEFT | transactions | A lock entry (function module ENQUEUE_READ) that was set on an earlier day than the last day of the system | `GNAME/GARG` |
| SESSION_HALF_RUN | transactions | A batch input session of an earlier day that is still shown as being processed (APQI-QSTATE R): it broke off after TRANSCNTF of TRANSCNT transactions, the rest was never posted | APQI-QID |
| PAYMENT_NOT_SENT | transactions | A payment run that posted payments by transfer (REGUH, XVORL blank, VBLNR filled, RZAWE not C) for which no PAYEXT message names the payment document (segment E1IDKU1) | `LAUFD/LAUFI` |
| LOST_UPDATE | transactions | Two users changed the same field of the same record on one day within an hour, and VALUE_OLD of the second change (CDPOS) is the VALUE_OLD of the first one, not its VALUE_NEW | `CHANGENR/TABNAME-FNAME` of the second change |

## 14 Several systems

| Kind | Subproject | Definition | Key |
| --- | --- | --- | --- |
| SYSTEM_SETTING_DIFFERS | settings | An entry of a settings table (delivery class C or G) that is different in production and development, or stands in one of them only, and no request that is still open or waits for production contains its key (E071K). Not counted: what every system has for itself (T000, logical systems, RFC destinations, partner profiles, ports, number ranges, variables in TVARVC, posting periods, exchange rates) | `TABLE/key` with the key of production, without the client and without empty parts |
| SYSTEM_CODE_DIFFERS | code | An own program whose source in production is not the one in development, and no open or waiting request and no wrong import order explains it | Program |
| TRANSPORT_ORDER_WRONG | code | A request that was imported into production (TPALOG, step I) after a newer request with the same object, so production has the older version | The older request, which came last (TRKORR) |
| TRANSPORT_NOT_MOVED | code | A request that was released more than 30 days before the last day and imported into the test system, and still waits in the import queue of production (TMSBUFREQ) | TRKORR |

## 15 Size and age

| Kind | Subproject | Definition | Key |
| --- | --- | --- | --- |
| SLOW_READ | code | An own program that ran in the two years and reads MSEG, BSEG, COEP, CDPOS, EDID4 or EDIDS without naming the first field of the key or of an index (DD17S) with `=` or `IN` | Program |
| LOG_NOT_CLEANED | software | A log of table changes (DBTABLOG) or an object of the application log (BALHDR) with more than 100 entries older than two years, which no job deletes or archives | `DBTABLOG` or `BALHDR/OBJECT` |
| ARCHIVED_REFERENCE | transactions | An open customer or vendor item whose invoice reference (REBZG, REBZJ) is a document that is no longer in BKPF, because it was archived | BUKRS/BELNR/GJAHR/BUZEI |
| MIGRATION_LEFTOVER | master, interfaces | Something of the takeover of 2014 that was never finished: a take-over account with a balance, batch input sessions from before 2015 that never ran, a vendor whose name says that it is old while nothing blocks it (the first four by number) | `SKB1/BUKRS/SAKNR`, `APQI/GROUPID`, `LFA1/LIFNR` |
