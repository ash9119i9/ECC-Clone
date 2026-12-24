# Approvals: what is hidden here

Same form as `truth/KINDS.md`, all of subproject `approvals`. An approval is a work item (SWWWIHEAD) that is there before the decision, with its agents in SWWORGTASK, its deadlines in SWWWIDEADL and its steps in SWWLOGHIST. Each kind can have look-alikes with the ending `_DECOY`: they look the same at first sight and are right.
"The period" is the two years up to the last day. "Code" is a release code (T16FS-FRGC1 to FRGC8). Who gave which code and when stands in the change documents of the order: class EINKBELEG, field EKKO-FRGZU, which gets one X longer with each code and is emptied when the release starts again. "Substitute" is an active row in HRUS_D2 on that day.

### Buying

| Kind | Subproject | Definition | Key |
| --- | --- | --- | --- |
| STRATEGY_HOLE | approvals | A value range, document type or plant of company code 1000 for which orders of a cost centre (account assignment K) above the first limit find no release strategy, though all others do. T16FS, KSSK, AUSP | `release group/what is missing` |
| ORDER_WITHOUT_STRATEGY | approvals | A purchase order of company code 1000 from the period, worth more than the first limit, for which no strategy was found (EKKO-FRGSX empty). Nobody approved it. Not: orders whose value went down later | EBELN |
| ONE_PERSON_TWO_CODES | approvals | One person gave two or more codes of the same strategy in the same round, so a second pair of eyes is missing. Not: the same code twice, because the order was changed in between | EBELN |
| APPROVED_AFTER_GOODS | approvals | An order was changed after its approval, lost the approval, and got the last code again only on a day after the first goods receipt (EKBE-CPUDT) | EBELN |
| ORDER_RAISED_UNAPPROVED | approvals | A price was raised after the approval, the order is worth more than 80 percent of the tolerance (T16FB-TLFAE) above the approved value (EKKO-RLWRT), and nobody was asked again. In several steps it can even be above the tolerance. Not: a larger quantity alone | EBELN |
| REFUSED_ORDER_REENTERED | approvals | An order was refused (EKKO-PROCSTAT 08) and deleted. Within 30 days the same order (vendor, items, quantities, prices) came under a new number and was released by others than the one who refused | EBELN of the refused one |
| OWN_ORDER_AS_SUBSTITUTE | approvals | Somebody released an order they had entered themselves (EKKO-ERNAM), as the substitute of the real approver: SWWWIHEAD-WI_AAGENT is not among the agents in SWWORGTASK. Such an order is OWN_ORDER_RELEASED as well | EBELN |
| SUBSTITUTE_NEVER_ENDED | approvals | A substitution that began in the period, is active and has no end, although the person is at work. Not: two who stand in for each other for good | `US_NAME/REP_NAME` |
| ESCALATED_STILL_OPEN | approvals | A work item whose latest end was 10 days ago or more, which has gone up to the superior (SWWWIHEAD-WI_DH_STAT 8998) and which nobody has decided | WI_ID |

The work items that fell over, workflows that never end, items of people who left and rules that name them are described in `areas/legacy/KINDS.md` (WORKFLOW_ERROR, WORKFLOW_NO_END, WORKITEM_LEAVER, WORKFLOW_RULE_OLD). They come out of the same workflows.

### Other approvals

"Changed" means a change document of class KRED (CDHDR, CDPOS), "confirmed" one of transaction FK08 that empties LFA1-CONFS or LFB1-CONFS. A person has "two logins" when two users have the same first and last name (USR21, ADRP). Requests are PTREQ_HEADER, the highest VERSION_NO is the current status. Only earned leave (0100) counts, casual leave needs no approval. The superior is the chief of the department in HRP1001 (relations 008, 003 and 012), or the next one above.

| Kind | Subproject | Definition | Key |
| --- | --- | --- | --- |
| BANK_CONFIRMED_BY_CHANGER | approvals | The bank account of a vendor (LFBK) was changed and then confirmed by the same person, under the same or a second login | `LIFNR/date of the confirmation` |
| VENDOR_PAID_UNCONFIRMED | approvals | A vendor was paid by hand (F-53, F-58; BKPF-TCODE FBZ2, FBZ4) after a change of the bank account and before its confirmation. The payment run leaves such vendors out | `LIFNR/BELNR` |
| NEW_VENDOR_USED_EARLY | approvals | The first purchase order for a new vendor has an earlier date than the end of its workflow WS90000021, or the workflow hasn't ended | LIFNR |
| PARKED_SPLIT | approvals | Two or more journal entries (SA) parked by one user with the same document date, accounts and cost centres, each below the amount from which the company asks for a release (VBWF01-HWBWF), together at or above it | `BUKRS/BELNR/GJAHR` of the first |
| REFUSED_ENTRY_POSTED | approvals | A parked entry was refused and is still parked, and within 30 days the one who parked it posted the same amount to the same accounts and cost centres with FB50, where no release is asked for | `BUKRS/BELNR/GJAHR` of the parked one |
| LEAVE_WITHOUT_REQUEST | approvals | Earned leave (PA2001) of an employee with a user who has asked in the portal before and has a superior, while no request that is open, approved or posted covers any of these days | `PERNR/BEGDA` |
| LEAVE_APPROVED_LATE | approvals | A request that was approved after the first day of the leave | REQUEST_ID |
| LEAVE_APPROVED_BY_OTHER | approvals | A request that was approved by somebody who is neither a superior of the employee, at any level, nor an active substitute (HRUS_D2) of one on that day | REQUEST_ID |
| LEAVE_REQUEST_OPEN | approvals | A request that was sent 21 days ago or more and is not decided | REQUEST_ID |

This part also adds to PARKED_OLD: refused entries that stay parked.
