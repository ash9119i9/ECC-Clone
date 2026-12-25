# What the intelligence layer has to find in production

Same form as `truth/KINDS.md`. These definitions are public, the answers are not. "Today" is the last day of the data. It covers every plant that makes something. Where a key is a material number, it stands alone for plant 1010 and as `WERKS/MATNR` for any other plant.
A kind that ends in `_DECOY` looks like a finding and is none. Reporting it counts as wrong.

| Kind | Subproject | Definition | Key |
| --- | --- | --- | --- |
| BOM_COMPONENT_OBSOLETE | master | An active BOM (STKO-STLST 01, assigned in MAST) has an item that is valid today, and the component has a plant status (MARC-MMSTA) or a deletion flag | `STLNR/IDNRK` |
| MATERIAL_NO_VALID_BOM | master | HALB or FERT that we make ourselves (MARC-BESKZ E), without a deletion flag and without an active BOM. A co-product (MARC-KZKUP) that the BOM of another material names needs none | MATNR |
| ROUTING_NO_TIME | master | A routing in a valid production version (MKAL) where no operation has machine or labour time | `PLNNR/PLNAL` |
| WORKCENTER_UNUSED | master | Production work centre (CRHD-VERWE 0001) that no routing and no order uses | `WERKS/ARBPL` |
| STDPRICE_OFF | master | The standard price is more than 25 % away from what the pieces really cost. Real cost: actual costs of the completed PP01 orders without the output line (895000), divided by the pieces received. At least three orders, orders in ORDER_COST_UNEXPLAINED and orders made for a sales order (AFPO-SOBKZ E) left out | MATNR |
| PRODORDER_OPEN_OLD | transactions | Released 365 days ago or more, not technically completed, not closed, no deletion flag, and the balance is not zero | AUFNR |
| COPRODUCT_SPLIT_WRONG | transactions | An order with co-products (AFPO with a second item) shares its costs out by equivalence numbers (COBRB-AQZIF of the rules to the order items) in another ratio than the apportionment structure of the leading product (MAKZ-ZIFFR) that was valid on the start date of the order (AFKO-GSTRP) | AUFNR |
| COPRODUCT_NOT_RECEIVED | transactions | Technically completed order with co-products: the leading product was received (AFPO-WEMNG of item 1), the second one never (WEMNG 0, not deleted) | AUFNR |
| CONFIRM_DUPLICATE | transactions | Two confirmations of one operation with the same day, quantities and times, and neither is cancelled | `RUECK/RMZHL+RUECK/RMZHL` |
| ORDER_COST_UNEXPLAINED | transactions | Completed PP01 order whose actual costs are more than 40 % and more than 5,000 INR away from the planned costs (value type 01, scaled to the pieces received). Example: minutes typed with one digit too many, or parts never booked | AUFNR |

The number of findings and the objects change with the seed. Some findings come from planted mistakes, others arise by themselves from two years of work. The definition decides, not the cause.
