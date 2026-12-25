// People, roles and transactions of production. Programs are from sapdatasheet.org; the start screens are the usual ones and not all checked.
import { lines } from '../kit.js';
const list = s => Object.fromEntries(lines(s).map(([t, text, pgm, dynpro = '1000']) => [t, { text, pgm, dynpro, obj: '', fields: [] }]));
export const jobs = [['scheduler', 2, '1000', '1010'], ['operator', 6, '1000', '1010'], ['costing', 1, '1000', ''], ['engineer', 1, '1000', '1010'], ['qainsp', 2, '1000', '1010']];
export const jobTitles = { scheduler: 'Production scheduler', operator: 'Shift supervisor', costing: 'Product cost accountant', engineer: 'Process engineer', qainsp: 'Final inspector' };
export const jobClasses = { scheduler: 'PLANT', operator: 'PLANT', costing: 'FINANCE', engineer: 'PLANT', qainsp: 'QUALITY' };
const W = '$WERKS', ORDER = 'PP01 PP02 PP03 ZCO1';
export const roles = {
  Z_PP_ORDER_PLANNING: { text: 'Production orders: create and complete', jobs: ['planner'], run: 'CO01 CO02 CO40 CO41 COHV MD61', show: 'CO03 COOIS CS03 MD05 CO09 MD07', idle: 'CO07 CO08 CO46 MD63 MD12 MD16 MF60 MD13', auth: { C_AFKO_AWA: { AUTHAKT: '*', AUFART: ORDER, WERKS: W }, M_MTDI_ORG: { MDAKT: 'A B D E', WERKS: W, DISPO: '*' }, C_STUE_BER: { ACTVT: '03', STLAN: '*', STLTY: 'M' } } },
  Z_PP_SCHEDULER: { text: 'Release and control of production orders', jobs: ['scheduler'], run: 'CO05N CO02 CO13', show: 'CO03 CO24 COOIS CM01 MD04 CO14', idle: 'CM21 CM25 CO04N CO27 CO26 CM07', auth: { C_AFKO_AWA: { AUTHAKT: '*', AUFART: ORDER, WERKS: W }, C_AFRU_AWK: { WERKS: W, AUFART: ORDER } } },
  Z_PP_CONFIRMATION: { text: 'Confirmations on the shop floor', jobs: ['operator'], run: 'CO11N CO15', show: 'CO03 CO14 MB26', idle: 'CO12 CO1V COGI CO16N', auth: { C_AFRU_AWK: { WERKS: W, AUFART: ORDER } } },
  Z_PP_STORES: { text: 'Goods movements for production orders', jobs: ['warehouse'], run: 'MB26 MIGO_GO', show: 'CO03 MB51', idle: 'CO27 MF60 MB31', auth: { M_MSEG_BMF: { ACTVT: '01', BWART: '101 102' }, M_MSEG_WMF: { ACTVT: '01', WERKS: W }, C_AFKO_AWA: { AUTHAKT: 'F', AUFART: ORDER, WERKS: W } } },
  Z_PP_ENGINEERING: { text: 'BOMs, routings and work centers', jobs: ['engineer'], run: 'CS02 CA02 MM17 CU51 CC01', show: 'CU03 CU43 CU60 IQ03 CS03 CS11 CS12 CS15 CA03 CR03 C223', idle: 'CS01 CS05 CS20 CA01 CR01 CR02 CR05 CA85N CC02 CEWB', auth: { C_STUE_BER: { ACTVT: '01 02 03', STLAN: '*', STLTY: 'M' }, C_STUE_WRK: { ACTVT: '01 02 03', CSWRK: W }, C_ROUT: { ACTVT: '01 02 03', PLNTY: 'N', WERKS: W, STATU: '*', VERWE: '*' }, C_ARPL_WRK: { ACTVT: '01 02 03', WERKS: W, VERWE: '*' }, C_AENR_BGR: { ACTVT: '01 02 03', BEGRU: '*' } } },
  Z_CO_PRODUCT_COSTING: { text: 'Product costs and order settlement', jobs: ['costing'], run: 'CK24 COHV', show: 'CK13N CK33 KKBC_ORD KKS2 KKAX KKS5 KOB1 CO03 KP27', idle: 'CK11N CK40N CK86_99 KKS6 KGI2 KP26 CO43 KKAO CO88 KKBC_PKO', auth: { K_KEKO: { ACTVT: '01 02 03', BUKRS: '1000', KLVAR: '*' }, K_ORDER: { AUFART: ORDER, AUTHPHASE: '*', CO_ACTION: '*', KSTAR: '*', RESPAREA: '*' } } },
  Z_QM_PRODUCTION: { text: 'Inspection of our own production', jobs: ['qainsp'], run: 'QE01 QA14 QA16 QF11 QM02', show: 'QA33 QA03 QM03 QE03', idle: 'QM01 QM10 QA01 QA13 QE02 QP02 QP03 QS31', auth: { Q_INSPTYPE: { QMATAUTH: '*', WERKS: W, ART: '03 04' }, Q_MATERIAL: { QMATAUTH: '*', WERKS: W }, Q_TCODE: { QTCD: 'QE01 QA14 QA16 QF11 QM02' } } },
};
export const moreTcodes = {};
export const tcodes = list(`CO01|Create production order|SAPLCOKO1|100
  CO02|Change Production Order|SAPLCOKO1|110
  CO03|Display Production Order|SAPLCOKO1|120
  CO04N|Print Production Orders|PPIO_ENTRY
  CO05N|Release Production Orders|PPIO_ENTRY
  CO07|Create order without a material|SAPLCOKO1|190
  CO08|Production order with sales order|SAPLCOKO1|180
  CO09|Availability Overview|SAPLATP4|500
  CO11N|Single Screen Entry of Confirmations|SAPLCORU_S|100
  CO12|Collective Entry of Confirmations|CORUCOLCONF1|100
  CO13|Cancel confirmation of prodn. order|SAPLCORU|3010
  CO14|Display confirmation of prodn. order|SAPLCORU|3010
  CO15|Enter confirmation of prodn. order|SAPLCORU|100
  CO16N|Reprocessing Confirmation|CORUPROC
  CO1V|Confirmation: Fast Entry of Time Tkt|SAPLCORU|200
  CO24|Missing Parts Info System|PPCMP000
  CO26|Order information system|PPIOA000
  CO27|Picking list|PPIO_ENTRY
  CO40|Converting Planned Order|SAPLCOKO1|150
  CO41|Coll. Conversion of Planned Orders|SAPLCOUP|1000
  CO43|Act. Overhead: Prod.Ordr Col.Pro.|SAPLKAZB|1000
  CO46|Order Progress Report|PP_ORDER_PROGRESS
  CO8A|Prel. Settlmt for Co-Prod.: Single|SAPLKO71|1000
  CO8B|Prel. Settlmt for Co-Prod.: Coll.|SAPLKO71|1000
  CO88|Act. Settlment: Prod./Process Orders|SAPLKO71|1000
  COGI|Postprocess Faulty Goods Movements|CORUAFFW
  COHV|Mass Processing Production Orders|PPIO_ENTRY
  COOIS|Production Order Information System|PPIO_ENTRY
  CM01|Cap. planning, work center load|RCYLOAD
  CM07|Variable access|SAPMCY00
  CM21|Capacity leveling SFC dispatching|RCCYLEV
  CM25|Capacity leveling: Variable|RCCYLEV
  CU03|Display Object Dependency
  CU43|Display Configuration Profile
  CU51|Order BOM
  CU60|Table Maintenance for Variants
  IQ01|Create Material Serial Number|SAPMIEQ0
  IQ03|Display Material Serial Number|SAPMIEQ0
  CS01|Create Material BOM|SAPMC29S|100
  CS02|Change Material BOM|SAPMC29S|100
  CS03|Display Material BOM|SAPMC29S|100
  CS05|Change Material BOM Group|SAPMC29S|100
  CS11|Display BOM Level by Level|SAPMC29L
  CS12|Multilevel BOM|SAPMC29L
  CS15|Single-Level Where-Used List|SAPMC29L
  CS20|Mass Change: Initial Screen|SAPMC29M|1000
  CA01|Create Routing|SAPLCPDI|1010
  CA02|Change Routing|SAPLCPDI|1010
  CA03|Display Routing|SAPLCPDI|1010
  CA85N|Mass Replacement: Work Center|SAPLCPDI|1000
  CR01|Create Work Center|SAPLCRA0|100
  CR02|Change Work Center|SAPLCRA0|100
  CR03|Display Work Center|SAPLCRA0|100
  CR05|Work Center List|RCRA0010
  CC01|Create Change Master|SAPMC29C|10
  CC02|Change Change Master|SAPMC29C|10
  CEWB|PP: Engineering Workbench|SAPLCPSEL|1000
  C223|Production Version Mass Processing|R_TRANSACT_PROD_VERS
  CK11N|Create Material Cost Estimate|SAPLCKDI|100
  CK13N|Display Material Cost Estimate|SAPLCKDI|100
  CK24|Price Update with Cost Estimate|SAPRCK23
  CK33|Comparison of Itemizations|SAPRCK33
  CK40N|Edit Costing Run|SAPRCKCC
  CK86_99|Costed Multilevel BOM|SAPRCK30
  KGI2|Actual Overhead: Individual Process.|SAPLKAZB|1000
  KKAO|WIP Calc.: Collective Processing|SAPMKKAC|1000
  KKAX|WIP Calc.: Individual Processing|SAPMKKAC|1000
  KKBC_ORD|Analyze Order|SAPLKKBL_ORD
  KKBC_PKO|Analyze Product Cost Collector|SAPLKKBL_PKO
  KKS1|Variances - Product Cost by Lot (C)|SAPMKKS0|1000
  KKS2|Variances - Product Cost by Lot (I)|SAPMKKS0|1000
  KKS5|Variances - Prod.Cost by Per. (Coll)|SAPMKKS0|1000
  KKS6|Variances - Prod.Cost by Per. (Ind.)|SAPMKKS0|1000
  KOB1|Orders: Actual Line Items|RKAEP000
  KP26|Change Plan Data for Activity Types|RKCCAPLN
  KP27|Display Plan Data for Activity Types|RKCCAPLN
  MB26|Picking list|PP_PICK_LIST
  MB31|Goods Receipt for Production Order|SAPMM07M|400
  MIGO_GO|Goods Movement|SAPLMIGO|1
  MD05|Individual Display Of MRP List|SAPMM61R|300
  MD12|Change Planned Order|SAPMM61P|100
  MD13|Display Planned Order|SAPMM61P|100
  MD16|Collective Display of Planned Orders|SAPMM61P|105
  MD61|Create Planned Indep. Requirements|SAPMM60X|100
  MD63|Display Planned Indep. Requirements|SAPMM60X|100
  MDBT|MRP Run In Batch|RMMDBTCH
  MF60|Pull List|RMPU_SEL_SCREEN
  MP33|Change Forecast|SAPMM61W|100
  MP38|Mass Forecast Printing|RMPROG01
  QA01|Create inspection lot|SAPLQPL1|100
  QA13|Display usage decision|SAPMQEVA|300
  QA14|Change UD without history|SAPMQEVA|100
  QA16|Collective UD for accepted lots|RQEVAC10
  QE01|Record results|SAPMQEEA|100
  QE02|Change results|SAPMQEEA|200
  QF11|Record defects for inspection lot|SAPMQFFE|100
  QM01|Create quality notification|SAPLIQS0|100
  QM02|Change quality notification|SAPLIQS0|100
  QM03|Display quality notification|SAPLIQS0|100
  QM10|Change list of qual. notifications|RQMELL10
  QP02|Change|SAPLCPDI|8010
  QP03|Display|SAPLCPDI|8010
  QS31|Create catalog|SAPMQSCA|100`);
