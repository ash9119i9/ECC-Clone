# How close is this database to a real ECC 6.0?

## Round 9: the large company (25 December 2026)

`--scale large` adds sixteen plants to the normal company: eleven factories, three distribution centres and two service plants, all in company code 1000. They work through the same transactions as the normal plants. This section says what they lack or simplify, and what was written from memory.

### Plants, people, payroll, maintenance and fixed assets

**From memory, not looked up**
- Postal codes, dialling codes and names of the industrial estates of the towns are close to the real ones, the house numbers are invented. The names of the people fit the region.
- One GST registration for each state (J_1BBRANCH). The section code for tax deducted is still one for the whole company. Two plants in the same state share one business place.
- Values of T161V and T161W for stock transfer orders, the codes of the sales offices, the unloading and transport zones.
- Professional tax follows the table of Maharashtra for everybody. In reality each state has its own, and some have none (Haryana, Punjab until 2018, Rajasthan).
- State insurance and provident fund: the prefixes of the offices look right, the numbers behind them are invented.

**Simplified on purpose**
- The new plants have four payroll areas (RW west, RS south, RN north, RE east). SAP splits one posting run over several documents when it gets too large. Here one run makes one document, and a document can have at most 999 lines. One area for 2,000 people and 160 cost centres would break that limit.
- The plants came into this HR system one after the other in 2023. That is why their personnel numbers lie together and older records were entered on that day.
- Users of the new plants stay for the whole two years. Only people without a user join and leave.
- Leave of the new plants is typed in by the HR department. Nobody there uses the portal for it.
- Maintenance has about one order for each factory and day. A real factory of 200 people would have more.
- Work by service firms is paid as an overhead and is not on the maintenance orders.
- Fixed assets of the new plants: the central asset accountant keeps all of them, the plants have none of their own. Bills for assets come from the suppliers that the normal plants use.
- An asset that moves to a plant in another state gets a new place and cost centre only. In reality GST needs a tax invoice between the two registrations.
- Machines that have an equipment record are not moved between plants. What is moved are vehicles, furniture, computers, office equipment, tools and racks.
- The names of the plants' buildings and the values of land and buildings are guesses that fit the size of the plant.
- A bill for assets carries the plant on its asset lines (BSEG-WERKS), so that the tax goes to the business place of that plant. From memory: whether SAP fills this field in F-90 by itself was not looked up.

### Suppliers, customers and materials

**Well known (public SAP help, table browsers such as se80.co.uk / leanx.eu, everyday use)**
- Tables and fields: LFA1 LFB1 LFM1 LFBK BNKA LFBW ADRC, KNA1 KNB1 KNVV KNVP KNKK KNMT KNVI, MARA MAKT MARM MARC MARD MBEW MLAN MVKE, MAST STKO STPO STAS, MAPL PLKO PLPO PLAS, MKAL, EINA EINE EORD A017 KONH KONP, KEKO KEPH.
- PIR category 0, source list with fixed supplier (FLIFN), price control S for made goods and V for bought ones, price unit PEINH, MRP types PD / VB / ND, lot sizes EX / FX / W2 / MB, special procurement key in MARC-SOBSL with T460A, plant transfer = procurement type U in T460A.
- GSTIN = 2 digits state + PAN + entity number + Z + check character. Ours have the right shape and on purpose a wrong check character, so none can be the number of a real firm.
- IFSC = 4 letters bank, a zero, 6 characters branch.
- Opening: 561 for stock, clearing account against ledger account; open items by F-22/F-27 (customers) and FB60/FB65 (suppliers), one line per bill with its own due date.

**From memory, not checked against a source**
- Procurement keys 'PA', 'PB' … for transfer from another plant are our own (customer) keys. SAP delivers '40' as the example; a company with several supplying plants makes one key per supplying plant.
- HSN codes per kind of goods: chapter level is certain (72/73 steel, 84 machines, 85 electrical, 40 rubber, 32 paints, 48 cartons). The last four digits were picked from memory of the tariff.
- 12 % or 18 % for cartons (4819): both appear in real info records of 2023 to 2025 because the rate depends on the kind of box. Our data has both.
- Prices of steel, bearings, motors, castings and panels: order of size of the Indian market of 2023/24, estimated.
- Number intervals: own external intervals for the new plants in the same number range objects (KREDITOR, DEBITOR, MATERIALNR). Common after a carve-in of plants, the exact limits are ours.
- Payment behaviour, share of unused records (5.5 % of suppliers, 5 % of customers, 2 % of materials) and of double suppliers (1 %): plain estimates, no source.
- Material status in MARC-MMSTA for a blocked part: key from the existing customizing of this company.

**Left out on purpose**
- Duty conditions for imported goods (group ZIMP): the info records hold the price in foreign money only.
- One production version per product. A second version with other lot size limits would be normal for perhaps one product in ten.

**Quality (added later)**
- Inspection types 01 (goods receipt for a purchase order), 03 (in production), 04 (goods receipt from production), QMAT, plan type Q, QPMK, PLMK: well known.
- Characteristics and tolerances (run-out 0.05 mm, noise 68 to 78 dB, paint 80 micron) and the shares (60 % of the products, 30 % of the machined parts, 6 to 10 raw materials a factory): estimates from memory.
- Opening stock: products 20 to 38 days of use, raw parts 32 to 52 days plus long delivery times. About 90 days of cost per factory, usual for machine builders as far as remembered.

### Buying and production

- **Two ways to an order.** Parts of parts lists come from the planning run (MDBT once a week per factory, requisitions with ESTKZ B, one order per supplier on Monday). Everything else is ordered at its reorder point, twice a week per plant. A real company would often use ME59N for the first way; here a buyer writes ME21N with reference to the requisition.
- **Shares** (late, partial, missing, changed, disputed) are those of the measured company (simulation/calibration.json), for the orders that don't come from the planning run, as checks/measure.js counts them. Orders of the planning run are calmer: 7 % come in two parts, 8 % of the bills have another price.
- **Reorder points** follow the sales plan first and after two months what really left the store. SAP does this with the forecast (MP38 and automatic reorder point, MRP type VM). Here MARC-MINBE is not rewritten, so a real planner would see an older number there. Our own simplification.
- **Overheads of an order.** Each new plant has its own cost centres for the overhead rates. In SAP the credit key of the costing sheet holds one cost centre per valuation area; here the plant decides. The split 41/26/19/14 between maintenance, quality, planning and tools is invented.
- **Month end** runs for all new factories together in the night of the 1st: CO43, KKAO, KKS1, CO88 with a list of plants. In SAP these are variants per plant or the schedule manager. From memory.
- **Shop floor.** Machines have a limited capacity per shift and an order waits until its parts are there (missing parts check). After some days the scheduler makes the lot smaller (CO02). Orders that wait longer than about six weeks are deleted.
- **Scrap** is about two pieces in a hundred over an order, half a piece in a hundred for finished products. From memory of machine shops, not measured.
- **Stock counts** are cycle counts of one store a month and a larger one in March. About eight counted items in a hundred differ, by up to 3.5 %. From memory.
- **Departments** fetch what they need once a week with movement type 201, without a reservation. Real plants use reservations (MB21) for a part of it.
- **Not there in the new plants:** subcontracting, batches, make to order, co-products and serial numbers in production. They exist in the normal plants only.
- **Forecast.** MP38 runs monthly for each factory and counts sales and transfers. The planner never goes below nine tenths of the sales plan (own rule, field KOPRW, as a corrected value in MP30 would do), otherwise a month with missing parts would lower the forecast and then production.
- **Planning horizon** of the weekly MDBT is 26 weeks here, not the whole horizon, to keep the run short. Safety stocks and delivery times are written once at the start (9 days of need for own parts, 14 and more for bought ones) and not kept up by anybody.
- **Late deliveries.** About six lines in a hundred outside the planning run come 20 to 45 days too late. Invented so that the measured share within 34 days (90 %) fits.

### Selling and money

- **Transfer between two states with tax.** Both plants belong to company code 1000 but have a GSTIN per state, so the transfer is a taxable supply (IGST). Inside a state nothing is taxed. In a real system the sender makes a tax invoice from the delivery (SD billing for a stock transport order, or J_1IG_INV) and the receiver books the input tax with J_1IG_INV as well. Here both sides are plain G/L documents (FB50): sender 175090 to 175012, receiver 154012 to 175090, the invoice number in the reference and the purchase order in the assignment, cleared every month by F.13. From memory, not checked against a system. The amounts and the tax that is paid on the 20th are right, the billing document is missing.
- **The value of a transfer** is the standard price of the goods moved. A real company often invoices at cost plus ten percent. From memory.
- **Goods go in two steps** (351, then 101) without a delivery, as between the two old plants. Most real distribution centres use a delivery (movement type 641).
- **Repairs** are normal orders with labour hours and spare parts, blocked for billing until the machine is ready. SAP also has a repair order of its own (RAS) with the customer's machine in special stock. That is missing.
- **Customer money on the statement.** About two customers in five are found by the statement (FF_5) by the invoice numbers in the text. The others are typed in with F-28. The external code NCOL for money of customers is invented: every Indian bank has its own.
- **Dealer incentives** are set aside every month and given as F-27 credit memos every quarter. SAP would use rebate agreements (VBO1).
- **Orders by message.** Only the five largest makers of machines send their orders by EDI; about one customer in five uses the dealer portal, the rest call, write or mail.
- **Cash credit.** The large company uses the same cash credit and the same rules as the normal one, with limits that grow with the weight of the new plants (areas/controlling/history.js). A real company of this size has several banks; here the new plants use the bank account of company code 1000.
- **Number of machines.** The machines of a work centre are counted from the plan: minutes of the routings times what is sold in a month, two shifts, 60 % use (areas/group/machines.js). The 60 % are from experience, not from a source. A real plant would also send work out or run a third shift.
- **Dividend.** It grows with the weight of the new plants (areas/finance/duties.js), about 16 M rupees a year per weight 1, so that the money doesn't pile up. The share of the profit is a guess.
- **Dear products.** A factory whose products are all expensive (boilers) gets shorter orders and a few more of them, so that every plant sells the same amount per weight.
- A haulier works under a framework order for half a year. While the next one waits for its release, no freight can be posted for his lorries, and after five weeks nobody tries again. When a top approver is away for months, the substitute may not approve twice, so several hundred shipments stay without costs (SHIPMENT_NO_COST). In reality somebody would push such a contract through sooner.

