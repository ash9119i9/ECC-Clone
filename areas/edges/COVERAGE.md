# The hard cases: what has to be there

`node areas/edges/check.js` fails when a cell has nothing behind it. The texts in a row file's `covers` are the phrases between the semicolons.

| Row | Area | To build | Edge cases |
| --- | --- | --- | --- |
| 01 | Interfaces | More message types; Message formats; Queues; Web services; File folders | Sent twice; Wrong order; Half processed; Stuck; Partner system down |
| 02 | Printed forms | Order layout; Invoice layout; Delivery note layout; Cheque layout; Printers | Old form still in use; Wrong language; Printed twice |
| 03 | Company structure | Business areas; Functional areas; Segments | Company bought; Company sold; Plant moved to another company; Unit closed but still used |
| 04 | Module settings | Settings menu (SPRO); Smaller tables; Factory calendar | Settings that conflict; Rules nobody uses; Rule changed mid-year |
| 05 | Finance | Yen; Dinar; Negative postings; More year-end entries | Rounding; Rate missing for a day; Period reopened; Tax rate changed mid-year |
| 06 | Stock and buying | Stock below zero; Split valuation; Supplier quotas | Goods used before they arrive; Unit changed later; Return after payment |
| 07 | Sales | Free goods; Customer hierarchy pricing; Pallets left with customers | Order changed after delivery; Bill cancelled after payment |
| 08 | Master data | Texts in several languages; Email; Phone; Missing fields | Names in Hindi; Names in German; Same number reused; Record deleted but still in use |
| 09 | Production, projects, maintenance | More rework; More scrap; By-products | Parts list changed mid-order; Order closed too early; Work booked twice |
| 10 | People and pay | More pay types | Rehired person; Pay corrected for past months; Two jobs at once |
| 11 | Own programs | Report variants; User-built queries; More changes to SAP code | Fixed values in code; Wrong results only at year end; Program calling a deleted one |
| 12 | Access | Role change history; Temporary emergency users | Rights left after a job change; Shared login; Approving your own work |
| 13 | Technical faults | Failed updates; Locks; More job failures | System stops halfway through a posting; Two users change the same record |
| 14 | Several systems | Development copy; Test copy | Setting differs between systems; Transport in the wrong order; Transport never moved |
| 15 | Size and age | A larger build; Ten or more years of old data | Very slow reads; Archived documents; Leftovers from an old migration |
