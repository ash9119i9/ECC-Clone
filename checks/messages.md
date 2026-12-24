# Messages of the transactions

Our transactions refuse and warn with SAP's message class, number and text. `landscape/messages.txt` lists the 584 messages they use, with the texts of [sapdatasheet.org](https://www.sapdatasheet.org/abap/msag/me.html) (one page per class). T100 in the database holds the same list.

`node checks/messages.js` compares every use in the code with that list. It fails when a number is missing there or when our text differs from SAP's. On 24 December 2026: 922 uses, 554 numbers, none wrong. Before, about 195 uses had a number with another text in SAP.

What this does not prove: the numbers were chosen by reading SAP's texts. No source says which message a real system gives in which situation, and a few of them can differ. The type (error or warning) can be set by each company (T160M and similar).

## No fitting SAP message found

These use `00 398`, SAP's empty message ("& & & &"), with our own text. Real programs use it for that as well. Read the text, not the number.

| Our text | Where | Why |
| --- | --- | --- |
| Carry out the fiscal year change first | `areas/controlling/assets.js` | The messages about the year change speak of other cases (wrong year, year already changed) |
| Document … is not blocked by the credit check | `areas/sales/orders.js` (VKM3) | SAP's list shows only blocked documents, so nobody gets this far |
| Text of the configuration check | `areas/sales/orders.js` | The text comes from our own check of the characteristics |
| Not more than … levels are allowed in project profile … | `areas/projects/structure.js` | Not found in the classes CJ and CN |
| Milestone … was already reached on … | `areas/projects/structure.js` | Not found in the classes CJ and CN |
| The billing plan does not add up to 100 % | `areas/projects/billing.js` | Not found |
| WBS element … has an original budget already / has no budget | `areas/projects/totals.js` | Our own order of steps. SAP lets the user change an original budget |
| An original budget exists already / Order … has no budget | `areas/controlling/cost.js` | The same for internal orders |
| Period … was already distributed | `areas/controlling/copa-tx.js` (KE28) | Not found. SAP lets the user repeat a run |
| Nothing to post in controlling | `areas/co.js` | A guard in our code. It should never appear |
| Clear (pay) items of different currencies separately | `modules/fi.js`, `areas/finance/post.js`, `areas/sales/receivables.js` | A limit of our transactions. SAP can clear items of several currencies in one document |

`NR INTERVAL_OVERFLOW` in `core/system.js` is no message. It is the name of the exception that SAP's number range function raises when a range is used up.

## Weak matches

The number and the text are SAP's, but they say less than the situation, or were made for a neighbouring one.

| Message | Situation here |
| --- | --- |
| AU 070, AU 075 | Closing the asset year while depreciation is not posted yet |
| AA 701 | Year change started more than a month too early |
| AA 935 | Take-over date of old assets is not the end of the closed year |
| F4 134 | Asset class does not exist |
| F5 673 | FB08 for a document with asset lines (for documents of other applications it fits) |
| FR 005 | No accounts for valuation of foreign currencies |
| FV 613 | Line of the bank statement is posted already |
| FP 003 | Parked document is to be posted in another fiscal year |
| 8I 029 | Tax return of this quarter is filed already |
| 3G 046, 3G 614 | Payroll posting exists already; nothing to transfer for the employee |
| L4 134 | No stock in the bins chosen for the count |
| M7 061 | An item was named that the material document does not have |
| M8 712 | MR11 finds nothing to clear |
| V1 312 | VA11 with an order type that is no inquiry |
| CO 644 | Sales order item has another material, or is rejected |
| KG 573 | Characteristic cannot be used in a distribution of KE28 |
| M3 310 | MM01 with another material type than the material has. SAP only informs here |
| BP 603 | Budget of a WBS element is exceeded, or a transfer would exceed it |
| 00 347, 00 349 | A field was given that the transaction does not show or does not let change. These are messages of batch input. The screen names in the text (SAPMM06I 0102, SAPLMGMM 4000, SAPMF02K 0100) are from memory |