### Overheads and the problems of a group

**What is there**
- Overheads of the new plants (21-overheads): electricity from the board of each state with a summer peak, rents, guards, phones, canteens; key figures KB31N (heads, space, phones, computers, meter readings), cost plan KP06/KP46, distribution of power (KSV5) and assessment of the service cost centres (KSU5) by plant on working days 6 and 7.
- Fourteen kinds of problems that only a group with many plants can have (22 to 25, definitions in areas/group/KINDS.md). Each starts with one wrong entry in a transaction and goes on for weeks: receipts, bills, issues, payments follow from it. Every kind has look-alikes with an ordinary reason.
- A tool that compares plants finds them; a tool that looks at one plant sees nothing wrong.

**From memory, not from a public source**
- Tax on transfers between states (IGST, distinct persons under one PAN) is posted by hand on a transit account with the material document as reference; in many companies this comes from an add-on.
- That the same bill in another way of writing (INV/24-25/7296, INV7296) passes the check for double invoices: message F5 117/M8 462 compares XBLNR as it is typed, with company code, date and currency.
- That the assessment of a month which was forgotten is taken up by the next run only when the cycle is cumulative (T811C-KUMUFLAG).
- Profit centre of a sale: from the material in the delivering plant (MARC-PRCTR), without substitution.
- Shares: how often such mistakes happen in a group is a guess (3 to 6 of a kind in two years).

**Simplifications**
- The shared electricity board is one supplier for each state; a real board has one consumer number per meter.
- The look-alikes are fewer than in real life, where nearly every hit of a simple rule has an ordinary reason.
- Excise registration before July 2017 (J_1I tables) exists for plants 1010 and 1020 only, not for the older ones of the new plants.
- The large company's own programs (stock file for the outside warehouse, open receipts) still run for plant 1010 only: the warehouse firm serves that plant.

## Round 8: problems that cross areas (24 December 2026)

`areas/chains/` hides problems whose cause lies in one area and whose damage shows in others, fraud over months, and problems that hide each other. The answers name the cause, the chain of documents and the amount. The gaps of the earlier rounds that could be closed safely are closed.

### Chains that start in the factory (topics 11 to 15)

True to SAP as far as known from public sources: the tables and fields the chains run over (STPO, STAS, PLPO, COST, MARM, EINA, QAMR, QAVE, MCH1, SER01, SER05, OBJK, JCDS, MHIS, QMIH, AFKO, VBFA, KEKO), the movement types (101, 201, 261, 321, 451/453, 551), the order of the steps, the settlement of production differences.

From memory, please check against a real system before relying on it:
- CS02: a change of the base quantity (STKO-BMENG) and an item that ends (STAS-LKENZ) or starts are kept as one change document of the parts list. The exact split over CDPOS rows of a real system is not known.
- KP26 writes no change document here (a real system keeps plan line items, if they are switched on). A slip in an activity price can only be seen in COST itself and in what follows.
- IP02 locks a plan: MPLA-LVORM ("locked against calls") and the system status I0320 on the plan. A real system keeps the deletion flag and "inactive" apart.
- IP10 skip: who skipped a call and when stands in MHIS-FIXDU and FIXDA. The values of the other status fields of a skipped call (TERMK, TSTAT) are left empty.
- ILOA-PPSID (the work centre of a machine) is filled only for the ten to twelve machines of topic 15. The other machines of the plant don't name their work centre.

Simplified:
- The bought parts of these cases lie in a storage location of their own (1010/0006 "Line store"), so counts and normal issues don't touch them.
- A cost estimate is made for one product on a date nobody else uses, because CK24 takes all estimates of a date.
- The count difference is posted as counted; nobody counts wrong in these cases.
- A complaint of a customer is only seen in the return or credit request (order reason 101) and sometimes an internal notification Q3. There is no Q1 (customer complaint), because the system has no such notification type.
- The credit for a late delivery is a credit memo request with order reason 105 (goodwill) and a customer reference such as "LATE 4711". There are no contracts with penalties behind it.
- The supplier's credit for a bad batch is a vendor credit memo without order (F-41); batch and notification number stand in its text.
- Finished products that are bought outside have procurement type X; there is one supplier with an info record for each.

### Chains that start in trade, finance, interfaces or people (21 to 26)

What is like a real system
- One wrong entry stands at the start (TCURR, EINE, MLAN, KNA1, KNB1, KONP, CSKS, a fixed key figure, PA0001, PA0014, AFRU, or messages that fail). Everything after it is made by the normal transactions and runs: receipts, bills, payment run, dunning, payroll, assessment, credit and debit memos. No row of a consequence is written by hand.
- The cause is put right later, but documents that exist already keep their values. Some cases are never put right.
- The later correction, where there is one, happens the way a company does it: credit memo, KB11N, a new info record price, a rate typed again.

From memory, please check against a real system
- OB08 as the way the rate is typed in, and the program name in its log.
- The wording of message M3 897 (locked material) in the status of a failed message.
- KS02 lets the profit centre be changed though the cost centre has postings. In a real system this is a warning or an error, by the settings of the controlling area.
- GST: a wrong rate on a supplier's bill, and IGST instead of CGST and SGST, as things that must be put right in the return. The rates (18 and 12 %) are those of the simulator for the years 2024 to 2026.

Simplified
- The entry of a key figure (KB31N) writes no line items (COEPR). A wrong figure is therefore found in the totals (COSR) and in the header of the entry (COBK).
- The cost estimate and the settings of the margin report are changed directly with their change documents, because KKS02 and KE52 are not among the transactions.
- The suppliers, customers, machines and cost centres of these cases are their own and do little else, so their accounts are quieter than real ones.
- In the thin build the topics run the payment run, the assessment and the payroll of their payroll area (RP) themselves, when nobody else did.
- Tax codes G2 and H1 exist only with CGST and SGST, so suppliers from other states never have a reduced rate.

### Fraud hidden over months and several people (31 to 37)

Realistic
- Every step is a normal transaction by a user who has the role and is at work that day. Nobody in the data says that something is wrong.
- The people who do it are never new or leaving staff, so a pattern does not break off by itself.
- Around each case stand ordinary documents: other suppliers with monthly bills, other issues from the same shelf, other customers with receipts.
- Traces wander. The supplier portal changes telephones and a returned payment changes bank accounts, so a link between a supplier and an employee may be visible only in the change documents (CDPOS).

Simplified
- Year end: bills that were kept back are entered after the year end with an old document date. They are not parked across the year, because FBV0 refuses another fiscal year here.
- Costs at the year end are judged per area of the cost centre hierarchy (CSKS-KHINR), not per company. A large company would look at profit centres or plants.
- Billing before the goods issue works only with order-related billing. An invoice from a delivery without goods issue is refused (VF066), and VL09 is refused after the invoice (VL186), so these two ways are not built.
- Repairs reach the asset through account 199990 and ABZON, not through an order that is settled again.
- The value of overtime is the monthly basic pay / 208 x 2 per hour. No other wage types are counted.
- A pair counts as one hand from 4 evenings and 5 bills on, when at most 300 seconds lie between the last entry of the first name and the posting of the second. SM20 terminals are not compared.
- The thin build runs the monthly payroll and the depreciation of the old year itself when topics 35 or 36 need them and nobody else did.

From memory, not looked up
- The role Z_MM_STOCK_DEPUTY and its authorisations are invented; the authorisation objects (M_ISEG_WIB, M_ISEG_WZL, M_ISEG_WDB, M_MSEG_BWA, M_MSEG_WWA) are from memory.
- Receipt texts such as "NEFT <name>" and receivers such as STORES or SELF follow common habit, no source.
- The order type ZVF and item category ZVFN (a copy of TAN with FKREL B) are invented. That cash sales (BV, item category BVN) are billed from the order and still delivered is from memory.
- The role Z_SD_DOWN_PAYMENT (F-37 for billing clerks) is invented. F-37 as a noted item (UMSKZ F, BSTAT S) follows what the project area does.
- KNA1-KONZS as the group key and KNA1-KNRZA as the other payer, used for honest look-alikes of lapping.

