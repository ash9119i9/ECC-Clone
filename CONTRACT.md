# ECC simulator: the contract every part follows

Goal: a simulated SAP ECC 6.0 close enough that the intelligence layer built against it can later be pointed at a real ECC with only the connection changed.
Buying and its finance are the core. All other business areas plug in through `areas/` (see the end). The aim is the most complex ECC a mid-size group would have. No S/4HANA.

## Rules
1. Node 24, ES modules, plain JavaScript, no npm packages (exception: `landscape/abap/` may use `@abaplint/*`). Compact, readable code. Comments in short plain English, only where needed.
2. **Real names only.** Tables and fields must exist in `dictionary/tables.json`. `core/db.js` throws on unknown fields, overlong values and duplicate keys. Never work around it by dropping a field. If a needed ECC table is missing, tell the lead; don't invent one. Never add S/4HANA-only tables.
3. **Modules read settings from tables, never from `setup/company.js`.** Changing a row in T169G or AUSP must change behaviour, as in SAP.
4. All postings go through `sys.run(tcode, {user,date,time}, params)`. Handlers have the form `(ctx, p) => result`. Refuse bad input with `ctx.error(msgid, msgno, text)` using SAP's real message id and number where you know it.
5. All accounting goes through `modules/fi-post.js` `post()` and `clear()`. Don't write BKPF, BSEG, BSIK, BSAK, BSIS, BSAS, GLT0 or LFC1 anywhere else.
6. Changes to documents and master data use `ctx.updateLogged(objectclass, objectid, table, where, set)` so CDHDR and CDPOS are written. Creation of a PO or vendor writes one `ind:'I'` change document.
7. Deterministic. Only `Rng` for randomness, no `Date.now()`. Same seed, same database.
8. Numbers: vendor, account, cost centre and material numbers are stored with leading zeros (LIFNR 10, HKONT 10, KOSTL 10, MATNR 18). EBELP is `00010`. Amounts have 2 decimals, quantities 3.
9. **Planted truths never leak.** Anything put in on purpose for the intelligence layer to find is recorded with `sys.truth.push({...})` and nowhere else: no hint in the database, in texts, in ABAP comments or in the connector.
10. Edit only your own files. If you need a change elsewhere, say so in your report. Other agents work at the same time.

## Shared code (read it first, it is short)
`core/db.js`, `core/dictionary.js`, `core/system.js`, `core/util.js`, `modules/fi-post.js`, `setup/company.js` (facts and the ACC account list).

## Parts and what they export
| Part | Files | Exports |
| --- | --- | --- |
| Setup | `setup/customizing.js`, `setup/master.js`, `setup/users.js` | `customizing(sys, c)`, `master(sys, c)`, `users(sys, c)`, where c = `company(seed)` |
| Materials management | `modules/mm-purchasing.js`, `mm-inventory.js`, `mm-invoice.js` | default export: map of handlers |
| Finance | `modules/fi.js`, `modules/reports.js` | default export: map of handlers. reports: read-only functions |
| Landscape | `landscape/landscape.js`, `landscape/abap/*` | `landscape(sys, c)` |
| Connector | `connector/*` | read-only access that behaves like RFC |
| Simulation, truth, checks, `cli.js` | lead | Options of `cli.js`: README.md |

