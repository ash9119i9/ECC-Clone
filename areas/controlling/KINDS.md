# Hidden problems in assets and controlling

Same form as `truth/KINDS.md`. "The last day" is the day the system copy was taken. An asset is active when ANLA-DEAKT is empty and it has a cost value in the newest year. Asset keys are `BUKRS/ANLN1/ANLN2` with leading zeros.

| Kind | Subproject | Definition | Key |
| --- | --- | --- | --- |
| ASSET_GONE | master | An active asset that is inventoried (ANLA-INKEN), is fully depreciated in area 01 down to its residual value, and was last seen in a stock count (ANLA-IVDAT) more than five years before the last day. An empty date does not count | `BUKRS/ANLN1/ANLN2` |
| ASSET_CC_CLOSED | master | An active asset whose present cost centre is no longer valid on the last day | `BUKRS/ANLN1/ANLN2` |
| ASSET_CC_PLANT | master | An active asset whose present plant is another one than the plant of its cost centre. Both have to be filled | `BUKRS/ANLN1/ANLN2` |
| ASSET_DUPLICATE | master | Two active assets of one company code with the same type and the same serial number | `BUKRS/ANLN1/ANLN2+BUKRS/ANLN1/ANLN2` |
| ASSET_WRONG_CLASS | master | An active asset whose description clearly belongs to another asset class, such as a laptop in furniture | `BUKRS/ANLN1/ANLN2` |
| AUC_OLD | transactions | An active asset under construction without any posting in the 365 days before the last day. An asset that was taken over counts from its first acquisition date | `BUKRS/ANLN1/ANLN2` |
| DEPR_MISSING | transactions | A month in which the depreciation run left out an asset that was already in the books and had depreciation planned. The amount came with the next run | `BUKRS/ANLN1/ANLN2/GJAHR/PERAF` |
| ORDER_OPEN_OLD | transactions | An internal order (AUFK-AUTYP 01) that was created more than 365 days before the last day, is not closed and has a balance | AUFNR |
| ORDER_OVER_BUDGET | transactions | An internal order whose costs, before settlement, are higher than its budget including supplements | AUFNR |
| CC_UNUSED | master | A cost centre that is valid on the last day, exists for more than 365 days and never had an actual cost line (COEP) | KOSTL |
| PA_COND_UNMAPPED | settings | A condition type with items in transferred billing documents that post to a revenue or deduction account (KONV-KVSL1 filled, no tax, not statistical, active), but without a value field in T258I for the operating concern. The amount is in the ledger and not in profitability analysis | KSCHL |
| PA_DOC_MISSING | transactions | A billing document of company 1000 or 2000 from 1 December 2024 on that is in finance (VBRK-RFBSK C) and has a profitability segment (VBRP-PAOBJNR), but has no line item in CE11000 on the last day. A later transfer (KE4S) heals it | VBELN |
| PA_RULE_GAP | settings | A country and region with sales (record type F) whose segments have no sales region (CE41000-WWREG empty), because the derivation rule has no line for it | `LAND1/REGIO` |
| PA_CC_NOT_ASSESSED | settings | A cost centre that is a sender in no assessment cycle of profitability analysis (T811S and T811K) and has more than 1,000 INR left, plus or minus, from the start of the fiscal year (2024: from December) to the period of the last assessment | KOSTL |
