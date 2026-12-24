# Connecting to a real ECC

The intelligence layer keeps using `EccClient`. We write one new transport with two methods:

```js
class SapTransport {
  async call(name, importing) { /* → { EXPORTING: {…}, TABLES: {…} }, or throw an Error with .key = the exception name */ }
  async file(name) { /* 'CALL_MONITOR' → rows read from the file that basis delivered */ }
}
```

## Ways to make the call

| Way | Good | Watch out |
| --- | --- | --- |
| **SAP Java Connector (JCo) behind a small local service** | SAP's own library. The service can offer the same `POST /rfc` as `server.js`, so `HttpTransport` works unchanged | Needs Java, and an SAP support login to download |
| SAP NetWeaver RFC SDK (C library) with our own thin wrapper | No Java | More work. Also needs an SAP support login |
| `node-rfc` | Fits Node directly | [Its page says](https://github.com/SAP/node-rfc) it is no longer maintained, and npm marks it as deprecated. Checked December 2026. Don't build on it |
| SAP's own extraction tools or a database export | Fast for very large tables | A different path from this connector. The contract decides if it is allowed |

Start with JCo behind a local service.

**The service must:**
- put `OPTIONS`, `FIELDS` and `IT_TABLES` in the table parameters, and return export parameters and tables apart.
- turn ABAP exceptions into `key`. Missing permission arrives as an RFC error, not as an exception: map it to `RFC_NO_AUTHORITY`.
- return raw bytes such as `TASKTYPE`, or `DATA` in the packages of ODP, as hexadecimal characters.
- keep one session for calls that belong together: the three calls that read an IDoc, and all calls from `RODPS_REPL_ODP_OPEN` to `_CLOSE`. In JCo that is `JCoContext.begin` and `end`.
- remove the fields with password data from the answer of `BAPI_USER_GET_DETAIL` before it passes the answer on. The client does it too, but then they were already on their way.
- allow only the function names below, listen only on this computer, and use an encrypted connection (SNC) to SAP.

## What the customer provides

1. A **copy** of production with real history, not production itself.
2. Host, system number and client. With a load balancer: message server, system ID and logon group. If they use SAProuter, its route.
3. A user of type "communication" or "system", locked outside our working dates.
4. A read-only role with the permissions below.
5. The call monitor file from SUSG, plus the date recording began. **Ask on day one.**
6. Written approval of the table list and the masking list. Say plainly that long texts (`RFC_READ_TEXT`) can hold names and phone numbers and aren't masked.
7. Views on `REGUH` and `PAYR` without the salary run (`PERNR` = 00000000), because the payment tables also hold the net pay of every employee. Without the views, leave both tables out.

## The role

An SAP security person should check this list. `S_TABU_NAM` came with newer basis releases and may need a support package on older ones.

| Object | Values |
| --- | --- |
| `S_RFC` | ACTVT 16, RFC_TYPE `FUNC`, RFC_NAME: `RFC_PING`, `RFC_SYSTEM_INFO`, `RFC_GET_FUNCTION_INTERFACE`, `RFC_READ_TABLE`, `DDIF_FIELDINFO_GET`, `EM_GET_NUMBER_OF_ENTRIES`, `RPY_PROGRAM_READ`, `RPY_FUNCTIONMODULE_READ_NEW`, `RFC_READ_TEXT`, `SWNC_COLLECTOR_GET_DIRECTORY`, `SWNC_COLLECTOR_GET_AGGREGATES`, `BAPI_PO_GETDETAIL`, `BAPI_COMPANYCODE_GETLIST`, and from the next table what is used |
| `S_RFC`, if the release only checks groups | RFC_TYPE `FUGR`: `SRFC`, `RFC1`, `SDTX`, `SDIFRUNTIME`, `S1EM`, `SIFP`, `CADR`, `SCSM_COLLECTOR`, `MEWP`, `0002`. Groups hold more functions than we need |
| `S_TABU_NAM` | ACTVT 03, TABLE: exactly the names in `auth.js`, **except USR02** |
| `S_DEVELOP` | ACTVT 03, OBJTYPE `PROG` and `FUGR`, for the customer's packages. Add `CLAS` for classes. To be checked for `RPY_PROGRAM_READ` and `RPY_FUNCTIONMODULE_READ_NEW`. Leave SAP's packages out: we don't need SAP's code and must not copy it |
| `S_TOOLS_EX` | AUTH `S_TOOLS_EX_A`, to see other users in the workload data. To be checked |
| `M_BEST_BSA`, `M_BEST_EKG`, `M_BEST_EKO`, `M_BEST_WRK` | ACTVT 03, for `BAPI_PO_GETDETAIL` |

### For the BAPIs, IDocs and DataSources

Give only what is really called: each BAPI checks the objects of its own module, so a role for all of them is close to a display role for the whole company. `createRfc(db, { rights, functions })` tests a tool with less.

| Function | `S_RFC` group | Objects (all with ACTVT 03) |
| --- | --- | --- |
| `BAPI_PO_GETDETAIL1`, `BAPI_PO_GETITEMS` | `2012`, `MEWP` | `M_BEST_BSA`, `M_BEST_EKG`, `M_BEST_EKO`, `M_BEST_WRK` |
| `BAPI_REQUISITION_GETDETAIL` | `MEWQ` | `M_BANF_BSA`, `M_BANF_EKG`, `M_BANF_WRK` |
| `BAPI_MATERIAL_*` | `BUS1001`, `W61V` | `M_MATE_MAR`, `M_MATE_WRK` |
| `BAPI_GOODSMVT_*` | `MB_BUS2017` | `M_MSEG_BWA`, `M_MSEG_WWA` |
| `BAPI_INCOMINGINVOICE_*` | `MRM_BAPI` | `M_RECH_BUK` |
| `BAPI_VENDOR_GETDETAIL`, `BAPI_CREDITOR_GETDETAIL` | `LC01`, `1008` | `F_LFA1_APP`, `F_LFA1_BUK` |
| `BAPI_CUSTOMER_*` | `LC01` | `F_KNA1_APP`, `F_KNA1_BUK` |
| `BAPI_SALESORDER_GETLIST`, `BAPISDORDER_GETDETAILEDLIST` | `2032` | `V_VBAK_AAT`, `V_VBAK_VKO` |
| `BAPI_BILLINGDOC_GETDETAIL` | `VBRK` | `V_VBRK_FKA`, `V_VBRK_VKO` |
| `BAPI_AP_ACC_GETOPENITEMS`, `BAPI_AR_ACC_GETOPENITEMS` | `3008`, `3007` | `F_BKPF_BUK` and the objects of the vendor or customer |
| `BAPI_GL_ACC_GETPERIODBALANCES` | `3006` | `F_BKPF_BUK`, `F_SKA1_BUK` |
| `BAPI_COSTCENTER_*`, `BAPI_INTERNALORDER_GETDETAIL` | `0012`, `2075` | `K_CSKS`, `K_ORDER` |
| `BAPI_FIXEDASSET_*` | `1022` | `A_S_ANLKL` |
| `BAPI_PRODORD_GET_DETAIL` | `2005_BAPI` | `C_AFKO_AWA` |
| `BAPI_EQUI_GETDETAIL`, `BAPI_ALM_ORDER_GET_DETAIL` | `ITOB_BAPI_EQ`, `IBAPI_ALM_ORDER` | `I_AUART`, `I_IWERK`, `I_BEGRP` |
| `BAPI_USER_GETLIST`, `BAPI_USER_GET_DETAIL` | `SU_USER` | `S_USER_GRP`. Leave these two out if you can: `BAPI_USER_GET_DETAIL` gives names, phone numbers and mail addresses |
| `BBP_RFC_READ_TABLE`, `RFC_GET_TABLE_ENTRIES`, `TABLE_ENTRIES_GET_VIA_RFC` | `BBPB`, `RFC1`, `BDCH` | `S_TABU_NAM`, or `S_TABU_DIS` with the table group of `TDDAT` where the release has no `S_TABU_NAM`. One group opens many tables |
| `EDI_DOCUMENT_OPEN_FOR_READ`, `EDI_SEGMENTS_GET_ALL`, `EDI_DOCUMENT_CLOSE_READ` | `EDI1` | To be checked, perhaps `S_IDOCMONI` |
| `RODPS_REPL_*` | `RODPS_REPL` | `S_RO_OSOA`: OLTPSOURCE with the names of the DataSources, OSOAAPCO, OSOAPART `DATA` and `DEFINITION`. **Not permitted for our programs, see below** |

The objects are the usual ones of each module, from memory. Start a trace (`STAUTHTRACE`) on the first day and compare.

- **USR02:** table permission would also open the password hashes. Ask for a view with only user, type, validity, lock and last logon, and read that view instead.
- **Not in the role:** `S_TABU_DIS` for whole groups, `S_TABU_CLI`, `*` in any field, any change activity.
- Some systems also check a list of allowed tables inside `RFC_READ_TABLE` (SAP Note 2246160). Our tables must be on it.

## Licence and support: settle this first

- **Check the customer's contract** before reading anything. Some contracts don't allow taking data out through third-party tools, or count it as indirect use. This is a question for the customer's SAP contract owner, not for us.
- `RFC_READ_TABLE` is not released for customers, so SAP doesn't support this use. [SAP Community posts](https://community.sap.com/t5/application-development-and-automation-discussions/regarding-remote-function-module-rfc-read-table/m-p/2915198) say so, and Note 382318 is usually given as the source. We couldn't open the note: read it with the customer's login.
- **DataSources through ODP: don't plan on it.** SAP note 3255746 doesn't permit the ODP functions over RFC (`RODPS_REPL_*`) to programs that aren't SAP's, and systems with the security patches of June 2026 refuse the calls. We know this from what vendors of extraction tools write, so read the note with the customer's login. The permitted ways to the same data: OData services on ODP, SAP's own tools (SLT, Data Services, Datasphere), or the tables with `RFC_READ_TABLE` and the change dates in the README. `readOdp` is here to test tools that customers already use.
- BAPIs are SAP's released interfaces and the safest way for single objects. They are slow for whole tables.
- If the customer refuses it, ask them to install a small read function of their own. Then only `#fetch` in `client.js` changes.

## First day on a real system: check what we assumed

| Assumption | Test |
| --- | --- |
| Row counts cover only our client | Compare `EM_GET_NUMBER_OF_ENTRIES` with SE16 for EKKO. If it counts all clients, `extract` will stop with a difference |
| Number fields can arrive with a star | Read `EKPO-UEBTO` for an item with 10 % |
| Floating point fields can be read | Read `AUSP-ATFLV`. Older versions are said to fail on some field types |
| Whole-number fields (INT4) arrive as text | Read `DD02L`-type tables with such a field, for example `D010INC-OBSOLETE_IN_VERSION` |
| `ENTRY_ID` holds the name in 72 characters, then T or R | Compare one month with ST03N |
| How many months ST03N keeps | `SWNC_COLLECTOR_GET_DIRECTORY` |
| Program source keeps small letters | Read one program and compare it with SE38 |
| Our user may read long texts | Call `RFC_READ_TEXT` for one order with a header text. Some systems check more than `S_RFC` |
| Method includes count 009, 00A | Read `TMDIR` of a class with more than nine methods, then its includes |
| `NEW_SOURCE` holds whole lines | Read a function module with a line over 72 characters |
| Which message a BAPI gives for an unknown key | Call each BAPI with a key that isn't there, and one with a key without leading zeros |
| Amounts of BAPIs in yen or dinar | Read one order in a currency without two decimals with `BAPI_PO_GETDETAIL1` and compare it with ME23N |
| Percentages in conditions | `POCOND` of an order with a discount of 5 % |
| `BBP_RFC_READ_TABLE` has the fields we expect | Some systems have an older or changed copy |
| An IDoc can be read | `readIdoc` with one number from WE02, also with a user that may not see IDocs |
| Change documents are switched on | Change a test vendor, then `changes('KRED', today)` |
| How `ET_DATA` is packed (only if ODP is permitted) | Compare one record with RSA3 |
| Speed and load | Extract EKPO first, then BSEG outside working hours, one call at a time |
