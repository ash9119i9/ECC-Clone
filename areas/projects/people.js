// People, roles and transactions of the project business. Programs are from sapdatasheet.org where it names one; the authorization fields are from memory.
import { lines } from '../kit.js';
const list = s => Object.fromEntries(lines(s).map(([t, text, pgm = '', dynpro = '1000']) => [t, { text, pgm, dynpro, obj: '', fields: [] }]));
export const jobs = [['projman', 2, '1000', '1010'], ['siteeng', 2, '1000', '1010'], ['projco', 1, '1000', '']];
export const jobTitles = { projman: 'Project manager', siteeng: 'Site engineer', projco: 'Project controller' };
export const jobClasses = { projman: 'PLANT', siteeng: 'PLANT', projco: 'FINANCE' };
const all = { PS_ACTVT: '01 02 03', KOKRS: '1000' }, W = '$WERKS', net = { AUTHAKT: '*', AUFART: 'PS02', WERKS: W };
export const roles = {
  Z_PS_PROJECT_MANAGER: { text: 'Projects, networks and dates', jobs: ['projman'], run: 'CJ20N CJ02 CN21 CN22 CJ40 CNMM ME51N', show: 'CJ03 CN23 CN41N CNMT CJI3 CJI5 CN53 CN47 S_ALR_87013542 VA03 ME23N', idle: 'CJ01 CJ06 CJ07 CN24 CJ2B CN43 CN52 CJ91 CJ92 CNE5', auth: { C_PROJ_KOK: all, C_PRPS_KOK: all, C_PROJ_VNR: { PS_ACTVT: '01 02 03', PS_VERNR: '*' }, C_AFKO_AWA: net, M_BANF_BSA: { ACTVT: '01 02 03', BSART: 'NB' }, M_BANF_WRK: { ACTVT: '01 02 03', WERKS: W } } },
  Z_PS_SITE: { text: 'Site work: confirmations and services', jobs: ['siteeng'], run: 'CN25 CN22 ML81N ME51N', show: 'CN23 CN28 CN53 CJ03 ME23N', idle: 'CN29 CN47 CJI3', auth: { C_AFRU_AWK: { WERKS: W, AUFART: 'PS02' }, C_AFKO_AWA: { ...net, AUTHAKT: 'V A' }, M_BANF_BSA: { ACTVT: '01 02 03', BSART: 'NB' } } },
  Z_PS_CONTROLLING: { text: 'Budget, results and settlement of projects', jobs: ['projco'], run: 'CJ20N CJ02 CJ30 CJ37 CJ38 CJ40 KKA2 CJ88 CJEN F-37 F-39 IM01 IM11 IM32 IMA11 FB50', show: 'CJ03 CJ31 CJ41 CJI3 CJI4 CJI5 CN41 S_ALR_87013533 S_ALR_87013557 S_ALR_87013542 IM03 AS03 VA03 FB03 KO03', idle: 'CJ32 CJ35 CJ36 CJ34 CJ44 CJ8G CJB1 CJB2 KKAJ CJ9B CJ9E IM02 IM12 IM35 IM52 CN60', auth: { C_PROJ_KOK: all, C_PRPS_KOK: all, K_ORDER: { AUFART: 'PS02', AUTHPHASE: '*', CO_ACTION: '*', KSTAR: '*', RESPAREA: '*' }, F_BKPF_BUK: { ACTVT: '01 03', BUKRS: '1000' }, F_BKPF_KOA: { ACTVT: '01 03', KOART: 'D S' } } },
};
export const moreTcodes = { Z_FI_AR_RECEIPTS: 'F-29 F-39' };
export const tcodes = list(`CJ01|Create Work Breakdown Structure|SAPLCJWB|100
  CJ02|Change Work Breakdown Structure|SAPLCJWB|100
  CJ03|Display Work Breakdown Structure|SAPLCJWB|100
  CJ06|Create Project Definition|SAPLCJWB|100
  CJ07|Change Project Definition|SAPLCJWB|100
  CJ20N|Project Builder|SAPLCNPB_M|1000
  CJ2B|Change project planning board
  CJ30|Change Project Original Budget
  CJ31|Display Project Original Budget
  CJ32|Change Project Release
  CJ34|Project Budget Transfer
  CJ35|Budget Return from Project
  CJ36|Budget Supplement to Project
  CJ37|Budget Supplement in Project
  CJ38|Budget Return in Project
  CJ40|Change Project Plan
  CJ41|Display Project Plan
  CJ44|Act. overhd: Projects, ind. process.|SAPLKAZB|1000
  CJ88|Settle Projects and Networks
  CJ8G|Actual Settlement: Projects/Networks
  CJ91|Create Standard WBS
  CJ92|Change Standard WBS
  CJ9B|Copy WBS Plan to Plan (Collective)
  CJ9E|Plan Settlement: Projects
  CJB1|Generate Settmt Rule: Coll.Proc.|SAPLKAZB|1000
  CJB2|Generate Settmt Rule: Indiv.Proc.|SAPLKAZB|1000
  CJEN|Reconstruct: Summarized Proj.Data
  CJI3|Project Actual Cost Line Items
  CJI4|Project Plan Cost Line Items
  CJI5|Project Commitment Line Items
  CN21|Create Network|SAPLCOKO|2000
  CN22|Change Network|SAPLCOKO|2000
  CN23|Display Network|SAPLCOKO|2000
  CN24|Overall Network Scheduling|SAPLCOKO|3000
  CN25|Confirm Completions in Network
  CN28|Display Network Confirmations
  CN29|Cancel Network Confirmation
  CN41|Structure Overview
  CN41N|Project structure overview
  CN43|Overview: WBS Elements
  CN47|Overview: Activities/Elements
  CN52|Overview: Components
  CN53|Overview: Milestones
  CN60|Change Documents for Projects/Netw.
  CNE5|Progress Analysis
  CNMM|Project-Oriented Procurement|SAPLCNMM|10
  CNMT|Milestone Trend Analysis
  F-37|Customer Down Payment Request|SAPMF05A|113
  IM01|Create Investment Program|SAPLAIP2|100
  IM02|Change Investment Program|SAPLAIP2|100
  IM03|Display Investment Program|SAPLAIP2|100
  IM11|Create Investment Program Position|SAPLAIP2|500
  IM12|Change Investment Program Position|SAPLAIP2|500
  IM32|Change Budget of Inv. Prog. Position
  IM35|Change Plan on Inv. Program Position
  IM52|Process budget distribution
  IMA11|Individual Processing
  KKA2|Project Results Anal. and WIP Calc.
  KKAJ|Actual Results Analysis: WBS Elem.
  S_ALR_87013533|Plan/Actual/Cmmt/Rem.Plan/Assigned
  S_ALR_87013542|Actual/Comm/Total/Plan in COAr crcy
  S_ALR_87013557|Budget/Actual/Variance`);