### Several problems on one document (41 to 46)

What is like a real system
- All documents come from the transactions that exist already (ME21N, ME22N, ME12, ME31K, ME32K, MIGO, MIRO, MR8M, MRBR, MI01/MI04/MI07, MR21, FB50, FB60, F-41, FB08, F-44, F-48, F-54, F110). No row of a consequence is written by hand.
- Two errors that cancel out pass MIRO, because the tolerances look at each item and both items stay inside them.
- The check for double bills compares company, supplier, reference, date, currency and amount. Another spelling, company, currency or supplier number gets past it.
- A reversed bill that was already paid leaves an open debit on the supplier. The payment run sets it off against the next bills. Without next bills it stays.
- A bill at the right price after MR21 changes the stock a second time, because the bill always corrects the difference between order price and bill on the stock that is there.

From memory, not confirmed in documentation
- The release of a price block is found in the change documents of class INCOMINGINVOICE (RSEG-SPGRP). The class exists in the simulator already; F only reads it.
- MIRO without goods-receipt-based invoice verification accepts a quantity above the receipt and blocks only above tolerance DQ.
- An order against an ended contract gives a warning, not an error (ME 876), as the simulator had it.

Simplified
- The suppliers of these cases do little else, so their accounts are quieter than those of real suppliers.
- Bills shared by two companies are entered once in each company, not with a cross-company document.
- The amount of BILL_TWICE_ELSEWHERE is in the currency of the company of the second entry (EUR for 3000).

### Rare kinds more often

- The rare kinds now come 6 to 12 times where a pump maker of this size can believably have them so often. The answer key is still made by the rules over the finished tables; only the amount of business behind them grew. `checks/RARE.md` has the counts and the reasons for the kinds that stay below 6.
- **More faults than a real company of this size.** Six to twelve cases of every kind in two years is a dense mix, made for learning. A real company has a few kinds often and most kinds never.
- **From memory, not looked up:** the message types with change pointers besides MATMAS, CREMAS and DEBMAS (BOMMAT, INFREC, COSMAS, COND_A), their function names `MASTERIDOC_CREATE_SMD_*` and which fields they watch (TBDA2, TBDME); the names of the SAP programs in the unlogged changes; the field values of the derived roles (AGR_DEFINE-PARENT_AGR, AGR_1251-MODIFIED).
- **Run ID of a pay correction** (REGUH-LAUFI, 6 characters): payroll area, month and a letter or digit. Which characters SAP picks here was not checked.
- **Simplified:** the wide support roles hold only the objects that make them wide; a real one has hundreds of lines. The external helpers with SAP_ALL only show usage counts of a few system transactions.

### Known gaps closed

**Confirmed on public pages**

- Kinds of loan payment 0050, 0100, 0120, 0150, 0200, 0250, 0300, 0700, 0730, and that they are subtypes of infotype 78 although they are entered on a tab of infotype 45; 91xx and 92xx for own loan types, repayment type I and A (help.sap.com, SAP Library "Loans"; sapdatasheet.org, IMG activities OHAWDL031 to OHAWDL037).
- Field lists of MAKV, MAKZ, TSC0*, HUMSEG, PA0078, T506* (sapdatasheet.org).

- TKB1A-ABAUP (settlement to order item) with domain ABREMPKZ: blank not allowed, 1 optional, 2 required (sapdatasheet.org). The profile FERT has 1.
- Infotype 0078 is called Loan Payments (help.sap.com). Its dialog module and structure in T582A follow the pattern of the other infotypes.

**Checks of co-products**

- Cost and ledger are compared per order, because the ledger line has no field for the order item. Item by item, areas/production/books.js checks three things: each share document follows the settlement rule of the order, the items together got what the order had cost by then, and output per item agrees with the ledger line of its material. A wrong rule passes on purpose, that is the hidden kind COPRODUCT_SPLIT_WRONG.
- An order with co-products settles nothing to a material itself. Its costs wait for CO8A or CO8B.

**From memory**

- Handling units: object number HU + VENUM, object type HU, the number of status I0511, the texts of the statuses.
- Co-products: object prefix OP for the order item, business transaction KOAO for the preliminary settlement, program and job names of CO8A and CO8B, AFPO-OBJNP filled only where the order has co-products, equivalence numbers taken as shares of the cost of the whole lot.
- Loans: the instalment pattern in T506D (first period 01, every period), PA0078-OBJID as the sequential number of the loan. PA0078-PRIOD is empty, its meaning was not found. The wage types SAP uses for loan payments (T506W) are not set up.

**Still open**

- The generated tables of profitability analysis are not in TADIR: no public page says which package they get.
- Loans carry no interest, and there is no tax on the advantage.

## Round 7: approvals (24 December 2026)

`areas/approvals/` runs SAP Business Workflow live: the work item is there before the decision, the document waits, and a person with the right to do so decides, a substitute when that person is away. Before, the workflow tables were written after the two years from the finished documents, with at most two levels.

### Engine and buying

#### Follows public sources (sapdatasheet.org, pages opened)
- Domain FRGWF: blank no workflow, 1 role resolution with group, code and plant (T16FW), 9 user exit. Domain MEPROCSTATE: 01, 02, 03, 04, 05, 08 (rejected).
- Numbers and texts of the messages used: 01 124, WL 263, 712, 718, 721, SWF_RUN 621, 808, ME 103, 107, 241 (message classes on sapdatasheet.org).

#### From memory, not confirmed by a page
- Templates WS20000075 family: WS90000012 stands for the company's copy of the purchase order release, WS20000078 (scheduling agreement), WS20000079 (contract), WS00000038 (requisition item), WS20000077 (requisition as a whole, copied to WS90000015); tasks TS20000166, TS20000168, TS65400035, TS00007986, TS00008018; roles AC20000027, AC00000148, AC00000168.
- One workflow instance per release code, started by RELEASESTEPCREATED of BUS2012, 2013, 2014, 2009, 2105; RELEASED, REJECTED and SIGNIFICANTLYCHANGED end items through SWEINSTCOU.
- Deadline status 8997 (requested end passed) and 8998 (latest end passed). Three attempts to open the domain page failed or gave nothing.
- Methods in SWWLOGHIST (SWW_WI_CREATE and so on), HRUS_D2 as the table of active substitutes, SWWORGTASK as the agents and SWWUSERWI as the inbox.
- Refusing a purchase order in ME29N (EKKO-PROCSTAT 08, codes taken back) and a requisition in ME54N (EBAN-BANPR 08). After a refusal nobody can release before the document is changed.
- T16FB-TLFAE as the tolerance for a higher value, KZFAE 4 and 6. EKKO-RLWRT is the value at the last release.
- PROCSTAT stays 03 while some of the codes are given. The domain also has 04 (partially released); we don't know when SAP sets it.

#### Own choices, different from a real system
- The agents of the cost centre code (T16FC-FRGWF 9) come from CSKS-VERAK_USER, as the company's exit would do. If an order has several cost centres the person of each gets the item, and the first who decides ends it.
- The escalation adds the superior as a second agent, the first one keeps the item. Many companies forward it, many only send a mail.
- RSWWDHEX runs every 90 minutes, but only the runs that find something are carried out one by one. The others only count as use of the report.
- Reminders and escalations go out as SAPoffice mails to the inbox in the system, not to the outside.
- Waiting time: the whole release takes one draw of the measured distribution, two with the finance director, shared among the codes. So five levels do not take five times as long. 1.8 percent of the items lie 8 to 15 days longer.
- The share of refused orders (about 3 percent of all decisions on purchase orders in a build of 330 days) and the reasons are guessed. The real log has no refusals to measure.
- Limits of the cost centre, of the managing director (3 times the second limit) and of company code 2000 (0.6 of the first limit) are own rules, computed from the two limits of the company.
- One hole per system in the classification (a value range, a document type or a plant), set on purpose.
- Work items ended for 400 to 540 days are archived: rows deleted, ADMI_RUN and ADMI_FILES filled, the archive file itself does not exist.
- The event trace SWELOG only has the last days, as in a system where it is switched on for a search.

### Suppliers, journal entries, leave

#### Follows public sources
- Dual control for vendors (T055F, LFA1-CONFS, LFB1-CONFS, FK08/FK09): a change of a sensitive field is stored at once and only marks the vendor as not confirmed. Refusing undoes nothing; somebody has to change the value back. The one who changed it can't confirm it (F2 365). Only the automatic payment run and printed cheques are blocked, a payment by hand still works. (masteringsap article on dual control; KBA 3557252, 2905491, 3404779, 1700712)
- Parked entries: WS10000051 is the frame, WS10000052, 53 and 54 are the release over one, two and three levels, triggered by FIPP CREATED; settings in OBWA, OBWE and OBWF; account assignment WS10000055. (help.sap.com 4.6C and ME60 pages, sap-wug)
- Leave: WS12300111 with TS12300097, report RPTARQPOST, the statuses SENT, APPROVED, REJECTED, POSTED, WITHDRAWN. (help.sap.com, SAP community pages)

