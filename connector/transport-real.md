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
- return raw bytes such as `TASKTYPE` as two hexadecimal characters.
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
| `S_RFC` | ACTVT 16, RFC_TYPE `FUNC`, RFC_NAME: `RFC_PING`, `RFC_SYSTEM_INFO`, `RFC_GET_FUNCTION_INTERFACE`, `RFC_READ_TABLE`, `DDIF_FIELDINFO_GET`, `EM_GET_NUMBER_OF_ENTRIES`, `RPY_PROGRAM_READ`, `RPY_FUNCTIONMODULE_READ_NEW`, `RFC_READ_TEXT`, `SWNC_COLLECTOR_GET_DIRECTORY`, `SWNC_COLLECTOR_GET_AGGREGATES`, `BAPI_PO_GETDETAIL`, `BAPI_COMPANYCODE_GETLIST` |
| `S_RFC`, if the release only checks groups | RFC_TYPE `FUGR`: `SRFC`, `RFC1`, `SDTX`, `SDIFRUNTIME`, `S1EM`, `SIFP`, `CADR`, `SCSM_COLLECTOR`, `MEWP`, `0002`. Groups hold more functions than we need |
| `S_TABU_NAM` | ACTVT 03, TABLE: exactly the names in `auth.js`, **except USR02** |
| `S_DEVELOP` | ACTVT 03, OBJTYPE `PROG` and `FUGR`, for the customer's packages. Add `CLAS` for classes. To be checked for `RPY_PROGRAM_READ` and `RPY_FUNCTIONMODULE_READ_NEW`. Leave SAP's packages out: we don't need SAP's code and must not copy it |
| `S_TOOLS_EX` | AUTH `S_TOOLS_EX_A`, to see other users in the workload data. To be checked |
| `M_BEST_BSA`, `M_BEST_EKG`, `M_BEST_EKO`, `M_BEST_WRK` | ACTVT 03, for `BAPI_PO_GETDETAIL` |

- **USR02:** table permission would also open the password hashes. Ask for a view with only user, type, validity, lock and last logon, and read that view instead.
- **Not in the role:** `S_TABU_DIS` for whole groups, `S_TABU_CLI`, `*` in any field, any change activity.
- Some systems also check a list of allowed tables inside `RFC_READ_TABLE` (SAP Note 2246160). Our tables must be on it.

## Licence and support: settle this first

- **Check the customer's contract** before reading anything. Some contracts don't allow taking data out through third-party tools, or count it as indirect use. This is a question for the customer's SAP contract owner, not for us.
- `RFC_READ_TABLE` is not released for customers, so SAP doesn't support this use. [SAP Community posts](https://community.sap.com/t5/application-development-and-automation-discussions/regarding-remote-function-module-rfc-read-table/m-p/2915198) say so, and Note 382318 is usually given as the source. We couldn't open the note: read it with the customer's login.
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
| Speed and load | Extract EKPO first, then BSEG outside working hours, one call at a time |
