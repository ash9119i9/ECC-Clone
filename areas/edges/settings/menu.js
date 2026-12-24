// The menu of all settings (transaction SPRO), as SAP keeps it: the tree in TNODEIMG with its texts and references, each entry an IMG activity (CUS_IMGACH) with its
// maintenance object (CUS_ACTH, CUS_ACTOBJ). Every entry leads to tables that have rows in this system. A line whose tables are all empty is left out.
import { createHash } from 'node:crypto';
import { tables } from '../../../core/dictionary.js';

// # path [area menu]. Then: transaction, text: tables, the main one first
const MENU = `
# SAP NetWeaver > General settings [OSPR]
OY01 Define Countries: T005 T005T T005X T005N
OY03 Check currency codes: TCURC TCURT
OY04 Set Decimal Places for Currencies: TCURX
OY08 Check calculation of exchange rates: TCURV TCURF
OB08 Enter Exchange Rates: TCURR
OVK2 Insert Regions: T005S T005U
CUNI Check Units of Measurement: T006 T006A T006D T006T T006B T006C T006J
SCAL Maintain calendar: TFACD TFACT TFACS THOC THOCI THOCT THOCD THOCS THOL THOLT
SM30 Check Field Names of Months and Days: T247 T246 T015M
SM30 Set Keys of Languages: T002 T002T T002C
# SAP NetWeaver > Application Server > System Administration [OSPR]
SCC4 Maintain clients: T000
SU24 Maintain Check Indicators for Transactions: USOBT_C USOBX_C
SM30 Set Illegal Passwords: USR40
SM30 Set Parameters for User and Role Maintenance: PRGN_CUST SSM_CUST
SE54 Define Table Authorization Groups: TBRG TDDAT TBRGT
OSS1 Define Alert Groups: BALOBJ BALSUB
SARA Set Archiving Objects: ARCH_OBJ ARCH_USR ARCH_TXT
SARI Customize Archive Information System: AIND_STR1 AIND_STR2 AIND_STR3
STMS Transport Management System: TMSCSYS TMSCDOM
SM30 Set System Change Option: DLV_SYSTC
# SAP NetWeaver > Application Server > Basis Services > ArchiveLink [OSPR]
OAC2 Edit Document Types: TOADV TOASP TOADD
OAC3 Edit Links: TOAOM
OAC0 Define Content Repositories: CREP CREPDESCR CREP_HTTP TOAAR
# SAP NetWeaver > Application Link Enabling (ALE) [SALE]
BD54 Define Logical System: TBDLS TBDLST
SCC4 Assign Logical System to Client: T000
SM59 Create RFC Connections: RFCDES
BD61 Activate Change Pointers Generally: TBDA1
BD50 Activate Change Pointers for Message Types: TBDA2
BD52 Activate Change Pointers per Change Document Item: TBD62
BD53 Reduce Message Types: TBDME
WE20 Generate Partner Profiles: EDPP1 EDP13 EDP21
# Enterprise Structure > Definition > Financial Accounting [ORFB]
OX15 Define company: T880 T880G
OX02 Edit, Copy, Delete, Check Company Code: T001 T001Z T001A
OB45 Define Credit Control Area: T014 T014T
OX03 Define Business Area: TGSB TGSBT
OKBD Define Functional Area: TFKB TFKBT
SM30 Define Segment: FAGL_SEGM FAGL_SEGMT
# Enterprise Structure > Definition > Controlling [ORKS]
OX06 Maintain Controlling Area: TKA01 TKA00
KEP8 Create Operating Concern: TKEB TKEBT TKEBB
# Enterprise Structure > Definition > Logistics - General [OLMB]
OX10 Define, copy, delete, check plant: T001W
OX14 Define valuation level: TCURM
OX18 Define Location: T499S
OVXA Define division: TSPA TSPAT
# Enterprise Structure > Definition > Sales and Distribution [OLSD]
OVX5 Define, copy, delete, check sales organization: TVKO TVKOT
OVXI Define, copy, delete, check distribution channel: TVTW TVTWT
OVX1 Maintain sales office: TVBUR TVKBT
OVX4 Maintain sales group: TVKGR TVGRT
# Enterprise Structure > Definition > Materials Management [OLMB]
OX09 Maintain storage location: T001L
OX08 Maintain purchasing organization: T024E
# Enterprise Structure > Definition > Logistics Execution [OLSD]
OVXD Define, copy, delete, check shipping point: TVST TVSTT
OVX7 Maintain loading point: TVLA TVLAT
OVXG Maintain transportation planning point: TTDS TTDST
SM30 Define, copy, delete, check warehouse number: T300 T300T
# Enterprise Structure > Definition > Plant Maintenance [OLIA]
SM30 Maintain maintenance planning plant: T399I
# Enterprise Structure > Definition > Human Resources Management [OPAD]
SM30 Personnel Areas: T500P
SM30 Personnel Subareas: T001P
SM30 Employee Groups: T501 T501T
SM30 Employee Subgroups: T503 T503T T503K
# Enterprise Structure > Assignment > Financial Accounting [ORFB]
OX16 Assign company code to company: T001
OB38 Assign company code to credit control area: T001 T001CM
# Enterprise Structure > Assignment > Controlling [ORKS]
OX19 Assign company code to controlling area: TKA02
KEKK Assign controlling area to operating concern: TKA01 TKEBL
# Enterprise Structure > Assignment > Logistics - General [OLMB]
OX18 Assign plant to company code: T001K
OMJ7 Assign business area to plant/valuation area and division: T134G T134H
# Enterprise Structure > Assignment > Sales and Distribution [OLSD]
OVX3 Assign sales organization to company code: TVKO
OVXG Set up sales area: TVTA
OVXM Assign sales office to sales area: TVKBZ
SM30 Assign sales group to sales office: TVBVK
OVX6 Assign sales organization - distribution channel - plant: TVKWZ
OVFL Assign sales area to credit control area: TVTA
# Enterprise Structure > Assignment > Materials Management [OLMB]
OX01 Assign purchasing organization to company code: T024E
OX17 Assign purchasing organization to plant: T024W
# Enterprise Structure > Assignment > Logistics Execution [OLSD]
OVXC Assign shipping point to plant: TVSWZ
# Financial Accounting (New) > Financial Accounting Global Settings (New) > Company Code [ORFB]
OBY6 Enter Global Parameters: T001
OBY9 Settings for Permitted Company Code Relations: T001U
# Financial Accounting (New) > Financial Accounting Global Settings (New) > Ledgers [ORFB]
SM30 Define Ledgers for General Ledger Accounting: T881 T881T T882G T882
SM30 Activate New General Ledger Accounting: FAGL_ACTIVEC
SM30 Define Ledger Group: FAGL_TLDGRP FAGL_TLDGRP_MAP
SM30 Assign Scenarios and Customer Fields to Ledgers: FAGL_LEDGER_SCEN
# Financial Accounting (New) > Financial Accounting Global Settings (New) > Fiscal Year and Posting Periods [ORFB]
OB29 Maintain Fiscal Year Variant: T009 T009B T009Y
OB37 Assign Company Code to a Fiscal Year Variant: T001
OBBO Define Variants for Open Posting Periods: T010O T010P
OBBP Assign Variants to Company Code: T001
OB52 Open and Close Posting Periods: T001B
# Financial Accounting (New) > Financial Accounting Global Settings (New) > Document [ORFB]
OBA7 Define Document Types: T003 T003T
FBN1 Define Document Number Ranges: NRIV
OB41 Define Posting Keys: TBSL TBSLT
OBA4 Define Tolerance Groups for Employees: T043T T043I T043
OB28 Validation in Accounting Documents: T001D GB93 GB931 GB90 GB901 GB01
OBBH Substitution in Accounting Documents: T001Q GB92 GB922
SM30 Define Rounding Rules for Currencies: T001R
FBKP Maintain Accounting Configuration: T030 T074
OBU1 Default Values for Document Type and Posting Key: TSTCP
# Financial Accounting (New) > Financial Accounting Global Settings (New) > Tax on Sales/Purchases [ORFB]
OBQ3 Check Calculation Procedure: T683 T683S T683U T685 T685A
OBCO Specify Structure for Tax Jurisdiction Code: TTXD
FTXP Define Tax Codes for Sales and Purchases: T007A T007S T007V
OB40 Define Tax Accounts: T030K T007B
OBCN Check and Change Settings for Tax Processing: T007B
OBCG Group Tax Base and Tax Balances: T007K T007L T007F
# Financial Accounting (New) > Financial Accounting Global Settings (New) > Withholding Tax [ORFB]
SM30 Define Withholding Tax Types: T059P T059U
SM30 Define Withholding Tax Codes: T059Z T059O
SM30 Define Reasons for Exemption: T059V
SM30 Define Recipient Types: T059A T059B T059C T059K
SM30 Define Min/Max Amounts for Withholding Tax Types: T059MINMAX
# Financial Accounting (New) > Financial Accounting Global Settings (New) > Correspondence [ORFB]
OB77 Define Correspondence Types: T048 T048T
OB78 Assign Programs for Correspondence Types: T048B T048I T001F
OB96 Define Periods for Account Statements: T048K T048L
# Financial Accounting (New) > General Ledger Accounting (New) > Master Data [ORFB]
OB13 Edit Chart of Accounts List: T004
OBD4 Define Account Group: T077Z
OB53 Define Retained Earnings Account: T030
OB58 Define Financial Statement Versions: T011 T011T FAGL_011PC FAGL_011ZC FAGL_011TC
SM30 Edit G/L Account Texts: SKAT
# Financial Accounting (New) > General Ledger Accounting (New) > Business Transactions [ORFB]
OBXL Define Accounts for Differences: T030
OBA0 Define Tolerance Groups for G/L Accounts: T043S
GSP_RD Classify Document Types for Document Splitting: T8G12 T8G17 FAGL_SPLIT_FIELD
OB59 Define Valuation Methods: T044A
OBA1 Prepare Automatic Postings for Foreign Currency Valuation: T030H T030E T030F
OBYA Prepare Cross-Company Code Transactions: T001U T856 T856T
SM30 Define Account Determination for Down Payments: T074 T074T
# Financial Accounting (New) > General Ledger Accounting (New) > Closing > Interest [ORFB]
OB46 Define Interest Calculation Types: T056 T056X
OBAC Define Reference Interest Rates: T056R T056P
OB83 Enter Interest Values: T056P
OBV1 Interest Calculation: T033F T033G T033E
# Financial Accounting (New) > Accounts Receivable and Accounts Payable > Customer Accounts [ORFB]
OBD2 Define Account Groups with Screen Layout (Customers): T077D T077X T055 T055T
OBAR Assign Number Ranges to Customer Account Groups: T077D
OB05 Define Accounting Clerks: T001S T060
SM30 Define Industries: T016 T016T
SM30 Define Reasons for Blocking Payment: T008 T008T
# Financial Accounting (New) > Accounts Receivable and Accounts Payable > Vendor Accounts [ORFB]
OBD3 Define Account Groups with Screen Layout (Vendors): T077K T077Y
OBAS Assign Number Ranges to Vendor Account Groups: T077K
SM30 Define Minority Indicators: T059M T059T
# Financial Accounting (New) > Accounts Receivable and Accounts Payable > Business Transactions [ORFB]
OBB8 Maintain Terms of Payment: T052 T052U T041A
OBA3 Define Tolerances (Customers/Vendors): T043G T043GT
OBBE Define Reason Codes: T053R T053S T053G
OBXI Define Accounts for Cash Discount Granted: T030
FBMP Set Up All Company Codes for Payment Transactions: T042 T042B T042E T042Z T042A T042D T042I T042V T042R T042W T041B
SM30 Define Payment Block Reason for Payment Release: T008
SM30 Define Bank Determination: T042K T042L T042N
FBZP Define Value Dates and Payment Method Supplements: T042F T042H T042S
FBMP Set Up Country Payment Methods: T042Z T042T
SM30 Set Up Special G/L Indicators for Bills: T074 T045B T045L T046 T031
# Financial Accounting (New) > Accounts Receivable and Accounts Payable > Dunning [ORFB]
OB61 Define Dunning Areas: T047M
OB18 Define Dunning Block Reasons: T040S T040T
SM30 Define Dunning Keys: T040 T040A
FBMP Set Up Dunning Procedures: T047A T047B T047C T047E T047H T047 T047F
# Financial Accounting (New) > Bank Accounting [ORFB]
FI12 Define House Banks: T012 T012K T012T T012D
FCHI Define Number Ranges for Checks: PCEC
OT83 Make Global Settings for Electronic Bank Statement: T028B T028D T028G
FBCJC0 Set Up Cash Journal: TCJ_C_JOURNALS TCJ_CJ_NAMES
FBCJC2 Create, Change, Delete Business Transactions: TCJ_TRANSACTIONS
OT05 Define Source Symbols and Planning Levels: T036
OT13 Define Planning Groups: T035 T035T
# Financial Accounting (New) > Asset Accounting [ORFA]
EC08 Copy Reference Chart of Depreciation/Depreciation Areas: T096
OAOB Assign Chart of Depreciation to Company Code: T093C
OAOA Define Asset Classes: ANKA ANKT ANKB ANKV
AS08 Define Number Range Interval: NRIV
OADB Define Depreciation Areas: T093 T093A T093T T093B
OABT Depreciation Areas for Parallel Currencies: T093B
AO90 Assign G/L Accounts: T095 T095A T095B
OAYR Specify Intervals and Posting Rules: T093D
OAMK Set Reconciliation Accounts: SKB1
AFAMA Maintain Depreciation Key: T090NA T090NAT
AO73 Define Transaction Types for Acquisitions: TABW TABWT TABWG
OAV5 Define Evaluation Groups: T087 T087T
OAYK Define Low-Value Asset Amounts: T093B
OAK3 Define Asset Transfer Accounts: T091C
# Controlling > General Controlling [ORKS]
OKKP Maintain Controlling Area: TKA01 TKA00 TKA02
OKEQ Maintain Versions: TKA09
KANK Maintain Number Ranges for Controlling Documents: NRIV
# Controlling > Cost Element Accounting [ORKS]
OKB9 Automatic Account Assignment: TKA3A TKA3C
OKB2 Make Default Settings for Cost Elements: CSKB CSKU
OK17 Define Account Determination for Reconciliation: TRWCA
KAH1 Maintain Cost Element Groups: SETHEADER SETHEADERT SETLEAF SETNODE
# Controlling > Cost Center Accounting [ORKS]
OKA2 Define Cost Center Categories: TKA05 TKT05
KSV5 Maintain Distribution and Assessment: T811C T811F T811K T811S
KK01 Define Statistical Key Figures: TKA03
KL01 Define Activity Types: CSLA CSLT
# Controlling > Internal Orders [ORKA]
KOT2_FUNCAREA Define Order Types: T003O T003P TKO08
OK02 Define Status Profiles: TJ20 TJ20T TJ30 TJ30T TJ21
KONK Maintain Number Ranges for Orders: NRIV
OKO7 Maintain Settlement Profiles: TKB1A
SM30 Define Tolerance Limits for Availability Control: TBPFC TBPFM TAI08
# Controlling > Product Cost Controlling [OKKS]
OKKN Define Costing Variants: TCK03 TCK05 TCK01
OKKI Define Costing Types: TCK01
KZS2 Define Costing Sheets: T683 T683S
OKG1 Define Results Analysis Keys: TKKAP
OPR4_CK Define Origin Groups: TKKH1
# Controlling > Profitability Analysis [ORKE]
KEA0 Maintain Operating Concern: TKEB TKEBB TKEBT TKEF TKEFE TKEOE TVGAI TVGAP
KE4I Assign Value Fields: T258I T258M T258K
KEKE Activate Profitability Analysis: TKEBL TKEVG
KEDR Define Characteristic Derivation: TKEDR TKEDRS TKEDRSF TKEDRH TKEDRST T2501 T25A1 T2502 T25A2 K9RPRD8000010 K9RPRD8000020
KEI1 Define PA Transfer Structure for Settlement: TKB9A TKB9B TKB9C TKB9D TKB9F TKB9G
KE4U Define and Assign Valuation Strategy: TKEVA01 TKEVA02 TKEVA03 TKEVAS TKEVS
KEPD Define Distribution Profile for Planning: TKETD1 TKETD11 TKETD1T TKETD2 TKETD21
# Controlling > Profit Center Accounting [ORKS]
0KE5 Analyze Settings: TKA01 T8A00
3KEH Choose Additional Balance Sheet and P&L Accounts: T8A30
# Logistics - General > Material Master [OLMS]
OMS2 Define Attributes of Material Types: T134 T134T
MMNR Define Number Ranges for Each Material Type: NRIV
OMSF Define Material Groups: T023 T023T
OMSK Define Valuation Classes: T025 T025T T025K
OMS4 Define Material Statuses: T141 T141T
OMT3E Define Data Screens: T133A T133S
SM30 Assign Fields to Field Groups: T130F
OMS3 Define Industry Sectors and Industry-Sector-Specific Field Selection: T137 T137T
OMSY Maintain Company Codes for Materials Management: MARV
OMT0 Define Plant Parameters: T130W
SM30 Define Container Requirements: T144 T144T
SM30 Define External Material Groups: TWEW TWEWT
WG21 Define Product Hierarchies: T179 T179T
# Logistics - General > Product Data [OCS1]
OS24 Define BOM Usage: T416 TCS31
OS13 Define Item Categories: T418
OP4A Define Capacity Category: TC26
# Logistics - General > Classification [OCLA]
O1CL Maintain Object Types and Class Types: TCLA TCLAT TCLT TCLC TCLU
SM30 Define Characteristic Default Settings: TCLS
# Logistics - General > Document Management [OCS1]
DC10 Define Document Types: TDWA TDWAT TDWS TDWST TDWO TDWOT DMS_PH_CD1
DC30 Define Workstation Application: TDWP
DC20 Define Data Carrier: TDWD
# Logistics - General > Batch Management and Serial Numbers [OLMB]
OIS2 Define Serial Number Profiles: T377P T377P_T T377
# Logistics - General > Supplier Evaluation [OLME]
OMGU Define Weighting Keys: T147J
OMGI Define Criteria: T147G T147 T147A
# Materials Management > Purchasing > Master Data [OLME]
OME4 Create Purchasing Groups: T024
SM30 Define Texts for Info Records: T160T
SM30 Define Arrangement Types: T6B1 T6B1T
SM30 Define Laboratories and Offices: T024L T024X
# Materials Management > Purchasing > Purchase Requisition [OLME]
OMEB Define Document Types for Requisitions: T161 T161T T161A
OMGQ Set Up Release Procedure: T16FG T16FH T16FC T16FD T16FS T16FT T16FV T16FB T16FE T16FK T16FW T161S T161U
# Materials Management > Purchasing > Purchase Order [OLME]
OMEC Define Document Types for Purchase Orders: T161 T161T
OMF4 Define Screen Layout at Document Level: T162 T162K T162T
OMEU Set Tolerance Limits for Price Variance: T169G
OMGS Define Release Procedure for Purchase Orders: T16FG T16FC T16FS T16FV T16FL
SM30 Assign Schema to Purchasing Organization: T024E
M/08 Define Calculation Schema: T683 T683S T683T
M/06 Define Condition Types: T685 T685A T685T
OMGN Set Up Stock Transport Order: T161W T161V
SM30 Define Reasons for Cancellation: T165R T165M
SM30 Define Attributes of System Messages: T160M T100C
SM30 Define Reasons for Ordering: T16LA
# Materials Management > Purchasing > Conditions and Account Assignment [OLME]
OME9 Maintain Account Assignment Categories: T163K T163I T162K
OMGO Define Combination of Item Categories/Account Assignment Categories: T163 T163Y
OMGZ Define Confirmation Control Keys: T163L T163M T163D T163F T163G
SM30 Create Release Creation Profile: T163P
SM30 Define Purchase Order History Categories: T163B T163C
# Materials Management > Purchasing > Reporting [OLME]
SM30 Define Scope of List: T160B T160L T160Q T16LB T16LH T16LI T16LL T160C
SM30 Set Up Transaction Keys: T160 T160V T160D T160E
# Materials Management > Inventory Management and Physical Inventory [OLMB]
OMJJ Copy, Change Movement Types: T156 T156T T156B T156Q T156S T156M T156W T156N T157E T157H
OMBS Record Reason for Goods Movements: T157D T157E
SM30 Set Up Manual Reservations: T158 T158B
SM30 Create Storage Location Automatically: T159L
SM30 Define Attributes of System Messages: T160M T100C
OMC0 Set Tolerance Limits for Goods Receipt: T169G
OMBC Set Missing Parts Check: T159L
OMJD Print Control: T159O T159P T159Q T159S T159E T159T
OMBP Settings for Physical Inventory: T064T T150 T150F
OMCO Cycle Counting: T159C
OMJ2 Define Tolerances for Physical Inventory Differences: T043I T043T
SM30 Set Allowed Goods Movement Codes: T158G
OMBR General Settings for Movement Types: T156X T148 T148T
# Materials Management > Valuation and Account Assignment [OLMB]
OMWC Configure Split Valuation: T149 T149A T149B T149C T149D T149T
OMWD Group Together Valuation Areas: T001K
OMSK Define Valuation Classes for Posting: T025 T025T
OBYC Configure Automatic Postings: T030 T030B T030R T030W T030X T030Y
OMWM Define Valuation Control: T001K
# Materials Management > Logistics Invoice Verification [OLMR]
OMR6 Set Tolerance Limits: T169G
OMR2 Maintain Default Values for Tax Codes: T169V
OMRX Vendor-Specific Tolerances: LFB1
OMRM Define Attributes of System Messages: T160M T100C
OMRH Specify Automatic Status Change: T169F
OMR4 Define Document Type and Number Ranges: T169F
SM30 Determine Posting for Direct Entry: T169P T169K T169
SM30 Define Reasons for Reversal: T041C T041CT
# Sales and Distribution > Master Data [OLSD]
OVS9 Define Customer Groups: T151 T151T T188
OVR0 Define Sales Districts: T171 T171T
OVSI Define Price List Categories for Customers: T189 T189T
OVR1 Define Regional Zones: TZONE TZONT
OVSG Define Incoterms: TINC TINCT
OVS5 Define Customer Classifications: TKUKL TKUKT
SM30 Define Item Category Groups: TPTM TPTMT
OVK1 Define Tax Determination Rules: TSTL
OVK3 Tax Relevancy of Master Records: TSKD TSKM TSKMT
SM30 Define Customer Group Fields: TVV1 TVV1T TVV2 TVV2T TVV3 TVV3T
SM30 Define Material Groups: TVM1 TVM1T T178 T178T
OVXN Define Partner Functions: TPAR TPART TPAER TPAUM TKUPA EDPAR
SM30 Define Hierarchy Types: THIT THITT
# Sales and Distribution > Basic Functions > Pricing [OLSD]
V/06 Define Condition Types: T685 T685A T685T T685B T685Z
V/07 Maintain Access Sequences: T682 T682I T682Z T682T
V/08 Maintain Pricing Procedures: T683 T683S T683T T683U
OVKK Define Pricing Procedure Determination: T683V
V/03 Create Condition Tables: T681 T681F T681T T681A T681Z
VOFM Maintain Requirements and Formulas: TFRM TFRMT
# Sales and Distribution > Basic Functions > Account Assignment and Receivables [OLSD]
OVK8 Assign Material Account Assignment Groups: TVKM TVKMT
OVK5 Assign Customer Account Assignment Groups: TVKT TVKTT
OV34 Define Account Keys: T687
VKOA Assign G/L Accounts: C001
OVAK Define Credit Limit Check: TVAK TVAKT
OVA8 Define Automatic Credit Control: T691F T691A T691T T691G T691B
SM30 Set Credit/Receivables Risk Category: T691C T691D T691E T691H
# Sales and Distribution > Basic Functions > Output Control and Texts [OLSD]
V/30 Maintain Output Types: TNAPR T685B TNATI
VOTXN Define and Assign Text IDs: TTXID TTXIT TTXOB TTXOT TTXER
OVA2 Define Incompleteness Procedures: TVUV TVUVT TVUVF TVUVG TVUVS
SM30 Maintain Item Weight Groups: TVLGT TVLGZ
# Sales and Distribution > Sales [OLSD]
VOV8 Define Sales Document Types: TVAK TVAKT TVAKZ
OVAU Define Order Reasons: TVAU TVAUT
OVAG Define Reasons for Rejection: TVAG TVAGT
OVAS Define Blocking Reasons: TVAST
VOV7 Define Item Categories: TVAP TVAPT
VOV4 Assign Item Categories: T184 T184L
VOV6 Define Schedule Line Categories: TVEP TVEPT
VOV5 Assign Schedule Line Categories: TVEPZ
VTAA Maintain Copy Control for Sales Documents: TVCPA
VTLA Maintain Copy Control for Deliveries: TVCPL
VTFL Maintain Copy Control for Billing Documents: TVCPF
SM30 Define Purchase Order Types: T176 T176T
SM30 Define Reasons for Substitution: TVSU TVSUT
SM30 Define Special Processing Indicators: TVSAK TVSAKT
# Sales and Distribution > Billing [OLSD]
VOFA Define Billing Types: TVFK TVFKT
OVV3 Define Blocking Reason for Billing: TVFS TVFST TVFSP
SM30 Maintain Date IDs: TVTB
# Sales and Distribution > Foreign Trade [OLSD]
OVE1 Define Commodity Codes / Import Code Numbers By Country: T604 T604T T604F T604N
SM30 Define Modes of Transport: T618 T618T
SM30 Define Procedures and Default: T616 T616T
SM30 Define Customs Offices: T615
# Logistics Execution > Shipping [OLSD]
OVLK Define Delivery Types: TVLK TVLKT TVSHP
OVLP Define Item Categories for Deliveries: TVLP
OVLS Define Reasons for Blocking in Shipping: TVLS TVLST TVLSP
OVL2 Assign Shipping Points: TVSTZ
SM30 Define Shipping Conditions: TVSB TVSBT
SM30 Define Packing Material Types: TVTY TVTYT TERVH
SM30 Define Material Group for Packaging Materials: TVEGR TVEGRT
# Logistics Execution > Transportation [OLSD]
0VTK Define Shipment Types: TVTK TVTKT
0VTC Define Routes and Stages: TVRO TVROT TROLZ TVKN TVKNT
0VTA Define Modes of Transport: TVTR TVTRT
0VTD Define Shipping Types: T173 T173T
SM30 Define Shipment Cost Types and Item Categories: TVFT TVFTK
# Logistics Execution > Warehouse Management [OLML]
OMM6 Define Storage Type: T301 T301T T331
SM30 Define Storage Sections: T302 T304
SM30 Define Storage Bin Types: T303
OMLJ Define Movement Types: T333
OMLY Activate Storage Type Search: T334T T305
SM30 Assign Warehouse Number to Plant and Storage Location: T320
SM30 Define Storage Unit Types: T307
# Quality Management [OLQB]
QCC0 Define Inspection Types: TQ30 TQ30T TQ31 TQ32
QS41 Edit Code Groups and Codes: QPGR QPCD QPCT
QS51 Edit Selected Sets: QPAM QPAC
SM30 Define Notification Types: TQ80 TQ80_T
# Plant Maintenance and Customer Service [OLIA]
OIMN Define Types of Technical Objects: T370K
SM30 Define Object Category: T370T T370U T370A T370F T370F_T
SM30 Define Plant Sections: T357 T370C
OIOA Configure Order Types: T003O T350
SM30 Define Maintenance Activity Types: T353I T353I_T
SM30 Define Priorities: T356
SM30 Define Maintenance Item Category: T399P
# Production [OPP1]
OPJ8 Maintain Control Keys: T430 T430T
OP10 Define Standard Texts: T435 T435T
OPJ7 Define Task List Status: T412
OP45 Define Work Center Keys and Formulas: TC23 TC24 TC25
OPPE Define Floats (Scheduling Margin Key): T436A
OPPQ Carry Out Overall Maintenance of Plant Parameters: T399D T399X
OPPR Define MRP Types and MRP Controllers: T438A T438T T024D T438R T438M MDLV
OMI4 Check Lot-Sizing Procedure: T439A
OMD9 Define Special Procurement: T460A T460T
OPL8 Define Order-Type-Dependent Parameters: T399X TCO41 TCO43 TCO43T
OPJG Define Production Scheduler: T024F
SM30 Define Reasons for Variances: TRUG TRUGT
OPJJ Define Scope of Check: T441V
OPPS Maintain Requirements Types and Classes: T459A T459W T459K
OPK4 Define Confirmation Parameters: TCORU
SM30 Define Status Profiles for Production: TJ20 TJ30
# Project System [OPSA]
OPSA Create Project Profile: TCJ41 TCJ4T
OPS6 Specify Persons Responsible for WBS Elements: TCJ04 TCJ05
OPSR Define Project Types: TCJ1 TCJ1T
OPUU Maintain Network Profiles: TCN41 TCA41
OPS9 Define Budget Profiles: TBPFC
SM30 Define Status Profiles for Projects: TJ20 TJ21
# Personnel Management > Personnel Administration [OPAD]
SM30 Set Up Payroll Areas: T549A T549Q T549S T549N T549R
SM30 Define Marital Status: T502T
SM30 Create Personnel Actions: T529A T529T T530 T530T T588B T588D T588T
SM30 Define Jobs and Positions: T513 T513S T528T T527X
SM30 Define Forms of Address: T522 T522T T522G
SM30 Define Employment Contracts: T547S T542A T542T T547T
SM30 Define Family Members: T577 T577S
SM30 Revise Pay Scale Groups and Levels: T510 T510A T510G T510U
SM30 Define Subtypes: T591A T591S
# Personnel Management > Organizational Management [OOOM]
PPOC Set Up Organization and Staffing: HRP1000 HRP1001
SM30 Maintain Control Table: T77S0
# Time Management [OPTM]
SM30 Define Work Schedules: T508A T550A T550S T551A
SM30 Define Absence Types: T554S T554T
# Payroll: India [OPYI]
SM30 Create Wage Type Catalog: T512W T512T T512Z T591B
SM30 Define Processing of Payroll Results: T52C0 T52C1 T52CD
SM30 Assign Symbolic Accounts: T52EL T52EK T52EKT T521B
SM30 Maintain Payroll Control: T569V
# Logistics - General > Tax on Goods Movements (India) [ORFB]
SM30 Maintain Company Code Settings: J_1IINDCUS J_1IEXCDEFN J_1IEXCREF
SM30 Maintain Plant Settings: J_1IWRKCUS J_1IREGSET J_1IEXGRPS J_1IEXSRDET
SM30 Define Business Places: J_1BBRANCH
SM30 Maintain Withholding Tax Certificates: J_1IEWT_CERT J_1IEWT_CERTNO J_1IEWT_CUST
`;
export const entries = () => { const out = []; let path, area; for (const l of MENU.trim().split('\n')) { const h = l.match(/^# (.+) \[(\w+)\]$/); if (h) { path = h[1].split(' > '); area = h[2]; continue; } const [, tcode, text, list] = l.match(/^(\S+) (.+): ([\w ]+)$/) || (() => { throw new Error('Menu line: ' + l); })(); out.push({ path, area, tcode, text, tables: list.split(' ') }); } return out; };

const ROOT = 'SAP Customizing Implementation Guide', TREE = 'SIMG', id = s => createHash('md5').update('IMG/' + s).digest('hex').toUpperCase();
export function menu(sys, c) {
  const { db } = sys, by = 'SAP', on = '20050301', E = { SPRAS: 'E' }, stamp = { FUSER: by, FDATE: on, FTIME: '120000', LUSER: by, LDATE: on, LTIME: '120000' }, full = new Map(), known = new Set(db.query('SELECT "TCODE" t FROM "TSTC"').map(x => x.t));
  const has = t => full.get(t) ?? full.set(t, !!tables[t] && !['VIEW', 'INTTAB'].includes(tables[t].category) && db.count(t) > 0).get(t);
  const tree = id('structure'), nodes = new Map(), last = new Map(), when = +(on + '120000');
  const node = (key, parent, text, leaf) => { if (nodes.has(key)) return nodes.get(key); const n = id(key); nodes.set(key, n); const row = { TREE_ID: tree, NODE_ID: n, PARENT_ID: parent || '', NODE_TYPE: leaf ? 'IMG' : parent ? 'IMG0' : 'IMGR', W_SUBNODES: leaf ? '' : 'X', ...stamp, FRELEASE: '600', LRELEASE: '600' }; const left = last.get(parent); if (left) row.BROTHER_ID = left; last.set(parent, n); db.insert('TNODEIMG', row); db.insert('TNODEIMGT', { ...E, TREE_ID: tree, NODE_ID: n, TEXT: text.slice(0, 75) }); return n; };
  // Transactions that only open one table for maintenance. The list of transactions we have leaves many of them out.
  const missing = new Set(); for (const e of entries()) { const main = e.tables.find(has); if (main && !known.has(e.tcode) && !missing.has(e.tcode)) { missing.add(e.tcode); db.insert('TSTC', { TCODE: e.tcode, DYPNO: '0000' }); db.insert('TSTCT', { SPRSL: 'E', TCODE: e.tcode, TTEXT: e.text.slice(0, 36).trim() }); if (!db.count('TSTCP', { TCODE: e.tcode })) db.insert('TSTCP', { TCODE: e.tcode, PARAM: `/*SM30 VIEWNAME=${main};UPDATE=X;` }); known.add(e.tcode); } }
  db.insert('TTREE', { ID: tree, TYPE: 'IMG', NODE_ID: id(ROOT), TREE_ID: tree, MASTERLANG: 'E', RESPONSIBL: by, ...stamp, FRELEASE: '600', LRELEASE: '600' }); node(ROOT, '', ROOT);
  let n = 0; const objects = new Map(), acts = new Set();
  for (const e of entries()) {
    const real = e.tables.filter(has); if (!real.length) continue; let key = ROOT, parent = id(ROOT); for (const p of e.path) { key += '/' + p; parent = node(key, parent, p); }
    let act = `SIMG_CFMENU${e.area}${e.tcode !== 'SM30' ? e.tcode : real[0]}`.slice(0, 20); for (let i = 2; acts.has(act); i++) act = act.slice(0, 18) + String(i).padStart(2, '_'); acts.add(act);
    const leaf = node(key + '/' + e.text, parent, e.text, true), T = e.tcode; n++;
    db.insert('TNODEIMGR', { NODE_ID: leaf, REF_TYPE: 'COBJ', REF_OBJECT: act, R_SEQUEN: 1, DEFAULTREF: 'X' });
    db.insert('CUS_IMGACH', { ACTIVITY: act, DOCU_ID: act, ATTRIBUTES: act, C_ACTIVITY: act, TCODE: T, ...stamp }); db.insert('CUS_IMGACT', { ...E, ACTIVITY: act, TEXT: e.text.slice(0, 75) });
    db.insert('CUS_ACTH', { ACT_ID: act, ACT_TYPE: 'C', TCODE: T === 'SM30' ? '' : T, FUSER: by, LUSER: by, FDATETIME: when, LDATETIME: when }); db.insert('CUS_ACTT', { ...E, ACT_ID: act, TEXT: e.text.slice(0, 75) });
    db.insert('CUS_ATRH', { ATTR_ID: act, ROADMAP_ID: '204', COUNTRY: '', ACTIVITY: 1, CRITICAL: 1, FUSER: by, LUSER: by, FDATETIME: when, LDATETIME: when }); db.insert('CUS_ATRT', { ...E, ATTR_ID: act, TEXT: e.text.slice(0, 75) });
    real.forEach((t, i) => { db.insert('CUS_ACTOBJ', { ACT_ID: act, OBJECTTYPE: 'S', OBJECTNAME: t, TCODE: T, IMG_POS: i + 1 }); db.insert('CUS_ACTOBT', { ...E, ACT_ID: act, OBJECTTYPE: 'S', OBJECTNAME: t, TCODE: T, TEXT: (tables[t].text || t).slice(0, 75) }); objects.set(t, tables[t]); });
  }
  for (const [t, d] of objects) { if (!db.count('OBJH', { OBJECTNAME: t, OBJECTTYPE: 'S' })) db.insert('OBJH', { OBJECTNAME: t, OBJECTTYPE: 'S', CLIDEP: ['MANDT', 'CLIENT', 'RCLNT'].includes(d.keys[0]) ? 'X' : '', LANGDEP: d.keys.some(k => /^SPR/.test(k)) ? 'X' : '', OBJCATEG: 'CUST', TRCOMPLETE: 'X', LUSER: by, LDATE: on, OBJTRANSP: '2', IMPORTABLE: '2', CURSETTING: ['TCURR', 'T001B', 'NRIV'].includes(t) ? 'X' : '' }); if (!db.count('OBJS', { OBJECTNAME: t, OBJECTTYPE: 'S', TABNAME: t })) db.insert('OBJS', { OBJECTNAME: t, OBJECTTYPE: 'S', TABNAME: t, DDIC: 'X', PRIM_TABLE: 'X' }); }
  if (!db.count('TROADMAP')) { db.insert('TROADMAP', { ROADMAP_ID: '204', IMG_OK: 'X', TYPE: 'R' }); db.insert('TROADMAPT', { ...E, ROADMAP_ID: '204', TEXT: 'Establish Functions and Processes' }); }
  return n;
}
