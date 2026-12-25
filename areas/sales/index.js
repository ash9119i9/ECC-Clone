// Sales, shipping, billing and customer accounts of the companies 1000 and 2000.
import { customizing } from './customizing.js';
import { master } from './master.js';
import { opening } from './opening.js';
import { history } from './history.js';
import { handlers as orders } from './orders.js';
import { handlers as deliveries } from './delivery.js';
import { handlers as billing } from './billing.js';
import { handlers as receivables } from './receivables.js';
import { handlers as transport } from './transport.js';
import { VC01 } from './contacts.js';
import { HU02 } from './packing.js';
import * as special from './special.js';
import { derive } from './truth.js';
import { reconcile, verify } from './verify.js';
import { jobClasses, jobs, jobTitles, roles, tcodes } from './roles.js';
const indexes = [['VBUP', 'MANDT', 'LFSTA'], ['VBUK', 'MANDT', 'FKSTK'], ['VBUK', 'MANDT', 'FKSAK'], ['LIPS', 'MANDT', 'VGBEL'], ['VBAP', 'MANDT', 'ERDAT'], ['KNKK', 'MANDT', 'KNKLI'], ['FPLA', 'MANDT', 'VBELN'], ['VEKP', 'MANDT', 'VPOBJKEY'], ['VEPO', 'MANDT', 'VBELN'], ['PACKPO', 'MANDT', 'MATNR'], ['VTTP', 'MANDT', 'VBELN']];
// Everything this area writes, for the read-only user of the extraction
const tables = `KNA1 KNB1 KNB5 KNVV KNVP KNVI KNVK KNKK KNBK KNMT KNVH ADRC MVKE MLAN MAPR PROP KONH KONP A004 A005 A304 A305 A901 VBAK VBAP VBEP VBKD VBPA VBUK VBUP VBUV VBFA VEDA FPLA FPLT VAKPA VAPMA LIKP LIPS VLPMA VBRK VBRP VRKPA VRPMA KONV NAST MAHNV MHNK MHND BSID BSAD KNC1 KNC3
  BKPF BSEG BSET BSIK BSIS C001 CDHDR CDPOS CSKA CSKB CSKU EKBE EKET EKKO EKPO GLT0 LFA1 LFB1 LFC1 LFM1 MAKT MARA MARC MARD MARM MBEW MKPF MSEG NRIV RBKP RSEG SKA1 SKAT SKB1 T001W T007A T007B T007S T014 T023 T023T T030 T030K T040S T047 T047A T047B T047C T047E T047H T053R T053S T074 T074T T077D T077X T151 T151T T156 T156T T171 T178 T179 T179T T184 T189 T683 T683S T683V T685 T685A T685T T685Z T687 T691A T691B T880 TINC TINCT TNAPR TNRO TROLZ TSPA TSPAT TVAG TVAGT TVAK TVAKT TVAP TVAPT TVBUR TVCPA TVCPF TVCPL TVEP TVEPT TVFK TVFKD TVFKT TVFS TVFST TVGRT TVKBT TVKGR TVKO TVKOT TVKWZ TVLK TVLKT TVLP TVLS TVLST TVRO TVROT TVSB TVSBT TVST TVSTT TVSWZ TVTA TVTW TVTWT TZONE
  A002 A003 A007 BSEC COBK COEP COSP EKKN ESLH ESLL ESSR KNB4 LFBK RBCO S001 S002 S003 S004 S005 S066 S067 T001CM T040T T043G T171T T173 T173T T176 T176T T178T T189T T681 T682 T682I T682Z T683T T683U T685B T691C T691D T691F TKUKL TPAER TPAR TPART TSKD TSKM TSTL TTDS TTDST TTXID TTXIT TVAKZ TVAU TVAUT TVBVK TVEPZ TVFSP TVKBZ TVKM TVKMT TVKT TVKTT TVLSP TVSTZ TVUV TVUVF TVUVG TVUVS TVUVT VBBE VFKK VFKN VFKP VFSI VTFA VTTK VTTP VTTS VTSP TVTK TVTKT TVTR TVTRT TVFT TVFTK TVLA TVLAT TKUKT T691T T691E T691G TPAUM TKUPA T681A T681F T681T T681Z T682T T604 T604T TMC2 TMC4 T005S T005U STXH VEKP VEPO VEVW HUSTOBJ HUSSTAT TJ02 TJ02T TJ03 TJ03T VBSK VBSS PACKKP PACKKPS PACKPO TVTY TVTYT TVEGR TVEGRT TERVH TVSHP EIKP EIPO T615 T616 T618 VBKA KOTD001 KONDD EQUI EQBS OBJK SER01 SER02 SER03 BGMK BGMKOBJ IBIN IBINOWN IBINVALUES IBSYMBOL IBST INOB MSKA EBEW KEKO KEPH KDST CABN CABNT CAWN CAWNT`.split(/\s+/);
export default { customizing, master, opening, history, jobs, jobTitles, jobClasses, roles, tcodes, handlers: { ...orders, ...deliveries, ...billing, ...receivables, ...transport, VC01, HU02 }, indexes, tables,
  reconcile: db => [...reconcile(db), ...special.reconcile(db)], verify(...a) { verify(...a); special.verify(...a); }, derive(...a) { derive(...a); special.derive(...a); } };
