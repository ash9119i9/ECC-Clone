# Logistics: what is hidden here

Same form as `truth/KINDS.md`. "On the last day" is the day of the system copy. Quantities of a contract are compared in its own order unit. A release is a row in EKAB that isn't deleted. The first contracts are one to three years old when the two years begin. Their release orders from before December 2024 are archived, but the rows in EKAB are there and count.

| Kind | Subproject | Definition | Key |
| --- | --- | --- | --- |
| CONTRACT_EXCEEDED | transactions | More was released against a contract than agreed: the released quantity is above the target quantity of the item (quantity contract MK), or the released value above the target value of the header (value contract WK) | MK: `KONNR/KTPNR`, WK: `KONNR` |
| CONTRACT_EXPIRED | transactions | At least one release order against the contract is dated after the end of its validity (EKKO-KDATE) | `KONNR` |
| MAVERICK_PO | transactions | A standard order item (document type NB, item category 0, valued, not a return, not deleted) for a material and plant without reference to a contract, although an approved contract for that material and plant, with any supplier, was valid on the order date, had been approved before that day, and its target wasn't used up by the releases up to and including that day (today's target counts) | `EBELN/EBELP` |
| FREIGHT_DUPLICATE | transactions | The same freight was billed and booked twice: planned freight costs (FRA1, FRC1) of one receipt are invoiced by two documents, neither of them reversed. The reference on the second one may look a little different. Listed here and not under INVOICE_DUPLICATE | `BUKRS/BELNR/GJAHR+BUKRS/BELNR/GJAHR` of the accounting documents |
| CUSTOMS_NOT_INVOICED | transactions | Basic customs duty (condition JCDB) was set aside at goods receipt, the last receipt is 90 days ago or more, and customs never billed it. Receipts that were taken back completely don't count | `EBELN/EBELP` |
| UNIT_WRONG | master | An info record whose price is per kilo but reads as per tonne, or whose unit conversion is ten times too small or large. Compare it with the other sources, the material's own units (MARM) and the bills | INFNR |
| BATCH_EXPIRED | transactions | A batch with a shelf life that ended before the last day and of which there is still stock, of any kind (free, in inspection, blocked) | `MATNR/WERKS/LGORT/CHARG` |
| QI_OLD | transactions | An inspection lot for a goods receipt, 180 days old or more, without a usage decision and with quantity still to post | PRUEFLOS |
| TO_OPEN_OLD | transactions | A transfer order in the warehouse, 60 days old or more, that nobody confirmed | `LGNUM/TANUM` |
| QUANT_MISMATCH | transactions | The bins of a warehouse (all storage types together) and the storage location hold different quantities of a material | `LGNUM/MATNR` |
| TRANSIT_LOST | transactions | Goods of a stock transport order left the sending plant 60 days ago or more and haven't arrived, or not completely | `EBELN/EBELP` |
| COUNT_USER | transactions | A person who counts stock and whose differences are, nine times out of ten or more, losses. At least 10 differences. Items that were counted again count as well | User |
| STOCK_DEAD | transactions | Stock worth 25,000 or more in a plant that had no goods movement since the takeover before 1 December 2024 | `BWKEY/MATNR` |

This area also adds to ROLE_UNUSED_TCODE, as defined in `truth/KINDS.md`.

**Decoys:** contracts used to 90 % or more but not over, releases made in the last ten days of a contract, orders on days when no contract was valid or it was used up, two freight bills for two part deliveries, imports whose bill of entry is still on its way, another carton size at another supplier, batches that expire soon or are expired and empty, fresh inspection lots, transfer orders and transports of the last days, a person whose counts differ often but in both directions, stock that moved once after the takeover.
