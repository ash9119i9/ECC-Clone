# How close is this database to a real ECC 6.0?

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
- Services bought abroad have tax code V0. The GST that the receiver of the service owes for them (reverse charge) is left out.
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

- Co-products (a second item in AFPO with a settlement rule of its own) are left out. By-products are there: a negative quantity in the BOM (STPO-MENGE), RESB with SHKZG S and movement 531.
- Turnings are valued at a fixed price for a kilo and credited to the order. The scrap dealer's collection is booked as consumption of the stores (201), without revenue.
- A replaced BOM item has a deletion entry in STAS and a change number (AENR). The object of the change number in AEOI (AETYP 01, OBJKT M and BOM number) has a form from memory.
- CO02 can exchange a component from which nothing was taken yet. In SAP the user reads the master data of the order again, which has the same result here.
- Messages CO 149, CC 102, CC 105 and LR 013, 021, 118, 119 have numbers from memory.
- Time sheet: CATW writes CATSDB and the row for maintenance in CATSPM, and the nightly CAT9 makes confirmations of them (AFRU-CATSBELNR). The entries need no approval (status 30 at once). SAP takes the document number BELNR from a range of its own, here it is the counter. The program names in TSTC for both transactions are from memory.
- IW45, which cancels a confirmation of maintenance, is not built, so hours that were booked twice stay on the order.
- Pieces of an order that was completed too early are nowhere in the stock. Nobody has counted them in later.
- Rework is confirmed as rework (AFRU-RMNGA) and the same pieces are confirmed again as good after it. Rework orders (PP02) come from the normal work of production.
- The reasons 0010 to 0050 (scrap) and 0110 to 0130 (rework) in TRUG are company settings.

### 10 People and pay

- Customer wage types have their own numbers (1000 to 4999). The technical ones follow the Indian payroll (/3F2, /3F5, /3F6, /3L1, /3L2, /LRP) as far as we know them, the texts are ours. /3F6 stands for all office charges of the provident fund.
- The German wage types (country grouping 01) are only set up. The German company gets its pay journal from outside, nobody there has a personnel number.
- The correction run (PUOC_40) writes payment type C and a result without a period (FPPER 000000). That is from memory.
- Loans: a real system calculates /LRP and /LBD from infotype 45 with interest. Ours are free of interest, and loan payments (infotype 78) are missing in our dictionary, so the rest of a loan is taken off with a wage type of our own (4070).
- Infotype 712 (main personnel assignment) is not filled, the meaning of its fields in this release is not clear to us. Infotype 31 links the two numbers.
- The loan types in PA0045-DLART have no texts of their own, the tables T506* are missing in our dictionary. The texts are those of the subtypes in T591S.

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
- **Empty or missing:** RBKP-SGTXT is never filled. The generated tables of profitability analysis are not in TADIR. Factory calendars are in the code, not in TFACS.
- **Not built:** history of handling units. (Free goods, pallets and hierarchy pricing came with round 5.)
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
