// Who works in asset accounting and controlling, what they may do, and the transactions of this area.
import { existsSync } from 'node:fs';
const T = text => Object.fromEntries(text.trim().split('\n').map(l => { const [code, name, pgm, dynpro = '1000', obj = '', ...rest] = l.split('|'), [o, ...f] = obj.split(' '); return [code, { text: name, pgm, dynpro, obj: o || undefined, fields: f.map(x => { const [k, v] = x.split('='); return [k, v]; }) }]; }));
const co = '1000', sales = existsSync(new URL('../sales/index.js', import.meta.url)) && (process.env.ECC_AREAS || 'sales').split(',').includes('sales'); // only then are there customers who buy an old asset
export const people = {
  jobs: [['assetacc', 1, '1000', ''], ['costacc', 2, '1000', '']],
  jobTitles: { assetacc: 'Asset accountant', costacc: 'Cost accountant' }, jobClasses: { assetacc: 'FINANCE', costacc: 'FINANCE' },
  roles: {
    Z_FI_ASSET: { text: 'Asset accounting', jobs: ['assetacc'], run: 'AS01 AS02 AS11 F-90 ABZON ABAVN ABAON ABUMN AIAB AIBU AB08' + (sales ? ' F-92' : ''), show: 'FB03 AS03 AW01N AR01 S_ALR_87011963 S_ALR_87011990 S_ALR_87012039 FBL3N', idle: 'AS05 AS06 ABAA ABZU ABNAN ABMA ABZE AR31 S_ALR_87012037',
      auth: { A_A_VIEW: { ACTVT: '01 02 03' }, A_S_ANLKL: { ACTVT: '01 02 03', ANLKL: '*', BUKRS: '1000 2000' }, A_B_ANLKL: { ACTVT: '01 02 03', ANLKL: '*', BUKRS: '1000 2000' }, F_BKPF_BUK: { ACTVT: '01 02 03', BUKRS: '1000 2000' } } },
    Z_FI_ASSET_CLOSING: { text: 'Depreciation and year-end closing of assets', jobs: ['assetacc'], run: 'AFAB AJAB AJRW', show: 'AFBP S_ALR_87012936 AW01N', idle: 'AFAR ABST2 OAAQ',
      auth: { A_PERI_BUK: { AM_ACT_PER: '*', BUKRS: '1000 2000' } } },
    Z_DE_FI_ASSET: { text: 'Germany: fixed assets', jobs: [], run: 'AS01 AS02 F-90 ABZON ABAVN F-92 AJAB', show: 'AS03 AW01N AR01 S_ALR_87011963', idle: '',
      auth: { A_S_ANLKL: { ACTVT: '01 02 03', ANLKL: '*', BUKRS: '3000' }, A_B_ANLKL: { ACTVT: '01 02 03', ANLKL: '*', BUKRS: '3000' }, A_PERI_BUK: { AM_ACT_PER: '*', BUKRS: '3000' } } },
    Z_CO_MASTER: { text: 'Cost centres and plans', jobs: ['costacc'], run: 'KS02 KP06 KP46', show: 'KS03 KS13 KSH3 KA03 KAH3 KP07 S_ALR_87013611', idle: 'KS01 KS04 KSH2 KA01 KA02 KA06 KP26 KP27 KSV1 KSU1 OKP1',
      auth: { K_CCA: { CO_ACTION: '3001 3002 3003', RESPAREA: '*', KSTAR: '*' }, K_CSKS_SET: { ACTVT: '02 03', KOKRS: co } } },
    Z_CO_ORDER: { text: 'Internal orders', jobs: ['costacc'], run: 'KO01 KO02 KO22 KO24 KO88', show: 'KO03 KOB1 KO23 S_ALR_87012993 S_ALR_87013019', idle: 'KO04 KOK2 KO12 KO26 KVA5 KOAB KOH3',
      auth: { K_ORDER: { AUART: 'ZMKT ZFAI ZREP ZINV', ACTVT: '01 02 03 06', RESPAREA: '*' } } },
    Z_CO_PROFIT_CENTRE: { text: 'Profit centre reports', jobs: ['costacc'], run: '', show: 'KE5Z', idle: '2KES',
      auth: { K_PCA: { CO_ACTION: '1003 1010', RESPAREA: '*', KSTAR: '*' } } },
    Z_CO_PERIOD_END: { text: 'Repostings, distribution and assessment', jobs: ['costacc'], run: 'KB11N KB31N KB61 KSV5 KSU5 KO8G', show: 'KSB1 KSB5 KSV3 KSU3 S_ALR_87013611 S_ALR_87013612', idle: 'KB14N KB64 KB21N KB34N KSII KSS1 KSS2 KVA2',
      auth: { K_CCA: { CO_ACTION: '3021 3027 3028', RESPAREA: '*', KSTAR: '*' }, K_VRGNG: { CO_VRGNG: 'RKU1 RKU3 RKS RKIU RKIV KOAO', ACTVT: '01 02 03', KOKRS: co } } },
    Z_CO_PROFITABILITY: { text: 'Profitability analysis: closing and plans', jobs: ['costacc'], run: 'KE11 KE21N KE28 KE4S KEDE KEND KEU5', show: 'KE24 KE25 KE30 KE5T KEU3 KECM', idle: 'KEU1 KEU2 KE27 KE29 KE31 KE34 KE4T KEPM KES1',
      auth: { K_KEA_ERG: { ERKRS: '1000', ACTVT: '01 02 03' }, K_KEB_REP: { CEAPPL: '*', CEREPID: '*', ACTVT: '03 16' }, K_KEPL_VER: { CEERKRS: '1000', CEVERSI: '000 001', ACTVT: '02 03' } } },
  },
  tcodes: T(`AS01|Create Asset Master Record|SAPLAIST|105|A_S_ANLKL ACTVT=01 ANLKL BUKRS
AS02|Change Asset Master Record|SAPLAIST|100|A_S_ANLKL ACTVT=02 ANLKL BUKRS
AS03|Display Asset Master Record|SAPLAIST|100|A_S_ANLKL ACTVT=03 ANLKL BUKRS
AS05|Block Asset Master Record|SAPLAIST|100|A_S_ANLKL ACTVT=05 ANLKL BUKRS
AS06|Delete Asset Record/Mark for Delet.|SAPLAIST|100|A_S_ANLKL ACTVT=06 ANLKL BUKRS
AS11|Create Asset Subnumber|SAPLAIST|105|A_S_ANLKL ACTVT=01 ANLKL BUKRS
AS91|Create Old Asset|SAPLAIST|105|A_S_ANLKL ACTVT=01 ANLKL BUKRS
OASV|Transfer balances|SAPMF05A
AB08|Reverse Line Items|SAPMA01B|100|A_B_ANLKL ACTVT=01 ANLKL BUKRS
ABAA|Unplanned Depreciation|SAPLAMDP|100|A_B_ANLKL ACTVT=01 ANLKL BUKRS
ABAON|Asset Sale Without Customer|SAPLAMDP|100|A_B_ANLKL ACTVT=01 ANLKL BUKRS
ABAVN|Asset Retirement by Scrapping|SAPLAMDP|100|A_B_ANLKL ACTVT=01 ANLKL BUKRS
ABMA|Manual Depreciation|SAPLAMDP|100|A_B_ANLKL ACTVT=01 ANLKL BUKRS
ABNAN|Post-Capitalization|SAPLAMDP|100|A_B_ANLKL ACTVT=01 ANLKL BUKRS
ABST2|Reconciliation Analysis FI-AA|RAABST02
ABUMN|Transfer within Company Code|SAPLAMDP|100|A_B_ANLKL ACTVT=01 ANLKL BUKRS
ABZE|Acquisition from in-house production|SAPLAMDP|100|A_B_ANLKL ACTVT=01 ANLKL BUKRS
ABZON|Acquis. w/Autom. Offsetting Entry|SAPLAMDP|100|A_B_ANLKL ACTVT=01 ANLKL BUKRS
ABZU|Write-Up|SAPLAMDP|100|A_B_ANLKL ACTVT=01 ANLKL BUKRS
AFAB|Post depreciation|RAPOST2000|1000|A_PERI_BUK AM_ACT_PER BUKRS
AFAR|Recalculate depreciation|RAAFAR00|1000|A_PERI_BUK AM_ACT_PER BUKRS
AFBP|Create Log for Depreciation Posting|RAPOST2001
AIAB|AuC Assignment of Distribution Rule|SAPMAIAB|100
AIBU|Transfer Asset under Construction|SAPMAIAB|100
AJAB|Year-End Closing|RAJABS00|1000|A_PERI_BUK AM_ACT_PER BUKRS
AJRW|Fiscal Year Change|RAJAWE00|1000|A_PERI_BUK AM_ACT_PER BUKRS
AR01|Call Asset List|SAPMA05P|100
AR31|Edit Worklist|SAPMAWL0|100
AW01N|Asset Explorer|SAPLAW01|1000
OAAQ|Take back FI-AA year-end closing|SAPL0C54|100
F-90|Acquisition from purchase w. vendor|SAPMF05A|100
F-92|Asset Retire. frm Sale w/ Customer|SAPMF05A|100
S_ALR_87011963|Asset Balances
S_ALR_87011990|Asset History Sheet
S_ALR_87012037|Changes to Asset Master Records
S_ALR_87012039|Asset Transactions
S_ALR_87012936|Depreciation on Capitalized Assets
KA01|Create Cost Element|SAPLKMA2|200
KA02|Change Cost Element|SAPLKMA2|200
KA03|Display Cost Element|SAPLKMA2|200
KA06|Create Secondary Cost Element|SAPLKMA2|200
KAH3|Display Cost Element Group|SAPMGSBM|105
KB14N|Reverse Manual Reposting of Costs|SAPLK23F1|1200
KB21N|Enter Activity Allocation|SAPLK23F1|1200
KB31N|Enter Statistical Key Figures|SAPLK23F1|1200
KB34N|Reverse Statistical Key Figures|SAPLK23F1|1200
KB64|Reverse Repost of CO Line Items|SAPMK23D|1000
KO01|Create Internal Order|SAPMKAUF|100|K_ORDER AUART ACTVT=01
KO02|Change Order|SAPMKAUF|110|K_ORDER AUART ACTVT=02
KO03|Display Internal Order|SAPMKAUF|110|K_ORDER AUART ACTVT=03
KO04|Order Manager|SAPMKOM0|1000
KO12|Change Order Plan (Overall, Year)|SAPLKBPP|200
KO22|Change Order Budget|SAPLKBPB|200
KO23|Display Order Budget|SAPLKBPB|200
KO24|Change Order Supplement|SAPLKBPB|200
KO26|Change Order Return|SAPLKBPB|200
KO88|Actual Settlement: Order|SAPLKO71|1000
KO8G|Act. Settlment: Int./Maint. Orders|SAPLKAZB|1000
KOAB|Order Types|SAPL0KOA|100
KOB1|Orders: Actual Line Items|RKAEP000|100
KOH3|Display Order Group|SAPMGSBM|105
KOK2|Collective Proc. Internal Orders|SAPMKOM0|1000
KP06|Change CElem/Activity Input Planning|SAPLKES1|1000
KP46|Change Stat. Key Figure Plan Data|RKCCAPLN
2KES|Profit center: Balance carr'd forw.|RCOPCA34_2KES
KE5Z|Profit Center: Actual Line Items|RCOPCA02
KP07|Display Planning CElem/Act. Input|SAPLKES1|1000
KE11|Change CO-PA Planning Data|SAPMKCEE|1000
KE21N|CO-PA Line Item Entry|SAPLKE1L|1000
KE24|Line Item Display - Actual Data|RKEAL000
KE25|Line Item Display - Plan Data|RKEAL000
KE27|Periodic Valuation|SAPMKEB0|1000
KE28|Create Top-Down Distrib. Actual Data|SAPMKETD|1000
KE29|Reverse Top-Down Distribution|SAPMKETD|1000
KE30|Run Profitability Report|SAPMKCEE|1000
KE31|Create Profitability Report|SAPMKCEE|1000
KE34|Define Form for Profitability Report|SAPMKES1|1000
KE4S|Post Billing Documents to CO-PA|RKERV002
KE4T|Post Orders Subsequently to CO-PA|RKERVK00
KE5T|Compare G/L Accts. to CO, CO-PA|RKESDFI2
KECM|CO-PA: Customizing Monitor|RKECMON
KEDE|Maintain Derivation Rule Entries|SAPLKEDR|1000
KEND|Realignments|SAPMKEND|1000
KEPM|CO-PA Planning|SAPLKEPM|1000
KES1|Maintain Characteristic Values|SAPMKES1|100
KEU1|Create CO-PA Actual Assessment|SAPMKGA2|100
KEU2|Change CO-PA Actual Assessment|SAPMKGA2|100
KEU3|Display CO-PA Actual Assessment|SAPMKGA2|100
KEU5|Execute CO-PA Actual Assessment|SAPMKGA2|101
KP26|Change Plan Data for Activity Types|SAPLKES1|1000
KP27|Display Plan Data for Activity Types|SAPLKES1|1000
KS01|Create Cost Center|SAPLKMA1|200
KS02|Change Cost Center|SAPLKMA1|200
KS04|Delete Cost Center|SAPLKMA1|200
KS13|Cost Centers: Master Data Report|RKKSMD00
KSB5|Controlling Documents: Actual|RKAEP001|100
KSH2|Change Cost Center Group|SAPMGSBM|105
KSH3|Display Cost Center Group|SAPMGSBM|105
KSII|Actual Price Determination: CCtrs|SAPLKSPI|1000
KSS1|Variance Calculation: Cost Centers|SAPLKKS1|1000
KSS2|Actual Cost Splitting: Cost Centers|SAPLKSS2|1000
KSU1|Create Actual Assessment Cycle|SAPMKGA2|100
KSU3|Display Actual Assessment Cycle|SAPMKGA2|100
KSV1|Create Actual Distribution Cycle|SAPMKGA2|100
KSV3|Display Actual Distribution Cycle|SAPMKGA2|100
KSV5|Execute Actual Distribution|SAPMKGA2|101
KVA2|Change Stat. Key Fig. Allocation|SAPMKSKA|100
KVA5|Display Statistical Key Figures|SAPMKSKA|100
OKP1|Maintain Period Lock|SAPMKCSP|100
S_ALR_87012993|Orders: Actual/Plan/Variance
S_ALR_87013019|List: Budget/Actual/Commitments
S_ALR_87013611|Cost Centers: Actual/Plan/Variance
S_ALR_87013612|Range: Cost Centers`),
};
