# What the intelligence layer has to find in the project business

Same form as `truth/KINDS.md`. These definitions are public, the answers are not. "Today" is the last day of the data.
A kind that ends in `_DECOY` looks like a finding and is none. Reporting it counts as wrong.
A project means the project definition (PROJ-PSPID) with everything below it: WBS elements, networks and activities.

| Kind | Subproject | Definition | Key |
| --- | --- | --- | --- |
| PROJECT_NOT_CLOSED | transactions | Technically completed (I0045) more than 180 days ago, not closed (I0046), every line of the billing plan invoiced (FPLT-FKSAF C; a project without an order has no lines), and no open purchase order or requisition | PSPID |
| COST_AFTER_TECO | transactions | Completed project with costs, other than settlements and revenue, whose posting date is after the day of technical completion, and the sum of them is above zero | PSPID |
| MILESTONE_NOT_BILLED | transactions | A billing milestone (MLST-KZ_FAKTP X) was reached more than 14 days ago and its line in the billing plan is not invoiced (FPLT-FKSAF is not C) | MLST_ZAEHL |
| WBS_NO_RESPONSIBLE | master | WBS element without a person responsible (PRPS-VERNR empty) in a project that is not closed | POSID |
| WBS_OVER_BUDGET | finance | WBS element with a budget of its own (BPGE value type 41), where the assigned value is more than the budget today. Assigned: actual costs without settlements, plus open orders and requisitions, of this element and of all below it that have no budget of their own, plus the budget handed down to those that have | POSID |
| PROJECT_STOPPED_WIP | finance | Project that is locked (I0043) and not completed, with work in process still in the balance sheet from results analysis (RPSCO value type 32, category 51) | PSPID |
| PROJECT_STOCK_LEFT | inventory | Unrestricted project stock (MSPR-PRLAB) of a project that is technically completed | `POSID/MATNR` |
| AUC_NOT_CAPITALISED | assets | Asset under construction of a WBS element (ANLI) that still has a value, although the project was technically completed more than 90 days ago | `BUKRS/ANLN1/ANLN2` |

The number of findings and the objects change with the seed. Some findings come from planted mistakes, others arise by themselves from two years of work. The definition decides, not the cause.
