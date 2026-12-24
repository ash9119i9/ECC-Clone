// What SAP delivers in its smaller settings tables, and what consultants add to them. Only tables that are still empty are filled, so nothing another part of the build wrote is touched.
import { pad } from '../../../core/util.js';
// "TABLE FIELD FIELD ...; FIXED=value": then one row per line, values between |. TABLE+TEXTTABLE KEY.. TEXT writes the key to the first and key, language and text to the second table.
const ROWS = `
T246 WOTNR KURZT LANGT; SPRSL=E
1|MO|Monday
2|TU|Tuesday
3|WE|Wednesday
4|TH|Thursday
5|FR|Friday
6|SA|Saturday
7|SU|Sunday
T002T SPRSL SPTXT; SPRAS=E
E|English
D|German
F|French
S|Spanish
I|Italian
N|Dutch
P|Portuguese
J|Japanese
1|Chinese
6|Croatian
T002C SPRAS LAINST LAKETT; LADATUM=20140310
D|1|E
E|1|D
TPARAT PARAMID PARTEXT; SPRACHE=E
BUK|Company code
WRK|Plant
LAG|Storage location
MAT|Material number
LIF|Vendor number
KUN|Customer number
BES|Purchasing document number
BAN|Purchase requisition number
EKO|Purchasing organization
EKG|Purchasing group
BLN|Accounting document number
GJR|Fiscal year
SAK|G/L account number
KOS|Cost center
CAC|Controlling area
AUN|Sales document number
VKO|Sales organization
VTW|Distribution channel
SPA|Division
VF|Billing document number
VL|Delivery number
ANR|Order number
PSP|WBS element
AN1|Asset main number
AN2|Asset sub-number
MBN|Material document number
MJA|Material document year
EQN|Equipment number
LGN|Warehouse number
PER|Personnel number
T006D+T006T DIMID TXDIM
AAAADL|No dimension
LENGTH|Length
SURFAC|Area
VOLUME|Volume
MASS|Mass
TIME|Time
ENERGY|Energy
T006J ISOCODE ISOTXT; LANGU=E
EA|Each
PCE|Piece
KGM|Kilogram
GRM|Gram
TNE|Metric ton
MGM|Milligram
MTR|Meter
CMT|Centimeter
MMT|Millimeter
KMT|Kilometer
LTR|Liter
MLT|Milliliter
MTQ|Cubic meter
MTK|Square meter
CT|Carton
RO|Roll
SET|Set
PR|Pair
HUR|Hour
DAY|Day
KWH|Kilowatt hour
T005X LAND XDEZP DATFM TIMEFM
IN|X|1|0
DE||1|0
US|X|2|1
GB|X|1|0
IT||1|0
NL||1|0
CN|X|4|0
JP|X|4|0
AE|X|1|0
SG|X|1|0
T005N LAND1 NAMEFORMAT
IN|01
DE|01
US|01
GB|01
T008T ZAHLS TEXTL; SPRAS=E
|Free for payment
*|Skip account
A|Blocked for payment
B|Blocked for payment
N|Postproc.inc.pmnt
P|Payment request
R|Invoice verification
V|Payment clearing
T016+T016T BRSCH BRTXT
0001|Engineering
0002|Steel
0003|Chemicals
0004|Trade
0005|Transport
0006|Services
0007|Energy
0008|Public sector
T001R BUKRS WAERS REINH
1000|INR|1
2000|INR|1
T010O+T010P OPVAR OPVTX
0|SAP standard variant
1000|Posting periods India
3000|Posting periods Germany
T030B KTOSL BSCHS BSCHH
AKO|40|50
AUM|89|99
BSX|89|99
DIF|86|96
EIN|40|50
EKG|40|50
FRL|86|96
FRN|40|50
GBB|81|91
KDM|83|93
KDR|83|93
KON|40|50
PRD|83|93
UMB|83|93
VBR|40|50
VST|40|50
MWS|40|50
WRX|86|96
SKT|40|50
SKE|40|50
KDF|40|50
ZDI|40|50
BUV|40|50
T030W KTOSL LTEXT KTEXT; SPRAS=E
AUM|Expense/revenue from stock transfer|Stock transfer diff.
BSX|Inventory posting|Inventory posting
DIF|Materials management small differences|MM small differences
EIN|Purchase account|Purchase account
FRL|External activity|External activity
FRN|External activity, delivery costs|Ext.act., del.costs
GBB|Offsetting entry for inventory posting|Offsetting entry
KDM|Materials management exch.rate diffs|MM exch.rate diffs
KDR|MM exchange rate rounding differences|MM exch.rate round.
KON|Consignment payables|Consignment payables
PRD|Cost (price) differences|Price differences
UMB|Gain/loss from revaluation|Revaluation
WRX|GR/IR clearing account|GR/IR clearing
VST|Input tax|Input tax
MWS|Output tax|Output tax
SKT|Cash discount expense|Cash disc. expense
SKE|Cash discount received|Cash disc. received
KDF|Exchange rate difference in open items|Exch.rate diff. OI
ZDI|Payment differences by reason code|Payment differences
BUV|Clearing between company codes|Intercompany clear.
WIT|Extended withholding tax|Withholding tax
T030X+T030Y GRUPP LTEXT
RMK|Materials Management Postings (MM)
FWA|Exchange Rate Differences
MWS|Taxes on Sales/Purchases
ZAL|Payment Program
SKO|Cash Discount
BUK|Clearing Between Company Codes
WIT|Extended Withholding Tax
T030F RSMET UMMNT MON01 PROZ1 MON02 PROZ2 MON03 PROZ3
1|01|03|020|06|050|12|100
T040 MSCHL MAXST XSEPD
1|1|
2|2|
Z|0|X
T040A MSCHL TEXT1; SPRAS=E
1|Dun only to level 1
2|Dun only to level 2
Z|Dunning letter shows the item separately
T043I INVPR BUKRS MAXBT MAXEB
|1000|500000|100000
|2000|200000|50000
|3000|10000|2500
T043GT BUKRS TOGRU TXT30; SPRAS=E
1000||Standard tolerances
2000||Standard tolerances
T047M BUKRS MABER
1000|01
2000|01
3000|01
T047F SAART SORTF FELDN OFFSE LENGT
1|1|MAHNS|00|01
1|2|KOART|00|01
1|3|KONKO|00|10
T048 EVENT XKONT XBELG ANZDT XBUKR
SAP01||X|0|X
SAP06|X||2|X
SAP08|X||1|X
SAP09||X|0|X
SAP14|X||1|X
T048T EVENT LTEXT; SPRAS=E
SAP01|Payment notice with line items
SAP06|Account statement
SAP08|Open item list
SAP09|Internal document
SAP14|Balance confirmation
T048B EVENT PROGN VARIA; BUKRS=
SAP01|RFKORD00|SAP01
SAP06|RFKORD10|SAP06
SAP08|RFKORD10|SAP08
SAP09|RFKORD30|SAP09
T048K XAUSZ
1
2
T048L XAUSZ TEXT1; SPRAS=E
1|Weekly account statement
2|Monthly account statement
T053G AVSRT ANZTG
01|30
02|60
T055 KOART GRUPP FELDN
K|01|LFBK-BANKL
K|01|LFBK-BANKN
K|01|LFBK-BANKS
K|02|LFB1-ZTERM
K|02|LFB1-ZWELS
D|01|KNB1-ZTERM
D|02|KNKK-KLIMK
T055T KOART GRUPP TXT25; SPRAS=E
K|01|Bank details
K|02|Payment terms
D|01|Payment terms
D|02|Credit limit
T056R REFERENZ ZILABEZ ZIKUBEZ DATAB WAERS
SBI_PLR|Prime lending rate of the house bank|Prime rate|20140401|INR
BASIS|Base rate, German central bank|Base rate|20230101|EUR
T056P REFERENZ DATAB ZSOLL
SBI_PLR|79859598|14.75
SBI_PLR|79809598|13.7
SBI_PLR|79779393|14.85
SBI_PLR|79749684|15
BASIS|79769898|1.62
BASIS|79769298|3.12
BASIS|79759898|3.62
BASIS|79759298|3.37
BASIS|79749898|2.27
T059A QSREC LAND1
CO|IN
OT|IN
T059B QSREC RCTXT; SPRAS=E LAND1=IN
CO|Companies
OT|Others
T059M+T059T MINDK MTEXT
1|Micro enterprise
2|Small enterprise
3|Medium enterprise
4|Not registered as MSME
T059V WT_WTEXRS LAND1
01|IN
02|IN
T059O WT_QSCOD TEXT40; LAND1=IN
194C|Payments to contractors
194J|Fees for professional services
194I|Rent
194H|Commission or brokerage
194Q|Purchase of goods
195|Payments to non-residents
T046 WSTKZ WSATZ
1|0.05
T060 OWNER KOART AWTYP VERSN XAUSW SLREP
SAP|D|01|1|X|RFDRRE01
SAP|D|05|1|X|RFDRRE05
SAP|K|01|1|X|RFKRRE01
TCURM MBEQU LVS_CUS MMKON_CUS CHARG
|1|X|2
TVSA SMART VBTYP_01
A|J
T|J
F|C
TVSU SUGRD SUDRU SUBAR
0001|X|
0003||A
TVSUT SUGRD VTEXT; SPRAS=E
0001|Advertising campaign
0003|Customer material
TVSAK+TVSAKT SDABW BEZEI
0001|Express delivery
0002|Crane needed for unloading
TVLGZ LIMEH LFDNR LIGEW GRULG
KG|001|100|0001
KG|002|1000|0002
KG|003|9999999|0003
TVLGT GRULG VTEXT; SPRAS=E
0001|Up to 100 kg
0002|Up to 1000 kg
0003|Full truck load
TVAST AUFSP VTEXT; SPRAS=E
01|Technical check
02|Price open
TVM1+TVM1T MVGR1 BEZEI
001|Standard range
002|Special range
003|Spare parts
TVV1+TVV1T KVGR1 BEZEI
001|Key account
002|Regional account
TVV2+TVV2T KVGR2 BEZEI
001|Water supply
002|Process industry
003|Irrigation
TVTB TETBE
0001
0002
0003
0005
TNTP NUMTP PRFZA PGEAN LNEAN
HE|EA|20|13
IE|EA|20|13
UC|EA|20|12
TNTPB NUMTP NTBEZ; SPRAS=E
HE|Manufacturer EAN
IE|Internal EAN (not possible for unit EA)
UC|UPC code
TNATI KAPPL KSCHL OBJDES; SPRAS=E
EF|NEU|Purchase order
EF|MAHN|Reminder
V1|BA00|Order confirmation
V2|LD00|Delivery note
V3|RD00|Invoice
T618T LAND1 EXPVZ BEZEI; SPRAS=E
IN|1|Sea transport
IN|4|Air transport
IN|3|Road transport
DE|1|Sea transport
DE|3|Road transport
DE|4|Air transport
T137T MBRSH MBBEZ; SPRAS=E
M|Mechanical engineering
C|Chemical industry
P|Pharmaceuticals
A|Plant engin./construction
T137 MBRSH
M
C
P
A
T144+T144T BEHVO BVTXT
01|Metal box
02|Wire mesh box
03|Drum
04|Closed container
T133S BILDS PSTAA
21|2
11|2
T147G HKRIT KRTXT KURZTXT
01|Price|Price
02|Quality|Qualit
03|Delivery|Deliv.
04|Service and support|Servic
05|External service|ExtSer
T147J GEWSL
01
02
T147A EKORG HKRIT KRAEN
1000|01|X
1000|02|X
1000|03|X
1000|04|
T150 BSTAR SOBKZ BWARS BWARH
1||701|702
2||703|704
4||707|708
1|E|701|702
1|K|701|702
1|Q|701|702
T156C LBBSA XLABST XINSME XSPEME XRETME XUMLME XEINME
01|X|||||
02||X||||
04||||X||
05|||||X|
06|||||X|
07|||X|||
10||||||X
T157B FELDV FTEXT; SPRAS=E
LABST|Unrestricted use
INSME|Qual. inspection
SPEME|Blocked
EINME|Restricted-use
RETME|Returns
UMLME|Stock transfer
RESMG|Reserved
BSTMG|On-order stock
T157E BWART GRUND GRTXT; SPRAS=E
122|0001|Poor quality
122|0002|Incomplete
122|0003|Damaged
551|0001|Shrinkage
551|0002|Spoiled
T157H TCODE BWART SOBKZ HTEXT; SPRAS=E
MIGO|101||Goods receipt for purchase order into warehouse/stores
MIGO|122||Return delivery to vendor
MIGO|201||Goods issue for cost center
MIGO|261||Goods issue for order
MIGO|311||Transfer posting storage location to storage location
MIGO|551||Scrapping from unrestricted-use stock
MIGO|561||Entry of stock balances: unrestricted-use stock
T158N VGART TCODE
WE|MB01
WA|MB1A
WL|VL02N
WF|MB31
WR|MB05
T158 TCODE TRTYP BLART VGART KZBEW
MIGO|H|WE|WE|B
MB01|H|WE|WE|B
MB1A|H|WA|WA|
MB1B|H|WA|WA|
MB1C|H|WE|WA|
MB31|H|WE|WF|F
MBST|H||WS|
MI07|H|SA|WI|
MI10|H|SA|ID|
VL02N|H|WL|WL|L
T158B TCODE BWART
MIGO|101
MIGO|102
MIGO|122
MIGO|201
MIGO|261
MIGO|311
MIGO|551
MB1A|201
MB1A|261
MB1A|551
MB1B|311
MB1C|561
T158I TCODE TRTYP VGART
MI01|H|IB
MI02|V|IB
MI03|A|IB
MI04|H|IZ
MI05|V|IZ
MI06|A|IZ
MI07|V|WV
MI09|H|IZ
MI10|H|ID
MI20|A|
T158V VGART XMKPF XIKPF XRKPF
WE|X||
WF|X||
WA|X||
WI|X||
WL|X||
WR|X||
WS|X||
WO|X||
WQ|X||
WH|X||
IB||X|
IZ||X|
ID||X|
IN||X|
IA||X|
IS||X|
RS|||X
T158W VGART LTEXT; SPRAS=E
WE|Goods receipt for purchase order
WF|Goods receipt for order
WA|Goods issue, transfer posting, other
WI|Goods issue for physical inventory
WL|Goods issue for delivery note
WR|Reversal of goods movement
WS|Cancel material document
WO|Subsequent adjustment
WQ|Goods movement for usage decision
IB|Physical inventory document
IZ|Physical inventory count
ID|Count and difference
IN|Recount
IA|Change physical inventory document
RS|Reservation
T159C WERKS ABCIN ANINV PZINV
1010|A|012|05
1010|B|006|07
1010|C|002|10
1020|A|006|05
1020|B|003|07
1020|C|001|10
T159P TDDEST TDIMMED XMEHR
LP01|X|
T159Q KZDRU TEXT30
1|Individual slip
2|Indiv.slip w.inspection text
3|Collective slip
T159T KZDRU TEXT30; SPRAS=E
1|Individual slip
2|Indiv.slip w.inspection text
3|Collective slip
T159V TRANS_ID NAME; LANGU=E
A01|Goods receipt
A02|Return delivery
A03|Cancellation
A04|Display
A05|Release GR blocked stock
A06|Subsequent delivery
A07|Goods issue
A08|Transfer posting
T064T XZAEL XDIFF XLOEK STEXT; SPRAS=E
|||Not yet counted
X|||Counted
X|X||Recount required
||X|Deleted
T160E EFUBE EFUBT; SPRAS=E
01|All authorizations
02|Without prices
T160D EFUBU EPRSA EPRSZ EOHNM ERFBL ERFAN ERFKW
01|X|X|X|X|X|X
02|||X|X|X|
T160L LISTU SORSU SOKNT SOBED SOZWO
BEST||||
ALLES|X|X|X|X
BESTWE|X|||
EINT||X||
T160B TCODE TRTYP BSTYF SELPA LISTU
ME2L|A|X||BEST
ME2M|A|X||BEST
ME2N|A|X||BEST
ME2K|A|X||BEST
ME2C|A|X||BEST
T160T SELPA SELTX; SPRAS=E
ANLIEF|Outward delivery exists
RECHNUNG|Outstanding invoices
WE101|Goods receipt outstanding
RUECKSTAND|Overdue deliveries
FRG-BAUST|Release open
T161A BANBS BANPT BSTTP BSTBS BSTPT KONTI
NB||F|NB||
NB|2|F|NB|2|
NB|3|F|NB|3|
NB|9|F|NB|9|
NB||A|AN||
T161U FRGKZ FKZTX; SPRAS=E
1|Request for quotation
2|RFQ/purchase order
3|MRP
4|RFQ/PO no change of date
A|Fixed RFQ
B|Fixed RFQ/purchase order
X|Blocked
T161M KVEWE KAPPL DRUVO KSCHL
B|EF|1|NEU
B|EF|2|NEU
B|EF|3|MAHN
B|EA|1|NEU
T161R BSTYP BSART PSTYP TAGE1 TAGE2
F|NB||0|180
F|FO||0|180
K|MK||0|360
A|AN||0|90
T161V BSTYP BSART RESWK LFART PRREG
F|UB|1010|UL|A
F|UB|1020|UL|A
F|UB|2010|UL|A
T161W RESWK WERKS BSTYP BSART
1010|1020|F|UB
1020|1010|F|UB
1010|2010|F|UB
T162T FLREF FLRTX; SPRAS=E
NBF|Standard purchase order
FOF|Framework order
UBF|Stock transport order
NBB|Purchase requisition
ANA|Request for quotation
PT0|Item category standard
PT3|Item category subcontracting
PT9|Item category service
PR1|Fields for price display
T163B BEWTP TBTKZ
E|
Q|
R|
D|
N|X
K|
A|
L|
T163C BEWTP BEWTK BEWTL; SPRAS=E
E|GR|Goods receipt
Q|IR-L|Invoice receipt
R|IR|Invoice receipt
D|SEnt|Service entry
N|DCIR|Subseq. debit ERS
K|AccM|Account maintenance
A|DPyt|Down payment
L|DlNt|Delivery note
T163I KNTTP KNTTX; SPRAS=E
A|Asset
C|Sales order
E|Ind. cust. w. KD-CO
F|Order
K|Cost center
M|Ind. cust. w/o KD-CO
N|Network
P|Project
Q|Proj. make-to-order
U|Unknown
T163L+T163M BSTAE BSBEZ
0001|Confirmations
0004|Inbound delivery
T163D IBTYP EBTYP
1|AB
2|LA
3|TR
T163P WERKS ABUEB FRUSA LRUSA FABHO LABHO
1010|0001|X|X|030|180
T165R+T165M ABSGR ABSGR_TXT
01|Order entered twice
02|Requirement no longer exists
03|Supplier cannot deliver
04|Wrong supplier
T166U DRUVO BSTYP BSART DRTYP DRNUM; SPRAS=E
1|F|NB|Purchase order|PO number/date
1|F|FO|Framework order|PO number/date
1|F|UB|Stock transport order|PO number/date
1|K|MK|Quantity contract|Agreement number/date
1|K|WK|Value contract|Agreement number/date
1|A|AN|Request for quotation|RFQ number/date
2|F|NB|Change to purchase order|PO number/date
T16LA UPDKZ UPDT1 UPDT2; SPRAS=E
N|NotE|Not edited
B|PO|PO created
A|RFQ|RFQ
K|Ctrc|Contract
L|SchA|Sched.agmt
T16LB LSTUB ALVGR
A|
F|
ALV|X
T16LE LLIST LLITX; SPRAS=E
001|Requisition header line
002|Material and quantity
003|Delivery date and plant
004|Account assignment
005|Source of supply
T16LH TCODE LSTUB
ME5A|ALV
ME54|A
ME57|A
ME59N|A
T16FL FRGKE KZFRE
1|
2|X
T167 VORGA NUMKI NUMKE
CO|46|44
OF|01|02
IN|01|02
T307 LGNUM LETYP
100|EUP
100|BOX
100|GIB
T308 LGNUM BETYP
100|A
100|B
100|F
100|K
100|L
T340 TCODE TRTYP VORGA
LT01|H|LB
LT03|H|LP
LT0G|H|LB
LT12|V|QU
LT21|A|LB
LS24|A|
TRUG WERKS GRUND
1010|0001
1010|0002
1010|0003
1010|0004
TRUGT WERKS GRUND GRDTX; SPRAS=E
1010|0001|Machine breakdown
1010|0002|Material fault
1010|0003|Operator error
1010|0004|Power failure
TCORU WERKS AUART UNTLI UEBLI AUERU
1010|PP01|W|W|
1010|PP02|W|W|
T399I IWERK DTVOR DAUNE ARBEH
1010||STD|STD
T399P MITYP
PM
T399Q WERKS TLO WAF BDAKZ
1010|090|M|E
T441V MTVFP PRREG EISBP UMLMP QMBSP BESTP BANFP RESBP VBBDP VBBLP
01|A|X|X|X|X||X|X|X
02|A|X|X|X|X||X|X|X
KP|A|||||||
TCA01 PLNTY PLNAW MATKZ
0|F|X
2|C|X
3|S|
A|I|
E|I|
N|F|X
Q|Q|X
R|F|X
S|F|
T|I|
T370C ABCKZ
A
B
C
TCLC KLART STATU FREI GESPERRT UNVOLLSTM
001|1|X||
001|2||X|
001|3|||X
300|1|X||
300|2||X|
300|3|||X
TCLU KLART STATUS KLPKZ KLFKZ SELKZ
001|1|X|X|X
001|0|||
300|1|X|X|X
300|0|||
T087+T087T ORDNR ORD4X ORDTX
1|NORD|Factory building north
1|SUED|Factory building south
2|KRAN|Lifting equipment, inspected
T091C UMVAR KURST UMZPKT
01|M|1
T090 AFARSL GBEGIN AFATYP
LINA|1|N
LINR|1|N
LINS|2|N
DEGR|1|N
MANU||N
T090S AFARSL AFATXT; SPRAS=E
LINA|Str.-line from acquisition value over useful life
LINR|Str.-line from remaining life
LINS|Str.-line over useful life to book value zero
DEGR|Declining-balance
MANU|Manual depreciation only
TABWH BWAGRP BWGTXT; SPRAS=E
10|Acquisition
11|Acquisition in following years
12|Reversal of acquis. in following years
15|Down payment
16|Reversal of down payment in foll. years
20|Retirement of prior-year acquisitions
25|Retirement of current-year acquisitions
30|Retiring transfer of prior-year acquis.
31|Acquiring transfer of prior-year acquis.
32|Retiring transfer of current-yr acquis.
33|Acquiring transfer of current-yr acquis.
40|Manual depreciation
41|Unplanned depreciation
70|Write-ups
T856+T856T TRTYP TXT
100|Opening balance
120|Increase/ Purchase
140|Decrease/ Retirement
150|Transfer
160|Currency translation
900|Net income
T082B FEGTB FEGRU FEGLG
A|01|
A|02|
A|03|
TKT05 KOSAR KTEXT; SPRAS=E
F|Production
H|Service cost center
V|Sales
W|Administration
E|Development
G|Logistics
L|Management
M|Material
S|Social
TKO08 KOKRS ABKRS
1000|01
1000|02
TRWCI COMPONENT
RAIN
RK-1
FI
FILC
GL
MM-1
SD
TRWCA COMPONENT TOYEAR ACTIVE
RK-1|9999|X
FILC|9999|X
RAIN|9999|X
TRWPR PROCESS EVENT SUBNO COMPONENT FUNCTION
BELEGERF|PROJECT|020|RK-1|K_ACCOUNTING_PROJECT
BELEGERF|CHECK|010|FI|FI_DOCUMENT_CHECK
BELEGERF|CHECK|020|RK-1|K_ACCOUNTING_CHECK
BELEGERF|POST|010|FI|FI_DOCUMENT_POST
BELEGERF|POST|020|RK-1|K_ACCOUNTING_POST
TWEW+TWEWT EXTWG EWBEZ
40141600|Valves
40142300|Pipe fittings
31171500|Bearings
26101100|Electric motors
TUTYPA USERTYP ACTIVE SORT
AX|X|1
AY|X|2
BA|X|3
06|X|4
11|X|5
91|X|6
TUTYP USERTYP UTYPTEXT; LANGU=E
AX|mySAP ERP Professional
AY|mySAP ERP Limited Prof.
BA|mySAP ERP Employee
06|Multi-client user
11|Multi-client user
91|Test
T77S0 GRPID SEMID GSVAL
PLOGI|PLOGI|01
PLOGI|ORGA|X
PLOGI|PRELI|99999999
PLOGI|EVENB|X
PLOGI|SPLIT|
ADMIN|ANNUL|X
AUTSW|ORGIN|1
AUTSW|ORGPD|0
AUTSW|PERNR|1
AUTSW|ADAYS|15
SEARK|MAXSO|50
T549N PERMO ATEXT; SPRAS=E
01|Monthly
03|Bi-weekly
T549R PERMO ZEINH BEGDA
01|01|19000101
T549L DATMO
01
T549O DATMO LTEXT; SPRAS=E
01|Payment date
T522 ANREX ANRED GESCH
Mr|1|1
Mrs|2|2
Miss|3|2
Ms|4|2
T522G ANRED GESCH
1|1
2|2
3|2
4|2
T522T ANRED ATEXT ANRLT; SPRSL=E
1|Mr|Mr.
2|Mrs|Mrs.
3|Miss|Miss
4|Ms|Ms.
T542A MOLGA ANSVH
40|01
40|02
40|03
01|01
01|02
T542T MOLGA ANSVH ATX; SPRAS=E
40|01|Permanent
40|02|Fixed term
40|03|Apprentice
01|01|Permanent
01|02|Fixed term
T547S CTTYP CTTXT; SPRSL=E
01|Unlimited
02|Temporary
03|Probation
T547T KDGFR KTEXT; SPRSL=E
01|1 month/month's end
02|3 months/quarter end
03|2 weeks
T577 MOLGA EIGSH AUSPR
40|1|M
40|1|F
40|2|1
40|2|2
T577S MOLGA EIGSH AUSPR ATEXT; SPRSL=E
40|1|M|Male
40|1|F|Female
40|2|1|Child
40|2|2|Spouse
T588T MNTYP MENUE DTEXT; SPRSL=E
S|01|Basic personal data
S|02|Payroll data
S|03|Time data
S|04|Planning data
I|01|Hiring
I|10|Leaving
T588B MNTYP MENUE USERG SEQNO INFTY
S|01|00|01|0000
S|01|00|02|0001
S|01|00|03|0002
S|01|00|04|0006
S|01|00|05|0007
S|01|00|06|0008
S|01|00|07|0009
S|02|00|01|0008
S|02|00|02|0009
S|02|00|03|0014
S|02|00|04|0015
S|03|00|01|2001
S|03|00|02|2006
S|03|00|03|2010
T588D ITYGR USERG SEQNR ACTIO INFTY
10|00|01|INS|0001
10|00|02|INS|0002
10|00|03|INS|0006
10|00|04|INS|0007
10|00|05|INS|0008
10|00|06|INS|0009
20|00|01|COP|0001
20|00|02|LIS9|0008
T52CD SNAME EXECU RESPU
IN00|X|SAP
INBG|X|SAP
INPC||SAP
INAL||SAP
INN1||SAP
T52C0 SCHEM SEQNO FUNCO PARM1
IN00|010|COM|
IN00|020|COPY|INBG
IN00|030|COPY|INPC
IN00|040|COPY|INAL
IN00|050|COPY|INN1
INBG|010|PGM|ABR
INBG|020|OPT|INFT
T52C2 SCHEM SEQNO SCDES; SPRAS=E
IN00|010|Payroll India
IN00|020|Basic data
IN00|030|Read previous result of current period
IN00|040|Statutory and gross calculation
IN00|050|Net payroll
T521B EMFSL ENDDA BEGDA EMFNA
EPFO|99991231|20140401|Regional PF Commissioner
ESIC|99991231|20140401|ESI Corporation
PTAX|99991231|20140401|Profession Tax Officer
BTCOPTIONS BTCOPTION VALUE1
STEPUSER_CHECK|ON
BTCSEV EVENTID CHANGEUSER TIMESTMPDT
SAP_OPMODE_SWITCH|SAP|20050301
SAP_SYSTEM_START|SAP|20050301
SAP_SYSTEM_STOP|SAP|20050301
SAP_TRIGGER_RDDIMPDP|SAP|20050301
SAP_IMPORT_START|SAP|20050301
SAP_IMPORT_STOP|SAP|20050301
CCPROF PROFIL USER_STAMM USER_PRFL APPL_DATA MANDT_DATA
SAP_ALL|X|X|X|X
SAP_CUST||||X
SAP_CUSV||||X
SAP_UCUS|X|X||X
SAP_USER|X|X||
SAP_APPL|X|X|X|X
CCPROFT PROFIL TEXT50; SPRAS=E
SAP_ALL|All client-specific data without change documents
SAP_CUST|Customizing
SAP_CUSV|Customizing and user variants
SAP_UCUS|Customizing and user master records
SAP_USER|Authorization profiles and users
SAP_APPL|Customizing, master and transaction data, users
TSL3T SLTYPE TXT; SPRAS=E
S|Operation trace
W|Warning
K|Core of an error
T|Transaction problem
TEDS1 STATUS DIRECT LAYER
01|1|A
02|1|A
03|1|A
12|1|S
30|1|A
50|2|A
51|2|A
53|2|A
56|2|A
64|2|A
68|2|A
69|2|A
TEDS2 STATUS DESCRP; LANGUA=E
01|IDoc generated
02|Error passing data to port
03|Data passed to port OK
12|Dispatch OK
30|IDoc ready for dispatch (ALE service)
50|IDoc added
51|Application document not posted
53|Application document posted
56|IDoc with errors added
64|IDoc ready to be transferred to application
68|Error - no further processing
69|IDoc was edited
TB003 ROLE ROLECATEGORY
000000|000000
FLVN00|FLVN00
FLVN01|FLVN01
FLCU00|FLCU00
FLCU01|FLCU01
T691H KKBER KWKKB SIZEC
1000|100000|A
1000|1000000|B
1000|999999999999|C
T6B1+T6B1T BOART VTEXT
0001|Group rebate
0002|Material rebate
0003|Customer rebate
0004|Hierarchy rebate
0005|Fixed amount
T024L+T024X LABOR LBTXT
001|Design office pumps
002|Design office motors
003|Test laboratory
T188 KONDA
01
02
ARCH_TXT OBJECT OBJTEXT; LANGU=E
FI_DOCUMNT|Financial accounting documents
MM_MATBEL|Materials management: material documents
MM_EKKO|Purchasing documents
MM_REBEL|Materials management: invoice documents
SD_VBAK|Sales documents
RV_LIKP|Deliveries
SD_VBRK|Billing documents
EC_PCA_ITM|EC-PCA: line items
CHANGEDOCU|Change documents
WORKITEM|Work items from workflow system
BC_SBAL|Application log
IDOC|Intermediate documents
ARCH_USR OBJECT FILENAME ARCH_SIZE ARCH_DEL
FI_DOCUMNT|ARCHIVE_DATA_FILE|100|X
MM_MATBEL|ARCHIVE_DATA_FILE|100|X
MM_EKKO|ARCHIVE_DATA_FILE|100|X
MM_REBEL|ARCHIVE_DATA_FILE|100|X
SD_VBAK|ARCHIVE_DATA_FILE|100|X
RV_LIKP|ARCHIVE_DATA_FILE|100|X
SD_VBRK|ARCHIVE_DATA_FILE|100|X
EC_PCA_ITM|ARCHIVE_DATA_FILE|100|X
ARCH_DEF OBJECT SEQUENCE FATHER SON
FI_DOCUMNT|0001||BKPF
FI_DOCUMNT|0002|BKPF|BSEG
FI_DOCUMNT|0003|BKPF|WITH_ITEM
MM_MATBEL|0001||MKPF
MM_MATBEL|0002|MKPF|MSEG
MM_EKKO|0001||EKKO
MM_EKKO|0002|EKKO|EKPO
MM_EKKO|0003|EKPO|EKBE
MM_REBEL|0001||RBKP
MM_REBEL|0002|RBKP|RSEG
SD_VBAK|0001||VBAK
SD_VBAK|0002|VBAK|VBAP
RV_LIKP|0001||LIKP
RV_LIKP|0002|LIKP|LIPS
SD_VBRK|0001||VBRK
SD_VBRK|0002|VBRK|VBRP
ARCH_NET OBJECT PREVOBJECT
MM_EKKO|MM_REBEL
MM_REBEL|MM_MATBEL
SD_VBAK|RV_LIKP
RV_LIKP|SD_VBRK
SD_VBRK|FI_DOCUMNT
TROADMAP ROADMAP_ID IMG_OK TYPE
204|X|0
TROADMAPT ROADMAP_ID TEXT; SPRAS=E
204|Establish Functions and Processes
T881T RLDNR NAME; LANGU=E
00|General ledger
TAPLT APPL ATEXT; SPRSL=E
F|Financial accounting
G|General ledger
K|Accounting
M|Materials management
P|Human resources planning
V|Sales
S|Basis
C|Production planning
Q|Quality management
I|Plant maintenance
*|Cross-application
TTYP AWTYP STRUC
BKPF|BKPF
MKPF|MKPF
RMRP|RBKP
VBRK|VBRK
AFRU|AFRU
AUAK|AUAK
COBK|COBK
AMDP|
PRCHG|
HRPAY|
WBRK|WBRK
SVERS VERSION
750
TJ05 OBTYP VRGNG
OR0|RFBU
OR0|RMRU
OR0|RMWA
OR0|KOAO
PR0|RFBU
PR0|RMWA
PR0|KOAO
T100S ARBGB MSGNR MSGTA
F5|117|EW
F5|201|WE
F5|286|WE
F5|808|WE
06|076|
TCS31 CFART CFWRT
FV|1
FV|3
FV|5
T041B BUKRS AUGLV BBUKR
1000|AUSGZAHL|1000
2000|AUSGZAHL|2000
T022 ACTIVITY TAB_1
RFBU|BKPF
RMWE|MKPF
RMWA|MKPF
RMRP|RBKP
SD00|VBRK
T022T ACTIVITY TXT; LANGU=E
RFBU|FI postings
RMWE|Goods receipt for order
RMWA|Goods movement
RMRP|Incoming invoice
SD00|Billing document
T031 BUKRS DISKP WINHW WSTKZ
1000|0.5|10000|1
`;
// Rows that follow from what the system already has: [table, query]. The columns of the query are fields of the table.
const DERIVED = [
  ['T247', `SELECT 'E' SPRAS,column1 MNR,column2 KTX,column3 LTX FROM (VALUES ('01','JAN','January'),('02','FEB','February'),('03','MAR','March'),('04','APR','April'),('05','MAY','May'),('06','JUN','June'),('07','JUL','July'),('08','AUG','August'),('09','SEP','September'),('10','OCT','October'),('11','NOV','November'),('12','DEC','December'))`],
  ['T015M', `SELECT 'E' SPRAS,MNR MONUM,LTX MONAM FROM T247 WHERE SPRAS='E'`],
  ['TPARA', 'SELECT PARAMID,PARTEXT FROM TPARAT'],
  ['T006B', `SELECT 'E' SPRAS,MSEH3,MSEHI FROM T006A WHERE SPRAS='E' GROUP BY MSEH3`], ['T006C', `SELECT 'E' SPRAS,MSEH6,MSEHI FROM T006A WHERE SPRAS='E' AND MSEH6<>'' GROUP BY MSEH6`],
  ['T014T', `SELECT 'E' SPRAS,KKBER,'Credit control area '||KKBER KKBTX FROM T014`],
  ['T001S', `SELECT BUKRS,BUSAB,'Accounting clerk '||BUSAB SNAME FROM LFB1 WHERE BUSAB<>'' UNION SELECT BUKRS,BUSAB,'Accounting clerk '||BUSAB FROM KNB1 WHERE BUSAB<>''`],
  ['T042W', `SELECT DISTINCT o.LAND1,i.ZLSCH,i.WAERS FROM T042I i JOIN T001 o ON o.BUKRS=i.ZBUKR`],
  ['T042V', `SELECT i.ZBUKR BUKRS,i.ZLSCH,i.HBKID,i.HKTID,'9999999999999' BETRG,i.WAERS,CASE WHEN z.XSCHK<>'' THEN 3 ELSE 1 END ANZTG FROM T042I i JOIN T001 o ON o.BUKRS=i.ZBUKR JOIN T042Z z ON z.LAND1=o.LAND1 AND z.ZLSCH=i.ZLSCH`],
  ['T042N', `SELECT LAND1,ZLSCH,'02' BKTCP FROM T042Z WHERE XBKKT<>''`], ['T042L', `SELECT 'E' SPRAS,LAND1,'02' BKTCD,'Credit transfer' TXT25 FROM T042N GROUP BY LAND1`],
  ['T042T', `SELECT BUKRS,'ADRS' TXTID,'ADRS_HEADER' TXTKO,'ADRS_FOOTER' TXTFU,'ADRS_SIGNATURE' TXTUN,'ADRS_SENDER' TXTAB FROM T001`],
  ['T042R', `SELECT BANKS,BANKL,BANKN,substr(KOINH,1,18) BSNAM FROM LFBK WHERE KOINH<>'' GROUP BY 1,2,3`],
  ['T043', `SELECT DISTINCT BNAME USNAM,'' RFPRO FROM USR02 WHERE BNAME IN (SELECT DISTINCT USNAM FROM BKPF WHERE TCODE LIKE 'FB%') ORDER BY 1 LIMIT 12`],
  ['T059U', `SELECT 'E' SPRAS,LAND1,WITHT,'Withholding tax type '||WITHT TEXT40 FROM T059P GROUP BY LAND1,WITHT`], ['T059C', `SELECT p.LAND1,p.WITHT,a.QSREC FROM T059P p JOIN T059A a ON a.LAND1=p.LAND1 GROUP BY 1,2,3`], ['T059K', `SELECT DISTINCT LAND1,WITHT,'WIT' KTOSL,'' WT_USE FROM T059P`],
  ['TSKMT', `SELECT 'E' SPRAS,TATYP,TAXKM,CASE TAXKM WHEN '0' THEN 'No tax' WHEN '1' THEN 'Full tax' WHEN '2' THEN 'Half tax' ELSE 'Tax class '||TAXKM END VTEXT FROM TSKM`],
  ['TZONT', `SELECT 'E' SPRAS,z.LAND1,z.ZONE1,substr(COALESCE(u.BEZEI,'Zone '||z.ZONE1),1,20) VTEXT FROM TZONE z LEFT JOIN T005U u ON u.SPRAS='E' AND u.LAND1=z.LAND1 AND z.ZONE1=z.LAND1||u.BLAND`],
  ['TPTMT', `SELECT 'E' SPRAS,MTPOS,CASE MTPOS WHEN 'NORM' THEN 'Standard item' WHEN 'LEIS' THEN 'Service w/o delivery' WHEN 'DIEN' THEN 'Service with delivery' WHEN 'VERP' THEN 'Packaging' WHEN 'BANS' THEN 'Third-party item' ELSE 'Item group '||MTPOS END BEZEI FROM TPTM`],
  ['T616T', `SELECT 'E' SPRAS,LAND1,EXPRF,'Export procedure' BEZEI FROM T616`],
  ['T438X', `SELECT 'E' SPRAS,m.WERKS,m.DISGR,'MRP group '||m.DISGR TEXT40 FROM MARC m WHERE m.DISGR<>'' GROUP BY 2,3`],
  ['T438M', `SELECT WERKS,'' MTART,'2' BANER,'3' DISER,10 FIXHZ,'NB' BSART FROM T001W`], ['MDLV', `SELECT WERKS BERID,1 BERTY,NAME1 BERTX,WERKS WERZG FROM T001W`],
  ['T130W', `SELECT WERKS,'KDEVALBPSQCXZG' PSTAT,WERKS FLREF FROM T001W`],
  ['TCO43T', `SELECT 'E' SPRAS,WERKS,CO_PRODPRF,'Production scheduling '||CO_PRODPRF PRODPRF_TX FROM TCO43`],
  ['TBDLS', `SELECT LOGSYS FROM T000 WHERE LOGSYS<>''`], ['TBDLST', `SELECT 'E' LANGU,LOGSYS,'Client '||MANDT||' '||MTEXT STEXT FROM T000 WHERE LOGSYS<>''`],
  ['T880G', `SELECT RCOMP,'' CGSBR,RCOMP CCOMP FROM T880`],
  ['TNROT', `SELECT DISTINCT 'E' LANGU,OBJECT,'Number range '||OBJECT TXT,OBJECT TXTSHORT FROM TNRO`],
  ['T549S', `SELECT o.MOLGA,'01' DATMO,q.PERMO,q.PABRJ,q.PABRP,'01' DATID,q.ENDDA PDATE FROM T549Q q JOIN (SELECT '40' MOLGA) o GROUP BY 1,2,3,4,5,6`],
  ['T511', `SELECT DISTINCT MOLGA,LGART,'99991231' ENDDA,'19000101' BEGDA FROM T512T WHERE LGART<>'' GROUP BY MOLGA,LGART`],
  ['T591B', `SELECT DISTINCT '0014' INFTY,MOLGA,LGART,'3' ZEITB FROM T512T GROUP BY MOLGA,LGART`],
  ['T882', `SELECT BUKRS,'00' RLDNR,PERIV,WAERS CURR1,'X' LCCUR,'10' CURT1,KTOPL FROM T001`], ['AUTHX', `SELECT DISTINCT FIELD FIELDNAME FROM AGR_1251`],
  ['TPGP', `SELECT DISTINCT 'S' APPLI,SECU P_GROUP FROM TRDIR WHERE SECU<>''`], ['TPGPT', `SELECT 'E' LANGU,APPLI,P_GROUP,'Programs '||P_GROUP TEXT01 FROM TPGP`],
  ['TPROT', `SELECT DISTINCT 'SAP' DEVCLASS,TABNAME,'X' PROTFLAG FROM DD09L WHERE PROTOKOLL='X'`],
];
const parse = s => s === '' ? [] : s.split(' ').map(x => x.split('='));
export function standard(sys) {
  const { db } = sys, done = new Map(), left = [], empty = t => !db.count(t);
  const add = (t, rows) => { let n = 0; for (const r of rows) { db.insert(t, r); n++; } if (n) done.set(t, n); };
  const blocks = []; for (const l of ROWS.trim().split('\n')) { const h = l.match(/^([A-Z][\w]+(?:\+\w+)?)((?: [A-Z_][\w]*)+)(?:; (.*))?$/); if (h && !l.includes('|')) blocks.push({ h, rows: [] }); else blocks.at(-1).rows.push(l.split('|')); }
  for (const { h: [, name, f, fixed = ''], rows } of blocks) {
    const [t, text] = name.split('+'), fields = f.trim().split(' '), extra = Object.fromEntries(parse(fixed).map(([k, v]) => [k, v ?? '']));
    const objects = rows.map(r => Object.fromEntries(fields.map((k, i) => [k, r[i] ?? ''])));
    try { if (text) { const last = fields.at(-1), lang = db.table(text).byName.SPRAS ? 'SPRAS' : db.table(text).byName.LANGU ? 'LANGU' : 'SPRSL', key = fields.filter(k => db.table(t).byName[k] && k !== last); if (empty(t)) add(t, objects.map(o => Object.fromEntries(key.map(k => [k, o[k]])))); if (empty(text)) add(text, objects.map(o => ({ ...o, [lang]: 'E' }))); } else if (empty(t)) add(t, objects.map(o => ({ ...extra, ...o }))); }
    catch (e) { left.push(`${name}: ${e.message}`); }
  }
  for (const [t, q] of DERIVED) try { if (empty(t)) add(t, db.query(q)); } catch (e) { left.push(`${t}: ${e.message}`); }
  return { done, left };
}
