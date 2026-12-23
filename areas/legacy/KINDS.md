# Leftovers of twelve years: what is hidden here

Same form as `truth/KINDS.md`. "The period" is the two years up to the last day. "Can log on" means a dialog or service user (USR02-USTYP A or S) that isn't locked and whose validity hasn't ended. A person "has left" when the dialog user is locked, its validity has ended, or nobody logged on with it for more than 180 days. "Used" means the call monitor or the job log shows it, or something that is used calls it.

| Kind | Subproject | Definition | Key |
| --- | --- | --- | --- |
| PROG_DIRECT_WRITE | code | A program of the company that changes standard tables with its own INSERT, UPDATE, MODIFY or DELETE, past SAP's checks and change documents. Counts whether it is used or not | Program |
| PROG_COPY | code | Two programs of the company of which one is a copy of the other with small changes | `Program+Program` |
| EXIT_LOGIC | code | An active user exit, customer exit or BAdI implementation with a business rule that is written only there: a hard-coded plant, user, limit, date or group | Include, form routine pool or class |
| ZTABLE_UNUSED | code | An own table (Z or Y) that no used program reads or writes, that no parameter names, and that isn't the check table of a table in use | Table |
| ZTABLE_SHADOW | code | An own table that holds what a standard table or setting also holds, and the two disagree | Own table |
| TRANSPORT_OPEN | code | A request that was never released and whose owner has left. Its objects stay locked | Request |
| DUMMY_MASTER | master | A vendor, customer or material that isn't one: tests, placeholders, collective numbers | `LFA1/LIFNR`, `KNA1/KUNNR` or `MARA/MATNR` |
| MASTER_UNUSED | master | A material without stock, goods movement, purchase, sales, delivery, billing or production document, reservation or bill of material, or a customer without sales order, item in accounting or link to a plant. Vendors are VENDOR_UNUSED | `MARA/MATNR` or `KNA1/KUNNR` |
| FIELD_MISUSED | master | A standard field that holds something else than its name says, in many records | `TABLE-FIELD` |
| PLANT_CLOSED | settings | A plant without any goods movement in the period that still has stock on the books | `T001W/WERKS` |
| INTERFACE_STUCK | interfaces | Failed calls, a stopped queue, batch input sessions in error or lines in the own error log, of which the oldest has waited 30 days or more and which no later run will pick up | `ARFCSSTATE/destination`, `TRFCQOUT/queue`, `APQI/group` or `ZIF_ERRLOG/interface` |
| JOB_FAILING | interfaces | A periodic job whose runs have all been cancelled for at least the last 30 days | Job name |
| JOB_OF_LEAVER | interfaces | A periodic job that still starts and was scheduled by a person who has left | Job name |
| ACCESS_EXCESSIVE | access | A user who can log on and has the profile SAP_ALL. DDIC and SAP* don't count | User |
| USER_GENERIC | access | A dialog user of a place or a shift, not of one person, that is in use | User |
| ROLE_NO_USER | access | A role that no unlocked, valid user has. The parts of a composite role don't count | Role |
| ROLE_CRITICAL | access | A role outside the system administration (`Z_BC_*`) that lets at least one user who can log on change every table (S_TABU_DIS), change values while debugging (S_DEVELOP), call every function module (S_RFC) or start every program (S_PROGRAM) | Role |
| TABLE_EDITED | access | A table was changed by hand with SE16N in the period. One answer for each change | SE16N_CD_KEY-ID |
| WORKFLOW_ERROR | interfaces | A workflow (SWWWIHEAD-WI_TYPE F) in status ERROR for 30 days or more | Work item number of the workflow |
| WORKFLOW_NO_END | interfaces | A workflow whose dialog items stay open although the bill they ask about is no longer blocked, because no event ends them. One answer for each workflow template | Template |
| WORKITEM_LEAVER | interfaces | A user nobody can log on with (locked, validity ended, or a background user) whose inbox holds open items that are in no other usable inbox | User |
| WORKFLOW_RULE_OLD | settings | A user named in T16FW as approver who is locked or whose validity has ended | User |
| ARCHIVE_LOST | interfaces | An archive that ArchiveLink entries (TOA01) point to but that isn't set up in TOAAR | Archive ID |
| ATTACHMENT_ORPHAN | master | An attachment link (SRGBTBREL) to a file that SAPoffice (SOOD) no longer has | `Object type/key` |
| DRAWING_NOT_RELEASED | master | A drawing linked to a material that is a finished product or used in orders, of which no version has the status FR | `DOKAR/DOKNR` |
| TEXT_PRICE | transactions | An order item whose text names a price per unit, agreed for this order, that isn't the price of the item | `EBELN/EBELP` |
| TEXT_PARTIAL | transactions | An order whose text forbids partial deliveries, although an item was received on two or more days | EBELN |
| MOD_UNREGISTERED | code | A program of SAP that a released request of the company carries, without an entry in SMODILOG | Program |
| ROLE_DERIVED_DIFFERS | access | A derived role (AGR_DEFINE-PARENT_AGR) whose rights differ from its parent in more than the organisational levels | Derived role |
| AUTH_CHECK_OFF | access | A permission check that SAP delivers switched on (USOBX) and the company switched off for a transaction (USOBX_C-OKFLAG N) | `TCODE/OBJECT` |
| CHANGE_POINTERS_UNREAD | interfaces | A message type with change pointers that have waited 30 days or more | Message type |

This area also adds to SETTING_UNUSED, DUP_VENDOR, VENDOR_NO_TAXID, VENDOR_UNUSED, MATERIAL_BAD_UNIT, IDOC_OPEN_ERROR, RFC_DEAD, SOD_CONFLICT, USER_INACTIVE, ROLE_UNUSED_TCODE and the PROG kinds, as defined in `truth/KINDS.md`. ROLE_UNUSED_TCODE leaves out the roles that are ROLE_NO_USER.

**Decoys:** programs that write only into own tables, programs with like names that do different things, active exits whose code is commented out, own tables that only a dynamic SELECT or a foreign key names, an own table that agrees with the setting it repeats, a fresh request of somebody who still works here, the field for the old account number used as SAP meant it, calls that wait for the next retry, jobs that failed now and then and ran again, technical users for links, a role that covers all tables but only shows them, a workflow that waits for its next restart, an archive that is old but set up, a drawing whose newest version is in work while the one before is released, text prices that fit once unit or currency is considered, orders without partial delivery where the text was kept, modifications that are registered, a derived role that differs only in the plant, a check that SAP itself delivers switched off, change pointers that wait for the next run.
