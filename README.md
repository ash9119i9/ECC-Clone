# ECC-Clone: the simulated ECC

A stand-in for a customer's SAP ECC 6.0, so we can build and test the intelligence layer before we have access to a real one. It is not SAP software and contains no SAP code. It copies how ECC stores data and how its transactions behave.

```
cd ecc-sim
node cli.js build ravi            # builds Ravi Pumps: two years of work, in about 35 minutes
node cli.js build ravi --days 60  # a short build. Also --size 2 (more orders a day) and --years 10 (more old years)
node cli.js screens ravi          # look at it in the browser: http://127.0.0.1:4701
node cli.js serve ravi            # read-only access on http://127.0.0.1:4700, like an RFC user has
node cli.js serve ravi --odp 1     # the same with SAP's DataSources (ODP) open to the caller, which SAP doesn't permit to other programs
node cli.js serve ravi 4702 qas   # the test system, or dev for the development system. --slow ROWS makes big reads slow
node cli.js report ravi ZMM_...   # runs one of the company's own ABAP programs on the data
node cli.js score ravi my.json    # scores what the intelligence layer found
node checks/run.js                # every check for four companies, about an hour
node checks/run.js quick          # without the two-year builds, about 8 minutes on a large machine
node checks/area.js sales ravi 60 # one or more areas for some days, in seconds
```

Any other word instead of `ravi` gives another company: other names, limits, programs and hidden problems. The same word always gives the same company. A build needs about 4 GB of memory and 3.6 GB of disk.

## The company

Ravi Pumps makes and sells pumps. Company 1000 has a factory (plant 1010) and a depot (1020). Company 2000 exports (plant 2010). Company 3000 sells in Germany, in euros and with the calendar year. The system was upgraded from an older release, so it still uses the classic general ledger. The companies `nova` and `zed` use the new general ledger instead. The two years run from 1 December 2024 to 30 November 2026. Everything older is archived: only totals, open items and balances remain, as in a real system.

## What is inside

Ravi Pumps after two years: 2,973 tables, 1,933 of them filled, with 9.6 million rows. That includes 181,894 accounting documents with 621,358 ledger lines, 78,715 goods documents, 10,211 purchasing documents, 17,126 sales documents and 20,988 orders of production, maintenance and controlling. The company has 728 own ABAP sources with about 54,000 lines. The users have 331 transactions that post. The database takes 3.4 GB, and the small development and test systems next to it 0.2 GB.

| Area | What people do in it |
| --- | --- |
| Buying | Requisitions, contracts, orders, approvals, receipts, returns, services, consignment, subcontracting, imports with freight and customs, invoices, blocks |
| Warehouse | Storage bins, transfer orders, batches, stock counts, plant to plant transfers, inspection of bought goods |
| Production | Bills of material, routings, work centres, planning runs, production orders, confirmations, product costing, variances, work in process, pumps built to a customer's specification |
| Sales | Quotations, orders, contracts, delivery dates, credit limits, deliveries, transport, bills, returns, rebates, dunning, sales between the companies, serial numbers, packing |
| Projects | Customer projects and investments with structure, networks, budgets, milestones, billing and settlement |
| Finance | Supplier, customer and ledger postings, payment runs, bank statements, cheques, cash box, down payments, GST, withheld tax, period close, currency valuation, cash position, posting rules |
| Controlling | Cost centres, internal orders, planning, allocations, profit centres, fixed assets, depreciation, loans, profitability analysis |
| Maintenance and people | Equipment, notifications, repair orders, employees, absences, time, overtime, payroll |
| Legacy | The company's own programs (real ABAP source, many of them really run), own tables and fields, exits, jobs, interfaces, transports, old users, leftovers, workflow, attachments, archived papers |
| Everyday office work | 63 more transactions: new suppliers and materials, info records, prices, bills of material, routings, reservations, parked bills, cancellations, failed goods movements. Clerks fill the optional fields by habit, some always and some never |
| What SAP delivers | The dictionary with labels, fixed values and foreign keys, check tables, message texts, technical settings |
| Approvals | Work items, inbox, substitutes, reminders and escalation. Purchase orders with one to five approvals by amount, plant and cost centre, requisitions with up to three, parked entries with up to four. New suppliers and bank changes confirmed by a second person, leave requests. Refused documents go back, are changed and come again |
| Hard cases | What makes real systems difficult, in 15 groups: interfaces, printed forms, company structure, module settings, finance, stock and buying, sales, master data, production and projects, people and pay, own programs, access, technical faults, several systems, size and age. The full list is in `areas/edges/COVERAGE.md` |