## Fixed codes
Client 800. Company codes 1000, 2000 (India, fiscal year from April) and 3000 (Germany, EUR, calendar year, no plant). Plants 1010, 1020 (company 1000), 2010 (company 2000). Storage locations 0001, 0002, 0003. Purchasing organisation 1000, groups 001-004. Chart RPCA, controlling area 1000, tax procedure TAXINN.
Valuation classes and stock accounts (T030 BSX): 3000 raw -> rawStock, 3040 spares -> spareStock, 3050 packaging -> packStock, 7920 finished -> finishedStock. WRX -> grir. PRD -> priceDiff. GBB with KOMOK VBR -> rawUse / spareUse / packUse by class, BSA -> openingStock, VNG -> scrap, INV -> invDiff. DIF -> smallDiff. BWMOD is `0001` for all plants (T001K). DIF has BWMOD blank. Tax accounts (KTOSL JIC, JIS, JII) are in T030K per MWSKZ, not in T030. Consignment stock is in MKOL.
T16FV: X marks the code's own position, + a code that must release first. T169G: WERT1/PROZ1 are lower limits, WERT2/PROZ2 upper limits.
Tax codes: G1 = CGST 9% + SGST 9%, G2 = CGST 6% + SGST 6%, I1 = IGST 18%, V0 = 0%. KTOSL: JIC (CGST), JIS (SGST), JII (IGST). Rates are in KONP via A003-like access, which is not in our dictionary, so store them in KONH/KONP (KBETR is the percentage times 10, as SAP stores it: 9% = 90.00) with KSCHL JICG/JISG/JIIG, KVEWE A, KOTABNR 003 and VAKEY = `TAXINN`+`IN`+MWSKZ.
Document types: PO NB (standard), FO (framework), UB (stock transfer, set up, never used), ZIMP (imports). Requisition NB. FI: SA, KR (vendor invoice), KZ (payment), ZP (payment run), KG (credit memo), RE (MM invoice), WE (goods receipt), WA (goods issue), WL, AB (clearing), KA.
Movement types: 101, 102, 122, 161, 201, 202, 261, 262, 561, 551, 311, 411K, 541, 701, 702.
Item categories EKPO-PSTYP: 0 standard, 2 consignment, 3 subcontracting, 9 service, 1 limit (shown as B). Account assignment KNTTP: blank stock, K cost centre.
Number ranges (NRIV): EINKBELEG 45 (4500000000, NB), 46 (4600000000, FO), 47 (4700000000, ZIMP); BANF 01 (0010000000); MATBELEG 02 (49..., goods issue and transfer) and 03 (50..., goods receipt) per year; RE_BELEG 01 (51...) per year; RF_BELEG sub = company code per fiscal year: 01 (01.., SA, AB), 17 (17.., KZ, KG), 19 (19.., KR), 20 (20.., ZP), 50 (50.., WE), 49 (49.., WA, WL), 51 (51.., RE); AENDBELEG 01; KREDITOR 01 (0000100000..); LEISTUNG 01 (1000000000) for ESSR; EDIDOC 01; RK_BELEG 01.
"Per year": material documents (MKPF-MJAHR, MBLNR, EKBE-GJAHR and LFGJA of receipts, RSEG-LFGJA, range MATBELEG) use the CALENDAR year of the posting date. Invoices (RBKP-GJAHR), accounting documents and MSEG-GJAHR use the FISCAL year. NRIV-TOYEAR holds that year. Setup creates years 2023-2027.
Release: class `RP_PO_RELEASE` (KLART 032), characteristic `RP_PO_VALUE` (CEKKO-GNETW), release group `01`, code `PH` plant head, `FD` finance director. Strategy `S1` = PH, `S2` = PH then FD. The limits are in AUSP for OBJEK = `01S1`, `01S2` (ATFLV/ATFLB). ATCOD uses SAP's real codes: 1 EQ, 2 GE-LT, 3 GE-LE, 4 GT-LT, 5 GT-LE, 6 LT, 7 LE, 8 GT, 9 GE. So S1 = 5 and S2 = 8. Release indicator B blocked, R released.
Users: `users.js` creates roles and named users, and exports `USERS`: `{ buyers:[...], plantHead:{'1000':..,'2000':..}, financeDirector, requesters:[...], warehouse:{'1010':[...],...}, ap:[...], controller, basis, batch:'BATCHUSER', wms:'WMSUSER' }`.

