# What the intelligence layer has to find in maintenance and human resources

Same form as `truth/KINDS.md`. These definitions are public, the answers are not. "Today" is the last day of the data.
A kind that ends in `_DECOY` looks like a finding and is none. Reporting it counts as wrong.

| Kind | Subproject | Definition | Key |
| --- | --- | --- | --- |
| PAID_AFTER_LEAVING | transactions | Basic pay for a payroll month that starts after the employee left (PA0000-STAT2 = 0). In the tables: a salary transfer in REGUH (PERNR, run ending in P) for such a month. A leaving that is entered late is not calculated back | PERNR |
| SAME_BANK_ACCOUNT | master | Two different active employees whose current bank details (PA0009) are the same account | `PERNR+PERNR` |
| LEAVER_WITH_USER | access | The employee has left, the SAP user in PA0105 is neither locked (UFLAG) nor expired (GLTGB) and logged on after the last working day | User |
| EMPLOYEE_NO_POSITION | master | Active employee on the default position 99999999 (PA0001-PLANS) | PERNR |
| GHOST_OVERTIME | transactions | Overtime on the time sheet (CATSDB, wage type 2000) on a day with an absence (PA2001) | PERNR |
| EQUIPMENT_NO_COST_CENTER | master | Equipment in use (EQUI-EQTYP M) whose current place (EQUZ, ILOA) has no cost centre | EQUNR |
| EQUIPMENT_SCRAPPED_ASSET | master | Equipment in use that points to a fixed asset with a deactivation date (ANLA-DEAKT) | EQUNR |
| PLAN_WITHOUT_CALLS | master | Active maintenance plan with a cycle of up to 180 days (MMPT-ZYKL1, kept in seconds) whose last call (MHIS-ABRUD) is more than 365 days ago. A plan that was never called counts from its creation | WARPL |
| REPEATED_BREAKDOWN | transactions | At least 6 malfunction reports (M2) with the same damage code, and these are at least 60 % of all malfunction reports of the equipment | EQUNR |
| PARTS_ON_DONE_ORDER | transactions | Goods issue 261 for a maintenance order, posted after the day of its technical completion (AUFK-IDAT2) | `MBLNR/MJAHR` |
| PARTS_ON_INSPECTION | transactions | Goods issue 261 without a reservation for an inspection order (PM03) | `MBLNR/MJAHR` |
| HOURS_CANCELLED_LATE | transactions | A cancellation of a maintenance confirmation (AFRU-STZHL, transaction IW45) that is posted in a later month than the confirmation, entered after the order was settled for that month (KO88). The cost centre keeps the cost of hours nobody worked in the old month and gets the credit in the wrong one | `RUECK/RMZHL` of the cancelled confirmation |
| MAINT_ORDER_OLD | transactions | Maintenance order created more than 365 days ago, not technically completed and without a deletion flag | AUFNR |

Decoys:

| Kind | Subproject | Definition | Key |
| --- | --- | --- | --- |
| PAID_AFTER_LEAVING_DECOY | transactions | Only a single payment after leaving, the final settlement of leave | PERNR |
| SAME_BANK_ACCOUNT_DECOY | master | The same person, hired again under a new number | `PERNR+PERNR` |
| LEAVER_WITH_USER_DECOY | access | The user is locked or expired, or was not used after the person left | User |
| EQUIPMENT_NO_COST_CENTER_DECOY | master | No cost centre, but out of use (status I0320) | EQUNR |
| EQUIPMENT_SCRAPPED_ASSET_DECOY | master | The asset was retired and the equipment was taken out of use too | EQUNR |
| PLAN_WITHOUT_CALLS_DECOY | master | The plan is marked for deletion, its equipment is out of use, or its cycle is longer than 180 days | WARPL |
| REPEATED_BREAKDOWN_DECOY | transactions | Breaks down just as often, each time in another way | EQUNR |
| HOURS_CANCELLED_LATE_DECOY | transactions | Cancelled weeks later but in the same month, or in the next month before the settlement ran, or posted back into the old month | `RUECK/RMZHL` of the cancelled confirmation |
| PARTS_ON_DONE_ORDER_DECOY | transactions | Parts booked on the day of completion | `MBLNR/MJAHR` |
| PARTS_ON_INSPECTION_DECOY | transactions | Parts without a reservation on a repair or service order | `MBLNR/MJAHR` |
