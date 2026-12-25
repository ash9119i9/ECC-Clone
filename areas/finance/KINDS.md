# Deeper finance: what is hidden here

Same form as `truth/KINDS.md`. "On the last day" is the day of the system copy. Reference means BKPF-XBLNR. Clearing accounts between companies are the accounts in T001U.

| Kind | Subproject | Definition | Key |
| --- | --- | --- | --- |
| INTERCO_DIFFERENCE | transactions | On the clearing accounts between companies, the open items with one reference don't cancel out in document currency, and the last of them was posted 45 days ago or more. Either the other company never booked it, or booked another amount | Reference |
| DOWNPAYMENT_OPEN | transactions | A down payment (special G/L indicator A) to a vendor or from a customer that is still open 180 days or more after posting | `BUKRS/BELNR/GJAHR/BUZEI` |
| BANK_ITEM_OLD | transactions | An item on the clearing account for unidentified bank items (113109) or for transfers (113105) that is still open 60 days or more after posting | `BUKRS/BELNR/GJAHR/BUZEI` |
| PARKED_OLD | transactions | A parked document with a posting date 60 days ago or more that nobody has posted | `BUKRS/BELNR/GJAHR` |
| RECURRING_AFTER_END | transactions | A recurring entry that was still posted in a month after the end of the contract named in its own text | `BUKRS/BELNR/GJAHR` of the template (BKDF) |
| CUST_INVOICE_DUPLICATE | transactions | Company 3000 billed one service twice: same customer, amount and service named in the item text (a changed order number behind it doesn't count), neither invoice reversed | `BUKRS/BELNR/GJAHR+BUKRS/BELNR/GJAHR` |
| SUNDAY_POSTING | transactions | A document entered in finance itself (AWTYP BKPF) on a Sunday by a dialog user, not by a background job. The entry date counts, not the posting date | `BUKRS/BELNR/GJAHR` |
| POSTING_BACKDATED | transactions | A document entered in finance itself by a dialog user more than 45 days after the end of the month it was posted to. Special periods 13 to 16 don't count | `BUKRS/BELNR/GJAHR` |
| BANK_DETAIL_SWAP | transactions | A vendor's bank account was replaced, a payment run paid to the new one, and the old one came back within 30 days | LIFNR |
| FX_VALUATION_MISSING | transactions | A month end without foreign currency valuation (documents of transaction FBB1), although open vendor or customer items in foreign currency had a different value on that day | `BUKRS/YYYYMM` |
| CHEQUE_NOT_CASHED | transactions | A cheque written 180 days ago or more that is neither cashed nor void | `ZBUKR/HBKID/HKTID/CHECT` |
| GSTIN_OTHER_STATE | transactions | The first two digits of a domestic vendor's GST number (LFA1-STCD3) name another state than the address (LFA1-REGIO), and there are taxed bills of this vendor since July 2017 that are not reversed | LIFNR |
| GST_WRONG_TAX | transactions | A vendor bill, not reversed, posted since July 2017, where number and address agree on the state, but the tax doesn't fit: CGST and SGST although the vendor's state isn't the place of supply (BSEG-PLC_SUP), or IGST although it is. Bills for import duty are always IGST and don't count | `BUKRS/BELNR/GJAHR` |
| HSN_MISSING | transactions | A material was billed (VBRP), but has no HSN code in the plant it was billed from (MARC-STEUC) | MATNR |
| DUMMY_PROFIT_CENTRE | transactions | New general ledger only: document lines with this material stand on the dummy profit centre (TKA01-DPRCT), because the material has none in its plant (MARC-PRCTR) | MATNR |
| SPLIT_TYPE_UNCLASSIFIED | transactions | New general ledger only: a document type is assigned to business transaction 0000 (T8G12), so nothing is split. More than two documents of this type with a customer or vendor line lie on the central profit centre as a whole | BLART |
| RCM_FOREIGN_MISSED | transactions | Vendor bill (KR or RE) of an Indian company, not reversed, from a vendor abroad (LFA1-LAND1), for a service (BSEG-HSN_SAC starts with 99) that is taxed in India, posted without any tax line (BSET). Not taxed in India are places abroad: transport and handling there (9965, 9967), land and buildings (9972), fairs (998596) | `BUKRS/BELNR/GJAHR` |
| RCM_DOMESTIC_MISSED | transactions | Vendor bill of an Indian company, not reversed, from a vendor in India for goods transport (HSN_SAC 9965) or a lawyer (99821), posted without any tax line, although other bills of the same vendor were posted with tax owed by us (BSET-KTOSL JRC, JRS or JRI) | `BUKRS/BELNR/GJAHR` |
| RCM_CREDIT_EARLY | transactions | A document that moves input tax of the reverse charge (accounts 154013 to 154015) to the normal input tax, although the tax owed in the same bill (175013 to 175015) was still open on that day: BSEG-AUGDT of the input tax lies before BSEG-AUGDT of the tax owed, or that is not cleared at all | `BUKRS/BELNR/GJAHR` of the clearing document |

This area also adds to SOD_CONFLICT, VENDOR_UNUSED and ROLE_UNUSED_TCODE, as defined in `truth/KINDS.md`.

**Decoys:** references booked in different months but with equal amounts, recent down payments, bank items, parked documents and cheques, void cheques, recurring entries that ended in time, monthly contract invoices of the same amount, duplicates that were reversed, background jobs on Sundays, audit entries in period 13, bank details that were changed once and stayed, month ends without anything to value, vendors of other states whose number fits, IGST on import duty paid to an agent of our own state, materials without HSN code that were never billed, materials without profit centre that were never posted, unclassified document types nobody uses with customers or vendors.