## Parameters of the main handlers
| Transaction | Parameters | Result |
| --- | --- | --- |
| ME51N create requisition | `{ items:[{ matnr or txz01, matkl, menge, meins, preis, werks, lgort, lfdat, ekgrp, knttp, pstyp, kostl, hkont }] }` | `{ banfn }` |
| ME21N create PO | `{ bsart='NB', bukrs, ekorg, ekgrp, lifnr, bedat, waers, wkurs, zterm, items:[{ matnr or txz01, matkl, menge, meins, netpr, peinh, werks, lgort, eindt, mwskz, pstyp, knttp, kostl, hkont, webre, wepos, repos, banfn, bnfpo, uebto, untto, limit }] }` | `{ ebeln, frgke, frgsx }` |
| ME22N change PO | `{ ebeln, items:[{ ebelp, netpr?, menge?, eindt?, elikz?, erekz?, loekz? }], header:{ zterm? } }` | re-determines the release strategy if value rises |
| ME29N release one PO | `{ ebeln, frgco }` | |
| MIGO | `{ bwart, budat, bldat, xblnr, bktxt, items:[{ ebeln, ebelp, matnr, werks, lgort, menge, kostl, lfbnr, lfgja, lfpos, smbln, sjahr, smblp, grund }] }`. Take from consignment: `sobkz:'K', lifnr`. Hand parts to a subcontractor: 541 with `lifnr`. Parts used up: from the order's `components`, or `components:[{ matnr, menge }]` on the receipt | `{ mblnr, mjahr }` |
| MRKO | `{ bukrs, lifnr, budat, mwskz }`, all suppliers without `lifnr` | `{ documents:[{ belnr, gjahr, lifnr, amount, accounting }] }` |
| ML81N service entry | `{ ebeln, ebelp, budat, value, text }` | `{ lblni, mblnr, mjahr }` |
| MIRO | `{ bukrs, lifnr, bldat, budat, xblnr, gross?, zterm?, zlspr?, credit?, items:[{ ebeln, ebelp, menge, wrbtr, mwskz, lfbnr?, lfgja?, lfpos? }] }` | `{ belnr, gjahr, blocked: reasons }` |
| MR8M cancel invoice | `{ belnr, gjahr, budat }` | |
| MRBR release blocked invoice | `{ belnr, gjahr, auto? }` auto releases only if the reason no longer applies | |
| MR11 GR/IR maintenance | `{ ebeln, ebelp, budat }` | |
| FB60 vendor invoice without PO | `{ bukrs, lifnr, bldat, budat, xblnr, items:[{ hkont, kostl, wrbtr, mwskz }] }` | `{ belnr, gjahr }` |
| FB50 G/L posting | `{ bukrs, budat, items:[{ hkont, shkzg, wrbtr, kostl }], text }` | |
| FB08 reverse | `{ bukrs, belnr, gjahr, budat, stgrd }` | |
| F110 payment run | `{ laufi, budat, nedat, bukrs:[...], lifnr? }` pays due, unblocked items, one payment per vendor | `{ payments:[...] }` |
| F-53 manual payment | `{ bukrs, lifnr, budat, items:[{ belnr, gjahr, buzei }], hkont? }` | |
| F.13 automatic clearing of GR/IR | `{ bukrs, budat }` clears BSIS items on grir where ZUONR sums to zero | |
| OB52 posting periods | `{ bukrs, from:'YYYYPPP', to:'YYYYPPP' }` | |
| MMPV | `{ bukrs, gjahr, monat }` | |
| FK02, FK05, MM02, ME12 | change vendor, block vendor, change material, change info record, always with change documents | |

## Truth records
`sys.truth.push({ kind, sub, key, objects, fact, expected, note })`. `sub` is one of software, structure, settings, code, master, transactions, interfaces, access. `key` is the canonical object key the layer must name, e.g. a program name, `LIFNR1+LIFNR2` (sorted), `EBELN/EBELP`.
Kinds: DUP_VENDOR, VENDOR_NO_TAXID, VENDOR_UNUSED, MATERIAL_BAD_UNIT, PROG_UNUSED, PROG_YEAR_END, PROG_DYNAMIC, PROG_BREAKS_S4, RULE_VALUE, SETTING_UNUSED, IDOC_DUPLICATE, IDOC_OPEN_ERROR, RFC_DEAD, SOD_CONFLICT, ROLE_UNUSED_TCODE, USER_INACTIVE, PO_OPEN_PARTIAL, GRIR_OLD, INVOICE_DUPLICATE, PO_AFTER_INVOICE, PO_SPLIT, PRICE_AFTER_GR, ADDON_BLOCKER, LEDGER_MISMATCH.
How many are planted, and on which objects, must vary with the seed.

## Areas
Each area is one folder, `areas/NAME/`, owned by one author. `index.js` has a default export with any of these parts. `areas/index.js` calls them in the fixed order finance, logistics, production, sales, projects, controlling, maintenance, legacy.