- **Tables:** real ECC tables with their real fields, types, lengths and keys. A value that doesn't fit is refused.
- **Settings** sit in SAP's own tables. Change a row and the system behaves differently.
- **Transactions** check permissions and rules, then post completely or not at all.
- **Ways in:** 66 remote functions with SAP's names: table readers, more than 30 BAPIs that read, change documents, IDocs, usage data and delivered DataSources with deltas. `connector/README.md` lists them.
- **Books:** every document balances. Ledger, customers, suppliers, stock, orders, assets and controlling agree with each other.
- **How people work:** buying is tuned to a real company's public log of 251,734 order lines (`simulation/calibration.json`). The rest is our own choice.

## The rule that makes this worth something

**The intelligence layer may use only `connector/client.js`.** It never opens the database, the screens, the simulator's code or `truth/answers/`. On a real system the same calls go to the customer's ECC. `connector/transport-real.md` says what changes. `extract` masks personal data, `readTable` gives real values, and pay is left out of both.

## The answer key

Each build hides about 3,900 items of 236 kinds, such as double suppliers, orders split to avoid approval, bills entered twice, users with too many rights and programs nobody uses. `truth/KINDS.md` and `areas/*/KINDS.md` define them, and the layer may read those pages. The answers are in `truth/answers/`. About 760 of them are decoys that only look like problems.

Use companies the way `rsi/` uses its cases: learn on some, choose on others, and report the score only on companies nobody has looked at.

## What it can't show

- **It proves the layer finds problems we knew to plant.** A real ECC has problems nobody thought of. Test on a real system before promising numbers to a customer.
- **It is an ECC and nothing else.** There is no S/4HANA part, on purpose.
- **Some SAP details are from memory.** `checks/REALISM.md` lists what nobody could confirm, `checks/facts.md` what was compared with public sources, and `checks/messages.md` the messages where SAP has no fitting one.
- **Size.** A real company has millions to billions of ledger lines.
- **Only the company's own programs are in it.** About 62,000 repository entries are listed, but SAP's own code is missing, and about 11,000 SAP tables are known by name only.
- **The hard cases are the known ones.** They copy how SAP behaves, not SAP's code. Add new ones to `areas/edges/` as they turn up in public sources or in a real ECC.
- **Split-valued materials** have several rows in MBEW: one total and one per valuation type. Adding up all rows counts their stock twice, as in a real ECC.
- **Table definitions** come from a public site, not from a live system. `dictionary/supplement.json` lists the few fields we added.

## Folders

`core` database, permissions and number ranges. `setup` the company. `modules` buying and finance transactions. `areas` all other business areas, one folder each, and the hard cases in `areas/edges`. `landscape` custom code, jobs and interfaces. `simulation` the two years of work. `screens` the browser view. `connector` the only way in for the layer. `truth` answer key and scoring. `checks` tests and reviews. `CONTRACT.md` the rules every part follows.

## Sources

- Table definitions: [sapdatasheet.org](https://www.sapdatasheet.org), fetched by `dictionary/fetch.py`. The names and descriptions are SAP's. Ask a lawyer before shipping that file in a product.
- Fields and values: [leanx.eu](https://leanx.eu) for `dictionary/fifth-fields.json` and sapdatasheet.org for `areas/delivered/dictionary.json`, `connector/interfaces.json` and `landscape/messages.txt`. The same caution applies.
- Purchasing patterns: van Dongen, B.F., BPI Challenge 2019, 4TU.ResearchData, [doi 10.4121/uuid:d06aff4b-79f0-45e6-8ec8-e19730c248f1](https://doi.org/10.4121/uuid:d06aff4b-79f0-45e6-8ec8-e19730c248f1), CC BY 4.0.
