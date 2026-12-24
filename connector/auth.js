// What the read-only RFC user may do. On a real system this is a role with S_RFC and S_TABU_NAM (see transport-real.md).
import { AREAS } from '../areas/index.js';
import { custom } from '../core/dictionary.js';
const t = s => s.trim().split(/\s+/);
export const TABLES = {
  organisation: t('T000 T001 T001W T001L T001K T001B T001U T007B T024 T024E T024W T003 T003T T004 T005 T005T TCURC TCURR TCURT T008 T009 T009B T014 SKA1 SKAT SKB1 TKA01 TKA02 T002'),
  settings: t(`T006 T006A T007A T007S T023 T023T T025 T025T T134 T134T T149D T030 T052 T052U T041A T042 T042B T042E T042Z T074 T077K T059Z T012 T012K T030K T042I T158G T059P T100C T156 T156T T160 T161 T161T T163 T163Y T163K
    T16FG T16FH T16FC T16FD T16FS T16FT T16FV T16FB T16FE T16FK T169 T169F T169G T169K T169P T169V T685 T685A T685T T683 T683S T683V T687 TNRO NRIV TVARVC KLAH CABN KSSK AUSP TNAPR T100`),
  master: t('CSKS CSKT CSKA CSKB CEPC CEPCT LFA1 LFB1 LFM1 LFBK LFBW LFC1 KNA1 KNB1 MARA MAKT MARC MARD MBEW MARM MKOL MSLB MARV EINA EINE EORD ADRC BNKA'),
  documents: t(`EBAN EBKN EKKO EKPO EKET EKKN EKBE EKBZ MKPF MSEG RBKP RSEG RBKP_BLOCKED RBCO BKPF BSEG BSET BSIK BSAK BSIS BSAS BSID BSAD GLT0 KONV KONH KONP A017 A018 REGUH REGUP COBK COEP
    WITH_ITEM RESB RKWA ESSR ESLL ESLH MHND NAST CDHDR CDPOS STXH VBUK VBUP VBFA VBAK VBAP`),
  software: t(`TADIR TRDIR TRDIRT TSTC TSTCT TFDIR TFTIT ENLFDIR E070 E071 E07T SMODILOG MODACT CVERS DD02L DD02T DD03L DD04T DD07L DD07T DD08L D010TAB D010INC CROSS WBCROSSGT TDEVC`),
  access: t('USR02 USR21 ADRP AGR_DEFINE AGR_USERS AGR_1251 AGR_1252 AGR_TCODES AGR_TEXTS UST04 TOBJ USOBT_C'),
  jobsAndInterfaces: t('TBTCO TBTCP TBTCS VARID VARI EDIDC EDIDS EDID4 EDP13 EDP21 EDPP1 RFCDES EDIMSG BDCP2 BDCPV BDCP BDCPS TBDA1 TBDA2 TBD62'),
  extraction: t('ROOSOURCE ROOSOURCET ROOSFIELD ROOSATTR ROOSGEN ROOSGENDLM ROOSPRMSC ROOSPRMSF ROIS RODELTAM RODELTAMT RSBASIDOC RSOSFIELDMAP TMCEXACT TMCEXUPD BWOM2_TIMEST BWOM_SETTINGS'),
  own: Object.keys(custom.tables), // the company's own, Z and Y
};
// Pay is not for this user. Whole tables: payroll results and pay (not in any list above) and loans to workers.
// The payment run writes salaries into the same tables as supplier payments. Those rows are left out. On a real system the customer gives a view without them, or a role by payment run (F_REGU_BUK).
const PAY = new Set(['ZHR_LOAN']);
export const HIDDEN_ROWS = { REGUH: `"PERNR"='00000000'`, PAYR: `"PERNR"='00000000'` };

// The areas add their own tables.
export const ALLOWED_TABLES = [...new Set([...Object.values(TABLES).flat(), ...AREAS.flatMap(a => a.tables || [])])].filter(n => !PAY.has(n));

// Password hashes. S_TABU_NAM works per table, not per field, so the client refuses these too and never asks for them.
const HASH = t('BCODE PASSCODE PWDSALTEDHASH OCOD1 OCOD2 OCOD3 OCOD4 OCOD5');
export const isSecret = (table, field) => /^(USR02|USH02|USRPWDHISTORY)$/.test(table) && HASH.includes(field);

// The objects that BAPIs and DataSources check. The role may display everything, unless rights says otherwise: { M_BEST_EKO: { EKORG: ['1000'] }, S_USER_GRP: false }. transport-real.md has the list.
export const grants = (rights = {}) => (object, fields = {}) => { const r = rights[object]; return r === undefined || r === true || r !== false && Object.entries(r).every(([f, l]) => fields[f] === undefined || l.includes('*') || l.includes(fields[f])); };
