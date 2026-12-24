# The connector

The only way the intelligence layer reads ECC. Today a stand-in answers on this computer. Later a real ECC answers the same calls over RFC, and only the transport changes (`transport-real.md`).

```js
import { EccClient, HttpTransport } from './connector/client.js';
const ecc = new EccClient(new HttpTransport('http://127.0.0.1:4700'));
for await (const r of ecc.readTable('EKPO', { fields: ['EBELN', 'NETPR'], where: { WERKS: '1010' } })) …
await ecc.count('EKPO');  await ecc.fieldInfo('EKPO');  await ecc.unreadable('EDID4');
await ecc.readProgram('ZMM_REPORT');  await ecc.readFunction('Z_MM_GET_LAST_PRICE');  await ecc.readClass('ZCL_CA_APPL_LOG');
await ecc.readTexts([{ object: 'EKKO', name: '4500000001', id: 'F01', language: 'E' }]);  await ecc.usage();
const po = await ecc.bapi('BAPI_PO_GETDETAIL1', { PURCHASEORDER: '4500000001', ACCOUNT_ASSIGNMENT: 'X' });  // po.POHEADER, po.POITEM, po.messages
for await (const h of ecc.changes('KRED', '20261129')) …   // change documents since a day
await ecc.readIdoc(84735);  await ecc.findFunctions('BAPI_PO_*');
await ecc.odpList('0FI*');  await ecc.odpInfo('0FI_GL_4');  for await (const r of ecc.readOdp('0FI_GL_4', { mode: 'D' })) …   // only with --odp 1
```

- `where` is ABAP text (`"EBELN EQ '4500000001'"`, spaces around operators) or an object. Values need their leading zeros.
- Dates arrive as `YYYYMMDD` text, empty ones as `00000000`. Use `{ dates: 'iso' }` for `YYYY-MM-DD` and `null`.
- Numbers with more than 15 digits stay text. Floating point fields keep 10 digits, because only 16 characters arrive.
- `bapi()` throws when `RETURN` has a message of type E or A (`{ check: false }` gives the messages instead). Keys are internal here too: vendor `0000100001`, not `100001`.
- `extract.js` copies whole tables with a manifest, and also DataSources (`{ odp: '0VENDOR_ATTR' }`) and BAPIs (`{ bapi: 'BAPI_VENDOR_GETDETAIL', calls: [{ VENDORNO: '0000100001' }] }`, one row for each call).
- `check.js` tests everything on its own small database. `node connector/check.js ravi` also compares each BAPI with the tables of a finished system.

## What is real and what is not