#### From memory, not confirmed by a page
- CONFS codes 1 (to be confirmed) and 2 (refused); UPDAT and UPTIM are the day and time of the confirmation; new vendors with bank data need a confirmation too; activity C8 for confirming.
- FK08 writes its change to CONFS as a KRED change document.
- Reasons 033 (not confirmed) and 035 (refused) in the F110 exception list (REGUP-POKEN): by analogy with messages FZ 533 and 535.
- Class names CL_PT_REQ_*, REQUEST_TYPE ABSREQ, OPERATION INS, one version per status, the XFER events, short type PTREQ in SWW_CONTOB, the service name PT_ARQ_REQUEST_EXECUTE in the usage data, transaction PTARQ.
- Programs and screen numbers of FK08, FK09 and FV50. The release data of VBKPF is gone after posting.

#### Own choices, different from a real system
- WS90000021 (new vendor, 3 steps) and the tasks TS9000004x for parked entries are a customer's own ones. A fourth level for entries is an own extension: the delivered frame has three.
- FB50 is not limited by the release: only parked entries need one. That is the gap REFUSED_ENTRY_POSTED uses.
- Agents of the release levels hang in HRP1001 in one direction only (RSIGN B, SUBTY B007), with 'FR' as the type of the release object; T778O has rows for FR, AG and TS for that.
- VBWF06 is not a work item of its own, the levels hang directly under the frame.
- TVARVC ZHR_LEAVE_LEVEL2_DAYS (from how many days a second level decides) is an own setting.
- Leave only exists as a request for employees with a user and a superior; the others are entered by HR as before.
- In the quick mode (thin) the people history doesn't run, so there are no leave requests.
- Work item texts name the employee number, not the person.

## Round 6: as close as we can get (24 December 2026)

There is no real ECC to compare with, so this system is the source system. This round closed gaps between it and what a tool finds in a real one. "Measured" means counted in the two-year build of Ravi Pumps.

