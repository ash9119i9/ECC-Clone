// Which roles get the new transactions. Most of the people exist already; price maintenance in sales gets a role of its own.
export const jobs = [], jobTitles = {}, jobClasses = {};
const area = '1000 2000';
export const roles = {
  Z_SD_PRICING: { text: 'Sales prices and discounts', jobs: ['salesmgr', 'master'], run: 'VK11 VK12', show: 'VK13', idle: 'VK31 VK32 V/LD', auth: { V_KONH_VKO: { VKORG: area, VTWEG: '*', SPART: '*', ACTVT: '01 02 03' }, V_KONH_VKS: { KSCHL: 'PR00 K004 K005 K007', ACTVT: '01 02 03' } } },
};
export const moreTcodes = {
  Z_MM_SOURCING: 'MK01 MK02 ME11 ME12 MEK1 MEK2', Z_MM_BUYER: 'ME11 MEK1 MEK2 ME9F MM01', Z_MM_PO_RELEASE_PH: 'ME28', Z_MM_PO_RELEASE_FD: 'ME28', Z_MM_PR_RELEASE: 'ME54 ME55', Z_MM_REQUESTER: 'MB21 MB22', Z_MM_WAREHOUSE: 'MBST MB1A MB02', Z_MM_STOCK_CONTROL: 'MB1C',
  Z_MD_VENDOR: 'XK01 XK02 XK05 XK06', Z_MD_MATERIAL: 'MM01', Z_FI_AP_INVOICE: 'MIR7 MIR4 MIR6 F-43 F-41 FB09', Z_FI_AP_PAYMENT: 'F-58', Z_FI_AP_SPECIAL: 'FBV2 FCH4', Z_FI_AR_RECEIPTS: 'F-26 F-31', Z_FI_GL_CLOSING: 'F-02 FB05', Z_FI_GL_PERIODIC: 'FBV2',
  Z_PP_ORDER_PLANNING: 'MM01 COGI', Z_PP_SCHEDULER: 'COGI', Z_PP_STORES: 'MB31', Z_PP_ENGINEERING: 'CS01 CA01 CR01 CR02 C223', Z_CO_PRODUCT_COSTING: 'MM01 KP26', Z_CO_MASTER: 'KS01 KE51 KA01 KA06 KP26', Z_FI_ASSET: 'AS05 AS06',
  Z_SD_ORDER: 'VA11 VA12 VA22', Z_SD_RELEASE: 'VKM1', Z_PM_SUPERVISOR: 'IW21 IW28 IW45', Z_PM_TECHNICIAN: 'IW45', Z_WM_STORES: 'LT10 LT15 LS01N LS02N', Z_QM_INSPECTION: 'QM01 QM02 QE02', Z_QM_PRODUCTION: 'QE02 QM01',
};
// Transactions that no other list has yet
const T = (text, pgm = '', dynpro = '') => ({ text, pgm, dynpro, obj: '', fields: [] });
export const tcodes = {
  MK01: T('Create vendor (Purchasing)', 'SAPMF02K', '100'), MK02: T('Change vendor (Purchasing)', 'SAPMF02K', '101'), XK02: T('Change vendor (centrally)', 'SAPMF02K', '101'), MEK1: T('Create Conditions (Purchasing)', 'SAPMV13A', '100'), MEK2: T('Change Conditions (Purchasing)', 'SAPMV13A', '100'), ME54: T('Release Purchase Requisition', 'SAPMM06B', '105'), ME9F: T('Message Output: Purchase Orders', 'RM06ENDR_ALV', '1000'),
  MB02: T('Change Material Document', 'SAPMM07M', '460'), MB22: T('Change Reservation', 'SAPMM07R', '560'), 'F-41': T('Enter Vendor Credit Memo', 'SAPMF05A', '100'), 'F-26': T('Incoming Payments Fast Entry', 'SAPMF05A', '110'), 'F-31': T('Post Outgoing Payments', 'SAPMF05A', '103'), FB05: T('Post with Clearing', 'SAPMF05A', '122'), FB09: T('Change Line Items', 'SAPMF05L', '102'), FBV2: T('Change Parked Document', 'SAPMF05V', '100'), FCH4: T('Renumber Checks', 'SAPMFCHK', '400'),
  VA11: T('Create Inquiry', 'SAPMV45A', '101'), VA12: T('Change Inquiry', 'SAPMV45A', '102'), VK11: T('Create Condition', 'SAPMV13A', '100'), VK12: T('Change Condition', 'SAPMV13A', '100'), VK13: T('Display Condition', 'SAPMV13A', '100'), VK31: T('Condition Maintenance: Create', 'SAPMV14A', '1000'), VK32: T('Condition Maintenance: Change', 'SAPMV14A', '1000'), 'V/LD': T('Execute Pricing Report', 'SAPMV13V', '100'), IW21: T('Create PM Notification - General', 'SAPLIQS0', '100'), IW28: T('Change Notifications', 'RIQMEL20', '1000'), IW45: T('Cancel PM Order Confirmation', 'SAPLCORU', '3050'),
  LS02N: T('Change Warehouse Master Record', 'SAPML01S', '102'), KA01: T('Create Cost Element', 'SAPLKMA2', '200'), KA06: T('Create Secondary Cost Element', 'SAPLKMA2', '200'), KE51: T('Create Profit Center', 'SAPLKMA7', '299'), AS05: T('Block Asset Master Record', 'SAPLAIST', '103'), AS06: T('Delete Asset Record/Mark for Delet.', 'SAPLAIST', '104'),
};
