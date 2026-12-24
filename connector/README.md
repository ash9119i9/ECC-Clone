# The connector

The only way the intelligence layer reads ECC. Today a stand-in answers on this computer. Later a real ECC answers the same calls over RFC, and only the transport changes (`transport-real.md`).

```js
import { EccClient, HttpTransport } from './connector/client.js';
const ecc = new EccClient(new HttpTransport('http://127.0.0.1:4700'));
for await (const r of ecc.readTable('EKPO', { fields: ['EBELN', 'NETPR'], where: { WERKS: '1010' } })) …
await ecc.count('EKPO');  await ecc.fieldInfo('EKPO');  await ecc.unreadable('EDID4');
await ecc.readProgram('ZMM_REPORT');  await ecc.readFunction('Z_MM_GET_LAST_PRICE');  await ecc.readClass('ZCL_CA_APPL_LOG');
await ecc.readTexts([{ object: 'EKKO', name: '4500000001', id: 'F01', language: 'E' }]);  await ecc.usage();
```

- `where` is ABAP text (`"EBELN EQ '4500000001'"`, spaces around operators) or an object. Values need their leading zeros.
- Dates arrive as `YYYYMMDD` text, empty ones as `00000000`. Use `{ dates: 'iso' }` for `YYYY-MM-DD` and `null`.
- Numbers with more than 15 digits stay text. Floating point fields keep 10 digits, because only 16 characters arrive.
- `extract.js` copies whole tables with a manifest. `check.js` tests everything on its own small database.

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
| `RFC_PING`, `RFC_SYSTEM_INFO`, `RFC_GET_FUNCTION_INTERFACE` | Standard | The interface lists only what is built here |
| `file('CALL_MONITOR')` | **Not RFC.** A file we ask the customer's basis team for | See below |

Every function that changes data is refused, and so is `RFC_ABAP_INSTALL_AND_RUN`.

**Stars.** `RFC_READ_TABLE` gives each number only as many characters as its dictionary length, without room for the point and the minus sign. A tolerance of 10.0 % in a DEC 3,1 field arrives as `*.0`. [Users report this](https://answers.sap.com/questions/368018/rfc-read-table-uses-wrong-field-length.html); newer versions may be better. The client notices the star and finds the value by asking which of the possible values the row has. That also works for keys, such as the time stamp in `SE16N_CD_KEY`.

**Paging.** The module doesn't sort, so skipping rows can miss or repeat some. The client asks for whole key ranges and halves a range that is too big. If data changes during a read, it stops with an error.

**Source code.** Only the company's own code is given out. A program, include or function module of SAP is listed (`TRDIR`, `TFDIR`, `TADIR`), but reading its source gives `NOT_AUTHORIZED` with the words "is SAP's code". The text of a function module is in the include `LxxxUnn` of its group. A class has the includes `…CU`, `…CO`, `…CI` (sections) and one for each method, `…CM001` and so on: `TMDIR` says which method is which. The count goes 009, 00A, 00B.

**Long texts.** `STXL-CLUSTD` holds them packed, so a table read shows nothing. `RFC_READ_TEXT` unpacks them. Inside, SAP uses its own packing (LZH), and we use deflate.

**Can't be read this way:** `EDID4-SDATA` (the content of messages), saved report variants (`VARI-CLUSTD`, use `RS_VARIANT_CONTENTS`), the messages of the application log (`BALDAT-CLUSTD`, only `BALHDR` with its counters), attached notes (`SOC3-CLUSTD`), scanned documents and drawings (only their links and document numbers are in the database) and other fields over 512 characters. `unreadable()` and every manifest list them.

**The company's own tables** (Z and Y) are read like SAP's. Their names and fields are in `DD02L` and `DD03L`, and the ZZ fields the company added to standard tables come with those tables. On a real system the role needs S_TABU_NAM for each of them. The masking knows personal data by SAP's field names, so name the company's own fields with `extra`, for example `{ ZMM_VENDOR_EXT: { CONTACT: 'name', MOBILE: 'phone', EMAIL: 'mail' } }`. About 11,000 more tables of SAP are listed in `DD02L` by name only. Reading them gives `NOT_AUTHORIZED`, and `DDIF_FIELDINFO_GET` gives `NOT_FOUND`, although a real system would show their fields.

**Slow reads:** here every read is fast. A real system stops a call after some minutes (rdisp/max_wprun_time) with the dump TIME_OUT, and the caller gets SYSTEM_FAILURE "Time limit exceeded". `slowReads: 300000` in `createRfc`, or `node cli.js serve ravi 4700 --slow 300000`, does the same for every `RFC_READ_TABLE` that has to go through more rows than that. That is a read without a condition on the first field of the key or of an index in `DD17S`, or with `OR`. A read with `ROWCOUNT` and no condition only counts the rows it skips and returns. It is off by default and a rough rule: it stops at once instead of after minutes, and real databases sometimes find a better way.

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
- Masking covers `extract` only. `readTable` gives real values.
