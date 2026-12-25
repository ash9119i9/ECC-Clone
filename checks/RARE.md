# Rare kinds, made more frequent

Every kind that had one to five answers in the company `ravi` (two years), before and after round 8. In brackets the look-alikes (`_DECOY`) of the kind. 141 of 155 kinds now have six or more. The counts are from a full build of `ravi` without the chains of round 8, which add their own cases to some kinds (except where the last column says so), and with the damage that is written at the very end of a build; another seed gives other numbers. The rules that decide what counts as an answer stayed as they were, only more happens. Some rules now write more look-alikes, where they stopped at one or two before. One rule was wrong and is corrected: `BOM_COMPONENT_OBSOLETE` also counted the bills of material of single orders, so its number "before" is not reliable.

| kind | before | after | reason if below 6, or fewer than 3 look-alikes |
|---|---|---|---|
| ADDON_BLOCKER | 1 | 1 | One add-on is installed |
| ARCHIVE_LOST | 1 (+1) | 1 (+1) | One old archive was switched off, once |
| AUTH_CHECK_OFF | 1 (+2) | 6 (+4) |  |
| CHANGE_POINTERS_UNREAD | 1 | 5 | One answer per message type. Seven types are set up, six at most are switched on, and one or more of them is read |
| COUNT_USER | 1 (+2) | 1 (+1) | One bad counter per company: only three people count stock, and the stock check compares them with each other |
| EQUIPMENT_SCRAPPED_ASSET | 1 | 9 (+7) |  |
| FX_VALUATION_MISSING | 1 (+2) | 8 (+3) |  |
| GOODS_MOVEMENT_STUCK | 1 | 11 |  |
| GST_WRONG_TAX | 1 (+6) | 7 (+6) |  |
| IDOC_HALF_DONE | 1 (+3) | 8 (+4) |  |
| LEAVE_APPROVED_LATE | 1 (+2) | 9 (+3) |  |
| MESSAGE_SENT_TWICE | 1 (+2) | 7 (+4) |  |
| MILESTONE_NOT_BILLED | 1 | 6 |  |
| OWN_BANK_CHANGE_PAID | 1 (+3) | 7 (+3) |  |
| PAYMENT_NOT_SENT | 1 (+3) | 7 (+3) |  |
| PAY_CORRECTION_NOT_POSTED | 1 (+8) | 6 (+8) |  |
| PA_COND_UNMAPPED | 1 (+4) | 3 (+4) | One answer per condition type, and only a few condition types post revenue or deductions |
| PA_DOC_MISSING | 1 (+8) | 15 (+8) |  |
| PA_RULE_GAP | 1 (+1) | 4 (+3) | One answer per region without a rule, and only eleven other states have customers |
| PLANT_CLOSED | 1 | 1 | The company closed one plant |
| PROJECT_STOCK_LEFT | 1 | 7 |  |
| PROJECT_STOPPED_WIP | 1 | 3 | A building site that stops for good is rare; three among eighteen projects are already many |
| QUANT_MISMATCH | 1 | 6 |  |
| QUEUE_STOPPED | 1 (+1) | 7 (+5) |  |
| REFUSED_ENTRY_POSTED | 1 (+2) | 6 (+3) |  |
| REHIRED_LOAN_OPEN | 1 (+3) | 6 (+5) |  |
| ROLE_DERIVED_DIFFERS | 1 (+1) | 7 (+4) |  |
| STRATEGY_HOLE | 1 | 1 | One gap in one release group. Two gaps would stop the buying of a whole plant |
| WBS_NO_RESPONSIBLE | 1 | 6 |  |
| WORKFLOW_NO_END | 1 | 1 | One of the company's own workflows has this fault. Hundreds of work items hang on it |
| WORKFLOW_RULE_OLD | 1 | 1 | One former plant head still stands in the release table |
| WORKITEM_LEAVER | 1 | 1 | One answer per person who left with work in the inbox; few of the leavers were approvers |
| ASSET_CC_PLANT | 2 (+4) | 7 (+3) |  |
| ASSET_DUPLICATE | 2 (+7) | 8 (+7) |  |
| AUC_NOT_CAPITALISED | 2 (+2) | 6 (+2) | Look-alikes are investments still running or just finished, and only two are at the end of the two years |
| BILL_CANCELLED_PAID | 2 (+5) | 8 (+6) |  |
| CHEQUE_PRINTED_TWICE | 2 (+5) | 7 (+5) |  |
| CONTRACT_EXPIRED | 2 (+4) | 7 (+5) |  |
| COST_AFTER_TECO | 2 | 10 |  |
| DRAWING_NOT_RELEASED | 2 (+5) | 8 (+4) |  |
| FORM_OLD_IN_USE | 2 (+7) | 7 (+5) |  |
| GHOST_OVERTIME | 2 | 11 |  |
| IDOC_STUCK | 2 (+1) | 7 (+3) |  |
| INVOICE_DUPLICATE | 2 | 13 | With the chains of round 8 |
| JOB_OF_LEAVER | 2 | 7 |  |
| LEAVE_APPROVED_BY_OTHER | 2 (+2) | 8 (+3) |  |
| LEDGER_MISMATCH | 2 | 4 | A wrong ledger total is rare damage, and every one makes the books fail to agree. Four to six are written |
| LOCKED_PROFIT_CENTRE_USED | 2 (+2) | 6 (+3) |  |
| LOCK_LEFT | 2 (+3) | 7 (+3) |  |
| LOGIN_SHARED | 2 (+4) | 8 (+4) |  |
| LOG_NOT_CLEANED | 2 (+2) | 7 (+3) |  |
| MOD_UNREGISTERED | 2 (+8) | 7 (+7) |  |
| NAME_CUT | 2 (+1) | 8 (+3) |  |
| NEW_VENDOR_USED_EARLY | 2 (+2) | 7 (+3) |  |
| ORDER_WITHOUT_STRATEGY | 2 (+3) | 7 (+3) |  |
| OWN_ORDER_AS_SUBSTITUTE | 2 (+2) | 6 (+2) | Look-alikes come from the same few weeks of substitution, by chance. Seed ravi 6 (+2), nova 7 (+3) |
| PACKAGING_NOT_RETURNED | 2 (+5) | 8 (+5) |  |
| PAID_AFTER_LEAVING | 2 (+12) | 8 (+12) |  |
| PARKED_SPLIT | 2 (+2) | 8 (+3) |  |
| PARTNER_DOWN | 2 (+4) | 9 (+4) |  |
| PAY_RISE_NOT_PAID | 2 (+5) | 7 (+5) |  |
| PERIOD_STILL_OPEN | 2 (+5) | 6 (+5) |  |
| PLANT_MOVED_COST_CENTRE | 2 (+1) | 6 (+3) |  |
| PROG_YEAR_END_WRONG | 2 (+1) | 7 (+3) |  |
| QI_OLD | 2 (+2) | 10 (+8) |  |
| QUOTA_ENDED | 2 (+1) | 7 (+3) |  |
| REFUSED_ORDER_REENTERED | 2 (+2) | 8 (+3) |  |
| REHIRED_OLD_USER | 2 (+2) | 7 (+3) |  |
| ROLE_CRITICAL | 2 (+1) | 9 (+4) |  |
| STOCK_NEGATIVE_OLD | 2 (+1) | 7 (+3) |  |
| SUBSTITUTE_NEVER_ENDED | 2 (+1) | 5 (+3) | Five to seven pairs of clerks and managers forget to end it, and a pair falls away when one of them is on leave. Seed ravi 5 (+3), nova 5 (+3) |
| TAX_ROUNDED | 2 (+4) | 8 (+4) |  |
| TRANSPORT_NOT_MOVED | 2 (+1) | 7 (+3) |  |
| TWO_JOBS_OVER_HOURS | 2 (+3) | 7 (+3) |  |
| USER_GENERIC | 2 (+4) | 7 (+4) |  |
| VARIANT_CONFIG_OUTDATED | 2 (+4) | 7 (+6) |  |
| ACCESS_EXCESSIVE | 3 | 6 |  |
| AMOUNT_DECIMALS_WRONG | 3 (+6) | 8 (+6) |  |
| APPROVED_AFTER_GOODS | 3 (+3) | 7 (+3) |  |
| ARCHIVED_REFERENCE | 3 (+3) | 7 (+3) |  |
| BANK_CONFIRMED_BY_CHANGER | 3 (+1) | 7 (+3) |  |
| BANK_DETAIL_SWAP | 3 (+5) | 10 (+5) |  |
| BILLING_NOT_POSTED | 3 (+5) | 8 (+5) |  |
| BOM_COMPONENT_OBSOLETE | 3 (+1) | 8 (+4) |  |
| CC_UNUSED | 3 (+2) | 8 (+4) |  |
| CONFIG_VALUE_UNKNOWN | 3 | 10 (+4) |  |
| CUSTOMS_NOT_INVOICED | 3 (+1) | 9 (+1) | Only imports count, and one or two arrive in a month. Look-alikes are those of the last month. Seed ravi 9 (+1), nova 4 (+1) |
| EMERGENCY_OPEN | 3 (+2) | 8 (+5) |  |
| EMPLOYEE_NO_POSITION | 3 | 11 |  |
| FREIGHT_DUPLICATE | 3 (+6) | 8 (+6) |  |
| GSTIN_OTHER_STATE | 3 (+5) | 10 (+5) |  |
| JOB_FAILING | 3 (+4) | 6 (+3) |  |
| LEAVE_REQUEST_OPEN | 3 (+1) | 8 (+3) |  |
| LEAVE_WITHOUT_REQUEST | 3 (+2) | 9 (+3) |  |
| MESSAGE_OVERTAKEN | 3 (+2) | 9 (+3) |  |
| NUMBER_REUSED | 3 (+3) | 6 (+3) |  |
| OWN_ORDER_RELEASED | 3 (+3) | 10 (+3) |  |
| OWN_PARKED_POSTED | 3 (+3) | 7 (+3) |  |
| PLANT_MOVED_PO | 3 (+4) | 7 (+4) |  |
| PROG_CALLS_MISSING | 3 (+1) | 7 (+3) |  |
| PROJECT_NOT_CLOSED | 3 (+1) | 7 (+2) | Look-alikes are projects completed in the last 180 days, and only two are |
| QUOTA_IGNORED | 3 (+1) | 8 (+3) |  |
| RECURRING_AFTER_END | 3 (+6) | 6 (+11) |  |
| ROUTING_NO_TIME | 3 (+3) | 6 (+3) |  |
| RULE_CHANGED | 3 (+2) | 6 (+3) |  |
| SERIAL_STOCK_DELIVERED | 3 (+8) | 10 (+8) |  |
| SESSION_HALF_RUN | 3 (+2) | 8 (+3) |  |
| SHIPMENT_NO_COST | 3 (+4) | 9 (+4) |  |
| SOLD_COMPANY_ACCESS | 3 (+2) | 6 (+3) |  |
| TAKEN_OVER_ITEM_PAID | 3 (+2) | 7 (+3) |  |
| TRANSPORT_OPEN | 3 (+1) | 9 (+4) |  |
| TRANSPORT_ORDER_WRONG | 3 (+1) | 7 (+3) |  |
| VALTYPE_WRONG | 3 (+1) | 8 (+3) |  |
| VARIANT_OLD_DATE | 3 (+3) | 8 (+4) |  |
| WORKCENTER_UNUSED | 3 (+1) | 8 (+3) |  |
| WORK_BOOKED_TWICE | 3 (+4) | 6 (+4) |  |
| ZTABLE_SHADOW | 3 (+1) | 6 (+4) |  |
| ACTIVITY_CONFIRMED_TWICE | 4 (+4) | 7 (+4) |  |
| AUC_OLD | 4 (+4) | 9 (+7) |  |
| CASH_UNAPPLIED | 4 (+5) | 16 (+5) |  |
| CLOSED_COST_CENTRE_USED | 4 (+2) | 7 (+4) |  |
| CREDIT_LIMIT_WRONG | 4 (+5) | 9 (+5) |  |
| DELETED_IN_USE | 4 (+12) | 7 (+12) |  |
| ESCALATED_STILL_OPEN | 4 (+2) | 14 (+3) |  |
| INTERCO_DIFFERENCE | 4 (+5) | 7 (+5) |  |
| LOST_UPDATE | 4 (+5) | 8 (+5) |  |
| MATERIAL_NO_VALID_BOM | 4 (+2) | 6 (+6) |  |
| ORDER_CLOSED_EARLY | 4 (+4) | 8 (+4) |  |
| ORDER_DUPLICATE | 4 (+6) | 11 (+7) |  |
| ORIGINAL_PRINTED_TWICE | 4 (+15) | 8 (+18) |  |
| OUTPUT_LANGUAGE_WRONG | 4 (+6) | 7 (+6) |  |
| PROG_HARDCODED | 4 (+1) | 8 (+3) |  |
| RATE_OLD_USED | 4 (+7) | 7 (+8) |  |
| ROLE_KEPT_AFTER_MOVE | 4 (+3) | 8 (+5) |  |
| SAME_BANK_ACCOUNT | 4 (+14) | 6 (+32) |  |
| SETTING_CONFLICT | 4 (+2) | 9 (+3) |  |
| STDPRICE_OFF | 4 (+2) | 7 (+4) |  |
| SYSTEM_CODE_DIFFERS | 4 (+4) | 9 (+4) |  |
| SYSTEM_SETTING_DIFFERS | 4 (+4) | 7 (+4) |  |
| UNIT_CHANGED_LATER | 4 (+2) | 6 (+3) |  |
| UNIT_WRONG | 4 (+2) | 7 (+4) |  |
| VENDOR_RETURN_NO_CREDIT | 4 (+2) | 9 (+4) |  |
| WBS_OVER_BUDGET | 4 (+3) | 8 (+3) |  |
| WORKFLOW_ERROR | 4 (+1) | 9 (+3) |  |
| BATCH_EXPIRED | 5 (+5) | 9 (+5) |  |
| DUP_VENDOR | 5 (+3) | 7 (+3) |  |
| LEAVER_WITH_USER | 5 (+18) | 13 (+19) |  |
| NAME_BROKEN | 5 (+10) | 6 (+10) |  |
| ORDER_OPEN_OLD | 5 (+9) | 8 (+12) |  |
| ORDER_RAISED_UNAPPROVED | 5 (+3) | 6 (+3) |  |
| PO_SPLIT | 5 | 15 | With the chains of round 8 |
| PRODORDER_OPEN_OLD | 5 (+6) | 7 (+6) |  |
| REPEATED_BREAKDOWN | 5 (+6) | 8 (+6) |  |
| SOLD_COMPANY_PARTNER | 5 (+3) | 8 (+3) |  |
| TEXT_PRICE | 5 (+19) | 8 (+21) |  |