| Part | What it is |
| --- | --- |
| `customizing(sys, c)` | settings, written straight into the tables. Use `areas/kit.js` (`glAccount`, `t030`, `range`, `put`, `lines`) |
| `master(sys, c)` | master data. Add what the simulation needs to `sys.master.NAME` |
| `jobs`, `jobTitles`, `jobClasses`, `roles`, `tcodes`, `moreTcodes` | people `[job, count, bukrs, werks]`, roles and transactions, same form as in `setup/users.js` and `setup/tcodes.js`. `moreTcodes: { ROLE: 'VA01 VA02' }` adds to an existing role. Users by job: `sys.users.by.JOB` |
| `handlers` | the transactions, `{ TCODE: (ctx, p) => result }`. Two areas must not build the same one |
| `indexes` | `[['TABLE', 'FIELD', ...]]` for fast reads |
| `opening(sys, c)` | the position before 1 December 2024 (documents dated 30 November or 31 March) |
| `history(h)` | plans two years of work. h has `sys, c, q, last, U, m, rng, run(e, tcode, user, params), off(day), workday(day), clock(), plan(from, days, fn, time?), posted(e), mostly(list), later(time), vendors, mats, plantCo, order, group(kind)`. `h.plan(e or date, days, e2 => ...)` puts a step into the queue. `h.q.push(date, time, fn)` does it exactly |
| `early: true` | gives the area `history(h)` before the archive cut-off, so its events before 1 December 2024 run on their own day (goods movements only from 1 November). `h.before.line(source, quantity, orderDate, daysToReceipt, daysToBill)` adds an old purchase order line that the normal history then receives and bills |
| `landscape(sys, c)`, `after(sys, c)` | custom code and interfaces before the history, messages and jobs after it |
| `reconcile(db)` | list of differences in the area's own books, empty when they agree. Part of every check |
| `verify(sys, c, assert)` | rules that must hold after the history |
| `derive(sys, c)` | adds to the answer key. Describe each kind in `areas/NAME/KINDS.md`, same table as `truth/KINDS.md` |
| `tables` | list of tables the read-only RFC user may read |

**Areas meet in the database, as in SAP, not in code.** Sales orders write VBEP and VBBE-like needs, planning reads them; production posts stock to MARD, deliveries take it from there. An area must also run alone: when another area's data is missing, it does less, it doesn't fail.

Shared for all areas:
- `modules/fi-post.js post()` takes vendors (`koart 'K'`), customers (`'D'`, `kunnr`, posting keys 01-19), assets (`'A'`, keys 70 and 75, `anln1`, `anln2`, `hkont` = reconciliation account, `ANBWA`), special G/L (`umskz` with keys 09, 19, 29, 39; account from T074) and orders (`aufnr`, must exist in AUFK with OBJNR). `clear()` takes BSIK, BSID and BSIS items. It writes COBK, COEP and COSP for every line with a cost element (CSKB) and a cost centre or order.
- `modules/mm-inventory.js goodsMovement(ctx, p)` (transaction MIGO): 201, 261, 262 (with `aufnr`), 551, 561, 311, 601 and 602 (goods issue for a delivery, GBB-VAX; pass `vgart: 'WL', blart: 'WL'` and `VBELN_IM`, `VBELP_IM` on the item), 101 and 102 with `aufnr` and without `ebeln` (receipt from a production order, GBB-AUF). Item fields in capitals go into MSEG as they are.
- `areas/co.js`: `coPost()` for costs that move inside controlling (COBK, COEP, COSS), `status()` for JEST, `balance()`, object numbers.
- `ctx.fiscal(bukrs, date)` gives year and period. Never assume V3: company code 3000 has the calendar year.
- `ctx.number(object, nr, { sub, year })`.

Who owns what, where two areas could want the same:
| Thing | Owner |
| --- | --- |
| Customers (KNA1...), F-28, F-32, FD32, F150 dunning, all of SD, sale from company 1000 to 2000 | sales |
| Company code 3000 (Germany, EUR, variant K4, no plant), FB70, FB75, F-47, F-48, F-54, F-29, F-39, F.05, FBV1, FBV0, bank statements, cross-company postings | finance |
| `modules/fi*.js` | finance |
| `modules/mm-*.js`, freight, customs, contracts, batches, physical inventory, plant to plant transfer, warehouse management, quality inspection of purchased goods | logistics |
| Semi-finished materials, BOM, routing, work centres, MRP, production orders, product costing, variances (CO88), inspection of own production | production |
| Assets, internal orders, cost planning, allocations, KO88 (settles any order by its rule in COBRB: KONTY CTR cost centre, FXA asset, SK account) | controlling |
| Equipment, notifications, maintenance orders, employees, time, payroll | maintenance |
| `landscape/*`, `core/dictionary.js` (own tables and own fields), old data and leftovers | legacy |
Order numbers (NRIV object AUFTRAG): 01 production 000001000000-, 02 maintenance 000004000000-, 03 internal 000000600000-. AUFK-AUTYP 10 production, 30 maintenance, 01 internal.

