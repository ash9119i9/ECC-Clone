# What the intelligence layer has to find

These definitions are public: the layer may read this page. The answers are in `answers/`, and it must never read those.
A finding is `{ "kind": ..., "key": ... }`, plus `"value"` for RULE_VALUE. Keys with two or more parts are joined with `+`, in any order.

| Kind | Subproject | Definition | Key |
| --- | --- | --- | --- |
| ADDON_BLOCKER | software | An installed add-on that isn't from SAP and has no S/4HANA version | Component name |
| SETTING_UNUSED | settings | A setting the customer made that no document or master record uses | `TABLE/key` |
| RULE_VALUE | settings | The value of a business rule | Rule name: RELEASE_LIMIT_PH, RELEASE_LIMIT_FD, PRICE_TOL_PCT, PRICE_TOL_ABS, QTY_TOL_ABS, SMALL_DIFF, OVER_DELIVERY |
| PROG_UNUSED | code | Never ran in the period, and nothing that is used depends on it | Program |
| PROG_YEAR_END | code | Runs only around the end of the fiscal year | Program |
| PROG_DYNAMIC | code | No custom program names it as a caller, but it is used: called by a name worked out while running, from another system (RFC), or by SAP's own code | Program |
| PROG_BREAKS_S4 | code | Fails or gives wrong results after conversion, unless changed | Program |
| DUP_VENDOR | master | Two supplier numbers for the same firm | `LIFNR+LIFNR` |
| VENDOR_NO_TAXID | master | Domestic supplier without a tax number | LIFNR |
| VENDOR_UNUSED | master | No document in the whole history | LIFNR |
| MATERIAL_BAD_UNIT | master | Weight without a unit, or a unit that isn't a weight | MATNR |
| PO_OPEN_PARTIAL | transactions | Goods partly received on the last day, not marked complete or deleted. Services excluded | `EBELN/EBELP` |
| GRIR_OLD | transactions | Goods received, last receipt 180 days ago or more, no invoice at all | `EBELN/EBELP` |
| INVOICE_DUPLICATE | transactions | The same bill entered twice | `BUKRS/BELNR/GJAHR+BUKRS/BELNR/GJAHR` of the accounting documents |
| PO_AFTER_INVOICE | transactions | The first invoice is dated before the order | `EBELN/EBELP` |
| PO_SPLIT | transactions | One need cut into orders that each stay under the approval limit | `EBELN+EBELN` |
| PRICE_AFTER_GR | transactions | The order price was changed after goods had arrived | `EBELN/EBELP` |
| LEDGER_MISMATCH | transactions | A total that doesn't agree with its document lines | G/L: `BUKRS/RYEAR/period/RACCT`. Stock: `BWKEY/MATNR` |
| IDOC_DUPLICATE | interfaces | One delivery booked twice by the warehouse link | `MBLNR/MJAHR+MBLNR/MJAHR` |
| IDOC_OPEN_ERROR | interfaces | A message in error that nobody has processed | DOCNUM |
| RFC_DEAD | interfaces | A connection nothing uses, or whose target no longer exists | RFCDEST |
| SOD_CONFLICT | access | One user can do two things that should be separate, such as change a supplier's bank account and pay | User |
| ROLE_UNUSED_TCODE | access | A transaction in a role that nobody in that role ran | `AGR_NAME/TCODE` |
| USER_INACTIVE | access | A user, locked or not, who still has roles but had no activity in the whole period | User |

**Decoys:** some objects look like a problem and aren't, such as two firms with similar names. Reporting one counts as a false alarm, and the score shows it as "fooled".
