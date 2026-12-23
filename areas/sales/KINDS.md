# Hidden problems in sales, shipping, billing and receivables

Same form as `truth/KINDS.md`. "The last day" is the day the system copy was taken. Only sales organizations and company codes 1000 and 2000 count. Document numbers and customers are written with leading zeros. Kinds that already exist in `truth/KINDS.md` keep their meaning: SETTING_UNUSED (also for sales settings, such as `T151/07`) and SOD_CONFLICT (also for entering sales orders and lifting their credit block).

| Kind | Subproject | Definition | Key |
| --- | --- | --- | --- |
| CUSTOMER_DUP | master | Two customer numbers for the same firm: the same tax number, or the same address and telephone under nearly the same name | `KUNNR+KUNNR` |
| CUSTOMER_NO_TAXID | master | Customer in India without a tax number (KNA1-STCD3). One-time customers do not count | KUNNR |
| CUSTOMER_UNUSED | master | Customer with company code data or used as a partner in sales data, without any order, delivery, invoice or accounting document | KUNNR |
| CREDIT_LIMIT_WRONG | master | Credit limit above 5,000,000 and more than five times what the credit account was invoiced, with tax, in its best twelve months in a row. Credit accounts without any invoice do not count | KUNNR |
| DELIVERED_NOT_BILLED | transactions | Delivery that is relevant for billing, goods issue 60 days ago or more, and no invoice for any item | VBELN of the delivery |
| SHIPMENT_NO_COST | transactions | Shipment with a carrier (VTTK-TDLNR) that started 60 days ago or more and has no shipment costs | TKNUM |
| DELIVERY_NO_GI | transactions | Outbound delivery created 60 days ago or more, goods issue not posted | VBELN of the delivery |
| BILLING_NOT_POSTED | transactions | Billing document dated 14 days ago or more that should be in accounting and is not. Pro forma invoices and cancelled documents do not count | VBELN of the invoice |
| CREDIT_SELF_RELEASE | transactions | Sales order whose credit block was lifted by the user who entered the order | VBELN of the order |
| PRICE_BELOW_COST | transactions | Item of a sales order in rupees, not rejected, whose price was typed in by hand and whose net value is below its cost (VBAP-WAVWR) | `VBELN/POSNR` |
| RETURN_NO_CREDIT | transactions | Return order whose goods came in 45 days ago or more, with no credit memo for any item | VBELN of the return order |
| ORDER_DEAD | transactions | Sales order that is not completely delivered, where the requested date, the last schedule line and the last delivery are all 180 days old or more | VBELN of the order |
| ORDER_DUPLICATE | transactions | Two orders of one customer with the same customer order number and the same materials and quantities, entered within 14 days, neither of them rejected completely | `VBELN+VBELN` |
| CASH_UNAPPLIED | transactions | Customer payment that has stood on account for 90 days or more without pointing to an invoice, while the customer has open invoices | `BUKRS/BELNR/GJAHR/BUZEI` |
| SALES_STOCK_LEFT | transactions | Sales order stock (MSKA, any kind of stock) of an order item that is rejected or completely delivered (VBUP-LFSTA C and goods issue posted for all its deliveries), or of a return order whose goods came in 60 days ago or more | `VBELN/POSNR` |
| SERIAL_STOCK_DELIVERED | transactions | Serial number with a stock segment (EQBS), although the last delivery that names it (SER01, highest OBKNR) is an outbound delivery with posted goods issue. Deliveries to our own plants (T001W-KUNNR) do not count | EQUNR |
| HANDLING_UNIT_OPEN | transactions | Handling unit packed 60 days ago or more (VEKP-ERDAT) whose status is neither 0050 (goods issue posted) nor 0060 (deleted) | VENUM |
| VARIANT_CONFIG_OUTDATED | master | Material variant (MARA-SATNR) whose stored configuration (MARC-CUOBJ) contains a value that is deleted in its characteristic (CAWN-LKENZ) | MATNR |
| CONFIG_VALUE_UNKNOWN | transactions | Item of a sales order made to order, not rejected and without an order BOM (KDST), whose configuration has a value for which the super BOM selects nothing where every other value of that characteristic selects a part. Example: a kind of seal that no BOM item asks for, so the production order has no seal | `VBELN/POSNR` |

**Look-alikes:** order stock that waits for its delivery, serial numbers that came back or went to our own export company, units packed in the last days or deleted with their delivery, variants whose values all exist, a missing seal that was added in an order BOM, shipments of the last days whose costs are still to come, goods that customers fetch themselves (no shipment at all), deliveries free of charge, pro forma invoices, credit blocks lifted by somebody else, hand-made prices above cost, orders with a date still to come, one customer order number used for everything, duplicate orders that were rejected in time, part payments that name their invoice.