**The past.** The history starts on 1 December 2024. Documents before that are archived: `simulation/past.js` deletes their lines and writes the archive runs (ADMI_RUN, ADMI_FILES), the monthly totals stay. `archived(db)` in `modules/fi-post.js` gives the cut-off per company. Before it, lines may only be less than the totals; after it everything must agree.

**Screens** (`screens/`) and the connector read the database only. Both know tables and views. Personal data is masked in `connector/mask.js`.

Test alone with `node checks/area.js NAME [seed] [days]`, and with neighbours `node checks/area.js sales,production`. Each area has `areas/NAME/check.js`, which runs in under 20 seconds. A build of two years takes about 30 minutes, so keep every area's share small.

## Round 4: the parts a complex ECC has and ours had not (from 23 December 2026, late evening)
New table definitions are in `dictionary/third-tables.json` (427 tables). Tables SAP generates per company go into `dictionary/generated.json` (owner: controlling), missing fields into `dictionary/supplement.json` (owner: finance; others ask the owner in their report).

| Part | Owner | Files |
| --- | --- | --- |
| Project System: customer projects and investment projects | projects | `areas/projects/*`, `screens/defs/projects.js` |
| Profitability analysis (CO-PA), costing-based | controlling | `areas/controlling/*`, `dictionary/generated.json`, `screens/defs/controlling.js` |
| New general ledger with document splitting for some companies, GST fields, old excise data | finance | `modules/fi*.js`, `modules/reports.js`, `areas/finance/*`, `setup/company.js`, `dictionary/supplement.json`, `screens/defs/finance.js` |
| Configured products, make-to-order, sales order stock (E) and project stock (Q), serial numbers, handling units | made-to-order | `areas/production/*`, `areas/sales/*`, `modules/mm-inventory.js`, `screens/defs/production.js`, `screens/defs/sales.js`, `screens/defs/stock.js` |
| Approvals that are waited for: workflow engine with inbox, deadlines and substitutes, release strategies with one to five codes, refusal and rework, new vendors, bank details, parked entries, leave | approvals | `areas/approvals/*` (the head of `engine.js` is its contract: start, ask, decide, `ctx.raise` for events), `screens/defs/approvals.js`, `screens/defs/requests.js` |
| Workflow, attachments, texts, application logs, SAP's own objects in the repository, permission settings, number jumps | technical | `areas/legacy/*`, `landscape/*`, `connector/*`, `screens/defs/system.js` |