| Gap | Now |
| --- | --- |
| Standard fields missing in the main tables | 1,469 fields in 65 tables added from a second public source (`dictionary/fifth-fields.json`). In the 137 tables both sources have, no type and no length differs |
| Fields nobody filled | `areas/habits` fills them the way clerks do: often, seldom or never, and old records worse. Examples for 60 days: MARA 48 to 63 fields in use, KNA1 35 to 48, LFB1 15 to 26, EKPO 72 to 83 |
| Day of the last change empty on documents | Set with every change document |
| Transactions people use every day | 63 more, 323 in all: new vendors, materials (several people, one view each), info records, prices with periods, bills of material, routings, reservations, parked bills, cancelled receipts, failed goods movements in COGI |
| No change documents for addresses and prices | Classes ADRESSE and COND_A |
| Tables that every SAP system delivers were empty | 147 tables added, 138 of the empty ones filled. 1,034 of 2,939 tables are still empty; `areas/delivered/sorting.json` says why for each |
| Dictionary in the system | 21,915 data elements, 6,210 fixed values, 13,995 foreign keys, with SAP's labels, so a tool can read what a code means |
| Wrong coded values (`facts.md`) | All 32 are corrected. `areas/delivered/check.js` now compares every coded field (about 10,000) with SAP's list of values and fails on a wrong one. Measured: 9,983 fields, none wrong. The exceptions and their reasons are in `values.js` |
| Message numbers | All 922 uses have SAP's number and text (`node checks/messages.js`) |
| Ways to get data out | 66 remote functions instead of 19: 31 more BAPIs, table readers, IDocs, and 27 delivered DataSources with deltas (`--odp 1`; off by default, because SAP note 3255746 doesn't permit them to other programs) |

### Still open

**Values and tables**
- Of the empty tables 684 are rightly empty for this company. About 340 should have rows, but their content is not public.
- Fixed values cover 3,244 of 6,530 domains. DD09L follows SAP's general rules, not its own value for each table. REPOSRC has the head of every program but no source text.
- Empty among the added ones: PAHI, TMC5, T035D, J_1ITAXIND, VETVG. T004F has the field status groups without their settings.
- Business transactions KKP1 (planned costs of an order) and KAEP have no public text. KKP1 may be the wrong code.
- LIS: S011, S021, S026 and S039 are recounted from their documents. S006, S013 and S022 are switched off.

**Our own choice, not measured in a real company**
- How often a field is filled, and how often each everyday transaction happens: about 11 new suppliers, 17 new spare parts and 2 new products a year, one bill in 28 parked, one order release in five by ME28.
- The German service business is scaled up in companies where it would not earn its costs.
- ME91F sends one reminder step per run and leaves out lines later than 60 days.

**From memory**
- Which message SAP gives in which situation. 11 situations have no fitting message and use `00 398`; about 20 weak matches are in `messages.md`.
- BAPIs: authorization objects, which message they choose. DataSources: selection fields, delta types, packing of `ET_DATA`.
- RBKP-RBSTAT 2 for a deleted parked bill, EKBE rows with VGABE P, class BELEGV, the keys of COND_A, numbering of AFFW-WEBLNR, that a new address is logged in ADRESSE.
- MKPF-LE_VBELN, BKPF-XRUEB, BSEG-XRAGL, RBKP-WWERT, that clearing and dunning set BKPF-UPDDT, AUFK-SCOPE OC for networks, VORGZ and SICHZ 0 on orders without float.
- Letters and numbers in TPFHT, MSTA, DBSTATC, REORGJOBS, TSP03C, QSENDDEST, RZLLICLASS; names of the time zone rules except P0530; texts of sort keys, planning levels and departments.

**Not there**
- Change documents for ADR2, ADR3, ADR6, ADRP, tax rates (FV11) and KE41. ALE change pointers for prices. Scale prices and release procedures of conditions.
- Deltas give the new state only, no before images and no deletions. `ROIS`, `RODSAPPL` and `ROOSPRMSF` are empty. `BAPI_MATERIAL_AVAILABILITY` ignores the checking rule and planned receipts.
- Left empty on purpose: fields for retail, oil, Brazil and the public sector, and fields whose check table we don't have.
- Ten BAdI definitions still have the package name "SAP", because the public source has no page for them.

## Round 5: the hard cases (24 December 2026)

`areas/edges/` adds the 15 rows of `areas/edges/COVERAGE.md`. These are the points where we left something out, simplified it, or could not check it against a real system.

### 01 Interfaces

- Segment layouts in EDID4-SDATA are shortened: only the listed fields, in the order and with the lengths of EDSAPPL (EXPLENG). Real segments have more fields between them.
- EDIDC-ARCKEY and EDIDC-SERIAL are filled by the sender here: ARCKEY names the record (CREMAS/number), SERIAL is the time stamp of the change in the portal.
- Segments of INVRPT01 (E1EDK07, E1EDP09, E1EDP10), of WMMBID02 and the function names of outbound messages are from memory. Port type 7 stands for XML over HTTP.
- SRRELROLES and IDOCREL (links between message and document): the role types INIDOC, OUTIDOC, INBELEG, OUTBELEG and BRELTYP IDC0 are from memory, RELATIONID is blank.
- TRFCQIN-QSTATE values are READY and SYSFAIL, TRFCQSTATE uses RECORDED for units that wait. ARFCRSTATE keeps units with state EXECUTED until the sender confirms them.
- Web services: ICF nodes, VEPHEADER, WSHEADER and call logs exist. Proxy objects (SPROXHDR, SPROXREG, SRT_CFG_CLI_ASGN) are left out, since their generated classes are not in the repository.
- The content of folders is not kept in a table in SAP. Only the paths, file names and commands are here, and the lines that programs read stay in ZIF_STAGE_RAW as before.

### 02 Printed forms

- Smart Forms: STXFCONT holds the form as XML in SAP's own packing. Here it is packed like the texts (connector/clusters.js), with the commands of a SAPscript form inside. The names of the windows and texts are in STXFOBJT in plain text.
- Adobe forms: only the heads (FPCONTEXT, FPLAYOUT, FPINTERFACE) are there. The layout itself (XDP) is in columns the dictionary doesn't have.
- SAPscript: the definition is under TDID DEF and the text elements under TXT, as in SAP. How SAP writes pages and windows inside DEF was not checked against a real form.
- SAP's own forms (MEDRUCK, RVORDER01, RVINVOICE01, F110_PRENUM_CHCK) are named in the settings but have no text here. In SAP they are in client 000.
- NAST-REPET: used here as the mark for "printed again as a repetition". In a real system the texts of the field speak of repeatable output, so check it with a real repetition.
- TNAPR-FORMTYPE: 2 is used for a Smart Form and 3 for an Adobe form. Not checked.
- FCH7: SAP always asks for a void reason. The case without one stands for a cheque that was printed again from the print list or with a second start of the print program.
- TSP02-PJSTATUS: 4 is used for printed, 8 for an error, 2 for waiting. Not checked.
- Printer names, device types (HPLJ4, POST2, EPESCP2, LZEB2, PDF1, SAPWIN) and access methods (L, U, F) are as far as known. The table of access methods (TSP6D) is not in the dictionary.

### 03 Company structure

- Business areas begin on 1 April 2025. Older documents have none, as in a system where they were introduced later. Customer, supplier, bank and tax lines have no business area either, because the closing step that spreads them (F.5D) is not simulated.
- With business areas the profit carried forward is kept per business area. Whether that needs T001-XGSBE was not checked.
- In the classic ledger the segment comes from the profit centre of the line as well. In a real system without the new ledger the field may stay empty.
- The two small companies 4000 and 5000 keep stock and assets outside SAP. What they have comes in as one entry per month, on accounts of their own.
- They have no electronic bank statement. Outgoing payments are cleared by a simple bank entry.
- A company that was sold cannot be deleted in SAP. Here all periods of its own variant are closed, and nothing else is changed.
- Plant 1080 went to company 2000 with empty stock: 562 in the old company, the change of T001K, 561 in the new one, and an entry between the companies for the value. SAP does not support the change of T001K-BUKRS once there are documents. Many real systems were changed this way all the same.
- The change document class for profit centres (PRCTR) and the program name for period changes in DBTABLOG were not checked.
- After a profit centre is locked, SAP refuses postings to it. The cost centres that still point to it have no postings after that day.

### 04 Module settings

- SETTING_UNUSED (truth/KINDS.md) now also gets tolerance groups for customers and vendors (T043G, key `T043G/BUKRS/TOGRU`), dunning procedures (T047A), interest indicators (T056) and validations (GB93 without a row in T001D).
- The settings menu is one tree in TNODEIMG. In SAP it is put together from many small trees with references. The meaning of TNODEIMG-BROTHER_ID (the next node on the same level) is taken from the field name.
- Menu entries for a maintenance view that this dictionary doesn't have name the table itself.
- THOL-REGEL: A for a fixed date, C for days after Easter, E for a floating date. The codes are from memory. The working days themselves are in TFACS and are exact.
- DBTABLOG has no field for the old values, because RFC_READ_TABLE can't show them either. The log says who changed which key and when.
- Changes that came with a request are logged under DDIC with program SAPLSTRF, one day after the release.

### 05 Finance

- Yen and dinar are stored as SAP does it: every amount has two decimals in the table, and TCURX says where the point really belongs. The display transactions of the simulator show the stored amount.
- BKPF-KURSF holds the rate for one unit of money. For a rate quoted per 100 yen a real system may store the rate per 100, with the ratio from TCURF. Not checked.
- A negative posting has BSEG-XNEGP and lowers the totals on the side where the first posting raised them. Whether FAGLFLEXA carries a sign of its own for it was not checked.
- Reversal reasons 03 and 04 with T041C-XNEGP are the ones SAP delivers. Company 1000 and 3000 allow negative postings, 2000 does not.
- Changes of posting periods are logged in DBTABLOG, but without the old content (field LOGDATA cannot be stored here).
- Tax code H1 follows the change of the Indian GST rates on 22 September 2025 from 12 to 5 percent. The tax date is in BSET-TXDAT.
- The GST that the receiver owes (reverse charge) is there since round 8: tax codes R1 to R4, tax owed and input tax in the same document, paid in cash with the monthly return (`areas/finance/reverse.js`).
- The year-end accounts are no cost elements, so controlling has no part in these entries.

### 06 Stock and buying

- Split valuation: MBEW has one sum row (BWTAR blank) and one row for each valuation type. Both carry BWTTY H. LBKUM and SALK3 of the sum row are the sums of its types, so a report that adds up all rows counts such stock twice. Read either BWTAR = '' (the sum) or BWTTY = '' OR BWTAR <> '' (the types).
- Split valuation: the stock of a type lies in a batch whose number is the name of the type (MCHA-BWTAR, MCHB-CHARG, MARC-XCHAR). That is one of the two ways SAP knows. MARD holds the sum over the batches.
- Split valuation: the moving average price of the sum row is its value divided by its quantity. MSEG, BSEG, EKPO and RSEG carry the type in BWTAR. Consumption accounts are the same for both types, because both have valuation class 3000.
- Split valuation: no quantity moves without a type. A movement without one is refused with M7 018, also inside the plant (transfers 311, stock types, returns), and every MSEG line has BWTAR.
- Split valuation: types and categories are in T149, T149A, T149B, T149C, T149D and T149T. The values of KKREF, BSEXT and BSINT in T149D are from memory.
- Message M7 018 (enter a valuation type), M3 188 (base unit cannot be changed) and 06 353 (quota) have numbers from memory.
- Goods bought abroad come without customs duty and freight.
- Stock below zero needs all three settings: T001K-XBKNG, T001L-XBLGO and MARC-XMCNG. The receipt that fills the hole is valued as SAP does it: the difference to the old price for the missing pieces goes to price differences (PRD).
- Quota usage 4 in MARC-USEQU is meant as "all documents, also requisitions". The delivery date decides which quota arrangement is valid. The number of an arrangement (QUNUM) has no number range object of its own here.
- Quotas: EQUP-QUMNG is what has been ordered or requested with the quota, EQUK-QUMNG and the base quantity QUBMG follow it. There are no change documents for quotas.
- Goods go back to the supplier with movement 122. Return items in a purchase order (movement 161) are not used.
- The change of a base unit is allowed only without stock and open orders, as in SAP. Afterwards old documents keep the old unit, and the price per unit is set new with MR21.
- Operating supplies (HIBE, valuation class 3030) are posted to the accounts of spare parts.

### 07 Sales

- Free goods: the condition table for customer and material is KOTN010. KONH and KONDN hold the same records (VAKEY = sales organisation, channel, customer, material).
- Free goods: the calculation rule 2 (KONDN-KNRRR) is taken as "unit related", and KNRDD 2 as "exclusive, with an item of its own". Checked against the field texts only, not against a real system.
- Free goods get the next number at the end of the order. In a real order SAP puts them right below the item they belong to.
- Customer hierarchy: SAP keeps the assignment only in KNVH and determines the partner functions 1A to 1D for each order (VBPA). They are not in KNVP, so they are not there here either.
- Conditions HI01 and HI02 take the record of the nearest node above the customer.
- Returnable packaging: 623 is posted to consumption (GBB VBR) with a cost centre. Which modification a real system uses for 623 V was not checked.
- VA02 on a completed order: SAP lets some fields be changed after a warning. Here the user accepts it (parameter confirm).

### 08 Master data

- Language key for Hindi: SAP turns the two letters HI into one character. No published value was found. The one used here (U+BB29) follows from the pattern of the known key for Vietnamese (U+C069) and was not checked in a real system.
- ADRC-NATION: "I" is the international version. The key for a version in Devanagari (here "H") is a guess, and so are its settings (TSADV is not in the dictionary here).
- German and Hindi texts are own translations, not SAP's delivered ones.
- LFA1-NAME1 is normally always the first 35 places of ADRC-NAME1. They only differ when a program writes the tables itself.
- Fax, telephone and e-mail: ADR2-R3_USER 1 is the fixed telephone, 3 the standard mobile telephone, 2 another mobile telephone.
- Contacts of vendors are kept in KNVK with LIFNR, their person number in KNVK-PRSNR.
- EAN categories: IE for own numbers (they begin with 29), HE for numbers of the manufacturer.
- FK06, XD06 and MM06 only set the flag for all areas here. In SAP they also offer it per company code, plant and so on.
- Industry keys (T016) are own ones. SAP delivers others.

### 09 Production, projects, maintenance

- Co-products are there since round 8: order type ZCO1 with a second item in AFPO, apportionment structure, preliminary settlement to the items (`areas/production/coproducts.js`). By-products: a negative quantity in the BOM (STPO-MENGE), RESB with SHKZG S and movement 531.
- Turnings are valued at a fixed price for a kilo and credited to the order. The scrap dealer's collection is booked as consumption of the stores (201), without revenue.
- A replaced BOM item has a deletion entry in STAS and a change number (AENR). The object of the change number in AEOI (AETYP 01, OBJKT M and BOM number) has a form from memory.
- CO02 can exchange a component from which nothing was taken yet. In SAP the user reads the master data of the order again, which has the same result here.
- Messages CO 149, CC 102, CC 105 and LR 013, 021, 118, 119 have numbers from memory.
- Time sheet: CATW writes CATSDB and the row for maintenance in CATSPM, and the nightly CAT9 makes confirmations of them (AFRU-CATSBELNR). The entries need no approval (status 30 at once). SAP takes the document number BELNR from a range of its own, here it is the counter. The program names in TSTC for both transactions are from memory.
- Hours that were booked twice are cancelled with IW45 since round 8, some only after the month was closed.
- Pieces of an order that was completed too early are nowhere in the stock. Nobody has counted them in later.
- Rework is confirmed as rework (AFRU-RMNGA) and the same pieces are confirmed again as good after it. Rework orders (PP02) come from the normal work of production.
- The reasons 0010 to 0050 (scrap) and 0110 to 0130 (rework) in TRUG are company settings.

### 10 People and pay

- Customer wage types have their own numbers (1000 to 4999). The technical ones follow the Indian payroll (/3F2, /3F5, /3F6, /3L1, /3L2, /LRP) as far as we know them, the texts are ours. /3F6 stands for all office charges of the provident fund.
- The German wage types (country grouping 01) are only set up. The German company gets its pay journal from outside, nobody there has a personnel number.
- The correction run (PUOC_40) writes payment type C and a result without a period (FPPER 000000). That is from memory.
- Loans are free of interest. Payments are in PA0078 since round 8 (0100 paid out, 0250 taken from the last pay, 0300 taken over under a new personnel number). Payroll takes the 0250 rows off with wage type 4070, our own.
- Infotype 712 (main personnel assignment) is not filled, the meaning of its fields in this release is not clear to us. Infotype 31 links the two numbers.
- Loan types 9110 to 9140 are the company's own, with T506A, T506D and T506T. The texts of the types are in T591S.

### 11 Own programs

- VARI-CLUSTD is packed like STXL (see connector/clusters.js). RS_VARIANT_CONTENTS gives the values. In ECC this module is not remote-enabled, so a customer has to add a small own RFC module that calls it.
- Dynamic dates in a variant: the field VTYPE D and the name of the calculation are kept in our packed lines. How SAP stores them inside VARI is not documented.
- The names of the generated query programs (AQH0 for client 800, AQZZ for the global area) follow the pattern AQ, area, user group (12), query (14). The letters for the client are from memory.
- After a function module is deleted, CROSS has no entry for it any more. The call is only visible in the source.
- SMODISRC holds the changed lines packed. The exact form inside is SAP's own.

### 12 Access

- Change document class IDENTITY (users) exists from basis release 7.31 on, as far as we know. We write only table USR02 with the fields UFLAG and GLTGB, and one row KEY for a new user.
- A transaction taken out of a role is written as CDPOS row AGR_1251-LOW with CHNGIND E. SAP may use the table AGR_TCODES as well.
- AGR_TIMEB (profile generated) and AGR_TIMEC (users assigned) have a key field AGR_TYPE whose values we don't know, it is blank. AGR_DATEU is left out for the same reason.
- USH12-LNG and USH10-NRAUT are not filled. USH12 has a new row for S_TCODE at each change of a role, for the other objects only the first one.
- USR41 shows the sessions of the moment of the build, the evening of the last day.

### 13 Technical faults

- VBHDR-VBRC and VBSTATE: a failed update is written here with VBRC 2, VBSTATE 4 for a failed V1 part and 3 for a failed V2 part. The exact codes of SM13 are not documented, only "not 0" is used by the rule.
- VBMOD function modules MCB_STATISTICS_UPD_V2 and MCE_STATISTICS_UPD_V2 (LIS, V2) and MB_CHANGE_DOCUMENT are named from memory.
- The lock objects ELFA1 (vendor) and EFBKPF (accounting document) are named from memory; EMEKKOE and EMMARAE are sure.
- SEQG3 is a structure in SAP. The rows are kept in a table of that name only so that ENQUEUE_READ has something to return. RFC_READ_TABLE refuses it.
- Causes of cancelled jobs can be seen from SNAP, VARID, USH02 and the times in TBTCO. The text of the job log itself (TemSe) is not kept.

### 14 Several systems

- Production, development and test are three databases. `node cli.js serve ravi 4700 dev` and `... qas` answer for the other two. Development has client 100.
- Production also lists the requests of development that never came (E070, E071). In a real production system only imported requests are there. The import log and the queue are exact.
- TPALOG is kept for 400 days, so the order of older imports can't be checked.
- TMSBUFREQ is filled for the queue of production only, and stands in all three systems. In SAP every system keeps its own copy, refreshed from the transport directory.
- The test system has documents of the first weeks only, as if it had been copied from production then. The development system has a handful of orders.

### 15 Size and age

- The totals of 2014 to 2021 (GLT0, LFC1, KNC1, COSP, and FAGLFLEXT in a system that began with the new ledger) are made from the pattern of 2022: smaller each year, with the lockdown of April to June 2020, and excise, VAT and CST instead of GST before July 2017. Their documents are only in the archive, so there are none in the tables.
- `node cli.js build ravi --years 5` keeps only the last five fiscal years of totals, 13 is the default and the most, because the system started in April 2014.
- `--size 2` adds nine purchase orders per working day with receipts, bills and payments, `--size 3` eighteen. They are bought for departments. Sales and production do not grow with it.
- The names of the archive information structures are the usual ones of SAP. The generated tables behind them (ZARIXFI1 and so on) are only named, not filled.
- DD12L and DD17S have the indexes of a few big tables, not of all.

## Round 4: closing the largest gaps (24 December 2026)

"Measured" means counted in the two-year build of Ravi Pumps from 24 December 2026. All four test companies pass the two-year check on the same code.

| Gap | Now |
| --- | --- |
| No projects | 16 projects with 175 WBS elements, networks, budgets, milestones and settlement |
| No made-to-order production | 1,621 configurations, 4,943 stock movements of sales order stock, 15 of project stock |
| No serial numbers, no packing | 10,879 equipment records, 17,561 serial number entries of deliveries, 12,127 handling units |
| No profitability analysis | CE11000 has 46,160 lines. The builder compared it with the ledger month by month: no difference |
| Classic ledger only | `nova` and `zed` use the new general ledger with document splitting. `ravi` and `check-b` keep the classic one |
| HSN_SAC, GST_PART and PLC_SUP missing on BSEG | Filled on 128,758, 168,409 and 162,882 lines |
| STXL empty | 14,044 rows, one for each header. Packed with deflate, not with SAP's own method |
| Only own objects in the repository | 62,321 entries in TADIR, 10,170 function modules |
| No workflow, attachments or archived papers | 4,782 work items, 4,419 office documents, 24,209 archive links |
| Wrong coded values (`facts.md`) | Worked on in this round, finished in round 6 |
| Message numbers | About 430 of 630 texts fitted SAP's then. Finished in round 6 |
| Jumps in equipment and material numbers | Fixed, except for one equipment record |

Still open:

- **Not found in public sources:** 15 points in `facts.md`.
- **Empty or missing:** The generated tables of profitability analysis are not in TADIR. (RBKP-SGTXT is filled on about one bill in four since round 8.)
- Free goods, pallets and hierarchy pricing came with round 5, the history of handling units with round 8.
- **Little tested:** project stock has no test of its own, and no inspection lot for order or project stock occurs in Ravi Pumps.
- **Production delays:** 39 % of the PP01 orders end after their basic end date in the builder's run. We have no real company to compare this with.
- **From memory:** derivation tables of profitability analysis, lengths of the GST fields, workflow task names, project number ranges and coding mask, requirement classes, costing variant PPC4, planned order type KD, stock determination codes, packing item types, customs codes, names of several number ranges, authorization objects of the new roles.
- **No outside review since.** The builders tested their own work, and the two-year checks test the rules we knew to write down.

## Where it stood after three rounds of review

Purchasing was reviewed first (below), then finance, logistics and people, sales and production, and the technical side (`review-*.md`). Two second reviews looked at the finished company (`review2-business.md`, `review2-technical.md`). This is what became of the findings of the second reviews. "Measured" means counted in the two-year build of Ravi Pumps from the evening of 23 December 2026.

| Finding | Status |
| --- | --- |
| Business N1, nothing in progress on 1 December 2024 | Fixed. Measured: 279 orders and 506 sales documents from before that day |
| N2, people work after they left | Fixed. Measured: 0 of 52,779 confirmations |
| N3, people post while on leave | Fixed except for 264 of 153,446 documents. Most are in the German company, where nobody can stand in |
| N4, invoice clerk who left | Fixed. A few users of people who left go on for some weeks. That is planted (`LEAVER_WITH_USER`) |
| N5, totals before December 2024 | Fixed. They follow the ratios of the year from April 2025 (`simulation/ratios.json`) |
| N6, depot uses up machine parts | Fixed |
| N7, pumps in the depot | Fixed. Measured: 453 delivery lines from there, all prices equal to the factory |
| N8, maintenance confirms 16 % of its time | Fixed. 55 % in a build of 260 days |
| N9, German VAT | Fixed |
| N10, work before the material is there | Accepted. Material of those parts is posted with the confirmation |
| N11, Germany hoards money | Fixed. It pays a dividend each June |
| N12, stock below zero | Six or seven lines left, from papers entered late |
| N13, packages | Fixed. Measured: 0 |
| N14, RESB-OBJNR | One form for both kinds of order |
| Old: German assets, settlement, proof of delivery, regions, early finishes | Fixed. Measured: 37 German assets, 52 regions |
| Old: texts on sales documents | Partly. STXH has 9,477 headers for them. STXL was empty. Filled in round 4 |
| Old: HSN_SAC, GST_PART, PLC_SUP on BSEG | Fixed in round 4 |
| Technical 1, 2, 15 to 17 | Fixed in the connector. Net pay in REGUH and PAYR is hidden |
| Technical 3 to 10, 12 to 14, 18 to 20, 22 | Fixed, and tested in every build (`agreed()` in `areas/legacy/exits.js`) |
| Technical 11, customer numbers | Fixed. Measured: highest number equals the number range |
| Technical 21, jumps in equipment and material numbers | Fixed in round 4 |
| Technical 23, payroll lines in the F110 list | Fixed. The screen leaves them out |

Nobody has reviewed the state after these fixes from outside. A third review would find new points, as the first two did.

From our own knowledge, not confirmed: the prefix `OK` in RESB-OBJNR, that work in process is posted at settlement, application `ME` for the store slips, that delivery notes print at creation, German useful lives, and the name RPDE of the German chart of depreciation.

Independent review of `systems/ravi/ecc.db`, build of 23 Dec 2026 13:32. I read the rows, not just the code. Only closeness to ECC 6.0 is judged.

## The first review: purchasing, build of 23 Dec 2026 13:32

The review below describes the build of 13:32. Everything on the must-fix list is done, and each point was tested again on a later build the same day.

| Findings | Status |
| --- | --- |
| 1 to 12 (must fix) | Fixed. `checks/system.js` tests 1, 3 and 4 on every build, the bank balance from 2 and most movement types from 12 |
| 13, 14, 16 to 22, 25, 26 | Fixed. 10 orders have both approvals. From 13, comparing the large tables with a second source was not done |
| 15 classic ledger only | Accepted. Read the company as one that was upgraded from an older release and kept the classic ledger |
| 23 freight and duty on imports, 24 price unit differs from order unit | Fixed later, with logistics |
| 27 to 30 | Accepted. The payment run does write its proposal rows now |

From our own knowledge, confirmed by nobody: withholding tax signs and the exemption code, the order history category of write-offs (MR11), the status values in RKWA, EKPO-SPINF `B`, posting keys for consignment, some message numbers, and the points under "Not verified". Check these first on a real system.

## Answer

A tool built on this database would mostly run on a real ECC: names, keys, signs, posting keys and document links are largely right.
It would still be **misled in about a dozen places**. Three matter most:

1. The material document year follows the fiscal year. In SAP it is the calendar year.
2. The system has no past: no opening balances, no opening stock, no old open items, no master data changes.
3. Nothing is ever posted late, and some cancellations are timed before the document they cancel.

All of these can be fixed in the existing files. Sources are listed at the end. "Own knowledge" means I could not confirm the point on the web.

## Findings, worst first

### Must fix

| # | Finding | Evidence in this database | What real ECC has | Fix |
| --- | --- | --- | --- | --- |
| 1 | Material document year is the fiscal year | `SELECT COUNT(*) FROM MKPF WHERE MJAHR<>substr(BUDAT,1,4)` gives 2,419 of 9,859. Example: 5000003598, BUDAT 20250120, MJAHR 2024 | Calendar year of the posting date, also for the number range [1]. RBKP-GJAHR and BKPF-GJAHR stay fiscal. A tool that joins MJAHR to GJAHR works here and fails in every April-March company | `modules/mm-inventory.js` line 155: `budat.slice(0,4)`, not `doc.period.gjahr`. Keep MSEG-GJAHR fiscal. It must flow into MSEG, LFBJA, SJAHR, EKBE-GJAHR and LFGJA (VGABE 1), RSEG-LFGJA, BKPF-AWKEY and NRIV MATBELEG. Correct `CONTRACT.md` |
| 2 | The system starts from nothing | GLT0 2024: all HSLVT are 0. BSIK: 206 items, oldest 20261008. Bank account 113100 (company 1000) only ever falls, to -667.7 million. MSEG has only movements 101, 102 and 201. Materials and vendors date from 2014 | Opening balances, opening stock, money coming in, and vendor items and debit balances that are months or years old | `simulation/history.js`: before day one, post stock (561) and G/L and vendor balances with older dates; add monthly receipts to the bank. Leave some vendor items unpaid for good |
| 3 | Posting date always equals entry date | `SUM(CPUDT<>BUDAT)` on BKPF is 0 of 27,066 | Back-dated postings are normal, mostly in the first days of a new month. A tool that mixes up BUDAT and CPUDT is never caught here | `simulation/history.js`: post some receipts, invoices and FB50 with BUDAT 1 to 5 days before CPUDT, within the open periods |
| 4 | Cancellations happen before the original | MR8M: 14 of 129. Movement 102: 6 of 55. Example: invoice 5105602655 entered 10:37:39, its cancellation 5105602656 at 08:02:31 the same day | Impossible. It breaks any process mining | `simulation/history.js`, `plan()`: when the day is the same, the time must be later than the event that planned it |
| 5 | Automatic blocks are written to RBKP-ZLSPR | 55 invoices have RBKP-ZLSPR = R, and CDPOS has 877 changes of RBKP-ZLSPR by MRBR | RBKP-ZLSPR holds only what the user typed. An automatic block is in RBKP_BLOCKED (MRM_ZLSPR = A), RSEG-SPGR* and BSEG-ZLSPR = R. MRBR does not change RBKP-ZLSPR [2]. A tool that looks for blocks in RBKP would find none in a real system | `modules/mm-invoice.js` line 78: fill it only for a manual block. Line 191: test RBKP_BLOCKED. Line 207: remove the RBKP change |
| 6 | MR8M clears the vendor items by itself | All 129 credit memos are cleared; 125 have AUGBL = their own number | The invoice and the credit memo both stay open until F-44 or a payment run [3]. BKPF-STBLG stays empty: that part is right here | `modules/mm-invoice.js`, end of `MR8M`: remove `clear()`. Clear most of them later with an F-44 step and leave some open |
| 7 | MR8M documents have no origin | RBKP-IVTYP is empty on all 129 | Domain IVTYP: 5 = Cancellation [4]. That MR8M sets it is own knowledge | `modules/mm-invoice.js` line 176: `IVTYP: '5'` |
| 8 | Values that do not exist or mean something else | EKPO-STATU = B on 1,345 items. EKET-ESTKZ = B on 1,345 lines, while all 1,349 requisitions have EBAN-ESTKZ = R | EKPO-STATU (domain ASTAT) allows blank, A, F, V, W [4]. ESTKZ B means created by MRP, R means manual [4] | `modules/mm-purchasing.js` line 120: leave STATU blank. Line 128: copy ESTKZ from EBAN |
| 9 | Every stock item is in storage location 0002 | EKPO-LGORT: 7,088 times 0002, 241 blank, never 0001 or 0003. MARD: 0001 and 0003 hold no stock. MARC-LGFSB says 0001 | Raw material, spares and finished goods in their own locations | A bug. `simulation/history.js` line 33: `a \|\| b ? c : d` reads as `(a \|\| b) ? c : d`. Write `x.lgort \|\| (x.type === 'FERT' ? '0002' : ...)` |
| 10 | No master data was ever changed | CDHDR has only `I` for KRED (184) and MATERIAL (400), and no INFOSATZ, although the oldest records are from 2014 | Thousands of changes, above all vendor bank details (LFBK), payment terms, blocks and prices. Audit and access checks depend on them | `simulation/history.js`: call FK02, FK05, MM02 and ME12. All four are already built but never called |
| 11 | Controlling is empty | COBK and COEP have 0 rows. 6,953 BSEG lines have KOSTL and KOKRS 1000 | Each cost posting writes a CO document in the same step (COBK-AWTYP and AWKEY point to the source) | `modules/fi-post.js`: write COBK and COEP for lines with a cost element and KOSTL, using number range RK_BELEG |
| 12 | Whole transactions are missing from the history | No row from FB08, F-53, MR11, 122, 161, 551, 311, 701, 411K or 543. BKPF-STBLG is empty in all 27,066 documents. Every payment comes from F110 | Reversals, manual payments, returns, scrap, transfers, counts and GR/IR write-offs occur every month. A tool that forgets to leave out reversed documents looks correct here | `simulation/history.js`: call them at low rates. The handlers FB08, F-53 and MR11 and these movement types are already built, so only the calls are missing |

### Should fix

| # | Finding | Evidence | What real ECC has | Fix |
| --- | --- | --- | --- | --- |
| 13 | Important fields are missing from the table definitions | EKKO has no PROCSTAT or RLWRT; EBAN has no BANPR. The source site does not open some `.INCLUDE` rows (EKKO rows 3 and 74, EKPO 4 and 197) | EKKO-PROCSTAT: 02 active, 03 in release, 05 released, 08 rejected. RLWRT: value at release [5]. BANPR: own knowledge | Add them to `dictionary/supplement.json`, fill them in `mm-purchasing.js`, and log PROCSTAT in CDPOS. Compare all large tables with a second source |
| 14 | Tax deducted at source is set up but never deducted | LFBW: 44 records with WT_SUBJCT = X; 232 invoices for those vendors; no BSEG line with KTOSL = WIT. WITH_ITEM is not in the dictionary | A WITH_ITEM row per vendor item, a WIT line, and a smaller payment | Add WITH_ITEM; post it in `fi-post.js` for MIRO, FB60 and F110 |
| 15 | Classic general ledger only | GLT0 is filled. FAGLFLEXT, FAGLFLEXA and FAGL_ACTIVEC are not in the dictionary. The company starts in 2014 | A new ECC 6.0 installation of 2014 normally runs the new general ledger, with totals in FAGLFLEXT (own knowledge) | Add the FAGLFLEX tables, or state that the system was upgraded from an old release and move its start date back |
| 16 | The second release step never happens | Strategy S2: 0 orders. Largest order 4.45 million; S2 starts at 5 million. FRGZU is only ever blank or X | FRGZU = XX after two releases, and orders waiting after the first | `simulation/history.js`: a few orders above the limit |
| 17 | Subcontracting without components | Item category 3: receipts have one MSEG line, 101 | A second line, 543 with stock type O, for the parts used, and EKBE history for it | The code exists (`components()` in `modules/mm-inventory.js`) but gets no parts. `simulation/history.js`: send parts out with 541 and pass `components` on the receipt. RESB is not in the dictionary |
| 18 | Consignment is never used or paid | 351 receipts with SOBKZ K, no withdrawal, no settlement. EKPO-SOBKZ is blank on all 364 items | Withdrawals create a liability that MRKO settles. EKPO-SOBKZ = K is own knowledge | `mm-purchasing.js`, `mm-inventory.js`, `history.js` |
| 19 | No profit centre on stock lines | BSEG lines with KTOSL BSX: 0 of 12,785 have PRCTR, though MARC-PRCTR is filled | Taken from the material master (own knowledge) | `modules/mm-inventory.js` |
| 20 | Goods movement transaction code | MKPF-TCODE2 = MIGO for people and for WMSUSER | MIGO_GR, MIGO_GI and similar for people [6]. For the BAPI the code comes from T158G, such as MB01 for receipts [7]; which field gets it is not verified | `modules/mm-inventory.js` line 165 and the MSEG copy. The same on BKPF-TCODE (not verified) |
| 21 | IDocs from the warehouse have no top segment | EDID4: no E1MBGMCR; the first segment already has HLEVEL 02 | E1MBGMCR exists as the header segment [4]. The E1BP2017 segments hang below it | `landscape/landscape.js` lines 267 to 278 |
| 22 | Change documents without currency or unit | CUKY_NEW and UNIT_NEW are empty on all 8,470 changed fields, also for NETPR and MENGE | Filled for amounts and quantities (own knowledge) | `core/system.js`, `flushChanges` |
| 23 | Imports without duty or freight | 497 ZIMP orders; EKBZ is empty; KONV has only PB00 or PBXX, one row per item | Freight and customs conditions, with their own history in EKBZ | `mm-purchasing.js`, `mm-inventory.js` |
| 24 | Order unit always equals price unit | `MEINS<>BPRME`: 0 of 7,329, though MARM has 525 rows | Bought in pieces and priced per kg, or received in boxes. Unit errors are the classic trap | `setup/master.js`, `history.js` |
| 25 | BSEG-BUZID only has T | Blank on all stock, GR/IR and vendor lines | M for material, W for GR/IR and so on (own knowledge; the web gave no value list) | `modules/fi-post.js` |
| 26 | The numbers look made by a machine | See the next section | | `simulation/history.js` |

### Accept and document

| # | Finding | Why it is acceptable |
| --- | --- | --- |
| 27 | Only customer objects in the repository: TADIR 111, TSTC 213, DD02L 228, T100 1 row | A real system has millions of SAP objects. Say so, because a tool that reads TADIR without a filter will time out in reality |
| 28 | No customers, sales or production | Declared out of scope |
| 29 | India-specific tables and fields are missing (J_1I*, business place on vendor lines) | Large extra work. A real Indian company has them |
| 30 | F110 leaves no proposal rows (REGUH-XVORL is never X) and there are no bank statement tables (FEBKO, FEBEP) | Small effect on purchasing analysis |

## Does it look like a real system?

What would never occur in a real system:

- **No gaps in numbers.** 4,361 NB orders use exactly 4,361 numbers. The same holds for requisitions, material documents, invoices and IDocs. TNRO marks MATBELEG, AENDBELEG and EDIDOC as buffered, and buffered ranges lose numbers.
- **Times.** All 12,405 batch postings carry exactly 21:00:00, 22:00:00 or 23:00:00. No document at all is entered between 13:00 and 14:00.
- **The bank is perfect.** All 3,330 payments clear on the bank account exactly one day later.
- **Equal work.** Four invoice clerks post 1,188, 1,214, 1,187 and 1,187 invoices.
- **Holidays.** People post on 26 January, 15 August and 2 October (40 goods movements on 26 Jan 2026).
- **No month-end peak.** Goods movements per working day: 15.8 from the 26th on, 16.1 before.

What looks right: a few vendors get most orders (351 of 4,858 to the largest), Saturdays are slow, amounts are widely spread, Plant 2010 is small, number ranges start in the middle.

## Empty tables

19 tables have no rows.

- **These matter:** COBK, COEP (finding 11), EKBZ (finding 23), DD07L, DD07T and DD08L. Every real system fills the three dictionary tables; a tool that reads the meaning of a status code or a foreign key from them finds nothing here.
- **Accept, out of scope:** KNA1, KNB1, BSID, BSAD, VBAK, VBAP, VBFA, VBUK, VBUP, MHND.
- **Small:** A018 (info record prices without a plant), T100C, T149D.

## What is right and checked

I followed these chains row by row:

| Chain | Documents |
| --- | --- |
| Requisition, order, invoice before receipt, cancellation, new invoice, block, release, payment | 4500023060 |
| Import in USD, two receipts, exchange difference | 4700000591 |
| Consignment | 4500022732 |
| Service | 4500022723, entry sheet 1000001528 |
| Cost centre order | 4500022775 |
| Receipt cancelled and repeated, then credit memo | 4500023018 |
| Credit memo | 4500022767 |
| Quantity raised, release, partial receipt | 4500022821 |
| Subcontracting | 4500022735 |
| Blocked invoice | 5105601515 |
| The same delivery booked twice by the warehouse link | DN1876356: 5000000455 and 5000000456 |
| FB60 | 2000/1900000096/2024 |
| Payment in USD and bank clearing | 1000/2000000718/2024 |
| Year-end carryforward | GLT0 2024 to 2025: costs of 71.6 million moved to 900000 |

There is no MR11 document to follow.

Correct in these rows:

- **Links:** AWTYP and AWKEY for MKPF, RMRP and BKPF (apart from finding 1). AWKEY for FI is BELNR + BUKRS + GJAHR.
- **Posting lines:** BSCHL 89/96, 99/86, 81/96, 86/31, 21/96, 25/50, 40 and SHKZG. KTOSL BSX, WRX, KBS, GBB, PRD, KDM, KDF, JIC, JIS, JII. ZUONR on GR/IR is order + item; on stock it is the date.
- **Order history:** VGABE 1, 2 and 9 with BEWTP E, Q and D. Invoice value and clearing value (AREWR) are kept apart. LFBNR points to the original receipt.
- **Status fields:** EKKO-STATU 9 is right for ME21N [8]. FRGKE B and R, FRGRL, ELIKZ, EREKZ, EBAN-STATU N and B, EBAKZ, KZBEW B, RBSTAT 5, RSEG-SPGRP and SPGRM.
- **Clearing documents:** F.13 documents have BSTAT A and no lines.
- **Change documents:** object classes EINKBELEG, BELEG, INCOMINGINVOICE, KRED and MATERIAL, and the padded TABKEY.
- **Payment run:** LAUFI, REGUH with negative amounts, REGUP and BKTXT.
- **IDocs:** 50-64-62-53, 50-64-62-51, 51 to 68, 01-30-03 and 01-30-02-30-03.
- **Jobs, transports and users:** TBTCO status F, A and S; E070 types K and W; CVERS 618 on 750; user types A, B, C and lock 64.

## Not verified

- MKPF-TCODE2 for BAPI postings, and BKPF-TCODE for MIGO.
- The value list of BSEG-BUZID, and EKPO-SOBKZ for consignment.
- EBAN-BANPR, the CDPOS currency fields, and the profit centre on stock lines.
- Source [2] is quoted from search results. The SAP page itself could not be opened.

## What no simulation can show

- Twelve years of mixed habits: fields used for something else, codes nobody can explain, half-finished projects.
- Real volume: BSEG with hundreds of millions of rows, timeouts, archived years, fields a user may not read.
- Support packages, notes and modifications that change how standard programs fill fields.
- Customer exits that write unexpected values into standard fields.
- Data from old migrations that breaks SAP's own rules.

A tool that passes here has shown that its logic works, not that it copes with a real system. Before relying on it, run it read-only on one real ECC and compare field by field.

## Sources

1. SAP Community, citing note 60921: [material document year](https://community.sap.com/t5/enterprise-resource-planning-q-a/material-document-year/qaq-p/3139842)
2. SAP support content, [Invoice Release](https://help.sap.com/docs/SUPPORT_CONTENT/spmm/3362167830.html)
3. SAP Community, [MR8M](https://community.sap.com/t5/enterprise-resource-planning-q-a/mr8m/qaq-p/4338034)
4. sapdatasheet.org: domains [ASTAT](https://www.sapdatasheet.org/abap/doma/astat.html), [ESTKZ](https://www.sapdatasheet.org/abap/doma/estkz.html), [IVTYP](https://www.sapdatasheet.org/abap/doma/ivtyp.html) and segment [E1MBGMCR](https://www.sapdatasheet.org/abap/tabl/e1mbgmcr.html)
5. [EKKO field list](https://beyondse16.com/2020/04/16/complete-field-list-of-sap-table-ekko-purchasing-document-header/)
6. SAP Community, [MKPF transaction code](https://community.sap.com/t5/enterprise-resource-planning-q-a/mkpf-t-code-issue/qaq-p/7864451)
7. SAP Community, [BAPI_GOODSMVT_CREATE](https://community.sap.com/t5/application-development-and-automation-discussions/bapi-goodsmvt-create/td-p/4157884)
8. SAP Community, [EKKO status 9](https://community.sap.com/t5/enterprise-resource-planning-q-a/which-case-status-is-9-or-blank-or-b-etc-for-the-po-in-po-header-table-ekko/qaq-p/11067360)
