// People, roles and transactions of sales, shipping, billing and receivables.
export const jobs = [['salesrep', 5, '1000', '1010'], ['salesexp', 2, '2000', '2010'], ['salesmgr', 1, '1000', '1010'], ['shipping', 3, '1000', '1010'], ['shipping', 2, '1000', '1020'], ['shipping', 2, '2000', '2010'], ['billing', 2, '1000', ''], ['ar', 3, '1000', ''], ['credit', 1, '1000', ''], ['transport', 2, '1000', '1010']];
export const jobTitles = { salesrep: 'Sales officer', salesexp: 'Export sales officer', salesmgr: 'Sales manager', shipping: 'Dispatch assistant', billing: 'Billing clerk', ar: 'Accounts receivable', credit: 'Credit controller', transport: 'Transport clerk' };
export const jobClasses = { salesrep: 'SALES', salesexp: 'SALES', salesmgr: 'MANAGEMENT', shipping: 'STORES', billing: 'FINANCE', ar: 'FINANCE', credit: 'FINANCE', transport: 'STORES' };
const area = (act, vkorg = '1000') => ({ V_VBAK_VKO: { VKORG: vkorg, VTWEG: '*', SPART: '*', ACTVT: act }, V_VBAK_AAT: { AUART: '*', ACTVT: act } }), book = (act, koart) => ({ F_BKPF_BUK: { ACTVT: act, BUKRS: '1000 2000' }, F_BKPF_KOA: { ACTVT: act, KOART: koart } });
export const roles = {
  Z_SD_ORDER: { text: 'Sales orders, quotations and returns', jobs: ['salesrep', 'salesmgr'], run: 'VA01 VA02 VA21 VA41 VA42 VC01', show: 'VA03 VC02 CU51 IQ03 VA05 VA23 VA43 VK13 MMBE CO09 XD03 VKM1', idle: 'VA22 VA25 VA45 V.02 V_RA VA06 V.14 V.15', auth: area('01 02 03') },
  Z_SD_ORDER_EXPORT: { text: 'Export orders', jobs: ['salesexp'], run: 'VA01 VA02 VA21', show: 'VA03 VA05 VK13 MMBE XD03', idle: 'VA22 VA25 V.02 VXA7', auth: area('01 02 03', '2000') },
  Z_SD_RELEASE: { text: 'Release of blocked sales documents', jobs: ['credit', 'salesmgr'], run: 'VKM3', show: 'VKM1 FD33 VA03 F.31', idle: 'VKM2 VKM4 VKM5 V.23', auth: { V_KNKK_FRE: { KKBER: '1000', CTLPC: '*', ACTVT: '02 03 23' }, ...area('02 03', '1000 2000') } },
  Z_SD_SHIPPING: { text: 'Deliveries, picking and goods issue', jobs: ['shipping'], run: 'VL01N VL02N VL09 VL10A VT01N VT02N MIGO HU02', show: 'VL03N VL06O MMBE VA03 VT03N HU03 HUMO IQ03 POP3', idle: 'VL06G VL06P VL10C VL22 LT03 VT11', auth: { V_VTTK_TDS: { TPLST: '1000 2000', ACTVT: '01 02 03' }, V_LIKP_VST: { VSTEL: '$WERKS', ACTVT: '01 02 03' }, M_MSEG_BWA: { ACTVT: '01 03', BWART: '453 551 601 602 651 652' }, M_MSEG_WWA: { ACTVT: '01 03', WERKS: '$WERKS' } } },
  Z_SD_FREIGHT: { text: 'Shipment costs', jobs: ['transport'], run: 'VI01', show: 'VI03 VT03N VT11 VL03N ME23N', idle: 'VI02 VI11 VI12', auth: { V_VTTK_TDS: { TPLST: '1000 2000', ACTVT: '03' }, V_VFKK_FKA: { FKART: '*', ACTVT: '01 02 03' } } },
  Z_SD_BILLING: { text: 'Invoices, credit memos and their cancellation', jobs: ['billing'], run: 'VF01 VF02 VF04 VF11 VA02', show: 'VF03 VF05 VFX3 VA03 VL03N', idle: 'VF05N VF31 VF06 V.23 VOFM', auth: { V_VBRK_VKO: { VKORG: '1000 2000', ACTVT: '01 02 03 85' }, V_VBRK_FKA: { FKART: '*', ACTVT: '01 02 03 85' }, ...area('02 03', '1000 2000') } },
  Z_FI_AR_RECEIPTS: { text: 'Customer payments and open items', jobs: ['ar'], run: 'F-28 F-32 F-30 F-22 F-27 F150 FBL5N', show: 'FB03 FD03 VF03', idle: 'F-26 F-31 FD10N F.26 F.27 S_ALR_87012168', auth: { ...book('01 02 03', 'D S'), F_KNA1_BUK: { ACTVT: '03', BUKRS: '1000 2000' }, F_MAHN_BUK: { BUKRS: '1000 2000', FBTCH: '02 03 11 14 21 25' }, F_MAHN_KOA: { KOART: 'D', FBTCH: '02 03 11 14 21 25' } } },
  Z_FI_AR_CREDIT: { text: 'Credit limits', jobs: ['credit'], run: 'FD32 F.28', show: 'FD33 FBL5N F.31 S_ALR_87012218', idle: 'FD24 F.32 F.34 FCV3', auth: { F_KNKA_KKB: { KKBER: '1000', ACTVT: '01 02 03' }, ...book('03', 'D') } },
  Z_MD_CUSTOMER: { text: 'Customer master', jobs: ['master'], run: 'XD01 XD02 XD05 VD02', show: 'XD03 VD03 FD03', idle: 'XD06 XD07 VD04 VAP1 XD99', auth: { F_KNA1_APP: { APPKZ: '*', ACTVT: '01 02 03 05' }, F_KNA1_BUK: { ACTVT: '01 02 03 05', BUKRS: '1000 2000' }, V_KNA1_VKO: { VKORG: '1000 2000', VTWEG: '*', SPART: '*', ACTVT: '01 02 03 05' } } },
};
export const tcodes = Object.fromEntries(`
CO09|Availability Overview|SAPLATP4|1000
F-22|Enter Customer Invoice|SAPMF05A|100
F-26|Incoming Payments Fast Entry|SAPMF05A|103
F-27|Enter Customer Credit Memo|SAPMF05A|100
F-28|Post Incoming Payments|SAPMF05A|103|F_BKPF_BUK ACTVT=01 BUKRS
F-30|Post with Clearing|SAPMF05A|122
F-31|Post Outgoing Payments|SAPMF05A|103
F-32|Clear Customer|SAPMF05A|131
F.26|Balance Interest Calculation
F.27|Periodic Account Statements
F.28|Customers: Reset Credit Limit|RFDKLI20|1000
F.31|Credit Management - Overview|RFDKLI30|1000
F.32|Credit Management - Missing Data
F.34|Credit Management - Mass Change
F150|Dunning Run|SAPF150V|102
FBL5N|Customer Line Items|RFITEMAR|1000|F_BKPF_KOA ACTVT=03 KOART=D
FCV3|Early Warning List
FD03|Display Customer (Accounting)|SAPMF02D|106
FD10N|Customer Balance Display|RFARBALANCE|1000
FD24|Credit Limit Changes
FD32|Change Customer Credit Management|SAPMF02C|100|F_KNKA_KKB KKBER ACTVT=02
FD33|Display Customer Credit Management|SAPMF02C|100
LT03|Create Transfer Order for Delivery
S_ALR_87012168|Due Date Analysis for Open Items
S_ALR_87012218|Credit Master Sheet
V.02|List of Incomplete Orders
V.14|Orders Blocked for Delivery
V.15|Display Backorders
V.23|Release Orders for Billing
CU51|Order BOM
IQ03|Display Material Serial Number|SAPMIEQ0
HU02|Change HU
HU03|Display HU
HUMO|HU Monitor
POP3|Display Packing Instruction
VC01|Create Sales Activity
VC02|Change Sales Activity
VC03|Display Sales Activity
VA01|Create Sales Order|SAPMV45A|101|V_VBAK_AAT ACTVT=01 AUART
VA02|Change Sales Order|SAPMV45A|102|V_VBAK_AAT ACTVT=02 AUART
VA03|Display Sales Order|SAPMV45A|102|V_VBAK_AAT ACTVT=03 AUART
VA05|List of Sales Orders|SAPMV75A|1000
VA06|Sales Order Monitor
VA21|Create Quotation|SAPMV45A|101
VA22|Change Quotation|SAPMV45A|102
VA23|Display Quotation|SAPMV45A|102
VA25|Quotations List
VA41|Create Contract|SAPMV45A|101
VA42|Change Contract|SAPMV45A|102
VA43|Display Contract|SAPMV45A|102
VA45|List of Contracts
VAP1|Create Contact Person
VD02|Change Customer (Sales)|SAPMF02D|101
VD03|Display Customer (Sales)|SAPMF02D|101
VD04|Customer Changes (SD)
VF01|Create Billing Document|SAPMV60A|102|V_VBRK_FKA ACTVT=01 FKART
VF02|Change Billing Document|SAPMV60A|101|V_VBRK_FKA ACTVT=02 FKART
VF03|Display Billing Document|SAPMV60A|101|V_VBRK_FKA ACTVT=03 FKART
VF04|Maintain Billing Due List|SDBILLDL|1000
VF05|List Billing Documents|SAPMV65A|1000
VF05N|List of Billing Documents
VF06|Batch billing
VF11|Cancel Billing Document|SAPMV60A|102
VF31|Output from Billing Documents
VFX3|List Blocked Billing Documents|SAPMV60R|1000
VK13|Display Condition Records|SAPMV13A|100
VKM1|Blocked SD Documents|RVKRED01|1000
VKM2|Released SD Documents
VKM3|Sales Documents|RVKRED08|1000|V_KNKK_FRE KKBER ACTVT=23
VKM4|SD Documents
VKM5|Deliveries
VL01N|Create Outbound Dlv. with Order Ref.|SAPMV50A|4001|V_LIKP_VST ACTVT=01 VSTEL
VL02N|Change Outbound Delivery|SAPMV50A|4004|V_LIKP_VST ACTVT=02 VSTEL
VL03N|Display Outbound Delivery|SAPMV50A|4004|V_LIKP_VST ACTVT=03 VSTEL
VL06G|List of Oubound Dlvs for Goods Issue
VL06O|Outbound Delivery Monitor|WS_MONITOR_OUTB_DEL|1000
VL06P|List of Outbound Dlvs for Picking
VL09|Cancel Goods Issue for Delivery Note|RVV50L09|1000
VL10A|Sales Orders Due for Delivery|RVV50R10C|1000
VL10C|Order Items Due for Delivery
VL22|Display Change Documents Delivery
VOFM|Configuration for Reqs,Formulas,Etc.
VI01|Create Shipment Costs|SAPMV54A|1000
VI02|Change Shipment Costs|SAPMV54A|1000
VI03|Display Shipment Costs|SAPMV54A|1000
VI11|List of Shipment Costs: Calculation
VI12|List of Shipment Costs: Settlement
VT01N|Create Shipment|SAPMV56A|1010
VT02N|Change Shipment|SAPMV56A|1011
VT03N|Display Shipment|SAPMV56A|1011
VT11|Select Shipments: Materials Planning|RV56TRSL|1000
VXA7|Documentary Payments
V_RA|Backorder Processing: Selection List
XD01|Create Customer (Centrally)|SAPMF02D|100|F_KNA1_APP ACTVT=01 APPKZ
XD02|Change Customer (Centrally)|SAPMF02D|101|F_KNA1_APP ACTVT=02 APPKZ
XD03|Display Customer (Centrally)|SAPMF02D|101|F_KNA1_APP ACTVT=03 APPKZ
XD05|Block Customer (Centrally)|SAPMF02D|500
XD06|Mark Customer for Deletion (Centr.)
XD07|Change Customer Account Group
XD99|Customer master mass maintenance`.trim().split('\n').map(l => { const [t, text, pgm = '', dynpro = '', auth = ''] = l.split('|'), [obj = '', ...f] = auth.split(' '); return [t, { text, pgm, dynpro, obj, fields: f.map(x => x.split('=')) }]; }));