**Fixed agreements between them**
- `setup/company.js` gives `c.ledger`: `'classic'` (ravi stays classic) or `'new'`. Nobody else reads it: modules look at FAGL_ACTIVEC-ACTIVE. With the new ledger, totals are in FAGLFLEXT and line items in FAGLFLEXA, and GLT0 stays filled as well (SAP's transition setting). `modules/reports.js` must work for both.
- Posting lines accept `projk` (BSEG-PROJK, internal WBS number, PRPS-PSPNR) next to `kostl` and `aufnr`, and `paobjnr` (BSEG-PAOBJNR). Object numbers: WBS `PR` + PSPNR, project `PD` + PSPNR, network activity `NV` + AUFPL + APLZL, profitability segment `EO` + operating concern + PAOBJNR. finance adds both to `post()` first of all.
- Goods movements accept special stock `sobkz: 'E'` with `vbeln, posnr` (MSKA, MSEG-MAT_KDAUF/MAT_KDPOS) and `sobkz: 'Q'` with `projk` (MSPR, MSEG-MAT_PSPNR), in receipts, issues and deliveries. Valuated stock: EBEW and QBEW. made-to-order adds both first of all.
- CO-PA hangs into billing and settlement through hooks (`hooks` in `fi-post.js`, `areas/co.js`), never by editing sales code.
- Settling to CO-PA: `assignment(ctx, { KNDNR, ARTNR, BUKRS, VKORG, VTWEG, ... }, { vrgng: 'KOAO' })` in `areas/controlling/copa.js` gives `acct`; `coPost` with `to: segmentObject(acct)` writes one COEP line at the sender and a line item in CE11000 (record type C). `field` names the value field (a revenue field turns the sign); without it the transfer structure of the settlement profile decides. A new condition type that posts revenue needs a value field in T258I (`CONDITIONS` in `areas/controlling/copa-data.js`).
- Commitments: COOI is in the dictionary. `areas/controlling/commitments.js` builds its lines for all objects on the last day, and the totals in COSP (value types 21, 22) for cost centres and orders; projects write their own totals.
- Order number ranges: networks 000000900000- (AUFK-AUTYP 20).
- Every new part must leave tables and results of the existing parts valid: `checks/area.js` with all areas for 60 days, then a full build, are the test.

## Round 5: the hard cases (from 23 December 2026)
`areas/edges/` adds what a grown ECC has beyond clean business. `areas/edges/COVERAGE.md` is the list to fulfil: 15 rows, each with things to build and edge cases to hide. One file per row, `areas/edges/NN-name.js`, picked up by itself. It exports the same parts as an area (`customizing master opening history landscape after derive damage verify reconcile handlers indexes tables roles tcodes jobs jobTitles jobClasses moreTcodes`), and one more:

`covers: { build: { 'text from COVERAGE.md': (db, sys, c) => number }, edges: { 'text from COVERAGE.md': ['KIND', ...] } }`. Every build text must count something real above zero. Every edge kind needs at least one answer in every company.

- **Two kinds of work.** *Build* means the thing works or is filled as in SAP: a setting that changes behaviour, a transaction that posts, rows in SAP's tables that agree with each other. *Edge* means a mistake or oddity somebody made, that can be found from the tables alone, by the definition.
- **Kinds.** Define each new kind in `areas/edges/KINDS.md`, under its row. The name must not be used by another area: `| KIND | subproject | Definition | Key |`. The definition must be a rule over tables that gives exactly the answers. **`derive` should work by that rule**, with a query over the finished system, so accidental cases count too. Where two years of normal work would give a flood of accidental answers, narrow the definition. If a kind from another KINDS.md already says it, use that kind instead of a new one, and don't add the same key twice.
- **Look-alikes.** Nearly every kind also gets one or more objects that look like it and are fine, as `KIND_DECOY`.
- **How many, which objects, which people** vary with the seed (`sys.rng.fork('edges/NN/...')`, or `h.rng` in `history`). 1 to 8 answers per kind is a good size.
- **No hints** in the data: words like planted, decoy, duplicate vendor, simulate, answer key fail the check. Texts look like people wrote them.
- **Own objects.** Prefer own materials, vendors, customers, employees and accounts, so the normal work of the other areas keeps its numbers. Stock of the normal materials must never go below zero, only that of your own.
- **Real names only** (rule 2). `dictionary/fourth-tables.json` has 833 more SAP tables. Still missing one? `python3 -I dictionary/fetch.py CACHE_DIR fourth` reads names from the list `FOURTH`; tell the lead, who runs it. Company tables (Z...) belong to row 11's owner, in `areas/legacy/ztables.js`.
- **Unsure about an SAP detail?** Say so in `checks/REALISM.md`, round 5, one line each.
- **Shared modules** may be changed only by the owner named in the task. Keep the tree working after every single edit: others run it at the same time. A change must leave results for all existing callers as they were.
- **Test** with `node areas/edges/check.js ravi NN` (thin mode: full settings and master data, two years with only finance and the hard cases, about 90 seconds), then with seeds `nova` (new general ledger) and `zed`. Run independent checks at the same time, at most four per person. `ECC_AREAS=... node checks/area.js` is for the interplay with normal work.
- Speed: a real build has 200,000 steps. Nothing slow per posting line, no query without an index inside a loop.

## Round 6: as close to a real ECC as we can get (from 24 December 2026)
This system is the source system for the tool, because there is no real one. Round 6 closed the gaps between it and what a tool finds in a real ECC. Rules that stay:

| Part | Files | What everybody has to keep |
| --- | --- | --- |
| Everyday transactions | `areas/office/*` | New master data, prices, reservations and cancellations are written by transactions, with change documents |
| How people fill fields | `areas/habits/*`, `modules/habits.js` | The day of the last change is set where the change document is written (`changedOn` and `CHANGED_ON` in `core/system.js`), so change master data and documents with `ctx.changeDoc` |
| What every SAP system delivers | `areas/delivered/*` | A new value of a coded field has to be in the domain's list or in `KNOWN` of `values.js`, with the reason. `sorting.json` says why a table is empty |
| Messages | `landscape/messages.txt`, `checks/messages.js` | Every `ctx.error` uses a number and text of that list |
| Getting data out | `connector/{bapi,odp,readers,interfaces}.js`, `landscape/extractors.js` | Function modules have SAP's names, parameters and exceptions |
| Fields | `dictionary/fifth-fields.json` | Comes from `dictionary/fetch_fields.py`, not edited by hand |

`delivered` is always the last area, because it derives check tables from the data of all others.

## Round 8: problems that cross areas, and fraud somebody hides (from 24 December 2026)
`areas/chains/` holds them, one file per topic, `areas/chains/NN-name.js`, picked up by itself. A file exports the same parts as an area, plus `kinds: ['KIND', ...]` and, where no look-alike makes sense, `noLookAlike: ['KIND']`.

- **An answer has a chain.** `sys.truth.push({ kind, sub, key, chain, amount, fact, note })`. `key` is the cause, the object somebody has to correct (for fraud: what the definition says). `chain` starts with the cause and lists what carries it on in time order, each step as `TABLE:KEY/KEY` with the first key fields after the client, for example `STPO:M/00001234/00000002`, `BKPF:1000/5100000206/2025`. At least three steps, in at least three areas where the kind says so. At most 40: the definition says which ones belong to it (for example all production orders that used the wrong part list, and the settlement of each). `amount` is the damage in company currency, by the rule in the definition.
- **It really happens.** The cause is a wrong entry made by a transaction or a wrong setting. Everything after it comes from the normal transactions that work with the wrong value. Never write the consequence by hand.
- **`derive` works by the definition**, with queries over the finished tables, so accidental cases count too.
- **Ordinary explanations exist.** Look-alikes have the same symptom and a proper reason that can be seen in the tables (a change document, an approval, a contract, a cancelled document, a season).
- **3 to 8 answers per kind** in every company, spread over the two years and over people and plants. Never fewer than 3.
- Definitions go into `areas/chains/KINDS.md`, a section per builder. Test: `node areas/chains/check.js SEED NN`.

## Round 9: the large company (from 25 December 2026)
`node cli.js build ravi --scale large` builds the same company with sixteen more plants, into `systems/ravi-large`. The code is `areas/group/`, one file per topic, `areas/group/NN-name.js`, picked up by itself, with the parts of an area. Without the option every part returns at once: **a normal build stays exactly as it is**, row by row.

- **The plan** is `areas/group/plan.js`: number, town, kind (`factory`, `dc`, `service`) and weight of each plant. `ECC_GROUP=2` builds a small part of it for tests.
- **What the topics share** is `sys.group`. Each builder fills his part and may add fields, but not rename these:

| Field | Shape |
| --- | --- |
| `plants` | the plan, plus `lgort: { raw, fin, spare }`, `prctr`, `kostl: { make: [...], store, office, repair, sales }`, `vstel`, `centres: [{ arbid, arbpl, kostl, lstar }]`, `users: { planner, scheduler, warehouse, operator, qa, buyer, requester, maintenance, sales, shipping, planthead }`, each a list of user names |
| `vendors` | `{ lifnr, name, group, waers, zterm, taxCode, webre, regio, from, werks: [...] }` |
| `materials` | `{ matnr, werks: [...], type: 'FERT'·'HALB'·'ROH'·'VERP'·'ERSA'·'HAWA', txt, meins, matkl, price, level, lot, plnnr, bom: [{ matnr, menge }] }` |
| `sources` | `{ matnr, werks, lifnr, netpr, peinh, plifz, infnr, mwskz, weight }` |
| `customers` | `{ kunnr, name, vkorg, vtweg, spart, zterm, regio, werks, share, limit, pay: { late, spread, short } }` |
| `goods` | what a plant sells: `{ matnr, werks, vkorg, price, cost, meins, weight }` |

- **Own number blocks and own objects.** Nothing of the normal company is changed or used up: its materials, suppliers, customers and stocks stay for its own work. The new plants may deliver to each other.
- **Everything through the transactions**, as in the normal plants. Master data and settings may be written straight into the tables, as `setup/` and the areas do.
- **Problems** come in two ways: the definitions in the `KINDS.md` files are general and find the cases in the new plants too, and the topics 21 to 29 cause problems there on purpose. The answer key covers all plants.
- Test: `FAST=1 node areas/group/check.js ravi 60 2` (one or two minutes), then without `FAST`.