"Standard" means a remote-enabled SAP function module. Names, parameters and the remote flag were checked on [sapdatasheet.org](https://www.sapdatasheet.org/abap/func/rfc_read_table.html), not on a live ECC.

| Call | Status | Limits kept here |
| --- | --- | --- |
| `RFC_READ_TABLE` | Standard, but not released for customers | 512 characters per row, 72 per condition line, no joins, no promised row order, stars in full number fields |
| `DDIF_FIELDINFO_GET` | Standard | Output length and byte offsets are calculated, so they can differ |
| `EM_GET_NUMBER_OF_ENTRIES` | Standard | We count the logged-on client and return -1 for a table we can't count. Check both on the real system |
| `RPY_PROGRAM_READ` | Standard | 72 characters in `SOURCE`, 255 in `SOURCE_EXTENDED`, capitals unless `WITH_LOWERCASE` is set (to be checked) |
| `RPY_FUNCTIONMODULE_READ`, `RPY_FUNCTIONMODULE_READ_NEW` | Standard | Interface and source by the name of the module. Lines have 72 characters in `SOURCE`, any length in `NEW_SOURCE` (only the new one). The interface is read from the comment block at the top of the source. Field names of the parameter tables are from memory |
| `RFC_READ_TEXT` | Standard | The long texts of `STXH`. Send the keys in `TEXT_LINES`, get the lines back. A missing text gives a row in `MESSAGES`, not an exception |
| `SWNC_COLLECTOR_GET_DIRECTORY`, `SWNC_COLLECTOR_GET_AGGREGATES` | Standard (the data of ST03N) | Months only, component TOTAL only, last 3 months by default. Response times are not simulated, so those fields are absent |
| `ENQUEUE_READ` | Standard (the data of SM12) | The locks of the moment of the build. Send `GUNAME` as a blank to see the locks of all users. `SEQG3` is a structure, `RFC_READ_TABLE` refuses it |
| `RS_VARIANT_CONTENTS` | SAP's module, but **not remote-enabled** in ECC | The saved selection of a report (`VARI-CLUSTD`). A customer has to add a small RFC module of their own that calls it. `VTYPE` and `VNAME` name dates that are worked out at the start and are not in SAP's `RSPARAMS` |
| `BAPI_PO_GETDETAIL`, `BAPI_COMPANYCODE_GETLIST` | Standard BAPIs | Main fields only. Texts, services and history totals are absent |
| 31 more BAPIs that read | Standard, all remote-enabled | See "BAPIs" |
| `BBP_RFC_READ_TABLE`, `RFC_GET_TABLE_ENTRIES`, `TABLE_ENTRIES_GET_VIA_RFC` | Standard, not released | See "Other ways to read a table" |
| `RFC_GET_STRUCTURE_DEFINITION`, `RFC_FUNCTION_SEARCH`, `RFC_GROUP_SEARCH` | Standard | The searches need a name or a pattern with `*` and find remote-enabled modules only |
| `EDI_DOCUMENT_OPEN_FOR_READ`, `EDI_SEGMENTS_GET_ALL`, `EDI_DOCUMENT_CLOSE_READ` | Standard | See "IDocs" |
| `RODPS_REPL_*` (7 functions) | Standard, but **SAP permits them to its own programs only** | Off by default. See "DataSources" |
| `RFC_PING`, `RFC_SYSTEM_INFO`, `RFC_GET_FUNCTION_INTERFACE` | Standard | The interface lists only what is built here |
| `file('CALL_MONITOR')` | **Not RFC.** A file we ask the customer's basis team for | See below |

Every function that changes data is refused, and so is `RFC_ABAP_INSTALL_AND_RUN`. These exist in SAP but **can't be called from outside**, and the stand-in says so: `IDOC_READ_COMPLETELY`, `CHANGEDOCUMENT_READ`, `CHANGEDOCUMENT_READ_HEADERS`, `CHANGEDOCUMENT_READ_POSITIONS`, `CHANGE_POINTERS_READ`, `DDIF_TABL_GET`.

Interfaces and structures of the new functions are in `interfaces.json` (54 functions, 349 structures), taken from sapdatasheet.org by `fetch_interfaces.py`. The stand-in checks what a caller sends against them, and gives back every field, empty where it has nothing to say.

**Stars.** `RFC_READ_TABLE` gives each number only as many characters as its dictionary length, without room for the point and the minus sign. A tolerance of 10.0 % in a DEC 3,1 field arrives as `*.0`. [Users report this](https://answers.sap.com/questions/368018/rfc-read-table-uses-wrong-field-length.html); newer versions may be better. The client notices the star and finds the value by asking which of the possible values the row has. That also works for keys, such as the time stamp in `SE16N_CD_KEY`.

**The other limits of `RFC_READ_TABLE`,** all kept here:

| What | What happens |
| --- | --- |
| Fields wider than 512 characters together, or no `FIELDS` for a wide table | `DATA_BUFFER_EXCEEDED` |
| A condition that is wrong, or a text that goes over two lines of `OPTIONS` | `OPTION_NOT_VALID`. A line over 72 characters fails before that, with `RFC_CONVERSION_FAILURE` |
| Unknown field, table, structure, no permission | `FIELD_NOT_VALID`, `TABLE_NOT_AVAILABLE`, `TABLE_WITHOUT_DATA`, `NOT_AUTHORIZED` |
| Negative numbers | The minus stands behind: `1234.50-` |
| Dates | `YYYYMMDD`. An empty date is `00000000`, or blank where a program stored it so |
| `DELIMITER` | Stands between the fields. A text can hold the same character, so cut by `OFFSET` and `LENGTH`, as the client does |
| Joins, sums, sorting | Not possible |

**Paging.** The module doesn't sort, so skipping rows can miss or repeat some. The client asks for whole key ranges and halves a range that is too big. If data changes during a read, it stops with an error.

**Source code.** Only the company's own code is given out. A program, include or function module of SAP is listed (`TRDIR`, `TFDIR`, `TADIR`), but reading its source gives `NOT_AUTHORIZED` with the words "is SAP's code". The text of a function module is in the include `LxxxUnn` of its group. A class has the includes `…CU`, `…CO`, `…CI` (sections) and one for each method, `…CM001` and so on: `TMDIR` says which method is which. The count goes 009, 00A, 00B.

**Long texts.** `STXL-CLUSTD` holds them packed, so a table read shows nothing. `RFC_READ_TEXT` unpacks them. Inside, SAP uses its own packing (LZH), and we use deflate.

**Can't be read this way:** `EDID4-SDATA` (the content of messages, use `readIdoc`), saved report variants (`VARI-CLUSTD`, use `RS_VARIANT_CONTENTS`), the messages of the application log (`BALDAT-CLUSTD`, only `BALHDR` with its counters), attached notes (`SOC3-CLUSTD`), scanned documents and drawings (only their links and document numbers are in the database) and other fields over 512 characters. `unreadable()` and every manifest list them.

**The company's own tables** (Z and Y) are read like SAP's. Their names and fields are in `DD02L` and `DD03L`, and the ZZ fields the company added to standard tables come with those tables. On a real system the role needs S_TABU_NAM for each of them. The masking knows personal data by SAP's field names, so name the company's own fields with `extra`, for example `{ ZMM_VENDOR_EXT: { CONTACT: 'name', MOBILE: 'phone', EMAIL: 'mail' } }`. About 11,000 more tables of SAP are listed in `DD02L` by name only. Reading them gives `NOT_AUTHORIZED`, and `DDIF_FIELDINFO_GET` gives `NOT_FOUND`, although a real system would show their fields.

**Slow reads:** here every read is fast. A real system stops a call after some minutes (rdisp/max_wprun_time) with the dump TIME_OUT, and the caller gets SYSTEM_FAILURE "Time limit exceeded". `slowReads: 300000` in `createRfc`, or `node cli.js serve ravi 4700 --slow 300000`, does the same for every `RFC_READ_TABLE` that has to go through more rows than that. That is a read without a condition on the first field of the key or of an index in `DD17S`, or with `OR`. A read with `ROWCOUNT` and no condition only counts the rows it skips and returns. It is off by default and a rough rule: it stops at once instead of after minutes, and real databases sometimes find a better way.

## BAPIs

Results are compared with the tables in `check.js`: the same rows, the same sums.

| Area | Function |
| --- | --- |
| Purchasing | `BAPI_PO_GETDETAIL1`, `BAPI_PO_GETITEMS`, `BAPI_REQUISITION_GETDETAIL` |
| Material | `BAPI_MATERIAL_GET_DETAIL`, `BAPI_MATERIAL_GETLIST`, `BAPI_MATERIAL_AVAILABILITY`, `BAPI_GOODSMVT_GETDETAIL`, `BAPI_GOODSMVT_GETITEMS` |
| Invoices, vendors, customers | `BAPI_INCOMINGINVOICE_GETDETAIL`, `BAPI_INCOMINGINVOICE_GETLIST`, `BAPI_VENDOR_GETDETAIL`, `BAPI_CREDITOR_GETDETAIL`, `BAPI_CUSTOMER_GETDETAIL2`, `BAPI_CUSTOMER_GETLIST` |
| Sales | `BAPI_SALESORDER_GETLIST`, `BAPISDORDER_GETDETAILEDLIST`, `BAPI_BILLINGDOC_GETDETAIL` |
| Finance and controlling | `BAPI_AP_ACC_GETOPENITEMS`, `BAPI_AR_ACC_GETOPENITEMS`, `BAPI_GL_ACC_GETPERIODBALANCES`, `BAPI_COSTCENTER_GETDETAIL1`, `BAPI_COSTCENTER_GETLIST1`, `BAPI_INTERNALORDER_GETDETAIL`, `BAPI_FIXEDASSET_GETDETAIL`, `BAPI_FIXEDASSET_GETLIST` |
| Production, maintenance, users | `BAPI_PRODORD_GET_DETAIL`, `BAPI_EQUI_GETDETAIL`, `BAPI_ALM_ORDER_GET_DETAIL`, `BAPI_USER_GETLIST`, `BAPI_USER_GET_DETAIL` |

- **RETURN has four shapes.** Newer BAPIs fill a table of `BAPIRET2` (`ID` and `NUMBER`), older ones one structure `BAPIRETURN` (`CODE`, such as `M3305`), some a table of it. `BAPISDORDER_GETDETAILEDLIST` has none and just leaves out orders it can't give. An empty RETURN means success. `client.bapi()` gives one form.
- **Amounts.** Fields of type DEC are external: 1,100 yen is `1100`, although the table holds `11.00`. Fields of type CURR (`BAPIORDERS`, `BAPI_ITOB`) stay as the table has them.
- **Open items** have no sign. `DB_CR_IND` says debit (S) or credit (H). A key date in the past also gives the items that were cleared later.
- **Lists leave out** what the user may not see, some with a warning. So a short list isn't always a complete one.
- **Permissions.** `createRfc(db, { rights: { M_BEST_EKO: { EKORG: ['1000'] }, S_USER_GRP: false }, functions: ['RFC_*', 'BAPI_PO_*'] })` takes rights away, by object and by function, to test a tool with a poor role. The objects are in `transport-real.md`.
- **Simpler than SAP:** `BAPI_MATERIAL_AVAILABILITY` takes free stock less open sales and order requirements up to the date. A real check follows the checking rule and also counts planned receipts. `BAPI_GL_ACC_GETPERIODBALANCES` reads the classic ledger `GLT0`. `BAPI_USER_GETLIST` can't select with `SELECTION_EXP`.
- **Always empty:** variant configuration, credit cards, extensions, export data, SEPA mandates, fleet data of equipment and the address of a one-time vendor in an invoice. More than 200,000 rows end with the dump of a full work process.
- **From memory,** so check on a real system: which message a BAPI chooses and its type, that percentages of conditions are divided by ten, that `DELIVERY_DATE` is `DD.MM.YYYY`, the texts in `DOC_STATUS`, how locks appear in `ISLOCKED`. The message texts themselves are SAP's.

## Other ways to read a table

| Function | Different from `RFC_READ_TABLE` |
| --- | --- |
| `BBP_RFC_READ_TABLE` | The same parameters. A wrong condition ends with a dump (`SYSTEM_FAILURE`) instead of `OPTION_NOT_VALID` |
| `RFC_GET_TABLE_ENTRIES` | No choice of fields and no condition, only key ranges in one piece (`GEN_KEY`, `FROM_KEY`, `TO_KEY`, here without the client). 512 characters of each row, cut without an error. `NUMBER_OF_ENTRIES` counts all rows that fit |
| `TABLE_ENTRIES_GET_VIA_RFC` | Conditions in `SEL_TAB`, 2048 characters of each row, field positions in `NAMETAB` (bytes: divide by two) |

The last two copy the row as it lies in memory. Number fields are packed bytes there that no tool can use as text; here they are `#`. How the key pieces look and what `ONLY` does is assumed.

## DataSources (BW service API and ODP)

`landscape/extractors.js` fills `ROOSOURCE`, `ROOSFIELD`, `ROOSATTR`, `ROOSGEN`, `ROOSPRMSC`, `RODELTAM`, `TMCEXACT`, `TMCEXUPD`, `BWOM2_TIMEST`, `BWOM_SETTINGS`, `RSBASIDOC` with 27 delivered DataSources and one of the company:

- Finance and controlling: `0FI_GL_4`, `0FI_AP_4`, `0FI_AR_4`, `0CO_OM_CCA_9`
- Logistics: `2LIS_02_HDR/ITM/SCL`, `2LIS_03_BX/BF/UM`, `2LIS_04_P_MATNR/P_ARBPL`, `2LIS_11_VAHDR/VAITM`, `2LIS_12_VCHDR/VCITM`, `2LIS_13_VDHDR/VDITM`
- Master data: `0MATERIAL_ATTR/TEXT`, `0MAT_PLANT_ATTR`, `0VENDOR_ATTR/TEXT`, `0CUSTOMER_ATTR/TEXT`, `0COSTCENTER_ATTR/TEXT`
- `Z_DEALER_ATTR`, the company's own. It isn't released for ODP, so a tool gets message RODPS_REPL 518 until somebody runs the program `RODPS_OS_EXPOSE`.

`ROIS`, `RODSAPPL` and `ROOSPRMSF` stay empty. A system built before this change has no DataSources at all: build it again.

**SAP restricts this interface.** SAP note 3255746 forbids the ODP functions over RFC to programs that aren't SAP's (since February 2024). Since the security patches of June 2026 a patched system also refuses them; a switch to undo this for a while (note 3731818) ends in December 2026. Note 3439624 has a tool that shows who calls them. The OData way to ODP stays permitted, and `RFC_READ_TABLE` and BAPIs aren't part of this note. We read this in what [Qlik](https://help.qlik.com) and [Matillion](https://docs.matillion.com) write about the notes, not in the notes themselves. So:

- By default each `RODPS_REPL_*` call gives `SYSTEM_FAILURE` with a text that names the note (the words are ours).
- `node cli.js serve ravi 4700 --odp 1` or `createRfc(db, { odp: true })` answers, as an unpatched system does. Test a tool with both.
- For a new integration don't plan on it.

**What a delta gives here.** The database of the stand-in doesn't move:

| Request | Result |
| --- | --- |
| Full (`F`) | All rows. The logistics sources act as if their setup tables were just filled |
| First delta (`D`) of a subscriber and process | All rows, and the pointer is set when the request is closed |
| Next delta | Nothing, because nothing changed |
| `createRfc(db, { odp: true, odpInit: '20261115' })` | The first delta stops at that day, the next one brings what was created or changed after it. This is how to test a delta |
| Repeat (`R`) | The last delta again |

- The day of a change comes from the change date of the document, the day of entry or clearing in finance, and change documents for master data. A later change shows as the new state only (change mode `U`). A real `2LIS_*` source also sends the old state with a minus (ABR), so **sums over deltas are wrong here, keys are right**.
- Not modelled: deletions, sources in the middle of posting, the safety interval of finance (`BWFISAFETY`, one day), delta queues in `qRFC`.
- `2LIS_02_SCL` gives order lines only, not receipts and invoices. `0CO_OM_CCA_9` gives the currency of the controlling area only. Fields that we couldn't trace stay empty.
- Checked on public pages: names, texts, extract structures, extractors, parameters, messages 500 to 519. **From memory:** which fields can be selected, the application components, delta types other than ABR for `2LIS_02_ITM` and AIE for `0FI_GL_4`, the values in the control tables, and how a record is packed in `ET_DATA` (here fixed widths, UTF-8, pieces of 250 bytes as hex digits, `CONTINUATION` for more).

## What changed since yesterday

How a tool finds it. "Changes" means the classes of change documents in `CDHDR` (`client.changes(class, day)`), which log only fields that are marked for it. The rows come from SAP's field texts and from memory, so test the ones you rely on. Both systems work the same way unless the last column says more.

| Table | New rows | Changed rows | Here |
| --- | --- | --- | --- |
| EKKO, EKPO | `EKKO-AEDAT` is the day of creation, not of change. `EKPO-AEDAT` moves with a change of the item | EINKBELEG | |
| EKET, EKKN | Nothing of their own | EINKBELEG. `EKET-WEMNG` changes with every receipt and is **not logged**: use EKBE | |
| EKBE | `CPUDT` | Rows are only added | |
| EBAN | `ERDAT` is the last change | BANF | |
| MKPF, MSEG | `MKPF-CPUDT`. In MSEG `CPUDT_MKPF`, if it is filled | Rows are only added | |
| RBKP, RSEG | `RBKP-CPUDT` | INCOMINGINVOICE. Release of a block isn't always logged | |
| BKPF, BSEG | `BKPF-CPUDT` | `BKPF-AEDAT` for changes by a change function, BELEG. Clearing, payment and dunning have no change document and don't move `AEDAT`: `BKPF-UPDDT`, `BSEG-AUGDT` | A system built before these dates were added has both empty: use BELEG and `BSEG-AUGDT` |
| BSIK, BSID, BSIS | `CPUDT` | **Rows vanish** when they are cleared and appear in BSAK, BSAD, BSAS with `AUGDT` | |
| VBAK, VBAP | `ERDAT` | `AEDAT`, VERKBELEG | |
| VBUK, VBUP | None | **No reliable date.** Read again with every order, delivery and invoice that moved | |
| VBFA | `ERDAT` | Rows are only added, and deleted with the document | |
| LIKP, LIPS | `ERDAT` | `LIKP-AEDAT`, LIEFERUNG | |
| VBRK, VBRP | `ERDAT` | FAKTBELEG. Transfer to accounting changes `RFBSK` | |
| COEP | `COBK-CPUDT` through the document number | Rows are only added | |
| COSP, COSS, GLT0, LFC1, KNC1 | None | **Totals without a date.** Read whole periods again | |
| MARA | `ERSDA` | `LAEDA`, MATERIAL, change pointers MATMAS | |
| MARC, MBEW | None in MARC, `LAEPR` in MBEW is the last price change | MATERIAL. Stock value and moving price change with each posting and are **not logged** | Price changes by transaction are logged |
| MARD, MCHB, MSKA | None | **No reliable date.** `LABST` changes with each movement: use MSEG, or read again | |
| LFA1, LFB1, LFM1, LFBK | `LFA1-ERDAT` | KRED, change pointers CREMAS. `UPDAT` is no change date: it is the day a change was confirmed by a second person | `UPDAT` is empty, nobody confirms |
| KNA1, KNB1, KNVV, KNBK | `KNA1-ERDAT` | DEBI, change pointers DEBMAS. `UPDAT` as for vendors | DEBMAS has 139 open pointers in "ravi", MATMAS only finished ones |
| ADRC, ADRP | ADRESSE, for addresses made in the two years by a transaction | Own class ADRESSE: `OBJECTID` is the address group in four places and the address number, such as `BP  0000020164` | ADRC only. Telephone, fax and mail rows (ADR2, ADR3, ADR6) and persons (ADRP) are not logged |
| KONV | None | **No date.** Read again with the document | |
| KONH, KONP, A017 | `KONH-ERDAT`, COND_A | COND_A: `OBJECTID` is the record number `KNUMH`, tables KONPAE (amount) and KONHAE (period). Change pointers COND_A | No change pointers for prices. Tax rates and the conditions of CO-PA are not logged. Changes of the info record itself are in INFOSATZ |
| CSKS, CEPC | `ERSDA` | KOSTL, PRCTR | |
| AUFK, AFKO, AFPO, RESB | `AUFK-ERDAT` | `AUFK-AEDAT`. Status changes in JCDS, quantities are not logged | Class ORDER for some orders only |
| JEST | `JCDS-UDATE` | JCDS, if the order type logs status changes | |
| ANLA | `ERDAT` | `AEDAT`, ANLA | A system built before this date was added has it empty: use the class ANLA |
| EDIDC | `CREDAT` | `UPDDAT` | |
| T-tables (settings) | None | `DBTABLOG`, only when table logging is switched on | |
| USR02, AGR_USERS | `ERDAT` | USH02, IDENTITY, PFCG | |

- **Change pointers** (`BDCP2`, `client.changePointers('DEBMAS')`): on when `TBDA1` says so, per message type in `TBDA2`, per field in `TBD62`. `PROCESS` is blank until the job `RBDMIDOC` has made IDocs from them. Reading them marks nothing, so a tool must remember where it stopped. A job deletes old ones (`BD22`). `BDCP` and `BDCPV` belong to older releases and are empty here.
- Deleted rows leave no trace in most tables. Archiving removes documents without any sign for the reader.
- The times are those of the application server. Read with one day of overlap and take rows by key.

## IDocs

`readIdoc(number)` opens an IDoc, takes all segments and closes it, because `EDID4-SDATA` is too long for `RFC_READ_TABLE`. The three calls must run in one RFC session. The HTTP stand-in is one session for all its callers. Segment data is one text of up to 1000 characters; `EDSAPPL` lists the fields of each segment, and transaction `WE60` explains them. **It isn't masked**, and `extract` doesn't offer it: messages about vendors and customers hold bank accounts, tax numbers and phone numbers.

## Usage data

- **Call monitor (SCMON, collected by SUSG).** Shows which code ran and what started it, without users. SCMON keeps raw data only about 7 days, so SUSG must have been switched on. SUSG has no screen for its data, but it can download a snapshot and has a remote-enabled API in package `SUSG_API_PUBLIC` ([SAP blog](https://blogs.sap.com/2019/02/27/aggregate-usage-data-in-your-production-system-with-susg-transaction/)). We haven't seen the layout of either, so **the columns here are our own**: object type and name, procedure, root type and name, counter, last used, period. A real snapshot covers one period, not months, unless basis makes one per month. `LAST_USED` is only exact to the month: it shows the month's last day.
- **Workload (ST03N).** Has users, but only for the last months. Real counts are dialog steps, not starts, so they are several times higher than here. Don't compare them with the call monitor. The 3-month default is what we were told, and customers change it.
- `callMonitorFrom` in `createRfc` sets when recording began, to practise with short history.

## Access and personal data

- The user reads only the tables listed in `auth.js`. Password hashes in USR02 are refused, also in conditions. **On a real system SAP can't refuse single fields**, because table permissions cover whole tables. There the client refuses to ask, and the customer should give a view without those fields.
- **Pay is left out.** The pay infotypes, payroll results and `ZHR_LOAN` are not on the list, and `REGUH` and `PAYR` are read without the rows of the salary run, also in the row counts. Real SAP can't hide rows in `RFC_READ_TABLE`: there the customer gives views without these rows, or leaves the tables out.
- A function outside the list gives "No RFC authorization for function module X". An unknown one gives `FU_NOT_FOUND`.
- Masking is on by default in `extract` and needs a secret key. It replaces bank accounts, tax numbers, phone and fax numbers, e-mail addresses and names of people (also the person responsible for a cost centre or profit centre), also inside change documents. Equal values stay equal: each becomes a pseudonym of 15 characters, shorter where the field is shorter. Without the key nobody can recompute the pseudonyms.
- **Not masked:** company names of vendors (needed to find duplicates, and masked if the vendor is marked as a natural person in `LFA1-STKZN`), user IDs, purchasing group names, vendor addresses in LFA1, free text such as `SGTXT` or `BKTXT`, and everything `readTexts` returns. Add fields with `mask: { key, extra: { BSEG: { SGTXT: 'name' } } }`. Decide this with the customer before any AI sees the data.
- **BAPIs and DataSources are masked in `extract` too,** with the same pseudonyms as the tables. The table field behind each field decides, or its name where we don't know the table (one-time vendors, sources of the customer). Vendor names from BAPIs and `0VENDOR_TEXT` are always masked, because these answers don't say if the vendor is a person; `0VENDOR_ATTR` does, and keeps the names of companies. A BAPI that isn't in `interfaces.json` is refused, since nobody knows what to mask.
- No password data comes from BAPIs. The stand-in leaves the hash fields of `BAPI_USER_GET_DETAIL` empty, and the client drops them whatever a system sends. No BAPI and no DataSource here reads payroll tables.
- Masking covers `extract` only. `readTable`, `bapi`, `readOdp`, `changes` and `readIdoc` give real values.
